// Notifications API - Module APIs isolated until menu mappings are connected in future steps
export const getNotificationsApi = async () => {
  return { data: [] };
};

export const markNotificationReadApi = async (id) => {
  return { data: { id, read: true } };
};

export const markAllNotificationsReadApi = async () => {
  return { data: { success: true } };
};

export const deleteNotificationApi = async (id) => {
  return { data: { success: true } };
};
