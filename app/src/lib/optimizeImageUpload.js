/* eslint-disable import/namespace */
import * as FileSystem from "expo-file-system/legacy";
// Statik kalmali: import("react-native") paketin tamamini yukler ve iPhone'da uygulamayi kapatir.
import { Image } from "react-native";

// Yeterince kucuk gorseller hic islenmez; buyukler en fazla iki kez sikistirilir.
const TARGET_BYTES = 450 * 1024;
const PASSES = [
  { edge: 1600, compress: 0.72 },
  { edge: 1280, compress: 0.6 },
];
const EXTENSION_BY_TYPE = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/heic": "heic",
  "image/heif": "heif",
};

const getFileSize = async (uri) => {
  try {
    const info = await FileSystem.getInfoAsync(uri, { size: true });
    return Number(info?.size || 0);
  } catch {
    return 0;
  }
};

const resolveFileExtension = (asset) => {
  const rawType = String(asset?.mimeType || asset?.type || "").toLowerCase();
  if (EXTENSION_BY_TYPE[rawType]) {
    return EXTENSION_BY_TYPE[rawType];
  }

  const originalName = String(asset?.fileName || asset?.name || "").trim();
  const fromName = originalName.split(".").pop()?.toLowerCase();
  if (fromName) {
    return fromName;
  }

  const uri = String(asset?.uri || "");
  const fromUri = uri.split("?")[0].split(".").pop()?.toLowerCase();
  return fromUri || "jpg";
};

const resolveUploadName = (asset, prefix) => {
  const originalName = String(asset?.fileName || asset?.name || "").trim();
  if (originalName) {
    return originalName;
  }
  return `${prefix}-${Date.now()}.${resolveFileExtension(asset)}`;
};

const resolveUploadType = (asset) => {
  const rawType = String(asset?.mimeType || asset?.type || "").toLowerCase();
  if (rawType.startsWith("image/")) {
    return rawType;
  }
  return "image/jpeg";
};

const getDimensions = async (asset, uri) => {
  const width = Number(asset?.width || 0);
  const height = Number(asset?.height || 0);
  if (width > 0 && height > 0) return { width, height };
  try {
    return await new Promise((resolve) => {
      Image.getSize(
        uri,
        (w, h) => resolve({ width: w, height: h }),
        () => resolve({ width: 0, height: 0 })
      );
    });
  } catch {
    return { width: 0, height: 0 };
  }
};

const loadImageManipulator = async () => {
  try {
    return await import("expo-image-manipulator");
  } catch {
    return null;
  }
};

const normalizeUploadUri = async (asset, prefix) => {
  const originalUri = String(asset?.uri || "");
  if (!originalUri) {
    throw new Error("Geçerli bir görsel bulunamadı.");
  }

  const cacheDirectory =
    typeof FileSystem.cacheDirectory === "string"
      ? FileSystem.cacheDirectory
      : typeof FileSystem.documentDirectory === "string"
        ? FileSystem.documentDirectory
        : "";

  const lowerUri = originalUri.toLowerCase();
  const needsLocalCopy =
    lowerUri.startsWith("content://") ||
    lowerUri.startsWith("ph://") ||
    lowerUri.startsWith("ph-upload://") ||
    lowerUri.startsWith("assets-library://");

  if (!needsLocalCopy || !cacheDirectory) {
    return originalUri;
  }

  const ext = resolveFileExtension(asset);
  const targetUri = `${cacheDirectory}${prefix}-${Date.now()}.${ext}`;

  try {
    await FileSystem.copyAsync({
      from: originalUri,
      to: targetUri,
    });
    return targetUri;
  } catch {
    return originalUri;
  }
};

export const optimizeImageForUpload = async (asset, prefix = "image") => {
  if (!asset?.uri) {
    throw new Error("Geçerli bir görsel bulunamadı.");
  }

  const normalizedUri = await normalizeUploadUri(asset, prefix);
  const normalizedAsset = {
    ...asset,
    uri: normalizedUri,
  };

  const fallbackFile = {
    uri: normalizedAsset.uri,
    type: resolveUploadType(normalizedAsset),
    name: resolveUploadName(normalizedAsset, prefix),
    size: await getFileSize(normalizedAsset.uri),
  };

  const { width, height } = await getDimensions(asset, normalizedUri);
  const longEdge = Math.max(width, height);

  if (
    fallbackFile.type === "image/jpeg" &&
    fallbackFile.size > 0 &&
    fallbackFile.size <= TARGET_BYTES &&
    longEdge > 0 &&
    longEdge <= PASSES[0].edge
  ) {
    return fallbackFile;
  }

  const ImageManipulator = await loadImageManipulator();
  if (!ImageManipulator?.manipulateAsync || !ImageManipulator?.SaveFormat?.JPEG) {
    return fallbackFile;
  }

  let best = null;
  // Ikinci gecis tam boy fotografi degil, ilk gecisin kucuk sonucunu isler.
  let sourceUri = normalizedUri;
  for (const { edge, compress } of PASSES) {
    // Kucuk gorseli buyutme; uzun kenari sinirla.
    const actions =
      longEdge > edge
        ? [{ resize: width >= height ? { width: edge } : { height: edge } }]
        : [];
    let result = null;
    try {
      result = await ImageManipulator.manipulateAsync(sourceUri, actions, {
        compress,
        format: ImageManipulator.SaveFormat.JPEG,
      });
    } catch {
      break;
    }

    sourceUri = result.uri;
    const size = await getFileSize(result.uri);
    best = {
      uri: result.uri,
      type: "image/jpeg",
      name: `${prefix}-${Date.now()}.jpg`,
      size,
    };
    if (size > 0 && size <= TARGET_BYTES) break;
  }

  return best || fallbackFile;
};
