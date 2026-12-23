import * as THREE from 'three';
import { asset } from './assets.js';
import { LightProbeGridWebGL } from 'three/addons/lighting/LightProbeGridWebGL.js';

/** Renders fur as a plain coloured skin while light probes and reflections are captured. */
function flattenFur(scene, on) {
  scene.traverse(m => {
    if (!m.userData?.fur && !m.material?.userData?.fur) return;
    const g = m.geometry, u = m.material.userData.fur; if (!u) return;
    if (on) { m.userData.keep ??= [g.instanceCount, u.uShells.value]; g.instanceCount = 1; u.uShells.value = 1; } else if (m.userData.keep) { [g.instanceCount, u.uShells.value] = m.userData.keep; m.userData.keep = null; }
  });
}
export class Baker {
  constructor(renderer, scene, lamps) { Object.assign(this, { renderer, scene, lamps }); this.pmrem = new THREE.PMREMGenerator(renderer); this.cube = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); this.cam = new THREE.CubeCamera(0.05, 1200, this.cube); }
  static grid(x0, y0, z0, x1, y1, z1, nx, ny, nz, priority = 0) { const g = new LightProbeGridWebGL(x1 - x0, y1 - y0, z1 - z0, nx, ny, nz); g.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); g.priority = priority; g.updateBoundingBox(); return g; }
  /** With `follow`, the pooled lamps are re-aimed for every probe, so long halls get all their lamps. */
  async grid(name, grid, { bounces = 2, follow = null, step, far = 120 } = {}) {
    if (!this.live && await this.load(name, grid)) { step?.(1); return; }
    const total = grid.resolution.x * grid.resolution.y * grid.resolution.z, chunk = 40; flattenFur(this.scene, true);
    const orig = grid.getProbePosition; let last = null;
    if (follow) grid.getProbePosition = (...a) => { const p = orig.apply(grid, a); const key = Math.round(p.x / 3); if (key !== last) { last = key; follow(p); for (const s of this.lamps.slots) { s.light.updateMatrixWorld(); s.light.target?.updateMatrixWorld(); } this.renderer.shadowMap.needsUpdate = true; } return p; };
    for (let pass = 0; pass <= bounces; pass++) for (let i = 0; i < total; i += chunk) { grid.bake(this.renderer, this.scene, { cubemapSize: 16, near: 0.04, far, start: i, count: Math.min(chunk, total - i), pass }); step?.((pass * total + i) / (total * (bounces + 1))); await new Promise(r => setTimeout(r)); }
    if (follow) grid.getProbePosition = orig; flattenFur(this.scene, false);
  }
  /** Baked grids are stored as raw half-float texels, see tools/bake.mjs. */
  async load(name, grid) {
    const { x, y, z } = grid.resolution, d = 7 * (z + 2);
    try {
      const r = await fetch(asset(`assets/bake/${name}.bin`)); if (!r.ok) return false; const buf = await r.arrayBuffer(); if (buf.byteLength !== x * y * d * 8) return false;
      const t = new THREE.Data3DTexture(new Uint16Array(buf), x, y, d); t.format = THREE.RGBAFormat; t.type = THREE.HalfFloatType; t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; t.needsUpdate = true; grid.texture = t; return true;
    } catch { return false; }
  }
  read(grid) {
    const gl = this.renderer.getContext(), { x, y, z } = grid.resolution, d = 7 * (z + 2), out = new Uint16Array(x * y * d * 4), fb = gl.createFramebuffer(), tex = this.renderer.properties.get(grid.texture).__webglTexture;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb); for (let i = 0; i < d; i++) { gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, tex, 0, i); gl.readPixels(0, 0, x, y, gl.RGBA, gl.HALF_FLOAT, out, i * x * y * 4); } gl.deleteFramebuffer(fb); this.renderer.resetState(); return out;
  }
  env(pos) { flattenFur(this.scene, true); this.cam.position.copy(pos); this.cam.update(this.renderer, this.scene); flattenFur(this.scene, false); return this.pmrem.fromCubemap(this.cube.texture).texture; }
  static assign(root, env, intensity = 1) { root.traverse(m => { if (!m.material) return; for (const x of [m.material].flat()) if (x.isMeshStandardMaterial) { x.envMap = env; x.envMapIntensity = intensity; } }); }
}
