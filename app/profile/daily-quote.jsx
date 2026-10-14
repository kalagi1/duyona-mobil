import { MaterialIcons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import {
  Alert,
  Modal,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import AppButton from "../components/AppButton";
import AppHeader from "../components/AppHeader";
import apiClient from "../src/lib/apiClient";

const PRIMARY = "#A34A38";
const BG = "#F8FAFC";

function getStatusLabel(status) {
  if (status === "published") return "Yayında";
  return "Beklemede";
}

export default function DailyQuoteScreen() {
  const [quotes, setQuotes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [composerVisible, setComposerVisible] = useState(false);
  const [quoteText, setQuoteText] = useState("");
  const [author, setAuthor] = useState("");
  const [saving, setSaving] = useState(false);

  const loadQuotes = async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const { data } = await apiClient.get("/daily-quotes");
      setQuotes(Array.isArray(data) ? data : []);
    } catch {
      setQuotes([]);
    } finally {
      if (!silent) setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadQuotes();
  }, []);

  const sortedQuotes = useMemo(() => [...quotes], [quotes]);

  const submitQuote = async () => {
    if (!quoteText.trim()) {
      Alert.alert("Eksik bilgi", "Lütfen günün sözünü yaz.");
      return;
    }

    try {
      setSaving(true);
      await apiClient.post("/daily-quotes", {
        quote: quoteText.trim(),
        author: author.trim(),
      });
      setComposerVisible(false);
      setQuoteText("");
      setAuthor("");
      await loadQuotes(true);
    } catch (error) {
      Alert.alert("Kaydedilemedi", error?.response?.data?.message || "Günün sözü kaydedilemedi.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.screen}>
      <SafeAreaView edges={["top"]} style={styles.safeTop}>
        <AppHeader
          title="Günün Sözleri"
          showBack
          onBackPress={() => router.back()}
          backgroundColor={BG}
          rightContent={
            <AppHeader.IconButton icon="add" onPress={() => setComposerVisible(true)} chromeless />
          }
        />
      </SafeAreaView>

      {loading ? (
        <View style={styles.centerWrap}>
          <Text style={styles.loadingText}>Günün sözleri yükleniyor...</Text>
        </View>
      ) : (
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.content}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                loadQuotes(true);
              }}
              tintColor={PRIMARY}
            />
          }
        >
          {sortedQuotes.length === 0 ? (
            <View style={styles.emptyWrap}>
              <View style={styles.iconWrap}>
                <MaterialIcons name="format-quote" size={34} color={PRIMARY} />
              </View>
              <Text style={styles.title}>Henüz günün sözü eklemedin</Text>
              <Text style={styles.desc}>
                Sağ üstteki Yeni Ekle ile admin onayına gidecek bir söz paylaşabilirsin.
              </Text>
            </View>
          ) : (
            sortedQuotes.map((item) => (
              <View key={String(item.id)} style={styles.card}>
                <View style={styles.cardTop}>
                  <View
                    style={[
                      styles.statusPill,
                      item.status === "published" ? styles.statusPublished : styles.statusPending,
                    ]}
                  >
                    <Text
                      style={[
                        styles.statusText,
                        item.status === "published" ? styles.statusTextPublished : null,
                      ]}
                    >
                      {getStatusLabel(item.status)}
                    </Text>
                  </View>
                  <Text style={styles.dateText}>{String(item.created_at || "").slice(0, 10)}</Text>
                </View>
                <Text style={styles.quoteText}>“{item.quote}”</Text>
                <Text style={styles.authorText}>— {item.author || "Duyona"}</Text>
              </View>
            ))
          )}
        </ScrollView>
      )}

      <Modal
        visible={composerVisible}
        animationType="slide"
        transparent
        onRequestClose={() => setComposerVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Yeni Günün Sözü</Text>
              <TouchableOpacity onPress={() => setComposerVisible(false)}>
                <MaterialIcons name="close" size={22} color="#64748B" />
              </TouchableOpacity>
            </View>
            <TextInput
              value={quoteText}
              onChangeText={setQuoteText}
              placeholder="Bugünün sözünü yaz..."
              placeholderTextColor="#94A3B8"
              multiline
              style={styles.textarea}
            />
            <TextInput
              value={author}
              onChangeText={setAuthor}
              placeholder="Kaynak / Yazar"
              placeholderTextColor="#94A3B8"
              style={styles.input}
            />
            <AppButton
              title="Gönder"
              variant="primary"
              size="md"
              fullWidth
              loading={saving}
              onPress={submitQuote}
            />
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: BG },
  safeTop: { backgroundColor: BG },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#F1F5F9",
  },
  backBtn: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  headerTitle: { flex: 1, fontSize: 18, fontWeight: "700", color: "#0F172A", textAlign: "center" },
  headerAddBtn: {
    minWidth: 74,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: `${PRIMARY}12`,
  },
  headerAddText: { color: PRIMARY, fontSize: 12, fontWeight: "800" },
  content: { padding: 16, paddingBottom: 40, gap: 14 },
  centerWrap: { flex: 1, alignItems: "center", justifyContent: "center" },
  loadingText: { color: "#64748B", fontSize: 14 },
  emptyWrap: { alignItems: "center", paddingHorizontal: 32, paddingTop: 80 },
  iconWrap: {
    width: 72,
    height: 72,
    borderRadius: 24,
    backgroundColor: `${PRIMARY}14`,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 18,
  },
  title: { fontSize: 18, fontWeight: "800", color: "#0F172A" },
  desc: { fontSize: 14, color: "#64748B", textAlign: "center", marginTop: 8, lineHeight: 22 },
  card: { backgroundColor: "#fff", borderRadius: 20, borderWidth: 1, borderColor: "#EEF2F7", padding: 16 },
  cardTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 12 },
  statusPill: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999 },
  statusPending: { backgroundColor: "#FFF4E8" },
  statusPublished: { backgroundColor: "#EAF8EF" },
  statusText: { color: "#C2701B", fontSize: 12, fontWeight: "800" },
  statusTextPublished: { color: "#14914C" },
  dateText: { color: "#94A3B8", fontSize: 12, fontWeight: "700" },
  quoteText: { color: "#0F172A", fontSize: 17, lineHeight: 28, fontStyle: "italic" },
  authorText: { color: PRIMARY, fontSize: 13, fontWeight: "800", marginTop: 12 },
  modalOverlay: { flex: 1, backgroundColor: "rgba(15,23,42,0.32)", justifyContent: "flex-end" },
  modalCard: {
    backgroundColor: "#fff",
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    padding: 20,
    gap: 14,
  },
  modalHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  modalTitle: { fontSize: 18, fontWeight: "800", color: "#0F172A" },
  textarea: {
    minHeight: 160,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    paddingHorizontal: 16,
    paddingVertical: 16,
    color: "#0F172A",
    textAlignVertical: "top",
    fontSize: 15,
  },
  input: {
    height: 52,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    paddingHorizontal: 16,
    color: "#0F172A",
    fontSize: 15,
  },
  submitBtn: {
    height: 54,
    borderRadius: 18,
    backgroundColor: PRIMARY,
    alignItems: "center",
    justifyContent: "center",
  },
  submitText: { color: "#fff", fontSize: 15, fontWeight: "800" },
});
