import AppHeader from "../components/AppHeader";
import { CameraView, useCameraPermissions } from "expo-camera";
import { BlurView } from "expo-blur";
import * as ImageManipulator from "expo-image-manipulator";
import { router } from "expo-router";
import { useFocusEffect } from "../src/lib/safeNavigation";
import { useCallback, useRef, useState } from "react";
import {
  ActivityIndicator,
  Dimensions,
  StyleSheet,
  StatusBar,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { setCapturedBookCover } from "../src/lib/bookCoverBridge";

const PRIMARY = "#A34A38";
const { width: SCREEN_W, height: SCREEN_H } = Dimensions.get("window");

// Kitap kapagi kadraji: 2:3 (dikey kitap orani), ekranda dikey ortali
const FRAME_W = Math.round(SCREEN_W * 0.66);
const FRAME_H = Math.round(FRAME_W * 1.5);
const HOLE_LEFT = Math.round((SCREEN_W - FRAME_W) / 2);
const HOLE_TOP = Math.round((SCREEN_H - FRAME_H) / 2);

const ABS = { position: "absolute" };

export default function BookCoverCameraScreen() {
  const cameraRef = useRef(null);
  const [permission, requestPermission] = useCameraPermissions();
  useFocusEffect(useCallback(() => {
    const entry = StatusBar.pushStackEntry({
      barStyle: !permission || permission.granted ? "light-content" : "dark-content",
      backgroundColor: "transparent",
      translucent: true,
    });
    return () => StatusBar.popStackEntry(entry);
  }, [permission]));
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);

  const capture = useCallback(async () => {
    if (busy || !cameraRef.current) return;
    setBusy(true);
    try {
      const photo = await cameraRef.current.takePictureAsync({
        quality: 0.9,
        skipProcessing: false,
      });
      if (!photo?.uri) {
        setBusy(false);
        return;
      }

      const pw = photo.width || 0;
      const ph = photo.height || 0;
      let cropped = photo;
      if (pw > 0 && ph > 0) {
        const targetRatio = 2 / 3;
        let cropW = pw;
        let cropH = Math.round(pw / targetRatio);
        if (cropH > ph) {
          cropH = ph;
          cropW = Math.round(ph * targetRatio);
        }
        const originX = Math.round((pw - cropW) / 2);
        const originY = Math.round((ph - cropH) / 2);
        try {
          const out = await ImageManipulator.manipulateAsync(
            photo.uri,
            [
              { crop: { originX, originY, width: cropW, height: cropH } },
              { resize: { width: 480 } },
            ],
            { compress: 0.8, format: ImageManipulator.SaveFormat.JPEG },
          );
          cropped = out;
        } catch {
          cropped = photo;
        }
      }

      setCapturedBookCover({
        uri: cropped.uri,
        name: `book-cover-${Date.now()}.jpg`,
        type: "image/jpeg",
        width: cropped.width,
        height: cropped.height,
      });
      router.back();
    } catch {
      setBusy(false);
    }
  }, [busy]);

  if (!permission) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color="#fff" />
      </View>
    );
  }

  if (!permission.granted) {
    return (
      <SafeAreaView style={styles.permWrap}>
        <Ionicons name="camera-outline" size={44} color={PRIMARY} />
        <Text style={styles.permTitle}>Kamera izni gerekli</Text>
        <Text style={styles.permText}>
          Kitap kapağını çekebilmek için kamera erişimine izin ver.
        </Text>
        <TouchableOpacity style={styles.permBtn} onPress={requestPermission}>
          <Text style={styles.permBtnText}>Devam Et</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => router.back()} style={{ marginTop: 14 }}>
          <Text style={styles.cancelText}>Vazgeç</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  return (
    <View style={styles.root}>
      <CameraView
        ref={cameraRef}
        style={StyleSheet.absoluteFill}
        facing="back"
        onCameraReady={() => setReady(true)}
      />

      {/* Kadraj disindaki alanlar blurlu + karartili */}
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <BlurView
          intensity={38}
          tint="dark"
          style={[ABS, styles.dark, { top: 0, left: 0, right: 0, height: HOLE_TOP }]}
        />
        <BlurView
          intensity={38}
          tint="dark"
          style={[ABS, styles.dark, { bottom: 0, left: 0, right: 0, height: HOLE_TOP }]}
        />
        <BlurView
          intensity={38}
          tint="dark"
          style={[
            ABS,
            styles.dark,
            { top: HOLE_TOP, bottom: HOLE_TOP, left: 0, width: HOLE_LEFT },
          ]}
        />
        <BlurView
          intensity={38}
          tint="dark"
          style={[
            ABS,
            styles.dark,
            { top: HOLE_TOP, bottom: HOLE_TOP, right: 0, width: HOLE_LEFT },
          ]}
        />

        {/* Kitap kadraji */}
        <View
          style={[
            ABS,
            styles.frame,
            { top: HOLE_TOP, left: HOLE_LEFT, width: FRAME_W, height: FRAME_H },
          ]}
        >
          <View style={[styles.corner, styles.cTL]} />
          <View style={[styles.corner, styles.cTR]} />
          <View style={[styles.corner, styles.cBL]} />
          <View style={[styles.corner, styles.cBR]} />
          <View style={styles.spineHint} />
        </View>

        <Text style={[ABS, styles.hint, { top: HOLE_TOP + FRAME_H + 18 }]}>
          Kitabı çerçeveye yerleştir
        </Text>
      </View>

      <AppHeader title="Kapak Çek" transparent titleStyle={styles.titleChip} showBack onBackPress={() => router.back()} safeTop style={{ position: "absolute", top: 0, left: 0, right: 0 }} />

      <SafeAreaView style={styles.bottomBar} edges={["bottom"]}>
        <TouchableOpacity
          style={[styles.shutter, busy && { opacity: 0.6 }]}
          onPress={capture}
          disabled={busy || !ready}
        >
          {busy ? (
            <ActivityIndicator color={PRIMARY} />
          ) : (
            <View style={styles.shutterInner} />
          )}
        </TouchableOpacity>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  titleChip: { alignSelf: "flex-start", overflow: "hidden", backgroundColor: "rgba(255,255,255,0.94)", paddingHorizontal: 12, paddingVertical: 8, borderRadius: 18 },
  root: { flex: 1, backgroundColor: "#000" },
  center: {
    flex: 1,
    backgroundColor: "#000",
    alignItems: "center",
    justifyContent: "center",
  },
  dark: { backgroundColor: "rgba(0,0,0,0.45)" },
  frame: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.4)",
  },
  corner: {
    position: "absolute",
    width: 24,
    height: 24,
    borderColor: "#fff",
  },
  cTL: {
    top: -1.5,
    left: -1.5,
    borderTopWidth: 3,
    borderLeftWidth: 3,
    borderTopLeftRadius: 12,
  },
  cTR: {
    top: -1.5,
    right: -1.5,
    borderTopWidth: 3,
    borderRightWidth: 3,
    borderTopRightRadius: 12,
  },
  cBL: {
    bottom: -1.5,
    left: -1.5,
    borderBottomWidth: 3,
    borderLeftWidth: 3,
    borderBottomLeftRadius: 12,
  },
  cBR: {
    bottom: -1.5,
    right: -1.5,
    borderBottomWidth: 3,
    borderRightWidth: 3,
    borderBottomRightRadius: 12,
  },
  spineHint: {
    position: "absolute",
    left: "15%",
    top: 10,
    bottom: 10,
    width: 1,
    backgroundColor: "rgba(255,255,255,0.28)",
  },
  hint: {
    alignSelf: "center",
    color: "rgba(255,255,255,0.92)",
    fontSize: 13,
    fontWeight: "600",
    textAlign: "center",
    width: "100%",
  },
  topBar: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 12,
  },
  iconBtn: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  topTitle: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "800",
    textShadowColor: "rgba(0,0,0,0.5)",
    textShadowRadius: 4,
  },
  bottomBar: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    alignItems: "center",
    paddingBottom: 18,
  },
  shutter: {
    width: 74,
    height: 74,
    borderRadius: 37,
    backgroundColor: "rgba(255,255,255,0.25)",
    borderWidth: 4,
    borderColor: "#fff",
    alignItems: "center",
    justifyContent: "center",
  },
  shutterInner: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: "#fff",
  },
  permWrap: {
    flex: 1,
    backgroundColor: "#fff",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 32,
    gap: 10,
  },
  permTitle: { fontSize: 17, fontWeight: "800", color: "#1F2430", marginTop: 6 },
  permText: {
    fontSize: 13,
    color: "#6B7280",
    textAlign: "center",
    lineHeight: 19,
  },
  permBtn: {
    marginTop: 12,
    backgroundColor: PRIMARY,
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 28,
  },
  permBtnText: { color: "#fff", fontSize: 14, fontWeight: "800" },
  cancelText: { color: "#9CA3AF", fontSize: 13, fontWeight: "600" },
});
