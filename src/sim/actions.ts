// The things done once: every Action of the contract, checked for range and state. What cannot be done is ignored.
import { ATTACHMENTS, HEALS } from '../shared/items.ts';
import type { Action, Pawn, Stack } from '../shared/types.ts';
import { CRATE_REACH, DOOR_REACH, PICK_REACH, ROLL } from './balance.ts';
import { onFoot, weaponOf, type Body } from './body.ts';
import { exitPlane, openChute } from './drop.ts';
import { attach, detach, dropItem, give } from './inventory.ts';
import type { Match } from './match.ts';
import { jump, setStance } from './movement.ts';
import { freeBody, melee, roll, rolling } from './moves.ts';
import { enterVehicle, leaveVehicle } from './vehicles.ts';
import { cancelHands, hold, startHeal, startReload } from './weapons.ts';
import { WEAPON_STATS } from './weaponStats.ts';
const STANCES = { stand: 1, crouch: 1, prone: 1 };
const within = (p: Pawn, x: number, y: number, z: number, r: number) => { const dy = y - p.pos.y; return dy > -1.4 && dy < 2.3 && Math.hypot(x - p.pos.x, z - p.pos.z) <= r; };
export function stepActions(m: Match, p: Pawn, b: Body) { const l = p.intent.actions; for (let i = 0; i < l.length && i < 12; i++) act(m, p, b, l[i]); l.length = 0; }
function took(m: Match, p: Pawn, s: Stack, n: number) { m.emit({ k: 'pickup', who: p.id, item: s.id, count: n, x: p.pos.x, y: p.pos.y, z: p.pos.z }); }
function full(m: Match, p: Pawn) { if (p.isPlayer) m.emit({ k: 'notice', text: 'No room in the backpack' }); }
/** Can be done in the middle of a roll. Of the rest a change of stance or weapon waits until it ends, and so does anything asked for in its last moments. */
const DURING: Partial<Record<Action['k'], 1>> = { roll: 1, mode: 1, torch: 1, attach: 1, detach: 1, cancel: 1 }, WAITS: Partial<Record<Action['k'], 1>> = { stance: 1, hold: 1, swap: 1 };
export function act(m: Match, p: Pawn, b: Body, a: Action) {
  if (rolling(p) && !DURING[a.k]) { if (WAITS[a.k] || p.move.total - p.move.t < ROLL.remember) b.next = a; return; }
  const foot = onFoot(p) && freeBody(p, b), i = p.inv;
  switch (a.k) {
    case 'jump': jump(m, p, b); break;
    case 'roll': roll(m, p, b); break;
    case 'melee': melee(m, p, b); break;
    case 'stance': b.upAgain = false; if (foot && a.to in STANCES) setStance(m, p, b, a.to); break;
    case 'hold': if (foot) hold(m, p, a.slot); break;
    case 'swap': if (foot) { const h = p.held, g = i.weapons, to = h === 0 ? [1, 2] : h === 1 ? [0, 2] : [b.last, 0, 1, 2]; for (const s of to) if (s !== h && g[s]) { hold(m, p, s as 0); break; } } break;
    case 'reload': if (foot) startReload(m, p); break;
    case 'mode': { const w = weaponOf(p); if (w && WEAPON_STATS[w.id].auto) w.mode = w.mode === 'auto' ? 'single' : 'auto'; break; }
    case 'torch': if (p.state !== 'plane') { p.torch = !p.torch; m.at('torch', p); } break;
    case 'pickup': { const g = m.items.get(a.id); if (!foot || !g || !within(p, g.x, g.y, g.z, PICK_REACH)) break; const n = give(m, p, g.item); if (n > 0) { took(m, p, g.item, n); if (n >= g.item.count) m.removeItem(g.id); else g.item.count -= n; } else full(m, p); break; }
    case 'take': { const c = m.crates.get(a.crate), s = c?.items[a.index]; if (!(foot || p.state === 'swim' && freeBody(p, b)) || !c || !s || c.falling || !within(p, c.x, c.y, c.z, CRATE_REACH)) break; const n = give(m, p, s); if (n > 0) { took(m, p, s, n); if (n >= s.count) c.items.splice(a.index, 1); else s.count -= n; if (!c.items.length) m.crates.delete(c.id); } else full(m, p); break; }
    case 'door': { const d = m.doorById.get(a.id); if (!foot || !d || !within(p, d.x - Math.sin(d.yaw) * d.w / 2, d.y, d.z - Math.cos(d.yaw) * d.w / 2, DOOR_REACH)) break; m.world.setDoor(d.id, !d.open); m.emit({ k: 'door', id: d.id, open: d.open, x: d.x, y: d.y + 1, z: d.z }); break; }
    case 'heal': if (HEALS.includes(a.id)) startHeal(m, p, a.id); break;
    case 'cancel': cancelHands(m, p); break;
    case 'attach': if (p.state !== 'plane' && ATTACHMENTS.includes(a.id)) attach(m, p, a.id, a.slot); break;
    case 'detach': if (p.state !== 'plane') detach(m, p, a.at, a.slot); break;
    case 'drop': if (foot) dropItem(m, p, a.id, a.count, a.slot); break;
    case 'exitPlane': exitPlane(m, p); break;
    case 'chute': openChute(m, p); break;
    case 'enter': if (freeBody(p, b)) enterVehicle(m, p, a.id); break;
    case 'leave': if (p.state === 'vehicle') leaveVehicle(m, p); break;
  }
}
