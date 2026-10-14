import * as ImagePicker from "expo-image-picker";
import { useState } from "react";
import {
  Dimensions,
  Image,
  Modal,
  SafeAreaView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View
} from "react-native";
import Ionicons from "react-native-vector-icons/Ionicons";

const ANA_RENK = "#A34A38";

const width = Dimensions.get('window').width
export default function UploadPhotoScreen({photo,setPhoto,step,setStep}) {
  const [sheetAcik, setSheetAcik] = useState(false);

  const kameradanCek = async () => {
    const izin = await ImagePicker.requestCameraPermissionsAsync();
    if (!izin.granted) return;

    const sonuc = await ImagePicker.launchCameraAsync({
      quality: 0.7,
      allowsEditing: true,
      aspect: [1, 1]
    });

    if (!sonuc.canceled) {
      setPhoto(sonuc.assets[0].uri);
      setSheetAcik(false);
    }
  };

  const galeridenSec = async () => {
    const sonuc = await ImagePicker.launchImageLibraryAsync({
      quality: 0.7,
      allowsEditing: true,
      aspect: [1, 1]
    });

    if (!sonuc.canceled) {
      setPhoto(sonuc.assets[0]); // 🔥 BURASI
      setSheetAcik(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      {/* HEADER */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Hesap Kurulumu</Text>
        <View style={{ width: 24 }} />
      </View>

      {/* PROGRESS */}
      <View style={styles.progressRow}>
        {[0,1,2,3,4,5].map((i) => (
          <View
            key={i}
            style={[
              styles.progress,
              i < 3 && { backgroundColor: ANA_RENK }
            ]}
          />
        ))}
      </View>

      {/* BAŞLIK */}
      <Text style={styles.title}>Fotoğraf Yükle</Text>
      <Text style={styles.subtitle}>
        Profiline kişisel bir dokunuş katmak için fotoğraf ekle.
        Fotoğrafın seni anlatsın.
      </Text>

      {/* FOTO ALANI */}
      <TouchableOpacity
        style={styles.avatarWrapper}
        onPress={() => setSheetAcik(true)}
        activeOpacity={0.8}
      >
        <View style={styles.avatarCircle}>
          {photo ? (
            <Image source={{ uri: photo.uri }} style={styles.avatar} />
          ) : (
            <Ionicons name="person" size={70} color="#9CA3AF" />
          )}
        </View>

        <View style={styles.plusButton}>
          <Ionicons name="add" size={18} color="#fff" />
        </View>
      </TouchableOpacity>

      {/* DEVAM */}
      <TouchableOpacity onPress={() => {setStep(6)}} style={styles.continueBtn}>
        <Text style={styles.continueText}>Devam Et</Text>
      </TouchableOpacity>

      {/* MAYBE LATER */}
      <TouchableOpacity>
        <Text style={styles.laterText}>Belki Daha Sonra</Text>
      </TouchableOpacity>

      {/* BOTTOM SHEET */}
      <Modal
        transparent
        visible={sheetAcik}
        animationType="slide"
        onRequestClose={() => setSheetAcik(false)}
      >
        <TouchableOpacity
          style={styles.overlay}
          activeOpacity={1}
          onPress={() => setSheetAcik(false)}
        >
          <View style={styles.sheet}>
            <SheetButton
              icon="camera"
              text="Fotoğraf Çek"
              onPress={kameradanCek}
            />
            <SheetButton
              icon="images"
              text="Galeriden Seç"
              onPress={galeridenSec}
            />
          </View>
        </TouchableOpacity>
      </Modal>
    </SafeAreaView>
  );
}

/* ================= SHEET BUTTON ================= */

const SheetButton = ({ icon, text, onPress }) => (
  <TouchableOpacity style={styles.sheetBtn} onPress={onPress}>
    <View style={styles.sheetIcon}>
      <Ionicons color={"#fff"} name={icon} size={22} />
    </View>
    <Text style={styles.sheetText}>{text}</Text>
  </TouchableOpacity>
);

/* ================= STYLES ================= */

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#fff",
    paddingHorizontal: 20
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 10
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: "500"
  },
  progressRow: {
    flexDirection: "row",
    marginTop: 20,
    marginBottom: 30
  },
  progress: {
    flex: 1,
    height: 4,
    borderRadius: 4,
    backgroundColor: "#E5E7EB",
    marginRight: 6
  },
  title: {
    fontSize: 30,
    fontWeight: "700",
    marginBottom: 10
  },
  subtitle: {
    color: "#6B7280",
    lineHeight: 22,
    marginBottom: 40
  },
  avatarWrapper: {
    alignItems: "center",
    marginBottom: 40
  },
  avatarCircle: {
    width: 160,
    height: 160,
    borderRadius: 80,
    borderWidth: 2,
    borderColor: ANA_RENK,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden"
  },
  avatar: {
    width: "100%",
    height: "100%"
  },
  plusButton: {
    position: "absolute",
    bottom: 10,
    right: width / 2 - 80,
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#111827",
    alignItems: "center",
    justifyContent: "center"
  },
  continueBtn: {
    backgroundColor: ANA_RENK,
    paddingVertical: 18,
    borderRadius: 30,
    alignItems: "center",
    marginBottom: 14
  },
  continueText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "600"
  },
  laterText: {
    textAlign: "center",
    color: "#6B7280",
    fontSize: 14
  },
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.2)",
    justifyContent: "flex-end"
  },
  sheet: {
    backgroundColor: "#fff",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20
  },
  sheetBtn: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 16
  },
  sheetIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: ANA_RENK,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 14
  },
  sheetText: {
    fontSize: 16,
    fontWeight: "500"
  }
});
