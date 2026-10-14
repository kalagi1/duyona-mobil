import React, { memo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import Ionicons from "react-native-vector-icons/Ionicons";

const FILTERS = [
  { key: "normal", label: "Normal" },
  { key: "warm", label: "Warm" },
  { key: "cool", label: "Cool" },
  { key: "mono", label: "Mono" },
  { key: "vintage", label: "Vintage" },
  { key: "bright", label: "Bright" },
  { key: "soft", label: "Soft" },
];

function StoryBottomActions({
  uiMode,
  activeFilter,
  onSelectFilter,
  drawColor,
  bottomOffset = 28,
  inline = false,
  onSelectDrawColor,
  onOpenDrawColorPicker,
  onUndoDraw,
  onClearDraw,
  onDoneDraw,
}) {
  const [drawPager, setDrawPager] = useState({
    page: 0,
    pageCount: 1,
  });

  if (uiMode === "drawing") {
    const colors = [
      "#FFFFFF",
      "#F8FAFC",
      "#D1D5DB",
      "#94A3B8",
      "#111827",
      "#000000",
      "#0A84FF",
      "#38BDF8",
      "#22D3EE",
      "#06B6D4",
      "#8B5CF6",
      "#A855F7",
      "#6366F1",
      "#EC4899",
      "#F472B6",
      "#FF453A",
      "#FB7185",
      "#F97316",
      "#FB923C",
      "#FFD60A",
      "#FACC15",
      "#84CC16",
      "#30D158",
      "#22C55E",
      "#14B8A6",
      "#10B981",
      "#7C3AED",
      "#C084FC",
    ];
    const loopColors = [...colors, ...colors, ...colors];
    const pagerDots = Array.from(
      { length: Math.max(1, drawPager.pageCount) },
      (_, index) => index
    );
    return (
      <View
        style={[
          styles.wrap,
          inline ? styles.inlineWrap : styles.drawFullWidthWrap,
          {
            backgroundColor: "rgba(7,12,18,0.88)",
            borderColor: "rgba(255,255,255,0.10)",
            bottom: inline ? undefined : bottomOffset,
          },
        ]}
      >
        <View style={styles.drawRailBlock}>
          <View style={styles.drawRailRow}>
            <Pressable
              onPress={onOpenDrawColorPicker}
              style={[
                styles.drawPickerButton,
                { backgroundColor: drawColor || "#FFFFFF" },
              ]}
            >
              <Ionicons
                name="pencil"
                size={14}
                color={drawColor === "#FFFFFF" || drawColor === "#F8FAFC" ? "#111827" : "#FFFFFF"}
              />
            </Pressable>
            <ScrollView
              horizontal
              pagingEnabled={false}
              showsHorizontalScrollIndicator={false}
              scrollEventThrottle={16}
              style={styles.drawColorsScroller}
              contentContainerStyle={styles.drawColorsRail}
              onLayout={(event) => {
                const width = Number(event?.nativeEvent?.layout?.width || 0);
                if (!width) return;
                const estimatedContentWidth = loopColors.length * 33;
                const nextPageCount = Math.max(1, Math.ceil(estimatedContentWidth / width));
                setDrawPager((current) =>
                  current.pageCount === nextPageCount ? current : { ...current, pageCount: nextPageCount }
                );
              }}
              onScroll={(event) => {
                const offsetX = Number(event?.nativeEvent?.contentOffset?.x || 0);
                const visibleWidth = Number(event?.nativeEvent?.layoutMeasurement?.width || 1);
                const contentWidth = Number(event?.nativeEvent?.contentSize?.width || 1);
                const nextPageCount = Math.max(1, Math.ceil(contentWidth / Math.max(1, visibleWidth)));
                const nextPage = Math.max(
                  0,
                  Math.min(nextPageCount - 1, Math.round(offsetX / Math.max(1, visibleWidth)))
                );
                setDrawPager((current) => {
                  if (current.page === nextPage && current.pageCount === nextPageCount) {
                    return current;
                  }
                  return {
                    page: nextPage,
                    pageCount: nextPageCount,
                  };
                });
              }}
            >
              {loopColors.map((item, index) => {
                const active = drawColor === item;
                return (
                  <Pressable
                    key={`${item}-${index}`}
                    onPress={() => onSelectDrawColor?.(item)}
                    style={[
                      styles.drawColorChip,
                      { backgroundColor: item, opacity: active ? 1 : 0.92 },
                    ]}
                  >
                    {active ? <View style={styles.drawColorChipActiveRing} /> : null}
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
          <View style={styles.drawPagerDots}>
            {pagerDots.map((item) => {
              const active = item === drawPager.page;
              return (
                <View
                  key={`dot-${item}`}
                  style={[styles.drawPagerDot, active && styles.drawPagerDotActive]}
                />
              );
            })}
          </View>
        </View>
      </View>
    );
  }
  if (uiMode === "filter") {
    return (
      <View
        style={[
          styles.wrap,
          inline ? styles.inlineWrap : { bottom: bottomOffset },
          {
            backgroundColor: "rgba(7,12,18,0.82)",
            borderColor: "rgba(255,255,255,0.10)",
          },
        ]}
      >
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterRail}
        >
          {FILTERS.map((item) => {
            const active = activeFilter === item.key;
            return (
              <Pressable
                key={item.key}
                onPress={() => onSelectFilter(item.key)}
                style={[styles.filterChip, active && styles.filterChipActive]}
              >
                <Text style={[styles.filterChipText, active && styles.filterChipTextActive]}>
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>
    );
  }
  return null;
}

const styles = StyleSheet.create({
  wrap: {
    position: "absolute",
    left: 14,
    right: 86,
    borderRadius: 18,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  inlineWrap: {
    position: "relative",
    left: undefined,
    right: undefined,
    bottom: undefined,
    flex: 1,
    minHeight: 56,
    marginRight: 0,
    paddingHorizontal: 8,
    paddingVertical: 8,
  },
  drawFullWidthWrap: {
    left: 14,
    right: 14,
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 8,
  },
  drawRailBlock: {
    gap: 8,
  },
  drawRailRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  filterRail: {
    gap: 8,
    paddingRight: 6,
  },
  filterChip: {
    minHeight: 40,
    borderRadius: 999,
    paddingHorizontal: 14,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.08)",
  },
  filterChipActive: {
    backgroundColor: "#FFFFFF",
  },
  filterChipText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  filterChipTextActive: {
    color: "#111827",
  },
  drawColorsRail: {
    gap: 9,
    paddingRight: 18,
    paddingVertical: 2,
    alignItems: "center",
  },
  drawColorsScroller: {
    flex: 1,
  },
  drawPickerButton: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  drawColorChip: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  drawColorChipActiveRing: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: "#FFFFFF",
  },
  drawPagerDots: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
  },
  drawPagerDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: "rgba(255,255,255,0.26)",
  },
  drawPagerDotActive: {
    width: 14,
    borderRadius: 999,
    backgroundColor: "#FFFFFF",
  },
});

export default memo(StoryBottomActions);
