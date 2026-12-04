import { beforeEach, expect, it, vi } from 'vitest';
import jwt from 'jsonwebtoken';
import { createAccessNotice, readAccessNotice } from '../lib/accessNotice.js';
import { prisma } from '../lib/prisma.js';
import { env } from '../config/env.js';
vi.mock('../lib/prisma.js', () => ({ prisma: { client: { findFirst: vi.fn() }, membership: { findUnique: vi.fn() } } }));
beforeEach(() => vi.clearAllMocks());
it('checks only the signed user and workspace and reflects archive/reactivation', async () => {
 const token = createAccessNotice('user', 'org');
 vi.mocked(prisma.client.findFirst).mockResolvedValue({ status: 'ARCHIVED' } as any);
 vi.mocked(prisma.membership.findUnique).mockResolvedValue(null);
 expect(await readAccessNotice(token)).toEqual({ status: 'ARCHIVED' });
 expect(prisma.client.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { userId: 'user', organizationId: 'org' } }));
 vi.mocked(prisma.client.findFirst).mockResolvedValue({ status: 'ACTIVE' } as any);
 vi.mocked(prisma.membership.findUnique).mockResolvedValue({ role: 'CLIENT' } as any);
 expect(await readAccessNotice(token)).toEqual({ status: 'ACTIVE' });
});
it('rejects forged or normal authentication tokens without querying account state', async () => {
 await expect(readAccessNotice('forged')).rejects.toThrow('Access notice expired');
 const authToken = jwt.sign({ userId: 'user', organizationId: 'org' }, env.JWT_ACCESS_SECRET);
 await expect(readAccessNotice(authToken)).rejects.toThrow('Access notice expired');
 expect(prisma.client.findFirst).not.toHaveBeenCalled();
});
it('reports removal rather than restoration when membership is missing', async () => {
 vi.mocked(prisma.client.findFirst).mockResolvedValue(null);
 vi.mocked(prisma.membership.findUnique).mockResolvedValue(null);
 expect(await readAccessNotice(createAccessNotice('user','org'))).toEqual({ status: 'REMOVED' });
});
