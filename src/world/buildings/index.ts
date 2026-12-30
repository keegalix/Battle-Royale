// Buildings: a plan for each plot (type, variant, mirrored or not; made once and shared) and its collision, doors, routes and loot in world coordinates.
import { BUILDINGS, type BuildingType } from '../../shared/buildings.ts';
import type { Box, Building, Door, NavNode, Plot } from '../../shared/types.ts';
import { finish } from './finish.ts';
import type { Draft, Plan } from './plan.ts';
import { cottage, house, farmhouse, apartment } from './homes.ts';
import { shop, market, office, clinic, church } from './town.ts';
import { barn, warehouse, boathouse, barracks, hangar, watchtower } from './yards.ts';

/** How to draft each type, and how many different ones there are (each also comes mirrored). */
export const TYPES: Record<BuildingType, [(variant: number) => Draft, number]> = { cottage: [cottage, 8], house: [house, 12], farmhouse: [farmhouse, 4], barn: [barn, 4], shop: [shop, 12], market: [market, 2], apartment: [apartment, 6], office: [office, 4], warehouse: [warehouse, 4], clinic: [clinic, 2], barracks: [barracks, 4], hangar: [hangar, 2], watchtower: [watchtower, 2], boathouse: [boathouse, 4], church: [church, 2] };
const made = new Map<string, Plan>(), mix = (n: number) => { n = Math.imul(n ^ (n >>> 16), 0x45d9f3b); n = Math.imul(n ^ (n >>> 13), 0x45d9f3b); return (n ^ (n >>> 16)) >>> 0; };
export function getPlan(type: BuildingType, variant: number, mirror: boolean): Plan { const key = `${type}${variant}${mirror ? 'm' : ''}`; let p = made.get(key); if (!p) { const d = TYPES[type][0](variant); made.set(key, p = finish(d, mirror, d.theme)); } return p; }
export function planOf(p: Plot): Plan { const h = mix(p.seed + 77), n = TYPES[p.type][1]; return getPlan(p.type, h % n, ((h >>> 12) & 1) === 1); }

export function buildBuilding(p: Plot, id: number, firstDoor: number): Building {
  const plan = planOf(p), c = Math.cos(p.yaw), s = Math.sin(p.yaw), X = (x: number, z: number) => p.x + x * c + z * s, Z = (x: number, z: number) => p.z - x * s + z * c;
  const boxes: Box[] = plan.boxes.map(b => { const x = (b.x0 + b.x1) / 2, z = (b.z0 + b.z1) / 2, o: Box = { x: X(x, z), y: p.y + (b.y0 + b.y1) / 2, z: Z(x, z), hx: (b.x1 - b.x0) / 2, hy: (b.y1 - b.y0) / 2, hz: (b.z1 - b.z0) / 2, yaw: p.yaw, surface: b.s, building: id }; if (b.open) o.open = true; return o; });
  const doors: Door[] = plan.doors.map((d, i) => ({ id: firstDoor + i, building: id, x: X(d.x, d.z), y: p.y + d.y, z: Z(d.x, d.z), yaw: d.yaw + p.yaw, w: d.w, h: d.h, swing: d.swing, open: false }));
  const nav: NavNode[] = plan.nav.map(n => ({ x: X(n.x, n.z), y: p.y + n.y, z: Z(n.x, n.z), links: n.links.slice(), door: n.door < 0 ? -1 : firstDoor + n.door, outside: n.outside }));
  return { id, plot: p, type: p.type, height: plan.height, boxes, doors, nav, loot: plan.loot.map(l => ({ x: X(l[0], l[2]), y: p.y + l[1], z: Z(l[0], l[2]), zone: BUILDINGS[p.type].loot, place: p.place })), windows: plan.windows.map(w => ({ x: X(w[0], w[2]), y: p.y + w[1], z: Z(w[0], w[2]) })) };
}
/** Every way in from outside for a plot, as the point 1.5 m in front of it and the direction outwards. Yards, walls, trees and other buildings must leave these free (about 1 m round the point and the strip up to the wall). */
export function entrances(p: Plot): { x: number; z: number; outX: number; outZ: number }[] {
  const c = Math.cos(p.yaw), s = Math.sin(p.yaw), plan = planOf(p); return plan.nav.filter(n => n.outside).map(n => { const e = plan.nav[n.links[0]], dx = n.x - e.x, dz = n.z - e.z, L = Math.hypot(dx, dz); return { x: p.x + n.x * c + n.z * s, z: p.z - n.x * s + n.z * c, outX: (dx * c + dz * s) / L, outZ: (dz * c - dx * s) / L }; });
}
