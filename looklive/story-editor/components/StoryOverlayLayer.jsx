import React, { memo } from "react";
import { StyleSheet, View } from "react-native";

import MallPinOverlayItem from "./overlays/MallPinOverlayItem";
import TextOverlayItem from "./overlays/TextOverlayItem";
import LinkOverlayItem from "./overlays/LinkOverlayItem";

function StoryOverlayLayer({
  overlays,
  selectedOverlayId,
  hiddenOverlayId,
  canvasSize,
  overlayFrame,
  onSelectOverlay,
  onUpdateOverlay,
  onDeleteOverlay,
  onDragStateChange,
  onEditText,
  onEditLink,
  onTapMallPin,
}) {
  return (
    <View pointerEvents="box-none" style={styles.overlayLayer}>
      {(overlays || [])
        .slice()
        .sort((a, b) => Number(a?.zIndex || 0) - Number(b?.zIndex || 0))
        .map((overlay) => {
          if (hiddenOverlayId && overlay?.id === hiddenOverlayId) return null;
          const commonProps = {
            key: overlay.id,
            overlay,
            canvasSize,
            overlayFrame,
            selected: selectedOverlayId === overlay.id,
            onSelect: onSelectOverlay,
            onChange: onUpdateOverlay,
            onDelete: onDeleteOverlay,
            onDragStateChange,
          };
          if (overlay?.type === "mall-pin")
            return <MallPinOverlayItem {...commonProps} onTap={onTapMallPin} />;
          if (overlay?.type === "text")
            return (
              <TextOverlayItem
                {...commonProps}
                onTap={onEditText}
                onDoubleTap={onEditText}
              />
            );
          if (overlay?.type === "link")
            return <LinkOverlayItem {...commonProps} onDoubleTap={onEditLink} />;
          return null;
        })}
    </View>
  );
}

const styles = StyleSheet.create({
  overlayLayer: {
    ...StyleSheet.absoluteFillObject,
  },
});

export default memo(StoryOverlayLayer);
