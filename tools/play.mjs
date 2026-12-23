// Dev helper: loads the game once and runs a script of steps: node tools/play.mjs <outdir> <steps.mjs>
import { chromium } from 'playwright-core';
import path from 'node:path';
const [dir, steps, base = 'http://localhost:5188/'] = process.argv.slice(2);
const b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--mute-audio'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
p.on('console', m => { if (!/\[vite\]|404/.test(m.text())) console.log(m.text().slice(0, 1200)); }); p.on('pageerror', e => console.log('ERR', e.stack));
await p.goto(base); const t0 = Date.now();
await p.waitForFunction('window.ready || window.failed', null, { timeout: 90000 }).catch(() => console.log('load timeout'));
console.log('loaded in', Date.now() - t0, 'ms');
// Advances the game clock deterministically without drawing the frames in between.
const run = (sec, dt = 1 / 30) => p.evaluate(async ([s, d]) => { const g = window.game; g.manual = true; const r = g.post.render; g.post.render = () => {}; for (let t = 0; t < s; t += d) { g.frame(d); await new Promise(r => queueMicrotask(r)); await null; } g.post.render = r; g.frame(0.001); }, [sec, dt]);
const shot = async n => { await p.evaluate(() => { window.game.manual = true; window.game.frame(0.001); }); await p.screenshot({ path: path.join(dir, n + '.png') }); };
try { await (await import(path.resolve(steps))).default({ p, run, shot, ev: (f, a) => p.evaluate(f, a) }); } catch (e) { console.log('STEP ERR', e.message); }
await b.close();
