// Plays whole matches of bots without a picture and measures them. Used by the bots*.test.ts files.
import { ok } from './check.ts';
import { createWorld } from '../src/world/index.ts';
import { Match } from '../src/sim/match.ts';
import { createBrain } from '../src/ai/brain.ts';
import type { Difficulty, MatchState, World } from '../src/shared/types.ts';
export interface Report { seed: number; minutes: number; winner: number; how: Record<string, number>; byPeople: number; armed: number; places: number; stuck: string[]; outside: number; ms: number; slow: number; over6: number; hash: number; shots: number; hits: number; moods: Record<string, number>; left: string; fell: number }
const F = new Float64Array(1), U = new Uint32Array(F.buffer);
export function hash(m: MatchState) { let h = 0x811c9dc5 | 0; const mix = (v: number) => { F[0] = v; h = Math.imul(h ^ U[0], 0x01000193) ^ (h >>> 13); h = Math.imul(h ^ U[1], 0x01000193) ^ (h >>> 11); }; for (const p of m.pawns) { mix(p.pos.x); mix(p.pos.y); mix(p.pos.z); mix(p.yaw); mix(p.health); mix(p.kills); mix(p.inv.ammo.medium); } mix(m.items.size); return h >>> 0; }
export const newMatch = (w: World, seed: number, difficulty: Difficulty) => { w.resetDoors(); return new Match({ seed, difficulty, hour: 12, cycle: false, dayMinutes: 20, start: 'plane', spectate: true }, w, createBrain); };
/** Reasons to stay in one place. */
const FINE = /^(wait|heal|cover|fight|watch|plane|air)/;
export function play(w: World, seed: number, difficulty: Difficulty, talk = false, most = 1100): Report {
  const m = newMatch(w, seed, difficulty), r: Report = { seed, minutes: 0, winner: -1, how: {}, byPeople: 0, armed: 0, places: 0, stuck: [], outside: 0, ms: 0, slow: 0, over6: 0, hash: 0, shots: 0, hits: 0, moods: {}, left: '', fell: 0 }, n = m.pawns.length, land = new Array(n).fill(-1), at = m.pawns.map(() => ({ x: 0, y: 0, z: 0, t: 0, told: false })), places = new Set<number>(), early = new Array(n).fill(false); let steps = 0, checked = 0, had = 0; const curve: string[] = [];
  while (m.phase !== 'over' && m.time < most) {
    const t = performance.now(); m.step(); const e = performance.now() - t; r.ms += e; steps++; if (e > r.slow && steps > 300) r.slow = e; if (e > 6 && steps > 300) r.over6++;
    for (const v of m.events) { if (v.k === 'out') { r.how[v.how] = (r.how[v.how] ?? 0) + 1; if (v.by >= 0 && v.by !== v.who && !['zone', 'fall', 'drown'].includes(v.how)) r.byPeople++; if (v.how === 'fall') r.fell++; if (talk && (v.how === 'fall' || v.how === 'drown')) { const p = m.pawns[v.who]; console.log(`     ${v.how} ${v.who} ${m.time | 0}s at ${p.pos.x | 0},${p.pos.y | 0},${p.pos.z | 0} landed ${land[v.who] | 0} ${m.brains[v.who]?.mood}`); } } if (v.k === 'shot') r.shots++; if (v.k === 'hit' && v.by >= 0) r.hits++; } m.events.length = 0;
    if (steps % 30 === 0) for (const p of m.pawns) {
      if (p.state === 'dead' || p.state === 'plane' || p.state === 'freefall' || p.state === 'chute') continue; const i = p.id, mood = m.brains[i]?.mood ?? ''; r.moods[mood] = (r.moods[mood] ?? 0) + 1; if (land[i] < 0) { land[i] = m.time; const q = w.placeAt(p.pos.x, p.pos.z); if (q) places.add(q.id); at[i].x = p.pos.x; at[i].y = p.pos.y; at[i].z = p.pos.z; at[i].t = m.time; }
      if (!early[i] && m.time - land[i] > 180) { early[i] = true; checked++; if (p.inv.weapons.some(g => g)) had++; } const a = at[i]; if (Math.hypot(p.pos.x - a.x, p.pos.y - a.y, p.pos.z - a.z) > 2.5 || FINE.test(mood)) { a.x = p.pos.x; a.y = p.pos.y; a.z = p.pos.z; a.t = m.time; a.told = false; } else if (m.time - a.t > 20 && !a.told) { a.told = true; r.stuck.push(`${i} ${mood} ${p.pos.x.toFixed(1)},${p.pos.y.toFixed(1)},${p.pos.z.toFixed(1)} at ${m.time | 0}s`); }
      if (Math.abs(p.pos.x) > 1024 || Math.abs(p.pos.z) > 1024 || p.pos.y < w.ground(p.pos.x, p.pos.z) - 1) r.outside++;
    } if (steps % 3600 === 0) curve.push(String(m.alive));
  }
  r.minutes = m.time / 60; r.winner = m.winner; r.ms /= steps; r.hash = hash(m); r.armed = had / Math.max(1, checked); r.places = places.size; r.left = curve.join(' '); return r;
}
export const show = (r: Report, d: string) => console.log(`     ${d} seed ${r.seed}: ${r.minutes.toFixed(1)} min, by people ${r.byPeople}, ${JSON.stringify(r.how)}, armed ${(r.armed * 100).toFixed(0)}%, ${r.places} places, ${r.stuck.length} stuck, outside ${r.outside}, ${r.ms.toFixed(2)} ms a step, slowest ${r.slow.toFixed(1)}, ${r.over6} over 6 ms, ${r.hits}/${r.shots} hits, left each minute ${r.left}`);
/** Whole matches of one level, held against what a round has to be. */
export function matches(d: Difficulty, seeds: number[]) {
  const w = createWorld(), all = seeds.map(s => { const r = play(w, s, d); show(r, d); for (const q of r.stuck) console.log(`       stood about: ${q}`); return r; }), span = (f: (r: Report) => number) => `${Math.min(...all.map(f)).toFixed(1)} to ${Math.max(...all.map(f)).toFixed(1)}`;
  ok(all.every(r => r.winner >= 0), 'every match has one winner'); ok(all.every(r => r.minutes >= 9.5 && r.minutes <= 17), `they last 9.5 to 17 minutes (${span(r => r.minutes)})`); ok(all.every(r => r.byPeople >= 49 * 0.6), `at least 60% are put out by people (${span(r => r.byPeople / 49 * 100)}%)`); ok(all.every(r => r.armed >= 0.9), `at least 90% are armed 3 minutes after landing (${span(r => r.armed * 100)}%)`);
  ok(all.every(r => r.places >= 8), `they land at 8 places or more (${span(r => r.places)})`); ok(all.every(r => !r.outside), 'nobody leaves the world'); const n = all.reduce((s, r) => s + r.stuck.length, 0); ok(n === 0, `nobody stands about for over 20 s without a reason (${n} in ${all.length} matches)`);
}
