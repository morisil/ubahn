/** All sound is synthesised: no samples, no sudden loud events, everything fades. */
export class Sound {
  constructor() { this.on = true; this.ctx = null; this.train = { v: 0, inside: 0, near: 0, tunnel: 0 }; this.click = 0; }
  start() {
    if (this.ctx) { this.ctx.resume(); return; }
    const c = this.ctx = new (window.AudioContext ?? window.webkitAudioContext)(); this.out = c.createGain(); this.out.gain.value = this.on ? 0.8 : 0;
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -20; comp.ratio.value = 5; this.out.connect(comp).connect(c.destination);
    const len = c.sampleRate * 3, ir = c.createBuffer(2, len, c.sampleRate); for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2); }
    this.verb = c.createConvolver(); this.verb.buffer = ir; const vg = c.createGain(); vg.gain.value = 0.5; this.verb.connect(vg).connect(this.out);
    const nb = c.createBuffer(1, c.sampleRate * 4, c.sampleRate), nd = nb.getChannelData(0); let b = 0; for (let i = 0; i < nd.length; i++) { b = (b + 0.02 * (Math.random() * 2 - 1)) / 1.02; nd[i] = b * 3.5; } this.noise = nb;
    const wn = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), wd = wn.getChannelData(0); for (let i = 0; i < wd.length; i++) wd[i] = Math.random() * 2 - 1; this.white = wn;
    const loop = (buf, type, f, q = 0.7) => { const s = c.createBufferSource(); s.buffer = buf; s.loop = true; const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const g = c.createGain(); g.gain.value = 0; s.connect(fl).connect(g).connect(this.out); s.start(0, Math.random()); return { g, fl }; };
    this.rumble = loop(nb, 'lowpass', 120); this.roll = loop(nb, 'bandpass', 420, 0.8); this.hiss = loop(wn, 'bandpass', 2600, 0.5); this.room = loop(nb, 'lowpass', 220); this.room.g.gain.value = 0.05; this.waves = loop(wn, 'lowpass', 700);
    this.motor = [1, 1.5, 2.01].map((m, i) => { const o = c.createOscillator(); o.type = i ? 'triangle' : 'sawtooth'; const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 700; const g = c.createGain(); g.gain.value = 0; o.connect(f).connect(g).connect(this.out); o.start(); return { o, g, m }; });
    this.purrG = c.createGain(); this.purrG.gain.value = 0; { const o = c.createOscillator(), lfo = c.createOscillator(), lg = c.createGain(); o.type = 'sawtooth'; o.frequency.value = 52; lfo.frequency.value = 25; lg.gain.value = 0.5; const g = c.createGain(); g.gain.value = 0.5; const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 180; lfo.connect(lg).connect(g.gain); o.connect(g).connect(f).connect(this.purrG).connect(this.out); o.start(); lfo.start(); }
    this.chord = 0; this.nextChord = c.currentTime + 0.5; this.nextTick = c.currentTime + 1; this.tick = 1;
  }
  setOn(v) { this.on = v; if (this.ctx) this.out.gain.setTargetAtTime(v ? 0.8 : 0, this.ctx.currentTime, 0.15); if (!v) window.speechSynthesis?.cancel(); }
  tone(f, at, dur, vol, { type = 'sine', wet = 0.6, attack = 0.01, detune = 0 } = {}) {
    const c = this.ctx; if (!c) return; const o = c.createOscillator(), g = c.createGain(), w = c.createGain(); o.type = type; o.frequency.value = f; o.detune.value = detune; g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(vol, at + attack); g.gain.exponentialRampToValueAtTime(0.0001, at + dur); w.gain.value = wet; o.connect(g); g.connect(this.out); g.connect(w).connect(this.verb); o.start(at); o.stop(at + dur + 0.1);
  }
  puff(at, dur, vol, f, type = 'lowpass', wet = 0.2) { const c = this.ctx; if (!c) return; const s = c.createBufferSource(); s.buffer = this.white; const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; const g = c.createGain(), w = c.createGain(); w.gain.value = wet; g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(vol, at + Math.min(0.02, dur / 4)); g.gain.exponentialRampToValueAtTime(0.0001, at + dur); s.connect(fl).connect(g); g.connect(this.out); g.connect(w).connect(this.verb); s.start(at, Math.random()); s.stop(at + dur + 0.05); }
  step(surface = 'wood') { if (!this.ctx) return; const n = this.ctx.currentTime, r = 0.85 + Math.random() * 0.3; if (surface === 'wood') { this.puff(n, 0.09, 0.09, 330 * r); this.tone(92 * r, n, 0.09, 0.07, { wet: 0.1 }); } else if (surface === 'soft') this.puff(n, 0.1, 0.05, 260 * r); else { this.puff(n, 0.05, 0.05, 1500 * r, 'bandpass', 0.5); this.puff(n, 0.08, 0.07, 420 * r, 'lowpass', 0.4); } }
  chime() { if (!this.ctx) return; const n = this.ctx.currentTime; [[659.3, 0], [523.3, 0.42], [392, 0.84]].forEach(([f, d]) => { this.tone(f, n + d, 1.6, 0.1); this.tone(f * 2, n + d, 0.9, 0.022); }); }
  doorSignal() { if (!this.ctx) return; const n = this.ctx.currentTime; for (let i = 0; i < 3; i++) this.tone(988, n + i * 0.4, 0.3, 0.05, { type: 'triangle', wet: 0.3 }); }
  doors() { if (!this.ctx) return; const n = this.ctx.currentTime; this.puff(n, 0.7, 0.07, 1800, 'bandpass'); this.puff(n + 1.4, 0.16, 0.16, 210); }
  shift() { if (!this.ctx) return; const n = this.ctx.currentTime; for (let i = 0; i < 9; i++) this.puff(n + i * 0.55 + Math.random() * 0.2, 0.9, 0.07, 140 + Math.random() * 160, 'lowpass', 0.6); [110, 164.8, 220, 277.2, 329.6, 440].forEach((f, i) => this.tone(f, n + 0.4 + i * 0.5, 7 - i * 0.5, 0.045, { attack: 1.6, wet: 1 })); }
  horn() { if (!this.ctx) return; const n = this.ctx.currentTime; for (const f of [311, 392]) this.tone(f, n, 0.55, 0.05, { type: 'triangle', attack: 0.05, wet: 0.7 }); }
  sparkle() { if (!this.ctx) return; const n = this.ctx.currentTime; [523, 659, 784, 1047, 1319].forEach((f, i) => this.tone(f, n + i * 0.16, 2.4, 0.035, { wet: 1 })); }
  say(text, lang = 'de-DE') { const s = window.speechSynthesis; if (!this.on || !s) return; const u = new SpeechSynthesisUtterance(text); u.lang = lang; const v = s.getVoices().filter(x => x.lang.replace('_', '-').startsWith(lang.slice(0, 2))); u.voice = v.find(x => /Anna|Petra|Helena|Katja|Zosia|Ewa/.test(x.name)) ?? v[0] ?? null; u.rate = 0.88; u.pitch = 0.95; u.volume = 0.7; s.speak(u); }
  update(dt, { v = 0, inside = false, near = 1, purr = 0, sea = 0, walkRoom = 1 } = {}) {
    const c = this.ctx; if (!c) return; const n = c.currentTime, k = Math.min(1, Math.abs(v) / 17), e = inside ? 0.75 : near, set = (p, x, s = 0.12) => p.setTargetAtTime(x, n, s);
    set(this.rumble.g.gain, (0.05 + k * 0.6) * e * (v ? 1 : 0.35)); set(this.rumble.fl.frequency, 70 + k * 130); set(this.roll.g.gain, k * 0.3 * e); set(this.roll.fl.frequency, 260 + k * 520); set(this.hiss.g.gain, k * k * 0.011 * e); set(this.waves.g.gain, sea * 0.016 * (1 + 0.6 * Math.sin(n * 0.5)));
    // Motor pitch climbs in little steps, the way older traction inverters sing.
    const f = 90 + Math.round(k * 9) / 9 * 260 + k * 70; for (const m of this.motor) { set(m.o.frequency, f * m.m, 0.05); set(m.g.gain, (v ? 0.012 * (1 - k * 0.65) : 0) * e, 0.2); }
    this.click += Math.abs(v) * dt; if (this.click > 15) { this.click = 0; if (e > 0.05) for (const d of [0, 0.1]) this.puff(n + d * (1.7 - k), 0.07, 0.13 * e, 190, 'lowpass', 0.15); }
    set(this.purrG.gain, purr * 0.35, 0.3);
    if (this.tick && n > this.nextTick) { this.nextTick = n + 1; this.puff(n + 0.02, 0.025, 0.02 * this.tick, 2300, 'bandpass', 0.5); }
    // Slow, floating chords.
    if (n > this.nextChord - 0.2) { const C = [[110, 220, 277.2, 329.6, 415.3], [92.5, 185, 277.2, 330, 440], [73.4, 220, 293.7, 370, 440], [82.4, 207.7, 247, 329.6, 370]][this.chord++ % 4], at = this.nextChord; C.forEach((h, i) => { this.tone(h, at + i * 0.13, 8.5, i ? 0.02 : 0.034, { attack: 1.4, wet: 1, type: i ? 'sine' : 'triangle', detune: (i % 2) * 6 }); }); const m = C[1 + (Math.random() * 4 | 0)] * 2; this.tone(m, at + 3 + Math.random() * 2, 4, 0.017, { wet: 1.2 }); this.nextChord += 7.5; }
  }
}
