// Best results, kept on this Mac. The arithmetic has no browser code in it.
import type { Difficulty } from '../shared/types.ts';
export interface Result { place: number; of: number; kills: number; damage: number; time: number; level: Difficulty; won: boolean }
export interface Best { games: number; wins: number; place: number; kills: number; damage: number; time: number; total: number }
export const NOTHING: Best = { games: 0, wins: 0, place: 0, kills: 0, damage: 0, time: 0, total: 0 };
/** Adds a match. Says which of the bests it beat; the first match beats none, there was nothing to beat. */
export function add(b: Best, r: Result): { best: Best; beat: ('place' | 'kills' | 'damage' | 'time')[] } {
  const beat: ('place' | 'kills' | 'damage' | 'time')[] = [], old = b.games > 0; if (old && r.place < b.place) beat.push('place'); if (old && r.kills > b.kills) beat.push('kills'); if (old && r.damage > b.damage) beat.push('damage'); if (old && r.time > b.time) beat.push('time');
  return { beat, best: { games: b.games + 1, wins: b.wins + (r.won ? 1 : 0), place: old ? Math.min(b.place, r.place) : r.place, kills: Math.max(b.kills, r.kills), damage: Math.max(b.damage, r.damage), time: Math.max(b.time, r.time), total: b.total + r.kills } };
}
export function clean(raw: unknown): Best { const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>, o = { ...NOTHING }; for (const k of Object.keys(o) as (keyof Best)[]) { const v = r[k]; if (typeof v === 'number' && Number.isFinite(v) && v >= 0) o[k] = v; } return o.games ? o : { ...NOTHING }; }
const KEY = 'battle-royale-best';
export const loadBest = (): Best => { try { return clean(JSON.parse(localStorage.getItem(KEY) || '{}')); } catch { return { ...NOTHING }; } };
export const saveBest = (b: Best) => { try { localStorage.setItem(KEY, JSON.stringify(b)); } catch {} };
