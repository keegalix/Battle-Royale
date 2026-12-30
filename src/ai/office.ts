// What all bots of one match share: the queue for routes, the ray budget of a step, the sounds of a step, and maps made once from the island (doors by square, places worth searching).
import { HALF } from '../shared/constants.ts';
import { noiseOf, type Noise } from '../shared/hearing.ts';
import type { Vec3 } from '../shared/math.ts';
import type { Door, LootSpot, MatchState, PathJob, World } from '../shared/types.ts';
import { BUDGET } from './difficulty.ts';

/** Somewhere to look for things: a building, or a few spots in the open close together. */
export interface Area { id: number; building: number; x: number; y: number; z: number; spots: LootSpot[]; place: number; /** in front of its doors */ doors: Vec3[]; /** 1 city .. 0 countryside */ town: number }
const CELL = 8, N = (HALF * 2) / CELL, at = (v: number) => { const c = Math.floor((v + HALF) / CELL); return c < 0 ? 0 : c >= N ? N - 1 : c; };
export interface Lore { areas: Area[]; /** by the square their middle is in */ doors: Map<number, Door[]>; ofBuilding: Map<number, Area> }
const lores = new WeakMap<World, Lore>();
function loreOf(w: World): Lore {
  const have = lores.get(w); if (have) return have; const areas: Area[] = [], doors = new Map<number, Door[]>(), ofBuilding = new Map<number, Area>(), inside = new Set<LootSpot>();
  for (const d of w.doors) { const k = at(d.z - Math.cos(d.yaw) * d.w / 2) * N + at(d.x - Math.sin(d.yaw) * d.w / 2), l = doors.get(k); if (l) l.push(d); else doors.set(k, [d]); }
  const town = (p: number) => { const k = w.places[p]?.kind; return k === 'city' || k === 'harbour' ? 1 : k === 'town' || k === 'military' ? 0.7 : k === 'hamlet' ? 0.3 : 0; };
  for (const b of w.buildings) { for (const s of b.loot) inside.add(s); if (!b.loot.length) continue; const a: Area = { id: areas.length, building: b.id, x: b.plot.x, y: b.plot.y, z: b.plot.z, spots: b.loot, place: b.plot.place, doors: b.nav.filter(n => n.outside), town: town(b.plot.place) }; areas.push(a); ofBuilding.set(b.id, a); }
  const rest = w.lootSpots.filter(s => !inside.has(s)); while (rest.length) { const s = rest.shift()!, l = [s]; for (let i = rest.length - 1; i >= 0; i--) if (Math.hypot(rest[i].x - s.x, rest[i].z - s.z) < 26) l.push(...rest.splice(i, 1)); areas.push({ id: areas.length, building: -1, x: s.x, y: s.y, z: s.z, spots: l, place: s.place, doors: [s], town: town(s.place) }); }
  const lore = { areas, doors, ofBuilding }; lores.set(w, lore); return lore;
}
/** Someone waiting for a route. */
export interface Asker { from: Vec3; to: Vec3; got(path: Vec3[] | null): void }
export interface Order { who: Asker; job: PathJob | null; off: boolean }

export class Office {
  lore: Lore; rays = 0; /** the houses people mean to land at: shared out before the match so that the island fills evenly. Nobody can look this up later */ readonly bound: Area[] = []; /** what could be heard in the last step */ noises: Noise[] = []; noisy = 0; private tick = -1; private queue: Order[] = []; private world: World;
  constructor(m: MatchState) { this.world = m.world; this.lore = loreOf(m.world); }
  /** Called by every bot; the first one in a step does the shared work. */
  open(m: MatchState) {
    if (m.tick === this.tick) return; this.tick = m.tick; this.rays = BUDGET.rays; this.noisy = 0;
    for (let i = 0; i < m.heard.length; i++) { let n = this.noises[this.noisy]; if (!n) this.noises.push(n = { kind: 'other', range: 0, who: -1, x: 0, y: 0, z: 0 }); if (noiseOf(m.heard[i], n)) this.noisy++; }
    let nodes: number = BUDGET.nodes, fresh: number = BUDGET.routes; const q = this.queue;
    while (q.length && nodes > 0) {
      const o = q[0]; if (o.off) { o.job?.cancel(); q.shift(); continue; } if (!o.job) { if (fresh-- <= 0) return; o.job = this.world.findPath(o.who.from, o.who.to, 'foot'); nodes -= 40; if (nodes <= 0) return; }
      const slice = Math.min(nodes, 70); nodes -= slice; if (o.job.step(slice)) { q.shift(); o.who.got(o.job.path); }
    }
  }
  ask(who: Asker): Order { const o = { who, job: null, off: false }; this.queue.push(o); return o; }
  /** May one more ray be cast this step? */
  ray() { return this.rays-- > 0; }
  doorsNear(x: number, z: number, out: Door[]): Door[] { out.length = 0; const i0 = at(x - 2.5), i1 = at(x + 2.5), j1 = at(z + 2.5); for (let j = at(z - 2.5); j <= j1; j++) for (let i = i0; i <= i1; i++) { const l = this.lore.doors.get(j * N + i); if (l) for (let k = 0; k < l.length; k++) out.push(l[k]); } return out; }
}
const offices = new WeakMap<MatchState, Office>();
export const officeOf = (m: MatchState) => { let o = offices.get(m); if (!o) offices.set(m, o = new Office(m)); return o; };
