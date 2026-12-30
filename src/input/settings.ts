import type { Settings } from '../shared/view.ts';
export const DEFAULTS: Settings = { difficulty: 'regular', time: 'random', dayMinutes: 12, volume: 0.8, quality: 'auto', showFps: false, fov: 70, firstPerson: false, mouse: 1, mouseAds: 0.7, invertY: false, toggleAim: false, toggleCrouch: true,
  padX: 1, padY: 0.8, padAds: 0.55, padDeadzone: 0.12, padCurve: 0.55, padInvertY: false, aimAssist: 0.6, rumble: true, padSwapSticks: false, keys: {}, pad: {} };
const KEY = 'battle-royale';
export function loadSettings(): Settings { try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return { ...DEFAULTS }; } }
export function saveSettings(s: Settings) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch {} }
