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

export async function getPlannerTasksApi(deviceId = null) {
  const query = deviceId ? `?deviceId=${encodeURIComponent(deviceId)}` : '';
  const res = await fetch(buildUrl(`/api/planner${query}`), {
    method: 'GET',
    credentials: 'include'
  });
  return await handleJsonResponse(res, 'Fetch planner tasks');
}

export async function createPlannerTaskApi(payload) {
  const res = await fetch(buildUrl('/api/planner'), {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload || {})
  });
  return await handleJsonResponse(res, 'Create planner task');
}

export async function updatePlannerTaskApi(id, payload) {
  if (!id) throw new Error('Planner task ID is required');
  const res = await fetch(buildUrl(`/api/planner/${id}`), {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload || {})
  });
  return await handleJsonResponse(res, 'Update planner task');
}

export async function updatePlannerStatusApi(id, status) {
  if (!id) throw new Error('Planner task ID is required');
  const res = await fetch(buildUrl(`/api/planner/${id}/status`), {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status })
  });
  return await handleJsonResponse(res, 'Update planner status');
}

export async function deletePlannerTaskApi(id) {
  if (!id) throw new Error('Planner task ID is required');
  const res = await fetch(buildUrl(`/api/planner/${id}`), {
    method: 'DELETE',
    credentials: 'include'
  });
  return await handleJsonResponse(res, 'Delete planner task');
}

