import express, { Express } from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import path from 'path';
import fs from 'fs';
import { env } from './config/env.js';
import { requestLogger } from './middlewares/requestLogger.js';
import { errorHandler } from './middlewares/errorHandler.js';
import apiRouter from './routes/index.js';
import { handlePublicHealthCheck, handleDetailedHealthCheck } from './routes/health.routes.js';
import { prisma } from './lib/prisma.js';

export function createApp(): Express {
  const app = express();

  // Trust proxy configuration
  const trustProxySetting =
    env.TRUST_PROXY === 'true'
      ? true
      : env.TRUST_PROXY === 'false'
      ? false
      : isNaN(Number(env.TRUST_PROXY))
      ? env.TRUST_PROXY
      : Number(env.TRUST_PROXY);
  app.set('trust proxy', trustProxySetting);

  // Security Middleware - Allow cross-origin resource loading and iframe document previews
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      frameguard: false,
      contentSecurityPolicy: false,
    })
  );

  // CORS Middleware
  app.use(
    cors({
      origin: (origin, callback) => {
        // Allow requests with no origin (like server-to-server or curl)
        if (!origin) return callback(null, true);
        return callback(null, true);
      },
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      optionsSuccessStatus: 200,
    })
  );
  app.options('*', cors());

  // Rate Limiting (Skip in test mode)
  if (env.NODE_ENV !== 'test') {
    const limiter = rateLimit({
      windowMs: 15 * 60 * 1000, // 15 minutes
      max: 500, // Limit each IP to 500 requests per windowMs
      standardHeaders: true,
      legacyHeaders: false,
      message: {
        success: false,
        error: {
          code: 'RATE_LIMIT_EXCEEDED',
          message: 'Too many requests from this IP, please try again later.',
        },
      },
    });
    app.use(limiter);
  }

  // Request Logging
  if (env.NODE_ENV !== 'test') {
    app.use(requestLogger);
  }

  // Body and Cookie Parsing
  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true, limit: '10mb' }));
  app.use(cookieParser());

  // Root welcome endpoint
  app.get('/', (_req, res) => {
    res.json({
      success: true,
      name: 'Cliently API Server',
      status: 'healthy',
      version: '1.0.0',
      message: 'Welcome to Cliently API. API endpoints are available at /api/v1',
    });
  });

  // Direct Public & Internal Health check endpoints
  app.get('/health', handlePublicHealthCheck);
  app.get('/health/detail', handleDetailedHealthCheck);

  // Potential upload directories (handles both workspace root and server/ directory execution)
  const uploadsDirs = [
    path.join(process.cwd(), 'uploads'),
    path.join(process.cwd(), 'server', 'uploads'),
    path.resolve(__dirname, '..', 'uploads'),
    path.resolve(__dirname, '..', '..', 'uploads'),
    path.resolve(__dirname, '..', '..', 'server', 'uploads'),
  ];

  // Static serving from all candidate uploads folders
  uploadsDirs.forEach((dir) => {
    if (fs.existsSync(dir)) {
      app.use(
        '/uploads',
        express.static(dir, {
          setHeaders: (res, filePath) => {
            res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
            if (filePath.endsWith('.pdf')) {
              res.setHeader('Content-Type', 'application/pdf');
              res.setHeader('Content-Disposition', 'inline');
            }
          },
        })
      );
      app.use(
        '/api/v1/uploads',
        express.static(dir, {
          setHeaders: (res, filePath) => {
            res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
            if (filePath.endsWith('.pdf')) {
              res.setHeader('Content-Type', 'application/pdf');
              res.setHeader('Content-Disposition', 'inline');
            }
          },
        })
      );
    }
  });

  // Intelligent project file serving with database fallback
  app.get(
    ['/uploads/projects/:filename', '/api/v1/uploads/projects/:filename'],
    async (req, res, next) => {
      try {
        const rawParam = req.params.filename;
        const filename = path.basename(rawParam);

        // 1. Check disk across all potential directory candidates
        for (const dir of uploadsDirs) {
          const filePath = path.join(dir, 'projects', filename);
          if (fs.existsSync(filePath)) {
            const isPdf = filename.toLowerCase().endsWith('.pdf');
            res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
            if (isPdf) {
              res.setHeader('Content-Type', 'application/pdf');
              res.setHeader('Content-Disposition', 'inline');
            }
            return res.sendFile(path.resolve(filePath));
          }
        }

        // 2. Database lookup if missing from disk
        const projectFile = await prisma.projectFile.findFirst({
          where: {
            OR: [
              { fileUrl: { contains: filename } },
              { fileName: filename },
            ],
          },
        });

        if (projectFile) {
          const isPdf =
            projectFile.fileType === 'pdf' ||
            projectFile.fileName.toLowerCase().endsWith('.pdf');
          const contentType = isPdf
            ? 'application/pdf'
            : 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

          // A. If fileData base64 exists in DB, restore to disk and stream to client
          if ((projectFile as any).fileData) {
            const buffer = Buffer.from((projectFile as any).fileData, 'base64');
            try {
              const preferredDir = fs.existsSync(
                path.join(process.cwd(), 'server', 'uploads')
              )
                ? path.join(process.cwd(), 'server', 'uploads', 'projects')
                : path.join(process.cwd(), 'uploads', 'projects');
              if (!fs.existsSync(preferredDir)) {
                fs.mkdirSync(preferredDir, { recursive: true });
              }
              fs.writeFileSync(path.join(preferredDir, filename), buffer);
            } catch (writeErr) {
              console.warn('Could not cache file to disk from DB:', writeErr);
            }

            res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
            res.setHeader('Content-Type', contentType);
            res.setHeader(
              'Content-Disposition',
              `inline; filename="${encodeURIComponent(projectFile.fileName)}"`
            );
            return res.send(buffer);
          }

          // B. Check if another file with the same original fileName exists on disk
          const sameNameFiles = await prisma.projectFile.findMany({
            where: { fileName: projectFile.fileName },
            orderBy: { createdAt: 'desc' },
          });

          for (const sameFile of sameNameFiles) {
            const altFilename = path.basename(sameFile.fileUrl);
            for (const dir of uploadsDirs) {
              const altPath = path.join(dir, 'projects', altFilename);
              if (fs.existsSync(altPath)) {
                res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
                res.setHeader('Content-Type', contentType);
                res.setHeader(
                  'Content-Disposition',
                  `inline; filename="${encodeURIComponent(projectFile.fileName)}"`
                );
                return res.sendFile(path.resolve(altPath));
              }
            }
          }
        }
      } catch (err) {
        console.warn('Fallback file serving error:', err);
      }
      next();
    }
  );

  // Mount API Router under /api/v1
  app.use('/api/v1', apiRouter);

  // 404 handler for undefined routes
  app.use((req, res) => {
    res.status(404).json({
      success: false,
      error: {
        code: 'ROUTE_NOT_FOUND',
        message: `Route ${req.method} ${req.originalUrl} not found`,
      },
    });
  });

  // Centralized Error Handler
  app.use(errorHandler);

  return app;
}
