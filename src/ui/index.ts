// The interface: which screen is on, who gets the buttons, and the display during play. The screens are in menus.ts, bag.ts and mapview.ts, the display in hud.ts.
import type { Action, MatchState, Pawn, SimEvent } from '../shared/types.ts';
import { OUTFITS } from '../shared/outfits.ts';
import type { Frame, GameUi, Prompt, Screen, UiHost } from '../shared/view.ts';
import type { BrInput } from '../input/index.ts';
import { feel } from '../input/rumble.ts';
import { Bag } from './bag.ts';
import { flag, h, html, measure, show, text } from './dom.ts';
import { g, refresh } from './glyphs.ts';
import { Hud } from './hud.ts';
import { drawIsland, type MapArt } from './mapart.ts';
import { MapView } from './mapview.ts';
import * as menus from './menus.ts';
import { Nav } from './nav.ts';
import { gallery } from './pictures.ts';
import * as ending from './ending.ts';
import { file, loadCareer, saveCareer, type Result } from './records.ts';
import { statistics } from './stats.ts';
import { Counter, type How } from './tally.ts';

/** Things the host may offer beyond the contract: sounds for the menus. */
interface More { sound?(s: 'move' | 'ok' | 'back' | 'win' | 'lose'): void }
export interface BrUi extends GameUi { /** milliseconds this part took, for measuring */ cost: number; readonly mapReady: boolean }
export function createUi(root: HTMLElement, host: UiHost): BrUi {
  const input = host.input as BrInput, sound = (s: 'move' | 'ok' | 'back' | 'win' | 'lose') => (host as UiHost & More).sound?.(s), nav = new Nav(s => sound(s), () => input.device === 'keys'), hud = new Hud(input), front = h('div', 'front'), scrim = h('div', 'scrim'), toast = h('p', 'toast'), spec = html('div', 'spec', `<b></b><p></p><footer class="keys"><span>${g('tabL')}${g('tabR')}Someone else</span><span>${g('view')}<u class="padonly">Hold: </u>View</span><span>${g('bye')}Stop watching</span></footer>`);
  const load = html('section', 'loading', '<h1>Battle<br>Royale</h1><div class="bar"><i></i></div><p></p>'), loadB = load.querySelector('i')!, loadT = load.querySelector('p')!; root.append(hud.el, scrim, front, spec, toast, load); measure();
  let screen: Screen = 'loading', page = 'home', from: Screen = 'menu', match: MatchState | null = null, me: Pawn | null = null, art: MapArt | null = null, drawing = false, device = '', bound = '', toastT = 0, ended = 0, outAt = -1, how: How = 'zone', filed = false, result: Result | null = null, beat: string[] = [], fresh = false, work: Generator | null = null, wait = 0;
  const kit: menus.Kit & { match: MatchState | null } = { host, input, nav, match: null, go, say };
  const pages: Record<string, menus.Page> = { home: menus.home(kit), setup: menus.setup(kit), units: menus.units(kit), pause: menus.pause(kit), settings: menus.settings(kit), controls: menus.controls(kit), stats: statistics(kit), dead: ending.dead(kit), results: ending.results(kit) }, counter = new Counter(), map = new MapView(input, () => close()), act = (a: Action) => host.act(a), bag = new Bag(input, nav, host.settings, act, () => close());
  for (const p of Object.values(pages)) { show(p.el, false); front.append(p.el); } show(bag.el, false); show(map.el, false); front.append(bag.el, map.el); nav.listen(front); for (const e of [spec, toast, hud.el]) show(e, false);

  function say(t: string) { text(toast, t); show(toast, true); toastT = 4; }
  function go(p: string) { if (p === 'settings' || p === 'controls') { ui.show(p); return; } back = page; page = p; place(); }
  function close() { sound('back'); ui.show('game'); if (input.device === 'keys') input.lock(true); }
  const shown = (): string => screen === 'menu' ? page : screen;
  /** Puts the right things on the page for the screen we are on. */
  function place() {
    const s = shown(); for (const [k, p] of Object.entries(pages)) show(p.el, k === s); show(bag.el, s === 'inventory'); show(map.el, s === 'map'); show(load, s === 'loading'); show(hud.el, !!match && (s === 'game' || s === 'inventory' || s === 'dead' || s === 'results')); flag(hud.el, 'gone', s === 'results'); flag(hud.el, 'under', s === 'inventory'); flag(hud.el, 'out', s === 'dead'); flag(scrim, 'on', s === 'pause' || s === 'inventory' || ((s === 'settings' || s === 'controls') && !!match)); root.dataset.screen = s;
    front.style.pointerEvents = s === 'game' || s === 'loading' ? 'none' : 'auto'; measure(); if (s === 'inventory' && match && me) bag.open(match, me); else if (s === 'map') { nav.enter(null); map.open(match, me && me.state !== 'dead' ? me : null, host.world); } else if (pages[s]) pages[s].open(); else nav.enter(null); fresh = true;
  }
  async function chart() { if (drawing || !host.world) return; drawing = true; try { art = await drawIsland(host.world, () => new Promise(r => setTimeout(r, 12))); hud.setArt(art); map.art = art; } catch (e) { console.error(e); } work = gallery(OUTFITS.length); }
  /** Pictures for later, made while nobody is waiting for anything. */
  function busywork(dt: number) { if (work && (wait -= dt) <= 0) { wait = 0.05; if (work.next().done) work = null; } }
  function every(dt: number) {
    const tag = screen === 'game' ? bound : JSON.stringify(host.settings.keys) + JSON.stringify(host.settings.pad); if (fresh || device !== input.device || tag !== bound) { bound = tag; device = input.device; fresh = false; root.dataset.device = device; refresh(root, input.device, host.settings); document.documentElement.classList.toggle('nopointer', device === 'pad' || screen === 'game'); }
    if (hud.stale) { hud.stale = false; refresh(hud.el, input.device, host.settings); } if (toastT > 0 && (toastT -= dt) <= 0) show(toast, false);
  }
  // the end of a match comes unasked: whoever is still running or jumping must not pick something with it
  let quiet = 0, letGo = false;
  function calm(u: ReturnType<typeof input.ui>, dt: number) {
    if (quiet > 0) { quiet -= dt; u.ok = u.back = u.alt = u.alt2 = false; } if (letGo && Math.hypot(u.lx, u.ly) < 0.3) letGo = false; if (letGo || quiet > 0) u.up = u.down = u.left = u.right = false; return u;
  }
  function keysFor(dt: number) {
    const s = shown(), p = pages[s]; if (!p) return; const u = calm(input.ui(), dt); if (p.tick?.(dt, u) || shown() !== s || pages[shown()] !== p) return;
    if (u.back || (s === 'pause' && input.hit('pause'))) { if (p.back) { sound('back'); p.back(); } else if (s === 'setup' || s === 'units' || s === 'stats') { sound('back'); page = s === 'units' && back === 'setup' ? 'setup' : 'home'; place(); } else if (s === 'settings' || s === 'controls') { sound('back'); ui.show(from); } if (shown() !== s) return; }
    if (u.up || u.down) nav.move(0, u.down ? 1 : -1); else if (u.left || u.right) nav.move(u.right ? 1 : -1, 0); const a = nav.acts(); if (u.ok && a?.ok) { sound('ok'); a.ok(); } else if (u.alt && a?.alt) { sound('ok'); a.alt(); } if (u.scroll && nav.root) (nav.root.closest('.scroll') ?? nav.root).scrollTop += u.scroll * 60;
  }
  let back = 'home';
  function finish(m: MatchState) { if (filed) return; filed = true; const p = m.pawns[m.player]; if (!p) return; const won = m.winner === p.id; result = { place: p.place || 1, of: m.pawns.length, kills: p.kills, damage: p.damage, time: p.state === 'dead' ? p.diedAt : m.time, level: m.opts.difficulty, won, tally: counter.tally }; const r = file(loadCareer(), result, Date.now()); beat = r.beat; saveCareer(r.career); }

  const ui: BrUi = {
    cost: 0, get mapReady() { return !!art; }, get screen() { return screen; }, set screen(s) { this.show(s); }, get modal() { return screen !== 'game'; },
    show(s) {
      if ((s === 'dead' || s === 'results') && screen !== s) { quiet = 1.2; letGo = true; }
      if ((s === 'settings' || s === 'controls') && screen !== 'settings' && screen !== 'controls') from = screen; if (s === 'menu') { page = 'home'; match = me = null; kit.match = null; if (screen !== 'settings' && screen !== 'controls') back = 'home'; hud.reset(); chart(); } if (s === 'pause' || s === 'inventory' || s === 'map' || s === 'dead' || s === 'results') input.lock(false); if (s === 'pause' && screen !== 'settings' && screen !== 'controls') (pages.pause as ReturnType<typeof menus.pause>).reason(''); screen = s; place();
    },
    progress(k, t) { loadB.style.transform = `scaleX(${k})`; text(loadT, t); },
    async prepare() { await chart(); let t = performance.now(); if (work) while (!work.next().done) if (performance.now() - t > 40) { await new Promise(r => setTimeout(r, 0)); t = performance.now(); } work = null; },
    idle(dt) { const t0 = performance.now(); busywork(dt); every(dt); if (input.found) input.found = false; if (input.lost) { input.lost = false; say('Controller disconnected'); } keysFor(dt); every(0); this.cost = performance.now() - t0; },
    update(f, prompts) {
      const t0 = performance.now(), m = f.match, p = m.pawns[m.player] ?? null; if (m !== match) { match = m; kit.match = m; filed = false; outAt = -1; ended = 0; result = null; hud.reset(); hud.resize(); chart(); place(); } me = p; if (work && screen !== 'game') busywork(f.dt || 0.016);
      if (p) counter.read(m, p, f.events); feel(f.events, m, p, input); for (let i = 0; i < f.events.length; i++) { const e = f.events[i] as SimEvent; if (e.k === 'notice' && screen === 'inventory') bag.say(e.text); if (e.k === 'out' && p && e.who === p.id) { outAt = 0; how = e.how; finish(m); } else if (e.k === 'end') finish(m); }
      if (screen !== 'map' && screen !== 'pause' && screen !== 'settings' && screen !== 'controls' && screen !== 'results') hud.update(f, prompts, screen === 'game'); every(f.dt);
      // the controller went away
      if (input.found) { input.found = false; if (screen === 'pause') { (pages.pause as ReturnType<typeof menus.pause>).reason('Controller connected.'); } } if (input.lost) { input.lost = false; if (screen === 'game' || screen === 'inventory' || screen === 'map') { ui.show('pause'); input.lock(false); (pages.pause as ReturnType<typeof menus.pause>).reason('The controller disconnected, so the match is waiting. Turn it on again, or go on with the keyboard and mouse.'); } }
      const gone = !p || p.state === 'dead', watching = gone && screen === 'game' && f.me && f.me !== p; show(spec, !!watching); if (watching) { text(spec.children[0] as HTMLElement, f.me!.name); text(spec.children[1] as HTMLElement, `${OUTFITS[f.me!.skin % OUTFITS.length].name}, ${f.me!.kills} eliminations`); }
      if (outAt >= 0 && (outAt += f.dt) > 1.7) { outAt = -1; if (screen !== 'pause' && screen !== 'settings' && screen !== 'controls' && p && result) { const d = pages.dead as ReturnType<typeof ending.dead>; d.fill(result, how, beat); sound('lose'); ui.show('dead'); } } if (m.phase === 'over' && screen !== 'results' && screen !== 'dead' && outAt < 0 && (ended += f.dt) > (p && m.winner === p.id ? 0.35 : 2.5) && (screen === 'game' || screen === 'inventory' || screen === 'map')) { finish(m); if (result) { const r = pages.results as ReturnType<typeof ending.results>; r.fill(result, m.pawns[m.winner] ?? null, beat); if (result.won) sound('win'); } ui.show('results'); }
      if (screen === 'game') { if (input.hit('pause')) ui.show('pause'); else if (watching) { const u = input.ui(); if (u.tabL) host.spectate(-1); else if (u.tabR) host.spectate(1); else if (u.back && result) { (pages.dead as ReturnType<typeof ending.dead>).fill(result, how, beat); ui.show('dead'); quiet = 0.2; } else if (input.hit('map')) ui.show('map'); } else if (!gone) { if (input.hit('inventory')) ui.show('inventory'); else if (input.hit('map')) ui.show('map'); } }
      else if (screen === 'inventory') { if (gone) ui.show('game'); else if (input.hit('pause') || (input.device === 'keys' && input.hit('inventory')) ) close(); else if (input.hit('map')) ui.show('map'); else bag.tick(f.dt || 0.016, input.ui()); }
      else if (screen === 'map') { if (input.hit('pause')) close(); else map.tick(f.dt || 0.016, input.ui()); }
      else keysFor(f.dt || 0.016);
      if (screen !== 'game') every(0); this.cost = performance.now() - t0;
    },
  };
  addEventListener('resize', () => { measure(); hud.resize(); if (screen === 'map') map.resize(); }); (window as any).document.fonts?.load('700 20px "Barlow Condensed"').then(() => { hud.resize(); }); return ui;
}
