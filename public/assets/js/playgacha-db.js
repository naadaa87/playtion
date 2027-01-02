/* =====================================================================
   PLAY GACHA — 추첨 엔진과 데이터 연결 (playgacha-db.js)
   ---------------------------------------------------------------------
   화면(pages/playgacha.js)은 PLT.pg 의 state · draw · craft · claim 만 부르고,
   어디서 추첨하는지는 이 파일이 정해요.

   · live    : 실서비스. Supabase 의 plt_pg_ 함수(supabase/playgacha.sql)가 추첨하고 포인트를 빼요.
   · demo    : 체험 모드. 이 브라우저의 체험 장부에서 포인트를 빼요.
   · taste   : 로그인 전 맛보기. 가상 포인트로 돌려 보고, 결과는 계정에 남지 않아요.
               (서버 함수를 아직 설치하지 않은 실제 주소에서는 회원도 맛보기로만 돌려요)
   · preview : 서버 함수를 설치하기 전, 미리보기 주소(*.pages.dev)에서 가상 포인트로 화면을 확인해요.

   아래 roll() · grant() 의 추첨 순서는 playgacha.sql 의 plt_pg_draw · play_grant 와 같아요.
   한쪽을 고치면 다른 쪽도 같이 고쳐 주세요.
   ===================================================================== */
(function () {
  'use strict';
  var PLT = window.PLT, C = window.PLT_PG || {};
  var DAY = 864e5, LKEY = 'pg-local-v1';
  function byId(list, id) { for (var i = 0; i < (list || []).length; i++) if (list[i].id === id) return list[i]; return null; }
  function today() { return PLT.ymd(); }
  function yesterday() { return PLT.addDays(today(), -1); }
  function weekStart() { var d = new Date(); var k = (d.getDay() + 6) % 7; d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - k); return d.getTime(); }
  function fail(m) { return PLT.fail(m); }
  /* 픽업 순서를 세는 기준 — epoch(월요일)부터 지난 날 수 */
  function daysIn() { var e = (C.pickup || {}).epoch; if (!e) return 0; return Math.max(0, Math.floor((Date.parse(today() + 'T00:00:00Z') - Date.parse(e + 'T00:00:00Z')) / DAY)); }

  /* ---------- 규칙 읽기 (화면과 함께 씀) ---------- */
  var cfg = {
    data: C,
    machine: function (id) { return byId(C.machines, id); },
    figure: function (id) { return byId(C.figures, id); },
    tier: function (id) { return byId(C.tiers, id) || { id: id, name: id, color: '#111' }; },
    prize: function (id) { return byId(C.prizes, id); },
    figuresOf: function (tier) { return (C.figures || []).filter(function (f) { return tier === 'all' || f.tier === tier; }); },
    total: function (m) { return (m.table || []).reduce(function (a, r) { return a + r.p; }, 0); },
    img: function (f, small) { return PLT.url('assets/img/arcade/ch/' + (small ? 's/' : '') + f.img + '.webp'); },
    setDone: function (set, owned) { return cfg.figuresOf(set.tier).every(function (f) { return owned[f.id] > 0; }); },
    weight: function () { return Math.max(1, (C.pickup || {}).weight || 1); },
    /* 이번 주 픽업 — 등급마다 figures 에 적힌 순서대로 한 종류씩 (playgacha.sql 의 play_pickup 과 같은 계산) */
    pickupNow: function () {
      var idx = Math.floor(daysIn() / 7), out = {};
      if (cfg.weight() <= 1) return out;
      (C.tiers || []).forEach(function (t) { var list = cfg.figuresOf(t.id); if (list.length > 1) out[t.id] = list[idx % list.length].id; });
      return out;
    },
    pickupLeft: function () { return 7 - (daysIn() % 7); },          // 픽업이 바뀌기까지 남은 날 (오늘 포함)
    star: function (qty) { var n = 0; (C.stars || [1]).forEach(function (t) { if (qty >= t) n++; }); return n; },
    /* 확률표 — 화면에 그대로 공개하는 숫자. pickup 은 { 등급: 피규어 id } */
    odds: function (m, pickup) {
      var sum = cfg.total(m), w = cfg.weight(); pickup = pickup || {};
      return (m.table || []).map(function (r) {
        var pct = r.p / sum * 100, o = { kind: r.kind, pct: pct };
        if (r.kind === 'figure') {
          var list = cfg.figuresOf(r.tier), pk = list.some(function (f) { return f.id === pickup[r.tier]; }) ? pickup[r.tier] : '', parts = list.length - 1 + (pk ? w : 1);
          o.tier = r.tier; o.count = list.length; o.label = cfg.tier(r.tier).name + ' 피규어';
          o.each = list.length ? pct / (pk ? parts : list.length) : 0; o.pick = pk; o.pickPct = pk ? pct * w / parts : 0;
        }
        else if (r.kind === 'points') { o.points = r.points; o.label = PLT.pt(r.points) + ' 포인트 캡슐'; }
        else { var p = cfg.prize(r.prize) || {}; o.prize = r.prize; o.label = p.title || '골든 캡슐'; o.sample = !!p.sample; o.fallback = p.fallback || 0; }
        return o;
      });
    }
  };

  /* ---------- 한 번 뽑기 (playgacha.sql 의 plt_pg_draw 와 같은 순서) ---------- */
  function pickRow(rows, rnd) {
    var sum = rows.reduce(function (a, r) { return a + r.p; }, 0), x = rnd() * sum, acc = 0;
    for (var i = 0; i < rows.length; i++) { acc += rows[i].p; if (x < acc) return rows[i]; }
    return rows[rows.length - 1];
  }
  /* 그 등급 피규어 하나를 주기 — 이번 주 픽업은 weight 배 (playgacha.sql 의 play_grant) */
  function grant(tier, st, ctx, rnd) {
    var list = cfg.figuresOf(tier), pk = (ctx.pickup || {})[tier], w = cfg.weight();
    var f = pickRow(list.map(function (x) { return { f: x, p: x.id === pk ? w : 1 }; }), rnd).f;
    var had = st.owned[f.id] > 0, sh = had ? ((C.shards || {}).dup || {})[f.tier] || 0 : 0;
    st.owned[f.id] = (st.owned[f.id] || 0) + 1; st.shards += sh;
    return { kind: 'figure', id: f.id, tier: f.tier, isNew: !had, shards: sh, qty: st.owned[f.id], pick: f.id === pk };
  }
  function roll(m, st, ctx, rnd) {
    rnd = rnd || Math.random;
    var P = C.pity || {}, row = null, forced = '';
    var rareUp = (m.table || []).filter(function (r) { return r.kind === 'figure' && r.tier !== 'n'; });
    var secret = (m.table || []).filter(function (r) { return r.kind === 'figure' && r.tier === 's'; });
    if (m.pity && P.secret && st.pityS + 1 >= P.secret && secret.length) { row = secret[0]; forced = 'secret'; }
    else if (m.pity && P.rare && st.pityR + 1 >= P.rare && rareUp.length) { row = pickRow(rareUp, rnd); forced = 'rare'; }
    else if (ctx.streakHit && rareUp.length) { row = pickRow(rareUp, rnd); forced = 'streak'; }
    else row = pickRow(m.table, rnd);

    var out;
    if (row.kind === 'figure') out = grant(row.tier, st, ctx, rnd);
    else if (row.kind === 'points') out = { kind: 'points', points: row.points };
    else {
      var p = cfg.prize(row.prize);
      if (p && ctx.prizeOk(p)) out = { kind: 'prize', id: p.id, title: p.title, sample: !!p.sample };
      else out = { kind: 'points', points: (p && p.fallback) || 100, fallback: row.prize };
    }
    if (forced) out.forced = forced;
    if (m.pity) {
      var hitR = out.kind === 'figure' && out.tier !== 'n', hitS = out.kind === 'figure' && out.tier === 's';
      st.pityR = hitR ? 0 : st.pityR + 1;
      st.pityS = hitS ? 0 : st.pityS + 1;
    }
    return out;
  }

  /* ---------- 이 브라우저에만 남는 엔진 (demo · taste · preview) ---------- */
  function blank(v) { return { shards: 0, pityR: 0, pityS: 0, streak: 0, lastDaily: '', paidDay: '', paidCount: 0, visitDay: '', total: 0, owned: {}, claims: [], history: [], wins: [], vpoints: v || 0, fameAt: '' }; }
  function Local(kind, soft) {
    var kit = PLT.db && PLT.db._kit, self = this;
    this.kind = kind;
    function member() { return kind === 'demo' && kit ? kit.me() : null; }
    function key() { var m = member(); return kind === 'demo' ? (m ? 'm:' + m.id : 'taste') : kind; }
    function all() { return PLT.ls.get(LKEY, {}) || {}; }
    function load() {
      var a = all(), k = key(), st = a[k], start = k === 'preview' ? 3000 : 500;
      if (!st) st = blank(start);
      var b = blank(start); for (var f in b) if (st[f] === undefined) st[f] = b[f];
      return st;
    }
    function store(st) { var a = all(); st.history = st.history.slice(0, 60); st.wins = st.wins.slice(-40); a[key()] = st; PLT.ls.set(LKEY, a); }
    function virtual() { return !member(); }
    function points(st) { var m = member(); return m ? kit.wallet(m).points : st.vpoints; }
    function addPoints(st, n, memo) {
      if (!n) return;
      var m = member();
      if (m) kit.ledger(m.id, { type: n > 0 ? 'gacha' : 'use', points: n, memo: memo });
      else st.vpoints += n;
    }
    function checkedIn() {
      if (key() === 'preview') return true;                    // 미리 보기에서는 건대 머신도 열어 둬요
      var m = member(); if (!m) return false;
      return kit.data().checkins.some(function (c) { return c.memberId === m.id && c.day === today(); });
    }
    function weekWins(st, id) { var w = weekStart(); return st.wins.filter(function (x) { return x.id === id && x.at >= w; }).length; }
    function log(st, machineId, r) { st.history.unshift({ at: new Date().toISOString(), machine: machineId, kind: r.kind, ref: r.id || r.fallback || '', tier: r.tier || '', points: r.points || 0, flags: (r.forced || '') + (r.kind === 'figure' && !r.isNew ? ' dup' : '') }); }
    function view(st) {
      var streak = (st.lastDaily === today() || st.lastDaily === yesterday()) ? st.streak : 0;
      var stock = {}, mine = {}, m = member(), nick = m ? m.nick : '나';
      (C.prizes || []).forEach(function (p) { mine[p.id] = weekWins(st, p.id); stock[p.id] = Math.max(0, (p.weekly || 0) - mine[p.id]); });
      return {
        backend: key() === 'taste' ? 'taste' : kind, soft: !!soft, member: !!m, nick: m ? m.nick : '', points: points(st), shards: st.shards, total: st.total,
        pity: { r: st.pityR, s: st.pityS }, streak: streak, streakToday: st.lastDaily === today(),
        free: { daily: st.lastDaily !== today(), visit: checkedIn() && st.visitDay !== today() }, visitUnlocked: checkedIn(),
        paidLeft: Math.max(0, ((C.limits || {}).paidPerDay || 50) - (st.paidDay === today() ? st.paidCount : 0)),
        owned: st.owned, claims: st.claims, stock: stock, myPrizeWeek: mine, pickup: cfg.pickupNow(),
        fame: { count: st.fameAt && m ? 1 : 0, list: st.fameAt && m ? [{ nick: nick, at: st.fameAt }] : [] },
        recent: st.history.filter(notable).slice(0, 8).map(function (h) { var o = {}; for (var k in h) o[k] = h[k]; o.nick = nick; return o; }),
        history: st.history.slice(0, 40)
      };
    }
    this.state = function () { return Promise.resolve(view(load())); };
    this.draw = function (machineId, count) {
      var m = cfg.machine(machineId), st = load(), t = today();
      if (!m) return Promise.reject(fail('머신을 다시 골라 주세요.'));
      count = m.paid ? (count === 10 ? 10 : 1) : 1;
      var cost = 0, ctx = { streakHit: false, pickup: cfg.pickupNow(), prizeOk: function (p) {
        if (p.sample && PLT.mode === 'live' && key() === 'taste') return false;   // 실서비스 맛보기는 진짜와 똑같이: '예시' 경품은 나오지 않아요
        return (p.weekly || 0) - weekWins(st, p.id) > 0 && weekWins(st, p.id) < (p.perMember || 1);
      } };
      if (m.paid) {
        cost = count === 10 ? (C.cost || {}).ten : (C.cost || {}).one;
        var used = st.paidDay === t ? st.paidCount : 0, cap = (C.limits || {}).paidPerDay || 50;
        if (used + count > cap) return Promise.reject(fail(used >= cap ? '오늘은 ' + cap + '번을 모두 돌렸어요. 내일 또 만나요.' : '오늘은 ' + (cap - used) + '번 더 돌릴 수 있어요.'));
        if (points(st) < cost) return Promise.reject(fail('포인트가 ' + PLT.pt(cost - points(st)) + ' 모자라요.'));
      } else if (m.unlock === 'checkin') {
        if (!checkedIn()) return Promise.reject(fail('오늘 건대 가챠샵에서 체크인하면 열려요.'));
        if (st.visitDay === t) return Promise.reject(fail('오늘 건대 머신은 이미 돌렸어요.'));
      } else {
        if (st.lastDaily === t) return Promise.reject(fail('오늘 무료 뽑기는 이미 했어요. 내일 또 만나요.'));
        st.streak = st.lastDaily === yesterday() ? st.streak + 1 : 1;
        ctx.streakHit = !!(C.streak && C.streak.every && st.streak % C.streak.every === 0);
      }
      if (cost) addPoints(st, -cost, C.name + ' · ' + m.name + (count > 1 ? ' ×' + count : ''));
      var results = [], won = 0, now = new Date().toISOString();
      for (var i = 0; i < count; i++) {
        var r = roll(m, st, ctx);
        if (r.kind === 'points') won += r.points;
        if (r.kind === 'prize') {
          r.code = PLT.code('', 6); st.wins.push({ id: r.id, at: Date.now() });
          var mm = member();
          if (mm) {
            kit.data().entries.push({ id: PLT.uid('en'), memberId: mm.id, rewardId: 'pg:' + r.id, kind: 'prize', title: '[' + C.name + '] ' + r.title, qty: 1, cost: 0, status: 'ready', code: r.code, at: now, updatedAt: now, sample: !!r.sample });
            kit.note(mm.id, '골든 캡슐이 나왔어요', r.title + ' · 수령 코드 ' + r.code, 'pass/wallet#mine');
          }
        }
        log(st, m.id, r); results.push(r);
      }
      if (won) addPoints(st, won, C.name + ' · 포인트 캡슐');
      st.total += count;
      if (m.paid) { st.paidCount = (st.paidDay === t ? st.paidCount : 0) + count; st.paidDay = t; }
      else if (m.unlock === 'checkin') st.visitDay = t;
      else st.lastDaily = t;
      store(st); if (member()) kit.save();
      return Promise.resolve({ results: results, state: view(st) });
    };
    this.craft = function (figId) {
      var st = load(), f = cfg.figure(figId);
      if (!f) return Promise.reject(fail('피규어를 다시 골라 주세요.'));
      if (st.owned[f.id] > 0) return Promise.reject(fail('이미 가지고 있는 피규어예요.'));
      var need = ((C.shards || {}).craft || {})[f.tier] || 0;
      if (need <= 0) return Promise.reject(fail('조각으로 받을 수 없는 피규어예요.'));
      if (st.shards < need) return Promise.reject(fail('조각이 ' + (need - st.shards) + '개 모자라요.'));
      st.shards -= need; st.owned[f.id] = 1;
      st.history.unshift({ at: new Date().toISOString(), machine: 'craft', kind: 'figure', ref: f.id, tier: f.tier, points: 0, flags: 'craft' });
      store(st); return Promise.resolve({ figure: f.id, state: view(st) });
    };
    /* 모으기 보상과 뽑기 마일리지 — 둘 다 한 번씩만 */
    this.claim = function (id) {
      var st = load(), s = byId(C.sets, id), mile = byId(C.miles, id), out = { set: id, points: 0, shards: 0, results: [] };
      if (!s && !mile) return Promise.reject(fail('보상을 다시 골라 주세요.'));
      if (st.claims.indexOf(id) >= 0) return Promise.reject(fail('이미 받은 보상이에요.'));
      if (s) {
        if (!cfg.setDone(s, st.owned)) return Promise.reject(fail('아직 다 모으지 못했어요.'));
        out.points = s.points || 0; addPoints(st, out.points, C.name + ' · ' + s.title);
        if (s.tier === 'all') st.fameAt = new Date().toISOString();
      } else {
        if (st.total < mile.at) return Promise.reject(fail('아직 ' + (mile.at - st.total) + '번 더 돌려야 해요.'));
        if (mile.points) { out.points = mile.points; addPoints(st, mile.points, C.name + ' · 마일리지 ' + mile.at + '번'); }
        if (mile.shards) { out.shards = mile.shards; st.shards += mile.shards; }
        if (mile.figure) { var r = grant(mile.figure, st, { pickup: cfg.pickupNow() }, Math.random); r.forced = 'mile'; log(st, 'mile', r); out.results.push(r); }
      }
      st.claims.push(id);
      store(st); if (member()) kit.save();
      out.state = view(st);
      return Promise.resolve(out);
    };
    /* 맛보기·미리 보기 포인트 다시 채우기 */
    this.refill = function () { if (!virtual()) return Promise.resolve(null); var st = load(); st.vpoints = key() === 'preview' ? 3000 : 500; store(st); return Promise.resolve(view(st)); };
    this.reset = function () { var a = all(); delete a[key()]; PLT.ls.set(LKEY, a); return self.state(); };
  }
  function notable(h) { return h.kind === 'prize' || (h.kind === 'figure' && (h.tier === 'sr' || h.tier === 's')) || (h.kind === 'points' && h.points >= 500); }

  /* ---------- 실서비스 (Supabase) ---------- */
  function Live() {
    var sb = PLT.sb;
    this.kind = 'live';
    function rpc(fn, args) {
      return sb.rpc(fn, args || {}).then(function (r) {
        if (r.error) {
          var msg = String(r.error.message || ''), code = String(r.error.code || '');
          if (code === 'PGRST202' || code === '42883' || /could not find the function|does not exist/i.test(msg)) { var e = fail('플레이 가챠 서버가 아직 준비되지 않았어요.'); e.notInstalled = true; throw e; }
          console.warn(fn, r.error);
          throw fail(/[가-힣]/.test(msg) ? msg : (/JWT/i.test(msg) ? '로그인 시간이 끝났어요. 다시 로그인해 주세요.' : '처리하지 못했어요. 잠시 뒤에 다시 시도해 주세요.'));
        }
        return r.data;
      });
    }
    function norm(s) {
      s = s || {}; s.backend = 'live'; s.owned = s.owned || {}; s.claims = s.claims || []; s.stock = s.stock || {}; s.myPrizeWeek = s.myPrizeWeek || {};
      s.recent = s.recent || []; s.history = s.history || []; s.pity = s.pity || { r: 0, s: 0 }; s.free = s.free || {};
      s.total = s.total || 0; s.pickup = s.pickup || {}; s.fame = s.fame || { count: 0, list: [] };
      return s;
    }
    function after(r) { r.state = norm(r.state); r.results = r.results || []; if (PLT.me && typeof r.state.points === 'number') { PLT.me.points = r.state.points; PLT.emit('auth', PLT.me); } return r; }
    this.state = function () { return rpc('plt_pg_state').then(norm); };
    this.draw = function (machineId, count) { return rpc('plt_pg_draw', { p_machine: machineId, p_count: count === 10 ? 10 : 1 }).then(after); };
    this.craft = function (figId) { return rpc('plt_pg_craft', { p_figure: figId }).then(after); };
    this.claim = function (id) { return rpc('plt_pg_claim', { p_set: id }).then(after); };
    this.refill = function () { return Promise.resolve(null); };
  }

  /* ---------- 어디서 추첨할지 고르기 ---------- */
  var backend = null, server = null;
  function choose() {
    if (backend) return Promise.resolve(backend);
    return PLT.ready.catch(function () { return null; }).then(function (me) {
      if (PLT.mode !== 'live' || PLT.offline || !PLT.sb) { backend = new Local('demo'); return backend; }
      var live = new Live();
      return live.state().then(function (s) {
        server = s;
        backend = me ? live : new Local('taste');        // 로그인 전에는 맛보기
        backend.first = me ? s : null;
        return backend;
      }, function (e) {
        if (!e.notInstalled) throw e;
        /* 서버 함수를 아직 설치하지 않았을 때: 미리보기 주소(*.pages.dev)나 내 컴퓨터에서는 '미리 보기',
           실제 주소(playtion.kr)에서는 누구나 맛보기로만 돌려요. 포인트는 빠지지 않고 결과도 남지 않아요. */
        var host = ''; try { host = new URL(PLT.S.siteUrl).hostname; } catch (x) { host = ''; }
        var real = host && (location.hostname === host || location.hostname === 'www.' + host);
        backend = real ? new Local('taste', true) : new Local('preview'); return backend;
      });
    });
  }
  /* 맛보기 화면에도 서버의 소식(최근 당첨·명예의 전당·남은 수량·이번 주 픽업)은 진짜를 보여 줘요 */
  function withServer(s) {
    if (s && s.backend === 'taste' && server) { s.recent = server.recent || []; s.fame = server.fame || s.fame; s.stock = server.stock || s.stock; if (server.pickup) s.pickup = server.pickup; }
    return s;
  }

  PLT.pg = {
    cfg: cfg, roll: roll, grant: grant, Local: Local, notable: notable,
    state: function () { return choose().then(function (b) { if (b.first) { var s = b.first; b.first = null; return s; } return b.state(); }).then(withServer); },
    draw: function (machineId, count) { return choose().then(function (b) { return b.draw(machineId, count); }).then(function (r) { withServer(r.state); return r; }); },
    craft: function (figId) { return choose().then(function (b) { return b.craft(figId); }).then(function (r) { withServer(r.state); return r; }); },
    claim: function (id) { return choose().then(function (b) { return b.claim(id); }).then(function (r) { withServer(r.state); return r; }); },
    refill: function () { return choose().then(function (b) { return b.refill(); }).then(withServer); }
  };
})();
