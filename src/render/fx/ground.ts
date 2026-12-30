// Flat things on surfaces: the marks bullets and blasts leave, and rings on water and in dust.
import * as THREE from 'three';
import type { Stage } from '../../shared/view.ts';
import { toon } from '../look/style.js';
import { MOST, type RGB } from './data.ts';
import { Instances, rnd, shining } from './pools.ts';
import { hoop, mark } from './shapes.ts';

/** Marks stay where they are and fade by themselves, so nothing is sent to the graphics card unless one is added. */
export class Marks {
  private it: Instances; private next = 0; private time = { value: 0 }; private dirty = false; private until = 0;
  constructor(stage: Stage) {
    const m = toon({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }) as THREE.MeshToonMaterial; // A place and size, B the way it faces and its turn, C rim and when it was made, D hole and how long it stays
    m.onBeforeCompile = s => { s.uniforms.now = this.time; s.vertexShader = 'attribute vec4 iA, iB, iC, iD; attribute float k; uniform float now; varying vec4 vB;\n' + s.vertexShader.replace('#include <beginnormal_vertex>', 'vec3 objectNormal = iB.xyz;').replace('#include <begin_vertex>', `vec3 mu = abs(iB.y) > .9 ? vec3(1., 0., 0.) : vec3(0., 1., 0.), mt = normalize(cross(mu, iB.xyz)), mb = cross(iB.xyz, mt); float mc = cos(iB.w), ms = sin(iB.w); vec2 mq = mat2(mc, ms, -ms, mc) * position.xy; float left = 1. - (now - iC.w) / iD.w; vB = vec4(mix(iD.rgb, iC.rgb, k), left > 0. ? min(1., left * 4.) * mix(1., .55, k) : 0.); vec3 transformed = left > 0. ? iA.xyz + (mt * mq.x + mb * mq.y) * iA.w + iB.xyz * .014 : vec3(0.);`);
      s.fragmentShader = 'varying vec4 vB;\n' + s.fragmentShader.replace('#include <color_fragment>', 'diffuseColor = vB;'); }; m.customProgramCacheKey = () => 'fx-mark'; this.it = new Instances(mark(), m, MOST.marks[2]); this.it.mesh.renderOrder = 2; this.it.mesh.receiveShadow = true; stage.scene.add(this.it.mesh);
  }
  clear() { this.it.n = 0; this.next = 0; this.it.send(); }
  add(x: number, y: number, z: number, nx: number, ny: number, nz: number, size: number, rim: RGB, hole: RGB, stay: number) { const j = this.next * 16, d = this.it.d; this.next = (this.next + 1) % this.it.cap; this.it.n = Math.max(this.it.n, this.next || this.it.cap); d[j] = x; d[j + 1] = y; d[j + 2] = z; d[j + 3] = size; d[j + 4] = nx; d[j + 5] = ny; d[j + 6] = nz; d[j + 7] = rnd() * 6.28; d[j + 8] = rim[0]; d[j + 9] = rim[1]; d[j + 10] = rim[2]; d[j + 11] = this.time.value; d[j + 12] = hole[0]; d[j + 13] = hole[1]; d[j + 14] = hole[2]; d[j + 15] = stay; this.until = Math.max(this.until, this.time.value + stay); this.dirty = true; }
  /** a door has moved: its marks would hang in the air */
  wipe(x: number, y: number, z: number, r: number) { const d = this.it.d; for (let i = 0; i < this.it.n; i++) { const j = i * 16, a = d[j] - x, b = d[j + 1] - y, c = d[j + 2] - z; if (a * a + b * b + c * c < r * r && d[j + 15] > 0.02) { d[j + 15] = 0.01; this.dirty = true; } } }
  update(dt: number) { this.time.value += dt; if (this.dirty) { this.dirty = false; this.it.send(); } if (this.it.mesh.visible && this.time.value > this.until) { this.it.mesh.visible = false; this.it.n = 0; this.next = 0; } }
}

const RN = 10;
/** how high the waves of src/render/water.ts stand at a place, for waves of 1 m. A ring that stays flat would be under water half of the time */
export const wave = (x: number, z: number, t: number) => Math.sin(x * 0.19 + t * 0.9) * 0.5 + Math.sin(z * 0.23 - t * 0.75 + x * 0.07) * 0.5 + Math.sin((x + z) * 0.41 + t * 1.3) * 0.28;
/** Rings that widen and fade: ripples, and the wave in the dust round a blast. */
export class Rings {
  private it: Instances; private s: Float32Array; private n = 0; private amb = { value: null as THREE.Color | null };
  constructor(stage: Stage, cap = 70) {
    this.amb.value = stage.amb; const m = shining('attribute float k; uniform vec3 amb; varying vec4 c; void main() { vec3 p = iA.xyz + position * (iA.w - (1. - k) * iB.x); c = vec4(iC.rgb * amb, iC.a); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }', 'varying vec4 c; void main() { gl_FragColor = c;\n#include <colorspace_fragment>\n}', { transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { amb: this.amb }, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -6 });
    this.it = new Instances(hoop(), m, cap); this.it.mesh.renderOrder = 2.5; this.s = new Float32Array(cap * RN); stage.scene.add(this.it.mesh);
  }
  clear() { this.n = 0; }
  /** from radius a to b in `life` seconds, `wide` metres across; `waves` is their height in metres where it floats on water */
  add(x: number, y: number, z: number, a: number, b: number, life: number, wide: number, alpha: number, c: RGB, waves = 0) { const k = this.n < this.it.cap ? this.n++ : Math.floor(rnd() * this.n), i = k * RN, s = this.s, j = k * 16, d = this.it.d; s[i] = x; s[i + 1] = y; s[i + 2] = z; s[i + 3] = a; s[i + 4] = b; s[i + 5] = life; s[i + 6] = 0; s[i + 7] = wide; s[i + 8] = alpha; s[i + 9] = waves; d[j + 8] = c[0]; d[j + 9] = c[1]; d[j + 10] = c[2]; }
  update(dt: number, t = 0) {
    const s = this.s, d = this.it.d; let n = this.n; for (let k = 0; k < n; k++) { const i = k * RN, j = k * 16; if ((s[i + 6] += dt) >= s[i + 5]) { n--; if (k < n) { s.copyWithin(i, n * RN, n * RN + RN); d.copyWithin(j, n * 16, n * 16 + 16); k--; } continue; } const u = s[i + 6] / s[i + 5], r = s[i + 3] + (s[i + 4] - s[i + 3]) * (1 - (1 - u) * (1 - u)); d[j] = s[i]; d[j + 1] = s[i + 1] + (s[i + 9] ? s[i + 9] * wave(s[i], s[i + 2], t) + 0.02 : 0); d[j + 2] = s[i + 2]; d[j + 3] = r; d[j + 4] = Math.min(r, s[i + 7]); d[j + 11] = s[i + 8] * (1 - u); } this.n = this.it.n = n; this.it.send();
  }
}
