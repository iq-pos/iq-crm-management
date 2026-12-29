import { Router } from 'express';
import {
  attachmentParamsSchema,
  deleteAttachmentHandler,
  downloadAttachmentHandler,
  listAttachmentsHandler,
  uploadAttachmentHandler,
} from '../controllers/attachmentController.js';
import {
  createQuotationHandler,
  deleteQuotationHandler,
  downloadQuotationPdfHandler,
  getQuotationHandler,
  listQuotationsHandler,
  updateQuotationHandler,
  updateQuotationStatusHandler,
} from '../controllers/quotationController.js';
import {
  attachDataScope,
  authenticate,
  requirePermission,
} from '../middleware/authMiddleware.js';
import { attachProjectContext } from '../middleware/projectMiddleware.js';
import { uploadQuotationAttachment } from '../middleware/uploadMiddleware.js';
import { validate } from '../middleware/validateMiddleware.js';
import {
  createQuotationSchema,
  listQuotationsSchema,
  quotationIdParamSchema,
  updateQuotationSchema,
  updateQuotationStatusSchema,
} from '../validators/quotationValidators.js';

const router = Router();

router.use(authenticate, attachProjectContext({ required: false }));

router.get(
  '/',
  requirePermission('quotations.view'),
  attachDataScope(),
  validate(listQuotationsSchema),
  listQuotationsHandler,
);
router.get(
  '/:id/pdf',
  requirePermission('quotations.export'),
  attachDataScope(),
  validate(quotationIdParamSchema),
  downloadQuotationPdfHandler,
);
router.get(
  '/:id',
  requirePermission('quotations.view'),
  attachDataScope(),
  validate(quotationIdParamSchema),
  getQuotationHandler,
);
router.post(
  '/',
  requirePermission('quotations.create'),
  validate(createQuotationSchema),
  createQuotationHandler,
);
router.put(
  '/:id',
  requirePermission('quotations.edit'),
  attachDataScope(),
  validate(updateQuotationSchema),
  updateQuotationHandler,
);
router.patch(
  '/:id/status',
  requirePermission('quotations.edit'),
  attachDataScope(),
  validate(updateQuotationStatusSchema),
  updateQuotationStatusHandler,
);
router.delete(
  '/:id',
  requirePermission('quotations.delete'),
  attachDataScope(),
  validate(quotationIdParamSchema),
  deleteQuotationHandler,
);

// Quotation document attachments (Multer: PDF/PNG/JPG/WEBP, max 5 MB)
router.get(
  '/:id/attachments',
  requirePermission('quotations.view'),
  attachDataScope(),
  validate(quotationIdParamSchema),
  listAttachmentsHandler,
);
router.post(
  '/:id/attachments',
  requirePermission('quotations.edit'),
  attachDataScope(),
  validate(quotationIdParamSchema),
  uploadQuotationAttachment,
  uploadAttachmentHandler,
);
router.get(
  '/:id/attachments/:attachmentId/download',
  requirePermission('quotations.view'),
  attachDataScope(),
  validate(attachmentParamsSchema),
  downloadAttachmentHandler,
);
router.delete(
  '/:id/attachments/:attachmentId',
  requirePermission('quotations.edit'),
  attachDataScope(),
  validate(attachmentParamsSchema),
  deleteAttachmentHandler,
);

export default router;
