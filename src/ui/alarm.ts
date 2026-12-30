// Which side of the player something loud came from: four sides, north, east, south, west. No browser code; minimap.ts draws it.
import type { Pawn, SimEvent } from '../shared/types.ts';
import { LOUD, loudness, noiseOf, type Noise } from '../shared/hearing.ts';
/** metres that count as nearby; seconds to come out, to stay and to go back */
export const ALARM = { near: 350, out: 0.08, hold: 0.6, back: 0.5, least: 0.35 } as const;
/** 0 north (-z), 1 east (+x), 2 south, 3 west: the one closest to the real direction. */
export const sideOf = (dx: number, dz: number) => Math.abs(dx) > Math.abs(dz) ? dx > 0 ? 1 : 3 : dz > 0 ? 2 : 0;
const n: Noise = { kind: 'other', range: 0, who: -1, x: 0, y: 0, z: 0 };
export class Alarm {
  /** how far out each piece is right now, 0..1 */ k = [0, 0, 0, 0]; private s = [0, 0, 0, 0]; private t = [9, 9, 9, 9];
  clear() { this.k.fill(0); this.s.fill(0); this.t.fill(9); }
  update(me: Pawn, events: readonly SimEvent[], dt: number) {
    if (me.state === 'plane' || me.state === 'dead') { this.clear(); return; } const p = me.pos;
    for (let i = 0; i < 4; i++) this.t[i] += dt;
    for (let i = 0; i < events.length; i++) {
      const e = events[i]; if (!noiseOf(e, n) || !LOUD[n.kind] || n.who === me.id) continue;
      const near = Math.min(loudness(n, p.x, p.y, p.z), 1 - Math.hypot(n.x - p.x, n.y - p.y, n.z - p.z) / ALARM.near); if (near <= 0) continue;
      const q = sideOf(n.x - p.x, n.z - p.z), v = ALARM.least + (1 - ALARM.least) * near; if (v >= this.s[q] || this.t[q] > ALARM.hold / 2) { this.s[q] = v; this.t[q] = 0; }
    }
    for (let i = 0; i < 4; i++) { const want = this.t[i] < ALARM.hold ? this.s[i] : 0, d = want - this.k[i]; if (d > 0) this.k[i] = Math.min(want, this.k[i] + this.s[i] * dt / ALARM.out); else if (d < 0) this.k[i] = Math.max(want, this.k[i] - this.s[i] * dt / ALARM.back); if (!this.k[i] && !want) this.s[i] = 0; }
  }
}
