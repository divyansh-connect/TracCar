import React, { useState, useEffect } from 'react';
import {
  BellRing,
  Search,
  Plus,
  Edit2,
  Trash2,
  Code,
  Globe,
  Mail,
  SmartphoneNfc,
  Terminal,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  RefreshCw
} from 'lucide-react';
import Button from '../components/ui/Button';
import Badge from '../components/ui/Badge';
import Modal from '../components/ui/Modal';
import Input from '../components/ui/Input';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import {
  traccarGetNotifications,
  traccarCreateNotification,
  traccarUpdateNotification,
  traccarDeleteNotification,
  traccarGetCalendars,
  traccarGetCommands
} from '../api';

const EVENT_TYPES = [
  { id: 'deviceOnline', label: 'Device Online' },
  { id: 'deviceOffline', label: 'Device Offline' },
  { id: 'deviceMoving', label: 'Device Moving' },
  { id: 'deviceStopped', label: 'Device Stopped' },
  { id: 'geofenceEntered', label: 'Geofence Entered' },
  { id: 'geofenceExited', label: 'Geofence Exited' },
  { id: 'commandResult', label: 'Command Execution Result' },
  { id: 'alarm', label: 'SOS / Alarm Triggered' },
  { id: 'maintenance', label: 'Maintenance Due' },
  { id: 'fuelDrop', label: 'Fuel Drop / Theft Alert' },
  { id: 'fuelIncrease', label: 'Fuel Refill Alert' }
];

export default function NotificationConfig() {
  const [notifications, setNotifications] = useState([]);
  const [calendars, setCalendars] = useState([]);
  const [commands, setCommands] = useState([]);

  const [searchTerm, setSearchTerm] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [actionSuccess, setActionSuccess] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Modals
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [selectedNotif, setSelectedNotif] = useState(null);

  // Form State
  const [formData, setFormData] = useState({
    type: 'alarm',
    always: true,
    web: true,
    mail: true,
    sms: false,
    notificators: 'web, mail',
    calendarId: 0,
    commandId: 0,
    attributes: '{\n}'
  });
  const [formErrors, setFormErrors] = useState({});

  const fetchData = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [notifsData, calsData, cmdsData] = await Promise.all([
        traccarGetNotifications().catch(() => []),
        traccarGetCalendars().catch(() => []),
        traccarGetCommands().catch(() => [])
      ]);
      setNotifications(Array.isArray(notifsData) ? notifsData : []);
      setCalendars(Array.isArray(calsData) ? calsData : []);
      setCommands(Array.isArray(cmdsData) ? cmdsData : []);
    } catch (err) {
      console.error('[NotificationConfig API Error]:', err.message);
      setError(err.message || 'Failed to load notifications from Traccar API.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const filteredNotifs = notifications.filter(n => {
    const typeStr = n.type || '';
    return typeStr.toLowerCase().includes(searchTerm.toLowerCase());
  });

  const handleOpenAdd = () => {
    setFormData({
      type: 'alarm',
      always: true,
      web: true,
      mail: true,
      sms: false,
      notificators: 'web, mail',
      calendarId: 0,
      commandId: 0,
      attributes: '{\n}'
    });
    setFormErrors({});
    setIsAddOpen(true);
  };

  const handleOpenEdit = (notif) => {
    setSelectedNotif(notif);
    const notifsStr = Array.isArray(notif.notificators)
      ? notif.notificators.join(', ')
      : (notif.notificators || 'web');

    setFormData({
      type: notif.type || 'alarm',
      always: Boolean(notif.always),
      web: Boolean(notif.web),
      mail: Boolean(notif.mail),
      sms: Boolean(notif.sms),
      notificators: notifsStr,
      calendarId: typeof notif.calendarId === 'number' ? notif.calendarId : 0,
      commandId: typeof notif.commandId === 'number' ? notif.commandId : 0,
      attributes: notif.attributes ? JSON.stringify(notif.attributes, null, 2) : '{}'
    });
    setFormErrors({});
    setIsEditOpen(true);
  };

  const handleOpenDelete = (notif) => {
    setSelectedNotif(notif);
    setIsDeleteOpen(true);
  };

  const validateForm = () => {
    const errors = {};
    if (!formData.type) errors.type = 'Event Type is required';
    if (formData.attributes && formData.attributes.trim()) {
      try {
        JSON.parse(formData.attributes);
      } catch (e) {
        errors.attributes = 'Invalid JSON: ' + e.message;
      }
    }
    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSaveAdd = async () => {
    if (!validateForm()) return;
    setIsSubmitting(true);
    setError(null);
    try {
      let parsedAttrs = {};
      if (formData.attributes && formData.attributes.trim()) {
        parsedAttrs = JSON.parse(formData.attributes);
      }

      const notifsFormatted = formData.notificators
        .split(',')
        .map(s => s.trim())
        .filter(Boolean)
        .join(',');

      const payload = {
        type: formData.type,
        always: Boolean(formData.always),
        web: Boolean(formData.web),
        mail: Boolean(formData.mail),
        sms: Boolean(formData.sms),
        notificators: notifsFormatted || 'web',
        calendarId: Number(formData.calendarId) || 0,
        commandId: Number(formData.commandId) || 0,
        attributes: parsedAttrs
      };

      await traccarCreateNotification(payload);
      setActionSuccess(`Notification rule for "${formData.type}" created successfully.`);
      setIsAddOpen(false);
      await fetchData();
    } catch (err) {
      setFormErrors({ submit: err.message || 'Failed to create notification rule' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSaveEdit = async () => {
    if (!validateForm()) return;
    setIsSubmitting(true);
    setError(null);
    try {
      let parsedAttrs = {};
      if (formData.attributes && formData.attributes.trim()) {
        parsedAttrs = JSON.parse(formData.attributes);
      }

      const notifsFormatted = formData.notificators
        .split(',')
        .map(s => s.trim())
        .filter(Boolean)
        .join(',');

      const payload = {
        id: Number(selectedNotif.id),
        type: formData.type,
        always: Boolean(formData.always),
        web: Boolean(formData.web),
        mail: Boolean(formData.mail),
        sms: Boolean(formData.sms),
        notificators: notifsFormatted || 'web',
        calendarId: Number(formData.calendarId) || 0,
        commandId: Number(formData.commandId) || 0,
        attributes: parsedAttrs
      };

      await traccarUpdateNotification(selectedNotif.id, payload);
      setActionSuccess(`Notification rule updated successfully.`);
      setIsEditOpen(false);
      await fetchData();
    } catch (err) {
      setFormErrors({ submit: err.message || 'Failed to update notification rule' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    setIsSubmitting(true);
    setError(null);
    try {
      await traccarDeleteNotification(selectedNotif.id);
      setActionSuccess(`Notification rule deleted successfully.`);
      setIsDeleteOpen(false);
      await fetchData();
    } catch (err) {
      setError(`Failed to delete notification rule: ${err.message}`);
      setIsDeleteOpen(false);
    } finally {
      setIsSubmitting(false);
    }
  };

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
          <Button variant="secondary" size="sm" onClick={fetchData}>Retry</Button>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <div className="p-2 bg-sky-500/10 text-sky-500 rounded-xl">
            <BellRing className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">Notification Configuration</h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">Configure event dispatch channels, schedule links, and automated command triggers in Traccar</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={fetchData} disabled={isLoading} className="flex items-center gap-1.5">
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
          <Button variant="primary" size="md" onClick={handleOpenAdd} className="flex items-center gap-2">
            <Plus className="w-4 h-4" />
            Add Notification Rule
          </Button>
        </div>
      </div>

      {/* Search Bar */}
      <div className="flex items-center justify-between gap-4 bg-white dark:bg-slate-900 p-4 rounded-2xl border dark:border-slate-800 shadow-sm">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 absolute left-3.5 top-3 text-slate-400" />
          <input
            type="text"
            placeholder="Search notification rules..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-4 py-2 bg-slate-50 dark:bg-slate-800 border dark:border-slate-700/60 rounded-xl text-xs focus:outline-none text-slate-800 dark:text-slate-200"
          />
        </div>
        <span className="text-xs text-slate-400">Total Rules: <strong className="text-slate-700 dark:text-slate-200">{filteredNotifs.length}</strong></span>
      </div>

      {/* Rules Table */}
      {isLoading ? (
        <div className="bg-white dark:bg-slate-900 border dark:border-slate-800 rounded-2xl p-12 text-center space-y-3">
          <Loader2 className="w-8 h-8 animate-spin mx-auto text-sky-500" />
          <p className="text-xs font-semibold text-slate-400">Loading Notification Rules from Traccar API...</p>
        </div>
      ) : filteredNotifs.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border dark:border-slate-800 rounded-2xl p-12 text-center space-y-3">
          <BellRing className="w-12 h-12 text-slate-300 dark:text-slate-700 mx-auto" />
          <h3 className="text-sm font-bold text-slate-700 dark:text-slate-300">No Notification Rules Configured</h3>
          <p className="text-xs text-slate-400">Add event notification channels to receive alerts.</p>
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 border dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                  <th className="py-3.5 px-4">Event Type</th>
                  <th className="py-3.5 px-4">Active Schedule</th>
                  <th className="py-3.5 px-4">Enabled Channels</th>
                  <th className="py-3.5 px-4">Notificators</th>
                  <th className="py-3.5 px-4">Auto-Command</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y dark:divide-slate-800 text-xs">
                {filteredNotifs.map(rule => {
                  const typeObj = EVENT_TYPES.find(t => t.id === rule.type);
                  const typeLabel = typeObj ? typeObj.label : rule.type;
                  const calObj = calendars.find(c => c.id === rule.calendarId);
                  const calName = calObj ? calObj.name : rule.calendarId > 0 ? `Calendar #${rule.calendarId}` : 'Always Active';
                  const cmdObj = commands.find(cm => cm.id === rule.commandId);
                  const cmdName = cmdObj ? cmdObj.description : rule.commandId > 0 ? `Command #${rule.commandId}` : 'None';

                  const notificatorsList = typeof rule.notificators === 'string'
                    ? rule.notificators.split(',').map(s=>s.trim()).filter(Boolean)
                    : (Array.isArray(rule.notificators) ? rule.notificators : []);

                  return (
                    <tr key={rule.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30 transition-colors">
                      <td className="py-3.5 px-4 font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                        <BellRing className="w-4 h-4 text-sky-500 shrink-0" />
                        <div>
                          <p>{typeLabel}</p>
                          <code className="text-[10px] font-mono text-slate-400">{rule.type}</code>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-slate-600 dark:text-slate-300">
                        <Badge variant={rule.always ? 'info' : 'warning'}>
                          {rule.always ? 'Always Active' : calName}
                        </Badge>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2">
                          <span className={`inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded ${rule.web ? 'bg-sky-50 dark:bg-sky-950/30 text-sky-500' : 'bg-slate-100 dark:bg-slate-800 text-slate-400 opacity-50'}`}>
                            <Globe className="w-3 h-3" /> Web
                          </span>
                          <span className={`inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded ${rule.mail ? 'bg-emerald-50 dark:bg-emerald-950/30 text-emerald-500' : 'bg-slate-100 dark:bg-slate-800 text-slate-400 opacity-50'}`}>
                            <Mail className="w-3 h-3" /> Mail
                          </span>
                          <span className={`inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded ${rule.sms ? 'bg-rose-50 dark:bg-rose-950/30 text-rose-500' : 'bg-slate-100 dark:bg-slate-800 text-slate-400 opacity-50'}`}>
                            <SmartphoneNfc className="w-3 h-3" /> SMS
                          </span>
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex gap-1 flex-wrap">
                          {notificatorsList.map((n, i) => (
                            <span key={i} className="text-[10px] font-mono px-1.5 py-0.5 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 rounded">
                              {n}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 font-medium text-slate-600 dark:text-slate-300">
                        {rule.commandId > 0 ? (
                          <span className="text-amber-500 flex items-center gap-1 font-bold">
                            <Terminal className="w-3.5 h-3.5" />
                            {cmdName}
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => handleOpenEdit(rule)}
                            className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg text-slate-500 hover:text-sky-500 transition-colors"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleOpenDelete(rule)}
                            className="p-1.5 hover:bg-red-50 dark:hover:bg-red-950/20 rounded-lg text-slate-500 hover:text-red-500 transition-colors"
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

      {/* Modal Add */}
      <Modal
        isOpen={isAddOpen}
        onClose={() => !isSubmitting && setIsAddOpen(false)}
        title="Add Notification Rule"
        footer={
          <>
            <Button variant="secondary" onClick={() => setIsAddOpen(false)} disabled={isSubmitting}>Cancel</Button>
            <Button variant="primary" onClick={handleSaveAdd} loading={isSubmitting}>Save Rule</Button>
          </>
        }
      >
        <div className="space-y-4">
          {formErrors.submit && (
            <div className="p-3 bg-red-50 dark:bg-red-950/20 text-red-500 rounded-xl text-xs font-medium">
              {formErrors.submit}
            </div>
          )}

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider">Event Type *</label>
            <select
              value={formData.type}
              onChange={(e) => setFormData({ ...formData, type: e.target.value })}
              className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border rounded-xl text-sm"
            >
              {EVENT_TYPES.map(et => (
                <option key={et.id} value={et.id}>{et.label} ({et.id})</option>
              ))}
            </select>
          </div>

          <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl space-y-3">
            <span className="block text-xs font-semibold text-slate-400 uppercase tracking-wider">Delivery Channels</span>
            <div className="grid grid-cols-3 gap-3">
              <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
                <input
                  type="checkbox"
                  checked={formData.web}
                  onChange={(e) => setFormData({ ...formData, web: e.target.checked })}
                  className="w-4 h-4 text-sky-500 rounded"
                />
                Web App
              </label>
              <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
                <input
                  type="checkbox"
                  checked={formData.mail}
                  onChange={(e) => setFormData({ ...formData, mail: e.target.checked })}
                  className="w-4 h-4 text-emerald-500 rounded"
                />
                Email
              </label>
              <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
                <input
                  type="checkbox"
                  checked={formData.sms}
                  onChange={(e) => setFormData({ ...formData, sms: e.target.checked })}
                  className="w-4 h-4 text-rose-500 rounded"
                />
                SMS
              </label>
            </div>
          </div>

          <Input
            label="Notificators (comma separated string)"
            placeholder="web, mail, sms"
            value={formData.notificators}
            onChange={(e) => setFormData({ ...formData, notificators: e.target.value })}
          />

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider">Calendar Schedule</label>
              <select
                value={formData.calendarId}
                onChange={(e) => setFormData({ ...formData, calendarId: Number(e.target.value) })}
                className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border rounded-xl text-xs"
              >
                <option value={0}>0 — Always Active (24/7)</option>
                {calendars.map(c => (
                  <option key={c.id} value={c.id}>{c.name} (#{c.id})</option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider">Trigger Command</label>
              <select
                value={formData.commandId}
                onChange={(e) => setFormData({ ...formData, commandId: Number(e.target.value) })}
                className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border rounded-xl text-xs"
              >
                <option value={0}>0 — None</option>
                {commands.map(cm => (
                  <option key={cm.id} value={cm.id}>{cm.description} (#{cm.id})</option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider">Attributes (JSON)</label>
            <textarea
              rows={3}
              value={formData.attributes}
              onChange={(e) => setFormData({ ...formData, attributes: e.target.value })}
              className="w-full p-3 font-mono text-xs bg-slate-950 text-sky-300 border border-slate-800 rounded-xl"
            />
          </div>
        </div>
      </Modal>

      {/* Modal Edit */}
      <Modal
        isOpen={isEditOpen}
        onClose={() => !isSubmitting && setIsEditOpen(false)}
        title={`Edit Notification Rule — #${selectedNotif?.id || ''}`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setIsEditOpen(false)} disabled={isSubmitting}>Cancel</Button>
            <Button variant="primary" onClick={handleSaveEdit} loading={isSubmitting}>Update Rule</Button>
          </>
        }
      >
        <div className="space-y-4">
          {formErrors.submit && (
            <div className="p-3 bg-red-50 dark:bg-red-950/20 text-red-500 rounded-xl text-xs font-medium">
              {formErrors.submit}
            </div>
          )}

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider">Event Type</label>
            <select
              value={formData.type}
              onChange={(e) => setFormData({ ...formData, type: e.target.value })}
              className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border rounded-xl text-sm"
            >
              {EVENT_TYPES.map(et => (
                <option key={et.id} value={et.id}>{et.label}</option>
              ))}
            </select>
          </div>
          <div className="p-3 bg-slate-50 dark:bg-slate-800 rounded-xl flex items-center justify-between text-xs font-bold">
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input type="checkbox" checked={formData.web} onChange={e=>setFormData({...formData, web: e.target.checked})} className="w-4 h-4 text-sky-500 rounded" />
              Web
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input type="checkbox" checked={formData.mail} onChange={e=>setFormData({...formData, mail: e.target.checked})} className="w-4 h-4 text-emerald-500 rounded" />
              Mail
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input type="checkbox" checked={formData.sms} onChange={e=>setFormData({...formData, sms: e.target.checked})} className="w-4 h-4 text-rose-500 rounded" />
              SMS
            </label>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        isOpen={isDeleteOpen}
        onClose={() => setIsDeleteOpen(false)}
        onConfirm={handleConfirmDelete}
        title="Delete Notification Rule?"
        message={`Are you sure you want to remove notification rule #${selectedNotif?.id}?`}
        loading={isSubmitting}
      />
    </div>
  );
}
