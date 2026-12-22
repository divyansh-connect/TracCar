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

export const FuelTankController = {
  async listAll(req, res, next) {
    try {
      const userIdParam = req.query.userId ? parseInt(req.query.userId, 10) : null;
      const where = userIdParam && !isNaN(userIdParam) ? { userId: userIdParam } : {};

      const [tanks, entries] = await Promise.all([
        prisma.fuelTank.findMany({ where, orderBy: { id: 'asc' } }),
        prisma.fuelTankEntry.findMany({ where, orderBy: [{ date: 'desc' }, { id: 'desc' }] })
      ]);

      res.status(200).json({ success: true, data: { tanks, entries } });
    } catch (err) {
      next(err);
    }
  },

  async createTank(req, res, next) {
    try {
      const b = req.body || {};
      if (!b.name || !String(b.name).trim()) {
        return res.status(400).json({ success: false, message: 'Tank name is required' });
      }
      const userId = parseInt(b.userId, 10) || 1;
      const capacityL = parseFloat(b.capacityL);
      const currentLevelL = parseFloat(b.currentLevelL);

      const tank = await prisma.fuelTank.create({
        data: {
          userId,
          name: String(b.name).trim(),
          fuelType: toNullableString(b.fuelType) || 'Diesel',
          capacityL: !isNaN(capacityL) && capacityL > 0 ? capacityL : 1000,
          currentLevelL: !isNaN(currentLevelL) && currentLevelL >= 0 ? currentLevelL : 0
        }
      });

      res.status(201).json({ success: true, data: tank });
    } catch (err) {
      next(err);
    }
  },

  async recordDelivery(req, res, next) {
    try {
      const id = parseInt(req.params.id, 10);
      if (isNaN(id) || id <= 0) {
        return res.status(400).json({ success: false, message: 'Invalid tank id' });
      }

      const tank = await prisma.fuelTank.findUnique({ where: { id } });
      if (!tank) {
        return res.status(404).json({ success: false, message: 'Fuel tank not found' });
      }

      const b = req.body || {};
      const liters = parseFloat(b.liters);
      if (isNaN(liters) || liters <= 0) {
        return res.status(400).json({ success: false, message: 'Liters delivered must be greater than 0' });
      }

      const date = toNullableString(b.date) || new Date().toISOString().split('T')[0];
      const cost = toNullableFloat(b.cost);
      const note = toNullableString(b.note);
      const newLevel = tank.currentLevelL + liters;

      const [updatedTank, entry] = await prisma.$transaction([
        prisma.fuelTank.update({
          where: { id },
          data: { currentLevelL: newLevel }
        }),
        prisma.fuelTankEntry.create({
          data: {
            tankId: id,
            userId: tank.userId,
            type: 'delivery',
            date,
            liters,
            cost,
            note
          }
        })
      ]);

      res.status(201).json({ success: true, data: { tank: updatedTank, entry } });
    } catch (err) {
      next(err);
    }
  },

  async correctLevel(req, res, next) {
    try {
      const id = parseInt(req.params.id, 10);
      if (isNaN(id) || id <= 0) {
        return res.status(400).json({ success: false, message: 'Invalid tank id' });
      }

      const tank = await prisma.fuelTank.findUnique({ where: { id } });
      if (!tank) {
        return res.status(404).json({ success: false, message: 'Fuel tank not found' });
      }

      const b = req.body || {};
      const measuredLiters = parseFloat(b.measuredLiters);
      if (isNaN(measuredLiters) || measuredLiters < 0) {
        return res.status(400).json({ success: false, message: 'Measured level (L) must be 0 or greater' });
      }

      const date = toNullableString(b.date) || new Date().toISOString().split('T')[0];
      const note = toNullableString(b.note) || 'Manual level correction';
      const diffLiters = measuredLiters - tank.currentLevelL;

      const [updatedTank, entry] = await prisma.$transaction([
        prisma.fuelTank.update({
          where: { id },
          data: { currentLevelL: measuredLiters }
        }),
        prisma.fuelTankEntry.create({
          data: {
            tankId: id,
            userId: tank.userId,
            type: 'correction',
            date,
            liters: diffLiters,
            cost: null,
            note
          }
        })
      ]);

      res.status(200).json({ success: true, data: { tank: updatedTank, entry } });
    } catch (err) {
      next(err);
    }
  },

  async deleteTank(req, res, next) {
    try {
      const id = parseInt(req.params.id, 10);
      if (isNaN(id) || id <= 0) {
        return res.status(400).json({ success: false, message: 'Invalid tank id' });
      }
      await prisma.fuelTankEntry.deleteMany({ where: { tankId: id } });
      await prisma.fuelTank.deleteMany({ where: { id } });
      res.status(200).json({ success: true, message: 'Fuel tank deleted' });
    } catch (err) {
      next(err);
    }
  },

  async deleteEntry(req, res, next) {
    try {
      const entryId = parseInt(req.params.entryId, 10);
      if (isNaN(entryId) || entryId <= 0) {
        return res.status(400).json({ success: false, message: 'Invalid entry id' });
      }
      await prisma.fuelTankEntry.deleteMany({ where: { id: entryId } });
      res.status(200).json({ success: true, message: 'Entry deleted' });
    } catch (err) {
      next(err);
    }
  }
};

export default FuelTankController;

