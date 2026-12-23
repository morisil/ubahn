import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const asset = p => new URL(import.meta.env.BASE_URL + p, document.baseURI).href;
const gltf = new GLTFLoader();
export const loadGLB = name => gltf.loadAsync(asset(`assets/models/${name}.glb`));

/** Loads a static prop and merges it down to one mesh per material. */
export async function loadProp(name) {
  const { scene } = await loadGLB(name);
  scene.updateMatrixWorld(true);
  const groups = new Map();
  scene.traverse(m => {
    if (!m.isMesh) return;
    const g = m.geometry.clone().applyMatrix4(m.matrixWorld);
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    for (const k of ['position', 'normal', 'uv']) if (g.attributes[k]?.normalized || !(g.attributes[k]?.array instanceof Float32Array)) {
      const a = g.attributes[k], f = new Float32Array(a.count * a.itemSize);
      for (let i = 0; i < a.count; i++) for (let c = 0; c < a.itemSize; c++) f[i * a.itemSize + c] = a.getComponent(i, c);
      g.setAttribute(k, new THREE.BufferAttribute(f, a.itemSize));
    }
    if (!groups.has(m.material)) groups.set(m.material, []);
    groups.get(m.material).push(g);
  });
  const out = new THREE.Group(); out.name = name;
  for (const [mat, list] of groups) {
    const mesh = new THREE.Mesh(list.length > 1 ? mergeGeometries(list) : list[0], mat);
    mesh.castShadow = !mat.transparent; mesh.receiveShadow = true; mesh.name = mat.name;
    out.add(mesh);
  }
  return out;
}
/** Clones a prop for a zone, with its own materials so each zone can assign its own reflections. */
export function place(prop, x, y, z, { ry = 0, s = 1 } = {}) {
  const g = prop.clone();
  g.traverse(m => { if (m.isMesh) m.material = m.material.clone(); });
  g.position.set(x, y, z); g.rotation.y = ry; g.scale.setScalar(s);
  return g;
}
