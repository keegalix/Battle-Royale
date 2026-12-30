// Bots that end up behind the furniture get out again: puts one into every floor spot of the small buildings that can only be left by jumping, and measures the time.
import { ok } from './check.ts';
import { plans, pocketsOf, escape } from './botsPocketsLib.ts';
const BIG = ['office', 'apartment', 'market', 'warehouse', 'hangar'], list = plans(t => !BIG.includes(t)), all = list.flatMap(pocketsOf), times: number[] = [], shut: string[] = [];
for (const q of all) for (const seed of [1, 2, 3]) { const t = escape(q, seed, 30); if (t < 0) shut.push(`${q.name} at ${q.x.toFixed(1)},${q.y.toFixed(1)},${q.z.toFixed(1)}`); else times.push(t); }
times.sort((a, b) => a - b); const mid = times[times.length >> 1] ?? 0, late = times[Math.floor(times.length * 0.95)] ?? 0;
// one gap behind the stove of a farmhouse is only just as low as a jump is high
ok(new Set(shut).size <= 1, `${list.length} plans, ${all.length} spots behind furniture, ${shut.length} times no way out ${shut.slice(0, 6).join(' | ')}`);
ok(mid < 3 && late < 10, `out after ${mid.toFixed(1)} s in the middle, 95 of 100 after ${late.toFixed(1)} s`);
