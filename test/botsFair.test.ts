// Bots know only what they can see and hear, and move the view like people do.
import { ok } from './check.ts';
import { box, idle, put, testMatch, testWorld } from './coreWorld.ts';
import { createBrain } from '../src/ai/brain.ts';
import type { BrainFactory } from '../src/shared/types.ts';
const bot = (w: ReturnType<typeof testWorld>, seed: number, difficulty: 'recruit' | 'elite' = 'elite') => { const f: BrainFactory = (m, me, s) => me.id === 1 ? createBrain(m, me, s) : idle(m, me, s), m = testMatch(w, { players: 2, seed, difficulty, spectate: true }, f); m.zone.phase = 'idle'; m.zone.dps = 0; m.pawns[1].inv.weapons[0] = { id: 'falcon', mag: 30, attach: {}, mode: 'auto' }; m.pawns[1].held = 0; m.pawns[1].inv.ammo.medium = 90; return m; };
// a walled yard, 24 m wide, that nobody can see out of; the silent one stands outside it
const yard = testWorld({ boxes: [box(0, -12, 25, 0.4, -1, 6), box(0, 12, 25, 0.4, -1, 6), box(-12, 0, 0.4, 25, -1, 6), box(12, 0, 0.4, 25, -1, 6)] });
{
  const go = (x: number, z: number, seed: number) => { const m = bot(yard, seed), q = m.pawns[1]; put(m.pawns[0], x, 0, z); put(q, 0, 0, 0); let known = false, trail = ''; for (let i = 0; i < 60 * 40; i++) { m.step(); m.events.length = 0; const o = (m.brains[1] as any).o, c = o.contacts[0]; if (c.known || c.heard > 0 || c.visible || o.foe) known = true; if (i % 60 === 0) trail += `${q.pos.x.toFixed(4)},${q.pos.z.toFixed(4)},${q.yaw.toFixed(4)};`; } return { known, trail }; };
  let known = 0, same = 0; for (let s = 1; s <= 8; s++) { const a = go(0, -16, s), b = go(17, 5, s); if (a.known || b.known) known++; if (a.trail === b.trail) same++; } ok(!known, `behind a wall and silent: never noticed (${known} of 8)`); ok(same === 8, `and it changes nothing at all in what the bot does, wherever they stand (${same} of 8 the same)`);
}
{ // running behind the same wall can be heard, but only roughly
  const m = bot(yard, 3), p = m.pawns[0]; put(p, -20, 0, -15, -Math.PI / 2); put(m.pawns[1], 0, 0, 0); p.intent.mz = 1; p.intent.sprint = true; let heard = false, seen = false; for (let i = 0; i < 180; i++) { m.step(); m.events.length = 0; const c = (m.brains[1] as any).o.contacts[0]; heard ||= c.heard > 0; seen ||= c.known; } ok(heard && !seen, 'running behind it is heard, not seen');
}
{ // straight behind, silent, in the open
  const m = bot(testWorld(), 5); put(m.pawns[0], 0, 0, 30); put(m.pawns[1], 0, 0, 0, 0); let known = false; for (let i = 0; i < 20; i++) { m.step(); m.events.length = 0; known ||= (m.brains[1] as any).o.contacts[0].known; } ok(!known, 'someone silent straight behind is not noticed before the bot turns round');
}
{ // in front, in the open: noticed, but not at once, and the recruit is slower
  const when = (d: 'recruit' | 'elite', facing: boolean) => { let sum = 0; for (let s = 1; s <= 12; s++) { const m = bot(testWorld(), s, d), p = m.pawns[0]; p.inv.weapons[0] = { id: 'falcon', mag: 30, attach: {}, mode: 'auto' }; p.held = 0; put(m.pawns[1], 0, 0, 0, 0); let i = 0; for (; i < 1200; i++) { const q = m.pawns[1], y = q.yaw; put(p, q.pos.x - Math.sin(y) * 40, 0, q.pos.z - Math.cos(y) * 40, facing ? y + Math.PI : y); p.health = 100; m.step(); if (m.events.some(e => e.k === 'shot')) break; m.events.length = 0; } sum += i / 60; } return sum / 12; }, a = when('recruit', true), b = when('elite', true), c = when('elite', false); ok(b > 0.3 && b < 2.5 && a > b * 1.3 && a < 5, `someone armed, 40 m off in the middle of its view and facing it, draws the first shot after ${b.toFixed(2)} s from an elite, ${a.toFixed(2)} s from a recruit (${c.toFixed(1)} s from an elite short of gear if they look away)`);
}
{ // the view never snaps
  const m = bot(testWorld(), 9), p = m.pawns[0], q = m.pawns[1]; let most = 0, was = 0; put(q, 0, 0, 0); for (let i = 0; i < 1800; i++) { const a = i / 90; put(p, Math.sin(a) * 25, 0, Math.cos(a) * 25); p.health = 100; q.inv.ammo.medium = 90; was = q.yaw; m.step(); m.events.length = 0; most = Math.max(most, Math.abs(Math.atan2(Math.sin(q.yaw - was), Math.cos(q.yaw - was))) * 60); } ok(most > 0.5 && most < 9, `fastest turn of an elite ${most.toFixed(1)} rad/s`);
}
