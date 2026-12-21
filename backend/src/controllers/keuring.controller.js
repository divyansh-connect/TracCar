import fs from 'fs';
import path from 'path';
import prisma from '../prisma/client.js';
import { UPLOAD_DIR_PATH } from '../config/env.js';

const toNullableString = (val) => {
  if (val === undefined || val === null) return null;
  const s = String(val).trim();
  return s === '' ? null : s;
};

const removeFileIfExists = (relativePath) => {
  if (!relativePath) return;
  const clean = relativePath.replace(/^\/+uploads\/+/, '');
  const fullPath = path.join(UPLOAD_DIR_PATH, clean);
  if (fs.existsSync(fullPath)) {
    try {
      fs.unlinkSync(fullPath);
    } catch (e) {}
  }
};

export const KeuringController = {
  async listAll(req, res, next) {
    try {
      const deviceIdParam = req.query.deviceId ? parseInt(req.query.deviceId, 10) : null;
      const where = deviceIdParam && !isNaN(deviceIdParam) ? { deviceId: deviceIdParam } : {};

      const records = await prisma.keuringRecord.findMany({
        where,
        orderBy: { createdAt: 'desc' }
      });
      res.status(200).json({ success: true, data: records });
    } catch (err) {
      next(err);
    }
  },

  async createRecord(req, res, next) {
    try {
      const b = req.body || {};
      const deviceId = parseInt(b.deviceId, 10);
      if (isNaN(deviceId) || deviceId <= 0) {
        return res.status(400).json({ success: false, message: 'Valid deviceId is required' });
      }
      if (!b.certificateId || !String(b.certificateId).trim()) {
        return res.status(400).json({ success: false, message: 'certificateId is required' });
      }
      if (!b.expiryDate || !String(b.expiryDate).trim()) {
        return res.status(400).json({ success: false, message: 'expiryDate is required' });
      }
      if (!b.station || !String(b.station).trim()) {
        return res.status(400).json({ success: false, message: 'station is required' });
      }

      const file = req.file;
      const record = await prisma.keuringRecord.create({
        data: {
          deviceId,
          certificateId: String(b.certificateId).trim(),
          lastInspectionDate: toNullableString(b.lastInspectionDate),
          expiryDate: String(b.expiryDate).trim(),
          station: String(b.station).trim(),
          result: toNullableString(b.result) || 'passed',
          inspectorName: toNullableString(b.inspectorName),
          notes: toNullableString(b.notes),
          attachmentPath: file ? `/uploads/keuring/${deviceId}/${file.filename}` : null,
          attachmentName: file ? file.originalname : null,
          attachmentMime: file ? file.mimetype : null
        }
      });

      res.status(201).json({ success: true, data: record });
    } catch (err) {
      next(err);
    }
  },

  async updateRecord(req, res, next) {
    try {
      const id = parseInt(req.params.id, 10);
      if (isNaN(id) || id <= 0) {
        return res.status(400).json({ success: false, message: 'Invalid keuring record id' });
      }

      const existing = await prisma.keuringRecord.findUnique({ where: { id } });
      if (!existing) {
        return res.status(404).json({ success: false, message: 'Keuring record not found' });
      }

      const b = req.body || {};
      const deviceId = b.deviceId ? parseInt(b.deviceId, 10) : existing.deviceId;
      const file = req.file;

      if (file && existing.attachmentPath) {
        removeFileIfExists(existing.attachmentPath);
      }

      const record = await prisma.keuringRecord.update({
        where: { id },
        data: {
          deviceId,
          certificateId: b.certificateId !== undefined ? String(b.certificateId).trim() : existing.certificateId,
          lastInspectionDate: b.lastInspectionDate !== undefined ? toNullableString(b.lastInspectionDate) : existing.lastInspectionDate,
          expiryDate: b.expiryDate !== undefined ? String(b.expiryDate).trim() : existing.expiryDate,
          station: b.station !== undefined ? String(b.station).trim() : existing.station,
          result: b.result !== undefined ? (toNullableString(b.result) || 'passed') : existing.result,
          inspectorName: b.inspectorName !== undefined ? toNullableString(b.inspectorName) : existing.inspectorName,
          notes: b.notes !== undefined ? toNullableString(b.notes) : existing.notes,
          attachmentPath: file ? `/uploads/keuring/${deviceId}/${file.filename}` : existing.attachmentPath,
          attachmentName: file ? file.originalname : existing.attachmentName,
          attachmentMime: file ? file.mimetype : existing.attachmentMime
        }
      });

      res.status(200).json({ success: true, data: record });
    } catch (err) {
      next(err);
    }
  },

  async deleteRecord(req, res, next) {
    try {
      const id = parseInt(req.params.id, 10);
      if (isNaN(id) || id <= 0) {
        return res.status(400).json({ success: false, message: 'Invalid keuring record id' });
      }

      const existing = await prisma.keuringRecord.findUnique({ where: { id } });
      if (!existing) {
        return res.status(404).json({ success: false, message: 'Keuring record not found' });
      }

      if (existing.attachmentPath) {
        removeFileIfExists(existing.attachmentPath);
      }

      await prisma.keuringRecord.delete({ where: { id } });
      res.status(200).json({ success: true, message: 'Keuring record deleted' });
    } catch (err) {
      next(err);
    }
  },

  async deleteByDeviceId(req, res, next) {
    try {
      const deviceId = parseInt(req.params.deviceId, 10);
      if (isNaN(deviceId) || deviceId <= 0) {
        return res.status(400).json({ success: false, message: 'Invalid deviceId' });
      }

      const records = await prisma.keuringRecord.findMany({ where: { deviceId } });
      for (const rec of records) {
        if (rec.attachmentPath) {
          removeFileIfExists(rec.attachmentPath);
        }
      }

      const dirPath = path.join(UPLOAD_DIR_PATH, 'keuring', String(deviceId));
      if (fs.existsSync(dirPath)) {
        try {
          fs.rmSync(dirPath, { recursive: true, force: true });
        } catch (e) {}
      }

      await prisma.keuringRecord.deleteMany({ where: { deviceId } });
      res.status(200).json({ success: true, message: 'All keuring records and files deleted for device' });
    } catch (err) {
      next(err);
    }
  }
};

export default KeuringController;

