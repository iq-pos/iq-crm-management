import { Router } from 'express';
import {
  archiveProjectHandler,
  assignProjectMemberHandler,
  createProjectHandler,
  getProjectHandler,
  listProjectMemberOptionsHandler,
  listProjectMembersHandler,
  listProjectsHandler,
  removeProjectMemberHandler,
  resetProjectMemberPermsHandler,
  updateProjectHandler,
  updateProjectMemberHandler,
} from '../controllers/projectController.js';
import {
  authenticate,
  requireSuperAdmin,
} from '../middleware/authMiddleware.js';
import {
  attachProjectContext,
  requireProjectAdminOrPermission,
} from '../middleware/projectMiddleware.js';
import { validate } from '../middleware/validateMiddleware.js';
import {
  assignProjectMemberSchema,
  createProjectSchema,
  listProjectsSchema,
  projectIdParamSchema,
  projectMemberParamSchema,
  updateProjectMemberSchema,
  updateProjectSchema,
} from '../validators/projectValidators.js';

const router = Router();

router.use(authenticate);

// List strictly assigned projects (Super Admin sees all)
router.get(
  '/',
  attachProjectContext({ required: false }),
  validate(listProjectsSchema),
  listProjectsHandler,
);

router.get('/:id', validate(projectIdParamSchema), getProjectHandler);

// Create / Update / Archive projects (Super Admin only)
router.post(
  '/',
  requireSuperAdmin,
  validate(createProjectSchema),
  createProjectHandler,
);
router.put(
  '/:id',
  requireSuperAdmin,
  validate(updateProjectSchema),
  updateProjectHandler,
);
router.delete(
  '/:id',
  requireSuperAdmin,
  validate(projectIdParamSchema),
  archiveProjectHandler,
);

// Project-assigned assignee options (for Leads/Deals/Bugs dropdowns)
router.get(
  '/:id/options',
  validate(projectIdParamSchema),
  listProjectMemberOptionsHandler,
);

// Project Member Assignment & Per-Project Permission Matrix
router.get(
  '/:id/members',
  validate(projectIdParamSchema),
  requireProjectAdminOrPermission('projects.assign_users'),
  listProjectMembersHandler,
);
router.post(
  '/:id/members',
  validate(assignProjectMemberSchema),
  requireProjectAdminOrPermission('projects.assign_users'),
  assignProjectMemberHandler,
);
router.put(
  '/:id/members/:userId',
  validate(updateProjectMemberSchema),
  requireProjectAdminOrPermission('projects.manage_permissions'),
  updateProjectMemberHandler,
);
router.post(
  '/:id/members/:userId/reset-permissions',
  validate(projectMemberParamSchema),
  requireProjectAdminOrPermission('projects.manage_permissions'),
  resetProjectMemberPermsHandler,
);
router.delete(
  '/:id/members/:userId',
  validate(projectMemberParamSchema),
  requireProjectAdminOrPermission('projects.assign_users'),
  removeProjectMemberHandler,
);

export default router;
