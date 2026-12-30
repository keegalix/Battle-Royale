// Whole-body moves as poses: rolling over a shoulder, and climbing over a ledge with a hand on it. They fill the same list of targets as every stance.
import { clamp, lerp, smooth, wrapAngle } from '../../shared/math.ts';
import type { Pawn } from '../../shared/types.ts';
import { ROLL } from '../../sim/balance.ts';
import { DIM } from '../models/people.ts';
import { T, type Around, type Rig } from '../models/pose.ts';
import { bump, ease } from './ease.ts';
const set3 = (o: Float32Array, i: number, x: number, y: number, z: number) => { o[i] = x; o[i + 1] = y; o[i + 2] = z; };
/** how far a move is, 0..1, at the time of this picture */
export const moveTime = (p: Pawn, w: Around) => clamp((p.move.t - w.back) / Math.max(0.1, p.move.total), 0, 1);

/** m, how much higher the hips are than the plain circle says, for sixteen directions of the turning body: so that the back, the shoulders and the shins really touch the ground. Found with test/motionGround.test.ts */
export const LIE = new Float32Array([0.038, -0.093, -0.166, -0.212, -0.249, -0.274, -0.278, -0.159, 0.041, 0.204, 0.296, 0.302, 0.239, 0.214, 0.235, 0.164]);
const lie = (th: number) => { const a = ((th / (2 * Math.PI)) % 1 + 1) % 1 * 16, i = Math.floor(a), t = a - i, p = LIE[(i + 15) % 16], q = LIE[i % 16], r = LIE[(i + 1) % 16], s = LIE[(i + 2) % 16]; return q + 0.5 * t * (r - p + t * (2 * p - 5 * q + 4 * r - s + t * (3 * (q - r) + s - p))); };
/** The whole body turns once about a point low over the ground, knees and head tucked in, weapon held against the chest. It goes over one shoulder: a little askew. */
export function rollPose(r: Rig, p: Pawn, w: Around, o: Float32Array) {
  const u = moveTime(p, w); if (r.key !== 12) r.dir = Math.abs(wrapAngle(p.move.yaw - w.yaw)) > ROLL.backwards ? -1 : 1; const dir = r.dir, k = ease((u - 0.03) / 0.83), th = -2 * Math.PI * k * dir, tuck = bump(0, 0.24, 0.6, 0.98, u), now = wrapAngle(w.body - w.yaw), bd = r.bd = r.key === 12 ? r.bd + wrapAngle(now - r.bd) : now, cb = Math.cos(bd), sb = Math.sin(bd), half = Math.sin(Math.PI * k), c = Math.cos(th), s = Math.sin(th);
  const cy = lerp(0.72, 0.4, tuck), h = 0.17 * tuck, hy = cy - h * c + lie(th) * smooth(0, 0.6, tuck), hz = -h * s; set3(o, T.hip, hz * sb, hy, hz * cb); set3(o, T.hipR, th, bd, half * 0.32); set3(o, T.chest, -0.9 * tuck, -0.4 * half, 0); set3(o, T.head, th - 1.15 * tuck, bd - 0.2 * half, half * 0.3);
  // a point of the turning body, in the space of the person
  const put = (i: number, x: number, y: number, z: number, px: number, py: number, pz: number) => { const Y = y * c - z * s, Q = y * s + z * c; set3(o, i, px + x * cb + Q * sb, py + Y, pz - x * sb + Q * cb); };
  const down = smooth(0.62, 0.9, u) + 1 - smooth(0, dir < 0 ? 0.3 : 0.34, u);
  for (let i = 0; i < 2; i++) {
    const q = i ? -1 : 1, f = i ? T.ftL : T.ftR, z = i ? -0.2 : 0.2; put(f, q * 0.1, -0.2 - 0.3 * (1 - tuck), -0.27 * tuck, o[T.hip], o[T.hip + 1], o[T.hip + 2]); const D = Math.min(1, down); o[f] = lerp(o[f], q * 0.12 * cb + z * sb, D); o[f + 1] = Math.max(DIM.ankle, lerp(o[f + 1], DIM.ankle, D)); o[f + 2] = lerp(o[f + 2], -q * 0.12 * sb + z * cb, D); o[f + 3] = lerp(th - 0.5 * tuck, u > 0.5 ? -2 * Math.PI * dir : 0, D); o[f + 4] = bd;
    put(i ? T.knL : T.knR, q * 0.3, 0.35, -1, 0, 0, 0); put(i ? T.haL : T.haR, q * 0.15, -0.3, -0.3, 0, 0, 0); put(i ? T.elL : T.elR, q, -0.6, 0.15, 0, 0, 0);
  }
  set3(o, T.look, lerp(w.pitch, 0, tuck) + th - 0.62 * tuck, bd * tuck, half * 0.3); set3(o, T.gun, 0.12, -0.24, -0.17); set3(o, T.gunR, 0.42, 0.95, 0.2); o[T.wR] = o[T.wL] = r.armed ? 1 : 0;
}
/** Up and over: the hand goes onto the ledge and stays there, one knee after the other comes up. */
export function vaultPose(r: Rig, p: Pawn, w: Around, o: Float32Array, begun: boolean) {
  const u = moveTime(p, w), m = p.move; if (begun) { const s = Math.sin(m.yaw), c = Math.cos(m.yaw); r.ledge[0] = w.x - s * 0.5; r.ledge[1] = w.y + m.rise * (1 - smooth(0, 0.55, u)) + 0.02; r.ledge[2] = w.z - c * 0.5; }
  const bd = wrapAngle(w.body - w.yaw), cb = Math.cos(bd), sb = Math.sin(bd), mid = bump(0, 0.4, 0.55, 1, u), up = bump(0, 0.36, 0.55, 0.96, u), late = bump(0.14, 0.5, 0.7, 1, u); set3(o, T.hip, 0, lerp(0.88, 0.66, mid), 0.05 * mid); set3(o, T.hipR, -0.55 * mid, bd, 0.12 * mid); set3(o, T.chest, -0.3 * mid, -0.25 * mid, 0); set3(o, T.head, w.pitch * 0.8 + 0.1 * mid, 0, 0);
  for (let i = 0; i < 2; i++) { const q = i ? -1 : 1, f = i ? T.ftL : T.ftR, k = i ? late : up, z = i ? 0.3 * late : -0.24 * up, x = q * 0.13; o[f] = x * cb + z * sb; o[f + 1] = DIM.ankle + 0.36 * k; o[f + 2] = -x * sb + z * cb; o[f + 3] = -0.75 * k; o[f + 4] = bd; set3(o, i ? T.knL : T.knR, q * 0.35 * cb - sb, 0.25, -q * 0.35 * sb - cb); }
  set3(o, T.haR, 0.27, -0.42, -0.2); set3(o, T.haL, -0.27, -0.4, -0.25); set3(o, T.elR, 0.7, -0.5, 0.7); set3(o, T.elL, -0.7, -0.4, 0.7); set3(o, T.look, w.pitch * (1 - mid), 0, 0); set3(o, T.gun, 0.17, -0.24, -0.16); set3(o, T.gunR, 0.55, 0.5, 0.2); o[T.wR] = r.armed ? 1 : 0; o[T.wL] = r.armed ? smooth(0.7, 1, u) : 0;
  r.palm = bump(0, 0.24, 0.5, 0.85, u); r.palms = r.armed ? 1 : 2;
}
