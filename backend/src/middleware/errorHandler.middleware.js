import multer from 'multer';
import { cleanupFiles } from '../utils/fileHelper.js';

export function errorHandler(err, req, res, next) {
  // If files were uploaded during this request, ensure they are cleaned up on error
  if (req.files && Array.isArray(req.files) && req.files.length > 0) {
    cleanupFiles(req.files).catch(() => {});
  } else if (req.file) {
    cleanupFiles([req.file]).catch(() => {});
  }

  // Multer Errors
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({
        success: false,
        message: 'File size limit exceeded. Maximum file size is 10MB per photo.'
      });
    }
    if (err.code === 'LIMIT_FILE_COUNT') {
      return res.status(400).json({
        success: false,
        message: 'File count limit exceeded. Maximum 10 photos can be uploaded at once.'
      });
    }
    return res.status(400).json({
      success: false,
      message: `Upload error: ${err.message}`
    });
  }

  // Custom validation or business errors
  const statusCode = err.statusCode || (err.status ? Number(err.status) : 500);
  const message = err.message || 'Internal server error occurred.';

  if (statusCode >= 500) {
    console.error('[Internal Server Error]', err);
  }

  res.status(statusCode).json({
    success: false,
    message
  });
}
