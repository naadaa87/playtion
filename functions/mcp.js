// /mcp — 플레이션 MCP 서버 (Streamable HTTP, 로그인 없음)
// AI 에이전트가 매장·요금·안내 글을 조회하고, 이용자가 동의하면 문의를 남기는 연결이에요.
// · 최신 규격(2026-07-28, 요청마다 독립)과 예전 규격(initialize 로 시작)을 모두 받아요.
// · 읽는 자료는 빌드가 만든 /playtion.json 과 /ai/kb.json (tools/seo/extras.mjs).
// · 문의는 홈페이지 양식과 같은 곳(Supabase)에 저장하고 본부 '전체 문의'로도 한 부 보내요. 비밀 값은 쓰지 않아요.
import TOOLS from './_mcp_tools.json';
import { sbUrl, sbPublicKey } from './api/_supabase.js';

const MODERN = ['2026-07-28'];
const LEGACY = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
const SERVER = { name: 'playtion', title: '플레이션 PLAYTION', version: '1.0.0' };
const INSTRUCTIONS = '플레이션(PLAYTION)은 서울 신촌·건대의 게임파티룸과 건대 가챠뽑기샵을 운영하는 브랜드예요. 질문에는 playtion_info 를 먼저 쓰고, 파티룸 추천·요금은 playtion_party_rooms, 그 밖의 세부 내용은 playtion_search 와 playtion_read_page 로 찾으세요. 파티룸 예약은 네이버 예약 주소를 안내하고, 자료에 없는 내용(영업시간 등)은 지어내지 마세요. 문의 접수는 이용자가 동의한 뒤에만 하세요.';
const LEAD_URL = 'https://choisijun.com/api/lead';
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type, Accept, MCP-Protocol-Version, Mcp-Method, Mcp-Name, Mcp-Session-Id, Authorization', 'Access-Control-Max-Age': '86400' };

const json = (body, status = 200, extra = {}) => new Response(body == null ? null : JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...CORS, ...extra } });
const rpcErr = (id, code, message, data) => ({ jsonrpc: '2.0', id: id === undefined ? null : id, error: data ? { code, message, data } : { code, message } });
const won = (n) => Number(n || 0).toLocaleString('ko-KR') + '원';
const headerValue = (v) => { const m = /^=\?base64\?(.*)\?=$/.exec(v || ''); if (!m) return v; try { return new TextDecoder().decode(Uint8Array.from(atob(m[1]), (c) => c.charCodeAt(0))); } catch (e) { return v; } };

/* ------------------------------------------------------------------ 자료 읽기 (한 번 읽으면 이 실행 환경에서 다시 써요) */
const cache = {};
async function load(ctx, name) {
  if (!cache[name]) {
    const r = await ctx.env.ASSETS.fetch(new URL(name, ctx.request.url));
    if (!r.ok) throw new Error('자료를 읽지 못했어요: ' + name);
    cache[name] = await r.json();
  }
  return cache[name];
}

/* ------------------------------------------------------------------ 도구 */
const text = (t, isError) => ({ content: [{ type: 'text', text: t }], ...(isError ? { isError: true } : {}) });

function storeLines(s) {
  if (s.type === 'gacha_shop') {
    return ['## ' + s.name, '- 주소: ' + s.address + (s.near ? ' (' + s.near + ')' : ''), '- 규모: 캡슐토이 기기 ' + s.machines, '- 시설: ' + s.facilities.join(', '), '- 결제: ' + (s.payment || '매장 안내 확인'),
      '- 영업시간: ' + (s.hours || '이 자료에는 아직 없어요. 방문 안내 페이지에서 확인해 주세요') + (s.holiday ? ' · 휴무 ' + s.holiday : ''), '- 예약: 필요 없어요. 바로 방문하면 돼요', '- 안내: ' + s.url].join('\n');
  }
  return ['## ' + s.name, '- 주소: ' + s.address + (s.near ? ' (' + s.near + ')' : ''), '- 인원: 기준 ' + s.basePeople + '명, 최대 ' + s.maxPeople + '명' + (s.size ? ' · ' + s.size : ''), '- 시설: ' + s.facilities.join(', '),
    '- 요금: ' + won(s.priceFrom) + '~' + won(s.priceTo) + ' (패키지·요일별, 기준 인원)', '- 취사: ' + (s.cooking ? '돼요' : '안 돼요 (배달·외부 음식은 돼요)'), '- 예약: ' + (s.bookingUrl || '네이버 예약'), '- 안내: ' + s.url].join('\n');
}

async function toolInfo(ctx, a) {
  const F = await load(ctx, '/playtion.json');
  const shops = F.stores.filter((s) => s.type === 'gacha_shop'), rooms = F.stores.filter((s) => s.type === 'game_party_room');
  const R = F.partyRoomRules, foot = '\n\n기준일 ' + F.updated + ' · 출처 ' + F.url;
  switch (a.topic) {
    case 'gacha_shop': return text(shops.map(storeLines).join('\n\n') + '\n\n상품 찾기 ' + F.url + '/gacha/products · 입고 캘린더 ' + F.url + '/gacha/calendar' + foot);
    case 'party_rooms': return text('# 플레이션 게임파티룸\n\n' + R.note + ' 예약은 ' + R.booking + '에서 해요.\n- 기준 ' + R.basePeople + '명, 추가 1인 ' + won(R.extraPerPerson) + ', 청소 보증금 ' + won(R.deposit) + '\n- 환불: ' + R.refund + '\n- 문의: ' + F.contact.partyRoomInquiry + '\n\n' + rooms.map(storeLines).join('\n\n') + '\n\n날짜별 요금은 playtion_party_rooms 로 확인하세요.' + foot);
    case 'pass': return text('# ' + F.pass.name + '\n\n무료 포인트 멤버십이에요. ' + F.pass.note + '\n' + Object.values(F.pass.earn).map((e) => '- ' + e.title + ': ' + e.points + 'P' + (e.when ? ' (' + e.when + ')' : '')).join('\n') + '\n- 쓰는 곳: ' + F.pass.use + '\n- 안내: ' + F.pass.url + foot);
    case 'startup': return text('# 플레이션 창업·제휴\n\n- 가챠샵 창업 비용: ' + F.startup.gachaShop.cost + ' (' + F.startup.gachaShop.basis + ', ' + F.startup.gachaShop.excluded.join('·') + ' 별도)\n- 방식: ' + F.startup.gachaShop.models.join(', ') + '\n- 가챠샵 창업 안내: ' + F.startup.gachaShop.url + '\n- 게임파티룸 창업: ' + F.startup.partyRoom.url + '\n- 숍인숍 가챠존: ' + F.startup.spot.url + '\n\n상담은 ' + F.startup.url + ' 의 신청서나 playtion_submit_inquiry 로 남길 수 있어요.' + foot);
    case 'characters': return text('# 플레이션 캐릭터 — 캡슐 타운 친구들\n\n' + F.characters.map((c) => '- ' + c.name + ' (' + c.nameEn + '): ' + c.kind + '. ' + c.trait + '. ' + c.url).join('\n') + '\n\n캐릭터 테스트 ' + F.url + '/friends/test' + foot);
    case 'contact': return text('# 플레이션 연락처\n\n- 대표 전화: ' + F.contact.phone + ' (' + F.contact.customerServiceHours + ')\n- 이메일: ' + F.contact.email + '\n- 게임파티룸 예약·이용 문의: ' + F.contact.partyRoomInquiry + '\n- 고객센터: ' + F.url + '/help\n- 운영 회사: ' + F.company.name + ' (대표 ' + F.company.ceo + ')' + foot);
    default: return text('# 플레이션 (PLAYTION)\n\n' + F.summary + '\n\n' + F.facts.map((x) => '- ' + x).join('\n') + '\n\n주요 안내\n' + F.features.map((x) => '- ' + x.name + ': ' + x.url).join('\n') + foot);
  }
}

async function toolRooms(ctx, a) {
  const F = await load(ctx, '/playtion.json'), R = F.partyRoomRules;
  let rooms = F.stores.filter((s) => s.type === 'game_party_room' && s.status !== 'closed');
  const people = Number(a.people) || 0;
  if (a.area) { const k = String(a.area).replace(/\s/g, ''); const hit = rooms.filter((s) => (s.area + s.name + s.address).replace(/\s/g, '').includes(k)); if (hit.length) rooms = hit; }
  const fit = people ? rooms.filter((s) => s.maxPeople >= people) : rooms;
  let col = -1, dateNote = '';
  if (a.date) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(a.date));
    if (!m) return text('date 는 YYYY-MM-DD 로 적어 주세요.', true);
    const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])).getUTCDay();
    col = d === 0 ? 3 : d === 6 ? 2 : d === 5 ? 1 : 0; dateNote = a.date + ' (' + R.dayColumns[col] + ' 요금)';
  }
  if (!fit.length) return text('최대 인원이 ' + people + '명 이상인 지점이 없어요. 가장 큰 지점은 ' + rooms.sort((x, y) => y.maxPeople - x.maxPeople)[0].name + ' (최대 ' + rooms[0].maxPeople + '명)이에요. 더 큰 모임은 ' + F.url + '/family 의 다른 공간을 안내해 주세요.');
  const extra = (s) => Math.max(0, (people || s.basePeople) - s.basePeople) * R.extraPerPerson;
  const out = fit.map((s) => {
    const pk = s.packages.map((k) => {
      if (col >= 0) { const p = k.prices[R.dayColumns[col]]; return p ? '  - ' + k.name + ' ' + k.hours + ': ' + won(p + extra(s)) + (extra(s) ? ' (기준 ' + won(p) + ' + 추가 인원 ' + won(extra(s)) + ')' : '') + (k.bookingUrl ? ' · 예약 ' + k.bookingUrl : '') : '  - ' + k.name + ': 이 요일에는 운영하지 않아요'; }
      return '  - ' + k.name + ' ' + k.hours + ': ' + R.dayColumns.map((c) => c + ' ' + (k.prices[c] ? won(k.prices[c]) : '-')).join(', ') + (k.bookingUrl ? ' · 예약 ' + k.bookingUrl : '');
    });
    return '## ' + s.name + '\n- ' + s.address + (s.near ? ' (' + s.near + ')' : '') + '\n- 기준 ' + s.basePeople + '명, 최대 ' + s.maxPeople + '명 · ' + s.facilities.join(', ') + '\n- 패키지' + (col < 0 && people > s.basePeople ? ' (기준 인원 요금. ' + people + '명이면 ' + won(extra(s)) + ' 추가)' : '') + '\n' + pk.join('\n') + '\n- 지점 안내 ' + s.url;
  });
  return text('# 게임파티룸' + (people ? ' · ' + people + '명' : '') + (dateNote ? ' · ' + dateNote : '') + '\n\n' + out.join('\n\n') + '\n\n청소 보증금 ' + won(R.deposit) + '은 따로예요. 예약 가능 여부는 이 자료로 알 수 없어요. 네이버 예약 화면에서 확인하고 예약해 주세요.\n기준일 ' + F.updated + ' · 출처 ' + F.url + '/party/prices');
}

async function toolSearch(ctx, a) {
  const q = String(a.query || '').trim().toLowerCase(); if (!q) return text('query 를 적어 주세요.', true);
  const K = await load(ctx, '/ai/kb.json');
  const terms = [...new Set(q.split(/\s+/).filter((t) => t.length > 0))].slice(0, 8);
  const count = (s, t) => { let n = 0, i = 0; s = s.toLowerCase(); while ((i = s.indexOf(t, i)) >= 0) { n++; i += t.length; } return n; };
  /* 낱말이 붙어서 나온 곳("플레이 가챠")을 더 높게 치고, 찾는 낱말을 고루 담은 글이 앞에 오게 해요 */
  const phrases = []; for (let i = 0; i + 1 < terms.length; i++) phrases.push(terms[i] + ' ' + terms[i + 1]);
  const score = (title, desc, body) => {
    let sc = 0, got = 0;
    for (const t of terms) { const n = Math.min(2, count(title, t)) * 6 + Math.min(2, count(desc, t)) * 3 + Math.min(5, count(body, t)); if (n) got++; sc += n; }
    for (const ph of phrases) sc += (count(title, ph) ? 18 : 0) + (count(desc, ph) ? 8 : 0) + (count(body, ph) ? 4 : 0);
    return sc * (got / terms.length) * (got / terms.length);
  };
  const hits = [];
  for (const f of K.faqs) { const sc = score(f.q, '', f.a); if (sc) hits.push({ sc: sc + 1, kind: 'faq', f }); }
  for (const d of K.docs) { const sc = score(d.t, d.d, d.x); if (sc) hits.push({ sc, kind: 'doc', d }); }
  if (!hits.length) return text('"' + a.query + '"에 맞는 글을 찾지 못했어요. 다른 낱말로 다시 찾거나 playtion_info 를 써 보세요.');
  hits.sort((x, y) => y.sc - x.sc);
  const out = hits.slice(0, Math.min(10, Math.max(1, Number(a.limit) || 5))).map((h, i) => {
    if (h.kind === 'faq') return (i + 1) + '. [자주 묻는 질문] ' + h.f.q + '\n   ' + h.f.a + '\n   ' + h.f.u;
    const at = Math.max(0, h.d.x.toLowerCase().indexOf(terms[0]) - 60);
    return (i + 1) + '. ' + h.d.t + '\n   ' + h.d.d + '\n   …' + h.d.x.slice(at, at + 220).trim() + '…\n   ' + h.d.u;
  });
  return text('"' + a.query + '" 검색 결과\n\n' + out.join('\n\n') + '\n\n전체 내용은 playtion_read_page 에 주소를 넣어 읽으세요.');
}

async function toolRead(ctx, a) {
  let p = String(a.path || '').trim();
  try { const u = new URL(p, 'https://playtion.kr'); if (!/^(www\.)?playtion\.kr$/.test(u.hostname)) return text('playtion.kr 의 페이지만 읽을 수 있어요.', true); p = u.pathname; } catch (e) { return text('주소를 확인해 주세요.', true); }
  p = p.replace(/\.(md|html)$/, '');
  if (/^\/(api|admin|mcp|pass\/(me|login|checkin|kiosk|wallet|collection)|partner\/portal)(\/|$)/.test(p) || p.includes('..')) return text('이 주소는 읽을 수 없어요.', true);
  const r = await ctx.env.ASSETS.fetch(new URL((p.endsWith('/') || p === '' ? (p || '/') + 'index' : p) + '.md', ctx.request.url));
  if (!r.ok) return text('그 주소의 페이지를 찾지 못했어요. playtion_search 로 주소를 먼저 찾아 보세요.', true);
  const t = await r.text();
  return text(t.length > 24000 ? t.slice(0, 24000) + '\n\n(뒤는 줄였어요. 원문에서 확인해 주세요.)' : t);
}

/* 문의 접수 — 남용을 막으려고 같은 곳에서 1시간에 3번, 전체 하루 40번까지만 받아요 (Cloudflare D1) */
async function allow(db, key, limit, ttl) {
  const now = Math.floor(Date.now() / 1000);
  const row = await db.prepare('SELECT n, exp FROM agent_rl WHERE k = ?').bind(key).first();
  if (row && row.exp > now && row.n >= limit) return false;
  if (!row || row.exp <= now) await db.prepare('INSERT OR REPLACE INTO agent_rl (k, n, exp) VALUES (?, 1, ?)').bind(key, now + ttl).run();
  else await db.prepare('UPDATE agent_rl SET n = n + 1 WHERE k = ?').bind(key).run();
  return true;
}
const TOPIC = { general: '일반 문의', gacha_shop: '가챠샵 문의', party_room: '게임파티룸 문의', pass: 'PASS 문의', gacha_startup: '가챠샵 창업 상담', party_startup: '파티룸 창업 상담', partnership: '제휴·취재 문의' };
async function toolInquiry(ctx, a) {
  const { request, env } = ctx;
  const origin = request.headers.get('Origin');
  if (origin && new URL(origin).host !== new URL(request.url).host) return text('이 도구는 웹 페이지에서 바로 부를 수 없어요.', true);
  if (a.consent !== true) return text('이용자가 이름·연락처·문의 내용을 플레이션에 전달하는 데 동의해야 접수할 수 있어요. 내용을 보여 주고 동의를 받은 뒤 consent 를 true 로 다시 불러 주세요.', true);
  const name = String(a.name || '').trim().slice(0, 30), contact = String(a.contact || '').trim().slice(0, 80), message = String(a.message || '').trim().slice(0, 1200), label = TOPIC[a.topic];
  const phone = contact.replace(/\D/g, ''), isPhone = /^01[016789]\d{7,8}$/.test(phone), isMail = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(contact);
  if (!label) return text('topic 을 확인해 주세요.', true);
  if (!name || message.length < 5) return text('이름과 문의 내용을 적어 주세요.', true);
  if (!isPhone && !isMail) return text('답을 받을 휴대폰 번호(010…)나 이메일을 적어 주세요.', true);
  const db = env.PLT_STATS;
  if (!db) return text('지금은 이 경로로 접수할 수 없어요. ' + new URL('/help', request.url).href + ' 의 문의 양식을 안내해 주세요.', true);
  try {
    await db.prepare('CREATE TABLE IF NOT EXISTS agent_rl (k TEXT PRIMARY KEY, n INTEGER NOT NULL, exp INTEGER NOT NULL)').run();
    const ip = request.headers.get('CF-Connecting-IP') || 'x', day = new Date().toISOString().slice(0, 10);
    const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(ip + '|' + day)))].slice(0, 8).map((b) => b.toString(16).padStart(2, '0')).join('');
    if (!(await allow(db, 'ip:' + hash, 3, 3600)) || !(await allow(db, 'all:' + day, 40, 86400))) return text('짧은 시간에 접수가 많았어요. 잠시 뒤에 다시 하거나 ' + new URL('/help', request.url).href + ' 의 문의 양식을 이용해 주세요.', true);
    await db.prepare('DELETE FROM agent_rl WHERE exp < ?').bind(Math.floor(Date.now() / 1000) - 86400).run();
  } catch (e) { return text('지금은 접수할 수 없어요. 홈페이지 문의 양식을 안내해 주세요.', true); }
  /* 저장: 창업 상담은 상담 신청 목록으로, 나머지는 문의 목록으로 */
  const key = sbPublicKey(env), startup = a.topic === 'gacha_startup' || a.topic === 'party_startup';
  const call = (fn, d) => fetch(sbUrl(env) + '/rest/v1/rpc/' + fn, { method: 'POST', headers: { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' }, body: JSON.stringify({ d }) });
  let saved;
  try {
    saved = startup && isPhone
      ? await call('plt_lead', { kind: a.topic === 'gacha_startup' ? 'gacha' : 'party', name, phone, message: '[AI 에이전트 접수] ' + message })
      : await call('plt_inquiry', { type: 'general', kind: 'AI 에이전트 · ' + label, text: '[' + name + '] ' + message, contact: isPhone ? phone : contact });
  } catch (e) { saved = null; }
  if (!saved || !saved.ok) {
    const msg = saved ? ((await saved.json().catch(() => ({}))).message || '') : '';
    return text('접수하지 못했어요' + (msg ? ' (' + msg + ')' : '') + '. ' + new URL('/help', request.url).href + ' 의 문의 양식이나 1544-3523 을 안내해 주세요.', true);
  }
  /* 본부 '전체 문의'로 한 부 — 실패해도 접수는 끝났어요 */
  const site = String(env.SITE_URL || 'https://playtion.kr').replace(/\/$/, '');
  ctx.waitUntil(fetch(env.LEAD_URL || LEAD_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=UTF-8', Origin: site }, body: JSON.stringify({ kind: 'AI 문의 · ' + label, page: '/mcp', '이름': name, '연락처': isPhone ? phone.replace(/^(\d{3})(\d{3,4})(\d{4})$/, '$1-$2-$3') : contact, '내용': message }) }).catch(() => { }));
  return text('플레이션에 ' + label + (label.endsWith('상담') ? '을' : '를') + ' 남겼어요. ' + (startup ? '영업일 2일 안에' : '상담 시간(평일 10:00~19:00)에 확인하고') + ' ' + (isPhone ? '적어 주신 번호로' : '적어 주신 이메일로') + ' 연락드려요. 파티룸 예약·변경은 네이버 예약에서 해 주세요.');
}

const RUN = { playtion_info: toolInfo, playtion_party_rooms: toolRooms, playtion_search: toolSearch, playtion_read_page: toolRead, playtion_submit_inquiry: toolInquiry };

/* ------------------------------------------------------------------ 요청 처리 */
export function onRequestOptions() { return new Response(null, { status: 204, headers: CORS }); }
export function onRequestGet({ request }) {
  return json({ name: SERVER.name, title: SERVER.title, message: 'MCP 서버예요. JSON-RPC 요청을 POST 로 보내 주세요.', documentation: new URL('/ai/', request.url).href, serverCard: new URL('/.well-known/mcp/server-card.json', request.url).href }, 405, { Allow: 'POST, OPTIONS' });
}
export const onRequestDelete = () => json(null, 405, { Allow: 'POST, OPTIONS' });

export async function onRequestPost(ctx) {
  const { request } = ctx;
  let body;
  try { body = JSON.parse(await request.text()); } catch (e) { return json(rpcErr(null, -32700, 'Parse error'), 400); }
  if (!body || typeof body !== 'object' || Array.isArray(body) || typeof body.method !== 'string') return json(rpcErr(null, -32600, 'Invalid Request: one JSON-RPC message per POST'), 400);
  const id = body.id, params = body.params && typeof body.params === 'object' ? body.params : {}, method = body.method;
  if (id === undefined || id === null) return new Response(null, { status: 202, headers: CORS });           // 알림

  const hv = request.headers.get('MCP-Protocol-Version'), meta = params._meta && typeof params._meta === 'object' ? params._meta : {}, mv = meta['io.modelcontextprotocol/protocolVersion'];
  const modern = method !== 'initialize' && (mv !== undefined || (hv && !LEGACY.includes(hv)));
  if (modern) {
    const supported = MODERN.concat(LEGACY);
    if (!hv) return json(rpcErr(id, -32020, 'Header mismatch: MCP-Protocol-Version header is required'), 400);
    if (mv !== undefined && mv !== hv) return json(rpcErr(id, -32020, "Header mismatch: MCP-Protocol-Version header value '" + hv + "' does not match body value '" + mv + "'"), 400);
    if (!MODERN.includes(hv)) return json(rpcErr(id, -32022, 'Unsupported protocol version', { supported, requested: hv }), 400);
    const hm = request.headers.get('Mcp-Method');
    if (hm !== method) return json(rpcErr(id, -32020, hm ? "Header mismatch: Mcp-Method header value '" + hm + "' does not match body value '" + method + "'" : 'Header mismatch: Mcp-Method header is required'), 400);
    if (method === 'tools/call') { const hn = headerValue(request.headers.get('Mcp-Name')); if (hn !== params.name) return json(rpcErr(id, -32020, hn ? "Header mismatch: Mcp-Name header value '" + hn + "' does not match body value '" + params.name + "'" : 'Header mismatch: Mcp-Name header is required'), 400); }
  }
  const done = (result) => json({ jsonrpc: '2.0', id, result: modern ? { resultType: 'complete', ...result } : result });

  try {
    switch (method) {
      case 'initialize':
        return done({ protocolVersion: LEGACY.includes(params.protocolVersion) ? params.protocolVersion : LEGACY[0], capabilities: { tools: { listChanged: false } }, serverInfo: SERVER, instructions: INSTRUCTIONS });
      case 'ping': return done({});
      case 'server/discover':
        return done({ supportedVersions: MODERN, capabilities: { tools: {} }, _meta: { 'io.modelcontextprotocol/serverInfo': SERVER }, instructions: INSTRUCTIONS, ttlMs: 3600000, cacheScope: 'public' });
      case 'tools/list': return done({ tools: TOOLS });
      case 'tools/call': {
        const fn = RUN[params.name];
        if (!fn) return json(rpcErr(id, -32602, 'Unknown tool: ' + params.name), modern ? 400 : 200);
        return done(await fn(ctx, params.arguments && typeof params.arguments === 'object' ? params.arguments : {}));
      }
      default: return json(rpcErr(id, -32601, 'Method not found: ' + method), modern ? 404 : 200);
    }
  } catch (e) {
    return json(rpcErr(id, -32603, 'Internal error'), modern ? 500 : 200);
  }
}
