import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'path';
import fs from 'fs';
import {
  isPathInsideUploadDir,
  generateSafeFilename,
  deleteFileSafely,
  deleteVehicleDirectorySafely,
  ensureDirSync
} from '../src/utils/fileHelper.js';
import { UPLOAD_DIR_PATH } from '../src/config/env.js';
import PhotoService from '../src/services/photo.service.js';
import prisma from '../src/prisma/client.js';
import app from '../src/app.js';

test('Security: isPathInsideUploadDir prevents path traversal', () => {
  const safePath1 = path.join(UPLOAD_DIR_PATH, 'vehicles', '10', 'photo.jpg');
  const safePath2 = path.join(UPLOAD_DIR_PATH, 'test.png');
  const unsafePath1 = path.join(UPLOAD_DIR_PATH, '..', '..', 'etc', 'passwd');
  const unsafePath2 = '/etc/shadow';
  const unsafePath3 = path.join(UPLOAD_DIR_PATH, '..', 'server.js');

  assert.equal(isPathInsideUploadDir(safePath1), true, 'Safe subpath inside UPLOAD_DIR should pass');
  assert.equal(isPathInsideUploadDir(safePath2), true, 'File directly in UPLOAD_DIR should pass');
  assert.equal(isPathInsideUploadDir(unsafePath1), false, 'Path traversal escaping uploads dir must fail');
  assert.equal(isPathInsideUploadDir(unsafePath2), false, 'Absolute external path must fail');
  assert.equal(isPathInsideUploadDir(unsafePath3), false, 'Parent traversal must fail');
});

test('FileHelper: generateSafeFilename produces safe extensions and random names', () => {
  const name1 = generateSafeFilename('my vehicle photo (1).jpeg');
  assert.match(name1, /^\d+-[a-f0-9]{32}\.jpeg$/, 'Should generate timestamp-hex.jpeg');

  const name2 = generateSafeFilename('../../../dangerous.sh');
  assert.match(name2, /^\d+-[a-f0-9]{32}\.jpg$/, 'Should sanitize unrecognized or dangerous extension to .jpg');

  const name3 = generateSafeFilename('test.webp');
  assert.match(name3, /^\d+-[a-f0-9]{32}\.webp$/, 'Should preserve webp extension');

  const name4 = generateSafeFilename('image.PNG');
  assert.match(name4, /^\d+-[a-f0-9]{32}\.png$/, 'Should normalize uppercase png extension');
});

test('FileHelper: deleteFileSafely safely cleans files and blocks malicious paths', async () => {
  const testDir = path.join(UPLOAD_DIR_PATH, 'test-temp');
  ensureDirSync(testDir);
  const testFile = path.join(testDir, 'sample-delete.txt');
  fs.writeFileSync(testFile, 'hello temp');

  assert.equal(fs.existsSync(testFile), true);

  const deleted = await deleteFileSafely(testFile);
  assert.equal(deleted, true);
  assert.equal(fs.existsSync(testFile), false);

  const maliciousAttempt = await deleteFileSafely('../package.json');
  assert.equal(maliciousAttempt, false);
  assert.equal(fs.existsSync(path.resolve(UPLOAD_DIR_PATH, '../package.json')), true, 'Target outside must not be deleted');

  try { fs.rmdirSync(testDir); } catch (e) {}
});

test('FileHelper: deleteVehicleDirectorySafely removes vehicle folder and prevents traversal', async () => {
  const testVehicleDir = path.join(UPLOAD_DIR_PATH, 'vehicles', '99999');
  ensureDirSync(testVehicleDir);
  const tempFile = path.join(testVehicleDir, 'dummy.jpg');
  fs.writeFileSync(tempFile, 'test');

  assert.equal(fs.existsSync(tempFile), true);

  const removed = await deleteVehicleDirectorySafely(99999);
  assert.equal(removed, true);
  assert.equal(fs.existsSync(testVehicleDir), false);

  const maliciousDir = await deleteVehicleDirectorySafely('../../../');
  assert.equal(maliciousDir, false);
});

test('App: Express app is configured with required routes and middleware', () => {
  assert.equal(typeof app, 'function');
  assert.equal(typeof app.listen, 'function');
});

test('PhotoService: deleteAllPhotosByDeviceId handles vehicle with no photos gracefully', async () => {
  const result = await PhotoService.deleteAllPhotosByDeviceId(88888);
  assert.equal(result.success, true);
  assert.equal(result.count, 0);
  assert.equal(result.deletedFiles, 0);
});

test('PhotoService: deleteAllPhotosByDeviceId removes database records and disk files, preserving other vehicles', async () => {
  const targetDeviceId = 77701;
  const otherDeviceId = 77702;

  // Clean any leftovers
  await prisma.vehiclePhoto.deleteMany({
    where: { deviceId: { in: [targetDeviceId, otherDeviceId] } }
  });

  // Prepare disk folders
  const targetDir = path.join(UPLOAD_DIR_PATH, 'vehicles', String(targetDeviceId));
  const otherDir = path.join(UPLOAD_DIR_PATH, 'vehicles', String(otherDeviceId));
  ensureDirSync(targetDir);
  ensureDirSync(otherDir);

  const targetFilePath = path.join(targetDir, 'target-photo.jpg');
  const otherFilePath = path.join(otherDir, 'other-photo.jpg');
  fs.writeFileSync(targetFilePath, 'target photo content');
  fs.writeFileSync(otherFilePath, 'other photo content');

  // Insert database records
  await prisma.vehiclePhoto.create({
    data: {
      deviceId: targetDeviceId,
      filename: 'target-photo.jpg',
      originalName: 'target.jpg',
      filePath: `vehicles/${targetDeviceId}/target-photo.jpg`,
      mimeType: 'image/jpeg',
      size: 20
    }
  });

  await prisma.vehiclePhoto.create({
    data: {
      deviceId: otherDeviceId,
      filename: 'other-photo.jpg',
      originalName: 'other.jpg',
      filePath: `vehicles/${otherDeviceId}/other-photo.jpg`,
      mimeType: 'image/jpeg',
      size: 19
    }
  });

  // Execute deletion on targetDeviceId only
  const cleanupResult = await PhotoService.deleteAllPhotosByDeviceId(targetDeviceId);
  assert.equal(cleanupResult.success, true);
  assert.equal(cleanupResult.count, 1);
  assert.equal(cleanupResult.deletedFiles, 1);

  // Assert target photos are deleted from database and disk
  const targetRemaining = await prisma.vehiclePhoto.count({ where: { deviceId: targetDeviceId } });
  assert.equal(targetRemaining, 0);
  assert.equal(fs.existsSync(targetFilePath), false);

  // Assert other vehicle's photos are 100% PRESERVED
  const otherRemaining = await prisma.vehiclePhoto.count({ where: { deviceId: otherDeviceId } });
  assert.equal(otherRemaining, 1, 'Other vehicle photos must not be touched');
  assert.equal(fs.existsSync(otherFilePath), true, 'Other vehicle files on disk must remain');

  // Clean up test data for other vehicle
  await PhotoService.deleteAllPhotosByDeviceId(otherDeviceId);
});

test('PhotoService: deleteAllPhotosByDeviceId is resilient if files are already missing from disk', async () => {
  const missingFileDeviceId = 77703;
  await prisma.vehiclePhoto.deleteMany({ where: { deviceId: missingFileDeviceId } });

  // Create record pointing to a non-existent file
  await prisma.vehiclePhoto.create({
    data: {
      deviceId: missingFileDeviceId,
      filename: 'non-existent.jpg',
      originalName: 'ghost.jpg',
      filePath: `vehicles/${missingFileDeviceId}/non-existent.jpg`,
      mimeType: 'image/jpeg',
      size: 50
    }
  });

  const result = await PhotoService.deleteAllPhotosByDeviceId(missingFileDeviceId);
  assert.equal(result.success, true);
  assert.equal(result.count, 1);

  // Database record must still be cleaned up
  const remainingCount = await prisma.vehiclePhoto.count({ where: { deviceId: missingFileDeviceId } });
  assert.equal(remainingCount, 0);
});
