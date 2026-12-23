import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const v = new THREE.Vector3(), n = new THREE.Vector3();
/** UVs in metres, projected along each vertex's dominant normal axis. `grain` picks the axis wood grain follows. */
export function metricUV(g, grain) {
  if (g.index) g = g.toNonIndexed();
  const p = g.attributes.position, nn = g.attributes.normal, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i += 3) {
    n.set(0, 0, 0); for (let k = 0; k < 3; k++) n.add(v.fromBufferAttribute(nn, i + k));
    const ax = Math.abs(n.x), ay = Math.abs(n.y), az = Math.abs(n.z);
    const a = ax > ay && ax > az ? ['z', 'y'] : ay > az ? ['x', 'z'] : ['x', 'y'];
    if (grain && a[0] === grain) a.reverse();
    for (let k = 0; k < 3; k++) { v.fromBufferAttribute(p, i + k); uv[(i + k) * 2] = v[a[0]]; uv[(i + k) * 2 + 1] = v[a[1]]; }
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}

/** Collects static geometry and merges it into a single mesh per material. */
export class Kit {
  constructor() { this.parts = new Map(); this.m = new THREE.Matrix4(); }
  geo(mat, g, { uv = true, grain, shadow = true } = {}) {
    g = uv ? metricUV(g, grain) : (g.index ? g.toNonIndexed() : g);
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    g.applyMatrix4(this.m);
    if (this.m.determinant() < 0) {
      for (const a of Object.values(g.attributes)) for (let i = 0; i < a.count; i += 3) for (let c = 0; c < a.itemSize; c++) {
        const t = a.getComponent(i + 1, c); a.setComponent(i + 1, c, a.getComponent(i + 2, c)); a.setComponent(i + 2, c, t);
      }
    }
    const key = mat;
    if (!this.parts.has(key)) this.parts.set(key, { list: [], shadow });
    this.parts.get(key).list.push(g);
    return this;
  }
  /** Axis-aligned box from corner to corner, optionally with a soft bevel. */
  box(mat, x0, y0, z0, x1, y1, z1, { r = 0, ...o } = {}) {
    const w = Math.abs(x1 - x0), h = Math.abs(y1 - y0), d = Math.abs(z1 - z0);
    r = Math.min(r, w / 2.05, h / 2.05, d / 2.05);
    const g = r > 0.0005 ? new RoundedBoxGeometry(w, h, d, 2, r) : new THREE.BoxGeometry(w, h, d);
    g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    return this.geo(mat, g, o);
  }
  cyl(mat, x, y0, z, r, h, { seg = 20, r2 = r, axis = 'y', ...o } = {}) {
    const g = new THREE.CylinderGeometry(r2, r, h, seg);
    if (axis === 'x') g.rotateZ(-Math.PI / 2); if (axis === 'z') g.rotateX(Math.PI / 2);
    g.translate(x + (axis === 'x' ? h / 2 : 0), y0 + (axis === 'y' ? h / 2 : 0), z + (axis === 'z' ? h / 2 : 0));
    return this.geo(mat, g, o);
  }
  build(name = 'static') {
    const g = new THREE.Group(); g.name = name;
    for (const [mat, { list, shadow }] of this.parts) {
      const mesh = new THREE.Mesh(mergeGeometries(list), mat);
      mesh.castShadow = shadow && !mat.transparent && !(mat.emissiveIntensity > 0 && mat.emissive?.getHex()); mesh.receiveShadow = true;
      g.add(mesh);
    }
    return g;
  }
}

/** Wall lying in the XY plane, thickness along +Z, with openings given as THREE.Path holes. */
export function wallWithHoles(outline, holes, depth, bevel = 0.012) {
  const s = new THREE.Shape(outline.map(p => new THREE.Vector2(...p)));
  s.holes.push(...holes);
  return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, bevelOffset: -bevel, curveSegments: 20 });
}
/** Pointed gothic arch outline, centred on x. */
export function lancet(x, y0, w, spring, grow = 0) {
  const p = new THREE.Path(), h = w / 2 + grow, R = w * 1.05 + grow, cx = R - h, top = Math.sqrt(R * R - cx * cx), a = Math.atan2(top, cx);
  y0 -= grow;
  p.moveTo(x - h, y0); p.lineTo(x + h, y0); p.lineTo(x + h, spring);
  p.absarc(x - cx, spring, R, 0, a, false);
  p.absarc(x + cx, spring, R, Math.PI - a, Math.PI, false);
  p.lineTo(x - h, y0);
  p.topY = spring + top;
  return p;
}
export function rectPath(x0, y0, x1, y1, r = 0) {
  const p = new THREE.Path();
  if (!r) { p.moveTo(x0, y0); p.lineTo(x1, y0); p.lineTo(x1, y1); p.lineTo(x0, y1); p.lineTo(x0, y0); return p; }
  p.moveTo(x0 + r, y0); p.lineTo(x1 - r, y0); p.quadraticCurveTo(x1, y0, x1, y0 + r); p.lineTo(x1, y1 - r); p.quadraticCurveTo(x1, y1, x1 - r, y1);
  p.lineTo(x0 + r, y1); p.quadraticCurveTo(x0, y1, x0, y1 - r); p.lineTo(x0, y0 + r); p.quadraticCurveTo(x0, y0, x0 + r, y0);
  return p;
}
export function archPath(x0, x1, y0, spring, rise) {
  const p = new THREE.Path(), n = 18; p.moveTo(x0, y0); p.lineTo(x1, y0); p.lineTo(x1, spring);
  for (let i = 1; i <= n; i++) { const a = i / n * Math.PI; p.lineTo((x0 + x1) / 2 + Math.cos(a) * (x1 - x0) / 2, spring + Math.sin(a) * rise); }
  p.lineTo(x0, y0); return p;
}
/** Sweeps a 2D profile [[z,y],...] along x. */
export function sweepX(profile, x0, x1, { closed = false, flip = false } = {}) {
  const pos = [], idx = [], m = profile.length, segs = closed ? m : m - 1;
  for (let i = 0; i < segs; i++) {
    const [z0, y0] = profile[i], [z1, y1] = profile[(i + 1) % m], b = pos.length / 3;
    pos.push(x0, y0, z0, x1, y0, z0, x1, y1, z1, x0, y1, z1);
    idx.push(...(flip ? [b, b + 2, b + 1, b, b + 3, b + 2] : [b, b + 1, b + 2, b, b + 2, b + 3]));
  }
  let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
/** Smooths normals across a swept profile where the angle between faces is small. */
export function smoothSweep(g, angle = 0.7) {
  g = g.index ? g.toNonIndexed() : g; g.computeVertexNormals();
  const p = g.attributes.position, nn = g.attributes.normal, map = new Map(), key = i => `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`;
  for (let i = 0; i < p.count; i++) { const k = key(i); if (!map.has(k)) map.set(k, []); map.get(k).push(i); }
  const src = Array.from({ length: p.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(nn, i)), c = Math.cos(angle);
  for (const l of map.values()) for (const i of l) { v.set(0, 0, 0); for (const j of l) if (src[i].dot(src[j]) > c) v.add(src[j]); v.normalize(); nn.setXYZ(i, v.x, v.y, v.z); }
  return g;
}
