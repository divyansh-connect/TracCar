import React, { useState, useEffect } from 'react';
import {
  FileCheck,
  Calendar,
  AlertTriangle,
  FileText,
  Download,
  Search,
  Plus,
  Edit2,
  Trash2,
  RefreshCw,
  Loader2,
  CheckCircle2,
  Eye
} from 'lucide-react';

import Button from '../components/ui/Button';
import Badge from '../components/ui/Badge';
import Modal from '../components/ui/Modal';
import Input from '../components/ui/Input';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import {
  getKeuringRecordsApi,
  createKeuringRecordApi,
  updateKeuringRecordApi,
  deleteKeuringRecordApi
} from '../api/keuring.api';
import { getPhotoFullUrl } from '../api/photo.api';
import { traccarGetDevices } from '../services/traccarApi';

export default function Keuring({ vehicles = [] }) {
  const [liveDevices, setLiveDevices] = useState([]);
  const [devicesLoaded, setDevicesLoaded] = useState(false);
  const [records, setRecords] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [actionSuccess, setActionSuccess] = useState(null);

  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [selectedRecord, setSelectedRecord] = useState(null);
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isViewOpen, setIsViewOpen] = useState(false);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);

  const todayStr = new Date().toISOString().split('T')[0];
  const defaultForm = {
    deviceId: '',
    certificateId: '',
    lastInspectionDate: todayStr,
    expiryDate: '',
    station: '',
    result: 'passed',
    inspectorName: '',
    notes: '',
    file: null
  };
  const [formData, setFormData] = useState(defaultForm);
  const [formErrors, setFormErrors] = useState({});

  const activeVehicles = devicesLoaded ? liveDevices : vehicles;

  const fetchRecords = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [res, devs] = await Promise.all([
        getKeuringRecordsApi(),
        traccarGetDevices().catch(() => null)
      ]);
      let mappedDevs = vehicles;
      if (Array.isArray(devs)) {
        mappedDevs = devs.map(d => ({ id: d.id, name: d.name || `Device #${d.id}`, plate: d.uniqueId || `PLATE-${d.id}` }));
        setLiveDevices(mappedDevs);
        setDevicesLoaded(true);
      }
      const all = Array.isArray(res?.data) ? res.data : [];
      // Scope strictly to the logged-in user's Traccar vehicles
      const allowedIds = new Set(mappedDevs.map(v => Number(v.id)));
      const scoped = all.filter(r => allowedIds.has(Number(r.deviceId)));
      setRecords(scoped);
    } catch (err) {
      setError(err.message || 'Failed to load keuring records from backend');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchRecords();
  }, [vehicles.length]);

  const getDaysRemaining = (expiryDateStr) => {
    if (!expiryDateStr) return 0;
    const expDate = new Date(expiryDateStr);
    if (isNaN(expDate.getTime())) return 0;
    return Math.ceil((expDate - new Date()) / (1000 * 60 * 60 * 24));
  };

  const getComputedStatus = (rec) => {
    const days = getDaysRemaining(rec.expiryDate);
    if (days <= 0) return 'expired';
    if (days <= 30) return 'expiring_soon';
    return 'valid';
  };

  const getStatusBadge = (status) => {
    if (status === 'expired') return { label: 'Expired', variant: 'danger' };
    if (status === 'expiring_soon') return { label: 'Expiring Soon', variant: 'warning' };
    return { label: 'Valid Safety Pass', variant: 'success' };
  };

  const getVehicle = (deviceId) => activeVehicles.find(v => Number(v.id) === Number(deviceId));

  const filteredRecords = records.filter(rec => {
    const v = getVehicle(rec.deviceId);
    const vehicleName = v?.name || `Device #${rec.deviceId}`;
    const vehiclePlate = v?.plate || '';
    const matchesSearch =
      vehicleName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      vehiclePlate.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (rec.certificateId || '').toLowerCase().includes(searchTerm.toLowerCase());
    const computed = getComputedStatus(rec);
    const matchesStatus = statusFilter === 'all' || computed === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const validCount = records.filter(r => getComputedStatus(r) === 'valid').length;
  const expiringSoonCount = records.filter(r => getComputedStatus(r) === 'expiring_soon').length;
  const expiredCount = records.filter(r => getComputedStatus(r) === 'expired').length;

  const validateForm = () => {
    const errs = {};
    if (!formData.deviceId) errs.deviceId = 'Vehicle selection is required';
    if (!formData.certificateId.trim()) errs.certificateId = 'Certificate ID is required';
    if (!formData.expiryDate) errs.expiryDate = 'Expiry date is required';
    if (!formData.station.trim()) errs.station = 'Inspection station is required';
    setFormErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleOpenAdd = () => {
    setFormData({ ...defaultForm, deviceId: activeVehicles[0]?.id ? String(activeVehicles[0].id) : '' });
    setFormErrors({});
    setIsAddOpen(true);
  };

  const handleOpenEdit = (rec) => {
    setSelectedRecord(rec);
    setFormData({
      deviceId: String(rec.deviceId),
      certificateId: rec.certificateId || '',
      lastInspectionDate: rec.lastInspectionDate || todayStr,
      expiryDate: rec.expiryDate || '',
      station: rec.station || '',
      result: rec.result || 'passed',
      inspectorName: rec.inspectorName || '',
      notes: rec.notes || '',
      file: null
    });
    setFormErrors({});
    setIsEditOpen(true);
  };

  const handleSaveAdd = async (e) => {
    e.preventDefault();
    if (!validateForm()) return;
    setIsSubmitting(true);
    try {
      const res = await createKeuringRecordApi(formData);
      if (res?.data) {
        setRecords(prev => [res.data, ...prev]);
      }
      setActionSuccess('Keuring certificate registered.');
      setIsAddOpen(false);
    } catch (err) {
      setFormErrors({ submit: err.message || 'Failed to save keuring certificate' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!validateForm() || !selectedRecord?.id) return;
    setIsSubmitting(true);
    try {
      const res = await updateKeuringRecordApi(selectedRecord.id, formData);
      if (res?.data) {
        setRecords(prev => prev.map(r => (r.id === selectedRecord.id ? res.data : r)));
      }
      setActionSuccess('Keuring certificate updated.');
      setIsEditOpen(false);
    } catch (err) {
      setFormErrors({ submit: err.message || 'Failed to update keuring certificate' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!selectedRecord?.id) return;
    setIsSubmitting(true);
    try {
      await deleteKeuringRecordApi(selectedRecord.id);
      setRecords(prev => prev.filter(r => r.id !== selectedRecord.id));
      setActionSuccess('Keuring record deleted.');
      setIsDeleteOpen(false);
    } catch (err) {
      setError(err.message || 'Failed to delete keuring record');
      setIsDeleteOpen(false);
    } finally {
      setIsSubmitting(false);
    }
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
          <Button variant="secondary" size="sm" onClick={fetchRecords}>Retry</Button>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <div className="p-2 bg-sky-500/10 text-sky-500 rounded-xl"><FileCheck className="w-6 h-6" /></div>
          <div>
            <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">Keuring / Safety Inspections</h2>
            <p className="text-slate-500 dark:text-slate-400 text-xs">
              Monitor roadworthiness certificates, technical periodic inspections, and certificate attachments.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={fetchRecords} disabled={isLoading} className="flex items-center gap-1.5">
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
          <Button variant="primary" size="md" onClick={handleOpenAdd} className="flex items-center gap-2">
            <Plus className="w-4 h-4" />
            Add Inspection
          </Button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border dark:border-slate-800">
          <p className="text-xs text-slate-400 font-semibold">Valid Keuring Certificates</p>
          <p className="text-2xl font-bold text-emerald-500 mt-1">{validCount}</p>
        </div>
        <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border dark:border-slate-800">
          <p className="text-xs text-slate-400 font-semibold">Expiring within 30 Days</p>
          <p className="text-2xl font-bold text-amber-500 mt-1">{expiringSoonCount}</p>
        </div>
        <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border dark:border-slate-800">
          <p className="text-xs text-slate-400 font-semibold">Lapsed / Expired Inspections</p>
          <p className="text-2xl font-bold text-rose-500 mt-1">{expiredCount}</p>
        </div>
      </div>

      {/* Search & Filter */}
      <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 absolute left-3.5 top-3 text-slate-400" />
          <input
            type="text"
            placeholder="Search by vehicle, plate, or certificate..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-4 py-2 bg-slate-50 dark:bg-slate-800 border dark:border-slate-700/60 rounded-xl text-xs focus:outline-none"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 bg-slate-50 dark:bg-slate-800 border dark:border-slate-700/60 rounded-xl text-xs"
        >
          <option value="all">All Inspection Statuses</option>
          <option value="valid">Valid</option>
          <option value="expiring_soon">Expiring Soon</option>
          <option value="expired">Expired</option>
        </select>
      </div>

      {/* Records Grid */}
      {isLoading ? (
        <div className="bg-white dark:bg-slate-900 border dark:border-slate-800 rounded-2xl p-12 text-center space-y-3">
          <Loader2 className="w-8 h-8 animate-spin mx-auto text-sky-500" />
          <p className="text-xs text-slate-400">Loading keuring certificates...</p>
        </div>
      ) : filteredRecords.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border dark:border-slate-800 rounded-2xl p-12 text-center text-xs text-slate-400">
          No keuring records found. Click "Add Inspection" to register a certificate.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredRecords.map(rec => {
            const v = getVehicle(rec.deviceId);
            const status = getComputedStatus(rec);
            const badge = getStatusBadge(status);
            const daysLeft = getDaysRemaining(rec.expiryDate);

            return (
              <div key={rec.id} className="rounded-2xl border dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm p-6 flex flex-col justify-between space-y-4">
                <div className="space-y-3">
                  <div className="flex justify-between items-start gap-2">
                    <div className="min-w-0">
                      <span className="text-[10px] font-mono uppercase font-bold text-slate-400">{v?.plate || `#${rec.deviceId}`}</span>
                      <h3 className="font-bold text-base text-slate-900 dark:text-slate-100 truncate">{v?.name || `Vehicle #${rec.deviceId}`}</h3>
                    </div>
                    <Badge variant={badge.variant}>{badge.label}</Badge>
                  </div>

                  <div className="p-3 bg-slate-50 dark:bg-slate-800/40 border dark:border-slate-800 rounded-xl flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Calendar className="w-4 h-4 text-slate-400" />
                      <div>
                        <span className="text-[10px] text-slate-400 block">Keuring Expiry Date</span>
                        <span className="font-bold">{rec.expiryDate}</span>
                      </div>
                    </div>
                    <span className={`text-xs font-bold ${daysLeft <= 0 ? 'text-rose-500' : 'text-slate-700 dark:text-slate-200'}`}>
                      {daysLeft <= 0 ? 'EXPIRED' : `${daysLeft}d left`}
                    </span>
                  </div>

                  <div className="text-xs space-y-1 text-slate-500 dark:text-slate-400">
                    <div className="flex justify-between">
                      <span>Certificate ID:</span>
                      <span className="font-mono font-bold text-slate-700 dark:text-slate-200">{rec.certificateId}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Inspection Station:</span>
                      <span className="font-medium text-slate-700 dark:text-slate-200 truncate max-w-[160px]">{rec.station}</span>
                    </div>
                  </div>

                  {rec.attachmentPath && (
                    <a
                      href={getPhotoFullUrl(rec.attachmentPath)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-500 hover:text-sky-400"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>View Certificate ({rec.attachmentName || 'Attachment'})</span>
                      <Download className="w-3 h-3" />
                    </a>
                  )}
                </div>

                <div className="flex items-center justify-between pt-3 border-t dark:border-slate-800">
                  <div className="flex items-center gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => { setSelectedRecord(rec); setIsViewOpen(true); }}
                      className="flex items-center gap-1.5"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      View
                    </Button>
                    <Button variant="secondary" size="sm" onClick={() => handleOpenEdit(rec)} className="flex items-center gap-1.5">
                      <Edit2 className="w-3.5 h-3.5" />
                      Edit
                    </Button>
                  </div>
                  <button
                    type="button"
                    onClick={() => { setSelectedRecord(rec); setIsDeleteOpen(true); }}
                    className="p-2 text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 rounded-lg"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Edit Modal */}
      <Modal
        isOpen={isAddOpen || isEditOpen}
        onClose={() => { if (!isSubmitting) { setIsAddOpen(false); setIsEditOpen(false); } }}
        title={isEditOpen ? 'Edit Technical Keuring Certificate' : 'Register Technical Keuring Certificate'}
        footer={
          <>
            <Button variant="secondary" onClick={() => { setIsAddOpen(false); setIsEditOpen(false); }} disabled={isSubmitting}>Cancel</Button>
            <Button variant="primary" onClick={isEditOpen ? handleSaveEdit : handleSaveAdd} loading={isSubmitting}>Save Certificate</Button>
          </>
        }
      >
        <form onSubmit={isEditOpen ? handleSaveEdit : handleSaveAdd} className="space-y-4">
          {formErrors.submit && <div className="p-3 bg-rose-500/10 text-rose-500 rounded-xl text-xs">{formErrors.submit}</div>}

          <div>
            <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1">Select Vehicle *</label>
            <select
              value={formData.deviceId}
              onChange={(e) => setFormData({ ...formData, deviceId: e.target.value })}
              className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border dark:border-slate-700 rounded-xl text-sm"
            >
              <option value="">Select Vehicle</option>
              {activeVehicles.map(v => (
                <option key={v.id} value={v.id}>{v.name} ({v.plate || v.id})</option>
              ))}
            </select>
            {formErrors.deviceId && <p className="text-xs text-rose-500 mt-1">{formErrors.deviceId}</p>}
          </div>

          <Input
            label="Certificate / Inspection ID *"
            placeholder="e.g. APK-NL-2026-90412"
            value={formData.certificateId}
            onChange={(e) => setFormData({ ...formData, certificateId: e.target.value })}
            error={formErrors.certificateId}
          />

          <div className="grid grid-cols-2 gap-3">
            <Input
              type="date"
              label="Last Inspection Date"
              value={formData.lastInspectionDate}
              onChange={(e) => setFormData({ ...formData, lastInspectionDate: e.target.value })}
            />
            <Input
              type="date"
              label="Expiry Date *"
              value={formData.expiryDate}
              onChange={(e) => setFormData({ ...formData, expiryDate: e.target.value })}
              error={formErrors.expiryDate}
            />
          </div>

          <Input
            label="Approved Inspection Station *"
            placeholder="e.g. DEKRA Technical Base"
            value={formData.station}
            onChange={(e) => setFormData({ ...formData, station: e.target.value })}
            error={formErrors.station}
          />

          <div>
            <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1">Inspection Outcome Result</label>
            <select
              value={formData.result}
              onChange={(e) => setFormData({ ...formData, result: e.target.value })}
              className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border dark:border-slate-700 rounded-xl text-sm"
            >
              <option value="passed">Full Pass (Approved)</option>
              <option value="conditional">Conditional Pass</option>
              <option value="failed">Failed</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1">Certificate PDF / Photo (Optional)</label>
            <input
              type="file"
              accept="application/pdf,image/jpeg,image/png,image/webp,image/gif"
              onChange={(e) => setFormData({ ...formData, file: e.target.files?.[0] || null })}
              className="w-full text-xs text-slate-400 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:bg-sky-500/10 file:text-sky-500 file:font-semibold"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1">Inspector Notes</label>
            <textarea
              rows={2}
              value={formData.notes}
              onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
              placeholder="Emissions test results, brake measurements..."
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border dark:border-slate-700 rounded-xl text-sm"
            />
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={isDeleteOpen}
        onClose={() => setIsDeleteOpen(false)}
        onConfirm={handleConfirmDelete}
        title="Delete Keuring Record?"
        message={`Remove keuring certificate "${selectedRecord?.certificateId}"?`}
        loading={isSubmitting}
      />

      {/* Read-Only View Keuring Details Modal */}
      <Modal
        isOpen={isViewOpen}
        onClose={() => setIsViewOpen(false)}
        title={`Keuring Certificate Details — ${selectedRecord?.certificateId || ''}`}
        footer={<Button variant="secondary" onClick={() => setIsViewOpen(false)}>Close</Button>}
      >
        {selectedRecord && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-3 bg-slate-50 dark:bg-slate-800/40 p-4 rounded-xl border dark:border-slate-800">
              <div>
                <span className="text-slate-400 block">Vehicle</span>
                <span className="font-bold text-slate-800 dark:text-slate-100">
                  {getVehicle(selectedRecord.deviceId)?.name || `Vehicle #${selectedRecord.deviceId}`}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block">Certificate ID</span>
                <span className="font-mono font-bold text-slate-800 dark:text-slate-100">{selectedRecord.certificateId}</span>
              </div>
              <div>
                <span className="text-slate-400 block">Last Inspection Date</span>
                <span className="font-semibold text-slate-700 dark:text-slate-200">{selectedRecord.lastInspectionDate || '—'}</span>
              </div>
              <div>
                <span className="text-slate-400 block">Expiry Date</span>
                <span className="font-bold text-slate-800 dark:text-slate-100">{selectedRecord.expiryDate}</span>
              </div>
              <div>
                <span className="text-slate-400 block">Inspection Station</span>
                <span className="font-semibold text-slate-700 dark:text-slate-200">{selectedRecord.station}</span>
              </div>
              <div>
                <span className="text-slate-400 block">Outcome Result</span>
                <span className="font-semibold uppercase text-slate-700 dark:text-slate-200">{selectedRecord.result || 'passed'}</span>
              </div>
            </div>

            <div>
              <span className="text-slate-400 block mb-1 font-semibold uppercase tracking-wider text-[10px]">Inspector Notes</span>
              <div className="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-xl border dark:border-slate-800 text-slate-700 dark:text-slate-200">
                {selectedRecord.notes || 'No inspector notes recorded.'}
              </div>
            </div>

            <div>
              <span className="text-slate-400 block mb-1.5 font-semibold uppercase tracking-wider text-[10px]">Certificate Attachment</span>
              {selectedRecord.attachmentPath ? (
                <a
                  href={getPhotoFullUrl(selectedRecord.attachmentPath)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-2 px-3 py-2 bg-sky-500/10 text-sky-500 rounded-xl font-semibold hover:bg-sky-500/20"
                >
                  <FileText className="w-4 h-4" />
                  <span>View / Download ({selectedRecord.attachmentName || 'Certificate'})</span>
                  <Download className="w-3.5 h-3.5" />
                </a>
              ) : (
                <p className="text-slate-400">No attachment uploaded.</p>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
