// The shared table of how far things are heard.
import { ok } from './check.ts';
import { loudness, LOUD, noiseOf, SHOT_RANGE, type Noise } from '../src/shared/hearing.ts';
import { WEAPONS, WEAPON_INFO } from '../src/shared/items.ts';
import type { SimEvent } from '../src/shared/types.ts';
const n: Noise = { kind: 'other', range: 0, who: -1, x: 0, y: 0, z: 0 };
for (const w of WEAPONS) { ok(SHOT_RANGE[WEAPON_INFO[w].cls] > 0, `${w} has a range`); const e = { k: 'shot', who: 3, weapon: w, x: 10, y: 0, z: 0, dx: 0, dy: 0, dz: -1, quiet: false } as SimEvent; ok(noiseOf(e, n) && n.kind === 'shot' && n.who === 3 && LOUD[n.kind], `${w} is loud`); const r = n.range; noiseOf({ ...e, quiet: true } as SimEvent, n); ok(n.range < r * 0.3, `${w} suppressed is much quieter`); }
ok(!noiseOf({ k: 'notice', text: 'x' }, n), 'a notice is silent');
noiseOf({ k: 'boom', x: 0, y: 0, z: 0 }, n); ok(loudness(n, 0, 0, 0) === 1 && loudness(n, n.range + 1, 0, 0) === 0 && loudness(n, n.range / 2, 0, 0) > 0.4, 'fades with distance');
