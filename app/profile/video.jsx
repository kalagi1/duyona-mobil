import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { useEffect, useMemo, useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Alert } from "../src/lib/feedback/store";
import Header from "../components/Header";
import VideoPlayer from "../components/psychologistProfile/videoPlayer";
import { API_CONFIG } from "../src/config/api";
import apiClient from "../src/lib/apiClient";
import { fileToBase64DataUri, postWithMediaFallback } from "../src/lib/mediaUpload";

const PRIMARY = "#A34A38";
const MAX_INTRO_VIDEO_DURATION_MS = 60 * 1000;
const MAX_INTRO_VIDEO_SIZE_BYTES = 100 * 1024 * 1024;

const VIDEO_MIME_BY_EXTENSION = {
  mp4: "video/mp4",
  mov: "video/quicktime",
  webm: "video/webm",
};

const getFileExtension = (value) => {
  const safe = String(value || "").trim();
  const lastDot = safe.lastIndexOf(".");
  if (lastDot < 0) return "";
  return safe.slice(lastDot + 1).toLowerCase();
};

const normalizeIntroVideoAsset = (asset) => {
  const rawName = String(asset?.fileName || asset?.name || "").trim();
  const rawType = String(asset?.mimeType || asset?.type || "")
    .trim()
    .toLowerCase();
  let extension = getFileExtension(rawName);

  if (!extension) {
    if (rawType.includes("quicktime")) extension = "mov";
    else if (rawType.includes("webm")) extension = "webm";
    else extension = "mp4";
  }

  return {
    uri: asset?.uri,
    name: rawName || `intro-${Date.now()}.${extension}`,
    type: VIDEO_MIME_BY_EXTENSION[extension] || rawType || "video/mp4",
  };
};

const getApiErrorMessage = (err, fallbackMessage) => {
  const data = err?.response?.data;
  if (typeof data?.message === "string" && data.message.trim()) {
    return data.message.trim();
  }
  const validationErrors = data?.errors;
  if (validationErrors && typeof validationErrors === "object") {
    const firstError = Object.values(validationErrors).flat().find(Boolean);
    if (typeof firstError === "string" && firstError.trim()) {
      return firstError.trim();
    }
  }
  return fallbackMessage;
};

export default function IntroVideoScreen() {
  const [videoFile, setVideoFile] = useState(null);
  const [profile, setProfile] = useState(null);
  const [saving, setSaving] = useState(false);

  const fetchProfile = async () => {
    try {
      const { data } = await apiClient.get("/profile");
      setProfile(data || null);
    } catch (err) {
      setProfile(null);
    }
  };

  useEffect(() => {
    fetchProfile();
  }, []);

  const currentVideoUrl = useMemo(() => {
    const raw = profile?.intro_video;
    if (!raw) return null;
    if (raw.startsWith("http://") || raw.startsWith("https://")) return raw;
    return `${API_CONFIG.FRONT_URL}${raw.replace(/^\/+/, "")}`;
  }, [profile]);

  const pickVideo = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Videos,
      quality: 1,
    });
    if (!result.canceled && result.assets?.[0]) {
      const asset = result.assets[0];
      const durationMs = Number(asset?.duration || 0);
      const fileSize = Number(asset?.fileSize || 0);

      if (durationMs > MAX_INTRO_VIDEO_DURATION_MS) {
        Alert.alert(
          "Video Çok Uzun",
          "Tanıtım videosu en fazla 1 dakika olabilir.",
        );
        return;
      }

      if (fileSize > MAX_INTRO_VIDEO_SIZE_BYTES) {
        Alert.alert(
          "Video Çok Büyük",
          "Tanıtım videosu en fazla 100 MB olabilir.",
        );
        return;
      }

      setVideoFile(asset);
    }
  };

  const uploadVideo = async () => {
    if (!videoFile) {
      Alert.alert("Uyarı", "Lütfen bir video seçin.");
      return;
    }
    try {
      setSaving(true);
      const introAsset = normalizeIntroVideoAsset(videoFile);
      const formData = new FormData();
      formData.append("intro_video", introAsset);

      const { data } = await postWithMediaFallback({
        path: "/profile",
        form: formData,
        jsonFallback: async () => ({
          intro_video_base64: await fileToBase64DataUri(
            introAsset.uri,
            introAsset.name,
            introAsset.type || "video/mp4",
          ),
        }),
      });

      setVideoFile(null);
      if (data) {
        setProfile(data);
      } else {
        await fetchProfile();
      }
      Alert.alert("Başarılı", "Tanıtım videosu güncellendi.");
    } catch (err) {
      Alert.alert("Hata", getApiErrorMessage(err, "Video yüklenemedi."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.container}>
      <Header title="Tanıtım Videosu" backButton />

      <View style={styles.card}>
        {videoFile?.uri || currentVideoUrl ? (
          <VideoPlayer
            poster={require("../assets/images/logo.png")}
            videoUrl={videoFile?.uri || currentVideoUrl}
          />
        ) : (
          <View style={styles.placeholder}>
            <Ionicons name="videocam-outline" size={32} color={PRIMARY} />
            <Text style={styles.placeholderText}>Henüz video eklenmedi.</Text>
          </View>
        )}
      </View>

      <View style={styles.actions}>
        <TouchableOpacity style={styles.selectBtn} onPress={pickVideo}>
          <Ionicons name="cloud-upload-outline" size={18} color="#fff" />
          <Text style={styles.btnText}>Video Seç</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.saveBtn, saving ? styles.saveDisabled : null]}
          onPress={uploadVideo}
          disabled={saving}
        >
          <Text style={styles.btnText}>
            {saving ? "Yükleniyor..." : "Kaydet"}
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F6F6F6",
  },
  card: {
    margin: 16,
    borderRadius: 16,
    backgroundColor: "#fff",
    padding: 12,
  },
  placeholder: {
    height: 200,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E6D3CD",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  placeholderText: {
    color: "#7a4a42",
    fontSize: 13,
  },
  actions: {
    marginTop: 8,
    paddingHorizontal: 16,
    gap: 12,
  },
  selectBtn: {
    backgroundColor: PRIMARY,
    borderRadius: 14,
    paddingVertical: 12,
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "center",
    gap: 8,
  },
  saveBtn: {
    backgroundColor: "#6B3B2F",
    borderRadius: 14,
    paddingVertical: 12,
    alignItems: "center",
  },
  saveDisabled: {
    opacity: 0.7,
  },
  btnText: {
    color: "#fff",
    fontWeight: "700",
  },
});
