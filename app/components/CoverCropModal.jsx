import AppHeader from "./AppHeader";
import { Ionicons } from "@expo/vector-icons";
import * as ImageManipulator from "expo-image-manipulator";
import { useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Image, PanResponder, StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from "react-native";
import { Alert } from "../src/lib/feedback/store";
import Modal from "./AppModal";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { clampCoverOffset, getCoverCrop } from "../src/lib/coverCrop";

export default function CoverCropModal({ asset, aspectRatio, onClose, onConfirm }) {
  const { width: screenWidth } = useWindowDimensions();
  const frameWidth = screenWidth - 32;
  const frameHeight = frameWidth / aspectRatio;
  const [image, setImage] = useState(null);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const dragStart = useRef({ x: 0, y: 0 });
  const current = useRef(null);
  useEffect(() => {
    if (!asset?.uri) return;
    let active = true;
    setImage(null); setZoom(1); setOffset({ x: 0, y: 0 });
    ImageManipulator.manipulateAsync(asset.uri, [], { compress: 1, format: ImageManipulator.SaveFormat.JPEG })
      .then(result => { if (active) setImage(result); })
      .catch(() => { if (active) { Alert.alert("Hata", "Fotoğraf açılamadı."); onClose(); } });
    return () => { active = false; };
  }, [asset?.uri]);
  const position = image ? clampCoverOffset(image.width, image.height, frameWidth, frameHeight, zoom, offset.x, offset.y) : { scale: 1, x: 0, y: 0 };
  current.current = { image, zoom, frameWidth, frameHeight, position, busy };
  const gesture = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => Boolean(current.current?.image) && !current.current?.busy,
    onStartShouldSetPanResponderCapture: () => Boolean(current.current?.image) && !current.current?.busy,
    onMoveShouldSetPanResponder: () => Boolean(current.current?.image) && !current.current?.busy,
    onPanResponderTerminationRequest: () => false,
    onShouldBlockNativeResponder: () => true,
    onPanResponderGrant: () => { dragStart.current = current.current.position; },
    onPanResponderMove: (_, state) => {
      const value = current.current;
      if (!value.image || value.busy) return;
      const next = clampCoverOffset(value.image.width, value.image.height, value.frameWidth, value.frameHeight, value.zoom, dragStart.current.x + state.dx, dragStart.current.y + state.dy);
      setOffset({ x: next.x, y: next.y });
    },
  }), []);
  const resize = amount => {
    const nextZoom = Math.max(1, Math.min(4, zoom + amount));
    const next = clampCoverOffset(image.width, image.height, frameWidth, frameHeight, nextZoom, position.x, position.y);
    setZoom(nextZoom); setOffset({ x: next.x, y: next.y });
  };
  const save = async () => {
    if (!image || lock.current) return;
    lock.current = true; setBusy(true);
    try {
      const crop = getCoverCrop(image.width, image.height, frameWidth, frameHeight, zoom, position.x, position.y);
      const result = await ImageManipulator.manipulateAsync(image.uri, [{ crop }], { compress: 0.92, format: ImageManipulator.SaveFormat.JPEG });
      await onConfirm({ ...result, fileName: `cover-${Date.now()}.jpg`, mimeType: "image/jpeg" });
      onClose();
    } catch { Alert.alert("Hata", "Kapak fotoğrafı kaydedilemedi."); }
    finally { lock.current = false; setBusy(false); }
  };
  return <Modal visible={Boolean(asset)} presentationStyle="fullScreen" animationType="slide" onRequestClose={() => { if (!busy) onClose(); }}>
    <SafeAreaProvider style={s.screen}>
    <SafeAreaView style={s.screen} edges={["top", "right", "bottom", "left"]}>
      <AppHeader title="Kapak fotoğrafını kırp" showBack onBackPress={onClose} backDisabled={busy} />
      <View style={s.center}>
        <Text style={s.hint}>Fotoğrafı sürükleyerek kapakta görünecek alanı seç.</Text>
        <View collapsable={false} {...gesture.panHandlers} style={[s.frame, { width: frameWidth, height: frameHeight }]}>
          {image ? <Image pointerEvents="none" source={{ uri: image.uri }} style={{ position: "absolute", width: image.width * position.scale, height: image.height * position.scale, left: (frameWidth - image.width * position.scale) / 2 + position.x, top: (frameHeight - image.height * position.scale) / 2 + position.y }} /> : <ActivityIndicator color="#fff" />}
        </View>
        <View style={s.zoom}>
          <TouchableOpacity disabled={!image || busy || zoom <= 1} onPress={() => resize(-0.25)} style={s.button} accessibilityLabel="Uzaklaştır"><Ionicons name="remove" size={24} color="#fff" /></TouchableOpacity>
          <Text style={s.title}>{zoom.toFixed(2)}×</Text>
          <TouchableOpacity disabled={!image || busy || zoom >= 4} onPress={() => resize(0.25)} style={s.button} accessibilityLabel="Yakınlaştır"><Ionicons name="add" size={24} color="#fff" /></TouchableOpacity>
        </View>
        <Text style={s.hint}>Yalnızca bu çerçevenin içi kaydedilecek. Daha fazla kaydırmak için + ile yakınlaştır.</Text>
      </View>
      <TouchableOpacity disabled={!image || busy} onPress={save} style={[s.save, (!image || busy) && { opacity: 0.5 }]}>
        {busy ? <ActivityIndicator color="#fff" /> : <Text style={s.title}>Kırp ve kaydet</Text>}
      </TouchableOpacity>
    </SafeAreaView>
    </SafeAreaProvider>
  </Modal>;
}
const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#171516" },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 12, paddingTop: 8, paddingBottom: 8 },
  title: { color: "#fff", fontSize: 16, fontWeight: "600" },
  button: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  center: { flex: 1, justifyContent: "center", alignItems: "center", gap: 22 },
  frame: { overflow: "hidden", backgroundColor: "#302B2A", alignItems: "center", justifyContent: "center" },
  hint: { color: "#C9C1BE", fontSize: 13, textAlign: "center", paddingHorizontal: 24 },
  zoom: { flexDirection: "row", alignItems: "center", gap: 20 },
  save: { margin: 20, padding: 16, borderRadius: 16, alignItems: "center", backgroundColor: "#A34A38" },
});
