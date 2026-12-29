import { Router } from 'express';
import {
  createMeetingHandler,
  deleteMeetingHandler,
  listMeetingsHandler,
  updateMeetingHandler,
  updateMeetingStatusHandler,
} from '../controllers/meetingController.js';
import {
  attachDataScope,
  authenticate,
  requirePermission,
} from '../middleware/authMiddleware.js';
import { attachProjectContext } from '../middleware/projectMiddleware.js';
import { validate } from '../middleware/validateMiddleware.js';
import {
  createMeetingSchema,
  listMeetingsSchema,
  meetingIdParamSchema,
  updateMeetingSchema,
  updateMeetingStatusSchema,
} from '../validators/meetingValidators.js';

const router = Router();

router.use(authenticate, attachProjectContext({ required: false }));

router.get(
  '/',
  requirePermission('meetings.view'),
  attachDataScope(),
  validate(listMeetingsSchema),
  listMeetingsHandler,
);
router.post(
  '/',
  requirePermission('meetings.create'),
  validate(createMeetingSchema),
  createMeetingHandler,
);
router.put(
  '/:id',
  requirePermission('meetings.edit'),
  attachDataScope(),
  validate(updateMeetingSchema),
  updateMeetingHandler,
);
router.patch(
  '/:id/status',
  requirePermission('meetings.edit'),
  attachDataScope(),
  validate(updateMeetingStatusSchema),
  updateMeetingStatusHandler,
);
router.delete(
  '/:id',
  requirePermission('meetings.delete'),
  attachDataScope(),
  validate(meetingIdParamSchema),
  deleteMeetingHandler,
);

export default router;
