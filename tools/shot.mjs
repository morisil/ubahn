// Dev helper: node tools/shot.mjs <url-path> <out.png> [js-to-evaluate] [wait-ms]
import { chromium } from 'playwright-core';
const [url, out, js, wait = '500'] = process.argv.slice(2);
const b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--mute-audio'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
p.on('console', m => console.log(m.text())); p.on('pageerror', e => console.log('ERR', e.stack));
await p.goto('http://localhost:5188' + url);
await p.waitForFunction('window.ready', null, { timeout: 120000 });
if (js) console.log('=>', JSON.stringify(await p.evaluate(js)));
await p.waitForTimeout(+wait); await p.screenshot({ path: out }); await b.close();
