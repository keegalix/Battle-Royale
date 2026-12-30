// A small made-up world for the headless tests: a fake ground plus whatever boxes, doors, trees and rocks a test asks for.
import { createCollision } from '../src/world/collision.ts';
import type { Box, Door, LootSpot, Place, Rock, Surface, Tree, VehicleSpot, World } from '../src/shared/types.ts';
export interface Setup { ground?: (x: number, z: number) => number; water?: (x: number, z: number) => number; surface?: Surface; boxes?: Box[]; doors?: Door[]; trees?: Tree[]; rocks?: Rock[]; places?: Place[]; loot?: LootSpot[]; vehicles?: VehicleSpot[] }
export function testWorld(o: Setup = {}): World {
  const ground = o.ground ?? (() => 0), waterLevel = o.water ?? (() => -Infinity), surface = () => o.surface ?? 'grass' as Surface, doors = o.doors ?? [], trees = o.trees ?? [], rocks = o.rocks ?? [];
  const solid = createCollision({ ground, waterLevel, surface, boxes: o.boxes ?? [], doors, trees, rocks });
  return { places: o.places ?? [], plots: [], roads: [], bridges: [], lamps: [], trees, rocks, props: [], buildings: [], doors, lootSpots: o.loot ?? [], vehicleSpots: o.vehicles ?? [], ground, waterLevel, surface, placeAt: () => null, ...solid,
    findPath: (a, b) => ({ done: true, path: [a, b], step: () => true, cancel() {} }), nearestWalkable: (x, z) => ground(x, z) > waterLevel(x, z) ? { x, y: ground(x, z), z } : null };
}
/** Box by its middle on the floor plan, its bottom and its top. */
export const box = (x: number, z: number, w: number, d: number, y0: number, y1: number, yaw = 0, more: Partial<Box> = {}): Box => ({ x, z, y: (y0 + y1) / 2, hx: w / 2, hz: d / 2, hy: (y1 - y0) / 2, yaw, surface: 'concrete', building: -1, ...more });
export const door = (id: number, x: number, y: number, z: number, yaw: number, w = 1.2, h = 2.2): Door => ({ id, building: 0, x, y, z, yaw, w, h, swing: 1, open: false });
import { Match } from '../src/sim/match.ts';
import type { BrainFactory, MatchOptions, Pawn, SimEvent } from '../src/shared/types.ts';
export const idle: BrainFactory = () => ({ think() {} });
/** Everybody stands far apart in the open and does nothing; the test moves them. */
export function testMatch(w: World, o: Partial<MatchOptions> = {}, brain = idle): Match { return new Match({ seed: 5, difficulty: 'regular', hour: 12, cycle: false, dayMinutes: 20, start: 'ground', players: 2, ...o }, w, brain); }
export function put(p: Pawn, x: number, y: number, z: number, yaw = 0, pitch = 0) { p.pos.x = p.prev.x = x; p.pos.y = p.prev.y = y; p.pos.z = p.prev.z = z; p.yaw = p.body = p.intent.yaw = yaw; p.pitch = p.intent.pitch = pitch; p.vel.x = p.vel.y = p.vel.z = 0; }
export function run(m: Match, secs: number, each?: (t: number) => void | boolean): SimEvent[] { const all: SimEvent[] = [], n = Math.round(secs * 60); for (let i = 0; i < n; i++) { const stop = each?.(i / 60); m.step(); all.push(...m.events); m.events.length = 0; if (stop) break; } return all; }
