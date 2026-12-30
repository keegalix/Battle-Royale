// A quick writer for flat-shaded coloured geometry, for the many thousand small parts buildings are made of. Same look as Kit, but 20 bytes a corner, indexed, and fast enough to do the whole island while loading.
// The fourth colour channel says how the part shines at night: 0 not at all, about 0.5 a surface in a lit room, 0.75 to 1 a lamp or a lit window seen from afar.
import * as THREE from 'three';
import { middle } from './facing.ts';
export type RGB = [number, number, number];
const lin = (v: number) => v < 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4, seen = new Map<string, RGB>();
export function rgb(hex: string): RGB { let c = seen.get(hex); if (!c) { const n = parseInt(hex.slice(1), 16); c = [lin((n >> 16 & 255) / 255), lin((n >> 8 & 255) / 255), lin((n & 255) / 255)]; seen.set(hex, c); } return c; }
const back = (v: number) => Math.round(255 * Math.min(1, Math.max(0, v < 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055))).toString(16).padStart(2, '0');
/** lighter or darker, and mixed */
const shaded = new Map<string, string>();
export function shade(hex: string, k: number): string { const key = hex + k; let s = shaded.get(key); if (!s) { const c = rgb(hex); s = '#' + back(c[0] * k) + back(c[1] * k) + back(c[2] * k); shaded.set(key, s); } return s; }
export const mix = (a: string, b: string, t: number) => { const p = rgb(a), q = rgb(b); return '#' + p.map((v, i) => back(v + (q[i] - v) * t)).join(''); };

export class Geo {
  pos = new Float32Array(3 * 4096); nor = new Int8Array(4 * 4096); col = new Uint8Array(4 * 4096); idx = new Uint32Array(6 * 4096); nv = 0; ni = 0;
  /** where the next parts go: moved by o, turned by (c, s) about the vertical, mirrored in x */ ox = 0; oy = 0; oz = 0; c = 1; s = 0; f = 1; lit = 0; /** every box and drum gets all its faces, whatever the caller says it can do without */ whole = false;
  /** how wide the solid is that each triangle belongs to, for leaving out what is too small to see. Loose faces are never left out */ sz = new Float32Array(4096 * 2); wide = 9;
  at(x: number, y: number, z: number, yaw = 0, flip = false) { this.ox = x; this.oy = y; this.oz = z; this.c = Math.cos(yaw); this.s = Math.sin(yaw); this.f = flip ? -1 : 1; return this; }
  home() { return this.at(0, 0, 0); }
  private room(v: number, i: number) {
    if ((this.nv + v) * 3 > this.pos.length) { const n = this.pos.length * 2; const p = new Float32Array(n); p.set(this.pos); this.pos = p; const q = new Int8Array(n / 3 * 4); q.set(this.nor); this.nor = q; const c = new Uint8Array(n / 3 * 4); c.set(this.col); this.col = c; }
    if (this.ni + i > this.idx.length) { const q = new Uint32Array(this.idx.length * 2); q.set(this.idx); this.idx = q; const z = new Float32Array(q.length / 3 + 1); z.set(this.sz); this.sz = z; }
  }
  private vert(x: number, y: number, z: number) { const i = this.nv++, X = x * this.f; this.pos[i * 3] = X * this.c + z * this.s + this.ox; this.pos[i * 3 + 1] = y + this.oy; this.pos[i * 3 + 2] = -X * this.s + z * this.c + this.oz; }
  /** a flat polygon with corners anticlockwise as seen from its front */
  poly(p: number[], colour: string, lit = this.lit) {
    const n = p.length / 3; this.room(n, (n - 2) * 3); const v = this.nv, C = rgb(colour); for (let i = 0; i < n; i++) this.vert(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]);
    const P = this.pos, a = v * 3; let nx = 0, ny = 0, nz = 0; for (let i = 1; i < n - 1; i++) { const b = a + i * 3, c = b + 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], wx = P[c] - P[a], wy = P[c + 1] - P[a + 1], wz = P[c + 2] - P[a + 2]; nx += uy * wz - uz * wy; ny += uz * wx - ux * wz; nz += ux * wy - uy * wx; }
    const L = (Math.hypot(nx, ny, nz) || 1) * this.f / 127, r = Math.round(C[0] * 255), g = Math.round(C[1] * 255), e = Math.round(C[2] * 255), l = Math.round(lit * 255);
    for (let i = v; i < v + n; i++) { this.nor[i * 4] = nx / L; this.nor[i * 4 + 1] = ny / L; this.nor[i * 4 + 2] = nz / L; this.col[i * 4] = r; this.col[i * 4 + 1] = g; this.col[i * 4 + 2] = e; this.col[i * 4 + 3] = l; }
    for (let i = 1; i < n - 1; i++) { this.sz[this.ni / 3] = this.wide; this.idx[this.ni++] = v; if (this.f > 0) { this.idx[this.ni++] = v + i; this.idx[this.ni++] = v + i + 1; } else { this.idx[this.ni++] = v + i + 1; this.idx[this.ni++] = v + i; } } return this;
  }
  /** a box standing on y, centred on x and z. skip: faces to leave out, any of 'b' bottom, 't' top, 'n' -z, 's' +z, 'w' -x, 'e' +x */
  box(w: number, h: number, d: number, x: number, y: number, z: number, c: string, skip = 'b', top = c) {
    if (h < 1e-3) return this; this.wide = middle(w, h, d); const a = x - w / 2, b = x + w / 2, e = z - d / 2, f = z + d / 2, g = y + h; if (this.whole) skip = '';
    if (!skip.includes('t')) this.poly([a, g, f, b, g, f, b, g, e, a, g, e], top); if (!skip.includes('b')) this.poly([a, y, e, b, y, e, b, y, f, a, y, f], c); if (!skip.includes('n')) this.poly([b, y, e, a, y, e, a, g, e, b, g, e], c); if (!skip.includes('s')) this.poly([a, y, f, b, y, f, b, g, f, a, g, f], c); if (!skip.includes('w')) this.poly([a, y, e, a, y, f, a, g, f, a, g, e], c); if (!skip.includes('e')) this.poly([b, y, f, b, y, e, b, g, e, b, g, f], c); this.wide = 9; return this;
  }
  /** a bar from one point to another, w wide and h high */
  beam(p: number[], q: number[], w: number, h: number, c: string) {
    this.wide = middle(w, h, Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2])); let dx = q[0] - p[0], dy = q[1] - p[1], dz = q[2] - p[2]; const L = Math.hypot(dx, dy, dz) || 1; dx /= L; dy /= L; dz /= L; let sx = dz, sz = -dx; const S = Math.hypot(sx, sz); if (S < 1e-4) { sx = 1; sz = 0; } else { sx /= S; sz /= S; } const ux = dy * sz, uy = dz * sx - dx * sz, uz = -dy * sx, W = w / 2, H = h / 2 * (uy < 0 ? -1 : 1), k = (e: number[], a: number, b: number) => [e[0] + sx * W * a + ux * H * b, e[1] + uy * H * b, e[2] + sz * W * a + uz * H * b];
    const A = [k(p, -1, -1), k(p, 1, -1), k(p, 1, 1), k(p, -1, 1)], B = [k(q, -1, -1), k(q, 1, -1), k(q, 1, 1), k(q, -1, 1)], flip = (sx * (uy * H * dz - uz * H * dy) + sz * (ux * H * dy - uy * H * dx)) > 0;
    const face = (a: number[], b: number[], e: number[], f: number[]) => flip ? this.poly([...f, ...e, ...b, ...a], c) : this.poly([...a, ...b, ...e, ...f], c); for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; face(A[i], B[i], B[j], A[j]); } face(A[0], A[1], A[2], A[3]); face(B[3], B[2], B[1], B[0]); this.wide = 9; return this;
  }
  /** a round thing: r at the bottom, r2 at the top, standing on y. axis 'x' or 'z' lays it down, then (x, y, z) is its middle */
  drum(r: number, h: number, x: number, y: number, z: number, c: string, n = 8, r2 = r, axis: 'x' | 'y' | 'z' = 'y', top = c) {
    this.wide = middle(2 * Math.max(r, r2), 2 * Math.max(r, r2), h); const turn = axis === 'x' && n % 2 ? Math.PI : 0, P = (e: number, R: number, t: number): number[] => { const a = e + turn, u = Math.cos(a) * R, v = Math.sin(a) * R; return axis === 'y' ? [x + u, y + t, z - v] : axis === 'x' ? [x + t - h / 2, y + u, z + v] : [x + u, y + v, z + t - h / 2]; };
    for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, b = (i + 1) / n * Math.PI * 2; this.poly([...P(a, r, 0), ...P(b, r, 0), ...(r2 > 0.001 ? P(b, r2, h) : []), ...P(a, r2, h)], c); }
    const ring = (R: number, t: number) => { const l: number[] = []; for (let i = 0; i < n; i++) l.push(...P(i / n * Math.PI * 2, R, t)); return l; }; if (r2 > 0.001) this.poly(ring(r2, h), top); if (axis !== 'y' || this.whole) { const l = ring(r, 0), m: number[] = []; for (let i = n - 1; i >= 0; i--) m.push(l[i * 3], l[i * 3 + 1], l[i * 3 + 2]); this.poly(m, axis === 'y' ? c : top); } this.wide = 9; return this;
  }
  /** an outline in (z, y) pushed out along x from a to b. Outline anticlockwise as seen from +x (z to the left) */
  slab(o: [number, number][], a: number, b: number, c: string, side = c) { const n = o.length, span = (k: 0 | 1) => { let l = 1e9, u = -1e9; for (const p of o) { l = Math.min(l, p[k]); u = Math.max(u, p[k]); } return u - l; }; this.wide = middle(span(0), span(1), b - a); for (let i = 0; i < n; i++) { const p = o[i], q = o[(i + 1) % n]; this.poly([a, p[1], p[0], a, q[1], q[0], b, q[1], q[0], b, p[1], p[0]], c); } this.poly(o.flatMap(p => [b, p[1], p[0]]), side); this.poly([...o].reverse().flatMap(p => [a, p[1], p[0]]), side); this.wide = 9; return this; }
  get tris() { return this.ni / 3; }
  /** hands the geometry over and starts afresh */
  done(): THREE.BufferGeometry | null {
    if (!this.nv) return null; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.pos.slice(0, this.nv * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(this.nor.slice(0, this.nv * 4), 4, true)); g.setAttribute('color', new THREE.BufferAttribute(this.col.slice(0, this.nv * 4), 4, true)); g.setIndex(new THREE.BufferAttribute(this.idx.slice(0, this.ni), 1)); g.userData.sz = this.sz.slice(0, this.ni / 3);
    let a = 1e9, b = 1e9, c = 1e9, d = -1e9, e = -1e9, f = -1e9; for (let i = 0; i < this.nv * 3; i += 3) { const x = this.pos[i], y = this.pos[i + 1], z = this.pos[i + 2]; if (x < a) a = x; if (x > d) d = x; if (y < b) b = y; if (y > e) e = y; if (z < c) c = z; if (z > f) f = z; }
    g.boundingBox = new THREE.Box3(new THREE.Vector3(a, b, c), new THREE.Vector3(d, e, f)); g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere()); this.nv = this.ni = 0; this.lit = 0; this.home(); return g;
  }
}
const FONT: Record<string, string> = { A: '757555', B: '656556', C: '744447', D: '655556', E: '746447', F: '746444', G: '745557', H: '557555', I: '722227', K: '556655', L: '444447', M: '577555', N: '677555', O: '755557', P: '757444', R: '756655', S: '743117', T: '722222', U: '555557', V: '555552', X: '552255', Y: '557222', 1: '262227', 2: '717447', 3: '717117', 4: '557111' };
/** block letters on a wall that faces -z, read from outside. (x, y) is the middle */
export function letters(g: Geo, t: string, x: number, y: number, z: number, size: number, c: string, deep = 0.06, lit = 0) {
  const u = size / 6, wide = t.length * 4 - 1, was = g.lit; g.lit = lit; for (let n = 0; n < t.length; n++) { const f = FONT[t[n]]; if (!f) continue; for (let r = 0; r < 6; r++) { const b = +f[r]; for (let i = 0; i < 3; i++) if (b & (4 >> i)) { let k = i; while (k < 2 && b & (4 >> (k + 1))) k++; g.box((k - i + 1) * u, u, deep, x + (wide / 2 - n * 4 - (i + k + 1) / 2) * u, y + (2 - r) * u, z, c, 'bs'); i = k; } } } g.lit = was;
}
