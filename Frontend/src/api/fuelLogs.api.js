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

export async function getFuelRefillLogsApi(deviceId = null) {
  const query = deviceId ? `?deviceId=${encodeURIComponent(deviceId)}` : '';
  const res = await fetch(buildUrl(`/api/fuel-logs${query}`), {
    method: 'GET',
    credentials: 'include'
  });
  return await handleJsonResponse(res, 'Fetch fuel logs');
}

export async function createFuelRefillLogApi(payload) {
  const res = await fetch(buildUrl('/api/fuel-logs'), {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload || {})
  });
  return await handleJsonResponse(res, 'Create fuel log');
}

export async function updateFuelRefillLogApi(id, payload) {
  if (!id) throw new Error('Fuel log ID is required');
  const res = await fetch(buildUrl(`/api/fuel-logs/${id}`), {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload || {})
  });
  return await handleJsonResponse(res, 'Update fuel log');
}

export async function deleteFuelRefillLogApi(id) {
  if (!id) throw new Error('Fuel log ID is required');
  const res = await fetch(buildUrl(`/api/fuel-logs/${id}`), {
    method: 'DELETE',
    credentials: 'include'
  });
  return await handleJsonResponse(res, 'Delete fuel log');
}

