import { Router } from 'express';
import MaintenanceLogController from '../controllers/maintenanceLog.controller.js';
import { authenticateRequest } from '../middleware/auth.middleware.js';

const router = Router();

// GET /api/maintenance-logs - List all service/repair logs (optional ?deviceId=)
router.get('/', MaintenanceLogController.listAll);

// POST /api/maintenance-logs - Create service/repair log
router.post('/', authenticateRequest, MaintenanceLogController.createRecord);

// PUT /api/maintenance-logs/:id - Update service/repair log
router.put('/:id', authenticateRequest, MaintenanceLogController.updateRecord);

// PUT /api/maintenance-logs/:id/status - Update status
router.put('/:id/status', authenticateRequest, MaintenanceLogController.updateStatus);
router.patch('/:id/status', authenticateRequest, MaintenanceLogController.updateStatus);

// DELETE /api/maintenance-logs/:id - Delete service/repair log
router.delete('/:id', authenticateRequest, MaintenanceLogController.deleteRecord);

export default router;

