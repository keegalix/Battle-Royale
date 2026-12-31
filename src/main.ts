// Boot, game loop, and the switch between menus and matches. Orchestrator only.
import * as THREE from 'three';
import { TICK } from './shared/constants.ts';
import { OUTFITS } from './shared/outfits.ts';
import { holes, loose } from '../dev/holes.ts';
import { FIXED } from './shared/daynight.js';
import { createWorld } from './world/index.ts';
import { Match } from './sim/match.ts';
import { createBrain } from './ai/brain.ts';
import { createStage } from './render/stage.ts';
import { PARTS } from './render/index.ts';
import { createCameraRig } from './render/cameras.ts';
import { createInput } from './input/index.ts';
import { findPrompts } from './input/interact.ts';
import { loadSettings, saveSettings } from './input/settings.ts';
import { createUi } from './ui/index.ts';
import { createAudio } from './audio/index.ts';
import type { Brain, MatchOptions, Pawn } from './shared/types.ts';
import type { Frame, GameUi, Layer, Prompt, UiHost } from './shared/view.ts';

declare const __DEV__: boolean;
const canvas = document.getElementById('view') as HTMLCanvasElement, root = document.getElementById('ui')!;
const settings = loadSettings(), stage = createStage(canvas), input = createInput(canvas, settings), audio = createAudio(settings);
let world: ReturnType<typeof createWorld>, rig: ReturnType<typeof createCameraRig>, ui: GameUi, match: Match | null = null, layers: Layer[] = [];
let acc = 0, last = 0, clock = 0, paused = false, watching = -1, speed = 1, freeCam: null | ((cam: THREE.PerspectiveCamera, dt: number) => void) = null, auto: Brain | null = null;
/** the view the player wants. The rig may be at the eye for a moment without it, when looking through a scope */ let view = false;
const setView = (first: boolean) => { if (first !== view) rig.firstPerson = view = first; };
const prompts: Prompt[] = [], focus = new THREE.Vector3(), times = { sim: 0, draw: 0, frame: [] as number[], keep: false };

function options(over: Partial<MatchOptions> = {}): MatchOptions {
  const t = settings.time, fixed = (FIXED as Record<string, number>)[t];
  return { seed: Math.floor(Math.random() * 2 ** 31), difficulty: settings.difficulty, hour: fixed ?? null, cycle: fixed === undefined, dayMinutes: settings.dayMinutes, start: 'plane', outfit: OUTFITS.findIndex(o => o.id === settings.outfit), ...over };
}
function begin(over: Partial<MatchOptions> = {}) {
  world.resetDoors(); match = new Match(options(over), world, createBrain); acc = 0; paused = false; watching = -1; auto = null; rig.reset(); rig.firstPerson = view = settings.firstPerson;
  for (const l of layers) l.reset?.(match); audio.reset?.(match); audio.resume(); ui.show('game'); input.lock(true);
}
/** Whoever the camera follows: the player, or after they are out someone still playing. */
function followed(m: Match): Pawn | null {
  const p = m.pawns[m.player]; if (p && (p.state !== 'dead' || watching < 0)) return p;
  let w = m.pawns[watching]; if (!w || w.state === 'dead') { w = m.pawns.find(q => q.state !== 'dead' && q.id !== m.player) ?? m.pawns[m.winner]; if (w) watching = w.id; } return w ?? m.pawns[watching] ?? null;
}
const host: UiHost = {
  settings, input, get world() { return world; }, canQuit: !!(window as any).desktop, start: () => begin(), resume() { paused = false; ui.show('game'); input.lock(true); }, toMenu() { match = null; for (const l of layers) l.leave?.(); ui.show('menu'); input.lock(false); },
  quit: () => (window as any).desktop?.quit?.(), save() { saveSettings(settings); stage.setQuality(settings.quality); audio.volume(settings.volume); if (match) setView(settings.firstPerson); },
  sound: s => audio.ui(s),
  spectate(step) { if (!match) return; const n = match.pawns.length; let i = watching < 0 ? match.pawns[match.player]?.lastHurtBy ?? 0 : watching + step; for (let k = 0; k < n; k++, i += step || 1) { const p = match.pawns[((i % n) + n) % n]; if (p.state !== 'dead' && p.id !== match.player) { watching = p.id; ui.show('game'); return; } } },
  act(a) { const p = match?.pawns[match.player]; if (p && p.state !== 'dead') p.intent.actions.push(a); },
};

// another window in front: with a controller nothing else would stop the match
addEventListener('blur', () => { const p = match?.pawns[match.player]; if (!p || p.state === 'dead' || match!.phase === 'over' || auto || !['game', 'inventory', 'map'].includes(ui.screen)) return; ui.show('pause'); input.lock(false); });

function frame(now: number) {
  requestAnimationFrame(frame); const raw = Math.max(0, (now - last) / 1000); last = now; const dt = Math.min(raw, 0.1); clock += dt; if (times.keep) times.frame.push(raw * 1000);
  input.poll(dt); const m = match, t0 = performance.now();
  if (!m) { idleCamera(dt); stage.begin((17 + clock * 0.03) % 24); ui.idle(dt); stage.finish(dt, focus.set(0, 0, 0), clock); return; }
  const mine = m.pawns[m.player]; paused = ui.screen === 'pause' || (ui.screen === 'settings' || ui.screen === 'controls');
  if (!paused) {
    if (mine && mine.state !== 'dead') { findPrompts(m, mine, prompts); if (auto) auto.think(m, mine, dt); else if (ui.modal) { const i = mine.intent; i.mx = i.mz = 0; i.fire = i.aim = i.sprint = i.jumpHeld = false; } else input.apply(m, mine, mine.intent, dt, prompts, rig.zoom); } else prompts.length = 0;
    acc += dt * speed; let n = 0; const most = Math.max(4, Math.ceil(speed * 4)); while (acc >= TICK && n++ < most) { m.step(); acc -= TICK; } if (acc > TICK) acc = 0;
  }
  times.sim = performance.now() - t0; const me = followed(m), alpha = Math.min(1, acc / TICK);
  if (!ui.modal && input.hit('view')) { settings.firstPerson = !view; setView(settings.firstPerson); saveSettings(settings); }
  stage.begin(m.hour); if (freeCam) freeCam(stage.camera, dt); else if (me) rig.update(stage.camera, m, me, alpha, paused ? 0 : dt, settings); stage.camera.updateMatrixWorld();
  const f: Frame = { dt: paused ? 0 : dt, t: clock, alpha, match: m, world, stage, me, eye: stage.camera.position, firstPerson: !freeCam && rig.firstPerson, zoom: freeCam ? 1 : rig.zoom, events: m.events, settings };
  for (const l of layers) l.update(f); ui.update(f, prompts); audio.update(f); m.events.length = 0;
  if (me && !freeCam) focus.set(me.pos.x, me.pos.y, me.pos.z).addScaledVector(stage.camera.getWorldDirection(tmp).setY(0).normalize(), 26); else focus.copy(stage.camera.position).addScaledVector(stage.camera.getWorldDirection(tmp), 40);
  stage.finish(dt, focus, clock); times.draw = performance.now() - t0 - times.sim;
}
const tmp = new THREE.Vector3();
/** Behind the menus: a slow turn over the island. */
function idleCamera(_dt: number) { const a = clock * 0.02, c = stage.camera; c.position.set(Math.sin(a) * 620, 210, Math.cos(a) * 620); c.lookAt(0, 20, 0); if (c.fov !== 50) { c.fov = 50; c.updateProjectionMatrix(); } }

/** Draws a few pictures of a match nobody sees, so that shaders, models and buffers are ready before the first real one. Leaves the scene as it was. */
function rehearse() {
  const was: [any, boolean, number][] = []; stage.scene.traverse((o: any) => was.push([o, o.visible, o.count])); const cam = stage.camera, fov = cam.fov;
  for (const start of ['plane', 'ground'] as const) {
    const m = new Match(options({ seed: 5, start, hour: start === 'plane' ? 12 : 22, cycle: false }), world, createBrain), me = m.pawns[m.player]; rig.reset(); for (const l of layers) l.reset?.(m);
    for (let i = 0; i < 6; i++) {
      m.step(); rig.firstPerson = i > 2; stage.begin(m.hour); rig.update(cam, m, me, 1, i === 3 ? 1 : TICK, settings); cam.updateMatrixWorld();
      const f: Frame = { dt: TICK, t: 0, alpha: 1, match: m, world, stage, me, eye: cam.position, firstPerson: rig.firstPerson, zoom: rig.zoom, events: m.events, settings }; for (const l of layers) l.update(f); m.events.length = 0; stage.finish(TICK, focus.set(me.pos.x, me.pos.y, me.pos.z), 0);
    }
  }
  for (const [o, v, n] of was) { o.visible = v; if (n !== undefined) o.count = n; } rig.reset(); world.resetDoors(); if (cam.fov !== fov) { cam.fov = fov; cam.updateProjectionMatrix(); }
}

const breathe = () => new Promise<void>(r => setTimeout(r, 0));
async function boot() {
  let w: ReturnType<typeof createWorld>; const early = createUi(root, { ...host, get world() { return w; } } as UiHost); ui = early; ui.show('loading'); ui.progress(0.02, 'Shaping the island'); await breathe();
  w = world = createWorld(); rig = createCameraRig(world);
  for (let i = 0; i < PARTS.length; i++) { ui.progress(0.3 + 0.55 * i / PARTS.length, PARTS[i][0]); await breathe(); layers.push(PARTS[i][1](stage, world)); }
  ui.progress(0.9, 'Warming up'); await breathe(); stage.setQuality(settings.quality); stage.begin(12); await stage.renderer.compileAsync(stage.scene, stage.camera); try { rehearse(); } catch (e) { console.error('rehearsal', e); }
  ui.progress(0.96, 'Drawing the map'); await ui.prepare();
  ui.show('menu'); requestAnimationFrame(t => { last = t; frame(t); }); if (__DEV__) (window as any).br.ready = true;
}
if (__DEV__) (window as any).br = { ready: false, stage, settings, input, times, THREE, begin, host, get world() { return world; }, get match() { return match; }, get ui() { return ui; }, get rig() { return rig; }, get prompts() { return prompts; }, get me() { return match?.pawns[match.player]; }, get layers() { return layers; }, parts: PARTS.map(p => p[0]),
  set speed(v: number) { speed = v; }, get speed() { return speed; }, get watching() { return watching; }, set watching(v: number) { watching = v; }, /** a bot plays for you */ autopilot(on = true) { auto = on && match ? createBrain(match, match.pawns[match.player], 7) : null; },
  /** look from a fixed point: br.look([x,y,z],[tx,ty,tz],fov), or br.look(null) */
  look(p: number[] | null, t: number[], fov = 60) { freeCam = p ? c => { c.position.set(p[0], p[1], p[2]); c.lookAt(t[0], t[1], t[2]); if (c.fov !== fov) { c.fov = fov; c.updateProjectionMatrix(); } } : null; }, set cam(fn: any) { freeCam = fn; },
  /** faults in a model, see dev/holes.ts */ holes: (o: THREE.Object3D) => holes(stage.renderer, o), loose,
  info() { const i = stage.renderer.info; return { calls: i.render.calls, tris: i.render.triangles, geos: i.memory.geometries, tex: i.memory.textures, programs: i.programs?.length, sim: times.sim, draw: times.draw, ratio: stage.ratio }; } };
boot().catch(e => { console.error(e); root.textContent = 'The game could not start: ' + e.message; });
