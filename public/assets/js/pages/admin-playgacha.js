/* =====================================================================
   PLAYTION — 운영 콘솔 · 플레이 가챠 (admin.js 에 끼워 넣는 화면)
   최근 14일 돌린 횟수, 공개 확률과 실제로 나온 비율, 골든 캡슐 경품 수량
   ===================================================================== */
(function () {
  'use strict';
  var PLT = window.PLT, $ = PLT.$, esc = PLT.esc, C = window.PLT_PG || {};
  var pct = function (n) { return (Math.round(n * 100) / 100) + '%'; };
  function machine(id) { return (C.machines || []).filter(function (m) { return m.id === id; })[0]; }
  function view(main) {
    var head = '<div style="margin-bottom:18px"><h1 class="t-h2">플레이 가챠</h1><p class="t-small mt-s">포인트로 돌리는 온라인 캡슐 머신이에요. 확률과 경품은 <code>data/playgacha.js</code> 에서 고치고, 도구 → "요금·규칙을 서버에 반영"을 눌러야 서버 추첨에 반영돼요. 골든 캡슐 경품 전달은 <b>포인트 응모·경품</b> 메뉴에서 수령 코드로 처리해요.</p></div>';
    main.innerHTML = head + '<p class="t-muted">불러오고 있어요.</p>';
    if (!PLT.db.pgAdminStats) { main.innerHTML = head + '<div class="empty"><h3>체험 모드에서는 숫자가 모이지 않아요</h3><p>실서비스에서 회원이 돌린 기록이 여기에 보여요.</p></div>'; return; }
    PLT.db.pgAdminStats().then(function (s) {
      if (!s) { main.innerHTML = head + '<div class="empty"><h3>체험 모드에서는 숫자가 모이지 않아요</h3><p>실서비스에서 회원이 돌린 기록이 여기에 보여요.</p></div>'; return; }
      var t = s.total || {}, spent = t.spent || 0, won = t.won || 0;
      var h = '<div class="kpis"><div class="kpi"><span>돌린 회원</span><b>' + PLT.num(t.members || 0) + '</b></div><div class="kpi"><span>돌린 횟수</span><b>' + PLT.num(t.draws || 0) + '</b></div>' +
        '<div class="kpi"><span>쓴 포인트</span><b>' + PLT.pt(spent) + '</b></div><div class="kpi"><span>돌려받은 포인트</span><b>' + PLT.pt(won) + '</b><small>' + (spent ? '쓴 포인트의 ' + pct(won / spent * 100) + ' · 모으기 보상 포함' : '포인트 캡슐·모으기 보상') + '</small></div></div>';
      h += '<h2 class="t-h3 mt-l">최근 14일</h2><div class="tbl-scroll mt-s"><table class="tbl adm-table"><thead><tr><th>날짜</th><th>돌린 회원</th><th>전체</th><th>플레이 머신(포인트)</th><th>무료(데일리·건대)</th></tr></thead><tbody>' +
        (s.days || []).slice().reverse().map(function (d) { return '<tr><td>' + esc(d.date) + '</td><td>' + d.members + '</td><td>' + d.draws + '</td><td>' + d.paid + '</td><td>' + d.free + '</td></tr>'; }).join('') + '</tbody></table></div>';
      h += '<h2 class="t-h3 mt-l">골든 캡슐 경품</h2><div class="tbl-scroll mt-s"><table class="tbl adm-table"><thead><tr><th>경품</th><th>이번 주 나간 수</th><th>전달 기다리는 수</th><th>지금까지</th></tr></thead><tbody>' +
        (s.prizes || []).map(function (p) { return '<tr><td>' + esc(p.title) + (p.sample ? ' <span class="lb lb--sample lb--s">예시 · 나가지 않음</span>' : '') + '</td><td>' + p.week + ' / ' + p.weekly + '</td><td>' + p.waiting + '</td><td>' + p.total + '</td></tr>'; }).join('') + '</tbody></table></div>';
      /* 공개 확률과 실제 비율 (최근 30일) */
      (C.machines || []).forEach(function (m) {
        var rows = (s.mix || []).filter(function (x) { return x.machine === m.id; }), n = rows.reduce(function (a, x) { return a + x.n; }, 0); if (!n) return;
        var sum = (m.table || []).reduce(function (a, r) { return a + r.p; }, 0);
        var cnt = function (r) { return rows.filter(function (x) { return r.kind === 'figure' ? x.kind === 'figure' && x.tier === r.tier : r.kind === 'points' ? x.kind === 'points' && x.points === r.points && !x.ref : x.kind === 'prize' && x.ref === r.prize; }).reduce(function (a, x) { return a + x.n; }, 0); };
        var fb = rows.filter(function (x) { return x.kind === 'points' && x.ref; }).reduce(function (a, x) { return a + x.n; }, 0);
        h += '<h2 class="t-h3 mt-l">' + esc(m.name) + ' · 최근 30일 ' + PLT.num(n) + '번</h2><div class="tbl-scroll mt-s"><table class="tbl adm-table"><thead><tr><th>캡슐</th><th>공개 확률</th><th>실제 비율</th><th>횟수</th></tr></thead><tbody>' +
          (m.table || []).map(function (r) { var c = cnt(r), name = r.kind === 'figure' ? r.tier.toUpperCase() + ' 피규어' : r.kind === 'points' ? PLT.pt(r.points) : '골든 · ' + r.prize; return '<tr><td>' + esc(name) + '</td><td>' + pct(r.p / sum * 100) + '</td><td>' + pct(c / n * 100) + '</td><td>' + c + '</td></tr>'; }).join('') +
          (fb ? '<tr><td>골든 자리 → 포인트로 대신</td><td>-</td><td>' + pct(fb / n * 100) + '</td><td>' + fb + '</td></tr>' : '') + '</tbody></table></div>' +
          (m.pity ? '<p class="t-micro mt-s">천장이 있어서 레어 이상과 시크릿은 공개 확률보다 조금 높게 나오는 것이 정상이에요.</p>' : '');
      });
      main.innerHTML = head + h;
    }, function (e) { main.innerHTML = head + '<div class="empty"><h3>' + esc(e.message) + '</h3><p>supabase/playgacha.sql 을 아직 실행하지 않았다면 먼저 실행해 주세요.</p></div>'; });
  }
  window.PLT_ADMIN_EXTRA = window.PLT_ADMIN_EXTRA || {};
  window.PLT_ADMIN_EXTRA.playgacha = view;
  window.PLT_ADMIN_EXTRA_NAV = (window.PLT_ADMIN_EXTRA_NAV || []).concat([['playgacha', '플레이 가챠']]);
})();
