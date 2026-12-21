import React, { useState, useEffect } from 'react';
import {
  CalendarClock,
  Plus,
  CheckCircle2,
  Edit2,
  Trash2,
  RefreshCw,
  Loader2,
  AlertTriangle,
  MapPin,
  Check
} from 'lucide-react';

import Button from '../components/ui/Button';
import Badge from '../components/ui/Badge';
import Modal from '../components/ui/Modal';
import Input from '../components/ui/Input';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import { traccarGetDevices } from '../services/traccarApi';
import { getDriversApi } from '../api/drivers.api';
import {
  getPlannerTasksApi,
  createPlannerTaskApi,
  updatePlannerTaskApi,
  updatePlannerStatusApi,
  deletePlannerTaskApi
} from '../api/planner.api';

export default function Planner() {
  const [devices, setDevices] = useState([]);
  const [driversList, setDriversList] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [actionSuccess, setActionSuccess] = useState(null);

  const [viewFilter, setViewFilter] = useState('today_unfinished'); // 'today_unfinished' | 'all' | 'pending' | 'completed'
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const todayStr = new Date().toISOString().split('T')[0];
  const defaultForm = {
    deviceId: '',
    date: todayStr,
    time: '',
    title: '',
    driverName: 'N/A',
    fromLocation: '',
    toLocation: '',
    stops: '',
    notes: ''
  };
  const [formData, setFormData] = useState(defaultForm);
  const [formError, setFormError] = useState(null);

  const fetchAll = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [devsRes, driversRes, tasksRes] = await Promise.all([
        traccarGetDevices(),
        getDriversApi().catch(() => ({ data: [] })),
        getPlannerTasksApi()
      ]);
      const devs = Array.isArray(devsRes) ? devsRes : [];
      setDevices(devs);
      setDriversList(Array.isArray(driversRes?.data) ? driversRes.data : []);

      const allowedIds = new Set(devs.map(d => Number(d.id)));
      const allTasks = Array.isArray(tasksRes?.data) ? tasksRes.data : [];
      setTasks(allowedIds.size > 0 ? allTasks.filter(t => allowedIds.has(Number(t.deviceId))) : []);
    } catch (err) {
      setError(err.message || 'Failed to load planner tasks');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchAll();
  }, []);

  const getDevice = (deviceId) => devices.find(d => Number(d.id) === Number(deviceId));

  const filteredTasks = tasks.filter(t => {
    if (viewFilter === 'pending') return t.status !== 'completed';
    if (viewFilter === 'completed') return t.status === 'completed';
    if (viewFilter === 'today_unfinished') {
      return t.status !== 'completed' && (!t.date || t.date <= todayStr);
    }
    return true;
  });

  const handleOpenAdd = () => {
    setEditingTask(null);
    setFormData({
      ...defaultForm,
      deviceId: devices[0]?.id ? String(devices[0].id) : ''
    });
    setFormError(null);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (task) => {
    setEditingTask(task);
    setFormData({
      deviceId: String(task.deviceId),
      date: task.date || todayStr,
      time: task.time || '',
      title: task.title || '',
      driverName: task.driverName || 'N/A',
      fromLocation: task.fromLocation || '',
      toLocation: task.toLocation || '',
      stops: task.stops || '',
      notes: task.notes || ''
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
    if (!formData.title.trim()) {
      setFormError('Task / route title is required.');
      return;
    }
    setIsSubmitting(true);
    setFormError(null);
    try {
      const payload = {
        deviceId: Number(formData.deviceId),
        date: formData.date,
        time: formData.time,
        title: formData.title.trim(),
        driverName: formData.driverName || 'N/A',
        fromLocation: formData.fromLocation,
        toLocation: formData.toLocation,
        stops: formData.stops,
        notes: formData.notes
      };
      if (editingTask?.id) {
        const res = await updatePlannerTaskApi(editingTask.id, payload);
        if (res?.data) {
          setTasks(prev => prev.map(t => (t.id === editingTask.id ? res.data : t)));
        }
        setActionSuccess('Planner task updated.');
      } else {
        const res = await createPlannerTaskApi(payload);
        if (res?.data) {
          setTasks(prev => [res.data, ...prev]);
        }
        setActionSuccess('Task added to planner.');
      }
      setIsModalOpen(false);
    } catch (err) {
      setFormError(err.message || 'Failed to save planner task');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleStatus = async (task) => {
    const nextStatus = task.status === 'completed' ? 'pending' : 'completed';
    try {
      const res = await updatePlannerStatusApi(task.id, nextStatus);
      if (res?.data) {
        setTasks(prev => prev.map(t => (t.id === task.id ? res.data : t)));
      }
      setActionSuccess(`Task marked as ${nextStatus}.`);
    } catch (err) {
      setError(err.message || 'Failed to update task status');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget?.id) return;
    setIsSubmitting(true);
    try {
      await deletePlannerTaskApi(deleteTarget.id);
      setTasks(prev => prev.filter(t => t.id !== deleteTarget.id));
      setActionSuccess('Task deleted.');
      setDeleteTarget(null);
    } catch (err) {
      setError(err.message || 'Failed to delete task');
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
          <div className="p-2 bg-sky-500/10 text-sky-500 rounded-xl"><CalendarClock className="w-6 h-6" /></div>
          <div>
            <h2 className="text-xl font-bold text-slate-900 dark:text-white">Planner &amp; Routes</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Schedule daily tasks, routes, stops, and driver assignments per vehicle.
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
            Add to Planner
          </Button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <span className="font-semibold text-slate-700 dark:text-slate-200 text-xs">
          Tasks &amp; Routes ({filteredTasks.length})
        </span>
        <select
          value={viewFilter}
          onChange={(e) => setViewFilter(e.target.value)}
          className="px-3 py-2 bg-slate-50 dark:bg-slate-800 border dark:border-slate-700/60 rounded-xl text-xs"
        >
          <option value="today_unfinished">Today and unfinished</option>
          <option value="pending">All Unfinished</option>
          <option value="completed">Completed</option>
          <option value="all">All Tasks</option>
        </select>
      </div>

      {/* Tasks List */}
      <div className="bg-white dark:bg-slate-900 border dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">
        {isLoading ? (
          <div className="p-12 text-center space-y-3">
            <Loader2 className="w-8 h-8 animate-spin mx-auto text-sky-500" />
            <p className="text-xs text-slate-400">Loading planner tasks...</p>
          </div>
        ) : filteredTasks.length === 0 ? (
          <div className="p-12 text-center text-xs text-slate-400">
            Nothing planned for this view.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                  <th className="py-3.5 px-4">Date / Time</th>
                  <th className="py-3.5 px-4">Task / Route</th>
                  <th className="py-3.5 px-4">Vehicle &amp; Driver</th>
                  <th className="py-3.5 px-4">From → To</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y dark:divide-slate-800 text-xs">
                {filteredTasks.map(task => {
                  const dev = getDevice(task.deviceId);
                  const isDone = task.status === 'completed';
                  return (
                    <tr key={task.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                      <td className="py-3.5 px-4 font-mono text-slate-600 dark:text-slate-300">
                        <div>{task.date || '—'}</div>
                        {task.time && <div className="text-[11px] text-slate-400">{task.time}</div>}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className={`font-semibold ${isDone ? 'line-through text-slate-400' : 'text-slate-800 dark:text-slate-100'}`}>
                          {task.title}
                        </div>
                        {task.stops && <div className="text-[11px] text-slate-400 truncate max-w-xs">Stops: {task.stops}</div>}
                        {task.notes && <div className="text-[11px] text-slate-500 truncate max-w-xs">{task.notes}</div>}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-slate-800 dark:text-slate-100">{dev?.name || `Device #${task.deviceId}`}</div>
                        <div className="text-[11px] text-slate-400">Driver: {task.driverName || 'N/A'}</div>
                      </td>
                      <td className="py-3.5 px-4 text-slate-600 dark:text-slate-300">
                        {task.fromLocation || task.toLocation ? (
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                            {task.fromLocation || '—'} → {task.toLocation || '—'}
                          </span>
                        ) : '—'}
                      </td>
                      <td className="py-3.5 px-4">
                        <Badge variant={isDone ? 'success' : 'warning'}>
                          {isDone ? 'COMPLETED' : 'PENDING'}
                        </Badge>
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleToggleStatus(task)}
                            className={`px-2 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1 ${
                              isDone
                                ? 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                                : 'bg-emerald-500 text-white hover:bg-emerald-600'
                            }`}
                          >
                            <Check className="w-3 h-3" />
                            {isDone ? 'Reopen' : 'Done'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenEdit(task)}
                            className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg text-slate-500 hover:text-sky-500"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(task)}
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
        title={editingTask ? 'Edit Task / Route' : 'Add Task or Route'}
        footer={
          <>
            <Button variant="secondary" onClick={() => setIsModalOpen(false)} disabled={isSubmitting}>Cancel</Button>
            <Button variant="primary" onClick={handleSave} loading={isSubmitting}>
              {editingTask ? 'Update Task' : 'Add to Planner'}
            </Button>
          </>
        }
      >
        <form onSubmit={handleSave} className="space-y-4">
          {formError && <div className="p-3 bg-rose-500/10 text-rose-500 rounded-xl text-xs">{formError}</div>}

          <div className="grid grid-cols-2 gap-3">
            <Input
              type="date"
              label="Date"
              value={formData.date}
              onChange={(e) => setFormData({ ...formData, date: e.target.value })}
            />
            <Input
              type="time"
              label="Time"
              value={formData.time}
              onChange={(e) => setFormData({ ...formData, time: e.target.value })}
            />
          </div>

          <Input
            label="Task / Route Title *"
            placeholder="e.g. Deliver 10 cube white sand"
            value={formData.title}
            onChange={(e) => setFormData({ ...formData, title: e.target.value })}
          />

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
                  <option key={d.id} value={d.id}>{d.name || d.uniqueId} (#{d.id})</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1">Driver</label>
              <select
                value={formData.driverName || 'N/A'}
                onChange={(e) => setFormData({ ...formData, driverName: e.target.value })}
                className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border dark:border-slate-700 rounded-xl text-sm"
              >
                <option value="N/A">N/A</option>
                {driversList.map(drv => (
                  <option key={drv.id} value={drv.name}>{drv.name}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Input
              label="From"
              placeholder="Start location"
              value={formData.fromLocation}
              onChange={(e) => setFormData({ ...formData, fromLocation: e.target.value })}
            />
            <Input
              label="To"
              placeholder="Destination"
              value={formData.toLocation}
              onChange={(e) => setFormData({ ...formData, toLocation: e.target.value })}
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1">Stops in between (one per line)</label>
            <textarea
              rows={2}
              value={formData.stops}
              onChange={(e) => setFormData({ ...formData, stops: e.target.value })}
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border dark:border-slate-700 rounded-xl text-sm"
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
        title="Delete Planner Task?"
        message={`Delete "${deleteTarget?.title || ''}" from planner?`}
        loading={isSubmitting}
      />
    </div>
  );
}

