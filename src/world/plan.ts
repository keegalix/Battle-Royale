// The drawing board: things are put down here one by one, and a thing that would overlap a road, a building or water is refused.
import { BUILDINGS, type BuildingType } from '../shared/buildings.ts';
import type { Bridge, Place, PlaceKind, Road, Surface } from '../shared/types.ts';
import { HALF } from '../shared/constants.ts';
import { Rng } from '../shared/math.ts';
import { entrances } from './buildings/index.ts';
import { spline, type Pad } from './terrain.ts';

export type P2 = [number, number];
/** Every building gets its look from its place in the list, so its doors are known while the map is drawn. */
export const plotSeed = (i: number) => i * 7919 + 13;
export type Tone = 'yard' | 'paving' | 'concrete' | 'cobble' | 'field' | 'wheat' | 'plough' | 'lavender' | 'meadow' | 'sandpit' | 'asphalt' | 'line' | 'helipad' | 'garden' | 'crop' | 'rape';
export interface RoadPlan { kind: Road['kind']; width: number; pts: P2[]; /** pavement on both sides */ pave: number; mark: 0 | 1 | 2; ends: [number | null, number | null]; steep: number; bridge?: number; /** first and last point of the bridge in pts */ span?: [number, number]; lamps: boolean; y: number[]; dirt?: boolean }
export interface PlotPlan { type: BuildingType; x: number; z: number; yaw: number; place: number; y: number }
/** A flat coloured shape on the ground, convex, drawn exactly on the terrain. */
export interface Patch { poly: P2[]; tone: Tone; layer: number; surface?: Surface; /** brightness, 1 is plain */ shade?: number }
export type BridgeStyle = 'iron' | 'stone' | 'truss' | 'concrete' | 'wood';
export interface BridgePlan extends Bridge { style: BridgeStyle }
/** Something to stand on that is not terrain. y0 is the height at the local -z end, y1 at the +z end. */
export interface Deck { x: number; z: number; yaw: number; hx: number; hz: number; y0: number; y1: number; car: boolean; surface: Surface }

export class Frame {
  x: number; z: number; yaw: number; private c: number; private s: number;
  constructor(x: number, z: number, yaw = 0) { this.x = x; this.z = z; this.yaw = yaw; this.c = Math.cos(yaw); this.s = Math.sin(yaw); }
  at(u: number, v: number): P2 { return [this.x + u * this.c + v * this.s, this.z - u * this.s + v * this.c]; }
}
export const FACE = { n: 0, s: Math.PI, w: Math.PI / 2, e: -Math.PI / 2 } as const;
export const quad = (x: number, z: number, hx: number, hz: number, yaw = 0): P2[] => { const f = new Frame(x, z, yaw); return [f.at(-hx, -hz), f.at(hx, -hz), f.at(hx, hz), f.at(-hx, hz)]; };
/** Do two turned rectangles touch? Given as corners. */
export function touch(a: P2[], b: P2[]): boolean {
  for (const p of [a, b]) for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length], nx = q[1] - p[i][1], nz = p[i][0] - q[0]; let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9; for (const r of a) { const d = r[0] * nx + r[1] * nz; a0 = Math.min(a0, d); a1 = Math.max(a1, d); } for (const r of b) { const d = r[0] * nx + r[1] * nz; b0 = Math.min(b0, d); b1 = Math.max(b1, d); } if (a1 < b0 || b1 < a0) return false; }
  return true;
}

// what a 2 m square is taken by
export const USE = { road: 1, plot: 2, front: 4, prop: 8, wet: 16, keep: 32, path: 64 } as const;
const UN = HALF;   // 1024 squares of 2 m
export class Plan {
  places: Place[] = []; pads: Pad[] = []; roads: RoadPlan[] = []; plots: PlotPlan[] = []; patches: Patch[] = []; bridges: BridgePlan[] = []; refused: string[] = [];
  /** trees put down by hand, in squares and by greens */ planted: P2[] = []; used = new Uint8Array(UN * UN); rng = new Rng(20240607); private boxes: { c: P2[]; f: P2[] }[] = [];
  /** The ground in front of every outside door: `x, z` 1.5 m out, `q` the strip from the wall to a metre past that point. Nothing solid may touch it. */
  ways: { x: number; z: number; q: P2[] }[] = []; private wayAt = new Map<number, number[]>();
  private waysNear(q: P2[], fn: (w: { x: number; z: number; q: P2[] }) => boolean) { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const p of q) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]); } for (let j = (z0 + HALF) >> 4; j <= (z1 + HALF) >> 4; j++) for (let i = (x0 + HALF) >> 4; i <= (x1 + HALF) >> 4; i++) for (const k of this.wayAt.get(j * 256 + i) ?? []) if (fn(this.ways[k])) return true; return false; }
  /** Would this shape stand in front of a door, or in a building? */
  inWay(q: P2[]) { return this.waysNear(q, w => touch(w.q, q)); }
  /** The same for something round. */
  nearDoor(x: number, z: number, r: number) { return this.inWay(quad(x, z, r, r)); }
  private file(q: P2[], w: { x: number; z: number; q: P2[] }) { const k = this.ways.length, xs = q.map(p => p[0]), zs = q.map(p => p[1]); this.ways.push(w); for (let j = (Math.min(...zs) + HALF) >> 4; j <= (Math.max(...zs) + HALF) >> 4; j++) for (let i = (Math.min(...xs) + HALF) >> 4; i <= (Math.max(...xs) + HALF) >> 4; i++) { const l = this.wayAt.get(j * 256 + i); if (l) l.push(k); else this.wayAt.set(j * 256 + i, [k]); } }
  private addWay(x: number, z: number, q: P2[]) { this.file(q, { x, z, q }); this.mark(q, USE.front); }
  private addWall(q: P2[]) { this.file(q, { x: q[0][0], z: q[0][1], q }); }
  place(name: string, kind: PlaceKind, x: number, z: number, r: number, heat: number, pad?: Partial<Pad>) { const id = this.places.length; this.places.push({ id, name, kind, x, z, r, heat }); if (pad) this.pads.push({ x, z, yaw: 0, hw: r * 0.7, hd: r * 0.7, y: 10, blend: 45, ...pad }); return id; }
  road(kind: Road['kind'], width: number, ctrl: P2[], o: Partial<RoadPlan> & { sharp?: boolean } = {}) {
    const r: RoadPlan = { kind, width, pts: spline(ctrl, 6, o.sharp), pave: 0, mark: kind === 'highway' ? 2 : kind === 'street' ? 1 : 0, ends: [null, null], steep: kind === 'rail' ? 0.035 : 0.1, lamps: false, y: [], ...o }; delete (r as any).sharp; this.roads.push(r); return r;
  }
  /** A road with a bridge in it: control points up to one end of the bridge, and on from the other. */
  crossing(kind: Road['kind'], width: number, before: P2[], b: { name: string; style: BridgeStyle; y: number; a: P2; b: P2; width: number }, after: P2[], o: Partial<RoadPlan> = {}) {
    const dx = b.b[0] - b.a[0], dz = b.b[1] - b.a[1], L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L, lead = 16;
    const p = spline([...before, [b.a[0] - ux * lead, b.a[1] - uz * lead], b.a], 6), m = spline([b.a, b.b], 6, true), q = spline([b.b, [b.b[0] + ux * lead, b.b[1] + uz * lead], ...after], 6);
    const r = this.road(kind, width, [b.a, b.b], o); r.pts = [...p.slice(0, -1), ...m, ...q.slice(1)]; r.bridge = this.bridges.length; r.span = [p.length - 1, p.length + m.length - 2];
    this.bridges.push({ name: b.name, kind: kind === 'rail' ? 'rail' : kind === 'path' ? 'foot' : 'road', style: b.style, width: b.width, a: { x: b.a[0], y: b.y, z: b.a[1] }, b: { x: b.b[0], y: b.y, z: b.b[1] } }); return r;
  }
  private squares(poly: P2[], fn: (k: number) => void) {
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, area = 0; for (let i = 0; i < poly.length; i++) { const p = poly[i], q = poly[(i + 1) % poly.length]; x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]); area += p[0] * q[1] - q[0] * p[1]; }
    const s = area > 0 ? 1 : -1;
    for (let j = Math.max(0, Math.floor((z0 + HALF) / 2)); j <= Math.min(UN - 1, Math.floor((z1 + HALF) / 2)); j++) for (let i = Math.max(0, Math.floor((x0 + HALF) / 2)); i <= Math.min(UN - 1, Math.floor((x1 + HALF) / 2)); i++) {
      const x = i * 2 + 1 - HALF, z = j * 2 + 1 - HALF; let inside = true; for (let e = 0; e < poly.length && inside; e++) { const p = poly[e], q = poly[(e + 1) % poly.length]; if (((q[0] - p[0]) * (z - p[1]) - (q[1] - p[1]) * (x - p[0])) * s < 0) inside = false; } if (inside) fn(j * UN + i);
    }
  }
  mark(poly: P2[], bit: number) { this.squares(poly, k => { this.used[k] |= bit; }); }
  free(poly: P2[], bits: number) { let ok = true; this.squares(poly, k => { if (this.used[k] & bits) ok = false; }); return ok; }
  use(x: number, z: number) { const i = (x + HALF) >> 1, j = (z + HALF) >> 1; return i < 0 || j < 0 || i >= UN || j >= UN ? 255 : this.used[j * UN + i]; }
  each(poly: P2[], fn: (k: number) => void) { this.squares(poly, fn); }
  private rims = new Map<P2[], number[]>();
  /** least and most x and z of a line, worked out once */
  private around(p: P2[]) { let q = this.rims.get(p); if (!q) { q = [1e9, -1e9, 1e9, -1e9]; for (const [x, z] of p) { q[0] = Math.min(q[0], x); q[1] = Math.max(q[1], x); q[2] = Math.min(q[2], z); q[3] = Math.max(q[3], z); } this.rims.set(p, q); } return q; }
  /** distance from a point to the edge of the nearest road, pavement included */
  roadGap(x: number, z: number, skipPaths = false) { let d = 1e9; for (const r of this.roads) { if (skipPaths && r.kind === 'path') continue; const q = this.around(r.pts); if (x < q[0] - 60 || x > q[1] + 60 || z < q[2] - 60 || z > q[3] + 60) continue; const w = r.width / 2 + r.pave; for (let i = 0; i < r.pts.length - 1; i++) { const a = r.pts[i], b = r.pts[i + 1]; if (Math.abs(a[0] - x) > 60 || Math.abs(a[1] - z) > 60) continue; const ex = b[0] - a[0], ez = b[1] - a[1], t = Math.min(1, Math.max(0, ((x - a[0]) * ex + (z - a[1]) * ez) / (ex * ex + ez * ez || 1))); d = Math.min(d, Math.hypot(a[0] + ex * t - x, a[1] + ez * t - z) - w); } } return d; }
  /** Nothing solid may stand where people drive. Moves a thing (half sizes hx, hz) sideways off every carriageway it touches, onto the pavement or verge; null if there is no room.
   * lane: half the width to keep clear, if that is less than the whole carriageway. stay: do not move it, only say no. */
  offRoad(x: number, z: number, hx: number, hz: number, yaw: number, lane?: number, stay = false): P2 | null {
    const R = Math.hypot(hx, hz), c = Math.cos(yaw), s = Math.sin(yaw); for (let n = 0; n < 7; n++) { let most = 0, mx = 0, mz = 0;
      for (const r of this.roads) { if (r.kind === 'rail' || r.kind === 'path') continue; const w = Math.min(r.width / 2, lane ?? 99) + 0.15, q = this.around(r.pts), e = R + w; if (x < q[0] - e || x > q[1] + e || z < q[2] - e || z > q[3] + e) continue;
        for (let i = 0; i < r.pts.length - 1; i++) { const a = r.pts[i], b = r.pts[i + 1]; if (Math.abs(a[0] - x) > 60 || Math.abs(a[1] - z) > 60) continue; const ex = b[0] - a[0], ez = b[1] - a[1], L = Math.hypot(ex, ez) || 1, nx = -ez / L, nz = ex / L, u = ((x - a[0]) * ex + (z - a[1]) * ez) / L, v = (x - a[0]) * nx + (z - a[1]) * nz, along = Math.abs(ex / L * c - ez / L * s) * hx + Math.abs(ex / L * s + ez / L * c) * hz, across = Math.abs(nx * c - nz * s) * hx + Math.abs(nx * s + nz * c) * hz, d = w + across - Math.abs(v); if (u < -along || u > L + along || d <= most) continue; const k = v < 0 ? -1 : 1; most = d; mx = nx * k * (d + 0.02); mz = nz * k * (d + 0.02); } }
      if (!most) return [x, z]; if (stay) return null; x += mx; z += mz; } return null; }
  plot(type: BuildingType, x: number, z: number, yaw: number, place: number): boolean {
    const { w, d } = BUILDINGS[type], c = quad(x, z, w / 2 + 0.8, d / 2 + 0.8, yaw), f = new Frame(x, z, yaw), [fx, fz] = f.at(0, -d / 2 - 1.5), front = quad(fx, fz, Math.min(w / 2, 3), 1.5, yaw);
    for (let u = -1; u <= 1; u += 0.5) for (let v = -1; v <= 1; v += 0.5) { const [px, pz] = f.at(u * w / 2, v * d / 2); if (this.roadGap(px, pz) < 1) { this.refused.push(`${type} ${x | 0},${z | 0} on a road`); return false; } }
    for (const b of this.boxes) if (Math.abs(b.c[0][0] - x) < 70 && Math.abs(b.c[0][1] - z) < 70 && (touch(b.c, c) || touch(b.f, c) || touch(b.c, front))) { this.refused.push(`${type} ${x | 0},${z | 0} on a building`); return false; }
    const doors = entrances({ type, x, y: 0, z, yaw, place, seed: plotSeed(this.plots.length) }).map(e => ({ x: e.x, z: e.z, q: quad(e.x - e.outX * 0.2, e.z - e.outZ * 0.2, 1.05, 1.3, Math.atan2(-e.outX, -e.outZ)) })), walls = quad(x, z, w / 2 + 0.15, d / 2 + 0.15, yaw);
    if (this.inWay(walls) || this.boxes.some(b => Math.abs(b.c[0][0] - x) < 70 && Math.abs(b.c[0][1] - z) < 70 && doors.some(e => touch(b.c, e.q)))) { this.refused.push(`${type} ${x | 0},${z | 0} shuts a door`); return false; }
    for (const e of doors) this.addWay(e.x, e.z, e.q); this.addWall(walls);
    this.boxes.push({ c, f: front }); this.plots.push({ type, x, z, yaw, place, y: 0 }); this.mark(quad(x, z, w / 2 + 1.2, d / 2 + 1.2, yaw), USE.plot); this.mark(quad(...f.at(0, -d / 2 - 2.5), Math.min(w / 2, 4), 2.5, yaw), USE.front); return true;
  }
  /** Buildings side by side in a straight line. v is the line of their fronts, u0..u1 the room they share. */
  row(f: Frame, place: number, types: BuildingType[], u0: number, u1: number, v: number, face: 'n' | 's') { let sum = 0; for (const t of types) sum += BUILDINGS[t].w; const gap = (u1 - u0 - sum) / types.length; let u = u0; for (const t of types) { const b = BUILDINGS[t]; u += gap / 2; const [x, z] = f.at(u + b.w / 2, face === 'n' ? v + b.d / 2 : v - b.d / 2); this.plot(t, x, z, f.yaw + FACE[face], place); u += b.w + gap / 2; } }
  /** Buildings along a road, turned to face it. side 1 is the right when walking from the first point. Spots that are taken are passed over. */
  along(r: RoadPlan, place: number, side: 1 | -1, s0: number, s1: number, types: BuildingType[], back = 2.6, gap = 4) {
    const cum = [0]; for (let i = 1; i < r.pts.length; i++) cum.push(cum[i - 1] + Math.hypot(r.pts[i][0] - r.pts[i - 1][0], r.pts[i][1] - r.pts[i - 1][1])); const L = cum[cum.length - 1]; s1 = Math.min(s1, L);
    let s = s0, n = 0; for (const t of types) { const b = BUILDINGS[t]; let done = false; while (!done && s + b.w <= s1) { const m = s + b.w / 2; let i = 0; while (i < cum.length - 2 && cum[i + 1] < m) i++; const f = (m - cum[i]) / (cum[i + 1] - cum[i]), p = r.pts[i], q = r.pts[i + 1], dx = (q[0] - p[0]) / (cum[i + 1] - cum[i]), dz = (q[1] - p[1]) / (cum[i + 1] - cum[i]), nx = -dz * side, nz = dx * side, o = r.width / 2 + r.pave + back + b.d / 2, x = p[0] + dx * f * (cum[i + 1] - cum[i]) + nx * o, z = p[1] + dz * f * (cum[i + 1] - cum[i]) + nz * o;
      const k = this.refused.length; done = this.plot(t, x, z, Math.atan2(nx, nz), place); if (done) { s += b.w + gap; n++; } else { this.refused.length = k; s += 2; } } if (!done) this.refused.push(`no room for ${t} in ${this.places[place].name}`); } return n;
  }
  patch(tone: Tone, poly: P2[], layer = 0, surface?: Surface, shade = 1) { this.patches.push({ poly, tone, layer, surface, shade }); }
}
