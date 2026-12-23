/** Keyboard, mouse (drag or pointer lock) and touch, reduced to a move vector, look deltas and actions. */
export class Input {
  constructor(canvas) {
    this.keys = new Set(); this.move = { x: 0, y: 0 }; this.look = { x: 0, y: 0 }; this.pressed = new Set(); this.lastLook = 0; this.enabled = false;
    const map = { ArrowUp: 'KeyW', ArrowDown: 'KeyS', ArrowLeft: 'KeyA', ArrowRight: 'KeyD' };
    addEventListener('keydown', e => { if (e.target.closest?.('button') && (e.code === 'Space' || e.code === 'Enter')) return; const c = map[e.code] ?? e.code; if (!e.repeat) this.pressed.add(c); this.keys.add(c); if (this.enabled && /Arrow|Space/.test(e.code)) e.preventDefault(); });
    addEventListener('keyup', e => this.keys.delete(map[e.code] ?? e.code)); addEventListener('blur', () => this.keys.clear());
    let drag = null; canvas.addEventListener('pointerdown', e => { if (!this.enabled) return; canvas.focus(); if (e.pointerType === 'mouse') canvas.requestPointerLock?.()?.catch?.(() => {}); drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; try { canvas.setPointerCapture(e.pointerId); } catch { /* released */ } });
    canvas.addEventListener('pointermove', e => { if (document.pointerLockElement === canvas) this.addLook(e.movementX, e.movementY); else if (drag?.id === e.pointerId) { const k = e.pointerType === 'touch' ? 2 : 1.4; this.addLook((e.clientX - drag.x) * k, (e.clientY - drag.y) * k); drag.x = e.clientX; drag.y = e.clientY; } });
    for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, () => { drag = null; });
    const stick = document.getElementById('stick'), knob = stick.firstElementChild; this.stick = { x: 0, y: 0 };
    const at = e => { const r = stick.getBoundingClientRect(); let x = (e.clientX - r.left - 65) / 48, y = (e.clientY - r.top - 65) / 48; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } this.stick.x = x; this.stick.y = y; knob.style.transform = `translate(${x * 42}px,${y * 42}px)`; };
    stick.addEventListener('pointerdown', e => { stick.setPointerCapture(e.pointerId); at(e); }); stick.addEventListener('pointermove', e => { if (stick.hasPointerCapture(e.pointerId)) at(e); }); for (const n of ['pointerup', 'pointercancel']) stick.addEventListener(n, () => { this.stick.x = this.stick.y = 0; knob.style.transform = ''; });
    if (matchMedia('(pointer: coarse)').matches) this.touch = true;
  }
  addLook(x, y) { this.look.x += Math.max(-120, Math.min(120, x)); this.look.y += Math.max(-120, Math.min(120, y)); this.lastLook = performance.now(); }
  read() { const k = c => (this.keys.has(c) ? 1 : 0); this.move.x = k('KeyD') - k('KeyA') + this.stick.x; this.move.y = k('KeyW') - k('KeyS') - this.stick.y; const l = Math.hypot(this.move.x, this.move.y); if (l > 1) { this.move.x /= l; this.move.y /= l; } if (!this.enabled) this.move.x = this.move.y = 0; this.run = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight'); }
  take(c) { const h = this.pressed.has(c); this.pressed.delete(c); return h; }
  end() { this.look.x = this.look.y = 0; this.pressed.clear(); }
}
