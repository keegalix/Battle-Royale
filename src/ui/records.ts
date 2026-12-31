// Results and statistics, kept on this Mac. The arithmetic has no browser code in it.
import type { WeaponId } from '../shared/items.ts';
import type { Difficulty } from '../shared/types.ts';
import { emptyTally, favourite, type Tally, type WeaponTally } from './tally.ts';
export interface Result { place: number; of: number; kills: number; damage: number; time: number; level: Difficulty; won: boolean; tally: Tally }
export interface Best { games: number; wins: number; place: number; kills: number; damage: number; time: number; total: number }
export const NOTHING: Best = { games: 0, wins: 0, place: 0, kills: 0, damage: 0, time: 0, total: 0 };
/** Adds a match. Says which of the bests it beat; the first match beats none, there was nothing to beat. */
export function add(b: Best, r: Omit<Result, 'tally'>): { best: Best; beat: ('place' | 'kills' | 'damage' | 'time')[] } {
  const beat: ('place' | 'kills' | 'damage' | 'time')[] = [], old = b.games > 0; if (old && r.place < b.place) beat.push('place'); if (old && r.kills > b.kills) beat.push('kills'); if (old && r.damage > b.damage) beat.push('damage'); if (old && r.time > b.time) beat.push('time');
  return { beat, best: { games: b.games + 1, wins: b.wins + (r.won ? 1 : 0), place: old ? Math.min(b.place, r.place) : r.place, kills: Math.max(b.kills, r.kills), damage: Math.max(b.damage, r.damage), time: Math.max(b.time, r.time), total: b.total + r.kills } };
}
const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 0, obj = (v: unknown) => (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
export function clean(raw: unknown): Best { const r = obj(raw), o = { ...NOTHING }; for (const k of Object.keys(o) as (keyof Best)[]) o[k] = num(r[k]); return o.games ? o : { ...NOTHING }; }

/** One match in the list. `at` is when it ended, in ms since 1970. */
export interface Past { at: number; place: number; of: number; kills: number; damage: number; time: number; level: Difficulty; won: boolean; landed: string; weapon: WeaponId | null }
/** Everything added up since these were first kept. `games` can be smaller than in Best, which is older. */
export interface Sums { games: number; top10: number; placeSum: number; time: number; damage: number; shots: number; hits: number; heads: number; longest: number; taken: number; healed: number; found: number; walked: number; driven: number; swum: number; streak: number; bestStreak: number }
export interface Career { best: Best; sums: Sums; weapons: Partial<Record<WeaponId, WeaponTally>>; /** wins and matches for each difficulty */ levels: Partial<Record<Difficulty, { games: number; wins: number }>>; /** newest first */ past: Past[] }
export const KEEP = 50;   // matches in the list
export const NO_SUMS: Sums = { games: 0, top10: 0, placeSum: 0, time: 0, damage: 0, shots: 0, hits: 0, heads: 0, longest: 0, taken: 0, healed: 0, found: 0, walked: 0, driven: 0, swum: 0, streak: 0, bestStreak: 0 };
export function file(c: Career, r: Result, at: number): { career: Career; beat: ReturnType<typeof add>['beat'] } {
  const { best, beat } = add(c.best, r), s = { ...c.sums }, t = r.tally; s.games++; if (r.place <= 10) s.top10++; s.placeSum += r.place; s.time += r.time; s.damage += r.damage; for (const k of ['shots', 'hits', 'heads', 'taken', 'healed', 'found', 'walked', 'driven', 'swum'] as const) s[k] += t[k]; s.longest = Math.max(s.longest, t.longest); s.streak = r.won ? s.streak + 1 : 0; s.bestStreak = Math.max(s.bestStreak, s.streak);
  const weapons = { ...c.weapons }; for (const [id, w] of Object.entries(t.weapons) as [WeaponId, WeaponTally][]) { const o = weapons[id] ?? { shots: 0, hits: 0, kills: 0, damage: 0 }; weapons[id] = { shots: o.shots + w.shots, hits: o.hits + w.hits, kills: o.kills + w.kills, damage: o.damage + w.damage }; }
  const l = c.levels[r.level] ?? { games: 0, wins: 0 }, past: Past = { at, place: r.place, of: r.of, kills: r.kills, damage: Math.round(r.damage), time: Math.round(r.time), level: r.level, won: r.won, landed: t.landed, weapon: favourite(t.weapons) };
  return { beat, career: { best, sums: s, weapons, levels: { ...c.levels, [r.level]: { games: l.games + 1, wins: l.wins + (r.won ? 1 : 0) } }, past: [past, ...c.past].slice(0, KEEP) } };
}
/** Whatever was saved, made safe to show. */
export function cleanCareer(raw: unknown, best: Best): Career {
  const r = obj(raw), s = obj(r.sums), sums = { ...NO_SUMS }; for (const k of Object.keys(sums) as (keyof Sums)[]) sums[k] = num(s[k]); const weapons: Career['weapons'] = {}, levels: Career['levels'] = {};
  for (const [id, w] of Object.entries(obj(r.weapons))) { const o = obj(w); weapons[id as WeaponId] = { shots: num(o.shots), hits: num(o.hits), kills: num(o.kills), damage: num(o.damage) }; } for (const [id, w] of Object.entries(obj(r.levels))) { const o = obj(w); levels[id as Difficulty] = { games: num(o.games), wins: num(o.wins) }; }
  const past = (Array.isArray(r.past) ? r.past : []).map(obj).filter(p => num(p.place) > 0).slice(0, KEEP).map(p => ({ at: num(p.at), place: num(p.place), of: num(p.of) || 50, kills: num(p.kills), damage: num(p.damage), time: num(p.time), level: (typeof p.level === 'string' ? p.level : 'regular') as Difficulty, won: p.won === true, landed: typeof p.landed === 'string' ? p.landed : '', weapon: (typeof p.weapon === 'string' ? p.weapon : null) as WeaponId | null }));
  return { best, sums, weapons, levels, past };
}
const KEY = 'battle-royale-best', MORE = 'battle-royale-career';
const read = (k: string): unknown => { try { return JSON.parse(localStorage.getItem(k) || '{}'); } catch { return {}; } };
export const loadBest = (): Best => clean(read(KEY));
export const loadCareer = (): Career => cleanCareer(read(MORE), loadBest());
export const saveCareer = (c: Career) => { try { const { best, ...rest } = c; localStorage.setItem(KEY, JSON.stringify(best)); localStorage.setItem(MORE, JSON.stringify(rest)); } catch {} };
export const eraseCareer = () => { try { localStorage.removeItem(KEY); localStorage.removeItem(MORE); } catch {} };
export { emptyTally };
