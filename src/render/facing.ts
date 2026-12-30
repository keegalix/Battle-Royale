// Draws only what can be seen of big batches. The triangles of a model are sorted into groups that face the same way, so that a group whose back is turned to the eye is left out as a whole: the picture is exactly the same with about half the triangles. Within a group the big parts come first, so that what would be smaller than a pixel is left out by drawing less of it. Everything goes by the size on screen: a scope brings the small things back.
// Built on three's BatchedMesh, whose lists are filled in directly (three is pinned to 0.170). The graphics driver goes through those lists one by one, so ranges that touch are joined and groups are kept few.
import * as THREE from 'three';

/** Widths in metres at which parts may be left out, small to large. */
export const STEPS = [0.012, 0.018, 0.027, 0.04, 0.06, 0.09, 0.135, 0.2, 0.3, 0.45, 0.68, 1.0];
/** How wide a thing counts: its second longest side, since what is thinner than a pixel that way cannot be made out. Long lines stay visible for longer and count for up to 1.7 times that. */
export const middle = (a: number, b: number, c: number) => { const long = Math.max(a, b, c); return Math.max(Math.min(a, b), Math.min(Math.max(a, b), c)) * Math.min(1.7, Math.sqrt(Math.max(1, long / 1.5))); };
export interface Part { /** first corner within the geometry, and how many when everything is drawn */ s: number; n: number; /** all face along (x, y, z) and lie at least `off` along it. No direction: always drawn */ x: number; y: number; z: number; off: number; /** for a bundle of directions: sine of how far they spread, else -1 */ cone: number; /** how many corners belong to parts at least STEPS[k] wide */ steps: Int32Array; /** middle and radius */ cx: number; cy: number; cz: number; r: number }
export interface Shape { parts: Part[]; x: number; y: number; z: number; r: number }

/** how many of STEPS a width reaches */
const reach = (w: number) => { let k = 0; while (k < STEPS.length && w >= STEPS[k]) k++; return k; }, tally = new Int32Array(STEPS.length + 2), xyz = new Float64Array(9);
/** writes the triangles of a list to `out`, wide ones first, and measures them */
function finish(list: number[], sz: Float32Array | number[], at: (tri: number, out: Float64Array) => void, out: Int32Array, o: number, n: [number, number, number, number]): Part {
  const steps = new Int32Array(STEPS.length), K = STEPS.length; tally.fill(0); for (const t of list) tally[K - reach(sz[t]) + 1]++; for (let k = 0; k < K; k++) { tally[k + 1] += tally[k]; steps[K - 1 - k] = tally[k + 1] * 3; } let a = 1e9, b = 1e9, c = 1e9, d = -1e9, e = -1e9, f = -1e9, off = 1e9;
  for (const t of list) { out[o + tally[K - reach(sz[t])]++] = t; at(t, xyz); for (let k = 0; k < 9; k += 3) { const x = xyz[k], y = xyz[k + 1], z = xyz[k + 2], q = x * n[0] + y * n[1] + z * n[2]; if (x < a) a = x; if (y < b) b = y; if (z < c) c = z; if (x > d) d = x; if (y > e) e = y; if (z > f) f = z; if (q < off) off = q; } }
  return { s: o * 3, n: list.length * 3, x: n[0], y: n[1], z: n[2], off, cone: n[3], steps, cx: (a + d) / 2, cy: (b + e) / 2, cz: (c + f) / 2, r: Math.hypot(d - a, e - b, f - c) / 2 };
}
const around = (parts: Part[]): Shape => { const lo = new THREE.Vector3(1e9, 1e9, 1e9), hi = new THREE.Vector3(-1e9, -1e9, -1e9), v = new THREE.Vector3(); for (const p of parts) { lo.min(v.set(p.cx - p.r, p.cy - p.r, p.cz - p.r)); hi.max(v.set(p.cx + p.r, p.cy + p.r, p.cz + p.r)); } let r = 0; const x = (lo.x + hi.x) / 2, y = (lo.y + hi.y) / 2, z = (lo.z + hi.z) / 2; for (const p of parts) r = Math.max(r, Math.hypot(p.cx - x, p.cy - y, p.cz - z) + p.r); return { parts, x, y, z, r }; };

/** Sorts the triangles of an indexed, flat-shaded geometry (its index is rewritten) by exact direction, and by height where `cuts` are given. userData.sz: the width of the part each triangle belongs to. */
export function sortFaces(g: THREE.BufferGeometry, cuts: number[] = []): Shape {
  const ix = g.index!.array as Uint32Array, P = g.attributes.position.array as Float32Array, N = g.attributes.normal.array as Int8Array, n = ix.length / 3, sz = (g.userData.sz as Float32Array | undefined) ?? new Float32Array(n).fill(9), groups = new Map<number, { b: number; d: [number, number, number]; l: number[] }>(), loose = new Map<number, number[]>();
  for (let t = 0; t < n; t++) { const i = ix[t * 3], x = N[i * 4], y = N[i * 4 + 1], z = N[i * 4 + 2]; let band = 0; if (cuts.length) { const m = (P[i * 3 + 1] + P[ix[t * 3 + 1] * 3 + 1] + P[ix[t * 3 + 2] * 3 + 1]) / 3; while (band < cuts.length && m > cuts[band]) band++; }
    // directions along an axis come out as 126 or 127
    const X = x > 125 ? 127 : x < -125 ? -127 : x, Y = y > 125 ? 127 : y < -125 ? -127 : y, Z = z > 125 ? 127 : z < -125 ? -127 : z, one = Math.abs(X) === 127 ? 1 : Math.abs(Y) === 127 ? 2 : Math.abs(Z) === 127 ? 3 : 0, k = (((band * 256 + (one > 1 ? 0 : X) + 128) * 256 + (one && one !== 2 ? 0 : Y) + 128) * 256) + (one && one !== 3 ? 0 : Z) + 128; let e = groups.get(k);
    if (!e) { const L = Math.hypot(x, y, z) || 1; groups.set(k, e = { b: band, d: one ? [one === 1 ? Math.sign(X) : 0, one === 2 ? Math.sign(Y) : 0, one === 3 ? Math.sign(Z) : 0] : [x / L, y / L, z / L], l: [] }); } e.l.push(t); }
  const out = new Int32Array(n), parts: Part[] = [], at = (t: number, v: Float64Array) => { for (let k = 0; k < 3; k++) { const i = ix[t * 3 + k] * 3; v[k * 3] = P[i]; v[k * 3 + 1] = P[i + 1]; v[k * 3 + 2] = P[i + 2]; } }; let done = 0; const add = (l: number[], d: [number, number, number, number]) => { parts.push(finish(l, sz, at, out, done, d)); done += l.length; };
  // the four sides go round in a circle, so that the two or three one can see mostly lie next to each other
  const turn = (d: number[]) => Math.abs(d[1]) > 0.99 ? d[1] * 9 : Math.atan2(d[0], d[2]);
  for (const e of [...groups.values()].sort((a, b) => a.b - b.b || turn(a.d) - turn(b.d))) { if (e.l.length < 24) { const b = e.b; loose.set(b, (loose.get(b) ?? []).concat(e.l)); } else add(e.l, [e.d[0], e.d[1], e.d[2], -1]); }
  for (const l of loose.values()) add(l, [0, 0, 0, -1]);
  const next = new Uint32Array(ix.length); out.forEach((t, i) => { for (let k = 0; k < 3; k++) next[i * 3 + k] = ix[t * 3 + k]; }); ix.set(next); return around(parts);
}

/** Loose triangles of many small things, turned any way: bundled into eight directions round about, up and down, in a few classes of size. */
export class Heap {
  private p = new Float32Array(9 * 512); private c = new Uint8Array(12 * 512); private z = new Float32Array(512); private n = 0;
  /** adds a geometry without an index (or with one), moved into place. sz: width of the part for each triangle */
  add(g: THREE.BufferGeometry, m: THREE.Matrix4 | null, sz: Float32Array, scale = 1) {
    const P = g.attributes.position.array as Float32Array, C = g.attributes.color, A = C.array, S = C.itemSize, ix = g.index?.array, n = ix ? ix.length : P.length / 3, byte = A instanceof Uint8Array ? 1 : 255, e = m?.elements, t0 = this.n, need = t0 + n / 3; if (need > this.z.length) { const l = Math.max(need, this.z.length * 2), p = new Float32Array(l * 9), c = new Uint8Array(l * 12), z = new Float32Array(l); p.set(this.p.subarray(0, t0 * 9)); c.set(this.c.subarray(0, t0 * 12)); z.set(this.z.subarray(0, t0)); this.p = p; this.c = c; this.z = z; }
    for (let i = 0, o = t0 * 9, q = t0 * 12; i < n; i++, o += 3, q += 4) { const k = ix ? ix[i] : i, x = P[k * 3], y = P[k * 3 + 1], z = P[k * 3 + 2]; if (e) { this.p[o] = e[0] * x + e[4] * y + e[8] * z + e[12]; this.p[o + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; this.p[o + 2] = e[2] * x + e[6] * y + e[10] * z + e[14]; } else { this.p[o] = x; this.p[o + 1] = y; this.p[o + 2] = z; } for (let a = 0; a < 3; a++) this.c[q + a] = Math.min(255, A[k * S + a] * byte); this.c[q + 3] = 255; if (i % 3 === 0) this.z[t0 + i / 3] = sz[i / 3] * scale; } this.n = need;
  }
  build(): { g: THREE.BufferGeometry; s: Shape } | null {
    const n = this.n; if (!n) return null; const p = this.p, N = new Float32Array(n * 3), way = (i: number) => { const j = i * 9, ux = p[j + 3] - p[j], uy = p[j + 4] - p[j + 1], uz = p[j + 5] - p[j + 2], vx = p[j + 6] - p[j], vy = p[j + 7] - p[j + 1], vz = p[j + 8] - p[j + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z) || 1; N[i * 3] = x / l; N[i * 3 + 1] = y / l; N[i * 3 + 2] = z / l; };
    const bins = new Map<number, number[]>(); for (let i = 0; i < n; i++) { way(i); const x = N[i * 3], y = N[i * 3 + 1], z = N[i * 3 + 2], w = this.z[i], tier = w >= 0.45 ? 0 : w >= 0.135 ? 1 : 2, dir = y > 0.75 ? 8 : y < -0.75 ? 9 : Math.floor(((Math.atan2(x, z) / Math.PI + 1) * 4 + 0.5)) % 8, k = tier * 10 + dir; let l = bins.get(k); if (!l) bins.set(k, l = []); l.push(i); }
    const out = new Int32Array(n), parts: Part[] = [], at = (t: number, v: Float64Array) => { for (let k = 0; k < 9; k++) v[k] = p[t * 9 + k]; }; let done = 0;
    for (const [, l] of [...bins].sort((a, b) => a[0] - b[0])) { let x = 0, y = 0, z = 0; for (const i of l) { x += N[i * 3]; y += N[i * 3 + 1]; z += N[i * 3 + 2]; } const L = Math.hypot(x, y, z) || 1; x /= L; y /= L; z /= L; let c = 1; for (const i of l) c = Math.min(c, x * N[i * 3] + y * N[i * 3 + 1] + z * N[i * 3 + 2]); parts.push(finish(l, this.z, at, out, done, c > 0.05 ? [x, y, z, Math.sqrt(1 - c * c)] : [0, 0, 0, -1])); done += l.length; }
    const pos = new Float32Array(n * 9), nor = new Int8Array(n * 12), col = new Uint8Array(n * 12); out.forEach((t, i) => { for (let k = 0; k < 9; k++) pos[i * 9 + k] = p[t * 9 + k]; for (let k = 0; k < 12; k++) col[i * 12 + k] = this.c[t * 12 + k]; for (let k = 0; k < 3; k++) for (let q = 0; q < 3; q++) nor[(i * 3 + k) * 4 + q] = N[t * 3 + q] * 127; });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true)); g.setAttribute('color', new THREE.BufferAttribute(col, 4, true)); this.p = new Float32Array(0); this.c = new Uint8Array(0); this.z = new Float32Array(0); this.n = 0; return { g, s: around(parts) };
  }
}
/** Works out for each triangle of a geometry how wide the solid is that it belongs to: corners at the same place belong together. */
export function widths(g: THREE.BufferGeometry): Float32Array {
  const P = g.attributes.position.array as Float32Array, ix = g.index?.array, n = ix ? ix.length : P.length / 3, of = new Int32Array(n), up = new Int32Array(n), find = (i: number) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }; let size = 16; while (size < n * 2) size *= 2; const slot = new Int32Array(size).fill(-1), Q = new Int32Array(n * 3); let ids = 0;
  for (let i = 0; i < n; i++) { const k = (ix ? ix[i] : i) * 3, x = Math.round(P[k] * 2e3), y = Math.round(P[k + 1] * 2e3), z = Math.round(P[k + 2] * 2e3); let h = (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)); h = (h ^ h >>> 15) & size - 1; for (;; h = h + 1 & size - 1) { const e = slot[h]; if (e < 0) { slot[h] = ids; Q[ids * 3] = x; Q[ids * 3 + 1] = y; Q[ids * 3 + 2] = z; up[ids] = ids; of[i] = ids++; break; } if (Q[e * 3] === x && Q[e * 3 + 1] === y && Q[e * 3 + 2] === z) { of[i] = e; break; } } }
  for (let i = 0; i < n; i += 3) { up[find(of[i])] = find(of[i + 1]); up[find(of[i + 1])] = find(of[i + 2]); } const box = new Float32Array(ids * 6); for (let i = 0; i < ids * 6; i++) box[i] = i % 6 < 3 ? 1e9 : -1e9;
  for (let i = 0; i < ids; i++) { const r = find(i) * 6; for (let a = 0; a < 3; a++) { const v = Q[i * 3 + a] / 2e3; if (v < box[r + a]) box[r + a] = v; if (v > box[r + a + 3]) box[r + a + 3] = v; } }
  const out = new Float32Array(n / 3); for (let t = 0; t < n / 3; t++) { const r = find(of[t * 3]) * 6; out[t] = middle(box[r + 3] - box[r], box[r + 4] - box[r + 1], box[r + 5] - box[r + 2]); } return out;
}

/** for comparing pictures: draws everything near and in full */
export const WHOLE = { on: false };
declare const __DEV__: boolean; if (typeof __DEV__ !== 'undefined' && __DEV__) (globalThis as any).brWhole = WHOLE;
const M = new THREE.Matrix4(), FR = new THREE.Frustum(), SP = new THREE.Sphere(), E = new THREE.Vector3();
/** How many metres one pixel is wide at a distance of one metre. */
export const pixel = (c: THREE.PerspectiveCamera, high: number) => WHOLE.on ? 0 : 2 * Math.tan(c.fov * Math.PI / 360) / Math.max(200, high);
/** One batch with one draw call. `fill` is asked anew for every picture, the shadow's too, and puts in what it wants with `shape`. */
export class Facing {
  readonly mesh: any; /** number of pieces in the last picture */ n = 0; private max: number; private bytes: number; private last = -1; private lastN = 0;
  /** the eye, and whether this is the picture itself or its shadow */ eye = E; view = true; frustum = FR;
  constructor(instances: number, draws: number, verts: number, index: number, material: THREE.Material, fill: (b: Facing) => void) {
    const b = this.mesh = new THREE.BatchedMesh(Math.max(instances, draws), Math.max(3, verts), Math.max(3, index), material) as any; this.max = b._multiDrawCounts.length; this.bytes = index ? (verts > 65535 ? 4 : 2) : 1; b.frustumCulled = b.perObjectFrustumCulled = b.sortObjects = false;
    const go = (camera: THREE.Camera, view: boolean) => { this.view = view; M.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); FR.setFromProjectionMatrix(M); E.setFromMatrixPosition(camera.matrixWorld); this.n = 0; this.last = -1; if (index) this.bytes = b.geometry.index.array.BYTES_PER_ELEMENT; fill(this); b._multiDrawCount = this.n; this.lastN = this.n; if (this.n) b._indirectTexture.needsUpdate = true; };
    b.onBeforeRender = (_r: unknown, _s: unknown, camera: THREE.Camera) => go(camera, true); b.onBeforeShadow = (_r: unknown, _o: unknown, _c: unknown, shadow: THREE.Camera) => go(shadow, false); b._multiDrawCount = 0;
  }
  /** adds a geometry, and says where in the batch it starts */
  add(g: THREE.BufferGeometry, verts = -1, index = -1): { id: number; at: number } { const id = this.mesh.addGeometry(g, verts, index); return { id, at: this.start(id) }; }
  start(id: number): number { const r = this.mesh._geometryInfo[id]; return r.start; }
  place(m: THREE.Matrix4): number { const i = this.mesh.addInstance(0); this.mesh.setMatrixAt(i, m); return i; }
  range(inst: number, s: number, n: number) {
    if (n <= 0) return; const b = this.mesh, i = this.n - 1, B = this.bytes; if (i >= 0 && this.last === s && b._indirectTexture.image.data[i] === inst) { b._multiDrawCounts[i] += n; this.last = s + n; return; }
    if (this.n >= this.max) return; b._multiDrawStarts[this.n] = s * B; b._multiDrawCounts[this.n] = n; b._indirectTexture.image.data[this.n++] = inst; this.last = s + n;
  }
  sees(x: number, y: number, z: number, r: number) { SP.center.set(x, y, z); SP.radius = r; return FR.intersectsSphere(SP); }
  /** draws a shape: at: where it starts, (x, y, z): the eye as the shape sees it, small: leave out what is thinner than this */
  shape(inst: number, at: number, s: Shape, x: number, y: number, z: number, small: number, all = false) {
    let k = -1; while (k < STEPS.length - 1 && STEPS[k + 1] <= small) k++;
    for (const p of s.parts) { if (!all && (p.x || p.y || p.z)) { const dx = x - p.cx, dy = y - p.cy, dz = z - p.cz, d = Math.sqrt(dx * dx + dy * dy + dz * dz); if (p.cone < 0 ? x * p.x + y * p.y + z * p.z < p.off - 0.01 - d * (Math.abs(p.x) + Math.abs(p.y) + Math.abs(p.z) > 1.0001 ? 0.012 : 0) : dx * p.x + dy * p.y + dz * p.z < -(p.cone + 0.01) * d - p.r) continue; } this.range(inst, at + p.s, k < 0 ? p.n : p.steps[k]); }
  }
  get pieces() { return this.lastN; }
}
