// The settings screen as data: every field, how it is shown and how far it steps. No browser code.
import { DIFFICULTIES } from '../shared/types.ts';
import { OUTFITS } from '../shared/outfits.ts';
import type { Settings } from '../shared/view.ts';
import { LIMITS, TIMES } from '../input/settings.ts';
import { LEVEL, TIME_NAME } from './words.ts';
type Key = Exclude<keyof Settings, 'keys' | 'pad'>;
export interface Option { key: Key; name: string; why: string; /** choices, or a range */ of?: readonly (string | boolean)[]; step?: number; show(v: any): string }
const pct = (v: number) => Math.round(v * 100) + '%', yes = (v: boolean) => v ? 'On' : 'Off', flip = [false, true] as const;
export const TABS: readonly { name: string; list: readonly Option[] }[] = [
  { name: 'Match', list: [
    { key: 'difficulty', name: 'Difficulty', why: 'How good the 49 others are. Counts from the next match.', of: DIFFICULTIES, show: v => LEVEL[v as 'elite'][0] },
    { key: 'time', name: 'Time of day', why: 'When the next match starts, and whether the hours pass.', of: TIMES, show: v => TIME_NAME[v as 'day'][0] },
    { key: 'dayMinutes', name: 'Length of a day', why: 'Real minutes for a full day and night, when the hours pass.', step: 1, show: v => `${v} min` },
    { key: 'outfit', name: 'Your unit', why: 'Only looks. No unit is stronger or harder to see.', of: OUTFITS.map(o => o.id), show: v => OUTFITS.find(o => o.id === v)!.name },
    { key: 'firstPerson', name: 'Start the match in', why: 'You can switch at any time during play.', of: flip, show: v => v ? 'First person' : 'Third person' }] },
  { name: 'Picture and sound', list: [
    { key: 'quality', name: 'Picture quality', why: 'Automatic keeps the game smooth by changing the sharpness as it goes.', of: ['auto', 'low', 'medium', 'high'], show: v => ({ auto: 'Automatic', low: 'Low', medium: 'Medium', high: 'High' })[v as 'low'] },
    { key: 'fov', name: 'Field of view', why: 'Wider shows more at the sides and makes far things smaller.', step: 5, show: v => `${v}°` },
    { key: 'volume', name: 'Volume', why: 'All sound.', step: 0.05, show: pct },
    { key: 'showFps', name: 'Show frames per second', why: 'A small number at the top right.', of: flip, show: yes }] },
  { name: 'Controller', list: [
    { key: 'padX', name: 'Turning speed', why: 'Right stick, left and right.', step: 0.1, show: v => v.toFixed(1) }, { key: 'padY', name: 'Looking up and down', why: 'Right stick, up and down.', step: 0.1, show: v => v.toFixed(1) },
    { key: 'padAds', name: 'Speed while aiming', why: 'Share of the normal speed. Scopes slow it further by themselves.', step: 0.05, show: pct }, { key: 'padCurve', name: 'Fine control', why: 'Higher is gentler near the middle of the stick.', step: 0.05, show: pct }, { key: 'padDeadzone', name: 'Dead zone', why: 'Raise this if the view drifts when you let go.', step: 0.01, show: pct },
    { key: 'aimAssist', name: 'Aim assist', why: 'Slows the view over enemies in plain sight. Never with a mouse.', step: 0.1, show: v => v ? pct(v) : 'Off' }, { key: 'rumble', name: 'Vibration', why: 'Shots, hits, blasts and landings.', of: flip, show: yes }, { key: 'padInvertY', name: 'Up and down swapped', why: 'Push up to look down.', of: flip, show: yes }, { key: 'padSwapSticks', name: 'Swap the sticks', why: 'Move with the right, look with the left.', of: flip, show: yes }] },
  { name: 'Mouse and keys', list: [
    { key: 'mouse', name: 'Mouse speed', why: 'Turning the view.', step: 0.1, show: v => v.toFixed(1) }, { key: 'mouseAds', name: 'Speed while aiming', why: 'Share of the normal speed. Scopes slow it further by themselves.', step: 0.05, show: pct }, { key: 'invertY', name: 'Up and down swapped', why: 'Push the mouse away to look down.', of: flip, show: yes },
    { key: 'toggleAim', name: 'Aiming', why: 'Hold the button, or press once to aim and again to stop.', of: flip, show: v => v ? 'Press' : 'Hold' }, { key: 'toggleCrouch', name: 'Crouching', why: 'Hold the key, or press once to go down and again to get up.', of: flip, show: v => v ? 'Press' : 'Hold' }] },
];
/** One step up or down. Lists go round, numbers stop at their ends. */
export function change(s: Settings, o: Option, d: 1 | -1) { const w = s as unknown as Record<string, unknown>; if (o.of) { const n = o.of.length, i = o.of.indexOf(w[o.key] as string); w[o.key] = o.of[(i + d + n) % n]; return; } const [a, b] = LIMITS[o.key as 'fov'], v = Math.min(b, Math.max(a, (w[o.key] as number) + d * o.step!)); w[o.key] = Math.round(v * 1000) / 1000; }
/** How full its bar is, or -1 for a list. */
export function part(s: Settings, o: Option): number { if (o.of) return -1; const [a, b] = LIMITS[o.key as 'fov']; return ((s[o.key] as number) - a) / (b - a); }
