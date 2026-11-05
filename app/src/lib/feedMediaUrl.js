import { API_CONFIG } from "../config/api";
export const mediaUrl = (raw) => {
  if (!raw) return null;
  if (raw.startsWith("http://") || raw.startsWith("https://")) return raw;
  const cleaned = String(raw).replace(/^\/+/, "");
  const baseFront =
    API_CONFIG.FRONT_URL || (API_CONFIG.BASE_URL ? API_CONFIG.BASE_URL.replace(/\/api\/?$/, "/") : "");
  if (cleaned.startsWith("storage/")) return `${baseFront}${cleaned}`;
  return `${baseFront}storage/${cleaned}`;
};

