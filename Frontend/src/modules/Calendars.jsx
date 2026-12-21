import React, { useState, useEffect } from 'react';
import {
  Calendar as CalendarIcon,
  Search,
  Plus,
  Edit2,
  Trash2,
  Code,
  Clock,
  Globe,
  SlidersHorizontal,
  FileCode,
  Loader2,
  AlertTriangle,
  CheckCircle2,
  RefreshCw
} from 'lucide-react';
import Button from '../components/ui/Button';
import Badge from '../components/ui/Badge';
import Modal from '../components/ui/Modal';
import Input from '../components/ui/Input';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import {
  traccarGetCalendars,
  traccarCreateCalendar,
  traccarUpdateCalendar,
  traccarDeleteCalendar
} from '../api';

const DEFAULT_ICS_TEMPLATE = `BEGIN:VCALENDAR
VERSION:2.0
PRODID:-//Traccar//NONSGML Traccar//EN
BEGIN:VEVENT
SUMMARY:Working Hours Schedule
DTSTART;TZID=UTC:20260101T080000
DTEND;TZID=UTC:20260101T170000
RRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR
END:VEVENT
END:VCALENDAR`;

export default function Calendars() {
  const [calendars, setCalendars] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [actionSuccess, setActionSuccess] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Modal Dialogs
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [selectedCalendar, setSelectedCalendar] = useState(null);

  // Form State
  const [formData, setFormData] = useState({
    name: '',
    data: DEFAULT_ICS_TEMPLATE,
    attributes: '{\n}'
  });
  const [formErrors, setFormErrors] = useState({});

  const fetchCalendars = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await traccarGetCalendars();
      setCalendars(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('[Calendars API Error]:', err.message);
      setError(err.message || 'Failed to load calendars from Traccar API.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchCalendars();
  }, []);

  const filteredCalendars = calendars.filter(c =>
    (c.name || '').toLowerCase().includes(searchTerm.toLowerCase())
  );

  const handleOpenAdd = () => {
    setFormData({
      name: '',
      data: DEFAULT_ICS_TEMPLATE,
      attributes: '{\n}'
    });
    setFormErrors({});
    setIsAddModalOpen(true);
  };

  const handleOpenEdit = (cal) => {
    setSelectedCalendar(cal);
    setFormData({
      name: cal.name || '',
      data: cal.data || DEFAULT_ICS_TEMPLATE,
      attributes: cal.attributes ? JSON.stringify(cal.attributes, null, 2) : '{}'
    });
    setFormErrors({});
    setIsEditModalOpen(true);
  };

  const handleOpenDelete = (cal) => {
    setSelectedCalendar(cal);
    setIsDeleteModalOpen(true);
  };

  const validateForm = () => {
    const errors = {};
    if (!formData.name || !formData.name.trim()) {
      errors.name = 'Calendar Name is required';
    }
    if (!formData.data || !formData.data.trim()) {
      errors.data = 'Raw iCalendar (.ics) content is required';
    } else if (!formData.data.includes('BEGIN:VCALENDAR') || !formData.data.includes('END:VCALENDAR')) {
      errors.data = 'Data must be a valid iCalendar string starting with BEGIN:VCALENDAR and ending with END:VCALENDAR';
    }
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

      const payload = {
        name: formData.name.trim(),
        data: formData.data.trim(),
        attributes: parsedAttrs
      };

      await traccarCreateCalendar(payload);
      setActionSuccess(`Calendar "${formData.name}" created successfully.`);
      setIsAddModalOpen(false);
      await fetchCalendars();
    } catch (err) {
      setFormErrors({ submit: err.message || 'Failed to create calendar' });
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

      const payload = {
        id: Number(selectedCalendar.id),
        name: formData.name.trim(),
        data: formData.data.trim(),
        attributes: parsedAttrs
      };

      await traccarUpdateCalendar(selectedCalendar.id, payload);
      setActionSuccess(`Calendar "${formData.name}" updated successfully.`);
      setIsEditModalOpen(false);
      await fetchCalendars();
    } catch (err) {
      setFormErrors({ submit: err.message || 'Failed to update calendar' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    setIsSubmitting(true);
    setError(null);
    try {
      await traccarDeleteCalendar(selectedCalendar.id);
      setActionSuccess(`Calendar "${selectedCalendar.name}" deleted successfully.`);
      setIsDeleteModalOpen(false);
      await fetchCalendars();
    } catch (err) {
      setError(`Failed to delete calendar: ${err.message}`);
      setIsDeleteModalOpen(false);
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
          <Button variant="secondary" size="sm" onClick={fetchCalendars}>Retry</Button>
        </div>
      )}

      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <div className="p-2 bg-sky-500/10 text-sky-500 rounded-xl">
            <CalendarIcon className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">Calendars & Schedules</h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">Define working hours and iCalendar (ICS) event schedules for Traccar notifications</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={fetchCalendars} disabled={isLoading} className="flex items-center gap-1.5">
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
          <Button variant="primary" size="md" onClick={handleOpenAdd} className="flex items-center gap-2">
            <Plus className="w-4 h-4" />
            Add Calendar
          </Button>
        </div>
      </div>

      {/* Search Bar */}
      <div className="flex items-center justify-between gap-4 bg-white dark:bg-slate-900 p-4 rounded-2xl border dark:border-slate-800 shadow-sm">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 absolute left-3.5 top-3 text-slate-400" />
          <input
            type="text"
            placeholder="Search calendars..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-4 py-2 bg-slate-50 dark:bg-slate-800 border dark:border-slate-700/60 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-sky-500/20 text-slate-800 dark:text-slate-200"
          />
        </div>
        <span className="text-xs text-slate-400">Total: <strong className="text-slate-700 dark:text-slate-200">{filteredCalendars.length}</strong></span>
      </div>

      {/* Calendars List Table */}
      {isLoading ? (
        <div className="bg-white dark:bg-slate-900 border dark:border-slate-800 rounded-2xl p-12 text-center space-y-3">
          <Loader2 className="w-8 h-8 animate-spin mx-auto text-sky-500" />
          <p className="text-xs font-semibold text-slate-400">Loading Calendars from Traccar API...</p>
        </div>
      ) : filteredCalendars.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border dark:border-slate-800 rounded-2xl p-12 text-center space-y-3">
          <CalendarIcon className="w-12 h-12 text-slate-300 dark:text-slate-700 mx-auto" />
          <h3 className="text-sm font-bold text-slate-700 dark:text-slate-300">No Calendars Found</h3>
          <p className="text-xs text-slate-400">Create your first working schedule or holiday calendar.</p>
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 border dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                  <th className="py-3.5 px-4">ID</th>
                  <th className="py-3.5 px-4">Calendar Name</th>
                  <th className="py-3.5 px-4">iCalendar (.ics) Data Length</th>
                  <th className="py-3.5 px-4">Attributes</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y dark:divide-slate-800 text-xs">
                {filteredCalendars.map(cal => (
                  <tr key={cal.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30 transition-colors">
                    <td className="py-3.5 px-4 font-mono font-bold text-slate-400">#{cal.id}</td>
                    <td className="py-3.5 px-4 font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                      <CalendarIcon className="w-4 h-4 text-sky-500 shrink-0" />
                      {cal.name}
                    </td>
                    <td className="py-3.5 px-4 text-slate-600 dark:text-slate-300 font-mono text-[11px]">
                      <span className="inline-flex items-center gap-1.5 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded">
                        <FileCode className="w-3.5 h-3.5 text-emerald-500" />
                        {cal.data ? `${cal.data.length} bytes` : '0 bytes'}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 max-w-xs truncate">
                      <code className="text-[11px] font-mono text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded">
                        {cal.attributes ? JSON.stringify(cal.attributes) : '{}'}
                      </code>
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => handleOpenEdit(cal)}
                          className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg text-slate-500 hover:text-sky-500 transition-colors"
                          title="Edit Calendar"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleOpenDelete(cal)}
                          className="p-1.5 hover:bg-red-50 dark:hover:bg-red-950/20 rounded-lg text-slate-500 hover:text-red-500 transition-colors"
                          title="Delete Calendar"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal Add Calendar */}
      <Modal
        isOpen={isAddModalOpen}
        onClose={() => !isSubmitting && setIsAddModalOpen(false)}
        title="Add New Calendar"
        footer={
          <>
            <Button variant="secondary" onClick={() => setIsAddModalOpen(false)} disabled={isSubmitting}>Cancel</Button>
            <Button variant="primary" onClick={handleSaveAdd} loading={isSubmitting}>Save Calendar</Button>
          </>
        }
      >
        <div className="space-y-4">
          {formErrors.submit && (
            <div className="p-3 bg-red-50 dark:bg-red-950/20 text-red-500 rounded-xl text-xs">
              {formErrors.submit}
            </div>
          )}

          <Input
            label="Calendar Name *"
            placeholder="e.g. Night Shift Hours"
            value={formData.name}
            onChange={(e) => setFormData({ ...formData, name: e.target.value })}
            error={formErrors.name}
          />

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider">
              Raw iCalendar (.ics Data String) *
            </label>
            <textarea
              rows={6}
              value={formData.data}
              onChange={(e) => setFormData({ ...formData, data: e.target.value })}
              className={`w-full p-3 font-mono text-xs bg-slate-950 text-emerald-400 border rounded-xl focus:outline-none ${
                formErrors.data ? 'border-red-500' : 'border-slate-800'
              }`}
            />
            {formErrors.data && (
              <p className="text-[11px] text-red-500 font-semibold">{formErrors.data}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider">
              Attributes (JSON)
            </label>
            <textarea
              rows={3}
              value={formData.attributes}
              onChange={(e) => setFormData({ ...formData, attributes: e.target.value })}
              className={`w-full p-3 font-mono text-xs bg-slate-950 text-sky-300 border rounded-xl focus:outline-none ${
                formErrors.attributes ? 'border-red-500' : 'border-slate-800'
              }`}
            />
            {formErrors.attributes && (
              <p className="text-[11px] text-red-500 font-semibold">{formErrors.attributes}</p>
            )}
          </div>
        </div>
      </Modal>

      {/* Modal Edit Calendar */}
      <Modal
        isOpen={isEditModalOpen}
        onClose={() => !isSubmitting && setIsEditModalOpen(false)}
        title={`Edit Calendar — ${selectedCalendar?.name || ''}`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setIsEditModalOpen(false)} disabled={isSubmitting}>Cancel</Button>
            <Button variant="primary" onClick={handleSaveEdit} loading={isSubmitting}>Update Calendar</Button>
          </>
        }
      >
        <div className="space-y-4">
          {formErrors.submit && (
            <div className="p-3 bg-red-50 dark:bg-red-950/20 text-red-500 rounded-xl text-xs">
              {formErrors.submit}
            </div>
          )}

          <Input
            label="Calendar Name *"
            value={formData.name}
            onChange={(e) => setFormData({ ...formData, name: e.target.value })}
            error={formErrors.name}
          />

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider">
              Raw iCalendar (.ics Data String) *
            </label>
            <textarea
              rows={6}
              value={formData.data}
              onChange={(e) => setFormData({ ...formData, data: e.target.value })}
              className={`w-full p-3 font-mono text-xs bg-slate-950 text-emerald-400 border rounded-xl focus:outline-none ${
                formErrors.data ? 'border-red-500' : 'border-slate-800'
              }`}
            />
            {formErrors.data && (
              <p className="text-[11px] text-red-500 font-semibold">{formErrors.data}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider">
              Attributes (JSON)
            </label>
            <textarea
              rows={3}
              value={formData.attributes}
              onChange={(e) => setFormData({ ...formData, attributes: e.target.value })}
              className={`w-full p-3 font-mono text-xs bg-slate-950 text-sky-300 border rounded-xl focus:outline-none ${
                formErrors.attributes ? 'border-red-500' : 'border-slate-800'
              }`}
            />
            {formErrors.attributes && (
              <p className="text-[11px] text-red-500 font-semibold">{formErrors.attributes}</p>
            )}
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        isOpen={isDeleteModalOpen}
        onClose={() => setIsDeleteModalOpen(false)}
        onConfirm={handleConfirmDelete}
        title="Delete Calendar?"
        message={`Are you sure you want to delete calendar schedule "${selectedCalendar?.name}"?`}
        loading={isSubmitting}
      />
    </div>
  );
}
