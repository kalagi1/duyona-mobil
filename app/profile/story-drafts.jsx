import { CLOSE_FRIENDS } from "../src/theme/closeFriends";
import { storyDraftRepository } from "../../modules/stories/storage/drafts";
import StoryPage from '../../modules/stories/components/StoryPage';
import { STORY } from '../../modules/stories/theme';
import { MaterialIcons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { ActivityIndicator, Image, RefreshControl, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Alert } from "../src/lib/feedback/store";
import { useFocusEffect } from "../src/lib/safeNavigation";
import { EmptyState, SectionCard } from "./_settingsShared";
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
  const [loading,setLoading]=useState(true),[error,setError]=useState('');

  const loadDrafts = useCallback(async () => {
    setError('');
    try {
    const [legacy, modern] = await Promise.all([readStoryDrafts(), storyDraftRepository.list()]);
    const groupedModern = modern.filter((item, index, all) => !item.sequenceId || all.findIndex(d => d.sequenceId === item.sequenceId) === index).map(item => ({ ...item, title: item.sequenceId ? `${modern.filter(d => d.sequenceId === item.sequenceId).length} hikâyelik taslak` : item.title }));
    const items = [...groupedModern, ...legacy].sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
    setDrafts(Array.isArray(items) ? items : []);
    } catch { setError('Taslakların açılamadı. Kayıtların korunuyor; yeniden deneyebilirsin.'); }
    finally { setLoading(false); }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadDrafts();
    }, [loadDrafts])
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try { await loadDrafts(); } finally { setRefreshing(false); }
  }, [loadDrafts]);

  const refreshControl = useMemo(
    () => <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={STORY.brand} />,
    [onRefresh, refreshing]
  );

  const confirmDelete = useCallback((draftId) => {
    Alert.alert("Taslak Sil", "Silmek istediğine emin misin?", [
      { text: "Vazgeç", style: "cancel" },
      {
        text: "Sil",
        style: "destructive",
        onPress: async () => {
          try {
          const modern = await storyDraftRepository.list();
          const match = modern.find(item => item.id === draftId);
          if (match?.sequenceId) await storyDraftRepository.removeSequence(match.sequenceId);
          else await storyDraftRepository.remove(draftId);
          await deleteStoryDraft(draftId);
          await loadDrafts();
          } catch { Alert.alert("Taslak silinemedi", "Taslağın korunuyor. Yeniden deneyebilirsin."); }
        },
      },
    ]);
  }, [loadDrafts]);

  return (
    <StoryPage rightIcon="albums-outline" onRightPress={()=>router.push("/story/library")} title="Hikâye taslakları" heading="Kaldığın yerden devam et." description="Henüz paylaşmadığın anlar, düzenlemelerinle birlikte bu cihazda saklanır." refreshControl={refreshControl}>
      {loading ? <ActivityIndicator color={STORY.brand} accessibilityLabel="Taslaklar yükleniyor"/> : error ? <View><Text accessibilityRole="alert" style={styles.sub}>{error}</Text><TouchableOpacity accessibilityRole="button" onPress={loadDrafts} style={styles.retry}><Text style={styles.retryText}>Tekrar dene</Text></TouchableOpacity></View> : drafts.length === 0 ? (
        <EmptyState
          icon="auto-awesome-motion"
          title="Henüz kayıtlı story taslağın yok"
          text="Story oluştururken taslak olarak kaydet dediğinde burada listelenecek."
          containerStyle={{backgroundColor:STORY.panel,borderRadius:20}}
          titleStyle={{color:STORY.ink,fontWeight:'500'}}
          textStyle={{color:STORY.muted}}
        />
      ) : (
        drafts.map((draft) => {
          const previewUri = draft?.version === 2 ? (draft.media?.coverUri || draft.videoExport?.coverUri || draft.photoExport?.uri || (draft.media?.type === "image" ? draft.media.uri : null)) : Array.isArray(draft?.assets) ? draft.assets.find((item) => item?.uri)?.uri : null;
          const textCount = draft?.version===2 ? (draft.layers||[]).filter(layer=>layer.type==='text').length : Array.isArray(draft?.storyTexts) ? draft.storyTexts.length : 0;
          return (
            <SectionCard key={String(draft?.id)} style={styles.card}>
              <TouchableOpacity
                activeOpacity={0.88}
                style={styles.row}
                onPress={() =>
                  router.push({
                    pathname: draft?.version === 2 ? "/story/create" : "/post/create",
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
                      <MaterialIcons name="image" size={24} color={STORY.brand} />
                    </View>
                  )}
                </View>
                <View style={styles.meta}>
                  <Text style={styles.title} numberOfLines={1}>
                    {draft?.title || draft?.caption || "İsimsiz Story Taslağı"}
                  </Text>
                  <Text style={[styles.sub, (draft?.audience || draft?.storyAudience) === "close_friends" && { color: CLOSE_FRIENDS.primary }]} numberOfLines={2}>
                    {(draft?.audience||draft?.storyAudience) === "close_friends" ? "Yakın arkadaşlar" : "Hesap görünürlüğü"}
                    {"  •  "}
                    {textCount} metin
                  </Text>
                  <Text style={styles.date}>{formatDate(draft?.updatedAt)}</Text>
                </View>
                <TouchableOpacity
                  accessibilityRole="button" accessibilityLabel="Taslağı sil"
                  style={styles.deleteBtn}
                  onPress={event => {event.stopPropagation();confirmDelete(draft?.id);}}
                >
                  <MaterialIcons name="delete-outline" size={22} color="#EF4444" />
                </TouchableOpacity>
              </TouchableOpacity>
            </SectionCard>
          );
        })
      )}
      {!loading&&!error&&<TouchableOpacity accessibilityRole="button" onPress={()=>router.push('/story')} style={styles.retry}><Text style={styles.retryText}>Yeni hikâye oluştur</Text></TouchableOpacity>}
    </StoryPage>
  );
}

const styles = StyleSheet.create({
  retry:{minHeight:46,paddingHorizontal:22,paddingVertical:12,borderRadius:24,backgroundColor:STORY.brand,alignItems:'center',justifyContent:'center',marginTop:18},
  retryText:{color:'#fff',fontSize:14,fontWeight:'600'},
  card: {
    padding: 12,
    marginBottom: 12,
    backgroundColor: STORY.panel,
    borderColor: STORY.line,
    borderRadius: 16,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
  },
  previewWrap: {
    width: 54,
    height: 96,
    borderRadius: 3,
    overflow: "hidden",
    backgroundColor: STORY.soft,
  },
  preview: {
    width: "100%",
    height: "100%",
  },
  previewFallback: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: STORY.soft,
  },
  meta: {
    flex: 1,
    paddingHorizontal: 14,
    gap: 4,
  },
  title: {
    fontSize: 15,
    fontWeight: "600",
    color: STORY.ink,
  },
  sub: {
    fontSize: 12,
    color: STORY.muted,
    lineHeight: 18,
  },
  date: {
    fontSize: 12,
    color: STORY.muted,
    fontWeight: "600",
  },
  deleteBtn: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FEF2F2",
  },
});
