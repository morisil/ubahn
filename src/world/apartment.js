import * as THREE from 'three';
import { Kit, wallWithHoles, lancet, rectPath, archPath } from '../core/kit.js';
import { scanned, plain, glow, glass, canvasTexture, checkerMaterial, glazedTiles, boxProjected, rng, noise2D } from '../core/materials.js';
import { place } from '../core/assets.js';
import { furMesh } from '../core/fur.js';
import { TRACK_Z, RAIL, buildTrack, buildTunnel, trackMaterials, tunnelMaterials } from './track.js';
import { networkPoster, tramPoster, peaceFlag, enamelSign } from './paintings.js';

export const X0 = -10, WALL = -3.25, X1 = 16.6, END0 = 5, Z0 = -1.15, ZB = 5.1, H = 2.62, EAVE = 1.7, RIDGE = 4.5, RZ = (Z0 + ZB) / 2, NORTH = -4.0;
/** The corridor's ceiling rises by LIFT to let a full-sized train in; its walls are built TALL enough for that. */
export const LIFT = 0.74, TALL = H + LIFT + 0.1;
const slopeY = z => EAVE + (RIDGE - EAVE) * (1 - Math.abs(z - RZ) / (ZB - RZ));
const smooth = t => { t = Math.min(1, Math.max(0, t)); return t * t * t * (t * (t * 6 - 15) + 10); };

/** Velvet curtain, hanging in the YZ plane, in two halves that part to the sides. */
function curtain(mat, z0, z1, y0, y1) {
  const g = new THREE.Group(), halves = [];
  for (const side of [-1, 1]) {
    const w = (z1 - z0) / 2 + 0.08, geo = new THREE.PlaneGeometry(1, y1 - y0, 160, 24), p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i) + 0.5, v = p.getY(i) / (y1 - y0) + 0.5, k = 1 - v * 0.35;
      p.setZ(i, (Math.sin(u * 44 + Math.sin(v * 3) * 0.5) * 0.045 + Math.sin(u * 101 + 1) * 0.013) * k); p.setX(i, u);
    }
    geo.computeVertexNormals();
    const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w * 1.7, uv.getY(i) * (y1 - y0));
    const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; m.rotation.y = side < 0 ? -Math.PI / 2 : Math.PI / 2;
    m.position.set(0, (y0 + y1) / 2, side < 0 ? z0 : z1); m.scale.x = w; g.add(m); halves.push([m, w]);
  }
  g.userData.open = t => halves.forEach(([m, w]) => { m.scale.x = w * (1 - 0.88 * t); });
  return g;
}

/** Quilted leather door with a green button at every diamond corner, as in old Polish and German flats. */
function paddedDoor(w, h, leather, button, wood, brass) {
  const g = new THREE.Group(), kit = new Kit(), a = 0.155, b = 0.19;
  const nx = 170, ny = 340, geo = new THREE.PlaneGeometry(w, h, nx, ny), p = geo.attributes.position;
  const quilt = (x, y) => { const u = x / a + y / b, v = x / a - y / b, s = Math.abs(Math.sin(u * Math.PI / 2) * Math.sin(v * Math.PI / 2)); return Math.pow(s, 0.42); };
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), e = Math.min(w / 2 - Math.abs(x), h / 2 - Math.abs(y)); p.setZ(i, (0.036 * quilt(x, y) + 0.004) * Math.min(1, Math.pow(Math.max(0, e) / 0.035, 0.5))); }
  geo.computeVertexNormals(); const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w, uv.getY(i) * h);
  const m = new THREE.Mesh(geo, leather); m.castShadow = m.receiveShadow = true; g.add(m);
  const pts = []; for (let i = -8; i <= 8; i++) for (let j = -14; j <= 14; j++) { if ((i + j) & 1) continue; const x = i * a, y = j * b; if (Math.abs(x) < w / 2 - 0.03 && Math.abs(y) < h / 2 - 0.03) pts.push([x, y]); }
  const im = new THREE.InstancedMesh(new THREE.SphereGeometry(0.0125, 16, 10).scale(1, 1, 0.65), button, pts.length), mm = new THREE.Matrix4(); pts.forEach(([x, y], i) => im.setMatrixAt(i, mm.makeTranslation(x, y, 0.009))); g.add(im);
  const F = 0.1; kit.box(wood, -w / 2 - F, -h / 2, -0.08, -w / 2, h / 2 + F, 0.075, { r: 0.012, grain: 'y' }).box(wood, w / 2, -h / 2, -0.08, w / 2 + F, h / 2 + F, 0.075, { r: 0.012, grain: 'y' }).box(wood, -w / 2, h / 2, -0.08, w / 2, h / 2 + F, 0.075, { r: 0.012 });
  kit.box(brass, w / 2 - 0.135, -0.17, 0.03, w / 2 - 0.075, 0.09, 0.05, { r: 0.008 }).cyl(brass, w / 2 - 0.105, 0.02, 0.05, 0.011, 0.05, { axis: 'z' }).box(brass, w / 2 - 0.235, 0.007, 0.09, w / 2 - 0.095, 0.03, 0.112, { r: 0.01 });
  kit.cyl(brass, 0, 0.5, 0.025, 0.016, 0.03, { axis: 'z' }); g.add(kit.build('door'));
  return g;
}

function leadedGlass(seed) {
  const r = rng(seed), tint = ['rgba(210,190,130,.42)', 'rgba(130,170,150,.38)', 'rgba(170,60,60,.55)', 'rgba(80,110,170,.45)'], W = 256, H = 1024;
  const draw = lines => (g, w, h) => {
    const s = 42; g.clearRect(0, 0, w, h);
    for (let j = -1; j < h / s + 1; j++) for (let i = -1; i < w / s + 1; i++) for (const o of [0, 0.5]) {
      const x = (i + o) * s * 1.2, y = (j + o) * s * 1.7; g.beginPath(); g.moveTo(x, y - s * 0.85); g.lineTo(x + s * 0.6, y); g.lineTo(x, y + s * 0.85); g.lineTo(x - s * 0.6, y); g.closePath();
      if (!lines) { g.fillStyle = r() < 0.16 ? tint[(r() * 4) | 0] : `rgba(190,205,205,${0.07 + r() * 0.12})`; g.fill(); } else { g.strokeStyle = '#15130f'; g.lineWidth = 4.5; g.stroke(); }
    }
  };
  return [canvasTexture(W, H, draw(false)), canvasTexture(W, H, draw(true))];
}

export function buildApartment({ props, lamps, rose }) {
  const root = new THREE.Group(); root.name = 'apartment';
  const bedroom = new THREE.Group(), corridor = new THREE.Group(), track = new THREE.Group(), north = new THREE.Group(), end = new THREE.Group();
  root.add(bedroom, corridor, track, north, end);
  const M = {
    brick: scanned('church_bricks_02', { size: 2.6, normal: 1.5 }), floor: scanned('dark_wooden_planks', { size: 2.2, color: '#a87f62', rough: 0.62 }),
    beam: scanned('rough_wood', { size: 1.6, color: '#8a6244', normal: 1.2 }), plaster: scanned('painted_plaster_wall', { size: 2.4, color: '#efe4d0' }),
    wine: scanned('painted_plaster_wall', { size: 2.2, color: '#7d1d49', rough: 0.72, normal: 1.4 }), stone: scanned('concrete_layers_02', { size: 1.5, color: '#d9cdb8' }),
    wood: scanned('rosewood_veneer1', { size: 1.2, color: '#5d3a2c', rough: 0.9 }), brass: plain('#b98d45', 0.28, 1), leather: scanned('leather_white', { size: 0.8, color: '#1d6b3c', rough: 0.78, normal: 0.8 }),
    button: plain('#125c2e', 0.22), velvet: null, white: plain('#e9e1cf', 0.5), dark: plain('#120d0c', 0.9), night: glow('#1a2a4c', 0.5),
  };
  M.velvet = scanned('velour_velvet', { size: 0.9, color: '#c02026', side: THREE.DoubleSide }); M.velvet.shadowSide = THREE.DoubleSide;

  // ---- bedroom ----------------------------------------------------------------------------------
  let k = new Kit();
  k.box(M.floor, X0 - 0.4, -0.12, Z0 - 0.02, WALL + 0.1, 0, ZB, { grain: 'z' });
  const wins = [[0.52, 2.0, 0.78], [RZ, 2.75, 0.9], [3.43, 2.0, 0.78]], sill = 0.95;
  const gable = [[Z0, 0], [ZB, 0], [ZB, EAVE], [RZ, RIDGE], [Z0, EAVE]];
  const west = new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0), new THREE.Vector3(-1, 0, 0)).setPosition(X0, 0, 0);
  k.m.copy(west);
  k.geo(M.brick, wallWithHoles(gable, wins.map(([z, sp, w]) => lancet(z, sill, w, sp)), 0.46, 0.02));
  for (const [i, [z, sp, w]] of wins.entries()) {
    const ring = new THREE.Shape(lancet(z, sill, w, sp, 0.085).getPoints(24)); ring.holes.push(lancet(z, sill, w, sp, -0.015));
    k.geo(M.stone, new THREE.ExtrudeGeometry(ring, { depth: 0.12, bevelSize: 0.012, bevelThickness: 0.015, bevelSegments: 2, curveSegments: 24 }).translate(0, 0, -0.03));
    k.box(M.stone, z - w / 2 - 0.14, sill - 0.13, -0.12, z + w / 2 + 0.14, sill - 0.02, 0.3, { r: 0.015 });
    k.box(M.dark, z - 0.014, sill, 0.27, z + 0.014, sp + w * 0.9, 0.3);
    for (let y = sill + 0.5; y < sp + 0.1; y += 0.5) k.box(M.dark, z - w / 2, y, 0.275, z + w / 2, y + 0.02, 0.295);
    const shape = lancet(z, sill, w, sp), geo = new THREE.ShapeGeometry(new THREE.Shape(shape.getPoints(24)), 20), uv = geo.attributes.uv, p = geo.attributes.position;
    for (let q = 0; q < uv.count; q++) uv.setXY(q, (p.getX(q) - z) / w + 0.5, (p.getY(q) - sill) / 2.6);
    const [panes, lines] = leadedGlass(3 + i);
    for (const [map, o] of [[panes, { transparent: true, depthWrite: false, roughness: 0.06 }], [lines, { alphaTest: 0.5, roughness: 0.6, metalness: 0.5 }]]) {
      const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map, side: THREE.DoubleSide, ...o })); m.applyMatrix4(new THREE.Matrix4().copy(west).multiply(new THREE.Matrix4().makeTranslation(0, 0, 0.285))); m.castShadow = !o.transparent; bedroom.add(m);
    }
  }
  k.m.identity();
  // Low side walls, the inner gable with the arched doorway, and the sloped ceiling.
  k.box(M.plaster, X0, 0, Z0 - 0.05, WALL, EAVE, Z0).box(M.plaster, X0, 0, ZB, WALL, EAVE, ZB + 0.12);
  const east = new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0), new THREE.Vector3(-1, 0, 0)).setPosition(-3.0, 0, 0);
  k.m.copy(east); k.geo(M.plaster, wallWithHoles(gable, [archPath(-0.47, 0.57, 0.001, 1.72, 0.42)], 0.25, 0));
  { const s = new THREE.Shape(archPath(-0.57, 0.67, -0.02, 1.72, 0.52).getPoints()); s.holes.push(archPath(-0.47, 0.57, -0.01, 1.72, 0.42)); k.geo(M.wood, new THREE.ExtrudeGeometry(s, { depth: 0.31, bevelSize: 0.01, bevelThickness: 0.01, bevelSegments: 2 }).translate(0, 0, -0.03), { grain: 'y' }); }
  const run = ZB - RZ, rise = RIDGE - EAVE, len = Math.hypot(run, rise), ang = Math.atan2(rise, run);
  for (const s of [-1, 1]) {
    // Local z runs from eave to ridge; y points out of the roof.
    k.m.makeTranslation(0, EAVE, s < 0 ? Z0 : ZB).multiply(new THREE.Matrix4().makeRotationX(s < 0 ? -ang : ang));
    const z = d => s < 0 ? d : -d;
    k.box(M.plaster, X0, 0.02, z(-0.1), WALL, 0.14, z(len + 0.05));
    for (let x = X0 + 0.35; x < WALL; x += 1.02) k.box(M.beam, x - 0.065, -0.13, z(-0.05), x + 0.065, 0.04, z(len), { r: 0.012, grain: 'z' });
    k.box(M.beam, X0, -0.17, z(len * 0.52), WALL, 0.02, z(len * 0.52 + 0.17), { r: 0.014, grain: 'x' });
  }
  k.m.identity(); k.box(M.beam, X0, RIDGE - 0.32, RZ - 0.09, WALL, RIDGE - 0.08, RZ + 0.09, { r: 0.015, grain: 'x' });
  const ty = 2.62, tz = (ty - EAVE) / rise * run;
  for (const x of [X0 + 1.37, X0 + 3.41, X0 + 5.45]) {
    k.box(M.beam, x - 0.085, ty, Z0 + tz - 0.15, x + 0.085, ty + 0.19, ZB - tz + 0.15, { r: 0.016, grain: 'z' }).box(M.beam, x - 0.07, ty + 0.18, RZ - 0.07, x + 0.07, RIDGE - 0.2, RZ + 0.07, { r: 0.014, grain: 'y' });
    for (const s of [-1, 1]) { k.m.makeTranslation(x, ty + 0.15, RZ + s * 0.75).multiply(new THREE.Matrix4().makeRotationX(-s * 0.72)); k.box(M.beam, -0.045, 0, -0.05, 0.045, 1.05, 0.05, { r: 0.01, grain: 'y' }); k.m.identity(); }
  }
  for (const x of [X0 + 3.41]) for (const z of [0.95, ZB - 2.1]) k.box(M.beam, x - 0.075, 0, z - 0.075, x + 0.075, ty + 0.02, z + 0.075, { r: 0.016, grain: 'y' });
  for (const [z, d] of [[Z0, 1], [ZB, -1]]) k.box(M.wood, X0, 0, z, WALL, 0.11, z + d * 0.022, { r: 0.006 });
  // Toy railway loop on the floor.
  const loop = { x: -5.35, z: 3.05, rx: 0.95, rz: 0.72 };
  bedroom.add(k.build('bedroom'));
  const toy = buildToyRailway(loop, M); bedroom.add(toy.group);

  const add = (g, name, ...a) => { const o = place(props[name], ...a); g.add(o); return o; };
  add(bedroom, 'GothicBed_01', -8.75, 0, RZ, { ry: Math.PI / 2, s: 1.02 });
  add(bedroom, 'ClassicNightstand_01', -9.55, 0, 0.72, { ry: Math.PI / 2 });
  add(bedroom, 'alarm_clock_01', -9.42, 0.7, 0.84, { ry: 1.2, s: 0.9 });
  add(bedroom, 'GothicCabinet_01', WALL - 0.5, 0, 2.05, { ry: -Math.PI / 2, s: 0.92 });
  const clock = add(bedroom, 'vintage_grandfather_clock_01', WALL - 0.24, 0, 3.55, { ry: -Math.PI / 2 });
  add(bedroom, 'Rockingchair_01', -8.9, -0.09, 4.15, { ry: 2.2 });
  add(bedroom, 'potted_plant_01', -9.5, 0, -0.45, { s: 0.95 });
  add(bedroom, 'vintage_suitcase', -4.4, 0, Z0 + 0.32, { s: 0.8 });
  add(bedroom, 'desk_lamp_arm_01', -9.62, 0.78, 0.58, { ry: 1.9, s: 0.62 });
  { // The rainbow peace flag, pinned to the wall between the posters.
    const w = 1.2, h = 0.8, geo = new THREE.PlaneGeometry(w, h, 60, 40), p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const u = p.getX(i) / w * 2, v = 0.5 - p.getY(i) / h, sag = 1 - u * u; p.setY(i, p.getY(i) - 0.045 * sag * (1 - v * 0.4)); p.setZ(i, 0.022 + 0.014 * Math.sin(u * 9 + v * 2) * (0.3 + v) + 0.012 * sag * Math.sin(v * 7 + Math.abs(u) * 4)); }
    geo.computeVertexNormals(); const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: peaceFlag(), roughness: 0.8, side: THREE.DoubleSide })); m.position.set(-7.2, 1.12, Z0 + 0.005); m.castShadow = m.receiveShadow = true; bedroom.add(m);
  }
  const posters = [[networkPoster(), -6.05], [tramPoster(), -8.42]];
  for (const [map, x] of posters) { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 1.0), new THREE.MeshStandardMaterial({ map, roughness: 0.55 })); m.position.set(x, 0.98, Z0 + 0.012); m.receiveShadow = true; bedroom.add(m); }
  { // sheepskin beside the bed
    const g = new THREE.CircleGeometry(0.62, 40, 0, Math.PI * 2), f = noise2D(4), p0 = new THREE.RingGeometry(0, 0.62, 48, 10), p = p0.attributes.position; g.dispose();
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), a = Math.atan2(y, x), r = 1 + 0.35 * (f(Math.cos(a) * 1.4 + 5, Math.sin(a) * 1.4 + 5, 2) - 0.4); p.setXY(i, x * r * 0.95, y * r * 1.25); } p0.rotateX(-Math.PI / 2); p0.computeVertexNormals();
    const rug = furMesh(p0, { shells: 18, length: 0.05, density: 210, color: '#d9cbb0', root: 0.5, droop: 1.1, curl: 1 }); rug.position.set(-8.3, 0.004, 0.62); bedroom.add(rug);
  }

  // ---- corridor ---------------------------------------------------------------------------------
  k = new Kit();
  const checker = checkerMaterial(0.3);
  k.box(checker, -3.0, -0.1, Z0, X1, 0, 1.2, { shadow: false });
  k.box(M.floor, WALL, -0.1, -0.47, -3.0, 0.001, 0.57);
  k.box(M.white, -3.0, -1.05, Z0 + 0.001, X1, -0.1, Z0 + 0.05).box(M.stone, -3.0, -0.1, Z0 - 0.03, X1, 0.004, Z0 + 0.14, { r: 0.008 });
  const wx = [-0.75, 2.45, 6.2, 9.4, 12.6, 15.4], ww = 0.86, wy0 = 0.86, wy1 = 2.12;
  k.geo(M.wine, wallWithHoles([[-3.0, 0], [X1, 0], [X1, TALL], [-3.0, TALL]], wx.map(x => rectPath(x - ww / 2, wy0, x + ww / 2, wy1)), 0.32, 0).translate(0, 0, 1.15));
  for (const x of wx) {
    const a = x - ww / 2, b = x + ww / 2, z = 1.33;
    for (const [x0, y0, x1, y1] of [[a, wy0, a + 0.055, wy1], [b - 0.055, wy0, b, wy1], [a, wy1 - 0.055, b, wy1], [a, wy0, b, wy0 + 0.055], [x - 0.035, wy0, x + 0.035, wy1], [a, 1.68, b, 1.72]]) k.box(M.white, x0, y0, z, x1, y1, z + 0.06, { r: 0.008 });
    for (const s of [-1, 1]) k.box(M.wood, x + s * (ww / 2 + 0.045) - 0.045, wy0 - 0.05, 1.12, x + s * (ww / 2 + 0.045) + 0.045, wy1 + 0.09, 1.16, { r: 0.008, grain: 'y' });
    k.box(M.wood, a - 0.09, wy1, 1.12, b + 0.09, wy1 + 0.09, 1.16, { r: 0.008 }).box(M.wood, a - 0.12, wy0 - 0.045, 1.04, b + 0.12, wy0, 1.34, { r: 0.012 }).cyl(M.brass, x, 1.4, z - 0.035, 0.012, 0.07, { axis: 'x' });
    const gl = new THREE.Mesh(new THREE.PlaneGeometry(ww, wy1 - wy0), glass('#aebfca', 0.13)); gl.position.set(x, (wy0 + wy1) / 2, z + 0.03); corridor.add(gl);
  }
  // Ceiling, and beams spanning both the corridor and the space where the track will appear.
  const ceiling = new THREE.Group(), kc = new Kit(); corridor.add(ceiling); kc.box(M.plaster, -3.0, H, NORTH - 0.3, X1, H + 0.12, 1.16);
  for (let x = -2.2; x < X1; x += 1.7) kc.box(M.beam, x - 0.075, H - 0.13, NORTH - 0.2, x + 0.075, H + 0.02, 1.16, { r: 0.014, grain: 'z' });
  ceiling.add(kc.build('ceiling'));
  const skirt = (kit, x0, x1, z, d) => kit.box(M.wood, x0, 0, z, x1, 0.15, z + d * 0.028, { r: 0.008 }).box(M.wood, x0, 0.92 - 0.75 + 0.62, z, x1, 0.92 - 0.75 + 0.655, z + d * 0.02, { r: 0.005 }).box(M.wood, x0, 2.3, z, x1, 2.335, z + d * 0.03, { r: 0.006 });
  k.box(M.wood, -3.0, 0, 1.122, X1, 0.15, 1.15, { r: 0.008 });
  // West end wall, corridor side: wine-red, around the bedroom arch.
  k.m.copy(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, -1), new THREE.Vector3(0, 1, 0), new THREE.Vector3(1, 0, 0)).setPosition(-3.0, 0, 0));
  k.geo(M.wine, wallWithHoles([[-1.15, 0], [-Z0, 0], [-Z0, TALL], [-1.15, TALL]], [archPath(-0.57, 0.47, 0.001, 1.72, 0.42)], 0.012, 0)); k.m.identity();
  // Portals with red velvet at both ends of the hidden track.
  for (const [x, d] of [[-3.0, 1], [X1, -1]]) {
    const o = [[NORTH - 0.3, -1.05], [Z0, -1.05], [Z0, TALL], [NORTH - 0.3, TALL]], h = [archPath(NORTH + 0.1, Z0 - 0.02, -1.04, 2.15, 0.85)];
    k.m.copy(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0), new THREE.Vector3(-1, 0, 0)).setPosition(d > 0 ? x : x + 0.2, 0, 0)); k.geo(M.wine, wallWithHoles(o, h, 0.2, 0)); k.m.identity();
  }
  corridor.add(k.build('corridor'));
  boxProjected(checker, new THREE.Box3(new THREE.Vector3(-3, 0, Z0), new THREE.Vector3(END0, H, 1.15)), new THREE.Vector3(1, 1.4, 0));
  const curtains = [curtain(M.velvet, NORTH + 0.1, Z0, -0.95, 3.12), curtain(M.velvet, NORTH + 0.1, Z0, -0.95, 3.12)]; curtains[0].position.x = -2.9; curtains[1].position.x = X1 - 0.1; corridor.add(...curtains);
  // Track trench and tunnels on both sides.
  const tm = trackMaterials(), um = tunnelMaterials('apartment'); track.add(buildTrack(-70, 240, { mats: tm }));
  track.add(buildTunnel(-70, -3.2, { zMin: NORTH - 0.05, zMax: Z0 - 0.02, top: 3.2, lamps, mats: um }), buildTunnel(X1 + 0.2, 240, { zMin: NORTH - 0.25, zMax: Z0 + 0.25, top: 3.4, lamps, mats: tunnelMaterials('tunnel1') }));
  track.traverse(m => { if (m.isInstancedMesh) m.frustumCulled = false; });

  // North wall: everything on it glides away together.
  k = new Kit(); k.box(M.wine, -3.0, -1.05, -0.1, X1, TALL, 0); skirt(k, -3.0, X1, 0, 1);
  for (const x of [-1.75, 3.75, 7.6, 11.4]) {
    const w = 0.42; k.box(M.wood, x - w - 0.09, 0, 0, x - w, 2.12, 0.05, { r: 0.01, grain: 'y' }).box(M.wood, x + w, 0, 0, x + w + 0.09, 2.12, 0.05, { r: 0.01, grain: 'y' }).box(M.wood, x - w - 0.09, 2.03, 0, x + w + 0.09, 2.13, 0.055, { r: 0.01 }).box(M.wood, x - w, 0, 0, x + w, 2.04, 0.018);
    for (const s of [-1, 1]) for (const [a, b] of [[0.14, 0.82], [0.98, 1.88]]) k.box(M.wood, x + s * 0.2 - 0.15, a, 0.012, x + s * 0.2 + 0.15, b, 0.034, { r: 0.01, grain: 'y' });
    k.cyl(M.brass, x + w - 0.08, 0.93, 0.02, 0.022, 0.055, { axis: 'z' });
  }
  north.add(k.build('north')); north.position.z = Z0;
  { // The rose, in a heavy gilded frame.
    const W = 1.2, HH = 0.9, y = 1.52, x = 1.02, f = new Kit(), gold = plain('#a8823c', 0.38, 0.95), F = 0.085;
    for (const [i, o] of [0, 0.035].entries()) { const a = F * (1 - i * 0.55), d = 0.045 + i * 0.022; f.box(gold, x - W / 2 - a, y - HH / 2 - a, 0, x - W / 2 + 0.004, y + HH / 2 + a, d, { r: 0.012 }).box(gold, x + W / 2 - 0.004, y - HH / 2 - a, 0, x + W / 2 + a, y + HH / 2 + a, d, { r: 0.012 }).box(gold, x - W / 2 - a, y + HH / 2 - 0.004, 0, x + W / 2 + a, y + HH / 2 + a, d, { r: 0.012 }).box(gold, x - W / 2 - a, y - HH / 2 - a, 0, x + W / 2 + a, y - HH / 2 + 0.004, d, { r: 0.012 }); }
    north.add(f.build('frame')); const p = new THREE.Mesh(new THREE.PlaneGeometry(W, HH), new THREE.MeshStandardMaterial({ map: rose, roughness: 0.42 })); p.position.set(x, y, 0.025); p.receiveShadow = true; north.add(p);
  }
  for (const [x, y, s] of [[2.55, 1.6, 1], [6.0, 1.6, 1.15], [9.5, 1.55, 1.1]]) add(north, 'fancy_picture_frame_02', x, y, 0.005, { s });

  // End wall with the green door; it recedes as the corridor stretches.
  k = new Kit(); k.box(M.wine, 0, -0.05, Z0 - 0.02, 0.12, TALL, 1.16); end.add(k.build('end'));
  const door = paddedDoor(0.98, 2.04, M.leather, M.button, M.wood, M.brass); door.position.set(-0.03, 1.02, 0); door.rotation.y = -Math.PI / 2; end.add(door); end.position.x = END0;

  add(corridor, 'ClassicConsole_01', 0.85, 0, 0.88, { ry: Math.PI, s: 0.78 }); add(corridor, 'tea_set_01', 0.88, 0.74, 0.92, { ry: 2.9, s: 0.72 });
  const mirror = add(corridor, 'ornate_mirror_01', 0.85, 1.52, 1.145, { ry: Math.PI, s: 1.25 }); mirror.traverse(m => { if (m.isMesh) m.material.envMapIntensity = 1.4; });
  add(corridor, 'potted_plant_01', 4.2, 0, 0.78, { ry: 1, s: 0.8 }); add(corridor, 'vintage_grandfather_clock_01', 14.0, 0, 0.92, { ry: Math.PI, s: 0.95 }); add(corridor, 'ClassicNightstand_01', 11, 0, 0.94, { ry: Math.PI });
  const swing = []; for (const x of [-1.35, 2.05, 7.15, 10.55, 14.0]) {
    const g = new THREE.Group(); g.position.set(x, H - 0.02, 0); const l = place(props.lantern_chandelier_01, 0, 0, 0, { s: 0.6 }); l.traverse(m => { if (m.isMesh) { m.castShadow = false; if (/lamp/.test(m.name)) { m.material.emissive = new THREE.Color('#ffb869'); m.material.emissiveIntensity = 22; } } });
    g.add(l); ceiling.add(g); swing.push(g); lamps.anchor({ pos: [0, -0.5, 0], parent: g, color: '#ffd2a3', intensity: 13, distance: 9, spot: true, angle: 1.32, zone: 'apartment' }); lamps.anchor({ pos: [0, -0.3, 0], parent: g, color: '#ffd2a3', intensity: 4, distance: 6, zone: 'apartment' });
  }
  // Station sign and lamps that come down from the ceiling.
  const sign = new THREE.Group(), sk = new Kit(); sk.box(M.dark, -1.02, -0.02, -0.035, 1.02, 0.46, 0.035, { r: 0.01 }); for (const s of [-1, 1]) sk.box(M.dark, s * 0.8 - 0.012, 0.44, -0.012, s * 0.8 + 0.012, 1.3, 0.012); sign.add(sk.build('sign'));
  const st = enamelSign('Alana'); for (const s of [-1, 1]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(1.98, 0.424), new THREE.MeshStandardMaterial({ map: st, roughness: 0.25, emissive: 0xffffff, emissiveMap: st, emissiveIntensity: 0.16 })); m.position.set(0, 0.22, s * 0.037); if (s < 0) m.rotation.y = Math.PI; sign.add(m); }
  sign.position.set(5.6, H + 0.2, -0.75); sign.rotation.y = -0.0; corridor.add(sign);

  // Lamps in the bedroom.
  lamps.anchor({ pos: [-9.38, 1.28, 0.82], color: '#ffcf9e', intensity: 7, distance: 7, zone: 'apartment' });
  lamps.anchor({ pos: [-5.35, 2.35, RZ], color: '#ffcf9e', intensity: 15, distance: 9, spot: true, angle: 1.35, zone: 'apartment' }); lamps.anchor({ pos: [-5.35, 2.0, RZ], color: '#ffcf9e', intensity: 5, distance: 8, zone: 'apartment' });
  { const g = place(props.lantern_chandelier_01, -5.35, ty + 0.02, RZ, { s: 0.62 }); g.traverse(m => { if (m.isMesh) { m.castShadow = false; if (/lamp/.test(m.name)) { m.material.emissive = new THREE.Color('#ffb869'); m.material.emissiveIntensity = 18; } } }); bedroom.add(g); swing.push(g); }
  bedroom.traverse(m => { if (m.isMesh && /desk_lamp_arm_01_light/.test(m.name)) { m.material.emissive = new THREE.Color('#ffb869'); m.material.emissiveIntensity = 6; } });

  const state = { t: 0, shake: 0 };
  const obstacles = [
    { x0: -9.9, x1: -7.72, z0: RZ - 0.8, z1: RZ + 0.8 }, { x0: -9.9, x1: -9.3, z0: 0.4, z1: 1.02 }, { x0: -4.25, x1: -3.2, z0: 1.2, z1: 2.9 }, { x0: -3.75, x1: -3.2, z0: 3.2, z1: 3.9 }, { x0: -9.4, x1: -8.4, z0: 3.75, z1: 4.6 }, { x0: -9.8, x1: -9.2, z0: -0.7, z1: -0.15 },
    { x0: -5.1, x1: -3.7, z0: -1.1, z1: -0.68 }, { x0: X0 + 3.33, x1: X0 + 3.49, z0: 0.87, z1: 1.03 }, { x0: X0 + 3.33, x1: X0 + 3.49, z0: 2.92, z1: 3.08 }, { x0: -6.2, x1: -4.5, z0: 2.4, z1: 3.7 },
    { x0: 0.25, x1: 1.45, z0: 0.72, z1: 1.2 }, { x0: 4.02, x1: 4.4, z0: 0.6, z1: 1 }, { x0: 13.7, x1: 14.3, z0: 0.74, z1: 1.2 }, { x0: 10.7, x1: 11.3, z0: 0.74, z1: 1.2 },
  ];
  const zone = {
    name: 'apartment', root, bedroom, corridor, track, north, end, curtains, sign, door, clock, state, obstacles, toy, M, slopeY,
    walk: () => [{ x0: -9.7, x1: -3.55, z0: -0.72, z1: 4.6 }, { x0: -3.7, x1: -2.6, z0: -0.2, z1: 0.3 }, { x0: -2.72, x1: end.position.x - 0.38, z0: -0.9, z1: 0.86 }],
    rooms: () => [{ x0: X0, x1: WALL, y0: 0, y1: RIDGE, z0: Z0, z1: ZB, test: (x, y, z) => y < slopeY(z) - 0.18 }, { x0: WALL - 0.3, x1: -2.8, y0: 0, y1: 2.0, z0: -0.47, z1: 0.57 }, { x0: -3.0, x1: end.position.x - 0.05, y0: 0, y1: H - 0.14 + ceiling.position.y, z0: north.position.z, z1: 1.12 }],
    /** 0 = ordinary corridor, 1 = underground platform. */
    transform(t) {
      state.t = t; const a = smooth(t / 0.62), b = smooth((t - 0.18) / 0.62), c = smooth((t - 0.6) / 0.4);
      end.position.x = END0 + (X1 - 0.12 - END0) * a; north.position.z = Z0 + (NORTH - Z0) * b; ceiling.position.y = LIFT * smooth((t - 0.05) / 0.7); sign.position.y = H + LIFT + 0.12 - 0.98 * c; sign.visible = t > 0.3;
    },
    update(time, dt) {
      const s = 0.012 + state.shake * 0.05; swing.forEach((g, i) => { g.rotation.z = Math.sin(time * 2.3 + i * 1.7) * s; g.rotation.x = Math.cos(time * 1.9 + i) * s * 0.8; });
      toy.update(time); curtains.forEach((c, i) => { c.rotation.y = Math.sin(time * 1.3 + i) * (0.006 + state.shake * 0.02); });
    },
  };
  zone.transform(0);
  return zone;
}

/** A small wooden-floor railway: an oval of brass rail with a yellow three-car train on it. */
function buildToyRailway({ x, z, rx, rz }, M) {
  const group = new THREE.Group(); group.position.set(x, 0, z); const steel = plain('#b9b4a8', 0.3, 1), sl = plain('#4b3324', 0.8), yellow = plain('#e8a90f', 0.35), dark = plain('#1c2126', 0.2), n = 64;
  const at = (t, o = 0) => { const a = t * Math.PI * 2; const nx = Math.cos(a) / rx, nz = Math.sin(a) / rz, l = Math.hypot(nx, nz); return new THREE.Vector3(Math.cos(a) * rx + nx / l * o, 0, Math.sin(a) * rz + nz / l * o); };
  for (const o of [-0.022, 0.022]) { const c = new THREE.CatmullRomCurve3(Array.from({ length: n }, (_, i) => at(i / n, o).setY(0.014)), true), m = new THREE.Mesh(new THREE.TubeGeometry(c, 200, 0.0028, 5, true), steel); m.castShadow = true; group.add(m); }
  const im = new THREE.InstancedMesh(new THREE.BoxGeometry(0.075, 0.009, 0.014), sl, 150), m = new THREE.Matrix4(), e = new THREE.Object3D(); for (let i = 0; i < 150; i++) { const p = at(i / 150), q = at(i / 150 + 0.002); e.position.copy(p).setY(0.0055); e.lookAt(q.x, 0.0055, q.z); e.updateMatrix(); im.setMatrixAt(i, m.copy(e.matrix)); } im.castShadow = im.receiveShadow = true; group.add(im);
  const cars = [0, 1, 2].map(i => { const k = new Kit(); k.box(yellow, -0.036, 0.024, -0.09, 0.036, 0.1, 0.09, { r: 0.014 }).box(dark, -0.0375, 0.06, -0.08, 0.0375, 0.085, 0.08, { r: 0.004 }).box(dark, -0.026, 0.056, -0.0912, 0.026, 0.086, 0.0912, { r: 0.006 }).box(dark, -0.024, 0.014, -0.07, 0.024, 0.028, 0.07); const g = k.build('toy'); group.add(g); return g; });
  return { group, cars, speed: 0.055, update(time) { cars.forEach((c, i) => { const t = -(time * this.speed + i * 0.0385); const p = at(t), q = at(t - 0.01); c.position.copy(p); c.lookAt(group.position.x + q.x, 0, group.position.z + q.z); }); } };
}
