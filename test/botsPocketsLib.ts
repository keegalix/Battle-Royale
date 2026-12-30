// Finds floor spots inside the island's own buildings that can only be left by jumping over something, and lets a bot find its way out of them.
import { createWorld } from '../src/world/index.ts';
import { planOf } from '../src/world/buildings/index.ts';
import { Mind } from '../src/ai/mind.ts';
import { eyeOf } from '../src/sim/body.ts';
import type { MoveResult } from '../src/shared/types.ts';
import { testMatch, put } from './coreWorld.ts';
export const w = createWorld();
export interface Pocket { name: string; x: number; y: number; z: number; yaw: number; w: number; d: number; bx: number; bz: number; n: number; /** places from which one simply walks out */ free: Set<string> }
const G = 0.3, key = (x: number, y: number, z: number) => `${Math.round(x / G)},${Math.round(z / G)},${Math.round(y / 0.3)}`, UP = 4.6, RUN = 4.4, DT = 1 / 24;
/** One building of every kind and variant on the island, as they stand there. */
export function plans(pick: (type: string) => boolean) { const seen = new Set<string>(), l = []; for (const b of w.buildings) { const p = planOf(b.plot), k = `${b.plot.type} ${p.variant}`; if (!pick(b.plot.type) || seen.has(k)) continue; seen.add(k); l.push({ k, b, p }); } return l; }
export function pocketsOf({ k, b, p }: ReturnType<typeof plans>[number]): Pocket[] {
  const o: MoveResult = { x: 0, y: 0, z: 0, grounded: true, hitWall: false, hitHead: false, surface: 'grass' }, X: number[] = [], Y: number[] = [], Z: number[] = [], at = new Map<string, number>(), from: number[] = [], to: number[] = [], walk: boolean[] = [], c = Math.cos(b.plot.yaw), s = Math.sin(b.plot.yaw), HX = p.w / 2, HZ = p.d / 2;
  const inside = (x: number, z: number, more: number) => { const dx = x - b.plot.x, dz = z - b.plot.z; return Math.abs(dx * c - dz * s) < HX + more && Math.abs(dx * s + dz * c) < HZ + more; };
  const add = (x: number, y: number, z: number) => { const k = key(x, y, z); let i = at.get(k); if (i === undefined) { i = X.length; at.set(k, i); X.push(x); Y.push(y); Z.push(z); } return i; };
  const land = () => { for (let n = 0; n < 60 && !o.grounded; n++) w.move(o.x, o.y, o.z, 0, -0.3, 0, 0.35, 1.8, o); return o.grounded && inside(o.x, o.z, 1); };
  for (const n of b.nav) if (inside(n.x, n.z, 1)) add(n.x, n.y, n.z); const roots = X.length;
  for (let i = 0; i < X.length && i < 9000; i++) for (let d = 0; d < 8; d++) { const ux = Math.cos(d * Math.PI / 4), uz = Math.sin(d * Math.PI / 4);
    o.x = X[i]; o.y = Y[i]; o.z = Z[i]; w.move(X[i], Y[i], Z[i], ux * G, 0, uz * G, 0.35, 1.8, o); if (land()) { const e = add(o.x, o.y, o.z); if (e !== i) { from.push(i); to.push(e); walk.push(true); } }
    if (!inside(X[i], Z[i], 0)) continue; let vy = UP; o.x = X[i]; o.y = Y[i]; o.z = Z[i]; o.grounded = false; for (let n = 0; n < 50 && !o.grounded; n++) { const up = vy > 0; w.move(o.x, o.y, o.z, ux * RUN * DT, vy * DT, uz * RUN * DT, 0.35, 1.8, o); if (up) o.grounded = false; if (o.hitHead && vy > 0) vy = 0; vy -= 9.81 * DT; } if (land()) { const e = add(o.x, o.y, o.z); if (e !== i) { from.push(i); to.push(e); walk.push(false); } } }
  const back = (jumps: boolean) => { const head = new Int32Array(X.length).fill(-1), next = new Int32Array(from.length), ok = new Uint8Array(X.length), q: number[] = []; for (let e = 0; e < from.length; e++) if (jumps || walk[e]) { next[e] = head[to[e]]; head[to[e]] = e; } for (let i = 0; i < X.length; i++) if (i < roots || !inside(X[i], Z[i], 0.6)) { ok[i] = 1; q.push(i); } while (q.length) for (let e = head[q.pop()!]; e >= 0; e = next[e]) if (!ok[from[e]]) { ok[from[e]] = 1; q.push(from[e]); } return ok; };
  const feet = back(false), any = back(true), l: Pocket[] = [], free = new Set<string>(); for (const [q, i] of at) if (feet[i]) free.add(q); for (let i = 0; i < X.length; i++) if (!feet[i] && any[i] && inside(X[i], Z[i], 0)) { const g = l.find(q => Math.abs(q.y - Y[i]) < 0.5 && Math.hypot(q.x - X[i], q.z - Z[i]) < 1.6); if (g) g.n++; else l.push({ name: k, x: X[i], y: Y[i], z: Z[i], yaw: b.plot.yaw, w: p.w, d: p.d, bx: b.plot.x, bz: b.plot.z, n: 1, free }); } return l;
}
let made: { m: any; p: any } | null = null;
/** Puts a bot there with somewhere to go outside. Seconds until it stands where one can walk out, or -1 after `most`. */
export function escape(q: Pocket, seed: number, most = 40, talk = 0): number {
  if (!made) { const m: any = testMatch(w, { players: 2, seed: 5 }, () => ({ think() {} }) as any); made = { m, p: m.pawns[1] }; m.zone.phase = 'idle'; m.zone.dps = 0; m.zone.left = 1e9; m.zone.r = 5000; m.zone.x = m.zone.z = 0; put(m.pawns[0], -1000, w.ground(-1000, -1000), -1000); }
  const { m, p } = made, a = seed * 2.1, R = Math.hypot(q.w, q.d) / 2 + 12, goal = w.nearestWalkable(q.bx + Math.cos(a) * R, q.bz + Math.sin(a) * R)!, o = new Mind(m, p, seed, 'regular'); o.now = m.time; put(p, q.x, q.y, q.z); p.state = 'ground'; p.grounded = true; p.stance = 'stand'; p.health = 100; p.vel.x = p.vel.y = p.vel.z = 0; const c = Math.cos(q.yaw), s = Math.sin(q.yaw), t0 = m.time; let n = 0;
  m.brains[1] = { think() { o.dt = m.time - o.now; if (o.dt <= 0) return; o.now = m.time; o.office.open(m); eyeOf(p, o.eye); o.gx = o.gz = 0; o.gait = 'still'; if (o.legs.failed) o.legs.stop(); o.legs.go(goal.x, goal.y, goal.z, 1); o.legs.step(false); if (Math.hypot(o.gx, o.gz) > 0.1) o.yaw = Math.atan2(-o.gx, -o.gz); o.turn(); o.move(); } };
  while (m.time - t0 < most) { m.step(); m.events.length = 0; if (talk && n++ % talk === 0) { const l = o.legs as any; console.log(`${(m.time - t0).toFixed(1)} @${p.pos.x.toFixed(2)},${p.pos.y.toFixed(2)},${p.pos.z.toFixed(2)} k ${l.k}/${l.path?.length} next ${l.next ? `${l.next.x.toFixed(1)},${l.next.y.toFixed(1)},${l.next.z.toFixed(1)}` : '-'} tries ${l.tries} g ${o.gx.toFixed(1)},${o.gz.toFixed(1)}`); } const dx = p.pos.x - q.bx, dz = p.pos.z - q.bz; if (p.grounded && q.free.has(key(p.pos.x, p.pos.y, p.pos.z)) || Math.abs(dx * c - dz * s) > q.w / 2 + 0.8 || Math.abs(dx * s + dz * c) > q.d / 2 + 0.8) return m.time - t0; } return -1;
}
