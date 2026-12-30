// Healing with sense, smoke now and then, and who goes for a supply crate: two matches at two levels.
import { ok } from './check.ts';
import { newMatch } from './botsLib.ts';
import { createWorld } from '../src/world/index.ts';
import { WEAPON_INFO } from '../src/shared/items.ts';
const w = createWorld(); let heals = 0, bad = 0, dry = 0, cut = 0, smokes = 0, crates = 0, opened = 0, near = 0, ran = 0, crowd = 0, watched = 0;
for (const [seed, level] of [[1, 'regular'], [2, 'regular'], [1, 'elite'], [3, 'elite'], [2, 'veteran']] as const) {
  const m = newMatch(w, seed, level), was: string[] = [], run = new Set<number>(), eye = new Set<number>(); let id = -1, n = 0; const count = () => { if (id < 0) return; near += n; ran += run.size; watched += eye.size; run.clear(); eye.clear(); };
  while (m.phase !== 'over') {
    for (const p of m.pawns) was[p.id] = p.busy.k; m.step(); const drop = (m.brains[0] as any).o.office.drop; if (drop && drop.id !== id) { count(); id = drop.id; n = drop.near; } if (drop) { if (drop.going > Math.max(1, drop.near / 3)) crowd++; for (const b of m.brains as any[]) if (b.errand.id === id) { if (b.errand.role === 'run') run.add(b.o.me.id); else if (b.errand.role === 'watch') eye.add(b.o.me.id); } }
    for (const e of m.events) if (e.k === 'smoke') smokes++; else if (e.k === 'supply') { if (e.what === 'landed') crates++; if (e.what === 'opened') opened++; } else if (e.k === 'healStart') {
      heals++; const p = m.pawns[e.who], o = (m.brains[e.who] as any).o, g = p.held >= 0 && p.held < 3 ? p.inv.weapons[p.held as 0] : null; if (was[p.id] === 'reload') cut++; if (g && !g.mag && p.inv.ammo[WEAPON_INFO[g.id].ammo]) dry++;
      if (m.pawns.some(q => q !== p && q.state !== 'dead' && m.time - Math.max(o.contacts[q.id].seen, o.contacts[q.id].heard) < 10 && Math.hypot(q.pos.x - p.pos.x, q.pos.z - p.pos.z) < 120 && w.clear({ x: q.pos.x, y: q.pos.y + 1.55, z: q.pos.z }, { x: p.pos.x, y: p.pos.y + 0.9, z: p.pos.z }))) bad++; } m.events.length = 0;
  } count();
}
ok(!cut, `no healing in the middle of a reload (${heals} heals)`); ok(!dry, 'none with an empty gun and rounds for it'); ok(bad / heals < 0.2, `${(bad / heals * 100).toFixed(0)}% begun where someone they had noticed could see them, under 20%`); ok(smokes > 0, `smoke was used (${smokes} times)`);
ok(crates >= 12 && opened >= crates * 0.5, `${crates} crates came down, ${opened} were opened`); ok(!crowd, `never more than a third of those near ran for one at the same time (${near} near, ${ran} ran in all, ${watched} lay in wait)`);
