import { useEffect, useRef } from "react";
import { Animated, Image, PanResponder, Pressable, StyleSheet, Text, View } from "react-native";
import { ROOM_COLORS } from "../src/theme/roomAppearance";

const duyonaLogo = require("../../assets/images/duyona-logo.png");

export default function InfoCard({ visible, onHide, title, actionLabel, onAction, avatarUri, compactAvatarSource, hideAccent = false }) {
  const slideAnim = useRef(new Animated.Value(-140)).current;
  const dragY = useRef(new Animated.Value(0)).current;
  const content = typeof title === "string" ? title : String(title || "");

  const dismissCard = () => {
    Animated.parallel([
      Animated.timing(slideAnim, {
        toValue: -140,
        duration: 220,
        useNativeDriver: true,
      }),
      Animated.timing(dragY, {
        toValue: 0,
        duration: 220,
        useNativeDriver: true,
      }),
    ]).start(() => onHide?.());
  };

  const panResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, gestureState) => Math.abs(gestureState.dy) > 6,
      onPanResponderMove: (_, gestureState) => {
        dragY.setValue(Math.min(0, gestureState.dy));
      },
      onPanResponderRelease: (_, gestureState) => {
        if (gestureState.dy < -26) {
          dismissCard();
          return;
        }
        Animated.spring(dragY, {
          toValue: 0,
          damping: 18,
          stiffness: 180,
          mass: 0.8,
          useNativeDriver: true,
        }).start();
      },
      onPanResponderTerminate: () => {
        Animated.spring(dragY, {
          toValue: 0,
          damping: 18,
          stiffness: 180,
          mass: 0.8,
          useNativeDriver: true,
        }).start();
      },
    })
  ).current;

  useEffect(() => {
    if (!visible) return;

    dragY.setValue(0);

    Animated.spring(slideAnim, {
      toValue: 0,
      damping: 18,
      stiffness: 180,
      mass: 0.9,
      useNativeDriver: true,
    }).start();

    const timer = setTimeout(() => {
      dismissCard();
    }, 3200);

    return () => clearTimeout(timer);
  }, [dragY, onHide, slideAnim, visible]);

  if (!visible) return null;

  return (
    <Animated.View
      {...panResponder.panHandlers}
      style={[
        styles.wrap,
        { transform: [{ translateY: slideAnim }, { translateY: dragY }] },
      ]}
    >
      <View style={styles.card}>
        {!hideAccent ? (
          <View style={[styles.accent, compactAvatarSource && styles.compactAccent]}>
            {compactAvatarSource ? (
              <Image source={compactAvatarSource} style={styles.compactAvatar} resizeMode="contain" />
            ) : avatarUri ? (
              <Image source={{ uri: avatarUri }} style={styles.avatarImage} resizeMode="cover" />
            ) : (
              <Image source={duyonaLogo} style={styles.accentLogo} resizeMode="contain" />
            )}
          </View>
        ) : null}
        <View style={styles.textWrap}>
          <View style={styles.eyebrowRow}>
            <View style={styles.pill}>
              <Text style={styles.pillText}>DUYONA</Text>
            </View>
            <Text style={styles.title}>Bildirim</Text>
          </View>
          <Text style={styles.message} numberOfLines={2}>
            {content}
          </Text>
        </View>
        {actionLabel ? (
          <Pressable style={styles.actionBtn} onPress={onAction}>
            <Text style={styles.actionText}>{actionLabel}</Text>
          </Pressable>
        ) : null}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: "absolute",
    top: 14,
    left: 14,
    right: 14,
    zIndex: 9999,
    elevation: 12,
  },
  card: {
    backgroundColor: "#FFF8F6",
    borderRadius: 22,
    borderWidth: 1,
    borderColor: "#F4D8D0",
    paddingVertical: 14,
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
    shadowColor: "#7A2E1C",
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.14,
    shadowRadius: 20,
  },
  accent: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: "#fff",
    marginRight: 12,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#F1D4CC",
  },
  accentLogo: {
    width: 26,
    height: 26,
  },
  compactAccent: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: ROOM_COLORS.joinRequestAvatar,
    borderColor: ROOM_COLORS.joinRequestAvatar,
  },
  compactAvatar: {
    width: 23,
    height: 23,
  },
  avatarImage: {
    width: "100%",
    height: "100%",
    borderRadius: 21,
  },
  textWrap: {
    flex: 1,
  },
  actionBtn: {
    marginLeft: 12,
    borderRadius: 999,
    backgroundColor: "#F3E2DC",
    paddingHorizontal: 12,
    paddingVertical: 9,
    alignItems: "center",
    justifyContent: "center",
  },
  actionText: {
    color: "#A34A38",
    fontSize: 12,
    fontWeight: "800",
  },
  eyebrowRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 6,
  },
  pill: {
    borderRadius: 999,
    backgroundColor: "#F8E5DF",
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  pillText: {
    color: "#A34A38",
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.6,
  },
  title: {
    color: "#7A3B2F",
    fontSize: 13,
    fontWeight: "800",
  },
  message: {
    color: "#1F2937",
    fontSize: 14,
    lineHeight: 20,
    fontWeight: "600",
  },
});
