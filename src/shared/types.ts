// The agreement between the parts of the game. Only the orchestrator edits this file. No browser code, no three.js.
import type { Vec3 } from './math.ts';
import type { AmmoId, AttachmentId, AttachSlot, GearId, HealId, ItemId, ThrowId, WeaponId } from './items.ts';
import type { BuildingType } from './buildings.ts';

export const DIFFICULTIES = ['recruit', 'regular', 'veteran', 'elite'] as const;
export type Difficulty = typeof DIFFICULTIES[number];
export type LootZone = 'home' | 'shop' | 'industry' | 'farm' | 'medical' | 'military' | 'boathouse' | 'wild';
export type Surface = 'grass' | 'dirt' | 'road' | 'sand' | 'rock' | 'wood' | 'concrete' | 'metal' | 'water';

// ------------------------------------------------------------------ world (src/world)
export type PlaceKind = 'city' | 'harbour' | 'town' | 'hamlet' | 'farm' | 'military' | 'sawmill' | 'quarry' | 'landmark';
export interface Place { id: number; name: string; kind: PlaceKind; x: number; z: number; r: number; /** 0..1, how good the loot is */ heat: number }
/** A spot reserved for a building. yaw turns the building; its front door faces its local -z. y is the ground-floor level: the terrain is flattened to it. */
export interface Plot { type: BuildingType; x: number; y: number; z: number; yaw: number; place: number; seed: number }
export interface Road { kind: 'highway' | 'street' | 'track' | 'rail' | 'path'; width: number; /** centre line, about 8 m apart, y on the surface */ pts: Vec3[] }
export interface Bridge { name: string; kind: 'road' | 'rail' | 'foot'; a: Vec3; b: Vec3; width: number }
export interface Lamp { x: number; y: number; z: number; reach: number }   // y at the light itself
export interface Tree { x: number; y: number; z: number; h: number; kind: 0 | 1 | 2 | 3; yaw: number }   // 0 fir, 1 broadleaf, 2 birch, 3 bush (no collision, hides people)
export interface Rock { x: number; y: number; z: number; r: number; yaw: number }
export interface Prop { kind: string; x: number; y: number; z: number; yaw: number; scale: number }       // fences, crates, hay bales, benches, parked wrecks...
export interface LootSpot { x: number; y: number; z: number; zone: LootZone; place: number }
export interface VehicleSpot { x: number; y: number; z: number; yaw: number; kind: 'land' | 'boat' }

/** Collision box, turned only about the vertical axis. h* are half sizes. */
export interface Box { x: number; y: number; z: number; hx: number; hy: number; hz: number; yaw: number; surface: Surface; /** index into World.buildings, or -1 */ building: number; /** thin things people see and shoot through but cannot walk through, such as railings and fences */ open?: boolean }
export interface Door { id: number; building: number; /** hinge, at floor level */ x: number; y: number; z: number; /** direction of the closed leaf from its hinge */ yaw: number; w: number; h: number; /** which way it swings, 1 or -1 */ swing: 1 | -1; open: boolean }
export interface NavNode { x: number; y: number; z: number; links: number[]; /** door that must be open to stand here, or -1 */ door: number; outside: boolean }
/** One finished building in world coordinates. */
export interface Building { id: number; plot: Plot; type: BuildingType; boxes: Box[]; doors: Door[]; nav: NavNode[]; loot: LootSpot[]; /** window centres, for the lights at night */ windows: Vec3[]; height: number }

export interface RayHit { t: number; x: number; y: number; z: number; nx: number; ny: number; nz: number; surface: Surface; what: 'ground' | 'box' | 'door' | 'tree' | 'rock' | 'water' }
export interface MoveResult { x: number; y: number; z: number; grounded: boolean; hitWall: boolean; hitHead: boolean; surface: Surface }
export type TravelMode = 'foot' | 'car';
/** A route is worked out a bit at a time. Call `step` with a budget until `done`. */
export interface PathJob { done: boolean; /** null when there is no way */ path: Vec3[] | null; step(nodes: number): boolean; cancel(): void }

export interface World {
  places: Place[]; plots: Plot[]; roads: Road[]; bridges: Bridge[]; lamps: Lamp[]; trees: Tree[]; rocks: Rock[]; props: Prop[];
  buildings: Building[]; doors: Door[]; lootSpots: LootSpot[]; vehicleSpots: VehicleSpot[];
  /** bare terrain, no bridges or floors */
  ground(x: number, z: number): number;
  /** highest thing to stand on that is not above y + reach: terrain, floors, stairs, bridge decks */
  floor(x: number, y: number, z: number, reach?: number): number;
  /** level of the water here, or -Infinity on dry land */
  waterLevel(x: number, z: number): number;
  surface(x: number, z: number): Surface;
  placeAt(x: number, z: number): Place | null;
  /** first thing in the way. dir must have length 1. Water stops the ray only when `water` is set. `sight` lets it pass through `open` boxes. Reuses `out`. */
  raycast(o: Vec3, dir: Vec3, max: number, out: RayHit, opts?: { water?: boolean; sight?: boolean }): boolean;
  /** true if nothing solid is between the two points */
  clear(a: Vec3, b: Vec3): boolean;
  /** bushes and long grass between two points, 0 (none) to 1 (hidden) */
  cover(a: Vec3, b: Vec3): number;
  /** moves an upright capsule standing at (x, y, z), sliding along walls and stepping up. Reuses `out`. */
  move(x: number, y: number, z: number, dx: number, dy: number, dz: number, radius: number, height: number, out: MoveResult): MoveResult;
  /** pushes a turned box (a vehicle) out of walls, trees and rocks: returns the push needed, or null. */
  pushOut(x: number, y: number, z: number, hx: number, hy: number, hz: number, yaw: number, out: Vec3): Vec3 | null;
  setDoor(id: number, open: boolean): void;
  resetDoors(): void;
  findPath(from: Vec3, to: Vec3, mode: TravelMode): PathJob;
  /** nearest point people can stand on and walk away from */
  nearestWalkable(x: number, z: number, y?: number): Vec3 | null;
}

// ------------------------------------------------------------------ people
export type Stance = 'stand' | 'crouch' | 'prone';
export type PawnState = 'plane' | 'freefall' | 'chute' | 'ground' | 'swim' | 'vehicle' | 'dead';
export type HitPart = 'head' | 'body' | 'limb';

export interface WeaponInst { id: WeaponId; mag: number; attach: Partial<Record<AttachSlot, AttachmentId>>; mode: 'auto' | 'single' }
export interface Stack { id: ItemId; count: number; weapon?: WeaponInst; /** hit points left, for vests and helmets */ hp?: number }
export interface Inventory {
  weapons: [WeaponInst | null, WeaponInst | null, WeaponInst | null];   // 0 and 1 any, 2 pistols only
  ammo: Record<AmmoId, number>; heals: Record<HealId, number>; throws: Record<ThrowId, number>; attachments: AttachmentId[];
  vest: Stack | null; helmet: Stack | null; pack: GearId | null;
}
/** Held thing: 0-2 weapon slot, 3 frag, 4 smoke, -1 empty hands */
export type Held = -1 | 0 | 1 | 2 | 3 | 4;

/** Things done once. They are queued on the intent and cleared by the simulation. Impossible ones are ignored. */
export type Action =
  | { k: 'jump' } | { k: 'roll' } | { k: 'melee' } | { k: 'stance'; to: Stance } | { k: 'hold'; slot: Held } | { k: 'reload' } | { k: 'mode' } | { k: 'torch' }
  | { k: 'pickup'; id: number } | { k: 'take'; crate: number; index: number } | { k: 'door'; id: number }
  | { k: 'heal'; id: HealId } | { k: 'cancel' }
  | { k: 'attach'; id: AttachmentId; slot: 0 | 1 | 2 } | { k: 'detach'; at: AttachSlot; slot: 0 | 1 | 2 }
  | { k: 'drop'; id: ItemId; count: number; /** for weapons: which slot */ slot?: 0 | 1 | 2 } | { k: 'swap' }
  | { k: 'exitPlane' } | { k: 'chute' } | { k: 'enter'; id: number } | { k: 'leave' };
/** The only way anyone, player or bot, acts on the world. */
export interface Intent {
  /** -1..1. mz 1 is forwards. In a vehicle mx steers (1 is right) and mz drives or brakes */
  mx: number; mz: number; yaw: number; pitch: number;
  sprint: boolean; fire: boolean; aim: boolean; /** handbrake in a car, up while swimming */ jumpHeld: boolean;
  actions: Action[];
}
export interface Pawn {
  id: number; name: string; team: number; isPlayer: boolean; /** look, see src/shared/outfits.ts */ skin: number;
  state: PawnState; stance: Stance; pos: Vec3; prev: Vec3; vel: Vec3;
  /** where they look. body is the way the legs face */
  yaw: number; pitch: number; body: number; grounded: boolean;
  /** 0..1 aimed down the sights */ ads: number; /** half-angle in radians of where shots go right now */ spread: number;
  /** recoil added on top of yaw and pitch, for the camera and the shot */ kickYaw: number; kickPitch: number;
  health: number; /** adrenaline and drinks, 0..100: heals slowly and quickens the feet */ boost: number; /** seconds of breath left */ breath: number;
  inv: Inventory; held: Held;
  /** what the hands are busy with. t counts up to total */
  busy: { k: 'none' } | { k: 'reload' | 'heal' | 'draw' | 'throw' | 'bolt' | 'melee'; t: number; total: number; id?: ItemId };
  /** what the whole body is doing. t counts up to total, in seconds. yaw is the way it travels, in the world, which for a roll need not be the way they look. rise: metres climbed. Always the same object, never replaced */
  move: { k: 'none' | 'roll' | 'vault'; t: number; total: number; yaw: number; rise: number };
  /** 0..1 of the way to the next footstep, and the foot that lands then (0 left, 1 right). A 'step' event comes at the moment it wraps to 0 */ stride: number; foot: 0 | 1;
  torch: boolean; vehicle: number; /** index of the crouched-down seat is always 0: solo game */
  lastShot: number; lastHurt: number; lastHurtBy: number; kills: number; damage: number; place: number; diedAt: number;
  intent: Intent;
}

// ------------------------------------------------------------------ match (src/sim)
export interface GroundItem { id: number; item: Stack; x: number; y: number; z: number; yaw: number }
export interface Crate { id: number; kind: 'death' | 'supply'; x: number; y: number; z: number; yaw: number; items: Stack[]; name: string; /** supply: still under its parachute */ falling: boolean; bornAt: number }
export type VehicleKind = 'hatch' | 'pickup' | 'fourby' | 'boat';
export interface Vehicle {
  id: number; kind: VehicleKind; pos: Vec3; prev: Vec3; q: [number, number, number, number]; qPrev: [number, number, number, number]; vel: Vec3;
  speed: number; steer: number; /** turn of each wheel in radians, and how far its spring is pressed */ spin: number[]; comp: number[]; skid: number; rpm: number; throttle: number;
  driver: number; health: number; lights: boolean; paint: number;
}
/** The AC-130, for the drop at the start and again for supply crates. */
export interface Aircraft { active: boolean; purpose: 'drop' | 'supply'; pos: Vec3; prev: Vec3; yaw: number; /** 0..1 */ ramp: number; from: Vec3; to: Vec3; t: number; jumpOpen: boolean }
export interface Zone {
  stage: number; phase: 'idle' | 'wait' | 'shrink' | 'done'; /** seconds left in this phase */ left: number;
  x: number; z: number; r: number; nx: number; nz: number; nr: number; dps: number;
}
export interface Bullet { x: number; y: number; z: number; px: number; py: number; pz: number; vx: number; vy: number; vz: number; owner: number; weapon: WeaponId; t: number }
export interface Grenade { id: number; kind: ThrowId; pos: Vec3; prev: Vec3; vel: Vec3; fuse: number; owner: number }
export interface Smoke { x: number; y: number; z: number; /** current radius */ r: number; t: number; life: number }

/** What happened, for effects, sound, the interface and the ears of the bots. */
export type SimEvent =
  | { k: 'shot'; who: number; weapon: WeaponId; x: number; y: number; z: number; dx: number; dy: number; dz: number; quiet: boolean }
  | { k: 'impact'; x: number; y: number; z: number; nx: number; ny: number; nz: number; surface: Surface }
  | { k: 'hit'; who: number; by: number; /** by what: the same words as in 'out' */ how: WeaponId | ThrowId | 'melee' | 'zone' | 'fall' | 'drown' | 'vehicle' | 'explosion'; part: HitPart; amount: number; armour: boolean; broke: boolean; x: number; y: number; z: number }
  | { k: 'out'; who: number; by: number; how: WeaponId | ThrowId | 'melee' | 'zone' | 'fall' | 'drown' | 'vehicle' | 'explosion'; head: boolean; left: number; distance: number }
  | { k: 'step'; who: number; surface: Surface; /** 0..1, can be heard up to 45 m x loud */ loud: number; x: number; y: number; z: number }
  | { /** a blow lands, or misses, at the moment of contact */ k: 'melee'; who: number; on: 'air' | 'person' | 'wall'; surface: Surface; x: number; y: number; z: number }
  | { k: 'jump' | 'roll' | 'vault' | 'swing' | 'land' | 'splash' | 'chute' | 'exitPlane' | 'reload' | 'reloaded' | 'dry' | 'draw' | 'bolt' | 'healStart' | 'healed' | 'throw' | 'torch'; who: number; x: number; y: number; z: number }
  | { k: 'pickup'; who: number; item: ItemId; count: number; x: number; y: number; z: number }
  | { k: 'door'; id: number; open: boolean; x: number; y: number; z: number }
  | { k: 'bounce' | 'smoke'; x: number; y: number; z: number }
  | { k: 'boom'; /** whose explosion it was, -1 for nobody's */ by?: number; x: number; y: number; z: number }
  | { k: 'zone'; phase: Zone['phase']; stage: number }
  | { k: 'supply'; what: 'plane' | 'release' | 'landed' | 'opened'; crate: number; x: number; z: number }
  | { k: 'vehicle'; what: 'enter' | 'leave' | 'crash' | 'wreck'; id: number; who: number; power: number; x: number; y: number; z: number }
  | { k: 'notice'; text: string }
  | { k: 'end'; winner: number };

export interface MatchOptions {
  seed: number; difficulty: Difficulty; /** 0-24 at the start, or null for random */ hour: number | null; /** false keeps the hour fixed */ cycle: boolean;
  /** minutes for a whole day */ dayMinutes: number; /** 'ground' starts everyone standing on the map, for tests */ start: 'plane' | 'ground'; players?: number; /** no person playing: 50 bots */ spectate?: boolean; /** the player's unit, index into OUTFITS. Bots get a seeded mix of all units */ outfit?: number;
}
export type MatchPhase = 'drop' | 'play' | 'over';
export interface MatchState {
  opts: MatchOptions; world: World; time: number; tick: number; hour: number; /** 0 day .. 1 night */ night: number; phase: MatchPhase;
  pawns: Pawn[]; /** the person playing, or -1 */ player: number; alive: number;
  items: Map<number, GroundItem>; crates: Map<number, Crate>; vehicles: Vehicle[]; plane: Aircraft; zone: Zone;
  bullets: Bullet[]; grenades: Grenade[]; smokes: Smoke[];
  /** filled during step(). Whoever drives the match empties it after reading */
  events: SimEvent[]; /** events of the latest step only, for the bots */ heard: SimEvent[];
  winner: number;
  step(): void;
  itemsNear(x: number, z: number, r: number, out: GroundItem[]): GroundItem[];
  pawnsNear(x: number, z: number, r: number, out: Pawn[]): Pawn[];
}
/** Decides for one bot. Writes to pawn.intent and nothing else. */
export interface Brain { think(m: MatchState, me: Pawn, dt: number): void; /** where it means to land, for tests and the results screen */ target?: Vec3; /** short word for what it is doing, for debugging */ mood?: string }
export type BrainFactory = (m: MatchState, me: Pawn, seed: number) => Brain;
