import * as THREE from 'three';
import { canvasTexture, noise2D, rng } from '../core/materials.js';
import { asset } from '../core/assets.js';

/**
 * An original homage to the giant rose that fills a room: modelled in 3D and rendered once into a canvas.
 * Put your own photo of the reproduction at public/custom/rose.jpg and it is used instead.
 */
export async function rosePainting(renderer) {
  try {
    const t = await new THREE.TextureLoader().loadAsync(asset('custom/rose.jpg'));
    t.colorSpace = THREE.SRGBColorSpace; return t;
  } catch { /* no custom photo */ }
  const s = new THREE.Scene(); s.background = new THREE.Color('#cdbf9f');
  const cam = new THREE.PerspectiveCamera(38, 4 / 3, 0.1, 30); cam.position.set(0, 1.45, 6.1); cam.lookAt(0, 1.3, 0);
  const m = (c, r = 0.9) => new THREE.MeshStandardMaterial({ color: c, roughness: r, side: THREE.DoubleSide });
  const plane = (mat, w, h, x, y, z, rx, ry) => { const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); p.position.set(x, y, z); p.rotation.set(rx, ry, 0); p.receiveShadow = true; s.add(p); };
  const planks = canvasTexture(512, 512, (g, w, h) => { const r = rng(4); for (let i = 0; i < 12; i++) { g.fillStyle = `hsl(${20 + r() * 6},48%,${24 + r() * 7}%)`; g.fillRect(i * w / 12, 0, w / 12 - 2, h); } });
  plane(new THREE.MeshStandardMaterial({ map: planks, roughness: 0.6 }), 4.2, 5, 0, 0, 0, -Math.PI / 2, 0);
  plane(m('#e4dcc6'), 4.2, 5, 0, 2.9, 0, Math.PI / 2, 0);
  plane(m('#d8c7a2'), 4.2, 2.9, 0, 1.45, -2.2, 0, 0); plane(m('#cdb78c'), 5, 2.9, 2.1, 1.45, 0, 0, -Math.PI / 2);
  plane(m('#cdb78c'), 5, 0.8, -2.1, 0.4, 0, 0, Math.PI / 2); plane(m('#cdb78c'), 5, 0.4, -2.1, 2.7, 0, 0, Math.PI / 2); plane(m('#cdb78c'), 2, 2.9, -2.1, 1.45, -1.5, 0, Math.PI / 2);
  for (const [x0, y, z, w, h, d] of [[-2.05, 0.8, 0.75, 0.1, 0.06, 2.6], [-2.05, 2.5, 0.75, 0.1, 0.06, 2.6], [-2.05, 1.65, 0.75, 0.05, 1.7, 0.06], [-2.05, 1.65, -0.5, 0.08, 1.7, 0.08], [0, 0.09, -2.17, 4.2, 0.18, 0.05]]) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m('#f1ead6')); b.position.set(x0, y, z); s.add(b);
  }
  // Petals spiral outwards at the golden angle and open wider the further out they are.
  const N = 52, U = 16, V = 16, petal = [];
  for (let i = 0; i < N; i++) {
    const t = i / (N - 1), az = i * 2.39996, r0 = 0.03 + 0.74 * Math.pow(t, 0.85), open = 0.05 + 1.12 * Math.pow(t, 1.5), H = 0.72 + 0.62 * Math.sqrt(t), W = 1.9 - t * 0.95;
    const g = new THREE.PlaneGeometry(1, 1, U, V), p = g.attributes.position;
    for (let k = 0; k < p.count; k++) {
      const u = p.getX(k) * 2, w = p.getY(k) + 0.5, a = az + u * W * 0.5 * Math.pow(Math.sin(Math.min(1, w * 1.25 + 0.12) * Math.PI / 2), 0.7);
      const lean = open * w * w, curlOut = 0.2 * t * Math.pow(w, 5), edge = 1 - 0.2 * Math.pow(Math.abs(u), 3) * w;
      const r = r0 * (0.35 + 0.65 * Math.sin(w * Math.PI / 2)) + H * Math.sin(lean) * 0.85 + curlOut;
      p.setXYZ(k, Math.cos(a) * r, -0.55 + H * w * Math.cos(lean * 0.75) * edge * 1.3 - curlOut * 0.6 - t * 0.35 + 0.02 * Math.sin(u * 5 + i), Math.sin(a) * r);
    }
    g.computeVertexNormals(); petal.push(g);
  }
  petal.forEach((g, i) => {
    const t = i / N, mesh = new THREE.Mesh(g, new THREE.MeshPhysicalMaterial({ color: new THREE.Color().setHSL(0.985, 0.88, 0.2 + 0.13 * t), roughness: 0.55, sheen: 1, sheenColor: 0xff8a8a, sheenRoughness: 0.4, side: THREE.DoubleSide }));
    mesh.castShadow = mesh.receiveShadow = true; mesh.position.set(0, 1.42, -0.2); mesh.rotation.set(0.95, 0.25, 0); mesh.scale.setScalar(1.18); s.add(mesh);
  });
  const sun = new THREE.DirectionalLight('#ffe6bd', 3.4); sun.position.set(-4, 2.6, 3); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.radius = 6;
  Object.assign(sun.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3 }); s.add(sun, new THREE.HemisphereLight('#fff3dd', '#7a4a33', 1.15));
  const W = 1024, H = 768, rt = new THREE.WebGLRenderTarget(W, H, { samples: 4, colorSpace: THREE.SRGBColorSpace });
  renderer.setRenderTarget(rt); renderer.render(s, cam);
  const px = new Uint8Array(W * H * 4); renderer.readRenderTargetPixels(rt, 0, 0, W, H, px); renderer.setRenderTarget(null); rt.dispose();
  // Brush the render into small dabs so it reads as oil paint.
  const n = noise2D(2), r = rng(8);
  return canvasTexture(W, H, g => {
    const at = (x, y) => { const i = ((H - 1 - Math.min(H - 1, Math.max(0, y | 0))) * W + Math.min(W - 1, Math.max(0, x | 0))) * 4; return [px[i], px[i + 1], px[i + 2]]; };
    g.fillStyle = '#7a3a30'; g.fillRect(0, 0, W, H); g.lineCap = 'round';
    for (const [size, count] of [[13, 16000], [6, 42000], [3, 60000]]) for (let k = 0; k < count; k++) {
      const x = r() * W, y = r() * H, c = at(x, y), a = n(x / 90, y / 90, 3) * 9, l = size * (0.7 + r());
      const j = (r() - 0.5) * 12; g.strokeStyle = `rgba(${c[0] + j},${c[1] + j},${c[2] + j},.8)`; g.lineWidth = size * 0.55;
      g.beginPath(); g.moveTo(x - Math.cos(a) * l, y - Math.sin(a) * l); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
    }
  });
}

/** A stylised network poster in the colours of the Berlin lines. */
export const networkPoster = () => canvasTexture(700, 980, (g, w, h) => {
  g.fillStyle = '#efe7d2'; g.fillRect(0, 0, w, h); g.fillStyle = '#1d3f7a'; g.fillRect(0, 0, w, 150);
  g.fillStyle = '#fff'; g.font = '900 92px Helvetica, Arial, sans-serif'; g.fillText('U-Bahn', 40, 108); g.font = '500 30px Helvetica, Arial'; g.fillText('Netzplan Berlin', 420, 104);
  g.lineWidth = 13; g.lineJoin = g.lineCap = 'round';
  const L = [['#62ab3e', [[60, 650], [250, 650], [330, 590], [620, 590]]], ['#e2372f', [[90, 560], [200, 560], [300, 470], [430, 470], [470, 400], [560, 300]]], ['#0a9a8f', [[150, 760], [230, 700], [330, 650]]],
    ['#f7d40a', [[330, 800], [330, 640]]], ['#7a5238', [[380, 480], [470, 480], [650, 420]]], ['#8c6cab', [[330, 220], [330, 860]]], ['#4e96c3', [[80, 260], [190, 360], [250, 560], [350, 700], [560, 860]]], ['#1c4a93', [[460, 210], [440, 470], [440, 640], [520, 720]]], ['#f08d12', [[90, 720], [200, 610], [260, 480], [400, 330], [560, 230]]]];
  for (const [c, p] of L) { g.strokeStyle = c; g.beginPath(); p.forEach((q, i) => i ? g.lineTo(...q) : g.moveTo(...q)); g.stroke(); for (const q of p) { g.fillStyle = '#fff'; g.beginPath(); g.arc(...q, 8, 0, 7); g.fill(); g.lineWidth = 3; g.strokeStyle = '#222'; g.stroke(); g.lineWidth = 13; g.strokeStyle = c; } }
  g.fillStyle = '#fff'; g.strokeStyle = '#111'; g.lineWidth = 6; g.beginPath(); g.arc(440, 474, 17, 0, 7); g.fill(); g.stroke(); g.fillStyle = '#111'; g.font = '800 30px Helvetica, Arial'; g.fillText('Alexanderplatz', 466, 514);
  g.setLineDash([4, 14]); g.lineWidth = 9; g.strokeStyle = '#d02c62'; g.beginPath(); g.moveTo(440, 474); g.bezierCurveTo(560, 420, 640, 300, 640, 200); g.stroke(); g.setLineDash([]); g.fillStyle = '#d02c62'; g.font = 'italic 700 28px Georgia'; g.fillText('→ Szczecin?', 520, 192);
});
/** The rainbow peace flag. For another language, change the word. */
export const peaceFlag = (word = 'PACE') => canvasTexture(1200, 800, (g, w, h) => {
  ['#6b2c91', '#23408f', '#2f9fd8', '#1f9a48', '#fbd51f', '#f08322', '#d8232a'].forEach((c, i) => { g.fillStyle = c; g.fillRect(0, i * h / 7, w, h / 7 + 1); });
  g.fillStyle = '#fff'; g.font = '900 250px Helvetica, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(word, w / 2, h / 2 + 8, w * 0.8);
  g.globalAlpha = 0.06; for (let i = 0; i < w; i += 3) { g.fillStyle = i % 2 ? '#000' : '#fff'; g.fillRect(i, 0, 1, h); } g.globalAlpha = 1;
});

export const tramPoster = () => canvasTexture(700, 980, (g, w, h) => {
  const s = g.createLinearGradient(0, 0, 0, h); s.addColorStop(0, '#1b2b45'); s.addColorStop(0.55, '#c9674b'); s.addColorStop(0.75, '#f0bd77'); g.fillStyle = s; g.fillRect(0, 0, w, h);
  g.fillStyle = '#152033'; for (let i = 0; i < 9; i++) { const x = i * 84, t = 120 + (i * 73) % 150; g.fillRect(x, 640 - t, 80, t + 60); g.beginPath(); g.moveTo(x, 640 - t); g.lineTo(x + 40, 590 - t); g.lineTo(x + 80, 640 - t); g.fill(); g.fillStyle = '#f6cf7a'; for (let k = 0; k < 4; k++) if ((i + k) % 3) g.fillRect(x + 14 + (k % 2) * 34, 664 - t + (k >> 1) * 46, 18, 26); g.fillStyle = '#152033'; }
  g.fillStyle = '#2a1d22'; g.fillRect(0, 690, w, 290); g.strokeStyle = '#e8c98e'; g.lineWidth = 6; g.beginPath(); g.moveTo(270, 980); g.lineTo(330, 690); g.moveTo(470, 980); g.lineTo(400, 690); g.stroke();
  g.fillStyle = '#b3202b'; g.beginPath(); g.roundRect(215, 440, 300, 360, 46); g.fill(); g.fillStyle = '#efe5cd'; g.fillRect(215, 600, 300, 60); g.fillStyle = '#22303f'; g.beginPath(); g.roundRect(240, 480, 250, 116, 18); g.fill(); g.fillStyle = '#ffe9a8'; for (const x of [262, 468]) { g.beginPath(); g.arc(x, 716, 20, 0, 7); g.fill(); }
  g.beginPath(); g.arc(365, 628, 34, 0, 7); g.fill(); g.fillStyle = '#7d1119'; g.font = '900 46px Helvetica, Arial'; g.textAlign = 'center'; g.fillText('1', 365, 645); g.fillStyle = '#f7ead0'; g.font = '900 88px Georgia'; g.fillText('SZCZECIN', w / 2, 130); g.font = 'italic 40px Georgia'; g.fillText('miasto tramwajów', w / 2, 188);
});
/** Enamel station sign: a U-Bahn "U", which in Polish also means "at": "U Alana" is "at Alan's". */
export const enamelSign = (text, { u = true, w = 1400, h = 300 } = {}) => canvasTexture(w, h, g => {
  g.fillStyle = '#f3f0e6'; g.fillRect(0, 0, w, h); let x = 60;
  if (u) { g.fillStyle = '#123f8c'; g.fillRect(40, 40, h - 80, h - 80); g.fillStyle = '#fff'; g.font = `900 ${h * 0.68}px Helvetica, Arial, sans-serif`; g.textAlign = 'center'; g.fillText('U', 40 + (h - 80) / 2, h * 0.74); x = h + 30; }
  g.fillStyle = '#14161a'; g.textAlign = u ? 'left' : 'center'; g.font = `700 ${h * 0.5}px Helvetica, Arial, sans-serif`; g.fillText(text, u ? x : w / 2, h * 0.68);
  g.strokeStyle = '#1b2230'; g.lineWidth = 12; g.strokeRect(6, 6, w - 12, h - 12);
});
