/* =====================================================================
   PLAYTION ARCADE — 잉코의 등용문 (koi.js) · 잉코
   화면을 누르면 잉코가 위로 팔딱, 놓으면 가라앉는다. 가챠 기계 기둥 사이의 문을 지난다.
   · 기둥이나 강바닥에 닿으면 끝. 기록은 지난 문의 수.
   · 문이 조금씩 좁아지고 물살이 빨라진다. 30문을 넘으면 잉코가 금빛으로 빛난다.
   같은 시드면 문의 높이가 같아서 도전 링크로 같은 물길을 겨룬다.
   ===================================================================== */
(function () {
  'use strict';
  var PLT = window.PLT, ARC = window.ARC, E = window.ARCE, A = window.PLT_ARCADE, $ = PLT.$, esc = PLT.esc;
  var W = 360, H = 520, GRAV = 1350, FLAP = -385, R = 12, KX = 96, PW = 58, GAP_X = 200, BED = H - 34;
  var COLS = ['#F2242B', '#FFD51C', '#063BCC', '#0E9F6E', '#FF8A3D'];
  var canvas = $('#koCanvas'), fit, ctx, imgs = {}, loop, run, s, chal = ARC.readChallenge();
  if (chal && chal.g !== 'koi') chal = null;

  function start() {
    run = ARC.startRun('koi', 'normal', chal ? chal.s : undefined);
    s = { rng: ARC.rng(run.seed), t: 0, y: H * 0.45, vy: 0, on: false, pipes: [], n: 0, score: 0, over: false, wait: 0, scroll: 0, lastGap: H * 0.45, bub: [], fx: [], flapT: 9 };
    for (var i = 0; i < 12; i++) s.bub.push({ x: Math.random() * W, y: Math.random() * H, r: 2 + Math.random() * 4, v: 18 + Math.random() * 30 });
    $('#koOverlay').innerHTML = ''; hud();
    if (!loop) loop = E.loop(update, render);
    loop.start();
  }
  function hud() { $('#koScore').textContent = s.score; }
  function speed() { return 132 + Math.min(70, s.score * 1.4); }
  function addPipe(x) {
    var gap = Math.max(118, 160 - s.n * 0.8), lo = 70 + gap / 2, hi = BED - 60 - gap / 2;
    var y = lo + s.rng() * (hi - lo); y = Math.max(s.lastGap - 150, Math.min(s.lastGap + 150, y)); y = Math.max(lo, Math.min(hi, y));
    s.lastGap = y; s.pipes.push({ x: x, y: y, gap: gap, c: s.n % COLS.length, passed: false }); s.n++;
  }
  function flap() {
    if (!s || s.over) return;
    if (!s.on) { s.on = true; addPipe(W + 60); }
    s.vy = FLAP; s.flapT = 0; E.sfx.jump(); E.haptic(5);
  }
  function update(dt) {
    if (!s) return;
    s.t += dt; s.flapT += dt;
    s.bub.forEach(function (b) { b.y -= b.v * dt; b.x -= (s.on && !s.over ? speed() * 0.25 : 8) * dt; if (b.y < -10) { b.y = H + 10; b.x = Math.random() * W; } if (b.x < -10) b.x = W + 10; });
    s.fx = s.fx.filter(function (f) { f.t += dt; return f.t < f.life; });
    if (!s.on) { s.y = H * 0.45 + Math.sin(s.t * 3) * 8; return; }
    s.vy += GRAV * dt; s.y += s.vy * dt;
    if (s.y < R) { s.y = R; s.vy = 0; }
    if (s.over) { if (s.y > BED - R) { s.y = BED - R; s.vy = 0; } s.wait -= dt; if (s.wait <= 0 && !s.done) { s.done = true; loop.stop(); finish(); } return; }
    var v = speed(); s.scroll += v * dt;
    var last = s.pipes[s.pipes.length - 1]; if (last.x < W - GAP_X + 60) addPipe(last.x + GAP_X);
    for (var i = 0; i < s.pipes.length; i++) {
      var p = s.pipes[i]; p.x -= v * dt;
      if (!p.passed && p.x + PW < KX - R) { p.passed = true; s.score++; hud(); E.sfx.star(); if (s.score % 10 === 0) { s.fx.push({ k: 'zone', t: 0, life: 1.2, text: s.score === 30 ? '금빛 잉코!' : s.score + '문 통과!' }); E.sfx.level(); } }
      var topH = p.y - p.gap / 2, botY = p.y + p.gap / 2;
      var hitTop = hitRect(KX, s.y, R, p.x, -200, PW, topH + 200), hitBot = hitRect(KX, s.y, R, p.x, botY, PW, BED - botY + 200);
      if (hitTop || hitBot) return die();
    }
    if (s.pipes[0].x < -PW - 20) s.pipes.shift();
    if (s.y > BED - R) { s.y = BED - R; return die(); }
  }
  /* 원(잉코)과 사각형(기둥)이 닿았는가 */
  function hitRect(cx, cy, r, rx, ry, rw, rh) { var nx = Math.max(rx, Math.min(cx, rx + rw)), ny = Math.max(ry, Math.min(cy, ry + rh)), dx = cx - nx, dy = cy - ny; return dx * dx + dy * dy < r * r; }
  function die() { s.over = true; s.wait = 0.9; s.vy = Math.min(s.vy, -160); E.sfx.over(); E.haptic([40, 60, 40]); s.fx.push({ k: 'hit', t: 0, life: 0.25 }); }

  /* ---------- 그리기 ---------- */
  function pipe(x, p) {
    var col = COLS[p.c], topH = p.y - p.gap / 2, botY = p.y + p.gap / 2;
    [[0, topH], [botY, BED - botY]].forEach(function (seg, k) {
      var y0 = seg[0], h = seg[1]; if (h <= 0) return;
      x.fillStyle = col; x.fillRect(p.x, y0, PW, h); x.lineWidth = 2.5; x.strokeStyle = '#111'; x.strokeRect(p.x + 1.25, y0 + (k ? 1 : -3), PW - 2.5, h + 2);
      for (var wy = (k ? y0 + 30 : y0 + h - 56); k ? wy < y0 + h - 14 : wy > -20; wy += k ? 46 : -46) {
        x.fillStyle = '#fff'; x.fillRect(p.x + 10, wy, PW - 20, 24); x.lineWidth = 1.5; x.strokeRect(p.x + 10, wy, PW - 20, 24);
        E.drawMiniCapsule(x, p.x + 21, wy + 12, 5, COLS[(p.c + 1) % 5]); E.drawMiniCapsule(x, p.x + 37, wy + 13, 5, COLS[(p.c + 3) % 5]);
      }
      var cy = k ? y0 : y0 + h - 20;                               // 문턱(캡)
      x.fillStyle = '#111'; E.rr(x, p.x - 6, cy, PW + 12, 20, 6); x.fill(); x.fillStyle = col; E.rr(x, p.x - 3, cy + 3, PW + 6, 14, 4); x.fill();
    });
  }
  function render() {
    if (!s) return;
    var x = ctx, g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#D9F1FF'); g.addColorStop(1, '#6FB9F0'); x.fillStyle = g; x.fillRect(0, 0, W, H);
    x.fillStyle = 'rgba(255,255,255,.16)'; for (var i = 0; i < 4; i++) { var rx = ((i * 130 - s.scroll * 0.15) % (W + 160) + W + 160) % (W + 160) - 80; x.beginPath(); x.moveTo(rx, 0); x.lineTo(rx + 46, 0); x.lineTo(rx - 50, H); x.lineTo(rx - 96, H); x.closePath(); x.fill(); }
    s.bub.forEach(function (b) { x.beginPath(); x.arc(b.x, b.y, b.r, 0, Math.PI * 2); x.strokeStyle = 'rgba(255,255,255,.7)'; x.lineWidth = 1.5; x.stroke(); });
    s.pipes.forEach(function (p) { pipe(x, p); });
    /* 강바닥 */
    x.fillStyle = '#111'; x.fillRect(0, BED, W, 4); x.fillStyle = '#F4E3B5'; x.fillRect(0, BED + 4, W, H - BED);
    for (i = 0; i < 12; i++) { var px = ((i * 37 - s.scroll) % (W + 40) + W + 40) % (W + 40) - 20; x.fillStyle = i % 3 ? '#E2CB8F' : '#fff'; x.beginPath(); x.ellipse(px, BED + 14 + (i % 3) * 5, 7, 3.5, 0, 0, Math.PI * 2); x.fill(); }
    /* 잉코 */
    var im = imgs.koi, rot = Math.max(-0.5, Math.min(1.25, s.vy / 520)), gold = s.score >= 30;
    x.save(); x.translate(KX, s.y); x.rotate(rot);
    if (gold) { x.beginPath(); x.arc(0, 0, 25 + Math.sin(s.t * 8) * 2, 0, Math.PI * 2); x.fillStyle = 'rgba(255,213,28,.45)'; x.fill(); }
    var sc = s.flapT < 0.12 ? 1.08 : 1;
    if (im) { var iw = 46 * sc, ih = iw * (im.naturalHeight / im.naturalWidth || 1); x.drawImage(im, -iw / 2, -ih / 2, iw, ih); } else { x.beginPath(); x.arc(0, 0, R, 0, Math.PI * 2); x.fillStyle = '#F2242B'; x.fill(); }
    x.restore();
    s.fx.forEach(function (f) {
      var a = 1 - f.t / f.life;
      if (f.k === 'zone') { x.globalAlpha = Math.min(1, a * 2); E.text(x, f.text, W / 2, 100, { size: 32, display: true, weight: 400, align: 'center', color: '#FFD51C', stroke: 7 }); x.globalAlpha = 1; }
      if (f.k === 'hit') { x.globalAlpha = a * 0.7; x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); x.globalAlpha = 1; }
    });
    if (!s.on) { E.text(x, '눌러서 위로 팔딱', W / 2, H * 0.45 + 70, { size: 18, weight: 900, align: 'center', color: '#fff', stroke: 5 }); E.text(x, '기둥 사이 문을 지나가요', W / 2, H * 0.45 + 96, { size: 13, weight: 700, align: 'center', color: '#fff', stroke: 4 }); }
    else if (!s.over) E.text(x, String(s.score), W / 2, 58, { size: 44, display: true, weight: 400, align: 'center', color: '#fff', stroke: 7 });
  }

  function finish() {
    var n = s.score, res = { score: n, meta: { gates: n } };
    if (chal) res.challenge = { n: chal.n, score: chal.sc };
    var out = ARC.finishRun(run, res);
    $('#koBest').textContent = ARC.me().bests.koi ? ARC.me().bests.koi.score : 0;
    ARC.showResult(out, {
      friend: 'koi', big: n + '문', sub: '잉코의 등용문' + (n >= 30 ? ' · 금빛 잉코' : '') + (out.prevBest ? ' · 이전 최고 ' + out.prevBest + '문' : ''),
      onRetry: again,
      onChallenge: function () { ARC.share('잉코의 등용문', A.share.koi.replace('{score}', n), ARC.challengeLink(run, n)); },
      onSave: function () { ARC.saveCard({ color: 'blue', title: '잉코의 등용문', big: n + '문', sub: out.isBest ? '새 기록!' : '다음엔 더 멀리', who: ARC.nick(), friend: 'koi', lines: ['오락실 Lv.' + ARC.level(ARC.me().xp).level, ARC.day()] }, 'playtion-koi.png'); },
      onClose: function () { $('#koOverlay').innerHTML = '<div class="arc-overlay"><div><img src="' + ARC.img('koi') + '" alt=""><h2>' + n + '문</h2><p class="t-small">한 번만 더?</p><div class="row mt-m" style="justify-content:center"><button class="btn btn--primary" type="button" id="koAgain">한 판 더</button><a class="btn btn--ghost" href="' + PLT.url('arcade/') + '">오락실로</a></div></div></div>'; $('#koAgain').addEventListener('click', again); }
    });
  }
  function again() { chal = null; $('#koChal').innerHTML = ''; start(); }
  function help() {
    PLT.modal({ title: '잉코의 등용문', body: '<ul class="arc-help t-small"><li>화면을 누르면 잉코가 위로 팔딱 뛰어요. 가만히 두면 가라앉아요. 키보드는 스페이스바.</li><li>가챠 기계 기둥 사이의 문을 지나면 1문이에요.</li><li>기둥이나 강바닥에 닿으면 끝나요. 위쪽 물 밖으로는 못 나가요.</li><li>갈수록 문이 좁아지고 물살이 빨라져요. 30문을 넘으면 잉코가 금빛으로 빛나요.</li></ul>' });
  }

  ARC.ready.then(function (p) {
    ARC.nav('');
    E.chrome({ title: '잉코의 등용문', friend: 'koi', onHelp: help });
    fit = E.fit(canvas, W, H, 480); ctx = fit.ctx;
    $('#koBest').textContent = p.bests.koi ? p.bests.koi.score : 0;
    return E.loadImages({ koi: ARC.img('koi', true) }).then(function (im) {
      imgs = im;
      if (chal) $('#koChal').innerHTML = '<div class="arc-chal">' + ARC.avatar('koi', '', 34) + '<span><b>' + esc(chal.n) + '</b> 님의 도전장 · ' + PLT.num(chal.sc) + '문<br><small class="t-micro">같은 물길이에요. 더 멀리 가면 이겨요.</small></span></div>';
      canvas.addEventListener('pointerdown', function (e) { e.preventDefault(); flap(); });
      document.addEventListener('keydown', function (e) { if (e.key === ' ' || e.key === 'ArrowUp') { if (document.querySelector('.modal')) return; e.preventDefault(); flap(); } });
      $('#koRestart').addEventListener('click', again);
      fit.resize(); E.toStage(); start();
    });
  });
})();
