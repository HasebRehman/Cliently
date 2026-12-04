import { realtimeChat } from '../../lib/ws.js';
import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../../middlewares/authenticate.js';
import { requireOrgContext } from '../../middlewares/tenantContext.js';
import { validateRequest } from '../../middlewares/validateRequest.js';
import { listNotifications, seeNotifications } from './notification.service.js';
const router = Router();
router.use(requireAuth, requireOrgContext);
router.get('/', validateRequest({ query: z.object({ page: z.coerce.number().int().min(1).max(1000000).default(1), limit: z.coerce.number().int().min(1).max(50).default(10) }) }), async (req, res, next) => {
  try { res.setHeader('Cache-Control', 'no-store'); res.json({ success: true, data: await listNotifications(req.ctx!, Number(req.query.page), Number(req.query.limit)) }); } catch (error) { next(error); }
});
router.post('/seen', validateRequest({ body: z.object({ through: z.string().datetime() }) }), async (req, res, next) => {
  try { const data = await seeNotifications(req.ctx!, req.body.through); realtimeChat.broadcastToUser(req.ctx!.userId, { type: 'NOTIFICATIONS_CHANGED', organizationId: req.ctx!.organizationId }); res.json({ success: true, data }); } catch (error) { next(error); }
});
export default router;
