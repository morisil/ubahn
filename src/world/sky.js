import * as THREE from 'three';

/** Procedural sky from deep night (0) over a long dawn (0.5) to clear morning (1). */
export function createSky() {
  const u = { uT: { value: 0 }, uSun: { value: new THREE.Vector3(0.3, 0.05, -1).normalize() }, uMoon: { value: new THREE.Vector3(-0.62, 0.45, 0.64).normalize() }, uTime: { value: 0 } };
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: true, fog: false, uniforms: u,
    vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * mat4( mat3( modelViewMatrix ) ) * vec4( position, 1.0 ); gl_Position = p.xyww; }',
    fragmentShader: `
      varying vec3 vD; uniform float uT, uTime; uniform vec3 uSun, uMoon;
      float h( vec2 p ){ p = fract( p * vec2( 123.34, 456.21 ) ); p += dot( p, p + 45.32 ); return fract( p.x * p.y ); }
      float n( vec2 p ){ vec2 i = floor( p ), f = fract( p ); f = f*f*(3.-2.*f); return mix( mix( h(i), h(i+vec2(1,0)), f.x ), mix( h(i+vec2(0,1)), h(i+vec2(1,1)), f.x ), f.y ); }
      float fbm( vec2 p ){ float s = 0., a = .5; for( int i=0;i<6;i++ ){ s += a*n(p); p = mat2(1.6,1.2,-1.2,1.6)*p; a *= .5; } return s; }
      void main(){
        vec3 d = normalize( vD ); float y = max( d.y, 0.0 ), sd = max( dot( d, uSun ), 0.0 ), dawn = smoothstep( .12, .5, uT ), day = smoothstep( .55, 1., uT );
        vec3 zen = mix( mix( vec3(.006,.011,.032), vec3(.045,.085,.21), dawn ), vec3(.12,.27,.58), day );
        vec3 hor = mix( mix( vec3(.022,.034,.07), vec3(.62,.36,.33), dawn ), vec3(.62,.74,.86), day );
        vec3 mid = mix( mix( vec3(.012,.02,.05), vec3(.24,.22,.38), dawn ), vec3(.33,.5,.76), day );
        vec3 c = mix( hor, mid, smoothstep( 0., .22, y ) ); c = mix( c, zen, smoothstep( .12, .75, y ) );
        vec3 warm = mix( vec3(1.,.42,.16), vec3(1.,.82,.58), day );
        c += warm * dawn * ( pow( sd, 5. ) * .32 * exp( -y * 4. ) + pow( sd, 60. ) * .7 + smoothstep( .99965, .99985, sd ) * 26. );
        vec2 q = d.xz / ( d.y + .12 ); float w = fbm( q * vec2( .55, 1.3 ) + uTime * .004 ), cl = smoothstep( .47, .78, w + .1 * fbm( q * 4. ) ) * smoothstep( .015, .16, d.y );
        vec3 lit = mix( mix( vec3(.03,.04,.075), vec3(.95,.5,.38), dawn ), vec3(1.), day ) * ( .55 + .75 * pow( sd, 2. ) + .25 * day ), sh = mix( mix( vec3(.012,.017,.035), vec3(.3,.23,.34), dawn ), vec3(.6,.68,.8), day );
        c = mix( c, mix( sh, lit, smoothstep( .75, .45, w ) ), cl * .8 );
        float night = 1. - smoothstep( .1, .45, uT );
        vec2 g = vec2( atan( d.z, d.x ) * 90., d.y * 190. ), id = floor( g ); float s = h( id );
        c += night * ( 1. - cl ) * step( .985, s ) * smoothstep( .32, .0, length( fract( g ) - .5 ) ) * ( .3 + .7 * h( id + 3. ) ) * ( .7 + .3 * sin( uTime * 3. + s * 900. ) ) * smoothstep( .03, .25, d.y ) * vec3(.85,.92,1.2) * 1.2;
        float md = dot( d, uMoon ); float disc = smoothstep( .99955, .99965, md );
        c += night * ( disc * vec3(3.2,3.1,2.8) * ( .72 + .35 * fbm( d.xy * 160. ) ) + pow( max( md, 0. ), 900. ) * .5 * vec3(.7,.8,1.) + pow( max( md, 0. ), 24. ) * .035 * vec3(.6,.7,1.) );
        if ( d.y < 0. ) c = mix( hor, hor * .55, smoothstep( 0., -.3, d.y ) );
        gl_FragColor = vec4( c, 1. );
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(400, 48, 32), mat); mesh.frustumCulled = false; mesh.renderOrder = -10; mesh.name = 'sky';
  const horizon = (t, out) => { const A = new THREE.Color(0.022, 0.034, 0.07), B = new THREE.Color(0.5, 0.33, 0.34), C = new THREE.Color(0.6, 0.71, 0.82), s = (a, b, x) => THREE.MathUtils.smoothstep(x, a, b); return out.copy(A).lerp(B, s(0.12, 0.5, t)).lerp(C, s(0.55, 1, t)); };
  return { mesh, u, horizon };
}
