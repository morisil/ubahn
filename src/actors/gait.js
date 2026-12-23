// Human walking and jogging: joint angles in degrees over one cycle in steps of 10 %, from heel strike to heel strike
// (after published gait-laboratory averages). Hip and knee: flexion is positive; ankle: toes up is positive.
const WALKING = { hip: [28, 25, 16, 6, -3, -10, -4, 13, 26, 31], knee: [4, 16, 17, 10, 6, 12, 37, 61, 52, 18], ankle: [0, -5, 2, 6, 9, 4, -15, -9, 0, 1] };
const JOGGING = { hip: [36, 33, 20, 4, -7, -2, 16, 34, 45, 43], knee: [16, 34, 40, 34, 22, 26, 62, 88, 74, 34], ankle: [4, 12, 20, 12, -8, -14, -6, 0, 4, 5] };
const D = Math.PI / 180;
const at = (c, u) => { u = (u - Math.floor(u)) * 10; const i = Math.floor(u), f = u - i, [a, b, d, e] = [c[(i + 9) % 10], c[i], c[(i + 1) % 10], c[(i + 2) % 10]]; return 0.5 * (2 * b + (d - a) * f + (2 * a - 5 * b + 4 * d - e) * f * f + (3 * b - a - 3 * d + e) * f * f * f); };

/** Angles of one leg in radians at the fraction u of its cycle; amp scales the step, run blends to jogging. */
export function leg(u, amp, run, out = {}) {
  for (const j of ['hip', 'knee', 'ankle']) out[j] = (at(WALKING[j], u) * (1 - run) + at(JOGGING[j], u) * run) * D * amp;
  return out;
}
/** How far the body travels in one cycle, measured where the standing foot touches the ground, so that feet do not slide. */
export function stride(L1, L2, amp, run) {
  const ground = u => { const l = leg(u, amp, run), shin = l.knee - l.hip, foot = shin - l.ankle, y = z => -0.07 * Math.cos(foot) - z * Math.sin(foot), z = y(-0.055) < y(0.135) ? -0.055 : 0.135; return [shin, z, foot, l.hip]; };
  let d = 0; const n = 12, a = 0.06, b = 0.48; // sums the movement of whichever point of the sole is down
  for (let i = 0; i < n; i++) { const p = ground(a + (b - a) * i / n), q = ground(a + (b - a) * (i + 1) / n), z = ([shin, , foot, hip], c) => L1 * Math.sin(hip) - L2 * Math.sin(shin) + c * Math.cos(foot) - 0.07 * Math.sin(foot); d += z(p, p[1]) - z(q, p[1]); }
  return Math.max(0.25, d / (b - a));
}
