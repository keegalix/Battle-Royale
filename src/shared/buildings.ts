// Footprints of the building types. The island lays out plots with these sizes and src/world/buildings fills them in, so the numbers here are the agreement between the two.
// Local axes: x along the front, z depth. The front door faces local -z. The origin is the middle of the footprint at ground-floor level.
import type { LootZone } from './types.ts';
export const BUILDINGS = {
  cottage:     { w: 10, d: 8,  floors: 1, loot: 'home' },
  house:       { w: 10, d: 9,  floors: 2, loot: 'home' },
  farmhouse:   { w: 14, d: 9,  floors: 2, loot: 'farm' },
  barn:        { w: 16, d: 11, floors: 1, loot: 'farm' },       // with a hay loft
  shop:        { w: 12, d: 10, floors: 2, loot: 'shop' },
  market:      { w: 26, d: 18, floors: 1, loot: 'shop' },
  apartment:   { w: 18, d: 14, floors: 5, loot: 'home' },
  office:      { w: 22, d: 18, floors: 8, loot: 'shop' },       // the city towers
  warehouse:   { w: 28, d: 18, floors: 1, loot: 'industry' },   // tall, with a mezzanine
  clinic:      { w: 20, d: 14, floors: 2, loot: 'medical' },
  barracks:    { w: 24, d: 10, floors: 1, loot: 'military' },
  hangar:      { w: 34, d: 26, floors: 1, loot: 'military' },
  watchtower:  { w: 5,  d: 5,  floors: 3, loot: 'military' },
  boathouse:   { w: 10, d: 12, floors: 1, loot: 'boathouse' },
  church:      { w: 12, d: 22, floors: 1, loot: 'home' },       // with a bell tower that can be climbed
} as const satisfies Record<string, { w: number; d: number; floors: number; loot: LootZone }>;
export type BuildingType = keyof typeof BUILDINGS;
export const BUILDING_TYPES = Object.keys(BUILDINGS) as BuildingType[];
