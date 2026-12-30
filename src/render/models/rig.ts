// Draws many people with one mesh. The bones, colours and kit of each person are one row of a texture; a corner of the mesh knows which bone it hangs on.
import * as THREE from 'three';
import { toon } from '../look/style.js';
import { BONES } from './people.ts';
import { GROUP, GROUP_BITS, SLOTS } from './units.ts';

/** texels per person: three for each bone, then place + how solid, two kit numbers, and the colours of the slots */
export const PLACE = BONES * 3, BITS = PLACE + 1, COLOURS = PLACE + 1, ROW = COLOURS + SLOTS + 1;
const PARS = 'attribute vec3 part; attribute float row; uniform highp sampler2D rig; varying float vSolid;\n';
const HEAD = `const uvec2 GR[${GROUP_BITS.length}] = uvec2[${GROUP_BITS.length}](${GROUP_BITS.map(([a, b]) => `uvec2(${a}u, ${b}u)`).join(', ')});
  int rr = int(row + .5), rb = int(part.y + .5) * 3, rk = int(part.z + .5); vec4 r0 = texelFetch(rig, ivec2(rb, rr), 0), r1 = texelFetch(rig, ivec2(rb + 1, rr), 0), r2 = texelFetch(rig, ivec2(rb + 2, rr), 0), rp = texelFetch(rig, ivec2(${PLACE}, rr), 0);
  bool worn = true; if (rk > 0) { vec2 kb = texelFetch(rig, ivec2(${BITS}, rr), 0).xy; uvec2 ku = uvec2(kb + .5); worn = rk >= ${GROUP} ? ((ku.x & GR[rk - ${GROUP}].x) | (ku.y & GR[rk - ${GROUP}].y)) != 0u : ((uint(rk < 24 ? kb.x : kb.y) >> uint(rk < 24 ? rk : rk - 24)) & 1u) == 1u; } vSolid = rp.w;\n`;
const MOVE = 'vec4 rq = vec4(position, 1.); vec3 transformed = worn ? vec3(dot(r0, rq), dot(r1, rq), dot(r2, rq)) + rp.xyz : rp.xyz;';
const FADE = 'if (vSolid < .995) { vec2 fq = floor(mod(gl_FragCoord.xy, 4.)); float fd = fract((fq.x * 5. + fq.y * 7. + fq.x * fq.y * 3.) / 16.) * .94 + .03; if (vSolid < fd) discard; }';
export class RigTexture {
  readonly data: Float32Array<ArrayBuffer>; readonly tex: THREE.DataTexture; readonly uniform: { value: THREE.DataTexture };
  constructor(rows: number) { this.data = new Float32Array(ROW * rows * 4); this.tex = new THREE.DataTexture(this.data, ROW, rows, THREE.RGBAFormat, THREE.FloatType); this.uniform = { value: this.tex }; }
  /** colours of a row, as #rrggbb, [0] unused */
  colours(row: number, c: readonly string[]) { const q = new THREE.Color(); for (let i = 1; i <= SLOTS; i++) { q.set(c[i] ?? '#ff00ff'); const o = (row * ROW + COLOURS + i) * 4; this.data[o] = q.r; this.data[o + 1] = q.g; this.data[o + 2] = q.b; this.data[o + 3] = 1; } }
  place(row: number, x: number, y: number, z: number, solid: number, a: number, b: number) { const o = (row * ROW + PLACE) * 4, d = this.data; d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = solid; d[o + 4] = a; d[o + 5] = b; }
}
export function rigMaterials(t: RigTexture) {
  const paint = toon({ vertexColors: true }) as THREE.MeshToonMaterial, depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  paint.onBeforeCompile = s => { s.uniforms.rig = t.uniform; s.vertexShader = PARS + s.vertexShader.replace('void main() {', 'void main() {\n' + HEAD).replace('#include <color_vertex>', `vColor = color; { int rs = int(part.x + .5); if (rs > 0) vColor *= texelFetch(rig, ivec2(${COLOURS} + rs, rr), 0).rgb; }`).replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normalize(vec3(dot(r0.xyz, normal), dot(r1.xyz, normal), dot(r2.xyz, normal)));').replace('#include <begin_vertex>', MOVE); s.fragmentShader = 'varying float vSolid;\n' + s.fragmentShader.replace('void main() {', 'void main() {\n' + FADE); };
  depth.onBeforeCompile = s => { s.uniforms.rig = t.uniform; s.vertexShader = PARS + s.vertexShader.replace('void main() {', 'void main() {\n' + HEAD).replace('#include <begin_vertex>', MOVE); s.fragmentShader = 'varying float vSolid;\n' + s.fragmentShader.replace('void main() {', 'void main() {\nif (vSolid < .5) discard;'); };
  paint.customProgramCacheKey = () => 'rig'; depth.customProgramCacheKey = () => 'rigDepth'; return { paint, depth };
}
/** The same people mesh, drawn once for every row on the list. Rows added with `shadow` only throw a shadow: near people are shadowed by their plain version. */
export class Crowd {
  readonly mesh: THREE.Mesh; private geo: THREE.InstancedBufferGeometry; private row: THREE.InstancedBufferAttribute; n = 0; private extra: number[] = []; private m = 0;
  constructor(g: THREE.BufferGeometry, max: number, m: { paint: THREE.Material; depth: THREE.Material }, shadow: boolean) {
    const q = this.geo = new THREE.InstancedBufferGeometry(); for (const k of ['position', 'normal', 'color', 'part']) q.setAttribute(k, g.getAttribute(k)); this.row = new THREE.InstancedBufferAttribute(new Float32Array(max * 2), 1); this.row.setUsage(THREE.DynamicDrawUsage); q.setAttribute('row', this.row); q.instanceCount = 0;
    const o = this.mesh = new THREE.Mesh(q, m.paint); o.customDepthMaterial = m.depth; o.frustumCulled = false; o.castShadow = shadow; o.receiveShadow = true; o.visible = false; o.onBeforeShadow = () => { q.instanceCount = this.n + this.m; }; o.onBeforeRender = () => { q.instanceCount = this.n; };
  }
  begin() { this.n = this.m = 0; }
  put(row: number) { this.row.array[this.n++] = row; }
  shadow(row: number) { this.extra[this.m++] = row; }
  end() { const all = this.n + this.m; for (let i = 0; i < this.m; i++) this.row.array[this.n + i] = this.extra[i]; this.geo.instanceCount = all; this.mesh.visible = all > 0; if (all) { this.row.clearUpdateRanges(); this.row.addUpdateRange(0, all); this.row.needsUpdate = true; } }
}
