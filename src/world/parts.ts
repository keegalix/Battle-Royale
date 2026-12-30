// What the pieces of the world hand to each other. Orchestrator only.
import type { Box, Bridge, Building, Door, Lamp, LootSpot, Place, Plot, Prop, Road, Rock, Surface, Tree, VehicleSpot, World } from '../shared/types.ts';
export interface Isle {
  places: Place[]; plots: Plot[]; roads: Road[]; bridges: Bridge[]; lamps: Lamp[]; trees: Tree[]; rocks: Rock[]; props: Prop[]; lootSpots: LootSpot[]; vehicleSpots: VehicleSpot[];
  /** bridge decks, piers, railings, jetties, quarry and yard walls, solid props */ boxes: Box[];
  ground(x: number, z: number): number; waterLevel(x: number, z: number): number; surface(x: number, z: number): Surface; placeAt(x: number, z: number): Place | null;
}
export interface SolidParts { ground: Isle['ground']; waterLevel: Isle['waterLevel']; surface: Isle['surface']; boxes: Box[]; doors: Door[]; trees: Tree[]; rocks: Rock[] }
export type Solid = Pick<World, 'floor' | 'raycast' | 'clear' | 'cover' | 'move' | 'pushOut' | 'setDoor' | 'resetDoors'>;
export interface NavParts extends Isle { buildings: Building[]; doors: Door[]; solid: Solid }
export type Nav = Pick<World, 'findPath' | 'nearestWalkable'>;
