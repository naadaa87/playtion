/* =====================================================================
   PLAYTION ARCADE — 탑 쌓기 (tower.js) · 태엽봇
   좌우로 움직이는 가챠 기계를 딱 맞는 순간에 눌러 쌓는다.
   · 아래 기계와 겹친 만큼만 남고, 삐져나온 쪽은 잘려 떨어진다.
   · 5px 안으로 맞추면 '완벽' — 잘리지 않는다. 완벽을 세 번 이으면 폭이 조금씩 돌아온다.
   · 하나도 안 겹치면 끝. 기록은 쌓은 층수.
   같은 시드면 기계 색·나오는 방향·빠르기가 같아서 도전 링크로 같은 판을 겨룬다.
   ===================================================================== */
(function () {
  'use strict';
  var PLT = window.PLT, ARC = window.ARC, E = window.ARCE, A = window.PLT_ARCADE, $ = PLT.$, esc = PLT.esc;
  var W = 360, H = 520, BH = 28, BASE_W = 190, GROUND = H - 64, PERFECT = 5;
  var COLS = ['#F2242B', '#063BCC', '#FFD51C', '#0E9F6E', '#FF8A3D'];
  var SKY = [[0, [255, 243, 220]], [14, [207, 232, 255]], [32, [255, 205, 170]], [50, [38, 52, 128]], [75, [12, 16, 48]]];
  var canvas = $('#twCanvas'), fit, ctx, imgs = {}, loop, run, s, chal = ARC.readChallenge();
  if (chal && chal.g !== 'tower') chal = null;

  function start() {
    run = ARC.startRun('tower', 'normal', chal ? chal.s : undefined);
    s = { rng: ARC.rng(run.seed), t: 0, stack: [{ x: (W - BASE_W) / 2, w: BASE_W, c: 3 }], cur: null, falls: [], fx: [], combo: 0, bestCombo: 0, perfects: 0, cam: 0, over: false, wait: 0, squash: 0 };
    spawn(); $('#twOverlay').innerHTML = ''; hud();
    if (!loop) loop = E.loop(update, render);
    loop.start(); E.sfx.tap();
  }
  function floors() { return s.stack.length - 1; }
  function hud() { $('#twScore').textContent = floors(); $('#twInfo').textContent = s.combo >= 2 ? '완벽 ' + s.combo + '번 연속' : '폭 ' + Math.round(s.stack[s.stack.length - 1].w / BASE_W * 100) + '%'; }
  function spawn() {
    var top = s.stack[s.stack.length - 1], n = s.stack.length, left = s.rng() < 0.5;
    var c = Math.floor(s.rng() * COLS.length); if (c === top.c) c = (c + 1) % COLS.length;
    s.cur = { w: top.w, x: left ? -top.w : W, dir: left ? 1 : -1, speed: Math.min(340, 118 + n * 5.5) * (0.92 + s.rng() * 0.16), c: c };
  }
  function drop() {
    if (!s || s.over || !s.cur) return;
    var top = s.stack[s.stack.length - 1], c = s.cur, L = Math.max(c.x, top.x), R = Math.min(c.x + c.w, top.x + top.w), ov = R - L, y = rowY(s.stack.length);
    if (ov <= 0) {                                               // 하나도 안 겹침 → 끝
      s.falls.push({ x: c.x, y: y, w: c.w, c: c.c, vx: c.dir * 40, vy: 0, rot: 0, vr: c.dir * 2 });
      s.cur = null; s.over = true; s.wait = 1.0; E.sfx.over(); E.haptic([40, 60, 40]); return;
    }
    if (Math.abs(c.x - top.x) <= PERFECT) {                      // 완벽
      s.combo++; s.perfects++; s.bestCombo = Math.max(s.bestCombo, s.combo);
      var w = top.w, x = top.x;
      if (s.combo >= 3 && w < BASE_W) { var grow = Math.min(8, BASE_W - w); w += grow; x = Math.max(4, Math.min(W - w - 4, x - grow / 2)); }
      s.stack.push({ x: x, w: w, c: c.c });
      s.fx.push({ k: 'txt', x: x + w / 2, y: y - 10, t: 0, life: 0.8, text: s.combo >= 3 ? '완벽 ×' + s.combo : '완벽!' });
      s.fx.push({ k: 'flash', x: x, y: y, w: w, t: 0, life: 0.3 });
      E.sfx.chain(Math.min(6, s.combo)); E.haptic(12);
    } else {                                                     // 겹친 만큼만 남기고 자른다
      s.combo = 0;
      s.stack.push({ x: L, w: ov, c: c.c });
      var cutL = c.x < top.x;                                    // 왼쪽이 잘렸는가
      s.falls.push({ x: cutL ? c.x : R, y: y, w: c.w - ov, c: c.c, vx: cutL ? -50 : 50, vy: 0, rot: 0, vr: cutL ? -3 : 3 });
      E.sfx.place(); E.haptic(6);
    }
    s.squash = 0.12;
    if (floors() % 10 === 0) { s.fx.push({ k: 'zone', t: 0, life: 1.1, text: floors() + '층!' }); E.sfx.level(); }
    spawn(); hud();
  }
  function rowY(i) { return GROUND - (i + 1) * BH + s.cam; }    // i번째 블록의 윗변 y

  function update(dt) {
    if (!s) return;
    s.t += dt; if (s.squash > 0) s.squash -= dt;
    var target = Math.max(0, s.stack.length * BH - 250); s.cam += (target - s.cam) * Math.min(1, dt * 6);
    if (s.cur) {
      var c = s.cur, lo = -c.w * 0.55, hi = W - c.w * 0.45;
      c.x += c.dir * c.speed * dt;
      if (c.x > hi) { c.x = hi; c.dir = -1; } else if (c.x < lo) { c.x = lo; c.dir = 1; }
    }
    s.falls = s.falls.filter(function (f) { f.vy += 1500 * dt; f.y += f.vy * dt; f.x += f.vx * dt; f.rot += f.vr * dt; return f.y < H + 80; });
    s.fx = s.fx.filter(function (f) { f.t += dt; return f.t < f.life; });
    if (s.over) { s.wait -= dt; if (s.wait <= 0 && !s.done) { s.done = true; loop.stop(); finish(); } }
  }

  /* ---------- 그리기 ---------- */
  function sky(n) {
    for (var i = SKY.length - 1; i >= 0; i--) if (n >= SKY[i][0]) {
      var a = SKY[i], b = SKY[Math.min(SKY.length - 1, i + 1)], k = b === a ? 0 : Math.min(1, (n - a[0]) / (b[0] - a[0]));
      return 'rgb(' + [0, 1, 2].map(function (j) { return Math.round(a[1][j] + (b[1][j] - a[1][j]) * k); }).join(',') + ')';
    }
    return '#FFF3DC';
  }
  function block(x, bx, by, w, col, alpha) {
    if (w < 1) return;
    x.globalAlpha = alpha == null ? 1 : alpha;
    x.fillStyle = COLS[col]; x.fillRect(bx, by, w, BH);
    if (w > 26) {                                                // 창과 캡슐, 다이얼
      x.fillStyle = '#fff'; x.fillRect(bx + 7, by + 6, w - 14, 10);
      for (var cx = bx + 14; cx < bx + w - 10; cx += 15) { x.beginPath(); x.arc(cx, by + 11, 3.2, 0, Math.PI * 2); x.fillStyle = COLS[(col + 1 + ((cx | 0) % 3)) % COLS.length]; x.fill(); }
      x.fillStyle = col === 2 ? '#111' : '#fff'; x.fillRect(bx + w / 2 - 6, by + 20, 12, 3);
    }
    x.lineWidth = 2.5; x.strokeStyle = '#111'; x.strokeRect(bx + 1.25, by + 1.25, w - 2.5, BH - 2.5);
    x.globalAlpha = 1;
  }
  function render() {
    if (!s) return;
    var x = ctx, n = floors(), i;
    x.fillStyle = sky(n + (s.cam % BH) / BH); x.fillRect(0, 0, W, H);
    /* 구름·별: 높이에 따라 */
    var dark = n > 44;
    for (i = 0; i < 14; i++) {
      var hx = (i * 97 + 31) % W, hy = ((i * 173 + 60) % 700) - 180 + (s.cam * (0.25 + (i % 3) * 0.1)) % 700; hy = ((hy % 700) + 700) % 700 - 90;
      if (dark) { x.fillStyle = 'rgba(255,255,255,' + (0.5 + (i % 3) * 0.2) + ')'; x.fillRect(hx, hy, 2 + (i % 2), 2 + (i % 2)); }
      else if (i % 2 === 0 && n > 6) { x.fillStyle = 'rgba(255,255,255,.75)'; E.rr(x, hx - 30, hy, 64 + (i % 3) * 14, 18, 9); x.fill(); }
    }
    /* 땅과 층수 눈금 */
    var gy = GROUND + s.cam;
    if (gy < H + 10) { x.fillStyle = '#111'; x.fillRect(0, gy, W, 4); x.fillStyle = '#E8E5E1'; x.fillRect(0, gy + 4, W, H - gy); for (i = 0; i < 9; i++) { x.fillStyle = i % 2 ? '#fff' : '#E8E5E1'; x.fillRect(i * 45, gy + 4, 45, 20); } }
    for (i = 10; i <= s.stack.length + 12; i += 10) { var my = GROUND - i * BH + s.cam; if (my < -10 || my > H) continue; x.fillStyle = dark ? 'rgba(255,255,255,.55)' : 'rgba(17,17,17,.35)'; x.fillRect(0, my, 14, 2); E.text(x, i + '층', 18, my + 4, { size: 11, weight: 900, color: dark ? 'rgba(255,255,255,.7)' : 'rgba(17,17,17,.5)' }); }
    /* 쌓인 기계 */
    var from = Math.max(0, s.stack.length - 22);
    for (i = from; i < s.stack.length; i++) {
      var b = s.stack[i], by = rowY(i), top = i === s.stack.length - 1 && s.squash > 0;
      if (top) { x.save(); x.translate(0, 3 * (s.squash / 0.12)); }
      block(x, b.x, by, b.w, b.c);
      if (top) x.restore();
    }
    /* 움직이는 기계와 태엽봇 */
    if (s.cur) {
      var c = s.cur, cy = rowY(s.stack.length) - 5, im = imgs.windbot;
      block(x, c.x, cy, c.w, c.c);
      if (im) { var iw = 38, ih = iw * (im.naturalHeight / im.naturalWidth || 1), bob = Math.sin(s.t * 9) * 1.5; x.drawImage(im, c.x + c.w / 2 - iw / 2, cy - ih + 5 + bob, iw, ih); }
      var tp = s.stack[s.stack.length - 1]; x.strokeStyle = dark ? 'rgba(255,255,255,.25)' : 'rgba(17,17,17,.16)'; x.lineWidth = 1; x.setLineDash([4, 5]); x.beginPath(); x.moveTo(tp.x, cy - 60); x.lineTo(tp.x, cy + BH); x.moveTo(tp.x + tp.w, cy - 60); x.lineTo(tp.x + tp.w, cy + BH); x.stroke(); x.setLineDash([]);
    }
    s.falls.forEach(function (f) { x.save(); x.translate(f.x + f.w / 2, f.y + BH / 2); x.rotate(f.rot); block(x, -f.w / 2, -BH / 2, f.w, f.c, 0.9); x.restore(); });
    s.fx.forEach(function (f) {
      var a = 1 - f.t / f.life;
      if (f.k === 'flash') { x.globalAlpha = a; x.fillStyle = '#fff'; x.fillRect(f.x - 6 * (1 - a), f.y + s.cam * 0 - 2, f.w + 12 * (1 - a), BH + 4); x.globalAlpha = 1; }
      if (f.k === 'txt') { x.globalAlpha = Math.min(1, a * 2); E.text(x, f.text, Math.max(50, Math.min(W - 50, f.x)), f.y - f.t * 34, { size: 20, display: true, weight: 400, align: 'center', color: '#FFD51C', stroke: 5 }); x.globalAlpha = 1; }
      if (f.k === 'zone') { x.globalAlpha = Math.min(1, a * 2); E.text(x, f.text, W / 2, 92, { size: 40, display: true, weight: 400, align: 'center', color: '#fff', stroke: 7 }); x.globalAlpha = 1; }
    });
    if (n === 0 && !s.over) E.text(x, '기계가 딱 겹칠 때 화면을 눌러요', W / 2, 150, { size: 15, weight: 900, align: 'center', color: '#111', stroke: 4, strokeColor: '#fff' });
  }

  function finish() {
    var n = floors(), res = { score: n, meta: { floors: n, perfects: s.perfects, combo: s.bestCombo } };
    if (chal) res.challenge = { n: chal.n, score: chal.sc };
    var out = ARC.finishRun(run, res), perf = s.perfects, combo = s.bestCombo;
    $('#twBest').textContent = ARC.me().bests.tower ? ARC.me().bests.tower.score : 0;
    ARC.showResult(out, {
      friend: 'windbot', big: n + '층', sub: '탑 쌓기 · 완벽 ' + perf + '번 · 최고 연속 ' + combo + '번' + (out.prevBest ? ' · 이전 최고 ' + out.prevBest + '층' : ''),
      onRetry: again,
      onChallenge: function () { ARC.share('탑 쌓기', A.share.tower.replace('{score}', n), ARC.challengeLink(run, n)); },
      onSave: function () { ARC.saveCard({ color: 'ink', title: '탑 쌓기', big: n + '층', sub: (out.isBest ? '새 기록!  ' : '') + '완벽 ' + perf + '번', who: ARC.nick(), friend: 'windbot', lines: ['오락실 Lv.' + ARC.level(ARC.me().xp).level, ARC.day()] }, 'playtion-tower.png'); },
      onClose: function () { $('#twOverlay').innerHTML = '<div class="arc-overlay"><div><img src="' + ARC.img('windbot') + '" alt=""><h2>' + n + '층</h2><p class="t-small">한 판 더 할까요?</p><div class="row mt-m" style="justify-content:center"><button class="btn btn--primary" type="button" id="twAgain">한 판 더</button><a class="btn btn--ghost" href="' + PLT.url('arcade/') + '">오락실로</a></div></div></div>'; $('#twAgain').addEventListener('click', again); }
    });
  }
  function again() { chal = null; $('#twChal').innerHTML = ''; start(); }
  function help() {
    PLT.modal({ title: '탑 쌓기', body: '<ul class="arc-help t-small"><li>가챠 기계가 좌우로 움직여요. 아래 기계와 딱 겹칠 때 화면을 누르면 그 자리에 쌓여요. 키보드는 스페이스바.</li><li>삐져나온 부분은 잘려서 떨어지고, 다음 기계는 그만큼 좁아져요.</li><li>거의 정확히 맞추면 <b>완벽</b>이에요. 잘리지 않고, 세 번 연달아 완벽이면 폭이 조금씩 돌아와요.</li><li>하나도 겹치지 않으면 끝나요. 높이 올라갈수록 기계가 빨라져요.</li><li>기록은 쌓은 층수예요.</li></ul>' });
  }

  ARC.ready.then(function (p) {
    ARC.nav('');
    E.chrome({ title: '탑 쌓기', friend: 'windbot', onHelp: help });
    fit = E.fit(canvas, W, H, 480); ctx = fit.ctx;
    $('#twBest').textContent = p.bests.tower ? p.bests.tower.score : 0;
    return E.loadImages({ windbot: ARC.img('windbot', true) }).then(function (im) {
      imgs = im;
      if (chal) $('#twChal').innerHTML = '<div class="arc-chal">' + ARC.avatar('windbot', '', 34) + '<span><b>' + esc(chal.n) + '</b> 님의 도전장 · ' + PLT.num(chal.sc) + '층<br><small class="t-micro">같은 순서로 기계가 나와요. 더 높이 쌓으면 이겨요.</small></span></div>';
      canvas.addEventListener('pointerdown', function (e) { e.preventDefault(); drop(); });
      document.addEventListener('keydown', function (e) { if (e.key === ' ' || e.key === 'Enter') { if (document.querySelector('.modal')) return; e.preventDefault(); drop(); } });
      $('#twRestart').addEventListener('click', again);
      fit.resize(); E.toStage(); start();
    });
  });
})();
