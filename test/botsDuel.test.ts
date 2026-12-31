// One against one, same weapons, all over the island: each level beats the one below it clearly, but not always.
import { ok } from './check.ts';
import { put } from './coreWorld.ts';
import { createWorld } from '../src/world/index.ts';
import { Match } from '../src/sim/match.ts';
import { brainAt } from '../src/ai/brain.ts';
import { DIFFICULTIES, type Difficulty } from '../src/shared/types.ts';
import { Rng } from '../src/shared/math.ts';
const w = createWorld(), GUNS = ['falcon', 'hornet', 'marsh', 'sable', 'heron'] as const, /** enough that chance alone does not decide: about half of the duels end undecided */ N = 240;
/** Who of the two is left after at most two minutes: 0, 1 or -1. */
function duel(a: Difficulty, b: Difficulty, seed: number): { won: number; secs: number } {
  w.resetDoors(); const m = new Match({ seed, difficulty: 'regular', hour: 12, cycle: false, dayMinutes: 20, start: 'ground', players: 2, spectate: true }, w, brainAt(id => id ? b : a)), r = new Rng(seed * 31 + 7), gun = GUNS[seed % GUNS.length], far = r.range(12, 75);
  for (let i = 0; i < 80; i++) { const x = r.range(-700, 700), z = r.range(-700, 700), q = r.range(0, 6.28), p = w.nearestWalkable(x, z), e = w.nearestWalkable(x + Math.cos(q) * far, z + Math.sin(q) * far); if (!p || !e || Math.abs(Math.hypot(p.x - e.x, p.z - e.z) - far) > 6 || !w.clear({ x: p.x, y: p.y + 1.5, z: p.z }, { x: e.x, y: e.y + 1.5, z: e.z })) continue; put(m.pawns[0], p.x, p.y, p.z, Math.atan2(-(e.x - p.x), -(e.z - p.z)) + r.range(-0.5, 0.5)); put(m.pawns[1], e.x, e.y, e.z, Math.atan2(-(p.x - e.x), -(p.z - e.z)) + r.range(-0.5, 0.5)); break; }
  for (const p of m.pawns) { p.inv.weapons[0] = { id: gun, mag: gun === 'marsh' ? 5 : gun === 'heron' ? 10 : 30, attach: {}, mode: gun === 'heron' || gun === 'marsh' ? 'single' : 'auto' }; p.held = 0; p.inv.ammo.light = p.inv.ammo.medium = p.inv.ammo.heavy = 90; p.inv.ammo.shell = 20; p.inv.heals.bandage = 5; p.inv.vest = { id: 'vest1', count: 1, hp: 90 }; }
  while (m.phase !== 'over' && m.time < 120) { m.step(); m.events.length = 0; } return { won: m.phase === 'over' ? m.winner : -1, secs: m.time };
}
for (let i = 0; i < DIFFICULTIES.length - 1; i++) { const lo = DIFFICULTIES[i], hi = DIFFICULTIES[i + 1]; let up = 0, down = 0, none = 0, secs = 0; for (let n = 0; n < N; n++) { const swap = n % 2, d = duel(swap ? hi : lo, swap ? lo : hi, 1000 + n); secs += d.secs; if (d.won < 0) none++; else if ((d.won === 1) !== !!swap) up++; else down++; } const k = up / (up + down); ok(k > 0.56 && k < 0.92, `${hi} against ${lo}: wins ${(k * 100).toFixed(0)}% of ${up + down}, ${none} undecided, ${(secs / N).toFixed(0)} s each`); }
{ let up = 0, all = 0; for (let n = 0; n < N / 2; n++) { const d = duel('recruit', 'elite', 3000 + n); if (d.won >= 0) { all++; up += d.won; } } ok(up / all > 0.8, `elite against recruit: wins ${(up / all * 100).toFixed(0)}%`); }
