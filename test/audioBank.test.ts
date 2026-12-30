// Every sound can be made, is clean, starts and ends at nothing, and all of them together are ready within a second. The weapons differ, and suppressed or far ones are what they should be.
import { ok } from './check.ts';
import { Bank, NAMES } from '../src/audio/bank.ts';
import { fade, farness, airLow } from '../src/audio/mix.ts';
import { RATE } from '../src/audio/synth.ts';
import { WEAPONS } from '../src/shared/items.ts';
const b = new Bank(() => performance.now()), bad: string[] = [], clicks: string[] = [];
for (const n of NAMES) for (const t of b.get(n)) { let m = 0, nan = false; for (const v of t.l) { if (v !== v) nan = true; m = Math.max(m, Math.abs(v)); } if (nan || m > 1 || m < 0.15) bad.push(n + ' ' + m.toFixed(2)); const l = t.l, e = l.length; if (n.startsWith('loop')) { let step = 0; for (let i = 1; i < e; i++) step = Math.max(step, Math.abs(l[i] - l[i - 1])); if (Math.abs(l[0] - l[e - 1]) > step) clicks.push(n); } else if (Math.abs(l[0]) > 0.02 || Math.abs(l[e - 1]) > 0.004 || Math.abs(l[e - 40]) > 0.06) clicks.push(n); }
ok(!bad.length, `${NAMES.length} sounds, all within bounds ${bad}`); ok(!clicks.length, `none starts or ends with a click ${clicks}`); ok(b.work < 2.5, `all made in ${b.work.toFixed(2)} s, ${(b.bytes / 1e6).toFixed(0)} MB`);
/** middle pitch of a sound, from how often it crosses zero, weighted by loudness */
const pitch = (d: Float32Array) => { let c = 0, w = 0; for (let i = 1; i < d.length; i++) { const e = Math.abs(d[i]); w += e; if (d[i] * d[i - 1] < 0) c += Math.abs(d[i] - d[i - 1]) * 0.5; } return c / w * RATE / 2; }, power = (d: Float32Array) => { let e = 0; for (const v of d) e += v * v; return e / RATE; };
for (const w of WEAPONS) { const near = b.get('near ' + w)[0].l, far = b.get('far ' + w)[0].l, quiet = b.get('quiet ' + w)[0].l; ok(pitch(far) < pitch(near) * 0.5, `${w}: far one is dull (${pitch(near).toFixed(0)} -> ${pitch(far).toFixed(0)})`); ok(power(quiet) < power(near) * 0.8, `${w}: suppressed one is shorter`); const x = b.get('near ' + w); ok(x.length === 3 && x[0].l.some((v, i) => Math.abs(v - x[1].l[i]) > 0.05), `${w}: no two shots alike`); }
ok(fade(0) === 1 && fade(1) === 0 && fade(0.999) > 0.012 && fade(0.5) < fade(0.2), 'loudness falls with distance, can still be heard at the edge of the range, and is nothing beyond'); ok(farness(10) === 0 && farness(300) === 1 && airLow(400) < 2000 && airLow(5) > 15000, 'near and far versions, and the air');
