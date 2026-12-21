import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Image as ImageIcon,
  UploadCloud,
  Trash2,
  X,
  Loader2,
  AlertCircle,
  CheckCircle2,
  ZoomIn,
  Eye,
  Plus,
  RefreshCw,
  HardDrive
} from 'lucide-react';
import Modal from '../../components/ui/Modal';
import Button from '../../components/ui/Button';
import {
  getVehiclePhotosApi,
  uploadVehiclePhotosApi,
  deleteVehiclePhotoApi,
  getPhotoFullUrl
} from '../../api/photo.api';

const MAX_PHOTOS = 10;
const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10MB

function formatBytes(bytes, decimals = 1) {
  if (!bytes) return '0 B';
  const k = 1024;
  const dm = decimals < 0 ? 0 : decimals;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
}

export default function VehicleAlbumModal({
  isOpen,
  onClose,
  vehicle
}) {
  const [photos, setPhotos] = useState([]);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [error, setError] = useState(null);
  const [successNotice, setSuccessNotice] = useState(null);

  // Pending files selected for upload
  const [pendingFiles, setPendingFiles] = useState([]);
  const [previewUrls, setPreviewUrls] = useState([]);

  // Lightbox / Fullscreen preview
  const [previewPhoto, setPreviewPhoto] = useState(null);

  const fileInputRef = useRef(null);

  // Load photos for this device
  const fetchPhotos = useCallback(async () => {
    if (!vehicle?.id) return;
    setLoading(true);
    setError(null);
    try {
      const res = await getVehiclePhotosApi(vehicle.id);
      if (res.success) {
        setPhotos(res.data);
      } else if (res.error) {
        setError(`Unable to connect to Photo Service: ${res.error}`);
      }
    } catch (err) {
      setError(err.message || 'Failed to load photos');
    } finally {
      setLoading(false);
    }
  }, [vehicle?.id]);

  useEffect(() => {
    if (isOpen && vehicle?.id) {
      setPhotos([]);
      setPendingFiles([]);
      setPreviewUrls([]);
      setError(null);
      setSuccessNotice(null);
      setPreviewPhoto(null);
      fetchPhotos();
    }
  }, [isOpen, vehicle?.id, fetchPhotos]);

  // Clean up object URLs when unmounting or files change
  useEffect(() => {
    return () => {
      previewUrls.forEach(url => URL.revokeObjectURL(url));
    };
  }, [previewUrls]);

  const handleFileSelect = (e) => {
    const selected = Array.from(e.target.files || []);
    if (selected.length === 0) return;

    setError(null);
    setSuccessNotice(null);

    const currentCount = photos.length + pendingFiles.length;
    const availableSlots = MAX_PHOTOS - currentCount;

    if (availableSlots <= 0) {
      setError(`Vehicle already has the maximum of ${MAX_PHOTOS} photos.`);
      return;
    }

    const validNewFiles = [];
    const newPreviews = [];

    for (const file of selected) {
      if (validNewFiles.length >= availableSlots) {
        setError(`Maximum limit reached. Only ${availableSlots} more photo(s) can be selected.`);
        break;
      }

      // Validate type
      if (!file.type.startsWith('image/')) {
        setError(`"${file.name}" is not a valid image format.`);
        continue;
      }

      // Validate size
      if (file.size > MAX_FILE_SIZE_BYTES) {
        setError(`"${file.name}" exceeds the 10MB limit.`);
        continue;
      }

      validNewFiles.push(file);
      newPreviews.push(URL.createObjectURL(file));
    }

    setPendingFiles(prev => [...prev, ...validNewFiles]);
    setPreviewUrls(prev => [...prev, ...newPreviews]);

    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const removePendingFile = (index) => {
    URL.revokeObjectURL(previewUrls[index]);
    setPendingFiles(prev => prev.filter((_, i) => i !== index));
    setPreviewUrls(prev => prev.filter((_, i) => i !== index));
  };

  const handleUpload = async () => {
    if (pendingFiles.length === 0) return;

    setUploading(true);
    setError(null);
    setSuccessNotice(null);

    try {
      const res = await uploadVehiclePhotosApi(vehicle.id, pendingFiles);
      setSuccessNotice(`Successfully uploaded ${res.count || pendingFiles.length} photo(s).`);
      // Clear pending
      previewUrls.forEach(url => URL.revokeObjectURL(url));
      setPendingFiles([]);
      setPreviewUrls([]);
      await fetchPhotos();
    } catch (err) {
      setError(err.message || 'Failed to upload photos.');
    } finally {
      setUploading(false);
    }
  };

  const handleDeletePhoto = async (photoId) => {
    if (!window.confirm('Are you sure you want to delete this photo? This cannot be undone.')) {
      return;
    }

    setDeletingId(photoId);
    setError(null);
    setSuccessNotice(null);

    try {
      await deleteVehiclePhotoApi(vehicle.id, photoId);
      setSuccessNotice('Photo deleted successfully.');
      setPhotos(prev => prev.filter(p => p.id !== photoId));
      if (previewPhoto?.id === photoId) {
        setPreviewPhoto(null);
      }
    } catch (err) {
      setError(err.message || 'Failed to delete photo.');
    } finally {
      setDeletingId(null);
    }
  };

  const remainingSlots = MAX_PHOTOS - photos.length - pendingFiles.length;
  const capacityPercent = Math.min(100, Math.round((photos.length / MAX_PHOTOS) * 100));

  return (
    <Modal
      isOpen={isOpen}
      onClose={uploading ? () => {} : onClose}
      title={
        <div className="flex items-center justify-between w-full pr-4">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-sky-50 dark:bg-sky-950/40 text-sky-500 border border-sky-100 dark:border-sky-900/40 shadow-xs">
              <ImageIcon className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  Vehicle Photos: {vehicle?.name || `Vehicle #${vehicle?.id}`}
                </span>
                <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-sky-100 dark:bg-sky-950/60 text-sky-600 dark:text-sky-400 border border-sky-200 dark:border-sky-900/60 shadow-2xs">
                  {photos.length} / {MAX_PHOTOS} Photos
                </span>
              </div>
              <span className="block text-[11px] font-mono text-slate-400 mt-0.5">
                Identifier (IMEI): {vehicle?.uniqueId || '-'}
              </span>
            </div>
          </div>
        </div>
      }
      className="max-w-3xl"
      footer={
        <div className="w-full flex items-center justify-between">
          <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2">
            <span className="font-semibold text-slate-700 dark:text-slate-200">
              {photos.length} / {MAX_PHOTOS} Stored Photos
            </span>
            {remainingSlots <= 0 ? (
              <span className="text-[11px] font-semibold text-amber-600 bg-amber-50 dark:bg-amber-950/40 px-2.5 py-0.5 rounded-full border border-amber-200 dark:border-amber-900/40">
                Album Full (10/10)
              </span>
            ) : (
              <span className="text-[11px] text-slate-400">
                ({remainingSlots} slots remaining)
              </span>
            )}
          </div>
          <Button variant="secondary" onClick={onClose} disabled={uploading}>
            Close
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        {/* Capacity Bar */}
        <div className="w-full bg-slate-100 dark:bg-slate-800 h-1.5 rounded-full overflow-hidden">
          <div
            className={`h-full transition-all duration-300 rounded-full ${
              capacityPercent >= 100
                ? 'bg-amber-500'
                : 'bg-sky-500'
            }`}
            style={{ width: `${capacityPercent}%` }}
          />
        </div>

        {/* Alerts & Feedback */}
        {error && (
          <div className="p-3 rounded-xl border border-rose-200 dark:border-rose-900/40 bg-rose-50 dark:bg-rose-950/20 text-rose-600 dark:text-rose-400 text-xs flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
            <button onClick={() => setError(null)} className="p-1 hover:opacity-75">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {successNotice && (
          <div className="p-3 rounded-xl border border-emerald-200 dark:border-emerald-900/40 bg-emerald-50 dark:bg-emerald-950/20 text-emerald-600 dark:text-emerald-400 text-xs flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{successNotice}</span>
            </div>
            <button onClick={() => setSuccessNotice(null)} className="p-1 hover:opacity-75">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Existing Photos Grid */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                Vehicle Photos
              </h4>
              <span className="text-[11px] font-bold text-sky-600 dark:text-sky-400 bg-sky-50 dark:bg-sky-950/40 px-2 py-0.5 rounded-md border border-sky-100 dark:border-sky-900/40">
                {photos.length} / {MAX_PHOTOS}
              </span>
            </div>
            <button
              onClick={fetchPhotos}
              disabled={loading}
              title="Refresh photos"
              className="p-1 text-slate-400 hover:text-sky-500 rounded transition-colors text-xs flex items-center gap-1"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>

          {loading && photos.length === 0 ? (
            <div className="py-12 flex flex-col items-center justify-center gap-2 text-slate-400 text-xs">
              <Loader2 className="w-6 h-6 animate-spin text-sky-500" />
              <span>Loading vehicle photos...</span>
            </div>
          ) : photos.length === 0 ? (
            <div className="py-8 px-4 border border-dashed dark:border-slate-800 rounded-xl flex flex-col items-center justify-center text-center text-slate-400">
              <ImageIcon className="w-10 h-10 text-slate-300 dark:text-slate-700 mb-2" />
              <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
                No photos in this vehicle's album yet.
              </p>
              <p className="text-[11px] text-slate-400 max-w-sm mt-0.5">
                Upload up to 10 photos (JPEG, PNG, WEBP, GIF up to 10MB each) using the upload section below.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3.5">
              {photos.map((photo) => {
                const fullUrl = getPhotoFullUrl(photo.url || photo.filePath);
                const isDeleting = deletingId === photo.id;

                return (
                  <div
                    key={photo.id}
                    className="group relative rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 aspect-square flex flex-col"
                  >
                    <img
                      src={fullUrl}
                      alt={photo.originalName || 'Vehicle photo'}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                      loading="lazy"
                    />

                    {/* Overlay with Actions */}
                    <div className="absolute inset-0 bg-slate-950/60 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col justify-between p-2">
                      <div className="flex justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => setPreviewPhoto(photo)}
                          className="p-1.5 rounded-lg bg-white/20 hover:bg-white/40 text-white backdrop-blur-sm transition-colors"
                          title="View Full Size"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeletePhoto(photo.id)}
                          disabled={isDeleting}
                          className="p-1.5 rounded-lg bg-rose-500/80 hover:bg-rose-600 text-white backdrop-blur-sm transition-colors"
                          title="Delete Photo"
                        >
                          {isDeleting ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Trash2 className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>

                      <div className="text-[10px] text-slate-200 truncate font-medium bg-black/40 backdrop-blur-sm px-1.5 py-0.5 rounded">
                        <span className="block truncate">{photo.originalName}</span>
                        <span className="text-[9px] text-slate-400">
                          {formatBytes(photo.size)} • {new Date(photo.createdAt).toLocaleDateString()}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Upload Section */}
        {photos.length < MAX_PHOTOS && (
          <div className="border-t dark:border-slate-800 pt-4">
            <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-2">
              Add Photos (Max {remainingSlots} more)
            </h4>

            {/* Hidden native input */}
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp,image/gif"
              onChange={handleFileSelect}
              className="hidden"
            />

            {/* File Dropzone Button */}
            <div
              onClick={() => fileInputRef.current?.click()}
              className="border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-sky-500 dark:hover:border-sky-500 rounded-xl p-4 flex flex-col items-center justify-center cursor-pointer bg-slate-50/50 dark:bg-slate-900/30 hover:bg-sky-50/20 dark:hover:bg-sky-950/20 transition-all text-center"
            >
              <UploadCloud className="w-7 h-7 text-sky-500 mb-1" />
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                Click to browse vehicle photos
              </span>
              <span className="text-[11px] text-slate-400 mt-0.5">
                Supports JPG, PNG, WEBP, GIF (up to 10MB per file)
              </span>
            </div>

            {/* Pending Previews Queue */}
            {pendingFiles.length > 0 && (
              <div className="mt-3 space-y-2">
                <div className="flex items-center justify-between text-xs font-medium text-slate-600 dark:text-slate-300">
                  <span>Selected Photos ({pendingFiles.length})</span>
                  <button
                    onClick={() => {
                      previewUrls.forEach(url => URL.revokeObjectURL(url));
                      setPendingFiles([]);
                      setPreviewUrls([]);
                    }}
                    className="text-rose-500 hover:underline text-[11px]"
                  >
                    Clear selection
                  </button>
                </div>

                <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-2">
                  {pendingFiles.map((file, idx) => (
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
                        onClick={() => removePendingFile(idx)}
                        className="absolute top-1 right-1 p-1 bg-black/60 hover:bg-rose-600 text-white rounded-full transition-colors"
                        title="Remove"
                      >
                        <X className="w-3 h-3" />
                      </button>
                      <div className="absolute bottom-0 inset-x-0 bg-black/60 text-white text-[9px] px-1 py-0.5 truncate">
                        {file.name}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex justify-end pt-2">
                  <Button
                    variant="primary"
                    onClick={handleUpload}
                    disabled={uploading}
                    className="flex items-center gap-1.5"
                  >
                    {uploading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Uploading {pendingFiles.length} photo(s)...
                      </>
                    ) : (
                      <>
                        <UploadCloud className="w-4 h-4" />
                        Upload {pendingFiles.length} Photo{pendingFiles.length > 1 ? 's' : ''}
                      </>
                    )}
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Lightbox Modal */}
        {previewPhoto && (
          <div
            className="fixed inset-0 z-60 bg-black/85 backdrop-blur-md flex items-center justify-center p-4"
            onClick={() => setPreviewPhoto(null)}
          >
            <div
              className="relative max-w-4xl max-h-[85vh] flex flex-col items-center"
              onClick={e => e.stopPropagation()}
            >
              <button
                onClick={() => setPreviewPhoto(null)}
                className="absolute -top-10 right-0 p-1.5 text-white/80 hover:text-white rounded-lg bg-white/10 hover:bg-white/20 transition-colors"
                title="Close Lightbox"
              >
                <X className="w-5 h-5" />
              </button>
              <img
                src={getPhotoFullUrl(previewPhoto.url || previewPhoto.filePath)}
                alt={previewPhoto.originalName}
                className="max-h-[75vh] w-auto rounded-xl object-contain shadow-2xl"
              />
              <div className="mt-3 text-center text-white text-xs">
                <p className="font-semibold">{previewPhoto.originalName}</p>
                <p className="text-slate-400 text-[11px]">
                  {formatBytes(previewPhoto.size)} • Uploaded {new Date(previewPhoto.createdAt).toLocaleString()}
                </p>
              </div>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
