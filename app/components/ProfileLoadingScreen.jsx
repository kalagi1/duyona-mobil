import { AppBackButton } from "./AppHeader";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { ScrollView, StyleSheet, TouchableOpacity, View } from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";

function Placeholder({ width, height, radius = 5, style }) {
  return <View style={[styles.placeholder, { width, height, borderRadius: radius }, style]} />;
}

export default function ProfileLoadingScreen({ isOwnProfile = false }) {
  const insets = useSafeAreaInsets();
  return (
    <SafeAreaView style={styles.screen} edges={["left","right"]}>
      <ScrollView contentInsetAdjustmentBehavior="never" automaticallyAdjustContentInsets={false} showsVerticalScrollIndicator={false}>
        <View style={[styles.cover, { height: 138 + insets.top }]}>
          <View style={[styles.actions, { top: insets.top + 8 }]}>
            <AppBackButton onPress={() => router.canGoBack() ? router.back() : router.replace("/home")} />
            <View style={styles.row}>
              <Placeholder width={36} height={36} radius={18} />
              <Placeholder width={36} height={36} radius={18} />
            </View>
          </View>
        </View>
        <View accessible accessibilityLabel="Profil yükleniyor" accessibilityState={{ busy: true }}>
          <View style={styles.info}>
            <View style={styles.avatarRow}>
              <View style={styles.avatarShell}><Placeholder width={82} height={82} radius={41} /></View>
              {isOwnProfile && <Placeholder width={98} height={30} radius={15} />}
            </View>
            <View style={styles.name}><Placeholder width={155} height={18} /></View>
            <View style={styles.username}><Placeholder width={100} height={12} /></View>
            <View style={styles.bio}>
              <Placeholder width="92%" height={12} />
              <Placeholder width="68%" height={12} />
            </View>
            <View style={styles.stats}>
              {[70, 76, 64].map((width, index) => <Placeholder key={index} width={width} height={13} />)}
            </View>
          </View>
          {isOwnProfile ? (
            <View style={styles.shortcuts}>
              {[0, 1, 2, 3].map(key => <View key={key} style={styles.shortcut}>
                <Placeholder width={46} height={46} radius={16} />
                <Placeholder width={56} height={10} />
              </View>)}
            </View>
          ) : (
            <View style={styles.followRow}>
              <Placeholder height={36} radius={18} style={styles.flex} />
              <Placeholder height={36} radius={18} style={styles.flex} />
            </View>
          )}
          <View style={styles.tabs}>
            <View style={styles.activeTab}>
              <Placeholder width={24} height={24} />
              <Placeholder width={34} height={13} />
              <View style={styles.underline} />
            </View>
            {[0, 1, 2, 3, 4].map(key => <View key={key} style={styles.tab}><Placeholder width={24} height={24} /></View>)}
          </View>
          {[0, 1].map(key => <View key={key} style={styles.post}>
            <Placeholder width={42} height={42} radius={21} />
            <View style={styles.postBody}>
              <Placeholder width={120} height={14} />
              <Placeholder width={155} height={10} style={{ marginTop: 5 }} />
              <Placeholder width="94%" height={12} style={{ marginTop: 15 }} />
              <Placeholder width="72%" height={12} style={{ marginTop: 7 }} />
              <Placeholder width="100%" height={125} radius={12} style={{ marginTop: 12 }} />
              <View style={styles.postActions}>{[0, 1, 2, 3].map(item => <Placeholder key={item} width={24} height={20} />)}</View>
            </View>
          </View>)}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#FFFFFF" },
  placeholder: { backgroundColor: "#ECEEF1" },
  cover: { width: "100%", backgroundColor: "#E7E9ED" },
  actions: { position: "absolute", left: 16, right: 16, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  circle: { width: 36, height: 36, borderRadius: 18, backgroundColor: "rgba(255,255,255,0.94)", alignItems: "center", justifyContent: "center" },
  row: { flexDirection: "row", gap: 8 },
  info: { paddingHorizontal: 18, paddingBottom: 8 },
  avatarRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  avatarShell: { width: 92, height: 92, borderRadius: 46, marginTop: -34, borderWidth: 2, borderColor: "#EEF1F4", backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center" },
  name: { marginTop: 8, height: 23, justifyContent: "center" },
  username: { marginTop: 3, height: 15, justifyContent: "center" },
  bio: { marginTop: 7, gap: 7, paddingVertical: 3 },
  stats: { flexDirection: "row", gap: 16, marginTop: 10, paddingVertical: 4 },
  followRow: { marginHorizontal: 16, marginTop: 10, marginBottom: 2, flexDirection: "row", gap: 12 },
  flex: { flex: 1 },
  shortcuts: { flexDirection: "row", gap: 4, paddingHorizontal: 14, paddingTop: 16, paddingBottom: 18 },
  shortcut: { flex: 1, gap: 9, paddingVertical: 4, alignItems: "center" },
  tabs: { flexDirection: "row", height: 48, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: "#E5E7EB", overflow: "hidden" },
  tab: { paddingHorizontal: 12, justifyContent: "center" },
  activeTab: { paddingHorizontal: 12, flexDirection: "row", alignItems: "center", gap: 6 },
  underline: { position: "absolute", bottom: 0, left: 0, right: 0, height: 2.5, backgroundColor: "#D8B6AD" },
  post: { paddingHorizontal: 16, paddingTop: 12, flexDirection: "row", gap: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: "#E5E7EB" },
  postBody: { flex: 1 },
  postActions: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 12 },
});
