// Small maths helpers and the seeded random generator. No browser code.
export interface Vec3 { x: number; y: number; z: number }
export const v3 = (x = 0, y = 0, z = 0): Vec3 => ({ x, y, z });
export const setV = (o: Vec3, x: number, y: number, z: number): Vec3 => { o.x = x; o.y = y; o.z = z; return o; };
export const copyV = (o: Vec3, a: Vec3): Vec3 => { o.x = a.x; o.y = a.y; o.z = a.z; return o; };
export const clamp = (x: number, a: number, b: number) => x < a ? a : x > b ? b : x;
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const dist2 = (ax: number, az: number, bx: number, bz: number) => Math.hypot(ax - bx, az - bz);
export const dist3 = (a: Vec3, b: Vec3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
export const TAU = Math.PI * 2;
/** Wraps an angle to -PI..PI. */
export const wrapAngle = (a: number) => { a = (a + Math.PI) % TAU; return (a < 0 ? a + TAU : a) - Math.PI; };
export const lerpAngle = (a: number, b: number, t: number) => a + wrapAngle(b - a) * t;
/** Yaw 0 looks along -z, positive yaw turns left (same as three.js rotation.y). */
export const dirFrom = (yaw: number, pitch: number, o: Vec3): Vec3 => { const c = Math.cos(pitch); o.x = -Math.sin(yaw) * c; o.y = Math.sin(pitch); o.z = -Math.cos(yaw) * c; return o; };
export const yawTo = (fx: number, fz: number, tx: number, tz: number) => Math.atan2(-(tx - fx), -(tz - fz));

/** Seeded random numbers (sfc32). Everything that affects a match must use one of these, never Math.random. */
export class Rng {
  private a: number; private b: number; private c: number; private d = 1;
  constructor(seed: number) { this.a = 0x9e3779b9 ^ seed; this.b = 0x243f6a88 ^ Math.imul(seed, 0x85ebca6b); this.c = 0xb7e15162; for (let i = 0; i < 15; i++) this.next(); }
  /** 0 <= x < 1 */
  next(): number { const t = (((this.a + this.b) | 0) + this.d) | 0; this.d = (this.d + 1) | 0; this.a = this.b ^ (this.b >>> 9); this.b = (this.c + (this.c << 3)) | 0; this.c = (this.c << 21) | (this.c >>> 11); this.c = (this.c + t) | 0; return (t >>> 0) / 4294967296; }
  range(a: number, b: number) { return a + (b - a) * this.next(); }
  /** Whole number, a and b included. */
  int(a: number, b: number) { return a + Math.floor(this.next() * (b - a + 1)); }
  chance(p: number) { return this.next() < p; }
  pick<T>(l: readonly T[]): T { return l[Math.floor(this.next() * l.length)]; }
  /** Roughly normal, mean 0, deviation 1. */
  gauss() { return (this.next() + this.next() + this.next() + this.next() - 2) * 1.732; }
  weighted<T>(l: readonly (readonly [T, number])[]): T { let s = 0; for (const e of l) s += e[1]; let r = this.next() * s; for (const e of l) if ((r -= e[1]) < 0) return e[0]; return l[l.length - 1][0]; }
  /** An independent generator, so one system drawing more numbers never disturbs another. */
  fork(salt: number) { return new Rng(Math.floor(this.next() * 4294967296) ^ Math.imul(salt + 1, 0x9e3779b1)); }
}
