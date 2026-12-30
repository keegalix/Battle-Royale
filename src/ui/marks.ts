// What happens around the crosshair: hit marks, where shots come from, damage numbers that stay where they were earned.
import type { Vec3 } from '../shared/math.ts';
import { wrapAngle } from '../shared/math.ts';
import type { SimEvent } from '../shared/types.ts';
import type { Frame } from '../shared/view.ts';
import { calm, h, html, show, style, text } from './dom.ts';
interface Num { el: HTMLElement; who: number; sum: number; x: number; y: number; z: number; t: number }
interface Dir { el: HTMLElement; x: number; z: number; t: number }
export class Marks {
  el = h('div', 'marks'); private hit = html('i', 'hitmark', '<svg viewBox="-20 -20 40 40"><path d="M-14-14-6-6M14-14 6-6M-14 14-6 6M14 14 6 6"/></svg>'); private hitT = 0; private rank = 0; private nums: Num[] = []; private dirs: Dir[] = []; private n = 0; private d = 0;
  constructor() { this.el.append(this.hit); this.hit.hidden = true; for (let i = 0; i < 10; i++) { const el = h('b', 'dmg'); el.hidden = true; this.nums.push({ el, who: -1, sum: 0, x: 0, y: 0, z: 0, t: 0 }); this.el.append(el); } for (let i = 0; i < 4; i++) { const el = html('i', 'from', '<svg viewBox="-60 -60 120 120"><path d="M-20-49.5Q0-60 20-49.5L15-43.5Q0-51-15-43.5Z"/></svg>'); el.hidden = true; this.dirs.push({ el, x: 0, z: 0, t: 0 }); this.el.append(el); } }
  clear() { for (const n of this.nums) { n.t = 0; n.who = -1; show(n.el, false); } for (const d of this.dirs) { d.t = 0; show(d.el, false); } this.hitT = 0; show(this.hit, false); }
  /** 1 body, 2 head, 3 armour broken, 4 out */
  private mark(rank: number) { if (this.hitT > 0.12 && rank < this.rank) return; this.rank = rank; this.hitT = rank === 4 ? 0.5 : 0.26; this.hit.dataset.r = String(rank); show(this.hit, true); }
  private number(who: number, amount: number, p: Vec3, kind: string) { let n = this.nums.find(q => q.who === who && q.t > 0.62); if (!n) { n = this.nums[this.n++ % this.nums.length]; n.sum = 0; n.el.dataset.kind = 'body'; } n.who = who; n.sum += amount; n.x = p.x; n.y = p.y + 0.35; n.z = p.z; n.t = 0.9; if (kind !== 'body') n.el.dataset.kind = kind; text(n.el, Math.max(1, Math.round(n.sum))); show(n.el, true); }
  event(e: SimEvent, f: Frame, me: number) {
    if (e.k === 'hit') { if (e.by === me && e.who !== me) { this.mark(e.broke ? 3 : e.part === 'head' ? 2 : 1); this.number(e.who, e.amount, e, e.broke ? 'broke' : e.part === 'head' ? 'head' : e.armour ? 'armour' : 'body'); } else if (e.who === me && e.by >= 0 && e.by !== me) { const q = f.match.pawns[e.by]; let d = this.dirs.find(k => k.t > 0 && Math.hypot(k.x - q.pos.x, k.z - q.pos.z) < 6); if (!d) d = this.dirs[this.d++ % this.dirs.length]; d.x = q.pos.x; d.z = q.pos.z; d.t = 1.5; show(d.el, true); } }
    else if (e.k === 'out' && e.by === me && e.who !== me) this.mark(4);
  }
  update(f: Frame, dt: number, w: number, hh: number) {
    if (this.hitT > 0) { this.hitT -= dt; const k = Math.max(0, this.hitT / (this.rank === 4 ? 0.5 : 0.26)), s = Math.round((calm.matches ? 1 : 0.85 + 0.4 * k) * 50) / 50; style(this.hit, 'transform', s, `scale(${s})`); style(this.hit, 'opacity', Math.round(Math.min(1, k * 2) * 20) / 20); if (this.hitT <= 0) show(this.hit, false); }
    const me = f.me; if (!me) return; const yaw = me.isPlayer ? me.intent.yaw : me.yaw; for (const d of this.dirs) if (d.t > 0) { d.t -= dt; if (d.t <= 0) { show(d.el, false); continue; } const a = Math.round(-wrapAngle(Math.atan2(-(d.x - me.pos.x), -(d.z - me.pos.z)) - yaw) * 180 / Math.PI); style(d.el, 'transform', a, `rotate(${a}deg)`); style(d.el, 'opacity', Math.round(Math.min(1, d.t) * 20) / 20); }
    const c = f.stage.camera, v = c.matrixWorldInverse.elements, p = c.projectionMatrix.elements; for (const n of this.nums) if (n.t > 0) { n.t -= dt; if (!calm.matches) n.y += dt * 0.5; const x = v[0] * n.x + v[4] * n.y + v[8] * n.z + v[12], y = v[1] * n.x + v[5] * n.y + v[9] * n.z + v[13], z = v[2] * n.x + v[6] * n.y + v[10] * n.z + v[14]; if (n.t <= 0 || z > -0.1) { n.t = n.t <= 0 ? 0 : n.t; show(n.el, false); if (n.t <= 0) n.who = -1; continue; } show(n.el, true); const sx = Math.round((p[0] * x / -z * 0.5 + 0.5) * w + 14), sy = Math.round((0.5 - p[5] * y / -z * 0.5) * hh - 10); style(n.el, 'transform', sx * 10000 + sy, `translate(${sx}px,${sy}px)`); style(n.el, 'opacity', Math.round(Math.min(1, n.t * 3) * 10) / 10); }

  }
}
