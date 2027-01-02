/* =====================================================================
   PLAYTION ARCADE — 가챠샵 키우기 (shop.js) · 복냥
   기계 한 대로 시작해 600대(건대 가챠뽑기샵 규모)를 채우는 방치형 게임.
   · 기계는 1초마다 '냥'을 벌고, 자리를 비운 동안에도 금고가 찰 때까지 쌓인다.
   · 다이얼을 누르면 바로 냥이 나온다. 4분마다 '단체 손님'을 받으면 20초 동안 크게 번다.
     단체 손님 한 번이 오락실의 '한 판'이다(XP·트로피·퀘스트는 여기서 계산).
   · 600대를 채우면 다음 지점을 열 수 있다. 가게 규모 = (지점 − 1) × 600 + 기계 대수.
   숫자는 모두 data/arcade.js 의 shop 에 있다. '냥'은 게임 안에서만 쓰는 점수다.
   진행 상황은 오락실 프로필(ARC.me().shop)에 함께 저장된다.
   ===================================================================== */
(function () {
  'use strict';
  var PLT = window.PLT, ARC = window.ARC, E = window.ARCE, A = window.PLT_ARCADE, $ = PLT.$, $$ = PLT.$$, esc = PLT.esc;
  var S = A.shop, LINES = S.lines, UPS = S.upgrades, TOTAL = LINES.length * S.cap;
  var COL = ['#FFD51C', '#F2242B', '#063BCC', '#0E9F6E', '#FF8A3D', '#111111', '#FFD51C', '#F2242B', '#063BCC', '#F2C400'];
  var st, buyN = 1, tab = 'lines', rush = null, run = null, lastTick = 0, lastTap = 0, dirty = true, muralKey = '';

  function fresh() { return { v: 1, coins: 0, earned: 0, lines: LINES.map(function () { return 0; }), up: { sign: 0, dial: 0, vault: 0, bot: 0 }, branch: 1, last: Date.now(), rushAt: 0, taps: 0 }; }

  /* ---------- 숫자 ---------- */
  function fmt(n) {
    n = Math.floor(n); if (n < 10000) return PLT.num(n);
    var u = [[1e16, '경'], [1e12, '조'], [1e8, '억'], [1e4, '만']];
    for (var i = 0; i < u.length; i++) if (n >= u[i][0]) { var v = n / u[i][0]; return (v >= 100 ? PLT.num(Math.floor(v)) : v >= 10 ? Math.floor(v * 10) / 10 : Math.floor(v * 100) / 100) + u[i][1]; }
    return PLT.num(n);
  }
  function fmtRate(n) { return n < 10 ? (Math.round(n * 10) / 10).toString() : fmt(n); }
  function fmtDur(sec) { sec = Math.round(sec); var h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60); return h ? h + '시간' + (m ? ' ' + m + '분' : '') : (m ? m + '분' : sec + '초'); }

  /* ---------- 계산 ---------- */
  function lineMul(n) { var m = 1; S.milestones.forEach(function (x) { if (n >= x) m *= 2; }); return m; }
  function globalMul() { return Math.pow(1.5, st.up.sign) * Math.pow(S.branchMul, st.branch - 1); }
  function lineInc(i) { return st.lines[i] * LINES[i].inc * lineMul(st.lines[i]) * globalMul(); }
  function income() { var t = 0; for (var i = 0; i < LINES.length; i++) t += lineInc(i); return t; }
  function tapValue() { return Math.pow(2, st.up.dial) + income() * S.tapPct * (1 + st.up.dial * 0.25); }
  function priceAt(i, have) { return Math.ceil(LINES[i].cost * Math.pow(S.growth, have)); }
  function costOf(i, n) { var c = 0; for (var k = 0; k < n; k++) c += priceAt(i, st.lines[i] + k); return c; }
  function maxAfford(i) { var n = 0, c = 0; while (st.lines[i] + n < S.cap) { var nx = priceAt(i, st.lines[i] + n); if (c + nx > st.coins) break; c += nx; n++; } return n; }
  function upCost(u) { return Math.ceil(u.cost * Math.pow(u.mul, st.up[u.id])); }
  function machines() { var n = 0; st.lines.forEach(function (c) { n += c; }); return n; }
  function size() { return ARC.shopSize(st); }
  function howMany(i) { var left = S.cap - st.lines[i]; if (buyN === 'max') return Math.max(1, Math.min(left, maxAfford(i))); return Math.min(left, buyN); }

  /* ---------- 사고팔기 ---------- */
  function buyLine(i) {
    var n = howMany(i), c = costOf(i, n); if (n < 1 || c > st.coins) return E.sfx.bad();
    var before = lineMul(st.lines[i]), first = machines() === 0;
    st.coins -= c; st.lines[i] += n; dirty = true; E.sfx.place(); E.haptic(8);
    if (lineMul(st.lines[i]) > before) { PLT.toast(LINES[i].name + ' ' + st.lines[i] + '대! 이 기계 수입이 2배가 됐어요.'); E.sfx.chain(3); }
    if (st.lines[i] === n && i > 0) ARC.meet(LINES[i].friend, 0);
    if (first) PLT.toast('첫 기계를 들였어요. 이제 가만히 있어도 냥이 쌓여요.');
    if (machines() >= TOTAL) { E.sfx.gold(); fullModal(); }
    ARC.save();
  }
  function buyUp(id) {
    var u = UPS.filter(function (x) { return x.id === id; })[0]; if (!u || st.up[id] >= u.max) return;
    var c = upCost(u); if (c > st.coins) return E.sfx.bad();
    st.coins -= c; st.up[id]++; dirty = true; E.sfx.level(); ARC.save();
  }
  function tap(ev) {
    var now = Date.now(); if (now - lastTap < 45) return; lastTap = now;
    var v = tapValue() * (rush ? S.rush.tapMul : 1);
    st.coins += v; st.earned += v; st.taps++;
    if (rush) { rush.taps++; rush.earned += v; }
    E.sfx.drop(); E.haptic(4);
    var d = $('#shDial'), pop = document.createElement('span'); pop.className = 'shop-pop'; pop.textContent = '+' + fmtRate(v);
    pop.style.left = (30 + Math.random() * 40) + '%'; d.appendChild(pop); setTimeout(function () { pop.remove(); }, 700);
    d.classList.remove('is-hit'); void d.offsetWidth; d.classList.add('is-hit');
    if (ev) ev.preventDefault();
  }

  /* ---------- 단체 손님 (오락실의 한 판) ---------- */
  function rushLeft() { return Math.max(0, S.rush.cooldown - (Date.now() - (st.rushAt || 0)) / 1000); }
  function startRush() {
    if (rush) return;
    if (!machines()) return PLT.toast('기계를 한 대 들이면 단체 손님이 와요.');
    if (rushLeft() > 0) return PLT.toast('다음 단체 손님은 ' + fmtDur(rushLeft()) + ' 뒤에 와요.');
    run = ARC.startRun('shop', 'rush');
    rush = { end: Date.now() + S.rush.time * 1000, taps: 0, earned: 0 };
    document.body.classList.add('is-rush'); E.sfx.level(); E.haptic(20);
    PLT.toast('단체 손님 입장! ' + S.rush.time + '초 동안 다이얼을 힘껏 돌려요.');
  }
  function endRush() {
    var r = rush; rush = null; st.rushAt = Date.now(); document.body.classList.remove('is-rush'); dirty = true;
    var sz = size(), out = ARC.finishRun(run, { score: sz, meta: { taps: r.taps, branch: st.branch, machines: machines() } });
    ARC.save(); E.sfx.win();
    ARC.showResult(out, {
      friend: 'cat', big: PLT.num(sz) + '대', tag: out.isBest ? '' : '단체 손님 끝',
      sub: '가챠샵 키우기 · ' + st.branch + '호점 · ' + S.rush.time + '초 동안 +' + fmt(r.earned) + '냥 · 다이얼 ' + r.taps + '번',
      retryLabel: '계속 영업', challengeLabel: '가게 자랑하기', onRetry: function () { },
      onChallenge: function () { ARC.share('가챠샵 키우기', A.share.shop.replace('{score}', PLT.num(sz)), (PLT.S.siteUrl || location.origin).replace(/\/$/, '') + '/arcade/shop'); },
      onSave: function () { ARC.saveCard({ color: 'red', title: '가챠샵 키우기', big: PLT.num(sz) + '대', sub: st.branch + '호점 · 1초에 +' + fmtRate(income()) + '냥', who: ARC.nick(), friend: 'cat', lines: ['오락실 Lv.' + ARC.level(ARC.me().xp).level, ARC.day()] }, 'playtion-shop.png'); }
    });
  }

  /* ---------- 600대 완성 → 다음 지점 ---------- */
  function fullModal() {
    PLT.modal({
      body: '<div class="arc-res__top"><img src="' + ARC.img('cat') + '" alt=""><div class="arc-res__tag arc-res__tag--best">600대 완성!</div><div class="arc-res__big" style="font-size:36px">' + st.branch + '호점이 꽉 찼어요</div><div class="arc-res__sub">건대 가챠뽑기샵과 같은 규모예요</div></div><p class="t-small mt-m" style="text-align:center">다음 지점을 열면 기계·냥·업그레이드는 처음으로 돌아가고, 모든 수입이 ' + S.branchMul + '배가 돼요. 가게 규모 기록은 그대로 이어져요.</p>',
      actions: [{ label: '조금 더 둘러보기', kind: 'btn--ghost' }, { label: (st.branch + 1) + '호점 열기', kind: 'btn--primary', onClick: nextBranch }]
    });
  }
  function nextBranch() {
    if (machines() < TOTAL) return;
    var b = st.branch + 1; st.coins = 0; st.lines = LINES.map(function () { return 0; }); st.up = { sign: 0, dial: 0, vault: 0, bot: 0 }; st.branch = b; st.rushAt = 0;
    dirty = true; muralKey = ''; ARC.save(); E.sfx.gold(); PLT.toast(b + '호점을 열었어요. 모든 수입이 ' + Math.pow(S.branchMul, b - 1) + '배예요.');
  }

  /* ---------- 자리 비운 사이 ---------- */
  function offline(sec, quiet) {
    var inc = income(); if (sec < 60 || inc <= 0) return;
    var cap = S.vaultHours[st.up.vault] * 3600, rate = S.botRate[st.up.bot], gain = inc * Math.min(sec, cap) * rate;
    if (gain < 1) return;
    st.coins += gain; st.earned += gain; ARC.save();
    if (quiet) return PLT.toast('자리 비운 사이 +' + fmt(gain) + '냥');
    PLT.modal({
      body: '<div class="arc-res__top"><img src="' + ARC.img('cat') + '" alt=""><div class="arc-res__tag">자리 비운 사이</div><div class="arc-res__big" style="font-size:40px">+' + fmt(gain) + '냥</div><div class="arc-res__sub">' + fmtDur(Math.min(sec, cap)) + ' 동안 복냥이 가게를 봤어요 · 수입의 ' + Math.round(rate * 100) + '%</div></div>' +
        (sec > cap ? '<p class="t-small mt-m" style="text-align:center">금고가 가득 차서 ' + fmtDur(cap) + '까지만 쌓였어요. 업그레이드에서 금고를 넓히면 더 오래 쌓여요.</p>' : ''),
      actions: [{ label: '받았어요', kind: 'btn--primary' }]
    });
  }

  /* ---------- 화면 ---------- */
  function mural() {
    var key = st.lines.join(',') + '|' + st.branch; if (key === muralKey) return; muralKey = key;
    var c = $('#shMural'), x = c.getContext('2d'), cs = 20, cols = 30, rows = 20, k = 0;
    x.clearRect(0, 0, c.width, c.height);
    for (var i = 0; i < cols * rows; i++) { var cx = (i % cols) * cs, cy = Math.floor(i / cols) * cs; x.fillStyle = '#F1EEEA'; x.fillRect(cx + 2, cy + 2, cs - 4, cs - 4); }
    for (var l = 0; l < LINES.length; l++) for (var n = 0; n < st.lines[l]; n++, k++) {
      var px = (k % cols) * cs, py = Math.floor(k / cols) * cs;
      x.fillStyle = COL[l]; x.fillRect(px + 1, py + 1, cs - 2, cs - 2);
      x.fillStyle = '#fff'; x.fillRect(px + 4, py + 4, cs - 8, 7);
      x.fillStyle = l === 5 ? '#fff' : '#111'; x.fillRect(px + cs / 2 - 2, py + 13, 4, 4);
      x.strokeStyle = '#111'; x.lineWidth = 1.5; x.strokeRect(px + 1.5, py + 1.5, cs - 3, cs - 3);
    }
  }
  function top() {
    var inc = income();
    $('#shCoins').textContent = fmt(st.coins);
    $('#shRate').textContent = '1초에 +' + fmtRate(inc * (rush ? S.rush.incMul : 1)) + '냥' + (rush ? ' (단체 손님 ' + S.rush.incMul + '배)' : '');
    $('#shSize').textContent = PLT.num(machines());
    $('#shTap').textContent = '+' + fmtRate(tapValue() * (rush ? S.rush.tapMul : 1)) + '냥';
    $('#shBranch').textContent = st.branch + '호점' + (st.branch > 1 ? ' · 수입 ' + Math.pow(S.branchMul, st.branch - 1) + '배' : '');
    var b = $('#shRush'), left = rushLeft();
    if (rush) { b.textContent = '단체 손님 ' + Math.max(0, Math.ceil((rush.end - Date.now()) / 1000)) + '초 · 다이얼을 돌려요!'; b.disabled = true; }
    else if (!machines()) { b.textContent = '기계를 들이면 단체 손님이 와요'; b.disabled = true; }
    else if (left > 0) { b.textContent = '다음 단체 손님 ' + Math.floor(left / 60) + ':' + PLT.pad(Math.floor(left % 60)); b.disabled = true; }
    else { b.textContent = '단체 손님 받기 (' + S.rush.time + '초)'; b.disabled = false; }
    b.classList.toggle('is-ready', !b.disabled);
    var full = machines() >= TOTAL; $('#shNext').innerHTML = full ? '<button type="button" class="btn btn--primary shop-rush" id="shNextBtn">600대 완성! ' + (st.branch + 1) + '호점 열기</button>' : '';
    if (full) $('#shNextBtn').addEventListener('click', fullModal);
    mural();
  }
  function rowLine(i) {
    var l = LINES[i], have = st.lines[i], open = i === 0 || st.lines[i - 1] > 0 || have > 0;
    if (!open) return '<div class="shop-row is-lock"><span class="shop-row__q">?</span><div class="shop-row__m"><b>다음 기계</b><small>' + esc(LINES[i - 1].name) + '를 한 대 들이면 열려요</small></div></div>';
    var next = S.milestones.filter(function (m) { return have < m; })[0];
    return '<div class="shop-row" data-row="' + i + '"><img src="' + ARC.img(l.friend, true) + '" alt="" width="44" height="44">' +
      '<div class="shop-row__m"><b>' + esc(l.name) + ' <span class="shop-row__n">' + have + '/' + S.cap + '</span></b>' +
      '<small>' + (have ? '1초에 +' + fmtRate(lineInc(i)) + '냥' : '한 대에 1초 +' + fmtRate(l.inc * globalMul()) + '냥') + (next ? ' · ' + next + '대에 수입 2배' : ' · 보너스 모두 받음') + '</small>' +
      '<span class="meter"><i style="width:' + Math.round(have / S.cap * 100) + '%;background:' + COL[i] + '"></i></span></div>' +
      (have >= S.cap ? '<span class="shop-row__full">꽉 참</span>' : '<button type="button" class="btn btn--primary btn--s shop-buy" data-buy="' + i + '"><b></b><small></small></button>') + '</div>';
  }
  function rowUp(u) {
    var lv = st.up[u.id], max = lv >= u.max, now = '';
    if (u.id === 'sign') now = '지금 ' + (Math.round(Math.pow(1.5, lv) * 10) / 10) + '배';
    if (u.id === 'dial') now = '지금 한 번에 +' + fmtRate(tapValue()) + '냥';
    if (u.id === 'vault') now = '지금 ' + S.vaultHours[lv] + '시간' + (max ? '' : ' → ' + S.vaultHours[lv + 1] + '시간');
    if (u.id === 'bot') now = '지금 수입의 ' + Math.round(S.botRate[lv] * 100) + '%' + (max ? '' : ' → ' + Math.round(S.botRate[lv + 1] * 100) + '%');
    return '<div class="shop-row"><img src="' + ARC.img(u.friend, true) + '" alt="" width="44" height="44">' +
      '<div class="shop-row__m"><b>' + esc(u.name) + ' <span class="shop-row__n">' + lv + '/' + u.max + '</span></b><small>' + esc(u.desc) + ' · ' + now + '</small></div>' +
      (max ? '<span class="shop-row__full">끝</span>' : '<button type="button" class="btn btn--ink btn--s shop-buy" data-up="' + u.id + '"><b>올리기</b><small></small></button>') + '</div>';
  }
  function list() {
    $('#shTabs').innerHTML = '<button type="button" class="chip" data-tab="lines" aria-pressed="' + (tab === 'lines') + '">기계 들이기</button><button type="button" class="chip" data-tab="ups" aria-pressed="' + (tab === 'ups') + '">업그레이드</button>' +
      (tab === 'lines' ? '<span class="shop-n">' + [1, 10, 'max'].map(function (n) { return '<button type="button" class="chip" data-n="' + n + '" aria-pressed="' + (buyN === n) + '">' + (n === 'max' ? '최대' : n + '대') + '</button>'; }).join('') + '</span>' : '');
    var rows = '';
    if (tab === 'lines') { var lock = false; for (var i = 0; i < LINES.length; i++) { var open = i === 0 || st.lines[i - 1] > 0 || st.lines[i] > 0; if (!open) { if (lock) break; lock = true; } rows += rowLine(i); } }
    else rows = UPS.map(rowUp).join('');
    $('#shList').innerHTML = rows;
    $$('[data-tab]').forEach(function (b) { b.addEventListener('click', function () { tab = b.getAttribute('data-tab'); dirty = true; paint(); }); });
    $$('[data-n]').forEach(function (b) { b.addEventListener('click', function () { var v = b.getAttribute('data-n'); buyN = v === 'max' ? 'max' : +v; dirty = true; paint(); }); });
    $$('[data-buy]').forEach(function (b) { b.addEventListener('click', function () { buyLine(+b.getAttribute('data-buy')); paint(); }); });
    $$('[data-up]').forEach(function (b) { b.addEventListener('click', function () { buyUp(b.getAttribute('data-up')); paint(); }); });
  }
  /* 버튼의 값·살 수 있는지만 자주 고친다 (목록 전체는 바뀔 때만 다시 그림) */
  function buttons() {
    $$('[data-buy]').forEach(function (b) {
      var i = +b.getAttribute('data-buy'), n = howMany(i), c = costOf(i, n);
      b.firstChild.textContent = n + '대'; b.lastChild.textContent = fmt(c) + '냥'; b.disabled = c > st.coins;
    });
    $$('[data-up]').forEach(function (b) { var u = UPS.filter(function (x) { return x.id === b.getAttribute('data-up'); })[0], c = upCost(u); b.lastChild.textContent = fmt(c) + '냥'; b.disabled = c > st.coins; });
  }
  function paint() { if (dirty) { list(); dirty = false; } buttons(); top(); }

  /* ---------- 시간 ---------- */
  function tick() {
    var now = Date.now(), dt = (now - lastTick) / 1000; lastTick = now;
    if (dt <= 0) return;
    if (dt > 15) { st.last = now; offline(dt, true); dirty = true; }          // 화면이 오래 꺼져 있었으면 자리 비운 걸로 친다
    else { var g = income() * dt * (rush ? S.rush.incMul : 1); st.coins += g; st.earned += g; if (rush) rush.earned += g * (1 - 1 / S.rush.incMul); }
    st.last = now;
    if (rush && now >= rush.end) endRush();
  }
  function help() {
    var m = PLT.modal({
      title: '가챠샵 키우기', body: '<ul class="arc-help t-small"><li>기계를 들이면 1초마다 냥이 쌓여요. 같은 기계를 10·25·50대 모으면 그 기계 수입이 2배씩 늘어요.</li><li>복냥 다이얼을 누르면 바로 냥이 나와요.</li><li><b>단체 손님</b>은 ' + Math.round(S.rush.cooldown / 60) + '분마다 받을 수 있어요. ' + S.rush.time + '초 동안 기계 수입 ' + S.rush.incMul + '배, 다이얼 ' + S.rush.tapMul + '배예요. 단체 손님을 한 번 받으면 오락실의 한 판으로 쳐서 XP와 트로피가 들어와요.</li><li>화면을 닫아도 금고가 찰 때까지 냥이 쌓여요. 처음엔 ' + S.vaultHours[0] + '시간, 수입의 ' + Math.round(S.botRate[0] * 100) + '%예요. 업그레이드로 늘릴 수 있어요.</li><li>기계 열 종류를 60대씩, 모두 600대 채우면 다음 지점을 열 수 있어요. 랭킹은 가게 규모(대)로 매겨요.</li><li>냥은 이 게임 안에서만 쓰는 점수예요. PASS 포인트나 현금으로 바뀌지 않아요.</li></ul><p class="mt-m" style="text-align:center"><button type="button" class="btn btn--ghost btn--s" id="shReset">가게 처음부터 다시 만들기</button></p>'
    });
    $('#shReset', m.el).addEventListener('click', function () {
      PLT.confirm('가게를 처음부터 다시 만들까요?', '기계와 냥이 모두 사라져요. 랭킹에 올라간 최고 기록은 남아요.', '다시 만들기').then(function (ok) {
        if (!ok) return;
        var p = ARC.me(); p.shop = fresh(); st = p.shop; ARC.save(); dirty = true; muralKey = ''; paint(); if (m.close) m.close(); PLT.toast('새 가게를 열었어요.');
      });
    });
  }

  ARC.ready.then(function (p) {
    ARC.nav('');
    E.chrome({ title: '가챠샵 키우기', friend: 'cat', onHelp: help });
    if (!p.shop || !p.shop.lines || p.shop.lines.length !== LINES.length) p.shop = fresh();
    st = p.shop; if (!st.up) st.up = { sign: 0, dial: 0, vault: 0, bot: 0 };
    UPS.forEach(function (u) { if (st.up[u.id] == null) st.up[u.id] = 0; });
    var away = (Date.now() - (st.last || Date.now())) / 1000;
    lastTick = Date.now(); st.last = lastTick;
    paint(); E.toStage();
    if (away > 60) offline(away, false);
    $('#shDial').addEventListener('pointerdown', tap);
    $('#shDial').addEventListener('keydown', function (e) { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); tap(); } });
    $('#shRush').addEventListener('click', startRush);
    setInterval(tick, 100);
    setInterval(function () { paint(); }, 250);
    setInterval(function () { ARC.save(); }, 4000);
    var stash = function () { st.last = Date.now(); ARC.save(); };
    window.addEventListener('pagehide', stash);
    document.addEventListener('visibilitychange', function () { if (document.hidden) stash(); });
  });
})();
