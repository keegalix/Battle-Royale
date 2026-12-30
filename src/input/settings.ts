// The player's choices: what they are to begin with, and keeping them between games. Anything odd in the saved file falls back to the default.
import { DIFFICULTIES } from '../shared/types.ts';
import { OUTFITS } from '../shared/outfits.ts';
import { clamp } from '../shared/math.ts';
import type { Settings } from '../shared/view.ts';
import { CONTROLS, FIXED_CONTROLS, yieldTo } from './bindings.ts';
export const TIMES = ['random', 'cycle', 'morning', 'day', 'golden', 'dusk', 'night'] as const;
export const DEFAULTS: Settings = { difficulty: 'regular', outfit: 'seal', time: 'random', dayMinutes: 12, volume: 0.8, quality: 'auto', showFps: false, fov: 70, firstPerson: false, mouse: 1, mouseAds: 0.7, invertY: false, toggleAim: false, toggleCrouch: true,
  padX: 1, padY: 0.8, padAds: 0.55, padDeadzone: 0.12, padCurve: 0.55, padInvertY: false, aimAssist: 0.6, rumble: true, padSwapSticks: false, keys: {}, pad: {} };
/** least and most of every number */
export const LIMITS = { dayMinutes: [4, 40], volume: [0, 1], fov: [55, 100], mouse: [0.1, 4], mouseAds: [0.1, 2], padX: [0.2, 3], padY: [0.2, 3], padAds: [0.2, 1.5], padDeadzone: [0.02, 0.35], padCurve: [0, 1], aimAssist: [0, 1] } as const;
const KEY = 'battle-royale';
export function clean(raw: unknown): Settings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>, o = { ...DEFAULTS, keys: {}, pad: {} } as Settings, w = o as unknown as Record<string, unknown>;
  for (const k of Object.keys(DEFAULTS)) { const d = (DEFAULTS as unknown as Record<string, unknown>)[k], v = r[k]; if (typeof d === 'boolean' && typeof v === 'boolean') w[k] = v; if (typeof d === 'number' && typeof v === 'number' && Number.isFinite(v)) { const l = LIMITS[k as keyof typeof LIMITS]; w[k] = l ? clamp(v, l[0], l[1]) : v; } }
  const one = (k: string, l: readonly string[]) => { if (l.includes(r[k] as string)) w[k] = r[k]; }; one('difficulty', DIFFICULTIES); one('outfit', OUTFITS.map(u => u.id)); one('time', TIMES); one('quality', ['auto', 'low', 'medium', 'high']);
  for (const c of CONTROLS) { if (FIXED_CONTROLS.includes(c.id)) continue; const k = (r.keys as Record<string, unknown>)?.[c.id], p = (r.pad as Record<string, unknown>)?.[c.id]; if (c.key !== undefined && typeof k === 'string' && k.length < 24) o.keys[c.id] = k; if (c.pad !== undefined && Number.isInteger(p) && (p as number) >= -1 && (p as number) < 16) o.pad[c.id] = p as number; }
  if (!yieldTo(o, 'keys')) o.keys = {}; if (!yieldTo(o, 'pad')) o.pad = {}; return o;
}
export function loadSettings(): Settings { try { return clean(JSON.parse(localStorage.getItem(KEY) || '{}')); } catch { return clean({}); } }
export function saveSettings(s: Settings) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch {} }
