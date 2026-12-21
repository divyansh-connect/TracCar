import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Loader2,
  AlertCircle,
  Search,
  Link2,
  Unlink,
  RefreshCw,
  CheckCircle2,
  Truck
} from 'lucide-react';
import Modal from '../../components/ui/Modal';
import Button from '../../components/ui/Button';
import {
  traccarGetDevices,
  traccarGetGeofenceDevices,
  traccarLinkGeofenceDevice,
  traccarUnlinkGeofenceDevice
} from '../../services/traccarApi';

export default function GeofenceLinkModal({
  isOpen,
  onClose,
  geofence,
  onChanged
}) {
  const geofenceId = geofence?.id;

  const [devices, setDevices] = useState([]);
  const [linkedIds, setLinkedIds] = useState(new Set());
  const [selectedIds, setSelectedIds] = useState(new Set());
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState(null);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all'); // 'all' | 'linked' | 'unlinked'
  const [busy, setBusy] = useState(false);
  const [failures, setFailures] = useState([]);
  const [notice, setNotice] = useState(null);

  const loadData = useCallback(async () => {
    if (!geofenceId) return;
    setLoading(true);
    setLoadError(null);
    try {
      const allDevs = await traccarGetDevices();
      const devList = Array.isArray(allDevs) ? allDevs : [];
      setDevices(devList);

      const linked = await traccarGetGeofenceDevices(geofenceId, devList);
      setLinkedIds(new Set((Array.isArray(linked) ? linked : []).map(Number)));
    } catch (err) {
      setLoadError(err.message || 'Failed to load devices and geofence assignments');
    } finally {
      setLoading(false);
    }
  }, [geofenceId]);

  useEffect(() => {
    if (!isOpen) return;
    setSelectedIds(new Set());
    setFailures([]);
    setNotice(null);
    setSearch('');
    setFilter('all');
    loadData();
  }, [isOpen, loadData]);

  const visibleDevices = useMemo(() => {
    const term = search.trim().toLowerCase();
    return devices
      .filter(d => {
        const isLinked = linkedIds.has(Number(d.id));
        if (filter === 'linked') return isLinked;
        if (filter === 'unlinked') return !isLinked;
        return true;
      })
      .filter(d => {
        if (!term) return true;
        const nameStr = (d.name || '').toLowerCase();
        const idStr = String(d.id || '');
        const uIdStr = (d.uniqueId || '').toLowerCase();
        const modelStr = (d.model || '').toLowerCase();
        return nameStr.includes(term) || idStr.includes(term) || uIdStr.includes(term) || modelStr.includes(term);
      })
      .sort((a, b) => {
        const aLinked = linkedIds.has(Number(a.id));
        const bLinked = linkedIds.has(Number(b.id));
        if (aLinked !== bLinked) return bLinked ? 1 : -1;
        return String(a.name || '').localeCompare(String(b.name || ''));
      });
  }, [devices, linkedIds, search, filter]);

  const selectedLinked = [...selectedIds].filter(id => linkedIds.has(id));
  const selectedUnlinked = [...selectedIds].filter(id => !linkedIds.has(id));

  const toggleSelect = (id) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const getDeviceName = (id) => {
    const found = devices.find(d => Number(d.id) === Number(id));
    return found?.name || `Device #${id}`;
  };

  const runBatch = async (ids, action) => {
    if (!ids.length) return;
    setBusy(true);
    setNotice(null);

    // Refresh current links from server to avoid duplicates
    let currentLinks = linkedIds;
    try {
      const fresh = await traccarGetGeofenceDevices(geofenceId, devices);
      currentLinks = new Set((Array.isArray(fresh) ? fresh : []).map(Number));
    } catch {
      // fallback to cached
    }

    const todo = ids.filter(id => action === 'link' ? !currentLinks.has(id) : currentLinks.has(id));
    const skipped = ids.length - todo.length;

    const results = await Promise.allSettled(
      todo.map(id => action === 'link'
        ? traccarLinkGeofenceDevice(geofenceId, id)
        : traccarUnlinkGeofenceDevice(geofenceId, id)
      )
    );

    const failed = [];
    results.forEach((r, idx) => {
      if (r.status === 'rejected') {
        failed.push({
          deviceId: todo[idx],
          name: getDeviceName(todo[idx]),
          action,
          error: r.reason?.message || 'Permission request rejected'
        });
      }
    });

    const successCount = todo.length - failed.length;

    // Refresh state from server
    await loadData();

    setFailures(prev => [...prev.filter(f => !ids.includes(f.deviceId)), ...failed]);
    setSelectedIds(new Set(failed.map(f => f.deviceId)));

    const verb = action === 'link' ? 'Linked' : 'Unlinked';
    setNotice({
      type: failed.length ? (successCount ? 'warn' : 'error') : 'success',
      text: `${verb} ${successCount} vehicle/device(s)` +
        (failed.length ? `, ${failed.length} failed` : '') +
        (skipped ? `, ${skipped} already ${action === 'link' ? 'linked' : 'unlinked'}` : '') + '.'
    });

    setBusy(false);
    if (successCount > 0) {
      onChanged?.();
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={busy ? () => {} : onClose}
      title={`Link Devices — ${geofence?.name || `Geofence #${geofenceId}`}`}
      className="max-w-2xl"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Close
          </Button>
          <Button
            variant="outline"
            disabled={busy || !selectedLinked.length}
            onClick={() => runBatch(selectedLinked, 'unlink')}
            className="flex items-center gap-1.5"
          >
            <Unlink className="w-4 h-4" /> Unlink ({selectedLinked.length})
          </Button>
          <Button
            variant="primary"
            disabled={busy || !selectedUnlinked.length}
            onClick={() => runBatch(selectedUnlinked, 'link')}
            className="flex items-center gap-1.5"
          >
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Link2 className="w-4 h-4" />}
            Link ({selectedUnlinked.length})
          </Button>
        </>
      }
    >
      <div className="space-y-3.5">
        <div className="flex flex-wrap items-center justify-between text-xs text-slate-500 gap-2 pb-1 border-b dark:border-slate-800">
          <div>
            Geofence ID: <b className="font-mono text-slate-700 dark:text-slate-300">#{geofenceId}</b>
          </div>
          <div>
            <b>{linkedIds.size}</b> linked of {devices.length} visible devices
          </div>
        </div>

        {notice && (
          <div className={`p-3 rounded-xl text-xs flex items-center gap-2 border ${
            notice.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-700 dark:bg-emerald-950/20 dark:border-emerald-900/40'
              : notice.type === 'warn'
              ? 'bg-amber-50 border-amber-200 text-amber-700 dark:bg-amber-950/20 dark:border-amber-900/40'
              : 'bg-rose-50 border-rose-200 text-rose-600 dark:bg-rose-950/20 dark:border-rose-900/40'
          }`}>
            {notice.type === 'success' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
            <span>{notice.text}</span>
          </div>
        )}

        {failures.length > 0 && (
          <div className="p-3 rounded-xl border border-rose-200 dark:border-rose-900/40 bg-rose-50 dark:bg-rose-950/20 text-xs space-y-1.5">
            <span className="font-semibold text-rose-600 block">Failed operations:</span>
            {failures.map(f => (
              <div key={`${f.action}-${f.deviceId}`} className="text-rose-600 break-all">
                <b>{f.name}</b> ({f.action}): {f.error}
              </div>
            ))}
          </div>
        )}

        <div className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              id="link-geofence-devices-search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by vehicle name, IMEI, model..."
              className="w-full pl-9 pr-3 py-2 bg-slate-50 dark:bg-slate-800 border dark:border-slate-700 rounded-xl text-sm focus:outline-none focus:border-sky-500"
            />
          </div>

          <div className="flex gap-1 bg-slate-100 dark:bg-slate-800/60 p-1 rounded-xl text-xs self-start">
            {['all', 'linked', 'unlinked'].map(f => (
              <button
                key={f}
                type="button"
                onClick={() => setFilter(f)}
                className={`px-3 py-1 rounded-lg capitalize transition-all ${
                  filter === f
                    ? 'bg-white dark:bg-slate-900 text-sky-500 font-semibold shadow-sm'
                    : 'text-slate-500'
                }`}
              >
                {f}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={loadData}
            disabled={loading || busy}
            title="Reload from server"
            className="p-2 rounded-xl border dark:border-slate-700 text-slate-500 hover:text-sky-500"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {loading && devices.length === 0 ? (
          <div className="flex items-center justify-center py-10 gap-2 text-slate-500 text-xs">
            <Loader2 className="w-5 h-5 animate-spin text-sky-500" />
            <span>Loading devices and assigned geofence permissions...</span>
          </div>
        ) : loadError ? (
          <div className="p-4 rounded-xl border border-rose-200 dark:border-rose-900/40 bg-rose-50 dark:bg-rose-950/20 text-rose-600 text-xs flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span className="break-all flex-1">{loadError}</span>
            <Button size="sm" variant="secondary" onClick={loadData}>Retry</Button>
          </div>
        ) : devices.length === 0 ? (
          <p className="text-center text-xs text-slate-400 py-8">No devices are available to assign.</p>
        ) : visibleDevices.length === 0 ? (
          <p className="text-center text-xs text-slate-400 py-8">No devices match the search/filter criteria.</p>
        ) : (
          <div className="border dark:border-slate-800 rounded-xl divide-y dark:divide-slate-800 max-h-[45vh] overflow-y-auto">
            {visibleDevices.map(d => {
              const isLinked = linkedIds.has(Number(d.id));
              const isChecked = selectedIds.has(Number(d.id));
              return (
                <label
                  key={d.id}
                  className={`flex items-center gap-3 px-3 py-2.5 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors ${
                    busy ? 'pointer-events-none opacity-60' : ''
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={isChecked}
                    onChange={() => toggleSelect(Number(d.id))}
                    className="w-4 h-4 accent-sky-500 rounded"
                  />
                  <div className="p-2 bg-slate-100 dark:bg-slate-800 rounded-lg text-slate-500">
                    <Truck className="w-4 h-4" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="font-semibold text-slate-800 dark:text-slate-100 text-xs truncate">
                      {d.name}
                    </div>
                    <div className="text-[11px] text-slate-500 font-mono truncate">
                      ID {d.id} &bull; {d.uniqueId || 'No identifier'}{d.model ? ` &bull; ${d.model}` : ''}
                    </div>
                  </div>
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                      isLinked
                        ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400'
                        : 'bg-slate-100 text-slate-500 dark:bg-slate-800'
                    }`}
                  >
                    {isLinked ? 'LINKED' : 'NOT LINKED'}
                  </span>
                </label>
              );
            })}
          </div>
        )}
      </div>
    </Modal>
  );
}
