// Faults found in the review, kept from coming back: a fair end when the last two go together, taking what is useful, crates in the water, a full pack.
import { emptyInventory, haul, useful } from '../src/sim/inventory.ts';
import type { Stack } from '../src/shared/types.ts';
import { findPrompts } from '../src/input/interact.ts';
import { put, run, testMatch, testWorld } from './coreWorld.ts';
let bad = 0, n = 0; const ok = (c: boolean, t: string) => { n++; if (!c) { bad++; console.log('FAIL', t); } };
const w = testWorld();
for (const owner of [0, 1]) for (const both of [true, false]) {
  const m = testMatch(w, { players: 2 }), [a, b] = m.pawns; put(a, 0, 0, 0); put(b, 2, 0, 0); a.health = 5; b.health = both ? 5 : 100000;
  m.grenades.push({ id: 9999, kind: 'frag', owner, pos: { x: 1, y: 0.1, z: 0 }, prev: { x: 1, y: 0.1, z: 0 }, vel: { x: 0, y: 0, z: 0 }, fuse: 0.05, bounces: 0 } as any); const ev = run(m, 1);
  ok(m.phase === 'over' && ev.filter(e => e.k === 'end').length === 1, 'the match ends, once');
  if (both) ok(m.winner === -1 && a.place === 2 && b.place === 2 && b.state === 'dead', `both out in one blast: nobody wins (${m.winner}, ${a.place}, ${b.place})`); else ok(m.winner === 1 && b.place === 1 && a.place === 2, 'one out: the other wins');
}
{ const m = testMatch(w, { players: 2 }), [a, b] = m.pawns; put(a, 500, 0, 0); put(b, 520, 0, 0); a.health = b.health = 3; Object.assign(m.zone, { phase: 'shrink', left: 60, x: 0, z: 0, r: 50, nr: 40, nx: 0, nz: 0, dps: 5 }); run(m, 3); ok(m.winner === -1, 'both out by the circle in one step: nobody wins'); }
// everything within reach
const gun = (id: any, attach: any = {}) => ({ id, count: 1, weapon: { id, mag: 5, attach, mode: 'single' } }) as Stack, one = (id: any, count = 1) => ({ id, count }) as Stack;
{ const m = testMatch(w), p = m.pawns[0]; p.inv = emptyInventory(); p.inv.weapons[0] = { id: 'falcon', mag: 20, attach: { sight: 'scope4' }, mode: 'auto' } as any; p.held = 0;
  const l = [gun('wasp'), gun('marsh'), one('vest1'), one('vest3'), one('vest2'), one('helmet2'), one('helmet1'), one('pack1'), one('pack3'), one('medium', 60)], got = haul(p, l).map(q => l[q.at].id as string);
  ok(got.filter(i => i === 'wasp' || i === 'marsh').length === 1, 'one gun for the one free place ' + got); ok(got.includes('vest3') && !got.includes('vest1') && !got.includes('vest2'), 'the best vest only'); ok(got.includes('helmet2') && !got.includes('helmet1'), 'the best helmet only'); ok(got[0] === 'pack3' && !got.includes('pack1'), 'the best pack, first'); ok(got.includes('medium'), 'ammo too');
  ok(p.inv.weapons[0]!.id === 'falcon' && !p.inv.weapons[1] && !p.inv.vest && p.inv.ammo.medium === 0, 'working it out changes nothing');
  // and through the rules, the way the backpack sends it
  put(p, 0, 0, 0); const c = m.addCrate({ kind: 'death', x: 0.5, y: 0, z: 0, yaw: 0, items: l.map(s => ({ ...s })), name: 'x', falling: false }), gone: number[] = [];
  for (const q of haul(p, c.items)) { p.intent.actions.push({ k: 'take', crate: c.id, index: q.at - gone.filter(k => k < q.at).length }); if (q.all) gone.push(q.at); } run(m, 0.1);
  ok(p.inv.weapons.some(g => g?.id === 'falcon') && p.inv.weapons.filter(Boolean).length === 2, 'the gun in hand stays'); ok(p.inv.vest?.id === 'vest3' && p.inv.helmet?.id === 'helmet2' && p.inv.pack === 'pack3', `dressed in the best (${p.inv.vest?.id} ${p.inv.helmet?.id} ${p.inv.pack})`); ok(p.inv.ammo.medium === 60, 'and the ammo is there'); ok(!c.items.some(s => useful(p, s)), 'nothing useful is left behind: ' + c.items.map(s => s.id)); ok(m.items.size === 0, 'nothing was thrown away');
}
// a crate that floats
{ const sea = testWorld({ ground: () => -8, water: () => 0 }), m = testMatch(sea), p = m.pawns[0]; put(p, 0, -1.2, 0); run(m, 1); ok(p.state === 'swim', 'swimming'); const c = m.addCrate({ kind: 'death', x: p.pos.x, y: -0.2, z: p.pos.z - 0.9, yaw: 0, items: [one('bandage', 3), gun('wasp')], name: 'Otter', falling: false });
  const l = findPrompts(m, p, []); ok(l.some(q => q.action.k === 'take'), 'it can be searched from the water'); p.intent.actions.push({ k: 'take', crate: c.id, index: 1 }, { k: 'take', crate: c.id, index: 0 }); run(m, 1); ok(p.inv.heals.bandage === 3 && p.inv.weapons[0]?.id === 'wasp' && !m.crates.has(c.id), 'and emptied'); ok(p.state === 'swim', 'still swimming'); }
{ const m = testMatch(w), p = m.pawns[0]; put(p, 0, 0, 0); p.inv.pack = 'pack3'; p.inv.ammo.medium = 200; p.inv.ammo.heavy = 100; p.inv.ammo.light = 200; p.intent.actions.push({ k: 'drop', id: 'pack3', count: 1 }); const ev = run(m, 0.1); ok(p.inv.pack === 'pack3' && ev.some(e => e.k === 'notice'), 'a pack too full to take off says so'); }
console.log(`${n} checks`); process.exit(bad ? 1 : 0);
