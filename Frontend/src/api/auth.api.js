import { traccarLogin, traccarLogout, traccarGetCurrentUser, traccarSwitchUser } from '../services/traccarApi';
import { clearTokens } from './client';

export const loginApi = async (credentials) => {
  const { email, password } = credentials;
  const safeUser = await traccarLogin(email, password);
  return {
    data: {
      user: safeUser
    }
  };
};

export const logoutApi = async () => {
  await traccarLogout();
  clearTokens();
};

export const getMeApi = async () => {
  const safeUser = await traccarGetCurrentUser();
  if (!safeUser) {
    throw new Error('No active Traccar session');
  }
  return {
    data: safeUser
  };
};

export const switchUserApi = async (userId) => {
  const safeUser = await traccarSwitchUser(userId);
  return {
    data: safeUser
  };
};

