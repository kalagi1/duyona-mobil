import * as FileSystem from "expo-file-system/legacy";
import apiClient from "./apiClient";

// test.gumrukapp.com.tr'de multipart dosya yuklemesi ($_FILES) sunucu
// yapilandirmasi yuzunden bazen "The media failed to upload" veriyor.
// Bu durumda ayni istek base64 (data: URI) JSON govdesiyle tekrar denenir;
// backend "media_base64" / "images_base64" alanlarini kabul ediyor.

const looksLikeUploadFailure = (err) => {
  if (err?.code === "ERR_NETWORK") return true;
  const status = err?.response?.status;
  if (status !== 422 && status !== 400 && status !== 500) return false;
  let body = "";
  try {
    body = JSON.stringify(err?.response?.data || "");
  } catch {
    body = String(err?.response?.data || "");
  }
  return /failed to upload|y[uü]klenemedi|\buploaded\b/i.test(body);
};

const guessMime = (name = "", fallback = "image/jpeg") => {
  const n = String(name).toLowerCase();
  if (n.endsWith(".png")) return "image/png";
  if (n.endsWith(".webp")) return "image/webp";
  if (n.endsWith(".gif")) return "image/gif";
  if (n.endsWith(".heic")) return "image/heic";
  if (n.endsWith(".mp4") || n.endsWith(".m4v")) return "video/mp4";
  if (n.endsWith(".mov")) return "video/quicktime";
  if (n.endsWith(".mp3")) return "audio/mpeg";
  if (n.endsWith(".m4a")) return "audio/mp4";
  if (n.endsWith(".aac")) return "audio/aac";
  if (n.endsWith(".wav")) return "audio/wav";
  if (n.endsWith(".webm")) return "audio/webm";
  return fallback;
};

export const fileToBase64DataUri = async (uri, name = "", fallbackMime) => {
  const b64 = await FileSystem.readAsStringAsync(uri, {
    encoding: FileSystem.EncodingType.Base64,
  });
  return `data:${guessMime(name, fallbackMime)};base64,${b64}`;
};

/**
 * @param {object} opts
 * @param {string} opts.path        API yolu ( or. "/stories")
 * @param {FormData} opts.form      multipart FormData
 * @param {() => Promise<object>} opts.jsonFallback  multipart basarisiz olursa
 *        gonderilecek JSON govdesini ureten async fonksiyon (base64 alanlariyla)
 */
export const postWithMediaFallback = async ({ path, form, jsonFallback }) => {
  try {
    return await apiClient.post(path, form, {
      headers: { "Content-Type": "multipart/form-data" },
    });
  } catch (err) {
    if (!looksLikeUploadFailure(err) || typeof jsonFallback !== "function") {
      throw err;
    }
    const body = await jsonFallback();
    return await apiClient.post(path, body);
  }
};
