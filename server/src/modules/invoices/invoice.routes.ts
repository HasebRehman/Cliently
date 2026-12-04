import { Router } from 'express';
import { invoiceController } from './invoice.controller.js';
import { requireAuth } from '../../middlewares/authenticate.js';
import { requireOrgContext } from '../../middlewares/tenantContext.js';
import { requireRole } from '../../middlewares/requireRole.js';
import { validateRequest } from '../../middlewares/validateRequest.js';
import {
  createInvoiceSchema,
  invoiceStatusSchema,
  updateInvoiceSchema,
  cancelInvoiceSchema,
  invoiceQuerySchema,
  invoiceParamSchema,
} from './invoice.schema.js';

const router = Router();

// All invoice endpoints require authentication and tenant context
router.use(requireAuth, requireOrgContext, requireRole('OWNER', 'CLIENT'));

// 1. List invoices (OWNER, CLIENT)
router.get(
  '/',
  requireRole('OWNER', 'CLIENT'),
  validateRequest({ query: invoiceQuerySchema }),
  invoiceController.listInvoices
);

// 2. Create invoice (OWNER)
router.post(
  '/',
  requireRole('OWNER'),
  validateRequest({ body: createInvoiceSchema }),
  invoiceController.createInvoice
);

// 3. Get invoice PDF (OWNER, CLIENT) - Place before /:id parameter matching if needed or use specific route
router.get(
  '/:id/pdf',
  requireRole('OWNER', 'CLIENT'),
  validateRequest({ params: invoiceParamSchema }),
  invoiceController.getInvoicePdf
);

// 4. Send invoice (OWNER)
router.post(
  '/:id/send',
  requireRole('OWNER'),
  validateRequest({ params: invoiceParamSchema }),
  invoiceController.sendInvoice
);

// 4b. Resend invoice email (OWNER)
router.post(
  '/:id/resend',
  requireRole('OWNER'),
  validateRequest({ params: invoiceParamSchema }),
  invoiceController.resendInvoice
);

// 5. Cancel invoice (OWNER only)
router.post(
  '/:id/cancel',
  requireRole('OWNER'),
  validateRequest({ params: invoiceParamSchema, body: cancelInvoiceSchema }),
  invoiceController.cancelInvoice
);

// 6. Duplicate invoice (OWNER)
router.post(
  '/:id/duplicate',
  requireRole('OWNER'),
  validateRequest({ params: invoiceParamSchema }),
  invoiceController.duplicateInvoice
);

router.patch('/:id/status', requireRole('OWNER'), validateRequest({ params: invoiceParamSchema, body: invoiceStatusSchema }), invoiceController.updateStatus);

// 7. Get single invoice details (OWNER, CLIENT)
router.get(
  '/:id',
  requireRole('OWNER', 'CLIENT'),
  validateRequest({ params: invoiceParamSchema }),
  invoiceController.getInvoiceById
);

// 8. Update invoice (OWNER) - DRAFT only
router.patch(
  '/:id',
  requireRole('OWNER'),
  validateRequest({ params: invoiceParamSchema, body: updateInvoiceSchema }),
  invoiceController.updateInvoice
);

// 9. Delete invoice (OWNER only) - DRAFT only
router.delete(
  '/:id',
  requireRole('OWNER'),
  validateRequest({ params: invoiceParamSchema }),
  invoiceController.deleteInvoice
);

export default router;
