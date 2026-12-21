import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Plus,
  Search,
  Edit2,
  Trash2,
  Download,
  RefreshCw,
  X,
  AlertCircle,
  Loader2,
  CheckCircle2,
  Users as UsersIcon,
  Tag
} from 'lucide-react';

import Button from '../components/ui/Button';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import { getDriversApi, deleteDriverApi } from '../api/drivers.api';
import { exportToExcel } from '../utils/exportUtils';
import DriverFormModal from './drivers/DriverFormModal';

const getInitials = (name) => {
  if (!name) return 'D';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
};

export default function Drivers({
  onAddDriver,
  onEditDriver,
  onDeleteDriver
}) {
  const [drivers, setDrivers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');

  // Modals & Dialogs States
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingDriver, setEditingDriver] = useState(null);

  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [deletingDriver, setDeletingDriver] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const [successMsg, setSuccessMsg] = useState(null);

  const loadDrivers = useCallback(async () => {
    setLoading(true);
    setFetchError(null);
    try {
      const res = await getDriversApi();
      setDrivers(Array.isArray(res?.data) ? res.data : []);
    } catch (err) {
      console.warn('[Drivers] Error loading drivers:', err.message);
      setFetchError(err.message || 'Failed to load drivers from Traccar');
      setDrivers([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDrivers();
  }, [loadDrivers]);

  const filteredDrivers = useMemo(() => {
    const term = searchTerm.toLowerCase().trim();
    if (!term) return drivers;

    return drivers.filter((driver) => {
      const nameMatch = (driver.name || '').toLowerCase().includes(term);
      const uniqueIdMatch = (driver.uniqueId || '').toLowerCase().includes(term);
      const idMatch = String(driver.id || '').includes(term);
      const attrMatch = Object.entries(driver.attributes || {}).some(
        ([k, v]) => k.toLowerCase().includes(term) || String(v).toLowerCase().includes(term)
      );
      return nameMatch || uniqueIdMatch || idMatch || attrMatch;
    });
  }, [drivers, searchTerm]);

  const handleOpenAdd = () => {
    setEditingDriver(null);
    setIsFormOpen(true);
  };

  const handleOpenEdit = (driver, e) => {
    if (e) e.stopPropagation();
    setEditingDriver(driver);
    setIsFormOpen(true);
  };

  const handleOpenDelete = (driver, e) => {
    if (e) e.stopPropagation();
    setDeletingDriver(driver);
    setIsDeleteOpen(true);
  };

  const handleDriverSaved = async (savedDriver) => {
    const wasEdit = Boolean(editingDriver?.id);
    setIsFormOpen(false);
    setEditingDriver(null);
    setSuccessMsg(`Driver "${savedDriver.name}" ${wasEdit ? 'updated' : 'created'} successfully.`);
    await loadDrivers();
    if (wasEdit) {
      onEditDriver?.(savedDriver);
    } else {
      onAddDriver?.(savedDriver);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingDriver) return;
    setDeleting(true);
    try {
      if (onDeleteDriver) {
        await onDeleteDriver(deletingDriver.id);
      } else {
        await deleteDriverApi(deletingDriver.id);
      }
      setSuccessMsg(`Driver "${deletingDriver.name || deletingDriver.uniqueId}" deleted successfully.`);
      setIsDeleteOpen(false);
      setDeletingDriver(null);
      await loadDrivers();
    } catch (err) {
      console.error('[Drivers] Delete failed:', err.message);
      setFetchError(`Failed to delete driver: ${err.message}`);
      setIsDeleteOpen(false);
    } finally {
      setDeleting(false);
    }
  };

  const handleExport = () => {
    const exportData = filteredDrivers.map(d => ({
      'Driver Name': d.name || 'N/A',
      'Identifier (Unique ID)': d.uniqueId || 'N/A',
      ...Object.fromEntries(
        Object.entries(d.attributes || {}).map(([k, v]) => [`Attr: ${k}`, String(v)])
      )
    }));
    exportToExcel(exportData, 'Drivers_Report.xlsx', 'Drivers');
  };

  return (
    <div className="space-y-6 text-sm">
      {/* Title & Action Controls */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">Drivers Registry</h2>
          <p className="text-slate-500 dark:text-slate-400 text-sm">
            Manage operator directory, unique identifiers, and Traccar driver attributes.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={loadDrivers}
            disabled={loading}
            title="Refresh drivers"
            className="flex items-center gap-1.5"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={handleExport}
            disabled={filteredDrivers.length === 0}
            className="flex items-center gap-1.5"
          >
            <Download className="w-4 h-4" />
            Export Excel
          </Button>
          <Button size="sm" onClick={handleOpenAdd} className="flex items-center gap-2">
            <Plus className="w-4 h-4" />
            Add Driver
          </Button>
        </div>
      </div>

      {/* Search Filter Bar */}
      <div className="p-4 rounded-2xl border dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm flex flex-col sm:flex-row justify-between items-center gap-4">
        <div className="relative w-full sm:w-96">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            type="text"
            placeholder="Search drivers by name or identifier..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-9 py-2 bg-slate-50 dark:bg-slate-800/50 border dark:border-slate-800 rounded-xl text-sm focus:outline-none focus:border-sky-500 transition-colors"
          />
          {searchTerm && (
            <button
              onClick={() => setSearchTerm('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
        <div className="text-xs text-slate-500 dark:text-slate-400 font-medium">
          Showing <span className="font-semibold text-slate-700 dark:text-slate-300">{filteredDrivers.length}</span> of {drivers.length} drivers
        </div>
      </div>

      {/* Success Notification */}
      {successMsg && (
        <div className="p-3.5 rounded-2xl border border-emerald-200 dark:border-emerald-900/40 bg-emerald-50 dark:bg-emerald-950/20 text-emerald-700 dark:text-emerald-400 flex items-center justify-between gap-3 text-xs">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            {successMsg}
          </span>
          <button onClick={() => setSuccessMsg(null)} className="font-semibold text-emerald-800 dark:text-emerald-300 hover:underline">
            Dismiss
          </button>
        </div>
      )}

      {/* Error Message */}
      {fetchError && (
        <div className="p-4 rounded-2xl border border-rose-200 dark:border-rose-900/40 bg-rose-50 dark:bg-rose-950/20 text-rose-600 dark:text-rose-400 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <AlertCircle className="w-5 h-5 shrink-0" />
            <div>
              <p className="font-semibold text-sm">Failed to load drivers</p>
              <p className="text-xs opacity-90">{fetchError}</p>
            </div>
          </div>
          <Button size="sm" variant="secondary" onClick={loadDrivers}>
            Retry
          </Button>
        </div>
      )}

      {/* Main Content: Responsive Drivers Table */}
      {loading ? (
        <div className="flex items-center justify-center py-16 bg-white dark:bg-slate-900 rounded-2xl border dark:border-slate-800 shadow-sm">
          <div className="flex flex-col items-center gap-3 text-slate-500">
            <Loader2 className="w-8 h-8 text-sky-500 animate-spin" />
            <p className="text-sm font-medium text-slate-600 dark:text-slate-400">Loading drivers from Traccar...</p>
          </div>
        </div>
      ) : filteredDrivers.length === 0 ? (
        <div className="p-12 text-center bg-white dark:bg-slate-900 rounded-2xl border dark:border-slate-800 space-y-3 shadow-sm">
          <div className="p-3 w-12 h-12 mx-auto bg-slate-100 dark:bg-slate-800 rounded-full text-slate-400 flex items-center justify-center">
            <UsersIcon className="w-6 h-6" />
          </div>
          <h3 className="font-bold text-slate-800 dark:text-slate-200">No drivers found</h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            {searchTerm ? `No drivers match the search filter "${searchTerm}".` : 'No driver records returned from Traccar. Click Add Driver to register your first operator.'}
          </p>
        </div>
      ) : (
        <div className="rounded-2xl border dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-slate-50 dark:bg-slate-850 border-b dark:border-slate-800 text-slate-500 uppercase tracking-wider font-semibold">
                <tr>
                  <th className="py-3.5 px-4">Name</th>
                  <th className="py-3.5 px-4">Identifier</th>
                  <th className="py-3.5 px-4">Attributes</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y dark:divide-slate-800 text-slate-700 dark:text-slate-300">
                {filteredDrivers.map((driver) => {
                  const displayName = driver.name || '-';
                  const displayUniqueId = driver.uniqueId || '-';
                  const attrEntries = Object.entries(driver.attributes || {});

                  return (
                    <tr
                      key={driver.id}
                      className="hover:bg-slate-50/75 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      {/* Name */}
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-lg bg-sky-50 dark:bg-sky-950/40 text-sky-600 dark:text-sky-400 flex items-center justify-center font-bold text-xs shrink-0 border border-sky-100 dark:border-sky-900/40">
                            {getInitials(displayName)}
                          </div>
                          <div>
                            <span className="font-semibold text-slate-900 dark:text-slate-100 block">
                              {displayName}
                            </span>
                            {driver.id && (
                              <span className="text-[10px] text-slate-400 font-mono">
                                #{driver.id}
                              </span>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* Identifier */}
                      <td className="py-3 px-4">
                        <span className="font-mono text-xs px-2 py-1 bg-slate-100 dark:bg-slate-800 rounded-md text-slate-700 dark:text-slate-300 border dark:border-slate-700 inline-block">
                          {displayUniqueId}
                        </span>
                      </td>

                      {/* Attributes */}
                      <td className="py-3 px-4">
                        {attrEntries.length === 0 ? (
                          <span className="text-slate-400 italic">-</span>
                        ) : (
                          <div className="flex flex-wrap items-center gap-1.5 max-w-md">
                            {attrEntries.slice(0, 3).map(([k, v]) => (
                              <span
                                key={k}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border dark:border-slate-700"
                              >
                                <Tag className="w-3 h-3 text-slate-400" />
                                <span className="font-semibold text-slate-500 dark:text-slate-400">{k}:</span>
                                <span className="font-mono">{String(v)}</span>
                              </span>
                            ))}
                            {attrEntries.length > 3 && (
                              <span className="text-[10px] text-slate-400 font-medium">
                                +{attrEntries.length - 3} more
                              </span>
                            )}
                          </div>
                        )}
                      </td>

                      {/* Actions */}
                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            id={`edit-driver-${driver.id}`}
                            onClick={(e) => handleOpenEdit(driver, e)}
                            title="Edit Driver"
                            aria-label="Edit Driver"
                            className="p-1.5 text-slate-500 hover:text-sky-600 hover:bg-sky-50 dark:hover:bg-sky-950/40 rounded-lg transition-colors"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            id={`delete-driver-${driver.id}`}
                            onClick={(e) => handleOpenDelete(driver, e)}
                            title="Delete Driver"
                            aria-label="Delete Driver"
                            className="p-1.5 text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg transition-colors"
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
        </div>
      )}

      {/* Add / Edit Driver Modal */}
      <DriverFormModal
        isOpen={isFormOpen}
        onClose={() => {
          setIsFormOpen(false);
          setEditingDriver(null);
        }}
        driver={editingDriver}
        onSaved={handleDriverSaved}
      />

      {/* Delete Driver Confirmation */}
      <ConfirmDialog
        isOpen={isDeleteOpen}
        onClose={() => {
          setIsDeleteOpen(false);
          setDeletingDriver(null);
        }}
        onConfirm={handleConfirmDelete}
        loading={deleting}
        title="Delete Driver"
        message={`Are you sure you want to permanently delete driver "${deletingDriver?.name || deletingDriver?.uniqueId || ''}"? This action cannot be undone.`}
        confirmText="Yes, Delete Driver"
        variant="danger"
      />
    </div>
  );
}
