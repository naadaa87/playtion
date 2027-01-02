// 모든 페이지 요청이 지나가는 곳 — AI 에이전트를 위한 두 가지 일만 해요.
// 1) Accept: text/markdown 으로 요청하면 같은 주소의 마크다운(.md)을 돌려줘요 (tools/seo/extras.mjs 가 만든 파일).
// 2) /.well-known/api-catalog (RFC 9727) 에 이 사이트의 기계용 주소 목록을 돌려줘요.
// 그 밖의 요청은 그대로 통과시켜요. 이미지·CSS·JS 는 public/_routes.json 에서 빼 두어 여기를 거치지 않아요.
const SKIP = /^\/(api|admin|media|mcp|pass\/(?:me|login|checkin|kiosk|wallet|collection)|partner\/portal)(\/|$)/;

function catalog(origin) {
  const body = {
    linkset: [{
      anchor: origin + '/mcp',
      'service-desc': [{ href: origin + '/.well-known/mcp/server-card.json', type: 'application/json' }],
      'service-doc': [{ href: origin + '/ai/', type: 'text/html' }],
      'service-meta': [{ href: origin + '/playtion.json', type: 'application/json' }, { href: origin + '/llms.txt', type: 'text/plain' }]
    }]
  };
  return new Response(JSON.stringify(body, null, 1), { headers: { 'Content-Type': 'application/linkset+json; profile="https://www.rfc-editor.org/info/rfc9727"', 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'public, max-age=300' } });
}

export async function onRequest({ request, env, next }) {
  const url = new URL(request.url), p = url.pathname;
  if (request.method !== 'GET' && request.method !== 'HEAD') return next();
  if (p === '/.well-known/api-catalog') return catalog(url.origin);

  const isPage = !/\.[a-z0-9]{2,5}$/i.test(p) && !SKIP.test(p);
  const accept = request.headers.get('Accept') || '';
  if (isPage && /text\/markdown/i.test(accept) && !/text\/html/i.test(accept.split(',')[0] || '')) {
    try {
      const md = await env.ASSETS.fetch(new URL((p.endsWith('/') ? p + 'index' : p) + '.md', url));
      if (md.ok) {
        const text = await md.text();
        return new Response(request.method === 'HEAD' ? null : text, {
          headers: {
            'Content-Type': 'text/markdown; charset=utf-8', 'Vary': 'Accept', 'Cache-Control': 'public, max-age=300',
            'X-Markdown-Tokens': String(Math.ceil(text.length / 2)), 'X-Robots-Tag': 'noindex',
            'Link': '<' + url.origin + p + '>; rel="canonical"', 'Access-Control-Allow-Origin': '*'
          }
        });
      }
    } catch (e) { /* 마크다운이 없으면 평소처럼 HTML */ }
  }

  const res = await next();
  /* 마크다운 파일을 직접 열 때는 검색 결과에 겹쳐 나오지 않게, 페이지에는 에이전트가 찾아갈 주소를 알려 줘요 */
  if (p.endsWith('.md')) { const r = new Response(res.body, res); r.headers.set('X-Robots-Tag', 'noindex'); r.headers.set('Access-Control-Allow-Origin', '*'); return r; }
  if (isPage && (res.headers.get('Content-Type') || '').includes('text/html') && res.status === 200) {
    const r = new Response(res.body, res);
    r.headers.append('Vary', 'Accept');
    r.headers.append('Link', '</.well-known/api-catalog>; rel="api-catalog"');
    r.headers.append('Link', '<' + (p.endsWith('/') ? p + 'index' : p) + '.md>; rel="alternate"; type="text/markdown"');
    if (p === '/') r.headers.append('Link', '</llms.txt>; rel="describedby"; type="text/plain"');
    return r;
  }
  return res;
}
