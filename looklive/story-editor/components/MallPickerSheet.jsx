import React, { memo, useEffect, useMemo, useState } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import Ionicons from "react-native-vector-icons/Ionicons";

import { useTheme } from "../../../../contexts/ThemeContext";
import Image from "../../../../components/ui/AppImage";

const getDistanceKm = (mall) => {
  const value = Number(mall?.distance_km ?? mall?.distanceKm ?? mall?._distance);
  return Number.isFinite(value) ? value : Number.POSITIVE_INFINITY;
};

function MallPickerSheet({
  visible,
  malls,
  selectedMallId,
  loading,
  onClose,
  onSelectMall,
  onClearSelection,
  clearLabel = "Seçimi Temizle",
  query: controlledQuery,
  onChangeQuery,
}) {
  const theme = useTheme();
  const [internalQuery, setInternalQuery] = useState("");
  const query = controlledQuery != null ? controlledQuery : internalQuery;
  const setQuery = onChangeQuery || setInternalQuery;
  const normalizedMalls = useMemo(
    () =>
      (malls || [])
        .map((mall) => ({
          ...mall,
          displayName: mall?.business_name || mall?.name || "AVM",
          displayCity:
            mall?.city ||
            mall?.location?.city?.name ||
            mall?.location?.city_name ||
            "",
          displayLogo:
            mall?.logo ||
            mall?.logo_url ||
            mall?.avatar_url ||
            mall?.avatar?.url ||
            mall?.user?.avatar?.url ||
            mall?.user?.avatar_url ||
            mall?.image_url ||
            mall?.image ||
            mall?.cover?.url ||
            mall?.cover_url ||
            null,
          displayDistanceKm: getDistanceKm(mall),
        }))
        .sort((a, b) => {
          const byDistance = a.displayDistanceKm - b.displayDistanceKm;
          if (Number.isFinite(byDistance) && byDistance !== 0) return byDistance;
          return String(a.displayName).localeCompare(String(b.displayName), "tr");
        }),
    [malls]
  );

  useEffect(() => {
    if (visible) return;
    setQuery("");
  }, [setQuery, visible]);

  const filtered = useMemo(() => {
    const safeQuery = String(query || "").trim().toLowerCase();
    if (!safeQuery) return normalizedMalls;
    return normalizedMalls.filter((mall) => {
      const haystack = [
        mall?.displayName,
        mall?.displayCity,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(safeQuery);
    });
  }, [normalizedMalls, query]);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          keyboardVerticalOffset={Platform.OS === "ios" ? 10 : 0}
          style={styles.keyboardShell}
        >
          <View
            style={[
              styles.sheet,
              {
                backgroundColor: theme.isDark ? "#0F141B" : "#FFFFFF",
                borderColor: theme.isDark ? "rgba(255,255,255,0.08)" : "#E5E7EB",
              },
            ]}
          >
            <View style={styles.handle} />
            <View style={styles.header}>
              <Text style={[styles.title, { color: theme.colors.text }]}>AVM Seç</Text>
              <View style={styles.headerActions}>
                {selectedMallId && onClearSelection ? (
                  <Pressable onPress={onClearSelection} hitSlop={10} style={styles.clearBtn}>
                    <Text style={[styles.clearText, { color: theme.colors.primary }]}>
                      {clearLabel}
                    </Text>
                  </Pressable>
                ) : null}
                <Pressable onPress={onClose} hitSlop={10} style={styles.closeBtn}>
                  <Ionicons name="close" size={22} color={theme.colors.text} />
                </Pressable>
              </View>
            </View>

            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="AVM ara"
              placeholderTextColor={theme.isDark ? "rgba(255,255,255,0.34)" : "#98A2B3"}
              style={[
                styles.searchInput,
                {
                  color: theme.colors.text,
                  backgroundColor: theme.isDark ? "#090D12" : "#F9FAFB",
                  borderColor: theme.isDark ? "rgba(255,255,255,0.08)" : "#E5E7EB",
                },
              ]}
            />

            <ScrollView
              style={styles.list}
              contentContainerStyle={styles.listContent}
              keyboardShouldPersistTaps="always"
              keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "on-drag"}
              showsVerticalScrollIndicator={false}
            >
              {filtered.map((mall) => {
                const selected = String(selectedMallId || "") === String(mall?.id || "");
                return (
                  <Pressable
                    key={mall.id}
                    onPress={() => {
                      onSelectMall?.(mall);
                      setQuery("");
                    }}
                    style={[
                      styles.mallRow,
                      {
                        backgroundColor: selected
                          ? theme.isDark
                            ? "rgba(255,255,255,0.10)"
                            : "#F3F4F6"
                          : "transparent",
                        borderColor: theme.isDark ? "rgba(255,255,255,0.08)" : "#E5E7EB",
                      },
                    ]}
                  >
                    <View
                      style={[
                        styles.mallLogoWrap,
                        {
                          backgroundColor: theme.isDark ? "#090D12" : "#F3F4F6",
                          borderColor: theme.isDark ? "rgba(255,255,255,0.08)" : "#E5E7EB",
                        },
                      ]}
                    >
                      {mall?.displayLogo ? (
                        <Image source={{ uri: mall.displayLogo }} style={styles.mallLogo} />
                      ) : (
                        <Ionicons
                          name="business-outline"
                          size={18}
                          color={theme.isDark ? "rgba(255,255,255,0.72)" : "#667085"}
                        />
                      )}
                    </View>
                    <View style={styles.mallInfo}>
                      <Text style={[styles.mallName, { color: theme.colors.text }]} numberOfLines={1}>
                        {mall?.displayName || "AVM"}
                      </Text>
                      {mall?.displayCity || Number.isFinite(mall?.displayDistanceKm) ? (
                        <Text style={[styles.mallMeta, { color: theme.colors.subText }]} numberOfLines={1}>
                          {[
                            Number.isFinite(mall?.displayDistanceKm)
                              ? `${mall.displayDistanceKm.toFixed(1)} km`
                              : null,
                            mall.displayCity,
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </Text>
                      ) : null}
                    </View>
                    {selected ? <Ionicons name="checkmark-circle" size={20} color="#F59E0B" /> : null}
                  </Pressable>
                );
              })}

              {!filtered.length ? (
                <View style={styles.emptyState}>
                  <Text style={[styles.emptyText, { color: theme.colors.subText }]}>
                    {loading ? "AVM'ler yükleniyor..." : "Aramana uygun AVM bulunamadı."}
                  </Text>
                </View>
              ) : null}
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.42)",
    justifyContent: "flex-end",
  },
  keyboardShell: {
    flex: 1,
    justifyContent: "flex-end",
  },
  sheet: {
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    borderWidth: 1,
    paddingTop: 10,
    paddingHorizontal: 18,
    paddingBottom: 18,
    maxHeight: "74%",
  },
  handle: {
    width: 46,
    height: 5,
    borderRadius: 999,
    backgroundColor: "rgba(152,162,179,0.42)",
    alignSelf: "center",
    marginBottom: 14,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  headerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  title: {
    fontSize: 20,
    fontWeight: "800",
  },
  clearBtn: {
    minHeight: 30,
    justifyContent: "center",
  },
  clearText: {
    fontSize: 13,
    fontWeight: "700",
  },
  closeBtn: {
    width: 34,
    height: 34,
    alignItems: "center",
    justifyContent: "center",
  },
  searchInput: {
    minHeight: 48,
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 14,
    fontSize: 15,
  },
  list: {
    marginTop: 14,
  },
  listContent: {
    gap: 10,
    paddingBottom: 12,
  },
  mallRow: {
    minHeight: 60,
    borderRadius: 18,
    borderWidth: 1,
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  mallLogoWrap: {
    width: 42,
    height: 42,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  mallLogo: {
    width: "100%",
    height: "100%",
  },
  mallInfo: {
    flex: 1,
    gap: 4,
  },
  mallName: {
    fontSize: 15,
    fontWeight: "800",
  },
  mallMeta: {
    fontSize: 12,
    fontWeight: "600",
  },
  emptyState: {
    paddingVertical: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyText: {
    fontSize: 14,
    fontWeight: "600",
  },
});

export default memo(MallPickerSheet);
