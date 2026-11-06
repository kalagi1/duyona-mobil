import AsyncStorage from "@react-native-async-storage/async-storage";
import { useMutation, useQuery } from "@tanstack/react-query";
import { getStoryControls, setStoryControls } from "../../modules/stories/viewer/safety";
import { MaterialIcons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { ScrollView, StyleSheet, Switch, Text, TouchableOpacity, View } from "react-native";
import { Alert } from "../src/lib/feedback/store";
import { SafeAreaView } from "react-native-safe-area-context";
import AppHeader from "../components/AppHeader";
import { useProfileQuery } from "../src/hooks/useAppQueries";
import { queryClient } from "../src/lib/queryClient";
import apiClient from "../src/lib/apiClient";
import { queryKeys } from "../src/services/queryOptions";
import { PRIMARY, SectionCard } from "./_settingsShared";
import { privateAccountValue } from "../src/lib/profilePrivacy";

const OPTIONS = ["herkes", "takipçiler", "kimse"];

export default function PrivacyScreen() {
  const [msgPermission, setMsgPermission] = useState("herkes");
  const [readReceipt, setReadReceipt] = useState(true);
  const [commentPermission, setCommentPermission] = useState("herkes");
  const [tagging, setTagging] = useState(true);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const { data: profile } = useProfileQuery();
  const ownerId = Number(profile?.id);
  const storyControlsKey = ["stories-v1", "controls", ownerId, ownerId];
  const storyControls = useQuery({
    queryKey: storyControlsKey,
    enabled: Number.isSafeInteger(ownerId) && ownerId > 0,
    queryFn: ({ signal }) => getStoryControls(ownerId, signal),
    retry: false,
  });
  const storyReplies = useMutation({
    mutationFn: ({ id, enabled }) => setStoryControls(id, { replies_disabled: !enabled }),
    onSuccess: (controls, { id }) => {
      queryClient.setQueryData(["stories-v1", "controls", id, id], controls);
      void queryClient.invalidateQueries({ queryKey: ["stories-v1", "feed", id] });
    },
    onError: () => Alert.alert("Hata", "Hikâye yanıt izni kaydedilemedi."),
  });
  const profilePrivate = privateAccountValue(profile?.is_private_account) === true;
  const privacyLoaded = privateAccountValue(profile?.is_private_account) !== null;

  useEffect(() => {
    const load = async () => {
      try {
        const raw = await AsyncStorage.getItem("@duyona_privacy");
        if (!raw) return;
        const parsed = JSON.parse(raw);
        if (typeof parsed?.msgPermission === "string") setMsgPermission(parsed.msgPermission);
        if (typeof parsed?.readReceipt === "boolean") setReadReceipt(parsed.readReceipt);
        if (typeof parsed?.commentPermission === "string") setCommentPermission(parsed.commentPermission);
        if (typeof parsed?.tagging === "boolean") setTagging(parsed.tagging);
      } catch {
        // ignore
      }
    };
    load();
  }, []);

  const persistLocal = async (patch) => {
    const next = { msgPermission, readReceipt, commentPermission, tagging, ...patch };
    await AsyncStorage.setItem("@duyona_privacy", JSON.stringify(next));
  };

  const togglePrivate = async (nextValue) => {
    if (savingRef.current || !privacyLoaded) return;
    savingRef.current = true;
    setSaving(true);
    try {
      await queryClient.cancelQueries({ queryKey: queryKeys.profile(), exact: true });
      const response = await apiClient.put("/profile", { is_private_account: nextValue });
      const savedValue = privateAccountValue(response?.data?.is_private_account);
      if (savedValue !== nextValue) throw new Error("Gizlilik tercihi sunucu tarafından doğrulanamadı.");
      queryClient.setQueryData(
        queryKeys.profile(),
        previous => ({ ...(profile || {}), ...(previous || {}), ...response.data, is_private_account: savedValue })
      );
      // Local storage and refetch failures cannot undo a successful server save.
      try {
        const rawUser = await AsyncStorage.getItem("user");
        const parsed = rawUser ? JSON.parse(rawUser) : {};
        await AsyncStorage.setItem("user", JSON.stringify({ ...parsed, is_private_account: savedValue }));
      } catch { /* The server and query cache remain authoritative. */ }
      queryClient.invalidateQueries({ queryKey: queryKeys.profile(), exact: true }).catch(() => {});
    } catch {
      Alert.alert("Hata", "Gizli hesap tercihi şu an kaydedilemedi. Lütfen tekrar dene.");
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={styles.screen} edges={["top"]}>
      <View style={styles.headerShell}>
        <AppHeader
          title="Gizlilik Tercihleri"
          subtitle="Hesabın üzerindeki kontrol"
          showBack
          onBackPress={() => router.back()}
          centerTitle={false}
          bordered
          backgroundColor="#FFFFFF"
          iconButtonStyle={styles.headerIconButton}
          titleStyle={styles.headerTitle}
          subtitleStyle={styles.headerSubtitle}
        />
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        <View style={styles.summaryRow}>
          <SectionCard style={styles.summaryCard}>
            <Text style={styles.summaryValue}>{privacyLoaded ? profilePrivate ? "Gizli" : "Açık" : "Yükleniyor"}</Text>
            <Text style={styles.summaryLabel}>Profil görünürlüğü</Text>
          </SectionCard>
          <SectionCard style={styles.summaryCard}>
            <Text style={styles.summaryValue}>{readReceipt ? "Açık" : "Kapalı"}</Text>
            <Text style={styles.summaryLabel}>Okundu bilgisi</Text>
          </SectionCard>
        </View>

        <SectionCard style={styles.rowCard}>
          <View style={styles.rowTop}>
            <View style={styles.iconWrap}>
              <MaterialIcons name="lock-outline" size={20} color={PRIMARY} />
            </View>
            <View style={styles.rowInfo}>
              <Text style={styles.rowTitle}>Gizli Hesap</Text>
              <Text style={styles.rowSub}>Sadece takipçilerin gönderilerini ve profilini görebilsin.</Text>
            </View>
            <Switch
              value={profilePrivate}
              onValueChange={togglePrivate}
              disabled={saving || !privacyLoaded}
              accessibilityLabel="Gizli Hesap"
              accessibilityState={{ busy: saving, disabled: saving || !privacyLoaded }}
              trackColor={{ false: "#E2E8F0", true: PRIMARY }}
              thumbColor="#FFFFFF"
              ios_backgroundColor="#E2E8F0"
            />
          </View>
        </SectionCard>

        {storyControls.data && <SectionCard style={styles.rowCard}>
          <View style={styles.rowTop}>
            <View style={styles.iconWrap}>
              <MaterialIcons name="chat-bubble-outline" size={20} color={PRIMARY} />
            </View>
            <View style={styles.rowInfo}>
              <Text style={styles.rowTitle}>Hikâye yanıtları</Text>
              <Text style={styles.rowSub}>Hikâyeni görebilen kişiler yanıt gönderebilsin.</Text>
            </View>
            <Switch
              accessibilityLabel="Hikâye yanıtları"
              value={!storyControls.data.replies_disabled}
              disabled={storyReplies.isPending}
              onValueChange={enabled => storyReplies.mutate({ id: ownerId, enabled })}
            />
          </View>
        </SectionCard>}

        <SectionCard style={styles.optionSection}>
          <Text style={styles.blockTitle}>Mesaj İzinleri</Text>
          <Text style={styles.blockSub}>Kimlerin sana doğrudan mesaj gönderebileceğini belirle.</Text>
          <View style={styles.chipRow}>
            {OPTIONS.map((option) => (
              <TouchableOpacity
                key={option}
                style={[styles.chip, msgPermission === option && styles.chipActive]}
                onPress={async () => {
                  setMsgPermission(option);
                  await persistLocal({ msgPermission: option });
                }}
              >
                <Text style={[styles.chipText, msgPermission === option && styles.chipTextActive]}>
                  {option.charAt(0).toLocaleUpperCase("tr-TR") + option.slice(1)}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </SectionCard>

        <SectionCard style={styles.rowCard}>
          <View style={styles.rowTop}>
            <View style={styles.iconWrap}>
              <MaterialIcons name="mark-chat-read" size={20} color={PRIMARY} />
            </View>
            <View style={styles.rowInfo}>
              <Text style={styles.rowTitle}>Okundu Bilgisi</Text>
              <Text style={styles.rowSub}>Mesajların okununca karşı taraf bunu görebilsin.</Text>
            </View>
            <Switch
              value={readReceipt}
              onValueChange={async (nextValue) => {
                setReadReceipt(nextValue);
                await persistLocal({ readReceipt: nextValue });
              }}
              trackColor={{ false: "#E2E8F0", true: PRIMARY }}
              thumbColor="#FFFFFF"
              ios_backgroundColor="#E2E8F0"
            />
          </View>
        </SectionCard>

        <SectionCard style={styles.optionSection}>
          <Text style={styles.blockTitle}>Yorum İzinleri</Text>
          <Text style={styles.blockSub}>Gönderilerine kimlerin yorum bırakabileceğini seç.</Text>
          <View style={styles.chipRow}>
            {OPTIONS.map((option) => (
              <TouchableOpacity
                key={option}
                style={[styles.chip, commentPermission === option && styles.chipActive]}
                onPress={async () => {
                  setCommentPermission(option);
                  await persistLocal({ commentPermission: option });
                }}
              >
                <Text style={[styles.chipText, commentPermission === option && styles.chipTextActive]}>
                  {option.charAt(0).toLocaleUpperCase("tr-TR") + option.slice(1)}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </SectionCard>

        <SectionCard style={styles.rowCard}>
          <View style={styles.rowTop}>
            <View style={styles.iconWrap}>
              <MaterialIcons name="alternate-email" size={20} color={PRIMARY} />
            </View>
            <View style={styles.rowInfo}>
              <Text style={styles.rowTitle}>Etiketleme</Text>
              <Text style={styles.rowSub}>Gönderilerde ve içeriklerde etiketlenmene izin ver.</Text>
            </View>
            <Switch
              value={tagging}
              onValueChange={async (nextValue) => {
                setTagging(nextValue);
                await persistLocal({ tagging: nextValue });
              }}
              trackColor={{ false: "#E2E8F0", true: PRIMARY }}
              thumbColor="#FFFFFF"
              ios_backgroundColor="#E2E8F0"
            />
          </View>
        </SectionCard>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: "#FFFFFF",
  },
  headerShell: {
    backgroundColor: "#FFFFFF",
    paddingTop: 8,
    paddingBottom: 0,
  },
  headerIconButton: {
    borderColor: "#DCE2EA",
    backgroundColor: "#FFFFFF",
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: "800",
    color: "#121826",
  },
  headerSubtitle: {
    fontSize: 12,
    color: "#8A94A6",
    marginTop: 2,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 36,
    gap: 14,
  },
  summaryRow: {
    flexDirection: "row",
    gap: 12,
  },
  summaryCard: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 16,
  },
  summaryValue: {
    fontSize: 20,
    fontWeight: "900",
    color: "#111827",
  },
  summaryLabel: {
    marginTop: 4,
    fontSize: 12,
    fontWeight: "700",
    color: "#7C8798",
    textAlign: "center",
  },
  rowCard: {
    padding: 16,
  },
  rowTop: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
  },
  iconWrap: {
    width: 44,
    height: 44,
    borderRadius: 16,
    backgroundColor: `${PRIMARY}12`,
    alignItems: "center",
    justifyContent: "center",
  },
  rowInfo: {
    flex: 1,
  },
  rowTitle: {
    fontSize: 14,
    fontWeight: "800",
    color: "#0F172A",
  },
  rowSub: {
    marginTop: 4,
    fontSize: 12,
    color: "#64748B",
    lineHeight: 18,
  },
  optionSection: {
    padding: 16,
  },
  blockTitle: {
    fontSize: 14,
    fontWeight: "800",
    color: "#0F172A",
  },
  blockSub: {
    marginTop: 4,
    fontSize: 12,
    lineHeight: 18,
    color: "#64748B",
    marginBottom: 12,
  },
  chipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 14,
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  chipActive: {
    backgroundColor: "#000000",
    borderColor: "#000000",
  },
  chipText: {
    color: "#64748B",
    fontSize: 13,
    fontWeight: "700",
  },
  chipTextActive: {
    color: "#FFFFFF",
  },
});
