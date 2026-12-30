// STUB: four walls and a gap for a door. To be replaced.
import { BUILDINGS } from '../../shared/buildings.ts';
import { STOREY } from '../../shared/constants.ts';
import type { Box, Building, Plot } from '../../shared/types.ts';
export function buildBuilding(p: Plot, id: number, _firstDoor: number): Building {
  const { w, d, floors } = BUILDINGS[p.type], h = floors * STOREY, c = Math.cos(p.yaw), s = Math.sin(p.yaw);
  const box = (x: number, z: number, hx: number, hz: number): Box => ({ x: p.x + x * c + z * s, y: p.y + h / 2, z: p.z - x * s + z * c, hx, hy: h / 2, hz, yaw: p.yaw, surface: 'wood', building: id });
  return { id, plot: p, type: p.type, height: h, doors: [], nav: [], loot: [], windows: [], boxes: [box(0, d / 2, w / 2, 0.1), box(-w / 2, 0, 0.1, d / 2), box(w / 2, 0, 0.1, d / 2), box(-w / 4 - 0.3, -d / 2, w / 4 - 0.3, 0.1), box(w / 4 + 0.3, -d / 2, w / 4 - 0.3, 0.1)] };
}
