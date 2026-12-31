// Statistics: everything from all matches on one page, and the list of the last ones.
import { WEAPON_INFO, type WeaponId } from '../shared/items.ts';
import { DIFFICULTIES } from '../shared/types.ts';
import { clock, flag, h, nth, plural } from './dom.ts';
import { keys, sheet, type Kit, type Page } from './menus.ts';
import { can } from './nav.ts';
import { picture } from './pictures.ts';
import { loadCareer, type Career, type Past } from './records.ts';
import { accuracy, type WeaponTally } from './tally.ts';
import { LEVEL } from './words.ts';
const pct = (k: number) => `${Math.round(k * 100)}%`, km = (m: number) => m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(m < 10000 ? 1 : 0)} km`, whole = (n: number) => Math.round(n).toLocaleString('en-GB'), long = (s: number) => s < 3600 ? `${Math.round(s / 60)} min` : `${Math.floor(s / 3600)} h ${Math.round(s % 3600 / 60)} min`;
const when = (t: number) => { const d = new Date(t), days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(t).setHours(0, 0, 0, 0)) / 864e5), at = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }); return days === 0 ? `Today, ${at}` : days === 1 ? `Yesterday, ${at}` : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }); };
const line = (name: string, v: string) => h('p', 'sline', h('span', '', name), h('b', '', v));
export function statistics(k: Kit): Page {
  const tabs = h('div', 'tabs'), body = h('div', 'sbody'), el = sheet('stats', 'Statistics', tabs, body, keys(['tabL tabR', 'Sections'], ['bye', 'Back'])), NAMES = ['Overview', 'Weapons', 'Matches']; let at = 0, c: Career;
  const none = (t: string) => h('p', 'snone', t);
  function overview() {
    const b = c.best, s = c.sums, n = s.games; if (!b.games) return [none('Play a match and your statistics start here.')];
    const big = (v: string, t: string) => h('div', 'sbig', h('b', '', v), h('span', '', t)), top = h('div', 'stop', big(String(b.wins), b.wins === 1 ? 'win' : 'wins'), big(String(b.games), b.games === 1 ? 'match' : 'matches'), big(String(b.total), b.total === 1 ? 'elimination' : 'eliminations'), big((b.total / b.games).toFixed(1), 'eliminations a match'));
    const bests = h('div', 'sgroup', h('h2', '', 'Your bests'), line('Best place', nth(b.place)), line('Most eliminations', String(b.kills)), line('Most damage', whole(b.damage)), line('Longest survived', clock(b.time)), n ? line('Furthest elimination', s.longest ? `${Math.round(s.longest)} m` : 'None yet') : null, n ? line('Most wins in a row', String(s.bestStreak)) : null);
    if (!n) return [top, h('div', 'scols', bests, h('div', 'sgroup', h('h2', '', 'More to come'), h('p', '', 'Accuracy, distances, weapons and the list of matches are counted from your next match on.')))];
    const fight = h('div', 'sgroup', h('h2', '', 'Fighting'), line('Accuracy', pct(accuracy({ shots: s.shots, hits: s.hits }))), line('Shots fired', whole(s.shots)), line('Headshot eliminations', whole(s.heads)), line('Damage done', whole(s.damage)), line('Damage taken', whole(s.taken)), line('Health healed', whole(s.healed)));
    const live = h('div', 'sgroup', h('h2', '', 'Surviving'), line('Average place', nth(Math.round(s.placeSum / n))), line('In the top 10', `${s.top10} of ${n}`), line('Time played', long(s.time)), line('On foot', km(s.walked)), line('Driven', km(s.driven)), line('Things picked up', whole(s.found)));
    const levels = h('div', 'slevels', ...DIFFICULTIES.map(d => { const l = c.levels[d]; return h('p', l ? '' : 'off', h('b', '', LEVEL[d][0]), h('span', '', l ? `${plural(l.wins, 'win')} in ${plural(l.games, 'match', 'matches')}` : 'Not played')); }));
    return [top, h('div', 'scols', bests, fight, live), levels, n < b.games ? h('p', 'snote', `Fighting, surviving and difficulty count your last ${plural(n, 'match', 'matches')}. The ${plural(b.games - n, 'match', 'matches')} before that ${b.games - n === 1 ? 'was' : 'were'} played before this page existed.`) : null];
  }
  function weapons() {
    const l = (Object.entries(c.weapons) as [WeaponId, WeaponTally][]).filter(([id, w]) => WEAPON_INFO[id] && w.shots).sort((a, b) => b[1].kills - a[1].kills || b[1].damage - a[1].damage); if (!l.length) return [none('Fire a weapon in a match and it shows up here.')]; const most = Math.max(1, ...l.map(q => q[1].kills));
    return [h('div', 'wrow whead', h('span'), h('span', '', 'Weapon'), h('span', '', 'Eliminations'), h('span', '', 'Damage'), h('span', '', 'Accuracy'), h('span', '', 'Shots')), h('div', 'slist scroll', ...l.map(([id, w]) => { const p = h<HTMLImageElement>('img'), b = h('i'); p.src = picture(id); p.alt = ''; b.style.transform = `scaleX(${w.kills / most})`; return can(h('div', 'wrow', p, h('b', '', WEAPON_INFO[id].name), h('div', 'wbar', h('b', '', String(w.kills)), h('div', '', b)), h('span', '', whole(w.damage)), h('span', '', pct(accuracy(w))), h('span', '', whole(w.shots))), id, {}); }))];
  }
  function matches() {
    if (!c.past.length) return [none(c.best.games ? 'Your next match will be the first in this list.' : 'The matches you play are listed here.')];
    const row = (p: Past, i: number) => can(h('div', p.won ? 'mrow won' : 'mrow', h('b', '', p.won ? 'Won' : nth(p.place)), h('div', '', h('b', '', p.landed || 'Open country'), h('span', '', `${when(p.at)}, ${LEVEL[p.level]?.[0] ?? 'Regular'}`)), h('span', '', plural(p.kills, 'elimination')), h('span', '', `${whole(p.damage)} damage`), h('span', '', clock(p.time)), h('span', '', p.weapon && WEAPON_INFO[p.weapon] ? WEAPON_INFO[p.weapon].name : '')), 'm' + i, {});
    return [h('div', 'slist scroll', ...c.past.map(row))];
  }
  const draw = () => { [...tabs.children].forEach((e, i) => flag(e, 'sel', i === at)); body.replaceChildren(...[overview, weapons, matches][at]().filter(Boolean) as Node[]); k.nav.enter(body); };
  NAMES.forEach((n, i) => { const e = h('button', 'tab', n); e.addEventListener('click', () => { at = i; draw(); }); tabs.append(e); });
  return { el, open() { c = loadCareer(); at = 0; draw(); }, tick(_d, u) { if (u.tabL || u.tabR) { at = (at + (u.tabR ? 1 : NAMES.length - 1)) % NAMES.length; draw(); k.nav.sound('move'); } } };
}
