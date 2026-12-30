// Every part of the picture, in the order it is made. Orchestrator only.
import type { Layer, Stage } from '../shared/view.ts';
import type { World } from '../shared/types.ts';
import { createTerrain } from './terrain.ts';
import { createWater } from './water.ts';
import { createFoliage } from './foliage.ts';
import { createProps } from './props.ts';
import { createBuildings } from './buildings.ts';
import { createCharacters } from './characters.ts';
import { createVehicles } from './vehicles.ts';
import { createAircraft } from './aircraft.ts';
import { createItems } from './items.ts';
import { createViewmodel } from './viewmodel.ts';
import { createEffects } from './effects.ts';
export const PARTS: [string, (s: Stage, w: World) => Layer][] = [['Terrain', createTerrain], ['Water', createWater], ['Forests', createFoliage], ['Yards and fences', createProps], ['Buildings', createBuildings], ['People', createCharacters], ['Vehicles', createVehicles], ['Aircraft', createAircraft], ['Loot', createItems], ['Weapons', createViewmodel], ['Effects', createEffects]];
