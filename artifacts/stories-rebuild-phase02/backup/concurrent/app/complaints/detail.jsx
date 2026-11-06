import { formFieldStyle } from "../src/theme/formInput";
import AppHeader from "../components/AppHeader";
import { EMPTY_LAYOUT, EMPTY_TITLE, EMPTY_DESCRIPTION } from "../src/theme/emptyState";
import TurkishUppercaseText from "../components/TurkishUppercaseText";
import { Ionicons } from "@expo/vector-icons";
import DateTimePicker from "@react-native-community/datetimepicker";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import Modal from "../components/AppModal";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import AppAlert from "../components/AppAlert";
import apiClient from "../src/lib/apiClient";

const PRIMARY = "#A34A38";
const SOFT_TEXT = "#8B6F68";

const parseComplaintMeta = (complaint) => {
  const text = String(complaint?.description || "");
  const lines = text.split("\n").map((line) => line.trim());
  const pick = (prefix) => lines.find((line) => line.startsWith(prefix))?.replace(prefix, "").trim() || "—";
  return {
    category: pick("Kategori:"),
    detail: pick("Durum:"),
    frequency: pick("Sıklık:"),
    budget: pick("Bütçe Tercihi:"),
    privacy: pick("Gizlilik:"),
  };
};

const getComplaintStatusLabel = (status) => {
  const normalized = String(status || "").toLowerCase();
  if (normalized === "accepted") return "Kabul Edildi";
  if (normalized === "closed") return "Kapandı";
  return "Açık";
};

export default function ComplaintDetailScreen() {
  const params = useLocalSearchParams();
  const insets = useSafeAreaInsets();
  const complaintId = params?.id ? String(params.id) : null;
  const [complaint, setComplaint] = useState(null);
  const [user, setUser] = useState(null);
  const [price, setPrice] = useState("");
  const [message, setMessage] = useState("");
  const [scheduleVisible, setScheduleVisible] = useState(false);
  const [androidDatePickerVisible, setAndroidDatePickerVisible] = useState(false);
  const [tempDate, setTempDate] = useState(new Date());
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [availableHours, setAvailableHours] = useState([]);
  const [selectedHour, setSelectedHour] = useState(null);
  const [activeOffer, setActiveOffer] = useState(null);
  const [selectedOfferCard, setSelectedOfferCard] = useState(null);
  const [withdrawConfirmVisible, setWithdrawConfirmVisible] = useState(false);
  const [alert, setAlert] = useState({ visible: false, title: "", message: "" });

  const showAlert = (title, message) => setAlert({ visible: true, title, message });

  const fetchComplaint = async () => {
    if (!complaintId) return;
    try {
      const { data } = await apiClient.get(`/complaints/${complaintId}`);
      setComplaint(data || null);
      const myOffer = data?.offers?.[0];
      if (myOffer) {
        setPrice(String(myOffer.price || ""));
        setMessage(myOffer.message || "");
      }
    } catch (err) {
      showAlert("Hata", err?.response?.data?.message || "Şikayet yüklenemedi.");
    }
  };

  useEffect(() => {
    fetchComplaint();
  }, [complaintId]);

  useEffect(() => {
    apiClient.get("/profile")
      .then((res) => setUser(res.data))
      .catch(() => setUser(null));
  }, []);

  const submitOffer = async () => {
    if (!price) return;
    try {
      if (myOffer?.id) {
        await apiClient.put(`/complaint-offers/${myOffer.id}`, {
          price: Number(price),
          message: message || null,
        });
        fetchComplaint();
        showAlert("Güncellendi", "Teklifin güncellendi.");
      } else {
        await apiClient.post(`/complaints/${complaintId}/offers`, {
          price: Number(price),
          message: message || null,
        });
        await fetchComplaint();
        showAlert("Teklif Gönderildi", "Teklifin başarıyla iletildi.");
      }
    } catch (err) {
      showAlert("Hata", err?.response?.data?.message || "Teklif gönderilemedi.");
    }
  };

  const withdrawOffer = async () => {
    if (!myOffer?.id) return;
    try {
      await apiClient.delete(`/complaint-offers/${myOffer.id}`);
      setPrice("");
      setMessage("");
      fetchComplaint();
    } catch (err) {
      showAlert("Hata", err?.response?.data?.message || "Teklif geri çekilemedi.");
    }
  };

  const myOffer = complaint?.offers?.[0];
  const isPsychologist = user?.role === "psychologist";
  const complaintMeta = parseComplaintMeta(complaint);
  const offerCount = Array.isArray(complaint?.offers) ? complaint.offers.length : 0;
  const budgetValue =
    complaint?.budget && Number.isFinite(Number(complaint.budget))
      ? `${Number(complaint.budget).toFixed(2)}₺`
      : complaintMeta.budget !== "—"
        ? complaintMeta.budget
        : "Belirtilmedi";

  const loadSlots = async (psychologistId, date) => {
    try {
      const dateStr = date.toISOString().slice(0, 10);
      const { data } = await apiClient.get(`/psychologists/${psychologistId}/slots`, {
        params: { start: dateStr, end: dateStr },
      });
      const available = (Array.isArray(data) ? data : [])
        .filter((s) => s.date === dateStr && s.status === "available")
        .map((s) => s.hour);
      setAvailableHours(available);
      setSelectedHour(available.length ? available[0] : null);
    } catch (err) {
      setAvailableHours([]);
      setSelectedHour(null);
      showAlert("Hata", "Müsait saatler yüklenemedi.");
    }
  };

  const openSchedule = (offer) => {
    setActiveOffer(offer);
    const baseDate = new Date();
    setTempDate(baseDate);
    setSelectedDate(baseDate);
    setAndroidDatePickerVisible(false);
    setScheduleVisible(true);
    loadSlots(offer.psychologist_id, baseDate);
  };

  const acceptOfferWithSchedule = async () => {
    if (!activeOffer?.id || selectedHour === null) {
      showAlert("Uyarı", "Lütfen uygun bir saat seçin.");
      return;
    }
    const dateStr = selectedDate.toISOString().slice(0, 10);
    setScheduleVisible(false);
    setSelectedOfferCard(null);
    router.push({
      pathname: "/appointment/payment",
      params: {
        type: "appointment",
        id: String(activeOffer?.psychologist_id || activeOffer?.psychologist?.id || ""),
        name: String(activeOffer?.psychologist?.name || "Psikolog"),
        avatar: String(
          activeOffer?.psychologist?.profile_image ||
            activeOffer?.psychologist?.avatar_url ||
            activeOffer?.psychologist?.profile_photo ||
            ""
        ),
        date: dateStr,
        hour: String(selectedHour),
        area: String(complaint?.category || complaint?.title || "Online Seans"),
        note: String(complaint?.description || activeOffer?.message || ""),
        price: String(activeOffer?.price || ""),
        complaintId: String(complaintId || ""),
        offerId: String(activeOffer?.id || ""),
      },
    });
  };

  return (
    <SafeAreaView style={styles.container} edges={["top","left","right"]}>
      <AppHeader title="Tekliflerim" showBack onBackPress={() => router.back()} />
      <KeyboardAvoidingView
        style={styles.body}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <ScrollView
          contentContainerStyle={[
            styles.content,
            { paddingBottom: Math.max(insets.bottom, 16) + 28 },
          ]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "on-drag"}
        >
          <View style={styles.heroCard}>
          <View style={styles.heroHeaderRow}>
            <View style={styles.heroTitleWrap}>
              <TurkishUppercaseText style={styles.heroEyebrow}>Teklif Talebi</TurkishUppercaseText>
              <Text style={styles.title}>{complaint?.title || "Şikayet"}</Text>
              {complaintMeta.category !== "—" ? (
                <Text style={styles.heroInfoText}>
                  <Text style={styles.heroInfoLabel}>Kategori: </Text>
                  {complaintMeta.category}
                </Text>
              ) : null}
            </View>
            <View
              style={[
                styles.statusBadge,
                complaint?.status === "accepted" ? styles.statusBadgeAccepted : styles.statusBadgeOpen,
              ]}
            >
              <Text
                style={[
                  styles.statusBadgeText,
                  complaint?.status === "accepted"
                    ? styles.statusBadgeTextAccepted
                    : styles.statusBadgeTextOpen,
                ]}
              >
                {getComplaintStatusLabel(complaint?.status)}
              </Text>
            </View>
          </View>

          {complaintMeta.detail !== "—" ? (
            <Text style={styles.heroInfoTextAlt}>
              <Text style={styles.heroInfoLabel}>Durum: </Text>
              {complaintMeta.detail}
            </Text>
          ) : (
            <Text style={styles.desc}>{complaint?.description || "-"}</Text>
          )}

          <View style={styles.requestMetaList}>
            <View style={styles.requestMetaRow}>
              <Ionicons name="calendar-outline" size={19} color={PRIMARY} />
              <Text style={styles.requestMetaText}>Sıklık: {complaintMeta.frequency}</Text>
            </View>
            <View style={styles.requestMetaRow}>
              <Ionicons name="card-outline" size={19} color={PRIMARY} />
              <Text style={styles.requestMetaText}>Bütçe Tercihi: {complaintMeta.budget}</Text>
            </View>
            <View style={styles.requestMetaRow}>
              <Ionicons name="eye-outline" size={19} color={PRIMARY} />
              <Text style={styles.requestMetaText}>Gizlilik: {complaintMeta.privacy}</Text>
            </View>
          </View>

          <View style={styles.metaGrid}>
            <View style={[styles.metaCard, styles.metaCardSoft]}>
              <TurkishUppercaseText style={styles.metaLabel}>Bütçe</TurkishUppercaseText>
              <Text style={styles.metaValueStrong}>{budgetValue}</Text>
            </View>
            <View style={[styles.metaCard, styles.metaCardSoft]}>
              <TurkishUppercaseText style={styles.metaLabel}>Teklif Sayısı</TurkishUppercaseText>
              <Text style={styles.metaValueStrong}>{offerCount}</Text>
            </View>
          </View>
        </View>

          {isPsychologist ? (
            <View style={styles.card}>
              <Text style={styles.sectionTitle}>Teklif Ver</Text>
              <TextInput
                placeholder="Teklif mesajı"
                style={formFieldStyle(styles.input, false)}
                value={message}
                onChangeText={setMessage}
                editable={!myOffer}
              />
              <TextInput
                placeholder="Fiyat"
                style={formFieldStyle(styles.input, false)}
                keyboardType="numeric"
                value={price}
                onChangeText={setPrice}
                editable={!myOffer}
              />
              <TouchableOpacity style={styles.primaryButton} onPress={submitOffer} disabled={complaint?.status === "accepted"}>
                <Text style={styles.primaryButtonText}>
                  {complaint?.status === "accepted" ? "Teklif Kabul Edildi" : myOffer ? "Teklifi Güncelle" : "Teklif Ver"}
                </Text>
              </TouchableOpacity>
              {myOffer && complaint?.status !== "accepted" ? (
                <TouchableOpacity
                  style={styles.secondaryButton}
                  onPress={() => setWithdrawConfirmVisible(true)}
                >
                  <Text style={styles.secondaryButtonText}>Teklifi Geri Çek</Text>
                </TouchableOpacity>
              ) : null}
            </View>
          ) : (
            <View style={styles.card}>
              <View style={styles.sectionHeaderRow}>
                <Text style={styles.sectionTitle}>Gelen Teklifler</Text>
                <Text style={styles.sectionCountText}>
                  {offerCount} uzman
                </Text>
              </View>
              {offerCount === 0 ? (
                <View style={styles.emptyOffersState}>
                  <View style={styles.emptyOffersIconWrap}>
                    <Ionicons name="briefcase-outline" size={34} color={SOFT_TEXT} />
                  </View>
                  <Text style={styles.emptyOffersTitle}>Henüz teklif yok.</Text>
                  <Text style={styles.emptyOffersText}>
                    Yeni bir teklif geldiğinde burada göreceksiniz.
                  </Text>
                </View>
              ) : (
                (complaint?.offers || []).map((o) => (
                  <TouchableOpacity
                    key={o.id}
                    style={[
                      styles.offerCardSource,
                      selectedOfferCard?.id === o.id && styles.offerCardSourceActive,
                    ]}
                    activeOpacity={0.92}
                    onPress={() => setSelectedOfferCard(selectedOfferCard?.id === o.id ? null : o)}
                  >
                    {selectedOfferCard?.id === o.id ? (
                      <View style={styles.offerCheck}>
                        <Text style={styles.offerCheckText}>✓</Text>
                      </View>
                    ) : null}

                    <View style={styles.offerTop}>
                      <View style={styles.offerAvatar}>
                        <Text style={styles.offerAvatarText}>
                          {(o.psychologist?.name || "Psikolog")
                            .split(" ")
                            .filter(Boolean)
                            .slice(0, 2)
                            .map((part) => part[0])
                            .join("")
                            .toLocaleUpperCase("tr-TR")}
                        </Text>
                      </View>
                      <View style={{ flex: 1, paddingRight: 30 }}>
                        <Text style={styles.offerTitle}>{o.psychologist?.name || "Psikolog"}</Text>
                        <Text style={styles.offerSubtitle}>{o.psychologist?.title || "Uzman Psikolog"}</Text>
                        <View style={styles.offerRatingRow}>
                          <Text style={styles.offerRatingStar}>★</Text>
                          <Text style={styles.offerRatingText}>
                            {Number(o.psychologist?.rating || o.psychologist?.avg_rating || 0).toFixed(1)}
                          </Text>
                        </View>
                      </View>
                    </View>

                    <View style={styles.offerMessageBox}>
                      <Text style={styles.offerMessageText} numberOfLines={2}>
                        {`"${o.message || "Talebinizi değerlendirdim ve size destek olmaya hazırım."}"`}
                      </Text>
                    </View>

                    <View style={styles.offerBottomStats}>
                      <View style={styles.offerBottomItem}>
                        <Text style={styles.offerPrice}>{o.price}₺</Text>
                        <Text style={styles.offerBottomLabel}>Seans Ücreti</Text>
                      </View>
                      <View style={styles.offerBottomItem}>
                        <Text style={styles.offerBottomValue}>{o.psychologist?.session_count || 0}+</Text>
                        <Text style={styles.offerBottomLabel}>Seans</Text>
                      </View>
                      <View style={[styles.offerBottomItem, styles.offerBottomItemLast]}>
                        <Text style={styles.offerBottomValue}>Online</Text>
                        <Text style={styles.offerBottomLabel}>Seans Tipi</Text>
                      </View>
                    </View>
                  </TouchableOpacity>
                ))
              )}
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>

      <Modal
        visible={!!selectedOfferCard}
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedOfferCard(null)}
      >
        <TouchableOpacity
          style={styles.sheetOverlay}
          activeOpacity={1}
          onPress={() => setSelectedOfferCard(null)}
        >
          <TouchableOpacity
            activeOpacity={1}
            style={[
              styles.offerSelectSheet,
              { paddingBottom: Math.max(insets.bottom, 16) + 8, marginBottom: Math.max(insets.bottom, 0) },
            ]}
          >
            {selectedOfferCard ? (
              <>
                <View style={styles.offerSheetTop}>
                  <View style={styles.offerAvatarSmall}>
                    <Text style={styles.offerAvatarText}>
                      {(selectedOfferCard.psychologist?.name || "Psikolog")
                        .split(" ")
                        .filter(Boolean)
                        .slice(0, 2)
                        .map((part) => part[0])
                        .join("")
                        .toLocaleUpperCase("tr-TR")}
                    </Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.offerTitle}>{selectedOfferCard.psychologist?.name || "Psikolog"}</Text>
                    <Text style={styles.offerSubtitle}>{selectedOfferCard.psychologist?.title || "Uzman Psikolog"}</Text>
                  </View>
                  <View style={{ alignItems: "flex-end" }}>
                    <Text style={styles.offerPrice}>{selectedOfferCard.price}₺</Text>
                    <Text style={styles.offerBottomLabel}>/ seans</Text>
                  </View>
                </View>

                <View style={styles.offerSheetMessageWrap}>
                  <TurkishUppercaseText style={styles.offerSheetMessageLabel}>Uzman Mesajı</TurkishUppercaseText>
                  <Text style={styles.offerSheetMessageText}>
                    {selectedOfferCard.message || "Talebinizi değerlendirdim ve size destek olmaya hazırım."}
                  </Text>
                </View>

                <View style={styles.offerInfoRow}>
                  {[
                    ["videocam-outline", "Online Seans", "#EFF6FF", "#2563EB"],
                    ["time-outline", "50 Dakika", "#FFF7ED", "#EA580C"],
                    ["shield-checkmark-outline", "Onaylı Uzman", "#ECFDF5", "#059669"],
                  ].map(([icon, label, bg, color]) => (
                    <View key={label} style={styles.offerInfoBox}>
                      <View style={[styles.offerInfoIconWrap, { backgroundColor: bg }]}>
                        <Ionicons name={icon} size={16} color={color} />
                      </View>
                      <Text style={styles.offerInfoText}>{label}</Text>
                    </View>
                  ))}
                </View>

                {!isPsychologist ? (
                  <TouchableOpacity
                    style={styles.primaryButton}
                    onPress={() => {
                      setSelectedOfferCard(null);
                      openSchedule(selectedOfferCard);
                    }}
                  >
                    <Text style={styles.primaryButtonText}>Randevu Al</Text>
                  </TouchableOpacity>
                ) : null}
                <TouchableOpacity style={styles.secondaryButton} onPress={() => setSelectedOfferCard(null)}>
                  <Text style={styles.secondaryButtonText}>Vazgeç</Text>
                </TouchableOpacity>
              </>
            ) : null}
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>

      <Modal
        visible={withdrawConfirmVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setWithdrawConfirmVisible(false)}
      >
        <TouchableOpacity
          style={styles.confirmOverlay}
          activeOpacity={1}
          onPress={() => setWithdrawConfirmVisible(false)}
        >
          <TouchableOpacity activeOpacity={1} style={styles.confirmCard}>
            <View style={styles.confirmIconWrap}>
              <Ionicons name="alert-circle" size={24} color={PRIMARY} />
            </View>
            <Text style={styles.confirmTitle}>Emin misin?</Text>
            <Text style={styles.confirmText}>
              Teklifini geri çekersen bu talep için tekrar görünmez. Devam etmek istiyor musun?
            </Text>
            <View style={styles.confirmActions}>
              <TouchableOpacity
                style={styles.confirmSecondaryBtn}
                onPress={() => setWithdrawConfirmVisible(false)}
              >
                <Text style={styles.confirmSecondaryText}>Vazgeç</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.confirmPrimaryBtn}
                onPress={async () => {
                  setWithdrawConfirmVisible(false);
                  await withdrawOffer();
                }}
              >
                <Text style={styles.confirmPrimaryText}>Evet, Kaldır</Text>
              </TouchableOpacity>
            </View>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>

      <Modal
        visible={scheduleVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setScheduleVisible(false)}
      >
        <TouchableOpacity
          style={styles.sheetOverlay}
          activeOpacity={1}
          onPress={() => setScheduleVisible(false)}
        >
          <View
            style={[
              styles.sheet,
              { paddingBottom: Math.max(insets.bottom, 16) + 8, marginBottom: Math.max(insets.bottom, 0) },
            ]}
          >
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>Randevu Saati Seç</Text>
              <TouchableOpacity onPress={() => setScheduleVisible(false)}>
                <Text style={styles.sheetClose}>✕</Text>
              </TouchableOpacity>
            </View>
            <View style={styles.pickerWrap}>
              {Platform.OS === "ios" ? (
                <DateTimePicker
                  value={tempDate}
                  mode="date"
                  display="spinner"
                  locale="tr-TR"
                  minimumDate={new Date()}
                  onChange={(event, date) => {
                    if (date) {
                      setTempDate(date);
                      setSelectedDate(date);
                      if (activeOffer?.psychologist_id) {
                        loadSlots(activeOffer.psychologist_id, date);
                      }
                    }
                  }}
                  style={styles.picker}
                  textColor="#3a1f1a"
                />
              ) : (
                <>
                  <TouchableOpacity
                    style={styles.androidDateButton}
                    onPress={() => setAndroidDatePickerVisible(true)}
                  >
                    <Text style={styles.androidDateButtonLabel}>Tarih Seç</Text>
                    <Text style={styles.androidDateButtonValue}>
                      {selectedDate.toLocaleDateString("tr-TR", {
                        day: "2-digit",
                        month: "long",
                        year: "numeric",
                      })}
                    </Text>
                  </TouchableOpacity>
                  {androidDatePickerVisible ? (
                    <DateTimePicker
                      value={tempDate}
                      mode="date"
                      display="default"
                      locale="tr-TR"
                      minimumDate={new Date()}
                      onChange={(event, date) => {
                        setAndroidDatePickerVisible(false);
                        if (event?.type === "dismissed" || !date) return;
                        setTempDate(date);
                        setSelectedDate(date);
                        if (activeOffer?.psychologist_id) {
                          loadSlots(activeOffer.psychologist_id, date);
                        }
                      }}
                    />
                  ) : null}
                </>
              )}
            </View>

            <View style={styles.hoursWrap}>
              {availableHours.length === 0 ? (
                <Text style={styles.muted}>Uygun saat yok.</Text>
              ) : (
                availableHours.map((hour) => (
                  <TouchableOpacity
                    key={hour}
                    style={[styles.hourPill, selectedHour === hour && styles.hourPillActive]}
                    onPress={() => setSelectedHour(hour)}
                  >
                    <Text style={[styles.hourText, selectedHour === hour && styles.hourTextActive]}>
                      {String(hour).padStart(2, "0")}:00
                    </Text>
                  </TouchableOpacity>
                ))
              )}
            </View>

            <TouchableOpacity style={styles.primaryButton} onPress={acceptOfferWithSchedule}>
              <Text style={styles.primaryButtonText}>Onayla</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>
      <AppAlert
        visible={alert.visible}
        title={alert.title}
        message={alert.message}
        onClose={() => setAlert({ visible: false, title: "", message: "" })}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F6F7F9",
  },
  header: {
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 16,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: "#EEF2F6",
  },
  headerTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 12,
  },
  headerLeft: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#E4E6EC",
    backgroundColor: "#FFFFFF",
  },
  headerCopy: {
    flex: 1,
  },
  headerTitle: {
    color: "#121826",
    fontSize: 19,
    fontWeight: "800",
  },
  headerSpacer: {
    width: 36,
    height: 36,
  },
  content: {
    padding: 16,
    gap: 12,
  },
  body: {
    flex: 1,
  },
  heroCard: {
    backgroundColor: "#fff",
    borderRadius: 22,
    padding: 18,
    borderWidth: 1,
    borderColor: "#EEF2F6",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.05,
    shadowRadius: 14,
    elevation: 3,
  },
  card: {
    backgroundColor: "#fff",
    borderRadius: 22,
    padding: 16,
    borderWidth: 1,
    borderColor: "#EEF2F6",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.05,
    shadowRadius: 14,
    elevation: 3,
  },
  heroHeaderRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 12,
  },
  heroTitleWrap: {
    flex: 1,
  },
  heroEyebrow: {
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 0.8,
    textTransform: "uppercase",
    color: PRIMARY,
    marginBottom: 6,
  },
  statusBadge: {
    borderRadius: 999,
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  statusBadgeOpen: {
    backgroundColor: "#FFF4ED",
  },
  statusBadgeAccepted: {
    backgroundColor: "#ECFDF3",
  },
  statusBadgeText: {
    fontSize: 12,
    fontWeight: "800",
  },
  statusBadgeTextOpen: {
    color: PRIMARY,
  },
  statusBadgeTextAccepted: {
    color: "#16A34A",
  },
  metaGrid: {
    flexDirection: "row",
    gap: 10,
    marginTop: 16,
  },
  metaCard: {
    flex: 1,
    borderRadius: 16,
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E7EDF4",
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  metaCardSoft: {
    backgroundColor: "#F3F4F8",
    borderColor: "#F1F3F7",
    alignItems: "center",
    minHeight: 102,
    justifyContent: "center",
  },
  metaLabel: {
    color: SOFT_TEXT,
    fontSize: 12,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 1,
    marginBottom: 10,
  },
  metaValue: {
    color: "#1E293B",
    fontSize: 15,
    fontWeight: "800",
  },
  metaValueStrong: {
    color: "#111827",
    fontSize: 19,
    fontWeight: "900",
  },
  title: {
    fontSize: 19,
    fontWeight: "800",
    color: "#20262E",
    marginBottom: 14,
  },
  desc: {
    marginTop: 10,
    color: "#64748B",
    fontSize: 14,
    lineHeight: 21,
  },
  muted: {
    marginTop: 6,
    fontSize: 12,
    color: "#94A3B8",
  },
  heroInfoText: {
    fontSize: 15,
    lineHeight: 24,
    color: "#5A616B",
    marginBottom: 6,
  },
  heroInfoTextAlt: {
    fontSize: 15,
    lineHeight: 31,
    color: "#5A616B",
    fontStyle: "italic",
    marginTop: 2,
  },
  heroInfoLabel: {
    color: "#20262E",
    fontWeight: "800",
    fontStyle: "normal",
  },
  requestMetaList: {
    marginTop: 18,
    gap: 10,
  },
  requestMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  requestMetaText: {
    flex: 1,
    color: "#5A616B",
    fontSize: 15,
    lineHeight: 22,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: "#20262E",
  },
  sectionHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    marginBottom: 6,
  },
  sectionCountText: {
    fontSize: 13,
    color: SOFT_TEXT,
    fontWeight: "800",
  },
  emptyOffersState: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 34,
    paddingHorizontal: 16,
   ...EMPTY_LAYOUT },
  emptyOffersIconWrap: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: "#EFEFF4",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 18,
   ...EMPTY_LAYOUT },
  emptyOffersTitle: {
    fontSize: 17,
    fontWeight: "500",
    color: "#4B5563",
    marginBottom: 8,
   ...EMPTY_TITLE },
  emptyOffersText: {
    textAlign: "center",
    color: SOFT_TEXT,
    fontSize: 14,
    lineHeight: 21,
   ...EMPTY_DESCRIPTION },
  input: {
    backgroundColor: "#F8FAFC",
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    marginBottom: 10,
    fontSize: 14,
  },
  primaryButton: {
    marginTop: 6,
    backgroundColor: PRIMARY,
    borderRadius: 14,
    paddingVertical: 13,
    alignItems: "center",
  },
  primaryButtonText: {
    color: "#fff",
    fontWeight: "700",
  },
  sheetOverlay: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "rgba(0,0,0,0.35)",
  },
  sheet: {
    backgroundColor: "#fff",
    padding: 16,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: "80%",
  },
  sheetHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 10,
  },
  sheetTitle: {
    fontSize: 16,
    fontWeight: "700",
  },
  sheetClose: {
    fontSize: 18,
    color: "#666",
  },
  picker: {
    width: "100%",
    height: 180,
  },
  pickerWrap: {
    backgroundColor: "#fff",
    borderRadius: 12,
    paddingTop: 6,
    paddingBottom: 6,
    marginBottom: 8,
  },
  androidDateButton: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 4,
  },
  androidDateButtonLabel: {
    fontSize: 12,
    color: "#64748B",
    fontWeight: "600",
  },
  androidDateButtonValue: {
    fontSize: 15,
    color: "#1E293B",
    fontWeight: "800",
  },
  hoursWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 12,
  },
  hourPill: {
    borderWidth: 1,
    borderColor: "#E3D6D0",
    borderRadius: 16,
    paddingVertical: 6,
    paddingHorizontal: 12,
  },
  hourPillActive: {
    backgroundColor: PRIMARY,
    borderColor: PRIMARY,
  },
  hourText: {
    color: "#7b5b52",
    fontSize: 12,
    fontWeight: "700",
  },
  hourTextActive: {
    color: "#fff",
  },
  secondaryButton: {
    marginTop: 8,
    backgroundColor: "#fff",
    borderRadius: 14,
    paddingVertical: 13,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  secondaryButtonText: {
    color: "#475569",
    fontWeight: "700",
  },
  confirmOverlay: {
    flex: 1,
    backgroundColor: "rgba(15,23,42,0.28)",
    alignItems: "stretch",
    justifyContent: "flex-end",
    paddingHorizontal: 0,

    padding: 0, paddingBottom: 0,
  },
  confirmCard: {
    width: "100%",
    maxWidth: 560,
    backgroundColor: "#FFFFFF",
    borderRadius: 0,
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 36,
    alignItems: "center",

    maxHeight: "88%", alignSelf: "center", borderTopLeftRadius: 24, borderTopRightRadius: 24, marginBottom: 0, shadowOpacity: 0, elevation: 0,
  },
  confirmIconWrap: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: "#FFF4ED",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  confirmTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: "#1E293B",
    marginBottom: 8,
  },
  confirmText: {
    fontSize: 14,
    lineHeight: 21,
    color: "#64748B",
    textAlign: "center",
    marginBottom: 16,
  },
  confirmActions: {
    flexDirection: "row",
    gap: 10,
    width: "100%",
  },
  confirmSecondaryBtn: {
    flex: 1,
    minHeight: 48,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  confirmSecondaryText: {
    color: "#475569",
    fontWeight: "700",
  },
  confirmPrimaryBtn: {
    flex: 1,
    minHeight: 48,
    borderRadius: 14,
    backgroundColor: PRIMARY,
    alignItems: "center",
    justifyContent: "center",
  },
  confirmPrimaryText: {
    color: "#FFFFFF",
    fontWeight: "800",
  },
  offerCardSource: {
    marginTop: 10,
    backgroundColor: "#fff",
    borderRadius: 20,
    overflow: "hidden",
    borderWidth: 2,
    borderColor: "transparent",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.06,
    shadowRadius: 10,
    elevation: 3,
  },
  offerCardSourceActive: {
    borderColor: PRIMARY,
    shadowColor: PRIMARY,
    shadowOpacity: 0.15,
    elevation: 6,
  },
  offerCheck: {
    position: "absolute",
    top: 12,
    right: 12,
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: PRIMARY,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 1,
  },
  offerCheckText: {
    color: "#fff",
    fontSize: 14,
    fontWeight: "800",
  },
  offerTop: {
    flexDirection: "row",
    alignItems: "center",
    padding: 16,
    paddingBottom: 12,
  },
  offerAvatar: {
    width: 60,
    height: 60,
    borderRadius: 18,
    backgroundColor: `${PRIMARY}18`,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 14,
    borderWidth: 2,
    borderColor: `${PRIMARY}30`,
  },
  offerAvatarSmall: {
    width: 56,
    height: 56,
    borderRadius: 16,
    backgroundColor: `${PRIMARY}20`,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: `${PRIMARY}30`,
  },
  offerAvatarText: {
    fontSize: 18,
    fontWeight: "800",
    color: PRIMARY,
  },
  offerSubtitle: {
    fontSize: 12,
    color: "#64748B",
    marginBottom: 6,
  },
  offerRatingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  offerRatingStar: {
    fontSize: 13,
    color: "#F59E0B",
  },
  offerRatingText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#F59E0B",
  },
  offerMessageBox: {
    marginHorizontal: 16,
    marginBottom: 14,
    backgroundColor: "#F7F5F3",
    borderRadius: 14,
    padding: 12,
    borderLeftWidth: 3,
    borderLeftColor: PRIMARY,
  },
  offerMessageText: {
    fontSize: 12,
    color: "#475569",
    lineHeight: 18,
    fontStyle: "italic",
  },
  offerBottomStats: {
    flexDirection: "row",
    borderTopWidth: 1,
    borderTopColor: "#F1F5F9",
  },
  offerBottomItem: {
    flex: 1,
    alignItems: "center",
    paddingVertical: 11,
    borderRightWidth: 1,
    borderRightColor: "#F1F5F9",
  },
  offerBottomItemLast: {
    borderRightWidth: 0,
  },
  offerBottomValue: {
    fontSize: 15,
    fontWeight: "800",
    color: "#1E293B",
  },
  offerBottomLabel: {
    fontSize: 10,
    color: "#94A3B8",
    marginTop: 1,
  },
  offerSelectSheet: {
    backgroundColor: "#fff",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    marginHorizontal: 20,
    padding: 20,
  },
  offerSheetTop: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    marginBottom: 16,
  },
  offerInfoRow: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 20,
  },
  offerInfoBox: {
    flex: 1,
    alignItems: "center",
    gap: 7,
    backgroundColor: "#F8FAFC",
    borderRadius: 16,
    paddingVertical: 12,
    paddingHorizontal: 8,
    borderWidth: 1,
    borderColor: "#E7ECF3",
  },
  offerInfoIconWrap: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  offerInfoText: {
    fontSize: 11,
    color: "#475569",
    fontWeight: "700",
    textAlign: "center",
  },
  offerTitle: {
    fontSize: 15,
    fontWeight: "800",
    color: "#1E293B",
  },
  offerPrice: {
    marginTop: 4,
    fontSize: 15,
    fontWeight: "800",
    color: PRIMARY,
  },
  offerSheetMessageWrap: {
    backgroundColor: "#F8FAFC",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E7EDF4",
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 14,
  },
  offerSheetMessageLabel: {
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 0.6,
    textTransform: "uppercase",
    color: "#94A3B8",
    marginBottom: 6,
  },
  offerSheetMessageText: {
    fontSize: 13,
    lineHeight: 19,
    color: "#475569",
  },
  linkButton: {
    marginTop: 8,
  },
  linkText: {
    color: PRIMARY,
    fontWeight: "700",
    fontSize: 12,
  },
});
