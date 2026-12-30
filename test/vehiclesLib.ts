// Shared by the vehicle tests: a match with a vehicle of a chosen kind somewhere, and someone in it.
import { idle, testMatch, testWorld, put, type Setup } from './coreWorld.ts';
import type { Match } from '../src/sim/match.ts';
import type { Pawn, VehicleKind, World } from '../src/shared/types.ts';
import type { Motor } from '../src/sim/vehicles.ts';
export { testWorld, put };
export const kmh = (v: number) => v * 3.6;
export function flat(o: Setup = {}): World { return testWorld({ surface: 'road', vehicles: [{ x: 0, y: 0, z: 0, yaw: 0, kind: 'land' }], ...o }); }
export function match(w: World, players = 2, seed = 5): Match { return testMatch(w, { players, seed }, idle); }
/** Puts vehicle i somewhere as this kind, asleep, standing on what is there. */
export function place(m: Match, i: number, kind: VehicleKind, x: number, z: number, yaw = 0, y = m.world.floor(x, 500, z, 0)): Motor {
  const v = m.vehicles[i] as Motor, c = { hatch: 0.09, pickup: 0.12, fourby: 0.14, boat: 0 }[kind]; v.kind = kind; v.pos.x = v.prev.x = x; v.pos.y = v.prev.y = y; v.pos.z = v.prev.z = z; v.q = [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)]; v.qPrev = [...v.q]; v.comp = [c, c, c, c]; v.sup = [y, y, y, y]; v.vel.x = v.vel.y = v.vel.z = v.wx = v.wy = v.wz = 0; v.health = 100; v.fuse = -1; v.tip = -1; v.asleep = true; v.calm = 0; v.pace = 1; v.steer = 0; v.speed = 0; return v;
}
export function sit(m: Match, i: number, who = 0): Pawn { const p = m.pawns[who], v = m.vehicles[i]; if (p.vehicle >= 0) p.intent.actions.push({ k: 'leave' }), m.step(); put(p, v.pos.x - 1.6, v.pos.y, v.pos.z); p.state = 'ground'; p.grounded = true; p.health = 100; p.intent.mx = p.intent.mz = 0; p.intent.jumpHeld = false; p.intent.actions.push({ k: 'enter', id: i }); m.step(); return p; }
export const speedOf = (v: Motor) => Math.hypot(v.vel.x, v.vel.y, v.vel.z);
export const upOf = (v: Motor) => 1 - 2 * (v.q[0] ** 2 + v.q[2] ** 2);
