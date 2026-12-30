// Cars and boats: getting in and out, the order of a step, damage and wrecks. The numbers are in vehicleData.ts, driving in vehicleCar.ts and vehicleBoat.ts, the body they share in vehicleBody.ts, blows in vehicleHits.ts.
// Called from outside: spawnVehicles once, stepVehicles before people move (it places the driver), enterVehicle / leaveVehicle from actions and when someone goes out, the three hit functions from bullets and blasts.
// Whoever sits inside drives through Pawn.intent: mx steers (1 right), mz gas and brake (brake again at a standstill to go backwards), jumpHeld is the handbrake, the action 'leave' gets out.
// A vehicle at rest sleeps: it costs nothing until somebody gets in, hits it or blows something up beside it.
import { HALF, RADIUS, SWIM_DEPTH, TICK } from '../shared/constants.ts';
import { clamp, v3, type Vec3 } from '../shared/math.ts';
import type { Pawn, RayHit, Vehicle, VehicleKind, World } from '../shared/types.ts';
import { VEHICLE_REACH } from './balance.ts';
import { hurt } from './damage.ts';
import { blast } from './grenades.ts';
import type { Match } from './match.ts';
import { stepBoat } from './vehicleBoat.ts';
import { A, advance, axes, floors, SOLID, stand, walls, yawOf, type Motor } from './vehicleBody.ts';
import { cmd, stepCar } from './vehicleCar.ts';
import { DRIVE, BOAT, CAR, CRASH, LEAVE, RIGHT, SLEEP, WATER, WRECK } from './vehicleData.ts';
import { occupied, pair, people, rayHit, target, wake } from './vehicleHits.ts';
export type { Motor } from './vehicleBody.ts';
const PARTS = 2, EYE = 1.2 /* eyeHeight of someone sitting, see body.ts */, n = v3();

/** Where a vehicle would stand here: height of its origin, and the normal in n. */
function rest(w: World, kind: VehicleKind, x: number, y: number, z: number, yaw: number, sup: number[] | null): number {
  n.x = n.z = 0; n.y = 1; const S = SOLID[kind].S; if (kind === 'boat') return Math.max(w.waterLevel(x, z), w.floor(x, y, z, 0.6) - BOAT.keel); const c = Math.cos(yaw), s = Math.sin(yaw), h = [0, 0, 0, 0], q = S.wheels; for (let i = 0; i < 4; i++) { const px = x + q[i].x * c + q[i].z * s, pz = z - q[i].x * s + q[i].z * c; h[i] = w.floor(px, y, pz, 0.6); if (sup) sup[i] = h[i]; }
  const back = (h[2] + h[3] - h[0] - h[1]) / 2 / (q[2].z - q[0].z), right = (h[1] + h[3] - h[0] - h[2]) / 4 / q[1].x, l = 1 / Math.sqrt(1 + back * back + right * right); n.x = -(right * c + back * s) * l; n.y = l; n.z = -(-right * s + back * c) * l; return (h[0] + h[1] + h[2] + h[3]) / 4 - back * (q[0].z + q[2].z) / 2;
}
export function spawnVehicles(m: Match) {
  const r = m.rng.vehicles, w = m.world;
  for (const s of w.vehicleSpots) {
    const kind: VehicleKind = s.kind === 'boat' ? 'boat' : r.pick(['hatch', 'hatch', 'pickup', 'fourby'] as const), sup = [s.y, s.y, s.y, s.y], { hx, hz, sag } = SOLID[kind].S, q: Vehicle['q'] = [0, 0, 0, 1]; let { x, z } = s, y = rest(w, kind, x, s.y + 0.3, z, s.yaw, sup);
    // a spot on a steep bank or against a wall: the nearest better one
    if (kind !== 'boat') for (let i = 1; i < 160 && (n.y < 0.95 || w.pushOut(x, y + 0.9, z, hx + 0.1, 0.45, hz + 0.1, s.yaw, d)); i++) { const a = i * 2.39996, far = Math.sqrt(i) * 1.1, X = s.x + Math.cos(a) * far, Z = s.z + Math.sin(a) * far; if (w.waterLevel(X, Z) > -1e6) continue; x = X; z = Z; y = rest(w, kind, x, w.ground(x, z) + 0.3, z, s.yaw, sup); }
    if (kind !== 'boat') y = rest(w, kind, x, y + 0.3, z, s.yaw, sup); stand(q, s.yaw, n.x, n.y, n.z);
    const v: Motor = { id: m.vehicles.length, kind, pos: v3(x, y, z), prev: v3(x, y, z), q, qPrev: [...q], vel: v3(), speed: 0, steer: 0, spin: [0, 0, 0, 0], comp: [sag, sag, sag, sag], skid: 0, rpm: 0, throttle: 0, driver: -1, health: 100, lights: false, paint: r.int(0, 5),
      wx: 0, wy: 0, wz: 0, asleep: true, calm: 0, on: 4, sup, air: 0, gear: 1, pace: 1, wet: 0, jolt: 0, joltBy: -1, blow: 0, paid: 0, crashed: -9, loud: 0, scrape: false, tip: -1, q0: [0, 0, 0, 1], q1: [0, 0, 0, 1], y0: 0, y1: 0, held: 0, fuse: -1, by: -1, byAt: -99, last: -1, lastAt: -99, swell: 0, shoved: 0, adrift: false };
    m.vehicles.push(v);
  }
}

const num = (x: number) => x === x ? clamp(x, -1, 1) : 0;
/** Reads the wishes of whoever sits inside. */
function listen(m: Match, v: Motor) { if (v.driver < 0) { cmd.steer = cmd.gas = 0; cmd.hand = cmd.manned = false; if (v.adrift && v.vel.x * v.vel.x + v.vel.z * v.vel.z < DRIVE.settle * DRIVE.settle) v.adrift = false; cmd.adrift = v.adrift; return; } const i = m.pawns[v.driver].intent; cmd.manned = true; cmd.steer = num(i.mx); cmd.gas = num(i.mz); cmd.hand = i.jumpHeld; }
export function stepVehicles(m: Match) {
  const V = m.vehicles as Motor[], w = m.world, h = TICK / PARTS; let awake = 0;
  for (let i = 0; i < V.length; i++) {
    const v = V[i]; if (v.driver >= 0) { listen(m, v); if (cmd.gas || cmd.steer || cmd.hand) wake(v); v.throttle = cmd.gas; v.lights = m.night > 0.3 || m.pawns[v.driver].torch; } if (v.fuse >= 0) burn(m, v); if (v.asleep) continue; awake++; v.jolt = 0; v.joltBy = -1; const l = w.waterLevel(v.pos.x, v.pos.z); v.wet = l > v.pos.y ? l - v.pos.y : 0; if (v.shoved > 0) v.shoved -= TICK;
  }
  for (let part = 0; part < PARTS && awake; part++) {
    for (let i = 0; i < V.length; i++) {
      const v = V[i]; if (v.asleep) continue; if (v.tip >= 0) { if (!part) tipBack(v); continue; } listen(m, v); axes(v); const B = SOLID[v.kind], boat = v.kind === 'boat'; if (boat) stepBoat(w, v, h, m.time); else stepCar(w, v, h); advance(v, B, h); walls(w, v, B); floors(w, v, B, boat ? v.shoved > 0 ? 0.02 : BOAT.friction + BOAT.dry * (1 - v.on) : v.on > 1 ? 0.12 : 0.5);
      if (v.scrape && !boat && v.on < 2 && v.vel.x * v.vel.x + v.vel.y * v.vel.y + v.vel.z * v.vel.z < 0.3) { const q = 1 - 8 * h; v.vel.x *= q; v.vel.z *= q; v.wx *= q; v.wy *= q; v.wz *= q; } // a car on its roof stops rocking
    }
    for (let i = 0; i < V.length; i++) if (!V[i].asleep) for (let k = 0; k < V.length; k++) if (k !== i && (V[k].asleep || k > i)) pair(V[i], V[k]);
  }
  for (let i = 0; i < V.length; i++) {
    const v = V[i]; if (v.asleep) continue; if (!Number.isFinite(v.pos.x + v.pos.y + v.pos.z + v.q[0] + v.q[3] + v.vel.x + v.vel.y)) { copy(v.pos, v.prev); for (let k = 0; k < 4; k++) v.q[k] = v.qPrev[k]; still(v); } // never seen, but one bad number must not spoil a match
    v.blow = Math.max(0, v.blow - CRASH.fade * TICK); if (v.blow === 0) v.paid = 0; v.blow += v.jolt; if (v.blow > CRASH.from && v.blow > v.paid) crash(m, v); axes(v); const d = v.driver >= 0 ? m.pawns[v.driver] : null;
    if (d && v.tip < 0 && A.uy < RIGHT.up && Math.abs(v.vel.x) + Math.abs(v.vel.z) < 3) { listen(m, v); v.held = cmd.gas || cmd.hand || Math.abs(cmd.steer) > 0.5 ? v.held + TICK : 0; if (v.held > RIGHT.hold) startTip(m, v); } else v.held = 0;
    // to sleep
    const k2 = v.scrape && v.on < 2 ? 3 : 1, quiet = v.tip < 0 && v.vel.x * v.vel.x + v.vel.y * v.vel.y + v.vel.z * v.vel.z < SLEEP.speed * SLEEP.speed * k2 && v.wx * v.wx + v.wy * v.wy + v.wz * v.wz < SLEEP.turn * SLEEP.turn * k2 && (v.driver < 0 || v.kind !== 'boat') && v.rpm < 0.26 && v.air < 0.1; v.calm = quiet ? v.calm + TICK : 0; if (v.calm > SLEEP.after) { still(v); v.asleep = true; v.skid = 0; v.speed = 0; v.rpm = v.driver >= 0 ? 0.2 : 0; }
    if (d) { sit(v, d); if (w.waterLevel(d.pos.x, d.pos.z) > d.pos.y + EYE + WATER.eyes) leaveVehicle(m, d); }
  }
  people(m);
}
const copy = (o: Vec3, a: Vec3) => { o.x = a.x; o.y = a.y; o.z = a.z; };
function still(v: Motor) { v.vel.x = v.vel.y = v.vel.z = v.wx = v.wy = v.wz = 0; }
/** The eyes of the driver are where the model has them. axes(v) must be up to date. */
function sit(v: Motor, p: Pawn) { const e = SOLID[v.kind].S.eye; p.pos.x = v.pos.x + A.rx * e.x + A.ux * e.y + A.bx * e.z; p.pos.y = v.pos.y + A.ry * e.x + A.uy * e.y + A.by * e.z - EYE; p.pos.z = v.pos.z + A.rz * e.x + A.uz * e.y + A.bz * e.z; copy(p.vel, v.vel); p.body = yawOf(v.q); p.grounded = true; }

// ---- lying on its side or roof
function startTip(m: Match, v: Motor) { const yaw = yawOf(v.q); v.tip = 0; v.held = 0; for (let k = 0; k < 4; k++) v.q0[k] = v.q[k]; v.y0 = v.pos.y; v.y1 = rest(m.world, v.kind, v.pos.x, v.pos.y - (A.uy < 0 ? 1 : 0.4), v.pos.z, yaw, v.sup); stand(v.q1, yaw, n.x, n.y, n.z); wake(v); still(v); }
function tipBack(v: Motor) {
  v.tip = Math.min(1, v.tip + TICK / RIGHT.time); const t = v.tip, e = t * t * (3 - 2 * t), a = v.q0, b = v.q1, q = v.q, s = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -1 : 1; let l = 0; for (let k = 0; k < 4; k++) { q[k] = a[k] + (b[k] * s - a[k]) * e; l += q[k] * q[k]; } l = 1 / Math.sqrt(l || 1); for (let k = 0; k < 4; k++) q[k] *= l;
  v.pos.y = v.y0 + (v.y1 - v.y0) * e + Math.sin(Math.PI * e) * RIGHT.lift; still(v); const S = SOLID[v.kind].S.sag; for (let k = 0; k < 4; k++) v.comp[k] = S * e; if (t >= 1) v.tip = -1;
}

// ---- damage
const NUM = (v: Motor) => v.kind === 'boat' ? BOAT : CAR[v.kind];
/** Takes health off a vehicle. At the end it burns for a few seconds, then it blows up. */
function harm(m: Match, v: Motor, amount: number, by: number) {
  if (v.health <= 0 || !(amount > 0)) return; if (by >= 0) { v.by = by; v.byAt = m.time; } if (v.fuse >= 0) { v.fuse = Math.max(0.6, v.fuse - amount * 0.04); return; } v.health -= amount; if (v.health > 0) return;
  v.health = WRECK.burn; v.fuse = WRECK.fuse; const d = m.pawns[v.driver]; if (d?.isPlayer) m.emit({ k: 'notice', text: 'It is on fire. Get out!' });
}
let exploding = -1;
function burn(m: Match, v: Motor) {
  v.fuse -= TICK; v.health = Math.max(1, WRECK.burn * v.fuse / WRECK.fuse); if (v.fuse > 0) return; v.fuse = -1; v.health = 0; v.lights = false; wake(v); const by = m.time - v.byAt < WRECK.credit ? v.by : -1, r = m.rng.vehicles; m.emit({ k: 'vehicle', what: 'wreck', id: v.id, who: by, power: 1, x: v.pos.x, y: v.pos.y, z: v.pos.z });
  exploding = v.id; blast(m, v.pos.x, v.pos.y + 0.7, v.pos.z, WRECK.radius, WRECK.full, WRECK.dmg, by, 'explosion'); exploding = -1; if (v.driver >= 0) leaveVehicle(m, m.pawns[v.driver]); v.vel.y += WRECK.hop; v.wx += r.range(-0.9, 0.9); v.wz += r.range(-0.9, 0.9); v.wy += r.range(-0.6, 0.6);
}
function crash(m: Match, v: Motor) {
  const p = v.blow, q = Math.max(v.paid, CRASH.from), q2 = Math.max(v.paid, CRASH.driver), d = v.driver >= 0 ? m.pawns[v.driver] : null; if (m.time - v.crashed > CRASH.again || p > v.loud * 1.5) { v.crashed = m.time; v.loud = p; m.emit({ k: 'vehicle', what: 'crash', id: v.id, who: v.driver, power: Math.min(1, p / CRASH.loud), x: v.pos.x, y: v.pos.y, z: v.pos.z }); }
  v.paid = p; harm(m, v, (p - q) * NUM(v).crash, v.joltBy); if (d && p > q2) hurt(m, d, (p - q2) * CRASH.driverK, v.joltBy, 'vehicle', 'body', 'half');
}

// ---- in and out
/** The drawing rocks an empty boat at its mooring. The same motion goes into the body when someone gets in and out of it when they leave, so nothing jumps. See render/vehicles.ts. */
function rock(v: Motor, t: number, way: 1 | -1) {
  if (v.kind !== 'boat') return; const a = Math.sin(t * 0.9 + v.id) * 0.03 * way, b = Math.sin(t * 0.7 + v.id * 2) * 0.018 * way, dy = Math.sin(t * 1.1 + v.id) * 0.03 * way; v.pos.y += dy; v.prev.y += dy;
  for (const q of [v.q, v.qPrev]) { const [x, y, z, w] = q, bx = b / 2, bz = a / 2; q[0] = x + w * bx + y * bz; q[1] = y + z * bx - x * bz; q[2] = z + w * bz - y * bx; q[3] = w - x * bx - z * bz; const l = 1 / Math.hypot(q[0], q[1], q[2], q[3]); for (let k = 0; k < 4; k++) q[k] *= l; }
}
export function enterVehicle(m: Match, p: Pawn, id: number) {
  const v = m.vehicles[id] as Motor | undefined; if (!v || v.driver >= 0 || v.health <= 0 || (p.state !== 'ground' && p.state !== 'swim') || Math.hypot(v.pos.x - p.pos.x, v.pos.z - p.pos.z) > VEHICLE_REACH || Math.abs(v.pos.y - p.pos.y) > 2.5) return;
  v.driver = p.id; p.vehicle = id; p.state = 'vehicle'; p.stance = 'stand'; p.busy = { k: 'none' }; p.ads = 0; wake(v); rock(v, m.time, 1); axes(v); if (A.uy < RIGHT.up) startTip(m, v); sit(v, p); if (v.fuse >= 0 && p.isPlayer) m.emit({ k: 'notice', text: 'It is on fire. Get out!' });
  m.emit({ k: 'vehicle', what: 'enter', id, who: p.id, power: 0, x: v.pos.x, y: v.pos.y, z: v.pos.z });
}
const hit: RayHit = { t: 0, x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0, surface: 'grass', what: 'ground' }, o = v3(), d = v3(), spot = { x: 0, y: 0, z: 0, swim: false };
/** Nothing solid, not even a railing, between two points. */
function open(w: World, x: number, y: number, z: number, X: number, Y: number, Z: number) { const l = Math.sqrt((X - x) ** 2 + (Y - y) ** 2 + (Z - z) ** 2); if (l < 0.02) return true; o.x = x; o.y = y; o.z = z; d.x = (X - x) / l; d.y = (Y - y) / l; d.z = (Z - z) / l; return !w.raycast(o, d, l, hit); }
/** Can someone get out to here? Fills spot. base: the ground the vehicle is on. */
function roomAt(m: Match, v: Motor, x: number, z: number, base: number, mid: number, wet: boolean): boolean {
  const w = m.world, e = HALF - 4; if (x < -e || x > e || z < -e || z > e) return false; let y = w.floor(x, base + 0.2, z, 0.9); const lvl = w.waterLevel(x, z), swim = lvl - y > SWIM_DEPTH; if (swim) { if (!wet || Math.abs(lvl - base) > 3) return false; y = lvl - 0.2; } else if (Math.abs(y - base) > 1.1) return false;
  if (!swim && y - w.ground(x, z) < 0.02 && Math.abs(w.ground(x + 0.5, z) - y) + Math.abs(w.ground(x, z + 0.5) - y) > 0.8) return false; // too steep to stand
  const q = m.moved; w.move(x, y + 0.01, z, 0, 0, 0, RADIUS, 1.8, q); if (Math.abs(q.x - x) + Math.abs(q.z - z) > 0.04) return false; if (!open(w, x, y + 0.1, z, x, y + 1.8, z) || !open(w, v.pos.x, mid, v.pos.z, x, Math.max(y + 0.9, mid - 0.3), z) || occupied(m, x, y, z, v.id)) return false; spot.x = x; spot.y = y; spot.z = z; spot.swim = swim; return true;
}
/** Through the driver's door, or wherever there is room. `gone` when the driver has just been knocked out. */
export function leaveVehicle(m: Match, p: Pawn, gone = false) {
  const v = m.vehicles[p.vehicle] as Motor | undefined; p.vehicle = -1; if (!v) { if (!gone) p.state = 'ground'; return; } const w = m.world, S = SOLID[v.kind].S, yaw = yawOf(v.q), c = Math.cos(yaw), s = Math.sin(yaw), fast = Math.sqrt(v.vel.x * v.vel.x + v.vel.y * v.vel.y + v.vel.z * v.vel.z); axes(v); v.driver = -1; v.last = p.id; v.lastAt = m.time; v.adrift = gone; v.throttle = 0; v.lights = false; wake(v); rock(v, m.time, -1);
  const over = A.uy < 0.5, lvl = w.waterLevel(v.pos.x, v.pos.z), low = w.floor(v.pos.x, v.pos.y + (over ? -0.3 : 0.3), v.pos.z, 0.1), flying = v.air > 0.2 && v.pos.y - low > 0.7, base = v.kind === 'boat' ? Math.max(lvl, low) : low, mid = Math.max(base + 1, v.pos.y + A.uy * 1), dx = S.door.x, dz = S.door.z, B = S.hz + 0.7; let ok = false;
  for (let pass = 0; pass < 2 && !ok; pass++) {
    for (let i = 0; i < 12 && !ok; i++) { const side = i & 1 ? -1 : 1, k = i >> 1, x = k === 0 ? dx * side : k === 1 ? dx * side : k === 2 ? dx * side : k === 3 ? 0 : k === 4 ? dx * side : dx * side * 1.6, z = k === 0 ? dz : k === 1 ? dz + 1.1 : k === 2 ? dz - 1.1 : k === 3 ? B * side : k === 4 ? B : 0; ok = roomAt(m, v, v.pos.x + x * c + z * s, v.pos.z - x * s + z * c, base, mid, pass === 1); }
    for (let i = 0; i < 48 && !ok; i++) { const a = i * 2.39996, r = 2.4 + i * 0.09; ok = roomAt(m, v, v.pos.x + Math.cos(a) * r, v.pos.z + Math.sin(a) * r, base, mid, pass === 1); }
  }
  if (!ok) { const q = w.nearestWalkable(v.pos.x, v.pos.z, base); if (q) { spot.x = q.x; spot.y = w.floor(q.x, q.y + 0.1, q.z, 0.3); spot.z = q.z; spot.swim = false; } else { spot.x = v.pos.x; spot.z = v.pos.z; spot.swim = lvl - low > SWIM_DEPTH; spot.y = spot.swim ? lvl - 0.2 : low; } }
  p.pos.x = spot.x; p.pos.z = spot.z; p.pos.y = flying && !spot.swim ? Math.max(spot.y, v.pos.y) : spot.y; p.vel.x = v.vel.x * LEAVE.keep; p.vel.z = v.vel.z * LEAVE.keep; p.vel.y = flying ? v.vel.y * LEAVE.keep : 0; p.grounded = !flying && !spot.swim; p.stance = 'stand'; if (!gone) p.state = spot.swim ? 'swim' : 'ground';
  m.emit({ k: 'vehicle', what: 'leave', id: v.id, who: p.id, power: 0, x: v.pos.x, y: v.pos.y, z: v.pos.z }); if (!gone && fast > LEAVE.safe) hurt(m, p, Math.min(LEAVE.most, (fast - LEAVE.safe) * LEAVE.k) * (spot.swim ? 0.3 : 1), -1, 'vehicle', 'limb');
}

/** Distance along a bullet's way to the nearest vehicle within max, or Infinity. Remembers which one for bulletHitsVehicle. Glass lets bullets through. */
export function rayVehicles(m: Match, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number, _owner: number): number { return rayHit(m, ox, oy, oz, dx, dy, dz, max); }
export function bulletHitsVehicle(m: Match, dmg: number, by: number, _weapon: string, _x: number, _y: number, _z: number) { const v = target.v; if (v) harm(m, v, dmg * NUM(v).bullet, by); }
export function blastVehicles(m: Match, x: number, y: number, z: number, radius: number, dmg: number, by: number) {
  for (const v of m.vehicles as Motor[]) {
    if (v.id === exploding) continue; const dx = v.pos.x - x, dy = v.pos.y + 0.7 - y, dz = v.pos.z - z, l = Math.sqrt(dx * dx + dy * dy + dz * dz), far = Math.max(0, l - 1.3); if (far >= radius) continue; if (l > 1.5 && !w3(m.world, x, y + 0.3, z, v.pos.x, v.pos.y + 1, v.pos.z)) continue; const k = 1 - far / radius; harm(m, v, dmg * k * NUM(v).blast, by); wake(v);
    const q = k * 3.2 * Math.min(1, 1000 / SOLID[v.kind].m); v.vel.x += dx / (l || 1) * q; v.vel.z += dz / (l || 1) * q; v.vel.y += q * 0.7; axes(v); v.wx += A.bx * k * 0.5; v.wz += A.bz * k * 0.5;
  }
}
const a1 = v3(), a2 = v3(), w3 = (w: World, x: number, y: number, z: number, X: number, Y: number, Z: number) => { a1.x = x; a1.y = y; a1.z = z; a2.x = X; a2.y = Y; a2.z = Z; return w.clear(a1, a2); };
