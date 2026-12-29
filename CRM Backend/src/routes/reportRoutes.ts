import { Router } from 'express';
import {
  bugsReportHandler,
  exportReportCsvHandler,
  leadsReportHandler,
  salesReportHandler,
} from '../controllers/analyticsController.js';
import {
  attachDataScope,
  authenticate,
  requirePermission,
} from '../middleware/authMiddleware.js';
import { attachProjectContext } from '../middleware/projectMiddleware.js';
import { validate } from '../middleware/validateMiddleware.js';
import {
  reportBugsSchema,
  reportExportSchema,
  reportLeadsSchema,
  reportSalesSchema,
} from '../validators/analyticsValidators.js';

const router = Router();

router.use(authenticate, attachProjectContext({ required: false }), attachDataScope());

router.get(
  '/leads',
  requirePermission('reports.view'),
  validate(reportLeadsSchema),
  leadsReportHandler,
);
router.get(
  '/sales',
  requirePermission('reports.view'),
  validate(reportSalesSchema),
  salesReportHandler,
);
router.get(
  '/bugs',
  requirePermission('reports.view'),
  validate(reportBugsSchema),
  bugsReportHandler,
);
router.get(
  '/export',
  requirePermission('reports.export'),
  validate(reportExportSchema),
  exportReportCsvHandler,
);

export default router;
