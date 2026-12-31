// The end of a match. One page in three moods: out while the others play on (paper), last one standing (mustard, after a title over the picture), and over without you (teal).
// Each has one big thing, then a band with whoever or whatever decided it, then the numbers and what to do next. The view behind it is in render/fx/podium.ts.
import type { Pawn } from '../shared/types.ts';
import { ITEM_NAME, WEAPON_INFO, isWeapon, type ItemId, type WeaponId } from '../shared/items.ts';
import { OUTFITS } from '../shared/outfits.ts';
import { podium } from '../render/fx/podium.ts';
import { BREATH, FRAG } from '../sim/balance.ts';
import { WRECK } from '../sim/vehicleData.ts';
import { calm, clock, flag, h, html, nth, plural, show, text, unit } from './dom.ts';
import { button, keys, type Kit, type Page } from './menus.ts';
import { picture, unitPicture } from './pictures.ts';
import { loadBest, type Result } from './records.ts';
import { accuracy, favourite, type How, type Tally, type Victim } from './tally.ts';
import { LEVEL, outStory } from './words.ts';

// ---- what is said. No browser code down to the next line like this one
export const big = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, ',');
export const metres = (m: number) => m < 995 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(m < 9950 ? 1 : 0)} km`;
const a = (what: string) => (/^[aeiou]/i.test(what) ? 'an ' : 'a ') + what;
export const withWhat = (how: How): string => isWeapon(how as ItemId) ? a(WEAPON_INFO[how as WeaponId].name) : how === 'frag' ? 'a grenade' : '';
/** After the name of whoever did it. */
export function gotYou(k: NonNullable<Tally['killer']>): string {
  const w = withWhat(k.how), far = Math.max(1, Math.round(k.distance)); if (isWeapon(k.how as ItemId)) return `got you with ${w} from\u00a0${far}\u00a0m`; if (k.how === 'frag') return `got you with a grenade from\u00a0${far}\u00a0m`;
  return { melee: 'knocked you out by hand', vehicle: 'ran you over', explosion: 'blew you up', zone: 'hurt you, and the circle did\u00a0the\u00a0rest', fall: 'hurt you, and the fall did\u00a0the\u00a0rest', drown: 'hurt you, and the water did\u00a0the\u00a0rest' }[k.how as 'melee'] ?? 'got you';
}
/** Nobody did it: what happened, and one thing worth knowing about it. */
export function byItself(how: How): [string, string] {
  const what = outStory({ k: 'out', who: 0, by: -1, how, head: false, left: 0, distance: 0 }, null);
  return [what, { zone: 'Being outside hurts more with every new circle.', fall: 'Anything over 5 metres hurts, and it adds up fast.', drown: `You have ${BREATH.max} seconds of air under water.`, vehicle: 'Hitting something at speed hurts whoever is inside.', explosion: `A burning vehicle blows up after about ${Math.round(WRECK.fuse)} seconds.`, frag: `The blast reaches ${FRAG.radius} metres.` }[how as 'zone'] ?? ''];
}
/** The line beside the place. */
export const beaten = (place: number, of: number) => place > 1 && place < of ? place === 2 ? 'Only one person did better.' : `You outlasted ${plural(of - place, 'other')}.` : '';
export interface Fact { label: string; value: string; more: string; key?: string; weapon?: WeaponId }
/** The smaller numbers of a match, in the order they are listed. What means nothing for this match is left out. */
export function facts(r: Result, weapon = true): Fact[] {
  const t = r.tally, all = t.walked + t.driven + t.swum, l: Fact[] = [], w = favourite(t.weapons), part = Math.max(t.driven, t.swum);
  l.push({ label: 'Accuracy', value: t.shots ? `${Math.round(accuracy(t) * 100)}%` : 'No shots fired', more: t.shots ? `${big(t.hits)} of ${big(t.shots)}` : '' });
  if (r.kills) l.push({ label: 'Headshots', value: String(t.heads), more: `of ${r.kills}` }); if (t.longest >= 1) l.push({ label: 'Furthest elimination', value: metres(t.longest), more: '' });
  l.push({ label: 'Survived', value: clock(r.time), more: '', key: 'time' }); if (all >= 1) l.push({ label: 'Distance', value: metres(all), more: part > 50 && part > all * 0.1 ? `${metres(part)} ${part === t.driven ? 'driven' : 'swum'}` : '' });
  if (t.landed || all >= 1) l.push({ label: 'Landed at', value: t.landed || 'Open country', more: '' }); if (weapon && w) l.push({ label: 'Best weapon', value: WEAPON_INFO[w].name, more: '', weapon: w }); return l;
}
/** Names in a row with as many as fit in `room` letters, then how many more. The last ones taken out come first. */
export function nameList(v: readonly Victim[], room: number): { names: string[]; more: number } { const names: string[] = []; let n = 0; for (let i = v.length - 1; i >= 0; i--) { const left = i, need = v[i].name.length + 2; if (n + need + (left ? 12 : 0) > room) break; n += need; names.push(v[i].name); } return { names, more: v.length - names.length }; }
/** What the best weapon did. */
export function didMost(t: Tally): { id: WeaponId; text: string } | null { const id = favourite(t.weapons), w = id && t.weapons[id]; if (!id || !w) return null; return { id, text: w.kills ? `${plural(w.kills, 'elimination')} and ${big(w.damage)} damage` : `${big(w.damage)} damage` }; }
export const winText = (r: Result, wins: number) => `You outlasted ${plural(r.of - 1, 'other')} on ${LEVEL[r.level][0].toLowerCase()}.${wins === 1 ? ' Your first win.' : wins > 1 ? ` Your ${nth(wins)} win.` : ''}`;
/** Counting up: quick at first, there after `COUNT` seconds. */
export const COUNT = 0.75, counted = (to: number, t: number) => t >= COUNT ? Math.round(to) : Math.round(to * (1 - (1 - Math.max(0, t) / COUNT) ** 3));

// ---- the page
declare const __DEV__: boolean;
/** for the pictures: numbers of a match that was never played, from dev/scripts/ending-*.mjs */
function made(r: Result, how: How = 'zone'): How { const f = __DEV__ ? (window as any).brMade as (Partial<Result> & { how?: How }) | undefined : undefined; if (!f) return how; const { how: other, ...rest } = f; Object.assign(r, rest); return other ?? how; }
const TITLE = 3.1 /* s the title stands alone */, AGAIN = 0.4 /* s after the page came because of a press: another press in there was meant for the title */, ROOM = [92, 62] /* letters for the list of names, and on the winner's page */, IN_LINES = 3 /* so few people are listed with how and how far */;
const ICON: Record<string, string> = {
  zone: '<circle cx="46" cy="54" r="34" class="ln"/><circle cx="46" cy="54" r="19" class="ln thin"/><path d="M84 8l7 13-7 13-7-13z"/>', fall: '<path d="M40 6h20v40h17L50 76 23 46h17z"/><path d="M8 84h84v9H8z"/>',
  drown: '<path d="M6 58l15-11 15 11 14-11 15 11 14-11 15 11v13L79 60 65 71 50 60 36 71 21 60 6 71zM6 82l15-11 15 11 14-11 15 11 14-11 15 11v11L79 84 65 95 50 84 36 95 21 84 6 95z"/><path d="M50 6l9 9-9 9-9-9zM66 26l6 6-6 6-6-6z"/>',
  blast: '<path d="M50 4l10 25 24-14-9 26 21 10-23 9 11 25-25-11-9 22-9-22-25 11 11-25L4 51l21-10-9-26 24 14z"/>', vehicle: '<path d="M10 62l6-22h32l14 14 26 4 4 14H10z"/><path d="M22 66l9-9h4l9 9v9l-9 7h-4l-9-7zM62 66l9-9h4l9 9v9l-9 7h-4l-9-7zM72 8l4 16 15-6-10 13 14 7H64l-3-14 8 4z"/>',
};
const HEAD = '<svg viewBox="-10 -10 20 20" aria-label="headshot"><circle r="6.5"/><path d="M0-9.500V-3M0 3v6.500M-9.500 0H-3M3 0h6.500"/></svg>';
const icon = (how: How | 'none') => html('div', 'esign', `<svg viewBox="0 0 100 100">${ICON[how === 'frag' || how === 'explosion' ? 'blast' : how in ICON ? how : 'zone']}</svg>`);
const pic = (src: string, cls = '') => { const e = h<HTMLImageElement>('img', cls); e.alt = ''; e.decoding = 'sync'; e.src = src; return e; };
const person = (skin: number) => h('div', 'fig', pic(unitPicture(skin % OUTFITS.length, false))), unitOf = (skin: number) => OUTFITS[skin % OUTFITS.length], gunPicture = (id: string) => id in ITEM_NAME ? pic(picture(id as ItemId), isWeapon(id as ItemId) ? 'gunp' : 'gunp small') : null;
const best = (t = 'Your best') => h('em', 'beat', t);
/** The big pictures of the units take a while each. They are made one by one behind the loading screen. */
let drawn = false; function ahead() { if (drawn) return; drawn = true; podium.calm = calm.matches; (calm as Partial<MediaQueryList>).addEventListener?.('change', () => { podium.calm = calm.matches; }); let i = 0; const next = () => { unitPicture(i++, false); if (i < OUTFITS.length) setTimeout(next, 0); }; setTimeout(next, 0); }

/** What the three have in common. */
class Sheet {
  el: HTMLElement; top = h('header', 'etop'); band = h('div', 'band'); bigs = h('div', 'bigs'); rows = h('div', 'rows'); took = h('div', 'took'); list = h('nav', 'homelist small'); leaf = h('div', 'leaf'); private nums: [HTMLElement, number][] = []; private t = COUNT; private of: Result | null = null; private k: Kit;
  constructor(k: Kit, cls: string, ...acts: (HTMLElement | null)[]) { this.k = k; ahead(); this.list.append(...acts.filter(e => !!e)); this.el = h('section', 'end ' + cls, this.leaf, h('div', 'epage', this.top, this.band, h('div', 'low', h('div', 'eleft', this.bigs, this.list), h('div', 'eright', this.rows, this.took))), keys(['ok', 'Choose'])); }
  numbers(r: Result, beat: string[], weapon: boolean) {
    const v = r.tally.victims, one = (n: number, label: string, key: string) => { const b = h('b', '', big(n)); this.nums.push([b, n]); return h('div', 'bignum', b, h('span', '', label), beat.includes(key) && best()); }; const fresh = this.of !== r; this.of = r; this.nums = []; this.t = fresh && !calm.matches ? 0 : COUNT; flag(this.el, 'still', !fresh);
    this.bigs.replaceChildren(one(r.kills, r.kills === 1 ? 'elimination' : 'eliminations', 'kills'), one(r.damage, 'damage', 'damage')); flag(this.bigs, 'many', r.damage >= 999.5); flag(this.bigs, 'most', r.damage >= 9999.5); this.rows.replaceChildren(...facts(r, weapon).map(f => h('p', 'erow', h('span', '', f.label), f.weapon && pic(picture(f.weapon)), h('b', '', f.value), f.more && h('i', '', f.more), f.key && beat.includes(f.key) && best())));
    show(this.took, v.length > 0); if (v.length <= IN_LINES) this.took.replaceChildren(h('h3', '', 'You took out'), ...v.map(q => h('p', 'erow', h('span', '', q.name, q.head && html('i', 'ehead', HEAD)), h('b', '', q.how in ITEM_NAME ? ITEM_NAME[q.how as ItemId] : { melee: 'By hand', vehicle: 'Run over', explosion: 'Blown up' }[q.how as 'melee'] ?? 'Worn down', isWeapon(q.how as ItemId) || q.how === 'frag' ? `, ${metres(Math.max(1, q.distance))}` : ''))));
    else { const { names, more } = nameList(v, ROOM[weapon ? 0 : 1]); this.took.replaceChildren(h('h3', '', `You took out ${v.length}`), h('p', 'enames', names.join(', ') + (more ? `, and ${more} more` : ''))); }
  }
  open() { podium.left = innerWidth ? (this.leaf.offsetWidth - 2 * unit()) / innerWidth : 0; this.k.nav.enter(this.list, 'next'); this.draw(); }
  tick(dt: number) { if (this.t < COUNT) { this.t += dt; this.draw(); } }
  private draw() { for (const [e, n] of this.nums) text(e, big(counted(n, this.t))); }
}
const nextMatch = (k: Kit) => button('Next match', 'next', { ok: () => k.host.start() }), mainMenu = (k: Kit) => button('Main menu', 'menu', { ok: () => k.host.toMenu() });
const wonLine = (w: Pawn | null) => w ? `${w.name} won, with ${plural(w.kills, 'elimination')}.` : 'Nobody was left standing.';

export function dead(k: Kit): Page & { fill(r: Result, how: How, beat: string[]): void } {
  const watch = button('Watch the rest', 'watch', { ok: () => { podium.left = 0; k.host.spectate(0); } }), s = new Sheet(k, 'out', nextMatch(k), watch, mainMenu(k)), place = h('h1'), of = h('p', 'eof'), said = h('p', 'esaid'), after = h('p', 'esaid eafter'), tag = best('Your best place'); s.top.append(place, h('div', 'beside', of, said, after, tag));
  const over = () => { const m = (k as any).match, on = m?.phase === 'over'; show(watch, !on); show(after, on); if (on) { text(after, wonLine(m.pawns[m.winner] ?? null)); show(said, false); } return on; };
  return {
    el: s.el, fill(r, how, beat) {
      how = made(r, how); text(place, nth(r.place)); text(of, `of ${r.of}`); const line = beaten(r.place, r.of); text(said, line); show(said, !!line); show(tag, beat.includes('place')); const q = r.tally.killer; flag(s.band, 'alone', !q);
      if (q) { const u = unitOf(q.skin), left = Math.min(100, Math.max(1, Math.round(q.health))), bar = h('i'); bar.style.transform = `scaleX(${left / 100})`; s.band.replaceChildren(person(q.skin), h('div', 'btext', h('h2', '', q.name), h('p', 'bunit', `${u.name}, ${u.country}`), h('p', 'bhow', gotYou(q))), h('div', 'bside', gunPicture(q.how), q.head && h('p', 'bhead', 'Headshot'), h('div', 'bleft', h('div', 'bbar', bar), h('p', '', `${left} health left`)))); }
      else { const [what, more] = byItself(how); s.band.replaceChildren(icon(how), h('div', 'btext', h('h2', '', what), h('p', 'bhow', more))); } s.numbers(r, beat, true);
    },
    open() { over(); podium.low = 0; s.open(); }, tick(dt) { s.tick(dt); const was = watch.hidden; if (over() && !was) k.nav.settle(); },
  };
}

export function results(k: Kit): Page & { fill(r: Result, winner: Pawn | null, beat: string[]): void } {
  const won = new Sheet(k, 'won', nextMatch(k), mainMenu(k)), lost = new Sheet(k, 'over', nextMatch(k), mainMenu(k)), crown = h('div', 'crown', h('div', 'slab'), h('div', 'cwords', h('h1', '', 'Last one standing'), h('p')));
  const el = h('div', 'ends', won.el, lost.el, crown); let mine = false, t = 0, up = false, since = 9, skip = false, tall = false; crown.addEventListener('click', () => { if (t > 1.2) skip = true; });
  const page = () => { up = true; since = 0; podium.low = 0; flag(crown, 'away', true); show(won.el, true); won.open(); };
  /** the winner stands up and looks ahead. Through the intent, like everything else they do */
  const pose = (dt: number) => { const m = (k as any).match, p: Pawn | undefined = m?.pawns[m.player]; if (!p || p.state === 'dead') return; p.intent.pitch += (0.04 - p.intent.pitch) * (1 - Math.exp(-3 * dt)); if (p.state === 'ground' && p.stance !== 'stand' && !tall && t > 0.5) { tall = true; p.intent.actions.push({ k: 'stance', to: 'stand' }); } const v = m.vehicles[p.vehicle]; if (p.state === 'vehicle' && v && v.kind !== 'boat' && t > 1 && Math.abs(v.speed) < 1) p.intent.actions.push({ k: 'leave' }); };
  return {
    el, fill(r, w, beat) {
      made(r); mine = r.won; t = 0; up = false; skip = false; tall = false; show(won.el, false); show(lost.el, !mine); show(crown, mine); flag(crown, 'away', false);
      if (mine) {
        text(crown.querySelector('p')!, `${r.of - 1} others, one island. You won.`); won.top.replaceChildren(h('h1', '', 'Last one', document.createElement('br'), 'standing'), h('p', 'esaid', winText(r, loadBest().wins))); const d = didMost(r.tally); const me = (k as any).match?.pawns[0]?.skin ?? 0; won.band.replaceChildren(d ? pic(picture(d.id), 'gunbig') : person(me), h('div', 'btext', h('h2', '', d ? WEAPON_INFO[d.id].name : r.kills ? 'No weapon needed' : 'Not one elimination'), h('p', 'bhow', d ? d.text : r.kills ? `${plural(r.kills, 'elimination')} without one.` : 'You simply outlasted everybody.'))); won.numbers(r, beat, false); return;
      }
      const u = w && unitOf(w.skin), gun = w && w.held >= 0 && w.held < 3 ? w.inv.weapons[w.held as 0] : null; lost.top.replaceChildren(h('h1', w && w.name.length > 9 ? 'long' : '', w ? `${w.name} won` : 'Nobody left'), h('p', 'esaid', `You came ${nth(r.place)} of ${r.of}.`)); flag(lost.band, 'alone', !w); if (!w) lost.band.replaceChildren(icon('none'), h('div', 'btext', h('h2', '', 'No winner this time'), h('p', 'bhow', 'The last ones went out in the same moment.')));
      if (w && u) lost.band.replaceChildren(person(w.skin), h('div', 'btext', h('h2', u.name.length > 12 ? 'long' : '', u.name), h('p', 'bunit', u.country), h('p', 'bhow', plural(w.kills, 'elimination'))), h('div', 'bside', gun && gunPicture(gun.id), gun && h('p', 'bgun', WEAPON_INFO[gun.id].name))); lost.numbers(r, beat, true);
    },
    open() { if (!mine) { podium.low = 0; lost.open(); return; } if (up) { won.open(); return; } podium.party = true; podium.left = 0; podium.low = 1; k.nav.enter(null); },
    tick(dt, u) { if (!mine) { lost.tick(dt); return false; } t += dt; since += dt; pose(dt); if (!up) { if (u.ok || u.back || u.alt || skip || t > TITLE) page(); return true; } won.tick(dt); if (since < AGAIN) u.ok = false; return false; },
  };
}
