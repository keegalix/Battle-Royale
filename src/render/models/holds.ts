// What the hands do with a weapon: how it is gripped, and the choreography of reloading, working the bolt, drawing, throwing and healing.
// The same moves serve first person and everybody else. Everything is in the space of the weapon (see weapons.ts).
import { WEAPON_SHAPE, type WeaponShape } from './weapons.ts';
import type { AttachmentId, WeaponId } from '../../shared/items.ts';
import type { Pawn } from '../../shared/types.ts';
import { clamp, smooth } from '../../shared/math.ts';
import { mixTurn } from '../motion/turns.ts';

/** Rotation of a hand, row by row. A hand points along -y, its thumb is at -z, and the palm faces -x on the right hand, +x on the left. */
export type Rot = readonly number[];
/** side 1 right, -1 left. dir: where the fingers point, palm: where the palm faces */
export function handRot(side: 1 | -1, dir: readonly number[], palm: readonly number[]): Rot {
  const l = Math.hypot(dir[0], dir[1], dir[2]), y = [-dir[0] / l, -dir[1] / l, -dir[2] / l]; let x = [-side * palm[0], -side * palm[1], -side * palm[2]]; const d = x[0] * y[0] + x[1] * y[1] + x[2] * y[2]; x = [x[0] - d * y[0], x[1] - d * y[1], x[2] - d * y[2]]; const m = Math.hypot(x[0], x[1], x[2]); x = [x[0] / m, x[1] / m, x[2] / m];
  const z = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]]; return [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]];
}
export const GRIP_R = handRot(1, [0, -0.28, -0.95], [-1, 0, 0]), BOLT_R = handRot(1, [-0.35, -0.1, -0.9], [-0.5, -0.8, 0]);
export const FORE_L = handRot(-1, [0.5, 0.12, -0.86], [0.12, 1, 0]), POST_L = handRot(-1, [0.12, -0.05, -0.98], [1, 0, 0.1]), WRAP_L = handRot(-1, [0.42, -0.42, -0.8], [0.9, 0.1, 0.42]), MAG_L = handRot(-1, [0.2, 0.35, -0.9], [0.95, 0.25, 0.1]), OVER_L = handRot(-1, [0.75, -0.25, -0.6], [0.2, -0.95, 0]);
/** the hollow of the hand that holds something: [across the palm, along the fingers] from the wrist */
export const HOLLOW: readonly [number, number] = [0.032, 0.078];

/** One moment of a move. Offsets are added to the pose the weapon is in anyway. */
export interface Move {
  x: number; y: number; z: number; pitch: number; yaw: number; roll: number;
  /** left hand: 0 on the front end .. 1 at (lx, ly, lz) with rotation lr */ l: number; lx: number; ly: number; lz: number; lr: Rot;
  /** right hand, the same way */ r: number; rx: number; ry: number; rz: number; rr: Rot;
  /** magazine: shown, and moved from its place */ mag: boolean; mx: number; my: number; mz: number; mroll: number;
  /** a shell or round in the left hand */ round: boolean;
  /** moving part, 0..1 */ act: number; /** revolver cylinder swung out, 0..1 */ open: number; /** turn of a bolt handle, radians */ lift: number;
}
export const newMove = (): Move => ({ x: 0, y: 0, z: 0, pitch: 0, yaw: 0, roll: 0, l: 0, lx: 0, ly: 0, lz: 0, lr: FORE_L, r: 0, rx: 0, ry: 0, rz: 0, rr: GRIP_R, mag: true, mx: 0, my: 0, mz: 0, mroll: 0, round: false, act: 0, open: 0, lift: 0 });
const MIX = new Array<number>(9).fill(0);
const POUCH = [-0.13, -0.34, 0.12] as const;   // the belt, seen from a raised weapon
const bump = (a: number, b: number, c: number, d: number, t: number) => smooth(a, b, t) * (1 - smooth(c, d, t));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
function still(m: Move) { m.x = m.y = m.z = m.pitch = m.yaw = m.roll = m.l = m.r = m.mx = m.my = m.mz = m.mroll = m.act = m.open = m.lift = 0; m.mag = true; m.round = false; m.lr = FORE_L; m.rr = GRIP_R; }

function reloadMag(s: WeaponShape, t: number, m: Move) {
  const pistol = s.hold === 'pistol', tilt = bump(0.02, 0.16, 0.86, 1, t); m.roll = tilt * (pistol ? 0.35 : 0.42); m.pitch = tilt * (pistol ? 0.35 : 0.2); m.yaw = tilt * 0.12; m.y = tilt * (pistol ? 0.02 : 0.015); m.z = tilt * 0.03;
  const [gx, gy, gz] = s.mag, [ox, oy, oz] = s.magOut, out = 0.2;
  m.l = bump(0.04, 0.17, 0.89, 0.99, t); m.lr = MAG_L;
  if (t < 0.36) { const k = smooth(0.2, 0.34, t); m.mx = ox * out * k; m.my = oy * out * k; m.mz = oz * out * k; m.mroll = k * 0.25; m.lx = gx + m.mx; m.ly = gy + m.my; m.lz = gz + m.mz; }
  else if (t < 0.48) { const k = smooth(0.36, 0.45, t); m.mag = false; m.lx = mix(gx + ox * out, POUCH[0], k); m.ly = mix(gy + oy * out, POUCH[1], k); m.lz = mix(gz + oz * out, POUCH[2], k); }
  else if (t < 0.76) { // from the belt to just below the well, then home with a slap
    const k = smooth(0.48, 0.62, t), h = smooth(0.62, 0.69, t), d = 0.11 * (1 - h), sx = ox * d, sy = oy * d, sz = oz * d, px = POUCH[0] - gx, py = POUCH[1] - gy, pz = POUCH[2] - gz; m.mx = mix(px, sx, k); m.my = mix(py, sy, k); m.mz = mix(pz, sz, k); m.mroll = 0.3 * (1 - k); m.lx = gx + m.mx; m.ly = gy + m.my; m.lz = gz + m.mz; m.y += 0.014 * bump(0.66, 0.69, 0.7, 0.76, t);
  } else { const k = smooth(0.75, 0.81, t), [hx, hy, hz] = s.handle, a = bump(0.81, 0.86, 0.875, 0.9, t); m.act = a; const pull = a * s.travel; m.lx = mix(gx, hx - 0.012, k); m.ly = mix(gy, hy + 0.012, k); m.lz = mix(gz, hz + pull, k); m.lr = mixTurn(MAG_L, OVER_L, k, MIX); m.z += a * 0.012; }
}
function reloadShells(s: WeaponShape, t: number, total: number, m: Move) {
  const n = Math.max(1, Math.round(total / 0.55)), whole = n > 1 ? bump(0, 0.1, 0.92, 1, t) : 1, u = t >= 1 ? 1 : (t * n) % 1; m.roll = whole * 0.55; m.pitch = whole * 0.22; m.y = whole * 0.02; m.z = whole * 0.03; const [gx, gy, gz] = s.mag, k = u < 0.6 ? smooth(0, 0.56, u) : 1 - smooth(0.62, 1, u), push = bump(0.48, 0.58, 0.6, 0.74, u);
  m.l = n > 1 ? bump(0, 0.08, 0.93, 1, t) : 1; m.lr = MAG_L; m.lx = mix(POUCH[0], gx - 0.01, k); m.ly = mix(POUCH[1], gy - 0.028, k); m.lz = mix(POUCH[2], gz + 0.02 - push * 0.03, k); m.round = u > 0.06 && u < 0.62; m.y += push * 0.006;
}
function reloadCylinder(s: WeaponShape, t: number, m: Move) {
  const tilt = bump(0, 0.14, 0.88, 1, t); m.open = bump(0.1, 0.2, 0.82, 0.9, t); m.roll = tilt * 0.35 - bump(0.2, 0.26, 0.32, 0.4, t) * 0.25; m.pitch = tilt * 0.3 + bump(0.2, 0.26, 0.32, 0.4, t) * 0.75; m.y = tilt * 0.03; m.z = tilt * 0.05; const [gx, gy, gz] = s.mag; m.l = bump(0.02, 0.12, 0.92, 1, t); m.lr = MAG_L;
  if (t < 0.4 || t > 0.8) { m.lx = gx - 0.02; m.ly = gy - 0.02; m.lz = gz; return; } const u = ((t - 0.4) / 0.4 * 3) % 1, k = u < 0.6 ? smooth(0, 0.5, u) : 1 - smooth(0.75, 1, u); m.lx = mix(POUCH[0], gx - 0.03, k); m.ly = mix(POUCH[1], gy - 0.005, k); m.lz = mix(POUCH[2], gz + 0.06, k); m.round = u > 0.06 && u < 0.62;
}
/** The blow: back a little, then the butt of a long gun goes forward with the muzzle up, or a pistol comes down like a hammer. It lands a third of the way through. Seconds before `busy` are taken off by `back` in moveOf. */
function strike(s: WeaponShape, t: number, m: Move) {
  const w = bump(0, 0.17, 0.2, 0.33, t), k = bump(0.17, 0.335, 0.42, 0.98, t); if (s.hold === 'long') { m.x = 0.03 * w - 0.05 * k; m.y = 0.03 * w + 0.12 * k; m.z = 0.07 * w - 0.2 * k; m.pitch = 0.35 * w + 1.12 * k; m.yaw = -0.25 * w + 0.75 * k; m.roll = -0.15 * w + 0.55 * k; }
  else { m.x = 0.03 * w - 0.05 * k; m.y = 0.13 * w + 0.03 * k; m.z = 0.1 * w - 0.15 * k; m.pitch = 0.75 * w - 0.25 * k; m.roll = 0.2 * w + 0.35 * k; }
}
/** Fills in what the hands and the weapon do for the pawn's `busy`. since: seconds since the last shot. Returns false when the weapon is out of the way (healing, throwing). */
export function moveOf(id: WeaponId, busy: Pawn['busy'], since: number, m: Move, back = 0): boolean {
  still(m); const s = WEAPON_SHAPE[id]; const t = busy.k === 'none' ? 0 : clamp((busy.t - back) / Math.max(0.05, busy.total), 0, 1);
  if (busy.k === 'heal' || busy.k === 'throw') return false;
  if (busy.k === 'reload') { if (s.feed === 'mag') reloadMag(s, t, m); else if (s.feed === 'shells') reloadShells(s, t, busy.total, m); else reloadCylinder(s, t, m); return true; }
  if (busy.k === 'melee') { strike(s, t, m); return true; }
  if (busy.k === 'draw') { const k = 1 - smooth(0, 0.85, t); m.y = -0.3 * k; m.pitch = -0.9 * k; m.roll = 0.5 * k; m.z = 0.08 * k; m.act = s.act === 'slide' || s.act === 'pump' ? bump(0.6, 0.72, 0.76, 0.86, t) * 0.9 : 0; return true; }
  if (busy.k === 'bolt') {
    if (s.act === 'pump') { m.act = bump(0.12, 0.42, 0.5, 0.82, t); m.pitch = 0.06 * bump(0.05, 0.3, 0.6, 0.95, t); m.z = 0.02 * m.act; }
    else { const [hx, hy, hz] = s.handle; m.act = bump(0.26, 0.46, 0.54, 0.76, t); m.r = bump(0.02, 0.2, 0.82, 0.98, t); m.lift = 0.85 * bump(0.16, 0.27, 0.75, 0.84, t); { const c = Math.cos(m.lift), q = Math.sin(m.lift), dy = hy - s.muzzle[1]; m.rx = hx * c - dy * q; m.ry = s.muzzle[1] + hx * q + dy * c; } m.rz = hz + m.act * s.travel; m.rr = BOLT_R; m.roll = -0.14 * m.r; m.pitch = 0.05 * m.r; m.z = 0.015 * m.act; }
    return true;
  }
  // firing: the slide or bolt snaps back and returns
  if (since < 0.14 && s.act !== 'bolt' && s.act !== 'pump') m.act = s.act === 'spin' ? smooth(0, 0.12, since) : since < 0.03 ? since / 0.03 : 1 - smooth(0.03, 0.1, since); return true;
}
/** where the left hand rests on this weapon: point (middle of the palm) and rotation */
export function restL(id: WeaponId, grip: AttachmentId | undefined, act: number, o: { x: number; y: number; z: number; r: Rot }) { const s = WEAPON_SHAPE[id]; if (s.hold === 'pistol') { o.x = s.fore[0]; o.y = s.fore[1]; o.z = s.fore[2]; o.r = WRAP_L; } else if (grip) { o.x = 0; o.y = s.under[0] - 0.045; o.z = s.under[1]; o.r = POST_L; } else { o.x = s.fore[0]; o.y = s.fore[1] - 0.004; o.z = s.fore[2] + (s.act === 'pump' ? act * s.travel : 0); o.r = FORE_L; } return o; }
/** middle of the trigger hand on the grip */
export const HOLD_R = [0, -0.034, 0.02] as const;
/** how hard it kicks in the hands, 1 for a rifle */
export const KICK: Record<WeaponId, number> = { kestrel: 0.9, bulldog: 2, wasp: 0.55, hornet: 0.55, marsh: 2.2, drake: 1.5, falcon: 0.8, sable: 1.1, heron: 1.1, osprey: 1.5, goshawk: 2.4, condor: 3 };
/** 1 just after a shot, dying away: how far the weapon is pushed back */
export const kickAt = (since: number) => since < 0 ? 0 : since < 0.025 ? since / 0.025 : Math.exp(-(since - 0.025) * 15);
