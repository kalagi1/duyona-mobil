import AppHeader from "../components/AppHeader";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import SnakeLoader from "../components/SnakeLoader";
import { SafeAreaView } from "react-native-safe-area-context";
import * as ImagePicker from "expo-image-picker";
const PRIMARY = "#A34A38";

export default function PostSelectScreen() {
  const params = useLocalSearchParams();
  const busyRef = useRef(false), opened = useRef(false), mounted = useRef(false);
  const [busy, setBusy] = useState(false), [error, setError] = useState(false);
  const agendaId = String(params?.agenda_id || "");
  const agendaTitle = String(params?.agenda_title || "");
  const close = useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace("/home");
  }, []);
  const pickPhotos = useCallback(async () => {
    if (busyRef.current) return;
    busyRef.current = true; setBusy(true); setError(false);
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsMultipleSelection: true,
        orderedSelection: true,
        quality: 1,
        presentationStyle: ImagePicker.UIImagePickerPresentationStyle.FULL_SCREEN,
        preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible
      });
      if (!mounted.current) return;
      if (result.canceled || !result.assets?.length) { close(); return; }
      router.replace({
        pathname: "/post/create",
        params: {
          share_type: "post", agenda_id: agendaId, agenda_title: agendaTitle,
          selected_assets: JSON.stringify(result.assets.map(asset => ({
            id: asset.assetId || asset.uri,
            uri: asset.uri,
            fileName: asset.uri.split("/").pop() || asset.fileName || ""
          })))
        }
      });
    } catch { if (mounted.current) setError(true); }
    finally { busyRef.current = false; if (mounted.current) setBusy(false); }
  }, [agendaId, agendaTitle, close]);
  useEffect(() => {
    mounted.current = true;
    // Present once after route mount; cancellation never reopens the picker.
    const timer = setTimeout(() => {
      if (!opened.current) { opened.current = true; void pickPhotos(); }
    }, 0);
    return () => { mounted.current = false; clearTimeout(timer); };
  }, [pickPhotos]);
  return <SafeAreaView edges={["top", "left", "right"]} style={styles.container}>
    <AppHeader title="Yeni Gönderi" showBack backDisabled={busy} onBackPress={close} />
    <View style={styles.state}>
      {error ? <>
        <Text accessibilityRole="alert" style={styles.message}>Galeri açılamadı.</Text>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel="Galeriyi tekrar aç" disabled={busy} onPress={pickPhotos} style={styles.retry}><Text style={styles.retryText}>Tekrar dene</Text></TouchableOpacity>
      </> : <SnakeLoader accessibilityLabel="Galeri açılıyor" />}
    </View>
  </SafeAreaView>;
}
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#FFFFFF" },
  state: { flex: 1, alignItems: "center", justifyContent: "center", gap: 16 },
  message: { color: "#68707B", fontSize: 14 },
  retry: { minHeight: 44, paddingHorizontal: 20, borderRadius: 22, backgroundColor: PRIMARY, alignItems: "center", justifyContent: "center" },
  retryText: { color: "#FFFFFF", fontSize: 14, fontWeight: "600" }
});
