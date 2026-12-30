// Looking through a sight: a clear lens with a red pattern in it, a dark ring round it, and the rest of the view out of focus.
import type { Frame } from '../shared/view.ts';
import type { Pawn } from '../shared/types.ts';
import { tuned } from '../sim/weaponStats.ts';
import { flag, h, html, show, style } from './dom.ts';
import { dropMarks } from './drops.ts';
/** Aiming from here on brings the sight in, 0..1. */
export const OPEN = 0.6;
const ease = (k: number) => k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k);
/** Each line three times: a glow, a thin dark edge, then the red, so it shows on sand and on forest. Units: hundredths of the lens radius. */
const both = (d: string, cls = '') => `<path class="glow ${cls}" d="${d}"/><path class="under ${cls}" d="${d}"/><path class="red ${cls}" d="${d}"/>`, dot = (r: number) => `<circle class="glow" r="${r}"/><circle class="under" r="${r}"/><circle class="spot" r="${r}"/>`;
const PATTERN: Record<string, string> = {
  // a broken ring to put round someone close, and a point
  scope2: both('M-5.7-17.100A18 18 0 0 0-17.100-5.700M5.700-17.100A18 18 0 0 1 17.100-5.700M-17.100 5.700A18 18 0 0 0-5.700 17.100M17.100 5.700A18 18 0 0 1 5.700 17.100', 'bold') + both('M-34 0h-14M34 0h14M0 34v14') + dot(0.7),
  // a fine cross with room in the middle
  scope4: both('M-62 0H-5M5 0H62M0-62V-5') + both('M-15-1.600v3.200M-30-1.600v3.200M-45-2.400v4.800M15-1.600v3.200M30-1.600v3.200M45-2.400v4.800') + both('M-94 0H-62M62 0H94M0-94V-62', 'bold') + dot(0.45),
  // finer still, with heavy bars pointing in
  scope8: both('M-50 0H-3.200M3.200 0H50M0-34V-3.200') + both('M-10-1.200v2.400M-20-1.200v2.400M-30-1.200v2.400M-40-2v4M10-1.200v2.400M20-1.200v2.400M30-1.200v2.400M40-2v4M-1.500-15h3M-1.500-25h3') + both('M-95 0H-50M50 0H95M0-95V-34', 'heavy') + dot(0.3),
};
const RING = `<svg class="ring" viewBox="-120 -120 240 240"><defs><linearGradient id="ringA" x1="0.200" y1="0" x2="0.700" y2="1"><stop offset="0" stop-color="#6a5f57"/><stop offset=".350" stop-color="#2b2521"/><stop offset="1" stop-color="#120e0c"/></linearGradient><linearGradient id="ringB" x1="0.300" y1="0" x2="0.700" y2="1"><stop offset="0" stop-color="#0d0a09"/><stop offset="1" stop-color="#57493f"/></linearGradient></defs><circle r="105.500" stroke="url(#ringA)" stroke-width="8"/><circle r="101.100" stroke="url(#ringB)" stroke-width="2.200"/><circle r="109.700" stroke="#0b0807" stroke-width=".800"/></svg>`;
export class Optics {
  el = h('div', 'optics'); private blur = h('div', 'blur'); private lens = html('div', 'lens', RING + '<svg class="etch" viewBox="-100 -100 200 200"><g></g><g></g></svg>'); private pat: Element; private drops: Element; private red = h('i', 'reddot'); private kind = ''; private key = '';
  constructor() { const g = this.lens.querySelectorAll('.etch g'); this.pat = g[0]; this.drops = g[1]; this.el.append(this.blur, this.lens, this.red); show(this.lens, false); show(this.blur, false); show(this.red, false); }
  off() { show(this.lens, false); show(this.blur, false); show(this.red, false); }
  /** Says how far a scope is in, 0..1. The normal crosshair is not wanted then. */
  update(f: Frame, me: Pawn, full: boolean, hh: number): number {
    const w = me.held >= 0 && me.held < 3 ? me.inv.weapons[me.held as 0] : null, sight = w?.attach.sight, able = full && me.state === 'ground' && !!sight, k = able ? ease((me.ads - OPEN) / (1 - OPEN)) : 0, q = Math.round(k * 50) / 50;
    const point = sight === 'reddot' && f.firstPerson && q > 0; show(this.red, point); if (point) { style(this.red, 'opacity', q); style(this.red, 'transform', q, `scale(${(1.6 - 0.6 * q).toFixed(3)})`); }
    const on = q > 0 && sight !== 'reddot' && f.zoom > 1.02; show(this.lens, on); show(this.blur, on); if (!on) return 0;
    if (sight !== this.kind) { this.kind = sight!; this.key = ''; this.pat.innerHTML = PATTERN[sight!]; this.el.dataset.k = sight; } flag(this.blur, 'plain', f.stage.quality === 0);
    style(this.lens, 'opacity', q); style(this.blur, 'opacity', q); style(this.lens, 'transform', q, `scale(${(1.14 - 0.14 * q).toFixed(3)})`);
    // the marks need the magnification to have settled
    if (me.ads < 0.98) return q; const fov = f.stage.camera.fov, key = w!.id + fov.toFixed(1) + '|' + hh; if (key === this.key) return q; this.key = key;
    const R = this.lens.offsetWidth / 2 || hh * 0.8, u = 100 / R, l = sight === 'scope2' ? [] : dropMarks(tuned(w!).speed, fov, hh, 8), end = sight === 'scope8' ? 34 : 62, low = l.length ? l[l.length - 1].y * u : 0, from = Math.max(sight === 'scope8' ? 3.2 : 5, low);
    this.drops.innerHTML = sight === 'scope2' ? '' : both(`M0 ${from}V${Math.max(end, low)}`) + both(`M0 ${Math.max(end, low)}V94`, sight === 'scope8' ? 'heavy' : 'bold') + l.map((e, i) => both(`M${(-(11 - i) * u).toFixed(2)} ${(e.y * u).toFixed(2)}H${((11 - i) * u).toFixed(2)}`, 'thin')).join('') + (l.length ? `<text x="${(18 * u).toFixed(2)}" y="${(low + 6 * u).toFixed(2)}" style="font-size:${(16 * u).toFixed(2)}px">${l[l.length - 1].d} m</text>` : ''); return q;
  }
}
