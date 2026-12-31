// Controller, keyboard and mouse, turned into what the player wants. What each button does is in bindings.ts, how the thumb feels in sticks.ts, help with aiming in assist.ts.
import { clamp, v3, wrapAngle, dirFrom } from '../shared/math.ts';
import type { HealId } from '../shared/items.ts';
import type { Action, Intent, MatchState, Pawn, RayHit, Stance } from '../shared/types.ts';
import type { Device, GameInput, Prompt, Settings, UiInput } from '../shared/view.ts';
import { eyeOf, weaponOf } from '../sim/body.ts';
import { tuned } from '../sim/weaponStats.ts';
import { assign, B, control, keyName, keyOf, padName, padOf } from './bindings.ts';
import { assist, newAssist } from './assist.ts';
import { healHelps, needsHold, pickHeal } from './interact.ts';
import { bend, LOOK, radial, rush, rushOf, zoomScale } from './sticks.ts';

/** Up, right, down, left. */
export const WHEEL: readonly HealId[] = ['medkit', 'syringe', 'bandage', 'drink'];
export const HOLD = { use: 0.4, crouch: 0.34, swap: 0.28, heal: 0.24, view: 0.35, /** two presses of crouch this close together are a roll */ twice: 0.3 } as const;   // seconds that count as holding
export interface Menu extends UiInput { rx: number; ry: number; /** -1..1 */ zoom: number }
/** What the interface gets on top of the contract. */
export interface BrInput extends GameInput {
  ui(): Menu; /** the healing wheel */ wheel: { open: boolean; pick: number }; /** 0..1 of the way to a held press, for the ring round the button */ holding: number;
  /** a spot the player marked on the island */ marker: { x: number; z: number } | null;
  /** the controller in use went away, or came back. Set back by whoever has told the player */ lost: boolean; found: boolean; readonly connected: boolean;
  /** what the last new binding changed */ note: string; readonly listening: boolean;
}
const STALE = ['fire', 'jump', 'crouch', 'use', 'heal', 'grenade', 'swap', 'handbrake', 'leave', 'reload', 'prone', 'roll', 'melee'], FREE: Menu = { up: false, down: false, left: false, right: false, ok: false, back: false, tabL: false, tabR: false, alt: false, alt2: false, scroll: 0, lx: 0, ly: 0, rx: 0, ry: 0, zoom: 0 };

export function createInput(canvas: HTMLCanvasElement, s: Settings): BrInput {
  const K = new Set<string>(), fresh = new Set<string>(), now = new Set<string>(), was = new Array<boolean>(17).fill(false), down = new Array<boolean>(17).fill(false), edge = new Array<boolean>(17).fill(false), stale = new Set<string>(), forced = new Set<string>(), soon = new Set<string>();
  const L = { x: 0, y: 0 }, R = { x: 0, y: 0 }, look = { x: 0, y: 0 }, help = newAssist(), menu: Menu = { ...FREE }, timers: Record<string, number> = {}, from: { stance: Stance } = { stance: 'stand' }, e = v3(), d = v3(), hit: RayHit = { t: 0, x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0, surface: 'grass', what: 'ground' };
  let pad: Gamepad | null = null, index = -1, lt = 0, rt = 0, mx = 0, my = 0, wheel = 0, moved = 0, frame = 0, applied = -9, held = 0, run = false, aiming = false, idle = 0, steer = 0, wx = 0, wy = 0, wantLock = false, ours = false, escaped = -1e9, retry = 0, /** Escape is down: the browser would take the mouse straight back */ esc = false, lockedAt = -1e9, used: Action | null = null;
  let clockS = 0, lastCrouch = -9, before: Stance = 'stand', stick = -1, rollX = 0, rollZ = 0, rollFor = 0;
  let hear: { name: string; device: Device; done: (ok: boolean) => void; left: number } | null = null, rep = 0, dirWas = 0, buzzTill = 0, buzz = 0, lastMatch: MatchState | null = null;

  const isLocked = () => document.pointerLockElement === canvas;
  function lockNow() { if (!wantLock || isLocked() || I.device !== 'keys' || !document.hasFocus()) return; if (esc) { clearTimeout(retry); retry = window.setTimeout(lockNow, 60); return; } const again = () => { clearTimeout(retry); retry = window.setTimeout(lockNow, 700); }; try { const p = (canvas as any).requestPointerLock({ unadjustedMovement: true }); p?.catch?.((x: Error) => { if (x?.name === 'NotSupportedError') (canvas as any).requestPointerLock()?.catch?.(again); else again(); }); } catch { again(); } }
  const press = (c: string) => { fresh.add(c); K.add(c); };
  addEventListener('keydown', x => { if (x.code === 'Escape') esc = true; if (x.metaKey) return; if (x.code !== 'F12') x.preventDefault(); if (x.code === 'Escape' && performance.now() - escaped < 300) return; if (!x.repeat) press(x.code); I.device = 'keys'; if (wantLock) lockNow(); });
  addEventListener('keyup', x => { if (x.code === 'Escape') esc = false; K.delete(x.code); if (x.key === 'Meta') K.clear(); });
  addEventListener('mousedown', x => { I.device = 'keys'; press('Mouse' + x.button); if (wantLock && !isLocked()) { K.delete('Mouse' + x.button); fresh.delete('Mouse' + x.button); lockNow(); } });
  addEventListener('mouseup', x => K.delete('Mouse' + x.button)); addEventListener('contextmenu', x => x.preventDefault());
  addEventListener('mousemove', x => { if (isLocked()) { mx += x.movementX; my += x.movementY; } moved += Math.abs(x.movementX) + Math.abs(x.movementY); });
  addEventListener('wheel', x => { wheel += Math.sign(x.deltaY) * Math.min(3, Math.abs(x.deltaY) / 40); I.device = 'keys'; }, { passive: true });
  addEventListener('blur', () => { esc = false; K.clear(); fresh.clear(); });
  document.addEventListener('pointerlockchange', () => { if (isLocked()) { ours = false; lockedAt = performance.now(); return; } K.clear(); if (wantLock && !ours && performance.now() - lockedAt < 100) { clearTimeout(retry); retry = window.setTimeout(lockNow, 300); return; } if (wantLock && !ours) { escaped = performance.now(); soon.add('pause'); } ours = false; });

  function find(): Gamepad | null {
    let l: (Gamepad | null)[]; try { l = navigator.getGamepads() as (Gamepad | null)[]; } catch { return null; } let any: Gamepad | null = null;
    for (let i = 0; i < l.length; i++) { const p = l[i]; if (!p || !p.connected || p.axes.length < 4 || p.buttons.length < 10) continue; if (p.index === index) return p; if (!any || (p.mapping === 'standard' && any.mapping !== 'standard')) any = p; } return any;
  }
  /** held, or pressed and let go within one slow frame */ const key = (c: string) => K.has(c) || now.has(c);
  const code = (id: string) => keyOf(s, id), btn = (id: string) => padOf(s, id);
  // melee and the view share a button, crouch and roll too: those presses are told apart first, and arrive in `forced`
  const isDown = (id: string) => K.has(code(id)) || down[btn(id)] === true, isHit = (id: string) => forced.has(id) || now.has(code(id)) || (edge[btn(id)] === true && !SHARED.has(id));
  const on = (id: string) => isDown(id) && !stale.has(id);
  /** Follows a press: 'tap' when let go early, 'long' once when held for `secs`, else ''. */
  function hold(id: string, secs: number): '' | 'tap' | 'long' {
    if (isHit(id) && !stale.has(id)) { timers[id] = 1e-6; return ''; } const t = timers[id]; if (!t) return ''; if (t < 0) { if (!isDown(id)) timers[id] = 0; return ''; }
    if (!isDown(id)) { timers[id] = 0; return 'tap'; } timers[id] = t + step; if (timers[id] >= secs) { timers[id] = -1; return 'long'; } return '';
  }
  let step = 0;
  /** triggers still down from before getting into or out of a vehicle, where they mean something else: they count again once let go */ const carried = new Set<number>(); let rode = false;
  const firm = (id: string) => K.has(code(id)) || (down[btn(id)] === true && !carried.has(btn(id)));
  const vehicleYaw = (q: readonly number[]) => Math.atan2(2 * (q[3] * q[1] + q[0] * q[2]), 1 - 2 * (q[1] * q[1] + q[0] * q[0]));

  /** Turns the view with the right stick or the mouse. */
  function turn(m: MatchState, me: Pawn, i: Intent, dt: number, zoom: number) {
    const w = weaponOf(me), k = Math.max(zoom, 1 + ((w ? tuned(w).sight : 1) - 1) * me.ads), ads = me.ads; look.x = R.x; look.y = R.y; bend(look, s.padCurve); const tilt = Math.hypot(R.x, R.y); held = ads > 0.4 ? 0 : rush(held, tilt, dt);
    let sx = LOOK.yaw * s.padX * rushOf(held), sy = LOOK.pitch * s.padY * (1 + (rushOf(held) - 1) * 0.4); const slow = (1 + (s.padAds - 1) * ads) * zoomScale(k); sx *= slow; sy *= slow;
    if (I.device === 'pad' && s.aimAssist > 0) { const busy = clamp(Math.max(Math.hypot(L.x, L.y), tilt * 1.4, i.aim ? 0.75 : 0), 0, 1); assist(m, me, i.yaw + me.kickYaw, i.pitch + me.kickPitch, s.aimAssist, busy, k, dt, help); i.yaw += help.yaw; i.pitch += help.pitch; sx *= help.slow; sy *= help.slow; }
    const mk = LOOK.mouse * s.mouse * (1 + (s.mouseAds - 1) * ads) * (k > 1 ? 1 / Math.pow(k, 0.9) : 1), dx = look.x * sx * dt + mx * mk, dy = (look.y * sy * dt) * (s.padInvertY ? -1 : 1) + my * mk * (s.invertY ? -1 : 1);
    i.yaw = wrapAngle(i.yaw - dx); i.pitch = clamp(i.pitch - dy, -1.48, 1.48); idle = Math.abs(dx) + Math.abs(dy) > 1e-5 ? 0 : idle + dt;
  }
  function act(i: Intent, a: Action) { i.actions.push(a); }
  function take(i: Intent, p: Prompt) { if (p.action.k === 'take') forced.add('inventory'); else act(i, { ...p.action } as Action); }
  function onFoot(m: MatchState, me: Pawn, i: Intent, prompts: Prompt[]) {
    const inv = me.inv, first = prompts.length ? prompts[0] : null, keep = first ? needsHold(me, first) : false;
    // use, or reload when there is nothing to use
    if (isHit('use') && !stale.has('use')) { if (first && !keep) { take(i, first); timers.use = -1; } else if (!first) { timers.use = -1; if (I.device === 'pad') act(i, { k: 'reload' }); } else { timers.use = 1e-6; used = first.action; } }
    else { const h = hold('use', HOLD.use); if (h === 'long' && first && keep) take(i, first); else if (h === 'tap' && I.device === 'pad') act(i, { k: 'reload' }); } I.holding = timers.use > 0 && keep && used ? clamp(timers.use / HOLD.use, 0, 1) : 0;
    if (now.has(code('reload'))) act(i, { k: 'reload' });
    // weapons
    if (inv.weapons[0] && inv.weapons[1] && inv.weapons[2]) { const h = hold('swap', HOLD.swap); if (h === 'tap') act(i, { k: 'swap' }); else if (h === 'long') act(i, { k: 'hold', slot: 2 }); } else if (isHit('swap') && !stale.has('swap')) act(i, { k: 'swap' });
    for (let n = 0; n < 3; n++) if (now.has(code(SLOTS[n]))) act(i, { k: 'hold', slot: n as 0 }); if (wheel > 0.5 || wheel < -0.5) { const dir = wheel > 0 ? 1 : 2; for (let n = 1, h = me.held < 0 || me.held > 2 ? 0 : me.held; n < 3; n++) { const q = (h + dir * n) % 3; if (inv.weapons[q as 0]) { act(i, { k: 'hold', slot: q as 0 }); break; } } }
    if (isHit('grenade') && !stale.has('grenade')) { const t = inv.throws, h = me.held; if (h === 3 && t.smoke) act(i, { k: 'hold', slot: 4 }); else if (h === 3 || h === 4) act(i, inv.weapons.some(Boolean) ? { k: 'swap' } : { k: 'hold', slot: -1 }); else if (t.frag || t.smoke) act(i, { k: 'hold', slot: t.frag ? 3 : 4 }); }
    if (isHit('mode')) act(i, { k: 'mode' });
    // healing: a tap for whatever fits, held for the wheel
    if (isHit('heal') && me.busy.k === 'heal') { act(i, { k: 'cancel' }); timers.heal = -1; } else { const h = hold('heal', HOLD.heal); if (h === 'tap') { const id = pickHeal(me); if (id) act(i, { k: 'heal', id }); } else if (h === 'long') { I.wheel.open = true; I.wheel.pick = -1; wx = wy = 0; } }
    if (I.wheel.open) { if (edge[B.B] || now.has('Escape')) { I.wheel.open = false; stale.add('crouch'); } else if (!isDown('heal')) { I.wheel.open = false; const id = WHEEL[I.wheel.pick]; if (id && inv.heals[id] && healHelps(me, id)) act(i, { k: 'heal', id }); } }
    if (isHit('melee') && !stale.has('melee') && !I.wheel.open) act(i, { k: 'melee' });
    // rolling: its own key, or the crouch button at a run or twice
    const press = edge[btn('crouch')] === true && !stale.has('crouch') && !I.wheel.open, pushed = Math.hypot(i.mx, i.mz) > 0.4;
    if (now.has(code('roll'))) roll(i); else if (press && pushed && (i.sprint || clockS - lastCrouch < HOLD.twice)) { if (!i.sprint && before === 'stand') act(i, { k: 'stance', to: 'stand' }); roll(i); timers.crouch = -1; lastCrouch = -9; return jump(i); }
    if (press) { lastCrouch = clockS; before = me.stance; }
    // stance
    if (I.device === 'keys' && !s.toggleCrouch) { const want: Stance = on('crouch') ? 'crouch' : 'stand'; if (isHit('crouch') || (from.stance === 'crouch' && want === 'stand' && me.stance === 'crouch')) act(i, { k: 'stance', to: want }); from.stance = want; }
    else { if (isHit('crouch') && !stale.has('crouch') && !I.wheel.open) { from.stance = me.stance; if (me.stance === 'stand') act(i, { k: 'stance', to: 'crouch' }); } const h = hold('crouch', HOLD.crouch); if (h === 'long') act(i, { k: 'stance', to: from.stance === 'prone' ? 'stand' : 'prone' }); else if (h === 'tap' && from.stance !== 'stand') act(i, { k: 'stance', to: from.stance === 'prone' ? 'crouch' : 'stand' }); }
    if (now.has(code('prone'))) act(i, { k: 'stance', to: me.stance === 'prone' ? 'stand' : 'prone' });
    jump(i); void m;
  }
  function jump(i: Intent) { if (isHit('jump')) act(i, { k: 'jump' }); i.jumpHeld = on('jump'); }
  /** The way it goes is kept, so letting go of the stick in the middle does not spoil it. */
  function roll(i: Intent) { act(i, { k: 'roll' }); rollX = i.mx; rollZ = i.mz; rollFor = 0.2; }
  function mark(m: MatchState, me: Pawn, i: Intent) {
    eyeOf(me, e); dirFrom(i.yaw, i.pitch, d); let x: number, z: number; if (m.world.raycast(e, d, 1500, hit, { water: true })) { x = hit.x; z = hit.z; } else { x = e.x + d.x * 600; z = e.z + d.z * 600; } const k = I.marker; if (k) { const a = Math.abs(wrapAngle(Math.atan2(-(k.x - e.x), -(k.z - e.z)) - i.yaw)); if (Math.hypot(k.x - x, k.z - z) < 25 || a < 0.05) { I.marker = null; return; } }
    I.marker = { x: clamp(x, -1024, 1024), z: clamp(z, -1024, 1024) };
  }

  const I: BrInput = {
    device: 'keys', wheel: { open: false, pick: -1 }, holding: 0, marker: null, lost: false, found: false, note: '', get connected() { return !!pad; }, get listening() { return !!hear; },
    poll(dt) {
      frame++; step = dt; now.clear(); forced.clear(); for (const n of soon) forced.add(n); soon.clear(); for (const c of fresh) now.add(c); fresh.clear(); const old = pad; pad = document.hidden ? old : find();
      if (!pad && old && I.device === 'pad') I.lost = true; if (pad && !old) { I.found = true; I.lost = false; } index = pad ? pad.index : -1;
      let any = false; for (let i = 0; i < 17; i++) { const b = pad?.buttons[i], v = i === B.LT || i === B.RT ? (b?.value ?? 0) > (was[i] ? 0.2 : 0.3) : !!b && (b.pressed || b.value > 0.5); edge[i] = v && !was[i]; down[i] = was[i] = v; if (edge[i]) any = true; }
      lt = pad?.buttons[B.LT]?.value ?? 0; rt = pad?.buttons[B.RT]?.value ?? 0; const a = pad?.axes, sw = s.padSwapSticks ? 2 : 0; radial(a?.[sw] ?? 0, a?.[sw + 1] ?? 0, s.padDeadzone, L); radial(a?.[2 - sw] ?? 0, a?.[3 - sw] ?? 0, s.padDeadzone, R);
      if (any || Math.hypot(L.x, L.y) > 0.35 || Math.hypot(R.x, R.y) > 0.35) { I.device = 'pad'; moved = 0; } else if (moved > 14) { I.device = 'keys'; moved = 0; } else moved *= 0.9;
      for (const id of stale) if (!isDown(id)) stale.delete(id);
      if (hear) listenOn(dt);
      // a tap is a blow, told when it is let go so that changing the view never swings by mistake
      const sb = btn('melee'); clockS += dt; if (sb >= 0 && edge[sb]) stick = 0; else if (stick >= 0) { if (sb < 0 || !pad) stick = -1; else if (!down[sb]) { stick = -1; forced.add('melee'); } else if ((stick += dt) >= HOLD.view) { stick = -1; forced.add('view'); } }
      // menus: the direction pressed, and again and again while it is kept down
      const nx = (down[B.RIGHT] || key('ArrowRight') || key('KeyD') ? 1 : 0) - (down[B.LEFT] || key('ArrowLeft') || key('KeyA') ? 1 : 0), ny = (down[B.DOWN] || key('ArrowDown') || key('KeyS') ? 1 : 0) - (down[B.UP] || key('ArrowUp') || key('KeyW') ? 1 : 0), far = Math.max(Math.abs(L.x), Math.abs(L.y)) > 0.5, dir = nx ? nx > 0 ? 4 : 3 : ny ? ny > 0 ? 2 : 1 : far ? Math.abs(L.x) > Math.abs(L.y) ? L.x > 0 ? 4 : 3 : L.y > 0 ? 2 : 1 : 0;
      let go = 0; if (dir !== dirWas) { go = dir; rep = 0.36; } else if (dir && (rep -= dt) <= 0) { go = dir; rep = 0.085; } dirWas = dir; menu.up = go === 1; menu.down = go === 2; menu.left = go === 3; menu.right = go === 4;
      menu.ok = edge[B.A] || now.has('Enter') || now.has('NumpadEnter') || now.has('Space'); menu.back = edge[B.B] || now.has('Escape') || now.has('Backspace'); menu.tabL = edge[B.LB] || now.has('KeyQ'); menu.tabR = edge[B.RB] || now.has('KeyE'); menu.alt = edge[B.X] || now.has('KeyX'); menu.alt2 = edge[B.Y] || now.has('KeyF');
      menu.scroll = wheel; menu.lx = L.x || nx; menu.ly = L.y || ny; menu.rx = R.x; menu.ry = R.y; menu.zoom = clamp(rt - lt + (K.has('Equal') ? 1 : 0) - (K.has('Minus') ? 1 : 0), -1, 1);
      if (frame - applied > 1) { mx = my = 0; I.wheel.open = false; } for (const b of carried) if (!down[b]) carried.delete(b); if (!wantLock) mx = my = 0;
    },
    apply(m, me, i, dt, prompts, zoom) {
      if (m !== lastMatch) { lastMatch = m; I.marker = null; run = aiming = false; held = 0; I.wheel.open = false; }
      if (frame - applied > 1) { for (const id of STALE) if (isDown(id) && !isHit(id)) stale.add(id); for (const k in timers) timers[k] = 0; aiming = false; lastCrouch = -9; rollX = rollZ = rollFor = 0; stick = -1; I.wheel.open = false; } applied = frame; I.holding = 0;
      const drive = me.state === 'vehicle', foot = me.state === 'ground', w = I.wheel; if (drive !== rode) { rode = drive; for (const id of ['fire', 'aim', 'gas', 'brake']) if (down[btn(id)]) carried.add(btn(id)); }
      const kx = (K.has(code('right')) ? 1 : 0) - (K.has(code('left')) ? 1 : 0), ky = (K.has(code('forward')) ? 1 : 0) - (K.has(code('back')) ? 1 : 0); let x = L.x + kx, z = -L.y + ky; const l = Math.hypot(x, z); if (l > 1) { x /= l; z /= l; }
      i.jumpHeld = false; i.sprint = false; i.fire = i.aim = false;
      if (w.open) { wx += R.x * dt * 12 + mx * 0.02; wy += R.y * dt * 12 + my * 0.02; if (Math.hypot(R.x, R.y) > 0.45) { wx = R.x; wy = R.y; } const q = Math.hypot(wx, wy); if (q > 1) { wx /= q; wy /= q; } if (q > 0.4) w.pick = Math.abs(wx) > Math.abs(wy) ? wx > 0 ? 1 : 3 : wy > 0 ? 2 : 0; if (!foot) w.open = false; }
      else turn(m, me, i, dt, zoom);
      if (drive) {
        const v = m.vehicles[me.vehicle], t = kx, rate = dt * (t * steer < 0 || !t ? 7 : 3.4); steer += clamp(t - steer, -rate, rate); const g = Math.sign(L.x) * Math.pow(Math.abs(L.x), 1.4); i.mx = clamp(g + steer, -1, 1); const gas = btn('gas'), brk = btn('brake'), val = (b: number) => carried.has(b) ? 0 : b === B.RT ? rt : b === B.LT ? lt : down[b] ? 1 : 0; i.mz = clamp(Math.max(val(gas), K.has(code('gas')) ? 1 : 0) - Math.max(val(brk), K.has(code('brake')) ? 1 : 0), -1, 1); i.jumpHeld = on('handbrake');
        if ((isHit('leave') && !stale.has('leave')) || (edge[B.B] && btn('handbrake') !== B.B && btn('gas') !== B.B && btn('brake') !== B.B)) act(i, { k: 'leave' });
        // hands off the right stick: the view swings back behind the vehicle
        if (v && idle > 1.3 && Math.abs(v.speed) > 3) { const k = Math.min(1, dt * 1.8) * clamp((idle - 1.3) * 2, 0, 1), y = vehicleYaw(v.q); i.yaw = wrapAngle(i.yaw + wrapAngle(y - i.yaw) * k); i.pitch += (-0.12 - i.pitch) * k * 0.7; }
      } else {
        steer = 0; i.mx = x; i.mz = z; if (isHit('sprint') && down[btn('sprint')]) run = !run; if (z < 0.35 || l < 0.6) run = false; i.sprint = run || (K.has(code('sprint')) && z > 0.1);
        if (rollFor > 0 || rollX || rollZ) { rollFor -= dt; if (rollFor <= 0 && me.move.k !== 'roll') rollX = rollZ = 0; else if (l < 0.3) { i.mx = rollX; i.mz = rollZ; } }
        if (foot) { if (s.toggleAim && I.device === 'keys') { if (now.has(code('aim'))) aiming = !aiming; if (me.held < 0 || run) aiming = false; i.aim = aiming; } else i.aim = firm('aim'); i.fire = on('fire') && firm('fire') && !w.open; if (i.aim || i.fire) run = false; onFoot(m, me, i, prompts); }
        else if (me.state === 'swim') { if (isHit('jump')) act(i, { k: 'jump' }); i.jumpHeld = on('jump'); if (isHit('use') && prompts.length) take(i, prompts[0]); }
        else if (me.state === 'plane' || me.state === 'freefall') { if ((isHit('jump') && !stale.has('jump')) || (isHit('use') && !stale.has('use'))) act(i, { k: me.state === 'plane' ? 'exitPlane' : 'chute' }); }
      }
      if (isHit('torch')) act(i, { k: 'torch' }); if (isHit('marker')) mark(m, me, i); mx = my = 0; wheel = 0;
    },
    ui() { if (hear || justBound === frame) return FREE; wheel = 0; return menu; },
    hit: n => !hear && justBound !== frame && (control(n) ? isHit(n) : now.has(n)), held: n => control(n) ? isDown(n) : K.has(n), label: n => I.device === 'pad' ? padName(btn(n)) : keyName(code(n)),
    rumble(strong, weak, ms) {
      if (!s.rumble || I.device !== 'pad' || !pad) return; const t = performance.now(), power = strong + weak * 0.6; if (t < buzzTill && power < buzz * 0.8) return; buzz = power; buzzTill = t + ms;
      try { (pad as any).vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: clamp(strong, 0, 1), weakMagnitude: clamp(weak, 0, 1) })?.catch?.(() => {}); } catch {}
    },
    lock(v) { wantLock = v; clearTimeout(retry); if (v) lockNow(); else if (isLocked()) { ours = true; document.exitPointerLock(); } }, get locked() { return isLocked(); },
    listen(name, device, done) { hear = { name, device, done, left: 8 }; now.clear(); edge.fill(false); },
  };
  let justBound = -1;
  function listenOn(dt: number) {
    const h = hear!; let v: string | number | null = null; h.left -= dt; const end = (ok: boolean) => { hear = null; justBound = frame; now.clear(); edge.fill(false); h.done(ok); };
    if (now.has('Escape') || edge[B.MENU] || h.left <= 0) { I.note = ''; end(false); return; }
    if (h.device === 'pad') { for (let i = 0; i < 16; i++) if (edge[i]) { v = i; break; } } else for (const c of now) { v = c; break; } if (v === null) return;
    const r = assign(s, h.name, h.device, v); I.note = r.ok ? r.swapped ? `${r.swapped} moved to the old place` : '' : r.why ?? ''; end(r.ok);
  }
  return I;
}
const SHARED = new Set(['melee', 'view', 'roll']);
const SLOTS = ['weapon1', 'weapon2', 'weapon3'];
