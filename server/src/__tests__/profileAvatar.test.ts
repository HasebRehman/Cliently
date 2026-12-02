import { beforeEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ create: vi.fn(), remove: vi.fn(), find: vi.fn(), update: vi.fn(), transaction: vi.fn() }));
vi.mock('../lib/prisma.js', () => {
 const db = { profileAvatar: { create: mocks.create, deleteMany: mocks.remove, findUnique: mocks.find }, user: { update: mocks.update }, $transaction: mocks.transaction };
 mocks.transaction.mockImplementation((work) => work(db));
 return { prisma: db };
});
vi.mock('../lib/email.js', () => ({ sendPasswordResetEmail: vi.fn(), sendExistingAccountNoticeEmail: vi.fn() }));
import { authService } from '../modules/auth/auth.service.js';
import { authController } from '../modules/auth/auth.controller.js';
describe('Persistent profile photos', () => {
 beforeEach(() => { vi.clearAllMocks(); mocks.update.mockImplementation(async ({ data }) => ({ id: 'user', ...data })); });
 it('stores image bytes and a versioned database URL rather than a local file path', async () => {
  const data = Buffer.from('image bytes');
  const user = await authService.storeAvatar('user', data, 'image/png', 'https://api.example.com');
  expect(mocks.create).toHaveBeenCalledWith({ data: expect.objectContaining({ userId: 'user', data, contentType: 'image/png' }) });
  expect(user.avatarUrl).toMatch(/^https:\/\/api.example.com\/api\/v1\/auth\/avatars\/[\w-]+$/);
  const second = await authService.storeAvatar('user', data, 'image/png', 'https://api.example.com');
  expect(second.avatarUrl).not.toBe(user.avatarUrl);
 });
 it('serves the stored bytes without reading the filesystem', async () => {
  const data = Buffer.from('saved image');
  mocks.find.mockResolvedValue({ data, contentType: 'image/png' });
  const res = { setHeader: vi.fn(), send: vi.fn() };
  const next = vi.fn();
  await authController.getAvatar({ params: { id: 'photo' } } as any, res as any, next);
  expect(res.send).toHaveBeenCalledWith(data);
  expect(res.setHeader).toHaveBeenCalledWith('Cross-Origin-Resource-Policy', 'cross-origin');
  expect(next).not.toHaveBeenCalled();
 });
 it('returns not found for missing photos', async () => {
  mocks.find.mockResolvedValue(null);
  await expect(authService.getAvatar('missing')).rejects.toMatchObject({ statusCode: 404 });
 });
 it('removes persisted photo bytes when removing a profile photo', async () => {
  await authService.updateAvatar('user', null);
  expect(mocks.remove).toHaveBeenCalledWith({ where: { userId: 'user' } });
  expect(mocks.update).toHaveBeenCalledWith(expect.objectContaining({ data: { avatarUrl: null } }));
 });
});
