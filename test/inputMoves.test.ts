// The buttons that mean two things: right stick (melee, view) and B (crouch, lie down, roll). The whole input runs, with a made-up browser round it.
import { ok } from './check.ts';
import { put, testMatch, testWorld } from './coreWorld.ts';
import { assign, B, clashes, keyOf, listFor, padOf } from '../src/input/bindings.ts';
import { clean } from '../src/input/settings.ts';
import { feel } from '../src/input/rumble.ts';
import { outStory, outText } from '../src/ui/words.ts';
const on: Record<string, ((e: any) => void)[]> = {}, G = globalThis as any, hear = (n: string, f: (e: any) => void) => (on[n] ??= []).push(f), send = (n: string, e: object = {}) => { for (const f of on[n] ?? []) f({ preventDefault() {}, ...e }); };
G.addEventListener = hear; G.window = G; G.document = { addEventListener: hear, pointerLockElement: null, hidden: false, hasFocus: () => true, exitPointerLock() {} };
const pad = { connected: true, index: 0, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }; Object.defineProperty(G, 'navigator', { value: { getGamepads: () => [pad] }, configurable: true });
const { createInput, HOLD } = await import('../src/input/index.ts');
const s = clean({}), I = createInput({ requestPointerLock() {} } as any, s), m = testMatch(testWorld()), me = m.pawns[0], dt = 1 / 60; put(me, 0, 0, 0); let views = 0;
const btn = (b: number, v: boolean) => { pad.buttons[b].pressed = v; pad.buttons[b].value = +v; }, lean = (x: number, z: number) => { pad.axes[0] = x; pad.axes[1] = -z; };
/** Runs frames and lists what was asked for. The stance follows at once, as the rules would do it. */
const run = (secs: number) => { const l: string[] = []; for (let t = 0; t < secs - 1e-9; t += dt) { I.poll(dt); I.apply(m, me, me.intent, dt, [], 1); if (I.hit('view')) views++; for (const a of me.intent.actions) { l.push(a.k === 'stance' ? a.to : a.k); if (a.k === 'stance') me.stance = a.to; } me.intent.actions.length = 0; } return l; };
const tap = (b: number, secs = 0.08) => { btn(b, true); const a = run(secs); btn(b, false); return [...a, ...run(0.05)]; }, rest = () => { lean(0, 0); me.stance = 'stand'; run(1); views = 0; }, is = (a: string[], b: string, t: string) => ok(a.join() === b, `${t}: ${a.join() || 'nothing'}`);
rest();
// ---- right stick
is(tap(B.RS), 'melee', 'a tap of the right stick is a blow'); ok(views === 0, 'and leaves the view alone'); btn(B.RS, true); is(run(0.3), '', 'nothing while it is still undecided'); is(run(0.2), '', 'nothing when held'); ok(views === 1, 'the view changes once, while it is still down'); btn(B.RS, false); is(run(0.3), '', 'letting go then does not swing'); ok(views === 1 && HOLD.view === 0.35, 'nor change it again');
btn(B.RS, true); run(0.1); for (let i = 0; i < 5; i++) I.poll(dt); is((() => { const a = run(0.05); btn(B.RS, false); return [...a, ...run(0.1)]; })(), '', 'a press from before a menu closed does nothing');
// ---- B
rest(); is(tap(B.B), 'crouch', 'a single tap crouches'); run(0.5); is(tap(B.B), 'stand', 'and gets up'); btn(B.B, true); is(run(0.5), 'crouch,prone', 'holding lies down'); btn(B.B, false); run(0.1);
rest(); is([...tap(B.B), ...tap(B.B)], 'crouch,stand', 'twice while standing still is down and up, no roll');
rest(); lean(0, 1); is(tap(B.B), 'crouch', 'a single tap while walking still crouches'); is(tap(B.B), 'stand,roll', 'a second one rolls, back on the feet'); is(run(0.5), '', 'and nothing follows');
rest(); lean(1, 0); tap(B.B); run(0.4); is(tap(B.B), 'stand', 'too slow for a roll: gets up');
rest(); lean(0, 1); is(tap(B.LS), '', 'a click to sprint'); ok(me.intent.sprint, 'sprinting'); btn(B.B, true); is(run(0.5), 'roll', 'B at a run rolls: no crouch, and holding does not lie down'); btn(B.B, false); is(run(0.2), '', 'nor on letting go'); ok(me.intent.sprint, 'still running after it');
{ rest(); lean(0.8, 0.6); tap(B.B); btn(B.B, true); run(dt); me.move = { k: 'roll', t: 0, total: 0.6, yaw: 0, rise: 0 }; lean(0, 0); run(0.4); ok(me.intent.mx > 0.5 && me.intent.mz > 0.3, 'the way it goes is kept when the stick is let go'); me.move.k = 'none'; run(0.05); ok(!me.intent.mx && !me.intent.mz, 'until it is over'); btn(B.B, false); }
// ---- keys
rest(); const key = (c: string) => { send('keydown', { code: c }); const a = run(0.05); send('keyup', { code: c }); return [...a, ...run(0.05)]; }; is(key('KeyF'), 'melee', 'F'); is(key('ControlLeft'), 'roll', 'left Ctrl'); is(key('KeyV'), '', 'V'); ok(views === 1, 'changes the view'); is(key('KeyC'), 'crouch', 'C crouches as before');
// ---- changing them
for (const d of ['pad', 'keys'] as const) ok(!clashes(s, d).length, `no clashes on ${d}`); ok(keyOf(s, 'roll') === 'ControlLeft' && keyOf(s, 'melee') === 'KeyF' && padOf(s, 'melee') === B.RS && padOf(s, 'view') === B.RS && padOf(s, 'roll') === B.B, 'where they are');
ok(assign(s, 'melee', 'pad', B.DOWN).ok && padOf(s, 'view') === B.DOWN && padOf(s, 'marker') === B.RS && !clashes(s, 'pad').length, 'melee and view move together, the marker takes the old place'); rest(); is(tap(B.DOWN), 'melee', 'and work there'); ok(assign(s, 'roll', 'keys', 'KeyC').ok && keyOf(s, 'crouch') === 'ControlLeft' && !clashes(s, 'keys').length, 'roll on C, crouch on Ctrl'); ok(listFor('keys').some(c => c.id === 'melee') && listFor('keys').some(c => c.id === 'view'), 'both are listed for the keyboard');
// ---- words and rumble
ok(outText('melee', true) === 'knocked out' && /Moth knocked you out/.test(outStory({ k: 'out', who: 0, by: 1, how: 'melee', head: false, left: 9, distance: 1 }, 'Moth')), 'words for a blow'); { const r: number[] = [], f = (e: any) => { r.length = 0; feel([e], m, me, { rumble: a => r.push(a) }); return r.length; }, at = { x: 0, y: 0, z: 0, surface: 'wood' }; ok(f({ k: 'melee', who: 0, on: 'person', ...at }) && f({ k: 'melee', who: 0, on: 'wall', ...at }) && !f({ k: 'melee', who: 0, on: 'air', ...at }) && !f({ k: 'melee', who: 1, on: 'wall', ...at }) && f({ k: 'roll', who: 0, ...at }) && r[0] < 0.2, 'felt when it lands, softly for a roll'); }
