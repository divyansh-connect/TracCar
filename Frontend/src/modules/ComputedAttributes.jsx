import React, { useState, useEffect } from 'react';
import {
  Cpu,
  Search,
  Plus,
  Edit2,
  Trash2,
  Code,
  AlertTriangle,
  Sparkles,
  Loader2,
  CheckCircle2,
  RefreshCw
} from 'lucide-react';
import Button from '../components/ui/Button';
import Badge from '../components/ui/Badge';
import Modal from '../components/ui/Modal';
import Input from '../components/ui/Input';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import {
  traccarGetComputedAttributes,
  traccarCreateComputedAttribute,
  traccarUpdateComputedAttribute,
  traccarDeleteComputedAttribute
} from '../api';

const EXPRESSION_EXAMPLES = [
  { label: 'Speeding Check', expr: 'speed > 100 ? true : false', type: 'boolean', desc: 'Flag when speed exceeds 100 km/h' },
  { label: 'Battery Warning', expr: 'power ? power < 11.8 : false', type: 'boolean', desc: 'Warn when power drops below 11.8V' },
  { label: 'Analog to Fuel Liters', expr: 'adc1 ? adc1 * 0.045 : 0', type: 'number', desc: 'Convert ADC1 reading to fuel volume' },
  { label: 'Engine State Text', expr: 'ignition ? "RUNNING" : "STOPPED"', type: 'string', desc: 'Human-readable engine status' }
];

export default function ComputedAttributes() {
  const [attributes, setAttributes] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [actionSuccess, setActionSuccess] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Modals
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [selectedAttr, setSelectedAttr] = useState(null);

  // Form
  const [formData, setFormData] = useState({
    description: '',
    attribute: '',
    expression: '',
    type: 'boolean'
  });
  const [formErrors, setFormErrors] = useState({});

  const fetchComputedAttributes = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await traccarGetComputedAttributes();
      setAttributes(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('[ComputedAttributes API Error]:', err.message);
      setError(err.message || 'Failed to load computed attributes from Traccar API.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchComputedAttributes();
  }, []);

  const filtered = attributes.filter(a => {
    const desc = a.description || '';
    const attrName = a.attribute || '';
    const expr = a.expression || '';
    const matchesSearch =
      desc.toLowerCase().includes(searchTerm.toLowerCase()) ||
      attrName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      expr.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesType = typeFilter === 'all' || a.type === typeFilter;
    return matchesSearch && matchesType;
  });

  const handleOpenAdd = () => {
    setFormData({
      description: '',
      attribute: '',
      expression: 'speed > 90 ? true : false',
      type: 'boolean'
    });
    setFormErrors({});
    setIsAddOpen(true);
  };

  const handleOpenEdit = (attr) => {
    setSelectedAttr(attr);
    setFormData({
      description: attr.description || '',
      attribute: attr.attribute || '',
      expression: attr.expression || '',
      type: attr.type || 'boolean'
    });
    setFormErrors({});
    setIsEditOpen(true);
  };

  const handleOpenDelete = (attr) => {
    setSelectedAttr(attr);
    setIsDeleteOpen(true);
  };

  const validateForm = () => {
    const errors = {};
    if (!formData.description || !formData.description.trim()) {
      errors.description = 'Description is required';
    }
    if (!formData.attribute || !formData.attribute.trim()) {
      errors.attribute = 'Attribute Name is required';
    }
    if (!formData.expression || !formData.expression.trim()) {
      errors.expression = 'Expression is required';
    }
    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSaveAdd = async () => {
    if (!validateForm()) return;
    setIsSubmitting(true);
    setError(null);
    try {
      const payload = {
        description: formData.description.trim(),
        attribute: formData.attribute.trim(),
        expression: formData.expression.trim(),
        type: formData.type
      };

      await traccarCreateComputedAttribute(payload);
      setActionSuccess(`Computed attribute "${formData.attribute}" created successfully.`);
      setIsAddOpen(false);
      await fetchComputedAttributes();
    } catch (err) {
      setFormErrors({ submit: err.message || 'Failed to create computed attribute' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSaveEdit = async () => {
    if (!validateForm()) return;
    setIsSubmitting(true);
    setError(null);
    try {
      const payload = {
        id: Number(selectedAttr.id),
        description: formData.description.trim(),
        attribute: formData.attribute.trim(),
        expression: formData.expression.trim(),
        type: formData.type
      };

      await traccarUpdateComputedAttribute(selectedAttr.id, payload);
      setActionSuccess(`Computed attribute "${formData.attribute}" updated successfully.`);
      setIsEditOpen(false);
      await fetchComputedAttributes();
    } catch (err) {
      setFormErrors({ submit: err.message || 'Failed to update computed attribute' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    setIsSubmitting(true);
    setError(null);
    try {
      await traccarDeleteComputedAttribute(selectedAttr.id);
      setActionSuccess(`Computed attribute "${selectedAttr.attribute}" deleted successfully.`);
      setIsDeleteOpen(false);
      await fetchComputedAttributes();
    } catch (err) {
      setError(`Failed to delete computed attribute: ${err.message}`);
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
          <Button variant="secondary" size="sm" onClick={fetchComputedAttributes}>Retry</Button>
        </div>
      )}

      {/* Execution Safety Notice */}
      <div className="bg-rose-500/10 border border-rose-500/20 rounded-2xl p-4 flex items-start gap-3.5 text-rose-500">
        <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
        <div className="text-xs space-y-1">
          <p className="font-bold uppercase tracking-wider text-[11px]">Execution Safety Notice</p>
          <p className="text-rose-700/80 dark:text-rose-300/80">
            <strong>Do not execute JEXL expressions in the browser.</strong> Expressions are submitted to Traccar API and evaluated on position ingest. Server validation errors will display if an expression is invalid.
          </p>
        </div>
      </div>

      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <div className="p-2 bg-sky-500/10 text-sky-500 rounded-xl">
            <Cpu className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">Computed Attributes</h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">Create JEXL mathematical expressions for dynamic position attribute computations in Traccar</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={fetchComputedAttributes} disabled={isLoading} className="flex items-center gap-1.5">
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
          <Button variant="primary" size="md" onClick={handleOpenAdd} className="flex items-center gap-2">
            <Plus className="w-4 h-4" />
            Add Computed Attribute
          </Button>
        </div>
      </div>

      {/* Filters & Search */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4 bg-white dark:bg-slate-900 p-4 rounded-2xl border dark:border-slate-800 shadow-sm">
        <div className="flex items-center gap-3 w-full sm:w-auto">
          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 absolute left-3.5 top-3 text-slate-400" />
            <input
              type="text"
              placeholder="Search description, attribute, expression..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-4 py-2 bg-slate-50 dark:bg-slate-800 border dark:border-slate-700/60 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-sky-500/20 text-slate-800 dark:text-slate-200"
            />
          </div>

          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="px-3 py-2 bg-slate-50 dark:bg-slate-800 border dark:border-slate-700/60 rounded-xl text-xs text-slate-800 dark:text-slate-200"
          >
            <option value="all">All Types</option>
            <option value="boolean">Boolean</option>
            <option value="number">Number</option>
            <option value="string">String</option>
          </select>
        </div>
        <span className="text-xs text-slate-400">Total Rules: <strong className="text-slate-700 dark:text-slate-200">{filtered.length}</strong></span>
      </div>

      {/* Table */}
      {isLoading ? (
        <div className="bg-white dark:bg-slate-900 border dark:border-slate-800 rounded-2xl p-12 text-center space-y-3">
          <Loader2 className="w-8 h-8 animate-spin mx-auto text-sky-500" />
          <p className="text-xs font-semibold text-slate-400">Loading Computed Attributes from Traccar API...</p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border dark:border-slate-800 rounded-2xl p-12 text-center space-y-3">
          <Cpu className="w-12 h-12 text-slate-300 dark:text-slate-700 mx-auto" />
          <h3 className="text-sm font-bold text-slate-700 dark:text-slate-300">No Computed Attributes Found</h3>
          <p className="text-xs text-slate-400">Add custom calculated rules for telemetry parameters.</p>
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 border dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                  <th className="py-3.5 px-4">Description</th>
                  <th className="py-3.5 px-4">Attribute Name</th>
                  <th className="py-3.5 px-4">Expression (JEXL)</th>
                  <th className="py-3.5 px-4">Type</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y dark:divide-slate-800 text-xs">
                {filtered.map(attr => (
                  <tr key={attr.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30 transition-colors">
                    <td className="py-3.5 px-4 font-semibold text-slate-800 dark:text-slate-100">
                      {attr.description}
                    </td>
                    <td className="py-3.5 px-4 font-mono font-bold text-sky-500">
                      {attr.attribute}
                    </td>
                    <td className="py-3.5 px-4">
                      <code className="text-[11px] font-mono bg-slate-950 text-emerald-400 px-2.5 py-1 rounded-lg border border-slate-800 inline-block max-w-md truncate">
                        {attr.expression}
                      </code>
                    </td>
                    <td className="py-3.5 px-4">
                      <Badge variant={attr.type === 'boolean' ? 'info' : attr.type === 'number' ? 'success' : 'warning'}>
                        {attr.type}
                      </Badge>
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => handleOpenEdit(attr)}
                          className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg text-slate-500 hover:text-sky-500 transition-colors"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleOpenDelete(attr)}
                          className="p-1.5 hover:bg-red-50 dark:hover:bg-red-950/20 rounded-lg text-slate-500 hover:text-red-500 transition-colors"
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
        title="Add Computed Attribute"
        footer={
          <>
            <Button variant="secondary" onClick={() => setIsAddOpen(false)} disabled={isSubmitting}>Cancel</Button>
            <Button variant="primary" onClick={handleSaveAdd} loading={isSubmitting}>Save Attribute</Button>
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
            placeholder="e.g. High Temp Warning Flag"
            value={formData.description}
            onChange={(e) => setFormData({ ...formData, description: e.target.value })}
            error={formErrors.description}
          />

          <Input
            label="Attribute Name *"
            placeholder="e.g. highTemp"
            value={formData.attribute}
            onChange={(e) => setFormData({ ...formData, attribute: e.target.value })}
            error={formErrors.attribute}
          />

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider">
              Type *
            </label>
            <select
              value={formData.type}
              onChange={(e) => setFormData({ ...formData, type: e.target.value })}
              className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border dark:border-slate-700/60 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-sky-500/20 text-slate-900 dark:text-slate-100"
            >
              <option value="boolean">Boolean (true / false)</option>
              <option value="number">Number (numeric value)</option>
              <option value="string">String (text description)</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider">
              Expression (JEXL Code Editor) *
            </label>
            <textarea
              rows={4}
              value={formData.expression}
              onChange={(e) => setFormData({ ...formData, expression: e.target.value })}
              placeholder="temp1 > 60"
              className={`w-full p-3 font-mono text-xs bg-slate-950 text-emerald-400 border rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-500/20 ${
                formErrors.expression ? 'border-red-500' : 'border-slate-800'
              }`}
            />
            {formErrors.expression && (
              <p className="text-[11px] text-red-500 font-semibold">{formErrors.expression}</p>
            )}
          </div>

          {/* Helper Expression Presets */}
          <div className="bg-slate-100 dark:bg-slate-800/60 p-3 rounded-xl space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
              <Sparkles className="w-3.5 h-3.5 text-amber-500" />
              <span>Expression Helpers & Examples:</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
              {EXPRESSION_EXAMPLES.map((ex, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setFormData({ ...formData, description: ex.desc, attribute: ex.label.replace(/\s+/g, ''), expression: ex.expr, type: ex.type })}
                  className="text-left p-2 rounded-lg bg-white dark:bg-slate-900 border dark:border-slate-700/60 hover:border-sky-500 transition-colors"
                >
                  <p className="font-bold text-slate-800 dark:text-slate-200">{ex.label}</p>
                  <code className="text-sky-500 font-mono text-[10px]">{ex.expr}</code>
                </button>
              ))}
            </div>
          </div>
        </div>
      </Modal>

      {/* Modal Edit */}
      <Modal
        isOpen={isEditOpen}
        onClose={() => !isSubmitting && setIsEditOpen(false)}
        title={`Edit Computed Attribute — ${selectedAttr?.attribute || ''}`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setIsEditOpen(false)} disabled={isSubmitting}>Cancel</Button>
            <Button variant="primary" onClick={handleSaveEdit} loading={isSubmitting}>Update Attribute</Button>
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
          <Input
            label="Attribute Name *"
            value={formData.attribute}
            onChange={(e) => setFormData({ ...formData, attribute: e.target.value })}
            error={formErrors.attribute}
          />
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider">Type</label>
            <select
              value={formData.type}
              onChange={(e) => setFormData({ ...formData, type: e.target.value })}
              className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border rounded-xl text-sm"
            >
              <option value="boolean">Boolean</option>
              <option value="number">Number</option>
              <option value="string">String</option>
            </select>
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider">Expression</label>
            <textarea
              rows={4}
              value={formData.expression}
              onChange={(e) => setFormData({ ...formData, expression: e.target.value })}
              className="w-full p-3 font-mono text-xs bg-slate-950 text-emerald-400 border border-slate-800 rounded-xl"
            />
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        isOpen={isDeleteOpen}
        onClose={() => setIsDeleteOpen(false)}
        onConfirm={handleConfirmDelete}
        title="Delete Computed Attribute?"
        message={`Are you sure you want to remove computed attribute rule "${selectedAttr?.attribute}"?`}
        loading={isSubmitting}
      />
    </div>
  );
}
