// How each kind of room is furnished. Big things first, so small rooms still get what they are for.
import type { Draft, Item, Room } from './plan.ts';
import type { ItemKind } from './catalog.ts';
const area = (m: Room) => (m.r[2] - m.r[0]) * (m.r[3] - m.r[1]);
function light(d: Draft, m: Room, k: ItemKind = 'pendant') { if (m.h > 4.5) return; const [x0, z0, x1, z1] = m.r, lx = x1 - x0, lz = z1 - z0, nx = Math.max(1, Math.round(lx / 5.5)), nz = Math.max(1, Math.round(lz / 5.5)); for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) d.set(k, m.f, x0 + (i + 0.5) * lx / nx, z0 + (j + 0.5) * lz / nz, lx > lz ? 0 : 1, { y: m.y + m.h - (k === 'tube' ? 0.12 : 0.5) }); }
function rug(d: Draft, m: Room, w = 2.4, z = 1.7) { const lx = m.r[2] - m.r[0] - 0.8, lz = m.r[3] - m.r[1] - 0.8, r = lx < lz ? 1 : 0, L = Math.max(lx, lz), S = Math.min(lx, lz); if (S < 0.9) return; const [cx, cz] = [(m.r[0] + m.r[2]) / 2, (m.r[1] + m.r[3]) / 2]; if (d.solid.some(s => s.y0 < m.y + 0.5 && s.y1 > m.y - 0.05 && s.y1 - s.y0 > 2.5 && cx > s.r[0] - 1.2 && cx < s.r[2] + 1.2 && cz > s.r[1] - 0.8 && cz < s.r[3] + 0.8)) return; d.set('rug', m.f, cx, cz, r, { y: m.y, w: Math.min(w, L), d: Math.min(z, S) }); }
const pics = (d: Draft, m: Room, n: number) => { for (let i = 0; i < n; i++) d.hang(m, 'picture', 1.35 + d.rng.next() * 0.2, { w: 0.5 + d.rng.next() * 0.5, h: 0.45 + d.rng.next() * 0.3 }); };
/** sofa with a low table before it, and something to look at across the room */
function lounge(d: Draft, m: Room) {
  const s = d.along(m, 'sofa', { mid: true, front: 1.5 }); if (!s) { d.along(m, 'armchair'); return; }
  const [ux, uz] = [[0, -1], [-1, 0], [0, 1], [1, 0]][s.r]; d.put('coffee', m.f, s.x + ux * 1.05, s.z + uz * 1.05, s.r, { y: m.y, loose: true }); { const q = s.r & 1, hx = q ? 0.75 : 1.15, hz = q ? 1.15 : 0.75, C = (v: number, a: number, b: number, h: number) => a + h + 0.05 > b - h - 0.05 ? (a + b) / 2 : Math.min(b - h - 0.05, Math.max(a + h + 0.05, v)); if (m.r[2] - m.r[0] > hx * 2 && m.r[3] - m.r[1] > hz * 2) d.set('rug', m.f, C(s.x + ux * 1.2, m.r[0], m.r[2], hx), C(s.z + uz * 1.2, m.r[1], m.r[3], hz), s.r, { y: m.y, w: 2.3, d: 1.5 }); }
  d.along(m, d.theme === 'old' || d.rng.chance(0.3) ? 'fireplace' : 'tv', { side: [(s.r + 2) & 3, (s.r + 1) & 3, (s.r + 3) & 3], mid: true });
}
function eat(d: Draft, m: Room, big = false) { const t = d.middle(m, big ? 'longtable' : 'table', { gap: 1.28 }) ?? d.along(m, 'table', { w: 1.2, d: 0.75, front: 1.3, mid: true }); d.chairs(t, big ? 3 : 2, 'chair', big); }
/** the same thing in a grid of rows. pitch from middle to middle */
export function rows(d: Draft, m: Room, k: ItemKind, r: number, px: number, pz: number, margin: [number, number], o: { p?: number; w?: number; d?: number; h?: number; each?: (x: number, z: number, i: number, j: number) => void } = {}) {
  const [x0, z0, x1, z1] = m.r, lx = x1 - x0 - margin[0] * 2, lz = z1 - z0 - margin[1] * 2, nx = Math.max(1, Math.floor(lx / px + 1.001)), nz = Math.max(1, Math.floor(lz / pz + 1.001));
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const x = (x0 + x1) / 2 + (i - (nx - 1) / 2) * px, z = (z0 + z1) / 2 + (j - (nz - 1) / 2) * pz; if (o.p !== undefined && !d.rng.chance(o.p)) continue; if (d.put(k, m.f, x, z, r, { y: m.y, w: o.w, d: o.d, h: o.h })) o.each?.(x, z, i, j); }
}
export const RECIPES: Record<string, (d: Draft, m: Room) => void> = {
  dark() {}, lobby() {}, shop() {},
  stairwell(d, m) { light(d, m, 'tube'); }, plainhall(d, m) { d.along(m, 'cabinet', { front: 0.8, p: 0.7 }); d.along(m, 'plant', { front: 0 }); light(d, m, 'tube'); },
  living(d, m) { lounge(d, m); if (area(m) > 14) d.along(m, 'bookshelf', { p: 0.8 }); if (area(m) > 20) d.along(m, 'armchair', { p: 0.7 }); if (area(m) > 26) { d.along(m, 'piano', { p: 0.4 }); d.along(m, 'dresser', { p: 0.7 }); } d.along(m, 'clock', { p: 0.25 }); d.along(m, 'plant', { p: 0.8, front: 0 }); d.along(m, 'floorlamp', { p: 0.6, front: 0 }); pics(d, m, 3); light(d, m); },
  kitchen(d, m) { d.along(m, 'kitchen', { front: 0.9, w: area(m) > 12 ? 2.6 : 2.1 }) ?? d.along(m, 'kitchen', { front: 0.8, w: 1.6 }); d.along(m, 'fridge'); eat(d, m); if (area(m) > 11) d.along(m, 'cupboard', { p: 0.7 }); pics(d, m, 1); light(d, m); },
  livingkitchen(d, m) { const c = (m.r[1] + m.r[3]) / 2, a: Room = { ...m, r: [m.r[0], c, m.r[2], m.r[3]] }, b: Room = { ...m, r: [m.r[0], m.r[1], m.r[2], c] }, [q, p] = d.rng.chance(0.5) ? [a, b] : [b, a]; d.along(q, 'kitchen', { front: 0.9 }) ?? d.along(q, 'kitchen', { front: 0.8, w: 1.7 }); d.along(q, 'fridge'); eat(d, q); lounge(d, p); d.along(p, 'bookshelf', { p: 0.8 }); d.along(p, 'armchair', { p: 0.5 }); d.along(m, 'plant', { front: 0 }); pics(d, m, 3); light(d, m); },
  farmkitchen(d, m) { d.along(m, 'kitchen', { front: 0.9 }); d.along(m, 'stove'); d.along(m, 'fridge', { p: 0.6 }); eat(d, m, true); d.along(m, 'cupboard', { n: 2 }); d.along(m, 'milkcans', { p: 0.8 }); pics(d, m, 2); light(d, m); },
  bedroom(d, m) { const b = d.along(m, area(m) > 9 ? 'bed' : 'single', { mid: true, front: 0.6 }) ?? d.along(m, 'single', { front: 0.6 }); if (b) for (const s of [-1, 1]) { const q = b.r & 1; d.put('nightstand', m.f, b.x + (q ? (b.r === 1 ? 0.8 : -0.8) : s * (b.w / 2 + 0.27)), b.z + (q ? s * (b.w / 2 + 0.27) : b.r === 0 ? 0.8 : -0.8), b.r, { y: m.y, loose: true }); } d.along(m, 'wardrobe'); d.along(m, d.rng.chance(0.5) ? 'desk' : 'dresser', { p: 0.8 }); rug(d, m, 2, 1.4); pics(d, m, 2); light(d, m); },
  kids(d, m) { d.along(m, 'single', { front: 0.6 }); if (area(m) > 9) d.along(m, 'single', { front: 0.6, p: 0.6 }); d.along(m, 'toybox'); d.along(m, 'desk', { p: 0.6 }); d.along(m, 'bookshelf', { p: 0.6 }); rug(d, m, 1.6, 1.3); pics(d, m, 3); light(d, m); },
  bath(d, m) { d.along(m, 'bath', { front: 0.6 }) ?? d.along(m, 'washer'); d.along(m, 'toilet', { front: 0.6 }); d.along(m, 'basin', { front: 0.6 }); d.along(m, 'washer', { p: 0.6 }); light(d, m); },
  hall(d, m) { d.along(m, 'coats', { p: 0.8, front: 0.8 }); d.along(m, 'dresser', { p: 0.6, front: 0.8, w: 0.9, d: 0.4 }); d.along(m, 'plant', { p: 0.5, front: 0 }); pics(d, m, 2); light(d, m); },
  landing(d, m) { d.along(m, 'dresser', { p: 0.7, front: 0.8, w: 0.9, d: 0.38 }); d.along(m, 'heater', { p: 0.6, front: 0 }); pics(d, m, 1); light(d, m, 'tube'); },
  store(d, m) { d.along(m, 'cupboard'); d.along(m, 'smallcrate', { n: 2, front: 0.5 }); d.along(m, 'washer', { p: 0.5 }); d.along(m, 'sacks', { p: 0.4, front: 0.5 }); light(d, m); },
  laundry(d, m) { d.along(m, 'washer', { n: 4 }); d.along(m, 'workbench', { w: 1.6 }); d.along(m, 'crates', { p: 0.6 }); d.along(m, 'barrel', { p: 0.6 }); light(d, m, 'tube'); },
  renovation(d, m) { d.middle(m, 'workbench', { p: 0.9 }); d.middle(m, 'pallets', { n: 2 }); d.along(m, 'crates', { n: 2 }); d.along(m, 'sacks', { n: 2 }); d.along(m, 'crate'); d.along(m, 'barrel', { n: 2 }); d.along(m, 'toolchest'); light(d, m); },
  // shops
  office(d, m) { const t = d.along(m, 'workdesk', { front: 1.0 }); if (t) d.chairs(t, 1); d.along(m, 'cabinet', { n: 2 }); d.along(m, 'bookshelf', { p: 0.6 }); d.along(m, 'plant', { front: 0, p: 0.7 }); pics(d, m, 1); light(d, m, 'tube'); },
  boss(d, m) { const t = d.middle(m, 'desk', { w: 2.0, d: 0.9, gap: 1.28 }); d.chairs(t, 1); d.along(m, 'sofa', { mid: true }); d.along(m, 'bookshelf', { n: 2 }); d.along(m, 'cabinet', { p: 0.6 }); d.along(m, 'plant', { front: 0, n: 2 }); rug(d, m); pics(d, m, 2); light(d, m); },
  stock(d, m) { d.along(m, 'wallshelf', { n: 2 }); d.along(m, 'crates', { n: 2 }); d.along(m, 'crate', { n: 2 }); d.along(m, 'smallcrate', { n: 2, front: 0.4 }); if (area(m) > 14) d.middle(m, 'pallet', { n: 2 }); light(d, m, 'tube'); },
  breakroom(d, m) { d.along(m, 'kitchen', { w: 2.1 }); d.along(m, 'fridge'); d.along(m, 'vending', { p: 0.8 }); eat(d, m); d.along(m, 'sofa', { p: 0.6 }); d.hang(m, 'whiteboard', 1.1, {}); light(d, m, 'tube'); },
  // offices
  cubicles(d, m) { rows(d, m, 'pod', 0, 4.5, 3.5, [2.3, 1.9], { p: 0.85 }); d.along(m, 'cabinet', { n: 2 }); d.along(m, 'copier'); d.along(m, 'plant', { front: 0, n: 2 }); d.along(m, 'waterer'); light(d, m, 'tube'); },
  meeting(d, m) { const t = d.middle(m, 'meeting', { gap: 1.28, w: Math.min(3.6, Math.max(m.r[2] - m.r[0], m.r[3] - m.r[1]) - 2) }) ?? d.middle(m, 'table'); d.chairs(t, 2); d.hang(m, 'whiteboard', 1.0, { mid: true }); d.along(m, 'cabinet', { p: 0.7 }); d.along(m, 'plant', { front: 0 }); light(d, m, 'tube'); },
  canteen(d, m) { d.along(m, 'counter', { front: 1 }); d.along(m, 'vending', { n: 2 }); d.along(m, 'fridge'); rows(d, m, 'table', 0, 4.2, 3.2, [2.2, 1.8], { p: 0.8, each: (x, z) => { d.put('chair', m.f, x + 0.3, z - 0.72, 2, { loose: true, y: m.y }); d.put('chair', m.f, x - 0.3, z + 0.72, 0, { loose: true, y: m.y }); } }); d.along(m, 'sofa', { n: 2 }); d.along(m, 'plant', { front: 0, n: 2 }); light(d, m); },
  servers(d, m) { rows(d, m, 'rack', 1, 2.3, 3.6, [1.5, 1.9], { w: 2.4 }); d.along(m, 'workdesk'); /* only where one can still pass in front: between two cabinets, the wall and the racks someone would be shut in */ for (let i = 0; i < 2; i++) d.along(m, 'cabinet', { side: [1, 3] }); light(d, m, 'tube'); },
  archive(d, m) { rows(d, m, 'wallshelf', 0, 2.05, 1.9, [1.6, 1.3], { p: 0.85 }); d.along(m, 'workdesk'); d.along(m, 'crates', { p: 0.8 }); light(d, m, 'tube'); },
  loungeroom(d, m) { for (let i = 0; i < 1 + area(m) / 60; i++) { const s = d.middle(m, 'sofa', { gap: 0.8, n: 1, r: d.rng.chance(0.5) ? 0 : 2 }); if (s) d.put('coffee', m.f, s.x, s.z + (s.r ? 1.05 : -1.05), 0, { y: m.y, loose: true }); } d.along(m, 'vending', { p: 0.7 }); d.along(m, 'bookshelf', { n: 2 }); d.middle(m, 'planter', { n: 2 }); d.along(m, 'plant', { front: 0, n: 2 }); rug(d, m, 3.4, 2.4); pics(d, m, 2); light(d, m); },
  toilets(d, m) { d.along(m, 'toilet', { n: 2, front: 0.6 }); d.along(m, 'basin', { n: 2, front: 0.6 }); light(d, m, 'tube'); },
  corridor(d, m) { d.along(m, 'seats', { p: 0.8, front: 0.9 }); d.along(m, 'cabinet', { p: 0.6, front: 0.9 }); d.along(m, 'plant', { front: 0, p: 0.7 }); d.along(m, 'waterer', { p: 0.5 }); pics(d, m, 2); light(d, m, 'tube'); },
  // clinic
  waiting(d, m) { d.along(m, 'seats', { n: 3 }); d.middle(m, 'planter', { p: 0.6 }); d.along(m, 'vending'); d.along(m, 'plant', { front: 0, n: 2 }); d.along(m, 'waterer'); pics(d, m, 3); light(d, m, 'tube'); },
  exam(d, m) { const g = d.along(m, 'gurney', { front: 0.8 }); if (g) d.put('screen', m.f, g.x + (g.r & 1 ? 0 : 0.95), g.z + (g.r & 1 ? 0.95 : 0), g.r & 1 ? 0 : 1, { y: m.y, loose: true }); d.along(m, 'workdesk'); d.along(m, 'medcabinet'); d.along(m, 'basin'); d.along(m, 'trolley', { p: 0.7 }); pics(d, m, 1); light(d, m, 'tube'); },
  ward(d, m) { for (let i = 0; i < 6; i++) { const g = d.along(m, 'gurney', { side: i % 2 ? [0, 2] : [2, 0], front: 0.7 }); if (!g) break; d.put('nightstand', m.f, g.x + 0.72, g.z + (g.r === 0 ? 0.75 : -0.75), g.r, { y: m.y, loose: true }); if (i % 2 === 0) d.put('screen', m.f, g.x - 0.62, g.z, 1, { y: m.y, loose: true }); } d.along(m, 'medcabinet', { n: 2 }); d.along(m, 'trolley'); light(d, m, 'tube'); },
  surgery(d, m) { d.middle(m, 'operating', { gap: 1.1 }); d.along(m, 'medcabinet', { n: 2 }); d.along(m, 'trolley', { n: 2 }); d.along(m, 'basin'); d.along(m, 'xray', { p: 0.8 }); light(d, m, 'tube'); },
  lab(d, m) { d.along(m, 'labbench', { n: 2 }); d.middle(m, 'labbench', {}); d.along(m, 'medcabinet', { n: 2 }); d.along(m, 'fridge'); light(d, m, 'tube'); },
  pharmacy(d, m) { d.along(m, 'medcabinet', { n: 4 }); d.along(m, 'wallshelf', { n: 1 }); d.middle(m, 'labbench', { w: 1.6 }); d.along(m, 'smallcrate', { front: 0.4 }); light(d, m, 'tube'); },
  // army
  dorm(d, m) { for (let i = 0; i < 8; i++) if (!d.along(m, 'bunk', { side: i % 2 ? [0, 2] : [2, 0], front: 0.75 })) break; d.along(m, 'lockers', { n: 3 }); d.along(m, 'ammo', { n: 2, front: 0.5 }); light(d, m, 'tube'); },
  mess(d, m) { const t = d.middle(m, 'longtable', { gap: 1.28 }); d.chairs(t, 3); d.along(m, 'kitchen'); d.along(m, 'fridge'); d.along(m, 'lockers'); d.along(m, 'radio', { p: 0.8 }); pics(d, m, 1); light(d, m, 'tube'); },
  armoury(d, m) { d.along(m, 'gunrack', { n: 3 }); d.along(m, 'ammos', { n: 2 }); d.along(m, 'ammo', { n: 2, front: 0.5 }); d.middle(m, 'workbench', { p: 0.7 }); light(d, m, 'tube'); },
  briefing(d, m) { d.chairs(d.middle(m, 'maptable', { gap: 1.28 }), 1); d.along(m, 'radio'); d.along(m, 'cabinet', { n: 2 }); d.along(m, 'workdesk'); d.hang(m, 'whiteboard', 1.0, { mid: true }); light(d, m, 'tube'); },
  parts(d, m) { d.along(m, 'wallshelf', { n: 3 }); d.along(m, 'workbench'); d.along(m, 'toolchest', { n: 2 }); d.along(m, 'barrel', { n: 2 }); light(d, m, 'tube'); },
  // church
  vestry(d, m) { d.along(m, 'wardrobe'); d.along(m, 'desk'); d.along(m, 'bookshelf'); d.along(m, 'chair', { n: 2, front: 0.3 }); d.along(m, 'smallcrate', { front: 0.4 }); d.along(m, 'candles', { front: 0 }); pics(d, m, 2); light(d, m); },
};
export const furnish = (d: Draft, m: Room) => { (RECIPES[m.kind] ?? RECIPES.store)(d, m); };
export type { Item };
