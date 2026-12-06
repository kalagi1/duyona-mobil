/* =====================================================================
 * Mangala yapay zekâsı — Minimax + Alpha-Beta + Move Ordering +
 * Iterative Deepening (süre farkında). Tek zorluk: MAKSİMUM.
 *
 * Ekstra hamle zincirinde aynı oyuncu tekrar oynayabildiği için "kimin
 * sırası" her düğümde state.turn'den okunur (klasik ply değişimi varsayılmaz).
 *
 * Web Worker: buildWorkerSource() motoru ve AI'yı Blob olarak gömer; böylece
 * index.html file:// ile açılsa da worker çalışır (harici dosya gerekmez).
 * ===================================================================== */
(function (root) {
  'use strict';

  function factory(M) {
    'use strict';

    // Heuristic ağırlıkları (öncelik sırasıyla büyükten küçüğe)
    const W = {
      treasury: 100, // 1) hazine farkı
      extra: 40,     // 2) ekstra hamle fırsatları
      even: 12,      // 3) çift yapma açıkları (taş başına)
      steal: 8,      // 4) boş kuyuyla taş çalma açıkları (taş başına)
      sweep: 3,      // 5) oyun sonu süpürme avantajı
    };
    const WIN = 100000;

    const TIMEOUT = { timeout: true };
    const now = () => (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());

    // Bir oyuncunun tahtadaki tehdit/fırsatları (tek dağıtım yaklaşımıyla).
    function threats(board, player) {
      let extra = 0, even = 0, steal = 0;
      const first = M.FIRST[player];
      const store = M.STORE[player];
      for (let i = first; i < first + 6; i++) {
        const n = board[i];
        if (n === 0 || n > 13) continue;
        const steps = n === 1 ? 1 : n - 1;
        let pos = i;
        for (let k = 0; k < steps; k++) pos = M.nextIndex(pos, player);
        if (pos === store) { extra++; continue; }
        const owner = M.ownerOfPit(pos);
        if (owner === M.other(player)) {
          if ((board[pos] + 1) % 2 === 0) even += board[pos] + 1;
        } else if (owner === player && board[pos] === 0) {
          const opp = M.oppositeOf(pos);
          if (board[opp] > 0) steal += board[opp] + 1;
        }
      }
      return { extra, even, steal };
    }

    function emptyPits(board, player) {
      let c = 0;
      const f = M.FIRST[player];
      for (let k = 0; k < 6; k++) if (board[f + k] === 0) c++;
      return c;
    }

    // Değerlendirme: `me` oyuncusu açısından (yüksek = iyi).
    function evaluate(state, me) {
      const b = state.board;
      const opp = M.other(me);
      const diff = b[M.STORE[me]] - b[M.STORE[opp]];
      if (state.over) return diff > 0 ? WIN + diff : diff < 0 ? -WIN + diff : 0;

      const tm = threats(b, me);
      const to = threats(b, opp);
      // Sırası gelenin tehditleri hemen gerçekleşir; diğerininki biraz daha az ağırlıklı.
      const wMe = state.turn === me ? 1 : 0.6;
      const wOp = state.turn === opp ? 1 : 0.6;

      let score = W.treasury * diff;
      score += W.extra * (tm.extra * wMe - to.extra * wOp);
      score += W.even * (tm.even * wMe - to.even * wOp);
      score += W.steal * (tm.steal * wMe - to.steal * wOp);

      // 5) Süpürme: kuyularını boşaltan, rakip tarafta kalan taşları toplar.
      const mySide = M.sideSum(b, me);
      const opSide = M.sideSum(b, opp);
      score += W.sweep * ((opSide * emptyPits(b, me) - mySide * emptyPits(b, opp)) / 6);
      return score;
    }

    // Hamle sıralaması: önceki iterasyonun en iyisi, ekstra hamle, hazine kazancı.
    function orderedChildren(state, firstMove) {
      const moves = M.legalMoves(state);
      const store = M.STORE[state.turn];
      const out = [];
      for (let i = 0; i < moves.length; i++) {
        const pit = moves[i];
        const next = M.playFast(state, pit);
        let key = (next.board[store] - state.board[store]) * 10;
        if (!next.over && next.turn === state.turn) key += 50;
        if (pit === firstMove) key += 1e6;
        out.push({ pit, next, key });
      }
      out.sort((a, b) => b.key - a.key); // kararlı sıralama -> deterministik
      return out;
    }

    function chooseMove(state, options) {
      const opts = options || {};
      const timeLimitMs = opts.timeLimitMs || 2000;
      const maxDepth = opts.maxDepth || 8;
      const me = state.turn;
      const start = now();
      const deadline = start + timeLimitMs;
      let nodes = 0;

      const legal = M.legalMoves(state);
      if (legal.length === 0) return { move: -1, depth: 0, score: 0, nodes: 0, ms: 0 };
      if (legal.length === 1) return { move: legal[0], depth: 0, score: 0, nodes: 0, ms: 0 };

      function alphabeta(s, depth, alpha, beta) {
        if ((++nodes & 1023) === 0 && now() > deadline) throw TIMEOUT;
        if (s.over || depth === 0) return evaluate(s, me);
        const maximizing = s.turn === me;
        const kids = orderedChildren(s, -1);
        if (maximizing) {
          let best = -Infinity;
          for (let i = 0; i < kids.length; i++) {
            const v = alphabeta(kids[i].next, depth - 1, alpha, beta);
            if (v > best) best = v;
            if (best > alpha) alpha = best;
            if (alpha >= beta) break; // Alpha-Beta kesmesi
          }
          return best;
        }
        let best = Infinity;
        for (let i = 0; i < kids.length; i++) {
          const v = alphabeta(kids[i].next, depth - 1, alpha, beta);
          if (v < best) best = v;
          if (best < beta) beta = best;
          if (alpha >= beta) break;
        }
        return best;
      }

      // Süre farkında Iterative Deepening: 1 .. maxDepth; süre dolarsa son tamamlanan derinlik.
      let bestMove = orderedChildren(state, -1)[0].pit;
      let bestScore = 0;
      let reached = 0;
      let lastIterMs = 0;

      for (let depth = 1; depth <= maxDepth; depth++) {
        const iterStart = now();
        // Bir sonraki iterasyon kabaca ~4 kat sürer; sığmayacaksa derinliği düşür.
        if (depth > 3 && iterStart + lastIterMs * 4 > deadline) break;
        try {
          const kids = orderedChildren(state, bestMove);
          let alpha = -Infinity;
          let iterBest = kids[0].pit;
          let iterScore = -Infinity;
          for (let i = 0; i < kids.length; i++) {
            const v = alphabeta(kids[i].next, depth - 1, alpha, Infinity);
            if (v > iterScore) { iterScore = v; iterBest = kids[i].pit; }
            if (iterScore > alpha) alpha = iterScore;
          }
          bestMove = iterBest;
          bestScore = iterScore;
          reached = depth;
          lastIterMs = now() - iterStart;
          if (bestScore >= WIN - 100) break; // kesin kazanç bulundu
        } catch (e) {
          if (e === TIMEOUT) break;
          throw e;
        }
      }
      return { move: bestMove, depth: reached, score: bestScore, nodes, ms: Math.round(now() - start) };
    }

    return { chooseMove, evaluate, threats };
  }

  const api = factory(root.Mangala);
  api.__src = factory.toString();

  // Web Worker kaynağı: motor + AI aynı Blob içinde (file:// uyumlu).
  api.buildWorkerSource = function () {
    return (
      "'use strict';\n" +
      'const Mangala = (' + root.Mangala.__src + ')();\n' +
      'const AI = (' + factory.toString() + ')(Mangala);\n' +
      'self.onmessage = function (e) {\n' +
      '  var d = e.data;\n' +
      '  self.postMessage(Object.assign({ id: d.id }, AI.chooseMove(d.state, d.options)));\n' +
      '};\n'
    );
  };

  root.MangalaAI = api;
  if (typeof module === 'object' && module && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
