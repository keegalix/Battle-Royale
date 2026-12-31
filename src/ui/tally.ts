// What the player did in one match, gathered from what happens. No browser code. The end screens and the statistics both read this.
import { isWeapon, type ItemId, type WeaponId } from '../shared/items.ts';
import type { MatchState, Pawn, SimEvent } from '../shared/types.ts';
export type How = Extract<SimEvent, { k: 'out' }>['how'];
export interface WeaponTally { shots: number; /** shots that hit somebody, never more than shots */ hits: number; kills: number; damage: number }
/** Somebody the player took out. */
export interface Victim { name: string; how: How; head: boolean; /** metres */ distance: number; /** seconds into the match */ at: number }
export interface Tally {
  shots: number; hits: number; /** eliminations by a hit in the head */ heads: number; /** metres, the furthest elimination */ longest: number;
  /** health lost to others, not to falls or the circle */ taken: number; healed: number; /** things picked up */ found: number;
  /** metres on foot, in vehicles, in the water */ walked: number; driven: number; swum: number;
  /** name of the place they came down at, '' for open country */ landed: string; weapons: Partial<Record<WeaponId, WeaponTally>>; victims: Victim[];
  /** who took the player out, with what; null when they won or nobody did */ killer: { name: string; skin: number; how: How; head: boolean; distance: number; kills: number; /** health they had left, 0..100 */ health: number } | null;
}
export const emptyTally = (): Tally => ({ shots: 0, hits: 0, heads: 0, longest: 0, taken: 0, healed: 0, found: 0, walked: 0, driven: 0, swum: 0, landed: '', weapons: {}, victims: [], killer: null });
/** Follows one match. Give it every batch of events once, before they are thrown away. */
export class Counter {
  tally = emptyTally(); private m: MatchState | null = null; private x = 0; private z = 0; private state = ''; private down = false; private health = 0; private lastHit = -1;
  start(m: MatchState) { this.m = m; this.tally = emptyTally(); this.state = ''; this.down = false; this.lastHit = -1; }
  private of(id: string): WeaponTally | null { return isWeapon(id as ItemId) ? this.tally.weapons[id as WeaponId] ??= { shots: 0, hits: 0, kills: 0, damage: 0 } : null; }
  read(m: MatchState, p: Pawn, events: readonly SimEvent[]) {
    if (m !== this.m) this.start(m); const t = this.tally, me = p.id;
    for (const e of events) switch (e.k) {
      case 'shot': if (e.who === me) { t.shots++; this.of(e.weapon)!.shots++; } break;
      case 'hit': if (e.by === me && e.who !== me) { const w = this.of(e.how); if (w) { w.damage += e.amount; if (w.hits < w.shots && this.lastHit !== m.tick) { this.lastHit = m.tick; w.hits++; t.hits++; } } } else if (e.who === me && e.by >= 0 && e.by !== me) t.taken += e.amount; break;
      case 'out': { const by = m.pawns[e.by], who = m.pawns[e.who]; if (e.by === me && e.who !== me) { const w = this.of(e.how); if (w) w.kills++; if (e.head) t.heads++; t.longest = Math.max(t.longest, e.distance); t.victims.push({ name: who.name, how: e.how, head: e.head, distance: e.distance, at: m.time }); } else if (e.who === me && by && e.by !== me) t.killer = { name: by.name, skin: by.skin, how: e.how, head: e.head, distance: e.distance, kills: by.kills, health: Math.max(0, by.health) }; break; }
      case 'pickup': if (e.who === me) t.found++; break;
    }
    if (p.state !== 'dead') { if (p.health > this.health && this.state) t.healed += p.health - this.health; this.health = p.health; }
    const d = Math.hypot(p.pos.x - this.x, p.pos.z - this.z); if (p.state === this.state && d < 30) { if (p.state === 'ground') t.walked += d; else if (p.state === 'vehicle') t.driven += d; else if (p.state === 'swim') t.swum += d; } this.x = p.pos.x; this.z = p.pos.z; this.state = p.state;
    if (!this.down && (p.state === 'ground' || p.state === 'swim')) { this.down = true; t.landed = m.world.placeAt(p.pos.x, p.pos.z)?.name ?? ''; }
  }
}
/** 0..1 */ export const accuracy = (t: { shots: number; hits: number }) => t.shots ? t.hits / t.shots : 0;
/** The weapon that did the most: eliminations first, then damage. */
export function favourite(w: Tally['weapons']): WeaponId | null { let best: WeaponId | null = null, k = 0; for (const [id, q] of Object.entries(w) as [WeaponId, WeaponTally][]) { const v = q.kills * 1000 + q.damage; if (v > k) { k = v; best = id; } } return best; }
