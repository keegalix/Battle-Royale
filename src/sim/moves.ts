// Moves of the whole body beyond walking: the roll and the blow with the butt of the weapon or the fist. Also how long a step is, which the pictures share with the sound.
// Both are plain Actions, {k:'roll'} and {k:'melee'}: whoever sends one gets it in the same step, or it is ignored, or (near the end of the move before) remembered and answered the moment it can be.
import { HEIGHT, RADIUS } from '../shared/constants.ts';
import { clamp, v3, wrapAngle } from '../shared/math.ts';
import type { Action, HitPart, Pawn, RayHit, Stance } from '../shared/types.ts';
import { MELEE, ROLL, STRIDE_BY_SPEED } from './balance.ts';
import { aimDir, eyeOf, weaponOf, type Body } from './body.ts';
import { hurt } from './damage.ts';
import { lastPart, partPoint, rayPawn } from './hitbox.ts';
import type { Match } from './match.ts';
import { cancelHands } from './weapons.ts';

/** Metres from one footfall to the next. ahead: 1 walking the way the body faces, 0 sideways, -1 backwards. */
export function stepLength(s: Stance, speed: number, ahead = 1): number { const k = STRIDE_BY_SPEED[s]; return (k[0] + k[1] * speed) * (ahead >= 0 ? 0.8 + 0.2 * ahead : 0.8 + 0.02 * ahead); }
export const rolling = (p: Pawn) => p.move.k === 'roll';
/** Neither climbing nor rolling: hands and feet are free for something new. */
export const freeBody = (p: Pawn, b: Body) => b.vault < 0 && p.move.k === 'none';
export function endMove(p: Pawn) { const m = p.move; m.k = 'none'; m.t = m.total = m.rise = 0; }

// ---- roll
const canRoll = (m: Match, p: Pawn, b: Body) => p.state === 'ground' && p.stance !== 'prone' && freeBody(p, b) && (p.grounded || b.coyote > 0) && b.rollRest <= 0 && m.world.waterLevel(p.pos.x, p.pos.z) - p.pos.y < ROLL.water;
/** Rolls the way the stick points, forwards if it is centred. Drops what the hands were doing. */
export function roll(m: Match, p: Pawn, b: Body): boolean {
  if (!canRoll(m, p, b)) {
    if (p.state !== 'ground' || p.stance === 'prone') return false; if (rolling(p) ? p.move.total - p.move.t < ROLL.remember : b.rollRest > 0) b.rollWish = ROLL.remember + ROLL.rest; else if (!p.grounded && b.vault < 0) b.rollWish = ROLL.land; return false;
  }
  const i = p.intent, side = Math.hypot(i.mx, i.mz) > 0.25 ? Math.atan2(-i.mx, i.mz) : 0, o = p.move; cancelHands(m, p); if (p.busy.k === 'melee') p.busy = { k: 'none' };
  o.k = 'roll'; o.t = 0; o.total = ROLL.time; o.yaw = wrapAngle(p.yaw + side); o.rise = 0; b.rollUp = p.stance === 'stand'; b.rollWish = 0; b.meleeWish = 0; b.next = null; b.sprinting = false; b.wish = 0; b.shift = 0; p.stance = 'crouch'; m.at('roll', p); return true;
}
/** Each step on the ground: the pause after a roll, and one that was asked for a little early. */
export function rollRest(m: Match, p: Pawn, b: Body, dt: number) { if (b.rollRest > 0) b.rollRest -= dt; if (b.rollWish > 0) { b.rollWish -= dt; if (canRoll(m, p, b)) roll(m, p, b); } }
/** Speed along the roll: off at once, soft towards the end. The whole comes to ROLL.far metres. */
export const rollSpeed = (t: number) => { const u = clamp(t / ROLL.time, 0, 1); return ROLL.far / (ROLL.time * 0.75) * (1 - 0.75 * u * u); };
/** Which way the body faces in a roll: where it goes, or away from there when rolling backwards. */
export const rollFacing = (p: Pawn) => { const o = p.move; return Math.abs(wrapAngle(o.yaw - p.yaw)) > ROLL.backwards ? wrapAngle(o.yaw + Math.PI) : o.yaw; };
/** Called after a step of rolling has moved them. Returns what was asked for near the end, to be answered now. */
export function rollOn(m: Match, p: Pawn, b: Body, dt: number): Action | null {
  const o = p.move; o.t += dt; if (o.t < o.total - 1e-9) return null; endMove(p); b.rollRest = ROLL.rest;
  if (b.rollUp) { const q = m.moved; m.world.move(p.pos.x, p.pos.y, p.pos.z, 0, HEIGHT.stand - HEIGHT.crouch, 0, RADIUS, HEIGHT.crouch, q); if (!q.hitHead) p.stance = 'stand'; }
  const a = b.next; b.next = null; return a;
}

// ---- melee
const e = v3(), d = v3(), t = v3(), hit: RayHit = { t: 0, x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0, surface: 'grass', what: 'ground' }, AT = { sight: false };
export const found = { who: -1, part: 'body' as HitPart, x: 0, y: 0, z: 0, d: 0 };
/** Who a blow would land on right now, within `reach` metres of the eyes, into `found`. Nobody behind a wall or a closed door. */
export function strikeAt(m: Match, p: Pawn, reach: number): boolean {
  found.who = -1; let best = Infinity; eyeOf(p, e); aimDir(p, d);
  for (let i = 0; i < m.pawns.length; i++) {
    const q = m.pawns[i]; if (q === p || q.state === 'dead' || q.state === 'plane' || q.team === p.team) continue;
    const dx = q.pos.x - p.pos.x, dz = q.pos.z - p.pos.z; if (dx * dx + dz * dz > (reach + 1.3) * (reach + 1.3) || Math.abs(q.pos.y - p.pos.y) > 2.2) continue;
    // what the eyes point at, or else the middle of anyone inside the cone
    let dist = rayPawn(q, e.x, e.y, e.z, d.x, d.y, d.z), part = lastPart(), score = dist;
    if (dist <= reach) { t.x = e.x + d.x * dist; t.y = e.y + d.y * dist; t.z = e.z + d.z * dist; }
    else {
      part = 'body'; partPoint(q, 'body', t); const x = t.x - e.x, y = t.y - e.y, z = t.z - e.z, l = Math.hypot(x, y, z) || 1e-6, flat = Math.hypot(x, z); dist = Math.max(0, l - MELEE.girth);
      const off = flat < 0.35 ? 0 : Math.abs(wrapAngle(Math.atan2(-x, -z) - p.yaw - p.kickYaw)), rise = Math.abs(Math.atan2(y, flat) - p.pitch); if (dist > reach || off > MELEE.cone || rise > MELEE.rise) continue;
      const k = dist / l; t.x = e.x + x * k; t.y = e.y + y * k; t.z = e.z + z * k; score = dist + 1 + off;
    }
    if (score >= best || !m.world.clear(e, t)) continue; best = score; found.who = i; found.part = part; found.x = t.x; found.y = t.y; found.z = t.z; found.d = dist;
  }
  return found.who >= 0;
}
/** Starts a blow. It lands MELEE.contact seconds later. */
export function melee(m: Match, p: Pawn, b: Body): boolean {
  const k = p.busy.k; if (p.state !== 'ground' || p.stance === 'prone' || !freeBody(p, b) || k === 'throw') return false;
  if (k === 'melee') { if (p.busy.total - p.busy.t < MELEE.remember) b.meleeWish = MELEE.remember; return false; }
  p.busy = { k: 'melee', t: 0, total: MELEE.time }; b.struck = false; b.meleeWish = 0; b.sprinting = false; b.pulled = false; b.foe = strikeAt(m, p, MELEE.reach + MELEE.step) ? found.who : -1; m.at('swing', p); return true;
}
/** The small step in towards the target: m/s to add while the blow is on its way. */
export function lunge(m: Match, p: Pawn, b: Body, o: { x: number; z: number }) {
  o.x = o.z = 0; const y = p.busy; if (y.k !== 'melee' || b.struck || b.foe < 0) return; const q = m.pawns[b.foe]; if (q.state === 'dead') return;
  const x = q.pos.x - p.pos.x, z = q.pos.z - p.pos.z, l = Math.hypot(x, z), gap = l - MELEE.close; if (gap <= 0) return; const v = Math.min(MELEE.lunge, gap / Math.max(0.05, MELEE.contact - y.t)); o.x = x / l * v; o.z = z / l * v;
}
/** The blow lands once, at the moment of contact. */
export function stepMelee(m: Match, p: Pawn, b: Body) {
  const y = p.busy; if (y.k !== 'melee' || b.struck || y.t < MELEE.contact) return; b.struck = true;
  if (strikeAt(m, p, MELEE.reach)) {
    const q = m.pawns[found.who], part = found.part; t.x = found.x; t.y = found.y; t.z = found.z; m.emit({ k: 'melee', who: p.id, on: 'person', surface: 'dirt', x: t.x, y: t.y, z: t.z });
    hurt(m, q, (weaponOf(p) ? MELEE.gun : MELEE.fist) * (part === 'head' ? MELEE.head : part === 'limb' ? MELEE.limb : 1), p.id, 'melee', part, 'half', t); return;
  }
  eyeOf(p, e); aimDir(p, d); if (m.world.raycast(e, d, MELEE.reach, hit, AT)) { m.emit({ k: 'melee', who: p.id, on: 'wall', surface: hit.surface, x: hit.x, y: hit.y, z: hit.z }); return; }
  m.emit({ k: 'melee', who: p.id, on: 'air', surface: 'dirt', x: e.x + d.x * MELEE.reach, y: e.y + d.y * MELEE.reach, z: e.z + d.z * MELEE.reach });
}
