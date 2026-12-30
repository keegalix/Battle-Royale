// No building has a place where someone gets in and not out again, or a ledge in a roof hut without a way to it. See buildingsPockets.ts.
import { BUILDING_TYPES } from '../src/shared/buildings.ts';
import { ok } from './check.ts';
import { pockets, variants, type Spot } from './buildingsPockets.ts';
let plans = 0, places = 0; const shut: string[] = [], hut: string[] = [], f = (n: string, l: Spot[]) => l.map(q => `${n} at ${q.x.toFixed(1)},${q.y.toFixed(1)},${q.z.toFixed(1)}`);
for (const t of BUILDING_TYPES.filter((t => t === 'office' || t === 'apartment'))) for (let v = 0; v < variants(t); v++) { const r = pockets(t, v); plans++; places += r.places; shut.push(...f(`${t} ${v}`, r.shut)); hut.push(...f(`${t} ${v}`, r.hut)); }
ok(!shut.length, `${plans} plans, ${places} places reached, no way out of ${shut.length} ${shut.slice(0, 12).join(' | ')}`); ok(!hut.length, `${hut.length} ledges without a way in roof huts ${hut.slice(0, 12).join(' | ')}`);
