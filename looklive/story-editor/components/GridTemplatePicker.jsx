import React, { memo } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import Ionicons from "react-native-vector-icons/Ionicons";

function GridTemplatePreview({ template, active }) {
  const slots = Array.isArray(template?.slots) ? template.slots : [];
  return (
    <View style={[styles.previewBox, active && styles.previewBoxActive]}>
      {slots.map((slot, index) => (
        <View
          key={`${template.id}-${index}`}
          style={[
            styles.previewSlot,
            {
              left: `${slot.x * 100}%`,
              top: `${slot.y * 100}%`,
              width: `${slot.w * 100}%`,
              height: `${slot.h * 100}%`,
            },
          ]}
        />
      ))}
    </View>
  );
}

function GridTemplatePicker({ templates = [], activeTemplateId, onSelectTemplate }) {
  if (!templates.length) return null;

  return (
    <View style={styles.wrap}>
      <View style={styles.headerRow}>
        <View style={styles.headerPill}>
          <Ionicons name="grid-outline" size={13} color="#FFFFFF" />
          <Text style={styles.headerText}>Layout</Text>
        </View>
        <Text style={styles.helperText}>Uzun bas, sonra diğer kutuya dokunarak yer değiştir</Text>
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}
      >
        {templates.map((template) => {
          const active = String(template.id) === String(activeTemplateId);
          return (
            <Pressable
              key={template.id}
              onPress={() => onSelectTemplate?.(template.id)}
              style={[styles.card, active && styles.cardActive]}
            >
              <GridTemplatePreview template={template} active={active} />
              <Text style={[styles.cardText, active && styles.cardTextActive]}>
                {template.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.10)",
    backgroundColor: "rgba(7,12,18,0.86)",
    paddingHorizontal: 10,
    paddingVertical: 10,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 10,
  },
  headerPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  headerText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "800",
  },
  helperText: {
    flex: 1,
    marginLeft: 10,
    color: "rgba(255,255,255,0.58)",
    fontSize: 10,
    textAlign: "right",
  },
  row: {
    gap: 10,
    paddingRight: 8,
  },
  card: {
    width: 72,
    alignItems: "center",
    gap: 7,
  },
  cardActive: {
    transform: [{ scale: 1.02 }],
  },
  previewBox: {
    width: 72,
    height: 92,
    borderRadius: 16,
    overflow: "hidden",
    backgroundColor: "rgba(255,255,255,0.08)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.08)",
  },
  previewBoxActive: {
    borderColor: "rgba(255,255,255,0.72)",
    backgroundColor: "rgba(255,255,255,0.12)",
  },
  previewSlot: {
    position: "absolute",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.18)",
    backgroundColor: "rgba(255,255,255,0.18)",
  },
  cardText: {
    color: "rgba(255,255,255,0.7)",
    fontSize: 11,
    fontWeight: "700",
  },
  cardTextActive: {
    color: "#FFFFFF",
  },
});

export default memo(GridTemplatePicker);

