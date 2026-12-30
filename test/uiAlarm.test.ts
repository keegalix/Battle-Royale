// The four pieces round the minimap: which one lights, how far, how long.
import { near, ok } from './check.ts';
import { put, testMatch, testWorld } from './coreWorld.ts';
import { Alarm, ALARM, sideOf } from '../src/ui/alarm.ts';
const m = testMatch(testWorld()), [me, b] = m.pawns, a = new Alarm(), dt = 1 / 60; put(me, 100, 0, -50); const NAME = ['N', 'E', 'S', 'W'];
const shot = (deg: number, d: number, o: object = {}): any => { const t = deg * Math.PI / 180; return { k: 'shot', who: b.id, weapon: 'falcon', x: me.pos.x + Math.sin(t) * d, y: me.pos.y, z: me.pos.z - Math.cos(t) * d, dx: 0, dy: 0, dz: 1, quiet: false, ...o }; };
const run = (ev: any[], secs = 0.1) => { for (let t = 0, i = 0; t < secs - 1e-9; t += dt, i++) a.update(me, i ? [] : ev, dt); return a.k; }, lit = (ev: any[]) => { a.clear(); return run(ev).map((k, i) => k > 0 ? NAME[i] : '').join(''); };
// ---- 16 directions, several headings and distances
{ let bad = 0, many = 0; for (const yaw of [0, 0.7, 1.57, 3, -2.2]) for (const d of [5, 60, 200, 340]) for (let i = 0; i < 16; i++) { me.yaw = me.intent.yaw = yaw; const deg = i * 22.5 + 1, want = NAME[Math.round(deg / 90) % 4], got = lit([shot(deg, d)]); many++; if (got !== want) bad++; } ok(!bad, `${many} shots each light the one nearest piece, whichever way the player looks`); }
ok(sideOf(0, -1) === 0 && sideOf(1, 0) === 1 && sideOf(0, 1) === 2 && sideOf(-1, 0) === 3, 'north is -z, east is +x');
// ---- what counts
ok(lit([shot(0, 355)]) === '', 'nothing beyond 350 m'); ok(lit([shot(0, 20, { who: me.id })]) === '', 'not the own shots'); ok(lit([shot(90, 300, { weapon: 'kestrel' })]) === '', 'a pistol at 300 m is not heard'); ok(lit([shot(90, 100, { quiet: true })]) === '' && lit([shot(90, 30, { quiet: true })]) === 'E', 'a suppressed rifle only close by');
ok(lit([{ k: 'step', who: b.id, surface: 'grass', loud: 1, x: 101, y: 0, z: -50 }, { k: 'door', id: 0, open: true, x: 101, y: 0, z: -50 }]) === '', 'steps and doors do not count'); const boom = { k: 'boom', by: -1, x: 100, y: 0, z: 10 }; ok(lit([boom]) === 'S', 'a blast does'); ok(lit([{ k: 'vehicle', what: 'crash', id: 0, who: b.id, power: 1, x: 40, y: 0, z: -50 }]) === 'W' && lit([{ k: 'vehicle', what: 'crash', id: 0, who: me.id, power: 1, x: 40, y: 0, z: -50 }]) === '', 'so does a crash, unless it is the own one');
ok(lit([{ ...boom, by: me.id }]) === '' && lit([{ ...boom, by: b.id }]) === 'S', 'the own grenade does not, someone else\'s does');
ok(lit([shot(10, 50), shot(200, 80)]) === 'NS', 'two fights light two pieces');
// ---- strength and time
a.clear(); const close = run([shot(0, 15)], 0.2)[0]; a.clear(); const far = run([shot(0, 320)], 0.2)[0]; ok(close > 0.9 && far > 0.3 && far < 0.5, `closer is stronger: ${close.toFixed(2)} at 15 m, ${far.toFixed(2)} at 320 m`);
a.clear(); run([shot(0, 15)], ALARM.out + dt); near(a.k[0], close, 0.01, 'out within 0.08 s'); run([], 0.45); near(a.k[0], close, 0.01, 'stays'); run([], 0.35); ok(a.k[0] > 0.2 && a.k[0] < close, 'then goes back'); run([], 0.4); ok(a.k[0] === 0, 'all the way');
{ a.clear(); let least = 1; for (let i = 0; i < 180; i++) { a.update(me, i % 6 ? [] : [shot(0, 60 + i % 5)], dt); if (i > 8) least = Math.min(least, a.k[0]); } ok(least > 0.85, `automatic fire holds it out without flicker: never under ${least.toFixed(2)}`); }
me.state = 'plane'; ok(run([shot(0, 20)]).every(k => !k), 'nothing in the plane'); me.state = 'ground'; run([shot(0, 20)]); a.clear(); ok(a.k.every(k => !k), 'cleared for a new match');
