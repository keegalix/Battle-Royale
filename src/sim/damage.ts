// Getting hurt: armour, credit, going out, placings and the end of the match.
import { v3 } from '../shared/math.ts';
import type { GearId } from '../shared/items.ts';
import type { HitPart, Pawn, SimEvent } from '../shared/types.ts';
import { ARMOUR, CREDIT } from './balance.ts';
import { eyeHeight } from './body.ts';
import { everything } from './inventory.ts';
import type { Match } from './match.ts';
import { leaveVehicle } from './vehicles.ts';
export type How = Extract<SimEvent, { k: 'out' }>['how'];
const at = v3();
/** Takes health off someone. `amount` is before armour. Returns what they really lost.
 *  armour: 'full' bullets, 'half' blasts and crashes, 'none' falls, the circle and drowning. `pierce` goes straight through a helmet. */
export function hurt(m: Match, p: Pawn, amount: number, by: number, how: How, part: HitPart = 'body', armour: 'full' | 'half' | 'none' = 'none', where: { x: number; y: number; z: number } | null = null, pierce = false): number {
  if (p.state === 'dead' || p.state === 'plane' || m.phase === 'over' || !(amount > 0)) return 0;
  let broke = false, took = false;
  if (armour !== 'none' && part !== 'limb') {
    const slot = part === 'head' ? 'helmet' : 'vest', worn = p.inv[slot];
    if (worn) { const a = ARMOUR[worn.id as keyof typeof ARMOUR], hp = worn.hp ?? a.hp, raw = amount; took = true; if (!pierce) amount *= 1 - a.k * (armour === 'half' ? 0.6 : 1); worn.hp = hp - raw; if (worn.hp <= 0) { p.inv[slot] = null; broke = true; } }
  }
  const lost = Math.min(p.health, amount), b = m.body[p.id]; p.health -= amount; p.lastHurt = m.time;
  if (by >= 0 && by !== p.id) { p.lastHurtBy = by; b.credit = m.time; m.pawns[by].damage += lost; }
  if (!where) { at.x = p.pos.x; at.y = p.pos.y + eyeHeight(p) * 0.7; at.z = p.pos.z; where = at; }
  m.emit({ k: 'hit', who: p.id, by, how, part, amount: lost, armour: took, broke, x: where.x, y: where.y, z: where.z });
  if (p.health <= 0) knockOut(m, p, by, how, part === 'head');
  return lost;
}
/** Out of the match: leaves a crate with everything they carried. */
export function knockOut(m: Match, p: Pawn, by: number, how: How, head = false) {
  if (p.state === 'dead') return; const b = m.body[p.id]; if (by < 0 && p.lastHurtBy >= 0 && m.time - b.credit < CREDIT) by = p.lastHurtBy;
  if (p.vehicle >= 0) leaveVehicle(m, p, true);
  const k = m.pawns[by]; if (k && k !== p) k.kills++;
  p.health = 0; p.state = 'dead'; p.diedAt = m.time; p.place = m.alive; m.alive--; p.busy = { k: 'none' }; p.ads = 0; p.torch = false; p.vel.x = p.vel.y = p.vel.z = 0; p.intent.actions.length = 0;
  const list = everything(p); if (list.length) { const y = m.world.floor(p.pos.x, p.pos.y, p.pos.z, 0.6), w = m.world.waterLevel(p.pos.x, p.pos.z); m.addCrate({ kind: 'death', x: p.pos.x, y: Math.max(y, w > y + 0.3 ? w - 0.2 : y), z: p.pos.z, yaw: p.body, items: list, name: p.name, falling: false }); }
  m.emit({ k: 'out', who: p.id, by, how, head, left: m.alive, distance: k ? Math.hypot(k.pos.x - p.pos.x, k.pos.y - p.pos.y, k.pos.z - p.pos.z) : 0 });
  if (m.alive <= 1) m.ending = true;
}
/** Hit points of a fresh vest or helmet. */
export const fullArmour = (g: GearId) => ARMOUR[g as keyof typeof ARMOUR]?.hp ?? 0;
