// How far everything can be heard. The sound, the warning ring round the minimap and the ears of the bots all use this, so they always agree. Only the orchestrator edits this file.
import { WEAPON_INFO } from './items.ts';
import type { SimEvent } from './types.ts';
export type NoiseKind = 'shot' | 'blast' | 'crash' | 'step' | 'door' | 'other';
/** Metres at which a shot is only just heard, by class of weapon, and times this with a suppressor. */
export const SHOT_RANGE: Record<string, number> = { pistol: 280, smg: 320, shotgun: 380, rifle: 450, marksman: 520, sniper: 650 }, SUPPRESSED = 0.16;
export const RANGE = { boom: 700, crash: 180, wreck: 500, step: 45, door: 22, melee: 22, bounce: 16, smoke: 45, splash: 35, land: 22, roll: 16, reload: 14, vault: 14, supply: 300, engine: 190 } as const;
/** sounds that are a danger in themselves: these turn the ring red */
export const LOUD: Record<NoiseKind, boolean> = { shot: true, blast: true, crash: true, step: false, door: false, other: false };
export interface Noise { kind: NoiseKind; /** metres */ range: number; /** who made it, or -1 */ who: number; x: number; y: number; z: number }
const none = 0;
/** What an event sounds like, written into `out`. False when it makes no noise. */
export function noiseOf(e: SimEvent, out: Noise): boolean {
  let kind: NoiseKind = 'other', range: number = none, who = -1;
  switch (e.k) {
    case 'shot': kind = 'shot'; range = (SHOT_RANGE[WEAPON_INFO[e.weapon].cls] ?? 400) * (e.quiet ? SUPPRESSED : 1); who = e.who; break;
    case 'boom': kind = 'blast'; range = RANGE.boom; who = e.by ?? -1; break;
    case 'smoke': range = RANGE.smoke; break;
    case 'bounce': range = RANGE.bounce; break;
    case 'step': kind = 'step'; range = RANGE.step * e.loud; who = e.who; break;
    case 'door': kind = 'door'; range = RANGE.door; break;
    case 'melee': range = e.on === 'air' ? 0 : RANGE.melee; who = e.who; break;
    case 'splash': case 'land': case 'roll': case 'reload': case 'vault': range = RANGE[e.k]; who = e.who; break;
    case 'vehicle': if (e.what === 'crash') { kind = 'crash'; range = RANGE.crash * Math.min(1, 0.4 + e.power * 0.6); } else if (e.what === 'wreck') { kind = 'blast'; range = RANGE.wreck; } who = e.who; break;
    default: return false;
  }
  if (range <= 0 || !('x' in e) || !('y' in e)) return false; out.kind = kind; out.range = range; out.who = who; out.x = e.x; out.y = e.y; out.z = e.z; return true;
}
/** 1 right beside it, 0 at the edge of its range. */
export const loudness = (n: Noise, x: number, y: number, z: number) => Math.max(0, 1 - Math.hypot(n.x - x, n.y - y, n.z - z) / n.range);
