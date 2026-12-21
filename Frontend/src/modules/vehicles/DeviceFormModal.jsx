import React, { useState, useEffect, useRef } from 'react';
import {
  Loader2,
  AlertCircle,
  Truck,
  FolderTree,
  Calendar,
  Phone,
  Tag,
  Clock,
  CheckCircle2,
  ChevronDown,
  Image as ImageIcon,
  UploadCloud,
  Trash2,
  X,
  RefreshCw
} from 'lucide-react';
import Modal from '../../components/ui/Modal';
import Button from '../../components/ui/Button';
import {
  traccarCreateDevice,
  traccarUpdateDevice,
  traccarGetGroups,
  traccarGetCalendars
} from '../../services/traccarApi';
import {
  getVehiclePhotosApi,
  uploadVehiclePhotosApi,
  deleteVehiclePhotoApi,
  getPhotoFullUrl
} from '../../api/photo.api';
import {
  getVehicleDetailsByDeviceApi,
  upsertVehicleDetailsApi
} from '../../api/vehicleDetails.api';
import {
  getVehicleInsuranceApi,
  upsertInsuranceApi,
  uploadInsuranceDocsApi
} from '../../api/insurance.api';
import {
  getKeuringRecordsApi,
  createKeuringRecordApi,
  updateKeuringRecordApi
} from '../../api/keuring.api';
import { getDriversApi } from '../../api/drivers.api';

const MAX_PHOTOS = 10;
const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10MB

const CATEGORIES = [
  { id: 'default', label: 'Default' },
  { id: 'truck', label: 'Truck' },
  { id: 'car', label: 'Car' },
  { id: 'bus', label: 'Bus' },
  { id: 'motorcycle', label: 'Motorcycle' },
  { id: 'tractor', label: 'Tractor' },
  { id: 'van', label: 'Van' },
  { id: 'pickup', label: 'Pickup' },
  { id: 'bicycle', label: 'Bicycle' },
  { id: 'boat', label: 'Boat' },
  { id: 'helicopter', label: 'Helicopter' },
  { id: 'plane', label: 'Airplane' },
  { id: 'ship', label: 'Ship' }
];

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

function Section({ title, badge, open, onToggle, children }) {
  return (
    <div className="border dark:border-slate-800 rounded-xl overflow-hidden">
      <button
        type="button"
        onClick={onToggle}
        className="w-full flex items-center justify-between px-4 py-3 bg-slate-50 dark:bg-slate-800/50 font-semibold text-slate-700 dark:text-slate-200 text-sm"
      >
        <div className="flex items-center gap-2">
          <span>{title}</span>
          {badge}
        </div>
        <ChevronDown className={`w-4 h-4 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && <div className="p-4 space-y-3">{children}</div>}
    </div>
  );
}

export default function DeviceFormModal({
  isOpen,
  onClose,
  device,
  onSaved
}) {
  const isEdit = Boolean(device?.id);

  const [groups, setGroups] = useState([]);
  const [calendars, setCalendars] = useState([]);
  const [driversList, setDriversList] = useState([]);
  const [saving, setSaving] = useState(false);
  const [uploadingPhotos, setUploadingPhotos] = useState(false);
  const [apiError, setApiError] = useState(null);
  const [photoError, setPhotoError] = useState(null);
  const [photoSuccess, setPhotoSuccess] = useState(null);

  // Form Fields
  const [name, setName] = useState('');
  const [uniqueId, setUniqueId] = useState('');
  const [groupId, setGroupId] = useState(0);
  const [phone, setPhone] = useState('');
  const [model, setModel] = useState('');
  const [contact, setContact] = useState('');
  const [category, setCategory] = useState('truck');
  const [calendarId, setCalendarId] = useState(0);
  const [expirationDate, setExpirationDate] = useState('');
  const [disabled, setDisabled] = useState(false);

  // Optional Vehicle Details & Compliance Dates (stored in backend DB after Traccar succeeds)
  const [plateNumber, setPlateNumber] = useState('');
  const [vin, setVin] = useState('');
  const [engineNo, setEngineNo] = useState('');
  const [year, setYear] = useState('');
  const [insuranceExpiry, setInsuranceExpiry] = useState('');
  const [policyProvider, setPolicyProvider] = useState('');
  const [policyNumber, setPolicyNumber] = useState('');
  const [coverageLimit, setCoverageLimit] = useState('');
  const [insuranceNotes, setInsuranceNotes] = useState('');
  const [keuringRecordId, setKeuringRecordId] = useState(null);
  const [keuringCertificateId, setKeuringCertificateId] = useState('');
  const [keuringLastInspectionDate, setKeuringLastInspectionDate] = useState('');
  const [keuringExpiry, setKeuringExpiry] = useState('');
  const [keuringStation, setKeuringStation] = useState('');
  const [keuringResult, setKeuringResult] = useState('passed');
  const [keuringNotes, setKeuringNotes] = useState('');
  const [insuranceFiles, setInsuranceFiles] = useState([]);
  const [keuringFile, setKeuringFile] = useState(null);
  const [brand, setBrand] = useState('');
  const [modelBuild, setModelBuild] = useState('');
  const [color, setColor] = useState('');
  const [tankSizeL, setTankSizeL] = useState('');
  const [assignedDriver, setAssignedDriver] = useState('N/A');
  const [purchaseDate, setPurchaseDate] = useState('');
  const [currentReading, setCurrentReading] = useState('');
  const [fuelType, setFuelType] = useState('Diesel');
  const [serviceTrackedBy, setServiceTrackedBy] = useState('km');
  const [notes, setNotes] = useState('');

  // Photo state
  const [existingPhotos, setExistingPhotos] = useState([]);
  const [loadingExistingPhotos, setLoadingExistingPhotos] = useState(false);
  const [selectedPhotos, setSelectedPhotos] = useState([]);
  const [previewUrls, setPreviewUrls] = useState([]);
  const [createdDevice, setCreatedDevice] = useState(null); // Saved if Traccar device created but photo upload fails

  const fileInputRef = useRef(null);
  const isSubmittingRef = useRef(false);
  const createdDeviceRef = useRef(null);

  const [openSections, setOpenSections] = useState({
    required: true,
    photos: true,
    vinReg: false,
    insurance: false,
    keuring: false,
    specs: false,
    extra: false
  });
  const [errors, setErrors] = useState({});

  useEffect(() => {
    if (!isOpen) return;
    traccarGetGroups().then(res => setGroups(Array.isArray(res) ? res : [])).catch(() => setGroups([]));
    traccarGetCalendars().then(res => setCalendars(Array.isArray(res) ? res : [])).catch(() => setCalendars([]));
    getDriversApi().then(res => setDriversList(Array.isArray(res?.data) ? res.data : [])).catch(() => setDriversList([]));
  }, [isOpen]);

  // Clean previews on unmount or reset
  useEffect(() => {
    return () => {
      previewUrls.forEach(url => URL.revokeObjectURL(url));
    };
  }, [previewUrls]);

  // Load existing photos if in edit mode
  useEffect(() => {
    if (!isOpen) return;
    setErrors({});
    setApiError(null);
    setPhotoError(null);
    setPhotoSuccess(null);
    setCreatedDevice(null);
    createdDeviceRef.current = null;
    isSubmittingRef.current = false;
    setSelectedPhotos([]);
    setPreviewUrls([]);
    setInsuranceFiles([]);
    setKeuringFile(null);

    if (isEdit && device?.id) {
      setName(device.name || '');
      setUniqueId(device.uniqueId || '');
      setGroupId(device.groupId || 0);
      setPhone(device.phone || '');
      setModel(device.model || '');
      setContact(device.contact || '');
      setCategory(device.category || 'truck');
      setCalendarId(device.calendarId || 0);
      setExpirationDate(device.expirationTime ? String(device.expirationTime).split('T')[0] : '');
      setDisabled(Boolean(device.disabled));

      // Fetch existing photos for this vehicle
      setLoadingExistingPhotos(true);
      getVehiclePhotosApi(device.id)
        .then(res => {
          if (res.success) setExistingPhotos(res.data);
          else setExistingPhotos([]);
        })
        .catch(() => setExistingPhotos([]))
        .finally(() => setLoadingExistingPhotos(false));

      // Fetch existing extra details, insurance, and latest keuring expiry
      getVehicleDetailsByDeviceApi(device.id)
        .then(res => {
          const d = res?.data;
          setPlateNumber(d?.plateNumber || '');
          setVin(d?.vin || '');
          setEngineNo(d?.engineNo || '');
          setYear(d?.year ? String(d.year) : '');
          setBrand(d?.brand || '');
          setModelBuild(d?.modelBuild || '');
          setColor(d?.color || '');
          setTankSizeL(d?.tankSizeL !== null && d?.tankSizeL !== undefined ? String(d.tankSizeL) : '');
          setAssignedDriver(d?.assignedDriver || 'N/A');
          setPurchaseDate(d?.purchaseDate || '');
          setCurrentReading(d?.currentReading !== null && d?.currentReading !== undefined ? String(d.currentReading) : '');
          setFuelType(d?.fuelType || 'Diesel');
          setServiceTrackedBy(d?.serviceTrackedBy || 'km');
          setNotes(d?.notes || '');
        })
        .catch(() => {});

      getVehicleInsuranceApi(device.id)
        .then(res => {
          const ins = res?.data;
          setInsuranceExpiry(ins?.expiryDate || '');
          setPolicyProvider(ins?.policyProvider || '');
          setPolicyNumber(ins?.policyNumber || '');
          setCoverageLimit(ins?.coverageLimit || '');
          setInsuranceNotes(ins?.notes || '');
        })
        .catch(() => {
          setInsuranceExpiry('');
          setPolicyProvider('');
          setPolicyNumber('');
          setCoverageLimit('');
          setInsuranceNotes('');
        });

      getKeuringRecordsApi(device.id)
        .then(res => {
          const list = Array.isArray(res?.data) ? res.data : [];
          const rec = list[0];
          setKeuringRecordId(rec?.id || null);
          setKeuringCertificateId(rec?.certificateId || '');
          setKeuringLastInspectionDate(rec?.lastInspectionDate || '');
          setKeuringExpiry(rec?.expiryDate || '');
          setKeuringStation(rec?.station || '');
          setKeuringResult(rec?.result || 'passed');
          setKeuringNotes(rec?.notes || '');
        })
        .catch(() => {
          setKeuringRecordId(null);
          setKeuringCertificateId('');
          setKeuringLastInspectionDate('');
          setKeuringExpiry('');
          setKeuringStation('');
          setKeuringResult('passed');
          setKeuringNotes('');
        });
    } else {
      setName('');
      setUniqueId('');
      setGroupId(0);
      setPhone('');
      setModel('');
      setContact('');
      setCategory('truck');
      setCalendarId(0);
      setExpirationDate('');
      setDisabled(false);
      setExistingPhotos([]);
      setPlateNumber('');
      setVin('');
      setEngineNo('');
      setYear('');
      setInsuranceExpiry('');
      setPolicyProvider('');
      setPolicyNumber('');
      setCoverageLimit('');
      setInsuranceNotes('');
      setKeuringRecordId(null);
      setKeuringCertificateId('');
      setKeuringLastInspectionDate('');
      setKeuringExpiry('');
      setKeuringStation('');
      setKeuringResult('passed');
      setKeuringNotes('');
      setBrand('');
      setModelBuild('');
      setColor('');
      setTankSizeL('');
      setAssignedDriver('N/A');
      setPurchaseDate('');
      setCurrentReading('');
      setFuelType('Diesel');
      setServiceTrackedBy('km');
      setNotes('');
    }
  }, [isOpen, isEdit, device]);

  const toggleSection = (key) => setOpenSections(prev => ({ ...prev, [key]: !prev[key] }));

  const validate = () => {
    const errs = {};
    if (!name.trim()) errs.name = 'Device name is required';
    if (!uniqueId.trim()) errs.uniqueId = 'Device identifier (IMEI / Unique ID) is required';
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleFileSelect = (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    setPhotoError(null);
    setPhotoSuccess(null);

    const currentTotal = existingPhotos.length + selectedPhotos.length;
    const availableSlots = MAX_PHOTOS - currentTotal;

    if (availableSlots <= 0) {
      setPhotoError(`Maximum of ${MAX_PHOTOS} photos reached for this vehicle.`);
      return;
    }

    const validFiles = [];
    const newPreviews = [];

    for (const file of files) {
      if (validFiles.length >= availableSlots) {
        setPhotoError(`Only ${availableSlots} more photo(s) can be added (10 photos maximum).`);
        break;
      }
      if (!file.type.startsWith('image/')) {
        setPhotoError(`"${file.name}" is not a supported image file.`);
        continue;
      }
      if (file.size > MAX_FILE_SIZE_BYTES) {
        setPhotoError(`"${file.name}" exceeds the 10MB limit.`);
        continue;
      }
      validFiles.push(file);
      newPreviews.push(URL.createObjectURL(file));
    }

    setSelectedPhotos(prev => [...prev, ...validFiles]);
    setPreviewUrls(prev => [...prev, ...newPreviews]);

    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const removeSelectedPhoto = (index) => {
    URL.revokeObjectURL(previewUrls[index]);
    setSelectedPhotos(prev => prev.filter((_, i) => i !== index));
    setPreviewUrls(prev => prev.filter((_, i) => i !== index));
  };

  const handleDeleteExistingPhoto = async (photoId) => {
    if (!window.confirm('Delete this photo from the vehicle album?')) return;
    try {
      await deleteVehiclePhotoApi(device.id, photoId);
      setExistingPhotos(prev => prev.filter(p => p.id !== photoId));
      setPhotoSuccess('Photo deleted successfully.');
    } catch (err) {
      setPhotoError(err.message || 'Failed to delete photo.');
    }
  };

  const handleSave = async (e) => {
    if (e) e.preventDefault();
    if (isSubmittingRef.current) return;
    if (!validate()) return;

    isSubmittingRef.current = true;
    setSaving(true);
    setApiError(null);
    setPhotoError(null);
    setPhotoSuccess(null);

    // If device was already created in Traccar earlier, but photo upload failed, retry photo upload ONLY!
    const activeDevice = createdDevice || createdDeviceRef.current;
    if (activeDevice?.id) {
      setUploadingPhotos(true);
      try {
        if (selectedPhotos.length > 0) {
          await uploadVehiclePhotosApi(activeDevice.id, selectedPhotos);
        }
        onSaved?.(activeDevice);
        onClose();
        return;
      } catch (uploadErr) {
        setPhotoError(`Photo upload retry failed: ${uploadErr.message}. The vehicle #${activeDevice.id} was already registered in Traccar.`);
        return;
      } finally {
        setSaving(false);
        setUploadingPhotos(false);
        isSubmittingRef.current = false;
      }
    }

    const payload = {
      ...(isEdit ? device : {}),
      name: name.trim(),
      uniqueId: uniqueId.trim(),
      groupId: Number(groupId) || 0,
      phone: phone.trim() || null,
      model: model.trim() || null,
      contact: contact.trim() || null,
      category: category || 'default',
      calendarId: Number(calendarId) || 0,
      expirationTime: expirationDate ? new Date(expirationDate).toISOString() : null,
      disabled: Boolean(disabled),
      attributes: device?.attributes || {}
    };

    let targetDevice = null;
    try {
      // 1. Create or Update device in Traccar
      targetDevice = isEdit
        ? await traccarUpdateDevice(device.id, payload)
        : await traccarCreateDevice(payload);

      // Cache created device immediately in both state and ref to lock against duplicate creation
      if (!isEdit && targetDevice?.id) {
        createdDeviceRef.current = targetDevice;
        setCreatedDevice(targetDevice);
      }

      // 2. ONLY after Traccar succeeds, save optional Vehicle Details, Insurance & Keuring to backend DB
      if (targetDevice?.id) {
        const hasAnyDetails = Boolean(
          plateNumber.trim() || vin.trim() || engineNo.trim() || year ||
          brand.trim() || modelBuild.trim() || color.trim() || tankSizeL ||
          (assignedDriver && assignedDriver !== 'N/A') || purchaseDate || currentReading || notes.trim() || isEdit
        );

        const backendSaves = [];
        if (hasAnyDetails) {
          backendSaves.push(
            upsertVehicleDetailsApi(targetDevice.id, {
              plateNumber,
              brand,
              modelBuild,
              year,
              color,
              vin,
              engineNo,
              tankSizeL,
              assignedDriver: assignedDriver || 'N/A',
              purchaseDate,
              currentReading,
              fuelType,
              serviceTrackedBy,
              notes
            })
          );
        }
        if (insuranceExpiry || policyProvider.trim() || policyNumber.trim() || coverageLimit.trim() || insuranceNotes.trim()) {
          backendSaves.push(
            upsertInsuranceApi(targetDevice.id, {
              expiryDate: insuranceExpiry,
              policyProvider,
              policyNumber,
              coverageLimit,
              notes: insuranceNotes
            })
          );
        }
        if (insuranceFiles.length > 0) {
          backendSaves.push(
            uploadInsuranceDocsApi(targetDevice.id, insuranceFiles)
          );
        }
        const hasKeuringData = Boolean(
          keuringExpiry || keuringCertificateId.trim() || keuringStation.trim() || keuringNotes.trim() || keuringFile
        );
        if (hasKeuringData) {
          const keuringPayload = {
            deviceId: targetDevice.id,
            certificateId: keuringCertificateId.trim() || `KEUR-${targetDevice.id}`,
            lastInspectionDate: keuringLastInspectionDate || new Date().toISOString().split('T')[0],
            expiryDate: keuringExpiry || new Date(Date.now() + 365 * 86400000).toISOString().split('T')[0],
            station: keuringStation.trim() || 'Initial Registration',
            result: keuringResult || 'passed',
            notes: keuringNotes.trim(),
            file: keuringFile || undefined
          };
          backendSaves.push(
            keuringRecordId
              ? updateKeuringRecordApi(keuringRecordId, keuringPayload)
              : createKeuringRecordApi(keuringPayload)
          );
        }
        if (backendSaves.length > 0) {
          await Promise.all(backendSaves);
        }
      }

      // If user provided photos, upload them using the verified Traccar device ID
      if (selectedPhotos.length > 0 && targetDevice?.id) {
        setUploadingPhotos(true);
        try {
          await uploadVehiclePhotosApi(targetDevice.id, selectedPhotos);
        } catch (photoErr) {
          setPhotoError(
            `Vehicle "${targetDevice.name}" (ID #${targetDevice.id}) was successfully saved in Traccar, but photo upload failed: ${photoErr.message}. You can retry uploading the photos below without re-creating the vehicle.`
          );
          // Notify parent that vehicle was created/updated so table refreshes
          onSaved?.(targetDevice);
          return;
        } finally {
          setUploadingPhotos(false);
        }
      }

      onSaved?.(targetDevice);
      onClose();
    } catch (err) {
      setApiError(err.message || 'Operation failed on server');
    } finally {
      setSaving(false);
      setUploadingPhotos(false);
      isSubmittingRef.current = false;
    }
  };

  const totalPhotos = existingPhotos.length + selectedPhotos.length;
  const remainingSlots = MAX_PHOTOS - totalPhotos;

  return (
    <Modal
      isOpen={isOpen}
      onClose={saving || uploadingPhotos ? () => {} : onClose}
      title={
        createdDevice
          ? `Vehicle Created (#${createdDevice.id}) — Complete Photo Upload`
          : isEdit
          ? `Edit Device: ${device?.name || `#${device?.id}`}`
          : 'Add Device'
      }
      className="max-w-2xl"
      footer={
        <>
          <Button
            variant="secondary"
            onClick={onClose}
            disabled={saving || uploadingPhotos}
          >
            {createdDevice ? 'Done (Skip Photo Upload)' : 'Cancel'}
          </Button>

          <Button
            variant="primary"
            onClick={handleSave}
            disabled={saving || uploadingPhotos}
          >
            {saving || uploadingPhotos ? (
              <span className="flex items-center gap-1.5">
                <Loader2 className="w-4 h-4 animate-spin" />
                {uploadingPhotos ? 'Uploading Photos...' : 'Saving Vehicle...'}
              </span>
            ) : createdDevice ? (
              'Retry Photo Upload'
            ) : isEdit ? (
              'Save Changes'
            ) : (
              'Create Device'
            )}
          </Button>
        </>
      }
    >
      <div className="space-y-3.5">
        {/* Errors & Notices */}
        {apiError && (
          <div className="p-3 rounded-xl border border-rose-200 dark:border-rose-900/40 bg-rose-50 dark:bg-rose-950/20 text-rose-600 dark:text-rose-400 text-xs flex gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span className="break-all">{apiError}</span>
          </div>
        )}

        {photoError && (
          <div className="p-3 rounded-xl border border-amber-200 dark:border-amber-900/40 bg-amber-50 dark:bg-amber-950/20 text-amber-700 dark:text-amber-300 text-xs flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <div className="flex-1">
              <span className="font-semibold block mb-0.5">Photo Notice:</span>
              <span>{photoError}</span>
            </div>
          </div>
        )}

        {photoSuccess && (
          <div className="p-3 rounded-xl border border-emerald-200 dark:border-emerald-900/40 bg-emerald-50 dark:bg-emerald-950/20 text-emerald-600 dark:text-emerald-400 text-xs flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{photoSuccess}</span>
          </div>
        )}

        {/* Section 1: Required */}
        <Section
          title="Required Details"
          open={openSections.required}
          onToggle={() => toggleSection('required')}
        >
          <Field label="Name *" error={errors.name}>
            <input
              id="device-name"
              className={inputCls}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Scania R500 (V-102)"
              disabled={Boolean(createdDevice)}
            />
          </Field>

          <Field
            label="Identifier (IMEI / Unique ID) *"
            error={errors.uniqueId}
            hint="Hardware tracker IMEI, serial number, or mobile tracker ID"
          >
            <input
              id="device-uniqueId"
              className={inputCls}
              value={uniqueId}
              onChange={(e) => setUniqueId(e.target.value)}
              placeholder="e.g. 864501041234567"
              disabled={Boolean(createdDevice)}
            />
          </Field>
        </Section>

        {/* Section 2: Vehicle Photos Album (Max 10) */}
        <Section
          title="Vehicle Photos"
          badge={
            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-sky-100 dark:bg-sky-950/50 text-sky-600 dark:text-sky-400">
              {totalPhotos} / {MAX_PHOTOS}
            </span>
          }
          open={openSections.photos}
          onToggle={() => toggleSection('photos')}
        >
          {/* Existing Photos (during edit) */}
          {isEdit && (
            <div className="mb-3">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Current Album ({existingPhotos.length})
                </span>
                {loadingExistingPhotos && (
                  <span className="text-[11px] text-slate-400 flex items-center gap-1">
                    <Loader2 className="w-3 h-3 animate-spin" /> Loading photos...
                  </span>
                )}
              </div>

              {existingPhotos.length === 0 && !loadingExistingPhotos ? (
                <p className="text-xs text-slate-400 italic">No photos currently uploaded for this vehicle.</p>
              ) : (
                <div className="grid grid-cols-4 sm:grid-cols-5 gap-2">
                  {existingPhotos.map(photo => (
                    <div
                      key={photo.id}
                      className="group relative rounded-lg overflow-hidden border dark:border-slate-700 aspect-square bg-slate-100 dark:bg-slate-800"
                    >
                      <img
                        src={getPhotoFullUrl(photo.url || photo.filePath)}
                        alt={photo.originalName}
                        className="w-full h-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => handleDeleteExistingPhoto(photo.id)}
                        className="absolute top-1 right-1 p-1 bg-rose-600 text-white rounded-full opacity-0 group-hover:opacity-100 transition-opacity"
                        title="Delete photo"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Pending Selection / Upload Queue */}
          {remainingSlots > 0 ? (
            <div>
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept="image/jpeg,image/png,image/webp,image/gif"
                onChange={handleFileSelect}
                className="hidden"
              />

              <div
                onClick={() => fileInputRef.current?.click()}
                className="border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-sky-500 rounded-xl p-3 flex flex-col items-center justify-center cursor-pointer bg-slate-50/50 dark:bg-slate-900/30 transition-all text-center"
              >
                <UploadCloud className="w-6 h-6 text-sky-500 mb-1" />
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {isEdit ? 'Add more photos' : 'Attach vehicle photos'} ({remainingSlots} slots remaining)
                </span>
                <span className="text-[10px] text-slate-400">
                  PNG, JPG, WEBP, GIF up to 10MB each
                </span>
              </div>

              {selectedPhotos.length > 0 && (
                <div className="mt-2.5 space-y-1.5">
                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 block">
                    Queued for upload ({selectedPhotos.length}):
                  </span>
                  <div className="grid grid-cols-4 sm:grid-cols-5 gap-2">
                    {selectedPhotos.map((file, idx) => (
                      <div
                        key={idx}
                        className="relative rounded-lg overflow-hidden border dark:border-slate-700 aspect-square group bg-slate-200 dark:bg-slate-800"
                      >
                        <img
                          src={previewUrls[idx]}
                          alt={file.name}
                          className="w-full h-full object-cover"
                        />
                        <button
                          type="button"
                          onClick={() => removeSelectedPhoto(idx)}
                          className="absolute top-1 right-1 p-1 bg-black/70 hover:bg-rose-600 text-white rounded-full transition-colors"
                          title="Remove from queue"
                        >
                          <X className="w-3 h-3" />
                        </button>
                        <div className="absolute bottom-0 inset-x-0 bg-black/60 text-white text-[9px] px-1 py-0.5 truncate">
                          {file.name}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="p-3 bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/40 rounded-xl text-xs text-amber-700 dark:text-amber-300">
              Maximum photo limit reached (10/10 photos). Delete existing photos to upload new ones.
            </div>
          )}
        </Section>

        {/* Section 3: VIN & Registration (Optional) */}
        {!createdDevice && (
          <Section
            title="VIN & Registration"
            badge={<span className="text-[11px] font-medium text-slate-400">Optional</span>}
            open={openSections.vinReg}
            onToggle={() => toggleSection('vinReg')}
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="Plate Number">
                <input
                  className={inputCls}
                  value={plateNumber}
                  onChange={(e) => setPlateNumber(e.target.value)}
                  placeholder="e.g. MP09 AB 1234"
                />
              </Field>
              <Field label="VIN / Chassis No.">
                <input
                  className={inputCls}
                  value={vin}
                  onChange={(e) => setVin(e.target.value)}
                  placeholder="Chassis VIN"
                />
              </Field>
              <Field label="Engine No.">
                <input
                  className={inputCls}
                  value={engineNo}
                  onChange={(e) => setEngineNo(e.target.value)}
                  placeholder="Engine number"
                />
              </Field>
              <Field label="Manufacture Year">
                <input
                  type="number"
                  className={inputCls}
                  value={year}
                  onChange={(e) => setYear(e.target.value)}
                  placeholder="e.g. 2024"
                />
              </Field>
            </div>
          </Section>
        )}

        {/* Section 4: Insurance Details (Optional) */}
        {!createdDevice && (
          <Section
            title="Insurance Details"
            badge={<span className="text-[11px] font-medium text-slate-400">Optional</span>}
            open={openSections.insurance}
            onToggle={() => toggleSection('insurance')}
          >
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Field label="Policy Provider">
                  <input
                    className={inputCls}
                    value={policyProvider}
                    onChange={(e) => setPolicyProvider(e.target.value)}
                    placeholder="e.g. Allianz Global Fleet"
                  />
                </Field>
                <Field label="Policy Number">
                  <input
                    className={inputCls}
                    value={policyNumber}
                    onChange={(e) => setPolicyNumber(e.target.value)}
                    placeholder="e.g. POL-2026-001"
                  />
                </Field>
                <Field label="Coverage Limit">
                  <input
                    className={inputCls}
                    value={coverageLimit}
                    onChange={(e) => setCoverageLimit(e.target.value)}
                    placeholder="e.g. $2,000,000"
                  />
                </Field>
                <Field label="Expiry Date">
                  <input
                    type="date"
                    className={inputCls}
                    value={insuranceExpiry}
                    onChange={(e) => setInsuranceExpiry(e.target.value)}
                  />
                </Field>
              </div>
              <Field label="Policy File(s) (PDF / Image)">
                <input
                  type="file"
                  multiple
                  accept="application/pdf,image/jpeg,image/png,image/webp,image/gif"
                  onChange={(e) => setInsuranceFiles(Array.from(e.target.files || []))}
                  className="w-full text-xs text-slate-400 file:mr-2 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-sky-500/10 file:text-sky-500 file:font-semibold"
                />
                {insuranceFiles.length > 0 && (
                  <span className="block text-[11px] text-emerald-500 mt-1">
                    {insuranceFiles.length} file(s) selected
                  </span>
                )}
              </Field>
              <Field label="Notes">
                <textarea
                  rows={2}
                  className={inputCls}
                  value={insuranceNotes}
                  onChange={(e) => setInsuranceNotes(e.target.value)}
                  placeholder="Policy notes..."
                />
              </Field>
            </div>
          </Section>
        )}

        {/* Section 5: Keuring / Safety Inspection (Optional) */}
        {!createdDevice && (
          <Section
            title="Keuring / Safety Inspection"
            badge={<span className="text-[11px] font-medium text-slate-400">Optional</span>}
            open={openSections.keuring}
            onToggle={() => toggleSection('keuring')}
          >
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Field label="Certificate / Inspection ID">
                  <input
                    className={inputCls}
                    value={keuringCertificateId}
                    onChange={(e) => setKeuringCertificateId(e.target.value)}
                    placeholder="e.g. APK-NL-2026-90412"
                  />
                </Field>
                <Field label="Approved Inspection Station">
                  <input
                    className={inputCls}
                    value={keuringStation}
                    onChange={(e) => setKeuringStation(e.target.value)}
                    placeholder="e.g. DEKRA Technical Base"
                  />
                </Field>
                <Field label="Last Inspection Date">
                  <input
                    type="date"
                    className={inputCls}
                    value={keuringLastInspectionDate}
                    onChange={(e) => setKeuringLastInspectionDate(e.target.value)}
                  />
                </Field>
                <Field label="Expiry Date">
                  <input
                    type="date"
                    className={inputCls}
                    value={keuringExpiry}
                    onChange={(e) => setKeuringExpiry(e.target.value)}
                  />
                </Field>
              </div>
              <Field label="Inspection Outcome Result">
                <select
                  className={inputCls}
                  value={keuringResult}
                  onChange={(e) => setKeuringResult(e.target.value)}
                >
                  <option value="passed">Full Pass (Approved)</option>
                  <option value="conditional">Conditional Pass</option>
                  <option value="failed">Failed</option>
                </select>
              </Field>
              <Field label="Certificate File (PDF / Image)">
                <input
                  type="file"
                  accept="application/pdf,image/jpeg,image/png,image/webp,image/gif"
                  onChange={(e) => setKeuringFile(e.target.files?.[0] || null)}
                  className="w-full text-xs text-slate-400 file:mr-2 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-sky-500/10 file:text-sky-500 file:font-semibold"
                />
                {keuringFile && (
                  <span className="block text-[11px] text-emerald-500 mt-1 truncate">
                    {keuringFile.name}
                  </span>
                )}
              </Field>
              <Field label="Inspector Notes">
                <textarea
                  rows={2}
                  className={inputCls}
                  value={keuringNotes}
                  onChange={(e) => setKeuringNotes(e.target.value)}
                  placeholder="Emissions test results, brake measurements..."
                />
              </Field>
            </div>
          </Section>
        )}

        {/* Section 4: Technical Specs & Notes (Optional) */}
        {!createdDevice && (
          <Section
            title="Technical Specs & Notes"
            badge={<span className="text-[11px] font-medium text-slate-400">Optional</span>}
            open={openSections.specs}
            onToggle={() => toggleSection('specs')}
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="Brand">
                <input
                  className={inputCls}
                  value={brand}
                  onChange={(e) => setBrand(e.target.value)}
                  placeholder="e.g. Toyota, Scania"
                />
              </Field>
              <Field label="Model / Build">
                <input
                  className={inputCls}
                  value={modelBuild}
                  onChange={(e) => setModelBuild(e.target.value)}
                  placeholder="e.g. HiAce, R500"
                />
              </Field>
              <Field label="Color">
                <input
                  className={inputCls}
                  value={color}
                  onChange={(e) => setColor(e.target.value)}
                  placeholder="e.g. White"
                />
              </Field>
              <Field label="Tank Size (L)">
                <input
                  type="number"
                  step="0.1"
                  className={inputCls}
                  value={tankSizeL}
                  onChange={(e) => setTankSizeL(e.target.value)}
                  placeholder="e.g. 80"
                />
              </Field>
              <Field label="Assigned Driver">
                <select
                  className={inputCls}
                  value={assignedDriver || 'N/A'}
                  onChange={(e) => setAssignedDriver(e.target.value)}
                >
                  <option value="N/A">N/A</option>
                  {driversList.map(drv => (
                    <option key={drv.id} value={drv.name}>
                      {drv.name}{drv.uniqueId ? ` (${drv.uniqueId})` : ''}
                    </option>
                  ))}
                  {assignedDriver &&
                    assignedDriver !== 'N/A' &&
                    !driversList.some(drv => drv.name === assignedDriver) && (
                      <option value={assignedDriver}>{assignedDriver}</option>
                    )}
                </select>
              </Field>
              <Field label="Purchase Date">
                <input
                  type="date"
                  className={inputCls}
                  value={purchaseDate}
                  onChange={(e) => setPurchaseDate(e.target.value)}
                />
              </Field>
              <Field label="Current Reading">
                <input
                  type="number"
                  step="0.1"
                  className={inputCls}
                  value={currentReading}
                  onChange={(e) => setCurrentReading(e.target.value)}
                  placeholder="e.g. 45200"
                />
              </Field>
              <Field label="Fuel Type">
                <select
                  className={inputCls}
                  value={fuelType}
                  onChange={(e) => setFuelType(e.target.value)}
                >
                  <option value="Diesel">Diesel</option>
                  <option value="Petrol">Petrol</option>
                  <option value="Electric">Electric</option>
                  <option value="Hybrid">Hybrid</option>
                  <option value="CNG">CNG</option>
                </select>
              </Field>
              <Field label="Service Tracked By">
                <select
                  className={inputCls}
                  value={serviceTrackedBy}
                  onChange={(e) => setServiceTrackedBy(e.target.value)}
                >
                  <option value="km">Kilometers (km)</option>
                  <option value="hours">Engine Hours</option>
                </select>
              </Field>
            </div>
            <Field label="Notes (tyre sizes, key location, anything else)">
              <textarea
                rows={3}
                className={inputCls}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Tyre sizes, spare key location, service notes..."
              />
            </Field>
          </Section>
        )}

        {/* Section 5: Extra */}
        {!createdDevice && (
          <Section
            title="Extra Details"
            open={openSections.extra}
            onToggle={() => toggleSection('extra')}
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="Group Parent">
                <select
                  id="device-group"
                  className={inputCls}
                  value={groupId}
                  onChange={(e) => setGroupId(Number(e.target.value) || 0)}
                >
                  <option value={0}>None</option>
                  {groups.map(g => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                    </option>
                  ))}
                </select>
              </Field>

              <Field label="Device Category">
                <select
                  id="device-category"
                  className={inputCls}
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                >
                  {CATEGORIES.map(c => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </Field>

              <Field label="Phone">
                <input
                  id="device-phone"
                  type="tel"
                  inputMode="numeric"
                  className={inputCls}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))}
                  placeholder="e.g. 5978881234"
                />
              </Field>

              <Field label="Model">
                <input
                  id="device-model"
                  className={inputCls}
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  placeholder="e.g. Teltonika FMB920"
                />
              </Field>

              <Field label="Contact">
                <input
                  id="device-contact"
                  className={inputCls}
                  value={contact}
                  onChange={(e) => setContact(e.target.value)}
                  placeholder="Driver or manager contact"
                />
              </Field>

              <Field label="Calendar">
                <select
                  id="device-calendar"
                  className={inputCls}
                  value={calendarId}
                  onChange={(e) => setCalendarId(Number(e.target.value) || 0)}
                >
                  <option value={0}>None</option>
                  {calendars.map(c => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </Field>

              <Field label="Expiration Date">
                <input
                  id="device-expiration"
                  type="date"
                  className={inputCls}
                  value={expirationDate}
                  onChange={(e) => setExpirationDate(e.target.value)}
                />
              </Field>

              <div className="flex items-center pt-5">
                <label className="flex items-center gap-2 cursor-pointer text-sm text-slate-700 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={disabled}
                    onChange={(e) => setDisabled(e.target.checked)}
                    className="w-4 h-4 accent-sky-500 rounded"
                  />
                  <span className="font-medium">Disabled</span>
                </label>
              </div>
            </div>
          </Section>
        )}
      </div>
    </Modal>
  );
}
