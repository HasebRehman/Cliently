import { beforeEach, expect, it, vi } from 'vitest';
import { authService } from '../modules/auth/auth.service.js';
import { prisma } from '../lib/prisma.js';
import { verifyPassword } from '../utils/passwordPolicy.js';
vi.mock('../lib/prisma.js', () => ({ prisma: { user: { findUnique: vi.fn() }, client: { findFirst: vi.fn() }, refreshToken: { create: vi.fn() } } }));
vi.mock('../utils/passwordPolicy.js', () => ({ verifyPassword: vi.fn(), hashPassword: vi.fn(), getDummyHash: vi.fn() }));
beforeEach(() => { vi.clearAllMocks(); vi.mocked(prisma.user.findUnique).mockResolvedValue({ id: 'user', passwordHash: 'test-hash', memberships: [] } as any); vi.mocked(prisma.client.findFirst).mockResolvedValue({ organizationId: 'org' } as any); });
it('blocks archived clients with correct credentials without issuing a new session', async () => {
 vi.mocked(verifyPassword).mockResolvedValue(true);
 await expect(authService.login({ email: 'client@example.com', password: 'Example123' }, {})).rejects.toMatchObject({ code: 'CLIENT_ARCHIVED', statusCode: 403, details: { accessNoticeToken: expect.any(String) } });
 expect(prisma.refreshToken.create).not.toHaveBeenCalled();
});
it('does not disclose archive status when the password is incorrect', async () => {
 vi.mocked(verifyPassword).mockResolvedValue(false);
 await expect(authService.login({ email: 'client@example.com', password: 'Incorrect123' }, {})).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS' });
 expect(prisma.client.findFirst).not.toHaveBeenCalled();
});
