// All sound. Everything is made here, number by number: no files, no network. bank.ts and guns.ts say how each thing sounds, mix.ts how loud, engine.ts plays, game.ts decides.
import type { Frame, GameAudio, Settings } from '../shared/view.ts';
import { Bank, NAMES } from './bank.ts';
import { Engine, plain } from './engine.ts';
import { Listener } from './game.ts';
import { LEVEL } from './mix.ts';
declare const __DEV__: boolean;

const SILENT: GameAudio = { resume() {}, reset() {}, update() {}, ui() {}, volume() {} };
/** Sound must never stop the game: whatever goes wrong in here is told once, and the game goes on in silence. */
export function createAudio(s: Settings): GameAudio {
  let a = SILENT; const fail = (e: unknown) => { if (a !== SILENT) console.error('sound is off:', e); a = SILENT; };
  const safe = <T extends unknown[]>(run: (...x: T) => void) => (...x: T) => { try { run(...x); } catch (e) { fail(e); } };
  try { a = create(s, fail); } catch (e) { a = create0(e); }
  return { resume: safe(() => a.resume()), reset: safe((m: Parameters<NonNullable<GameAudio['reset']>>[0]) => a.reset?.(m)), update: safe((f: Frame) => a.update(f)), ui: safe((k: Parameters<GameAudio['ui']>[0]) => a.ui(k)), volume: safe((v: number) => a.volume(v)) };
}
const create0 = (e: unknown) => { console.error('sound is off:', e); return SILENT; };
function create(s: Settings, fail: (e: unknown) => void): GameAudio {
  const A = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext, bank = new Bank(() => performance.now()), loud = (v: number) => { const k = Math.min(1, Math.max(0, v)); return k * k * 1.35; }; let ctx: AudioContext | null = null, e: Engine | null = null, ears: Listener | null = null, vol = s.volume, seen = 0, open = false, wasUi = 0, warm: string[] = [], cost = 0;
  // made in small pieces between the steps of loading, so that the bar keeps moving
  const work = () => { try { if (!bank.some(12)) { setTimeout(work, 0); return; } } catch (x) { fail(x); return; } if (__DEV__) console.debug(`sounds: ${bank.made.size} in ${bank.work.toFixed(2)} s, ${(bank.bytes / 1e6).toFixed(0)} MB`); }; setTimeout(work, 0);
  /** The device is only opened when there is something to play. A press on a controller counts for the desktop version, and in a browser the next key or click opens it */
  function start() { if (!A) return null; if (!e) { try { ctx = new A({ latencyHint: 'interactive' }); } catch { return null; } e = new Engine(ctx, bank); e.master.gain.value = loud(vol); e.world.gain.value = 0; ears = new Listener(e); warm = NAMES.filter(n => !n.startsWith('loop') && n !== 'win' && n !== 'lose'); } if (ctx!.state === 'suspended') ctx!.resume().catch(() => {}); return e; }
  for (const k of ['pointerdown', 'keydown'] as const) addEventListener(k, () => { if (ctx?.state === 'suspended') ctx.resume().catch(() => {}); }, { capture: true, passive: true });
  // when the match is left or the window is hidden nobody calls update any more: then everything in the world falls silent
  setInterval(() => { try { if (e && open && performance.now() - seen > 250) { open = false; e.world.gain.cancelScheduledValues(ctx!.currentTime); e.world.gain.setTargetAtTime(0, ctx!.currentTime, 0.04); e.hush(); } } catch (x) { fail(x); } }, 120);
  const api: GameAudio = {
    resume() { start(); },
    reset(m) { start(); ears?.reset(m); },
    update(f: Frame) {
      const g = start(); if (!g || !ears) return; const t0 = performance.now(), run = f.dt > 0; seen = t0; if (warm.length && bank.ready) g.warm(warm.splice(0, 3));
      if (run !== open) { open = run; const t = ctx!.currentTime; g.world.gain.cancelScheduledValues(t); g.world.gain.setTargetAtTime(run ? 1 : 0, t, run ? 0.06 : 0.025); if (!run) g.hush(); } if (run && ctx!.state === 'running') ears.update(f); cost += (performance.now() - t0 - cost) * 0.05;
    },
    ui(k) { const g = start(); if (!g) return; const t = performance.now(); if (k === 'move' && t - wasUi < 45) return; wasUi = t; sound(g, k === 'win' || k === 'lose' ? k : 'ui ' + k, k === 'win' || k === 'lose' ? LEVEL.end : LEVEL.ui); },
    volume(v) { vol = v; if (e && ctx) e.master.gain.setTargetAtTime(loud(v), ctx.currentTime, 0.03); },
  };
  /** straight to the ears, also while the world is silent */
  function sound(g: Engine, name: string, gain: number) { const c = g.ctx, a = c.createBufferSource(), v = c.createGain(); a.buffer = g.take(name); v.gain.value = gain; a.connect(v).connect(g.ui); a.start(); }
  if (__DEV__) (window as unknown as Record<string, unknown>).brAudio = { bank, Bank, Engine, Listener, NAMES, plain, api, get engine() { return e; }, get ears() { return ears; }, get ctx() { return ctx; }, get cost() { return cost; } };
  return api;
}
