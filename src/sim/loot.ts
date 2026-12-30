// Lays out the loot of a match from the tables, and rolls supply crates.
import { ATTACH_SLOT, WEAPON_INFO, isWeapon, type ItemId, type WeaponId } from '../shared/items.ts';
import { lerp, Rng } from '../shared/math.ts';
import type { LootSpot, LootZone, Stack } from '../shared/types.ts';
import { ARMOUR } from './balance.ts';
import { makeWeapon } from './inventory.ts';
import { ARMED, FITTED, FULL_PILES, HEAT, ITEMS_ON_MAP, LOOT, RARITY, SPARE, SUPPLY, WITH_WEAPON, type Row } from './lootTables.ts';
import type { Match } from './match.ts';
import { WEAPON_STATS } from './weaponStats.ts';
/** Chance weight of one row at this heat. */
export const weigh = (row: Row, heat: number) => { const h = HEAT[RARITY[row[0]]]; return row[1] * lerp(h[0], h[1], heat); };
export function pickRow(rows: readonly Row[], heat: number, r: Rng): Row { let s = 0; for (const e of rows) s += weigh(e, heat); let q = r.next() * s; for (const e of rows) if ((q -= weigh(e, heat)) < 0) return e; return rows[rows.length - 1]; }
/** Anything as it lies on the ground. */
export function stackOf(id: ItemId, count: number, heat = 0, r?: Rng): Stack {
  if (isWeapon(id)) { const g = makeWeapon(id); if (r) for (const a of WEAPON_STATS[id].fits) if (a !== 'scope8' && !g.attach[ATTACH_SLOT[a]] && r.chance(FITTED * 2 * heat / WEAPON_STATS[id].fits.length * 2)) g.attach[ATTACH_SLOT[a]] = a; if (g.attach.mag) g.mag = WEAPON_STATS[id].magExt; return { id, count: 1, weapon: g }; }
  return id in ARMOUR ? { id, count: 1, hp: ARMOUR[id as keyof typeof ARMOUR].hp } : { id, count };
}
/** What lies on one spot: one roll of the table, and ammunition if it is a weapon. */
export function rollSpot(zone: LootZone, heat: number, r: Rng, armed = false): Stack[] {
  const rows = LOOT[zone], guns = armed ? rows.filter(e => isWeapon(e[0])) : rows, row: Row = guns.length ? pickRow(guns, heat, r) : [r.pick(SPARE), 1], out = [stackOf(row[0], r.int(row[2] ?? 1, row[3] ?? row[2] ?? 1), heat, r)];
  if (isWeapon(row[0])) { const a = WEAPON_INFO[row[0]].ammo, w = WITH_WEAPON[a]; for (let i = 0; i < w.piles; i++) if (i === 0 || r.chance(FULL_PILES)) out.push({ id: a, count: w.count }); }
  return out;
}
export function layLoot(m: Match, r: Rng) {
  const w = m.world, by = new Map<number, LootSpot[]>(), used = new Set<LootSpot>(); for (const s of w.lootSpots) { const l = by.get(s.place); if (l) l.push(s); else by.set(s.place, [s]); }
  const heat = (s: LootSpot) => w.places[s.place]?.heat ?? 0.3, put = (s: LootSpot, armed: boolean) => { used.add(s); const l = rollSpot(s.zone, heat(s), r, armed), a = r.range(0, 6.28); l.forEach((e, i) => { let x = s.x, z = s.z; if (i) { const q = a + i * 2.4; x += Math.cos(q) * 0.38; z += Math.sin(q) * 0.38; if (Math.abs(w.floor(x, s.y, z, 0.3) - s.y) > 0.12 || !w.clear({ x: s.x, y: s.y + 0.12, z: s.z }, { x: x + Math.cos(q) * 0.12, y: s.y + 0.12, z: z + Math.sin(q) * 0.12 })) { x = s.x + Math.cos(q) * 0.12; z = s.z + Math.sin(q) * 0.12; } } m.addItem(e, x, s.y, z, r.range(0, 6.28)); }); };
  const shuffle = <T>(l: T[]) => { for (let i = l.length - 1; i > 0; i--) { const j = r.int(0, i), t = l[i]; l[i] = l[j]; l[j] = t; } return l; };
  // every place can arm a few people whatever the dice say
  for (const [id, list] of by) { if (!w.places[id]) continue; const n = Math.min(list.length, Math.max(ARMED.least, Math.min(ARMED.most, Math.round(list.length * ARMED.share)))), l = shuffle(list.slice()); for (let i = 0; i < n; i++) put(l[i], true); }
  // the rest is scattered, more of it in the hot places, until there is enough
  const rest = w.lootSpots.filter(s => !used.has(s)).map(s => ({ s, k: Math.pow(r.next(), 1 / (0.6 + heat(s))) })).sort((a, b) => b.k - a.k); for (const e of rest) { if (m.items.size >= ITEMS_ON_MAP) break; put(e.s, false); }
}
/** What is in a supply crate. */
export function rollSupply(r: Rng): Stack[] {
  const id = r.weighted(SUPPLY.weapon) as WeaponId, g = makeWeapon(id), sight = SUPPLY.sight[id]; if (sight) g.attach.sight = sight; if (WEAPON_STATS[id].fits.includes('extmag')) { g.attach.mag = 'extmag'; g.mag = WEAPON_STATS[id].magExt; }
  const out: Stack[] = [{ id, count: 1, weapon: g }, { id: WEAPON_INFO[id].ammo, count: SUPPLY.ammo[id] ?? 30 }]; for (const [gear, p] of SUPPLY.gear) if (r.chance(p / 50 * 0.75)) out.push(stackOf(gear, 1)); if (out.length < 3) out.push(stackOf('vest3', 1));
  const extra = SUPPLY.extra.slice(); for (let i = 0; i < SUPPLY.extras; i++) { const e = pickRow(extra, 0.5, r); extra.splice(extra.indexOf(e), 1); out.push(stackOf(e[0], r.int(e[2] ?? 1, e[3] ?? e[2] ?? 1))); } return out;
}
