import { Router } from 'express';
import FuelLogController from '../controllers/fuelLog.controller.js';
import { authenticateRequest } from '../middleware/auth.middleware.js';

const router = Router();

// GET /api/fuel-logs - List all refueling logs (optional ?deviceId=)
router.get('/', FuelLogController.listAll);

// POST /api/fuel-logs - Create refueling log
router.post('/', authenticateRequest, FuelLogController.createRecord);

// PUT /api/fuel-logs/:id - Update refueling log
router.put('/:id', authenticateRequest, FuelLogController.updateRecord);

// DELETE /api/fuel-logs/:id - Delete refueling log
router.delete('/:id', authenticateRequest, FuelLogController.deleteRecord);

export default router;

