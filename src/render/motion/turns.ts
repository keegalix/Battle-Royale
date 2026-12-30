// Turns as quaternions and as rows of 3x4 matrices: for carrying a hand over from what it was doing to what it does next. Nothing allocated while running.
import { size } from './ease.ts';
type M = Float32Array | Float64Array | number[];
/** x, y, z, w of a turn given as rows of three in a 3x4 */
export function toQuat(m: M, i: number, o: Float64Array, k: number) {
  const a = m[i], b = m[i + 5], c = m[i + 10], t = a + b + c; let x, y, z, w; if (t > 0) { const s = Math.sqrt(t + 1) * 2; w = s / 4; x = (m[i + 9] - m[i + 6]) / s; y = (m[i + 2] - m[i + 8]) / s; z = (m[i + 4] - m[i + 1]) / s; }
  else if (a > b && a > c) { const s = Math.sqrt(1 + a - b - c) * 2; w = (m[i + 9] - m[i + 6]) / s; x = s / 4; y = (m[i + 1] + m[i + 4]) / s; z = (m[i + 2] + m[i + 8]) / s; } else if (b > c) { const s = Math.sqrt(1 + b - a - c) * 2; w = (m[i + 2] - m[i + 8]) / s; x = (m[i + 1] + m[i + 4]) / s; y = s / 4; z = (m[i + 6] + m[i + 9]) / s; } else { const s = Math.sqrt(1 + c - a - b) * 2; w = (m[i + 4] - m[i + 1]) / s; x = (m[i + 2] + m[i + 8]) / s; y = (m[i + 6] + m[i + 9]) / s; z = s / 4; }
  const l = 1 / (size(x, y, z, w) || 1); o[k] = x * l; o[k + 1] = y * l; o[k + 2] = z * l; o[k + 3] = w * l;
}
/** a times the inverse of b */
export function between2(a: Float64Array, i: number, b: Float64Array, j: number, o: Float64Array, k: number) { const x = a[i], y = a[i + 1], z = a[i + 2], w = a[i + 3], X = -b[j], Y = -b[j + 1], Z = -b[j + 2], W = b[j + 3]; const ox = w * X + x * W + y * Z - z * Y, oy = w * Y - x * Z + y * W + z * X, oz = w * Z + x * Y - y * X + z * W, ow = w * W - x * X - y * Y - z * Z, s = ow < 0 ? -1 : 1; o[k] = ox * s; o[k + 1] = oy * s; o[k + 2] = oz * s; o[k + 3] = ow * s; }
const R = new Float64Array(9), Q = new Float64Array(9);
/** part k of a small turn q, as rows of three in the shared answer */
export function part(q: Float64Array, i: number, k: number): Float64Array {
  const w0 = Math.min(1, q[i + 3]), half = Math.acos(w0), n = Math.sin(half), s = n < 1e-6 ? k : Math.sin(half * k) / n, x = q[i] * s, y = q[i + 1] * s, z = q[i + 2] * s, w = n < 1e-6 ? 1 : Math.cos(half * k);
  R[0] = 1 - 2 * (y * y + z * z); R[1] = 2 * (x * y - w * z); R[2] = 2 * (x * z + w * y); R[3] = 2 * (x * y + w * z); R[4] = 1 - 2 * (x * x + z * z); R[5] = 2 * (y * z - w * x); R[6] = 2 * (x * z - w * y); R[7] = 2 * (y * z + w * x); R[8] = 1 - 2 * (x * x + y * y); return R;
}
/** turns the turning part of a 3x4 by rows of three */
export function turnBy(r: Float64Array, m: M, i: number) { for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) Q[a * 3 + b] = r[a * 3] * m[i + b] + r[a * 3 + 1] * m[i + 4 + b] + r[a * 3 + 2] * m[i + 8 + b]; for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) m[i + a * 4 + b] = Q[a * 3 + b]; }
const A4 = new Float64Array(12), Q4 = new Float64Array(12);
/** between two turns given as rows of three, t from a to b, into o. Goes the short way round at an even speed */
export function mixTurn(a: readonly number[], b: readonly number[], t: number, o: number[]): readonly number[] {
  if (t <= 0) return a; if (t >= 1) return b; for (let k = 0; k < 9; k++) A4[k + (k / 3 | 0)] = b[k]; toQuat(A4, 0, Q4, 0); for (let k = 0; k < 9; k++) A4[k + (k / 3 | 0)] = a[k]; toQuat(A4, 0, Q4, 4); between2(Q4, 0, Q4, 4, Q4, 8); turnBy(part(Q4, 8, t), A4, 0); for (let k = 0; k < 9; k++) o[k] = A4[k + (k / 3 | 0)]; return o;
}

/** Carries one thing over from what it did to what it does now: at a change it goes on from the same place with the same speed, and the difference dies away. One for each hand and for the weapon. */
export class Carry {
  private at = new Float64Array(3); private q = new Float64Array(4); private dp = new Float64Array(3); private dq = new Float64Array(4); private v = new Float64Array(3); private push = new Float64Array(3); private old = new Float64Array(3); private now = new Float64Array(4); private known = false;
  readonly p = new Float64Array(3);
  forget() { this.known = false; this.v.fill(0); this.push.fill(0); this.dp.fill(0); this.dq.fill(0); this.dq[3] = 1; }
  /** the place, into p. first: the picture on which the change happens, second: the one after. k: how much is left, h: how much of the speed */
  place(x: number, y: number, z: number, first: boolean, second: boolean, k: number, h: number, dt: number) {
    const p = this.p, was = this.at; p[0] = x; p[1] = y; p[2] = z; if (!this.known) { was.set(p); this.v.fill(0); return p; }
    for (let i = 0; i < 3; i++) { const to = p[i]; if (first) { this.old[i] = to; this.push[i] = 0; this.dp[i] = was[i] + this.v[i] * dt - to; p[i] = to + this.dp[i]; } else if (k > 0) { if (second && dt > 0) { const u = this.v[i] - (to - this.old[i]) / dt; this.push[i] = u > 5 ? 5 : u < -5 ? -5 : u; } p[i] = to + this.dp[i] * k + this.push[i] * h; } if (dt > 0) this.v[i] = (p[i] - was[i]) / dt; was[i] = p[i]; } return p;
  }
  /** the turn, in place in a 3x4 of rows */
  turn(m: M, i: number, first: boolean, k: number) { if (this.known && first) { toQuat(m, i, this.now, 0); between2(this.q, 0, this.now, 0, this.dq, 0); } if (this.known && k > 0) turnBy(part(this.dq, 0, k), m, i); toQuat(m, i, this.q, 0); this.known = true; }
}
