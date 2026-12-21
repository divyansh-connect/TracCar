// Telematics API - Module APIs isolated until menu mappings are connected in future steps
export const getLiveTelemetryApi = async () => {
  return {
    data: {
      positions: [],
      devices: []
    }
  };
};

export const getRouteHistoryApi = async () => {
  return {
    data: []
  };
};
