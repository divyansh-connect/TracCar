import React, { useState, useEffect } from 'react';
import {
  Plus,
  Trash2,
  RefreshCw,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  ChevronDown,
  Droplets
} from 'lucide-react';

import Button from '../components/ui/Button';
import Input from '../components/ui/Input';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import {
  getFuelTanksApi,
  createFuelTankApi,
  recordTankDeliveryApi,
  correctTankLevelApi,
  deleteFuelTankApi,
  deleteFuelTankEntryApi
} from '../api/fuelTanks.api';

export default function BulkFuelTanks({ user }) {
  const [tanks, setTanks] = useState([]);
  const [entries, setEntries] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [actionSuccess, setActionSuccess] = useState(null);

  // Collapsible sections
  const [showAddTank, setShowAddTank] = useState(false);
  const [showDelivery, setShowDelivery] = useState(true);

  // Add tank form
  const [tankForm, setTankForm] = useState({
    name: '',
    fuelType: 'Diesel',
    capacityL: '5000',
    currentLevelL: '0'
  });

  // Delivery & correction form
  const todayStr = new Date().toISOString().split('T')[0];
  const [selectedTankId, setSelectedTankId] = useState('');
  const [deliveryDate, setDeliveryDate] = useState(todayStr);
  const [litersDelivered, setLitersDelivered] = useState('');
  const [deliveryCost, setDeliveryCost] = useState('');
  const [deliveryNote, setDeliveryNote] = useState('');
  const [measuredLevel, setMeasuredLevel] = useState('');

  // Delete confirmations
  const [deleteTankTarget, setDeleteTankTarget] = useState(null);
  const [deleteEntryTarget, setDeleteEntryTarget] = useState(null);

  const isAdmin = Boolean(user?.administrator);
  const userIdFilter = isAdmin ? null : (user?.id || 1);

  const fetchTanks = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await getFuelTanksApi(userIdFilter);
      const t = Array.isArray(res?.data?.tanks) ? res.data.tanks : [];
      const e = Array.isArray(res?.data?.entries) ? res.data.entries : [];
      setTanks(t);
      setEntries(e);
      if (t.length > 0 && !t.some(item => String(item.id) === String(selectedTankId))) {
        setSelectedTankId(String(t[0].id));
      }
    } catch (err) {
      setError(err.message || 'Failed to load bulk fuel tanks');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchTanks();
  }, [user?.id]);

  const handleAddTank = async (e) => {
    e.preventDefault();
    if (!tankForm.name.trim()) {
      setError('Tank name is required.');
      return;
    }
    setIsSubmitting(true);
    setError(null);
    try {
      const res = await createFuelTankApi({
        userId: user?.id || 1,
        name: tankForm.name.trim(),
        fuelType: tankForm.fuelType,
        capacityL: tankForm.capacityL,
        currentLevelL: tankForm.currentLevelL
      });
      if (res?.data) {
        setTanks(prev => [...prev, res.data]);
        if (!selectedTankId) setSelectedTankId(String(res.data.id));
      }
      setTankForm({ name: '', fuelType: 'Diesel', capacityL: '5000', currentLevelL: '0' });
      setShowAddTank(false);
      setActionSuccess('Fuel tank added.');
    } catch (err) {
      setError(err.message || 'Failed to create fuel tank');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleAddDelivery = async (e) => {
    e.preventDefault();
    if (!selectedTankId) {
      setError('Please select or add a tank first.');
      return;
    }
    if (!litersDelivered || Number(litersDelivered) <= 0) {
      setError('Liters delivered must be greater than 0.');
      return;
    }
    setIsSubmitting(true);
    setError(null);
    try {
      const res = await recordTankDeliveryApi(selectedTankId, {
        date: deliveryDate,
        liters: litersDelivered,
        cost: deliveryCost,
        note: deliveryNote
      });
      if (res?.data?.tank) {
        setTanks(prev => prev.map(t => (t.id === res.data.tank.id ? res.data.tank : t)));
      }
      if (res?.data?.entry) {
        setEntries(prev => [res.data.entry, ...prev]);
      }
      setLitersDelivered('');
      setDeliveryCost('');
      setDeliveryNote('');
      setActionSuccess('Fuel delivery recorded.');
    } catch (err) {
      setError(err.message || 'Failed to record delivery');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCorrectLevel = async () => {
    if (!selectedTankId) {
      setError('Please select a tank first.');
      return;
    }
    if (measuredLevel === '' || Number(measuredLevel) < 0) {
      setError('Enter a valid measured level (L).');
      return;
    }
    setIsSubmitting(true);
    setError(null);
    try {
      const res = await correctTankLevelApi(selectedTankId, {
        measuredLiters: measuredLevel,
        date: deliveryDate,
        note: deliveryNote || 'Measured level correction'
      });
      if (res?.data?.tank) {
        setTanks(prev => prev.map(t => (t.id === res.data.tank.id ? res.data.tank : t)));
      }
      if (res?.data?.entry) {
        setEntries(prev => [res.data.entry, ...prev]);
      }
      setMeasuredLevel('');
      setDeliveryNote('');
      setActionSuccess('Tank level corrected.');
    } catch (err) {
      setError(err.message || 'Failed to correct tank level');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmDeleteTank = async () => {
    if (!deleteTankTarget?.id) return;
    setIsSubmitting(true);
    try {
      await deleteFuelTankApi(deleteTankTarget.id);
      setTanks(prev => prev.filter(t => t.id !== deleteTankTarget.id));
      setEntries(prev => prev.filter(e => e.tankId !== deleteTankTarget.id));
      setActionSuccess(`Tank "${deleteTankTarget.name}" deleted.`);
      setDeleteTankTarget(null);
    } catch (err) {
      setError(err.message || 'Failed to delete tank');
      setDeleteTankTarget(null);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmDeleteEntry = async () => {
    if (!deleteEntryTarget?.id) return;
    setIsSubmitting(true);
    try {
      await deleteFuelTankEntryApi(deleteEntryTarget.id);
      setEntries(prev => prev.filter(e => e.id !== deleteEntryTarget.id));
      setActionSuccess('Tank entry deleted.');
      setDeleteEntryTarget(null);
    } catch (err) {
      setError(err.message || 'Failed to delete entry');
      setDeleteEntryTarget(null);
    } finally {
      setIsSubmitting(false);
    }
  };

  const getTankName = (tankId) => {
    const t = tanks.find(item => Number(item.id) === Number(tankId));
    return t ? t.name : `Tank #${tankId}`;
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
          <Button variant="secondary" size="sm" onClick={fetchTanks}>Retry</Button>
        </div>
      )}

      {/* Bulk Fuel Tanks Overview */}
      <div className="bg-white dark:bg-slate-900 border dark:border-slate-800 rounded-2xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
            <Droplets className="w-5 h-5 text-sky-500" />
            Bulk Fuel Tanks
          </h3>
          <Button variant="secondary" size="sm" onClick={fetchTanks} disabled={isLoading} className="flex items-center gap-1.5">
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
        </div>

        {isLoading ? (
          <div className="py-6 text-center"><Loader2 className="w-6 h-6 animate-spin mx-auto text-sky-500" /></div>
        ) : tanks.length === 0 ? (
          <p className="text-xs text-slate-400">No storage tanks yet. Open "Add tank" below to create tank1, tank2, etc.</p>
        ) : (
          <div className="space-y-4">
            {tanks.map(tank => {
              const cap = Number(tank.capacityL) || 1000;
              const cur = Number(tank.currentLevelL) || 0;
              const pct = Math.max(0, Math.min(100, (cur / cap) * 100));
              return (
                <div key={tank.id} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <div>
                      <span className="font-bold text-slate-900 dark:text-white">{tank.name}</span>{' '}
                      <span className="text-slate-400">{tank.fuelType}</span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-mono font-semibold text-slate-700 dark:text-slate-200">
                        {cur.toFixed(1)} L / {cap.toFixed(0)} L ({Math.round(pct)}%)
                      </span>
                      <button
                        type="button"
                        onClick={() => setDeleteTankTarget(tank)}
                        className="text-slate-400 hover:text-rose-500"
                        title="Delete Tank"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="h-3 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${
                        pct < 20 ? 'bg-rose-500' : pct < 40 ? 'bg-amber-500' : 'bg-sky-500'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Collapsible: Add tank */}
        <div className="border-t dark:border-slate-800 pt-3">
          <button
            type="button"
            onClick={() => setShowAddTank(!showAddTank)}
            className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200 hover:text-sky-500"
          >
            <ChevronDown className={`w-4 h-4 transition-transform ${showAddTank ? 'rotate-180' : '-rotate-90'}`} />
            Add tank
          </button>

          {showAddTank && (
            <form onSubmit={handleAddTank} className="mt-3 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
              <Input
                label="Tank Name *"
                placeholder="e.g. tank1"
                value={tankForm.name}
                onChange={(e) => setTankForm({ ...tankForm, name: e.target.value })}
              />
              <div>
                <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1">Fuel Type</label>
                <select
                  value={tankForm.fuelType}
                  onChange={(e) => setTankForm({ ...tankForm, fuelType: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border dark:border-slate-700 rounded-xl text-sm"
                >
                  <option value="Diesel">Diesel</option>
                  <option value="Petrol (gasoline)">Petrol (gasoline)</option>
                  <option value="LPG">LPG</option>
                  <option value="Other">Other</option>
                </select>
              </div>
              <Input
                type="number"
                label="Capacity (L)"
                value={tankForm.capacityL}
                onChange={(e) => setTankForm({ ...tankForm, capacityL: e.target.value })}
              />
              <div className="flex gap-2 items-end">
                <Input
                  type="number"
                  label="Initial Level (L)"
                  value={tankForm.currentLevelL}
                  onChange={(e) => setTankForm({ ...tankForm, currentLevelL: e.target.value })}
                />
                <Button type="submit" variant="primary" size="md" loading={isSubmitting} className="shrink-0">
                  <Plus className="w-4 h-4" />
                </Button>
              </div>
            </form>
          )}
        </div>

        {/* Collapsible: Record a delivery or a measured level */}
        <div className="border-t dark:border-slate-800 pt-3">
          <button
            type="button"
            onClick={() => setShowDelivery(!showDelivery)}
            className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200 hover:text-sky-500"
          >
            <ChevronDown className={`w-4 h-4 transition-transform ${showDelivery ? 'rotate-180' : '-rotate-90'}`} />
            Record a delivery or a measured level
          </button>

          {showDelivery && (
            <div className="mt-4 space-y-4">
              <form onSubmit={handleAddDelivery} className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1">Tank</label>
                    <select
                      value={selectedTankId}
                      onChange={(e) => setSelectedTankId(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border dark:border-slate-700 rounded-xl text-sm"
                    >
                      <option value="">Select Tank</option>
                      {tanks.map(t => (
                        <option key={t.id} value={t.id}>{t.name} ({t.fuelType})</option>
                      ))}
                    </select>
                  </div>
                  <Input
                    type="date"
                    label="Date"
                    value={deliveryDate}
                    onChange={(e) => setDeliveryDate(e.target.value)}
                  />
                  <Input
                    type="number"
                    step="0.1"
                    label="Liters delivered"
                    placeholder="e.g. 200"
                    value={litersDelivered}
                    onChange={(e) => setLitersDelivered(e.target.value)}
                  />
                  <Input
                    type="number"
                    step="0.01"
                    label="Cost (optional)"
                    placeholder="e.g. 300"
                    value={deliveryCost}
                    onChange={(e) => setDeliveryCost(e.target.value)}
                  />
                  <Input
                    label="Note (optional)"
                    placeholder="e.g. staats olie"
                    value={deliveryNote}
                    onChange={(e) => setDeliveryNote(e.target.value)}
                  />
                </div>
                <Button type="submit" variant="primary" size="sm" loading={isSubmitting}>
                  Add delivery
                </Button>
              </form>

              <div className="border-t dark:border-slate-800 pt-3 space-y-2">
                <label className="block text-xs text-slate-400">
                  Measured level now (L), to correct the calculated level
                </label>
                <div className="flex flex-wrap items-center gap-3">
                  <input
                    type="number"
                    step="0.1"
                    placeholder="e.g. 1500"
                    value={measuredLevel}
                    onChange={(e) => setMeasuredLevel(e.target.value)}
                    className="w-full sm:w-64 px-3 py-2 bg-slate-50 dark:bg-slate-800 border dark:border-slate-700 rounded-xl text-sm"
                  />
                  <Button type="button" variant="secondary" size="sm" onClick={handleCorrectLevel} loading={isSubmitting}>
                    Correct level
                  </Button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* History Table */}
      <div className="bg-white dark:bg-slate-900 border dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">
        {entries.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-400">No tank deliveries or level corrections recorded yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                  <th className="py-3.5 px-4">Date</th>
                  <th className="py-3.5 px-4">Tank</th>
                  <th className="py-3.5 px-4">Liters in</th>
                  <th className="py-3.5 px-4">Cost</th>
                  <th className="py-3.5 px-4">Note</th>
                  <th className="py-3.5 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y dark:divide-slate-800 text-xs">
                {entries.map(entry => (
                  <tr key={entry.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                    <td className="py-3 px-4 font-mono">{entry.date}</td>
                    <td className="py-3 px-4 font-semibold">{getTankName(entry.tankId)}</td>
                    <td className={`py-3 px-4 font-mono font-bold ${Number(entry.liters) >= 0 ? 'text-emerald-500' : 'text-rose-500'}`}>
                      {Number(entry.liters) >= 0 ? `+${entry.liters}` : entry.liters}
                    </td>
                    <td className="py-3 px-4 font-mono">
                      {entry.cost !== null && entry.cost !== undefined ? `$${Number(entry.cost).toFixed(2)}` : '—'}
                    </td>
                    <td className="py-3 px-4 text-slate-500">{entry.note || '—'}</td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => setDeleteEntryTarget(entry)}
                        className="p-1.5 text-slate-400 hover:text-rose-500 rounded-lg"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <ConfirmDialog
        isOpen={Boolean(deleteTankTarget)}
        onClose={() => setDeleteTankTarget(null)}
        onConfirm={handleConfirmDeleteTank}
        title="Delete Fuel Tank?"
        message={`Delete "${deleteTankTarget?.name || ''}" and all its delivery history?`}
        loading={isSubmitting}
      />

      <ConfirmDialog
        isOpen={Boolean(deleteEntryTarget)}
        onClose={() => setDeleteEntryTarget(null)}
        onConfirm={handleConfirmDeleteEntry}
        title="Delete Tank Entry?"
        message="Remove this delivery/correction entry?"
        loading={isSubmitting}
      />
    </div>
  );
}

