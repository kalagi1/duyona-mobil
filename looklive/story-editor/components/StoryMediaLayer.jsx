import React, { memo, useEffect, useMemo, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import LinearGradient from "react-native-linear-gradient";
import Ionicons from "react-native-vector-icons/Ionicons";
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
} from "react-native-reanimated";

import MediaZoomView from "../../../../screens/Story/MediaZoomView";
import { useTheme } from "../../../../contexts/ThemeContext";
import {
  getStoryFilterPreset,
  STORY_FILTER_PRESETS,
} from "../../../../components/stories/storyFilters";

function StoryMediaLayer({
  media,
  mediaFrame,
  backgroundColor,
  onPickMedia,
  onUpdateMediaTransform,
  onSwipePrevFilter,
  onSwipeNextFilter,
  onSingleTapCanvas,
}) {
  const theme = useTheme();
  const hideTimerRef = useRef(null);
  const mountedFilterKeyRef = useRef(null);
  const scale = useSharedValue(Number(media?.scale || 1) || 1);
  const translateX = useSharedValue(Number(media?.translateX || 0) || 0);
  const translateY = useSharedValue(Number(media?.translateY || 0) || 0);
  const rotation = useSharedValue(Number(media?.rotation || 0) || 0);
  const translateStartX = useSharedValue(translateX.value);
  const translateStartY = useSharedValue(translateY.value);
  const scaleStart = useSharedValue(scale.value);
  const rotationStart = useSharedValue(rotation.value);
  const filterPreset = useMemo(
    () => getStoryFilterPreset(String(media?.filterKey || "normal").toLowerCase()),
    [media?.filterKey]
  );
  const activeFilterIndex = useMemo(
    () =>
      Math.max(
        0,
        STORY_FILTER_PRESETS.findIndex((item) => item.key === filterPreset?.key)
      ),
    [filterPreset?.key]
  );
  const [showFilterToast, setShowFilterToast] = useState(false);
  const coverScaleFactor = useMemo(() => {
    if (String(media?.presentationMode || "").toLowerCase() === "shared-card") {
      return 1;
    }
    const containerWidth = Number(mediaFrame?.width || 0);
    const containerHeight = Number(mediaFrame?.height || 0);
    const mediaWidth = Number(media?.width || 0);
    const mediaHeight = Number(media?.height || 0);
    if (!containerWidth || !containerHeight || !mediaWidth || !mediaHeight) return 1;
    const containScale = Math.min(containerWidth / mediaWidth, containerHeight / mediaHeight);
    const coverScale = Math.max(containerWidth / mediaWidth, containerHeight / mediaHeight);
    if (!containScale || !Number.isFinite(containScale) || !Number.isFinite(coverScale)) return 1;
    return Math.max(1, coverScale / containScale);
  }, [
    media?.height,
    media?.presentationMode,
    media?.width,
    mediaFrame?.height,
    mediaFrame?.width,
  ]);
  const commitMediaTransform = useMemo(
    () => (nextScale, nextRotation, nextTranslateX, nextTranslateY) => {
      onUpdateMediaTransform?.({
        scale: nextScale,
        translateX: nextTranslateX,
        translateY: nextTranslateY,
        rotation: nextRotation,
      });
    },
    [onUpdateMediaTransform]
  );

  useEffect(() => {
    scale.value = Number(media?.scale || 1) || 1;
    translateX.value = Number(media?.translateX || 0) || 0;
    translateY.value = Number(media?.translateY || 0) || 0;
    rotation.value = Number(media?.rotation || 0) || 0;
  }, [media?.rotation, media?.scale, media?.translateX, media?.translateY, rotation, scale, translateX, translateY]);

  const swipeGesture = useMemo(
    () =>
      Gesture.Pan()
        .maxPointers(1)
        .activeOffsetX([-24, 24])
        .failOffsetY([-18, 18])
        .onEnd((event) => {
          if (Math.abs(event.translationX) < 36) return;
          if (event.translationX < 0) {
            if (onSwipeNextFilter) runOnJS(onSwipeNextFilter)();
            return;
          }
          if (onSwipePrevFilter) runOnJS(onSwipePrevFilter)();
        }),
    [onSwipeNextFilter, onSwipePrevFilter]
  );

  const pinchGesture = useMemo(
    () =>
      Gesture.Pinch()
        .onStart(() => {
          scaleStart.value = scale.value;
        })
        .onUpdate((event) => {
          const nextScale = scaleStart.value * event.scale;
          scale.value = nextScale;
        })
        .onEnd(() => {
          runOnJS(commitMediaTransform)(
            scale.value,
            rotation.value,
            translateX.value,
            translateY.value
          );
        }),
    [commitMediaTransform, rotation, scale, scaleStart, translateX, translateY]
  );

  const rotateGesture = useMemo(
    () =>
      Gesture.Rotation()
        .onStart(() => {
          rotationStart.value = rotation.value;
        })
        .onUpdate((event) => {
          rotation.value = rotationStart.value + event.rotation;
        })
        .onEnd(() => {
          runOnJS(commitMediaTransform)(
            scale.value,
            rotation.value,
            translateX.value,
            translateY.value
          );
        }),
    [commitMediaTransform, rotation, rotationStart, scale, translateX, translateY]
  );

  const panGesture = useMemo(
    () =>
      Gesture.Pan()
        .minPointers(2)
        .maxPointers(2)
        .activeOffsetX([-6, 6])
        .activeOffsetY([-6, 6])
        .onStart(() => {
          translateStartX.value = translateX.value;
          translateStartY.value = translateY.value;
        })
        .onUpdate((event) => {
          translateX.value = translateStartX.value + event.translationX;
          translateY.value = translateStartY.value + event.translationY;
        })
        .onEnd(() => {
          runOnJS(commitMediaTransform)(
            scale.value,
            rotation.value,
            translateX.value,
            translateY.value
          );
        }),
    [commitMediaTransform, rotation, scale, translateStartX, translateStartY, translateX, translateY]
  );

  const tapGesture = useMemo(
    () =>
      Gesture.Tap()
        .maxDuration(220)
        .maxDistance(8)
        .onEnd((_event, success) => {
          if (!success || !onSingleTapCanvas) return;
          runOnJS(onSingleTapCanvas)();
        }),
    [onSingleTapCanvas]
  );

  const mediaTransformStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: translateX.value },
      { translateY: translateY.value },
      { scale: scale.value * coverScaleFactor },
      { rotateZ: `${rotation.value}rad` },
    ],
  }));

  const composedGesture = useMemo(
    () =>
      Gesture.Exclusive(
        tapGesture,
        Gesture.Simultaneous(swipeGesture, panGesture, pinchGesture, rotateGesture)
      ),
    [panGesture, pinchGesture, rotateGesture, swipeGesture, tapGesture]
  );

  useEffect(() => {
    if (!media?.uri) return undefined;
    const nextFilterKey = String(filterPreset?.key || "normal");
    if (mountedFilterKeyRef.current == null) {
      mountedFilterKeyRef.current = nextFilterKey;
      setShowFilterToast(false);
      return undefined;
    }
    if (mountedFilterKeyRef.current === nextFilterKey) {
      return undefined;
    }
    mountedFilterKeyRef.current = nextFilterKey;
    setShowFilterToast(true);
    if (hideTimerRef.current) {
      clearTimeout(hideTimerRef.current);
    }
    hideTimerRef.current = setTimeout(() => {
      setShowFilterToast(false);
    }, 1400);
    return () => {
      if (hideTimerRef.current) {
        clearTimeout(hideTimerRef.current);
        hideTimerRef.current = null;
      }
    };
  }, [filterPreset?.key, media?.uri]);

  if (!media?.uri) {
    return (
      <View
        style={[
          styles.emptyState,
          {
            backgroundColor: theme.isDark ? "#11141A" : "#F3F5F9",
            borderColor: theme.isDark ? "rgba(255,255,255,0.08)" : "#E5E7EB",
          },
        ]}
      >
        <Ionicons
          name="image-outline"
          size={32}
          color={theme.isDark ? "rgba(255,255,255,0.82)" : "#344054"}
        />
        <Text style={[styles.emptyTitle, { color: theme.colors.text }]}>
          Story görselini seç
        </Text>
        <Text style={[styles.emptyDescription, { color: theme.colors.subText }]}>
          Görseli seç, sonra overlay araçlarını kullanarak story’ni düzenle.
        </Text>
        <Pressable
          onPress={onPickMedia}
          style={[
            styles.primaryButton,
            { backgroundColor: theme.isDark ? "#FFFFFF" : "#111827" },
          ]}
        >
          <Text
            style={[
              styles.primaryButtonText,
              { color: theme.isDark ? "#111827" : "#FFFFFF" },
            ]}
          >
            Galeriyi Aç
          </Text>
        </Pressable>
      </View>
    );
  }

  return (
    <GestureDetector gesture={composedGesture}>
      <View style={styles.mediaLayer}>
        {backgroundColor ? (
          <View
            pointerEvents="none"
            style={[
              styles.mediaBackgroundFill,
              { backgroundColor },
            ]}
          />
        ) : null}
        {!backgroundColor ? (
          <LinearGradient
            pointerEvents="none"
            colors={["rgba(8,10,14,0.92)", "rgba(8,10,14,1)"]}
            start={{ x: 0, y: 0 }}
            end={{ x: 0, y: 1 }}
            style={styles.mediaBackgroundFill}
          />
        ) : null}
        <Animated.View
          style={[
            styles.mediaContainer,
            mediaFrame
              ? {
                  left: mediaFrame.x,
                  top: mediaFrame.y,
                  width: mediaFrame.width,
                  height: mediaFrame.height,
                }
              : null,
            mediaTransformStyle,
          ]}
        >
          <MediaZoomView
            uri={media.uri}
            mediaType={media?.type === "video" ? "video" : "image"}
            resizeMode="contain"
            gesturesEnabled={false}
            paused={media?.type === "video" ? false : true}
            muted={true}
            filterMatrix={filterPreset?.matrix || null}
            containerStyle={styles.mediaInnerContainer}
            mediaStyle={styles.media}
          />
        </Animated.View>
        {filterPreset?.overlays?.length ? (
          <View pointerEvents="none" style={styles.filterOverlayLayer}>
            {filterPreset.overlays.map((overlay, index) =>
              overlay?.type === "solid" ? (
                <View
                  key={`filter-solid-${index}`}
                  style={[
                    styles.filterOverlayFill,
                    { backgroundColor: overlay.color || "transparent" },
                  ]}
                />
              ) : (
                <LinearGradient
                  key={`filter-gradient-${index}`}
                  colors={overlay?.colors || ["transparent", "transparent"]}
                  start={overlay?.start || { x: 0, y: 0 }}
                  end={overlay?.end || { x: 1, y: 1 }}
                  style={styles.filterOverlayFill}
                />
              )
            )}
          </View>
        ) : null}
        {showFilterToast ? (
          <View pointerEvents="none" style={styles.filterToast}>
            <Text style={styles.filterToastEmoji}>{filterPreset?.emoji || "○"}</Text>
            <Text style={styles.filterToastText}>
              {filterPreset?.name || "Normal"}
            </Text>
          </View>
        ) : null}
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  mediaLayer: {
    ...StyleSheet.absoluteFillObject,
  },
  mediaContainer: {
    position: "absolute",
    overflow: "hidden",
    borderRadius: 30,
  },
  mediaInnerContainer: {
    width: "100%",
    height: "100%",
    overflow: "hidden",
    borderRadius: 30,
  },
  mediaBackgroundFill: {
    ...StyleSheet.absoluteFillObject,
  },
  media: {
    width: "100%",
    height: "100%",
  },
  filterOverlayLayer: {
    ...StyleSheet.absoluteFillObject,
  },
  filterOverlayFill: {
    ...StyleSheet.absoluteFillObject,
  },
  filterToast: {
    position: "absolute",
    left: "50%",
    top: "50%",
    transform: [{ translateX: -56 }, { translateY: -18 }],
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: 36,
    minWidth: 112,
    paddingHorizontal: 14,
    borderRadius: 999,
    backgroundColor: "rgba(0,0,0,0.52)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.12)",
    justifyContent: "center",
  },
  filterToastEmoji: {
    color: "#FFFFFF",
    fontSize: 13,
  },
  filterToastText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "800",
  },
  emptyState: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    paddingHorizontal: 28,
    borderWidth: 1,
  },
  emptyTitle: {
    fontSize: 22,
    fontWeight: "800",
    textAlign: "center",
  },
  emptyDescription: {
    fontSize: 14,
    lineHeight: 20,
    textAlign: "center",
  },
  primaryButton: {
    marginTop: 8,
    minHeight: 46,
    borderRadius: 999,
    paddingHorizontal: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryButtonText: {
    fontSize: 15,
    fontWeight: "800",
  },
});

export default memo(StoryMediaLayer);
