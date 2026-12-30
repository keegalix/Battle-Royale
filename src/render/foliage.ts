// Woods, bushes, rocks and grass. Trees near the eye are full models that sway; all others are baked into the map square by square, in two simpler versions, and drawn in one go.
// Which of the two a tree is shown as is settled in the vertex shader by its distance, so nothing has to be rebuilt when you move.
import * as THREE from 'three';
import { WIND_GLSL, windOn } from './motion/wind.ts';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CHUNK, HALF, WORLD } from '../shared/constants.ts';
import { smooth } from '../shared/math.ts';
import { trunkRadius } from '../world/collision.ts';
import { woodAt } from '../world/forest.ts';
import { islandData } from '../world/island.ts';
import { hash, vn } from '../world/noise.ts';
import { seeThrough } from './cameras.ts';
import { quad, USE } from '../world/plan.ts';
import { facet, toon } from './look/style.js';
import { lin, Pieces, Soup } from './soup.ts';
import type { Frame, Layer, Stage } from '../shared/view.ts';
import type { World } from '../shared/types.ts';

const NEAR = [48, 62, 78], TUFTS = [0, 24, 34], NC = WORLD / CHUNK, CELL = 32, NG = WORLD / CELL;   // metres around the eye, for low, medium and high quality
const PINE = ['#3f6660', '#4a7264', '#365a5c', '#567a63', '#46705a'].map(lin), LEAF = ['#c9622f', '#d98a35', '#dcae48', '#b8a24b', '#8f9a55', '#c2733a', '#7e8f58'].map(lin), BIRCH = ['#e0b84e', '#d3c062', '#b7b45c', '#e8c86a', '#c9a544'].map(lin), BUSH = ['#8a9a55', '#6f8656', '#a39a4f', '#b9853f', '#7c8f5c'].map(lin), BARK = [lin('#6e5242'), lin('#7a5a44'), lin('#ece2cc')], WHITE = [1, 1, 1];

const jag = (g: THREE.BufferGeometry, k: number) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), q = 1 + (hash(Math.round(x * 50) + Math.round(y * 50) * 37, Math.round(z * 50)) - 0.5) * k; p.setXYZ(i, x * q, y * q, z * q); } return g; };
/** Paints a part. Leaves are white here and get the colour of their tree later; the alpha channel is 1 for leaves, 0 for bark. */
const part = (g: THREE.BufferGeometry, c: readonly number[], leaf: number, low = 1) => { g = facet(g); g.deleteAttribute('uv'); const P = g.attributes.position, n = P.count, a = new Float32Array(n * 4); for (let i = 0; i < n; i++) { const f = low + (1.06 - low) * smooth(0.25, 1, P.getY(i)); a.set([c[0] * f, c[1] * f, c[2] * f, leaf], i * 4); } g.setAttribute('color', new THREE.BufferAttribute(a, 4)); return g; };
const cone = (y: number, r: number, h: number, n: number, open = false, turn = 0) => new THREE.ConeGeometry(r, h, n, 1, open).rotateY(turn).translate(0, y + h / 2, 0), blob = (x: number, y: number, z: number, r: number, h: number, d: number, k = 0.3) => jag(new THREE.IcosahedronGeometry(1, d), k).scale(r, h, r).translate(x, y, z), /** A trunk, closed at both ends, with its foot well under the ground so none shows on a slope. */ ROOT = 0.05, stick = (r: number, h: number, n = 5) => new THREE.CylinderGeometry(r * 0.75, r * 1.05, h + ROOT, n).translate(0, (h - ROOT) / 2, 0);
// one unit high, and as wide as trunkRadius says at the foot
const FULL = [
  () => mergeGeometries([part(stick(0.027, 0.3), BARK[0], 0), part(jag(cone(0.13, 0.225, 0.3, 8), 0.12), WHITE, 1, 0.78), part(jag(cone(0.31, 0.18, 0.28, 8, false, 0.4), 0.12), WHITE, 1, 0.8), part(jag(cone(0.48, 0.135, 0.27, 7, false, 0.9), 0.12), WHITE, 1, 0.84), part(cone(0.66, 0.085, 0.34, 6, false, 0.2), WHITE, 1, 0.9)]),
  () => mergeGeometries([part(stick(0.034, 0.5, 6), BARK[1], 0), part(new THREE.CylinderGeometry(0.01, 0.018, 0.26, 5).rotateZ(-0.7).translate(0.1, 0.47, 0), BARK[1], 0), part(blob(0, 0.7, 0, 0.27, 0.27, 1), WHITE, 1, 0.76), part(blob(0.18, 0.55, 0.05, 0.18, 0.15, 0), WHITE, 1, 0.76), part(blob(-0.17, 0.58, -0.06, 0.19, 0.16, 0), WHITE, 1, 0.76), part(blob(0.02, 0.56, -0.19, 0.16, 0.14, 0), WHITE, 1, 0.76)]),
  () => mergeGeometries([part(stick(0.02, 0.62, 5), BARK[2], 0), ...[0.14, 0.27, 0.36].map((y, i) => part(new THREE.BoxGeometry(0.03, 0.012, 0.028).rotateY(i * 1.3).translate(Math.cos(i * 2) * 0.006, y, Math.sin(i * 2) * 0.006), lin('#4b423c'), 0)), part(blob(0, 0.72, 0, 0.17, 0.27, 1, 0.26), WHITE, 1, 0.8), part(blob(0.07, 0.5, 0.04, 0.115, 0.13, 0), WHITE, 1, 0.8), part(blob(-0.08, 0.55, -0.03, 0.11, 0.13, 0), WHITE, 1, 0.8)]),
  () => mergeGeometries([part(blob(0, 0.42, 0, 0.62, 0.55, 0), WHITE, 1, 0.72), part(blob(0.5, 0.3, 0.14, 0.42, 0.4, 0), WHITE, 1, 0.72), part(blob(-0.42, 0.32, -0.2, 0.46, 0.42, 0), WHITE, 1, 0.72)]),
];
const MID = [
  () => mergeGeometries([part(cone(0.1, 0.23, 0.44, 6), WHITE, 1, 0.76), part(cone(0.42, 0.15, 0.58, 5, false, 0.5), WHITE, 1, 0.8)]),
  () => mergeGeometries([part(stick(0.034, 0.45, 3), BARK[1], 0), part(blob(0, 0.66, 0, 0.31, 0.31, 0, 0.24), WHITE, 1, 0.74)]),
  () => mergeGeometries([part(stick(0.02, 0.5, 3), BARK[2], 0), part(blob(0, 0.67, 0, 0.19, 0.31, 0, 0.2), WHITE, 1, 0.78)]),
  () => part(new THREE.OctahedronGeometry(1).scale(0.85, 0.62, 0.72).translate(0, 0.3, 0), WHITE, 1, 0.72),
];
const FAR = [
  () => part(cone(0.06, 0.23, 0.94, 4, true), WHITE, 1, 0.74), () => part(new THREE.OctahedronGeometry(1).scale(0.33, 0.33, 0.33).translate(0, 0.62, 0), WHITE, 1, 0.72), () => part(new THREE.OctahedronGeometry(1).scale(0.2, 0.36, 0.2).translate(0, 0.62, 0), WHITE, 1, 0.76), () => null,
];

/** Moves the vertices of a tree in the wind. The same for the picture and for its shadow, or the shadow would stand still. Collisions do not move: a trunk hardly leans near the ground */
const LEAN = `{ // leans with the wind, the leaves tremble; less and less towards the distance where the still version takes over
      vec3 root = instanceMatrix[3].xyz; float far = distance(root, eye), t = wind.w, up = position.y * position.y, g = gustAt(root.xz), calm = 1. - smoothstep(near * .6, near * .95, far); vec2 lean = sway(root.xz, position.y, .03) * calm; mat3 M = mat3(instanceMatrix);
      transformed += (vec3(lean.x, 0., lean.y) * M) / length(M[1]); transformed.xz += up * g * calm * .009 * vec2(sin(t * 4.1 + position.x * 9. + root.z), sin(t * 3.7 + position.z * 9. + root.x)); if (far > near) transformed = vec3(0.); }`;
export function createFoliage(stage: Stage, world: World): Layer {
  const scene = stage.scene, trees = world.trees, { plan } = islandData(), eye = { value: new THREE.Vector3() }, near = { value: 60 }, o = new THREE.Object3D();
  // every tree: its matrix and its colour, worked out once
  const nt = trees.length, mats = new Float32Array(nt * 16), cols = new Float32Array(nt * 3), cells: number[][] = Array.from({ length: NG * NG }, () => []);
  trees.forEach((t, i) => {
    const u = hash(Math.round(t.x * 9), Math.round(t.z * 9)), v = (t.yaw * 7.3) % 1, wide = t.kind === 3 ? 1.1 + v * 0.35 : trunkRadius(t.kind, t.h) / ([0.027, 0.034, 0.02][t.kind]) * (0.94 + v * 0.14), pal = [PINE, LEAF, BIRCH, BUSH][t.kind], patch = vn(t.x / 38 + 90, t.z / 38), c = pal[Math.floor((u * 0.55 + patch * 0.45) * 0.999 * pal.length)], k = 0.92 + v * 0.16;
    o.position.set(t.x, t.y - 0.06, t.z); o.rotation.set(0, t.yaw, 0); o.scale.set(t.kind === 3 ? t.h * wide * 0.72 : wide, t.h, t.kind === 3 ? t.h * wide * 0.72 : wide); o.updateMatrix(); o.matrix.toArray(mats, i * 16); cols[i * 3] = c[0] * k; cols[i * 3 + 1] = c[1] * k; cols[i * 3 + 2] = c[2] * k;
    cells[Math.min(NG - 1, Math.max(0, Math.floor((t.z + HALF) / CELL))) * NG + Math.min(NG - 1, Math.max(0, Math.floor((t.x + HALF) / CELL)))].push(i);
  });

  // ---- near trees: one instanced mesh a kind, and a plain copy that is only used for shadows
  // `see` paint thins out leaves (never bark) that are between the camera and the followed person, in a fine dot pattern. It is used only while some are, because leaving out dots makes the
  // graphics card slower. Bushes hide people: `open` lists the few that may thin out. Shadows are drawn with another material and stay whole
  const open = { value: Array.from({ length: 4 }, () => new THREE.Vector4(1e6, 0, 1e6, 0)) }, leafPaint = (see: boolean, bush: number) => { const leaf = toon({ vertexColors: true }) as THREE.MeshToonMaterial; leaf.onBeforeCompile = s => { Object.assign(s.uniforms, { eye, near }); windOn(s); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec3 eye; uniform float near;' + WIND_GLSL).replace('#include <color_vertex>', '#ifdef USE_INSTANCING_COLOR\n vColor = vec4(color.rgb * mix(vec3(1.), instanceColor, color.a), 1.);\n#else\n vColor = color;\n#endif')
    .replace('#include <begin_vertex>', `vec3 transformed = position; ${LEAN}`); if (!see) return;
    Object.assign(s.uniforms, { seeThrough, open, bush: { value: bush } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec4 open[4]; uniform float bush; varying vec3 vAt; varying float vThin;').replace('#include <project_vertex>', `#include <project_vertex>
      vAt = (modelMatrix * instanceMatrix * vec4(transformed, 1.)).xyz; vThin = color.a; if (bush > .5) { vec3 root = instanceMatrix[3].xyz; float o = 0.; for (int i = 0; i < 4; i++) o = max(o, step(distance(root, open[i].xyz), .05)); vThin = o; }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      uniform vec4 seeThrough; varying vec3 vAt; varying float vThin;
      float dots(vec2 p) { vec2 a = floor(mod(p, 2.)), b = floor(mod(p * .5, 2.)); return ((3. * a.y + 2. * a.x - 4. * a.x * a.y) * 4. + 3. * b.y + 2. * b.x - 4. * b.x * b.y + .5) / 16.; }`)
      .replace('void main() {', `void main() {
      if (seeThrough.w > .5 && vThin > .5) { vec3 ab = seeThrough.xyz - cameraPosition; float t = clamp(dot(vAt - cameraPosition, ab) / dot(ab, ab), 0., 1.); if (t < .98 && smoothstep(.7, 1.5, distance(vAt, cameraPosition + ab * t)) < dots(gl_FragCoord.xy)) discard; }`); };
    leaf.customProgramCacheKey = () => see ? 'leaf-see' : 'leaf'; return leaf; }, solid = leafPaint(false, 0), thin = [0, 0, 0, 1].map(b => leafPaint(true, b));
  const shade = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.FrontSide }); shade.onBeforeCompile = s => { Object.assign(s.uniforms, { eye, near }); windOn(s); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec3 eye; uniform float near;' + WIND_GLSL).replace('#include <begin_vertex>', `vec3 transformed = position; ${LEAN}`); }; shade.customProgramCacheKey = () => 'tree-shadow';
  const MAXN = 900, kinds = FULL.map((make, k) => { const geo = make()!, m = new THREE.InstancedMesh(geo, thin[k], MAXN), s = new THREE.InstancedMesh(MID[k]()!, solid, MAXN);   // thin at first, so that both get compiled while loading
    m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAXN * 3), 3); for (const a of [m.instanceMatrix, m.instanceColor]) a.setUsage(THREE.DynamicDrawUsage); s.instanceMatrix = m.instanceMatrix; s.instanceColor = m.instanceColor; m.frustumCulled = s.frustumCulled = false; m.count = s.count = 0; s.castShadow = true; s.customDepthMaterial = shade; let n = 0;
    s.onBeforeShadow = () => { s.count = n; }; s.onBeforeRender = () => { s.count = 0; }; m.name = s.name = 'isle-trees'; scene.add(m, s); return { m, s, set(c: number) { n = c; m.count = c; m.visible = s.visible = c > 0; } }; });

  // ---- all other trees, baked. `root` is where each one stands, so the shader can leave out those drawn in full
  const baked: (THREE.BufferGeometry | null)[][] = [], bake = (list: number[], models: (THREE.BufferGeometry | null)[]) => {
    let n = 0; for (const i of list) n += models[trees[i].kind]?.attributes.position.count ?? 0; if (!n) return null; const P = new Float32Array(n * 3), N = new Int8Array(n * 4), C = new Uint8Array(n * 4), R = new Float32Array(n * 3), v = new THREE.Vector3(), m = new THREE.Matrix4(), nm = new THREE.Matrix3(); let q = 0;
    for (const i of list) { const g = models[trees[i].kind]; if (!g) continue; const p = g.attributes.position as THREE.BufferAttribute, nn = g.attributes.normal as THREE.BufferAttribute, c = g.attributes.color.array, t = trees[i]; m.fromArray(mats, i * 16); nm.getNormalMatrix(m); for (let k = 0; k < p.count; k++, q++) { v.fromBufferAttribute(p, k).applyMatrix4(m).toArray(P, q * 3); v.fromBufferAttribute(nn, k).applyMatrix3(nm).normalize(); N[q * 4] = v.x * 127; N[q * 4 + 1] = v.y * 127; N[q * 4 + 2] = v.z * 127; const l = c[k * 4 + 3]; for (let e = 0; e < 3; e++) C[q * 4 + e] = Math.min(255, c[k * 4 + e] * (l ? cols[i * 3 + e] : 1) * 255); C[q * 4 + 3] = 255; R[q * 3] = t.x; R[q * 3 + 1] = t.y; R[q * 3 + 2] = t.z; } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 4, true)); g.setAttribute('color', new THREE.BufferAttribute(C, 4, true)); g.setAttribute('root', new THREE.BufferAttribute(R, 3)); return g;
  };
  const mids = MID.map(f => f()), fars = FAR.map(f => f()), ratio = CHUNK / CELL;
  for (let j = 0; j < NC; j++) for (let i = 0; i < NC; i++) { const list: number[] = []; for (let b = 0; b < ratio; b++) for (let a = 0; a < ratio; a++) list.push(...cells[(j * ratio + b) * NG + i * ratio + a]); baked.push([bake(list, mids), bake(list, fars)]); }
  const wood = toon({ vertexColors: true }) as THREE.MeshToonMaterial; wood.onBeforeCompile = s => { Object.assign(s.uniforms, { eye, near }); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 root; uniform vec3 eye; uniform float near;').replace('#include <begin_vertex>', 'vec3 transformed = position; if (distance(root, eye) <= near) transformed = root;'); }; wood.customProgramCacheKey = () => 'wood';
  const woods = new Pieces(baked, wood); woods.mesh.name = 'isle-woods'; scene.add(woods.mesh);

  // ---- rocks, baked too
  { const big = jag(new THREE.IcosahedronGeometry(1, 1), 0.34), small = jag(new THREE.IcosahedronGeometry(1, 0), 0.4), tone = ['#a99c8b', '#bba894', '#958d86', '#b3a48c'].map(lin), soups = Array.from({ length: NC * NC }, () => new Soup()); for (const g of [big, small]) g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3));
    world.rocks.forEach((t, i) => { const a = hash(i, 3), b = hash(i, 8); o.position.set(t.x, t.y + t.r * 0.08, t.z); o.rotation.set((a - 0.5) * 0.5, t.yaw, (b - 0.5) * 0.4); o.scale.set(t.r * (0.95 + a * 0.2), t.r * (0.66 + b * 0.14), t.r * (0.95 + b * 0.2)); o.updateMatrix(); const c = tone[i % 4], ci = Math.min(NC - 1, Math.max(0, Math.floor((t.x + HALF) / CHUNK))), cj = Math.min(NC - 1, Math.max(0, Math.floor((t.z + HALF) / CHUNK))); soups[cj * NC + ci].add(t.r > 1.25 ? big : small, o.matrix, c); });
    const rocks = new Pieces(soups.map(s => [s.p.length ? s.geometry() : null]), toon({ vertexColors: true })); rocks.mesh.castShadow = rocks.mesh.receiveShadow = true; rocks.mesh.name = 'isle-rocks'; scene.add(rocks.mesh); var stones = rocks; }   // eslint-disable-line no-var

  // ---- grass, corn and flowers around the feet
  const kind = new Uint8Array(HALF * HALF), KIND: Record<string, number> = { wheat: 2, crop: 3, lavender: 4, rape: 5, meadow: 6, garden: 7, field: 1 }; for (let j = 0; j < HALF; j++) for (let i = 0; i < HALF; i++) { const x = i * 2 + 1 - HALF, z = j * 2 + 1 - HALF; if (world.surface(x, z) === 'grass' && !(plan.used[j * HALF + i] & (USE.road | USE.plot))) kind[j * HALF + i] = 1; } for (const p of plan.patches) { const k = KIND[p.tone] ?? 0; plan.each(p.poly, q => { if (kind[q] || k) kind[q] = plan.used[q] & (USE.road | USE.plot) ? 0 : k; }); } for (const d of islandData().decks) plan.each(quad(d.x, d.z, d.hx + 0.6, d.hz + 0.6, d.yaw), q => { kind[q] = 0; });
  const TUFT: { h: number; w: number; c: number[][] }[] = [[0.2, 1, ['#98a257', '#b4b061', '#8a9850', '#c4b264']], [0.72, 0.9, ['#dcb75a', '#e6c56c', '#cfa64c']], [0.34, 1.25, ['#7f9a52', '#8ba85a', '#71894c']], [0.42, 1, ['#9b83b5', '#ab95c0', '#8a9a62']], [0.5, 1, ['#e6cf4e', '#d9c448', '#9aa850']], [0.36, 1, ['#a3b066', '#c9b963', '#e9dfc0', '#d98a4a', '#93a358']], [0.13, 1, ['#97a95e', '#a6b468']]].map(([h, w, c]) => ({ h: h as number, w: w as number, c: (c as string[]).map(lin) }));
  const blades: number[] = [], up: number[] = []; for (let i = 0; i < 6; i++) { const a = i * 1.05 + hash(i, 1), r = 0.05 + hash(i, 2) * 0.1, hh = 0.65 + hash(i, 3) * 0.5, w = 0.03, x = Math.cos(a) * r, z = Math.sin(a) * r, nx = -Math.sin(a) * w, nz = Math.cos(a) * w; blades.push(x - nx, 0, z - nz, x + nx, 0, z + nz, x * 2.1, hh, z * 2.1); up.push(0, 1, 0, 0, 1, 0, 0, 1, 0); }
  const tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.Float32BufferAttribute(blades, 3)); tg.setAttribute('normal', new THREE.Float32BufferAttribute(up, 3)); const MAXT = 5200, reach = { value: 34 }, tm = toon({ side: THREE.DoubleSide }) as THREE.MeshToonMaterial; tm.onBeforeCompile = s => { Object.assign(s.uniforms, { eye, reach }); windOn(s); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec3 eye; uniform float reach;' + WIND_GLSL).replace('#include <begin_vertex>', 'vec3 transformed = position; { vec2 root = instanceMatrix[3].xz; float there = smoothstep(reach, reach * .7, distance(root, eye.xz)); transformed *= there; vec3 A = instanceMatrix[0].xyz, C = instanceMatrix[2].xyz, away = pushed(root); float high = position.y * instanceMatrix[1].y * there; vec2 to = (sway(root, position.y, .42) + away.xy * .7 * position.y) * high; transformed.y *= 1. - .6 * away.z * position.y; transformed.xz += vec2(dot(to, A.xz), dot(to, C.xz)) / dot(A, A); }'); s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;'); }; tm.customProgramCacheKey = () => 'tuft';
  const tufts = new THREE.InstancedMesh(tg, tm, MAXT); tufts.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAXT * 3), 3); tufts.instanceMatrix.setUsage(THREE.DynamicDrawUsage); tufts.frustumCulled = false; tufts.receiveShadow = true; tufts.count = 0; tufts.name = 'isle-grass'; scene.add(tufts);
  const sow = (ex: number, ez: number, R: number) => { const S = 0.92, M = tufts.instanceMatrix.array as Float32Array, K = tufts.instanceColor!.array as Float32Array; let n = 0; const i0 = Math.floor((ex - R) / S), i1 = Math.ceil((ex + R) / S), j0 = Math.floor((ez - R) / S), j1 = Math.ceil((ez + R) / S);
    for (let j = j0; j <= j1 && n < MAXT; j++) for (let i = i0; i <= i1 && n < MAXT; i++) { const a = hash(i, j), b = hash(i + 7777, j), x = (i + a) * S, z = (j + b) * S; if ((x - ex) ** 2 + (z - ez) ** 2 > R * R) continue; const gi = (x + HALF) >> 1, gj = (z + HALF) >> 1; if (gi < 0 || gj < 0 || gi >= HALF || gj >= HALF) continue; const k = kind[gj * HALF + gi]; if (!k) continue; const c = hash(i, j + 5555); if (k === 1 && c > 0.2 + smooth(0.35, 0.7, vn(x / 5, z / 5)) * 0.65) continue; if (k === 7 && c > 0.4) continue;
      const t = TUFT[k - 1], y = world.ground(x, z); if (y < 2) continue; const h = t.h * (0.75 + c * 0.6) * (k === 1 && woodAt(x, z).k > 0.3 ? 1.35 : 1), w = t.w * (0.8 + b * 0.5), yaw = a * 40, cs = Math.cos(yaw) * w, sn = Math.sin(yaw) * w, q = n * 16; M[q] = cs; M[q + 1] = 0; M[q + 2] = -sn; M[q + 3] = 0; M[q + 4] = 0; M[q + 5] = h; M[q + 6] = 0; M[q + 7] = 0; M[q + 8] = sn; M[q + 9] = 0; M[q + 10] = cs; M[q + 11] = 0; M[q + 12] = x; M[q + 13] = y - 0.02; M[q + 14] = z; M[q + 15] = 1; const p = t.c[Math.floor((k === 1 ? vn(x / 9 + 4, z / 9) * 0.7 + b * 0.3 : b) * 0.999 * t.c.length)]; K[n * 3] = p[0]; K[n * 3 + 1] = p[1]; K[n * 3 + 2] = p[2]; n++; }
    tufts.count = n; tufts.visible = n > 0; tufts.instanceMatrix.clearUpdateRanges(); tufts.instanceMatrix.addUpdateRange(0, n * 16); tufts.instanceMatrix.needsUpdate = true; tufts.instanceColor!.clearUpdateRanges(); tufts.instanceColor!.addUpdateRange(0, n * 3); tufts.instanceColor!.needsUpdate = true; };

  let lx = 1e9, ly = 1e9, lz = 1e9, gx = 1e9, gz = 1e9, zoom = 0, quality = -1; const n = [0, 0, 0, 0];
  /** Which kinds have leaves between the camera and the followed person right now, and which bushes may thin out: those you or the camera are in. Never let it depend on who else is inside: a bush that stays solid would give them away. */
  const REACH = [0.24, 0.37, 0.21, 0.95], LOWEST = [0.13, 0.4, 0.36, 0], some = [false, false, false, false], look = (f: Frame) => {
    some.fill(false); let n = 0; const w = seeThrough.value, c = stage.camera.position, o = open.value; for (const q of o) q.x = 1e6;
    if (w.w > 0.5) { const mx = (w.x + c.x) / 2, mz = (w.z + c.z) / 2, half = Math.hypot(w.x - c.x, w.z - c.z) / 2, R = half + 9; if (half > 20) return;
      for (let j = Math.max(0, Math.floor((mz - R + HALF) / CELL)); j <= Math.min(NG - 1, Math.floor((mz + R + HALF) / CELL)); j++) for (let i = Math.max(0, Math.floor((mx - R + HALF) / CELL)); i <= Math.min(NG - 1, Math.floor((mx + R + HALF) / CELL)); i++) for (const id of cells[j * NG + i]) { const t = trees[id], r = t.h * REACH[t.kind] + 0.3;
        if (t.kind < 3) { if (!some[t.kind] && t.y + t.h * LOWEST[t.kind] < Math.max(w.y, c.y) + 1.5 && Math.hypot(t.x - mx, t.z - mz) < r + half + 1.5) some[t.kind] = true; continue; }
        if (n > 3 || Math.hypot(t.x - w.x, t.z - w.z) > r && Math.hypot(t.x - c.x, t.z - c.z) > r) continue;
        { const e = id * 16; o[n++].set(mats[e + 12], mats[e + 13], mats[e + 14], 0); some[3] = true; } } }
    for (let k = 0; k < 4; k++) kinds[k].m.material = some[k] ? thin[k] : solid; };
  return { update(f) {
    look(f);
    const e = f.eye, q = stage.quality; eye.value.copy(e); near.value = NEAR[q] * Math.min(1.8, Math.sqrt(f.zoom)); const fresh = zoom !== f.zoom || quality !== q; zoom = f.zoom; quality = q;
    if (fresh || Math.abs(e.x - lx) + Math.abs(e.y - ly) + Math.abs(e.z - lz) > 5) {
      lx = e.x; ly = e.y; lz = e.z; const R = near.value + 7; n.fill(0);
      for (let j = Math.max(0, Math.floor((lz - R + HALF) / CELL)); j <= Math.min(NG - 1, Math.floor((lz + R + HALF) / CELL)); j++) for (let i = Math.max(0, Math.floor((lx - R + HALF) / CELL)); i <= Math.min(NG - 1, Math.floor((lx + R + HALF) / CELL)); i++) for (const t of cells[j * NG + i]) { const a = trees[t]; if ((a.x - lx) ** 2 + (a.y - ly) ** 2 + (a.z - lz) ** 2 > R * R) continue; const k = a.kind, c = n[k]; if (c >= MAXN) continue; n[k]++; const M = kinds[k].m.instanceMatrix.array as Float32Array, K = kinds[k].m.instanceColor!.array as Float32Array; for (let b = 0; b < 16; b++) M[c * 16 + b] = mats[t * 16 + b]; for (let b = 0; b < 3; b++) K[c * 3 + b] = cols[t * 3 + b]; }
      kinds.forEach((k, i) => { k.set(n[i]); const M = k.m.instanceMatrix, K = k.m.instanceColor!; M.clearUpdateRanges(); M.addUpdateRange(0, n[i] * 16); M.needsUpdate = true; K.clearUpdateRanges(); K.addUpdateRange(0, n[i] * 3); K.needsUpdate = true; });
      const s = Math.max(1, zoom * 0.6) * [0.7, 0.9, 1][q]; for (let j = 0; j < NC; j++) for (let i = 0; i < NC; i++) { const x = i * CHUNK - HALF, z = j * CHUNK - HALF, d = Math.hypot(Math.max(x - lx, 0, lx - x - CHUNK), Math.max(z - lz, 0, lz - z - CHUNK), Math.max(0, ly - 40)) / s; woods.show(j * NC + i, d < 330 ? 0 : 1); stones.show(j * NC + i, d < 520 ? 0 : -1); }
    }
    const T = TUFTS[q], low = e.y - world.ground(e.x, e.z) < 26 && T > 0; if (!low) { if (tufts.visible) { tufts.visible = false; gx = 1e9; } } else if (fresh || Math.abs(e.x - gx) + Math.abs(e.z - gz) > 3) { gx = e.x; gz = e.z; reach.value = T; sow(gx, gz, T + 3); }
  } };
}

/** One tree on its own, 0 fir, 1 broadleaf, 2 birch, 3 bush, for the asset viewer and the checks. */
export function treeModel(kind: 0 | 1 | 2 | 3, far = false): THREE.Object3D {
  const g = (far ? MID : FULL)[kind]()!.clone(), c = g.attributes.color, n = c.count, o = new Float32Array(n * 3), t = [PINE, LEAF, BIRCH, BUSH][kind][1]; for (let i = 0; i < n; i++) for (let q = 0; q < 3; q++) o[i * 3 + q] = c.array[i * 4 + q] * (c.array[i * 4 + 3] > 0.5 ? t[q] : 1);
  g.setAttribute('color', new THREE.BufferAttribute(o, 3)); const m = new THREE.Mesh(g, toon({ vertexColors: true }) as THREE.Material); m.scale.setScalar([14, 10, 10, 1.7][kind]); m.castShadow = m.receiveShadow = true; return m;
}
