import { Router } from 'express';
import {
  createCustomerHandler,
  deleteCustomerHandler,
  getCustomerHandler,
  listCustomersHandler,
  reassignCustomerOwnerHandler,
  updateCustomerHandler,
} from '../controllers/customerController.js';
import {
  attachDataScope,
  authenticate,
  requirePermission,
} from '../middleware/authMiddleware.js';
import { attachProjectContext } from '../middleware/projectMiddleware.js';
import { validate } from '../middleware/validateMiddleware.js';
import {
  assignCustomerOwnerSchema,
  createCustomerSchema,
  customerIdParamSchema,
  listCustomersSchema,
  updateCustomerSchema,
} from '../validators/customerValidators.js';

const router = Router();

router.use(authenticate, attachProjectContext({ required: false }));

router.get(
  '/',
  requirePermission('customers.view'),
  attachDataScope(),
  validate(listCustomersSchema),
  listCustomersHandler,
);
router.get(
  '/:id',
  requirePermission('customers.view'),
  attachDataScope(),
  validate(customerIdParamSchema),
  getCustomerHandler,
);
router.post(
  '/',
  requirePermission('customers.create'),
  validate(createCustomerSchema),
  createCustomerHandler,
);
router.put(
  '/:id',
  requirePermission('customers.edit'),
  attachDataScope(),
  validate(updateCustomerSchema),
  updateCustomerHandler,
);
router.patch(
  '/:id/owner',
  requirePermission('customers.edit'),
  attachDataScope(),
  validate(assignCustomerOwnerSchema),
  reassignCustomerOwnerHandler,
);
router.delete(
  '/:id',
  requirePermission('customers.delete'),
  attachDataScope(),
  validate(customerIdParamSchema),
  deleteCustomerHandler,
);

export default router;
