/* =====================================================================
   캐릭터 · 안내 글 페이지 — 캐릭터 테스트, 공유, 문구 복사
   (friends/ , guide/ , press/ , ai/ 가 함께 써요)
   ===================================================================== */
(function () {
  'use strict';
  var PLT = window.PLT, $ = PLT.$, $$ = PLT.$$, esc = PLT.esc;
  var F = window.PLT_FRIENDS || { list: [] }, A = window.PLT_ARCADE || {};
  var root = document.body.getAttribute('data-root') || '';
  var info = function (id) {
    var f = F.list.filter(function (x) { return x.id === id; })[0]; if (!f) return null;
    var a = (A.friends || []).filter(function (x) { return x.id === id; })[0] || {};
    return { id: id, slug: f.slug, img: f.img, name: a.name || id, en: a.en || '', trait: f.trait, match: f.match };
  };

  /* 친구에게 보내기 */
  $$('[data-fr-share]').forEach(function (b) {
    b.addEventListener('click', function () {
      PLT.track('share', { kind: 'friend' });
      PLT.share(b.getAttribute('data-title'), b.getAttribute('data-text'), location.origin + location.pathname);
    });
  });
  /* 소개 문구 복사 */
  $$('[data-copy-btn]').forEach(function (b) {
    b.addEventListener('click', function () { var p = $('[data-copy]', b.parentNode); if (p) PLT.copy(p.textContent.trim(), '복사했어요'); });
  });
  /* AI 에게 물어보기 — 어떤 AI 를 눌렀는지만 세요 */
  $$('[data-ai]').forEach(function (a) { a.addEventListener('click', function () { PLT.track('ask_ai', { ai: a.getAttribute('data-ai') }); }); });

  /* ------------------------------------------------------------------ 캐릭터 테스트 */
  var host = $('#frQuiz'); if (!host || !F.quiz) return;
  var Q = F.quiz.questions, ids = F.list.map(function (x) { return x.id; }), ans = [];

  /* 보기마다 적힌 점수를 더해 가장 높은 친구를 골라요. 같으면 더 나중 문항에서 점수를 받은 친구가 나와요. */
  function pick() {
    var s = {}, last = {};
    ans.forEach(function (a, qi) { var m = Q[qi].a[a][1]; for (var k in m) { s[k] = (s[k] || 0) + m[k]; last[k] = qi; } });
    var lv = function (k) { return last[k] == null ? -1 : last[k]; };
    return ids.slice().sort(function (x, y) { return (s[y] || 0) - (s[x] || 0) || lv(y) - lv(x) || ids.indexOf(x) - ids.indexOf(y); })[0];
  }
  function ask(i) {
    var q = Q[i];
    host.innerHTML = '<div class="fr-quiz__bar" role="progressbar" aria-valuemin="0" aria-valuemax="' + Q.length + '" aria-valuenow="' + i + '" aria-label="진행 정도"><i style="width:' + Math.round(i / Q.length * 100) + '%"></i></div>' +
      '<p class="fr-quiz__n">' + (i + 1) + ' / ' + Q.length + '</p><h2 class="fr-quiz__q" tabindex="-1">' + esc(q.q) + '</h2>' +
      '<div class="fr-quiz__a">' + q.a.map(function (a, k) { return '<button type="button" data-a="' + k + '">' + esc(a[0]) + '</button>'; }).join('') + '</div>' +
      (i > 0 ? '<button type="button" class="fr-quiz__back" data-back>앞 질문으로</button>' : '');
    $$('[data-a]', host).forEach(function (b) {
      b.addEventListener('click', function () { ans[i] = +b.getAttribute('data-a'); if (i + 1 < Q.length) ask(i + 1); else done(); });
    });
    var back = $('[data-back]', host); if (back) back.addEventListener('click', function () { ans.length = i - 1; ask(i - 1); });
    $('.fr-quiz__q', host).focus({ preventScroll: true });
  }
  function done() {
    var id = pick(), f = info(id); if (!f) return;
    PLT.track('quiz_done', { friend: f.slug });
    try { history.replaceState(null, '', '?r=' + f.slug); } catch (e) { }
    show(f, true);
  }
  function show(f, mine) {
    var url = location.origin + PLT.url('friends/' + f.slug);
    host.innerHTML = '<div class="fr-result"><p class="fr-result__k">' + (mine ? '나와 닮은 캡슐 친구는' : '친구가 보낸 결과') + '</p>' +
      '<img src="' + root + 'assets/img/chars/' + esc(f.img) + '.webp" alt="' + esc(f.name) + '" width="200" height="200">' +
      '<h2 class="fr-result__name" tabindex="-1">' + esc(f.name) + '</h2><p class="fr-result__trait">' + esc(f.trait) + '</p><p class="fr-result__txt">' + esc(f.match) + '</p>' +
      '<div class="row"><a class="btn btn--primary" href="' + PLT.url('friends/' + f.slug) + '">' + esc(f.name) + ' 더 알아보기</a>' +
      (mine ? '<button class="btn btn--ink" type="button" data-send>결과 보내기</button>' : '') +
      '<button class="btn btn--ghost" type="button" data-again>' + (mine ? '다시 하기' : '나도 해 보기') + '</button></div></div>';
    var send = $('[data-send]', host);
    if (send) send.addEventListener('click', function () {
      PLT.track('share', { kind: 'quiz', friend: f.slug });
      PLT.share('나와 닮은 캡슐 친구는 ' + f.name, '나는 ' + f.name + ' 타입이래. ' + f.trait + '! 너는 누구야?', location.origin + PLT.url('friends/test') + '?r=' + f.slug);
    });
    $('[data-again]', host).addEventListener('click', function () { ans = []; try { history.replaceState(null, '', location.pathname); } catch (e) { } PLT.track('quiz_start', {}); ask(0); });
    $('.fr-result__name', host).focus({ preventScroll: true });
  }

  var start = $('[data-fr-start]', host);
  if (start) start.addEventListener('click', function () { PLT.track('quiz_start', {}); ask(0); });
  /* 친구가 보낸 주소(?r=이름)로 들어오면 그 결과부터 보여 줘요 */
  var r = PLT.param('r'), shared = r && F.list.filter(function (x) { return x.slug === r; })[0];
  if (shared) show(info(shared.id), false);
})();
