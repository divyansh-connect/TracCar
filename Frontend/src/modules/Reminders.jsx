import React, { useState, useEffect } from 'react';
import {
  BellPlus,
  Plus,
  RotateCcw,
  Trash2,
  Edit2,
  RefreshCw,
  Loader2,
  CheckCircle2,
  AlertTriangle
} from 'lucide-react';

import Button from '../components/ui/Button';
import Badge from '../components/ui/Badge';
import Modal from '../components/ui/Modal';
import Input from '../components/ui/Input';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import { traccarGetDevices } from '../services/traccarApi';
import {
  getRemindersApi,
  createReminderApi,
  updateReminderApi,
  renewReminderApi,
  deleteReminderApi
} from '../api/reminders.api';

const REMINDER_TYPES = [
  'Insurance',
  'Compliance document',
  'Registration / road tax',
  'Roadworthiness inspection',
  'Driver licence',
  'Other'
];

export default function Reminders() {
  const [devices, setDevices] = useState([]);
  const [reminders, setReminders] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [actionSuccess, setActionSuccess] = useState(null);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const defaultForm = {
    deviceId: '',
    type: 'Registration / road tax',
    title: '',
    dueDate: '',
    remindBeforeDays: 30,
    notes: ''
  };
  const [formData, setFormData] = useState(defaultForm);
  const [formError, setFormError] = useState(null);

  const fetchAll = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [devsRes, remRes] = await Promise.all([
        traccarGetDevices(),
        getRemindersApi()
      ]);
      const devs = Array.isArray(devsRes) ? devsRes : [];
      setDevices(devs);

      const allowedIds = new Set(devs.map(d => Number(d.id)));
      const all = Array.isArray(remRes?.data) ? remRes.data : [];
      setReminders(allowedIds.size > 0 ? all.filter(r => allowedIds.has(Number(r.deviceId))) : []);
    } catch (err) {
      setError(err.message || 'Failed to load reminders');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchAll();
  }, []);

  const getDevice = (deviceId) => devices.find(d => Number(d.id) === Number(deviceId));

  const getDaysLeft = (dueDate) => {
    if (!dueDate) return 0;
    const d = new Date(dueDate);
    if (isNaN(d.getTime())) return 0;
    return Math.ceil((d - new Date()) / (1000 * 60 * 60 * 24));
  };

  const getStatusBadge = (daysLeft, remindBeforeDays) => {
    if (daysLeft <= 0) return { label: 'EXPIRED', variant: 'danger' };
    if (daysLeft <= (Number(remindBeforeDays) || 30)) return { label: 'DUE SOON', variant: 'warning' };
    return { label: 'OK', variant: 'success' };
  };

  const handleOpenAdd = () => {
    setEditingItem(null);
    setFormData({
      ...defaultForm,
      deviceId: devices[0]?.id ? String(devices[0].id) : ''
    });
    setFormError(null);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (item) => {
    setEditingItem(item);
    setFormData({
      deviceId: String(item.deviceId),
      type: item.type || 'Other',
      title: item.title || '',
      dueDate: item.dueDate || '',
      remindBeforeDays: item.remindBeforeDays ?? 30,
      notes: item.notes || ''
    });
    setFormError(null);
    setIsModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!formData.deviceId) {
      setFormError('Please select a vehicle.');
      return;
    }
    if (!formData.dueDate) {
      setFormError('Expiry / due date is required.');
      return;
    }
    setIsSubmitting(true);
    setFormError(null);
    try {
      const payload = {
        deviceId: Number(formData.deviceId),
        type: formData.type,
        title: formData.title,
        dueDate: formData.dueDate,
        remindBeforeDays: Number(formData.remindBeforeDays) || 30,
        notes: formData.notes
      };
      if (editingItem?.id) {
        const res = await updateReminderApi(editingItem.id, payload);
        if (res?.data) {
          setReminders(prev => prev.map(r => (r.id === editingItem.id ? res.data : r)));
        }
        setActionSuccess('Reminder updated.');
      } else {
        const res = await createReminderApi(payload);
        if (res?.data) {
          setReminders(prev => [...prev, res.data]);
        }
        setActionSuccess('Reminder added.');
      }
      setIsModalOpen(false);
    } catch (err) {
      setFormError(err.message || 'Failed to save reminder');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRenew = async (item) => {
    setIsSubmitting(true);
    try {
      const res = await renewReminderApi(item.id);
      if (res?.data) {
        setReminders(prev => prev.map(r => (r.id === item.id ? res.data : r)));
      }
      setActionSuccess('Reminder renewed (+1 year).');
    } catch (err) {
      setError(err.message || 'Failed to renew reminder');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget?.id) return;
    setIsSubmitting(true);
    try {
      await deleteReminderApi(deleteTarget.id);
      setReminders(prev => prev.filter(r => r.id !== deleteTarget.id));
      setActionSuccess('Reminder deleted.');
      setDeleteTarget(null);
    } catch (err) {
      setError(err.message || 'Failed to delete reminder');
      setDeleteTarget(null);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 text-sm">
      {actionSuccess && (
        <div className="bg-emerald-500/10 border border-emerald-500/30 text-emerald-500 p-4 rounded-2xl flex items-center justify-between text-xs font-bold">
          <span className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4" />{actionSuccess}</span>
          <button onClick={() => setActionSuccess(null)}>&times;</button>
        </div>
      )}

      {error && (
        <div className="bg-rose-500/10 border border-rose-500/20 text-rose-500 p-4 rounded-2xl flex items-center justify-between text-xs font-semibold">
          <span className="flex items-center gap-2"><AlertTriangle className="w-4 h-4 shrink-0" />{error}</span>
          <Button variant="secondary" size="sm" onClick={fetchAll}>Retry</Button>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <div className="p-2 bg-sky-500/10 text-sky-500 rounded-xl"><BellPlus className="w-6 h-6" /></div>
          <div>
            <h2 className="text-xl font-bold text-slate-900 dark:text-white">Compliance Reminders</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Track registration / road tax, driver licence, compliance documents, and custom due dates.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={fetchAll} disabled={isLoading} className="flex items-center gap-1.5">
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
          <Button variant="primary" size="md" onClick={handleOpenAdd} className="flex items-center gap-2">
            <Plus className="w-4 h-4" />
            Add Reminder
          </Button>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white dark:bg-slate-900 border dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">
        {isLoading ? (
          <div className="p-12 text-center space-y-3">
            <Loader2 className="w-8 h-8 animate-spin mx-auto text-sky-500" />
            <p className="text-xs text-slate-400">Loading reminders...</p>
          </div>
        ) : reminders.length === 0 ? (
          <div className="p-12 text-center text-xs text-slate-400">
            No reminders found. Click "Add Reminder" to create one.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                  <th className="py-3.5 px-4">Vehicle</th>
                  <th className="py-3.5 px-4">Type &amp; Title</th>
                  <th className="py-3.5 px-4">Due</th>
                  <th className="py-3.5 px-4">Days Left</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-4">Notes</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y dark:divide-slate-800 text-xs">
                {reminders.map(item => {
                  const dev = getDevice(item.deviceId);
                  const daysLeft = getDaysLeft(item.dueDate);
                  const badge = getStatusBadge(daysLeft, item.remindBeforeDays);
                  return (
                    <tr key={item.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                      <td className="py-3.5 px-4 font-semibold text-slate-800 dark:text-slate-100">
                        {dev?.name || `Device #${item.deviceId}`}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-slate-800 dark:text-slate-100">{item.type}</div>
                        {item.title && <div className="text-[11px] font-mono text-slate-400">{item.title}</div>}
                      </td>
                      <td className="py-3.5 px-4 font-mono">{item.dueDate}</td>
                      <td className="py-3.5 px-4 font-mono font-bold">
                        {daysLeft <= 0 ? '0' : daysLeft}
                      </td>
                      <td className="py-3.5 px-4">
                        <Badge variant={badge.variant}>{badge.label}</Badge>
                      </td>
                      <td className="py-3.5 px-4 text-slate-500 max-w-[160px] truncate">{item.notes || '—'}</td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleRenew(item)}
                            disabled={isSubmitting}
                            className="px-2 py-1 bg-sky-500/10 text-sky-500 hover:bg-sky-500/20 rounded-lg text-[11px] font-semibold flex items-center gap-1"
                          >
                            <RotateCcw className="w-3 h-3" />
                            Renew
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenEdit(item)}
                            className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg text-slate-500 hover:text-sky-500"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(item)}
                            className="p-1.5 hover:bg-red-50 dark:hover:bg-red-950/20 rounded-lg text-slate-500 hover:text-red-500"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add / Edit Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => !isSubmitting && setIsModalOpen(false)}
        title={editingItem ? 'Edit Reminder' : 'Add Reminder'}
        footer={
          <>
            <Button variant="secondary" onClick={() => setIsModalOpen(false)} disabled={isSubmitting}>Cancel</Button>
            <Button variant="primary" onClick={handleSave} loading={isSubmitting}>
              {editingItem ? 'Update Reminder' : 'Add Reminder'}
            </Button>
          </>
        }
      >
        <form onSubmit={handleSave} className="space-y-4">
          {formError && <div className="p-3 bg-rose-500/10 text-rose-500 rounded-xl text-xs">{formError}</div>}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1">Vehicle *</label>
              <select
                value={formData.deviceId}
                onChange={(e) => setFormData({ ...formData, deviceId: e.target.value })}
                className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border dark:border-slate-700 rounded-xl text-sm"
              >
                <option value="">Select Vehicle</option>
                {devices.map(d => (
                  <option key={d.id} value={d.id}>{d.name || d.uniqueId}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1">Type *</label>
              <select
                value={formData.type}
                onChange={(e) => setFormData({ ...formData, type: e.target.value })}
                className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border dark:border-slate-700 rounded-xl text-sm"
              >
                {REMINDER_TYPES.map(t => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>
          </div>

          <Input
            label="Policy / Document Number or Title"
            placeholder="e.g. Road Tax 2026"
            value={formData.title}
            onChange={(e) => setFormData({ ...formData, title: e.target.value })}
          />

          <div className="grid grid-cols-2 gap-3">
            <Input
              type="date"
              label="Expiry / Due Date *"
              value={formData.dueDate}
              onChange={(e) => setFormData({ ...formData, dueDate: e.target.value })}
            />
            <Input
              type="number"
              label="Remind this many days before"
              value={formData.remindBeforeDays}
              onChange={(e) => setFormData({ ...formData, remindBeforeDays: e.target.value })}
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1">Notes</label>
            <textarea
              rows={2}
              value={formData.notes}
              onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border dark:border-slate-700 rounded-xl text-sm"
            />
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        title="Delete Reminder?"
        message={`Delete "${deleteTarget?.type || ''}" reminder?`}
        loading={isSubmitting}
      />
    </div>
  );
}

