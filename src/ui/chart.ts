// What is laid over the map picture, on the big map and on the round one: the circles, crates, the marker, the flight, people's own arrow.
import type { MatchState } from '../shared/types.ts';
export const TINT = { now: '#d2521f', next: '#fff9ea', ink: '#2e2320', mark: '#ffcf3f', supply: '#2f5658' } as const;
type Q = CanvasRenderingContext2D;
/** Everything outside the circle, and both circles. Call with the canvas in metres; k: pixels for a metre. */
export function circles(q: Q, m: MatchState, k: number, line = 2) {
  const z = m.zone; if (z.phase === 'idle') return; q.beginPath(); q.rect(-2400, -2400, 4800, 4800); q.arc(z.x, z.z, Math.max(0, z.r), 0, 6.2832, true); q.fillStyle = 'rgba(178,58,20,.30)'; q.fill('evenodd');
  if (z.r > 0) { q.beginPath(); q.arc(z.x, z.z, z.r, 0, 6.2832); q.strokeStyle = TINT.now; q.lineWidth = line * 1.4 / k; q.stroke(); }
  if (z.phase !== 'done' && z.nr > 0) { q.beginPath(); q.arc(z.nx, z.nz, z.nr, 0, 6.2832); q.strokeStyle = 'rgba(46,35,32,.75)'; q.lineWidth = line * 2 / k; q.stroke(); q.strokeStyle = TINT.next; q.lineWidth = line / k; q.stroke(); }
}
/** Small signs, drawn upright: at (x, y) in pixels, s the size. */
export function crate(q: Q, x: number, y: number, s: number) { q.save(); q.translate(x, y); q.fillStyle = TINT.ink; q.strokeStyle = TINT.next; q.lineWidth = s * 0.12; q.beginPath(); q.moveTo(-s * 0.62, -s * 0.12); q.quadraticCurveTo(0, -s * 1.25, s * 0.62, -s * 0.12); q.closePath(); q.fillStyle = TINT.now; q.fill(); q.stroke(); q.fillStyle = '#e0a030'; q.fillRect(-s * 0.32, s * 0.12, s * 0.64, s * 0.5); q.strokeRect(-s * 0.32, s * 0.12, s * 0.64, s * 0.5); q.restore(); }
export function flagAt(q: Q, x: number, y: number, s: number) { q.save(); q.translate(x, y); q.lineJoin = 'round'; q.strokeStyle = TINT.ink; q.lineWidth = s * 0.34; const p = new Path2D(`M0 0V${-s * 1.5}L${s * 0.95} ${-s * 1.12}L0 ${-s * 0.72}`); q.stroke(p); q.fillStyle = TINT.mark; q.fill(p); q.strokeStyle = TINT.mark; q.lineWidth = s * 0.14; q.stroke(p); q.beginPath(); q.arc(0, 0, s * 0.2, 0, 6.3); q.fill(); q.restore(); }
export function arrow(q: Q, x: number, y: number, s: number, turn: number, fill = '#fff9ea') { q.save(); q.translate(x, y); q.rotate(turn); q.beginPath(); q.moveTo(0, -s); q.lineTo(s * 0.72, s * 0.8); q.lineTo(0, s * 0.42); q.lineTo(-s * 0.72, s * 0.8); q.closePath(); q.lineJoin = 'round'; q.strokeStyle = TINT.ink; q.lineWidth = s * 0.38; q.stroke(); q.fillStyle = fill; q.fill(); q.restore(); }
export function plane(q: Q, x: number, y: number, s: number, turn: number) { q.save(); q.translate(x, y); q.rotate(turn); const p = new Path2D('M0-10C1.6-10 2-7 2-4L10 0v2.6L2 1.4 1.5 6.4 4.6 8.6V10L0 9-4.6 10V8.6L-1.5 6.4-2 1.4-10 2.6V0L-2-4C-2-7-1.6-10 0-10Z'); q.scale(s / 10, s / 10); q.lineJoin = 'round'; q.strokeStyle = TINT.ink; q.lineWidth = 3.4; q.stroke(p); q.fillStyle = TINT.next; q.fill(p); q.restore(); }
/** Supply crates people may know of: every one that has been sent. */
export function eachSupply(m: MatchState, f: (x: number, z: number, falling: boolean) => void) { for (const c of m.crates.values()) if (c.kind === 'supply') f(c.x, c.z, c.falling); }
/** The line the aircraft flies, metres. The stretch where people can jump is drawn stronger by the caller. */
export function flight(q: Q, m: MatchState, k: number) { const p = m.plane; if (!p.active || p.purpose !== 'drop') return; q.setLineDash([14 / k, 9 / k]); q.beginPath(); q.moveTo(p.from.x, p.from.z); q.lineTo(p.to.x, p.to.z); q.strokeStyle = 'rgba(46,35,32,.8)'; q.lineWidth = 6 / k; q.stroke(); q.strokeStyle = TINT.next; q.lineWidth = 3 / k; q.stroke(); q.setLineDash([]); }
