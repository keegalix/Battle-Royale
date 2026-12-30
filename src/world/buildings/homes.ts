// Places people live in: cottage, house, farmhouse, block of flats.
import { Draft, type Room } from './plan.ts';
import { furnish } from './rooms.ts';
const roofOver = (D: Draft, y: number, kind: number, pitch: number, style = 'tiles') => { const hw = D.w / 2, hd = D.d / 2; return kind === 0 ? D.roof({ y, ax: 0, prof: [[hd, 0], [0, hd * pitch]], style }) : kind === 1 ? D.roof({ y, ax: 1, prof: [[hw, 0], [0, hw * pitch]], style }) : D.roof({ y, ax: 0, prof: [[hd, 0], [0, hd * pitch]], hip: hd * 0.95, style }); };
function chimney(D: Draft, x: number, z: number) { const r = D.roofs[0], h = r.prof[r.prof.length - 1][1]; D.set('chimney', D.ys.length - 2, x, z, 0, { y: r.y, h: h * 0.72 + 0.95, ext: true }); }
const all = (D: Draft) => { for (const m of D.rooms) furnish(D, m); };

export function cottage(v: number): Draft {
  const D = new Draft('cottage', v), X = D.ix, Z = D.iz, top = D.ceil(0); D.ground(); D.shell(top); D.theme = v & 1 ? 'old' : 'plain';
  if (v % 2 === 0) {
    D.inner(0, 1, 1.0, -Z, Z, [[-1.7, 'door', 1.1, 1], [2.4, 'door', 1.1, 1]]); D.inner(0, 0, 0.8, 1.07, X); D.room(0, -X, -Z, 0.93, Z, 'livingkitchen'); D.room(0, 1.07, -Z, X, 0.73, 'bedroom'); D.room(0, 1.07, 0.87, X, Z, 'bath');
    D.door(D.F, 0, -1.4, { style: 'home' }); if (v % 4 === 0) D.door(D.B, 0, -3.4, { style: 'home', w: 1.1 }); D.wins(D.F, [0], 4, { w: 1.2 }); D.wins(D.B, [0], 4); D.wins(D.L, [0], 2, { w: 1.2 }); D.wins(D.R, [0], 2);
  } else {
    D.inner(0, 0, 0.5, -X, X, [[-2.6, 'door', 1.1, 1], [2.3, 'gap', 1.4]]); D.inner(0, 1, -0.2, 0.57, Z, []); D.room(0, -X, -Z, X, 0.43, 'living'); D.room(0, -X, 0.57, -0.27, Z, 'bedroom'); D.room(0, -0.13, 0.57, X, Z, 'kitchen');
    D.door(D.F, 0, 1.6, { style: 'home' }); D.door(D.B, 0, 3.6, { style: 'home', w: 1.1 }); D.wins(D.F, [0], 3, { w: 1.5 }); D.wins(D.B, [0], 4); D.wins(D.L, [0], 2); D.wins(D.R, [0], 2);
  }
  D.quota = [D.rng.int(4, 5)]; all(D); roofOver(D, top, [0, 1, 0, 2][v % 4], [0.72, 0.62, 0.85, 0.7][v % 4], v % 4 === 2 ? 'thatch' : 'tiles'); chimney(D, v & 1 ? -2.6 : 2.9, 0.4); return D;
}

/** hall through the middle with the stairs in it, rooms on both sides */
function middleHall(D: Draft, farm: boolean) {
  const X = D.ix, Z = D.iz; D.stairs(-0.68, -2.3, 1, D.ys[0], D.ys[1], { rail: 'en' });
  // ground floor
  const L = farm ? 1.6 : 9; D.inner(0, 1, -1.3, -Z, Z, L < Z ? [[-3.15, 'gap', 1.4], [3.1, 'door', 1.1, -1]] : [[-3.15, 'gap', 1.4]]); D.inner(0, 1, 1.3, -Z, Z, [[-2.9, 'gap', 1.4], [2.7, 'door', 1.1, 1]]); D.inner(0, 0, 0.9, 1.37, X, farm ? [[4.8, 'door', 1.1, 1]] : []);
  D.room(0, -1.23, -Z, 1.23, Z, 'hall'); if (L < Z) { D.inner(0, 0, L, -X, -1.37); D.room(0, -X, -Z, -1.37, L - 0.07, 'living'); D.room(0, -X, L + 0.07, -1.37, Z, 'office'); } else D.room(0, -X, -Z, -1.37, Z, 'living');
  D.room(0, 1.37, -Z, X, 0.83, farm ? 'farmkitchen' : 'kitchen'); D.room(0, 1.37, 0.97, X, Z, farm ? 'store' : D.variant & 2 ? 'office' : 'bath');
  // upstairs
  D.inner(1, 1, -1.3, -Z, Z, [[-3.2, 'door', 1.1, -1], [2.95, 'door', 1.1, -1]]); D.inner(1, 0, 0.2, -X, -1.37); D.room(1, -1.23, -Z, 1.23, Z, 'landing'); D.room(1, -X, -Z, -1.37, 0.13, 'bedroom'); D.room(1, -X, 0.27, -1.37, Z, farm || D.variant & 1 ? 'kids' : 'bedroom');
  if (farm) { D.inner(1, 1, 1.3, -Z, Z, [[-2.8, 'door', 1.1, 1], [0.15, 'door', 1.0, 1], [2.9, 'door', 1.1, 1]]); D.inner(1, 0, -0.95, 1.37, X); D.inner(1, 0, 1.25, 1.37, X); D.room(1, 1.37, -Z, X, -1.02, 'bedroom'); D.room(1, 1.37, -0.88, X, 1.18, 'bath'); D.room(1, 1.37, 1.32, X, Z, 'bedroom'); }
  else { D.inner(1, 1, 1.3, -Z, Z, [[-2.6, 'door', 1.1, 1], [2.6, 'door', 1.1, 1]]); D.inner(1, 0, 0.9, 1.37, X); D.room(1, 1.37, -Z, X, 0.83, 'bedroom'); D.room(1, 1.37, 0.97, X, Z, 'bath'); }
  D.door(D.F, 0, 0, { style: 'home' }); D.door(D.B, 0, 0.5, { style: 'home', w: 1.1 });
}
function rearHall(D: Draft) {
  const X = D.ix, Z = D.iz; D.stairs(-1.8, Z - 0.56, 0, D.ys[0], D.ys[1], { rail: 'nw' });
  D.inner(0, 0, 0.9, -X, X, [[-1.2, 'gap', 1.4], [2.3, 'door', 1.1, -1]]); D.inner(0, 1, 0.6, -Z, 0.83, [[-1.2, 'gap', 1.6]]); D.inner(0, 1, -3.0, 0.97, Z, [[1.9, 'door', 1.0, -1]]); D.inner(0, 1, 3.15, 0.97, Z, [[1.9, 'door', 1.0, 1]]);
  D.room(0, -X, -Z, 0.53, 0.83, 'living'); D.room(0, 0.67, -Z, X, 0.83, 'kitchen'); D.room(0, -2.93, 0.97, 3.08, Z, 'hall'); D.room(0, -X, 0.97, -3.07, Z, 'bath'); D.room(0, 3.22, 0.97, X, Z, 'store');
  D.inner(1, 0, 0.9, -X, X, [[-1.3, 'door', 1.1, -1], [1.6, 'door', 1.1, -1]]); D.inner(1, 1, 0.1, -Z, 0.83); D.inner(1, 1, -3.0, 0.97, Z, [[1.9, 'door', 1.0, -1]]); D.inner(1, 1, 3.15, 0.97, Z, [[1.9, 'door', 1.0, 1]]);
  D.room(1, -X, -Z, 0.03, 0.83, 'bedroom'); D.room(1, 0.17, -Z, X, 0.83, D.variant & 4 ? 'kids' : 'bedroom'); D.room(1, -2.93, 0.97, 3.08, Z, 'landing'); D.room(1, -X, 0.97, -3.07, Z, 'bath'); D.room(1, 3.22, 0.97, X, Z, 'store');
  D.door(D.F, 0, -2.2, { style: 'home' }); D.door(D.B, 0, -2.36, { style: 'home', w: 1.0 });
}
function sideHall(D: Draft) {
  const X = D.ix, Z = D.iz; D.stairs(-X + 0.56, -1.9, 1, D.ys[0], D.ys[1], { rail: 'en' });
  D.inner(0, 1, -2.1, -Z, Z, [[-2.9, 'gap', 1.4], [2.6, 'gap', 1.3]]); D.inner(0, 0, 0.6, -2.03, X, [[3.4, 'gap', 1.4]]); D.room(0, -X, -Z, -2.17, Z, 'hall'); D.room(0, -2.03, -Z, X, 0.53, 'living'); D.room(0, -2.03, 0.67, X, Z, 'kitchen');
  D.inner(1, 1, -2.1, -Z, Z, [[-2.9, 'door', 1.1, 1], [2.9, 'door', 1.1, 1]]); D.inner(1, 0, 0.0, -2.03, X); D.inner(1, 1, 1.9, 0.07, Z, [[1.5, 'door', 1.0, 1]]); D.room(1, -X, -Z, -2.17, Z, 'landing'); D.room(1, -2.03, -Z, X, -0.07, 'bedroom'); D.room(1, -2.03, 0.07, 1.83, Z, 'bedroom'); D.room(1, 1.97, 0.07, X, Z, 'bath');
  D.door(D.F, 0, -3.1, { style: 'home' }); D.door(D.B, 0, -3.2, { style: 'home', w: 1.1 });
}
export function house(v: number): Draft {
  const D = new Draft('house', v), top = D.ceil(1), plan = v % 3; D.ground(); D.shell(top); D.theme = v % 5 === 1 ? 'old' : 'plain'; D.slab([-D.ix, -D.iz, D.ix, D.iz], D.ys[1], 'floor');
  if (plan === 0) middleHall(D, false); else if (plan === 1) rearHall(D); else sideHall(D);
  const w = D.rng.pick([1.1, 1.3]), n = plan === 1 ? 4 : D.rng.pick([3, 5]); D.wins(D.F, [0, 1], n, { w: n === 3 ? 1.5 : w }); D.wins(D.B, [0, 1], 4, { w: 1.1 }); D.wins(D.L, [0, 1], 2, { w: 1.1 }); D.wins(D.R, [0, 1], 2, { w: 1.1 });
  D.quota = [D.rng.int(3, 4), D.rng.int(2, 4)]; all(D); roofOver(D, top, [0, 1, 2, 0][v % 4], [0.68, 0.7, 0.62, 0.85][v % 4]); chimney(D, plan === 0 ? -3.6 : 3.2, D.rng.pick([-0.9, 0.9])); return D;
}
export function farmhouse(v: number): Draft {
  const D = new Draft('farmhouse', v), top = D.ceil(1); D.ground(); D.shell(top); D.theme = 'old'; D.slab([-D.ix, -D.iz, D.ix, D.iz], D.ys[1], 'floor'); middleHall(D, true);
  D.wins(D.F, [0, 1], v & 1 ? 5 : 7, { w: v & 1 ? 1.4 : 1.1 }); D.wins(D.B, [0, 1], 6); D.wins(D.L, [0, 1], 2); D.wins(D.R, [0, 1], 3);
  D.quota = [4, 3]; all(D); roofOver(D, top, v % 4 === 3 ? 2 : 0, v & 1 ? 0.78 : 0.66); chimney(D, -5.4, 0.7); if (v & 2) chimney(D, 5.4, -0.7); D.set('canopy', 0, 0, -D.d / 2 - 0.5, 0, { w: v & 1 ? 13.4 : 6, d: 1, y: 2.75, ext: true }); return D;
}

/** one flat. s -1 is left of the stairs, 1 right */
function flat(D: Draft, f: number, s: 1 | -1, kind: string, kitchenElsewhere: boolean) {
  const X = D.ix, Z = D.iz, wall = (ax: 0 | 1, at: number, a: number, b: number, cuts: [number, 'door' | 'gap', number?, (1 | -1)?][] = []) => ax ? D.inner(f, 1, s * at, a, b, cuts.map(c => [c[0], c[1], c[2], (c[3] ?? 1) * s as 1])) : D.inner(f, 0, at, s > 0 ? a : -b, s > 0 ? b : -a, cuts.map(c => [s * c[0], c[1], c[2], c[3]])), room = (x0: number, z0: number, x1: number, z1: number, k: string) => { D.room(f, s > 0 ? x0 : -x1, z0, s > 0 ? x1 : -x0, z1, k); };
  const main = kitchenElsewhere ? 'living' : 'livingkitchen';
  if (kind === 'A') { wall(0, 0.2, 1.42, X, [[3.1, 'gap', 1.3]]); wall(1, 4.9, 0.27, Z, [[1.7, 'door', 1.1, 1]]); wall(0, 3.3, 1.42, 4.83, [[3.2, 'door', 1.0, 1]]); room(1.42, -Z, X, 0.13, main); room(4.97, 0.27, X, Z, 'bedroom'); room(1.42, 3.37, 4.83, Z, 'bath'); room(1.42, 0.27, 4.83, 3.23, 'landing'); return -0.75; }
  if (kind === 'B') { wall(1, 5.3, -Z, Z, [[-2.4, 'door', 1.1, 1], [1.5, 'door', 1.1, 1]]); wall(0, -0.4, 5.37, X); wall(0, 3.3, 1.42, 5.23, [[3.5, 'door', 1.0, 1]]); room(1.42, -Z, 5.23, 3.23, main); room(5.37, -Z, X, -0.47, 'bedroom'); room(5.37, -0.33, X, Z, D.rng.chance(0.5) ? 'kids' : 'bedroom'); room(1.42, 3.37, 5.23, Z, 'bath'); return 0.9; }
  if (kind === 'S') { wall(0, 3.3, 1.42, X, [[3.2, 'door', 1.0, 1], [6.6, 'gap', 1.4]]); wall(1, 4.9, 3.37, Z); room(1.42, -Z, X, 3.23, 'loungeroom'); room(1.42, 3.37, 4.83, Z, 'bath'); room(4.97, 3.37, X, Z, 'kitchen'); return 0.6; }
  if (kind === 'W') { wall(0, 0.2, 1.42, X, [[4.5, 'gap', 1.6]]); room(1.42, -Z, X, 0.13, 'laundry'); room(1.42, 0.27, X, Z, 'stock'); return -0.75; }
  room(1.42, -Z, X, Z, 'renovation'); return 0.6;
}
export function apartment(v: number): Draft {
  const D = new Draft('apartment', v, 5), X = D.ix, Z = D.iz, roof = D.ys[5]; D.ground('concrete'); D.shell(roof + 1.0, 'main', 'concrete'); D.theme = 'plain';
  for (let f = 1; f < 5; f++) D.slab([-X, -Z, X, Z], D.ys[f], 'floor', 'concrete'); D.slab([-X, -Z, X, Z], roof, 'roof', 'concrete');
  const kinds = [['W', 'A'], ['A', 'B'], ['B', 'A'], ['S', 'B'], ['A', 'S'], ['B', 'X'], ['X', 'A'], ['B', 'B']], order = [1, 2, 3, 4, 5, 6, 7]; for (let i = 6; i > 0; i--) { const j = D.rng.int(0, i); [order[i], order[j]] = [order[j], order[i]]; }
  for (let f = 0; f < 5; f++) {
    const [l, r] = f ? kinds[order[f]] : kinds[0], el = flat(D, f, -1, l, f > 0), er = flat(D, f, 1, r, false), niche: [number, 'gap', number][] = f ? [[-4.2, 'gap', 1.5]] : [];
    D.inner(f, 1, -1.35, -Z, Z, [[el, 'door', 1.1, -1], ...niche]); D.inner(f, 1, 1.35, -Z, Z, [[er, 'door', 1.1, 1]]);
    if (f) { D.inner(f, 0, -1.7, -1.28, 1.28); D.room(f, -1.28, -Z, 1.28, -1.77, 'kitchen'); D.room(f, -1.28, -1.63, 1.28, Z, 'corridor'); } else D.room(0, -1.28, -Z, 1.28, Z, 'corridor');
    D.dogleg(1.2, 3.6, 1, 1, D.ys[f], D.ys[f + 1], { floats: f > 0, last: f === 4 });
  }
  D.door(D.F, 0, 0, { style: 'shop', w: 1.3 }); D.door(D.B, 0, 6.2, { style: 'metal' }); D.door(D.B, 0, -5.2, { style: 'metal' });
  const bal = v % 3 === 0 ? [2, 4] : v % 3 === 1 ? [1, 2, 3, 4] : [1, 3]; for (const f of bal) for (const u of [-3.4, 3.4]) balcony(D, f, u, false); if (v & 1) for (const f of [1, 2, 3, 4]) balcony(D, f, v & 2 ? 6.6 : -6.6, true);
  D.wins(D.F, [0, 1, 2, 3, 4], 7, { w: 1.35 }); D.wins(D.B, [0, 1, 2, 3, 4], 7, { w: 1.2 }); D.wins(D.L, [0, 1, 2, 3, 4], 4, { w: 1.2 }); D.wins(D.R, [0, 1, 2, 3, 4], 4, { w: 1.2 });
  D.quota = [3, 3, 2, 3, 3, 3]; all(D); D.hut([-1.5, 2.15, 1.5, 6.98], roof, 'n', -0.62); D.height = roof + 2.8;
  for (const [k, x, z, r] of [['acunit', -5.5, -3.5, 0], ['acunit', 5.8, 3.6, 1], ['vent', 3.4, 5.2, 0], ['vent', -3.2, 4.6, 0], ['roofbox', 3, -4.6, 0], ['roofbox', 6.2, -4.6, 0], ['skylight', 4.6, -0.6, 0], ['washing', -6, 1.4, 0], ['washing', -6, 2.8, 0], ['mast', 1.1, 4.2, 0], ['dish', -8.2, -6, 0]] as const) D.set(k, 5, x, z, r, { ext: true, y: k === 'mast' ? roof + 2.5 : roof }); if (v & 1) D.set('tank', 5, -6.2, 5.2, 0, { ext: true }); else D.set('crates', 5, -6.2, 5.2, 0, { ext: true });
  return D;
}
function balcony(D: Draft, f: number, u: number, back: boolean) { const e = D.d / 2, w = 1.55, out = 0.95, z0 = back ? e : -e - out, r: [number, number, number, number] = [u - w, z0, u + w, z0 + out]; D.slab(r, D.ys[f], 'balcony', 'concrete', 0.18); D.railing([r[0] + 0.04, r[1] + 0.04, r[2] - 0.04, r[3] - 0.04], D.ys[f], back ? 'swe' : 'nwe', true, 1.0); D.gap(back ? D.B : D.F, f, u, 1.3, 2.15, 'balcony'); }
export type { Room };
