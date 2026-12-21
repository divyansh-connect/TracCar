import { traccarGetUser, traccarUpdateUserStrict } from '../services/traccarApi';

/**
 * Update the active user's profile on Traccar server.
 * Preserves existing server-side properties and attributes while only sending supported fields.
 */
export const updateProfileApi = async (profileData) => {
  if (!profileData || !profileData.id) {
    throw new Error('User ID is required to update profile');
  }

  // Fetch current user from server to ensure complete state
  const currentUser = await traccarGetUser(profileData.id);

  const payload = {
    ...currentUser,
    name: profileData.name !== undefined ? profileData.name : currentUser.name,
    email: profileData.email !== undefined ? profileData.email : currentUser.email,
    phone: profileData.phone !== undefined ? profileData.phone : currentUser.phone,
    map: profileData.map !== undefined ? profileData.map : currentUser.map,
    coordinateFormat: profileData.coordinateFormat !== undefined ? profileData.coordinateFormat : currentUser.coordinateFormat,
    attributes: {
      ...(currentUser.attributes || {}),
      ...(profileData.attributes || {})
    }
  };

  if (profileData.password && profileData.password.trim()) {
    payload.password = profileData.password.trim();
  }

  const updatedUser = await traccarUpdateUserStrict(profileData.id, payload);
  return { data: updatedUser };
};
