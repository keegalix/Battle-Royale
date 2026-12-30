// Small tools for the page: making elements, and writing to them only when something is new.
export type Kid = Node | string | null | undefined | false;
export function h<T extends HTMLElement = HTMLDivElement>(tag: string, cls = '', ...kids: Kid[]): T { const e = document.createElement(tag) as T; if (cls) e.className = cls; for (const k of kids) if (k) e.append(k); return e; }
export const html = (tag: string, cls: string, inner: string) => { const e = h(tag, cls); e.innerHTML = inner; return e; };
interface Memo { _t?: string | number; _h?: boolean; _s?: Record<string, string | number>; _c?: Record<string, boolean> }
/** Text, if it is another than before. */
export function text(e: HTMLElement, v: string | number) { const m = e as unknown as Memo; if (m._t !== v) { m._t = v; e.textContent = String(v); } }
export function show(e: HTMLElement | SVGElement, on: boolean) { const m = e as unknown as Memo; if (m._h !== !on) { m._h = !on; if (on) e.removeAttribute('hidden'); else e.setAttribute('hidden', ''); } }
export function flag(e: Element, cls: string, on: boolean) { const m = e as unknown as Memo, c = m._c ??= {}; if (c[cls] !== on) { c[cls] = on; e.classList.toggle(cls, on); } }
/** A style, if it is another than before. Give rounded numbers in `key` when the string is made from them. */
export function style(e: HTMLElement | SVGElement, prop: string, key: string | number, value?: string) { const m = e as unknown as Memo, s = m._s ??= {}; if (s[prop] !== key) { s[prop] = key; e.style.setProperty(prop, value ?? String(key)); } }
/** Width of a bar, 0..1. */
export function bar(e: HTMLElement, k: number) { const v = Math.round(Math.max(0, Math.min(1, k)) * 250) / 250; style(e, 'transform', v, `scaleX(${v})`); }
export const calm = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
/** Pixels in one rem right now: everything is sized from it, so that it grows with the window. */
let rem = 16; export const unit = () => rem; export const measure = () => { rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16; };
export const clock = (s: number) => { s = Math.max(0, Math.ceil(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
export const nth = (n: number) => { const t = n % 100, u = n % 10; return n + (t > 10 && t < 14 ? 'th' : u === 1 ? 'st' : u === 2 ? 'nd' : u === 3 ? 'rd' : 'th'); };
export const plural = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`;
/** Degrees on a compass for a direction of view: 0 north, 90 east. */
export const bearing = (yaw: number) => { const d = -yaw * 180 / Math.PI % 360; return d < 0 ? d + 360 : d; };
const WINDS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
export const wind = (deg: number) => WINDS[Math.round(((deg % 360) + 360) % 360 / 45) % 8];
