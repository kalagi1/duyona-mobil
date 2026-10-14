import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import Svg, { Defs, G, Mask, Path, Rect } from "react-native-svg";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import { runOnJS } from "react-native-reanimated";

const buildSmoothPath = (points) => {
  if (!points?.length) return "";
  if (points.length === 1) {
    const p = points[0];
    return `M ${p.x} ${p.y} L ${p.x + 0.01} ${p.y + 0.01}`;
  }
  let d = `M ${points[0].x} ${points[0].y}`;
  for (let i = 1; i < points.length - 1; i++) {
    const current = points[i];
    const next = points[i + 1];
    const midX = (current.x + next.x) / 2;
    const midY = (current.y + next.y) / 2;
    d += ` Q ${current.x} ${current.y} ${midX} ${midY}`;
  }
  const last = points[points.length - 1];
  d += ` T ${last.x} ${last.y}`;
  return d;
};

export default function StoryDrawLayer({
  enabled,
  strokeColor,
  strokeWidth,
  isEraser,
  drawPaths,
  eraserPaths,
  onCommitStroke,
  onCanvasLongPress,
  drawingFrame,
}) {
  const pointsRef = useRef([]);
  const pendingStrokeRef = useRef(null);
  const rafRef = useRef(null);
  const suppressStrokeRef = useRef(false);
  const [liveDraw, setLiveDraw] = useState(null);
  const [liveErase, setLiveErase] = useState(null);

  const flushLivePath = useCallback(() => {
    rafRef.current = null;
    const points = pointsRef.current;
    if (!points?.length) return;
    const d = buildSmoothPath(points);
    const base = pendingStrokeRef.current;
    if (!base) return;
    const payload = { ...base, d, points: [...points] };
    pendingStrokeRef.current = payload;
    if (payload.isEraser) {
      setLiveErase(payload);
    } else {
      setLiveDraw(payload);
    }
  }, []);

  const scheduleLivePath = useCallback(() => {
    if (rafRef.current) return;
    rafRef.current = requestAnimationFrame(flushLivePath);
  }, [flushLivePath]);

  const resetLive = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    setLiveDraw(null);
    setLiveErase(null);
    pointsRef.current = [];
    pendingStrokeRef.current = null;
  }, []);

  useEffect(() => {
    return () => {
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, []);

  const handleGrantPoint = useCallback(
    (x, y) => {
      if (suppressStrokeRef.current) return;
      if (!enabled) return;
      pointsRef.current = [{ x, y }];
      const id = `stroke-${Date.now()}-${Math.random()
        .toString(36)
        .slice(2, 9)}`;
      pendingStrokeRef.current = {
        id,
        color: strokeColor,
        width: strokeWidth,
        isEraser: !!isEraser,
        points: [{ x, y }],
        d: `M ${x} ${y} L ${x + 0.01} ${y + 0.01}`,
      };
      if (isEraser) {
        setLiveErase(pendingStrokeRef.current);
      } else {
        setLiveDraw(pendingStrokeRef.current);
      }
    },
    [enabled, isEraser, strokeColor, strokeWidth]
  );

  const handleMovePoint = useCallback(
    (x, y) => {
      if (suppressStrokeRef.current) return;
      if (!enabled) return;
      pointsRef.current.push({ x, y });
      scheduleLivePath();
    },
    [enabled, scheduleLivePath]
  );

  const handleEnd = useCallback(() => {
    if (suppressStrokeRef.current) {
      suppressStrokeRef.current = false;
      resetLive();
      return;
    }
    if (!enabled) return resetLive();
    flushLivePath();
    const stroke = pendingStrokeRef.current;
    if (stroke?.d && onCommitStroke) {
      onCommitStroke(stroke.isEraser ? "erase" : "draw", stroke);
    }
    resetLive();
  }, [enabled, flushLivePath, onCommitStroke, resetLive]);

  const hasEraser = (eraserPaths?.length || 0) > 0 || !!liveErase?.d;

  const panGesture = useMemo(
    () =>
      Gesture.Pan()
        .enabled(!!enabled)
        .onBegin((e) => {
          runOnJS(handleGrantPoint)(e.x, e.y);
        })
        .onUpdate((e) => {
          runOnJS(handleMovePoint)(e.x, e.y);
        })
        .onFinalize(() => {
          runOnJS(handleEnd)();
        }),
    [enabled, handleGrantPoint, handleMovePoint, handleEnd]
  );
  const longPressGesture = useMemo(
    () =>
      Gesture.LongPress()
        .enabled(!!enabled && typeof onCanvasLongPress === "function")
        .minDuration(260)
        .maxDistance(28)
        .onStart(() => {
          if (enabled && typeof onCanvasLongPress === "function") {
            suppressStrokeRef.current = true;
            runOnJS(resetLive)();
            runOnJS(onCanvasLongPress)();
          }
        }),
    [enabled, onCanvasLongPress, resetLive]
  );
  const composedGesture = useMemo(() => {
    if (typeof onCanvasLongPress === "function") {
      return Gesture.Race(longPressGesture, panGesture);
    }
    return panGesture;
  }, [longPressGesture, onCanvasLongPress, panGesture]);

  return (
    <GestureDetector gesture={composedGesture}>
      <View
        collapsable={false}
        pointerEvents={enabled ? "auto" : "none"}
        style={[
          styles.layer,
          drawingFrame
            ? {
                left: drawingFrame.x,
                top: drawingFrame.y,
                width: drawingFrame.width,
                height: drawingFrame.height,
              }
            : null,
        ]}
      >
        <Svg width="100%" height="100%">
        {hasEraser ? (
          <>
            <Defs>
              <Mask id="drawMask" maskUnits="userSpaceOnUse">
                <Rect width="100%" height="100%" fill="#fff" />
                {eraserPaths?.map((stroke) => (
                  <Path
                    key={stroke.id}
                    d={stroke.d}
                    stroke="#000"
                    strokeWidth={stroke.width}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    fill="none"
                  />
                ))}
                {liveErase?.d ? (
                  <Path
                    d={liveErase.d}
                    stroke="#000"
                    strokeWidth={liveErase.width}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    fill="none"
                  />
                ) : null}
              </Mask>
            </Defs>
            <G mask="url(#drawMask)">
              {drawPaths?.map((stroke) => (
                <Path
                  key={stroke.id}
                  d={stroke.d}
                  stroke={stroke.color}
                  strokeWidth={stroke.width}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  fill="none"
                />
              ))}
              {liveDraw?.d ? (
                <Path
                  d={liveDraw.d}
                  stroke={liveDraw.color}
                  strokeWidth={liveDraw.width}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  fill="none"
                />
              ) : null}
            </G>
          </>
        ) : (
          <>
            {drawPaths?.map((stroke) => (
              <Path
                key={stroke.id}
                d={stroke.d}
                stroke={stroke.color}
                strokeWidth={stroke.width}
                strokeLinecap="round"
                strokeLinejoin="round"
                fill="none"
              />
            ))}
            {liveDraw?.d ? (
              <Path
                d={liveDraw.d}
                stroke={liveDraw.color}
                strokeWidth={liveDraw.width}
                strokeLinecap="round"
                strokeLinejoin="round"
                fill="none"
              />
            ) : null}
          </>
        )}
        </Svg>
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  layer: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 30,
    elevation: 30,
  },
});
