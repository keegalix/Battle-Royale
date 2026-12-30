// Supply drops: the AC-130 comes back three times, flies a line across the circle, and lets one crate go over open ground inside the next one.
import { HALF, PLANE_SPEED } from '../shared/constants.ts';
import { copyV, setV, v3 } from '../shared/math.ts';
import type { Crate, World } from '../shared/types.ts';
import { rollSupply } from './loot.ts';
import type { Match } from './match.ts';

export const SUPPLY = {
  // when the plane sets off: the stage and phase of the circle, and at most this many seconds left of it. By then the next circle has been known for a while and there is time to get there
  calls: [{ stage: 0, phase: 'shrink', left: 90 }, { stage: 1, phase: 'wait', left: 50 }, { stage: 2, phase: 'wait', left: 50 }],
  late: 9,          // up to this many seconds later, by the dice
  height: 235,      // metres above the sea; the highest hill is 124
  before: 380,      // metres the plane is visible before the edge of the circle, and goes on after it
  ramp: 5,          // seconds before the release at which the ramp starts to open
  tail: 13,         // metres from the middle of the plane to where the crate leaves it
  sink: 7.5,        // m/s under the parachute
  inside: 0.8,      // share of the radius of the next circle within which it comes down
  room: 3.2,        // metres around it without anything solid, tree trunks included
  crown: 6,         // metres to the nearest tree
  apart: 130,       // metres to any earlier crate
  tries: 900,       // places looked at, one in a step
} as const;
interface State { calls: number; /** the plane sets off then, 0 while it is not its turn */ at: number; tries: number; spot: { x: number; y: number; z: number } | null; crate: Crate | null; speed: number; let: boolean; /** crates on the ground that nobody has opened, and how much was in them */ shut: { crate: Crate; n: number }[]; past: { x: number; z: number }[] }
const states = new WeakMap<Match, State>(), a = v3(), b = v3();
const amount = (c: Crate) => { let n = 0; for (let i = 0; i < c.items.length; i++) n += c.items[i].count; return n; };

/** Open, level, dry ground that people can walk to, with nothing above it. */
export function openGround(w: World, x: number, z: number): boolean {
  if (Math.abs(x) > HALF - 40 || Math.abs(z) > HALF - 40) return false; const y = w.ground(x, z); if (y < w.waterLevel(x, z) + 0.4 || w.floor(x, 900, z, 0) > y + 0.15) return false;
  for (let i = 0; i < 8; i++) { const q = i * 0.7854, c = Math.cos(q), s = Math.sin(q), px = x + c * SUPPLY.room, pz = z + s * SUPPLY.room, g = w.ground(px, pz); if (Math.abs(g - y) > 0.9 || g < w.waterLevel(px, pz) + 0.2 || w.floor(px, 900, pz, 0) > g + 0.15) return false; if (!w.clear(setV(a, x, y + 0.9, z), setV(b, px, g + 0.9, pz)) || !w.clear(setV(a, px, g + 1, pz), setV(b, px, g + 60, pz))) return false; }
  if (!w.clear(setV(a, x, y + 0.5, z), setV(b, x, y + 90, z))) return false;
  for (let i = 0; i < w.trees.length; i++) { const t = w.trees[i], dx = t.x - x, dz = t.z - z; if (dx * dx + dz * dz < (t.kind === 3 ? 4 : SUPPLY.crown * SUPPLY.crown)) return false; } for (let i = 0; i < w.vehicleSpots.length; i++) { const v = w.vehicleSpots[i]; if (Math.abs(v.x - x) < 6 && Math.abs(v.z - z) < 6) return false; }
  const n = w.nearestWalkable(x, z); return !!n && Math.hypot(n.x - x, n.z - z) < 1.6 && Math.abs(n.y - y) < 0.8;
}
export function stepSupply(m: Match) {
  let s = states.get(m); if (!s) states.set(m, s = { calls: 0, at: 0, tries: 0, spot: null, crate: null, speed: 0, let: false, shut: [], past: [] }); const z = m.zone, p = m.plane, r = m.rng.supply, dt = 1 / 60;
  for (let i = s.shut.length - 1; i >= 0; i--) { const e = s.shut[i]; if (amount(e.crate) < e.n) { m.emit({ k: 'supply', what: 'opened', crate: e.crate.id, x: e.crate.x, z: e.crate.z }); s.shut.splice(i, 1); } }
  const c = s.crate; if (c) { s.speed += (SUPPLY.sink - s.speed) * 0.03; c.y -= s.speed * dt; const g = m.world.ground(c.x, c.z); if (c.y <= g) { c.y = g; c.falling = false; s.crate = null; s.shut.push({ crate: c, n: amount(c) }); m.emit({ k: 'supply', what: 'landed', crate: c.id, x: c.x, z: c.z }); } }
  if (p.active) { if (p.purpose === 'supply') fly(m, s); return; }
  const call = SUPPLY.calls[s.calls]; if (!call || m.phase === 'over') return;
  if (!s.at) { if (z.phase === 'done' || z.stage > call.stage || z.stage === call.stage && (z.phase === call.phase && z.left <= call.left || call.phase === 'wait' && z.phase === 'shrink')) s.at = m.time + r.range(0, SUPPLY.late); return; }
  if (!s.spot) { // one place a step, so that no step is slow
    if (s.tries++ > SUPPLY.tries) { s.calls++; s.at = 0; s.tries = 0; return; } const q = r.range(0, 6.2831853), d = Math.sqrt(r.next()) * z.nr * SUPPLY.inside, x = z.nx + Math.cos(q) * d, y = z.nz + Math.sin(q) * d; for (const o of s.past) if (Math.hypot(o.x - x, o.z - y) < Math.min(SUPPLY.apart, z.nr * 0.6)) return; if (openGround(m.world, x, y)) s.spot = { x, y: m.world.ground(x, y), z: y }; return;
  }
  if (m.time >= s.at) begin(m, s);
}
/** Sets the plane on a line over the spot, from outside the circle to outside it again. */
function begin(m: Match, s: State) {
  const p = m.plane, z = m.zone, t = s.spot!, q = m.rng.supply.range(0, 6.2831853), dx = Math.cos(q), dz = Math.sin(q), ox = t.x - z.x, oz = t.z - z.z, k = ox * dx + oz * dz, half = Math.sqrt(Math.max(0, z.r * z.r - (ox * ox + oz * oz) + k * k)), most = 1500, back = Math.min(most, half + k) + SUPPLY.before, on = Math.min(most, half - k) + SUPPLY.before;
  p.active = true; p.purpose = 'supply'; p.jumpOpen = false; p.ramp = 0; p.t = 0; p.yaw = Math.atan2(-dx, -dz); setV(p.from, t.x - dx * back, SUPPLY.height, t.z - dz * back); setV(p.to, t.x + dx * on, SUPPLY.height, t.z + dz * on); copyV(p.pos, p.from); copyV(p.prev, p.from); s.let = false; m.emit({ k: 'supply', what: 'plane', crate: -1, x: p.from.x, z: p.from.z });
}
function fly(m: Match, s: State) {
  const p = m.plane, dt = 1 / 60, t = s.spot!, len = Math.hypot(p.to.x - p.from.x, p.to.z - p.from.z), gone = (p.t += dt) * PLANE_SPEED, k = Math.min(1, gone / len), at = Math.hypot(t.x - p.from.x, t.z - p.from.z) + SUPPLY.tail, eta = (at - gone) / PLANE_SPEED;
  copyV(p.prev, p.pos); p.pos.x = p.from.x + (p.to.x - p.from.x) * k; p.pos.z = p.from.z + (p.to.z - p.from.z) * k; p.ramp = eta > SUPPLY.ramp ? 0 : eta > -3 ? Math.min(1, p.ramp + dt / 2.6) : Math.max(0, p.ramp - dt / 3);
  if (!s.let && eta <= 0) { s.let = true; s.speed = 3; s.crate = m.addCrate({ kind: 'supply', x: t.x, y: SUPPLY.height - 2, z: t.z, yaw: m.rng.supply.range(-3.14, 3.14), items: rollSupply(m.rng.supply), name: 'Supply crate', falling: true }); s.past.push({ x: t.x, z: t.z }); m.emit({ k: 'supply', what: 'release', crate: s.crate.id, x: t.x, z: t.z }); }
  if (k >= 1) { p.active = false; s.calls++; s.at = 0; s.tries = 0; s.spot = null; }
}
