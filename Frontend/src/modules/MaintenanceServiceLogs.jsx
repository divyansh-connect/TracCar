import React, { useState, useEffect } from 'react';
import {
  Plus,
  Search,
  Wrench,
  Edit2,
  Trash2,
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
  getMaintenanceServiceLogsApi,
  createMaintenanceServiceLogApi,
  updateMaintenanceServiceLogApi,
  updateMaintenanceServiceStatusApi,
  deleteMaintenanceServiceLogApi
} from '../api/maintenanceLogs.api';

export default function MaintenanceServiceLogs() {
  const [devices, setDevices] = useState([]);
  const [logs, setLogs] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [actionSuccess, setActionSuccess] = useState(null);

  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [targetLog, setTargetLog] = useState(null);

  const todayStr = new Date().toISOString().split('T')[0];
  const defaultForm = {
    deviceId: '',
    serviceType: '',
    cost: '',
    date: todayStr,
    provider: '',
    status: 'scheduled',
    notes: ''
  };
  const [formData, setFormData] = useState(defaultForm);
  const [formErrors, setFormErrors] = useState({});

  const fetchAll = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [devsRes, logsRes] = await Promise.all([
        traccarGetDevices(),
        getMaintenanceServiceLogsApi()
      ]);
      const devs = Array.isArray(devsRes) ? devsRes : [];
      setDevices(devs);

      const allowedIds = new Set(devs.map(d => Number(d.id)));
      const allLogs = Array.isArray(logsRes?.data) ? logsRes.data : [];
      // Scope strictly to the logged-in user's Traccar devices
      const scoped = allowedIds.size > 0 ? allLogs.filter(l => allowedIds.has(Number(l.deviceId))) : [];
      setLogs(scoped);
    } catch (err) {
      setError(err.message || 'Failed to load maintenance logs');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchAll();
  }, []);

  const getDevice = (deviceId) => devices.find(d => Number(d.id) === Number(deviceId));

  const filteredLogs = logs.filter(log => {
    const dev = getDevice(log.deviceId);
    const name = dev?.name || `Device #${log.deviceId}`;
    const plate = dev?.uniqueId || '';
    const matchesSearch =
      name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      plate.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (log.serviceType || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (log.provider || '').toLowerCase().includes(searchTerm.toLowerCase());
    const matchesStatus = statusFilter === 'all' || log.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const getStatusStyle = (status) => {
    switch (status) {
      case 'completed': return 'success';
      case 'in_progress': return 'warning';
      case 'scheduled':
      default: return 'info';
    }
  };

  const validateForm = () => {
    const errs = {};
    if (!formData.deviceId) errs.deviceId = 'Please select a vehicle';
    if (formData.cost !== '' && (isNaN(formData.cost) || Number(formData.cost) < 0)) {
      errs.cost = 'Cost must be a valid non-negative number';
    }
    setFormErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleOpenAdd = () => {
    setFormData({
      ...defaultForm,
      deviceId: devices[0]?.id ? String(devices[0].id) : ''
    });
    setFormErrors({});
    setIsAddOpen(true);
  };

  const handleOpenEdit = (log) => {
    setTargetLog(log);
    setFormData({
      deviceId: String(log.deviceId),
      serviceType: log.serviceType || '',
      cost: log.cost !== null && log.cost !== undefined ? String(log.cost) : '',
      date: log.date || todayStr,
      provider: log.provider || '',
      status: log.status || 'scheduled',
      notes: log.notes || ''
    });
    setFormErrors({});
    setIsEditOpen(true);
  };

  const handleSaveAdd = async (e) => {
    e.preventDefault();
    if (!validateForm()) return;
    setIsSubmitting(true);
    try {
      const res = await createMaintenanceServiceLogApi({
        deviceId: Number(formData.deviceId),
        serviceType: formData.serviceType,
        cost: formData.cost,
        date: formData.date,
        provider: formData.provider,
        status: formData.status,
        notes: formData.notes
      });
      if (res?.data) {
        setLogs(prev => [res.data, ...prev]);
      }
      setActionSuccess('Maintenance service log saved.');
      setIsAddOpen(false);
    } catch (err) {
      setFormErrors({ submit: err.message || 'Failed to save maintenance log' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!validateForm() || !targetLog?.id) return;
    setIsSubmitting(true);
    try {
      const res = await updateMaintenanceServiceLogApi(targetLog.id, {
        deviceId: Number(formData.deviceId),
        serviceType: formData.serviceType,
        cost: formData.cost,
        date: formData.date,
        provider: formData.provider,
        status: formData.status,
        notes: formData.notes
      });
      if (res?.data) {
        setLogs(prev => prev.map(l => (l.id === targetLog.id ? res.data : l)));
      }
      setActionSuccess('Maintenance service log updated.');
      setIsEditOpen(false);
    } catch (err) {
      setFormErrors({ submit: err.message || 'Failed to update maintenance log' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleStatusChange = async (logId, nextStatus) => {
    setError(null);
    try {
      const res = await updateMaintenanceServiceStatusApi(logId, nextStatus);
      if (res?.data) {
        setLogs(prev => prev.map(l => (l.id === logId ? res.data : l)));
      }
      setActionSuccess(`Status updated to ${nextStatus.replace('_', ' ')}.`);
    } catch (err) {
      setError(err.message || 'Failed to update status');
    }
  };

  const handleConfirmDelete = async () => {
    if (!targetLog?.id) return;
    setIsSubmitting(true);
    try {
      await deleteMaintenanceServiceLogApi(targetLog.id);
      setLogs(prev => prev.filter(l => l.id !== targetLog.id));
      setActionSuccess('Maintenance log deleted.');
      setIsDeleteOpen(false);
    } catch (err) {
      setError(err.message || 'Failed to delete maintenance log');
      setIsDeleteOpen(false);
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
          <div className="p-2 bg-sky-500/10 text-sky-500 rounded-xl"><Wrench className="w-6 h-6" /></div>
          <div>
            <h2 className="text-xl font-bold text-slate-900 dark:text-white">Maintenance Service</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Schedule vehicle repairs, track service center billing, and update repair status.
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
            Schedule Service
          </Button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 absolute left-3.5 top-3 text-slate-400" />
          <input
            type="text"
            placeholder="Search service logs..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-4 py-2 bg-slate-50 dark:bg-slate-800 border dark:border-slate-700/60 rounded-xl text-xs focus:outline-none"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 bg-slate-50 dark:bg-slate-800 border dark:border-slate-700/60 rounded-xl text-xs"
        >
          <option value="all">All Services</option>
          <option value="scheduled">Scheduled</option>
          <option value="in_progress">In Progress</option>
          <option value="completed">Completed</option>
        </select>
      </div>

      {/* Table */}
      <div className="bg-white dark:bg-slate-900 border dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">
        {isLoading ? (
          <div className="p-12 text-center space-y-3">
            <Loader2 className="w-8 h-8 animate-spin mx-auto text-sky-500" />
            <p className="text-xs text-slate-400">Loading maintenance logs...</p>
          </div>
        ) : filteredLogs.length === 0 ? (
          <div className="p-12 text-center text-xs text-slate-400">
            No maintenance service logs found.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                  <th className="py-3.5 px-4">Service Details</th>
                  <th className="py-3.5 px-4">Vehicle</th>
                  <th className="py-3.5 px-4">Service Date</th>
                  <th className="py-3.5 px-4">Cost</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y dark:divide-slate-800 text-xs">
                {filteredLogs.map(log => {
                  const dev = getDevice(log.deviceId);
                  return (
                    <tr key={log.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-slate-800 dark:text-slate-100">{log.serviceType || 'General Service'}</div>
                        {log.provider && <div className="text-[11px] text-slate-400">{log.provider}</div>}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-slate-800 dark:text-slate-100">{dev?.name || `Device #${log.deviceId}`}</div>
                        <div className="text-[11px] font-mono text-slate-400">{dev?.uniqueId || ''}</div>
                      </td>
                      <td className="py-3.5 px-4 text-slate-600 dark:text-slate-300">{log.date || '—'}</td>
                      <td className="py-3.5 px-4 font-mono font-bold">
                        {log.cost !== null && log.cost !== undefined ? `$${Number(log.cost).toFixed(2)}` : '—'}
                      </td>
                      <td className="py-3.5 px-4">
                        <Badge variant={getStatusStyle(log.status)}>
                          {(log.status || 'scheduled').replace('_', ' ').toUpperCase()}
                        </Badge>
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {log.status === 'scheduled' && (
                            <button
                              type="button"
                              onClick={() => handleStatusChange(log.id, 'in_progress')}
                              className="px-2 py-1 bg-amber-500 text-white rounded-lg text-[11px] font-semibold hover:bg-amber-600"
                            >
                              Start
                            </button>
                          )}
                          {log.status === 'in_progress' && (
                            <button
                              type="button"
                              onClick={() => handleStatusChange(log.id, 'completed')}
                              className="px-2 py-1 bg-emerald-500 text-white rounded-lg text-[11px] font-semibold hover:bg-emerald-600"
                            >
                              Complete
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleOpenEdit(log)}
                            className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg text-slate-500 hover:text-sky-500"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => { setTargetLog(log); setIsDeleteOpen(true); }}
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
        isOpen={isAddOpen || isEditOpen}
        onClose={() => { if (!isSubmitting) { setIsAddOpen(false); setIsEditOpen(false); } }}
        title={isEditOpen ? 'Edit Maintenance Repair' : 'Schedule Maintenance Repair'}
        footer={
          <>
            <Button variant="secondary" onClick={() => { setIsAddOpen(false); setIsEditOpen(false); }} disabled={isSubmitting}>Cancel</Button>
            <Button variant="primary" onClick={isEditOpen ? handleSaveEdit : handleSaveAdd} loading={isSubmitting}>
              Save Service
            </Button>
          </>
        }
      >
        <form onSubmit={isEditOpen ? handleSaveEdit : handleSaveAdd} className="space-y-4">
          {formErrors.submit && <div className="p-3 bg-rose-500/10 text-rose-500 rounded-xl text-xs">{formErrors.submit}</div>}

          <div>
            <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1">Select Vehicle *</label>
            <select
              value={formData.deviceId}
              onChange={(e) => setFormData({ ...formData, deviceId: e.target.value })}
              className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border dark:border-slate-700 rounded-xl text-sm"
            >
              <option value="">Select Vehicle</option>
              {devices.map(d => (
                <option key={d.id} value={d.id}>{d.name || d.uniqueId} ({d.uniqueId || d.id})</option>
              ))}
            </select>
            {formErrors.deviceId && <p className="text-xs text-rose-500 mt-1">{formErrors.deviceId}</p>}
          </div>

          <Input
            label="Service Title (Optional)"
            placeholder="e.g. Brake fluid swap & line checks"
            value={formData.serviceType}
            onChange={(e) => setFormData({ ...formData, serviceType: e.target.value })}
          />

          <div className="grid grid-cols-2 gap-3">
            <Input
              type="number"
              step="0.01"
              label="Estimated Cost ($)"
              placeholder="e.g. 250.00"
              value={formData.cost}
              onChange={(e) => setFormData({ ...formData, cost: e.target.value })}
              error={formErrors.cost}
            />
            <Input
              type="date"
              label="Scheduled Date"
              value={formData.date}
              onChange={(e) => setFormData({ ...formData, date: e.target.value })}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Service Center Provider"
              placeholder="e.g. Scania Diagnostic Clinic"
              value={formData.provider}
              onChange={(e) => setFormData({ ...formData, provider: e.target.value })}
            />
            <div>
              <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1">Initial Status</label>
              <select
                value={formData.status}
                onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border dark:border-slate-700 rounded-xl text-sm"
              >
                <option value="scheduled">Scheduled</option>
                <option value="in_progress">In Progress</option>
                <option value="completed">Completed</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1">Repair / Diagnostic Notes</label>
            <textarea
              rows={3}
              value={formData.notes}
              onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
              placeholder="Provide details about symptoms, diagnostic codes..."
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border dark:border-slate-700 rounded-xl text-sm"
            />
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={isDeleteOpen}
        onClose={() => setIsDeleteOpen(false)}
        onConfirm={handleConfirmDelete}
        title="Delete Maintenance Log?"
        message="Are you sure you want to delete this maintenance service log?"
        loading={isSubmitting}
      />
    </div>
  );
}

