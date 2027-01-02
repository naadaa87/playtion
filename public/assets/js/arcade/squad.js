/* =====================================================================
   PLAYTION ARCADE — 캡슐 대전 (squad.js) · 가챠봇
   캡슐 타운 친구 열네 명으로 다섯 자리 팀을 짜서 타운 친구 팀과 자동으로 겨룬다.
   · 준비: 라운드마다 10골드. 친구 3골드, 간식 3골드(공격 +1 체력 +1), 진열 바꾸기 1골드, 팔면 레벨만큼 골드.
     같은 친구를 겹치면 공격·체력 +1 에 경험치가 쌓이고, 2번 겹치면 Lv.2, 5번이면 Lv.3 (능력이 세진다).
   · 전투: 맨 앞(왼쪽)끼리 동시에 때린다. 쓰러지면 뒤 친구가 앞으로 온다. 먼저 다 쓰러진 쪽이 진다.
   · 6승이면 우승, 하트 3개를 다 잃으면 끝. 비기면 하트는 그대로.
   · 점수 = 승 × 100 + 남은 하트 × 50 + 우승 300.
   상대는 같은 규칙으로 가게를 돌려 만든 팀이다(실제 회원이 아니고, 화면에도 그렇게 적는다).
   Core 는 화면 없이 도는 계산 부분이라 node 에서 난이도 실험을 할 때 그대로 쓴다.
   ===================================================================== */
(function () {
  'use strict';
  var SLOTS = 5, GOLD = 10, COST = 3, WINS = 6, HEARTS = 3, AI_GOLD = [7, 8, 9, 9, 10];
  /* 친구 카드 — t: 나오기 시작하는 단계(1: 1라운드, 2: 3라운드, 3: 5라운드), a/h: 공격/체력 */
  var U = {
    star:     { t: 1, a: 1, h: 2, txt: function (L) { return '들어올 때: 다른 친구 한 명의 공격 +' + L + ', 체력 +' + L; } },
    rabbit:   { t: 1, a: 2, h: 1, txt: function (L) { return '전투 시작: 적 ' + L + '명에게 피해 1'; } },
    flea:     { t: 1, a: 2, h: 2, txt: function (L) { return '쓰러질 때: 바로 뒤 친구의 공격 +' + 2 * L; } },
    daruma:   { t: 1, a: 1, h: 3, txt: function (L) { return '맞고도 버티면: 공격 +' + L; } },
    koi:      { t: 1, a: 2, h: 2, txt: function (L) { return '준비가 끝날 때: 체력 +' + L; } },
    tanuki:   { t: 2, a: 2, h: 3, txt: function (L) { return '준비가 끝날 때: 바로 앞 친구의 공격 +' + L + ', 체력 +' + L; } },
    cat:      { t: 2, a: 2, h: 3, txt: function (L) { return '라운드를 시작할 때: 골드 +' + L; } },
    moonjar:  { t: 2, a: 1, h: 5, txt: function (L) { return '받는 피해 −' + L + ' (적어도 1은 받아요)'; } },
    fox:      { t: 2, a: 4, h: 2, txt: function (L) { return '적을 쓰러뜨리면: 공격 +' + 2 * L + ', 체력 +' + L; } },
    octo:     { t: 2, a: 2, h: 4, txt: function (L) { return '쓰러질 때: 모든 적에게 피해 ' + (L + 1); } },
    windbot:  { t: 3, a: 3, h: 4, txt: function (L) { return '쓰러질 때: 꼬마 태엽봇(공격 ' + 2 * L + ' · 체력 ' + 2 * L + ')이 자리를 지켜요'; } },
    goblin:   { t: 3, a: 4, h: 4, txt: function (L) { return '때릴 때: 두 번째 적에게도 피해 ' + 2 * L; } },
    tiger:    { t: 3, a: 5, h: 3, txt: function (L) { return '전투 시작: 우리 팀 모두 공격 +' + L + ' (이번 전투만)'; } },
    gachabot: { t: 3, a: 3, h: 5, txt: function (L) { return '친구가 쓰러질 때마다: 공격 +' + L + ', 체력 +' + L + ' (이번 전투만)'; } }
  };
  var IDS = Object.keys(U), NAME = { star: '스타', rabbit: '토토', flea: '플리', daruma: '다루', koi: '잉코', tanuki: '너굴', cat: '복냥', moonjar: '달항', fox: '여울', octo: '문문', windbot: '태엽봇', goblin: '두리', tiger: '호랑', gachabot: '가챠봇' };

  /* ================= 계산 부분 (화면과 무관) ================= */
  var Core = {};
  function lvl(x) { return x >= 5 ? 3 : (x >= 2 ? 2 : 1); }
  function tierOf(round) { return round >= 5 ? 3 : (round >= 3 ? 2 : 1); }
  function mk(id) { return { id: id, a: U[id].a, h: U[id].h, x: 0 }; }
  Core.U = U; Core.lvl = lvl; Core.mk = mk;
  Core.rollShop = function (r, round) {
    var pool = IDS.filter(function (id) { return U[id].t <= tierOf(round); }), n = round >= 5 ? 4 : 3, out = [];
    for (var i = 0; i < n; i++) out.push(pool[Math.floor(r() * pool.length)]);
    return out;
  };
  Core.merge = function (dst, src) { dst.a = Math.max(dst.a, src.a) + 1; dst.h = Math.max(dst.h, src.h) + 1; dst.x = Math.min(5, dst.x + src.x + 1); };
  Core.onBuy = function (team, unit, r) {                        // 스타: 들어올 때
    if (unit.id !== 'star') return null;
    var others = team.filter(function (u) { return u && u !== unit; }); if (!others.length) return null;
    var o = others[Math.floor(r() * others.length)], L = lvl(unit.x); o.a += L; o.h += L; return o;
  };
  Core.endTurn = function (team) {                               // 잉코·너굴: 준비가 끝날 때
    team.forEach(function (u, i) {
      if (!u) return; var L = lvl(u.x);
      if (u.id === 'koi') u.h += L;
      if (u.id === 'tanuki') { for (var k = i - 1; k >= 0; k--) if (team[k]) { team[k].a += L; team[k].h += L; break; } }
    });
  };
  Core.income = function (team, base) { var g = base; team.forEach(function (u) { if (u && u.id === 'cat') g += lvl(u.x); }); return g; };

  /* 전투 — teamA(나)·teamB(상대)는 앞에서부터. 화면에 보여 줄 장면(frames)을 함께 돌려준다 */
  Core.fight = function (teamA, teamB, r, wantFrames) {
    var uid = 0, frames = [];
    function cp(u, side) { return { id: u.id, a: u.a, h: u.h, L: lvl(u.x || 0), mini: !!u.mini, side: side, uid: ++uid }; }
    var A = teamA.filter(Boolean).map(function (u) { return cp(u, 'A'); }), B = teamB.filter(Boolean).map(function (u) { return cp(u, 'B'); });
    function snap(text, kind) { if (!wantFrames) return; frames.push({ A: A.map(function (u) { return { id: u.id, a: u.a, h: u.h, L: u.L, mini: u.mini, uid: u.uid }; }), B: B.map(function (u) { return { id: u.id, a: u.a, h: u.h, L: u.L, mini: u.mini, uid: u.uid }; }), text: text || '', kind: kind || '' }); }
    function nm(u) { return (u.mini ? '꼬마 ' : '') + NAME[u.id]; }
    function hit(u, n) { if (u.h <= 0) return; if (u.id === 'moonjar' && !u.mini) n = Math.max(1, n - u.L); u.h -= n; u.hurt = true; }
    function resolve() {
      var names = [], guard = 0;
      while (guard++ < 20) {
        var dead = [];
        [A, B].forEach(function (team) { team.forEach(function (u) { if (u.h <= 0 && !u.gone) { u.gone = true; dead.push({ u: u, team: team, foe: team === A ? B : A }); } }); });
        if (!dead.length) break;
        dead.forEach(function (d) {
          names.push(nm(d.u));
          d.team.forEach(function (v) { if (v !== d.u && v.h > 0 && v.id === 'gachabot' && !v.mini) { v.a += v.L; v.h += v.L; } });
          if (d.u.mini) return;
          if (d.u.id === 'flea') { for (var k = d.team.indexOf(d.u) + 1; k < d.team.length; k++) if (d.team[k].h > 0) { d.team[k].a += 2 * d.u.L; break; } }
          if (d.u.id === 'octo') d.foe.forEach(function (v) { hit(v, d.u.L + 1); });
          if (d.u.id === 'windbot') d.u.spawn = { id: 'windbot', a: 2 * d.u.L, h: 2 * d.u.L, L: 1, mini: true, side: d.u.side, uid: ++uid };
        });
        [A, B].forEach(function (team) { for (var i = team.length - 1; i >= 0; i--) if (team[i].gone) { if (team[i].spawn) team.splice(i, 1, team[i].spawn); else team.splice(i, 1); } });
      }
      return names;
    }
    snap('전투 시작!', 'start');
    /* 전투 시작 능력: 공격이 높은 친구부터 */
    A.concat(B).sort(function (p, q) { return q.a - p.a; }).forEach(function (u) {
      if (u.h <= 0 || u.gone) return; var mine = u.side === 'A' ? A : B, foe = u.side === 'A' ? B : A;
      if (u.id === 'rabbit') { var alive = foe.filter(function (v) { return v.h > 0; }); for (var i = 0; i < u.L && alive.length; i++) hit(alive.splice(Math.floor(r() * alive.length), 1)[0], 1); var d1 = resolve(); snap(nm(u) + '가 먼저 콩!' + (d1.length ? ' ' + d1.join(', ') + ' 쓰러짐' : ''), 'skill'); }
      if (u.id === 'tiger') { mine.forEach(function (v) { if (v.h > 0) v.a += u.L; }); snap(nm(u) + '의 응원! 모두 공격 +' + u.L, 'skill'); }
    });
    var turn = 0;
    while (A.length && B.length && turn++ < 80) {
      var a = A[0], b = B[0]; a.hurt = b.hurt = false;
      snap(nm(a) + ' ↔ ' + nm(b), 'attack');
      var a2 = A[1], b2 = B[1];
      hit(b, a.a); hit(a, b.a);
      if (a.id === 'goblin' && !a.mini && b2) hit(b2, 2 * a.L);
      if (b.id === 'goblin' && !b.mini && a2) hit(a2, 2 * b.L);
      [a, b, a2, b2].forEach(function (u) { if (u && u.h > 0 && u.hurt && u.id === 'daruma' && !u.mini) u.a += u.L; });
      if (b.h <= 0 && a.h > 0 && a.id === 'fox') { a.a += 2 * a.L; a.h += a.L; }
      if (a.h <= 0 && b.h > 0 && b.id === 'fox') { b.a += 2 * b.L; b.h += b.L; }
      var dead = resolve();
      snap(dead.length ? dead.join(', ') + ' 쓰러짐' : '', 'after');
    }
    var res = A.length && !B.length ? 'win' : (!A.length && B.length ? 'lose' : 'draw');
    snap(res === 'win' ? '이겼어요!' : res === 'lose' ? '졌어요…' : '비겼어요', 'end');
    return { result: res, frames: frames, turns: turn };
  };

  /* 상대 팀: 같은 가게 규칙으로 round 라운드까지 키운 팀 (단순한 작전) */
  function power(u) { return u.a + u.h * 1.1 + lvl(u.x) * 2; }
  Core.aiRound = function (team, rd, r, base) {                  // 한 라운드 장보기
    var gold = Core.income(team, base), rolls = 0, shop = Core.rollShop(r, rd), i, guard = 0;
    while (gold >= COST && guard++ < 40) {
      var done = false;
      shop.sort(function (p, q) { return (U[q].a + U[q].h + U[q].t) - (U[p].a + U[p].h + U[p].t); });
      for (i = 0; i < shop.length && !done; i++) {
        var id = shop[i], same = team.filter(function (u) { return u.id === id && lvl(u.x) < 3; })[0];
        if (same) { Core.merge(same, mk(id)); shop.splice(i, 1); gold -= COST; done = true; }
        else if (team.length < SLOTS) { var nu = mk(id); team.push(nu); Core.onBuy(team, nu, r); shop.splice(i, 1); gold -= COST; done = true; }
      }
      if (done) continue;
      if (team.length >= SLOTS && rd >= 4 && shop.length) {        // 자리가 꽉 찼으면 가장 약한 친구를 더 센 단계 친구로 바꾼다
        var weak = team.slice().sort(function (p, q) { return power(p) - power(q); })[0], cand = shop.filter(function (s2) { return U[s2].t > U[weak.id].t && lvl(weak.x) === 1 && U[s2].a + U[s2].h > weak.a + weak.h; })[0];
        if (cand) { gold += lvl(weak.x); team.splice(team.indexOf(weak), 1); team.push(mk(cand)); shop.splice(shop.indexOf(cand), 1); gold -= COST; continue; }
      }
      if (!team.length) break;
      if (rd >= 2 && r() < 0.55) { var best = team.slice().sort(function (p, q) { return power(q) - power(p); })[0]; best.a++; best.h++; gold -= COST; continue; }
      if (gold >= COST + 1 && rolls < 2) { gold -= 1; rolls++; shop = Core.rollShop(r, rd); continue; }
      var any = team[Math.floor(r() * team.length)]; any.a++; any.h++; gold -= COST;
    }
    team.sort(function (p, q) { return (q.h * 1.3 + q.a) - (p.h * 1.3 + p.a); });     // 튼튼한 친구를 앞으로
    Core.endTurn(team);
  };
  Core.aiTeam = function (seed, round, r0) {
    var r = r0 || Core._rng(seed), team = [];
    for (var rd = 1; rd <= round; rd++) Core.aiRound(team, rd, r, Core.aiGold(rd));
    return team;
  };
  /* 상대가 라운드마다 쓰는 골드 — 처음엔 적게 줘서 첫 판들이 너무 어렵지 않게 한다 (나는 늘 10골드) */
  Core.aiGold = function (rd) { return AI_GOLD[Math.min(rd, AI_GOLD.length) - 1]; };
  Core.SLOTS = SLOTS; Core.GOLD = GOLD; Core.COST = COST; Core.WINS = WINS; Core.HEARTS = HEARTS;
  if (typeof module !== 'undefined' && module.exports) { module.exports = Core; return; }

  /* ================= 화면 ================= */
  var PLT = window.PLT, ARC = window.ARC, E = window.ARCE, A = window.PLT_ARCADE, $ = PLT.$, $$ = PLT.$$, esc = PLT.esc;
  Core._rng = ARC.rng;
  var run, s, chal = ARC.readChallenge(), play = null;
  if (chal && chal.g !== 'squad') chal = null;

  function start() {
    run = ARC.startRun('squad', 'normal', chal ? chal.s : undefined);
    s = { r: ARC.rng(run.seed), round: 1, wins: 0, hearts: HEARTS, gold: GOLD, team: [null, null, null, null, null], shop: [], snack: true, sel: null, phase: 'shop', over: false, draws: 0, bought: 0 };
    s.shop = Core.rollShop(s.r, 1); $('#sqOverlay').innerHTML = ''; paint(); E.sfx.tap();
  }
  function hud() {
    $('#sqGold').textContent = s.gold; $('#sqInfo').textContent = '라운드 ' + s.round + ' · ' + s.wins + '승 / ' + WINS + '승';
    $('#sqHearts').innerHTML = [0, 1, 2].map(function (i) { return '<i class="' + (i < s.hearts ? 'on' : '') + '">♥</i>'; }).join('');
  }
  function card(u, attr, cls) {
    if (!u) return '<button type="button" class="sq-card is-empty ' + (cls || '') + '" ' + attr + ' aria-label="빈자리"><span class="sq-plus">+</span></button>';
    var L = u.L || lvl(u.x || 0);
    return '<button type="button" class="sq-card ' + (cls || '') + '" ' + attr + ' aria-label="' + NAME[u.id] + ' 공격 ' + u.a + ' 체력 ' + u.h + '"><img src="' + ARC.img(u.id, true) + '" alt=""' + (u.mini ? ' class="is-mini"' : '') + '><b class="sq-lv">' + (u.mini ? '꼬마' : 'Lv.' + L) + '</b><span class="sq-st"><i class="sq-a">' + u.a + '</i><i class="sq-h">' + Math.max(0, u.h) + '</i></span></button>';
  }
  function describe() {
    var sel = s.sel, u, L;
    if (!sel) return s.team.some(Boolean) ? '친구를 누르면 능력이 보여요. 자리를 바꾸려면 친구를 누르고 옮길 자리를 눌러요.' : '진열대에서 친구를 고르고 내 팀의 빈자리를 눌러요. 왼쪽이 맨 앞이에요.';
    if (sel.from === 'snack') return '<b>캡슐 젤리</b> · 3골드 — 먹일 친구를 눌러요. 공격 +1, 체력 +1.';
    if (sel.from === 'shop') { u = mk(s.shop[sel.i]); return '<b>' + NAME[u.id] + '</b> · 3골드 · 공격 ' + u.a + ' 체력 ' + u.h + '<br>' + U[u.id].txt(1) + '<br><small>빈자리에 놓거나, 같은 친구 위에 겹쳐요.</small>'; }
    u = s.team[sel.i]; L = lvl(u.x);
    return '<b>' + NAME[u.id] + ' Lv.' + L + '</b> · 공격 ' + u.a + ' 체력 ' + u.h + (L < 3 ? ' · 다음 레벨까지 ' + ((L === 1 ? 2 : 5) - u.x) + '번' : ' · 최고 레벨') + '<br>' + U[u.id].txt(L);
  }
  function paint() {
    hud();
    if (s.phase !== 'shop') return;
    var sel = s.sel;
    $('#sqStage').innerHTML =
      '<div class="sq-lab">내 팀 <small>← 맨 앞</small></div><div class="sq-row">' + s.team.map(function (u, i) { return card(u, 'data-slot="' + i + '"', (sel && sel.from === 'team' && sel.i === i ? 'is-sel' : '') + (target(u, i) ? ' is-target' : '')); }).join('') + '</div>' +
      '<div class="sq-info" id="sqDesc">' + describe() + '</div>' +
      '<div class="sq-lab">진열대 <small>친구 3골드 · 젤리 3골드</small></div><div class="sq-row sq-row--shop">' + s.shop.map(function (id, i) { return card(mk(id), 'data-shop="' + i + '"', sel && sel.from === 'shop' && sel.i === i ? 'is-sel' : ''); }).join('') +
      (s.snack ? '<button type="button" class="sq-card sq-card--snack ' + (sel && sel.from === 'snack' ? 'is-sel' : '') + '" data-snack="1" aria-label="캡슐 젤리"><span class="sq-jelly"></span><b class="sq-lv">젤리</b><span class="sq-st"><i class="sq-a">+1</i><i class="sq-h">+1</i></span></button>' : '') + '</div>' +
      '<div class="arc-ctrl sq-ctrl"><button class="btn btn--ghost" type="button" id="sqRoll"' + (s.gold < 1 ? ' disabled' : '') + '>진열 바꾸기 1</button>' +
      (sel && sel.from === 'team' ? '<button class="btn btn--ghost" type="button" id="sqSell">팔기 +' + lvl(s.team[sel.i].x) + '</button>' : '') +
      '<button class="btn btn--primary" type="button" id="sqFight"' + (s.team.some(Boolean) ? '' : ' disabled') + '>전투 시작</button></div>';
    $$('[data-shop]').forEach(function (b) { b.addEventListener('click', function () { var i = +b.getAttribute('data-shop'); s.sel = s.sel && s.sel.from === 'shop' && s.sel.i === i ? null : { from: 'shop', i: i }; E.sfx.pick(); paint(); }); });
    $$('[data-snack]').forEach(function (b) { b.addEventListener('click', function () { s.sel = s.sel && s.sel.from === 'snack' ? null : { from: 'snack' }; E.sfx.pick(); paint(); }); });
    $$('[data-slot]').forEach(function (b) { b.addEventListener('click', function () { slot(+b.getAttribute('data-slot')); }); });
    $('#sqRoll').addEventListener('click', function () { if (s.gold < 1) return; s.gold--; s.shop = Core.rollShop(s.r, s.round); s.snack = true; s.sel = null; E.sfx.drop(); paint(); });
    if ($('#sqSell')) $('#sqSell').addEventListener('click', function () { var u = s.team[s.sel.i]; s.gold += lvl(u.x); s.team[s.sel.i] = null; s.sel = null; E.sfx.pick(); paint(); });
    $('#sqFight').addEventListener('click', fight);
  }
  function target(u, i) {                                        // 지금 고른 것을 놓을 수 있는 자리인가
    var sel = s.sel; if (!sel) return false;
    if (sel.from === 'shop') return !u || (u.id === s.shop[sel.i] && lvl(u.x) < 3);
    if (sel.from === 'snack') return !!u;
    return i !== sel.i;
  }
  function need(n) { if (s.gold >= n) return true; PLT.toast('골드가 모자라요. 친구를 팔거나 전투를 시작해요.'); E.sfx.bad(); return false; }
  function slot(i) {
    var sel = s.sel, u = s.team[i];
    if (!sel) { if (u) { s.sel = { from: 'team', i: i }; E.sfx.pick(); paint(); } return; }
    if (sel.from === 'shop') {
      var id = s.shop[sel.i];
      if (!u) { if (!need(COST)) return; var nu = mk(id); s.team[i] = nu; var buff = Core.onBuy(s.team, nu, s.r); if (buff) PLT.toast('스타가 ' + NAME[buff.id] + '에게 힘을 줬어요.'); }
      else if (u.id === id && lvl(u.x) < 3) { if (!need(COST)) return; var before = lvl(u.x); Core.merge(u, mk(id)); if (lvl(u.x) > before) { PLT.toast(NAME[id] + ' Lv.' + lvl(u.x) + '! 능력이 세졌어요.'); E.sfx.level(); } }
      else { PLT.toast(u.id === id ? '이미 최고 레벨이에요.' : '빈자리나 같은 친구 위에 놓아요. 자리가 없으면 먼저 팔아요.'); return; }
      s.gold -= COST; s.shop.splice(sel.i, 1); s.sel = null; s.bought++; E.sfx.place(); E.haptic(6); return paint();
    }
    if (sel.from === 'snack') { if (!u) return; if (!need(COST)) return; s.gold -= COST; u.a++; u.h++; s.snack = false; s.sel = null; E.sfx.star(); return paint(); }
    if (sel.i === i) { s.sel = null; return paint(); }
    var src = s.team[sel.i];
    if (u && u.id === src.id && lvl(u.x) < 3 && lvl(src.x) < 3) { var b4 = lvl(u.x); Core.merge(u, src); u.x = Math.min(5, u.x); s.team[sel.i] = null; if (lvl(u.x) > b4) { PLT.toast(NAME[u.id] + ' Lv.' + lvl(u.x) + '!'); E.sfx.level(); } }
    else { s.team[i] = src; s.team[sel.i] = u; }
    s.sel = null; E.sfx.place(); paint();
  }

  /* ---------- 전투 보여 주기 ---------- */
  function fight() {
    if (s.phase !== 'shop' || !s.team.some(Boolean)) return;
    s.sel = null; Core.endTurn(s.team);
    var foeSeed = (run.seed ^ (s.round * 2654435761)) >>> 0, fr = ARC.rng(foeSeed), foe = Core.aiTeam(foeSeed, s.round, fr);
    var host = A.friends[Math.floor(fr() * A.friends.length)].name, out = Core.fight(s.team, foe, ARC.rng(foeSeed ^ 0x9e3779b9), true);
    s.phase = 'battle'; play = { f: out.frames, i: 0, fast: false, res: out.result, host: host, prev: null };
    $('#sqStage').innerHTML = '<div class="sq-lab">상대 팀 <small>타운 친구 ' + esc(host) + '의 연습 팀 · ← 맨 앞</small></div><div class="sq-row sq-row--foe" id="sqFoe"></div><div class="sq-cap" id="sqCap"></div><div class="sq-row" id="sqMine"></div><div class="sq-lab">내 팀 <small>← 맨 앞</small></div>' +
      '<div class="arc-ctrl sq-ctrl"><button class="btn btn--ghost" type="button" id="sqFast">빨리 보기</button><button class="btn btn--ink" type="button" id="sqSkip">결과 보기</button></div>';
    $('#sqFast').addEventListener('click', function () { play.fast = !play.fast; this.setAttribute('aria-pressed', play.fast); });
    $('#sqSkip').addEventListener('click', function () { if (play.ended) return; play.i = play.f.length - 1; clearTimeout(play.t); step(); });
    E.sfx.level(); step();
  }
  function step() {
    var f = play.f[play.i], prev = play.prev || {};
    function row(list) { var h = ''; for (var i = 0; i < SLOTS; i++) { var u = list[i], cls = ''; if (u) { var was = prev[u.uid]; if (f.kind === 'attack' && i === 0) cls = 'is-atk'; else if (was != null && u.h < was) cls = 'is-hit'; else if (was == null && play.i > 0) cls = 'is-new'; } h += card(u, 'tabindex="-1"', cls + (u ? '' : ' is-gone')); } return h; }
    $('#sqFoe').innerHTML = row(f.B); $('#sqMine').innerHTML = row(f.A); $('#sqCap').textContent = f.text;
    if (f.kind === 'attack') E.sfx.crack(); else if (f.kind === 'skill') E.sfx.star();
    play.prev = {}; f.A.concat(f.B).forEach(function (u) { play.prev[u.uid] = u.h; });
    if (play.i >= play.f.length - 1) { if (play.ended) return; play.ended = true; return setTimeout(after, play.fast ? 300 : 700); }   // 결과는 한 번만 센다
    play.i++; play.t = setTimeout(step, (play.fast ? 130 : 430) * (f.kind === 'after' && !f.text ? 0.5 : 1));
  }
  function after() {
    if (s.phase !== 'battle' || play.counted) return; play.counted = true;
    var res = play.res;
    if (res === 'win') { s.wins++; E.sfx.win(); } else if (res === 'lose') { s.hearts--; E.sfx.over(); E.haptic([30, 50, 30]); } else s.draws++;
    hud();
    var end = s.wins >= WINS || s.hearts <= 0 || s.round >= 14;
    $('#sqOverlay').innerHTML = '<div class="arc-overlay"><div><img src="' + ARC.img('gachabot') + '" alt=""><h2>' + (res === 'win' ? '이겼어요!' : res === 'lose' ? '졌어요' : '비겼어요') + '</h2><p class="t-small">' + s.wins + '승 · 남은 하트 ' + s.hearts + (res === 'draw' ? ' · 비기면 하트는 그대로예요' : '') + '</p><div class="row mt-m" style="justify-content:center"><button class="btn btn--primary" type="button" id="sqNext">' + (end ? '결과 보기' : '다음 라운드') + '</button></div></div></div>';
    $('#sqNext').addEventListener('click', function () {
      $('#sqOverlay').innerHTML = '';
      if (end) return finish();
      s.round++; s.gold = Core.income(s.team, GOLD); s.shop = Core.rollShop(s.r, s.round); s.snack = true; s.phase = 'shop';
      if (s.round === 3 || s.round === 5) PLT.toast('새 친구들이 진열대에 나오기 시작해요.');
      paint();
    });
  }
  function finish() {
    if (s.over) return; s.over = true;
    var champ = s.wins >= WINS, sc = s.wins * 100 + Math.max(0, s.hearts) * 50 + (champ ? 300 : 0), wins = s.wins, rounds = s.round;
    var res = { score: sc, meta: { wins: wins, rounds: rounds, champ: champ ? 1 : 0, hearts: s.hearts } };
    if (chal) res.challenge = { n: chal.n, score: chal.sc };
    var out = ARC.finishRun(run, res);
    $('#sqBest').textContent = ARC.me().bests.squad ? PLT.num(ARC.me().bests.squad.score) : 0;
    ARC.showResult(out, {
      friend: 'gachabot', tag: champ ? '우승!' : '', sub: '캡슐 대전 · ' + wins + '승 · ' + rounds + '라운드' + (out.prevBest ? ' · 이전 최고 ' + PLT.num(out.prevBest) : ''),
      onRetry: again,
      onChallenge: function () { ARC.share('캡슐 대전', A.share.squad.replace('{score}', PLT.num(sc)), ARC.challengeLink(run, sc)); },
      onSave: function () { ARC.saveCard({ color: 'blue', title: '캡슐 대전', big: PLT.num(sc), sub: (champ ? '우승!  ' : '') + wins + '승 · ' + rounds + '라운드', who: ARC.nick(), friend: 'gachabot', lines: ['오락실 Lv.' + ARC.level(ARC.me().xp).level, ARC.day()] }, 'playtion-squad.png'); },
      onClose: function () { $('#sqOverlay').innerHTML = '<div class="arc-overlay"><div><img src="' + ARC.img('gachabot') + '" alt=""><h2>' + PLT.num(sc) + '점</h2><p class="t-small">새 팀을 짜 볼까요?</p><div class="row mt-m" style="justify-content:center"><button class="btn btn--primary" type="button" id="sqAgain">한 판 더</button><a class="btn btn--ghost" href="' + PLT.url('arcade/') + '">오락실로</a></div></div></div>'; $('#sqAgain').addEventListener('click', again); }
    });
  }
  function again() { chal = null; $('#sqChal').innerHTML = ''; if (play) clearTimeout(play.t); start(); }
  function help() {
    PLT.modal({
      title: '캡슐 대전', body: '<ul class="arc-help t-small"><li>라운드마다 10골드로 팀을 꾸려요. 친구 3골드, 캡슐 젤리 3골드(공격 +1 · 체력 +1), 진열 바꾸기 1골드. 남은 골드는 다음 라운드로 넘어가지 않아요.</li><li>카드 아래 <b class="sq-a" style="position:static;display:inline-grid">3</b> 은 공격, <b class="sq-h" style="position:static;display:inline-grid">4</b> 는 체력이에요.</li><li>같은 친구를 겹치면 공격·체력이 오르고, 2번 겹치면 Lv.2, 5번이면 Lv.3 이 돼서 능력이 세져요.</li><li>전투는 자동이에요. 맨 앞(왼쪽)끼리 동시에 때리고, 쓰러지면 뒤 친구가 앞으로 와요. 누구를 앞에 세우느냐가 중요해요.</li><li>6승이면 우승, 하트 세 개를 다 잃으면 끝나요. 3라운드와 5라운드에 더 센 친구들이 나와요.</li><li>상대는 타운 친구들의 연습 팀이에요. 실제 회원이 아니에요.</li></ul><div class="sq-dex">' + IDS.map(function (id) { return '<div><img src="' + ARC.img(id, true) + '" alt=""><span><b>' + NAME[id] + '</b> <small>공격 ' + U[id].a + ' · 체력 ' + U[id].h + ' · ' + (U[id].t === 1 ? '처음부터' : U[id].t === 2 ? '3라운드부터' : '5라운드부터') + '</small><br>' + U[id].txt(1) + '</span></div>'; }).join('') + '</div>'
    });
  }

  ARC.ready.then(function (p) {
    ARC.nav('');
    E.chrome({ title: '캡슐 대전', friend: 'gachabot', onHelp: help });
    $('#sqBest').textContent = p.bests.squad ? PLT.num(p.bests.squad.score) : 0;
    if (chal) $('#sqChal').innerHTML = '<div class="arc-chal">' + ARC.avatar('gachabot', '', 34) + '<span><b>' + esc(chal.n) + '</b> 님의 도전장 · ' + PLT.num(chal.sc) + '점<br><small class="t-micro">같은 진열대, 같은 상대예요. 더 높은 점수를 내면 이겨요.</small></span></div>';
    $('#sqRestart').addEventListener('click', again);
    E.toStage(); start();
  });
})();
