// The circle: timing, nesting, centres on land, damage; the clock; how the match is won.
import { ok, near } from './check.ts';
import { put, run, testMatch } from './coreWorld.ts';
import { createWorld } from '../src/world/index.ts';
import { STAGES, ZONE_TIME } from '../src/sim/zone.ts';
const w = createWorld(); let shortest = 1e9, longest = 0;
for (const seed of [1, 2, 3, 4, 5, 6]) {
  const m = testMatch(w, { seed }), z = m.zone; let bad = 0, dry = 0, n = 0, last = { x: z.x, z: z.z, r: z.r }, stage = -1; for (const p of m.pawns) p.health = 1e9;
  if (seed === 1) { let out = 0; for (const p of w.places) if (Math.hypot(p.x - z.x, p.z - z.z) + p.r > z.r) out++; for (const b of w.plots) if (Math.hypot(b.x - z.x, b.z - z.z) > z.r) out++; ok(!out, 'the first circle holds every place and building'); }
  run(m, ZONE_TIME + 30, () => { if (z.stage !== stage) { stage = z.stage; n++; if (Math.hypot(z.nx - z.x, z.nz - z.z) + z.nr > z.r + 0.01) bad++; if (w.ground(z.nx, z.nz) > w.waterLevel(z.nx, z.nz) && w.nearestWalkable(z.nx, z.nz)) dry++; } if (z.r > last.r + 1e-6 || Math.hypot(z.x - last.x, z.z - last.z) + z.r > last.r + 0.3) bad++; last = { x: z.x, z: z.z, r: z.r }; return z.phase === 'done'; });
  ok(!bad && n === STAGES.length, `circle ${seed}: ${n} stages, each inside the one before`); ok(dry === n, 'with their middles on land'); ok(z.r === 0 && z.phase === 'done', 'closes completely'); shortest = Math.min(shortest, m.time); longest = Math.max(longest, m.time);
}
near(longest, ZONE_TIME, 1, 'takes as long as planned'); const whole = longest + 50; ok(whole > 600 && whole < 900, `with the flight the last circle closes after ${(whole / 60).toFixed(1)} minutes`); ok(shortest > 595, 'never sooner than ten');
ok(STAGES.every((s, i) => !i || (s.dps > STAGES[i - 1].dps && s.r < STAGES[i - 1].r)), 'each stage hurts more');
{ const m = testMatch(w, { seed: 3, players: 3 }), [a, b, c] = m.pawns; put(a, m.zone.x, w.ground(m.zone.x, m.zone.z), m.zone.z); m.zone.r = 5; put(b, a.pos.x + 60, 0, a.pos.z); b.pos.y = w.floor(b.pos.x, 500, b.pos.z, 0); b.health = 4; c.lastHurtBy = 0; m.body[2].credit = m.time; put(c, a.pos.x - 60, 0, a.pos.z); c.pos.y = w.floor(c.pos.x, 500, c.pos.z, 0); c.health = 1; m.zone.dps = 2; const ev = run(m, 5); const outs = ev.filter(e => e.k === 'out'); ok(a.health === 100, 'no harm inside'); ok(outs.length === 2 && outs.every(e => e.k === 'out' && e.how === 'zone'), 'outside people go out'); ok(a.kills === 1 && outs.some(e => e.k === 'out' && e.by === 0), 'whoever hurt them last gets the credit'); ok(m.phase === 'over' && m.winner === 0 && a.place === 1 && b.place === 2 && c.place === 3 && ev.some(e => e.k === 'end'), 'winner, places and the end'); a.health = 50; run(m, 1); ok(a.health === 50, 'nothing hurts after the end'); }
{ const m = testMatch(w, { hour: 6, cycle: true, dayMinutes: 24, players: 2 }); run(m, 60); near(m.hour, 7, 0.01, 'an hour a minute'); const f = testMatch(w, { hour: 6, cycle: false, players: 2 }); run(f, 5); ok(f.hour === 6, 'the clock can stand still'); const hours = new Set([1, 2, 3, 4].map(seed => testMatch(w, { hour: null, seed }).hour)); ok(hours.size === 4, 'random hours'); }
