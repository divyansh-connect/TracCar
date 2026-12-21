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

export const getInsuranceApi = async () => {
  const res = await fetch(buildUrl('/api/insurance'), {
    method: 'GET',
    credentials: 'include'
  });
  return await handleJsonResponse(res, 'Fetch insurance policies');
};

export const getVehicleInsuranceApi = async (deviceId) => {
  if (!deviceId) throw new Error('deviceId is required');
  const res = await fetch(buildUrl(`/api/insurance/${deviceId}`), {
    method: 'GET',
    credentials: 'include'
  });
  return await handleJsonResponse(res, 'Fetch vehicle insurance');
};

export const upsertInsuranceApi = async (deviceId, payload) => {
  if (!deviceId) throw new Error('deviceId is required');
  const res = await fetch(buildUrl(`/api/insurance/${deviceId}`), {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload || {})
  });
  return await handleJsonResponse(res, 'Save vehicle insurance');
};

export const renewInsuranceApi = async (deviceId) => {
  if (!deviceId) throw new Error('deviceId is required');
  const res = await fetch(buildUrl(`/api/insurance/${deviceId}/renew`), {
    method: 'POST',
    credentials: 'include'
  });
  return await handleJsonResponse(res, 'Renew insurance');
};

export const updateInsuranceDateApi = async (deviceId, insuranceExpiry) => {
  return await upsertInsuranceApi(deviceId, { expiryDate: insuranceExpiry });
};

export const uploadInsuranceDocsApi = async (deviceId, files) => {
  if (!deviceId) throw new Error('deviceId is required');
  if (!files || files.length === 0) throw new Error('No files selected');

  const formData = new FormData();
  Array.from(files).forEach(f => formData.append('files', f));

  const res = await fetch(buildUrl(`/api/insurance/${deviceId}/documents`), {
    method: 'POST',
    credentials: 'include',
    body: formData
  });
  return await handleJsonResponse(res, 'Upload insurance documents');
};

export const deleteInsuranceDocApi = async (deviceId, docId) => {
  if (!deviceId || !docId) throw new Error('deviceId and docId are required');
  const res = await fetch(buildUrl(`/api/insurance/${deviceId}/documents/${docId}`), {
    method: 'DELETE',
    credentials: 'include'
  });
  return await handleJsonResponse(res, 'Delete insurance document');
};

export const deleteInsuranceApi = async (deviceId) => {
  if (!deviceId) throw new Error('deviceId is required');
  const res = await fetch(buildUrl(`/api/insurance/${deviceId}`), {
    method: 'DELETE',
    credentials: 'include'
  });
  return await handleJsonResponse(res, 'Delete insurance policy');
};
