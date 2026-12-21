import PhotoService from '../services/photo.service.js';

export class PhotoController {
  /**
   * GET /api/vehicles/:deviceId/photos
   */
  static async getPhotos(req, res, next) {
    try {
      const { deviceId } = req.params;
      const photos = await PhotoService.getPhotosByDeviceId(deviceId);

      return res.status(200).json({
        success: true,
        count: photos.length,
        maxLimit: 10,
        data: photos
      });
    } catch (err) {
      next(err);
    }
  }

  /**
   * POST /api/vehicles/:deviceId/photos
   */
  static async uploadPhotos(req, res, next) {
    try {
      const { deviceId } = req.params;
      const files = req.files || [];

      if (!files || files.length === 0) {
        return res.status(400).json({
          success: false,
          message: 'No photos provided. Please attach files under the form-data key "photos".'
        });
      }

      const createdPhotos = await PhotoService.addPhotosToDevice(deviceId, files);

      return res.status(201).json({
        success: true,
        message: `Successfully uploaded ${createdPhotos.length} photo(s).`,
        count: createdPhotos.length,
        data: createdPhotos
      });
    } catch (err) {
      next(err);
    }
  }

  /**
   * DELETE /api/vehicles/:deviceId/photos/:photoId
   */
  static async deletePhoto(req, res, next) {
    try {
      const { deviceId, photoId } = req.params;
      const result = await PhotoService.deletePhoto(deviceId, photoId);

      return res.status(200).json({
        success: true,
        message: result.message,
        data: result
      });
    } catch (err) {
      next(err);
    }
  }

  /**
   * DELETE /api/vehicles/:deviceId/photos
   */
  static async deleteAllPhotos(req, res, next) {
    try {
      const { deviceId } = req.params;
      const result = await PhotoService.deleteAllPhotosByDeviceId(deviceId);

      return res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }
}

export default PhotoController;
