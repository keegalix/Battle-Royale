// The shape of people for bullets: a ball for the head, capsules for body and legs. The models should fill these.
import { v3, type Vec3 } from '../shared/math.ts';
import type { HitPart, Pawn, RayHit } from '../shared/types.ts';
import { aimDir, eyeOf } from './body.ts';
import type { Match } from './match.ts';
import { rayHit } from './vehicleHits.ts';
/** part, then two ends as [forward, up] from pos along the way the body faces, then the radius. */
export type Part = readonly [HitPart, number, number, number, number, number];
export const SHAPES: Record<'stand' | 'crouch' | 'prone' | 'swim' | 'fall' | 'sit' | 'roll', readonly Part[]> = {
  stand: [['head', 0.02, 1.63, 0.02, 1.68, 0.145], ['body', 0, 0.98, 0, 1.36, 0.235], ['limb', 0, 0.14, 0, 0.82, 0.17]],
  crouch: [['head', 0.12, 1.08, 0.12, 1.12, 0.145], ['body', 0, 0.5, 0.06, 0.84, 0.24], ['limb', -0.12, 0.17, 0.3, 0.38, 0.17]],
  prone: [['head', 0.5, 0.32, 0.5, 0.34, 0.14], ['body', 0.14, 0.21, -0.34, 0.19, 0.19], ['limb', -0.42, 0.14, -1.05, 0.12, 0.15]],
  swim: [['head', 0.36, 0.36, 0.36, 0.38, 0.14], ['body', 0.02, 0.22, -0.42, 0.18, 0.21], ['limb', -0.55, 0.12, -1.15, 0.05, 0.15]],
  fall: [['head', 0.55, 0.95, 0.55, 0.97, 0.15], ['body', 0.3, 0.9, -0.25, 0.9, 0.24], ['limb', -0.4, 0.92, -1, 1, 0.18]],
  sit: [['head', -0.05, 1.2, -0.05, 1.24, 0.15], ['body', -0.08, 0.55, -0.08, 0.95, 0.24]],
  roll: [['head', 0.06, 0.6, 0.06, 0.64, 0.14], ['body', 0, 0.36, 0, 0.5, 0.27], ['limb', 0.16, 0.24, 0.2, 0.3, 0.17]],
};
export const shapeOf = (p: Pawn) => SHAPES[p.state === 'swim' ? 'swim' : p.state === 'freefall' ? 'fall' : p.state === 'vehicle' ? 'sit' : p.state === 'chute' ? 'stand' : p.move.k === 'roll' ? 'roll' : p.stance];
const REACH = 1.5;   // everything of someone is within this of the middle of the body

/** Distance along a ray to a capsule, or Infinity. */
function capsule(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, ax: number, ay: number, az: number, bx: number, by: number, bz: number, r: number): number {
  const bax = bx - ax, bay = by - ay, baz = bz - az, oax = ox - ax, oay = oy - ay, oaz = oz - az, baba = bax * bax + bay * bay + baz * baz, bard = bax * dx + bay * dy + baz * dz, baoa = bax * oax + bay * oay + baz * oaz, rdoa = dx * oax + dy * oay + dz * oaz, oaoa = oax * oax + oay * oay + oaz * oaz;
  const a = baba - bard * bard; let b = baba * rdoa - baoa * bard, c = baba * oaoa - baoa * baoa - r * r * baba, h = b * b - a * c;
  if (a > 1e-9) { if (h < 0) return Infinity; const t = (-b - Math.sqrt(h)) / a, y = baoa + t * bard; if (y > 0 && y < baba) return t >= 0 ? t : c < 0 ? 0 : Infinity; }
  // the round ends: both are tried and the nearer one wins
  let best = Infinity;
  for (let e = 0; e < 2; e++) { const cx = e ? ox - bx : oax, cy = e ? oy - by : oay, cz = e ? oz - bz : oaz; b = dx * cx + dy * cy + dz * cz; c = cx * cx + cy * cy + cz * cz - r * r; h = b * b - c; if (h > 0) { const t = -b - Math.sqrt(h); if (t >= 0) { if (t < best) best = t; } else if (c < 0) best = 0; } }
  return best;
}
let part: HitPart = 'body';
/** Where a ray meets one person, or Infinity. The part is in lastPart(). */
export function rayPawn(p: Pawn, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number): number {
  const fx = -Math.sin(p.body), fz = -Math.cos(p.body), l = shapeOf(p); let best = Infinity;
  for (let i = 0; i < l.length; i++) { const s = l[i], t = capsule(ox, oy, oz, dx, dy, dz, p.pos.x + fx * s[1], p.pos.y + s[2], p.pos.z + fz * s[1], p.pos.x + fx * s[3], p.pos.y + s[4], p.pos.z + fz * s[3], s[5]); if (t < best) { best = t; part = s[0]; } }
  return best;
}
export const lastPart = () => part;
export const swept = { who: -1, t: Infinity, part: 'body' as HitPart };
/** The first person along a ray within `max` metres, into `swept`. */
export function sweepPawns(m: Match, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number, skip: number): boolean {
  swept.who = -1; swept.t = max;
  for (let i = 0; i < m.pawns.length; i++) {
    const p = m.pawns[i]; if (i === skip || p.state === 'dead' || p.state === 'plane') continue;
    const rx = p.pos.x - ox, ry = p.pos.y + 0.85 - oy, rz = p.pos.z - oz; let t = rx * dx + ry * dy + rz * dz; if (t < -REACH || t > swept.t + REACH) continue; t = t < 0 ? 0 : t > max ? max : t;
    const ex = rx - dx * t, ey = ry - dy * t, ez = rz - dz * t; if (ex * ex + ey * ey + ez * ez > REACH * REACH) continue;
    const h = rayPawn(p, ox, oy, oz, dx, dy, dz); if (h < swept.t) { swept.t = h; swept.who = i; swept.part = part; }
  }
  return swept.who >= 0;
}

const e = v3(), d = v3(), rh: RayHit = { t: 0, x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0, surface: 'grass', what: 'ground' };
/** The point a shot fired right now would reach (no spread, no drop), into `out`. Returns the id of the person there or -1.
 *  Third person: keep the camera over the shoulder but turn it to look at this point (ease the distance). The crosshair in the middle of the screen is then always true. */
export function aimPoint(m: Match, p: Pawn, out: Vec3, max = 400): number {
  eyeOf(p, e); aimDir(p, d); let t = max; if (m.world.raycast(e, d, max, rh, SIGHT)) t = rh.t; const who = sweepPawns(m, e.x, e.y, e.z, d.x, d.y, d.z, t, p.id) ? swept.who : -1; if (who >= 0) t = swept.t; const car = rayHit(m, e.x, e.y, e.z, d.x, d.y, d.z, t); if (car < t) t = car;
  out.x = e.x + d.x * t; out.y = e.y + d.y * t; out.z = e.z + d.z * t; return car <= t ? -1 : who;
}
const SIGHT = { sight: true };
/** The other way round: which yaw and pitch make the shot land on what a camera at `from` sees along `dir`. */
export function aimAngles(m: Match, p: Pawn, from: Vec3, dir: Vec3, out: { yaw: number; pitch: number }, max = 400) {
  let t = max; if (m.world.raycast(from, dir, max, rh, SIGHT)) t = rh.t; if (sweepPawns(m, from.x, from.y, from.z, dir.x, dir.y, dir.z, t, p.id)) t = swept.t; t = Math.min(t, rayHit(m, from.x, from.y, from.z, dir.x, dir.y, dir.z, t)); eyeOf(p, e);
  const x = from.x + dir.x * t - e.x, y = from.y + dir.y * t - e.y, z = from.z + dir.z * t - e.z; out.yaw = Math.atan2(-x, -z); out.pitch = Math.atan2(y, Math.hypot(x, z)); return out;
}
/** Middle of a part of someone, to aim at. */
export function partPoint(p: Pawn, which: HitPart, out: Vec3): Vec3 { const l = shapeOf(p); let s = l[0]; for (const q of l) if (q[0] === which) { s = q; break; } const f = (s[1] + s[3]) / 2; out.x = p.pos.x - Math.sin(p.body) * f; out.y = p.pos.y + (s[2] + s[4]) / 2; out.z = p.pos.z - Math.cos(p.body) * f; return out; }
