import { Ionicons } from "@expo/vector-icons";
import { Picker } from "@react-native-picker/picker";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Dimensions,
  FlatList,
  Linking,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View
} from "react-native";
import { Swipeable } from "react-native-gesture-handler";
import EducationForm from "../components/EducationForm";
import Header from "../components/Header";
import apiClient from "../src/lib/apiClient";
import { API_CONFIG } from "../src/config/api";

const PRIMARY = "#A34A38";

export default function EducationsScreen() {
  const [educations, setEducations] = useState([]);
  const [visible, setVisible] = useState(false);
  const [selected, setSelected] = useState(null);
  const [allowedDepartments, setAllowedDepartments] = useState([]);
  const [departmentSheetVisible, setDepartmentSheetVisible] = useState(false);
  const [selectedDepartment, setSelectedDepartment] = useState("");
  const [customField, setCustomField] = useState("");
  const [roleChecked, setRoleChecked] = useState(false);

  const loadEducations = () => {
    apiClient.get("/educations").then(res => {
      setEducations(res.data);
    });
  };

  const deleteEducation = (id) => {
    apiClient.delete(`/educations/${id}`).then(loadEducations);
  };

  useEffect(() => {
    apiClient
      .get("/profile")
      .then((res) => {
        const role = String(res?.data?.role || "user").toLowerCase();
        if (role !== "psychologist" && role !== "psy") {
          router.replace("/profile");
          return;
        }
        setRoleChecked(true);
      })
      .catch(() => {
        router.replace("/profile");
      });
  }, []);

  useEffect(() => {
    if (!roleChecked) return;
    loadEducations();
    apiClient.get("/allowed-departments").then((res) => {
      setAllowedDepartments(res.data || []);
    });
  }, [roleChecked]);

  if (!roleChecked) {
    return (
      <View style={styles.loadingScreen}>
        <ActivityIndicator color={PRIMARY} />
      </View>
    );
  }

  const initDepartmentState = (education) => {
    const titles = allowedDepartments.map((d) => d.title);
    if (education?.field && titles.includes(education.field)) {
      setSelectedDepartment(education.field);
      setCustomField("");
    } else if (education?.field) {
      setSelectedDepartment("__other__");
      setCustomField(education.field);
    } else {
      setSelectedDepartment("");
      setCustomField("");
    }
  };

  const renderRightActions = (item) => (
    <TouchableOpacity
      style={styles.deleteBox}
      onPress={() => deleteEducation(item.id)}
    >
      <Ionicons name="trash" size={22} color="#fff" />
      <Text style={styles.deleteText}>Sil</Text>
    </TouchableOpacity>
  );

  const resolveFileUrl = (url) => {
    if (!url) return null;
    if (url.startsWith("http://") || url.startsWith("https://")) {
      return url;
    }
    return `${API_CONFIG.BASE_URL.replace(/\/api$/, "")}/${url.replace(/^\/?/, "")}`;
  };

  return (
    <View style={styles.screen}>
      <Header title="Eğitim Bilgilerim" />

      <FlatList
        contentContainerStyle={styles.list}
        data={educations}
        keyExtractor={(item) => item.id.toString()}
        renderItem={({ item }) => (
          <Swipeable renderRightActions={() => renderRightActions(item)}>
            <TouchableOpacity
              style={styles.card}
              onPress={() => {
                setSelected(item);
                initDepartmentState(item);
                setVisible(true);
              }}
            >
              <View style={{ flex: 1 }}>
                <Text style={styles.school}>{item.school}</Text>
                <Text style={styles.field}>
                  {item.degree} • {item.field}
                </Text>
                <Text style={styles.date}>
                  {item.start_year} - {item.is_continue ? "Devam Ediyor" : item.end_year}
                </Text>
                <View style={styles.metaRow}>
                  <Text style={item.is_approved ? styles.approved : styles.pending}>
                    {item.is_approved ? "Onaylandı" : "Onay Bekliyor"}
                  </Text>
                  {item.diploma_url ? (
                    <TouchableOpacity
                      style={styles.downloadBtn}
                      onPress={() => Linking.openURL(resolveFileUrl(item.diploma_url))}
                    >
                      <Ionicons name="download-outline" size={16} color="#7a4a42" />
                      <Text style={styles.downloadText}>Diplomayı indir</Text>
                    </TouchableOpacity>
                  ) : null}
                </View>
              </View>
              <Ionicons name="chevron-forward" size={20} color="#999" />
            </TouchableOpacity>
          </Swipeable>
        )}
        ListEmptyComponent={
          <Text style={styles.empty}>Henüz eğitim eklemediniz</Text>
        }
      />

      {/* ADD BUTTON */}
      <TouchableOpacity
        style={styles.addBtn}
        onPress={() => {
          setSelected(null);
          initDepartmentState(null);
          setVisible(true);
        }}
      >
        <Ionicons name="add" size={26} color="#fff" />
        <Text style={styles.addText}>Yeni Eğitim</Text>
      </TouchableOpacity>

      {/* MODAL */}
      <Modal transparent animationType="slide" visible={visible} presentationStyle="overFullScreen">
        <View style={styles.modalContainer}>
          <Pressable style={styles.overlay} onPress={() => setVisible(false)} />

          <View style={[styles.modal, {height : Dimensions.get('window').height / 3 * 2}]}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>
              {selected ? "Eğitimi Düzenle" : "Eğitim Ekle"}
            </Text>
            <TouchableOpacity onPress={() => setVisible(false)}>
              <Ionicons name="close" size={24} />
            </TouchableOpacity>
          </View>

          <EducationForm
            data={selected}
            allowedDepartments={allowedDepartments}
            selectedDepartment={selectedDepartment}
            setSelectedDepartment={setSelectedDepartment}
            customField={customField}
            setCustomField={setCustomField}
            departmentSheetVisible={departmentSheetVisible}
            onOpenDepartmentSheet={(next) => {
              if (typeof next === "boolean") {
                setDepartmentSheetVisible(next);
              } else {
                setDepartmentSheetVisible(true);
              }
            }}
            onSave={() => {
              setVisible(false);
              loadEducations();
            }}
          />
        </View>

        {departmentSheetVisible ? (
          <View style={styles.departmentOverlay} pointerEvents="auto">
            <Pressable
              style={styles.departmentBackdrop}
              onPress={() => setDepartmentSheetVisible(false)}
            />
            <View style={styles.departmentSheet}>
              <Text style={styles.sheetTitle}>Bölüm Seç</Text>
              <Picker
                selectedValue={selectedDepartment}
                onValueChange={(val) => {
                  setSelectedDepartment(val);
                  if (val !== "__other__") {
                    setCustomField("");
                  }
                }}
              >
                <Picker.Item label="Bölüm seçiniz" value="" />
                {allowedDepartments.map((dept) => (
                  <Picker.Item key={dept.id} label={dept.title} value={dept.title} />
                ))}
                <Picker.Item label="Diğer" value="__other__" />
              </Picker>
              <TouchableOpacity
                style={styles.sheetButton}
                onPress={() => setDepartmentSheetVisible(false)}
              >
                <Text style={styles.sheetButtonText}>Tamam</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : null}
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  loadingScreen: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F7F7F7",
  },
  screen: {
    flex: 1,
    backgroundColor: "#F7F7F7",
  },

  list: {
    padding: 16,
    paddingBottom: 120,
  },

  card: {
    backgroundColor: "#fff",
    padding: 16,
    borderRadius: 16,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },

  school: {
    fontSize: 16,
    fontWeight: "700",
  },
  field: {
    fontSize: 14,
    color: "#666",
    marginTop: 2,
  },
  date: {
    fontSize: 13,
    color: "#999",
    marginTop: 4,
  },
  metaRow: {
    marginTop: 8,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    flexWrap: "wrap",
  },
  approved: {
    fontSize: 12,
    color: "#1E7A3C",
    fontWeight: "600",
  },
  pending: {
    fontSize: 12,
    color: "#A34A38",
    fontWeight: "600",
  },
  downloadBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 8,
    backgroundColor: "#F2E6E2",
  },
  downloadText: {
    fontSize: 12,
    color: "#7a4a42",
    fontWeight: "600",
  },

  empty: {
    textAlign: "center",
    color: "#999",
    marginTop: 60,
  },

  addBtn: {
    position: "absolute",
    right: 16,
    bottom: 24,
    backgroundColor: PRIMARY,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 18,
    height: 52,
    borderRadius: 26,
    elevation: 4,
  },

  addText: {
    color: "#fff",
    fontWeight: "700",
    marginLeft: 8,
  },

  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.4)",
  },
  modalContainer: {
    flex: 1,
    justifyContent: "flex-end",
    position: "relative",
  },

  modal: {
    backgroundColor: "#F7F7F7",
    paddingTop: 12,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    position: "relative",
  },

  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingBottom: 8,
  },

  modalTitle: {
    fontSize: 17,
    fontWeight: "700",
  },
  departmentOverlay: {
    position: "absolute",
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    justifyContent: "flex-end",
    zIndex: 999,
    elevation: 999,
  },
  departmentBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.4)",
  },
  departmentSheet: {
    backgroundColor: "#fff",
    padding: 16,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingBottom: 28,
  },
  sheetTitle: {
    fontSize: 16,
    fontWeight: "700",
    marginBottom: 8,
  },
  sheetButton: {
    marginTop: 12,
    height: 48,
    borderRadius: 24,
    backgroundColor: PRIMARY,
    alignItems: "center",
    justifyContent: "center",
  },
  sheetButtonText: {
    color: "#fff",
    fontWeight: "700",
    fontSize: 15,
  },
  deleteBtn: {
    backgroundColor: "#E53935",
    justifyContent: "center",
    alignItems: "center",
    width: 90,
    borderRadius: 16,
    marginBottom: 12,
  },

  deleteText: {
    color: "#fff",
    fontSize: 13,
    marginTop: 4,
    fontWeight: "600",
  },

});
