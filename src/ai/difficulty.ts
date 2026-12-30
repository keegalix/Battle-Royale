// Every number that makes the computer players good or bad, and what sets one apart from the next. Angles in radians, times in seconds, distances in metres.
// Nobody gets more health, damage or knowledge at any difficulty: only eyes, ears, hands and judgement change.
import type { Rng } from '../shared/math.ts';
import type { Difficulty } from '../shared/types.ts';
import type { WeaponClass, WeaponId } from '../shared/items.ts';

export interface Skill {
  /** from noticing someone to the first shot, and how much that varies */ react: number; reactVar: number;
  /** size of the aim error when the sights come up, and once settled */ err0: number; err1: number; /** seconds to get from one to the other */ settle: number; /** how slowly the error wanders */ wander: number;
  /** more error for each rad/s the target crosses the view, and each m/s of their own */ errCross: number; errMove: number; /** added when hit, fades in half a second */ flinch: number;
  /** fastest turn of the view in a fight, rad/s; how eagerly it closes the gap, per second; rad/s2 */ turn: number; eager: number; twist: number; /** share of the target's movement the hand follows without lag */ follow: number;
  /** seconds it takes to see that a target changed direction */ lag: number; /** share of the right lead and drop */ lead: number; /** share of the recoil held down */ hold: number;
  /** time between clicks of a single-shot weapon */ click: number; /** bursts at range: 0 sprays, 1 short and patient */ burst: number; /** chance to go for the head up close */ head: number;
  /** how far they make out someone standing in daylight; half-angle of the view; how quickly they notice */ sight: number; fov: number; notice: number; /** times the range of every sound in src/shared/hearing.ts, at most 1 */ hear: number; /** error of a heard position, share of the distance */ vague: number;
  /** seconds they keep someone in mind who is out of sight */ memory: number;
  /** chances, 0..1: to use cover, to throw something when it makes sense, to roll out of fire, to dodge while shooting */ cover: number; throws: number; roll: number; dodge: number;
  /** chance to use a smoke grenade when it would help */ smoke: number;
  /** chance to take a car when it would save time; how fast they drive, times what suits the road; chance to steer for somebody in front of the car */ drive: number; wheel: number; ram: number;
  /** backs off to heal below this health */ hurt: number; /** 0 fights anyone at any range, 1 picks fights well */ sense: number;
}
export const SKILL: Record<Difficulty, Skill> = {
  recruit: { react: 0.85, reactVar: 0.3, err0: 0.095, err1: 0.03, settle: 3, wander: 0.42, errCross: 0.09, errMove: 0.006, flinch: 0.035, turn: 3.6, eager: 5.5, twist: 22, follow: 0.2, lag: 0.34, lead: 0.4, hold: 0.25, click: 0.5, burst: 0.2, head: 0, sight: 150, fov: 0.85, notice: 0.9, hear: 0.65, vague: 0.22, memory: 7, cover: 0.25, throws: 0.1, smoke: 0.12, drive: 0.55, wheel: 0.82, ram: 0, roll: 0.05, dodge: 0.3, hurt: 30, sense: 0.1 },
  regular: { react: 0.55, reactVar: 0.2, err0: 0.066, err1: 0.018, settle: 2.2, wander: 0.36, errCross: 0.065, errMove: 0.0048, flinch: 0.024, turn: 5, eager: 7.5, twist: 34, follow: 0.45, lag: 0.24, lead: 0.65, hold: 0.5, click: 0.36, burst: 0.5, head: 0.05, sight: 190, fov: 0.92, notice: 1.3, hear: 0.8, vague: 0.15, memory: 11, cover: 0.5, throws: 0.3, smoke: 0.35, drive: 0.7, wheel: 0.92, ram: 0.12, roll: 0.2, dodge: 0.55, hurt: 42, sense: 0.4 },
  veteran: { react: 0.38, reactVar: 0.13, err0: 0.046, err1: 0.0115, settle: 1.6, wander: 0.3, errCross: 0.042, errMove: 0.0032, flinch: 0.016, turn: 6.6, eager: 10, twist: 48, follow: 0.65, lag: 0.17, lead: 0.85, hold: 0.7, click: 0.28, burst: 0.75, head: 0.14, sight: 230, fov: 0.98, notice: 1.8, hear: 0.92, vague: 0.1, memory: 15, cover: 0.75, throws: 0.5, smoke: 0.6, drive: 1, wheel: 1, ram: 0.2, roll: 0.4, dodge: 0.75, hurt: 50, sense: 0.7 },
  elite: { react: 0.26, reactVar: 0.08, err0: 0.034, err1: 0.0078, settle: 1.2, wander: 0.26, errCross: 0.026, errMove: 0.002, flinch: 0.01, turn: 8.5, eager: 13, twist: 65, follow: 0.82, lag: 0.12, lead: 0.96, hold: 0.86, click: 0.22, burst: 0.95, head: 0.28, sight: 270, fov: 1.03, notice: 2.5, hear: 1, vague: 0.07, memory: 20, cover: 0.92, throws: 0.7, smoke: 0.85, drive: 1, wheel: 1.06, ram: 0.28, roll: 0.55, dodge: 0.92, hurt: 56, sense: 0.92 },
};
/** Everyone is a little better or worse than their level: times this on reaction and error. */
export const SPREAD = [0.85, 1.2] as const;

/** What a person is like, whatever their level. All 0..1. */
export interface Nature { bold: number; /** drawn to towns rather than farms */ town: number; /** distance they like to fight at */ reach: number; /** stays put longer */ patient: number; /** follows the sound of shots */ curious: number; /** how near the edge of the circle they live */ edge: number }
export const nature = (r: Rng): Nature => ({ bold: r.next(), town: r.next(), reach: r.next(), patient: r.next(), curious: r.next(), edge: r.range(0.15, 0.9) });

/** Share of the daylight range left at night; a lit torch or a shot just fired shows people as by day. */
export const NIGHT = 0.38;
/** How much of someone there is to see, by stance, and times this standing still. */
export const SHOWN = { stand: 1, crouch: 0.72, prone: 0.4, still: 0.72 } as const;

/** How good each weapon is thought to be, and the distances it is for. */
export const GUN: Record<WeaponId, { worth: number; near: number; far: number }> = {
  kestrel: { worth: 2.5, near: 0, far: 22 }, bulldog: { worth: 3.5, near: 0, far: 35 }, wasp: { worth: 6.4, near: 0, far: 28 }, hornet: { worth: 7.6, near: 0, far: 42 }, marsh: { worth: 5.8, near: 0, far: 14 }, drake: { worth: 7.4, near: 0, far: 14 },
  falcon: { worth: 10, near: 0, far: 130 }, sable: { worth: 9.8, near: 0, far: 110 }, heron: { worth: 9.6, near: 18, far: 220 }, osprey: { worth: 9.5, near: 18, far: 220 }, goshawk: { worth: 9, near: 35, far: 320 }, condor: { worth: 12, near: 35, far: 400 },
};
/** Rounds they like to carry for each kind of weapon. */
export const ROUNDS: Record<WeaponClass, number> = { pistol: 40, smg: 130, shotgun: 26, rifle: 130, marksman: 55, sniper: 28 };
/** How many of each they carry, and how much they want one, 0..100. */
export const WANT = { bandage: [8, 14], medkit: [2, 24], drink: [3, 9], syringe: [2, 14], frag: [2, 9], smoke: [2, 10] } as const;

export const PACE = {
  pick: [0.28, 0.55],             // seconds between two things picked up
  sated: 150,                     // seconds after landing when even the greedy stop searching houses one by one
  stay: [25, 75],                 // seconds in one hiding place
  margin: [48, 14],               // seconds to spare when leaving for the circle: the careful, the bold
  bear: [75, 20],                 // seconds longer that someone unarmed keeps looking in the first and second circle, though it may cost health
} as const;
/** Healing: seconds without a sight or sound of anyone after which the open will do; metres within which people and shots count; places looked at; metres to the smoke; metres to the hiding place from which smoke first is worth it. */
export const MEND = { /** above this health nobody goes looking for a hiding place, only heals if out of sight already */ bear: 58, calm: 14, far: 150, near: 110, tries: 24, veil: 9, long: 6 } as const;
/** Supply crates: metres within which people think about going, and about lying in wait; the share of those near who may run for it at once; metres kept while it is still falling; seconds before they give up, beyond the way there; seconds in wait. */
export const CRATE = { far: 380, watch: 260, share: 0.33, wait: 16, run: 60, stay: 75 } as const;
/** Roads: m/s that suit open road, towns, tracks, bridges, and off the road; m/s2 in bends, share of that speed in corners tighter than 17 m, and m/s2 when braking; seconds to walk a metre at the end; seconds that a bare place to get out counts as worse. */
export const ROAD = { open: 21, town: 13, track: 12, bridge: 14, rough: 6.5, bend: 3, tight: 0.8, brake: 3.4, walk: 0.25, bare: 4 } as const;
/** Driving: metres of the turning circle's radius; metres of extra room beside the car in corners; cars taken or on somebody's mind at once at most; metres to a car at most; metres to go at least; metres within which people make it too dangerous; seconds saved at least, and lost getting in and out; seconds before a car once left alone is thought of again; health a car must have; cars that bots drive at once at most; health under which it is left under fire; m/s at which they jump out in need; seconds without progress before they give up. */
export const DRIVE = { circle: 4, swing: 0.5, claims: 8, reach: 75, worth: 105, danger: 60, gain: 3, fuss: 4, again: 20, sound: 40, most: 5, wreck: 30, jump: 5.5, giveUp: 7 } as const;
/** Metres at which an engine at full throttle is only just heard, as in src/audio/game.ts; share of that when idling. */
export const ENGINE = { range: 190, idle: 0.4, /** metres within which people turn to look at it */ turn: 90 } as const;
/** Work done for all bots together in one step, so that no step is slow: squares looked at for routes, routes begun, rays for looking about. */
/** From 12 to 72 m away: how much wider the first aim is, and how much longer it takes to settle. */
export const AFAR = { wider: 1.4, slower: 1 } as const;
export const BUDGET = { nodes: 420, routes: 2, rays: 70 } as const;
