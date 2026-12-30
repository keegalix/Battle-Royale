// The strip at the top: drawn once, then only slid along. Signs for the marker, the circle and supply crates ride on it.
import { wrapAngle } from '../shared/math.ts';
import type { Frame } from '../shared/view.ts';
import { eachSupply } from './chart.ts';
import { bearing, h, html, show, style, text, unit } from './dom.ts';
const POINTS: Record<number, string> = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
export class Compass {
  el = h('div', 'compass'); private win = h('div', 'cwin'); private strip = h<HTMLCanvasElement>('canvas'); private read = h('b', 'cnum'); private k = 0; private w = 0; private last = -1; private signs: HTMLElement[] = [];
  constructor() { this.win.append(this.strip); this.el.append(this.win, this.read); for (let i = 0; i < 6; i++) { const e = html('i', 'csign', '<svg viewBox="0 0 20 20"><path d="M10 17 3 5h14z"/></svg>'); e.hidden = true; this.signs.push(e); this.win.append(e); } }
  resize() {
    const u = unit(), px = Math.min(2, devicePixelRatio || 1), k = this.k = 0.19 * u, hh = 2.1 * u; this.w = 27 * u; const c = this.strip; c.width = Math.round(720 * k * px); c.height = Math.round(hh * px); c.style.width = 720 * k + 'px'; c.style.height = hh + 'px'; const q = c.getContext('2d')!; q.scale(px, px); q.textAlign = 'center'; q.lineJoin = 'round';
    for (let d = 0; d < 720; d += 5) { const x = d * k, a = d % 360, name = POINTS[a], ten = a % 15 === 0; if (name || ten) { const t = name ?? String(a), big = name && name.length === 1; q.font = `${big ? 700 : 600} ${(name ? big ? 1.5 : 1.15 : 1) * u}px "Barlow Condensed"`; q.strokeStyle = 'rgba(30,24,20,.85)'; q.lineWidth = 0.22 * u; q.strokeText(t, x, 1.95 * u); q.fillStyle = a === 0 ? '#ffb25e' : '#fff6e4'; q.fillText(t, x, 1.95 * u); if (d === 0) { q.strokeText(t, 720 * k, 1.95 * u); q.fillText(t, 720 * k, 1.95 * u); } } q.fillStyle = 'rgba(30,24,20,.8)'; const l = ten ? 0.55 : 0.32; q.fillRect(x - 1.75, 0, 3.5, l * u + 1); q.fillStyle = '#fff6e4'; q.fillRect(x - 0.75, 0, 1.5, l * u); } this.last = -1;
  }
  update(f: Frame, marker: { x: number; z: number } | null) {
    const me = f.me; if (!me) return; if (!this.k) this.resize(); const yaw = me.isPlayer ? me.intent.yaw + me.kickYaw : me.yaw, b = bearing(yaw), x = Math.round((this.w / 2 - (b < 180 ? b + 360 : b) * this.k) * 4) / 4; if (x !== this.last) { this.last = x; this.strip.style.transform = `translateX(${x}px)`; } text(this.read, Math.round(b) % 360); let n = 0;
    const put = (wx: number, wz: number, kind: string) => { if (n >= this.signs.length) return; const e = this.signs[n++], d = -wrapAngle(Math.atan2(-(wx - me.pos.x), -(wz - me.pos.z)) - yaw) * 180 / Math.PI, half = this.w / 2 - 8, p = Math.round(Math.max(-half, Math.min(half, d * this.k)) * 2) / 2; style(e, 'transform', p, `translateX(${p}px)`); if (e.dataset.kind !== kind) e.dataset.kind = kind; show(e, true); };
    if (marker) put(marker.x, marker.z, 'mark'); const z = f.match.zone; if (z.phase !== 'idle' && z.phase !== 'done' && Math.hypot(z.nx - me.pos.x, z.nz - me.pos.z) > z.nr) put(z.nx, z.nz, 'zone'); eachSupply(f.match, (a, c) => put(a, c, 'supply')); for (; n < this.signs.length; n++) show(this.signs[n], false);
  }
}
