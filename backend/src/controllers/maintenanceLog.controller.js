import prisma from '../prisma/client.js';

const toNullableString = (val) => {
  if (val === undefined || val === null) return null;
  const s = String(val).trim();
  return s === '' ? null : s;
};

const toNullableFloat = (val) => {
  if (val === undefined || val === null || val === '') return null;
  const n = parseFloat(val);
  return isNaN(n) ? null : n;
};

export const MaintenanceLogController = {
  async listAll(req, res, next) {
    try {
      const deviceIdParam = req.query.deviceId ? parseInt(req.query.deviceId, 10) : null;
      const where = deviceIdParam && !isNaN(deviceIdParam) ? { deviceId: deviceIdParam } : {};

      const records = await prisma.maintenanceLog.findMany({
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

      const record = await prisma.maintenanceLog.create({
        data: {
          deviceId,
          serviceType: toNullableString(b.serviceType),
          cost: toNullableFloat(b.cost),
          date: toNullableString(b.date),
          provider: toNullableString(b.provider),
          status: toNullableString(b.status) || 'scheduled',
          notes: toNullableString(b.notes)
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
        return res.status(400).json({ success: false, message: 'Invalid maintenance log id' });
      }

      const existing = await prisma.maintenanceLog.findUnique({ where: { id } });
      if (!existing) {
        return res.status(404).json({ success: false, message: 'Maintenance log not found' });
      }

      const b = req.body || {};
      const deviceId = b.deviceId ? parseInt(b.deviceId, 10) : existing.deviceId;

      const record = await prisma.maintenanceLog.update({
        where: { id },
        data: {
          deviceId,
          serviceType: b.serviceType !== undefined ? toNullableString(b.serviceType) : existing.serviceType,
          cost: b.cost !== undefined ? toNullableFloat(b.cost) : existing.cost,
          date: b.date !== undefined ? toNullableString(b.date) : existing.date,
          provider: b.provider !== undefined ? toNullableString(b.provider) : existing.provider,
          status: b.status !== undefined ? (toNullableString(b.status) || 'scheduled') : existing.status,
          notes: b.notes !== undefined ? toNullableString(b.notes) : existing.notes
        }
      });

      res.status(200).json({ success: true, data: record });
    } catch (err) {
      next(err);
    }
  },

  async updateStatus(req, res, next) {
    try {
      const id = parseInt(req.params.id, 10);
      if (isNaN(id) || id <= 0) {
        return res.status(400).json({ success: false, message: 'Invalid maintenance log id' });
      }
      const status = toNullableString(req.body?.status);
      if (!status) {
        return res.status(400).json({ success: false, message: 'status is required' });
      }

      const existing = await prisma.maintenanceLog.findUnique({ where: { id } });
      if (!existing) {
        return res.status(404).json({ success: false, message: 'Maintenance log not found' });
      }

      const record = await prisma.maintenanceLog.update({
        where: { id },
        data: { status }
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
        return res.status(400).json({ success: false, message: 'Invalid maintenance log id' });
      }

      const existing = await prisma.maintenanceLog.findUnique({ where: { id } });
      if (!existing) {
        return res.status(404).json({ success: false, message: 'Maintenance log not found' });
      }

      await prisma.maintenanceLog.delete({ where: { id } });
      res.status(200).json({ success: true, message: 'Maintenance log deleted' });
    } catch (err) {
      next(err);
    }
  }
};

export default MaintenanceLogController;

