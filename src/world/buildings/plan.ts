// A building in its own coordinates (x along the front, front towards -z, y 0 at the terrain): walls with openings, floors, stairs, roofs, furniture.
// Collision, doors, routes and loot are worked out from it here, and the renderer draws from the very same data.
import { STOREY } from '../../shared/constants.ts';
import { BUILDINGS, type BuildingType } from '../../shared/buildings.ts';
import { Rng } from '../../shared/math.ts';
import type { Surface } from '../../shared/types.ts';
import { KINDS, kindOf, type ItemKind } from './catalog.ts';

/** Ground floor above the terrain, thickness of floors, of outside walls and of inside walls. */
export const GROUND = 0.1, SLAB = 0.22, OUTER = 0.25, INNER = 0.14;
const RISE = 0.22, TREAD = 0.27, LAYER = 0.44;
/** x0, z0, x1, z1 */
export type Rect = [number, number, number, number];
export interface Hole { u0: number; u1: number; y0: number; y1: number; kind: 'door' | 'window' | 'gap'; f: number; style: string; /** 1: the hinge is at u1 */ hinge: 0 | 1; /** side it opens to */ into: 1 | -1; door: number }
/** ax 0 runs along x at z = at, ax 1 runs along z at x = at. out: which side is outdoors, 0 for inside walls, 2 for both. */
export interface Wall { ax: 0 | 1; at: number; a: number; b: number; y0: number; y1: number; t: number; out: -1 | 0 | 1 | 2; f: number; mat: string; s: Surface; holes: Hole[]; /** a side that is also partly outdoors, although out does not say so */ skin?: 1 | -1 }
export interface Slab { r: Rect; y: number; t: number; holes: Rect[]; kind: 'ground' | 'floor' | 'mezz' | 'roof' | 'balcony' | 'lid'; s: Surface }
export interface Flight { boxes: number[][]; /** x0,y0,z0,x1,y1,z1 of each step */ path: number[][]; y0: number; y1: number; w: number; mat: string }
export interface Rail { x0: number; z0: number; x1: number; z1: number; y: number; h: number; ext: boolean; solid: boolean }
/** Ridge along ax. prof: half profile from the eave [half span, 0] to the ridge [0, height]. hip: how far the ends lean in. */
export interface Roof { ax: 0 | 1; y: number; a: number; b: number; c: number; prof: [number, number][]; hip: number; hollow: boolean; over: number; /** overhang at a, at b, on the low side and on the high side, where it is not `over` all round */ ov?: [number, number, number, number]; style: string; mat: string }
export interface Room { f: number; y: number; h: number; r: Rect; kind: string; hue: number; lit: boolean }
export interface Item { k: ItemKind; x: number; y: number; z: number; w: number; h: number; d: number; /** quarter turns, like rotation.y */ r: 0 | 1 | 2 | 3; flip: boolean; v: number; f: number; ext: boolean; text?: string }
export interface Zone { r: Rect; y0: number; y1: number; /** only the free floor in front of furniture: chairs and low tables may stand here */ front?: boolean }
export interface PlanBox { x0: number; y0: number; z0: number; x1: number; y1: number; z1: number; s: Surface; open: boolean }
export interface PlanDoor { x: number; y: number; z: number; yaw: number; w: number; h: number; swing: 1 | -1; style: string; /** middle of the opening */ mx: number; mz: number; outer: boolean }
export interface PlanNode { x: number; y: number; z: number; links: number[]; door: number; outside: boolean; kind: 'cover' | 'fixed' }
export interface Plan {
  type: BuildingType; variant: number; mirror: boolean; w: number; d: number; theme: string; ys: number[]; height: number;
  walls: Wall[]; slabs: Slab[]; flights: Flight[]; rails: Rail[]; roofs: Roof[]; rooms: Room[]; items: Item[];
  boxes: PlanBox[]; doors: PlanDoor[]; nav: PlanNode[]; loot: number[][]; windows: number[][]; problems: string[];
}

/** What is left of r after taking the holes out, as few rectangles as easily found. */
export function cut(r: Rect, holes: readonly Rect[]): Rect[] {
  const H = holes.filter(h => h[0] < r[2] - 1e-4 && h[2] > r[0] + 1e-4 && h[1] < r[3] - 1e-4 && h[3] > r[1] + 1e-4); if (!H.length) return [r];
  const line = (i: 0 | 1) => { const l = [r[i], r[i + 2]]; for (const h of H) for (const v of [h[i], h[i + 2]]) if (v > r[i] + 1e-4 && v < r[i + 2] - 1e-4) l.push(v); l.sort((a, b) => a - b); return l.filter((v, k) => !k || v - l[k - 1] > 1e-4); };
  const X = line(0), Y = line(1), nx = X.length - 1, ny = Y.length - 1; let best: Rect[] | null = null;
  const full = new Uint8Array(nx * ny); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const x = (X[i] + X[i + 1]) / 2, y = (Y[j] + Y[j + 1]) / 2; full[j * nx + i] = H.some(h => x > h[0] && x < h[2] && y > h[1] && y < h[3]) ? 0 : 1; }
  for (const tall of [true, false]) {
    const left = full.slice(), out: Rect[] = [];
    for (let p = 0; p < (tall ? nx : ny); p++) for (let q = 0; q < (tall ? ny : nx); q++) {
      const i = tall ? p : q, j = tall ? q : p; if (!left[j * nx + i]) continue; let i1 = i, j1 = j;
      const col = (c: number) => { for (let y = j; y <= j1; y++) if (!left[y * nx + c]) return false; return true; }, row = (c: number) => { for (let x = i; x <= i1; x++) if (!left[c * nx + x]) return false; return true; };
      if (tall) { while (j1 + 1 < ny && row(j1 + 1)) j1++; while (i1 + 1 < nx && col(i1 + 1)) i1++; } else { while (i1 + 1 < nx && col(i1 + 1)) i1++; while (j1 + 1 < ny && row(j1 + 1)) j1++; }
      for (let y = j; y <= j1; y++) for (let x = i; x <= i1; x++) left[y * nx + x] = 0; out.push([X[i], Y[j], X[i1 + 1], Y[j1 + 1]]);
    }
    if (!best || out.length < best.length) best = out;
  }
  return best!;
}
/** Item to building: turns a local offset by quarter turns. */
export const turn = (r: number, x: number, z: number): [number, number] => r === 0 ? [x, z] : r === 1 ? [z, -x] : r === 2 ? [-x, -z] : [-z, x];
export function itemBoxes(i: Item): number[][] {
  const k = kindOf(i.k); if (k.soft) return []; const l = k.parts ? k.parts(i.w, i.h, i.d) : [[0, 0, 0, i.w, i.h, i.d]];
  return l.map(([x, y, z, w, h, d]) => { const [cx, cz] = turn(i.r, i.flip ? -x : x, z), q = i.r & 1, hx = (q ? d : w) / 2, hz = (q ? w : d) / 2; return [i.x + cx - hx, i.y + y, i.z + cz - hz, i.x + cx + hx, i.y + y + h, i.z + cz + hz]; });
}
export const itemRect = (x: number, z: number, w: number, d: number, r: number): Rect => { const hx = (r & 1 ? d : w) / 2, hz = (r & 1 ? w : d) / 2; return [x - hx, z - hz, x + hx, z + hz]; };
/** Half width of a roof at height y above its eaves. */
export function roofHalf(prof: readonly [number, number][], y: number): number { for (let i = 1; i < prof.length; i++) if (y <= prof[i][1] || i === prof.length - 1) { const [s0, y0] = prof[i - 1], [s1, y1] = prof[i]; return s0 + (s1 - s0) * Math.min(1, Math.max(0, (y - y0) / (y1 - y0))); } return 0; }
const hit = (a: Rect, b: Rect) => a[0] < b[2] - 1e-3 && a[2] > b[0] + 1e-3 && a[1] < b[3] - 1e-3 && a[3] > b[1] + 1e-3;
export const grow = (r: Rect, g: number): Rect => [r[0] - g, r[1] - g, r[2] + g, r[3] + g];

export interface PutOpts { w?: number; h?: number; d?: number; /** 0 back (+z), 1 right (+x), 2 front (-z), 3 left (-x) */ side?: number | number[]; p?: number; n?: number; mid?: boolean; /** free floor wanted in front */ front?: number; gap?: number; text?: string; near?: [number, number]; ext?: boolean; r?: 0 | 1 | 2 | 3; loose?: boolean }

export class Draft {
  type: BuildingType; w: number; d: number; rng: Rng; variant: number; theme = ''; ys: number[] = []; height = 0; ix: number; iz: number; t = OUTER; steep = TREAD;
  walls: Wall[] = []; slabs: Slab[] = []; flights: Flight[] = []; rails: Rail[] = []; roofs: Roof[] = []; rooms: Room[] = []; items: Item[] = []; keep: Zone[] = []; solid: Zone[] = []; wells: { r: Rect; y: number }[] = [];
  /** loot on each level, and how much of it may lie on tables */ quota: number[] = []; F!: Wall; B!: Wall; L!: Wall; R!: Wall;
  constructor(type: BuildingType, variant: number, floors?: number, t = OUTER) { this.type = type; this.variant = variant; const b = BUILDINGS[type]; this.w = b.w; this.d = b.d; this.t = t; this.ix = b.w / 2 - t; this.iz = b.d / 2 - t; let h = 0; for (const c of type) h = Math.imul(h, 31) + c.charCodeAt(0) | 0; this.rng = new Rng(h ^ Math.imul(variant + 1, 0x5bd1e995)); for (let i = 0; i <= (floors ?? b.floors); i++) this.ys.push(GROUND + i * STOREY); }
  /** underside of the ceiling over floor f */
  ceil(f: number) { return this.ys[f + 1] - SLAB; }
  wall(ax: 0 | 1, at: number, a: number, b: number, y0: number, y1: number, t: number, out: Wall['out'], f: number, mat: string, s: Surface = 'wood'): Wall { const w: Wall = { ax, at, a, b, y0, y1, t, out, f, mat, s, holes: [] }; this.walls.push(w); return w; }
  /** the four outside walls, from below the ground to `top` */
  shell(top: number, mat = 'main', s: Surface = 'wood', r?: Rect, y0 = -0.6) {
    const [x0, z0, x1, z1] = r ?? [-this.w / 2, -this.d / 2, this.w / 2, this.d / 2], t = this.t, o = {} as Record<'F' | 'B' | 'L' | 'R', Wall>;
    o.F = this.wall(0, z0 + t / 2, x0, x1, y0, top, t, -1, -1, mat, s); o.B = this.wall(0, z1 - t / 2, x0, x1, y0, top, t, 1, -1, mat, s); o.L = this.wall(1, x0 + t / 2, z0 + t, z1 - t, y0, top, t, -1, -1, mat, s); o.R = this.wall(1, x1 - t / 2, z0 + t, z1 - t, y0, top, t, 1, -1, mat, s);
    if (!r) Object.assign(this, o); return o;
  }
  slab(r: Rect, y: number, kind: Slab['kind'], s: Surface = 'wood', t = SLAB) { const q: Slab = { r, y, t, holes: [], kind, s }; this.slabs.push(q); return q; }
  ground(s: Surface = 'wood') { return this.slab([-this.ix, -this.iz, this.ix, this.iz], GROUND, 'ground', s, 0.6); }
  opening(w: Wall, f: number, u: number, wide: number, y0: number, y1: number, kind: Hole['kind'], style: string, into: 1 | -1 = 1, hinge: 0 | 1 = 0): Hole { const h: Hole = { u0: u - wide / 2, u1: u + wide / 2, y0, y1, kind, f, style, hinge, into, door: -1 }; w.holes.push(h); return h; }
  win(w: Wall, f: number, u: number, wide = 1.1, sill = 1, high = 1.2, style = 'home') { return this.opening(w, f, u, wide, this.ys[f] + sill, this.ys[f] + sill + high, 'window', style); }
  /** keeps the floor on both sides of a way through free of furniture */
  private way(w: Wall, h: Hole, deepIn: number, deepOut: number) { const y0 = h.y0, y1 = h.y0 + 2, u0 = h.u0 - 0.1, u1 = h.u1 + 0.1, a = w.at - w.t / 2, b = w.at + w.t / 2, lo = h.into < 0 ? deepIn : deepOut, hi = h.into > 0 ? deepIn : deepOut; this.keep.push({ r: w.ax ? [a - lo, u0, b + hi, u1] : [u0, a - lo, u1, b + hi], y0, y1 }); }
  door(w: Wall, f: number, u: number, o: { w?: number; h?: number; style?: string; into?: 1 | -1; hinge?: 0 | 1; y?: number } = {}) { const y = o.y ?? this.ys[f], into = o.into ?? (w.out === 1 ? -1 : 1), h = this.opening(w, f, u, o.w ?? 1.2, y, y + (o.h ?? 2.2), 'door', o.style ?? 'inside', into, o.hinge ?? 0); this.way(w, h, 1.35, 1.0); return h; }
  gap(w: Wall, f: number, u: number, wide = 1.3, high = 2.3, style = 'arch', y = this.ys[f]) { const h = this.opening(w, f, u, wide, y, y + high, 'gap', style, w.out === 1 ? -1 : 1); this.way(w, h, 1.1, 1.1); return h; }
  /** an inside wall on floor f with ways through it: [where, 'door' or 'gap', wide, side it opens to] */
  inner(f: number, ax: 0 | 1, at: number, a: number, b: number, cuts: [number, 'door' | 'gap', number?, (1 | -1)?][] = [], h?: number, mat = 'inner') { const w = this.wall(ax, at, a, b, this.ys[f], h ? this.ys[f] + h : this.ceil(f), INNER, 0, f, mat); for (const [u, k, wide, into] of cuts) if (k === 'door') this.door(w, f, u, { w: wide ?? 1.1, h: 2.1, into: into ?? 1, hinge: this.rng.chance(0.5) ? 1 : 0 }); else this.gap(w, f, u, wide ?? 1.3); return w; }
  room(f: number, x0: number, z0: number, x1: number, z1: number, kind: string, o: { h?: number; y?: number } = {}) { const y = o.y ?? this.ys[f], r: Room = { f, y, h: o.h ?? this.ceil(f) - this.ys[f], r: [x0, z0, x1, z1], kind, hue: this.rng.next(), lit: this.rng.chance(kind === 'hall' || kind === 'lobby' ? 0.75 : kind === 'store' ? 0.25 : 0.52) }; this.rooms.push(r); return r; }

  /** evenly spread windows on these floors, wherever a single room lies behind and nothing is in the way */
  wins(w: Wall, floors: number[], n: number, o: { w?: number; sill?: number; h?: number; style?: string; skip?: number[] } = {}) {
    const L = w.b - w.a, inside = -(w.out as number);
    for (let i = 0; i < n; i++) { if (o.skip?.includes(i)) continue; const u = w.a + (i + 0.5) * L / n;
      for (const f of floors) {
        const wide = o.w ?? 1.1, probe = w.at + inside * (w.t / 2 + 0.2), a = u - wide / 2 - 0.12, b = u + wide / 2 + 0.12, y = this.ys[f];
        const q = this.rooms.find(r => r.f === f && Math.abs(r.y - y) < 0.1 && (w.ax ? probe > r.r[0] && probe < r.r[2] && a >= r.r[1] && b <= r.r[3] : probe > r.r[1] && probe < r.r[3] && a >= r.r[0] && b <= r.r[2])); if (!q || q.kind === 'dark') continue;
        if (w.holes.some(h => h.u0 < b + 0.1 && h.u1 > a - 0.1 && h.y0 < y + 2.3 && h.y1 > y + 0.6)) continue;
        const z: Rect = w.ax ? [probe - 0.3, a, probe + 0.3, b] : [a, probe - 0.3, b, probe + 0.3]; if (this.solid.some(s => s.y1 > y + 0.6 && s.y0 < y + 2.4 && hit(s.r, z))) continue;
        const small = q.kind === 'bath' || q.kind === 'store'; if (small) this.win(w, f, u, Math.min(wide, 0.8), 1.35, 0.8, o.style); else this.win(w, f, u, wide, o.sill, o.h, o.style);
      } }
  }

  // ---------------------------------------------------------------- stairs
  private frame(x: number, z: number, dir: number) { const [sx, sz] = [[1, 0], [0, 1], [-1, 0], [0, -1]][dir], [px, pz] = [-sz, sx]; return { pt: (s: number, p: number): [number, number] => [x + sx * s + px * p, z + sz * s + pz * p], rect: (s0: number, p0: number, s1: number, p1: number): Rect => { const a = x + sx * s0 + px * p0, b = z + sz * s0 + pz * p0, c = x + sx * s1 + px * p1, e = z + sz * s1 + pz * p1; return [Math.min(a, c), Math.min(b, e), Math.max(a, c), Math.max(b, e)]; } }; }
  private step(l: number[][], r: Rect, y0: number, y1: number) { l.push([r[0], y0, r[1], r[2], y1, r[3]]); this.solid.push({ r, y0: y0 - 0.05, y1: y1 + 1.9 }); }
  /** A straight flight. (x, z) is the middle of the foot, dir 0 +x, 1 +z, 2 -x, 3 -z. Returns the well it needs in the floor above. rail: which edges of the well get a railing. */
  stairs(x: number, z: number, dir: number, y0: number, y1: number, o: { w?: number; rail?: string; mat?: string; head?: number } = {}): Rect {
    const w = o.w ?? 1.1, n = Math.ceil((y1 - y0) / RISE - 1e-6), rise = (y1 - y0) / n, F = this.frame(x, z, dir), boxes: number[][] = [], run = this.steep; let head = n;
    for (let i = 0; i < n - 1; i++) { const top = y0 + (i + 1) * rise; this.step(boxes, F.rect(i * run, -w / 2, (i + 1) * run, w / 2), y0, top); if (top + 2 > y1 - SLAB && head === n) head = i; }
    const end = (n - 1) * run, well = F.rect(Math.max(0, head * run - 0.72), -w / 2, end, w / 2), a = F.pt(-0.5, 0), b = F.pt(end + 0.5, 0);
    this.flights.push({ boxes, path: [[a[0], y0, a[1]], [b[0], y1, b[1]]], y0, y1, w, mat: o.mat ?? 'wood' }); this.wells.push({ r: well, y: y1 });
    this.keep.push({ r: F.rect(-1.1, -w / 2, 0, w / 2), y0, y1: y0 + 2 }, { r: F.rect(end, -w / 2, end + 1.1, w / 2), y0: y1, y1: y1 + 2 }); this.solid.push({ r: well, y0: y1 - 0.1, y1: y1 + 2 }); this.railing(well, y1, o.rail ?? ''); return well;
  }
  /** railing along edges of a rectangle: any of 'n' (-z), 's' (+z), 'w' (-x), 'e' (+x) */
  railing(r: Rect, y: number, sides: string, ext = false, h = 1.0, solid = false) { const t = 0.03; for (const c of sides) { const q = c === 'n' ? [r[0], r[1] - t, r[2], r[1] + t] : c === 's' ? [r[0], r[3] - t, r[2], r[3] + t] : c === 'w' ? [r[0] - t, r[1], r[0] + t, r[3]] : [r[2] - t, r[1], r[2] + t, r[3]]; this.rails.push({ x0: q[0], z0: q[1], x1: q[2], z1: q[3], y, h, ext, solid }); } }
  /** Two half flights with a landing, 2.4 wide and 3.09 deep. (x, z): the corner where the first flight starts; it goes along dir, the second comes back beside it. side 1: the second lies towards +90 degrees (from +z: -x), -1: the other way. */
  dogleg(x: number, z: number, dir: number, side: 1 | -1, y0: number, y1: number, o: { floats?: boolean; last?: boolean; rail?: string; mat?: string } = {}): Rect {
    const F = this.frame(x, z, dir), W = 1.15, G = 0.1, n = Math.ceil((y1 - y0) / RISE - 1e-6), rise = (y1 - y0) / n, up = Math.ceil(n / 2) - 1, down = n - up - 2, D = up * TREAD, land = D + 1.2, boxes: number[][] = [], s = side, mid = y0 + (up + 1) * rise, base = (top: number) => o.floats ? top - 0.35 : y0;
    for (let i = 0; i < up; i++) { const t = y0 + (i + 1) * rise; this.step(boxes, F.rect(i * TREAD, 0, (i + 1) * TREAD, s * W), base(t), t); }
    this.step(boxes, F.rect(D, 0, land, s * (W * 2 + G)), base(mid), mid); const run = D / down;
    for (let i = 0; i < down; i++) { const t = mid + (i + 1) * rise; this.step(boxes, F.rect(D - i * run, s * (W + G), D - (i + 1) * run, s * (W * 2 + G)), o.floats ? t - 0.35 : y0, t); }
    const A = s * W / 2, B = s * (W * 1.5 + G), P = (a: number, p: number, y: number) => { const q = F.pt(a, p); return [q[0], y, q[1]]; }, well = F.rect(0, 0, land, s * (W * 2 + G));
    this.flights.push({ boxes, path: [P(-0.5, A, y0), P(D + 0.6, A, mid), P(D + 0.6, B, mid), P(-0.5, B, y1)], y0, y1, w: W, mat: o.mat ?? 'stone' }); this.wells.push({ r: well, y: y1 });
    this.keep.push({ r: F.rect(-1.1, 0, 0, s * (W * 2 + G)), y0, y1: y0 + 2 }, { r: F.rect(-1.1, 0, 0, s * (W * 2 + G)), y0: y1, y1: y1 + 2 }); this.solid.push({ r: well, y0: y1 - 0.1, y1: y1 + 2 }); this.railing(well, y1, o.rail ?? '');
    if (o.last) { const q = F.rect(0, 0, 0.001, s * W), c = dir === 1 ? 'n' : dir === 3 ? 's' : dir === 0 ? 'w' : 'e'; this.railing(q, y1, c); }
    return well;
  }
  /** the little house on a flat roof that the stairs come out in. open: side of the way out (n, s, w, e) */
  hut(r: Rect, y: number, open: 'n' | 's' | 'w' | 'e', u: number, mat = 'hut') { const h = 2.5, t = this.t, T = this.t, o = this.shell(y + h, mat, 'concrete', r, y - 0.02), w = o[({ n: 'F', s: 'B', w: 'L', e: 'R' } as const)[open]]; this.t = t; this.gap(w, this.ys.length - 1, u, 1.2, 2.15, 'plain', y); this.slab([r[0] - 0.12, r[1] - 0.12, r[2] + 0.12, r[3] + 0.12], y + h + 0.16, 'lid', 'concrete', 0.16); this.solid.push({ r: grow(r, 0.05), y0: y, y1: y + h }); this.rooms.push({ f: this.ys.length - 1, y, h, r: [r[0] + T, r[1] + T, r[2] - T, r[3] - T], kind: 'dark', hue: 0.5, lit: true }); return o; }
  roof(o: Partial<Roof> & { y: number; prof: [number, number][] }) { const ax = o.ax ?? 0, e = ax ? this.d / 2 : this.w / 2, r: Roof = { ax, a: -e, b: e, c: 0, hip: 0, hollow: false, over: 0.45, style: 'tiles', mat: 'main', ...o }; this.roofs.push(r); this.height = Math.max(this.height, r.y + r.prof[r.prof.length - 1][1]); return r; }

  // ---------------------------------------------------------------- furniture
  /** is this patch free from y0 to y1? */
  free(r: Rect, y0: number, y1: number, keeps = true, loose = false) { for (const s of this.solid) if (s.y1 > y0 + 0.02 && s.y0 < y1 - 0.02 && hit(s.r, r)) return false; if (keeps) for (const s of this.keep) if (!(loose && s.front) && s.y1 > y0 + 0.02 && s.y0 < y1 - 0.02 && hit(s.r, r)) return false; return true; }
  /** puts an item exactly here, whatever else is there */
  set(k: ItemKind, f: number, x: number, z: number, r: number = 0, o: PutOpts & { y?: number } = {}): Item { const q = kindOf(k), i: Item = { k, x, y: o.y ?? this.ys[f], z, w: o.w ?? q.w, h: o.h ?? q.h, d: o.d ?? q.d, r: (r & 3) as 0, flip: false, v: this.rng.next(), f, ext: !!o.ext, text: o.text }; this.items.push(i); if (!q.soft) this.solid.push({ r: itemRect(x, z, i.w, i.d, i.r), y0: i.y, y1: i.y + i.h }); return i; }
  /** the same, but only if there is room */
  put(k: ItemKind, f: number, x: number, z: number, r = 0, o: PutOpts & { y?: number } = {}): Item | null { const q = kindOf(k), y = o.y ?? this.ys[f], a = itemRect(x, z, o.w ?? q.w, o.d ?? q.d, r); if (o.loose) { const m = this.rooms.find(m => Math.abs(m.y - y) < 0.1 && x > m.r[0] && x < m.r[2] && z > m.r[1] && z < m.r[3]); if (!m || a[0] < m.r[0] || a[1] < m.r[1] || a[2] > m.r[2] || a[3] > m.r[3]) return null; } const up = Math.max(o.h ?? q.h, q.up ?? 0); if (!q.soft && !o.ext && up > 1.02 && this.blocks(f, grow(a, 0.1), y + 0.95, y + up)) return null; return this.free(grow(a, o.gap ?? 0), y, y + (q.soft ? 0.1 : o.h ?? q.h), !q.soft, o.loose) ? this.set(k, f, x, z, r, o) : null; }
  private blocks(f: number, r: Rect, y0: number, y1: number) { for (const w of this.walls) { if (w.out === 0) continue; for (const h of w.holes) if (h.kind === 'window' && h.f === f && h.y0 < y1 && h.y1 > y0) { const q: Rect = w.ax ? [w.at - 0.7, h.u0, w.at + 0.7, h.u1] : [h.u0, w.at - 0.7, h.u1, w.at + 0.7]; if (hit(q, r)) return true; } } return false; }
  /** against a wall of the room, with free floor in front of it */
  along(m: Room, k: ItemKind, o: PutOpts = {}): Item | null {
    if (o.p !== undefined && !this.rng.chance(o.p)) return null; const q = kindOf(k), w = o.w ?? q.w, d = o.d ?? q.d, h = o.h ?? q.h, up = Math.max(h, q.up ?? 0), [x0, z0, x1, z1] = m.r, front = o.front ?? 0.75; let last: Item | null = null;
    const sides = o.side === undefined ? [0, 1, 2, 3] : typeof o.side === 'number' ? [o.side] : [...o.side]; if (o.side === undefined) for (let i = 3; i > 0; i--) { const j = this.rng.int(0, i); [sides[i], sides[j]] = [sides[j], sides[i]]; }
    for (let left = o.n ?? 1; left > 0; left--) { let got: Item | null = null;
      for (const s of sides) { const L = (s & 1 ? z1 - z0 : x1 - x0) - w - 0.08; if (L < 0) continue; const N = Math.max(1, Math.ceil(L / 0.25)), order: number[] = []; for (let i = 0; i <= N; i++) order.push(i / N); if (o.mid) order.sort((a, b) => Math.abs(a - 0.5) - Math.abs(b - 0.5)); else if (this.rng.chance(0.5)) order.reverse();
        for (const t of order) { const u = (s & 1 ? z0 : x0) + 0.04 + w / 2 + L * t, g = 0.03 + d / 2, x = s === 1 ? x1 - g : s === 3 ? x0 + g : u, z = s === 0 ? z1 - g : s === 2 ? z0 + g : u, r = itemRect(x, z, w, d, s);
          if (!this.free(r, m.y, m.y + h)) continue; if (up > 1.02 && this.blocks(m.f, grow(r, 0.1), m.y + 0.95, m.y + up)) continue;
          const fr: Rect = s === 0 ? [r[0], r[1] - front, r[2], r[1]] : s === 2 ? [r[0], r[3], r[2], r[3] + front] : s === 1 ? [r[0] - front, r[1], r[0], r[3]] : [r[2], r[1], r[2] + front, r[3]];
          if (front && (fr[0] < x0 || fr[1] < z0 || fr[2] > x1 || fr[3] > z1 || !this.free(fr, m.y, m.y + 1.8, false))) continue;
          got = this.set(k, m.f, x, z, s, { ...o, y: m.y }); if (front) this.keep.push({ r: fr, y0: m.y, y1: m.y + 1.8, front: true }); break; } if (got) break; }
      if (!got) break; last = got; }
    return last;
  }
  /** free-standing, with room to walk round it */
  middle(m: Room, k: ItemKind, o: PutOpts = {}): Item | null {
    if (o.p !== undefined && !this.rng.chance(o.p)) return null; const q = kindOf(k), w = o.w ?? q.w, d = o.d ?? q.d, gap = o.gap ?? 0.85, [x0, z0, x1, z1] = m.r; let last: Item | null = null;
    for (let left = o.n ?? 1; left > 0; left--) { let best: [number, number, number, number] | null = null;
      for (let t = 0; t < 26; t++) { const r = o.r ?? (this.rng.chance(0.5) ? 1 : 0), hx = (r & 1 ? d : w) / 2 + gap, hz = (r & 1 ? w : d) / 2 + gap; if (x1 - x0 < hx * 2 || z1 - z0 < hz * 2) continue; const u = t ? this.rng.next() : 0.5, v = t ? this.rng.next() : 0.5, x = x0 + hx + (x1 - x0 - hx * 2) * u, z = z0 + hz + (z1 - z0 - hz * 2) * v, a = itemRect(x, z, w, d, r); if (!this.free(grow(a, gap), m.y, m.y + 1.8, false) || !this.free(a, m.y, m.y + 1.8)) continue; const c = o.near ? Math.hypot(x - o.near[0], z - o.near[1]) : o.n ? this.rng.next() : Math.hypot(x - (x0 + x1) / 2, z - (z0 + z1) / 2); if (!best || c < best[2]) best = [x, z, c, r]; }
      if (!best) break; last = this.set(k, m.f, best[0], best[1], best[3], { ...o, y: m.y }); }
    return last;
  }
  /** chairs tucked in round a table */
  chairs(t: Item | null, each = 1, k: ItemKind = 'chair', ends = false) { if (!t) return; const put = (x: number, z: number, r: number) => { const [a, b] = turn(t.r, x, z); this.put(k, t.f, t.x + a, t.z + b, t.r + r, { y: t.y, loose: true }); }, q = kindOf(k); for (let i = 0; i < each; i++) { const x = (i - (each - 1) / 2) * t.w / each; put(x, -t.d / 2 - q.d / 2 - 0.03, 2); put(x, t.d / 2 + q.d / 2 + 0.03, 0); } if (ends) { put(-t.w / 2 - q.d / 2 - 0.03, 0, 3); put(t.w / 2 + q.d / 2 + 0.03, 0, 1); } }
  /** hangs something flat on a free bit of wall, high up */
  hang(m: Room, k: ItemKind, y: number, o: PutOpts = {}) {
    if (o.p !== undefined && !this.rng.chance(o.p)) return; const q = kindOf(k), w = o.w ?? q.w, d = o.d ?? q.d, h = o.h ?? q.h, [x0, z0, x1, z1] = m.r;
    for (let t = 0; t < 12; t++) { const s = typeof o.side === 'number' ? o.side : this.rng.int(0, 3), L = (s & 1 ? z1 - z0 : x1 - x0) - w - 0.3; if (L < 0) continue; const u = (s & 1 ? z0 : x0) + 0.15 + w / 2 + L * (o.mid && !t ? 0.5 : this.rng.next()), g = d / 2 - 0.004, x = s === 1 ? x1 - g : s === 3 ? x0 + g : u, z = s === 0 ? z1 - g : s === 2 ? z0 + g : u, r = grow(itemRect(x, z, w, d, s), 0.08), y0 = m.y + y, y1 = y0 + h;
      if (this.solid.some(b => b.y1 > y0 && b.y0 < y1 && b.y1 - b.y0 < 2.9 && hit(b.r, r)) || this.items.some(i => kindOf(i.k).soft && i.f === m.f && i.y + i.h > y0 && i.y < y1 && hit(itemRect(i.x, i.z, i.w, i.d, i.r), r))) continue;
      const lines = this.walls.some(b => { const on = b.ax ? Math.abs(b.at - (s === 1 ? x1 : x0)) < b.t + 0.05 && (s & 1) : Math.abs(b.at - (s === 0 ? z1 : z0)) < b.t + 0.05 && !(s & 1); return on && b.holes.some(p => p.y1 > y0 && p.y0 < y1 && p.u0 < u + w / 2 + 0.15 && p.u1 > u - w / 2 - 0.15); }); if (lines) continue;
      const edge = s === 0 ? z1 : s === 1 ? x1 : s === 2 ? z0 : x0, behind = this.walls.some(b => b.ax === (s & 1) && Math.abs(b.at + (s === 0 || s === 1 ? -1 : 1) * b.t / 2 - edge) < 0.02 && b.a < u - w / 2 && b.b > u + w / 2 && b.y0 < y0 && b.y1 > y1); if (!behind) continue; // open side of a room
      this.set(k, m.f, x, z, s, { ...o, y: y0 }); return; }
  }
}
export const kinds = KINDS;
