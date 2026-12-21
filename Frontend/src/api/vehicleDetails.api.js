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

export async function getAllVehicleDetailsApi() {
  const res = await fetch(buildUrl('/api/vehicles/details'), {
    method: 'GET',
    credentials: 'include'
  });
  return await handleJsonResponse(res, 'Fetch all vehicle details');
}

export async function getVehicleDetailsByDeviceApi(deviceId) {
  if (!deviceId) throw new Error('deviceId is required');
  const res = await fetch(buildUrl(`/api/vehicles/${deviceId}/details`), {
    method: 'GET',
    credentials: 'include'
  });
  return await handleJsonResponse(res, 'Fetch vehicle details');
}

export async function upsertVehicleDetailsApi(deviceId, payload) {
  if (!deviceId) throw new Error('deviceId is required');
  const res = await fetch(buildUrl(`/api/vehicles/${deviceId}/details`), {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload || {})
  });
  return await handleJsonResponse(res, 'Save vehicle details');
}

export async function deleteVehicleDetailsApi(deviceId) {
  if (!deviceId) throw new Error('deviceId is required');
  const res = await fetch(buildUrl(`/api/vehicles/${deviceId}/details`), {
    method: 'DELETE',
    credentials: 'include'
  });
  return await handleJsonResponse(res, 'Delete vehicle details');
}

