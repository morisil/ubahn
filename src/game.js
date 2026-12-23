import * as THREE from 'three';
import { LANGS, t, setLang, getLang } from './i18n.js';
import { Sound } from './core/audio.js';
import { Input } from './core/input.js';
import { Post } from './core/post.js';
import { LightPool } from './core/lights.js';
import { Baker } from './core/bake.js';
import { tickFur, lodFur } from './core/fur.js';
import { loadProp } from './core/assets.js';
import { pending, scanned, canvasTexture } from './core/materials.js';
import { rosePainting } from './world/paintings.js';
import { buildApartment, RZ, NORTH, Z0, X1, H, LIFT } from './world/apartment.js';
import { buildTrain, SCALE } from './world/train.js';
import { TRACK_Z } from './world/track.js';
import { createSky } from './world/sky.js';
import { buildLandscape, szczecin, SEA0, SEA1 } from './world/landscape.js';
import { buildStation, buildPlaza, STOP, PX, S0, S1 } from './world/alexanderplatz.js';
import { createAlan } from './actors/alan.js';
import { createMother } from './actors/mother.js';
import { createCat } from './actors/cat.js';
import { createMoose } from './actors/moose.js';

const $ = id => document.getElementById(id), V3 = THREE.Vector3, { clamp, lerp, smoothstep } = THREE.MathUtils;
const damp = (a, b, l, dt) => lerp(a, b, 1 - Math.exp(-l * dt));
const HOME_STOP = 5.6, UNDER = 2225, SEAT = 0.395 * SCALE, WALK = 1.35, RUN = 2.6;
const PROPS = ['GothicBed_01', 'GothicCabinet_01', 'ClassicNightstand_01', 'vintage_grandfather_clock_01', 'lantern_chandelier_01', 'ornate_mirror_01', 'fancy_picture_frame_02', 'ClassicConsole_01', 'tea_set_01', 'potted_plant_01', 'vintage_suitcase', 'alarm_clock_01', 'Rockingchair_01', 'desk_lamp_arm_01'];

export class Game {
  constructor(renderer, canvas) {
    this.renderer = renderer; this.scene = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(55, 1, 0.06, 1500); this.scene.add(this.camera);
    this.scene.fog = new THREE.FogExp2(0x05070c, 0.0001); this.sound = new Sound(); this.input = new Input(canvas); this.time = 0; this.waiting = [];
    this.opts = { calm: matchMedia('(prefers-reduced-motion: reduce)').matches, first: false }; this.cam = { yaw: Math.PI / 2, pitch: 0.12, dist: 2, cur: 2, fov: 55, shake: 0 };
    this.player = { pos: new V3(-7, 0, 0.6), yaw: Math.PI / 2, onTrain: false, seat: null, local: new V3(), control: false, speed: 0, step: 0, y: 0 }; this.mood = { day: 0, exposure: 1, sun: 0, fog: 0 }; this.cine = null; this.zone = null; this.interactions = []; this.pr = Math.min(devicePixelRatio, 1.75); this.frameAvg = 14; this.actions = [];
  }
  // ---- loading ----------------------------------------------------------------------------------
  progress(p) { const b = $('bar'); b.firstElementChild.style.width = `${Math.round(p * 100)}%`; b.setAttribute('aria-valuenow', Math.round(p * 100)); }
  async init() {
    this.setupUI(); const { scene, renderer } = this, tick = () => new Promise(r => setTimeout(r)); let done = 0; const step = () => this.progress(0.45 * (++done) / (PROPS.length + 6));
    const props = {}; const jobs = PROPS.map(async n => { props[n] = await loadProp(n); step(); });
    this.lamps = new LightPool(scene); this.sky = createSky(); scene.add(this.sky.mesh);
    const rose = await rosePainting(renderer); step(); [this.alan, this.mum] = await Promise.all([createAlan(), createMother(), ...jobs]); step(); await tick();
    this.cat = createCat(); step(); await tick(); this.moose = createMoose(); step(); await tick();
    const apt = this.apt = buildApartment({ props, lamps: this.lamps, rose }); step(); await tick();
    const train = this.train = buildTrain({ lamps: this.lamps }); await tick(); this.sea = buildLandscape({ lamps: this.lamps, sky: this.sky }); await tick();
    this.station = buildStation({ lamps: this.lamps }); this.plaza = buildPlaza({ lamps: this.lamps }); step();
    Object.assign(this.station, { name: 'station' }); Object.assign(this.plaza, { name: 'plaza' });
    scene.add(apt.root, train.group, this.sea.root, this.sea.under, this.station.root, this.plaza.root);
    for (const [x, z, ry] of [[-85, 10, Math.PI / 2], [10, 75, Math.PI]]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(260, 32), new THREE.MeshBasicMaterial({ map: szczecin, transparent: true, color: '#6b7690', fog: false, depthWrite: false })); m.position.set(x, -3, z); m.rotation.y = ry; apt.root.add(m); }
    this.blanket = this.makeBlanket(); this.ticket = this.makeTicket(); apt.bedroom.add(this.blanket, this.ticket);
    train.group.add(this.moose.group); this.moose.group.position.copy(train.moosePos); this.moose.group.rotation.y = Math.PI / 2; this.moose.group.scale.setScalar(1.02);
    scene.add(this.alan.group, this.mum.group); this.cat.put(scene, -5.9, 0, 0.15, -1.2); this.look = new V3(); await Promise.all(pending); this.progress(0.5);
    this.post = new Post(renderer, scene, this.camera); this.resize(); addEventListener('resize', () => this.resize());
    await this.bakeAll(); this.progress(0.9); await this.warmUp(); this.progress(1); this.reset(); this.titleScreen(); $('bar').classList.add('done'); $('start').disabled = false; $('start').textContent = t('start'); this.loaded = true;
    let last = performance.now(); const loop = now => { const dt = clamp((now - last) / 1000, 0, 0.05), raw = now - last; last = now; if (!this.manual) { this.frame(dt); this.adapt(raw); } requestAnimationFrame(loop); }; requestAnimationFrame(loop);
  }
  /** The proof, in the morning, that it was perhaps not only a dream. */
  makeTicket() {
    const map = canvasTexture(512, 256, q => { q.fillStyle = '#f0dfa8'; q.fillRect(0, 0, 512, 256); q.fillStyle = '#c9a53a'; q.fillRect(0, 0, 512, 52); q.fillStyle = '#231a10'; q.font = '700 34px Helvetica,Arial'; q.fillText('FAHRSCHEIN  U2', 20, 39); q.font = '700 44px Helvetica,Arial'; q.fillText('U Alana', 20, 118); q.fillText('→ Alexanderplatz', 20, 172); q.font = '24px Helvetica,Arial'; q.fillText('gültig jede Nacht', 20, 224); q.strokeStyle = '#5a2140'; q.lineWidth = 5; q.beginPath(); q.arc(440, 196, 36, 0, 7); q.stroke(); });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.17, 0.085).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map, color: '#5a554c', roughness: 0.9 })); m.position.set(-9.4, 0.71, 0.6); m.rotation.y = Math.PI / 2 - 0.5; m.receiveShadow = true; m.visible = false; return m;
  }
  makeBlanket() {
    const g = new THREE.PlaneGeometry(1.6, 1.62, 90, 90).rotateX(-Math.PI / 2), p = g.attributes.position, uv = g.attributes.uv; g.userData.h = new Float32Array(p.count);
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), e = Math.max(0, Math.abs(z) - 0.62) / 0.19, wr = 0.006 * Math.sin(x * 17 + z * 9) * Math.sin(z * 13 - x * 5) + 0.004 * Math.sin(x * 41 + z * 23); g.userData.h[i] = Math.exp(-Math.pow(Math.abs(z) / lerp(0.36, 0.27, smoothstep(x, -0.6, 0.3)), 3.2)) * (0.215 - 0.075 * smoothstep(x, -0.35, 0.35) + 0.115 * Math.exp(-Math.pow((x - 0.66) / 0.13, 2))); p.setY(i, wr - 0.3 * Math.min(1, e * e)); uv.setXY(i, x, z); }
    const base = p.array.slice(), m = new THREE.Mesh(g, scanned('velour_velvet', { size: 0.8, color: '#5a7f9c' })); m.material.side = THREE.DoubleSide; m.castShadow = m.receiveShadow = true; m.position.set(-8.36, 0.735, RZ);
    m.userData.fill = k => { for (let i = 0; i < p.count; i++) p.setY(i, base[i * 3 + 1] + g.userData.h[i] * k + (1 - k) * 0.03 * Math.max(0, Math.sin(base[i * 3] * 7 + 1))); p.needsUpdate = true; g.computeVertexNormals(); }; m.userData.fill(1); return m;
  }
  async bakeAll() {
    const { scene, renderer, apt, train, station, lamps } = this, B = this.baker = new Baker(renderer, scene, lamps), G = Baker.grid; B.live = new URLSearchParams(location.search).has('bake');
    this.skyScene = new THREE.Scene(); const skyClone = this.sky.mesh.clone(); this.skyScene.add(skyClone); this.refreshSky(0);
    scene.environment = this.skyEnv; scene.environmentIntensity = 1;
    this.grids = { bed: G(-9.98, 0.02, Z0 + 0.02, -3.27, 4.5, 5.08, 6, 4, 6), a: G(-3, 0.01, Z0, 5, H, 1.14, 9, 3, 3), b: G(-3.0, -0.7, NORTH, X1, H + LIFT, 1.14, 18, 4, 4), alex: G(S0, -0.7, -4.3, S1, 3.8, 10.6, 26, 4, 7) };
    scene.add(train.grid, ...Object.values(this.grids)); const all = [apt.root, train.group, this.sea.root, this.sea.under, station.root, this.plaza.root, this.alan.group, this.mum.group, this.cat.group, this.blanket];
    const only = (...l) => { for (const o of all) o.visible = l.includes(o); }, grids = (...l) => { for (const g of [train.grid, ...Object.values(this.grids)]) g.visible = g === train.grid || l.includes(g); };
    const lit = (p, zones) => { lamps.update(p, 99, new Set(zones)); scene.updateMatrixWorld(true); }; let base = 0.5; const seg = w => { const b = base; base += w; return f => this.progress(b + w * f); };
    grids(this.grids.bed, this.grids.a); only(apt.root, this.blanket); this.sky.mesh.visible = true; this.sunNight(); train.x = -400; train.update(0, 0.01); apt.transform(0);
    lit(new V3(-6.5, 1.5, 1.8), ['apartment']); await B.grid('bed', this.grids.bed, { step: seg(0.1) }); this.envBed = B.env(new V3(-6.2, 1.75, 1.4)); Baker.assign(apt.bedroom, this.envBed);
    lit(new V3(1, 1.5, 0), ['apartment']); await B.grid('a', this.grids.a, { step: seg(0.05) }); this.envA = B.env(new V3(1, 1.4, 0));
    apt.transform(1); grids(this.grids.bed, this.grids.b); lit(new V3(5, 1.5, -1), ['apartment']); await B.grid('b', this.grids.b, { follow: p => lamps.update(new V3(p.x, 1.6, 0), 99, new Set(['apartment'])), step: seg(0.08) }); this.envB = B.env(new V3(5.6, 1.4, -0.9)); apt.transform(0);
    lamps.sun.intensity = 0; only(train.group); this.sky.mesh.visible = false; this.moose.group.visible = false; train.x = 1000; train.update(0, 0.01); lit(new V3(1000, 1.5, TRACK_Z), ['train']); await B.grid('train', train.grid, { follow: p => lamps.update(new V3(p.x, 1.5, TRACK_Z), 99, new Set(['train'])), step: seg(0.06), far: 30 }); lit(new V3(1002, 1.5, TRACK_Z), ['train']); this.envTrain = B.env(new V3(1002.6, 1.25, TRACK_Z)); this.moose.group.visible = true; Baker.assign(train.group, this.envTrain);
    only(station.root); grids(this.grids.bed, this.grids.alex); lit(new V3(STOP, 1.7, 3), ['alex']); await B.grid('alex', this.grids.alex, { follow: p => lamps.update(new V3(p.x, 1.7, p.z > 3 ? 5 : 1), 99, new Set(['alex'])), step: seg(0.1) }); lit(new V3(STOP, 1.7, 3), ['alex']); this.envAlex = B.env(new V3(STOP, 1.8, 3)); Baker.assign(station.root, this.envAlex);
    Baker.assign(this.sea.root, this.skyEnv); Baker.assign(this.sea.under, this.envTrain, 0.25); Baker.assign(this.plaza.root, this.skyEnv); Baker.assign(this.apt.track, this.envA, 0.3); this.setCorridorEnv(false);
    for (const o of all) o.visible = true; this.sky.mesh.visible = true; renderer.shadowMap.needsUpdate = true;
  }
  setCorridorEnv(b) { const e = b ? this.envB : this.envA; for (const g of [this.apt.corridor, this.apt.north, this.apt.end]) Baker.assign(g, e); this.corridorB = b; this.apt.corridor.traverse(m => { if (m.material?.defines && 'BOX_PROJECTION' in m.material.defines) m.material.envMapIntensity = 1.1; }); }
  refreshSky(day) { this.sky.u.uT.value = day; const rt = this.baker.pmrem.fromScene(this.skyScene, 0, 1, 900); if (this.skyRT) { const old = this.skyRT; setTimeout(() => old.dispose(), 100); } this.skyRT = rt; const prev = this.skyEnv; this.skyEnv = rt.texture; this.skyDay = day; if (prev) for (const r of [this.sea?.root, this.plaza?.root]) r?.traverse(m => { if (m.material?.isMeshStandardMaterial) m.material.envMap = rt.texture; }); }
  sunNight() { this.lamps.sunFocus = new V3(2.6, 0, 1); this.lamps.sun.color.set('#9db8ff'); this.lamps.sun.intensity = 3.2; this.lamps.sunDir.set(-0.62, 0.45, 0.4).normalize(); this.lamps.update(new V3(-5, 1, 0), 0.01, new Set(['apartment'])); }
  async warmUp() { // Draw every place once, so no shader has to compile during the dream.
    const p = this.player, spots = [[-7, 1.6, 2, 'apartment'], [2, 1.5, 0, 'apartment'], [HOME_STOP + 3, 1.4, TRACK_Z, 'train'], [900, 1.6, -2, 'sea'], [STOP, 1.7, 3, 'station'], [PX, 1.7, 8, 'plaza']]; this.reset();
    for (const [x, y, z, n] of spots) { this.train.x = n === 'station' ? STOP : n === 'sea' ? 900 : HOME_STOP; p.pos.set(x, 0, z); this.cine = { p: new V3(x, y, z), l: new V3(x + 1, y, z - 1), fov: 70 }; if (n === 'sea') this.grids.b.visible = true; if (n === 'station' || n === 'plaza') this.mum.place(x + 1.5, 0, z - 1.5, 0); this.frame(0.016); this.frame(0.016); await new Promise(r => setTimeout(r)); }
    // Pick a starting resolution from what this graphics card really manages.
    this.cine = { p: new V3(-4.35, 1.5, 2.95), l: new V3(-9.2, 1.6, 1.3), fov: 55 }; const gl = this.renderer.getContext(), px = new Uint8Array(4), draw = () => { this.frame(0.001); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); };
    p.pos.set(-7, 0, 1); for (let i = 0; i < 6; i++) { draw(); draw(); const a = performance.now(); for (let j = 0; j < 4; j++) draw(); const ms = (performance.now() - a) / 4; if (ms < 22 || this.pr <= 0.85) break; this.pr = Math.max(0.85, this.pr * clamp(Math.sqrt(20 / ms), 0.6, 0.93)); this.resize(); await new Promise(r => setTimeout(r)); }
    this.cine = null; this.mum.hide();
  }
  resize() { const w = innerWidth, h = innerHeight; this.renderer.setPixelRatio(this.pr); this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); this.post?.setSize(w, h, this.pr); }
  adapt(ms) { if (document.hidden || ms > 200) return; this.frameAvg = lerp(this.frameAvg, ms, 0.03); this.adaptT = (this.adaptT ?? 0) + 1; if (this.adaptT < 150) return; const min = 0.75; if (this.frameAvg > 27 && this.pr > min) { this.pr = Math.max(min, this.pr * 0.85); this.resize(); this.adaptT = 0; this.frameAvg = 16; } }

  // ---- interface --------------------------------------------------------------------------------
  setupUI() {
    const lang = $('langs'); for (const [k, n] of Object.entries(LANGS)) { const b = document.createElement('button'); b.textContent = n; b.lang = k; b.onclick = () => { setLang(k); this.texts(); }; b.dataset.l = k; lang.append(b); }
    $('start').onclick = () => this.begin(); $('oSound').onclick = () => { this.sound.setOn(!this.sound.on); this.texts(); }; $('oCalm').onclick = () => { this.opts.calm = !this.opts.calm; this.texts(); }; $('oView').onclick = () => this.toggleView(); $('end').querySelector('button').onclick = () => { $('end').hidden = true; this.begin(true); }; this.texts();
  }
  toggleView() { this.opts.first = !this.opts.first; if (this.player.seat) this.seatCamera(); this.texts(); }
  texts() {
    document.title = `${t('title')} · U-Bahn`; $('sub').textContent = t('subtitle'); $('name').textContent = t('title'); $('start').textContent = this.loaded ? t('start') : `${t('loading')}…`; $('gentle').textContent = t('gentle'); $('help').textContent = t('help');
    for (const b of $('langs').children) b.setAttribute('aria-pressed', b.dataset.l === getLang()); for (const [id, k, v] of [['oSound', 'sound', this.sound.on], ['oCalm', 'calm', this.opts.calm], ['oView', 'view', this.opts.first]]) { $(id).textContent = t(k); $(id).setAttribute('aria-pressed', v); }
    $('end').querySelector('h2').textContent = t('end1'); $('end').querySelector('p').textContent = t('end2'); $('end').querySelector('button').textContent = t('again'); if (this.captionKey) $('caption').textContent = t(this.captionKey); this.promptSig = '';
  }
  say(key, secs = 5) { const c = $('caption'); this.captionKey = key; c.textContent = t(key); c.classList.add('on'); this.captionUntil = this.time + secs; }
  // ---- story time: awaitable helpers driven by the game clock -------------------------------------
  wait(s) { const at = this.time + s; return this.until(() => this.time >= at); }
  until(fn) { const run = this.runId; return new Promise(resolve => this.waiting.push({ fn, resolve: () => { if (run === this.runId) resolve(); }, run })); }
  tween(s, fn) { const a = this.time; return this.until(() => { const k = clamp((this.time - a) / s, 0, 1); fn(k * k * (3 - 2 * k), k); return k >= 1; }); }

  reset() {
    this.mum.hide();
    this.ticket.visible = this.morning = this.departed = this.arrived = this.canNap = false; this.autoWalk = null; this.follow = null;
    this.runId = (this.runId ?? 0) + 1; this.waiting = []; this.actions = []; this.cine = null; const { apt, train, player: p, alan, cat, sound } = this; apt.transform(0); apt.state.shake = 0; apt.toy.speed = 0.055; this.setCorridorEnv(false); this.useGrids('a');
    Object.assign(train, { x: -52, v: 0, open: 0, targetOpen: 0, docked: false, accel: 0 }); this.drive = null; train.setSign('U2 Alexanderplatz'); apt.curtains.forEach(c => c.userData.open(0));
    Object.assign(p, { onTrain: false, seat: null, control: false, speed: 0, yaw: Math.PI / 2 }); this.zone = apt; sound.tick = 1; Object.assign(alan.state, { mode: 'lie', eyes: 0, look: null, wonder: 0, wave: 0, pet: false }); this.inBed(true); cat.state.fade = cat.state.fadeTo = 1; cat.state.look = null; cat.state.face = null; cat.put(this.scene, -5.9, 0, 0.15, -1.25); this.day = 0; this.post.u.uFade.value = 0; this.post.u.uLid.value = 0;
  }
  inBed(on) { const g = this.alan.group; this.lying = on; this.alan.dress(!on); this.blanket.userData.fill(on ? 1 : 0); if (on) { g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new V3(0, 0, -1), new V3(-1, 0, 0), new V3(0, 1, 0))); g.position.set(-7.8, 0.72, RZ); } else g.rotation.set(0, 0, 0); }
  titleScreen() { this.cine = { fov: 48, update: (c, time) => { const a = this.opts.calm ? 0 : Math.sin(time * 0.08) * 0.35; c.p.set(-4.35 + a * 0.4, 1.5, 2.95 - a); c.l.set(-9.2, 1.62, 1.35 + a * 0.3); }, p: new V3(), l: new V3() }; }
  begin() { $('title').classList.add('gone'); $('opts').hidden = false; $('stick').hidden = !this.input.touch; $('view').focus(); this.sound.start(); this.reset(); this.story(); }

  // ---- the dream ----------------------------------------------------------------------------------
  async story() {
    const { apt, train, player: p, alan, cat, moose, sound, station, post } = this, u = post.u, S = alan.state;
    // Waking up: eyelids, beams, tall windows.
    this.input.enabled = false; u.uLid.value = 1; this.cine = { p: new V3(-9.2, 1.12, RZ), l: new V3(-6.5, 3.4, RZ - 0.2), fov: 68 }; await this.wait(1.2);
    this.say('wake1', 6); await this.tween(1.6, k => { u.uLid.value = 1 - k * 0.45; }); await this.tween(0.8, k => { u.uLid.value = 0.55 + k * 0.4; }); await this.wait(0.4); const from = new V3(-6.5, 3.4, RZ - 0.2), to = new V3(-6.0, 1.2, 0.5); this.tween(6, k => { this.cine.l.lerpVectors(from, to, k); }); await this.tween(2.4, k => { u.uLid.value = 0.95 * (1 - k); }); cat.state.look = this.camera.position; await this.wait(3);
    this.say('wake2', 5); this.train.v = 0; this.tween(5, k => { apt.state.shake = Math.sin(k * Math.PI) * 0.45; this.farRumble = Math.sin(k * Math.PI); }); await this.wait(3.4); await this.tween(0.7, k => { u.uLid.value = k; });
    // On his feet.
    this.inBed(false); S.mode = 'stand'; S.eyes = 1; p.pos.set(-7.15, 0, 0.35); p.yaw = Math.PI / 2; this.cam.yaw = Math.PI / 2 + 0.25; this.cam.pitch = 0.1; this.cam.cur = 1.6; this.cine = null; cat.state.look = null; await this.wait(0.3); this.tween(0.9, k => { u.uLid.value = 1 - k; });
    p.control = this.input.enabled = true; cat.walk([[-4.2, 0, 0.05], [-2.7, 0, 0.05], [-0.4, 0, 0.35]], () => { cat.state.face = -Math.PI / 2; }); cat.state.max = 0.62; S.look = cat.headPos ?? null; this.follow = 'cat'; this.say('goCorridor', 9);
    this.addApartmentActions(); await this.until(() => p.pos.x > -2.5); this.say('corridor', 4.5); await this.until(() => p.pos.x > -0.9 || this.force); await this.wait(0.6);
    await this.transformation();
    // Boarding.
    p.control = this.input.enabled = true; this.cine = null; this.cam.yaw = Math.PI * 0.62; this.cam.pitch = 0.12; this.say('board', 7); S.look = null; this.follow = null; this.catBoards(); this.addTrainActions(); await this.until(() => p.onTrain); this.say('inside', 5); await this.wait(5.5); if (!this.departed) this.say('sitHint', 7); await this.until(() => this.departed);
    // Departure.
    await this.wait(p.seat ? 1.6 : 4); sound.say('Zurückbleiben, bitte.'); await this.wait(1.4); sound.doorSignal(); await this.wait(1.2); train.targetOpen = 0; sound.doors(); if (!p.onTrain) this.intoTrain(); await this.until(() => train.open === 0); train.docked = false; if (!p.onTrain) this.intoTrain(); await this.wait(0.6); moose.state.lever = 1; sound.horn(); this.drive = { stop: STOP, vmax: 17 }; this.catJoins();
    this.nap = false; const at = x => this.until(() => train.x > x || this.nap); await at(SEA0 + 24); if (!this.nap) { sound.sparkle(); this.say('sea', 5.5); } await at(330); if (!this.nap) this.say('cranes', 5.5); await at(640); if (!this.nap) this.say('tram', 5.5); await at(1210); if (!this.nap) this.say('dawn', 5); await at(1760); if (!this.nap) this.say('tower', 6);
    await this.until(() => train.x > UNDER - 62); u.uLid.value && this.tween(1.5, k => { u.uLid.value = Math.min(u.uLid.value, 1 - k); }); this.canNap = false; await this.until(() => train.x > UNDER - 16); await this.underground();
    await this.until(() => train.x > STOP - 210); this.mumWaits(); sound.chime(); await this.wait(1.6); sound.say('Nächste Station: Alexanderplatz.'); await this.until(() => this.drive === null); moose.state.lever = 0; train.docked = true; await this.wait(0.5); train.targetOpen = 1; sound.doors(); this.say('alex', 5); this.useGrids('alex'); await this.wait(1); sound.say('Alexanderplatz.'); await this.wait(3); this.say('exit', 8); this.zone = station; cat.vanish(); this.seatLock = false; this.arrived = true;
    this.wait(2.5).then(() => { cat.put(this.scene, STOP + 5, 0, 2.2, -Math.PI / 2); cat.appear(); if (this.follow !== 'mum') this.follow = 'cat'; }); await this.until(() => !p.onTrain); this.follow = 'mum'; this.say('mum', 6); this.addStationActions(); await this.until(() => p.pos.distanceTo(cat.group.position) < 3 || p.pos.x > 2532); cat.state.max = 1; cat.walk([[2537.5, 0, 3.3], [2540.6, 0, 3.3]], () => { cat.state.face = -Math.PI / 2; }); await this.until(() => p.pos.x > 2545.2 && p.pos.y > 0.5);
    // Up into the morning.
    p.control = false; this.autoWalk = new V3(1, 0, 0); u.uFadeColor.value.set('#f4efe2'); await this.tween(1.6, k => { u.uFade.value = k; }); this.autoWalk = null; this.follow = null; S.look = null; this.toPlaza(); await this.wait(0.8); this.tween(2.2, k => { u.uFade.value = 1 - k; }); await this.wait(5.2); this.cine = null; p.control = true; this.cam.yaw = Math.PI; this.cam.pitch = -0.12; this.say('plaza', 6); await this.wait(9); this.say('home', 9); this.addPlazaActions(); this.goHome = false; await this.until(() => this.goHome);
    // And home again.
    this.captionUntil = this.time;    p.control = this.input.enabled = false; if (p.seat) { const by = this.time + 8; await this.until(() => this.mum.mode === 'seated' || this.time > by); } await this.wait(p.seat ? 3.5 : 0.4); u.uFadeColor.value.set('#000000'); await this.tween(2.2, k => { u.uLid.value = k; }); this.wakeAtHome(); await this.wait(1.4); this.tween(3, k => { u.uLid.value = 1 - k; }); await this.wait(4.5); document.exitPointerLock?.(); $('end').hidden = false; $('end').querySelector('button').focus(); sound.sparkle();
  }
  async transformation() {
    const { apt, train, player: p, alan, cat, sound } = this, S = alan.state; p.control = this.input.enabled = false; this.follow = null; p.pos.x = clamp(p.pos.x, -1.2, 1.4); p.pos.z = 0.25; p.yaw = Math.PI / 2; S.look = new V3(9, 1.5, -1); sound.tick = 0; cat.put(this.scene, clamp(p.pos.x + 1.1, 0.4, 2), 0, 0.45, Math.PI / 2);
    // From behind his shoulder: the green door drifts away and the corridor stretches.
    const c = this.cine = { p: new V3(p.pos.x - 1.35, 1.62, 0.62), l: new V3(6, 1.3, -0.15), fov: 52 }; sound.shift(); this.say('change1', 4.2); this.useGrids('b'); let swapped = false; const px = p.pos.x;
    this.tween(9.5, (_, k) => { apt.transform(k); apt.state.shake = Math.sin(k * Math.PI) * 0.8; if (k > 0.45 && !swapped) { swapped = true; this.setCorridorEnv(true); } }); this.tween(4.4, k => { c.fov = 52 + 22 * k; c.p.x = px - 1.35 + 0.35 * k; }); await this.wait(4.4);
    // Across the corridor: the wall with the rose glides back and the track appears.
    c.p.set(10.4, 1.95, 0.75); c.l.set(1.5, 0.75, -1.6); c.fov = 58; S.look = new V3(1.5, 0.6, -3); this.tween(6, k => { c.p.x = 10.4 - 1.6 * k; }); await this.wait(2.8); S.wonder = 1; this.say('change2', 5); await this.wait(2.6);
    c.p.set(px + 1.15, 1.6, 0.42); c.l.set(px, 1.5, 0.2); c.fov = 38; p.yaw = Math.PI * 0.75; S.look = new V3(px + 1.6, 1.4, -2.4); await this.wait(2.4);
    // Something is coming behind the red curtain.
    this.say('coming', 4.5); S.look = new V3(-3, 1, -2.2); p.yaw = -Math.PI * 0.62; c.p.set(6.8, 1.35, 0.55); c.l.set(-2.8, 1.05, -2.2); c.fov = 46; train.x = -52; train.v = 13; this.drive = { stop: HOME_STOP, vmax: 13 }; sound.train.near = 1; apt.state.shake = 0.5;
    await this.until(() => train.x > -16); this.tween(1.1, k => apt.curtains[0].userData.open(k)); await this.until(() => train.x > -6); this.say('arrive', 6); await this.until(() => train.x > 1.2); apt.curtains[1].userData.open(0.0); this.tween(1.6, k => apt.curtains[1].userData.open(k)); c.p.set(-2.2, 1.7, 0.72); c.l.set(5, 1.0, -1.35); c.fov = 62; await this.until(() => this.drive === null); apt.state.shake = 0.06; train.docked = true; await this.wait(0.7); train.targetOpen = 1; sound.doors(); this.cat.state.look = null; await this.wait(1.1); sound.say('Einsteigen, bitte!'); this.moose.state.look = this.look; await this.wait(1.6); S.wonder = 0;
  }
  async underground() {
    const { train, player: p, sound } = this; this.drive.vmax = 11; this.say('under', 5); sound.horn();
    // Seen from the tunnel ahead of the train.
    const c = this.cine = { p: new V3(), l: new V3(), fov: 50, update: q => { q.p.set(train.x + 9 * SCALE + 6.5, 1.5, -0.45); q.l.set(train.x + 9 * SCALE, 1.4, TRACK_Z); } };
    await this.until(() => train.x > UNDER + 44); if (this.cine === c) this.cine = null; if (p.seat) this.seatCamera(); await this.until(() => train.x > UNDER + 70); if (this.drive) this.drive.vmax = 15;
  }
  toPlaza() { const { player: p, cat } = this; p.onTrain = false; p.pos.set(PX, 0, 0.1); p.yaw = Math.PI; this.zone = this.plaza; this.day = 0.86; this.refreshSky(0.86); this.mum.place(PX + 0.95, 0, -0.3, Math.PI); this.mum.follow(); cat.put(this.scene, PX - 1.0, 0, -1.7, Math.PI * 0.9); cat.state.look = null; this.cine = { p: new V3(PX - 2.6, 1.0, 5.6), l: new V3(PX + 2, 7.5, -30), fov: 56, update: (c, time) => { c.p.x += this.opts.calm ? 0 : 0.0025; } }; this.sound.sparkle(); }
  wakeAtHome() { this.apt.transform(0); this.setCorridorEnv(false); this.useGrids('a'); this.actions = []; this.zone = this.apt; Object.assign(this.train, { x: -52, v: 0, docked: false, open: 0, targetOpen: 0 }); this.arrived = this.departed = false; const p = this.player; p.seat = null; p.onTrain = false; p.pos.set(-8.4, 0, 1); Object.assign(this.alan.state, { mode: 'lie', eyes: 0, look: null, pet: false }); this.inBed(true); this.day = 0.7; this.refreshSky(0.7); this.morning = true; this.ticket.visible = true; this.mum.hide(); this.cat.put(this.scene, -8.2, 0.74, RZ - 0.5, -2.0); this.cat.state.purr = 9999; this.cine = { p: new V3(-7.25, 1.72, 0.72), l: new V3(-8.75, 0.95, RZ), fov: 58 }; this.wait(6).then(() => { this.alan.state.eyes = 1; }); }
  useGrids(n) { for (const [k, g] of Object.entries(this.grids)) g.visible = k === 'bed' || k === n; }

  // ---- things to do -------------------------------------------------------------------------------
  act(o) { this.actions.push(o); return o; }
  addApartmentActions() {
    const { apt, sound, cat } = this; this.departed = this.arrived = this.morning = false; this.cat.state.purr = 0;
    this.act({ key: 'aLook', at: () => this.look.set(-5.35, 0.2, 3.05), r: 1.7, run: () => { apt.toy.speed = 0.14; this.say('toy', 4); sound.horn(); } });
    this.act({ key: 'aLook', at: () => this.look.set(1.02, 1.5, apt.north.position.z), r: 1.5, when: () => apt.state.t < 0.1, run: () => this.say('rose', 5) });
    this.act({ key: 'aLook', at: () => this.look.set(0.85, 0.8, 0.9), r: 1.05, run: () => this.say('tea', 5) }); this.act({ key: 'aDoor', at: () => this.look.set(apt.end.position.x, 1, 0), r: 1.3, run: () => { this.say('door', 5); sound.puff(sound.ctx?.currentTime ?? 0, 0.08, 0.12, 260); } });
    this.act({ key: 'aPet', at: () => cat.group.getWorldPosition(this.look), r: 1.25, when: () => cat.state.fade > 0.8 && cat.state.mode === 'sit', run: () => { cat.state.purr = 1.6; this.say('purr', 3); if (this.player.seat) { this.alan.state.pet = true; this.wait(4).then(() => { this.alan.state.pet = false; }); } } });
  }
  addTrainActions() {
    const { train, player: p, moose, sound } = this;
    this.act({ key: 'aSit', at: () => { const s = this.nearestSeat(); return s ? train.toWorld(this.look.set(s.x, 0.4, s.z)) : this.look.set(1e6, 0, 0); }, r: 1.0, when: () => p.onTrain && !p.seat, run: () => this.sit(this.nearestSeat()) });
    this.act({ key: 'aMoose', at: () => train.toWorld(this.look.set(7.0, 1, 0)), r: 1.7, when: () => p.onTrain && !p.seat, run: () => { moose.greet(); this.say(this.departed ? 'moose2' : 'moose', 5.5); sound.horn(); this.alan.state.wave = 1; this.wait(2.4).then(() => { this.alan.state.wave = 0; }); this.departed = true; } });
    this.act({ key: 'aStand', code: 'KeyQ', when: () => p.seat && p.onTrain, any: true, run: () => this.stand() }); this.act({ key: 'aNap', code: 'KeyN', when: () => p.seat && this.canNap, any: true, run: () => this.doNap() });
  }
  /** She stands near the door closest to Alan, so she is the first thing to be seen. */
  mumWaits() {
    const l = this.player.local.x, d = [1.71, -2.21, -5.53, 5.03].sort((a, b) => Math.abs(a - l) - Math.abs(b - l))[0], x = STOP + d * SCALE, z = 1.95, free = q => !this.station.obstacles.some(o => q > o.x0 - 0.4 && q < o.x1 + 0.4 && z > o.z0 - 0.4 && z < o.z1 + 0.4);
    this.mum.place([1.4, -1.4, 1.9, -1.9, 2.4, 0.8, 0].map(o => x + o).find(free) ?? x, 0, z, Math.PI);
  }
  hello() { const { mum, alan, player: p } = this; mum.greeted = true; mum.state.wave = 0; p.yaw = Math.atan2(mum.pos.x - p.pos.x, mum.pos.z - p.pos.z); alan.state.wave = 1; this.say('mum2', 6); this.wait(2.2).then(() => { alan.state.wave = 0; mum.follow(); this.follow = 'cat'; }); }
  addStationActions() { const { player: p, station: s, mum } = this; this.act({ key: 'aMum', at: () => this.look.copy(mum.pos), r: 1.8, when: () => mum.mode === 'wait' && !mum.greeted && !p.onTrain && !p.seat, run: () => this.hello() }); this.act({ key: 'aSit', at: () => this.look.set(s.bench.x, 0.5, s.bench.z), r: 1.2, when: () => !p.seat && !p.onTrain && this.zone === s, run: () => this.sitBench(s.bench, Math.PI) }); this.act({ key: 'aStand', code: 'KeyQ', when: () => p.seat && !p.onTrain && this.zone === s, any: true, run: () => this.stand() }); }
  addPlazaActions() { const { player: p, plaza: z } = this; this.act({ key: 'aSit', at: () => this.look.set(z.bench.x, 0.5, z.bench.z), r: 1.6, when: () => !p.seat && this.zone === z, run: () => { this.sitBench(z.bench, Math.PI); this.mum.sit(z.bench, Math.PI); this.goHome = true; } }); this.act({ key: 'aHome', at: () => this.look.set(PX, 0.5, 0.7), r: 1.5, when: () => !p.seat && this.zone === z, run: () => { this.goHome = true; } }); }
  nearestSeat() { const { train, player: p } = this, l = p.local; let b = null, d = 1.15; for (const s of train.seats) { const e = Math.hypot(s.x - l.x, s.z - l.z); if (e < d) { d = e; b = s; } } return b; }
  sit(s) { if (!s) return; const { player: p, alan } = this; p.seat = s; p.local.set(s.x, 0, s.z); alan.state.mode = 'sit'; p.speed = 0; this.departed = true; this.canNap = this.train.x < UNDER - 160; this.seatCamera(); if (this.cat.group.parent === this.train.group) this.catJoins(); }
  sitBench(b, yaw) { const p = this.player; p.seat = { bench: true, x: b.x, z: b.z, yaw }; p.pos.set(b.x, 0, b.z); this.alan.state.mode = 'sit'; p.yaw = yaw; this.cam.yaw = yaw + 0.55; this.cam.pitch = 0.02; }
  stand() { const p = this.player; if (!p.seat) return; if (p.onTrain) { p.local.set(clamp(p.seat.x, -7.8, 6.2), 0, 0); } else p.pos.z -= 0.75; p.seat = null; this.alan.state.mode = 'stand'; this.alan.state.pet = false; this.canNap = false; }
  seatCamera() { const s = this.player.seat; if (!s) return; if (s.side) { this.cam.yaw = this.opts.first ? (s.side > 0 ? Math.PI : 0) : (s.side > 0 ? -1 : 1) * 0 + (s.side > 0 ? Math.PI / 2 - 0.42 : Math.PI / 2 + 0.42); } else if (!s.bench || s.bench === 'rear') this.cam.yaw = Math.PI / 2; this.cam.pitch = this.opts.first ? 0 : 0.1; }
  /** Wherever she is, the cat dissolves and reappears next to Alan. */
  catJoins() { const { cat, train, player: p } = this, s = p.seat; if (cat.group.parent === train.group && s && Math.hypot(cat.group.position.x - s.x, cat.group.position.z - s.z) < 1) return; if (cat.group.parent !== train.group) { this.catToSeat(); return; } cat.vanish(); this.wait(1.8).then(() => { if (!this.arrived) this.catToSeat(); }); }
  catToSeat() { const { cat, train, player: p } = this; let s = p.seat && !p.seat.yaw ? p.seat : train.seats[5]; const mates = train.seats.filter(o => o.bench === s.bench && o !== s).sort((a, b) => Math.abs(a.x - s.x) + Math.abs(a.z - s.z) - Math.abs(b.x - s.x) - Math.abs(b.z - s.z)); const o = mates[0] ?? s, x = lerp(s.x, o.x, 0.88), z = lerp(s.z, o.z, 0.88); const yaw = s.side ? (s.side > 0 ? Math.PI : 0) + 0.3 : Math.PI / 2; cat.put(train.group, x, 0.4, z + (s.side ? s.side * 0.02 : 0), yaw); cat.state.face = null; cat.state.look = null; cat.appear(); }
  catBoards() { const { cat, train } = this, d = -2.21; cat.state.max = 0.9; const dx = train.x + d * SCALE; cat.walk([[dx, 0, -0.55], [dx, 0, -1.55]], () => { cat.put(train.group, d, 0, 0.62, Math.PI); cat.state.sit = 0; cat.walk([[d, 0, 0], [-3.1, 0, 0.0], [-3.15, 0.4, 0.55]], () => { cat.state.face = Math.PI; }); }); }
  async doNap() { const { train, player: p } = this, u = this.post.u; this.canNap = false; this.nap = true; await this.tween(2.4, k => { u.uLid.value = k; }); if (train.x < UNDER - 90) train.x = UNDER - 90; await this.wait(0.6); this.tween(2, k => { u.uLid.value = 1 - k; }); }
  intoTrain() { const { player: p, train } = this; p.onTrain = true; p.local.set(1.71, 0, 0.1); }

  // ---- movement -----------------------------------------------------------------------------------
  standable(x, z) {
    const { train, zone } = this; if (train.docked) { const l = train.contains(x, z) ?? { x: (x - train.x) / train.scale, z: (z - TRACK_Z) / train.scale }; if (train.canStand(l.x, l.z)) return true; }
    const R = 0.22; return zone.walk().some(r => x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1) && !zone.obstacles.some(o => x > o.x0 - R && x < o.x1 + R && z > o.z0 - R && z < o.z1 + R && !(o.solid && p0(this)));
  }
  movePlayer(dt) {
    const { player: p, input: i, train, alan, cam } = this; let mx = 0, mz = 0; if (this.autoWalk) { mx = this.autoWalk.x; mz = this.autoWalk.z; } else if (p.control && !p.seat) { const s = Math.sin(cam.yaw), c = Math.cos(cam.yaw); mx = s * i.move.y - c * i.move.x; mz = c * i.move.y + s * i.move.x; }
    const mag = Math.hypot(mx, mz), want = mag * (i.run && !this.autoWalk ? RUN : WALK); p.speed = damp(p.speed, want, 9, dt); if (mag > 0.05) { const a = Math.atan2(mx, mz), da = ((a - p.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI; p.yaw += da * (1 - Math.exp(-10 * dt)); }
    const d = p.speed * dt; let real = 0; if (d > 1e-5 && mag > 0.05) {
      const dx = mx / mag * d, dz = mz / mag * d;
      if (p.onTrain) { const k = train.scale, L = p.local, ax = L.x, az = L.z; if (train.canStand(L.x + dx / k, L.z)) L.x += dx / k; if (train.canStand(L.x, L.z + dz / k)) L.z += dz / k; else if (Math.abs(dx) > 0 && Math.abs(L.z) > 0.26) { L.z -= Math.sign(L.z) * Math.min(Math.abs(L.z), Math.abs(dx) / k * 0.6); } real = Math.hypot(L.x - ax, L.z - az) * k; if (L.z > 1.02 && train.docked) { train.toWorld(p.pos.set(L.x, 0, L.z)); p.pos.y = 0; p.onTrain = false; } }
      else { const ax = p.pos.x, az = p.pos.z; if (!this.autoWalk && !this.standable(ax + dx * 6, az + dz * 6)) this.guide(dx, dz); if (this.autoWalk || this.standable(p.pos.x + dx, p.pos.z)) p.pos.x += dx; if (this.standable(p.pos.x, p.pos.z + dz)) p.pos.z += dz; real = Math.hypot(p.pos.x - ax, p.pos.z - az); if (train.docked) { const l = train.contains(p.pos.x, p.pos.z); if (l && l.z < 0.92 && train.canStand(l.x, l.z)) { p.onTrain = true; p.local.set(l.x, 0, l.z); } } }
    }
    const spd = dt > 0 ? real / dt : 0; alan.state.speed = damp(alan.state.speed, spd, 12, dt); p.step += real; if (p.step > (p.speed > 1.8 ? 0.95 : 0.66)) { p.step = 0; this.sound.step(p.onTrain ? 'soft' : p.pos.x < -3 ? 'wood' : 'tile'); }
    if (p.onTrain) { train.toWorld(p.pos.copy(p.local)); p.pos.y = 0; }
    const fy = !p.onTrain && this.zone.floorY ? this.zone.floorY(p.pos.x, p.pos.z) : 0; p.y = damp(p.y, fy, 14, dt); if (!p.onTrain) p.pos.y = p.y;
    if (this.lying) return; const g = alan.group; g.position.copy(p.pos); if (p.seat) { const s = p.seat, top = p.onTrain ? SEAT : 0.47; g.position.y = top - alan.seatHeight; if (p.onTrain) p.yaw = s.side ? (s.side > 0 ? Math.PI : 0) : Math.PI / 2; const back = p.onTrain ? 0.02 : 0; g.position.x -= Math.sin(p.yaw) * back; g.position.z -= Math.cos(p.yaw) * back; } g.rotation.set(0, p.yaw, 0); if (p.onTrain) g.position.y += train.group.position.y;
  }
  /** Doorways are forgiving: walking against the frame slides Alan towards the opening. */
  guide(dx, dz) {
    const p = this.player.pos, l = Math.hypot(dx, dz), ux = dx / l, uz = dz / l; for (let w = 0.1; w <= 0.8; w += 0.1) for (const s of [1, -1]) { const ox = Math.abs(ux) > Math.abs(uz) ? 0 : s * w, oz = Math.abs(ux) > Math.abs(uz) ? s * w : 0, fx = Math.abs(ux) > Math.abs(uz) ? Math.sign(ux) : 0, fz = fx ? 0 : Math.sign(uz); if (this.standable(p.x + ox + fx * 0.35, p.z + oz + fz * 0.35) && this.standable(p.x + ox + fx * 0.7, p.z + oz + fz * 0.7)) { const k = l * 0.8 / w; if (this.standable(p.x + ox * k, p.z + oz * k)) { p.x += ox * Math.min(1, k); p.z += oz * Math.min(1, k); } return; } }
  }
  moveTrain(dt) {
    const { train } = this, d = this.drive; const v0 = train.v; if (d) { const left = d.stop - train.x, b = 0.95, brake = Math.sqrt(Math.max(0, 2 * b * left)); let v = Math.min(d.vmax, brake); train.v = v > train.v ? Math.min(v, train.v + 1.15 * dt) : Math.max(v, train.v - 3 * dt); if (left < 0.012 || (left < 0.4 && train.v < 0.03)) { train.x = d.stop; train.v = 0; this.drive = null; } else train.x += Math.max(train.v, 0.02) * dt; }
    train.accel = damp(train.accel ?? 0, dt > 0 ? (train.v - v0) / dt : 0, 4, dt); train.update(this.time, dt);
  }
  inside(x, y, z) { const { player: p, train } = this; if (p.onTrain) { const l = train.toLocal(this._v ??= new V3()).set(x, y, z); train.toLocal(l); return train.inCabin(l.x, l.y, l.z, 0.05); } if (train.group.visible && train.contains(x, z) && y < 2.3 * train.scale) return false; return this.zone.rooms().some(r => x > r.x0 + 0.06 && x < r.x1 - 0.06 && y > r.y0 + 0.1 && y < r.y1 && z > r.z0 + 0.06 && z < r.z1 - 0.06 && (!r.test || r.test(x, y, z))); }
  moveCamera(dt) {
    const { camera: C, cam: c, player: p, input: i, alan } = this; let fov = 55;
    if (this.cine) { const q = this.cine; q.update?.(q, this.time); C.position.copy(q.p); C.lookAt(q.l); fov = q.fov; c.snap = true; alan.setVisible(C.position.distanceTo(alan.headWorld(this._h ??= new V3())) > 0.32); }
    else {
      c.yaw -= i.look.x * 0.0024; c.pitch = clamp(c.pitch + i.look.y * 0.002, -0.75, 1.0); if (Math.abs(i.move.x) > 0.1 && performance.now() - i.lastLook > 1200 && !p.seat) c.yaw -= i.move.x * dt * 1.15;
      const f = new V3(Math.sin(c.yaw) * Math.cos(c.pitch), -Math.sin(c.pitch), Math.cos(c.yaw) * Math.cos(c.pitch)), head = alan.headWorld(new V3());
      if (this.opts.first) { alan.setVisible(false); C.position.copy(head); if (!p.seat) C.position.set(p.pos.x, p.pos.y + 1.6 + (this.opts.calm ? 0 : Math.sin(alan.state.phase * 2) * 0.012 * Math.min(1, alan.state.speed)), p.pos.z); C.position.addScaledVector(f, 0.05); C.lookAt(C.position.clone().add(f)); fov = 66; }
      else {
        const seatY = p.seat ? alan.group.position.y + 1.36 : p.pos.y + 1.45, piv = new V3(p.pos.x, seatY, p.pos.z), sh = p.seat ? 0 : p.onTrain ? 0.12 : 0.24, open = !p.onTrain && this.zone === this.plaza; piv.x -= Math.cos(c.yaw) * sh; piv.z += Math.sin(c.yaw) * sh; if (!this.inside(piv.x, piv.y, piv.z)) piv.set(p.pos.x, seatY, p.pos.z);
        const max = p.seat ? (p.onTrain ? 1.45 : 2.2) : p.onTrain ? 1.7 : open ? 3.1 : 2.25; let ok = 0.25; for (let k = 1; k <= 24; k++) { const d = max * k / 24, x = piv.x - f.x * d, y = piv.y - f.y * d, z = piv.z - f.z * d; if (!this.inside(x, y, z)) break; ok = d; } c.cur = c.snap ? ok : ok < c.cur ? damp(c.cur, ok, 16, dt) : damp(c.cur, ok, 3, dt); c.snap = false; C.position.copy(piv).addScaledVector(f, -c.cur); C.lookAt(piv.addScaledVector(f, 3)); alan.setVisible(c.cur > 0.42); fov = p.onTrain ? 66 : 58;
      }
    }
    const want = C.aspect < 1 ? fov * 1.25 : fov; if (this.cine || Math.abs(want - c.fov) > 12) c.fov = want; else c.fov = damp(c.fov, want, 4, dt); if (C.fov !== c.fov) { C.fov = c.fov; C.updateProjectionMatrix(); }
    const sk = this.opts.calm ? 0 : this.apt.state.shake * 0.0016 * (this.zone === this.apt && !p.onTrain ? 1 : 0); if (sk) { C.position.y += Math.sin(this.time * 31) * sk; C.position.x += Math.sin(this.time * 27 + 1) * sk; }
  }
  // ---- light, sky, zones ----------------------------------------------------------------------------
  updateWorld(dt) {
    const { lamps, camera: C, apt, train, sea, station, plaza, sky, mood: m, player: p } = this, x = C.position.x, inTrain = p.onTrain;
    const pl = x > 3500, home = x < 255 && !pl, atSea = x > 150 && x < SEA1 + 90 && !pl, under = x > SEA1 - 160 && !pl; apt.root.visible = home; apt.bedroom.visible = apt.corridor.visible = apt.north.visible = apt.end.visible = x < 60; sea.root.visible = atSea; sea.under.visible = under && x < S1 + 40; station.root.visible = under; plaza.root.visible = pl; train.group.visible = !pl && train.x > -50; this.sky.mesh.position.copy(C.position); this.sky.mesh.visible = !under || atSea || pl;
    const act = new Set(['train']); if (x < 30) act.add('apartment'); if (x > 4 && x < 262) act.add('tunnel1'); if (atSea) act.add('sea'); if (x > SEA1 - 30 && x < S0 + 10) act.add('tunnel2'); if (x > S0 - 45 && x < 3000) act.add('alex'); if (!inTrain || this.cine) act.add('headlight'); if (!train.group.visible) act.delete('train');
    let day = pl ? 0.86 : this.morning ? 0.7 : x < 150 ? 0 : clamp(0.13 + 0.55 * (x - SEA0) / (SEA1 - SEA0), 0.05, 0.68); sky.u.uT.value = day; sky.u.uTime.value = this.time; if (atSea && x > 160 && Math.abs(day - (this.skyDay ?? 0)) > 0.055) this.refreshSky(day);
    const S = lamps.sun, tun = (x > 60 && x < SEA0 + 4) || (x > SEA1 && !pl); let sun = 0; if (pl) { sky.u.uSun.value.set(0.72, 0.4, 0.42).normalize(); lamps.sunDir.copy(sky.u.uSun.value); S.color.set('#ffdcb0'); sun = 4.2; } else if (this.morning) { lamps.sunDir.set(-0.72, 0.46, 0.18).normalize(); sky.u.uSun.value.copy(lamps.sunDir); S.color.set('#ffc890'); sun = 5; } else if (x < 60) { lamps.sunDir.set(-0.62, 0.45, 0.4).normalize(); S.color.set('#9db8ff'); sun = 3.2; } else if (!tun) { sky.u.uSun.value.set(0.38, lerp(-0.02, 0.085, smoothstep(day, 0.25, 0.68)), -1).normalize(); const k = smoothstep(day, 0.26, 0.5); lamps.sunDir.set(lerp(-0.4, 0.38, k), lerp(0.5, 0.14, k), lerp(-0.6, -1, k)).normalize(); S.color.set('#8fa8e8').lerp(new THREE.Color('#ff9d5c'), k); sun = lerp(0.35, 2.6, k); } S.intensity = sun;
    lamps.sunFocus = x < 60 ? (this._sf ??= new V3(2.6, 0, 1)) : null; train.headlight.level = train.docked ? 0 : 1;
    const f = this.scene.fog; sky.horizon(day, f.color); f.density = pl ? 0.00075 : atSea && !tun ? 0.0017 : 0.0001; if (tun) f.color.set('#07070a'), f.density = 0.006; if (x < 60) f.density = 0.0001;
    const env = pl || (atSea && !inTrain) ? this.skyEnv : inTrain ? this.envTrain : x > S0 ? this.envAlex : x < -3.1 ? this.envBed : this.corridorB ? this.envB : this.envA; if (this.scene.environment !== env) this.scene.environment = env;
    if (this.corridorB) apt.corridor.traverse?.call; m.exposure = damp(m.exposure, pl ? 0.62 : this.morning ? 0.95 : inTrain ? (atSea && !tun ? 1.6 - 0.5 * day : 1.6) : x > S0 ? 1.25 : x < -3.1 ? 1.9 : 1.75, 2, dt); this.renderer.toneMappingExposure = m.exposure;
    lamps.update(inTrain && !this.cine ? p.pos : C.position, dt, act); apt.update(this.time, dt); if (atSea) sea.update(this.time, dt, x, train.x); if (under) station.update(this.time); if (pl) plaza.update(this.time);
  }
  updateActions() {
    const { player: p, input: i } = this, list = []; if (p.control && !this.cine) { let best = null, bd = Infinity; for (const a of this.actions) { if (a.when && !a.when()) continue; if (a.any) { list.push(a); continue; } const q = a.at(), d = Math.hypot(q.x - p.pos.x, q.z - p.pos.z); if (d < a.r && d < bd) { bd = d; best = a; } } if (best) list.unshift(best); }
    const seen = new Set(), show = []; for (const a of list) { const c = a.code ?? 'KeyE'; if (seen.has(c)) continue; seen.add(c); show.push([a, c]); if (i.take(c) || (c === 'KeyE' && i.take('Enter'))) { a.run(); return; } }
    const sig = show.map(([a]) => a.key).join(); if (sig !== this.promptSig) { this.promptSig = sig; const el = $('prompts'); el.replaceChildren(...show.map(([a, c]) => { const b = document.createElement('button'); if (!this.input.touch) { const k = document.createElement('kbd'); k.textContent = c.slice(3); b.append(k); } b.append(t(a.key)); b.onpointerdown = e => { e.preventDefault(); a.run(); }; b.onclick = e => { if (e.detail === 0) a.run(); }; return b; })); }
  }
  /** Shadow maps take turns, so no frame pays for all of them. */
  stagger() { const l = this.shadowed ??= [this.lamps.sun, ...this.lamps.slots.map(s => s.light)].filter(x => x.castShadow); this.turn = (this.turn ?? 0) + 1; l.forEach((x, i) => { x.shadow.autoUpdate = false; if ((this.turn + i) % 2 === 0 || dtless(this)) x.shadow.needsUpdate = true; }); }
  findFur() { const l = []; this.scene.traverse(m => { if (m.material?.userData?.fur) l.push(m); }); return l; }
  frame(dt) {
    this.time += dt; const { input: i, alan, cat, moose, player: p, sound } = this; i.read(); if (i.take('KeyV')) this.toggleView(); tickFur(this.time);
    for (const w of [...this.waiting]) if (w.run === this.runId && this.waiting.includes(w) && w.fn()) { this.waiting.splice(this.waiting.indexOf(w), 1); w.resolve(); } if (this.captionUntil && this.time > this.captionUntil) { $('caption').classList.remove('on'); this.captionUntil = 0; this.captionKey = null; }
    if (p.onTrain) this.train.toLocal(p.pos); this.moveTrain(dt); this.movePlayer(dt); if (this.follow === 'cat') { cat.bones.head.getWorldPosition(this._cl ??= new V3()); alan.state.look = this._cl.distanceTo(p.pos) < 5 ? this._cl : null; }
    if (p.seat && p.onTrain && this.train.v > 3) { this._w ??= new V3(); const day = this.sky.u.uT.value; alan.state.look = Math.sin(this.time * 0.21) > -0.35 ? this._w.set(p.pos.x + 3 + Math.sin(this.time * 0.13) * 5, 1.4, p.pos.z + (p.seat.side ? -p.seat.side * 9 : -9)) : null; }
    if (this.follow === 'mum') { if (this.mum.mode === 'wait') alan.state.look = this.mum.headWorld(this._ml ??= new V3()); else this.follow = 'cat'; }
    alan.update(this.time, dt); this.mum.update(this.time, dt, p, alan.headWorld(this._ah ??= new V3()), this.zone.floorY, this._free ??= (x, z) => this.standable(x, z)); const parentScale = cat.group.parent === this.train.group ? 1 / this.train.scale : 1; cat.group.scale.setScalar(parentScale * 1.08); if (cat.group.parent === this.scene && p.pos.distanceTo(cat.group.position) < 3 && cat.state.mode === 'sit' && !this.lying) { alan.headWorld(this._ch ??= new V3()); cat.state.look = this._ch; } else if (cat.group.parent !== this.scene) cat.state.look = null; cat.update(this.time, dt);
    moose.state.look = alan.headWorld(this._mh ??= new V3()); moose.update(this.time, dt); this.moveCamera(dt); this.stagger(); this.updateWorld(dt); lodFur(this.furs ??= this.findFur(), this.camera); this.updateActions();
    const near = p.onTrain ? 1 : clamp(1 - Math.abs(this.train.x - this.camera.position.x) / 60, 0, 1); sound.update(dt, { v: this.train.v + (this.farRumble ?? 0) * 6, inside: p.onTrain, near: this.farRumble > 0.01 ? 0.5 * this.farRumble : near, purr: Math.min(1, cat.state.purr) * 0.6, sea: this.camera.position.x > SEA0 && this.camera.position.x < SEA1 ? 1 : 0 }); this.post.render(this.time); i.end();
  }
}
const p0 = g => g.autoWalk, dtless = g => g.manual;
