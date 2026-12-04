import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { prisma } from './prisma.js';
import { AppError } from '../middlewares/errorHandler.js';
const audience = 'cliently-access-notice';
export function createAccessNotice(userId: string, organizationId: string): string {
  return jwt.sign({ sub: userId, organizationId }, env.JWT_ACCESS_SECRET, { algorithm: 'HS256', audience, expiresIn: '30d' });
}
export async function readAccessNotice(token: string) {
  let claims: jwt.JwtPayload;
  try {
    const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET, { algorithms: ['HS256'], audience });
    if (typeof decoded === 'string' || typeof decoded.sub !== 'string' || typeof decoded.organizationId !== 'string') throw new Error();
    claims = decoded;
  } catch { throw new AppError('Access notice expired. Please sign in to check your account.', 400, 'INVALID_ACCESS_NOTICE'); }
  const [client, membership] = await Promise.all([
    prisma.client.findFirst({ where: { userId: claims.sub, organizationId: claims.organizationId }, select: { status: true } }),
    prisma.membership.findUnique({ where: { userId_organizationId: { userId: claims.sub!, organizationId: claims.organizationId } }, select: { role: true } }),
  ]);
  return { status: client?.status === 'ARCHIVED' ? 'ARCHIVED' : membership ? 'ACTIVE' : 'REMOVED' };
}
