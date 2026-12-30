// The small things all effects are made of. Each kind is one draw call however many there are, lives in one flat array, and costs no memory while playing.
import * as THREE from 'three';
import type { Stage } from '../../shared/view.ts';
import { toon } from '../look/style.js';
import { gustAt } from '../motion/wind.ts';
import type { RGB } from './data.ts';

/** quick dice for looks only. Never for anything that matters in a match */
let seed = 0x2f6e2b1; export const rnd = () => { seed = Math.imul(seed ^ (seed >>> 15), 0x2c1b3c6d) + 0x6d2b79f5 | 0; return ((seed ^ (seed >>> 13)) >>> 0) / 4294967296; };
export const between = (a: number, b: number) => a + (b - a) * rnd();

/** The slice of depth that belongs to the weapon in first person, as in viewmodel.ts: what is drawn in it is never cut by a wall. */
const SLICE = 0.06;
export function inSlice(gl: WebGLRenderingContext | WebGL2RenderingContext, m: THREE.Mesh, order: number) { m.renderOrder = order; m.onBeforeRender = () => gl.depthRange(0, SLICE); m.onAfterRender = () => gl.depthRange(0, 1); return m; }

const TURN = 'attribute vec4 iA, iB, iC, iD; varying vec4 vB; varying float vG, vR; vec3 turnBy(vec3 v, vec3 k, float a) { float c = cos(a), s = sin(a); return v * c + cross(k, v) * s + k * dot(k, v) * (1. - c); }\n';
/** Lit like everything else, but placed by four numbers times four: A place and angle, B colour and opacity, C axis (its length says how much it shines by itself: 1 not at all, 2 fully), D size */
/** most smoke clouds at once */
export const CLOUDS = 16;
/** 0 by day, 1 at night. At night smoke has hardly a colour of its own: grey, and as dark as the land around it */
export const NIGHT = { value: 0 }, GREY = 'outgoingLight = mix(outgoingLight, vec3(.92, .98, 1.12) * dot(outgoingLight, vec3(.2126, .7152, .0722)), .85 * uNight);\n#include <opaque_fragment>';
function swarmMaterial(kind: 'soft' | 'solid', side: THREE.Side = THREE.FrontSide) {
  const m = toon({ transparent: kind === 'soft', depthWrite: kind !== 'soft', side }) as THREE.MeshToonMaterial;
  m.onBeforeCompile = s => {
    s.vertexShader = TURN + s.vertexShader.replace('#include <beginnormal_vertex>', 'float gk = length(iC.xyz); vec3 gx = iC.xyz / gk; vB = iB; vG = gk - 1.; vR = iD.w; vec3 objectNormal = turnBy(normalize(normal / iD.xyz), gx, iA.w);').replace('#include <begin_vertex>', 'vec3 transformed = turnBy(position * iD.xyz, gx, iA.w) + iA.xyz;');
    let f = s.fragmentShader.replace('#include <color_fragment>', 'diffuseColor = vec4(vB.rgb * (1. - vG), vB.a);').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = vB.rgb * vG;');
    // soft ones let more through where they curve away, a facet at a time, and thin out right in front of the lens. With an edge (D.w) they are firmer and get a darker rim, which reads against sky and ground alike
    if (kind === 'soft') f = f.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n{ float k = abs(dot(normal, normalize(vViewPosition))); diffuseColor.a *= smoothstep(.0, mix(.62, .28, vR), k); diffuseColor.rgb *= 1. - .5 * vR * (1. - smoothstep(.3, .62, k)); } diffuseColor.a *= smoothstep(.12, .7, length(vViewPosition) + step(.5, uOwn));').replace('uniform vec3 diffuse;', 'uniform vec3 diffuse; uniform float uOwn, uNight;').replace('#include <opaque_fragment>', GREY);
    else f = f.replace('#include <color_fragment>', '').replace('vec4 diffuseColor = vec4( diffuse, opacity );', `vec4 diffuseColor = vec4(vB.rgb * (1. - vG), 1.); { float k = vB.a; if (k < .995) { vec2 q = floor(mod(gl_FragCoord.xy, 4.)); if (k < fract((q.x * 5. + q.y * 7. + q.x * q.y * 3.) / 16.) * .94 + .03) discard; } }`);
    s.fragmentShader = 'varying vec4 vB; varying float vG, vR;\n' + f; if (kind === 'soft') { s.uniforms.uOwn = m.userData.own; s.uniforms.uNight = NIGHT; }
  };
  m.userData.own = { value: 0 }; m.customProgramCacheKey = () => 'fx-' + kind; return m;
}

/** Things drawn from one buffer of 16 numbers each. */
export class Instances {
  d: Float32Array; n = 0; cap: number; mesh: THREE.Mesh; private ib: THREE.InstancedInterleavedBuffer; private g: THREE.InstancedBufferGeometry;
  constructor(shape: THREE.BufferGeometry, mat: THREE.Material, cap: number) {
    this.cap = cap; this.d = new Float32Array(cap * 16); const g = this.g = new THREE.InstancedBufferGeometry(); for (const k in shape.attributes) g.setAttribute(k, shape.attributes[k]); if (shape.index) g.setIndex(shape.index);
    const b = this.ib = new THREE.InstancedInterleavedBuffer(this.d, 16, 1); b.setUsage(THREE.DynamicDrawUsage); ['iA', 'iB', 'iC', 'iD'].forEach((k, i) => g.setAttribute(k, new THREE.InterleavedBufferAttribute(b, 4, i * 4)));
    this.mesh = new THREE.Mesh(g, mat); this.mesh.frustumCulled = false; this.mesh.matrixAutoUpdate = false; this.mesh.visible = false; g.instanceCount = 0;
  }
  /** hands what is in `d` to the graphics card */
  send() { const n = this.n; this.mesh.visible = n > 0; this.g.instanceCount = n; if (!n) return; this.ib.clearUpdateRanges(); this.ib.addUpdateRange(0, n * 16); this.ib.needsUpdate = true; }
}

/** where each number of a particle is */
export const X = 0, Y = 1, Z = 2, VX = 3, VY = 4, VZ = 5, S0 = 6, S1 = 7, AGE = 8, LIFE = 9, ALPHA = 10, R = 11, G = 12, B = 13, GLOW = 14, AX = 15, AY = 16, AZ = 17, ANG = 18, SPIN = 19, DRAG = 20, RISE = 21, WOB = 22, OWN = 23, FLOOR = 24, SX = 25, SY = 26, SZ = 27, HOP = 28, KIND = 29, FADE = 30, RIM = 31; const N = 32;

/** Puffs of smoke, dust and spray: see-through blobs with flat sides, drawn from far to near. */
export class Puffs {
  s: Float32Array; n = 0; cap: number; most: number; world: Instances; own: Instances; private order: Uint16Array; private far: Float32Array;
  constructor(stage: Stage, shape: THREE.BufferGeometry, cap: number) {
    this.cap = this.most = cap; this.s = new Float32Array(cap * N); this.order = new Uint16Array(cap); this.far = new Float32Array(cap); const a = swarmMaterial('soft'), b = swarmMaterial('soft'); b.userData.own.value = 1;
    this.world = new Instances(shape, a, cap); this.world.mesh.renderOrder = 4; this.own = new Instances(shape, b, 160); inSlice(stage.renderer.getContext(), this.own.mesh, 5); stage.scene.add(this.world.mesh, this.own.mesh);
  }
  clear() { this.n = 0; }
  /** Returns where its numbers start in `s`, to change any of them. When all are in use an old one makes room. */
  add(x: number, y: number, z: number, vx: number, vy: number, vz: number, s0: number, s1: number, life: number, alpha: number, c: RGB): number {
    let k = this.n; if (k >= this.most) { k = 0; let best = -1; for (let q = 0; q < 8; q++) { const j = Math.floor(rnd() * this.n), u = this.s[j * N + AGE] / this.s[j * N + LIFE]; if (u > best) { best = u; k = j; } } } else { this.order[k] = k; this.n++; }
    const i = k * N, s = this.s; s[i] = x; s[i + 1] = y; s[i + 2] = z; s[i + 3] = vx; s[i + 4] = vy; s[i + 5] = vz; s[i + S0] = s0; s[i + S1] = s1; s[i + AGE] = 0; s[i + LIFE] = life; s[i + ALPHA] = alpha; s[i + R] = c[0]; s[i + G] = c[1]; s[i + B] = c[2]; s[i + GLOW] = 0;
    let ax = rnd() - 0.5, ay = rnd() - 0.5, az = rnd() - 0.5; const l = Math.sqrt(ax * ax + ay * ay + az * az) || 1; ax /= l; ay /= l; az /= l; s[i + AX] = ax; s[i + AY] = ay; s[i + AZ] = az || 0.01; s[i + ANG] = rnd() * 6.28; s[i + SPIN] = (rnd() - 0.5) * 1.6; s[i + DRAG] = 2; s[i + RISE] = 0; s[i + WOB] = 0; s[i + OWN] = 0; s[i + FADE] = 0.06; s[i + SY] = 1; s[i + RIM] = 0.3; return i;
  }
  /** ax, az: which way and how fast the air moves in the strongest gust. Every puff asks for the gust at its own place, so it leans with the grass below it */
  update(dt: number, ax: number, az: number, e: THREE.Vector3, t: number) {
    const s = this.s, o = this.order, far = this.far; let n = this.n;
    for (let k = 0; k < n; k++) {
      const i = k * N; if ((s[i + AGE] += dt) >= s[i + LIFE]) { n--; if (k < n) { s.copyWithin(i, n * N, n * N + N); k--; } continue; }
      // carried along by the air, more and more
      const q = Math.exp(-s[i + DRAG] * dt), a = s[i + AGE], b = gustAt(s[i], s[i + 2]), wx = ax * b, wz = az * b; s[i + VX] = wx + (s[i + VX] - wx) * q; s[i + VZ] = wz + (s[i + VZ] - wz) * q; s[i + VY] = s[i + RISE] + (s[i + VY] - s[i + RISE]) * q; const w = s[i + WOB] * Math.min(1, a * 2.2); s[i] += (s[i + VX] + Math.sin(t * 3.1 + s[i + ANG] * 0.12 + s[i + 1] * 7) * w) * dt; s[i + 1] += s[i + VY] * dt; s[i + 2] += (s[i + VZ] + Math.cos(t * 2.6 + s[i + 1] * 8) * w) * dt; s[i + ANG] += s[i + SPIN] * dt;
    }
    if (n !== this.n) { this.n = n; for (let k = 0; k < n; k++) o[k] = k; }
    for (let k = 0; k < n; k++) { const i = k * N, x = s[i] - e.x, y = s[i + 1] - e.y, z = s[i + 2] - e.z; far[k] = x * x + y * y + z * z; }
    for (let k = 1; k < n; k++) { const v = o[k], d = far[v]; let j = k - 1; while (j >= 0 && far[o[j]] < d) { o[j + 1] = o[j]; j--; } o[j + 1] = v; }
    const A = this.world, O = this.own; A.n = O.n = 0;
    for (let k = 0; k < n; k++) {
      const i = o[k] * N, mine = s[i + OWN] > 0 && s[i + AGE] < s[i + OWN], T = mine && O.n < O.cap ? O : A, d = T.d, j = T.n++ * 16, u = s[i + AGE] / s[i + LIFE], v = 1 - u, size = s[i + S0] + (s[i + S1] - s[i + S0]) * (1 - v * v), g = 1 + s[i + GLOW] * Math.max(0, 1 - u * 1.6);
      d[j] = s[i]; d[j + 1] = s[i + 1]; d[j + 2] = s[i + 2]; d[j + 3] = s[i + ANG]; d[j + 4] = s[i + R]; d[j + 5] = s[i + G]; d[j + 6] = s[i + B]; d[j + 7] = s[i + ALPHA] * Math.min(1, (s[i + AGE] + 0.012) / (s[i + FADE] * s[i + LIFE])) * Math.min(1, v * 1.6); d[j + 8] = s[i + AX] * g; d[j + 9] = s[i + AY] * g; d[j + 10] = s[i + AZ] * g; d[j + 12] = d[j + 14] = size; d[j + 13] = size * s[i + SY]; d[j + 15] = s[i + RIM];
    }
    A.send(); O.send();
  }
}

/** Small solid things that fly, bounce and lie about for a while: cases, splinters, chips, sparks, leaves. */
export class Chips {
  s: Float32Array; n = 0; most: number; world: Instances; own: Instances; private floor: (x: number, y: number, z: number) => number; /** called when one hits the ground */ landed: ((kind: number, x: number, y: number, z: number, speed: number) => void) | null = null;
  constructor(stage: Stage, shape: THREE.BufferGeometry, cap: number, floor: (x: number, y: number, z: number) => number) { this.floor = floor; this.most = cap; this.s = new Float32Array(cap * N); const m = swarmMaterial('solid'); this.world = new Instances(shape, m, cap); this.own = new Instances(shape, m, 48); inSlice(stage.renderer.getContext(), this.own.mesh, -4.5); stage.scene.add(this.world.mesh, this.own.mesh); }
  clear() { this.n = 0; }
  /** size: along the three axes. rise: gravity, m/s2, negative is down */
  add(x: number, y: number, z: number, vx: number, vy: number, vz: number, sx: number, sy: number, sz: number, life: number, c: RGB, spin = 14, kind = 0): number {
    let k = this.n; if (k >= this.most) k = Math.floor(rnd() * this.n); else this.n++; const i = k * N, s = this.s; s[i] = x; s[i + 1] = y; s[i + 2] = z; s[i + 3] = vx; s[i + 4] = vy; s[i + 5] = vz; s[i + SX] = sx; s[i + SY] = sy; s[i + SZ] = sz; s[i + AGE] = 0; s[i + LIFE] = life; s[i + ALPHA] = 1; s[i + R] = c[0]; s[i + G] = c[1]; s[i + B] = c[2]; s[i + GLOW] = 0; s[i + KIND] = kind;
    let ax = rnd() - 0.5, ay = rnd() - 0.5, az = rnd() - 0.5; const l = Math.sqrt(ax * ax + ay * ay + az * az) || 1; s[i + AX] = ax / l; s[i + AY] = ay / l; s[i + AZ] = az / l || 0.01; s[i + ANG] = rnd() * 6.28; s[i + SPIN] = (0.4 + rnd()) * spin * (rnd() < 0.5 ? -1 : 1); s[i + DRAG] = 0.15; s[i + RISE] = -9.81; s[i + WOB] = 0; s[i + OWN] = 0; s[i + FLOOR] = NaN; s[i + HOP] = 0.38; return i;
  }
  update(dt: number, wx: number, wz: number) {
    const s = this.s, A = this.world, O = this.own; let n = this.n; A.n = O.n = 0;
    for (let k = 0; k < n; k++) {
      const i = k * N; if ((s[i + AGE] += dt) >= s[i + LIFE]) { n--; if (k < n) { s.copyWithin(i, n * N, n * N + N); k--; } continue; }
      if (s[i + SPIN] !== 0) { const q = Math.exp(-s[i + DRAG] * dt), w = s[i + WOB]; s[i + VX] = wx * w + (s[i + VX] - wx * w) * q; s[i + VZ] = wz * w + (s[i + VZ] - wz * w) * q; s[i + VY] = (s[i + VY] + s[i + RISE] * dt) * q; s[i] += s[i + VX] * dt; s[i + 1] += s[i + VY] * dt; s[i + 2] += s[i + VZ] * dt; s[i + ANG] += s[i + SPIN] * dt;
        if (s[i + VY] < 0) { let f = s[i + FLOOR]; if (f !== f) f = s[i + FLOOR] = this.floor(s[i], s[i + 1] + 0.2, s[i + 2]); if (s[i + 1] < f + 0.02) { f = this.floor(s[i], s[i + 1] + 0.3, s[i + 2]); if (s[i + 1] < f + 0.02) { const v = -s[i + VY]; if (this.landed && s[i + KIND] > 0 && v > 0.8) this.landed(s[i + KIND], s[i], f, s[i + 2], v); s[i + 1] = f + Math.min(s[i + SX], s[i + SY], s[i + SZ]) * 0.5 + 0.003; if (v < 1 || s[i + HOP] <= 0) { s[i + VX] = s[i + VY] = s[i + VZ] = s[i + SPIN] = 0; s[i + AX] = 0; s[i + AY] = 1; s[i + AZ] = 0; } else { s[i + VY] = v * s[i + HOP]; s[i + VX] *= 0.6; s[i + VZ] *= 0.6; s[i + SPIN] *= 0.7; } } s[i + FLOOR] = f; } } }
      const mine = s[i + OWN] > 0 && s[i + AGE] < s[i + OWN], T = mine && O.n < O.cap ? O : A, d = T.d, j = T.n++ * 16, left = s[i + LIFE] - s[i + AGE], g = 1 + s[i + GLOW] * Math.min(1, left / (s[i + LIFE] * 0.6)), e = Math.min(1, left / Math.min(0.4, s[i + LIFE] * 0.5)); d[j] = s[i]; d[j + 1] = s[i + 1]; d[j + 2] = s[i + 2]; d[j + 3] = s[i + ANG]; d[j + 4] = s[i + R]; d[j + 5] = s[i + G]; d[j + 6] = s[i + B]; d[j + 7] = 1; d[j + 8] = s[i + AX] * g; d[j + 9] = s[i + AY] * g; d[j + 10] = s[i + AZ] * g; d[j + 12] = s[i + SX] * e; d[j + 13] = s[i + SY] * e; d[j + 14] = s[i + SZ] * e;
    }
    this.n = n; A.send(); O.send();
  }
}

/** Flat things in the open that shine by themselves: no light, no fog, colours as they are. */
export const shining = (vert: string, frag: string, o: THREE.ShaderMaterialParameters = {}) => new THREE.ShaderMaterial({ vertexShader: 'attribute vec4 iA, iB, iC, iD;\n' + vert, fragmentShader: frag, ...o });
export { swarmMaterial };
