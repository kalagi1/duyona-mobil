export const SUDOKU_STATS_KEY = "@duyona_sudoku_stats_v2";

export const dateKeyOf = (date = new Date()) => {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
};

const previousDateKey = (key) => {
  const [y, m, d] = key.split("-").map(Number);
  return dateKeyOf(new Date(y, m - 1, d - 1));
};

export const emptySudokuStats = () => ({ wins: {}, bestTime: {}, daily: { lastDate: null, streak: 0, bestStreak: 0, times: {} } });

export const loadSudokuStats = async (storage) => {
  try {
    const parsed = JSON.parse(await storage.getItem(SUDOKU_STATS_KEY));
    const base = emptySudokuStats();
    return {
      wins: { ...base.wins, ...(parsed?.wins || {}) },
      bestTime: { ...base.bestTime, ...(parsed?.bestTime || {}) },
      daily: { ...base.daily, ...(parsed?.daily || {}), times: { ...(parsed?.daily?.times || {}) } },
    };
  } catch {
    return emptySudokuStats();
  }
};

// Bugünkü seri: dün ya da bugün oynandıysa sürer, daha eskiyse sıfırdır.
export const currentStreak = (stats, today = dateKeyOf()) => {
  const last = stats?.daily?.lastDate;
  if (!last) return 0;
  return last === today || last === previousDateKey(today) ? Number(stats.daily.streak) || 0 : 0;
};

export const recordSudokuWin = async (storage, { difficulty, mode, seconds, today = dateKeyOf() }) => {
  const stats = await loadSudokuStats(storage);
  stats.wins[difficulty] = (Number(stats.wins[difficulty]) || 0) + 1;
  const previousBest = Number(stats.bestTime[difficulty]) || 0;
  const record = seconds > 0 && (!previousBest || seconds < previousBest);
  if (record) stats.bestTime[difficulty] = seconds;
  if (mode === "daily" && !stats.daily.times[today]) {
    stats.daily.streak = stats.daily.lastDate === previousDateKey(today) ? (Number(stats.daily.streak) || 0) + 1 : 1;
    stats.daily.lastDate = today;
    stats.daily.bestStreak = Math.max(Number(stats.daily.bestStreak) || 0, stats.daily.streak);
    stats.daily.times[today] = seconds;
    const keep = Object.keys(stats.daily.times).sort().slice(-60);
    stats.daily.times = Object.fromEntries(keep.map((key) => [key, stats.daily.times[key]]));
  }
  try { await storage.setItem(SUDOKU_STATS_KEY, JSON.stringify(stats)); } catch { /* istatistik yazılamazsa oyun bozulmasın */ }
  return { record, streak: currentStreak(stats, today), stats };
};

export const formatSudokuTime = (seconds) => {
  const total = Math.max(0, Math.floor(Number(seconds) || 0));
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
};
