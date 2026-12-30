// Puts the island together: layout, buildings, collision, routes. The same every time, so it is built once and shared by all matches.
import type { World } from '../shared/types.ts';
import { buildIsland } from './island.ts';
import { buildBuilding } from './buildings/index.ts';
import { createCollision } from './collision.ts';
import { createNav } from './nav.ts';

export function createWorld(): World {
  const isle = buildIsland(); let door = 0;
  const buildings = isle.plots.map((p, i) => { const b = buildBuilding(p, i, door); door += b.doors.length; return b; });
  const doors = buildings.flatMap(b => b.doors), lootSpots = [...isle.lootSpots, ...buildings.flatMap(b => b.loot)];
  const solid = createCollision({ ground: isle.ground, waterLevel: isle.waterLevel, surface: isle.surface, boxes: [...isle.boxes, ...buildings.flatMap(b => b.boxes)], doors, trees: isle.trees, rocks: isle.rocks });
  const nav = createNav({ ...isle, buildings, doors, solid });
  return { places: isle.places, plots: isle.plots, roads: isle.roads, bridges: isle.bridges, lamps: isle.lamps, trees: isle.trees, rocks: isle.rocks, props: isle.props, vehicleSpots: isle.vehicleSpots,
    ground: isle.ground, waterLevel: isle.waterLevel, surface: isle.surface, placeAt: isle.placeAt, buildings, doors, lootSpots, ...solid, ...nav };
}
