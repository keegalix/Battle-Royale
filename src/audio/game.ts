// Listens to the match and decides what is to be heard: every event, what hands are doing, bullets passing, and the sounds of the place.
import type { Frame } from '../shared/view.ts';
import type { MatchState, Pawn, RayHit, SimEvent, Surface, World } from '../shared/types.ts';
import { kindOf, WEAPON_INFO, type WeaponId } from '../shared/items.ts';
import { noiseOf, RANGE, type Noise } from '../shared/hearing.ts';
import { clamp, smooth, v3 } from '../shared/math.ts';
import { WEAPON_STATS } from '../sim/weaponStats.ts';
import { weaponOf } from '../sim/body.ts';
import { levelOf } from './bank.ts';
import { GUN } from './guns.ts';
import { Loop, plain, type Engine } from './engine.ts';
import { gustAt } from '../render/motion/wind.ts';
import { airLow, BEHIND, DEAF, fade, fadeLoud, farness, LEVEL, ROUND, SOUND_SPEED, WALL } from './mix.ts';

const MAX = 64, CELL = 64, HIT: Record<Surface, string> = { grass: 'hit soft', dirt: 'hit soft', sand: 'hit soft', road: 'hit stone', rock: 'hit stone', concrete: 'hit stone', wood: 'hit wood', metal: 'hit metal', water: 'hit water' };
type Cue = readonly [number, string, number];   // share of the way through, sound, loudness
/** the moments of each move of the hands, as in render/models/holds.ts */
const MAG: Cue[] = [[0.2, 'mag out', 0.9], [0.665, 'mag in', 1.1], [0.84, 'back', 1], [0.885, 'forward', 1.1]], CYLINDER: Cue[] = [[0.11, 'cylinder open', 1], [0.3, 'pick ammo', 0.7], [0.47, 'shell in', 0.6], [0.6, 'shell in', 0.6], [0.73, 'shell in', 0.6], [0.84, 'cylinder shut', 1.1]], SHELL: Cue[] = [[0.5, 'shell in', 1]],
  BOLT: Cue[] = [[0.16, 'bolt up', 0.9], [0.3, 'back', 1], [0.58, 'forward', 1], [0.77, 'bolt down', 0.9]], PUMP: Cue[] = [[0.16, 'pump back', 1.35], [0.52, 'pump forward', 1.35]], DRAW: Cue[] = [[0.02, 'draw', 0.8]], PIN: Cue[] = [[0.2, 'pin', 0.9]], NONE: Cue[] = [];
const HEALS: Record<string, Cue[]> = { bandage: [[0.04, 'wrap', 1], [0.22, 'wrap', 1], [0.4, 'wrap', 1], [0.58, 'wrap', 1], [0.76, 'wrap', 1]], medkit: [[0.03, 'zip', 1], [0.16, 'pick', 0.7], [0.3, 'wrap', 1], [0.44, 'wrap', 1], [0.58, 'wrap', 1], [0.72, 'wrap', 1], [0.86, 'zip', 0.9]], drink: [[0.12, 'pop', 1], [0.34, 'gulp', 1], [0.48, 'gulp', 1], [0.62, 'gulp', 1], [0.76, 'gulp', 1]], syringe: [[0.08, 'zip', 0.6], [0.36, 'jab', 1], [0.8, 'cloth', 0.8]] };
const NOTED = new Set(['mag out', 'mag in', 'back', 'forward', 'dry', 'draw']);   // made for light and for heavy weapons

export class Listener {
  private e: Engine; private P = plain(); private n: Noise = { kind: 'other', range: 0, who: -1, x: 0, y: 0, z: 0 }; private hit: RayHit = { t: 0, x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0, surface: 'grass', what: 'ground' }; private o = v3(); private d = v3(); private at = v3(); private SEE = { sight: true };
  /** ears, and the way they face */ x = 0; y = 0; z = 0; private fx = 0; private fz = -1; private world: World | null = null; /** 0 under the sky .. 1 in a room */ inside = 0; private roof = 0; private near = 0; private deaf = 0; private look = 0; private scan = 0; private hits = 0; private was = new Float32Array(MAX); private kind: string[] = Array(MAX).fill('none'); private woods = new Uint16Array(0); private side = 0; private air = 0; private bird = 3; private soon = -1; private stroke = 0;
  private L: Record<string, Loop>; private sea = 0; private river = 0; private wood = 0;
  constructor(e: Engine) { this.e = e; const l = (n: string, p = false) => new Loop(e, 'loop ' + n, p); this.L = { wind: l('wind'), leaves: l('leaves'), crickets: l('crickets'), sea: l('sea'), river: l('river'), rush: l('rush'), flap: l('flap'), circle: l('circle'), cabin: l('props'), plane: l('props', true), car: l('engine'), car1: l('engine', true), car2: l('engine', true), skid: l('skid') }; }
  reset(_m: MatchState) { this.e.hush(); this.was.fill(0); this.kind.fill('none'); this.deaf = 0; this.look = 0; this.scan = 0; this.sea = this.river = this.wood = 0; this.soon = -1; }

  /** a wall between the ears and a point? Trunks, bushes and fences do not count */
  private walled(x: number, y: number, z: number): boolean {
    const w = this.world!, o = this.o, d = this.d; o.x = this.x; o.y = this.y; o.z = this.z; d.x = x - o.x; d.y = y - o.y; d.z = z - o.z; let left = Math.hypot(d.x, d.y, d.z) - 0.35; if (left < 0.6) return false; const k = 1 / (left + 0.35); d.x *= k; d.y *= k; d.z *= k;
    for (let i = 0; i < 4; i++) { if (!w.raycast(o, d, left, this.hit, this.SEE)) return false; if (this.hit.what !== 'tree') return true; const s = this.hit.t + 1.2; if ((left -= s) <= 0) return false; o.x += d.x * s; o.y += d.y * s; o.z += d.z * s; } return false;
  }
  private roofed(x: number, y: number, z: number) { const o = this.o, d = this.d; o.x = x; o.y = y; o.z = z; d.x = 0; d.y = 1; d.z = 0; return this.world!.raycast(o, d, 9, this.hit, this.SEE) && this.hit.what === 'box'; }
  /** fresh settings for something at a place. false: too far away to be heard */
  private place(x: number, y: number, z: number, range: number, gain: number, walls = true, loud = false): boolean {
    const p = this.P, dx = x - this.x, dy = y - this.y, dz = z - this.z, d = this.near = Math.sqrt(dx * dx + dy * dy + dz * dz), g = (loud ? fadeLoud : fade)(d / range); if (g <= 0) return false; const back = d < 0.6 ? 0 : clamp(-(dx * this.fx + dz * this.fz) / d, 0, 1), block = walls && d < ROUND.to && this.walled(x, y, z) ? 1 - clamp((d - ROUND.from) / (ROUND.to - ROUND.from), 0, 1) : 0;
    p.at = this.at; this.at.x = x; this.at.y = y; this.at.z = z; p.low = airLow(d); if (back > 0) p.low = Math.min(p.low, 18000 + (BEHIND.low - 18000) * Math.sqrt(back)); p.gain = gain * g * (1 - (1 - BEHIND.gain) * back); if (block) { p.gain *= 1 - (1 - WALL.gain) * block; const w = WALL.low + 500 / (1 + d * 0.1); if (w < p.low) p.low *= Math.pow(w / p.low, block); } p.far = null; p.mix = 0; p.rate = 0.96 + Math.random() * 0.08; p.wait = d > 14 ? d / SOUND_SPEED : 0; p.skip = p.cut = 0; p.worth = p.gain; p.room = this.inside * 0.5; p.open = (1 - this.inside) * 0.16; return true;
  }
  /** fresh settings for something the player does or feels */
  private self(gain: number) { const p = this.P; p.at = null; p.gain = gain; p.low = 20000; p.far = null; p.mix = 0; p.rate = 0.97 + Math.random() * 0.06; p.wait = p.skip = p.cut = 0; p.worth = gain + 0.15; p.room = this.inside * 0.45; p.open = (1 - this.inside) * 0.1; return p; }
  /** a sound by someone: in the head if it is the player's own, else where they are */
  private by(name: string, who: number, me: Pawn | null, x: number, y: number, z: number, range: number, gain: number, own: number, rate = 1) { if (me && who === me.id) { this.self(own).rate *= rate; this.e.play(name, this.P); } else if (this.place(x, y, z, range, gain)) { this.P.rate *= rate; this.e.play(name, this.P); } }

  private event(e: SimEvent, f: Frame) {
    const me = f.me, E = this.e, n = this.n, P = this.P;
    switch (e.k) {
      case 'shot': {
        const l = levelOf(e.weapon), name = (e.quiet ? 'quiet ' : 'near ') + e.weapon; if (me && e.who === me.id) {
          const p = this.self(l * LEVEL.own * (e.quiet ? LEVEL.quiet * 1.3 : 1)); p.rate = 0.975 + Math.random() * 0.05; p.gain *= 0.94 + Math.random() * 0.12; p.room = this.inside * (e.quiet ? 0.4 : 0.75); p.open = (1 - this.inside) * (e.quiet ? 0.12 : 0.42); p.worth = 2; E.play(name, p);
          const cls = WEAPON_INFO[e.weapon].cls; if (cls !== 'sniper' && e.weapon !== 'bulldog' && e.weapon !== 'marsh') { const s = f.world.surface(me.pos.x, me.pos.z); if (this.inside > 0.5 || s === 'road' || s === 'concrete' || s === 'rock' || s === 'wood') { const q = this.self(LEVEL.brass * (0.7 + Math.random() * 0.6)); q.wait = 0.42 + Math.random() * 0.25; q.worth = 0.02; E.play(cls === 'shotgun' ? 'shell case' : 'case', q); } } return; }
        noiseOf(e, n); if (!this.place(e.x, e.y, e.z, n.range, l * (e.quiet ? LEVEL.quiet : LEVEL.shot), true, true)) return; const d = this.near, mix = e.quiet ? 0 : farness(d); if (mix > 0) { P.far = 'far ' + e.weapon; P.mix = mix; } P.rate = 0.97 + Math.random() * 0.06; P.gain *= 0.92 + Math.random() * 0.16; P.open = (1 - this.inside) * (0.2 + 0.4 * mix); P.room = this.inside * 0.4 + (d < 40 && this.roofed(e.x, e.y, e.z) ? 0.45 : 0); P.worth = P.gain * 1.6 + 0.02; E.play(name, P); return; }
      case 'boom': { if (!this.place(e.x, e.y + 0.3, e.z, RANGE.boom, LEVEL.blast, true, true)) return; const d = this.near; P.far = 'far blast'; P.mix = smooth(30, 180, d); P.open = (1 - this.inside) * 0.5; P.worth = 3; E.play('blast', P); if (d < DEAF.near && me && me.state !== 'dead') { const k = 1 - d / DEAF.near; this.deaf = Math.max(this.deaf, k); const q = this.self(0.1 * k); q.wait = 0.12; q.room = q.open = 0; q.worth = 1; E.play('ringing', q); } return; }
      case 'smoke': if (this.place(e.x, e.y, e.z, RANGE.smoke, LEVEL.hiss)) E.play('hiss', P); return;
      case 'bounce': if (this.place(e.x, e.y, e.z, RANGE.bounce, LEVEL.bounce)) E.play('bounce', P); return;
      case 'step': { const name = 'step ' + e.surface, swim = me?.id === e.who ? me.state === 'swim' : f.match.pawns[e.who]?.state === 'swim', quiet = 0.45 + 0.55 * e.loud; this.by(swim ? 'stroke' : name, e.who, me, e.x, e.y + 0.1, e.z, Math.max(3, RANGE.step * e.loud), LEVEL.step * quiet, LEVEL.ownStep * (0.35 + 0.65 * e.loud), 0.94 + Math.random() * 0.12); if (e.loud > 0.7 && Math.random() < 0.5) this.by('cloth', e.who, me, e.x, e.y + 1, e.z, 14, 0.09, 0.035); return; }
      case 'impact': { if (this.hits++ > 5) return; const hard = e.surface === 'metal' || e.surface === 'rock' || e.surface === 'concrete'; if (!this.place(e.x, e.y, e.z, 75, LEVEL.impact, false)) return; P.worth *= 0.5; const close = this.near < 40; E.play(HIT[e.surface], P); if (hard && close && Math.random() < 0.22 && this.place(e.x, e.y, e.z, 60, LEVEL.zing, false)) { P.wait += 0.02; P.worth *= 0.4; P.rate = 0.85 + Math.random() * 0.4; E.play('zing', P); } return; }
      case 'hit': {
        if (me && e.who === me.id) { E.play('hurt', this.self(LEVEL.hurt * clamp(0.5 + e.amount / 60, 0.5, 1))); if (e.armour) E.play(e.broke ? 'armour gone' : 'armour', this.self(LEVEL.armour)); return; }
        if (me && e.by === me.id) { const p = this.self(LEVEL.mark); p.rate = 1; p.room = p.open = 0; p.worth = 1.5; E.play(e.part === 'head' ? 'mark head' : e.armour ? 'mark armour' : 'mark', p); if (e.broke) { const q = this.self(LEVEL.mark * 1.5); q.rate = 1; E.play('armour gone', q); } }
        if (this.place(e.x, e.y, e.z, 50, e.armour ? LEVEL.armour : LEVEL.flesh)) E.play(e.armour ? 'armour' : 'flesh', P); return; }
      case 'out': if (me && e.by === me.id && e.who !== me.id) { const p = this.self(LEVEL.markOut); p.rate = 1; p.wait = 0.05; p.worth = 1.6; p.room = p.open = 0; E.play('mark out', p); } return;
      case 'melee': if (e.on === 'air') return; this.by(e.on === 'person' ? 'blow' : 'knock', e.who, me, e.x, e.y, e.z, RANGE.melee, LEVEL.blow, LEVEL.blow * 0.75); if (e.on === 'wall') this.by(HIT[e.surface], e.who, me, e.x, e.y, e.z, RANGE.melee, 0.3, 0.22, 0.8); return;
      case 'swing': this.by('swing', e.who, me, e.x, e.y + 1.2, e.z, 12, LEVEL.move, LEVEL.ownMove * 1.2); return;
      case 'roll': this.by('roll', e.who, me, e.x, e.y + 0.2, e.z, RANGE.roll, LEVEL.move, LEVEL.ownMove); return; case 'vault': this.by('vault', e.who, me, e.x, e.y + 0.8, e.z, RANGE.vault, LEVEL.move, LEVEL.ownMove); return; case 'jump': this.by('jump', e.who, me, e.x, e.y + 0.3, e.z, 12, LEVEL.move * 0.7, LEVEL.ownMove * 0.7); return;
      case 'land': this.by('land', e.who, me, e.x, e.y + 0.1, e.z, RANGE.land, LEVEL.land, LEVEL.land * 0.5); this.by('step ' + f.world.surface(e.x, e.z), e.who, me, e.x, e.y + 0.1, e.z, RANGE.land, 0.4, 0.16); return;
      case 'splash': this.by('splash', e.who, me, e.x, e.y, e.z, RANGE.splash, LEVEL.splash, LEVEL.splash * 0.7); return;
      case 'chute': this.by('chute', e.who, me, e.x, e.y + 3, e.z, 160, LEVEL.chute, LEVEL.chute); return; case 'exitPlane': if (me && e.who === me.id) E.play('chute', this.self(0.16)); return;
      case 'dry': case 'draw': { const a = f.match.pawns[e.who]; if (e.k === 'dry' && a) this.hands('dry', a, 1, me); return; }
      case 'throw': this.by('throw', e.who, me, e.x, e.y + 1.5, e.z, 14, LEVEL.move, LEVEL.ownMove); return; case 'torch': this.by('torch', e.who, me, e.x, e.y + 1.3, e.z, 8, 0.2, 0.16); return; case 'healed': if (me && e.who === me.id) { const p = this.self(LEVEL.signal); p.rate = 1; E.play('better', p); } return;
      case 'pickup': { const k = kindOf(e.item); this.by(k === 'weapon' ? 'pick gun' : k === 'ammo' ? 'pick ammo' : k === 'gear' ? 'zip' : 'pick', e.who, me, e.x, e.y + 0.6, e.z, 12, LEVEL.pick, LEVEL.ownPick); return; }
      case 'door': if (this.place(e.x, e.y + 1.1, e.z, RANGE.door, LEVEL.door)) E.play(e.open ? 'door open' : 'door shut', P); return;
      case 'zone': { if (e.phase === 'done' || e.phase === 'idle') return; const p = this.self(LEVEL.signal); p.rate = 1; p.room = p.open = 0; p.worth = 1.5; E.play(e.phase === 'shrink' ? 'zone' : 'zone soon', p); return; }
      case 'supply': { if (e.what === 'landed') { const y = f.world.floor(e.x, 400, e.z, 0); if (this.place(e.x, y, e.z, RANGE.supply, 0.9)) E.play('land', P); } else if (e.what === 'opened') { const y = f.world.floor(e.x, 400, e.z, 0); if (this.place(e.x, y + 0.6, e.z, 20, 0.5)) E.play('door open', P); } return; }
      case 'vehicle': if (e.what === 'crash' || e.what === 'wreck') { noiseOf(e, n); if (this.place(e.x, e.y + 0.5, e.z, Math.max(20, n.range), LEVEL.crash * (e.what === 'wreck' ? 1.4 : clamp(0.3 + e.power * 0.7, 0.3, 1)), true, true)) { P.worth = 1; if (e.what === 'wreck') { P.far = 'far blast'; P.mix = smooth(30, 180, this.near); } E.play(e.what === 'wreck' ? 'blast' : 'crash', P); } } else this.by('door shut', e.who, me, e.x, e.y + 0.8, e.z, 25, 0.4, 0.24, 1.25); return;
    }
  }
  /** a sound of a weapon being handled */
  private hands(name: string, a: Pawn, gain: number, me: Pawn | null, id: WeaponId | undefined = weaponOf(a)?.id) {
    let rate = 1; if (NOTED.has(name)) { const cls = id ? WEAPON_INFO[id].cls : 'pistol', light = cls === 'pistol' || cls === 'smg'; if (id) rate = clamp(GUN[id].steel[0] / (light ? 3000 : 1900), 0.78, 1.3); name += light ? ' light' : ' heavy'; } this.by(name, a.id, me, a.pos.x, a.pos.y + 1.2, a.pos.z, RANGE.reload, LEVEL.hands * gain, LEVEL.ownHands * gain, rate);
  }
  private busy(f: Frame) {
    const l = f.match.pawns, me = f.me; for (let i = 0; i < l.length && i < MAX; i++) {
      const a = l[i], b = a.busy, t = b.k === 'none' ? 0 : b.t / Math.max(0.05, b.total); let from = this.was[i]; if (b.k !== this.kind[i] || t < from) { from = -1; this.kind[i] = b.k; } this.was[i] = t; if (b.k === 'none' || b.k === 'melee') continue; const dx = a.pos.x - this.x, dz = a.pos.z - this.z; if (dx * dx + dz * dz > 260) continue; const w = weaponOf(a)?.id;
      const cues = b.k === 'reload' ? (w === 'bulldog' ? CYLINDER : w && WEAPON_STATS[w].single ? SHELL : MAG) : b.k === 'bolt' ? (w && WEAPON_STATS[w].action === 'pump' ? PUMP : BOLT) : b.k === 'draw' ? DRAW : b.k === 'throw' ? PIN : b.k === 'heal' ? HEALS[b.id ?? ''] ?? NONE : NONE; for (let k = 0; k < cues.length; k++) { const c = cues[k]; if (c[0] > from && c[0] <= t) this.hands(c[1], a, c[2] * (b.k === 'heal' ? LEVEL.heal / LEVEL.ownHands : 1), me, w); }
    }
  }
  /** Bullets that go by close to the head: a snap when they are faster than sound, else a hum. It comes from the side it passes on, before the shot itself is heard. */
  private bullets(f: Frame) {
    const l = f.match.bullets, me = f.me, dt = f.dt * 1.05 + 0.0005; if (!me || me.state === 'dead') return; for (let i = 0; i < l.length; i++) {
      const b = l[i]; if (b.owner === me.id) continue; const v2 = b.vx * b.vx + b.vy * b.vy + b.vz * b.vz, rx = b.x - this.x, ry = b.y - this.y, rz = b.z - this.z, t = -(rx * b.vx + ry * b.vy + rz * b.vz) / v2; if (t > 0 || t < -dt || -t > b.t) continue; const x = rx + b.vx * t, y = ry + b.vy * t, z = rz + b.vz * t, miss = Math.sqrt(x * x + y * y + z * z), v = Math.sqrt(v2), fast = v > SOUND_SPEED + 15; if (miss > (fast ? 14 : 6)) continue;
      const k = 1 - miss / (fast ? 16 : 7), q = miss < 0.4 ? 0.4 / (miss + 0.01) : 1; if (!this.place(this.x + x * q, this.y + y * q, this.z + z * q, 60, (fast ? LEVEL.snap : LEVEL.whizz) * k * k, false)) continue; const p = this.P; p.low = 20000; p.gain = (fast ? LEVEL.snap : LEVEL.whizz) * k * k; p.wait = miss / SOUND_SPEED; p.worth = p.gain * 1.5; p.rate = 0.9 + Math.random() * 0.2; p.open = 0.1; this.e.play(fast ? 'snap' : 'whizz', p); if (fast && miss < 4) { p.gain = LEVEL.whizz * 0.5 * k; this.e.play('whizz', p); }
    }
  }
  /** What is around: a roof, water, woods. A few looks a second. */
  private around(f: Frame) {
    const w = f.world, x = this.x, z = this.z; if (this.world !== w) { this.world = w; const n = this.side = Math.ceil(2048 / CELL); this.woods = new Uint16Array(n * n); for (const t of w.trees) { const i = Math.floor((t.x + 1024) / CELL), j = Math.floor((t.z + 1024) / CELL); if (i >= 0 && j >= 0 && i < n && j < n) this.woods[j * n + i]++; } }
    if ((this.look -= f.dt) <= 0) { this.look = 0.2; this.roof = this.roofed(x, this.y, z) ? 1 : 0; } this.inside += (this.roof - this.inside) * Math.min(1, f.dt * 7); if ((this.scan -= f.dt) > 0) return; this.scan = 0.6; let sea = 0, river = 0;
    for (let r = 0; r < 3; r++) { const R = [10, 35, 85][r]; for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4 + r * 0.4, px = x + Math.cos(a) * R, pz = z + Math.sin(a) * R, l = w.waterLevel(px, pz); if (l > -99 && l > w.ground(px, pz)) { const g = [1, 0.6, 0.25][r] / 3; if (l < 0.3) sea += g; else river += g; } } } const h = clamp(1 - (this.y - w.ground(x, z)) / 90, 0, 1); this.sea = Math.min(1, sea) * h; this.river = Math.min(1, river) * h;
    const n = this.side, i = Math.floor((x + 1024) / CELL), j = Math.floor((z + 1024) / CELL); let c = 0; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (i + a >= 0 && j + b >= 0 && i + a < n && j + b < n) c += this.woods[(j + b) * n + i + a] * (a || b ? 0.5 : 1); this.wood = Math.min(1, c / 160) * h; this.air = this.y - w.ground(x, z);
  }
  private ambience(f: Frame) {
    const l = this.L, m = f.match, me = f.me, dt = f.dt, out = 1 - 0.68 * this.inside, low = 16000 - 14700 * this.inside, night = m.night, st = me?.state, aloft = st === 'plane' || st === 'freefall' || st === 'chute', g = aloft ? 0 : out, gust = 0.3 + 1.15 * gustAt(this.x, this.z);
    l.wind.set(aloft ? 0 : LEVEL.wind * out * gust * (1 + clamp(this.y / 90, 0, 1)), dt, 1, low, 0.5); l.leaves.set(LEVEL.leaves * g * this.wood * gust, dt, 1, low, 0.6); l.crickets.set(LEVEL.crickets * g * smooth(0.45, 0.9, night) * (1 - this.sea * 0.7), dt, 1, low, 0.8); l.sea.set(LEVEL.sea * g * this.sea, dt, 1, low * 0.4, 0.7); l.river.set(LEVEL.river * g * this.river, dt, 1, low, 0.7);
    const v = me ? Math.hypot(me.vel.x, me.vel.y, me.vel.z) : 0, carried = st === 'vehicle' ? clamp(v / 40, 0, 0.3) : 0; l.rush.set(st === 'freefall' ? LEVEL.rush * clamp(v / 60, 0.15, 1.1) : st === 'chute' ? LEVEL.rush * 0.2 : st === 'plane' ? LEVEL.rush * 0.32 * m.plane.ramp : LEVEL.rush * carried, dt, st === 'freefall' ? 0.75 + v / 160 : 0.8, 16000, 0.2); l.flap.set(st === 'chute' ? LEVEL.flap * (0.6 + v / 25) : 0, dt, 0.85 + v * 0.015, 16000, 0.2);
    // birds by day, an owl at night, gulls by the sea
    if (!aloft && (this.bird -= dt) <= 0 && this.world) { this.bird = 1.6 + Math.random() * 6 + night * 9; const a = Math.random() * 6.28, r = 14 + Math.random() * 34, name = night > 0.6 ? 'owl' : this.sea > 0.3 ? 'gull' : 'bird'; if ((this.wood > 0.05 || name !== 'bird') && (night < 0.35 || night > 0.6) && this.place(this.x + Math.cos(a) * r, this.y + 5, this.z + Math.sin(a) * r, 110, LEVEL.birds * out * 4, false)) { this.P.worth = 0.01; this.P.open = 0.3; this.P.low = Math.min(this.P.low, low); this.e.play(name, this.P); } }
    // the circle
    const zn = m.zone, off = me && zn.phase !== 'idle' ? Math.hypot(this.x - zn.x, this.z - zn.z) - zn.r : -999; l.circle.set(aloft || off < -45 ? 0 : LEVEL.circle * (off > 0 ? 1 : (1 + off / 45) ** 2 * 0.8), dt, off > 0 ? 1 : 0.92, 9000, 0.3); if (zn.phase === 'wait' && zn.left < 10 && this.soon !== zn.stage) { this.soon = zn.stage; const p = this.self(LEVEL.signal * 0.8); p.rate = 1; p.room = p.open = 0; this.e.play('zone soon', p); }
    // the AC-130, from within and from the ground
    const a = m.plane, board = a.active && st === 'plane'; l.cabin.set(board ? LEVEL.planeIn : 0, dt, 1, 900 + 5000 * a.ramp, 0.4); if (a.active && !board) { const dx = a.pos.x - this.x, dy = a.pos.y - this.y, dz = a.pos.z - this.z, d = Math.hypot(dx, dy, dz), vx = -Math.sin(a.yaw) * 62, vz = -Math.cos(a.yaw) * 62, close = -(vx * dx + vz * dz) / (d || 1); this.at.x = a.pos.x; this.at.y = a.pos.y; this.at.z = a.pos.z; l.plane.set(LEVEL.planeOut * fade(d / 2200) * (1 - 0.5 * this.inside), dt, SOUND_SPEED / (SOUND_SPEED - clamp(close, -80, 80)), Math.min(low, airLow(d * 0.5)), 0.15, this.at); } else l.plane.set(0, dt);
    // engines: the one you sit in, and the two nearest others
    let c1 = -1, c2 = -1, d1 = 190, d2 = 190, own = -1; for (let i = 0; i < m.vehicles.length; i++) { const c = m.vehicles[i]; if (c.driver < 0 || c.health <= 0) continue; if (me && c.driver === me.id) { own = i; continue; } const d = Math.hypot(c.pos.x - this.x, c.pos.y - this.y, c.pos.z - this.z); if (d < d1) { c2 = c1; d2 = d1; c1 = i; d1 = d; } else if (d < d2) { c2 = i; d2 = d; } }
    const car = (l: Loop, i: number, d: number) => { if (i < 0) return l.set(0, dt); const c = m.vehicles[i], r = clamp(c.rpm > 1 ? c.rpm / 6000 : c.rpm, 0, 1.2); this.at.x = c.pos.x; this.at.y = c.pos.y + 0.6; this.at.z = c.pos.z; l.set(LEVEL.engine * (0.4 + 0.4 * r + 0.25 * c.throttle) * (d < 0 ? 0.7 : fade(d / 190)), dt, 0.45 + r * 1.35, d < 0 ? 2600 + 2500 * r : Math.min(low, airLow(d)), 0.07, d < 0 ? undefined : this.at); }; car(l.car, own, -1); car(l.car1, c1, d1); car(l.car2, c2, d2); l.skid.set(own >= 0 ? clamp(m.vehicles[own].skid, 0, 1) * 0.2 : 0, dt, 0.9, 9000, 0.05);
  }

  update(f: Frame) {
    const me = f.me, c = f.stage.camera.matrixWorld.elements, a = f.alpha; if (me) { this.x = me.prev.x + (me.pos.x - me.prev.x) * a; this.y = me.prev.y + (me.pos.y - me.prev.y) * a + (me.stance === 'prone' || me.state === 'swim' ? 0.4 : me.stance === 'crouch' ? 1.1 : 1.6); this.z = me.prev.z + (me.pos.z - me.prev.z) * a; } else { this.x = f.eye.x; this.y = f.eye.y; this.z = f.eye.z; }
    this.fx = -c[8]; this.fz = -c[10]; const h = Math.hypot(this.fx, this.fz) || 1; this.fx /= h; this.fz /= h; this.e.ears(this.x, this.y, this.z, -c[8], -c[9], -c[10], c[4], c[5], c[6]); this.around(f); this.hits = 0; for (let i = 0; i < f.events.length; i++) this.event(f.events[i], f); this.busy(f); this.bullets(f); this.ambience(f);
    if (this.deaf > 0 || this.stroke) { this.deaf = Math.max(0, this.deaf - f.dt / DEAF.long); this.stroke = this.deaf > 0 ? 1 : 0; const k = Math.min(1, this.deaf * 1.6); this.e.dull.frequency.setTargetAtTime(20000 * Math.pow(DEAF.low / 20000, k), this.e.ctx.currentTime, 0.03); }
  }
}
