import React, { useState, useEffect } from 'react';
import {
  Settings2,
  Smartphone,
  Save,
  Plus,
  Trash2,
  Code,
  ShieldAlert,
  Sparkles,
  CheckCircle2,
  Loader2,
  AlertTriangle,
  RefreshCw
} from 'lucide-react';
import Button from '../components/ui/Button';
import Badge from '../components/ui/Badge';
import Input from '../components/ui/Input';
import {
  traccarGetDevices,
  traccarUpdateDevice,
  traccarGetGroups
} from '../api';

const PRESET_ATTRIBUTES = [
  { key: 'speedLimit', defaultValue: '80', description: 'Max speed threshold (km/h)' },
  { key: 'decoder.timezone', defaultValue: 'UTC', description: 'Timezone offset override' },
  { key: 'processing.copyAttributes', defaultValue: 'true', description: 'Inherit group attributes' },
  { key: 'report.ignoreOdometer', defaultValue: 'false', description: 'Ignore CAN odometer' },
  { key: 'minIdleTime', defaultValue: '300', description: 'Minimum idle cutoff (seconds)' }
];

export default function AdvancedDeviceSettings() {
  const [devices, setDevices] = useState([]);
  const [groups, setGroups] = useState([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState('');

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [saveSuccessMsg, setSaveSuccessMsg] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Form State
  const [formData, setFormData] = useState({
    name: '',
    uniqueId: '',
    groupId: 0,
    phone: '',
    model: '',
    contact: '',
    category: 'default',
    disabled: false,
    attributes: []
  });

  const fetchData = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [devs, grps] = await Promise.all([
        traccarGetDevices().catch(() => []),
        traccarGetGroups().catch(() => [])
      ]);

      const loadedDevs = Array.isArray(devs) ? devs : [];
      setDevices(loadedDevs);
      setGroups(Array.isArray(grps) ? grps : []);

      if (loadedDevs.length > 0) {
        const initialDev = loadedDevs[0];
        setSelectedDeviceId(initialDev.id.toString());
        populateFormFromDevice(initialDev);
      }
    } catch (err) {
      console.error('[AdvancedDeviceSettings API Error]:', err.message);
      setError(err.message || 'Failed to load devices from Traccar API.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const populateFormFromDevice = (dev) => {
    const rawAttrs = dev.attributes || {};
    const sensitiveKeys = ['password', 'secret', 'token', 'authkey', 'privatekey'];
    const attrsArray = Object.keys(rawAttrs)
      .filter(k => !sensitiveKeys.includes(k.toLowerCase()))
      .map(k => ({
        key: k,
        value: typeof rawAttrs[k] === 'object' ? JSON.stringify(rawAttrs[k]) : String(rawAttrs[k])
      }));

    setFormData({
      name: dev.name || '',
      uniqueId: dev.uniqueId || '',
      groupId: typeof dev.groupId === 'number' ? dev.groupId : 0,
      phone: dev.phone || '',
      model: dev.model || '',
      contact: dev.contact || '',
      category: dev.category || 'default',
      disabled: Boolean(dev.disabled),
      attributes: attrsArray
    });
  };

  const handleDeviceChange = (devId) => {
    setSelectedDeviceId(devId);
    const dev = devices.find(d => d.id.toString() === devId.toString());
    if (dev) {
      populateFormFromDevice(dev);
    }
  };

  const handleAddAttributeRow = () => {
    setFormData({
      ...formData,
      attributes: [...formData.attributes, { key: '', value: '' }]
    });
  };

  const handleRemoveAttributeRow = (index) => {
    setFormData({
      ...formData,
      attributes: formData.attributes.filter((_, i) => i !== index)
    });
  };

  const handleAttributeChange = (index, field, val) => {
    const updated = [...formData.attributes];
    updated[index][field] = val;
    setFormData({ ...formData, attributes: updated });
  };

  const handleApplyPreset = (preset) => {
    const exists = formData.attributes.some(a => a.key === preset.key);
    if (!exists) {
      setFormData({
        ...formData,
        attributes: [...formData.attributes, { key: preset.key, value: preset.defaultValue }]
      });
    }
  };

  const parseTypedAttributeValue = (val) => {
    if (val === 'true') return true;
    if (val === 'false') return false;
    if (val !== '' && !isNaN(val) && !isNaN(parseFloat(val))) return Number(val);
    return val;
  };

  const buildAttributesObject = () => {
    const obj = {};
    formData.attributes.forEach(attr => {
      if (attr.key && attr.key.trim()) {
        obj[attr.key.trim()] = parseTypedAttributeValue(attr.value);
      }
    });
    return obj;
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!selectedDeviceId) return;

    setIsSubmitting(true);
    setError(null);
    setSaveSuccessMsg(null);

    try {
      const activeDev = devices.find(d => d.id.toString() === selectedDeviceId.toString()) || {};

      const fullDevicePayload = {
        ...activeDev,
        id: Number(selectedDeviceId),
        name: formData.name.trim(),
        uniqueId: formData.uniqueId.trim(),
        groupId: Number(formData.groupId) || 0,
        phone: formData.phone.trim() || null,
        model: formData.model.trim() || null,
        contact: formData.contact.trim() || null,
        category: formData.category || 'default',
        disabled: Boolean(formData.disabled),
        attributes: buildAttributesObject()
      };

      const updatedDevice = await traccarUpdateDevice(selectedDeviceId, fullDevicePayload);
      setSaveSuccessMsg(`Device "${updatedDevice?.name || formData.name}" updated successfully.`);

      await fetchData(); // Fresh GET synchronization
    } catch (err) {
      setError(`Failed to update device settings: ${err.message}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  const payloadSpec = {
    id: Number(selectedDeviceId || 0),
    name: formData.name,
    uniqueId: formData.uniqueId,
    groupId: Number(formData.groupId),
    phone: formData.phone,
    model: formData.model,
    contact: formData.contact,
    category: formData.category,
    disabled: Boolean(formData.disabled),
    attributes: buildAttributesObject()
  };

  return (
    <div className="space-y-6">
      {saveSuccessMsg && (
        <div className="bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 p-4 rounded-2xl flex items-center justify-between text-xs font-bold animate-fade-in">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4" />
            {saveSuccessMsg}
          </span>
          <button onClick={() => setSaveSuccessMsg(null)} className="text-emerald-500 hover:text-emerald-300">&times;</button>
        </div>
      )}

      {error && (
        <div className="bg-rose-500/10 border border-rose-500/20 text-rose-500 p-4 rounded-2xl flex items-center justify-between text-xs font-semibold">
          <span className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            {error}
          </span>
          <Button variant="secondary" size="sm" onClick={fetchData}>Retry</Button>
        </div>
      )}



      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <div className="p-2 bg-sky-500/10 text-sky-500 rounded-xl">
            <Settings2 className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">Advanced Device Settings</h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">Configure device metadata, attributes, timezones, and decoder overrides in Traccar</p>
          </div>
        </div>

        <Button variant="secondary" size="sm" onClick={fetchData} disabled={isLoading} className="flex items-center gap-1.5">
          <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          Refresh Devices
        </Button>
      </div>



      {/* Device Selector Bar */}
      <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border dark:border-slate-800 shadow-sm flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-3 w-full sm:w-auto">
          <Smartphone className="w-5 h-5 text-sky-500 shrink-0" />
          <div className="w-full sm:w-80">
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">Select Target Device</label>
            <select
              value={selectedDeviceId}
              onChange={(e) => handleDeviceChange(e.target.value)}
              className="w-full px-3.5 py-2 bg-slate-50 dark:bg-slate-800 border dark:border-slate-700/60 rounded-xl text-xs font-bold text-slate-900 dark:text-slate-100"
            >
              {devices.length === 0 ? (
                <option value="">No devices found</option>
              ) : (
                devices.map(d => (
                  <option key={d.id} value={d.id}>{d.name || d.uniqueId} (#{d.id})</option>
                ))
              )}
            </select>
          </div>
        </div>
      </div>

      {/* Settings Form */}
      {isLoading ? (
        <div className="bg-white dark:bg-slate-900 border dark:border-slate-800 rounded-2xl p-12 text-center space-y-3">
          <Loader2 className="w-8 h-8 animate-spin mx-auto text-sky-500" />
          <p className="text-xs font-semibold text-slate-400">Loading device details from Traccar API...</p>
        </div>
      ) : (
        <form onSubmit={handleSave} className="bg-white dark:bg-slate-900 p-6 rounded-2xl border dark:border-slate-800 shadow-sm space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <Input
              label="Device Name *"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
            />

            <Input
              label="Unique ID (IMEI / Serial) *"
              value={formData.uniqueId}
              onChange={(e) => setFormData({ ...formData, uniqueId: e.target.value })}
            />

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider">Group</label>
              <select
                value={formData.groupId}
                onChange={(e) => setFormData({ ...formData, groupId: Number(e.target.value) })}
                className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border rounded-xl text-sm"
              >
                <option value={0}>Root / No Group (0)</option>
                {groups.map(g => (
                  <option key={g.id} value={g.id}>{g.name} (#{g.id})</option>
                ))}
              </select>
            </div>

            <Input
              label="Phone Number"
              value={formData.phone}
              onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
            />

            <Input
              label="Device Model"
              value={formData.model}
              onChange={(e) => setFormData({ ...formData, model: e.target.value })}
            />

            <Input
              label="Contact Person / Desk"
              value={formData.contact}
              onChange={(e) => setFormData({ ...formData, contact: e.target.value })}
            />

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider">Category</label>
              <select
                value={formData.category}
                onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border rounded-xl text-sm"
              >
                <option value="default">Default</option>
                <option value="truck">Truck</option>
                <option value="car">Car</option>
                <option value="bus">Bus</option>
                <option value="motorcycle">Motorcycle</option>
                <option value="tractor">Tractor</option>
                <option value="person">Person</option>
              </select>
            </div>

            <div className="flex items-center justify-between p-3.5 bg-slate-50 dark:bg-slate-800 rounded-xl">
              <div>
                <p className="text-xs font-bold text-slate-800 dark:text-slate-200">Disable Device</p>
                <p className="text-[10px] text-slate-400">Suspend telemetry ingest</p>
              </div>
              <input
                type="checkbox"
                checked={formData.disabled}
                onChange={(e) => setFormData({ ...formData, disabled: e.target.checked })}
                className="w-5 h-5 text-rose-500 rounded"
              />
            </div>
          </div>

          {/* Optional Attribute Presets */}
          <div className="bg-slate-50 dark:bg-slate-800/50 p-4 rounded-xl space-y-3">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200">
              <Sparkles className="w-4 h-4 text-amber-500" />
              <span>Optional Attribute Presets (Click to add preset):</span>
            </div>

            <div className="flex gap-2 flex-wrap">
              {PRESET_ATTRIBUTES.map((preset, idx) => {
                const isAdded = formData.attributes.some(a => a.key === preset.key);
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleApplyPreset(preset)}
                    disabled={isAdded}
                    className={`px-3 py-1.5 rounded-xl text-xs font-mono font-bold transition-all ${
                      isAdded
                        ? 'bg-slate-200 dark:bg-slate-700 text-slate-400 cursor-not-allowed'
                        : 'bg-white dark:bg-slate-900 text-sky-500 hover:border-sky-500 border dark:border-slate-700 shadow-sm'
                    }`}
                    title={preset.description}
                  >
                    + {preset.key}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Dynamic Key-Value Attributes Editor */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider">
                Custom Attributes Key-Value Pairs
              </label>
              <Button variant="secondary" size="sm" onClick={handleAddAttributeRow} className="flex items-center gap-1">
                <Plus className="w-3.5 h-3.5" />
                Add Row
              </Button>
            </div>

            {formData.attributes.map((attr, idx) => (
              <div key={idx} className="flex items-center gap-3">
                <input
                  type="text"
                  placeholder="Key (e.g. speedLimit)"
                  value={attr.key}
                  onChange={(e) => handleAttributeChange(idx, 'key', e.target.value)}
                  className="flex-1 px-3.5 py-2 bg-slate-50 dark:bg-slate-800 border dark:border-slate-700/60 rounded-xl text-xs font-mono"
                />
                <input
                  type="text"
                  placeholder="Value (e.g. 80)"
                  value={attr.value}
                  onChange={(e) => handleAttributeChange(idx, 'value', e.target.value)}
                  className="flex-1 px-3.5 py-2 bg-slate-50 dark:bg-slate-800 border dark:border-slate-700/60 rounded-xl text-xs font-mono"
                />
                <button
                  type="button"
                  onClick={() => handleRemoveAttributeRow(idx)}
                  className="p-2 text-slate-400 hover:text-red-500 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/20"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>

          {/* Form Actions */}
          <div className="flex justify-end gap-3 pt-4 border-t dark:border-slate-800">
            <Button variant="secondary" type="button" onClick={() => handleDeviceChange(selectedDeviceId)} disabled={isSubmitting}>
              Reset Form
            </Button>
            <Button variant="primary" type="submit" loading={isSubmitting} className="flex items-center gap-2">
              <Save className="w-4 h-4" />
              Save Device Settings (PUT API)
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
