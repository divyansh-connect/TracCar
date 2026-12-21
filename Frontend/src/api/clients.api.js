import {
  traccarGetUsers,
  traccarCreateUser,
  traccarUpdateUser,
  traccarDeleteUser
} from '../services/traccarApi';

export const getClientsApi = async () => {
  const users = await traccarGetUsers(true);
  return { data: users || [] };
};

export const createClientApi = async (userData) => {
  const payload = userData.traccarPayload || {
    name: userData.name || '',
    email: userData.email || '',
    password: userData.password || '',
    readonly: Boolean(userData.readonly),
    deviceLimit: Number(userData.deviceLimit) || 0
  };
  const createdUser = await traccarCreateUser(payload);
  return { data: { ...userData, ...createdUser } };
};

export const updateClientApi = async (id, userData) => {
  const payload = userData.traccarPayload || {
    name: userData.name || '',
    email: userData.email || '',
    password: userData.password || '',
    readonly: Boolean(userData.readonly),
    deviceLimit: Number(userData.deviceLimit) || 0
  };
  const updatedUser = await traccarUpdateUser(id, payload);
  return { data: { ...userData, ...updatedUser, id: Number(id) } };
};

export const deleteClientApi = async (id) => {
  await traccarDeleteUser(id);
  return { data: { success: true } };
};

