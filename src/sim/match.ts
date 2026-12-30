// STUB: people walk about. To be replaced.
import { PLAYERS, TICK } from '../shared/constants.ts';
import { copyV, Rng, v3 } from '../shared/math.ts';
import { nightAt } from '../shared/daynight.js';
import type { BrainFactory, Brain, MatchOptions, MatchState, MoveResult, Pawn, World } from '../shared/types.ts';
export class Match implements MatchState {
  opts; world; time = 0; tick = 0; hour; night = 0; phase = 'play' as const; pawns: Pawn[] = []; player; alive; items = new Map(); crates = new Map(); vehicles = [];
  plane = { active: false, purpose: 'drop' as const, pos: v3(), prev: v3(), yaw: 0, ramp: 0, from: v3(), to: v3(), t: 0, jumpOpen: false };
  zone = { stage: 0, phase: 'idle' as const, left: 60, x: 0, z: 0, r: 1400, nx: 0, nz: 0, nr: 700, dps: 0 }; bullets = []; grenades = []; smokes = []; events = []; heard = []; winner = -1;
  private brains: (Brain | null)[]; private o: MoveResult = { x: 0, y: 0, z: 0, grounded: true, hitWall: false, hitHead: false, surface: 'grass' };
  constructor(opts: MatchOptions, world: World, brain: BrainFactory) {
    this.opts = opts; this.world = world; const r = new Rng(opts.seed), n = opts.players ?? PLAYERS; this.hour = opts.hour ?? r.range(0, 24); this.player = opts.spectate ? -1 : 0; this.alive = n;
    for (let i = 0; i < n; i++) { const pos = v3(i ? r.range(-60, 60) : 0, 2, i ? r.range(-60, 60) : 0); this.pawns.push({ id: i, name: 'P' + i, team: i, isPlayer: i === this.player, skin: i, state: 'ground', stance: 'stand', pos, prev: { ...pos }, vel: v3(), yaw: 0, pitch: 0, body: 0, grounded: true, ads: 0, spread: 0.02, kickYaw: 0, kickPitch: 0, health: 100, boost: 0, breath: 10,
      inv: { weapons: [null, null, null], ammo: { light: 0, shell: 0, medium: 0, heavy: 0 }, heals: { bandage: 0, medkit: 0, drink: 0, syringe: 0 }, throws: { frag: 0, smoke: 0 }, attachments: [], vest: null, helmet: null, pack: null }, held: -1, busy: { k: 'none' }, torch: false, vehicle: -1, lastShot: -9, lastHurt: -9, lastHurtBy: -1, kills: 0, damage: 0, place: 0, diedAt: 0,
      intent: { mx: 0, mz: 0, yaw: 0, pitch: 0, sprint: false, fire: false, aim: false, jumpHeld: false, actions: [] } }); }
    this.brains = this.pawns.map((p, i) => p.isPlayer ? null : brain(this, p, opts.seed * 100 + i));
  }
  step() {
    this.time += TICK; this.tick++; if (this.opts.cycle) this.hour = (this.hour + TICK * 24 / (this.opts.dayMinutes * 60)) % 24; this.night = nightAt(this.hour);
    for (const p of this.pawns) { this.brains[p.id]?.think(this, p, TICK); const i = p.intent; copyV(p.prev, p.pos); p.yaw = p.body = i.yaw; p.pitch = i.pitch; const v = i.sprint ? 6.2 : 4, s = Math.sin(i.yaw), c = Math.cos(i.yaw); p.vel.x = (i.mx * c - i.mz * s) * v; p.vel.z = (-i.mx * s - i.mz * c) * v; copyV(p.pos, this.world.move(p.pos.x, p.pos.y, p.pos.z, p.vel.x * TICK, -0.1, p.vel.z * TICK, 0.35, 1.8, this.o)); i.actions.length = 0; }
  }
  itemsNear() { return []; } pawnsNear() { return []; }
}
