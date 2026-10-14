import apiClient from "../lib/apiClient";

export const getPsychologistAgreementPreview = async (payload) => {
  const response = await apiClient.post("/agreements/psychologist/preview", payload);
  return response?.data || null;
};
