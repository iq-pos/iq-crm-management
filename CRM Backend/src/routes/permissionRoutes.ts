import { Router } from 'express';
import { permissionCatalogHandler } from '../controllers/rbacController.js';
import {
  authenticate,
  requireSuperAdmin,
} from '../middleware/authMiddleware.js';

const router = Router();

router.use(authenticate, requireSuperAdmin);
router.get('/', permissionCatalogHandler);
router.get('/catalog', permissionCatalogHandler);

export default router;
