import { Router } from 'express';
import FuelTankController from '../controllers/fuelTank.controller.js';
import { authenticateRequest } from '../middleware/auth.middleware.js';

const router = Router();

router.get('/', FuelTankController.listAll);
router.post('/', authenticateRequest, FuelTankController.createTank);
router.post('/:id/delivery', authenticateRequest, FuelTankController.recordDelivery);
router.post('/:id/correct', authenticateRequest, FuelTankController.correctLevel);
router.delete('/entries/:entryId', authenticateRequest, FuelTankController.deleteEntry);
router.delete('/:id', authenticateRequest, FuelTankController.deleteTank);

export default router;

