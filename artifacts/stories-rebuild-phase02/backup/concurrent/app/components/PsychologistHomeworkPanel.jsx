import { formFieldStyle } from "../src/theme/formInput";
import { EMPTY_LAYOUT, EMPTY_TITLE, EMPTY_DESCRIPTION } from "../src/theme/emptyState";
import { MaterialIcons } from "@expo/vector-icons";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import AppAlert from "./AppAlert";
import { API_CONFIG } from "../src/config/api";
import apiClient from "../src/lib/apiClient";

const PRIMARY = "#A34A38";

const getAvatarUrl = (raw) => {
  if (!raw) return null;
  if (raw.startsWith("http://") || raw.startsWith("https://")) return raw;
  if (raw.startsWith("storage/")) return `${API_CONFIG.FRONT_URL}${raw}`;
  return `${API_CONFIG.FRONT_URL}storage/${raw.replace(/^\/?/, "")}`;
};

const normalizeTask = (task) => ({
  ...task,
  completions: Array.isArray(task?.completions) ? task.completions : [],
});

export default function PsychologistHomeworkPanel() {
  const [clients, setClients] = useState([]);
  const [selectedClientId, setSelectedClientId] = useState(null);
  const [tasks, setTasks] = useState([]);
  const [clientsLoading, setClientsLoading] = useState(false);
  const [tasksLoading, setTasksLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [taskTitle, setTaskTitle] = useState("");
  const [taskDesc, setTaskDesc] = useState("");
  const [taskFreq, setTaskFreq] = useState("daily");
  const [alert, setAlert] = useState({ visible: false, title: "", message: "" });

  const selectedClient = useMemo(
    () => clients.find((client) => String(client.id) === String(selectedClientId)) || null,
    [clients, selectedClientId]
  );

  const showAlert = (title, message) => setAlert({ visible: true, title, message });

  const fetchClients = useCallback(async () => {
    setClientsLoading(true);
    try {
      const { data } = await apiClient.get("/appointments/clients");
      const nextClients = Array.isArray(data) ? data : [];
      setClients(nextClients);
      setSelectedClientId((prev) => {
        if (prev && nextClients.some((item) => String(item.id) === String(prev))) return prev;
        return nextClients[0]?.id ? String(nextClients[0].id) : null;
      });
    } catch (err) {
      setClients([]);
      setSelectedClientId(null);
      showAlert("Hata", err?.response?.data?.message || "Danışanlar yüklenemedi.");
    } finally {
      setClientsLoading(false);
    }
  }, []);

  const fetchTasks = useCallback(async (clientId) => {
    if (!clientId) {
      setTasks([]);
      return;
    }
    setTasksLoading(true);
    try {
      const { data } = await apiClient.get(`/clients/${clientId}/tasks`);
      setTasks((Array.isArray(data) ? data : []).map(normalizeTask));
    } catch (err) {
      setTasks([]);
      showAlert("Hata", err?.response?.data?.message || "Ödevler yüklenemedi.");
    } finally {
      setTasksLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchClients();
  }, [fetchClients]);

  useEffect(() => {
    fetchTasks(selectedClientId);
  }, [fetchTasks, selectedClientId]);

  const addTask = async () => {
    if (!selectedClientId) {
      showAlert("Danışan Seç", "Ödev eklemek için önce bir danışan seçmelisin.");
      return;
    }
    if (!taskTitle.trim()) {
      showAlert("Eksik Bilgi", "Ödev başlığı boş bırakılamaz.");
      return;
    }

    setSubmitting(true);
    try {
      const { data } = await apiClient.post(`/clients/${selectedClientId}/tasks`, {
        title: taskTitle.trim(),
        description: taskDesc.trim() || null,
        frequency: taskFreq,
      });
      setTasks((prev) => [normalizeTask(data), ...prev]);
      setTaskTitle("");
      setTaskDesc("");
      showAlert("Ödev Atandı", "Danışana yeni ödev başarıyla eklendi.");
    } catch (err) {
      showAlert("Hata", err?.response?.data?.message || "Ödev eklenemedi.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ScrollView style={styles.page} contentContainerStyle={styles.pageContent}>
      <View style={styles.sectionIntro}>
        <Text style={styles.sectionTitle}>Danışan Ödevleri</Text>
        <Text style={styles.sectionIntroText}>
          Danışan seç, yönergeyi yaz ve ödevi sade bir akışla ata.
        </Text>
      </View>

      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Danışanlar</Text>
        <TouchableOpacity style={styles.refreshBtn} onPress={fetchClients} disabled={clientsLoading}>
          <MaterialIcons name="refresh" size={16} color={PRIMARY} />
          <Text style={styles.refreshBtnText}>Yenile</Text>
        </TouchableOpacity>
      </View>

      {clientsLoading ? (
        <ActivityIndicator color={PRIMARY} style={styles.loader} />
      ) : clients.length === 0 ? (
        <View style={styles.emptyCard}>
          <MaterialIcons name="groups" size={24} color="#94A3B8" />
          <Text style={styles.emptyTitle}>Henüz danışan yok</Text>
          <Text style={styles.emptyText}>
            Randevu oluşturduğun danışanlar burada listelenecek.
          </Text>
        </View>
      ) : (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.clientsRow}
        >
          {clients.map((client) => {
            const active = String(client.id) === String(selectedClientId);
            const avatarUrl = getAvatarUrl(client.profile_image || client.avatar_url);
            return (
              <TouchableOpacity
                key={client.id}
                style={[styles.clientChip, active && styles.clientChipActive]}
                onPress={() => setSelectedClientId(String(client.id))}
              >
                {avatarUrl ? (
                  <Image source={{ uri: avatarUrl }} style={styles.clientAvatar} />
                ) : (
                  <View style={[styles.clientAvatar, styles.clientAvatarFallback]}>
                    <MaterialIcons name="person" size={18} color={PRIMARY} />
                  </View>
                )}
                <View style={styles.clientChipBody}>
                  <Text style={[styles.clientChipName, active && styles.clientChipNameActive]} numberOfLines={1}>
                    {client.name || "Danışan"}
                  </Text>
                  <Text style={[styles.clientChipMeta, active && styles.clientChipMetaActive]} numberOfLines={1}>
                    {client.gender || "Danışan"}
                  </Text>
                </View>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      )}

      {selectedClient ? (
        <>
          <View style={styles.formCard}>
            <View style={styles.formHeader}>
              <View>
                <Text style={styles.formTitle}>Yeni Ödev</Text>
                <Text style={styles.formSubtitle}>{selectedClient.name || "Danışan"} için oluşturulacak</Text>
              </View>
              <View style={styles.frequencyWrap}>
                <TouchableOpacity
                  style={[styles.frequencyBtn, taskFreq === "daily" && styles.frequencyBtnActive]}
                  onPress={() => setTaskFreq("daily")}
                >
                  <Text style={[styles.frequencyText, taskFreq === "daily" && styles.frequencyTextActive]}>
                    Günlük
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.frequencyBtn, taskFreq === "weekly" && styles.frequencyBtnActive]}
                  onPress={() => setTaskFreq("weekly")}
                >
                  <Text style={[styles.frequencyText, taskFreq === "weekly" && styles.frequencyTextActive]}>
                    Haftalık
                  </Text>
                </TouchableOpacity>
              </View>
            </View>

            <TextInput
              value={taskTitle}
              onChangeText={setTaskTitle}
              placeholder="Ödev başlığı"
              placeholderTextColor="#94A3B8"
              style={formFieldStyle(styles.input, false)}
            />
            <TextInput
              value={taskDesc}
              onChangeText={setTaskDesc}
              placeholder="Danışan için açıklama veya yönerge"
              placeholderTextColor="#94A3B8"
              multiline
              style={formFieldStyle([styles.input, styles.textarea], true)}
            />

            <TouchableOpacity
              style={[styles.submitBtn, submitting && styles.submitBtnDisabled]}
              onPress={addTask}
              disabled={submitting}
            >
              <MaterialIcons name="send" size={17} color="#fff" />
              <Text style={styles.submitBtnText}>{submitting ? "Ekleniyor..." : "Ödev Ata"}</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Atanan Ödevler</Text>
            <Text style={styles.sectionCounter}>{tasks.length} kayıt</Text>
          </View>

          {tasksLoading ? (
            <ActivityIndicator color={PRIMARY} style={styles.loader} />
          ) : tasks.length === 0 ? (
            <View style={styles.emptyCard}>
              <MaterialIcons name="assignment-late" size={24} color="#94A3B8" />
              <Text style={styles.emptyTitle}>Henüz ödev atanmadı</Text>
              <Text style={styles.emptyText}>
                Bu danışan için ilk ödevi yukarıdaki formdan ekleyebilirsin.
              </Text>
            </View>
          ) : (
            tasks.map((task) => {
              const completedCount = task.completions.filter((item) => item?.completed).length;
              const frequencyLabel = task.frequency === "weekly" ? "Haftalık" : "Günlük";
              return (
                <View key={task.id} style={styles.taskCard}>
                  <View style={styles.taskTop}>
                    <View style={styles.taskIconWrap}>
                      <MaterialIcons
                        name={completedCount > 0 ? "check-circle" : "assignment"}
                        size={18}
                        color={completedCount > 0 ? "#16A34A" : PRIMARY}
                      />
                    </View>
                    <View style={styles.taskBody}>
                      <Text style={styles.taskTitle}>{task.title}</Text>
                      {task.description ? (
                        <Text style={styles.taskDesc}>{task.description}</Text>
                      ) : null}
                    </View>
                  </View>

                  <View style={styles.taskMetaRow}>
                    <View style={styles.metaPill}>
                      <MaterialIcons name="event-repeat" size={12} color={PRIMARY} />
                      <Text style={styles.metaPillText}>{frequencyLabel}</Text>
                    </View>
                    <View style={styles.metaPill}>
                      <MaterialIcons name="done-all" size={12} color="#16A34A" />
                      <Text style={styles.metaPillText}>{completedCount} tamamlandı</Text>
                    </View>
                  </View>
                </View>
              );
            })
          )}
        </>
      ) : null}

      <AppAlert
        visible={alert.visible}
        title={alert.title}
        message={alert.message}
        onClose={() => setAlert({ visible: false, title: "", message: "" })}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
  },
  pageContent: {
    padding: 16,
    paddingBottom: 120,
  },
  sectionIntro: {
    marginBottom: 14,
  },
  sectionIntroText: {
    marginTop: 4,
    fontSize: 13,
    lineHeight: 19,
    color: "#64748B",
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: "#1F2937",
  },
  refreshBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#FFF4ED",
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  refreshBtnText: {
    color: PRIMARY,
    fontWeight: "700",
    fontSize: 12,
  },
  sectionCounter: {
    color: "#94A3B8",
    fontSize: 12,
    fontWeight: "700",
  },
  loader: {
    marginVertical: 24,
  },
  clientsRow: {
    paddingBottom: 4,
    gap: 10,
  },
  clientChip: {
    width: 170,
    backgroundColor: "#fff",
    borderRadius: 16,
    padding: 12,
    borderWidth: 1,
    borderColor: "#E8EDF3",
  },
  clientChipActive: {
    borderColor: "#000000",
    backgroundColor: "#000000",
  },
  clientAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    marginBottom: 10,
  },
  clientAvatarFallback: {
    backgroundColor: "#F9E7E1",
    alignItems: "center",
    justifyContent: "center",
  },
  clientChipBody: {
    gap: 2,
  },
  clientChipName: {
    fontSize: 14,
    fontWeight: "700",
    color: "#111827",
  },
  clientChipNameActive: {
    color: "#FFFFFF",
  },
  clientChipMeta: {
    fontSize: 12,
    color: "#94A3B8",
  },
  clientChipMetaActive: {
    color: "rgba(255,255,255,0.72)",
  },
  formCard: {
    marginTop: 14,
    marginBottom: 16,
    backgroundColor: "#fff",
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: "#E8EDF3",
  },
  formHeader: {
    marginBottom: 14,
    gap: 12,
  },
  formTitle: {
    fontSize: 17,
    fontWeight: "800",
    color: "#111827",
  },
  formSubtitle: {
    marginTop: 4,
    fontSize: 12,
    color: "#94A3B8",
  },
  frequencyWrap: {
    flexDirection: "row",
    gap: 8,
    backgroundColor: "#F7F8FA",
    borderRadius: 14,
    padding: 6,
  },
  frequencyBtn: {
    flex: 1,
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: "center",
  },
  frequencyBtnActive: {
    backgroundColor: "#000000",
  },
  frequencyText: {
    color: "#6B7280",
    fontWeight: "700",
    fontSize: 12,
  },
  frequencyTextActive: {
    color: "#fff",
  },
  input: {
    backgroundColor: "#F8FAFC",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E8EDF3",
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
    color: "#111827",
    marginBottom: 10,
  },
  textarea: {
    minHeight: 88,
    textAlignVertical: "top",
  },
  submitBtn: {
    marginTop: 4,
    backgroundColor: PRIMARY,
    borderRadius: 14,
    paddingVertical: 13,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  submitBtnDisabled: {
    opacity: 0.7,
  },
  submitBtnText: {
    color: "#fff",
    fontWeight: "800",
    fontSize: 14,
  },
  taskCard: {
    backgroundColor: "#fff",
    borderRadius: 16,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: "#E8EDF3",
  },
  taskTop: {
    flexDirection: "row",
    gap: 12,
  },
  taskIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#FFF4ED",
    alignItems: "center",
    justifyContent: "center",
  },
  taskBody: {
    flex: 1,
  },
  taskTitle: {
    fontSize: 15,
    fontWeight: "800",
    color: "#111827",
  },
  taskDesc: {
    marginTop: 4,
    fontSize: 13,
    lineHeight: 19,
    color: "#64748B",
  },
  taskMetaRow: {
    marginTop: 12,
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  metaPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#F8FAFC",
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderWidth: 1,
    borderColor: "#E8EDF3",
  },
  metaPillText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#6B7280",
  },
  emptyCard: {
    backgroundColor: "#fff",
    borderRadius: 18,
    paddingVertical: 26,
    paddingHorizontal: 18,
    alignItems: "center",
    marginBottom: 16,
    borderWidth: 1,
    borderColor: "#E8EDF3",
   ...EMPTY_LAYOUT },
  emptyTitle: {
    marginTop: 12,
    fontSize: 15,
    fontWeight: "800",
    color: "#334155",
   ...EMPTY_TITLE },
  emptyText: {
    marginTop: 6,
    fontSize: 13,
    color: "#94A3B8",
    textAlign: "center",
    lineHeight: 19,
   ...EMPTY_DESCRIPTION },
});
