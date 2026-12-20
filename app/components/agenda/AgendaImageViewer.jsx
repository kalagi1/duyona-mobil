import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import { Modal, StatusBar, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import MediaZoomView from "../media/MediaZoomView";

// Gundem gorseline dokununca tam ekran acilir: yakinlastirilir, birden cok gorselde yana kaydirilir.
export default function AgendaImageViewer({ images, startIndex = 0, onClose }) {
  const insets = useSafeAreaInsets();
  const [index, setIndex] = useState(startIndex);
  const count = images.length;
  const current = images[Math.max(0, Math.min(index, count - 1))];
  if (!current) return null;
  const go = step => setIndex(i => Math.max(0, Math.min(count - 1, i + step)));

  return (
    <Modal visible transparent={false} animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      <StatusBar hidden />
      <GestureHandlerRootView style={styles.screen}>
        <MediaZoomView key={current.src} uri={current.src} mediaType="image" resizeMode="contain" gesturesEnabled rotationEnabled={false} fitToContent minScale={1} maxScale={5} doubleTapScale={2.4} onHorizontalSwipe={count > 1 ? go : undefined} />
        <View pointerEvents="box-none" style={[styles.top, { paddingTop: insets.top + 8 }]}>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Kapat" onPress={onClose} style={styles.close} hitSlop={10}>
            <Ionicons name="close" size={22} color="#FFFFFF" />
          </TouchableOpacity>
          {count > 1 ? <View style={styles.counter}><Text style={styles.counterText}>{`${index + 1} / ${count}`}</Text></View> : <View />}
        </View>
        {count > 1 ? (
          <View pointerEvents="box-none" style={styles.arrows}>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel="Önceki görsel" disabled={index === 0} onPress={() => go(-1)} style={[styles.arrow, index === 0 && styles.arrowOff]} hitSlop={10}>
              <Ionicons name="chevron-back" size={22} color="#FFFFFF" />
            </TouchableOpacity>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel="Sonraki görsel" disabled={index === count - 1} onPress={() => go(1)} style={[styles.arrow, index === count - 1 && styles.arrowOff]} hitSlop={10}>
              <Ionicons name="chevron-forward" size={22} color="#FFFFFF" />
            </TouchableOpacity>
          </View>
        ) : null}
        {current.caption ? (
          <View pointerEvents="none" style={[styles.caption, { paddingBottom: insets.bottom + 16 }]}>
            <Text style={styles.captionText}>{current.caption}</Text>
          </View>
        ) : null}
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#000000" },
  top: { position: "absolute", top: 0, left: 0, right: 0, flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 14 },
  close: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(0,0,0,0.55)" },
  counter: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 14, backgroundColor: "rgba(0,0,0,0.55)" },
  counterText: { color: "#FFFFFF", fontSize: 13, fontWeight: "600" },
  arrows: { position: "absolute", left: 10, right: 10, top: "46%", flexDirection: "row", justifyContent: "space-between" },
  arrow: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(0,0,0,0.45)" },
  arrowOff: { opacity: 0.25 },
  caption: { position: "absolute", left: 0, right: 0, bottom: 0, paddingHorizontal: 20, paddingTop: 14, backgroundColor: "rgba(0,0,0,0.5)" },
  captionText: { color: "#FFFFFF", fontSize: 13, lineHeight: 19, fontStyle: "italic", textAlign: "center" },
});
