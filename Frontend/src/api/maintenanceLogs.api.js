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

export async function getMaintenanceServiceLogsApi(deviceId = null) {
  const query = deviceId ? `?deviceId=${encodeURIComponent(deviceId)}` : '';
  const res = await fetch(buildUrl(`/api/maintenance-logs${query}`), {
    method: 'GET',
    credentials: 'include'
  });
  return await handleJsonResponse(res, 'Fetch maintenance logs');
}

export async function createMaintenanceServiceLogApi(payload) {
  const res = await fetch(buildUrl('/api/maintenance-logs'), {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload || {})
  });
  return await handleJsonResponse(res, 'Create maintenance log');
}

export async function updateMaintenanceServiceLogApi(id, payload) {
  if (!id) throw new Error('Maintenance log ID is required');
  const res = await fetch(buildUrl(`/api/maintenance-logs/${id}`), {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload || {})
  });
  return await handleJsonResponse(res, 'Update maintenance log');
}

export async function updateMaintenanceServiceStatusApi(id, status) {
  if (!id) throw new Error('Maintenance log ID is required');
  const res = await fetch(buildUrl(`/api/maintenance-logs/${id}/status`), {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status })
  });
  return await handleJsonResponse(res, 'Update maintenance status');
}

export async function deleteMaintenanceServiceLogApi(id) {
  if (!id) throw new Error('Maintenance log ID is required');
  const res = await fetch(buildUrl(`/api/maintenance-logs/${id}`), {
    method: 'DELETE',
    credentials: 'include'
  });
  return await handleJsonResponse(res, 'Delete maintenance log');
}

