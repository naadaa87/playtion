/* =====================================================================
   플레이 가챠 규칙 점검 · 서버 기본 규칙 만들기
   ---------------------------------------------------------------------
   node tools/playgacha/build.mjs          확률표 합계를 확인하고 supabase/playgacha.sql 의 기본 규칙을 다시 씀
   node tools/playgacha/build.mjs --sim    여기에 더해 머신마다 20만 번 돌려서 실제 비율을 보여 줌
   data/playgacha.js 를 고친 뒤 한 번 돌려 주세요.
   ===================================================================== */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

/* 화면용 설명을 뺀, 서버 추첨에 필요한 규칙만 */
export function snapshot(cfg) {
  const o = {};
  for (const k of ['name', 'season', 'cost', 'limits', 'pity', 'streak', 'pickup', 'miles', 'shards', 'prizeRules']) if (cfg[k] !== undefined) o[k] = cfg[k];
  o.figures = (cfg.figures || []).map((f) => ({ id: f.id, tier: f.tier, name: f.name }));
  o.machines = (cfg.machines || []).map((m) => ({ id: m.id, name: m.name, paid: !!m.paid, pity: !!m.pity, free: m.free || 0, unlock: m.unlock || '', table: m.table }));
  o.sets = (cfg.sets || []).map((s) => ({ id: s.id, tier: s.tier, title: s.title, points: s.points || 0 }));
  o.prizes = (cfg.prizes || []).map((p) => ({ id: p.id, title: p.title, weekly: p.weekly || 0, perMember: p.perMember || 1, fallback: p.fallback || 0, value: p.value || 0, sample: !!p.sample }));
  return o;
}

const win = {};
vm.runInNewContext(read('public/data/playgacha.js'), { window: win });
const C = win.PLT_PG;
if (!C) throw new Error('public/data/playgacha.js 에서 PLT_PG 를 찾지 못했어요.');

/* ---------- 점검 ---------- */
const errs = [];
const tiers = new Set((C.tiers || []).map((t) => t.id));
const figs = C.figures || [];
const ids = new Set();
for (const f of figs) { if (ids.has(f.id)) errs.push('피규어 id 가 겹쳐요: ' + f.id); ids.add(f.id); if (!tiers.has(f.tier)) errs.push('없는 등급이에요: ' + f.id + ' → ' + f.tier); }
for (const m of C.machines || []) {
  const sum = m.table.reduce((a, r) => a + r.p, 0);
  if (Math.abs(sum - 100) > 1e-6) errs.push(m.name + ' 확률 합계가 100 이 아니에요: ' + sum.toFixed(4));
  for (const r of m.table) {
    if (!(r.p > 0)) errs.push(m.name + ' 에 0 이하 확률이 있어요');
    if (r.kind === 'figure' && !figs.some((f) => f.tier === r.tier)) errs.push(m.name + ': ' + r.tier + ' 등급 피규어가 없어요');
    if (r.kind === 'prize' && !(C.prizes || []).some((p) => p.id === r.prize)) errs.push(m.name + ': 없는 경품이에요 → ' + r.prize);
    if (!['figure', 'points', 'prize'].includes(r.kind)) errs.push(m.name + ': 모르는 종류 → ' + r.kind);
  }
  if (m.paid && !m.pity) console.warn('· ' + m.name + ' 은 천장이 꺼져 있어요.');
}
if (C.pickup && C.pickup.epoch && new Date(C.pickup.epoch + 'T00:00:00Z').getUTCDay() !== 1) errs.push('pickup.epoch 는 월요일이어야 해요: ' + C.pickup.epoch);
for (const mi of C.miles || []) { if (!(mi.at > 0)) errs.push('마일리지 ' + mi.id + ' 의 at 을 확인해 주세요'); if (mi.figure && !figs.some((f) => f.tier === mi.figure)) errs.push('마일리지 ' + mi.id + ': ' + mi.figure + ' 등급 피규어가 없어요'); if ((C.sets || []).some((x) => x.id === mi.id)) errs.push('마일리지 id 가 모으기 보상과 겹쳐요: ' + mi.id); }
for (const s of C.sets || []) if (s.tier !== 'all' && !figs.some((f) => f.tier === s.tier)) errs.push('모으기 보상 ' + s.id + ' 의 등급에 피규어가 없어요');
if (errs.length) { console.error('규칙을 확인해 주세요:\n - ' + errs.join('\n - ')); process.exit(1); }

/* ---------- 머신별 기대값 ---------- */
const pct = (n) => (Math.round(n * 1000) / 1000) + '%';
for (const m of C.machines) {
  const ev = m.table.reduce((a, r) => a + (r.kind === 'points' ? r.points * r.p / 100 : 0), 0);
  const fig = m.table.filter((r) => r.kind === 'figure').reduce((a, r) => a + r.p, 0);
  const prz = m.table.filter((r) => r.kind === 'prize').reduce((a, r) => a + r.p, 0);
  const cost = m.paid ? C.cost.one : 0;
  console.log(`${m.name}: 피규어 ${pct(fig)} · 포인트 캡슐 ${pct(100 - fig - prz)} · 골든 캡슐 ${pct(prz)} · 1회 평균 포인트 ${ev.toFixed(1)}P` + (cost ? ` (1회 ${cost}P 대비 ${(ev / cost * 100).toFixed(0)}%)` : ''));
}

/* ---------- 서버 기본 규칙 블록 ---------- */
const sqlPath = 'supabase/playgacha.sql';
let sql = read(sqlPath);
const json = JSON.stringify(snapshot(C));
if (json.includes('$pg$')) throw new Error('규칙에 $pg$ 가 들어 있어요.');
const block = "-- >>> playgacha-config\ninsert into private.config (key, value) values ('playgacha', $pg$" + json + "$pg$::jsonb)\n  on conflict (key) do update set value = excluded.value, updated_at = now();\n-- <<< playgacha-config";
const re = /-- >>> playgacha-config[\s\S]*?-- <<< playgacha-config/;
if (!re.test(sql)) throw new Error(sqlPath + ' 에서 기본 규칙 자리를 찾지 못했어요.');
sql = sql.replace(re, () => block);
fs.writeFileSync(path.join(ROOT, sqlPath), sql);
console.log('기본 규칙을 ' + sqlPath + ' 에 썼어요.');

/* ---------- 시뮬레이션 ---------- */
if (process.argv.includes('--sim')) {
  const store = {};
  const PLT = {
    ymd: () => '2027-01-02', addDays: () => '2027-01-01', pt: (n) => n + 'P', url: (p) => p, fail: (m) => new Error(m), code: () => 'TEST01', uid: () => 'x',
    ls: { get: (k, d) => (k in store ? store[k] : d), set: (k, v) => { store[k] = v; } }, ready: Promise.resolve(null), mode: 'demo', db: {}
  };
  const ctx = { window: { PLT, PLT_PG: C }, Promise, Math, Date, console };
  ctx.window.window = ctx.window;
  vm.runInNewContext(read('public/assets/js/playgacha-db.js'), ctx);
  const { roll, cfg } = PLT.pg;
  const N = 200000;
  for (const m of C.machines) {
    const st = { owned: {}, shards: 0, pityR: 0, pityS: 0 };
    const pickup = cfg.pickupNow(), byFig = {};
    const count = {}; let pts = 0, forcedR = 0, forcedS = 0, maxGap = 0, gap = 0;
    for (let i = 0; i < N; i++) {
      const r = roll(m, st, { streakHit: false, pickup, prizeOk: () => true });
      if (r.kind === 'figure') byFig[r.id] = (byFig[r.id] || 0) + 1;
      const k = r.kind === 'figure' ? 'figure:' + r.tier : r.kind === 'points' ? 'points:' + r.points : 'prize:' + r.id;
      count[k] = (count[k] || 0) + 1;
      if (r.kind === 'points') pts += r.points;
      if (r.forced === 'rare') forcedR++; if (r.forced === 'secret') forcedS++;
      if (r.kind === 'figure' && r.tier !== 'n') { maxGap = Math.max(maxGap, gap); gap = 0; } else gap++;
    }
    console.log('\n[' + m.name + '] ' + N.toLocaleString() + '번' + (m.pity ? ` · 천장으로 나온 레어 이상 ${forcedR}번, 시크릿 ${forcedS}번 · 레어 이상이 안 나온 가장 긴 구간 ${maxGap}번` : ''));
    if (!m.pity) for (const o of cfg.odds(m, pickup)) if (o.kind === 'figure' && o.pick) console.log('  픽업 ' + o.pick.padEnd(12) + ' 공개 ' + pct(o.pickPct).padStart(8) + '  실제 ' + pct((byFig[o.pick] || 0) / N * 100).padStart(8) + '   (그 외 한 종류마다 공개 ' + pct(o.each) + ')');
    for (const o of cfg.odds(m)) {
      const k = o.kind === 'figure' ? 'figure:' + o.tier : o.kind === 'points' ? 'points:' + o.points : 'prize:' + o.prize;
      console.log('  ' + o.label.padEnd(18) + ' 공개 ' + pct(o.pct).padStart(8) + '  실제 ' + pct((count[k] || 0) / N * 100).padStart(8));
    }
    console.log('  1회 평균 포인트 ' + (pts / N).toFixed(2) + 'P');
  }
}
