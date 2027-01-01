/* =====================================================================
   PLAY GACHA — 추첨 엔진과 데이터 연결 (playgacha-db.js)
   ---------------------------------------------------------------------
   화면(pages/playgacha.js)은 PLT.pg 의 state · draw · craft · claim 만 부르고,
   어디서 추첨하는지는 이 파일이 정해요.

   · live    : 실서비스. Supabase 의 plt_pg_ 함수(supabase/playgacha.sql)가 추첨하고 포인트를 빼요.
   · demo    : 체험 모드. 이 브라우저의 체험 장부에서 포인트를 빼요.
   · taste   : 로그인 전 맛보기. 가상 포인트로 돌려 보고, 결과는 계정에 남지 않아요.
   · preview : 실서비스인데 서버 함수를 아직 설치하지 않았을 때. 미리보기 주소에서만 가상 포인트로 화면을 확인해요.
               (실제 주소 playtion.kr 에서는 '준비 중' 안내만 보여요)

   아래 roll() 의 추첨 순서는 playgacha.sql 의 plt_pg_draw 와 같은 순서예요.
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
    /* 확률표 — 화면에 그대로 공개하는 숫자 (피규어는 종류별 확률까지) */
    odds: function (m) {
      var sum = cfg.total(m);
      return (m.table || []).map(function (r) {
        var pct = r.p / sum * 100, o = { kind: r.kind, pct: pct };
        if (r.kind === 'figure') { var list = cfg.figuresOf(r.tier); o.tier = r.tier; o.count = list.length; o.each = list.length ? pct / list.length : 0; o.label = cfg.tier(r.tier).name + ' 피규어'; }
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
    if (row.kind === 'figure') {
      var list = cfg.figuresOf(row.tier), f = list[Math.floor(rnd() * list.length)];
      var had = st.owned[f.id] > 0, sh = had ? ((C.shards || {}).dup || {})[f.tier] || 0 : 0;
      st.owned[f.id] = (st.owned[f.id] || 0) + 1; st.shards += sh;
      out = { kind: 'figure', id: f.id, tier: f.tier, isNew: !had, shards: sh };
    } else if (row.kind === 'points') {
      out = { kind: 'points', points: row.points };
    } else {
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
  function blank(v) { return { shards: 0, pityR: 0, pityS: 0, streak: 0, lastDaily: '', paidDay: '', paidCount: 0, visitDay: '', owned: {}, claims: [], history: [], wins: [], vpoints: v || 0, vday: '' }; }
  function Local(kind) {
    var kit = PLT.db && PLT.db._kit, self = this;
    this.kind = kind;
    function member() { return kind === 'demo' && kit ? kit.me() : null; }
    function key() { var m = member(); return kind === 'demo' ? (m ? 'm:' + m.id : 'taste') : kind; }
    function all() { return PLT.ls.get(LKEY, {}) || {}; }
    function load() {
      var a = all(), k = key(), st = a[k];
      var start = k === 'preview' ? 3000 : 500;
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
    function checkedIn(st) {
      if (key() === 'preview') return true;                    // 미리 보기에서는 건대 머신도 열어 둬요
      var m = member(); if (!m) return false;
      return kit.data().checkins.some(function (c) { return c.memberId === m.id && c.day === today(); });
    }
    function weekWins(st, id) { var w = weekStart(); return st.wins.filter(function (x) { return x.id === id && x.at >= w; }).length; }
    function view(st) {
      var streak = (st.lastDaily === today() || st.lastDaily === yesterday()) ? st.streak : 0;
      var stock = {}, mine = {};
      (C.prizes || []).forEach(function (p) { mine[p.id] = weekWins(st, p.id); stock[p.id] = Math.max(0, (p.weekly || 0) - mine[p.id]); });
      var m = member();
      return {
        backend: key() === 'taste' ? 'taste' : kind, member: !!m, nick: m ? m.nick : '', points: points(st), shards: st.shards,
        pity: { r: st.pityR, s: st.pityS }, streak: streak, streakToday: st.lastDaily === today(),
        free: { daily: st.lastDaily !== today(), visit: checkedIn(st) && st.visitDay !== today() }, visitUnlocked: checkedIn(st),
        paidLeft: Math.max(0, ((C.limits || {}).paidPerDay || 50) - (st.paidDay === today() ? st.paidCount : 0)),
        owned: st.owned, claims: st.claims, stock: stock, myPrizeWeek: mine,
        recent: st.history.filter(notable).slice(0, 8).map(function (h) { var o = {}; for (var k in h) o[k] = h[k]; o.nick = m ? m.nick : '나'; return o; }),
        history: st.history.slice(0, 40)
      };
    }
    this.state = function () { return Promise.resolve(view(load())); };
    this.draw = function (machineId, count) {
      var m = cfg.machine(machineId), st = load(), t = today();
      if (!m) return Promise.reject(fail('머신을 다시 골라 주세요.'));
      count = m.paid ? (count === 10 ? 10 : 1) : 1;
      var cost = 0, ctx = { streakHit: false, prizeOk: function (p) {
        if (p.sample && PLT.mode === 'live' && key() === 'taste') return false;   // 실서비스 맛보기는 진짜와 똑같이: '예시' 경품은 나오지 않아요
        return (p.weekly || 0) - weekWins(st, p.id) > 0 && weekWins(st, p.id) < (p.perMember || 1);
      } };
      if (m.paid) {
        cost = count === 10 ? (C.cost || {}).ten : (C.cost || {}).one;
        var used = st.paidDay === t ? st.paidCount : 0, cap = (C.limits || {}).paidPerDay || 50;
        if (used + count > cap) return Promise.reject(fail(used >= cap ? '오늘은 ' + cap + '번을 모두 돌렸어요. 내일 또 만나요.' : '오늘은 ' + (cap - used) + '번 더 돌릴 수 있어요.'));
        if (points(st) < cost) return Promise.reject(fail('포인트가 ' + PLT.pt(cost - points(st)) + ' 모자라요.'));
      } else if (m.unlock === 'checkin') {
        if (!checkedIn(st)) return Promise.reject(fail('오늘 건대 가챠샵에서 체크인하면 열려요.'));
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
        st.history.unshift({ at: now, machine: m.id, kind: r.kind, ref: r.id || r.fallback || '', tier: r.tier || '', points: r.points || 0, flags: (r.forced || '') + (r.kind === 'figure' && !r.isNew ? ' dup' : '') });
        results.push(r);
      }
      if (won) addPoints(st, won, C.name + ' · 포인트 캡슐');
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
    this.claim = function (setId) {
      var st = load(), s = byId(C.sets, setId);
      if (!s) return Promise.reject(fail('보상을 다시 골라 주세요.'));
      if (st.claims.indexOf(s.id) >= 0) return Promise.reject(fail('이미 받은 보상이에요.'));
      if (!cfg.setDone(s, st.owned)) return Promise.reject(fail('아직 다 모으지 못했어요.'));
      st.claims.push(s.id); addPoints(st, s.points || 0, C.name + ' · ' + s.title);
      store(st); if (member()) kit.save();
      return Promise.resolve({ set: s.id, points: s.points || 0, state: view(st) });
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
    function norm(s) { s = s || {}; s.backend = 'live'; s.owned = s.owned || {}; s.claims = s.claims || []; s.stock = s.stock || {}; s.myPrizeWeek = s.myPrizeWeek || {}; s.recent = s.recent || []; s.history = s.history || []; s.pity = s.pity || { r: 0, s: 0 }; s.free = s.free || {}; return s; }
    function after(r) { r.state = norm(r.state); if (PLT.me && typeof r.state.points === 'number') { PLT.me.points = r.state.points; PLT.emit('auth', PLT.me); } return r; }
    this.state = function () { return rpc('plt_pg_state').then(norm); };
    this.draw = function (machineId, count) { return rpc('plt_pg_draw', { p_machine: machineId, p_count: count === 10 ? 10 : 1 }).then(after); };
    this.craft = function (figId) { return rpc('plt_pg_craft', { p_figure: figId }).then(after); };
    this.claim = function (setId) { return rpc('plt_pg_claim', { p_set: setId }).then(after); };
    this.refill = function () { return Promise.resolve(null); };
  }

  /* ---------- 어디서 추첨할지 고르기 ---------- */
  var backend = null, serverRecent = [];
  function choose() {
    if (backend) return Promise.resolve(backend);
    return PLT.ready.catch(function () { return null; }).then(function (me) {
      if (PLT.mode !== 'live' || PLT.offline || !PLT.sb) { backend = new Local('demo'); return backend; }
      var live = new Live();
      return live.state().then(function (s) {
        serverRecent = s.recent || [];
        backend = me ? live : new Local('taste');        // 로그인 전에는 맛보기
        backend.first = me ? s : null;
        return backend;
      }, function (e) {
        if (!e.notInstalled) throw e;
        /* 서버 함수를 아직 설치하지 않았을 때: 실제 주소(playtion.kr)에서는 '준비 중'으로 닫아 두고,
           미리보기 주소(*.pages.dev)나 내 컴퓨터에서만 가상 포인트로 화면을 확인해요 */
        var host = ''; try { host = new URL(PLT.S.siteUrl).hostname; } catch (x) { host = ''; }
        if (host && (location.hostname === host || location.hostname === 'www.' + host)) { var c = fail('플레이 가챠는 문 열 준비를 하고 있어요.'); c.closed = true; throw c; }
        backend = new Local('preview'); return backend;
      });
    });
  }
  function withRecent(s) { if (s && s.backend === 'taste' && serverRecent.length) s.recent = serverRecent; return s; }

  PLT.pg = {
    cfg: cfg, roll: roll, Local: Local, notable: notable,
    state: function () { return choose().then(function (b) { if (b.first) { var s = b.first; b.first = null; return s; } return b.state(); }).then(withRecent); },
    draw: function (machineId, count) { return choose().then(function (b) { return b.draw(machineId, count); }).then(function (r) { withRecent(r.state); return r; }); },
    craft: function (figId) { return choose().then(function (b) { return b.craft(figId); }); },
    claim: function (setId) { return choose().then(function (b) { return b.claim(setId); }); },
    refill: function () { return choose().then(function (b) { return b.refill(); }); }
  };
})();
