import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { Kit, sweepX, smoothSweep, rectPath, metricUV } from '../core/kit.js';
import { scanned, plain, glow, glass, canvasTexture } from '../core/materials.js';
import { furMesh } from '../core/fur.js';
import { LightProbeGridWebGL } from 'three/addons/lighting/LightProbeGridWebGL.js';
import { TRACK_Z } from './track.js';

const LEN = 8.4, GAP = 0.5, IN = 0.93, SILL = 0.82, HEAD = 1.6;
/** Drawing units to metres. A real small-profile Berlin car: 2.4 m wide, 2.5 m of headroom, windows from 1.0 to 1.9 m. */
export const SCALE = 1.2;

// Cross-section [z, y], from the lower right skirt over the roof to the lower left.
const right = [[1.0, -0.34], [1.0, 1.62], [0.965, 1.78], [0.88, 1.93], [0.74, 2.05], [0.52, 2.135], [0.26, 2.18], [0, 2.195]];
const outer = [...right, ...right.slice(0, -1).reverse().map(([z, y]) => [-z, y])];
const inR = [[IN, 1.6], [0.9, 1.74], [0.82, 1.87], [0.68, 1.965], [0.48, 2.03], [0.24, 2.065], [0, 2.075]];
const inner = [...inR, ...inR.slice(0, -1).reverse().map(([z, y]) => [-z, y])];
const across = new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0), new THREE.Vector3(-1, 0, 0));

/** Soft upholstered block with tufting. */
export function plush(w, h, d, r, tuft = 0.02, period = 0.42) {
  const g0 = new THREE.BoxGeometry(w, h, d, Math.ceil(w / 0.045), 7, 10), p = g0.attributes.position, q = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    q.fromBufferAttribute(p, i); c.set(THREE.MathUtils.clamp(q.x, -w / 2 + r, w / 2 - r), THREE.MathUtils.clamp(q.y, -h / 2 + r, h / 2 - r), THREE.MathUtils.clamp(q.z, -d / 2 + r, d / 2 - r));
    const n = q.clone().sub(c).normalize(); q.copy(c).addScaledVector(n, r + tuft * Math.abs(Math.sin(q.x / period * Math.PI)) * (0.5 + 0.5 * Math.cos(q.z / d * 2.4))); p.setXYZ(i, q.x, q.y, q.z);
  }
  g0.deleteAttribute('uv'); g0.deleteAttribute('normal'); const g = mergeVertices(g0, 1e-4); g.computeVertexNormals(); return g;
}

export function buildTrain({ lamps }) {
  const group = new THREE.Group(); group.name = 'train';
  const M = {
    yellow: new THREE.MeshPhysicalMaterial({ color: '#f0a80c', roughness: 0.35, clearcoat: 0.8, clearcoatRoughness: 0.12 }), cream: plain('#e9dcbd', 0.42), roof: plain('#8d8c86', 0.6, 0.2),
    wood: scanned('rosewood_veneer1', { size: 0.9, color: '#b06a40', rough: 1 }), floor: scanned('dark_wooden_planks', { size: 1.4, color: '#a77853', rough: 0.55 }), brass: plain('#c79a4e', 0.2, 1), dark: plain('#141414', 0.55, 0.2), rubber: plain('#0d0d0e', 0.75),
    globe: glow('#ffc887', 3.4), head: glow('#fff0cf', 8), tail: glow('#ff2a18', 4), runner: scanned('velour_velvet', { size: 0.8, color: '#8a2a33' }), red: plain('#8f1f1c', 0.45), steel: plain('#8d9297', 0.35, 1), leather: scanned('fabric_leather_02', { size: 0.6, color: '#b98a5e' }),
  };
  const k = new Kit(), glassMat = glass('#c9d8d6', 0.1), panes = [], furs = [], seats = [], doors = [];
  // Layout of one car, measured from the gangway: windows and doors along the side.
  const WIN = [[0.24, 1.0], [2.42, 3.32], [3.42, 4.32], [5.72, 6.46]], DOOR = [[1.15, 2.27], [4.47, 5.59]], CABWIN = [6.86, 7.86];
  const benches = [[0.12, 1.03], [2.38, 4.36], [5.7, 6.5]];
  for (const car of [0, 1]) {
    const X = car === 0 ? x => x : x => -GAP - x, L = LEN, map = car === 0 ? new THREE.Matrix4() : new THREE.Matrix4().makeScale(-1, 1, 1).setPosition(-GAP, 0, 0);
    const wins = [...WIN, CABWIN];
    for (const s of [-1, 1]) {
      // Outer skin, inner panelling and rubber seals, all cut from the same drawing.
      const side = (holesR, y0, y1, holeGrow, depth, z, mat, uvGrain) => {
        const sh = new THREE.Shape(rectPath(0.02, y0, L, y1).getPoints());
        for (const [a, b] of wins) if (y1 > SILL) sh.holes.push(rectPath(a - holeGrow, SILL - holeGrow, b + holeGrow, HEAD + holeGrow, holesR));
        const poly = []; for (const [a, b] of DOOR) poly.push([a, b]);
        for (const [a, b] of poly) sh.holes.push(rectPath(a, y0 + 0.003, b, y1 - (y1 > 1.7 ? 0.05 : 0.003)));
        const g = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: false, curveSegments: 6 }); g.translate(0, 0, s > 0 ? z - depth : -z);
        k.m.copy(map); k.geo(mat, g, { grain: uvGrain }); k.m.identity();
      };
      side(0.09, -0.34, 1.62, 0, 0.045, 1.0, M.yellow); side(0.08, SILL - 0.05, 1.62, 0.0, 0.03, IN + 0.025, M.cream); side(0.08, 0, SILL - 0.05, 0, 0.03, IN + 0.025, M.wood, 'x');
      k.m.copy(map);
      for (const [a, b] of wins) {
        const ring = new THREE.Shape(rectPath(a - 0.022, SILL - 0.022, b + 0.022, HEAD + 0.022, 0.1).getPoints(6)); ring.holes.push(rectPath(a + 0.012, SILL + 0.012, b - 0.012, HEAD - 0.012, 0.07));
        k.geo(M.rubber, new THREE.ExtrudeGeometry(ring, { depth: 0.016, bevelEnabled: false }).translate(0, 0, s > 0 ? 0.995 : -1.011));
        const r2 = new THREE.Shape(rectPath(a - 0.035, SILL - 0.035, b + 0.035, HEAD + 0.035, 0.1).getPoints(6)); r2.holes.push(rectPath(a + 0.01, SILL + 0.01, b - 0.01, HEAD - 0.01, 0.07));
        k.geo(M.wood, new THREE.ExtrudeGeometry(r2, { depth: 0.018, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 1 }).translate(0, 0, s > 0 ? IN - 0.022 : -IN + 0.004), { grain: 'x' });
        panes.push([X((a + b) / 2), (SILL + HEAD) / 2, s * 0.975, b - a, HEAD - SILL]);
      }
      k.box(M.red, 0.02, 0.7, s * 0.998, 1.14, 0.74, s * 1.005).box(M.red, 2.28, 0.7, s * 0.998, 4.46, 0.74, s * 1.005).box(M.red, 5.6, 0.7, s * 0.998, L, 0.74, s * 1.005);
      for (const [a, b] of benches) {
        const len = b - a, cx = X((a + b) / 2);
        k.box(M.wood, a + 0.03, 0.02, s * 0.56, b - 0.03, 0.215, s * 0.92, { r: 0.01, grain: 'x' }).box(M.brass, a + 0.02, 0.205, s * 0.5, b - 0.02, 0.23, s * 0.92, { r: 0.006 });
        for (let q = a + 0.12; q < b - 0.1; q += 0.05) k.box(M.dark, q, 0.05, s * 0.556, q + 0.022, 0.165, s * 0.562);
        const seat = plush(len, 0.17, 0.5, 0.075, 0.022), back = plush(len, 0.4, 0.13, 0.06, 0.02); seat.translate(cx, 0.3, s * 0.67); back.rotateX(s * 0.12); back.translate(cx, 0.565, s * 0.855); furs.push(seat, back);
        const n = Math.max(1, Math.round(len / 0.62)); for (let i = 0; i < n; i++) seats.push({ x: X(a + (i + 0.5) * len / n), z: s * 0.6, side: s, bench: `${car}${s}${a}` });
        for (const e of [a - 0.005, b + 0.005]) k.box(M.wood, e - 0.012, 0.215, s * 0.5, e + 0.012, 0.74, s * 0.92, { r: 0.01, grain: 'y' }).cyl(M.brass, e, 0.215, s * 0.485, 0.013, 1.765, { seg: 12 });
      }
      k.cyl(M.brass, 0.2, 1.77, s * 0.5, 0.0115, 6.2, { seg: 10, axis: 'x' });
      k.m.identity();
      for (const [a, b] of DOOR) {
        const mid = (a + b) / 2, w = (b - a) / 2;
        for (const q of [-1, 1]) {
          const e = car === 0 ? q : -q, leaf = new Kit(), sh = new THREE.Shape(rectPath(-w / 2, -0.02, w / 2, 1.7, 0.02).getPoints()); sh.holes.push(rectPath(-w / 2 + 0.075, SILL - 0.1, w / 2 - 0.075, HEAD + 0.05, 0.07));
          leaf.geo(M.yellow, new THREE.ExtrudeGeometry(sh, { depth: 0.022, bevelEnabled: false }).translate(0, 0, s > 0 ? 0 : -0.022)); leaf.geo(M.wood, new THREE.ExtrudeGeometry(sh, { depth: 0.012, bevelEnabled: false }).translate(0, 0, s > 0 ? -0.0125 : 0.0005), { grain: 'y' });
          leaf.box(M.rubber, -e * w / 2 - 0.009, -0.02, -0.014, -e * w / 2 + 0.009, 1.7, 0.024).box(M.brass, -e * (w / 2 - 0.05) - 0.01, 0.95, s * 0.024, -e * (w / 2 - 0.05) + 0.01, 1.15, s * 0.045, { r: 0.006 }).box(M.brass, -e * (w / 2 - 0.05) - 0.01, 0.95, -s * 0.014, -e * (w / 2 - 0.05) + 0.01, 1.15, -s * 0.035, { r: 0.006 });
          const g = leaf.build('leaf'), pane = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.14, HEAD - SILL + 0.16), glassMat); pane.position.set(0, (SILL + HEAD) / 2 - 0.025, 0); g.add(pane);
          const cx = X(mid + q * w / 2); g.position.set(cx, 0, s * 0.968); group.add(g); doors.push({ g, side: s, x: cx, dir: car === 0 ? q : -q, w });
        }
        k.m.copy(map); k.box(M.wood, a - 0.03, 0, s * (IN - 0.02), a, 1.72, s * (IN + 0.03)).box(M.wood, b, 0, s * (IN - 0.02), b + 0.03, 1.72, s * (IN + 0.03)).box(M.brass, a, -0.02, s * 0.9, b, 0.008, s * 1.0).box(M.dark, a - 0.5, 1.69, s * 0.96, b + 0.5, 1.73, s * 1.03); k.m.identity();
      }
    }
    k.m.copy(map);
    k.box(M.floor, 0, -0.06, -IN, L - 0.06, 0, IN, { grain: 'z' }).box(M.runner, 0.05, 0, -0.33, 6.5, 0.012, 0.33, { r: 0.005 }).box(M.dark, 0.05, -0.34, -0.95, L - 0.1, -0.06, 0.95);
    k.geo(M.roof, smoothSweep(sweepX(outer.slice(1, -1), -0.01, L + 0.01))); k.geo(M.cream, smoothSweep(sweepX(inner, 0, L - 0.05, { flip: true })));
    for (const z of [-0.42, 0, 0.42]) k.box(M.wood, 0, 2.03 + (z ? 0 : 0.035), z - 0.02, 6.6, 2.055 + (z ? 0 : 0.035), z + 0.02, { r: 0.004, grain: 'x' });
    for (const x of [1.71, 5.03]) k.box(M.roof, x - 0.6, 2.16, -0.3, x + 0.6, 2.27, 0.3, { r: 0.04 });
    // Bogies.
    for (const x of [1.5, 6.6]) { k.box(M.dark, x - 0.75, -0.5, -0.68, x + 0.75, -0.3, 0.68, { r: 0.03 }); for (const dx of [-0.52, 0.52]) for (const z of [-0.55, 0.51]) k.cyl(M.steel, x + dx, -0.38, z, 0.235, 0.05, { axis: 'z', seg: 28 }); }
    // End walls: open gangway at x = 0, cab front at x = L.
    const poly = outer.map(([z, y]) => [z * 0.995, y * 0.997]), wall = (holes, x, d, mat) => { const sh = new THREE.Shape(poly.map(p => new THREE.Vector2(...p))); sh.holes.push(...holes); const g = new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: false, curveSegments: 8 }); g.applyMatrix4(across); g.translate(x, 0, 0); k.geo(mat, g); };
    wall([rectPath(-0.46, 0, 0.46, 1.9, 0.12)], 0.05, 0.05, M.yellow); wall([rectPath(-0.46, 0, 0.46, 1.9, 0.12)], 0.075, 0.02, M.wood);
    const front = [rectPath(-0.86, 0.92, -0.33, 1.62, 0.1), rectPath(-0.26, 0.92, 0.26, 1.62, 0.08), rectPath(0.33, 0.92, 0.86, 1.62, 0.1)];
    wall(front, L, 0.05, M.yellow); wall(front, L - 0.05, 0.015, M.wood);
    { // softened nose
      const sh = new THREE.Shape(poly.map(p => new THREE.Vector2(...p))); sh.holes.push(...front.map(() => null).filter(Boolean)); for (const [a, b] of [[-0.875, -0.315], [-0.275, 0.275], [0.315, 0.875]]) sh.holes.push(rectPath(a, 0.905, b, 1.635, 0.1));
      const g = new THREE.ExtrudeGeometry(sh, { depth: 0.03, bevelEnabled: true, bevelSize: 0.05, bevelOffset: -0.05, bevelThickness: 0.05, bevelSegments: 5, curveSegments: 8 }); g.applyMatrix4(across); g.translate(L + 0.06, 0, 0); k.geo(M.yellow, g);
    }
    for (const [a, b] of [[-0.86, -0.33], [-0.26, 0.26], [0.33, 0.86]]) { const pane = new THREE.Mesh(new THREE.PlaneGeometry(b - a, 0.7), glassMat); pane.position.set(X(L - 0.02), 1.27, (a + b) / 2); pane.rotation.y = Math.PI / 2; group.add(pane); }
    for (const z of [-0.66, 0.66]) { k.cyl(M.brass, L + 0.1, 0.44, z, 0.125, 0.04, { axis: 'x', seg: 32, r2: 0.115 }).cyl(car === 0 ? M.head : M.tail, L + 0.128, 0.44, z, 0.098, 0.016, { axis: 'x', seg: 32 }).cyl(M.tail, L + 0.1, 0.2, z, 0.04, 0.02, { axis: 'x' }); }
    k.box(M.red, L + 0.1, 0.7, -0.93, L + 0.118, 0.74, 0.93).box(M.dark, L + 0.02, -0.3, -0.16, L + 0.3, -0.12, 0.16, { r: 0.03 }).box(M.dark, L - 0.2, -0.45, -0.8, L + 0.06, -0.3, 0.8, { r: 0.03 });
    for (const z of [0.29, -0.29]) k.box(M.brass, L + 0.11, 0.95, z - 0.008, L + 0.14, 1.5, z + 0.008, { r: 0.006 });
    k.m.identity();
  }
  // Gangway with leather bellows.
  for (let i = 0; i < 6; i++) { const x = -GAP + 0.04 + i * 0.075, g = 0.06, o = [[-0.62 - g, -0.05], [0.62 + g, -0.05], [0.62 + g, 2.04], [-0.62 - g, 2.04]], sh = new THREE.Shape(o.map(p => new THREE.Vector2(...p))); sh.holes.push(rectPath(-0.52 - (i % 2) * 0.03, 0, 0.52 + (i % 2) * 0.03, 1.95, 0.1)); k.geo(M.leather, new THREE.ExtrudeGeometry(sh, { depth: 0.035, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 2 }).applyMatrix4(across).translate(x + 0.04, 0, 0)); }
  k.box(M.steel, -GAP - 0.08, -0.03, -0.5, 0.08, 0.006, 0.5);
  // Cab: partition with a low half-door, console and driver's perch. The rear car gets a snug instead.
  { const sh = new THREE.Shape([[-IN, 0], [IN, 0], [IN, 1.6], [0.82, 1.87], [0.48, 2.03], [0, 2.075], [-0.48, 2.03], [-0.82, 1.87], [-IN, 1.6]].map(p => new THREE.Vector2(...p))); sh.holes.push(rectPath(-0.4, 0.01, 0.4, 1.86, 0.1), rectPath(-0.84, 1.0, -0.48, 1.58, 0.06), rectPath(0.48, 1.0, 0.84, 1.58, 0.06)); k.geo(M.wood, new THREE.ExtrudeGeometry(sh, { depth: 0.04, bevelEnabled: false }).applyMatrix4(across).translate(6.64, 0, 0), { grain: 'y' }); }
  k.box(M.wood, 6.6, 0.03, -0.39, 6.635, 0.86, 0.39, { r: 0.01, grain: 'y' }).box(M.brass, 6.59, 0.86, -0.4, 6.645, 0.895, 0.4, { r: 0.01 }).cyl(M.brass, 6.585, 0.62, 0.3, 0.022, 0.03, { axis: 'x' });
  k.box(M.wood, 7.88, 0, -0.9, 8.3, 0.74, 0.9, { r: 0.02, grain: 'z' }).box(M.dark, 7.84, 0.74, -0.9, 8.33, 0.79, 0.9, { r: 0.015 }).cyl(M.brass, 7.99, 0.79, -0.3, 0.05, 0.04).cyl(M.brass, 7.99, 0.79, 0.3, 0.06, 0.05);
  for (const z of [-0.12, 0, 0.12]) k.cyl(M.brass, 8.16, 0.8, z, 0.05, 0.05, { seg: 24 }).cyl(M.globe, 8.16, 0.85, z, 0.04, 0.004, { seg: 24 });
  k.box(M.wood, 6.95, 0.02, -0.26, 7.35, 0.36, 0.26, { r: 0.02 });
  { const s = plush(0.46, 0.14, 0.6, 0.06, 0.01); s.translate(7.15, 0.42, 0); furs.push(s); const b = plush(1.66, 0.18, 0.5, 0.08, 0.022), c = plush(1.66, 0.46, 0.14, 0.065, 0.02); b.rotateY(Math.PI / 2); b.translate(-GAP - 8.0, 0.3, 0); c.rotateY(Math.PI / 2); c.translate(-GAP - 8.24, 0.6, 0); furs.push(b, c); k.box(M.wood, -GAP - 8.3, 0.02, -0.85, -GAP - 7.85, 0.215, 0.85, { r: 0.01 }); for (const z of [-0.5, 0, 0.5]) seats.push({ x: -GAP - 7.93, z, side: 0, bench: 'rear' }); }
  // Opal lamps, hanging straps.
  for (const x of [0.85, 3.37, 5.9, -GAP - 0.85, -GAP - 3.37, -GAP - 5.9, -GAP - 7.6]) {
    k.cyl(M.brass, x, 2.0, 0, 0.055, 0.075).geo(M.globe, new THREE.SphereGeometry(0.072, 24, 16).scale(1, 0.85, 1).translate(x, 1.955, 0));
    lamps.anchor({ pos: [x, 1.82, 0], parent: group, color: '#ffd5a8', intensity: 3.6, distance: 5, spot: true, angle: 1.4, zone: 'train', weight: 1.35 }); lamps.anchor({ pos: [x, 1.62, 0], parent: group, color: '#ffd5a8', intensity: 0.8, distance: 3.6, zone: 'train', weight: 1.2 });
  }
  lamps.anchor({ pos: [7.45, 1.92, 0.15], parent: group, color: '#ffd5a8', intensity: 0.9, distance: 3, zone: 'train', weight: 1.4 });
  const headlight = lamps.anchor({ pos: [10.6, 0.5, 0], parent: group, color: '#ffe3b0', intensity: 5, distance: 12, zone: 'headlight', weight: 2.2, reach: 25 });
  const body = k.build('train'); group.add(body);
  for (const [x, y, z, w, h] of panes) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), glassMat); m.position.set(x, y, z); group.add(m); }
  // Fluffy seats in catbus amber, softly striped.
  const furMat = { shells: 24, length: 0.042, density: 175, color: '#c98436', root: 0.42, droop: 0.75, curl: 0.9, thick: 0.95, stripes: 0.55, sheen: 0.7, sheenColor: '#ffd9a0' };
  for (const g of furs) { const m = furMesh(g, furMat); m.receiveShadow = true; group.add(m); }
  const straps = []; { const loop = new THREE.TorusGeometry(0.052, 0.008, 8, 20), g1 = new THREE.BoxGeometry(0.02, 0.2, 0.005).translate(0, -0.1, 0); for (const car of [0, 1]) for (const s of [-1, 1]) for (const x of [2.55, 2.95, 3.37, 3.8, 4.2]) { const g = new THREE.Group(); g.position.set(car ? -GAP - x : x, 1.765, s * 0.5); const a = new THREE.Mesh(g1, M.leather), b = new THREE.Mesh(loop, M.cream); b.position.y = -0.245; a.castShadow = b.castShadow = true; g.add(a, b); group.add(g); straps.push(g); } }
  // Destination blinds.
  const board = (t, w, h) => canvasTexture(w, h, g => { g.fillStyle = '#0b0b0a'; g.fillRect(0, 0, w, h); g.fillStyle = '#ffb52e'; g.font = `700 ${h * 0.62}px "Helvetica Neue", Arial, sans-serif`; g.textAlign = 'center'; g.fillText(t, w / 2, h * 0.72); g.fillStyle = 'rgba(0,0,0,.35)'; for (let x = 0; x < w; x += 5) g.fillRect(x, 0, 1.5, h); for (let y = 0; y < h; y += 5) g.fillRect(0, y, w, 1.5); });
  const signs = [];
  const sign = (w, h, x, y, z, ry) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ color: 0, emissive: 0xffffff, emissiveIntensity: 1.5, roughness: 0.2 })); m.position.set(x, y, z); m.rotation.y = ry; group.add(m); signs.push(m); };
  sign(0.95, 0.15, LEN + 0.122, 1.775, 0, Math.PI / 2); sign(0.95, 0.15, -GAP - LEN - 0.122, 1.775, 0, -Math.PI / 2); for (const s of [-1, 1]) for (const x of [2.87, -GAP - 2.87]) sign(0.72, 0.09, x, 1.53, s * 0.982, s > 0 ? 0 : Math.PI);
  const setSign = t => { const T = board(t, 760, 120), T2 = board(t, 960, 120); signs.forEach((m, i) => { m.material.emissiveMap = i < 2 ? T : T2; m.material.needsUpdate = true; }); };
  setSign('U2 Alexanderplatz');

  const grid = new LightProbeGridWebGL(16.9, 2.05, 1.88, 22, 3, 3); grid.priority = 5;
  const RECTS = [{ x0: -8.05, x1: 6.3, z0: -0.26, z1: 0.26 }, ...[0, 1].flatMap(c => DOOR.map(([a, b]) => { const p = c ? [-GAP - b, -GAP - a] : [a, b]; return { x0: p[0] + 0.2, x1: p[1] - 0.2, z0: -0.66, z1: 0.66 }; }))];
  const doorRects = [0, 1].flatMap(c => DOOR.map(([a, b]) => { const p = c ? [-GAP - b, -GAP - a] : [a, b]; return { x0: p[0] + 0.24, x1: p[1] - 0.24, z0: 0.5, z1: 1.55 }; }));
  const train = {
    group, M, grid, seats, straps, headlight, setSign, x: 0, v: 0, scale: SCALE, open: 0, targetOpen: 0, docked: false, LEN, moosePos: new THREE.Vector3(7.18, 0.46, 0),
    apply() { group.position.set(this.x, 0, TRACK_Z); group.scale.setScalar(this.scale); },
    syncGrid() { const s = this.scale; grid.position.set(this.x - 0.25 * s, 1.03 * s, TRACK_Z); grid.width = 16.9 * s; grid.height = 2.06 * s; grid.depth = 1.88 * s; grid.updateBoundingBox(); },
    toLocal: v => group.worldToLocal(v), toWorld: v => group.localToWorld(v),
    contains(x, z, y = 0.5) { const a = (x - this.x) / this.scale, b = (z - TRACK_Z) / this.scale; return a > -GAP - LEN && a < LEN && Math.abs(b) < 0.93 ? { x: a, z: b } : null; },
    canStand(lx, lz) { return RECTS.some(r => lx >= r.x0 && lx <= r.x1 && lz >= r.z0 && lz <= r.z1) || (this.docked && this.open > 0.7 && doorRects.some(r => lx >= r.x0 && lx <= r.x1 && lz >= r.z0 && lz <= r.z1)); },
    inCabin: (x, y, z, m = 0) => x > -GAP - 8.2 + m && x < 6.56 - m && Math.abs(z) < 0.86 - m && y > 0.05 && y < 1.92 - m - Math.max(0, Math.abs(z) - 0.5) * 0.6,
    update(time, dt) {
      this.open += Math.sign(this.targetOpen - this.open) * Math.min(Math.abs(this.targetOpen - this.open), dt / 1.5);
      const e = this.open * this.open * (3 - 2 * this.open);
      for (const d of doors) { const o = d.side > 0 ? e : 0; d.g.position.x = d.x + d.dir * o * d.w * 0.96; d.g.position.z = d.side * (0.968 + Math.min(1, o * 8) * 0.052); }
      const sway = Math.min(1, Math.abs(this.v) / 12); straps.forEach((g, i) => { g.rotation.x = Math.sin(time * 3.1 + i * 0.4) * 0.09 * sway; g.rotation.z = Math.sin(time * 2.2 + i * 0.7) * 0.06 * sway + (this.accel ?? 0) * 0.08; });
      this.apply(); body.position.y = 0; group.position.y = Math.sin(time * 7.3) * 0.0025 * sway; group.rotation.x = Math.sin(time * 1.9) * 0.0035 * sway; group.updateMatrixWorld(true); this.syncGrid();
    },
  };
  return train;
}
