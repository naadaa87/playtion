// POST /api/relay — 상담·문의 알림을 본부 '전체 문의'(choisijun.com/api/lead)로 대신 전달
// 손님 브라우저에서 바로 보내지 못했을 때만 써요 (public/assets/js/db-live.js 의 relay).
// 저장은 이미 Supabase 에 끝난 뒤라서 여기서는 전달만 해요. 비밀 값은 필요 없어요.
const LEAD_URL = 'https://choisijun.com/api/lead';
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });

export async function onRequestPost({ request, env }) {
  const self = new URL(request.url).host;
  let from = '';
  try { from = new URL(request.headers.get('Origin') || '').host; } catch { /* 없음 */ }
  if (from !== self) return json({ ok: false }, 403);
  const raw = await request.text();
  if (raw.length > 12000) return json({ ok: false }, 413);
  let b; try { b = JSON.parse(raw); } catch { return json({ ok: false }, 400); }
  if (!b || typeof b !== 'object' || Array.isArray(b)) return json({ ok: false }, 400);
  try {
    const r = await fetch(env.LEAD_URL || LEAD_URL, {
      method: 'POST', headers: { 'Content-Type': 'text/plain;charset=UTF-8', Origin: (env.SITE_URL || 'https://playtion.kr').replace(/\/$/, '') }, body: JSON.stringify(b)
    });
    return json({ ok: r.ok }, r.ok ? 200 : 502);
  } catch {
    return json({ ok: false }, 502);
  }
}
