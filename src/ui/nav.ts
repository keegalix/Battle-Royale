// The cursor in menus. One thing always has it; the stick, the arrows and the mouse all move the same one.
import { calm } from './dom.ts';
export interface Acts { ok?(): void; alt?(): void; alt2?(): void; /** change a value. Return false to let the cursor move instead */ side?(d: 1 | -1): void | boolean; focus?(): void }
export type Sound = (s: 'move' | 'ok' | 'back') => void;
const ACTS = new WeakMap<Element, Acts>();
export const can = <T extends HTMLElement>(e: T, key: string, a: Acts): T => { e.classList.add('f'); e.dataset.k = key; ACTS.set(e, a); return e; };
export class Nav {
  cur: HTMLElement | null = null; root: HTMLElement | null = null; sound: Sound; mouse: () => boolean;
  constructor(sound: Sound, mouse: () => boolean) { this.sound = sound; this.mouse = mouse; }
  list(): HTMLElement[] { return this.root ? [...this.root.querySelectorAll<HTMLElement>('.f')].filter(e => e.offsetParent !== null) : []; }
  /** Works inside this part of the page from now on. `key` is where to begin. */
  enter(root: HTMLElement | null, key?: string) { this.cur?.classList.remove('on'); this.cur = null; this.root = root; if (!root) return; const l = this.list(); this.to(l.find(e => e.dataset.k === key) ?? l.find(e => e.dataset.first !== undefined) ?? l[0] ?? null, true); }
  /** The page changed: stay on the same thing, or take its neighbour. */
  settle() { if (!this.root) return; const k = this.cur?.dataset.k, l = this.list(); if (this.cur && l.includes(this.cur)) return; const at = this.at; this.to(l.find(e => e.dataset.k === k) ?? l[Math.min(at, l.length - 1)] ?? null, true); }
  at = 0; key(k: string) { const e = this.list().find(q => q.dataset.k === k); if (e) this.to(e, true); }
  to(e: HTMLElement | null, quiet = false) { if (e === this.cur) return; this.cur?.classList.remove('on'); this.cur = e; if (!e) return; e.classList.add('on'); this.at = this.list().indexOf(e); if (!this.mouse() || quiet) e.scrollIntoView({ block: 'nearest', behavior: calm.matches || quiet ? 'auto' : 'smooth' }); if (!quiet) this.sound('move'); ACTS.get(e)?.focus?.(); }
  acts() { return this.cur ? ACTS.get(this.cur) : undefined; }
  move(dx: number, dy: number) {
    if (!this.cur) { this.settle(); return; } if (dx) { const a = ACTS.get(this.cur); if (a?.side && a.side(dx as 1) !== false) { this.sound('move'); return; } }
    const r = this.cur.getBoundingClientRect(), l = this.list(), best = (wrap: boolean) => { let b: HTMLElement | null = null, m = Infinity; for (const e of l) { if (e === this.cur) continue; const q = e.getBoundingClientRect(); let far: number, off: number;
      if (dy) { far = dy > 0 ? q.top - r.bottom : r.top - q.bottom; off = Math.max(0, q.left - r.right, r.left - q.right) + Math.abs(q.left - r.left) * 0.05; if (wrap) { if (off > r.width) continue; far = dy > 0 ? q.top : -q.bottom; } } else { far = dx > 0 ? q.left - r.right : r.left - q.right; off = Math.max(0, q.top - r.bottom, r.top - q.bottom) + Math.abs(q.top + q.height / 2 - r.top - r.height / 2) * 0.4; if (wrap) continue; }
      if (!wrap && far < -4) continue; const s = far + off * 2.5; if (s < m) { m = s; b = e; } } return b; };
    const e = best(false) ?? (dy ? best(true) : null); if (e) this.to(e);
  }
  /** Mouse: whatever is under the pointer gets the cursor, a click is the main button, the right one the second. */
  listen(top: HTMLElement) {
    const find = (x: Event) => { const e = (x.target as Element).closest?.<HTMLElement>('.f'); return e && this.root?.contains(e) ? e : null; };
    top.addEventListener('pointermove', x => { if (x.movementX || x.movementY) { const e = find(x); if (e && e !== this.cur) this.to(e); } });
    top.addEventListener('click', x => { const e = find(x); if (!e) return; this.to(e, true); const d = (x.target as Element).closest<HTMLElement>('[data-d]')?.dataset.d, a = ACTS.get(e); if (d && a?.side) { a.side(+d as 1); this.sound('move'); } else if (a?.ok) { this.sound('ok'); a.ok(); } else if (a?.side) { a.side(1); this.sound('move'); } });
    top.addEventListener('contextmenu', x => { const e = find(x), a = e && ACTS.get(e); if (a?.alt) { this.to(e, true); this.sound('ok'); a.alt(); } });
  }
}
