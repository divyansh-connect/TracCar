// Fuel API - Module APIs isolated until menu mappings are connected in future steps
export const getFuelLogsApi = async () => {
  return { data: [] };
};

export const createFuelLogApi = async (logData) => {
  return { data: { ...logData, id: Date.now() } };
};

export const updateFuelLogApi = async (id, logData) => {
  return { data: { ...logData, id } };
};

export const deleteFuelLogApi = async (id) => {
  return { data: { success: true } };
};
