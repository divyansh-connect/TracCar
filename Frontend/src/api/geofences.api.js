import {
  traccarGetGeofences,
  traccarGetGeofence,
  traccarCreateGeofence,
  traccarUpdateGeofence,
  traccarDeleteGeofence,
  traccarGetGeofenceDevices,
  traccarLinkGeofenceDevice,
  traccarUnlinkGeofenceDevice
} from '../services/traccarApi';

export const getGeofencesApi = async () => {
  const geofences = await traccarGetGeofences();
  return { data: geofences || [] };
};

export const getGeofenceApi = async (id) => {
  const geofence = await traccarGetGeofence(id);
  return { data: geofence };
};

export const createGeofenceApi = async (geofenceData) => {
  const payload = {
    name: geofenceData.name || '',
    description: geofenceData.description || '',
    area: geofenceData.area || '',
    calendarId: Number(geofenceData.calendarId) || 0,
    attributes: geofenceData.attributes || {}
  };
  const created = await traccarCreateGeofence(payload);
  return { data: created };
};

export const updateGeofenceApi = async (id, geofenceData) => {
  const payload = {
    name: geofenceData.name || '',
    description: geofenceData.description || '',
    area: geofenceData.area || '',
    calendarId: Number(geofenceData.calendarId) || 0,
    attributes: geofenceData.attributes || {}
  };
  const updated = await traccarUpdateGeofence(id, payload);
  return { data: updated };
};

export const deleteGeofenceApi = async (id) => {
  await traccarDeleteGeofence(id);
  return { data: { success: true } };
};

export const getGeofenceDevicesApi = async (geofenceId, devices) => {
  const deviceIds = await traccarGetGeofenceDevices(geofenceId, devices);
  return { data: deviceIds || [] };
};

export const linkGeofenceToDeviceApi = async (geofenceId, deviceId) => {
  const res = await traccarLinkGeofenceDevice(geofenceId, deviceId);
  return { data: res };
};

export const unlinkGeofenceFromDeviceApi = async (geofenceId, deviceId) => {
  const res = await traccarUnlinkGeofenceDevice(geofenceId, deviceId);
  return { data: res };
};
