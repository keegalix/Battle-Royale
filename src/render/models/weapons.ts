// The twelve weapons and what can be fitted to them. Metres, real size. The origin is where the web of the trigger hand sits, -z is forwards, +y up.
// Every weapon is up to three pieces: the body, the part that moves when it fires, and the magazine. `hi` is for first person, the plain version for everything else.
import * as THREE from 'three';
import { Shape, finish, type P2, type V3 } from './shapes.ts';
import { WEAPONS, type AttachmentId, type WeaponId } from '../../shared/items.ts';
import type { WeaponInst } from '../../shared/types.ts';
import { lean } from './people.ts';

export type Action = 'slide' | 'spin' | 'charge' | 'pump' | 'bolt';
export interface WeaponShape {
  hold: 'pistol' | 'long';
  /** end of the barrel */ muzzle: V3;
  /** iron sights: height of the sight line, z of the rear sight, and how far behind that the eye sits */ sight: { y: number; z: number; relief: number };
  /** where scopes sit: top of the rail, and z */ rail: P2;
  /** underside of the front end, where a foregrip hangs */ under: P2;
  /** the support hand: middle of the palm */ fore: V3;
  /** where a hand takes hold of the magazine (or puts shells in) */ mag: V3; /** how the magazine leaves: direction */ magOut: V3;
  feed: 'mag' | 'shells' | 'cylinder'; act: Action; /** how far the moving part travels (radians for a cylinder) */ travel: number; /** the handle that a hand works */ handle: V3;
  /** end of the stock */ butt: number; /** where cases fly out */ eject: V3;
}
export const WEAPON_SHAPE: Record<WeaponId, WeaponShape> = {
  kestrel: { hold: 'pistol', muzzle: [0, 0.043, -0.142], sight: { y: 0.0675, z: 0.03, relief: 0.4 }, rail: [0.058, 0.012], under: [0.008, -0.105], fore: [-0.012, -0.055, -0.012], mag: [0, -0.115, 0.045], magOut: [0, -0.95, 0.3], feed: 'mag', act: 'slide', travel: 0.034, handle: [0, 0.045, 0.03], butt: 0.04, eject: [0.014, 0.05, -0.03] },
  bulldog: { hold: 'pistol', muzzle: [0, 0.062, -0.262], sight: { y: 0.0945, z: 0.012, relief: 0.4 }, rail: [0.0775, -0.03], under: [0.034, -0.17], fore: [-0.012, -0.055, -0.01], mag: [-0.03, 0.045, -0.035], magOut: [-0.8, -0.5, 0.2], feed: 'cylinder', act: 'spin', travel: Math.PI / 3, handle: [0, 0.075, 0.035], butt: 0.05, eject: [0, 0.05, -0.03] },
  wasp: { hold: 'long', muzzle: [0, 0.05, -0.215], sight: { y: 0.102, z: 0.075, relief: 0.17 }, rail: [0.08, -0.02], under: [0.017, -0.125], fore: [0, 0.004, -0.115], mag: [0, -0.17, 0.02], magOut: [0, -1, 0.12], feed: 'mag', act: 'charge', travel: 0.07, handle: [0, 0.092, -0.06], butt: 0.3, eject: [0.024, 0.055, -0.02] },
  hornet: { hold: 'long', muzzle: [0, 0.066, -0.36], sight: { y: 0.117, z: 0.045, relief: 0.17 }, rail: [0.093, -0.02], under: [0.031, -0.215], fore: [0, 0.03, -0.215], mag: [0, -0.1, -0.12], magOut: [0, -0.93, -0.35], feed: 'mag', act: 'charge', travel: 0.09, handle: [-0.035, 0.089, -0.19], butt: 0.29, eject: [0.022, 0.068, -0.05] },
  marsh: { hold: 'long', muzzle: [0, 0.066, -0.64], sight: { y: 0.093, z: -0.02, relief: 0.24 }, rail: [0.083, -0.03], under: [0.005, -0.33], fore: [0, 0.006, -0.33], mag: [0, 0.012, -0.075], magOut: [0, -1, 0], feed: 'shells', act: 'pump', travel: 0.095, handle: [0, 0.006, -0.33], butt: 0.325, eject: [0.022, 0.06, -0.06] },
  drake: { hold: 'long', muzzle: [0, 0.07, -0.47], sight: { y: 0.143, z: 0.05, relief: 0.17 }, rail: [0.112, -0.05], under: [0.012, -0.27], fore: [0, 0.008, -0.27], mag: [0, -0.125, -0.125], magOut: [0, -1, -0.1], feed: 'mag', act: 'charge', travel: 0.08, handle: [0, 0.122, -0.15], butt: 0.3, eject: [0.034, 0.07, -0.06] },
  falcon: { hold: 'long', muzzle: [0, 0.062, -0.545], sight: { y: 0.137, z: 0.025, relief: 0.17 }, rail: [0.111, -0.045], under: [0.0375, -0.26], fore: [0, 0.03, -0.27], mag: [0, -0.13, -0.095], magOut: [0, -0.98, -0.12], feed: 'mag', act: 'charge', travel: 0.06, handle: [0, 0.083, 0.065], butt: 0.3, eject: [0.02, 0.062, -0.055] },
  sable: { hold: 'long', muzzle: [0, 0.055, -0.6], sight: { y: 0.105, z: -0.165, relief: 0.34 }, rail: [0.0875, -0.045], under: [0.018, -0.27], fore: [0, 0.018, -0.27], mag: [0, -0.12, -0.15], magOut: [0, -0.86, -0.5], feed: 'mag', act: 'charge', travel: 0.09, handle: [0.036, 0.055, -0.06], butt: 0.31, eject: [0.024, 0.058, -0.06] },
  heron: { hold: 'long', muzzle: [0, 0.062, -0.72], sight: { y: 0.127, z: 0.02, relief: 0.17 }, rail: [0.095, -0.045], under: [0.039, -0.31], fore: [0, 0.028, -0.31], mag: [0, -0.1, -0.095], magOut: [0, -0.98, -0.12], feed: 'mag', act: 'charge', travel: 0.06, handle: [0, 0.083, 0.065], butt: 0.32, eject: [0.02, 0.062, -0.055] },
  osprey: { hold: 'long', muzzle: [0, 0.05, -0.77], sight: { y: 0.096, z: 0, relief: 0.2 }, rail: [0.082, -0.06], under: [0.006, -0.32], fore: [0, 0.006, -0.32], mag: [0, -0.07, -0.125], magOut: [0, -0.92, -0.4], feed: 'mag', act: 'charge', travel: 0.08, handle: [0.034, 0.048, -0.1], butt: 0.33, eject: [0.024, 0.056, -0.09] },
  goshawk: { hold: 'long', muzzle: [0, 0.066, -0.79], sight: { y: 0.114, z: -0.11, relief: 0.28 }, rail: [0.09, -0.05], under: [0.014, -0.3], fore: [0, 0.012, -0.3], mag: [0, -0.03, -0.13], magOut: [0, -1, -0.08], feed: 'mag', act: 'bolt', travel: 0.095, handle: [0.066, 0.036, 0.024], butt: 0.345, eject: [0.022, 0.07, -0.08] },
  condor: { hold: 'long', muzzle: [0, 0.075, -1.0], sight: { y: 0.143, z: 0.03, relief: 0.17 }, rail: [0.115, -0.09], under: [0.024, -0.33], fore: [0, 0.022, -0.31], mag: [0, -0.085, -0.17], magOut: [0, -1, -0.1], feed: 'mag', act: 'charge', travel: 0.11, handle: [0.044, 0.062, -0.1], butt: 0.36, eject: [0.03, 0.078, -0.13] },
};

// ---- one standard for all of them. Colours by material: dark steel G, light steel GL, small parts GD, bright steel ST, brass BR, wood WD with lighter faces WL and cuts WK, polymer PO, rubber RUB
const G = '#3d3f45', GD = '#2c2d32', GL = '#585b61', ST = '#9d988d', BR = '#c79a4a', WD = '#8d5430', WL = '#a8693b', WK = '#653d24', OL = '#66754b', OD = '#4c5839', TN = '#b7965f', TD = '#94764a', PO = '#46443f', RED = '#cf5a2c', RUB = '#2e2b2b', DARK = '#1f2023', BORE = '#141415', DOT = '#ffd98c';
/** chamfers: thin steel, steel, polymer and rubber, wood */
const BT = { bevel: 0.002 }, BM = { bevel: 0.004 }, BP = { bevel: 0.007 }, WOOD = { bevel: 0.009, side: WL };
/** sides of anything round, teeth of a rail, height of cuts and ribs above the face they are on, distance between them, radius of a pin */
const N = 12, PITCH = 0.01, PROUD = 0.0004, CUT = 0.0055, PIN = 0.0034;
/** set while a weapon is built that has a sight fitted: its iron sights are folded away */
let bare = false;
type Kits = { b: Shape; a: Shape; m: Shape; hi: boolean; ext: boolean };

/** angled grip for the trigger hand */
function grip(k: Shape, c: string, len = 0.103, w = 0.031, top = 0.014, rake = 0.32, o: { bevel: number; side?: string } = BP) {
  const f = (y: number) => -y * rake; k.slab([[-0.02, top], [0.03, top], [0.03 + f(-0.012), -0.012], [0.027 + f(-0.04), -0.04], [0.034 + f(-len), -len], [-0.004 + f(-len), -len - 0.006], [-0.013 + f(-0.055), -0.055], [-0.016 + f(-0.03), -0.03]], w, c, o);
  if (k.hi) for (let i = 0; i < 8; i++) { const y = -0.024 - i * CUT * 1.45; k.box(w + PROUD * 2, 0.002, 0.017, 0, y, 0.0075 + f(y), c === WD ? WK : GD, -0.3); }
}
/** Trigger and its guard: one smooth loop of constant thickness. The front leg comes out of the receiver at z0, the strip runs along `low`, and its back end curls up into the front of the grip at z1.
 *  round is the radius of the front bend: larger on old guns, smaller on modern ones */
function guard(k: Shape, c: string, z0 = -0.078, z1 = 0, top = 0.01, low = -0.03, round = 0.014) {
  const n = k.hi ? 9 : 4, p: P2[] = [[z0, top + 0.008], [z0, low + round + (top - low - round) * 0.4]], r1 = Math.max(0.016, round), q = 1.3; for (let i = 0; i <= n; i++) { const t = i / n * Math.PI / 2; p.push([z0 + round - Math.cos(t) * round, low + round - Math.sin(t) * round]); }
  const zc = z1 - 0.002 - Math.sin(q) * r1; for (let i = 0; i <= n; i++) { const t = i / n * q; p.push([zc + Math.sin(t) * r1, low + r1 - Math.cos(t) * r1]); } k.strap(p, 0.0046, 0.0125, c, 0.0014);
  // the trigger: a blade that curves forwards at its tip, in the middle of the loop
  const zt = (z0 + -0.0085) / 2 + 0.003, h = top + 0.006 - (low + 0.0095), m = k.hi ? 7 : 3, b: P2[] = []; for (let i = 0; i <= m; i++) { const t = i / m; b.push([zt + Math.sin(t * Math.PI * 0.95) * 0.0042 - t * t * 0.0045, top + 0.006 - t * h]); } k.strap(b, 0.0038, 0.0075, ST, 0.001);
}
/** toothed rail with its top at y, on a foot that goes down to y0 */
function rail(k: Shape, y: number, z0: number, z1: number, y0: number, w = 0.021, c = GD) {
  k.box(w * 0.7, y - 0.003 - y0, z1 - z0, 0, (y - 0.003 + y0) / 2, (z0 + z1) / 2, c); if (!k.hi) { k.box(w, 0.005, z1 - z0 - 0.001, 0, y - 0.0025, (z0 + z1) / 2, c); return; } const n = Math.max(2, Math.round((z1 - z0) / PITCH)), d = (z1 - z0) / n; for (let i = 0; i < n; i++) k.box(w, 0.005, d * 0.58, 0, y - 0.0025, z0 + (i + 0.5) * d, c);
}
function barrel(k: Shape, r: number, z0: number, z1: number, y: number, c = G) { if (k.hi) k.turn([[r * 0.5, z0 + 0.012], [r * 0.5, z0], [r - 0.001, z0], [r, z0 + 0.001], [r, z1]], c, 0, y, N).drum(r * 0.5 + 0.0002, 0.002, 0, y, z0 + 0.0115, BORE, 'z', N); else k.drum(r, z1 - z0, 0, y, (z0 + z1) / 2, c, 'z', 6); }
/** flash hider or brake: front at z0, sits over the barrel. cuts: rows of slots round it */
function muzzle(k: Shape, y: number, z0: number, len: number, r: number, cuts = 6) {
  const q = 0.0055, z1 = z0 + len; if (k.hi) k.turn([[q, z0 + 0.014], [q, z0], [r - 0.0015, z0], [r, z0 + 0.0015], [r, z1 - 0.003], [r - 0.002, z1]], GD, 0, y, N).drum(q + 0.0002, 0.002, 0, y, z0 + 0.0135, BORE, 'z', N); else k.drum(r, len, 0, y, (z0 + z1) / 2, GD, 'z', 6);
  if (k.hi) for (let i = 0; i < cuts; i++) { const t = (i + 0.5) / cuts * 6.2832; k.put(Math.sin(t) * (r * 0.966 - 0.001), y + Math.cos(t) * (r * 0.966 - 0.001), z0 + len * 0.45, 0, 0, -t, () => { k.box(0.003, 0.002 + PROUD * 2, len * 0.5, 0, 0, 0, BORE); }); }
}
/** solid steel ring that ties two parts together: it goes some way into both */
const collar = (k: Shape, r: number, z0: number, z1: number, y: number, c = G) => k.turn([[r - 0.0015, z0], [r, z0 + 0.0015], [r, z1 - 0.0015], [r - 0.0015, z1]], c, 0, y, N);
/** round handguard with rows of slots: a dark core, and a shell of rings and bars on it. Closed at both ends */
function vented(k: Shape, c: string, r: number, z0: number, z1: number, y: number, slots: number, rows = 6) {
  if (!k.hi) { k.turn([[r, z0], [r, z1]], c, 0, y, N); const d = (z1 - z0) / 4; for (let i = 0; i < 4; i++) k.box(r * 1.732 + PROUD * 2, r * 0.42, d * 0.6, 0, y, z0 + (i + 0.5) * d, DARK); return; }
  const e = 0.014, L = z1 - z0 - e * 2, d = L / slots; k.turn([[r - 0.0035, z0 + 0.004], [r - 0.0035, z1 - 0.004]], DARK, 0, y, N); k.turn([[r - 0.002, z0], [r, z0 + 0.002], [r, z0 + e]], c, 0, y, N).turn([[r, z1 - e], [r, z1 - 0.002], [r - 0.002, z1]], c, 0, y, N); for (let i = 1; i < slots; i++) k.turn([[r, z0 + e + i * d - 0.004], [r, z0 + e + i * d + 0.004]], c, 0, y, N);
  for (let i = 0; i < rows; i++) { const t = i / rows * 6.2832, w = 6.2832 * r / rows * 0.46; k.put(Math.sin(t) * (r - 0.0032), y + Math.cos(t) * (r - 0.0032), (z0 + z1) / 2, 0, 0, -t, () => { k.box(w, 0.005, L + 0.004, 0, 0, 0, c); }); }
}
/** round handguard with rings cut into it */
function ribbed(k: Shape, c: string, r: number, z0: number, z1: number, y: number) { if (!k.hi) { k.turn([[r, z0], [r, z1]], c, 0, y, N); return; } const p: P2[] = [[r - 0.002, z0], [r, z0 + 0.002]], n = Math.round((z1 - z0 - 0.02) / 0.014), d = (z1 - z0 - 0.02) / n; for (let i = 0; i < n; i++) { const z = z0 + 0.01 + i * d; p.push([r, z + d * 0.2], [r - 0.002, z + d * 0.3], [r - 0.002, z + d * 0.7], [r, z + d * 0.8]); } p.push([r, z1 - 0.002], [r - 0.002, z1]); k.turn(p, c, 0, y, N); }
/** front post whose tip is on the sight line, on a foot, between two ears */
function post(k: Shape, z: number, y0: number, y: number, c = GD, ears = true) {if (bare) return; 
  k.slab([[z + 0.009, y0 - 0.003], [z - 0.009, y0 - 0.003], [z - 0.003, y - 0.004], [z + 0.003, y - 0.004]], 0.0065, c).box(0.0026, 0.014, 0.0035, 0, y - 0.007, z, c); if (k.hi) k.box(0.0018, 0.0018, 0.001, 0, y - 0.0013, z + 0.0019, DOT);
  if (ears) { k.box(0.023, 0.006, 0.013, 0, y0 - 0.0005, z, c); k.two((s: number) => { k.slab([[z - 0.0055, y0 - 0.001], [z + 0.0055, y0 - 0.001], [z + 0.0035, y + 0.006], [z - 0.0035, y + 0.006]], 0.003, c, { x: s * 0.0098, bevel: 0.0008 }); }); }
}
/** rear sight with an open notch */
function notch(k: Shape, z: number, y0: number, y: number, c = GD, w = 0.019, gap = 0.0064) { if (bare) return; k.box(w, y - y0 - 0.002, 0.008, 0, (y + y0) / 2 - 0.005, z, c); k.two((s: number) => { k.box((w - gap) / 2, 0.0072, 0.006, s * (w + gap) / 4, y - 0.0036, z, c); if (k.hi) k.box(0.0022, 0.0022, 0.001, s * (w + gap) / 4, y - 0.0025, z + 0.0031, '#f3e8d0'); }); }
/** rear sight with a round hole, on a foot, between two ears */
function peep(k: Shape, z: number, y0: number, y: number, c = GD, r = 0.0052) { if (bare) return; k.box(0.0265, 0.006, 0.012, 0, y0 - 0.0005, z, c).box(0.015, y - y0 - r + 0.002, 0.006, 0, (y0 + y - r) / 2 - 0.001, z, c); k.tube(r + 0.0032, r, z - 0.0032, z + 0.0032, 0, y, c, N); k.two((s: number) => { k.slab([[z - 0.0055, y0 - 0.001], [z + 0.0055, y0 - 0.001], [z + 0.0035, y + 0.005], [z - 0.0035, y + 0.005]], 0.003, c, { x: s * 0.0118, bevel: 0.0008 }); }); }
/** sling ring on a lug, under a face at height y */
const swivel = (k: Shape, y: number, z: number) => { k.box(0.007, 0.01, 0.01, 0, y - 0.001, z, G); if (k.hi) k.tube(0.0085, 0.0055, z - 0.0016, z + 0.0016, 0, y - 0.0115, ST, N); };
function screws(k: Shape, half: number, l: readonly P2[], c = ST) { if (k.hi) for (const [z, y] of l) k.two((s: number) => { k.drum(PIN, 0.003, s * (half - 0.0015 + PROUD), y, z, c, 'x', 8).box(0.001, 0.001, PIN * 1.5, s * (half + PROUD), y, z, BORE, 0.6); }); }
/** where cases come out, on the right: a dark opening with a rim */
function port(k: Shape, half: number, y: number, z: number, h: number, l: number, rim = GD) { k.box(0.003, h, l, half - 0.0015 + PROUD, y, z, DARK); if (k.hi) k.box(0.003, 0.0022, l + 0.004, half - 0.0011 + PROUD, y - h / 2, z, rim).box(0.003, 0.0022, l + 0.004, half - 0.0011 + PROUD, y + h / 2, z, rim); }
/** the bolt seen in it */
const bolt = (a: Shape, half: number, y: number, z: number, h: number, l: number) => { a.box(0.003, h * 0.72, l * 0.86, half - 0.0011 + PROUD, y - h * 0.04, z, ST); };
/** n upright cuts on both sides, going back from z */
function cuts(k: Shape, w: number, h: number, y: number, z: number, n: number, c = GD) { if (k.hi) for (let i = 0; i < n; i++) k.box(w + PROUD * 2, h, 0.0022, 0, y, z + i * CUT, c); }
/** ribs along a side */
function lines(k: Shape, half: number, z: number, l: number, y: number, n: number, d: number, c: string) { if (k.hi) k.two((s: number) => { for (let i = 0; i < n; i++) k.box(0.003, 0.0026, l, s * (half - 0.0015 + PROUD), y - i * d, z, c); }); }
/** charging handle, a crank with a knob, out to the right */
const crank = (a: Shape, x: number, y: number, z: number, out = 0.024, r = 0.0045) => { a.rod([x - 0.006, y, z], [x + out, y - 0.003, z], r, ST, a.n(8)).drum(r + 0.0018, 0.012, x + out - 0.001, y - 0.003, z, GD, 'x', a.n(8)); };

/** Where a magazine goes in: middle of the opening at (z, y), its size, how it leans, and how far the magazine reaches up inside. The well and the magazine are both made from this, so they always fit. */
interface Well { z: number; y: number; d: number; w: number; tilt: number; up?: number; bend?: number }
/** the well: a lip round a dark recess, solid behind it. h: how far it goes up into the gun, wall: how thick the lip is, half: half width if it should match the part it is in */
function well(k: Shape, o: Well, c: string, h = 0.016, wall = 0.004, half = o.w / 2 + wall) {
  const ring = (x: number, z: number, y: number, e: number) => (k.hi ? [[x - e, z], [x, z - e], [x, e - z], [x - e, -z], [e - x, -z], [-x, e - z], [-x, z - e], [e - x, z]] : [[x, z], [x, -z], [-x, -z], [-x, z]]).map(q => [q[0], y, q[1]]), X = o.w / 2 + 0.0005, Z = o.d / 2 + 0.0005;
  k.put(0, o.y, o.z, o.tilt, 0, 0, () => { k.skin([ring(X, Z, 0.006, 0.0022), ring(X, Z, 0, 0.0022), ring(half - 0.0012, Z + wall - 0.0012, 0, 0.003), ring(half, Z + wall, 0.0014, 0.003), ring(half, Z + wall, h - 0.003, 0.003), ring(half - 0.003, Z + wall - 0.003, h, 0.003)], i => i === 0 ? DARK : c, { wrap: true, flip: true }); });
}
/** the magazine for a well: len is what hangs out of it. Curved ones lean further forwards on the way down, and go in along the line of their upper end */
function magazine(k: Shape, o: Well, c: string, len: number, foot = GD, ribs = 5, n = o.bend ? (k.hi ? 7 : 3) : 1) {
  const { d, w, tilt, up = 0.022, bend = 0 } = o, front: P2[] = [], back: P2[] = [], at = (Z: number, Y: number, a: number) => { front.push([Z - Math.cos(a) * d / 2, Y + Math.sin(a) * d / 2]); back.push([Z + Math.cos(a) * d / 2, Y - Math.sin(a) * d / 2]); }; let a = tilt, Z = o.z, Y = o.y;
  at(Z + Math.sin(a) * up, Y + Math.cos(a) * up, a); for (let i = 0; i <= n; i++) { if (i || bend) at(Z, Y, a); if (i < n) { a += bend / n / 2; Y -= Math.cos(a) * len / n; Z -= Math.sin(a) * len / n; a += bend / n / 2; } }
  k.slab([...front, ...back.reverse()], w, c, { bevel: 0.003 }); if (!foot) return; k.put(0, Y, Z, a, 0, 0, () => { k.slab([[-d / 2 - 0.003, 0.004], [d / 2 + 0.003, 0.004], [d / 2 + 0.003, -0.006], [-d / 2 - 0.003, -0.006]], w + 0.004, foot, BT); });
  if (k.hi) for (let i = 0; i < ribs; i++) { const l = 0.014 + (len - 0.024) * (i + 0.5) / ribs, t = l / len, q = tilt + bend * t; k.put(0, o.y - Math.cos(tilt + bend * t / 2) * l, o.z - Math.sin(tilt + bend * t / 2) * l, q, 0, 0, () => { k.box(w + PROUD * 2, 0.0026, d * 0.7, 0, 0, 0, foot); }); }
}
const WELL = {
  kestrel: { z: 0.0435, y: -0.108, d: 0.03, w: 0.021, tilt: -0.34, up: 0.085 }, wasp: { z: 0.0262, y: -0.119, d: 0.032, w: 0.023, tilt: -0.16, up: 0.09 }, hornet: { z: -0.1145, y: 0.009, d: 0.033, w: 0.021, tilt: 0.06, bend: 0.42 }, drake: { z: -0.125, y: -0.022, d: 0.056, w: 0.034, tilt: 0, up: 0.024 },
  falcon: { z: -0.0935, y: -0.029, d: 0.054, w: 0.021, tilt: 0.08, bend: 0.1 }, sable: { z: -0.131, y: 0.005, d: 0.058, w: 0.024, tilt: 0.16, bend: 0.72 }, heron: { z: -0.0935, y: -0.029, d: 0.054, w: 0.021, tilt: 0.08 }, osprey: { z: -0.121, y: -0.004, d: 0.062, w: 0.025, tilt: 0.12, bend: 0.12 }, goshawk: { z: -0.127, y: -0.003, d: 0.068, w: 0.026, tilt: 0.05 }, condor: { z: -0.172, y: -0.028, d: 0.088, w: 0.031, tilt: 0.05 },
} satisfies Partial<Record<WeaponId, Well>>;
for (const [id, w] of Object.entries(WELL)) WEAPON_SHAPE[id as WeaponId].magOut = [0, -Math.cos(w.tilt), -Math.sin(w.tilt)]; // it slides out the way it sits

const BUILD: Record<WeaponId, (p: Kits) => void> = {
  kestrel({ b, a, m, hi, ext }) {
    b.slab([[-0.128, 0.033], [-0.128, 0.012], [-0.085, 0.006], [-0.02, 0.006], [0.038, 0.008], [0.046, 0.024], [0.034, 0.033]], 0.025, G, BT); grip(b, PO, 0.103, 0.029, 0.012, 0.3); guard(b, G, -0.074, 0, 0.008, -0.031, 0.016);
    if (hi) { b.box(0.0262, 0.005, 0.02, 0, 0.0245, -0.055, GL).box(0.003, 0.006, 0.02, -0.0118, 0.021, 0.015, GL).box(0.003, 0.0045, 0.026, -0.0118, 0.0255, -0.02, ST); for (let i = 0; i < 3; i++) b.box(0.026, 0.003, 0.004, 0, 0.0112 - (i * 0.011 + 0.01) * 0.14, -0.118 + i * 0.011, GD); } screws(b, 0.0125, [[0.022, 0.014], [-0.045, 0.014]]);
    a.slab([[-0.138, 0.029], [-0.138, 0.052], [-0.134, 0.058], [0.036, 0.058], [0.04, 0.054], [0.04, 0.029]], 0.0272, GL, BM); port(a, 0.0136, 0.048, -0.028, 0.011, 0.03); cuts(a, 0.0272, 0.018, 0.043, 0.008, 6); cuts(a, 0.0272, 0.013, 0.043, -0.127, 4); post(a, -0.126, 0.057, 0.0675, GD, false); notch(a, 0.03, 0.057, 0.0675); if (hi) a.tube(0.0078, 0.0056, -0.1415, -0.134, 0, 0.043, ST, N).drum(0.0058, 0.003, 0, 0.043, -0.1375, BORE, 'z', N); else a.drum(0.0056, 0.002, 0, 0.043, -0.1382, BORE, 'z', 6);
    well(b, WELL.kestrel, G, 0.018); magazine(m, WELL.kestrel, GL, ext ? 0.05 : 0.008, GD, ext ? 3 : 0);
  },
  bulldog({ b, a, hi }) {
    // frame: top strap, recoil shield, crane below the cylinder
    b.slab([[-0.07, 0.078], [0.02, 0.078], [0.03, 0.07], [0.032, 0.03], [0.02, 0.006], [0.01, 0.006], [-0.015, 0.01], [-0.062, 0.016], [-0.07, 0.022], [-0.07, 0.034], [-0.0625, 0.034], [-0.0625, 0.0255], [-0.0095, 0.0255], [-0.0095, 0.0675], [-0.07, 0.0675]], 0.021, GL, BT).box(0.034, 0.038, 0.0115, 0, 0.0475, -0.0056, GL).box(0.02, 0.05, 0.014, 0, 0.049, -0.0665, GL);
    b.slab([[-0.063, 0.078], [-0.25, 0.076], [-0.258, 0.07], [-0.258, 0.05], [-0.25, 0.036], [-0.063, 0.03]], 0.021, GL, BM); barrel(b, 0.0095, -0.262, -0.24, 0.062, G); // heavy barrel with a full lug
    if (hi) for (let i = 0; i < 5; i++) b.box(0.021 + PROUD * 2, 0.0055, 0.02, 0, 0.0675, -0.092 - i * 0.032, DARK); b.box(0.011, 0.006, 0.185, 0, 0.079, -0.158, GD); post(b, -0.243, 0.081, 0.0945, RED, false); notch(b, 0.012, 0.077, 0.0945, GD, 0.019);
    b.slab([[-0.016, 0.014], [0.03, 0.034], [0.035, 0.018], [0.03, -0.012], [0.042, -0.05], [0.062, -0.088], [0.058, -0.103], [0.022, -0.106], [0.01, -0.09], [0.004, -0.055], [-0.008, -0.02]], 0.034, WD, WOOD); if (hi) for (let i = 0; i < 7; i++) b.box(0.034 + PROUD * 2, 0.002, 0.014, 0, -0.036 - i * CUT * 1.45, 0.0185 + i * 0.0038, WK, -0.35); screws(b, 0.017, [[0.013, -0.014]], BR);
    guard(b, GL, -0.063, 0.002, 0.014, -0.027, 0.023); b.slab([[0.02, 0.052], [0.034, 0.05], [0.043, 0.078], [0.052, 0.082], [0.05, 0.087], [0.036, 0.084]], 0.008, GD); if (hi) b.box(0.004, 0.012, 0.012, -0.0115, 0.05, 0.012, ST); screws(b, 0.0105, [[0.022, 0.036], [-0.066, 0.045]]);
    // cylinder, built around its own axis
    const R = 0.0205; a.turn([[R - 0.003, -0.0262], [R, -0.0232], [R, 0.0235], [R - 0.001, 0.0262]], G, 0, 0, N).drum(0.004, 0.0535, 0, 0, 0, ST, 'z', a.n(8)); for (let i = 0; i < 6; i++) { const t = i / 6 * 6.2832, X = Math.sin(t), Y = Math.cos(t); if (hi) a.drum(0.0048, 0.002, X * 0.0126, Y * 0.0126, -0.0257, BORE, 'z', 8).drum(0.0052, 0.002, X * 0.0126, Y * 0.0126, 0.0257, BR, 'z', 8); const u = t + Math.PI / 6; a.put(Math.sin(u) * (R - 0.0018), Math.cos(u) * (R - 0.0018), -0.009, 0, 0, -u, () => { a.box(0.0075, 0.0034 + PROUD * 2, 0.029, 0, 0, 0, GD); }); }
  },
  wasp({ b, a, m, hi, ext }) {
    b.slab([[-0.145, 0.022], [-0.145, 0.074], [-0.135, 0.08], [0.085, 0.08], [0.092, 0.072], [0.092, 0.03], [0.08, 0.02], [-0.13, 0.016]], 0.044, G, BM); lines(b, 0.022, -0.025, 0.2, 0.041, 2, 0.008, GD); grip(b, PO, 0.113, 0.033, 0.024, 0.1); guard(b, G, -0.076, -0.001, 0.018, -0.028, 0.017);
    barrel(b, 0.0095, -0.215, -0.14, 0.05, G); collar(b, 0.0155, -0.168, -0.14, 0.05, GL); if (hi) for (let i = 0; i < 12; i++) { const t = (i + 0.5) / 12 * 6.2832; b.put(Math.sin(t) * 0.0145, 0.05 + Math.cos(t) * 0.0145, -0.156, 0, 0, -t, () => { b.box(0.0024, 0.0024, 0.016, 0, 0, 0, GD); }); } port(b, 0.022, 0.058, -0.02, 0.016, 0.048); bolt(a, 0.022, 0.058, -0.02, 0.016, 0.048);
    b.slab([[-0.152, 0.024], [-0.152, 0.013], [-0.146, 0.01], [-0.088, 0.01], [-0.084, 0.024]], 0.034, PO, BM); if (hi) for (let i = 0; i < 5; i++) b.box(0.034 + PROUD * 2, 0.006, 0.0022, 0, 0.0165, -0.142 + i * 0.0118, GD); screws(b, 0.022, [[0.07, 0.034], [-0.13, 0.03], [0.0, 0.028]]);
    rail(b, 0.082, -0.03, 0.062, 0.076, 0.021); post(b, -0.13, 0.08, 0.102); peep(b, 0.075, 0.08, 0.102);
    // wire stock
    const w = (p: V3[]) => { for (let i = 0; i < p.length - 1; i++) b.rod(p[i] as any, p[i + 1] as any, 0.0036, ST, hi ? 8 : 4).ball(0.0036, 0.0036, 0.0036, ...p[i + 1], ST, hi ? 8 : 4); }; b.two((s: number) => { w([[s * 0.018, 0.04, 0.07], [s * 0.018, 0.038, 0.215], [s * 0.016, 0.045, 0.262], [s * 0.012, 0.062, 0.29], [s * 0.01, -0.028, 0.3]]); b.box(0.01, 0.014, 0.016, s * 0.0185, 0.04, 0.093, GD); }); w([[-0.012, 0.062, 0.29], [0.012, 0.062, 0.29]]); w([[-0.01, -0.028, 0.3], [0.01, -0.028, 0.3]]); b.slab([[0.289, 0.048], [0.301, 0.047], [0.306, -0.012], [0.294, -0.013]], 0.031, RUB, BT);
    a.box(0.012, 0.006, 0.026, 0, 0.0815, -0.06, ST).drum(0.007, 0.012, 0, 0.089, -0.06, GD, 'y', a.n(N));
    well(b, WELL.wasp, G, 0.018); magazine(m, WELL.wasp, GL, ext ? 0.13 : 0.06, GD, ext ? 7 : 3);
  },
  hornet({ b, a, m, hi, ext }) {
    b.turn([[0.0175, -0.17], [0.019, -0.1685], [0.019, 0.0735], [0.0175, 0.075]], G, 0, 0.068, N); b.box(0.034, 0.034, 0.235, 0, 0.055, -0.045, G).box(0.012, 0.012, 0.2, 0, 0.087, -0.05, GD); // receiver
    b.slab([[-0.076, 0.044], [0.07, 0.045], [0.074, 0.024], [0.04, 0.008], [-0.02, 0.004], [-0.076, 0.012]], 0.031, PO, BM); grip(b, PO, 0.1, 0.031, 0.014, 0.36); guard(b, PO, -0.074, 0.002, 0.01, -0.03, 0.015); b.slab([[-0.146, 0.044], [-0.074, 0.044], [-0.076, 0.012], [-0.09, 0.012], [-0.14, 0.018]], 0.03, G, BM);
    b.slab([[-0.155, 0.092], [-0.292, 0.086], [-0.3, 0.078], [-0.3, 0.052], [-0.288, 0.034], [-0.2, 0.029], [-0.155, 0.036]], 0.042, PO, BP); if (hi) for (let i = 0; i < 6; i++) b.box(0.042 + PROUD * 2, 0.022, 0.0035, 0, 0.054, -0.19 - i * 0.017, GD); barrel(b, 0.0085, -0.36, -0.29, 0.066, G); collar(b, 0.0135, -0.306, -0.29, 0.066, G); collar(b, 0.0112, -0.352, -0.338, 0.066, GL);
    b.drum(0.0105, 0.18, 0, 0.0895, -0.225, G, 'z', b.n(N)); // cocking tube
    if (!bare) { b.slab([[-0.276, 0.082], [-0.302, 0.082], [-0.296, 0.106], [-0.282, 0.106]], 0.012, GD); b.tube(0.0135, 0.0108, -0.293, -0.285, 0, 0.117, GD, N); b.box(0.0024, 0.014, 0.004, 0, 0.11, -0.289, GD); if (hi) b.box(0.0017, 0.0017, 0.001, 0, 0.1158, -0.2868, DOT); } // hooded post
    b.drum(0.0135, 0.018, 0, 0.092, 0.045, GD, 'y', b.n(N)); peep(b, 0.045, 0.1, 0.117, GD, 0.0048); port(b, 0.0185, 0.07, -0.05, 0.014, 0.05); bolt(a, 0.0185, 0.07, -0.05, 0.014, 0.05); screws(b, 0.0155, [[-0.035, 0.03], [0.055, 0.034], [-0.004, 0.022]]);
    b.two((s: number) => { b.rod([s * 0.0165, 0.07, 0.04], [s * 0.0165, 0.066, 0.268], 0.0045, GL, hi ? 8 : 4); }); b.slab([[0.068, 0.092], [0.094, 0.09], [0.094, 0.04], [0.068, 0.038]], 0.042, PO, BM); b.slab([[0.255, 0.092], [0.283, 0.088], [0.29, 0.06], [0.288, -0.025], [0.272, -0.034], [0.262, -0.02], [0.262, 0.05]], 0.038, RUB, BP); // sliding stock
    a.rod([0.0, 0.0895, -0.19], [-0.036, 0.0895, -0.19], 0.0045, ST, a.n(8)).drum(0.0063, 0.014, -0.034, 0.0895, -0.19, GD, 'x', a.n(8));
    well(b, WELL.hornet, G, 0.03); magazine(m, WELL.hornet, GL, ext ? 0.21 : 0.145);
  },
  marsh({ b, a, hi }) {
    b.slab([[-0.14, 0.03], [-0.14, 0.076], [-0.12, 0.083], [0.02, 0.083], [0.05, 0.062], [0.05, 0.022], [0.03, 0.01], [-0.11, 0.006]], 0.037, GL, BM); port(b, 0.0185, 0.062, -0.06, 0.018, 0.064); guard(b, GD, -0.072, 0.02, 0.01, -0.032, 0.022);
    // walnut stock with a half pistol grip
    b.slab([[0.03, 0.062], [0.075, 0.052], [0.13, 0.056], [0.32, 0.036], [0.318, -0.09], [0.3, -0.096], [0.14, -0.038], [0.085, -0.046], [0.056, -0.072], [0.03, -0.066], [0.012, -0.028], [0.0, 0.006], [0.02, 0.018]], 0.036, WD, WOOD).slab([[0.314, 0.038], [0.33, 0.034], [0.328, -0.09], [0.312, -0.094]], 0.036, RUB, BM); if (hi) for (let i = 0; i < 7; i++) b.box(0.036 + PROUD * 2, 0.002, 0.021, 0, -0.012 - i * CUT * 1.3, 0.034 + i * 0.0022, WK, -0.25);
    barrel(b, 0.0125, -0.64, -0.13, 0.066, G); b.box(0.009, 0.006, 0.5, 0, 0.0795, -0.38, GD); b.drum(0.0125, 0.43, 0, 0.034, -0.345, GL, 'z', b.n(N)); collar(b, 0.0142, -0.572, -0.545, 0.034, G); b.slab([[-0.545, 0.081], [-0.565, 0.081], [-0.565, 0.02], [-0.545, 0.02]], 0.014, G, BT); collar(b, 0.0142, -0.15, -0.13, 0.034, G); collar(b, 0.0142, -0.15, -0.13, 0.066, G);
    b.box(0.0045, 0.0105, 0.007, 0, 0.0845, -0.628, GD).ball(0.003, 0.003, 0.003, 0, 0.0905, -0.628, BR, hi ? 8 : 5); notch(b, -0.02, 0.08, 0.093, GD, 0.019);
    well(b, { z: -0.0975, y: 0.0045, d: 0.036, w: 0.02, tilt: 0 }, GL, 0.02, 0.003); b.box(0.006, 0.022, 0.1, -0.02, 0.046, -0.065, GD); for (let i = 0; i < 4; i++) b.drum(0.0098, 0.042, -0.0295, 0.052, -0.101 + i * 0.024, RED, 'y', hi ? N : 5).drum(0.0104, 0.011, -0.0295, 0.0295, -0.101 + i * 0.024, BR, 'y', hi ? N : 5); screws(b, 0.0185, [[-0.01, 0.03], [0.012, 0.034], [-0.125, 0.024]]);
    ribbed(a, WL, 0.0235, -0.415, -0.245, 0.034); a.two((s: number) => { a.box(0.003, 0.006, 0.14, s * 0.0132, 0.034, -0.19, GD); }); bolt(a, 0.0185, 0.062, -0.06, 0.018, 0.064);
  },
  drake({ b, a, m, hi, ext }) {
    b.slab([[-0.3, 0.03], [-0.3, 0.092], [-0.285, 0.1], [0.05, 0.1], [0.06, 0.092], [0.06, 0.028], [0.04, 0.014], [-0.06, 0.01], [-0.28, 0.022]], 0.056, G, BM); b.slab([[0.045, 0.096], [0.27, 0.09], [0.298, 0.084], [0.3, -0.04], [0.27, -0.045], [0.2, 0.0], [0.045, 0.03]], 0.046, PO, BP).slab([[0.294, 0.084], [0.31, 0.081], [0.31, -0.036], [0.294, -0.042]], 0.045, RUB, BM);
    grip(b, PO, 0.105, 0.034, 0.018, 0.3); guard(b, G, -0.078, 0.001, 0.014, -0.029, 0.015); b.slab([[-0.172, 0.034], [-0.079, 0.034], [-0.083, -0.012], [-0.167, -0.012]], 0.05, G, BM);
    b.slab([[-0.29, 0.092], [-0.34, 0.088], [-0.346, 0.08], [-0.346, 0.05], [-0.336, 0.036], [-0.29, 0.032]], 0.05, GD, BM); barrel(b, 0.0145, -0.44, -0.33, 0.07, G); muzzle(b, 0.07, -0.47, 0.062, 0.0185, 0); if (hi) for (let i = 0; i < 4; i++) b.box(0.0375, 0.012, 0.004, 0, 0.07, -0.459 + i * 0.011, BORE);
    b.slab([[-0.33, 0.034], [-0.19, 0.03], [-0.19, 0.004], [-0.33, 0.01]], 0.045, PO, BP); if (hi) for (let i = 0; i < 6; i++) b.box(0.045 + PROUD * 2, 0.012, 0.0035, 0, 0.0195, -0.305 + i * 0.017, GD); rail(b, 0.112, -0.2, 0.034, 0.096); b.box(0.026, 0.02, 0.024, 0, 0.106, 0.045, GD).box(0.026, 0.02, 0.024, 0, 0.106, -0.28, GD); post(b, -0.28, 0.116, 0.143); peep(b, 0.05, 0.116, 0.143, GD, 0.0058);
    lines(b, 0.028, -0.15, 0.23, 0.084, 1, 0.01, GD); if (hi) b.two((s: number) => { for (let i = 0; i < 5; i++) b.box(0.003, 0.022, 0.009, s * (0.0265 + PROUD), 0.056, -0.275 + i * 0.02, DARK, 0.4); }); lines(b, 0.023, 0.18, 0.14, 0.06, 3, 0.012, GD); port(b, 0.028, 0.066, -0.05, 0.018, 0.058); bolt(a, 0.028, 0.066, -0.05, 0.018, 0.058); screws(b, 0.028, [[0.03, 0.035], [-0.03, 0.03], [-0.165, 0.045]]);
    a.box(0.012, 0.016, 0.03, 0, 0.114, -0.15, ST).box(0.032, 0.008, 0.013, 0, 0.12, -0.158, GD); well(b, WELL.drake, G, 0.03, 0.008, 0.026);
    const o = WELL.drake, R = ext ? 0.072 : 0.06, y = o.y - 0.009 - R; m.turn([[R - 0.006, -0.031], [R, -0.025], [R, 0.025], [R - 0.006, 0.031]], GL, 0, y, 18, 'x', o.z).drum(R * 0.36, 0.068, 0, y, o.z, GD, 'x', m.n(N)); m.slab([[o.z - o.d / 2, o.y + o.up], [o.z + o.d / 2, o.y + o.up], [o.z + o.d / 2, y + R * 0.6], [o.z - o.d / 2, y + R * 0.6]], o.w, GL, { bevel: 0.003 }); if (hi) for (let i = 0; i < 10; i++) { const t = i / 10 * 6.2832; m.put(0, y, o.z, t, 0, 0, () => { m.box(0.062 + PROUD * 2, R * 0.42, 0.004, 0, R * 0.64, 0, GD); }); }
  },
  falcon({ b, a, m, hi, ext }) {
    b.slab([[-0.155, 0.04], [-0.155, 0.083], [0.05, 0.083], [0.062, 0.076], [0.062, 0.044], [0.056, 0.04]], 0.031, G, BM); b.slab([[-0.124, 0.05], [0.06, 0.05], [0.066, 0.03], [0.045, 0.01], [-0.055, 0.008], [-0.064, -0.02], [-0.123, -0.015]], 0.027, GL, BM); // upper and lower
    grip(b, PO, 0.1, 0.03, 0.014, 0.36); guard(b, G, -0.0605, 0.002, 0.01, -0.031, 0.015); b.drum(0.0145, 0.19, 0, 0.062, 0.145, G, 'z', b.n(N)); collar(b, 0.0165, 0.056, 0.07, 0.062, GD); b.slab([[0.12, 0.084], [0.29, 0.082], [0.3, 0.07], [0.3, -0.04], [0.285, -0.044], [0.255, 0.012], [0.16, 0.036], [0.12, 0.04]], 0.034, PO, BP).slab([[0.294, 0.074], [0.31, 0.072], [0.31, -0.036], [0.294, -0.042]], 0.033, RUB, BM); lines(b, 0.017, 0.215, 0.09, 0.066, 3, 0.009, GD);
    ribbed(b, PO, 0.026, -0.372, -0.16, 0.062); collar(b, 0.0275, -0.17, -0.143, 0.062); collar(b, 0.0245, -0.382, -0.362, 0.062); // steel ring at both ends, the rear one inside the receiver
    barrel(b, 0.0085, -0.52, -0.36, 0.062, G); muzzle(b, 0.062, -0.545, 0.045, 0.0115);
    b.slab([[-0.374, 0.084], [-0.41, 0.084], [-0.41, 0.046], [-0.374, 0.046]], 0.022, G, BT); { const t = bare ? 0.094 : 0.118; b.slab([[-0.378, 0.08], [-0.41, 0.08], [-0.4, t], [-0.388, t]], 0.013, G, BT); } post(b, -0.394, 0.114, 0.137);
    b.slab([[-0.145, 0.08], [0.044, 0.08], [0.05, 0.104], [-0.151, 0.104]], 0.013, G, BT); if (hi) for (let i = 0; i < 4; i++) b.box(0.013 + PROUD * 2, 0.008, 0.03, 0, 0.0925, -0.112 + i * 0.042, DARK); rail(b, 0.111, -0.151, 0.05, 0.1); peep(b, 0.025, 0.112, 0.137); // raised sight base
    port(b, 0.0155, 0.063, -0.055, 0.015, 0.05); bolt(a, 0.0155, 0.063, -0.055, 0.015, 0.05); if (hi) b.box(0.003, 0.008, 0.028, -0.0126, 0.032, -0.02, GD).drum(0.0055, 0.012, 0.014, 0.068, -0.006, GD, 'z', N); screws(b, 0.0135, [[-0.105, 0.036], [0.05, 0.036], [-0.036, 0.026]]); swivel(b, 0.0375, -0.345);
    a.slab([[0.058, 0.0735], [0.074, 0.0735], [0.074, 0.083], [0.058, 0.0855]], 0.034, GD, BT).box(0.012, 0.008, 0.05, 0, 0.0805, 0.04, GD);
    well(b, WELL.falcon, GL); magazine(m, WELL.falcon, GL, ext ? 0.2 : 0.13);
  },
  sable({ b, a, m, hi, ext }) {
    b.slab([[-0.195, 0.028], [-0.195, 0.064], [0.06, 0.066], [0.07, 0.056], [0.066, 0.02], [0.04, 0.01], [-0.18, 0.012]], 0.032, G, BM); // receiver, with its ribbed cover
    const cover = (z: number, h: number, g: number) => [[-0.0155 - g, 0.06, z], [-0.0155 - g, h - 0.009, z], [-0.008 - g, h + g, z], [0.008 + g, h + g, z], [0.0155 + g, h - 0.009, z], [0.0155 + g, 0.06, z]]; b.skin([cover(-0.16, 0.087, 0), cover(0.05, 0.087, 0), cover(0.062, 0.073, 0)], () => GL, { wrap: true }); if (hi) for (let i = 0; i < 7; i++) b.skin([cover(-0.13 + i * 0.026, 0.087, PROUD), cover(-0.125 + i * 0.026, 0.087, PROUD)], () => G, { wrap: true });
    grip(b, WD, 0.1, 0.03, 0.014, 0.36, WOOD); guard(b, G, -0.083, 0.002, 0.01, -0.03, 0.018); b.slab([[0.056, 0.06], [0.1, 0.052], [0.3, 0.03], [0.305, -0.085], [0.29, -0.09], [0.1, 0.004], [0.056, 0.016]], 0.034, WD, WOOD).slab([[0.297, 0.033], [0.312, 0.03], [0.317, -0.086], [0.3, -0.091]], 0.034, GD, BM);
    b.slab([[-0.188, 0.064], [-0.2, 0.066], [-0.345, 0.062], [-0.352, 0.05], [-0.345, 0.024], [-0.27, 0.014], [-0.2, 0.018], [-0.188, 0.024]], 0.04, WD, WOOD).slab([[-0.192, 0.055], [-0.192, 0.088], [-0.33, 0.086], [-0.338, 0.078], [-0.338, 0.055]], 0.03, WD, WOOD); if (hi) for (let i = 0; i < 6; i++) b.box(0.04 + PROUD * 2, 0.012, 0.0035, 0, 0.04, -0.315 + i * 0.017, WK); // wooden furniture
    b.slab([[-0.206, 0.05], [-0.206, 0.09], [-0.2, 0.093], [-0.152, 0.093], [-0.146, 0.088], [-0.146, 0.05]], 0.03, G, BT); collar(b, 0.0125, -0.362, -0.335, 0.055); barrel(b, 0.0085, -0.578, -0.335, 0.055, G); b.drum(0.0075, 0.13, 0, 0.08, -0.38, G, 'z', b.n(N)); b.slab([[-0.425, 0.044], [-0.455, 0.044], [-0.45, 0.09], [-0.43, 0.09]], 0.018, G, BT); b.rod([0, 0.036, -0.33], [0, 0.036, -0.545], 0.0032, ST, hi ? 8 : 4);
    muzzle(b, 0.055, -0.6, 0.045, 0.0125); b.slab([[-0.505, 0.031], [-0.545, 0.031], [-0.545, 0.05], [-0.535, 0.09], [-0.515, 0.09], [-0.505, 0.05]], 0.018, G, BT); post(b, -0.525, 0.086, 0.105); // front sight
    notch(b, -0.165, 0.09, 0.105, GD, 0.019); port(b, 0.016, 0.054, -0.075, 0.013, 0.066); bolt(a, 0.016, 0.054, -0.075, 0.013, 0.066); if (hi) b.slab([[0.0, 0.048], [0.03, 0.048], [-0.06, 0.03], [-0.08, 0.03], [-0.08, 0.038]], 0.003, GL, { x: 0.0165 }); screws(b, 0.016, [[-0.17, 0.024], [0.05, 0.028], [-0.02, 0.022]]);
    crank(a, 0.0155, 0.055, -0.062); well(b, WELL.sable, G, 0.018, 0.0035); magazine(m, WELL.sable, GL, ext ? 0.26 : 0.19);
  },
  heron({ b, a, m, hi, ext }) {
    b.slab([[-0.155, 0.04], [-0.155, 0.083], [0.05, 0.083], [0.062, 0.076], [0.062, 0.044], [0.056, 0.04]], 0.031, TD, BM); b.slab([[-0.124, 0.05], [0.06, 0.05], [0.066, 0.03], [0.045, 0.01], [-0.055, 0.008], [-0.064, -0.02], [-0.123, -0.015]], 0.027, TN, BM);
    grip(b, PO, 0.1, 0.03, 0.014, 0.3); guard(b, G, -0.0605, 0.001, 0.01, -0.031, 0.015);
    // square stock with a cheek piece
    b.slab([[0.052, 0.076], [0.12, 0.075], [0.31, 0.075], [0.315, 0.062], [0.315, -0.05], [0.3, -0.055], [0.24, -0.04], [0.12, 0.03], [0.052, 0.042]], 0.034, TN, BP).slab([[0.13, 0.068], [0.25, 0.068], [0.244, 0.09], [0.136, 0.09]], 0.032, PO, BP).slab([[0.309, 0.068], [0.326, 0.066], [0.326, -0.046], [0.309, -0.053]], 0.034, RUB, BM); if (hi) { b.slab([[0.2, 0.028], [0.295, 0.022], [0.295, -0.03], [0.25, -0.022]], 0.034 + PROUD * 2, TD, { bevel: 0.0005 }); b.two((s: number) => { b.drum(0.007, 0.006, s * 0.0165, 0.052, 0.19, GD, 'x', N); }); }
    vented(b, TN, 0.0245, -0.505, -0.16, 0.062, hi ? 9 : 4); collar(b, 0.026, -0.17, -0.143, 0.062); collar(b, 0.0235, -0.514, -0.495, 0.062); // long ventilated handguard between two steel rings
    barrel(b, 0.0095, -0.697, -0.495, 0.062, G); collar(b, 0.0125, -0.6, -0.575, 0.062); muzzle(b, 0.062, -0.72, 0.045, 0.0125); rail(b, 0.095, -0.5, 0.05, 0.08); post(b, -0.485, 0.096, 0.127); peep(b, 0.02, 0.096, 0.127);
    port(b, 0.0155, 0.063, -0.055, 0.015, 0.05); bolt(a, 0.0155, 0.063, -0.055, 0.015, 0.05); if (hi) b.box(0.003, 0.008, 0.028, -0.0126, 0.032, -0.02, GD); screws(b, 0.0135, [[-0.105, 0.036], [0.05, 0.036], [-0.036, 0.026]]); swivel(b, 0.0385, -0.47);
    a.slab([[0.058, 0.0735], [0.074, 0.0735], [0.074, 0.083], [0.058, 0.0855]], 0.034, GD, BT).box(0.012, 0.008, 0.05, 0, 0.0805, 0.04, GD);
    well(b, WELL.heron, TN); magazine(m, WELL.heron, GL, ext ? 0.16 : 0.09, GD, ext ? 5 : 3);
  },
  osprey({ b, a, m, hi, ext }) {
    // one long walnut stock from butt to handguard
    b.slab([[-0.42, 0.05], [-0.42, 0.018], [-0.34, 0.008], [-0.16, 0.004], [-0.09, 0.0], [-0.012, 0.004], [0.004, -0.022], [0.02, -0.055], [0.04, -0.07], [0.07, -0.06], [0.11, -0.03], [0.3, -0.1], [0.32, -0.1], [0.325, 0.02], [0.13, 0.036], [0.08, 0.026], [0.045, 0.046], [0.0, 0.05]], 0.036, WD, WOOD).slab([[0.317, 0.023], [0.333, 0.02], [0.329, -0.101], [0.312, -0.104]], 0.036, GD, BM);
    if (hi) for (let i = 0; i < 7; i++) b.box(0.036 + PROUD * 2, 0.002, 0.021, 0, -0.012 - i * CUT * 1.2, 0.027 + i * 0.0025, WK, -0.25); b.slab([[-0.18, 0.04], [-0.18, 0.076], [-0.1, 0.082], [-0.02, 0.082], [0.03, 0.062], [0.034, 0.04]], 0.032, GL, BM); guard(b, GD, -0.079, 0.016, 0.006, -0.036, 0.022);
    b.slab([[-0.172, 0.04], [-0.172, 0.07], [-0.42, 0.065], [-0.42, 0.04]], 0.031, WD, WOOD); if (hi) for (let i = 0; i < 6; i++) b.box(0.036 + PROUD * 2, 0.012, 0.0035, 0, 0.028, -0.37 + i * 0.017, WK); b.slab([[-0.412, 0.068], [-0.432, 0.068], [-0.432, 0.014], [-0.412, 0.014]], 0.038, G, BM);
    barrel(b, 0.009, -0.747, -0.41, 0.05, G); b.drum(0.0085, 0.15, 0, 0.03, -0.49, GL, 'z', b.n(N)); b.slab([[-0.538, 0.062], [-0.566, 0.062], [-0.566, 0.018], [-0.538, 0.018]], 0.021, G, BM); muzzle(b, 0.05, -0.77, 0.055, 0.0115); b.slab([[-0.662, 0.038], [-0.698, 0.038], [-0.69, 0.078], [-0.67, 0.078]], 0.0215, G, BT); post(b, -0.68, 0.076, 0.096);
    b.slab([[-0.02, 0.076], [0.02, 0.06], [0.016, 0.083], [-0.005, 0.087]], 0.026, GD, BT); peep(b, 0, 0.083, 0.096, GD, 0.0052); port(b, 0.016, 0.066, -0.09, 0.013, 0.07); bolt(a, 0.016, 0.066, -0.09, 0.013, 0.07); screws(b, 0.016, [[-0.16, 0.058], [-0.02, 0.058]]); swivel(b, 0.012, -0.38);
    crank(a, 0.0155, 0.055, -0.1); a.box(0.004, 0.01, 0.07, 0.0165, 0.053, -0.1, ST);
    well(b, WELL.osprey, GL); magazine(m, WELL.osprey, GL, ext ? 0.155 : 0.09, GD, ext ? 5 : 3);
  },
  goshawk({ b, a, m, hi, ext }) {
    // green thumbhole stock: two outlines joined behind the grip
    b.slab([[-0.4, 0.054], [-0.4, 0.026], [-0.38, 0.014], [-0.18, 0.008], [-0.09, 0.0], [-0.085, 0.004], [-0.012, 0.008], [0.004, -0.02], [0.018, -0.075], [0.028, -0.09], [0.056, -0.086], [0.064, -0.07], [0.05, -0.02], [0.052, 0.012], [0.064, 0.03], [0.09, 0.034], [0.115, 0.052], [0.05, 0.062], [0.0, 0.058]], 0.042, OL, BP);
    b.slab([[0.058, 0.027], [0.1, 0.03], [0.135, 0.0], [0.13, -0.036], [0.105, -0.058], [0.054, -0.066], [0.044, -0.088], [0.1, -0.09], [0.16, -0.075], [0.3, -0.1], [0.325, -0.1], [0.328, 0.04], [0.3, 0.056], [0.1, 0.056]], 0.0418, OL, BP).slab([[0.13, 0.045], [0.27, 0.045], [0.262, 0.078], [0.14, 0.078]], 0.034, OD, BP).slab([[0.319, 0.044], [0.345, 0.039], [0.345, -0.096], [0.317, -0.102]], 0.042, RUB, BM);
    if (hi) { for (let i = 0; i < 6; i++) b.box(0.042 + PROUD * 2, 0.012, 0.0035, 0, 0.034, -0.34 + i * 0.017, OD); for (let i = 0; i < 7; i++) b.box(0.042 + PROUD * 2, 0.002, 0.021, 0, -0.026 - i * CUT * 1.2, 0.03 + i * 0.002, OD, -0.2); b.two((s: number) => { b.drum(0.007, 0.006, s * 0.019, 0.044, 0.2, GD, 'x', N); }); } screws(b, 0.021, [[-0.16, 0.03], [-0.02, 0.03], [0.27, -0.05]]);
    b.turn([[0.016, -0.182], [0.0175, -0.1805], [0.0175, 0.03], [0.014, 0.045]], G, 0, 0.066, N); rail(b, 0.09, -0.17, 0.03, 0.078); guard(b, GD, -0.08, 0.016, 0.008, -0.034, 0.016); b.turn([[0.0105, -0.76], [0.0125, -0.48], [0.015, -0.172]], GL, 0, 0.066, N); if (hi) for (let i = 0; i < 6; i++) { const t = (i + 0.5) / 6 * 6.2832, q = 0.0122; b.put(Math.sin(t) * q, 0.066 + Math.cos(t) * q, -0.42, 0, 0, -t, () => { b.box(0.0036, 0.003, 0.2, 0, 0, 0, GD, 0.008); }); }
    b.slab([[-0.735, 0.052], [-0.79, 0.052], [-0.79, 0.08], [-0.735, 0.08]], 0.03, GD, BM); b.drum(0.006, 0.002, 0, 0.066, -0.7898, BORE, 'z', b.n(N)); if (hi) for (let i = 0; i < 3; i++) b.box(0.03 + PROUD * 2, 0.014, 0.008, 0, 0.066, -0.776 + i * 0.0145, BORE);
    b.slab([[-0.696, 0.06], [-0.734, 0.06], [-0.724, 0.092], [-0.706, 0.092]], 0.013, GD, BT); post(b, -0.715, 0.09, 0.114, GD, false); notch(b, -0.11, 0.088, 0.114, GD, 0.019); port(b, 0.0172, 0.07, -0.085, 0.015, 0.07); bolt(a, 0.0172, 0.07, -0.085, 0.015, 0.07);
    b.slab([[-0.37, 0.03], [-0.402, 0.03], [-0.402, 0.004], [-0.37, 0.002]], 0.04, GD, BM); b.two((s: number) => { b.rod([s * 0.014, 0.009, -0.385], [s * 0.0165, 0.004, -0.2], 0.0045, GD, hi ? 8 : 4).box(0.012, 0.014, 0.018, s * 0.0165, 0.006, -0.2, RUB); }); // folded bipod
    a.drum(0.0085, 0.13, 0, 0.068, 0.0, ST, 'z', a.n(N)).turn([[0.0125, 0.04], [0.0135, 0.066], [0.009, 0.078]], GD, 0, 0.066, N).rod([0.006, 0.066, 0.026], [0.05, 0.042, 0.026], 0.005, ST, a.n(8)).ball(0.0115, 0.0115, 0.0115, 0.06, 0.037, 0.026, GD, hi ? N : 6);
    well(b, WELL.goshawk, OD); magazine(m, WELL.goshawk, GL, ext ? 0.095 : 0.044, GD, ext ? 4 : 2);
  },
  condor({ b, a, m, hi, ext }) {
    b.slab([[-0.34, 0.045], [-0.34, 0.095], [-0.33, 0.104], [0.06, 0.104], [0.09, 0.09], [0.32, 0.082], [0.33, 0.07], [0.33, 0.03], [0.1, 0.03], [0.07, 0.02], [-0.22, 0.02], [-0.33, 0.036]], 0.05, TN, BM); b.slab([[-0.24, 0.034], [0.06, 0.034], [0.05, 0.008], [-0.08, 0.004], [-0.122, -0.018], [-0.222, -0.013]], 0.044, TD, BM);
    b.slab([[0.318, 0.09], [0.352, 0.086], [0.362, 0.07], [0.362, -0.05], [0.335, -0.055], [0.318, -0.02]], 0.05, RUB, BP).slab([[0.12, 0.076], [0.27, 0.076], [0.262, 0.1], [0.13, 0.104]], 0.04, PO, BP); grip(b, PO, 0.112, 0.034, 0.018, 0.3); guard(b, GD, -0.084, 0.001, 0.012, -0.033, 0.016);
    b.slab([[0.245, 0.04], [0.295, 0.04], [0.29, 0.012], [0.25, 0.012]], 0.036, TD, BM).drum(0.0095, 0.075, 0, -0.015, 0.27, GL, 'y', b.n(N)).drum(0.0125, 0.012, 0, 0.007, 0.27, GD, 'y', b.n(N)).drum(0.016, 0.012, 0, -0.055, 0.27, RUB, 'y', b.n(N)); // rear foot in its socket
    vented(b, TN, 0.03, -0.465, -0.345, 0.075, 2, 8); collar(b, 0.0315, -0.358, -0.325, 0.075); collar(b, 0.0275, -0.475, -0.455, 0.075); b.turn([[0.0135, -0.92], [0.0155, -0.62], [0.018, -0.455]], G, 0, 0.075, N); if (hi) for (let i = 0; i < 6; i++) { const t = (i + 0.5) / 6 * 6.2832; b.put(Math.sin(t) * 0.0148, 0.075 + Math.cos(t) * 0.0148, -0.68, 0, 0, -t, () => { b.box(0.0045, 0.003, 0.32, 0, 0, 0, GD, 0.0085); }); }
    // arrow-shaped brake, the mark of the big one
    b.slab([[-0.888, 0.055], [-0.888, 0.095], [-1.0, 0.092], [-1.0, 0.058]], 0.036, GD, BM); b.two((s: number) => { for (let i = 0; i < 2; i++) b.put(s * 0.024, 0.075, -0.915 - i * 0.048, 0, s * 0.45, 0, () => { b.box(0.036, 0.042, 0.01, 0, 0, 0, G); }); }); b.drum(0.0085, 0.002, 0, 0.075, -0.9998, BORE, 'z', b.n(N));
    rail(b, 0.115, -0.3, 0.05, 0.1); b.box(0.026, 0.012, 0.024, 0, 0.104, -0.322, GD); post(b, -0.32, 0.109, 0.143); peep(b, 0.03, 0.115, 0.143, GD, 0.0058);
    b.slab([[-0.3, 0.05], [-0.352, 0.05], [-0.348, 0.014], [-0.31, 0.014]], 0.044, GD, BM); b.two((s: number) => { b.rod([s * 0.017, 0.024, -0.325], [s * 0.026, 0.012, -0.55], 0.0075, GL, hi ? N : 5).rod([s * 0.0255, 0.0125, -0.54], [s * 0.028, 0.008, -0.63], 0.005, ST, hi ? 8 : 4).box(0.016, 0.02, 0.022, s * 0.0285, 0.007, -0.635, RUB); if (hi) for (let i = 0; i < 4; i++) b.box(0.003, 0.014, 0.024, s * (0.0235 + PROUD), 0.062, -0.29 + i * 0.03, TD, 0.35); }); // bipod, folded forwards
    port(b, 0.025, 0.078, -0.13, 0.019, 0.09); bolt(a, 0.025, 0.078, -0.13, 0.019, 0.09); screws(b, 0.022, [[-0.2, 0.012], [-0.04, 0.018], [0.03, 0.02]]); crank(a, 0.0245, 0.066, -0.1, 0.026, 0.0055);
    well(b, WELL.condor, TD, 0.018, 0.005, 0.0235); magazine(m, WELL.condor, GL, ext ? 0.15 : 0.088, GD, ext ? 5 : 3);
  },
};
/** where the moving part of the revolver turns */
export const CYLINDER: V3 = [0, 0.0465, -0.036];

// ---- things to fit. Origin where they meet the weapon
/** height of the sight line over the rail, and how far behind the sight the eye sits */
export const SIGHT_LINE: Partial<Record<AttachmentId, { y: number; relief: number }>> = { reddot: { y: 0.034, relief: 0.2 }, scope2: { y: 0.036, relief: 0.13 }, scope4: { y: 0.04, relief: 0.16 }, scope8: { y: 0.044, relief: 0.18 } };
/** how much a muzzle device adds to the barrel */
export const MUZZLE_LEN: Partial<Record<AttachmentId, number>> = { suppressor: 0.165, compensator: 0.055 };
/** telescope in two rings on a base. Glass at both ends closes the tube */
function scope(k: Shape, y: number, len: number, obj: number, eye: number, r: number) {
  const h = len / 2; k.turn([[obj - 0.003, -h + 0.012], [obj - 0.003, -h], [obj - 0.001, -h], [obj, -h + 0.001], [obj, -h + len * 0.2], [r, -h + len * 0.32], [r, h - len * 0.3], [eye, h - len * 0.2], [eye, h - 0.001], [eye - 0.001, h], [eye - 0.003, h], [eye - 0.003, h - 0.01]], GD, 0, y, 16); k.drum(obj - 0.0028, 0.002, 0, y, -h + 0.0115, '#4f8fae', 'z', k.n(16)).drum(eye - 0.0028, 0.002, 0, y, h - 0.0095, '#33505a', 'z', k.n(16));
  k.drum(0.0085, 0.012, 0, y + r + 0.005, 0.004, G, 'y', k.n(N)).drum(0.0085, 0.012, r + 0.005, y, 0.004, G, 'x', k.n(N)); k.box(0.02, 0.009, len * 0.4 + 0.012, 0, 0.003, len * 0.01, G); for (const z of [-len * 0.14, len * 0.16]) { collar(k, r + 0.0035, z - 0.006, z + 0.006, y); k.slab([[z - 0.006, -0.0015], [z + 0.006, -0.0015], [z + 0.006, y - r + 0.002], [z - 0.006, y - r + 0.002]], 0.022, G, BT); k.box(0.028, 0.005, 0.009, 0, 0.004, z, GL); } collar(k, eye + 0.0015, h - len * 0.15, h - len * 0.05, y);
}
const FIT: Record<AttachmentId, (k: Shape) => void> = {
  reddot(k) { const y = 0.034; k.slab([[-0.02, -0.0015], [0.024, -0.0015], [0.026, 0.007], [0.018, 0.0125], [-0.018, 0.0125], [-0.022, 0.006]], 0.03, GD, BM).box(0.034, 0.008, 0.016, 0, 0.003, 0.004, G); const w = 0.0165, t = 0.0034; k.two((s: number) => { k.box(t, 0.042, 0.013, s * w, y - 0.0055, -0.012, GD).box(0.006, 0.01, 0.013, s * 0.0145, 0.0095, -0.012, GD); }); k.box(w * 2 + t, t, 0.013, 0, y + 0.0148, -0.012, GD).drum(0.005, 0.005, 0.0165, 0.007, 0.012, ST, 'x', k.n(N)); },
  scope2(k) { const y = 0.036; k.slab([[-0.034, -0.0015], [0.034, -0.0015], [0.034, 0.012], [0.026, 0.0195], [-0.026, 0.0195], [-0.034, 0.012]], 0.022, G, BM).box(0.028, 0.005, 0.03, 0, 0.004, 0, GL); k.turn([[0.0148, 0.034], [0.0148, -0.036], [0.0195, -0.036], [0.0205, -0.035], [0.0205, -0.022], [0.018, -0.016], [0.018, 0.02], [0.02, 0.025], [0.02, 0.033], [0.019, 0.034], [0.0148, 0.034]], GD, 0, y, 16).drum(0.006, 0.01, 0, y + 0.0215, 0, G, 'y', k.n(N)).drum(0.006, 0.01, 0.0215, y, 0, G, 'x', k.n(N)); },
  scope4(k) { scope(k, 0.04, 0.17, 0.021, 0.018, 0.0128); }, scope8(k) { scope(k, 0.044, 0.29, 0.027, 0.02, 0.0145); },
  suppressor(k) { k.turn([[0.0055, -0.151], [0.0055, -0.165], [0.0165, -0.165], [0.018, -0.1635], ...(k.hi ? [-0.146, -0.128, 0.0].flatMap(z => [[0.018, z - 0.003], [0.0165, z - 0.002], [0.0165, z + 0.002], [0.018, z + 0.003]] as P2[]) : []), [0.018, 0.018], [0.014, 0.022]], GD, 0, 0, 16).drum(0.0057, 0.002, 0, 0, -0.1515, BORE, 'z', k.n(N)); },
  compensator(k) { k.turn([[0.0055, -0.041], [0.0055, -0.055], [0.014, -0.055], [0.0155, -0.0535], [0.0155, 0.009], [0.0135, 0.012]], GL, 0, 0, 16).drum(0.0057, 0.002, 0, 0, -0.0415, BORE, 'z', k.n(N)); for (let i = 0; i < 3; i++) k.box(0.0312, 0.011, 0.007, 0, 0.002, -0.044 + i * 0.014, DARK); },
  extmag(k) { magazine(k, { z: 0, y: 0.09, d: 0.056, w: 0.024, tilt: 0.05, bend: 0.22, up: 0.02 }, GL, 0.18); },
  grip(k) { k.slab([[-0.025, 0.004], [0.025, 0.004], [0.025, -0.009], [-0.025, -0.009]], 0.024, G, BT); k.slab([[-0.018, -0.004], [0.02, -0.004], [0.015, -0.03], [0.017, -0.075], [0.012, -0.084], [-0.012, -0.084], [-0.016, -0.075], [-0.013, -0.03]], 0.028, PO, BP); if (k.hi) for (let i = 0; i < 6; i++) k.box(0.028 + PROUD * 2, 0.002, 0.014, 0, -0.031 - i * CUT * 1.45, 0.001, GD); },
};

export interface WeaponGeo { body: THREE.BufferGeometry; act: THREE.BufferGeometry; mag: THREE.BufferGeometry | null; magExt: THREE.BufferGeometry | null }
const cache = new Map<string, WeaponGeo>(), fits = new Map<string, THREE.BufferGeometry>();
/** the separate pieces of a weapon, for first person. optic: a sight is fitted, so the iron sights are left out */
export function weaponParts(id: WeaponId, hi = true, optic = false): WeaponGeo {
  const key = id + hi + optic; let g = cache.get(key); if (g) return g; bare = optic; const p = { b: new Shape(hi), a: new Shape(hi), m: new Shape(hi), hi, ext: false }; BUILD[id](p); const q = { b: new Shape(hi), a: new Shape(hi), m: new Shape(hi), hi, ext: true }; if (p.m.l.length) BUILD[id](q);
  bare = false; cache.set(key, g = { body: p.b.finish(), act: p.a.finish(), mag: p.m.l.length ? p.m.finish() : null, magExt: q.m.l.length ? q.m.finish() : null }); return g;
}
/** one simple piece, magazine and all */
export function weaponPlain(id: WeaponId, ext = false): THREE.BufferGeometry {
  const p = { b: new Shape(false), a: new Shape(false), m: new Shape(false), hi: false, ext }; BUILD[id](p); const l = [...p.b.l, ...p.m.l]; for (const g of p.a.l) { if (id === 'bulldog') g.translate(...(CYLINDER as [number, number, number])); l.push(g); } return finish(l);
}

/** From further away than about 14 m: the same outline, size and colours from a few blocks. What is thinner there than a pixel (trigger, guard, screws, slots) is left out. ext: with the long magazine */
const FAR: Record<WeaponId, (k: Shape, ext: boolean) => void> = (() => {
  /** a block from z0 to z1 and y0 to y1 */
  const R = (k: Shape, z0: number, z1: number, y0: number, y1: number, w: number, c: string, x = 0) => k.box(w, y1 - y0, z1 - z0, x, (y0 + y1) / 2, (z0 + z1) / 2, c), S = (k: Shape, w: number, c: string, p: P2[]) => k.slab(p, w, c, c === WD ? WOOD : {});
  const hold = (k: Shape, c: string, len: number, w: number, rake: number) => S(k, w, c, [[-0.019, 0.016], [0.029, 0.016], [0.033 + len * rake, -len], [-0.006 + len * rake, -len - 0.005]]), aim = (k: Shape, w: number, z: number, y0: number, y: number) => { if (!bare) S(k, w, GD, [[z + 0.009, y0 - 0.004], [z - 0.009, y0 - 0.004], [z, y + 0.006]]); };
  const mag = (k: Shape, o: Well, len: number, n = 1) => magazine(k, o, GL, len + 0.006, '', 0, n);
  return {
    kestrel(k, e) { R(k, -0.139, 0.04, 0.03, 0.058, 0.0272, GL); R(k, -0.128, 0.044, 0.008, 0.032, 0.025, G); hold(k, PO, 0.103, 0.029, 0.3); aim(k, 0.018, 0.03, 0.057, 0.0655); mag(k, WELL.kestrel, e ? 0.05 : 0.008); },
    bulldog(k) { R(k, -0.262, -0.063, 0.035, 0.08, 0.021, GL); R(k, -0.068, 0.032, 0.01, 0.0785, 0.021, GL); k.drum(0.0212, 0.05, 0, CYLINDER[1], CYLINDER[2], G, 'z', 6); S(k, 0.034, WD, [[-0.016, 0.014], [0.03, 0.034], [0.031, -0.012], [0.061, -0.09], [0.022, -0.106], [0.002, -0.05]]); aim(k, 0.012, -0.243, 0.08, 0.089); aim(k, 0.019, 0.012, 0.077, 0.088); },
    wasp(k, e) { R(k, -0.145, 0.092, 0.01, 0.081, 0.044, G); R(k, -0.215, -0.14, 0.038, 0.062, 0.024, G); R(k, -0.152, -0.086, 0.004, 0.024, 0.034, PO); hold(k, PO, 0.113, 0.033, 0.1); S(k, 0.036, ST, [[0.085, 0.045], [0.292, 0.066], [0.292, 0.058], [0.085, 0.037]]); R(k, 0.288, 0.305, -0.028, 0.064, 0.028, RUB); aim(k, 0.023, -0.13, 0.08, 0.102); aim(k, 0.0265, 0.075, 0.08, 0.102); mag(k, WELL.wasp, e ? 0.13 : 0.06); },
    hornet(k, e) { S(k, 0.036, G, [[-0.165, 0.088], [0.075, 0.09], [0.075, 0.01], [-0.146, 0.01]]); S(k, 0.042, PO, [[-0.155, 0.094], [-0.3, 0.09], [-0.296, 0.034], [-0.155, 0.03]]); R(k, -0.36, -0.29, 0.056, 0.076, 0.02, G); hold(k, PO, 0.1, 0.031, 0.36); R(k, 0.07, 0.268, 0.062, 0.073, 0.036, GL); S(k, 0.038, RUB, [[0.258, 0.092], [0.285, 0.087], [0.289, -0.03], [0.264, -0.032]]); aim(k, 0.024, -0.289, 0.086, 0.12); aim(k, 0.0265, 0.045, 0.09, 0.117); mag(k, WELL.hornet, e ? 0.21 : 0.145, 2); },
    marsh(k) { S(k, 0.037, GL, [[-0.14, 0.078], [0.025, 0.083], [0.05, 0.06], [0.04, 0.01], [-0.14, 0.008]]); S(k, 0.036, WD, [[0.0, 0.03], [0.04, 0.06], [0.322, 0.036], [0.322, -0.093], [0.13, -0.04], [0.056, -0.07], [0.012, -0.03]]); S(k, 0.037, RUB, [[0.314, 0.038], [0.33, 0.034], [0.328, -0.09], [0.312, -0.095]]); R(k, -0.64, -0.13, 0.054, 0.083, 0.023, G); R(k, -0.565, -0.13, 0.022, 0.046, 0.023, GL); R(k, -0.415, -0.245, 0.0125, 0.0555, 0.044, WL); R(k, -0.111, -0.019, 0.026, 0.073, 0.019, RED, -0.027); aim(k, 0.019, -0.02, 0.08, 0.087); },
    drake(k, e) { R(k, -0.3, 0.06, 0.016, 0.1, 0.056, G); S(k, 0.046, PO, [[0.045, 0.096], [0.302, 0.083], [0.302, -0.042], [0.2, 0.0], [0.045, 0.03]]); S(k, 0.047, RUB, [[0.294, 0.086], [0.311, 0.082], [0.311, -0.038], [0.294, -0.044]]); hold(k, PO, 0.105, 0.034, 0.3); R(k, -0.17, -0.081, -0.075, 0.034, 0.045, G); S(k, 0.048, PO, [[-0.29, 0.092], [-0.346, 0.084], [-0.338, 0.008], [-0.19, 0.004], [-0.19, 0.034], [-0.29, 0.036]]); R(k, -0.47, -0.34, 0.054, 0.086, 0.033, GD); aim(k, 0.023, -0.28, 0.1, 0.143); aim(k, 0.0265, 0.05, 0.1, 0.143); const o = WELL.drake, r = e ? 0.072 : 0.06; k.drum(r * 1.04, 0.062, 0, o.y - 0.009 - r, o.z, GL, 'x', 7); },
    falcon(k, e) { R(k, -0.155, 0.13, 0.044, 0.083, 0.03, G); S(k, 0.027, GL, [[-0.124, 0.05], [0.06, 0.05], [0.045, 0.008], [-0.125, -0.026]]); hold(k, PO, 0.1, 0.03, 0.36); S(k, 0.034, PO, [[0.12, 0.084], [0.302, 0.073], [0.302, -0.04], [0.275, -0.036], [0.12, 0.04]]); S(k, 0.035, RUB, [[0.294, 0.076], [0.31, 0.073], [0.31, -0.038], [0.294, -0.043]]); R(k, -0.382, -0.15, 0.0385, 0.0855, 0.047, PO); R(k, -0.545, -0.38, 0.0515, 0.0725, 0.021, G); R(k, -0.151, 0.05, 0.08, 0.111, 0.018, GD); aim(k, 0.018, -0.394, 0.074, 0.137); aim(k, 0.0265, 0.025, 0.111, 0.137); mag(k, WELL.falcon, e ? 0.2 : 0.13); },
    sable(k, e) { S(k, 0.032, G, [[-0.195, 0.088], [0.062, 0.085], [0.062, 0.014], [-0.19, 0.012]]); hold(k, WD, 0.1, 0.03, 0.36); S(k, 0.034, WD, [[0.056, 0.06], [0.306, 0.03], [0.308, -0.088], [0.29, -0.088], [0.1, 0.002], [0.056, 0.016]]); S(k, 0.035, GD, [[0.297, 0.034], [0.312, 0.03], [0.317, -0.086], [0.3, -0.091]]); S(k, 0.038, WD, [[-0.19, 0.088], [-0.34, 0.084], [-0.35, 0.026], [-0.19, 0.016]]); R(k, -0.6, -0.335, 0.045, 0.065, 0.021, G); R(k, -0.45, -0.335, 0.0725, 0.0875, 0.016, G); S(k, 0.018, G, [[-0.503, 0.046], [-0.547, 0.046], [-0.525, 0.11]]); aim(k, 0.019, -0.165, 0.09, 0.1); mag(k, WELL.sable, e ? 0.26 : 0.19, 2); },
    heron(k, e) { R(k, -0.155, 0.06, 0.044, 0.083, 0.031, TD); S(k, 0.027, TN, [[-0.124, 0.05], [0.06, 0.05], [0.045, 0.008], [-0.125, -0.026]]); hold(k, PO, 0.1, 0.03, 0.3); S(k, 0.034, TN, [[0.052, 0.076], [0.318, 0.069], [0.318, -0.049], [0.24, -0.04], [0.052, 0.042]]); S(k, 0.035, RUB, [[0.309, 0.072], [0.326, 0.069], [0.326, -0.048], [0.309, -0.053]]); R(k, -0.5, 0.05, 0.08, 0.095, 0.019, GD); R(k, -0.51, -0.15, 0.04, 0.084, 0.044, TN); R(k, -0.49, -0.18, 0.055, 0.068, 0.0455, DARK); R(k, -0.72, -0.5, 0.0515, 0.0725, 0.021, G); aim(k, 0.023, -0.485, 0.083, 0.127); aim(k, 0.0265, 0.02, 0.083, 0.127); mag(k, WELL.heron, e ? 0.16 : 0.09); },
    osprey(k, e) { S(k, 0.036, WD, [[-0.42, 0.064], [-0.42, 0.016], [-0.09, 0.0], [-0.005, 0.0], [0.04, -0.07], [0.11, -0.03], [0.323, -0.1], [0.323, 0.02], [0.08, 0.028], [0.03, 0.05]]); S(k, 0.037, GD, [[0.317, 0.024], [0.333, 0.02], [0.329, -0.101], [0.312, -0.104]]); S(k, 0.031, GL, [[-0.18, 0.04], [-0.18, 0.077], [-0.02, 0.082], [0.032, 0.06], [0.032, 0.04]]); R(k, -0.77, -0.41, 0.0405, 0.0595, 0.02, G); R(k, -0.566, -0.41, 0.0215, 0.042, 0.018, GL); R(k, -0.432, -0.412, 0.0145, 0.068, 0.038, G); aim(k, 0.02, -0.68, 0.055, 0.098); aim(k, 0.026, 0.0, 0.08, 0.096); mag(k, WELL.osprey, e ? 0.155 : 0.09); },
    goshawk(k, e) { S(k, 0.042, OL, [[-0.4, 0.054], [-0.4, 0.022], [-0.012, 0.004], [0.02, -0.084], [0.06, -0.08], [0.05, 0.058]]); S(k, 0.0416, OL, [[0.045, 0.056], [0.332, 0.044], [0.332, -0.099], [0.05, -0.088], [0.052, -0.066], [0.13, -0.045], [0.132, 0.0], [0.1, 0.03], [0.045, 0.026]]); S(k, 0.0425, RUB, [[0.319, 0.048], [0.345, 0.042], [0.345, -0.098], [0.317, -0.103]]); R(k, -0.79, -0.17, 0.054, 0.078, 0.025, GL); R(k, -0.182, 0.045, 0.05, 0.09, 0.032, G); R(k, -0.402, -0.192, -0.001, 0.016, 0.04, GD); R(k, 0.018, 0.034, 0.034, 0.05, 0.05, GD, 0.045); aim(k, 0.013, -0.715, 0.076, 0.112); aim(k, 0.019, -0.11, 0.088, 0.107); mag(k, WELL.goshawk, e ? 0.095 : 0.044); },
    condor(k, e) { S(k, 0.05, TN, [[-0.34, 0.102], [0.06, 0.104], [0.33, 0.08], [0.33, 0.03], [-0.22, 0.02], [-0.34, 0.04]]); S(k, 0.044, TD, [[-0.24, 0.034], [0.06, 0.034], [0.05, 0.004], [-0.222, -0.015]]); hold(k, PO, 0.112, 0.034, 0.3); R(k, 0.318, 0.362, -0.053, 0.088, 0.05, RUB); R(k, -0.475, -0.33, 0.048, 0.102, 0.054, TN); R(k, -0.9, -0.465, 0.06, 0.09, 0.031, G); R(k, -1.0, -0.888, 0.055, 0.095, 0.05, GD); S(k, 0.066, GL, [[-0.31, 0.024], [-0.31, 0.04], [-0.645, 0.015], [-0.645, -0.001]]); R(k, -0.3, 0.05, 0.1, 0.115, 0.019, GD); aim(k, 0.023, -0.32, 0.1, 0.143); aim(k, 0.0265, 0.03, 0.103, 0.143); mag(k, WELL.condor, e ? 0.15 : 0.088); },
  };
})();
export function weaponFar(id: WeaponId, ext = false): THREE.BufferGeometry { const k = new Shape(false); FAR[id](k, ext); return k.finish(); }
/** attachments from the same distance on */
const FIT_FAR: Record<AttachmentId, (k: Shape) => void> = (() => {
  const tube = (k: Shape, y: number, st: P2[], c = GD, n = 6) => lean(k, st.map(([r, z]) => Array.from({ length: n }, (_, j) => { const t = (j + 0.5) / n * Math.PI * 2; return [Math.sin(t) * r, y + Math.cos(t) * r, z]; })), () => c, false);
  const scope = (k: Shape, y: number, len: number, obj: number, eye: number, r: number) => { const h = len / 2; tube(k, y, [[obj, -h], [obj, -h + len * 0.2], [r, -h + len * 0.32], [r, h - len * 0.3], [eye, h - len * 0.2], [eye, h]], GD, 5); k.slab([[-len * 0.2, -0.0015], [len * 0.22, -0.0015], [len * 0.19, y - r + 0.004], [-len * 0.17, y - r + 0.004]], 0.02, G); };
  return {
    reddot(k) { k.box(0.032, 0.014, 0.046, 0, 0.0055, 0.002, GD); for (const s of [-1, 1]) k.box(0.0034, 0.041, 0.013, s * 0.0165, 0.029, -0.012, GD); k.box(0.0364, 0.0034, 0.013, 0, 0.0488, -0.012, GD); },
    scope2(k) { tube(k, 0.036, [[0.0205, -0.036], [0.0205, -0.022], [0.0185, -0.016], [0.0195, 0.034]]); k.box(0.024, 0.021, 0.068, 0, 0.009, 0, G); }, scope4(k) { scope(k, 0.04, 0.17, 0.0215, 0.0185, 0.0135); }, scope8(k) { scope(k, 0.044, 0.29, 0.0275, 0.0205, 0.0155); },
    suppressor(k) { tube(k, 0, [[0.0184, -0.165], [0.0184, 0.02]], GD, 7); }, compensator(k) { tube(k, 0, [[0.0159, -0.055], [0.0159, 0.012]], GL, 7); k.box(0.0325, 0.011, 0.03, 0, 0.002, -0.03, DARK); },
    extmag(k) { magazine(k, { z: 0, y: 0.09, d: 0.056, w: 0.024, tilt: 0.05, bend: 0.22, up: 0.02 }, GL, 0.186, '', 0, 2); }, grip(k) { k.box(0.024, 0.013, 0.05, 0, -0.0025, 0, G).slab([[-0.018, -0.004], [0.02, -0.004], [0.017, -0.082], [-0.016, -0.082]], 0.028, PO); },
  };
})();
export function attachmentFar(id: AttachmentId): THREE.BufferGeometry { const k = new Shape(false); FIT_FAR[id](k); return k.finish(); }
export function attachmentGeo(id: AttachmentId, hi = true): THREE.BufferGeometry { const key = id + hi; let g = fits.get(key); if (!g) { const k = new Shape(hi); FIT[id](k); fits.set(key, g = k.finish()); } return g; }
/** where an attachment goes on a weapon */
export function mountOf(id: WeaponId, a: AttachmentId): V3 { const s = WEAPON_SHAPE[id]; return a === 'suppressor' || a === 'compensator' ? s.muzzle : a === 'grip' ? [0, s.under[0], s.under[1]] : a === 'extmag' ? s.mag : [0, s.rail[0], s.rail[1]]; }
/** height of the line of sight and z of the eye, with what is fitted */
export function sightLine(w: WeaponInst, out: { y: number; eye: number }) { const s = WEAPON_SHAPE[w.id], a = w.attach.sight, l = a && SIGHT_LINE[a]; if (l) { out.y = s.rail[0] + l.y; out.eye = s.rail[1] + l.relief; } else { out.y = s.sight.y; out.eye = s.sight.z + s.sight.relief; } return out; }
/** z of the end of the barrel, with what is fitted */
export const muzzleZ = (w: WeaponInst) => WEAPON_SHAPE[w.id].muzzle[2] - (w.attach.muzzle ? MUZZLE_LEN[w.attach.muzzle] ?? 0 : 0);
export const ALL_WEAPONS = WEAPONS;
