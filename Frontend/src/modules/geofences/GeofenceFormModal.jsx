import React, { useState, useEffect } from 'react';
import {
  ChevronDown,
  Loader2,
  AlertCircle,
  Plus,
  Trash2,
  Hexagon,
  Calendar as CalendarIcon,
  EyeOff,
  Palette,
  Gauge,
  Ruler
} from 'lucide-react';
import Modal from '../../components/ui/Modal';
import Button from '../../components/ui/Button';
import {
  traccarGetGeofence,
  traccarCreateGeofence,
  traccarUpdateGeofence,
  traccarGetCalendars
} from '../../services/traccarApi';
import { parseWkt, formatAreaSummary } from './geofenceUtils';

const inputCls = 'w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border dark:border-slate-700 focus:border-sky-500 focus:outline-none rounded-xl text-sm';

function Field({ label, error, hint, children }) {
  return (
    <label className="block">
      <span className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">{label}</span>
      {children}
      {hint && !error && <span className="block text-[11px] text-slate-400 mt-1">{hint}</span>}
      {error && <span className="block text-[11px] text-rose-500 mt-1">{error}</span>}
    </label>
  );
}

function Section({ title, open, onToggle, children }) {
  return (
    <div className="border dark:border-slate-800 rounded-xl overflow-hidden">
      <button
        type="button"
        onClick={onToggle}
        className="w-full flex items-center justify-between px-4 py-3 bg-slate-50 dark:bg-slate-800/50 font-semibold text-slate-700 dark:text-slate-200 text-sm"
      >
        {title}
        <ChevronDown className={`w-4 h-4 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && <div className="p-4 space-y-3">{children}</div>}
    </div>
  );
}

export default function GeofenceFormModal({
  isOpen,
  onClose,
  geofence,
  initialArea = '',
  onSaved
}) {
  const isEdit = Boolean(geofence?.id);

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [apiError, setApiError] = useState(null);
  const [calendars, setCalendars] = useState([]);

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [area, setArea] = useState('');
  const [calendarId, setCalendarId] = useState(0);
  const [filterMap, setFilterMap] = useState(false);

  // Standard attribute helpers
  const [color, setColor] = useState('#0ea5e9');
  const [speedLimit, setSpeedLimit] = useState('');
  const [polylineDistance, setPolylineDistance] = useState('');

  // Additional custom attributes
  const [customAttrs, setCustomAttrs] = useState([]); // [{ key, value, type }]

  const [openSections, setOpenSections] = useState({
    required: true,
    extra: true,
    attributes: false
  });
  const [errors, setErrors] = useState({});

  const toggleSection = (key) => {
    setOpenSections(prev => ({ ...prev, [key]: !prev[key] }));
  };

  // Fetch calendars on modal open
  useEffect(() => {
    if (!isOpen) return;
    traccarGetCalendars()
      .then(res => setCalendars(Array.isArray(res) ? res : []))
      .catch(() => setCalendars([]));
  }, [isOpen]);

  // Load geofence data
  useEffect(() => {
    if (!isOpen) return;
    setErrors({});
    setApiError(null);

    if (isEdit) {
      setLoading(true);
      traccarGetGeofence(geofence.id)
        .then(full => {
          const item = full || geofence;
          setName(item.name || '');
          setDescription(item.description || '');
          setArea(item.area || '');
          setCalendarId(item.calendarId || 0);

          const attrs = item.attributes || {};
          setFilterMap(Boolean(attrs.hide));
          setColor(attrs.color || '#0ea5e9');
          setSpeedLimit(attrs.speedLimit != null ? String(attrs.speedLimit) : '');
          setPolylineDistance(attrs.polylineDistance != null ? String(attrs.polylineDistance) : '');

          const knownKeys = ['hide', 'color', 'speedLimit', 'polylineDistance'];
          const extras = Object.entries(attrs)
            .filter(([k]) => !knownKeys.includes(k))
            .map(([k, v]) => ({
              key: k,
              value: typeof v === 'object' ? JSON.stringify(v) : String(v),
              type: typeof v
            }));
          setCustomAttrs(extras);
        })
        .catch(err => {
          setApiError(err.message || 'Failed to load geofence details');
        })
        .finally(() => setLoading(false));
    } else {
      // New geofence
      setName('');
      setDescription('');
      setArea(initialArea || '');
      setCalendarId(0);
      setFilterMap(false);
      setColor('#0ea5e9');
      setSpeedLimit('');
      setPolylineDistance('');
      setCustomAttrs([]);
    }
  }, [isOpen, isEdit, geofence, initialArea]);

  const parsedGeom = parseWkt(area);

  const validate = () => {
    const errs = {};
    if (!name.trim()) errs.name = 'Geofence name is required';
    if (!area.trim()) {
      errs.area = 'Geofence area geometry is required (draw on map or specify WKT)';
    } else if (!parsedGeom) {
      errs.area = 'Invalid WKT syntax. Must be CIRCLE (lat lon, radius), POLYGON ((lat lon, ...)), or LINESTRING (lat lon, ...)';
    }

    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSave = async (e) => {
    if (e) e.preventDefault();
    if (!validate()) return;

    setSaving(true);
    setApiError(null);

    const attributes = {};
    if (filterMap) attributes.hide = true;
    if (color && color !== '#0ea5e9') attributes.color = color;
    if (speedLimit.trim() !== '' && !isNaN(Number(speedLimit))) {
      attributes.speedLimit = Number(speedLimit);
    }
    if (polylineDistance.trim() !== '' && !isNaN(Number(polylineDistance))) {
      attributes.polylineDistance = Number(polylineDistance);
    }

    customAttrs.forEach(a => {
      const k = a.key.trim();
      if (!k) return;
      if (a.type === 'number' && !isNaN(Number(a.value))) {
        attributes[k] = Number(a.value);
      } else if (a.type === 'boolean') {
        attributes[k] = a.value === 'true';
      } else {
        attributes[k] = a.value;
      }
    });

    const payload = {
      name: name.trim(),
      description: description.trim(),
      area: area.trim(),
      calendarId: Number(calendarId) || 0,
      attributes
    };

    try {
      const result = isEdit
        ? await traccarUpdateGeofence(geofence.id, payload)
        : await traccarCreateGeofence(payload);

      onSaved?.(result);
      onClose();
    } catch (err) {
      setApiError(err.message || 'Operation failed on server');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={saving ? () => {} : onClose}
      title={isEdit ? `Edit Geofence: ${geofence?.name || `#${geofence?.id}`}` : 'Create Geofence'}
      className="max-w-xl"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button variant="primary" onClick={handleSave} disabled={saving || loading}>
            {saving ? (
              <span className="flex items-center gap-1.5">
                <Loader2 className="w-4 h-4 animate-spin" /> Saving...
              </span>
            ) : isEdit ? (
              'Save Changes'
            ) : (
              'Create Geofence'
            )}
          </Button>
        </>
      }
    >
      {loading ? (
        <div className="flex items-center justify-center py-10 text-slate-500 gap-2">
          <Loader2 className="w-5 h-5 animate-spin text-sky-500" />
          <span>Loading geofence details...</span>
        </div>
      ) : (
        <div className="space-y-3.5">
          {apiError && (
            <div className="p-3 rounded-xl border border-rose-200 dark:border-rose-900/40 bg-rose-50 dark:bg-rose-950/20 text-rose-600 dark:text-rose-400 text-xs flex gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span className="break-all">{apiError}</span>
            </div>
          )}

          {/* Section 1: Required */}
          <Section
            title="Required"
            open={openSections.required}
            onToggle={() => toggleSection('required')}
          >
            <Field label="Name *" error={errors.name}>
              <input
                id="geofence-name"
                className={inputCls}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Central Warehouse, Port Zone, City Perimeter"
              />
            </Field>

            <Field
              label="Area Definition (WKT) *"
              error={errors.area}
              hint={parsedGeom ? formatAreaSummary(parsedGeom) : 'e.g. CIRCLE (lat lon, radius), POLYGON ((...)), or LINESTRING (...)'}
            >
              <textarea
                id="geofence-area"
                rows={3}
                className={`${inputCls} font-mono text-xs`}
                value={area}
                onChange={(e) => setArea(e.target.value)}
                placeholder="CIRCLE (5.8383 -55.1592, 500)"
              />
            </Field>

            {parsedGeom && (
              <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 bg-sky-50/60 dark:bg-sky-950/30 p-2.5 rounded-xl border border-sky-100 dark:border-sky-900/40">
                <Hexagon className="w-4 h-4 text-sky-500 shrink-0" />
                <span className="font-semibold capitalize">{parsedGeom.type}:</span>
                <span>{formatAreaSummary(parsedGeom)}</span>
              </div>
            )}
          </Section>

          {/* Section 2: Extra */}
          <Section
            title="Extra"
            open={openSections.extra}
            onToggle={() => toggleSection('extra')}
          >
            <Field label="Description">
              <input
                id="geofence-description"
                className={inputCls}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Optional description, security protocol or notes"
              />
            </Field>

            <Field label="Calendar Schedule" hint="Assign a Traccar calendar rule to restrict active times">
              <div className="relative">
                <select
                  id="geofence-calendar"
                  className={inputCls}
                  value={calendarId}
                  onChange={(e) => setCalendarId(Number(e.target.value) || 0)}
                >
                  <option value={0}>None / Always Active</option>
                  {calendars.map(c => (
                    <option key={c.id} value={c.id}>
                      {c.name || `Calendar #${c.id}`}
                    </option>
                  ))}
                </select>
              </div>
            </Field>

            <div className="pt-1">
              <label className="flex items-center gap-2.5 cursor-pointer text-sm text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={filterMap}
                  onChange={(e) => setFilterMap(e.target.checked)}
                  className="w-4 h-4 accent-sky-500 rounded"
                />
                <span className="font-medium">Filter on Map</span>
                <span className="text-xs text-slate-400 font-normal">
                  (Hide geofence overlay from map unless explicitly selected)
                </span>
              </label>
            </div>
          </Section>

          {/* Section 3: Attributes */}
          <Section
            title="Attributes"
            open={openSections.attributes}
            onToggle={() => toggleSection('attributes')}
          >
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Field label="Color Theme">
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={color}
                    onChange={(e) => setColor(e.target.value)}
                    className="w-10 h-9 p-0.5 rounded-lg border dark:border-slate-700 bg-transparent cursor-pointer"
                  />
                  <input
                    type="text"
                    value={color}
                    onChange={(e) => setColor(e.target.value)}
                    className={`${inputCls} font-mono uppercase text-xs`}
                  />
                </div>
              </Field>

              <Field label="Speed Limit (km/h)">
                <input
                  type="number"
                  min="0"
                  step="1"
                  placeholder="e.g. 50"
                  className={inputCls}
                  value={speedLimit}
                  onChange={(e) => setSpeedLimit(e.target.value)}
                />
              </Field>

              {parsedGeom?.type === 'polyline' && (
                <Field label="Buffer Distance (m)" hint="Polyline detection buffer radius">
                  <input
                    type="number"
                    min="1"
                    step="1"
                    placeholder="25"
                    className={inputCls}
                    value={polylineDistance}
                    onChange={(e) => setPolylineDistance(e.target.value)}
                  />
                </Field>
              )}
            </div>

            {/* Custom attributes list */}
            <div className="pt-2 border-t dark:border-slate-800 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500">Custom Attributes</span>
                <Button
                  size="sm"
                  variant="outline"
                  type="button"
                  onClick={() => setCustomAttrs(prev => [...prev, { key: '', value: '', type: 'string' }])}
                  className="flex items-center gap-1 text-xs py-1"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Attribute
                </Button>
              </div>

              {customAttrs.length === 0 ? (
                <p className="text-xs text-slate-400 italic">No custom attributes configured.</p>
              ) : (
                customAttrs.map((attr, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <input
                      placeholder="Key"
                      className={`${inputCls} flex-1 text-xs`}
                      value={attr.key}
                      onChange={(e) => setCustomAttrs(list => list.map((a, i) => i === idx ? { ...a, key: e.target.value } : a))}
                    />
                    <input
                      placeholder="Value"
                      className={`${inputCls} flex-1 text-xs`}
                      value={attr.value}
                      onChange={(e) => setCustomAttrs(list => list.map((a, i) => i === idx ? { ...a, value: e.target.value } : a))}
                    />
                    <button
                      type="button"
                      onClick={() => setCustomAttrs(list => list.filter((_, i) => i !== idx))}
                      className="p-2 text-slate-400 hover:text-rose-500 rounded-lg"
                      title="Remove attribute"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </Section>
        </div>
      )}
    </Modal>
  );
}
