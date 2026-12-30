// Drawn buttons: the Xbox controller's, keys and the mouse. Every prompt on screen changes at once when the player picks up the other device.
import type { Device, Settings } from '../shared/view.ts';
import { B, keyName, keyOf, padOf } from '../input/bindings.ts';
const svg = (w: number, inner: string, cls = '') => `<svg class="gl ${cls}" viewBox="0 0 ${w} 32" style="width:${w / 32}em" aria-hidden="true">${inner}</svg>`;
const face = (l: string, c: string) => svg(32, `<circle cx="16" cy="16" r="14.5" fill="#26221f" stroke="${c}" stroke-width="2.4"/><text x="16" y="22.6" fill="${c}" class="gt">${l}</text>`);
const bumper = (l: string, right: boolean) => svg(44, `<path d="${right ? 'M3 8.5h24q14 0 14 9v6.5H3z' : 'M41 8.5H17q-14 0-14 9v6.5h38z'}" fill="#26221f" stroke="#fff6e4" stroke-width="2" stroke-linejoin="round"/><text x="22" y="21.6" fill="#fff6e4" class="gt s">${l}</text>`);
const trigger = (l: string, right: boolean) => svg(38, `<path d="${right ? 'M5 29V9q0-6 6-6h7q15 0 15 19v7z' : 'M33 29V9q0-6-6-6h-7Q5 3 5 22v7z'}" fill="#26221f" stroke="#fff6e4" stroke-width="2" stroke-linejoin="round"/><text x="19" y="23.4" fill="#fff6e4" class="gt s">${l}</text>`);
const stick = (l: string, click: boolean) => svg(32, `<circle cx="16" cy="16" r="14.5" fill="#26221f" stroke="#fff6e4" stroke-width="2"/><circle cx="16" cy="16" r="${click ? 9.5 : 10}" fill="${click ? '#fff6e4' : 'none'}" stroke="#fff6e4" stroke-width="1.4"/><text x="16" y="21.4" fill="${click ? '#26221f' : '#fff6e4'}" class="gt s">${l}</text>`);
const CROSS = 'M11.5 3h9v8.5H29v9h-8.5V29h-9v-8.5H3v-9h8.5z', ARM = ['M13.6 5.6h4.8v6.2L16 14.2l-2.4-2.4z', 'M13.6 26.4h4.8v-6.2L16 17.8l-2.4 2.4z', 'M5.6 13.6v4.8h6.2l2.4-2.4-2.4-2.4z', 'M26.4 13.6v4.8h-6.2L17.8 16l2.4-2.4z'];
const dpad = (k: number) => svg(32, `<path d="${CROSS}" fill="#26221f" stroke="#fff6e4" stroke-width="1.8" stroke-linejoin="round"/>${k >= 0 ? `<path d="${ARM[k]}" fill="#ffc04a"/>` : ''}`);
const PAD: Record<number, string> = {
  [B.A]: face('A', '#7ccb4e'), [B.B]: face('B', '#f0604a'), [B.X]: face('X', '#58a9ea'), [B.Y]: face('Y', '#f2c230'), [B.LB]: bumper('LB', false), [B.RB]: bumper('RB', true), [B.LT]: trigger('LT', false), [B.RT]: trigger('RT', true),
  [B.VIEW]: svg(32, '<circle cx="16" cy="16" r="14.5" fill="#26221f" stroke="#fff6e4" stroke-width="2"/><path d="M8.5 9.5h10v3.8h4.8v9.2h-10v-3.8H8.5z" fill="none" stroke="#fff6e4" stroke-width="2"/><path d="M13.3 13.3h5.2v5.4h-5.2z" fill="#fff6e4"/>'), [B.MENU]: svg(32, '<circle cx="16" cy="16" r="14.5" fill="#26221f" stroke="#fff6e4" stroke-width="2"/><path d="M9 11h14M9 16h14M9 21h14" stroke="#fff6e4" stroke-width="2.4"/>'),
  [B.LS]: stick('L', true), [B.RS]: stick('R', true), [B.UP]: dpad(0), [B.DOWN]: dpad(1), [B.LEFT]: dpad(2), [B.RIGHT]: dpad(3), 20: stick('L', false), 21: stick('R', false), 22: dpad(-1),
};
export const padGlyph = (b: number) => PAD[b] ?? '<span class="gl key none">Not set</span>';
const mouse = (k: number) => svg(24, `<rect x="3" y="2" width="18" height="28" rx="9" fill="#26221f" stroke="#fff6e4" stroke-width="2"/>${k === 0 ? '<path d="M4 13V11a7 8 0 0 1 7-8v10z" fill="#fff6e4"/>' : k === 2 ? '<path d="M20 13V11a7 8 0 0 0-7-8v10z" fill="#fff6e4"/>' : '<rect x="10" y="7" width="4" height="8" rx="2" fill="#fff6e4"/>'}`);
export const keyGlyph = (code: string) => /^Mouse[012]$/.test(code) ? mouse(+code[5]) : code === 'Wheel' ? mouse(1) : `<span class="gl key${code ? '' : ' none'}">${keyName(code)}</span>`;
/** Buttons in menus. They never change, whatever the player does to the others. */
const MENU: Record<string, [number[], string[]]> = { ok: [[B.A], ['Enter']], bye: [[B.B], ['Escape']], alt: [[B.X], ['KeyX']], alt2: [[B.Y], ['KeyF']], tabL: [[B.LB], ['KeyQ']], tabR: [[B.RB], ['KeyE']], dirs: [[22], ['ArrowLeft', 'ArrowRight']], pan: [[20], []], zoom: [[B.LT, B.RT], ['Wheel']], lstick: [[20], []], rstick: [[21], []] };
/** The picture for a control: one from bindings.ts, or one of the menu ones above. */
export function glyph(name: string, d: Device, s: Settings): string { const m = MENU[name]; if (m) return d === 'pad' ? m[0].map(padGlyph).join('') : m[1].map(keyGlyph).join(''); return d === 'pad' ? padGlyph(padOf(s, name)) : keyGlyph(keyOf(s, name)); }
/** An element that shows a control and stays right. */
export const g = (name: string) => `<i class="g" data-g="${name}"></i>`;
export function refresh(root: ParentNode, d: Device, s: Settings) { for (const e of root.querySelectorAll<HTMLElement>('[data-g]')) { const v = glyph(e.dataset.g!, d, s); if ((e as any)._g !== v) { (e as any)._g = v; e.innerHTML = v; } } }
