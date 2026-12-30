// Every number that makes the weapons differ. Damage is to the body of someone without a vest, distances in metres, angles in radians, times in seconds.
import { ATTACHMENTS, WEAPONS } from '../shared/items.ts';
import type { AttachmentId, AttachSlot, WeaponId } from '../shared/items.ts';
import type { WeaponInst } from '../shared/types.ts';

export interface WeaponStats {
  /** damage of one bullet or pellet */ dmg: number; /** times this to the head */ head: number; /** and to the legs */ limb: number;
  /** full damage up to `near`, falling to `floor` times that at `far` */ near: number; far: number; floor: number;
  /** seconds between shots */ interval: number; auto: boolean; /** worked by hand after each shot */ action: 'none' | 'bolt' | 'pump'; pellets: number; /** half-angle of the pellet cloud */ cloud: number;
  mag: number; /** with the extended magazine; same as mag if it takes none */ magExt: number; reload: number; /** loaded one by one: `reload` is then the time for each */ single: boolean;
  /** muzzle speed */ speed: number;
  /** half-angle of the shots from the hip and aimed, standing still */ hip: number; ads: number; /** added at a run */ move: number; /** added by each shot, and the most that adds up to */ bloom: number; bloomMax: number;
  /** muzzle climb per shot and sideways wander */ up: number; side: number; /** how quickly it comes back, per second */ settle: number;
  adsTime: number; /** taking it in hand */ draw: number; /** magnification of the plain sights */ zoom: number;
  /** what fits */ fits: readonly AttachmentId[];
}
const near = ['reddot', 'scope2'] as const, mid = ['reddot', 'scope2', 'scope4'] as const, far = ['reddot', 'scope2', 'scope4', 'scope8'] as const, muzzle = ['suppressor', 'compensator'] as const;
const pistol = { action: 'none', pellets: 1, cloud: 0, single: false, auto: false, zoom: 1.15, limb: 0.75, floor: 0.45 } as const, long = { action: 'none', pellets: 1, cloud: 0, single: false, zoom: 1.3, limb: 0.75, floor: 0.6 } as const;
export const WEAPON_STATS: Record<WeaponId, WeaponStats> = {
  kestrel: { ...pistol, dmg: 18, head: 2, near: 18, far: 60, interval: 0.15, mag: 15, magExt: 20, reload: 1.5, speed: 380, hip: 0.024, ads: 0.004, move: 0.012, bloom: 0.004, bloomMax: 0.02, up: 0.013, side: 0.005, settle: 10, adsTime: 0.16, draw: 0.3, fits: ['reddot', 'extmag', ...muzzle] },
  bulldog: { ...pistol, dmg: 45, head: 2.3, near: 28, far: 90, floor: 0.55, interval: 0.4, mag: 6, magExt: 6, reload: 2.6, speed: 430, hip: 0.028, ads: 0.003, move: 0.014, bloom: 0.012, bloomMax: 0.03, up: 0.042, side: 0.01, settle: 6, adsTime: 0.2, draw: 0.4, fits: ['reddot'] },
  wasp: { ...long, dmg: 11, head: 1.8, near: 16, far: 60, floor: 0.45, interval: 0.066, auto: true, mag: 25, magExt: 35, reload: 1.9, speed: 390, hip: 0.026, ads: 0.007, move: 0.009, bloom: 0.0016, bloomMax: 0.016, up: 0.0052, side: 0.0032, settle: 10, adsTime: 0.17, draw: 0.35, zoom: 1.2, fits: [...near, 'extmag', ...muzzle] },
  hornet: { ...long, dmg: 14, head: 1.9, near: 24, far: 85, floor: 0.5, interval: 0.083, auto: true, mag: 30, magExt: 40, reload: 2.1, speed: 430, hip: 0.025, ads: 0.0045, move: 0.01, bloom: 0.0015, bloomMax: 0.014, up: 0.0056, side: 0.0026, settle: 10, adsTime: 0.2, draw: 0.4, zoom: 1.2, fits: [...near, 'extmag', 'grip', ...muzzle] },
  marsh: { ...long, dmg: 12, head: 1.5, limb: 0.8, near: 9, far: 32, floor: 0.2, interval: 0.95, auto: false, action: 'pump', pellets: 9, cloud: 0.036, mag: 5, magExt: 7, reload: 0.55, single: true, speed: 370, hip: 0.012, ads: 0.004, move: 0.006, bloom: 0, bloomMax: 0, up: 0.05, side: 0.012, settle: 6, adsTime: 0.22, draw: 0.5, zoom: 1.15, fits: [...near, 'extmag'] },
  drake: { ...long, dmg: 8, head: 1.5, limb: 0.8, near: 8, far: 28, floor: 0.2, interval: 0.34, auto: true, pellets: 8, cloud: 0.045, mag: 8, magExt: 12, reload: 3, speed: 350, hip: 0.014, ads: 0.006, move: 0.008, bloom: 0.004, bloomMax: 0.012, up: 0.034, side: 0.012, settle: 7, adsTime: 0.26, draw: 0.55, zoom: 1.15, fits: [...near, 'extmag', 'grip'] },
  falcon: { ...long, dmg: 17, head: 2, near: 60, far: 260, interval: 0.1, auto: true, mag: 30, magExt: 40, reload: 2.2, speed: 840, hip: 0.034, ads: 0.0016, move: 0.02, bloom: 0.0014, bloomMax: 0.012, up: 0.0082, side: 0.0028, settle: 9, adsTime: 0.24, draw: 0.5, fits: [...mid, 'extmag', 'grip', ...muzzle] },
  sable: { ...long, dmg: 20.5, head: 2.1, near: 60, far: 260, interval: 0.125, auto: true, mag: 30, magExt: 40, reload: 2.5, speed: 715, hip: 0.038, ads: 0.002, move: 0.022, bloom: 0.0019, bloomMax: 0.015, up: 0.0125, side: 0.0045, settle: 8, adsTime: 0.27, draw: 0.55, fits: [...mid, 'extmag', 'grip', ...muzzle] },
  heron: { ...long, dmg: 32, head: 2.2, near: 110, far: 420, floor: 0.7, interval: 0.2, auto: false, mag: 10, magExt: 20, reload: 2.3, speed: 900, hip: 0.045, ads: 0.0007, move: 0.028, bloom: 0.003, bloomMax: 0.014, up: 0.0165, side: 0.004, settle: 8, adsTime: 0.3, draw: 0.6, zoom: 1.4, fits: [...far, 'extmag', 'grip', ...muzzle] },
  osprey: { ...long, dmg: 42, head: 2.4, near: 110, far: 420, floor: 0.7, interval: 0.29, auto: false, mag: 10, magExt: 20, reload: 2.6, speed: 820, hip: 0.05, ads: 0.0008, move: 0.03, bloom: 0.0045, bloomMax: 0.018, up: 0.027, side: 0.0065, settle: 7, adsTime: 0.33, draw: 0.65, zoom: 1.4, fits: [...far, 'extmag', ...muzzle] },
  goshawk: { ...long, dmg: 84, head: 2.6, near: 200, far: 600, floor: 0.8, interval: 1.35, auto: false, action: 'bolt', mag: 5, magExt: 8, reload: 3, speed: 920, hip: 0.07, ads: 0.0003, move: 0.035, bloom: 0, bloomMax: 0, up: 0.05, side: 0.01, settle: 5, adsTime: 0.4, draw: 0.75, zoom: 1.5, fits: [...far, 'extmag', ...muzzle] },
  condor: { ...long, dmg: 130, head: 3, near: 300, far: 800, floor: 0.85, interval: 1.75, auto: false, action: 'bolt', mag: 5, magExt: 5, reload: 3.6, speed: 980, hip: 0.09, ads: 0.0002, move: 0.045, bloom: 0, bloomMax: 0, up: 0.08, side: 0.014, settle: 4.5, adsTime: 0.5, draw: 0.9, zoom: 1.5, fits: [...far] },
};
/** Spread and climb, times this, in each stance. */
export const STANCE_AIM = { stand: { spread: 1, recoil: 1 }, crouch: { spread: 0.8, recoil: 0.85 }, prone: { spread: 0.6, recoil: 0.65 } } as const;
/** Added to the spread while in the air. */
export const AIR_SPREAD = 0.05;
/** The view never climbs further than this from holding the trigger. */
export const KICK_MAX = 0.2;
/** Shots of a burst climb by this much of `up`: a soft first shot, a hard start, then the hands get used to it. */
export const climb = (shot: number) => shot === 0 ? 0.7 : shot < 5 ? 1.15 : shot < 12 ? 0.95 : 0.7;
/** The sideways lean of a burst, -1..1, the same every time, so that it can be learnt. */
export const lean = (shot: number, w: WeaponId) => Math.sin(shot * 0.52 + WEAPONS.indexOf(w) * 1.7);
/** Seconds after coming out of a sprint before a shot can be fired. */
export const SPRINT_OUT = 0.14;
/** A magazine with a round still in the chamber is changed this much quicker. */
export const TACTICAL = 0.82;

/** Real numbers for a weapon with what is fitted to it. Do not change the result: it is shared. */
export interface Tuned extends WeaponStats { capacity: number; /** with the sight fitted */ sight: number; quiet: boolean }
const ZOOM: Partial<Record<AttachmentId, number>> = { reddot: 1.35, scope2: 2, scope4: 4, scope8: 8 }, ADS_SLOW: Partial<Record<AttachmentId, number>> = { reddot: 0.95, scope2: 1.06, scope4: 1.16, scope8: 1.3 };
const cache: (Tuned | undefined)[] = [], at = (a: AttachmentId | undefined) => a ? ATTACHMENTS.indexOf(a) + 1 : 0;
/** The numbers of this weapon as it is, attachments counted in. Cheap to call every tick. */
export function tuned(w: WeaponInst): Tuned {
  const a = w.attach, key = WEAPONS.indexOf(w.id) + 12 * (at(a.sight) + 9 * (at(a.muzzle) + 9 * ((a.mag ? 1 : 0) + 2 * (a.grip ? 1 : 0)))); const have = cache[key]; if (have) return have;
  const s = { ...WEAPON_STATS[w.id] }, t: Tuned = Object.assign(s, { capacity: a.mag ? s.magExt : s.mag, sight: a.sight ? ZOOM[a.sight]! : s.zoom, quiet: a.muzzle === 'suppressor' });
  if (a.sight) t.adsTime *= ADS_SLOW[a.sight]!;
  if (a.muzzle === 'suppressor') { t.speed *= 0.94; t.near *= 0.9; t.far *= 0.9; t.up *= 0.95; }
  if (a.muzzle === 'compensator') { t.up *= 0.76; t.side *= 0.8; }
  if (a.grip) { t.up *= 0.86; t.side *= 0.72; t.hip *= 0.85; t.adsTime *= 0.94; }
  if (a.mag) t.reload *= t.single ? 1 : 1.06;
  return cache[key] = t;
}
export const fits = (w: WeaponId, a: AttachmentId) => WEAPON_STATS[w].fits.includes(a);
export const slotsOf = (w: WeaponId): AttachSlot[] => { const f = WEAPON_STATS[w].fits, o: AttachSlot[] = []; if (f.includes('reddot')) o.push('sight'); if (f.includes('suppressor')) o.push('muzzle'); if (f.includes('extmag')) o.push('mag'); if (f.includes('grip')) o.push('grip'); return o; };
export const falloff = (s: WeaponStats, d: number) => d <= s.near ? 1 : d >= s.far ? s.floor : 1 + (s.floor - 1) * (d - s.near) / (s.far - s.near);
/** Perfect shooting at someone's body with no vest: seconds from the first hit to the last. */
export const timeToKill = (w: WeaponId, d: number) => { const s = WEAPON_STATS[w]; return (Math.ceil(100 / (s.dmg * s.pellets * falloff(s, d)) - 1e-9) - 1) * s.interval; };
