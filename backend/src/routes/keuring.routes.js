import { Router } from 'express';
import KeuringController from '../controllers/keuring.controller.js';
import { uploadKeuringFileMiddleware } from '../middleware/upload.middleware.js';
import { authenticateRequest } from '../middleware/auth.middleware.js';

const router = Router();

// GET /api/keuring - List keuring records (optional ?deviceId=)
router.get('/', KeuringController.listAll);

// POST /api/keuring - Create keuring record (with optional file attachment)
router.post('/', authenticateRequest, uploadKeuringFileMiddleware, KeuringController.createRecord);

// PUT /api/keuring/:id - Update keuring record (with optional file attachment)
router.put('/:id', authenticateRequest, uploadKeuringFileMiddleware, KeuringController.updateRecord);

// DELETE /api/keuring/device/:deviceId - Delete all keuring records & files for a vehicle
router.delete('/device/:deviceId', authenticateRequest, KeuringController.deleteByDeviceId);

// DELETE /api/keuring/:id - Delete keuring record
router.delete('/:id', authenticateRequest, KeuringController.deleteRecord);

export default router;

