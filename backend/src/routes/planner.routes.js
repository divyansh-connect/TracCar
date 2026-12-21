import { Router } from 'express';
import PlannerController from '../controllers/planner.controller.js';
import { authenticateRequest } from '../middleware/auth.middleware.js';

const router = Router();

router.get('/', PlannerController.listAll);
router.post('/', authenticateRequest, PlannerController.createTask);
router.put('/:id', authenticateRequest, PlannerController.updateTask);
router.put('/:id/status', authenticateRequest, PlannerController.updateStatus);
router.patch('/:id/status', authenticateRequest, PlannerController.updateStatus);
router.delete('/:id', authenticateRequest, PlannerController.deleteTask);

export default router;

