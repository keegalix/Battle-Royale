// The rhythm of a stride: how far hips, chest, arms and weapon are through it, and how much each of them does at a walk, a jog and a sprint. Worked out once per person and picture, read by the legs, the body and the hands.
// Phase 0: the right foot lands, 0.5: the left one (that is when the steps are heard). An arm goes with the leg of the other side.
import { clamp, smooth, wrapAngle } from '../../shared/math.ts';
import type { Pawn } from '../../shared/types.ts';
import { stepLength } from '../../sim/moves.ts';
import type { Around, Rig } from '../models/pose.ts';
import { near } from './ease.ts';

type By = readonly [number, number, number];
/** every one at a walk (2 m/s and less), a jog (4.2) and a sprint (6.4) */
export const RUN = {
  stay: [0.88, 0.84, 0.88],       // m of the way that a foot stays on the ground
  front: [0.43, 0.34, 0.33],      // share of that in front of the hips as it lands
  lift: [0.06, 0.3, 0.44],        // m that the heel is thrown up behind
  apart: [0.09, 0.062, 0.048],    // m of a foot from the middle line
  heel: [0.32, 0.2, 0.07],        // toes up as it lands, radians: a sprint lands on the middle of the foot
  toe: [0.62, 1, 1.08],           // heel up as it leaves, radians
  hips: [0, -0.03, -0.038],       // m that the hips are carried lower than at a stroll
  bob: [0.013, 0.03, 0.036],      // m up and down to each side of that, twice in a stride
  side: [0.022, 0.028, 0.02],     // m of the hips over the foot that stands
  turn: [0.09, 0.15, 0.2],        // hips turned with the leg in front, radians
  drop: [0.05, 0.11, 0.1],      // hips dropped on the side that swings, radians
  twist: [0.1, 0.29, 0.37],       // shoulders turned against the hips, radians
  tilt: [0.02, 0.12, 0.135],      // shoulder dipped over the foot that stands, radians
  nod: [0.004, 0.022, 0.028],     // chest forward at each landing, radians
  lean: [0.04, 0.15, 0.27],       // forwards as a whole, radians
  // the empty arm, from right back to right in front: upper arm against straight down, bend of the elbow, how far it stands off and how far the hand comes in
  upBack: [-0.42, -0.95, -1.15], upFront: [0.26, 0.24, 0.5], bendBack: [0.22, 1.5, 1.45], bendFront: [0.42, 1.8, 2.05], offBack: [0.16, 0.42, 0.46], offFront: [0.12, 0.16, 0.1], inn: [0, 0.3, 0.42],
} as const satisfies Record<string, By>;
/** carrying a weapon or a grenade: place from the base of the neck (m), then turn (radians). And how much it is thrown about by the steps: sideways, up and down, turning, rolling, nodding */
export const CARRY = {
  longJog: [0.125, -0.36, -0.2, -0.36, 0.98, 0.16], longRun: [0.085, -0.255, -0.215, 0.46, 1.0, 0.1], longSway: [[0.024, 0.017, 0.1, 0.08, 0.06], [0.034, 0.02, 0.13, 0.11, 0.075]],
  shortJog: [0.075, -0.27, -0.33, -0.5, 0.3, 0.05], shortSway: [0.02, 0.014, 0.08, 0.06, 0.07],
  late: 0.75,                     // radians of the stride that the weapon comes behind the body
  heavy: { wasp: 0.8, hornet: 0.85, falcon: 1, sable: 1.05, heron: 1.05, osprey: 1.1, marsh: 1.1, drake: 1.1, goshawk: 1.25, condor: 1.35 } as Record<string, number>,   // times all of that
  vest: 0.075,                    // m further from the chest over the thickest vest
};
/** what holds for the person being posed right now */
export const st = { /** share of a walk, a jog, a sprint */ w0: 1, w1: 0, w2: 0, /** 1 forwards, 0 sideways, -1 backwards */ ahead: 1, /** the same, eased and full sooner: which way arms and hips swing */ dir: 1, /** m for both feet, m that one stays down, its share of the time */ S: 1, A: 0.5, D: 0.5, /** radians of the stride */ P: 0, /** phase of the lowest point */ low: 0.15, /** 0 standing, 1 moving */ go: 0, /** how freely the upper body moves: less behind raised sights */ free: 1, bob: 0, side: 0, turn: 0, drop: 0, twist: 0, tilt: 0, nod: 0, /** m that the hips are away from the middle of the person */ hipX: 0, hipZ: 0 };
export const by = (k: By) => k[0] * st.w0 + k[1] * st.w1 + k[2] * st.w2;
const TAU = Math.PI * 2;
export function stride(r: Rig, p: Pawn, w: Around, c: number, fresh: boolean) {
  const v = r.speed, bd = wrapAngle(w.body - w.yaw), ahead = -r.dirZ * Math.cos(bd) - r.dirX * Math.sin(bd), on = Math.max(0, r.dirW = fresh ? ahead : near(r.dirW, ahead, 16, w.dt)), to1 = smooth(2, 3.7, v) * (0.45 + 0.55 * on) * (1 - c), a = r.jog = fresh ? to1 : near(r.jog, to1, 14, w.dt), b = smooth(4.4, 6.2, v) * on, side = Math.sqrt(Math.max(0, 1 - ahead * ahead));
  r.sit = fresh ? c : near(r.sit, c, 14, w.dt); st.w0 = 1 - a; st.w2 = a * b; st.w1 = a - st.w2; st.ahead = ahead; st.S = 2 * stepLength(p.stance === 'prone' ? 'crouch' : p.stance, v, ahead); st.A = Math.min((by(RUN.stay) - 0.24 * c) * (1 - 0.3 * side), 0.6 * st.S); st.D = st.A / st.S; st.low = 0.6 * st.D; st.go = r.swing;
  const P = st.P = r.phase * TAU, go = st.go, k = go * (1 - 0.45 * c), armed = r.armed ? 1 - r.low : 0, free = st.free = (1 - 0.45 * armed) * (1 - 0.75 * r.aimed), dir = st.dir = clamp(r.dirW * 1.6, -1, 1), leg = Math.cos(P + 0.06 * TAU), stand = Math.cos(P - 0.14 * TAU);
  st.bob = -Math.cos(2 * (P - st.low * TAU)) * by(RUN.bob) * k; st.side = stand * by(RUN.side) * k; st.turn = leg * by(RUN.turn) * k * dir; st.drop = stand * by(RUN.drop) * k;
  st.twist = -Math.cos(P + 0.06 * TAU - 0.3) * by(RUN.twist) * k * dir * free; st.tilt = -Math.cos(P - 0.14 * TAU - 0.25) * by(RUN.tilt) * k * free; st.nod = -Math.cos(2 * (P - st.low * TAU) - 0.5) * by(RUN.nod) * k * free;
}
/** 0..1 how far the arm of a side is in front, `late` radians behind */
export const armAt = (left: number, late: number) => 0.5 + 0.5 * (left ? 1 : -1) * Math.cos(st.P + 0.08 * TAU - late) * st.dir * st.go;
/** the way of a foot from where it leaves to where it lands, 0..1: it hurries off and is set down softly, so that it neither trails behind nor is flung ahead */
const UP = 0.13, DOWN = 0.2, V = 1 / (1 - (UP + DOWN) / 2);
export const hurry = (n: number) => n < UP ? V * n * n / (2 * UP) : n < 1 - DOWN ? V * (n - UP / 2) : 1 - V * (1 - n) * (1 - n) / (2 * DOWN);
/** height of the heel on that way: thrown up early, then the knee carries it forward */
export const kick = (n: number) => n <= 0 || n >= 1 ? 0 : Math.pow(n, 1.2) * Math.pow(1 - n, 1.9) * 7.93;
