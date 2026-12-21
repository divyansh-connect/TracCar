const rawBaseUrl = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api/v1';
const BASE_URL = rawBaseUrl.replace(/\/+$/, '');

// Token Storage Keys
const ACCESS_TOKEN_KEY = 'ff_access_token';
const REFRESH_TOKEN_KEY = 'ff_refresh_token';

export const getAccessToken = () => localStorage.getItem(ACCESS_TOKEN_KEY);
export const getRefreshToken = () => localStorage.getItem(REFRESH_TOKEN_KEY);

export const setTokens = (accessToken, refreshToken) => {
  if (accessToken) localStorage.setItem(ACCESS_TOKEN_KEY, accessToken);
  if (refreshToken) localStorage.setItem(REFRESH_TOKEN_KEY, refreshToken);
};

export const clearTokens = () => {
  localStorage.removeItem(ACCESS_TOKEN_KEY);
  localStorage.removeItem(REFRESH_TOKEN_KEY);
};

// Generic API Client Wrapper
export async function apiClient(endpoint, options = {}) {
  const { body, headers: customHeaders, isBlob = false, ...customConfig } = options;

  const accessToken = getAccessToken();

  const headers = {
    'Content-Type': 'application/json',
    ...customHeaders,
  };

  if (accessToken) {
    headers['Authorization'] = `Bearer ${accessToken}`;
  }

  const config = {
    method: body ? 'POST' : 'GET',
    ...customConfig,
    headers,
  };

  if (body) {
    if (body instanceof FormData) {
      delete headers['Content-Type'];
      config.body = body;
    } else {
      config.body = JSON.stringify(body);
    }
  }

  let response;
  try {
    response = await fetch(`${BASE_URL}${endpoint}`, config);
  } catch (error) {
    console.warn(`[API Info] Backend call to ${endpoint} failed: ${error.message}`);
    return { success: false, data: [] };
  }

  if (isBlob) {
    if (!response.ok) {
      throw new Error(`Export download failed with status ${response.status}`);
    }
    return await response.blob();
  }

  let data;
  try {
    data = await response.json();
  } catch (err) {
    data = { success: false, data: [] };
  }

  if (!response.ok) {
    console.warn(`[API Info] Backend response error (${response.status}) on ${endpoint}`);
    return { success: false, data: [] };
  }

  return data;
}

export const api = {
  get: (endpoint, options = {}) => apiClient(endpoint, { method: 'GET', ...options }),
  post: (endpoint, body, options = {}) => apiClient(endpoint, { method: 'POST', body, ...options }),
  put: (endpoint, body, options = {}) => apiClient(endpoint, { method: 'PUT', body, ...options }),
  patch: (endpoint, body, options = {}) => apiClient(endpoint, { method: 'PATCH', body, ...options }),
  del: (endpoint, options = {}) => apiClient(endpoint, { method: 'DELETE', ...options }),
  download: (endpoint, body, options = {}) => apiClient(endpoint, { method: 'POST', body, isBlob: true, ...options }),
};
