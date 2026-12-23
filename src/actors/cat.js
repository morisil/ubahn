import * as THREE from 'three';
import { sculpt, makeSkeleton } from '../core/sculpt.js';
import { furMaterial, shellGeometry } from '../core/fur.js';
import { canvasTexture } from '../core/materials.js';

const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0);
const damp = (a, b, l, dt) => THREE.MathUtils.lerp(a, b, 1 - Math.exp(-l * dt));

/** A black cat. Like a certain Cheshire relative it can fade away, leaving only its eyes for a moment. */
export function createCat() {
  const J = { root: [null, [0, 0.235, -0.13]], spine: ['root', [0, 0.25, -0.03]], chest: ['spine', [0, 0.245, 0.09]], neck: ['chest', [0, 0.27, 0.15]], head: ['neck', [0, 0.325, 0.205]], earL: ['head', [0.026, 0.365, 0.2]], earR: ['head', [-0.026, 0.365, 0.2]] };
  for (let i = 0; i < 6; i++) J['tail' + i] = [i ? 'tail' + (i - 1) : 'root', [0, 0.245 + i * 0.004, -0.2 - i * 0.048]];
  for (const [s, sg] of [['L', 1], ['R', -1]]) {
    J['fu' + s] = ['chest', [sg * 0.036, 0.205, 0.115]]; J['fl' + s] = ['fu' + s, [sg * 0.038, 0.115, 0.1]]; J['ff' + s] = ['fl' + s, [sg * 0.038, 0.026, 0.108]];
    J['bu' + s] = ['root', [sg * 0.038, 0.205, -0.15]]; J['bl' + s] = ['bu' + s, [sg * 0.042, 0.125, -0.115]]; J['bm' + s] = ['bl' + s, [sg * 0.042, 0.07, -0.18]]; J['bf' + s] = ['bm' + s, [sg * 0.042, 0.018, -0.17]];
  }
  const sk = makeSkeleton(J), P = [], c = '#0b0a0b', c2 = '#141113', add = (bone, a, b, r, r2, o = {}) => P.push({ bone, a, b, r, r2, color: c, k: 0.025, fur: 1, ...o });
  add('root', [0, 0.24, -0.165], [0, 0.243, -0.1], 0.054, 0.058, { s: [0.9, 1.05, 1] }); add('spine', [0, 0.24, -0.08], [0, 0.235, 0.01], 0.06, 0.062, { s: [0.92, 1, 1] }); add('chest', [0, 0.238, 0.04], [0, 0.245, 0.11], 0.06, 0.05, { s: [0.86, 1.08, 1] });
  add('neck', [0, 0.262, 0.13], [0, 0.305, 0.18], 0.041, 0.034); add('head', [0, 0.335, 0.2], [0, 0.332, 0.215], 0.041, 0.037, { s: [1.06, 0.92, 1], fur: 0.34 }); add('head', [0, 0.319, 0.237], [0, 0.317, 0.249], 0.0205, 0.016, { s: [1.15, 0.85, 1], fur: 0.25, k: 0.018 }); for (const sg of [1, -1]) add('head', [sg * 0.024, 0.32, 0.222], [sg * 0.02, 0.318, 0.236], 0.018, 0.013, { fur: 0.6, k: 0.02 });
  for (const [s, sg] of [['L', 1], ['R', -1]]) {
    add('ear' + s, [sg * 0.027, 0.357, 0.197], [sg * 0.035, 0.399, 0.19], 0.0175, 0.0035, { s: [1, 1, 0.5], k: 0.012, fur: 0.12, color: c2 });
    add('chest', [sg * 0.03, 0.225, 0.1], [sg * 0.036, 0.18, 0.115], 0.036, 0.026); add('fu' + s, [sg * 0.036, 0.19, 0.113], J['fl' + s][1], 0.0235, 0.0155, { fur: 0.7 }); add('fl' + s, J['fl' + s][1], J['ff' + s][1], 0.0145, 0.0115, { fur: 0.45 }); add('ff' + s, [sg * 0.038, 0.015, 0.108], [sg * 0.038, 0.0125, 0.127], 0.0145, 0.0135, { fur: 0.3, k: 0.014, s: [1.08, 0.9, 1] });
    add('bu' + s, [sg * 0.034, 0.205, -0.15], [sg * 0.042, 0.135, -0.118], 0.044, 0.024, { s: [0.75, 1, 1] }); add('bl' + s, J['bl' + s][1], J['bm' + s][1], 0.0215, 0.0125, { fur: 0.6 }); add('bm' + s, J['bm' + s][1], [sg * 0.042, 0.022, -0.17], 0.0115, 0.0115, { fur: 0.35 }); add('bf' + s, [sg * 0.042, 0.0145, -0.168], [sg * 0.042, 0.012, -0.145], 0.014, 0.0135, { fur: 0.3, k: 0.014, s: [1.08, 0.9, 1] });
  }
  for (let i = 0; i < 6; i++) add('tail' + i, J['tail' + i][1], [0, 0.245 + (i + 1) * 0.004, -0.2 - (i + 1) * 0.048], 0.0165 - i * 0.0006, 0.0158 - i * 0.0006, { k: 0.012, fur: 1.15 });
  const geo = sculpt({ prims: P, bones: sk.list.map(b => b.name), cell: 0.0058, pad: 0.03, blendSkin: 0.011 });
  const mat = furMaterial({ shells: 20, length: 0.013, density: 620, root: 0.5, droop: 0.9, curl: 0.3, sheen: 0.5, sheenColor: '#4a5570', roughness: 0.55 });
  const mesh = new THREE.SkinnedMesh(shellGeometry(geo, 20), mat), shadow = new THREE.SkinnedMesh(geo, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
  const group = new THREE.Group(), inner = new THREE.Group(); group.name = 'cat'; group.add(inner); inner.add(sk.root, mesh, shadow); inner.updateMatrixWorld(true); mesh.bind(sk.skeleton); shadow.bind(sk.skeleton);
  mesh.frustumCulled = shadow.frustumCulled = false; mesh.receiveShadow = true; shadow.castShadow = true; const B = sk.map;
  const iris = canvasTexture(128, 128, g => { const r = g.createRadialGradient(64, 64, 6, 64, 64, 64); r.addColorStop(0, '#d9e46a'); r.addColorStop(0.65, '#a9b52f'); r.addColorStop(1, '#3b4210'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); g.fillStyle = '#050505'; g.beginPath(); g.ellipse(64, 64, 15, 47, 0, 0, 7); g.fill(); });
  const eyeMat = new THREE.MeshPhysicalMaterial({ map: iris, emissive: '#c9d650', emissiveMap: iris, emissiveIntensity: 0.35, roughness: 0.05, clearcoat: 1 }), eyes = [];
  for (const sg of [1, -1]) { const g = new THREE.SphereGeometry(0.0108, 24, 16), uv = g.attributes.uv, p = g.attributes.position; for (let i = 0; i < p.count; i++) uv.setXY(i, 0.5 + p.getX(i) / 0.0185, 0.5 + p.getY(i) / 0.0185); const e = new THREE.Mesh(g, eyeMat); e.position.set(sg * 0.0205, 0.0115, 0.0385).add(new THREE.Vector3(0, 0, 0)); e.rotation.y = sg * 0.38; B.head.add(e); eyes.push(e); }
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.0052, 12, 8).scale(1.2, 0.8, 0.8), new THREE.MeshStandardMaterial({ color: '#2a1a1c', roughness: 0.3 })); nose.position.set(0, -0.0015, 0.0605); B.head.add(nose);
  { const pts = []; for (const sg of [1, -1]) for (let i = 0; i < 5; i++) { const a = [sg * 0.013, -0.009 - i * 0.0015, 0.051], b = [sg * (0.06 + 0.008 * (i % 2)), 0.006 - i * 0.009, 0.045 - i * 0.002], m = a.map((v, j) => (v + b[j]) / 2 + (j === 1 ? 0.004 : 0)); pts.push(...a, ...m, ...m, ...b); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); B.head.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#8d8f96', transparent: true, opacity: 0.45 }))); }

  const st = { mode: 'sit', sit: 1, speed: 0, phase: 0, yaw: 0, target: null, queue: [], fade: 1, fadeTo: 1, space: null, look: null, purr: 0, ly: 0, lp: 0, max: 0.75, onArrive: null };
  const V = new THREE.Vector3(), Q = new THREE.Quaternion(), rot = (n, a, ax = X) => B[n].quaternion.setFromAxisAngle(ax, a);
  return {
    group, state: st, bones: B, mesh,
    /** Coordinates are local to the parent (world or train). */
    walk(points, onArrive) { st.queue = points.map(p => new THREE.Vector3(...p)); st.target = st.queue.shift(); st.mode = 'walk'; st.onArrive = onArrive ?? null; },
    vanish() { st.fadeTo = 0; }, appear() { st.fadeTo = 1; },
    put(parent, x, y, z, yaw = 0) { parent.add(group); group.position.set(x, y, z); st.yaw = yaw; group.rotation.y = yaw; st.mode = 'sit'; st.target = null; st.queue = []; st.sit = 1; },
    update(time, dt) {
      st.fade = damp(st.fade, st.fadeTo, 2.2, dt); if (Math.abs(st.fade - st.fadeTo) < 0.01) st.fade = st.fadeTo;
      const f = st.fade; mat.userData.fur.uFade.value = f; mesh.visible = f > 0.02; shadow.visible = f > 0.35; nose.visible = f > 0.3; const ek = THREE.MathUtils.smoothstep(f, 0.0, 0.12), blink = Math.sin(time * 0.7) > 0.985 || st.purr > 0.3 ? 0.25 : 1; eyes.forEach(e => { e.visible = ek > 0.02; e.scale.set(1, Math.max(0.08, ek * (st.purr > 0.3 ? 0.18 : blink)), 1); }); eyeMat.emissiveIntensity = 0.35 + (1 - f) * 3.5;
      let want = 0;
      if (st.mode === 'walk' && st.target) {
        V.subVectors(st.target, group.position); const dy = V.y; V.y = 0; const d = V.length();
        if (d < 0.05) { group.position.y = st.target.y; st.target = st.queue.shift() ?? null; if (!st.target) { st.mode = 'sit'; st.onArrive?.(); } }
        else { const a = Math.atan2(V.x, V.z); let da = ((a - st.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI; st.yaw += da * Math.min(1, dt * 7); want = Math.abs(da) > 1 ? 0.2 : Math.min(st.max, d * 3 + 0.2); if (Math.abs(dy) > 0.02) { const hop = Math.min(1, dt * 6); group.position.y += dy * hop; } }
      }
      st.speed = damp(st.speed, want, 6, dt); group.position.x += Math.sin(st.yaw) * st.speed * dt; group.position.z += Math.cos(st.yaw) * st.speed * dt; group.rotation.y = st.yaw;
      if (st.face != null && st.mode === 'sit') { const da = ((st.face - st.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI; st.yaw += da * Math.min(1, dt * 3); }
      st.sit = damp(st.sit, st.mode === 'sit' ? 1 : 0, 5, dt); const s = st.sit, w = Math.min(1, st.speed / 0.5) * (1 - s); st.phase += st.speed * dt / 0.3 * Math.PI * 2;
      const ph = st.phase, legF = (n, o) => { const a = Math.sin(ph + o) * 0.42 * w, k = Math.max(0, Math.cos(ph + o)) * 0.75 * w; return [a, k]; };
      // Sitting pitches the body up around the hips; the front legs counter-rotate to stay vertical.
      const pitch = -0.7 * s; rot('root', pitch); B.root.position.copy(B.root.userData.home); B.root.position.y += -0.142 * s + Math.sin(ph * 2) * 0.004 * w; B.root.position.z += -0.005 * s; rot('spine', -0.12 * s + 0.02 * Math.sin(time * 1.9)); rot('chest', 0.14 * s); rot('neck', 0.32 * s);
      for (const [n, o] of [['L', 0], ['R', Math.PI]]) {
        const [a, k] = legF(n, o); rot('fu' + n, -a + 0.7 * s); rot('fl' + n, -k * 0.9 + 0.02 * s); rot('ff' + n, k * 0.9 + a * 0.6);
        const [b, l] = legF(n, o + Math.PI * 0.55); rot('bu' + n, -b - 0.38 * s); rot('bl' + n, l * 0.8 + 1.42 * s); rot('bm' + n, -l * 0.7 - 1.8 * s); rot('bf' + n, 0.15 * l + b * 0.4 + 1.46 * s);
      }
      let ty = Math.sin(time * 0.6) * 0.3, tp = 0; if (st.look) { B.head.getWorldPosition(V); V.subVectors(st.look, V).applyQuaternion(group.getWorldQuaternion(Q).invert()); ty = THREE.MathUtils.clamp(Math.atan2(V.x, V.z), -1.2, 1.2); tp = THREE.MathUtils.clamp(-Math.atan2(V.y, Math.hypot(V.x, V.z)), -0.7, 0.4); }
      st.ly = damp(st.ly, ty, 5, dt); st.lp = damp(st.lp, tp, 5, dt); B.head.quaternion.setFromAxisAngle(X, 0.4 * s + st.lp * 0.9 + 0.12 * st.purr).premultiply(Q.setFromAxisAngle(Y, st.ly));
      for (const [n, o] of [['earL', 0], ['earR', 2]]) rot(n, Math.pow(Math.max(0, Math.sin(time * 0.9 + o)), 40) * 0.5);
      for (let i = 0; i < 6; i++) { const lift = (i === 0 ? 0.75 : 0.16 - i * 0.05) * (1 - s) + (i === 0 ? -0.48 : 0.02) * -1 * s; B['tail' + i].quaternion.setFromAxisAngle(X, i === 0 ? 0.75 * (1 - s) + 0.64 * s : (0.1 + 0.05 * i) * (1 - s)).premultiply(Q.setFromAxisAngle(Y, Math.sin(time * 1.4 - i * 0.7) * (0.1 + 0.05 * i) + s * (i ? 0.34 : 0.2))); }
      st.purr = Math.max(0, st.purr - dt * 0.25);
    },
  };
}
