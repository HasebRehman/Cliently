import { getClientDashboard } from './client-dashboard.service.js';
import { getDashboard } from './dashboard.service.js';
import { Router } from 'express';
import { organizationController } from './org.controller.js';
import { requireAuth } from '../../middlewares/authenticate.js';
import { requireOrgContext } from '../../middlewares/tenantContext.js';
import { requireRole } from '../../middlewares/requireRole.js';
import { validateRequest } from '../../middlewares/validateRequest.js';
import { updateOrgSchema } from './org.schema.js';

const router = Router();

// All organization routes require authentication
router.use(requireAuth);

// List all user organizations
router.get('/', organizationController.listUserOrganizations);

// Current organization settings (Requires X-Organization-Id and OWNER or MEMBER role)
router.get(
  '/current',
  requireOrgContext,
  requireRole('OWNER', 'MEMBER'),
  organizationController.getCurrentOrganization
);

router.get('/client-dashboard', requireOrgContext, requireRole('CLIENT'), async (req, res, next) => {
  try { res.json({ success: true, data: await getClientDashboard(req.ctx!) }); } catch (error) { next(error); }
});

router.get('/dashboard', requireOrgContext, requireRole('OWNER', 'MEMBER'), async (req, res, next) => {
  try { res.json({ success: true, data: await getDashboard(req.ctx!) }); } catch (error) { next(error); }
});

// Update organization settings (OWNER only)
router.patch(
  '/current',
  requireOrgContext,
  requireRole('OWNER'),
  validateRequest({ body: updateOrgSchema }),
  organizationController.updateCurrentOrganization
);

export default router;
