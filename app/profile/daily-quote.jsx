import { backToSettings } from "../src/lib/settingsNavigation";
import { SETTINGS } from "../src/theme/settings";
import { formFieldStyle } from "../src/theme/formInput";
import { EMPTY_LAYOUT } from "../src/theme/emptyState";
import { MaterialIcons } from "@expo/vector-icons";
import { useEffect, useMemo, useState } from "react";
import { Platform, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import SnakeLoader from "../components/SnakeLoader";
import SnakeRefreshControl from "../components/SnakeRefreshControl";
import { Alert } from "../src/lib/feedback/store";
import Modal from "../components/AppModal";
import { SafeAreaView } from "react-native-safe-area-context";
import AppButton from "../components/AppButton";
import AppHeader from "../components/AppHeader";
import apiClient from "../src/lib/apiClient";

const PRIMARY = "#A34A38";
const BG = "#FFFFFF";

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
      <SafeAreaView edges={["top", "left", "right"]} style={styles.safeTop}>
        <AppHeader
          title="Günün Sözleri"
          showBack
          onBackPress={backToSettings}
          backgroundColor={BG}
          rightContent={
            <AppHeader.IconButton accessibilityLabel="Yeni günün sözü ekle" icon="add" onPress={() => setComposerVisible(true)} chromeless />
          }
        />
      </SafeAreaView>

      {loading ? (
        <View style={styles.centerWrap}>
          <SnakeLoader accessibilityLabel="Günün sözleri yükleniyor" />
          <Text style={styles.loadingText}>Günün sözleri yükleniyor...</Text>
        </View>
      ) : (
        <ScrollView contentInsetAdjustmentBehavior="never" automaticallyAdjustContentInsets={false} automaticallyAdjustsScrollIndicatorInsets={false}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.content}
          refreshControl={
            <SnakeRefreshControl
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
            sortedQuotes.map((item, index) => (
              <View key={String(item.id)} style={[styles.card, index === 0 && styles.featuredCard]}>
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
       avoidKeyboard>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <AppHeader title="Yeni Günün Sözü" showBack onBackPress={() => setComposerVisible(false)} />
            <TextInput
              value={quoteText}
              onChangeText={setQuoteText}
              placeholder="Bugünün sözünü yaz..."
              placeholderTextColor="#94A3B8"
              multiline
              style={formFieldStyle(styles.textarea, true, { compact: true })}
            />
            <TextInput
              value={author}
              onChangeText={setAuthor}
              placeholder="Kaynak / Yazar"
              placeholderTextColor="#94A3B8"
              style={formFieldStyle(styles.input, false, { compact: true })}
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
  content: { ...SETTINGS.content, paddingBottom: 0 },
  centerWrap: { flex: 1, alignItems: "center", justifyContent: "center", gap: 14 },
  loadingText: { color: "#797772", fontSize: 14 },
  emptyWrap: { ...EMPTY_LAYOUT, alignItems: "center", paddingHorizontal: 20, paddingTop: 64 },
  iconWrap: { width: 56, height: 56, borderRadius: 28, backgroundColor: "#F8F5F0", alignItems: "center", justifyContent: "center", marginBottom: 20 },
  title: { ...SETTINGS.heading, textAlign: "center" },
  desc: { fontSize: 14, color: "#797772", textAlign: "center", marginTop: 10, lineHeight: 22 },
  card: { paddingVertical: 16, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: SETTINGS.border },
  featuredCard: { backgroundColor: SETTINGS.surface, padding: 16, borderRadius: SETTINGS.radius, borderBottomWidth: 0, marginBottom: 8 },
  cardTop: { flexDirection: "row", flexWrap: "wrap", gap: 10, alignItems: "center", justifyContent: "space-between", marginBottom: 24 },
  statusPill: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 4 },
  statusPending: { backgroundColor: "#EFEAE2" },
  statusPublished: { backgroundColor: "#E8EEE7" },
  statusText: { color: "#81705B", fontSize: 11, fontWeight: "500" },
  statusTextPublished: { color: "#55714E" },
  dateText: { color: "#8B8278", fontSize: 11, fontVariant: ["tabular-nums"] },
  quoteText: { color: "#34302C", fontFamily: Platform.OS === "ios" ? "Georgia" : "serif", fontSize: 23, lineHeight: 35 },
  authorText: { color: "#655548", fontSize: 13, fontWeight: "500", marginTop: 24 },
  modalOverlay: { flex: 1, backgroundColor: "rgba(35,30,26,0.35)", justifyContent: "flex-end" },
  modalCard: { width: "100%", maxWidth: 640, alignSelf: "center", backgroundColor: "#FFFFFF", borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24, paddingBottom: 36, gap: 18 },
  modalHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  modalTitle: { fontSize: 19, fontWeight: "600", letterSpacing: -0.4, color: "#34302C" },
  textarea: { minHeight: 160, borderRadius: 8, backgroundColor: "#F8F5F0", padding: 16, color: "#34302C", textAlignVertical: "top", fontSize: 17, lineHeight: 26 },
  input: { height: 50, borderBottomWidth: 1, borderColor: "#E5E0DA", paddingHorizontal: 4, color: "#34302C", fontSize: 14 },
});
