import React, { useState, useEffect } from 'react';
import {
  ChevronDown,
  Loader2,
  AlertCircle,
  Plus,
  Trash2,
  User,
  CreditCard
} from 'lucide-react';
import Modal from '../../components/ui/Modal';
import Button from '../../components/ui/Button';
import {
  traccarCreateDriver,
  traccarUpdateDriver
} from '../../services/traccarApi';

const inputCls = 'w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border dark:border-slate-700 focus:border-sky-500 focus:outline-none rounded-xl text-sm transition-colors';

function Field({ label, error, hint, children }) {
  return (
    <label className="block">
      <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">{label}</span>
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
        className="w-full flex items-center justify-between px-4 py-3 bg-slate-50 dark:bg-slate-800/50 font-semibold text-slate-700 dark:text-slate-200 text-sm hover:bg-slate-100 dark:hover:bg-slate-800/80 transition-colors"
      >
        <span>{title}</span>
        <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform duration-200 ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && <div className="p-4 space-y-3">{children}</div>}
    </div>
  );
}

export default function DriverFormModal({
  isOpen,
  onClose,
  driver,
  onSaved
}) {
  const isEdit = Boolean(driver?.id);

  const [saving, setSaving] = useState(false);
  const [apiError, setApiError] = useState(null);

  const [name, setName] = useState('');
  const [uniqueId, setUniqueId] = useState('');
  const [attributesList, setAttributesList] = useState([]); // [{ key: '', value: '' }]

  const [openSections, setOpenSections] = useState({
    required: true,
    attributes: false
  });
  const [errors, setErrors] = useState({});

  const toggleSection = (key) => {
    setOpenSections(prev => ({ ...prev, [key]: !prev[key] }));
  };

  useEffect(() => {
    if (!isOpen) return;

    if (driver) {
      setName(driver.name || '');
      setUniqueId(driver.uniqueId || '');
      
      const attrs = driver.attributes || {};
      const list = Object.entries(attrs).map(([k, v]) => ({
        key: k,
        value: typeof v === 'object' ? JSON.stringify(v) : String(v ?? '')
      }));
      setAttributesList(list);
      // Auto-open attributes if existing driver has any
      setOpenSections({
        required: true,
        attributes: list.length > 0
      });
    } else {
      setName('');
      setUniqueId('');
      setAttributesList([]);
      setOpenSections({
        required: true,
        attributes: false
      });
    }

    setErrors({});
    setApiError(null);
  }, [isOpen, driver]);

  const validate = () => {
    const errs = {};
    if (!name.trim()) errs.name = 'Driver name is required';
    if (!uniqueId.trim()) errs.uniqueId = 'Identifier (Unique ID) is required';
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleAddAttribute = () => {
    setAttributesList(prev => [...prev, { key: '', value: '' }]);
    setOpenSections(prev => ({ ...prev, attributes: true }));
  };

  const handleRemoveAttribute = (index) => {
    setAttributesList(prev => prev.filter((_, i) => i !== index));
  };

  const handleAttributeChange = (index, field, value) => {
    setAttributesList(prev => prev.map((item, i) => (
      i === index ? { ...item, [field]: value } : item
    )));
  };

  const handleSave = async (e) => {
    if (e) e.preventDefault();
    if (!validate()) return;

    setSaving(true);
    setApiError(null);

    // Serialize attributes array into a clean object
    const serializedAttributes = {};
    attributesList.forEach(item => {
      const trimmedKey = (item.key || '').trim();
      if (trimmedKey) {
        serializedAttributes[trimmedKey] = item.value;
      }
    });

    const payload = {
      name: name.trim(),
      uniqueId: uniqueId.trim(),
      attributes: serializedAttributes
    };

    if (isEdit) {
      payload.id = Number(driver.id);
    }

    try {
      const result = isEdit
        ? await traccarUpdateDriver(driver.id, payload)
        : await traccarCreateDriver(payload);

      onSaved?.(result);
      onClose();
    } catch (err) {
      console.error('[DriverFormModal] Save error:', err.message);
      setApiError(err.message || 'Failed to save driver on Traccar server');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={saving ? () => {} : onClose}
      title={isEdit ? `Edit Driver: ${driver?.name || `#${driver?.id}`}` : 'Add Driver'}
      className="max-w-lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button variant="primary" onClick={handleSave} disabled={saving}>
            {saving ? (
              <span className="flex items-center gap-1.5">
                <Loader2 className="w-4 h-4 animate-spin" /> Saving...
              </span>
            ) : isEdit ? (
              'Save Changes'
            ) : (
              'Create Driver'
            )}
          </Button>
        </>
      }
    >
      <form onSubmit={handleSave} className="space-y-3.5">
        {apiError && (
          <div className="p-3 rounded-xl border border-rose-200 dark:border-rose-900/40 bg-rose-50 dark:bg-rose-950/20 text-rose-600 dark:text-rose-400 text-xs flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span className="break-all">{apiError}</span>
          </div>
        )}

        {/* Section 1: Required Fields */}
        <Section
          title="Required"
          open={openSections.required}
          onToggle={() => toggleSection('required')}
        >
          <Field label="Name *" error={errors.name}>
            <div className="relative">
              <input
                id="driver-name-input"
                className={inputCls}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Mahesh Verma"
                disabled={saving}
                autoFocus
              />
            </div>
          </Field>

          <Field
            label="Identifier (Unique ID) *"
            error={errors.uniqueId}
            hint="RFID badge, iButton key, or license card identifier used by tracking devices"
          >
            <div className="relative">
              <input
                id="driver-uniqueid-input"
                className={`${inputCls} font-mono`}
                value={uniqueId}
                onChange={(e) => setUniqueId(e.target.value)}
                placeholder="e.g. DL-MP09-2024-88452 or RFID-88452"
                disabled={saving}
              />
            </div>
          </Field>
        </Section>

        {/* Section 2: Attributes */}
        <Section
          title="Attributes"
          open={openSections.attributes}
          onToggle={() => toggleSection('attributes')}
        >
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Custom key-value attributes (e.g. phone, contact, notes).
              </p>
              <Button
                size="sm"
                variant="outline"
                type="button"
                onClick={handleAddAttribute}
                disabled={saving}
                className="flex items-center gap-1 text-xs py-1 px-2.5"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Attribute
              </Button>
            </div>

            {attributesList.length === 0 ? (
              <div className="py-4 text-center border border-dashed dark:border-slate-800 rounded-xl text-xs text-slate-400">
                No custom attributes configured. Click "Add Attribute" to add phone or other metadata.
              </div>
            ) : (
              <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                {attributesList.map((attr, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <input
                      type="text"
                      placeholder="Key (e.g. phone)"
                      className={`${inputCls} flex-1 text-xs`}
                      value={attr.key}
                      onChange={(e) => handleAttributeChange(idx, 'key', e.target.value)}
                      disabled={saving}
                    />
                    <input
                      type="text"
                      placeholder="Value (e.g. +919893011223)"
                      className={`${inputCls} flex-1 text-xs`}
                      value={attr.value}
                      onChange={(e) => handleAttributeChange(idx, 'value', e.target.value)}
                      disabled={saving}
                    />
                    <button
                      type="button"
                      onClick={() => handleRemoveAttribute(idx)}
                      disabled={saving}
                      className="p-2 text-slate-400 hover:text-rose-500 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/20 rounded-lg transition-colors shrink-0"
                      title="Remove attribute"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </Section>
      </form>
    </Modal>
  );
}
