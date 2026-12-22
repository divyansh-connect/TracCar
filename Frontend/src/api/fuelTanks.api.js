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

export async function getFuelTanksApi(userId = null) {
  const query = userId ? `?userId=${encodeURIComponent(userId)}` : '';
  const res = await fetch(buildUrl(`/api/fuel-tanks${query}`), {
    method: 'GET',
    credentials: 'include'
  });
  return await handleJsonResponse(res, 'Fetch fuel tanks');
}

export async function createFuelTankApi(payload) {
  const res = await fetch(buildUrl('/api/fuel-tanks'), {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload || {})
  });
  return await handleJsonResponse(res, 'Create fuel tank');
}

export async function recordTankDeliveryApi(tankId, payload) {
  if (!tankId) throw new Error('Tank ID is required');
  const res = await fetch(buildUrl(`/api/fuel-tanks/${tankId}/delivery`), {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload || {})
  });
  return await handleJsonResponse(res, 'Record tank delivery');
}

export async function correctTankLevelApi(tankId, payload) {
  if (!tankId) throw new Error('Tank ID is required');
  const res = await fetch(buildUrl(`/api/fuel-tanks/${tankId}/correct`), {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload || {})
  });
  return await handleJsonResponse(res, 'Correct tank level');
}

export async function deleteFuelTankApi(tankId) {
  if (!tankId) throw new Error('Tank ID is required');
  const res = await fetch(buildUrl(`/api/fuel-tanks/${tankId}`), {
    method: 'DELETE',
    credentials: 'include'
  });
  return await handleJsonResponse(res, 'Delete fuel tank');
}

export async function deleteFuelTankEntryApi(entryId) {
  if (!entryId) throw new Error('Entry ID is required');
  const res = await fetch(buildUrl(`/api/fuel-tanks/entries/${entryId}`), {
    method: 'DELETE',
    credentials: 'include'
  });
  return await handleJsonResponse(res, 'Delete tank entry');
}

