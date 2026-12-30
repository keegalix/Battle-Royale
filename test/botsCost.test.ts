// What the bots cost. The same match is played three times and each step counts with its quickest time, so that a busy machine does not hide or invent peaks. And: the same seed gives the same match.
import { ok } from './check.ts';
import { createWorld } from '../src/world/index.ts';
import { Match } from '../src/sim/match.ts';
import { createBrain } from '../src/ai/brain.ts';
import { hash } from './botsLib.ts';
import type { BrainFactory } from '../src/shared/types.ts';
const w = createWorld(), MOST = 60 * 420, all = new Float64Array(MOST).fill(1e9), mine = new Float64Array(MOST).fill(1e9), ends: string[] = []; let think = 0, steps = 0;
const timed: BrainFactory = (m, me, seed) => { const b = createBrain(m, me, seed); return { get mood() { return b.mood; }, think(a, p, dt) { const t = performance.now(); b.think(a, p, dt); think += performance.now() - t; } }; };
for (let k = 0; k < 3; k++) { w.resetDoors(); const m = new Match({ seed: 12, difficulty: 'veteran', hour: 12, cycle: false, dayMinutes: 20, start: 'plane', spectate: true }, w, timed); let trail = ''; steps = 0; while (steps < MOST && m.phase !== 'over') { think = 0; const t = performance.now(); m.step(); const e = performance.now() - t; all[steps] = Math.min(all[steps], e); mine[steps] = Math.min(mine[steps], think); steps++; m.events.length = 0; if (steps % 3000 === 0) trail += hash(m) + ' '; } ends.push(trail); }
ok(ends[0] === ends[1] && ends[1] === ends[2], 'the same seed gives the same match');
const stat = (a: Float64Array) => { const s = Array.from(a.subarray(0, steps)).sort((x, y) => x - y), mean = s.reduce((x, y) => x + y, 0) / steps; return { mean, p99: s[Math.floor(steps * 0.99)], most: s[steps - 1], at: a.indexOf(s[steps - 1]) / 60 }; }, A = stat(all), B = stat(mine), busy = (() => { let s = 0, n = 0; for (let i = 60 * 45; i < Math.min(steps, 60 * 110); i++) { s += mine[i]; n++; } return s / n; })();
console.log(`     bots alone: ${B.mean.toFixed(3)} ms a step, ${busy.toFixed(3)} while nearly all are alive, 99 of 100 under ${B.p99.toFixed(2)}, most ${B.most.toFixed(2)} at ${B.at.toFixed(1)} s; everything: ${A.mean.toFixed(3)}, 99 of 100 under ${A.p99.toFixed(2)}, most ${A.most.toFixed(2)} at ${A.at.toFixed(1)} s`);
const peaks = Array.from({ length: steps }, (_, i) => i).filter(i => mine[i] > 1.5); console.log(`     ${peaks.length} steps in which the bots took over 1.5 ms: ${peaks.slice(0, 12).map(i => `${(i / 60).toFixed(1)}s ${mine[i].toFixed(1)}`).join(', ')}`);
ok(busy < 1.5, 'bots under 1.5 ms on average'); ok(A.most < 6, 'no step over 6 ms'); ok(A.mean < 4, 'simulation and bots within 4 ms');
