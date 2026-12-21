import React, { useEffect, useMemo, useState } from 'react';
import { ChevronDown, Loader2, AlertCircle, Plus, Trash2, LocateFixed, Eye, EyeOff } from 'lucide-react';
import Modal from '../../components/ui/Modal';
import Button from '../../components/ui/Button';
import {
  traccarGetUser,
  traccarCreateUserStrict,
  traccarUpdateUserStrict
} from '../../services/traccarApi';

// Option values mirror the Traccar web app (traccar-web) so stored values stay compatible.
const MAP_LAYERS = [
  ['', 'Default'], ['osm', 'OpenStreetMap'], ['openTopoMap', 'OpenTopoMap'], ['carto', 'Carto Basemaps'],
  ['googleRoad', 'Google Road'], ['googleSatellite', 'Google Satellite'], ['googleHybrid', 'Google Hybrid'],
  ['locationIqStreets', 'LocationIQ Streets'], ['locationIqDark', 'LocationIQ Dark'],
  ['bingRoad', 'Bing Maps Road'], ['bingAerial', 'Bing Maps Aerial'], ['bingHybrid', 'Bing Maps Hybrid'],
  ['tomTomBasic', 'TomTom Basic'], ['hereBasic', 'Here Basic'], ['hereHybrid', 'Here Hybrid'],
  ['hereSatellite', 'Here Satellite'], ['autoNavi', 'AutoNavi'], ['ordnanceSurvey', 'Ordnance Survey'],
  ['mapboxStreets', 'Mapbox Streets'], ['mapboxSatellite', 'Mapbox Satellite'], ['custom', 'Custom']
];
const COORD_FORMATS = [['', 'Default'], ['dd', 'Decimal Degrees'], ['ddm', 'Degrees Decimal Minutes'], ['dms', 'Degrees Minutes Seconds']];
const SPEED_UNITS = [['', 'Default'], ['kn', 'Knots (kn)'], ['kmh', 'km/h'], ['mph', 'mph']];
const DISTANCE_UNITS = [['', 'Default'], ['km', 'Kilometers'], ['mi', 'Miles'], ['nmi', 'Nautical miles']];
const ALTITUDE_UNITS = [['', 'Default'], ['m', 'Meters'], ['ft', 'Feet']];
const VOLUME_UNITS = [['', 'Default'], ['ltr', 'Liters'], ['usGal', 'U.S. gallons'], ['impGal', 'Imperial gallons']];
// Preference keys that Traccar stores inside user.attributes
const PREF_ATTR_KEYS = ['speedUnit', 'distanceUnit', 'altitudeUnit', 'volumeUnit', 'timezone'];

const TIMEZONES = (() => {
  try { return Intl.supportedValuesOf('timeZone'); } catch { return []; }
})();

const BOOL_PERMS = [
  ['disabled', 'Disabled'],
  ['administrator', 'Admin', true],
  ['readonly', 'Read-only'],
  ['deviceReadonly', 'Device Read-only'],
  ['limitCommands', 'Limit Commands'],
  ['disableReports', 'Disable Reports'],
  ['fixedEmail', 'No Email Change']
];

const emptyForm = {
  name: '', email: '', password: '',
  phone: '', map: '', coordinateFormat: '', poiLayer: '',
  speedUnit: '', distanceUnit: '', altitudeUnit: '', volumeUnit: '', timezone: '',
  latitude: '0', longitude: '0', zoom: '0',
  expirationDate: '', deviceLimit: '-1', userLimit: '0',
  disabled: false, administrator: false, readonly: false, deviceReadonly: false,
  limitCommands: false, disableReports: false, fixedEmail: false
};

function userToForm(u) {
  const attrs = u.attributes || {};
  return {
    name: u.name || '', email: u.email || '', password: '',
    phone: u.phone || '', map: u.map || '', coordinateFormat: u.coordinateFormat || '', poiLayer: u.poiLayer || '',
    speedUnit: attrs.speedUnit || '', distanceUnit: attrs.distanceUnit || '', altitudeUnit: attrs.altitudeUnit || '',
    volumeUnit: attrs.volumeUnit || '', timezone: attrs.timezone || '',
    latitude: String(u.latitude ?? 0), longitude: String(u.longitude ?? 0), zoom: String(u.zoom ?? 0),
    expirationDate: u.expirationTime ? String(u.expirationTime).split('T')[0] : '',
    deviceLimit: String(u.deviceLimit ?? -1), userLimit: String(u.userLimit ?? 0),
    disabled: !!u.disabled, administrator: !!u.administrator, readonly: !!u.readonly,
    deviceReadonly: !!u.deviceReadonly, limitCommands: !!u.limitCommands,
    disableReports: !!u.disableReports, fixedEmail: !!u.fixedEmail
  };
}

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
      <button type="button" onClick={onToggle}
        className="w-full flex items-center justify-between px-4 py-3 bg-slate-50 dark:bg-slate-800/50 font-semibold text-slate-700 dark:text-slate-200">
        {title}
        <ChevronDown className={`w-4 h-4 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && <div className="p-4 space-y-3">{children}</div>}
    </div>
  );
}

function Select({ value, onChange, options, disabled }) {
  return (
    <select value={value} onChange={e => onChange(e.target.value)} disabled={disabled} className={inputCls}>
      {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
    </select>
  );
}

/**
 * props: isOpen, onClose, userId (null => create), currentUser, onSaved(savedUser)
 */
export default function UserFormModal({ isOpen, onClose, userId, currentUser, onSaved }) {
  const isEdit = userId != null;
  const isAdmin = !!currentUser?.administrator;
  const isManager = !isAdmin && Number(currentUser?.userLimit || 0) !== 0;

  const [baseUser, setBaseUser] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [attrs, setAttrs] = useState([]); // [{key, value}]
  const [open, setOpen] = useState({ required: true });
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [apiError, setApiError] = useState(null);
  const [geoMsg, setGeoMsg] = useState(null);

  useEffect(() => {
    if (!isOpen) return;
    setErrors({}); setApiError(null); setGeoMsg(null); setOpen({ required: true });
    if (!isEdit) {
      setBaseUser(null); setForm(emptyForm); setAttrs([]);
      return;
    }
    let alive = true;
    setLoading(true);
    traccarGetUser(userId)
      .then(u => {
        if (!alive) return;
        setBaseUser(u);
        setForm(userToForm(u));
        setAttrs(Object.entries(u.attributes || {})
          .filter(([k]) => !PREF_ATTR_KEYS.includes(k))
          .map(([key, value]) => ({ key, value: typeof value === 'object' ? JSON.stringify(value) : String(value), type: typeof value })));
      })
      .catch(err => alive && setApiError(err.message))
      .finally(() => alive && setLoading(false));
    return () => { alive = false; };
  }, [isOpen, isEdit, userId]);

  const set = (k) => (v) => setForm(f => ({ ...f, [k]: v }));
  const toggle = (k) => setOpen(o => ({ ...o, [k]: !o[k] }));

  // Permission fields only an administrator may change (Traccar rejects these from non-admins).
  const canEditLimits = isAdmin;
  const canEditUserLimit = isAdmin;

  const validate = () => {
    const e = {};
    if (!form.name.trim()) e.name = 'Name is required';
    if (!form.email.trim()) e.email = 'Email is required';
    else if (!/^[^\s@]+@[^\s@]+$/.test(form.email.trim()) && !isEdit) e.email = 'Enter a valid email';
    if (!isEdit && !form.password) e.password = 'Password is required';
    const lat = Number(form.latitude), lon = Number(form.longitude), zoom = Number(form.zoom);
    if (form.latitude === '' || isNaN(lat) || lat < -90 || lat > 90) e.latitude = 'Latitude must be between -90 and 90';
    if (form.longitude === '' || isNaN(lon) || lon < -180 || lon > 180) e.longitude = 'Longitude must be between -180 and 180';
    if (form.zoom === '' || !Number.isInteger(zoom) || zoom < 0 || zoom > 24) e.zoom = 'Zoom must be an integer 0–24';
    const dl = Number(form.deviceLimit), ul = Number(form.userLimit);
    if (form.deviceLimit === '' || !Number.isInteger(dl) || dl < -1) e.deviceLimit = 'Integer ≥ -1 (-1 = unlimited)';
    if (form.userLimit === '' || !Number.isInteger(ul) || ul < -1) e.userLimit = 'Integer ≥ -1 (-1 = unlimited)';
    if (form.expirationDate && isNaN(new Date(form.expirationDate).getTime())) e.expirationDate = 'Invalid date';
    const keys = attrs.map(a => a.key.trim());
    attrs.forEach((a, i) => {
      if (!a.key.trim()) e[`attr_${i}`] = 'Key required';
      else if (keys.indexOf(a.key.trim()) !== i) e[`attr_${i}`] = 'Duplicate key';
      else if (PREF_ATTR_KEYS.includes(a.key.trim())) e[`attr_${i}`] = 'Set this in Preferences';
    });
    setErrors(e);
    if (Object.keys(e).length) {
      setOpen(o => ({
        ...o,
        required: o.required || !!(e.name || e.email || e.password),
        location: o.location || !!(e.latitude || e.longitude || e.zoom),
        permissions: o.permissions || !!(e.deviceLimit || e.userLimit || e.expirationDate),
        attributes: o.attributes || keys.some((_, i) => e[`attr_${i}`])
      }));
    }
    return Object.keys(e).length === 0;
  };

  const parseAttrValue = (a) => {
    const v = a.value;
    // Preserve original JSON types for existing entries (numbers/booleans/objects).
    if (a.type === 'number' && v.trim() !== '' && !isNaN(Number(v))) return Number(v);
    if (a.type === 'boolean' && (v === 'true' || v === 'false')) return v === 'true';
    if (a.type === 'object') { try { return JSON.parse(v); } catch { return v; } }
    return v;
  };

  const buildPayload = () => {
    const attributes = {};
    attrs.forEach(a => { attributes[a.key.trim()] = parseAttrValue(a); });
    PREF_ATTR_KEYS.forEach(k => { if (form[k]) attributes[k] = form[k]; });

    const fields = {
      name: form.name.trim(),
      email: form.email.trim(),
      phone: form.phone.trim() || null,
      map: form.map || null,
      coordinateFormat: form.coordinateFormat || null,
      poiLayer: form.poiLayer.trim() || null,
      latitude: Number(form.latitude),
      longitude: Number(form.longitude),
      zoom: Number(form.zoom),
      disabled: form.disabled,
      readonly: form.readonly,
      deviceReadonly: form.deviceReadonly,
      limitCommands: form.limitCommands,
      disableReports: form.disableReports,
      fixedEmail: form.fixedEmail,
      attributes
    };
    if (canEditLimits) {
      fields.administrator = form.administrator;
      fields.deviceLimit = Number(form.deviceLimit);
      fields.expirationTime = form.expirationDate ? new Date(form.expirationDate).toISOString() : null;
    }
    if (canEditUserLimit) fields.userLimit = Number(form.userLimit);

    // Edit: merge onto the full server record so unchanged/unknown fields (login, totpKey, etc.) are preserved.
    const payload = isEdit ? { ...baseUser, ...fields } : fields;
    if (form.password) payload.password = form.password; else delete payload.password;
    return payload;
  };

  const handleSave = async () => {
    setApiError(null);
    if (!validate()) return;
    setSaving(true);
    try {
      const payload = buildPayload();
      const saved = isEdit
        ? await traccarUpdateUserStrict(userId, payload)
        : await traccarCreateUserStrict(payload);
      if (!saved || typeof saved !== 'object' || saved.id == null) {
        throw new Error('Server did not return the saved user record.');
      }
      onSaved?.(saved, isEdit);
    } catch (err) {
      setApiError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const useCurrentLocation = () => {
    if (!navigator.geolocation) { setGeoMsg('Geolocation is not available in this browser.'); return; }
    setGeoMsg('Locating…');
    navigator.geolocation.getCurrentPosition(
      pos => {
        setForm(f => ({
          ...f,
          latitude: pos.coords.latitude.toFixed(6),
          longitude: pos.coords.longitude.toFixed(6),
          zoom: f.zoom === '0' ? '12' : f.zoom
        }));
        setGeoMsg(null);
      },
      err => setGeoMsg(`Unable to get location: ${err.message}`),
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const minDate = useMemo(() => new Date().toISOString().split('T')[0], []);

  return (
    <Modal
      isOpen={isOpen}
      onClose={saving ? () => {} : onClose}
      title={isEdit ? `Edit User${baseUser ? `: ${baseUser.name}` : ''}` : 'Add User'}
      className="max-w-2xl"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button variant="primary" onClick={handleSave} disabled={saving || loading || (isEdit && !baseUser)}>
            {saving ? <span className="flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin" />Saving…</span> : (isEdit ? 'Save' : 'Create')}
          </Button>
        </>
      }
    >
      {loading ? (
        <div className="flex items-center justify-center py-12 gap-2 text-slate-500">
          <Loader2 className="w-5 h-5 animate-spin text-sky-500" /> Loading user from Traccar…
        </div>
      ) : (
        <div className="space-y-3">
          {apiError && (
            <div className="p-3 rounded-xl border border-rose-200 dark:border-rose-900/40 bg-rose-50 dark:bg-rose-950/20 text-rose-600 dark:text-rose-400 text-xs flex gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" /><span className="break-all">{apiError}</span>
            </div>
          )}

          <Section title="Required" open={open.required} onToggle={() => toggle('required')}>
            <Field label="Name" error={errors.name}>
              <input id="user-name" className={inputCls} value={form.name} onChange={e => set('name')(e.target.value)} />
            </Field>
            <Field label="Email" error={errors.email}>
              <input id="user-email" className={inputCls} value={form.email} onChange={e => set('email')(e.target.value)}
                disabled={isEdit && !isAdmin && baseUser?.fixedEmail} />
            </Field>
            <Field label="Password" error={errors.password} hint={isEdit ? 'Leave blank to keep the current password' : undefined}>
              <div className="relative">
                <input
                  id="user-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  className={`${inputCls} pr-10`}
                  value={form.password}
                  onChange={e => set('password')(e.target.value)}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 p-1 transition-colors"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </Field>
          </Section>

          <Section title="Preferences" open={open.preferences} onToggle={() => toggle('preferences')}>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="Phone"><input className={inputCls} value={form.phone} onChange={e => set('phone')(e.target.value)} /></Field>
              <Field label="Map Layer"><Select value={form.map} onChange={set('map')} options={MAP_LAYERS} /></Field>
              <Field label="Coordinates Format"><Select value={form.coordinateFormat} onChange={set('coordinateFormat')} options={COORD_FORMATS} /></Field>
              <Field label="Speed Unit"><Select value={form.speedUnit} onChange={set('speedUnit')} options={SPEED_UNITS} /></Field>
              <Field label="Distance Unit"><Select value={form.distanceUnit} onChange={set('distanceUnit')} options={DISTANCE_UNITS} /></Field>
              <Field label="Altitude Unit"><Select value={form.altitudeUnit} onChange={set('altitudeUnit')} options={ALTITUDE_UNITS} /></Field>
              <Field label="Volume Unit"><Select value={form.volumeUnit} onChange={set('volumeUnit')} options={VOLUME_UNITS} /></Field>
              <Field label="Timezone">
                <Select value={form.timezone} onChange={set('timezone')} options={[['', 'Default'], ...TIMEZONES.map(t => [t, t])]} />
              </Field>
            </div>
            <Field label="POI Layer" hint="URL of a KML file shown as a POI overlay">
              <input className={inputCls} value={form.poiLayer} onChange={e => set('poiLayer')(e.target.value)} />
            </Field>
          </Section>

          <Section title="Location" open={open.location} onToggle={() => toggle('location')}>
            <div className="grid grid-cols-3 gap-3">
              <Field label="Latitude" error={errors.latitude}>
                <input type="number" step="any" className={inputCls} value={form.latitude} onChange={e => set('latitude')(e.target.value)} />
              </Field>
              <Field label="Longitude" error={errors.longitude}>
                <input type="number" step="any" className={inputCls} value={form.longitude} onChange={e => set('longitude')(e.target.value)} />
              </Field>
              <Field label="Zoom" error={errors.zoom}>
                <input type="number" step="1" className={inputCls} value={form.zoom} onChange={e => set('zoom')(e.target.value)} />
              </Field>
            </div>
            <Button type="button" variant="outline" onClick={useCurrentLocation} className="flex items-center gap-2">
              <LocateFixed className="w-4 h-4" /> Current Location
            </Button>
            {geoMsg && <p className="text-[11px] text-slate-500">{geoMsg}</p>}
          </Section>

          <Section title="Permissions" open={open.permissions} onToggle={() => toggle('permissions')}>
            {!isAdmin && (
              <p className="text-[11px] text-amber-600">Expiration, Device Limit, User Limit and Admin can only be changed by an administrator.</p>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Field label="Expiration" error={errors.expirationDate} hint="Account expiry (blank = never)">
                <input id="user-expiration" type="date" className={inputCls} value={form.expirationDate}
                  min={isEdit ? undefined : minDate} disabled={!canEditLimits}
                  onChange={e => set('expirationDate')(e.target.value)} />
              </Field>
              <Field label="Device Limit" error={errors.deviceLimit} hint="-1 = unlimited, 0 = cannot add devices">
                <input id="user-device-limit" type="number" step="1" min="-1" className={inputCls} value={form.deviceLimit}
                  disabled={!canEditLimits} onChange={e => set('deviceLimit')(e.target.value)} />
              </Field>
              <Field label="User Limit" error={errors.userLimit} hint="-1 = unlimited, 0 = not a manager">
                <input id="user-user-limit" type="number" step="1" min="-1" className={inputCls} value={form.userLimit}
                  disabled={!canEditUserLimit} onChange={e => set('userLimit')(e.target.value)} />
              </Field>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-1">
              {BOOL_PERMS.map(([key, label, adminOnly]) => (
                <label key={key} className={`flex items-center gap-2 text-sm ${adminOnly && !isAdmin ? 'opacity-50' : ''}`}>
                  <input id={`user-perm-${key}`} type="checkbox" checked={form[key]} disabled={adminOnly && !isAdmin}
                    onChange={e => set(key)(e.target.checked)} className="w-4 h-4 accent-sky-500" />
                  {label}
                </label>
              ))}
            </div>
            {isManager && <p className="text-[11px] text-slate-400">You are a manager; Traccar enforces your own limits server-side.</p>}
          </Section>

          <Section title={`Attributes${attrs.length ? ` (${attrs.length})` : ''}`} open={open.attributes} onToggle={() => toggle('attributes')}>
            {attrs.length === 0 && <p className="text-xs text-slate-400">No custom attributes.</p>}
            {attrs.map((a, i) => (
              <div key={i} className="flex items-start gap-2">
                <div className="flex-1">
                  <input placeholder="Key" className={inputCls} value={a.key}
                    onChange={e => setAttrs(list => list.map((x, j) => j === i ? { ...x, key: e.target.value } : x))} />
                  {errors[`attr_${i}`] && <span className="text-[11px] text-rose-500">{errors[`attr_${i}`]}</span>}
                </div>
                <input placeholder="Value" className={`${inputCls} flex-1`} value={a.value}
                  onChange={e => setAttrs(list => list.map((x, j) => j === i ? { ...x, value: e.target.value } : x))} />
                <button type="button" onClick={() => setAttrs(list => list.filter((_, j) => j !== i))}
                  className="p-2 text-slate-400 hover:text-rose-500 rounded-lg" title="Remove attribute">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
            <Button type="button" variant="outline" onClick={() => setAttrs(list => [...list, { key: '', value: '', type: 'string' }])}
              className="flex items-center gap-2">
              <Plus className="w-4 h-4" /> Add Attribute
            </Button>
          </Section>
        </div>
      )}
    </Modal>
  );
}
