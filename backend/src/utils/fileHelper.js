import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { UPLOAD_DIR_PATH } from '../config/env.js';

/**
 * Check if a given candidate path is strictly within the allowed upload directory
 * to prevent directory traversal attacks.
 */
export function isPathInsideUploadDir(targetPath) {
  const resolvedTarget = path.resolve(targetPath);
  const resolvedBase = path.resolve(UPLOAD_DIR_PATH);
  return resolvedTarget.startsWith(resolvedBase + path.sep) || resolvedTarget === resolvedBase;
}

/**
 * Generate a cryptographically random, sanitized filename preserving the extension
 */
export function generateSafeFilename(originalName) {
  const ext = path.extname(originalName || '').toLowerCase();
  const safeExt = ['.jpg', '.jpeg', '.png', '.webp', '.gif'].includes(ext) ? ext : '.jpg';
  const randomHex = crypto.randomBytes(16).toString('hex');
  const timestamp = Date.now();
  return `${timestamp}-${randomHex}${safeExt}`;
}

/**
 * Safely delete a file from disk with path traversal verification
 */
export async function deleteFileSafely(relativeOrAbsolutePath) {
  try {
    const fullPath = path.isAbsolute(relativeOrAbsolutePath)
      ? path.resolve(relativeOrAbsolutePath)
      : path.resolve(UPLOAD_DIR_PATH, relativeOrAbsolutePath.replace(/^\/+/, ''));

    if (!isPathInsideUploadDir(fullPath)) {
      console.error(`[Security Warning] Blocked path traversal deletion attempt: ${relativeOrAbsolutePath}`);
      return false;
    }

    if (fs.existsSync(fullPath)) {
      await fs.promises.unlink(fullPath);
      return true;
    }
  } catch (err) {
    console.warn(`[FileHelper] Could not delete file: ${relativeOrAbsolutePath}: ${err.message}`);
  }
  return false;
}

/**
 * Safely clean up multiple files (used when upload transaction fails)
 */
export async function cleanupFiles(fileList = []) {
  for (const file of fileList) {
    const p = file.path || file.filePath;
    if (p) {
      await deleteFileSafely(p);
    }
  }
}

/**
 * Ensure a directory exists synchronously or asynchronously
 */
export function ensureDirSync(dirPath) {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
}

/**
 * Safely remove an entire vehicle upload folder if within UPLOAD_DIR
 */
export async function deleteVehicleDirectorySafely(deviceId) {
  try {
    const dirPath = path.resolve(UPLOAD_DIR_PATH, 'vehicles', String(deviceId));
    if (!isPathInsideUploadDir(dirPath)) {
      console.error(`[Security Warning] Blocked path traversal directory removal: ${dirPath}`);
      return false;
    }
    if (fs.existsSync(dirPath)) {
      await fs.promises.rm(dirPath, { recursive: true, force: true });
      return true;
    }
  } catch (err) {
    console.warn(`[FileHelper] Could not remove vehicle directory for device #${deviceId}:`, err.message);
  }
  return false;
}
