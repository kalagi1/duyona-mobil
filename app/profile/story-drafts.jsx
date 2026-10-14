import { MaterialIcons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { Alert, Image, RefreshControl, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useFocusEffect } from "../src/lib/safeNavigation";
import { EmptyState, SectionCard, SettingsPage, PRIMARY } from "./_settingsShared";
import { deleteStoryDraft, readStoryDrafts } from "../src/services/storyDrafts";

const formatDate = (value) => {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("tr-TR", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
};

export default function StoryDraftsScreen() {
  const [drafts, setDrafts] = useState([]);
  const [refreshing, setRefreshing] = useState(false);

  const loadDrafts = useCallback(async () => {
    const items = await readStoryDrafts();
    setDrafts(Array.isArray(items) ? items : []);
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadDrafts();
    }, [loadDrafts])
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadDrafts();
    setRefreshing(false);
  }, [loadDrafts]);

  const refreshControl = useMemo(
    () => <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={PRIMARY} />,
    [onRefresh, refreshing]
  );

  const confirmDelete = useCallback((draftId) => {
    Alert.alert("Taslak Sil", "Silmek istediğine emin misin?", [
      { text: "Vazgeç", style: "cancel" },
      {
        text: "Sil",
        style: "destructive",
        onPress: async () => {
          await deleteStoryDraft(draftId);
          await loadDrafts();
        },
      },
    ]);
  }, [loadDrafts]);

  return (
    <SettingsPage title="Taslak Storyler" refreshControl={refreshControl}>
      {drafts.length === 0 ? (
        <EmptyState
          icon="auto-awesome-motion"
          title="Henüz kayıtlı story taslağın yok"
          text="Story oluştururken taslak olarak kaydet dediğinde burada listelenecek."
        />
      ) : (
        drafts.map((draft) => {
          const previewUri = Array.isArray(draft?.assets) ? draft.assets.find((item) => item?.uri)?.uri : null;
          const textCount = Array.isArray(draft?.storyTexts) ? draft.storyTexts.length : 0;
          return (
            <SectionCard key={String(draft?.id)} style={styles.card}>
              <TouchableOpacity
                activeOpacity={0.88}
                style={styles.row}
                onPress={() =>
                  router.push({
                    pathname: "/post/create",
                    params: {
                      share_type: "story",
                      draft_id: String(draft?.id || ""),
                    },
                  })
                }
              >
                <View style={styles.previewWrap}>
                  {previewUri ? (
                    <Image source={{ uri: previewUri }} style={styles.preview} />
                  ) : (
                    <View style={styles.previewFallback}>
                      <MaterialIcons name="image" size={24} color={PRIMARY} />
                    </View>
                  )}
                </View>
                <View style={styles.meta}>
                  <Text style={styles.title} numberOfLines={1}>
                    {draft?.title || draft?.caption || "İsimsiz Story Taslağı"}
                  </Text>
                  <Text style={styles.sub} numberOfLines={2}>
                    {draft?.storyAudience === "close_friends" ? "Yakın Arkadaşlar" : "Herkese Açık"}
                    {"  •  "}
                    {textCount} yazı katmanı
                  </Text>
                  <Text style={styles.date}>{formatDate(draft?.updatedAt)}</Text>
                </View>
                <TouchableOpacity
                  style={styles.deleteBtn}
                  onPress={() => confirmDelete(draft?.id)}
                >
                  <MaterialIcons name="delete-outline" size={22} color="#EF4444" />
                </TouchableOpacity>
              </TouchableOpacity>
            </SectionCard>
          );
        })
      )}
    </SettingsPage>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: 12,
    marginBottom: 12,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
  },
  previewWrap: {
    width: 74,
    height: 96,
    borderRadius: 16,
    overflow: "hidden",
    backgroundColor: "#F8FAFC",
  },
  preview: {
    width: "100%",
    height: "100%",
  },
  previewFallback: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: `${PRIMARY}12`,
  },
  meta: {
    flex: 1,
    paddingHorizontal: 14,
    gap: 4,
  },
  title: {
    fontSize: 15,
    fontWeight: "800",
    color: "#0F172A",
  },
  sub: {
    fontSize: 12,
    color: "#64748B",
    lineHeight: 18,
  },
  date: {
    fontSize: 12,
    color: "#94A3B8",
    fontWeight: "600",
  },
  deleteBtn: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FEF2F2",
  },
});
