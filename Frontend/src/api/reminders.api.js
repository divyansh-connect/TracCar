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

export async function getRemindersApi(deviceId = null) {
  const query = deviceId ? `?deviceId=${encodeURIComponent(deviceId)}` : '';
  const res = await fetch(buildUrl(`/api/reminders${query}`), {
    method: 'GET',
    credentials: 'include'
  });
  return await handleJsonResponse(res, 'Fetch reminders');
}

export async function createReminderApi(payload) {
  const res = await fetch(buildUrl('/api/reminders'), {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload || {})
  });
  return await handleJsonResponse(res, 'Create reminder');
}

export async function updateReminderApi(id, payload) {
  if (!id) throw new Error('Reminder ID is required');
  const res = await fetch(buildUrl(`/api/reminders/${id}`), {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload || {})
  });
  return await handleJsonResponse(res, 'Update reminder');
}

export async function renewReminderApi(id) {
  if (!id) throw new Error('Reminder ID is required');
  const res = await fetch(buildUrl(`/api/reminders/${id}/renew`), {
    method: 'POST',
    credentials: 'include'
  });
  return await handleJsonResponse(res, 'Renew reminder');
}

export async function deleteReminderApi(id) {
  if (!id) throw new Error('Reminder ID is required');
  const res = await fetch(buildUrl(`/api/reminders/${id}`), {
    method: 'DELETE',
    credentials: 'include'
  });
  return await handleJsonResponse(res, 'Delete reminder');
}

