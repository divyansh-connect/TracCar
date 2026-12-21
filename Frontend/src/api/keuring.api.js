import { PHOTO_API_BASE } from './photo.api';

function buildUrl(endpoint) {
  const clean = endpoint.replace(/^\/+/, '');
  return `${PHOTO_API_BASE}/${clean}`;
}

async function handleJsonResponse(res, actionLabel) {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.message || `${actionLabel} failed (${res.status})`);
  }
  return data;
}

export const getKeuringRecordsApi = async (deviceId = null) => {
  const query = deviceId ? `?deviceId=${encodeURIComponent(deviceId)}` : '';
  const res = await fetch(buildUrl(`/api/keuring${query}`), {
    method: 'GET',
    credentials: 'include'
  });
  return await handleJsonResponse(res, 'Fetch keuring records');
};

const buildKeuringFormData = (recordData) => {
  const formData = new FormData();
  if (recordData.deviceId !== undefined) formData.append('deviceId', String(recordData.deviceId));
  if (recordData.vehicleId !== undefined && recordData.deviceId === undefined) {
    formData.append('deviceId', String(recordData.vehicleId));
  }
  if (recordData.certificateId !== undefined) formData.append('certificateId', recordData.certificateId);
  if (recordData.lastInspectionDate !== undefined) formData.append('lastInspectionDate', recordData.lastInspectionDate || '');
  if (recordData.expiryDate !== undefined) formData.append('expiryDate', recordData.expiryDate);
  if (recordData.station !== undefined) formData.append('station', recordData.station);
  if (recordData.result !== undefined) formData.append('result', recordData.result);
  if (recordData.inspectorName !== undefined) formData.append('inspectorName', recordData.inspectorName || '');
  if (recordData.notes !== undefined) formData.append('notes', recordData.notes || '');
  if (recordData.file) {
    formData.append('file', recordData.file);
  }
  return formData;
};

export const createKeuringRecordApi = async (recordData) => {
  const formData = buildKeuringFormData(recordData);
  const res = await fetch(buildUrl('/api/keuring'), {
    method: 'POST',
    credentials: 'include',
    body: formData
  });
  return await handleJsonResponse(res, 'Create keuring record');
};

export const updateKeuringRecordApi = async (id, recordData) => {
  if (!id) throw new Error('Keuring record ID is required');
  const formData = buildKeuringFormData(recordData);
  const res = await fetch(buildUrl(`/api/keuring/${id}`), {
    method: 'PUT',
    credentials: 'include',
    body: formData
  });
  return await handleJsonResponse(res, 'Update keuring record');
};

export const deleteKeuringRecordApi = async (id) => {
  if (!id) throw new Error('Keuring record ID is required');
  const res = await fetch(buildUrl(`/api/keuring/${id}`), {
    method: 'DELETE',
    credentials: 'include'
  });
  return await handleJsonResponse(res, 'Delete keuring record');
};

export const deleteKeuringByDeviceApi = async (deviceId) => {
  if (!deviceId) throw new Error('deviceId is required');
  const res = await fetch(buildUrl(`/api/keuring/device/${deviceId}`), {
    method: 'DELETE',
    credentials: 'include'
  });
  return await handleJsonResponse(res, 'Delete device keuring records');
};
