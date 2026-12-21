import path from 'path';
import prisma from '../prisma/client.js';
import { deleteFileSafely, cleanupFiles, deleteVehicleDirectorySafely } from '../utils/fileHelper.js';

const MAX_PHOTOS_PER_VEHICLE = 10;

/**
 * Service for Vehicle Photo Album operations
 */
export class PhotoService {
  /**
   * Get all photos for a specific Traccar device ID
   */
  static async getPhotosByDeviceId(deviceId) {
    const numericDeviceId = parseInt(deviceId, 10);
    if (isNaN(numericDeviceId) || numericDeviceId <= 0) {
      const err = new Error('Invalid vehicle device ID');
      err.statusCode = 400;
      throw err;
    }

    const photos = await prisma.vehiclePhoto.findMany({
      where: { deviceId: numericDeviceId },
      orderBy: { createdAt: 'desc' }
    });

    return photos.map(p => ({
      ...p,
      url: `/uploads/${p.filePath.replace(/^\/+/, '')}`
    }));
  }

  /**
   * Save uploaded photos for a specific vehicle with 10-photo limit enforcement
   */
  static async addPhotosToDevice(deviceId, files = []) {
    const numericDeviceId = parseInt(deviceId, 10);
    if (isNaN(numericDeviceId) || numericDeviceId <= 0) {
      await cleanupFiles(files);
      const err = new Error('Invalid vehicle device ID');
      err.statusCode = 400;
      throw err;
    }

    if (!files || files.length === 0) {
      const err = new Error('No photo files were provided for upload');
      err.statusCode = 400;
      throw err;
    }

    // Atomic limit check and insertion inside transaction
    try {
      const createdRecords = await prisma.$transaction(async (tx) => {
        // 1. Check existing count for this vehicle
        const existingCount = await tx.vehiclePhoto.count({
          where: { deviceId: numericDeviceId }
        });

        const totalAfter = existingCount + files.length;
        if (totalAfter > MAX_PHOTOS_PER_VEHICLE) {
          const remainingAllowed = Math.max(0, MAX_PHOTOS_PER_VEHICLE - existingCount);
          const err = new Error(
            `Photo limit exceeded. Vehicle currently has ${existingCount}/10 photos. You can only add up to ${remainingAllowed} more photo(s).`
          );
          err.statusCode = 400;
          throw err;
        }

        // 2. Prepare database records
        const recordsToCreate = files.map((file) => {
          // relative path under uploads, e.g., "vehicles/123/safeName.jpg"
          const relativePath = path.join('vehicles', String(numericDeviceId), file.filename);

          return {
            deviceId: numericDeviceId,
            filename: file.filename,
            originalName: file.originalname || file.filename,
            filePath: relativePath,
            mimeType: file.mimetype,
            size: file.size
          };
        });

        // 3. Insert records
        const created = [];
        for (const item of recordsToCreate) {
          const rec = await tx.vehiclePhoto.create({
            data: item
          });
          created.push({
            ...rec,
            url: `/uploads/${rec.filePath.replace(/^\/+/, '')}`
          });
        }

        return created;
      });

      return createdRecords;
    } catch (err) {
      // If transaction failed or limit exceeded, clean up newly written files to prevent orphaned files
      await cleanupFiles(files);
      throw err;
    }
  }

  /**
   * Delete a single vehicle photo by photo ID and device ID
   */
  static async deletePhoto(deviceId, photoId) {
    const numericDeviceId = parseInt(deviceId, 10);
    const numericPhotoId = parseInt(photoId, 10);

    if (isNaN(numericDeviceId) || numericDeviceId <= 0) {
      const err = new Error('Invalid vehicle device ID');
      err.statusCode = 400;
      throw err;
    }

    if (isNaN(numericPhotoId) || numericPhotoId <= 0) {
      const err = new Error('Invalid photo ID');
      err.statusCode = 400;
      throw err;
    }

    // Find the photo and confirm device association
    const photo = await prisma.vehiclePhoto.findFirst({
      where: {
        id: numericPhotoId,
        deviceId: numericDeviceId
      }
    });

    if (!photo) {
      const err = new Error('Photo not found for the specified vehicle');
      err.statusCode = 404;
      throw err;
    }

    // Delete database record first
    await prisma.vehiclePhoto.delete({
      where: { id: numericPhotoId }
    });

    // Delete file from disk safely
    await deleteFileSafely(photo.filePath);

    return {
      id: numericPhotoId,
      deviceId: numericDeviceId,
      message: 'Photo deleted successfully'
    };
  }

  /**
   * Delete all photos and files for a specific Traccar vehicle device ID
   */
  static async deleteAllPhotosByDeviceId(deviceId) {
    const numericDeviceId = parseInt(deviceId, 10);
    if (isNaN(numericDeviceId) || numericDeviceId <= 0) {
      const err = new Error('Invalid vehicle device ID');
      err.statusCode = 400;
      throw err;
    }

    // 1. Find all photo records associated with this vehicle
    const photos = await prisma.vehiclePhoto.findMany({
      where: { deviceId: numericDeviceId }
    });

    // 2. Delete database records
    const deleteResult = await prisma.vehiclePhoto.deleteMany({
      where: { deviceId: numericDeviceId }
    });

    // 3. Delete each file from disk safely
    let deletedFilesCount = 0;
    for (const photo of photos) {
      const deleted = await deleteFileSafely(photo.filePath);
      if (deleted) deletedFilesCount++;
    }

    // 4. Remove the vehicle's upload folder if it exists
    await deleteVehicleDirectorySafely(numericDeviceId);

    return {
      success: true,
      deviceId: numericDeviceId,
      count: deleteResult.count,
      deletedFiles: deletedFilesCount,
      message: deleteResult.count > 0
        ? `Successfully deleted ${deleteResult.count} photo(s) for vehicle #${numericDeviceId}`
        : `No photos were stored for vehicle #${numericDeviceId}`
    };
  }
}

export default PhotoService;
