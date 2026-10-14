import AsyncStorage from "@react-native-async-storage/async-storage";
import { MaterialIcons } from "@expo/vector-icons";
import { useFocusEffect } from "../src/lib/safeNavigation";
import { router } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Image,
  Modal,
  RefreshControl,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import AppAlert from "../components/AppAlert";
import { API_CONFIG } from "../src/config/api";
import { getAvatarInitials } from "../src/lib/avatar";
import { getAppointmentDate, getAppointmentStart, getAppointmentTime } from "../src/lib/appointmentDateTime";
import { fetchSessionHistory } from "../src/services/sessionHistory";

const PRIMARY = "#A34A38";
const BG = "#F8F6F6";

const getAvatarUrl = (raw) => {
  if (!raw) return null;
  if (raw.startsWith("http://") || raw.startsWith("https://")) return raw;
  if (raw.startsWith("storage/")) return `${API_CONFIG.FRONT_URL}${raw}`;
  return `${API_CONFIG.FRONT_URL}storage/${raw.replace(/^\/?/, "")}`;
};

const formatDate = (date, time) => {
  const parsed = new Date(`${date}T${time}`);
  if (Number.isNaN(parsed.getTime())) return "-";
  return parsed.toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric" });
};

const formatTime = (time) => {
  const [hour, minute] = String(time || "").split(":");
  return `${String(hour || "00").padStart(2, "0")}:${String(minute || "00").padStart(2, "0")}`;
};

const formatMoney = (value) => {
  const num = Number(value || 0);
  if (Number.isNaN(num)) return String(value || "₺0");
  return new Intl.NumberFormat("tr-TR", {
    style: "currency",
    currency: "TRY",
    maximumFractionDigits: 0,
  }).format(num);
};

function normalizeAppointment(item, role) {
  const other = role === "psychologist" ? item?.client : item?.psychologist;
  const start = getAppointmentStart(item);
  const diffMinutes = start ? Math.floor((start.getTime() - Date.now()) / 60000) : 0;
  const aktif = diffMinutes >= -30;
  const appointmentDate = getAppointmentDate(item);
  const appointmentTime = getAppointmentTime(item);

  return {
    id: String(item?.id),
    raw: item,
    pskId: String(other?.id || ""),
    pskName: other?.name || "Danışan",
    tarih: formatDate(appointmentDate, appointmentTime || "00:00"),
    saat: formatTime(appointmentTime),
    tip: item?.session_type || item?.type || "Online Seans",
    aktif,
    color: PRIMARY,
    initials: getAvatarInitials(other?.name || "Danışan", "DA"),
    sure: item?.duration ? `${item.duration} dk` : "50 dk",
    tutar: formatMoney(item?.price || item?.amount || item?.fee),
    puanim: 0,
    yorumum: "",
    avatarUrl: getAvatarUrl(other?.profile_image || other?.avatar_url),
    note: item?.note || "",
  };
}

function AnimatedModalCard({ visible, children }) {
  const scale = useRef(new Animated.Value(0.85)).current;
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) {
      Animated.parallel([
        Animated.spring(scale, { toValue: 1, useNativeDriver: true, tension: 65, friction: 7 }),
        Animated.timing(opacity, { toValue: 1, duration: 200, useNativeDriver: true }),
      ]).start();
    } else {
      scale.setValue(0.85);
      opacity.setValue(0);
    }
  }, [opacity, scale, visible]);

  return <Animated.View style={{ transform: [{ scale }], opacity }}>{children}</Animated.View>;
}

function AlertModal({ visible, onClose, icon, iconColor, iconBg, title, message, children }) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: "rgba(15,23,42,0.6)", alignItems: "center", justifyContent: "center", padding: 24 }}>
        <AnimatedModalCard visible={visible}>
          <View style={{ backgroundColor: "#fff", borderRadius: 24, padding: 24, width: "100%", alignItems: "center" }}>
            <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: iconBg, alignItems: "center", justifyContent: "center", marginBottom: 14 }}>
              <MaterialIcons name={icon} size={30} color={iconColor} />
            </View>
            <Text style={{ fontSize: 17, fontWeight: "800", color: "#1e293b", textAlign: "center" }}>{title}</Text>
            <Text style={{ fontSize: 14, color: "#64748b", textAlign: "center", lineHeight: 20, marginTop: 10, marginBottom: 16 }}>
              {message}
            </Text>
            {children}
          </View>
        </AnimatedModalCard>
      </View>
    </Modal>
  );
}

function GecmisDetayScreen({ randevu, onBack, onBookAgain }) {
  const insets = useSafeAreaInsets();
  const [showDegerlendirModal, setShowDegerlendirModal] = useState(false);
  const [seciliPuan, setSeciliPuan] = useState(0);
  const [yorumMetni, setYorumMetni] = useState("");
  const [degerlendirmeTamamlandi, setDegerlendirmeTamamlandi] = useState(randevu.puanim > 0);
  const [kaydedilenPuan, setKaydedilenPuan] = useState(randevu.puanim);
  const [kaydedilenYorum, setKaydedilenYorum] = useState(randevu.yorumum);

  useEffect(() => {
    AsyncStorage.getItem(`@duyona_degerlendirme_${randevu.id}`)
      .then((v) => {
        if (!v) return;
        const d = JSON.parse(v);
        setKaydedilenPuan(d.puan || 0);
        setKaydedilenYorum(d.yorum || "");
        setDegerlendirmeTamamlandi(Boolean(d.puan));
      })
      .catch(() => {});
  }, [randevu.id]);

  return (
    <View style={{ flex: 1, backgroundColor: BG }}>
      <View style={{ backgroundColor: BG, flexDirection: "row", alignItems: "center", paddingHorizontal: 8, paddingTop: 0, paddingBottom: 2 }}>
        <TouchableOpacity style={{ width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" }} onPress={onBack}>
          <MaterialIcons name="arrow-back" size={24} color="#1e293b" />
        </TouchableOpacity>
        <Text style={{ flex: 1, textAlign: "center", fontSize: 17, fontWeight: "700", color: "#1e293b", marginRight: 44 }}>Seans Detayı</Text>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: insets.bottom + 32 }}>
        <View style={{ backgroundColor: "#fff", borderRadius: 20, padding: 18, borderWidth: 1, borderColor: "#f1f5f9", shadowColor: "#000", shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, shadowRadius: 8, elevation: 3 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
            <View style={{ width: 60, height: 60, borderRadius: 18, backgroundColor: `${randevu.color}18`, alignItems: "center", justifyContent: "center", borderWidth: 2, borderColor: `${randevu.color}33`, overflow: "hidden" }}>
              {randevu.avatarUrl ? (
                <Image source={{ uri: randevu.avatarUrl }} style={{ width: 60, height: 60 }} />
              ) : (
                <Text style={{ fontSize: 18, fontWeight: "900", color: randevu.color }}>{randevu.initials}</Text>
              )}
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 10, fontWeight: "700", color: PRIMARY, letterSpacing: 0.8, textTransform: "uppercase" }}>Tamamlanan Seans</Text>
              <Text style={{ fontSize: 16, fontWeight: "800", color: "#1e293b", marginTop: 2 }}>{randevu.pskName}</Text>
            </View>
            <View style={{ paddingHorizontal: 10, paddingVertical: 5, backgroundColor: "#f1f5f9", borderRadius: 20 }}>
              <Text style={{ fontSize: 11, fontWeight: "700", color: "#64748b" }}>Tamamlandı</Text>
            </View>
          </View>
        </View>

        <View style={{ backgroundColor: "#fff", borderRadius: 20, padding: 18, borderWidth: 1, borderColor: "#f1f5f9", shadowColor: "#000", shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, shadowRadius: 8, elevation: 3, gap: 14 }}>
          <Text style={{ fontSize: 15, fontWeight: "800", color: "#1e293b" }}>Seans Bilgileri</Text>
          <View style={{ flexDirection: "row", gap: 10 }}>
            <View style={{ flex: 1, backgroundColor: BG, borderRadius: 14, padding: 12, gap: 6, alignItems: "center" }}>
              <MaterialIcons name="calendar-today" size={20} color={PRIMARY} />
              <Text style={{ fontSize: 11, color: "#94a3b8", fontWeight: "600" }}>Tarih</Text>
              <Text style={{ fontSize: 13, fontWeight: "700", color: "#1e293b", textAlign: "center" }}>{randevu.tarih}</Text>
            </View>
            <View style={{ flex: 1, backgroundColor: BG, borderRadius: 14, padding: 12, gap: 6, alignItems: "center" }}>
              <MaterialIcons name="schedule" size={20} color={PRIMARY} />
              <Text style={{ fontSize: 11, color: "#94a3b8", fontWeight: "600" }}>Saat</Text>
              <Text style={{ fontSize: 13, fontWeight: "700", color: "#1e293b" }}>{randevu.saat}</Text>
            </View>
            <View style={{ flex: 1, backgroundColor: BG, borderRadius: 14, padding: 12, gap: 6, alignItems: "center" }}>
              <MaterialIcons name="timer" size={20} color={PRIMARY} />
              <Text style={{ fontSize: 11, color: "#94a3b8", fontWeight: "600" }}>Süre</Text>
              <Text style={{ fontSize: 13, fontWeight: "700", color: "#1e293b" }}>{randevu.sure}</Text>
            </View>
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingTop: 10, borderTopWidth: 1, borderTopColor: "#f1f5f9" }}>
            <Text style={{ fontSize: 14, color: "#64748b", fontWeight: "500" }}>Ödenen Tutar</Text>
            <Text style={{ fontSize: 18, fontWeight: "800", color: PRIMARY }}>{randevu.tutar}</Text>
          </View>
        </View>

        <View style={{ backgroundColor: "#fff", borderRadius: 20, padding: 18, borderWidth: 1, borderColor: "#f1f5f9", shadowColor: "#000", shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, shadowRadius: 8, elevation: 3, gap: 12 }}>
          <Text style={{ fontSize: 15, fontWeight: "800", color: "#1e293b" }}>Değerlendirmem</Text>
          {degerlendirmeTamamlandi ? (
            <>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                {[1, 2, 3, 4, 5].map((i) => (
                  <MaterialIcons key={i} name={i <= kaydedilenPuan ? "star" : "star-border"} size={28} color={i <= kaydedilenPuan ? "#f59e0b" : "#e2e8f0"} />
                ))}
                <Text style={{ fontSize: 16, fontWeight: "800", color: "#1e293b", marginLeft: 8 }}>{kaydedilenPuan}.0</Text>
              </View>
              {kaydedilenYorum ? (
                <View style={{ backgroundColor: BG, borderRadius: 14, padding: 14 }}>
                  <Text style={{ fontSize: 14, color: "#334155", lineHeight: 22 }}>&quot;{kaydedilenYorum}&quot;</Text>
                </View>
              ) : null}
            </>
          ) : (
            <View style={{ alignItems: "center", gap: 8, paddingVertical: 12 }}>
              <MaterialIcons name="star-outline" size={36} color="#cbd5e1" />
              <Text style={{ fontSize: 14, color: "#94a3b8", textAlign: "center" }}>Bu seans için henüz değerlendirme yapmadınız.</Text>
              <TouchableOpacity style={{ paddingHorizontal: 20, paddingVertical: 10, backgroundColor: `${PRIMARY}12`, borderRadius: 12 }} onPress={() => setShowDegerlendirModal(true)}>
                <Text style={{ fontSize: 13, fontWeight: "700", color: PRIMARY }}>Değerlendir</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      </ScrollView>

      <AlertModal
        visible={showDegerlendirModal}
        onClose={() => setShowDegerlendirModal(false)}
        icon="star"
        iconColor="#f59e0b"
        iconBg="#fef3c7"
        title="Seansı Değerlendir"
        message={`${randevu.pskName} ile olan seansınızı puanlayın.`}
      >
        <View style={{ flexDirection: "row", gap: 8, marginBottom: 16 }}>
          {[1, 2, 3, 4, 5].map((i) => (
            <TouchableOpacity key={i} onPress={() => setSeciliPuan(i)}>
              <MaterialIcons name={i <= seciliPuan ? "star" : "star-border"} size={36} color={i <= seciliPuan ? "#f59e0b" : "#e2e8f0"} />
            </TouchableOpacity>
          ))}
        </View>
        <TextInput
          style={{ width: "100%", backgroundColor: "#f8fafc", borderRadius: 14, padding: 14, fontSize: 14, color: "#334155", minHeight: 80, textAlignVertical: "top", borderWidth: 1, borderColor: "#f1f5f9", marginBottom: 16 }}
          placeholder="Yorumunuzu yazın (isteğe bağlı)"
          placeholderTextColor="#94a3b8"
          multiline
          value={yorumMetni}
          onChangeText={setYorumMetni}
        />
        <TouchableOpacity
          style={{ width: "100%", paddingVertical: 14, backgroundColor: seciliPuan === 0 ? "#e2e8f0" : PRIMARY, borderRadius: 14, alignItems: "center", marginBottom: 10 }}
          disabled={seciliPuan === 0}
          onPress={() => {
            setKaydedilenPuan(seciliPuan);
            setKaydedilenYorum(yorumMetni);
            setDegerlendirmeTamamlandi(true);
            setShowDegerlendirModal(false);
            AsyncStorage.setItem(`@duyona_degerlendirme_${randevu.id}`, JSON.stringify({ puan: seciliPuan, yorum: yorumMetni })).catch(() => {});
          }}
        >
          <Text style={{ fontSize: 15, fontWeight: "700", color: seciliPuan === 0 ? "#94a3b8" : "#fff" }}>Gönder</Text>
        </TouchableOpacity>
        <TouchableOpacity style={{ width: "100%", paddingVertical: 14, backgroundColor: "#f1f5f9", borderRadius: 14, alignItems: "center" }} onPress={() => setShowDegerlendirModal(false)}>
          <Text style={{ fontSize: 15, fontWeight: "600", color: "#64748b" }}>Vazgeç</Text>
        </TouchableOpacity>
      </AlertModal>
    </View>
  );
}

export default function SessionHistoryScreen() {
  const insets = useSafeAreaInsets();
  const [aktifTab, setAktifTab] = useState("gecmis");
  const [detay, setDetay] = useState(null);
  const [gecmisDetay, setGecmisDetay] = useState(null);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [role, setRole] = useState("psychologist");
  const [rawAppointments, setRawAppointments] = useState([]);
  const [alert, setAlert] = useState({ visible: false, title: "", message: "" });

  const loadData = useCallback(async (mode = "initial") => {
    if (mode === "refresh") setRefreshing(true);
    else setLoading(true);

    try {
      const rawUser = await AsyncStorage.getItem("user");
      let nextRole = "psychologist";
      if (rawUser) {
        const parsed = JSON.parse(rawUser);
        if (parsed?.role) nextRole = parsed.role;
      }
      setRole(nextRole);
      const data = await fetchSessionHistory();
      setRawAppointments(Array.isArray(data) ? data : []);
    } catch (err) {
      setAlert({
        visible: true,
        title: "Hata",
        message: err?.response?.data?.message || "Randevular alınamadı.",
      });
      setRawAppointments([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData])
  );

  const tumRandevular = useMemo(
    () => rawAppointments.map((item) => normalizeAppointment(item, role)),
    [rawAppointments, role]
  );

  const liste = useMemo(
    () =>
      tumRandevular
        .filter((r) => (aktifTab === "aktif" ? r.aktif : !r.aktif))
        .sort((a, b) => (getAppointmentStart(b.raw)?.getTime() || 0) - (getAppointmentStart(a.raw)?.getTime() || 0)),
    [tumRandevular, aktifTab]
  );

  const handleBookAgain = useCallback((randevu) => {
    if (role === "psychologist") {
      setAlert({ visible: true, title: "Erişim Yok", message: "Psikolog hesabıyla randevu alamazsınız." });
      return;
    }
    if (!randevu?.pskId) {
      setAlert({ visible: true, title: "Bilgi", message: "Tekrar randevu akışı açılamadı." });
      return;
    }
    setGecmisDetay(null);
    router.push({ pathname: "/appointment/book", params: { id: String(randevu.pskId) } });
  }, [role]);

  const openActiveDetail = useCallback((randevu) => {
    if (!randevu?.raw?.id) return;
    router.push({ pathname: "/appointment/appointment-detail", params: { id: String(randevu.raw.id) } });
  }, []);

  return (
    <View style={{ flex: 1, backgroundColor: BG }}>
      <View style={{ backgroundColor: BG, flexDirection: "row", alignItems: "center", paddingHorizontal: 8, paddingTop: insets.top, paddingBottom: 2 }}>
        <TouchableOpacity style={{ width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" }} onPress={() => router.back()}>
          <MaterialIcons name="arrow-back" size={24} color="#1e293b" />
        </TouchableOpacity>
        <Text style={{ flex: 1, textAlign: "center", fontSize: 17, fontWeight: "700", color: "#1e293b", marginRight: 44 }}>Randevularım</Text>
      </View>

      <View style={{ flexDirection: "row", backgroundColor: "#fff", borderBottomWidth: 1, borderBottomColor: `${PRIMARY}18` }}>
        {["aktif", "gecmis"].map((tab) => (
          <TouchableOpacity key={tab} style={{ flex: 1, paddingVertical: 14, alignItems: "center", borderBottomWidth: 2, borderBottomColor: aktifTab === tab ? PRIMARY : "transparent" }} onPress={() => setAktifTab(tab)}>
            <Text style={{ fontSize: 13, fontWeight: "700", color: aktifTab === tab ? PRIMARY : "#94a3b8" }}>
              {tab === "aktif" ? "Aktif Randevular" : "Geçmiş Randevular"}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {loading ? (
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
          <ActivityIndicator color={PRIMARY} />
        </View>
      ) : (
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: insets.bottom + 24 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => loadData("refresh")} tintColor={PRIMARY} />}
        >
          {liste.length === 0 ? (
            <View style={{ alignItems: "center", paddingTop: 80, gap: 12 }}>
              <View style={{ width: 80, height: 80, borderRadius: 40, backgroundColor: `${PRIMARY}12`, alignItems: "center", justifyContent: "center" }}>
                <MaterialIcons name="event-busy" size={36} color={PRIMARY} />
              </View>
              <Text style={{ fontSize: 17, fontWeight: "700", color: "#1e293b" }}>Randevu Yok</Text>
              <Text style={{ fontSize: 14, color: "#94a3b8", textAlign: "center", paddingHorizontal: 32 }}>
                {aktifTab === "aktif" ? "Henüz aktif randevunuz bulunmuyor." : "Geçmiş randevunuz bulunmuyor."}
              </Text>
            </View>
          ) : (
            liste.map((r) => (
              <View key={r.id} style={{ backgroundColor: "#fff", borderRadius: 20, overflow: "hidden", borderWidth: 1, borderColor: "#f1f5f9", shadowColor: "#000", shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, shadowRadius: 8, elevation: 3 }}>
                <View style={{ height: 3, backgroundColor: r.aktif ? PRIMARY : "#cbd5e1" }} />
                <View style={{ padding: 16 }}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 14 }}>
                    <View style={{ width: 52, height: 52, borderRadius: 14, backgroundColor: `${r.color}18`, alignItems: "center", justifyContent: "center", borderWidth: 1.5, borderColor: `${r.color}33`, overflow: "hidden" }}>
                      {r.avatarUrl ? (
                        <Image source={{ uri: r.avatarUrl }} style={{ width: 52, height: 52 }} />
                      ) : (
                        <Text style={{ fontSize: 16, fontWeight: "900", color: r.color }}>{r.initials}</Text>
                      )}
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontSize: 10, fontWeight: "700", color: PRIMARY, letterSpacing: 0.8, textTransform: "uppercase", marginBottom: 2 }}>{r.tip}</Text>
                      <Text style={{ fontSize: 15, fontWeight: "800", color: "#1e293b" }}>{r.pskName}</Text>
                    </View>
                    {r.aktif ? (
                      <View style={{ paddingHorizontal: 10, paddingVertical: 4, backgroundColor: "#dcfce7", borderRadius: 20 }}>
                        <Text style={{ fontSize: 11, fontWeight: "700", color: "#16a34a" }}>Aktif</Text>
                      </View>
                    ) : (
                      <View style={{ paddingHorizontal: 10, paddingVertical: 4, backgroundColor: "#f1f5f9", borderRadius: 20 }}>
                        <Text style={{ fontSize: 11, fontWeight: "700", color: "#94a3b8" }}>Tamamlandı</Text>
                      </View>
                    )}
                  </View>

                  <View style={{ flexDirection: "row", gap: 10, marginBottom: 14 }}>
                    <View style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: BG, borderRadius: 12, padding: 10 }}>
                      <MaterialIcons name="calendar-today" size={16} color={PRIMARY} />
                      <Text style={{ fontSize: 13, fontWeight: "600", color: "#1e293b" }}>{r.tarih}</Text>
                    </View>
                    <View style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: BG, borderRadius: 12, padding: 10 }}>
                      <MaterialIcons name="schedule" size={16} color={PRIMARY} />
                      <Text style={{ fontSize: 13, fontWeight: "600", color: "#1e293b" }}>{r.saat}</Text>
                    </View>
                  </View>

                  {r.aktif ? (
                    <View style={{ flexDirection: "row", gap: 10 }}>
                      <TouchableOpacity style={{ flex: 1, paddingVertical: 13, backgroundColor: PRIMARY, borderRadius: 14, alignItems: "center", shadowColor: PRIMARY, shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.25, shadowRadius: 6, elevation: 4 }} onPress={() => router.push({ pathname: "/appointment/appointmentroom", params: { appointment_id: String(r.raw.id) } })}>
                        <Text style={{ fontSize: 13, fontWeight: "700", color: "#fff" }}>Seansa Katıl</Text>
                      </TouchableOpacity>
                      <TouchableOpacity style={{ flex: 1, paddingVertical: 13, backgroundColor: `${PRIMARY}12`, borderRadius: 14, alignItems: "center" }} onPress={() => openActiveDetail(r)}>
                        <Text style={{ fontSize: 13, fontWeight: "700", color: PRIMARY }}>Detaylar & İptal</Text>
                      </TouchableOpacity>
                    </View>
                  ) : (
                    <View style={{ flexDirection: "row", gap: 10 }}>
                      {role !== "psychologist" ? (
                        <TouchableOpacity style={{ flex: 1, paddingVertical: 13, backgroundColor: `${PRIMARY}12`, borderRadius: 14, alignItems: "center" }} onPress={() => handleBookAgain(r)}>
                          <Text style={{ fontSize: 13, fontWeight: "700", color: PRIMARY }}>Tekrar Randevu Al</Text>
                        </TouchableOpacity>
                      ) : null}
                      <TouchableOpacity style={{ flex: 1, paddingVertical: 13, backgroundColor: BG, borderRadius: 14, alignItems: "center", borderWidth: 1, borderColor: "#e2e8f0" }} onPress={() => setGecmisDetay(r)}>
                        <Text style={{ fontSize: 13, fontWeight: "700", color: "#64748b" }}>Detaylar</Text>
                      </TouchableOpacity>
                    </View>
                  )}
                </View>
              </View>
            ))
          )}
        </ScrollView>
      )}

      <Modal visible={!!detay} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setDetay(null)}>
        {detay ? (
          <View style={{ flex: 1, backgroundColor: BG }}>
            <View style={{ backgroundColor: BG, flexDirection: "row", alignItems: "center", paddingHorizontal: 8, paddingTop: insets.top, paddingBottom: 2 }}>
              <TouchableOpacity style={{ width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" }} onPress={() => setDetay(null)}>
                <MaterialIcons name="arrow-back" size={24} color="#1e293b" />
              </TouchableOpacity>
              <Text style={{ flex: 1, textAlign: "center", fontSize: 17, fontWeight: "700", color: "#1e293b", marginRight: 44 }}>Randevu Detayı</Text>
            </View>
          </View>
        ) : null}
      </Modal>

      <Modal visible={!!gecmisDetay} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setGecmisDetay(null)}>
        {gecmisDetay ? <GecmisDetayScreen randevu={gecmisDetay} onBack={() => setGecmisDetay(null)} onBookAgain={handleBookAgain} /> : null}
      </Modal>

      <AppAlert visible={alert.visible} title={alert.title} message={alert.message} onClose={() => setAlert({ visible: false, title: "", message: "" })} />
    </View>
  );
}
