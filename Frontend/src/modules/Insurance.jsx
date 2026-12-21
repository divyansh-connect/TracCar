import React, { useState, useEffect, useRef } from 'react';
import {
  Shield,
  Calendar,
  AlertTriangle,
  RotateCcw,
  FileText,
  Download,
  UploadCloud,
  Trash2,
  RefreshCw,
  Loader2,
  CheckCircle2,
  Edit2,
  Eye
} from 'lucide-react';

import Button from '../components/ui/Button';
import Badge from '../components/ui/Badge';
import Modal from '../components/ui/Modal';
import Input from '../components/ui/Input';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import {
  getInsuranceApi,
  getVehicleInsuranceApi,
  upsertInsuranceApi,
  renewInsuranceApi,
  uploadInsuranceDocsApi,
  deleteInsuranceDocApi,
  deleteInsuranceApi
} from '../api/insurance.api';
import { getPhotoFullUrl } from '../api/photo.api';
import { traccarGetDevices } from '../services/traccarApi';

export default function Insurance({ vehicles = [] }) {
  const [liveDevices, setLiveDevices] = useState([]);
  const [devicesLoaded, setDevicesLoaded] = useState(false);
  const [policiesByDevice, setPoliciesByDevice] = useState({});
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [actionSuccess, setActionSuccess] = useState(null);

  const [selectedVehicle, setSelectedVehicle] = useState(null);
  const [isUpdateOpen, setIsUpdateOpen] = useState(false);
  const [isDocsOpen, setIsDocsOpen] = useState(false);
  const [isViewOpen, setIsViewOpen] = useState(false);
  const [isDeletePolicyOpen, setIsDeletePolicyOpen] = useState(false);
  const [viewPolicyData, setViewPolicyData] = useState(null);
  const [loadingView, setLoadingView] = useState(false);
  const [formError, setFormError] = useState(null);

  const [policyForm, setPolicyForm] = useState({
    policyProvider: '',
    coverageLimit: '',
    policyNumber: '',
    expiryDate: '',
    notes: ''
  });
  const [editModalFiles, setEditModalFiles] = useState([]);

  const fileInputRef = useRef(null);

  const fetchPolicies = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [res, devs] = await Promise.all([
        getInsuranceApi(),
        traccarGetDevices().catch(() => null)
      ]);
      if (Array.isArray(devs)) {
        setLiveDevices(devs.map(d => ({
          id: d.id,
          name: d.name || `Device #${d.id}`,
          plate: d.uniqueId || `PLATE-${d.id}`
        })));
        setDevicesLoaded(true);
      }
      const rows = Array.isArray(res?.data) ? res.data : [];
      const map = {};
      rows.forEach(r => {
        map[Number(r.deviceId)] = r;
      });
      setPoliciesByDevice(map);
    } catch (err) {
      setError(err.message || 'Failed to load insurance policies from backend');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchPolicies();
  }, []);

  const getDaysRemaining = (expiryDateStr) => {
    if (!expiryDateStr) return null;
    const expDate = new Date(expiryDateStr);
    if (isNaN(expDate.getTime())) return null;
    const today = new Date();
    return Math.ceil((expDate - today) / (1000 * 60 * 60 * 24));
  };

  const getAlertLevel = (days) => {
    if (days === null) return { label: 'Not Set', color: 'info', level: 'none' };
    if (days <= 0) return { label: 'Expired', color: 'danger', level: 'danger' };
    if (days <= 15) return { label: 'Critical Due', color: 'danger', level: 'critical' };
    if (days <= 45) return { label: 'Expiring Soon', color: 'warning', level: 'warning' };
    return { label: 'Active', color: 'success', level: 'safe' };
  };

  const handleOpenUpdate = (vehicle) => {
    const existing = policiesByDevice[Number(vehicle.id)] || {};
    setSelectedVehicle(vehicle);
    setPolicyForm({
      policyProvider: existing.policyProvider || '',
      coverageLimit: existing.coverageLimit || '',
      policyNumber: existing.policyNumber || '',
      expiryDate: existing.expiryDate || '',
      notes: existing.notes || ''
    });
    setEditModalFiles([]);
    setFormError(null);
    setIsUpdateOpen(true);
  };

  const handleOpenDocs = (vehicle) => {
    setSelectedVehicle(vehicle);
    setFormError(null);
    setIsDocsOpen(true);
  };

  const handleOpenView = async (vehicle) => {
    setSelectedVehicle(vehicle);
    setViewPolicyData(policiesByDevice[Number(vehicle.id)] || null);
    setIsViewOpen(true);
    setLoadingView(true);
    try {
      const res = await getVehicleInsuranceApi(vehicle.id);
      if (res?.data) {
        setViewPolicyData(res.data);
      }
    } catch (err) {
      // keep cached viewPolicyData if available or show error
      setError(err.message || 'Failed to load policy details');
    } finally {
      setLoadingView(false);
    }
  };

  const handleSubmitUpdate = async (e) => {
    e.preventDefault();
    if (!selectedVehicle?.id) return;
    setIsSubmitting(true);
    setFormError(null);
    try {
      const res = await upsertInsuranceApi(selectedVehicle.id, policyForm);
      let updatedPolicy = res?.data;

      if (editModalFiles.length > 0) {
        const docRes = await uploadInsuranceDocsApi(selectedVehicle.id, editModalFiles);
        const uploaded = Array.isArray(docRes?.data) ? docRes.data : [];
        updatedPolicy = {
          ...(updatedPolicy || { deviceId: selectedVehicle.id }),
          documents: [...uploaded, ...((updatedPolicy?.documents) || [])]
        };
      }

      if (updatedPolicy) {
        setPoliciesByDevice(prev => ({
          ...prev,
          [Number(selectedVehicle.id)]: updatedPolicy
        }));
      }
      setEditModalFiles([]);
      setActionSuccess(`Insurance policy updated for ${selectedVehicle.name}.`);
      setIsUpdateOpen(false);
    } catch (err) {
      setFormError(err.message || 'Failed to update insurance policy');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRenew = async (vehicle) => {
    setIsSubmitting(true);
    setError(null);
    try {
      const res = await renewInsuranceApi(vehicle.id);
      if (res?.data) {
        setPoliciesByDevice(prev => ({
          ...prev,
          [Number(vehicle.id)]: res.data
        }));
      }
      setActionSuccess(`Insurance renewed (+1 year) for ${vehicle.name}.`);
    } catch (err) {
      setError(err.message || 'Failed to renew insurance');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleUploadFiles = async (e) => {
    const files = e.target.files;
    if (!files || files.length === 0 || !selectedVehicle?.id) return;
    setIsSubmitting(true);
    setFormError(null);
    try {
      const res = await uploadInsuranceDocsApi(selectedVehicle.id, files);
      const uploaded = Array.isArray(res?.data) ? res.data : [];
      setPoliciesByDevice(prev => {
        const current = prev[Number(selectedVehicle.id)] || { deviceId: selectedVehicle.id, documents: [] };
        return {
          ...prev,
          [Number(selectedVehicle.id)]: {
            ...current,
            documents: [...uploaded, ...(current.documents || [])]
          }
        };
      });
      setActionSuccess(`${uploaded.length} policy document(s) uploaded.`);
    } catch (err) {
      setFormError(err.message || 'Failed to upload policy documents');
    } finally {
      setIsSubmitting(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDeleteDoc = async (docId) => {
    if (!selectedVehicle?.id) return;
    setIsSubmitting(true);
    setFormError(null);
    try {
      await deleteInsuranceDocApi(selectedVehicle.id, docId);
      setPoliciesByDevice(prev => {
        const current = prev[Number(selectedVehicle.id)];
        if (!current) return prev;
        return {
          ...prev,
          [Number(selectedVehicle.id)]: {
            ...current,
            documents: (current.documents || []).filter(d => d.id !== docId)
          }
        };
      });
      setActionSuccess('Policy document deleted.');
    } catch (err) {
      setFormError(err.message || 'Failed to delete policy document');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmDeletePolicy = async () => {
    if (!selectedVehicle?.id) return;
    setIsSubmitting(true);
    setError(null);
    try {
      await deleteInsuranceApi(selectedVehicle.id);
      setPoliciesByDevice(prev => {
        const next = { ...prev };
        delete next[Number(selectedVehicle.id)];
        return next;
      });
      setActionSuccess(`Insurance policy and documents deleted for ${selectedVehicle.name}.`);
      setIsDeletePolicyOpen(false);
    } catch (err) {
      setError(err.message || 'Failed to delete insurance policy');
      setIsDeletePolicyOpen(false);
    } finally {
      setIsSubmitting(false);
    }
  };

  const activeVehicles = devicesLoaded ? liveDevices : vehicles;
  const activeDocs = selectedVehicle ? (policiesByDevice[Number(selectedVehicle.id)]?.documents || []) : [];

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
          <Button variant="secondary" size="sm" onClick={fetchPolicies}>Retry</Button>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <div className="p-2 bg-sky-500/10 text-sky-500 rounded-xl"><Shield className="w-6 h-6" /></div>
          <div>
            <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">Insurance Policies</h2>
            <p className="text-slate-500 dark:text-slate-400 text-xs">
              Track fleet coverage, expiry dates, renewals, and upload policy PDF/image files.
            </p>
          </div>
        </div>
        <Button variant="secondary" size="sm" onClick={fetchPolicies} disabled={isLoading} className="flex items-center gap-1.5">
          <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          Refresh
        </Button>
      </div>

      {isLoading ? (
        <div className="bg-white dark:bg-slate-900 border dark:border-slate-800 rounded-2xl p-12 text-center space-y-3">
          <Loader2 className="w-8 h-8 animate-spin mx-auto text-sky-500" />
          <p className="text-xs text-slate-400">Loading insurance policies...</p>
        </div>
      ) : activeVehicles.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border dark:border-slate-800 rounded-2xl p-12 text-center text-xs text-slate-400">
          No vehicles available for this account.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {activeVehicles.map((vehicle) => {
            const policy = policiesByDevice[Number(vehicle.id)] || {};
            const daysLeft = getDaysRemaining(policy.expiryDate);
            const alert = getAlertLevel(daysLeft);
            const pct = daysLeft !== null ? Math.max(0, Math.min(100, (daysLeft / 365) * 100)) : 0;
            const docsCount = (policy.documents || []).length;

            return (
              <div
                key={vehicle.id}
                className={`rounded-2xl border bg-white dark:bg-slate-900 shadow-sm p-6 flex flex-col justify-between hover:shadow-md transition-shadow ${
                  alert.level === 'critical' || alert.level === 'danger'
                    ? 'border-red-200 dark:border-red-950/40 ring-2 ring-red-500/5'
                    : 'dark:border-slate-800'
                }`}
              >
                <div className="space-y-3.5">
                  <div className="flex justify-between items-start gap-4">
                    <div className="min-w-0">
                      <span className="text-[10px] uppercase font-bold tracking-wider text-slate-400 font-mono">{vehicle.plate}</span>
                      <h3 className="font-bold text-base text-slate-900 dark:text-slate-100 truncate mt-0.5">{vehicle.name}</h3>
                    </div>
                    <Badge variant={alert.color}>{alert.label}</Badge>
                  </div>

                  <div className="p-3.5 bg-slate-50 dark:bg-slate-800/40 border dark:border-slate-800 rounded-xl flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <Calendar className="w-4 h-4 text-slate-400" />
                      <div>
                        <span className="text-[10px] text-slate-400 block mb-0.5">Coverage Ends On</span>
                        <span className="font-bold">{policy.expiryDate || 'Not set'}</span>
                      </div>
                    </div>
                    <div className="text-right">
                      {daysLeft === null ? (
                        <span className="text-xs text-slate-400">—</span>
                      ) : daysLeft > 0 ? (
                        <div>
                          <span className="text-sm font-bold text-slate-800 dark:text-slate-100">{daysLeft}</span>
                          <span className="text-[10px] text-slate-400 block font-semibold uppercase">days left</span>
                        </div>
                      ) : (
                        <span className="text-xs font-bold text-rose-500 uppercase">Lapsed</span>
                      )}
                    </div>
                  </div>

                  <div>
                    <div className="flex justify-between text-[10px] text-slate-400 mb-1">
                      <span>Remaining Coverage</span>
                      <span>{Math.round(pct)}%</span>
                    </div>
                    <div className="h-1.5 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          alert.level === 'danger' || alert.level === 'critical'
                            ? 'bg-rose-500'
                            : alert.level === 'warning'
                            ? 'bg-amber-500'
                            : 'bg-emerald-500'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>

                  <div className="text-xs space-y-1 text-slate-500 dark:text-slate-400">
                    <div className="flex justify-between">
                      <span>Policy Provider:</span>
                      <span className="font-medium text-slate-700 dark:text-slate-200">{policy.policyProvider || '—'}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Coverage Limit:</span>
                      <span className="font-medium text-slate-700 dark:text-slate-200">{policy.coverageLimit || '—'}</span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleOpenDocs(vehicle)}
                    className="w-full flex items-center gap-2 text-xs font-semibold text-sky-500 hover:text-sky-400 pt-1"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>Policy Documents ({docsCount})</span>
                  </button>
                </div>

                <div className="flex items-center gap-2 pt-4 mt-4 border-t dark:border-slate-800">
                  <Button variant="secondary" size="sm" onClick={() => handleOpenView(vehicle)} className="flex-1 flex items-center justify-center gap-1">
                    <Eye className="w-3.5 h-3.5" />
                    View
                  </Button>
                  <Button variant="secondary" size="sm" onClick={() => handleOpenUpdate(vehicle)} className="flex-1 flex items-center justify-center gap-1">
                    <Edit2 className="w-3.5 h-3.5" />
                    Edit
                  </Button>
                  <Button variant="primary" size="sm" onClick={() => handleRenew(vehicle)} disabled={isSubmitting} className="flex-1 flex items-center justify-center gap-1">
                    <RotateCcw className="w-3.5 h-3.5" />
                    Renew
                  </Button>
                  {(policy.id || docsCount > 0) && (
                    <button
                      type="button"
                      onClick={() => { setSelectedVehicle(vehicle); setIsDeletePolicyOpen(true); }}
                      className="p-2 text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 rounded-lg shrink-0"
                      title="Delete Policy & Files"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Edit Policy Modal */}
      <Modal
        isOpen={isUpdateOpen}
        onClose={() => !isSubmitting && setIsUpdateOpen(false)}
        title={`Edit Insurance Policy — ${selectedVehicle?.name || ''}`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setIsUpdateOpen(false)} disabled={isSubmitting}>Cancel</Button>
            <Button variant="primary" onClick={handleSubmitUpdate} loading={isSubmitting}>Save Policy</Button>
          </>
        }
      >
        <form onSubmit={handleSubmitUpdate} className="space-y-4">
          {formError && <div className="p-3 bg-rose-500/10 text-rose-500 rounded-xl text-xs">{formError}</div>}
          <Input
            label="Policy Provider"
            placeholder="e.g. Allianz Global Fleet"
            value={policyForm.policyProvider}
            onChange={(e) => setPolicyForm({ ...policyForm, policyProvider: e.target.value })}
          />
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Policy Number"
              placeholder="e.g. POL-2026-001"
              value={policyForm.policyNumber}
              onChange={(e) => setPolicyForm({ ...policyForm, policyNumber: e.target.value })}
            />
            <Input
              label="Coverage Limit"
              placeholder="e.g. $2,000,000"
              value={policyForm.coverageLimit}
              onChange={(e) => setPolicyForm({ ...policyForm, coverageLimit: e.target.value })}
            />
          </div>
          <Input
            type="date"
            label="Expiry Date"
            value={policyForm.expiryDate}
            onChange={(e) => setPolicyForm({ ...policyForm, expiryDate: e.target.value })}
          />
          <div>
            <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1">Policy File(s) (PDF / Image)</label>
            <input
              type="file"
              multiple
              accept="application/pdf,image/jpeg,image/png,image/webp,image/gif"
              onChange={(e) => setEditModalFiles(Array.from(e.target.files || []))}
              className="w-full text-xs text-slate-400 file:mr-2 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-sky-500/10 file:text-sky-500 file:font-semibold"
            />
            {editModalFiles.length > 0 && (
              <span className="block text-[11px] text-emerald-500 mt-1">
                {editModalFiles.length} file(s) ready to upload
              </span>
            )}
            {activeDocs.length > 0 && (
              <div className="mt-2 space-y-1.5">
                {activeDocs.map(doc => (
                  <div key={doc.id} className="flex items-center justify-between px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800/60 border dark:border-slate-800 rounded-lg text-xs">
                    <span className="truncate text-slate-600 dark:text-slate-300">{doc.originalName}</span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <a href={getPhotoFullUrl(doc.filePath)} target="_blank" rel="noreferrer" className="text-sky-500 hover:underline">View</a>
                      <button type="button" onClick={() => handleDeleteDoc(doc.id)} className="text-rose-500 hover:underline">Delete</button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1">Notes</label>
            <textarea
              rows={2}
              value={policyForm.notes}
              onChange={(e) => setPolicyForm({ ...policyForm, notes: e.target.value })}
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border dark:border-slate-700 rounded-xl text-sm"
            />
          </div>
        </form>
      </Modal>

      {/* Policy Documents Modal (Upload PDF/Images + View + Delete) */}
      <Modal
        isOpen={isDocsOpen}
        onClose={() => !isSubmitting && setIsDocsOpen(false)}
        title={`Policy Documents — ${selectedVehicle?.name || ''}`}
        footer={<Button variant="secondary" onClick={() => setIsDocsOpen(false)}>Close</Button>}
      >
        <div className="space-y-4">
          {formError && <div className="p-3 bg-rose-500/10 text-rose-500 rounded-xl text-xs">{formError}</div>}

          <div
            onClick={() => !isSubmitting && fileInputRef.current?.click()}
            className="border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-sky-500 rounded-xl p-5 text-center cursor-pointer transition-colors"
          >
            <UploadCloud className="w-7 h-7 mx-auto text-sky-500 mb-1.5" />
            <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
              Click to upload Policy PDF or Images (up to 10MB)
            </p>
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="application/pdf,image/jpeg,image/png,image/webp,image/gif"
              className="hidden"
              onChange={handleUploadFiles}
            />
          </div>

          {activeDocs.length === 0 ? (
            <p className="text-xs text-slate-400 text-center py-4">No policy documents uploaded yet.</p>
          ) : (
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {activeDocs.map(doc => (
                <div key={doc.id} className="flex items-center justify-between p-3 bg-slate-50 dark:bg-slate-800/60 border dark:border-slate-800 rounded-xl text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <FileText className="w-4 h-4 text-sky-500 shrink-0" />
                    <span className="truncate font-medium text-slate-700 dark:text-slate-200">{doc.originalName}</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <a
                      href={getPhotoFullUrl(doc.filePath)}
                      target="_blank"
                      rel="noreferrer"
                      className="p-1.5 text-sky-500 hover:bg-sky-500/10 rounded-lg"
                      title="View / Download"
                    >
                      <Download className="w-4 h-4" />
                    </a>
                    <button
                      type="button"
                      onClick={() => handleDeleteDoc(doc.id)}
                      className="p-1.5 text-rose-500 hover:bg-rose-500/10 rounded-lg"
                      title="Delete"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </Modal>

      {/* Read-Only View Policy Details Modal */}
      <Modal
        isOpen={isViewOpen}
        onClose={() => setIsViewOpen(false)}
        title={`Insurance Policy Details — ${selectedVehicle?.name || ''}`}
        footer={<Button variant="secondary" onClick={() => setIsViewOpen(false)}>Close</Button>}
      >
        {loadingView ? (
          <div className="py-8 text-center space-y-2">
            <Loader2 className="w-6 h-6 animate-spin mx-auto text-sky-500" />
            <p className="text-xs text-slate-400">Loading policy details...</p>
          </div>
        ) : (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-3 bg-slate-50 dark:bg-slate-800/40 p-4 rounded-xl border dark:border-slate-800">
              <div>
                <span className="text-slate-400 block">Vehicle</span>
                <span className="font-bold text-slate-800 dark:text-slate-100">{selectedVehicle?.name}</span>
              </div>
              <div>
                <span className="text-slate-400 block">Identifier / Plate</span>
                <span className="font-mono font-bold text-slate-800 dark:text-slate-100">{selectedVehicle?.plate}</span>
              </div>
              <div>
                <span className="text-slate-400 block">Policy Provider</span>
                <span className="font-semibold text-slate-700 dark:text-slate-200">{viewPolicyData?.policyProvider || '—'}</span>
              </div>
              <div>
                <span className="text-slate-400 block">Policy Number</span>
                <span className="font-mono font-semibold text-slate-700 dark:text-slate-200">{viewPolicyData?.policyNumber || '—'}</span>
              </div>
              <div>
                <span className="text-slate-400 block">Coverage Limit</span>
                <span className="font-semibold text-slate-700 dark:text-slate-200">{viewPolicyData?.coverageLimit || '—'}</span>
              </div>
              <div>
                <span className="text-slate-400 block">Expiry Date</span>
                <span className="font-bold text-slate-800 dark:text-slate-100">{viewPolicyData?.expiryDate || 'Not set'}</span>
              </div>
            </div>

            <div>
              <span className="text-slate-400 block mb-1 font-semibold uppercase tracking-wider text-[10px]">Notes</span>
              <div className="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-xl border dark:border-slate-800 text-slate-700 dark:text-slate-200">
                {viewPolicyData?.notes || 'No notes recorded.'}
              </div>
            </div>

            <div>
              <span className="text-slate-400 block mb-1.5 font-semibold uppercase tracking-wider text-[10px]">
                Policy Documents ({(viewPolicyData?.documents || []).length})
              </span>
              {(viewPolicyData?.documents || []).length === 0 ? (
                <p className="text-slate-400">No policy files uploaded.</p>
              ) : (
                <div className="space-y-1.5">
                  {(viewPolicyData?.documents || []).map(doc => (
                    <div key={doc.id} className="flex items-center justify-between p-2.5 bg-slate-50 dark:bg-slate-800/60 border dark:border-slate-800 rounded-xl">
                      <span className="truncate font-medium text-slate-700 dark:text-slate-200">{doc.originalName}</span>
                      <a
                        href={getPhotoFullUrl(doc.filePath)}
                        target="_blank"
                        rel="noreferrer"
                        className="text-sky-500 font-semibold hover:underline shrink-0 ml-2"
                      >
                        View / Download
                      </a>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        isOpen={isDeletePolicyOpen}
        onClose={() => setIsDeletePolicyOpen(false)}
        onConfirm={handleConfirmDeletePolicy}
        title="Delete Insurance Policy?"
        message={`Delete insurance policy and all uploaded documents for "${selectedVehicle?.name || ''}"?`}
        loading={isSubmitting}
      />
    </div>
  );
}
