import React, { useEffect, useRef } from "react";
import { View, Text, StyleSheet, Animated } from "react-native";
import Ionicons from "react-native-vector-icons/Ionicons";

export default function DeleteDropZone({ visible, active }) {
  const scale = useRef(new Animated.Value(0.9)).current;
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) {
      Animated.timing(opacity, {
        toValue: 1,
        duration: 150,
        useNativeDriver: true,
      }).start();
    } else {
      Animated.timing(opacity, {
        toValue: 0,
        duration: 150,
        useNativeDriver: true,
      }).start();
    }
  }, [visible]);

  useEffect(() => {
    Animated.spring(scale, {
      toValue: active ? 1.25 : 0.95,
      friction: 5,
      tension: 120,
      useNativeDriver: true,
    }).start();
  }, [active]);

  if (!visible) return null;

  return (
    <Animated.View
      style={[
        styles.container,
        {
          opacity,
          transform: [{ scale }],
          backgroundColor: active
            ? "#ff1a1a"
            : "rgba(255,0,0,0.7)",
        },
      ]}
    >
      <Ionicons name="trash" size={28} color="#fff" />
      <Text style={styles.text}>Silmek için bırak</Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: "absolute",
    bottom: 30,
    alignSelf: "center",
    width: 200,
    height: 60,
    borderRadius: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    zIndex: 100,
  },

  text: {
    color: "#fff",
    fontWeight: "600",
    fontSize: 15,
  },
});
