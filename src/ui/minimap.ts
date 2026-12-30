// The round map in the corner. It turns with the view, so up is always ahead.
import { HALF } from '../shared/constants.ts';
import type { Frame } from '../shared/view.ts';
import { Alarm } from './alarm.ts';
import { arrow, circles, crate, eachSupply, flagAt, plane, TINT } from './chart.ts';
import { h, unit } from './dom.ts';
import type { MapArt } from './mapart.ts';
const LETTER = ['N', 'E', 'S', 'W'], /** room round the map for the pieces to move out into, in rem */ ROOM = 2.4;
export class Minimap {
  alarm = new Alarm(); private rc = h<HTMLCanvasElement>('canvas', 'ring4'); private r = this.rc.getContext('2d')!; private turned = 9; private lit = false;
  el = h('div', 'mini'); private c = h<HTMLCanvasElement>('canvas'); private q = this.c.getContext('2d')!; private size = 0; private px = 1; private reach = 120; art: MapArt | null = null; private tick = 0;
  constructor() { this.el.append(this.c, this.rc); }
  resize() { this.px = Math.min(2, devicePixelRatio || 1); this.size = Math.round(12.5 * unit()); this.c.width = this.c.height = Math.round(this.size * this.px); this.c.style.width = this.c.style.height = this.size + 'px'; const w = this.size + 2 * ROOM * unit(); this.rc.width = this.rc.height = Math.round(w * this.px); this.rc.style.width = this.rc.style.height = w + 'px'; this.rc.style.left = this.rc.style.top = -ROOM * unit() + 'px'; this.turned = 9; }
  reset() { this.alarm.clear(); this.turned = 9; }
  /** The four pieces round the edge. They stay with the real directions, and one moves out and turns red when something loud happens on its side. */
  private ring(yaw: number) {
    const a = this.alarm.k, lit = a[0] + a[1] + a[2] + a[3] > 0; if (!lit && !this.lit && Math.abs(yaw - this.turned) < 0.003) return; this.lit = lit; this.turned = yaw; const q = this.r, px = this.px, u = unit(), mid = this.rc.width / px / 2, R = this.size / 2 + 0.16 * u;
    q.setTransform(px, 0, 0, px, 0, 0); q.clearRect(0, 0, mid * 2, mid * 2); q.textAlign = 'center'; q.textBaseline = 'middle'; q.lineCap = 'butt'; q.lineJoin = 'round';
    for (let step = 0; step < 2; step++) for (let i = 0; i < 4; i++) { const k = a[i]; if ((k > 0 ? 1 : 0) !== step) continue;   // the ones that are out go on top
      const t = yaw + i * Math.PI / 2, out = k * 0.95 * u, w = (0.3 + 0.42 * k) * u, half = 0.42 + 0.16 * k, r = R + out, b = (0.68 + 0.24 * k) * u, g = Math.round(246 - 200 * Math.min(1, k * 1.5)), e = Math.round(228 - 200 * Math.min(1, k * 1.5)), col = k ? `rgb(255,${g},${e})` : '#fff6e4';
      q.save(); q.translate(mid, mid); q.rotate(t); q.strokeStyle = '#2e2320'; q.lineWidth = w + 0.2 * u; q.beginPath(); q.arc(0, 0, r, -Math.PI / 2 - half - 0.012, -Math.PI / 2 + half + 0.012); q.stroke(); q.strokeStyle = col; q.lineWidth = w; q.beginPath(); q.arc(0, 0, r, -Math.PI / 2 - half, -Math.PI / 2 + half); q.stroke();
      q.translate(0, -r); q.rotate(-t); q.beginPath(); q.arc(0, 0, b, 0, 6.2832); q.fillStyle = k ? `rgb(${Math.round(46 + 160 * Math.min(1, k * 1.5))},${Math.round(35 - 5 * k)},${Math.round(32 - 12 * k)})` : '#2e2320'; q.fill(); q.strokeStyle = k ? '#fff6e4' : '#2e2320'; q.lineWidth = (0.04 + 0.08 * k) * u; q.stroke(); q.fillStyle = i ? '#fff6e4' : k ? '#fff6e4' : '#ffb25e'; q.font = `700 ${(1 + 0.3 * k) * u}px "Barlow Condensed"`; q.fillText(LETTER[i], 0, 0.06 * u); q.restore(); }
  }

  update(f: Frame, marker: { x: number; z: number } | null) {
    const me = f.me; if (!me) return; if (!this.size) this.resize(); this.alarm.update(me, f.events, f.dt); this.ring(me.isPlayer ? me.intent.yaw : me.yaw); if (!this.art || (this.tick++ & 1)) return; const q = this.q, m = f.match, s = this.size, px = this.px, half = s / 2, a = f.alpha, x = me.prev.x + (me.pos.x - me.prev.x) * a, z = me.prev.z + (me.pos.z - me.prev.z) * a, yaw = me.isPlayer ? me.intent.yaw : me.yaw;
    const want = me.state === 'vehicle' ? 210 : me.state === 'plane' ? 520 : me.state === 'freefall' || me.state === 'chute' ? 330 : 125; this.reach += (want - this.reach) * Math.min(1, f.dt * 5); const k = half / this.reach, c = Math.cos(yaw), n = Math.sin(yaw);
    q.setTransform(px, 0, 0, px, 0, 0); q.fillStyle = '#4f858d'; q.beginPath(); q.arc(half, half, half, 0, 6.2832); q.save(); q.clip(); q.fillRect(0, 0, s, s); q.translate(half, half); q.rotate(yaw); q.scale(k, k); q.translate(-x, -z);
    // only the part of the picture that can be seen
    const r = this.reach * 1.02, sx = Math.max(0, x - r + HALF), sz = Math.max(0, z - r + HALF), ex = Math.min(2 * HALF, x + r + HALF), ez = Math.min(2 * HALF, z + r + HALF); if (ex > sx && ez > sz) q.drawImage(this.art.canvas, sx, sz, ex - sx, ez - sz, sx - HALF, sz - HALF, ex - sx, ez - sz);
    circles(q, m, k, 2); q.restore();
    const at = (wx: number, wz: number, draw: (px: number, py: number) => void, edge = true) => { const dx = (wx - x) * k, dz = (wz - z) * k; let u = dx * c - dz * n, v = dx * n + dz * c; const l = Math.hypot(u, v), most = half - 11; if (l > most) { if (!edge) return; u *= most / l; v *= most / l; } draw(half + u, half + v); };
    const zn = m.zone, off = Math.hypot(zn.nx - x, zn.nz - z) - zn.nr; if (zn.phase !== 'idle' && zn.phase !== 'done' && off > 0) at(zn.nx, zn.nz, (u, v) => { const l = Math.hypot(u - half, v - half) || 1, d = Math.min(l, off * k), ux = (u - half) / l, uy = (v - half) / l; q.setLineDash([5, 5]); q.strokeStyle = TINT.next; q.lineWidth = 2; q.beginPath(); q.moveTo(half + ux * 12, half + uy * 12); if (d > 14) q.lineTo(half + ux * Math.min(d, half), half + uy * Math.min(d, half)); q.stroke(); q.setLineDash([]); });
    eachSupply(m, (wx, wz) => at(wx, wz, (u, v) => crate(q, u, v, 11))); if (m.plane.active && me.state !== 'plane') at(m.plane.pos.x, m.plane.pos.z, (u, v) => plane(q, u, v, 13, yaw - m.plane.yaw), false); if (marker) at(marker.x, marker.z, (u, v) => flagAt(q, u, v, 11));
    if (me.state === 'plane') plane(q, half, half, 15, yaw - m.plane.yaw); else arrow(q, half, half, 9, 0);
  }
}
