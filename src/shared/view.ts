// The agreement between the drawing, interface, input and sound parts. Only the orchestrator edits this file.
import type * as THREE from 'three';
import type { Vec3 } from './math.ts';
import type { ItemId } from './items.ts';
import type { OutfitId } from './outfits.ts';
import type { Action, Difficulty, Intent, MatchState, Pawn, SimEvent, World } from './types.ts';

export interface Settings {
  difficulty: Difficulty; outfit: OutfitId; time: 'random' | 'cycle' | 'morning' | 'day' | 'golden' | 'dusk' | 'night'; dayMinutes: number;
  volume: number; /** 0..1 */ quality: 'auto' | 'low' | 'medium' | 'high'; showFps: boolean; fov: number; firstPerson: boolean;
  mouse: number; mouseAds: number; invertY: boolean; toggleAim: boolean; toggleCrouch: boolean;
  padX: number; padY: number; padAds: number; padDeadzone: number; padCurve: number; padInvertY: boolean; /** 0..1 */ aimAssist: number; rumble: boolean; padSwapSticks: boolean;
  keys: Record<string, string>; pad: Record<string, number>;
}
export interface GlowApi {
  readonly on: boolean;
  /** a soft halo for this frame. Colour may be over 1. size in metres */
  add(x: number, y: number, z: number, r: number, g: number, b: number, size: number): void;
  /** a burst that fades. reach: how far it lights things up, 0 for not at all */
  flash(p: Vec3, c: [number, number, number], size: number, life: number, reach?: number): void;
  /** lamps that stay: [x, y, z, reach, r, g, b, halo size]. null takes the set away */
  set(name: string, list: number[][] | null): void;
  spot(p: THREE.Vector3, d: THREE.Vector3, k: number, reach: number, cone: number): void;
  put(x: number, y: number, z: number, reach: number, r: number, g: number, b: number): void;
}
export interface Stage {
  renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.PerspectiveCamera; glow: GlowApi; night: number;
  /** direction towards the sun or moon, and colours of the moment. amb tints unlit materials */
  lightDir: THREE.Vector3; haze: THREE.Color; amb: THREE.Color; quality: 0 | 1 | 2;
  /** unlit materials registered here follow the time of day */
  unlit<T extends THREE.Material & { color: THREE.Color }>(m: T, mist?: number): T;
}
export interface Frame {
  dt: number; t: number; /** 0..1 between the last two simulation steps */ alpha: number;
  match: MatchState; world: World; stage: Stage; /** whoever the camera follows */ me: Pawn | null; eye: THREE.Vector3; firstPerson: boolean;
  /** scoped in: the magnification, else 1 */ zoom: number; events: readonly SimEvent[]; settings: Settings;
}
/** One part of the picture. It adds its objects to the scene when made. */
export interface Layer { update(f: Frame): void; /** called when a new match begins */ reset?(m: MatchState): void; /** the match was left for the menu */ leave?(): void }

/** What the player could do right here, worked out once a frame by src/input/interact.ts */
export interface Prompt { action: Action; text: string; item?: ItemId; count?: number }
export type Device = 'keys' | 'pad';
export interface UiInput { up: boolean; down: boolean; left: boolean; right: boolean; ok: boolean; back: boolean; tabL: boolean; tabR: boolean; alt: boolean; alt2: boolean; scroll: number; lx: number; ly: number }
export interface GameInput {
  device: Device;
  /** read the devices. Call once a frame, first */
  poll(dt: number): void;
  /** writes the player's wishes into the intent and turns the view. me may be in any state */
  apply(m: MatchState, me: Pawn, intent: Intent, dt: number, prompts: Prompt[], zoom: number): void;
  ui(): UiInput;
  /** true once per press. Names are in src/input/bindings.ts */
  hit(name: string): boolean; held(name: string): boolean;
  /** what to print for a control on the device in use: 'E', 'RT', 'A'... */
  label(name: string): string;
  rumble(strong: number, weak: number, ms: number): void;
  lock(on: boolean): void; readonly locked: boolean;
  /** wait for the next key or button and bind it */
  listen(name: string, device: Device, done: (ok: boolean) => void): void;
}
export type Screen = 'loading' | 'menu' | 'settings' | 'controls' | 'game' | 'pause' | 'inventory' | 'map' | 'dead' | 'results';
export interface UiHost {
  settings: Settings; input: GameInput; world: World;
  start(): void; resume(): void; toMenu(): void; quit(): void; spectate(step: number): void; save(): void;
  act(a: Action): void; canQuit: boolean; /** menu sounds */ sound(s: 'move' | 'ok' | 'back' | 'win' | 'lose'): void;
}
export interface GameUi { screen: Screen; show(s: Screen): void; progress(k: number, text: string): void; update(f: Frame, prompts: Prompt[]): void; /** menus, when no match is on */ idle(dt: number): void; /** map and pictures of all items, made behind the loading screen */ prepare(): Promise<void>; /** true while the game itself should not get input */ readonly modal: boolean }
export interface GameAudio { resume(): void; update(f: Frame): void; ui(sound: 'move' | 'ok' | 'back' | 'win' | 'lose'): void; volume(v: number): void; reset?(m: MatchState): void }
