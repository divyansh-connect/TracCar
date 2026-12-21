import React, { useState, useEffect } from 'react';
import {
  KeyRound,
  Link,
  Unlink,
  Search,
  Code,
  Loader2,
  AlertTriangle,
  CheckCircle2,
  RefreshCw
} from 'lucide-react';
import Button from '../components/ui/Button';
import Badge from '../components/ui/Badge';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import {
  traccarAssignPermission,
  traccarUnassignPermission,
  traccarGetDevices,
  traccarGetGroups,
  traccarGetDrivers,
  traccarGetGeofences,
  traccarGetComputedAttributes,
  traccarGetMaintenanceRules
} from '../api';

const RELATIONSHIP_TYPES = [
  { id: 'device_driver', label: '{deviceId, driverId}', sourceType: 'deviceId', sourceCategory: 'devices', targetType: 'driverId', targetCategory: 'drivers' },
  { id: 'device_geofence', label: '{deviceId, geofenceId}', sourceType: 'deviceId', sourceCategory: 'devices', targetType: 'geofenceId', targetCategory: 'geofences' },
  { id: 'group_geofence', label: '{groupId, geofenceId}', sourceType: 'groupId', sourceCategory: 'groups', targetType: 'geofenceId', targetCategory: 'geofences' },
  { id: 'device_attribute', label: '{deviceId, attributeId}', sourceType: 'deviceId', sourceCategory: 'devices', targetType: 'attributeId', targetCategory: 'computedAttributes' },
  { id: 'device_maintenance', label: '{deviceId, maintenanceId}', sourceType: 'deviceId', sourceCategory: 'devices', targetType: 'maintenanceId', targetCategory: 'maintenanceRules' }
];

export default function AdvancedPermissions() {
  const [entities, setEntities] = useState({
    devices: [],
    groups: [],
    drivers: [],
    geofences: [],
    computedAttributes: [],
    maintenanceRules: []
  });

  const [permissionsList, setPermissionsList] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [relFilter, setRelFilter] = useState('all');

  const [selectedRelType, setSelectedRelType] = useState('device_driver');
  const [sourceEntityId, setSourceEntityId] = useState('');
  const [targetEntityId, setTargetEntityId] = useState('');

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [actionSuccess, setActionSuccess] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Modal State for Unlink
  const [isUnlinkModalOpen, setIsUnlinkModalOpen] = useState(false);
  const [selectedPermission, setSelectedPermission] = useState(null);

  const fetchAllEntities = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [devs, grps, drvs, geos, attrs, maints] = await Promise.all([
        traccarGetDevices().catch(() => []),
        traccarGetGroups().catch(() => []),
        traccarGetDrivers().catch(() => []),
        traccarGetGeofences().catch(() => []),
        traccarGetComputedAttributes().catch(() => []),
        traccarGetMaintenanceRules().catch(() => [])
      ]);

      const loadedEntities = {
        devices: Array.isArray(devs) ? devs.map(d => ({ id: d.id, name: d.name || d.uniqueId || `Device #${d.id}` })) : [],
        groups: Array.isArray(grps) ? grps.map(g => ({ id: g.id, name: g.name || `Group #${g.id}` })) : [],
        drivers: Array.isArray(drvs) ? drvs.map(dr => ({ id: dr.id, name: dr.name || `Driver #${dr.id}` })) : [],
        geofences: Array.isArray(geos) ? geos.map(g => ({ id: g.id, name: g.name || `Geofence #${g.id}` })) : [],
        computedAttributes: Array.isArray(attrs) ? attrs.map(a => ({ id: a.id, name: a.description || a.attribute || `Attribute #${a.id}` })) : [],
        maintenanceRules: Array.isArray(maints) ? maints.map(m => ({ id: m.id, name: m.name || `Rule #${m.id}` })) : []
      };

      setEntities(loadedEntities);

      // Auto set initial selector values
      const meta = RELATIONSHIP_TYPES.find(r => r.id === selectedRelType) || RELATIONSHIP_TYPES[0];
      const sOpts = loadedEntities[meta.sourceCategory] || [];
      const tOpts = loadedEntities[meta.targetCategory] || [];
      if (sOpts.length > 0) setSourceEntityId(sOpts[0].id.toString());
      if (tOpts.length > 0) setTargetEntityId(tOpts[0].id.toString());
    } catch (err) {
      console.error('[AdvancedPermissions Load Error]:', err.message);
      setError(err.message || 'Failed to load entities from Traccar API.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchAllEntities();
  }, []);

  const currentRelMeta = RELATIONSHIP_TYPES.find(r => r.id === selectedRelType) || RELATIONSHIP_TYPES[0];
  const sourceOptions = entities[currentRelMeta.sourceCategory] || [];
  const targetOptions = entities[currentRelMeta.targetCategory] || [];

  const handleRelTypeChange = (newRelId) => {
    setSelectedRelType(newRelId);
    const meta = RELATIONSHIP_TYPES.find(r => r.id === newRelId);
    const sOpts = entities[meta.sourceCategory] || [];
    const tOpts = entities[meta.targetCategory] || [];
    if (sOpts.length > 0) setSourceEntityId(sOpts[0].id.toString());
    else setSourceEntityId('');
    if (tOpts.length > 0) setTargetEntityId(tOpts[0].id.toString());
    else setTargetEntityId('');
  };

  const handleLink = async () => {
    if (!sourceEntityId || !targetEntityId) {
      setError('Please select valid source and target entities.');
      return;
    }

    setIsSubmitting(true);
    setError(null);
    try {
      const payload = {};
      payload[currentRelMeta.sourceType] = Number(sourceEntityId);
      payload[currentRelMeta.targetType] = Number(targetEntityId);

      await traccarAssignPermission(payload);

      const sObj = sourceOptions.find(o => o.id.toString() === sourceEntityId.toString());
      const tObj = targetOptions.find(o => o.id.toString() === targetEntityId.toString());

      const newPermRecord = {
        id: `link_${Date.now()}`,
        relType: selectedRelType,
        sourceType: currentRelMeta.sourceType,
        sourceId: Number(sourceEntityId),
        sourceName: sObj ? sObj.name : `ID #${sourceEntityId}`,
        targetType: currentRelMeta.targetType,
        targetId: Number(targetEntityId),
        targetName: tObj ? tObj.name : `ID #${targetEntityId}`,
        payload
      };

      setPermissionsList([newPermRecord, ...permissionsList]);
      setActionSuccess(`Permission relationship linked successfully.`);
    } catch (err) {
      setError(`Permission linking failed: ${err.message}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleOpenUnlink = (perm) => {
    setSelectedPermission(perm);
    setIsUnlinkModalOpen(true);
  };

  const handleConfirmUnlink = async () => {
    if (!selectedPermission) return;
    setIsSubmitting(true);
    setError(null);
    try {
      const payload = selectedPermission.payload || {
        [selectedPermission.sourceType]: Number(selectedPermission.sourceId),
        [selectedPermission.targetType]: Number(selectedPermission.targetId)
      };

      await traccarUnassignPermission(payload);
      setActionSuccess(`Permission relationship unlinked successfully.`);
      setPermissionsList(permissionsList.filter(p => p.id !== selectedPermission.id));
      setIsUnlinkModalOpen(false);
    } catch (err) {
      setError(`Permission unlinking failed: ${err.message}`);
      setIsUnlinkModalOpen(false);
    } finally {
      setIsSubmitting(false);
    }
  };

  const filteredPermissions = permissionsList.filter(p => {
    const matchesRel = relFilter === 'all' || p.relType === relFilter;
    const matchesSearch =
      (p.sourceName || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (p.targetName || '').toLowerCase().includes(searchTerm.toLowerCase());
    return matchesRel && matchesSearch;
  });

  return (
    <div className="space-y-6">
      {actionSuccess && (
        <div className="bg-emerald-500/10 border border-emerald-500/30 text-emerald-500 p-4 rounded-2xl flex items-center justify-between text-xs font-bold animate-fade-in">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4" />
            {actionSuccess}
          </span>
          <button onClick={() => setActionSuccess(null)} className="text-emerald-500 hover:text-emerald-300">&times;</button>
        </div>
      )}

      {error && (
        <div className="bg-rose-500/10 border border-rose-500/20 text-rose-500 p-4 rounded-2xl flex items-center justify-between text-xs font-semibold">
          <span className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            {error}
          </span>
          <Button variant="secondary" size="sm" onClick={fetchAllEntities}>Retry</Button>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <div className="p-2 bg-sky-500/10 text-sky-500 rounded-xl">
            <KeyRound className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">Advanced Permissions & Entity Links</h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">Manage relational pair bindings between devices, drivers, geofences, and rules in Traccar</p>
          </div>
        </div>

        <Button variant="secondary" size="sm" onClick={fetchAllEntities} disabled={isLoading} className="flex items-center gap-1.5">
          <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          Refresh Entities
        </Button>
      </div>

      {/* Permission Linker Builder Form Card */}
      <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border dark:border-slate-800 shadow-sm space-y-4">
        <div className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-100 uppercase tracking-wider">
          <Link className="w-4 h-4 text-sky-500" />
          <span>Create Entity Permission Link</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          {/* 1. Relationship Type Selector */}
          <div className="space-y-1.5">
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">1. Select Relationship Pair</label>
            <select
              value={selectedRelType}
              onChange={(e) => handleRelTypeChange(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border dark:border-slate-700/60 rounded-xl font-mono text-xs font-bold text-sky-500"
            >
              {RELATIONSHIP_TYPES.map(r => (
                <option key={r.id} value={r.id}>{r.label}</option>
              ))}
            </select>
          </div>

          {/* 2. Source Entity Selector */}
          <div className="space-y-1.5">
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">
              2. Source Entity ({currentRelMeta.sourceType})
            </label>
            <select
              value={sourceEntityId}
              onChange={(e) => setSourceEntityId(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border dark:border-slate-700/60 rounded-xl text-xs text-slate-900 dark:text-slate-100"
            >
              {sourceOptions.length === 0 ? (
                <option value="">No entities available</option>
              ) : (
                sourceOptions.map(o => (
                  <option key={o.id} value={o.id}>{o.name} (#{o.id})</option>
                ))
              )}
            </select>
          </div>

          {/* 3. Target Entity Selector */}
          <div className="space-y-1.5">
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">
              3. Target Entity ({currentRelMeta.targetType})
            </label>
            <select
              value={targetEntityId}
              onChange={(e) => setTargetEntityId(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border dark:border-slate-700/60 rounded-xl text-xs text-slate-900 dark:text-slate-100"
            >
              {targetOptions.length === 0 ? (
                <option value="">No entities available</option>
              ) : (
                targetOptions.map(o => (
                  <option key={o.id} value={o.id}>{o.name} (#{o.id})</option>
                ))
              )}
            </select>
          </div>
        </div>

        <div className="flex justify-end pt-3 border-t dark:border-slate-800">

          <Button variant="primary" size="sm" onClick={handleLink} loading={isSubmitting} className="flex items-center gap-2 w-full sm:w-auto">
            <Link className="w-4 h-4" />
            Link Permission Pair
          </Button>
        </div>
      </div>

      {/* Existing Permissions List Table */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 bg-white dark:bg-slate-900 p-4 rounded-2xl border dark:border-slate-800 shadow-sm">
          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 absolute left-3.5 top-3 text-slate-400" />
            <input
              type="text"
              placeholder="Search source or target entity..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-4 py-2 bg-slate-50 dark:bg-slate-800 border dark:border-slate-700/60 rounded-xl text-xs focus:outline-none text-slate-800 dark:text-slate-200"
            />
          </div>

          <select
            value={relFilter}
            onChange={(e) => setRelFilter(e.target.value)}
            className="px-3 py-2 bg-slate-50 dark:bg-slate-800 border dark:border-slate-700/60 rounded-xl text-xs text-slate-800 dark:text-slate-200"
          >
            <option value="all">All Relationship Pairs</option>
            {RELATIONSHIP_TYPES.map(r => (
              <option key={r.id} value={r.id}>{r.label}</option>
            ))}
          </select>
        </div>

        {isLoading ? (
          <div className="bg-white dark:bg-slate-900 border dark:border-slate-800 rounded-2xl p-12 text-center space-y-3">
            <Loader2 className="w-8 h-8 animate-spin mx-auto text-sky-500" />
            <p className="text-xs font-semibold text-slate-400">Loading entities from Traccar API...</p>
          </div>
        ) : filteredPermissions.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 border dark:border-slate-800 rounded-2xl p-12 text-center space-y-3">
            <KeyRound className="w-12 h-12 text-slate-300 dark:text-slate-700 mx-auto" />
            <h3 className="text-sm font-bold text-slate-700 dark:text-slate-300">No Relationship Pairs Linked in Session</h3>
            <p className="text-xs text-slate-400">Use the entity linker above to POST relationship permissions to Traccar.</p>
          </div>
        ) : (
          <div className="bg-white dark:bg-slate-900 border dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                    <th className="py-3.5 px-4">Relationship Pair</th>
                    <th className="py-3.5 px-4">Source Entity</th>
                    <th className="py-3.5 px-4">Target Entity</th>
                    <th className="py-3.5 px-4">Payload Sent</th>
                    <th className="py-3.5 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y dark:divide-slate-800 text-xs">
                  {filteredPermissions.map(perm => (
                    <tr key={perm.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30 transition-colors">
                      <td className="py-3.5 px-4">
                        <Badge variant="info">
                          {perm.relType}
                        </Badge>
                      </td>
                      <td className="py-3.5 px-4 font-semibold text-slate-800 dark:text-slate-100">
                        {perm.sourceName} <span className="text-[10px] text-slate-400 font-mono">({perm.sourceType}: #{perm.sourceId})</span>
                      </td>
                      <td className="py-3.5 px-4 font-semibold text-slate-800 dark:text-slate-100">
                        {perm.targetName} <span className="text-[10px] text-slate-400 font-mono">({perm.targetType}: #{perm.targetId})</span>
                      </td>
                      <td className="py-3.5 px-4">
                        <code className="text-[11px] font-mono bg-slate-950 text-sky-300 px-2 py-0.5 rounded border border-slate-800">
                          {JSON.stringify(perm.payload)}
                        </code>
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <Button
                          variant="danger"
                          size="sm"
                          onClick={() => handleOpenUnlink(perm)}
                          className="flex items-center gap-1 ml-auto"
                        >
                          <Unlink className="w-3.5 h-3.5" />
                          Unlink
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      <ConfirmDialog
        isOpen={isUnlinkModalOpen}
        onClose={() => setIsUnlinkModalOpen(false)}
        onConfirm={handleConfirmUnlink}
        title="Unlink Permission Pair?"
        message={`Are you sure you want to remove the permission link between "${selectedPermission?.sourceName}" and "${selectedPermission?.targetName}"?`}
        confirmText="Yes, Unlink Pair"
        loading={isSubmitting}
      />
    </div>
  );
}
