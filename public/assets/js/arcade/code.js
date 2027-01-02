/* =====================================================================
   PLAYTION ARCADE — 오늘의 캡슐 암호 (code.js) · 두리
   두리가 숨긴 캡슐 다섯 개의 색과 순서를 여섯 번 안에 맞힌다.
   · 한 줄을 내면 칸마다 알려 준다: 자리까지 맞음 / 색은 있는데 자리가 다름 / 그 색 없음.
   · 오늘의 암호는 매일 05:00 에 바뀌고 모두에게 같다. 한 번만 풀 수 있고 연속 기록이 쌓인다.
   · 연습은 몇 번이든 할 수 있다.
   · 점수 = (7 − 쓴 횟수) × 100. 결과는 색 없이 네모 무늬로만 공유해서 정답이 새지 않는다.
   오늘의 진행 상황은 오락실 프로필(ARC.me().code)에 저장된다.
   ===================================================================== */
(function () {
  'use strict';
  var PLT = window.PLT, ARC = window.ARC, E = window.ARCE, A = window.PLT_ARCADE, $ = PLT.$, $$ = PLT.$$, esc = PLT.esc;
  var N = 5, TRIES = 6;
  var CAPS = [
    { c: '#F2242B', s: '●', n: '빨강' }, { c: '#063BCC', s: '▲', n: '파랑' }, { c: '#FFD51C', s: '■', n: '노랑', dark: 1 },
    { c: '#0E9F6E', s: '★', n: '초록' }, { c: '#FF8A3D', s: '◆', n: '주황', dark: 1 }, { c: '#8B5CF6', s: '♥', n: '보라' }
  ];
  var SQ = { g: '🟩', y: '🟨', x: '⬛' }, ICON = { g: '✓', y: '↔', x: '×' }, WORD = { g: '자리까지 맞음', y: '자리가 다름', x: '없는 색' };
  var mode = 'daily', run, st, busy = false, chal = ARC.readChallenge();
  if (chal && (chal.g !== 'code' || chal.m !== 'practice')) chal = null;

  function makeCode(seed) { var r = ARC.rng(seed >>> 0), out = []; for (var i = 0; i < N; i++) out.push(Math.floor(r() * CAPS.length)); return out; }
  /* 한 줄 채점 — 같은 색이 여러 개일 때는 자리까지 맞은 것부터 센다 */
  function judge(guess, code) {
    var m = [], left = {}, i;
    for (i = 0; i < N; i++) { if (guess[i] === code[i]) m[i] = 'g'; else left[code[i]] = (left[code[i]] || 0) + 1; }
    for (i = 0; i < N; i++) { if (m[i]) continue; if (left[guess[i]] > 0) { m[i] = 'y'; left[guess[i]]--; } else m[i] = 'x'; }
    return m.join('');
  }
  function daily() { var p = ARC.me(); if (!p.code || typeof p.code !== 'object') p.code = { day: '', rows: [], done: false, win: false, streak: 0, best: 0, lastWin: '', plays: 0, wins: 0 }; return p.code; }

  function start(m) {
    mode = m || mode; busy = false;
    var d = daily(), day = ARC.day();
    if (mode === 'daily') {
      if (d.day !== day) { d.day = day; d.rows = []; d.done = false; d.win = false; ARC.save(); }
      run = ARC.startRun('code', 'daily');
      st = { code: makeCode(run.seed), rows: d.rows.map(function (r) { return r.slice(); }), done: d.done, win: d.win };
    } else {
      run = ARC.startRun('code', 'practice', chal ? chal.s : undefined);
      st = { code: makeCode(run.seed), rows: [], done: false, win: false };
    }
    st.marks = st.rows.map(function (r) { return judge(r, st.code); });
    st.cur = []; for (var i = 0; i < N; i++) st.cur.push(null);
    st.fresh = -1; modes(); paint();
  }

  /* ---------- 화면 ---------- */
  function cap(i, cls) { var c = CAPS[i]; return '<span class="code-cap ' + (cls || '') + (c.dark ? ' is-dark' : '') + '" style="background:' + c.c + '" aria-label="' + c.n + '">' + c.s + '</span>'; }
  function known() {                                            // 색마다 지금까지 알아낸 것 (팔레트에 표시)
    var k = {}; st.rows.forEach(function (r, ri) { r.forEach(function (v, i) { var m = st.marks[ri][i], rank = { x: 1, y: 2, g: 3 }; if (!k[v] || rank[m] > rank[k[v]]) k[v] = m; }); });
    return k;
  }
  function paint() {
    var html = '', i, r;
    for (r = 0; r < TRIES; r++) {
      html += '<div class="code-row' + (r === st.rows.length && !st.done ? ' is-cur' : '') + (r === st.fresh ? ' is-fresh' : '') + '" role="group" aria-label="' + (r + 1) + '번째 줄">';
      for (i = 0; i < N; i++) {
        if (r < st.rows.length) { var m = st.marks[r][i]; html += '<span class="code-cell">' + cap(st.rows[r][i]) + '<i class="code-mark is-' + m + '" style="animation-delay:' + (r === st.fresh ? i * 0.16 : 0) + 's" title="' + WORD[m] + '">' + ICON[m] + '</i></span>'; }
        else if (r === st.rows.length && !st.done) html += '<button type="button" class="code-cell code-cell--in' + (st.cur[i] == null && st.cur.indexOf(null) === i ? ' is-next' : '') + '" data-pos="' + i + '" aria-label="' + (i + 1) + '번째 칸' + (st.cur[i] != null ? ' ' + CAPS[st.cur[i]].n : ' 비어 있음') + '">' + (st.cur[i] != null ? cap(st.cur[i]) : '<span class="code-cap code-cap--empty"></span>') + '<i class="code-mark"></i></button>';
        else html += '<span class="code-cell"><span class="code-cap code-cap--empty"></span><i class="code-mark"></i></span>';
      }
      html += '</div>';
    }
    $('#cdBoard').innerHTML = html;
    var k = known(), full = st.cur.indexOf(null) < 0;
    $('#cdKeys').innerHTML = st.done ? '' : '<div class="code-pal">' + CAPS.map(function (c, ci) { return '<button type="button" class="code-key' + (k[ci] ? ' is-' + k[ci] : '') + '" data-cap="' + ci + '" aria-label="' + c.n + (k[ci] ? ' · ' + WORD[k[ci]] : '') + '">' + cap(ci) + (k[ci] ? '<i>' + ICON[k[ci]] + '</i>' : '') + '</button>'; }).join('') + '</div>' +
      '<div class="arc-ctrl"><button class="btn btn--ghost" type="button" id="cdDel">지우기</button><button class="btn btn--primary" type="button" id="cdGo"' + (full ? '' : ' disabled') + '>이 줄 내기</button></div>';
    var d = daily(), left = TRIES - st.rows.length;
    $('#cdLeft').textContent = st.done ? (st.win ? st.rows.length + '번' : '–') : left;
    $('#cdLab').textContent = st.done ? (st.win ? '맞힌 횟수' : '다음 기회에') : '남은 기회';
    $('#cdInfo').textContent = mode === 'daily' ? '오늘의 암호 #' + ARC.dayNo() : '연습';
    $('#cdStreak').textContent = d.streak || 0;
    $('#cdMsg').innerHTML = st.done
      ? (mode === 'daily' ? '<b>' + (st.win ? '오늘의 암호를 풀었어요.' : '오늘은 여기까지예요.') + '</b> 새 암호는 ' + ARC.untilReset() + ' 뒤에 나와요. <button type="button" class="btn btn--ghost btn--s" id="cdShare">결과 공유</button> <button type="button" class="btn btn--ink btn--s" id="cdPrac">연습하기</button>' + (st.win ? '' : answer())
        : (st.win ? '<b>맞혔어요!</b> ' : '<b>아쉬워요.</b> ' + answer() + ' ') + '<button type="button" class="btn btn--ink btn--s" id="cdPrac">연습 한 판 더</button>')
      : (st.rows.length ? '✓ 자리까지 맞음 · ↔ 색은 있는데 자리가 다름 · × 그 색 없음' : '캡슐 색을 눌러 다섯 칸을 채우고 내 보세요. 같은 색이 여러 번 나올 수도 있어요.');
    $$('[data-cap]').forEach(function (b) { b.addEventListener('click', function () { put(+b.getAttribute('data-cap')); }); });
    $$('[data-pos]').forEach(function (b) { b.addEventListener('click', function () { var i = +b.getAttribute('data-pos'); if (st.cur[i] != null) { st.cur[i] = null; E.sfx.pick(); paint(); } }); });
    if ($('#cdDel')) $('#cdDel').addEventListener('click', del);
    if ($('#cdGo')) $('#cdGo').addEventListener('click', submit);
    if ($('#cdShare')) $('#cdShare').addEventListener('click', share);
    if ($('#cdPrac')) $('#cdPrac').addEventListener('click', function () { chal = null; $('#cdChal').innerHTML = ''; start('practice'); });
    st.fresh = -1;
  }
  function answer() { return '<span class="code-ans">정답 ' + st.code.map(function (v) { return cap(v, 'code-cap--s'); }).join('') + '</span>'; }
  function modes() {
    $('#cdModes').innerHTML = '<button type="button" class="chip" data-mode="daily" aria-pressed="' + (mode === 'daily') + '">오늘의 암호 #' + ARC.dayNo() + '</button><button type="button" class="chip" data-mode="practice" aria-pressed="' + (mode === 'practice') + '">연습</button>';
    $$('[data-mode]', $('#cdModes')).forEach(function (b) { b.addEventListener('click', function () { chal = null; $('#cdChal').innerHTML = ''; start(b.getAttribute('data-mode')); }); });
  }

  /* ---------- 입력 ---------- */
  function put(ci) { if (st.done || busy) return; var i = st.cur.indexOf(null); if (i < 0) return; st.cur[i] = ci; E.sfx.place(); E.haptic(5); paint(); }
  function del() { if (st.done || busy) return; for (var i = N - 1; i >= 0; i--) if (st.cur[i] != null) { st.cur[i] = null; E.sfx.pick(); paint(); return; } }
  function submit() {
    if (st.done || busy || st.cur.indexOf(null) >= 0) return;
    var g = st.cur.slice(), m = judge(g, st.code);
    st.rows.push(g); st.marks.push(m); st.fresh = st.rows.length - 1;
    st.cur = st.cur.map(function () { return null; });
    var win = m === 'ggggg', end = win || st.rows.length >= TRIES;
    if (mode === 'daily') { var d = daily(); d.rows = st.rows.map(function (r) { return r.slice(); }); ARC.save(); }
    busy = true; paint(); E.sfx.tap();
    setTimeout(function () {
      busy = false;
      if (win) E.sfx.win(); else if (end) E.sfx.over(); else E.sfx[m.indexOf('g') >= 0 ? 'star' : 'pick']();
      if (end) finish(win);
    }, N * 160 + 260);
  }
  function grid() { return st.marks.map(function (m) { return m.split('').map(function (c) { return SQ[c]; }).join(''); }).join('\n'); }
  function share() {
    var head = mode === 'daily' ? '플레이션 캡슐 암호 #' + ARC.dayNo() + ' ' + (st.win ? st.rows.length : 'X') + '/' + TRIES : '플레이션 캡슐 암호 연습 ' + (st.win ? st.rows.length : 'X') + '/' + TRIES;
    var site = (PLT.S.siteUrl || location.origin).replace(/\/$/, '');
    ARC.share('오늘의 캡슐 암호', head + '\n' + grid(), mode === 'daily' ? site + '/arcade/code' : ARC.challengeLink(run, score()));
  }
  function score() { return st.win ? (TRIES + 1 - st.rows.length) * 100 : 0; }
  function finish(win) {
    st.done = true; st.win = win;
    var d = daily(), tries = st.rows.length, sc = score();
    if (mode === 'daily') {
      d.done = true; d.win = win; d.plays = (d.plays || 0) + 1;
      if (win) { d.wins = (d.wins || 0) + 1; d.streak = d.lastWin === ARC.yesterday() ? (d.streak || 0) + 1 : 1; d.lastWin = ARC.day(); d.best = Math.max(d.best || 0, d.streak); } else d.streak = 0;
    }
    var res = { score: sc, meta: { tries: tries, win: win ? 1 : 0, daily: mode === 'daily' ? 1 : 0, solved: win ? TRIES + 1 - tries : 0, streak: d.streak || 0 } };
    if (chal) res.challenge = { n: chal.n, score: chal.sc };
    var out = ARC.finishRun(run, res);
    ARC.save(); paint();
    ARC.showResult(out, {
      friend: 'goblin', big: win ? tries + '번 만에' : '못 풀었어요', tag: win ? (tries <= 2 ? '두리도 놀랐어요' : tries <= 4 ? '암호 해독!' : '아슬아슬') : '',
      sub: (mode === 'daily' ? '오늘의 캡슐 암호 #' + ARC.dayNo() + (win && d.streak > 1 ? ' · ' + d.streak + '일 연속' : '') : '캡슐 암호 연습') + ' · ' + PLT.num(sc) + '점',
      retryLabel: mode === 'daily' ? '연습 한 판' : '한 판 더', challengeLabel: mode === 'daily' ? '결과 공유' : '같은 암호로 도전장',
      onRetry: function () { chal = null; $('#cdChal').innerHTML = ''; start('practice'); }, onChallenge: share,
      onSave: function () { ARC.saveCard({ color: 'yellow', title: mode === 'daily' ? '오늘의 캡슐 암호 #' + ARC.dayNo() : '캡슐 암호', big: win ? tries + '/' + TRIES : 'X/' + TRIES, sub: win ? tries + '번 만에 풀었어요' : '다음엔 꼭', who: ARC.nick(), friend: 'goblin', lines: ['오락실 Lv.' + ARC.level(ARC.me().xp).level, ARC.day()] }, 'playtion-code.png'); }
    });
  }
  function help() {
    PLT.modal({ title: '오늘의 캡슐 암호', body: '<ul class="arc-help t-small"><li>두리가 캡슐 다섯 개를 숨겼어요. 색과 순서를 여섯 번 안에 맞혀요. 색은 여섯 가지이고 같은 색이 여러 번 나올 수 있어요.</li><li>한 줄을 내면 칸마다 알려 줘요.<br><b class="code-mark is-g" style="position:static;display:inline-grid">✓</b> 색도 자리도 맞아요 &nbsp; <b class="code-mark is-y" style="position:static;display:inline-grid">↔</b> 색은 있는데 자리가 달라요 &nbsp; <b class="code-mark is-x" style="position:static;display:inline-grid">×</b> 그 색은 없어요</li><li><b>오늘의 암호</b>는 매일 아침 5시에 바뀌고 모두에게 같아요. 하루에 한 번만 풀 수 있고, 매일 풀면 연속 기록이 쌓여요.</li><li><b>연습</b>은 몇 번이든 할 수 있어요.</li><li>결과 공유는 색 없이 네모 무늬만 보내서 정답이 알려지지 않아요.</li><li>키보드: 숫자 1~6 으로 색, 백스페이스로 지우기, 엔터로 내기.</li></ul>' });
  }

  ARC.ready.then(function () {
    ARC.nav('');
    E.chrome({ title: '오늘의 캡슐 암호', friend: 'goblin', onHelp: help });
    E.toStage();
    if (chal) $('#cdChal').innerHTML = '<div class="arc-chal">' + ARC.avatar('goblin', '', 34) + '<span><b>' + esc(chal.n) + '</b> 님의 도전장 · ' + PLT.num(chal.sc) + '점<br><small class="t-micro">같은 암호예요. 더 적은 횟수로 풀면 이겨요.</small></span></div>';
    document.addEventListener('keydown', function (e) {
      if (document.querySelector('.modal') || !st || st.done) return;
      if (/^[1-6]$/.test(e.key)) put(+e.key - 1); else if (e.key === 'Backspace') { e.preventDefault(); del(); } else if (e.key === 'Enter') submit();
    });
    start(chal ? 'practice' : (PLT.param('m') === 'practice' ? 'practice' : 'daily'));
  });
})();
