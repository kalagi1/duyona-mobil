import React, { memo } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Ionicons from "react-native-vector-icons/Ionicons";

import MediaZoomView from "../../../../screens/Story/MediaZoomView";

function GridItem({
  item,
  frame,
  selected = false,
  swapArmed = false,
  onPress,
  onLongPress,
  onTransformCommit,
}) {
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={180}
      style={[
        styles.slot,
        {
          left: frame.x,
          top: frame.y,
          width: frame.width,
          height: frame.height,
        },
        selected && styles.slotSelected,
        swapArmed && styles.slotSwapArmed,
      ]}
    >
      <MediaZoomView
        uri={item?.uri}
        mediaType={item?.type === "video" ? "video" : "image"}
        resizeMode="cover"
        gesturesEnabled
        freePan
        minScale={1}
        maxScale={5}
        doubleTapScale={2.4}
        manualScale={Number(item?.scale || 1) || 1}
        initialTranslateX={Number(item?.translateX || 0) || 0}
        initialTranslateY={Number(item?.translateY || 0) || 0}
        initialRotation={Number(item?.rotation || 0) || 0}
        paused={item?.type === "video" ? false : true}
        muted
        containerStyle={styles.mediaContainer}
        mediaStyle={styles.media}
        onTransformCommit={onTransformCommit}
      />
      {swapArmed ? (
        <View pointerEvents="none" style={styles.swapBadge}>
          <Ionicons name="swap-horizontal" size={12} color="#111827" />
          <Text style={styles.swapBadgeText}>Değiştir</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  slot: {
    position: "absolute",
    overflow: "hidden",
    borderRadius: 18,
    backgroundColor: "#0B1017",
  },
  slotSelected: {
    borderWidth: 2,
    borderColor: "rgba(255,255,255,0.8)",
  },
  slotSwapArmed: {
    borderWidth: 2,
    borderColor: "#F59E0B",
  },
  mediaContainer: {
    ...StyleSheet.absoluteFillObject,
  },
  media: {
    width: "100%",
    height: "100%",
  },
  swapBadge: {
    position: "absolute",
    right: 8,
    top: 8,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#FDE68A",
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  swapBadgeText: {
    fontSize: 10,
    fontWeight: "800",
    color: "#111827",
  },
});

export default memo(GridItem);

