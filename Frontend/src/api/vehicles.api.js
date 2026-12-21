import {
  traccarGetDevices,
  traccarCreateDevice,
  traccarUpdateDevice,
  traccarDeleteDevice,
  traccarGetDeviceUsers,
  traccarLinkUserDevice,
  traccarUnlinkUserDevice
} from '../services/traccarApi';
import { deleteAllVehiclePhotosApi } from './photo.api';
import { deleteVehicleDetailsApi } from './vehicleDetails.api';
import { deleteInsuranceApi } from './insurance.api';
import { deleteKeuringByDeviceApi } from './keuring.api';

export const getVehiclesApi = async (all = false) => {
  const devices = await traccarGetDevices();
  return { data: devices || [] };
};

export const getVehicleDetailsApi = async (id) => {
  const devices = await traccarGetDevices();
  const device = Array.isArray(devices) ? devices.find(d => Number(d.id) === Number(id)) : null;
  return { data: device };
};

export const createVehicleApi = async (vehicleData) => {
  const payload = {
    name: vehicleData.name || '',
    uniqueId: String(vehicleData.uniqueId || '').trim(),
    phone: vehicleData.phone || null,
    model: vehicleData.model || null,
    contact: vehicleData.contact || null,
    category: vehicleData.category || 'default',
    groupId: Number(vehicleData.groupId) || 0,
    calendarId: Number(vehicleData.calendarId) || 0,
    disabled: Boolean(vehicleData.disabled),
    expirationTime: vehicleData.expirationTime || null,
    attributes: vehicleData.attributes || {}
  };
  const createdDevice = await traccarCreateDevice(payload);
  return { data: createdDevice };
};

export const updateVehicleApi = async (id, vehicleData) => {
  const payload = {
    ...vehicleData,
    id: Number(id),
    name: vehicleData.name || '',
    uniqueId: String(vehicleData.uniqueId || '').trim(),
    phone: vehicleData.phone || null,
    model: vehicleData.model || null,
    contact: vehicleData.contact || null,
    category: vehicleData.category || 'default',
    groupId: Number(vehicleData.groupId) || 0,
    calendarId: Number(vehicleData.calendarId) || 0,
    disabled: Boolean(vehicleData.disabled),
    expirationTime: vehicleData.expirationTime || null,
    attributes: vehicleData.attributes || {}
  };
  const updatedDevice = await traccarUpdateDevice(id, payload);
  return { data: updatedDevice };
};

export const deleteVehicleApi = async (id) => {
  await traccarDeleteDevice(id);
  await Promise.allSettled([
    deleteAllVehiclePhotosApi(id),
    deleteVehicleDetailsApi(id),
    deleteInsuranceApi(id),
    deleteKeuringByDeviceApi(id)
  ]);
  return { data: { success: true } };
};

export const getDeviceUsersApi = async (deviceId) => {
  const users = await traccarGetDeviceUsers(deviceId);
  return { data: users || [] };
};

export const linkUserToDeviceApi = async (userId, deviceId) => {
  const res = await traccarLinkUserDevice(userId, deviceId);
  return { data: res };
};

export const unlinkUserFromDeviceApi = async (userId, deviceId) => {
  const res = await traccarUnlinkUserDevice(userId, deviceId);
  return { data: res };
};
