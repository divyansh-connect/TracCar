import { Router } from 'express';
import VehicleDetailsController from '../controllers/vehicleDetails.controller.js';
import { authenticateRequest } from '../middleware/auth.middleware.js';

const router = Router({ mergeParams: true });

// GET /api/vehicles/details - List all vehicle details
router.get('/details', VehicleDetailsController.listAll);

// GET /api/vehicles/:deviceId/details - Get details for a specific device
router.get('/:deviceId/details', VehicleDetailsController.getByDeviceId);

// PUT /api/vehicles/:deviceId/details - Upsert details for a specific device
router.put('/:deviceId/details', authenticateRequest, VehicleDetailsController.upsertByDeviceId);

// DELETE /api/vehicles/:deviceId/details - Delete details for a specific device
router.delete('/:deviceId/details', authenticateRequest, VehicleDetailsController.deleteByDeviceId);

export default router;

