import { Router } from 'express';
import {
  completeFollowUpHandler,
  createFollowUpHandler,
  deleteFollowUpHandler,
  listFollowUpsHandler,
  updateFollowUpHandler,
} from '../controllers/followUpController.js';
import {
  attachDataScope,
  authenticate,
  requirePermission,
} from '../middleware/authMiddleware.js';
import { attachProjectContext } from '../middleware/projectMiddleware.js';
import { validate } from '../middleware/validateMiddleware.js';
import {
  createFollowUpSchema,
  followUpIdParamSchema,
  listFollowUpsSchema,
  updateFollowUpSchema,
} from '../validators/followUpValidators.js';

const router = Router();

router.use(authenticate, attachProjectContext({ required: false }));

router.get(
  '/',
  requirePermission('follow_ups.view'),
  attachDataScope(),
  validate(listFollowUpsSchema),
  listFollowUpsHandler,
);
router.post(
  '/',
  requirePermission('follow_ups.create'),
  validate(createFollowUpSchema),
  createFollowUpHandler,
);
router.put(
  '/:id',
  requirePermission('follow_ups.edit'),
  attachDataScope(),
  validate(updateFollowUpSchema),
  updateFollowUpHandler,
);
router.patch(
  '/:id/complete',
  requirePermission('follow_ups.edit'),
  attachDataScope(),
  validate(followUpIdParamSchema),
  completeFollowUpHandler,
);
router.delete(
  '/:id',
  requirePermission('follow_ups.delete'),
  attachDataScope(),
  validate(followUpIdParamSchema),
  deleteFollowUpHandler,
);

export default router;
