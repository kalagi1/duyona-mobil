import React, { forwardRef, memo, useImperativeHandle, useRef } from "react";
import { StyleSheet, View } from "react-native";
import ViewShot from "react-native-view-shot";

import StoryDrawLayer from "../../../../screens/Story/StoryDrawLayer";
import GridEditor from "./GridEditor";
import StoryMediaLayer from "./StoryMediaLayer";
import StoryOverlayLayer from "./StoryOverlayLayer";

const StoryCanvas = forwardRef(function StoryCanvas(
  {
    media,
    editorMode = "single",
    gridMediaItems = [],
    gridTemplateId = null,
    overlays,
    selectedOverlayId,
    hiddenOverlayId,
    canvasSize,
    onCanvasLayout,
    onPickMedia,
    onUpdateMediaTransform,
    onUpdateGridItem,
    onSwapGridItems,
    onSelectOverlay,
    onUpdateOverlay,
    onDeleteOverlay,
    onDragStateChange,
    onEditText,
    onEditLink,
    onTapMallPin,
    drawEnabled,
    drawPaths,
    eraserPaths,
    drawBackgroundColor,
    drawColor,
    drawWidth,
    isEraser,
    onCommitDrawStroke,
    onCanvasLongPress,
    onSingleTapCanvas,
    onSwipePrevFilter,
    onSwipeNextFilter,
  },
  ref
) {
  const shotRef = useRef(null);
  const fullCanvasFrame = {
    x: 0,
    y: 0,
    width: Number(canvasSize?.width || 0),
    height: Number(canvasSize?.height || 0),
    offsetX: 0,
    offsetY: 0,
  };
  useImperativeHandle(ref, () => ({
    capture: async (options) => shotRef.current?.capture?.(options),
  }));

  return (
    <View
      onLayout={onCanvasLayout}
      collapsable={false}
      style={styles.canvas}
    >
      <ViewShot
        ref={shotRef}
        collapsable={false}
        options={{ format: "jpg", quality: 0.95, result: "tmpfile" }}
        style={styles.capture}
      >
        {editorMode === "grid" && Array.isArray(gridMediaItems) && gridMediaItems.length > 1 ? (
          <GridEditor
            items={gridMediaItems}
            canvasSize={canvasSize}
            templateId={gridTemplateId}
            onUpdateItem={onUpdateGridItem}
            onSwapItems={onSwapGridItems}
          />
        ) : (
          <StoryMediaLayer
            media={media}
            mediaFrame={fullCanvasFrame}
            backgroundColor={drawBackgroundColor}
            onPickMedia={onPickMedia}
            onUpdateMediaTransform={onUpdateMediaTransform}
            onSingleTapCanvas={onSingleTapCanvas}
            onSwipePrevFilter={onSwipePrevFilter}
            onSwipeNextFilter={onSwipeNextFilter}
          />
        )}
        <StoryDrawLayer
          enabled={drawEnabled}
          strokeColor={drawColor}
          strokeWidth={drawWidth}
          isEraser={isEraser}
          drawPaths={drawPaths}
          eraserPaths={eraserPaths}
          onCommitStroke={onCommitDrawStroke}
          onCanvasLongPress={onCanvasLongPress}
          drawingFrame={fullCanvasFrame}
        />
        <StoryOverlayLayer
          overlays={overlays}
          selectedOverlayId={selectedOverlayId}
          hiddenOverlayId={hiddenOverlayId}
          canvasSize={canvasSize}
          overlayFrame={fullCanvasFrame}
          onSelectOverlay={onSelectOverlay}
          onUpdateOverlay={onUpdateOverlay}
          onDeleteOverlay={onDeleteOverlay}
          onDragStateChange={onDragStateChange}
          onEditText={onEditText}
          onEditLink={onEditLink}
          onTapMallPin={onTapMallPin}
        />
      </ViewShot>
    </View>
  );
});

const styles = StyleSheet.create({
  canvas: {
    flex: 1,
    overflow: "hidden",
    borderRadius: 30,
    backgroundColor: "#000000",
  },
  capture: {
    flex: 1,
  },
});

export default memo(StoryCanvas);
