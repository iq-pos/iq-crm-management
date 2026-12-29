import { Router } from 'express';
import {
  listRepOptionsHandler,
  listSalesTeamHandler,
} from '../controllers/salesTeamController.js';
import {
  attachDataScope,
  authenticate,
  requireAnyPermission,
  requirePermission,
} from '../middleware/authMiddleware.js';
import { attachProjectContext } from '../middleware/projectMiddleware.js';

const router = Router();

router.use(authenticate, attachProjectContext({ required: false }));

router.get(
  '/options',
  requireAnyPermission([
    'leads.assign',
    'leads.create',
    'deals.assign',
    'deals.create',
    'customers.edit',
    'customers.create',
    'follow_ups.create',
    'meetings.create',
    'bugs.create',
    'bugs.assign',
    'sales_team.view',
  ]),
  listRepOptionsHandler,
);

router.get(
  '/',
  requirePermission('sales_team.view'),
  attachDataScope(),
  listSalesTeamHandler,
);

export default router;
