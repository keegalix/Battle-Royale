// How loud, how dull and from when: the numbers of the mix, and the few rules about distance. Far limits come from shared/hearing.ts, so what lights the ring round the minimap and what the bots notice can also be heard. No browser code.
import { clamp } from '../shared/math.ts';
/** metres a second */
export const SOUND_SPEED = 343;
/** Loudness of each kind right beside it, 1 = as loud as the sound was made. `own` is for what the player does. */
export const LEVEL = {
  shot: 1, own: 0.78, quiet: 0.34, blast: 1.35, snap: 0.62, whizz: 0.5, impact: 0.42, zing: 0.2, flesh: 0.5, armour: 0.5, mark: 0.2, markOut: 0.3, hurt: 0.6,
  step: 0.62, ownStep: 0.055, hands: 0.36, ownHands: 0.24, land: 0.5, move: 0.4, ownMove: 0.2, blow: 0.6, door: 0.5, pick: 0.3, ownPick: 0.24, heal: 0.2, bounce: 0.5, hiss: 0.5, splash: 0.6, chute: 0.6, brass: 0.05, crash: 0.8, signal: 0.22, ui: 0.3, end: 0.5,
  wind: 0.05, leaves: 0.055, crickets: 0.03, sea: 0.13, river: 0.12, birds: 0.05, rush: 0.5, flap: 0.22, circle: 0.16, planeIn: 0.34, planeOut: 0.8, engine: 0.4,
} as const;
/** dB lost at the very edge of where something is heard, and how quickly it falls at the start: people judge distance by it */
const EDGE = 33, EDGE_LOUD = 23, STEEP = 40, L = Math.log(1 + STEEP);
/** Loudness at a share of its range: 1 beside it, about 1/45 at the edge, nothing beyond. */
export const fade = (share: number) => share >= 1 ? 0 : share <= 0 ? 1 : Math.pow(10, -EDGE / 20 * Math.log(1 + share * STEEP) / L);
/** The same for shots and explosions: 1/14 at the edge, which stays above wind and birds, because they light the ring there. */
export const fadeLoud = (share: number) => share >= 1 ? 0 : share <= 0 ? 1 : Math.pow(10, -EDGE_LOUD / 20 * Math.log(1 + share * STEEP) / L);
/** the air swallows the high notes first: Hz above which nothing arrives from so many metres */
export const airLow = (d: number) => 18000 / (1 + Math.pow(d / 75, 1.3));
/** 0 the near version of a shot, 1 the far one */
export const farness = (d: number) => { const t = clamp((d - 35) / 190, 0, 1); return t * t * (3 - 2 * t); };
/** a wall in between: what is left of the loudness, and Hz above which nothing gets through */
export const WALL = { gain: 0.42, low: 620 } as const;
/** From far away sound comes round and over a building: from `from` metres on a wall matters less, from `to` on not at all */
export const ROUND = { from: 90, to: 260 } as const;
/** something behind you: a little softer and duller, on top of what the ears do */
export const BEHIND = { gain: 0.8, low: 2600 } as const;
/** an explosion within `near` metres dulls the hearing for about `long` seconds */
export const DEAF = { near: 15, long: 3.2, low: 420 } as const;
