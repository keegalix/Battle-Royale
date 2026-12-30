// Small pictures of everything that can be carried, and of the units, taken from the same models the world shows. A tiny renderer of its own fills triangles
// into a picture: it needs neither the game's renderer nor a frame, so a picture can be made at any time.
import type * as THREE from 'three';
import { ATTACHMENTS, GEAR, isWeapon, ITEM_NAME, type ItemId, type WeaponId } from '../shared/items.ts';
import type { Pawn } from '../shared/types.ts';
import { emptyInventory } from '../sim/inventory.ts';
import { attachmentGeo, weaponPlain } from '../render/models/weapons.ts';
import { itemGeo } from '../render/models/loot.ts';
import { personGeo } from '../render/models/people.ts';
import { advance, newAround, newRig, poseOf } from '../render/models/pose.ts';
import { coloursOf, kitOf } from '../render/models/units.ts';
const made = new Map<string, string>(), SS = 2, EMPTY = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==', TONE = new Uint8Array(1025); for (let i = 0; i <= 1024; i++) TONE[i] = Math.round(255 * Math.pow(i / 1024, 1 / 2.2)); const tone = (v: number) => TONE[v <= 0 ? 0 : v >= 1 ? 1024 : v * 1024 | 0];
interface Soup { p: Float32Array; /** a colour for each triangle, linear */ c: Float32Array; n: number }
const plain = (g: THREE.BufferGeometry): Soup => { const p = g.getAttribute('position').array as Float32Array, c = g.getAttribute('color').array as Float32Array, n = p.length / 9 | 0, o = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) o[i] = c[(i / 3 | 0) * 9 + i % 3]; return { p: p.slice(), c: o, n }; };
/** Turned about the upright axis, tilted, fitted into w x h. `frame` gives the part to show in model units instead: [left, right, bottom, top]. */
function render(s: Soup, turn: number, tilt: number, w: number, hh: number, frame?: readonly number[]): string {
  const W = w * SS, H = hh * SS, z = new Float32Array(W * H).fill(-1e9), e = document.createElement('canvas'); e.width = W; e.height = H; const q = e.getContext('2d')!, img = q.createImageData(W, H), px = img.data, P = s.p, cy = Math.cos(turn), sy = Math.sin(turn), ct = Math.cos(tilt), st = Math.sin(tilt); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (let i = 0; i < s.n * 9; i += 3) { const x = P[i], y = P[i + 1], b = P[i + 2], a = x * cy - b * sy, d = x * sy + b * cy, u = y * ct - d * st; P[i] = a; P[i + 1] = u; P[i + 2] = y * st + d * ct; if (a < x0) x0 = a; if (a > x1) x1 = a; if (u < y0) y0 = u; if (u > y1) y1 = u; } if (frame) [x0, x1, y0, y1] = frame as [number, number, number, number];
  const pad = frame ? 0 : 6 * SS, k = Math.min((W - pad * 2) / (x1 - x0), (H - pad * 2) / (y1 - y0)), ox = W / 2 - k * (x0 + x1) / 2, oy = H / 2 + k * (y0 + y1) / 2;
  for (let i = 0; i < s.n; i++) {
    const o = i * 9, ax = P[o], ay = P[o + 1], az = P[o + 2], bx = P[o + 3], by = P[o + 4], bz = P[o + 5], cx = P[o + 6], cy2 = P[o + 7], cz = P[o + 8]; let nx = (by - ay) * (cz - az) - (bz - az) * (cy2 - ay), ny = (bz - az) * (cx - ax) - (bx - ax) * (cz - az), nz = (bx - ax) * (cy2 - ay) - (by - ay) * (cx - ax); if (nz <= 0) continue; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const lit = -nx * 0.42 + ny * 0.62 + nz * 0.66, b = lit > 0.42 ? 1.12 + 0.2 * (lit - 0.42) : 0.6 + 0.3 * Math.max(0, lit), R = tone(s.c[i * 3] * b + 0.01), G = tone(s.c[i * 3 + 1] * b + 0.01), B = tone(s.c[i * 3 + 2] * b + 0.012);
    const X0 = ox + ax * k, Y0 = oy - ay * k, X1 = ox + bx * k, Y1 = oy - by * k, X2 = ox + cx * k, Y2 = oy - cy2 * k, area = (X1 - X0) * (Y2 - Y0) - (Y1 - Y0) * (X2 - X0); if (Math.abs(area) < 1e-6) continue; const u0 = Math.max(0, Math.floor(Math.min(X0, X1, X2))), u1 = Math.min(W - 1, Math.ceil(Math.max(X0, X1, X2))), v0 = Math.max(0, Math.floor(Math.min(Y0, Y1, Y2))), v1 = Math.min(H - 1, Math.ceil(Math.max(Y0, Y1, Y2)));
    for (let v = v0; v <= v1; v++) for (let u = u0; u <= u1; u++) { const X = u + 0.5, Y = v + 0.5, e0 = ((X1 - X) * (Y2 - Y) - (Y1 - Y) * (X2 - X)) / area, e1 = ((X2 - X) * (Y0 - Y) - (Y2 - Y) * (X0 - X)) / area, e2 = 1 - e0 - e1; if (e0 < -0.001 || e1 < -0.001 || e2 < -0.001) continue; const d = e0 * az + e1 * bz + e2 * cz, j = v * W + u; if (d <= z[j]) continue; z[j] = d; px[j * 4] = R; px[j * 4 + 1] = G; px[j * 4 + 2] = B; px[j * 4 + 3] = 255; }
  }
  q.putImageData(img, 0, 0); const f = document.createElement('canvas'); f.width = w; f.height = hh; const t = f.getContext('2d')!; t.imageSmoothingQuality = 'high'; t.drawImage(e, 0, 0, w, hh); return f.toDataURL();
}
const keep = (key: string, f: () => string) => { let u = made.get(key); if (u === undefined) { try { u = f(); } catch (e) { console.log('no picture of', key, e); u = EMPTY; } made.set(key, u); } return u; };
/** An address for an <img>. Made when first asked for. */
export const picture = (id: ItemId) => keep(id, () => isWeapon(id) ? render(plain(weaponPlain(id as WeaponId)), -Math.PI / 2, 0.05, 300, 120) : (ATTACHMENTS as readonly string[]).includes(id) ? render(plain(attachmentGeo(id as 'grip')), -1.1, 0.3, 120, 120) : render(plain(itemGeo(id, true)), (GEAR as readonly string[]).includes(id) ? 2.65 : 0.55, 0.32, 120, 120));
/** A unit as it stands on the island. close: head and shoulders. */
export const unitPicture = (unit: number, close: boolean) => keep(`unit${unit}${close}`, () => {
  const g = personGeo(true), inv = emptyInventory(), p = { id: 0, skin: unit, state: 'ground', stance: 'stand', pos: { x: 0, y: 0, z: 0 }, prev: { x: 0, y: 0, z: 0 }, vel: { x: 0, y: 0, z: 0 }, yaw: 0, pitch: 0, body: 0, grounded: true, ads: 0, kickYaw: 0, kickPitch: 0, held: -1, busy: { k: 'none' }, inv, vehicle: -1, lastShot: -99, lastHurt: -99, diedAt: 0, torch: false, health: 100, intent: { mx: 0, mz: 0, yaw: 0, pitch: 0, sprint: false, fire: false, aim: false, jumpHeld: false, actions: [] } } as unknown as Pawn;
  inv.helmet = { id: 'helmet2', count: 1 }; if (!close) inv.vest = { id: 'vest2', count: 1 }; const r = newRig(0), a = newAround(), R = new Float64Array([1, 0, 0, 0, 1, 0, 0, 0, 1]); for (let i = 0; i < 30; i++) { a.t += 1 / 30; a.dt = 1 / 30; a.now = a.t; advance(r, p, 0, 0, 1 / 30); poseOf(r, p, a, R); }
  const kit = { a: 0, b: 0 }; kitOf(p, kit); const P = g.getAttribute('position').array, C = g.getAttribute('color').array, T = g.getAttribute('part').array, hex = coloursOf(unit).map(linear), n = P.length / 9, s: Soup = { p: new Float32Array(P.length), c: new Float32Array(n * 3), n: 0 }, M = r.m;
  for (let i = 0; i < n; i++) { const o = i * 9, kind = Math.round(T[o + 2]), slot = Math.round(T[o]); if (kind > 0 && !((kind < 24 ? kit.a : kit.b) >> (kind < 24 ? kind : kind - 24) & 1)) continue; const w = s.n++, c = slot > 0 ? hex[slot] : WHITE; for (let v = 0; v < 3; v++) { const b = Math.round(T[o + v * 3 + 1]) * 12, x = P[o + v * 3], y = P[o + v * 3 + 1], z = P[o + v * 3 + 2]; for (let q = 0; q < 3; q++) s.p[w * 9 + v * 3 + q] = M[b + q * 4] * x + M[b + q * 4 + 1] * y + M[b + q * 4 + 2] * z + M[b + q * 4 + 3]; s.c[w * 3 + v] = C[o + v] * c[v]; } }
  return close ? render(s, Math.PI + 0.42, 0.02, 180, 180, [-0.3, 0.3, 1.27, 1.87]) : render(s, Math.PI + 0.42, 0.04, 420, 780, [-0.52, 0.52, -0.04, 1.89]);
});
const WHITE = [1, 1, 1], linear = (h: string) => [1, 3, 5].map(i => { const v = parseInt(h.slice(i, i + 2), 16) / 255; return v < 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
/** Makes the pictures ahead of time, a few milliseconds at a time, so that the first look into a crate does not stutter. */
export function* gallery(units: number) { for (let i = 0; i < units; i++) { unitPicture(i, true); yield; } for (const id of Object.keys(ITEM_NAME) as ItemId[]) { picture(id); yield; } }
