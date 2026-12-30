// Trees, bushes and rocks: which kinds grow where, how thick, and where none may stand.
import type { Rock, Tree } from '../shared/types.ts';
import { HALF, WORLD } from '../shared/constants.ts';
import { smooth } from '../shared/math.ts';
import { hash, vn } from './noise.ts';
import { USE, type Plan } from './plan.ts';
import { LAKE, QUARRY } from './terrain.ts';

/** Woods: middle, radius, how dense (1 is a wall of trunks), then the shares of fir, broadleaf and birch. */
export const WOODS: { name: string; x: number; z: number; r: number; k: number; mix: [number, number, number] }[] = [
  { name: 'Grimwood', x: -740, z: 345, r: 215, k: 1, mix: [0.95, 0.02, 0.03] }, { name: 'Grimwood south', x: -640, z: 545, r: 150, k: 0.85, mix: [0.85, 0.05, 0.1] }, { name: 'Pinewater', x: -850, z: 175, r: 110, k: 0.8, mix: [0.95, 0, 0.05] },
  { name: 'Signal slopes', x: -560, z: -440, r: 250, k: 0.62, mix: [0.96, 0, 0.04] }, { name: 'North slopes', x: -420, z: -760, r: 190, k: 0.7, mix: [1, 0, 0] }, { name: 'West slopes', x: -790, z: -560, r: 150, k: 0.65, mix: [1, 0, 0] }, { name: 'Falls wood', x: -200, z: -500, r: 130, k: 0.7, mix: [0.6, 0.1, 0.3] },
  { name: 'Silver Wood', x: 10, z: -385, r: 145, k: 0.8, mix: [0.04, 0.06, 0.9] }, { name: 'Abbey wood', x: 330, z: -530, r: 120, k: 0.75, mix: [0.1, 0.3, 0.6] }, { name: 'Ravenscar firs', x: 850, z: -640, r: 150, k: 0.75, mix: [0.9, 0, 0.1] }, { name: 'Windle birches', x: 800, z: -350, r: 105, k: 0.6, mix: [0.25, 0.05, 0.7] },
  { name: 'Fallow Down', x: 505, z: 45, r: 150, k: 0.8, mix: [0.05, 0.9, 0.05] }, { name: 'Copper Wood', x: -255, z: 480, r: 150, k: 0.85, mix: [0.03, 0.92, 0.05] }, { name: 'Wend wood', x: -120, z: 335, r: 100, k: 0.6, mix: [0, 0.7, 0.3] }, { name: 'South Down', x: -10, z: 745, r: 145, k: 0.8, mix: [0.15, 0.8, 0.05] }, { name: 'Halter Wood', x: 285, z: 400, r: 115, k: 0.75, mix: [0.1, 0.8, 0.1] }, { name: 'Cape pines', x: 610, z: 735, r: 110, k: 0.7, mix: [0.85, 0.1, 0.05] }, { name: 'Sentinel', x: 860, z: 180, r: 90, k: 0.6, mix: [0.8, 0.1, 0.1] }, { name: 'Lake wood', x: -540, z: -210, r: 95, k: 0.55, mix: [0.6, 0.1, 0.3] }, { name: 'North shore', x: 300, z: -800, r: 130, k: 0.6, mix: [0.8, 0, 0.2] }, { name: 'Lighthouse scrub', x: -720, z: 660, r: 90, k: 0.35, mix: [0.7, 0.1, 0.2] },
];
const best = { k: 0, mix: WOODS[0].mix };
/** How thick the wood is here, 0..1. The mix of the strongest wood is left in `mix`. */
export function woodAt(x: number, z: number): { k: number; mix: [number, number, number] } {
  best.k = 0; const e = (vn(x / 46 + 5, z / 46) - 0.5) * 70 + (vn(x / 17, z / 17 + 3) - 0.5) * 18;
  for (const w of WOODS) { const d = Math.hypot(x - w.x, z - w.z) + e; if (d > w.r) continue; const k = w.k * smooth(w.r, w.r * 0.72, d); if (k > best.k) { best.k = k; best.mix = w.mix; } }
  return best;
}

export function plantForest(P: Plan, ground: (x: number, z: number) => number, water: (x: number, z: number) => number): { trees: Tree[]; rocks: Rock[] } {
  const trees: Tree[] = [], rocks: Rock[] = [], r = P.rng.fork(3), step = 4.6, n = Math.floor(WORLD / step), taken = USE.road | USE.plot | USE.front | USE.prop | USE.wet | USE.keep | USE.path;
  const slope = (x: number, z: number) => Math.hypot(ground(x + 3, z) - ground(x - 3, z), ground(x, z + 3) - ground(x, z - 3)) / 6;
  const clear = (x: number, z: number, m: number) => !((P.use(x, z) | P.use(x + m, z) | P.use(x - m, z) | P.use(x, z + m) | P.use(x, z - m)) & taken);
  const pit = (x: number, z: number) => Math.hypot(x - QUARRY.x, (z - QUARRY.z) * 1.12) < QUARRY.r + 2;   // nothing grows in the quarry
  const plant = (x: number, z: number, kind: Tree['kind'], h: number, m = 1.8) => { if (pit(x, z) || !clear(x, z, m) || kind !== 3 && P.nearDoor(x, z, 0.6)) return false; const y = ground(x, z); if (y < 1.6 || water(x, z) > y - 0.5 || slope(x, z) > 0.8) return false; trees.push({ x, y: y - 0.05, z, h, kind, yaw: r.range(0, 6.283) }); return true; };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const a = hash(i * 3 + 1, j * 7 + 2), b = hash(i * 5 + 11, j * 3 + 7), c = hash(i + 77, j + 991), x = (i + 0.15 + a * 0.7) * step - HALF, z = (j + 0.15 + b * 0.7) * step - HALF, w = woodAt(x, z), y = w.k > 0 || c < 0.05 ? ground(x, z) : 0; if (y < 1.5) continue;
    const high = 1 - smooth(78, 98, y), glade = smooth(0.2, 0.34, vn(x / 31 + 60, z / 31)), k = w.k * high * glade, u = hash(i + 313, j + 17);
    if (c < k * 0.295) { const m = w.mix, kind = u < m[0] ? 0 : u < m[0] + m[1] ? 1 : 2, v = hash(i + 5, j + 401); plant(x, z, kind, kind === 0 ? 9 + v * 10 : kind === 1 ? 7.5 + v * 5.5 : 8 + v * 5); }
    else if (c < k * 0.325 && w.k > 0) plant(x, z, 3, 1.1 + u * 0.9, 1.2);
    else if (w.k > 0.02 && w.k < 0.3 && c > 0.955) plant(x, z, 3, 1.1 + u * 1.1, 1.2);        // undergrowth along the edge of a wood
    else if (c < 0.009 && y < 70) plant(x, z, u < 0.2 ? 0 : u < 0.7 ? 1 : 2, 7 + u * 6);     // single trees in the open
    else if (c < 0.019 && y < 60) plant(x, z, 3, 1 + u * 1, 1.2);
  }
  // town trees: those put down by hand, then a few on every green
  const town = (x: number, z: number, kind: Tree['kind'], h: number) => { if ((P.use(x, z) & (USE.road | USE.plot | USE.front | USE.prop | USE.wet)) || P.nearDoor(x, z, 2) || P.roadGap(x, z) < 0.8 || trees.some(t => Math.abs(t.x - x) < 4.5 && Math.abs(t.z - z) < 4.5)) return; trees.push({ x, y: ground(x, z) - 0.05, z, h, kind, yaw: r.range(0, 6.283) }); };
  for (const [x, z] of P.planted) town(x, z, 1, r.range(6.5, 8.5));
  for (const p of P.patches) if (p.tone === 'garden') { const a = p.poly[0], b = p.poly[1], d = p.poly[3], n = Math.hypot(b[0] - a[0], b[1] - a[1]) * Math.hypot(d[0] - a[0], d[1] - a[1]) / 95; for (let i = 0; i < n; i++) { const u = r.range(0.06, 0.94), v = r.range(0.06, 0.94); town(a[0] + (b[0] - a[0]) * u + (d[0] - a[0]) * v, a[1] + (b[1] - a[1]) * u + (d[1] - a[1]) * v, r.chance(0.65) ? 1 : 2, r.range(6, 9.5)); } }
  /** Would a rock of this size stick up through a bridge or its railing? */
  const onDeck = (x: number, z: number, s: number) => P.bridges.some(b => { const dx = b.b.x - b.a.x, dz = b.b.z - b.a.z, L = Math.hypot(dx, dz), t = Math.min(L + 7, Math.max(-7, ((x - b.a.x) * dx + (z - b.a.z) * dz) / L)); return Math.hypot(b.a.x + dx / L * t - x, b.a.z + dz / L * t - z) < b.width / 2 + s * 1.25 + 1 && ground(x, z) + s > b.a.y - 1; });
  const rock = (x: number, z: number, s: number) => { if (!clear(x, z, Math.max(1.5, s)) || P.nearDoor(x, z, s) || onDeck(x, z, s)) return; const y = ground(x, z); if (water(x, z) > y + 0.6) return; rocks.push({ x, y: y - s * 0.12, z, r: s, yaw: r.range(0, 6.283) }); };
  for (let j = 0; j < 46; j++) for (let i = 0; i < 46; i++) { const x = (i + r.next()) * 44.5 - HALF, z = (j + r.next()) * 44.5 - HALF, y = ground(x, z); if (y < 0.6) continue; const steep = slope(x, z), m = steep > 0.35 ? 4 : r.chance(0.6) ? r.int(1, 3) : 0; for (let q = 0; q < m; q++) rock(x + r.gauss() * 4, z + r.gauss() * 4, r.chance(0.3) ? r.range(1.3, steep > 0.35 ? 3 : 2) : r.range(0.6, 1.2)); }
  for (let i = 0; i < 70; i++) { const a = i / 70 * 6.283 + r.range(-0.04, 0.04), q = r.range(1.02, 1.14); rock(LAKE.x + Math.cos(a) * LAKE.rx * q, LAKE.z + Math.sin(a) * LAKE.rz * q * 1.1, r.range(0.5, 1.5)); }
  for (let i = 0; i < 40; i++) { const a = r.range(0, 6.283), q = r.range(20, 80); rock(QUARRY.x + Math.cos(a) * q, QUARRY.z + Math.sin(a) * q, r.range(0.7, 2.1)); }
  for (const b of P.bridges) for (const e of [b.a, b.b]) for (let i = 0; i < 5; i++) rock(e.x + r.range(-13, 13), e.z + r.range(-13, 13), r.range(0.6, 1.3));
  return { trees, rocks };
}
