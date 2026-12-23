import * as THREE from 'three';
import { Water } from 'three/addons/objects/Water.js';
import { Kit } from '../core/kit.js';
import { scanned, plain, glow, canvasTexture, normalsFrom, rng, noise2D } from '../core/materials.js';
import { buildTrack, buildTunnel, trackMaterials, tunnelMaterials, RAIL, TRACK_Z } from './track.js';

export const SEA0 = 240, SEA1 = 2140;

function waterNormals() {
  const S = 512, r = rng(12), h = new Float32Array(S * S), w = Array.from({ length: 46 }, () => { const k = 1 + r() * r() * 22, a = r() * 6.28; return [Math.round(Math.cos(a) * k), Math.round(Math.sin(a) * k), r() * 6.28, 1 / (1 + k * 0.55)]; });
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { let s = 0; for (const [a, b, p, m] of w) s += m * Math.sin((a * x + b * y) / S * Math.PI * 2 + p); h[y * S + x] = s; }
  const t = canvasTexture(S, S, g => g.putImageData(normalsFrom(h, S, S, 2.6), 0, 0), { srgb: false, repeat: true }); return t;
}
/** Paints a horizon strip with transparent sky. */
const strip = (w, h, draw) => canvasTexture(w, h, (g, W, H) => { g.clearRect(0, 0, W, H); draw(g, W, H); });
const windows = (g, x, y, w, h, r, p = 0.12) => { for (let a = x + 3; a < x + w - 3; a += 6) for (let b = y + 5; b < y + h - 4; b += 8) if (r() < p) { g.fillStyle = r() < 0.7 ? '#ffcf87' : '#ffe9c4'; g.fillRect(a, b, 2.4, 3.4); } };

const forest = seed => strip(2048, 128, (g, W, H) => { const f = noise2D(seed), r = rng(seed); for (const [c, o, k] of [['#3a4149', 50, 44], ['#232a30', 74, 40]]) { g.fillStyle = c; g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= W; x += 2) { const e = Math.min(1, Math.min(x, W - x) / 160); g.lineTo(x, H - e * (H - o - (f(x / 90 + o, 1, 3) - 0.3) * k - (f(x / 7 + o, 5, 2)) * 17)); } g.lineTo(W, H); g.fill(); } for (let i = 0; i < 26; i++) { g.fillStyle = 'rgba(255,205,130,.9)'; g.fillRect(200 + r() * 1650, H - 14 - r() * 6, 2, 2); } });
export const szczecin = strip(4096, 512, (g, W, H) => {
  const r = rng(21), base = H - 60, c = '#1b2230';
  for (let x = 60; x < W - 60; x += 34 + r() * 40) { const w = 36 + r() * 44, h = 60 + r() * 70 + 40 * Math.sin(x / W * Math.PI); g.fillStyle = r() < 0.5 ? c : '#222a39'; g.fillRect(x, base - h, w, h + 60); if (r() < 0.75) { g.beginPath(); g.moveTo(x - 2, base - h); g.lineTo(x + w / 2, base - h - 18 - r() * 16); g.lineTo(x + w + 2, base - h); g.fill(); } windows(g, x, base - h, w, h, r, 0.16); }
  g.fillStyle = '#161c28'; // St James's cathedral with its tall spire
  g.fillRect(1900, base - 200, 300, 260); g.beginPath(); g.moveTo(1890, base - 200); g.lineTo(1950, base - 275); g.lineTo(2160, base - 275); g.lineTo(2210, base - 200); g.fill(); g.fillRect(1846, base - 285, 72, 345); g.beginPath(); g.moveTo(1840, base - 285); g.lineTo(1882, base - 442); g.lineTo(1924, base - 285); g.fill(); windows(g, 1852, base - 240, 60, 120, r, 0.2);
  // The castle of the Pomeranian dukes, with clock tower and green caps
  g.fillStyle = '#1e2634'; g.fillRect(2420, base - 140, 330, 200); for (const [x, h] of [[2430, 235], [2720, 200]]) { g.fillRect(x, base - h, 42, h + 60); g.beginPath(); g.moveTo(x - 4, base - h); g.quadraticCurveTo(x + 21, base - h - 34, x + 21, base - h - 66); g.quadraticCurveTo(x + 21, base - h - 34, x + 46, base - h); g.fill(); } windows(g, 2430, base - 130, 310, 90, r, 0.3); g.fillStyle = '#ffd98f'; g.beginPath(); g.arc(2451, base - 200, 9, 0, 7); g.fill();
});
const berlin = strip(4096, 640, (g, W, H) => {
  const r = rng(33), base = H - 50;
  for (const [c, m] of [['#39405a', 1.25], ['#272d42', 1]]) for (let x = 40; x < W - 80; x += 40 + r() * 46) { const w = 44 + r() * 70, e = Math.sin(x / W * Math.PI), h = (46 + r() * 62 + (r() < 0.09 ? 90 : 0)) * (0.5 + e * 0.7) * m; g.fillStyle = c; g.fillRect(x, base - h, w, h + 50); windows(g, x, base - h, w, h, r, 0.2); }
  g.fillStyle = '#20263a'; g.fillRect(1480, base - 118, 230, 160); g.beginPath(); g.arc(1595, base - 122, 62, Math.PI, 0); g.fill(); g.fillRect(1589, base - 232, 12, 60); for (const x of [1492, 1678]) { g.beginPath(); g.arc(x + 9, base - 128, 21, Math.PI, 0); g.fill(); g.fillRect(x + 6, base - 172, 5, 30); }
  const x = 2100, top = base - 500; g.fillStyle = '#5b6077'; g.beginPath(); g.moveTo(x - 15, base); g.lineTo(x - 5.5, top + 190); g.lineTo(x + 5.5, top + 190); g.lineTo(x + 15, base); g.fill();
  const s = g.createRadialGradient(x - 9, top + 160, 2, x, top + 168, 32); s.addColorStop(0, '#ffe6cf'); s.addColorStop(0.5, '#a7a5b2'); s.addColorStop(1, '#4b4f66'); g.fillStyle = s; g.beginPath(); g.arc(x, top + 168, 29, 0, 7); g.fill(); g.fillStyle = '#ffd38b'; g.fillRect(x - 28, top + 170, 56, 4);
  g.fillStyle = '#7b7f92'; g.fillRect(x - 5, top + 118, 10, 24); for (let i = 0; i < 9; i++) { g.fillStyle = i % 2 ? '#f0ebe4' : '#c43a30'; const w = 7 - i * 0.6; g.fillRect(x - w / 2, top + 106 - i * 12, w, 12); } g.fillStyle = '#ff5040'; g.beginPath(); g.arc(x, top - 2, 3.4, 0, 7); g.fill();
});
function treeCard(seed) {
  return canvasTexture(512, 512, g => {
    const r = rng(seed); g.clearRect(0, 0, 512, 512); g.lineCap = 'round'; const leaves = [];
    const branch = (x, y, a, l, w) => { if (l < 9) { leaves.push([x, y]); return; } const X = x + Math.cos(a) * l, Y = y + Math.sin(a) * l; g.strokeStyle = '#2c241d'; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo((x + X) / 2 + (r() - 0.5) * l * 0.3, (y + Y) / 2, X, Y); g.stroke(); if (l < 40) leaves.push([X, Y]); const n = 2 + (r() < 0.45); for (let i = 0; i < n; i++) branch(X, Y, a + (i - (n - 1) / 2) * 0.62 + (r() - 0.5) * 0.4, l * (0.68 + r() * 0.16), w * 0.66); };
    branch(256, 508, -Math.PI / 2, 112, 17);
    for (const [x, y] of leaves) for (let i = 0; i < 15; i++) { const a = r() * 6.28, d = r() * 23, l = 20 + r() * 22 + (300 - y) * 0.03; g.fillStyle = `hsl(${74 + r() * 34},${22 + r() * 18}%,${l * 0.62}%)`; g.beginPath(); g.ellipse(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.8, 3 + r() * 3, 2 + r() * 2, a, 0, 7); g.fill(); }
  });
}

/** Szczecin's red and white tram, long-bodied and glowing from the inside. */
export function buildTram(colors = { body: '#b51f2c', band: '#efe6d2' }, line = '1') {
  const g = new THREE.Group(), body = new THREE.MeshPhysicalMaterial({ color: colors.body, roughness: 0.3, clearcoat: 0.8 }), band = plain(colors.band, 0.4), dark = plain('#14171c', 0.3), win = new THREE.MeshStandardMaterial({ color: '#1a1712', emissive: '#ffcf8e', emissiveIntensity: 1.5, roughness: 0.1 }), lamp = glow('#fff1cf', 9), red = glow('#ff2a18', 3), k = new Kit();
  for (const c of [-1, 0, 1]) { const x = c * 8.2, L = 3.95; k.box(body, x - L, 0.32, -1.15, x + L, 1.25, 1.15, { r: 0.1 }).box(band, x - L + 0.01, 1.18, -1.155, x + L - 0.01, 1.32, 1.155, { r: 0.02 }).box(win, x - L + 0.08, 1.32, -1.1, x + L - 0.08, 2.35, 1.1, { r: 0.08 }).box(band, x - L, 2.3, -1.15, x + L, 2.72, 1.15, { r: 0.14 }).box(dark, x - 2.6, 2.7, -0.7, x + 2.6, 2.95, 0.7, { r: 0.08 }).box(dark, x - 2.9, 0.12, -0.95, x + 2.9, 0.4, 0.95); for (let i = -L + 0.05; i < L; i += 1.3) for (const z of [-1.125, 1.125]) k.box(i > -0.6 && i < 0.9 ? body : band, x + i - 0.06, 1.3, z - 0.02, x + i + 0.06, 2.36, z + 0.02); }
  for (const x of [-4.1, 4.1]) k.box(dark, x - 0.2, 0.4, -1, x + 0.2, 2.6, 1); for (const s of [-1, 1]) { k.box(dark, s * 12.05, 1.35, -0.95, s * 12.19, 2.3, 0.95, { r: 0.05 }); for (const z of [-0.75, 0.75]) k.cyl(s > 0 ? lamp : red, s > 0 ? 12.13 : -12.17, 0.75, z, 0.12, 0.04, { axis: 'x' }); }
  k.box(dark, -0.9, 2.95, -0.55, 0.9, 3.0, 0.55); for (const z of [-0.5, 0.5]) { k.m.makeTranslation(-0.8, 3, z).multiply(new THREE.Matrix4().makeRotationZ(0.75)); k.box(dark, 0, 0, -0.02, 1.7, 0.04, 0.02); k.m.identity(); } k.box(dark, 0.36, 4.14, -0.8, 0.5, 4.2, 0.8);
  g.add(k.build('tram')); const t = canvasTexture(256, 64, q => { q.fillStyle = '#0a0a08'; q.fillRect(0, 0, 256, 64); q.fillStyle = '#ffb52e'; q.font = '700 46px Helvetica,Arial'; q.fillText(line, 14, 49); }); const s = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.3), new THREE.MeshStandardMaterial({ color: 0, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 2 })); s.position.set(12.21, 2.5, 0); s.rotation.y = Math.PI / 2; g.add(s);
  return g;
}

export function buildLandscape({ lamps, sky }) {
  const root = new THREE.Group(); root.name = 'sea'; const r = rng(77), tm = trackMaterials();
  // The rails run just above the water, as if the line had been laid across a shallow sea.
  const track = buildTrack(SEA0, SEA1, { mats: tm, ballast: false }); root.add(track);
  const water = new Water(new THREE.PlaneGeometry(1400, 1400), { textureWidth: 1024, textureHeight: 1024, waterNormals: waterNormals(), sunDirection: sky.u.uSun.value, sunColor: 0xffb27a, waterColor: 0x0b1a22, distortionScale: 1.1, fog: true });
  water.rotation.x = -Math.PI / 2; water.position.y = -0.83; water.material.uniforms.size.value = 1.6; root.add(water);
  const k = new Kit(), pole = scanned('rough_wood', { size: 1, color: '#5b4a3b' }), iron = plain('#22262a', 0.6, 0.6), wire = new THREE.LineBasicMaterial({ color: '#15181c' }), pts = [];
  const px = []; for (let x = SEA0 + 20; x < SEA1; x += 44) px.push(x);
  for (const x of px) { k.cyl(pole, x, -1.5, -6.4, 0.13, 7.6, { r2: 0.09, seg: 10 }).box(pole, x - 0.05, 5.35, -7.3, x + 0.05, 5.47, -5.5).box(pole, x - 0.05, 4.8, -7.1, x + 0.05, 4.9, -5.7); for (const z of [-7.2, -6.7, -6.1, -5.6]) k.cyl(iron, x, 5.47, z, 0.025, 0.14, { seg: 8 }); }
  for (let i = 0; i < px.length - 1; i++) for (const z of [-7.2, -6.7, -6.1, -5.6]) for (let j = 0; j < 10; j++) for (const t of [j / 10, (j + 1) / 10]) pts.push(px[i] + 44 * t, 5.6 - 0.75 * 4 * t * (1 - t), z);
  { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); const l = new THREE.LineSegments(g, wire); l.frustumCulled = false; root.add(l); }
  // Tunnel portals.
  const stone = scanned('church_bricks_02', { size: 2.4, normal: 1.3 }), conc = scanned('concrete_layers_02', { size: 2.5 });
  for (const [x, d] of [[SEA0, -1], [SEA1, 1]]) { const h = new THREE.Path(); const w = 1.95, cy = 1.55; h.moveTo(-w, -1.6); h.lineTo(w, -1.6); h.lineTo(w, cy); h.absarc(0, cy, w, 0, Math.PI, false); h.lineTo(-w, -1.6); const s = new THREE.Shape([[-9, -1.6], [9, -1.6], [9, 3.4], [5, 4.9], [-5, 4.9], [-9, 3.4]].map(p => new THREE.Vector2(...p))); s.holes.push(h); k.m.makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0), new THREE.Vector3(-1, 0, 0)).setPosition(d < 0 ? x : x + 2.2, 0, TRACK_Z); k.geo(stone, new THREE.ExtrudeGeometry(s, { depth: 2.2, bevelEnabled: false, curveSegments: 24 })); k.m.identity(); k.box(conc, x - (d < 0 ? 1.2 : 0.1), 4.8, -11.5, x + (d < 0 ? 0.1 : 1.2), 5.2, 7.1, { r: 0.03 }); }
  // Small islands with houses whose windows are still lit.
  const plaster = plain('#cbb99c', 0.9), roof = plain('#5a2f26', 0.85), grass = plain('#2f3a25', 1), lit = glow('#ffbf6b', 3.2), cards = [treeCard(3), treeCard(8), treeCard(15)].map(map => new THREE.MeshStandardMaterial({ map, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 1 })), trees = [[], [], []];
  const isle = (x, z, R, houses) => { const g = new THREE.SphereGeometry(R, 40, 14, 0, 6.29, 0, Math.PI / 2), p = g.attributes.position, f = noise2D(x | 0); for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), q = 1 + 0.5 * (f(Math.cos(a) * 2 + 9, Math.sin(a) * 2 + 9, 3) - 0.45); p.setXYZ(i, p.getX(i) * q, p.getY(i) * 0.09, p.getZ(i) * q); } g.computeVertexNormals(); g.translate(x, -0.95, z); k.geo(grass, g);
    for (let i = 0; i < houses; i++) { const hx = x + (i - (houses - 1) / 2) * 8, hz = z + (r() - 0.5) * 4, W = 2.6 + r(), D = 2.1, H = 2.6, y = -0.95 + R * 0.075; k.box(plaster, hx - W, y - 0.6, hz - D, hx + W, y + H, hz + D); const s = new THREE.Shape([[-D - 0.35, 0], [D + 0.35, 0], [0, 2.3]].map(p => new THREE.Vector2(...p))), e = new THREE.ExtrudeGeometry(s, { depth: W * 2 + 0.6, bevelEnabled: false }); e.rotateY(Math.PI / 2); e.translate(hx - W - 0.3, y + H, hz); k.geo(roof, e); k.box(roof, hx + W * 0.4, y + H + 0.8, hz - 0.3, hx + W * 0.4 + 0.5, y + H + 2.7, hz + 0.3); for (const q of [-0.55, 0.45]) if (r() < 0.85) for (const zz of [hz - D - 0.02, hz + D + 0.02]) k.box(lit, hx + q * W - 0.35, y + 0.95, zz - 0.02, hx + q * W + 0.35, y + 1.95, zz + 0.02); }
    for (let i = 0; i < R * 0.5; i++) { const a = r() * 6.28, d = R * (0.35 + r() * 0.5), s = 4.5 + r() * 5; trees[(r() * 3) | 0].push([x + Math.cos(a) * d, -0.95 + R * 0.05, z + Math.sin(a) * d, s, r() * 3]); } };
  for (const [x, z, R, h] of [[420, -46, 13, 1], [560, 52, 16, 2], [735, -88, 24, 3], [905, -30, 9, 1], [1010, 70, 20, 2], [1180, -58, 17, 1], [1335, 34, 11, 1], [1470, -95, 28, 4], [1620, 58, 18, 2], [1735, -40, 12, 1], [1900, -78, 24, 3], [1985, 45, 15, 2]]) isle(x, z, R, h);
  // A halt in the middle of the water. Nobody waits, but the lamp is on.
  k.box(conc, 1086, -1.4, -0.85, 1104, 0.0, 1.9, { r: 0.04 }).box(pole, 1093, 0.42, 1.0, 1096.4, 0.48, 1.45, { r: 0.01 }).box(pole, 1093.3, 0, 1.05, 1093.4, 0.42, 1.4).box(pole, 1096, 0, 1.05, 1096.1, 0.42, 1.4).cyl(iron, 1099.5, 0, 1.5, 0.045, 3.1, { r2: 0.03 }).box(iron, 1098.7, 3.05, 1.47, 1099.5, 3.1, 1.53).geo(glow('#ffcb82', 8), new THREE.SphereGeometry(0.13, 16, 12).translate(1098.8, 2.92, 1.5));
  lamps.anchor({ pos: [1098.8, 2.7, 1.4], color: '#ffcb82', intensity: 16, distance: 12, zone: 'sea', reach: 30, weight: 1.6 });
  { const t = canvasTexture(1000, 220, g => { g.fillStyle = '#123f8c'; g.fillRect(0, 0, 1000, 220); g.fillStyle = '#fff'; g.font = '700 118px Helvetica,Arial'; g.textAlign = 'center'; g.fillText('Mitten im Traum', 500, 150); }), m = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.57), new THREE.MeshStandardMaterial({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.25, roughness: 0.4 })); m.position.set(1094.7, 1.9, 1.7); m.rotation.y = Math.PI; root.add(m); k.box(iron, 1093.5, 0, 1.72, 1093.56, 2.1, 1.78).box(iron, 1095.8, 0, 1.72, 1095.86, 2.1, 1.78); }
  // The old harbour cranes of Łasztownia, lit in colour at night.
  const crane = (x, z, col, ry) => { k.m.makeTranslation(x, -0.9, z).multiply(new THREE.Matrix4().makeRotationY(ry)); const m = plain('#59636f', 0.7, 0.4), L = glow(col, 2.4); for (const [a, b] of [[-3.5, -3.5], [3.5, -3.5], [-3.5, 3.5], [3.5, 3.5]]) { k.box(m, a - 0.35, 0, b - 0.35, a + 0.35, 11, b + 0.35); k.box(L, a - 0.4, 0.5, b - 0.06, a - 0.36, 10.8, b + 0.06); } k.box(m, -4.2, 10.8, -4.2, 4.2, 12, 4.2).box(m, -2.4, 12, -2.4, 2.4, 16, 2.4).box(L, -2.45, 13.6, -2.45, 2.45, 13.9, 2.45); for (const zz of [-0.9, 0.9]) { const base = k.m.clone(); k.m.multiply(new THREE.Matrix4().makeTranslation(1, 15, zz)).multiply(new THREE.Matrix4().makeRotationZ(0.98)); k.box(m, 0, -0.2, -0.16, 25, 0.25, 0.16).box(L, 0, 0.27, -0.05, 25, 0.33, 0.05); for (let i = 0; i < 12; i++) k.box(m, i * 2, 0, -zz * 2, i * 2 + 0.16, 0.12, 0); k.m.copy(base); } k.box(m, -1, 15.5, -0.4, 0, 24, 0.4); const base = k.m.clone(); k.m.multiply(new THREE.Matrix4().makeTranslation(-0.5, 23.8, 0)).multiply(new THREE.Matrix4().makeRotationZ(0.42)); k.box(m, 0, -0.06, -0.06, 14.5, 0.06, 0.06); k.m.copy(base); k.box(m, 14.4, 12, -0.03, 14.46, 35.6, 0.03); k.m.identity(); };
  crane(372, -92, '#6d7bff', 0.5); crane(406, -99, '#ff4fa0', 0.35); crane(441, -104, '#46d6ff', 0.6); k.box(conc, 345, -1.4, -125, 470, -0.2, -84);
  root.add(k.build('islands'));
  { const a = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0), m = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0); trees.forEach((l, i) => { const im = new THREE.InstancedMesh(a, cards[i], l.length * 2); l.forEach(([x, y, z, s, ro], j) => { for (const o of [0, 1]) im.setMatrixAt(j * 2 + o, m.compose(new THREE.Vector3(x, y, z), q.setFromAxisAngle(Y, ro * 0.3 + o * Math.PI / 2 + 0.4), new THREE.Vector3(s, s, s))); }); im.frustumCulled = false; root.add(im); }); }
  // Horizon strips.
  const card = (map, w, h, x, z, ry, fogK = 1) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h).translate(0, h / 2, 0), new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, fog: true })); m.position.set(x, -1.5, z); m.rotation.y = ry; m.renderOrder = -5; root.add(m); return m; };
  const F = [forest(5), forest(9)], cards2 = []; for (let i = 0; i < 6; i++) { cards2.push(card(F[i % 2], 520, 24, 240 + i * 400, -330 - (i % 3) * 30, 0)); cards2.push(card(F[(i + 1) % 2], 520, 24, 240 + i * 400, 330, Math.PI)); }
  const sz = card(szczecin, 560, 70, 430, -250, 0), be = card(berlin, 620, 97, 1960, -240, -0.12);
  // A tram that keeps the train company over the water.
  const tram = buildTram(); tram.position.y = RAIL; root.add(tram); const tk = buildTrack(560, 1500, { mats: tm, ballast: false, z: -15, thirdRail: false }); root.add(tk);
  const under = buildTunnel(SEA1 + 2, 2476, { zMin: -4.4, zMax: 0.02, top: 3.6, bottom: -1.3, lamps, mats: tunnelMaterials('tunnel2') });
  return {
    root, water, tram, under, cards: [...cards2, sz, be], sea: SEA0,
    update(time, dt, camX, trainX) {
      water.material.uniforms.time.value = time * 0.32; water.position.x = THREE.MathUtils.clamp(camX, SEA0 + 698, SEA1 - 698); water.position.z = TRACK_Z;
      const tx = trainX + THREE.MathUtils.lerp(34, -26, THREE.MathUtils.clamp((trainX - 560) / 900, 0, 1)); tram.position.set(THREE.MathUtils.clamp(tx, 540, 1510), RAIL, -15); tram.visible = tx > 540 && tx < 1510;
    },
  };
}
