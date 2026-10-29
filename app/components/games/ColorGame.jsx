import AsyncStorage from "@react-native-async-storage/async-storage";
import { MaterialIcons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import * as MediaLibrary from "expo-media-library/legacy";
import { createAudioPlayer, setAudioModeAsync } from "expo-audio";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  Dimensions,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  Easing,
  clamp,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import Svg, { Defs, Line, Pattern, Rect } from "react-native-svg";
import { SafeAreaView } from "react-native-safe-area-context";
import { fetchGameBestScore, syncGameBestScore } from "../../src/services/gameScores";

const { width, height } = Dimensions.get("window");

const GRID_OPTIONS = [16, 32, 64];
const MIN_SCALE = 1;
const MAX_SCALE = 5;
const BASE_CANVAS = Math.min(width - 28, height * 0.48, 420);
const RECENT_LIMIT = 10;
const PRESET_COLORS = [
  "#F9FAFB",
  "#111827",
  "#EF4444",
  "#F97316",
  "#F59E0B",
  "#FACC15",
  "#84CC16",
  "#10B981",
  "#14B8A6",
  "#06B6D4",
  "#3B82F6",
  "#6366F1",
  "#8B5CF6",
  "#EC4899",
  "#FB7185",
  "#A16207",
];
const STORAGE_KEYS = {
  drawings: "color_therapy_drawings_v2",
  recentColors: "color_therapy_recent_colors_v2",
  preferences: "color_therapy_preferences_v2",
  activity: "color_therapy_activity_v2",
};
const FONT = "Roboto";
const FONT_MEDIUM = "Roboto-Medium";
const FONT_BOLD = "Roboto-Bold";

const tools = [
  { key: "paint", label: "Boya", icon: "brush" },
  { key: "erase", label: "Silgi", icon: "auto-fix-off" },
];

function createId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function normalizeHex(value) {
  const raw = value.trim().replace("#", "");
  if (/^[0-9A-Fa-f]{3}$/.test(raw)) {
    return `#${raw
      .split("")
      .map((char) => `${char}${char}`)
      .join("")
      .toUpperCase()}`;
  }
  if (/^[0-9A-Fa-f]{6}$/.test(raw)) {
    return `#${raw.toUpperCase()}`;
  }
  return null;
}

function getCellKey(row, col) {
  return `${row}:${col}`;
}

function parseCellKey(key) {
  const [row, col] = key.split(":").map(Number);
  return { row, col };
}

function formatDateLabel(dateString) {
  const date = new Date(dateString);
  return date.toLocaleDateString("tr-TR", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function getMotivationMessage(percent, todayActivity) {
  if (percent >= 90) return "Bugun harika bir akis yakaladin.";
  if (percent >= 45) return "Ritmin oturdu, biraz daha devam edebilirsin.";
  if (todayActivity?.lastPaintDate) return "Bugun tekrar cizim yaptin. Zihnini tazeliyorsun.";
  return "Ilk dokunus yeterli. Kendine sakin bir alan ac.";
}

function buildGridMetrics(size, boardSize) {
  return {
    boardSize,
    viewBox: 1024,
    cell: 1024 / size,
    totalCells: size * size,
  };
}

function ToolButton({ active, icon, label, onPress }) {
  return (
    <TouchableOpacity
      style={[styles.toolButton, active && styles.toolButtonActive]}
      onPress={onPress}
      activeOpacity={0.85}
    >
      <MaterialIcons name={icon} size={18} color={active ? "#FFF" : "#5B6472"} />
      <Text style={[styles.toolButtonText, active && styles.toolButtonTextActive]}>{label}</Text>
    </TouchableOpacity>
  );
}

function SavedDrawingCard({ item, onLoad, onDelete }) {
  return (
    <View style={styles.savedCard}>
      <View style={styles.savedPreview}>
        <Text style={styles.savedPreviewText}>{item.size}x{item.size}</Text>
      </View>
      <View style={styles.savedBody}>
        <Text style={styles.savedTitle} numberOfLines={1}>{item.name}</Text>
        <Text style={styles.savedMeta}>
          %{item.percent} dolu · {formatDateLabel(item.updatedAt)}
        </Text>
      </View>
      <TouchableOpacity style={styles.savedAction} onPress={() => onLoad(item)}>
        <MaterialIcons name="edit" size={18} color="#2F6FED" />
      </TouchableOpacity>
      <TouchableOpacity style={styles.savedDelete} onPress={() => onDelete(item.id)}>
        <MaterialIcons name="delete-outline" size={18} color="#A06B6B" />
      </TouchableOpacity>
    </View>
  );
}

export default function ColorGame({ onBack }) {
  const [gridSize, setGridSize] = useState(32);
  const [cells, setCells] = useState({});
  const [selectedColor, setSelectedColor] = useState("#7C3AED");
  const [recentColors, setRecentColors] = useState(PRESET_COLORS.slice(0, 4));
  const [tool, setTool] = useState("paint");
  const [undoStack, setUndoStack] = useState([]);
  const [redoStack, setRedoStack] = useState([]);
  const [sheetVisible, setSheetVisible] = useState(true);
  const [libraryVisible, setLibraryVisible] = useState(false);
  const [savedDrawings, setSavedDrawings] = useState([]);
  const [drawingName, setDrawingName] = useState("");
  const [activeDrawingId, setActiveDrawingId] = useState(null);
  const [bestProgress, setBestProgress] = useState(0);
  const [relaxingMode, setRelaxingMode] = useState(true);
  const [ambientEnabled, setAmbientEnabled] = useState(false);
  const [activityState, setActivityState] = useState(null);
  const currentStrokeRef = useRef(new Map());
  const lastPaintedKeyRef = useRef(null);
  const cellsRef = useRef(cells);
  const colorRef = useRef(selectedColor);
  const toolRef = useRef(tool);
  const transformRef = useRef({ scale: 1, x: 0, y: 0 });
  const canvasBoundsRef = useRef({ pageX: 0, pageY: 0, size: BASE_CANVAS });
  const canvasViewportRef = useRef(null);
  const exportRef = useRef(null);
  const soundRef = useRef(null);
  const hapticThrottleRef = useRef(0);

  const scale = useSharedValue(1);
  const savedScale = useSharedValue(1);
  const offsetX = useSharedValue(0);
  const offsetY = useSharedValue(0);
  const savedX = useSharedValue(0);
  const savedY = useSharedValue(0);
  const pulse = useSharedValue(0);

  const metrics = useMemo(() => buildGridMetrics(gridSize, BASE_CANVAS), [gridSize]);
  const filledEntries = useMemo(() => Object.entries(cells), [cells]);
  const filledCount = filledEntries.length;
  const percent = Math.round((filledCount / metrics.totalCells) * 100);
  const motivationMessage = getMotivationMessage(percent, activityState);

  const filledRects = useMemo(
    () =>
      filledEntries.map(([key, fill]) => {
        const { row, col } = parseCellKey(key);
        return (
          <Rect
            key={key}
            x={col * metrics.cell}
            y={row * metrics.cell}
            width={metrics.cell}
            height={metrics.cell}
            fill={fill}
          />
        );
      }),
    [filledEntries, metrics.cell]
  );

  useEffect(() => {
    cellsRef.current = cells;
  }, [cells]);

  useEffect(() => {
    colorRef.current = selectedColor;
  }, [selectedColor]);

  useEffect(() => {
    toolRef.current = tool;
  }, [tool]);

  useEffect(() => {
    let active = true;

    Promise.all([
      AsyncStorage.getItem(STORAGE_KEYS.drawings),
      AsyncStorage.getItem(STORAGE_KEYS.recentColors),
      AsyncStorage.getItem(STORAGE_KEYS.preferences),
      AsyncStorage.getItem(STORAGE_KEYS.activity),
      fetchGameBestScore("color_therapy"),
    ]).then(([drawingsRaw, recentRaw, preferencesRaw, activityRaw, remoteBest]) => {
      if (!active) return;
      if (drawingsRaw) {
        try {
          setSavedDrawings(JSON.parse(drawingsRaw));
        } catch {}
      }
      if (recentRaw) {
        try {
          const parsed = JSON.parse(recentRaw);
          if (Array.isArray(parsed) && parsed.length) {
            setRecentColors(parsed);
            setSelectedColor(parsed[0]);
          }
        } catch {}
      }
      if (preferencesRaw) {
        try {
          const preferences = JSON.parse(preferencesRaw);
          if (typeof preferences.relaxingMode === "boolean") setRelaxingMode(preferences.relaxingMode);
          if (typeof preferences.ambientEnabled === "boolean") setAmbientEnabled(preferences.ambientEnabled);
        } catch {}
      }
      if (activityRaw) {
        try {
          setActivityState(JSON.parse(activityRaw));
        } catch {}
      }
      setBestProgress(remoteBest);
    });

    return () => {
      active = false;
      try { soundRef.current?.remove(); } catch {}
    };
  }, []);

  useEffect(() => {
    AsyncStorage.setItem(
      STORAGE_KEYS.preferences,
      JSON.stringify({ relaxingMode, ambientEnabled })
    ).catch(() => {});
  }, [ambientEnabled, relaxingMode]);

  useEffect(() => {
    if (percent <= bestProgress) return;
    setBestProgress(percent);
    syncGameBestScore("color_therapy", percent, {
      source: "mobile",
      filled_count: filledCount,
      total: metrics.totalCells,
      grid_size: gridSize,
    });
  }, [bestProgress, filledCount, gridSize, metrics.totalCells, percent]);

  useEffect(() => {
    if (!relaxingMode) {
      pulse.value = 0;
      return;
    }
    pulse.value = withRepeat(
      withTiming(1, { duration: 2600, easing: Easing.inOut(Easing.ease) }),
      -1,
      true
    );
  }, [pulse, relaxingMode]);

  useEffect(() => {
    if (!ambientEnabled) {
      try { soundRef.current?.pause(); } catch {}
      return;
    }
    let cancelled = false;
    const startSound = async () => {
      try {
        await setAudioModeAsync({
          playsInSilentMode: true,
          shouldPlayInBackground: false,
        });
        if (!soundRef.current) {
          const player = createAudioPlayer(require("../../../assets/audio/ambient-therapy.wav"));
          player.loop = true;
          player.volume = 0.28;
          if (!cancelled) {
            soundRef.current = player;
            player.play();
          } else {
            try { player.remove(); } catch {}
          }
          return;
        }
        soundRef.current.play();
      } catch {
        if (!cancelled) {
          setAmbientEnabled(false);
          Alert.alert("Ambiyans acilamadi", "Ses oynatici bu cihazda su an kullanilamiyor.");
        }
      }
    };
    startSound();

    return () => {
      cancelled = true;
    };
  }, [ambientEnabled]);

  const auraStyle = useAnimatedStyle(() => ({
    opacity: 0.18 + pulse.value * 0.18,
    transform: [{ scale: 1 + pulse.value * 0.08 }],
  }));

  const canvasStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: offsetX.value },
      { translateY: offsetY.value },
      { scale: scale.value },
    ],
  }));

  const syncTransformRef = useCallback((nextScale, nextX, nextY) => {
    transformRef.current = { scale: nextScale, x: nextX, y: nextY };
  }, []);

  const maxPanForScale = useCallback(
    (currentScale) => ((metrics.boardSize * currentScale) - metrics.boardSize) / 2,
    [metrics.boardSize]
  );

  const measureCanvasBounds = useCallback(() => {
    requestAnimationFrame(() => {
      canvasViewportRef.current?.measureInWindow((pageX, pageY, size) => {
        canvasBoundsRef.current = {
          pageX,
          pageY,
          size,
        };
      });
    });
  }, []);

  const persistRecentColors = useCallback((nextColors) => {
    setRecentColors(nextColors);
    AsyncStorage.setItem(STORAGE_KEYS.recentColors, JSON.stringify(nextColors)).catch(() => {});
  }, []);

  const rememberColor = useCallback(
    (color) => {
      const normalized = normalizeHex(color);
      if (!normalized) return;
      const next = [normalized, ...recentColors.filter((item) => item !== normalized)].slice(0, RECENT_LIMIT);
      persistRecentColors(next);
    },
    [persistRecentColors, recentColors]
  );

  const selectColor = useCallback(
    (color) => {
      const normalized = normalizeHex(color);
      if (!normalized) return;
      setSelectedColor(normalized);
      setTool("paint");
      rememberColor(normalized);
    },
    [rememberColor]
  );

  const refreshTodayActivity = useCallback(() => {
    const today = new Date().toISOString().slice(0, 10);
    setActivityState((prev) => {
      const next = prev?.lastPaintDate === today
        ? { ...prev, paintCount: (prev.paintCount || 0) + 1 }
        : { lastPaintDate: today, paintCount: 1 };
      AsyncStorage.setItem(STORAGE_KEYS.activity, JSON.stringify(next)).catch(() => {});
      return next;
    });
  }, []);

  const finalizeStroke = useCallback(() => {
    const changes = Array.from(currentStrokeRef.current.values()).filter(({ prev, next }) => prev !== next);
    currentStrokeRef.current.clear();
    lastPaintedKeyRef.current = null;
    if (!changes.length) return;
    setUndoStack((prev) => [...prev, { id: createId(), changes }]);
    setRedoStack([]);
    refreshTodayActivity();
  }, [refreshTodayActivity]);

  const applyCellsPatch = useCallback((changes, direction) => {
    const nextCells = { ...cellsRef.current };
    changes.forEach(({ key, prev, next }) => {
      const target = direction === "undo" ? prev : next;
      if (!target) {
        delete nextCells[key];
        return;
      }
      nextCells[key] = target;
    });
    cellsRef.current = nextCells;
    setCells(nextCells);
  }, []);

  const undo = useCallback(() => {
    if (!undoStack.length) return;
    const step = undoStack[undoStack.length - 1];
    applyCellsPatch(step.changes, "undo");
    setUndoStack((prev) => prev.slice(0, -1));
    setRedoStack((prev) => [...prev, step]);
  }, [applyCellsPatch, undoStack]);

  const redo = useCallback(() => {
    if (!redoStack.length) return;
    const step = redoStack[redoStack.length - 1];
    applyCellsPatch(step.changes, "redo");
    setRedoStack((prev) => prev.slice(0, -1));
    setUndoStack((prev) => [...prev, step]);
  }, [applyCellsPatch, redoStack]);

  const paintCell = useCallback(
    (row, col) => {
      if (row < 0 || col < 0 || row >= gridSize || col >= gridSize) return;
      const key = getCellKey(row, col);
      if (lastPaintedKeyRef.current === key) return;
      lastPaintedKeyRef.current = key;
      const nextColor = toolRef.current === "erase" ? null : colorRef.current;
      const previousColor = cellsRef.current[key] ?? null;
      if (previousColor === nextColor) return;

      const existing = currentStrokeRef.current.get(key);
      currentStrokeRef.current.set(key, {
        key,
        prev: existing ? existing.prev : previousColor,
        next: nextColor,
      });

      const nextCells = { ...cellsRef.current };
      if (nextColor) {
        nextCells[key] = nextColor;
      } else {
        delete nextCells[key];
      }
      cellsRef.current = nextCells;
      setCells(nextCells);

      if (relaxingMode) {
        const now = Date.now();
        if (now - hapticThrottleRef.current > 50) {
          hapticThrottleRef.current = now;
          Haptics.selectionAsync().catch(() => {});
        }
      }
    },
    [gridSize, relaxingMode]
  );

  const pointToCell = useCallback(
    (absoluteX, absoluteY) => {
      const { pageX, pageY, size } = canvasBoundsRef.current;
      const { scale: currentScale, x, y } = transformRef.current;
      const center = size / 2;
      const localX = ((absoluteX - pageX - center - x) / currentScale) + center;
      const localY = ((absoluteY - pageY - center - y) / currentScale) + center;
      const cellSize = size / gridSize;
      return {
        row: Math.floor(localY / cellSize),
        col: Math.floor(localX / cellSize),
      };
    },
    [gridSize]
  );

  const handlePaintPoint = useCallback(
    (absoluteX, absoluteY) => {
      const { row, col } = pointToCell(absoluteX, absoluteY);
      paintCell(row, col);
    },
    [paintCell, pointToCell]
  );

  const clearAll = useCallback(() => {
    const changes = Object.entries(cellsRef.current).map(([key, value]) => ({
      key,
      prev: value,
      next: null,
    }));
    cellsRef.current = {};
    setCells({});
    setRedoStack([]);
    if (changes.length) {
      setUndoStack((prev) => [...prev, { id: createId(), changes }]);
    }
  }, []);

  const resetWorkspace = useCallback((nextSize) => {
    setGridSize(nextSize);
    setCells({});
    cellsRef.current = {};
    setUndoStack([]);
    setRedoStack([]);
    setActiveDrawingId(null);
    setDrawingName("");
    scale.value = 1;
    offsetX.value = 0;
    offsetY.value = 0;
    savedScale.value = 1;
    savedX.value = 0;
    savedY.value = 0;
    transformRef.current = { scale: 1, x: 0, y: 0 };
  }, [offsetX, offsetY, savedScale, scale, savedX, savedY]);

  const saveDrawing = useCallback(async () => {
    const trimmed = drawingName.trim();
    const payload = {
      id: activeDrawingId || createId(),
      name: trimmed || `Cizim ${new Date().toLocaleDateString("tr-TR")}`,
      size: gridSize,
      cells: cellsRef.current,
      percent,
      updatedAt: new Date().toISOString(),
    };
    const nextDrawings = [
      payload,
      ...savedDrawings.filter((item) => item.id !== payload.id),
    ].sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
    setSavedDrawings(nextDrawings);
    setActiveDrawingId(payload.id);
    if (!trimmed) setDrawingName(payload.name);
    await AsyncStorage.setItem(STORAGE_KEYS.drawings, JSON.stringify(nextDrawings));
    Alert.alert("Kaydedildi", "Cizimin daha sonra duzenlemek uzere kaydedildi.");
  }, [activeDrawingId, drawingName, gridSize, percent, savedDrawings]);

  const loadDrawing = useCallback((item) => {
    setGridSize(item.size);
    setCells(item.cells || {});
    cellsRef.current = item.cells || {};
    setUndoStack([]);
    setRedoStack([]);
    setActiveDrawingId(item.id);
    setDrawingName(item.name);
    setLibraryVisible(false);
    scale.value = 1;
    offsetX.value = 0;
    offsetY.value = 0;
    savedScale.value = 1;
    savedX.value = 0;
    savedY.value = 0;
    transformRef.current = { scale: 1, x: 0, y: 0 };
  }, [offsetX, offsetY, savedScale, scale, savedX, savedY]);

  const deleteDrawing = useCallback((id) => {
    const next = savedDrawings.filter((item) => item.id !== id);
    setSavedDrawings(next);
    AsyncStorage.setItem(STORAGE_KEYS.drawings, JSON.stringify(next)).catch(() => {});
    if (activeDrawingId === id) {
      setActiveDrawingId(null);
      setDrawingName("");
    }
  }, [activeDrawingId, savedDrawings]);

  const exportAndShare = useCallback(async () => {
    try {
      let captureRef = null;
      try {
        ({ captureRef } = require("react-native-view-shot"));
      } catch {
        captureRef = null;
      }

      if (!captureRef) {
        Alert.alert(
          "Ozellik kullanilamiyor",
          "Bu build icinde ekran goruntusu modulu bulunmuyor. Ozelligi kullanmak icin uygulamayi yeniden native build ile kurman gerekiyor."
        );
        return;
      }

      const uri = await captureRef(exportRef, {
        format: "png",
        quality: 1,
        result: "tmpfile",
      });
      const [permission] = await MediaLibrary.requestPermissionsAsync();
      if (permission.granted) {
        await MediaLibrary.createAssetAsync(uri);
      }
      let sharingModule = null;
      try {
        sharingModule = require("expo-sharing");
      } catch {
        sharingModule = null;
      }

      const canShare = await sharingModule?.isAvailableAsync?.();
      if (canShare) {
        await sharingModule.shareAsync(uri, {
          mimeType: "image/png",
          dialogTitle: "Renk terapisi cizimini paylas",
        });
        return;
      }

      Alert.alert(
        "PNG hazir",
        "Gorsel cihaza kaydedildi. Bu yapida yerel paylasim modulu yoksa dosyayi galeriden paylasabilirsin. Instagram Story icin 1080x1920 arka plan onerilir."
      );
    } catch {
      Alert.alert("Disa aktarma hatasi", "PNG olusturulurken bir sorun olustu.");
    }
  }, []);

  const zoomIn = useCallback(() => {
    const nextScale = Math.min(transformRef.current.scale + 0.35, MAX_SCALE);
    const panLimit = maxPanForScale(nextScale);
    scale.value = withTiming(nextScale, { duration: 180 });
    savedScale.value = nextScale;
    offsetX.value = withTiming(clamp(transformRef.current.x, -panLimit, panLimit), { duration: 180 });
    offsetY.value = withTiming(clamp(transformRef.current.y, -panLimit, panLimit), { duration: 180 });
    savedX.value = clamp(transformRef.current.x, -panLimit, panLimit);
    savedY.value = clamp(transformRef.current.y, -panLimit, panLimit);
    syncTransformRef(nextScale, savedX.value, savedY.value);
  }, [maxPanForScale, offsetX, offsetY, savedScale, scale, savedX, savedY, syncTransformRef]);

  const zoomOut = useCallback(() => {
    const nextScale = Math.max(transformRef.current.scale - 0.35, MIN_SCALE);
    const panLimit = maxPanForScale(nextScale);
    const nextX = clamp(transformRef.current.x, -panLimit, panLimit);
    const nextY = clamp(transformRef.current.y, -panLimit, panLimit);
    scale.value = withTiming(nextScale, { duration: 180 });
    offsetX.value = withTiming(nextX, { duration: 180 });
    offsetY.value = withTiming(nextY, { duration: 180 });
    savedScale.value = nextScale;
    savedX.value = nextX;
    savedY.value = nextY;
    syncTransformRef(nextScale, nextX, nextY);
  }, [maxPanForScale, offsetX, offsetY, savedScale, scale, savedX, savedY, syncTransformRef]);

  const drawGesture = Gesture.Pan()
    .maxPointers(1)
    .minDistance(0)
    .onBegin((event) => {
      runOnJS(handlePaintPoint)(event.absoluteX, event.absoluteY);
    })
    .onUpdate((event) => {
      runOnJS(handlePaintPoint)(event.absoluteX, event.absoluteY);
    })
    .onFinalize(() => {
      runOnJS(finalizeStroke)();
    });

  const panGesture = Gesture.Pan()
    .minPointers(2)
    .onUpdate((event) => {
      const panLimit = maxPanForScale(scale.value);
      const nextX = clamp(savedX.value + event.translationX, -panLimit, panLimit);
      const nextY = clamp(savedY.value + event.translationY, -panLimit, panLimit);
      offsetX.value = nextX;
      offsetY.value = nextY;
      runOnJS(syncTransformRef)(scale.value, nextX, nextY);
    })
    .onEnd(() => {
      savedX.value = offsetX.value;
      savedY.value = offsetY.value;
      runOnJS(syncTransformRef)(scale.value, offsetX.value, offsetY.value);
    });

  const pinchGesture = Gesture.Pinch()
    .onUpdate((event) => {
      const nextScale = clamp(savedScale.value * event.scale, MIN_SCALE, MAX_SCALE);
      const panLimit = maxPanForScale(nextScale);
      const nextX = clamp(offsetX.value, -panLimit, panLimit);
      const nextY = clamp(offsetY.value, -panLimit, panLimit);
      scale.value = nextScale;
      offsetX.value = nextX;
      offsetY.value = nextY;
      runOnJS(syncTransformRef)(nextScale, nextX, nextY);
    })
    .onEnd(() => {
      savedScale.value = scale.value;
      savedX.value = offsetX.value;
      savedY.value = offsetY.value;
      runOnJS(syncTransformRef)(scale.value, offsetX.value, offsetY.value);
    });

  const gesture = Gesture.Simultaneous(drawGesture, panGesture, pinchGesture);

  return (
      <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
        <View style={styles.backgroundGlowOne} />
        <View style={styles.backgroundGlowTwo} />

        <View style={styles.header}>
          <TouchableOpacity style={styles.iconButton} onPress={onBack}>
            <MaterialIcons name="arrow-back-ios-new" size={18} color="#30404D" />
          </TouchableOpacity>

          <View style={styles.headerCenter}>
            <Text style={styles.title}>Renk Terapisi</Text>
            <Text style={styles.subtitle}>Grid tabanli cizim, kaydetme ve PNG paylasim</Text>
          </View>

          <TouchableOpacity style={styles.iconButton} onPress={() => setLibraryVisible(true)}>
            <MaterialIcons name="folder-open" size={20} color="#30404D" />
          </TouchableOpacity>
        </View>

        <View style={styles.heroCard}>
          <View>
            <Text style={styles.heroLabel}>Bugunku akisin</Text>
            <Text style={styles.heroValue}>%{percent}</Text>
            <Text style={styles.heroCaption}>{motivationMessage}</Text>
          </View>
          <View style={styles.heroRight}>
            <Text style={styles.bestBadge}>En iyi %{bestProgress}</Text>
            <View style={styles.progressTrack}>
              <View style={[styles.progressFill, { width: `${percent}%`, backgroundColor: selectedColor }]} />
            </View>
            <Text style={styles.progressMeta}>{filledCount} / {metrics.totalCells} kare boyandi</Text>
          </View>
        </View>

        <View style={styles.topControls}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.gridOptions}>
            {GRID_OPTIONS.map((size) => (
              <TouchableOpacity
                key={size}
                style={[styles.gridChip, gridSize === size && styles.gridChipActive]}
                onPress={() => resetWorkspace(size)}
              >
                <Text style={[styles.gridChipText, gridSize === size && styles.gridChipTextActive]}>{size}x{size}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          <View style={styles.quickActions}>
            <TouchableOpacity style={styles.smallIconButton} onPress={undo} disabled={!undoStack.length}>
              <MaterialIcons name="undo" size={18} color={undoStack.length ? "#30404D" : "#B7C0CD"} />
            </TouchableOpacity>
            <TouchableOpacity style={styles.smallIconButton} onPress={redo} disabled={!redoStack.length}>
              <MaterialIcons name="redo" size={18} color={redoStack.length ? "#30404D" : "#B7C0CD"} />
            </TouchableOpacity>
            <TouchableOpacity style={styles.smallIconButton} onPress={() => setSheetVisible(true)}>
              <MaterialIcons name="tune" size={18} color="#30404D" />
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.canvasSection}>
          <Animated.View style={[styles.canvasAura, auraStyle]} />
          <View
            ref={canvasViewportRef}
            style={[styles.canvasViewport, { width: metrics.boardSize, height: metrics.boardSize }]}
            onLayout={measureCanvasBounds}
            collapsable={false}
          >
            <GestureDetector gesture={gesture}>
              <Animated.View style={[styles.canvasTransform, canvasStyle]}>
                <View
                  ref={exportRef}
                  style={[styles.exportCard, { width: metrics.boardSize, height: metrics.boardSize }]}
                  collapsable={false}
                >
                  <Svg width={metrics.boardSize} height={metrics.boardSize} viewBox={`0 0 ${metrics.viewBox} ${metrics.viewBox}`}>
                    <Defs>
                      <Pattern id="therapyGrid" width={metrics.cell} height={metrics.cell} patternUnits="userSpaceOnUse">
                        <Rect width={metrics.cell} height={metrics.cell} fill="#FFFFFF" />
                        <Line x1="0" y1="0" x2={metrics.cell} y2="0" stroke="#DDE5EE" strokeWidth="1" />
                        <Line x1="0" y1="0" x2="0" y2={metrics.cell} stroke="#DDE5EE" strokeWidth="1" />
                      </Pattern>
                    </Defs>

                    <Rect x="0" y="0" width={metrics.viewBox} height={metrics.viewBox} rx="36" fill="url(#therapyGrid)" />
                    {filledRects}
                  </Svg>
                </View>
              </Animated.View>
            </GestureDetector>
          </View>

          <View style={styles.zoomControls}>
            <TouchableOpacity style={styles.zoomButton} onPress={zoomIn}>
              <MaterialIcons name="add" size={20} color="#30404D" />
            </TouchableOpacity>
            <TouchableOpacity style={styles.zoomButton} onPress={zoomOut}>
              <MaterialIcons name="remove" size={20} color="#30404D" />
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.footerBar}>
          <TouchableOpacity
            activeOpacity={0.9}
            style={styles.previewWrap}
            onPress={() => setSheetVisible(true)}
          >
            <View style={[styles.colorPreview, tool === "erase" && styles.eraserPreview, { backgroundColor: tool === "erase" ? "#F3F6F9" : selectedColor }]}>
              {tool === "erase" ? <MaterialIcons name="auto-fix-off" size={18} color="#738092" /> : null}
            </View>
            <View>
              <Text style={styles.previewLabel}>Secili arac</Text>
              <Text style={styles.previewValue}>{tool === "erase" ? "Silgi" : selectedColor}</Text>
              <Text style={styles.previewHint}>Dokun ve paletten renk sec</Text>
            </View>
          </TouchableOpacity>

          <View style={styles.footerActions}>
            <TouchableOpacity style={styles.secondaryButton} onPress={clearAll}>
              <MaterialIcons name="layers-clear" size={18} color="#6D7786" />
              <Text style={styles.secondaryButtonText}>Temizle</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.primaryButton} onPress={exportAndShare}>
              <MaterialIcons name="ios-share" size={18} color="#FFF" />
              <Text style={styles.primaryButtonText}>Paylas</Text>
            </TouchableOpacity>
          </View>
        </View>

        <Modal transparent animationType="slide" visible={sheetVisible} onRequestClose={() => setSheetVisible(false)}>
          <Pressable style={styles.modalOverlay} onPress={() => setSheetVisible(false)}>
            <Pressable style={styles.sheetCard}>
              <View style={styles.sheetHandle} />
              <View style={styles.sheetHeader}>
                <View>
                  <Text style={styles.sheetTitle}>Renk ve arac paneli</Text>
                  <Text style={styles.sheetSubtitle}>HEX, RGB, palette ve son kullanilan renkler</Text>
                </View>
                <TouchableOpacity style={styles.sheetClose} onPress={() => setSheetVisible(false)}>
                  <MaterialIcons name="close" size={18} color="#526071" />
                </TouchableOpacity>
              </View>

              <View style={styles.toolsRow}>
                {tools.map((item) => (
                  <ToolButton
                    key={item.key}
                    icon={item.icon}
                    label={item.label}
                    active={tool === item.key}
                    onPress={() => setTool(item.key)}
                  />
                ))}
              </View>

              <View style={styles.previewCard}>
                <View style={[styles.previewBubble, { backgroundColor: tool === "erase" ? "#F3F6F9" : selectedColor }]}>
                  {tool === "erase" ? <MaterialIcons name="auto-fix-off" size={24} color="#738092" /> : null}
                </View>
                <View style={styles.previewTextWrap}>
                  <Text style={styles.previewCardTitle}>Canli onizleme</Text>
                  <Text style={styles.previewCardSubtitle}>
                    {tool === "erase" ? "Silgi aktif. Surerken kareler temizlenir." : `${selectedColor} aktif.`}
                  </Text>
                </View>
              </View>

              <Text style={styles.sectionLabel}>Hazir palette</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.swatchRow}>
                {PRESET_COLORS.map((color) => (
                  <TouchableOpacity
                    key={color}
                    style={[styles.swatch, { backgroundColor: color }, selectedColor === color && tool === "paint" && styles.swatchActive]}
                    onPress={() => selectColor(color)}
                  />
                ))}
              </ScrollView>

              <Text style={styles.sectionLabel}>Son kullanilan renkler</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.swatchRow}>
                {recentColors.map((color) => (
                  <TouchableOpacity
                    key={color}
                    style={[styles.swatch, { backgroundColor: color }, selectedColor === color && tool === "paint" && styles.swatchActive]}
                    onPress={() => selectColor(color)}
                  />
                ))}
              </ScrollView>

              <View style={styles.toggleRow}>
                <View>
                  <Text style={styles.toggleTitle}>Rahatlatici mod</Text>
                  <Text style={styles.toggleSubtitle}>Hafif animasyon ve haptic geri bildirim</Text>
                </View>
                <TouchableOpacity
                  style={[styles.toggleButton, relaxingMode && styles.toggleButtonActive]}
                  onPress={() => setRelaxingMode((prev) => !prev)}
                >
                  <Text style={[styles.toggleButtonText, relaxingMode && styles.toggleButtonTextActive]}>
                    {relaxingMode ? "Acik" : "Kapali"}
                  </Text>
                </TouchableOpacity>
              </View>

              <View style={styles.toggleRow}>
                <View>
                  <Text style={styles.toggleTitle}>Arka plan ambiyansi</Text>
                  <Text style={styles.toggleSubtitle}>Yerel ambient ses dongusu</Text>
                </View>
                <TouchableOpacity
                  style={[styles.toggleButton, ambientEnabled && styles.toggleButtonActive]}
                  onPress={() => setAmbientEnabled((prev) => !prev)}
                >
                  <Text style={[styles.toggleButtonText, ambientEnabled && styles.toggleButtonTextActive]}>
                    {ambientEnabled ? "Calıyor" : "Sessiz"}
                  </Text>
                </TouchableOpacity>
              </View>

              <Text style={styles.sectionLabel}>Kayit</Text>
              <TextInput
                value={drawingName}
                onChangeText={setDrawingName}
                placeholder="Cizime bir isim ver"
                placeholderTextColor="#A8B3C0"
                style={styles.input}
              />

              <View style={styles.saveRow}>
                <TouchableOpacity style={styles.secondaryButtonWide} onPress={saveDrawing}>
                  <MaterialIcons name="save-alt" size={18} color="#506070" />
                  <Text style={styles.secondaryButtonText}>Kaydet</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.primaryButtonWide} onPress={() => setLibraryVisible(true)}>
                  <MaterialIcons name="collections-bookmark" size={18} color="#FFF" />
                  <Text style={styles.primaryButtonText}>Kayitlari ac</Text>
                </TouchableOpacity>
              </View>
            </Pressable>
          </Pressable>
        </Modal>

        <Modal transparent animationType="fade" visible={libraryVisible} onRequestClose={() => setLibraryVisible(false)}>
          <Pressable style={styles.modalOverlay} onPress={() => setLibraryVisible(false)}>
            <Pressable style={styles.libraryCard}>
              <View style={styles.sheetHeader}>
                <View>
                  <Text style={styles.sheetTitle}>Kaydedilen cizimler</Text>
                  <Text style={styles.sheetSubtitle}>Kaydi acip duzenlemeye devam edebilirsin</Text>
                </View>
                <TouchableOpacity style={styles.sheetClose} onPress={() => setLibraryVisible(false)}>
                  <MaterialIcons name="close" size={18} color="#526071" />
                </TouchableOpacity>
              </View>

              <ScrollView style={styles.savedList} showsVerticalScrollIndicator={false}>
                {savedDrawings.length ? (
                  savedDrawings.map((item) => (
                    <SavedDrawingCard
                      key={item.id}
                      item={item}
                      onLoad={loadDrawing}
                      onDelete={deleteDrawing}
                    />
                  ))
                ) : (
                  <View style={styles.emptyState}>
                    <MaterialIcons name="auto-awesome" size={24} color="#90A0B5" />
                    <Text style={styles.emptyTitle}>Henuz kayit yok</Text>
                    <Text style={styles.emptyText}>Ilk cizimini kaydedip burada tekrar acabilirsin.</Text>
                  </View>
                )}
              </ScrollView>
            </Pressable>
          </Pressable>
        </Modal>
      </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: "#F7F4EF",
  },
  backgroundGlowOne: {
    position: "absolute",
    top: -40,
    right: -20,
    width: 180,
    height: 180,
    borderRadius: 90,
    backgroundColor: "rgba(255, 214, 186, 0.45)",
  },
  backgroundGlowTwo: {
    position: "absolute",
    bottom: 130,
    left: -30,
    width: 220,
    height: 220,
    borderRadius: 110,
    backgroundColor: "rgba(193, 224, 214, 0.32)",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 18,
    paddingTop: 6,
  },
  iconButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.76)",
    borderWidth: 1,
    borderColor: "rgba(203,213,225,0.7)",
  },
  headerCenter: {
    flex: 1,
    alignItems: "center",
    paddingHorizontal: 10,
  },
  title: {
    fontFamily: FONT_BOLD,
    fontSize: 20,
    color: "#22313F",
  },
  subtitle: {
    marginTop: 3,
    fontFamily: FONT,
    fontSize: 12,
    color: "#738092",
    textAlign: "center",
  },
  heroCard: {
    marginHorizontal: 18,
    marginTop: 16,
    padding: 18,
    borderRadius: 24,
    backgroundColor: "rgba(255,255,255,0.82)",
    borderWidth: 1,
    borderColor: "rgba(226,232,240,0.85)",
    shadowColor: "#748091",
    shadowOpacity: 0.12,
    shadowRadius: 18,
    elevation: 5,
    flexDirection: "row",
    gap: 16,
  },
  heroLabel: {
    fontFamily: FONT_MEDIUM,
    color: "#7A8594",
    fontSize: 12,
  },
  heroValue: {
    marginTop: 6,
    fontFamily: FONT_BOLD,
    fontSize: 34,
    color: "#243442",
  },
  heroCaption: {
    marginTop: 6,
    width: 120,
    fontFamily: FONT,
    fontSize: 12,
    lineHeight: 18,
    color: "#5B6472",
  },
  heroRight: {
    flex: 1,
    justifyContent: "center",
  },
  bestBadge: {
    alignSelf: "flex-start",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: "#EEF3F8",
    color: "#5B6472",
    fontFamily: FONT_MEDIUM,
    fontSize: 12,
  },
  progressTrack: {
    marginTop: 18,
    height: 8,
    borderRadius: 999,
    backgroundColor: "#E6ECF2",
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
    borderRadius: 999,
  },
  progressMeta: {
    marginTop: 10,
    fontFamily: FONT,
    color: "#7A8594",
    fontSize: 12,
  },
  topControls: {
    marginTop: 14,
    paddingHorizontal: 18,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  gridOptions: {
    gap: 10,
    paddingRight: 14,
  },
  gridChip: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.7)",
    borderWidth: 1,
    borderColor: "#D9E2EC",
  },
  gridChipActive: {
    backgroundColor: "#273545",
    borderColor: "#273545",
  },
  gridChipText: {
    fontFamily: FONT_MEDIUM,
    color: "#526071",
    fontSize: 12,
  },
  gridChipTextActive: {
    color: "#FFF",
  },
  quickActions: {
    flexDirection: "row",
    gap: 8,
  },
  smallIconButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.76)",
    borderWidth: 1,
    borderColor: "#D9E2EC",
  },
  canvasSection: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  canvasAura: {
    position: "absolute",
    width: BASE_CANVAS + 44,
    height: BASE_CANVAS + 44,
    borderRadius: 36,
    backgroundColor: "#D7EAE1",
  },
  canvasViewport: {
    borderRadius: 32,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  canvasTransform: {
    alignItems: "center",
    justifyContent: "center",
  },
  exportCard: {
    borderRadius: 32,
    backgroundColor: "#FFFFFF",
    overflow: "hidden",
    shadowColor: "#8A97A8",
    shadowOpacity: 0.18,
    shadowRadius: 22,
    elevation: 9,
  },
  zoomControls: {
    position: "absolute",
    right: 18,
    bottom: 8,
    gap: 10,
  },
  zoomButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: "rgba(255,255,255,0.9)",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#D9E2EC",
  },
  footerBar: {
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  previewWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    flex: 1,
  },
  colorPreview: {
    width: 56,
    height: 56,
    borderRadius: 20,
    borderWidth: 4,
    borderColor: "rgba(255,255,255,0.92)",
    shadowColor: "#8793A1",
    shadowOpacity: 0.14,
    shadowRadius: 14,
    elevation: 5,
    alignItems: "center",
    justifyContent: "center",
  },
  eraserPreview: {
    borderColor: "#E4EBF2",
  },
  previewLabel: {
    fontFamily: FONT,
    fontSize: 12,
    color: "#7A8594",
  },
  previewValue: {
    marginTop: 4,
    fontFamily: FONT_BOLD,
    fontSize: 14,
    color: "#243442",
  },
  previewHint: {
    marginTop: 2,
    fontFamily: FONT_MEDIUM,
    fontSize: 11,
    color: "#7A8594",
  },
  footerActions: {
    flexDirection: "row",
    gap: 10,
  },
  secondaryButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: "rgba(255,255,255,0.82)",
    borderWidth: 1,
    borderColor: "#D9E2EC",
  },
  secondaryButtonText: {
    fontFamily: FONT_MEDIUM,
    color: "#5E6A79",
    fontSize: 13,
  },
  primaryButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 18,
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: "#273545",
  },
  primaryButtonText: {
    fontFamily: FONT_BOLD,
    color: "#FFF",
    fontSize: 13,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(22, 31, 42, 0.28)",
    justifyContent: "flex-end",
  },
  sheetCard: {
    backgroundColor: "#F8F5F1",
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 22,
    maxHeight: height * 0.83,
  },
  sheetHandle: {
    alignSelf: "center",
    width: 56,
    height: 6,
    borderRadius: 999,
    backgroundColor: "#D5DDE6",
    marginBottom: 14,
  },
  sheetHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 16,
  },
  sheetTitle: {
    fontFamily: FONT_BOLD,
    fontSize: 18,
    color: "#243442",
  },
  sheetSubtitle: {
    marginTop: 3,
    fontFamily: FONT,
    fontSize: 12,
    color: "#7A8594",
  },
  sheetClose: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "#EEF3F8",
    alignItems: "center",
    justifyContent: "center",
  },
  toolsRow: {
    flexDirection: "row",
    gap: 10,
  },
  toolButton: {
    flex: 1,
    minHeight: 46,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#D9E2EC",
    backgroundColor: "#FFFFFF",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  toolButtonActive: {
    backgroundColor: "#273545",
    borderColor: "#273545",
  },
  toolButtonText: {
    fontFamily: FONT_MEDIUM,
    color: "#5E6A79",
  },
  toolButtonTextActive: {
    color: "#FFF",
  },
  previewCard: {
    marginTop: 16,
    borderRadius: 22,
    padding: 14,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  previewBubble: {
    width: 56,
    height: 56,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 4,
    borderColor: "#F1F5F9",
  },
  previewTextWrap: {
    flex: 1,
  },
  previewCardTitle: {
    fontFamily: FONT_BOLD,
    fontSize: 14,
    color: "#243442",
  },
  previewCardSubtitle: {
    marginTop: 4,
    fontFamily: FONT,
    lineHeight: 18,
    color: "#6D7786",
    fontSize: 12,
  },
  sectionLabel: {
    marginTop: 18,
    marginBottom: 10,
    fontFamily: FONT_BOLD,
    fontSize: 13,
    color: "#43505E",
  },
  swatchRow: {
    gap: 10,
    paddingRight: 14,
  },
  swatch: {
    width: 40,
    height: 40,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: "#FFFFFF",
    shadowColor: "#8A97A8",
    shadowOpacity: 0.12,
    shadowRadius: 8,
    elevation: 3,
  },
  swatchActive: {
    borderColor: "#273545",
    transform: [{ scale: 1.08 }],
  },
  input: {
    height: 48,
    borderRadius: 16,
    paddingHorizontal: 14,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#D9E2EC",
    fontFamily: FONT_MEDIUM,
    color: "#243442",
  },
  toggleRow: {
    marginTop: 18,
    padding: 14,
    borderRadius: 20,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  toggleTitle: {
    fontFamily: FONT_BOLD,
    fontSize: 13,
    color: "#354252",
  },
  toggleSubtitle: {
    marginTop: 4,
    fontFamily: FONT,
    fontSize: 12,
    color: "#7A8594",
  },
  toggleButton: {
    minWidth: 74,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 999,
    backgroundColor: "#EEF3F8",
    alignItems: "center",
  },
  toggleButtonActive: {
    backgroundColor: "#273545",
  },
  toggleButtonText: {
    fontFamily: FONT_BOLD,
    color: "#5E6A79",
    fontSize: 12,
  },
  toggleButtonTextActive: {
    color: "#FFF",
  },
  saveRow: {
    marginTop: 16,
    flexDirection: "row",
    gap: 10,
  },
  secondaryButtonWide: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderRadius: 18,
    paddingVertical: 14,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#D9E2EC",
  },
  primaryButtonWide: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderRadius: 18,
    paddingVertical: 14,
    backgroundColor: "#273545",
  },
  libraryCard: {
    marginHorizontal: 18,
    marginBottom: 28,
    borderRadius: 28,
    backgroundColor: "#F8F5F1",
    padding: 18,
    maxHeight: height * 0.7,
  },
  savedList: {
    minHeight: 180,
  },
  savedCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 14,
    borderRadius: 20,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    marginBottom: 10,
  },
  savedPreview: {
    width: 52,
    height: 52,
    borderRadius: 18,
    backgroundColor: "#EEF3F8",
    alignItems: "center",
    justifyContent: "center",
  },
  savedPreviewText: {
    fontFamily: FONT_BOLD,
    color: "#43505E",
    fontSize: 12,
  },
  savedBody: {
    flex: 1,
  },
  savedTitle: {
    fontFamily: FONT_BOLD,
    color: "#243442",
    fontSize: 14,
  },
  savedMeta: {
    marginTop: 4,
    fontFamily: FONT,
    color: "#7A8594",
    fontSize: 12,
  },
  savedAction: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#EEF4FF",
  },
  savedDelete: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FFF1F1",
  },
  emptyState: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 36,
  },
  emptyTitle: {
    marginTop: 10,
    fontFamily: FONT_BOLD,
    fontSize: 15,
    color: "#43505E",
  },
  emptyText: {
    marginTop: 6,
    fontFamily: FONT,
    fontSize: 12,
    color: "#7A8594",
    textAlign: "center",
  },
});
