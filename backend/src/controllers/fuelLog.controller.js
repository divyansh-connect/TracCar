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

export const FuelLogController = {
  async listAll(req, res, next) {
    try {
      const deviceIdParam = req.query.deviceId ? parseInt(req.query.deviceId, 10) : null;
      const where = deviceIdParam && !isNaN(deviceIdParam) ? { deviceId: deviceIdParam } : {};

      const records = await prisma.fuelLog.findMany({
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

      const record = await prisma.fuelLog.create({
        data: {
          deviceId,
          driverName: toNullableString(b.driverName) || 'N/A',
          date: toNullableString(b.date),
          fuelAmount: toNullableFloat(b.fuelAmount),
          cost: toNullableFloat(b.cost),
          odometer: toNullableFloat(b.odometer)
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
        return res.status(400).json({ success: false, message: 'Invalid fuel log id' });
      }

      const existing = await prisma.fuelLog.findUnique({ where: { id } });
      if (!existing) {
        return res.status(404).json({ success: false, message: 'Fuel log not found' });
      }

      const b = req.body || {};
      const deviceId = b.deviceId ? parseInt(b.deviceId, 10) : existing.deviceId;

      const record = await prisma.fuelLog.update({
        where: { id },
        data: {
          deviceId,
          driverName: b.driverName !== undefined ? (toNullableString(b.driverName) || 'N/A') : existing.driverName,
          date: b.date !== undefined ? toNullableString(b.date) : existing.date,
          fuelAmount: b.fuelAmount !== undefined ? toNullableFloat(b.fuelAmount) : existing.fuelAmount,
          cost: b.cost !== undefined ? toNullableFloat(b.cost) : existing.cost,
          odometer: b.odometer !== undefined ? toNullableFloat(b.odometer) : existing.odometer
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
        return res.status(400).json({ success: false, message: 'Invalid fuel log id' });
      }

      const existing = await prisma.fuelLog.findUnique({ where: { id } });
      if (!existing) {
        return res.status(404).json({ success: false, message: 'Fuel log not found' });
      }

      await prisma.fuelLog.delete({ where: { id } });
      res.status(200).json({ success: true, message: 'Fuel log deleted' });
    } catch (err) {
      next(err);
    }
  }
};

export default FuelLogController;

