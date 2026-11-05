import AppHeader from "../components/AppHeader";
import { Ionicons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { ActivityIndicator, Dimensions, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Alert } from "../src/lib/feedback/store";
import { SafeAreaView } from "react-native-safe-area-context";
import * as ImagePicker from "expo-image-picker";
const PRIMARY = "#A34A38";
const GRID_GAP = 2;
const ITEM_SIZE = (Dimensions.get("window").width - GRID_GAP * 4) / 3;
const PAGE_SIZE = 90;
export default function PostSelectScreen() {
  return <NativePostSelectScreen />;
}
function NativePostSelectScreen() {
  const params = useLocalSearchParams();
  const busyRef = useRef(false);
  const [busy, setBusy] = useState(false);
  const agendaId = String(params?.agenda_id || "");
  const agendaTitle = String(params?.agenda_title || "");
  const pickPhotos = useCallback(async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsMultipleSelection: true,
        orderedSelection: true,
        quality: 1,
        preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible
      });
      if (result.canceled || !result.assets?.length) return;
      router.replace({
        pathname: "/post/create",
        params: {
          share_type: "post",
          agenda_id: agendaId,
          agenda_title: agendaTitle,
          selected_assets: JSON.stringify(result.assets.map(asset => ({
            id: asset.assetId || asset.uri,
            uri: asset.uri,
            fileName: asset.uri.split("/").pop() || asset.fileName || ""
          })))
        }
      });
    } catch {
      Alert.alert("Galeri açılamadı", "Fotoğraf seçici açılamadı. Lütfen tekrar dene.");
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }, [agendaId, agendaTitle]);
  return <SafeAreaView edges={["top", "left", "right"]} style={styles.container}>
      <AppHeader title="Yeni Gönderi" showBack onBackPress={() => router.back()} />
      <View style={styles.permissionWrap}>
        <Ionicons name="images-outline" size={38} color={PRIMARY} />
        <Text style={styles.nativePickerTitle}>Fotoğraflarını seç</Text>
        <Text style={styles.nativePickerHint}>Telefonunun galerisinden paylaşmak istediğin fotoğrafları seç.</Text>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel="Galeriden fotoğraf seç" disabled={busy} onPress={pickPhotos} style={[styles.nativePickerButton, busy && {
        opacity: 0.6
      }]}>
          {busy ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.nativePickerButtonText}>Galeriyi aç</Text>}
        </TouchableOpacity>
        {busy && <Text style={styles.nativePickerHint}>Fotoğraflar cihazdan alınıyor. iCloud üzerindeki fotoğraflar için internet bağlantısı gerekebilir.</Text>}

      </View>
    </SafeAreaView>;
}
const styles = StyleSheet.create({
  nativePickerTitle: {
    fontSize: 20,
    fontWeight: "600",
    color: "#302C2A",
    marginTop: 18
  },
  nativePickerHint: {
    fontSize: 14,
    lineHeight: 21,
    color: "#8A817B",
    textAlign: "center",
    maxWidth: 290,
    marginTop: 10
  },
  nativePickerButton: {
    minHeight: 46,
    minWidth: 180,
    paddingHorizontal: 24,
    borderRadius: 23,
    backgroundColor: PRIMARY,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 24
  },
  nativePickerButtonText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "600"
  },
  container: {
    flex: 1,
    backgroundColor: "#fff"
  },
  topBar: {
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderBottomWidth: 1,
    borderBottomColor: "#f1e7e3"
  },
  topBarTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#1f2937"
  },

  permissionWrap: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center"
  },

});
