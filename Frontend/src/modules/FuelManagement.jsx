import React, { useState, useEffect } from 'react';
import {
  Fuel,
  BarChart2,
  BellRing,
  AlertTriangle,
  RefreshCw,
  Loader2,
  CheckCircle2,
  Droplets,
  TrendingUp,
  Plus,
  Edit2,
  Trash2,
  Search
} from 'lucide-react';

import Button from '../components/ui/Button';
import Badge from '../components/ui/Badge';
import Modal from '../components/ui/Modal';
import Input from '../components/ui/Input';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import BulkFuelTanks from './BulkFuelTanks';
import {
  traccarGetPositions,
  traccarGetEvents,
  traccarGetSummary,
  traccarGetDevices,
  traccarCreateNotification,
  traccarAssignPermission
} from '../api';
import { getDriversApi } from '../api/drivers.api';
import {
  getFuelRefillLogsApi,
  createFuelRefillLogApi,
  updateFuelRefillLogApi,
  deleteFuelRefillLogApi
} from '../api/fuelLogs.api';

export default function FuelManagement({ user }) {
  const [activeTab, setActiveTab] = useState('live'); // 'live' | 'alerts' | 'summary' | 'logs' | 'tanks'
  const [selectedDeviceId, setSelectedDeviceId] = useState('all');

  // Traccar Live / Alerts / Summary State
  const [devices, setDevices] = useState([]);
  const [driversList, setDriversList] = useState([]);
  const [positions, setPositions] = useState([]);
  const [fuelEvents, setFuelEvents] = useState([]);
  const [summaryRows, setSummaryRows] = useState([]);
  const [refillLogs, setRefillLogs] = useState([]);
  const [logSearchTerm, setLogSearchTerm] = useState('');
  const [isLoadingTraccar, setIsLoadingTraccar] = useState(false);
  const [traccarError, setTraccarError] = useState(null);
  const [actionSuccess, setActionSuccess] = useState(null);

  // Date range for Events & Summary (default: current month)
  const todayStr = new Date().toISOString().split('T')[0];
  const monthStartStr = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().split('T')[0];
  const [fromDate, setFromDate] = useState(monthStartStr);
  const [toDate, setToDate] = useState(todayStr);
  const [eventTypeFilter, setEventTypeFilter] = useState('fuelDrop'); // 'fuelDrop' | 'fuelIncrease' | 'all'

  // Fuel Alert Rule Modal State (POST /api/notifications + POST /api/permissions)
  const [isAlertModalOpen, setIsAlertModalOpen] = useState(false);
  const [isSubmittingAlert, setIsSubmittingAlert] = useState(false);
  const [alertForm, setAlertForm] = useState({
    type: 'fuelDrop',
    always: false,
    notificators: 'web',
    threshold: 5,
    deviceId: ''
  });
  const [alertFormError, setAlertFormError] = useState(null);

  // Refueling Log Modal State (Backend /api/fuel-logs)
  const [isLogModalOpen, setIsLogModalOpen] = useState(false);
  const [editingLog, setEditingLog] = useState(null);
  const [deleteLogTarget, setDeleteLogTarget] = useState(null);
  const [isSubmittingLog, setIsSubmittingLog] = useState(false);
  const [logForm, setLogForm] = useState({
    deviceId: '',
    driverName: 'N/A',
    date: todayStr,
    fuelAmount: '',
    cost: '',
    odometer: ''
  });
  const [logFormError, setLogFormError] = useState(null);

  const fetchTraccarFuelData = async () => {
    setIsLoadingTraccar(true);
    setTraccarError(null);
    try {
      const fromIso = new Date(`${fromDate}T00:00:00Z`).toISOString();
      const toIso = new Date(`${toDate}T23:59:59Z`).toISOString();
      const devParam = selectedDeviceId !== 'all' ? selectedDeviceId : null;

      const [devsRes, driversRes, posRes, sumRes, logsRes] = await Promise.all([
        traccarGetDevices().catch(() => []),
        getDriversApi().catch(() => ({ data: [] })),
        traccarGetPositions(devParam).catch(() => []),
        traccarGetSummary({ deviceId: selectedDeviceId, from: fromIso, to: toIso }).catch(() => []),
        getFuelRefillLogsApi(devParam).catch(() => ({ data: [] }))
      ]);

      const devs = Array.isArray(devsRes) ? devsRes : [];
      setDevices(devs);
      setDriversList(Array.isArray(driversRes?.data) ? driversRes.data : []);
      setPositions(Array.isArray(posRes) ? posRes : []);
      setSummaryRows(Array.isArray(sumRes) ? sumRes : []);

      const allowedIds = new Set(devs.map(d => Number(d.id)));
      const rawLogs = Array.isArray(logsRes?.data) ? logsRes.data : [];
      setRefillLogs(allowedIds.size > 0 ? rawLogs.filter(l => allowedIds.has(Number(l.deviceId))) : []);

      // Fetch fuelDrop / fuelIncrease events
      if (eventTypeFilter === 'all') {
        const [drops, increases] = await Promise.all([
          traccarGetEvents({ deviceId: selectedDeviceId, type: 'fuelDrop', from: fromIso, to: toIso }).catch(() => []),
          traccarGetEvents({ deviceId: selectedDeviceId, type: 'fuelIncrease', from: fromIso, to: toIso }).catch(() => [])
        ]);
        const combined = [
          ...(Array.isArray(drops) ? drops : []),
          ...(Array.isArray(increases) ? increases : [])
        ].sort((a, b) => new Date(b.eventTime || b.serverTime) - new Date(a.eventTime || a.serverTime));
        setFuelEvents(combined);
      } else {
        const evts = await traccarGetEvents({
          deviceId: selectedDeviceId,
          type: eventTypeFilter,
          from: fromIso,
          to: toIso
        }).catch(() => []);
        setFuelEvents(Array.isArray(evts) ? evts : []);
      }
    } catch (err) {
      setTraccarError(err.message || 'Failed to load Traccar fuel telemetry');
    } finally {
      setIsLoadingTraccar(false);
    }
  };

  useEffect(() => {
    fetchTraccarFuelData();
  }, [selectedDeviceId, fromDate, toDate, eventTypeFilter]);

  const handleOpenAlertModal = () => {
    setAlertForm({
      type: 'fuelDrop',
      always: false,
      notificators: 'web',
      threshold: 5,
      deviceId: selectedDeviceId !== 'all' ? selectedDeviceId : (devices[0]?.id?.toString() || '')
    });
    setAlertFormError(null);
    setIsAlertModalOpen(true);
  };

  const handleSaveFuelAlert = async (e) => {
    e.preventDefault();
    setIsSubmittingAlert(true);
    setAlertFormError(null);
    try {
      const thresholdKey = alertForm.type === 'fuelIncrease' ? 'fuelIncreaseThreshold' : 'fuelDropThreshold';
      const payload = {
        type: alertForm.type,
        always: Boolean(alertForm.always),
        notificators: alertForm.notificators.trim() || 'web',
        attributes: {
          [thresholdKey]: Number(alertForm.threshold) || 5
        }
      };

      const created = await traccarCreateNotification(payload);
      if (alertForm.deviceId && created?.id) {
        await traccarAssignPermission({
          deviceId: Number(alertForm.deviceId),
          notificationId: Number(created.id)
        });
      }

      setActionSuccess(`Fuel alert (${alertForm.type}) configured in Traccar.`);
      setIsAlertModalOpen(false);
    } catch (err) {
      setAlertFormError(err.message || 'Failed to create fuel notification rule');
    } finally {
      setIsSubmittingAlert(false);
    }
  };

  const handleOpenAddLog = () => {
    setEditingLog(null);
    setLogForm({
      deviceId: selectedDeviceId !== 'all' ? selectedDeviceId : (devices[0]?.id ? String(devices[0].id) : ''),
      driverName: 'N/A',
      date: todayStr,
      fuelAmount: '',
      cost: '',
      odometer: ''
    });
    setLogFormError(null);
    setIsLogModalOpen(true);
  };

  const handleOpenEditLog = (log) => {
    setEditingLog(log);
    setLogForm({
      deviceId: String(log.deviceId),
      driverName: log.driverName || 'N/A',
      date: log.date || todayStr,
      fuelAmount: log.fuelAmount !== null && log.fuelAmount !== undefined ? String(log.fuelAmount) : '',
      cost: log.cost !== null && log.cost !== undefined ? String(log.cost) : '',
      odometer: log.odometer !== null && log.odometer !== undefined ? String(log.odometer) : ''
    });
    setLogFormError(null);
    setIsLogModalOpen(true);
  };

  const handleSaveRefillLog = async (e) => {
    e.preventDefault();
    if (!logForm.deviceId) {
      setLogFormError('Please select a vehicle.');
      return;
    }
    setIsSubmittingLog(true);
    setLogFormError(null);
    try {
      const payload = {
        deviceId: Number(logForm.deviceId),
        driverName: logForm.driverName || 'N/A',
        date: logForm.date,
        fuelAmount: logForm.fuelAmount,
        cost: logForm.cost,
        odometer: logForm.odometer
      };
      if (editingLog?.id) {
        const res = await updateFuelRefillLogApi(editingLog.id, payload);
        if (res?.data) {
          setRefillLogs(prev => prev.map(l => (l.id === editingLog.id ? res.data : l)));
        }
        setActionSuccess('Refueling log updated.');
      } else {
        const res = await createFuelRefillLogApi(payload);
        if (res?.data) {
          setRefillLogs(prev => [res.data, ...prev]);
        }
        setActionSuccess('Refueling ticket logged.');
      }
      setIsLogModalOpen(false);
    } catch (err) {
      setLogFormError(err.message || 'Failed to save refueling log');
    } finally {
      setIsSubmittingLog(false);
    }
  };

  const handleConfirmDeleteLog = async () => {
    if (!deleteLogTarget?.id) return;
    setIsSubmittingLog(true);
    try {
      await deleteFuelRefillLogApi(deleteLogTarget.id);
      setRefillLogs(prev => prev.filter(l => l.id !== deleteLogTarget.id));
      setActionSuccess('Refueling log deleted.');
      setDeleteLogTarget(null);
    } catch (err) {
      setTraccarError(err.message || 'Failed to delete refueling log');
      setDeleteLogTarget(null);
    } finally {
      setIsSubmittingLog(false);
    }
  };

  const getDeviceName = (deviceId) => {
    const dev = devices.find(d => Number(d.id) === Number(deviceId));
    return dev ? (dev.name || dev.uniqueId || `Device #${deviceId}`) : `Device #${deviceId}`;
  };

  const filteredRefillLogs = refillLogs.filter(log => {
    const devName = getDeviceName(log.deviceId);
    const q = logSearchTerm.toLowerCase();
    return (
      devName.toLowerCase().includes(q) ||
      (log.driverName || '').toLowerCase().includes(q) ||
      (log.date || '').toLowerCase().includes(q)
    );
  });

  // Liters this month (current YYYY-MM)
  const currentMonthPrefix = new Date().toISOString().slice(0, 7);
  const litersThisMonth = refillLogs
    .filter(l => (l.date || '').startsWith(currentMonthPrefix))
    .reduce((sum, l) => sum + (Number(l.fuelAmount) || 0), 0);

  // Consumption calculation (L / 100 km) compared to previous entry for the same vehicle
  const getConsumptionForLog = (log) => {
    if (!log.fuelAmount || !log.odometer) return '—';
    const sameVehicleLogs = refillLogs
      .filter(l => Number(l.deviceId) === Number(log.deviceId) && l.odometer !== null && l.odometer !== undefined)
      .sort((a, b) => Number(a.odometer) - Number(b.odometer));
    const idx = sameVehicleLogs.findIndex(l => l.id === log.id);
    if (idx <= 0) return '—';
    const prevOdo = Number(sameVehicleLogs[idx - 1].odometer);
    const dist = Number(log.odometer) - prevOdo;
    if (dist <= 0) return '—';
    return `${((Number(log.fuelAmount) / dist) * 100).toFixed(1)} L/100km`;
  };

  const totalSpentFuelSummary = summaryRows.reduce((sum, r) => sum + (Number(r.spentFuel) || 0), 0);
  const totalDistanceSummaryKm = summaryRows.reduce((sum, r) => sum + ((Number(r.distance) || 0) / 1000), 0);

  return (
    <div className="space-y-6 text-sm">
      {actionSuccess && (
        <div className="bg-emerald-500/10 border border-emerald-500/30 text-emerald-500 p-4 rounded-2xl flex items-center justify-between text-xs font-bold">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4" />
            {actionSuccess}
          </span>
          <button onClick={() => setActionSuccess(null)} className="text-emerald-500 hover:text-emerald-300">&times;</button>
        </div>
      )}

      {traccarError && (
        <div className="bg-rose-500/10 border border-rose-500/20 text-rose-500 p-4 rounded-2xl flex items-center justify-between text-xs font-semibold">
          <span className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            {traccarError}
          </span>
          <Button variant="secondary" size="sm" onClick={fetchTraccarFuelData}>Retry</Button>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div className="flex items-center gap-2.5">
          <div className="p-2 bg-sky-500/10 text-sky-500 rounded-xl">
            <Fuel className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">Fuel Tracking</h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Live fuel telemetry, theft/refill alerts, and monthly consumption reports via Traccar API
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="primary" size="sm" onClick={handleOpenAddLog} className="flex items-center gap-1.5">
            <Plus className="w-3.5 h-3.5" />
            Log Refueling
          </Button>
          <Button variant="secondary" size="sm" onClick={handleOpenAlertModal} className="flex items-center gap-1.5">
            <BellRing className="w-3.5 h-3.5 text-amber-500" />
            Setup Fuel Alert
          </Button>
          <Button variant="secondary" size="sm" onClick={fetchTraccarFuelData} disabled={isLoadingTraccar} className="flex items-center gap-1.5">
            <RefreshCw className={`w-3.5 h-3.5 ${isLoadingTraccar ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
        </div>
      </div>

      {/* Filters Bar */}
      <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border dark:border-slate-800 shadow-sm flex flex-wrap items-center gap-3 justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <select
            value={selectedDeviceId}
            onChange={(e) => setSelectedDeviceId(e.target.value)}
            className="px-3 py-2 bg-slate-50 dark:bg-slate-800 border dark:border-slate-700/60 rounded-xl text-xs text-slate-800 dark:text-slate-200 focus:outline-none"
          >
            <option value="all">All Vehicles</option>
            {devices.map(d => (
              <option key={d.id} value={d.id}>{d.name || d.uniqueId} (#{d.id})</option>
            ))}
          </select>

          {(activeTab === 'alerts' || activeTab === 'summary') && (
            <>
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="px-3 py-2 bg-slate-50 dark:bg-slate-800 border dark:border-slate-700/60 rounded-xl text-xs text-slate-800 dark:text-slate-200"
              />
              <span className="text-xs text-slate-400">to</span>
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="px-3 py-2 bg-slate-50 dark:bg-slate-800 border dark:border-slate-700/60 rounded-xl text-xs text-slate-800 dark:text-slate-200"
              />
            </>
          )}

          {activeTab === 'alerts' && (
            <select
              value={eventTypeFilter}
              onChange={(e) => setEventTypeFilter(e.target.value)}
              className="px-3 py-2 bg-slate-50 dark:bg-slate-800 border dark:border-slate-700/60 rounded-xl text-xs text-slate-800 dark:text-slate-200"
            >
              <option value="fuelDrop">Fuel Drop / Theft (fuelDrop)</option>
              <option value="fuelIncrease">Fuel Refill (fuelIncrease)</option>
              <option value="all">All Fuel Events</option>
            </select>
          )}
        </div>

        {/* Tabs */}
        <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
          {[
            { id: 'live', label: 'Live Fuel Level' },
            { id: 'alerts', label: 'Theft & Refill Alerts' },
            { id: 'summary', label: 'Monthly Summary' },
            { id: 'logs', label: 'Refueling Logs' },
            { id: 'tanks', label: 'Bulk Fuel Tanks' }
          ].map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                activeTab === tab.id
                  ? 'bg-sky-500 text-white shadow'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* TAB 1: LIVE FUEL LEVEL (GET /api/positions) */}
      {activeTab === 'live' && (
        <div className="bg-white dark:bg-slate-900 border dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">
          {isLoadingTraccar ? (
            <div className="p-12 text-center space-y-3">
              <Loader2 className="w-8 h-8 animate-spin mx-auto text-sky-500" />
              <p className="text-xs text-slate-400">Loading live fuel telemetry from /api/positions...</p>
            </div>
          ) : positions.length === 0 ? (
            <div className="p-12 text-center space-y-2">
              <Droplets className="w-10 h-10 text-slate-300 dark:text-slate-700 mx-auto" />
              <p className="text-xs font-semibold text-slate-500">No live position telemetry available.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                    <th className="py-3.5 px-4">Vehicle</th>
                    <th className="py-3.5 px-4">Fuel Level (attributes.fuel)</th>
                    <th className="py-3.5 px-4">Consumption Rate</th>
                    <th className="py-3.5 px-4">Total Distance</th>
                    <th className="py-3.5 px-4">Engine Hours</th>
                    <th className="py-3.5 px-4">Last Updated</th>
                  </tr>
                </thead>
                <tbody className="divide-y dark:divide-slate-800 text-xs">
                  {positions.map(pos => {
                    const attrs = pos.attributes || {};
                    const fuelVal = attrs.fuel !== undefined ? attrs.fuel : 'N/A';
                    const consumptionVal = attrs.fuelConsumption !== undefined ? attrs.fuelConsumption : 'N/A';
                    const distKm = attrs.totalDistance !== undefined ? (Number(attrs.totalDistance) / 1000).toFixed(1) : 'N/A';
                    const hoursVal = attrs.hours !== undefined ? (Number(attrs.hours) / 3600000).toFixed(1) : 'N/A';
                    return (
                      <tr key={pos.id || pos.deviceId} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                        <td className="py-3.5 px-4 font-semibold text-slate-800 dark:text-slate-100">
                          {getDeviceName(pos.deviceId)}
                        </td>
                        <td className="py-3.5 px-4 font-mono font-bold text-sky-500">
                          {fuelVal !== 'N/A' ? `${fuelVal}` : <span className="text-slate-400 font-normal">Not reported</span>}
                        </td>
                        <td className="py-3.5 px-4 font-mono text-slate-600 dark:text-slate-300">
                          {consumptionVal !== 'N/A' ? `${consumptionVal}` : '—'}
                        </td>
                        <td className="py-3.5 px-4 font-mono text-slate-600 dark:text-slate-300">
                          {distKm !== 'N/A' ? `${distKm} km` : '—'}
                        </td>
                        <td className="py-3.5 px-4 font-mono text-slate-600 dark:text-slate-300">
                          {hoursVal !== 'N/A' ? `${hoursVal} hrs` : '—'}
                        </td>
                        <td className="py-3.5 px-4 text-slate-400">
                          {pos.serverTime ? new Date(pos.serverTime).toLocaleString() : '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: FUEL THEFT & REFILL ALERTS (GET /api/events & POST /api/notifications) */}
      {activeTab === 'alerts' && (
        <div className="bg-white dark:bg-slate-900 border dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">
          {isLoadingTraccar ? (
            <div className="p-12 text-center space-y-3">
              <Loader2 className="w-8 h-8 animate-spin mx-auto text-sky-500" />
              <p className="text-xs text-slate-400">Loading fuel events...</p>
            </div>
          ) : fuelEvents.length === 0 ? (
            <div className="p-12 text-center space-y-2">
              <BellRing className="w-10 h-10 text-slate-300 dark:text-slate-700 mx-auto" />
              <p className="text-xs font-semibold text-slate-500">No fuel drop or refill events found for this range.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                    <th className="py-3.5 px-4">Event ID</th>
                    <th className="py-3.5 px-4">Vehicle</th>
                    <th className="py-3.5 px-4">Event Type</th>
                    <th className="py-3.5 px-4">Fuel Reading</th>
                    <th className="py-3.5 px-4">Event Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y dark:divide-slate-800 text-xs">
                  {fuelEvents.map(evt => (
                    <tr key={evt.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                      <td className="py-3.5 px-4 font-mono text-slate-400">#{evt.id}</td>
                      <td className="py-3.5 px-4 font-semibold text-slate-800 dark:text-slate-100">
                        {getDeviceName(evt.deviceId)}
                      </td>
                      <td className="py-3.5 px-4">
                        <Badge variant={evt.type === 'fuelDrop' ? 'danger' : 'success'}>
                          {evt.type}
                        </Badge>
                      </td>
                      <td className="py-3.5 px-4 font-mono font-bold text-slate-700 dark:text-slate-200">
                        {evt.attributes?.fuel !== undefined ? evt.attributes.fuel : '—'}
                      </td>
                      <td className="py-3.5 px-4 text-slate-400">
                        {evt.eventTime ? new Date(evt.eventTime).toLocaleString() : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: MONTHLY / TRIP FUEL SUMMARY (GET /api/reports/summary) */}
      {activeTab === 'summary' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border dark:border-slate-800 flex items-center gap-3">
              <div className="p-2.5 bg-sky-500/10 text-sky-500 rounded-xl"><Droplets className="w-5 h-5" /></div>
              <div>
                <p className="text-[11px] text-slate-400 uppercase font-bold">Total Spent Fuel</p>
                <p className="text-lg font-bold text-slate-900 dark:text-white">{totalSpentFuelSummary.toFixed(2)} L</p>
              </div>
            </div>
            <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border dark:border-slate-800 flex items-center gap-3">
              <div className="p-2.5 bg-emerald-500/10 text-emerald-500 rounded-xl"><TrendingUp className="w-5 h-5" /></div>
              <div>
                <p className="text-[11px] text-slate-400 uppercase font-bold">Total Distance</p>
                <p className="text-lg font-bold text-slate-900 dark:text-white">{totalDistanceSummaryKm.toFixed(1)} km</p>
              </div>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">
            {isLoadingTraccar ? (
              <div className="p-12 text-center space-y-3">
                <Loader2 className="w-8 h-8 animate-spin mx-auto text-sky-500" />
                <p className="text-xs text-slate-400">Loading /api/reports/summary...</p>
              </div>
            ) : summaryRows.length === 0 ? (
              <div className="p-12 text-center space-y-2">
                <BarChart2 className="w-10 h-10 text-slate-300 dark:text-slate-700 mx-auto" />
                <p className="text-xs font-semibold text-slate-500">No summary report data for selected dates.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                      <th className="py-3.5 px-4">Vehicle</th>
                      <th className="py-3.5 px-4">Spent Fuel</th>
                      <th className="py-3.5 px-4">Distance</th>
                      <th className="py-3.5 px-4">Avg / Max Speed</th>
                      <th className="py-3.5 px-4">Odometer (Start → End)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y dark:divide-slate-800 text-xs">
                    {summaryRows.map((row, idx) => (
                      <tr key={row.deviceId || idx} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                        <td className="py-3.5 px-4 font-semibold text-slate-800 dark:text-slate-100">
                          {row.deviceName || getDeviceName(row.deviceId)}
                        </td>
                        <td className="py-3.5 px-4 font-mono font-bold text-sky-500">
                          {Number(row.spentFuel || 0).toFixed(2)} L
                        </td>
                        <td className="py-3.5 px-4 font-mono text-slate-600 dark:text-slate-300">
                          {(Number(row.distance || 0) / 1000).toFixed(1)} km
                        </td>
                        <td className="py-3.5 px-4 font-mono text-slate-600 dark:text-slate-300">
                          {Number(row.averageSpeed || 0).toFixed(1)} / {Number(row.maxSpeed || 0).toFixed(1)} kn
                        </td>
                        <td className="py-3.5 px-4 font-mono text-slate-500">
                          {(Number(row.startOdometer || 0) / 1000).toFixed(0)} → {(Number(row.endOdometer || 0) / 1000).toFixed(0)} km
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: REFUELING LOGS (Backend DB /api/fuel-logs) */}
      {activeTab === 'logs' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div className="relative w-full sm:w-80">
              <Search className="w-4 h-4 absolute left-3.5 top-3 text-slate-400" />
              <input
                type="text"
                placeholder="Search by vehicle, driver, or date..."
                value={logSearchTerm}
                onChange={(e) => setLogSearchTerm(e.target.value)}
                className="w-full pl-9 pr-4 py-2 bg-slate-50 dark:bg-slate-800 border dark:border-slate-700/60 rounded-xl text-xs focus:outline-none"
              />
            </div>
            <div className="flex items-center gap-4 text-xs">
              <span className="text-slate-400">
                Liters this month: <strong className="text-sky-500">{litersThisMonth.toFixed(1)} L</strong>
              </span>
              <span className="text-slate-400">
                Total Entries: <strong className="text-slate-700 dark:text-slate-200">{filteredRefillLogs.length}</strong>
              </span>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">
            {isLoadingTraccar ? (
              <div className="p-12 text-center space-y-3">
                <Loader2 className="w-8 h-8 animate-spin mx-auto text-sky-500" />
                <p className="text-xs text-slate-400">Loading refueling logs...</p>
              </div>
            ) : filteredRefillLogs.length === 0 ? (
              <div className="p-12 text-center text-xs text-slate-400">
                No refueling logs found. Click "Log Refueling" to add an entry.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                      <th className="py-3.5 px-4">Vehicle</th>
                      <th className="py-3.5 px-4">Driver</th>
                      <th className="py-3.5 px-4">Date</th>
                      <th className="py-3.5 px-4">Volume (L)</th>
                      <th className="py-3.5 px-4">Total Cost</th>
                      <th className="py-3.5 px-4">Odometer</th>
                      <th className="py-3.5 px-4">Consumption</th>
                      <th className="py-3.5 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y dark:divide-slate-800 text-xs">
                    {filteredRefillLogs.map(log => (
                      <tr key={log.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                        <td className="py-3.5 px-4 font-semibold text-slate-800 dark:text-slate-100">
                          {getDeviceName(log.deviceId)}
                        </td>
                        <td className="py-3.5 px-4 font-medium text-slate-700 dark:text-slate-200">
                          {log.driverName || 'N/A'}
                        </td>
                        <td className="py-3.5 px-4 text-slate-500">{log.date || '—'}</td>
                        <td className="py-3.5 px-4 font-mono">
                          {log.fuelAmount !== null && log.fuelAmount !== undefined ? `${log.fuelAmount} L` : '—'}
                        </td>
                        <td className="py-3.5 px-4 font-mono font-bold">
                          {log.cost !== null && log.cost !== undefined ? `$${Number(log.cost).toFixed(2)}` : '—'}
                        </td>
                        <td className="py-3.5 px-4 font-mono text-slate-500">
                          {log.odometer !== null && log.odometer !== undefined ? `${log.odometer} km` : '—'}
                        </td>
                        <td className="py-3.5 px-4 font-mono text-sky-500">
                          {getConsumptionForLog(log)}
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleOpenEditLog(log)}
                              className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg text-slate-500 hover:text-sky-500"
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteLogTarget(log)}
                              className="p-1.5 hover:bg-red-50 dark:hover:bg-red-950/20 rounded-lg text-slate-500 hover:text-red-500"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 5: BULK FUEL TANKS (Backend DB /api/fuel-tanks) */}
      {activeTab === 'tanks' && <BulkFuelTanks user={user} />}

      {/* Log Refueling Ticket Modal */}
      <Modal
        isOpen={isLogModalOpen}
        onClose={() => !isSubmittingLog && setIsLogModalOpen(false)}
        title={editingLog ? 'Edit Refueling Ticket' : 'Log Refueling Ticket'}
        footer={
          <>
            <Button variant="secondary" onClick={() => setIsLogModalOpen(false)} disabled={isSubmittingLog}>Cancel</Button>
            <Button variant="primary" onClick={handleSaveRefillLog} loading={isSubmittingLog}>Save Entry</Button>
          </>
        }
      >
        <form onSubmit={handleSaveRefillLog} className="space-y-4">
          {logFormError && (
            <div className="p-3 bg-rose-500/10 text-rose-500 rounded-xl text-xs font-medium">{logFormError}</div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1">Select Vehicle *</label>
            <select
              value={logForm.deviceId}
              onChange={(e) => setLogForm({ ...logForm, deviceId: e.target.value })}
              className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border dark:border-slate-700 rounded-xl text-sm"
            >
              <option value="">Select Vehicle</option>
              {devices.map(d => (
                <option key={d.id} value={d.id}>{d.name || d.uniqueId} (#{d.id})</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1">Driver (Who Refueled)</label>
            <select
              value={logForm.driverName || 'N/A'}
              onChange={(e) => setLogForm({ ...logForm, driverName: e.target.value })}
              className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border dark:border-slate-700 rounded-xl text-sm"
            >
              <option value="N/A">N/A</option>
              {driversList.map(drv => (
                <option key={drv.id} value={drv.name}>
                  {drv.name}{drv.uniqueId ? ` (${drv.uniqueId})` : ''}
                </option>
              ))}
              {logForm.driverName &&
                logForm.driverName !== 'N/A' &&
                !driversList.some(drv => drv.name === logForm.driverName) && (
                  <option value={logForm.driverName}>{logForm.driverName}</option>
                )}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Input
              type="number"
              step="0.1"
              label="Odometer (km)"
              placeholder="e.g. 45200"
              value={logForm.odometer}
              onChange={(e) => setLogForm({ ...logForm, odometer: e.target.value })}
            />
            <Input
              type="date"
              label="Refueling Date"
              value={logForm.date}
              onChange={(e) => setLogForm({ ...logForm, date: e.target.value })}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Input
              type="number"
              step="0.01"
              label="Fuel Volume (Liters)"
              placeholder="e.g. 50"
              value={logForm.fuelAmount}
              onChange={(e) => setLogForm({ ...logForm, fuelAmount: e.target.value })}
            />
            <Input
              type="number"
              step="0.01"
              label="Total Cost ($)"
              placeholder="e.g. 85.00"
              value={logForm.cost}
              onChange={(e) => setLogForm({ ...logForm, cost: e.target.value })}
            />
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(deleteLogTarget)}
        onClose={() => setDeleteLogTarget(null)}
        onConfirm={handleConfirmDeleteLog}
        title="Delete Refueling Log?"
        message="Are you sure you want to delete this refueling entry?"
        loading={isSubmittingLog}
      />

      {/* Setup Fuel Alert Modal (POST /api/notifications + POST /api/permissions) */}
      <Modal
        isOpen={isAlertModalOpen}
        onClose={() => !isSubmittingAlert && setIsAlertModalOpen(false)}
        title="Configure Fuel Theft / Refill Alert"
        footer={
          <>
            <Button variant="secondary" onClick={() => setIsAlertModalOpen(false)} disabled={isSubmittingAlert}>Cancel</Button>
            <Button variant="primary" onClick={handleSaveFuelAlert} loading={isSubmittingAlert}>Save Fuel Alert</Button>
          </>
        }
      >
        <form onSubmit={handleSaveFuelAlert} className="space-y-4">
          {alertFormError && (
            <div className="p-3 bg-red-50 dark:bg-red-950/20 text-red-500 rounded-xl text-xs font-medium">{alertFormError}</div>
          )}

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider">Alert Type</label>
            <select
              value={alertForm.type}
              onChange={(e) => setAlertForm({ ...alertForm, type: e.target.value })}
              className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border rounded-xl text-sm"
            >
              <option value="fuelDrop">fuelDrop (Theft / Leakage)</option>
              <option value="fuelIncrease">fuelIncrease (Refueling)</option>
            </select>
          </div>

          <Input
            type="number"
            label={alertForm.type === 'fuelIncrease' ? 'fuelIncreaseThreshold (Liters / %)' : 'fuelDropThreshold (Liters / %)'}
            value={alertForm.threshold}
            onChange={(e) => setAlertForm({ ...alertForm, threshold: e.target.value })}
          />

          <Input
            label="Notificators"
            placeholder="web,firebase"
            value={alertForm.notificators}
            onChange={(e) => setAlertForm({ ...alertForm, notificators: e.target.value })}
          />

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider">Link to Vehicle (Optional)</label>
            <select
              value={alertForm.deviceId}
              onChange={(e) => setAlertForm({ ...alertForm, deviceId: e.target.value })}
              className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border rounded-xl text-sm"
            >
              <option value="">Global (Do not link specific device)</option>
              {devices.map(d => (
                <option key={d.id} value={d.id}>{d.name || d.uniqueId} (#{d.id})</option>
              ))}
            </select>
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
            <input
              type="checkbox"
              checked={alertForm.always}
              onChange={(e) => setAlertForm({ ...alertForm, always: e.target.checked })}
            />
            Always notify all devices (always: true)
          </label>
        </form>
      </Modal>
    </div>
  );
}
