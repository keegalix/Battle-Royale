// Easing that does not depend on the frame rate, springs, and values that only change once per simulation step. No three.js, nothing allocated while running.
import { lerp, wrapAngle } from '../../shared/math.ts';

/** exponential approach: k is how many times per second the rest shrinks by e */
export const near = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt));
/** length of a vector (Math.hypot makes rubbish on every call) */
export const size = (a: number, b: number, c = 0, d = 0) => Math.sqrt(a * a + b * b + c * c + d * d);
/** straight approach at a steady speed */
export const toward = (a: number, b: number, most: number) => a < b ? Math.min(b, a + most) : Math.max(b, a - most);
/** 0..1 with no speed at both ends, and one with no acceleration there either */
export const ease = (t: number) => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
export const ease5 = (t: number) => t <= 0 ? 0 : t >= 1 ? 1 : t * t * t * (t * (6 * t - 15) + 10);
/** up from a to b, down again from c to d */
export const bump = (a: number, b: number, c: number, d: number, t: number) => ease((t - a) / (b - a)) * (1 - ease((t - c) / (d - c)));

/** A spring that can be pushed. w: how stiff (per second), z: 1 comes to rest without swinging, less swings. Exact for any dt. */
export interface Spring { x: number; v: number }
export const spring = (x = 0): Spring => ({ x, v: 0 });
export function springTo(s: Spring, to: number, w: number, dt: number, z = 1): number {
  if (dt <= 0) return s.x; const d = s.x - to;
  if (z >= 0.999) { const e = Math.exp(-w * dt), c = s.v + w * d; s.x = to + (d + c * dt) * e; s.v = (s.v - w * c * dt) * e; }
  else { const q = w * Math.sqrt(1 - z * z), e = Math.exp(-z * w * dt), c = Math.cos(q * dt), n = Math.sin(q * dt), b = (s.v + z * w * d) / q; s.x = to + e * (d * c + b * n); s.v = e * (s.v * c - (z * w * b + q * d) * n); }
  return s.x;
}
/** The value of something the simulation sets once per step, between the last two steps. */
export interface Stepped { was: number; is: number }
export const stepped = (x = 0): Stepped => ({ was: x, is: x });
/** fresh: the simulation has moved on since the last call */
export function between(s: Stepped, x: number, fresh: boolean, alpha: number) { if (fresh) { s.was = s.is; s.is = x; } return lerp(s.was, s.is, alpha); }
export function betweenAngle(s: Stepped, x: number, fresh: boolean, alpha: number) { if (fresh) { s.was = s.is; s.is = x; } return s.was + wrapAngle(s.is - s.was) * alpha; }
export const setStepped = (s: Stepped, x: number) => { s.was = s.is = x; };
