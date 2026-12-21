import prisma from '../prisma/client.js';

const toNullableString = (val) => {
  if (val === undefined || val === null) return null;
  const s = String(val).trim();
  return s === '' ? null : s;
};

export const ReminderController = {
  async listAll(req, res, next) {
    try {
      const deviceIdParam = req.query.deviceId ? parseInt(req.query.deviceId, 10) : null;
      const where = deviceIdParam && !isNaN(deviceIdParam) ? { deviceId: deviceIdParam } : {};

      const reminders = await prisma.reminder.findMany({
        where,
        orderBy: { dueDate: 'asc' }
      });
      res.status(200).json({ success: true, data: reminders });
    } catch (err) {
      next(err);
    }
  },

  async createReminder(req, res, next) {
    try {
      const b = req.body || {};
      const deviceId = parseInt(b.deviceId, 10);
      if (isNaN(deviceId) || deviceId <= 0) {
        return res.status(400).json({ success: false, message: 'Valid deviceId is required' });
      }
      if (!b.type || !String(b.type).trim()) {
        return res.status(400).json({ success: false, message: 'Reminder type is required' });
      }
      if (!b.dueDate || !String(b.dueDate).trim()) {
        return res.status(400).json({ success: false, message: 'Due date is required' });
      }

      const remindDays = parseInt(b.remindBeforeDays, 10);

      const reminder = await prisma.reminder.create({
        data: {
          deviceId,
          type: String(b.type).trim(),
          title: toNullableString(b.title),
          dueDate: String(b.dueDate).trim(),
          remindBeforeDays: !isNaN(remindDays) && remindDays >= 0 ? remindDays : 30,
          notes: toNullableString(b.notes)
        }
      });

      res.status(201).json({ success: true, data: reminder });
    } catch (err) {
      next(err);
    }
  },

  async updateReminder(req, res, next) {
    try {
      const id = parseInt(req.params.id, 10);
      if (isNaN(id) || id <= 0) {
        return res.status(400).json({ success: false, message: 'Invalid reminder id' });
      }

      const existing = await prisma.reminder.findUnique({ where: { id } });
      if (!existing) {
        return res.status(404).json({ success: false, message: 'Reminder not found' });
      }

      const b = req.body || {};
      const deviceId = b.deviceId ? parseInt(b.deviceId, 10) : existing.deviceId;
      const remindDays = b.remindBeforeDays !== undefined ? parseInt(b.remindBeforeDays, 10) : existing.remindBeforeDays;

      const reminder = await prisma.reminder.update({
        where: { id },
        data: {
          deviceId,
          type: b.type !== undefined ? String(b.type).trim() : existing.type,
          title: b.title !== undefined ? toNullableString(b.title) : existing.title,
          dueDate: b.dueDate !== undefined ? String(b.dueDate).trim() : existing.dueDate,
          remindBeforeDays: !isNaN(remindDays) && remindDays >= 0 ? remindDays : existing.remindBeforeDays,
          notes: b.notes !== undefined ? toNullableString(b.notes) : existing.notes
        }
      });

      res.status(200).json({ success: true, data: reminder });
    } catch (err) {
      next(err);
    }
  },

  async renewReminder(req, res, next) {
    try {
      const id = parseInt(req.params.id, 10);
      if (isNaN(id) || id <= 0) {
        return res.status(400).json({ success: false, message: 'Invalid reminder id' });
      }

      const existing = await prisma.reminder.findUnique({ where: { id } });
      if (!existing) {
        return res.status(404).json({ success: false, message: 'Reminder not found' });
      }

      const baseDate = existing.dueDate && !isNaN(Date.parse(existing.dueDate))
        ? new Date(existing.dueDate)
        : new Date();
      baseDate.setFullYear(baseDate.getFullYear() + 1);
      const nextDueDate = baseDate.toISOString().split('T')[0];

      const reminder = await prisma.reminder.update({
        where: { id },
        data: { dueDate: nextDueDate }
      });

      res.status(200).json({ success: true, data: reminder });
    } catch (err) {
      next(err);
    }
  },

  async deleteReminder(req, res, next) {
    try {
      const id = parseInt(req.params.id, 10);
      if (isNaN(id) || id <= 0) {
        return res.status(400).json({ success: false, message: 'Invalid reminder id' });
      }

      const existing = await prisma.reminder.findUnique({ where: { id } });
      if (!existing) {
        return res.status(404).json({ success: false, message: 'Reminder not found' });
      }

      await prisma.reminder.delete({ where: { id } });
      res.status(200).json({ success: true, message: 'Reminder deleted' });
    } catch (err) {
      next(err);
    }
  }
};

export default ReminderController;

