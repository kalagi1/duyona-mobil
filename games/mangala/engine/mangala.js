/* =====================================================================
 * Türk Mangala — SAF oyun motoru (DOM'a dokunmaz, rastgelelik yok)
 *
 * Tahta dizisi (14 hücre):
 *   0..5   İnsan kuyuları (soldan sağa)      6  İnsan hazinesi
 *   7..12  AI kuyuları                       13 AI hazinesi
 * Dağıtım yönü: +1 (saat yönünün tersi). Rakibin hazinesi ATLANIR.
 * Karşı kuyu: i <-> 12 - i  (0 <-> 12, 5 <-> 7)
 *
 * Durum: { board:number[14], turn:0|1, over:boolean, winner:null|0|1|'draw' }
 * Her fonksiyon state alır, YENİ state döner; girdiyi değiştirmez.
 *
 * Klasik <script> olarak yüklenir (file:// üzerinde de çalışsın diye) ve
 * globalThis.Mangala altında yayımlanır. Web Worker için factory kaynağı
 * __src olarak dışa açılır.
 * ===================================================================== */
(function (root) {
  'use strict';

  function factory() {
    'use strict';

    const SIZE = 14;
    const STORE = [6, 13];      // oyuncunun hazine indeksi
    const FIRST = [0, 7];       // oyuncunun ilk kuyusu
    const START_STONES = 4;
    const HUMAN = 0;
    const AI = 1;

    const other = (p) => 1 - p;
    // Kuyunun sahibi: 0 / 1; hazine ise -1
    const ownerOfPit = (i) => (i >= 0 && i <= 5 ? 0 : i >= 7 && i <= 12 ? 1 : -1);
    const oppositeOf = (i) => 12 - i;

    // Sonraki hücre; rakibin hazinesi ATLANIR (Dağıtım kuralı).
    function nextIndex(i, player) {
      let j = (i + 1) % SIZE;
      if (j === STORE[other(player)]) j = (j + 1) % SIZE;
      return j;
    }

    function pitsOf(player) {
      const out = [];
      for (let k = 0; k < 6; k++) out.push(FIRST[player] + k);
      return out;
    }

    function sideSum(board, player) {
      let s = 0;
      const f = FIRST[player];
      for (let k = 0; k < 6; k++) s += board[f + k];
      return s;
    }

    function createState(board, turn) {
      return { board: board.slice(), turn: turn === undefined ? HUMAN : turn, over: false, winner: null };
    }

    // Başlangıç: her küçük kuyuda 4 taş (toplam 48), hazineler boş.
    function createInitialState() {
      const board = new Array(SIZE).fill(START_STONES);
      board[STORE[0]] = 0;
      board[STORE[1]] = 0;
      return { board, turn: HUMAN, over: false, winner: null };
    }

    function legalMoves(state) {
      if (state.over) return [];
      const out = [];
      const f = FIRST[state.turn];
      for (let k = 0; k < 6; k++) if (state.board[f + k] > 0) out.push(f + k);
      return out;
    }

    // Önizleme: bu kuyudan oynanırsa SON taş hangi hücreye düşer?
    // Tek taş -> sağdaki kuyu (1 adım); n>1 -> ilk taş kendi kuyusuna, son taş n-1 adım ileri.
    function landingIndex(state, pit) {
      const player = ownerOfPit(pit);
      const n = state.board[pit];
      if (n <= 0 || player < 0) return -1;
      const steps = n === 1 ? 1 : n - 1;
      let pos = pit;
      for (let k = 0; k < steps; k++) pos = nextIndex(pos, player);
      return pos;
    }

    // Çekirdek: board'u yerinde değiştirir. trace verilirse animasyon/log verisi doldurur.
    function sow(board, player, pit, trace) {
      const n = board[pit];
      board[pit] = 0;
      let pos = pit;

      if (n === 1) {
        // Tek taş -> sağdaki kuyuya kayar (başlangıç kuyusuna bırakılmaz).
        pos = nextIndex(pit, player);
        board[pos] += 1;
        if (trace) trace.path.push(pos);
      } else {
        // Birden fazla taş -> ilk taş ALDIĞI kuyuya geri düşer, kalanı ilerler.
        // (12+ taşlı turlarda başlangıç kuyusuna tekrar taş düşmesi de bu döngüden gelir.)
        board[pit] = 1;
        if (trace) trace.path.push(pit);
        for (let k = 1; k < n; k++) {
          pos = nextIndex(pos, player);
          board[pos] += 1;
          if (trace) trace.path.push(pos);
        }
      }

      const store = STORE[player];
      const ownerLast = ownerOfPit(pos);
      let extra = false;

      if (pos === store) {
        // Kural 1: Ekstra hamle — son taş kendi hazinesine düştü.
        extra = true;
        if (trace) trace.effects.push({ type: 'extra' });
      } else if (ownerLast === other(player)) {
        // Kural 2: Çift yapma — son taş rakip kuyuda sayıyı ÇİFT yaptı -> hepsi hazineye.
        if (board[pos] % 2 === 0) {
          const amount = board[pos];
          board[store] += amount;
          board[pos] = 0;
          if (trace) trace.effects.push({ type: 'even', pit: pos, amount });
        }
      } else if (ownerLast === player && board[pos] === 1) {
        // Kural 3: Boş kuyudan karşıyı yeme — kendi BOŞ kuyuna düştü (sayı 1) ve karşıda taş var.
        const opp = oppositeOf(pos);
        if (board[opp] > 0) {
          const amount = board[opp] + 1;
          board[store] += amount;
          board[pos] = 0;
          board[opp] = 0;
          if (trace) trace.effects.push({ type: 'steal', own: pos, opp, amount });
        }
      }
      return { extra, last: pos };
    }

    // Kural 4: Oyun sonu. Bir tarafın 6 kuyusu da boşsa oyun biter;
    // kuyularını bitiren, rakibin kuyularında kalan tüm taşları kendi hazinesine ekler.
    // (Bu kural yalnızca bu fonksiyonda — değiştirmek istenirse tek yer burası.)
    function settle(board, trace) {
      const empty0 = sideSum(board, 0) === 0;
      const empty1 = sideSum(board, 1) === 0;
      if (!empty0 && !empty1) return null;

      if (empty0 !== empty1) {
        const finisher = empty0 ? 0 : 1;
        const loserSide = other(finisher);
        const amount = sideSum(board, loserSide);
        if (amount > 0) {
          const f = FIRST[loserSide];
          for (let k = 0; k < 6; k++) board[f + k] = 0;
          board[STORE[finisher]] += amount;
          if (trace) trace.sweep = { to: finisher, amount };
        }
      }
      // 25+ taş toplayan kazanır, 24-24 berabere.
      const a = board[STORE[0]];
      const b = board[STORE[1]];
      let winner = 'draw';
      if (a > 24) winner = 0;
      else if (b > 24) winner = 1;
      else if (a === b) winner = 'draw';
      else winner = a > b ? 0 : 1;
      return { winner };
    }

    function applyCore(state, pit, trace) {
      const player = state.turn;
      const board = state.board.slice();
      const r = sow(board, player, pit, trace);
      const end = settle(board, trace);
      if (end) {
        if (trace) { trace.extraTurn = false; trace.gameOver = true; trace.last = r.last; }
        return { board, turn: player, over: true, winner: end.winner };
      }
      if (trace) { trace.extraTurn = r.extra; trace.last = r.last; }
      return { board, turn: r.extra ? player : other(player), over: false, winner: null };
    }

    // Hızlı yol (AI): doğrulama ve iz yok.
    function playFast(state, pit) {
      return applyCore(state, pit, null);
    }

    function applyMove(state, pit) {
      if (state.over) throw new Error('Oyun bitti');
      if (ownerOfPit(pit) !== state.turn || state.board[pit] <= 0) throw new Error('Geçersiz hamle: ' + pit);
      const trace = {
        player: state.turn, pit, picked: state.board[pit],
        path: [], effects: [], last: null, extraTurn: false, gameOver: false, sweep: null,
      };
      const next = applyCore(state, pit, trace);
      return { state: next, trace };
    }

    return {
      HUMAN, AI, SIZE, STORE, FIRST,
      createInitialState, createState, legalMoves, landingIndex,
      applyMove, playFast, nextIndex, oppositeOf, ownerOfPit, pitsOf, sideSum, other,
    };
  }

  const api = factory();
  api.__src = factory.toString(); // Web Worker içine gömmek için
  root.Mangala = api;
  if (typeof module === 'object' && module && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
