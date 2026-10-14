import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import AppHeader from "../components/AppHeader";
import apiClient from "../src/lib/apiClient";

const PRIMARY = "#A34A38";

export default function ServiceAreasScreen() {
  const [areas, setAreas] = useState([]);
  const [selectedIds, setSelectedIds] = useState([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const [areasRes, profileRes] = await Promise.all([
        apiClient.get("/service-areas"),
        apiClient.get("/profile"),
      ]);
      const serviceAreas = areasRes.data || [];
      const selected = (profileRes.data?.service_areas || []).map((a) => a.id);
      setAreas(serviceAreas);
      setSelectedIds(selected);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const toggleArea = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const save = async () => {
    setSaving(true);
    try {
      await apiClient.post("/profile", {
        service_area_ids: selectedIds,
      });
    } finally {
      setSaving(false);
    }
  };

  const selectedCount = useMemo(() => selectedIds.length, [selectedIds]);

  return (
    <SafeAreaView style={styles.container} edges={["top", "bottom"]}>
      <AppHeader title="Hizmet Alanlarım" showBack onBackPress={() => router.back()} backgroundColor="#FFFFFF" />

      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.subtitle}>
          Uzman olduğunuz alanları seçin. ({selectedCount} seçildi)
        </Text>

        {loading ? (
          <ActivityIndicator color={PRIMARY} style={{ marginTop: 20 }} />
        ) : (
          <View style={styles.list}>
            {areas.map((area) => {
              const active = selectedIds.includes(area.id);
              return (
                <TouchableOpacity
                  key={area.id}
                  style={[styles.item, active && styles.itemActive]}
                  onPress={() => toggleArea(area.id)}
                >
                  <Text style={[styles.itemText, active && styles.itemTextActive]}>
                    {area.title}
                  </Text>
                  {active ? (
                    <Ionicons name="checkmark" size={18} color="#fff" />
                  ) : null}
                </TouchableOpacity>
              );
            })}
          </View>
        )}

        <TouchableOpacity
          style={[styles.saveButton, saving && styles.saveDisabled]}
          onPress={save}
          disabled={saving}
        >
          <Text style={styles.saveText}>{saving ? "Kaydediliyor..." : "Kaydet"}</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F6F7F9",
  },
  header: {
    height: 80,
    backgroundColor: PRIMARY,
    paddingHorizontal: 16,
    paddingTop: 24,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  backButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.2)",
  },
  headerTitle: {
    color: "#fff",
    fontSize: 18,
    fontWeight: "700",
  },
  content: {
    padding: 16,
  },
  subtitle: {
    color: "#7a4a42",
    fontSize: 13,
  },
  list: {
    marginTop: 12,
    gap: 10,
  },
  item: {
    backgroundColor: "#fff",
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  itemActive: {
    backgroundColor: PRIMARY,
    borderColor: PRIMARY,
  },
  itemText: {
    color: "#3a1f1a",
    fontWeight: "600",
  },
  itemTextActive: {
    color: "#fff",
  },
  saveButton: {
    marginTop: 20,
    backgroundColor: PRIMARY,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: "center",
  },
  saveDisabled: {
    opacity: 0.6,
  },
  saveText: {
    color: "#fff",
    fontWeight: "700",
  },
});
