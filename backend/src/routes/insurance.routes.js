import { Router } from 'express';
import InsuranceController from '../controllers/insurance.controller.js';
import { uploadInsuranceDocsMiddleware } from '../middleware/upload.middleware.js';
import { authenticateRequest } from '../middleware/auth.middleware.js';

const router = Router();

// GET /api/insurance - List all insurance policies + documents
router.get('/', InsuranceController.listAll);

// GET /api/insurance/:deviceId - Get policy + documents for a vehicle
router.get('/:deviceId', InsuranceController.getByDeviceId);

// PUT /api/insurance/:deviceId - Create or update policy for a vehicle
router.put('/:deviceId', authenticateRequest, InsuranceController.upsertByDeviceId);

// DELETE /api/insurance/:deviceId - Delete policy and all its uploaded documents
router.delete('/:deviceId', authenticateRequest, InsuranceController.deleteByDeviceId);

// POST /api/insurance/:deviceId/renew - Renew policy (+1 year)
router.post('/:deviceId/renew', authenticateRequest, InsuranceController.renewByDeviceId);

// POST /api/insurance/:deviceId/documents - Upload policy documents (PDF / images)
router.post(
  '/:deviceId/documents',
  authenticateRequest,
  uploadInsuranceDocsMiddleware,
  InsuranceController.uploadDocuments
);

// DELETE /api/insurance/:deviceId/documents/:docId - Delete policy document
router.delete(
  '/:deviceId/documents/:docId',
  authenticateRequest,
  InsuranceController.deleteDocument
);

export default router;

