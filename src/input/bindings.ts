// What every control does, what it is on, and how to change that. No browser code, so it can be tested headless.
// Menus use fixed buttons (see ui() in index.ts), so no choice made here can ever lock anyone out.
import type { Device, Settings } from '../shared/view.ts';

export const B = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, VIEW: 8, MENU: 9, LS: 10, RS: 11, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 } as const;
export const PAD_NAMES = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'View', 'Menu', 'LS', 'RS', 'Up', 'Down', 'Left', 'Right'];

/** foot and drive never happen at the same time, so they may use the same button. any is on all the time. */
export type Group = 'foot' | 'drive' | 'any';
export interface Control { id: string; group: Group; text: string; /** what holding it does, shown beside it */ hold?: string; /** a third thing on the same button */ more?: string; /** its name in the list for the controller, when the button does more than the name says */ onPad?: string; /** where it is listed, if not under its group */ list?: Group; key?: string; pad?: number }
export const CONTROLS: readonly Control[] = [
  { id: 'fire', group: 'foot', text: 'Fire, throw', key: 'Mouse0', pad: B.RT },
  { id: 'aim', group: 'foot', text: 'Aim', key: 'Mouse2', pad: B.LT },
  { id: 'use', group: 'foot', text: 'Use, pick up, reload', hold: 'swap weapon', key: 'KeyE', pad: B.X },
  { id: 'reload', group: 'foot', text: 'Reload', key: 'KeyR' },
  { id: 'jump', group: 'foot', text: 'Jump, climb, parachute', key: 'Space', pad: B.A },
  { id: 'crouch', group: 'foot', text: 'Crouch', onPad: 'Crouch, lie down, roll', hold: 'lie down', more: 'Sprinting, or twice: roll', key: 'KeyC', pad: B.B },
  { id: 'prone', group: 'foot', text: 'Lie down', key: 'KeyZ' },
  { id: 'roll', group: 'foot', text: 'Roll', key: 'ControlLeft' },
  { id: 'sprint', group: 'foot', text: 'Sprint', key: 'ShiftLeft', pad: B.LS },
  { id: 'melee', group: 'any', text: 'Melee', onPad: 'Melee, change view', hold: 'change view', list: 'foot', key: 'KeyF', pad: B.RS },
  { id: 'swap', group: 'foot', text: 'Switch weapon', hold: 'sidearm', key: 'KeyQ', pad: B.Y },
  { id: 'weapon1', group: 'foot', text: 'First weapon', key: 'Digit1' },
  { id: 'weapon2', group: 'foot', text: 'Second weapon', key: 'Digit2' },
  { id: 'weapon3', group: 'foot', text: 'Sidearm', key: 'Digit3' },
  { id: 'grenade', group: 'foot', text: 'Grenades', key: 'KeyG', pad: B.LB },
  { id: 'heal', group: 'foot', text: 'Heal', hold: 'choose what with', key: 'KeyH', pad: B.RB },
  { id: 'mode', group: 'foot', text: 'Single or automatic fire', key: 'KeyB', pad: B.LEFT },
  { id: 'gas', group: 'drive', text: 'Accelerate', key: 'KeyW', pad: B.RT },
  { id: 'brake', group: 'drive', text: 'Brake, reverse', key: 'KeyS', pad: B.LT },
  { id: 'handbrake', group: 'drive', text: 'Handbrake', key: 'Space', pad: B.A },
  { id: 'leave', group: 'drive', text: 'Get out', key: 'KeyE', pad: B.X },
  { id: 'forward', group: 'foot', text: 'Forwards', key: 'KeyW' },
  { id: 'back', group: 'foot', text: 'Backwards', key: 'KeyS' },
  { id: 'left', group: 'any', text: 'Left', key: 'KeyA' },
  { id: 'right', group: 'any', text: 'Right', key: 'KeyD' },
  { id: 'inventory', group: 'any', text: 'Backpack', key: 'Tab', pad: B.UP },
  { id: 'map', group: 'any', text: 'Map', key: 'KeyM', pad: B.VIEW },
  { id: 'view', group: 'any', text: 'First or third person', key: 'KeyV' },
  { id: 'torch', group: 'any', text: 'Torch, headlights', key: 'KeyT', pad: B.RIGHT },
  { id: 'marker', group: 'any', text: 'Place a marker', key: 'KeyX', pad: B.DOWN },
  { id: 'pause', group: 'any', text: 'Pause', key: 'Escape', pad: B.MENU },
];
const BY_ID = new Map(CONTROLS.map(c => [c.id, c]));
/** Things that share a control on one device under another name, for prompts. */
const ALIAS: Record<Device, Record<string, string>> = { pad: { reload: 'use', prone: 'crouch', roll: 'crouch', view: 'melee', forward: 'gas', weapon1: 'swap', weapon2: 'swap', weapon3: 'swap' }, keys: {} };
/** These stay where they are, so there is always a way to pause. */
export const FIXED_CONTROLS = ['pause'];
export const control = (id: string) => BY_ID.get(id);
/** The controls that can be changed on a device, in the order they are listed. */
export const listFor = (d: Device) => CONTROLS.filter(c => (d === 'pad' ? c.pad !== undefined : c.key !== undefined));

/** The key code a control is on, '' for none. */
export function keyOf(s: Settings, id: string): string { const own = s.keys[id]; return own !== undefined ? own : BY_ID.get(id)?.key ?? ''; }
/** The button a control is on, -1 for none. */
export function padOf(s: Settings, id: string): number { const c = BY_ID.has(id) && BY_ID.get(id)!.pad === undefined ? ALIAS.pad[id] ?? id : id, own = s.pad[c]; return own !== undefined ? own : BY_ID.get(c)?.pad ?? -1; }
const clash = (a: Group, b: Group) => a === b || a === 'any' || b === 'any';

/** Puts a control on a key or button. Whatever had it before takes the old place of this one. */
export function assign(s: Settings, id: string, device: Device, code: string | number): { ok: boolean; swapped?: string; why?: string } {
  const c = BY_ID.get(id); if (!c || (device === 'pad' ? c.pad : c.key) === undefined) return { ok: false, why: 'This cannot be changed' };
  if (FIXED_CONTROLS.includes(id)) return { ok: false, why: 'Pause always stays where it is' };
  const at = (k: string): string | number => device === 'pad' ? padOf(s, k) : keyOf(s, k), put = (k: string, v: string | number) => { if (device === 'pad') s.pad[k] = v as number; else s.keys[k] = v as string; };
  if (code === at('pause')) return { ok: false, why: `${device === 'pad' ? 'Menu' : 'Escape'} always pauses the game` };
  if (device === 'pad' && !(Number.isInteger(code) && (code as number) >= 0 && (code as number) < 16)) return { ok: false, why: 'That button cannot be used' };
  const old = at(id); if (old === code) return { ok: true }; let swapped: string | undefined;
  for (const o of listFor(device)) if (o.id !== id && at(o.id) === code && clash(o.group, c.group)) { put(o.id, old); swapped = swapped ? swapped + ' and ' + o.text : o.text; }
  put(id, code);
  // the swap may have landed on something in the other group: the later one gives way and waits for a new place
  for (const o of listFor(device)) for (const q of listFor(device)) if (o.id < q.id && o.id !== id && at(o.id) === at(q.id) && at(o.id) !== '' && at(o.id) !== -1 && clash(o.group, q.group)) put(q.id === id ? o.id : q.id, device === 'pad' ? spare(s) : '');
  return { ok: true, swapped };
}
/** Where a default lands on something the player chose, the default gives way: new controls never undo old choices. False if two choices clash. */
export function yieldTo(s: Settings, device: Device): boolean { const own = device === 'pad' ? s.pad : s.keys; for (const [a, b] of clashes(s, device)) { const x = !(a in own) ? a : !(b in own) ? b : null; if (!x || FIXED_CONTROLS.includes(x)) return false; if (device === 'pad') s.pad[x] = spare(s); else s.keys[x] = ''; } return !clashes(s, device).length; }
function spare(s: Settings): number { for (const b of [15, 14, 13, 12, 11, 10, 4, 5, 3, 2, 1, 0]) if (!listFor('pad').some(c => padOf(s, c.id) === b)) return b; return -1; }
export function reset(s: Settings, device: Device) { if (device === 'pad') s.pad = {}; else s.keys = {}; }
/** Pairs that want the same button at the same time. Always empty unless a saved file was edited by hand. */
export function clashes(s: Settings, device: Device): [string, string][] { const l = listFor(device), o: [string, string][] = [], at = (k: string) => device === 'pad' ? padOf(s, k) : keyOf(s, k); for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) { const v = at(l[i].id); if (v !== '' && v !== -1 && v === at(l[j].id) && clash(l[i].group, l[j].group)) o.push([l[i].id, l[j].id]); } return o; }

const KEY_WORDS: Record<string, string> = { Space: 'Space', ShiftLeft: 'Shift', ShiftRight: 'Right Shift', ControlLeft: 'Ctrl', ControlRight: 'Right Ctrl', AltLeft: 'Option', AltRight: 'Right Option', MetaLeft: 'Cmd', MetaRight: 'Right Cmd', Escape: 'Esc', Enter: 'Enter', NumpadEnter: 'Enter', Tab: 'Tab', Backspace: 'Delete', CapsLock: 'Caps', ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right', Backquote: '`', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', Backslash: '\\', IntlBackslash: '\\', Mouse0: 'Left click', Mouse1: 'Middle click', Mouse2: 'Right click', Mouse3: 'Mouse 4', Mouse4: 'Mouse 5' };
export const keyName = (code: string) => !code ? 'Not set' : KEY_WORDS[code] ?? (code.startsWith('Key') ? code.slice(3) : code.startsWith('Digit') ? code.slice(5) : code.startsWith('Numpad') ? 'Num ' + code.slice(6) : code);
export const padName = (b: number) => b < 0 ? 'Not set' : PAD_NAMES[b] ?? 'Button ' + (b + 1);
