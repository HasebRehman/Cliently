import { RequestHandler } from 'express';
import { realtimeChat } from '../../lib/ws.js';

// Signal after successful mutations finish, so clients read committed activity records.
// This carries no event details; each client must fetch its own authorized feed.
export const signalNotificationChanges: RequestHandler = (req, res, next) => {
  const relevant = /^(\/(projects|clients|invoices|members|invites|tasks|meetings|chat|organizations))(\/|$)/.test(req.path);
  if (relevant && ['POST', 'PATCH', 'PUT', 'DELETE'].includes(req.method)) {
    res.once('finish', () => {
      if (req.ctx && res.statusCode >= 200 && res.statusCode < 300) {
        void realtimeChat.broadcastToOrganization(req.ctx.organizationId, { type: 'NOTIFICATIONS_CHANGED', organizationId: req.ctx.organizationId }).catch(() => {});
      }
    });
  }
  next();
};
