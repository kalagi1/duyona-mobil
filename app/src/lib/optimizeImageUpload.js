/* eslint-disable import/namespace */
import * as FileSystem from "expo-file-system/legacy";

const TARGET_BYTES = 100 * 1024;
const WIDTH_STEPS = [1600, 1280, 1024, 900, 768, 640, 512];
const QUALITY_STEPS = [0.72, 0.58, 0.46, 0.34, 0.26, 0.18];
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

  const ImageManipulator = await loadImageManipulator();
  if (!ImageManipulator?.manipulateAsync || !ImageManipulator?.SaveFormat?.JPEG) {
    return fallbackFile;
  }

  let bestUri = normalizedAsset.uri;
  let bestSize = await getFileSize(bestUri);

  for (const width of WIDTH_STEPS) {
    for (const compress of QUALITY_STEPS) {
      let result = null;
      try {
        result = await ImageManipulator.manipulateAsync(
          normalizedAsset.uri,
          [{ resize: { width } }],
          {
            compress,
            format: ImageManipulator.SaveFormat.JPEG,
          }
        );
      } catch {
        return fallbackFile;
      }

      const nextSize = await getFileSize(result.uri);
      if (nextSize > 0) {
        bestUri = result.uri;
        bestSize = nextSize;
      }

      if (nextSize > 0 && nextSize <= TARGET_BYTES) {
        return {
          uri: result.uri,
          type: "image/jpeg",
          name: `${prefix}-${Date.now()}.jpg`,
          size: nextSize,
        };
      }
    }
  }

  if (!bestUri) {
    return fallbackFile;
  }

  return {
    uri: bestUri,
    type: "image/jpeg",
    name: `${prefix}-${Date.now()}.jpg`,
    size: bestSize,
  };
};
