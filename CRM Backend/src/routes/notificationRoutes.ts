import { Router } from 'express';
import {
  listNotificationsHandler,
  listNotificationsSchema,
  markAllReadHandler,
  markReadHandler,
  notificationIdParamSchema,
} from '../controllers/notificationController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { validate } from '../middleware/validateMiddleware.js';

const router = Router();

router.use(authenticate);

router.get('/', validate(listNotificationsSchema), listNotificationsHandler);
router.patch('/read-all', markAllReadHandler);
router.patch('/:id/read', validate(notificationIdParamSchema), markReadHandler);

export default router;
