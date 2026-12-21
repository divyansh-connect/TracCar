import { Router } from 'express';
import PhotoController from '../controllers/photo.controller.js';
import { uploadPhotosMiddleware } from '../middleware/upload.middleware.js';
import { authenticateRequest } from '../middleware/auth.middleware.js';

const router = Router({ mergeParams: true });

// GET /api/vehicles/:deviceId/photos - List photos for vehicle
router.get('/:deviceId/photos', PhotoController.getPhotos);

// POST /api/vehicles/:deviceId/photos - Upload photos (up to 10 max per vehicle)
router.post(
  '/:deviceId/photos',
  authenticateRequest,
  uploadPhotosMiddleware,
  PhotoController.uploadPhotos
);

// DELETE /api/vehicles/:deviceId/photos - Delete all photos for a vehicle
router.delete(
  '/:deviceId/photos',
  authenticateRequest,
  PhotoController.deleteAllPhotos
);

// DELETE /api/vehicles/:deviceId/photos/:photoId - Delete a photo
router.delete(
  '/:deviceId/photos/:photoId',
  authenticateRequest,
  PhotoController.deletePhoto
);

export default router;
