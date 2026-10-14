import apiClient from "../lib/apiClient";

const ALLOWED_GAMES = new Set(["2048", "snake", "color_therapy", "memory", "stroop"]);

const normalizeScore = (value) => {
  const numeric = Number(value);
  if (!Number.isFinite(numeric) || numeric < 0) return 0;
  return Math.round(numeric);
};

export async function fetchGameScores() {
  try {
    const { data } = await apiClient.get("/game-scores");
    return data && typeof data === "object" ? data : {};
  } catch {
    return {};
  }
}

export async function fetchGameBestScore(game) {
  if (!ALLOWED_GAMES.has(game)) return 0;
  const scores = await fetchGameScores();
  return normalizeScore(scores?.[game]?.best_score ?? scores?.[game]?.bestScore ?? 0);
}

export async function syncGameBestScore(game, bestScore, payload = {}) {
  if (!ALLOWED_GAMES.has(game)) return null;

  try {
    const { data } = await apiClient.post("/game-scores", {
      game,
      best_score: normalizeScore(bestScore),
      payload,
    });
    return data ?? null;
  } catch {
    return null;
  }
}
