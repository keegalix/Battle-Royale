// Sea, river and lake: one flat-shaded surface with small moving facets, paler over the shallows, a band of foam along every shore, and a waterfall.
import * as THREE from 'three';
import { HALF, SEA, WORLD } from '../shared/constants.ts';
import { islandData } from '../world/island.ts';
import { CELL, GV, LAKE, POOL } from '../world/terrain.ts';
import { addHorizon } from './horizon.ts';
import type { Layer, Stage } from '../shared/view.ts';
import type { World } from '../shared/types.ts';

const STEP = 8;      // width of one facet near the eye, metres
const VERT = `uniform float t; uniform vec2 at; uniform float calm; varying vec3 w; varying float fogDepth;
  void main(){ vec3 p = position; p.xz += at; float d = distance(p.xz, cameraPosition.xz), a = calm * (1. - smoothstep(260., 700., d));
    p.y += a * (sin(p.x * .19 + t * .9) * .5 + sin(p.z * .23 - t * .75 + p.x * .07) * .5 + sin((p.x + p.z) * .41 + t * 1.3) * .28);
    w = p; vec4 m = viewMatrix * vec4(p, 1.); fogDepth = -m.z; gl_Position = projectionMatrix * m; }`;
const FRAG = `uniform sampler2D map; uniform vec3 amb, haze, light, glint; uniform float t, sea, density, night; varying vec3 w; varying float fogDepth;
  float h1(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f *= f * (3. - 2. * f); return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + vec2(1, 1)), f.x), f.y); }
  void main(){ vec4 q = texture2D(map, (w.xz + ${HALF}.) / ${WORLD}. * ${(GV - 1) / GV} + ${0.5 / GV}); bool far = max(abs(w.x), abs(w.z)) > ${HALF - 6}.; float depth = far ? 12. : q.r * 12. - 2., shore = far ? 40. : q.g * 40.;
    if (sea > .5 && !far && q.b > .015) discard;
    vec3 v = cameraPosition - w; float dist = length(v); v /= dist; vec3 n = normalize(cross(dFdx(w), dFdy(w))); if (n.y < 0.) n = -n; n = normalize(mix(n, vec3(0., 1., 0.), smoothstep(150., 600., dist)));
    vec3 c = mix(vec3(.31, .56, .50), vec3(.115, .33, .36), smoothstep(.1, 2.6, depth)); c = mix(c, vec3(.045, .175, .235), smoothstep(2., 9.5, depth));
    float tilt = n.x * light.x + n.z * light.z; c *= 1. + clamp(tilt * 3.2, -.22, .3) * (1. - .6 * night);
    float wide = n2(w.xz * .012 + t * .01); c *= .93 + .14 * smoothstep(.35, .65, wide);
    float grazing = pow(1. - max(dot(v, vec3(0., 1., 0.)), 0.), 4.); c = mix(c * amb, haze, grazing * .5);
    float spark = pow(max(dot(reflect(-v, n), light), 0.), 70.); c += glint * smoothstep(.12, .95, spark * (.45 + .9 * n2(w.xz * .55 + vec2(t * .5, -t * .35)))) * .5 * (1. - smoothstep(200., 900., dist));
    float ripple = n2(w.xz * .22 + vec2(t * .12, -t * .09)), lap = 1.1 + .55 * sin(t * .9 + ripple * 5.) + ripple * 1.1, foam = 1. - smoothstep(lap - .12, lap + .12, shore);
    float line = 4.6 + 1.1 * sin(t * .6 + ripple * 6.) + ripple * 2.; foam = max(foam, .5 * (1. - smoothstep(.1, .3 + .1 * ripple, abs(shore - line))) * step(.42, n2(w.xz * .09 - t * .05)) * step(shore, 9.));
    c = mix(c, vec3(.93, .87, .75) * amb, foam * .92); float a = mix(.62, .97, smoothstep(0., 2.4, depth)); a = max(a, foam);
    float fog = 1. - exp(-density * density * fogDepth * fogDepth); gl_FragColor = vec4(mix(c, haze, fog), max(a, fog));
    #include <colorspace_fragment>
  }`;

export function createWater(stage: Stage, world: World): Layer {
  const { land } = islandData(), n = GV * GV, data = new Uint8Array(n * 4), dist = new Float32Array(n).fill(99);
  // how deep, how far from the shore, and which water. Read smoothly by the shader
  for (let k = 0; k < n; k++) if (land.h[k] >= land.lev[k]) dist[k] = 0; const D = CELL, E = CELL * 1.414;
  // the shoreline runs between grid points, so the first ring starts from where it really crosses
  for (let j = 1; j < GV - 1; j++) for (let i = 1; i < GV - 1; i++) { const k = j * GV + i, w = land.lev[k] - land.h[k]; if (w <= 0) continue; for (const q of [k - 1, k + 1, k - GV, k + GV]) { const g = land.h[q] - land.lev[k]; if (g >= 0) dist[k] = Math.min(dist[k], CELL * w / (w + g + 1e-6)); } }
  for (let j = 1; j < GV; j++) for (let i = 1; i < GV - 1; i++) { const k = j * GV + i; dist[k] = Math.min(dist[k], dist[k - 1] + D, dist[k - GV] + D, dist[k - GV - 1] + E, dist[k - GV + 1] + E); }
  for (let j = GV - 2; j >= 0; j--) for (let i = GV - 2; i > 0; i--) { const k = j * GV + i; dist[k] = Math.min(dist[k], dist[k + 1] + D, dist[k + GV] + D, dist[k + GV + 1] + E, dist[k + GV - 1] + E); }
  for (let k = 0; k < n; k++) { data[k * 4] = Math.max(0, Math.min(255, (land.lev[k] - land.h[k] + 2) / 12 * 255)); data[k * 4 + 1] = Math.min(255, dist[k] / 40 * 255); data[k * 4 + 2] = Math.min(255, land.lev[k] / 20 * 255); data[k * 4 + 3] = 255; }
  const map = new THREE.DataTexture(data, GV, GV); map.minFilter = map.magFilter = THREE.LinearFilter; map.needsUpdate = true;
  const shared = { map: { value: map }, t: { value: 0 }, amb: { value: stage.amb }, haze: { value: stage.haze }, light: { value: stage.lightDir }, glint: { value: new THREE.Color(1, 0.9, 0.7) }, density: { value: 0.001 }, night: { value: 0 } };
  const material = (sea: number, calm: number) => new THREE.ShaderMaterial({ transparent: true, uniforms: { ...shared, at: { value: new THREE.Vector2() }, sea: { value: sea }, calm: { value: calm } }, vertexShader: VERT, fragmentShader: FRAG });
  // the sea: small squares round the eye, then ever larger rings to the horizon
  const P: number[] = [], I: number[] = [], ring = (half: number, step: number, hole: number, y: number) => { const m = Math.round(half * 2 / step); for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) { const x = -half + i * step, z = -half + j * step; if (Math.abs(x + step / 2) < hole && Math.abs(z + step / 2) < hole) continue; const k = P.length / 3; P.push(x, y, z, x, y, z + step, x + step, y, z, x + step, y, z + step); (i + j) & 1 ? I.push(k, k + 1, k + 2, k + 2, k + 1, k + 3) : I.push(k, k + 1, k + 3, k, k + 3, k + 2); } };
  ring(192, STEP, 0, SEA); ring(768, 64, 192, SEA - 0.02); ring(5120, 1024, 768 + 256, SEA - 0.05); ring(1024, 256, 768, SEA - 0.04);
  const build = () => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P.splice(0), 3)); g.setIndex(I.splice(0)); return g; };
  const seaMat = material(1, 0.16), sea = new THREE.Mesh(build(), seaMat); sea.frustumCulled = false; sea.renderOrder = 1; sea.name = 'isle-sea'; stage.scene.add(sea);
  // river and lake
  const pts = land.river.pts, cols = 7; pts.forEach((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], d = Math.hypot(b.x - a.x, b.z - a.z), nx = -(b.z - a.z) / d, nz = (b.x - a.x) / d, w = p.w + 5; for (let q = 0; q < cols; q++) { const s = (q / (cols - 1) * 2 - 1) * w; P.push(p.x + nx * s, p.level, p.z + nz * s); if (i && q) { const k = i * cols + q; (i + q) & 1 ? I.push(k - cols - 1, k, k - 1, k - cols - 1, k - cols, k) : I.push(k - cols - 1, k - cols, k - 1, k - cols, k, k - 1); } } });
  { const s = P.length / 3; P.push(POOL[0], pts[0].level, POOL[1]); for (let i = 0; i <= 14; i++) { const a = i / 14 * 6.2832; P.push(POOL[0] + Math.cos(a) * 25, pts[0].level, POOL[1] + Math.sin(a) * 25); if (i) I.push(s, s + i + 1, s + i); } }
  for (let z = LAKE.z - 136; z < LAKE.z + 136; z += STEP) for (let x = LAKE.x - 160; x < LAKE.x + 160; x += STEP) { let wet = false; for (const [a, b] of [[0, 0], [STEP, 0], [0, STEP], [STEP, STEP], [STEP / 2, STEP / 2]]) if (world.waterLevel(x + a, z + b) > 1) wet = true; if (!wet) continue; const k = P.length / 3, y = LAKE.level; P.push(x, y, z, x, y, z + STEP, x + STEP, y, z, x + STEP, y, z + STEP); I.push(k, k + 1, k + 2, k + 2, k + 1, k + 3); }
  const inMat = material(0, 0.055), inland = new THREE.Mesh(build(), inMat); inland.renderOrder = 1.1; inland.name = 'isle-river'; stage.scene.add(inland);
  // Veil Falls: a sheet that follows the rock face, with streaks running down
  { const F: number[] = [], A: number[] = [], x = POOL[0], rows: [number, number][] = []; for (let z = -478; z <= -441; z += 2) rows.push([z, 0]); let top = 0; rows.forEach(r => { r[1] = Math.max(world.ground(x - 2, r[0]), world.ground(x + 2, r[0]), world.ground(x, r[0]), pts[0].level - 0.3) + 0.55; }); rows.forEach((r, i) => { if (!i) return; const a = rows[i - 1], l = Math.hypot(r[0] - a[0], r[1] - a[1]), w0 = 2.4 + i * 0.09, w1 = w0 + 0.09; for (const [u, v] of [[-1, 0], [1, 0], [-1, 1], [1, 0], [1, 1], [-1, 1]]) { const q = v ? r : a; F.push(x + u * (v ? w1 : w0), q[1], q[0] + (q[0] > -462 ? 0.9 : 0)); A.push(u, top + v * l); } top += l; });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(F, 3)); g.setAttribute('a', new THREE.Float32BufferAttribute(A, 2));
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: shared, vertexShader: 'attribute vec2 a; varying vec2 q; varying float fogDepth; void main(){ q=a; vec4 m=modelViewMatrix*vec4(position,1.); fogDepth=-m.z; gl_Position=projectionMatrix*m; }', fragmentShader: 'uniform vec3 amb,haze; uniform float t,density; varying vec2 q; varying float fogDepth; float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); } void main(){ float c=floor((q.x+1.)*5.5), e=abs(q.x); if(e>.86+.14*sin(q.y*.7+c)) discard; float s=fract(q.y*.085-t*(.55+h(vec2(c,1.))*.35)+h(vec2(c,7.))); vec3 k=mix(vec3(.42,.66,.64),vec3(.95,.9,.8),step(.52,s)*.8+step(.86,e)*.2); k=mix(k*amb,haze,1.-exp(-density*density*fogDepth*fogDepth)); gl_FragColor=vec4(k,1.);\n#include <colorspace_fragment>\n}' })); m.name = 'isle-falls'; stage.scene.add(m); }
  const drift = addHorizon(stage), at = seaMat.uniforms.at.value as THREE.Vector2;
  return { update(f) { shared.t.value = f.t; shared.density.value = (stage.scene.fog as THREE.FogExp2).density; shared.night.value = stage.night; shared.glint.value.setRGB(1, 0.86, 0.62).multiplyScalar(1 - stage.night * 0.72); at.set(Math.round(f.eye.x / 64) * 64, Math.round(f.eye.z / 64) * 64); drift(f.t); } };
}
