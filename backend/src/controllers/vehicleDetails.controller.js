import prisma from '../prisma/client.js';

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

const toNullableInt = (val) => {
  if (val === undefined || val === null || val === '') return null;
  const n = parseInt(val, 10);
  return isNaN(n) ? null : n;
};

const toNullableFloat = (val) => {
  if (val === undefined || val === null || val === '') return null;
  const n = parseFloat(val);
  return isNaN(n) ? null : n;
};

export const VehicleDetailsController = {
  async listAll(req, res, next) {
    try {
      const rows = await prisma.vehicleDetails.findMany({
        orderBy: { updatedAt: 'desc' }
      });
      res.status(200).json({ success: true, data: rows });
    } catch (err) {
      next(err);
    }
  },

  async getByDeviceId(req, res, next) {
    try {
      const deviceId = parseDeviceId(req.params.deviceId);
      const record = await prisma.vehicleDetails.findUnique({
        where: { deviceId }
      });
      res.status(200).json({ success: true, data: record || null });
    } catch (err) {
      next(err);
    }
  },

  async upsertByDeviceId(req, res, next) {
    try {
      const deviceId = parseDeviceId(req.params.deviceId);
      const b = req.body || {};

      const payload = {
        plateNumber: toNullableString(b.plateNumber),
        brand: toNullableString(b.brand),
        modelBuild: toNullableString(b.modelBuild),
        year: toNullableInt(b.year),
        color: toNullableString(b.color),
        vin: toNullableString(b.vin),
        engineNo: toNullableString(b.engineNo),
        tankSizeL: toNullableFloat(b.tankSizeL),
        assignedDriver: toNullableString(b.assignedDriver),
        purchaseDate: toNullableString(b.purchaseDate),
        currentReading: toNullableFloat(b.currentReading),
        fuelType: toNullableString(b.fuelType),
        serviceTrackedBy: toNullableString(b.serviceTrackedBy),
        notes: toNullableString(b.notes)
      };

      const record = await prisma.vehicleDetails.upsert({
        where: { deviceId },
        create: { deviceId, ...payload },
        update: payload
      });

      res.status(200).json({ success: true, data: record });
    } catch (err) {
      next(err);
    }
  },

  async deleteByDeviceId(req, res, next) {
    try {
      const deviceId = parseDeviceId(req.params.deviceId);
      await prisma.vehicleDetails.deleteMany({ where: { deviceId } });
      res.status(200).json({ success: true, message: 'Vehicle details deleted' });
    } catch (err) {
      next(err);
    }
  }
};

export default VehicleDetailsController;

