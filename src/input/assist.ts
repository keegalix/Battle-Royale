// Help for a thumb: the view slows down over an enemy in plain sight and follows a little of their movement. It never moves the view by itself
// while the player does nothing, never jumps, and knows nothing the player cannot see. The mouse gets none of it.
import { clamp, dist3, v3, wrapAngle, type Vec3 } from '../shared/math.ts';
import type { MatchState, Pawn } from '../shared/types.ts';
import { eyeOf, weaponOf } from '../sim/body.ts';
import { partPoint } from '../sim/hitbox.ts';
import { tuned } from '../sim/weaponStats.ts';

export const ASSIST = {
  slow: 0.55,          // share of the turning speed taken away right on top of someone, at full strength
  follow: 0.55,        // share of a target's sideways movement across the view that is made up for
  pull: 0.35,          // rad/s towards the target at the very most
  cone: 0.075,         // rad around the target in which any of it happens, added to their size
  size: 0.42,          // metres either side of the middle that count as being on them
  range: 1.1,          // times the distance at which the weapon has lost its punch
  most: 220,           // metres, never further than this
  cover: 0.55,         // bushes and grass in the way: from here on they are hidden
  look: 3,             // people checked for a clear line in one frame
} as const;
export interface Assist { target: number; /** multiply the stick by this */ slow: number; yaw: number; pitch: number }
export const newAssist = (): Assist => ({ target: -1, slow: 1, yaw: 0, pitch: 0 });
const e = v3(), t = v3(), h = v3(), near: Pawn[] = [], memo = { id: -1, yaw: 0, pitch: 0 };

/** Does this line pass through a cloud of smoke? */
export function smoky(m: MatchState, a: Vec3, b: Vec3): boolean {
  for (let i = 0; i < m.smokes.length; i++) { const s = m.smokes[i], dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, l = dx * dx + dy * dy + dz * dz || 1, k = clamp(((s.x - a.x) * dx + (s.y - a.y) * dy + (s.z - a.z) * dz) / l, 0, 1), px = a.x + dx * k - s.x, py = a.y + dy * k - s.y, pz = a.z + dz * k - s.z; if (px * px + py * py + pz * pz < s.r * s.r * 0.8) return true; } return false;
}
export const inSight = (m: MatchState, a: Vec3, b: Vec3) => m.world.clear(a, b) && !smoky(m, a, b) && m.world.cover(a, b) < ASSIST.cover;

/** yaw and pitch are what to add to the view this frame. `busy`: the player is moving, aiming or turning, 0..1. */
export function assist(m: MatchState, me: Pawn, yaw: number, pitch: number, strength: number, busy: number, zoom: number, dt: number, o: Assist): Assist {
  o.slow = 1; o.yaw = o.pitch = 0; const w = weaponOf(me), was = memo.id; o.target = -1; memo.id = -1; if (!w || strength <= 0 || me.state !== 'ground' || dt <= 0) return o;
  const g = tuned(w), reach = Math.min(ASSIST.most, g.far * ASSIST.range), cone = ASSIST.cone / Math.max(1, zoom * 0.8); eyeOf(me, e); m.pawnsNear(me.pos.x, me.pos.z, reach, near);
  let best = 1, id = -1, by = 0, bp = 0, bs = 0;
  for (let look = 0; look < ASSIST.look; look++) {
    // the nearest to the crosshair that has not been ruled out yet
    let k = -1; best = 1; for (let i = 0; i < near.length; i++) { const p = near[i]; if (!p || p === me || p.team === me.team || p.state === 'dead') continue; partPoint(p, 'body', t); const d = dist3(e, t), dy = wrapAngle(Math.atan2(-(t.x - e.x), -(t.z - e.z)) - yaw); if (d < 1 || d > reach || Math.abs(dy) > 0.5) continue; const dp = Math.atan2(t.y - e.y, Math.hypot(t.x - e.x, t.z - e.z)) - pitch, size = ASSIST.size / d, off = Math.max(0, Math.hypot(dy, dp * 0.7) - size) / cone; if (off < best) { best = off; k = i; id = p.id; by = dy; bp = dp; bs = size; } }
    if (k < 0) return o; const p = near[k]; partPoint(p, 'body', t); partPoint(p, 'head', h); if (inSight(m, e, t) || inSight(m, e, h)) break; near[k] = undefined as unknown as Pawn; id = -1;
  }
  if (id < 0) return o; o.target = id; const s = strength * (1 - best) * (zoom > 3 ? 0.6 : 1); o.slow = 1 - ASSIST.slow * s;
  // what the target did across the view since the last frame, the player's own turning left out
  const at = yaw + by, up = pitch + bp; if (was === id && busy > 0) { const dy = clamp(wrapAngle(at - memo.yaw), -1.2 * dt, 1.2 * dt), dp = clamp(up - memo.pitch, -0.6 * dt, 0.6 * dt); o.yaw = dy * ASSIST.follow * s * busy; o.pitch = dp * ASSIST.follow * s * busy * 0.6; }
  if (busy > 0) { const far = clamp(Math.abs(by) / Math.max(bs, 1e-3), 0, 1), most = ASSIST.pull * s * busy * dt; o.yaw += clamp(by * 3 * dt, -most, most) * far; const fv = clamp(Math.abs(bp) / Math.max(bs * 1.6, 1e-3), 0, 1); o.pitch += clamp(bp * 2 * dt, -most * 0.5, most * 0.5) * fv; }
  memo.id = id; memo.yaw = at; memo.pitch = up; return o;
}
