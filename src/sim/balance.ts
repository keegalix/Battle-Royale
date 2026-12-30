// Numbers for people: movement, health, healing, armour, carrying, grenades. Weapons are in weaponStats.ts, loot in lootTables.ts, the circle in zone.ts.
import type { GearId, HealId, ItemId, ThrowId } from '../shared/items.ts';
export const MOVE = {
  walk: 4.2, sprint: 6.4, crouch: 2.2, prone: 0.9,   // m/s
  back: 0.8, side: 0.92,                             // times this backwards and sideways
  aim: 0.55, heal: 0.5,                              // times this while aiming, healing
  boost: 1.06,                                       // times this with more than BOOST.fast of boost
  accel: 48, brake: 60, air: 9,                      // m/s2 on the ground speeding up and stopping, and in the air
  build: 9, ease: 22, skid: 38,                      // m/s2 from walking to sprinting, down to a slower pace, and stopping out of a sprint
  heavy: 0.35,                                       // seconds that a landing from high up slows someone
  jump: 4.72,                                        // m/s up, for 1.1 m
  coyote: 0.1, buffer: 0.12, rest: 0.12,             // jump still counts this long after an edge, this early before landing; pause between jumps
  vaultMin: 0.5, vaultMax: 1.15, vaultReach: 1.05,   // height of ledges climbed over, and how close they must be
  getUp: 0.55, crouchDown: 0.18,                     // seconds spent changing stance to or from prone, and crouching
  swim: 2, swimFast: 2.7, dive: 1.7,                 // m/s
  turn: 11, turnProne: 3,                            // how fast the legs follow the eyes, rad/s
} as const;
export const FALL = { safe: 9.9, k: 10.5 } as const;            // landing slower than `safe` m/s (5 m) is free, then k health for each m/s more
export const BREATH = { max: 15, back: 5, hurt: 9 } as const;   // seconds under water, regained per second, health per second once out
/** How loud a step is, 0..1, by gait, and times this on each surface. Someone can be heard up to STEP_RANGE times the loudness away. */
export const STEP = { sprint: 1, walk: 0.6, crouch: 0.2, prone: 0.12 } as const, STEP_RANGE = 45;
export const STEP_SURFACE = { grass: 0.8, dirt: 0.85, road: 1, sand: 0.7, rock: 1, wood: 1.15, concrete: 1, metal: 1.3, water: 1.25 } as const;
/** Metres from one step to the next: so much, plus so much for each m/s. The pictures use the same numbers, so feet land when they are heard. */
export const STRIDE_BY_SPEED = { stand: [0.33, 0.28], crouch: [0.3, 0.28], prone: [0.5, 0.2] } as const, STROKE = 1.8;   // STROKE: metres for each stroke swimming

export const ROLL = {
  time: 0.7, far: 3.75,              // seconds, and metres if nothing is in the way and the stick keeps pointing there
  rest: 0.35,                        // seconds before the next one
  remember: 0.3, land: 0.15,         // what is pressed this many seconds before the end is done as it ends; a roll asked for this long before touching the ground
  blend: 0.62, push: 75,             // from this share of the time on it turns into walking (later if the stick is let go); m/s2
  backwards: 2,                      // rad between look and roll from which it is a roll backwards
  water: 0.8,                        // not in water deeper than this, m
} as const;
export const MELEE = {
  time: 0.55, contact: 0.18, remember: 0.2,   // seconds in all, until it lands, and before the end that another one is remembered
  reach: 1.7, cone: 0.5, rise: 0.75,          // metres from the eyes, rad to each side and up and down
  girth: 0.24, step: 0.7, lunge: 5.2, close: 1.05,   // m from the middle of a body to its front; metres beyond reach that are stepped in for, at this many m/s, up to this distance
  gun: 35, fist: 20, head: 1.5, limb: 0.8,    // damage with a weapon in hand and without, times this on head and limbs
  walk: 0.7,                                  // times the walking speed meanwhile
} as const;

/** Shares of the damage a vest (body) and helmet (head) take, and how much they can take before they break. */
export const ARMOUR: Record<'vest1' | 'vest2' | 'vest3' | 'helmet1' | 'helmet2' | 'helmet3', { k: number; hp: number }> = {
  vest1: { k: 0.3, hp: 90 }, vest2: { k: 0.4, hp: 130 }, vest3: { k: 0.55, hp: 180 }, helmet1: { k: 0.3, hp: 60 }, helmet2: { k: 0.4, hp: 90 }, helmet3: { k: 0.55, hp: 140 },
};
/** time to use, health given up to a limit, boost given */
export const HEAL: Record<HealId, { time: number; health: number; upTo: number; boost: number }> = {
  bandage: { time: 3.2, health: 22, upTo: 75, boost: 0 }, medkit: { time: 6.5, health: 100, upTo: 100, boost: 0 }, drink: { time: 3, health: 0, upTo: 0, boost: 40 }, syringe: { time: 4.5, health: 15, upTo: 100, boost: 100 },
};
export const BOOST = { fade: 0.4, slow: 0.55, quick: 1.1, fast: 60 } as const;   // lost per second; health per second below and above `fast`

/** How much room things take, and how much there is. Weapons, worn armour and what is fitted to weapons take none. */
export const WEIGHT: Partial<Record<ItemId, number>> = { light: 0.35, medium: 0.5, heavy: 0.65, shell: 1.2, bandage: 2, medkit: 14, drink: 5, syringe: 8, frag: 10, smoke: 8, reddot: 4, scope2: 5, scope4: 6, scope8: 7, suppressor: 5, compensator: 5, extmag: 5, grip: 4 };
export const CAPACITY = { none: 100, pack1: 150, pack2: 200, pack3: 260 } as const;
export const PICK_REACH = 2.6, CRATE_REACH = 3.2, DOOR_REACH = 2.8, VEHICLE_REACH = 3.5;
/** the better the higher, to compare worn things */
export const gearLevel = (g: GearId | null) => g ? +g.slice(-1) : 0;

export const THROW: Record<ThrowId, { speed: number; soft: number; fuse: number; wind: number }> = { frag: { speed: 19, soft: 9, fuse: 3.8, wind: 0.28 }, smoke: { speed: 19, soft: 9, fuse: 2, wind: 0.28 } };   // m/s, m/s while aiming (underarm), s, s to pull the pin
export const FRAG = { radius: 9, full: 2.2, dmg: 135 } as const;                // most damage within `full` metres, none at `radius`
export const SMOKE = { r: 6.5, grow: 3.5, life: 24, fade: 5, drift: 0.35 } as const;   // final radius, s to get there, s in all, s of thinning at the end, m/s with the wind
/** Seconds within which the last person to hurt you gets the credit for a fall, the circle or drowning. */
export const CREDIT = 20;
