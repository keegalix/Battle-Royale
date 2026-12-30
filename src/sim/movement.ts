// Getting about on foot and in the water: walking, stances, jumping, climbing over things, swimming, falls, footsteps.
import { GRAVITY, HEIGHT, RADIUS, STEP_UP, SWIM_DEPTH } from '../shared/constants.ts';
import { clamp, wrapAngle } from '../shared/math.ts';
import { STICK } from '../world/collision.ts';
import type { Pawn, Stance } from '../shared/types.ts';
import { act } from './actions.ts';
import { BREATH, FALL, MELEE, MOVE, ROLL, STEP, STEP_SURFACE, STROKE } from './balance.ts';
import { heightOf, weaponOf, type Body } from './body.ts';
import { hurt } from './damage.ts';
import type { Match } from './match.ts';
import { endMove, freeBody, lunge, rollFacing, rolling, rollOn, rollRest, rollSpeed, stepLength } from './moves.ts';
import { cancelHands } from './weapons.ts';
/** Water stands this far above pos of someone swimming at the surface. */
export const FLOAT = 0.2;

/** Is there room above for this height? */
function room(m: Match, p: Pawn, h: number, now: number) { if (h <= now) return true; const o = m.moved; m.world.move(p.pos.x, p.pos.y, p.pos.z, 0, h - now, 0, RADIUS, now, o); return !o.hitHead; }
export function setStance(m: Match, p: Pawn, b: Body, to: Stance): boolean {
  if (p.stance === to) return true; if (p.state !== 'ground' || !freeBody(p, b) || !room(m, p, heightOf(to), heightOf(p.stance))) return false;
  b.shift = p.stance === 'prone' || to === 'prone' ? MOVE.getUp : MOVE.crouchDown; p.stance = to; b.sprinting = false; return true;
}
/** Jump, climb over what is in front, or get up first when crouched or lying. */
export function jump(m: Match, p: Pawn, b: Body) {
  if (!freeBody(p, b)) return; if (p.state === 'swim') { climb(m, p, b); return; } if (p.state !== 'ground') return; if (p.busy.k === 'heal') cancelHands(m, p);
  if (p.stance !== 'stand') { if (p.intent.mz <= 0 || p.stance === 'prone' || !climb(m, p, b)) setStance(m, p, b, 'stand'); return; }
  if (p.intent.mz > -0.1 && climb(m, p, b)) return; b.wish = MOVE.buffer;
}
/** Looks for a ledge ahead and starts over it: onto the top if it is deep, down the other side if it is a wall or a window sill. */
function climb(m: Match, p: Pawn, b: Body, most: number = MOVE.vaultMax, least: number = p.state === 'swim' ? MOVE.vaultMin - 0.3 : MOVE.vaultMin): boolean {
  const w = m.world, x = p.pos.x, z = p.pos.z, y = p.pos.y, fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw); let top = 0, at = 0;
  for (let d = 0.35; d <= MOVE.vaultReach; d += 0.05) { const t = w.floor(x + fx * d, y, z + fz * d, most); if (t - y >= least) { top = t; at = d; break; } } if (!at) return false;
  // how deep is it?
  let far = at + 0.5; for (let d = at + 0.05; d <= at + 0.45; d += 0.05) if (w.floor(x + fx * d, y, z + fz * d, most) < top - 0.25) { far = d + 0.34; break; }
  const o = m.moved, up = top + 0.06, small = 0.95; w.move(x, y, z, 0, up - y, 0, 0.25, Math.min(small, heightOf(p.stance)), o); if (o.hitHead || o.y < up - 0.01) return false; const ox = o.x, oz = o.z;
  w.move(ox, up, oz, fx * far, 1e-5, fz * far, 0.25, small, o); if (Math.hypot(o.x - ox, o.z - oz) < far - 0.1) return false;
  // under the frame of a window there is no room to crouch: then a little further in
  let ex = o.x, ez = o.z; for (let e = 0; e <= 0.6; e += 0.12) { w.move(ox, up, oz, fx * (far + e), 1e-5, fz * (far + e), 0.25, small, o); if (Math.hypot(o.x - ox, o.z - oz) < far + e - 0.1) break; const X = o.x, Z = o.z; w.move(X, up, Z, 0, HEIGHT.crouch - small, 0, RADIUS, small, o); if (!o.hitHead && Math.hypot(o.x - X, o.z - Z) < 0.02) { ex = X; ez = Z; break; } }
  // over in one flowing curve: in with the speed they had, out with the speed they want
  const fl = w.floor(ex, up, ez, 0.02), dx = ex - x, dz = ez - z, D = Math.max(0.05, Math.hypot(dx, dz)), T = 0.32 + 0.28 * (top - y), v0 = Math.max(0, p.vel.x * dx / D + p.vel.z * dz / D), v1 = p.intent.mz > 0 ? clamp(v0, 3.2, 4.6) : 0.6;
  b.vault = 0; b.vaultT = T; b.vx0 = x; b.vy0 = y; b.vz0 = z; b.vx1 = ex; b.vy1 = up - fl < 0.1 ? fl : up; b.vz1 = ez; b.vin = Math.min(1.2, v0 * T / D); b.vout = Math.min(2.6, v1 * T / D); b.sprinting = false; p.ads = 0; b.upAgain = false; b.stood = p.stance === 'stand'; p.stance = 'stand'; if (p.busy.k === 'melee') p.busy = { k: 'none' };
  const a = p.move; a.k = 'vault'; a.t = 0; a.total = T; a.yaw = Math.atan2(-dx, -dz); a.rise = top - y; m.at('vault', p); return true;
}
function vaulting(m: Match, p: Pawn, b: Body, dt: number) {
  b.vault += dt; const T = b.vaultT, k = Math.min(1, b.vault / T), k2 = k * k, k3 = k2 * k, h = (k3 - 2 * k2 + k) * b.vin + 3 * k2 - 2 * k3 + (k3 - k2) * b.vout, u = Math.min(1, k / 0.55), s = u * u * (3 - 2 * u), dh = ((3 * k2 - 4 * k + 1) * b.vin + 6 * k - 6 * k2 + (3 * k2 - 2 * k) * b.vout) / T, dx = b.vx1 - b.vx0, dz = b.vz1 - b.vz0;
  p.pos.x = b.vx0 + dx * h; p.pos.z = b.vz0 + dz * h; p.pos.y = b.vy0 + (b.vy1 - b.vy0) * s; p.vel.x = dx * dh; p.vel.z = dz * dh; p.vel.y = 0; p.grounded = false; p.move.t = Math.min(T, b.vault); turnBody(p, b, dt, true); if (k < 1) return;
  b.vault = -1; endMove(p); if (p.state === 'swim') p.state = 'ground'; b.coyote = 0; b.rest = MOVE.rest; p.stride = 0.5; p.grounded = m.world.floor(p.pos.x, p.pos.y, p.pos.z, 0.02) > p.pos.y - 0.03;
  if (!room(m, p, HEIGHT.stand, 0.95)) { p.stance = room(m, p, HEIGHT.crouch, 0.95) ? 'crouch' : 'prone'; b.upAgain = b.stood; }
}
function turnBody(p: Pawn, b: Body, dt: number, moving: boolean) {
  if (rolling(p)) { const d = wrapAngle(rollFacing(p) - p.body); p.body = wrapAngle(p.body + clamp(d * Math.min(1, dt * 24), -26 * dt, 26 * dt)); b.turning = true; return; }
  const d = wrapAngle(p.yaw - p.body), rate = p.stance === 'prone' && p.state === 'ground' ? MOVE.turnProne : MOVE.turn;
  if (moving) b.turning = true; else if (Math.abs(d) > 0.85) b.turning = true; else if (Math.abs(d) < 0.03) b.turning = false;
  if (b.turning) p.body = wrapAngle(p.body + clamp(d * Math.min(1, dt * rate * 1.2), -rate * dt, rate * dt));
  // nobody twists further than this: the legs are pulled along, quickly but not in one go
  const left = wrapAngle(p.yaw - p.body), most = p.stance === 'prone' ? 2.2 : 1.3, over = Math.abs(left) - most; if (over > 0) p.body = wrapAngle(p.body + Math.sign(left) * Math.min(over, Math.max(over * 0.35, 18 * dt)));
}
/** Goes so many metres towards the next footfall (or stroke). True when it comes. */
function tread(p: Pawn, metres: number, length: number) { p.stride += metres / length; if (p.stride < 1) return false; p.stride %= 1; p.foot = p.foot ? 0 : 1; return true; }
const step = { x: 0, z: 0 };

export function stepGround(m: Match, p: Pawn, b: Body, dt: number) {
  if (b.vault >= 0) { vaulting(m, p, b, dt); return; }
  rollRest(m, p, b, dt); const w = m.world, i = p.intent, roll = rolling(p), up2 = roll && b.rollUp; let mx = clamp(i.mx, -1, 1), mz = clamp(i.mz, -1, 1); const l = Math.hypot(mx, mz); if (l > 1) { mx /= l; mz /= l; }
  const busy = p.busy.k, on0 = p.grounded, armed = !!weaponOf(p), healing = busy === 'heal';
  if (b.upAgain && on0 && l > 0.05 && !roll) { if (p.stance === 'stand' || setStance(m, p, b, 'stand')) b.upAgain = false; else if (p.stance === 'prone') setStance(m, p, b, 'crouch'); }   // ducked only for want of room: up again as soon as there is
  if (i.sprint && mz > 0.3 && p.stance === 'crouch' && !i.aim && !healing && !roll && busy !== 'melee') setStance(m, p, b, 'stand');
  const sprint = i.sprint && mz > 0.3 && Math.abs(mx) < mz * 1.3 && (p.stance === 'stand' || up2) && !(i.aim && armed) && !(i.fire && armed) && !healing && busy !== 'throw' && busy !== 'melee' && b.shift <= 0.05;
  b.sprinting = sprint && !roll;
  const water = w.waterLevel(p.pos.x, p.pos.z) - p.pos.y; let v: number = sprint ? MOVE.sprint : p.stance === 'stand' || up2 ? MOVE.walk : p.stance === 'crouch' ? MOVE.crouch : MOVE.prone;
  if (!sprint && l > 0.01) v *= mz < -0.1 ? 1 - (1 - MOVE.back) * Math.min(1, -mz / Math.max(0.01, Math.min(1, l))) : 1 - (1 - MOVE.side) * Math.abs(mx) / Math.min(1, l);
  v *= 1 + (MOVE.aim - 1) * p.ads; if (healing) v *= MOVE.heal; if (p.boost > 60) v *= MOVE.boost; if (busy === 'melee') v *= MELEE.walk; if (b.shift > 0) { b.shift -= dt; v *= 1 - 0.6 * clamp((b.shift - MOVE.crouchDown) / 0.15, 0, 1); } if (b.heavy > 0) { b.heavy -= dt; v *= 1 - 0.5 * Math.max(0, b.heavy) / MOVE.heavy; } if (water > 0.35) v *= 1 - 0.38 * Math.min(1, water / SWIM_DEPTH);
  // towards the wished speed: quickly on the ground, a little in the air. A sprint builds up, a slower pace is eased into
  const now = Math.hypot(p.vel.x, p.vel.z), on = p.grounded; if (sprint && !roll) v = Math.min(v, Math.max(Math.min(v, MOVE.walk), now + MOVE.build * dt));
  const s = Math.sin(p.yaw), c = Math.cos(p.yaw); let tx = (mx * c - mz * s) * v, tz = (-mx * s - mz * c) * v, push: number = !on ? l > 0.05 ? MOVE.air : 0.5 : l > 0.05 ? now > v * Math.min(1, l) + 0.05 ? MOVE.ease : MOVE.accel : now > MOVE.walk ? MOVE.skid : MOVE.brake;
  if (roll) { const from = ROLL.blend + (0.86 - ROLL.blend) * (1 - Math.min(1, l * 2)), u = clamp((p.move.t / p.move.total - from) / (1 - from), 0, 1), k = u * u * (3 - 2 * u), q = rollSpeed(p.move.t) * (water > 0.35 ? 0.7 : 1); tx = -Math.sin(p.move.yaw) * q * (1 - k) + tx * k; tz = -Math.cos(p.move.yaw) * q * (1 - k) + tz * k; if (on) push = ROLL.push; }
  else if (busy === 'melee') { lunge(m, p, b, step); if (step.x || step.z) { tx += step.x; tz += step.z; push = ROLL.push; } }
  const ax = tx - p.vel.x, az = tz - p.vel.z, need = Math.hypot(ax, az), rate = push * dt; if (need > rate) { p.vel.x += ax / need * rate; p.vel.z += az / need * rate; } else { p.vel.x = tx; p.vel.z = tz; }
  // up and down
  if (b.wish > 0) b.wish -= dt; if (b.rest > 0) b.rest -= dt; b.coyote = on ? MOVE.coyote : b.coyote - dt; let up = false;
  if (b.wish > 0 && b.coyote > 0 && b.rest <= 0 && p.stance === 'stand' && !roll) { p.vel.y = MOVE.jump; b.wish = b.coyote = 0; b.leap = p.pos.y; up = true; m.at('jump', p); }
  let dy = -0.01; if (!on || up) { p.vel.y -= GRAVITY * dt; if (p.vel.y < -60) p.vel.y = -60; dy = p.vel.y * dt; if (water > 0.6 && p.vel.y < -4) p.vel.y *= Math.exp(-6 * dt); } else p.vel.y = 0;
  const o = m.moved, x = p.pos.x, y = p.pos.y, z = p.pos.z; w.move(x, y, z, p.vel.x * dt, dy, p.vel.z * dt, RADIUS, heightOf(p.stance), o); p.pos.x = o.x; p.pos.y = o.y; p.pos.z = o.z;
  if (o.hitWall) { p.vel.x = clamp((o.x - x) / dt, -8, 8); p.vel.z = clamp((o.z - z) / dt, -8, 8); }
  if (o.grounded) { if (!on || up) landed(m, p, b, -p.vel.y); p.vel.y = 0; } else { if (o.hitHead && p.vel.y > 0) p.vel.y = 0; if (dy < 0 && !up) { const real = (o.y - y) / dt; if (real > p.vel.y + 0.3) p.vel.y = Math.min(0, real); } }
  p.grounded = o.grounded; if ((p.state as string) !== 'ground') return;
  // jumped at a ledge from too far off: catch it on the way
  if (o.grounded) b.leap = NaN; else if (o.hitWall && !roll && mz > 0.4 && p.vel.y < 2.5 && b.leap === b.leap && climb(m, p, b, b.leap + MOVE.vaultMax + 0.05 - p.pos.y, 0.05)) { b.leap = NaN; return; }
  const speed = Math.hypot(p.vel.x, p.vel.z); turnBody(p, b, dt, speed > 0.4);
  if (roll) { const a = rollOn(m, p, b, dt); if (p.move.k === 'none') { p.stride = 0.5; b.still = 0; } if (a) act(m, p, b, a); }
  else if (speed > 0.12) {
    b.still = 0; if (o.grounded && tread(p, speed * dt, stepLength(p.stance, speed, -(p.vel.x * s + p.vel.z * c) / speed))) { const gait = b.sprinting ? 'sprint' : p.stance === 'stand' ? 'walk' : p.stance, surface = water > 0.12 ? 'water' : o.surface; m.emit({ k: 'step', who: p.id, surface, loud: Math.min(1, STEP[gait] * STEP_SURFACE[surface] * (gait === 'walk' && speed < 3 ? 0.6 : 1)), x: p.pos.x, y: p.pos.y, z: p.pos.z }); }
  } else if ((b.still += dt) > 0.3) p.stride = 0.45;
  const deep = w.waterLevel(p.pos.x, p.pos.z) - p.pos.y; if (deep > SWIM_DEPTH) toSwim(m, p, b, p.vel.y);
}
function landed(m: Match, p: Pawn, b: Body, v: number) {
  b.rest = MOVE.rest; if (v < 1.5) return; const wet = m.world.waterLevel(p.pos.x, p.pos.z) - p.pos.y; m.at(wet > 0.5 ? 'splash' : 'land', p); if (v > 6) b.heavy = MOVE.heavy * clamp((v - 4.5) / 4, 0, 1);
  fallHurt(m, p, v, wet);
}
/** Landing at v m/s. Water softens it. */
export function fallHurt(m: Match, p: Pawn, v: number, wet = 0) { if (v > FALL.safe) hurt(m, p, (v - FALL.safe) * FALL.k * (1 - clamp(wet, 0, 1)), -1, 'fall', 'limb'); }
export function toSwim(m: Match, p: Pawn, b: Body, vy: number) {
  p.state = 'swim'; p.stance = 'stand'; p.grounded = false; p.busy = { k: 'none' }; p.ads = 0; b.vault = -1; endMove(p); b.next = null; b.sprinting = b.dive = false; b.wish = b.rollWish = 0; if (vy < -3) m.at('splash', p);
  const lvl = m.world.waterLevel(p.pos.x, p.pos.z); if (vy > -3) { const y = p.pos.y; p.pos.y = Math.max(y, lvl - 0.75); p.prev.y += p.pos.y - y; } /* the origin changes from the feet to the middle of the body: nothing moves, so prev goes with it */ p.vel.y = Math.max(vy * 0.5, -7);
}
export function stepSwim(m: Match, p: Pawn, b: Body, dt: number) {
  if (b.vault >= 0) { vaulting(m, p, b, dt); return; }
  const w = m.world, i = p.intent, lvl = w.waterLevel(p.pos.x, p.pos.z), top = lvl - FLOAT; let mx = clamp(i.mx, -1, 1), mz = clamp(i.mz, -1, 1); const l = Math.hypot(mx, mz); if (l > 1) { mx /= l; mz /= l; }
  if (i.pitch > -0.35) b.dive = true;   // someone who comes down looking at their feet does not dive at once
  const down = b.dive && i.pitch < -0.4 && mz > 0.2, under = b.dive && p.pos.y < top - 0.25, v = (i.sprint && mz > 0.3 ? MOVE.swimFast : MOVE.swim) * (p.boost > 60 ? MOVE.boost : 1), level = down || under ? Math.cos(p.pitch) : 1, s = Math.sin(p.yaw), c = Math.cos(p.yaw), k = 1 - Math.exp(-5 * dt);
  p.vel.x += ((mx * c - mz * level * s) * v - p.vel.x) * k; p.vel.z += ((-mx * s - mz * level * c) * v - p.vel.z) * k;
  let vy = i.jumpHeld ? MOVE.dive : down ? Math.sin(p.pitch) * v : b.dive && p.pos.y < top - 1.1 ? (mz > 0.2 ? Math.sin(p.pitch) * v : 0.3) : clamp((top - p.pos.y) * 4, -1.5, 1.5); if (p.pos.y > top + 0.05) vy = -2; p.vel.y += (vy - p.vel.y) * k;
  const o = m.moved, x = p.pos.x, z = p.pos.z; let dy = p.vel.y * dt; if (p.pos.y + dy > top && dy > 0) dy = Math.max(0, top - p.pos.y); if (dy <= 0 && dy >= -STICK) dy = dy < -STICK / 2 ? -STICK * 1.05 : 1e-6;   // never the small downward step that means walking
  w.move(x, p.pos.y, z, p.vel.x * dt, dy, p.vel.z * dt, RADIUS, HEIGHT.swim, o); p.pos.x = o.x; p.pos.y = o.y; p.pos.z = o.z; if (o.hitWall) { p.vel.x = clamp((o.x - x) / dt, -4, 4); p.vel.z = clamp((o.z - z) / dt, -4, 4); } if (o.hitHead || o.grounded) p.vel.y = 0;
  p.grounded = false; turnBody(p, b, dt, true); if (tread(p, Math.hypot(p.vel.x, p.vel.z) * dt, STROKE) && p.pos.y > top - 0.3) m.emit({ k: 'step', who: p.id, surface: 'water', loud: i.sprint ? 0.7 : 0.4, x: p.pos.x, y: p.pos.y, z: p.pos.z });
  // breath
  const now = w.waterLevel(p.pos.x, p.pos.z), eye = p.pos.y + 0.35; if (eye < now) { p.breath = Math.max(0, p.breath - dt); if (p.breath <= 0 && (b.drown += dt) >= 1) { b.drown = 0; hurt(m, p, BREATH.hurt, -1, 'drown', 'body'); if ((p.state as string) === 'dead') return; } } else p.breath = Math.min(BREATH.max, p.breath + BREATH.back * dt);
  // out again where feet reach the bottom
  const f = w.floor(p.pos.x, p.pos.y, p.pos.z, STEP_UP); if (now - f < SWIM_DEPTH - 0.12 || now < p.pos.y - 1) { const y = p.pos.y; if (now - f < SWIM_DEPTH - 0.12) p.pos.y = Math.max(f, Math.min(p.pos.y, f + 0.02)); if (room(m, p, HEIGHT.stand, HEIGHT.swim)) { p.state = 'ground'; p.stance = 'stand'; p.vel.y = 0; p.grounded = now - f < SWIM_DEPTH; p.prev.y += p.pos.y - y; } else if (room(m, p, HEIGHT.crouch, HEIGHT.swim)) { p.state = 'ground'; p.stance = 'crouch'; p.vel.y = 0; p.prev.y += p.pos.y - y; } else p.pos.y = y; }
}
