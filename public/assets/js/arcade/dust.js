/* =====================================================================
   PLAYTION ARCADE — 먼지 소탕 (dust.js) · 호랑
   밤의 캡슐 타운에 몰려온 먼지를 아침(5분)까지 치우는 생존 액션.
   · 움직이기만 하면 된다. 능력은 알아서 나간다.
   · 먼지가 떨어뜨린 반짝이를 모으면 레벨이 오르고, 오를 때마다 능력 셋 중 하나를 고른다.
   · 점수 = 치운 먼지 + 버틴 초 × 2 + 먼지 대왕 × 100 + 아침까지 버티면 500.
   능력 목록은 data/arcade.js 의 dust.skills, 세기는 이 파일의 숫자를 고치면 된다.
   ===================================================================== */
(function () {
  'use strict';
  var PLT = window.PLT, ARC = window.ARC, E = window.ARCE, A = window.PLT_ARCADE, $ = PLT.$, esc = PLT.esc;
  var W = 360, H = 520, D = A.dust, LIMIT = D.time, SK = {};
  D.skills.forEach(function (k) { SK[k.id] = k; });
  /* 먼지 종류: 체력 · 빠르기 · 크기 · 닿으면 깎이는 체력 · 반짝이 */
  var ET = {
    dust:  { hp: 6,   spd: 44, r: 11, dmg: 8,  xp: 1,  col: '#CFCAC3' },
    lint:  { hp: 4,   spd: 92, r: 8,  dmg: 6,  xp: 1,  col: '#FFE58A' },
    clump: { hp: 38,  spd: 32, r: 18, dmg: 14, xp: 4,  col: '#8F8A83' },
    boss:  { hp: 520, spd: 40, r: 34, dmg: 24, xp: 30, col: '#5E5952' }
  };
  var BOSS_AT = [150, 270];
  var canvas = $('#dsCanvas'), fit, ctx, imgs = {}, spr = {}, loop, run, s, chal = ARC.readChallenge();
  if (chal && chal.g !== 'dust') chal = null;
  var keys = {}, joy = null;

  function newState(seed) {
    return {
      rng: ARC.rng(seed), t: 0, px: 0, py: 0, face: 1, dx: 1, dy: 0, hp: 100, maxHp: 100, inv: 0, lvl: 1, xp: 0, need: 7,
      kills: 0, boss: 0, sk: { capsule: 1 }, cd: { capsule: 0.4, vacuum: 1.5, water: 0.8 }, ang: 0,
      en: [], shots: [], gems: [], fx: [], acc: 0, bossN: 0, queue: 0, pick: false, paused: false, over: false, shake: 0, lastGem: 0
    };
  }
  function lv(id) { return s.sk[id] || 0; }
  function cdMul() { return 1 - 0.08 * lv('battery'); }

  /* ---------- 먼지 그림 (미리 그려 둠) ---------- */
  function makeSprite(type) {
    var e = ET[type], r = e.r, S2 = Math.ceil(r * 2 + 12), c = document.createElement('canvas'); c.width = S2 * 2; c.height = S2 * 2;
    var x = c.getContext('2d'); x.scale(2, 2); var cx = S2 / 2, cy = S2 / 2, n = type === 'boss' ? 18 : 11;
    x.beginPath();
    for (var i = 0; i < n * 2; i++) { var a = i / (n * 2) * Math.PI * 2, rr = i % 2 ? r * 0.86 : r * 1.12; x[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); }
    x.closePath(); x.fillStyle = e.col; x.fill(); x.lineWidth = 2; x.strokeStyle = '#111'; x.lineJoin = 'round'; x.stroke();
    var ey = r * 0.12, ex = r * 0.34, er = Math.max(1.6, r * 0.16);
    [-1, 1].forEach(function (d) { x.beginPath(); x.arc(cx + d * ex, cy - ey, er * 1.5, 0, Math.PI * 2); x.fillStyle = '#fff'; x.fill(); x.beginPath(); x.arc(cx + d * ex, cy - ey, er * 0.8, 0, Math.PI * 2); x.fillStyle = '#111'; x.fill(); });
    if (type === 'boss') { x.lineWidth = 2.5; x.beginPath(); x.moveTo(cx - 14, cy - 15); x.lineTo(cx - 4, cy - 10); x.moveTo(cx + 14, cy - 15); x.lineTo(cx + 4, cy - 10); x.stroke(); x.beginPath(); x.arc(cx, cy + 12, 7, Math.PI * 1.1, Math.PI * 1.9); x.stroke(); }
    return { c: c, s: S2 };
  }

  /* ---------- 판 시작 ---------- */
  function start() {
    run = ARC.startRun('dust', 'normal', chal ? chal.s : undefined);
    s = newState(run.seed); joy = null;
    $('#dsOverlay').innerHTML = ''; hud(true);
    if (!loop) loop = E.loop(update, render);
    loop.start(); E.sfx.level();
  }
  function hud(force) {
    var left = Math.max(0, Math.ceil(LIMIT - s.t));
    if (force || left !== s.hudLeft) { s.hudLeft = left; $('#dsTime').textContent = Math.floor(left / 60) + ':' + PLT.pad(left % 60); }
    if (force || s.kills !== s.hudKills || s.lvl !== s.hudLvl) { s.hudKills = s.kills; s.hudLvl = s.lvl; $('#dsInfo').textContent = '치운 먼지 ' + PLT.num(s.kills) + ' · Lv.' + s.lvl; }
  }

  /* ---------- 먼지 만들기 ---------- */
  function spawn(type, far) {
    var e = ET[type], a = s.rng() * Math.PI * 2, d = (far || 330) + s.rng() * 50, scale = Math.pow(1 + s.t / 120, 1.5);
    var hp = e.hp * (type === 'boss' ? 1 + s.bossN * 1.5 : scale);
    s.en.push({ k: type, x: s.px + Math.cos(a) * d, y: s.py + Math.sin(a) * d, hp: hp, max: hp, r: e.r, fl: 0, sh: 0, wob: s.rng() * 6.28 });
  }
  function spawnTick(dt) {
    s.acc += dt * (0.9 + s.t * 0.03 + s.t * s.t * 0.00012);          // 1초에 나오는 먼지: 처음 1마리 → 2분 6마리 → 5분 20마리
    while (s.acc >= 1) {
      s.acc -= 1; if (s.en.length >= 170) continue;
      var r = s.rng(), type = 'dust';
      if (s.t > 90 && r < (s.t > 200 ? 0.2 : 0.11)) type = 'clump'; else if (s.t > 40 && r < 0.4) type = 'lint';
      spawn(type);
    }
    if (s.bossN < BOSS_AT.length && s.t >= BOSS_AT[s.bossN]) { spawn('boss', 300); s.bossN++; s.fx.push({ k: 'msg', t: 0, life: 2.2, text: '먼지 대왕 등장!' }); E.sfx.over(); E.haptic([30, 40, 30]); }
  }

  /* ---------- 맞히기·치우기 ---------- */
  function hurt(e, dmg) {
    if (e.dead) return; e.hp -= dmg; e.fl = 0.09;
    if (e.hp > 0) return;
    e.dead = true; s.kills++;
    var t = ET[e.k];
    if (e.k === 'boss') { s.boss++; for (var i = 0; i < 12; i++) gem(e.x + (s.rng() - 0.5) * 70, e.y + (s.rng() - 0.5) * 70, 3); s.fx.push({ k: 'msg', t: 0, life: 1.8, text: '먼지 대왕을 치웠어요!' }); E.sfx.gold(); }
    else { gem(e.x, e.y, t.xp); if (s.rng() < (e.k === 'clump' ? 0.12 : 0.012)) s.gems.push({ x: e.x + 8, y: e.y, heart: true }); }
    s.fx.push({ k: 'puff', x: e.x, y: e.y, t: 0, life: 0.3, r: e.r });
  }
  function gem(x, y, v) {
    if (s.gems.length > 220) { s.gems[Math.floor(s.rng() * 200)].v += v; return; }
    s.gems.push({ x: x, y: y, v: v });
  }
  function nearest(n, skip) {
    var out = [];
    for (var k = 0; k < n; k++) {
      var best = null, bd = 1e9;
      for (var i = 0; i < s.en.length; i++) { var e = s.en[i]; if (e.dead || out.indexOf(e) >= 0) continue; var d = (e.x - s.px) * (e.x - s.px) + (e.y - s.py) * (e.y - s.py); if (d < bd) { bd = d; best = e; } }
      if (best && bd < 260 * 260) out.push(best);
    }
    return out;
  }
  function weapons(dt) {
    var L, i;
    /* 캡슐 던지기 */
    L = lv('capsule'); s.cd.capsule -= dt;
    if (L && s.cd.capsule <= 0) {
      var tg = nearest(1 + (L >= 3 ? 1 : 0) + (L >= 5 ? 1 : 0));
      if (tg.length) {
        tg.forEach(function (e) { var a = Math.atan2(e.y - s.py, e.x - s.px); s.shots.push({ k: 'c', x: s.px, y: s.py, vx: Math.cos(a) * 270, vy: Math.sin(a) * 270, dmg: 8 + 4 * (L - 1), pierce: L >= 4 ? 1 : 0, r: 7, life: 1.3, hit: [] }); });
        s.cd.capsule = 0.75 * (1 - 0.06 * (L - 1)) * cdMul(); E.sfx.drop();
      } else s.cd.capsule = 0.15;
    }
    /* 스타의 별 */
    L = lv('star');
    if (L) {
      s.ang += dt * 3.2; var n = L + 1, rad = 50 + 5 * L, dmg = 5 + 3 * L;
      for (i = 0; i < n; i++) {
        var a2 = s.ang + i / n * Math.PI * 2, sx = s.px + Math.cos(a2) * rad, sy = s.py + Math.sin(a2) * rad;
        s.en.forEach(function (e) { if (e.dead || e.sh > 0) return; var rr = e.r + 9; if ((e.x - sx) * (e.x - sx) + (e.y - sy) * (e.y - sy) < rr * rr) { e.sh = 0.45; hurt(e, dmg); } });
      }
    }
    /* 태엽봇 청소기 */
    L = lv('vacuum'); s.cd.vacuum -= dt;
    if (L && s.cd.vacuum <= 0) {
      var vr = 64 + 12 * L, vd = 10 + 6 * L, any = false;
      s.en.forEach(function (e) { if (e.dead) return; var dx = e.x - s.px, dy = e.y - s.py, d = Math.sqrt(dx * dx + dy * dy); if (d < vr + e.r) { any = true; hurt(e, vd); if (!e.dead && e.k !== 'boss' && d > 1) { e.x += dx / d * 18; e.y += dy / d * 18; } } });
      s.fx.push({ k: 'ring', t: 0, life: 0.35, r: vr }); s.cd.vacuum = (2.8 - 0.2 * L) * cdMul(); if (any) E.sfx.crack();
    }
    /* 잉코 물총 */
    L = lv('water'); s.cd.water -= dt;
    if (L && s.cd.water <= 0) {
      var cnt = [3, 3, 4, 4, 5][L - 1], base = Math.atan2(s.dy, s.dx);
      for (i = 0; i < cnt; i++) { var a3 = base + (i - (cnt - 1) / 2) * 0.17; s.shots.push({ k: 'w', x: s.px, y: s.py, vx: Math.cos(a3) * 310, vy: Math.sin(a3) * 310, dmg: 6 + 4 * L, pierce: 99, r: 6, life: 0.65, hit: [] }); }
      s.cd.water = 1.5 * cdMul(); E.sfx.jump();
    }
  }

  /* ---------- 레벨업: 셋 중 하나 ---------- */
  function openPick() {
    var pool = D.skills.filter(function (k) { return lv(k.id) < k.max; });
    if (!pool.length) { s.queue = 0; s.hp = Math.min(s.maxHp, s.hp + 20); return; }
    var opts = [];
    while (opts.length < 3 && pool.length) opts.push(pool.splice(Math.floor(s.rng() * pool.length), 1)[0]);
    s.pick = true; joy = null; keys = {};
    $('#dsOverlay').innerHTML = '<div class="arc-overlay dust-pick"><div><h2>레벨 업! Lv.' + s.lvl + '</h2><p class="t-small">하나를 골라요</p><div class="dust-cards">' + opts.map(function (k, i) {
      var cur = lv(k.id);
      return '<button type="button" class="dust-card" data-sk="' + k.id + '"><img src="' + ARC.img(k.friend, true) + '" alt=""><span><b>' + esc(k.name) + ' <em>' + (cur ? 'Lv.' + cur + ' → ' + (cur + 1) : '새 능력') + '</em></b><small>' + esc(k.desc) + '</small></span><i>' + (i + 1) + '</i></button>';
    }).join('') + '</div></div></div>';
    PLT.$$('[data-sk]', $('#dsOverlay')).forEach(function (b) { b.addEventListener('click', function () { choose(b.getAttribute('data-sk')); }); });
    E.sfx.level(); E.haptic(20);
  }
  function choose(id) {
    if (!s.pick || !SK[id]) return;
    s.sk[id] = lv(id) + 1;
    if (id === 'cushion') { s.maxHp += 20; s.hp = Math.min(s.maxHp, s.hp + 20); }
    s.pick = false; s.queue--; $('#dsOverlay').innerHTML = ''; E.sfx.pick(); hud(true);
    if (s.queue > 0) openPick();
  }

  /* ---------- 갱신 ---------- */
  function update(dt) {
    if (!s || s.over || s.pick || s.paused) return;
    s.t += dt; if (s.inv > 0) s.inv -= dt; if (s.shake > 0) s.shake -= dt;
    /* 움직임 */
    var ix = (keys.r ? 1 : 0) - (keys.l ? 1 : 0), iy = (keys.d ? 1 : 0) - (keys.u ? 1 : 0);
    if (joy) { var jx = joy.x - joy.ox, jy = joy.y - joy.oy, jl = Math.sqrt(jx * jx + jy * jy); if (jl > 6) { var m = Math.min(1, jl / 34); ix = jx / jl * m; iy = jy / jl * m; } }
    var il = Math.sqrt(ix * ix + iy * iy); if (il > 1) { ix /= il; iy /= il; il = 1; }
    if (il > 0.05) { var sp = 118 * (1 + 0.1 * lv('shoes')); s.px += ix * sp * dt; s.py += iy * sp * dt; s.dx = ix / il; s.dy = iy / il; if (Math.abs(ix) > 0.1) s.face = ix > 0 ? 1 : -1; s.moving = true; } else s.moving = false;
    spawnTick(dt);
    /* 먼지: 다가오기 + 서로 밀어내기 */
    var grid = {}, i, e;
    for (i = 0; i < s.en.length; i++) { e = s.en[i]; var key = ((e.x / 36) | 0) + ':' + ((e.y / 36) | 0); (grid[key] = grid[key] || []).push(e); }
    for (i = 0; i < s.en.length; i++) {
      e = s.en[i]; if (e.dead) continue;
      var t = ET[e.k], dx = s.px - e.x, dy = s.py - e.y, d = Math.sqrt(dx * dx + dy * dy) || 1;
      var es = t.spd * (1 + s.t / 700); e.x += dx / d * es * dt; e.y += dy / d * es * dt; e.wob += dt * 6; if (e.fl > 0) e.fl -= dt; if (e.sh > 0) e.sh -= dt;
      var gx = (e.x / 36) | 0, gy = (e.y / 36) | 0;
      for (var ax = -1; ax <= 1; ax++) for (var ay = -1; ay <= 1; ay++) {
        var cell = grid[(gx + ax) + ':' + (gy + ay)]; if (!cell) continue;
        for (var j = 0; j < cell.length; j++) { var o = cell[j]; if (o === e || o.dead) continue; var ox = e.x - o.x, oy = e.y - o.y, od = ox * ox + oy * oy, mr = e.r + o.r; if (od < mr * mr && od > 0.01) { od = Math.sqrt(od); var push = (mr - od) * 0.5 * (o.k === 'boss' ? 1 : 0.5); if (e.k !== 'boss') { e.x += ox / od * push; e.y += oy / od * push; } } }
      }
      if (d < e.r + 12 && s.inv <= 0) {
        s.hp -= t.dmg; s.inv = 0.6; s.shake = 0.2; E.sfx.bad(); E.haptic(30);
        if (s.hp <= 0) { s.hp = 0; return end(false); }
      }
      if (d > 440 && e.k !== 'boss') { var na = s.rng() * 6.28; e.x = s.px + Math.cos(na) * 340; e.y = s.py + Math.sin(na) * 340; }   // 뒤에 처진 먼지는 둘레 어딘가로 다시 온다 (한 방향으로만 달아날 수 없게)
    }
    weapons(dt);
    /* 던진 것 */
    for (i = 0; i < s.shots.length; i++) {
      var b = s.shots[i]; b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
      for (var q = 0; q < s.en.length && b.life > 0; q++) {
        e = s.en[q]; if (e.dead || b.hit.indexOf(e) >= 0) continue;
        var rr = e.r + b.r; if ((e.x - b.x) * (e.x - b.x) + (e.y - b.y) * (e.y - b.y) < rr * rr) { hurt(e, b.dmg); b.hit.push(e); if (b.pierce-- <= 0) b.life = 0; }
      }
    }
    s.shots = s.shots.filter(function (b2) { return b2.life > 0; });
    s.en = s.en.filter(function (e2) { return !e2.dead; });
    /* 반짝이 */
    var mag = 42 + 26 * lv('magnet');
    s.gems = s.gems.filter(function (g) {
      var gdx = s.px - g.x, gdy = s.py - g.y, gd = Math.sqrt(gdx * gdx + gdy * gdy) || 1;
      if (gd < mag) { g.x += gdx / gd * 340 * dt; g.y += gdy / gd * 340 * dt; }
      if (gd < 16) {
        if (g.heart) { s.hp = Math.min(s.maxHp, s.hp + 20); s.fx.push({ k: 'msg', t: 0, life: 0.9, text: '체력 +20', small: true }); E.sfx.merge(3); }
        else { s.xp += g.v; if (s.t - s.lastGem > 0.07) { s.lastGem = s.t; E.sfx.star(); } }
        return false;
      }
      return true;
    });
    while (s.xp >= s.need) { s.xp -= s.need; s.lvl++; s.need = 4 + s.lvl * 3 + Math.floor(s.lvl * s.lvl / 10); s.queue++; }
    s.fx = s.fx.filter(function (f) { f.t += dt; return f.t < f.life; });
    hud();
    if (s.t >= LIMIT) return end(true);
    if (s.queue > 0 && !s.pick) openPick();
  }

  /* ---------- 그리기 ---------- */
  function mix(a, b, k) { return 'rgb(' + Math.round(a[0] + (b[0] - a[0]) * k) + ',' + Math.round(a[1] + (b[1] - a[1]) * k) + ',' + Math.round(a[2] + (b[2] - a[2]) * k) + ')'; }
  function star(x, cx, cy, ro, rot) { x.beginPath(); for (var i = 0; i < 10; i++) { var a = rot - Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? ro * 0.45 : ro; x[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); } x.closePath(); }
  function render() {
    if (!s) return;
    var x = ctx, k = Math.min(1, s.t / LIMIT), dawn = k < 0.75 ? 0 : (k - 0.75) / 0.25;
    var cx = s.px - W / 2, cy = s.py - H / 2;
    x.fillStyle = mix([16, 30, 90], [255, 226, 180], dawn); x.fillRect(0, 0, W, H);
    x.save(); if (s.shake > 0) x.translate(Math.sin(s.t * 80) * 4, Math.cos(s.t * 70) * 3);
    /* 바닥 타일과 가챠 기계 */
    var T = 60, tx0 = Math.floor(cx / T), ty0 = Math.floor(cy / T);
    x.strokeStyle = dawn > 0.5 ? 'rgba(17,17,17,.08)' : 'rgba(255,255,255,.07)'; x.lineWidth = 1; x.beginPath();
    for (var tx = tx0; tx <= tx0 + 7; tx++) { x.moveTo(tx * T - cx, 0); x.lineTo(tx * T - cx, H); }
    for (var ty = ty0; ty <= ty0 + 10; ty++) { x.moveTo(0, ty * T - cy); x.lineTo(W, ty * T - cy); }
    x.stroke();
    for (tx = tx0 - 1; tx <= tx0 + 7; tx++) for (ty = ty0 - 1; ty <= ty0 + 10; ty++) {
      var h = (Math.imul(tx, 73856093) ^ Math.imul(ty, 19349663)) >>> 0;
      if (h % 9 === 0) { x.globalAlpha = 0.55; E.drawMachine(x, tx * T - cx + 13, ty * T - cy + 8, 34, 44, ['#F2242B', '#063BCC', '#FFD51C'][h % 3]); x.globalAlpha = 1; }
    }
    /* 반짝이 */
    s.gems.forEach(function (g) {
      var gx = g.x - cx, gy = g.y - cy; if (gx < -10 || gx > W + 10 || gy < -10 || gy > H + 10) return;
      if (g.heart) return E.drawMiniCapsule(x, gx, gy, 7, '#F2242B');
      x.save(); x.translate(gx, gy); x.rotate(Math.PI / 4); var gs = g.v >= 3 ? 5 : 3.6; x.fillStyle = g.v >= 3 ? '#FF8A3D' : '#FFD51C'; x.fillRect(-gs, -gs, gs * 2, gs * 2); x.lineWidth = 1.3; x.strokeStyle = '#111'; x.strokeRect(-gs, -gs, gs * 2, gs * 2); x.restore();
    });
    /* 먼지 */
    s.en.forEach(function (e) {
      var ex = e.x - cx, ey = e.y - cy; if (ex < -50 || ex > W + 50 || ey < -50 || ey > H + 50) return;
      var sp = spr[e.k], bob = Math.sin(e.wob) * 1.5;
      x.drawImage(sp.c, ex - sp.s / 2, ey - sp.s / 2 + bob, sp.s, sp.s);
      if (e.fl > 0) { x.globalAlpha = 0.65; x.beginPath(); x.arc(ex, ey + bob, e.r, 0, Math.PI * 2); x.fillStyle = '#fff'; x.fill(); x.globalAlpha = 1; }
      if (e.k === 'boss') { var bw = 56, bh = e.hp / e.max; x.fillStyle = '#111'; x.fillRect(ex - bw / 2, ey - 48, bw, 6); x.fillStyle = '#F2242B'; x.fillRect(ex - bw / 2 + 1, ey - 47, (bw - 2) * Math.max(0, Math.min(1, bh)), 4); }
    });
    /* 효과 */
    s.fx.forEach(function (f) {
      var a = 1 - f.t / f.life;
      if (f.k === 'puff') { x.globalAlpha = a; x.beginPath(); x.arc(f.x - cx, f.y - cy, f.r * (1 + f.t * 4), 0, Math.PI * 2); x.strokeStyle = '#fff'; x.lineWidth = 2; x.stroke(); x.globalAlpha = 1; }
      if (f.k === 'ring') { x.globalAlpha = a * 0.8; x.beginPath(); x.arc(W / 2, H / 2, f.r * (0.4 + 0.6 * (f.t / f.life)), 0, Math.PI * 2); x.strokeStyle = '#FFD51C'; x.lineWidth = 5; x.stroke(); x.globalAlpha = 1; }
    });
    /* 던진 것 */
    s.shots.forEach(function (b) { var bx = b.x - cx, by = b.y - cy; if (b.k === 'c') E.drawMiniCapsule(x, bx, by, 6.5, '#F2242B'); else { x.beginPath(); x.arc(bx, by, 5.5, 0, Math.PI * 2); x.fillStyle = '#7FC4FF'; x.fill(); x.lineWidth = 1.5; x.strokeStyle = '#063BCC'; x.stroke(); } });
    /* 호랑 */
    var L = lv('star');
    if (L) for (var i = 0; i <= L; i++) { var a2 = s.ang + i / (L + 1) * Math.PI * 2, rad = 50 + 5 * L; star(x, W / 2 + Math.cos(a2) * rad, H / 2 + Math.sin(a2) * rad, 9, s.ang * 2); x.fillStyle = '#FFD51C'; x.fill(); x.lineWidth = 1.8; x.strokeStyle = '#111'; x.stroke(); }
    x.beginPath(); x.ellipse(W / 2, H / 2 + 20, 15, 5, 0, 0, Math.PI * 2); x.fillStyle = 'rgba(0,0,0,.28)'; x.fill();
    if (!(s.inv > 0 && Math.floor(s.t * 20) % 2)) {
      var im = imgs.tiger, bob2 = s.moving ? Math.abs(Math.sin(s.t * 12)) * 3 : 0;
      x.save(); x.translate(W / 2, H / 2 - bob2); x.scale(s.face, 1);
      if (im) { var iw = 46, ih = iw * (im.naturalHeight / im.naturalWidth || 1); x.drawImage(im, -iw / 2, -ih / 2, iw, ih); } else { x.beginPath(); x.arc(0, 0, 14, 0, Math.PI * 2); x.fillStyle = '#FF8A3D'; x.fill(); }
      x.restore();
    }
    x.restore();
    /* 위쪽 막대: 체력 · 경험치 */
    E.rr(x, 10, 10, W - 20, 14, 7); x.fillStyle = '#111'; x.fill();
    E.rr(x, 12, 12, Math.max(6, (W - 24) * s.hp / s.maxHp), 10, 5); x.fillStyle = s.hp / s.maxHp < 0.3 ? '#F2242B' : '#0E9F6E'; x.fill();
    E.text(x, '체력 ' + Math.ceil(s.hp) + ' / ' + s.maxHp, W / 2, 21, { size: 10, weight: 900, align: 'center', color: '#fff' });
    x.fillStyle = '#111'; x.fillRect(10, 27, W - 20, 6); x.fillStyle = '#FFD51C'; x.fillRect(11, 28, (W - 22) * Math.min(1, s.xp / s.need), 4);
    /* 알림 글 */
    s.fx.forEach(function (f) { if (f.k !== 'msg') return; var a = Math.min(1, (1 - f.t / f.life) * 2.5); x.globalAlpha = a; E.text(x, f.text, W / 2, f.small ? H / 2 - 44 - f.t * 20 : 96, { size: f.small ? 14 : 24, display: !f.small, weight: f.small ? 900 : 400, align: 'center', color: f.small ? '#0E9F6E' : '#FFD51C', stroke: 5 }); x.globalAlpha = 1; });
    if (s.t < 4) { x.globalAlpha = Math.min(1, (4 - s.t)); E.text(x, '화면을 누른 채 끌면 움직여요', W / 2, H - 60, { size: 15, weight: 900, align: 'center', color: '#fff', stroke: 4 }); x.globalAlpha = 1; }
    /* 조이스틱 */
    if (joy) { x.beginPath(); x.arc(joy.ox, joy.oy, 34, 0, Math.PI * 2); x.strokeStyle = 'rgba(255,255,255,.5)'; x.lineWidth = 3; x.stroke(); var jx = joy.x - joy.ox, jy = joy.y - joy.oy, jl = Math.sqrt(jx * jx + jy * jy) || 1, jm = Math.min(34, jl); x.beginPath(); x.arc(joy.ox + jx / jl * jm, joy.oy + jy / jl * jm, 14, 0, Math.PI * 2); x.fillStyle = 'rgba(255,255,255,.75)'; x.fill(); x.lineWidth = 2; x.strokeStyle = '#111'; x.stroke(); }
  }

  /* ---------- 끝 ---------- */
  function end(clear) {
    s.over = true; loop.stop(); render();
    if (clear) { E.sfx.win(); } else { E.sfx.over(); E.haptic([40, 60, 40]); }
    var sec = Math.min(LIMIT, Math.floor(s.t)), score = s.kills + sec * 2 + s.boss * 100 + (clear ? 500 : 0);
    var result = { score: score, meta: { kills: s.kills, sec: sec, level: s.lvl, clear: !!clear, boss: s.boss } };
    if (chal) result.challenge = { n: chal.n, score: chal.sc };
    var out = ARC.finishRun(run, result), kills = s.kills, lvl = s.lvl;
    $('#dsBest').textContent = ARC.me().bests.dust ? PLT.num(ARC.me().bests.dust.score) : 0;
    var timeTxt = Math.floor(sec / 60) + '분 ' + (sec % 60) + '초';
    ARC.showResult(out, {
      friend: 'tiger', tag: clear ? '아침이 왔어요!' : '', sub: '먼지 소탕 · ' + (clear ? '끝까지 버팀' : timeTxt + ' 버팀') + ' · 먼지 ' + PLT.num(kills) + ' · Lv.' + lvl + (out.prevBest ? ' · 이전 최고 ' + PLT.num(out.prevBest) : ''),
      onRetry: function () { chal = null; $('#dsChal').innerHTML = ''; start(); },
      onChallenge: function () { ARC.share('먼지 소탕', A.share.dust.replace('{score}', PLT.num(score)), ARC.challengeLink(run, score)); },
      onSave: function () { ARC.saveCard({ color: 'blue', title: '먼지 소탕', big: PLT.num(score), sub: (out.isBest ? '새 기록!  ' : '') + (clear ? '아침까지 버팀' : timeTxt) + ' · 먼지 ' + PLT.num(kills), who: ARC.nick(), friend: 'tiger', lines: ['오락실 Lv.' + ARC.level(ARC.me().xp).level, ARC.day()] }, 'playtion-dust.png'); },
      onClose: function () { $('#dsOverlay').innerHTML = '<div class="arc-overlay"><div><img src="' + ARC.img('tiger') + '" alt=""><h2>' + PLT.num(score) + '점</h2><p class="t-small">' + (clear ? '캡슐 타운에 아침이 왔어요.' : '한 판 더 할까요?') + '</p><div class="row mt-m" style="justify-content:center"><button class="btn btn--primary" type="button" id="dsAgain">한 판 더</button><a class="btn btn--ghost" href="' + PLT.url('arcade/') + '">오락실로</a></div></div></div>'; $('#dsAgain').addEventListener('click', function () { chal = null; $('#dsChal').innerHTML = ''; start(); }); }
    });
  }
  function pause() {
    if (!s || s.over || s.pick || s.paused) return;
    s.paused = true; joy = null; keys = {};
    $('#dsOverlay').innerHTML = '<div class="arc-overlay"><div><img src="' + ARC.img('tiger') + '" alt=""><h2>잠깐 멈춤</h2><div class="row mt-m" style="justify-content:center"><button class="btn btn--primary" type="button" id="dsGo">계속하기</button></div></div></div>';
    $('#dsGo').addEventListener('click', function () { s.paused = false; $('#dsOverlay').innerHTML = ''; });
  }

  /* ---------- 입력 ---------- */
  function bindInput() {
    canvas.addEventListener('pointerdown', function (e) { if (!s || s.over || s.pick) return; var p = fit.pos(e); try { canvas.setPointerCapture(e.pointerId); } catch (err) { } joy = { id: e.pointerId, ox: p.x, oy: p.y, x: p.x, y: p.y }; });
    canvas.addEventListener('pointermove', function (e) { if (!joy || joy.id !== e.pointerId) return; var p = fit.pos(e); joy.x = p.x; joy.y = p.y; });
    ['pointerup', 'pointercancel'].forEach(function (ev) { canvas.addEventListener(ev, function (e) { if (joy && joy.id === e.pointerId) joy = null; }); });
    var map = { ArrowLeft: 'l', a: 'l', A: 'l', ArrowRight: 'r', d: 'r', D: 'r', ArrowUp: 'u', w: 'u', W: 'u', ArrowDown: 'd', s: 'd', S: 'd' };
    document.addEventListener('keydown', function (e) {
      if (s && s.pick && /^[123]$/.test(e.key)) { var b = PLT.$$('[data-sk]', $('#dsOverlay'))[+e.key - 1]; if (b) b.click(); return; }
      if (map[e.key]) { keys[map[e.key]] = true; if (e.key.indexOf('Arrow') === 0) e.preventDefault(); }
    });
    document.addEventListener('keyup', function (e) { if (map[e.key]) keys[map[e.key]] = false; });
    $('#dsPause').addEventListener('click', pause);
    $('#dsRestart').addEventListener('click', function () { chal = null; $('#dsChal').innerHTML = ''; start(); });
    PLT.on('arcade:pause', pause);
  }
  function help() {
    pause();
    PLT.modal({ title: '먼지 소탕', body: '<ul class="arc-help t-small"><li>화면을 누른 채 끌면 그쪽으로 움직여요. 키보드는 방향키나 WASD. 능력은 알아서 나가요.</li><li>먼지에 닿으면 체력이 깎여요. 체력이 0이 되면 끝나요.</li><li>먼지를 치우면 반짝이가 떨어져요. 모으면 레벨이 오르고, 오를 때마다 능력 셋 중 하나를 골라요.</li><li>능력은 여덟 가지예요. 캡슐 던지기, 스타의 별, 태엽봇 청소기, 잉코 물총, 토토 운동화, 다루 방석, 복냥 자석, 가챠봇 건전지.</li><li>2분 30초와 4분 30초에 먼지 대왕이 와요. 5분을 버티면 아침이 오고 500점을 더 받아요.</li><li>점수 = 치운 먼지 + 버틴 초 × 2 + 먼지 대왕 × 100.</li></ul>' });
  }

  ARC.ready.then(function (p) {
    ARC.nav('');
    E.chrome({ title: '먼지 소탕', friend: 'tiger', onHelp: help });
    fit = E.fit(canvas, W, H, 480); ctx = fit.ctx;
    $('#dsBest').textContent = p.bests.dust ? PLT.num(p.bests.dust.score) : 0;
    Object.keys(ET).forEach(function (k) { spr[k] = makeSprite(k); });
    return E.loadImages({ tiger: ARC.img('tiger') }).then(function (im) {
      imgs = im;
      if (chal) $('#dsChal').innerHTML = '<div class="arc-chal">' + ARC.avatar('tiger', '', 34) + '<span><b>' + esc(chal.n) + '</b> 님의 도전장 · ' + PLT.num(chal.sc) + '점<br><small class="t-micro">더 높은 점수를 내면 이겨요.</small></span></div>';
      fit.resize(); E.toStage(); bindInput(); start();
    });
  });
})();
