/* =====================================================================
   PLAY GACHA — 플레이 가챠 화면 (pages/playgacha.js)
   ---------------------------------------------------------------------
   규칙은 data/playgacha.js, 추첨은 assets/js/playgacha-db.js (실서비스에서는 서버)가 맡고,
   이 파일은 머신·캡슐 열기 연출·컬렉션·확률표를 그려요.
   연출은 이미 정해진 결과를 보여 주는 것뿐이라, 화면에서 결과를 바꿀 수는 없어요.
   ===================================================================== */
(function () {
  'use strict';
  var PLT = window.PLT; if (!PLT || PLT.page !== 'play' || !PLT.pg) return;
  var PG = PLT.pg, CF = PG.cfg, C = CF.data, $ = PLT.$, $$ = PLT.$$, esc = PLT.esc;
  var S = null, cur = '', busy = false, dome = null, fast = !!PLT.ls.get('pg-fast', false);
  var reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  var sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  var TK = { n: ['#F2242B', '#fff'], r: ['#063BCC', '#fff'], sr: ['#FFD51C', '#111'], s: ['#111', '#FFD51C'], p: ['#E8E5E1', '#111'], g: ['#F5B800', '#111'] };
  var tstyle = function (k) { var t = TK[k] || TK.n; return '--tc:' + t[0] + ';--tk:' + t[1]; };
  var pct = function (n) { return (Math.round(n * 1000) / 1000) + '%'; };
  var skin = function (r) { return r.kind === 'figure' ? r.tier : r.kind === 'points' ? 'p' : 'g'; };
  var MARK = { p: 'P', g: '★', s: '?' };
  var cap = function (k) { return '<span class="pg-cap pg-cap--' + k + '"' + (MARK[k] ? ' data-mark="' + MARK[k] + '"' : '') + '></span>'; };
  var buzz = function (p) { try { if (navigator.vibrate && !reduce) navigator.vibrate(p); } catch (e) { /* 진동이 없는 기기 */ } };
  var hot = function (r) { return r.kind === 'prize' || (r.kind === 'figure' && (r.tier === 'sr' || r.tier === 's')) || (r.kind === 'points' && r.points >= 500); };

  /* ------------------------------------------------------------------
     효과음 — 파일 없이 브라우저에서 바로 만들어요
     ------------------------------------------------------------------ */
  var snd = (function () {
    var ac = null, off = PLT.ls.get('pg-mute', false);
    function ctx() { if (off) return null; try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); } catch (e) { ac = null; } return ac; }
    function tone(f, t0, dur, type, vol, f2) {
      var a = ctx(); if (!a) return;
      var o = a.createOscillator(), g = a.createGain(), t = a.currentTime + (t0 || 0);
      o.type = type || 'triangle'; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol || 0.12, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(a.destination); o.start(t); o.stop(t + dur + 0.03);
    }
    function noise(t0, dur, vol) {
      var a = ctx(); if (!a) return;
      var n = Math.floor(a.sampleRate * dur), b = a.createBuffer(1, n, a.sampleRate), d = b.getChannelData(0);
      for (var i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
      var s = a.createBufferSource(), g = a.createGain(); s.buffer = b; g.gain.value = vol || 0.08; s.connect(g); g.connect(a.destination); s.start(a.currentTime + (t0 || 0));
    }
    var ARP = { n: [523, 659], r: [523, 659, 784], sr: [523, 659, 784, 1047], s: [392, 523, 659, 784, 1047, 1319, 1568], g: [523, 659, 784, 1047, 1319, 1047, 1319, 1568] };
    return {
      get off() { return off; },
      toggle: function () { off = !off; PLT.ls.set('pg-mute', off); if (!off) tone(880, 0, 0.08, 'square', 0.06); return off; },
      tick: function (i) { tone(700 + (i || 0) * 90, 0, 0.05, 'square', 0.05); noise(0, 0.05, 0.05); },
      drop: function () { tone(330, 0, 0.16, 'sine', 0.16, 110); noise(0.14, 0.07, 0.1); tone(180, 0.2, 0.08, 'sine', 0.1, 120); },
      shake: function (i) { noise(0, 0.06, 0.09); tone(240 + i * 70, 0, 0.06, 'square', 0.04); },
      up: function () { tone(660, 0, 0.1, 'square', 0.07, 1320); tone(1320, 0.1, 0.16, 'triangle', 0.1); },
      pop: function (i) { tone(440 + (i || 0) * 45, 0, 0.07, 'triangle', 0.1, 660 + (i || 0) * 45); },
      coin: function (big) { tone(988, 0, 0.07, 'square', 0.07); tone(1319, 0.07, big ? 0.5 : 0.22, 'square', 0.07); if (big) [1568, 1976, 2637].forEach(function (f, i) { tone(f, 0.18 + i * 0.09, 0.3, 'triangle', 0.08); }); },
      open: function (k) { (ARP[k] || ARP.n).forEach(function (f, i) { tone(f, i * 0.085, 0.24, k === 'n' ? 'triangle' : 'square', k === 'n' ? 0.1 : 0.065); }); if (k === 's' || k === 'g' || k === 'sr') noise(0, 0.25, 0.05); }
    };
  })();

  /* ------------------------------------------------------------------
     머신 안에서 굴러다니는 캡슐 (캔버스)
     ------------------------------------------------------------------ */
  function Dome(cv) {
    var ctx = cv.getContext('2d'), W = 0, H = 0, balls = [], raf = 0, calm = 0, woke = 0, dpr = Math.min(2, window.devicePixelRatio || 1);
    var COL = { n: ['#fff', '#F2242B'], r: ['#fff', '#063BCC'], sr: ['#fff', '#FFD51C'], s: ['#FFD51C', '#111'], p: ['#fff', '#E8E5E1'], g: ['#FFE066', '#E9A800'] };
    function size() { var r = cv.getBoundingClientRect(); W = r.width || 300; H = r.height || 240; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    function step() {
      var e = 0, i, j, b;
      for (i = 0; i < balls.length; i++) {
        b = balls[i]; b.vy += 0.5; b.x += b.vx; b.y += b.vy; b.a += b.va; b.vx *= 0.99; b.va *= 0.96;
        if (b.x < b.r) { b.x = b.r; b.vx = -b.vx * 0.55; } else if (b.x > W - b.r) { b.x = W - b.r; b.vx = -b.vx * 0.55; }
        if (b.y > H - b.r) { b.y = H - b.r; b.vy = -b.vy * 0.4; b.vx *= 0.9; if (Math.abs(b.vy) < 1) b.vy = 0; } else if (b.y < b.r) { b.y = b.r; b.vy = -b.vy * 0.4; }
      }
      for (var k = 0; k < 2; k++) for (i = 0; i < balls.length; i++) for (j = i + 1; j < balls.length; j++) {
        var p = balls[i], q = balls[j], dx = q.x - p.x, dy = q.y - p.y, d = Math.sqrt(dx * dx + dy * dy) || 0.01, min = p.r + q.r;
        if (d >= min) continue;
        var nx = dx / d, ny = dy / d, o = (min - d) / 2; p.x -= nx * o; p.y -= ny * o; q.x += nx * o; q.y += ny * o;
        var rv = (q.vx - p.vx) * nx + (q.vy - p.vy) * ny;
        if (rv < 0) { var imp = -rv * 0.72; p.vx -= nx * imp; p.vy -= ny * imp; q.vx += nx * imp; q.vy += ny * imp; p.va += ny * imp * 0.02; q.va -= ny * imp * 0.02; }
      }
      for (i = 0; i < balls.length; i++) { b = balls[i]; if (b.x < b.r) b.x = b.r; if (b.x > W - b.r) b.x = W - b.r; if (b.y > H - b.r) b.y = H - b.r; e += Math.abs(b.vx) + Math.abs(b.vy); }
      return e / (balls.length || 1);
    }
    function draw() {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
      balls.forEach(function (b) {
        var c = COL[b.k] || COL.n, r = b.r - 1.5;
        ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.a);
        ctx.beginPath(); ctx.arc(0, 0, r, Math.PI, 0); ctx.closePath(); ctx.fillStyle = c[0]; ctx.fill();
        ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI); ctx.closePath(); ctx.fillStyle = c[1]; ctx.fill();
        ctx.lineWidth = 2.5; ctx.strokeStyle = '#111'; ctx.beginPath(); ctx.arc(0, 0, r, 0, 6.2832); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(-r, 0); ctx.lineTo(r, 0); ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,.92)'; ctx.beginPath(); ctx.ellipse(-r * 0.4, -r * 0.48, r * 0.2, r * 0.11, -0.5, 0, 6.2832); ctx.fill();
        ctx.restore();
      });
    }
    function loop() {
      var e = step(); draw(); calm = e < 0.5 ? calm + 1 : 0;
      raf = (calm > 30 || Date.now() - woke > 4500) ? 0 : requestAnimationFrame(loop);
    }
    function wake() { calm = 0; woke = Date.now(); if (!raf) raf = requestAnimationFrame(loop); }
    return {
      fill: function (kinds) {
        size(); var R = Math.max(14, W * 0.1);
        balls = kinds.map(function (k) { return { k: k, r: R, x: R + Math.random() * (W - 2 * R), y: H - R - Math.random() * H * 0.55, vx: (Math.random() - 0.5) * 3, vy: 0, a: Math.random() * 6.28, va: (Math.random() - 0.5) * 0.2 }; });
        if (reduce) { for (var i = 0; i < 240; i++) step(); draw(); } else wake();
      },
      shake: function (p) { if (reduce) return; balls.forEach(function (b) { b.vx += (Math.random() - 0.5) * p * 2.2; b.vy -= Math.random() * p * 1.5; b.va += (Math.random() - 0.5) * 0.6; }); wake(); },
      resize: function () { size(); if (reduce) draw(); else wake(); }
    };
  }
  var BALLS = {
    play: ['n', 'n', 'n', 'n', 'n', 'n', 'r', 'r', 'r', 'sr', 's', 'p', 'p', 'g'],
    daily: ['n', 'n', 'n', 'n', 'n', 'n', 'n', 'r', 'r', 'sr', 'p', 'p', 'p'],
    visit: ['n', 'n', 'n', 'r', 'r', 'r', 'r', 'sr', 'sr', 's', 'g', 'g', 'p', 'p']
  };

  /* ------------------------------------------------------------------
     종이 꽃가루
     ------------------------------------------------------------------ */
  function Fx(cv) {
    var ctx = cv.getContext('2d'), parts = [], raf = 0, dpr = Math.min(2, window.devicePixelRatio || 1), W = 0, H = 0;
    var COLORS = ['#F2242B', '#063BCC', '#FFD51C', '#111111', '#FFFFFF'];
    function size() { var r = cv.getBoundingClientRect(); W = r.width; H = r.height; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    function loop() {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
      parts = parts.filter(function (p) { return p.life > 0 && p.y < H + 30; });
      parts.forEach(function (p) {
        p.vy += 0.22; p.vx *= 0.985; p.x += p.vx; p.y += p.vy; p.rot += p.vr; p.life--;
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.globalAlpha = Math.min(1, p.life / 20);
        ctx.fillStyle = p.c; ctx.fillRect(-p.s / 2, -p.s / 3, p.s, p.s * 0.66); ctx.lineWidth = 1.2; ctx.strokeStyle = '#111'; ctx.strokeRect(-p.s / 2, -p.s / 3, p.s, p.s * 0.66);
        ctx.restore();
      });
      raf = parts.length ? requestAnimationFrame(loop) : 0;
    }
    size();
    return {
      burst: function (x, y, n, pow) {
        if (reduce) return; if (!W) size();
        for (var i = 0; i < n; i++) { var a = Math.random() * 6.2832, v = (0.35 + Math.random()) * pow; parts.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - pow * 0.6, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.5, s: 7 + Math.random() * 7, c: COLORS[i % COLORS.length], life: 70 + Math.random() * 60 }); }
        if (!raf) raf = requestAnimationFrame(loop);
      },
      rain: function (n) { if (reduce) return; if (!W) size(); for (var i = 0; i < n; i++) parts.push({ x: Math.random() * W, y: -20 - Math.random() * H * 0.5, vx: (Math.random() - 0.5) * 2, vy: 1 + Math.random() * 3, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.4, s: 7 + Math.random() * 8, c: COLORS[i % COLORS.length], life: 200 }); if (!raf) raf = requestAnimationFrame(loop); }
    };
  }

  /* ------------------------------------------------------------------
     그리기 — 안내·지갑·머신
     ------------------------------------------------------------------ */
  function machine() { return CF.machine(cur) || C.machines[0]; }
  function ownedCount() { return (C.figures || []).filter(function (f) { return S.owned[f.id] > 0; }).length; }
  function freeOf(m) { return m.unlock === 'checkin' ? !!S.free.visit : (m.free ? !!S.free.daily : false); }
  function virtual() { return S.backend === 'taste' || S.backend === 'preview'; }

  function notice() {
    var h = $('#pgNotice'), t = '';
    if (S.backend === 'taste' && S.soft) t = '<span><b>정식 오픈을 준비하고 있어요.</b> 지금은 맛보기로 돌려 볼 수 있어요. 포인트는 빠지지 않고 결과는 저장되지 않아요.</span>';
    else if (S.backend === 'taste') t = '<span><b>맛보기 중이에요.</b> 가입하면 받는 500P만큼 미리 돌려 볼 수 있어요. 결과는 저장되지 않아요.</span><a class="btn btn--ink btn--s" href="' + esc(PLT.loginLink()) + '">가입하고 진짜로 돌리기</a>';
    else if (S.backend === 'preview') t = '<span><b>미리 보기 모드예요.</b> 서버 추첨을 아직 연결하지 않아서 가상 포인트로 화면만 확인해요. 실제 포인트는 빠지지 않고 경품도 나가지 않아요.</span><button type="button" class="btn btn--ink btn--s" id="pgRefill">포인트 다시 채우기</button>';
    h.innerHTML = t ? '<div class="pg-notice">' + t + '</div>' : '';
    var rf = $('#pgRefill'); if (rf) rf.addEventListener('click', function () { PG.refill().then(function (s) { if (s) { S = s; wallet(); PLT.toast('가상 포인트를 다시 채웠어요.', 'ok'); } }); });
  }
  function wallet(bump) {
    var h = $('#pgWallet'), total = (C.figures || []).length;
    h.innerHTML = '<div><span>' + (virtual() ? '맛보기 포인트' : '내 플레이 포인트') + '</span><b id="pgPts"' + (bump ? ' class="is-bump"' : '') + '>' + PLT.num(S.points) + '<small>P</small></b></div>' +
      '<div><span>' + esc((C.shards || {}).name || '캡슐 조각') + '</span><b>' + PLT.num(S.shards) + '<small>개</small></b></div>' +
      '<div><span>컬렉션</span><b>' + ownedCount() + '<small> / ' + total + '</small></b></div>';
  }
  function tabs() {
    var order = ['daily', 'play', 'visit'].map(CF.machine).filter(Boolean);
    $('#pgTabs').innerHTML = order.map(function (m) {
      var sub = m.paid ? '1회 ' + PLT.pt(C.cost.one) : m.unlock === 'checkin' ? (S.visitUnlocked ? (S.free.visit ? '오늘 무료 1회' : '오늘은 돌렸어요') : '체크인하면 열려요') : (S.free.daily ? '오늘 무료 1회' : '내일 다시 열려요');
      var t = m.id === 'daily' ? ['#FFD51C', '#111'] : m.id === 'visit' ? ['#063BCC', '#fff'] : ['#F2242B', '#fff'];
      return '<button type="button" class="pg-tab" role="tab" data-m="' + m.id + '" aria-selected="' + (m.id === cur) + '" style="--tc:' + t[0] + ';--tk:' + t[1] + '"><b>' + esc(m.name) + (freeOf(m) ? '<span class="pg-dot" aria-label="무료 뽑기 가능"></span>' : '') + '</b><span>' + esc(sub) + '</span></button>';
    }).join('');
    $$('#pgTabs .pg-tab').forEach(function (b) { b.addEventListener('click', function () { if (busy || b.getAttribute('data-m') === cur) return; cur = b.getAttribute('data-m'); snd.pop(2); tabs(); stage(true); }); });
  }
  function stage(refill) {
    var m = machine(), locked = m.unlock === 'checkin' && !S.visitUnlocked, el = $('#pgMachine');
    el.className = 'pgm' + (locked ? ' is-locked' : ''); el.style.setProperty('--mc', m.color || '#F2242B');
    $('#pgSign').innerHTML = esc(m.name) + '<small>' + esc(m.badge || '') + '</small>';
    $('#pgPrice').innerHTML = m.paid ? '1회 ' + PLT.pt(C.cost.one) + '<small>10연 ' + PLT.pt(C.cost.ten) + '</small>' : (m.unlock === 'checkin' ? '무료<small>체크인한 날 1번</small>' : '무료<small>하루 1번</small>');
    var lock = $('#pgLock'); lock.hidden = !locked;
    if (refill || !dome) { dome = dome || Dome($('#pgCanvas')); dome.fill(BALLS[m.id] || BALLS.play); }
    $('#pgOut').innerHTML = ''; $('#pgOut').className = 'pgm__out';
    controls();
  }
  function controls() {
    var m = machine(), h = $('#pgCtl'), P = C.pity || {}, g = '', b = '';
    if (m.paid) {
      var left = Math.max(1, (P.rare || 10) - S.pity.r), n = P.rare || 10, pips = '';
      for (var i = 1; i <= n; i++) pips += '<i class="' + (i <= S.pity.r ? 'on' : i === n ? 'last' : '') + '"></i>';
      g += '<div class="pg-g"><div class="pg-g__top"><span>레어 이상 확정까지</span><em>' + (left <= 1 ? '다음 캡슐이 레어 이상!' : left + '번') + '</em></div><div class="pg-pips" style="--n:' + n + '">' + pips + '</div></div>';
      if (P.secret) g += '<div class="pg-g"><div class="pg-g__top"><span>시크릿 확정까지</span><em>' + Math.max(1, P.secret - S.pity.s) + '번</em></div><div class="pg-bar"><i style="width:' + Math.min(100, S.pity.s / P.secret * 100) + '%"></i></div></div>';
      b = '<div class="pg-btns"><button type="button" class="pg-btn" data-draw="1"><b>1회 돌리기</b><span>' + PLT.pt(C.cost.one) + '</span></button>' +
        '<button type="button" class="pg-btn pg-btn--ten" data-draw="10"><b>10연 돌리기</b><span>' + PLT.pt(C.cost.ten) + ' · 레어 이상 1개 확정</span></button></div>';
    } else if (m.unlock === 'checkin') {
      g += '<div class="pg-g"><div class="pg-g__top"><span>오늘 건대 가챠샵 체크인</span><em>' + (S.visitUnlocked ? '완료' : '아직') + '</em></div><p class="t-micro" style="margin-top:6px">입구 화면의 QR을 찍으면 그날 하루 동안 열려요. 체크인 포인트 ' + PLT.pt(PLT.pass.earn('checkin')) + '도 함께 쌓여요.</p></div>';
      b = S.visitUnlocked
        ? '<div class="pg-btns pg-btns--one"><button type="button" class="pg-btn pg-btn--visit" data-draw="1"' + (S.free.visit ? '' : ' disabled') + '><b>' + (S.free.visit ? '건대 머신 돌리기' : '오늘은 돌렸어요') + '</b><span>' + (S.free.visit ? '무료 · 오늘 1번' : '다음 방문 때 다시 열려요') + '</span></button></div>'
        : '<div class="pg-btns pg-btns--one"><a class="pg-btn pg-btn--visit" href="' + esc(PLT.url('gacha/visit')) + '"><b>가챠샵 가는 길</b><span>체크인하면 바로 열려요</span></a></div>';
    } else {
      var ev = (C.streak || {}).every || 7, done = S.streakToday ? ((S.streak - 1) % ev) + 1 : (S.streak % ev), day = '';
      for (var d = 1; d <= ev; d++) day += '<i class="' + (d <= done ? 'on' : d === ev ? 'last' : '') + '">' + (d === ev ? '★' : d) + '</i>';
      var msg = S.streakToday ? (done === ev ? '오늘 보너스를 받았어요' : ev - done + '일 더 오면 레어 이상') : (done + 1 === ev ? '오늘 돌리면 레어 이상!' : (ev - done - 1) + '일 더 오면 레어 이상');
      g += '<div class="pg-g"><div class="pg-g__top"><span>연속 ' + (S.streak || 0) + '일째</span><em>' + msg + '</em></div><div class="pg-pips pg-pips--day" style="--n:' + ev + '">' + day + '</div></div>';
      b = '<div class="pg-btns pg-btns--one"><button type="button" class="pg-btn pg-btn--free" data-draw="1"' + (S.free.daily ? '' : ' disabled') + '><b>' + (S.free.daily ? '오늘의 무료 뽑기' : '오늘은 돌렸어요') + '</b><span>' + (S.free.daily ? '하루 한 번 · 0P' : '밤 12시에 다시 열려요') + '</span></button></div>';
    }
    h.innerHTML = '<p class="pg-ctl__desc">' + esc(m.desc || '') + '</p><div class="pg-gauges">' + g + '</div>' + b +
      '<div class="pg-links"><button type="button" id="pgOddsBtn">확률 보기</button><span class="sep">|</span><button type="button" id="pgMute">' + (snd.off ? '소리 켜기' : '소리 끄기') + '</button><span class="sep">|</span><button type="button" id="pgFast">' + (fast ? '빠르게 열기 끄기' : '빠르게 열기') + '</button>' +
      (m.paid ? '<span class="sep">|</span><span class="t-micro">오늘 ' + S.paidLeft + '번 더 돌릴 수 있어요</span>' : '') + '</div>';
    $$('[data-draw]', h).forEach(function (x) { x.addEventListener('click', function () { spin(+x.getAttribute('data-draw')); }); });
    $('#pgOddsBtn').addEventListener('click', function () { PLT.modal({ title: m.name + ' 확률', wide: true, body: '<div class="pg-ot" style="' + otStyle(m) + '">' + oddsTable(m) + '</div>' }); });
    $('#pgMute').addEventListener('click', function () { snd.toggle(); controls(); });
    $('#pgFast').addEventListener('click', function () { fast = !fast; PLT.ls.set('pg-fast', fast); controls(); PLT.toast(fast ? '캡슐을 누르지 않아도 바로 열려요.' : '캡슐을 눌러서 열어요.', 'ok'); });
    var knob = $('#pgKnob'), can = m.paid ? true : freeOf(m);
    knob.disabled = !can || busy; knob.classList.toggle('is-ready', can && !busy);
  }

  /* ------------------------------------------------------------------
     돌리기
     ------------------------------------------------------------------ */
  var knobDeg = 0;
  function spin(count, turned) {
    if (busy || !S) return;
    var m = machine();
    if (m.paid && S.points < (count === 10 ? C.cost.ten : C.cost.one) && (S.soft || S.backend === 'preview')) {
      PG.refill().then(function (st) { if (st) { S = st; wallet(true); PLT.toast('맛보기 포인트를 다시 채웠어요. 한 번 더 눌러 주세요.', 'ok'); } });
      return;
    }
    if (m.paid && S.points < (count === 10 ? C.cost.ten : C.cost.one)) {
      PLT.modal({ title: '포인트가 모자라요', body: '<p class="t-body">' + (S.backend === 'taste' ? '맛보기 포인트를 다 썼어요. 가입하면 ' + PLT.pt(PLT.pass.earn('welcome')) + '를 받고, 뽑은 피규어가 내 컬렉션에 담겨요.' : '출석 체크는 하루 ' + PLT.pt(PLT.pass.earn('attend')) + ', 건대 가챠샵 체크인은 하루 ' + PLT.pt(PLT.pass.earn('checkin')) + '예요. 데일리 머신은 매일 한 번 무료로 돌릴 수 있어요.') + '</p>',
        actions: [{ label: '닫기', kind: 'btn--ghost' }, S.backend === 'taste' ? { label: '가입하러 가기', kind: 'btn--pass', onClick: function () { location.href = PLT.loginLink(); } } : { label: '포인트 모으는 법', kind: 'btn--pass', onClick: function () { location.href = PLT.url('pass/'); } }] });
      return;
    }
    busy = true; controls();
    var el = $('#pgMachine'), knob = $('#pgKnob i');
    el.classList.add('is-turning');
    if (turned) { knob.style.transform = 'rotate(' + knobDeg + 'deg)'; if (dome) dome.shake(9); }
    else {
      knobDeg += 360; knob.style.transform = 'rotate(' + knobDeg + 'deg)';
      [0, 260, 520, 780].forEach(function (t, i) { setTimeout(function () { snd.tick(i); buzz(12); if (dome) dome.shake(5 + i); }, reduce ? 0 : t); });
    }
    var req = PG.draw(m.id, count);
    Promise.all([req, sleep(reduce ? 100 : turned ? 380 : 980)]).then(function (a) {
      var r = a[0]; S = r.state; el.classList.remove('is-turning');
      if (PLT.track) PLT.track('play_gacha_draw', { machine: m.id, count: r.results.length, backend: S.backend });
      var first = r.results[0], show = r.results.length > 1 ? 'n' : look(first).start;
      var out = $('#pgOut'); out.innerHTML = cap(show); out.className = 'pgm__out is-drop'; snd.drop(); buzz(25);
      return sleep(reduce ? 150 : 720).then(function () { return r.results.length > 1 ? revealTen(r.results, m) : revealOne(first, m, show); });
    }).then(function (again) {
      busy = false; renderAll(true);
      if (again) setTimeout(function () { spin(again); }, 60);
    }, function (e) {
      el.classList.remove('is-turning'); busy = false;
      PLT.toast(e && e.user ? e.message : '돌리지 못했어요. 잠시 뒤에 다시 시도해 주세요.', 'err'); if (!(e && e.user)) console.error(e);
      PG.state().then(function (s) { S = s; renderAll(); }, function () { controls(); });
    });
  }
  /* 캡슐이 처음 어떤 색으로 보일지 — 좋은 캡슐은 가끔 평범한 색으로 나왔다가 흔들 때 색이 바뀌어요 (결과는 그대로예요) */
  function look(r) {
    var real = skin(r), start = real;
    if (!reduce && (real === 'r' || real === 'sr' || real === 's') && Math.random() < 0.4) start = real === 'r' ? 'n' : 'r';
    else if (!reduce && real === 'g' && Math.random() < 0.5) start = 'sr';
    return { real: real, start: start };
  }

  /* ---------- 열기 화면 공통 ---------- */
  function overlay(m) {
    var o = document.createElement('div'); o.className = 'pgo'; o.setAttribute('role', 'dialog'); o.setAttribute('aria-modal', 'true'); o.setAttribute('aria-label', '캡슐 열기');
    o.innerHTML = '<div class="pgo__rays"></div><canvas class="pgo__fx"></canvas><div class="pgo__flash"></div><div class="pgo__in"><div class="pgo__top"><span>' + esc(m.name) + '</span><button type="button" class="pgo__x">닫기</button></div>' +
      '<div class="pgo__stage"></div><div class="pgo__foot"><div class="pgo__sum" aria-live="polite"></div><div class="pgo__extra"></div><div class="pgo__btns"></div></div></div>';
    document.body.appendChild(o); document.documentElement.style.overflow = 'hidden';
    var fx = Fx($('.pgo__fx', o)), closed = false, resolve, api;
    var onKey = function (e) { if (e.key === 'Escape') api.close(0); };
    document.addEventListener('keydown', onKey);
    api = {
      el: o, fx: fx, stage: $('.pgo__stage', o), sum: $('.pgo__sum', o), extra: $('.pgo__extra', o), btns: $('.pgo__btns', o),
      done: new Promise(function (r) { resolve = r; }),
      close: function (v) { if (closed) return; closed = true; document.removeEventListener('keydown', onKey); o.remove(); if (!(PLT._modals || []).length) document.documentElement.style.overflow = ''; resolve(v || 0); },
      flash: function () { var f = $('.pgo__flash', o); f.classList.remove('go'); void f.offsetWidth; f.classList.add('go'); },
      quake: function () { o.classList.remove('is-quake'); void o.offsetWidth; o.classList.add('is-quake'); },
      rays: function (k, strong) { o.style.setProperty('--ray', (TK[k] || TK.n)[0] === '#111' ? '#FFD51C' : (TK[k] || TK.n)[0]); o.style.setProperty('--rayo', strong ? '.5' : '.24'); o.classList.add('is-open'); }
    };
    $('.pgo__x', o).addEventListener('click', function () { api.close(0); });
    return api;
  }
  function celebrate(ov, r, x, y) {
    var k = skin(r), big = r.kind === 'prize' || (r.kind === 'figure' && r.tier === 's') || (r.kind === 'points' && r.points >= 500), mid = (r.kind === 'figure' && r.tier === 'sr') || (r.kind === 'points' && r.points >= 150);
    if (big) { ov.flash(); ov.quake(); ov.fx.burst(x, y, 90, 13); setTimeout(function () { ov.fx.rain(70); }, 250); buzz([60, 40, 60, 40, 160]); }
    else if (mid) { ov.flash(); ov.fx.burst(x, y, 50, 10); buzz([40, 30, 80]); }
    else if (r.kind === 'figure' && r.tier === 'r') { ov.fx.burst(x, y, 22, 7); buzz(40); }
    else buzz(20);
    if (r.kind === 'points') snd.coin(r.points >= 500); else snd.open(k);
  }
  function countUp(el, to, ms) {
    if (reduce) { el.textContent = '+' + PLT.num(to) + 'P'; return; }
    var t0 = Date.now(); (function f() { var p = Math.min(1, (Date.now() - t0) / ms), v = Math.round(to * (1 - Math.pow(1 - p, 3))); el.textContent = '+' + PLT.num(v) + 'P'; if (p < 1) requestAnimationFrame(f); })();
  }
  function figTag(r) {
    var t = '';
    if (r.forced === 'secret' || r.forced === 'rare') t += '<div class="pgo__tag pgo__tag--soft">천장 보너스로 나왔어요</div> ';
    if (r.forced === 'streak') t += '<div class="pgo__tag pgo__tag--soft">' + ((C.streak || {}).every || 7) + '일 연속 보너스!</div> ';
    if (r.forced === 'mile') t += '<div class="pgo__tag pgo__tag--soft">마일리지 확정 캡슐</div> ';
    if (r.pick) t += '<div class="pgo__tag pgo__tag--pick">이번 주 픽업!</div> ';
    if (!r.isNew && r.qty && CF.star(r.qty) > CF.star(r.qty - 1)) t += '<div class="pgo__tag pgo__tag--star">' + stars(CF.star(r.qty)) + ' 별이 올랐어요</div> ';
    t += r.isNew ? '<div class="pgo__tag pgo__tag--new">NEW! 컬렉션에 담았어요</div>' : '<div class="pgo__tag">이미 있어요 → ' + esc((C.shards || {}).name || '캡슐 조각') + ' +' + r.shards + '</div>';
    return t;
  }
  function itemHtml(r) {
    if (r.kind === 'figure') {
      var f = CF.figure(r.id) || { name: r.id, img: r.id, line: '' }, t = CF.tier(r.tier);
      return '<div class="pgo__item"><img class="pgo__fig" src="' + esc(CF.img(f)) + '" alt="' + esc(f.name) + '"><span class="pgo__tier" style="' + tstyle(r.tier) + '">' + esc(t.en || '') + ' · ' + esc(t.name) + '</span>' +
        '<div class="pgo__name">' + esc(f.name) + '</div><p class="pgo__line">“' + esc(f.line || '') + '”</p><div>' + figTag(r) + '</div>' +
        '<button type="button" class="pgo__share" data-share="' + esc(f.id) + '">이미지로 자랑하기</button></div>';
    }
    if (r.kind === 'points') {
      return '<div class="pgo__item"><div class="pgo__coin">P</div><div class="pgo__pts" data-pts="' + r.points + '">+0P</div>' +
        (r.points >= 500 ? '<div class="pgo__tag pgo__tag--new">잭팟!</div>' : '') +
        (r.fallback ? '<div class="pgo__tag pgo__tag--soft">골든 캡슐 자리 · 지금은 포인트로 드려요</div>' : '<p class="pgo__line">포인트 캡슐이에요. 바로 지갑에 넣었어요.</p>') + '</div>';
    }
    var keep = (C.prizeRules || {}).keepDays || 30;
    return '<div class="pgo__item"><div class="pgo__ticket"><small>GOLDEN CAPSULE' + (r.sample ? ' · 예시' : '') + '</small><b>' + esc(r.title) + '</b>' + (r.code ? '<span class="pgo__code">' + esc(r.code) + '</span>' : '') +
      '<p>' + (r.sample ? '체험용 예시 경품이라 실제로 드리지는 않아요.' : esc((C.prizeRules || {}).pickup || '건대 가챠샵') + '에서 수령 코드를 보여 주세요. ' + keep + '일 안에 받아 가면 돼요. 코드는 PASS → 포인트 쓰기에서 다시 볼 수 있어요.') + '</p></div></div>';
  }
  function nudge(ov) {
    if (S.backend === 'taste' && S.soft) ov.extra.innerHTML = '<div class="pgo__nudge">정식 오픈 전 맛보기라 저장되지 않았어요. 곧 진짜 포인트로 돌릴 수 있게 열려요.</div>';
    else if (S.backend === 'taste') ov.extra.innerHTML = '<div class="pgo__nudge">맛보기라 저장되지 않았어요. <a href="' + esc(PLT.loginLink()) + '">가입하면 ' + PLT.pt(PLT.pass.earn('welcome')) + '</a>를 받고 내 컬렉션에 담겨요.</div>';
  }
  function againBtns(ov, m, count) {
    var cost = count === 10 ? C.cost.ten : C.cost.one, can = m.paid && S.points >= cost && S.paidLeft >= count;
    ov.btns.innerHTML = (m.paid
      ? '<button type="button" class="pg-btn' + (count === 10 ? ' pg-btn--ten' : '') + '" data-again' + (can ? '' : ' disabled') + '><b>' + (count === 10 ? '10연 한 번 더' : '한 번 더') + '</b><span>' + (can ? PLT.pt(cost) + ' · 남은 ' + PLT.pt(S.points) : (S.paidLeft < count ? '오늘 횟수를 다 썼어요' : '포인트가 모자라요')) + '</span></button>'
      : '<button type="button" class="pg-btn" data-go-play><b>플레이 머신으로</b><span>1회 ' + PLT.pt(C.cost.one) + '</span></button>') +
      '<button type="button" class="pg-btn pg-btn--plain" data-close><b>닫기</b><span>컬렉션 ' + ownedCount() + ' / ' + (C.figures || []).length + '</span></button>';
    var a = $('[data-again]', ov.btns); if (a) a.addEventListener('click', function () { ov.close(count); });
    var g = $('[data-go-play]', ov.btns); if (g) g.addEventListener('click', function () { cur = 'play'; ov.close(0); });
    $('[data-close]', ov.btns).addEventListener('click', function () { ov.close(0); });
  }

  /* ---------- 한 개 열기 ---------- */
  function revealOne(r, m, startSkin) {
    var ov = overlay(m), lk = { real: skin(r), start: startSkin || skin(r) }, opened = false;
    ov.stage.innerHTML = '<div class="pgo__cap" role="button" tabindex="0" aria-label="캡슐 열기">' + cap(lk.start) + '</div><div class="pgo__hint">톡! 눌러서 열어요</div>';
    var c = $('.pgo__cap', ov.stage);
    function open() {
      if (opened) return; opened = true; $('.pgo__hint', ov.stage).remove();
      c.classList.add('is-shake');
      [0, 170, 340].forEach(function (t, i) { setTimeout(function () { snd.shake(i); buzz(18); }, reduce ? 0 : t); });
      if (lk.start !== lk.real) setTimeout(function () { c.innerHTML = cap(lk.real); ov.flash(); snd.up(); buzz([20, 20, 50]); }, reduce ? 0 : 300);
      sleep(reduce ? 50 : 580).then(function () {
        c.classList.remove('is-shake'); c.classList.add('is-pop');
        return sleep(reduce ? 0 : 240);
      }).then(function () {
        var big = hot(r); ov.rays(lk.real, big); ov.stage.innerHTML = itemHtml(r);
        var box = ov.stage.getBoundingClientRect(); celebrate(ov, r, box.width / 2, box.top + box.height * 0.42);
        var p = $('[data-pts]', ov.stage); if (p) countUp(p, r.points, r.points >= 500 ? 1300 : 650);
        var sh = $('[data-share]', ov.stage); if (sh) sh.addEventListener('click', function () { PLT.busy(sh, function () { return shareFigure(CF.figure(r.id)); }); });
        nudge(ov); againBtns(ov, m, 1);
      });
    }
    c.addEventListener('click', open); c.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
    setTimeout(function () { try { c.focus({ preventScroll: true }); } catch (e) { /* 초점을 못 줘도 괜찮아요 */ } }, 40);
    if (fast) setTimeout(open, 260);
    return ov.done;
  }

  /* ---------- 10개 열기 ---------- */
  function revealTen(list, m) {
    var ov = overlay(m), left = list.length, auto = false;
    ov.stage.innerHTML = '<div class="pgo__grid">' + list.map(function (r, i) { var k = skin(r); return '<button type="button" class="pgc' + (hot(r) || (r.kind === 'figure' && r.tier === 'r') ? ' is-hot' : '') + '" data-i="' + i + '" aria-label="' + (i + 1) + '번째 캡슐 열기" style="visibility:hidden">' + cap(k) + '</button>'; }).join('') + '</div>';
    ov.sum.innerHTML = '캡슐을 눌러서 하나씩 열어요';
    ov.btns.innerHTML = '<button type="button" class="pg-btn pg-btn--ten" data-all><b>모두 열기</b><span>한꺼번에 확인</span></button><button type="button" class="pg-btn pg-btn--plain" data-close><b>닫기</b><span>결과는 이미 담겼어요</span></button>';
    var cells = $$('.pgc', ov.stage);
    cells.forEach(function (c, i) { setTimeout(function () { c.style.visibility = ''; snd.pop(i); buzz(8); }, reduce ? 0 : 90 * i); });
    function openCell(c) {
      if (c.disabled) return; c.disabled = true; c.classList.remove('is-hot');
      var r = list[+c.getAttribute('data-i')], k = skin(r), inner;
      if (r.kind === 'figure') { var f = CF.figure(r.id) || { name: r.id, img: r.id }; inner = '<img src="' + esc(CF.img(f, true)) + '" alt="' + esc(f.name) + '"><b>' + esc(f.name) + '</b>'; }
      else if (r.kind === 'points') inner = '<span class="pgc__p' + (r.points >= 1000 ? ' is-long' : '') + '">+' + PLT.num(r.points) + '<small>POINT</small></span><b>포인트</b>';
      else inner = '<span class="pgc__p">★<small>GOLDEN</small></span><b>' + esc(r.title) + '</b>';
      c.classList.add('tier-' + k);
      c.innerHTML = (r.kind === 'figure' && r.isNew ? '<span class="pgc__new">NEW</span>' : '') + '<span class="pgc__card" style="' + tstyle(k) + '">' + inner + '</span>';
      var b = c.getBoundingClientRect(); celebrate(ov, r, b.left + b.width / 2, b.top + b.height / 2);
      if (hot(r)) ov.rays(k, true);
      if (--left === 0) finish();
    }
    function finish() {
      var nw = list.filter(function (r) { return r.kind === 'figure' && r.isNew; }).length, sh = list.reduce(function (a, r) { return a + (r.shards || 0); }, 0), pt = list.reduce(function (a, r) { return a + (r.kind === 'points' ? r.points : 0); }, 0), pz = list.filter(function (r) { return r.kind === 'prize'; });
      var parts = []; if (nw) parts.push('새 피규어 <b>' + nw + '</b>'); if (sh) parts.push('조각 <b>+' + sh + '</b>'); if (pt) parts.push('포인트 <b>+' + PLT.num(pt) + 'P</b>'); if (pz.length) parts.push('골든 캡슐 <b>' + pz.length + '</b>');
      ov.sum.innerHTML = parts.join(' · ') || '다 열었어요';
      if (pz.length) ov.extra.innerHTML = '<div class="pgo__nudge">' + pz.map(function (p) { return '<b>' + esc(p.title) + '</b>' + (p.code ? ' · 수령 코드 <b>' + esc(p.code) + '</b>' : '') + (p.sample ? ' (예시)' : ''); }).join('<br>') + '</div>';
      else nudge(ov);
      againBtns(ov, m, 10);
    }
    cells.forEach(function (c) { c.addEventListener('click', function () { if (!auto) openCell(c); }); });
    function openAll() {
      if (auto) return; auto = true; var all = $('[data-all]', ov.btns); if (all) all.disabled = true;
      var rest = cells.filter(function (c) { return !c.disabled; }), t = 0;
      rest.forEach(function (c) { var r = list[+c.getAttribute('data-i')]; setTimeout(function () { openCell(c); }, reduce ? 0 : t); t += hot(r) ? (fast ? 380 : 620) : (fast ? 90 : 170); });
    }
    $('[data-all]', ov.btns).addEventListener('click', openAll);
    if (fast) setTimeout(openAll, reduce ? 0 : 1050);
    $('[data-close]', ov.btns).addEventListener('click', function () { ov.close(0); });
    return ov.done;
  }

  /* ------------------------------------------------------------------
     컬렉션 · 모으기 보상
     ------------------------------------------------------------------ */
  function dex() {
    var figs = C.figures || [], own = ownedCount(), craft = (C.shards || {}).craft || {};
    $('#pgDexProg').innerHTML = '<span>' + own + ' / ' + figs.length + '</span><span class="pg-bar"><i style="width:' + (figs.length ? own / figs.length * 100 : 0) + '%"></i></span>';
    $('#pgDex').innerHTML = figs.map(function (f) {
      var n = S.owned[f.id] || 0, can = !n && craft[f.tier] && S.shards >= craft[f.tier];
      return '<button type="button" class="pg-fig' + (n ? '' : ' is-none') + (f.tier === 's' ? ' is-secret' : '') + '" data-fig="' + esc(f.id) + '" style="' + tstyle(f.tier) + '">' +
        (CF.star(n) > 1 ? '<span class="pg-fig__n" title="' + n + '번 나왔어요">★' + CF.star(n) + '</span>' : '') + (can ? '<span class="pg-fig__can">조각 교환</span>' : (S.pickup || {})[f.tier] === f.id ? '<span class="pg-fig__pick">PICK</span>' : '') +
        '<img src="' + esc(CF.img(f, true)) + '" alt="" loading="lazy" width="160" height="160"><b>' + (n || f.tier !== 's' ? esc(f.name) : '???') + '</b></button>';
    }).join('');
    $$('#pgDex .pg-fig').forEach(function (b) { b.addEventListener('click', function () { figModal(CF.figure(b.getAttribute('data-fig'))); }); });
    $('#pgSets').innerHTML = (C.sets || []).map(function (s) {
      var list = CF.figuresOf(s.tier), have = list.filter(function (f) { return S.owned[f.id] > 0; }).length, done = have === list.length, got = S.claims.indexOf(s.id) >= 0;
      return '<div class="pg-set' + (got ? ' is-done' : '') + '"><h3>' + esc(s.title) + '</h3><p>' + have + ' / ' + list.length + ' · 보상 <b>' + PLT.pt(s.points) + '</b>' + (s.badge ? ' + ‘' + esc(s.badge) + '’ 배지' : '') + '</p>' +
        '<div class="pg-bar"><i style="width:' + (list.length ? have / list.length * 100 : 0) + '%;background:var(--gacha)"></i></div>' +
        (got ? '<span class="lb lb--ok lb--s" style="justify-self:start">받았어요</span>' : '<button type="button" class="btn btn--s ' + (done ? 'btn--pass' : 'btn--ghost') + '" data-claim="' + esc(s.id) + '"' + (done ? '' : ' disabled') + '>' + (done ? '보상 받기' : '모으는 중') + '</button>') + '</div>';
    }).join('');
    $$('#pgSets [data-claim]').forEach(function (b) {
      b.addEventListener('click', function () {
        PLT.busy(b, function () { return PG.claim(b.getAttribute('data-claim')).then(function (r) { S = r.state; snd.coin(true); renderAll(true); PLT.toast('보상 ' + PLT.pt(r.points) + '를 받았어요.', 'ok'); }, function (e) { PLT.toast(e.message, 'err'); }); });
      });
    });
    var fm = S.fame || { count: 0, list: [] };
    $('#pgFame').innerHTML = '<div class="pg-fame__head"><b>명예의 전당</b><span>시즌 ' + ((C.season || {}).no || 1) + ' 컴플리트 ' + PLT.num(fm.count || 0) + '명</span></div>' +
      (fm.list && fm.list.length ? '<ol>' + fm.list.map(function (x, i) { return '<li><i>' + (i + 1) + '호</i><b>' + esc(x.nick) + '</b><time>' + esc(PLT.ago(x.at)) + '</time></li>'; }).join('') + '</ol>'
        : '<p>아직 아무도 ' + figs.length + '종을 다 모으지 못했어요. 컴플리트 1호에 이름을 올려 보세요.</p>');
  }
  function stars(n) { var max = (C.stars || [1]).length, t = ''; for (var i = 1; i <= max; i++) t += i <= n ? '★' : '☆'; return t; }

  /* ---------- 이번 주 픽업 · 뽑기 마일리지 ---------- */
  function pickup() {
    var h = $('#pgPickup'), pk = S.pickup || {}, list = ['s', 'sr', 'r', 'n'].map(function (t) { return CF.figure(pk[t]); }).filter(Boolean);
    h.hidden = !list.length; if (!list.length) return;
    var left = CF.pickupLeft();
    h.innerHTML = '<div class="pg-pick__head"><b>이번 주 픽업</b><span>같은 등급 안에서 ' + CF.weight() + '배 잘 나와요 · ' + (left <= 1 ? '오늘까지' : left + '일 남음') + '</span></div><div class="pg-pick__list">' +
      list.map(function (f) {
        var own = S.owned[f.id] > 0, hide = f.tier === 's' && !own;
        return '<button type="button" class="pg-pick__it' + (own ? ' is-own' : '') + (hide ? ' is-hide' : '') + '" data-fig="' + esc(f.id) + '" style="' + tstyle(f.tier) + '"><img src="' + esc(CF.img(f, true)) + '" alt="" width="160" height="160"><span><i>' + esc(CF.tier(f.tier).name) + '</i><b>' + (hide ? '???' : esc(f.name)) + '</b></span></button>';
      }).join('') + '</div>';
    $$('.pg-pick__it', h).forEach(function (b) { b.addEventListener('click', function () { figModal(CF.figure(b.getAttribute('data-fig'))); }); });
  }
  function miles() {
    var h = $('#pgMiles'), list = C.miles || [];
    h.hidden = !list.length; if (!list.length) return;
    var tot = S.total || 0, max = list[list.length - 1].at, next = list.filter(function (m) { return tot < m.at; })[0];
    h.innerHTML = '<div class="pg-g__top"><span>뽑기 마일리지 ' + PLT.num(tot) + '</span><em>' + (next ? '다음 보상까지 ' + (next.at - tot) + '번' : '모든 칸에 닿았어요') + '</em></div><div class="pg-bar"><i style="width:' + Math.min(100, tot / max * 100) + '%"></i></div><div class="pg-miles">' +
      list.map(function (m) {
        var got = S.claims.indexOf(m.id) >= 0, can = !got && tot >= m.at;
        var label = m.figure ? CF.tier(m.figure).name : m.points ? PLT.pt(m.points) : '조각 ' + m.shards;
        return '<button type="button" class="pg-mile' + (got ? ' is-got' : can ? ' is-can' : '') + '" data-mile="' + esc(m.id) + '"' + (can ? '' : ' disabled') + '>' + cap(m.figure || (m.points ? 'p' : 'n')) + '<b>' + m.at + '번</b><span>' + (got ? '받았어요' : can ? '받기' : label) + '</span></button>';
      }).join('') + '</div>';
    $$('.pg-mile', h).forEach(function (b) {
      b.addEventListener('click', function () {
        if (busy) return; busy = true;
        PG.claim(b.getAttribute('data-mile')).then(function (r) {
          S = r.state;
          if (r.results && r.results.length) return revealOne(r.results[0], { id: 'mile', name: '마일리지 보상' }, 'n');
          snd.coin(true); PLT.toast(r.points ? PLT.pt(r.points) + '를 받았어요.' : '캡슐 조각 ' + r.shards + '개를 받았어요.', 'ok');
        }).then(function () { busy = false; renderAll(true); }, function (e) { busy = false; PLT.toast(e && e.user ? e.message : '받지 못했어요. 잠시 뒤에 다시 시도해 주세요.', 'err'); renderAll(); });
      });
    });
  }

  /* ---------- 자랑하기 이미지 (1080×1350) ---------- */
  function loadImg(src) { return new Promise(function (res, rej) { var i = new Image(); i.onload = function () { res(i); }; i.onerror = rej; i.src = src; }); }
  function cardBase(color, ink, sub) {
    var W = 1080, H = 1350, cv = document.createElement('canvas'); cv.width = W; cv.height = H; var x = cv.getContext('2d');
    x.fillStyle = '#fff'; x.fillRect(0, 0, W, H);
    x.fillStyle = 'rgba(17,17,17,.06)'; for (var yy = 30; yy < H; yy += 60) for (var xx = 30; xx < W; xx += 60) { x.beginPath(); x.arc(xx, yy, 5, 0, 6.2832); x.fill(); }
    x.fillStyle = color; x.fillRect(40, 40, W - 80, 150); x.fillStyle = '#111'; x.fillRect(40, 190, W - 80, 10);
    x.lineWidth = 14; x.strokeStyle = '#111'; x.strokeRect(40, 40, W - 80, H - 80);
    x.textBaseline = 'middle'; x.fillStyle = ink; x.textAlign = 'left'; x.font = '400 66px "Black Han Sans", "Gothic A1", sans-serif'; x.fillText('PLAY GACHA', 84, 118);
    x.textAlign = 'right'; x.font = '800 36px "Gothic A1", sans-serif'; x.fillText(sub, W - 84, 118);
    x.fillStyle = '#111'; x.textAlign = 'center'; x.font = '800 38px "Gothic A1", sans-serif'; x.fillText('플레이션 플레이 가챠 · playtion.kr/gacha/play', W / 2, 1262);
    return { cv: cv, x: x, W: W, H: H };
  }
  function deliver(cv, text) {
    return new Promise(function (res) { cv.toBlob(res, 'image/png'); }).then(function (blob) {
      if (!blob) throw new Error('no image');
      var file = null; try { file = new File([blob], 'playtion-play-gacha.png', { type: 'image/png' }); } catch (e) { file = null; }
      if (file && navigator.canShare && navigator.canShare({ files: [file] })) return navigator.share({ files: [file], title: C.name, text: text }).catch(function () { /* 공유 창을 닫은 경우 */ });
      var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'playtion-play-gacha.png'; document.body.appendChild(a); a.click(); a.remove();
      PLT.toast('이미지를 저장했어요.', 'ok');
    }).catch(function (e) { console.warn(e); PLT.toast('이미지를 만들지 못했어요.', 'err'); });
  }
  function shareFigure(f) {
    if (!f) return Promise.resolve();
    var t = CF.tier(f.tier), k = TK[f.tier] || TK.n;
    return loadImg(CF.img(f)).then(function (img) {
      var c = cardBase(k[0], k[1], (t.en || '') + ' · ' + t.name), x = c.x, W = c.W;
      x.fillStyle = f.tier === 's' ? '#FFD51C' : '#FFF3B8'; x.beginPath(); x.arc(W / 2, 590, 340, 0, 6.2832); x.fill(); x.lineWidth = 10; x.strokeStyle = '#111'; x.stroke();
      x.drawImage(img, W / 2 - 310, 280, 620, 620);
      x.fillStyle = '#111'; x.textAlign = 'center'; x.font = '400 120px "Black Han Sans", "Gothic A1", sans-serif'; x.fillText(f.name, W / 2, 1040);
      x.fillStyle = '#444'; x.font = '700 38px "Gothic A1", sans-serif'; x.fillText('시즌 ' + ((C.season || {}).no || 1) + ' ' + ((C.season || {}).name || '') + ' · 컬렉션 ' + ownedCount() + ' / ' + (C.figures || []).length, W / 2, 1150);
      return deliver(c.cv, t.name + ' ‘' + f.name + '’ 뽑았어요! 플레이션 플레이 가챠');
    });
  }
  function shareDex() {
    var figs = C.figures || [];
    return Promise.all(figs.map(function (f) { return loadImg(CF.img(f, true)).catch(function () { return null; }); })).then(function (imgs) {
      var c = cardBase('#F2242B', '#fff', '시즌 ' + ((C.season || {}).no || 1) + ' 컬렉션'), x = c.x, W = c.W, cols = 4, cell = 196, gap = 18, x0 = (W - cols * cell - (cols - 1) * gap) / 2, y0 = 236;
      figs.forEach(function (f, i) {
        var cx = x0 + (i % cols) * (cell + gap), cy = y0 + Math.floor(i / cols) * (cell + gap), own = S.owned[f.id] > 0, k = TK[f.tier] || TK.n;
        x.fillStyle = '#fff'; x.fillRect(cx, cy, cell, cell); x.lineWidth = 7; x.strokeStyle = '#111'; x.strokeRect(cx, cy, cell, cell);
        x.fillStyle = own ? k[0] : '#E8E5E1'; x.fillRect(cx + 3.5, cy + cell - 26, cell - 7, 22.5);
        if (imgs[i] && own) x.drawImage(imgs[i], cx + 24, cy + 12, cell - 48, cell - 48);
        else if (imgs[i]) { var t = document.createElement('canvas'); t.width = t.height = 160; var tx = t.getContext('2d'); tx.drawImage(imgs[i], 0, 0, 160, 160); tx.globalCompositeOperation = 'source-in'; tx.fillStyle = '#DDD9D3'; tx.fillRect(0, 0, 160, 160); if (f.tier !== 's') x.drawImage(t, cx + 24, cy + 12, cell - 48, cell - 48); else { x.fillStyle = '#C9C4BD'; x.textAlign = 'center'; x.font = '400 110px "Black Han Sans", sans-serif'; x.fillText('?', cx + cell / 2, cy + cell / 2 - 8); } }
      });
      x.fillStyle = '#111'; x.textAlign = 'center'; x.font = '400 70px "Black Han Sans", "Gothic A1", sans-serif'; x.fillText((S.nick ? S.nick + '의 ' : '') + '컬렉션 ' + ownedCount() + ' / ' + figs.length, W / 2, 1160);
      return deliver(c.cv, '캡슐 타운 친구들 ' + ownedCount() + '/' + figs.length + ' 모았어요! 플레이션 플레이 가챠');
    });
  }
  function figModal(f) {
    if (!f) return;
    var n = S.owned[f.id] || 0, t = CF.tier(f.tier), need = ((C.shards || {}).craft || {})[f.tier] || 0, hide = !n && f.tier === 's';
    var m = PLT.modal({
      body: '<div class="pg-fd' + (n ? '' : ' is-none') + '"><img src="' + esc(CF.img(f)) + '" alt=""><span class="pgo__tier" style="' + tstyle(f.tier) + '">' + esc(t.en || '') + ' · ' + esc(t.name) + '</span>' +
        '<h2 class="pgo__name" style="font-size:32px">' + (hide ? '???' : esc(f.name)) + '</h2>' + (hide ? '' : '<p class="pgo__line">“' + esc(f.line || '') + '”</p>') +
        '<p class="t-small" style="margin-top:6px">' + (n ? stars(CF.star(n)) + ' · ' + n + '번 나왔어요' + (function () { var nx = (C.stars || []).filter(function (t) { return t > n; })[0]; return nx ? ' · 다음 별까지 ' + (nx - n) + '번' : ''; })() + ((S.pickup || {})[f.tier] === f.id ? ' · 이번 주 픽업' : '') : '아직 없어요 · 조각 ' + need + '개로 받을 수 있어요 (지금 ' + S.shards + '개)') + '</p></div>',
      actions: n ? [{ label: '닫기', kind: 'btn--ghost' }] : [{ label: '닫기', kind: 'btn--ghost' }, { label: S.shards >= need ? '조각 ' + need + '개로 받기' : '조각이 ' + (need - S.shards) + '개 모자라요', kind: 'btn--pass', keep: true, onClick: function (close) {
        if (S.shards < need) return false;
        var b = $('.modal__actions .btn--pass', m.el);
        PLT.busy(b, function () { return PG.craft(f.id).then(function (r) { S = r.state; close(); snd.open(f.tier); renderAll(); PLT.toast(f.name + '을(를) 컬렉션에 담았어요.', 'ok'); }, function (e) { PLT.toast(e.message, 'err'); }); });
        return false;
      } }]
    });
    if (!n && S.shards < need) { var b = $('.modal__actions .btn--pass', m.el); if (b) b.disabled = true; }
  }

  /* ------------------------------------------------------------------
     확률표 · 경품 · 기록
     ------------------------------------------------------------------ */
  function otStyle(m) { var t = m.id === 'daily' ? ['#FFD51C', '#111'] : m.id === 'visit' ? ['#063BCC', '#fff'] : ['#F2242B', '#fff']; return '--tc:' + t[0] + ';--tk:' + t[1]; }
  function oddsTable(m, fold) {
    var rows = CF.odds(m, S ? S.pickup : {}), P = C.pity || {}, sum = function (k) { return rows.filter(function (r) { return r.kind === k; }).reduce(function (a, r) { return a + r.pct; }, 0); }, h = '';
    var grp = function (name, k) { return sum(k) ? '<tr class="grp"><td>' + name + '</td><td>' + pct(sum(k)) + '</td></tr>' : ''; };
    h += grp('피규어', 'figure') + rows.filter(function (r) { return r.kind === 'figure'; }).map(function (r) { return '<tr><td><span class="pg-sw" style="--c:' + TK[r.tier][0] + '"></span>' + esc(r.label) + ' ' + r.count + '종<small>' + (r.pick ? '픽업 ' + (r.tier === 's' && !(S && S.owned[r.pick] > 0) ? '1종' : '‘' + esc((CF.figure(r.pick) || {}).name || '') + '’') + ' ' + pct(r.pickPct) + ' · 그 외 한 종류마다 ' + pct(r.each) : '한 종류마다 ' + pct(r.each)) + '</small></td><td>' + pct(r.pct) + '</td></tr>'; }).join('');
    h += grp('포인트 캡슐', 'points') + rows.filter(function (r) { return r.kind === 'points'; }).map(function (r) { return '<tr><td><span class="pg-sw" style="--c:#E8E5E1"></span>' + PLT.pt(r.points) + '</td><td>' + pct(r.pct) + '</td></tr>'; }).join('');
    h += grp('골든 캡슐 (경품)', 'prize') + rows.filter(function (r) { return r.kind === 'prize'; }).map(function (r) { return '<tr><td><span class="pg-sw" style="--c:#F5B800"></span>' + esc(r.label) + (r.sample ? ' <span class="lb lb--sample lb--s">예시</span>' : '') + '<small>' + (r.sample && PLT.mode === 'live' ? '준비 중 · 지금은 ' : '수량이 끝나면 ') + PLT.pt(r.fallback) + '로 나와요</small></td><td>' + pct(r.pct) + '</td></tr>'; }).join('');
    var notes = [];
    if (m.pity) { notes.push('레어 이상 피규어가 ' + (P.rare - 1) + '번 연속으로 안 나오면 ' + P.rare + '번째에는 레어 이상 피규어가 나와요.'); if (P.secret) notes.push('시크릿이 ' + (P.secret - 1) + '번 연속으로 안 나오면 ' + P.secret + '번째에는 시크릿이 나와요.'); notes.push('위 숫자는 캡슐 하나의 기본 확률이에요. 천장이 있어서 실제로는 레어 이상과 시크릿이 이보다 조금 더 자주 나와요.'); }
    if (m.id === 'daily') notes.push(((C.streak || {}).every || 7) + '일을 이어서 돌리면 ' + ((C.streak || {}).every || 7) + '일째에는 레어 이상 피규어가 나와요. 하루를 거르면 1일째로 돌아가요.');
    if (m.unlock === 'checkin') notes.push('건대 가챠샵에서 체크인한 날에만 한 번 돌릴 수 있어요.');
    notes.push(CF.weight() > 1 ? '이번 주 픽업 피규어는 같은 등급 안에서 ' + CF.weight() + '배 잘 나오고, 나머지는 서로 같은 확률이에요. 등급이 나올 확률은 픽업과 상관없이 그대로예요.' : '같은 등급 안에서는 모든 종류가 같은 확률이에요.');
    notes.push('이미 가진 피규어가 나오면 캡슐 조각으로 바뀌어요.');
    var head = '<div class="pg-ot__h"><span>' + esc(m.name) + '</span><small>' + (m.paid ? '1회 ' + PLT.pt(C.cost.one) : '무료') + '</small></div>';
    return (fold ? '<summary>' + head + '</summary>' : head) + '<table><tbody>' + h + '</tbody></table><ul>' + notes.map(function (n) { return '<li>' + esc(n) + '</li>'; }).join('') + '</ul>';
  }
  /* 넓은 화면에서는 세 머신을 모두 펼치고, 휴대폰에서는 플레이 머신만 펼쳐 둬요 */
  function odds() {
    var wide = !(window.matchMedia && window.matchMedia('(max-width: 980px)').matches);
    $('#pgOdds').innerHTML = ['play', 'daily', 'visit'].map(CF.machine).filter(Boolean).map(function (m) { return '<details class="pg-ot" style="' + otStyle(m) + '"' + (wide || m.id === 'play' ? ' open' : '') + '>' + oddsTable(m, true) + '</details>'; }).join('');
  }
  function prizes() {
    var live = PLT.mode === 'live', R = C.prizeRules || {};
    $('#pgPrizes').innerHTML = (C.prizes || []).map(function (p) {
      var leftN = S.stock[p.id] == null ? p.weekly : S.stock[p.id];
      return '<div class="pg-pz"><div class="row" style="gap:6px"><span class="pg-cap pg-cap--g" data-mark="★" style="width:30px;border-width:2.5px;--capfs:11px"></span>' + (p.sample ? '<span class="lb lb--sample lb--s">예시</span>' : '') + '</div><h3>' + esc(p.title) + '</h3><p>' + esc(p.body || '') + '</p>' +
        '<div class="pg-pz__left"><span>' + (p.sample && live ? '준비 중이에요' : '이번 주 남은 수량') + '</span><span>' + (p.sample && live ? '지금은 ' + PLT.pt(p.fallback) : leftN + ' / ' + p.weekly) + '</span></div>' +
        (p.value > 50000 ? '<p class="t-micro">5만 원이 넘는 경품이라 제세공과금(22%)은 받는 분이 부담해요.</p>' : '') + '</div>';
    }).join('');
    $('#pgPrizeRule').textContent = '골든 캡슐은 ' + (R.pickup || '건대 가챠샵') + '에서 수령 코드를 보여 주고 받아요. 당첨된 날부터 ' + (R.keepDays || 30) + '일 안에 받아 가면 되고, 한 사람이 한 주에 같은 경품을 한 번만 받을 수 있어요. 준비한 수량이 끝나면 그 자리에서 포인트가 대신 나와요.';
  }
  function describe(h) {
    if (h.kind === 'figure') { var f = CF.figure(h.ref) || { name: h.ref }; return CF.tier(h.tier).name + ' ‘' + f.name + '’' + (/craft/.test(h.flags || '') ? ' (조각으로 받음)' : /mile/.test(h.flags || '') ? ' (마일리지 확정)' : /dup/.test(h.flags || '') ? ' (중복 → 조각)' : ''); }
    if (h.kind === 'points') return PLT.pt(h.points) + ' 포인트 캡슐';
    var p = CF.prize(h.ref) || { title: '골든 캡슐' }; return '골든 캡슐 ‘' + p.title + '’';
  }
  function feeds() {
    var rc = S.recent || [], hs = S.history || [];
    $('#pgRecent').innerHTML = rc.length ? rc.map(function (h) { return '<li>' + cap(h.kind === 'figure' ? h.tier : h.kind === 'points' ? 'p' : 'g') + '<span><b>' + esc(h.nick || '회원') + '</b>님 · ' + esc(describe(h)) + '</span><time>' + esc(PLT.ago(h.at)) + '</time></li>'; }).join('') : '<li><span class="t-muted">아직 소식이 없어요. 첫 시크릿의 주인공이 되어 보세요.</span></li>';
    $('#pgHistory').innerHTML = hs.length ? hs.map(function (h) { var m = CF.machine(h.machine); return '<li>' + cap(h.kind === 'figure' ? h.tier : h.kind === 'points' ? 'p' : 'g') + '<span>' + esc(describe(h)) + '<small class="t-micro" style="display:block">' + esc(m ? m.name : h.machine === 'mile' ? '마일리지 보상' : '조각 교환') + '</small></span><time>' + esc(PLT.ago(h.at)) + '</time></li>'; }).join('') : '<li><span class="t-muted">' + (S.member || virtual() ? '아직 돌린 기록이 없어요.' : '로그인하면 내가 뽑은 기록이 여기에 보여요.') + '</span></li>';
  }
  function statics() {
    $('#pgProm').innerHTML = (C.promises || []).map(function (p) { return '<li><b>' + esc(p.title) + '</b><span>' + esc(p.body) + '</span></li>'; }).join('');
    $('#pgFaq').innerHTML = (C.faq || []).map(function (f) { return '<details><summary>' + esc(f.q) + '</summary><p>' + esc(f.a) + '</p></details>'; }).join('');
  }
  function renderAll(bump) {
    notice(); wallet(bump); tabs(); stage(false); pickup(); miles(); dex(); prizes(); feeds();
    /* 오늘 무료 뽑기를 했는지 적어 두면 다른 화면의 메뉴에서 '무료' 표시를 꺼요 */
    if (!S.free.daily) PLT.ls.set('pg-daily', PLT.ymd()); if (PLT.pgDot) PLT.pgDot();
  }

  /* ---------- 손잡이 — 누르면 한 바퀴, 손가락으로 직접 돌려도 돼요 ---------- */
  function knobInput() {
    var k = $('#pgKnob'), face = $('i', k), drag = null;
    function ang(e) { var b = k.getBoundingClientRect(); return Math.atan2(e.clientY - (b.top + b.height / 2), e.clientX - (b.left + b.width / 2)) * 180 / Math.PI; }
    function back() { face.style.transition = ''; face.style.transform = 'rotate(' + knobDeg + 'deg)'; }
    k.addEventListener('pointerdown', function (e) {
      if (busy || k.disabled) return;
      drag = { a: ang(e), sum: 0, tick: 0, moved: false }; face.style.transition = 'none';
      try { k.setPointerCapture(e.pointerId); } catch (x) { /* 잡지 못해도 괜찮아요 */ }
    });
    k.addEventListener('pointermove', function (e) {
      if (!drag) return;
      var a = ang(e), d = a - drag.a; if (d > 180) d -= 360; if (d < -180) d += 360;
      drag.a = a; drag.sum += d; if (Math.abs(drag.sum) > 10) drag.moved = true;
      face.style.transform = 'rotate(' + (knobDeg + drag.sum) + 'deg)';
      var t = Math.floor(Math.abs(drag.sum) / 60);
      if (t > drag.tick) { drag.tick = t; snd.tick(t); buzz(10); if (dome) dome.shake(3 + t); }
      if (Math.abs(drag.sum) >= 300) { knobDeg += drag.sum; drag = null; face.style.transition = ''; spin(1, true); }
    });
    k.addEventListener('pointerup', function () { if (!drag) return; var d = drag; drag = null; if (d.moved) back(); else { face.style.transition = ''; spin(1); } });
    k.addEventListener('pointercancel', function () { if (drag) { drag = null; back(); } });
    k.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); spin(1); } });
  }

  /* ------------------------------------------------------------------
     시작
     ------------------------------------------------------------------ */
  function closed() {
    $('#pgLoading').hidden = true; $('#pgApp').hidden = false;
    $('#pgApp').innerHTML = '<div class="empty" style="margin-top:20px"><h3 class="t-h3">플레이 가챠는 문 열 준비를 하고 있어요</h3><p>열리면 소식과 알림 띠로 먼저 알려 드릴게요.</p><a class="btn btn--gacha" href="' + esc(PLT.url('gacha/')) + '">가챠뽑기샵 홈으로</a></div>';
    $$('[data-pg-sec]').forEach(function (s) { s.hidden = true; });
  }
  function start() {
    if (PLT.features.playGacha === false) { closed(); return; }
    statics();
    PG.state().then(function (s) {
      S = s; cur = S.free.daily ? 'daily' : 'play';
      var want = PLT.param('m'); if (want && CF.machine(want)) cur = want;
      $('#pgApp').hidden = false; $('#pgLoading').hidden = true;
      odds(); renderAll(); knobInput();
      $('#pgShareDex').addEventListener('click', function () { var b = this; PLT.busy(b, shareDex); });
      window.addEventListener('resize', PLT.debounce(function () { if (dome) dome.resize(); }, 200));
      if (location.hash) { var t = document.getElementById(location.hash.slice(1)); if (t) setTimeout(function () { t.scrollIntoView(); }, 60); }
    }, function (e) {
      if (e && e.closed) { closed(); return; }
      console.error(e);
      $('#pgLoading').innerHTML = '<div class="empty"><h3 class="t-h3">플레이 가챠를 불러오지 못했어요</h3><p>' + esc(e && e.user ? e.message : '잠시 뒤에 다시 시도해 주세요.') + '</p><button type="button" class="btn btn--gacha" onclick="location.reload()">다시 불러오기</button></div>';
    });
  }
  PLT.ready.then(start, start);
})();
