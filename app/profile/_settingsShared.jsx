import { SETTINGS } from "../src/theme/settings";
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
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";

export const PRIMARY = SETTINGS.primary;
export const BG = SETTINGS.background;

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
  const insets = useSafeAreaInsets();
  const body = (
    <>
      <SafeAreaView edges={["top", "left", "right"]} style={styles.safeTop}>
        <AppHeader
          title={title}
          showBack
          onBackPress={() => router.back()}
          bordered={false}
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
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          contentContainerStyle={[styles.scrollContent, padded && styles.paddedContent, { paddingBottom: Math.max(insets.bottom, 20) + 24 }]}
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
      fieldStyle={SETTINGS.searchField}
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
  title: SETTINGS.heading,
  sub: SETTINGS.body,
  label: { ...SETTINGS.label, marginBottom: 8 },
  input: {
    height: 52,
    borderRadius: SETTINGS.radius,
    borderWidth: 1,
    borderColor: SETTINGS.border,
    backgroundColor: "#fff",
    paddingHorizontal: 16,
    color: SETTINGS.text,
    fontSize: 15,
  },
  textarea: {
    minHeight: 120,
    paddingVertical: 16,
    textAlignVertical: "top",
  },
  button: {
    height: 54,
    borderRadius: SETTINGS.radius,
    backgroundColor: SETTINGS.text,
    alignItems: "center",
    justifyContent: "center",
  },
  buttonText: { color: "#fff", fontSize: 15, fontWeight: "600" },
  secondaryButton: {
    height: 48,
    borderRadius: SETTINGS.radius,
    borderWidth: 1,
    borderColor: SETTINGS.border,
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
    borderColor: SETTINGS.border,
    backgroundColor: "#FFFFFF",
  },
  scrollContent: { paddingBottom: 40 },
  flexBody: { flex: 1 },
  paddedContent: SETTINGS.content,
  card: SETTINGS.card,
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
  emptyTitle: { marginTop: 14, fontSize: 17, fontWeight: "600", color: SETTINGS.text, textAlign: "center" , ...EMPTY_TITLE },
  emptyText: { marginTop: 8, fontSize: 13, color: SETTINGS.textSoft, textAlign: "center", lineHeight: 21 , ...EMPTY_DESCRIPTION },
});
