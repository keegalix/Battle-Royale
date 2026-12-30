// Every number of cars and boats. Sizes and places of wheels, seats and lamps are in src/render/models/vehicleShape.ts. Metres, seconds, kilograms, radians.
import type { Surface, VehicleKind } from '../shared/types.ts';
export type CarKind = Exclude<VehicleKind, 'boat'>;
/** x0, y0, z0, x1, y1, z1 of a part that stops bullets, in the space of the vehicle. Between waistline and roof there is only glass, so the driver can be hit there. */
export type Plate = readonly [number, number, number, number, number, number];

export interface CarNumbers {
  /** m/s on tarmac, and backwards */ top: number; back: number; /** m/s2 from a standstill */ push: number; /** W/kg: push is limited to this divided by the speed */ power: number; /** braking, m/s2 if the tyres can hold it */ brake: number;
  /** share of the engine on the front wheels */ front: number; /** grip of the tyres on tarmac, and how much better the back ones hold (over 1: goes straight on rather than round) */ grip: number; tail: number; /** slip angle at which they hold best, and what is left of the grip far beyond it */ peak: number; slide: number;
  /** furthest turn of the front wheels, and how quickly they turn per second */ steer: number; turn: number; /** height of the centre of gravity */ cg: number; /** damping of the springs, 1 is no swing at all */ damp: number;
  /** share of its height at which cornering and braking press on the body: 0 leans most, 1 not at all */ lean: number; dive: number; /** ledges this high are driven over; anything taller is a wall */ climb: number; /** height of the underside */ belly: number;
  /** share of the top speed reached on each ground */ pace: Record<Surface, number>; /** health lost for each point of damage by bullets, by blasts, and for each m/s of a crash */ bullet: number; blast: number; crash: number;
}
const pace = (grass: number, dirt: number, sand: number, rock: number, water: number): Record<Surface, number> => ({ road: 1, concrete: 1, metal: 1, wood: 0.95, grass, dirt, sand, rock, water });
export const CAR: Record<CarKind, CarNumbers> = {
  hatch: { top: 30.6, back: 9, push: 6.2, power: 74, brake: 9.2, front: 1, grip: 1.02, tail: 1.12, peak: 0.13, slide: 0.8, steer: 0.6, turn: 3.2, cg: 0.52, damp: 0.42, lean: 0.62, dive: 0.25, climb: 0.27, belly: 0.24, pace: pace(0.6, 0.74, 0.46, 0.6, 0.35), bullet: 0.18, blast: 0.5, crash: 2.6 },
  pickup: { top: 27.8, back: 8, push: 5.4, power: 62, brake: 8.4, front: 0.3, grip: 0.95, tail: 1.1, peak: 0.15, slide: 0.8, steer: 0.56, turn: 2.8, cg: 0.66, damp: 0.38, lean: 0.62, dive: 0.3, climb: 0.33, belly: 0.36, pace: pace(0.7, 0.83, 0.58, 0.7, 0.45), bullet: 0.145, blast: 0.42, crash: 2.4 },
  fourby: { top: 26.4, back: 8, push: 5.6, power: 60, brake: 8.4, front: 0.5, grip: 0.96, tail: 1.1, peak: 0.16, slide: 0.84, steer: 0.6, turn: 2.8, cg: 0.72, damp: 0.38, lean: 0.64, dive: 0.32, climb: 0.4, belly: 0.44, pace: pace(0.85, 0.93, 0.75, 0.85, 0.55), bullet: 0.15, blast: 0.42, crash: 2.4 },
};
/** Times the grip on tarmac. */
export const GRIP: Record<Surface, number> = { road: 1, concrete: 0.97, metal: 0.85, wood: 0.85, rock: 0.85, dirt: 0.76, grass: 0.7, sand: 0.62, water: 0.55 };

export const DRIVE = {
  idle: 0.45, drag: 0.0009,          // m/s2 rolling on without gas, and per (m/s)2 of air
  over: 0.9,                         // per second: how fast speed above what the ground allows is lost
  hand: 0.62, handHold: 0.42,        // handbrake: share of the grip that brakes, and what the back wheels have left to stay in line
  yaw: 3.4, catch: 0.55,             // help with turning at the rate the wheels ask for, per second; how much the wheels turn into a slide by themselves
  spin: 0.6, spinK: 9,               // beyond this slide angle a spin is held back, rad/s2 for each rad
  air: 2.6, level: 3.2,              // in the air: slows tumbling, per second, and turns the wheels down again, rad/s2
  parked: 0.5,                       // share of the brake that holds a car nobody sits in while it still rolls
  adrift: 0.12, settle: 1,           // the same after the driver was knocked out, until it is slower than this, m/s
  load: 1.7, bump: 6,                // most a wheel carries, times the weight of the car; how much stiffer the spring is at its end
} as const;

export const BOAT = {
  mass: 900, cg: 0.3, keel: -0.3, draught: 0.3,   // height of the centre of gravity, of the keel, and how deep the keel sits at rest
  top: 17, back: 5, push: 4.6, pull: 3.2,         // m/s ahead and astern, m/s2 ahead and astern
  drag: 0.12, side: 2.7,                          // per second: slowing down along the boat and sideways
  damp: 0.42,                                     // of bobbing up and down
  turn: 1, wash: 0.5, bite: 0.17,                 // rad/s at most, what the propeller alone gives, and for each m/s
  bow: 0.12, trim: 0.045, bank: 0.2,              // rad: nose up while climbing onto the plane, once planing, leaning into a turn
  lift: 0.42, plane: 7.5,                         // share of the weight carried by speed once planing, and the speed at which that is half reached
  wave: 0.045,                                    // m, height of the swell under a boat with someone in it
  shove: 0.8, stuck: 1.8, near: 6,                // m/s at which someone on foot pushes it along, times this much more pull astern while aground, and how near behind it water must be for that
  friction: 0.3, dry: 0.75,                       // of the hull on the ground, and that much more once it is out of the water
  bullet: 0.2, blast: 0.5, crash: 2,
} as const;

export const WATER = { stall: 0.6, drag: 1.7, lift: 0.55, eyes: 0.05 } as const;   // m of water over the wheels' foot that drowns the engine; per second; share of the weight water carries; m of water over the driver's eyes that sends them swimming
export const CRASH = {
  from: 3.6, ground: 6.5,            // m/s lost at once in a wall, or landing, that does no harm
  fade: 40,                          // m/s2: a blow spread over several steps counts as one; it is over once this slow forgetting has caught up
  driver: 9, driverK: 2.6,           // m/s from which the driver is hurt, and health for each m/s beyond
  bounce: 0.16, rub: 0.22, twist: 0.55,   // of walls: bounce, friction along them, and how much of its distance from the middle a blow on a corner turns the car with
  loud: 22, again: 0.35,             // m/s that count as a crash of power 1; seconds before the next is told
} as const;
export const RUN_OVER = { from: 3.2, k: 6.6, again: 1.6, toss: 2.4, keep: 0.85, credit: 6 } as const;   // m/s that is only a push; health per m/s beyond; s before the same person is hit again; m/s up; share of the speed they take on; s after getting out that a rolling car still counts as the driver's
export const WRECK = { fuse: 4.5, burn: 12, limp: 0.35, radius: 7.5, full: 2.4, dmg: 125, hop: 3.6, credit: 20 } as const;   // s from burning to the blast; health it shows meanwhile; share of the engine left; m; m; health; m/s up; s that whoever damaged it gets the credit
export const LEAVE = { safe: 6, k: 2.6, most: 70, keep: 0.55 } as const;   // m/s that is free; health for each m/s beyond, at most; share of the speed kept
export const RIGHT = { up: 0.4, hold: 0.45, time: 1, lift: 0.7 } as const;   // lies over when its roof points up less than this; s of gas, brake or handbrake that turns it back; s it takes; m it is lifted on the way
export const SLEEP = { speed: 0.07, turn: 0.05, after: 0.5 } as const;      // m/s, rad/s, s
/** No vehicle gets closer than this to the end of the world. */
export const EDGE = 16;

export const PLATES: Record<VehicleKind, readonly Plate[]> = {
  hatch: [[-0.84, 0.23, -1.94, 0.84, 0.93, 1.93], [-0.72, 1.36, -0.36, 0.72, 1.45, 1.33], [-0.81, 0, -1.5, 0.81, 0.24, -0.9], [-0.81, 0, 0.88, 0.81, 0.24, 1.48]],
  pickup: [[-0.92, 0.36, -2.42, 0.92, 1.15, 2.42], [-0.81, 1.69, -0.7, 0.81, 1.78, 0.39], [-0.9, 0, -1.89, 0.9, 0.37, -1.15], [-0.9, 0, 1.05, 0.9, 0.37, 1.79]],
  fourby: [[-0.92, 0.45, -2.11, 0.92, 1.24, 2.11], [-0.86, 1.78, -0.7, 0.86, 1.98, 1.89], [-0.91, 0, -1.69, 0.91, 0.46, -0.87], [-0.91, 0, 0.85, 0.91, 0.46, 1.67]],
  boat: [[-1.06, -0.36, -2.2, 1.06, 0.56, 2.6], [-0.6, 0.05, -2.95, 0.6, 0.72, -2.2], [0.11, 0.5, -0.32, 0.73, 1, 0.08], [-0.22, -0.5, 2.6, 0.22, 1.1, 3.2]],
};
