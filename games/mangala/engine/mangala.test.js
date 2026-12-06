// Vitest birim testleri — çalıştırma: games/mangala klasöründe `npx vitest run`
// Motor klasik script olduğu için globalThis.Mangala üzerinden okunur.
import { describe, it, expect } from 'vitest';
import './mangala.js';
import './ai.js';

const M = globalThis.Mangala;
const AI = globalThis.MangalaAI;
const sum = (b) => b.reduce((a, c) => a + c, 0);

// İnsan kuyuları 0-5, hazine 6, AI kuyuları 7-12, hazine 13
const st = (board, turn = 0) => M.createState(board, turn);

describe('Başlangıç', () => {
  it('her kuyuda 4 taş, hazineler 0, sıra insanda', () => {
    const s = M.createInitialState();
    expect(s.board).toEqual([4, 4, 4, 4, 4, 4, 0, 4, 4, 4, 4, 4, 4, 0]);
    expect(sum(s.board)).toBe(48);
    expect(s.turn).toBe(0);
    expect(s.over).toBe(false);
  });

  it('applyMove girdi state\'i değiştirmez', () => {
    const s = M.createInitialState();
    const copy = JSON.stringify(s);
    M.applyMove(s, 2);
    expect(JSON.stringify(s)).toBe(copy);
  });
});

describe('Dağıtım', () => {
  it('tek taşlı kuyu sağdaki kuyuya kayar', () => {
    const s = st([3, 0, 1, 2, 0, 0, 0, 4, 4, 4, 4, 4, 4, 0]);
    const { state, trace } = M.applyMove(s, 2);
    expect(state.board[2]).toBe(0);
    expect(state.board[3]).toBe(3);
    expect(trace.path).toEqual([3]);
    expect(sum(state.board)).toBe(sum(s.board));
    expect(state.turn).toBe(1);
  });

  it('çok taşta ilk taş aldığı kuyuya geri düşer', () => {
    const s = st([3, 0, 1, 0, 0, 0, 0, 4, 4, 4, 4, 4, 4, 0]);
    const { state, trace } = M.applyMove(s, 0);
    expect(trace.path).toEqual([0, 1, 2]);
    expect(state.board.slice(0, 3)).toEqual([1, 1, 2]);
  });

  it('14 taşlı turda başlangıç kuyusuna tekrar taş düşer, rakip hazinesi atlanır', () => {
    const s = st([14, 1, 1, 1, 1, 1, 0, 2, 2, 2, 2, 2, 2, 0]);
    const { state, trace } = M.applyMove(s, 0);
    expect(trace.path.length).toBe(14);
    expect(trace.path[0]).toBe(0);              // ilk taş kendi kuyusuna
    expect(trace.path[13]).toBe(0);             // son taş başlangıç kuyusuna
    expect(state.board).toEqual([2, 2, 2, 2, 2, 2, 1, 3, 3, 3, 3, 3, 3, 0]);
    expect(state.board[13]).toBe(0);            // AI hazinesi atlandı
    expect(sum(state.board)).toBe(31);
  });

  it('AI de insan hazinesini atlar', () => {
    const s = st([1, 1, 1, 1, 1, 1, 0, 14, 0, 0, 0, 0, 0, 0], 1);
    const { state, trace } = M.applyMove(s, 7);
    expect(trace.path.includes(6)).toBe(false);
    expect(state.board[6]).toBe(0);
    expect(trace.last).toBe(7);
    expect(sum(state.board)).toBe(20);
  });
});

describe('Kural 1: Ekstra hamle', () => {
  it('son taş kendi hazinesine düşerse sıra aynı oyuncuda kalır', () => {
    const s = st([1, 0, 0, 0, 0, 1, 0, 4, 4, 4, 4, 4, 4, 0]);
    const { state, trace } = M.applyMove(s, 5);
    expect(state.board[6]).toBe(1);
    expect(state.turn).toBe(0);
    expect(trace.extraTurn).toBe(true);
  });

  it('zincirleme ekstra hamleler', () => {
    let s = st([0, 0, 0, 0, 3, 1, 0, 4, 4, 4, 4, 4, 4, 0]);
    let r = M.applyMove(s, 5);               // 1 taş -> hazine
    expect(r.state.turn).toBe(0);
    r = M.applyMove(r.state, 4);             // 3 taş: 4,5,hazine
    expect(r.state.turn).toBe(0);
    expect(r.state.board[6]).toBe(2);
    expect(r.state.board[4]).toBe(1);
    expect(r.state.board[5]).toBe(1);
  });
});

describe('Kural 2: Çift yapma', () => {
  it('rakip kuyuyu çift yaparsa hepsi hazineye geçer', () => {
    const s = st([0, 0, 0, 0, 0, 3, 0, 3, 2, 4, 4, 4, 4, 0]);
    const { state, trace } = M.applyMove(s, 5);   // 5, hazine, 7 -> 7 kuyusu 4
    expect(state.board[7]).toBe(0);
    expect(state.board[6]).toBe(1 + 4);
    expect(trace.effects[0]).toEqual({ type: 'even', pit: 7, amount: 4 });
    expect(state.turn).toBe(1);
  });

  it('tek sayı olursa taş alınmaz', () => {
    const s = st([0, 0, 0, 0, 0, 3, 0, 2, 2, 4, 4, 4, 4, 0]);
    const { state } = M.applyMove(s, 5);
    expect(state.board[7]).toBe(3);
    expect(state.board[6]).toBe(1);
  });
});

describe('Kural 3: Boş kuyudan karşıyı yeme', () => {
  it('kendi boş kuyuna düşünce kendi taşı + karşıdaki tüm taşlar hazineye', () => {
    const s = st([1, 0, 0, 0, 0, 2, 0, 4, 4, 4, 4, 5, 4, 0]);
    const { state, trace } = M.applyMove(s, 0);   // 1 taş -> kuyu 1 (boş), karşısı 11 (5 taş)
    expect(state.board[1]).toBe(0);
    expect(state.board[11]).toBe(0);
    expect(state.board[6]).toBe(6);
    expect(trace.effects[0]).toEqual({ type: 'steal', own: 1, opp: 11, amount: 6 });
  });

  it('karşı kuyu boşsa taş yenmez', () => {
    const s = st([1, 0, 0, 0, 0, 2, 0, 4, 4, 4, 4, 0, 4, 0]);
    const { state } = M.applyMove(s, 0);
    expect(state.board[1]).toBe(1);
    expect(state.board[6]).toBe(0);
  });
});

describe('Kural 4: Oyun sonu', () => {
  it('kuyularını bitiren rakibin kalan taşlarını hazinesine ekler; 25+ kazanır', () => {
    const s = st([0, 0, 0, 0, 0, 1, 20, 1, 2, 0, 0, 0, 3, 21]);
    expect(sum(s.board)).toBe(48);
    const { state, trace } = M.applyMove(s, 5);
    expect(state.over).toBe(true);
    expect(state.board[6]).toBe(20 + 1 + 6);
    expect(state.board.slice(7, 13)).toEqual([0, 0, 0, 0, 0, 0]);
    expect(trace.sweep).toEqual({ to: 0, amount: 6 });
    expect(state.winner).toBe(0);
  });

  it('hazineye düşüp ekstra hamle doğsa bile bitiş kontrol edilir', () => {
    const s = st([0, 0, 0, 0, 0, 1, 20, 1, 2, 0, 0, 0, 3, 21]);
    const { state, trace } = M.applyMove(s, 5);
    expect(trace.extraTurn).toBe(false);
    expect(state.over).toBe(true);
    expect(M.legalMoves(state)).toEqual([]);
  });

  it('karşı taraf boşalırsa (yeme ile) oyun biter', () => {
    // İnsan 0 -> boş kuyu 1, karşısı 11'deki son taşları yer; AI tarafı boşalır.
    const s = st([1, 0, 0, 0, 0, 2, 10, 0, 0, 0, 0, 5, 0, 31]);
    const { state } = M.applyMove(s, 0);
    expect(state.over).toBe(true);
    expect(sum(state.board.slice(7, 13))).toBe(0);
    expect(sum(state.board)).toBe(sum(s.board));
  });

  it('24-24 beraberlik', () => {
    const s = st([0, 0, 0, 0, 0, 1, 22, 1, 0, 0, 0, 0, 0, 24]);
    expect(sum(s.board)).toBe(48);
    const { state } = M.applyMove(s, 5);
    expect(state.board[6]).toBe(24);
    expect(state.board[13]).toBe(24);
    expect(state.winner).toBe('draw');
  });

  it('25 taş kazanır, 24 kaybeder', () => {
    const s = st([0, 0, 0, 0, 0, 1, 23, 1, 0, 0, 0, 0, 0, 23]);
    const { state } = M.applyMove(s, 5);
    expect(state.board[6]).toBe(25);
    expect(state.winner).toBe(0);
  });

  it('oyun bitince hamle yapılamaz', () => {
    const s = st([0, 0, 0, 0, 0, 1, 20, 1, 2, 0, 0, 0, 3, 21]);
    const { state } = M.applyMove(s, 5);
    expect(() => M.applyMove(state, 7)).toThrow();
  });
});

describe('Geçersiz hamle', () => {
  it('boş kuyu veya rakip kuyusu reddedilir', () => {
    const s = M.createInitialState();
    expect(() => M.applyMove(s, 7)).toThrow();
    expect(() => M.applyMove(s, 6)).toThrow();
    expect(() => M.applyMove(st([0, 4, 4, 4, 4, 4, 0, 4, 4, 4, 4, 4, 4, 0]), 0)).toThrow();
  });
});

describe('Önizleme', () => {
  it('landingIndex, gerçek son taşla aynı hücreyi verir', () => {
    const s = M.createInitialState();
    for (const pit of M.legalMoves(s)) {
      expect(M.landingIndex(s, pit)).toBe(M.applyMove(s, pit).trace.last);
    }
  });
});

describe('Yapay zekâ', () => {
  it('yasal bir hamle seçer ve deterministiktir', () => {
    const s = st([4, 4, 4, 4, 4, 4, 0, 4, 4, 4, 4, 4, 4, 0], 1);
    const a = AI.chooseMove(s, { timeLimitMs: 800, maxDepth: 5 });
    const b = AI.chooseMove(s, { timeLimitMs: 800, maxDepth: 5 });
    expect(M.legalMoves(s)).toContain(a.move);
    expect(a.move).toBe(b.move);
    expect(a.depth).toBeGreaterThan(0);
  });

  it('hazineye düşen ekstra hamleyi kaçırmaz', () => {
    // AI: 12. kuyuda 1 taş (hazineye düşer), 8. kuyuda 1 taş (karşısı boş, kazanç yok).
    const s = st([0, 0, 0, 0, 0, 3, 0, 0, 1, 0, 0, 0, 1, 0], 1);
    const r = AI.chooseMove(s, { timeLimitMs: 800, maxDepth: 3 });
    expect(r.move).toBe(12);
  });

  it('süre sınırına uyar', () => {
    const s = M.createInitialState();
    s.turn = 1;
    const t0 = Date.now();
    AI.chooseMove(s, { timeLimitMs: 300, maxDepth: 12 });
    expect(Date.now() - t0).toBeLessThan(1500);
  });
});
