import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { Swipeable } from "react-native-gesture-handler";
import CertificateForm from "../components/CreateCertificate";
import Header from "../components/Header";
import apiClient from "../src/lib/apiClient";

const PRIMARY = "#A34A38";

export default function CertificatesScreen() {
  const [certificates, setCertificates] = useState([]);
  const [visible, setVisible] = useState(false);
  const [selectedCert, setSelectedCert] = useState(null);
  const [roleChecked, setRoleChecked] = useState(false);

  const loadCertificates = () => {
    apiClient.get("/profile/certificates")
      .then(response => {
        setCertificates(response.data);
      })
      .catch(error => {
        console.log("Error loading certificates:", error);
      });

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
    loadCertificates();
  }, [roleChecked]);

  if (!roleChecked) {
    return (
      <View style={styles.loadingScreen}>
        <ActivityIndicator color={PRIMARY} />
      </View>
    );
  }

  const deleteCertificate = async (id) => {
    try {
      await apiClient.delete(`/profile/certificates/${id}`);
      loadCertificates();
    } catch (err) {
      console.log("Silme hatası", err);
    }
  };

  const renderRightActions = (item) => (
    <TouchableOpacity
      style={styles.deleteBtn}
      onPress={() => deleteCertificate(item.id)}
    >
      <Ionicons name="trash" size={22} color="#fff" />
      <Text style={styles.deleteText}>Sil</Text>
    </TouchableOpacity>
  );

  const renderItem = ({ item }) => (
    <Swipeable
      renderRightActions={() => renderRightActions(item)}
      overshootRight={false}
    >
      <TouchableOpacity
        style={styles.card}
        onPress={() => {
          setSelectedCert(item);
          setVisible(true);
        }}
      >
        <View>
          <Text style={styles.name}>{item.title}</Text>
          <Text style={styles.org}>{item.organization}</Text>
          <Text style={styles.date}>{item.year}</Text>
        </View>
        <Ionicons name="chevron-forward" size={20} color="#999" />
      </TouchableOpacity>
    </Swipeable>
  );

  return (
    <View style={styles.screen}>
      <Header title="Sertifikalarım" />

      <FlatList
        contentContainerStyle={styles.list}
        data={certificates}
        keyExtractor={(item) => item.id.toString()}
        renderItem={renderItem}
        ListEmptyComponent={
          <Text style={styles.empty}>
            Henüz sertifika eklemediniz
          </Text>
        }
      />

      {/* FLOATING ADD BUTTON */}
      <TouchableOpacity
        style={styles.addBtn}
        onPress={() => setVisible(true)}
      >
        <Ionicons name="add" size={26} color="#fff" />
        <Text style={styles.addText}>Yeni Sertifika</Text>
      </TouchableOpacity>

      {/* MODAL */}
      <Modal transparent animationType="slide" visible={visible}>
        <Pressable
          style={styles.overlay}
          onPress={() => setVisible(false)}
        />

        <View style={styles.modal}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Sertifika Ekle</Text>
            <TouchableOpacity onPress={() => setVisible(false)}>
              <Ionicons name="close" size={24} />
            </TouchableOpacity>
          </View>

          <CertificateForm
            data={selectedCert}
            onSave={() => {
              setVisible(false);
              setSelectedCert(null);
              loadCertificates();
            }}
          />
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

  name: {
    fontSize: 16,
    fontWeight: "700",
  },
  org: {
    fontSize: 14,
    color: "#666",
    marginTop: 2,
  },
  date: {
    fontSize: 13,
    color: "#999",
    marginTop: 4,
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

  modal: {
    backgroundColor: "#F7F7F7",
    paddingTop: 12,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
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
