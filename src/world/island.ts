// Builds the island: land, roads, plots, fields, furniture, woods. The same every time, and only once: the drawing asks islandData() for the details the World does not carry.
import { HALF } from '../shared/constants.ts';
import type { Place, Surface } from '../shared/types.ts';
import { PROP_KINDS } from './propkinds.ts';
import { furnish, ploughFields } from './furnish.ts';
import { plantForest } from './forest.ts';
import { gradeLand, profileRoads } from './grade.ts';
import { drawMap } from './layout.ts';
import type { Isle } from './parts.ts';
import { Frame, plotSeed, quad, USE, type Deck, type P2, type Plan } from './plan.ts';
import { CELL, GV, QUARRY, sampler, shapeLand, type Land } from './terrain.ts';

/** decks: everything besides terrain that people walk on outdoors, for routes. */
export type IslandIsle = Isle & { decks: Deck[] };
export interface IslandData { isle: IslandIsle; land: Land; plan: Plan; decks: Deck[]; notes: string[]; ms: Record<string, number> }
let made: IslandData | null = null;
export const islandData = (): IslandData => made ??= make();
export const buildIsland = (): IslandIsle => islandData().isle;

const SURF: Surface[] = ['grass', 'dirt', 'road', 'sand', 'rock', 'wood', 'concrete', 'metal', 'water'], code = (s: Surface) => SURF.indexOf(s);
/** The strip a road covers between points i and i + 1, `extra` wider on each side. Joints are cut square to the bend, so strips meet without gaps. */
export function roadQuad(pts: P2[], i: number, w: number, o: P2[] = []): P2[] {
  for (const [k, s] of [[i, -1], [i + 1, -1], [i + 1, 1], [i, 1]] as const) { const a = pts[Math.max(0, k - 1)], b = pts[Math.min(pts.length - 1, k + 1)], p = pts[k]; let dx = b[0] - a[0], dz = b[1] - a[1]; const d = Math.hypot(dx, dz) || 1; dx /= d; dz /= d; const q = pts[Math.min(k, i) + 1] ?? pts[k], q0 = pts[Math.min(k, i)], ex = q[0] - q0[0], ez = q[1] - q0[1], e = Math.hypot(ex, ez) || 1, c = Math.max(0.6, (dx * ex + dz * ez) / e); o.push([p[0] - dz * s * w / c, p[1] + dx * s * w / c]); } return o;
}

function make(): IslandData {
  const ms: Record<string, number> = {}; let t = performance.now(); const lap = (n: string) => { const q = performance.now(); ms[n] = Math.round(q - t); t = q; };
  const L = drawMap(), P = L.plan; lap('layout'); const land = shapeLand(P.pads); lap('land'); const notes = [...P.refused, ...profileRoads(P, land)]; gradeLand(P, land); lap('grade');
  const ground = sampler(land.h), level = sampler(land.lev);
  const waterLevel = (x: number, z: number) => { const l = level(x, z); return l > ground(x, z) ? l : -Infinity; };
  for (const r of P.roads) for (let i = 0; i < r.pts.length - 1; i++) { if (r.span && i >= r.span[0] && i < r.span[1]) continue; P.mark(roadQuad(r.pts, i, r.width / 2 + r.pave + (r.kind === 'path' ? 0.6 : 0.9)), r.kind === 'path' ? USE.path | USE.road : USE.road); }
  for (let j = 0; j < HALF; j++) for (let i = 0; i < HALF; i++) { const x = i * 2 + 1 - HALF, z = j * 2 + 1 - HALF; if (level(x, z) > ground(x, z) - 0.15) P.used[j * HALF + i] |= USE.wet; }
  const fields = ploughFields(P, ground); lap('fields'); const F = furnish(L, ground, level); lap('furnish');
  // hedges, walls and bales of the fields go in last, so a gate stays where something else stands
  const solid = (kind: keyof typeof PROP_KINDS, x: number, z: number, yaw: number, on: number) => { const k = PROP_KINDS[kind], w = P.offRoad(x, z, k.foot[0], k.foot[1], yaw, undefined, kind !== 'bale' && kind !== 'haystack'); if (!w) return; [x, z] = w; const q = quad(x, z, k.foot[0], k.foot[1], yaw); if (!P.free(q, on) || P.inWay(q)) return; const y = Math.min(ground(x, z), ground(...q[0]) + 0.35, ground(...q[2]) + 0.35), f = new Frame(x, z, yaw); F.props.push({ kind, x, y, z, yaw, scale: 1 }); P.mark(q, USE.prop); for (const b of k.boxes) { const [bx, bz] = f.at(b[0], b[2]); F.boxes.push({ x: bx, y: y + b[1], z: bz, hx: b[3], hy: b[4], hz: b[5], yaw, surface: b[6], building: -1, ...((b as unknown[])[7] ? { open: true } : {}) }); } };
  for (const e of fields.edges) for (let i = 0; i < e.pts.length - 1; i++) { const [a, b] = [e.pts[i], e.pts[i + 1]], d = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.floor(d / 4 + 0.3), yaw = Math.atan2(-(b[1] - a[1]), b[0] - a[0]); for (let q = 0; q < n; q++) { const m = (q + 0.5) / n; solid(e.kind, a[0] + (b[0] - a[0]) * m, a[1] + (b[1] - a[1]) * m, yaw, USE.road | USE.plot | USE.front | USE.wet); } }
  for (const b of fields.bales) solid(b.kind, b.x, b.z, b.yaw, USE.road | USE.plot | USE.front | USE.prop | USE.wet); lap('edges');
  for (const p of P.patches) if (p.tone === 'yard' || p.surface === 'concrete') P.mark(p.poly, USE.keep); const { trees, rocks } = plantForest(P, ground, level); lap('woods');
  // what the ground is made of, on a 2 m grid
  const N = HALF, surf = new Uint8Array(N * N); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = i * 2 + 1 - HALF, z = j * 2 + 1 - HALF, y = ground(x, z), k = (j >> 1) * GV + (i >> 1), s = Math.max(Math.abs(ground(x + 2, z) - ground(x - 2, z)), Math.abs(ground(x, z + 2) - ground(x, z - 2))) / 4; surf[j * N + i] = level(x, z) > y + 0.3 ? 8 : s > 0.75 || y > 92 || Math.hypot(x - QUARRY.x, z - QUARRY.z) < QUARRY.r ? 4 : y < 2.3 && land.inland[k] < 60 || land.bank[k] < 1.5 ? 3 : 0; }
  for (const p of [...P.patches].sort((a, b) => a.layer - b.layer)) if (p.surface && p.tone !== 'line') {   // in the order they are drawn
     const c = code(p.surface); P.each(p.poly, k => { surf[k] = c; }); }
  for (const pass of ['path', 'track', 'rail', 'pave', 'street', 'highway']) for (const r of P.roads) { if (pass !== 'pave' && r.kind !== pass) continue; if (pass === 'pave' && !r.pave) continue; const c = pass === 'pave' ? 6 : pass === 'path' || pass === 'track' || pass === 'rail' ? 1 : 2, w = r.width / 2 + (pass === 'pave' ? r.pave : 0); for (let i = 0; i < r.pts.length - 1; i++) if (!r.span || i < r.span[0] || i >= r.span[1]) P.each(roadQuad(r.pts, i, w), k => { surf[k] = c; }); }
  const surface = (x: number, z: number): Surface => { let i = (x + HALF) >> 1, j = (z + HALF) >> 1; i = i < 0 ? 0 : i >= N ? N - 1 : i; j = j < 0 ? 0 : j >= N ? N - 1 : j; return SURF[surf[j * N + i]]; };
  const places = P.places, placeAt = (x: number, z: number): Place | null => { let b: Place | null = null, m = 1; for (let i = 0; i < places.length; i++) { const p = places[i], dx = p.x - x, dz = p.z - z, q = (dx * dx + dz * dz) / (p.r * p.r); if (q < m) { m = q; b = p; } } return b; };
  const isle: IslandIsle = {
    places, plots: P.plots.map((p, i) => ({ type: p.type, x: p.x, y: p.y, z: p.z, yaw: p.yaw, place: p.place, seed: plotSeed(i) })),
    roads: P.roads.map(r => ({ kind: r.kind, width: r.width, pts: r.pts.map(([x, z], i) => ({ x, y: r.span && i >= r.span[0] && i <= r.span[1] ? P.bridges[r.bridge!].a.y : ground(x, z), z })) })),
    bridges: P.bridges, lamps: F.lamps, trees, rocks, props: F.props, lootSpots: F.loot, vehicleSpots: F.vehicles, boxes: F.boxes, decks: F.decks, ground, waterLevel, surface, placeAt,
  };
  lap('surface'); return { isle, land, plan: P, decks: F.decks, notes, ms };
}
export { CELL };
