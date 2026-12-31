// Everything on screen during play. Nothing here is rebuilt while the game runs: each value is compared with what is shown and written only when it differs.
import { CHUTE_AUTO, MAX_HEALTH } from '../shared/constants.ts';
import { HEALS, ITEM_NAME, WEAPON_INFO, isWeapon, type HealId, type ItemId } from '../shared/items.ts';
import type { MatchState, Pawn, SimEvent, Stack } from '../shared/types.ts';
import type { Frame, Prompt } from '../shared/view.ts';
import { ARMOUR, BREATH } from '../sim/balance.ts';
import { RARITY } from '../sim/lootTables.ts';
import { tuned } from '../sim/weaponStats.ts';
import { WHEEL, type BrInput } from '../input/index.ts';
import { healHelps, needsHold } from '../input/interact.ts';
import { bar, clock, flag, h, html, plural, show, style, text, wind, bearing } from './dom.ts';
import { g } from './glyphs.ts';
import { Compass } from './compass.ts';
import { loadBest } from './records.ts';
import { Optics } from './optics.ts';
import { Marks } from './marks.ts';
import { Minimap } from './minimap.ts';
import { picture } from './pictures.ts';
import { CLASS_NAME, heldName, outText } from './words.ts';

const FIGURE = { stand: '<circle cx="12" cy="4.6" r="3.1"/><path d="M8.2 9h7.6l1.4 9.4-2 .4L14.6 32h-2l-.6-10-.6 10h-2L8.8 18.8l-2-.4z"/>', crouch: '<circle cx="14.5" cy="10.6" r="3.1"/><path d="M10 15h7l1.4 6.8 1.6 3-1.6 7.2h-2.2l1-6.2-4.4-2.6-2.4 3.4L4.6 32H2.2l4.6-8.4z"/>', prone: '<circle cx="21" cy="24.4" r="2.9"/><path d="M1 27.6 9 26l9-1.4 1 4.2h4v2.4H12L1 31.6z"/>' } as const;
const HELMET = 'M3 15a9 9.5 0 0 1 18 0v2.4h-5.4L14.4 14H3z', VEST = 'M6 2h3.2q2.8 3.4 5.6 0H18l1.4 6.4L18.6 21H5.4L4.6 8.4z', TURN = 300 / 400;
const img = (cls = '') => { const e = h<HTMLImageElement>('img', cls); e.alt = ''; return e; };
const src = (e: HTMLImageElement, id: ItemId | null) => { if ((e as any)._i === id) return; (e as any)._i = id; if (id) e.src = picture(id); show(e, !!id); };
interface Line { el: HTMLElement; t: number }

export class Hud {
  el = h('div', 'hud'); mini = new Minimap(); compass = new Compass(); marks = new Marks(); private input: BrInput; private w = 1280; private hh = 800;
  // top
  private zoneT = h('p', 'zone'); private zoneN = h('p', 'zone2'); private place = h('p', 'place'); private notes = h('div', 'notes'); private warn = html('div', 'warn', '<svg viewBox="-12 -12 24 24"><path d="M0-10 8 8 0 4-8 8Z"/></svg><b></b><span></span>'); private warnA = this.warn.children[0] as SVGElement; private warnB = this.warn.children[1] as HTMLElement; private warnC = this.warn.children[2] as HTMLElement;
  private alive = h('b'); private aliveT = h('span'); private kills = h('b'); private killsT = h('span'); private feed = h('div', 'feed'); private fps = h('p', 'fps');
  // middle
  private cross = html('div', 'cross', '<i></i><i></i><i></i><i></i><u></u><em></em>'); private optics = new Optics(); private edge = h('div', 'edge'); private big = html('div', 'big', '<b></b><span></span>'); private prompts = h('div', 'prompts'); private rows: { el: HTMLElement; g: HTMLElement; pic: HTMLImageElement; t: HTMLElement; s: HTMLElement; n: HTMLElement; k: HTMLElement }[] = [];
  private busy = html('div', 'busy', `<p><span></span><b></b></p><div><i></i></div><small>${g('heal')}Stop</small>`); private busyT = this.busy.querySelector('span')!; private busyN = this.busy.querySelector('b')!; private busyB = this.busy.querySelector<HTMLElement>('div i')!; private busyS = this.busy.querySelector('small')!; private breath = html('div', 'busy breath', '<p><span>Breath</span></p><div><i></i></div>'); private breathB = this.breath.querySelector('i')!; private wheel = h('div', 'wheel'); private spokes: { el: HTMLElement; n: HTMLElement }[] = []; private wheelT = h('p');
  // bottom left
  private hp = h('b', 'hpn'); private hpB = h('i'); private hpG = h('i', 'ghost'); private boost = h('i'); private boostBox = h('div', 'boost', this.boost); private fig = html('div', 'figure', `<svg viewBox="0 0 24 34"><g></g></svg>`); private figG = this.fig.querySelector('g')!; private figNow = ''; private vest: Worn; private helmet: Worn; private ghost = 1; private torch = html('i', 'torch', '<svg viewBox="0 0 24 24"><path d="M3 9h9l4-3v12l-4-3H3zM18.500 8l3-2M19 12h4M18.500 16l3 2"/></svg>');
  // bottom right
  private guns = h('div', 'guns'); private gunPic = img('gunpic'); private gunName = h('span', 'gunname'); private mode = html('span', 'mode', '<svg viewBox="0 0 30 16"><g></g></svg>'); private modeG = this.mode.querySelector('g')!; private mag = h('b', 'mag'); private spare = h('span', 'spare'); private others: HTMLImageElement[] = [img(), img()]; private otherBox = html('div', 'others', g('swap')); private frag = count('frag'); private smoke = count('smoke'); private throwBox = html('div', 'kit', g('grenade')); private heals: ReturnType<typeof count>[] = HEALS.map(count); private healBox = html('div', 'kit', g('heal'));
  // travelling
  private car = html('div', 'car', `<p><b></b><span>km/h</span></p><div class="wear"><i></i></div><small></small><div class="keys"><span>${g('handbrake')}Handbrake</span><span>${g('leave')}Get out</span></div>`); private speed = this.car.querySelector('b')!; private carKeys = this.car.querySelector<HTMLElement>('.keys')!; private brake = this.car.querySelector<HTMLElement>('.keys span')!; private wear = this.car.querySelector<HTMLElement>('.wear i')!; private carName = this.car.querySelector('small')!;
  private air = html('div', 'air', `<svg class="dial" viewBox="-60 -60 120 120"><circle r="56"/><path class="danger"/><g class="ticks"></g><g class="hand"><path d="M0-44 4.500 6h-9z"/><circle r="5.500"/></g></svg><p><b></b><span>m up</span></p>`); private hand = this.air.querySelector<SVGElement>('.hand')!; private alt = this.air.querySelector('b')!; private hints = h('div', 'hints'); private hint1 = h('b'); private hint2 = h('p', ''); private hintNow = '';
  private lines: Line[] = []; private noted: Line[] = []; private placeNow = -1; private placeT = 0; private bigT = 0; private lookT = 0; private frames = 0; private span = 0; private art = false; private lastMode = ''; private spreadNow = -1;

  constructor(input: BrInput) {
    this.input = input; this.vest = new Worn('vest', VEST); this.helmet = new Worn('helmet', HELMET); const left = h('div', 'tl', this.mini.el, h('div', 'zonebox', this.zoneT, this.zoneN)), top = h('div', 'top', this.compass.el, this.place, this.warn, this.notes), right = h('div', 'tr', h('div', 'tally', h('p', '', this.alive, this.aliveT), h('p', '', this.kills, this.killsT)), this.feed, this.fps);
    for (let i = 0; i < 3; i++) { const gl = html('span', 'pg', i ? '' : g('use')), pic = img(), t = h('b'), s = h('small'), n = h('em'), k = h('i', 'hold'), el = h('div', i ? 'prompt less' : 'prompt', gl, pic, h('p', '', t, s), n, k); show(el, false); this.rows.push({ el, g: gl, pic, t, s, n, k }); this.prompts.append(el); }
    WHEEL.forEach((id, i) => { const p = img(), n = h('b'), el = h('div', 'spoke s' + i, p, h('span', '', ITEM_NAME[id]), n); src(p, id); this.spokes.push({ el, n }); this.wheel.append(el); }); this.wheel.append(this.wheelT);
    const bl = h('div', 'bl', this.fig, h('div', 'body', h('div', 'worn', this.helmet.el, this.vest.el, this.torch), this.boostBox, h('div', 'hp', this.hpG, this.hpB, this.hp))); this.throwBox.append(this.frag.el, this.smoke.el); this.healBox.append(...this.heals.map(q => q.el)); this.otherBox.append(...this.others);
    this.guns.append(this.otherBox, h('div', 'gun', h('div', 'gunhead', this.gunName, this.mode), this.gunPic, h('p', 'ammo', this.mag, this.spare)), h('div', 'kits', this.throwBox, this.healBox)); this.hints.append(this.hint1, this.hint2);
    const t = this.air.querySelector('.ticks')!; let s = ''; for (let m = 0; m <= 400; m += 20) { const a = (m * TURN - 150) * Math.PI / 180, r = m % 100 ? 49 : 45, x = Math.sin(a), y = -Math.cos(a); s += `<path d="M${(x * r).toFixed(1)} ${(y * r).toFixed(1)}L${(x * 53).toFixed(1)} ${(y * 53).toFixed(1)}"/>`; if (m % 100 === 0) s += `<text x="${(x * 34).toFixed(1)}" y="${(y * 34 + 4.500).toFixed(1)}">${m / 100}</text>`; } t.innerHTML = s; const p = (m: number) => { const a = (m * TURN - 150) * Math.PI / 180; return `${(Math.sin(a) * 51).toFixed(1)} ${(-Math.cos(a) * 51).toFixed(1)}`; }; this.air.querySelector('.danger')!.setAttribute('d', `M${p(0)}A51 51 0 0 1 ${p(CHUTE_AUTO)}`);
    for (const e of [this.warn, this.big, this.busy, this.breath, this.wheel, this.car, this.air, this.hints, this.fps, this.place, this.torch]) show(e, false);
    this.el.append(this.optics.el, this.edge, this.cross, this.marks.el, left, top, right, this.prompts, this.busy, this.breath, this.wheel, this.big, bl, this.guns, this.car, this.air, this.hints);
  }
  setArt(a: Minimap['art']) { this.mini.art = a; this.art = !!a; }
  resize() { this.w = innerWidth; this.hh = innerHeight; this.mini.resize(); this.compass.resize(); this.spreadNow = -1; }
  reset() { for (const l of [...this.lines, ...this.noted]) l.el.remove(); this.lines.length = this.noted.length = 0; this.marks.clear(); this.mini.reset(); this.placeNow = -1; this.bigT = 0; show(this.big, false); this.ghost = 1; this.hintNow = ''; this.learn = 0; this.teach = loadBest().games < 3 ? 10 : 0; }
  note(t: string, warm = false) { const last = this.noted[this.noted.length - 1]; if (last && last.el.textContent === t) { last.t = 3.2; return; } const el = h('p', warm ? 'warm' : '', t); this.notes.append(el); this.noted.push({ el, t: 3.6 }); if (this.noted.length > 2) this.noted.shift()!.el.remove(); }
  shout(a: string, b: string, secs = 2.6, win = false) { text(this.big.children[0] as HTMLElement, a); text(this.big.children[1] as HTMLElement, b); flag(this.big, 'win', win); show(this.big, true); this.bigT = secs; }

  private events(f: Frame, me: Pawn | null) {
    const m = f.match; for (let i = 0; i < f.events.length; i++) {
      const e = f.events[i]; if (me) this.marks.event(e, f, me.id);
      switch (e.k) {
        case 'out': this.feedLine(m, e); if (me && e.by === me.id && e.who !== me.id) this.shout(`${me.isPlayer ? 'You' : me.name} ${e.how === 'melee' ? 'knocked' : 'took'} out ${m.pawns[e.who].name}`, `${plural(me.kills, 'elimination')}${e.distance > 30 ? `, from ${Math.round(e.distance)} m` : ''}`); break;
        case 'notice': this.note(e.text); break;
        case 'zone': if (e.phase === 'shrink') this.note('The circle is closing in', true); else if (e.phase === 'wait') this.note(e.stage ? 'A smaller circle has been set' : 'The first circle has been set'); break;
        case 'supply': if (e.what === 'plane') this.note('Supply aircraft on its way', true); else if (e.what === 'release') this.note('Supply crate released', true); else if (e.what === 'landed') this.note('The supply crate is down', true); break;
        case 'pickup': if (me && e.who === me.id && f.settings) this.note(`${ITEM_NAME[e.item]}${e.count > 1 ? ', ' + e.count : ''}`); break;
        default: }
    }
  }
  private feedLine(m: MatchState, e: Extract<SimEvent, { k: 'out' }>) {
    const mine = m.player, a = e.by >= 0 && e.by !== e.who ? m.pawns[e.by] : null, b = m.pawns[e.who], el = h('p', (a && a.id === mine) || b.id === mine ? 'mine' : ''); if (a) { const how = e.how as string; el.append(h('b', '', a.name)); if (how in RARITY) { const p = img(isWeapon(how as ItemId) ? 'long' : ''); p.src = picture(how as ItemId); el.append(p); } else el.append(h('span', '', outText(e.how, true))); if (e.head) el.append(html('i', 'headshot', '<svg viewBox="-10 -10 20 20"><circle r="6.500"/><path d="M0-9.500V-3M0 3v6.500M-9.500 0H-3M3 0h6.500"/></svg>')); el.append(h('b', '', b.name)); } else el.append(h('b', '', b.name), h('span', '', b.id === mine ? outText(e.how, false).replace(/^was /, 'were ') : outText(e.how, false)));
    this.feed.append(el); this.lines.push({ el, t: 7 }); if (this.lines.length > 5) this.lines.shift()!.el.remove();
  }

  /** `full`: the game itself is on screen, not the backpack over it. */
  update(f: Frame, prompts: Prompt[], full: boolean) {
    const m = f.match, me = f.me, dt = f.dt, s = f.settings; this.events(f, me); for (const l of [this.lines, this.noted]) while (l.length && (l[0].t -= dt) <= 0) l.shift()!.el.remove(); for (let i = 1; i < this.lines.length; i++) this.lines[i].t -= dt; for (let i = 1; i < this.noted.length; i++) this.noted[i].t -= dt;
    this.frames++; this.span += dt; show(this.fps, s.showFps); if (this.span > 0.5) { if (s.showFps) text(this.fps, `${Math.round(this.frames / this.span)} fps`); this.frames = 0; this.span = 0; }
    if (!me) return; const alive = me.state !== 'dead', foot = me.state === 'ground' || me.state === 'swim', drive = me.state === 'vehicle', fly = me.state === 'plane' || me.state === 'freefall' || me.state === 'chute', mine = me.isPlayer;
    text(this.alive, m.alive); text(this.aliveT, 'left'); text(this.kills, me.kills); text(this.killsT, me.kills === 1 ? 'elimination' : 'eliminations');
    this.compass.update(f, this.input.marker); this.mini.update(f, this.input.marker); this.zone(f, me, dt); this.town(f, me, dt); this.middle(f, me, full, dt); this.marks.update(f, dt, this.w, this.hh); this.offers(me, full && mine && !fly ? prompts : NONE); this.hands(me); this.health(f, me, dt);
    show(this.guns, foot && alive); if (foot) this.weapon(me); show(this.car, drive); if (drive) this.vehicle(m, me); show(this.air, me.state === 'freefall' || me.state === 'chute'); if (fly && mine) this.learn = this.teach; else if (foot) this.learn -= dt; const tip = me.state === 'ground' && mine && this.learn > 0; show(this.hints, (fly || tip) && mine && full); if (fly) this.flying(f, me); else if (tip) this.lesson();
    if (this.bigT > 0 && (this.bigT -= dt) <= 0) show(this.big, false);
    const w = this.input.wheel; show(this.wheel, w.open && full && mine && foot); if (w.open) { for (let i = 0; i < 4; i++) { const id = WHEEL[i], n = me.inv.heals[id], q = this.spokes[i]; text(q.n, n); flag(q.el, 'on', w.pick === i); flag(q.el, 'none', !n || !healHelps(me, id)); } const id = WHEEL[w.pick]; text(this.wheelT, !id ? 'Pick with the right stick, then let go' : !me.inv.heals[id] ? 'You have none' : healHelps(me, id) ? HEAL_TEXT[id] : 'Would not help right now'); }
  }
  private zone(f: Frame, me: Pawn, dt: number) {
    const z = f.match.zone, x = me.pos.x, y = me.pos.z; if (z.phase === 'idle') { text(this.zoneT, ''); text(this.zoneN, ''); show(this.warn, false); return; } const out = Math.hypot(x - z.x, y - z.z) - z.r, next = Math.hypot(x - z.nx, y - z.nz) - z.nr; void dt;
    text(this.zoneT, z.phase === 'done' ? 'The circle has closed' : z.phase === 'wait' ? `Circle closes in ${clock(z.left)}` : `Closing ${clock(z.left)}`); flag(this.zoneT, 'hot', z.phase === 'shrink'); text(this.zoneN, z.phase === 'done' ? '' : next > 0 ? `${round10(next)} m to the next` : 'You are inside the next'); flag(this.zoneN, 'far', next > 0);
    const bad = out > 0 && me.state !== 'plane' && me.state !== 'freefall' && me.state !== 'chute' && me.state !== 'dead'; show(this.warn, bad); if (!bad) return; const a = Math.atan2(-(z.x - x), -(z.z - y)), yaw = me.isPlayer ? me.intent.yaw : me.yaw, d = Math.round(-(a - yaw) * 180 / Math.PI); style(this.warnA, 'transform', d, `rotate(${d}deg)`); text(this.warnB, 'Outside the circle'); text(this.warnC, `${Math.max(1, Math.round(out))} m ${wind(bearing(a))}`);
  }
  private town(f: Frame, me: Pawn, dt: number) { if (this.placeT > 0 && (this.placeT -= dt) <= 0) show(this.place, false); if ((this.lookT -= dt) > 0) return; this.lookT = 0.4; if (me.state === 'plane' || me.state === 'dead') return; const p = f.world.placeAt(me.pos.x, me.pos.z), id = p ? p.id : -1; if (id === this.placeNow) return; this.placeNow = id; if (p) { text(this.place, p.name); show(this.place, true); this.placeT = 3.4; } }
  private middle(f: Frame, me: Pawn, full: boolean, dt: number) {
    const w = me.held >= 0 && me.held < 3 ? me.inv.weapons[me.held as 0] : null, glass = this.optics.update(f, me, full, this.hh); void dt; flag(this.el, 'scoped', glass > 0.4);
    const on = full && !glass && me.state === 'ground' && me.move.k !== 'roll' && !(f.firstPerson && me.ads > 0.55) && me.busy.k !== 'heal' && !this.input.wheel.open; show(this.cross, on); if (!on) return;
    const armed = !!w, throwing = me.held === 3 || me.held === 4; flag(this.cross, 'bare', !armed); flag(this.cross, 'ring', throwing || (!!w && WEAPON_INFO[w.id].cls === 'shotgun')); if (!armed && !throwing) return;
    const t = Math.tan(throwing ? 0.03 : me.spread) / Math.tan(f.stage.camera.fov * Math.PI / 360) * this.hh / 2, r = Math.round(Math.max(3, Math.min(t, this.hh * 0.2)) * 2) / 2; if (r === this.spreadNow) return; this.spreadNow = r; const c = this.cross.children as unknown as HTMLElement[]; c[0].style.transform = `translate(0,${-r}px)`; c[1].style.transform = `translate(${r}px,0)`; c[2].style.transform = `translate(0,${r}px)`; c[3].style.transform = `translate(${-r}px,0)`; c[5].style.transform = `scale(${(r / 50).toFixed(3)})`;
  }
  private offers(me: Pawn, l: Prompt[]) {
    for (let i = 0; i < 3; i++) { const r = this.rows[i], p = l[i]; show(r.el, !!p); if (!p) continue; const gun = p.item && isWeapon(p.item), keep = i === 0 && needsHold(me, p); src(r.pic, p.item ?? null); flag(r.pic, 'long', !!gun); text(r.t, p.item ? ITEM_NAME[p.item] : p.text); text(r.s, keep ? 'Hold. ' + (gun ? p.text : 'Yours is as good or better') : gun && i === 0 ? CLASS_NAME[WEAPON_INFO[p.item as 'falcon'].cls] : ''); text(r.n, p.count && p.count > 1 ? p.count : ''); style(r.el, '--rare', p.item ? RARITY[p.item] : 'none', p.item ? `var(--${RARITY[p.item]})` : 'var(--cream)'); if (!i) bar(r.k, this.input.holding); }
  }
  private hands(me: Pawn) {
    const b = me.busy, on = b.k === 'reload' || b.k === 'heal'; show(this.busy, on); if (on) { text(this.busyT, b.k === 'reload' ? 'Reloading' : ITEM_NAME[b.id as HealId]); text(this.busyN, Math.max(0, b.total - b.t).toFixed(1)); const k = Math.round(b.t / b.total * 200) / 200; style(this.busyB, 'transform', k, `scaleX(${k})`); show(this.busyS, b.k === 'heal' && me.isPlayer); }
    const w = me.breath < BREATH.max - 0.05; show(this.breath, w); if (w) { bar(this.breathB, me.breath / BREATH.max); flag(this.breath, 'low', me.breath < 5); }
  }
  private health(f: Frame, me: Pawn, dt: number) {
    const k = Math.max(0, me.health / MAX_HEALTH); if (this.ghost > k) this.ghost = Math.max(k, this.ghost - dt * 0.45); else this.ghost = k; bar(this.hpB, k); bar(this.hpG, this.ghost); text(this.hp, Math.ceil(me.health)); flag(this.hpB, 'low', k < 0.35); show(this.boostBox, me.boost > 0.5); if (me.boost > 0.5) bar(this.boost, me.boost / 100); this.vest.set(me.inv.vest); this.helmet.set(me.inv.helmet); show(this.torch, me.torch);
    const fig = me.state === 'ground' ? me.stance : 'stand'; if (fig !== this.figNow) { this.figNow = fig; this.figG.innerHTML = FIGURE[fig]; } show(this.fig, me.state === 'ground'); const e = me.state === 'dead' ? 0 : Math.round(Math.max(0, 1 - k / 0.4) * 20) / 20; style(this.edge, 'opacity', e); show(this.edge, e > 0); void f;
  }
  private weapon(me: Pawn) {
    const i = me.inv, h0 = me.held, w = h0 >= 0 && h0 < 3 ? i.weapons[h0 as 0] : null, thr = h0 === 3 ? 'frag' : h0 === 4 ? 'smoke' : null; src(this.gunPic, w ? w.id : thr); flag(this.gunPic, 'small', !!thr); text(this.gunName, heldName(me)); if (w) { const t = tuned(w), n = i.ammo[WEAPON_INFO[w.id].ammo]; text(this.mag, w.mag); text(this.spare, n); flag(this.mag, 'low', w.mag <= t.capacity * 0.25); flag(this.spare, 'low', !n); } else { text(this.mag, thr ? i.throws[thr] : ''); text(this.spare, ''); flag(this.mag, 'low', false); }
    const mode = w ? tuned(w).auto ? w.mode : 'one' : ''; if (mode !== this.lastMode) { this.lastMode = mode; show(this.mode, !!mode); this.modeG.innerHTML = mode === 'auto' ? ROUND(3) + ROUND(12) + ROUND(21) : mode ? ROUND(21) : ''; }
    let n = 0; for (let k = 0; k < 3 && n < 2; k++) { const o = i.weapons[k as 0]; if (o && k !== h0) src(this.others[n++], o.id); } for (let k = n; k < 2; k++) src(this.others[k], null); show(this.otherBox, n > 0);
    this.frag.set(i.throws.frag, h0 === 3); this.smoke.set(i.throws.smoke, h0 === 4); show(this.throwBox, i.throws.frag + i.throws.smoke > 0); let any = 0; for (let k = 0; k < HEALS.length; k++) { const c = i.heals[HEALS[k]]; any += c; this.heals[k].set(c, false); } show(this.healBox, any > 0);
  }
  private vehicle(m: MatchState, me: Pawn) { const v = m.vehicles[me.vehicle]; if (!v) return; text(this.speed, Math.round(Math.abs(v.speed) * 3.6)); const k = v.health / 100; bar(this.wear, k); flag(this.wear, 'low', k < 0.35); show(this.brake, v.kind !== 'boat'); show(this.carKeys, me.isPlayer); text(this.carName, k < 0.35 ? 'Badly damaged' : VEHICLE_NAME[v.kind]); }
  private learn = 0; private teach = 0;
  /** For the first few seconds on the ground, in the first few matches. */
  private lesson() { if (this.hintNow === 'lesson') return; this.hintNow = 'lesson'; this.hint1.innerHTML = ''; this.hint2.innerHTML = `${g('roll')}<span class="padonly">Twice while moving, or at a run:</span> Roll${g('melee')}Melee${g('inventory')}Backpack`; this.stale = true; }
  private flying(f: Frame, me: Pawn) {
    const w = f.world, x = me.pos.x, z = me.pos.z, up = Math.max(0, me.pos.y - Math.max(w.ground(x, z), w.waterLevel(x, z))), p = f.match.plane; const a = Math.round((Math.min(400, up) * TURN - 150) * 2) / 2; style(this.hand, 'transform', a, `rotate(${a}deg)`); text(this.alt, Math.round(up)); if (!me.isPlayer) return;
    const over = me.state === 'plane' ? w.placeAt(x, z) : null, key = me.state === 'plane' ? p.jumpOpen ? 'open' + (over?.id ?? -1) : 'wait' : me.state + (up < CHUTE_AUTO + 60 ? 'low' : ''); if (key === this.hintNow) return; this.hintNow = key;
    this.hint1.innerHTML = key.startsWith('open') ? `${g('jump')}Jump` : key === 'wait' ? 'Ramp opens soon' : me.state === 'freefall' ? `${g('jump')}Open the parachute` : 'Parachute open'; this.hint2.innerHTML = me.state === 'plane' ? `${over ? `Over ${over.name}. ` : ''}${g('map')}See where you are flying` : me.state === 'freefall' ? up < CHUTE_AUTO + 60 ? `It opens by itself at ${CHUTE_AUTO} m` : `${g('lstick')}Steer. Look down to dive, look ahead to glide` : `${g('lstick')}Forwards is faster and lower, back is slower`; this.stale = true;
  }
  /** new buttons were written and need their pictures */ stale = false;
  /** Rebuild sizes, for tests. */ get ready() { return this.art; }
}
const NONE: Prompt[] = [], ROUND = (x: number) => `<path d="M${x} 15V6q0-4 3-5.500 3 1.500 3 5.500v9z"/>`, round10 = (v: number) => v < 100 ? Math.max(1, Math.round(v)) : Math.round(v / 10) * 10, VEHICLE_NAME = { hatch: 'Hatchback', pickup: 'Pickup', fourby: '4x4', boat: 'Boat' } as const;
const HEAL_TEXT: Record<HealId, string> = { bandage: 'Bandage: a little health, up to 75', medkit: 'Medkit: full health, takes 6.5 s', drink: 'Energy drink: slow healing, quicker feet', syringe: 'Adrenaline: health and full boost' };
/** A vest or helmet: its shape empties as it wears. */
class Worn {
  el: HTMLElement; private fill: SVGElement; private n: HTMLElement; private max: number;
  constructor(kind: string, path: string) { this.el = html('div', 'wornbit', `<svg viewBox="0 0 24 24"><defs><clipPath id="c-${kind}"><path d="${path}"/></clipPath></defs><path class="back" d="${path}"/><g clip-path="url(#c-${kind})"><rect class="fill" x="0" y="0" width="24" height="24"/></g><path class="line" d="${path}"/></svg><b></b>`); this.fill = this.el.querySelector('.fill')!; this.n = this.el.querySelector('b')!; this.max = kind === 'vest' ? 21 : 18; }
  set(s: Stack | null) { flag(this.el, 'none', !s); text(this.n, s ? s.id.slice(-1) : ''); const a = s && ARMOUR[s.id as 'vest1'], k = a ? Math.max(0, Math.min(1, (s!.hp ?? a.hp) / a.hp)) : 0, y = Math.round((1 - k) * this.max * 2) / 2; style(this.fill, 'transform', y, `translateY(${y}px)`); flag(this.el, 'low', !!s && k < 0.3); }
}
function count(id: ItemId) { const p = img(), n = h('b'), el = h('span', 'cnt', p, n); let was = -1; src(p, id); return { el, set(v: number, on: boolean) { flag(el, 'on', on); if (v === was) return; was = v; text(n, v); show(el, v > 0); } }; }
