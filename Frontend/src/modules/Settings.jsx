import React, { useState, useEffect, useCallback } from 'react';
import {
  User,
  Server,
  Bell,
  Gauge,
  CheckCircle2,
  Moon,
  Sun,
  ShieldCheck,
  Save,
  Lock,
  Phone,
  Mail,
  Compass,
  AlertCircle,
  Loader2,
  RefreshCw,
  Volume2,
  ShieldAlert,
  Clock,
  Layers,
  MapPin,
  Eye,
  EyeOff
} from 'lucide-react';

import Input from '../components/ui/Input';
import Button from '../components/ui/Button';
import Badge from '../components/ui/Badge';
import {
  traccarGetCurrentUser,
  traccarGetUser,
  traccarUpdateUserStrict,
  traccarGetServer,
  traccarUpdateServer,
  traccarGetNotifications
} from '../services/traccarApi';

const SPEED_UNITS = [
  { value: 'kmh', label: 'Kilometers per hour (km/h)' },
  { value: 'mph', label: 'Miles per hour (mph)' },
  { value: 'kn', label: 'Knots (kn)' }
];

const DISTANCE_UNITS = [
  { value: 'km', label: 'Kilometers (km)' },
  { value: 'mi', label: 'Miles (mi)' },
  { value: 'nmi', label: 'Nautical miles (nmi)' }
];

const COORD_FORMATS = [
  { value: 'dd', label: 'Decimal Degrees (DD.dddd)' },
  { value: 'ddm', label: 'Degrees Decimal Minutes (DD MM.mmm)' },
  { value: 'dms', label: 'Degrees Minutes Seconds (DD MM SS)' }
];

const MAP_STYLES = [
  { value: '', label: 'Server Default' },
  { value: 'osm', label: 'OpenStreetMap' },
  { value: 'carto', label: 'Carto' },
  { value: 'hereHybrid', label: 'Here Hybrid' },
  { value: 'hereSatellite', label: 'Here Satellite' },
  { value: 'googleRoad', label: 'Google Road' },
  { value: 'googleSatellite', label: 'Google Satellite' }
];

const SOUND_ALARM_OPTIONS = [
  { key: 'sos', label: 'SOS / Emergency Alarm' },
  { key: 'overspeed', label: 'Overspeed Alert' },
  { key: 'powerCut', label: 'Main Power Cut' },
  { key: 'powerRestored', label: 'Power Restored' },
  { key: 'lowBattery', label: 'Low Backup Battery' },
  { key: 'vibration', label: 'Vibration / Shock' },
  { key: 'tow', label: 'Towing Alert' }
];

const SOUND_EVENT_OPTIONS = [
  { key: 'geofenceEnter', label: 'Geofence Entry' },
  { key: 'geofenceExit', label: 'Geofence Exit' }
];

const COMMON_TIMEZONES = [
  'America/Paramaribo',
  'UTC',
  'America/New_York',
  'America/Chicago',
  'America/Los_Angeles',
  'Europe/London',
  'Europe/Amsterdam',
  'Asia/Dubai',
  'Asia/Kolkata',
  'Asia/Singapore',
  'Asia/Tokyo',
  'Australia/Sydney'
];

export default function SettingsModule({
  userProfile,
  onUpdateProfile,
  darkMode,
  setDarkMode
}) {
  const [activeSubTab, setActiveSubTab] = useState('profile'); // 'profile' | 'telematics' | 'notifications'
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [successMsg, setSuccessMsg] = useState(null);
  const [errorMsg, setErrorMsg] = useState(null);

  // Real Traccar User State
  const [currentUser, setCurrentUser] = useState(null);
  const [profileForm, setProfileForm] = useState({
    name: '',
    email: '',
    phone: '',
    password: '',
    speedUnit: 'kmh',
    distanceUnit: 'km',
    timezone: 'America/Paramaribo',
    coordinateFormat: 'dd',
    map: ''
  });

  const [showPassword, setShowPassword] = useState(false);



  // Real Traccar Server Config State
  const [serverConfig, setServerConfig] = useState(null);
  const [serverForm, setServerForm] = useState({
    speedUnit: 'kmh',
    timezone: 'America/Paramaribo',
    map: 'osm',
    latitude: 5.8383,
    longitude: -55.1592,
    zoom: 12
  });

  // Real Traccar Alert / Sound Preferences State
  const [soundAlarms, setSoundAlarms] = useState([]);
  const [soundEvents, setSoundEvents] = useState([]);
  const [notificationsList, setNotificationsList] = useState([]);

  // Load all verified Traccar data
  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      // 1. Current Session User
      const sessionUser = await traccarGetCurrentUser();
      let fullUser = sessionUser;
      if (sessionUser?.id) {
        try {
          fullUser = await traccarGetUser(sessionUser.id);
        } catch {
          fullUser = sessionUser;
        }
      }

      if (fullUser) {
        setCurrentUser(fullUser);
        const attrs = fullUser.attributes || {};
        setProfileForm({
          name: fullUser.name || '',
          email: fullUser.email || '',
          phone: fullUser.phone || '',
          password: '',
          speedUnit: attrs.speedUnit || 'kmh',
          distanceUnit: attrs.distanceUnit || 'km',
          timezone: attrs.timezone || 'America/Paramaribo',
          coordinateFormat: fullUser.coordinateFormat || 'dd',
          map: fullUser.map || ''
        });

        // Parse sound alarms & events from user.attributes
        const rawAlarms = typeof attrs.soundAlarms === 'string' ? attrs.soundAlarms.split(',').map(s => s.trim()).filter(Boolean) : [];
        const rawEvents = typeof attrs.soundEvents === 'string' ? attrs.soundEvents.split(',').map(s => s.trim()).filter(Boolean) : [];
        setSoundAlarms(rawAlarms);
        setSoundEvents(rawEvents);
      }

      // 2. Traccar Server Info
      const srv = await traccarGetServer();
      if (srv) {
        setServerConfig(srv);
        const srvAttrs = srv.attributes || {};
        setServerForm({
          speedUnit: srvAttrs.speedUnit || 'kmh',
          timezone: srvAttrs.timezone || 'America/Paramaribo',
          map: srv.map || 'osm',
          latitude: srv.latitude ?? 5.8383,
          longitude: srv.longitude ?? -55.1592,
          zoom: srv.zoom ?? 12
        });
      }

      // 3. Traccar Notifications
      try {
        const notifs = await traccarGetNotifications();
        setNotificationsList(Array.isArray(notifs) ? notifs : []);
      } catch {
        setNotificationsList([]);
      }
    } catch (err) {
      console.warn('[Settings] Error loading verified settings:', err.message);
      setErrorMsg(err.message || 'Failed to load settings from Traccar server.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Handle Save User Profile (PUT /api/users/{id})
  const handleSaveProfile = async (e) => {
    e.preventDefault();
    if (!currentUser?.id) return;
    if (!profileForm.name.trim()) {
      setErrorMsg('Full name cannot be empty.');
      return;
    }
    if (!profileForm.email.trim()) {
      setErrorMsg('Email address cannot be empty.');
      return;
    }

    setSaving(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      const payload = {
        ...currentUser,
        name: profileForm.name.trim(),
        email: profileForm.email.trim(),
        phone: profileForm.phone.trim() || null,
        map: profileForm.map || null,
        coordinateFormat: profileForm.coordinateFormat || 'dd',
        attributes: {
          ...(currentUser.attributes || {}),
          speedUnit: profileForm.speedUnit,
          distanceUnit: profileForm.distanceUnit,
          timezone: profileForm.timezone
        }
      };

      if (profileForm.password && profileForm.password.trim()) {
        payload.password = profileForm.password.trim();
      }

      const updated = await traccarUpdateUserStrict(currentUser.id, payload);
      setCurrentUser(updated);
      setProfileForm(prev => ({ ...prev, password: '' }));

      onUpdateProfile?.(updated);

      setSuccessMsg('User profile and display preferences updated successfully on Traccar.');
    } catch (err) {
      console.error('[Settings] Profile update failed:', err.message);
      setErrorMsg(err.message || 'Failed to update user profile on Traccar server.');
    } finally {
      setSaving(false);
    }
  };

  // Handle Save Server Defaults (PUT /api/server - Admin only)
  const handleSaveServer = async (e) => {
    e.preventDefault();
    if (!serverConfig?.id) return;
    if (!currentUser?.administrator) {
      setErrorMsg('Administrator privileges are required to update global server settings.');
      return;
    }

    setSaving(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      const payload = {
        ...serverConfig,
        map: serverForm.map || 'osm',
        latitude: parseFloat(serverForm.latitude) || 0,
        longitude: parseFloat(serverForm.longitude) || 0,
        zoom: parseInt(serverForm.zoom, 10) || 12,
        attributes: {
          ...(serverConfig.attributes || {}),
          speedUnit: serverForm.speedUnit,
          timezone: serverForm.timezone
        }
      };

      const updated = await traccarUpdateServer(payload);
      setServerConfig(updated);
      setSuccessMsg('Global Traccar server parameters and telemetry defaults saved successfully.');
    } catch (err) {
      console.error('[Settings] Server settings update failed:', err.message);
      setErrorMsg(err.message || 'Failed to update server configuration on Traccar.');
    } finally {
      setSaving(false);
    }
  };

  // Handle Save Alert Sound Preferences (PUT /api/users/{id})
  const handleSaveAlertPreferences = async (e) => {
    e.preventDefault();
    if (!currentUser?.id) return;

    setSaving(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      const payload = {
        ...currentUser,
        attributes: {
          ...(currentUser.attributes || {}),
          soundAlarms: soundAlarms.join(','),
          soundEvents: soundEvents.join(',')
        }
      };

      const updated = await traccarUpdateUserStrict(currentUser.id, payload);
      setCurrentUser(updated);
      setSuccessMsg('Audible alert rules and browser event preferences saved to your Traccar account.');
    } catch (err) {
      console.error('[Settings] Alert preferences update failed:', err.message);
      setErrorMsg(err.message || 'Failed to save alert preferences on Traccar server.');
    } finally {
      setSaving(false);
    }
  };

  const toggleAlarmSound = (key) => {
    setSoundAlarms(prev => (
      prev.includes(key) ? prev.filter(k => k !== key) : [...prev, key]
    ));
  };

  const toggleEventSound = (key) => {
    setSoundEvents(prev => (
      prev.includes(key) ? prev.filter(k => k !== key) : [...prev, key]
    ));
  };

  const inputCls = 'w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border dark:border-slate-800 focus:border-sky-500 focus:outline-none rounded-xl text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 transition-colors';

  return (
    <div className="space-y-6 text-sm max-w-5xl">
      {/* Title & Refresh Control */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">Settings</h2>
          <p className="text-slate-500 dark:text-slate-400 text-sm">
            Configure verified Traccar account settings, server telemetry defaults, and alert preferences.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={loadData}
          disabled={loading || saving}
          className="flex items-center gap-1.5"
          title="Reload settings from Traccar"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Reload
        </Button>
      </div>

      {/* Feedback Banners */}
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

      {errorMsg && (
        <div className="p-4 rounded-2xl border border-rose-200 dark:border-rose-900/40 bg-rose-50 dark:bg-rose-950/20 text-rose-600 dark:text-rose-400 flex items-center justify-between gap-4 text-xs">
          <div className="flex items-center gap-3">
            <AlertCircle className="w-5 h-5 shrink-0" />
            <div>
              <p className="font-semibold text-sm">API Operation Failed</p>
              <p className="text-xs opacity-90">{errorMsg}</p>
            </div>
          </div>
          <Button size="sm" variant="secondary" onClick={loadData}>
            Retry
          </Button>
        </div>
      )}

      {/* Main Grid: Navigation Sidebar & Content */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6 items-start">
        {/* Navigation Sidebar */}
        <div className="p-2.5 rounded-2xl border dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm flex flex-row md:flex-col gap-1 w-full overflow-x-auto">
          {[
            { id: 'profile', label: 'User Profile', icon: User, desc: 'Account & Units' },
            { id: 'telematics', label: 'Server & Telemetry', icon: Server, desc: 'Server Defaults' },
            { id: 'notifications', label: 'Alert Preferences', icon: Bell, desc: 'Audible & Events' }
          ].map(tab => {
            const Icon = tab.icon;
            const isActive = activeSubTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => {
                  setActiveSubTab(tab.id);
                  setErrorMsg(null);
                  setSuccessMsg(null);
                }}
                className={`w-full flex items-center gap-2.5 px-4 py-3 rounded-xl text-xs font-bold whitespace-nowrap transition-all text-left ${
                  isActive
                    ? 'bg-sky-500 text-white shadow-md shadow-sky-500/15'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <div>
                  <span className="block leading-tight">{tab.label}</span>
                  <span className={`text-[10px] font-normal block ${isActive ? 'text-sky-100' : 'text-slate-400'}`}>
                    {tab.desc}
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Content Box */}
        <div className="p-6 rounded-2xl border dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm md:col-span-3">
          {loading ? (
            <div className="flex flex-col items-center justify-center py-16 gap-3 text-slate-400">
              <Loader2 className="w-7 h-7 text-sky-500 animate-spin" />
              <p className="text-xs">Fetching verified settings from Traccar...</p>
            </div>
          ) : (
            <>
              {/* ============================================================== */}
              {/* 1. USER PROFILE TAB                                           */}
              {/* ============================================================== */}
              {activeSubTab === 'profile' && (
                <form onSubmit={handleSaveProfile} className="space-y-6">
                  {/* Account overview card */}
                  <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 p-4 rounded-xl bg-slate-50 dark:bg-slate-850/60 border dark:border-slate-800">
                    <div className="flex items-center gap-3.5">
                      <div className="w-12 h-12 rounded-xl bg-sky-500/10 dark:bg-sky-500/20 text-sky-600 dark:text-sky-400 border border-sky-500/30 flex items-center justify-center font-bold text-base shrink-0">
                        {(profileForm.name[0] || 'U').toUpperCase()}
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="font-bold text-base text-slate-900 dark:text-slate-100">
                            {currentUser?.name || 'User Account'}
                          </h3>
                          <Badge variant={currentUser?.administrator ? 'success' : 'default'}>
                            {currentUser?.administrator ? 'Administrator' : 'Standard User'}
                          </Badge>
                        </div>
                        <p className="text-xs text-slate-400 font-mono mt-0.5">
                          ID: #{currentUser?.id} • {currentUser?.email || 'No email registered'}
                        </p>
                      </div>
                    </div>
                    {currentUser?.readonly && (
                      <Badge variant="warning">Read-Only Account</Badge>
                    )}
                  </div>

                  {/* Account Fields Section */}
                  <div className="space-y-3.5">
                    <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                      Traccar Account Credentials
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                          Full Name *
                        </label>
                        <input
                          type="text"
                          className={inputCls}
                          value={profileForm.name}
                          onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })}
                          placeholder="e.g. John Doe"
                          required
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                          Email Address *
                        </label>
                        <input
                          type="email"
                          className={inputCls}
                          value={profileForm.email}
                          onChange={(e) => setProfileForm({ ...profileForm, email: e.target.value })}
                          placeholder="user@example.com"
                          required
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                          Contact Phone
                        </label>
                        <input
                          type="text"
                          className={inputCls}
                          value={profileForm.phone}
                          onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
                          placeholder="+1234567890"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                          New Password <span className="text-[11px] font-normal text-slate-400">(optional)</span>
                        </label>
                        <div className="relative">
                          <input
                            type={showPassword ? 'text' : 'password'}
                            className={`${inputCls} pr-10`}
                            value={profileForm.password}
                            onChange={(e) => setProfileForm({ ...profileForm, password: e.target.value })}
                            placeholder="Leave blank to keep unchanged"
                            autoComplete="new-password"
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
                      </div>
                    </div>
                  </div>

                  {/* User Display Units & Preferences */}
                  <div className="space-y-3.5 pt-4 border-t dark:border-slate-800">
                    <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                      User Measurement Units & Map Preferences
                    </h4>
                    <p className="text-xs text-slate-400">
                      Saved directly in your Traccar user profile attributes.
                    </p>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                          Speed Unit
                        </label>
                        <select
                          className={inputCls}
                          value={profileForm.speedUnit}
                          onChange={(e) => setProfileForm({ ...profileForm, speedUnit: e.target.value })}
                        >
                          {SPEED_UNITS.map(u => (
                            <option key={u.value} value={u.value}>{u.label}</option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                          Distance Unit
                        </label>
                        <select
                          className={inputCls}
                          value={profileForm.distanceUnit}
                          onChange={(e) => setProfileForm({ ...profileForm, distanceUnit: e.target.value })}
                        >
                          {DISTANCE_UNITS.map(u => (
                            <option key={u.value} value={u.value}>{u.label}</option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                          Timezone
                        </label>
                        <select
                          className={inputCls}
                          value={profileForm.timezone}
                          onChange={(e) => setProfileForm({ ...profileForm, timezone: e.target.value })}
                        >
                          {COMMON_TIMEZONES.map(tz => (
                            <option key={tz} value={tz}>{tz}</option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                          Coordinate Display Format
                        </label>
                        <select
                          className={inputCls}
                          value={profileForm.coordinateFormat}
                          onChange={(e) => setProfileForm({ ...profileForm, coordinateFormat: e.target.value })}
                        >
                          {COORD_FORMATS.map(f => (
                            <option key={f.value} value={f.value}>{f.label}</option>
                          ))}
                        </select>
                      </div>

                      <div className="sm:col-span-2">
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                          Preferred Map Layer
                        </label>
                        <select
                          className={inputCls}
                          value={profileForm.map}
                          onChange={(e) => setProfileForm({ ...profileForm, map: e.target.value })}
                        >
                          {MAP_STYLES.map(m => (
                            <option key={m.value} value={m.value}>{m.label}</option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>

                  {/* Frontend-Only Preferences (Separated) */}
                  <div className="space-y-3.5 pt-4 border-t dark:border-slate-800">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                        FleetFlow Frontend Preferences
                      </h4>
                      <span className="text-[10px] text-slate-400 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded font-mono">
                        Saved locally in browser
                      </span>
                    </div>

                    <div className="max-w-xs">
                      {/* Dark mode toggle */}
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                          Theme Mode
                        </label>
                        <button
                          type="button"
                          onClick={() => setDarkMode(!darkMode)}
                          className="w-full px-3.5 py-2.5 border dark:border-slate-800 rounded-xl font-bold flex items-center justify-between hover:bg-slate-50 dark:hover:bg-slate-800/80 text-slate-700 dark:text-slate-300 transition-colors"
                        >
                          <span className="flex items-center gap-2">
                            {darkMode ? <Moon className="w-4 h-4 text-amber-500" /> : <Sun className="w-4 h-4 text-amber-500" />}
                            {darkMode ? 'Dark Theme' : 'Light Theme'}
                          </span>
                          <span className="text-xs text-sky-500">Toggle</span>
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Submit Button */}
                  <div className="pt-4 border-t dark:border-slate-800 flex justify-end">
                    <Button
                      type="submit"
                      loading={saving}
                      className="flex items-center gap-2"
                    >
                      <Save className="w-4 h-4" />
                      Save Account Changes
                    </Button>
                  </div>
                </form>
              )}

              {/* ============================================================== */}
              {/* 2. SERVER & TELEMETRY DEFAULTS TAB                             */}
              {/* ============================================================== */}
              {activeSubTab === 'telematics' && (
                <form onSubmit={handleSaveServer} className="space-y-6">
                  <div>
                    <h3 className="font-bold text-sm tracking-tight text-slate-900 dark:text-slate-100">
                      Traccar Server & Global Telemetry Defaults
                    </h3>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Server-wide configuration and baseline parameters fetched from <code className="font-mono text-sky-500">GET /api/server</code>.
                    </p>
                  </div>

                  {/* Server status chips */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="p-3 bg-slate-50 dark:bg-slate-850 border dark:border-slate-800 rounded-xl">
                      <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider block">Traccar Version</span>
                      <span className="font-bold font-mono text-slate-900 dark:text-slate-100">{serverConfig?.version || 'Unknown'}</span>
                    </div>
                    <div className="p-3 bg-slate-50 dark:bg-slate-850 border dark:border-slate-800 rounded-xl">
                      <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider block">Geocoder</span>
                      <Badge variant={serverConfig?.geocoderEnabled ? 'success' : 'default'} className="mt-0.5">
                        {serverConfig?.geocoderEnabled ? 'Active' : 'Disabled'}
                      </Badge>
                    </div>
                    <div className="p-3 bg-slate-50 dark:bg-slate-850 border dark:border-slate-800 rounded-xl">
                      <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider block">Email Gateway</span>
                      <Badge variant={serverConfig?.emailEnabled ? 'success' : 'default'} className="mt-0.5">
                        {serverConfig?.emailEnabled ? 'Configured' : 'Offline'}
                      </Badge>
                    </div>
                    <div className="p-3 bg-slate-50 dark:bg-slate-850 border dark:border-slate-800 rounded-xl">
                      <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider block">SMS Gateway</span>
                      <Badge variant={serverConfig?.textEnabled ? 'success' : 'default'} className="mt-0.5">
                        {serverConfig?.textEnabled ? 'Configured' : 'Offline'}
                      </Badge>
                    </div>
                  </div>

                  {/* Guidance notice */}
                  <div className="p-3.5 bg-sky-50/70 dark:bg-sky-950/30 border border-sky-100 dark:border-sky-900/40 rounded-xl text-xs text-sky-800 dark:text-sky-300 flex items-start gap-2.5">
                    <ShieldCheck className="w-4 h-4 shrink-0 text-sky-500 mt-0.5" />
                    <p className="leading-relaxed">
                      <strong>Telemetry Scoping:</strong> Vehicle-specific speed limits and perimeter triggers are assigned directly to individual devices (<code className="font-mono text-sky-600 dark:text-sky-400">device.attributes.speedLimit</code>) and geofences. Below are the verified server-level baseline defaults.
                    </p>
                  </div>

                  {/* Server form fields */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                        Global Speed Unit (attributes.speedUnit)
                      </label>
                      <select
                        disabled={!currentUser?.administrator}
                        className={inputCls}
                        value={serverForm.speedUnit}
                        onChange={(e) => setServerForm({ ...serverForm, speedUnit: e.target.value })}
                      >
                        {SPEED_UNITS.map(u => (
                          <option key={u.value} value={u.value}>{u.label}</option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                        Server Timezone (attributes.timezone)
                      </label>
                      <select
                        disabled={!currentUser?.administrator}
                        className={inputCls}
                        value={serverForm.timezone}
                        onChange={(e) => setServerForm({ ...serverForm, timezone: e.target.value })}
                      >
                        {COMMON_TIMEZONES.map(tz => (
                          <option key={tz} value={tz}>{tz}</option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                        Default Map Provider (map)
                      </label>
                      <select
                        disabled={!currentUser?.administrator}
                        className={inputCls}
                        value={serverForm.map}
                        onChange={(e) => setServerForm({ ...serverForm, map: e.target.value })}
                      >
                        {MAP_STYLES.filter(m => m.value).map(m => (
                          <option key={m.value} value={m.value}>{m.label}</option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                        Default Zoom Level (zoom)
                      </label>
                      <input
                        type="number"
                        min="1"
                        max="20"
                        disabled={!currentUser?.administrator}
                        className={inputCls}
                        value={serverForm.zoom}
                        onChange={(e) => setServerForm({ ...serverForm, zoom: parseInt(e.target.value, 10) || 12 })}
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                        Default Center Latitude (latitude)
                      </label>
                      <input
                        type="number"
                        step="0.000001"
                        disabled={!currentUser?.administrator}
                        className={inputCls}
                        value={serverForm.latitude}
                        onChange={(e) => setServerForm({ ...serverForm, latitude: e.target.value })}
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                        Default Center Longitude (longitude)
                      </label>
                      <input
                        type="number"
                        step="0.000001"
                        disabled={!currentUser?.administrator}
                        className={inputCls}
                        value={serverForm.longitude}
                        onChange={(e) => setServerForm({ ...serverForm, longitude: e.target.value })}
                      />
                    </div>
                  </div>

                  {/* Save button (Admin only) */}
                  <div className="pt-4 border-t dark:border-slate-800 flex items-center justify-between">
                    <span className="text-xs text-slate-400">
                      {currentUser?.administrator
                        ? 'Applying changes saves to Traccar via PUT /api/server.'
                        : 'Only system administrators can modify server-level configuration.'}
                    </span>
                    {currentUser?.administrator && (
                      <Button
                        type="submit"
                        loading={saving}
                        className="flex items-center gap-2"
                      >
                        <Save className="w-4 h-4" />
                        Save Server Defaults
                      </Button>
                    )}
                  </div>
                </form>
              )}

              {/* ============================================================== */}
              {/* 3. ALERT PREFERENCES TAB                                      */}
              {/* ============================================================== */}
              {activeSubTab === 'notifications' && (
                <form onSubmit={handleSaveAlertPreferences} className="space-y-6">
                  <div>
                    <h3 className="font-bold text-sm tracking-tight text-slate-900 dark:text-slate-100">
                      Audible Alert Rules & Delivery Channels
                    </h3>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Configure audible alarms and real-time browser alerts stored in your Traccar account attributes (<code className="font-mono text-sky-500">soundAlarms</code> & <code className="font-mono text-sky-500">soundEvents</code>).
                    </p>
                  </div>

                  {/* Sound Alarms Section */}
                  <div className="space-y-3">
                    <div className="flex items-center gap-2">
                      <Volume2 className="w-4 h-4 text-sky-500" />
                      <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                        Audible Telemetry Alarms (soundAlarms)
                      </h4>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {SOUND_ALARM_OPTIONS.map(alarm => {
                        const isChecked = soundAlarms.includes(alarm.key);
                        return (
                          <label
                            key={alarm.key}
                            className={`flex items-center gap-3 p-3 rounded-xl border cursor-pointer transition-colors ${
                              isChecked
                                ? 'bg-sky-50/60 dark:bg-sky-950/30 border-sky-200 dark:border-sky-800/80 text-sky-900 dark:text-sky-200'
                                : 'bg-slate-50/50 dark:bg-slate-850/40 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => toggleAlarmSound(alarm.key)}
                              className="w-4 h-4 rounded text-sky-500 focus:ring-sky-500"
                            />
                            <span className="font-medium text-xs">{alarm.label}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>

                  {/* Sound Events Section */}
                  <div className="space-y-3 pt-3 border-t dark:border-slate-800">
                    <div className="flex items-center gap-2">
                      <ShieldAlert className="w-4 h-4 text-emerald-500" />
                      <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                        Perimeter Events (soundEvents)
                      </h4>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {SOUND_EVENT_OPTIONS.map(evt => {
                        const isChecked = soundEvents.includes(evt.key);
                        return (
                          <label
                            key={evt.key}
                            className={`flex items-center gap-3 p-3 rounded-xl border cursor-pointer transition-colors ${
                              isChecked
                                ? 'bg-emerald-50/60 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/80 text-emerald-900 dark:text-emerald-200'
                                : 'bg-slate-50/50 dark:bg-slate-850/40 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => toggleEventSound(evt.key)}
                              className="w-4 h-4 rounded text-emerald-500 focus:ring-emerald-500"
                            />
                            <span className="font-medium text-xs">{evt.label}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>

                  {/* Active Server Notifications Overview */}
                  <div className="space-y-3 pt-3 border-t dark:border-slate-800">
                    <div>
                      <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                        Active Server Notification Rules
                      </h4>
                      <p className="text-[11px] text-slate-400">
                        {notificationsList.length} notification rule(s) registered on Traccar
                      </p>
                    </div>

                    {notificationsList.length === 0 ? (
                      <p className="text-xs text-slate-400 italic">No notification definitions found on Traccar.</p>
                    ) : (
                      <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                        {notificationsList.slice(0, 5).map(n => (
                          <div
                            key={n.id}
                            className="p-2.5 rounded-lg border dark:border-slate-800 bg-slate-50/60 dark:bg-slate-850/40 flex items-center justify-between text-xs"
                          >
                            <div>
                              <span className="font-semibold text-slate-800 dark:text-slate-200 block">
                                {n.description || n.type}
                              </span>
                              <span className="text-[10px] text-slate-400 font-mono">
                                Type: {n.type} • Channels: {n.notificators || 'web'}
                              </span>
                            </div>
                            <Badge variant={n.always ? 'info' : 'default'}>
                              {n.always ? 'All Devices' : 'Filtered'}
                            </Badge>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Submit Button */}
                  <div className="pt-4 border-t dark:border-slate-800 flex justify-end">
                    <Button
                      type="submit"
                      loading={saving}
                      className="flex items-center gap-2"
                    >
                      <Save className="w-4 h-4" />
                      Save Alert Preferences
                    </Button>
                  </div>
                </form>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
