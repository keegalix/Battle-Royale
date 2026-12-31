// How people move. Works out, from the state of a pawn alone, where every bone is. No three.js objects and nothing allocated: fifty of these run every frame.
// Every stance writes the same short list of targets (hips, chest, head, feet, hands, weapon); changing stance fades from one list to the next, then arms and legs are solved from it.
// Space: origin at the feet (or the seat), x right, y up, -z where the person looks. The result is turned into the world at the end, still relative to the origin.
import { B, BONES, CROWN, CROWN_Y, DIM, OUTER } from './people.ts';
import { WEAPON_SHAPE, sightLine } from './weapons.ts';
import { FOOT, feet, phaseOf, plant, tame, under } from '../motion/legs.ts';
import { rollPose, vaultPose } from '../motion/moves.ts';
import { armAt, by, CARRY, RUN, st, stride } from '../motion/stride.ts';
import { bump, near, size, spring, springTo, type Spring } from '../motion/ease.ts';
import { between2, mixTurn, part, toQuat, turnBy } from '../motion/turns.ts';
import { FORE_L, GRIP_R, HOLD_R, HOLLOW, KICK, kickAt, moveOf, newMove, restL, type Rot } from './holds.ts';
import type { Pawn, WeaponInst } from '../../shared/types.ts';
import { clamp, lerp, smooth, wrapAngle } from '../../shared/math.ts';

// the list of targets
export const T = { hip: 0, hipR: 3, chest: 6, head: 9, ftR: 12, ftL: 17, haR: 22, haL: 25, elR: 28, elL: 31, knR: 34, knL: 37, gun: 40, gunR: 43, wR: 46, wL: 47, /** which way the weapon and what holds it are turned: pitch, yaw, roll */ look: 48, n: 51 } as const;
type M = Float32Array | Float64Array | number[];
/** 3x4 matrices, three rows of four */
function euler(o: M, i: number, rx: number, ry: number, rz: number, x: number, y: number, z: number) { const a = Math.cos(rx), b = Math.sin(rx), c = Math.cos(ry), d = Math.sin(ry), e = Math.cos(rz), f = Math.sin(rz), ce = c * e, cf = c * f, de = d * e, df = d * f; o[i] = ce + df * b; o[i + 1] = de * b - cf; o[i + 2] = a * d; o[i + 3] = x; o[i + 4] = a * f; o[i + 5] = a * e; o[i + 6] = -b; o[i + 7] = y; o[i + 8] = cf * b - de; o[i + 9] = df + ce * b; o[i + 10] = a * c; o[i + 11] = z; }
const Q = new Float64Array(12);
export function mul(o: M, i: number, A: M, a: number, C: M, c: number) { for (let r = 0; r < 3; r++) { const x = A[a + r * 4], y = A[a + r * 4 + 1], z = A[a + r * 4 + 2], w = A[a + r * 4 + 3]; Q[r * 4] = x * C[c] + y * C[c + 4] + z * C[c + 8]; Q[r * 4 + 1] = x * C[c + 1] + y * C[c + 5] + z * C[c + 9]; Q[r * 4 + 2] = x * C[c + 2] + y * C[c + 6] + z * C[c + 10]; Q[r * 4 + 3] = x * C[c + 3] + y * C[c + 7] + z * C[c + 11] + w; } for (let k = 0; k < 12; k++) o[i + k] = Q[k]; }
const pt = new Float64Array(3);
/** a point carried by a matrix. The answer is shared: use it before the next call */
export function at(m: M, i: number, x: number, y: number, z: number) { pt[0] = m[i] * x + m[i + 1] * y + m[i + 2] * z + m[i + 3]; pt[1] = m[i + 4] * x + m[i + 5] * y + m[i + 6] * z + m[i + 7]; pt[2] = m[i + 8] * x + m[i + 9] * y + m[i + 10] * z + m[i + 11]; return pt; }
/** a bone from a down to b along its -y. (fx, fy, fz): which way its front looks */
function bone(o: M, i: number, ax: number, ay: number, az: number, bx: number, by: number, bz: number, fx: number, fy: number, fz: number) {
  let yx = ax - bx, yy = ay - by, yz = az - bz, l = 1 / (size(yx, yy, yz) || 1); yx *= l; yy *= l; yz *= l; let d = fx * yx + fy * yy + fz * yz, zx = -(fx - d * yx), zy = -(fy - d * yy), zz = -(fz - d * yz); l = size(zx, zy, zz); if (l < 1e-5) { zx = yy; zy = yz; zz = yx; d = zx * yx + zy * yy + zz * yz; zx -= d * yx; zy -= d * yy; zz -= d * yz; l = size(zx, zy, zz) || 1; } l = 1 / l; zx *= l; zy *= l; zz *= l;
  o[i] = yy * zz - yz * zy; o[i + 1] = yx; o[i + 2] = zx; o[i + 3] = ax; o[i + 4] = yz * zx - yx * zz; o[i + 5] = yy; o[i + 6] = zy; o[i + 7] = ay; o[i + 8] = yx * zy - yy * zx; o[i + 9] = yz; o[i + 10] = zz; o[i + 11] = az;
}
/** where the far end of the last reach() came to */
export const end = new Float64Array(3);
/** Two bones from a to c, the joint pushed towards p. front: 1 when the bones face the way the joint points (knee), -1 when they face away from it (elbow). Returns how far short it fell. */
export function reach(o: M, up: number, lo: number, ax: number, ay: number, az: number, cx: number, cy: number, cz: number, px: number, py: number, pz: number, L1: number, L2: number, front: number, bend: Float64Array | null = null, bi = 0, most = 9): number {
  let dx = cx - ax, dy = cy - ay, dz = cz - az; const d = size(dx, dy, dz) || 1e-6; dx /= d; dy /= d; dz /= d; const far = (L1 + L2) * 0.967, D = front > 0 && d > far ? far + (L1 + L2 - far) * (1 - Math.exp((far - d) / (L1 + L2 - far))) : clamp(d, Math.abs(L1 - L2) + 0.03, (L1 + L2) * 0.999), k = px * dx + py * dy + pz * dz; let wx = px - k * dx, wy = py - k * dy, wz = pz - k * dz, l = size(wx, wy, wz); if (l < 1e-5) { wx = 0; wy = dz; wz = -dy; l = size(wy, wz) || 1; } wx /= l; wy /= l; wz /= l;
  // a joint swings round to its new side, it never flips over
  if (bend) { let ux = bend[bi], uy = bend[bi + 1], uz = bend[bi + 2]; const e = ux * dx + uy * dy + uz * dz; ux -= e * dx; uy -= e * dy; uz -= e * dz; const m = size(ux, uy, uz); if (m > 0.05) { ux /= m; uy /= m; uz /= m; const c = clamp(ux * wx + uy * wy + uz * wz, -1, 1); if (Math.acos(c) > most) { let tx = wx - c * ux, ty = wy - c * uy, tz = wz - c * uz, n = size(tx, ty, tz); if (n < 1e-3) { tx = dy * uz - dz * uy; ty = dz * ux - dx * uz; tz = dx * uy - dy * ux; n = size(tx, ty, tz) || 1; } const C = Math.cos(most), S = Math.sin(most) / n; wx = ux * C + tx * S; wy = uy * C + ty * S; wz = uz * C + tz * S; } } bend[bi] = wx; bend[bi + 1] = wy; bend[bi + 2] = wz; }
  const ca = clamp((L1 * L1 + D * D - L2 * L2) / (2 * L1 * D), -1, 1), sa = Math.sqrt(1 - ca * ca), mx = ax + (dx * ca + wx * sa) * L1, my = ay + (dy * ca + wy * sa) * L1, mz = az + (dz * ca + wz * sa) * L1; end[0] = ax + dx * D; end[1] = ay + dy * D; end[2] = az + dz * D;
  // both bones turn about the same hinge, so a joint that is folded right up does not twist the lower one round
  const hx = (dy * wz - dz * wy) * front, hy = (dz * wx - dx * wz) * front, hz = (dx * wy - dy * wx) * front, fx = end[0] - mx, fy = end[1] - my, fz = end[2] - mz, ux = mx - ax, uy = my - ay, uz = mz - az;
  bone(o, up, ax, ay, az, mx, my, mz, hy * uz - hz * uy, hz * ux - hx * uz, hx * uy - hy * ux); bone(o, lo, mx, my, mz, end[0], end[1], end[2], hy * fz - hz * fy, hz * fx - hx * fz, hx * fy - hy * fx); return d - D;
}

export interface Rig {
  row: number; /** bones, turned into the world but relative to the origin of the person */ m: Float32Array; /** weapon in the hands, the same way */ gun: Float32Array; p: Float32Array; from: Float32Array; to: Float32Array; blend: number; over: number; key: number;
  phase: number; speed: number; dirX: number; dirZ: number; lastX: number; lastZ: number; seen: number; fall: number; /** speed of the fall a picture ago */ fell: number; dip: number; air: number; stateAt: number; state: string; aimed: number; low: number; run: number; lean: number; turn: number;
  /** the weapon is in the hands */ armed: boolean; /** 0 nothing, 1 a grenade, 2 something to heal with in the right hand */ item: number; act: number; magOut: boolean; /** how far the parachute is open */ chute: number; /** how far the hands are from where they should be */ miss: number;
  /** the two feet, see motion/legs.ts */ feet: Float64Array; /** how much of the walk was done since the last picture */ moved: number; /** 1 when the legs are kept from being flung out */ tame: number; /** seconds without moving */ still: number; /** height that is still to be made up on stairs, and how steeply it goes */ offY: number; slope: number; /** m that the origin jumped as they went into or out of the water, where it is another point of the body */ hop: number; lastY: number; low2: Spring; high2: Spring;
  /** how they speed up, seen from themselves, m/s2 */ ax: number; az: number; vx: number; vz: number; /** thrown by a hit: towards, and now */ hx: number; hz: number; fx: number; fz: number; /** falls backwards, and to which side */ back: boolean; /** was lying already */ flat: boolean; /** what they carried when last alive: the simulation empties it as they go down, but the body keeps it on */ worn: Pawn['inv'] | null; /** had the weapon in the hands then, in which slot, and the height of the ground it falls to (NaN: not known yet) */ lost: number; lostY: number; side: number;
  /** hands on a ledge: where, how much, and one or both */ ledge: Float64Array; palm: number; palms: number; tilt: number; /** the legs against the look in a roll, not wrapped */ bd: number; /** how much the arms and the body swing with the steps, and the speed of the dip */ swing: number; dipV: number; /** 1 rolling forwards, -1 backwards */ dir: number; /** seconds in which feet take their time: getting up, and after a jump or a roll */ slow: number; late: number; /** how far the hips give way for both feet to reach */ drop: Spring; /** the upper body thrown forwards or back by speeding up and stopping, and to a side by turning: it swings past and settles */ tip: Spring; bank: Spring; /** how much of a run it is, and which way against the body, both eased: see motion/stride.ts */ jog: number; dirW: number; /** how far down in a crouch, eased */ sit: number; /** what is slung on the back comes after the body: down with each landing (m), to the sides with the shoulders (radians) */ flapY: number; flapR: number;
  /** which way elbows and knees bend now */ bend: Float64Array; /** first picture of someone */ key0: boolean;
  /** hands carried over from what they did before: what that was, how far it is done, turns and places still to make up, and where they are now */ did: number; carry: number; over2: number; left: Float64Array; hand: Float64Array; /** the weapon that was in the hands */ had: string; /** speeds of the targets, the new pose at the last change, and the difference in speed; whether that is still to be found. The same for hands and weapon */ vel: Float32Array; old: Float32Array; push: Float32Array; young: boolean; handV: Float64Array; handOld: Float64Array; handPush: Float64Array; handYoung: boolean;
}
export const newRig = (row: number): Rig => ({ row, m: new Float32Array(BONES * 12), gun: new Float32Array(12), p: new Float32Array(T.n), from: new Float32Array(T.n), to: new Float32Array(T.n), blend: 1, over: 0.2, key: -1, phase: (row * 0.37) % 1, speed: 0, tame: 0, dirX: 0, dirZ: -1, lastX: 0, lastZ: 0, seen: -1, fall: 0, fell: 0, dip: 0, air: 0, stateAt: -99, state: '', aimed: 0, low: 0, run: 0, lean: 0, turn: 0, armed: false, item: 0, act: 0, magOut: false, chute: 0, miss: 0, feet: new Float64Array(FOOT * 2), moved: 0, still: 9, offY: 0, slope: 0, hop: 0, lastY: 0, low2: spring(), high2: spring(), ax: 0, az: 0, vx: 0, vz: 0, hx: 0, hz: 0, fx: 0, fz: 0, back: false, flat: false, worn: null, lost: -1, lostY: NaN, side: 1, ledge: new Float64Array(3), palm: 0, palms: 0, tilt: 0, bd: 0, swing: 0, dipV: 0, dir: 1, slow: 0, late: 0, drop: spring(), tip: spring(), bank: spring(), jog: 0, dirW: 1, sit: 0, flapY: 0, flapR: 0, bend: new Float64Array(12), key0: true, did: -1, carry: 1, over2: 0.2, left: new Float64Array(21), hand: new Float64Array(21), had: '', vel: new Float32Array(T.n), old: new Float32Array(T.n), push: new Float32Array(T.n), young: false, handV: new Float64Array(9), handOld: new Float64Array(9), handPush: new Float64Array(9), handYoung: false });
/** What the outside world tells the pose besides the pawn itself. */
export interface Around { /** clock */ t: number; dt: number; /** match time */ now: number; /** ground under the right and left foot, relative to the origin */ upR: number; upL: number; /** middle of the steering wheel from the seat, its radius and turn */ wheelX: number; wheelY: number; wheelZ: number; wheelR: number; steer: number; /** where the seat looks */ seatYaw: number; /** no fidgeting, no fades */ far: boolean; jumpOpen: boolean;
  /** the person at the time of this picture: place in the world, look with the recoil, and legs */ x: number; y: number; z: number; yaw: number; pitch: number; body: number; /** seconds from this picture to the newest step of the simulation */ back: number; /** how long the hands have been busy, seconds */ busy: number; /** height of the ground at x, z below y; null: flat */ ground: ((x: number, y: number, z: number) => number) | null }
export const newAround = (): Around => ({ t: 0, dt: 0, now: 0, upR: 0, upL: 0, wheelX: 0, wheelY: 0.28, wheelZ: -0.42, wheelR: 0.18, steer: 0, seatYaw: 0, far: false, jumpOpen: false, x: 0, y: 0, z: 0, yaw: 0, pitch: 0, body: 0, back: 0, busy: 0, ground: null });
/** For figures on a stand: the place in time and space straight from the pawn. */
export function aroundOf(w: Around, p: Pawn) { w.x = p.pos.x; w.y = p.pos.y; w.z = p.pos.z; w.yaw = p.yaw; w.pitch = p.pitch + p.kickPitch; w.body = p.body; w.back = 0; w.busy = p.busy.k === 'none' ? 0 : p.busy.t; }
const STAND = newAround(), mv = newMove(), sl = { y: 0, eye: 0 }, rest = { x: 0, y: 0, z: 0, r: FORE_L as Rot };
const set3 = (o: Float32Array, i: number, x: number, y: number, z: number) => { o[i] = x; o[i + 1] = y; o[i + 2] = z; };
const set5 = (o: Float32Array, i: number, x: number, y: number, z: number, pitch: number, yaw: number) => { o[i] = x; o[i + 1] = y; o[i + 2] = z; o[i + 3] = pitch; o[i + 4] = yaw; };
export const gunOf = (p: Pawn): WeaponInst | null => p.held >= 0 && p.held < 3 ? p.inv.weapons[p.held as 0 | 1 | 2] : null;

// ---- walking and standing. The feet are in motion/legs.ts
function onFoot(r: Rig, p: Pawn, w: Around, o: Float32Array, fresh: number) {
  const c = p.stance === 'crouch' ? 1 : 0, go = r.swing, bd = clamp(wrapAngle(w.body - w.yaw), -1.9, 1.9), cb = Math.cos(bd), sb = Math.sin(bd); stride(r, p, w, c, fresh === 2);
  // speeding up leans into it, stopping leans back and sits down into the brake, a turn leans inwards over the feet; standing, the weight goes slowly from one leg to the other
  const rest = 1 - go, ease2 = Math.sin(w.t * 0.42 + r.row * 1.3) * rest * (1 - c), slope = clamp(r.slope / Math.max(1.5, r.speed), -0.7, 0.7); { const to = clamp(-r.az * 0.016, -0.24, 0.22), side = clamp(-r.ax * 0.017, -0.24, 0.24); if (fresh === 2) { r.tip.x = to; r.bank.x = side; r.tip.v = r.bank.v = 0; } else { springTo(r.tip, to, 15, w.dt, 0.62); springTo(r.bank, side, 13, w.dt, 0.75); } } const push = r.tip.x * (1 - 0.6 * r.aimed), bank = r.bank.x, brake = clamp(-r.tip.x, 0, 0.24);
  const over = st.side + ease2 * 0.022; st.hipX = over * cb - bank * 0.26; st.hipZ = c * 0.06 - over * sb + brake * 0.25;
  feet(r, p, w, o, c, r.armed && !r.low, fresh); { const a = Math.min(0, under.low - r.offY), b = Math.max(0, under.high - r.offY); if (fresh) { r.low2.x = a; r.high2.x = b; r.low2.v = r.high2.v = 0; } else { springTo(r.low2, a, 20, w.dt); springTo(r.high2, b, 20, w.dt); } }
  const breath = Math.sin(w.t * 1.7 + r.row) * 0.004, lean = Math.max(-0.24, (by(RUN.lean) + slope * 0.32) * go * r.dirW + push) + c * 0.34; let y = lerp(0.922 - (r.armed ? 0.012 * (1 - r.low) : 0) + (by(RUN.hips) - 0.036) * go - Math.abs(ease2) * 0.008, 0.47 + 0.05 * go, c) - brake * 0.3 * (1 - c) - Math.abs(bank) * 0.1 + st.bob + breath - r.dip + r.offY + r.low2.x * 0.5 + r.high2.x * 0.3;
  { const need = clamp(y - under.reach + lerp(0.02, 0.012, st.w1 + st.w2), 0, 0.2); if (fresh) { r.drop.x = need; r.drop.v = 0; } else springTo(r.drop, need, 26, w.dt); y -= r.drop.x; }   // both legs must reach
  const yaw = bd + st.turn; set3(o, T.hip, st.hipX, y, st.hipZ); set3(o, T.hipR, -lean * 0.4 - c * 0.12, yaw, st.drop - ease2 * 0.03 + bank * 0.75);
  for (let i = 0; i < 2; i++) { const q = i ? -1 : 1, out = c ? 0.35 : lerp(0.12, 0.05, st.w2); set3(o, i ? T.knL : T.knR, -sb + q * out * cb, c && !i && go < 0.5 ? -0.35 : 0.05, -cb - q * out * sb); }
  torso(r, p, w, o, yaw, lean, c); o[T.chest + 2] += bank * 0.35 - st.drop + st.tilt + ease2 * 0.03; o[T.head + 2] += bank * 0.35;
}
/** chest, head, arms and weapon of someone upright. hipYaw: how the hips are turned */
function torso(r: Rig, p: Pawn, w: Around, o: Float32Array, hipYaw: number, lean: number, c: number) {
  const g = gunOf(p), P = w.pitch, long = r.armed && !!g && WEAPON_SHAPE[g.id].hold === 'long', raised = 1 - r.low, tw = r.armed ? (long ? -0.5 * raised - 0.15 : -0.12) * (1 - 0.6 * r.run) : 0, b = Math.sin(w.t * 1.7 + r.row);
  const look = P * (1 - 0.65 * r.run) /* at a sprint the arms carry, they do not point */; set3(o, T.chest, look * 0.42 * (0.4 + 0.6 * raised) - lean * 0.7 - st.nod + b * 0.012, tw - hipYaw + st.twist, 0);
  { const kick = r.armed && g ? kickAt(w.now - p.lastShot) * KICK[g.id] : 0; o[T.chest] += kick * 0.022; o[T.chest + 1] -= kick * 0.02; }
  const hit = p.busy.k === 'melee' ? clamp(w.busy / p.busy.total, 0, 1) : 0; if (hit > 0) { const back = bump(0, 0.18, 0.2, 0.33, hit), on = bump(0.18, 0.34, 0.42, 1, hit); o[T.chest + 1] += on * 0.75 - back * 0.4; o[T.chest] -= on * 0.2; o[T.hip + 2] -= on * 0.07; o[T.hip + 1] -= on * 0.03; }
  set3(o, T.head, P * 0.9 - (r.aimed > 0.5 ? 0.04 : 0), w.far ? 0 : r.low * 0.12 * Math.sin(w.t * 0.37 + r.row * 1.7) * (1 - st.w1 - st.w2), -0.17 * r.aimed * (long ? 1 : 0.2));
  o[T.chest] -= r.fz; o[T.chest + 2] += r.fx; o[T.head] -= r.fz * 1.4; o[T.head + 2] += r.fx * 1.4; set3(o, T.look, look, 0, 0);
  // arms swing from the shoulder with the leg of the other side, a little behind it: loose and long at a walk, folded at a run, the elbow driven back and the hand coming up in front of the chest
  const bulk = p.inv.vest ? +p.inv.vest.id[4] / 3 : 0 /* room for the plates of a thick vest */, brace = Math.max(0, -r.tip.x) * st.go; for (let i = 0; i < 2; i++) armSwing(o, i, i || r.item !== 1 ? 1 : 0.4, bulk, c, tw + st.twist, brace);
  o[T.wR] = o[T.wL] = 0; hands(r, p, w, o, long, bulk);
}

/** One free arm, into the targets of hand and elbow. much: how far it swings; yaw: how the shoulders are turned. The bend of its forearm is left in `foreUp`: 0 level, up above */
let foreUp = 0;
function armSwing(o: Float32Array, i: number, much: number, bulk: number, c: number, yaw: number, brace: number) {
  const q = i ? -1 : 1, g = st.go, fast = (st.w1 + st.w2) * g, f = lerp(0.5, armAt(i, 0), much), f2 = lerp(0.5, armAt(i, 0.45), much), up = lerp(0.02, lerp(by(RUN.upBack), by(RUN.upFront), f), g) + c * 0.3 + brace * 0.9, bend = lerp(0.24, lerp(by(RUN.bendBack), by(RUN.bendFront), f2 * f2 * (3 - 2 * f2)), g) + c * 0.35, fore = up + bend, off = lerp(0.14, lerp(by(RUN.offBack), by(RUN.offFront), f), g) + 0.12 * bulk * fast + brace * 1.6, inn = lerp(-0.02, by(RUN.inn) * (0.25 + 0.75 * f), g) - 0.22 * bulk * fast;
  let ux = q * off, uy = -Math.cos(up), uz = -Math.sin(up), l = DIM.upper / size(ux, uy, uz); ux *= l; uy *= l; uz *= l; let fx = -q * inn, fy = -Math.cos(fore), fz = -Math.sin(fore); l = DIM.fore / size(fx, fy, fz); fx *= l; fy *= l; fz *= l;
  const C = Math.cos(yaw), S = Math.sin(yaw), tip = o[T.hipR] + o[T.chest], sx = q * DIM.shoulderX, sy = (DIM.shoulderY - DIM.neck) * Math.cos(tip), sz = (DIM.shoulderY - DIM.neck) * Math.sin(tip), x = sx + ux + fx, z = uz + fz; foreUp = fore - Math.PI / 2;
  set3(o, i ? T.haL : T.haR, x * C + z * S, sy + uy + fy + q * DIM.shoulderX * (st.tilt), sz - x * S + z * C); const ex = ux + q * 0.1 * (1 - g), ez = uz + 0.3 * (1 - g); set3(o, i ? T.elL : T.elR, (ex * C + ez * S) * 4, uy * 4, (-ex * S + ez * C) * 4); // the way the elbow points, as long as in the other poses
}
const ELBOW_R = [0.75, -1, 0.35] as const, ELBOW_L = [-0.55, -1, 0.1] as const, ELBOW_L2 = [-0.8, -1, 0.1] as const;
/** where the right wrist is from the origin of a weapon held level */
const FROM_GRIP = new Float64Array(3); let gripKnown = false;
/** the weapon and whatever the hands are busy with. Places are measured from the base of the neck */
function hands(r: Rig, p: Pawn, w: Around, o: Float32Array, long: boolean, bulk: number) {
  const g = gunOf(p), busy = p.busy, t = busy.k === 'none' ? 0 : clamp(w.busy / Math.max(0.05, busy.total), 0, 1);
  if (r.armed && g) {
    sightLine(g, sl); const s = WEAPON_SHAPE[g.id], a = r.aimed, low = r.low, kick = kickAt(w.now - p.lastShot) * KICK[g.id], q = r.run; let x, y, z, rx, ry, rz = 0;
    if (long) { x = lerp(lerp(0.135, 0.062, a), 0.11, low); y = lerp(lerp(-0.105 - s.sight.y * 0.4, 0.155 - sl.y, a), -0.27, low); z = lerp(lerp(-0.2, -0.085 - Math.max(sl.eye, s.butt - 0.09), a), -0.17, low); rx = -0.52 * low; ry = 0.42 * low; rz = 0.12 * low; }
    else { x = lerp(lerp(0.07, 0.035, a), 0.08, low); y = lerp(lerp(-0.12, 0.15 - sl.y, a), -0.29, low); z = lerp(lerp(-0.4, -0.5, a), -0.31, low); rx = -0.62 * low; ry = 0.22 * low; }
    // on the move it hangs low across the body and is up across the chest at a sprint. It is heavy: it comes after the body, sideways with the shoulders, down after each landing, and against speeding up, stopping and turning
    const m = st.go, jog = low * (st.w1 + st.w2) * m, heavy = CARRY.heavy[g.id] ?? 1, across = -Math.cos(st.P + 0.06 * 2 * Math.PI - CARRY.late) * m * st.dir * st.free, down = -Math.cos(2 * (st.P - st.low * 2 * Math.PI) - CARRY.late) * m * st.free, loose = (0.35 + 0.65 * Math.max(low, q)) * (1 - 0.8 * a), dragX = clamp(-r.ax * 0.0022, -0.04, 0.04) * loose, dragZ = clamp(-r.az * 0.0018, -0.035, 0.035) * loose; let left = 1;
    if (long) {
      const big = s.muzzle[2] < -0.62 ? 1 : 0, tiny = s.muzzle[2] > -0.36 ? 1 : 0, j = CARRY.longJog, k = CARRY.longRun, W0 = CARRY.longSway[0], W1 = CARRY.longSway[1], n = loose * heavy;
      x = lerp(lerp(x, j[0], jog), k[0], q); y = lerp(lerp(y, j[1] - big * 0.02, jog), k[1] - big * 0.03 + tiny * 0.04, q); z = lerp(lerp(z, j[2], jog), k[2] - tiny * 0.05, q); rx = lerp(lerp(rx, j[3], jog), k[3] + big * 0.12 - tiny * 0.5, q); ry = lerp(lerp(ry, j[4], jog), k[4] - tiny * 0.35, q); rz = lerp(lerp(rz, j[5], jog), k[5], q);
      x += across * lerp(W0[0], W1[0], q) * n; y += down * lerp(W0[1], W1[1], q) * n; ry -= across * lerp(W0[2], W1[2], q) * n; rz -= across * lerp(W0[3], W1[3], q) * n; rx += down * lerp(W0[4], W1[4], q) * n; z -= CARRY.vest * bulk * Math.max(low, q) * (1 - a);
    } else {
      const j = CARRY.shortJog, W0 = CARRY.shortSway; x = lerp(x, j[0], jog); y = lerp(y, j[1], jog); z = lerp(z, j[2], jog); rx = lerp(rx, j[3], jog); ry = lerp(ry, j[4], jog); rz = lerp(rz, j[5], jog); x += across * W0[0] * loose; y += down * W0[1] * loose; ry -= across * W0[2] * loose; rz -= across * W0[3] * loose; rx += down * W0[4] * loose; z -= CARRY.vest * bulk * low * (1 - a);
      if (q > 0) { // at a sprint it stays in the right hand and both arms pump
        if (!gripKnown) { gripKnown = true; euler(H, 0, 0, 0, 0, 0, 0, 0); wristAt(H, HOLD_R[0], HOLD_R[1], HOLD_R[2], GRIP_R, -HOLLOW[0], HOLLOW[1]); FROM_GRIP[0] = pt[0]; FROM_GRIP[1] = pt[1]; FROM_GRIP[2] = pt[2]; }
        armSwing(o, 0, 0.8, bulk, 0, o[T.hipR + 1] + o[T.chest + 1], 0); const u = clamp(foreUp * 0.8 - 0.3, -1.3, 0.75), n = 0.28; euler(H, 0, u, n, 0, 0, 0, 0); at(H, 0, FROM_GRIP[0], FROM_GRIP[1], FROM_GRIP[2]); x = lerp(x, o[T.haR] - pt[0], q); y = lerp(y, o[T.haR + 1] - pt[1], q); z = lerp(z, o[T.haR + 2] - pt[2], q); rx = lerp(rx, u, q); ry = lerp(ry, n, q); rz = lerp(rz, 0, q); o[T.look] *= 1 - q; left = 1 - q; }
    }
    x += dragX; z += dragZ;
    set3(o, T.gun, x, y, z + kick * 0.022); set3(o, T.gunR, rx + kick * 0.035, ry, rz); o[T.wR] = 1; o[T.wL] = left; { const e = long ? 0 : q; for (let i = 0; i < 3; i++) { o[T.elR + i] = lerp(ELBOW_R[i], o[T.elR + i], e); o[T.elL + i] = lerp((long ? ELBOW_L : ELBOW_L2)[i], o[T.elL + i], e); } } return;
  }
  if (busy.k === 'melee') { const g2 = bump(0, 0.24, 0.45, 1, t), back = bump(0, 0.18, 0.2, 0.33, t), on = bump(0.18, 0.34, 0.42, 1, t); o[T.haR] += (0.27 - o[T.haR]) * back + (0.02 - o[T.haR]) * on; o[T.haR + 1] += (-0.24 - o[T.haR + 1]) * back + (0.02 - o[T.haR + 1]) * on; o[T.haR + 2] += (-0.13 - o[T.haR + 2]) * back + (-0.56 - o[T.haR + 2]) * on; o[T.haL] += (-0.12 - o[T.haL]) * g2; o[T.haL + 1] += (-0.1 - o[T.haL + 1]) * g2; o[T.haL + 2] += (-0.2 - o[T.haL + 2]) * g2; set3(o, T.elR, 0.9, -0.6, 0.4); set3(o, T.elL, -0.8, -0.8, 0.3); return; }
  if (busy.k === 'heal') { const u = w.t * 5;
    if (busy.id === 'drink') { const k = smooth(0.08, 0.28, t) * (1 - smooth(0.88, 1, t)); set3(o, T.haR, lerp(0.16, 0.085, k), lerp(-0.25, 0.045, k), lerp(-0.34, -0.2, k)); set3(o, T.elR, 0.9, -0.45, 0.1); o[T.head] += k * 0.35; }
    else if (busy.id === 'syringe') { const k = smooth(0.2, 0.4, t) * (1 - smooth(0.85, 1, t)); set3(o, T.haR, lerp(0.14, -0.06, k), lerp(-0.2, -0.17, k), lerp(-0.36, -0.24, k)); set3(o, T.haL, -0.2, -0.36, -0.24); set3(o, T.elR, 0.8, -0.7, 0.2); set3(o, T.elL, -1, -0.5, 0.4); o[T.head] -= 0.3 * k; o[T.head + 1] += 0.35 * k; }
    else { set3(o, T.haL, -0.09, -0.27, -0.34); set3(o, T.haR, -0.02 + Math.cos(u) * 0.055, -0.235 + Math.sin(u) * 0.06, -0.285 + Math.sin(u) * 0.03); set3(o, T.elR, 0.9, -0.8, 0.2); set3(o, T.elL, -0.9, -0.8, 0.2); o[T.head] -= 0.45; } return; }
  if (r.item === 1) { // something to throw
    if (busy.k === 'throw') { set3(o, T.elL, -0.8, -0.9, 0.2); const back = smooth(0, 0.45, t) * (1 - smooth(0.46, 0.78, t)), over = smooth(0.48, 0.8, t) * (1 - smooth(0.8, 1, t)); set3(o, T.haR, 0.2 + back * 0.16 - over * 0.12, -0.16 + back * 0.3 + over * 0.12, -0.26 + back * 0.44 - over * 0.32); set3(o, T.elR, 0.9, -0.2 + back * 0.5, 0.3); set3(o, T.haL, -0.14, -0.12 - over * 0.2, -0.42 + over * 0.3); o[T.chest + 1] += -0.55 * back + 0.45 * over; o[T.chest] -= over * 0.22; }
    else { const k = (st.w1 + st.w2) * st.go, d = -Math.cos(2 * (st.P - st.low * 2 * Math.PI) - 0.6) * st.go; /* the other hand is free to swing once they run */ o[T.haR] = lerp(0.17, o[T.haR], k); o[T.haR + 1] = lerp(-0.2, o[T.haR + 1], k) + d * 0.012; o[T.haR + 2] = lerp(-0.3, o[T.haR + 2], k); o[T.haL] = lerp(-0.13, o[T.haL], k); o[T.haL + 1] = lerp(-0.25, o[T.haL + 1], k); o[T.haL + 2] = lerp(-0.31, o[T.haL + 2], k); for (let i = 0; i < 3; i++) { o[T.elR + i] = lerp(ELBOW_R[i], o[T.elR + i], k); if (k > 0) o[T.elL + i] = lerp(ELBOW_L2[i], o[T.elL + i], k); } } }
}

/** no stride at all: in the air, lying */
const still = () => { st.go = st.bob = st.side = st.turn = st.drop = st.twist = st.tilt = st.nod = 0; st.w0 = st.free = st.ahead = st.dir = 1; st.w1 = st.w2 = 0; };
function prone(r: Rig, p: Pawn, w: Around, o: Float32Array) {
  still();
  const go = smooth(0.05, 0.4, r.speed), ph = r.phase * 2 * Math.PI, s = Math.sin(ph) * go, bd = clamp(wrapAngle(w.body - w.yaw), -1.2, 1.2), cb = Math.cos(bd), sb = Math.sin(bd), hx = 0.2 * sb, hz = 0.2 * cb;
  set3(o, T.hip, hx, 0.135 + Math.abs(s) * 0.015, hz); set3(o, T.hipR, -1.44, bd + s * 0.1, 0); set3(o, T.chest, 0.24 + w.pitch * 0.3, 0, -bd * 0.6 - s * 0.12); set3(o, T.head, w.pitch * 0.9, 0, -0.12 * r.aimed);
  { let to = 0; if (w.ground) { const c = Math.cos(w.body), n = Math.sin(w.body), a = w.ground(w.x - n * 0.6, w.y + 0.5, w.z - c * 0.6), b = w.ground(w.x + n * 0.7, w.y + 0.5, w.z + c * 0.7); to = clamp(Math.atan2(a - b, 1.3), -0.6, 0.6); if (Math.abs(a - b) > 0.9) to = 0; } r.tilt = near(r.tilt, to, 9, w.dt); o[T.hipR] += r.tilt; } const fall = Math.tan(r.tilt);
  for (let i = 0; i < 2; i++) { const q = i ? -1 : 1, k = Math.max(0, q * Math.sin(ph)) * go, X = q * (0.17 + 0.12 * k), Z = 0.82 - 0.3 * k; set5(o, i ? T.ftL : T.ftR, hx + X * cb + Z * sb, 0.2 - fall * Z, hz - X * sb + Z * cb, -1.35, bd + q * -0.5); set3(o, i ? T.knL : T.knR, q * cb, -0.35 + 0.35 * k, -q * sb); }
  set3(o, T.look, w.pitch, 0, 0); set3(o, T.haR, 0.2, -0.17, -0.32 + s * 0.17); set3(o, T.haL, -0.2, -0.17, -0.32 - s * 0.17); o[T.wR] = o[T.wL] = 0; const g = gunOf(p), low = r.low; r.low = 0; hands(r, p, w, o, !!g && WEAPON_SHAPE[g.id].hold === 'long', 0); r.low = low; set3(o, T.elR, 1, -0.7, 0.15); set3(o, T.elL, -1, -0.7, 0.05);
  if (r.armed) { o[T.gun + 1] = Math.max(o[T.gun + 1], -0.06) - 0.03 * go; o[T.gun + 2] += s * 0.05 - 0.03; o[T.gunR] += 0.1 * go; }
}
function airborne(r: Rig, p: Pawn, w: Around, o: Float32Array) {
  const up = smooth(-2, 3, r.fall), a = smooth(0, 0.18, r.air), far = smooth(-6, -13, r.fall), bd = clamp(wrapAngle(w.body - w.yaw), -1.5, 1.5), cb = Math.cos(bd), sb = Math.sin(bd), fl = Math.sin(w.t * 13) * 0.06 * far; set3(o, T.hip, 0, 0.9, 0); set3(o, T.hipR, -0.12 - 0.1 * up, bd, 0); still(); torso(r, p, w, o, bd, 0.12, 0);
  for (let i = 0; i < 2; i++) { const q = i ? -1 : 1, x = q * 0.12, y = i ? lerp(0.2, 0.42, up * a) : lerp(0.14, 0.34, up * a), z = i ? lerp(-0.1, -0.2, up) - fl : lerp(0.12, 0.16, up) + fl; set5(o, i ? T.ftL : T.ftR, x * cb + z * sb, y, -x * sb + z * cb, i ? -0.35 : -0.6, bd - q * 0.1); set3(o, i ? T.knL : T.knR, -sb + q * 0.15, 0, -cb); }
  if (!r.armed) { set3(o, T.haR, 0.42 + far * 0.1, -0.2 + far * 0.3 + fl, -0.12); set3(o, T.haL, -0.42 - far * 0.1, -0.2 + far * 0.3 - fl, -0.12); }
}
function freefall(r: Rig, p: Pawn, w: Around, o: Float32Array) {
  const dive = smooth(-0.55, -1.15, w.pitch), n = (k: number) => Math.sin(w.t * (7.3 + k * 1.7) + k * 2.1 + r.row) * 0.028; r.lean += (clamp(p.intent.mx, -1, 1) * -0.3 - r.lean) * Math.min(1, w.dt * 4); r.turn += (p.intent.mz - r.turn) * Math.min(1, w.dt * 3);
  set3(o, T.hip, 0, 0.92 + n(0), 0.16); set3(o, T.hipR, -1.42 - dive * 0.55 - r.turn * 0.18 + n(1), 0, r.lean); set3(o, T.chest, lerp(0.26, 0.05, dive) + n(2), 0, 0); set3(o, T.head, clamp(w.pitch * 0.6, -1.3, 0.2) - 0.1, clamp(wrapAngle(w.yaw - w.body), -0.7, 0.7), r.lean * 0.4);
  const y = lerp(0.12, -0.02, dive), Y = 1.16 + dive * 0.32; for (let i = 0; i < 2; i++) { const q = i ? -1 : 1; set3(o, i ? T.haL : T.haR, q * lerp(0.56, 0.3, dive) + n(3 + i), y + n(5 + i) + q * r.lean * 0.3, lerp(-0.2, 0.5, dive)); set3(o, i ? T.elL : T.elR, q * 0.6, lerp(-0.1, 0.3, dive), 0.9); set5(o, i ? T.ftL : T.ftR, q * lerp(0.34, 0.12, dive), Y + n(7 + i), 0.78, -1.75, q * -0.15); set3(o, i ? T.knL : T.knR, q * 0.55, -0.8, -0.1); } o[T.wR] = o[T.wL] = 0;
}
function underChute(r: Rig, p: Pawn, w: Around, o: Float32Array) {
  const s = Math.sin(w.t * 1.3 + r.row) * 0.05, open = smooth(0, 1.1, w.now - r.stateAt), jerk = (1 - open) * 0.5; r.lean += (clamp(p.intent.mx, -1, 1) * -0.32 - r.lean) * Math.min(1, w.dt * 3); r.turn += (clamp(-p.intent.mz, 0, 1) - r.turn) * Math.min(1, w.dt * 7); const L = r.lean, br = clamp(r.turn, 0, 1) * 0.14; set3(o, T.hip, 0, 0.93, 0); set3(o, T.hipR, 0.1 + s * 0.5 + jerk, 0, L * 0.5 + s * 0.3); set3(o, T.chest, -0.08, 0, L * 0.3); set3(o, T.head, clamp(w.pitch * 0.8, -1, 0.5), clamp(wrapAngle(w.yaw - w.body), -1, 1), L * 0.3);
  for (let i = 0; i < 2; i++) { const q = i ? -1 : 1; set3(o, i ? T.haL : T.haR, q * 0.26, lerp(0.1, 0.34 - Math.max(0, -q * L) * 0.4 - br, open), -0.05); set3(o, i ? T.elL : T.elR, q, -0.5, -0.25); set5(o, i ? T.ftL : T.ftR, q * 0.12 - L * 0.5, 0.155 + q * s * 0.4, (i ? -0.02 : -0.16) - jerk * 0.5 + q * s, -0.47, q * -0.1); set3(o, i ? T.knL : T.knR, q * 0.2, 0, -1); } o[T.wR] = o[T.wL] = 0;
}
function swimming(r: Rig, p: Pawn, w: Around, o: Float32Array) {
  set3(o, T.look, w.pitch, 0, 0); r.turn += (smooth(0.25, 1.1, r.speed) - r.turn) * (1 - Math.exp(-w.dt * 6)); if (r.key0) r.turn = smooth(0.25, 1.1, r.speed); const go = clamp(r.turn, 0, 1), a = r.phase * 2 * Math.PI, u = w.t * 2.6 + r.row, y = 0.2 + Math.sin(w.t * 1.9 + r.row) * 0.02, kick = Math.sin(w.t * 9 + r.row), pit = clamp(w.pitch, -0.9, 0.9) * go;
  set3(o, T.hip, 0, lerp(-0.18, y, go), lerp(0.05, 0.3, go)); set3(o, T.hipR, lerp(-0.22, -1.32, go) + pit * 0.6, 0, Math.sin(a) * 0.22 * go); set3(o, T.chest, 0.2 * go, 0, Math.sin(a) * 0.12 * go); set3(o, T.head, lerp(w.pitch * 0.7, 0.05 + w.pitch * 0.5, go), clamp(wrapAngle(w.yaw - w.body), -0.6, 0.6), 0);
  for (let i = 0; i < 2; i++) { const q = i ? -1 : 1, t = a + i * Math.PI, k = q * kick; set3(o, i ? T.haL : T.haR, q * lerp(0.4 + Math.cos(u) * 0.1, 0.24, go), lerp(-0.06 + Math.sin(u * 2) * 0.03, Math.sin(t) * 0.3 + (Math.sin(t) > 0 ? 0.06 : 0.02), go), lerp(-0.26 + Math.sin(u + i) * 0.1, -Math.cos(t) * 0.46 - 0.02, go)); set3(o, i ? T.elL : T.elR, q, 0.35 * go - 0.1, 0.3);
    set5(o, i ? T.ftL : T.ftR, q * lerp(0.16, 0.09, go), lerp(-0.88 + Math.sin(u + i * 3) * 0.1, y + k * 0.1 - 0.05, go), lerp(0.1 + Math.cos(u + i * 3) * 0.16, 1.08, go), lerp(-0.8, -1.5, go), 0); set3(o, i ? T.knL : T.knR, q * 0.3, lerp(0, -0.8, go), lerp(-1, -0.3, go)); } o[T.wR] = o[T.wL] = 0;
}
/** in a vehicle with hands on the wheel, or on a bench of the plane. The origin is the seat, where the hips are */
function seated(r: Rig, p: Pawn, w: Around, o: Float32Array, plane: boolean) {
  const n = w.t * 0.6 + r.row * 2.1, j = Math.sin(w.t * 11 + r.row) * 0.004, look = plane ? (w.jumpOpen ? (r.row % 2 ? -0.9 : 0.9) : Math.sin(n * 0.8) * 0.5) : clamp(wrapAngle(w.yaw - w.seatYaw), -1.3, 1.3); set3(o, T.hip, 0, j, 0); set3(o, T.hipR, plane ? 0 : 0.2, 0, 0); set3(o, T.chest, plane ? -0.1 + Math.sin(n) * 0.03 : -0.02, 0, Math.sin(n * 0.7) * 0.02); set3(o, T.head, plane ? -0.05 + Math.sin(n * 1.3) * 0.1 : clamp(w.pitch, -0.5, 0.4), look, 0); o[T.wR] = o[T.wL] = 0;
  for (let i = 0; i < 2; i++) { const q = i ? -1 : 1; if (plane) { set5(o, i ? T.ftL : T.ftR, q * 0.13, -0.37, i ? -0.4 : -0.44, 0, q * -0.12); set3(o, i ? T.haL : T.haR, q * 0.13, -0.43, -0.32); set3(o, i ? T.elL : T.elR, q * 0.7, -0.4, 0.6); }
    else { set5(o, i ? T.ftL : T.ftR, q * 0.13, -0.27, i ? -0.62 : -0.66, i ? 0.45 : 0.5 - Math.max(0, p.intent.mz) * 0.25, i ? 0.1 : 0); const a = -w.steer * 1.6 + (i ? Math.PI - 0.25 : 0.25); set3(o, i ? T.haL : T.haR, w.wheelX + Math.cos(a) * w.wheelR, w.wheelY + Math.sin(a) * w.wheelR * 0.92, w.wheelZ - Math.sin(a) * w.wheelR * 0.38); set3(o, i ? T.elL : T.elR, q * 0.8, -1, 0.2); } set3(o, i ? T.knL : T.knR, q * 0.25, 1, -0.4); }
}
/** knees give way, then over: the way they were running, or away from the shot */
function fallen(r: Rig, o: Float32Array, stage: number) {
  const back = r.back, q = r.side; set3(o, T.look, 0, 0, 0); o[T.wR] = o[T.wL] = 0;
  if (!stage) { set3(o, T.hip, 0.03 * q, 0.5, back ? 0.14 : -0.02); set3(o, T.hipR, back ? 0.35 : -0.25, 0, 0.12 * q); set3(o, T.chest, back ? 0.1 : -0.45, 0.3 * q, 0.1 * q); set3(o, T.head, back ? 0.3 : -0.7, 0, 0.3 * q); set3(o, T.haR, 0.3, -0.5, -0.12); set3(o, T.haL, -0.3, -0.52, -0.06); set3(o, T.elR, 0.6, -0.2, 1); set3(o, T.elL, -0.6, -0.2, 1); plant(o, T.ftR, 0.13, 0, 0.3, -0.9, -0.2); plant(o, T.ftL, -0.12, 0, 0.18, -0.7, 0.2); set3(o, T.knR, 0.3, 0, -1); set3(o, T.knL, -0.3, 0, -1); return; }
  if (back) { set3(o, T.hip, 0, 0.13, 0.1); set3(o, T.hipR, 1.5, 0, 0.05 * q); set3(o, T.chest, 0.04, 0.05 * q, 0); set3(o, T.head, 1.5, 0.45 * q, 0); set3(o, T.haR, 0.62, -0.09, 0.06); set3(o, T.haL, -0.46, -0.09, -0.34); set3(o, T.elR, 0.5, 0.1, 1); set3(o, T.elL, -1, 0.1, 0.2); set5(o, T.ftR, 0.24, 0.09, -0.72, 1.2, -0.5); set5(o, T.ftL, -0.2, 0.09, -0.62, 1.2, 0.6); set3(o, T.knR, 0.7, 0.7, 0); set3(o, T.knL, -0.5, 1, 0); }
  else { set3(o, T.hip, 0, 0.125, -0.12); set3(o, T.hipR, -1.5, 0, 0.06 * q); set3(o, T.chest, -0.02, 0.06 * q, 0); set3(o, T.head, -1.3, 0.7 * q, 0); set3(o, T.haR, 0.4, -0.05, -0.42); set3(o, T.haL, -0.5, -0.05, 0.12); set3(o, T.elR, 1, 0.1, 0); set3(o, T.elL, -1, 0.1, -0.3); set5(o, T.ftR, 0.2, 0.09, 0.7, -1.4, -0.5); set5(o, T.ftL, -0.17, 0.09, 0.62, -1.4, 0.6); set3(o, T.knR, 0.9, -0.2, 0); set3(o, T.knL, -1, 0, -0.2); }
}

/** wrist at `end`, turned like the forearm, or like `rot` in the space of the weapon G, as far as w says */
const WR = new Float64Array(12), QW = new Float64Array(12);
function wrist(m: M, h: number, fore: number, G: M, rot: Rot, w: number) {
  for (let k = 0; k < 12; k++) m[h + k] = m[fore + k];
  if (w > 0.01) { for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) WR[r * 4 + c] = G[r * 4] * rot[c] + G[r * 4 + 1] * rot[3 + c] + G[r * 4 + 2] * rot[6 + c]; if (w < 0.99) { toQuat(WR, 0, QW, 0); toQuat(m, h, QW, 4); between2(QW, 0, QW, 4, QW, 8); turnBy(part(QW, 8, w), m, h); } else for (let k = 0; k < 11; k++) if (k % 4 < 3) m[h + k] = WR[k]; }
  m[h + 3] = end[0]; m[h + 7] = end[1]; m[h + 11] = end[2];
}
/** where the wrist must be for the hollow of the hand (across the palm, along the fingers) to be at a point of the weapon G */
function wristAt(G: M, x: number, y: number, z: number, rot: Rot, palm: number, along: number) { return at(G, 0, x - rot[0] * palm + rot[1] * along, y - rot[3] * palm + rot[4] * along, z - rot[6] * palm + rot[7] * along); }
/** where the wrists go on a weapon, and how the hands are turned: shared with first person */
export const grips = { rx: 0, ry: 0, rz: 0, rr: GRIP_R as Rot, lx: 0, ly: 0, lz: 0, lr: FORE_L as Rot };
const MIX_R = new Array<number>(9).fill(0), MIX_L = new Array<number>(9).fill(0);
export function gripsOn(G: M, g: WeaponInst, m: ReturnType<typeof newMove>) {
  const o = grips; o.rr = GRIP_R; wristAt(G, HOLD_R[0], HOLD_R[1], HOLD_R[2], GRIP_R, -HOLLOW[0], HOLLOW[1]); o.rx = pt[0]; o.ry = pt[1]; o.rz = pt[2]; if (m.r > 0) { wristAt(G, m.rx, m.ry, m.rz, m.rr, -HOLLOW[0], HOLLOW[1]); o.rx += (pt[0] - o.rx) * m.r; o.ry += (pt[1] - o.ry) * m.r; o.rz += (pt[2] - o.rz) * m.r; o.rr = mixTurn(GRIP_R, m.rr, m.r, MIX_R); }
  restL(g.id, g.attach.grip, m.act, rest); o.lr = rest.r; wristAt(G, rest.x, rest.y, rest.z, rest.r, rest.r === FORE_L ? 0.016 : HOLLOW[0], HOLLOW[1]); o.lx = pt[0]; o.ly = pt[1]; o.lz = pt[2]; if (m.l > 0) { wristAt(G, m.lx, m.ly, m.lz, m.lr, HOLLOW[0], HOLLOW[1]); o.lx += (pt[0] - o.lx) * m.l; o.ly += (pt[1] - o.ly) * m.l; o.lz += (pt[2] - o.lz) * m.l; o.lr = mixTurn(rest.r, m.lr, m.l, MIX_L); } return o;
}
/** one arm from the shoulder to a wrist, with its hand. Writes three bones from `ua` on. w: how much of rot, which is in the space of G */
export function armTo(m: M, ua: number, ax: number, ay: number, az: number, cx: number, cy: number, cz: number, ex: number, ey: number, ez: number, G: M, rot: Rot, w: number, give = 0.09, bend: Float64Array | null = null, bi = 0, most = 9) {
  const dx = cx - ax, dy = cy - ay, dz = cz - az, d = size(dx, dy, dz), slack = d - (DIM.upper + DIM.fore) * 0.985; if (slack > 0) { const f = Math.min(slack, give) / d; ax += dx * f; ay += dy * f; az += dz * f; } // the shoulder gives a little
  const miss = reach(m, ua, ua + 12, ax, ay, az, cx, cy, cz, ex, ey, ez, DIM.upper, DIM.fore, -1, bend, bi, most); wrist(m, ua + 24, ua + 12, G, rot, w); return miss;
}

/** how fast elbows and knees may swing round, rad/s */
const SWING = 14, QA = new Float64Array(4), QB = new Float64Array(4), KINDS = { none: 0, reload: 1, heal: 2, bolt: 3, draw: 4, throw: 5, melee: 6 } as Record<string, number>, GR0 = new Float64Array(12);
/** what the hands are busy with, as one number */
const doing = (p: Pawn, r: Rig) => (KINDS[p.busy.k] === 3 ? 0 : KINDS[p.busy.k] ?? 0) + (p.held + 1) * 8 + (r.armed ? 64 : 0) + r.item * 128 + (p.busy.k === 'heal' ? 512 * (1 + (p.busy.id?.length ?? 0)) : 0);
/** which way a joint bends, read off the bone above it */
function remember(b: Float64Array, i: number, m: M, k: number, front: number) { b[i] = -m[k + 2] * front; b[i + 1] = -m[k + 6] * front; b[i + 2] = -m[k + 10] * front; }
/** which of the targets are angles */
const ANGLE = new Uint8Array(T.n); for (const i of [T.hipR, T.chest, T.head, T.gunR, T.look]) ANGLE[i] = ANGLE[i + 1] = ANGLE[i + 2] = 1; for (const i of [T.ftR, T.ftL]) ANGLE[i + 3] = ANGLE[i + 4] = 1;
const L = new Float64Array(12), G = new Float64Array(12), H = new Float64Array(12), NONE = { k: 'none' } as const;
const scaled = (m: M, b: number, x: number, y: number, z: number) => { for (let i = 0; i < 12; i += 4) { m[b + i] *= x; m[b + i + 1] *= y; m[b + i + 2] *= z; } };
/** how much a bag on the back is thrown about, against a weapon on its sling */ const PACK = 0.75;
/** Works out the whole figure. root: 3x3 (three rows) that turns it into the world. Returns which pose it is. */
export function poseOf(r: Rig, p: Pawn, w: Around, root: ArrayLike<number>): number {
  r.key0 = r.key < 0; const o = r.to, dt = w.dt, g = gunOf(p), away = p.busy.k === 'heal' || p.busy.k === 'throw', upright = p.state === 'ground';
  if (r.hop && !r.key0) { r.p[T.hip + 1] -= r.hop; r.p[T.ftR + 1] -= r.hop; r.p[T.ftL + 1] -= r.hop; r.hand[1] -= r.hop; r.hand[8] -= r.hop; r.hand[15] -= r.hop; } r.hop = 0;
  if (r.state !== p.state) { if (p.state === 'dead') { const x = r.dirX * Math.min(1.6, r.speed * 0.45) + r.hx, z = r.dirZ * Math.min(1.6, r.speed * 0.45) + r.hz; r.flat = r.key === 4; r.back = r.flat ? false : Math.abs(z) > 0.15 ? z > 0 : p.id % 3 === 1; r.side = Math.abs(x) > 0.2 ? (x < 0 ? 1 : -1) * (r.back ? -1 : 1) : p.id % 2 ? 1 : -1; } r.stateAt = p.state === 'dead' ? p.diedAt : r.state ? w.now : -99; r.state = p.state; }
  r.armed = upright && !!g && !away; r.item = !upright ? 0 : p.busy.k === 'heal' ? 2 : p.held >= 3 || p.busy.k === 'throw' ? 1 : 0;
  // how the weapon is carried: aimed, from the hip, or pointing down when nothing is going on
  const since = w.now - p.lastShot, hot = since < 2.2 || p.intent.fire || p.busy.k !== 'none' || p.ads > 0.02, run = r.armed && p.intent.sprint && r.speed > 4.6 && p.ads < 0.1 && p.busy.k === 'none' && since > 0.35 ? 1 : 0;
  if (r.key < 0) { r.aimed = p.ads; r.low = hot ? 0 : 1; r.run = run; } else { r.aimed += (p.ads - r.aimed) * (1 - Math.exp(-dt * 26)); r.low += ((hot ? 0 : 1) - r.low) * (1 - Math.exp(-dt * (hot ? 16 : 3.5))); if (r.low < 0.001) r.low = 0; r.run += (run - r.run) * (1 - Math.exp(-dt * 11)); if (r.run < 0.001) r.run = 0; }
  { const e = Math.exp(-13 * dt), c = r.dipV + 13 * r.dip; r.dip = (r.dip + c * dt) * e; r.dipV = (r.dipV - 13 * c * dt) * e; } const inAir = upright && !p.grounded; if (inAir) r.air += dt; else { if (r.air > 0.12 && upright) r.dipV = clamp(-r.fall, 0, 11) * 0.85; r.air = 0; } r.fell = inAir || r.key === 1 ? r.fall : 0; r.fall = p.vel.y;
  { const k = 1 - Math.exp(-dt * (w.now - p.lastHurt < 0.07 ? 38 : 10)), on = w.now - p.lastHurt < 0.07 && p.lastHurt > 0 ? 0.3 : 0; r.fx += (r.hx * on - r.fx) * k; r.fz += (-r.hz * on - r.fz) * k; } r.palm = 0;
  const was = r.key, walks = was === 2 || was === 3, begin = was < 0 ? 2 : walks ? 0 : 1; let key = 0, over = 0.22; const dead = w.now - p.diedAt;
  switch (p.state) {
    case 'ground': if (p.move && p.move.k === 'roll') { key = 12; over = 0.17; rollPose(r, p, w, o); } else if (p.move && p.move.k === 'vault') { key = 13; over = 0.15; vaultPose(r, p, w, o, was !== 13); } else if (inAir && (r.air > 0.07 || p.vel.y > 1.5)) { key = 1; over = 0.18; airborne(r, p, w, o); } else if (p.stance === 'prone') { key = 4; over = 0.42; prone(r, p, w, o); } else { key = p.stance === 'crouch' ? 3 : 2; over = walks ? 0.24 : was === 12 ? 0.2 : was === 13 || was === 1 ? 0.18 : was === 4 ? 0.45 : 0.3; onFoot(r, p, w, o, w.far && !walks ? 2 : begin); } break;
    case 'freefall': set3(o, T.look, w.pitch, 0, 0); key = 5; over = 0.5; freefall(r, p, w, o); break;
    case 'chute': set3(o, T.look, w.pitch, 0, 0); key = 6; over = 0.35; underChute(r, p, w, o); break;
    case 'swim': if (p.move && p.move.k === 'vault') { key = 13; over = 0.2; vaultPose(r, p, w, o, was !== 13); break; } key = 7; over = 0.4; swimming(r, p, w, o); break;
    case 'vehicle': key = 8; over = 0.01; set3(o, T.look, w.pitch, 0, 0); seated(r, p, w, o, false); break;
    case 'plane': key = 9; over = 0.01; set3(o, T.look, w.pitch, 0, 0); seated(r, p, w, o, true); break;
    case 'dead': { const first = dead < 0.2 && !r.flat; key = first ? 10 : 11; over = first ? 0.32 : r.flat ? 0.4 : 0.5; fallen(r, o, first ? 0 : 1); break; }
  }
  // A new pose starts from where the body is: what is left between the two dies away while the new one already moves. Feet that walk look after themselves
  const P = r.p, turned = r.key !== key, hands = !r.key0 && doing(p, r) !== r.did; let begun = false;
  if ((turned || hands) && !r.key0 && !w.far && !(key === 11 && dead > 1)) { begun = true; r.over = turned ? over : Math.max(0.22, r.over * (1 - r.blend)); r.blend = 0; } else if (turned) r.blend = 1; r.key = key;
  // The first picture goes on as before; the second one knows how fast the new pose moves, and from there the difference in place and in speed both die away
  if (begun) { const mine = key === 2 || key === 3; for (let i = 0; i < T.n; i++) { const own = mine && i >= T.ftR && i < T.haR || hands && (i >= T.haR && i < T.elR || i === T.wR || i === T.wL); let d = own ? 0 : r.p[i] + r.vel[i] * dt - o[i]; if (ANGLE[i]) d = wrapAngle(d); r.from[i] = d; r.old[i] = o[i]; if (own) r.vel[i] = NaN; P[i] = o[i] + d; } r.young = true; }
  else if (r.blend < 1) {
    if (r.young && dt > 0) { r.young = false; for (let i = 0; i < T.n; i++) { let d = o[i] - r.old[i]; if (ANGLE[i]) d = wrapAngle(d); const v = r.vel[i]; r.push[i] = v === v ? clamp(v - d / dt, ANGLE[i] ? -14 : -7, ANGLE[i] ? 14 : 7) : 0; } }
    r.blend = Math.min(1, r.blend + dt / r.over); const b = r.blend, k = 1 - b * b * (3 - 2 * b), h = r.over * b * (1 - b) * (1 - b), k2 = key === 11 && !r.flat ? 1 - b * b * (2.2 - 1.2 * b) : k; for (let i = 0; i < T.n; i++) { const x = o[i] + r.from[i] * k2 + r.push[i] * h; if (dt > 0) { let d = x - P[i]; if (ANGLE[i]) d = wrapAngle(d); r.vel[i] = d / dt; } P[i] = x; }
  } else { if (dt > 0) for (let i = 0; i < T.n; i++) { let d = o[i] - P[i]; if (ANGLE[i]) d = wrapAngle(d); r.vel[i] = r.key0 ? 0 : d / dt; } P.set(o); }

  const m = r.m; euler(m, 0, P[3], P[4], P[5], P[0], P[1], P[2]); euler(L, 0, P[6], P[7], P[8], 0, DIM.spine, 0); mul(m, 12, m, 0, L, 0); at(m, 12, 0, DIM.neck, 0.012); const nx = pt[0], ny = pt[1], nz = pt[2]; euler(m, 24, P[9], P[10], P[11], nx, ny, nz);
  // what lies over a vest, and what is fixed to a helmet
  const on = p.state === 'dead' && r.worn || p.inv, v = on.vest ? +on.vest.id[4] : 0, h = on.helmet ? +on.helmet.id[6] : 0, ou = B.outer * 12, cr = B.crown * 12; for (let k = 0; k < 12; k++) { m[ou + k] = m[12 + k]; m[cr + k] = m[24 + k]; } scaled(m, ou, 1, 1, OUTER[v]); if (h > 1) { const s = CROWN[h], q = CROWN_Y * (1 - s); m[cr + 3] += m[cr + 1] * q; m[cr + 7] += m[cr + 5] * q; m[cr + 11] += m[cr + 9] * q; scaled(m, cr, s, s, s); }
  { const on = key === 2 || key === 3 ? st.go : 0, k = 1 - Math.exp(-22 * dt), P = st.P, late = 1.1; r.flapY += (-Math.cos(2 * (P - st.low * 2 * Math.PI) - late) * on * (0.004 + 0.012 * (st.w1 + st.w2)) - r.dip * 0.15 - r.flapY) * k; r.flapR += (-Math.cos(P + 0.38 - late) * on * st.dir * (0.02 + 0.06 * (st.w1 + st.w2)) + r.bank.x * on * 0.2 - r.flapR) * k; }
  { const c = Math.cos(r.flapR * PACK), n = Math.sin(r.flapR * PACK), b = B.pack * 12; for (let k = 0; k < 12; k += 4) { const x = m[12 + k], y = m[13 + k]; m[b + k] = x * c + y * n; m[b + k + 1] = y * c - x * n; m[b + k + 2] = m[14 + k]; m[b + k + 3] = m[15 + k] + x * 0.35 * n + y * (r.flapY * PACK + 0.35 * (1 - c)); } } // the bag swings about the straps over the shoulders
  r.tame = key !== 2 && key !== 3 || r.slow > 0 ? 0 : r.key0 ? 1 : Math.min(1, r.tame + dt * 3.5);
  for (let i = 0; i < 2; i++) { const s = i ? -1 : 1, f = i ? T.ftL : T.ftR, k = i ? T.knL : T.knR, th = (i ? B.thL : B.thR) * 12; at(m, 0, s * DIM.hip, 0, 0); if (r.tame > 0) tame(P, f, pt[0], pt[1], pt[2], r.tame, 0.17 + 0.16 * clamp(Math.abs(r.slope), 0, 1)); reach(m, th, th + 12, pt[0], pt[1], pt[2], P[f], P[f + 1], P[f + 2], P[k], P[k + 1], P[k + 2], DIM.thigh, DIM.shin, 1, r.key0 ? null : r.bend, 6 + i * 3, (key === 12 ? 30 : SWING) * dt + 0.005); if (r.key0) remember(r.bend, 6 + i * 3, m, th, 1); euler(m, th + 24, P[f + 3], P[f + 4], 0, end[0], end[1], end[2]); }
  // the weapon hangs on the base of the neck and turns with the look
  const wr = P[T.wR], wl = P[T.wL], held = !!g && (wr > 0.01 || wl > 0.01); r.miss = r.act = 0; r.magOut = false; const q = grips;
  if (held) {
    moveOf(g!.id, w.far && p.busy.k === 'none' ? NONE : p.busy, w.far ? 9 : since, mv, p.busy.k === 'none' ? 0 : p.busy.t - w.busy); r.act = mv.act; r.magOut = !mv.mag; const look = P[T.look], gy = P[T.gun + 1] + mv.y, gz = P[T.gun + 2] + mv.z;
    euler(L, 0, look, P[T.look + 1], P[T.look + 2], 0, 0, 0); { const q = at(L, 0, P[T.gun] + mv.x, gy, gz); L[3] = nx + q[0]; L[7] = ny + q[1]; L[11] = nz + q[2]; } euler(H, 0, P[T.gunR] + mv.pitch, P[T.gunR + 1] + mv.yaw, P[T.gunR + 2] + mv.roll, 0, 0, 0); mul(G, 0, L, 0, H, 0); 
  }
  // hands that begin something new start from where they are, and the weapon goes with the right one
  const now2 = doing(p, r), H0 = r.hand; if (r.key0) { r.carry = 1; r.did = now2; } const start = r.did !== now2; if (start) { r.did = now2; r.carry = 0; r.over2 = p.busy.k === 'none' ? 0.24 : p.busy.k === 'melee' ? 0.09 : 0.19; } else if (r.carry < 1) r.carry = Math.min(1, r.carry + dt / r.over2); const rest1 = 1 - r.carry * r.carry * (3 - 2 * r.carry), push1 = start || r.carry >= 1 ? 0 : r.over2 * r.carry * (1 - r.carry) * (1 - r.carry), HV = r.handV, HO = r.handOld, HP = r.handPush, second = r.handYoung && !start && dt > 0; if (start) r.handYoung = true; else if (second) r.handYoung = false;
  if (held) {
    const E = r.left; if (start) { // the same weapon goes on from where it was; a new one appears in the hand
      if (r.had !== g!.id) { gripsOn(G, g!, mv); for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) GR0[a * 4 + b] = G[a * 4] * q.rr[b] + G[a * 4 + 1] * q.rr[3 + b] + G[a * 4 + 2] * q.rr[6 + b]; toQuat(GR0, 0, QA, 0); between2(H0, 3, QA, 0, QB, 0); const R = part(QB, 0, 1), x = G[3] - q.rx, y = G[7] - q.ry, z = G[11] - q.rz; for (let k = 0; k < 12; k++) GR0[k] = G[k]; turnBy(R, GR0, 0); part(QB, 0, 1); H0[14] = H0[0] + R[0] * x + R[1] * y + R[2] * z; H0[15] = H0[1] + R[3] * x + R[4] * y + R[5] * z; H0[16] = H0[2] + R[6] * x + R[7] * y + R[8] * z; toQuat(GR0, 0, H0, 17); }
      toQuat(G, 0, QA, 0); between2(H0, 17, QA, 0, E, 17); for (let k = 0; k < 3; k++) { HO[6 + k] = G[k * 4 + 3]; E[14 + k] = H0[14 + k] + HV[6 + k] * dt - G[k * 4 + 3]; }
    }
    if (rest1 > 0) { turnBy(part(E, 17, rest1), G, 0); for (let k = 0; k < 3; k++) { if (second) HP[6 + k] = clamp(HV[6 + k] - (G[k * 4 + 3] - HO[6 + k]) / dt, -5, 5); G[k * 4 + 3] += E[14 + k] * rest1 + HP[6 + k] * push1; } }
    for (let k = 0; k < 3; k++) { const x = G[k * 4 + 3]; if (dt > 0) HV[6 + k] = r.had === g!.id ? (x - H0[14 + k]) / dt : 0; H0[14 + k] = x; } toQuat(G, 0, H0, 17); r.had = g!.id; gripsOn(G, g!, mv); for (let k = 0; k < 12; k++) r.gun[k] = G[k];
  } else r.had = '';
  for (let i = 0; i < 2; i++) {
    const s = i ? -1 : 1, ho = i ? T.haL : T.haR, e = i ? T.elL : T.elR, k = held ? (i ? wl : wr) : 0; let cx = nx + P[ho], cy = ny + P[ho + 1], cz = nz + P[ho + 2]; if (k > 0) { cx += ((i ? q.lx : q.rx) - cx) * k; cy += ((i ? q.ly : q.ry) - cy) * k; cz += ((i ? q.lz : q.rz) - cz) * k; }
    if (r.palm > 0 && (i || r.palms > 1)) { const dx = r.ledge[0] - w.x, dz = r.ledge[2] - w.z, c = Math.cos(w.yaw), n = Math.sin(w.yaw), a = r.palm; cx += (dx * c - dz * n + s * 0.2 - cx) * a; cy += (r.ledge[1] + 0.05 - w.y - cy) * a; cz += (dx * n + dz * c - cz) * a; }
    // the hand itself: turned like the forearm or the weapon, then what is left from before
    at(m, 12, s * DIM.shoulderX, DIM.shoulderY, 0.004); const ax = pt[0], ay = pt[1], az = pt[2]; const ua = (i ? B.uaL : B.uaR) * 12, ho2 = ua + 24, b = r.key0 ? null : r.bend, most = (key === 12 ? 45 : SWING) * dt + 0.005, j = i * 7, E = r.left, tx = cx, ty = cy, tz = cz, hv = i * 3; if (second) { HP[hv] = clamp(HV[hv] - (cx - HO[hv]) / dt, -6, 6); HP[hv + 1] = clamp(HV[hv + 1] - (cy - HO[hv + 1]) / dt, -6, 6); HP[hv + 2] = clamp(HV[hv + 2] - (cz - HO[hv + 2]) / dt, -6, 6); } if (!start && rest1 > 0) { cx += E[j] * rest1 + HP[hv] * push1; cy += E[j + 1] * rest1 + HP[hv + 1] * push1; cz += E[j + 2] * rest1 + HP[hv + 2] * push1; }
    { const free = Math.max(1 - k, rest1), near2 = Math.max(0, 0.26 - size(cx - ax, cy - ay, cz - az)); if (!start && free > 0) cz -= near2 * near2 * 3.5 * free; } /* a hand goes past the shoulder in front of it, never through it: there the arm would flip */
    if (start) { HO[hv] = cx; HO[hv + 1] = cy; HO[hv + 2] = cz; cx = H0[j] + HV[hv] * dt; cy = H0[j + 1] + HV[hv + 1] * dt; cz = H0[j + 2] + HV[hv + 2] * dt; } const miss = armTo(m, ua, ax, ay, az, cx, cy, cz, P[e], P[e + 1], P[e + 2], G, i ? q.lr : q.rr, k, 0.09, b, i * 3, most);
    if (start) { toQuat(m, ho2, QA, 0); between2(H0, j + 3, QA, 0, E, j + 3); E[j] = cx - tx; E[j + 1] = cy - ty; E[j + 2] = cz - tz; }
    if (rest1 > 0) turnBy(part(E, j + 3, rest1), m, ho2); if (r.key0) remember(r.bend, i * 3, m, ua, -1); toQuat(m, ho2, H0, j + 3); for (let k = 0; k < 3; k++) { const x = m[ho2 + k * 4 + 3]; if (dt > 0) HV[hv + k] = r.key0 ? 0 : (x - H0[j + k]) / dt; H0[j + k] = x; } if (k > 0.9 && miss > r.miss) r.miss = miss;
  }
  const ch = B.chute * 12;
  if (p.state === 'chute') { r.chute = r.stateAt < 0 ? 1 : smooth(0, 1.25, w.now - r.stateAt); const k = r.chute, wob = Math.sin(w.t * 2.1 + r.row) * 0.03; euler(m, ch, 0.06 + wob - (1 - k) * 0.5, 0, r.lean * 0.75 + wob * 0.6, nx, ny - 0.02, nz + 0.02); scaled(m, ch, 0.07 + 0.93 * k * k, 0.35 + 0.65 * Math.min(1, k * 1.8), 0.2 + 0.8 * k); }
  else if (r.chute > 0) { r.chute -= dt * 0.75; const k = Math.max(0, r.chute); euler(m, ch, 0.06 + (1 - k) * 1.1, 0, 0.1, 0, 1.4 * k - (1 - k) * 0.4, (1 - k) * 2.2); scaled(m, ch, 0.5 + 0.5 * k, 0.25 + 0.75 * k * k, 0.6 + 0.4 * k); } // let go: it sinks to the ground behind and is gone
  for (let i = 0; i < BONES; i++) if (i !== B.chute || r.chute > 0) turn(m, i * 12, root); if (held) turn(r.gun, 0, root); return key;
}
function turn(m: Float32Array, i: number, R: ArrayLike<number>) { for (let c = 0; c < 4; c++) { const x = m[i + c], y = m[i + 4 + c], z = m[i + 8 + c]; m[i + c] = R[0] * x + R[1] * y + R[2] * z; m[i + 4 + c] = R[3] * x + R[4] * y + R[5] * z; m[i + 8 + c] = R[6] * x + R[7] * y + R[8] * z; } }
/** Moves the walk on. dx, dz: how far the person really went since last time. w must already hold where they are now */
export function advance(r: Rig, p: Pawn, dx: number, dz: number, dt: number, w: Around = STAND) {
  if (dt <= 0) { r.moved = 0; r.dip = r.dipV = 0; r.offY = r.slope = 0; r.lastY = w.y; r.vx = p.vel.x; r.vz = p.vel.z; r.speed = Math.min(9, size(r.vx, r.vz)); if (r.speed > 0.1) { const c = Math.cos(w.yaw), s = Math.sin(w.yaw); r.dirX = (r.vx * c - r.vz * s) / r.speed; r.dirZ = (r.vx * s + r.vz * c) / r.speed; } r.swing = smooth(0.12, 0.8, r.speed); r.phase = phaseOf(r, p, w); return; }
  const d = size(dx, dz), c = Math.cos(w.yaw), s = Math.sin(w.yaw); r.speed = near(r.speed, Math.min(d / dt, 9), 22, dt);
  // how the speed changes, softened: for leaning
  const nx = near(r.vx, clamp(dx / dt, -9, 9), 14, dt), nz = near(r.vz, clamp(dz / dt, -9, 9), 14, dt), ax = (nx - r.vx) / dt, az = (nz - r.vz) / dt; r.vx = nx; r.vz = nz; { const l = size(nx, nz); if (l > 0.12) { r.dirX = (nx * c - nz * s) / l; r.dirZ = (nx * s + nz * c) / l; } } r.ax = near(r.ax, ax * c - az * s, 9, dt); r.az = near(r.az, ax * s + az * c, 9, dt); r.still = d / dt < 0.1 ? r.still + dt : 0; r.swing = near(r.swing, smooth(0.12, 0.8, r.speed), 10, dt);
  // stairs: the body does not jump with the feet of the simulation
  const dy = w.y - r.lastY; r.lastY = w.y; r.hop = r.state && (p.state === 'swim') !== (r.state === 'swim') && Math.abs(dy) > 0.12 ? dy - p.vel.y * dt : 0; if (p.state === 'ground' && p.grounded && Math.abs(dy) < 1.2 && r.air <= 0 && r.key !== 13) { r.slope = near(r.slope, dy / dt, 12, dt); r.offY = clamp(r.offY + r.slope * dt - dy, -0.45, 0.45); } else r.slope = 0; r.offY = near(r.offY, 0, 7, dt);
  if (p.state === 'swim' && r.speed < 0.35) { r.moved = dt * 0.3; r.phase = (r.phase + r.moved) % 1; return; }
  const ph = phaseOf(r, p, w); let m = ph - r.phase; m -= Math.round(m); if (p.state === 'swim') { r.moved = clamp(m, 0, dt * 2.5); r.phase = (r.phase + r.moved) % 1; return; } r.moved = r.speed > 0.12 && m > 0 && m < 0.45 ? m : 0; r.phase = ph;
}
