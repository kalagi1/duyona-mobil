import { API_CONFIG } from "../config/api";

export function resolveMediaUrl(raw) {
  if (!raw) return null;
  const value = String(raw).trim().replace(/\\/g, "/");
  if (/^(file:|content:|ph:|assets-library:|data:|blob:)/i.test(value)) return value;
  const base = String(API_CONFIG.FRONT_URL || API_CONFIG.ORIGIN || "").replace(/\/+$/, "");
  let path = value;
  if (/^https?:\/\//i.test(value)) {
    const match = value.match(/^https?:\/\/([^/]+)(\/.*)?$/i);
    // Only repair this app's own storage URLs; leave third-party images intact.
    if (!match || !/^(api\.)?duyona\.com(?::\d+)?$/i.test(match[1]) || !/\/storage\//.test(match[2] || "")) return value;
    path = match[2];
  }
  path = path.replace(/^\/+/, "").replace(/^(?:public\/)+/, "").replace(/^(?:storage\/)+/, "");
  return `${base}/storage/${path}`;
}
