import * as THREE from 'three';
import { Kit, sweepX } from '../core/kit.js';
import { scanned, plain, glow, rng, noise2D } from '../core/materials.js';

export const TRACK_Z = -2.46, RAIL = -0.744, GAUGE = 1.32;

/** Rails, sleepers and optional ballast along x. */
export function buildTrack(x0, x1, { railY = RAIL, z = TRACK_Z, half = 1.6, ballast = true, sleeper = true, thirdRail = true, mats }) {
  const g = new THREE.Group(), y = typeof railY === 'function' ? railY : () => railY, kit = new Kit(), f = noise2D(11);
  const step = typeof railY === 'function' ? 4 : 40;
  for (let x = x0; x < x1; x += step) {
    const e = Math.min(x1, x + step), a = y(x), b = y(e);
    const rail = (zc, mat, w, h, dy) => {
      for (const [ww, y0, y1, m] of [[w, dy, h + dy, mat[0]], [w * 0.62, h + dy - 0.004, h + dy + 0.004, mat[1]]]) {
        const p = [[zc - ww / 2, y0], [zc - ww / 2, y1], [zc + ww / 2, y1], [zc + ww / 2, y0]].reverse(), s = sweepX(p, x, e), q = s.attributes.position;
        for (let i = 0; i < q.count; i++) q.setY(i, q.getY(i) + (q.getX(i) === x ? a : b)); kit.geo(m, s, { grain: 'x' });
      }
    };
    for (const s of [-1, 1]) rail(z + s * GAUGE / 2, [mats.rust, mats.steel], 0.065, 0.11, -0.115);
    if (thirdRail) rail(z - GAUGE / 2 - 0.33, [mats.rust, mats.steel], 0.07, 0.09, -0.04);
  }
  if (ballast) {
    const len = x1 - x0, nx = Math.min(600, Math.ceil(len * 5)), p = new THREE.PlaneGeometry(len, half * 2, nx, 14); p.rotateX(-Math.PI / 2); p.translate((x0 + x1) / 2, 0, z);
    const q = p.attributes.position; for (let i = 0; i < q.count; i++) q.setY(i, y(q.getX(i)) - 0.165 + (f(q.getX(i) * 6, q.getZ(i) * 6, 3) - 0.45) * 0.07); p.computeVertexNormals();
    kit.geo(mats.ballast, p, { shadow: false });
  }
  g.add(kit.build('track'));
  if (sleeper) {
    const n = Math.floor((x1 - x0) / 0.62), geo = new THREE.BoxGeometry(0.24, 0.12, 2.4), im = new THREE.InstancedMesh(geo, mats.sleeper, n), m = new THREE.Matrix4(), r = rng(3), q = new THREE.Quaternion(), s = new THREE.Vector3();
    for (let i = 0; i < n; i++) { const x = x0 + (i + 0.5) * 0.62; q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), (r() - 0.5) * 0.03); s.set(1, 1, 0.97 + r() * 0.06); im.setMatrixAt(i, m.compose(new THREE.Vector3(x, y(x) - 0.175, z), q, s)); }
    im.receiveShadow = true; g.add(im);
  }
  return g;
}
export const trackMaterials = () => ({
  rust: plain('#4a3226', 0.75, 0.6), steel: plain('#c8ccd0', 0.22, 1), sleeper: scanned('rough_wood', { size: 1, color: '#6b5442' }), ballast: scanned('gravel_stones', { size: 1.2, color: '#b5aa9c', normal: 1.3 }),
});

/** Concrete tube with ribs, cables and lamps. */
export function buildTunnel(x0, x1, { zMin, zMax, top = 2.75, bottom = -1.1, lamps, mats, lampEvery = 9 }) {
  const kit = new Kit(), c = 0.55, n = 6, arc = (cz, cy, a0) => Array.from({ length: n + 1 }, (_, i) => [cz + Math.cos(a0 + i / n * Math.PI / 2) * c, cy + Math.sin(a0 + i / n * Math.PI / 2) * c]);
  const prof = [[zMax, bottom], ...arc(zMax - c, top - c, 0), ...arc(zMin + c, top - c, Math.PI / 2), [zMin, bottom]];
  for (let x = x0; x < x1; x += 30) kit.geo(mats.wall, sweepX(prof, x, Math.min(x1, x + 30), { flip: false }), { grain: 'z' });
  const pts = l => l.map(p => new THREE.Vector2(...p)), mid = (zMin + zMax) / 2;
  const rib = prof.map(([z, y]) => [z + (z > mid ? -0.06 : 0.06), y === bottom ? y : y - 0.05]), shape = new THREE.Shape(pts(prof)); shape.holes.push(new THREE.Path(pts(rib)));
  const ribGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.22, bevelEnabled: false }).applyMatrix4(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0), new THREE.Vector3(-1, 0, 0)));
  for (let x = Math.ceil(x0 / 3) * 3 + 0.3; x < x1 - 0.2; x += 3) kit.geo(mats.rib, ribGeo.clone().translate(x, 0, 0), { grain: 'z' });
  for (let k = 0; k < 4; k++) kit.box(k % 2 ? mats.cable : mats.cable2, x0, 0.62 + k * 0.09, zMin + 0.07, x1, 0.665 + k * 0.09, zMin + 0.115, { shadow: false });
  const g = kit.build('tunnel'); g.traverse(m => { if (m.isMesh) { m.castShadow = false; m.material.side = THREE.DoubleSide; } });
  const N = Math.floor((x1 - x0) / lampEvery), im = new THREE.InstancedMesh(new THREE.BoxGeometry(0.55, 0.07, 0.06), mats.lamp, Math.max(1, N)), m = new THREE.Matrix4();
  for (let i = 0; i < N; i++) {
    const x = x0 + (i + 0.5) * lampEvery; im.setMatrixAt(i, m.makeTranslation(x, 1.75, zMin + 0.1));
    lamps?.anchor({ pos: [x, 1.7, zMin + 0.35], color: '#ffd9a0', intensity: 3.2, distance: 7, zone: mats.zone, reach: 14, weight: 0.8 });
  }
  g.add(im); return g;
}
export const tunnelMaterials = zone => ({ zone, wall: scanned('concrete_layers_02', { size: 3, color: '#9d9488' }), rib: scanned('concrete_layers_02', { size: 2, color: '#7d766c' }), cable: plain('#14130f', 0.6), cable2: plain('#3a2a1c', 0.6), lamp: glow('#ffd9a0', 9) });
