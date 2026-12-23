import * as THREE from 'three';

/**
 * Organic modelling: a creature is a list of round cones and ellipsoids attached to bones. They are smoothly
 * blended into one distance field and meshed with surface nets, carrying skin weights, colour and fur length.
 */
export function sculpt({ prims, bones, cell = 0.012, pad = 0.06, blendSkin = 0.03 }) {
  const P = prims.map(p => {
    const a = p.a, b = p.b ?? p.a, r1 = p.r, r2 = p.r2 ?? p.r, s = p.s ?? [1, 1, 1];
    const ba = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    return { a, ba, l2: ba[0] ** 2 + ba[1] ** 2 + ba[2] ** 2, r1, r2, s, sm: Math.min(...s), k: p.k ?? 0.03, bone: bones.indexOf(p.bone), color: p.color, fur: p.fur ?? 1, cut: p.cut, q: p.q ? new THREE.Quaternion().setFromEuler(new THREE.Euler(...p.q)).invert() : null, b };
  });
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (const p of P) if (!p.cut) for (const [c, r] of [[p.a, p.r1], [p.b, p.r2]]) for (let i = 0; i < 3; i++) {
    const e = r * (p.q ? Math.max(...p.s) : p.s[i]) + pad; min[i] = Math.min(min[i], c[i] - e); max[i] = Math.max(max[i], c[i] + e);
  }
  const tmp = new THREE.Vector3();
  const dist = (p, x, y, z) => {
    let px = x - p.a[0], py = y - p.a[1], pz = z - p.a[2];
    if (p.q) { tmp.set(px, py, pz).applyQuaternion(p.q); px = tmp.x; py = tmp.y; pz = tmp.z; }
    let t = 0;
    if (p.l2 > 0) { t = (px * p.ba[0] + py * p.ba[1] + pz * p.ba[2]) / p.l2; t = t < 0 ? 0 : t > 1 ? 1 : t; px -= t * p.ba[0]; py -= t * p.ba[1]; pz -= t * p.ba[2]; }
    const r = p.r1 + (p.r2 - p.r1) * t;
    return (Math.hypot(px / p.s[0], py / p.s[1], pz / p.s[2]) - r) * p.sm;
  };
  const field = (x, y, z) => {
    let d = 1e3;
    for (const p of P) {
      const e = dist(p, x, y, z), k = p.k;
      if (p.cut) { const h = Math.max(k - Math.abs(d + e), 0) / k; d = Math.max(d, -e) + h * h * k * 0.25; continue; }
      if (e - d >= k) continue;
      const h = Math.max(k - Math.abs(d - e), 0) / k; d = Math.min(d, e) - h * h * k * 0.25;
    }
    return d;
  };
  const N = [0, 1, 2].map(i => Math.ceil((max[i] - min[i]) / cell) + 1), [nx, ny, nz] = N, F = new Float32Array(nx * ny * nz);
  // Evaluate coarsely first and skip cells far from the surface.
  const Q = 4;
  F.fill(1);
  for (let k = 0; k < nz; k += Q) for (let j = 0; j < ny; j += Q) for (let i = 0; i < nx; i += Q) {
    const c = field(min[0] + (i + Q / 2) * cell, min[1] + (j + Q / 2) * cell, min[2] + (k + Q / 2) * cell), far = Math.abs(c) > cell * Q * 1.8;
    for (let kk = k; kk < Math.min(k + Q, nz); kk++) for (let jj = j; jj < Math.min(j + Q, ny); jj++) for (let ii = i; ii < Math.min(i + Q, nx); ii++)
      F[ii + nx * (jj + ny * kk)] = far ? c : field(min[0] + ii * cell, min[1] + jj * cell, min[2] + kk * cell);
  }
  const id = new Int32Array(nx * ny * nz).fill(-1), pos = [], idx = [];
  const at = (i, j, k) => i + nx * (j + ny * k);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let sx = 0, sy = 0, sz = 0, c = 0;
    const g = (a, b, d) => F[at(i + a, j + b, k + d)];
    for (let e = 0; e < 12; e++) {
      const ax = e >> 2, u = e & 1, w = (e >> 1) & 1;
      const p0 = ax === 0 ? [0, u, w] : ax === 1 ? [u, 0, w] : [u, w, 0], p1 = p0.slice(); p1[ax] = 1;
      const f0 = g(...p0), f1 = g(...p1);
      if ((f0 < 0) !== (f1 < 0)) { const t = f0 / (f0 - f1); sx += p0[0] + (p1[0] - p0[0]) * t; sy += p0[1] + (p1[1] - p0[1]) * t; sz += p0[2] + (p1[2] - p0[2]) * t; c++; }
    }
    if (c) { id[at(i, j, k)] = pos.length / 3; pos.push(min[0] + (i + sx / c) * cell, min[1] + (j + sy / c) * cell, min[2] + (k + sz / c) * cell); }
  }
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const f0 = F[at(i, j, k)] < 0;
    const quad = (f1, a, b, c, d) => { if (f0 === f1 || a < 0 || b < 0 || c < 0 || d < 0) return; f0 ? idx.push(a, b, c, a, c, d) : idx.push(a, c, b, a, d, c); };
    quad(F[at(i + 1, j, k)] < 0, id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)]);
    quad(F[at(i, j + 1, k)] < 0, id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)]);
    quad(F[at(i, j, k + 1)] < 0, id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)]);
  }
  const n = pos.length / 3, nor = new Float32Array(n * 3), col = new Float32Array(n * 3), fur = new Float32Array(n), si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
  const h = cell * 0.7, c = new THREE.Color(), solid = P.filter(p => !p.cut);
  const colors = solid.map(p => { c.set(p.color ?? '#888'); return [c.r, c.g, c.b]; });
  for (let i = 0; i < n; i++) {
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
    const gx = field(x + h, y, z) - field(x - h, y, z), gy = field(x, y + h, z) - field(x, y - h, z), gz = field(x, y, z + h) - field(x, y, z - h), l = Math.hypot(gx, gy, gz) || 1;
    nor.set([gx / l, gy / l, gz / l], i * 3);
    const bw = new Float32Array(bones.length); let s = 0, sc = 0, r = 0, g = 0, b = 0, f = 0;
    const ds = solid.map(p => dist(p, x, y, z)), m = Math.min(...ds);
    solid.forEach((p, q) => {
      const w = Math.exp(-(ds[q] - m) / blendSkin); bw[p.bone] += w; s += w;
      const cw = Math.exp(-(ds[q] - m) / 0.006); sc += cw; r += colors[q][0] * cw; g += colors[q][1] * cw; b += colors[q][2] * cw; f += p.fur * cw;
    });
    col.set([r / sc, g / sc, b / sc], i * 3); fur[i] = f / sc;
    const top = [...bw.keys()].sort((p, q) => bw[q] - bw[p]).slice(0, 4), t = top.reduce((u, q) => u + bw[q], 0);
    top.forEach((q, u) => { si[i * 4 + u] = q; sw[i * 4 + u] = bw[q] / t; });
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.setAttribute('furLen', new THREE.BufferAttribute(fur, 1));
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  geo.setIndex(idx);
  return geo;
}

/** bones: { name: [parent, [x,y,z]] } with absolute rest positions and no rest rotation. */
export function makeSkeleton(def) {
  const map = {};
  for (const [name, [parent, p]] of Object.entries(def)) {
    const b = new THREE.Bone(); b.name = name; b.userData.rest = new THREE.Vector3(...p);
    b.position.copy(b.userData.rest); if (parent) { b.position.sub(map[parent].userData.rest); map[parent].add(b); }
    b.userData.home = b.position.clone();
    map[name] = b;
  }
  const list = Object.values(map); list[0].updateMatrixWorld(true);
  return { map, list, root: list[0], skeleton: new THREE.Skeleton(list) };
}
