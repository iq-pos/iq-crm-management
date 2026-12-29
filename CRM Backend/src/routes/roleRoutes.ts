import { Router } from 'express';
import { listRolesHandler } from '../controllers/rbacController.js';
import {
  authenticate,
  requireSuperAdmin,
} from '../middleware/authMiddleware.js';

const router = Router();

router.use(authenticate, requireSuperAdmin);
router.get('/', listRolesHandler);

export default router;
