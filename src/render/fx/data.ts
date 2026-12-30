// Every number of the effects. Metres, seconds.
import type { WeaponClass, WeaponId } from '../../shared/items.ts';
export type RGB = readonly [number, number, number];
/** A colour as the shaders want it: linear light. */
export const lin = (hex: string): RGB => { const n = parseInt(hex.slice(1), 16), f = (v: number) => { v /= 255; return v < 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return [f(n >> 16 & 255), f(n >> 8 & 255), f(n & 255)]; };

/** star: radius of the side flames, tongue: length of the forward one, puff: size of the smoke of one shot when it has spread, heat: how much one shot adds to the smoking barrel (1 smokes for about 3.5 s), light: how far the flash lights things up at night,
 *  brass: length and width of the case, wings: how much longer the flames to both sides are (a muzzle brake) */
export interface Muzzle { star: number; tongue: number; puff: number; heat: number; light: number; brass: readonly [number, number]; wings: number }
const CLASS: Record<WeaponClass, Muzzle> = {
  pistol: { star: 0.1, tongue: 0.17, puff: 0.16, heat: 0.16, light: 8, brass: [0.02, 0.0095], wings: 1 },
  smg: { star: 0.1, tongue: 0.18, puff: 0.15, heat: 0.15, light: 8, brass: [0.02, 0.0095], wings: 1 },
  shotgun: { star: 0.2, tongue: 0.4, puff: 0.46, heat: 0.45, light: 13, brass: [0.058, 0.02], wings: 1 },
  rifle: { star: 0.16, tongue: 0.27, puff: 0.24, heat: 0.19, light: 11, brass: [0.042, 0.011], wings: 1.15 },
  marksman: { star: 0.18, tongue: 0.33, puff: 0.3, heat: 0.24, light: 12, brass: [0.048, 0.012], wings: 1.2 },
  sniper: { star: 0.24, tongue: 0.46, puff: 0.44, heat: 0.55, light: 15, brass: [0.056, 0.013], wings: 1.2 },
};
export const MUZZLE: Record<WeaponId, Muzzle> = {
  kestrel: CLASS.pistol, bulldog: { ...CLASS.pistol, star: 0.17, tongue: 0.26, puff: 0.28, heat: 0.34, light: 10 }, wasp: CLASS.smg, hornet: CLASS.smg, marsh: CLASS.shotgun, drake: { ...CLASS.shotgun, star: 0.18, heat: 0.28 },
  falcon: CLASS.rifle, sable: { ...CLASS.rifle, star: 0.18, tongue: 0.31, puff: 0.28, heat: 0.21 }, heron: CLASS.marksman, osprey: { ...CLASS.marksman, star: 0.2, tongue: 0.36 }, goshawk: CLASS.sniper, condor: { ...CLASS.sniper, star: 0.3, tongue: 0.4, puff: 0.7, heat: 0.8, light: 18, brass: [0.1, 0.02], wings: 1.9 },
};
/** What a suppressor leaves of the flash, its light and the smoke of the shot. The barrel smokes more behind it. */
export const QUIET = { star: 0.3, light: 0.3, puff: 0.75, heat: 1.25 } as const;
/** life of the flash; most heat; heat fades by e in `cool` s; below `cold` nothing rises; far: no wisps further away than this */
export const FLASH_LIFE = 0.052, HEAT = { max: 1.5, cool: 1.35, cold: 0.075, far: 45 } as const;
/** Flashes are never drawn smaller than this share of their distance, so that a shooter far away can be made out. */
export const FLASH_FAR = 0.0085;
/** Lines behind bullets: seconds of flight they are long, width, and metres over which they leave the barrel and join the true path from the eye */
export const TRACER = { long: 0.013, wide: 0.017, join: 30 } as const;
export const COL = {
  smoke: lin('#f2ede2'), smokeDark: lin('#8d877d'), wisp: lin('#f4f0e6'), brass: lin('#d9a441'), shell: lin('#c4472f'), tracer: lin('#ffd48a'), soot: lin('#4b4642'),
} as const;
/** Most of each kind at once, by quality (low, medium, high). */
export const MOST = { puffs: [260, 420, 620], chips: [160, 260, 380], marks: [80, 140, 200] } as const;
