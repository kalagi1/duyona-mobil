import AsyncStorage from "@react-native-async-storage/async-storage";
import { MaterialIcons } from "@expo/vector-icons";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Animated,
  Dimensions,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { fetchGameBestScore, syncGameBestScore } from "../../src/services/gameScores";

const BEST_KEY = "@duyona_2048_best";
const PRIMARY = "#A34A38";
const { width } = Dimensions.get("window");
const GRID_SIZE = 4;
const CELL_GAP = 8;
const BOARD_SIZE = Math.min(width - 32, 380);
const CELL_SIZE = (BOARD_SIZE - (GRID_SIZE + 1) * CELL_GAP) / GRID_SIZE;
const ANIM_MS = 110;

let nextTileId = 1;
const uid = () => nextTileId++;

const tx = (col) => col * (CELL_SIZE + CELL_GAP) + CELL_GAP;
const ty = (row) => row * (CELL_SIZE + CELL_GAP) + CELL_GAP;

const TILE_COLORS = {
  2: { bg: "#eee4da", fg: "#776e65" },
  4: { bg: "#ede0c8", fg: "#776e65" },
  8: { bg: "#f2b179", fg: "#f9f6f2" },
  16: { bg: "#f59563", fg: "#f9f6f2" },
  32: { bg: "#f67c5f", fg: "#f9f6f2" },
  64: { bg: "#f65e3b", fg: "#f9f6f2" },
  128: { bg: "#edcf72", fg: "#f9f6f2" },
  256: { bg: "#edcc61", fg: "#f9f6f2" },
  512: { bg: "#edc850", fg: "#f9f6f2" },
  1024: { bg: "#edc53f", fg: "#f9f6f2" },
  2048: { bg: "#edc22e", fg: "#f9f6f2" },
};

function slideRow(row) {
  const tiles = row.filter(Boolean);
  const result = [];
  const merges = [];
  let score = 0;
  let index = 0;

  while (index < tiles.length) {
    if (index + 1 < tiles.length && tiles[index].value === tiles[index + 1].value) {
      const value = tiles[index].value * 2;
      score += value;
      merges.push({ into: tiles[index].id, from: tiles[index + 1].id, value });
      result.push({ ...tiles[index], value });
      index += 2;
    } else {
      result.push({ ...tiles[index] });
      index += 1;
    }
  }

  const out = [...result];
  while (out.length < GRID_SIZE) out.push(null);
  return { result: out, merges, score };
}

function applyMove(tiles, dir) {
  let rotated = tiles.map((tile) => {
    if (dir === "right") return { ...tile, col: GRID_SIZE - 1 - tile.col };
    if (dir === "up") return { ...tile, row: tile.col, col: tile.row };
    if (dir === "down") {
      return { ...tile, row: GRID_SIZE - 1 - tile.col, col: GRID_SIZE - 1 - tile.row };
    }
    return { ...tile };
  });

  const grid = Array.from({ length: GRID_SIZE }, () => Array(GRID_SIZE).fill(null));
  rotated.forEach((tile) => {
    grid[tile.row][tile.col] = tile;
  });

  const allMerges = [];
  let totalScore = 0;
  let moved = false;
  const newGrid = [];

  for (let rowIndex = 0; rowIndex < GRID_SIZE; rowIndex += 1) {
    const { result, merges, score } = slideRow(grid[rowIndex]);
    allMerges.push(...merges);
    totalScore += score;
    const row = result.map((tile, colIndex) => (tile ? { ...tile, row: rowIndex, col: colIndex } : null));
    grid[rowIndex].forEach((tile, colIndex) => {
      if ((tile === null) !== (row[colIndex] === null)) moved = true;
      else if (tile && row[colIndex] && tile.id !== row[colIndex].id) moved = true;
      else if (tile && row[colIndex] && tile.col !== row[colIndex].col) moved = true;
    });
    newGrid.push(row);
  }

  let next = newGrid.flat().filter(Boolean);
  next = next.map((tile) => {
    if (dir === "right") return { ...tile, col: GRID_SIZE - 1 - tile.col };
    if (dir === "up") return { ...tile, row: tile.col, col: tile.row };
    if (dir === "down") {
      return { ...tile, row: GRID_SIZE - 1 - tile.col, col: GRID_SIZE - 1 - tile.row };
    }
    return tile;
  });

  return { next, merges: allMerges, score: totalScore, moved };
}

function spawnTile(tiles) {
  const occupied = new Set(tiles.map((tile) => `${tile.row},${tile.col}`));
  const empty = [];
  for (let row = 0; row < GRID_SIZE; row += 1) {
    for (let col = 0; col < GRID_SIZE; col += 1) {
      if (!occupied.has(`${row},${col}`)) empty.push([row, col]);
    }
  }
  const [row, col] = empty[Math.floor(Math.random() * empty.length)];
  return { id: uid(), value: Math.random() < 0.9 ? 2 : 4, row, col };
}

function initTiles() {
  const first = {
    id: uid(),
    value: 2,
    row: Math.floor(Math.random() * GRID_SIZE),
    col: Math.floor(Math.random() * GRID_SIZE),
  };
  return [first, spawnTile([first])];
}

function isOver(tiles) {
  if (tiles.length < GRID_SIZE * GRID_SIZE) return false;
  const grid = Array.from({ length: GRID_SIZE }, () => Array(GRID_SIZE).fill(0));
  tiles.forEach((tile) => {
    grid[tile.row][tile.col] = tile.value;
  });
  for (let row = 0; row < GRID_SIZE; row += 1) {
    for (let col = 0; col < GRID_SIZE; col += 1) {
      if (col + 1 < GRID_SIZE && grid[row][col] === grid[row][col + 1]) return false;
      if (row + 1 < GRID_SIZE && grid[row][col] === grid[row + 1][col]) return false;
    }
  }
  return true;
}

function AnimTile({ tile, posMap, scaleMap }) {
  const pos = posMap.current.get(tile.id);
  const scale = scaleMap.current.get(tile.id);
  if (!pos || !scale) return null;
  const colors = TILE_COLORS[tile.value] || { bg: "#3c3a32", fg: "#f9f6f2" };
  const fontSize = tile.value >= 1024 ? 20 : tile.value >= 128 ? 25 : 32;
  return (
    <Animated.View
      style={[
        styles2048.tile,
        { width: CELL_SIZE, height: CELL_SIZE, backgroundColor: colors.bg },
        { transform: [{ translateX: pos.x }, { translateY: pos.y }, { scale }] },
      ]}
    >
      <Text style={[styles2048.tileText, { color: colors.fg, fontSize }]}>{tile.value}</Text>
    </Animated.View>
  );
}

export default function Game2048({ onBack }) {
  const [tiles, setTiles] = useState(() => initTiles());
  const [dyingTiles, setDyingTiles] = useState([]);
  const [score, setScore] = useState(0);
  const [best, setBest] = useState(0);
  const [gameOver, setGameOver] = useState(false);

  const posMap = useRef(new Map());
  const scaleMap = useRef(new Map());
  const isAnimating = useRef(false);
  const touchStart = useRef(null);

  const ensureAnim = (tile, scaleInit = 1) => {
    if (!posMap.current.has(tile.id)) {
      posMap.current.set(tile.id, new Animated.ValueXY({ x: tx(tile.col), y: ty(tile.row) }));
      scaleMap.current.set(tile.id, new Animated.Value(scaleInit));
    }
  };

  useEffect(() => {
    StatusBar.setBackgroundColor("#ffffff");
    StatusBar.setBarStyle("dark-content");
    return () => {
      StatusBar.setBackgroundColor("#f8f6f6");
      StatusBar.setBarStyle("dark-content");
    };
  }, []);

  useEffect(() => {
    let active = true;

    const loadBest = async () => {
      const localBest = parseInt((await AsyncStorage.getItem(BEST_KEY)) || "0", 10) || 0;
      const remoteBest = await fetchGameBestScore("2048");
      const mergedBest = Math.max(localBest, remoteBest);

      if (!active) return;
      setBest(mergedBest);

      if (mergedBest > localBest) {
        AsyncStorage.setItem(BEST_KEY, String(mergedBest));
      }

      if (localBest > remoteBest) {
        syncGameBestScore("2048", localBest, { source: "mobile" });
      }
    };

    loadBest();

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    tiles.forEach((tile) => {
      ensureAnim(tile, 0);
      Animated.spring(scaleMap.current.get(tile.id), {
        toValue: 1,
        useNativeDriver: true,
        damping: 14,
      }).start();
    });
    // Initial tile animation only runs once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const restart = useCallback(() => {
    posMap.current.clear();
    scaleMap.current.clear();
    isAnimating.current = false;
    const fresh = initTiles();
    fresh.forEach((tile) => {
      ensureAnim(tile, 0);
      Animated.spring(scaleMap.current.get(tile.id), {
        toValue: 1,
        useNativeDriver: true,
        damping: 14,
      }).start();
    });
    setTiles(fresh);
    setDyingTiles([]);
    setScore(0);
    setGameOver(false);
  }, []);

  const handleMove = useCallback((dir) => {
    if (gameOver || isAnimating.current) return;
    const { next, merges, score: gained, moved } = applyMove(tiles, dir);
    if (!moved) return;

    isAnimating.current = true;
    const newTile = spawnTile(next);
    ensureAnim(newTile, 0);

    const dyingIds = new Set(merges.map((merge) => merge.from));
    const dying = tiles.filter((tile) => dyingIds.has(tile.id));
    next.forEach((tile) => ensureAnim(tile));

    const slideAnims = next.map((tile) => {
      const pos = posMap.current.get(tile.id);
      return Animated.parallel([
        Animated.timing(pos.x, { toValue: tx(tile.col), duration: ANIM_MS, useNativeDriver: true }),
        Animated.timing(pos.y, { toValue: ty(tile.row), duration: ANIM_MS, useNativeDriver: true }),
      ]);
    });

    const dyingAnims = dying.map((tile) => {
      const merge = merges.find((item) => item.from === tile.id);
      const target = next.find((item) => item.id === merge.into);
      const pos = posMap.current.get(tile.id);
      return Animated.parallel([
        Animated.timing(pos.x, { toValue: tx(target.col), duration: ANIM_MS, useNativeDriver: true }),
        Animated.timing(pos.y, { toValue: ty(target.row), duration: ANIM_MS, useNativeDriver: true }),
      ]);
    });

    const allNext = [...next, newTile];
    setDyingTiles(dying);
    setTiles(allNext);
    setScore((current) => {
      const nextScore = current + gained;
      setBest((currentBest) => {
        const nextBest = Math.max(currentBest, nextScore);
        if (nextBest > currentBest) {
          AsyncStorage.setItem(BEST_KEY, String(nextBest));
          syncGameBestScore("2048", nextBest, { source: "mobile", last_score: nextScore });
        }
        return nextBest;
      });
      return nextScore;
    });

    Animated.parallel([...slideAnims, ...dyingAnims]).start(() => {
      dying.forEach((tile) => {
        posMap.current.delete(tile.id);
        scaleMap.current.delete(tile.id);
      });
      setDyingTiles([]);

      merges.forEach((merge) => {
        const scale = scaleMap.current.get(merge.into);
        if (scale) {
          Animated.sequence([
            Animated.timing(scale, { toValue: 1.15, duration: 70, useNativeDriver: true }),
            Animated.timing(scale, { toValue: 1, duration: 70, useNativeDriver: true }),
          ]).start();
        }
      });

      Animated.spring(scaleMap.current.get(newTile.id), {
        toValue: 1,
        useNativeDriver: true,
        damping: 14,
      }).start();

      isAnimating.current = false;
      if (isOver(allNext)) {
        setGameOver(true);
      }
    });
  }, [tiles, gameOver]);

  const onTouchStart = (event) => {
    touchStart.current = {
      x: event.nativeEvent.pageX,
      y: event.nativeEvent.pageY,
    };
  };

  const onTouchEnd = (event) => {
    if (!touchStart.current) return;
    const dx = event.nativeEvent.pageX - touchStart.current.x;
    const dy = event.nativeEvent.pageY - touchStart.current.y;
    touchStart.current = null;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 20) return;
    if (Math.abs(dx) > Math.abs(dy)) handleMove(dx > 0 ? "right" : "left");
    else handleMove(dy > 0 ? "down" : "up");
  };

  const renderTiles = [...tiles, ...dyingTiles];

  return (
    <SafeAreaView style={styles2048.safeArea} edges={["top", "bottom"]}>
      <View style={styles2048.container}>
        <View style={styles2048.headerShell}>
          <View style={styles2048.header}>
            <TouchableOpacity style={styles2048.backBtn} onPress={onBack}>
              <MaterialIcons name="arrow-back-ios-new" size={18} color="#111827" />
            </TouchableOpacity>
            <View style={styles2048.titleWrap}>
              <Text style={styles2048.title}>2048</Text>
              <Text style={styles2048.subtitle}>Sayıları birleştir, ritmi koru</Text>
            </View>
            <TouchableOpacity style={styles2048.restartGhostBtn} onPress={restart}>
              <MaterialIcons name="refresh" size={18} color={PRIMARY} />
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles2048.content}>
          <View style={styles2048.scoreRow}>
            <View style={styles2048.scoreBoxPrimary}>
              <Text style={styles2048.scoreLabelPrimary}>PUAN</Text>
              <Text style={styles2048.scoreValPrimary}>{score}</Text>
            </View>
            <View style={styles2048.scoreBoxMuted}>
              <Text style={styles2048.scoreLabelMuted}>EN İYİ</Text>
              <Text style={styles2048.scoreValMuted}>{best}</Text>
            </View>
          </View>

          <View style={styles2048.infoPill}>
            <MaterialIcons name="swipe" size={15} color={PRIMARY} />
            <Text style={styles2048.infoText}>Hamle yapmak için tahtada kaydır</Text>
          </View>

          <View style={styles2048.boardCard}>
            <View style={styles2048.board} onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
              {Array.from({ length: GRID_SIZE }).map((_, row) =>
                Array.from({ length: GRID_SIZE }).map((_, col) => (
                  <View
                    key={`bg-${row}-${col}`}
                    style={[
                      styles2048.bgCell,
                      { top: ty(row), left: tx(col), width: CELL_SIZE, height: CELL_SIZE },
                    ]}
                  />
                ))
              )}

              {renderTiles.map((tile) => (
                <AnimTile key={tile.id} tile={tile} posMap={posMap} scaleMap={scaleMap} />
              ))}

              {gameOver ? (
                <View style={styles2048.overlay}>
                  <View style={styles2048.overlayCard}>
                    <Text style={styles2048.overTitle}>Oyun Bitti</Text>
                    <Text style={styles2048.overScore}>Puan: {score}</Text>
                    <TouchableOpacity style={styles2048.restartBtn} onPress={restart}>
                      <Text style={styles2048.restartBtnText}>Tekrar Oyna</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ) : null}
            </View>
          </View>

          <TouchableOpacity style={styles2048.restartBtnSecondary} onPress={restart}>
            <Text style={styles2048.restartBtnSecondaryText}>Yeniden Başlat</Text>
          </TouchableOpacity>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles2048 = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: "#FFFFFF" },
  container: { flex: 1, backgroundColor: "#FFFFFF" },
  headerShell: {
    backgroundColor: "#FFFFFF",
    paddingTop: 8,
    borderBottomWidth: 1,
    borderBottomColor: "#ECEFF3",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#DCE2EA",
  },
  titleWrap: {
    flex: 1,
    paddingHorizontal: 12,
  },
  title: { fontSize: 22, fontWeight: "900", color: "#111827" },
  subtitle: { fontSize: 12, fontWeight: "600", color: "#8A94A6", marginTop: 2 },
  restartGhostBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#FFF4ED",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#F5DDCF",
  },
  content: {
    alignItems: "center",
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 20,
  },
  scoreRow: { flexDirection: "row", gap: 12, marginBottom: 12 },
  scoreBoxPrimary: {
    backgroundColor: PRIMARY,
    borderRadius: 16,
    paddingHorizontal: 18,
    paddingVertical: 10,
    alignItems: "center",
    minWidth: 104,
  },
  scoreBoxMuted: {
    backgroundColor: "#F6F7F9",
    borderRadius: 16,
    paddingHorizontal: 18,
    paddingVertical: 10,
    alignItems: "center",
    minWidth: 104,
    borderWidth: 1,
    borderColor: "#ECEFF3",
  },
  scoreLabelPrimary: { fontSize: 10, fontWeight: "700", color: "rgba(255,255,255,0.72)", letterSpacing: 1 },
  scoreValPrimary: { fontSize: 20, fontWeight: "800", color: "#fff", marginTop: 2 },
  scoreLabelMuted: { fontSize: 10, fontWeight: "700", color: "#8A94A6", letterSpacing: 1 },
  scoreValMuted: { fontSize: 20, fontWeight: "800", color: "#111827", marginTop: 2 },
  infoPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#FFF4ED",
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: "#F5DDCF",
    marginBottom: 14,
  },
  infoText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#A95B35",
  },
  boardCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 28,
    borderWidth: 1,
    borderColor: "#ECEFF3",
    padding: 10,
    shadowColor: "#0F172A",
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.05,
    shadowRadius: 24,
    elevation: 3,
  },
  board: {
    width: BOARD_SIZE,
    height: BOARD_SIZE,
    backgroundColor: "#bbada0",
    borderRadius: 20,
    position: "relative",
    overflow: "hidden",
  },
  bgCell: { position: "absolute", backgroundColor: "#CDC1B4", borderRadius: 12 },
  tile: {
    position: "absolute",
    top: 0,
    left: 0,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  tileText: { fontWeight: "800" },
  overlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(17,24,39,0.74)",
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 24,
  },
  overlayCard: {
    width: "100%",
    maxWidth: 300,
    backgroundColor: "rgba(255,255,255,0.96)",
    borderRadius: 24,
    alignItems: "center",
    paddingVertical: 24,
    paddingHorizontal: 20,
  },
  overTitle: { fontSize: 28, fontWeight: "900", color: "#111827" },
  overScore: { fontSize: 18, fontWeight: "700", color: "#6B7280", marginTop: 8 },
  restartBtn: {
    marginTop: 16,
    backgroundColor: PRIMARY,
    paddingHorizontal: 26,
    paddingVertical: 12,
    borderRadius: 14,
  },
  restartBtnText: { color: "#fff", fontWeight: "800", fontSize: 15 },
  restartBtnSecondary: {
    marginTop: 16,
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#F5DDCF",
  },
  restartBtnSecondaryText: {
    color: PRIMARY,
    fontWeight: "800",
    fontSize: 14,
  },
});
