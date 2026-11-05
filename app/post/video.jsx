import { formFieldStyle } from "../src/theme/formInput";
import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as FileSystem from "expo-file-system/legacy";
import * as ImagePicker from "expo-image-picker";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { Alert } from "../src/lib/feedback/store";
import { SafeAreaView } from "react-native-safe-area-context";
import AppHeader from "../components/AppHeader";
import PostVideo from "../components/PostVideo";
import { API_CONFIG } from "../src/config/api";
import apiClient from "../src/lib/apiClient";

const PRIMARY = "#A34A38";
const MAX_SECONDS = 60;
const MAX_BYTES = 50 * 1024 * 1024;
const CAPTION_MAX = 1000;

export default function VideoShareScreen() {
  const params = useLocalSearchParams();
  const agendaId = params?.agenda_id ? String(params.agenda_id) : "";
  const agendaTitle = params?.agenda_title ? String(params.agenda_title) : "";

  const [picking, setPicking] = useState(false);
  const [video, setVideo] = useState(null); // { uri, name, mimeType, size, durationSeconds }
  const [caption, setCaption] = useState("");
  const [uploading, setUploading] = useState(false);

  const pickVideo = async () => {
    if (picking) return;
    setPicking(true);
    try {
      // Not: sistem fotograf secicisi (Android Photo Picker / iOS PHPicker) izin istemez;
      // READ_MEDIA_VIDEO manifestte tanimli olmadigi icin acik izin kapisi koymuyoruz.
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["videos"],
        allowsEditing: false,
        videoMaxDuration: MAX_SECONDS,
        // iOS'ta dosya boyutunu kucultmek icin orta kalite aktarimi
        ...(ImagePicker.VideoExportPreset?.MediumQuality
          ? { videoExportPreset: ImagePicker.VideoExportPreset.MediumQuality }
          : {}),
      });
      if (result.canceled || !result.assets?.[0]) return;

      const asset = result.assets[0];
      const durationSeconds = Math.round(Number(asset.duration || 0) / 1000);
      if (durationSeconds > MAX_SECONDS) {
        Alert.alert("Video çok uzun", `Video en fazla ${MAX_SECONDS} saniye olabilir.`);
        return;
      }

      let size = Number(asset.fileSize || 0);
      if (!size) {
        try {
          const info = await FileSystem.getInfoAsync(asset.uri, { size: true });
          size = Number(info?.size || 0);
        } catch {
          size = 0;
        }
      }
      if (size > MAX_BYTES) {
        Alert.alert(
          "Video çok büyük",
          `Video en fazla ${Math.round(MAX_BYTES / 1024 / 1024)} MB olabilir. Daha kısa ya da düşük kaliteli bir video seç.`,
        );
        return;
      }

      const name = asset.fileName || `video-${Date.now()}.mp4`;
      const ext = name.toLowerCase().endsWith(".mov") ? ".mov" : ".mp4";
      const localUri = `${FileSystem.cacheDirectory}post-video-${Date.now()}${ext}`;
      await FileSystem.copyAsync({ from: asset.uri, to: localUri });
      setVideo({
        uri: localUri,
        width: asset.width,
        height: asset.height,
        name,
        mimeType: asset.mimeType || (name.toLowerCase().endsWith(".mov") ? "video/quicktime" : "video/mp4"),
        size,
        durationSeconds,
      });
    } catch {
      Alert.alert("Hata", "Video alınamadı. iCloud videosunun indirilmesini bekleyip tekrar dene.");
    } finally { setPicking(false); }
  };

  const submit = async () => {
    if (!video || uploading) return;
    setUploading(true);
    try {
      // apiClient'in token yenileme mekanizmasini tetikle (uploadAsync bunu kendisi yapmaz)
      await apiClient.get("/profile").catch(() => {});
      const token =
        (await AsyncStorage.getItem("access_token")) || (await AsyncStorage.getItem("token"));

      const parameters = {
        caption: caption.trim().slice(0, CAPTION_MAX),
        video_duration_seconds: String(video.durationSeconds || 0),
        is_anonymous: "0",
        comments_closed: "0",
      };
      if (agendaId) parameters.agenda_id = agendaId;

      const res = await FileSystem.uploadAsync(`${API_CONFIG.BASE_URL}/posts`, video.uri, {
        httpMethod: "POST",
        uploadType: FileSystem.FileSystemUploadType.MULTIPART,
        fieldName: "video",
        mimeType: video.mimeType,
        parameters,
        headers: {
          Authorization: token ? `Bearer ${token}` : "",
          Accept: "application/json",
          "X-Platform": Platform.OS,
        },
      });

      if (res.status < 200 || res.status >= 300) {
        let message = "Video paylaşılamadı.";
        try {
          const body = JSON.parse(res.body || "{}");
          message =
            body?.message ||
            (body?.errors ? Object.values(body.errors).flat().join("\n") : message);
        } catch {
          if (res.status === 413) message = "Video sunucu için çok büyük.";
        }
        if (res.status === 422 && /en az bir/i.test(message)) {
          message =
            "Sunucu video dosyasını almadı. Sunucudaki dosya yükleme ayarlarını kontrol etmesi için yazılımcıya haber ver.";
        }
        if (res.status === 401) message = "Oturumun süresi dolmuş. Lütfen tekrar giriş yapıp dene.";
        Alert.alert("Paylaşılamadı", message);
        return;
      }

      router.replace("/");
    } catch {
      Alert.alert("Hata", "Video yüklenirken bir sorun oluştu. İnternet bağlantını kontrol edip tekrar dene.");
    } finally {
      setUploading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={["top","left","right"]}>
      <AppHeader
        title="Video Paylaş"
        subtitle={agendaTitle ? `${agendaTitle} gündemi` : undefined}
        showBack
        onBackPress={() => router.back()}
        centerTitle={false}
        bordered
        backgroundColor="#FFFFFF"
      />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {video ? (
            <>
              <PostVideo width={video.width} height={video.height} uri={video.uri} durationSeconds={video.durationSeconds} autoPreview />
              <TouchableOpacity onPress={pickVideo} disabled={uploading} style={styles.changeBtn}>
                <Ionicons name="swap-horizontal" size={16} color={PRIMARY} />
                <Text style={styles.changeText}>Videoyu değiştir</Text>
              </TouchableOpacity>
            </>
          ) : (
            <TouchableOpacity style={styles.pickCard} activeOpacity={0.9} onPress={pickVideo}>
              <View style={styles.pickIcon}>
                <Ionicons name="videocam" size={30} color="#FFFFFF" />
              </View>
              <Text style={styles.pickTitle}>{picking ? "Video hazırlanıyor…" : "Video seç"}</Text>
              <Text style={styles.pickSub}>En fazla {MAX_SECONDS} saniye, {Math.round(MAX_BYTES / 1024 / 1024)} MB</Text>
            </TouchableOpacity>
          )}

          <Text style={styles.label}>Açıklama (isteğe bağlı)</Text>
          <TextInput
            value={caption}
            onChangeText={setCaption}
            placeholder="Videon hakkında bir şeyler yaz..."
            placeholderTextColor="#9CA3AF"
            multiline
            maxLength={CAPTION_MAX}
            editable={!uploading}
            style={formFieldStyle(styles.input, true)}
          />
          <Text style={styles.counter}>
            {caption.length}/{CAPTION_MAX}
          </Text>
        </ScrollView>

        <View style={styles.footer}>
          <TouchableOpacity
            style={[styles.submitBtn, (!video || uploading) && styles.submitBtnDisabled]}
            disabled={!video || uploading}
            onPress={submit}
          >
            {uploading ? (
              <>
                <ActivityIndicator color="#FFFFFF" />
                <Text style={styles.submitText}>Yükleniyor...</Text>
              </>
            ) : (
              <>
                <Ionicons name="cloud-upload-outline" size={20} color="#FFFFFF" />
                <Text style={styles.submitText}>Paylaş</Text>
              </>
            )}
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#FFFFFF" },
  content: { padding: 16, paddingBottom: 24 },
  pickCard: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 40,
    borderRadius: 20,
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderColor: "#E3B8AE",
    backgroundColor: "#FBEFEC",
  },
  pickIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: PRIMARY,
    alignItems: "center",
    justifyContent: "center",
  },
  pickTitle: { marginTop: 12, fontSize: 16, fontWeight: "800", color: "#1E293B" },
  pickSub: { marginTop: 4, fontSize: 12, color: "#6B7280" },
  changeBtn: { flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start", marginTop: 10 },
  changeText: { fontSize: 13, fontWeight: "700", color: PRIMARY },
  label: { marginTop: 18, marginBottom: 8, fontSize: 13, fontWeight: "700", color: "#1E293B" },
  input: {
    minHeight: 96,
    textAlignVertical: "top",
    borderWidth: 1,
    borderColor: "#E8EDF3",
    borderRadius: 14,
    padding: 12,
    fontSize: 14,
    color: "#111827",
    backgroundColor: "#F8FAFC",
  },
  counter: { marginTop: 6, textAlign: "right", fontSize: 11, color: "#9CA3AF" },
  footer: { padding: 16, borderTopWidth: 1, borderTopColor: "#EEF1F4", backgroundColor: "#FFFFFF" },
  submitBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 15,
    borderRadius: 16,
    backgroundColor: PRIMARY,
  },
  submitBtnDisabled: { opacity: 0.45 },
  submitText: { color: "#FFFFFF", fontSize: 15, fontWeight: "800" },
});
