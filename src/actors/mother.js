import * as THREE from 'three';
import { createPerson } from './alan.js';

const damp = (a, b, l, dt) => THREE.MathUtils.lerp(a, b, 1 - Math.exp(-l * dt));
const NEAR = 1.15; // how far behind Alan she walks

/** Alan's mother. She waits, waves, and then walks where Alan has walked, so nothing is ever in her way. */
export async function createMother() {
  const body = await createPerson('mother'), { group, state } = body, pos = new THREE.Vector3(), head = new THREE.Vector3();
  let trail = [], yaw = 0, speed = 0, y = 0, met = false, since = 0;
  const turn = (a, dt, l = 7) => { const d = ((a - yaw + Math.PI * 3) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI; yaw += d * (1 - Math.exp(-l * dt)); return Math.abs(d); };
  const me = {
    ...body, pos, mode: 'away', greeted: false,
    hide() { me.mode = 'away'; group.visible = false; trail = []; },
    place(x, h, z, a, mode = 'wait') { pos.set(x, h, z); y = h; yaw = a; speed = 0; trail = []; met = me.greeted = false; since = 0; me.mode = mode; Object.assign(state, { mode: 'stand', speed: 0, wave: 0, look: null, eyes: 1 }); group.visible = true; },
    /** Joins Alan's way at the point closest to her. */
    follow() { if (me.mode !== 'wait') return; me.mode = 'follow'; let b = 0, d = 1e9; trail.forEach((p, i) => { const e = Math.hypot(p.x - pos.x, p.z - pos.z); if (e <= d) { d = e; b = i; } }); trail = trail.slice(b); },
    /** Sits down next to Alan, walking round the end of the bench if she comes from behind it. */
    sit(b, a) { if (me.mode !== 'follow') return; const x = b.x + 0.75, front = b.z - 0.62; trail = pos.z > b.z + 0.3 ? [{ x: b.x + 2.3, z: b.z + 0.9 }, { x: b.x + 2.3, z: front }] : []; trail.push({ x, z: front }); me.mode = 'bench'; me.seat = { x, z: b.z, a }; },
    update(time, dt, p, alanHead, floorY, free) {
      if (me.mode === 'away') return;
      const d = Math.hypot(p.pos.x - pos.x, p.pos.z - pos.z); body.headWorld(head); state.look = d < 14 ? alanHead : null;
      if (me.mode !== 'bench' && me.mode !== 'seated' && !p.onTrain) { const l = trail.at(-1); if (!l || Math.hypot(l.x - p.pos.x, l.z - p.pos.z) > 0.15) trail.push({ x: p.pos.x, z: p.pos.z }); }
      let want = 0;
      if (me.mode === 'wait') {
        since += dt; if (!p.onTrain && d < 3.5) met = true; if (!me.greeted) state.wave = damp(state.wave, d > 1.7 && d < 16 && since % 6.5 < 3 ? 1 : 0, 5, dt); if (d < 14) turn(Math.atan2(p.pos.x - pos.x, p.pos.z - pos.z), dt, 3);
        if (!p.onTrain && !me.greeted && (p.pos.x > 2533 || (met && d > 5))) me.follow(); // walking past is fine, she just comes along
      } else if (me.mode !== 'seated') {
        state.wave = damp(state.wave, 0, 5, dt); let left = 0, a = pos; for (const q of trail) { left += Math.hypot(q.x - a.x, q.z - a.z); a = q; }
        const gap = me.mode === 'bench' ? -0.4 : NEAR; want = left > gap + (speed > 0.1 ? 0 : 0.35) ? Math.min(3.4, 0.5 + (left - gap) * 1.6) : 0; if (me.mode === 'bench') want = Math.min(want, 1.6);
      }
      speed = damp(speed, want, 7, dt); let step = want ? speed * dt : 0, real = 0, tx = 0, tz = 0;
      while (step > 1e-6 && trail.length) { const q = trail[0], dx = q.x - pos.x, dz = q.z - pos.z, e = Math.hypot(dx, dz); if (e <= step) { pos.x = q.x; pos.z = q.z; step -= e; real += e; trail.shift(); } else { pos.x += dx / e * step; pos.z += dz / e * step; real += step; tx = dx; tz = dz; step = 0; } }
      if (tx || tz) turn(Math.atan2(tx, tz), dt); else if (me.mode === 'follow' && !want && d > 0.3 && Math.abs(state.lookYaw) > 0.7) turn(Math.atan2(p.pos.x - pos.x, p.pos.z - pos.z), dt, 2.5);
      if (me.mode === 'follow' && !want && !p.seat && d < 0.55 && d > 0.01) { const k = 1.2 * dt / d, nx = pos.x + (pos.x - p.pos.x) * k, nz = pos.z + (pos.z - p.pos.z) * k; if (free(nx, nz)) { real += Math.hypot(nx - pos.x, nz - pos.z); pos.x = nx; pos.z = nz; } } // room for Alan to step back
      if (me.mode === 'bench' && !trail.length) { me.mode = 'seated'; state.mode = 'sit'; }
      state.speed = damp(state.speed, dt > 0 ? real / dt : 0, 10, dt); y = damp(y, floorY ? floorY(pos.x, pos.z) : 0, 14, dt); pos.y = y;
      if (me.mode === 'seated') { turn(me.seat.a, dt, 5); pos.x = damp(pos.x, me.seat.x, 4, dt); pos.z = damp(pos.z, me.seat.z, 4, dt); me.down = damp(me.down ?? 0, 0.47 - body.seatHeight, 5, dt); } else me.down = 0;
      group.position.set(pos.x, pos.y + me.down, pos.z); group.rotation.set(0, yaw, 0); body.update(time, dt);
    },
  };
  me.hide(); return me;
}
