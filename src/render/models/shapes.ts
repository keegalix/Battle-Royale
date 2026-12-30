// Building blocks for the models: the shared Kit plus extruded profiles, turned parts, tubes, and colours that are filled in per instance.
import * as THREE from 'three';
import { Kit, loft } from '../look/kit.js';

export type V3 = readonly [number, number, number];
export type P2 = readonly [number, number];
/** A face painted with this is left out. */
export const SKIP = '#fe00ff';
const hex = (n: number) => Math.round(n).toString(16).padStart(2, '0');
/** A colour chosen per instance: slot 1..30, k its brightness (0..1.2). Usable anywhere a colour is. */
export const slot = (s: number, k = 1) => '#fe' + hex(k * 200) + hex(224 + s);

const col = new THREE.Color();
/** Triangles, flat shaded, in one colour. */
export function soup(pos: number[], c: string): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
  const n = pos.length / 3, a = new Float32Array(n * 3); col.set(c); for (let i = 0; i < n; i++) col.toArray(a, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g;
}

export class Shape extends Kit {
  /** hi: every detail. Otherwise the same object with only what can be seen from a few metres away */
  hi: boolean; bone = 0; kind = 0; private at: THREE.Matrix4 | null = null;
  constructor(hi = true) { super(); this.hi = hi; }
  /** sides of a round part */
  n(hi: number, lo = Math.max(5, Math.ceil(hi / 2))) { return this.hi ? hi : lo; }
  override add(g: THREE.BufferGeometry): this { if (this.at) g.applyMatrix4(this.at); g.userData = { bone: this.bone, kind: this.kind }; this.l.push(g); return this; }
  /** everything made inside fn is moved and turned (turn first, order YXZ) */
  put(x: number, y: number, z: number, rx: number, ry: number, rz: number, fn: () => void, scale: V3 = [1, 1, 1]): this {
    const was = this.at, m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(...scale));
    this.at = was ? was.clone().multiply(m) : m; fn(); this.at = was; return this;
  }
  /** a side view, given as [z, y] points, made `w` thick across x with chamfered edges */
  slab(pts: readonly P2[], w: number, c: string, o: { x?: number; bevel?: number; side?: string } = {}): this {
    const { x = 0, bevel = Math.min(0.003, w * 0.2), side = c } = o, n = pts.length; let area = 0; for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n]; area += a[0] * b[1] - b[0] * a[1]; }
    const p = area < 0 ? [...pts].reverse() : pts, h = w / 2, b = this.hi ? bevel : 0;
    const inner = b ? p.map((q, i) => { const a = p[(i + n - 1) % n], d = p[(i + 1) % n], e1 = Math.hypot(q[0] - a[0], q[1] - a[1]) || 1, e2 = Math.hypot(d[0] - q[0], d[1] - q[1]) || 1, n1 = [(q[1] - a[1]) / e1, -(q[0] - a[0]) / e1], n2 = [(d[1] - q[1]) / e2, -(d[0] - q[0]) / e2], k = b / Math.max(0.45, 1 + n1[0] * n2[0] + n1[1] * n2[1]); return [q[0] - (n1[0] + n2[0]) * k, q[1] - (n1[1] + n2[1]) * k] as P2; }) : p;
    const cap: number[] = [], wall: number[] = [], P = (q: P2, X: number, o: number[]) => o.push(x + X, q[1], q[0]);
    for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(inner.map(q => new THREE.Vector2(q[0], q[1])), [])) { P(inner[i], -h, cap); P(inner[j], -h, cap); P(inner[k], -h, cap); P(inner[i], h, cap); P(inner[k], h, cap); P(inner[j], h, cap); }
    const quad = (A: P2, xa: number, B: P2, xb: number, C: P2, D: P2) => { P(A, xa, wall); P(C, xb, wall); P(B, xa, wall); P(A, xa, wall); P(D, xb, wall); P(C, xb, wall); };
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; quad(p[i], -h + b, p[j], h - b, p[j], p[i]); if (b) { quad(inner[i], -h, inner[j], -h + b, p[j], p[i]); quad(p[i], h - b, p[j], h, inner[j], inner[i]); } }
    return this.add(soup(cap, side)).add(soup(wall, c));
  }
  /** turned on a lathe along z: [radius, z] points with z going up for an outer face, down for an inner one. Always a closed solid: ends that do not reach the axis get a lid, unless the outline is a loop */
  turn(pts: readonly P2[], c: string, x = 0, y = 0, n = 12, axis: 'x' | 'y' | 'z' = 'z', z = 0): this {
    { const f = pts[0], l = pts[pts.length - 1]; if (f[0] !== l[0] || f[1] !== l[1]) pts = [...(f[0] > 2e-4 ? [[0, f[1]] as P2] : []), ...pts, ...(l[0] > 2e-4 ? [[0, l[1]] as P2] : [])]; }
    let g: THREE.BufferGeometry = new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), this.n(n)); if (axis === 'z') g.rotateX(Math.PI / 2); else if (axis === 'x') g.rotateZ(-Math.PI / 2);
    g = g.toNonIndexed(); g.deleteAttribute('uv'); const P = g.getAttribute('position'), out: number[] = []; // faces at the axis have no size: leave them out
    for (let i = 0; i < P.count; i += 3) { const a = new THREE.Vector3().fromBufferAttribute(P, i), b = new THREE.Vector3().fromBufferAttribute(P, i + 1), d = new THREE.Vector3().fromBufferAttribute(P, i + 2); if (b.clone().sub(a).cross(d.clone().sub(a)).lengthSq() > 1e-16) out.push(a.x + x, a.y + y, a.z + z, b.x + x, b.y + y, b.z + z, d.x + x, d.y + y, d.z + z); }
    return this.add(soup(out, c));
  }
  /** a strip of thickness t that follows [z, y] points, w wide, with mitred corners */
  strap(pts: readonly P2[], t: number, w: number, c: string, bevel = 0.001): this {
    const L: P2[] = [], R: P2[] = []; pts.forEach((q, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], u = i ? Math.atan2(q[1] - a[1], q[0] - a[0]) : Math.atan2(b[1] - q[1], b[0] - q[0]), v = i < pts.length - 1 ? Math.atan2(b[1] - q[1], b[0] - q[0]) : u, m = Math.sin(u) + Math.sin(v), n = Math.cos(u) + Math.cos(v), l = Math.hypot(m, n) || 1, k = t / 2 / Math.max(0.5, l / 2); L.push([q[0] - m / l * k, q[1] + n / l * k]); R.push([q[0] + m / l * k, q[1] - n / l * k]); }); return this.slab([...L, ...R.reverse()], w, c, { bevel });
  }
  /** a pipe along z from z0 to z1, open inside */
  tube(r: number, ri: number, z0: number, z1: number, x: number, y: number, c: string, n = 12): this { return this.turn([[ri, z0], [r, z0], [r, z1], [ri, z1], [ri, z0]], c, x, y, n); }
  /** rings of points joined into a solid. paint may return SKIP */
  skin(rings: number[][][], paint: (i: number, j: number, x: number, y: number, z: number) => string, o: { flip?: boolean; caps?: boolean; wrap?: boolean } = {}): this { return this.add(loft(rings as any, paint as any, o as any)); }
  /** a limb along -y: [y, half width, half depth, shift in z], eight-sided */
  limb(st: readonly (readonly number[])[], c: string | ((i: number, j: number, x: number, y: number, z: number) => string), n = 8, exact = false): this {
    if (!this.hi && !exact) n = Math.max(5, n - 3); const rings = st.map(([y, a, b, dz = 0, dx = 0]) => Array.from({ length: n }, (_, j) => { const t = (j + 0.5) / n * Math.PI * 2; return [dx + Math.sin(t) * a, y, dz + Math.cos(t) * b]; }));
    return this.skin(rings, typeof c === 'string' ? () => c : c, { wrap: true, flip: true });
  }
  /** part of a round sleeve as a closed sheet, `t` thick inwards: rows as in limb, from bottom to top; faces painted SKIP are left open and get proper edges */
  sheath(st: readonly (readonly number[])[], paint: (i: number, j: number, x: number, y: number, z: number) => string, n: number, t = 0.008): this {
    const ring = (q: number) => st.map(([y, a, b, dz = 0, dx = 0]) => Array.from({ length: n }, (_, j) => { const u = (j + 0.5) / n * Math.PI * 2; return [dx + Math.sin(u) * (a - q), y, dz + Math.cos(u) * (b - q)]; })); return this.sheet(ring(0), ring(t), paint);
  }
  /** a closed sheet between an outer and an inner set of rings with the same number of points. Faces painted SKIP are openings; every edge of the sheet is closed. flip when the outer faces look inwards. inside: other paint for the inner faces */
  sheet(A: number[][][], I: number[][][], paint: (i: number, j: number, x: number, y: number, z: number) => string, o: { flip?: boolean; inside?: (i: number, j: number, x: number, y: number, z: number) => string; rim?: string } = {}): this {
    const m = A.length, n = A[0].length, P = [A, I], C = A.slice(1).map((_, i) => Array.from({ length: n }, (_, j) => { const a = A[i][j], b = A[i + 1][(j + 1) % n]; return paint(i, j, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); })), open = (i: number, j: number) => i < 0 || i >= m - 1 || C[i][(j + n) % n] === SKIP, by = new Map<string, number[]>();
    const q = (c: string, a: number[], b: number[], d: number[], e: number[]) => { let l = by.get(c); if (!l) by.set(c, l = []); if (o.flip) l.push(...a, ...d, ...b, ...a, ...e, ...d); else l.push(...a, ...b, ...d, ...a, ...d, ...e); };
    for (let i = 0; i < m - 1; i++) for (let j = 0; j < n; j++) { const c = C[i][j]; if (c === SKIP) continue; const J = (j + 1) % n, E: [number, number][] = [[i, j], [i, J], [i + 1, J], [i + 1, j]], out = E.map(([r, k]) => P[0][r][k]), inn = E.map(([r, k]) => P[1][r][k]);
      q(c, out[0], out[1], out[2], out[3]); q(o.inside ? o.inside(i, j, (inn[0][0] + inn[2][0]) / 2, (inn[0][1] + inn[2][1]) / 2, (inn[0][2] + inn[2][2]) / 2) : c, inn[3], inn[2], inn[1], inn[0]); [open(i - 1, j), open(i, j + 1), open(i + 1, j), open(i, j - 1)].forEach((f, e) => { if (f) { const a = e, b = (e + 1) % 4; q(o.rim ?? c, out[b], out[a], inn[a], inn[b]); } }); }
    for (const [c, o] of by) this.add(soup(o, c)); return this;
  }
  finish(people = false, fill?: readonly string[]) { return finish(this.l, people, fill); }
}

/** Merges parts: position, normal, colour, and which colour slot each corner uses. For people also the bone and the piece of kit it belongs to. With `fill`, slots get these colours for good. */
export function finish(list: THREE.BufferGeometry[], people = false, fill?: readonly string[]): THREE.BufferGeometry {
  let n = 0; const gs = list.map(g => { const q = g.index ? g.toNonIndexed() : g; q.userData = g.userData; n += q.getAttribute('position').count; return q; });
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3), C = new Float32Array(n * 3), S = new Float32Array(n * (people ? 3 : 1)); let w = 0;
  for (const g of gs) {
    const p = g.getAttribute('position').array, m = g.getAttribute('normal').array, c = g.getAttribute('color').array, u = g.userData;
    for (let i = 0; i < p.length; i += 9) {
      const h = col.fromArray(c as any, i).getHex(), b = h & 255; let s = 0, k = 0;
      if (h >> 16 === 254 && b >= 224) { s = b - 224; if (s === 31) continue; k = (h >> 8 & 255) / 200; }
      const f = s && fill ? col.set(fill[s] ?? '#888888') : null;
      for (let v = 0; v < 9; v += 3) { for (let q = 0; q < 3; q++) { P[w * 3 + q] = p[i + v + q]; N[w * 3 + q] = m[i + v + q]; C[w * 3 + q] = f ? k * (q === 0 ? f.r : q === 1 ? f.g : f.b) : s ? k : c[i + v + q]; } if (people) { S[w * 3] = s; S[w * 3 + 1] = u.bone; S[w * 3 + 2] = u.kind; } else S[w] = f ? 0 : s; w++; }
    }
  }
  const g = new THREE.BufferGeometry(), at = (name: string, a: Float32Array, size: number) => g.setAttribute(name, new THREE.BufferAttribute(a.slice(0, w * size), size));
  at('position', P, 3); at('normal', N, 3); at('color', C, 3); at(people ? 'part' : 'slot', S, people ? 3 : 1); return g;
}
export const triangles = (g: THREE.BufferGeometry) => g.getAttribute('position').count / 3;
