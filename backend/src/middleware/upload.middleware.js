import multer from 'multer';
import path from 'path';
import { UPLOAD_DIR_PATH } from '../config/env.js';
import { generateSafeFilename, ensureDirSync } from '../utils/fileHelper.js';

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif'
]);

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10MB per file

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const rawDeviceId = req.params.deviceId;
    const deviceId = parseInt(rawDeviceId, 10);

    if (isNaN(deviceId) || deviceId <= 0) {
      return cb(new Error('Invalid deviceId provided in URL parameter'));
    }

    // Vehicle specific subdirectory: uploads/vehicles/<deviceId>
    const targetDir = path.join(UPLOAD_DIR_PATH, 'vehicles', String(deviceId));
    try {
      ensureDirSync(targetDir);
      cb(null, targetDir);
    } catch (err) {
      cb(err);
    }
  },
  filename: (req, file, cb) => {
    try {
      const safeName = generateSafeFilename(file.originalname);
      cb(null, safeName);
    } catch (err) {
      cb(err);
    }
  }
});

const fileFilter = (req, file, cb) => {
  if (ALLOWED_MIME_TYPES.has(file.mimetype.toLowerCase())) {
    cb(null, true);
  } else {
    cb(new Error(`Invalid file type: "${file.mimetype}". Only JPEG, PNG, WEBP, and GIF images are allowed.`));
  }
};

export const uploadPhotosMiddleware = multer({
  storage,
  limits: {
    fileSize: MAX_FILE_SIZE_BYTES,
    files: 10
  },
  fileFilter
}).array('photos', 10);

const DOC_ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'application/pdf'
]);

const makeDocStorage = (folderName) => multer.diskStorage({
  destination: (req, file, cb) => {
    const rawDeviceId = req.params.deviceId || req.body?.deviceId || 'general';
    const safeSub = String(rawDeviceId).replace(/[^a-zA-Z0-9_-]/g, '') || 'general';
    const targetDir = path.join(UPLOAD_DIR_PATH, folderName, safeSub);
    try {
      ensureDirSync(targetDir);
      cb(null, targetDir);
    } catch (err) {
      cb(err);
    }
  },
  filename: (req, file, cb) => {
    try {
      const safeName = generateSafeFilename(file.originalname);
      cb(null, safeName);
    } catch (err) {
      cb(err);
    }
  }
});

const docFileFilter = (req, file, cb) => {
  if (DOC_ALLOWED_MIME_TYPES.has(file.mimetype.toLowerCase())) {
    cb(null, true);
  } else {
    cb(new Error(`Invalid file type: "${file.mimetype}". Only PDF, JPEG, PNG, WEBP, and GIF are allowed.`));
  }
};

export const uploadInsuranceDocsMiddleware = multer({
  storage: makeDocStorage('insurance'),
  limits: { fileSize: MAX_FILE_SIZE_BYTES, files: 10 },
  fileFilter: docFileFilter
}).array('files', 10);

export const uploadKeuringFileMiddleware = multer({
  storage: makeDocStorage('keuring'),
  limits: { fileSize: MAX_FILE_SIZE_BYTES, files: 1 },
  fileFilter: docFileFilter
}).single('file');
