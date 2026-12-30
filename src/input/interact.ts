// What the player could do right here: the few best things in reach and in view, best first. Called once a frame.
// The prompts are reused from frame to frame, so whoever acts on one must copy its action.
import { ITEM_NAME, WEAPON_INFO, isWeapon, kindOf, type HealId, type WeaponId } from '../shared/items.ts';
import { v3, wrapAngle } from '../shared/math.ts';
import type { GroundItem, MatchState, Pawn, Stack, World } from '../shared/types.ts';
import type { Prompt } from '../shared/view.ts';
import { CRATE_REACH, DOOR_REACH, HEAL, PICK_REACH, VEHICLE_REACH } from '../sim/balance.ts';
import { eyeOf } from '../sim/body.ts';
import { roomFor, slotFor, useful } from '../sim/inventory.ts';

export const MOST = 3;                      // prompts at once
const VEHICLE = { hatch: 'Drive the hatchback', pickup: 'Drive the pickup', fourby: 'Drive the 4x4', boat: 'Take the boat' } as const;
/** A crate is opened by looking into it, so its prompt carries an index nothing has. */
export const LOOK_INSIDE = -1;
interface Slot { score: number; prompt: Prompt; kind: 0 | 1 | 2 | 3; id: number; x: number; y: number; z: number; name: string; item: Stack | null; open: boolean }
const pool: Slot[] = Array.from({ length: 12 }, () => ({ score: 0, prompt: { action: { k: 'jump' }, text: '' }, kind: 0, id: -1, x: 0, y: 0, z: 0, name: '', item: null, open: false }));
const found: GroundItem[] = [], order: Slot[] = [], e = v3(), t = v3(), EXIT: Prompt = { action: { k: 'exitPlane' }, text: 'Jump out' }, CHUTE: Prompt = { action: { k: 'chute' }, text: 'Open the parachute' }; let used = 0;
const lowest = () => { let k = 0; for (let i = 1; i < pool.length; i++) if (pool[i].score > pool[k].score) k = i; return pool[k]; };
function offer(score: number, kind: Slot['kind'], id: number, x: number, y: number, z: number, name: string, item: Stack | null, open: boolean) { let s: Slot; if (used < pool.length) s = pool[used++]; else { s = lowest(); if (s.score <= score) return; } s.score = score; s.kind = kind; s.id = id; s.x = x; s.y = y; s.z = z; s.name = name; s.item = item; s.open = open; }
/** Lower is better: metres away, with what is off to the side counting as further. Behind the back only when it is at the feet. */
function score(me: Pawn, x: number, y: number, z: number, reach: number): number {
  const dx = x - me.pos.x, dz = z - me.pos.z, d = Math.hypot(dx, dz), dy = y - me.pos.y; if (d > reach || dy < -1.4 || dy > 2.3) return Infinity;
  const side = Math.abs(wrapAngle(Math.atan2(-dx, -dz) - me.yaw)), up = Math.abs(Math.atan2(y - e.y, Math.max(0.4, d)) - me.pitch); if (side > 1.35 && d > 0.9) return Infinity; return d * 0.6 + (d < 0.5 ? side * 0.4 : side * 1.7) + up * 0.3;
}
const seen = (w: World, x: number, y: number, z: number) => { t.x = x; t.y = y; t.z = z; return w.clear(e, t); };

export function findPrompts(m: MatchState, me: Pawn, out: Prompt[]): Prompt[] {
  out.length = 0; if (me.state === 'plane') { if (m.plane.jumpOpen) out.push(EXIT); return out; } if (me.state === 'freefall') { out.push(CHUTE); return out; } if (me.state !== 'ground' && me.state !== 'swim') return out;
  used = 0; eyeOf(me, e); const foot = me.state === 'ground', x = me.pos.x, z = me.pos.z;
  if (foot) {
    m.itemsNear(x, z, PICK_REACH - 0.05, found); for (let i = 0; i < found.length; i++) { const g = found[i], s = score(me, g.x, g.y + 0.1, g.z, PICK_REACH - 0.05); if (s < Infinity) offer(s + (useful(me, g.item) ? 0 : kindOf(g.item.id) === 'weapon' ? 0.35 : 1.6), 0, g.id, g.x, g.y + 0.2, g.z, '', g.item, false); }
    for (const c of m.crates.values()) if (!c.falling) { const s = score(me, c.x, c.y + 0.4, c.z, CRATE_REACH - 0.05); if (s < Infinity) offer(s - 0.2, 1, c.id, c.x, c.y + 0.6, c.z, c.name, null, c.kind === 'supply'); }
    const l = m.world.doors; for (let i = 0; i < l.length; i++) { const d = l[i]; if (Math.abs(d.x - x) > 4 || Math.abs(d.z - z) > 4 || Math.abs(d.y - me.pos.y) > 2.5) continue; const cx = d.x - Math.sin(d.yaw) * d.w / 2, cz = d.z - Math.cos(d.yaw) * d.w / 2, dist = Math.hypot(cx - x, cz - z); if (dist > DOOR_REACH - 0.05 || Math.abs(d.y - me.pos.y) > 1.4) continue; const side = Math.abs(wrapAngle(Math.atan2(-(cx - x), -(cz - z)) - me.yaw)); if (side < 1 || dist < 0.8) offer(dist * 0.6 + side * 1.7 + (d.open ? 0.9 : 0.25), 2, d.id, cx, d.y + 1.1, cz, '', null, d.open); }
  }
  for (let i = 0; i < m.vehicles.length; i++) { const v = m.vehicles[i]; if (v.driver >= 0 || v.health <= 0 || Math.abs(v.pos.x - x) > VEHICLE_REACH || Math.abs(v.pos.z - z) > VEHICLE_REACH || Math.abs(v.pos.y - me.pos.y) > 2.4) continue; const d = Math.hypot(v.pos.x - x, v.pos.z - z), side = Math.abs(wrapAngle(Math.atan2(-(v.pos.x - x), -(v.pos.z - z)) - me.yaw)); if (d < VEHICLE_REACH - 0.05 && side < 1.3) offer(d * 0.4 + side * 0.9 + 0.4, 3, v.id, v.pos.x, v.pos.y + 0.8, v.pos.z, VEHICLE[v.kind], null, false); }
  // the best few that are not behind a wall. Doors and vehicles are solid themselves, so they are not asked
  order.length = 0; for (let i = 0; i < used; i++) { const s = pool[i]; let k = order.length; while (k > 0 && order[k - 1].score > s.score) k--; order.splice(k, 0, s); }
  for (let i = 0, looks = 0; i < order.length && out.length < MOST; i++) { const s = order[i]; if (s.kind < 2 && (looks++ > 5 || !seen(m.world, s.x, s.y, s.z))) continue; out.push(write(s, me)); }
  return out;
}
/** Fills in the words, but only when the thing is another than last time: strings are not made every frame. */
function write(s: Slot, me: Pawn): Prompt {
  const p = s.prompt, it = s.item, a = p.action as { k: string; id?: number; crate?: number; index?: number };
  if (s.kind === 0) { if (a.k !== 'pickup' || a.id !== s.id) p.action = { k: 'pickup', id: s.id }; const held = isWeapon(it!.id) && me.inv.weapons[slotFor(me, it!.id as WeaponId)]; p.text = held ? swapText(held.id) : ITEM_NAME[it!.id]; p.item = it!.id; p.count = it!.count; }
  else if (s.kind === 1) { if (a.k !== 'take' || a.crate !== s.id) { p.action = { k: 'take', crate: s.id, index: LOOK_INSIDE }; p.text = s.open ? 'Open the supply crate' : `Search ${s.name}'s crate`; } p.item = undefined; p.count = undefined; }
  else if (s.kind === 2) { if (a.k !== 'door' || a.id !== s.id) p.action = { k: 'door', id: s.id }; p.text = s.open ? 'Close door' : 'Open door'; p.item = undefined; p.count = undefined; }
  else { if (a.k !== 'enter' || a.id !== s.id) p.action = { k: 'enter', id: s.id }; p.text = s.name; p.item = undefined; p.count = undefined; } return p;
}
const swaps: Partial<Record<WeaponId, string>> = {}; const swapText = (w: WeaponId) => swaps[w] ??= `Swap for your ${WEAPON_INFO[w].name}`;

/** Would this give up something the player has? Then the button has to be held, so nobody loses a rifle while reloading. */
export function needsHold(me: Pawn, p: Prompt): boolean {
  if (p.action.k !== 'pickup' || !p.item) return false; const k = kindOf(p.item); if (k === 'weapon') return !!me.inv.weapons[slotFor(me, p.item as WeaponId)]; if (k !== 'gear') return false;
  const worn = p.item.startsWith('pack') ? me.inv.pack : p.item.startsWith('vest') ? me.inv.vest?.id : me.inv.helmet?.id; return !!worn && +p.item.slice(-1) <= +worn.slice(-1);
}
/** What to heal with when the player just asks to be healed, or null when nothing would help. */
export function pickHeal(me: Pawn): HealId | null {
  const h = me.inv.heals, hp = me.health; if (hp < 45 && h.medkit) return 'medkit'; if (hp < HEAL.bandage.upTo - 4 && h.bandage) return 'bandage'; if (hp < 88 && h.medkit) return 'medkit'; if (hp < 99.5 && me.boost < 15) { if (h.drink) return 'drink'; if (h.syringe) return 'syringe'; }
  if (hp < HEAL.bandage.upTo - 0.5 && h.bandage) return 'bandage'; if (hp < 99.5 && h.medkit) return 'medkit'; if (me.boost < 60) return h.drink ? 'drink' : h.syringe ? 'syringe' : null; return null;
}
export const healHelps = (me: Pawn, id: HealId) => { const a = HEAL[id]; return !!((a.health && me.health < a.upTo - 0.5) || (a.boost && me.boost < 95)); };
export const roomToTake = (me: Pawn, s: Stack) => Math.min(s.count, roomFor(me.inv, s.id));
