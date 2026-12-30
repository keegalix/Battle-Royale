// Looks for places in buildings where someone gets in but not out again. Shared by the buildingspocket tests. Every plan stands alone on flat ground, its doors out of the way.
// A person of radius 0.35 walks, falls, jumps and climbs from place to place on a grid of 0.3 m, with the real collision code.
// `shut`: no way back outside at all. `hut`: inside the hut over a stair on the roof, with no level way to a point of the routes: a bot that lands there walks against the wall.
import type { BuildingType } from '../src/shared/buildings.ts';
import type { MoveResult, Plot } from '../src/shared/types.ts';
import { buildBuilding, planOf, TYPES } from '../src/world/buildings/index.ts';
import { createCollision } from '../src/world/collision.ts';
const G = 0.3, RUN = 6, UP = 4.95 /* a little more than a jump, for climbing over things */, FALL = 9.81, DT = 1 / 24;
export interface Spot { x: number; y: number; z: number; n: number }
export function pockets(type: BuildingType, variant: number): { shut: Spot[]; hut: Spot[]; places: number } {
  let seed = 1; for (; seed < 9000; seed++) { const q = planOf({ type, x: 0, y: 2, z: 0, yaw: 0, place: 0, seed }); if (q.variant === variant && !q.mirror) break; }
  const plot: Plot = { type, x: 0, y: 2, z: 0, yaw: 0, place: 0, seed }, plan = planOf(plot), b = buildBuilding(plot, 0, 0), col = createCollision({ ground: () => 2, waterLevel: () => -Infinity, surface: () => 'grass', boxes: b.boxes, doors: [], trees: [], rocks: [] }), o: MoveResult = { x: 0, y: 0, z: 0, grounded: true, hitWall: false, hitHead: false, surface: 'grass' };
  const RX = plan.w / 2 + 2.5, RZ = plan.d / 2 + 2.5, X: number[] = [], Y: number[] = [], Z: number[] = [], at = new Map<number, number>(), from: number[] = [], to: number[] = [], easy: boolean[] = [];
  const add = (x: number, y: number, z: number) => { const k = (Math.round((x + 60) / G) * 500 + Math.round((z + 60) / G)) * 400 + Math.round((y + 1) / 0.3); let i = at.get(k); if (i === undefined) { i = X.length; at.set(k, i); X.push(x); Y.push(y); Z.push(z); } return i; };
  const land = () => { for (let n = 0; n < 90 && !o.grounded; n++) col.move(o.x, o.y, o.z, 0, -0.3, 0, 0.35, 1.8, o); return o.grounded && Math.abs(o.x) < RX && Math.abs(o.z) < RZ; };
  add(-RX + 0.5, 2, -RZ + 0.5); const outside = (i: number) => Y[i] < 2.05 && (Math.abs(X[i]) > plan.w / 2 + 1.2 || Math.abs(Z[i]) > plan.d / 2 + 1.2);
  for (let i = 0; i < X.length; i++) for (let d = 0; d < 8; d++) { const c = Math.cos(d * Math.PI / 4), s = Math.sin(d * Math.PI / 4), y0 = Y[i];
    col.move(X[i], y0, Z[i], c * G, 0, s * G, 0.35, 1.8, o); if (land()) { const e = add(o.x, o.y, o.z); if (e !== i) { from.push(i); to.push(e); easy.push(Math.abs(y0 - o.y) < 0.05); } }
    if (outside(i)) continue; let vy = UP; o.x = X[i]; o.y = y0; o.z = Z[i]; o.grounded = false; for (let n = 0; n < 60 && !o.grounded; n++) { const up = vy > 0; col.move(o.x, o.y, o.z, c * RUN * DT, vy * DT, s * RUN * DT, 0.35, 1.8, o); if (up) o.grounded = false; if (o.hitHead && vy > 0) vy = 0; vy -= FALL * DT; } if (land()) { const e = add(o.x, o.y, o.z); if (e !== i) { from.push(i); to.push(e); easy.push(false); } } }
  const back = (soft: boolean, start: (i: number) => boolean) => { const head = new Int32Array(X.length).fill(-1), next = new Int32Array(from.length); for (let e = 0; e < from.length; e++) if (soft || easy[e]) { next[e] = head[to[e]]; head[to[e]] = e; } const ok = new Uint8Array(X.length), q: number[] = []; for (let i = 0; i < X.length; i++) if (start(i)) { ok[i] = 1; q.push(i); } while (q.length) for (let e = head[q.pop()!]; e >= 0; e = next[e]) if (!ok[from[e]]) { ok[from[e]] = 1; q.push(from[e]); } return ok; };
  const free = back(true, outside), known = back(false, i => outside(i) || b.nav.some(n => Math.abs(n.y - Y[i]) < 0.4 && Math.hypot(n.x - X[i], n.z - Z[i]) < 0.35));
  const groups = (bad: (i: number) => boolean) => { const l: Spot[] = []; for (let i = 0; i < X.length; i++) if (bad(i)) { const g = l.find(q => Math.abs(q.y - Y[i]) < 0.5 && Math.hypot(q.x - X[i], q.z - Z[i]) < 1.6); if (g) g.n++; else l.push({ x: X[i], y: Y[i] - 2, z: Z[i], n: 1 }), l[l.length - 1].y = Y[i]; } for (const g of l) g.y -= 2; return l; };
  const inHut = (i: number) => plan.rooms.some(r => r.kind === 'dark' && r.f === plan.ys.length - 1 && Math.abs(Y[i] - 2 - r.y) < 0.06 && X[i] > r.r[0] && X[i] < r.r[2] && Z[i] > r.r[1] && Z[i] < r.r[3]);
  return { shut: groups(i => !free[i]), hut: groups(i => !known[i] && inHut(i)), places: X.length };
}
export const variants = (t: BuildingType) => TYPES[t][1];
