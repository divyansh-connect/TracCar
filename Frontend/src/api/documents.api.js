// Documents API - Module APIs isolated until menu mappings are connected in future steps
export const getDocumentsApi = async () => {
  return { data: [] };
};

export const uploadDocumentApi = async (docData) => {
  return { data: { ...docData, id: Date.now() } };
};

export const deleteDocumentApi = async (id) => {
  return { data: { success: true } };
};
