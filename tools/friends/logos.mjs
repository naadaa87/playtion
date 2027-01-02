// 미디어 키트용 PNG 로고 만들기 — NODE_PATH=<playwright 위치>/node_modules node tools/friends/logos.mjs
// assets/img/brand 의 SVG 로고를 바탕이 투명한 PNG 로 옮겨요. 로고 SVG 를 바꾼 뒤 한 번 돌려 주세요.
import { createRequire } from 'module';
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../public/assets/img/brand');
const LIST = [['lockup.svg', 'playtion-logo.png', 1600], ['lockup-w.svg', 'playtion-logo-white.png', 1600], ['symbol.svg', 'playtion-symbol.png', 800], ['wordmark.svg', 'playtion-wordmark.png', 1600], ['wordmark-w.svg', 'playtion-wordmark-white.png', 1600]];
const b = await chromium.launch(); const pg = await b.newPage();
for (const [src, out, w] of LIST) {
  const svg = fs.readFileSync(path.join(DIR, src), 'utf8'); const vb = /viewBox="([\d.\s-]+)"/.exec(svg)[1].trim().split(/\s+/).map(Number);
  const h = Math.round(w * vb[3] / vb[2]);
  await pg.setViewportSize({ width: w, height: h });
  await pg.setContent('<style>html,body{margin:0;background:transparent}svg{display:block;width:' + w + 'px;height:' + h + 'px}</style>' + svg);
  await pg.screenshot({ path: path.join(DIR, out), omitBackground: true });
  console.log(out, w + 'x' + h);
}
await b.close();
