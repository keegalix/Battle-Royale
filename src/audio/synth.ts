// The workshop where sounds are made, number by number. No browser code: the tests run it in plain Node.
export const RATE = 32000;
const TAU = Math.PI * 2;
/** noise that is the same every time */
let s0 = 1; export const reseed = (n: number) => { s0 = (n * 2654435761 >>> 0) || 1; }; export const dice = () => { s0 ^= s0 << 13; s0 >>>= 0; s0 ^= s0 >>> 17; s0 ^= s0 << 5; s0 >>>= 0; return s0 / 4294967296; }; const white = () => dice() * 2 - 1;
export const vary = (v: number, by: number) => v * (1 + (dice() * 2 - 1) * by);

export type Filter = 'low' | 'high' | 'band';
/** Filtered noise. f and to: frequency at the start and end (it gets there by `glide` s), decay: seconds to fall by 60 dB, attack: seconds to rise */
export interface Hiss { at?: number; f: number; to?: number; glide?: number; q?: number; kind?: Filter; gain: number; attack?: number; decay: number; long?: number }
export interface Tone { at?: number; f: number; to?: number; glide?: number; gain: number; attack?: number; decay: number; long?: number; /** 0 sine .. 1 rich */ edge?: number; wob?: number; wobF?: number }

export class Wave {
  d: Float32Array;
  constructor(seconds: number) { this.d = new Float32Array(Math.ceil(seconds * RATE)); }
  get long() { return this.d.length / RATE; }
  hiss(o: Hiss): this {
    const d = this.d, a = Math.floor((o.at ?? 0) * RATE), n = Math.min(d.length - a, Math.floor((o.long ?? (o.decay + (o.attack ?? 0)) * 1.05) * RATE)), rise = Math.max(1, (o.attack ?? 0.0004) * RATE), fall = Math.exp(-6.9 / (o.decay * RATE)), to = o.to ?? o.f, gl = (o.glide ?? o.decay * 0.6) * RATE, k = 1 / (o.q ?? 0.7), kind = o.kind ?? 'band', norm = kind === 'band' ? k : 1; let e = o.gain, i1 = 0, i2 = 0, g = 0, a1 = 0, a2 = 0, a3 = 0;
    for (let i = 0; i < n; i++) {
      if ((i & 31) === 0) { const f = Math.min(RATE * 0.45, o.f * Math.pow(to / o.f, Math.min(1, i / gl))); g = Math.tan(Math.PI * f / RATE); a1 = 1 / (1 + g * (g + k)); a2 = g * a1; a3 = g * a2; }
      const x = white(), v3 = x - i2, v1 = a1 * i1 + a2 * v3, v2 = i2 + a2 * i1 + a3 * v3; i1 = 2 * v1 - i1; i2 = 2 * v2 - i2; const y = kind === 'low' ? v2 : kind === 'band' ? v1 * norm : x - k * v1 - v2; d[a + i] += y * (i < rise ? e * i / rise : (e *= fall));
    } return this;
  }
  tone(o: Tone): this {
    const d = this.d, a = Math.floor((o.at ?? 0) * RATE), n = Math.min(d.length - a, Math.floor((o.long ?? (o.decay + (o.attack ?? 0)) * 1.05) * RATE)), rise = Math.max(1, (o.attack ?? 0.0006) * RATE), fall = Math.exp(-6.9 / (o.decay * RATE)), to = o.to ?? o.f, gl = (o.glide ?? o.decay * 0.4) * RATE, edge = o.edge ?? 0; let e = o.gain, p = 0, f = o.f;
    for (let i = 0; i < n; i++) { if ((i & 15) === 0) { f = o.f * Math.pow(to / o.f, Math.min(1, i / gl)); if (o.wob) f *= 1 + o.wob * Math.sin(TAU * (o.wobF ?? 6) * i / RATE); } p += f / RATE; let y = Math.sin(TAU * p); if (edge) y = y * (1 - edge) + edge * (((p % 1) * 2 - 1) * 0.7 + Math.sin(TAU * 2 * p) * 0.3); d[a + i] += y * (i < rise ? e * i / rise : (e *= fall)); } return this;
  }
  /** something hard that rings: [frequency, loudness, decay] for each of its notes */
  ring(at: number, gain: number, notes: readonly (readonly [number, number, number])[], by = 0): this { for (const [f, g, t] of notes) this.tone({ at, f: vary(f, by), gain: gain * g, decay: t, attack: 0.0003 }); return this; }
  /** a pressure wave: one sharp swing up and down, `ms` long */
  snap(at: number, gain: number, ms: number): this { const d = this.d, a = Math.floor(at * RATE), n = Math.max(3, Math.floor(ms * RATE / 1000)); for (let i = 0; i < n && a + i < d.length; i++) d[a + i] += gain * (1 - 2 * i / (n - 1)) * Math.min(1, (i + 1) / 2) * Math.min(1, (n - i) / 2); return this; }
  /** two pieces of steel meeting: a tick, a short rasp and a ring */
  clack(at: number, gain: number, f = 2400, long = 0.05): this { return this.snap(at, gain * 0.5, 0.25).hiss({ at, f: f * 1.4, q: 1.2, gain: gain * 0.9, decay: long * 0.5 }).ring(at, gain * 0.34, [[f, 1, long * 1.6], [f * 1.52, 0.7, long * 1.2], [f * 2.31, 0.5, long * 0.8], [f * 0.47, 0.6, long * 0.7]], 0.04); }
  /** overdrive: louder and fuller, never beyond 1 */
  drive(k: number): this { const d = this.d, g = 1 / Math.tanh(k); for (let i = 0; i < d.length; i++) d[i] = Math.tanh(d[i] * k) * g; return this; }
  /** repeats, softer and duller: [seconds, loudness] */
  echo(l: readonly (readonly [number, number])[], dull = 0.35): this { const d = this.d, src = d.slice(); for (const [t, g] of l) { const a = Math.floor(t * RATE); let y = 0; for (let i = 0; i + a < d.length; i++) { y += (src[i] - y) * dull; d[i + a] += y * g; } } return this; }
  low(f: number, times = 1): this { const d = this.d, k = 1 - Math.exp(-TAU * f / RATE); for (let t = 0; t < times; t++) { let y = 0; for (let i = 0; i < d.length; i++) d[i] = y += (d[i] - y) * k; } return this; }
  high(f: number): this { const d = this.d, k = 1 - Math.exp(-TAU * f / RATE); let y = 0; for (let i = 0; i < d.length; i++) { y += (d[i] - y) * k; d[i] -= y; } return this; }
  mix(w: Wave, at = 0, gain = 1): this { const d = this.d, a = Math.floor(at * RATE), n = Math.min(w.d.length, d.length - a); for (let i = 0; i < n; i++) d[a + i] += w.d[i] * gain; return this; }
  /** loudest point at `peak`, starts and ends at nothing so that it never clicks */
  done(peak = 0.9, out = 0.012): Float32Array { const d = this.d; let m = 1e-9, y = 0; for (let i = 0; i < d.length; i++) { y += (d[i] - y) * 0.0025; d[i] -= y; const a = Math.abs(d[i]); if (a > m) m = a; } const g = peak / m, n = d.length, o = Math.min(n >> 1, Math.floor(out * RATE)); for (let i = 0; i < n; i++) d[i] *= g; for (let i = 0; i < 6 && i < n; i++) d[i] *= i / 6; for (let i = 0; i < o; i++) d[n - 1 - i] *= i / o; return d; }
  /** Makes it go round without a seam: the end is blended into the start. */
  loop(blend = 0.4, peak = 0.7): Float32Array { const d = this.d, b = Math.floor(blend * RATE), n = d.length - b, o = new Float32Array(n); let m = 1e-9; for (let i = 0; i < n; i++) { let v = d[i]; if (i < b) { const k = i / b; v = d[i] * Math.sin(k * Math.PI / 2) + d[n + i] * Math.cos(k * Math.PI / 2); } o[i] = v; m = Math.max(m, Math.abs(v)); } for (let i = 0; i < n; i++) o[i] *= peak / m; return o; }
}
