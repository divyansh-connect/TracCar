import React, { useState, useEffect } from 'react';
import {
  ShieldCheck,
  Search,
  RotateCcw,
  Clock,
  Truck,
  AlertTriangle,
  Loader2,
  FileSpreadsheet,
  MapPin,
  RefreshCw
} from 'lucide-react';
import Button from '../components/ui/Button';
import Badge from '../components/ui/Badge';
import {
  traccarGetEvents,
  traccarGetDevices
} from '../api';

const MOCK_EVENT_TYPES = [
  { id: 'all', name: 'All Event Types' },
  { id: 'deviceOnline', name: 'Device Online' },
  { id: 'deviceOffline', name: 'Device Offline' },
  { id: 'deviceMoving', name: 'Device Moving' },
  { id: 'deviceStopped', name: 'Device Stopped' },
  { id: 'geofenceEntered', name: 'Geofence Entered' },
  { id: 'geofenceExited', name: 'Geofence Exited' },
  { id: 'commandResult', name: 'Command Result' },
  { id: 'alarm', name: 'Alarm / SOS' }
];

export default function AuditLogs() {
  const [fromDate, setFromDate] = useState(() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d.toISOString().slice(0, 16);
  });
  const [toDate, setToDate] = useState(() => {
    const d = new Date();
    d.setHours(23, 59, 59, 999);
    return d.toISOString().slice(0, 16);
  });

  const [devices, setDevices] = useState([]);
  const [selectedDevice, setSelectedDevice] = useState('all');
  const [selectedEventType, setSelectedEventType] = useState('all');
  const [searchTerm, setSearchTerm] = useState('');

  const [events, setEvents] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);

  // Load real device dictionary to map device IDs to vehicle names
  useEffect(() => {
    async function loadDevices() {
      try {
        const devs = await traccarGetDevices();
        setDevices(Array.isArray(devs) ? devs : []);
      } catch (err) {
        console.warn('[AuditLogs] Could not load devices dictionary:', err.message);
      }
    }
    loadDevices();
  }, []);

  const fetchEvents = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const fromIso = fromDate ? new Date(fromDate).toISOString() : undefined;
      const toIso = toDate ? new Date(toDate).toISOString() : undefined;

      const rawEvents = await traccarGetEvents({
        deviceId: selectedDevice,
        type: selectedEventType,
        from: fromIso,
        to: toIso
      });

      setEvents(Array.isArray(rawEvents) ? rawEvents : []);
    } catch (err) {
      console.error('[AuditLogs API Error]:', err.message);
      setError(err.message || 'Failed to fetch event logs from Traccar API.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchEvents();
  }, []);

  const deviceMap = devices.reduce((acc, d) => {
    acc[d.id] = d.name || d.uniqueId || `Device #${d.id}`;
    return acc;
  }, {});

  const filteredEvents = events.filter(ev => {
    const devName = deviceMap[ev.deviceId] || `Device #${ev.deviceId || 'N/A'}`;
    const evType = ev.type || '';
    const matchesSearch =
      devName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      evType.toLowerCase().includes(searchTerm.toLowerCase());
    return matchesSearch;
  });

  const handleResetFilters = () => {
    const dStart = new Date();
    dStart.setHours(0, 0, 0, 0);
    const dEnd = new Date();
    dEnd.setHours(23, 59, 59, 999);

    setFromDate(dStart.toISOString().slice(0, 16));
    setToDate(dEnd.toISOString().slice(0, 16));
    setSelectedDevice('all');
    setSelectedEventType('all');
    setSearchTerm('');
    fetchEvents();
  };

  const getEventBadgeVariant = (type) => {
    if (!type) return 'default';
    if (type.includes('Online') || type.includes('Entered')) return 'success';
    if (type.includes('Offline') || type.includes('Stopped')) return 'warning';
    if (type.includes('alarm') || type.includes('Alarm')) return 'danger';
    return 'info';
  };

  return (
    <div className="space-y-6">
      {/* Context Banner */}
      <div className="bg-slate-900 text-slate-200 p-4 rounded-2xl border border-slate-800 text-xs space-y-1">
        <div className="flex items-center gap-2 text-sky-400 font-bold uppercase tracking-wider text-[11px]">
          <ShieldCheck className="w-4 h-4" />
          <span>Audit Logs / Event History Context Notice</span>
        </div>
        <p className="text-slate-300 leading-relaxed text-[11px]">
          View device telemetry logs, state transitions, and security event history. Historical event records are read-only and immutable.
        </p>
      </div>

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <div className="p-2 bg-sky-500/10 text-sky-500 rounded-xl">
            <FileSpreadsheet className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">Audit Logs / Event History</h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">Review historical system events, alarms, and device state changes from Traccar</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={handleResetFilters} className="flex items-center gap-1.5">
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Filters
          </Button>
          <Button variant="primary" size="sm" onClick={fetchEvents} disabled={isLoading} className="flex items-center gap-1.5">
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            Apply Filters / Refresh
          </Button>
        </div>
      </div>

      {/* Filter Controls Bar */}
      <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border dark:border-slate-800 shadow-sm space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">From Date/Time</label>
            <input
              type="datetime-local"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border dark:border-slate-700/60 rounded-xl text-xs text-slate-800 dark:text-slate-200"
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">To Date/Time</label>
            <input
              type="datetime-local"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border dark:border-slate-700/60 rounded-xl text-xs text-slate-800 dark:text-slate-200"
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">Device Selector</label>
            <select
              value={selectedDevice}
              onChange={(e) => setSelectedDevice(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border dark:border-slate-700/60 rounded-xl text-xs text-slate-800 dark:text-slate-200"
            >
              <option value="all">All Devices</option>
              {devices.map(d => (
                <option key={d.id} value={d.id}>{d.name || d.uniqueId} (#{d.id})</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">Event Type</label>
            <select
              value={selectedEventType}
              onChange={(e) => setSelectedEventType(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border dark:border-slate-700/60 rounded-xl text-xs text-slate-800 dark:text-slate-200"
            >
              {MOCK_EVENT_TYPES.map(et => (
                <option key={et.id} value={et.id}>{et.name}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex items-center justify-between pt-2 border-t dark:border-slate-800">
          <div className="relative w-full max-w-md">
            <Search className="w-4 h-4 absolute left-3.5 top-2.5 text-slate-400" />
            <input
              type="text"
              placeholder="Search in events..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-4 py-1.5 bg-slate-50 dark:bg-slate-800 border dark:border-slate-700/60 rounded-xl text-xs focus:outline-none text-slate-800 dark:text-slate-200"
            />
          </div>
          <span className="text-xs text-slate-400 hidden sm:inline">Events Matched: <strong className="text-sky-500">{filteredEvents.length}</strong></span>
        </div>
      </div>

      {/* Content States */}
      {error ? (
        <div className="bg-rose-500/10 border border-rose-500/20 rounded-2xl p-12 text-center space-y-3">
          <AlertTriangle className="w-10 h-10 text-rose-500 mx-auto" />
          <h3 className="text-sm font-bold text-rose-600 dark:text-rose-400">Failed to Fetch Event History</h3>
          <p className="text-xs text-rose-600/80 dark:text-rose-300/80 max-w-sm mx-auto">
            {error}
          </p>
          <Button variant="secondary" size="sm" onClick={fetchEvents}>
            Retry Query
          </Button>
        </div>
      ) : isLoading ? (
        <div className="bg-white dark:bg-slate-900 border dark:border-slate-800 rounded-2xl p-12 text-center space-y-3">
          <Loader2 className="w-8 h-8 animate-spin mx-auto text-sky-500" />
          <p className="text-xs font-semibold text-slate-400">Querying events from Traccar API...</p>
        </div>
      ) : filteredEvents.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border dark:border-slate-800 rounded-2xl p-12 text-center space-y-3">
          <Clock className="w-12 h-12 text-slate-300 dark:text-slate-700 mx-auto" />
          <h3 className="text-sm font-bold text-slate-700 dark:text-slate-300">No Events Found</h3>
          <p className="text-xs text-slate-400">No event records match the selected date range or filter criteria.</p>
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 border dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                  <th className="py-3.5 px-4">Timestamp</th>
                  <th className="py-3.5 px-4">Event Type</th>
                  <th className="py-3.5 px-4">Device</th>
                  <th className="py-3.5 px-4">Position / Event Attributes</th>
                </tr>
              </thead>
              <tbody className="divide-y dark:divide-slate-800 text-xs">
                {filteredEvents.map(ev => {
                  const devName = deviceMap[ev.deviceId] || `Device #${ev.deviceId || 'N/A'}`;
                  const formattedTime = ev.eventTime ? new Date(ev.eventTime).toLocaleString() : ev.serverTime ? new Date(ev.serverTime).toLocaleString() : 'N/A';
                  return (
                    <tr key={ev.id || Math.random()} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30 transition-colors">
                      <td className="py-3.5 px-4 font-mono text-slate-500 whitespace-nowrap">
                        {formattedTime}
                      </td>
                      <td className="py-3.5 px-4">
                        <Badge variant={getEventBadgeVariant(ev.type)}>
                          {ev.type || 'Event'}
                        </Badge>
                      </td>
                      <td className="py-3.5 px-4 font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                        <Truck className="w-4 h-4 text-sky-500 shrink-0" />
                        {devName}
                      </td>
                      <td className="py-3.5 px-4 text-slate-600 dark:text-slate-300 font-mono text-[11px]">
                        {ev.attributes ? JSON.stringify(ev.attributes) : ev.geofenceId ? `Geofence ID: ${ev.geofenceId}` : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
