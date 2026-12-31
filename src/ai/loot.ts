// Finding and choosing things: what is worth picking up, which house to go through next, emptying the crates of the fallen.
import { ATTACH_SLOT, WEAPON_INFO, kindOf, type AmmoId, type AttachmentId, type GearId, type HealId, type ThrowId, type WeaponId } from '../shared/items.ts';
import { setV, v3, wrapAngle, type Vec3 } from '../shared/math.ts';
import type { GroundItem, Pawn, Stack, WeaponInst } from '../shared/types.ts';
import { gearLevel } from '../sim/balance.ts';
import { capacity, roomFor, totalAmmo, useful } from '../sim/inventory.ts';
import { fits } from '../sim/weaponStats.ts';
import { timeAt, runTime } from './circle.ts';
import { GUN, PACE, ROUNDS, WANT, type Nature } from './difficulty.ts';
import type { Mind } from './mind.ts';
import type { Area } from './office.ts';
import { company } from './senses.ts';
const near: GroundItem[] = [], SEE = 15, SIGHT_FOR: Record<string, readonly AttachmentId[]> = { smg: ['reddot', 'scope2'], shotgun: ['reddot'], pistol: ['reddot'], rifle: ['scope2', 'reddot', 'scope4'], marksman: ['scope4', 'scope8', 'scope2', 'reddot'], sniper: ['scope8', 'scope4', 'scope2', 'reddot'] };
/** How much this person likes a weapon. */
export const liking = (n: Nature, id: WeaponId) => { const g = GUN[id], long = g.far > 150 ? 1 : g.far > 60 ? 0.55 : 0; return g.worth + (1 - Math.abs(long - n.reach) * 2) * 1.6; };
export const loaded = (p: Pawn, s: 0 | 1 | 2) => totalAmmo(p.inv, s) > 0;
export const armed = (p: Pawn) => loaded(p, 0) || loaded(p, 1) || loaded(p, 2);
const wantRounds = (p: Pawn, a: AmmoId) => { let s = 0; for (const g of p.inv.weapons) if (g && WEAPON_INFO[g.id].ammo === a) s = Math.max(s, ROUNDS[WEAPON_INFO[g.id].cls]); return s * Math.min(1, 0.45 + capacity(p.inv) / 360); };
/** The slot that would go for a better gun when both are taken. */
const worst = (n: Nature, p: Pawn): 0 | 1 => { const g = p.inv.weapons; return liking(n, g[0]!.id) <= liking(n, g[1]!.id) ? 0 : 1; };
const sightRank = (w: WeaponInst, a: AttachmentId | undefined) => { const l = SIGHT_FOR[WEAPON_INFO[w.id].cls], i = a ? l.indexOf(a) : -1; return i < 0 ? 9 : i; };

/** 0 leave it, 100 nothing matters more. */
export function worthTo(n: Nature, p: Pawn, s: Stack): number {
  const i = p.inv; switch (kindOf(s.id)) {
    case 'weapon': {   // out of rounds and holding two: another empty gun is no help
      const id = s.id as WeaponId, g = i.weapons, empty = s.weapon && !s.weapon.mag && !i.ammo[WEAPON_INFO[id].ammo] ? 0.4 : 1; if (!armed(p)) return empty < 1 && (g[0] && g[1] || g[0]?.id === id || g[1]?.id === id) ? 0 : (WEAPON_INFO[id].cls === 'pistol' ? 85 : 100) * empty; if (WEAPON_INFO[id].cls === 'pistol') return g[2] || g[0] && g[1] ? 0 : g[0] || g[1] ? 5 : 0;
      const v = liking(n, id); if (!g[0] || !g[1]) { const other = g[0] ?? g[1]; return (other ? other.id === id ? 6 : 24 + v * 2 : 60 + v * 2) * empty; } const k = worst(n, p), other = g[1 - k]!, twin = WEAPON_INFO[other.id].cls === WEAPON_INFO[id].cls ? 1.5 : 0; return v - twin > liking(n, g[k]!.id) + 0.8 ? (26 + (v - liking(n, g[k]!.id)) * 5) * empty : 0; }
    case 'ammo': { const a = s.id as AmmoId, want = wantRounds(p, a), have = i.ammo[a]; if (!want) return !armed(p) && have < 10 ? 3 : 0; if (have >= want || roomFor(i, a) < Math.min(s.count, 5)) return 0; return have < want * 0.25 ? 55 : 8 + 26 * (1 - have / want); }
    case 'heal': case 'throwable': { const w = WANT[s.id as HealId | ThrowId], have = kindOf(s.id) === 'heal' ? i.heals[s.id as HealId] : i.throws[s.id as ThrowId]; return have >= w[0] || roomFor(i, s.id) < 1 ? 0 : w[1] * (have ? 1 : 1.5); }
    case 'gear': return useful(p, s) ? 18 + 9 * (gearLevel(s.id as GearId) - gearLevel(s.id.startsWith('pack') ? i.pack : (s.id.startsWith('vest') ? i.vest?.id : i.helmet?.id) as GearId | null ?? null)) : 0;
    case 'attachment': { const a = s.id as AttachmentId, at = ATTACH_SLOT[a]; let v = 0; for (const g of i.weapons) if (g && fits(g.id, a) && WEAPON_INFO[g.id].cls !== 'pistol') { if (!g.attach[at]) v = Math.max(v, at === 'sight' ? 14 : 11); else if (at === 'sight' && sightRank(g, a) < sightRank(g, g.attach.sight) && !i.attachments.includes(a) && roomFor(i, a) > 0) v = Math.max(v, 10); } return v; }
  }
}
export class Loot {
  /** what the hand reaches for */ item = -1; crate = -1; at: Vec3 = v3(); private worth = 0; private nextPick = 0; private tried = 0; private no: number[] = []; private scanAt = 0;
  area: Area | null = null; private done = new Uint8Array(160); private searched: Uint8Array; private spot = -1; private bare = 0; since = 0; private lastPick = -99; private askAt = 0;
  constructor(o: Mind) { this.searched = new Uint8Array(o.office.lore.areas.length); }
  /** Has enough to stop going from house to house. */
  ready(o: Mind) { const p = o.me, i = p.inv, main = i.weapons[0] || i.weapons[1]; if (!main || !armed(p)) return false; const a = WEAPON_INFO[main.id].ammo, full = i.ammo[a] >= wantRounds(p, a) * 0.5; return full && !!(i.vest || i.helmet) && i.heals.bandage + i.heals.medkit * 3 >= 3 && (!!(i.weapons[0] && i.weapons[1]) || o.now - o.landed > 60 + o.n.bold * 60) || full && o.now - o.landed > PACE.sated; }
  private refuse(id: number) { if (this.no.length > 24) this.no.shift(); this.no.push(id); }
  /** No time left for what it was after: never mind that one, or it would turn back for it a few steps on. */
  drop() { const id = this.item >= 0 ? this.item : this.crate; if (id >= 0) this.refuse(id); this.item = this.crate = -1; }
  /** Looks at what lies about, in view. Returns true if there is something to fetch worth at least `least`. */
  scan(o: Mind, least: number, reach = SEE): boolean {
    const { m, me, now, eye, n } = o; if (this.item >= 0 && !m.items.has(this.item)) this.item = -1; if (this.crate >= 0 && !m.crates.has(this.crate)) this.crate = -1; if (now < this.scanAt) return (this.item >= 0 || this.crate >= 0) && this.worth >= least; this.scanAt = now + 0.35;
    const p = me.pos, keep = this.item, held = this.crate; this.item = this.crate = -1; m.itemsNear(p.x, p.z, reach, near); let top = 0, b1 = -1, b2 = -1, s1 = 0, s2 = 0; const sated = this.sated(me);
    // the two best candidates, then whether they can be seen
    for (let i = 0; i < near.length; i++) { const g = near[i], dy = g.y - p.y; if (dy < -1.6 || dy > 2.2) continue; const dx = g.x - p.x, dz = g.z - p.z, d = Math.sqrt(dx * dx + dz * dz); if (d > 2.6 && Math.abs(wrapAngle(Math.atan2(-dx, -dz) - me.yaw)) > 1.15 && g.id !== keep || this.no.includes(g.id) || sated && kindOf(g.item.id) === 'weapon') continue; const v = worthTo(n, me, g.item); if (v < least) continue; const q = v / (d + 3.5) * (g.id === keep ? 1.5 : 1); if (q > s1) { s2 = s1; b2 = b1; s1 = q; b1 = i; } else if (q > s2) { s2 = q; b2 = i; } }
    for (const b of [b1, b2]) { if (b < 0 || this.item >= 0) continue; const g = near[b]; if (g.id !== keep && !(o.office.ray() && m.world.clear(eye, setV(o.a, g.x, g.y + 0.14, g.z)))) continue; this.item = g.id; this.worth = worthTo(n, me, g.item); setV(this.at, g.x, g.y, g.z); top = b === b1 ? s1 : s2; }
    for (const c of m.crates.values()) { if (c.falling || this.no.includes(c.id)) continue; const d = Math.hypot(c.x - p.x, c.z - p.z); if (d > (c.kind === 'supply' ? 60 : 38) || Math.abs(c.y - p.y) > 4) continue; let v = 0; for (const s of c.items) if (!sated || kindOf(s.id) !== 'weapon') v = Math.max(v, worthTo(n, me, s)); if (v < Math.max(least, 7)) continue; const q = (v + 12) / (d + 3.5) * (c.id === held ? 1.5 : 1); if (q <= top || c.id !== held && (!o.office.ray() || !m.world.clear(eye, setV(o.a, c.x, c.y + 0.5, c.z)))) continue; top = q; this.item = -1; this.crate = c.id; this.worth = v; setV(this.at, c.x, c.y, c.z); }
    if (this.item !== keep) this.tried = 0; return this.item >= 0 || this.crate >= 0;
  }
  /** long guns swapped for others here, and where: what lies on the floor always looks a little better */ private swaps = 0; private swapX = 0; private swapZ = 0;
  private sated(me: Pawn) { if (this.swaps && Math.hypot(me.pos.x - this.swapX, me.pos.z - this.swapZ) > 25) this.swaps = 0; return this.swaps > 2 && !!me.inv.weapons[0] && !!me.inv.weapons[1]; }
  /** the thing last reached for; how often in a row it was another one while the last still lay there */ private last = -1; private vain = 0;
  /** Goes to the thing found by scan and takes it. */
  fetch(o: Mind, hurry: boolean) {
    const { me, m, now, legs } = o, p = me.pos, t = this.at, d = Math.hypot(t.x - p.x, t.z - p.z), reach = this.crate >= 0 ? 2.7 : 2.1; o.mood = 'fetch';
    if (d < reach && Math.abs(t.y - p.y) < 1.5) {
      o.face(t.x, t.y, t.z); if (d > 1.1 && !legs.failed) { legs.go(t.x, t.y, t.z, 0.9); legs.step(false); if (o.gait === 'sprint') o.gait = 'walk'; } else o.gait = 'still'; if (now < this.nextPick || me.busy.k === 'heal') return; const id = this.item, kind = id >= 0 ? m.items.get(id)?.item : null, box = this.crate >= 0 ? m.crates.get(this.crate) : null; let s: Stack | null = kind ?? null, at = -1;
      if (box) { let v = 0; const sated = this.sated(me); for (let i = 0; i < box.items.length; i++) { const q = sated && kindOf(box.items[i].id) === 'weapon' ? 0 : worthTo(o.n, me, box.items[i]); if (q > v) { v = q; at = i; } } if (at < 0) { this.refuse(box.id); this.crate = -1; return; } s = box.items[at]; } if (!s) { this.item = -1; return; }
      if (id >= 0) { if (this.last >= 0 && this.last !== id && m.items.has(this.last)) this.vain++; else if (this.last >= 0 && !m.items.has(this.last)) this.vain = 0; this.last = id; } else this.vain = 0;
      if (this.tried++ > 5 || this.vain > 4) { this.refuse(box ? box.id : id); this.item = this.crate = this.last = -1; this.tried = 0; return; }
      if (kindOf(s.id) === 'weapon' && WEAPON_INFO[s.id as WeaponId].cls !== 'pistol') { const g = me.inv.weapons; if (g[0] && g[1]) { const k = worst(o.n, me); if (me.held !== k) { o.act({ k: 'hold', slot: k }); this.nextPick = now + 0.12; return; } this.swaps++; this.swapX = p.x; this.swapZ = p.z; } }
      if (box) { o.act({ k: 'take', crate: box.id, index: at }); this.tried = 0; } else o.act({ k: 'pickup', id }); this.nextPick = now + o.r.range(PACE.pick[0], PACE.pick[1]); this.scanAt = Math.min(this.scanAt, now + 0.08); this.lastPick = now; this.bare = 0; return;
    }
    legs.go(t.x, t.y, t.z, 1); if (legs.failed || legs.done) {   // no way there, or the way ends short of it: behind a counter, say
      this.refuse(this.item >= 0 ? this.item : this.crate); this.item = this.crate = -1; legs.stop(); return; } legs.step(hurry && d > 4);
  }
  /** Puts better sights on. */
  tidy(o: Mind) { const { me } = o, i = me.inv; for (const a of i.attachments) if (ATTACH_SLOT[a] === 'sight') for (const k of [0, 1] as const) { const g = i.weapons[k]; if (g && fits(g.id, a) && sightRank(g, a) < sightRank(g, g.attach.sight)) { o.act({ k: 'attach', id: a, slot: k }); return; } } }
  /** Picks the next house: near, promising, not searched, and not about to be outside. */
  pickArea(o: Mind, most = 420, inside = false): boolean {
    const { me, m, r, n } = o, p = me.pos; let best = -1, top = 0; const l = o.office.lore.areas, need = !armed(me);
    for (let i = 0; i < l.length; i++) { const a = l[i]; if (this.searched[i]) continue; const d = Math.hypot(a.x - p.x, a.z - p.z); if (d > most) continue; const t = runTime(d); const left = timeAt(m, a.x, a.z); if (inside ? left < 1e8 : left < t + 35) continue; const v = (Math.min(a.spots.length, 14) + 3) * (1 - Math.abs(a.town - n.town) * 0.35) / (t + (need ? 3 : 9)) * r.range(0.75, 1.25) * this.peace(o, a); if (v > top) { top = v; best = i; } }
    if (best < 0) { this.area = null; return false; } this.enter(l[best]); return true;
  }
  /** Under 1 where others were seen or heard lately: the careful go elsewhere, and so does everyone without a weapon. */
  private peace(o: Mind, a: Area) { let k = 1; const fear = armed(o.me) ? 0.9 - o.n.bold * 0.6 : 0.92; for (const c of o.contacts) { const t = o.now - Math.max(c.seen, c.heard); if ((t < 40 || o.now - c.air < 90) && Math.hypot(c.x - a.x, c.z - a.z) < 40 + c.doubt * 0.5 && o.m.pawns[c.id].state !== 'dead') k *= 1 - fear; } return k; }
  /** Drops a house that will not be inside the next circle. */
  onlyInside(o: Mind): boolean { if (this.area && timeAt(o.m, this.area.x, this.area.z) >= 1e8) return true; this.area = null; return this.pickArea(o, 800, true); }
  enter(a: Area) { this.area = a; this.done.fill(0); this.spot = -1; this.bare = 0; }
  /** Forgets a house that the circle is about to leave outside. */
  outside(o: Mind) { if (this.area && timeAt(o.m, this.area.x, this.area.z) < 1e8) this.leave(); }
  leave() { if (this.area) this.searched[this.area.id] = 1; this.area = null; this.spot = -1; }
  /** Goes from room to room. False when there is nothing left to search. */
  search(o: Mind, hurry: boolean): boolean {
    const { me, m, legs, eye } = o, p = me.pos, a = this.area; if (!a) return false; o.mood = 'search'; const l = a.spots, n = Math.min(l.length, this.done.length);
    // what has been seen needs no visit
    if ((m.tick + me.id) % 12 === 0) for (let i = 0; i < n; i++) { if (this.done[i]) continue; const s = l[i], d = Math.hypot(s.x - p.x, s.z - p.z); if (Math.abs(s.y - p.y) > 1.2 || d > 7.5) continue; if (d > 1.6 && (d > 3 && Math.abs(wrapAngle(Math.atan2(p.x - s.x, p.z - s.z) - me.yaw)) > 1.1 || !o.office.ray() || !m.world.clear(eye, setV(o.a, s.x, s.y + 0.15, s.z)))) continue; this.done[i] = 1; if (i === this.spot) this.spot = -1; m.itemsNear(s.x, s.z, 0.9, near); let lies = false; for (const g of near) if (Math.abs(g.y - s.y) < 0.6) lies = true; if (!lies && o.now - this.lastPick > 4) this.bare++; else if (lies) this.bare = 0; }
    if (this.bare > 5 && n > 8 && armed(me)) { this.leave(); return false; }   // somebody has been here before
    if (this.spot < 0) { let d0 = 1e9; for (let i = 0; i < n; i++) if (!this.done[i]) { const s = l[i], d = Math.hypot(s.x - p.x, s.z - p.z) + Math.abs(s.y - p.y) * 5; if (d < d0) { d0 = d; this.spot = i; } } if (this.spot < 0) { this.leave(); return false; } }
    // someone else in this house: those who are not ready for them go elsewhere
    if (o.now > this.askAt) { this.askAt = o.now + 1.2; if (!o.foe && o.now - o.landed > 4 && !this.ready(o) && company(o, 2.5) < 16 && o.r.chance(armed(me) ? 0.8 - o.n.bold * 0.6 : 0.6)) { this.searched[a.id] = 1; const gone = this.pickArea(o, 260); this.searched[a.id] = 0; if (gone) return true; this.area = a; } }
    const s = l[this.spot]; legs.go(s.x, s.y, s.z, 1); if (legs.failed || legs.done) { this.done[this.spot] = 1; this.spot = -1; legs.stop(); return true; } legs.step(hurry); return true;
  }
}
