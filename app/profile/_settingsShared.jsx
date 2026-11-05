import { EMPTY_LAYOUT, EMPTY_TITLE, EMPTY_DESCRIPTION } from "../src/theme/emptyState";
import { MaterialIcons } from "@expo/vector-icons";
import { router } from "expo-router";
import SearchInput from "../components/SearchInput";
import AppHeader from "../components/AppHeader";
import {
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

export const PRIMARY = "#A34A38";
export const BG = "#F8FAFC";

export function SettingsPage({
  title,
  children,
  scroll = true,
  padded = true,
  refreshControl,
  rightIcon,
  onRightPress,
  rightContent,
  rightContentPill,
}) {
  const body = (
    <>
      <SafeAreaView edges={["top"]} style={styles.safeTop}>
        <AppHeader
          title={title}
          showBack
          onBackPress={() => router.back()}
          bordered
          backgroundColor={BG}
          iconButtonStyle={styles.headerIconButton}
          rightIcon={rightIcon}
          onRightPress={onRightPress}
          rightContent={rightContent}
          rightContentPill={rightContentPill}
        />
      </SafeAreaView>
      {scroll ? (
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[styles.scrollContent, padded && styles.paddedContent]}
          refreshControl={refreshControl}
        >
          {children}
        </ScrollView>
      ) : (
        <View style={[styles.flexBody, padded && styles.paddedContent]}>{children}</View>
      )}
    </>
  );

  return <View style={styles.screen}>{body}</View>;
}

export function SectionCard({ children, style }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function SearchField({ value, onChangeText, placeholder = "Ara..." }) {
  return (
    <SearchInput
      value={value}
      onChangeText={onChangeText}
      placeholder={placeholder}
      containerStyle={styles.searchWrap}
    />
  );
}

export function EmptyState({
  icon = "inbox",
  title,
  text,
  containerStyle,
  iconWrapStyle,
  titleStyle,
  textStyle,
}) {
  return (
    <View style={[styles.emptyWrap, containerStyle]}>
      <View style={[styles.emptyIconWrap, iconWrapStyle]}>
        <MaterialIcons name={icon} size={28} color={PRIMARY} />
      </View>
      <Text style={[styles.emptyTitle, titleStyle]}>{title}</Text>
      {text ? <Text style={[styles.emptyText, textStyle]}>{text}</Text> : null}
    </View>
  );
}

export function PlaceholderFeature({ title, description, icon = "auto-awesome" }) {
  return (
    <SettingsPage title={title}>
      <SectionCard style={{ padding: 20, alignItems: "center" }}>
        <View style={styles.emptyIconWrap}>
          <MaterialIcons name={icon} size={28} color={PRIMARY} />
        </View>
        <Text style={[styles.emptyTitle, { marginTop: 12 }]}>{title}</Text>
        <Text style={styles.emptyText}>{description}</Text>
      </SectionCard>
    </SettingsPage>
  );
}

export const sharedStyles = StyleSheet.create({
  title: { fontSize: 19, fontWeight: "800", color: "#0F172A" },
  sub: { fontSize: 13, color: "#64748B", lineHeight: 20 },
  label: { fontSize: 13, fontWeight: "700", color: "#334155", marginBottom: 8 },
  input: {
    height: 52,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    backgroundColor: "#fff",
    paddingHorizontal: 16,
    color: "#0F172A",
    fontSize: 15,
  },
  textarea: {
    minHeight: 120,
    paddingVertical: 16,
    textAlignVertical: "top",
  },
  button: {
    height: 54,
    borderRadius: 18,
    backgroundColor: PRIMARY,
    alignItems: "center",
    justifyContent: "center",
  },
  buttonText: { color: "#fff", fontSize: 15, fontWeight: "800" },
  secondaryButton: {
    height: 48,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#fff",
  },
  secondaryButtonText: { color: "#475569", fontSize: 14, fontWeight: "700" },
});

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: BG },
  safeTop: { backgroundColor: BG },
  headerIconButton: {
    borderColor: "#E2E8F0",
    backgroundColor: "#FFFFFF",
  },
  scrollContent: { paddingBottom: 40 },
  flexBody: { flex: 1 },
  paddedContent: { paddingHorizontal: 16, paddingTop: 16 },
  card: {
    backgroundColor: "#fff",
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#EEF2F7",
    padding: 16,
    shadowColor: "#0F172A",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.04,
    shadowRadius: 18,
    elevation: 2,
  },
  searchWrap: { marginBottom: 16 },
  emptyWrap: { alignItems: "center", paddingHorizontal: 20, paddingVertical: 40 , ...EMPTY_LAYOUT },
  emptyIconWrap: {
    width: 64,
    height: 64,
    borderRadius: 22,
    backgroundColor: `${PRIMARY}14`,
    alignItems: "center",
    justifyContent: "center",
   ...EMPTY_LAYOUT },
  emptyTitle: { marginTop: 14, fontSize: 17, fontWeight: "800", color: "#0F172A", textAlign: "center" , ...EMPTY_TITLE },
  emptyText: { marginTop: 8, fontSize: 13, color: "#64748B", textAlign: "center", lineHeight: 21 , ...EMPTY_DESCRIPTION },
});
