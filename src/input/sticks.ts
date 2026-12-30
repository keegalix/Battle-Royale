// How a thumb turns into movement of the view. Pure arithmetic, tested headless.
import { clamp } from '../shared/math.ts';
export const LOOK = {
  yaw: 3.1, pitch: 2.0,            // rad/s at full tilt with sensitivity 1
  boost: 0.75, boostFrom: 0.94,    // extra share of speed at full tilt, and how far the stick must be pushed for it
  boostWait: 0.08, boostRise: 0.3, // seconds at full tilt before it begins, and until it is all there
  zoomPower: 0.8,                  // looking through a sight of magnification z turns 1 / z^this as fast
  outer: 0.96,                     // sticks rarely reach a full 1
  mouse: 0.0022,                   // rad for each count of the mouse
} as const;
export interface Stick { x: number; y: number }
/** Round dead zone: direction is kept, and speed starts from nothing at its edge. */
export function radial(x: number, y: number, dead: number, o: Stick): Stick {
  const l = Math.hypot(x, y); if (!(l > dead)) { o.x = o.y = 0; return o; } const k = Math.min(1, (l - dead) / Math.max(0.01, LOOK.outer - dead)) / l; o.x = x * k; o.y = y * k; return o;
}
/** Bends a stick: 0 is a straight line, 1 very gentle near the middle. Works on the length, so diagonals stay diagonal. */
export function bend(s: Stick, curve: number): Stick { const l = Math.hypot(s.x, s.y); if (l < 1e-6) return s; const k = ((1 - curve) * l + curve * l * l * l) / l; s.x *= k; s.y *= k; return s; }
/** The extra speed for a stick held at full tilt. Keep `held` between frames. */
export function rush(held: number, tilt: number, dt: number): number { return tilt >= LOOK.boostFrom ? Math.min(LOOK.boostWait + LOOK.boostRise, held + dt) : Math.max(0, held - dt * 4); }
export const rushOf = (held: number) => 1 + LOOK.boost * clamp((held - LOOK.boostWait) / LOOK.boostRise, 0, 1);
export const zoomScale = (zoom: number) => zoom <= 1 ? 1 : 1 / Math.pow(zoom, LOOK.zoomPower);
