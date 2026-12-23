import * as THREE from 'three';

/**
 * A fixed pool of real-time lights that hops between lamps nearest to the player. The number of lights in the scene
 * never changes, so shaders never recompile during play.
 */
export class LightPool {
  constructor(scene, { points = 5, spots = 2 } = {}) {
    this.anchors = []; this.slots = [];
    const add = (light, spot) => { scene.add(light); if (light.target) scene.add(light.target); this.slots.push({ light, spot, anchor: null, k: 0 }); };
    for (let i = 0; i < spots; i++) {
      const l = new THREE.SpotLight(0xffffff, 0, 8, 1.15, 0.7, 1.2);
      l.castShadow = true; l.shadow.mapSize.set(1024, 1024); l.shadow.bias = -0.0008; l.shadow.normalBias = 0.02; l.shadow.camera.near = 0.08; l.shadow.radius = 5;
      add(l, true);
    }
    for (let i = 0; i < points; i++) add(new THREE.PointLight(0xffffff, 0, 8, 2), false);
    this.sun = new THREE.DirectionalLight(0xffffff, 0);
    const s = this.sun.shadow; this.sun.castShadow = true; s.mapSize.set(2048, 2048); s.bias = -0.0004; s.normalBias = 0.035; s.radius = 2.5;
    Object.assign(s.camera, { left: -15.5, right: 15.5, top: 15.5, bottom: -15.5, near: 1, far: 70 });
    this.sunDir = new THREE.Vector3(-0.62, 0.45, 0.64).normalize();
    scene.add(this.sun, this.sun.target);
    this.tmp = new THREE.Vector3();
  }
  /** pos is local to `parent` if given. `spot: true` lamps shine down and cast shadows. */
  anchor(o) {
    const a = { color: 0xffc58a, intensity: 6, distance: 7, spot: false, level: 1, parent: null, zone: null, angle: 1.15, ...o, pos: new THREE.Vector3(...o.pos), world: new THREE.Vector3() };
    this.anchors.push(a); return a;
  }
  update(focus, dt, active) {
    for (const a of this.anchors) {
      a.on = a.level > 0.001 && (!a.zone || active.has(a.zone));
      if (!a.on) continue;
      a.world.copy(a.pos); if (a.parent) a.parent.localToWorld(a.world);
      a.d = a.world.distanceTo(focus) / (a.weight ?? 1);
      if (a.d > (a.reach ?? 16)) a.on = false;
    }
    for (const spot of [true, false]) {
      const slots = this.slots.filter(s => s.spot === spot), want = this.anchors.filter(a => a.on && a.spot === spot).sort((a, b) => a.d - b.d).slice(0, slots.length);
      for (const s of slots) if (s.anchor && !want.includes(s.anchor)) { s.k -= dt * 5; if (s.k <= 0 || !s.anchor.on) { s.anchor = null; s.k = 0; } }
      for (const a of want) if (!slots.some(s => s.anchor === a)) { const f = slots.find(s => !s.anchor); if (f) { f.anchor = a; f.k = dt > 1 ? 1 : 0; } }
      for (const s of slots) {
        const { light, anchor: a } = s;
        if (!a) { light.intensity = 0; if (light.shadow) light.shadow.autoUpdate = false; continue; }
        if (want.includes(a)) s.k = Math.min(1, s.k + dt * 4);
        light.position.copy(a.world); light.color.set(a.color); light.distance = a.distance; light.intensity = a.intensity * a.level * s.k;
        if (spot) { light.angle = a.angle; light.target.position.set(a.world.x, a.world.y - 1, a.world.z); light.shadow.autoUpdate = true; }
      }
    }
    // The sun or moon shadow volume follows the player, snapped to whole texels so edges stay still.
    const t = this.sun.target.position, step = 31 / 2048 * 8;
    const f = this.sunFocus ?? focus; t.set(Math.round(f.x / step) * step, 0, Math.round(f.z / step) * step);
    this.sun.position.copy(t).addScaledVector(this.sunDir, 34);
    this.sun.shadow.autoUpdate = this.sun.intensity > 0.001;
  }
}
