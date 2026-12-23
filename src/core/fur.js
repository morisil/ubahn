import * as THREE from 'three';

const TIME = { value: 0 };
export const tickFur = t => { TIME.value = t; };

/**
 * Shell fur: the skin is drawn as many thin instanced layers pushed outward along the normal, each keeping only
 * the texels that belong to a strand. Works on static and skinned geometry. Per-vertex attributes:
 * `furLen` scales strand length, `color` tints it.
 */
export function furMaterial({ shells = 22, length = 0.03, density = 260, root = 0.35, droop = 0.5, curl = 0.25, thick = 0.85, color = 0xffffff, sheen = 0.5, sheenColor = 0xffffff, stripes = 0, roughness = 0.85 } = {}) {
  const mat = new THREE.MeshPhysicalMaterial({ color, roughness, vertexColors: true, sheen, sheenColor, sheenRoughness: 0.45 });
  const u = mat.userData.fur = {
    uFurLen: { value: length }, uShells: { value: shells }, uDensity: { value: density }, uRoot: { value: root }, uDroop: { value: droop },
    uCurl: { value: curl }, uThick: { value: thick }, uStripes: { value: stripes }, uFade: { value: 1 }, uTime: TIME, uWind: { value: 0 },
  };
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.vertexShader = `uniform float uFurLen, uShells, uDroop, uCurl, uTime, uWind; attribute float furLen; varying vec3 vFurPos; varying vec3 vFurN; varying float vH; varying float vFurL;\n` + s.vertexShader
      .replace('#include <begin_vertex>', `
        vH = float( gl_InstanceID ) / uShells; vH = 1.0 - vH - 1.0 / uShells;
        vFurPos = position; vFurN = normal; vFurL = furLen;
        vec3 comb = vec3( sin( position.z * 37.0 + position.x * 23.0 ), -1.3, cos( position.x * 31.0 - position.y * 29.0 ) ) * uDroop;
        comb.xz += uWind * vec2( sin( uTime * 2.1 + position.x * 9.0 ), cos( uTime * 1.7 + position.z * 11.0 ) );
        comb -= normal * dot( comb, normal );
        vec3 transformed = position + ( normal * vH + comb * vH * vH * 0.6 ) * uFurLen * furLen;`);
    s.fragmentShader = `uniform float uShells, uDensity, uRoot, uCurl, uThick, uStripes, uFade; varying vec3 vFurPos; varying vec3 vFurN; varying float vH; varying float vFurL;
      vec3 furHash( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * vec3( .1031, .1030, .0973 ) ); q += dot( q, q.yxz + 33.33 ); return fract( ( q.xxy + q.yzz ) * q.zyx ); }\n` + s.fragmentShader
      .replace('#include <map_fragment>', `
        vec3 an = abs( vFurN ); vec2 fp = an.x > an.y && an.x > an.z ? vFurPos.zy : an.y > an.z ? vFurPos.xz : vFurPos.xy;
        float clump = furHash( floor( fp * uDensity * 0.16 ) + 7.0 ).x;
        fp += uCurl * vH * vec2( sin( clump * 6.28 + vH * 3.0 ), cos( clump * 6.28 + vH * 2.0 ) ) / uDensity * 1.6;
        vec2 cell = fp * uDensity, id = floor( cell ); vec3 rnd = furHash( id );
        float d = length( fract( cell ) - 0.5 - ( rnd.xy - 0.5 ) * 0.5 ), hgt = 0.45 + 0.55 * rnd.z;
        if ( vH > 0.001 && ( vFurL < 0.02 || d > uThick * ( 1.0 - vH / hgt ) ) ) discard;
        if ( uFade < 0.999 && furHash( id + 91.0 ).y > uFade ) discard;
        float shade = mix( uRoot, 1.12, smoothstep( 0.0, 0.85, vH ) );
        if ( vFurL < 0.02 ) shade = 1.0;
        else shade *= 0.82 + 0.36 * rnd.x;
        if ( uStripes > 0.0 ) shade *= mix( 1.0, 0.62 + 0.38 * smoothstep( -0.25, 0.35, sin( vFurPos.x * 26.0 + 2.2 * sin( vFurPos.z * 9.0 + vFurPos.y * 7.0 ) ) ), uStripes );
        diffuseColor.rgb *= shade;`);
  };
  mat.customProgramCacheKey = () => 'fur';
  return mat;
}
/** Turns a geometry (position, normal, optional color/furLen/skin attributes) into an instanced shell geometry. */
export function shellGeometry(src, shells) {
  const g = new THREE.InstancedBufferGeometry();
  for (const [k, a] of Object.entries(src.attributes)) g.setAttribute(k, a);
  if (src.index) g.setIndex(src.index);
  const n = src.attributes.position.count;
  if (!g.attributes.furLen) g.setAttribute('furLen', new THREE.BufferAttribute(new Float32Array(n).fill(1), 1));
  if (!g.attributes.color) g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3));
  g.instanceCount = shells;
  src.computeBoundingSphere(); g.boundingSphere = src.boundingSphere.clone(); g.boundingSphere.radius += 0.1;
  src.computeBoundingBox(); g.boundingBox = src.boundingBox.clone();
  return g;
}
export function furMesh(src, opts) {
  const mat = furMaterial(opts), m = new THREE.Mesh(shellGeometry(src, opts.shells ?? 22), mat);
  m.receiveShadow = true; m.castShadow = false; m.userData.fur = true;
  return m;
}

/** Fewer layers for fur that is far away; called once per frame. */
export function lodFur(meshes, camera) {
  const near = new Map();
  for (const m of meshes) { if (!m.visible) continue; m.updateWorldMatrix(true, false); P.copy(m.geometry.boundingSphere.center).applyMatrix4(m.matrixWorld); const d = Math.max(0, P.distanceTo(camera.position) - m.geometry.boundingSphere.radius); if (d < (near.get(m.material) ?? 1e9)) near.set(m.material, d); }
  for (const m of meshes) { const d = near.get(m.material); if (d === undefined) continue; m.userData.max ??= m.geometry.instanceCount; const n = Math.round(m.userData.max * THREE.MathUtils.clamp(1.12 - d * 0.14, 0.42, 1)); m.geometry.instanceCount = n; m.material.userData.fur.uShells.value = n; }
}
const P = new THREE.Vector3();
