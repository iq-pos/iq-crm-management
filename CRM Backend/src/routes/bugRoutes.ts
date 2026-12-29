import { Router } from 'express';
import {
  addBugCommentHandler,
  assignBugHandler,
  createBugHandler,
  deleteBugAttachmentHandler,
  deleteBugHandler,
  downloadBugAttachmentHandler,
  getBugHandler,
  listBugsHandler,
  updateBugHandler,
  updateBugStatusHandler,
  uploadBugAttachmentHandler,
} from '../controllers/bugController.js';
import {
  attachDataScope,
  authenticate,
  requirePermission,
} from '../middleware/authMiddleware.js';
import { uploadBugAttachment } from '../middleware/bugUploadMiddleware.js';
import { attachProjectContext } from '../middleware/projectMiddleware.js';
import { validate } from '../middleware/validateMiddleware.js';
import {
  addBugCommentSchema,
  assignBugSchema,
  bugAttachmentParamSchema,
  bugIdParamSchema,
  createBugSchema,
  listBugsSchema,
  updateBugSchema,
  updateBugStatusSchema,
} from '../validators/bugValidators.js';

const router = Router();

router.use(authenticate, attachProjectContext({ required: false }));

router.get(
  '/',
  requirePermission('bugs.view'),
  attachDataScope(),
  validate(listBugsSchema),
  listBugsHandler,
);
router.get(
  '/:id',
  requirePermission('bugs.view'),
  attachDataScope(),
  validate(bugIdParamSchema),
  getBugHandler,
);
router.post(
  '/',
  requirePermission('bugs.create'),
  validate(createBugSchema),
  createBugHandler,
);
router.put(
  '/:id',
  requirePermission('bugs.edit'),
  attachDataScope(),
  validate(updateBugSchema),
  updateBugHandler,
);
router.patch(
  '/:id/status',
  attachDataScope(),
  validate(updateBugStatusSchema),
  updateBugStatusHandler,
);
router.patch(
  '/:id/assign',
  requirePermission('bugs.assign'),
  attachDataScope(),
  validate(assignBugSchema),
  assignBugHandler,
);
router.delete(
  '/:id',
  requirePermission('bugs.delete'),
  attachDataScope(),
  validate(bugIdParamSchema),
  deleteBugHandler,
);
router.post(
  '/:id/comments',
  requirePermission('bugs.comment'),
  attachDataScope(),
  validate(addBugCommentSchema),
  addBugCommentHandler,
);
router.post(
  '/:id/attachments',
  requirePermission('bugs.edit'),
  attachDataScope(),
  validate(bugIdParamSchema),
  uploadBugAttachment,
  uploadBugAttachmentHandler,
);
router.get(
  '/:id/attachments/:attachmentId/download',
  requirePermission('bugs.view'),
  attachDataScope(),
  validate(bugAttachmentParamSchema),
  downloadBugAttachmentHandler,
);
router.delete(
  '/:id/attachments/:attachmentId',
  requirePermission('bugs.edit'),
  attachDataScope(),
  validate(bugAttachmentParamSchema),
  deleteBugAttachmentHandler,
);

export default router;
