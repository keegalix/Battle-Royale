// Carrying things: what fits, picking up, swapping, fitting attachments, dropping.
import { AMMO, ATTACH_SLOT, HEALS, THROWABLES, WEAPON_INFO, kindOf } from '../shared/items.ts';
import type { AmmoId, AttachmentId, AttachSlot, GearId, HealId, ItemId, ThrowId, WeaponId } from '../shared/items.ts';
import type { Inventory, Pawn, Stack, WeaponInst } from '../shared/types.ts';
import { ARMOUR, CAPACITY, gearLevel, WEIGHT } from './balance.ts';
import type { Match } from './match.ts';
import { fits, tuned, WEAPON_STATS } from './weaponStats.ts';
export const emptyInventory = (): Inventory => ({ weapons: [null, null, null], ammo: { light: 0, shell: 0, medium: 0, heavy: 0 }, heals: { bandage: 0, medkit: 0, drink: 0, syringe: 0 }, throws: { frag: 0, smoke: 0 }, attachments: [], vest: null, helmet: null, pack: null });
export const makeWeapon = (id: WeaponId, full = true): WeaponInst => ({ id, mag: full ? WEAPON_STATS[id].mag : 0, attach: {}, mode: WEAPON_STATS[id].auto ? 'auto' : 'single' });
const w = (id: ItemId) => WEIGHT[id] ?? 0;
/** Room taken up. */
export function load(i: Inventory): number { let s = 0; for (const a of AMMO) s += i.ammo[a] * w(a); for (const a of HEALS) s += i.heals[a] * w(a); for (const a of THROWABLES) s += i.throws[a] * w(a); for (const a of i.attachments) s += w(a); return s; }
export const capacity = (i: Inventory) => CAPACITY[(i.pack ?? 'none') as keyof typeof CAPACITY];
/** How many more of this there is room for. */
export const roomFor = (i: Inventory, id: ItemId) => { const k = w(id); return k ? Math.max(0, Math.floor((capacity(i) - load(i)) / k + 1e-6)) : 1; };
export const totalAmmo = (i: Inventory, slot: 0 | 1 | 2) => { const g = i.weapons[slot]; return g ? g.mag + i.ammo[WEAPON_INFO[g.id].ammo] : 0; };
/** Slot a weapon would go in, and whether something has to go for it. */
export function slotFor(p: Pawn, id: WeaponId): 0 | 1 | 2 { if (WEAPON_INFO[id].cls === 'pistol') return 2; const g = p.inv.weapons; return !g[0] ? 0 : !g[1] ? 1 : p.held === 1 ? 1 : p.held === 0 ? 0 : 0; }
/** Would picking this up do any good? For prompts and bots. Weapons only say yes for a free slot: which gun is better is a matter of taste. */
export function useful(p: Pawn, s: Stack): boolean {
  const i = p.inv; switch (kindOf(s.id)) {
    case 'weapon': return !i.weapons[slotFor(p, s.id as WeaponId)];
    case 'gear': { const g = s.id as GearId; if (g.startsWith('pack')) return gearLevel(g) > gearLevel(i.pack); const worn = g.startsWith('vest') ? i.vest : i.helmet; return !worn || worth(s) > worth(worn) + 5; }
    case 'attachment': return i.weapons.some(g => g && fits(g.id, s.id as AttachmentId) && !g.attach[ATTACH_SLOT[s.id as AttachmentId]]) || (roomFor(i, s.id) > 0 && !i.attachments.includes(s.id as AttachmentId));
    default: return roomFor(i, s.id) > 0;
  }
}
/** Damage a worn thing will still save its owner. */
export const worth = (s: Stack) => { const a = ARMOUR[s.id as keyof typeof ARMOUR]; return a ? (s.hp ?? a.hp) * a.k : 0; };

/** Which of these stacks to take, in this order, so that everything taken does some good: never two guns for one place, and only the best of each piece of armour.
 *  `all` tells whether nothing of the stack will be left. Nothing is changed. */
export function haul(p: Pawn, l: readonly Stack[], most = 11): { at: number; all: boolean }[] {
  const i = p.inv, q = { held: p.held, inv: { ...i, weapons: i.weapons.map(w => w && { ...w, attach: { ...w.attach } }), ammo: { ...i.ammo }, heals: { ...i.heals }, throws: { ...i.throws }, attachments: [...i.attachments] } } as Pawn, o: { at: number; all: boolean }[] = [];
  const rank = (s: Stack) => { const k = kindOf(s.id); return k === 'gear' ? s.id.startsWith('pack') ? 1000 + gearLevel(s.id as GearId) : 500 + worth(s) / 10 : k === 'weapon' ? 400 : k === 'attachment' ? 300 : k === 'ammo' ? 200 : 100; };
  for (const at of l.map((_, k) => k).sort((a, b) => rank(l[b]) - rank(l[a]) || a - b)) {
    if (o.length >= most) break; const s = l[at]; if (!useful(q, s)) continue; const v = q.inv; let all = true; switch (kindOf(s.id)) {
      case 'weapon': { const k = slotFor(q, s.id as WeaponId), g = s.weapon ?? makeWeapon(s.id as WeaponId, false); v.weapons[k] = { ...g, attach: { ...g.attach } }; autoFit(q); if (q.held < 0) q.held = k; break; }
      case 'gear': if (s.id.startsWith('pack')) v.pack = s.id as typeof v.pack; else v[s.id.startsWith('vest') ? 'vest' : 'helmet'] = { ...s }; break;
      case 'attachment': if (!fitFirst(q, s.id as AttachmentId)) v.attachments.push(s.id as AttachmentId); break;
      default: { const bag = (kindOf(s.id) === 'ammo' ? v.ammo : kindOf(s.id) === 'heal' ? v.heals : v.throws) as Record<string, number>, n = Math.min(s.count, roomFor(v, s.id)); bag[s.id] += n; all = n >= s.count; }
    } o.push({ at, all });
  } return o;
}

/** Gives a stack to someone. Returns how many they took; swapped things fall at their feet. The stack itself is not changed. */
export function give(m: Match, p: Pawn, s: Stack): number {
  const i = p.inv, kind = kindOf(s.id);
  if (kind === 'weapon') {
    const slot = slotFor(p, s.id as WeaponId), old = i.weapons[slot], g = s.weapon ?? makeWeapon(s.id as WeaponId, false); i.weapons[slot] = { id: g.id, mag: g.mag, attach: { ...g.attach }, mode: g.mode };
    if (old) m.drop(p, { id: old.id, count: 1, weapon: old }); autoFit(p); if (p.held === slot || p.held === -1) { p.held = slot; m.drawn(p); } return 1;
  }
  if (kind === 'gear') {
    const g = s.id as GearId; if (g.startsWith('pack')) { const left = load(i); if (left > CAPACITY[g as keyof typeof CAPACITY]) return 0; const old = i.pack; i.pack = g; if (old) m.drop(p, { id: old, count: 1 }); return 1; }
    const k = g.startsWith('vest') ? 'vest' : 'helmet', old = i[k]; i[k] = { id: g, count: 1, hp: s.hp ?? ARMOUR[g as keyof typeof ARMOUR].hp }; if (old) m.drop(p, old); return 1;
  }
  if (kind === 'attachment') { const a = s.id as AttachmentId; if (fitFirst(p, a)) return 1; if (roomFor(i, a) < 1) return 0; i.attachments.push(a); return 1; }
  const n = Math.min(s.count, roomFor(i, s.id)); if (n <= 0) return 0;
  if (kind === 'ammo') i.ammo[s.id as AmmoId] += n; else if (kind === 'heal') i.heals[s.id as HealId] += n; else i.throws[s.id as ThrowId] += n; return n;
}
/** Puts an attachment on the weapon in hand, else on any other with the place for it free. */
function fitFirst(p: Pawn, a: AttachmentId): boolean {
  const at = ATTACH_SLOT[a], g = p.inv.weapons; for (let k = -1; k < 3; k++) { const e = k < 0 ? (p.held >= 0 && p.held < 3 ? g[p.held as 0] : null) : g[k]; if (e && !e.attach[at] && fits(e.id, a)) { e.attach[at] = a; return true; } } return false;
}
/** Carried attachments go on whatever has a free place for them. */
export function autoFit(p: Pawn) { const l = p.inv.attachments; for (let k = 0; k < l.length;) if (fitFirst(p, l[k])) l.splice(k, 1); else k++; }
export function attach(m: Match, p: Pawn, id: AttachmentId, slot: 0 | 1 | 2) {
  const g = p.inv.weapons[slot], k = p.inv.attachments.indexOf(id), at = ATTACH_SLOT[id]; if (!g || k < 0 || !fits(g.id, id)) return; p.inv.attachments.splice(k, 1); const old = g.attach[at]; g.attach[at] = id; if (old) p.inv.attachments.push(old); overfull(m, p, g);
}
export function detach(m: Match, p: Pawn, at: AttachSlot, slot: 0 | 1 | 2) {
  const g = p.inv.weapons[slot], old = g?.attach[at]; if (!g || !old) return; delete g.attach[at]; overfull(m, p, g); if (roomFor(p.inv, old) > 0) p.inv.attachments.push(old); else m.drop(p, { id: old, count: 1 });
}
/** Rounds that no longer fit the magazine go back to the pocket. */
function overfull(m: Match, p: Pawn, g: WeaponInst) { const c = tuned(g).capacity; if (g.mag > c) { const a = WEAPON_INFO[g.id].ammo, back = g.mag - c, keep = Math.min(back, roomFor(p.inv, a)); g.mag = c; p.inv.ammo[a] += keep; if (back > keep) m.drop(p, { id: a, count: back - keep }); } }
export function dropItem(m: Match, p: Pawn, id: ItemId, count: number, slot?: 0 | 1 | 2) {
  const i = p.inv, kind = kindOf(id); count = Math.floor(count); if (!(count > 0)) return;
  if (kind === 'weapon') { const k = slot !== undefined ? (i.weapons[slot]?.id === id ? slot : -1) : i.weapons.findIndex(g => g?.id === id); if (k < 0) return; const g = i.weapons[k]!; i.weapons[k] = null; if (p.held === k) { p.busy = { k: 'none' }; p.held = -1; } m.drop(p, { id: g.id, count: 1, weapon: g }); return; }
  if (kind === 'gear') { if (i.pack === id) { if (load(i) > CAPACITY.none) { if (p.isPlayer) m.emit({ k: 'notice', text: 'There is too much in your pack to take it off' }); return; } i.pack = null; m.drop(p, { id, count: 1 }); } else if (i.vest?.id === id) { m.drop(p, i.vest); i.vest = null; } else if (i.helmet?.id === id) { m.drop(p, i.helmet); i.helmet = null; } return; }
  if (kind === 'attachment') { const k = i.attachments.indexOf(id as AttachmentId); if (k >= 0) { i.attachments.splice(k, 1); m.drop(p, { id, count: 1 }); } return; }
  const bag = (kind === 'ammo' ? i.ammo : kind === 'heal' ? i.heals : i.throws) as Record<string, number>, n = Math.min(count, bag[id]); if (n <= 0) return; bag[id] -= n; m.drop(p, { id, count: n });
  if (kind === 'throwable' && !bag[id] && ((p.held === 3 && id === 'frag') || (p.held === 4 && id === 'smoke'))) { p.held = -1; p.busy = { k: 'none' }; }
}
/** All of it as stacks, for the crate left behind. Weapons first. */
export function everything(p: Pawn): Stack[] {
  const i = p.inv, o: Stack[] = []; for (const g of i.weapons) if (g) o.push({ id: g.id, count: 1, weapon: g }); if (i.vest) o.push(i.vest); if (i.helmet) o.push(i.helmet); if (i.pack) o.push({ id: i.pack, count: 1 });
  for (const a of HEALS) if (i.heals[a]) o.push({ id: a, count: i.heals[a] }); for (const a of THROWABLES) if (i.throws[a]) o.push({ id: a, count: i.throws[a] }); for (const a of AMMO) if (i.ammo[a]) o.push({ id: a, count: i.ammo[a] }); for (const a of i.attachments) o.push({ id: a, count: 1 });
  p.inv = emptyInventory(); p.held = -1; return o;
}
