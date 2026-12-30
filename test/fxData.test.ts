// Every weapon has a flash, smoke and a case, bigger guns bigger ones, and the pools stay within what the frame budget allows.
import { ok } from './check.ts';
import { HEAT, MOST, MUZZLE } from '../src/render/fx/data.ts';
import { WEAPONS, WEAPON_INFO } from '../src/shared/items.ts';
ok(WEAPONS.every(w => MUZZLE[w] && MUZZLE[w].star > 0 && MUZZLE[w].puff > 0 && MUZZLE[w].light > 0 && MUZZLE[w].brass.length === 2), 'every weapon has flash, smoke, light and a case');
const mean = (c: string, k: 'star' | 'puff') => { const l = WEAPONS.filter(w => WEAPON_INFO[w].cls === c); return l.reduce((s, w) => s + MUZZLE[w][k], 0) / l.length; };
ok(mean('shotgun', 'puff') > mean('smg', 'puff') && mean('sniper', 'star') > mean('pistol', 'star'), 'size follows the class');
ok(WEAPONS.every(w => MUZZLE[w].heat > HEAT.cold), 'a single shot is enough to make every barrel smoke');
ok(MOST.puffs[0] < MOST.puffs[2] && MOST.puffs[2] * 80 + MOST.chips[2] * 20 < 80000, 'fewer on low quality, few triangles at most');
