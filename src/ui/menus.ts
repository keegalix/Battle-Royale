// All the menus: start, before a match, units, pause, settings, controls, out, results.
import { DIFFICULTIES, type MatchState, type Pawn } from '../shared/types.ts';
import { OUTFITS } from '../shared/outfits.ts';
import type { Device, UiHost } from '../shared/view.ts';
import type { BrInput, Menu } from '../input/index.ts';
import { FIXED_CONTROLS, listFor, padOf, reset } from '../input/bindings.ts';
import { DEFAULTS, TIMES } from '../input/settings.ts';
import { bar, clock, flag, h, html, nth, plural, show, text, type Kid } from './dom.ts';
import { g, glyph, refresh } from './glyphs.ts';
import { can, type Acts, type Nav } from './nav.ts';
import { change, part, TABS, type Option } from './options.ts';
import { PadView } from './padview.ts';
import { unitPicture } from './pictures.ts';
import { loadBest, type Result } from './records.ts';
import { LEVEL, TIME_NAME } from './words.ts';

export interface Page { el: HTMLElement; open(): void; tick?(dt: number, u: Menu): boolean | void; back?(): void }
export interface Kit { host: UiHost; input: BrInput; nav: Nav; go(page: string): void; say(t: string): void }
const button = (label: string, key: string, a: Acts, cls = '') => can(h('button', 'btn ' + cls, h('b', '', label)), key, a), keys = (...l: [string, string][]) => html('footer', 'keys', l.map(([k, t]) => `<span>${k.split(' ').map(g).join('')}${t}</span>`).join(''));
const sheet = (cls: string, title: string, ...kids: Kid[]) => h('section', 'sheet ' + cls, html('header', '', `<h1>${title}</h1>`), ...kids);

export function home(k: Kit): Page {
  const best = h('p', 'best'), list = h('nav', 'homelist', button('Play', 'play', { ok: () => k.go('setup') }), button('Choose unit', 'units', { ok: () => k.go('units') }), button('Settings', 'settings', { ok: () => k.go('settings') }), button('Controls', 'controls', { ok: () => k.go('controls') }), k.host.canQuit && button('Quit', 'quit', { ok: () => k.host.quit() })), unit = h('p', 'homeunit'), pic = h<HTMLImageElement>('img'), el = h('section', 'home', html('h1', 'title', 'Battle<br>Royale'), list, best), side = h('div', 'homeside', pic, unit), all = h('div', 'homeall', el, side, keys(['ok', 'Choose'])); pic.alt = '';
  return { el: all, open() { const b = loadBest(), o = OUTFITS.find(q => q.id === k.host.settings.outfit)!; text(best, b.games ? `Best: ${nth(b.place)} place, ${plural(b.kills, 'elimination')}. ${plural(b.games, 'match', 'matches')}, ${plural(b.wins, 'win')}.` : '49 others, one island, one winner.'); unit.replaceChildren(h('b', '', o.name), h('span', '', o.country)); pic.src = unitPicture(OUTFITS.indexOf(o), false); k.nav.enter(list, lastHome); }, tick() { lastHome = k.nav.cur?.dataset.k ?? lastHome; } };
}
let lastHome = 'play';
const SKY: Record<string, string> = { random: 'conic-gradient(from 200deg,#f1dcb8,#6fb0bf,#f1c48c,#c76a48,#1b2a4d,#f1dcb8)', cycle: 'linear-gradient(90deg,#1b2a4d,#f3b897 28%,#7fbccb 50%,#f0a868 74%,#1b2a4d)', morning: 'linear-gradient(#7fb0c4,#f4d9c4)', day: 'linear-gradient(#4f9fc0,#dfeadf)', golden: 'linear-gradient(#7fb0ac,#f6cf8e)', dusk: 'linear-gradient(#3b4270,#e07a50)', night: 'linear-gradient(#0c1736,#33477a)' };
export function setup(k: Kit): Page {
  const s = k.host.settings, levels = h('div', 'levels'), times = h('div', 'times'), what = h('p', 'what'), who = h('div', 'who'), draw = () => { [...levels.children].forEach((e, i) => flag(e, 'sel', DIFFICULTIES[i] === s.difficulty)); [...times.children].forEach((e, i) => flag(e, 'sel', TIMES[i] === s.time)); text(what, TIME_NAME[s.time][1]); const o = OUTFITS.find(q => q.id === s.outfit)!, p = h<HTMLImageElement>('img'); p.alt = ''; p.src = unitPicture(OUTFITS.indexOf(o), true); who.replaceChildren(p, h('p', '', h('b', '', o.name), h('small', '', o.country)), html('span', '', g('alt2') + 'Change')); refresh(who, k.input.device, s); };
  const pick = (key: 'difficulty' | 'time', v: string) => { (s as any)[key] = v; k.host.save(); draw(); }, step = (key: 'difficulty' | 'time', l: readonly string[], d: number) => { const i = l.indexOf(s[key]) + d; if (i < 0 || i >= l.length) return; pick(key, l[i]); };
  for (const d of DIFFICULTIES) { const e = h('div', 'level', h('b', '', LEVEL[d][0]), h('p', '', LEVEL[d][1])); e.addEventListener('click', () => pick('difficulty', d)); levels.append(e); } for (const t of TIMES) { const i = h('i'), e = h('div', 'time', i, h('b', '', TIME_NAME[t][0])); i.style.background = SKY[t]; e.addEventListener('click', () => pick('time', t)); times.append(e); }
  can(levels, 'levels', { side: d => step('difficulty', DIFFICULTIES, d) }); can(times, 'times', { side: d => step('time', TIMES, d) }); const go = button('Take off', 'start', { ok: () => { k.host.save(); k.host.start(); } }, 'go'); go.dataset.first = '';
  // clicking a choice picks that one; the row itself only steps from the stick and the arrows
  for (const e of [levels, times]) e.addEventListener('click', x => { if ((x.target as Element).closest('.level,.time')) x.stopPropagation(); });
  return { el: sheet('setup', 'Before you jump', h('h2', '', 'Difficulty'), levels, h('h2', '', 'Time of day'), times, what, h('div', 'setgo', go, who), keys(['ok', 'Take off'], ['dirs', 'Change'], ['alt2', 'Unit'], ['bye', 'Back'])), open() { draw(); k.nav.enter(this.el); }, tick(_d, u) { if (u.alt2) k.go('units'); } };
}
export function units(k: Kit): Page {
  const s = k.host.settings, grid = h('div', 'units'), big = h<HTMLImageElement>('img'), name = h('h2'), land = h('p', 'land'), look = h('p', 'look'), el = sheet('unitsheet', 'Choose your unit', h('div', 'unitcols', grid, h('div', 'unitbig', big, h('div', '', name, land, look))), keys(['ok', 'Wear it'], ['bye', 'Back'])); big.alt = ''; let made = false;
  const see = (i: number) => { const o = OUTFITS[i]; big.src = unitPicture(i, false); text(name, o.name); text(land, o.country); text(look, o.look[0].toUpperCase() + o.look.slice(1).replace(/;/g, ',') + '.'); }, draw = () => [...grid.children].forEach((e, i) => flag(e, 'sel', OUTFITS[i].id === s.outfit));
  return { el, open() { if (!made) { made = true; OUTFITS.forEach((o, i) => { const p = h<HTMLImageElement>('img'); p.alt = ''; p.src = unitPicture(i, true); grid.append(can(h('div', 'unit', p, h('b', '', o.name), h('small', '', o.country)), o.id, { focus: () => see(i), ok: () => { s.outfit = o.id; k.host.save(); draw(); } })); }); } draw(); k.nav.enter(grid, s.outfit); } };
}
export function pause(k: Kit): Page & { reason(t: string): void } {
  const note = h('p', 'note'), list = h('nav', 'homelist'), sure = h('nav', 'homelist'), status = h('p', 'best'), el = h('section', 'home paused', html('h1', '', 'Paused'), note, list, sure, status, keys(['ok', 'Choose'], ['bye', 'Go on'])); let asking = false;
  const ask = (v: boolean) => { asking = v; show(list, !v); show(sure, v); k.nav.enter(v ? sure : list, v ? 'stay' : 'resume'); }; list.append(button('Go on', 'resume', { ok: () => k.host.resume() }), button('Settings', 'settings', { ok: () => k.go('settings') }), button('Controls', 'controls', { ok: () => k.go('controls') }), button('Leave the match', 'leave', { ok: () => ask(true) })); sure.append(h('p', 'askp', 'Leave now? This match will not count.'), button('Stay', 'stay', { ok: () => ask(false) }), button('Leave', 'yes', { ok: () => k.host.toMenu() }));
  return { el, reason(t) { text(note, t); show(note, !!t); }, open() { ask(false); }, back() { if (asking) ask(false); else k.host.resume(); }, tick() { const m = (k as any).match as MatchState | null; if (m) text(status, `${m.alive} left, ${clock(m.time)} played`); } };
}
export function settings(k: Kit): Page {
  const s = k.host.settings, tabs = h('div', 'tabs'), list = h('div', 'opts'), why = h('p', 'why'), el = sheet('settings', 'Settings', tabs, list, why, keys(['dirs', 'Change'], ['tabL tabR', 'Sections'], ['alt', 'Back to normal'], ['bye', 'Back'])); let at = 0;
  const row = (o: Option) => { const v = h('output'), b = h('i'), e = h('div', 'opt', h('span', '', o.name), h('div', 'val', html('button', 'st', '<svg viewBox="0 0 16 16"><path d="M10.500 2 4.500 8l6 6"/></svg>'), h('div', '', v, part(s, o) >= 0 ? h('div', 'mini-bar', b) : null), html('button', 'st', '<svg viewBox="0 0 16 16"><path d="m5.500 2 6 6-6 6"/></svg>'))); const [l, r] = e.querySelectorAll<HTMLElement>('.st'); l.dataset.d = '-1'; r.dataset.d = '1'; const draw = () => { text(v, o.show(s[o.key])); if (part(s, o) >= 0) bar(b, part(s, o)); }; draw(); return can(e, o.key, { side(d) { change(s, o, d); draw(); k.host.save(); }, ok() { change(s, o, 1); draw(); k.host.save(); }, alt() { (s as any)[o.key] = DEFAULTS[o.key]; draw(); k.host.save(); }, focus: () => text(why, o.why) }); };
  const draw = (key?: string) => { [...tabs.children].forEach((e, i) => flag(e, 'sel', i === at)); list.replaceChildren(...TABS[at].list.map(row)); k.nav.enter(list, key); }; TABS.forEach((t, i) => { const e = h('button', 'tab', t.name); e.addEventListener('click', () => { at = i; draw(); }); tabs.append(e); });
  return { el, open() { draw(); }, tick(_d, u) { if (u.tabL || u.tabR) { at = (at + (u.tabR ? 1 : TABS.length - 1)) % TABS.length; draw(); k.nav.sound('move'); } } };
}
export function controls(k: Kit): Page {
  const s = k.host.settings, view = new PadView(), tabs = h('div', 'tabs'), list = h('div', 'binds'), note = h('p', 'why'), el = sheet('controls', 'Controls', tabs, h('div', 'ctl', view.el, list), note, keys(['ok', 'Change'], ['tabL tabR', 'Controller or keys'], ['alt2', 'All back to normal'], ['bye', 'Back'])); let dev: Device = 'pad', wait: HTMLElement | null = null;
  const GROUP = { foot: 'On foot', drive: 'Driving', any: 'Always' } as const, say = (t: string, warm = false) => { text(note, t); flag(note, 'warm', warm); };
  const start = (id: string, name: string, e: HTMLElement) => { if (FIXED_CONTROLS.includes(id)) { say('Pause always stays where it is, so there is always a way out.', true); return; } wait = e; e.classList.add('wait'); e.querySelector('.bk')!.textContent = dev === 'pad' ? 'Press a button' : 'Press a key'; say(`${name}: press the new ${dev === 'pad' ? 'button. Menu' : 'key or mouse button. Escape'} keeps it as it is.`, true); k.input.listen(id, dev, ok => { wait = null; k.host.save(); const n = k.input.note; draw(id); say(ok ? n ? `${name} changed. ${n}.` : `${name} changed.` : n || 'Kept as it was.', !ok && !!n); }); };
  const draw = (key?: string) => {
    [...tabs.children].forEach((e, i) => flag(e, 'sel', (i === 0) === (dev === 'pad'))); show(view.el, dev === 'pad'); flag(list, 'wide', dev === 'keys'); list.textContent = ''; if (dev === 'pad') view.update(s);
    for (const grp of ['foot', 'drive', 'any'] as const) { const box = h('div', 'bgroup', h('h3', '', GROUP[grp])); for (const c of listFor(dev)) if ((c.list ?? c.group) === grp) { const e = h('div', 'bind', h('span', '', dev === 'pad' ? c.onPad ?? c.text : c.text), html('span', 'bk', glyph(c.id, dev, s))); box.append(can(e, c.id, { ok: () => start(c.id, c.text, e), focus: () => { if (dev === 'pad') view.light(padOf(s, c.id)); } })); } list.append(box); } k.nav.enter(list, key);
  };
  const flip = () => { dev = dev === 'pad' ? 'keys' : 'pad'; draw(); say(''); }; (['Controller', 'Keyboard and mouse'] as const).forEach((n, i) => { const e = h('button', 'tab', n); e.addEventListener('click', () => { if (!wait && (i === 0) !== (dev === 'pad')) flip(); }); tabs.append(e); });
  return { el, open() { dev = k.input.device; draw(); say(''); }, tick(_d, u) { if (wait) return true; if (u.tabL || u.tabR) { flip(); k.nav.sound('move'); } if (u.alt2) { reset(s, dev); k.host.save(); draw(k.nav.cur?.dataset.k); say(dev === 'pad' ? 'Every button is back where it was.' : 'Every key is back where it was.'); } return; } };
}
const facts = (r: Result, beat: string[]) => { const cell = (v: string, n: string, k: string) => h('div', beat.includes(k) ? 'fact new' : 'fact', h('b', '', v), h('span', '', beat.includes(k) ? n + ', your best' : n)); return h('div', 'facts', cell(String(r.kills), r.kills === 1 ? 'elimination' : 'eliminations', 'kills'), cell(String(Math.round(r.damage)), 'damage done', 'damage'), cell(clock(r.time), 'survived', 'time')); };
export function dead(k: Kit): Page & { fill(r: Result, story: string, beat: string[]): void } {
  const place = h('h1'), of = h('p', 'of'), story = h('p', 'story'), box = h('div'), list = h('nav', 'homelist small'), watch = button('Watch the rest', 'watch', { ok: () => k.host.spectate(0) }); list.append(button('Next match', 'next', { ok: () => k.host.start() }), watch, button('Main menu', 'menu', { ok: () => k.host.toMenu() }));
  return { el: h('section', 'home dead', place, of, story, box, list, keys(['ok', 'Choose'])), fill(r, t, beat) { text(place, nth(r.place)); text(of, `of ${r.of}`); text(story, t); box.replaceChildren(facts(r, beat)); }, open() { show(watch, (k as any).match?.phase !== 'over'); k.nav.enter(list, 'next'); }, tick() { const over = (k as any).match?.phase === 'over'; if (over) { show(watch, false); k.nav.settle(); } } };
}
export function results(k: Kit): Page & { fill(r: Result, winner: Pawn | null, beat: string[]): void } {
  const top = h('h1'), sub = h('p', 'story'), box = h('div'), best = h('p', 'best'), list = h('nav', 'homelist small'); list.append(button('Next match', 'next', { ok: () => k.host.start() }), button('Main menu', 'menu', { ok: () => k.host.toMenu() })); const el = h('section', 'sheet results', top, sub, box, best, list, keys(['ok', 'Choose']));
  return { el, fill(r, w, beat) { flag(el, 'won', r.won); text(top, r.won ? 'Last one standing' : `${nth(r.place)} of ${r.of}`); const u = w ? OUTFITS[w.skin % OUTFITS.length] : null; text(sub, r.won ? `You outlasted ${r.of - 1} others on ${LEVEL[r.level][0].toLowerCase()} difficulty.` : w ? `${w.name} won, dressed as ${u!.name}, with ${plural(w.kills, 'elimination')}.` : 'Nobody was left standing.'); box.replaceChildren(facts(r, beat)); const b = loadBest(); text(best, `All matches: ${plural(b.games, 'match', 'matches')}, ${plural(b.wins, 'win')}, best place ${nth(b.place)}, most eliminations ${b.kills}, most damage ${Math.round(b.damage)}.`); }, open() { k.nav.enter(list, 'next'); } };
}
