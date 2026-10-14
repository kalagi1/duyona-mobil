import React, { memo, useMemo } from "react";
import { StyleSheet, View } from "react-native";

import { getGridSlotsForTemplate } from "../hooks/useGridLayout";
import useGridGesture from "../hooks/useGridGesture";
import GridItem from "./GridItem";

function GridEditor({
  items,
  canvasSize,
  templateId,
  onUpdateItem,
  onSwapItems,
}) {
  const slots = useMemo(
    () => getGridSlotsForTemplate(items?.length || 0, templateId),
    [items?.length, templateId]
  );
  const { selectedId, swapSourceId, handlePressItem, handleLongPressItem } =
    useGridGesture({ onSwap: onSwapItems });

  return (
    <View style={styles.stage}>
      {(Array.isArray(items) ? items : []).map((item, index) => {
        const slot = slots[index];
        if (!slot) return null;
        const frame = {
          x: slot.x * canvasSize.width,
          y: slot.y * canvasSize.height,
          width: slot.w * canvasSize.width,
          height: slot.h * canvasSize.height,
        };
        return (
          <GridItem
            key={item.id}
            item={item}
            frame={frame}
            selected={selectedId === item.id}
            swapArmed={swapSourceId === item.id}
            onPress={() => handlePressItem(item.id)}
            onLongPress={() => handleLongPressItem(item.id)}
            onTransformCommit={(transform) => onUpdateItem?.(item.id, transform)}
          />
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  stage: {
    ...StyleSheet.absoluteFillObject,
  },
});

export default memo(GridEditor);

