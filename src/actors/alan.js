import * as THREE from 'three';
import { loadGLB } from '../core/assets.js';
import { leg, stride } from './gait.js';

const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
const q = (axis, a) => new THREE.Quaternion().setFromAxisAngle(axis, a);
const GLASS = 0.027; // from the eyeball's centre to the lens
const damp = (a, b, l, dt) => THREE.MathUtils.lerp(a, b, 1 - Math.exp(-l * dt));

export const createAlan = () => createPerson('alan');

/** A skinned body with fully procedural animation. Every bone rests with identity rotation, facing +Z. */
export async function createPerson(who) {
  const alan = who === 'alan', { scene } = await loadGLB(who), group = new THREE.Group(), inner = new THREE.Group(); group.name = who; group.add(inner); inner.add(scene);
  const B = {}, meshes = []; scene.traverse(o => { if (o.isBone) B[o.name.replace(/[.\-]/g, '')] = o; if (o.isMesh) meshes.push(o); });
  for (const m of meshes) {
    const mat = m.material, n = mat.name; m.frustumCulled = false; m.castShadow = !/brows|lashes|eyes/.test(n); m.receiveShadow = true;
    if (n === 'skin') m.material = new THREE.MeshPhysicalMaterial({ map: mat.map, roughness: 0.52, sheen: 0.35, sheenRoughness: 0.5, sheenColor: '#ff9a7a', specularIntensity: 0.6 });
    if (n === 'hair') { m.material = new THREE.MeshPhysicalMaterial({ map: mat.map, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.42, anisotropy: 0.75, anisotropyRotation: Math.PI / 2, sheen: 0.2, sheenColor: alan ? '#c99a66' : '#b48cff', sheenRoughness: 0.4 }); m.renderOrder = 1; }
    if (n === 'shirt' || n === 'trousers') mat.normalScale.set(1.3, 1.3);
    if (n === 'sweater') m.material = new THREE.MeshPhysicalMaterial({ map: mat.map, normalMap: mat.normalMap, roughness: 0.95, sheen: 0.45, sheenColor: '#9fc9a8', sheenRoughness: 0.6, side: THREE.DoubleSide });
    if (n === 'coat' || n === 'skirt' || n === 'scarf') m.material = new THREE.MeshPhysicalMaterial({ map: mat.map, normalMap: mat.normalMap, roughness: 0.95, sheen: n === 'scarf' ? (alan ? 0.12 : 0.4) : 0.3, sheenRoughness: 0.7, sheenColor: n === 'scarf' ? (alan ? '#ffffff' : '#ffb080') : '#8a88a0', side: THREE.DoubleSide, alphaTest: n === 'scarf' ? 0.4 : 0 });
    m.userData.part = n;
    if (n === 'eyes') { mat.alphaTest = 0.3; mat.roughness = 0.06; }
    if (/brows|lashes/.test(n)) { mat.depthWrite = false; m.renderOrder = 2; }
  }
  const rest = {}; for (const [k, b] of Object.entries(B)) rest[k] = b.position.clone();
  inner.updateMatrixWorld(true);
  const wp = n => B[n].getWorldPosition(new THREE.Vector3());
  const arm = {}; for (const s of ['L', 'R']) {
    const a = wp('upperarm01' + s), b = wp('lowerarm01' + s), c = wp('wrist' + s), d1 = b.clone().sub(a).normalize(), d2 = c.clone().sub(b).normalize();
    // Rotation that brings the arm from the modelling pose to hanging straight down.
    const down = new THREE.Vector3(s === 'L' ? 0.13 : -0.13, -1, 0.02).normalize(), hang = new THREE.Quaternion().setFromUnitVectors(d1, down), inv = hang.clone().invert();
    const straight = new THREE.Quaternion().setFromUnitVectors(d2.clone().applyQuaternion(hang), down.clone().add(new THREE.Vector3(0, 0, 0.12)).normalize());
    arm[s] = { hang, inv, fix: inv.clone().multiply(straight).multiply(hang) };
  }
  if (alan) { // Round, dark-rimmed glasses.
    const g = new THREE.Group(), rim = new THREE.MeshPhysicalMaterial({ color: '#10161a', roughness: 0.25, clearcoat: 1 }), lens = new THREE.MeshPhysicalMaterial({ color: '#dfe8ee', roughness: 0.03, transparent: true, opacity: 0.07, depthWrite: false }), l = wp('eyeL'), r = wp('eyeR'), h = wp('head'), R = 0.0222, cy = (l.y + r.y) / 2 - 0.005, cz = l.z + GLASS;
    const put = (geo, mat) => { const m = new THREE.Mesh(geo, mat); m.castShadow = mat === rim; m.renderOrder = 3; m.userData.part = 'glasses'; g.add(m); meshes.push(m); return m; }, tube = pts => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), 24, 0.0014, 8);
    for (const e of [l, r]) { const s = Math.sign(e.x), x = e.x + s * 0.001; put(new THREE.TorusGeometry(R, 0.0017, 10, 48).scale(1.04, 0.96, 1), rim).position.set(x, cy, cz); put(new THREE.CircleGeometry(R, 40), lens).position.set(x, cy, cz); put(tube([[x + s * R * 1.03, cy + 0.006, cz], [x + s * (R + 0.007), cy + 0.007, cz - 0.006], [x + s * (R + 0.012), cy + 0.006, cz - 0.05], [x + s * (R + 0.012), cy - 0.002, cz - 0.1]]), rim); }
    const w = Math.abs(l.x) + 0.001 - R * 1.02; put(tube([[-w, cy + 0.003, cz], [0, cy + 0.007, cz + 0.002], [w, cy + 0.003, cz]]), rim); g.position.copy(h).negate(); B.head.add(g);
  }
  const L1 = wp('upperleg01L').distanceTo(wp('lowerleg01L')), L2 = wp('lowerleg01L').distanceTo(wp('footL')), hipY = wp('upperleg01L').y, ankle = wp('footL').y, rootY = rest.root.y;

  // The model stands with its legs apart; these turn thigh and shin to hang straight down from the hip.
  const hang = {}, down = new THREE.Vector3(0, -1, 0); for (const s of ['L', 'R']) { const a = wp('upperleg01' + s), b = wp('lowerleg01' + s), c = wp('foot' + s); hang[s] = { hip: a.clone().sub(wp('root')), thigh: new THREE.Quaternion().setFromUnitVectors(b.clone().sub(a).normalize(), down), shin: new THREE.Quaternion().setFromUnitVectors(c.clone().sub(b).normalize(), down), d1: b.clone().sub(a), d2: c.clone().sub(b) }; }
  const pose = {}, cur = {}; const names = ['root', 'spine05', 'spine04', 'spine03', 'spine02', 'spine01', 'neck01', 'neck02', 'head', ...['L', 'R'].flatMap(s => ['upperleg01', 'lowerleg01', 'foot', 'clavicle', 'upperarm01', 'lowerarm01', 'wrist', ...[1, 2, 3, 4, 5].flatMap(f => [1, 2, 3].map(j => `finger${f}${j}`))].map(n => n + s))].filter(n => B[n]);
  for (const n of names) { pose[n] = new THREE.Quaternion(); cur[n] = new THREE.Quaternion(); }
  const st = { mode: 'stand', phase: 0, speed: 0, look: null, lookYaw: 0, lookPitch: 0, blink: 0, nextBlink: 2, eyes: 1, pelvis: 0, lean: 0, wonder: 0, wave: 0, dy: 0 };
  const T = new THREE.Quaternion(), V = new THREE.Vector3();
  const setArm = (s, swing, out, bend, roll = 0) => {
    const a = arm[s], sg = s === 'L' ? 1 : -1; pose['upperarm01' + s].copy(q(X, -swing)).multiply(T.setFromAxisAngle(Z, sg * out)).multiply(a.hang);
    pose['lowerarm01' + s].copy(a.inv).multiply(q(X, -bend)).multiply(q(Y, sg * roll)).multiply(a.hang).multiply(a.fix);
  };
  /** Places a leg by the directions of thigh, shin and foot in the body's own space, whatever the pelvis does. inward brings the feet under the body. */
  const setLeg = (s, thigh, shin, foot, inward = 0) => {
    const h = hang[s], tilt = q(Z, (s === 'L' ? -1 : 1) * inward), a = thigh.clone().multiply(tilt).multiply(h.thigh), b = shin.clone().multiply(tilt).multiply(h.shin);
    pose['upperleg01' + s].copy(pose.root).invert().multiply(a); pose['lowerleg01' + s].copy(a).invert().multiply(b); pose['foot' + s].copy(b).invert().multiply(foot);
  };
  /** Height of the lowest point of both soles below the root bone, as posed right now. */
  const lowest = () => { let y = 0; for (const s of ['L', 'R']) { const h = hang[s], Q = B.root.quaternion.clone(); let v = h.hip.clone().applyQuaternion(Q).y; v += V.copy(h.d1).applyQuaternion(Q.multiply(B['upperleg01' + s].quaternion)).y; v += V.copy(h.d2).applyQuaternion(Q.multiply(B['lowerleg01' + s].quaternion)).y; Q.multiply(B['foot' + s].quaternion); for (const z of [-0.055, 0.135]) y = Math.min(y, v + V.set(0, -ankle, z).applyQuaternion(Q).y); } return y; };
  const curl = (s, k) => { for (let f = 2; f <= 5; f++) for (let j = 1; j <= 3; j++) { const n = `finger${f}${j}${s}`; if (pose[n]) { const sg = s === 'L' ? -1 : 1; pose[n].setFromAxisAngle(V.set(0.25, 0, sg).normalize(), k * (0.8 + f * 0.06)); } } };

  let shown = true, dressed = true; const show = () => meshes.forEach(m => { m.visible = shown && (dressed ? m.userData.part !== 'shirt' : !/sweater|scarf|glasses/.test(m.userData.part)); }); show();
  const api = {
    group, inner, bones: B, state: st, meshes,
    headWorld: v => B.head.getWorldPosition(v).add(V.set(0, 0.09, 0)),
    setVisible(v) { shown = v; show(); },
    /** With his sweater, scarf and glasses on, or in the shirt he sleeps in. */
    dress(on) { dressed = on; show(); },
    update(time, dt) {
      const m = st.mode, sp = st.speed, k = Math.min(1, sp / 1.3), run = THREE.MathUtils.clamp((sp - 1.6) / 1.4, 0, 1), br = Math.sin(time * 1.55);
      const amp = Math.min(1.12, Math.sqrt(sp / 1.25)) * (alan ? 1 : 0.94); if (sp > 0.02) st.phase += sp * dt / stride(L1, L2, amp, run) * Math.PI * 2;
      for (const n of names) pose[n].identity();
      let px = 0;
      if (m === 'stand') {
        const c = Math.cos(st.phase), mid = Math.cos(st.phase - 1.9);
        pose.root.copy(q(Y, -c * 0.075 * k)).multiply(q(Z, mid * 0.05 * k)).multiply(q(X, 0.04 * run)); px = mid * 0.016 * k;
        for (const [s, o] of [['L', 0], ['R', 0.5]]) {
          const g = leg(st.phase / (Math.PI * 2) + o, amp, run, st['leg' + s] ??= {}), hip = g.hip + 0.02, knee = g.knee + 0.04, shin = knee - hip;
          setLeg(s, q(X, -hip), q(X, shin), q(X, shin - g.ankle - 0.02 * (1 - k)), 0.012 + 0.036 * k);
          const w = -Math.cos(st.phase + o * Math.PI * 2); // each arm swings with the opposite leg
          setArm(s, w * (0.34 + 0.16 * run) * k + 0.03 + 0.015 * br, 0.03 + 0.02 * k, 0.16 + k * 0.12 + run * 0.95 + 0.16 * k * Math.max(0, w), -0.15); curl(s, 0.28 + 0.2 * run);
        }
        pose.spine03.copy(q(Y, c * 0.13 * k)).multiply(q(Z, -mid * 0.035 * k)).multiply(q(X, 0.03 + 0.07 * run + 0.012 * br - st.wonder * 0.07)); pose.spine01.copy(q(X, 0.05 - st.wonder * 0.05)); pose.neck01.copy(q(X, 0.03 - 0.06 * run)).multiply(q(Y, -c * 0.05 * k));
        if (st.wave > 0.01) { const v = st.wave; setArm('R', 0.03 + 0.22 * v, 0.03 + 0.8 * v, 0.16 + 1.9 * v, 0); pose.wristR.copy(q(Z, Math.sin(time * 6) * 0.3 * v)); curl('R', 0.28 - 0.22 * v); }
        if (st.wonder > 0.01) for (const s of ['L', 'R']) { setArm(s, 0.05 * st.wonder, 0.06 * st.wonder, 0.16 + 0.22 * st.wonder); curl(s, 0.28 - 0.18 * st.wonder); }
      } else if (m === 'sit') {
        for (const s of ['L', 'R']) { const sg = s === 'L' ? 1 : -1; const yaw = q(Y, sg * 0.07); setLeg(s, yaw.clone().multiply(q(X, -1.5)), yaw.clone().multiply(q(X, -0.06)), yaw); setArm(s, 0.36, 0.05, 0.62, -0.5); curl(s, 0.22); }
        if (st.pet) { setArm('L', 0.55 + 0.12 * Math.sin(time * 2.6), 0.55, 0.5, 0.2); curl('L', 0.12); }
        pose.spine05.copy(q(X, -0.12)); pose.spine03.copy(q(X, 0.1 + 0.012 * br)); pose.neck01.copy(q(X, 0.06));
      } else if (m === 'lie') {
        for (const s of ['L', 'R']) { setArm(s, 0.0, -0.02, 0.04, 0); curl(s, 0.35); setLeg(s, q(X, -0.03), q(X, 0.02), q(X, 0.75)); }
        pose.spine02.copy(q(X, 0.02 + 0.014 * br)); pose.neck01.copy(q(X, 0.22));
      }
      // Head and eyes follow what Alan is curious about.
      let ty = 0, tp = 0;
      if (st.look && m !== 'lie') { B.head.getWorldPosition(V); const d = V.subVectors(st.look, V).applyQuaternion(group.getWorldQuaternion(T).invert()); ty = Math.atan2(d.x, d.z); tp = -Math.atan2(d.y - 0.05, Math.hypot(d.x, d.z)); if (Math.abs(ty) > 2.2) ty = tp = 0; ty = THREE.MathUtils.clamp(ty, -0.9, 0.9); tp = THREE.MathUtils.clamp(tp, -0.55, 0.5); }
      else if (m !== 'lie') { ty = Math.sin(time * 0.31) * 0.14; tp = Math.sin(time * 0.23) * 0.05; }
      st.lookYaw = damp(st.lookYaw, ty, 4, dt); st.lookPitch = damp(st.lookPitch, tp, 4, dt);
      pose.neck01.multiply(T.setFromAxisAngle(Y, st.lookYaw * 0.35)); pose.head.copy(q(Y, st.lookYaw * 0.5)).multiply(q(X, st.lookPitch * 0.8 - 0.04)); if (pose.spine01) pose.spine01.multiply(T.setFromAxisAngle(Y, st.lookYaw * 0.15));
      const rate = 1 - Math.exp(-(m === 'stand' ? 14 : 6) * dt);
      const quick = 1 - Math.exp(-(m === 'stand' ? THREE.MathUtils.lerp(14, 60, k) : 6) * dt); // a stride must not be smoothed away
      for (const n of names) B[n].quaternion.copy(cur[n].slerp(pose[n], dt > 0.5 ? 1 : /root|leg|foot|spine/.test(n) ? quick : rate));
      st.dy = damp(st.dy, m === 'stand' ? rootY + lowest() : 0, m === 'stand' ? 45 : 14, dt); B.root.position.set(rest.root.x + px, rootY - st.dy, rest.root.z);
      // Blinking; st.eyes = 0 keeps them shut.
      st.nextBlink -= dt; if (st.nextBlink < 0) { st.blink = 1; st.nextBlink = 1.8 + Math.random() * 4; } st.blink = Math.max(0, st.blink - dt * 7);
      const shut = Math.max(1 - st.eyes, Math.sin(Math.min(1, st.blink) * Math.PI));
      for (const s of ['L', 'R']) { if (B['orbicularis03' + s]) B['orbicularis03' + s].quaternion.setFromAxisAngle(X, shut * 0.5); if (B['orbicularis04' + s]) B['orbicularis04' + s].quaternion.setFromAxisAngle(X, -shut * 0.12); const e = B['eye' + s]; if (e) e.quaternion.setFromEuler(new THREE.Euler(st.lookPitch * 0.35, THREE.MathUtils.clamp(st.lookYaw * 0.3 + Math.sin(Math.floor(time * 0.9) * 7.1) * 0.06, -0.4, 0.4), 0)); }
    },
    seatHeight: hipY - 0.075,
  };
  return api;
}
