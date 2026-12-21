const rawBaseUrl = (import.meta.env.VITE_PHOTO_API_URL || 'http://localhost:5000').trim();
export const PHOTO_API_BASE = rawBaseUrl.replace(/\/+$/, '');

/**
 * Helper to safely join base URL and endpoint without duplicate or missing slashes
 */
function buildUrl(endpoint) {
  const cleanEndpoint = endpoint.replace(/^\/+/, '');
  return `${PHOTO_API_BASE}/${cleanEndpoint}`;
}

/**
 * Get full URL for a photo asset served by backend
 */
export function getPhotoFullUrl(pathOrUrl) {
  if (!pathOrUrl) return '';
  if (
    pathOrUrl.startsWith('http://') ||
    pathOrUrl.startsWith('https://') ||
    pathOrUrl.startsWith('blob:') ||
    pathOrUrl.startsWith('data:')
  ) {
    return pathOrUrl;
  }
  const cleanPath = pathOrUrl.replace(/^\/+/, '');
  return `${PHOTO_API_BASE}/${cleanPath}`;
}

/**
 * Fetch all photos associated with a vehicle / Traccar deviceId
 */
export async function getVehiclePhotosApi(deviceId) {
  if (!deviceId) return { success: false, data: [] };

  try {
    const res = await fetch(buildUrl(`/api/vehicles/${deviceId}/photos`), {
      method: 'GET',
      credentials: 'include'
    });

    const data = await res.json().catch(() => ({ success: false, data: [] }));

    if (!res.ok) {
      throw new Error(data.message || `Failed to fetch vehicle photos (${res.status})`);
    }

    return {
      success: true,
      count: data.count || (data.data ? data.data.length : 0),
      maxLimit: data.maxLimit || 10,
      data: Array.isArray(data.data) ? data.data : []
    };
  } catch (err) {
    console.warn(`[Photo API] Could not fetch photos for vehicle #${deviceId}:`, err.message);
    return {
      success: false,
      error: err.message,
      data: []
    };
  }
}

/**
 * Upload one or more photos for a vehicle
 * @param {number|string} deviceId
 * @param {File[]|FileList} files
 */
export async function uploadVehiclePhotosApi(deviceId, files) {
  if (!deviceId) throw new Error('Vehicle device ID is required for photo upload.');
  if (!files || files.length === 0) throw new Error('No photos selected for upload.');

  const formData = new FormData();
  const fileArray = Array.from(files);

  fileArray.forEach(file => {
    formData.append('photos', file);
  });

  const res = await fetch(buildUrl(`/api/vehicles/${deviceId}/photos`), {
    method: 'POST',
    credentials: 'include',
    body: formData
  });

  let data;
  try {
    data = await res.json();
  } catch (e) {
    data = { success: false, message: 'Server returned an invalid response' };
  }

  if (!res.ok) {
    throw new Error(data.message || `Photo upload failed with status ${res.status}`);
  }

  return data;
}

/**
 * Delete a specific vehicle photo
 */
export async function deleteVehiclePhotoApi(deviceId, photoId) {
  if (!deviceId || !photoId) {
    throw new Error('Vehicle device ID and photo ID are required to delete a photo.');
  }

  const res = await fetch(buildUrl(`/api/vehicles/${deviceId}/photos/${photoId}`), {
    method: 'DELETE',
    credentials: 'include'
  });

  let data;
  try {
    data = await res.json();
  } catch (e) {
    data = { success: false, message: 'Server returned an invalid response' };
  }

  if (!res.ok) {
    throw new Error(data.message || `Failed to delete photo (${res.status})`);
  }

  return data;
}

/**
 * Delete all photos associated with a vehicle
 * @param {number|string} deviceId
 */
export async function deleteAllVehiclePhotosApi(deviceId) {
  if (!deviceId) {
    throw new Error('Vehicle device ID is required to clean up vehicle photos.');
  }

  const res = await fetch(buildUrl(`/api/vehicles/${deviceId}/photos`), {
    method: 'DELETE',
    credentials: 'include'
  });

  let data;
  try {
    data = await res.json();
  } catch (e) {
    data = { success: false, message: 'Server returned an invalid response' };
  }

  if (!res.ok) {
    throw new Error(data.message || `Failed to clean up vehicle photos (${res.status})`);
  }

  return data;
}
