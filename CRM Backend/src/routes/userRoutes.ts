import { Router } from 'express';
import {
  createUserHandler,
  getUserHandler,
  listUsersHandler,
  resetUserPasswordHandler,
  resetUserPermissionsHandler,
  toggleUserStatusHandler,
  updateUserHandler,
  updateUserPermissionsHandler,
} from '../controllers/userController.js';
import {
  authenticate,
  requireSuperAdmin,
} from '../middleware/authMiddleware.js';
import { validate } from '../middleware/validateMiddleware.js';
import {
  createUserSchema,
  idParamSchema,
  listUsersSchema,
  resetPasswordSchema,
  toggleUserStatusSchema,
  updateUserPermissionsSchema,
  updateUserSchema,
} from '../validators/userValidators.js';

const router = Router();

router.use(authenticate, requireSuperAdmin);

router.get('/', validate(listUsersSchema), listUsersHandler);
router.get('/:id', validate(idParamSchema), getUserHandler);
router.post('/', validate(createUserSchema), createUserHandler);
router.put('/:id', validate(updateUserSchema), updateUserHandler);
router.put(
  '/:id/permissions',
  validate(updateUserPermissionsSchema),
  updateUserPermissionsHandler,
);
router.post(
  '/:id/reset-permissions',
  validate(idParamSchema),
  resetUserPermissionsHandler,
);
router.patch(
  '/:id/status',
  validate(toggleUserStatusSchema),
  toggleUserStatusHandler,
);
router.post(
  '/:id/reset-password',
  validate(resetPasswordSchema),
  resetUserPasswordHandler,
);

export default router;
