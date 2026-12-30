// STUB: flat ground with one of each building. To be replaced.
import { BUILDING_TYPES, BUILDINGS } from '../shared/buildings.ts';
import type { Isle } from './parts.ts';
export function buildIsland(): Isle {
  let x = -150; const plots = BUILDING_TYPES.map((type, i) => { const w = BUILDINGS[type].w; x += w / 2 + 4; const p = { type, x, y: 2, z: -40, yaw: Math.PI, place: 0, seed: i }; x += w / 2; return p; });
  return { places: [{ id: 0, name: 'Testfield', kind: 'town', x: 0, z: 0, r: 200, heat: 0.5 }], plots, roads: [], bridges: [], lamps: [], trees: [], rocks: [], props: [], lootSpots: [], vehicleSpots: [], boxes: [],
    ground: () => 2, waterLevel: () => -Infinity, surface: () => 'grass', placeAt: () => null };
}
