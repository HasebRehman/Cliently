import { readAccessNotice } from '../../lib/accessNotice.js';
import { Router } from 'express';
import multer from 'multer';
import { authController } from './auth.controller.js';
import { validateRequest } from '../../middlewares/validateRequest.js';
import { requireAuth } from '../../middlewares/authenticate.js';
import { authRateLimiter, emailAuthRateLimiter } from '../../middlewares/rateLimiter.js';
import {
  registerSchema,
  loginSchema,
  verifyEmailSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  changePasswordSchema,
  updateProfileSchema,
} from './auth.schema.js';

const router = Router();

const avatarUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB max avatar limit
  },
  fileFilter: (_req, file, cb) => {
    if (['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Only image files are allowed for avatars'));
    }
  },
});

router.get('/avatars/:id', authController.getAvatar);

// Public Authentication Routes (with strict rate limiting & validation)
router.post(
  '/register',
  authRateLimiter,
  emailAuthRateLimiter,
  validateRequest({ body: registerSchema }),
  authController.register
);

router.post(
  '/login',
  authRateLimiter,
  emailAuthRateLimiter,
  validateRequest({ body: loginSchema }),
  authController.login
);

router.post('/access-notice', async (req, res, next) => {
  try {
    if (typeof req.body?.token !== 'string' || req.body.token.length > 4096) { res.status(400).json({ success: false }); return; }
    res.setHeader('Cache-Control', 'no-store');
    res.json({ success: true, data: await readAccessNotice(req.body.token) });
  } catch (error) { next(error); }
});

router.post('/refresh', authController.refresh);

router.post('/logout', authController.logout);

router.post(
  '/verify-email',
  validateRequest({ body: verifyEmailSchema }),
  authController.verifyEmail
);

router.post(
  '/forgot-password',
  authRateLimiter,
  emailAuthRateLimiter,
  validateRequest({ body: forgotPasswordSchema }),
  authController.forgotPassword
);

router.post(
  '/reset-password',
  authRateLimiter,
  validateRequest({ body: resetPasswordSchema }),
  authController.resetPassword
);

// Protected Auth Routes
router.get('/me', requireAuth, authController.me);
router.get('/events', requireAuth, authController.eventsStream);
router.post('/logout-all', requireAuth, authController.logoutAll);

router.patch(
  '/profile',
  requireAuth,
  validateRequest({ body: updateProfileSchema }),
  authController.updateProfile
);

router.post(
  '/avatar',
  requireAuth,
  avatarUpload.single('avatar'),
  authController.uploadAvatar
);

router.delete('/avatar', requireAuth, authController.deleteAvatar);

router.patch(
  '/change-password',
  requireAuth,
  validateRequest({ body: changePasswordSchema }),
  authController.changePassword
);

export default router;
