// How each of the twelve weapons sounds. One line each: change the numbers, not the code.
import type { WeaponId } from '../shared/items.ts';
import { reseed, vary, Wave } from './synth.ts';

/** crack: brightness (Hz) and length (s) of the sharp start. body: noise that falls from one pitch to another, and its length. thump: the low punch, from and to in Hz, length, strength. tail: pitch, length and strength of what hangs in the air.
 *  steel: pitch of the moving parts, when they come back (s), strength. drive: how hard it is pushed, 1 soft .. 4 brutal. level: loudness, 1 the loudest. deep: pitch of the boom from far away */
export interface GunSound { crack: [number, number]; body: [number, number, number]; thump: [number, number, number, number]; tail: [number, number, number]; steel: [number, number, number]; drive: number; level: number; deep: number }
export const GUN: Record<WeaponId, GunSound> = {
  kestrel: { crack: [4200, 0.035], body: [2100, 700, 0.1], thump: [240, 110, 0.07, 0.55], tail: [900, 0.3, 0.12], steel: [3100, 0.034, 0.3], drive: 1.9, level: 0.72, deep: 150 },
  bulldog: { crack: [2400, 0.05], body: [980, 330, 0.2], thump: [200, 76, 0.19, 1.25], tail: [520, 0.55, 0.22], steel: [1700, 0.09, 0.07], drive: 3.1, level: 0.9, deep: 92 },
  wasp: { crack: [5200, 0.022], body: [2900, 1300, 0.055], thump: [300, 150, 0.045, 0.42], tail: [1300, 0.18, 0.09], steel: [4100, 0.022, 0.42], drive: 1.7, level: 0.66, deep: 175 },
  hornet: { crack: [3500, 0.028], body: [1700, 620, 0.075], thump: [215, 105, 0.06, 0.6], tail: [820, 0.22, 0.1], steel: [2500, 0.03, 0.36], drive: 2, level: 0.68, deep: 150 },
  marsh: { crack: [1900, 0.06], body: [900, 170, 0.3], thump: [125, 40, 0.24, 1.3], tail: [380, 0.75, 0.32], steel: [1200, 0.1, 0.05], drive: 3.4, level: 0.97, deep: 68 },
  drake: { crack: [2300, 0.045], body: [1150, 260, 0.2], thump: [145, 52, 0.15, 1.1], tail: [470, 0.45, 0.22], steel: [1450, 0.06, 0.34], drive: 3, level: 0.9, deep: 80 },
  falcon: { crack: [5600, 0.045], body: [2500, 520, 0.12], thump: [190, 78, 0.09, 0.75], tail: [1050, 0.42, 0.17], steel: [3500, 0.036, 0.26], drive: 2.6, level: 0.85, deep: 118 },
  sable: { crack: [3300, 0.055], body: [1750, 560, 0.15], thump: [150, 62, 0.11, 0.72], tail: [760, 0.5, 0.22], steel: [2050, 0.045, 0.5], drive: 3, level: 0.88, deep: 98 },
  heron: { crack: [7200, 0.075], body: [3800, 900, 0.16], thump: [175, 70, 0.09, 0.55], tail: [1700, 0.7, 0.24], steel: [3900, 0.05, 0.2], drive: 2.7, level: 0.9, deep: 108 },
  osprey: { crack: [4600, 0.07], body: [2000, 230, 0.24], thump: [112, 46, 0.18, 1.0], tail: [720, 0.8, 0.26], steel: [2300, 0.07, 0.26], drive: 3.2, level: 0.94, deep: 84 },
  goshawk: { crack: [6200, 0.1], body: [3000, 330, 0.26], thump: [104, 38, 0.22, 0.85], tail: [850, 1.05, 0.3], steel: [2800, 0.12, 0.03], drive: 3.2, level: 0.97, deep: 72 },
  condor: { crack: [2900, 0.1], body: [1100, 120, 0.42], thump: [92, 30, 0.34, 1.6], tail: [420, 1.3, 0.42], steel: [1500, 0.16, 0.05], drive: 4, level: 1, deep: 52 },
};
/** right beside it */
export function nearShot(id: WeaponId, take: number): Float32Array {
  const g = GUN[id], w = new Wave(Math.min(1.1, 0.22 + g.tail[1] * 0.75)); reseed(101 + take * 17 + id.charCodeAt(0) * 31 + id.charCodeAt(1)); const v = (x: number, by = 0.06) => vary(x, by);
  w.snap(0, 1.5, 0.5).hiss({ f: v(g.crack[0]), kind: 'high', gain: 1.25, decay: g.crack[1] * 1.5 }).hiss({ f: v(g.crack[0]) * 0.8, q: 0.8, gain: 1.1, decay: g.crack[1] * 2.6 }).hiss({ f: v(g.body[0]), to: g.body[1], q: 0.75, gain: 2.1, decay: g.body[2] * 2, glide: g.body[2] }).tone({ f: v(g.thump[0]), to: g.thump[1], gain: g.thump[3], decay: g.thump[2] * 2.2, glide: g.thump[2] * 0.8, attack: 0.001 }).drive(g.drive);
  w.hiss({ at: 0.012, f: v(g.tail[0]), to: g.tail[0] * 0.35, q: 0.5, gain: g.tail[2] * 1.4, attack: 0.02, decay: g.tail[1] * 1.6, glide: g.tail[1] }); if (g.steel[2] > 0) w.clack(v(g.steel[1], 0.1), g.steel[2] * 0.42, g.steel[0], 0.03); return w.done(0.96, 0.05);
}
/** from far away: no crack left, a dull push and a long roll that comes back from the hills */
export function farShot(id: WeaponId): Float32Array {
  const g = GUN[id], long = 1.1 + g.tail[1] * 0.9, w = new Wave(long); reseed(701 + id.charCodeAt(0) * 13 + id.charCodeAt(2)); const b = Math.min(1500, g.body[0] * 0.5);
  w.hiss({ f: b, to: g.deep * 2, kind: 'low', gain: 1.6, attack: 0.003, decay: g.body[2] * 2.2 + 0.08, glide: 0.1 }).tone({ f: g.deep * 1.7, to: g.deep * 0.8, gain: 0.8 * Math.min(1.2, g.thump[3]), attack: 0.004, decay: 0.16 + g.thump[2] * 2 }).drive(1.5).hiss({ at: 0.03, f: b * 0.6, to: g.deep * 1.6, kind: 'low', gain: 0.5, attack: 0.07, decay: long * 1.1, glide: long * 0.6 });
  return w.echo([[0.137, 0.3], [0.29, 0.24], [0.47, 0.16], [0.71, 0.1]], 0.12).done(0.9, 0.15);
}
/** with a suppressor: a short breath, and the parts of the weapon are suddenly heard */
export function quietShot(id: WeaponId, take: number): Float32Array {
  const g = GUN[id], w = new Wave(0.34); reseed(907 + take * 23 + id.charCodeAt(0) * 7 + id.charCodeAt(1)); const v = (x: number, by = 0.06) => vary(x, by);
  w.hiss({ f: v(g.body[0]) * 0.62, to: g.body[1] * 0.7, q: 0.9, gain: 1.3, attack: 0.0012, decay: 0.1 + g.body[2] * 0.5, glide: 0.05 }).hiss({ f: v(g.crack[0]) * 0.75, q: 1.1, gain: 0.35, decay: 0.05 }).tone({ f: g.thump[0] * 0.8, to: g.thump[1], gain: g.thump[3] * 0.55, decay: 0.1 }).hiss({ at: 0.01, f: g.tail[0], to: g.tail[0] * 0.4, gain: 0.14, attack: 0.01, decay: 0.26 }); return w.clack(v(Math.min(0.06, g.steel[1]), 0.08), 0.3 + g.steel[2] * 0.5, g.steel[0], 0.034).done(0.9, 0.04);
}
