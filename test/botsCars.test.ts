// Bots around cars: step out of the way, walk round parked ones, hear engines, shoot at drivers, get out of a burning car, and run people over only from regular upwards.
import { ok } from './check.ts';
import { idle, put, testMatch, testWorld } from './coreWorld.ts';
import { createWorld } from '../src/world/index.ts';
import { createBrain } from '../src/ai/brain.ts';
import { Mind } from '../src/ai/mind.ts';
import { nearestRoad, quickest } from '../src/ai/roads.ts';
import { eyeOf } from '../src/sim/body.ts';
import type { BrainFactory, Difficulty, VehicleSpot } from '../src/shared/types.ts';
const land = (x: number, z: number, yaw = 0): VehicleSpot => ({ x, y: 0, z, yaw, kind: 'land' }), flat = (vehicles: VehicleSpot[]) => testWorld({ surface: 'road', vehicles }), only1: BrainFactory = (m, me, s) => me.id === 1 ? createBrain(m, me, s) : idle(m, me, s);
const calm = (m: any) => { m.zone.phase = 'idle'; m.zone.dps = 0; m.zone.left = 1e9; m.zone.r = 5000; m.zone.x = m.zone.z = 0; return m; };
{ // a car comes straight at someone standing in the road, 50 m off
  const go = (d: Difficulty, back: boolean) => { let hit = 0; for (let s = 1; s <= 12; s++) { const m = calm(testMatch(flat([land(0, 50)]), { players: 2, seed: s, difficulty: d }, only1)), v = m.vehicles[0], p = m.pawns[0], q = m.pawns[1]; put(p, 1.6, 0, 50); put(q, 0, 0, 0, back ? 0 : Math.PI); p.intent.actions.push({ k: 'enter', id: 0 }); let low = 100; for (let i = 0; i < 60 * 9; i++) { p.intent.mz = v.speed < 13 ? 1 : 0; if (i < 240) put(q, 0, 0, 0, back ? 0 : Math.PI); m.step(); m.events.length = 0; low = Math.min(low, q.health); } if (low < 99) hit++; } return hit; };
  const a = go('regular', false), b = go('elite', false), c = go('regular', true); ok(a <= 3 && b <= 2, `a car coming at 45 km/h from the front hits ${a} of 12 regulars and ${b} of 12 elites`); ok(c <= 6, `from behind, by ear, ${c} of 12 regulars`);
}
{ // on foot past a parked car on the straight line, and past a row of three
  let worst = 0, n = 0; for (let s = 1; s <= 10; s++) for (const row of [1, 3]) { const m = calm(testMatch(flat(Array.from({ length: row }, (_, i) => land(i * 2.6 - (row - 1) * 1.3, 0, s * 0.3 * (row === 1 ? 1 : 0)))), { players: 2, seed: s })), q = m.pawns[1]; put(m.pawns[0], 300, 0, 300); put(q, 0.1 * s - 0.5, 0, 9); const o = new Mind(m, q, s, 'regular'); m.brains[1] = { think() { o.dt = m.time - o.now; if (o.dt <= 0) return; o.now = m.time; o.office.open(m); eyeOf(q, o.eye); o.gx = o.gz = 0; o.gait = 'still'; o.legs.go(0, 0, -9, 0.6); o.legs.step(false); if (Math.hypot(o.gx, o.gz) > 0.1) o.yaw = Math.atan2(-o.gx, -o.gz); o.turn(); o.move(); } }; let i = 0; for (; i < 60 * 25 && q.pos.z > -8; i++) { m.step(); m.events.length = 0; } n++; worst = Math.max(worst, i / 60); } ok(worst < 14, `${n} walks round parked cars, the slowest took ${worst.toFixed(1)} s for 18 m`);
}
{ // someone at the wheel in plain view is shot at, and hit
  let shots = 0, hurt = 0; for (let s = 1; s <= 8; s++) { const m = calm(testMatch(flat([land(-40, -45, -Math.PI / 2)]), { players: 2, seed: s, difficulty: 'veteran' }, only1)), v = m.vehicles[0], p = m.pawns[0], q = m.pawns[1]; put(p, -40, 0, -43.4); put(q, 0, 0, 0); q.inv.weapons[0] = { id: 'falcon', mag: 30, attach: {}, mode: 'auto' }; q.held = 0; q.inv.ammo.medium = 120; (m.brains[1] as any).loot.ready = () => true;   // has all it wants, so nothing else to do
    p.intent.actions.push({ k: 'enter', id: 0 }); let fired = false; const hp = v.health; for (let i = 0; i < 60 * 14; i++) { p.intent.mz = v.speed < 8 ? 1 : 0; m.step(); for (const e of m.events) if (e.k === 'shot' && e.who === 1) fired = true; m.events.length = 0; } if (fired) shots++; if (p.health < 100 || v.health < hp) hurt++; } ok(shots >= 7, `${shots} of 8 veterans shoot at someone driving past 45 m away`); ok(hurt >= 5, `${hurt} of 8 hit the car or the driver, with the lead that takes`);
}
const isle = createWorld(); 
/** A bot starts at the wheel of one of the island's cars, bound for somewhere far off; `then` is called every step. */
function trip(d: Difficulty, spot: number, seed: number, then: (m: any, v: any, t: number, ride: any) => void, most = 60) {
  const m: any = calm(testMatch(isle, { players: 2, seed, difficulty: d }, only1)), v = m.vehicles[spot], p = m.pawns[1], far = isle.places.filter(q => Math.hypot(q.x - v.pos.x, q.z - v.pos.z) > 500)[seed % 5], goal = isle.nearestWalkable(far.x, far.z)!, ride = m.brains[1].ride; put(m.pawns[0], -1000, isle.ground(-1000, -1000), -1000); put(p, v.pos.x + 1.6, v.pos.y, v.pos.z); p.state = 'ground'; m.step(); const net = m.brains[1].o.office.net; quickest(net, nearestRoad(net, v.pos.x, v.pos.z, 55), goal, ride.road, () => false); ride.goal.x = goal.x; ride.goal.y = goal.y; ride.goal.z = goal.z; p.intent.actions.push({ k: 'enter', id: spot }); const start = m.time; let was = false;
  while (m.time < start + most) { m.step(); m.events.length = 0; if (p.vehicle >= 0) was = true; else if (was || m.time > start + 3) break; then(m, v, m.time - start, ride); } return { m, v, p, t: m.time - start, out: was && p.vehicle < 0 };
}
{ // the car catches fire on the way
  let safe = 0, worst = 0; const why: string[] = [], spots = [0, 10, 20, 30, 40]; for (const s of spots) { let lit = 0; const r = trip('regular', s, s + 1, (_, v, t) => { if (t > 9 && !lit && v.speed > 9) { v.health = 11; lit = t; } }); if (r.out && lit && r.p.state !== 'dead' && r.p.health > 60) { safe++; worst = Math.max(worst, r.t - lit); } else why.push(`car ${s}: out ${r.out} lit ${lit.toFixed(1)} ${r.p.state} ${r.p.health.toFixed(0)} t ${r.t.toFixed(1)}`); } ok(safe === spots.length && worst < 4, `${safe} of ${spots.length} get out of a car on fire, after ${worst.toFixed(1)} s at most (it blows up after 4.5) ${why.join(' | ')}`);
}
{ // someone stands in the road ahead: recruits never steer for them, the elite does now and then
  const count = (d: Difficulty) => { let n = 0; for (const s of [0, 20, 30, 40]) for (let q = 1; q <= 5; q++) { let ram = false; trip(d, s, s + q * 10, (m, v, t, ride) => { const p = m.pawns[0], c = m.tick % 300; if (t > 6 && c === 0 && v.speed > 7) { const l = Math.hypot(v.vel.x, v.vel.z), x = v.pos.x + v.vel.x / l * 32, z = v.pos.z + v.vel.z / l * 32; put(p, x, isle.floor(x, v.pos.y + 3, z, 0.5), z); p.state = 'ground'; p.health = 100; } else if (c === 200) put(p, -1000, isle.ground(-1000, -1000), -1000); if (ride.prey >= 0) ram = true; }, 35); if (ram) n++; } return n; }, a = count('recruit'), b = count('elite'); ok(a === 0, `recruits never steer for anybody (${a} of 20 drives)`); ok(b >= 1 && b <= 14, `the elite does now and then (${b} of 20)`);
}
