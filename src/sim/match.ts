// One match: everything that is going on, and the order in which a step happens. The rules themselves are in the files beside this one.
// Order of a step: clock, plane, supply, circle; every bot thinks; then for each person actions, hands, movement; then bullets and grenades.
import { PLAYERS, TICK } from '../shared/constants.ts';
import { clamp, copyV, Rng, v3, wrapAngle } from '../shared/math.ts';
import { nightAt } from '../shared/daynight.js';
import { OUTFITS } from '../shared/outfits.ts';
import type { Aircraft, Brain, BrainFactory, Crate, Door, Grenade, GroundItem, MatchOptions, MatchPhase, MatchState, MoveResult, Pawn, SimEvent, Smoke, Stack, Vehicle, World, Zone } from '../shared/types.ts';
import { stepActions } from './actions.ts';
import { BOOST, BREATH } from './balance.ts';
import { newBody, weaponOf, type Body } from './body.ts';
import { planFlight, stepAir, stepFlight } from './drop.ts';
import { stepGrenades } from './grenades.ts';
import { Grid } from './grid.ts';
import { emptyInventory } from './inventory.ts';
import { layLoot } from './loot.ts';
import { stepGround, stepSwim } from './movement.ts';
import { NAMES } from './names.ts';
import { stepSupply } from './supply.ts';
import { spawnVehicles, stepVehicles } from './vehicles.ts';
import { stepBullets, stepHands, type SimBullet } from './weapons.ts';
import { tuned } from './weaponStats.ts';
import { START_RADIUS, startZone, stepZone } from './zone.ts';

type Plain = 'jump' | 'roll' | 'vault' | 'swing' | 'land' | 'splash' | 'chute' | 'exitPlane' | 'reload' | 'reloaded' | 'dry' | 'draw' | 'bolt' | 'healStart' | 'healed' | 'throw' | 'torch';
const MOST_EVENTS = 6000;   // kept for a driver that forgets to empty them
const VARIATIONS = 8;       // faces and small details within a unit
const shuffle = <T>(l: T[], r: Rng) => { for (let i = l.length - 1; i > 0; i--) { const j = r.int(0, i), t = l[i]; l[i] = l[j]; l[j] = t; } return l; };
export class Match implements MatchState {
  opts: MatchOptions; world: World; time = 0; tick = 0; hour: number; night = 0; phase: MatchPhase = 'drop';
  pawns: Pawn[] = []; player: number; alive: number; items = new Map<number, GroundItem>(); crates = new Map<number, Crate>(); vehicles: Vehicle[] = [];
  plane: Aircraft = { active: false, purpose: 'drop', pos: v3(), prev: v3(), yaw: 0, from: v3(), to: v3(), ramp: 0, t: 0, jumpOpen: false };
  zone: Zone = { stage: 0, phase: 'idle', left: 0, x: 0, z: 0, r: START_RADIUS, nx: 0, nz: 0, nr: START_RADIUS, dps: 0 };
  bullets: SimBullet[] = []; grenades: Grenade[] = []; smokes: Smoke[] = []; events: SimEvent[] = []; heard: SimEvent[] = []; winner = -1;
  // ---- for the rest of src/sim
  /** what each pawn is in the middle of, by id */ body: Body[] = []; brains: (Brain | null)[] = []; freeBullets: SimBullet[] = []; nextId = 1; doorById = new Map<number, Door>(); wind = { x: 0, z: 0 };
  flight = { open: 0, close: 0, last: -1 }; zoneFrom = { x: 0, z: 0, r: 0 };
  /** separate dice for each system, so that one never disturbs another */ rng: Record<'loot' | 'drop' | 'zone' | 'shots' | 'vehicles' | 'supply' | 'misc', Rng>;
  /** scratch for World.move */ moved: MoveResult = { x: 0, y: 0, z: 0, grounded: false, hitWall: false, hitHead: false, surface: 'grass' };
  private fresh: SimEvent[] = []; private grid = new Grid<GroundItem>(); private flying = 0;

  constructor(opts: MatchOptions, world: World, brain: BrainFactory) {
    this.opts = opts; this.world = world; const r = new Rng(opts.seed), n = opts.players ?? PLAYERS; this.rng = { loot: r.fork(1), drop: r.fork(2), zone: r.fork(3), shots: r.fork(4), vehicles: r.fork(5), supply: r.fork(6), misc: r.fork(7) };
    const any = this.rng.misc, brains = r.fork(8), looks = r.fork(9), random = any.range(0, 24), breeze = any.range(0, 6.2831853); this.hour = opts.hour ?? random; this.night = nightAt(this.hour); this.wind.x = Math.cos(breeze); this.wind.z = Math.sin(breeze); this.player = opts.spectate ? -1 : 0; this.alive = n;
    // looks and names: the units in turn, shuffled, so that every match has about as many of each
    const names = shuffle(NAMES.slice(), looks), units = shuffle(Array.from({ length: n }, (_, i) => i % OUTFITS.length), looks), mine = opts.outfit !== undefined && opts.outfit >= 0 && opts.outfit < OUTFITS.length ? opts.outfit : 0;
    for (let i = 0; i < n; i++) {
      const me = i === this.player, skin = units[i] + OUTFITS.length * looks.int(0, VARIATIONS - 1); this.body.push(newBody());
      this.pawns.push({ id: i, name: me ? 'You' : names[i % names.length] + (i >= names.length ? ' ' + (Math.floor(i / names.length) + 1) : ''), team: i, isPlayer: me, skin: me ? mine : skin, state: 'plane', stance: 'stand', pos: v3(), prev: v3(), vel: v3(), yaw: 0, pitch: 0, body: 0, grounded: false, ads: 0, spread: 0.02, kickYaw: 0, kickPitch: 0,
        health: 100, boost: 0, breath: BREATH.max, inv: emptyInventory(), held: -1, busy: { k: 'none' }, move: { k: 'none', t: 0, total: 0, yaw: 0, rise: 0 }, stride: 0, foot: 0, torch: false, vehicle: -1, lastShot: -99, lastHurt: -99, lastHurtBy: -1, kills: 0, damage: 0, place: 0, diedAt: 0, intent: { mx: 0, mz: 0, yaw: 0, pitch: 0, sprint: false, fire: false, aim: false, jumpHeld: false, actions: [] } });
    }
    for (const d of world.doors) this.doorById.set(d.id, d); layLoot(this, this.rng.loot); spawnVehicles(this);
    if (opts.start === 'ground') { this.phase = 'play'; for (const p of this.pawns) this.placeSomewhere(p); startZone(this); }
    else { planFlight(this); for (const p of this.pawns) { copyV(p.pos, this.plane.pos); copyV(p.prev, p.pos); p.yaw = p.body = p.intent.yaw = this.plane.yaw; } }
    this.brains = this.pawns.map(p => { const seed = brains.int(1, 2 ** 31 - 1); return p.isPlayer ? null : brain(this, p, seed); });
  }
  private placeSomewhere(p: Pawn) {
    const w = this.world, r = this.rng.drop; let x = 0, z = 0, y = w.ground(0, 0);
    for (let i = 0; i < 60; i++) { const a = r.range(-880, 880), b = r.range(-880, 880), g = w.ground(a, b); if (g < w.waterLevel(a, b) + 0.3) continue; const n = w.nearestWalkable(a, b); if (!n) continue; x = n.x; z = n.z; y = n.y; break; }
    p.state = 'ground'; p.grounded = true; p.pos.x = x; p.pos.y = w.floor(x, y, z); p.pos.z = z; copyV(p.prev, p.pos); p.yaw = p.body = p.intent.yaw = r.range(-Math.PI, Math.PI);
  }

  step() {
    const dt = TICK, all = this.pawns; this.time += dt; this.tick++; if (this.opts.cycle) this.hour = (this.hour + dt * 24 / (this.opts.dayMinutes * 60)) % 24; this.night = nightAt(this.hour);
    stepFlight(this, dt); stepSupply(this); stepZone(this, dt);
    for (let i = 0; i < all.length; i++) { const b = this.brains[i], p = all[i]; if (b && p.state !== 'dead') b.think(this, p, dt); }
    for (let i = 0; i < all.length; i++) copyV(all[i].prev, all[i].pos);
    for (let i = 0; i < this.vehicles.length; i++) { const v = this.vehicles[i]; copyV(v.prev, v.pos); for (let k = 0; k < 4; k++) v.qPrev[k] = v.q[k]; }
    stepVehicles(this); this.flying = 0; let aboard = 0;
    for (let i = 0; i < all.length; i++) { this.stepPawn(all[i], this.body[i], dt); if (all[i].state === 'plane') aboard++; }
    stepBullets(this, dt); stepGrenades(this, dt);
    if (this.phase === 'drop' && !this.flying) this.phase = 'play';
    if (this.zone.phase === 'idle' && !aboard) startZone(this);
    if (this.ending) this.finish();
    const h = this.heard; this.heard = this.fresh; this.fresh = h; h.length = 0;
  }
  private stepPawn(p: Pawn, b: Body, dt: number) {
    if (p.state === 'dead') { p.intent.actions.length = 0; p.move.k = 'none'; return; } const i = p.intent;
    if (!Number.isFinite(i.yaw)) i.yaw = p.yaw; if (!Number.isFinite(i.pitch)) i.pitch = p.pitch; i.mx = clamp(i.mx || 0, -1, 1); i.mz = clamp(i.mz || 0, -1, 1); p.yaw = wrapAngle(i.yaw); p.pitch = clamp(i.pitch, -1.5, 1.5);
    if (i.actions.length) stepActions(this, p, b); if (p.state === 'plane') { copyV(p.pos, this.plane.pos); p.body = this.plane.yaw; this.flying++; return; }
    stepHands(this, p, b, dt); if (p.boost > 0) { p.boost = Math.max(0, p.boost - BOOST.fade * dt); if (p.health < 100) p.health = Math.min(100, p.health + (p.boost > BOOST.fast ? BOOST.quick : BOOST.slow) * dt); }
    if (p.state === 'ground') stepGround(this, p, b, dt); else if (p.state === 'swim') stepSwim(this, p, b, dt); else if (p.state !== 'vehicle') { this.flying++; stepAir(this, p, b, dt); }
    if (p.state !== 'swim' && p.breath < BREATH.max) p.breath = Math.min(BREATH.max, p.breath + BREATH.back * dt);
  }

  // ---- used by the rules
  emit(e: SimEvent) { if (this.events.length > MOST_EVENTS) this.events.splice(0, MOST_EVENTS / 2); this.events.push(e); this.fresh.push(e); }
  at(k: Plain, p: Pawn) { this.emit({ k, who: p.id, x: p.pos.x, y: p.pos.y, z: p.pos.z }); }
  /** Something has just been taken in hand. */
  drawn(p: Pawn) { const w = weaponOf(p), b = this.body[p.id]; p.ads = 0; b.kickP *= 0.3; b.kickY *= 0.3; b.burst = 0; b.bloom = 0; b.cool = 0; b.want = 0; p.busy = { k: 'draw', t: 0, total: w ? tuned(w).draw : 0.25 }; this.at('draw', p); }
  addItem(item: Stack, x: number, y: number, z: number, yaw: number): GroundItem { const g = { id: this.nextId++, item, x, y, z, yaw }; this.items.set(g.id, g); this.grid.add(g); return g; }
  removeItem(id: number) { const g = this.items.get(id); if (g) { this.grid.remove(g); this.items.delete(id); } }
  /** Puts a stack down at someone's feet, on the side they face if there is room. */
  drop(p: Pawn, item: Stack) { const r = this.rng.misc, w = this.world, a = p.yaw + r.range(-1.1, 1.1), q = r.range(0.55, 1), y = p.pos.y; let x = p.pos.x - Math.sin(a) * q, z = p.pos.z - Math.cos(a) * q; if (!w.clear({ x: p.pos.x, y: y + 0.5, z: p.pos.z }, { x, y: y + 0.5, z })) { x = p.pos.x; z = p.pos.z; } this.addItem(item, x, w.floor(x, y, z, 0.5), z, r.range(0, 6.28)); }
  addCrate(c: Omit<Crate, 'id' | 'bornAt'>): Crate { const o: Crate = { ...c, id: this.nextId++, bornAt: this.time }; this.crates.set(o.id, o); return o; }
  /** set when at most one is left; the match ends with the step, so that people who go out in the same step are treated alike */ ending = false;
  /** One is left, or none: then the last to go share second place. */
  finish() { if (this.phase === 'over') return; this.phase = 'over'; const w = this.pawns.find(p => p.state !== 'dead'); this.winner = w ? w.id : -1; if (w) w.place = 1; else for (const p of this.pawns) if (p.diedAt === this.time) p.place = 2; this.emit({ k: 'end', winner: this.winner }); }
  itemsNear(x: number, z: number, r: number, out: GroundItem[]) { return this.grid.near(x, z, r, out); }
  /** Living people out of the plane, by id. With 50 of them a plain look at each is quicker than any index. */
  pawnsNear(x: number, z: number, r: number, out: Pawn[]) { out.length = 0; const q = r * r; for (let i = 0; i < this.pawns.length; i++) { const p = this.pawns[i]; if (p.state === 'dead' || p.state === 'plane') continue; const dx = p.pos.x - x, dz = p.pos.z - z; if (dx * dx + dz * dz <= q) out.push(p); } return out; }
}
