import fs from 'fs';
import path from 'path';
import prisma from '../prisma/client.js';
import { UPLOAD_DIR_PATH } from '../config/env.js';

const parseDeviceId = (raw) => {
  const id = parseInt(raw, 10);
  if (isNaN(id) || id <= 0) {
    const err = new Error('Invalid deviceId parameter');
    err.statusCode = 400;
    throw err;
  }
  return id;
};

const toNullableString = (val) => {
  if (val === undefined || val === null) return null;
  const s = String(val).trim();
  return s === '' ? null : s;
};

export const InsuranceController = {
  async listAll(req, res, next) {
    try {
      const [policies, docs] = await Promise.all([
        prisma.vehicleInsurance.findMany({ orderBy: { updatedAt: 'desc' } }),
        prisma.insuranceDocument.findMany({ orderBy: { createdAt: 'desc' } })
      ]);

      const docsByDevice = docs.reduce((acc, d) => {
        if (!acc[d.deviceId]) acc[d.deviceId] = [];
        acc[d.deviceId].push(d);
        return acc;
      }, {});

      const merged = policies.map(p => ({
        ...p,
        documents: docsByDevice[p.deviceId] || []
      }));

      res.status(200).json({ success: true, data: merged, documents: docs });
    } catch (err) {
      next(err);
    }
  },

  async getByDeviceId(req, res, next) {
    try {
      const deviceId = parseDeviceId(req.params.deviceId);
      const [policy, documents] = await Promise.all([
        prisma.vehicleInsurance.findUnique({ where: { deviceId } }),
        prisma.insuranceDocument.findMany({
          where: { deviceId },
          orderBy: { createdAt: 'desc' }
        })
      ]);
      res.status(200).json({
        success: true,
        data: policy ? { ...policy, documents } : { deviceId, documents }
      });
    } catch (err) {
      next(err);
    }
  },

  async upsertByDeviceId(req, res, next) {
    try {
      const deviceId = parseDeviceId(req.params.deviceId);
      const b = req.body || {};

      const payload = {
        policyProvider: toNullableString(b.policyProvider),
        coverageLimit: toNullableString(b.coverageLimit),
        policyNumber: toNullableString(b.policyNumber),
        expiryDate: toNullableString(b.expiryDate),
        notes: toNullableString(b.notes)
      };

      const policy = await prisma.vehicleInsurance.upsert({
        where: { deviceId },
        create: { deviceId, ...payload },
        update: payload
      });

      const documents = await prisma.insuranceDocument.findMany({
        where: { deviceId },
        orderBy: { createdAt: 'desc' }
      });

      res.status(200).json({ success: true, data: { ...policy, documents } });
    } catch (err) {
      next(err);
    }
  },

  async renewByDeviceId(req, res, next) {
    try {
      const deviceId = parseDeviceId(req.params.deviceId);
      const existing = await prisma.vehicleInsurance.findUnique({ where: { deviceId } });

      const baseDate = existing?.expiryDate && !isNaN(Date.parse(existing.expiryDate))
        ? new Date(existing.expiryDate)
        : new Date();
      baseDate.setFullYear(baseDate.getFullYear() + 1);
      const nextExpiry = baseDate.toISOString().split('T')[0];

      const policy = await prisma.vehicleInsurance.upsert({
        where: { deviceId },
        create: { deviceId, expiryDate: nextExpiry },
        update: { expiryDate: nextExpiry }
      });

      const documents = await prisma.insuranceDocument.findMany({
        where: { deviceId },
        orderBy: { createdAt: 'desc' }
      });

      res.status(200).json({ success: true, data: { ...policy, documents } });
    } catch (err) {
      next(err);
    }
  },

  async uploadDocuments(req, res, next) {
    try {
      const deviceId = parseDeviceId(req.params.deviceId);
      const files = req.files || [];
      if (files.length === 0) {
        return res.status(400).json({ success: false, message: 'No files uploaded' });
      }

      const createdDocs = await Promise.all(
        files.map(file =>
          prisma.insuranceDocument.create({
            data: {
              deviceId,
              filename: file.filename,
              originalName: file.originalname,
              filePath: `/uploads/insurance/${deviceId}/${file.filename}`,
              mimeType: file.mimetype,
              size: file.size
            }
          })
        )
      );

      res.status(201).json({ success: true, data: createdDocs });
    } catch (err) {
      next(err);
    }
  },

  async deleteDocument(req, res, next) {
    try {
      const deviceId = parseDeviceId(req.params.deviceId);
      const docId = parseInt(req.params.docId, 10);
      if (isNaN(docId) || docId <= 0) {
        return res.status(400).json({ success: false, message: 'Invalid docId' });
      }

      const doc = await prisma.insuranceDocument.findFirst({
        where: { id: docId, deviceId }
      });
      if (!doc) {
        return res.status(404).json({ success: false, message: 'Document not found' });
      }

      const diskPath = path.join(UPLOAD_DIR_PATH, 'insurance', String(deviceId), doc.filename);
      if (fs.existsSync(diskPath)) {
        fs.unlinkSync(diskPath);
      }

      await prisma.insuranceDocument.delete({ where: { id: docId } });
      res.status(200).json({ success: true, message: 'Document deleted' });
    } catch (err) {
      next(err);
    }
  },

  async deleteByDeviceId(req, res, next) {
    try {
      const deviceId = parseDeviceId(req.params.deviceId);
      const docs = await prisma.insuranceDocument.findMany({ where: { deviceId } });

      for (const doc of docs) {
        const diskPath = path.join(UPLOAD_DIR_PATH, 'insurance', String(deviceId), doc.filename);
        if (fs.existsSync(diskPath)) {
          try {
            fs.unlinkSync(diskPath);
          } catch (e) {}
        }
      }

      const dirPath = path.join(UPLOAD_DIR_PATH, 'insurance', String(deviceId));
      if (fs.existsSync(dirPath)) {
        try {
          fs.rmSync(dirPath, { recursive: true, force: true });
        } catch (e) {}
      }

      await prisma.insuranceDocument.deleteMany({ where: { deviceId } });
      await prisma.vehicleInsurance.deleteMany({ where: { deviceId } });

      res.status(200).json({ success: true, message: 'Insurance policy and documents deleted' });
    } catch (err) {
      next(err);
    }
  }
};

export default InsuranceController;

