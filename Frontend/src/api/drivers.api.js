import {
  traccarGetDrivers,
  traccarCreateDriver,
  traccarUpdateDriver,
  traccarDeleteDriver,
  traccarAssignPermission,
  traccarUnassignPermission
} from '../services/traccarApi';

export const getDriversApi = async () => {
  try {
    const rawDrivers = await traccarGetDrivers();
    if (!Array.isArray(rawDrivers)) {
      return { data: [] };
    }
    const drivers = rawDrivers.map(driver => ({
      ...driver,
      id: driver.id ?? driver.uniqueId,
      name: driver.name || `Driver #${driver.id || ''}`,
      uniqueId: driver.uniqueId || '',
      attributes: driver.attributes || {}
    }));
    return { data: drivers };
  } catch (err) {
    console.warn('[Drivers API] Failed to fetch Traccar drivers:', err.message);
    return { data: [] };
  }
};

export const createDriverApi = async (driverData) => {
  const payload = driverData.traccarPayload || {
    name: driverData.name || '',
    uniqueId: driverData.uniqueId || '',
    attributes: driverData.attributes || {}
  };
  const createdDriver = await traccarCreateDriver(payload);
  return { data: { ...driverData, ...createdDriver } };
};

export const updateDriverApi = async (id, driverData) => {
  const payload = driverData.traccarPayload || {
    id: Number(id),
    name: driverData.name || '',
    uniqueId: driverData.uniqueId || '',
    attributes: driverData.attributes || {}
  };
  const updatedDriver = await traccarUpdateDriver(id, payload);
  return { data: { ...driverData, ...updatedDriver, id: Number(id) } };
};

export const deleteDriverApi = async (id) => {
  await traccarDeleteDriver(id);
  return { data: { success: true } };
};

export const assignDriverApi = async (driverId, vehicleId) => {
  if (vehicleId) {
    await traccarAssignPermission({
      deviceId: Number(vehicleId),
      driverId: Number(driverId)
    });
  } else {
    // Unassign if vehicleId is null/empty
    await traccarUnassignPermission({
      driverId: Number(driverId)
    });
  }
  return { data: { success: true } };
};
