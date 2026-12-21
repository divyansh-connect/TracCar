import prisma from '../prisma/client.js';

const toNullableString = (val) => {
  if (val === undefined || val === null) return null;
  const s = String(val).trim();
  return s === '' ? null : s;
};

export const PlannerController = {
  async listAll(req, res, next) {
    try {
      const deviceIdParam = req.query.deviceId ? parseInt(req.query.deviceId, 10) : null;
      const where = deviceIdParam && !isNaN(deviceIdParam) ? { deviceId: deviceIdParam } : {};

      const tasks = await prisma.plannerTask.findMany({
        where,
        orderBy: [{ date: 'asc' }, { time: 'asc' }, { createdAt: 'desc' }]
      });
      res.status(200).json({ success: true, data: tasks });
    } catch (err) {
      next(err);
    }
  },

  async createTask(req, res, next) {
    try {
      const b = req.body || {};
      const deviceId = parseInt(b.deviceId, 10);
      if (isNaN(deviceId) || deviceId <= 0) {
        return res.status(400).json({ success: false, message: 'Valid deviceId is required' });
      }
      if (!b.title || !String(b.title).trim()) {
        return res.status(400).json({ success: false, message: 'Task / route title is required' });
      }

      const task = await prisma.plannerTask.create({
        data: {
          deviceId,
          date: toNullableString(b.date),
          time: toNullableString(b.time),
          title: String(b.title).trim(),
          driverName: toNullableString(b.driverName) || 'N/A',
          fromLocation: toNullableString(b.fromLocation),
          toLocation: toNullableString(b.toLocation),
          stops: toNullableString(b.stops),
          notes: toNullableString(b.notes),
          status: toNullableString(b.status) || 'pending'
        }
      });

      res.status(201).json({ success: true, data: task });
    } catch (err) {
      next(err);
    }
  },

  async updateTask(req, res, next) {
    try {
      const id = parseInt(req.params.id, 10);
      if (isNaN(id) || id <= 0) {
        return res.status(400).json({ success: false, message: 'Invalid planner task id' });
      }

      const existing = await prisma.plannerTask.findUnique({ where: { id } });
      if (!existing) {
        return res.status(404).json({ success: false, message: 'Planner task not found' });
      }

      const b = req.body || {};
      const deviceId = b.deviceId ? parseInt(b.deviceId, 10) : existing.deviceId;

      const task = await prisma.plannerTask.update({
        where: { id },
        data: {
          deviceId,
          date: b.date !== undefined ? toNullableString(b.date) : existing.date,
          time: b.time !== undefined ? toNullableString(b.time) : existing.time,
          title: b.title !== undefined ? String(b.title).trim() : existing.title,
          driverName: b.driverName !== undefined ? (toNullableString(b.driverName) || 'N/A') : existing.driverName,
          fromLocation: b.fromLocation !== undefined ? toNullableString(b.fromLocation) : existing.fromLocation,
          toLocation: b.toLocation !== undefined ? toNullableString(b.toLocation) : existing.toLocation,
          stops: b.stops !== undefined ? toNullableString(b.stops) : existing.stops,
          notes: b.notes !== undefined ? toNullableString(b.notes) : existing.notes,
          status: b.status !== undefined ? (toNullableString(b.status) || 'pending') : existing.status
        }
      });

      res.status(200).json({ success: true, data: task });
    } catch (err) {
      next(err);
    }
  },

  async updateStatus(req, res, next) {
    try {
      const id = parseInt(req.params.id, 10);
      if (isNaN(id) || id <= 0) {
        return res.status(400).json({ success: false, message: 'Invalid planner task id' });
      }
      const status = toNullableString(req.body?.status);
      if (!status) {
        return res.status(400).json({ success: false, message: 'status is required' });
      }

      const existing = await prisma.plannerTask.findUnique({ where: { id } });
      if (!existing) {
        return res.status(404).json({ success: false, message: 'Planner task not found' });
      }

      const task = await prisma.plannerTask.update({
        where: { id },
        data: { status }
      });

      res.status(200).json({ success: true, data: task });
    } catch (err) {
      next(err);
    }
  },

  async deleteTask(req, res, next) {
    try {
      const id = parseInt(req.params.id, 10);
      if (isNaN(id) || id <= 0) {
        return res.status(400).json({ success: false, message: 'Invalid planner task id' });
      }

      const existing = await prisma.plannerTask.findUnique({ where: { id } });
      if (!existing) {
        return res.status(404).json({ success: false, message: 'Planner task not found' });
      }

      await prisma.plannerTask.delete({ where: { id } });
      res.status(200).json({ success: true, message: 'Planner task deleted' });
    } catch (err) {
      next(err);
    }
  }
};

export default PlannerController;

