// Bakes global illumination into public/assets/bake. Run `npm run dev` first, then `npm run bake`,
// whenever rooms, materials or lamps change.
import { chromium } from 'playwright-core';
import { mkdir, writeFile } from 'node:fs/promises';
const b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
const p = await b.newPage({ viewport: { width: 640, height: 360 } }); p.on('pageerror', e => console.log(e.stack)); p.on('console', m => { if (m.type() === 'error') console.log(m.text()); });
await p.goto('http://localhost:5188/?bake'); await p.waitForFunction('window.ready || window.failed', null, { timeout: 600000 });
await mkdir('public/assets/bake', { recursive: true });
for (const n of ['bed', 'a', 'b', 'alex', 'train']) {
  const s = await p.evaluate(k => { const g = window.game, a = new Uint8Array(g.baker.read(k === 'train' ? g.train.grid : g.grids[k]).buffer); let o = ''; for (let i = 0; i < a.length; i += 8192) o += String.fromCharCode(...a.subarray(i, i + 8192)); return btoa(o); }, n);
  const buf = Buffer.from(s, 'base64'), u = new Uint16Array(buf.buffer, buf.byteOffset, buf.length / 2); await writeFile(`public/assets/bake/${n}.bin`, buf); console.log(n, buf.length, 'bytes', 'non-zero', (u.filter(x => x).length / u.length).toFixed(2));
}
await b.close();
