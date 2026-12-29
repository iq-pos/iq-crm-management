import { Router } from 'express';
import {
  createDealHandler,
  deleteDealHandler,
  listDealsHandler,
  updateDealHandler,
  updateDealStageHandler,
} from '../controllers/dealController.js';
import {
  attachDataScope,
  authenticate,
  requirePermission,
} from '../middleware/authMiddleware.js';
import { attachProjectContext } from '../middleware/projectMiddleware.js';
import { validate } from '../middleware/validateMiddleware.js';
import {
  createDealSchema,
  dealIdParamSchema,
  listDealsSchema,
  updateDealSchema,
  updateDealStageSchema,
} from '../validators/dealValidators.js';

const router = Router();

router.use(authenticate, attachProjectContext({ required: false }));

router.get(
  '/',
  requirePermission('deals.view'),
  attachDataScope(),
  validate(listDealsSchema),
  listDealsHandler,
);
router.post(
  '/',
  requirePermission('deals.create'),
  validate(createDealSchema),
  createDealHandler,
);
router.put(
  '/:id',
  requirePermission('deals.edit'),
  attachDataScope(),
  validate(updateDealSchema),
  updateDealHandler,
);
router.patch(
  '/:id/stage',
  requirePermission('deals.edit'),
  attachDataScope(),
  validate(updateDealStageSchema),
  updateDealStageHandler,
);
router.delete(
  '/:id',
  requirePermission('deals.delete'),
  attachDataScope(),
  validate(dealIdParamSchema),
  deleteDealHandler,
);

export default router;
