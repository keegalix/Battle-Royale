// Place and turn of moving things between two simulation steps, worked out once and used by the models and by the people inside them.
import type { Vehicle } from '../../shared/types.ts';
import { lerp } from '../../shared/math.ts';
/** r: three rows of three */
export interface Place { x: number; y: number; z: number; r: Float64Array }
export const newPlace = (): Place => ({ x: 0, y: 0, z: 0, r: new Float64Array(9) });
export function vehiclePlace(v: Vehicle, a: number, o: Place): Place {
  o.x = lerp(v.prev.x, v.pos.x, a); o.y = lerp(v.prev.y, v.pos.y, a); o.z = lerp(v.prev.z, v.pos.z, a); const p = v.qPrev, q = v.q, s = p[0] * q[0] + p[1] * q[1] + p[2] * q[2] + p[3] * q[3] < 0 ? -1 : 1; let x = lerp(p[0], q[0] * s, a), y = lerp(p[1], q[1] * s, a), z = lerp(p[2], q[2] * s, a), w = lerp(p[3], q[3] * s, a); const l = 1 / (Math.hypot(x, y, z, w) || 1); x *= l; y *= l; z *= l; w *= l; const r = o.r;
  r[0] = 1 - 2 * (y * y + z * z); r[1] = 2 * (x * y - w * z); r[2] = 2 * (x * z + w * y); r[3] = 2 * (x * y + w * z); r[4] = 1 - 2 * (x * x + z * z); r[5] = 2 * (y * z - w * x); r[6] = 2 * (x * z - w * y); r[7] = 2 * (y * z + w * x); r[8] = 1 - 2 * (x * x + y * y); return o;
}
/** 4x4, column by column, of something at (x, y, z) in the space of a place, turned with it */
export function carried(p: Place, x: number, y: number, z: number, o: Float32Array | number[]) { const r = p.r; o[0] = r[0]; o[1] = r[3]; o[2] = r[6]; o[3] = 0; o[4] = r[1]; o[5] = r[4]; o[6] = r[7]; o[7] = 0; o[8] = r[2]; o[9] = r[5]; o[10] = r[8]; o[11] = 0; o[12] = p.x + r[0] * x + r[1] * y + r[2] * z; o[13] = p.y + r[3] * x + r[4] * y + r[5] * z; o[14] = p.z + r[6] * x + r[7] * y + r[8] * z; o[15] = 1; return o; }
/** fills a turn from pitch, yaw, roll (order YXZ) */
export function turned(o: Place, rx: number, ry: number, rz: number) { const a = Math.cos(rx), b = Math.sin(rx), c = Math.cos(ry), d = Math.sin(ry), e = Math.cos(rz), f = Math.sin(rz), r = o.r; r[0] = c * e + d * f * b; r[1] = d * e * b - c * f; r[2] = a * d; r[3] = a * f; r[4] = a * e; r[5] = -b; r[6] = c * f * b - d * e; r[7] = d * f + c * e * b; r[8] = a * c; return o; }
/** 4x4 times a 3x4 of rows (as the bones are), into 16 numbers column by column, moved by (x, y, z) */
export function fromRows(m: Float32Array | Float64Array, i: number, x: number, y: number, z: number, o: Float32Array | number[]) { o[0] = m[i]; o[1] = m[i + 4]; o[2] = m[i + 8]; o[3] = 0; o[4] = m[i + 1]; o[5] = m[i + 5]; o[6] = m[i + 9]; o[7] = 0; o[8] = m[i + 2]; o[9] = m[i + 6]; o[10] = m[i + 10]; o[11] = 0; o[12] = m[i + 3] + x; o[13] = m[i + 7] + y; o[14] = m[i + 11] + z; o[15] = 1; return o; }
/** the same with a further step inside: a point, a turn (rows of three, or null) and a size */
export function fromRowsAt(m: Float32Array | Float64Array, i: number, x: number, y: number, z: number, px: number, py: number, pz: number, t: readonly number[] | null, s: number, o: Float32Array | number[]) {
  for (let r = 0; r < 3; r++) { const a = m[i + r * 4], b = m[i + r * 4 + 1], c = m[i + r * 4 + 2]; if (t) { o[r] = (a * t[0] + b * t[3] + c * t[6]) * s; o[4 + r] = (a * t[1] + b * t[4] + c * t[7]) * s; o[8 + r] = (a * t[2] + b * t[5] + c * t[8]) * s; } else { o[r] = a * s; o[4 + r] = b * s; o[8 + r] = c * s; } o[12 + r] = a * px + b * py + c * pz + m[i + r * 4 + 3] + (r === 0 ? x : r === 1 ? y : z); } o[3] = o[7] = o[11] = 0; o[15] = 1; return o;
}
