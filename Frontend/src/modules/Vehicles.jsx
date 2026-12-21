import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Truck,
  Search,
  Plus,
  Edit2,
  Trash2,
  Link2,
  RefreshCw,
  Download,
  AlertCircle,
  Loader2,
  CheckCircle2,
  MapPin,
  FolderTree,
  Calendar as CalendarIcon,
  Phone,
  Tag,
  Users,
  Image as ImageIcon,
  X
} from 'lucide-react';

import Button from '../components/ui/Button';
import ConfirmDialog from '../components/ui/ConfirmDialog';

import {
  traccarGetDevices,
  traccarGetGroups,
  traccarGetPositions,
  traccarDeleteDevice
} from '../services/traccarApi';
import { exportToExcel } from '../utils/exportUtils';

import DeviceFormModal from './vehicles/DeviceFormModal';
import DeviceLinkUsersModal from './vehicles/DeviceLinkUsersModal';
import DeviceUsersCell from './vehicles/DeviceUsersCell';
import VehicleAlbumModal from './vehicles/VehicleAlbumModal';
import { deleteAllVehiclePhotosApi } from '../api/photo.api';

export default function Vehicles({ onOpenExport }) {
  const [devices, setDevices] = useState([]);
  const [groups, setGroups] = useState([]);
  const [positionsMap, setPositionsMap] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedGroupFilter, setSelectedGroupFilter] = useState('all');

  // Modals state
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingDevice, setEditingDevice] = useState(null);
  const [linkingDevice, setLinkingDevice] = useState(null);
  const [albumDevice, setAlbumDevice] = useState(null);
  const [deletingDevice, setDeletingDevice] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [actionNotice, setActionNotice] = useState(null);
  const [photoCleanupRetry, setPhotoCleanupRetry] = useState(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [devicesRes, groupsRes, positionsRes] = await Promise.all([
        traccarGetDevices(),
        traccarGetGroups().catch(() => []),
        traccarGetPositions().catch(() => [])
      ]);

      const devList = Array.isArray(devicesRes) ? devicesRes : [];
      setDevices(devList);

      const grpList = Array.isArray(groupsRes) ? groupsRes : [];
      setGroups(grpList);

      const posMap = {};
      if (Array.isArray(positionsRes)) {
        positionsRes.forEach(p => {
          if (p.deviceId) {
            posMap[p.deviceId] = p.address || (p.latitude && p.longitude ? `${p.latitude.toFixed(4)}, ${p.longitude.toFixed(4)}` : null);
          }
        });
      }
      setPositionsMap(posMap);
    } catch (err) {
      setError(err.message || 'Failed to load devices from Traccar API');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Group ID -> Name Map
  const groupsMap = useMemo(() => {
    const map = {};
    groups.forEach(g => {
      map[g.id] = g.name;
    });
    return map;
  }, [groups]);

  // Filtered devices
  const filteredDevices = useMemo(() => {
    const term = searchTerm.toLowerCase().trim();
    return devices.filter(d => {
      if (selectedGroupFilter !== 'all' && Number(d.groupId) !== Number(selectedGroupFilter)) {
        return false;
      }
      if (!term) return true;

      const name = (d.name || '').toLowerCase();
      const uniqueId = (d.uniqueId || '').toLowerCase();
      const model = (d.model || '').toLowerCase();
      const phone = (d.phone || '').toLowerCase();
      const contact = (d.contact || '').toLowerCase();
      const groupName = (groupsMap[d.groupId] || '').toLowerCase();
      const id = String(d.id || '');

      return (
        name.includes(term) ||
        uniqueId.includes(term) ||
        model.includes(term) ||
        phone.includes(term) ||
        contact.includes(term) ||
        groupName.includes(term) ||
        id.includes(term)
      );
    });
  }, [devices, searchTerm, selectedGroupFilter, groupsMap]);

  const handleDeleteDevice = async () => {
    if (!deletingDevice) return;
    const targetId = deletingDevice.id;
    const targetName = deletingDevice.name;

    setDeleting(true);
    try {
      // 1. Delete vehicle from Traccar first
      await traccarDeleteDevice(targetId);

      // 2. Clean up photos associated with this exact deviceId
      let photoNotice = '';
      try {
        const photoRes = await deleteAllVehiclePhotosApi(targetId);
        if (photoRes?.count > 0) {
          photoNotice = ` and ${photoRes.count} vehicle photo(s)`;
        }
      } catch (photoErr) {
        console.warn(`[Vehicle Deletion] Photo cleanup failed for device #${targetId}:`, photoErr.message);
        setPhotoCleanupRetry({
          deviceId: targetId,
          deviceName: targetName,
          error: photoErr.message
        });
      }

      setActionNotice({
        type: 'success',
        text: `Device "${targetName}"${photoNotice} successfully deleted.`
      });
      setDeletingDevice(null);
      await loadData();
    } catch (err) {
      // Traccar deletion failed: Leave photos untouched!
      setActionNotice({
        type: 'error',
        text: `Failed to delete device from Traccar: ${err.message}. Vehicle photos were preserved.`
      });
    } finally {
      setDeleting(false);
    }
  };

  const handleExport = () => {
    const exportData = filteredDevices.map(d => ({
      ID: d.id,
      Name: d.name,
      Identifier: d.uniqueId,
      Group: groupsMap[d.groupId] || '-',
      Phone: d.phone || '-',
      Model: d.model || '-',
      Contact: d.contact || '-',
      Expiration: d.expirationTime ? d.expirationTime.split('T')[0] : '-',
      Address: positionsMap[d.id] || d.attributes?.address || '-',
      Status: d.status || 'unknown'
    }));
    exportToExcel(exportData, 'Traccar_Devices_Report.xlsx', 'Devices', 'vehicles');
  };

  const hasActiveFilters = searchTerm !== '' || selectedGroupFilter !== 'all';

  return (
    <div className="space-y-5 text-sm p-1">
      
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-sky-50 dark:bg-sky-950/40 text-sky-500 rounded-2xl border border-sky-100 dark:border-sky-900/40 shadow-xs">
            <Truck className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                Vehicles
              </h2>
              <span className="text-xs px-2.5 py-0.5 rounded-full font-bold bg-sky-100 dark:bg-sky-950/40 text-sky-600 dark:text-sky-400 border border-sky-200/50 dark:border-sky-900/40">
                {devices.length}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Manage fleet hardware, IMEI identifiers, group allocations, and user assignments.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-stretch sm:self-auto flex-wrap">
          <Button
            variant="outline"
            size="sm"
            onClick={handleExport}
            className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 shadow-2xs"
          >
            <Download className="w-4 h-4" />
            <span>Export Excel</span>
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={loadData}
            disabled={loading}
            className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 shadow-2xs"
            title="Reload from Traccar API"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </Button>

          <Button
            size="sm"
            onClick={() => {
              setEditingDevice(null);
              setIsFormOpen(true);
            }}
            className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 shadow-2xs"
          >
            <Plus className="w-4 h-4" />
            <span>Add Device</span>
          </Button>
        </div>
      </div>

      {/* Action Notification Banner */}
      {actionNotice && (
        <div
          className={`p-3 rounded-2xl text-xs flex items-center justify-between gap-3 border transition-all ${
            actionNotice.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-700 dark:bg-emerald-950/20 dark:border-emerald-900/40 dark:text-emerald-300'
              : 'bg-rose-50 border-rose-200 text-rose-600 dark:bg-rose-950/20 dark:border-rose-900/40 dark:text-rose-300'
          }`}
        >
          <div className="flex items-center gap-2">
            {actionNotice.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span className="font-medium">{actionNotice.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionNotice(null)}
            className="font-bold hover:underline px-2 py-0.5 rounded cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Partial Photo Cleanup Failure Banner with Safe Retry */}
      {photoCleanupRetry && (
        <div className="p-3.5 rounded-2xl border border-amber-200 dark:border-amber-900/40 bg-amber-50 dark:bg-amber-950/20 text-amber-800 dark:text-amber-300 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start sm:items-center gap-2.5">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 sm:mt-0 text-amber-500" />
            <div>
              <span className="font-semibold block">Photo Cleanup Pending:</span>
              <span>
                Vehicle "{photoCleanupRetry.deviceName}" was deleted from Traccar, but cleaning up its photo records failed: {photoCleanupRetry.error}.
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2 self-end sm:self-auto">
            <Button
              variant="secondary"
              size="sm"
              onClick={async () => {
                try {
                  await deleteAllVehiclePhotosApi(photoCleanupRetry.deviceId);
                  setActionNotice({
                    type: 'success',
                    text: `Photos for deleted vehicle #${photoCleanupRetry.deviceId} successfully cleaned up.`
                  });
                  setPhotoCleanupRetry(null);
                } catch (retryErr) {
                  alert(`Retry photo cleanup failed: ${retryErr.message}`);
                }
              }}
            >
              Retry Photo Cleanup
            </Button>
            <button
              onClick={() => setPhotoCleanupRetry(null)}
              className="text-xs text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 font-semibold px-2 py-1"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Search & Filter Toolbar */}
      <div className="p-3.5 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            id="devices-search-input"
            type="text"
            placeholder="Search by vehicle name, IMEI, model, phone, or contact..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-8 py-2 bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 rounded-xl text-xs focus:outline-none focus:border-sky-500 focus:ring-1 focus:ring-sky-500 transition-colors"
          />
          {searchTerm && (
            <button
              type="button"
              onClick={() => setSearchTerm('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-full"
              title="Clear search"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-3 self-end sm:self-auto text-xs">
          <div className="flex items-center gap-2">
            <FolderTree className="w-3.5 h-3.5 text-slate-400" />
            <select
              value={selectedGroupFilter}
              onChange={(e) => setSelectedGroupFilter(e.target.value)}
              className="px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 rounded-xl text-xs focus:outline-none focus:border-sky-500 transition-colors cursor-pointer"
            >
              <option value="all">All Groups ({devices.length})</option>
              {groups.map(g => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={() => {
                setSearchTerm('');
                setSelectedGroupFilter('all');
              }}
              className="text-xs text-sky-600 dark:text-sky-400 hover:underline font-medium"
            >
              Reset
            </button>
          )}

          <span className="text-[11px] text-slate-400 font-medium pl-1 border-l border-slate-200 dark:border-slate-800">
            {filteredDevices.length} of {devices.length} shown
          </span>
        </div>
      </div>

      {/* Error state */}
      {error && (
        <div className="p-4 rounded-2xl border border-rose-200 dark:border-rose-900/40 bg-rose-50 dark:bg-rose-950/20 text-rose-600 text-xs flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <AlertCircle className="w-5 h-5 shrink-0" />
            <div>
              <p className="font-bold text-sm">Failed to load devices</p>
              <p className="text-xs opacity-90">{error}</p>
            </div>
          </div>
          <Button size="sm" variant="secondary" onClick={loadData}>
            Retry
          </Button>
        </div>
      )}

      {/* ---------------- DESKTOP & TABLET VEHICLES TABLE ---------------- */}
      <div className="hidden md:block rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs overflow-hidden">
        <div className="overflow-x-auto scrollbar-thin">
          <table className="w-full text-left text-xs border-collapse min-w-[960px]">
            <thead className="bg-slate-50/80 dark:bg-slate-850/80 border-b border-slate-200/80 dark:border-slate-800 text-slate-500 dark:text-slate-400 uppercase tracking-wider font-semibold text-[11px]">
              <tr>
                <th className="py-3.5 px-4 w-[240px]">Vehicle</th>
                <th className="py-3.5 px-4 w-[140px]">Identifier (IMEI)</th>
                <th className="py-3.5 px-4 w-[130px]">Group</th>
                <th className="py-3.5 px-4 w-[160px]">Contact</th>
                <th className="py-3.5 px-4">Location</th>
                <th className="py-3.5 px-4 w-[110px]">Expiration</th>
                <th className="py-3.5 px-4 w-[110px]">Users</th>
                <th className="py-3.5 px-4 w-[160px] text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-slate-700 dark:text-slate-300">
              {loading && devices.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-16 text-center text-slate-400">
                    <div className="flex flex-col items-center justify-center gap-2.5">
                      <Loader2 className="w-7 h-7 animate-spin text-sky-500" />
                      <span className="font-medium text-xs">Loading fleet vehicles from Traccar API...</span>
                    </div>
                  </td>
                </tr>
              ) : filteredDevices.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-16 text-center text-slate-400">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <Truck className="w-9 h-9 text-slate-300 dark:text-slate-700" />
                      <span className="font-bold text-slate-700 dark:text-slate-300 text-sm">
                        {searchTerm || selectedGroupFilter !== 'all' ? 'No matching vehicles found' : 'No vehicles registered in Traccar'}
                      </span>
                      <p className="text-xs text-slate-400 max-w-sm">
                        {searchTerm || selectedGroupFilter !== 'all'
                          ? 'Try adjusting your search criteria or clearing group filters.'
                          : 'Click "Add Device" to register your first hardware GPS tracker.'}
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredDevices.map(device => {
                  const groupName = groupsMap[device.groupId] || '-';
                  const expDate = device.expirationTime ? device.expirationTime.split('T')[0] : '-';
                  const address = positionsMap[device.id] || device.attributes?.address || '-';
                  const isDisabled = Boolean(device.disabled);

                  return (
                    <tr
                      key={device.id}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors group"
                    >
                      {/* 1. Vehicle (Name + Model + Status) */}
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-xl bg-sky-50 dark:bg-sky-950/40 text-sky-500 border border-sky-100 dark:border-sky-900/40 flex items-center justify-center shrink-0 shadow-2xs">
                            <Truck className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-semibold text-slate-900 dark:text-slate-100 truncate block text-xs">
                                {device.name}
                              </span>
                              {isDisabled ? (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-rose-50 text-rose-600 dark:bg-rose-950/40 dark:text-rose-400 border border-rose-200 dark:border-rose-900/40">
                                  <span className="w-1.5 h-1.5 rounded-full bg-rose-500"></span>
                                  Disabled
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-900/40">
                                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                                  Active
                                </span>
                              )}
                            </div>
                            {device.model && (
                              <span className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1 mt-0.5 truncate">
                                <Tag className="w-3 h-3 text-slate-400 shrink-0" />
                                <span className="truncate">{device.model}</span>
                              </span>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* 2. Identifier (IMEI) */}
                      <td className="py-3.5 px-4">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-100/80 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-mono text-xs font-semibold border border-slate-200/60 dark:border-slate-700/60">
                          {device.uniqueId}
                        </span>
                      </td>

                      {/* 3. Group */}
                      <td className="py-3.5 px-4">
                        {groupName !== '-' ? (
                          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-[11px] font-medium border border-slate-200/50 dark:border-slate-700/50 max-w-[120px]">
                            <FolderTree className="w-3 h-3 text-slate-400 shrink-0" />
                            <span className="truncate">{groupName}</span>
                          </span>
                        ) : (
                          <span className="text-slate-400 text-xs">-</span>
                        )}
                      </td>

                      {/* 4. Contact & Phone */}
                      <td className="py-3.5 px-4">
                        <div>
                          <span className="text-xs font-medium text-slate-800 dark:text-slate-200 block truncate max-w-[150px]">
                            {device.contact || '-'}
                          </span>
                          {device.phone && (
                            <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 flex items-center gap-1 mt-0.5">
                              <Phone className="w-3 h-3 text-slate-400 shrink-0" />
                              <span>{device.phone}</span>
                            </span>
                          )}
                        </div>
                      </td>

                      {/* 5. Location */}
                      <td className="py-3.5 px-4">
                        {address !== '-' ? (
                          <div className="inline-flex items-center gap-1 text-xs text-slate-600 dark:text-slate-400 max-w-[190px]" title={address}>
                            <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <span className="truncate">{address}</span>
                          </div>
                        ) : (
                          <span className="text-slate-400 text-xs">-</span>
                        )}
                      </td>

                      {/* 6. Expiration */}
                      <td className="py-3.5 px-4">
                        {expDate !== '-' ? (
                          <span className="inline-flex items-center gap-1 text-xs font-mono text-slate-600 dark:text-slate-400">
                            <CalendarIcon className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <span>{expDate}</span>
                          </span>
                        ) : (
                          <span className="text-slate-400 text-xs">-</span>
                        )}
                      </td>

                      {/* 7. Users */}
                      <td className="py-3.5 px-4">
                        <DeviceUsersCell
                          deviceId={device.id}
                          onManageLinks={() => setLinkingDevice(device)}
                        />
                      </td>

                      {/* 8. Actions (Compact, Consistent Icon Buttons) */}
                      <td className="py-3.5 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {/* Photos Album Button */}
                          <button
                            type="button"
                            id={`album-device-${device.id}`}
                            onClick={() => setAlbumDevice(device)}
                            title="Vehicle Photo Album"
                            aria-label="Vehicle Photo Album"
                            className="w-8 h-8 rounded-lg flex items-center justify-center border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-sky-600 dark:hover:text-sky-400 hover:bg-sky-50 dark:hover:bg-sky-950/40 hover:border-sky-300 dark:hover:border-sky-700 transition-all shadow-2xs focus:outline-none focus:ring-2 focus:ring-sky-500/20"
                          >
                            <ImageIcon className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                          </button>

                          {/* Link User Permissions Button */}
                          <button
                            type="button"
                            id={`link-device-${device.id}`}
                            onClick={() => setLinkingDevice(device)}
                            title="Manage User Permissions"
                            aria-label="Manage User Permissions"
                            className="w-8 h-8 rounded-lg flex items-center justify-center border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-emerald-600 dark:hover:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 hover:border-emerald-300 dark:hover:border-emerald-700 transition-all shadow-2xs focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                          >
                            <Link2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                          </button>

                          {/* Edit Device Button */}
                          <button
                            type="button"
                            id={`edit-device-${device.id}`}
                            onClick={() => {
                              setEditingDevice(device);
                              setIsFormOpen(true);
                            }}
                            title="Edit Device"
                            aria-label="Edit Device"
                            className="w-8 h-8 rounded-lg flex items-center justify-center border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-750 hover:border-slate-300 dark:hover:border-slate-600 transition-all shadow-2xs focus:outline-none focus:ring-2 focus:ring-slate-500/20"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>

                          {/* Delete Device Button */}
                          <button
                            type="button"
                            id={`delete-device-${device.id}`}
                            onClick={() => setDeletingDevice(device)}
                            title="Delete Device"
                            aria-label="Delete Device"
                            className="w-8 h-8 rounded-lg flex items-center justify-center border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:border-rose-300 dark:hover:border-rose-700 transition-all shadow-2xs focus:outline-none focus:ring-2 focus:ring-rose-500/20"
                          >
                            <Trash2 className="w-3.5 h-3.5 text-rose-500" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ---------------- MOBILE VEHICLES CARDS (< md) ---------------- */}
      <div className="md:hidden space-y-3">
        {loading && devices.length === 0 ? (
          <div className="p-8 text-center text-slate-400 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <Loader2 className="w-6 h-6 animate-spin text-sky-500 mx-auto mb-2" />
            <span className="text-xs">Loading fleet vehicles...</span>
          </div>
        ) : filteredDevices.length === 0 ? (
          <div className="p-8 text-center text-slate-400 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <Truck className="w-8 h-8 text-slate-300 dark:text-slate-700 mx-auto mb-2" />
            <span className="font-bold text-slate-700 dark:text-slate-300 text-xs block">
              {searchTerm || selectedGroupFilter !== 'all' ? 'No matching vehicles found' : 'No vehicles registered'}
            </span>
          </div>
        ) : (
          filteredDevices.map(device => {
            const groupName = groupsMap[device.groupId] || '-';
            const expDate = device.expirationTime ? device.expirationTime.split('T')[0] : '-';
            const address = positionsMap[device.id] || device.attributes?.address || '-';
            const isDisabled = Boolean(device.disabled);

            return (
              <div
                key={device.id}
                className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs space-y-3"
              >
                {/* Header: Name, Status, and Actions */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-sky-50 dark:bg-sky-950/40 text-sky-500 border border-sky-100 dark:border-sky-900/40 flex items-center justify-center shrink-0">
                      <Truck className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-bold text-slate-900 dark:text-slate-100 text-sm truncate">
                          {device.name}
                        </span>
                        {isDisabled ? (
                          <span className="inline-flex items-center px-1.5 py-0.2 rounded text-[9px] font-semibold bg-rose-50 text-rose-600 dark:bg-rose-950/40 dark:text-rose-400 border border-rose-200 dark:border-rose-900/40">
                            Disabled
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-1.5 py-0.2 rounded text-[9px] font-semibold bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-900/40">
                            Active
                          </span>
                        )}
                      </div>
                      {device.model && (
                        <span className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1 mt-0.5 truncate">
                          <Tag className="w-3 h-3 text-slate-400 shrink-0" />
                          <span className="truncate">{device.model}</span>
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Actions in mobile card header */}
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => setAlbumDevice(device)}
                      title="Vehicle Photo Album"
                      className="w-7.5 h-7.5 rounded-lg flex items-center justify-center border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sky-600 dark:text-sky-400 hover:bg-sky-50 transition-colors"
                    >
                      <ImageIcon className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setLinkingDevice(device)}
                      title="Manage User Permissions"
                      className="w-7.5 h-7.5 rounded-lg flex items-center justify-center border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 transition-colors"
                    >
                      <Link2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingDevice(device);
                        setIsFormOpen(true);
                      }}
                      title="Edit Device"
                      className="w-7.5 h-7.5 rounded-lg flex items-center justify-center border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 transition-colors"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeletingDevice(device)}
                      title="Delete Device"
                      className="w-7.5 h-7.5 rounded-lg flex items-center justify-center border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-rose-500 hover:bg-rose-50 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* IMEI Identifier */}
                <div className="flex items-center justify-between text-xs pt-1">
                  <span className="text-slate-400 text-[11px]">IMEI:</span>
                  <span className="font-mono font-semibold text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded text-[11px] border border-slate-200/50 dark:border-slate-700/50">
                    {device.uniqueId}
                  </span>
                </div>

                {/* Mobile Details Grid */}
                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                  <div>
                    <span className="text-[10px] text-slate-400 uppercase tracking-wider block font-medium">Group</span>
                    <span className="font-medium text-slate-700 dark:text-slate-300 text-[11px]">{groupName}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 uppercase tracking-wider block font-medium">Contact</span>
                    <span className="font-medium text-slate-700 dark:text-slate-300 text-[11px] truncate block">{device.contact || '-'}</span>
                    {device.phone && <span className="text-[10px] font-mono text-slate-400 block">{device.phone}</span>}
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 uppercase tracking-wider block font-medium">Expiration</span>
                    <span className="font-mono text-slate-600 dark:text-slate-400 text-[11px]">{expDate}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 uppercase tracking-wider block font-medium mb-0.5">Assigned Users</span>
                    <DeviceUsersCell deviceId={device.id} onManageLinks={() => setLinkingDevice(device)} />
                  </div>
                </div>

                {address !== '-' && (
                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-start gap-1.5 text-xs text-slate-500">
                    <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                    <span className="truncate text-[11px]">{address}</span>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* ---------------- CREATE / EDIT DEVICE MODAL ---------------- */}
      <DeviceFormModal
        isOpen={isFormOpen}
        onClose={() => {
          setIsFormOpen(false);
          setEditingDevice(null);
        }}
        device={editingDevice}
        onSaved={async (saved) => {
          setActionNotice({
            type: 'success',
            text: `Device "${saved.name}" successfully ${editingDevice ? 'updated' : 'created'} (ID #${saved.id}).`
          });
          await loadData();
        }}
      />

      {/* ---------------- VEHICLE PHOTO ALBUM MODAL ---------------- */}
      <VehicleAlbumModal
        isOpen={Boolean(albumDevice)}
        onClose={() => setAlbumDevice(null)}
        vehicle={albumDevice}
      />

      {/* ---------------- LINK USERS PERMISSIONS MODAL ---------------- */}
      <DeviceLinkUsersModal
        isOpen={Boolean(linkingDevice)}
        onClose={() => setLinkingDevice(null)}
        device={linkingDevice}
        onChanged={loadData}
      />

      {/* ---------------- DELETE CONFIRMATION DIALOG ---------------- */}
      <ConfirmDialog
        isOpen={Boolean(deletingDevice)}
        onClose={() => setDeletingDevice(null)}
        onConfirm={handleDeleteDevice}
        title="Delete Device"
        message={`Are you sure you want to permanently delete device "${deletingDevice?.name}" (IMEI: ${deletingDevice?.uniqueId}) from Traccar? All position history and device permissions will be erased.`}
      />

    </div>
  );
}
