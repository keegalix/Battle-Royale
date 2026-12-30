// Plays sounds: voices with a place in the world, loops, rooms, and a mix that never clips. It knows nothing about the game. Works the same live and in an OfflineAudioContext, so tests hear what the player hears.
import type { Bank, Take } from './bank.ts';
import { ROOMS } from './bank.ts';
import { RATE } from './synth.ts';
/** voices with full direction (HRTF: front, back and height can be told on headphones), plain ones for what matters less, and a few extra so that one can fade while the next starts */
const FULL = 18, PLAIN = 20, MOST = 32, FADE = 0.005;
/** loudest that ever leaves the game, 0..1 */
export const CEILING = 0.94;
/** how much softer something at your side is in the far ear, on top of the HRTF. That alone hardly moves low sounds such as shots, and which side a shot comes from must be plain */
const SIDE = 0.62;

interface Voice { full: boolean; near: GainNode; far: GainNode; low: BiquadFilterNode; amp: GainNode; pan: PannerNode; toPan: GainNode; /** for the voices with full direction: the two ears apart */ ear: GainNode[]; flat: GainNode; room: GainNode; open: GainNode; a: AudioBufferSourceNode | null; b: AudioBufferSourceNode | null; from: number; until: number; worth: number; tag: number }
export interface Play {
  gain: number; /** 1 for as made, 2 an octave up */ rate: number; /** Hz above which nothing passes */ low: number;
  /** null: in the head of the player, everywhere alike */ at: { x: number; y: number; z: number } | null;
  /** how much comes back from the walls of a room, from the hills */ room: number; open: number;
  /** a second sound on the same voice, with its own share: the far version of a shot */ far: string | null; mix: number;
  /** seconds from now */ wait: number; /** how much it matters: when there are too many, the least goes */ worth: number; /** seconds to skip at the start */ skip: number; /** seconds after which it is faded out, 0 to the end */ cut: number;
}
export const plain = (): Play => ({ gain: 1, rate: 1, low: 20000, at: null, room: 0, open: 0, far: null, mix: 0, wait: 0, worth: 1, skip: 0, cut: 0 });

export class Engine {
  ctx: BaseAudioContext; bank: Bank; /** everything in the world */ world: GainNode; dull: BiquadFilterNode; ui: GainNode; master: GainNode; end: AudioNode; private rooms: ConvolverNode[] = []; private voices: Voice[] = []; private bufs = new Map<string, AudioBuffer[]>(); loops: Loop[] = []; played = 0; dropped = 0; private turn = 0;
  constructor(ctx: BaseAudioContext, bank: Bank) {
    this.ctx = ctx; this.bank = bank; const g = (v: number) => { const n = ctx.createGain(); n.gain.value = v; return n; };
    // world -> (dull after a blast) -> master -> limiter -> soft ceiling -> out. The limiter of the browser adds loudness by itself, which `back` takes away again
    this.world = g(1); this.ui = g(1); this.master = g(1); const d = this.dull = ctx.createBiquadFilter(); d.type = 'lowpass'; d.frequency.value = 20000; d.Q.value = 0.3; const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -9; lim.knee.value = 7; lim.ratio.value = 9; lim.attack.value = 0.0015; lim.release.value = 0.16; const back = g(0.62), top = ctx.createWaveShaper(), n = 2049, c = new Float32Array(n);
    for (let i = 0; i < n; i++) { const x = (i / (n - 1) * 2 - 1) * 2, a = Math.abs(x), k = 0.7; c[i] = Math.sign(x) * (a < k ? a : k + (CEILING - k) * Math.tanh((a - k) / (CEILING - k))); } top.curve = c; const half = g(0.5);
    this.world.connect(d).connect(this.master); this.ui.connect(this.master); this.master.connect(lim).connect(back).connect(half).connect(top); this.end = top; top.connect(ctx.destination);
    for (const [i, make] of [ROOMS.room, ROOMS.open].entries()) { const v = ctx.createConvolver(); v.normalize = true; v.buffer = this.exact(make()); const o = g(i ? 0.9 : 1.1); v.connect(o).connect(this.world); this.rooms.push(v); }
    for (let i = 0; i < FULL + PLAIN; i++) {
      const v: Voice = { full: i < FULL, near: g(1), far: g(0), low: ctx.createBiquadFilter(), amp: g(0), pan: ctx.createPanner(), toPan: g(0), ear: [], flat: g(0), room: g(0), open: g(0), a: null, b: null, from: 0, until: -1, worth: 0, tag: 0 }; v.low.type = 'lowpass'; v.low.Q.value = 0.4; v.pan.panningModel = v.full ? 'HRTF' : 'equalpower'; v.pan.distanceModel = 'linear'; v.pan.rolloffFactor = 0;
      v.near.connect(v.low); v.far.connect(v.low); v.low.connect(v.amp); v.amp.connect(v.toPan).connect(v.pan); if (v.full) { const sp = ctx.createChannelSplitter(2), me = ctx.createChannelMerger(2); v.pan.connect(sp); for (const s of [0, 1]) { const e = g(1); sp.connect(e, s); e.connect(me, 0, s); v.ear.push(e); } me.connect(this.world); } else v.pan.connect(this.world); v.amp.connect(v.flat).connect(this.world); v.amp.connect(v.room).connect(this.rooms[0]); v.amp.connect(v.open).connect(this.rooms[1]); this.voices.push(v);
    }
  }
  private buffer(t: Take) { const b = this.ctx.createBuffer(t.r ? 2 : 1, t.l.length, RATE); b.copyToChannel(t.l as Float32Array<ArrayBuffer>, 0); if (t.r) b.copyToChannel(t.r as Float32Array<ArrayBuffer>, 1); return b; }
  /** Rooms must come at the rate of the device, which differs between speakers and headphones; everything else is converted while it plays. */
  private exact(t: Take) { const rate = this.ctx.sampleRate, k = RATE / rate, n = Math.floor((t.l.length - 1) / k), b = this.ctx.createBuffer(2, n, rate); for (let s = 0; s < 2; s++) { const from = s ? t.r ?? t.l : t.l, to = b.getChannelData(s); for (let i = 0; i < n; i++) { const x = i * k, j = Math.floor(x), q = x - j; to[i] = from[j] * (1 - q) + from[j + 1] * q; } } return b; }
  /** one of the versions of a sound, never the same twice running */
  take(name: string): AudioBuffer { let l = this.bufs.get(name); if (!l) this.bufs.set(name, l = this.bank.get(name).map(t => this.buffer(t))); return l[l.length > 1 ? (this.turn = (this.turn * 5 + 3) % 8192) % l.length : 0]; }
  /** gets a few of the sounds ready for the graph, so that the first shot costs nothing */
  warm(names: readonly string[]) { for (const n of names) if (!this.bufs.has(n)) this.take(n); }
  get busy() { const t = this.ctx.currentTime; let n = 0; for (const v of this.voices) if (v.until > t) n++; return n; }

  play(name: string, p: Play): boolean {
    const c = this.ctx, now = c.currentTime, at = now + p.wait; if (p.gain < 0.0008) return false;
    let best: Voice | null = null, least: Voice | null = null, low = Infinity, on = 0; for (let i = 0; i < this.voices.length; i++) { const v = this.voices[i]; if (v.until <= now) { if (!best || (v.full === (p.at !== null && p.worth > 0.12) && best.full !== v.full)) best = v; } else if (v.worth > 0) { on++; const w = v.worth * Math.exp(-4.5 * Math.max(0, now - v.from)); if (w < low) { low = w; least = v; } } }
    if (on >= MOST || !best) { if (!least || low >= p.worth) { this.dropped++; return false; } this.stop(least, now); if (!best) { this.dropped++; return false; } }
    const v = best, a = v.a = c.createBufferSource(), buf = a.buffer = this.take(name); a.playbackRate.value = p.rate; a.connect(v.near); let long = (buf.duration - p.skip) / p.rate; a.start(at, p.skip); v.b = null; if (p.far && p.mix > 0) { const b = v.b = c.createBufferSource(); b.buffer = this.take(p.far); b.playbackRate.value = p.rate; b.connect(v.far); b.start(at); long = p.mix >= 1 ? b.buffer.duration / p.rate : Math.max(long, b.buffer.duration / p.rate); }
    if (p.cut > 0) long = Math.min(long, p.cut); v.from = at; v.until = at + long + 0.02; v.worth = p.worth; this.played++;
    // the voice was silent until now, so everything may jump
    const set = (q: AudioParam, x: number) => { q.cancelScheduledValues(0); q.setValueAtTime(x, now); }; set(v.near.gain, Math.cos(p.mix * Math.PI / 2)); set(v.far.gain, Math.sin(p.mix * Math.PI / 2)); set(v.low.frequency, Math.max(120, Math.min(RATE * 0.62, p.low))); set(v.amp.gain, p.gain); if (p.cut > 0) { v.amp.gain.setValueAtTime(p.gain, at + long - 0.03); v.amp.gain.linearRampToValueAtTime(0, at + long); a.stop(at + long + 0.01); v.b?.stop(at + long + 0.01); }
    set(v.toPan.gain, p.at ? 1 : 0); set(v.flat.gain, p.at ? 0 : 1); set(v.room.gain, p.room); set(v.open.gain, p.open); if (p.at) { v.pan.positionX.value = p.at.x; v.pan.positionY.value = p.at.y; v.pan.positionZ.value = p.at.z; if (v.full) this.side(v, p.at.x, p.at.y, p.at.z, 0); } return true;
  }
  private side(v: Voice, x: number, y: number, z: number, ease: number) { const r = this.r, dx = x - r[0], dy = y - r[1], dz = z - r[2], d = Math.sqrt(dx * dx + dy * dy + dz * dz), s = d < 0.05 ? 0 : (dx * r[3] + dy * r[4] + dz * r[5]) / d * Math.min(1, d / 1.5), now = this.ctx.currentTime; for (let i = 0; i < 2; i++) { const q = v.ear[i].gain, k = i ? -s : s, to = k > 0 ? 1 - SIDE * k : 1 - 0.12 * k; if (ease) q.setTargetAtTime(to, now, ease); else { q.cancelScheduledValues(0); q.setValueAtTime(to, now); } } }
  /** where the ears are, and which way is right */ private r = new Float32Array(6);
  /** fades a voice in a few thousandths of a second, so that it does not click */
  private stop(v: Voice, now: number) { v.worth = 0; const g = v.amp.gain; g.cancelScheduledValues(now); g.setTargetAtTime(0, now, FADE); const t = Math.max(now, v.from) + FADE * 7; v.a?.stop(t); v.b?.stop(t); v.until = t + 0.01; }
  hush() { const now = this.ctx.currentTime; for (const v of this.voices) if (v.until > now) this.stop(v, now); for (const l of this.loops) l.end(now); }
  /** Where the ears are, which way they look and what is up. */
  ears(x: number, y: number, z: number, fx: number, fy: number, fz: number, ux: number, uy: number, uz: number) {
    const r = this.r, now = this.ctx.currentTime; r[0] = x; r[1] = y; r[2] = z; r[3] = fy * uz - fz * uy; r[4] = fz * ux - fx * uz; r[5] = fx * uy - fy * ux; for (let i = 0; i < FULL; i++) { const v = this.voices[i]; if (v.until > now && v.toPan.gain.value > 0) this.side(v, v.pan.positionX.value, v.pan.positionY.value, v.pan.positionZ.value, 0.02); }
    const l = this.ctx.listener; if (l.positionX) { l.positionX.value = x; l.positionY.value = y; l.positionZ.value = z; l.forwardX.value = fx; l.forwardY.value = fy; l.forwardZ.value = fz; l.upX.value = ux; l.upY.value = uy; l.upZ.value = uz; } }
}

/** Something that goes on: wind, the sea, engines. All around (two copies at different places, one for each ear) or at a point. Costs nothing while it is silent. */
export class Loop {
  private e: Engine; private name: string; private src: AudioBufferSourceNode[] = []; private out: GainNode; private low: BiquadFilterNode; private pan: PannerNode | null = null; private sides: AudioNode[] = []; private idle = 0; level = 0;
  constructor(e: Engine, name: string, point = false) {
    this.e = e; this.name = name; const c = e.ctx; this.out = c.createGain(); this.out.gain.value = 0; this.low = c.createBiquadFilter(); this.low.type = 'lowpass'; this.low.frequency.value = 16000; this.low.Q.value = 0.3; this.low.connect(this.out); if (point) { const p = this.pan = c.createPanner(); p.panningModel = 'HRTF'; p.distanceModel = 'linear'; p.rolloffFactor = 0; this.out.connect(p).connect(e.world); this.sides.push(this.low); } else { this.out.connect(e.world); for (const s of [-0.8, 0.8]) { const q = c.createStereoPanner(); q.pan.value = s; q.connect(this.low); this.sides.push(q); } } e.loops.push(this);
  }
  /** Call every picture. gain 0 lets it fade and then stops it. ease: seconds to follow */
  set(gain: number, dt: number, rate = 1, low = 16000, ease = 0.12, at?: { x: number; y: number; z: number }) {
    const t = this.e.ctx.currentTime, on = gain > 0.0008; this.level = gain; if (!on) { if (!this.src.length) return; this.out.gain.setTargetAtTime(0, t, ease); if ((this.idle += dt) > ease * 8 + 0.3) this.end(t); return; } this.idle = 0;
    if (!this.src.length) { const b = this.e.take(this.name); this.sides.forEach((s, i) => { const a = this.e.ctx.createBufferSource(); a.buffer = b; a.loop = true; a.playbackRate.value = rate * (i ? 1.013 : 1); a.connect(s); a.start(t, b.duration * (i ? 0.47 : 0.05)); this.src.push(a); }); }
    this.out.gain.setTargetAtTime(gain, t, ease); this.low.frequency.setTargetAtTime(Math.min(RATE * 0.62, low), t, ease); for (let i = 0; i < this.src.length; i++) this.src[i].playbackRate.setTargetAtTime(rate * (i ? 1.013 : 1), t, 0.06); if (at && this.pan) { this.pan.positionX.value = at.x; this.pan.positionY.value = at.y; this.pan.positionZ.value = at.z; }
  }
  end(now: number) { if (!this.src.length) return; this.out.gain.cancelScheduledValues(now); this.out.gain.setTargetAtTime(0, now, 0.03); for (const s of this.src) s.stop(now + 0.25); this.src = []; this.idle = 0; this.level = 0; }
}
