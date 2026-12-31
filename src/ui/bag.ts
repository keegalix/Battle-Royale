// The backpack: what lies around or in a crate, what is carried, and the weapons with what is fitted to them. The match goes on behind it.
import { AMMO, ATTACH_SLOT, ATTACHMENTS, HEALS, ITEM_NAME, THROWABLES, WEAPON_INFO, isWeapon, kindOf, type AttachmentId, type AttachSlot, type HealId, type ItemId } from '../shared/items.ts';
import type { Action, Crate, GroundItem, MatchState, Pawn, Stack, WeaponInst } from '../shared/types.ts';
import { ARMOUR, CRATE_REACH, HEAL, PICK_REACH } from '../sim/balance.ts';
import { capacity, haul, load, roomFor, slotFor, useful } from '../sim/inventory.ts';
import { RARITY } from '../sim/lootTables.ts';
import { fits, slotsOf, tuned } from '../sim/weaponStats.ts';
import type { BrInput, Menu } from '../input/index.ts';
import { healHelps } from '../input/interact.ts';
import { bar, flag, h, html, show, text } from './dom.ts';
import { g, refresh } from './glyphs.ts';
import { can, type Nav } from './nav.ts';
import { picture } from './pictures.ts';
import { CLASS_NAME } from './words.ts';
const SLOT_NAME: Record<AttachSlot, string> = { sight: 'Sight', muzzle: 'Muzzle', mag: 'Magazine', grip: 'Grip' }, DOES: Record<string, string> = { reddot: 'Clear dot for close and middle range', scope2: 'Twice as close', scope4: 'Four times as close', scope8: 'Eight times as close', suppressor: 'Shots are hard to hear and place', compensator: 'Less climb and wander', extmag: 'More rounds before reloading', grip: 'Steadier, quicker to aim',
  bandage: `${HEAL.bandage.health} health up to ${HEAL.bandage.upTo}, ${HEAL.bandage.time} s`, medkit: `Full health, ${HEAL.medkit.time} s`, drink: `Boost: slow healing, ${HEAL.drink.time} s`, syringe: `Health and full boost, ${HEAL.syringe.time} s`, frag: 'Bursts 3.8 s after the throw', smoke: 'Hides you for about 20 s' };
interface Tips { ok?: string; alt?: string; alt2?: string }
let H = 0; const mix = (v: number) => { H = Math.imul(H ^ v, 0x01000193) >>> 0; }, word = (s: string | null | undefined) => { if (s) for (let i = 0; i < s.length; i++) mix(s.charCodeAt(i)); else mix(7); };
const pic = (id: ItemId) => { const e = h<HTMLImageElement>('img', isWeapon(id) ? 'long' : ''); e.src = picture(id); e.alt = ''; return e; };

export class Bag {
  el = h('section', 'bag'); private near = h('div', 'col near'); private pack = h('div', 'col pack'); private arms = h('div', 'col arms'); private tips = h('footer', 'keys'); private capN = h('span'); private capB = h('i'); private nearList = h('div', 'list'); private packList = h('div', 'list'); private nearHead = html('h2', '', 'Around you'); private ask = h('div', 'ask'); private asking: { n: number; most: number; step: number; id: ItemId } | null = null; private askN = h('b');
  private m: MatchState | null = null; private me: Pawn | null = null; private input: BrInput; private nav: Nav; private act: (a: Action) => void; private close: () => void; private sigs = [0, 0, 0]; private wait = 0; private found: GroundItem[] = []; private crates: Crate[] = []; private tipOf = new WeakMap<Element, Tips>(); private shown: Element | null = null; private device = ''; private settings: Parameters<typeof refresh>[2];
  constructor(input: BrInput, nav: Nav, settings: Parameters<typeof refresh>[2], act: (a: Action) => void, close: () => void) {
    this.input = input; this.nav = nav; this.act = act; this.close = close; this.settings = settings; this.near.append(this.nearHead, this.nearList); this.pack.append(h('div', 'caphead', html('h2', '', 'Backpack'), this.capN), h('div', 'cap', this.capB), this.packList); this.arms.append(html('h2', '', 'Weapons')); this.el.append(h('div', 'cols', this.near, this.pack, this.arms), this.tips, this.told, this.ask); show(this.ask, false); show(this.told, false);
  }
  private told = h('p', 'told'); private toldT = 0;
  /** A word from the rules, such as why something did not work. The one of the game itself is covered while this is open. */
  say(t: string) { text(this.told, t); show(this.told, true); this.toldT = 2.6; }
  open(m: MatchState, me: Pawn) { this.toldT = 0; show(this.told, false); this.m = m; this.me = me; this.sigs = [0, 0, 0]; this.asking = null; show(this.ask, false); this.look(true); const first = this.nearList.querySelector<HTMLElement>('.f') ?? this.packList.querySelector<HTMLElement>('.f'); this.nav.enter(this.el, first?.dataset.k); this.tipsNow(true); }
  private item(e: HTMLElement, key: string, tips: Tips, a: { ok?(): void; alt?(): void }) { this.tipOf.set(e, tips); return can(e, key, a); }
  private row(id: ItemId, n: number, note: string, key: string, tips: Tips, a: { ok?(): void; alt?(): void }, dim = false) { const e = h('div', dim ? 'item dim' : 'item', pic(id), h('p', '', h('b', '', ITEM_NAME[id]), note ? h('small', '', note) : null), n > 1 || kindOf(id) === 'ammo' ? h('em', '', String(n)) : null); e.style.setProperty('--rare', `var(--${RARITY[id]})`); return this.item(e, key, tips, a); }
  /** What a thing on the ground would mean to the player. */
  private note(s: Stack): [string, boolean, string] {
    const me = this.me!, i = me.inv, k = kindOf(s.id); if (k === 'weapon') { const w = i.weapons[slotFor(me, s.id as 'falcon')], fitted = s.weapon ? Object.values(s.weapon.attach).length : 0; return [CLASS_NAME[WEAPON_INFO[s.id as 'falcon'].cls] + (fitted ? `, ${fitted} fitted` : ''), false, w ? `Swap for ${WEAPON_INFO[w.id].name}` : 'Take']; }
    if (k === 'gear') { const u = useful(me, s), a = ARMOUR[s.id as 'vest1']; return [a ? `Level ${s.id.slice(-1)}, ${Math.round(100 * Math.max(0, s.hp ?? a.hp) / a.hp)}% left` : `Level ${s.id.slice(-1)}`, !u, u ? 'Wear' : 'Wear anyway']; } const room = roomFor(i, s.id) > 0 || (k === 'attachment' && useful(me, s)); return [room ? DOES[s.id] ?? '' : 'No room', !room, 'Take'];
  }
  private look(force = false) {
    const m = this.m!, me = this.me!, i = me.inv; if (me.state === 'ground') m.itemsNear(me.pos.x, me.pos.z, PICK_REACH - 0.1, this.found); else this.found.length = 0; let n = 0; for (const q of this.found) { const dy = q.y - me.pos.y; if (dy > -1.4 && dy < 2.3) this.found[n++] = q; } this.found.length = n; this.crates.length = 0; if (me.state === 'ground' || me.state === 'swim') for (const c of m.crates.values()) if (!c.falling && Math.hypot(c.x - me.pos.x, c.z - me.pos.z) < CRATE_REACH - 0.05 && Math.abs(c.y - me.pos.y) < 1.4) this.crates.push(c);
    // what it all adds up to; only a part that differs is made again
    H = 1; for (const a of [...AMMO.map(k => i.ammo[k]), ...HEALS.map(k => i.heals[k]), ...THROWABLES.map(k => i.throws[k])]) mix(a); for (const a of i.attachments) word(a); word(i.pack); word(i.vest?.id); mix(i.vest?.hp ?? 0 | 0); word(i.helmet?.id); mix(i.helmet?.hp ?? 0 | 0); for (const w of i.weapons) { word(w?.id); if (w) { mix(w.mag); word(w.attach.sight); word(w.attach.muzzle); word(w.attach.mag); word(w.attach.grip); } } mix(me.held + 2); mix(me.health >= 74.5 ? me.health >= 99.5 ? 2 : 1 : 0); mix(me.boost >= 95 ? 1 : 0); mix(me.state === 'ground' ? 1 : 0); const own = H;
    H = own; for (const q of this.found) { mix(q.id); mix(q.item.count); } for (const c of this.crates) { mix(c.id); for (const s of c.items) { word(s.id); mix(s.count); } } mix(me.state === 'ground' ? 1 : 0); const around = H; let changed = false;
    if (force || around !== this.sigs[0]) { this.sigs[0] = around; changed = true; this.drawNear(); } if (force || own !== this.sigs[1]) { this.sigs[1] = own; changed = true; this.drawPack(); this.drawArms(); } if (changed) { refresh(this.el, this.input.device, this.settings); if (!this.asking) this.nav.settle(); this.shown = null; }
  }
  private drawNear() {
    const l = this.nearList, me = this.me!; l.textContent = ''; for (const c of this.crates) { l.append(h('h3', c.kind === 'supply' ? 'supply' : '', c.kind === 'supply' ? 'Supply crate' : `${c.name}'s crate`)); c.items.forEach((s, k) => { const [note, dim, ok] = this.note(s); l.append(this.row(s.id, s.count, note, `c${c.id}:${k}:${s.id}`, { ok }, { ok: () => this.act({ k: 'take', crate: c.id, index: k }) }, dim)); }); }
    if (this.found.length) { if (this.crates.length) l.append(h('h3', '', 'On the ground')); const list = [...this.found].sort((a, b) => +useful(me, b.item) - +useful(me, a.item) || ORDER.indexOf(kindOf(a.item.id)) - ORDER.indexOf(kindOf(b.item.id)) || a.id - b.id); for (const q of list) { const [note, dim, ok] = this.note(q.item); l.append(this.row(q.item.id, q.item.count, note, 'g' + q.id, { ok }, { ok: () => this.act({ k: 'pickup', id: q.id }) }, dim)); } }
    if (!l.childNodes.length) l.append(h('p', 'none', me.state === 'ground' ? 'Nothing within reach. Things you drop land here.' : 'You cannot reach anything from here.'));
  }
  private drawPack() {
    const l = this.packList, me = this.me!, foot = me.state === 'ground', i = me.inv, used = load(i), room = capacity(i); text(this.capN, `${Math.round(used)} of ${room}`); bar(this.capB, used / room); flag(this.capB, 'low', used / room > 0.92); l.textContent = ''; const worn = h('div', 'wornrow');
    for (const [k, s] of [['helmet', i.helmet], ['vest', i.vest], ['pack', i.pack ? { id: i.pack, count: 1 } as Stack : null]] as const) { const e = h('div', s ? 'wear' : 'wear empty', s ? pic(s.id) : html('span', 'gap', ''), h('small', '', s ? `Level ${s.id.slice(-1)}` : k === 'pack' ? 'No pack' : k === 'vest' ? 'No vest' : 'No helmet')); if (s) { const a = ARMOUR[s.id as 'vest1']; if (a) { const b = h('i'); bar(b, (s.hp ?? a.hp) / a.hp); e.append(h('div', 'mini-bar', b)); } e.style.setProperty('--rare', `var(--${RARITY[s.id]})`); } worn.append(this.item(e, 'v:' + k, s && foot ? { alt: 'Drop' } : {}, s && foot ? { alt: () => this.act({ k: 'drop', id: s.id, count: 1 }) } : {})); } l.append(worn);
    const put = (id: ItemId, n: number, tips: Tips, a: { ok?(): void }) => l.append(this.row(id, n, kindOf(id) === 'ammo' ? this.guns(id) : DOES[id] ?? '', 'p:' + id, foot ? { ...tips, alt: 'Drop' } : kindOf(id) === 'attachment' ? tips : {}, foot ? { ...a, alt: () => this.drop(id, n) } : kindOf(id) === 'attachment' ? a : {})); let any = false;
    for (const id of HEALS) if (i.heals[id]) { any = true; put(id, i.heals[id], healHelps(me, id) ? { ok: 'Use' } : {}, { ok: () => { if (healHelps(me, id)) { this.act({ k: 'heal', id: id as HealId }); this.close(); } } }); } for (const id of THROWABLES) if (i.throws[id]) { any = true; put(id, i.throws[id], { ok: 'Hold it' }, { ok: () => { this.act({ k: 'hold', slot: id === 'frag' ? 3 : 4 }); this.close(); } }); } for (const id of AMMO) if (i.ammo[id]) { any = true; put(id, i.ammo[id], {}, {}); }
    for (const id of ATTACHMENTS) { const n = i.attachments.filter(a => a === id).length; if (n) { any = true; const on = i.weapons.some(w => w && fits(w.id, id)); put(id, n, on ? { ok: 'Fit' } : {}, { ok: () => this.fit(id) }); } } if (!any) l.append(h('p', 'none', 'Nothing in here yet.'));
  }
  private guns(id: ItemId) { const l = this.me!.inv.weapons.filter(w => w && WEAPON_INFO[w.id].ammo === id).map(w => WEAPON_INFO[w!.id].name); return l.length ? 'For ' + l.join(' and ') : 'No weapon for it yet'; }
  private drawArms() {
    const me = this.me!, foot = me.state === 'ground'; while (this.arms.childNodes.length > 1) this.arms.lastChild!.remove(); me.inv.weapons.forEach((w: WeaponInst | null, s) => {
      const box = h('div', 'arm' + (me.held === s ? ' held' : '')); if (!w) { box.classList.add('empty'); box.append(h('p', '', s === 2 ? 'No sidearm' : s ? 'No second weapon' : 'No weapon')); this.arms.append(box); return; } const t = tuned(w), slot = s as 0 | 1 | 2;
      const top = h('div', 'armtop', pic(w.id), h('div', 'armname', h('b', '', WEAPON_INFO[w.id].name), h('small', '', `${CLASS_NAME[WEAPON_INFO[w.id].cls]}, ${ITEM_NAME[WEAPON_INFO[w.id].ammo].toLowerCase()}`)), h('em', '', `${w.mag}/${t.capacity}`)); top.style.setProperty('--rare', `var(--${RARITY[w.id]})`); box.append(this.item(top, 'w' + s, !foot ? {} : { ok: me.held === s ? undefined : 'Take in hand', alt: 'Drop' }, !foot ? {} : { ok: () => this.act({ k: 'hold', slot }), alt: () => this.act({ k: 'drop', id: w.id, count: 1, slot }) }));
      const row = h('div', 'fits'); for (const at of slotsOf(w.id)) { const a = w.attach[at], e = h('div', a ? 'fit' : 'fit empty', a ? pic(a) : null, h('small', '', a ? ITEM_NAME[a].replace(' magazine', ' mag').replace(' sight', '') : SLOT_NAME[at])); row.append(this.item(e, `w${s}:${at}`, a ? { ok: 'Take off', alt: 'Take off' } : this.spare(w, at) ? { ok: 'Fit' } : {}, { ok: () => { const b = w.attach[at]; if (b) this.act({ k: 'detach', at, slot }); else { const c = this.spare(w, at); if (c) this.act({ k: 'attach', id: c, slot }); } }, ...(a ? { alt: () => this.act({ k: 'detach', at, slot }) } : {}) })); } if (row.childNodes.length) box.append(row); this.arms.append(box);
    });
  }
  private spare(w: WeaponInst, at: AttachSlot): AttachmentId | undefined { return this.me!.inv.attachments.find(a => ATTACH_SLOT[a] === at && fits(w.id, a)); }
  private fit(id: AttachmentId) {
    const l = this.me!.inv.weapons.map((w, s) => ({ w, s: s as 0 | 1 | 2 })).filter(q => q.w && fits(q.w.id, id)); if (!l.length) return; if (l.length === 1) { this.act({ k: 'attach', id, slot: l[0].s }); return; }
    this.asking = { n: 0, most: 0, step: 0, id }; this.ask.textContent = ''; this.ask.append(h('div', 'card', h('h2', '', `Fit the ${ITEM_NAME[id].toLowerCase()} to`), ...l.map(q => { const old = q.w!.attach[ATTACH_SLOT[id]]; return can(h('div', 'item', pic(q.w!.id), h('p', '', h('b', '', WEAPON_INFO[q.w!.id].name), old ? h('small', '', 'In place of the ' + ITEM_NAME[old].toLowerCase()) : null)), 'q' + q.s, { ok: () => { this.act({ k: 'attach', id, slot: q.s }); this.done(); } }); }), html('footer', 'keys', `<span>${g('ok')}Fit</span><span>${g('bye')}Cancel</span>`))); this.pop();
  }
  private drop(id: ItemId, n: number) {
    if (n <= 1) { this.act({ k: 'drop', id, count: 1 }); return; } const step = kindOf(id) === 'ammo' ? 10 : 1; this.asking = { n: kindOf(id) === 'ammo' ? Math.min(n, Math.max(step, Math.ceil(n / 20) * 10)) : 1, most: n, step, id }; this.ask.textContent = ''; const go = () => { this.act({ k: 'drop', id, count: this.asking!.n }); this.done(); };
    this.ask.append(h('div', 'card', h('div', 'askhead', pic(id), h('h2', '', `Drop ${ITEM_NAME[id].toLowerCase()}`)), can(h('div', 'amount', html('button', 'st', '<svg viewBox="0 0 16 16"><path d="M10.500 2 4.500 8l6 6"/></svg>'), h('p', '', this.askN, h('small', '', `of ${n}`)), html('button', 'st', '<svg viewBox="0 0 16 16"><path d="m5.500 2 6 6-6 6"/></svg>')), 'amount', { ok: go, side: d => { this.set(this.asking!.n + d * step); } }), html('footer', 'keys', `<span>${g('ok')}Drop</span><span>${g('alt2')}All of it</span><span>${g('bye')}Cancel</span>`))); const [a, b] = this.ask.querySelectorAll<HTMLElement>('.st'); a.dataset.d = '-1'; b.dataset.d = '1'; this.set(this.asking.n); this.pop();
  }
  private set(n: number) { const a = this.asking!; a.n = Math.max(1, Math.min(a.most, n === 11 && a.step === 10 ? 10 : n)); text(this.askN, a.n); }
  private back = ''; private pop() { this.back = this.nav.cur?.dataset.k ?? ''; show(this.ask, true); refresh(this.ask, this.input.device, this.settings); this.nav.enter(this.ask); }
  private done() { this.asking = null; show(this.ask, false); this.nav.enter(this.el, this.back); }
  private tipsNow(force = false) { const e = this.nav.cur; if (!force && e === this.shown && this.device === this.input.device) return; this.shown = e; this.device = this.input.device; const t = (e && this.tipOf.get(e)) || {}; this.tips.innerHTML = [t.ok && `<span>${g('ok')}${t.ok}</span>`, t.alt && `<span>${g('alt')}${t.alt}</span>`, this.found.length || this.crates.length ? `<span>${g('alt2')}Take what is useful</span>` : '', `<span>${g('tabL')}${g('tabR')}Columns</span>`, `<span>${g('bye')}Close</span>`].filter(Boolean).join(''); refresh(this.tips, this.input.device, this.settings); }
  private hop(d: 1 | -1) { const cols = [this.near, this.pack, this.arms], at = cols.findIndex(c => c.contains(this.nav.cur)); for (let k = 1; k < 3; k++) { const e = cols[(at + d * k + 6) % 3].querySelector<HTMLElement>('.f'); if (e) { this.nav.to(e); return; } } }
  /** Everything within reach that would do some good. The simulation takes twelve things in one go. */
  private all() {
    const me = this.me!, l: { s: Stack; c: number; k: number; id: number }[] = []; for (const c of this.crates) c.items.forEach((s, k) => l.push({ s, c: c.id, k, id: -1 })); for (const q of this.found) l.push({ s: q.item, c: -1, k: 0, id: q.id });
    const gone: typeof l = []; for (const { at, all } of haul(me, l.map(q => q.s))) { const q = l[at]; if (q.c < 0) this.act({ k: 'pickup', id: q.id }); else { this.act({ k: 'take', crate: q.c, index: q.k - gone.filter(o => o.c === q.c && o.k < q.k).length }); if (all) gone.push(q); } }
  }
  tick(dt: number, u: Menu) {
    if (this.toldT > 0 && (this.toldT -= dt) <= 0) show(this.told, false);
    if (this.asking) { if (u.back) { this.done(); return; } if (this.asking.most && u.alt2) this.set(1e9); if (u.up || u.down) { if (this.asking.most) this.set(this.asking.n + (u.up ? 1 : -1)); else this.nav.move(0, u.down ? 1 : -1); } else if (u.left || u.right) this.nav.move(u.right ? 1 : -1, 0); if (u.ok) this.nav.acts()?.ok?.(); return; }
    if (u.back) { this.close(); return; } if ((this.wait -= dt) <= 0) { this.wait = 0.1; this.look(); }
    if (u.up || u.down) this.nav.move(0, u.down ? 1 : -1); else if (u.left || u.right) this.nav.move(u.right ? 1 : -1, 0); if (u.tabL) this.hop(-1); if (u.tabR) this.hop(1); if (u.ok) { this.nav.sound('ok'); this.nav.acts()?.ok?.(); this.wait = 0.03; } if (u.alt) { this.nav.acts()?.alt?.(); this.wait = 0.03; } if (u.alt2) { this.all(); this.wait = 0.03; } this.tipsNow();
  }
}
const ORDER = ['weapon', 'gear', 'heal', 'attachment', 'throwable', 'ammo'];
