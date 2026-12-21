import React, { useState, useEffect } from 'react';
import {
  Server,
  RefreshCw,
  Users,
  Smartphone,
  Globe,
  MessageSquare,
  Mail,
  SmartphoneNfc,
  MapPin,
  Compass,
  Activity,
  BarChart2,
  Loader2,
  AlertTriangle
} from 'lucide-react';
import Button from '../components/ui/Button';
import Badge from '../components/ui/Badge';
import { traccarGetStatistics } from '../api';

export default function ServerStatistics() {
  const [fromDate, setFromDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 7);
    return d.toISOString().slice(0, 16);
  });
  const [toDate, setToDate] = useState(() => {
    return new Date().toISOString().slice(0, 16);
  });

  const [statsData, setStatsData] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchStatistics = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const fromIso = fromDate ? new Date(fromDate).toISOString() : undefined;
      const toIso = toDate ? new Date(toDate).toISOString() : undefined;

      const data = await traccarGetStatistics({ from: fromIso, to: toIso });
      setStatsData(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('[ServerStatistics API Error]:', err.message);
      setError(err.message || 'Server statistics API is not available or enabled on this Traccar server instance.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchStatistics();
  }, []);

  // Compute aggregate totals across returned daily stat objects
  const summary = statsData.reduce((acc, curr) => {
    acc.activeUsers = Math.max(acc.activeUsers, curr.activeUsers || 0);
    acc.activeDevices = Math.max(acc.activeDevices, curr.activeDevices || 0);
    acc.requests += (curr.requests || 0);
    acc.messagesReceived += (curr.messagesReceived || 0);
    acc.messagesStored += (curr.messagesStored || 0);
    acc.mailSent += (curr.mailSent || 0);
    acc.smsSent += (curr.smsSent || 0);
    acc.geocoderRequests += (curr.geocoderRequests || 0);
    acc.geolocationRequests += (curr.geolocationRequests || 0);
    return acc;
  }, {
    activeUsers: 0,
    activeDevices: 0,
    requests: 0,
    messagesReceived: 0,
    messagesStored: 0,
    mailSent: 0,
    smsSent: 0,
    geocoderRequests: 0,
    geolocationRequests: 0
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <div className="p-2 bg-sky-500/10 text-sky-500 rounded-xl">
            <Server className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">Server Statistics</h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">Server throughput metrics and system resource usage</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="primary"
            size="sm"
            onClick={fetchStatistics}
            disabled={isLoading}
            className="flex items-center gap-2"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            Refresh Statistics
          </Button>
        </div>
      </div>

      {/* Date Range Picker Bar */}
      <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border dark:border-slate-800 shadow-sm flex flex-col sm:flex-row items-center justify-between gap-4 text-xs">
        <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">From Date/Time</label>
            <input
              type="datetime-local"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border dark:border-slate-700/60 rounded-xl text-xs text-slate-800 dark:text-slate-200"
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">To Date/Time</label>
            <input
              type="datetime-local"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border dark:border-slate-700/60 rounded-xl text-xs text-slate-800 dark:text-slate-200"
            />
          </div>
          <div className="mt-4 sm:mt-0">
            <Button variant="secondary" size="sm" onClick={fetchStatistics}>Query Range</Button>
          </div>
        </div>
      </div>

      {/* States Handling */}
      {isLoading ? (
        <div className="bg-white dark:bg-slate-900 border dark:border-slate-800 rounded-2xl p-12 text-center space-y-3">
          <Loader2 className="w-8 h-8 animate-spin mx-auto text-sky-500" />
          <p className="text-xs font-semibold text-slate-400">Fetching server statistics...</p>
        </div>
      ) : error ? (
        <div className="bg-rose-500/10 border border-rose-500/20 rounded-2xl p-12 text-center space-y-3">
          <AlertTriangle className="w-10 h-10 text-rose-500 mx-auto" />
          <h3 className="text-sm font-bold text-rose-600 dark:text-rose-400">Statistics Not Supported or Available</h3>
          <p className="text-xs text-rose-600/80 dark:text-rose-300/80 max-w-md mx-auto">
            {error}
          </p>
          <Button variant="secondary" size="sm" onClick={fetchStatistics}>
            Retry Request
          </Button>
        </div>
      ) : statsData.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border dark:border-slate-800 rounded-2xl p-12 text-center space-y-3">
          <Server className="w-12 h-12 text-slate-300 dark:text-slate-700 mx-auto" />
          <h3 className="text-sm font-bold text-slate-700 dark:text-slate-300">No Server Statistics Recorded</h3>
          <p className="text-xs text-slate-400">No telemetry statistics were returned by the Traccar server for the requested date window.</p>
        </div>
      ) : (
        <>
          {/* 9 Real KPI Cards Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border dark:border-slate-800 shadow-sm flex items-center justify-between">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Active Users Peak</p>
                <h3 className="text-2xl font-bold text-slate-800 dark:text-slate-100 font-mono mt-1">
                  {summary.activeUsers} <span className="text-xs font-normal text-slate-400">users</span>
                </h3>
              </div>
              <div className="p-3 bg-sky-500/10 text-sky-500 rounded-xl">
                <Users className="w-6 h-6" />
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border dark:border-slate-800 shadow-sm flex items-center justify-between">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Active Devices Peak</p>
                <h3 className="text-2xl font-bold text-emerald-500 font-mono mt-1">
                  {summary.activeDevices} <span className="text-xs font-normal text-slate-400">devices</span>
                </h3>
              </div>
              <div className="p-3 bg-emerald-500/10 text-emerald-500 rounded-xl">
                <Smartphone className="w-6 h-6" />
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border dark:border-slate-800 shadow-sm flex items-center justify-between">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">API Requests Total</p>
                <h3 className="text-2xl font-bold text-slate-800 dark:text-slate-100 font-mono mt-1">
                  {summary.requests.toLocaleString()}
                </h3>
              </div>
              <div className="p-3 bg-indigo-500/10 text-indigo-500 rounded-xl">
                <Globe className="w-6 h-6" />
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border dark:border-slate-800 shadow-sm flex items-center justify-between">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Messages Received</p>
                <h3 className="text-2xl font-bold text-sky-500 font-mono mt-1">
                  {summary.messagesReceived.toLocaleString()}
                </h3>
              </div>
              <div className="p-3 bg-sky-500/10 text-sky-500 rounded-xl">
                <MessageSquare className="w-6 h-6" />
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border dark:border-slate-800 shadow-sm flex items-center justify-between">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Messages Stored</p>
                <h3 className="text-2xl font-bold text-purple-500 font-mono mt-1">
                  {summary.messagesStored.toLocaleString()}
                </h3>
              </div>
              <div className="p-3 bg-purple-500/10 text-purple-500 rounded-xl">
                <Activity className="w-6 h-6" />
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border dark:border-slate-800 shadow-sm flex items-center justify-between">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Mail Notifications</p>
                <h3 className="text-2xl font-bold text-amber-500 font-mono mt-1">
                  {summary.mailSent.toLocaleString()}
                </h3>
              </div>
              <div className="p-3 bg-amber-500/10 text-amber-500 rounded-xl">
                <Mail className="w-6 h-6" />
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border dark:border-slate-800 shadow-sm flex items-center justify-between">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">SMS Gateway Sent</p>
                <h3 className="text-2xl font-bold text-rose-500 font-mono mt-1">
                  {summary.smsSent.toLocaleString()}
                </h3>
              </div>
              <div className="p-3 bg-rose-500/10 text-rose-500 rounded-xl">
                <SmartphoneNfc className="w-6 h-6" />
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border dark:border-slate-800 shadow-sm flex items-center justify-between">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Geocoder Lookups</p>
                <h3 className="text-2xl font-bold text-teal-500 font-mono mt-1">
                  {summary.geocoderRequests.toLocaleString()}
                </h3>
              </div>
              <div className="p-3 bg-teal-500/10 text-teal-500 rounded-xl">
                <MapPin className="w-6 h-6" />
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border dark:border-slate-800 shadow-sm flex items-center justify-between">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Geolocation Queries</p>
                <h3 className="text-2xl font-bold text-blue-500 font-mono mt-1">
                  {summary.geolocationRequests.toLocaleString()}
                </h3>
              </div>
              <div className="p-3 bg-blue-500/10 text-blue-500 rounded-xl">
                <Compass className="w-6 h-6" />
              </div>
            </div>
          </div>

          {/* Daily Server Throughput Breakdown Table */}
          <div className="bg-white dark:bg-slate-900 border dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">
            <div className="p-4 border-b dark:border-slate-800 font-bold text-xs text-slate-800 dark:text-slate-200">
              <span>Daily Server Telemetry Statistics</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                    <th className="py-3.5 px-4">Capture Time</th>
                    <th className="py-3.5 px-4">Requests</th>
                    <th className="py-3.5 px-4">Messages Received</th>
                    <th className="py-3.5 px-4">Messages Stored</th>
                    <th className="py-3.5 px-4">Mail Sent</th>
                    <th className="py-3.5 px-4">SMS Sent</th>
                    <th className="py-3.5 px-4">Geocoder</th>
                  </tr>
                </thead>
                <tbody className="divide-y dark:divide-slate-800 text-xs font-mono">
                  {statsData.map((row, idx) => (
                    <tr key={idx} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                      <td className="py-3.5 px-4 font-bold text-slate-800 dark:text-slate-200">
                        {row.captureTime ? new Date(row.captureTime).toLocaleString() : `Day ${idx + 1}`}
                      </td>
                      <td className="py-3.5 px-4 text-slate-600 dark:text-slate-300">{(row.requests || 0).toLocaleString()}</td>
                      <td className="py-3.5 px-4 text-sky-500 font-bold">{(row.messagesReceived || 0).toLocaleString()}</td>
                      <td className="py-3.5 px-4 text-purple-400">{(row.messagesStored || 0).toLocaleString()}</td>
                      <td className="py-3.5 px-4 text-amber-500">{row.mailSent || 0}</td>
                      <td className="py-3.5 px-4 text-rose-500">{row.smsSent || 0}</td>
                      <td className="py-3.5 px-4 text-teal-400">{(row.geocoderRequests || 0).toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
