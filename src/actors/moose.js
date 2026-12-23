import * as THREE from 'three';
import { sculpt, makeSkeleton } from '../core/sculpt.js';
import { furMaterial, shellGeometry } from '../core/fur.js';
import { Kit } from '../core/kit.js';
import { plain, canvasTexture, noise2D } from '../core/materials.js';

const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
const damp = (a, b, l, dt) => THREE.MathUtils.lerp(a, b, 1 - Math.exp(-l * dt));

/** The driver: a moose in uniform. Modelled sitting, origin at the seat, facing +Z, sized for a small cab. */
export function createMoose() {
  const J = { root: [null, [0, 0.05, 0]], chest: ['root', [0, 0.34, 0.0]], neck: ['chest', [0, 0.56, 0.05]], head: ['neck', [0, 0.77, 0.12]], jaw: ['head', [0, 0.71, 0.2]] };
  for (const [s, g] of [['L', 1], ['R', -1]]) { J['ear' + s] = ['head', [g * 0.085, 0.855, 0.07]]; J['ua' + s] = ['chest', [g * 0.2, 0.46, 0.05]]; J['la' + s] = ['ua' + s, [g * 0.25, 0.24, 0.14]]; J['ha' + s] = ['la' + s, [g * 0.2, 0.26, 0.4]]; J['ul' + s] = ['root', [g * 0.1, 0.05, 0.05]]; J['ll' + s] = ['ul' + s, [g * 0.13, 0.03, 0.36]]; }
  const sk = makeSkeleton(J), P = [], fur = '#4b3322', dark = '#2c1d14', nose = '#6d5a4b', navy = '#1d2b4d', hoof = '#17120f', add = (bone, a, b, r, r2, o = {}) => P.push({ bone, a, b, r, r2, color: fur, k: 0.06, fur: 1, ...o });
  // Uniform jacket.
  add('root', [0, 0.06, 0], [0, 0.18, 0.01], 0.2, 0.205, { color: navy, fur: 0, s: [1, 1, 0.86] }); add('chest', [0, 0.26, 0.01], [0, 0.42, 0.02], 0.21, 0.19, { color: navy, fur: 0, s: [1.02, 1, 0.84] }); add('chest', [-0.13, 0.46, 0.02], [0.13, 0.46, 0.02], 0.105, 0.105, { color: navy, fur: 0 });
  for (const [s, g] of [['L', 1], ['R', -1]]) { add('ua' + s, [g * 0.2, 0.45, 0.05], J['la' + s][1], 0.082, 0.068, { color: navy, fur: 0, k: 0.04 }); add('la' + s, J['la' + s][1], [g * 0.21, 0.258, 0.35], 0.066, 0.058, { color: navy, fur: 0, k: 0.03 }); add('ha' + s, [g * 0.208, 0.258, 0.36], [g * 0.2, 0.262, 0.42], 0.044, 0.043, { color: dark, fur: 0.4, k: 0.012 }); for (const q of [-1, 1]) add('ha' + s, [g * 0.2 + q * 0.02, 0.262, 0.43], [g * 0.2 + q * 0.015, 0.25, 0.485], 0.027, 0.019, { color: hoof, fur: 0, k: 0.008 });
    add('ul' + s, [g * 0.1, 0.06, 0.04], J['ll' + s][1], 0.1, 0.075, { color: '#1a2540', fur: 0, k: 0.04 }); add('ll' + s, J['ll' + s][1], [g * 0.13, -0.3, 0.36], 0.07, 0.05, { color: '#1a2540', fur: 0, k: 0.03 }); add('ll' + s, [g * 0.13, -0.36, 0.37], [g * 0.13, -0.38, 0.42], 0.05, 0.045, { color: hoof, fur: 0, k: 0.02 }); }
  // Neck, long face, overhanging muzzle, dewlap.
  add('neck', [0, 0.5, 0.03], [0, 0.72, 0.08], 0.125, 0.105, { fur: 1.5, color: dark }); add('neck', [0, 0.56, 0.13], [0, 0.63, 0.17], 0.06, 0.05, { fur: 1.7, color: dark });
  add('head', [0, 0.8, 0.09], [0, 0.785, 0.16], 0.1, 0.088, { s: [0.92, 1, 1], fur: 0.6 }); add('head', [0, 0.775, 0.17], [0, 0.71, 0.36], 0.077, 0.066, { s: [0.95, 1, 1], fur: 0.35 }); add('head', [0, 0.715, 0.37], [0, 0.665, 0.435], 0.073, 0.066, { s: [1.12, 0.95, 1], color: nose, fur: 0.18, k: 0.05 });
  add('jaw', [0, 0.695, 0.2], [0, 0.63, 0.375], 0.05, 0.036, { fur: 0.45, k: 0.03, color: '#5a4431' }); add('jaw', [0, 0.65, 0.2], [0, 0.52, 0.225], 0.03, 0.016, { fur: 1.6, k: 0.03, color: dark });
  for (const [s, g] of [['L', 1], ['R', -1]]) { add('head', [g * 0.058, 0.815, 0.16], [g * 0.05, 0.8, 0.21], 0.032, 0.026, { fur: 0.45, k: 0.03 }); add('ear' + s, [g * 0.09, 0.85, 0.06], [g * 0.19, 0.87, 0.03], 0.034, 0.012, { s: [1, 0.75, 0.55], fur: 0.6, k: 0.02 }); P.push({ cut: true, bone: 'head', a: [g * 0.045, 0.685, 0.505], b: [g * 0.062, 0.7, 0.475], r: 0.02, r2: 0.015, k: 0.016 }); }
  const geo = sculpt({ prims: P, bones: sk.list.map(b => b.name), cell: 0.0115, pad: 0.05, blendSkin: 0.028 });
  const N = 20, mat = furMaterial({ shells: N, length: 0.03, density: 300, root: 0.4, droop: 0.85, curl: 0.5, sheen: 0.12, sheenColor: '#c9a27a' });
  const mesh = new THREE.SkinnedMesh(shellGeometry(geo, N), mat), shadow = new THREE.SkinnedMesh(geo, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })), group = new THREE.Group(); group.name = 'moose';
  group.add(sk.root, mesh, shadow); group.updateMatrixWorld(true); mesh.bind(sk.skeleton); shadow.bind(sk.skeleton); mesh.frustumCulled = shadow.frustumCulled = false; shadow.castShadow = true; mesh.receiveShadow = true; const B = sk.map;
  const on = (bone, obj, x, y, z) => { const r = B[bone].userData.rest; obj.position.set(x - r.x, y - r.y, z - r.z); obj.traverse?.(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } }); B[bone].add(obj); return obj; };
  const eyeM = new THREE.MeshPhysicalMaterial({ color: '#1c0f08', roughness: 0.04, clearcoat: 1 }), lids = [];
  for (const g of [1, -1]) { on('head', new THREE.Mesh(new THREE.SphereGeometry(0.024, 24, 16), eyeM), g * 0.085, 0.806, 0.19); const lid = new THREE.Mesh(new THREE.SphereGeometry(0.0265, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.42), plain('#38261a', 0.9)); on('head', lid, g * 0.0845, 0.8065, 0.19); lids.push(lid); }
  // Palmate antlers: a broad scooped blade with tines, thick at the base.
  const antler = plain('#8d7350', 0.7), f = noise2D(6); antler.bumpMap = canvasTexture(256, 256, g => { const d = g.createImageData(256, 256); for (let i = 0; i < 65536; i++) { const v = f((i % 256) / 9, (i >> 8) / 40, 4) * 255; d.data.set([v, v, v, 255], i * 4); } g.putImageData(d, 0, 0); }, { srgb: false, repeat: true }); antler.bumpScale = 3; antler.bumpMap.repeat.set(4, 4);
  for (const g of [1, -1]) {
    const sh = new THREE.Shape(); sh.moveTo(0, -0.016); sh.bezierCurveTo(0.07, -0.02, 0.1, -0.012, 0.13, -0.045); sh.quadraticCurveTo(0.17, -0.085, 0.19, -0.13); sh.quadraticCurveTo(0.205, -0.08, 0.2, -0.045); const tips = [[0.3, -0.075], [0.355, -0.005], [0.375, 0.075], [0.35, 0.15], [0.29, 0.205]], val = [[0.268, -0.005], [0.288, 0.045], [0.283, 0.095], [0.25, 0.125], [0.2, 0.125]]; sh.lineTo(0.225, -0.028);
    tips.forEach((t, i) => { const p = i ? val[i - 1] : [0.225, -0.028], q = val[i]; sh.quadraticCurveTo((p[0] + t[0]) / 2 + 0.012, (p[1] + t[1]) / 2 - 0.016, t[0], t[1]); sh.quadraticCurveTo((q[0] + t[0]) / 2 - 0.004, (q[1] + t[1]) / 2 + 0.016, q[0], q[1]); }); sh.bezierCurveTo(0.14, 0.12, 0.1, 0.03, 0, 0.018);
    const a = new THREE.ExtrudeGeometry(sh, { depth: 0.012, bevelEnabled: true, bevelSize: 0.007, bevelThickness: 0.009, bevelSegments: 4, curveSegments: 8, steps: 1 }), p = a.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i) - 0.006, t = 1.5 - Math.min(1, x / 0.16) * 0.7; p.setXYZ(i, g * (x + 0.02), y * 0.98 + 0.42 * x + 0.5 * x * x, z * t + y * 0.12 + 0.35 * x - 1.5 * x * x + 0.9 * y * Math.max(0, x - 0.12)); }
    if (g < 0) { const ix = a.attributes.position; for (let i = 0; i < ix.count; i += 3) { const t = new THREE.Vector3().fromBufferAttribute(ix, i + 1), u = new THREE.Vector3().fromBufferAttribute(ix, i + 2); ix.setXYZ(i + 1, u.x, u.y, u.z); ix.setXYZ(i + 2, t.x, t.y, t.z); } } a.computeVertexNormals(); const m = new THREE.Mesh(a, antler); m.scale.setScalar(1.12); on('head', m, g * 0.06, 0.868, 0.075);
  }
  // Conductor's cap with gold braid, visor and winged-wheel badge.
  const hat = new THREE.Group(), felt = plain('#15234a', 0.85), band = plain('#8e1b23', 0.7), gold = plain('#d9ad4c', 0.25, 1), patent = new THREE.MeshPhysicalMaterial({ color: '#070707', roughness: 0.12, clearcoat: 1 });
  hat.add(new THREE.Mesh(new THREE.LatheGeometry([[0.0, 0.115], [0.06, 0.118], [0.115, 0.108], [0.137, 0.09], [0.135, 0.078], [0.105, 0.045], [0.098, 0.04]].map(p => new THREE.Vector2(...p)), 48), felt), new THREE.Mesh(new THREE.CylinderGeometry(0.099, 0.097, 0.046, 48, 1, true).translate(0, 0.02, 0), band)); felt.side = band.side = THREE.DoubleSide;
  for (const y of [0.0, 0.042]) hat.add(new THREE.Mesh(new THREE.TorusGeometry(0.0995, 0.0035, 8, 48).rotateX(Math.PI / 2).translate(0, y, 0), gold)); hat.add(new THREE.Mesh(new THREE.TorusGeometry(0.137, 0.0025, 8, 48).rotateX(Math.PI / 2).translate(0, 0.09, 0), band));
  { const v = new THREE.RingGeometry(0.094, 0.158, 40, 4, Math.PI * 1.17, Math.PI * 0.66), p = v.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), r = Math.hypot(x, y); p.setXYZ(i, x, -(r - 0.094) * 0.3 - x * x * 1.1, -y * 1.0); } v.computeVertexNormals(); patent.side = THREE.DoubleSide; hat.add(new THREE.Mesh(v, patent)); }
  { const b = new Kit(); b.cyl(gold, 0, 0.066, 0.118, 0.016, 0.006, { axis: 'z', seg: 24 }).cyl(felt, 0, 0.066, 0.1245, 0.01, 0.001, { axis: 'z', seg: 24 }); for (const s of [-1, 1]) for (let i = 0; i < 3; i++) b.box(gold, s * 0.018, 0.068 - i * 0.007, 0.117, s * (0.044 - i * 0.008), 0.0725 - i * 0.007, 0.121, { r: 0.0015 }); const m = b.build(); m.rotation.x = -0.12; hat.add(m); }
  hat.rotation.x = -0.02; on('head', hat, 0, 0.9, 0.085); hat.scale.set(1, 1.1, 1.08);
  { // buttons, collar, tie
    const b = new Kit(); for (let i = 0; i < 4; i++) for (const s of [-1, 1]) b.geo(gold, new THREE.SphereGeometry(0.0125, 14, 10).scale(1, 1, 0.6).translate(s * 0.055, 0.42 - i * 0.075, 0.182 + (i === 0 ? -0.004 : 0.004))); for (const s of [-1, 1]) { b.box(gold, s * 0.12, 0.555, -0.035, s * 0.225, 0.567, 0.075, { r: 0.005 }); } const m = b.build(); on('chest', m, 0, 0, 0); }
  const st = { yaw: 0, pitch: 0, look: null, greet: 0, lever: 0, blink: 0, next: 2, nod: 0 }, V = new THREE.Vector3(), Q = new THREE.Quaternion();
  return {
    group, bones: B, state: st, hat, mesh,
    greet() { st.greet = 5; }, headWorld: v => B.head.getWorldPosition(v),
    update(time, dt) {
      st.greet = Math.max(0, st.greet - dt); let ty = Math.sin(time * 0.35) * 0.22, tp = 0.06 + Math.sin(time * 0.5) * 0.03;
      if (st.look && st.greet > 0) { B.neck.getWorldPosition(V); V.subVectors(st.look, V).applyQuaternion(group.getWorldQuaternion(Q).invert()); ty = THREE.MathUtils.clamp(Math.atan2(V.x, V.z), -2.35, 2.35); tp = 0; }
      st.yaw = damp(st.yaw, ty, 3, dt); st.pitch = damp(st.pitch, tp, 3, dt);
      const br = Math.sin(time * 1.3), tip = THREE.MathUtils.smoothstep(Math.sin(THREE.MathUtils.clamp((4.1 - st.greet) / 2, 0, 1) * Math.PI), 0, 0.8) * (st.greet > 0 ? 1 : 0);
      B.root.quaternion.setFromAxisAngle(Y, st.yaw * 0.1); B.chest.quaternion.setFromAxisAngle(Y, st.yaw * 0.22).multiply(Q.setFromAxisAngle(X, 0.02 * br)); B.neck.quaternion.setFromAxisAngle(Y, st.yaw * 0.38); B.head.quaternion.setFromAxisAngle(Y, st.yaw * 0.3).multiply(Q.setFromAxisAngle(X, st.pitch + tip * 0.32)); B.jaw.quaternion.setFromAxisAngle(X, 0.03 + Math.max(0, Math.sin(time * 1.7)) * 0.025 + (st.greet > 2.5 ? Math.abs(Math.sin(time * 9)) * 0.14 : 0));
      B.earL.quaternion.setFromAxisAngle(Z, Math.pow(Math.max(0, Math.sin(time * 1.1)), 30) * 0.5); B.earR.quaternion.setFromAxisAngle(Z, -Math.pow(Math.max(0, Math.sin(time * 0.8 + 1)), 30) * 0.5);
      B.laL.quaternion.setFromAxisAngle(Y, Math.sin(time * 0.8) * 0.03); B.uaR.quaternion.setFromAxisAngle(X, -st.lever * 0.12); hat.position.y = 0.9 - 0.77 + tip * 0.045; hat.rotation.x = -0.1 + tip * 0.16;
      st.next -= dt; if (st.next < 0) { st.blink = 1; st.next = 2 + Math.random() * 4; } st.blink = Math.max(0, st.blink - dt * 5); lids.forEach(l => { l.rotation.x = -0.62 + Math.sin(st.blink * Math.PI) * 1.2; });
    },
  };
}
