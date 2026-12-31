// Feet that stay where they are put. Each foot is either planted at a point of the world, or on its way to the next one; the body moves over them. When to lift and when to land comes from the stride of the simulation, so a foot lands when its step is heard.
// Standing still they stay planted, and take a small step when the body has turned or moved too far from them.
import { clamp, lerp, smooth, wrapAngle } from '../../shared/math.ts';
import type { Pawn } from '../../shared/types.ts';
import { stepLength } from '../../sim/moves.ts';
import { by, hurry, kick, RUN, st } from './stride.ts';
import { DIM } from '../models/people.ts';
import { bump, near, size } from './ease.ts';
import { T, type Around, type Rig } from '../models/pose.ts';

/** per foot: where it touches the ground, turn and pitch; where the step began; where it goes; how far it is, -1 planted; how fast it was going as the step began; how fast the goal moves; steps per second; 1 when it comes out of the air or another pose, so there is less to lift; how much of the heel's throw this step has time for */
const X = 0, Y = 1, Z = 2, YAW = 3, PITCH = 4, FX = 5, FY = 6, FZ = 7, FYAW = 8, TX = 9, TY = 10, TZ = 11, U = 12, VX = 13, VY = 14, VZ = 15, WX = 16, WY = 17, WZ = 18, RATE = 19, SOFT = 20, FLING = 21; export const FOOT = 22;
/** Phase of the walk: 0 as the right foot lands, 0.5 as the left one does. Taken from the simulation, a little back in time for pictures between two steps. */
export function phaseOf(r: Rig, p: Pawn, w: Around) { const v = size(p.vel.x, p.vel.z), s = ((p.foot || 0) + (p.stride || 0)) / 2, bd = w.body - w.yaw, ahead = -r.dirZ * Math.cos(bd) - r.dirX * Math.sin(bd), h = p.state === 'swim' ? 1.8 : stepLength(p.stance, v, ahead), q = s - (v > 0.12 ? w.back * v / h / 2 : 0); return q - Math.floor(q); }

/** puts a foot down at a point of the ground: it rolls over its ball when the toes point down, over its heel when they point up */
export function plant(o: Float32Array, i: number, x: number, y: number, z: number, pitch: number, yaw: number) {
  const b = pitch < 0 ? DIM.ball : -0.055, c = Math.cos(pitch), s = Math.sin(pitch), fwd = b * (1 - c) + DIM.ankle * -s;
  o[i] = x - Math.sin(yaw) * fwd; o[i + 1] = y + DIM.ankle * c - b * s; o[i + 2] = z - Math.cos(yaw) * fwd; o[i + 3] = pitch; o[i + 4] = yaw;
}
/** the ground under a foot, up to a high step from where the slope or the stairs lead */
const floorAt = (w: Around, r: Rig, x: number, z: number) => { if (!w.ground) return w.y; const v = Math.max(1, r.speed), to = clamp(r.slope / v, -0.9, 0.9) * ((x - w.x) * r.vx + (z - w.z) * r.vz) / v + w.y + clamp(r.offY, -0.2, 0.2), y = w.ground(x, Math.max(to, w.y) + 0.42, z); return y > Math.min(to, w.y) - 0.5 && y < Math.max(to, w.y) + 0.45 ? y : to; };
/** moves one value of a foot after its goal, without jerks */
function follow(f: Float64Array, i: number, v: number, to: number, k: number, dt: number) { const e = Math.exp(-k * dt), d = f[i] - to, c = f[v] + k * d; f[i] = to + (d + c * dt) * e; f[v] = (f[v] - k * c * dt) * e; }

/** Keeps a leg from being flung out: how far a foot may be to the side of its hip for each metre that it is below it. Nothing happens to an ordinary stride; beyond it gives way softly. weight: 0 while the legs come out of another pose. least: m, a foot nearer below the hip than this counts as this far, more on stairs, where the knee comes up high */
export function tame(P: Float32Array, f: number, hx: number, hy: number, hz: number, weight: number, least: number) {
  const x = P[f] - hx, z = P[f + 2] - hz, side = size(x, z), down = Math.max(least, hy - P[f + 1]), low = clamp((0.58 - hy) / 0.12, 0, 1), a = lerp(1.22, 1.9, low) * down, b = lerp(1.43, 2.5, low) * down; if (side <= a || weight <= 0) return;
  const k = lerp(1, (a + (b - a) * (1 - Math.exp((a - side) / (b - a)))) / side, weight); P[f] = hx + x * k; P[f + 2] = hz + z * k;
}
/** Feet of someone walking or standing, into the targets. fresh: 2 nothing is known of them, 1 they come from another pose (r.p), 0 they go on. Returns how far the lower and the higher ground is from the origin, in `under`. */
export const under = { low: 0, high: 0, reach: 9 };
export function feet(r: Rig, p: Pawn, w: Around, o: Float32Array, c: number, ready: boolean, fresh: number) {
  const g = st /* see stride.ts, which has to be called first */, f0 = r.feet, v = r.speed, walk = v > 0.15, cy = Math.cos(w.yaw), sy = Math.sin(w.yaw), cb = Math.cos(w.body), sb = Math.sin(w.body), dx = r.dirX * cy + r.dirZ * sy, dz = -r.dirX * sy + r.dirZ * cy, kd = Math.min(1, size(r.vx, r.vz) / 1.3), fast = g.w1 + g.w2, front = by(RUN.front) * g.A, lat = lerp(0.105, by(RUN.apart), smooth(0.1, 1, v)), heel = by(RUN.heel), toe = by(RUN.toe), dph = r.moved, dt = w.dt;
  if (fresh) r.slow = fresh === 1 && r.key === 4 ? 0.5 : 0; else r.slow = Math.max(0, r.slow - dt); r.late = fresh === 1 ? 0.3 : Math.max(0, r.late - dt); let low = 9, high = -9; under.reach = 9;
  for (let i = 0; i < 2; i++) {
    const q = i * FOOT, s = i ? -1 : 1, f = (r.phase + i * 0.5) % 1, k = i ? T.ftL : T.ftR; let rem = f >= g.D ? 1 - f : 0;
    // where it would stand, and where it lands next: under the way the body goes, as far on as that will be by then
    const ix = s * 0.112 * (!c && ready ? 1.25 : 1), iz = c ? (i ? -0.2 : 0.26) : ready ? (i ? -0.12 : 0.13) : s * 0.02, sx = w.x + ix * cb + iz * sb, sz = w.z - ix * sb + iz * cb, u0 = fresh === 1 ? 0 : Math.max(0, f0[q + U]), ahead2 = r.slow > 0 ? v * (1 - u0) * (i ? 0.5 : 0.36) : Math.min(rem, (1 - u0) * (1 - g.D) + 0.03) * g.S /* no further ahead than the step itself has left, also when the walk has just changed */, out = s * (walk ? -0.06 : -0.2), aim = w.body + out, far = front + ahead2, nx = w.x + s * lat * cb + dx * far * kd, nz = w.z - s * lat * sb + dz * far * kd, ip = c && !i ? -0.74 : 0;
    if (fresh) f0[q + FLING] = fresh - 1; if (fresh) f0[q + WX] = f0[q + WY] = f0[q + WZ] = f0[q + RATE] = 0; if (fresh === 2) { f0[q + YAW] = f0[q + FYAW] = aim; f0[q + PITCH] = walk ? 0 : ip; if (!walk || f < g.D) { const a = front - g.A * f / g.D; f0[q + X] = walk ? w.x + s * lat * cb + dx * a : sx; f0[q + Z] = walk ? w.z - s * lat * sb + dz * a : sz; f0[q + Y] = f0[q + TY] = floorAt(w, r, f0[q + X], f0[q + Z]); f0[q + U] = -1; } else { const a = front - g.A - (f - g.D) * g.S; f0[q + FX] = w.x + s * lat * cb + dx * a; f0[q + FZ] = w.z - s * lat * sb + dz * a; f0[q + FY] = floorAt(w, r, f0[q + FX], f0[q + FZ]); f0[q + U] = (f - g.D) / (1 - g.D); f0[q + TX] = nx; f0[q + TZ] = nz; f0[q + TY] = floorAt(w, r, nx, nz); } }
    else if (fresh === 1) { const a = r.p[k], b = r.p[k + 2], pi = wrapAngle(r.p[k + 3]), ya = r.p[k + 4], h = pi < 0 ? DIM.ball : -0.055, C = Math.cos(pi), S = Math.sin(pi), fw = h * (1 - C) + DIM.ankle * -S, lx = a + Math.sin(ya) * fw, lz = b + Math.cos(ya) * fw; f0[q + X] = f0[q + FX] = w.x + lx * cy + lz * sy; f0[q + Z] = f0[q + FZ] = w.z - lx * sy + lz * cy; f0[q + Y] = f0[q + FY] = w.y + r.p[k + 1] - DIM.ankle * C + h * S; f0[q + YAW] = f0[q + FYAW] = ya + w.yaw; f0[q + PITCH] = pi; f0[q + U] = 0; { const a = r.vel[k], b = r.vel[k + 2], d = size(r.vx, r.vz) > 9 ? 0 : 1; f0[q + VX] = clamp((a * cy + b * sy) * d + r.vx, -7, 7); f0[q + VZ] = clamp((-a * sy + b * cy) * d + r.vz, -7, 7); f0[q + VY] = clamp(r.vel[k + 1] + r.fell, -6, 5); f0[q + SOFT] = 1; } f0[q + TX] = walk ? nx : sx; f0[q + TZ] = walk ? nz : sz; f0[q + TY] = floorAt(w, r, f0[q + TX], f0[q + TZ]);
      // out of a roll the feet are on the ground already: whichever the walk wants there stays, so that not both are lifted at once
      if (r.key === 12 && (!walk || f < g.D) && f0[q + Y] - floorAt(w, r, f0[q + X], f0[q + Z]) < 0.04 && size(f0[q + X] - w.x, f0[q + Z] - w.z) < 0.45) { f0[q + U] = -1; f0[q + SOFT] = 0; f0[q + TY] = floorAt(w, r, f0[q + X], f0[q + Z]); } }
    const other = f0[(1 - i) * FOOT + U]; let u = f0[q + U];
    if (u < 0) { // planted: is it time to lift it?
      const ex = f0[q + X] - w.x, ez = f0[q + Z] - w.z, along = ex * dx + ez * dz; let go = false; if (walk) go = f >= g.D && f < 0.97 || along < front - g.A - 0.1 || size(ex, ez) > lerp(0.72, 0.6, fast); else go = other < 0 && (size(f0[q + X] - sx, f0[q + Z] - sz) > (r.still > 0.12 ? 0.075 : 0.2) || Math.abs(wrapAngle(aim - f0[q + YAW])) > 0.42) || size(ex, ez) > 0.6;
      if (go) { u = 0; f0[q + SOFT] = 0; f0[q + FLING] = rem > 0 && dt > 0 ? 1 - smooth(3, 5.5, dph / dt / rem) : 0 /* a hasty little step is not thrown up behind */; f0[q + WX] = f0[q + WY] = f0[q + WZ] = f0[q + RATE] = 0; f0[q + VX] = f0[q + VY] = f0[q + VZ] = 0; f0[q + FX] = f0[q + X]; f0[q + FY] = f0[q + Y]; f0[q + FZ] = f0[q + Z]; f0[q + FYAW] = f0[q + YAW]; f0[q + TX] = walk ? nx : sx; f0[q + TZ] = walk ? nz : sz; f0[q + TY] = floorAt(w, r, f0[q + TX], f0[q + TZ]); }
    }
    let pitch: number;
    if (u >= 0) { // under way: arrives exactly as the phase comes round
      const want = r.slow > 0 ? 1 / (i ? 0.5 : 0.36) : walk ? Math.min(1 / (r.late > 0 ? 0.2 : 0.13), rem > 0 ? (1 - u) * dph / (rem + dph + 1e-6) / Math.max(dt, 1e-4) : 9) : 1 / (c ? 0.3 : 0.25); f0[q + RATE] = f0[q + RATE] ? near(f0[q + RATE], want, 45, dt) : want; u += f0[q + RATE] * dt; if (walk && rem > 0 && rem <= dph && u > 0.9) u = 1;
      follow(f0, q + TX, q + WX, walk ? nx : sx, 34, dt); follow(f0, q + TZ, q + WZ, walk ? nz : sz, 34, dt); const tx = f0[q + TX], tz = f0[q + TZ]; follow(f0, q + TY, q + WY, floorAt(w, r, tx, tz), 30, dt);
      const n = Math.min(1, u), S3 = n * n * (3 - 2 * n), own = f0[q + SOFT] ? 0 : fast * f0[q + FLING], e = own > 0 ? lerp(S3, hurry(n), own) : S3, rise = Math.max(0, f0[q + TY] - f0[q + FY]), soft = f0[q + SOFT] ? Math.max(0, 1 - Math.max(0, f0[q + FY] - f0[q + TY]) / 0.12) : 1, sn = Math.sin(Math.PI * (soft < 1 || f0[q + SOFT] ? n : Math.pow(n, 0.86))), arc = f0[q + SOFT] ? sn * sn * soft : sn; const h = (r.slow > 0 ? (i ? 0.5 : 0.36) : 0.22) * n * (1 - n) * (1 - n); f0[q + X] = lerp(f0[q + FX], tx, e) + f0[q + VX] * h; f0[q + Z] = lerp(f0[q + FZ], tz, e) + f0[q + VZ] * h; f0[q + Y] = lerp(f0[q + FY], f0[q + TY], lerp(e, Math.min(1, n * 1.7), rise > 0.02 ? 0.7 : 0)) + f0[q + VY] * h + (own > 0 ? lerp(arc, kick(n), own) : arc) * (walk ? lerp(0.07, by(RUN.lift), (f0[q + SOFT] ? 1 : f0[q + FLING]) * (1 - 0.6 * smooth(0.06, 0.4, rise))) * (1 - 0.45 * r.sit) : 0.045); if (own > 0) { const top = w.y + clamp(r.offY, -0.3, 0.3) + 0.36, over = f0[q + Y] - top; if (over > 0) f0[q + Y] = top + 0.15 * (1 - Math.exp(over / -0.15)); } /* never folded right up into the hip, as on steep stairs */ if (f0[q + SOFT]) f0[q + Y] = Math.max(f0[q + Y], Math.min(f0[q + FY], f0[q + TY])); { const n0 = u0, s0 = n0 * n0 * (3 - 2 * n0), e0 = own > 0 ? lerp(s0, hurry(n0), own) : s0; f0[q + YAW] += wrapAngle(aim - f0[q + YAW]) * (e >= 1 ? 1 : (e - e0) / Math.max(1e-6, 1 - e0)); } const back = -toe - 0.3 * fast * bump(0, 0.18, 0.25, 0.5, n);
      pitch = walk ? (lerp(back, heel, smooth(0.1, 0.82, n)) + 0.14 * fast * bump(0.6, 0.8, 0.86, 1, n)) * (g.ahead > -0.3 ? 1 : -0.35) : lerp(ip, 0, 0) - 0.25 * arc * (1 - Math.abs(ip)); if (u >= 1) { u = -1; f0[q + WY] = 0; f0[q + TY] = floorAt(w, r, f0[q + X], f0[q + Z]); }
    } else if (walk) { const t = Math.min(1, f / g.D), off = smooth(0.52, 1, t); pitch = (heel * (1 - smooth(0, 0.16, t)) - off * toe) * (g.ahead > -0.3 ? 1 : -0.35) * smooth(0.15, 0.9, v); }
    else pitch = ip;
    if (u < 0) follow(f0, q + Y, q + WY, f0[q + TY], 40, dt);
    f0[q + U] = u; f0[q + PITCH] = fresh === 2 ? pitch : f0[q + PITCH] + clamp((pitch - f0[q + PITCH]) * (1 - Math.exp(-34 * dt)), -19 * dt, 19 * dt);
    const wx = f0[q + X] - w.x, wz = f0[q + Z] - w.z, y = f0[q + Y] - w.y; plant(o, k, wx * cy - wz * sy, y, wx * sy + wz * cy, f0[q + PITCH], wrapAngle(f0[q + YAW] - w.yaw)); const h = u < 0 ? y : f0[q + TY] - w.y - (walk ? clamp(r.slope / Math.max(1, v), -0.9, 0.9) * ahead2 * kd : 0) /* by the time it lands the body has gone down or up the slope as well */; if (h < low) low = h; if (h > high) high = h;
    // the highest the hips may be for this leg to reach
    const hx = o[k] - st.hipX - s * DIM.hip * Math.cos(w.body - w.yaw), hz = o[k + 2] - st.hipZ + s * DIM.hip * Math.sin(w.body - w.yaw), d2 = lerp(0.692, lerp(0.675, 0.688, fast), r.swing) - hx * hx - hz * hz; const now = o[k + 1] + Math.sqrt(Math.max(0.28, d2)), fly = u >= 0 && !f0[q + SOFT] ? fast : 0; /* a foot in the air at a run may be out of reach for a moment: the hips wait for where it lands */ under.reach = Math.min(under.reach, fly > 0 ? lerp(now, DIM.ankle + h + Math.sqrt(d2 + hx * hx + hz * hz - front * front), fly) : now);
  }
  under.low = low; under.high = high;
}
