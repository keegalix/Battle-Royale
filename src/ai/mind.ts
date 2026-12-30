// What one bot knows, wants and is doing with its body. The parts (senses, hands, legs, loot, fight, circle) all work on this.
import { Rng, clamp, setV, v3, wrapAngle, type Vec3 } from '../shared/math.ts';
import type { Action, Difficulty, MatchState, Pawn } from '../shared/types.ts';
import { Legs } from './legs.ts';
import { nature, SKILL, SPREAD, type Nature, type Skill } from './difficulty.ts';
import { officeOf, type Office } from './office.ts';

/** What is known about somebody else. Positions are what the bot believes, not what is true. */
export interface Contact {
  id: number; /** 0..1, at 1 they have been noticed */ notice: number; known: boolean; visible: boolean; /** only the head can be seen */ head: boolean;
  /** when last seen, heard, and first noticed this time */ seen: number; heard: number; since: number; /** may shoot from then on */ ready: number;
  x: number; y: number; z: number; vx: number; vy: number; vz: number; /** the position may be this far off, metres */ doubt: number; /** when they last hurt this bot */ hit: number; /** let go: no fight with them until then */ skip: number; /** last seen from the air, on the way down */ air: number;
}
export type Gait = 'still' | 'walk' | 'sprint';

export class Mind {
  m: MatchState; me: Pawn; r: Rng; s: Skill; n: Nature; office: Office; legs: Legs; mood = 'plane';
  contacts: Contact[]; foe: Contact | null = null;
  now = 0; dt = 0; landed = -1;
  // ---- the body, set afresh every step
  /** wished direction in the world, length 0..1 */ gx = 0; gz = 0; gait: Gait = 'still';
  /** wished view; `sharp` turns with the speed of a fight */ yaw = 0; pitch = 0; sharp = false; wy = 0; wp = 0;
  // ---- senses
  /** something was heard: turn to it until then */ lookUntil = -9; lookX = 0; lookY = 0; lookZ = 0; alarm = -99; /** last shots nearby */ shotsAt = -99; shotX = 0; shotZ = 0; hurtAt = -99;
  // ---- aim
  ex = 0; ey = 0; flinch = 0; aimedAt = -99; aimFoe = -1; burst = 0; pause = 0; click = 0; wantHead = false;
  eye: Vec3 = v3(); a: Vec3 = v3(); b: Vec3 = v3();
  constructor(m: MatchState, me: Pawn, seed: number, level: Difficulty = m.opts.difficulty) {
    this.m = m; this.me = me; const r = this.r = new Rng(seed); this.office = officeOf(m); this.n = nature(r); const k = r.range(SPREAD[0], SPREAD[1]), s = SKILL[level];
    this.s = { ...s, react: s.react * k, err0: s.err0 * k, err1: s.err1 * k }; this.contacts = m.pawns.map(p => ({ id: p.id, notice: 0, known: false, visible: false, head: false, seen: -99, heard: -99, since: -99, ready: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, doubt: 0, hit: -99, skip: -99, air: -99 })); this.legs = new Legs(this); this.yaw = me.yaw;
  }
  /** Turns the head towards a point, unless something else says so later in the step. */
  private upX = 0; private upZ = 0; private upY = 0; private upAt = -9; private upYaw = 0;
  /** Looks to where somebody unseen should be. On another floor close by, that is where they could show themselves (gallery edge, stairs, a gap), not the bare ceiling. */
  wary(x: number, y: number, z: number) {
    const e = this.eye, dy = y - e.y; this.face(x, y, z); if (Math.abs(this.pitch) < 0.42 || Math.abs(dy) < 1.4) return; const w = this.m.world;
    if (this.now > this.upAt + 0.8 || Math.abs(x - this.upX) + Math.abs(z - this.upZ) + Math.abs(y - this.upY) > 3) { this.upAt = this.now; this.upX = x; this.upY = y; this.upZ = z; this.upYaw = this.yaw; let found = false; for (let k = 0; k < 9 && !found; k++) { const t = this.yaw + (k & 1 ? 1 : -1) * Math.ceil(k / 2) * 0.7; for (const d of [8, 5]) { if (!this.office.ray()) break; if (w.clear(e, setV(this.b, e.x - Math.sin(t) * d, y, e.z - Math.cos(t) * d))) { this.upYaw = t; found = true; break; } } } }
    this.yaw = this.upYaw; this.pitch = clamp(this.pitch, -0.38, 0.38);
  }
  face(x: number, y: number, z: number) { const p = this.me.pos, dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz); if (d < 0.05) return; this.yaw = Math.atan2(-dx, -dz); this.pitch = clamp(Math.atan2(y - this.eye.y, d), -1.2, 1.2); }
  act(a: Action) { if (this.me.intent.actions.length < 6) this.me.intent.actions.push(a); }
  /** Moves the view like a hand on a stick: it speeds up, and slows down before it gets there. */
  turn() {
    const i = this.me.intent, { dt, s } = this, fast = this.sharp, most = fast ? s.turn : 3.4, gain = fast ? s.eager : 5, acc = (fast ? s.twist : 20) * dt, dy = wrapAngle(this.yaw - i.yaw), dp = this.pitch - i.pitch;
    this.wy += clamp(clamp(dy * gain, -most, most) - this.wy, -acc, acc); this.wp += clamp(clamp(dp * gain, -most * 0.7, most * 0.7) - this.wp, -acc, acc); i.yaw = wrapAngle(i.yaw + this.wy * dt); i.pitch = clamp(i.pitch + this.wp * dt, -1.35, 1.35);
  }
  /** Turns the wished direction into what the stick does. */
  move() {
    const i = this.me.intent; if (this.gait === 'still' || (!this.gx && !this.gz)) { i.mx = i.mz = 0; i.sprint = false; return; }
    const s = Math.sin(i.yaw), c = Math.cos(i.yaw), l = Math.hypot(this.gx, this.gz) || 1, k = Math.min(1, l) / l; i.mz = (-this.gx * s - this.gz * c) * k; i.mx = (this.gx * c - this.gz * s) * k; i.sprint = this.gait === 'sprint' && i.mz > 0.35 && Math.abs(i.mx) < i.mz * 1.25;
  }
}
