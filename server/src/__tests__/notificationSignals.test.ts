import { beforeEach, expect, it, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import { realtimeChat } from '../lib/ws.js';
import { signalNotificationChanges } from '../modules/notifications/notification.middleware.js';
vi.mock('../lib/ws.js', () => ({ realtimeChat: { broadcastToOrganization: vi.fn().mockResolvedValue(undefined) } }));
beforeEach(() => { vi.clearAllMocks(); });
function app(status: number) {
 const app = express();
 app.use((req, _res, next) => { req.ctx = { userId: 'user', organizationId: 'org', role: 'OWNER' }; next(); });
 app.use(signalNotificationChanges);
 app.all('*', (_req, res) => { res.status(status).json({ internal: 'not part of notification signal' }); });
 return app;
}
it('sends only a scoped refresh signal after a successful mutation completes', async () => {
 await request(app(201)).post('/tasks');
 expect(realtimeChat.broadcastToOrganization).toHaveBeenCalledWith('org', { type: 'NOTIFICATIONS_CHANGED', organizationId: 'org' });
});
it('does not signal failed requests, reads, or seen updates', async () => {
 await request(app(403)).post('/invoices');
 await request(app(200)).get('/projects');
 await request(app(200)).post('/notifications/seen');
 expect(realtimeChat.broadcastToOrganization).not.toHaveBeenCalled();
});
