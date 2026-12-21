const rawBaseUrl = (import.meta.env.VITE_TRACCAR_BASE_URL || '').trim().replace(/\/+$/, '');
const isLocalhost = typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

// In local development (localhost / 127.0.0.1), use relative path ('') so Vite proxy routes all /api requests (and cookies) same-origin.
// In production or custom origin environments, rawBaseUrl is used.
export const TRACCAR_BASE_URL = isLocalhost ? '' : rawBaseUrl;



function triggerUnauthorized() {
  try {
    localStorage.removeItem('traccar_safe_user');
  } catch (e) {}
  window.dispatchEvent(new CustomEvent('auth:unauthorized'));
}

async function handleResponse(response, contextMessage = 'API Request') {
  if (response.status === 401 || response.status === 403) {
    triggerUnauthorized();
    throw new Error('Session expired or unauthorized. Please log in again.');
  }

  if (response.status === 204) {
    return true;
  }

  if (!response.ok) {
    let errText = '';
    try {
      errText = await response.text();
    } catch (e) {}

    let parsedMessage = '';
    if (errText) {
      if (errText.includes('Duplicate entry') && errText.includes('uniqueid')) {
        const match = errText.match(/Duplicate entry '([^']+)'/);
        parsedMessage = match
          ? `Device with Identifier (Unique ID / IMEI) "${match[1]}" already exists in Traccar.`
          : 'A device with this Identifier (Unique ID / IMEI) already exists in Traccar.';
      } else {
        try {
          const jsonErr = JSON.parse(errText);
          parsedMessage = jsonErr.message || jsonErr.details || '';
        } catch (_) {
          const firstLine = errText.split('\n')[0].trim();
          if (firstLine && !firstLine.startsWith('org.traccar.')) {
            parsedMessage = firstLine;
          }
        }
      }
    }

    throw new Error(parsedMessage || errText || `${contextMessage} failed with status ${response.status}`);
  }

  try {
    const text = await response.text();
    return text && text.trim() ? JSON.parse(text) : true;
  } catch (err) {
    return true;
  }
}

/**
 * 1. AUTHENTICATION & SESSION
 */
export async function traccarLogin(email, password) {
  const body = new URLSearchParams({ email, password });

  try {
    const response = await fetch(`${TRACCAR_BASE_URL}/api/session`, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded'
      },
      body
    });

    if (!response.ok) {
      if (response.status === 401) {
        throw new Error('Invalid email or password');
      }
      const errText = await response.text().catch(() => '');
      throw new Error(errText || `Traccar authentication failed (${response.status})`);
    }

    const user = await response.json();

    const safeUser = {
      id: user.id,
      name: user.name || user.email || 'Admin',
      email: user.email,
      administrator: Boolean(user.administrator),
      readonly: Boolean(user.readonly),
      disabled: Boolean(user.disabled),
      deviceReadonly: Boolean(user.deviceReadonly),
      disableReports: Boolean(user.disableReports),
      userLimit: typeof user.userLimit === 'number' ? user.userLimit : (user.administrator ? -1 : 0),
      fixedEmail: Boolean(user.fixedEmail),
      limitCommands: Boolean(user.limitCommands),
      attributes: user.attributes || {}
    };

    try {
      localStorage.setItem('traccar_safe_user', JSON.stringify(safeUser));
    } catch (e) {}

    return safeUser;
  } catch (err) {
    if (err.name === 'TypeError' && err.message.includes('fetch')) {
      throw new Error('Network error: Unable to connect to Traccar server. Please verify CORS and server availability.');
    }
    throw err;
  }
}

export async function traccarGetCurrentUser() {
  try {
    const response = await fetch(`${TRACCAR_BASE_URL}/api/session`, {
      method: 'GET',
      credentials: 'include'
    });

    if (response.status === 401 || response.status === 403) {
      try { localStorage.removeItem('traccar_safe_user'); } catch (e) {}
      return null;
    }

    if (!response.ok) {
      const cached = localStorage.getItem('traccar_safe_user');
      if (cached) {
        try { return JSON.parse(cached); } catch (e) {}
      }
      return null;
    }

    const user = await response.json();
    const safeUser = {
      id: user.id,
      name: user.name || user.email || 'Admin',
      email: user.email,
      administrator: Boolean(user.administrator),
      readonly: Boolean(user.readonly),
      disabled: Boolean(user.disabled),
      deviceReadonly: Boolean(user.deviceReadonly),
      disableReports: Boolean(user.disableReports),
      userLimit: typeof user.userLimit === 'number' ? user.userLimit : (user.administrator ? -1 : 0),
      fixedEmail: Boolean(user.fixedEmail),
      limitCommands: Boolean(user.limitCommands),
      attributes: user.attributes || {}
    };

    try {
      localStorage.setItem('traccar_safe_user', JSON.stringify(safeUser));
    } catch (e) {}

    return safeUser;
  } catch (err) {
    console.warn('Traccar session check network warning:', err.message);
    const cached = localStorage.getItem('traccar_safe_user');
    if (cached) {
      try { return JSON.parse(cached); } catch (e) {}
    }
    return null;
  }
}

export async function traccarSwitchUser(userId) {
  const url = `${TRACCAR_BASE_URL}/api/session/${userId}`;
  const response = await fetch(url, {
    method: 'GET',
    credentials: 'include'
  });

  if (!response.ok) {
    let errText = '';
    try { errText = await response.text(); } catch (e) {}
    if (response.status === 403 || response.status === 401) {
      throw new Error(errText || 'User access denied (SecurityException)');
    }
    throw new Error(errText || `Failed to switch user session (${response.status})`);
  }

  return await traccarGetCurrentUser();
}

export async function traccarLogout() {
  try {
    const response = await fetch(`${TRACCAR_BASE_URL}/api/session`, {
      method: 'DELETE',
      credentials: 'include'
    });
    if (!response.ok && response.status !== 404) {
      console.warn(`[Traccar Logout] DELETE /api/session returned status: ${response.status}`);
    }
    return true;
  } catch (err) {
    console.warn('[Traccar Logout] Error during DELETE /api/session:', err.message);
    throw err;
  } finally {
    try {
      localStorage.removeItem('traccar_safe_user');
    } catch (e) {}
  }
}

/**
 * 2. VEHICLES / DEVICES
 */
export async function traccarGetDevices() {
  const response = await fetch(`${TRACCAR_BASE_URL}/api/devices`, {
    method: 'GET',
    credentials: 'include'
  });
  return await handleResponse(response, 'Fetch devices');
}

export async function traccarCreateDevice(payload) {
  const response = await fetch(`${TRACCAR_BASE_URL}/api/devices`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
    body: JSON.stringify(payload)
  });
  return await handleResponse(response, 'Create device');
}

export async function traccarUpdateDevice(id, payload) {
  const bodyData = { ...payload, id: Number(id) };
  const response = await fetch(`${TRACCAR_BASE_URL}/api/devices/${id}`, {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
    body: JSON.stringify(bodyData)
  });
  return await handleResponse(response, 'Update device');
}

export async function traccarDeleteDevice(id) {
  const response = await fetch(`${TRACCAR_BASE_URL}/api/devices/${id}`, {
    method: 'DELETE',
    credentials: 'include'
  });
  return await handleResponse(response, 'Delete device');
}

/**
 * 3. DRIVERS
 */
export async function traccarGetDrivers() {
  const response = await fetch(`${TRACCAR_BASE_URL}/api/drivers`, {
    method: 'GET',
    credentials: 'include'
  });
  if (response.status === 401 || response.status === 403) {
    triggerUnauthorized();
    throw new Error('Session expired. Please log in again.');
  }
  if (!response.ok) {
    console.warn(`[Traccar] GET /api/drivers returned status ${response.status}`);
    return [];
  }
  try {
    const text = await response.text();
    if (!text || !text.trim()) return [];
    return JSON.parse(text);
  } catch (err) {
    console.warn('[Traccar] GET /api/drivers response parsing error:', err.message);
    return [];
  }
}

export async function traccarCreateDriver(payload) {
  const response = await fetch(`${TRACCAR_BASE_URL}/api/drivers`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
    body: JSON.stringify(payload)
  });
  return await handleResponse(response, 'Create driver');
}

export async function traccarUpdateDriver(id, payload) {
  const bodyData = { ...payload, id: Number(id) };
  const response = await fetch(`${TRACCAR_BASE_URL}/api/drivers/${id}`, {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
    body: JSON.stringify(bodyData)
  });
  return await handleResponse(response, 'Update driver');
}

export async function traccarDeleteDriver(id) {
  const response = await fetch(`${TRACCAR_BASE_URL}/api/drivers/${id}`, {
    method: 'DELETE',
    credentials: 'include'
  });
  return await handleResponse(response, 'Delete driver');
}

/**
 * 4. PERMISSIONS / ASSIGNMENTS (Driver & Geofence to Device)
 */
export async function traccarAssignPermission(payload) {
  // Payload: { deviceId, driverId } or { deviceId, geofenceId } or { userId, deviceId }
  const response = await fetch(`${TRACCAR_BASE_URL}/api/permissions`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
    body: JSON.stringify(payload)
  });
  return await handleResponse(response, 'Assign permission');
}

export async function traccarUnassignPermission(payload) {
  const response = await fetch(`${TRACCAR_BASE_URL}/api/permissions`, {
    method: 'DELETE',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
    body: JSON.stringify(payload)
  });
  return await handleResponse(response, 'Unassign permission');
}

/**
 * 5. USERS
 */
export async function traccarGetUsers(excludeAttributes = true) {
  const url = `${TRACCAR_BASE_URL}/api/users?excludeAttributes=${excludeAttributes}`;
  const response = await fetch(url, {
    method: 'GET',
    credentials: 'include'
  });
  const users = await handleResponse(response, 'Fetch users');
  if (Array.isArray(users)) {
    return users.map(u => ({
      ...u,
      id: u.id,
      name: u.name || u.email || `User ${u.id}`,
      email: u.email || '',
      phone: u.phone || null,
      administrator: Boolean(u.administrator),
      readonly: Boolean(u.readonly),
      disabled: Boolean(u.disabled)
    }));
  }
  return users;
}

export async function traccarCreateUser(payload) {
  const response = await fetch(`${TRACCAR_BASE_URL}/api/users`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
    body: JSON.stringify(payload)
  });
  return await handleResponse(response, 'Create user');
}

export async function traccarUpdateUser(id, payload) {
  const bodyData = { ...payload, id: Number(id) };
  const response = await fetch(`${TRACCAR_BASE_URL}/api/users/${id}`, {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
    body: JSON.stringify(bodyData)
  });
  return await handleResponse(response, 'Update user');
}

export async function traccarDeleteUser(id) {
  const response = await fetch(`${TRACCAR_BASE_URL}/api/users/${id}`, {
    method: 'DELETE',
    credentials: 'include'
  });
  return await handleResponse(response, 'Delete user');
}

/**
 * 5b. USER MANAGEMENT HELPERS
 * 401 => session expired (logout). 403/400 => permission/validation error shown to user, no logout.
 */
async function handleScopedResponse(response, contextMessage) {
  if (response.status === 401) {
    triggerUnauthorized();
    throw new Error('Session expired. Please log in again.');
  }
  if (response.status === 204) return true;
  if (!response.ok) {
    let errText = '';
    try { errText = await response.text(); } catch (e) {}
    const err = new Error(`${contextMessage} failed (HTTP ${response.status})${errText ? `: ${errText.slice(0, 300)}` : ''}`);
    err.status = response.status;
    throw err;
  }
  const text = await response.text().catch(() => '');
  if (!text || !text.trim()) return true;
  try { return JSON.parse(text); } catch (e) { return true; }
}

// GET /api/server — server info incl. version (public endpoint)
export async function traccarGetServer() {
  const response = await fetch(`${TRACCAR_BASE_URL}/api/server`, { method: 'GET', credentials: 'include' });
  return await handleScopedResponse(response, 'Fetch server info');
}

// PUT /api/server — update server config (administrators only)
export async function traccarUpdateServer(payload) {
  const response = await fetch(`${TRACCAR_BASE_URL}/api/server`, {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
    body: JSON.stringify(payload)
  });
  return await handleScopedResponse(response, 'Update server settings');
}

// GET /api/users/{id} — full user record incl. attributes (list endpoint is called with excludeAttributes)
export async function traccarGetUser(id) {
  const response = await fetch(`${TRACCAR_BASE_URL}/api/users/${Number(id)}`, { method: 'GET', credentials: 'include' });
  return await handleScopedResponse(response, 'Fetch user');
}

export async function traccarCreateUserStrict(payload) {
  const response = await fetch(`${TRACCAR_BASE_URL}/api/users`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
    body: JSON.stringify(payload)
  });
  return await handleScopedResponse(response, 'Create user');
}

export async function traccarUpdateUserStrict(id, payload) {
  const response = await fetch(`${TRACCAR_BASE_URL}/api/users/${Number(id)}`, {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
    body: JSON.stringify({ ...payload, id: Number(id) })
  });
  return await handleScopedResponse(response, 'Update user');
}

/**
 * USER CONNECTIONS (verified against Traccar 6.12.2 source + live server)
 * - 6.12.2 has NO `GET /api/permissions` (only POST/DELETE and /bulk; live server answers 405).
 * - Linked entities: GET /api/{resource}?userId={id}. In 6.12.2 ExtendedObjectResource/UserResource this applies
 *   Condition.Permission(User, userId, X).excludeGroups() => exactly the rows of the tc_user_{x} permission table.
 * - Options: GET /api/{resource}?all=true for administrators; managers get their own accessible entities (no `all`).
 * - Link/unlink body: owner key first, e.g. { userId, deviceId } (server reads first key as owner).
 */
function buildUrl(path, params) {
  const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== null)).toString();
  return `${TRACCAR_BASE_URL}${path}${qs ? `?${qs}` : ''}`;
}

export async function traccarGetConnectionOptions(path, { isAdmin, excludeAttributes } = {}) {
  const url = buildUrl(path, { all: isAdmin ? 'true' : undefined, excludeAttributes: excludeAttributes ? 'true' : undefined });
  const response = await fetch(url, { method: 'GET', credentials: 'include' });
  return await handleScopedResponse(response, `Fetch ${path}`);
}

export async function traccarGetUserLinked(path, userId, { excludeAttributes } = {}) {
  const url = buildUrl(path, { userId: Number(userId), excludeAttributes: excludeAttributes ? 'true' : undefined });
  const response = await fetch(url, { method: 'GET', credentials: 'include' });
  return await handleScopedResponse(response, `Fetch linked ${path}`);
}

// POST /api/permissions — body e.g. { userId: 5, geofenceId: 9 }
export async function traccarLinkPermission(body) {
  const response = await fetch(`${TRACCAR_BASE_URL}/api/permissions`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
    body: JSON.stringify(body)
  });
  return await handleScopedResponse(response, 'Link');
}

// DELETE /api/permissions — same JSON body as POST
export async function traccarUnlinkPermission(body) {
  const response = await fetch(`${TRACCAR_BASE_URL}/api/permissions`, {
    method: 'DELETE',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
    body: JSON.stringify(body)
  });
  return await handleScopedResponse(response, 'Unlink');
}

export async function traccarGetDeviceUsers(deviceId) {
  const response = await fetch(`${TRACCAR_BASE_URL}/api/users?deviceId=${Number(deviceId)}`, {
    method: 'GET',
    credentials: 'include'
  });
  return await handleScopedResponse(response, 'Fetch device users');
}

export async function traccarLinkUserDevice(userId, deviceId) {
  return await traccarLinkPermission({ userId: Number(userId), deviceId: Number(deviceId) });
}

export async function traccarUnlinkUserDevice(userId, deviceId) {
  return await traccarUnlinkPermission({ userId: Number(userId), deviceId: Number(deviceId) });
}


/**
 * 6. POSITIONS
 */
export async function traccarGetPositions(deviceId = null) {
  const query = deviceId ? `?deviceId=${deviceId}` : '';
  const url = `${TRACCAR_BASE_URL}/api/positions${query}`;
  const response = await fetch(url, {
    method: 'GET',
    credentials: 'include'
  });

  if (response.status === 401 || response.status === 403) {
    triggerUnauthorized();
    throw new Error('Session expired. Please log in again.');
  }

  if (!response.ok) {
    console.warn(`[Traccar] GET /api/positions returned status ${response.status}`);
    return [];
  }

  try {
    const text = await response.text();
    if (!text || !text.trim()) return [];
    const data = JSON.parse(text);
    return Array.isArray(data) ? data : (data ? [data] : []);
  } catch (err) {
    console.warn('[Traccar] GET /api/positions parse error:', err.message);
    return [];
  }
}

export async function traccarGetRoutePositions({ deviceId, from, to }) {
  if (!deviceId || !from || !to) {
    throw new Error('Device ID, from, and to timestamps are required.');
  }

  const params = new URLSearchParams({
    deviceId: String(deviceId),
    from: String(from),
    to: String(to)
  });

  const url = `${TRACCAR_BASE_URL}/api/positions?${params.toString()}`;
  const response = await fetch(url, {
    method: 'GET',
    credentials: 'include'
  });

  if (response.status === 401 || response.status === 403) {
    triggerUnauthorized();
    throw new Error('Session expired. Please log in again.');
  }

  if (!response.ok) {
    throw new Error(`Failed to fetch route history from Traccar (${response.status})`);
  }

  try {
    const text = await response.text();
    if (!text || !text.trim()) return [];
    const data = JSON.parse(text);
    return Array.isArray(data) ? data : (data ? [data] : []);
  } catch (err) {
    console.warn('[Traccar] Route positions parsing error:', err.message);
    return [];
  }
}

/**
/**
 * 7. REPORTS (Trips, Stops, Summary, Events)
 */
function getReportDateRange(from, to) {
  let toDate = to ? new Date(to) : new Date();
  if (isNaN(toDate.getTime())) toDate = new Date();

  let fromDate = from ? new Date(from) : null;
  if (!fromDate || isNaN(fromDate.getTime())) {
    fromDate = new Date(toDate.getTime() - 7 * 24 * 60 * 60 * 1000); // Default 7 days ago
  }
  return {
    fromIso: fromDate.toISOString(),
    toIso: toDate.toISOString()
  };
}

export async function traccarGetTrips({ deviceId, from, to } = {}) {
  const { fromIso, toIso } = getReportDateRange(from, to);
  const params = new URLSearchParams();
  if (deviceId && deviceId !== 'all') params.append('deviceId', String(deviceId));
  params.append('from', fromIso);
  params.append('to', toIso);

  const response = await fetch(`${TRACCAR_BASE_URL}/api/reports/trips?${params.toString()}`, {
    method: 'GET',
    credentials: 'include',
    headers: { 'Accept': 'application/json' }
  });
  return await handleResponse(response, 'Fetch trips report');
}

export async function traccarGetStops({ deviceId, from, to } = {}) {
  const { fromIso, toIso } = getReportDateRange(from, to);
  const params = new URLSearchParams();
  if (deviceId && deviceId !== 'all') params.append('deviceId', String(deviceId));
  params.append('from', fromIso);
  params.append('to', toIso);

  const response = await fetch(`${TRACCAR_BASE_URL}/api/reports/stops?${params.toString()}`, {
    method: 'GET',
    credentials: 'include',
    headers: { 'Accept': 'application/json' }
  });
  return await handleResponse(response, 'Fetch stops report');
}

export async function traccarGetSummary({ deviceId, from, to } = {}) {
  const { fromIso, toIso } = getReportDateRange(from, to);
  const params = new URLSearchParams();
  if (deviceId && deviceId !== 'all') params.append('deviceId', String(deviceId));
  params.append('from', fromIso);
  params.append('to', toIso);

  const response = await fetch(`${TRACCAR_BASE_URL}/api/reports/summary?${params.toString()}`, {
    method: 'GET',
    credentials: 'include',
    headers: { 'Accept': 'application/json' }
  });
  return await handleResponse(response, 'Fetch summary report');
}

export async function traccarGetEvents({ deviceId, type, from, to } = {}) {
  const { fromIso, toIso } = getReportDateRange(from, to);
  const params = new URLSearchParams();
  if (deviceId && deviceId !== 'all') params.append('deviceId', String(deviceId));
  if (type && type !== 'all') params.append('type', String(type));
  params.append('from', fromIso);
  params.append('to', toIso);

  const response = await fetch(`${TRACCAR_BASE_URL}/api/reports/events?${params.toString()}`, {
    method: 'GET',
    credentials: 'include',
    headers: { 'Accept': 'application/json' }
  });
  if (response.status === 404 || response.status === 405) {
    const fallback = await fetch(`${TRACCAR_BASE_URL}/api/events?${params.toString()}`, {
      method: 'GET',
      credentials: 'include',
      headers: { 'Accept': 'application/json' }
    });
    return await handleResponse(fallback, 'Fetch events');
  }
  return await handleResponse(response, 'Fetch events report');
}

/**
 * 11. GROUPS
 */
export async function traccarGetGroups() {
  const response = await fetch(`${TRACCAR_BASE_URL}/api/groups`, {
    method: 'GET',
    credentials: 'include',
    headers: { 'Accept': 'application/json' }
  });
  return await handleResponse(response, 'Fetch groups');
}

export async function traccarCreateGroup(payload) {
  const response = await fetch(`${TRACCAR_BASE_URL}/api/groups`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
    body: JSON.stringify(payload)
  });
  return await handleResponse(response, 'Create group');
}

export async function traccarUpdateGroup(id, payload) {
  const bodyData = { ...payload, id: Number(id) };
  const response = await fetch(`${TRACCAR_BASE_URL}/api/groups/${id}`, {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
    body: JSON.stringify(bodyData)
  });
  return await handleResponse(response, 'Update group');
}

export async function traccarDeleteGroup(id) {
  const response = await fetch(`${TRACCAR_BASE_URL}/api/groups/${id}`, {
    method: 'DELETE',
    credentials: 'include'
  });
  return await handleResponse(response, 'Delete group');
}

/**
 * 12. CALENDARS
 */
export async function traccarGetCalendars() {
  const response = await fetch(`${TRACCAR_BASE_URL}/api/calendars`, {
    method: 'GET',
    credentials: 'include',
    headers: { 'Accept': 'application/json' }
  });
  return await handleResponse(response, 'Fetch calendars');
}

export async function traccarCreateCalendar(payload) {
  const response = await fetch(`${TRACCAR_BASE_URL}/api/calendars`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
    body: JSON.stringify(payload)
  });
  return await handleResponse(response, 'Create calendar');
}

export async function traccarUpdateCalendar(id, payload) {
  const bodyData = { ...payload, id: Number(id) };
  const response = await fetch(`${TRACCAR_BASE_URL}/api/calendars/${id}`, {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
    body: JSON.stringify(bodyData)
  });
  return await handleResponse(response, 'Update calendar');
}

export async function traccarDeleteCalendar(id) {
  const response = await fetch(`${TRACCAR_BASE_URL}/api/calendars/${id}`, {
    method: 'DELETE',
    credentials: 'include'
  });
  return await handleResponse(response, 'Delete calendar');
}

/**
 * 13. COMPUTED ATTRIBUTES
 */
export async function traccarGetComputedAttributes() {
  const response = await fetch(`${TRACCAR_BASE_URL}/api/attributes/computed`, {
    method: 'GET',
    credentials: 'include',
    headers: { 'Accept': 'application/json' }
  });
  return await handleResponse(response, 'Fetch computed attributes');
}

export async function traccarCreateComputedAttribute(payload) {
  const response = await fetch(`${TRACCAR_BASE_URL}/api/attributes/computed`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
    body: JSON.stringify(payload)
  });
  return await handleResponse(response, 'Create computed attribute');
}

export async function traccarUpdateComputedAttribute(id, payload) {
  const bodyData = { ...payload, id: Number(id) };
  const response = await fetch(`${TRACCAR_BASE_URL}/api/attributes/computed/${id}`, {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
    body: JSON.stringify(bodyData)
  });
  return await handleResponse(response, 'Update computed attribute');
}

export async function traccarDeleteComputedAttribute(id) {
  const response = await fetch(`${TRACCAR_BASE_URL}/api/attributes/computed/${id}`, {
    method: 'DELETE',
    credentials: 'include'
  });
  return await handleResponse(response, 'Delete computed attribute');
}

/**
 * 14. SERVER STATISTICS
 */
export async function traccarGetStatistics({ from, to }) {
  const params = new URLSearchParams();
  if (from) params.append('from', String(from));
  if (to) params.append('to', String(to));

  const response = await fetch(`${TRACCAR_BASE_URL}/api/statistics?${params.toString()}`, {
    method: 'GET',
    credentials: 'include',
    headers: { 'Accept': 'application/json' }
  });
  return await handleResponse(response, 'Fetch server statistics');
}

/**
 * 15. SAVED COMMANDS (COMMAND TEMPLATES)
 */
export async function traccarGetCommands(deviceId = null) {
  const query = deviceId ? `?deviceId=${deviceId}` : '';
  const response = await fetch(`${TRACCAR_BASE_URL}/api/commands${query}`, {
    method: 'GET',
    credentials: 'include',
    headers: { 'Accept': 'application/json' }
  });
  return await handleResponse(response, 'Fetch saved commands');
}

export async function traccarCreateCommand(payload) {
  const response = await fetch(`${TRACCAR_BASE_URL}/api/commands`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
    body: JSON.stringify(payload)
  });
  return await handleResponse(response, 'Create saved command');
}

export async function traccarUpdateCommand(id, payload) {
  const bodyData = { ...payload, id: Number(id) };
  const response = await fetch(`${TRACCAR_BASE_URL}/api/commands/${id}`, {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
    body: JSON.stringify(bodyData)
  });
  return await handleResponse(response, 'Update saved command');
}

export async function traccarDeleteCommand(id) {
  const response = await fetch(`${TRACCAR_BASE_URL}/api/commands/${id}`, {
    method: 'DELETE',
    credentials: 'include'
  });
  return await handleResponse(response, 'Delete saved command');
}

/**
 * 16. NOTIFICATIONS
 */
export async function traccarGetNotifications() {
  const response = await fetch(`${TRACCAR_BASE_URL}/api/notifications`, {
    method: 'GET',
    credentials: 'include',
    headers: { 'Accept': 'application/json' }
  });
  return await handleResponse(response, 'Fetch notifications rules');
}

export async function traccarCreateNotification(payload) {
  const response = await fetch(`${TRACCAR_BASE_URL}/api/notifications`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
    body: JSON.stringify(payload)
  });
  return await handleResponse(response, 'Create notification rule');
}

export async function traccarUpdateNotification(id, payload) {
  const bodyData = { ...payload, id: Number(id) };
  const response = await fetch(`${TRACCAR_BASE_URL}/api/notifications/${id}`, {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
    body: JSON.stringify(bodyData)
  });
  return await handleResponse(response, 'Update notification rule');
}

export async function traccarDeleteNotification(id) {
  const response = await fetch(`${TRACCAR_BASE_URL}/api/notifications/${id}`, {
    method: 'DELETE',
    credentials: 'include'
  });
  return await handleResponse(response, 'Delete notification rule');
}

/**
 * 17. MAINTENANCE RULES
 */
export async function traccarGetMaintenanceRules(deviceId = null) {
  const query = deviceId && deviceId !== 'all' ? `?deviceId=${encodeURIComponent(deviceId)}` : '';
  const response = await fetch(`${TRACCAR_BASE_URL}/api/maintenance${query}`, {
    method: 'GET',
    credentials: 'include',
    headers: { 'Accept': 'application/json' }
  });
  return await handleResponse(response, 'Fetch maintenance rules');
}

export async function traccarCreateMaintenanceRule(payload) {
  const response = await fetch(`${TRACCAR_BASE_URL}/api/maintenance`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
    body: JSON.stringify(payload)
  });
  return await handleResponse(response, 'Create maintenance rule');
}

export async function traccarUpdateMaintenanceRule(id, payload) {
  const bodyData = { ...payload, id: Number(id) };
  const response = await fetch(`${TRACCAR_BASE_URL}/api/maintenance/${id}`, {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
    body: JSON.stringify(bodyData)
  });
  return await handleResponse(response, 'Update maintenance rule');
}

export async function traccarDeleteMaintenanceRule(id) {
  const response = await fetch(`${TRACCAR_BASE_URL}/api/maintenance/${id}`, {
    method: 'DELETE',
    credentials: 'include'
  });
  return await handleResponse(response, 'Delete maintenance rule');
}

/**
 * 8. GEOFENCES
 */
export async function traccarGetGeofences() {
  const response = await fetch(`${TRACCAR_BASE_URL}/api/geofences`, {
    method: 'GET',
    credentials: 'include'
  });
  return await handleResponse(response, 'Fetch geofences');
}

export async function traccarCreateGeofence(payload) {
  const response = await fetch(`${TRACCAR_BASE_URL}/api/geofences`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
    body: JSON.stringify(payload)
  });
  return await handleResponse(response, 'Create geofence');
}

export async function traccarUpdateGeofence(id, payload) {
  const bodyData = { ...payload, id: Number(id) };
  const response = await fetch(`${TRACCAR_BASE_URL}/api/geofences/${id}`, {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
    body: JSON.stringify(bodyData)
  });
  return await handleResponse(response, 'Update geofence');
}

export async function traccarGetGeofence(id) {
  const response = await fetch(`${TRACCAR_BASE_URL}/api/geofences/${Number(id)}`, {
    method: 'GET',
    credentials: 'include'
  });
  return await handleScopedResponse(response, 'Fetch geofence');
}

export async function traccarDeleteGeofence(id) {
  const response = await fetch(`${TRACCAR_BASE_URL}/api/geofences/${id}`, {
    method: 'DELETE',
    credentials: 'include'
  });
  return await handleScopedResponse(response, 'Delete geofence');
}

export async function traccarGetGeofenceDevices(geofenceId, devices = []) {
  const geoId = Number(geofenceId);
  try {
    const permRes = await fetch(`${TRACCAR_BASE_URL}/api/permissions?deviceId=0&geofenceId=${geoId}`, {
      method: 'GET',
      credentials: 'include'
    });
    if (permRes.ok) {
      const data = await permRes.json();
      if (Array.isArray(data)) {
        return data.map(p => p.deviceId).filter(Boolean);
      }
    }
  } catch {
    // Fall through
  }

  // Fallback: check device geofences via /api/geofences?deviceId={d.id}
  if (!Array.isArray(devices) || devices.length === 0) {
    devices = await traccarGetDevices().catch(() => []);
  }

  const linkedDeviceIds = [];
  const checks = devices.map(async (d) => {
    try {
      const res = await fetch(`${TRACCAR_BASE_URL}/api/geofences?deviceId=${d.id}`, {
        method: 'GET',
        credentials: 'include'
      });
      if (res.ok) {
        const geos = await res.json();
        if (Array.isArray(geos) && geos.some(g => Number(g.id) === geoId)) {
          linkedDeviceIds.push(d.id);
        }
      }
    } catch {
      // skip
    }
  });

  await Promise.allSettled(checks);
  return linkedDeviceIds;
}

export async function traccarLinkGeofenceDevice(geofenceId, deviceId) {
  const response = await fetch(`${TRACCAR_BASE_URL}/api/permissions`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
    body: JSON.stringify({ deviceId: Number(deviceId), geofenceId: Number(geofenceId) })
  });
  return await handleScopedResponse(response, 'Link geofence to device');
}

export async function traccarUnlinkGeofenceDevice(geofenceId, deviceId) {
  const response = await fetch(`${TRACCAR_BASE_URL}/api/permissions`, {
    method: 'DELETE',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
    body: JSON.stringify({ deviceId: Number(deviceId), geofenceId: Number(geofenceId) })
  });
  return await handleScopedResponse(response, 'Unlink geofence from device');
}

/**
 * 9. COMMANDS
 */
export async function traccarSendCommand(payload) {
  const response = await fetch(`${TRACCAR_BASE_URL}/api/commands/send`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
    body: JSON.stringify(payload)
  });
  return await handleResponse(response, 'Send command');
}

/**
 * 10. WEBSOCKET REAL-TIME STREAMING
 */
export function getTraccarSocketUrl() {
  if (rawBaseUrl) {
    const wsBase = rawBaseUrl.replace(/^http:/i, 'ws:').replace(/^https:/i, 'wss:');
    return `${wsBase}/api/socket`;
  }

  const loc = typeof window !== 'undefined' ? window.location : { host: 'localhost', protocol: 'http:' };
  const wsProto = loc.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${wsProto}//${loc.host}/api/socket`;
}

export function connectTraccarSocket({ onData, onError, onStatusChange }) {
  const url = getTraccarSocketUrl();
  let socket = null;
  let isClosedIntentionally = false;
  let reconnectTimeout = null;

  function connect() {
    try {
      if (onStatusChange) onStatusChange('connecting');
      socket = new WebSocket(url);

      socket.onopen = () => {
        if (onStatusChange) onStatusChange('connected');
      };

      socket.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          if (onData) onData(data);
        } catch (e) {
          console.warn('[Traccar WebSocket] Message parse error:', e.message);
        }
      };

      socket.onerror = (err) => {
        if (onError) onError(err);
        if (onStatusChange) onStatusChange('error');
      };

      socket.onclose = () => {
        if (onStatusChange) onStatusChange('disconnected');
        if (!isClosedIntentionally) {
          reconnectTimeout = setTimeout(() => {
            if (onStatusChange) onStatusChange('reconnecting');
            connect();
          }, 5000);
        }
      };
    } catch (err) {
      if (onError) onError(err);
      if (onStatusChange) onStatusChange('error');
    }
  }

  connect();

  return () => {
    isClosedIntentionally = true;
    if (reconnectTimeout) clearTimeout(reconnectTimeout);
    if (socket && (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING)) {
      socket.close();
    }
  };
}



