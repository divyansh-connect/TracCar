import React, { useState, useEffect } from 'react';
import {
  Terminal,
  Search,
  Plus,
  Edit2,
  Trash2,
  Code,
  AlertOctagon,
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
  traccarGetCommands,
  traccarCreateCommand,
  traccarUpdateCommand,
  traccarDeleteCommand
} from '../api';

const COMMAND_TYPES = [
  { id: 'engineStop', name: 'Engine Stop (Immobilize)' },
  { id: 'engineResume', name: 'Engine Resume (Mobilize)' },
  { id: 'positionSingle', name: 'Request Instant Position' },
  { id: 'positionPeriodic', name: 'Configure Periodic Interval' },
  { id: 'setSpeedLimit', name: 'Set Speed Limit' },
  { id: 'rebootDevice', name: 'Reboot Device Terminal' },
  { id: 'custom', name: 'Custom Payload' }
];

export default function SavedCommands() {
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
  const [selectedCommand, setSelectedCommand] = useState(null);

  // Form State
  const [formData, setFormData] = useState({
    description: '',
    type: 'custom',
    textChannel: false,
    attributes: '{\n  "data": "cpureset"\n}'
  });
  const [formErrors, setFormErrors] = useState({});

  const fetchCommands = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await traccarGetCommands();
      setCommands(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('[SavedCommands API Error]:', err.message);
      setError(err.message || 'Failed to load saved commands from Traccar API.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchCommands();
  }, []);

  const filteredCommands = commands.filter(c =>
    (c.description || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
    (c.type || '').toLowerCase().includes(searchTerm.toLowerCase())
  );

  const handleOpenAdd = () => {
    setFormData({
      description: '',
      type: 'custom',
      textChannel: false,
      attributes: '{\n  "data": "cpureset"\n}'
    });
    setFormErrors({});
    setIsAddOpen(true);
  };

  const handleOpenEdit = (cmd) => {
    setSelectedCommand(cmd);
    setFormData({
      description: cmd.description || '',
      type: cmd.type || 'custom',
      textChannel: Boolean(cmd.textChannel),
      attributes: cmd.attributes ? JSON.stringify(cmd.attributes, null, 2) : '{}'
    });
    setFormErrors({});
    setIsEditOpen(true);
  };

  const handleOpenDelete = (cmd) => {
    setSelectedCommand(cmd);
    setIsDeleteOpen(true);
  };

  const validateForm = () => {
    const errors = {};
    if (!formData.description || !formData.description.trim()) {
      errors.description = 'Description is required';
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
        description: formData.description.trim(),
        type: formData.type,
        textChannel: Boolean(formData.textChannel),
        attributes: parsedAttrs
      };

      await traccarCreateCommand(payload);
      setActionSuccess(`Command template "${formData.description}" created successfully.`);
      setIsAddOpen(false);
      await fetchCommands();
    } catch (err) {
      setFormErrors({ submit: err.message || 'Failed to create command template' });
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
        id: Number(selectedCommand.id),
        description: formData.description.trim(),
        type: formData.type,
        textChannel: Boolean(formData.textChannel),
        attributes: parsedAttrs
      };

      await traccarUpdateCommand(selectedCommand.id, payload);
      setActionSuccess(`Command template "${formData.description}" updated successfully.`);
      setIsEditOpen(false);
      await fetchCommands();
    } catch (err) {
      setFormErrors({ submit: err.message || 'Failed to update command template' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    setIsSubmitting(true);
    setError(null);
    try {
      await traccarDeleteCommand(selectedCommand.id);
      setActionSuccess(`Command template "${selectedCommand.description}" deleted successfully.`);
      setIsDeleteOpen(false);
      await fetchCommands();
    } catch (err) {
      setError(`Failed to delete command template: ${err.message}`);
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
          <Button variant="secondary" size="sm" onClick={fetchCommands}>Retry</Button>
        </div>
      )}

      {/* Execution Warning Box */}
      <div className="bg-rose-500/10 border border-rose-500/20 rounded-2xl p-4 flex items-start gap-3.5 text-rose-500">
        <AlertOctagon className="w-5 h-5 shrink-0 mt-0.5" />
        <div className="text-xs space-y-1">
          <p className="font-bold uppercase tracking-wider text-[11px]">Execution Warning</p>
          <p className="text-rose-700/80 dark:text-rose-300/80 font-medium">
            Saving or editing a command template <strong>DOES NOT EXECUTE</strong> the command on any live device. Execution buttons are strictly omitted here.
          </p>
        </div>
      </div>

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <div className="p-2 bg-sky-500/10 text-sky-500 rounded-xl">
            <Terminal className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">Saved Commands</h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">Pre-configured command templates for remote vehicle actuation in Traccar</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={fetchCommands} disabled={isLoading} className="flex items-center gap-1.5">
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
          <Button variant="primary" size="md" onClick={handleOpenAdd} className="flex items-center gap-2">
            <Plus className="w-4 h-4" />
            Add Command Template
          </Button>
        </div>
      </div>

      {/* Search Bar */}
      <div className="flex items-center justify-between gap-4 bg-white dark:bg-slate-900 p-4 rounded-2xl border dark:border-slate-800 shadow-sm">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 absolute left-3.5 top-3 text-slate-400" />
          <input
            type="text"
            placeholder="Search command templates..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-4 py-2 bg-slate-50 dark:bg-slate-800 border dark:border-slate-700/60 rounded-xl text-xs focus:outline-none text-slate-800 dark:text-slate-200"
          />
        </div>
        <span className="text-xs text-slate-400">Total Templates: <strong className="text-slate-700 dark:text-slate-200">{filteredCommands.length}</strong></span>
      </div>

      {/* Commands Table */}
      {isLoading ? (
        <div className="bg-white dark:bg-slate-900 border dark:border-slate-800 rounded-2xl p-12 text-center space-y-3">
          <Loader2 className="w-8 h-8 animate-spin mx-auto text-sky-500" />
          <p className="text-xs font-semibold text-slate-400">Loading Command Templates from Traccar API...</p>
        </div>
      ) : filteredCommands.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border dark:border-slate-800 rounded-2xl p-12 text-center space-y-3">
          <Terminal className="w-12 h-12 text-slate-300 dark:text-slate-700 mx-auto" />
          <h3 className="text-sm font-bold text-slate-700 dark:text-slate-300">No Saved Commands Found</h3>
          <p className="text-xs text-slate-400">Create command templates to standardise remote actions.</p>
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 border dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                  <th className="py-3.5 px-4">ID</th>
                  <th className="py-3.5 px-4">Description</th>
                  <th className="py-3.5 px-4">Command Type</th>
                  <th className="py-3.5 px-4">Delivery Channel</th>
                  <th className="py-3.5 px-4">Attributes</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y dark:divide-slate-800 text-xs">
                {filteredCommands.map(cmd => (
                  <tr key={cmd.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30 transition-colors">
                    <td className="py-3.5 px-4 font-mono font-bold text-slate-400">#{cmd.id}</td>
                    <td className="py-3.5 px-4 font-semibold text-slate-800 dark:text-slate-100">
                      {cmd.description}
                    </td>
                    <td className="py-3.5 px-4 font-mono font-bold text-sky-500">
                      {cmd.type}
                    </td>
                    <td className="py-3.5 px-4">
                      <Badge variant={cmd.textChannel ? 'warning' : 'info'}>
                        {cmd.textChannel ? 'SMS / Text Channel' : 'IP Data Channel'}
                      </Badge>
                    </td>
                    <td className="py-3.5 px-4 max-w-xs truncate">
                      <code className="text-[11px] font-mono text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded">
                        {cmd.attributes ? JSON.stringify(cmd.attributes) : '{}'}
                      </code>
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => handleOpenEdit(cmd)}
                          className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg text-slate-500 hover:text-sky-500 transition-colors"
                          title="Edit Command Template"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleOpenDelete(cmd)}
                          className="p-1.5 hover:bg-red-50 dark:hover:bg-red-950/20 rounded-lg text-slate-500 hover:text-red-500 transition-colors"
                          title="Delete Command Template"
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

      {/* Modal Add */}
      <Modal
        isOpen={isAddOpen}
        onClose={() => !isSubmitting && setIsAddOpen(false)}
        title="Add Command Template"
        footer={
          <>
            <Button variant="secondary" onClick={() => setIsAddOpen(false)} disabled={isSubmitting}>Cancel</Button>
            <Button variant="primary" onClick={handleSaveAdd} loading={isSubmitting}>Save Template</Button>
          </>
        }
      >
        <div className="space-y-4">
          {formErrors.submit && (
            <div className="p-3 bg-red-50 dark:bg-red-950/20 text-red-500 rounded-xl text-xs font-medium">
              {formErrors.submit}
            </div>
          )}

          <Input
            label="Description *"
            placeholder="e.g. Reboot GPS Tracker"
            value={formData.description}
            onChange={(e) => setFormData({ ...formData, description: e.target.value })}
            error={formErrors.description}
          />

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider">
              Command Type *
            </label>
            <select
              value={formData.type}
              onChange={(e) => setFormData({ ...formData, type: e.target.value })}
              className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border rounded-xl text-sm text-slate-900 dark:text-slate-100"
            >
              {COMMAND_TYPES.map(ct => (
                <option key={ct.id} value={ct.id}>{ct.name} ({ct.id})</option>
              ))}
            </select>
          </div>

          <div className="flex items-center justify-between p-3 bg-slate-50 dark:bg-slate-800 rounded-xl border dark:border-slate-700/60">
            <div>
              <p className="text-xs font-bold text-slate-800 dark:text-slate-200">Text Channel (SMS Delivery)</p>
              <p className="text-[11px] text-slate-400">Send command via SMS modem instead of GPRS/IP socket</p>
            </div>
            <input
              type="checkbox"
              checked={formData.textChannel}
              onChange={(e) => setFormData({ ...formData, textChannel: e.target.checked })}
              className="w-5 h-5 text-sky-500 rounded focus:ring-sky-500"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider">
              Attributes (JSON Parameters)
            </label>
            <textarea
              rows={4}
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

      {/* Modal Edit */}
      <Modal
        isOpen={isEditOpen}
        onClose={() => !isSubmitting && setIsEditOpen(false)}
        title={`Edit Command Template — ${selectedCommand?.description || ''}`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setIsEditOpen(false)} disabled={isSubmitting}>Cancel</Button>
            <Button variant="primary" onClick={handleSaveEdit} loading={isSubmitting}>Update Template</Button>
          </>
        }
      >
        <div className="space-y-4">
          {formErrors.submit && (
            <div className="p-3 bg-red-50 dark:bg-red-950/20 text-red-500 rounded-xl text-xs font-medium">
              {formErrors.submit}
            </div>
          )}

          <Input
            label="Description *"
            value={formData.description}
            onChange={(e) => setFormData({ ...formData, description: e.target.value })}
            error={formErrors.description}
          />
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider">Command Type</label>
            <select
              value={formData.type}
              onChange={(e) => setFormData({ ...formData, type: e.target.value })}
              className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border rounded-xl text-sm"
            >
              {COMMAND_TYPES.map(ct => (
                <option key={ct.id} value={ct.id}>{ct.name}</option>
              ))}
            </select>
          </div>
          <div className="flex items-center justify-between p-3 bg-slate-50 dark:bg-slate-800 rounded-xl">
            <span className="text-xs font-bold">SMS Text Channel</span>
            <input
              type="checkbox"
              checked={formData.textChannel}
              onChange={(e) => setFormData({ ...formData, textChannel: e.target.checked })}
              className="w-5 h-5 text-sky-500 rounded"
            />
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider">Attributes (JSON)</label>
            <textarea
              rows={4}
              value={formData.attributes}
              onChange={(e) => setFormData({ ...formData, attributes: e.target.value })}
              className="w-full p-3 font-mono text-xs bg-slate-950 text-sky-300 border border-slate-800 rounded-xl"
            />
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        isOpen={isDeleteOpen}
        onClose={() => setIsDeleteOpen(false)}
        onConfirm={handleConfirmDelete}
        title="Delete Command Template?"
        message={`Are you sure you want to delete command template "${selectedCommand?.description}"?`}
        loading={isSubmitting}
      />
    </div>
  );
}
