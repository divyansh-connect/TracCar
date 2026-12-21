import { Router } from 'express';
import ReminderController from '../controllers/reminder.controller.js';
import { authenticateRequest } from '../middleware/auth.middleware.js';

const router = Router();

router.get('/', ReminderController.listAll);
router.post('/', authenticateRequest, ReminderController.createReminder);
router.put('/:id', authenticateRequest, ReminderController.updateReminder);
router.post('/:id/renew', authenticateRequest, ReminderController.renewReminder);
router.delete('/:id', authenticateRequest, ReminderController.deleteReminder);

export default router;

