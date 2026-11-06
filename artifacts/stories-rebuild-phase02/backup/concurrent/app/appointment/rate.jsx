import { formFieldStyle } from "../src/theme/formInput";
import { Ionicons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  Switch,
  Image,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import AppHeader from "../components/AppHeader";
import AppButton from "../components/AppButton";
import apiClient from "../src/lib/apiClient";
import AppAlert from "../components/AppAlert";
import { API_CONFIG } from "../src/config/api";
import AsyncStorage from "@react-native-async-storage/async-storage";

const PRIMARY = "#A34A38";
const TAGS = [
  "Profesyonel",
  "Çözüm Odaklı",
  "Empatik",
  "İyi Dinleyici",
  "Destekleyici",
  "Dakik",
];

export default function AppointmentRateScreen() {
  const params = useLocalSearchParams();
  const appointmentId = params?.appointment_id ? String(params.appointment_id) : null;
  const [appointment, setAppointment] = useState(null);
  const [rating, setRating] = useState(4);
  const [selectedTags, setSelectedTags] = useState([]);
  const [note, setNote] = useState("");
  const [anonymous, setAnonymous] = useState(false);
  const [sending, setSending] = useState(false);
  const [alert, setAlert] = useState({ visible: false, title: "", message: "" });
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const [noteInputY, setNoteInputY] = useState(0);
  const scrollRef = useRef(null);

  const getAvatarUrl = (raw) => {
    if (!raw) return null;
    if (raw.startsWith("http://") || raw.startsWith("https://")) return raw;
    if (raw.startsWith("storage/")) return `${API_CONFIG.FRONT_URL}${raw}`;
    return `${API_CONFIG.FRONT_URL}storage/${raw.replace(/^\/?/, "")}`;
  };

  useEffect(() => {
    if (!appointmentId) return;
    apiClient.get(`/appointments/${appointmentId}`).then((res) => setAppointment(res.data));
  }, [appointmentId]);

  useEffect(() => {
    const showEvent = Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvent = Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";

    const showSub = Keyboard.addListener(showEvent, (event) => {
      setKeyboardHeight(event?.endCoordinates?.height || 0);
    });
    const hideSub = Keyboard.addListener(hideEvent, () => {
      setKeyboardHeight(0);
    });

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  const psychologistName = useMemo(() => {
    return appointment?.psychologist?.name || "Psikolog";
  }, [appointment?.psychologist?.name]);
  const psychologistAvatar = useMemo(
    () => getAvatarUrl(appointment?.psychologist?.profile_image || appointment?.psychologist?.avatar_url),
    [appointment?.psychologist?.profile_image, appointment?.psychologist?.avatar_url]
  );

  const toggleTag = (tag) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const submit = async () => {
    if (!appointmentId) return;
    setSending(true);
    try {
      await apiClient.post(`/appointments/${appointmentId}/rate`, {
        rating,
        rating_tags: selectedTags,
        rating_note: note,
        rating_anonymous: anonymous,
      });
      // Degerlendirme seansi onaylar; psikolog odemesinin serbest kalmasi icin
      // ayrica confirm-completion cagriliyor (eski backend'ler rate icinde yapmiyor).
      try {
        await apiClient.post(`/appointments/${appointmentId}/confirm-completion`);
      } catch {
        // rate zaten onayladiysa 422 doner - sorun degil
      }
      await AsyncStorage.setItem("rating_success", "1");
      router.replace("/");
    } catch (err) {
      setAlert({
        visible: true,
        title: "Hata",
        message: err?.response?.data?.message || "Değerlendirme kaydedilemedi.",
      });
    } finally {
      setSending(false);
    }
  };

  const scrollNoteIntoView = () => {
    requestAnimationFrame(() => {
      scrollRef.current?.scrollTo({
        y: Math.max(0, noteInputY - 120),
        animated: true,
      });
    });
  };

  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        keyboardVerticalOffset={Platform.OS === "ios" ? 8 : 0}
      >
        <ScrollView
          ref={scrollRef}
          style={styles.container}
          contentContainerStyle={[
            styles.content,
            { paddingBottom: Math.max(40, keyboardHeight + 24) },
          ]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="none"
        >
          <AppHeader
            title="Görüşmeyi Değerlendir"
            showBack
            leftIcon="close"
            onBackPress={() => router.back()}
            backgroundColor="#FFFFFF"
          />

          <View style={styles.avatar}>
            {psychologistAvatar ? (
              <Image source={{ uri: psychologistAvatar }} style={styles.avatarImage} />
            ) : null}
          </View>
          <Text style={styles.name}>{psychologistName}</Text>
          <Text style={styles.subTitle}>Klinik Psikolog</Text>

          <Text style={styles.question}>Seansınız nasıldı?</Text>
          <Text style={styles.subQuestion}>
            Görüşmeniz hakkındaki puanınız bizim için çok değerli.
          </Text>

          <View style={styles.stars}>
            {[1, 2, 3, 4, 5].map((n) => (
              <TouchableOpacity key={n} onPress={() => setRating(n)}>
                <Ionicons
                  name={n <= rating ? "star" : "star-outline"}
                  size={28}
                  color={PRIMARY}
                />
              </TouchableOpacity>
            ))}
          </View>

          <Text style={styles.sectionTitle}>Neleri beğendiniz?</Text>
          <View style={styles.tagRow}>
            {TAGS.map((tag) => {
              const active = selectedTags.includes(tag);
              return (
                <TouchableOpacity
                  key={tag}
                  style={[styles.tag, active && styles.tagActive]}
                  onPress={() => toggleTag(tag)}
                >
                  <Text style={[styles.tagText, active && styles.tagTextActive]}>{tag}</Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <Text style={styles.sectionTitle}>Eklemek istediğiniz bir not var mı?</Text>
          <View
            onLayout={(event) => {
              setNoteInputY(event.nativeEvent.layout.y);
            }}
          >
            <TextInput
              placeholder="Deneyiminizi buraya detaylandırabilirsiniz..."
              style={formFieldStyle(styles.textArea, true)}
              value={note}
              onChangeText={setNote}
              onFocus={scrollNoteIntoView}
              multiline
            />
          </View>

          <View style={styles.switchRow}>
            <Switch
              value={anonymous}
              onValueChange={setAnonymous}
              trackColor={{ false: "#E2E8F0", true: "#A34A38" }}
              thumbColor="#FFFFFF"
              ios_backgroundColor="#E2E8F0"
            />
            <Text style={styles.switchText}>Değerlendirmemi isimsiz yap</Text>
          </View>

          <AppButton
            title="Değerlendirmeyi Gönder"
            variant="primary"
            size="lg"
            fullWidth
            loading={sending}
            onPress={submit}
          />

          <AppAlert
            visible={alert.visible}
            title={alert.title}
            message={alert.message}
            onClose={() => setAlert({ visible: false, title: "", message: "" })}
          />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#fff" },
  content: { padding: 24, paddingBottom: 40 },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 18,
  },
  headerTitle: {
    fontSize: 16,
    fontFamily: "Roboto-Bold",
    color: "#2f1d1a",
  },
  avatar: {
    width: 86,
    height: 86,
    borderRadius: 43,
    backgroundColor: "#f2d7cf",
    alignSelf: "center",
    marginTop: 8,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  avatarImage: {
    width: "100%",
    height: "100%",
  },
  name: {
    textAlign: "center",
    marginTop: 12,
    fontSize: 18,
    fontFamily: "Roboto-Bold",
    color: "#1f2937",
  },
  subTitle: {
    textAlign: "center",
    color: "#64748b",
    marginTop: 4,
    fontFamily: "Roboto-Regular",
  },
  question: {
    marginTop: 20,
    fontSize: 16,
    fontFamily: "Roboto-Bold",
    textAlign: "center",
    color: "#2f1d1a",
  },
  subQuestion: {
    textAlign: "center",
    color: "#7b8794",
    marginTop: 6,
    fontFamily: "Roboto-Regular",
  },
  stars: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 10,
    marginTop: 16,
  },
  sectionTitle: {
    marginTop: 22,
    fontFamily: "Roboto-Bold",
    color: "#2f1d1a",
  },
  tagRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    marginTop: 12,
  },
  tag: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 16,
    backgroundColor: "#f6edea",
  },
  tagActive: {
    backgroundColor: "#000000",
  },
  tagText: {
    color: PRIMARY,
    fontFamily: "Roboto-Medium",
  },
  tagTextActive: {
    color: "#fff",
  },
  textArea: {
    borderWidth: 1,
    borderColor: "#e5e7eb",
    borderRadius: 14,
    padding: 12,
    minHeight: 120,
    marginTop: 12,
    textAlignVertical: "top",
  },
  switchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginTop: 18,
  },
  switchText: {
    color: "#6b7280",
    fontFamily: "Roboto-Regular",
  },
  submitBtn: {
    marginTop: 22,
    backgroundColor: PRIMARY,
    paddingVertical: 14,
    borderRadius: 16,
    alignItems: "center",
  },
  submitText: {
    color: "#fff",
    fontFamily: "Roboto-Bold",
  },
});
