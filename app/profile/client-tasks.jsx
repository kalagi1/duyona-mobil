import { formFieldStyle } from "../src/theme/formInput";
import { EMPTY_DESCRIPTION } from "../src/theme/emptyState";
import { useLocalSearchParams, router } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import {
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import SnakeLoader from "../components/SnakeLoader";
import { SafeAreaView } from "react-native-safe-area-context";
import AppHeader from "../components/AppHeader";
import AppAlert from "../components/AppAlert";
import apiClient from "../src/lib/apiClient";

const PRIMARY = "#A34A38";

export default function ClientTasksScreen() {
  const { id } = useLocalSearchParams();
  const [loading, setLoading] = useState(false);
  const [tasks, setTasks] = useState([]);
  const [taskTitle, setTaskTitle] = useState("");
  const [taskDesc, setTaskDesc] = useState("");
  const [taskFreq, setTaskFreq] = useState("daily");
  const [alert, setAlert] = useState({ visible: false, title: "", message: "" });

  const showAlert = (title, message) => setAlert({ visible: true, title, message });

  const loadTasks = async () => {
    if (!id) return;
    setLoading(true);
    try {
      const { data } = await apiClient.get(`/clients/${id}/tasks`);
      setTasks(Array.isArray(data) ? data : []);
    } catch (err) {
      showAlert("Hata", err?.response?.data?.message || "Ödevler yüklenemedi.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTasks();
  }, [id]);

  const filteredTasks = useMemo(() => {
    return tasks.filter((t) => t.frequency === taskFreq);
  }, [tasks, taskFreq]);

  const addTask = async () => {
    if (!taskTitle.trim()) return;
    try {
      const { data } = await apiClient.post(`/clients/${id}/tasks`, {
        title: taskTitle.trim(),
        description: taskDesc.trim() || null,
        frequency: taskFreq,
      });
      setTasks((prev) => [data, ...prev]);
      setTaskTitle("");
      setTaskDesc("");
    } catch (err) {
      showAlert("Hata", err?.response?.data?.message || "Ödev eklenemedi.");
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      <AppHeader title="Ödevler" showBack onBackPress={() => router.back()} backgroundColor="#FFFFFF" />

      <View style={styles.inputRow}>
        <TextInput
          value={taskTitle}
          onChangeText={setTaskTitle}
          placeholder="Ödev başlığı"
          style={formFieldStyle(styles.input, false)}
        />
      </View>
      <View style={styles.inputRow}>
        <TextInput
          value={taskDesc}
          onChangeText={setTaskDesc}
          placeholder="Açıklama (opsiyonel)"
          style={formFieldStyle(styles.input, false)}
        />
      </View>

      <View style={styles.freqRow}>
        <TouchableOpacity
          style={[styles.freqBtn, taskFreq === "daily" && styles.freqActive]}
          onPress={() => setTaskFreq("daily")}
        >
          <Text style={[styles.freqText, taskFreq === "daily" && styles.freqTextActive]}>
            Günlük
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.freqBtn, taskFreq === "weekly" && styles.freqActive]}
          onPress={() => setTaskFreq("weekly")}
        >
          <Text style={[styles.freqText, taskFreq === "weekly" && styles.freqTextActive]}>
            Haftalık
          </Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.actionBtn} onPress={addTask}>
          <Text style={styles.actionBtnText}>Ekle</Text>
        </TouchableOpacity>
      </View>

      {loading ? (
        <SnakeLoader style={{ marginTop: 20 }} />
      ) : (
        <ScrollView contentContainerStyle={styles.list}>
          {filteredTasks.length === 0 ? (
            <Text style={styles.emptyText}>Henüz ödev yok.</Text>
          ) : (
            filteredTasks.map((t) => (
              <View key={t.id} style={styles.listItem}>
                <Text style={styles.listText}>{t.title}</Text>
                {t.description ? (
                  <Text style={styles.listDesc}>{t.description}</Text>
                ) : null}
                <Text style={styles.listDate}>
                  {t.frequency === "daily" ? "Günlük" : "Haftalık"}
                </Text>
              </View>
            ))
          )}
        </ScrollView>
      )}

      <AppAlert
        visible={alert.visible}
        title={alert.title}
        message={alert.message}
        onClose={() => setAlert({ visible: false, title: "", message: "" })}
      />
    </SafeAreaView>
  );
}

export const unstable_settings = {
  headerShown: false,
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F6F7F9",
  },
  header: {
    paddingTop: 54,
    paddingHorizontal: 16,
    paddingBottom: 14,
    backgroundColor: PRIMARY,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  backIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "rgba(255,255,255,0.2)",
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitle: {
    color: "#fff",
    fontSize: 17,
    fontWeight: "700",
  },
  inputRow: {
    marginHorizontal: 16,
    marginTop: 12,
  },
  input: {
    backgroundColor: "#fff",
    borderRadius: 12,
    padding: 12,
    fontSize: 13,
  },
  freqRow: {
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
    marginHorizontal: 16,
    marginTop: 12,
  },
  freqBtn: {
    flex: 1,
    backgroundColor: "#f2f2f2",
    paddingVertical: 8,
    borderRadius: 10,
    alignItems: "center",
  },
  freqActive: {
    backgroundColor: PRIMARY,
  },
  freqText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#6b4a3f",
  },
  freqTextActive: {
    color: "#fff",
  },
  actionBtn: {
    backgroundColor: PRIMARY,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 10,
  },
  actionBtnText: {
    color: "#fff",
    fontWeight: "700",
  },
  list: {
    paddingHorizontal: 16,
    paddingBottom: 20,
    gap: 10,
    marginTop: 16,
  },
  listItem: {
    backgroundColor: "#fff",
    borderRadius: 12,
    padding: 10,
  },
  listText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#111827",
  },
  listDesc: {
    marginTop: 4,
    fontSize: 12,
    color: "#111827",
  },
  listDate: {
    marginTop: 6,
    fontSize: 11,
    color: "#111827",
  },
  emptyText: {
    color: "#999",
    textAlign: "center",
    marginTop: 20,
   ...EMPTY_DESCRIPTION },
});
