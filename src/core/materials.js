import * as THREE from 'three';
import { asset } from './assets.js';

// ---- global shader patches ----------------------------------------------------------------------
// 1. Inside a baked light-probe volume, ambient diffuse comes from the probes only.
const C = THREE.ShaderChunk;
C.lights_fragment_maps = C.lights_fragment_maps.replace(
  'irradiance += getIBLIrradiance( geometryNormal );',
  `#if NUM_LIGHT_PROBE_GRIDS > 0
     if ( probeGrid == - 1 )
   #endif
   irradiance += getIBLIrradiance( geometryNormal );`);
// 2. Parallax-corrected reflections: rooms reflect as boxes, not as infinitely distant panoramas.
C.envmap_physical_pars_fragment = C.envmap_physical_pars_fragment.replace(
  '#ifdef USE_ENVMAP\n',
  `#ifdef BOX_PROJECTION
     uniform vec3 boxMin; uniform vec3 boxMax; uniform vec3 boxCenter; varying vec3 vBoxPos;
     vec3 boxProject( vec3 r ) {
       vec3 a = ( boxMax - vBoxPos ) / r, b = ( boxMin - vBoxPos ) / r, m = max( a, b );
       return vBoxPos + r * max( min( min( m.x, m.y ), m.z ), 0.0 ) - boxCenter;
     }
   #endif
   #ifdef USE_ENVMAP\n`,
).replace(
  'vec4 envMapColor = textureLod( envMap, envMapRotation * reflectVec, roughnessToMip( roughness ) );',
  `#ifdef BOX_PROJECTION
     reflectVec = normalize( boxProject( reflectVec ) );
   #endif
   vec4 envMapColor = textureLod( envMap, envMapRotation * reflectVec, roughnessToMip( roughness ) );`);

export function boxProjected(material, box, center) {
  material.defines = { ...material.defines, BOX_PROJECTION: '' };
  const prev = material.onBeforeCompile;
  material.onBeforeCompile = (s, r) => {
    prev?.call(material, s, r);
    s.uniforms.boxMin = { value: box.min }; s.uniforms.boxMax = { value: box.max }; s.uniforms.boxCenter = { value: center };
    s.vertexShader = 'varying vec3 vBoxPos;\n' + s.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\n vBoxPos = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;');
  };
  material.customProgramCacheKey = () => 'box' + (material.userData.key ?? '');
  return material;
}

// ---- textures -----------------------------------------------------------------------------------
const loader = new THREE.TextureLoader();
const cache = new Map();
export const pending = [];
function scan(id, map, size) {
  const key = `${id}_${map}_${size}`;
  if (cache.has(key)) return cache.get(key);
  let done; pending.push(new Promise(r => { done = r; }));
  const t = loader.load(asset(`assets/tex/${id}_${map}.webp`), done, undefined, done);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.setScalar(1 / size);
  t.anisotropy = 12;
  if (map === 'diff') t.colorSpace = THREE.SRGBColorSpace;
  cache.set(key, t);
  return t;
}
/** Photo-scanned PBR material. `size` is the width in metres covered by one texture tile. */
export function scanned(id, { size = 2, color = 0xffffff, rough = 1, metal = 0, normal = 1, ao = 1, ...rest } = {}) {
  const arm = scan(id, 'arm', size), nor = scan(id, 'nor', size);
  return new THREE.MeshStandardMaterial({
    map: scan(id, 'diff', size), normalMap: nor, normalScale: new THREE.Vector2(normal, normal),
    roughnessMap: arm, aoMap: arm, aoMapIntensity: ao, color, roughness: rough, metalness: metal, ...rest,
  });
}
export const plain = (color, rough = 0.6, metal = 0, rest = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...rest });
export const glow = (color, intensity = 1) =>
  new THREE.MeshStandardMaterial({ color: 0x000000, emissive: color, emissiveIntensity: intensity, roughness: 1 });
export const glass = (color = 0xbfd0d0, opacity = 0.12) =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.04, metalness: 0, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide });

export function canvasTexture(w, h, draw, { srgb = true, repeat = false } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 12;
  return t;
}

// ---- seeded noise for procedural maps -----------------------------------------------------------
export function rng(seed = 1) { let s = seed >>> 0; return () => ((s = Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x9e3779b9 | 0, (s ^ (s >>> 12)) >>> 0) / 4294967296); }
export function noise2D(seed = 1) {
  const r = rng(seed), g = new Float32Array(65536); for (let i = 0; i < 65536; i++) g[i] = r();
  const at = (x, y) => g[((y & 255) << 8) | (x & 255)];
  const n = (x, y) => {
    const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
    return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b;
  };
  return (x, y, oct = 5) => { let s = 0, a = 0.5; for (let o = 0; o < oct; o++) { s += a * n(x, y); x = x * 2 + 17.3; y = y * 2 + 9.1; a *= 0.5; } return s; };
}

/** Polished black and white marble checker: 4x4 tiles, each with its own veins and slightly uneven gloss. */
export function checkerMaterial(tile = 0.3) {
  const N = 4, S = 1024, T = S / N, f = noise2D(7), r = rng(5);
  const img = new ImageData(S, S), rough = new ImageData(S, S), bump = new Float32Array(S * S);
  const tiles = Array.from({ length: N * N }, () => ({ ox: r() * 200, oy: r() * 200, v: r(), tx: (r() - 0.5) * 0.012, ty: (r() - 0.5) * 0.012 }));
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = Math.floor(x / T), j = Math.floor(y / T), t = tiles[j * N + i], u = x % T, v = y % T;
    const edge = Math.min(u, v, T - 1 - u, T - 1 - v), white = (i + j) % 2 === 0;
    const wx = x / 60 + t.ox, wy = y / 60 + t.oy, q = f(wx, wy) * 4;
    const vein = Math.pow(1 - Math.abs(Math.sin((wx + wy * 0.6 + q) * 1.3)), 9), cloud = f(wx * 0.7 + 30, wy * 0.7);
    let c = white ? [226 - vein * 74 - cloud * 26, 219 - vein * 76 - cloud * 27, 203 - vein * 72 - cloud * 28] : [15 + vein * 62 + cloud * 7, 14 + vein * 58 + cloud * 7, 17 + vein * 56 + cloud * 7];
    const scuff = f(x / 22, y / 90 + 4);
    let ro = 0.09 + scuff * 0.16 + t.v * 0.05 + (white ? 0.04 : 0);
    let h = u * t.tx + v * t.ty;
    if (edge < 2) { c = [52, 46, 40]; ro = 0.85; h -= 1.6; } else if (edge < 6) h -= Math.pow((6 - edge) / 4, 2) * 0.8;
    const k = (y * S + x) * 4;
    img.data[k] = c[0]; img.data[k + 1] = c[1]; img.data[k + 2] = c[2]; img.data[k + 3] = 255;
    rough.data[k] = 255; rough.data[k + 1] = ro * 255; rough.data[k + 2] = 0; rough.data[k + 3] = 255; bump[y * S + x] = h;
  }
  const tex = (d, srgb) => { const t = canvasTexture(S, S, g => g.putImageData(d, 0, 0), { srgb, repeat: true }); t.repeat.setScalar(1 / (tile * N)); return t; };
  return new THREE.MeshStandardMaterial({
    map: tex(img, true), roughnessMap: tex(rough, false), normalMap: tex(normalsFrom(bump, S, S, 1.2), false),
    roughness: 1, metalness: 0,
  });
}
export function normalsFrom(h, w, hgt, k) {
  const out = new ImageData(w, hgt);
  for (let y = 0; y < hgt; y++) for (let x = 0; x < w; x++) {
    const at = (a, b) => h[((b + hgt) % hgt) * w + (a + w) % w];
    const dx = (at(x - 1, y) - at(x + 1, y)) * k, dy = (at(x, y + 1) - at(x, y - 1)) * k, l = Math.hypot(dx, dy, 1), i = (y * w + x) * 4;
    out.data[i] = (dx / l * 0.5 + 0.5) * 255; out.data[i + 1] = (dy / l * 0.5 + 0.5) * 255; out.data[i + 2] = (1 / l * 0.5 + 0.5) * 255; out.data[i + 3] = 255;
  }
  return out;
}
/** Glazed ceramic wall tiles in a running or straight bond. */
export function glazedTiles({ hue = [70, 128, 118], w = 0.15, h = 0.075, cols = 8, rows = 16, bond = true, seed = 3, vary = 0.2 } = {}) {
  const W = 1024, H = Math.round(W * (rows * h) / (cols * w)), tw = W / cols, th = H / rows, f = noise2D(seed), r = rng(seed);
  const rnd = Array.from({ length: cols * rows }, () => [r(), r(), r()]);
  const img = new ImageData(W, H), ro = new ImageData(W, H), b = new Float32Array(W * H);
  for (let y = 0; y < H; y++) {
    const j = Math.floor(y / th), v = y - j * th, off = bond && j % 2 ? tw / 2 : 0;
    for (let x = 0; x < W; x++) {
      const xx = (x + off) % W, i = Math.floor(xx / tw), u = xx - i * tw, t = rnd[(j % rows) * cols + i % cols];
      const e = Math.min(u, tw - 1 - u, v, th - 1 - v), k = (y * W + x) * 4;
      const n = f(x / 40, y / 40), m = 1 - vary / 2 + t[0] * vary + (n - 0.5) * 0.18, grout = e < 2.2;
      for (let c = 0; c < 3; c++) img.data[k + c] = grout ? [112, 106, 94][c] * (0.7 + n * 0.5) : Math.min(255, hue[c] * m);
      img.data[k + 3] = ro.data[k + 3] = ro.data[k] = 255; ro.data[k + 1] = grout ? 230 : 26 + n * 50;
      b[y * W + x] = (grout ? -2.5 : 0) - Math.pow(Math.max(0, (8 - e) / 8), 2) * 1.6 + u * (t[1] - 0.5) * 0.02 + v * (t[2] - 0.5) * 0.03 + n * 1.2;
    }
  }
  const tex = (d, srgb) => { const t = canvasTexture(W, H, g => g.putImageData(d, 0, 0), { srgb, repeat: true }); t.repeat.set(1 / (cols * w), 1 / (rows * h)); return t; };
  return new THREE.MeshStandardMaterial({ map: tex(img, true), roughnessMap: tex(ro, false), normalMap: tex(normalsFrom(b, W, H, 0.7), false), roughness: 1 });
}
