// The flight over the island, the jump, free fall and the parachute.
import { CHUTE_AUTO, GRAVITY, HALF, HEIGHT, PLANE_ALTITUDE, PLANE_SPEED, RADIUS, SWIM_DEPTH } from '../shared/constants.ts';
import { clamp, copyV, setV, wrapAngle } from '../shared/math.ts';
import { STICK } from '../world/collision.ts';
import type { Pawn, World } from '../shared/types.ts';
import type { Body } from './body.ts';
import type { Match } from './match.ts';
import { fallHurt, toSwim } from './movement.ts';
export const DROP = {
  aside: 260,                       // the line passes within this many metres of the middle of the map
  lead: 330, ramp: 230,             // metres before land where the flight begins and the ramp opens
  gap: 0.09,                        // seconds between people when everyone left is put out
  flat: 50, nose: 74,               // m/s down in free fall, lying flat and nose down
  glide: 24, glideNose: 9, back: 8, // m/s forwards lying flat, nose down, and backwards
  chuteDown: 6, chuteFast: 8.6, chuteSlow: 4.4, chuteAhead: 11, chuteRush: 14, chuteBrake: 4.5, slip: 4,   // parachute: down and forward at rest, pushing forward, pulling back; sideways
  turn: 1.9,                        // rad/s under the parachute
} as const;

export function planFlight(m: Match) {
  const r = m.rng.drop, w: World = m.world, a = r.range(0, 6.2831853), dx = Math.cos(a), dz = Math.sin(a), off = r.range(-DROP.aside, DROP.aside), cx = -dz * off, cz = dx * off, land = (s: number) => { const x = cx + dx * s, z = cz + dz * s; return Math.abs(x) < HALF && Math.abs(z) < HALF && w.ground(x, z) > Math.max(0, w.waterLevel(x, z)) + 0.2; };
  let open = -900, close = 900; for (let s = -1400; s < 1400; s += 10) if (land(s)) { open = s; break; } for (let s = 1400; s > -1400; s -= 10) if (land(s)) { close = s; break; } if (close - open < 500) { const c = (open + close) / 2; open = c - 250; close = c + 250; }
  const p = m.plane, s0 = open - DROP.lead, s1 = close + 900; p.active = true; p.purpose = 'drop'; setV(p.from, cx + dx * s0, PLANE_ALTITUDE, cz + dz * s0); setV(p.to, cx + dx * s1, PLANE_ALTITUDE, cz + dz * s1); copyV(p.pos, p.from); copyV(p.prev, p.from); p.yaw = Math.atan2(-dx, -dz); p.t = 0; p.ramp = 0; p.jumpOpen = false;
  m.flight.open = DROP.lead; m.flight.close = close - open + DROP.lead; m.flight.last = -1;
}
export function stepFlight(m: Match, dt: number) {
  const p = m.plane; if (!p.active || p.purpose !== 'drop') return; const f = m.flight, gone = (p.t += dt) * PLANE_SPEED, len = Math.hypot(p.to.x - p.from.x, p.to.z - p.from.z), k = Math.min(1, gone / len);
  copyV(p.prev, p.pos); p.pos.x = p.from.x + (p.to.x - p.from.x) * k; p.pos.z = p.from.z + (p.to.z - p.from.z) * k; p.ramp = gone > f.close + 120 ? Math.max(0, p.ramp - dt / 3) : gone > DROP.lead - DROP.ramp ? Math.min(1, p.ramp + dt / 2.6) : 0; p.jumpOpen = gone >= f.open && gone < f.close; if (k >= 1) p.active = false;
  // whoever is still sitting there near the end goes out one after the other
  let left = 0; for (const q of m.pawns) if (q.state === 'plane') left++; if (left && gone >= f.close - left * DROP.gap * PLANE_SPEED && m.time - f.last >= DROP.gap) { f.last = m.time; for (const q of m.pawns) if (q.state === 'plane') { exitPlane(m, q, true); break; } }
}
export function exitPlane(m: Match, p: Pawn, forced = false) {
  if (p.state !== 'plane' || !(m.plane.jumpOpen || forced)) return; const a = m.plane, dx = -Math.sin(a.yaw), dz = -Math.cos(a.yaw), r = m.rng.drop, side = r.range(-1.2, 1.2); p.state = 'freefall'; p.pos.x = a.pos.x - dx * 14 - dz * side; p.pos.y = a.pos.y - 3; p.pos.z = a.pos.z - dz * 14 + dx * side; copyV(p.prev, p.pos);
  p.vel.x = dx * PLANE_SPEED * 0.6; p.vel.z = dz * PLANE_SPEED * 0.6; p.vel.y = -2; m.body[p.id].fell = 0; p.grounded = false; m.at('exitPlane', p);
}
export function openChute(m: Match, p: Pawn) { if (p.state !== 'freefall' || m.body[p.id].fell < 0.7) return; p.state = 'chute'; p.body = p.yaw; m.at('chute', p); }
/** Free fall and parachute. */
export function stepAir(m: Match, p: Pawn, b: Body, dt: number) {
  const w = m.world, i = p.intent, mx = clamp(i.mx, -1, 1), mz = clamp(i.mz, -1, 1), v = p.vel; b.fell += dt; const under = Math.max(w.floor(p.pos.x, p.pos.y, p.pos.z, 0), w.waterLevel(p.pos.x, p.pos.z)), high = p.pos.y - under;
  if (p.state === 'freefall') {
    const nose = clamp(-p.pitch / 1.2, 0, 1) * Math.max(0, mz > -0.1 ? 1 : 0), limit = DROP.flat + (DROP.nose - DROP.flat) * nose, q = GRAVITY / (limit * limit); v.y += (-GRAVITY + q * v.y * v.y * (v.y < 0 ? 1 : -1)) * dt * 1.7;   // a little quicker to full speed than real air
    const ahead = mz >= 0 ? mz * (DROP.glide + (DROP.glideNose - DROP.glide) * nose * nose) : mz * DROP.back, s = Math.sin(p.yaw), c = Math.cos(p.yaw), k = 1 - Math.exp(-1.1 * dt); v.x += (mx * 14 * c - ahead * s - v.x) * k; v.z += (-mx * 14 * s - ahead * c - v.z) * k;
    p.body = wrapAngle(p.body + clamp(wrapAngle(p.yaw - p.body), -3 * dt, 3 * dt)); if (high < CHUTE_AUTO && b.fell > 0.7) openChute(m, p);
  } else {
    p.body = wrapAngle(p.body + clamp(wrapAngle(p.yaw - p.body), -DROP.turn * dt, DROP.turn * dt)); const ahead = mz >= 0 ? DROP.chuteAhead + (DROP.chuteRush - DROP.chuteAhead) * mz : DROP.chuteAhead + (DROP.chuteAhead - DROP.chuteBrake) * mz, down = mz >= 0 ? DROP.chuteDown + (DROP.chuteFast - DROP.chuteDown) * mz : DROP.chuteDown + (DROP.chuteDown - DROP.chuteSlow) * mz, flare = high < 4 ? 0.65 : 1;
    const s = Math.sin(p.body), c = Math.cos(p.body), k = 1 - Math.exp(-2.2 * dt), kd = 1 - Math.exp(-2.4 * dt); v.x += (mx * DROP.slip * c - ahead * s - v.x) * k; v.z += (-mx * DROP.slip * s - ahead * c - v.z) * k; v.y += (-down * flare - v.y) * kd;
  }
  const o = m.moved, x = p.pos.x, z = p.pos.z, y = p.pos.y; w.move(x, y, z, v.x * dt, Math.min(v.y * dt, -STICK * 1.05), v.z * dt, RADIUS, HEIGHT.stand, o); p.pos.x = o.x; p.pos.y = o.y; p.pos.z = o.z; if (o.hitWall) { v.x = clamp((o.x - x) / dt, -20, 20); v.z = clamp((o.z - z) / dt, -20, 20); }
  const lvl = w.waterLevel(p.pos.x, p.pos.z);
  if (lvl - p.pos.y > SWIM_DEPTH - 0.6 && w.floor(p.pos.x, p.pos.y, p.pos.z, 0.3) < lvl - SWIM_DEPTH) { p.state = 'ground'; toSwim(m, p, b, Math.min(v.y, -3.1)); return; }
  if (o.grounded) { const hard = -v.y; p.state = 'ground'; p.stance = 'stand'; p.grounded = true; v.y = 0; const s = Math.hypot(v.x, v.z); if (s > 4) { v.x *= 4 / s; v.z *= 4 / s; } b.rest = 0.25; m.at('land', p); fallHurt(m, p, hard); }
}
