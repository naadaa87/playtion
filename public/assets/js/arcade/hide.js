/* =====================================================================
   PLAYTION ARCADE — 캡슐 숨바꼭질 (hide.js) · 달항
   가챠샵 벽(10px 칸 36×48)에 몸을 칠해서 숨은 친구를 찾는다.
   · 찾기: 벽마다 친구 2~5명. 틀리게 누르면 2초가 깎이고, 시간이 다 되면 끝.
   · 내가 숨기: 자리를 고르고 40초 동안 26칸을 칠한다. 벽과 같은 색인 칸의 비율이 위장 점수.
     도전장 링크에 벽 시드·자리·칠한 색이 담겨서, 받은 친구가 20초 안에 찾으면 이긴다.
   숨은 몸은 벽의 바탕색만 흉내 낼 수 있고 기계 테두리·캡슐 같은 잔무늬는 가린다.
   그래서 잘 칠해도 눈썰미로 찾을 수 있고, 이따금 눈을 깜빡인다.
   ===================================================================== */
(function () {
  'use strict';
  var PLT = window.PLT, ARC = window.ARC, E = window.ARCE, A = window.PLT_ARCADE, $ = PLT.$, esc = PLT.esc;
  var W = 360, H = 480, C = 10, COLS = 36, ROWS = 48, BW = 5, BH = 6;
  var PAL = ['#F2242B', '#063BCC', '#FFD51C', '#111111', '#FFFFFF', '#0E9F6E', '#E8E5E1', '#FF8A3D'];
  var R_ = 0, B_ = 1, Y_ = 2, K_ = 3, W_ = 4, G_ = 5, L_ = 6, O_ = 7;
  var PAINT_TIME = 40, DUEL_TIME = 20;
  /* 몸: 5×6 칸에서 네 귀퉁이를 뺀 26칸 */
  var MASK = [];
  for (var my = 0; my < BH; my++) for (var mx = 0; mx < BW; mx++) { if ((mx === 0 || mx === BW - 1) && (my === 0 || my === BH - 1)) continue; MASK.push([mx, my]); }

  var canvas = $('#hdCanvas'), fit, ctx, imgs = {}, loop, run, s, mode = 'seek', chal = ARC.readChallenge();
  if (chal && chal.g !== 'hide') chal = null;

  /* ---------- 벽 만들기 (같은 시드면 같은 벽) ---------- */
  function makeScene(seed) {
    var r = ARC.rng(seed >>> 0), g = [], x, y;
    for (y = 0; y < ROWS; y++) { g.push([]); for (x = 0; x < COLS; x++) g[y].push(W_); }
    var sign = [Y_, R_, B_][Math.floor(r() * 3)];
    for (y = 0; y < 3; y++) for (x = 0; x < COLS; x++) g[y][x] = sign;
    for (x = 0; x < COLS; x++) g[3][x] = K_;
    var bodies = [R_, B_, Y_, G_, O_], units = [];
    for (var t = 0; t < 4; t++) for (var m = 0; m < 6; m++) {
      var ox = m * 6, oy = 4 + t * 9, roll = r(), u = { x: ox, y: oy, kind: 'm' };
      if (roll < 0.13) {                                   // 포스터
        u.kind = 'p'; u.c = [R_, B_, Y_, G_, O_, K_][Math.floor(r() * 6)];
        for (y = 0; y < 8; y++) for (x = 0; x < 6; x++) g[oy + y][ox + x] = (x === 0 || x === 5 || y === 0 || y === 7) ? W_ : u.c;
      } else if (roll < 0.2) {                             // 빈 선반
        u.kind = 'e'; for (y = 0; y < 8; y++) for (x = 0; x < 6; x++) g[oy + y][ox + x] = L_;
      } else {                                             // 가챠 기계
        u.c = bodies[Math.floor(r() * bodies.length)]; u.p = [K_, W_, Y_][Math.floor(r() * 3)]; if (u.p === u.c) u.p = K_;
        for (y = 0; y < 8; y++) for (x = 0; x < 6; x++) g[oy + y][ox + x] = u.c;
        for (y = 1; y <= 4; y++) for (x = 1; x <= 4; x++) g[oy + y][ox + x] = W_;
        for (x = 1; x <= 4; x++) g[oy + 6][ox + x] = u.p;
        u.caps = []; var n = 4 + Math.floor(r() * 3);
        for (var i = 0; i < n; i++) u.caps.push([15 + r() * 30, 17 + r() * 26, bodies[Math.floor(r() * 5)]]);
      }
      for (x = 0; x < 6; x++) g[oy + 8][ox + x] = L_;
      units.push(u);
    }
    for (y = 40; y < ROWS; y++) for (x = 0; x < COLS; x++) g[y][x] = ((x >> 1) + (y >> 1)) % 2 ? L_ : W_;
    if (r() < 0.65) { var rc = [R_, B_, Y_][Math.floor(r() * 3)], rx = 3 + Math.floor(r() * 14), rw = 10 + Math.floor(r() * 8); for (y = 42; y < 46; y++) for (x = rx; x < rx + rw; x++) g[y][x] = rc; }
    var sc = { grid: g, units: units, sign: sign, seed: seed >>> 0 };
    paintScene(sc);
    return sc;
  }
  function starPath(x, cx, cy, ro) {
    x.beginPath();
    for (var i = 0; i < 10; i++) { var a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? ro * 0.45 : ro; x[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); }
    x.closePath();
  }
  function paintScene(sc) {
    var c = document.createElement('canvas'); c.width = W * 2; c.height = H * 2; var x = c.getContext('2d'); x.scale(2, 2);
    for (var yy = 0; yy < ROWS; yy++) for (var xx = 0; xx < COLS; xx++) { x.fillStyle = PAL[sc.grid[yy][xx]]; x.fillRect(xx * C, yy * C, C, C); }
    E.text(x, 'PLAYTION GACHA', W / 2, 23, { size: 21, display: true, weight: 400, align: 'center', color: sc.sign === Y_ ? '#111' : '#fff' });
    sc.units.forEach(function (u) {
      var px = u.x * C, py = u.y * C;
      x.lineWidth = 2; x.strokeStyle = '#111'; x.strokeRect(px + 1, py + 1, 58, 78);
      if (u.kind === 'm') {
        x.lineWidth = 1.5; x.strokeRect(px + 10, py + 10, 40, 40);
        u.caps.forEach(function (cp) { E.drawMiniCapsule(x, px + cp[0], py + cp[1], 4.5, PAL[cp[2]]); });
        x.beginPath(); x.arc(px + 30, py + 65, 4.5, 0, Math.PI * 2); x.fillStyle = u.p === K_ ? '#fff' : '#111'; x.fill(); x.lineWidth = 1.2; x.stroke();
      } else if (u.kind === 'p') {
        starPath(x, px + 30, py + 40, 15); x.fillStyle = (u.c === Y_ || u.c === O_) ? '#111' : '#FFD51C'; x.fill();
      } else { x.lineWidth = 1.5; x.beginPath(); x.moveTo(px + 6, py + 40); x.lineTo(px + 54, py + 40); x.stroke(); }
    });
    sc.canvas = c;
  }
  function baseAt(sc, gx, gy) { return sc.grid[gy] ? sc.grid[gy][gx] : W_; }
  /* 자리의 복잡한 정도 — 색이 여러 가지일수록 숨기 어렵다 */
  function detail(sc, gx, gy) { var seen = {}, n = 0; MASK.forEach(function (m) { var v = baseAt(sc, gx + m[0], gy + m[1]); if (!seen[v]) { seen[v] = 1; n++; } }); return n; }
  function clampG(gx, gy) { return { gx: Math.max(0, Math.min(COLS - BW, gx)), gy: Math.max(4, Math.min(ROWS - BH, gy)) }; }
  function camoOf(sc, h) { var ok = 0; MASK.forEach(function (m, i) { if (h.cells[i] === baseAt(sc, h.gx + m[0], h.gy + m[1])) ok++; }); return Math.round(ok / MASK.length * 100); }

  /* 타운 친구가 숨는다 — 벽이 넘어갈수록 덜 틀리고, 더 단순한 자리를 고른다 */
  function aiHiders(sc, n, count, err) {
    var r = ARC.rng((sc.seed ^ 0x5bd1e995) >>> 0), hs = [], ids = A.friends.map(function (f) { return f.id; });
    for (var i = 0; i < count; i++) {
      var best = null, want = Math.min(6, n), got = 0;
      for (var tries = 0; tries < 60 && got < want; tries++) {
        var gx = Math.floor(r() * (COLS - BW + 1)), gy = 4 + Math.floor(r() * (ROWS - BH - 4 + 1));
        if (hs.some(function (h) { return Math.abs(h.gx - gx) < BW + 1 && Math.abs(h.gy - gy) < BH + 1; })) continue;
        got++; var d = detail(sc, gx, gy); if (!best || d < best.d) best = { gx: gx, gy: gy, d: d };
      }
      if (!best) continue;
      var cells = MASK.map(function (m) {
        var b = baseAt(sc, best.gx + m[0], best.gy + m[1]);
        if (r() >= err) return b;
        var alt = r() < 0.5 ? baseAt(sc, best.gx + m[0] + (r() < 0.5 ? -1 : 1), best.gy + m[1] + (r() < 0.5 ? -1 : 1)) : Math.floor(r() * PAL.length);
        return alt === b ? (b + 1 + Math.floor(r() * (PAL.length - 1))) % PAL.length : alt;
      });
      var fid = ids.splice(Math.floor(r() * ids.length), 1)[0] || 'flea';
      hs.push({ gx: best.gx, gy: best.gy, cells: cells, friend: fid, found: false, ft: 0, every: Math.min(5.5, 2.2 + n * 0.45), phase: r() * 5 });
    }
    return hs;
  }

  /* ---------- 판 시작 ---------- */
  function hud() {
    if (!s) return;
    if (s.kind === 'paint') { $('#hdLab').textContent = '남은 칸'; $('#hdScore').textContent = s.me.cells.filter(function (v) { return v < 0; }).length; $('#hdInfo').textContent = '벽 색을 찍어 몸을 칠해요'; }
    else if (s.kind === 'place') { $('#hdLab').textContent = '자리 고르기'; $('#hdScore').textContent = '–'; $('#hdInfo').textContent = '끌어서 숨을 곳을 정해요'; }
    else { $('#hdLab').textContent = mode === 'duel' ? '도전' : '점수'; $('#hdScore').textContent = mode === 'duel' ? '찾기' : PLT.num(s.score); $('#hdInfo').textContent = mode === 'duel' ? chal.n + ' 님이 숨었어요' : '벽 ' + s.stage + ' · 남은 친구 ' + s.hiders.filter(function (h) { return !h.found; }).length; }
    $('#hdTime').textContent = s.kind === 'place' ? '–' : Math.max(0, Math.ceil(s.time));
  }
  function setButtons() {
    var hint = $('#hdHint'), act = $('#hdAct');
    if (mode === 'hide' && s.kind === 'place') { hint.textContent = '다른 벽'; hint.disabled = false; act.textContent = '여기서 칠하기'; }
    else if (mode === 'hide' && s.kind === 'paint') { hint.textContent = '지우개'; hint.disabled = false; hint.setAttribute('aria-pressed', s.sel < 0); act.textContent = '다 칠했어요'; }
    else { hint.removeAttribute('aria-pressed'); hint.textContent = '힌트 ' + (s.hint || 0); hint.disabled = !s.hint || mode === 'duel'; act.textContent = '처음부터'; }
    $('#hdTip').textContent = mode === 'hide' ? '벽을 누르면 그 색이 골라지고, 몸의 칸을 누르면 칠해져요. 벽과 같은 색인 칸이 많을수록 위장 점수가 높아요.' : '벽 어딘가에 몸을 칠하고 숨은 친구가 있어요. 찾아서 누르세요. 틀리면 2초가 깎여요.';
  }
  function stageSetup(n) {
    var sc = makeScene((run.seed + n * 7919) >>> 0);
    var count = Math.min(5, 2 + Math.floor(n / 2)), err = Math.max(0.04, 0.42 - 0.07 * (n - 1));
    s.scene = sc; s.stage = n; s.hiders = aiHiders(sc, n, count, err);
    s.time = n < 5 ? 25 : (n < 8 ? 22 : 20); s.kind = 'play'; s.wait = 0; s.hintAt = null;
    hud();
  }
  function start(m) {
    mode = m || mode;
    $('#hdOverlay').innerHTML = '';
    if (mode === 'duel') {
      run = ARC.startRun('hide', 'duel', chal.s);
      s = base(); s.scene = makeScene(run.seed); s.stage = 1; s.time = DUEL_TIME; s.kind = 'play';
      s.hiders = [{ gx: chal.hx, gy: chal.hy, cells: chal.cells, friend: chal.f, found: false, ft: 0, every: 3.2, phase: 1 }];
    } else if (mode === 'hide') {
      run = ARC.startRun('hide', 'hide');
      s = base(); s.scene = makeScene(run.seed); s.kind = 'place'; s.time = PAINT_TIME; s.sel = W_;
      var c0 = clampG(Math.floor(COLS / 2) - 2, 20);
      s.me = { gx: c0.gx, gy: c0.gy, cells: MASK.map(function () { return -1; }), friend: ARC.me().friend || 'flea', found: false, ft: 0, every: 3.2, phase: 0 };
    } else {
      run = ARC.startRun('hide', 'normal', chal && chal.m === 'normal' ? chal.s : undefined);
      s = base(); s.hint = 1; stageSetup(1);
    }
    setButtons(); hud();
    if (!loop) loop = E.loop(update, render);
    loop.start(); E.sfx.tap();
  }
  function base() { return { score: 0, found: 0, wrong: 0, hint: 0, fx: [], t: 0, shake: 0, met: [], kind: 'play', hiders: [], time: 0 }; }

  /* ---------- 갱신 ---------- */
  function update(dt) {
    if (!s) return;
    s.t += dt; if (s.shake > 0) s.shake -= dt;
    s.fx = s.fx.filter(function (f) { f.t += dt; return f.t < (f.life || 0.9); });
    s.hiders.forEach(function (h) { if (h.found) h.ft += dt; });
    if (s.kind === 'play' || s.kind === 'paint') {
      s.time -= dt;
      if (Math.ceil(s.time) !== s.lastSec) { s.lastSec = Math.ceil(s.time); hud(); if (s.lastSec <= 5 && s.lastSec > 0) E.sfx.pick(); }
      if (s.time <= 0) { s.time = 0; if (s.kind === 'paint') donePaint(); else { s.kind = 'over'; s.wait = 1.7; E.sfx.over(); E.haptic([40, 60, 40]); } }
    } else if (s.kind === 'clear') {
      s.wait -= dt; if (s.wait <= 0) { stageSetup(s.stage + 1); E.sfx.level(); }
    } else if (s.kind === 'over' || s.kind === 'won') {
      s.wait -= dt; if (s.wait <= 0) { s.kind = 'end'; finish(); }
    }
  }
  function tapSeek(p) {
    var hit = null;
    s.hiders.forEach(function (h) { if (h.found) return; var x0 = h.gx * C - 4, y0 = h.gy * C - 4; if (p.x >= x0 && p.x <= x0 + BW * C + 8 && p.y >= y0 && p.y <= y0 + BH * C + 8) hit = h; });
    if (hit) {
      hit.found = true; s.found++; s.met = [hit.friend];                     // 도감에는 한 판에 한 명(마지막에 찾은 친구)만 올린다
      var pts = 100 + 10 * s.stage; s.score += pts;
      s.fx.push({ k: 'pop', x: hit.gx * C + 25, y: hit.gy * C - 6, t: 0, text: mode === 'duel' ? '찾았다!' : '+' + pts });
      E.sfx.star(); E.haptic(14);
      if (s.hiders.every(function (h) { return h.found; })) {
        if (mode === 'duel') { s.kind = 'won'; s.wait = 1.2; E.sfx.win(); }
        else { var bonus = Math.ceil(s.time) * 10; s.score += bonus; s.fx.push({ k: 'zone', t: 0, life: 1.2, text: '벽 ' + s.stage + ' 통과! 시간 보너스 +' + bonus }); s.kind = 'clear'; s.wait = 1.3; E.sfx.chain(3); }
      }
    } else {
      s.wrong++; s.time -= mode === 'duel' ? 3 : 2; s.shake = 0.25;
      s.fx.push({ k: 'pop', x: p.x, y: p.y, t: 0, text: mode === 'duel' ? '−3초' : '−2초', bad: true }); E.sfx.bad(); E.haptic(30);
    }
    hud();
  }
  function useHint() {
    if (!s.hint || s.kind !== 'play') return;
    var left = s.hiders.filter(function (h) { return !h.found; }); if (!left.length) return;
    var h = left[Math.floor(Math.random() * left.length)];
    s.hint--; s.usedHint = true;
    s.hintAt = { x: h.gx * C + 25 + (Math.random() - 0.5) * 50, y: h.gy * C + 30 + (Math.random() - 0.5) * 50, t: s.t };
    E.sfx.pick(); setButtons();
  }

  /* ---------- 내가 숨기 ---------- */
  var ZW = 9, ZH = 10, Z = 3.4, ZX = 27, ZY = 8;                  // 확대 창: 9×10칸을 3.4배로
  function zoomOrigin() { return { sx: Math.max(0, Math.min(COLS - ZW, s.me.gx - 2)), sy: Math.max(0, Math.min(ROWS - ZH, s.me.gy - 2)) }; }
  function meIndex(gx, gy) { for (var i = 0; i < MASK.length; i++) if (s.me.gx + MASK[i][0] === gx && s.me.gy + MASK[i][1] === gy) return i; return -1; }
  var SW = 38, SGAP = 5, SX = (W - (SW * 8 + SGAP * 7)) / 2, SY = 372, SH = 50;
  function tapPaint(p, drag) {
    if (p.y >= SY - 6 && p.y <= SY + SH + 10) {                  // 팔레트
      if (drag) return;
      var k = Math.floor((p.x - SX + SGAP / 2) / (SW + SGAP)); if (k >= 0 && k < PAL.length) { s.sel = k; E.sfx.pick(); setButtons(); }
      return;
    }
    var o = zoomOrigin(), cs = C * Z, gx = Math.floor((p.x - ZX) / cs) + o.sx, gy = Math.floor((p.y - ZY) / cs) + o.sy;
    if (p.x < ZX || p.y < ZY || gx >= o.sx + ZW || gy >= o.sy + ZH) return;
    var i = meIndex(gx, gy);
    if (i >= 0) { if (s.me.cells[i] !== s.sel) { s.me.cells[i] = s.sel; E.sfx.place(); E.haptic(5); hud(); } }
    else if (!drag) { s.sel = baseAt(s.scene, gx, gy); E.sfx.pick(); setButtons(); }          // 스포이트
  }
  function startPaint() { s.kind = 'paint'; s.time = PAINT_TIME; s.lastSec = -1; setButtons(); hud(); E.sfx.level(); fit.resize(); }
  function donePaint() {
    if (s.kind !== 'paint') return;
    s.me.cells = s.me.cells.map(function (v) { return v < 0 ? W_ : v; });
    s.camo = camoOf(s.scene, s.me); s.kind = 'end'; s.hiders = [s.me];
    E.sfx.win(); finish();
  }

  /* ---------- 그리기 ---------- */
  function drawBody(x, h, ox, oy, cs, showGrid) {
    MASK.forEach(function (m, i) {
      var v = h.cells[i], px = ox + m[0] * cs, py = oy + m[1] * cs;
      if (v < 0) { x.fillStyle = 'rgba(255,255,255,.5)'; x.fillRect(px, py, cs, cs); }
      else { x.fillStyle = PAL[v]; x.fillRect(px - 0.3, py - 0.3, cs + 0.6, cs + 0.6); }
      if (showGrid) { x.strokeStyle = v < 0 ? 'rgba(17,17,17,.55)' : 'rgba(17,17,17,.28)'; x.lineWidth = 1; x.setLineDash(v < 0 ? [4, 3] : []); x.strokeRect(px + 0.5, py + 0.5, cs - 1, cs - 1); x.setLineDash([]); }
    });
  }
  function drawEyes(x, ox, oy, cs) {
    [1.5, 3.5].forEach(function (ex) { x.beginPath(); x.arc(ox + ex * cs, oy + 2.5 * cs, cs * 0.26, 0, Math.PI * 2); x.fillStyle = '#fff'; x.fill(); x.beginPath(); x.arc(ox + ex * cs, oy + 2.5 * cs, cs * 0.15, 0, Math.PI * 2); x.fillStyle = '#111'; x.fill(); });
  }
  function drawFound(x, h, reveal) {
    var cx = h.gx * C + 25, cy = h.gy * C + 30, k = Math.min(1, h.ft / 0.25), sc = reveal ? 1 : (0.6 + 0.5 * k - 0.1 * Math.max(0, Math.min(1, (h.ft - 0.25) / 0.15)));
    x.beginPath(); x.arc(cx, cy, 34 * sc, 0, Math.PI * 2); x.fillStyle = reveal ? 'rgba(255,255,255,.9)' : '#fff'; x.fill(); x.lineWidth = 3; x.strokeStyle = reveal ? '#F2242B' : '#111'; x.stroke();
    var im = imgs[h.friend]; if (im) { var iw = 52 * sc, ih = iw * (im.naturalHeight / im.naturalWidth || 1); x.drawImage(im, cx - iw / 2, cy - ih / 2, iw, ih); }
  }
  function render() {
    if (!s || !s.scene) return;
    var x = ctx; x.clearRect(0, 0, W, H);
    if (s.kind === 'paint') return renderPaint(x);
    x.save(); if (s.shake > 0) x.translate(Math.sin(s.t * 90) * 4 * (s.shake / 0.25), 0);
    x.drawImage(s.scene.canvas, 0, 0, W, H);
    var list = s.kind === 'place' ? [s.me] : s.hiders, ending = s.kind === 'over' || s.kind === 'end';
    list.forEach(function (h) {
      if (h.found) return drawFound(x, h);
      drawBody(x, h, h.gx * C, h.gy * C, C, s.kind === 'place');
      if (s.kind === 'place') { drawEyes(x, h.gx * C, h.gy * C, C); x.lineWidth = 2; x.strokeStyle = '#111'; x.setLineDash([5, 4]); x.strokeRect(h.gx * C - 2, h.gy * C - 2, BW * C + 4, BH * C + 4); x.setLineDash([]); }
      else if (ending && mode !== 'hide') drawFound(x, h, true);
      else if ((s.t + h.phase) % h.every < 0.3) drawEyes(x, h.gx * C, h.gy * C, C);
    });
    if (s.hintAt && s.t - s.hintAt.t < 2.4) { var ht = (s.t - s.hintAt.t) / 2.4; x.beginPath(); x.arc(s.hintAt.x, s.hintAt.y, 58 + Math.sin(ht * 18) * 4, 0, Math.PI * 2); x.lineWidth = 4; x.strokeStyle = 'rgba(242,36,43,' + (1 - ht) + ')'; x.stroke(); }
    x.restore();
    /* 남은 시간 띠 */
    if (s.kind === 'play') { var full = mode === 'duel' ? DUEL_TIME : (s.stage < 5 ? 25 : (s.stage < 8 ? 22 : 20)), k = Math.max(0, s.time / full); x.fillStyle = '#111'; x.fillRect(0, H - 8, W, 8); x.fillStyle = k < 0.25 ? '#F2242B' : '#FFD51C'; x.fillRect(0, H - 6, W * k, 4); }
    drawFx(x);
  }
  function renderPaint(x) {
    var o = zoomOrigin(), cs = C * Z;
    x.fillStyle = '#111'; x.fillRect(0, 0, W, H);
    x.drawImage(s.scene.canvas, o.sx * C * 2, o.sy * C * 2, ZW * C * 2, ZH * C * 2, ZX, ZY, ZW * cs, ZH * cs);
    drawBody(x, s.me, ZX + (s.me.gx - o.sx) * cs, ZY + (s.me.gy - o.sy) * cs, cs, true);
    x.lineWidth = 3; x.strokeStyle = '#fff'; x.strokeRect(ZX, ZY, ZW * cs, ZH * cs);
    /* 팔레트 */
    PAL.forEach(function (c, i) {
      var px = SX + i * (SW + SGAP), on = s.sel === i, py = SY - (on ? 6 : 0);
      E.rr(x, px, py, SW, SH, 10); x.fillStyle = c; x.fill(); x.lineWidth = on ? 4 : 2; x.strokeStyle = on ? '#FFD51C' : '#fff'; x.stroke();
      if (on) { E.rr(x, px - 3, py - 3, SW + 6, SH + 6, 12); x.lineWidth = 2; x.strokeStyle = '#111'; x.stroke(); }
    });
    var k = Math.max(0, s.time / PAINT_TIME); x.fillStyle = '#3A3835'; x.fillRect(ZX, 440, W - ZX * 2, 10); x.fillStyle = k < 0.25 ? '#F2242B' : '#FFD51C'; x.fillRect(ZX, 440, (W - ZX * 2) * k, 10);
    E.text(x, s.sel < 0 ? '지우개를 골랐어요' : '고른 색으로 몸의 칸을 눌러요', W / 2, 470, { size: 13, weight: 700, align: 'center', color: '#fff' });
    drawFx(x);
  }
  function drawFx(x) {
    s.fx.forEach(function (f) {
      var a = 1 - f.t / (f.life || 0.9);
      if (f.k === 'pop') { x.globalAlpha = a; E.text(x, f.text, Math.max(30, Math.min(W - 30, f.x)), f.y - f.t * 30, { size: 18, display: true, weight: 400, align: 'center', color: f.bad ? '#F2242B' : '#FFD51C', stroke: 4 }); x.globalAlpha = 1; }
      if (f.k === 'zone') { x.globalAlpha = Math.min(1, a * 2); E.rr(x, 20, H / 2 - 30, W - 40, 56, 14); x.fillStyle = '#111'; x.fill(); E.text(x, f.text, W / 2, H / 2 + 5, { size: 17, display: true, weight: 400, align: 'center', color: '#FFD51C' }); x.globalAlpha = 1; }
    });
  }

  /* ---------- 끝 ---------- */
  function finish() {
    var p = ARC.me(), out, opt;
    if (mode === 'hide') {
      out = ARC.finishRun(run, { score: 0, noBest: true, meta: { camo: s.camo, painted: true } });
      var grade = s.camo >= 90 ? '두리도 못 찾겠대요' : s.camo >= 70 ? '꽤 그럴듯해요' : s.camo >= 40 ? '눈 좋은 친구는 찾겠어요' : '다 보여요!';
      opt = {
        friend: 'moonjar', big: s.camo + '%', tag: '위장 점수', sub: '캡슐 숨바꼭질 · ' + grade, retryLabel: '다시 숨기', challengeLabel: '친구에게 찾아 보라고 보내기',
        onChallenge: function () { var url = ARC.challengeLink(run, s.camo, { hx: s.me.gx, hy: s.me.gy, pc: s.me.cells.join(''), f: s.me.friend }); ARC.share('캡슐 숨바꼭질', A.share.hideMe.replace('{score}', s.camo), url); },
        onSave: function () { ARC.saveCard({ color: 'yellow', title: '캡슐 숨바꼭질', big: s.camo + '%', sub: '위장 점수 · ' + grade, who: ARC.nick(), friend: 'moonjar', lines: ['오락실 Lv.' + ARC.level(ARC.me().xp).level, ARC.day()] }, 'playtion-hide.png'); }
      };
    } else if (mode === 'duel') {
      var won = s.kind === 'end' && s.hiders[0].found, sec = Math.round((DUEL_TIME - s.time) * 10) / 10;
      out = ARC.finishRun(run, { score: 0, noBest: true, meta: { duel: true, found: won, metFriends: s.met }, challenge: { n: chal.n, score: chal.sc, won: won, text: chal.n + ' 님(위장 ' + chal.sc + '%)을 ' + (won ? sec + '초 만에 찾았어요' : '20초 안에 못 찾았어요') } });
      opt = { friend: won ? chal.f : 'moonjar', big: won ? sec + '초' : '못 찾음', tag: won ? '찾았다!' : '시간 끝', sub: esc(chal.n) + ' 님의 도전장', retryLabel: '나도 숨어 보기', challengeLabel: '나도 숨어서 보내기', onChallenge: function () { location.href = PLT.url('arcade/hide?m=hide'); } };
      opt.onRetry = function () { chal = null; $('#hdChal').innerHTML = ''; modes('hide'); start('hide'); };
    } else {
      var res = { score: s.score, meta: { stage: s.stage, found: s.found, wrong: s.wrong, hint: !!s.usedHint, metFriends: s.met } };
      if (chal && chal.m === 'normal') res.challenge = { n: chal.n, score: chal.sc };
      out = ARC.finishRun(run, res);
      var sc = s.score, st = s.stage, fd = s.found;
      opt = {
        friend: 'moonjar', sub: '캡슐 숨바꼭질 · 벽 ' + st + ' · 찾은 친구 ' + fd + '명' + (out.prevBest ? ' · 이전 최고 ' + PLT.num(out.prevBest) : ''),
        onChallenge: function () { ARC.share('캡슐 숨바꼭질', A.share.hide.replace('{score}', PLT.num(sc)), ARC.challengeLink(run, sc)); },
        onSave: function () { ARC.saveCard({ color: 'yellow', title: '캡슐 숨바꼭질', big: PLT.num(sc), sub: (out.isBest ? '새 기록!  ' : '') + '벽 ' + st + ' · 찾은 친구 ' + fd + '명', who: ARC.nick(), friend: 'moonjar', lines: ['오락실 Lv.' + ARC.level(ARC.me().xp).level, ARC.day()] }, 'playtion-hide.png'); }
      };
    }
    $('#hdBest').textContent = p.bests.hide ? PLT.num(ARC.me().bests.hide.score) : 0;
    if (!opt.onRetry) opt.onRetry = function () { chal = null; $('#hdChal').innerHTML = ''; start(mode === 'duel' ? 'seek' : mode); };
    opt.onClose = function () {
      $('#hdOverlay').innerHTML = '<div class="arc-overlay"><div><img src="' + ARC.img('moonjar') + '" alt=""><h2>' + esc(String(opt.big != null ? opt.big : PLT.num(out.score))) + '</h2><p class="t-small">' + (mode === 'hide' ? '칠한 걸 친구에게 보내 보세요.' : '한 판 더 할까요?') + '</p><div class="row mt-m" style="justify-content:center"><button class="btn btn--primary" type="button" id="hdAgain">' + (mode === 'hide' ? '다시 숨기' : '한 판 더') + '</button><a class="btn btn--ghost" href="' + PLT.url('arcade/') + '">오락실로</a></div></div></div>';
      $('#hdAgain').addEventListener('click', function () { opt.onRetry(); });
    };
    ARC.showResult(out, opt);
  }

  /* ---------- 입력 ---------- */
  function bindInput() {
    var down = false, grab = null;
    canvas.addEventListener('pointerdown', function (e) {
      if (!s) return; var p = fit.pos(e); down = true; try { canvas.setPointerCapture(e.pointerId); } catch (err) { }
      if (s.kind === 'play') tapSeek(p);
      else if (s.kind === 'place') { grab = { dx: p.x - s.me.gx * C, dy: p.y - s.me.gy * C }; if (grab.dx < -10 || grab.dx > BW * C + 10 || grab.dy < -10 || grab.dy > BH * C + 10) grab = { dx: 25, dy: 30 }; move(p); }
      else if (s.kind === 'paint') tapPaint(p, false);
    });
    function move(p) { var c = clampG(Math.round((p.x - grab.dx) / C), Math.round((p.y - grab.dy) / C)); if (c.gx !== s.me.gx || c.gy !== s.me.gy) { s.me.gx = c.gx; s.me.gy = c.gy; E.sfx.pick(); } }
    canvas.addEventListener('pointermove', function (e) { if (!down || !s) return; var p = fit.pos(e); if (s.kind === 'place' && grab) move(p); else if (s.kind === 'paint') tapPaint(p, true); });
    ['pointerup', 'pointercancel'].forEach(function (ev) { canvas.addEventListener(ev, function () { down = false; grab = null; }); });
    $('#hdHint').addEventListener('click', function () {
      if (mode === 'hide' && s.kind === 'place') { start('hide'); }
      else if (mode === 'hide' && s.kind === 'paint') { s.sel = s.sel < 0 ? W_ : -1; setButtons(); }
      else useHint();
    });
    $('#hdAct').addEventListener('click', function () {
      if (mode === 'hide' && s.kind === 'place') startPaint();
      else if (mode === 'hide' && s.kind === 'paint') donePaint();
      else { if (mode !== 'duel') chal = null, $('#hdChal').innerHTML = ''; start(mode); }
    });
  }
  function modes(cur) {
    var host = $('#hdModes'); cur = cur || (mode === 'duel' ? 'seek' : mode);
    host.innerHTML = '<button type="button" class="chip" data-mode="seek" aria-pressed="' + (cur === 'seek') + '">숨은 친구 찾기</button><button type="button" class="chip" data-mode="hide" aria-pressed="' + (cur === 'hide') + '">내가 숨기</button>';
    PLT.$$('[data-mode]', host).forEach(function (b) { b.addEventListener('click', function () { chal = null; $('#hdChal').innerHTML = ''; modes(b.getAttribute('data-mode')); start(b.getAttribute('data-mode')); }); });
  }
  function help() {
    PLT.modal({ title: '캡슐 숨바꼭질', body: '<ul class="arc-help t-small"><li><b>숨은 친구 찾기</b> — 가챠샵 벽에 몸을 칠하고 숨은 친구를 찾아서 눌러요. 벽마다 2~5명이 숨어 있고, 다 찾으면 남은 시간만큼 보너스를 받고 다음 벽으로 가요.</li><li>틀린 곳을 누르면 2초가 깎여요. 시간이 다 되면 끝나요. 힌트는 한 판에 한 번이에요.</li><li>숨은 친구는 벽 색은 흉내 내도 기계 테두리나 캡슐 무늬는 못 그려요. 무늬가 끊긴 곳을 보세요. 이따금 눈도 깜빡여요.</li><li><b>내가 숨기</b> — 자리를 고르고 40초 동안 몸의 26칸을 칠해요. 벽을 누르면 그 색이 골라져요. 벽과 같은 색인 칸의 비율이 위장 점수예요.</li><li>다 칠하면 친구에게 도전장을 보낼 수 있어요. 친구가 20초 안에 못 찾으면 내가 이겨요.</li></ul>' });
  }
  function validChal() {
    if (!chal) return;
    if (chal.m === 'hide') {
      var pc = String(chal.pc || ''), hx = +chal.hx, hy = +chal.hy;
      if (!/^[0-7]{26}$/.test(pc) || hx !== Math.floor(hx) || hy !== Math.floor(hy) || hx < 0 || hx > COLS - BW || hy < 4 || hy > ROWS - BH) { chal = null; return; }
      chal.cells = pc.split('').map(Number); chal.hx = hx; chal.hy = hy; chal.sc = Math.max(0, Math.min(100, Math.round(+chal.sc || 0)));
      chal.f = ARC.friend(chal.f).id;
    } else if (chal.m !== 'normal') chal = null;
  }

  ARC.ready.then(function (p) {
    ARC.nav('');
    E.chrome({ title: '캡슐 숨바꼭질', friend: 'moonjar', onHelp: help });
    fit = E.fit(canvas, W, H, 480); ctx = fit.ctx;
    $('#hdBest').textContent = p.bests.hide ? PLT.num(p.bests.hide.score) : 0;
    validChal();
    var map = {}; A.friends.forEach(function (f) { map[f.id] = ARC.img(f.id, true); });
    return E.loadImages(map).then(function (im) {
      imgs = im;
      var first = 'seek';
      if (chal && chal.m === 'hide') { first = 'duel'; $('#hdChal').innerHTML = '<div class="arc-chal">' + ARC.avatar(chal.f, '', 34) + '<span><b>' + esc(chal.n) + '</b> 님이 이 벽에 숨었어요 · 위장 ' + chal.sc + '%<br><small class="t-micro">20초 안에 찾으면 이겨요. 틀리면 3초가 깎여요.</small></span></div>'; }
      else if (chal) { $('#hdChal').innerHTML = '<div class="arc-chal">' + ARC.avatar('moonjar', '', 34) + '<span><b>' + esc(chal.n) + '</b> 님의 도전장 · ' + PLT.num(chal.sc) + '점<br><small class="t-micro">같은 벽에서 겨뤄요. 점수가 더 높으면 이겨요.</small></span></div>'; }
      else if (PLT.param('m') === 'hide') first = 'hide';
      modes(first === 'duel' ? 'seek' : first); fit.resize(); E.toStage(); bindInput(); start(first);
    });
  });
})();
