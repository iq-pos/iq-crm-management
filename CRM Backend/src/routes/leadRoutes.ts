import { Router } from 'express';
import {
  assignLeadHandler,
  convertLeadHandler,
  createLeadHandler,
  deleteLeadHandler,
  getLeadHandler,
  listLeadsHandler,
  updateLeadHandler,
} from '../controllers/leadController.js';
import {
  attachDataScope,
  authenticate,
  requirePermission,
} from '../middleware/authMiddleware.js';
import { attachProjectContext } from '../middleware/projectMiddleware.js';
import { validate } from '../middleware/validateMiddleware.js';
import {
  assignLeadSchema,
  convertLeadSchema,
  createLeadSchema,
  leadIdParamSchema,
  listLeadsSchema,
  updateLeadSchema,
} from '../validators/leadValidators.js';

const router = Router();

router.use(authenticate, attachProjectContext({ required: false }));

router.get(
  '/',
  requirePermission('leads.view'),
  attachDataScope(),
  validate(listLeadsSchema),
  listLeadsHandler,
);
router.get(
  '/:id',
  requirePermission('leads.view'),
  attachDataScope(),
  validate(leadIdParamSchema),
  getLeadHandler,
);
router.post(
  '/',
  requirePermission('leads.create'),
  validate(createLeadSchema),
  createLeadHandler,
);
router.put(
  '/:id',
  requirePermission('leads.edit'),
  attachDataScope(),
  validate(updateLeadSchema),
  updateLeadHandler,
);
router.delete(
  '/:id',
  requirePermission('leads.delete'),
  attachDataScope(),
  validate(leadIdParamSchema),
  deleteLeadHandler,
);
router.patch(
  '/:id/assign',
  requirePermission('leads.assign'),
  attachDataScope(),
  validate(assignLeadSchema),
  assignLeadHandler,
);
router.post(
  '/:id/convert',
  requirePermission('leads.convert'),
  attachDataScope(),
  validate(convertLeadSchema),
  convertLeadHandler,
);

export default router;
