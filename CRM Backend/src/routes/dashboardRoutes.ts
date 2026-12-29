import { Router } from 'express';
import {
  dashboardChartsHandler,
  dashboardSummaryHandler,
} from '../controllers/analyticsController.js';
import {
  attachDataScope,
  authenticate,
  requirePermission,
} from '../middleware/authMiddleware.js';
import { attachProjectContext } from '../middleware/projectMiddleware.js';
import { validate } from '../middleware/validateMiddleware.js';
import { dashboardRangeSchema } from '../validators/analyticsValidators.js';

const router = Router();

router.use(
  authenticate,
  attachProjectContext({ required: false }),
  requirePermission('dashboard.view'),
  attachDataScope(),
);

router.get('/summary', validate(dashboardRangeSchema), dashboardSummaryHandler);
router.get('/charts', validate(dashboardRangeSchema), dashboardChartsHandler);

export default router;
