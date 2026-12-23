// Dev helper: node tools/shots.mjs <outdir> name=url ...   (one browser, many pages)
import { chromium } from 'playwright-core';
const [dir, ...list] = process.argv.slice(2);
const b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
for (const a of list) {
  const i = a.indexOf('='), n = a.slice(0, i), p = await b.newPage({ viewport: { width: 900, height: 620 } });
  p.on('console', m => /vite|404/.test(m.text()) || console.log(n, m.text())); p.on('pageerror', e => console.log(n, 'ERR', e.stack));
  await p.goto('http://localhost:5188' + a.slice(i + 1)); await p.waitForFunction('window.ready', null, { timeout: 60000 }).catch(e => console.log(n, 'timeout'));
  await p.screenshot({ path: `${dir}/${n}.png` }); await p.close();
}
await b.close();
