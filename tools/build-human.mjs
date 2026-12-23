// Builds Alan, or his mother, from MakeHuman's CC0 base mesh, morph targets, clothes and hair, as one skinned GLB:
// node tools/build-human.mjs [alan|mother]
import { mkdir, writeFile, readFile, access } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import sharp from 'sharp';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTTextureWebP } from '@gltf-transform/extensions';

const WHO = process.argv[2] ?? 'alan', MUM = WHO === 'mother';
const C = '.cache/makehuman';
const RAW = 'https://raw.githubusercontent.com/makehumancommunity/makehuman/master/makehuman/data/';
const PACK = 'https://files.makehumancommunity.org/asset_packs/makehuman_system_assets/makehuman_system_assets_cc0.zip';
const exists = p => access(p).then(() => true, () => false);
async function raw(p) {
  const f = `${C}/${p}`;
  if (!(await exists(f))) {
    await mkdir(path.dirname(f), { recursive: true });
    const r = await fetch(RAW + p);
    if (!r.ok) throw new Error(`${r.status} ${p}`);
    await writeFile(f, Buffer.from(await r.arrayBuffer()));
  }
  return readFile(f, 'utf8');
}
if (!(await exists(`${C}/sys/hair`))) {
  await mkdir(`${C}/sys`, { recursive: true });
  const r = await fetch(PACK);
  if (!r.ok) throw new Error(`${r.status} ${PACK}`);
  await writeFile(`${C}/sys.zip`, Buffer.from(await r.arrayBuffer()));
  execFileSync('unzip', ['-q', '-o', `${C}/sys.zip`, '-d', `${C}/sys`]);
}
const sys = p => `${C}/sys/${p}`;

// ---- Alan's body: 18 years old, tall and quite skinny -------------------------------------------
const M = 'targets/macrodetails/';
const TARGETS = MUM ? [
  [M + 'caucasian-female-young.target', 0.7], [M + 'caucasian-female-old.target', 0.3],
  [M + 'universal-female-young-averagemuscle-minweight.target', 0.4], [M + 'universal-female-young-averagemuscle-averageweight.target', 0.35], [M + 'universal-female-old-averagemuscle-averageweight.target', 0.25],
  ['targets/mouth/mouth-angles-up.target', 1.1], ['targets/head/head-oval.target', 0.25], ['targets/head/head-fat-decr.target', 0.4], ['targets/nose/nose-scale-vert-incr.target', 0.3],
  ['targets/cheek/l-cheek-bones-incr.target', 0.3], ['targets/cheek/r-cheek-bones-incr.target', 0.3], ['targets/mouth/mouth-scale-horiz-incr.target', 0.2],
] : [
  [M + 'caucasian-male-young.target', 0.72], [M + 'caucasian-male-child.target', 0.28],
  [M + 'universal-male-young-averagemuscle-minweight.target', 0.40],
  [M + 'universal-male-young-minmuscle-minweight.target', 0.28],
  [M + 'universal-male-child-averagemuscle-minweight.target', 0.22],
  [M + 'height/male-young-averagemuscle-minweight-maxheight.target', 0.2],
  [M + 'proportions/male-young-averagemuscle-minweight-idealproportions.target', 0.45],
  ['targets/mouth/mouth-angles-up.target', 0.25], ['targets/eyebrows/eyebrows-angle-up.target', 0.2],
  // A long, narrow face with a straight nose and full lips.
  ['targets/head/head-oval.target', 0.35], ['targets/head/head-fat-decr.target', 0.35], ['targets/head/head-scale-vert-incr.target', 0.12],
  ['targets/cheek/l-cheek-volume-decr.target', 0.3], ['targets/cheek/r-cheek-volume-decr.target', 0.3], ['targets/chin/chin-width-decr.target', 0.2],
  ['targets/nose/nose-scale-vert-incr.target', 0.25], ['targets/mouth/mouth-scale-horiz-decr.target', 0.2],
  ['targets/mouth/mouth-lowerlip-volume-incr.target', 0.4], ['targets/mouth/mouth-upperlip-volume-incr.target', 0.35],
];

function parseObj(text) {
  const v = [], vt = [], faces = []; let g = '';
  for (const line of text.split('\n')) {
    const p = line.trim().split(/\s+/);
    if (p[0] === 'v') v.push([+p[1], +p[2], +p[3]]);
    else if (p[0] === 'vt') vt.push([+p[1], +p[2]]);
    else if (p[0] === 'g') g = p[1];
    else if (p[0] === 'f') faces.push({ g, i: p.slice(1).map(s => s.split('/').map(n => n ? +n - 1 : -1)) });
  }
  return { v, vt, faces };
}
const base = parseObj(await raw('3dobjs/base.obj'));
for (const [t, w] of TARGETS) for (const line of (await raw(t)).split('\n')) {
  if (!line || line[0] === '#') continue;
  const [i, x, y, z] = line.trim().split(/\s+/).map(Number);
  base.v[i][0] += x * w; base.v[i][1] += y * w; base.v[i][2] += z * w;
}

// ---- skeleton: the default rig, with tiny face, toe and tongue bones folded into their parents ---
const rig = JSON.parse(await raw('rigs/default.mhskel'));
const rawWeights = JSON.parse(await raw('rigs/default_weights.mhw')).weights;
const DROP = /^(tongue|toe|levator|oris|risorius|temporalis|oculi|special|breast|jaw|metacarpal)/;
const FACE = /^(special|temporalis|oculi|levator|oris|risorius|jaw|tongue)/;
const keep = n => !DROP.test(n);
const resolve = n => { while (n && !keep(n)) n = FACE.test(n) ? 'head' : rig.bones[n].parent; return n; };
const names = [];
(function visit(p) {
  for (const [n, b] of Object.entries(rig.bones)) if (keep(n) && (b.parent ? resolve(b.parent) : null) === p) { names.push(n); visit(n); }
})(null);
const boneIndex = Object.fromEntries(names.map((n, i) => [n, i]));
const mean = ids => { const s = [0, 0, 0]; for (const i of ids) for (let k = 0; k < 3; k++) s[k] += base.v[i][k] / ids.length; return s; };
const joints = names.map(n => mean(rig.joints[rig.bones[n].head]));
const weights = base.v.map(() => new Map());
for (const [n, list] of Object.entries(rawWeights)) {
  const b = boneIndex[resolve(n)];
  for (const [i, w] of list) weights[i].set(b, (weights[i].get(b) ?? 0) + w);
}

// ---- clothes ------------------------------------------------------------------------------------
const nearest = p => { let best = 0, d = Infinity; for (let i = 0; i < 13380; i++) { const v = base.v[i], e = (v[0] - p[0]) ** 2 + (v[1] - p[1]) ** 2 + (v[2] - p[2]) ** 2; if (e < d && weights[i].size) { d = e; best = i; } } return best; };
async function proxy(dir, name, { tweak } = {}) {
  const text = await readFile(sys(`${dir}/${name}.mhclo`), 'utf8');
  const scale = [1, 1, 1], map = [], del = new Set(); let mode = '', obj = '';
  for (const line of text.split('\n')) {
    const p = line.trim().split(/\s+/);
    if (!p[0] || p[0][0] === '#') continue;
    const ax = { x_scale: 0, y_scale: 1, z_scale: 2 }[p[0]];
    if (ax !== undefined) { scale[ax] = Math.abs(base.v[+p[1]][ax] - base.v[+p[2]][ax]) / +p[3]; continue; }
    if (p[0] === 'obj_file') { obj = p[1]; continue; }
    if (p[0] === 'verts') { mode = 'v'; continue; }
    if (p[0] === 'delete_verts') { mode = 'd'; continue; }
    if (/^[a-z_]/i.test(p[0])) continue;
    if (mode === 'v') {
      const n = p.map(Number);
      map.push(n.length === 1 ? { i: [n[0]], w: [1], o: [0, 0, 0] } : { i: n.slice(0, 3), w: n.slice(3, 6), o: n.slice(6, 9) });
    } else if (mode === 'd') {
      for (let k = 0; k < p.length; k++) {
        if (p[k + 1] === '-') { for (let j = +p[k]; j <= +p[k + 2]; j++) del.add(j); k += 2; } else del.add(+p[k]);
      }
    }
  }
  const mesh = parseObj(await readFile(sys(`${dir}/${obj}`), 'utf8'));
  const w = [];
  mesh.v = map.map(m => {
    const out = [0, 0, 0], bw = new Map();
    m.i.forEach((vi, k) => {
      for (let a = 0; a < 3; a++) out[a] += base.v[vi][a] * m.w[k];
      for (const [b, x] of weights[vi]) bw.set(b, (bw.get(b) ?? 0) + x * m.w[k]);
    });
    for (let a = 0; a < 3; a++) out[a] += m.o[a] * scale[a];
    if (!bw.size) for (const [b, x] of weights[nearest(out)]) bw.set(b, x);
    w.push(bw);
    return out;
  });
  tweak?.(mesh, w);
  return { mesh, w, del };
}

const at = n => joints[boneIndex[n]];
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const suit = await proxy('clothes/male_casualsuit02', 'male_casualsuit02');
const shoes = await proxy('clothes/shoes01', 'shoes01');
// The bundled socks poke through the trousers; they occupy their own corner of the texture.
shoes.mesh.faces = shoes.mesh.faces.filter(f => !f.i.every(([, t]) => shoes.mesh.vt[t][0] > 0.83 && shoes.mesh.vt[t][1] > 0.6));
const onlyHead = (m, w) => w.forEach((_, i) => { w[i] = new Map([[boneIndex.head, 1]]); });
const hair = MUM ? await proxy('hair/ponytail01', 'ponytail01', { tweak: onlyHead }) : await proxy('hair/long01', 'long01', {
  tweak(m, w) {
    // The stock hair reaches the waist. Gather it at chest length, and let it follow the shoulders.
    const y0 = at('neck01')[1], chin = at('head')[1];
    m.v.forEach((p, i) => {
      if (p[1] < y0) p[1] = y0 + (p[1] - y0) * (0.3 + 0.06 * Math.sin(p[0] * 9.1) + 0.04 * Math.sin(p[0] * 23.7 + p[2] * 5));
      const k = smooth(chin, y0 - 0.8, p[1]) * 0.75;
      w[i] = new Map([[boneIndex.head, 1 - k], [boneIndex.spine01, k]]);
    });
  },
});
// ---- the winter jacket: cut from the shirt, padded, lengthened, with a standing collar ----------
function split(m, w) {
  const id = m.v.map((_, i) => i), f = i => { while (id[i] !== i) i = id[i] = id[id[i]]; return i; };
  for (const q of m.faces) for (const c of q.i) id[f(c[0])] = f(q.i[0][0]);
  const high = new Map(); m.v.forEach((p, i) => high.set(f(i), Math.max(high.get(f(i)) ?? -99, p[1])));
  const topRoot = [...high].sort((x, y) => y[1] - x[1])[0][0], part = keepTop => ({ v: m.v, vt: m.vt, faces: m.faces.filter(q => (f(q.i[0][0]) === topRoot) === keepTop) });
  return [part(true), part(false)];
}
const [shirtMesh, trousers] = split(suit.mesh);
const dress = MUM ? await proxy('clothes/female_elegantsuit01', 'female_elegantsuit01') : null, skirt = dress && split(dress.mesh)[1];
const CUT = MUM ? { pad: 0.24, collar: 0.5, open: 0.3, hem: 1.45, flare: 0.24 } : { pad: 0.13, collar: 0.08, open: 0.02, hem: 1.0, flare: 0.03 };
const JX = 6, JTOP = 8, JH = 10; // The texture is projected from the front (upper half) and the back (lower half), in decimetres.
function tailor(src, w) {
  const used = [...new Set(src.faces.flatMap(q => q.i.map(c => c[0])))], ix = new Map(used.map((v, i) => [v, i]));
  const v = used.map(i => [...src.v[i]]), bw = used.map(i => new Map(w[i])), faces = src.faces.map(q => q.i.map(c => ix.get(c[0])));
  const near = v.map(() => new Set()), edges = new Map();
  for (const q of faces) q.forEach((a, k) => { const b = q[(k + 1) % q.length]; near[a].add(b); near[b].add(a); const key = Math.min(a, b) + '_' + Math.max(a, b); edges.set(key, edges.has(key) ? null : [a, b]); });
  const normals = () => { const n = v.map(() => [0, 0, 0]); for (const q of faces) for (let k = 2; k < q.length; k++) { const [a, b, c] = [q[0], q[k - 1], q[k]].map(i => v[i]), u = b.map((x, j) => x - a[j]), t = c.map((x, j) => x - a[j]), m = [u[1] * t[2] - u[2] * t[1], u[2] * t[0] - u[0] * t[2], u[0] * t[1] - u[1] * t[0]]; for (const i of [q[0], q[k - 1], q[k]]) for (let j = 0; j < 3; j++) n[i][j] += m[j]; } return n.map(m => { const l = Math.hypot(...m) || 1; return m.map(x => x / l); }); };
  const loops = []; { const next = new Map([...edges.values()].filter(Boolean)); while (next.size) { const s = next.keys().next().value, l = []; let a = s; while (next.has(a)) { l.push(a); const b = next.get(a); next.delete(a); a = b; } loops.push(l); } }
  const rim = new Set(loops.flat()), mid = l => [0, 1, 2].map(j => l.reduce((s, i) => s + v[i][j], 0) / l.length);
  const relax = (n, k) => { for (let r = 0; r < n; r++) { const o = v.map(p => [...p]); v.forEach((p, i) => { const l = rim.has(i) ? [...near[i]].filter(j => rim.has(j)) : [...near[i]]; for (let j = 0; j < 3; j++) p[j] += (l.reduce((s, q) => s + o[q][j], 0) / l.length - p[j]) * k; }); } };
  relax(3, 0.5); normals().forEach((n, i) => { const out = Math.abs(v[i][0]), pad = CUT.pad - 0.04 * smooth(1.8, 4.6, out) - 0.12 * smooth(5.2, 6.2, v[i][1]) * smooth(1.1, 1.8, out); for (let j = 0; j < 3; j++) v[i][j] += n[j] * pad; }); relax(2, 0.35);
  // Soft creases where the sleeves bend.
  normals().forEach((n, i) => { const out = Math.abs(v[i][0]), a = smooth(2, 2.8, out) * (1 - smooth(4.6, 5, out)) * 0.03 * Math.sin(out * 11 + v[i][2] * 3); for (let j = 0; j < 3; j++) v[i][j] += n[j] * a; });
  const extend = (loop, rows, place, weight) => { let prev = loop; for (let r = 1; r <= rows; r++) { const ring = loop.map((i, k) => { const p = place(v[loop[k]], r / rows, k); v.push(p); bw.push(weight(i, p, r / rows)); return v.length - 1; }); ring.forEach((_, k) => { const n = (k + 1) % ring.length; faces.push([prev[n], prev[k], ring[k], ring[n]]); }); prev = ring; } };
  const mix = (a, b, k) => { const m = new Map(); for (const [i, x] of a) m.set(i, x * (1 - k)); for (const [i, x] of b) m.set(i, (m.get(i) ?? 0) + x * k); return m; };
  const legs = (skirt ?? trousers).faces.flatMap(q => q.i.map(c => (skirt ?? src).v[c[0]])), over = (x, y) => { let z = -9; for (const p of legs) if (Math.abs(p[0] - x) < 0.35 && Math.abs(p[1] - y) < 0.4) z = Math.max(z, p[2]); return z; };
  for (const l of loops) {
    const c = mid(l);
    if (Math.abs(c[0]) > 1) extend(l, 2, (p, t) => p.map((x, j) => c[j] + (x - c[j]) * (1 - 0.3 * t) + (j === 0 ? Math.sign(c[0]) * 0.12 * t : j === 1 ? -0.12 * t : 0)), i => bw[i]);
    else if (c[1] > 4) extend(l, 5, (p, t) => [c[0] + (p[0] - c[0]) * (1 + CUT.open * t * t), p[1] + CUT.collar * t, c[2] + (p[2] - c[2]) * (1 + CUT.open * 0.6 * t * t) + 0.08 * t], (i, p, t) => mix(bw[i], new Map([[boneIndex.neck01, 1]]), t * 0.7));
    else extend(l, 9, (p, t) => { const Y = p[1] + (c[1] - p[1]) * t - CUT.hem * t, flare = 1 + CUT.flare * smooth(0, 0.7, t) + 0.02 * Math.sin(Math.atan2(p[0], p[2] - c[2]) * 9) * t; const X = c[0] + (p[0] - c[0]) * flare, z = c[2] + (p[2] - c[2]) * flare, f = smooth(0.1, 0.8, p[2]) * smooth(0, 0.35, t); return [X, Y, z + Math.max(0.12, over(X, Y) + 0.2 - z) * f]; }, (i, p, t) => { const side = smooth(-0.5, 0.5, p[0]), lap = new Map([[boneIndex['upperleg01.L'], side], [boneIndex['upperleg01.R'], 1 - side]]); return mix(mix(bw[i], weights[nearest(p)], 0.85 * t), lap, smooth(-0.3, 0.6, p[2]) * smooth(0.05, 0.4, t)); });
  }
  const n = normals(), N = v.length, vt = [];
  for (const back of [0, 1]) for (const p of v) vt.push([(p[0] + JX) / (2 * JX), 1 - ((JTOP - p[1]) / JH * 0.5 + back * 0.5)]);
  return { mesh: { v, vt, faces: faces.map(q => { const back = q.reduce((s, i) => s + n[i][2], 0) < 0 ? N : 0; return { i: q.map(i => [i, i + back]) }; }) }, w: bw };
}
const jacket = tailor(shirtMesh, suit.w);
// ---- the scarves, his and his mother's ----------------------------------------------------------------
const y0 = at('neck01')[1];
function onCoat(x, y) { let z = -9; for (const p of jacket.mesh.v) if ((p[0] - x) ** 2 + (p[1] - y) ** 2 < 0.25) z = Math.max(z, p[2]); return z; }
const scarf = (() => {
  const v = [], vt = [], faces = [], w = [], grid = (nu, nv, f, uv, wt) => { const b = v.length; for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { v.push(f(i / nu, j / nv)); vt.push(uv(i / nu, j / nv)); w.push(wt(i / nu)); } for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const q = [b + i * (nv + 1) + j, b + (i + 1) * (nv + 1) + j, b + (i + 1) * (nv + 1) + j + 1, b + i * (nv + 1) + j + 1]; faces.push({ i: q.map(k => [k, k]) }); } };
  const neck = () => new Map([[boneIndex.spine01, 0.6], [boneIndex.neck01, 0.4]]), chest = () => new Map([[boneIndex.spine01, 1]]);
  // Two loose turns around the neck, with folds running along the cloth.
  for (const [k, R, r, dy] of MUM ? [[0, 0.86, 0.33, 0.62], [1, 1.02, 0.36, 0.28]] : [[0, 0.8, 0.22, 0.42], [1, 0.92, 0.25, 0.14]]) grid(72, 22, (u, t) => { const a = u * Math.PI * 2 + k, b = -t * Math.PI * 2, q = r * (1 + 0.16 * Math.sin(b * 5 + a * 2 + k) + 0.1 * Math.sin(a * 3 + b * 2)); return [Math.sin(a) * (R + Math.cos(b) * q), y0 + dy + Math.sin(b) * q * 1.05 + 0.09 * Math.sin(a * 2 + 1 + k) - 0.2 * Math.cos(a), (MUM ? 0.12 : 0.24) + Math.cos(a) * (R * 0.98 + Math.cos(b) * q)]; }, (u, t) => [0.02 + 0.3 * t, 1 - (0.05 + 0.4 * u)], neck);
  // The long end hanging down the front, with tassels.
  const L = 3.3, tail = (x0, ww, u0, len, off) => grid(30, 8, (u, t) => { const y = y0 + 0.15 - u * len, x = x0 + (t - 0.5) * ww * (0.75 + 0.35 * u) + 0.05 * Math.sin(u * 5), z = onCoat(x0, Math.max(y, 2.2)); return [x, y, z + off + 0.09 * Math.sin(t * 13 + u * 2) + 0.05 * Math.sin(u * 9)]; }, (u, t) => [u0 + 0.28 * t, 1 - (0.02 + 0.96 * u)], chest);
  if (MUM) { tail(0.38, 0.95, 0.36, L, 0.2); tail(0.05, 0.8, 0.68, L * 0.55, 0.1); } else { tail(0.3, 0.85, 0.36, 3.7, 0.2); tail(-0.22, 0.8, 0.68, 2.7, 0.1); }
  return { mesh: { v, vt, faces }, w };
})();
const loose = { v: [], vt: [], faces: [] }, looseW = [];
// The stock hair lies on the padding of the back; loose strands of our own fall over both shoulders and hide its cut edge.
{
  const m = MUM ? loose : hair.mesh, W = MUM ? looseW : hair.w, y1 = at('neck01')[1], eye = at('eye.L'), r = (() => { let q = 7; return () => (q = (q * 16807) % 2147483647) / 2147483647; })();
  const torso = (MUM ? jacket.mesh.v : [...jacket.mesh.v, ...scarf.mesh.v]).filter(p => Math.abs(p[0]) < 2.4), surface = (x, y, sg) => { let best = -9; for (const p of torso) if ((p[0] - x) ** 2 + (p[1] - y) ** 2 < 0.3) best = Math.max(best, sg * p[2]); return best; };
  if (MUM) hair.mesh.faces = hair.mesh.faces.filter(q => q.i.every(c => { const p = hair.mesh.v[c[0]]; return p[2] > -0.95 && p[1] > y1 + 0.45; })); // the cap without its ponytail
  m.v.forEach(p => { const k = smooth(y1 + 1.1, y1 - 0.35, p[1]); if (!k) return; const z = surface(p[0], p[1], -1); if (z > -5) p[2] += (Math.min(p[2], -z - 0.08) - p[2]) * k; });
  m.faces = m.faces.filter(q => q.i.every(c => m.v[c[0]][1] > y1 + 0.95));
  const spline = (P, t) => { const n = P.length - 1, f = Math.min(n - 1e-6, t * n), i = Math.floor(f), u = f - i, g = k => P[Math.max(0, Math.min(n, k))]; return [0, 1, 2].map(a => { const [p0, p1, p2, p3] = [g(i - 1)[a], g(i)[a], g(i + 1)[a], g(i + 2)[a]]; return 0.5 * (2 * p1 + (p2 - p0) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u * u + (3 * p1 - p0 - 3 * p2 + p3) * u ** 3); }); };
  // Outline of the stock hair by height above the eyes: half width, back and front.
  const cap = MUM ? [...new Set(hair.mesh.faces.flatMap(q => q.i.map(c => c[0])))].map(i => hair.mesh.v[i]) : [], slice = h => { const l = cap.filter(p => Math.abs(p[1] - eye[1] - h) < 0.14); return l.length ? [h, Math.max(0.1, ...l.map(p => Math.abs(p[0]))), Math.min(...l.map(p => p[2])), Math.max(...l.map(p => p[2]))] : null; };
  const crown = MUM ? Math.max(...cap.map(p => p[1])) - eye[1] + 0.03 : 0;
  const RIM = MUM ? [[crown, 0.05, 0.25, 0.4], ...[1.3, 1.15, 1, 0.8, 0.6, 0.4, 0.2, 0, -0.2, -0.4, -0.6, -0.8].filter(h => h < crown - 0.05).map(slice).filter(Boolean)] : [[1.44, 0.06, 0.3, 0.8], [1.3, 0.44, 0.0, 1.05], [1.15, 0.63, -0.19, 1.29], [0.9, 0.8, -0.42, 1.5], [0.65, 0.91, -0.48, 1.55], [0.4, 1.01, -0.56, 1.52], [0.15, 1.08, -0.6, 1.45], [-0.1, 1.1, -0.63, 1.38], [-0.35, 1.13, -0.7, 1.28], [-0.6, 1.15, -0.75, 1.2], [-0.9, 1.17, -0.8, 1.15]];
  const rim = (h, a, s) => { let n = 1; while (n < RIM.length - 1 && RIM[n][0] > h) n++; const [A, B] = [RIM[n - 1], RIM[n]], t = Math.min(1, Math.max(0, (A[0] - h) / (A[0] - B[0]))), [, w, z0, z1] = A.map((x, i) => x + (B[i] - x) * t), zc = 0.45, c = Math.cos(a); return [s * Math.sin(a) * w, eye[1] + h, zc + c * (c > 0 ? z1 - zc : zc - z0)]; };
  const unit = a => { const l = Math.hypot(...a) || 1; return a.map(x => x / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const ribbon = (P, w0, w1, lift, side, from = 99) => {
    const N = 32, tile = Math.floor(r() * 4), u0 = 0.63 + tile * 0.052, ph = r() * 6, amp = 0.05 + r() * 0.08, b = m.v.length, bt = m.vt.length, line = [];
    for (let i = 0; i <= N; i++) {
      const c = spline(P, i / N), h = c[1] - eye[1], k = smooth(-1.3, -0.6, h), up = smooth(0.7, 1.4, h), out = unit([c[0], up * 1.5, c[2] - 0.45]), turn = smooth(-1.7, 0.4, h), n = unit([out[0] * turn + (1 - turn) * 0.3 * c[0], out[1] * turn + 0.4 * (1 - k) * turn, out[2] * turn + (1 - turn * 0.8) * side * 0.9]);
      for (let a = 0; a < 3; a++) c[a] += n[a] * lift * (0.7 - 0.6 * up) * k;
      const z = surface(c[0], c[1], side); if (c[1] < from && z > -5 && side * c[2] < z + lift) c[2] = side * (z + lift); line.push([c, n]);
    }
    for (let pass = 0; pass < 2; pass++) for (let i = 1; i < N; i++) for (let a = 0; a < 3; a++) line[i][0][a] += ((line[i - 1][0][a] + line[i + 1][0][a]) / 2 - line[i][0][a]) * 0.5;
    line.forEach(([c, n], i) => { const t = i / N, g = unit(line[Math.min(N, i + 1)][0].map((x, a) => x - line[Math.max(0, i - 1)][0][a])), o = unit(cross(g, n)), w = w0 + (w1 - w0) * smooth(0, 0.35, t), wave = amp * smooth(0.35, 1, t) * Math.sin(t * 13 + ph);
      for (const e of [-1, 0, 1]) { m.v.push(c.map((x, a) => x + o[a] * (e * w / 2 + wave) + n[a] * (e ? 0 : 0.045))); m.vt.push([u0 + 0.004 + (e + 1) / 2 * 0.044, 1 - (0.735 + t * 0.225)]); } });
    for (let i = 0; i < N; i++) for (const e of [0, 1]) { const q = [i * 3 + e, i * 3 + e + 1, i * 3 + e + 4, i * 3 + e + 3]; m.faces.push({ i: q.map(k => [b + k, bt + k]) }); }
  };
  const SWEEP = { 1.42: 0.5, 1.28: 0.5, 1.05: 0.58, 0.7: 0.76, 0.25: 0.93 }, HEADS = [1.42, 1.28, 1.05, 0.7, 0.25, -0.2, -0.65];
  if (MUM) for (const s of [-1, 1]) for (let i = 0; i < 54; i++) {
    // Swept back from the forehead, then falling behind the ears into the scarf, a little wild.
    const u = i / 53, a = 0.35 + u * 2.7, back = h => Math.min(3.05, a + (2.25 - Math.min(a, 2.25)) * smooth(1.0, 0.0, h) * 0.92), wild = 0.05 + r() * 0.13, end = y1 + 0.55 - r() * 0.45, f = rim(-0.7, back(-0.7), s);
    ribbon([...[crown, crown - 0.07, crown - 0.22, 0.65, 0.25, -0.2, -0.6].map(h => rim(h, back(h), s)), [f[0] * 1.12, y1 + 0.95, f[2] - 0.05], [f[0] * (1.15 + wild), end, f[2] - 0.12 + 0.2 * (r() - 0.5)]], 0.26, 0.34, 0.04 + (i % 4) * 0.035 + wild * 0.4, -1);
  }
  else for (const s of [-1, 1]) for (let i = 0; i < 40; i++) {
    const u = i / 39, layer = i % 3, a = 1.0 + u * 1.15, len = (s > 0 ? 2.5 : 2.0) - u * 0.5 + r() * 0.6, x1 = 0.72 + u * 0.95 + (r() - 0.5) * 0.14;
    ribbon([...HEADS.map(h => rim(h, a * (SWEEP[h] ?? 1), s)), [s * (0.92 + 0.62 * u), y1 + 0.35, 0.95 - u * 0.7], [s * x1, y1 - 0.25, 1.0 - u * 0.4], [s * (x1 + 0.03), y1 - len * 0.55, 1.2], [s * (x1 - 0.08 + r() * 0.2), y1 - len, 1.2]], 0.34, 0.42, 0.05 + layer * 0.045, 1);
  }
  // Behind the ears the hair falls over the shoulder blades and closes the side.
  if (!MUM) for (const s of [-1, 1]) for (let i = 0; i < 26; i++) { const u = i / 25, a = 1.6 + u * 0.85, len = 1.5 + r() * 0.8, w = 1.32 - u * 0.12; ribbon([...HEADS.map(h => rim(h, a, s)), [s * w, y1 + 0.45, 0.4 - u * 0.95], [s * (w + 0.14), y1 + 0.02, -0.1 - u * 0.85], [s * (w + 0.1), y1 - len * 0.6, -1.15], [s * (w + 0.05 + (r() - 0.5) * 0.15), y1 - len, -1.2]], 0.4, 0.46, 0.05 + (i % 3) * 0.045, -1, y1 - 0.45); }
  if (!MUM) for (let i = 0; i < 40; i++) { const x = (i / 39 * 2 - 1), s = Math.sign(x), a = Math.PI - Math.abs(x) * 1.05, len = 1.6 + r() * 0.9; ribbon([...HEADS.map(h => rim(h, a, s)), [x * 1.3, y1 + 0.35, -0.95 + 0.4 * x * x], [x * 1.45, y1 - len * 0.45, -1.3], [x * 1.5 + (r() - 0.5) * 0.15, y1 - len, -1.3]], 0.3, 0.42, 0.06 + (i % 3) * 0.045, -1); }
  for (let i = W.length; i < m.v.length; i++) { const h = m.v[i][1], k = smooth(eye[1] - 0.35, y1 - 0.3, h), n = 4 * k * (1 - k) * 0.6; W[i] = new Map([[boneIndex.head, (1 - k) * (1 - n)], [boneIndex.neck01, n], [boneIndex.spine01, k * (1 - n)]]); }
}
// ---- his mother's braid ----
if (MUM) { // One braid, falling forward over her left shoulder.
  const b = await proxy('hair/braid01', 'braid01'), low = y0 + 0.55, keep = b.mesh.faces.filter(q => q.i.every(c => b.mesh.v[c[0]][1] < low)), ids = [...new Set(keep.flatMap(q => q.i.map(c => c[0])))], ext = a => { const l = ids.map(i => b.mesh.v[i][a]); return [Math.min(...l), Math.max(...l)]; };
  const [ya, yb] = ext(1), slice = new Map(); for (const i of ids) { const k = Math.round((yb - b.mesh.v[i][1]) / (yb - ya) * 14); if (!slice.has(k)) slice.set(k, []); slice.get(k).push(b.mesh.v[i]); }
  const mid = k => { const l = slice.get(Math.min(14, Math.max(0, k))) ?? [...slice.values()][0]; return [0, 2].map(a => l.reduce((s, p) => s + p[a], 0) / l.length); };
  const v = b.mesh.v.map(p => { const t = Math.min(1, Math.max(0, (yb - p[1]) / (yb - ya))), c = mid(Math.round(t * 14)), y = at('eye.L')[1] - 0.45 - t * 2.5, x = 0.98 + 0.12 * Math.sin(t * 3) - 0.12 * t; return [x + (p[0] - c[0]) * 0.6, y, Math.max(0.62 + 0.4 * t, y < y0 + 0.4 ? onCoat(x, y) + 0.42 : 0) + (p[2] - c[1]) * 0.6]; });
  // A little smoothing over the length, so it hangs in one curve.
  globalThis.braid = { mesh: { v, vt: b.mesh.vt, faces: keep }, w: v.map(p => { const k = smooth(y0 + 1, y0 - 0.4, p[1]); return new Map([[boneIndex.head, 1 - k], [boneIndex.spine01, k]]); }) };
}

const brows = await proxy('eyebrows/eyebrow001', 'eyebrow001', { tweak: onlyHead });
const lashes = await proxy('eyelashes/eyelashes01', 'eyelashes01');
const eyes = await proxy('eyes/high-poly', 'high-poly', {
  tweak: (m, w) => m.v.forEach((p, i) => { w[i] = new Map([[boneIndex[p[0] > 0 ? 'eye.L' : 'eye.R'], 1]]); }),
});
// Under the coat nothing of the body is needed; her legs stay, in black tights.
const hidden = new Set(MUM ? [...[...suit.del].filter(i => base.v[i][1] > 0.3), ...dress.del, ...[...shoes.del].filter(i => base.v[i][1] < at('foot.L')[1] - 0.35)] : [...suit.del, ...shoes.del]);
const leg = f => MUM && f.i.every(c => base.v[c[0]][1] < 0.6);
const body = { v: base.v, vt: base.vt, faces: base.faces.filter(f => f.g === 'body' && !f.i.every(c => hidden.has(c[0])) && !leg(f)) };
const tights = { v: base.v, vt: base.vt, faces: base.faces.filter(f => f.g === 'body' && !f.i.every(c => hidden.has(c[0])) && leg(f)) };

// ---- write GLB ----------------------------------------------------------------------------------
const used = MUM ? [shoes.mesh] : [suit.mesh, shoes.mesh];
const floor = Math.min(...used.flatMap(m => m.v.map(p => p[1])));
const S = 0.1 * (MUM ? 1.6 / 1.61 : 1.72 / 1.783); // metres per decimetre: 1.72 m and about 1.6 m tall
const doc = new Document();
doc.createExtension(EXTTextureWebP).setRequired(true);
const buf = doc.createBuffer();
const acc = (type, arr) => doc.createAccessor().setType(type).setArray(arr).setBuffer(buf);
const mesh = doc.createMesh(WHO);

function addPrimitive(name, m, w, texture, opts = {}) {
  const normals = m.v.map(() => [0, 0, 0]);
  const tris = [];
  for (const f of m.faces) for (let k = 2; k < f.i.length; k++) tris.push([f.i[0], f.i[k - 1], f.i[k]]);
  for (const t of tris) {
    const [a, b, c] = t.map(x => m.v[x[0]]);
    const u = b.map((x, k) => x - a[k]), v = c.map((x, k) => x - a[k]);
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    for (const x of t) for (let k = 0; k < 3; k++) normals[x[0]][k] += n[k];
  }
  const seen = new Map(), pos = [], nor = [], uv = [], ji = [], jw = [], idx = [];
  for (const t of tris) for (const [vi, ti] of t) {
    const key = vi * 100000 + ti;
    let id = seen.get(key);
    if (id === undefined) {
      seen.set(key, id = pos.length / 3);
      const p = m.v[vi], n = normals[vi], l = Math.hypot(...n) || 1;
      pos.push(p[0] * S, (p[1] - floor) * S, p[2] * S);
      nor.push(n[0] / l, n[1] / l, n[2] / l);
      const tc = m.vt[ti] ?? [0, 0];
      uv.push(tc[0], 1 - tc[1]);
      let list = [...w[vi]].sort((a, b) => b[1] - a[1]).slice(0, 4);
      if (!list.length) list = [[0, 1]];
      const sum = list.reduce((s, x) => s + x[1], 0) || 1;
      for (let k = 0; k < 4; k++) { ji.push(list[k]?.[0] ?? 0); jw.push((list[k]?.[1] ?? 0) / sum); }
    }
    idx.push(id);
  }
  const mat = doc.createMaterial(name).setRoughnessFactor(opts.rough ?? 0.8).setMetallicFactor(0);
  mat.setBaseColorTexture(doc.createTexture(name).setImage(texture).setMimeType('image/webp'));
  if (opts.normal) mat.setNormalTexture(doc.createTexture(name + '_n').setImage(opts.normal).setMimeType('image/webp'));
  if (opts.double) mat.setDoubleSided(true);
  if (opts.alpha) mat.setAlphaMode(opts.alpha).setDoubleSided(true);
  mesh.addPrimitive(doc.createPrimitive().setMaterial(mat).setIndices(acc('SCALAR', new Uint32Array(idx)))
    .setAttribute('POSITION', acc('VEC3', new Float32Array(pos))).setAttribute('NORMAL', acc('VEC3', new Float32Array(nor)))
    .setAttribute('TEXCOORD_0', acc('VEC2', new Float32Array(uv))).setAttribute('JOINTS_0', acc('VEC4', new Uint8Array(ji)))
    .setAttribute('WEIGHTS_0', acc('VEC4', new Float32Array(jw))));
  console.log(name, pos.length / 3, 'vertices');
}
const webp = (img, size, quality = 86) => img.resize(size, size).webp({ quality, alphaQuality: 90 }).toBuffer();
const png = p => sharp(sys(p));

// Brown hair, lighter and more golden towards the tips.
async function hairTexture() {
  const { data, info } = await png('hair/long01/long01_diffuse.png').resize(2048, 2048).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  for (let i = 0; i < data.length; i += 4) {
    const y = Math.floor(i / 4 / info.width) / info.height;
    const l = (data[i] * 0.45 + data[i + 1] * 0.4 + data[i + 2] * 0.15) / 255;
    const a = data[i + 3] / 255, t = smooth(0.1, 0.9, y);
    // Fully transparent texels are white in the source; pull them towards hair colour to avoid bright fringes.
    const lit = a < 0.75 ? 0.3 : l, g = Math.min(1, Math.pow(lit * (1.5 + t * 1.5), 0.9));
    data[i] = 255 * Math.min(1, g * (0.60 + 0.34 * t)); data[i + 1] = 255 * Math.min(1, g * (0.42 + 0.29 * t)); data[i + 2] = 255 * Math.min(1, g * (0.28 + 0.18 * t));
  }
  // Loose strands, painted into the empty corner of the sheet.
  const N = 2048, w = 0.052 * N, h = 0.24 * N, x0 = 0.63 * N, y0 = 0.73 * N; let q = 11; const r = () => (q = (q * 16807) % 2147483647) / 2147483647;
  const tones = MUM ? [['#38164f', '#6b3a96'], ['#4a2070', '#8450b4'], ['#2c1040', '#5a2f82'], ['#5a2c86', '#9a68c8']] : [['#4a3323', '#7d5839'], ['#5a3f2b', '#956c44'], ['#3f2b1e', '#75523a'], ['#6a4b32', '#a67e50']];
  let o = tones.map(([a, b], i) => `<linearGradient id="g${i}" gradientUnits="userSpaceOnUse" x1="0" y1="${y0}" x2="0" y2="${y0 + h}"><stop offset="0" stop-color="${a}"/><stop offset=".45" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`).join('');
  for (let t = 0; t < 4; t++) for (let i = 0; i < 90; i++) { const u = r(), e = 0.62 + 0.36 * r(), cx = x0 + (t + 0.5) * w, a = (u - 0.5) * w * 0.86, b = a * (0.25 + 0.5 * r()) + (r() - 0.5) * 8; o += `<path d="M${cx + a} ${y0} C${cx + a + 4 * r()} ${y0 + h * e * 0.4} ${cx + b * 1.6 - 4 * r()} ${y0 + h * e * 0.7} ${cx + b} ${y0 + h * e}" fill="none" stroke="url(#g${(r() * 4) | 0})" stroke-width="${2.2 + r() * 2.2}"/>`; }
  for (let y = Math.floor(y0); y < N; y++) for (let x = Math.floor(x0); x < x0 + 4 * w; x++) { const k = (y * N + x) * 4; data[k] = 96; data[k + 1] = 68; data[k + 2] = 45; data[k + 3] = 0; }
  const sheet = await sharp(data, { raw: info }).composite([{ input: Buffer.from(`<svg width="${N}" height="${N}">${o}</svg>`) }]).raw().toBuffer({ resolveWithObject: true });
  return webp(sharp(sheet.data, { raw: sheet.info }), 2048);
}
// A dusty blue shirt with a yellow U-Bahn on the chest.
const print = `<svg width="2048" height="2048"><g transform="translate(1146 342)">
<circle r="140" fill="#2d4a78"/><circle r="124" fill="#e9e2cf"/>
<path d="M-62 74V-42q0-36 36-36h52q36 0 36 36V74z" fill="#f0b71a"/><rect x="-62" y="26" width="124" height="10" fill="#7a5a10"/>
<rect x="-50" y="-46" width="42" height="56" rx="6" fill="#23303c"/><rect x="8" y="-46" width="42" height="56" rx="6" fill="#23303c"/>
<circle cx="-40" cy="54" r="9" fill="#fff8d8"/><circle cx="40" cy="54" r="9" fill="#fff8d8"/><rect x="-26" y="-70" width="52" height="16" rx="4" fill="#23303c"/>
<path d="M-84 92H84" stroke="#7b7464" stroke-width="8"/></g></svg>`;
const shirt = await png('clothes/male_casualsuit02/male_casualsuit02_diffuse.png').removeAlpha().composite([{ input: Buffer.from(print) }]).png().toBuffer();
// Bright blue shell with a covered front, black zips and darker seams; the same drawing also gives the relief.
// A chunky knitted sweater: columns of V-shaped stitches, ribbed at waist, cuffs and neck.
const WOOL = [47, 92, 70];
async function knit() {
  const N = 2048, col = Buffer.alloc(N * N * 3), h = new Float32Array(N * N), W = 13, R = 10, per = 2 * JX / N;
  const soft = await sharp(Buffer.from(Array.from({ length: 64 * 64 }, (_, i) => (Math.imul(i + 1, 2654435761) >>> 24))), { raw: { width: 64, height: 64, channels: 1 } }).resize(N, N, { kernel: 'cubic' }).greyscale().raw().toBuffer();
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const X = i * per - JX, Y = JTOP - (j % 1024) / 1024 * JH, rib = Math.max(1 - smooth(-0.55, -0.45, Y), smooth(4.75, 4.85, Math.abs(X)), smooth(6.55, 6.65, Y) * (Math.abs(X) < 1.3 ? 1 : 0)), sleeve = Math.abs(X) > 2.1;
    const a = sleeve ? j : i, b = sleeve ? i : j, u = a / W % 1, side = Math.abs(u - 0.5) * 2, v = ((b + side * R * 0.9) / R) % 1, loop = Math.sqrt(Math.max(0, 1 - (2 * v - 1) ** 2)) * Math.sqrt(Math.max(0, 1 - (2 * Math.abs(side - 0.5)) ** 4)), ribs = 0.5 + 0.5 * Math.cos(a / (W * 2) * Math.PI * 2), k = j * N + i;
    h[k] = loop * 2.4 + rib * ribs * 5 + soft[k] / 255 * 3; const l = 0.55 + 0.45 * loop - rib * (1 - ribs) * 0.3 + (soft[k] / 255 - 0.5) * 0.12 + ((Math.imul(k, 1597334677) >>> 24) / 255 - 0.5) * 0.14; for (let c = 0; c < 3; c++) col[k * 3 + c] = Math.max(0, Math.min(255, WOOL[c] * l * 1.25));
  }
  const n = Buffer.alloc(N * N * 3); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const g = (i, j) => h[((j + N) % N) * N + (i + N) % N], dx = (g(x - 1, y) - g(x + 1, y)) * 0.6, dy = (g(x, y + 1) - g(x, y - 1)) * 0.6, l = Math.hypot(dx, dy, 1), k = (y * N + x) * 3; n[k] = 127.5 + 127.5 * dx / l; n[k + 1] = 127.5 + 127.5 * dy / l; n[k + 2] = 127.5 + 127.5 / l; }
  const img = d => webp(sharp(d, { raw: { width: N, height: N, channels: 3 } }), N); return { map: await img(col), normal: await img(n) };
}
// His rainbow scarf: broad knitted bands with a fringe in the same colours.
const RAINBOW = ['#d9252a', '#ef7d1a', '#f6cf27', '#2f9e4b', '#2467c9', '#4a3aa3', '#8a35a0'];
function rainbowScarf() {
  let o = ''; for (let i = 0; i < 16; i++) o += `<rect x="0" y="${i * 66}" width="352" height="67" fill="${RAINBOW[i % 7]}"/>`;
  for (const [x, w, len] of [[352, 326, 14], [678, 346, 10]]) { const b = 884 / len; for (let i = 0; i < len; i++) o += `<rect x="${x}" y="${i * b}" width="${w}" height="${b + 1}" fill="${RAINBOW[i % 7]}"/>`; for (let i = 0; i < 26; i++) o += `<path d="M${x + 18 + i * 11.2} 880 q${i % 5 - 2} 50 ${i % 3 * 3 - 3} ${100 + i * 7 % 24}" stroke="${RAINBOW[i % 7]}" stroke-width="7" fill="none"/>`; }
  let rows = ''; for (let y = 0; y < 884; y += 7) rows += `<rect y="${y}" width="1024" height="2" fill="#000" opacity=".13"/>`;
  return Buffer.from(`<svg width="1024" height="1024">${o}${rows}</svg>`);
}
const eyeTexture = await webp(png('eyes/materials/blue_eye.png').ensureAlpha(), 512);

if (!MUM) {
addPrimitive('skin', body, weights, await webp(png('skins/young_caucasian_male2/young_lightskinned_male_diffuse2.png').modulate({ saturation: 0.92 }), 2048), { rough: 0.55 });
const cloth = await webp(png('clothes/male_casualsuit02/male_casualsuit02_normal.png'), 2048);
addPrimitive('shirt', shirtMesh, suit.w, await webp(sharp(shirt).modulate({ saturation: 0.72, brightness: 0.92 }), 1024), { rough: 0.9, normal: cloth });
addPrimitive('trousers', trousers, suit.w, await webp(sharp(shirt).modulate({ saturation: 0.35 }).linear([0.2, 0.22, 0.3], [6, 7, 12]), 1024), { rough: 0.92, normal: cloth });
const wool = await knit(); addPrimitive('sweater', jacket.mesh, jacket.w, wool.map, { rough: 0.95, normal: wool.normal, double: true });
addPrimitive('scarf', scarf.mesh, scarf.w, await webp(sharp(rainbowScarf()).ensureAlpha(), 1024), { rough: 0.9, normal: wool.normal, alpha: 'MASK' });
addPrimitive('shoes', shoes.mesh, shoes.w, await webp(png('clothes/shoes01/shoes01_diffuse.png'), 1024), { rough: 0.55, normal: await webp(png('clothes/shoes01/shoes01_normal.png'), 1024) });
addPrimitive('eyes', eyes.mesh, eyes.w, eyeTexture, { rough: 0.08, alpha: 'MASK' });
addPrimitive('brows', brows.mesh, brows.w, await webp(png('eyebrows/eyebrow001/eyebrow001.png').linear([1.7, 1.35, 1, 1], [38, 26, 14, 0]), 512), { alpha: 'BLEND' });
addPrimitive('lashes', lashes.mesh, lashes.w, await webp(png('eyelashes/eyelashes01/eyelashes01.png'), 512), { alpha: 'BLEND' });
addPrimitive('hair', hair.mesh, hair.w, await hairTexture(), { rough: 0.5, alpha: 'MASK' });
} else {
  // Recolours a scan by brightness, from a shadow tone to a light tone.
  const tint = async (file, size, lo, hi, gain = 1.6) => { const { data, info } = await png(file).resize(size, size).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); for (let i = 0; i < data.length; i += 4) { const l = Math.min(1, (data[i] * 0.4 + data[i + 1] * 0.4 + data[i + 2] * 0.2) / 255 * gain); for (let k = 0; k < 3; k++) data[i + k] = lo[k] + (hi[k] - lo[k]) * l; } return webp(sharp(data, { raw: info }), size); };
  const speckle = async (N, seed, base, amp, blur) => { const d = Buffer.alloc(N * N * 3); let q = seed; for (let i = 0; i < N * N; i++) { q = (q * 1103515245 + 12345) & 0x7fffffff; const n = ((q >> 16 & 255) / 255 - 0.5) * amp; for (let k = 0; k < 3; k++) d[i * 3 + k] = Math.max(0, Math.min(255, base[k] + n)); } return sharp(await sharp(d, { raw: { width: N, height: N, channels: 3 } }).blur(blur).png().toBuffer()); };
  const X = x => (x + JX) / (2 * JX) * 2048, Y = y => (JTOP - y) / JH * 1024;
  const coatArt = `<svg width="2048" height="2048"><path d="M${X(0.3)} ${Y(7)} L${X(0.34)} ${Y(-3)}" stroke="#060607" stroke-width="7"/><path d="M${X(-0.9)} ${Y(6.6)} L${X(0.1)} ${Y(5.0)} L${X(1.0)} ${Y(6.6)}" stroke="#08080a" stroke-width="7" fill="none"/>${[4.6, 3.2, 1.8].map(y => `<circle cx="${X(0.62)}" cy="${Y(y)}" r="25" fill="#050506" stroke="#3a3a40" stroke-width="4"/>`).join('')}<path d="M${X(-1.9)} ${Y(1.4)} h170 M${X(1.05)} ${Y(1.4)} h170" stroke="#060607" stroke-width="9"/></svg>`;
  const wool = await speckle(2048, 5, [33, 32, 36], 90, 0.9), relief = async (N, seed, k) => { const { data } = await (await speckle(N, seed, [128, 128, 128], 255, 1.3)).removeAlpha().raw().toBuffer({ resolveWithObject: true }), o = Buffer.alloc(N * N * 3), g = (x, y) => data[(((y + N) % N) * N + (x + N) % N) * 3] / 255; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const a = (g(x - 1, y) - g(x + 1, y)) * k, b = (g(x, y + 1) - g(x, y - 1)) * k, l = Math.hypot(a, b, 1), i = (y * N + x) * 3; o[i] = 127.5 + 127.5 * a / l; o[i + 1] = 127.5 + 127.5 * b / l; o[i + 2] = 127.5 + 127.5 / l; } return webp(sharp(o, { raw: { width: N, height: N, channels: 3 } }), N); };
  const fuzz = await relief(1024, 3, 2.2);
  // The scarf: magenta, violet and red around the neck, glowing orange at the long end, tassels of every colour.
  const T = ['#d8262e', '#f2a01e', '#2f7fd0', '#e6399b', '#38a06a', '#f4c531', '#7a3fb0', '#1fb0b0']; let tassels = ''; for (let i = 0; i < 34; i++) for (const [a, b] of [[368, 286], [696, 286]]) { const x = a + i / 33 * b * 0.99; tassels += `<path d="M${x} 880 q${(i % 5) - 2} 50 ${(i % 3) * 3 - 3} ${96 + (i * 7) % 24}" stroke="${T[(i * 3 >> 1) % 8]}" stroke-width="6" fill="none" stroke-linecap="round"/>`; }
  const scarfArt = `<svg width="1024" height="1024"><defs><linearGradient id="n" x1="0" y1="0" x2="1" y2="0.25"><stop offset="0" stop-color="#c4286f"/><stop offset=".3" stop-color="#8b2f97"/><stop offset=".55" stop-color="#d83a3a"/><stop offset=".8" stop-color="#b3288a"/><stop offset="1" stop-color="#e2553a"/></linearGradient><linearGradient id="t" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b72c80"/><stop offset=".22" stop-color="#e0483a"/><stop offset=".5" stop-color="#f39a1c"/><stop offset=".85" stop-color="#f6b02a"/><stop offset="1" stop-color="#e2612a"/></linearGradient></defs><rect width="350" height="1024" fill="url(#n)"/><rect x="350" width="674" height="884" fill="url(#t)"/>${[370, 700].map(x => `<path d="M${x + 60} 330 q80 -90 150 20 q60 110 -60 150 q-120 20 -90 -170" fill="#de4a26" opacity=".7"/><path d="M${x + 30} 640 q130 -70 230 40" stroke="#d6386a" stroke-width="22" fill="none" opacity=".6"/>`).join('')}${tassels}</svg>`;
  const purple = [[26, 9, 44], [150, 84, 205]];
  addPrimitive('skin', body, weights, await webp(png('skins/middleage_caucasian_female/middleage_lightskinned_female_diffuse.png').modulate({ saturation: 1.05 }), 2048), { rough: 0.55 });
  addPrimitive('tights', tights, weights, await webp(await speckle(256, 2, [20, 20, 24], 10, 0.5), 256), { rough: 0.8 });
  addPrimitive('skirt', skirt, dress.w, await webp(await speckle(1024, 8, [62, 60, 62], 60, 0.8), 1024), { rough: 0.95, normal: fuzz, double: true });
  addPrimitive('coat', jacket.mesh, jacket.w, await webp(sharp(await wool.composite([{ input: Buffer.from(coatArt) }]).png().toBuffer()), 2048), { rough: 0.97, normal: fuzz, double: true });
  addPrimitive('scarf', scarf.mesh, scarf.w, await webp(sharp(Buffer.from(scarfArt)), 1024), { rough: 0.9, normal: fuzz, alpha: 'MASK' });
  addPrimitive('shoes', shoes.mesh, shoes.w, await webp(png('clothes/shoes01/shoes01_diffuse.png').modulate({ saturation: 0.2, brightness: 0.35 }), 1024), { rough: 0.5, normal: await webp(png('clothes/shoes01/shoes01_normal.png'), 1024) });
  addPrimitive('eyes', eyes.mesh, eyes.w, await webp(png('eyes/materials/bluegreen_eye.png').ensureAlpha(), 512), { rough: 0.08, alpha: 'MASK' });
  addPrimitive('brows', brows.mesh, brows.w, await webp(png('eyebrows/eyebrow001/eyebrow001.png').linear([1.3, 1.1, 1, 1], [24, 16, 12, 0]), 512), { alpha: 'BLEND' });
  addPrimitive('lashes', lashes.mesh, lashes.w, await webp(png('eyelashes/eyelashes01/eyelashes01.png'), 512), { alpha: 'BLEND' });
  addPrimitive('hair', hair.mesh, hair.w, await tint('hair/ponytail01/ponytail01_diffuse.png', 1024, ...purple, 1.5), { rough: 0.5, alpha: 'MASK' });
  addPrimitive('hair', loose, looseW, await hairTexture(), { rough: 0.5, alpha: 'MASK' });
  addPrimitive('hair', braid.mesh, braid.w, await tint('hair/braid01/braid01_diffuse.png', 1024, ...purple, 2.8), { rough: 0.55, alpha: 'MASK' });
}

const nodes = names.map(n => doc.createNode(n));
const skin = doc.createSkin('rig');
const ibm = new Float32Array(names.length * 16);
names.forEach((n, i) => {
  const p = joints[i], pn = rig.bones[n].parent ? resolve(rig.bones[n].parent) : null;
  const q = pn ? joints[boneIndex[pn]] : [0, floor, 0];
  nodes[i].setTranslation([(p[0] - q[0]) * S, (p[1] - q[1]) * S, (p[2] - q[2]) * S]);
  if (pn) nodes[boneIndex[pn]].addChild(nodes[i]);
  skin.addJoint(nodes[i]);
  ibm.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -p[0] * S, -(p[1] - floor) * S, -p[2] * S, 1], i * 16);
});
skin.setInverseBindMatrices(acc('MAT4', ibm)).setSkeleton(nodes[0]);
doc.createScene(WHO).addChild(nodes[0]).addChild(doc.createNode(WHO + '_mesh').setMesh(mesh).setSkin(skin));
await mkdir('public/assets/models', { recursive: true });
await new NodeIO().registerExtensions(ALL_EXTENSIONS).write(`public/assets/models/${WHO}.glb`, doc);
const top = Math.max(...body.v.slice(0, 13380).map(p => p[1]));
console.log('height', ((top - floor) * S).toFixed(3), 'm,', names.length, 'bones');
