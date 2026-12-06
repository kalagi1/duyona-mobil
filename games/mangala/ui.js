/* Mangala arayüzü — DOM, animasyon, ses, günlük, AI worker köprüsü.
 * Oyun kuralları engine/mangala.js'te; burada kural YOK, sadece sunum. */
(function () {
  'use strict';

  var M = window.Mangala;
  var AIlib = window.MangalaAI;

  var LEVELS = { 'Kolay': { d: 2, t: 300, r: 0.35 }, 'Orta': { d: 6, t: 800, r: 0 }, 'Zor': { d: 12, t: 2000, r: 0 } };
  var level = 'Orta';
  try { var sv = localStorage.getItem('mangala_level'); if (LEVELS[sv]) level = sv; } catch (e) {}
  var muted = false;
  try { muted = localStorage.getItem('mangala_muted') === '1'; } catch (e) {}
  var MAX_DEPTH = 12;        // hedef 7-8; süre izin verdikçe daha derin
  var TIME_LIMIT_MS = 2000;  // aşılırsa derinlik otomatik düşer
  var MAX_VISIBLE = 40;      // bir kuyuda çizilecek en çok taş (rakam her zaman gerçek)
  var REDUCED = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var $ = function (id) { return document.getElementById(id); };
  var boardEl = $('board'), fxEl = $('fx'), statusEl = $('status'), logEl = $('log');
  var scoreHumanEl = $('score-human'), scoreAiEl = $('score-ai');
  var bannerEl = $('banner'), bannerTitle = $('banner-title'), bannerText = $('banner-text');

  var state, shown, busy, gen = 0;
  var cells = [];            // index -> { el, stones, count }
  var worker = null, workerSeq = 0, pending = {};

  function sleep(ms) { return new Promise(function (r) { setTimeout(r, REDUCED ? Math.min(ms, 30) : ms); }); }
  function localNo(i) { return i <= 5 ? i + 1 : i - 6; }   // 1..6 (kendi dağıtım sırasına göre)

  /* ------------------------------------------------------------ SES (Web Audio) */
  var Sound = {
    ctx: null,
    ensure: function () {
      if (muted) return null;
      if (!this.ctx) { var AC = window.AudioContext || window.webkitAudioContext; if (AC) this.ctx = new AC(); }
      if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
      return this.ctx;
    },
    tone: function (freq, dur, type, gain, delay, slideTo) {
      var c = this.ensure(); if (!c) return;
      var t = c.currentTime + (delay || 0);
      var o = c.createOscillator(), g = c.createGain();
      o.type = type || 'sine';
      o.frequency.setValueAtTime(freq, t);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(gain || 0.15, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(c.destination);
      o.start(t); o.stop(t + dur + 0.02);
    },
    tick: function (delay, gain) {          // kısa "tak" — gürültü patlaması
      var c = this.ensure(); if (!c) return;
      var len = Math.floor(c.sampleRate * 0.03), buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = (((i * 9301 + 49297) % 233280) / 233280 * 2 - 1) * (1 - i / len);
      var src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
      f.type = 'bandpass'; f.frequency.value = 1800; g.gain.value = gain || 0.25;
      src.buffer = buf; src.connect(f); f.connect(g); g.connect(c.destination);
      src.start(c.currentTime + (delay || 0));
    },
    click: function () { this.tone(700, 0.05, 'square', 0.06, 0, 380); this.tick(0, 0.2); },
    pick: function () { this.tone(300, 0.09, 'triangle', 0.12, 0, 520); },
    drop: function (i) { this.tick(0, 0.28); this.tone(360 + (i % 7) * 26, 0.07, 'triangle', 0.1); },
    treasure: function () { this.tone(880, 0.14, 'sine', 0.18); this.tone(1320, 0.2, 'sine', 0.14, 0.09); },
    capture: function () { this.tone(190, 0.28, 'sawtooth', 0.12, 0, 80); this.tone(660, 0.12, 'triangle', 0.12, 0.18); this.tone(990, 0.2, 'triangle', 0.12, 0.28); },
    win: function () { [523, 659, 784, 1047].forEach(function (f, k) { Sound.tone(f, 0.22, 'triangle', 0.16, k * 0.14); }); },
    lose: function () { [392, 330, 262].forEach(function (f, k) { Sound.tone(f, 0.3, 'sine', 0.14, k * 0.18); }); }
  };

  /* ------------------------------------------------------------ TAHTA ÇİZİMİ */
  // TEK RENK taş: [parlak yansıma, gövde, koyu kenar]. Yeşil istenirse:
  // [['#c9f5a6', '#3fae4a', '#1b5a22']]
  var PALETTE = [['#9aa0ab', '#2a2d34', '#07080a']];  // safir

  // Taş k'nın kuyu içindeki sabit konumu (altın açı sarmalı) — sayı değişince diğerleri yerinde kalır.
  function stonePos(k, isStore) {
    var a = k * 2.39996, r = 0.125 * Math.sqrt(k + 0.5);
    var rx = isStore ? 0.5 * r * 0.75 : r, ry = isStore ? r * 1.55 : r;
    var x = 0.5 + Math.cos(a) * rx, y = (isStore ? 0.46 : 0.4) + Math.sin(a) * ry;
    return [Math.min(0.84, Math.max(0.16, x)), Math.min(0.78, Math.max(0.16, y))];
  }

  function buildBoard() {
    boardEl.innerHTML = '';
    cells = [];
    // Görsel yerleşim: üst satır soldan sağa 12..7, alt satır 0..5, hazineler uçlarda.
    // Telefonda (dar ekran) tahta 90° çevrilir: sol sütun senin kuyuların (yukarıdan aşağı),
    // sağ sütun AI (aşağıdan yukarı); hazineler alt/üst. Konumlar CSS değişkenleriyle verilir.
    var placement = {};
    for (var k = 0; k < 6; k++) {
      placement[12 - k] = { col: k + 2, row: 1, col2: 2, row2: k + 2 };
      placement[k] = { col: k + 2, row: 2, col2: 1, row2: k + 2 };
    }
    // Portre: AI kuyusu 7+j sağ sütunda aşağıdan yukarı -> satır 7-j.
    for (var j = 0; j < 6; j++) placement[7 + j].row2 = 7 - j;
    for (var i = 0; i < M.SIZE; i++) {
      var isStore = (i === 6 || i === 13);
      var el = document.createElement(!isStore && i <= 5 ? 'button' : 'div');
      el.className = 'pit' + (isStore ? ' store ' + (i === 6 ? 'store-human' : 'store-ai') : '');
      el.dataset.index = i;
      el.dataset.owner = isStore ? '' : String(M.ownerOfPit(i));
      if (isStore) el.dataset.tag = i === 6 ? 'SENİN HAZİNE' : 'RAKİP HAZİNE';
      if (!isStore) {
        el.style.setProperty('--c', placement[i].col); el.style.setProperty('--r', placement[i].row);
        el.style.setProperty('--c2', placement[i].col2); el.style.setProperty('--r2', placement[i].row2);
        var lab = document.createElement('span'); lab.className = 'pit-label'; lab.textContent = localNo(i); el.appendChild(lab);
      }
      if (el.tagName === 'BUTTON') el.type = 'button';
      var stones = document.createElement('div'); stones.className = 'stones'; el.appendChild(stones);
      var count = document.createElement('span'); count.className = 'count'; el.appendChild(count);
      boardEl.appendChild(el);
      cells[i] = { el: el, stones: stones, count: count, isStore: isStore, n: -1 };
      if (el.tagName === 'BUTTON') bindHuman(el, i);
    }
  }

  function renderCell(i) {
    var c = cells[i], n = shown[i];
    if (c.n !== n) {
      var want = Math.min(n, MAX_VISIBLE);
      while (c.stones.childNodes.length > want) c.stones.removeChild(c.stones.lastChild);
      while (c.stones.childNodes.length < want) {
        var k = c.stones.childNodes.length, s = document.createElement('i'), p = stonePos(k, c.isStore), col = PALETTE[(k * 5 + i) % PALETTE.length];
        s.className = 'stone';
        s.style.setProperty('--x', p[0]); s.style.setProperty('--y', p[1]);
        s.style.setProperty('--c1', col[0]); s.style.setProperty('--c2', col[1]); s.style.setProperty('--c3', col[2]);
        s.style.setProperty('--sc', (0.9 + ((k * 7 + i * 3) % 5) * 0.05).toFixed(2));
        c.stones.appendChild(s);
      }
      c.count.textContent = n;
      c.n = n;
    }
    c.el.classList.toggle('empty', n === 0 && !c.isStore);
  }

  function renderAll() {
    for (var i = 0; i < M.SIZE; i++) renderCell(i);
    updateScores(shown);
    updatePlayable();
  }

  var lastScores = [0, 0];
  function updateScores(b) {
    var h = b[6], a = b[13];
    scoreHumanEl.textContent = h; scoreAiEl.textContent = a;
    if (h !== lastScores[0]) pop(scoreHumanEl);
    if (a !== lastScores[1]) pop(scoreAiEl);
    lastScores = [h, a];
  }
  function pop(el) { el.classList.add('pop'); setTimeout(function () { el.classList.remove('pop'); }, 220); }

  function updatePlayable() {
    for (var i = 0; i <= 5; i++) {
      var ok = !busy && state && !state.over && state.turn === 0 && state.board[i] > 0;
      cells[i].el.classList.toggle('playable', ok);
      cells[i].el.disabled = !ok;
      cells[i].el.setAttribute('aria-label', (i + 1) + '. kuyu, ' + shown[i] + ' taş');
    }
  }

  function clearMarks(cls) { for (var i = 0; i < M.SIZE; i++) cells[i].el.classList.remove(cls); }
  function setStatus(text, thinking) {
    statusEl.textContent = text; statusEl.classList.toggle('thinking', !!thinking);
    document.body.dataset.turn = state && !state.over ? String(state.turn) : '';
  }

  /* ------------------------------------------------------------ ÖNİZLEME (hover) */
  function bindHuman(el, i) {
    function show() {
      if (busy || !state || state.over || state.turn !== 0 || state.board[i] === 0) return;
      clearMarks('preview');
      var last = M.landingIndex(state, i);
      if (last >= 0) cells[last].el.classList.add('preview');   // son taşın düşeceği kuyu
    }
    function hide() { clearMarks('preview'); }
    el.addEventListener('pointerenter', show);
    el.addEventListener('focus', show);
    el.addEventListener('pointerleave', hide);
    el.addEventListener('blur', hide);
    el.addEventListener('click', function () { onHumanPick(i); });
  }

  /* ------------------------------------------------------------ GÜNLÜK */
  function addLog(kind, html) {
    var li = document.createElement('li');
    li.className = kind; li.innerHTML = html;
    logEl.appendChild(li);
    logEl.scrollTop = logEl.scrollHeight;
  }

  function describe(trace) {
    var who = trace.player === 0 ? 'Sen' : 'Rakip';
    var bits = [], lastWhere;
    var last = trace.last;
    if (last === M.STORE[trace.player]) lastWhere = 'Hazineye düştü';
    else if (M.ownerOfPit(last) === trace.player) lastWhere = 'Kendi ' + localNo(last) + '. kuyusuna düştü';
    else lastWhere = 'Rakibin ' + localNo(last) + '. kuyusuna düştü';
    bits.push(lastWhere);
    trace.effects.forEach(function (e) {
      if (e.type === 'extra') bits.push('<b>Ekstra Hamle</b>');
      if (e.type === 'even') bits.push('<b>Çift yaptı</b> → +' + e.amount + ' taş');
      if (e.type === 'steal') bits.push('<b>Boş kuyudan karşıyı yedi</b> → +' + e.amount + ' taş');
    });
    var text = who + ' <b>' + localNo(trace.pit) + '. kuyudan</b> oynadı → ' + bits[0];
    if (bits.length > 1) text += ' (' + bits.slice(1).join(', ') + ')';
    return text;
  }

  /* ------------------------------------------------------------ ANİMASYON */
  function centerOf(el) {
    var r = el.getBoundingClientRect(), w = boardEl.parentNode.getBoundingClientRect();
    return { x: r.left - w.left + r.width / 2, y: r.top - w.top + r.height / 2 };
  }

  function fly(fromIdx, toIdx) {
    if (REDUCED || !fxEl.animate) return Promise.resolve();
    var a = centerOf(cells[fromIdx].el), b = centerOf(cells[toIdx].el);
    var f = document.createElement('div');
    f.className = 'flyer'; f.style.left = (a.x - 13) + 'px'; f.style.top = (a.y - 13) + 'px';
    fxEl.appendChild(f);
    var anim = f.animate([
      { transform: 'translate(0,0) scale(1)' },
      { transform: 'translate(' + ((b.x - a.x) / 2) + 'px,' + ((b.y - a.y) / 2 - 22) + 'px) scale(1.25)', offset: 0.5 },
      { transform: 'translate(' + (b.x - a.x) + 'px,' + (b.y - a.y) + 'px) scale(1)' }
    ], { duration: 190, easing: 'ease-in-out' });
    return anim.finished.then(function () { f.remove(); }, function () { f.remove(); });
  }

  async function animateMove(trace, g) {
    var src = trace.pit;
    clearMarks('preview');
    cells[src].el.classList.add('lift');
    Sound.pick();
    shown[src] = 0; renderCell(src);
    await sleep(170);
    if (g !== gen) return false;
    for (var k = 0; k < trace.path.length; k++) {
      var idx = trace.path[k];
      await fly(src, idx);
      if (g !== gen) return false;
      shown[idx] += 1; renderCell(idx);
      var c = cells[idx].el;
      c.classList.remove('hit'); void c.offsetWidth; c.classList.add('hit');
      if (idx === 6 || idx === 13) Sound.treasure(); else Sound.drop(idx);
      updateScores(shown);
      await sleep(70);
    }
    cells[src].el.classList.remove('lift');

    // Yakalama efektleri (Kural 2 / Kural 3)
    for (var e = 0; e < trace.effects.length; e++) {
      var ef = trace.effects[e];
      var who = trace.player === 0 ? '' : 'Rakip · ';
      if (ef.type === 'extra') toast(who + 'Ekstra hamle!', 'extra');
      if (ef.type === 'even') toast(who + 'Çift! +' + ef.amount, 'win');
      if (ef.type === 'steal') toast(who + 'Karşıyı yedi! +' + ef.amount, 'win');
      if (ef.type === 'even') { cells[ef.pit].el.classList.add('capture'); }
      if (ef.type === 'steal') { cells[ef.own].el.classList.add('capture'); cells[ef.opp].el.classList.add('capture'); }
      if (ef.type !== 'extra') {
        Sound.capture();
        await sleep(520);
        if (g !== gen) return false;
        clearMarks('capture');
      }
    }
    return true;
  }

  /* ------------------------------------------------------------ BİLDİRİM (büyük geri bildirim yazısı) */
  var toastEl = document.getElementById('toast'), toastTimer = 0;
  function toast(text, kind) {
    if (!toastEl) return;
    toastEl.textContent = text;
    toastEl.className = 'toast show ' + (kind || '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.className = 'toast'; }, 1150);
  }

  /* ------------------------------------------------------------ AI (Web Worker) */
  function ensureWorker() {
    if (worker || worker === false) return worker;
    try {
      var blob = new Blob([AIlib.buildWorkerSource()], { type: 'text/javascript' });
      var url = URL.createObjectURL(blob);
      worker = new Worker(url);
      worker.onmessage = function (e) {
        var p = pending[e.data.id]; if (!p) return;
        delete pending[e.data.id]; p.resolve(e.data);
      };
      worker.onerror = function () {
        // Worker çalışmazsa (ör. WebView kısıtı): bekleyen istekleri ana iş parçacığında çöz.
        worker = false;
        var waiting = pending; pending = {};
        Object.keys(waiting).forEach(function (id) {
          var p = waiting[id];
          setTimeout(function () { p.resolve(AIlib.chooseMove(p.state, p.opts)); }, 20);
        });
      };
    } catch (err) { worker = false; }
    return worker;
  }

  function resetWorker() {
    if (worker) { worker.terminate(); }
    worker = null; pending = {};
  }

  function askAI(s) {
    var lv = LEVELS[level], w = ensureWorker(), id = ++workerSeq, opts = { timeLimitMs: lv.t, maxDepth: lv.d };
    if (w) {
      return new Promise(function (resolve) {
        var done = false;
        function finish(v) { if (done) return; done = true; clearTimeout(dog); resolve(v); }
        // Worker hiç yanıt vermezse oyun donmasın: süre dolunca ana iş parçacığında hesapla.
        var dog = setTimeout(function () {
          if (done) return;
          delete pending[id];
          worker = false;
          finish(AIlib.chooseMove(s, opts));
        }, TIME_LIMIT_MS + 3000);
        pending[id] = { resolve: finish, state: s, opts: opts };
        w.postMessage({ id: id, state: s, options: opts });
      });
    }
    // Worker kurulamazsa (ör. katı CSP): UI'ı bir tur nefes aldırıp ana iş parçacığında çalıştır.
    return new Promise(function (resolve) { setTimeout(function () { resolve(AIlib.chooseMove(s, opts)); }, 20); });
  }

  /* ------------------------------------------------------------ OYUN AKIŞI */
  function onHumanPick(i) {
    if (busy || !state || state.over || state.turn !== 0 || state.board[i] === 0) return;
    Sound.ensure(); Sound.click();
    play(i);
  }

  async function play(pit) {
    var g = gen;
    busy = true; updatePlayable();
    var res = M.applyMove(state, pit);
    var ok = await animateMove(res.trace, g);
    if (!ok || g !== gen) return;
    state = res.state;
    shown = state.board.slice();
    renderAll();
    addLog(res.trace.player === 0 ? 'human' : 'ai', describe(res.trace));

    if (state.over) return finish(res.trace);

    if (state.turn === 1) {
      await aiTurn(g);
    } else {
      busy = false; updatePlayable();
      setStatus(res.trace.extraTurn ? 'Ekstra hamle! Tekrar sıra sende.' : 'Senin sıran — bir kuyu seç.');
    }
  }

  async function aiTurn(g) {
    busy = true; updatePlayable();
    setStatus('Rakip düşünüyor', true);
    var t0 = Date.now();
    var result = await askAI(state);
    if (LEVELS[level].r && Math.random() < LEVELS[level].r) {
      var legal = M.legalMoves(state);
      if (legal.length) result = { move: legal[Math.floor(Math.random() * legal.length)] };
    }
    var wait = 650 - (Date.now() - t0);                   // çok hızlı yanıt "ani" görünmesin
    if (wait > 0) await sleep(wait);
    if (g !== gen) return;
    setStatus('Rakip oynuyor…');
    await play(result.move);
  }

  function finish(trace) {
    busy = true; updatePlayable();
    var h = state.board[6], a = state.board[13], title, text;
    if (trace && trace.sweep) {
      addLog('sys', (trace.sweep.to === 0 ? 'Sen' : 'Rakip') + ' kuyularını bitirdi → rakibin kalan <b>' + trace.sweep.amount + '</b> taşı hazineye eklendi.');
    }
    if (state.winner === 0) { title = 'Kazandın!'; Sound.win(); }
    else if (state.winner === 1) { title = 'Rakip kazandı'; Sound.lose(); }
    else { title = 'Berabere'; }
    text = 'Sen ' + h + ' — Rakip ' + a;
    addLog('sys', 'Oyun bitti: ' + text + '.');
    setStatus(title + ' · ' + text);
    bannerTitle.textContent = title; bannerText.textContent = text;
    bannerEl.hidden = false;
  }

  function newGame() {
    gen++;
    resetWorker();
    state = M.createInitialState();
    shown = state.board.slice();
    busy = false;
    bannerEl.hidden = true;
    fxEl.innerHTML = '';
    clearMarks('lift'); clearMarks('capture'); clearMarks('preview');
    logEl.innerHTML = '';
    lastScores = [0, 0];
    renderAll();
    addLog('sys', 'Yeni oyun başladı. İlk hamle sende.');
    setStatus('Senin sıran — bir kuyu seç.');
  }

  /* ------------------------------------------------------------ BAŞLAT */
  var levelBtn = $('btn-level'), soundBtn = $('btn-sound');
  function paintControls() {
    levelBtn.textContent = level;
    soundBtn.textContent = muted ? 'Ses: Kapalı' : 'Ses: Açık';
    soundBtn.setAttribute('aria-label', muted ? 'Sesi aç' : 'Sesi kapat');
  }
  levelBtn.addEventListener('click', function () {
    var order = ['Kolay', 'Orta', 'Zor'];
    level = order[(order.indexOf(level) + 1) % 3];
    try { localStorage.setItem('mangala_level', level); } catch (e) {}
    paintControls();
    setStatus('Zorluk: ' + level + ' (sonraki hamleden itibaren)');
  });
  soundBtn.addEventListener('click', function () {
    muted = !muted;
    try { localStorage.setItem('mangala_muted', muted ? '1' : '0'); } catch (e) {}
    paintControls();
    if (!muted) { Sound.ensure(); Sound.click(); }
  });
  paintControls();
  var newArmed = null;
  $('btn-new').addEventListener('click', function () {
    var btn = $('btn-new');
    var inProgress = state && !state.over && state.board.some(function (n, i) { return n !== (i === 6 || i === 13 ? 0 : 4); });
    if (inProgress && !newArmed) {
      btn.textContent = 'Emin misin?';
      newArmed = setTimeout(function () { newArmed = null; btn.textContent = 'Yeni Oyun'; }, 3000);
      return;
    }
    if (newArmed) { clearTimeout(newArmed); newArmed = null; btn.textContent = 'Yeni Oyun'; }
    Sound.ensure(); Sound.click(); newGame();
  });
  $('banner-new').addEventListener('click', function () { Sound.ensure(); newGame(); });
  $('btn-rules').addEventListener('click', function () {
    var d = $('rules');
    if (d.showModal) d.showModal(); else d.setAttribute('open', '');
  });

  // Duyona uygulaması içinde (WebView) açıldıysa başlık gizlenir; nasıl oynanır penceresini uygulama gösterir.
  var embedded = !!(window.__DUYONA_EMBED || window.ReactNativeWebView || /[?&]embed=1/.test(location.search));
  if (embedded) document.body.classList.add('embed');

  buildBoard();
  newGame();

  // Tek başına açıldığında ilk ziyarette kurallar kendiliğinden açılır.
  if (!embedded) {
    var seen = false;
    try { seen = localStorage.getItem('mangala_rules_seen') === '1'; } catch (e) { /* yok say */ }
    if (!seen) {
      try { localStorage.setItem('mangala_rules_seen', '1'); } catch (e) { /* yok say */ }
      setTimeout(function () {
        // Uygulama içindeyse (bayrak geç gelse bile) asla açma; pencereyi uygulama gösterir.
        if (window.__DUYONA_EMBED || window.ReactNativeWebView || document.body.classList.contains('embed')) return;
        var d = $('rules'); if (d.showModal) d.showModal();
      }, 350);
    }
  }
})();
