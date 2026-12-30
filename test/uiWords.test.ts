// The parts of the interface that need no browser: best results, sentences, settings as data, bullet drop.
import { near, ok } from './check.ts';
import { add, clean as cleanBest, NOTHING } from '../src/ui/records.ts';
import { change, part, TABS } from '../src/ui/options.ts';
import { outStory, outText, LEVEL, TIME_NAME } from '../src/ui/words.ts';
import { dropAt, dropMarks } from '../src/ui/drops.ts';
import { bearing, clock, nth, plural, wind } from '../src/ui/dom.ts';
import { clean, DEFAULTS, LIMITS, TIMES } from '../src/input/settings.ts';
import { DIFFICULTIES } from '../src/shared/types.ts';
import { testMatch, testWorld } from './coreWorld.ts';
// ---- bests
const r = { place: 12, of: 50, kills: 3, damage: 240, time: 600, level: 'regular' as const, won: false }; let b = add(NOTHING, r); ok(!b.beat.length && b.best.games === 1 && b.best.place === 12, 'the first match sets the bests and beats none'); b = add(b.best, { ...r, place: 1, kills: 2, time: 900, won: true }); ok(b.beat.join() === 'place,time' && b.best.wins === 1 && b.best.kills === 3 && b.best.total === 5, 'a better one says what it beat'); ok(!add(b.best, r).beat.length && add(b.best, r).best.place === 1, 'a worse one keeps the bests');
ok(cleanBest({ games: 'x', kills: -4 }).games === 0 && cleanBest(null).place === 0 && cleanBest(b.best).kills === 3, 'a damaged file is no trouble');
// ---- settings
{ const all = TABS.flatMap(t => t.list.map(o => o.key as string)), want = Object.keys(DEFAULTS).filter(k => k !== 'keys' && k !== 'pad'); ok(want.every(k => all.includes(k)) && all.length === want.length, `every setting is on the page, once: ${all.length}`);
  let bad = 0; for (const t of TABS) for (const o of t.list) { const s = clean({}), w = s as any; if (!o.show(w[o.key]) || !o.why) bad++; for (const d of [1, -1] as const) for (let i = 0; i < 400; i++) { change(s, o, d); if (!o.of) { const l = LIMITS[o.key as 'fov']; if (w[o.key] < l[0] || w[o.key] > l[1] || part(s, o) < 0 || part(s, o) > 1) bad++; } } if (JSON.stringify(clean(JSON.parse(JSON.stringify(s)))) !== JSON.stringify(s)) bad++; } ok(!bad, 'stepping each one all the way both ways stays legal and survives saving'); }
ok(DIFFICULTIES.every(d => LEVEL[d][1].endsWith('.')) && TIMES.every(t => TIME_NAME[t][0]), 'words for every difficulty and hour');
// ---- sentences
const out = { k: 'out' as const, who: 0, by: 1, head: true, left: 10, distance: 88 }; ok(outStory({ ...out, how: 'falcon' }, 'Moth') === 'Moth got you with a Falcon AR, in the head, from 88 m', outStory({ ...out, how: 'falcon' }, 'Moth')); ok(outStory({ ...out, by: -1, how: 'zone' }, null) === 'The circle caught you' && outText('zone', false) === 'was caught outside the circle', 'the circle'); for (const how of ['zone', 'fall', 'drown', 'vehicle', 'explosion', 'melee', 'frag', 'condor'] as const) if (!outText(how, true) || !outText(how, false) || !outStory({ ...out, how }, null)) ok(false, how);
ok([1, 2, 3, 4, 11, 12, 13, 21, 50].map(nth).join() === '1st,2nd,3rd,4th,11th,12th,13th,21st,50th' && plural(1, 'win') === '1 win' && plural(2, 'match', 'matches') === '2 matches' && clock(65.2) === '1:06', 'numbers'); ok(bearing(0) === 0 && Math.round(bearing(-Math.PI / 2)) === 90 && wind(90) === 'east' && wind(359) === 'north', 'yaw to compass');
// ---- drop marks against bullets really fired
{ const m = testMatch(testWorld()), fov = 2 * Math.atan(Math.tan(35 * Math.PI / 180) / 8) * 180 / Math.PI, half = 400; const D = 400, v = 900; let y = 0, vy = 0, x = 0; const dt = 1 / 60; while (x < D) { vy -= 9.81 * dt; y += vy * dt; x += v * dt; } near(dropAt(v, D, fov, half), -y / x / Math.tan(fov * Math.PI / 360) * half, 1, 'the mark for 400 m is where the bullet is, in pixels'); void m;
  const l = dropMarks(v, fov, half, 8); ok(l.length > 1 && l.every((e, i) => !i || e.y - l[i - 1].y >= 7.9) && l[l.length - 1].d <= 800, 'marks at ' + l.map(e => `${e.d} m ${e.y.toFixed(0)} px`).join(', ')); ok(!dropMarks(900, 70, 400, 8).length, 'none without magnification'); }
