/* =====================================================================
   PLAYTION ARCADE — 자리 잡기 (seat.js) · 다루
   게임파티룸에 온 친구들을 저마다 바라는 자리에 앉힌다. 모두 만족하면 다음 방.
   · 방은 다섯 개: 4자리 → 6 → 6 → 8 → 9자리. 앞줄은 TV 쪽, 왼쪽 끝은 창가, 오른쪽 끝은 문 옆.
   · 바람: 누구 옆 / 누구 옆은 싫어 / 누구 바로 뒤 / 같은 줄 · 다른 줄 / 앞줄 · 뒷줄 / 창가 · 문 옆.
   · 점수 = 방마다 100 × 방 번호 + 빨리 풀수록 붙는 시간 보너스.
   문제는 시드로 만든다: 먼저 자리를 정해 두고(정답), 그 자리에서 참인 말만 골라 바람으로 내건다.
   풀이 수를 세어(count) 답이 거의 하나가 될 때까지 바람을 더한다. 그래서 풀 수 없는 방은 나오지 않는다.
   ===================================================================== */
(function () {
  'use strict';
  var PLT = window.PLT, ARC = window.ARC, E = window.ARCE, A = window.PLT_ARCADE, $ = PLT.$, $$ = PLT.$$, esc = PLT.esc;
  var ROOMS = [{ r: 2, c: 2, max: 2 }, { r: 2, c: 3, max: 2 }, { r: 2, c: 3, max: 1 }, { r: 2, c: 4, max: 1 }, { r: 3, c: 3, max: 1 }];
  var W8 = { next: 5, behind: 4, window: 3, door: 3, front: 3, back: 3, samerow: 2, diffrow: 0.8, notnext: 0.8 };   // 바람이 뽑히는 비중 ('~는 싫어요'는 드물게)
  var run, s, timer, chal = ARC.readChallenge();
  if (chal && chal.g !== 'seat') chal = null;

  /* ---------- 규칙 ---------- */
  function holds(w, a, b, R, C) {
    var ra = Math.floor(a / C), ca = a % C, rb = b == null ? 0 : Math.floor(b / C), cb = b == null ? 0 : b % C;
    switch (w.t) {
      case 'next': return ra === rb && Math.abs(ca - cb) === 1;
      case 'notnext': return !(ra === rb && Math.abs(ca - cb) === 1);
      case 'behind': return ca === cb && ra === rb + 1;
      case 'samerow': return ra === rb;
      case 'diffrow': return ra !== rb;
      case 'front': return ra === 0;
      case 'back': return ra === R - 1;
      case 'window': return ca === 0;
      case 'door': return ca === C - 1;
    }
    return true;
  }
  function wishText(w) {
    var o = w.o ? ARC.friendName(w.o) : '', c = o ? o.charCodeAt(o.length - 1) : 0, rang = (c >= 0xAC00 && c <= 0xD7A3 && (c - 0xAC00) % 28) ? '이랑' : '랑';
    return { next: o + ' 옆자리에 앉을래요', notnext: o + ' 옆자리는 피할래요', behind: o + ' 바로 뒤에 앉을래요', samerow: o + rang + ' 같은 줄에 앉을래요', diffrow: o + rang + ' 다른 줄에 앉을래요', front: 'TV 바로 앞줄이 좋아요', back: '맨 뒷줄이 편해요', window: '창가 자리가 좋아요', door: '문 옆자리가 좋아요' }[w.t];
  }
  /* 풀이 수 세기 (cap 까지만) */
  function count(room, cap) {
    var R = room.r, C = room.c, gs = room.guests.slice().sort(function (x, y) { return room.wishes[y].length - room.wishes[x].length; }), seat = {}, used = [], n = 0;
    function ok(g) {
      for (var i = 0; i < gs.length; i++) { var h = gs[i]; if (seat[h] == null) continue; var ws = room.wishes[h]; for (var j = 0; j < ws.length; j++) { var w = ws[j]; if (w.o && seat[w.o] == null) continue; if (w.o !== g && h !== g) continue; if (!holds(w, seat[h], w.o ? seat[w.o] : null, R, C)) return false; } }
      return true;
    }
    (function rec(k) {
      if (n >= cap) return; if (k === gs.length) { n++; return; }
      var g = gs[k];
      for (var p = 0; p < R * C && n < cap; p++) { if (used[p]) continue; seat[g] = p; used[p] = true; if (ok(g)) rec(k + 1); used[p] = false; seat[g] = null; }
    })(0);
    return n;
  }
  function makeRoom(seed, idx) {
    var def = ROOMS[idx], R = def.r, C = def.c, n = R * C, r = ARC.rng(seed >>> 0), pool = A.friends.map(function (f) { return f.id; }), guests = [], sol = {}, i;
    for (i = 0; i < n; i++) guests.push(pool.splice(Math.floor(r() * pool.length), 1)[0]);
    var seats = guests.map(function (_, k) { return k; }); for (i = n - 1; i > 0; i--) { var j = Math.floor(r() * (i + 1)), t = seats[i]; seats[i] = seats[j]; seats[j] = t; }
    guests.forEach(function (g, k) { sol[g] = seats[k]; });
    var room = { r: R, c: C, guests: guests, sol: sol, wishes: {} };
    /* 정답에서 참인 말 모으기 */
    function truths(g) {
      var out = [];
      ['front', 'back', 'window', 'door'].forEach(function (t) { if ((t === 'front' || t === 'back') && R < 2) return; if (holds({ t: t }, sol[g], null, R, C)) out.push({ t: t }); });
      guests.forEach(function (o) { if (o === g) return; ['next', 'behind', 'samerow', 'diffrow', 'notnext'].forEach(function (t) { if (holds({ t: t }, sol[g], sol[o], R, C)) out.push({ t: t, o: o }); }); });
      return out;
    }
    function has(g, w) { return room.wishes[g].some(function (x) { return x.t === w.t && x.o === w.o; }); }
    function mirror(g, w) { return w.o && (w.t === 'next' || w.t === 'samerow' || w.t === 'diffrow' || w.t === 'notnext') && room.wishes[w.o] && room.wishes[w.o].some(function (x) { return x.t === w.t && x.o === g; }); }
    function pick(list) { var tot = 0, k; list.forEach(function (w) { tot += W8[w.t]; }); var v = r() * tot; for (k = 0; k < list.length; k++) { v -= W8[list[k].t]; if (v <= 0) return list[k]; } return list[list.length - 1]; }
    guests.forEach(function (g) { room.wishes[g] = []; });
    guests.forEach(function (g) { var c = truths(g).filter(function (w) { return !mirror(g, w); }); room.wishes[g].push(pick(c)); });
    /* 답이 거의 하나가 될 때까지 바람을 더한다 */
    var cur = count(room, 300), guard = 0;
    while (cur > def.max && guard++ < 30) {
      var cands = []; guests.forEach(function (g) { if (room.wishes[g].length >= 2) return; truths(g).forEach(function (w) { if (!has(g, w) && !mirror(g, w)) cands.push({ g: g, w: w, t: w.t }); }); });
      if (!cands.length) break;
      var best = null;
      for (i = 0; i < 12 && cands.length; i++) {                 // 비중대로 열두 개쯤 뽑아 보고, 답을 가장 많이 줄이는 바람을 고른다
        var c2 = pick(cands); cands.splice(cands.indexOf(c2), 1);
        room.wishes[c2.g].push(c2.w); var k2 = count(room, cur); room.wishes[c2.g].pop();
        if (!best || k2 < best.n) best = { c: c2, n: k2 };
      }
      room.wishes[best.c.g].push(best.c.w); cur = best.n;
    }
    room.solutions = cur; room.par = 15 + n * 10;
    return room;
  }

  /* ---------- 판 ---------- */
  function start() {
    run = ARC.startRun('seat', 'normal', chal ? chal.s : undefined);
    s = { idx: 0, score: 0, total: 0, hint: 1, moves: 0, rooms: 0, over: false };
    enter(0);
    clearInterval(timer); timer = setInterval(tick, 250);
    E.sfx.tap();
  }
  function enter(idx) {
    s.idx = idx; s.room = makeRoom((run.seed + idx * 104729) >>> 0, idx); s.seat = {}; s.sel = null; s.t0 = Date.now(); s.clear = false;
    $('#stOverlay').innerHTML = ''; paint();
  }
  function secs() { return Math.floor((Date.now() - s.t0) / 1000); }
  function tick() { if (!s || s.over || s.clear) return; $('#stTime').textContent = secs(); }
  function status(g) {                                           // 바람마다 ok · bad · wait
    var room = s.room, a = s.seat[g];
    return room.wishes[g].map(function (w) { if (a == null) return 'wait'; if (w.o && s.seat[w.o] == null) return 'wait'; return holds(w, a, w.o ? s.seat[w.o] : null, room.r, room.c) ? 'ok' : 'bad'; });
  }
  function mood(g) { var st = status(g); return st.indexOf('bad') >= 0 ? 'bad' : (st.indexOf('wait') >= 0 ? 'wait' : 'ok'); }
  function who(p) { for (var g in s.seat) if (s.seat[g] === p) return g; return null; }
  function place(g, p) {
    var other = who(p), from = s.seat[g];
    if (other && other !== g) { if (from != null) s.seat[other] = from; else delete s.seat[other]; }
    s.seat[g] = p; s.moves++; s.sel = null; E.sfx.place(); E.haptic(6);
    check();
  }
  function check() {
    var room = s.room, all = room.guests.every(function (g) { return s.seat[g] != null && mood(g) === 'ok'; });
    paint();
    if (!all) return;
    var t = secs(), pts = 100 * (s.idx + 1) + Math.max(0, room.par - t) * 3;
    s.clear = true; s.score += pts; s.total += t; s.rooms++; paint();
    E.sfx.win(); E.haptic([10, 40, 10]);
    $('#stScore').textContent = PLT.num(s.score);
    var last = s.idx >= ROOMS.length - 1;
    $('#stOverlay').innerHTML = '<div class="arc-overlay seat-clear"><div><img src="' + ARC.img('daruma') + '" alt=""><h2>모두 만족!</h2><p class="t-small">' + t + '초 · +' + PLT.num(pts) + '점</p><div class="row mt-m" style="justify-content:center"><button class="btn btn--primary" type="button" id="stNext">' + (last ? '결과 보기' : '다음 방으로') + '</button></div></div></div>';
    $('#stNext').addEventListener('click', function () { if (last) finish(); else { enter(s.idx + 1); E.sfx.level(); } });
  }
  function hint() {
    if (!s.hint || s.clear || s.over) return;
    var room = s.room, bad = room.guests.filter(function (g) { return s.seat[g] !== room.sol[g]; });
    if (!bad.length) return;
    s.hint--; place(bad[0], room.sol[bad[0]]); PLT.toast(ARC.friendName(bad[0]) + '의 자리를 다루가 알려 줬어요.');
  }

  /* ---------- 화면 ---------- */
  function face(g, size) { return '<img src="' + ARC.img(g, true) + '" alt="" width="' + size + '" height="' + size + '">'; }
  function paint() {
    var room = s.room, R = room.r, C = room.c, html = '', p, g;
    $('#stInfo').textContent = '방 ' + (s.idx + 1) + ' / ' + ROOMS.length;
    $('#stScore').textContent = PLT.num(s.score); $('#stTime').textContent = s.clear ? $('#stTime').textContent : secs();
    for (p = 0; p < R * C; p++) {
      g = who(p);
      html += '<button type="button" class="seat-chair' + (g ? ' is-' + mood(g) : '') + (g && s.sel === g ? ' is-sel' : '') + (s.sel && !g ? ' is-open' : '') + '" data-seat="' + p + '" aria-label="' + (Math.floor(p / C) + 1) + '번째 줄 ' + (p % C + 1) + '번 자리' + (g ? ' ' + ARC.friendName(g) : ' 빈자리') + '">' +
        (g ? face(g, 52) + '<b>' + esc(ARC.friendName(g)) + '</b><i class="seat-mood"></i>' : '<span class="seat-cushion"></span>') + '</button>';
    }
    var grid = $('#stGrid'); grid.style.setProperty('--c', C); grid.innerHTML = html; grid.className = 'seat-grid seat-grid--c' + C;
    var waiting = room.guests.filter(function (x) { return s.seat[x] == null; });
    $('#stTray').innerHTML = waiting.length ? '<span class="seat-tray__lab">기다리는 친구</span>' + waiting.map(function (x) { return '<button type="button" class="seat-guest' + (s.sel === x ? ' is-sel' : '') + '" data-g="' + x + '" aria-label="' + ARC.friendName(x) + '">' + face(x, 44) + '<b>' + esc(ARC.friendName(x)) + '</b></button>'; }).join('')
      : '<span class="seat-tray__lab">' + (s.clear ? '모두 만족했어요' : '모두 앉았어요. 찡그린 친구의 바람을 확인해 보세요') + '</span>';
    $('#stWishes').innerHTML = room.guests.map(function (x) {
      var st = status(x);
      return '<button type="button" class="seat-wish' + (s.sel === x ? ' is-sel' : '') + ' is-' + mood(x) + '" data-g="' + x + '">' + face(x, 34) + '<span><b>' + esc(ARC.friendName(x)) + '</b>' + room.wishes[x].map(function (w, i) { return '<em class="is-' + st[i] + '">' + (st[i] === 'ok' ? '✓ ' : st[i] === 'bad' ? '✗ ' : '') + esc(wishText(w)) + '</em>'; }).join('') + '</span></button>';
    }).join('');
    $('#stHint').textContent = '힌트 ' + s.hint; $('#stHint').disabled = !s.hint || s.clear;
    $$('[data-seat]').forEach(function (b) { b.addEventListener('click', function () { var pos = +b.getAttribute('data-seat'), occ = who(pos); if (s.clear) return; if (s.sel) { if (occ === s.sel) { s.sel = null; paint(); } else place(s.sel, pos); } else if (occ) { s.sel = occ; E.sfx.pick(); paint(); } }); });
    $$('[data-g]').forEach(function (b) { b.addEventListener('click', function () { if (s.clear) return; var x = b.getAttribute('data-g'); s.sel = s.sel === x ? null : x; E.sfx.pick(); paint(); }); });
  }
  function back() { if (!s.sel || s.seat[s.sel] == null || s.clear) return; delete s.seat[s.sel]; s.sel = null; E.sfx.pick(); paint(); }

  function finish() {
    if (s.over) return; s.over = true; clearInterval(timer);
    var sc = s.score, rooms = s.rooms, res = { score: sc, meta: { rooms: rooms, sec: s.total, moves: s.moves, hint: s.hint ? 0 : 1, all: rooms >= ROOMS.length ? 1 : 0 } };
    if (chal) res.challenge = { n: chal.n, score: chal.sc };
    var out = ARC.finishRun(run, res);
    $('#stBest').textContent = ARC.me().bests.seat ? PLT.num(ARC.me().bests.seat.score) : 0;
    ARC.showResult(out, {
      friend: 'daruma', tag: rooms >= ROOMS.length ? '다섯 방 모두 해결!' : '', sub: '자리 잡기 · 방 ' + rooms + '개 · ' + s.total + '초' + (out.prevBest ? ' · 이전 최고 ' + PLT.num(out.prevBest) : ''),
      onRetry: again,
      onChallenge: function () { ARC.share('자리 잡기', A.share.seat.replace('{score}', PLT.num(sc)), ARC.challengeLink(run, sc)); },
      onSave: function () { ARC.saveCard({ color: 'red', title: '자리 잡기', big: PLT.num(sc), sub: (out.isBest ? '새 기록!  ' : '') + '방 ' + rooms + '개 · ' + s.total + '초', who: ARC.nick(), friend: 'daruma', lines: ['오락실 Lv.' + ARC.level(ARC.me().xp).level, ARC.day()] }, 'playtion-seat.png'); },
      onClose: function () { $('#stOverlay').innerHTML = '<div class="arc-overlay"><div><img src="' + ARC.img('daruma') + '" alt=""><h2>' + PLT.num(sc) + '점</h2><p class="t-small">새 손님을 받을까요?</p><div class="row mt-m" style="justify-content:center"><button class="btn btn--primary" type="button" id="stAgain">한 판 더</button><a class="btn btn--ghost" href="' + PLT.url('arcade/') + '">오락실로</a></div></div></div>'; $('#stAgain').addEventListener('click', again); }
    });
  }
  function again() { chal = null; $('#stChal').innerHTML = ''; start(); }
  function help() {
    PLT.modal({ title: '자리 잡기', body: '<ul class="arc-help t-small"><li>게임파티룸에 친구들이 왔어요. 저마다 앉고 싶은 자리가 달라요. 모두 만족하게 앉혀 주세요.</li><li>친구를 누르고 자리를 누르면 앉아요. 이미 앉은 친구끼리는 자리가 바뀌어요. 아래 바람 목록을 눌러도 친구가 골라져요.</li><li>위쪽이 TV예요. 첫 줄이 <b>앞줄</b>, 마지막 줄이 <b>뒷줄</b>, 왼쪽 끝이 <b>창가</b>, 오른쪽 끝이 <b>문 옆</b>이에요.</li><li><b>옆자리</b>는 같은 줄에서 바로 붙은 자리, <b>바로 뒤</b>는 같은 칸의 다음 줄이에요.</li><li>방은 다섯 개예요. 방마다 100 × 방 번호 점에, 빨리 풀면 시간 보너스가 붙어요. 힌트는 한 판에 한 번이에요.</li></ul>' });
  }

  ARC.ready.then(function (p) {
    ARC.nav('');
    E.chrome({ title: '자리 잡기', friend: 'daruma', onHelp: help });
    $('#stBest').textContent = p.bests.seat ? PLT.num(p.bests.seat.score) : 0;
    if (chal) $('#stChal').innerHTML = '<div class="arc-chal">' + ARC.avatar('daruma', '', 34) + '<span><b>' + esc(chal.n) + '</b> 님의 도전장 · ' + PLT.num(chal.sc) + '점<br><small class="t-micro">같은 손님, 같은 방이에요. 더 빨리 앉히면 이겨요.</small></span></div>';
    $('#stHint').addEventListener('click', hint);
    $('#stQuit').addEventListener('click', function () { if (s.over) return again(); if (!s.rooms && !s.moves) return again(); finish(); });
    $('#stTray').addEventListener('click', function (e) { if (e.target === this || e.target.className === 'seat-tray__lab') back(); });
    E.toStage(); start();
  });
})();
