import { MaterialIcons } from "@expo/vector-icons";
import { useFocusEffect } from "../src/lib/safeNavigation";
import { router } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import AppAlert from "../components/AppAlert";
import AppHeader from "../components/AppHeader";
import ClientNotesTasksModal from "../components/ClientNotesTasksModal";
import { queryClient } from "../src/lib/queryClient";
import { API_CONFIG } from "../src/config/api";
import {
  appointmentsClientsQueryOptions,
  appointmentsMyQueryOptions,
} from "../src/services/queryOptions";

const PRIMARY = "#A34A38";
const BG = "#F8F6F6";
const FILTERS = ["Tümü", "Aktif", "Beklemede", "Tamamlanan"];

const getAvatarUrl = (raw) => {
  if (!raw) return null;
  if (raw.startsWith("http://") || raw.startsWith("https://")) return raw;
  if (raw.startsWith("storage/")) return `${API_CONFIG.FRONT_URL}${raw}`;
  return `${API_CONFIG.FRONT_URL}storage/${raw.replace(/^\/?/, "")}`;
};

const getInitials = (name) =>
  String(name || "Danışan")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();

const getAge = (birthDate) => {
  if (!birthDate) return null;
  const birth = new Date(birthDate);
  if (Number.isNaN(birth.getTime())) return null;
  const today = new Date();
  let age = today.getFullYear() - birth.getFullYear();
  const monthDiff = today.getMonth() - birth.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birth.getDate())) age -= 1;
  return age > 0 ? age : null;
};

const formatDate = (dateString) => {
  if (!dateString) return "-";
  const date = new Date(`${dateString}T00:00:00`);
  if (Number.isNaN(date.getTime())) return "-";
  return date.toLocaleDateString("tr-TR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

const statusMeta = (status) => {
  if (status === "Aktif") return { bg: "#10b98118", text: "#10b981", dot: "#10b981" };
  if (status === "Beklemede") return { bg: "#f59e0b18", text: "#f59e0b", dot: "#f59e0b" };
  return { bg: "#94a3b818", text: "#94a3b8", dot: "#94a3b8" };
};

export default function ClientsScreen() {
  const insets = useSafeAreaInsets();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("Tümü");
  const [clients, setClients] = useState([]);
  const [appointments, setAppointments] = useState([]);
  const [loading, setLoading] = useState(false);
  const [profileModalClient, setProfileModalClient] = useState(null);
  const [selectedClient, setSelectedClient] = useState(null);
  const [notesTasksVisible, setNotesTasksVisible] = useState(false);
  const [alert, setAlert] = useState({ visible: false, title: "", message: "" });

  const showAlert = (title, message) => setAlert({ visible: true, title, message });

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const [clientsData, appointmentsData] = await Promise.all([
        queryClient.fetchQuery(appointmentsClientsQueryOptions()),
        queryClient.fetchQuery(appointmentsMyQueryOptions()),
      ]);
      setClients(Array.isArray(clientsData) ? clientsData : []);
      setAppointments(Array.isArray(appointmentsData) ? appointmentsData : []);
    } catch (err) {
      setClients([]);
      setAppointments([]);
      showAlert("Hata", err?.response?.data?.message || "Danışanlar yüklenemedi.");
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      fetchData();
    }, [fetchData])
  );

  const normalizedClients = useMemo(() => {
    const now = new Date();
    return clients.map((client, index) => {
      const relatedAppointments = appointments
        .filter((item) => String(item?.client?.id || item?.client_user_id) === String(client.id))
        .sort((a, b) => {
          const aTime = new Date(`${a.date}T${a.start_time}`).getTime();
          const bTime = new Date(`${b.date}T${b.start_time}`).getTime();
          return aTime - bTime;
        });

      const totalSessions = relatedAppointments.length;
      const firstSession = relatedAppointments[0];
      const lastSession = relatedAppointments[relatedAppointments.length - 1];
      const hasUpcoming = relatedAppointments.some(
        (item) => new Date(`${item.date}T${item.start_time}`).getTime() >= now.getTime()
      );
      const status =
        totalSessions <= 1 ? "Beklemede" : hasUpcoming ? "Aktif" : "Tamamlanan";
      const palette = ["#A34A38", "#0EA5E9", "#8B5CF6", "#10B981", "#F59E0B", "#EC4899"];
      const color = palette[index % palette.length];

      return {
        ...client,
        photo: getAvatarUrl(client.profile_image || client.avatar_url),
        color,
        ad: client.name || "Danışan",
        yas: getAge(client.birth_date),
        durum: status,
        toplam: totalSessions,
        seansCount: totalSessions,
        seansBaslangic: formatDate(firstSession?.date),
        sonGorusme: formatDate(lastSession?.date),
        sonGorusmeNotu:
          lastSession?.note ||
          (hasUpcoming ? "Yaklaşan seans planlandı." : "Son seans tamamlandı."),
      };
    });
  }, [appointments, clients]);

  const activeCount = useMemo(
    () => normalizedClients.filter((item) => item.durum === "Aktif").length,
    [normalizedClients]
  );
  const waitingCount = useMemo(
    () => normalizedClients.filter((item) => item.durum === "Beklemede").length,
    [normalizedClients]
  );
  const completedCount = useMemo(
    () => normalizedClients.filter((item) => item.durum === "Tamamlanan").length,
    [normalizedClients]
  );

  const filteredClients = useMemo(() => {
    const query = search.trim().toLowerCase();
    return normalizedClients.filter((item) => {
      const matchesSearch = !query || item.ad.toLowerCase().includes(query);
      const matchesFilter = filter === "Tümü" || item.durum === filter;
      return matchesSearch && matchesFilter;
    });
  }, [filter, normalizedClients, search]);

  const openNotesTasks = (client) => {
    setSelectedClient(client);
    setNotesTasksVisible(true);
  };

  return (
    <View style={styles.container}>
      <View style={[styles.headerWrap, { paddingTop: 0 }]}>
        <View style={[styles.headerTop, { paddingTop: Math.max(insets.top, 8) }]}>
          <AppHeader title="Danışanlarım" showBack onBackPress={() => router.back()} backgroundColor="#FFFFFF" />
        </View>

        <View style={styles.searchOuter}>
          <View style={styles.searchInner}>
            <MaterialIcons name="search" size={20} color={`${PRIMARY}88`} />
            <TextInput
              style={styles.searchInput}
              placeholder="Danışan ismi ile ara..."
              placeholderTextColor="#94a3b8"
              value={search}
              onChangeText={setSearch}
            />
            {search !== "" ? (
              <TouchableOpacity onPress={() => setSearch("")}>
                <MaterialIcons name="close" size={18} color="#94a3b8" />
              </TouchableOpacity>
            ) : null}
          </View>
        </View>
      </View>

      {loading ? (
        <View style={styles.loaderWrap}>
          <ActivityIndicator color={PRIMARY} size="large" />
        </View>
      ) : (
        <ScrollView
          showsVerticalScrollIndicator={false}
          bounces={false}
          contentContainerStyle={styles.content}
        >
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filtersRow}
          >
            {FILTERS.map((item) => (
              <TouchableOpacity
                key={item}
                onPress={() => setFilter(item)}
                style={[
                  styles.filterChip,
                  filter === item && styles.filterChipActive,
                ]}
              >
                <Text
                  style={[
                    styles.filterChipText,
                    filter === item && styles.filterChipTextActive,
                  ]}
                >
                  {item}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          <View style={styles.statsRow}>
            {[
              { label: "Aktif", count: activeCount, color: "#10b981", icon: "person" },
              { label: "Beklemede", count: waitingCount, color: "#f59e0b", icon: "hourglass-top" },
              { label: "Tamamlanan", count: completedCount, color: "#94a3b8", icon: "check-circle" },
            ].map((item) => (
              <View
                key={item.label}
                style={[styles.statsCard, { borderColor: `${item.color}20` }]}
              >
                <View style={[styles.statsIconWrap, { backgroundColor: `${item.color}18` }]}>
                  <MaterialIcons name={item.icon} size={17} color={item.color} />
                </View>
                <Text style={styles.statsCount}>{item.count}</Text>
                <Text style={styles.statsLabel}>{item.label}</Text>
              </View>
            ))}
          </View>

          <View style={styles.listWrap}>
            {filteredClients.length === 0 ? (
              <View style={styles.emptyWrap}>
                <MaterialIcons name="person-search" size={48} color="#cbd5e1" />
                <Text style={styles.emptyTitle}>Danışan bulunamadı</Text>
              </View>
            ) : (
              filteredClients.map((client) => {
                const status = statusMeta(client.durum);
                return (
                  <TouchableOpacity
                    key={client.id}
                    onPress={() => openNotesTasks(client)}
                    onLongPress={() => setProfileModalClient(client)}
                    activeOpacity={0.7}
                    style={styles.clientCard}
                  >
                    <View style={styles.clientCardLeft}>
                      <View style={styles.clientAvatarWrap}>
                        {client.photo ? (
                          <Image source={{ uri: client.photo }} style={styles.clientAvatar} />
                        ) : (
                          <View
                            style={[
                              styles.clientAvatar,
                              { backgroundColor: `${client.color}18`, alignItems: "center", justifyContent: "center" },
                            ]}
                          >
                            <Text style={[styles.clientAvatarText, { color: client.color }]}>
                              {getInitials(client.ad)}
                            </Text>
                          </View>
                        )}
                        <View
                          style={[
                            styles.clientStatusDot,
                            { backgroundColor: status.dot },
                          ]}
                        />
                      </View>

                      <View style={{ flex: 1 }}>
                        <View style={styles.clientTitleRow}>
                          <Text style={styles.clientName}>{client.ad}</Text>
                          <View style={[styles.clientStatusPill, { backgroundColor: status.bg }]}>
                            <Text style={[styles.clientStatusText, { color: status.text }]}>
                              {client.durum}
                            </Text>
                          </View>
                        </View>

                        <View style={styles.inlineRow}>
                          <MaterialIcons name="calendar-today" size={13} color="#94a3b8" />
                          <Text style={styles.inlineText}>Son Seans: {client.sonGorusme}</Text>
                        </View>

                        <View style={styles.metaRow}>
                          <View style={styles.inlineRow}>
                            <MaterialIcons name="event-note" size={13} color="#cbd5e1" />
                            <Text style={styles.metaText}>{client.toplam} seans</Text>
                          </View>
                          <View style={styles.inlineRow}>
                            <MaterialIcons name="schedule" size={13} color="#cbd5e1" />
                            <Text style={styles.metaText}>{client.seansBaslangic}&apos;dan beri</Text>
                          </View>
                        </View>
                      </View>
                    </View>

                    <MaterialIcons name="chevron-right" size={22} color={PRIMARY} />
                  </TouchableOpacity>
                );
              })
            )}
          </View>
        </ScrollView>
      )}

      <Modal
        visible={!!profileModalClient}
        transparent
        animationType="fade"
        onRequestClose={() => setProfileModalClient(null)}
      >
        <TouchableOpacity
          style={styles.modalBackdrop}
          activeOpacity={1}
          onPress={() => setProfileModalClient(null)}
        >
          <TouchableOpacity activeOpacity={1} style={styles.modalCard}>
            {profileModalClient ? (() => {
              const status = statusMeta(profileModalClient.durum);
              return (
                <ScrollView showsVerticalScrollIndicator={false} bounces={false}>
                  <View
                    style={[
                      styles.modalTop,
                      { backgroundColor: `${profileModalClient.color || PRIMARY}08` },
                    ]}
                  >
                    <View
                      style={[
                        styles.modalAvatarRing,
                        { borderColor: `${profileModalClient.color || PRIMARY}33` },
                      ]}
                    >
                      {profileModalClient.photo ? (
                        <Image source={{ uri: profileModalClient.photo }} style={styles.modalAvatar} />
                      ) : (
                        <View style={[styles.modalAvatar, { backgroundColor: `${profileModalClient.color || PRIMARY}18`, alignItems: "center", justifyContent: "center" }]}>
                          <Text style={[styles.clientAvatarText, { color: profileModalClient.color || PRIMARY }]}>
                            {getInitials(profileModalClient.ad)}
                          </Text>
                        </View>
                      )}
                    </View>
                    <Text style={styles.modalName}>{profileModalClient.ad}</Text>
                    <View style={[styles.modalStatusPill, { backgroundColor: status.bg }]}>
                      <Text style={[styles.modalStatusText, { color: status.text }]}>
                        {profileModalClient.durum}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.modalStatsRow}>
                    {[
                      { label: "Yaş", value: String(profileModalClient.yas || "-") },
                      { label: "Başlangıç", value: profileModalClient.seansBaslangic },
                      { label: "Toplam", value: `${profileModalClient.toplam} seans` },
                    ].map((item) => (
                      <View key={item.label} style={styles.modalStatsCard}>
                        <Text style={styles.modalStatsValue}>{item.value}</Text>
                        <Text style={styles.modalStatsLabel}>{item.label}</Text>
                      </View>
                    ))}
                  </View>

                  <View style={styles.lastSessionBox}>
                    <MaterialIcons name="event" size={20} color={PRIMARY} />
                    <View>
                      <Text style={styles.lastSessionLabel}>Son Görüşme</Text>
                      <Text style={styles.lastSessionValue}>{profileModalClient.sonGorusme}</Text>
                    </View>
                  </View>

                  <View style={styles.modalActions}>
                    <TouchableOpacity
                      onPress={() => {
                        const client = profileModalClient;
                        setProfileModalClient(null);
                        openNotesTasks(client);
                      }}
                      style={styles.primaryAction}
                    >
                      <Text style={styles.primaryActionText}>Seans Notlarına Git</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => setProfileModalClient(null)}
                      style={styles.secondaryAction}
                    >
                      <Text style={styles.secondaryActionText}>Kapat</Text>
                    </TouchableOpacity>
                  </View>
                </ScrollView>
              );
            })() : null}
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>

      <ClientNotesTasksModal
        visible={notesTasksVisible}
        client={selectedClient}
        onClose={() => {
          setNotesTasksVisible(false);
          setSelectedClient(null);
        }}
      />

      <AppAlert
        visible={alert.visible}
        title={alert.title}
        message={alert.message}
        onClose={() => setAlert({ visible: false, title: "", message: "" })}
      />
    </View>
  );
}

export const unstable_settings = {
  headerShown: false,
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: BG,
  },
  headerWrap: {
    backgroundColor: "#fff",
    borderBottomWidth: 1,
    borderBottomColor: `${PRIMARY}14`,
  },
  headerTop: {
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  headerLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: `${PRIMARY}12`,
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: "800",
    color: "#0f172a",
    letterSpacing: -0.3,
  },
  searchOuter: {
    paddingHorizontal: 16,
    paddingBottom: 14,
  },
  searchInner: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: BG,
    borderRadius: 14,
    paddingHorizontal: 14,
    gap: 10,
    borderWidth: 1,
    borderColor: `${PRIMARY}10`,
  },
  searchInput: {
    flex: 1,
    paddingVertical: 11,
    fontSize: 14,
    color: "#334155",
  },
  loaderWrap: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  content: {
    paddingBottom: 20,
  },
  filtersRow: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 8,
  },
  filterChip: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: `${PRIMARY}14`,
  },
  filterChipActive: {
    backgroundColor: PRIMARY,
    borderWidth: 0,
  },
  filterChipText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#64748b",
  },
  filterChipTextActive: {
    color: "#fff",
  },
  statsRow: {
    flexDirection: "row",
    paddingHorizontal: 16,
    gap: 10,
    marginBottom: 16,
  },
  statsCard: {
    flex: 1,
    backgroundColor: "#fff",
    borderRadius: 16,
    padding: 14,
    alignItems: "center",
    borderWidth: 1,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.03,
    shadowRadius: 3,
    elevation: 1,
  },
  statsIconWrap: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 6,
  },
  statsCount: {
    fontSize: 18,
    fontWeight: "800",
    color: "#0f172a",
  },
  statsLabel: {
    fontSize: 10,
    fontWeight: "700",
    color: "#94a3b8",
    marginTop: 2,
  },
  listWrap: {
    paddingHorizontal: 16,
    gap: 10,
  },
  emptyWrap: {
    alignItems: "center",
    paddingVertical: 60,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: "#94a3b8",
    marginTop: 12,
  },
  clientCard: {
    backgroundColor: "#fff",
    padding: 16,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: `${PRIMARY}08`,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 1,
    marginBottom: 10,
  },
  clientCardLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    flex: 1,
  },
  clientAvatarWrap: {
    position: "relative",
  },
  clientAvatar: {
    width: 54,
    height: 54,
    borderRadius: 27,
    borderWidth: 2,
    borderColor: `${PRIMARY}22`,
  },
  clientAvatarText: {
    fontSize: 18,
    fontWeight: "800",
  },
  clientStatusDot: {
    position: "absolute",
    bottom: 0,
    right: 0,
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 2.5,
    borderColor: "#fff",
  },
  clientTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 4,
    flexWrap: "wrap",
  },
  clientName: {
    fontSize: 15,
    fontWeight: "800",
    color: "#0f172a",
  },
  clientStatusPill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
  },
  clientStatusText: {
    fontSize: 10,
    fontWeight: "700",
  },
  inlineRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  inlineText: {
    fontSize: 12,
    color: "#94a3b8",
    fontWeight: "500",
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginTop: 6,
    flexWrap: "wrap",
  },
  metaText: {
    fontSize: 11,
    color: "#94a3b8",
    fontWeight: "600",
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    alignItems: "center",
  },
  modalCard: {
    width: "88%",
    backgroundColor: "#fff",
    borderRadius: 24,
    overflow: "hidden",
    maxHeight: "75%",
  },
  modalTop: {
    alignItems: "center",
    paddingTop: 28,
    paddingBottom: 20,
  },
  modalAvatarRing: {
    width: 80,
    height: 80,
    borderRadius: 40,
    borderWidth: 3,
    overflow: "hidden",
    marginBottom: 12,
  },
  modalAvatar: {
    flex: 1,
    borderRadius: 37,
  },
  modalName: {
    fontSize: 20,
    fontWeight: "800",
    color: "#0f172a",
  },
  modalStatusPill: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
    marginTop: 8,
  },
  modalStatusText: {
    fontSize: 12,
    fontWeight: "700",
  },
  modalStatsRow: {
    flexDirection: "row",
    paddingHorizontal: 20,
    paddingVertical: 16,
    gap: 8,
  },
  modalStatsCard: {
    flex: 1,
    alignItems: "center",
    backgroundColor: BG,
    borderRadius: 14,
    paddingVertical: 12,
  },
  modalStatsValue: {
    fontSize: 16,
    fontWeight: "800",
    color: "#0f172a",
  },
  modalStatsLabel: {
    fontSize: 10,
    fontWeight: "600",
    color: "#94a3b8",
    marginTop: 4,
  },
  lastSessionBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: `${PRIMARY}08`,
    borderRadius: 14,
    padding: 14,
    marginHorizontal: 20,
    marginBottom: 16,
  },
  lastSessionLabel: {
    fontSize: 11,
    color: "#94a3b8",
    fontWeight: "600",
  },
  lastSessionValue: {
    fontSize: 14,
    fontWeight: "700",
    color: "#0f172a",
  },
  modalActions: {
    paddingHorizontal: 20,
    paddingBottom: 24,
    gap: 10,
  },
  primaryAction: {
    backgroundColor: PRIMARY,
    paddingVertical: 14,
    borderRadius: 16,
    alignItems: "center",
    shadowColor: PRIMARY,
    shadowOpacity: 0.25,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  primaryActionText: {
    fontSize: 15,
    fontWeight: "700",
    color: "#fff",
  },
  secondaryAction: {
    paddingVertical: 12,
    borderRadius: 14,
    backgroundColor: "#f1f5f9",
    alignItems: "center",
  },
  secondaryActionText: {
    fontSize: 14,
    fontWeight: "600",
    color: "#64748b",
  },
});
