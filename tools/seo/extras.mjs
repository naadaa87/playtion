/* =====================================================================
   브랜드·캐릭터·AI 안내 — tools/seo/extras.mjs   (build.mjs 가 불러 써요)
   ---------------------------------------------------------------------
   만드는 것
   · friends/            캐릭터 소개, 캐릭터별 페이지, 캐릭터 테스트   ← data/friends.js + data/arcade.js
   · guide/ press/ ai/   이용 가이드, 미디어 키트, AI 안내              ← content/pages/*.md
   · 메뉴 연결           푸터·전체 메뉴에 새 페이지 링크 (모든 HTML, 여러 번 돌려도 한 번만)
   · AI 가 읽는 자료     페이지별 마크다운(.md), playtion.json, ai/kb.json,
                         .well-known/ (MCP 서버 카드, 에이전트 스킬), llms.txt 보강
   ===================================================================== */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import crypto from 'node:crypto';
import { execSync } from 'node:child_process';

export function makeExtras(h) {
  const { D, P, B, SITE, PUB, ROOT, TODAY, VER, read, write, esc, won, up, shell, breadcrumb, ldScript, faqLd, faqFor, markdown, frontMatter, parties, gachaStore, minPrice, maxPrice, imgSize } = h;
  const c = D.site.company || {}, shop = D.gacha.shop || {};
  const COLS = P.dayCols || ['월~목', '금', '토', '일'];
  const planName = (id) => ((P.plans || []).find((x) => x.id === id) || {}).name || id;
  const SCRIPTS = ['data/site.js', 'data/stations.js', 'data/party.js', 'data/pass.js', 'data/arcade.js', 'data/friends.js', 'assets/js/core.js', 'assets/js/pages/friends.js'];

  /* ------------------------------------------------------------------ 캐릭터 데이터 */
  function loadFriends() {
    const ctx = { window: {} }; vm.createContext(ctx);
    for (const f of ['arcade', 'friends']) {
      const p = path.join(PUB, 'data', f + '.js');
      if (fs.existsSync(p)) vm.runInContext(fs.readFileSync(p, 'utf8'), ctx, { filename: p });
    }
    const A = ctx.window.PLT_ARCADE || {}, F = ctx.window.PLT_FRIENDS || { list: [] };
    const games = (A.games || []).filter((g) => g.open && g.path);
    const list = (F.list || []).map((f) => {
      const a = (A.friends || []).find((x) => x.id === f.id) || {};
      return { ...f, name: a.name || f.id, en: a.en || '', line: a.line || '', games: games.filter((g) => g.host === f.id) };
    });
    return { A, F, list, games };
  }
  const FR = loadFriends();
  const charImg = (f) => 'chars/' + (f.img || f) + '.webp';
  const size = (rel) => { try { return imgSize(rel); } catch (e) { return [600, 600]; } };
  const imgTag = (rel, alt, depth, extra) => { const [w, hh] = size(rel); return '<img src="' + up(depth) + 'assets/img/' + rel + '" alt="' + esc(alt) + '" width="' + w + '" height="' + hh + '"' + (extra || ' loading="lazy"') + '>'; };
  const card = (f, depth) => '<a class="fr-card fr-card--' + esc(f.color) + '" href="' + up(depth) + 'friends/' + f.slug + '">' + imgTag(charImg(f), f.name + ', ' + f.kind + ' 캐릭터', depth) + '<b>' + esc(f.name) + '</b><small>' + esc(f.en) + '</small><span>' + esc(f.trait) + '</span></a>';
  const bc = (items, depth) => '<nav class="bc" aria-label="현재 위치"><a href="' + up(depth) + '">홈</a>' + items.map((x) => '<span aria-hidden="true">›</span>' + (x[1] == null ? '<span>' + esc(x[0]) + '</span>' : '<a href="' + up(depth) + x[1] + '">' + esc(x[0]) + '</a>')).join('') + '</nav>';
  const ogFriends = (slug) => { const rel = 'og/friends/' + slug + '.jpg'; return fs.existsSync(path.join(PUB, 'assets/img', rel)) ? SITE + '/assets/img/' + rel : SITE + '/assets/img/og/og-main.jpg'; };

  /* ------------------------------------------------------------------ 캐릭터 페이지 */
  function buildFriends() {
    const L = FR.list, n = L.length; if (!n) return 0;
    const depth = 1, poses = L.reduce((a, f) => a + 1 + (f.poses || []).length, 0);
    /* 허브 */
    const hub =
      '<section class="band fr-hero"><div class="wrap fr-hero__in"><div>' + bc([['캐릭터', null]], depth) +
      '<p class="rp-eyebrow"><i class="rp-capsule"></i>PLAYTION FRIENDS</p><h1 class="t-h1">캡슐 타운 친구들</h1>' +
      '<p class="t-lead mt-s">플레이션 가챠 기계 안쪽에는 캡슐 타운이 있어요. 대표 캐릭터 플리와 ' + (n - 1) + '명의 친구들이 매장 간판과 홈페이지, 오락실에서 손을 흔들어요. 한 명씩 만나 보세요.</p>' +
      '<div class="row mt-m"><a class="btn btn--primary" href="test">나와 닮은 친구 찾기</a><a class="btn btn--ink" href="../arcade/">오락실에서 만나기</a></div></div>' +
      '<div class="rp-frame rp-frame--43 rp-frame--yellow">' + imgTag('scenes/scene-parade.webp', '호랑, 플리, 토토가 캡슐을 들고 나란히 걷는 그림', depth, ' fetchpriority="high"') + '</div></div></section>' +
      '<section class="band" aria-labelledby="frAll"><div class="wrap"><div class="sec-head"><div><h2 class="t-h2" id="frAll">친구 ' + n + '명을 소개해요</h2><p class="t-lead">이름을 누르면 성격과 좋아하는 것, 어디서 만날 수 있는지 볼 수 있어요.</p></div></div>' +
      '<div class="fr-grid">' + L.map((f) => card(f, depth)).join('') + '</div></div></section>' +
      '<section class="band band--mist" aria-labelledby="frWhere"><div class="wrap"><div class="sec-head"><div><h2 class="t-h2" id="frWhere">친구들을 만나는 곳</h2></div></div><div class="grid g2 fr-where">' +
      [['가챠뽑기샵', '건대 가챠샵의 간판과 입구, 안내판에서 플리와 친구들이 길을 알려 줘요.', 'gacha/visit', '가는 길 보기'],
        ['오락실', '친구마다 맡은 게임과 일이 있어요. 같이 놀수록 친밀도가 오르고, 도감에서 숨은 이야기가 열려요.', 'arcade/dex', '도감 보기'],
        ['플레이 가챠', '플레이 포인트로 돌리는 온라인 캡슐 머신이에요. 캡슐에서 친구들 피규어가 나와요. 데일리 머신은 하루 한 번 무료예요.', 'gacha/play', '돌리러 가기'],
        ['캐릭터 테스트', '일곱 가지만 고르면 나와 닮은 친구를 알려 드려요. 결과를 친구에게 보내 보세요.', 'friends/test', '테스트 하기']]
        .map((x) => '<div class="panel"><h3 class="t-h3">' + x[0] + '</h3><p class="mt-s">' + x[1] + '</p><a class="link" href="' + up(depth) + x[2] + '">' + x[3] + '</a></div>').join('') +
      '</div><p class="t-small mt-m">캐릭터 이미지를 기사나 블로그에 쓰고 싶다면 <a class="link" href="../press/">미디어 키트</a>를 봐 주세요. 캐릭터 그림은 모두 ' + poses + '가지예요.</p></div></section>';
    write('friends/index.html', shell({
      rel: 'friends/index.html', subnav: false, scripts: SCRIPTS,
      head: { title: '플레이션 캐릭터 | 캡슐 타운 친구들 ' + n + '명 소개', desc: '플레이션 대표 캐릭터 플리와 스타, 가챠봇, 호랑, 복냥, 토토까지 캡슐 타운 친구 ' + n + '명의 성격과 좋아하는 것, 만나는 곳을 소개해요. 나와 닮은 친구를 찾는 캐릭터 테스트도 있어요.', og: '플레이션 캐릭터 — 캡슐에서 나온 친구들', canonical: SITE + '/friends/', ogType: 'website', ogImage: ogFriends('friends'), ogImageSize: [1200, 630],
        jsonld: [breadcrumb([['홈', ''], ['캐릭터', 'friends/']]), ldScript('friends', { '@context': 'https://schema.org', '@type': 'ItemList', name: '플레이션 캐릭터 — 캡슐 타운 친구들', numberOfItems: n, itemListElement: L.map((f, i) => ({ '@type': 'ListItem', position: i + 1, name: f.name, url: SITE + '/friends/' + f.slug, image: SITE + '/assets/img/' + charImg(f) })) })] },
      bodyAttrs: 'class="sec-hub page-friends" data-root="../" data-section="hub" data-page="friends"', main: hub
    }));
    /* 캐릭터별 */
    for (const f of L) {
      const others = L.filter((x) => x.id !== f.id);
      const where = ['플레이션 홈페이지', '건대 가챠샵'].concat(f.games.map((g) => '오락실 ' + g.name)).concat(['오락실 도감']);
      const rows = [['종류', f.kind], ['생김새', f.look], ['성격', f.trait], ['좋아하는 것', (f.likes || []).join(', ')], ['맡은 일', f.duty], ['만나는 곳', where.join(', ')]];
      const main =
        '<article><section class="band fr-top fr-top--' + esc(f.color) + '"><div class="wrap fr-top__in"><div class="fr-top__art">' + imgTag(charImg(f), f.name + ', ' + f.look, depth, ' fetchpriority="high"') + '</div><div>' +
        bc([['캐릭터', 'friends/'], [f.name, null]], depth) + '<span class="lb lb--all">' + esc(f.en) + '</span><h1 class="t-h1 mt-s">' + esc(f.name) + '</h1><p class="fr-trait">' + esc(f.trait) + '</p><p class="t-lead mt-s">' + esc(f.intro) + '</p>' +
        (f.line ? '<blockquote class="fr-line">“' + esc(f.line) + '”</blockquote>' : '') +
        '<div class="row mt-m">' + f.games.map((g) => '<a class="btn btn--primary" href="../' + esc(g.path) + '">' + esc(g.name) + ' 하러 가기</a>').join('') + '<a class="btn btn--ink" href="test">나와 닮은 친구 찾기</a><button class="btn btn--ghost" type="button" data-fr-share data-title="' + esc(f.name + ' | 플레이션 캐릭터') + '" data-text="' + esc('플레이션 캡슐 타운의 ' + f.name + '. ' + f.trait) + '">친구에게 보내기</button></div>' +
        '</div></div></section>' +
        '<section class="band" aria-labelledby="frProfile"><div class="wrap wrap--narrow"><h2 class="t-h2" id="frProfile">' + esc(f.name) + ' 프로필</h2><div class="tbl-scroll mt-m"><table class="tbl mg-tbl facts-tbl"><tbody>' + rows.map((r) => '<tr><th scope="row">' + esc(r[0]) + '</th><td>' + esc(r[1]) + '</td></tr>').join('') + '</tbody></table></div>' +
        ((f.poses || []).length ? '<h3 class="t-h3 mt-l">' + esc(f.name) + '의 다른 모습</h3><div class="fr-poses mt-m">' + f.poses.map((p) => '<figure>' + imgTag(charImg(p.img), p.alt, depth) + '<figcaption>' + esc(p.name) + '</figcaption></figure>').join('') + '</div>' : '') +
        '<p class="mt-l">' + esc(f.name) + '의 숨은 이야기는 오락실 도감에서 친밀도 5단계가 되면 열려요. <a class="link" href="../arcade/dex">도감 보기</a></p></div></section>' +
        '<section class="band band--mist" aria-labelledby="frOthers"><div class="wrap"><div class="sec-head"><div><h2 class="t-h2" id="frOthers">다른 친구들도 만나 보세요</h2></div><a class="sec-head__more" href="./">전체 보기</a></div><div class="fr-grid fr-grid--s">' + others.map((x) => card(x, depth)).join('') + '</div></div></section></article>';
      const url = SITE + '/friends/' + f.slug, img = SITE + '/assets/img/' + charImg(f);
      const desc = (f.name + '(' + f.en + ')는 플레이션 캡슐 타운의 ' + f.kind + ' 캐릭터예요. ' + f.trait + '. ' + f.intro).slice(0, 150);
      write('friends/' + f.slug + '.html', shell({
        rel: 'friends/' + f.slug + '.html', subnav: false, scripts: SCRIPTS,
        head: { title: f.name + ' | 플레이션 캐릭터 · 캡슐 타운 친구들', desc, og: f.name + ' — ' + f.trait, canonical: url, ogType: 'article', ogImage: ogFriends(f.slug), ogImageSize: [1200, 630],
          jsonld: [breadcrumb([['홈', ''], ['캐릭터', 'friends/'], [f.name, 'friends/' + f.slug]]),
            ldScript('friend', { '@context': 'https://schema.org', '@type': 'WebPage', '@id': url + '#page', url, name: f.name + ' | 플레이션 캐릭터', description: desc, inLanguage: 'ko', isPartOf: { '@id': SITE + '/#website' }, primaryImageOfPage: { '@type': 'ImageObject', url: img, caption: f.name + ' — 플레이션 캐릭터' },
              about: { '@type': 'Thing', name: f.name, alternateName: f.en, description: f.trait + '. ' + f.intro, image: img, subjectOf: { '@id': SITE + '/#org' } } })] },
        bodyAttrs: 'class="sec-hub page-friend" data-root="../" data-section="hub" data-page="friend"', main
      }));
    }
    /* 캐릭터 테스트 */
    const q = FR.F.quiz || {};
    const test =
      '<section class="band fr-quiz-band"><div class="wrap wrap--narrow">' + bc([['캐릭터', 'friends/'], ['캐릭터 테스트', null]], depth) +
      '<p class="rp-eyebrow"><i class="rp-capsule"></i>CAPSULE FRIEND TEST</p><h1 class="t-h1">' + esc(q.title || '나와 닮은 캡슐 친구는?') + '</h1><p class="t-lead mt-s">' + esc(q.lead || '') + '</p>' +
      '<div class="fr-quiz mt-m" id="frQuiz"><noscript><p>이 테스트는 자바스크립트가 켜져 있어야 해요. 아래에서 친구들을 바로 만나 보세요.</p></noscript><div class="fr-quiz__start"><button class="btn btn--primary btn--l" type="button" data-fr-start>테스트 시작하기</button><p class="t-small mt-s">문항 ' + (q.questions || []).length + '개 · 가입 없이 바로 해요 · 답은 저장하지 않아요</p></div></div>' +
      '</div></section>' +
      '<section class="band band--mist" aria-labelledby="frCand"><div class="wrap"><div class="sec-head"><div><h2 class="t-h2" id="frCand">결과로 만날 수 있는 친구들</h2><p class="t-lead">' + n + '명 중 한 명이 나와요. 미리 만나 봐도 좋아요.</p></div><a class="sec-head__more" href="./">캐릭터 소개</a></div><div class="fr-grid fr-grid--s">' + L.map((f) => card(f, depth)).join('') + '</div></div></section>';
    write('friends/test.html', shell({
      rel: 'friends/test.html', subnav: false, scripts: SCRIPTS,
      head: { title: '캐릭터 테스트 | 나와 닮은 캡슐 친구는? | 플레이션', desc: '일곱 가지만 고르면 플레이션 캡슐 타운 친구 ' + n + '명 중 나와 닮은 캐릭터를 알려 드려요. 30초면 끝나고, 결과를 친구에게 보내 서로 비교해 볼 수 있어요.', og: '나와 닮은 캡슐 친구는? — 플레이션 캐릭터 테스트', canonical: SITE + '/friends/test', ogType: 'website', ogImage: ogFriends('friends'), ogImageSize: [1200, 630],
        jsonld: [breadcrumb([['홈', ''], ['캐릭터', 'friends/'], ['캐릭터 테스트', 'friends/test']])] },
      bodyAttrs: 'class="sec-hub page-friends-test" data-root="../" data-section="hub" data-page="friends-test"', main: test
    }));
    return n;
  }

  /* ------------------------------------------------------------------ 핵심 사실 (llms.txt · AI 안내 · playtion.json 이 같이 써요) */
  function factLines() {
    const g = gachaStore();
    return [
      '브랜드: 플레이션 (PLAYTION). 슬로건 "작은 캡슐, 큰 즐거움"',
      '운영 회사: ' + c.name + ' (대표 ' + c.ceo + ', 사업자등록번호 ' + c.regNo + ')',
      '가챠뽑기샵: ' + (g.name || '플레이션 건대 가챠샵') + ' — ' + g.addr + '. 캡슐토이 기기 ' + (shop.machines || '600대 이상') + ', 2026년 10월 오픈, 예약 없이 방문',
      '게임파티룸: ' + parties().map((s) => s.short + '(' + s.area + ', 최대 ' + s.max + '명)').join(', ') + '. 한 번에 한 팀만 쓰는 무인 공간, 네이버 예약',
      '파티룸 요금: 기준 ' + (P.basePeople || 4) + '명 ' + won(Math.min(...parties().map(minPrice))) + '부터 (지점·요일·패키지별), 청소 보증금 ' + won(P.deposit) + ', 추가 1인 ' + won(P.extraPerPerson),
      '멤버십: 플레이션 PASS — 무료 포인트 멤버십. 가입 500P, 출석 10P, 가챠샵 체크인 100P. 포인트는 사거나 현금으로 바꿀 수 없어요',
      '플레이 가챠: 플레이 포인트로 돌리는 온라인 캡슐 머신 (' + SITE + '/gacha/play). 데일리 머신은 하루 한 번 무료, 확률은 화면에 공개, 돈으로는 돌릴 수 없어요',
      '창업: 가챠샵 창업 ' + (((D.partner.gacha || {}).cost || {}).label || '') + ' (20~30평 기준, 간판·냉난방기 별도), 공간만 내주는 호스트형도 있어요',
      '문의: ' + c.phone + ' · ' + c.email + ' · 파티룸 문의는 ' + (B.manager || '쏘플파티룸') + ' 카카오톡',
      '홈페이지: ' + SITE
    ];
  }

  /* ------------------------------------------------------------------ 글 페이지 (content/pages/*.md) */
  const ASK = [
    ['플레이션이 어떤 곳인지 알려 줘', '플레이션(PLAYTION)이 어떤 곳인지 알려 줘. https://playtion.kr/llms.txt 를 읽고 가챠뽑기샵과 게임파티룸을 나눠서 설명해 줘.'],
    ['6명이 갈 만한 게임파티룸을 골라 줘', '친구 6명이 갈 플레이션 게임파티룸을 추천해 줘. https://playtion.kr/llms.txt 와 https://playtion.kr/party/stations.md 를 읽고 지점별 인원, 시설, 요금을 비교해 줘.'],
    ['건대 가챠샵 가는 길과 이용 순서', '플레이션 건대 가챠샵 위치와 처음 가는 사람의 이용 순서를 알려 줘. https://playtion.kr/gacha/visit.md 를 참고해 줘.'],
    ['가챠샵 창업 비용이 궁금해', '플레이션 가챠샵 창업 비용과 오너형·호스트형 차이를 정리해 줘. https://playtion.kr/partner/gacha.md 를 참고해 줘.']
  ];
  const AIS = [['ChatGPT', 'https://chatgpt.com/?q='], ['Claude', 'https://claude.ai/new?q='], ['Perplexity', 'https://www.perplexity.ai/search?q='], ['Google AI', 'https://www.google.com/search?udm=50&q=']];
  function blocks(html, depth) {
    const rep = (key, fn) => { html = html.replace(new RegExp('<p>\\[\\[' + key + '\\]\\]</p>', 'g'), fn); };
    html = html.replace(/<p>\[\[copy\]\]([\s\S]*?)\[\[\/copy\]\]<\/p>/g, (m, t) => '<div class="copybox"><p data-copy>' + t + '</p><button class="btn btn--ghost btn--s" type="button" data-copy-btn>복사</button></div>');
    rep('arcade-games', () => '<ul>' + FR.games.map((g) => '<li><a class="link" href="' + up(depth) + esc(g.path) + '">' + esc(g.name) + '</a> — ' + esc(g.genre) + ' · ' + esc(g.time) + '. ' + esc(g.desc) + '</li>').join('') + '</ul>');
    rep('facts', () => '<ul class="ai-facts">' + factLines().map((x) => { const i = x.indexOf(':'); return '<li><b>' + esc(x.slice(0, i)) + '</b>' + esc(x.slice(i)) + '</li>'; }).join('') + '</ul>');
    rep('contact', () => '<ul><li>이메일 <a class="link" href="mailto:' + esc(c.email) + '">' + esc(c.email) + '</a></li><li>전화 ' + esc(c.phone) + ' (' + esc((D.site.hours || {}).cs || '평일 10:00 – 19:00') + ')</li><li>창업·제휴 상담은 <a class="link" href="' + up(depth) + 'partner/">상담 신청서</a>로 남겨 주세요.</li></ul>');
    rep('ask-ai', () => '<div class="ai-ask">' + ASK.map((a) => '<div class="ai-ask__row"><b>' + esc(a[0]) + '</b><div class="ai-ask__btns">' + AIS.map((s) => '<a class="btn btn--ghost btn--s" href="' + esc(s[1] + encodeURIComponent(a[1])) + '" target="_blank" rel="noopener nofollow" data-ai="' + esc(s[0]) + '">' + esc(s[0]) + '</a>').join('') + '</div></div>').join('') + '</div>');
    rep('logos', () => {
      const L = [['lockup.svg', '가로형 로고', 'light'], ['lockup-w.svg', '가로형 로고 (흰색)', 'dark'], ['symbol.svg', '심벌', 'light'], ['wordmark.svg', '워드마크', 'light'], ['wordmark-w.svg', '워드마크 (흰색)', 'dark'], ['playtion-logo.png', '가로형 로고 PNG', 'light'], ['playtion-logo-white.png', '가로형 로고 PNG (흰색)', 'dark'], ['playtion-symbol.png', '심벌 PNG', 'light'], ['playtion-wordmark.png', '워드마크 PNG', 'light'], ['playtion-wordmark-white.png', '워드마크 PNG (흰색)', 'dark']]
        .filter((x) => fs.existsSync(path.join(PUB, 'assets/img/brand', x[0])));
      return '<div class="mk-grid">' + L.map((x) => '<figure class="mk-tile mk-tile--' + x[2] + '"><div class="mk-tile__ph"><img src="' + up(depth) + 'assets/img/brand/' + x[0] + '" alt="플레이션 ' + esc(x[1]) + '" loading="lazy"></div><figcaption><span>' + esc(x[1]) + '</span><a class="link" href="' + up(depth) + 'assets/img/brand/' + x[0] + '" download>내려받기</a></figcaption></figure>').join('') + '</div>';
    });
    rep('chars', () => {
      const all = FR.list.flatMap((f) => [[f.img, f.name]].concat((f.poses || []).map((p) => [p.img, p.name])));
      return '<div class="mk-grid mk-grid--chars">' + all.map((x) => '<figure class="mk-tile mk-tile--light"><div class="mk-tile__ph">' + imgTag(charImg(x[0]), x[1] + ' 캐릭터 이미지', depth) + '</div><figcaption><span>' + esc(x[1]) + '</span><a class="link" href="' + up(depth) + 'assets/img/' + charImg(x[0]) + '" download>내려받기</a></figcaption></figure>').join('') + '</div>';
    });
    return html;
  }
  function howtoLd(mdHtml, url) {
    const out = [];
    const re = /<h2 id="[^"]*">([^<]*(?:순서|방법|하는 법)[^<]*)<\/h2>([\s\S]*?)(?=<h2 |$)/g; let m;
    while ((m = re.exec(mdHtml))) {
      const ol = m[2].match(/<ol>([\s\S]*?)<\/ol>/); if (!ol) continue;
      const steps = [...ol[1].matchAll(/<li>([\s\S]*?)<\/li>/g)].map((x) => x[1].replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').trim());
      if (steps.length >= 3) out.push(ldScript('howto' + out.length, { '@context': 'https://schema.org', '@type': 'HowTo', name: '플레이션 ' + m[1].trim(), inLanguage: 'ko', url, step: steps.map((t, i) => ({ '@type': 'HowToStep', position: i + 1, text: t })) }));
    }
    return out;
  }
  function buildPages() {
    const dir = path.join(ROOT, 'content/pages'); if (!fs.existsSync(dir)) return 0;
    let n = 0;
    for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.md')).sort()) {
      const slug = file.replace(/\.md$/, ''), rel = slug + '/index.html', depth = 1, url = SITE + '/' + slug + '/';
      const { meta, body } = frontMatter(fs.readFileSync(path.join(dir, file), 'utf8'));
      const md = markdown(body, depth);
      const toc = md.toc.length > 3 ? '<nav class="mg-toc" aria-label="이 글의 차례"><b>차례</b><ol>' + md.toc.map((t) => '<li><a href="#' + t.id + '">' + esc(t.text) + '</a></li>').join('') + '</ol></nav>' : '';
      const main = '<article class="mg-article pg-article"><header class="mg-hero"><div class="wrap wrap--narrow">' + bc([[meta.crumb || meta.title, null]], depth) +
        '<span class="lb lb--all">' + esc(meta.badge || 'PLAYTION') + '</span><h1 class="mg-title">' + esc(meta.title) + '</h1><p class="mg-lead">' + esc(meta.description) + '</p>' +
        '<div class="mg-meta"><span>플레이션 운영팀</span><span>고친 날 ' + TODAY.replace(/-/g, '.') + '</span></div></div></header>' +
        '<div class="wrap wrap--narrow mg-wrap">' + toc + '<div class="mg-body">' + blocks(md.html, depth) + '</div></div></article>';
      const ld = [breadcrumb([['홈', ''], [meta.crumb || meta.title, slug + '/']]), faqLd(md.faq), ...howtoLd(md.html, url)].filter(Boolean);
      write(rel, shell({
        rel, subnav: false, scripts: SCRIPTS,
        head: { title: meta.seoTitle || meta.title + ' | 플레이션', desc: meta.description, og: meta.title, canonical: url, ogType: 'article', ogImage: SITE + '/assets/img/og/og-main.jpg', ogImageSize: [1200, 630], jsonld: ld },
        bodyAttrs: 'class="sec-hub page-' + slug + '" data-root="../" data-section="hub" data-page="' + slug + '"', main
      }));
      n++;
    }
    return n;
  }

  /* ------------------------------------------------------------------ 메뉴 연결 (모든 HTML) */
  function allHtml() { return execSync('find . -name "*.html"', { cwd: PUB }).toString().trim().split('\n').map((f) => f.replace(/^\.\//, '')).sort(); }
  function patchNav() {
    let n = 0;
    for (const rel of allHtml()) {
      if (rel === 'admin/index.html') continue;
      const orig = read(rel); let s = orig;
      s = s.replace(/(<a href="((?:\.\.\/)*)magazine\/">매거진<\/a>)(?!<a href="(?:\.\.\/)*friends\/">)/g, '$1<a href="$2friends/">캐릭터</a>');
      s = s.replace(/(?<!<a href="(?:\.\.\/)*guide\/">이용 가이드<\/a>)(<a href="((?:\.\.\/)*)help">고객센터<\/a>)/g, '<a href="$2guide/">이용 가이드</a>$1');
      s = s.replace(/(<a href="((?:\.\.\/)*)privacy"><b>개인정보처리방침<\/b><\/a>)(?!<a href="(?:\.\.\/)*press\/">)/g, '$1<a href="$2press/">미디어 키트</a><a href="$2ai/">AI 안내</a>');
      if (s !== orig) { write(rel, s); n++; }
    }
    return n;
  }

  /* ------------------------------------------------------------------ HTML → 마크다운 */
  const ENT = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&nbsp;': ' ', '&middot;': '·', '&rsaquo;': '›', '&hellip;': '…', '&ndash;': '–', '&mdash;': '—', '&times;': '×' };
  const decode = (s) => s.replace(/&(?:amp|lt|gt|quot|#39|nbsp|middot|rsaquo|hellip|ndash|mdash|times);/g, (m) => ENT[m]).replace(/&#(\d+);/g, (m, d) => String.fromCodePoint(+d));
  const strip = (s) => decode(s.replace(/<br\s*\/?>/g, ' ').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
  function toMd(html, rel) {
    const m = html.match(/<main[^>]*>([\s\S]*?)<\/main>/); if (!m) return '';
    const base = SITE + '/' + rel.replace(/index\.html$/, '').replace(/\.html$/, '');
    const abs = (href) => { try { const u = new URL(decode(href), base); return /^https?:$/.test(u.protocol) ? u.href : ''; } catch (e) { return ''; } };
    let s = m[1].replace(/<!--[\s\S]*?-->/g, '')
      .replace(/<(script|style|svg|form|button|select|video|audio|noscript|template|dialog|iframe|canvas|label)\b[\s\S]*?<\/\1>/g, ' ')
      .replace(/<(\w+)\b[^>]*\shidden(?:="[^"]*")?(?=[\s>])[^>]*>[\s\S]*?<\/\1>/g, ' ')
      .replace(/<nav class="(?:bc|subnav|mg-toc)"[\s\S]*?<\/nav>/g, ' ')
      .replace(/<(?:input|source|img|track)\b[^>]*>/g, ' ');
    s = s.replace(/<a\b[^>]*?href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/g, (all, href, inner) => {
      const t = strip(inner); if (!t) return ' ';
      const u = /^(#|javascript:)/.test(href) ? '' : abs(href);
      const blk = /<(?:h\d|p|div|li|figure)\b/.test(inner);
      return (blk ? '\n\n' : '') + (u ? '[' + t.replace(/[\[\]]/g, '') + '](' + u + ')' : t) + (blk ? '\n\n' : '');
    });
    s = s.replace(/<table[\s\S]*?<\/table>/g, (tbl) => {
      const rows = [...tbl.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].map((r) => [...r[1].matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/g)].map((x) => strip(x[1]).replace(/\|/g, '/')));
      if (!rows.length) return ' ';
      const w = Math.max(...rows.map((r) => r.length)), line = (r) => '| ' + Array.from({ length: w }, (_, i) => r[i] || '').join(' | ') + ' |';
      return '\n\n' + line(rows[0]) + '\n|' + ' --- |'.repeat(w) + '\n' + rows.slice(1).map(line).join('\n') + '\n\n';
    });
    s = s.replace(/<h([1-4])[^>]*>([\s\S]*?)<\/h\1>/g, (all, n, t) => { const x = strip(t); return x ? '\n\n' + '#'.repeat(+n) + ' ' + x + '\n\n' : ' '; });
    s = s.replace(/<li[^>]*>/g, '\n- ').replace(/<\/li>/g, '\n');
    s = s.replace(/<(b|strong)>([^<]{1,80})<\/\1>/g, '**$2**');
    s = s.replace(/<br\s*\/?>/g, '\n').replace(/<\/(?:p|div|section|article|header|footer|figure|figcaption|dl|dt|dd|ul|ol|aside|details|summary|blockquote|main)>/g, '\n\n');
    s = decode(s.replace(/<[^>]+>/g, ' '));
    const lines = s.split('\n').map((x) => x.replace(/[ \t]+/g, ' ').trim());
    const out = []; let blank = 0;
    for (const x of lines) {
      if (!x || x === '-' || x === '**') { blank++; continue; }
      if (blank && out.length && !(x.startsWith('- ') && out[out.length - 1].startsWith('- ')) && !(x.startsWith('|') && out[out.length - 1].startsWith('|'))) out.push('');
      out.push(x); blank = 0;
    }
    return out.join('\n').trim();
  }
  const meta1 = (html, re) => { const m = html.match(re); return m ? decode(m[1]) : ''; };
  function indexable() {
    const blocked = [...read('robots.txt').matchAll(/^Disallow:\s*(\S+)/gm)].map((x) => x[1]);
    return allHtml().filter((rel) => {
      if (rel === '404.html' || rel.startsWith('admin/')) return false;
      const html = read(rel);
      if (/<meta name="robots" content="[^"]*noindex/.test(html)) return false;
      const loc = '/' + rel.replace(/index\.html$/, '').replace(/\.html$/, '');
      return !blocked.some((b) => loc === b || loc.startsWith(b.endsWith('/') ? b : b + '/') || loc === b.replace(/\/$/, ''));
    });
  }
  function buildMarkdown() {
    const docs = [];
    /* 지난번에 만든 .md 가운데 지금은 없는 페이지 것은 지워요 */
    const old = execSync('find . -name "*.md" -not -path "./.well-known/*"', { cwd: PUB }).toString().trim().split('\n').filter(Boolean).map((f) => f.replace(/^\.\//, ''));
    const keep = new Set();
    for (const rel of indexable()) {
      const html = read(rel), loc = rel.replace(/index\.html$/, '').replace(/\.html$/, ''), url = SITE + '/' + loc;
      const title = meta1(html, /<title>([\s\S]*?)<\/title>/), desc = meta1(html, /<meta name="description" content="([^"]*)">/);
      const body = toMd(html, rel); if (body.length < 80) continue;
      const mdRel = rel.replace(/\.html$/, '.md');
      write(mdRel, '# ' + title + '\n\n> ' + desc + '\n\n원문: ' + url + '\n\n' + body + '\n\n---\n플레이션 PLAYTION · ' + SITE + ' · 전체 안내 ' + SITE + '/llms.txt · 기준일 ' + TODAY + '\n');
      keep.add(mdRel);
      docs.push({ u: url, t: title, d: desc, x: body.replace(/\n+/g, ' ').slice(0, 2000) });
    }
    for (const f of old) if (!keep.has(f) && fs.existsSync(path.join(PUB, f))) fs.unlinkSync(path.join(PUB, f));
    return docs;
  }

  /* ------------------------------------------------------------------ playtion.json · ai/kb.json · .well-known */
  function buildData(docs) {
    const g = gachaStore();
    const store = (s) => ({
      id: s.id, code: s.code, type: s.type === 'gacha' ? 'gacha_shop' : 'game_party_room', name: s.name, shortName: s.short, area: s.area, address: s.addr, near: s.near || '', status: s.status,
      url: SITE + (s.type === 'gacha' ? '/gacha/visit' : '/party/' + s.slug), image: s.img ? SITE + '/assets/img/' + s.img : '', description: s.desc || '', facilities: s.gear || [],
      ...(s.type === 'gacha' ? { machines: s.machines || shop.machines || '', payment: shop.payment || '', hours: shop.hours || '', holiday: shop.holiday || '', reservation: '예약 없이 방문' } : {
        basePeople: s.base || P.basePeople || 4, maxPeople: s.max, size: s.size || '', floor: s.floor || '', cooking: !!s.cook, parking: s.parking || '', priceFrom: minPrice(s), priceTo: maxPrice(s),
        packages: (s.pkgs || []).map((k) => ({ id: k.id, name: planName(k.id), hours: k.hours, prices: Object.fromEntries(COLS.map((col, i) => [col, k.p[i] || null])), bookingUrl: k.url || '' })),
        bookingUrl: (s.naver && (s.naver.booking || s.naver.place)) || '', mapUrl: (s.naver && s.naver.place) || ''
      })
    });
    const earn = ((D.pass.points || {}).earn) || {};
    const facts = {
      name: '플레이션', nameEn: 'PLAYTION', url: SITE, updated: TODAY, slogan: '작은 캡슐, 큰 즐거움', language: 'ko',
      summary: '서울 신촌·건대에서 게임파티룸 ' + parties().length + '곳과 캡슐토이 ' + (shop.machines || '600대 이상') + ' 규모의 건대 가챠뽑기샵을 직접 운영하는 놀이 브랜드예요.',
      summaryEn: 'PLAYTION is a play brand in Seoul that runs a capsule toy (gacha) shop with more than 600 machines near Konkuk University Station and ' + parties().length + ' private game party rooms in Sinchon and the Konkuk University area.',
      facts: factLines(),
      company: { name: c.name, ceo: c.ceo, registrationNumber: c.regNo, address: c.address, phone: c.phone, email: c.email },
      contact: { phone: c.phone, email: c.email, customerServiceHours: (D.site.hours || {}).cs || '', partyRoomInquiry: (B.manager || '쏘플파티룸') + ' 카카오톡 · ' + (B.phone || c.phone) + (B.hours ? ' (' + B.hours + ')' : ''), partyRoomKakao: B.kakao || '' },
      stores: [g].filter((s) => s && s.id).concat(parties()).map(store),
      partyRoomRules: { basePeople: P.basePeople || 4, extraPerPerson: P.extraPerPerson, deposit: P.deposit, extraHour: P.extraHour, dayColumns: COLS, booking: '네이버 예약', refund: '이용일 8일 전까지 전액 환불, 7일 전부터는 환불이 어려워요. 당일 예약은 취소·환불이 안 돼요.', note: '한 번에 한 팀만 쓰는 무인 공간이에요. 숙박 용도는 아니에요.' },
      pass: { name: '플레이션 PASS', price: '무료', url: SITE + '/pass/', earn: Object.fromEntries(Object.entries(earn).map(([k, v]) => [k, { title: v.title, points: v.points, when: v.when }])), use: '플레이 가챠, 이벤트 응모, 경품 신청', note: '포인트는 돈으로 살 수 없고 현금이나 할인으로 바꿀 수 없어요.' },
      startup: { url: SITE + '/partner/', gachaShop: { cost: ((D.partner.gacha || {}).cost || {}).label || '', basis: '20~30평 기준', excluded: ((D.partner.gacha || {}).cost || {}).excluded || [], models: ['오너형 (직접 창업)', '호스트형 (본사 설치·수익 배분)'], url: SITE + '/partner/gacha' }, partyRoom: { url: SITE + '/partner/party' }, spot: { url: SITE + '/partner/spot' } },
      characters: FR.list.map((f) => ({ name: f.name, nameEn: f.en, kind: f.kind, trait: f.trait, description: f.intro, url: SITE + '/friends/' + f.slug, image: SITE + '/assets/img/' + charImg(f) })),
      features: [['가챠뽑기샵', '/gacha/'], ['상품 찾기', '/gacha/products'], ['입고 캘린더', '/gacha/calendar'], ['게임파티룸', '/party/'], ['지점 비교', '/party/stations'], ['요금표', '/party/prices'], ['예약하기', '/party/booking'], ['PASS', '/pass/'], ['플레이 가챠', '/gacha/play'], ['커뮤니티 자랑하기', '/community/'], ['교환 판매', '/community/market'], ['오락실', '/arcade/'], ['캐릭터', '/friends/'], ['캐릭터 테스트', '/friends/test'], ['매거진', '/magazine/'], ['이용 가이드', '/guide/'], ['창업·제휴', '/partner/'], ['고객센터', '/help']].map((x) => ({ name: x[0], url: SITE + x[1] })),
      ai: { guide: SITE + '/ai/', llms: SITE + '/llms.txt', llmsFull: SITE + '/llms-full.txt', markdown: '페이지 주소 뒤에 .md 를 붙이거나 Accept: text/markdown 으로 요청하세요', mcp: SITE + '/mcp', sitemap: SITE + '/sitemap.xml' }
    };
    write('playtion.json', JSON.stringify(facts, null, 1) + '\n');
    /* 검색용 지식 묶음 */
    const faqs = [];
    [['party', '/party/guide'], ['gacha', '/gacha/visit'], ['pass', '/pass/'], ['partnerGacha', '/partner/gacha']].forEach(([k, u]) => (faqFor(k) || []).forEach((f) => faqs.push({ q: f.q, a: f.a, u: SITE + u })));
    write('ai/kb.json', JSON.stringify({ updated: TODAY, docs, faqs }) + '\n');
    /* MCP 서버 카드 · 에이전트 스킬 */
    const tools = JSON.parse(fs.readFileSync(path.join(ROOT, 'functions/_mcp_tools.json'), 'utf8'));
    const cardJson = JSON.stringify({
      $schema: 'https://static.modelcontextprotocol.io/schemas/mcp-server-card/v1.json', version: '1.0', protocolVersion: '2026-07-28',
      serverInfo: { name: 'playtion', title: '플레이션 PLAYTION', version: '1.0.0' },
      description: '플레이션(PLAYTION)의 가챠뽑기샵·게임파티룸 정보를 조회하고 문의를 남기는 공식 MCP 서버. Official MCP server for PLAYTION, a Seoul gacha shop and game party room brand.',
      iconUrl: SITE + '/icon-512.png', documentationUrl: SITE + '/ai/',
      transport: { type: 'streamable-http', endpoint: '/mcp' }, authentication: { required: false },
      tools: tools.map((t) => ({ name: t.name, title: t.title, description: t.description, inputSchema: t.inputSchema }))
    }, null, 1) + '\n';
    write('.well-known/mcp/server-card.json', cardJson);
    write('.well-known/mcp.json', cardJson);
    const skill = '---\nname: playtion-guide\ndescription: 플레이션(PLAYTION) 가챠뽑기샵·게임파티룸에 대한 질문에 정확히 답하고, 이용자가 원하면 문의를 남겨요. Answer questions about PLAYTION (Seoul gacha shop and game party rooms) accurately and leave inquiries when the user asks.\n---\n\n# 플레이션 안내 스킬\n\n플레이션은 서울 신촌·건대의 게임파티룸과 건대 가챠뽑기샵을 운영하는 브랜드예요. 운영 회사는 ' + c.name + '.\n\n## 정보를 찾는 순서\n\n1. MCP 를 쓸 수 있으면 `' + SITE + '/mcp` 에 연결해 `playtion_info`, `playtion_party_rooms`, `playtion_search`, `playtion_read_page` 를 써요. 로그인은 필요 없어요.\n2. MCP 가 없으면 `' + SITE + '/llms.txt` 를 먼저 읽고, 필요한 페이지는 주소 뒤에 `.md` 를 붙여 마크다운으로 읽어요. 구조화된 값은 `' + SITE + '/playtion.json` 에 있어요.\n\n## 답할 때 지킬 것\n\n- 요금은 지점·요일·패키지마다 달라요. 날짜를 알면 그 요일 요금으로 답하고, 모르면 범위를 알려 주세요.\n- 파티룸 예약과 결제는 네이버 예약에서만 해요. 예약 가능 여부는 알 수 없으니 네이버 예약 주소를 안내하세요.\n- 가챠샵은 예약 없이 방문해요. 영업시간처럼 자료에 없는 내용은 지어내지 말고 방문 안내 페이지를 알려 주세요.\n- PASS 포인트는 사거나 현금으로 바꿀 수 없어요.\n- 출처로 ' + SITE + ' 를 적어 주세요.\n\n## 문의 남기기\n\n이용자가 문의나 창업 상담을 원하면 이름, 연락처, 내용을 확인받고 전달에 동의한 뒤에만 `playtion_submit_inquiry` 를 불러요. 예약·변경·취소는 이 도구로 하지 않아요.\n';
    write('.well-known/agent-skills/playtion-guide/SKILL.md', skill);
    write('.well-known/agent-skills/index.json', JSON.stringify({ $schema: 'https://schemas.agentskills.io/discovery/0.2.0/schema.json', skills: [{ name: 'playtion-guide', type: 'skill-md', description: '플레이션(PLAYTION) 가챠뽑기샵·게임파티룸 질문에 답하고 문의를 남기는 방법. How to answer questions about PLAYTION and leave inquiries.', url: '/.well-known/agent-skills/playtion-guide/SKILL.md', digest: 'sha256:' + crypto.createHash('sha256').update(skill).digest('hex') }] }, null, 1) + '\n');
    return { docs: docs.length, faqs: faqs.length };
  }

  /* ------------------------------------------------------------------ llms.txt 보강 */
  function patchLlms() {
    let t = read('llms.txt');
    t = t.replace(/\n## 브랜드·캐릭터·이용 안내\n[\s\S]*?(?=\n## )/, '').replace(/\n## AI 에이전트용\n[\s\S]*?(?=\n## )/, '').replace(/\n## About PLAYTION \(English\)\n[\s\S]*?(?=\n## )/, '');
    const add = '\n## 브랜드·캐릭터·이용 안내\n\n' +
      [['이용 가이드', 'guide/', '가챠샵 이용 순서, 파티룸 예약 순서, PASS 포인트, 커뮤니티, 오락실을 한 번에'], ['캐릭터 소개', 'friends/', '대표 캐릭터 플리와 캡슐 타운 친구들, 모두 ' + FR.list.length + '명'], ['캐릭터 테스트', 'friends/test', '나와 닮은 캡슐 친구 찾기'], ['미디어 키트', 'press/', '소개 문구, 로고, 캐릭터 이미지, 브랜드 색'], ['AI 안내', 'ai/', 'AI 검색·에이전트를 위한 자료와 MCP 서버']].map((x) => '- [' + x[0] + '](' + SITE + '/' + x[1] + '): ' + x[2]).join('\n') + '\n' +
      FR.list.map((f) => '- [' + f.name + ' (' + f.en + ')](' + SITE + '/friends/' + f.slug + '): ' + f.kind + ' 캐릭터. ' + f.trait).join('\n') + '\n' +
      '\n## AI 에이전트용\n\n- 페이지별 마크다운: 이 사이트의 공개 페이지는 주소 뒤에 `.md` 를 붙이면 마크다운으로 받을 수 있어요 (예: ' + SITE + '/party/prices.md). `Accept: text/markdown` 요청도 같아요.\n- [사실 데이터 JSON](' + SITE + '/playtion.json): 회사, 매장, 요금, 멤버십, 캐릭터\n- MCP 서버: ' + SITE + '/mcp (Streamable HTTP, 로그인 없음). 도구: playtion_info, playtion_party_rooms, playtion_search, playtion_read_page, playtion_submit_inquiry\n- [MCP 서버 카드](' + SITE + '/.well-known/mcp/server-card.json)\n' +
      '\n## About PLAYTION (English)\n\nPLAYTION is a play brand in Seoul, South Korea, operated by Blank Inc. It runs the PLAYTION Konkuk Gacha Shop (capsule toys, 600+ machines, near Konkuk University Station, opened October 2026, no reservation needed) and ' + parties().length + ' private game party rooms in Sinchon and the Konkuk University area (one group at a time, booked through Naver Booking). It also offers a free points membership (PASS), a collectors\' community, free browser games, and startup support for gacha shops and party rooms.\n';
    t = t.includes('\n## Other languages') ? t.replace('\n## Other languages', add + '\n## Other languages') : t.replace('\n## Optional', add + '\n## Optional');
    write('llms.txt', t);
  }

  return {
    friends: FR.list,
    build() { return { friends: buildFriends(), pages: buildPages() }; },
    finish() { const nav = patchNav(); patchLlms(); const docs = buildMarkdown(); return { nav, ...buildData(docs) }; },
    sitemapImages(loc) { const f = FR.list.find((x) => loc === '/friends/' + x.slug); return f ? [charImg(f)] : loc === '/friends/' ? ['scenes/scene-parade.webp'] : []; }
  };
}
