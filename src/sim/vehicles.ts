// SEAM, to be filled by the vehicles agent: cars and boats stand where the island puts them, can be got into and out of, and do not move yet.
// Called from outside: spawnVehicles once, stepVehicles before people move (it must place the driver), enterVehicle / leaveVehicle from actions and when someone goes out, the three hit functions from bullets and blasts.
import { v3 } from '../shared/math.ts';
import type { Pawn, Vehicle, VehicleKind } from '../shared/types.ts';
import { VEHICLE_REACH } from './balance.ts';
import type { Match } from './match.ts';
export function spawnVehicles(m: Match) {
  const r = m.rng.vehicles; for (const s of m.world.vehicleSpots) { const kind: VehicleKind = s.kind === 'boat' ? 'boat' : r.pick(['hatch', 'hatch', 'pickup', 'fourby'] as const), q: Vehicle['q'] = [0, Math.sin(s.yaw / 2), 0, Math.cos(s.yaw / 2)];
    m.vehicles.push({ id: m.vehicles.length, kind, pos: v3(s.x, s.y, s.z), prev: v3(s.x, s.y, s.z), q, qPrev: [...q], vel: v3(), speed: 0, steer: 0, spin: [0, 0, 0, 0], comp: [0, 0, 0, 0], skid: 0, rpm: 0, throttle: 0, driver: -1, health: 100, lights: false, paint: r.int(0, 5) }); }
}
export function stepVehicles(m: Match) { for (const v of m.vehicles) if (v.driver >= 0) { const p = m.pawns[v.driver]; p.pos.x = v.pos.x; p.pos.y = v.pos.y; p.pos.z = v.pos.z; } }
export function enterVehicle(m: Match, p: Pawn, id: number) {
  const v = m.vehicles[id]; if (!v || v.driver >= 0 || v.health <= 0 || (p.state !== 'ground' && p.state !== 'swim') || Math.hypot(v.pos.x - p.pos.x, v.pos.z - p.pos.z) > VEHICLE_REACH || Math.abs(v.pos.y - p.pos.y) > 2.5) return;
  v.driver = p.id; p.vehicle = id; p.state = 'vehicle'; p.stance = 'stand'; p.vel.x = p.vel.y = p.vel.z = 0; p.busy = { k: 'none' }; p.ads = 0; m.emit({ k: 'vehicle', what: 'enter', id, who: p.id, power: 0, x: v.pos.x, y: v.pos.y, z: v.pos.z });
}
/** Out on the left side, or wherever there is room. `out` when the driver has just been knocked out. */
export function leaveVehicle(m: Match, p: Pawn, out = false) {
  const v = m.vehicles[p.vehicle]; p.vehicle = -1; if (!v) return; v.driver = -1; const a = 2 * Math.atan2(v.q[1], v.q[3]), o = m.moved; let done = false;
  for (const [x, z] of [[-1.6, 0], [1.6, 0], [0, 3], [0, -3]]) { const wx = v.pos.x + x * Math.cos(a) + z * Math.sin(a), wz = v.pos.z - x * Math.sin(a) + z * Math.cos(a), y = m.world.floor(wx, v.pos.y, wz, 1); m.world.move(wx, y + 0.02, wz, 0, 0, 0, 0.35, 1.8, o); if (!done && Math.hypot(o.x - wx, o.z - wz) < 0.05 && Math.abs(y - v.pos.y) < 2) { p.pos.x = o.x; p.pos.y = o.y; p.pos.z = o.z; done = true; } }
  if (!done) p.pos.y = v.pos.y + 1.6; if (!out) p.state = 'ground'; p.grounded = false; p.vel.x = v.vel.x; p.vel.y = 0; p.vel.z = v.vel.z; m.emit({ k: 'vehicle', what: 'leave', id: v.id, who: p.id, power: 0, x: v.pos.x, y: v.pos.y, z: v.pos.z });
}
/** Distance along a bullet's way to the nearest vehicle within max, or Infinity. Remember which one for bulletHitsVehicle. `owner` may be the driver, whose own car is in the way. */
export function rayVehicles(_m: Match, _ox: number, _oy: number, _oz: number, _dx: number, _dy: number, _dz: number, _max: number, _owner: number): number { return Infinity; }
export function bulletHitsVehicle(_m: Match, _dmg: number, _by: number, _weapon: string, _x: number, _y: number, _z: number) {}
export function blastVehicles(_m: Match, _x: number, _y: number, _z: number, _radius: number, _dmg: number, _by: number) {}
