// The AC-130: outside, cargo bay, ramp and propellers. Metres. Origin in the middle of the cargo floor under the wing: the floor is y = 0, -z is forwards, x is right.
import * as THREE from 'three';
import { Shape, SKIP, type P2, type V3 } from './shapes.ts';

const HI = '#8d937f', BODY = '#7c826e', LOW = '#9a9f8e', DK = '#565b50', PANEL = '#6d7361', INK = '#2b2b2a', STEEL = '#7f7d76', GLASS = '#3b5a63', GLASS2 = '#53767f', LINER = '#bfc2ab', LINER2 = '#adb19a', RIB = '#858b76', FLOOR = '#77756a', FLOOR2 = '#8d8a7c', WEB = '#a5442a', WEB2 = '#8a3622', ORANGE = '#cf5a2c', PALE = '#d8cfb4';
export const PLANE = {
  /** hinge of the ramp and of the door above it, with how far each turns: the ramp goes down, the door folds up into the tail */ ramp: [0, 0, 5.5] as V3, rampTurn: 0.44, door: [0, 2.05, 11] as V3, doorTurn: 0.55,
  props: [[-10.1, 3.2, -5.55], [-4.9, 3.2, -5.75], [4.9, 3.2, -5.75], [10.1, 3.2, -5.55]] as V3[], prop: 2.05,
  /** first row of seats, distance between people, height of the hips, distance from the middle */ seatZ: -8.5, seatGap: 0.54, seatY: 0.45, seatX: 1.3,
  /** jump lights */ lamps: [-5.9, -2.66, 0.58, 3.82], lights: [[-1.52, 2.05, 4.9], [1.52, 2.05, 4.9]] as V3[],
  tipL: [-20.05, 3.67, -0.3] as V3, tipR: [20.05, 3.67, -0.3] as V3, tail: [0, 2.6, 15.6] as V3, fin: [0, 10.75, 14.1] as V3, belly: [0, -1.0, 1] as V3,
};

const N = 24, lin = (a: number, b: number, t: number) => a + (b - a) * t;
/** hull: z, top, bottom, half width */
const HULL: readonly (readonly number[])[] = [[-14.7, 0.62, 0.28, 0.17], [-14.45, 0.98, -0.02, 0.5], [-13.9, 1.3, -0.3, 0.86], [-13.1, 1.62, -0.52, 1.24], [-12.4, 2.25, -0.68, 1.55], [-11.5, 3.02, -0.8, 1.84], [-10.5, 3.32, -0.88, 2.04], [-9.4, 3.4, -0.9, 2.15], [5.5, 3.4, -0.9, 2.15], [11, 3.3, 1.6, 1.72], [13.4, 3.18, 2.18, 0.98], [15.4, 3.02, 2.55, 0.3]];
const at = (z: number) => { let i = 0; while (i < HULL.length - 2 && HULL[i + 1][0] < z) i++; const a = HULL[i], b = HULL[i + 1], t = Math.min(1, Math.max(0, (z - a[0]) / (b[0] - a[0]))); return [lin(a[1], b[1], t), lin(a[2], b[2], t), lin(a[3], b[3], t)]; };
/** round section, first point at the bottom */
const ring = (z: number, thin = 0): number[][] => { const [top, bot, w] = at(z), cy = (top + bot) / 2, h = (top - bot) / 2; return Array.from({ length: N }, (_, j) => { const u = j / N * Math.PI * 2; return [Math.sin(u) * (w - thin), cy - Math.cos(u) * (h - thin), z]; }); };
const LOWER = 3; // faces on each side of the keel that the ramp takes away
const inRamp = (j: number) => j < LOWER || j >= N - LOWER;

function wing(k: Shape) {
  const foil = (x: number, le: number, c: number, y: number, t: number): number[][] => ([[0, 0], [0.04, 0.42], [0.14, 0.86], [0.32, 1], [0.6, 0.72], [0.98, 0.1], [1, -0.02], [0.6, -0.42], [0.3, -0.56], [0.08, -0.4]] as const).map(([u, v]) => [x, y + v * t, le + u * c]);
  const st = [[-20, -1.05, 2.3, 3.5, 0.16], [-19.6, -1.3, 2.6, 3.48, 0.2], [-12, -1.95, 3.7, 3.35, 0.32], [-5.5, -2.35, 4.75, 3.25, 0.42], [0, -2.4, 4.85, 3.22, 0.44]], all = [...st, ...st.slice(0, -1).reverse().map(([x, ...r]) => [-x, ...r])];
  k.skin(all.map(([x, a, c, y, t]) => foil(x, a, c, y, t)), (i, j) => j === 0 || j === 9 ? DK : j < 5 ? (j === 4 ? PANEL : BODY) : LOW, { wrap: true, flip: true });
  k.slab([[-3.3, 3.1], [-2.5, 3.62], [-0.6, 3.78], [2.2, 3.6], [3.7, 3.2], [3.7, 3.0], [-3.3, 3.0]], 2.3, HI, { bevel: 0.16 }); // where the wing sits on the hull
  for (const s of [-1, 1]) { for (const [x0, x1, z0, z1, y] of [[1.6, 9.9, 2.42, 1.7, 3.28], [10.4, 19.2, 1.66, 1.1, 3.38]]) k.skin([[[s * x0, y - 0.1, z0 - 0.1], [s * x0, y + 0.02, z0 - 0.1], [s * x0, y - 0.05, z0 + 0.34], [s * x0, y - 0.09, z0 + 0.34]], [[s * x1, y, z1 - 0.1], [s * x1, y + 0.1, z1 - 0.1], [s * x1, y + 0.05, z1 + 0.26], [s * x1, y + 0.01, z1 + 0.26]]], () => PANEL, { wrap: true, flip: s > 0 });
    k.put(s * 7.5, 2.5, -0.4, 0, 0, 0, () => { k.turn([[0.02, -3.2], [0.24, -2.9], [0.45, -2.1], [0.52, -0.9], [0.52, 0.9], [0.4, 2], [0.14, 2.9], [0.02, 3.05]], LOW, 0, 0, 12); k.slab([[-1.1, 0.4], [1.2, 0.4], [1.5, 0.95], [-1.3, 0.95]], 0.16, BODY); }); }
}
function engines(k: Shape) {
  for (const [x, y, z] of PLANE.props) { const e = -1.0 - z, r = (q: number, w: number, a: number, b: number) => Array.from({ length: 12 }, (_, j) => { const u = (j + 0.5) / 12 * Math.PI * 2; return [x + Math.sin(u) * w, y + (Math.cos(u) > 0 ? Math.cos(u) * a : Math.cos(u) * b), z + q]; });
    k.skin([r(0.2, 0.36, 0.36, 0.4), r(0.34, 0.5, 0.48, 0.66), r(1.1, 0.58, 0.54, 0.78), r(2.6, 0.6, 0.52, 0.74), r(e, 0.52, 0.42, 0.5), r(e + 1.6, 0.26, 0.3, 0.16)], (i, j) => i === 0 ? DK : i === 4 ? PANEL : j === 5 || j === 6 ? PANEL : BODY, { wrap: true });
    k.slab([[z + 0.16, y - 0.72], [z + 0.3, y - 0.36], [z + 0.9, y - 0.3], [z + 0.9, y - 0.86]], 0.62, DK, { x, bevel: 0.05 }); k.slab([[z + 0.13, y - 0.64], [z + 0.2, y - 0.44], [z + 0.3, y - 0.44], [z + 0.3, y - 0.64]], 0.42, INK, { x, bevel: 0.01 }); // chin intake
    k.put(x, y - 0.34, z + e + 0.9, -0.12, 0, 0, () => { k.turn([[0.2, -0.3], [0.25, -0.2], [0.25, 0.8], [0.23, 0.86], [0.17, 0.86], [0.17, 0.72]] as P2[], STEEL, 0, 0, 10).drum(0.172, 0.01, 0, 0, 0.73, INK, 'z', 10); }); }
}
function tail(k: Shape) {
  const f = (y: number, a: number, b: number, w: number) => [[0, y, a], [w, y, lin(a, b, 0.25)], [w * 0.8, y, lin(a, b, 0.7)], [0.03, y, b], [-0.03, y, b], [-w * 0.8, y, lin(a, b, 0.7)], [-w, y, lin(a, b, 0.25)]];
  k.skin([f(2.6, 9.6, 15.4, 0.3), f(3.4, 10.4, 15.42, 0.26), f(4.6, 11.4, 15.4, 0.23), f(10.3, 12.9, 15.25, 0.13), f(10.7, 13.4, 15.15, 0.07)], (_i, j) => j === 2 || j === 3 || j === 4 ? PANEL : j === 0 || j === 6 ? DK : BODY, { wrap: true });
  k.slab([[6.4, 3.2], [10.8, 4.25], [11.8, 4.9], [11.8, 3.1], [6.4, 3.1]], 0.22, BODY, { bevel: 0.05 });
  const h = (x: number, a: number, b: number, w: number, y: number) => [[x, y, a], [x, y + w, lin(a, b, 0.28)], [x, y + 0.03, b], [x, y - 0.03, b], [x, y - w, lin(a, b, 0.28)]], st = [[-7.9, 13.5, 15.2, 0.06], [-7.6, 13.2, 15.25, 0.09], [0, 11.7, 15.35, 0.22]], all = [...st, ...st.slice(0, -1).reverse().map(([x, ...r]) => [-x, ...r])];
  k.skin(all.map(([x, a, b, w]) => h(x, a, b, w, 3.02)), (_i, j) => j === 0 || j === 4 ? BODY : PANEL, { wrap: true, flip: true });
  k.two((s: number) => { k.slab([[11.4, 1.8], [14.2, 2.3], [14.2, 1.9], [13.6, 1.35]], 0.08, PANEL, { x: s * 0.75, bevel: 0.02 }); }); // strakes under the tail
}
function guns(k: Shape) { // all on the left, as on the real one
  k.box(0.3, 1.0, 1.3, -2.06, 0.75, -7.6, DK).box(0.12, 0.72, 1.0, -2.2, 0.75, -7.6, INK); k.put(-2.1, 0.7, -7.6, 0, Math.PI / 2 - 0.12, 0, () => { k.drum(0.17, 0.5, 0, 0, -0.3, STEEL, 'z', 10); for (let i = 0; i < 5; i++) { const u = i / 5 * Math.PI * 2; k.drum(0.034, 1.5, Math.sin(u) * 0.085, Math.cos(u) * 0.085, -1.05, INK, 'z', 7); } k.drum(0.13, 0.07, 0, 0, -1.45, STEEL, 'z', 10); });
  k.box(0.3, 1.1, 1.2, -2.06, 0.8, 2.2, DK).box(0.12, 0.84, 0.94, -2.2, 0.8, 2.2, INK); k.put(-2.1, 0.75, 2.2, -0.05, Math.PI / 2, 0, () => { k.drum(0.13, 0.7, 0, 0, -0.4, STEEL, 'z', 10).drum(0.055, 2.3, 0, 0, -1.5, INK, 'z', 9).turn([[0.055, -2.95], [0.1, -2.95], [0.075, -2.45], [0.05, -2.4]], INK, 0, 0, 10); });
  k.box(0.34, 1.3, 1.6, -2.06, 0.75, 4.1, DK).box(0.12, 1.0, 1.3, -2.24, 0.75, 4.1, INK); k.put(-2.1, 0.65, 4.1, -0.05, Math.PI / 2, 0, () => { k.drum(0.24, 0.8, 0, 0, -0.35, STEEL, 'z', 12).drum(0.12, 2.6, 0, 0, -1.7, DK, 'z', 12).drum(0.15, 0.24, 0, 0, -2.95, INK, 'z', 12).drum(0.09, 0.02, 0, 0, -3.075, '#111111', 'z', 12); });
}
/** the big still piece: hull, wing, engines, tail, sponsons, guns, and the bay with its ribs, floor and benches */
export function planeBody() {
  const k = new Shape(true), rows = (l: number[], t = 0) => l.map(z => ring(z, t));
  // nose: radome, glazed cockpit
  k.skin(rows([-14.7, -14.45, -13.9, -13.1, -12.4, -11.95, -11.5, -10.5, -9.4]), (i, j) => { const u = Math.abs((j + 0.5) / N - 0.5) * 24; return i < 2 ? INK : i === 2 ? DK : (i === 4 || i === 5) && u < 7.2 ? (i === 5 && u < 1.2 ? BODY : (Math.floor(u) % 2 ? GLASS : GLASS2)) : i === 6 && u > 3.8 && u < 7 ? GLASS : Math.min(j + 0.5, N - j - 0.5) < 5 ? LOW : BODY; }, { wrap: true, flip: true });
  // the bay: outer skin and liner, open underneath behind the hinge
  const zs = [-9.45, -7, -4.5, -2, 0.5, 3, 5.5, 7.3, 9.1, 11.02]; k.sheet(rows(zs), rows(zs, 0.2), (i, j) => i >= 6 && inRamp(j) ? SKIP : Math.min(j + 0.5, N - j - 0.5) < 5 && i < 6 ? LOW : i % 2 ? BODY : '#757b69', { inside: (i, j) => (i + j) % 2 ? LINER : LINER2, rim: DK });
  k.skin(rows([10.95, 12.2, 13.4, 14.5, 15.4]), (i, j) => i > 2 ? PANEL : inRamp(j) ? LOW : BODY, { wrap: true, flip: true });
  for (let z = -8.6; z < 5.4; z += 1.08) { const w = 0.05; k.skin(Array.from({ length: 17 }, (_, i) => { const u = 0.95 + i / 16 * (Math.PI * 2 - 1.9), q = (r: number, d: number) => [Math.sin(u) * (r - 0.01), 1.25 - Math.cos(u) * r, z + d]; return [q(1.97, -w), q(1.85, -w), q(1.85, w), q(1.97, w)]; }), () => RIB, { wrap: true, flip: true }); }
  // floor with rails for cargo, benches of red webbing, cables, bulkhead with a door
  k.box(3.36, 0.16, 15.0, 0, -0.08, -1.95, FLOOR); for (const x of [-0.75, -0.25, 0.25, 0.75]) k.box(0.1, 0.02, 14.8, x, 0.005, -1.95, FLOOR2); for (let z = -8.4; z < 5.4; z += 1.2) k.box(1.9, 0.012, 0.05, 0, 0.004, z, INK); for (const x of [-0.98, 0.98]) k.box(0.07, 0.014, 14.8, x, 0.004, -1.95, ORANGE);
  k.two((s: number) => { k.box(0.46, 0.05, 13.7, s * 1.36, 0.345, -1.75, WEB).box(0.03, 0.04, 13.7, s * 1.13, 0.345, -1.75, STEEL).box(0.03, 0.04, 13.7, s * 1.585, 0.345, -1.75, STEEL); for (let i = 0; i < 9; i++) k.rod([s * 1.13, 0.35, -8.4 + i * 1.66], [s * 1.2, -0.02, -8.4 + i * 1.66], 0.022, STEEL, 5); k.box(0.03, 0.05, 13.7, s * 1.72, 1.5, -1.75, STEEL); for (let i = 0; i < 26; i++) k.put(s * 1.665, 0.93, -8.5 + i * 0.54, 0, 0, s * -0.12, () => { k.box(0.02, 1.2, 0.09, 0, 0, 0, i % 2 ? WEB : WEB2); }); k.box(0.02, 0.07, 13.7, s * 1.65, 0.8, -1.75, WEB2);
    k.rod([s * 0.75, 2.62, -9.35], [s * 0.75, 2.62, 5.4], 0.014, STEEL, 5); for (let z = -8.6; z < 5; z += 2.16) k.rod([s * 0.75, 2.61, z], [s * 0.8, 3.02, z], 0.016, STEEL, 4); k.box(0.2, 0.2, 14, s * 1.28, 2.62, -2, LINER2); });
  k.box(3.7, 0.12, 0.08, 0, 2.2, -9.36, RIB).box(0.8, 1.9, 0.08, 0.6, 0.95, -9.37, DK).box(0.7, 1.8, 0.1, 0.6, 0.95, -9.37, PANEL).box(0.05, 0.12, 0.06, 0.32, 0.95, -9.3, STEEL).box(1.1, 1.0, 0.24, -0.85, 1.1, -9.3, DK).box(0.9, 0.7, 0.03, -0.85, 1.15, -9.175, INK); for (let i = 0; i < 6; i++) k.box(0.08, 0.05, 0.02, -1.15 + (i % 3) * 0.3, 1.0 + Math.floor(i / 3) * 0.28, -9.155, i === 1 ? '#a5442a' : i === 4 ? '#dba034' : PALE);
  k.box(0.34, 0.1, 9, 0, 3.19, -2, DK); // carries the lamps
  for (const [x, y, z] of PLANE.lights) k.box(0.16, 0.44, 0.24, x * 1.06, y, z, INK);
  // outside: windows, doors, wheel bulges, sensors, aerials
  k.two((s: number) => { const g = (z: number, y0: number, y1: number, x: number) => [[s * 1.7, y0, z], [s * x, y0 + 0.12, z], [s * x, y1 - 0.45, z], [s * (x - 0.25), y1, z], [s * 1.7, y1 + 0.12, z]]; k.skin([g(-3.4, -0.72, 0.0, 1.98), g(-2.6, -1.0, 0.42, 2.62), g(3.4, -1.0, 0.42, 2.62), g(4.9, -0.7, 0.0, 1.95)], (i, j) => i === 1 && j === 0 ? DK : j < 1 ? LOW : BODY, { wrap: true, flip: s > 0 });
    for (const z of [-1.7, -0.2, 1.3]) k.box(0.9, 0.06, 1.2, s * 2.12, -0.98, z, INK); for (const z of [-6.2, -5.0]) k.box(0.07, 0.36, 0.3, s * 2.142, 1.42, z, GLASS).box(0.045, 0.46, 0.4, s * 2.142, 1.42, z, DK); });
  k.box(0.08, 1.5, 0.9, 2.1, 0.75, -8.4, PANEL); k.ball(0.46, 0.46, 0.46, -1.2, -0.72, -11.2, DK, 12).drum(0.2, 0.1, -1.34, -0.86, -11.6, GLASS, 'z', 12).ball(0.36, 0.36, 0.36, -1.98, -0.28, -5.6, DK, 11).box(0.3, 0.3, 0.6, -1.86, -0.2, -5.5, BODY);
  k.slab([[-8.6, 3.3], [-8.4, 3.75], [-6.6, 3.75], [-6.2, 3.3]], 0.6, BODY, { bevel: 0.12 }).slab([[4.6, 3.3], [4.9, 3.9], [5.2, 3.9], [5.5, 3.3]], 0.08, DK).slab([[-6, -0.8], [-5.8, -1.3], [-5.5, -1.3], [-5.3, -0.8]], 0.08, DK).rod([0, 3.7, -7.4], [0, 10.4, 13.6], 0.012, INK, 4).rod([1.1, 0.7, -13.2], [1.45, 0.5, -14.0], 0.03, STEEL, 5);
  k.put(0, 0.25, 0, 0, 0, 0, () => wing(k)); engines(k); tail(k); guns(k); return k.finish();
}
/** one leaf of the opening under the tail, between two stations, cut out of the hull itself. Relative to its hinge */
function leaf(z0: number, z1: number, y0: number, y1: number, hinge: V3, inner: string, step: boolean) {
  const k = new Shape(true), sec = (z: number, y: number) => { const r = ring(z), l = [...r.slice(N - LOWER), ...r.slice(0, LOWER + 1)].map(p => [p[0] * 0.985, p[1] + 0.012, z]), e = l[l.length - 1]; return [...l, [e[0], Math.max(y, e[1] + 0.02), z], [-e[0], Math.max(y, e[1] + 0.02), z]]; };
  const m = 4, s = Array.from({ length: m + 1 }, (_, i) => sec(lin(z0, z1, i / m), lin(y0, y1, i / m))), top = LOWER * 2 + 1; k.skin(s, (_i, j) => j < LOWER * 2 ? LOW : j === top ? inner : DK, { wrap: true, flip: true });
  const w = Math.abs(s[0][0][0]) * 1.8, Y = (t: number) => { const q = Math.min(m - 1, Math.floor(t * m)); return lin(s[q][top][1], s[q + 1][top][1], t * m - q); }, a = Math.atan2(Y(1) - Y(0), z1 - z0);
  for (let i = 1; i < 8; i++) k.box(w * 0.7, 0.03, 0.06, 0, Y(i / 8) + 0.006, lin(z0, z1, i / 8), step ? INK : DK, -a);
  const g = k.finish(); g.translate(-hinge[0], -hinge[1], -hinge[2]); return g;
}
export const planeRamp = () => leaf(5.52, 8.4, 0, 0.86, PLANE.ramp, FLOOR2, true);
export const planeDoor = () => leaf(8.42, 10.93, 0.9, 1.95, PLANE.door, LINER, false);
/** six curved blades and a spinner, turning about z */
export function propeller() {
  const k = new Shape(true); k.turn([[0.01, -0.62], [0.13, -0.52], [0.24, -0.3], [0.31, 0.0], [0.33, 0.28]], DK, 0, 0, 12);
  for (let i = 0; i < 6; i++) k.put(0, 0, 0, 0, 0, i / 6 * Math.PI * 2, () => { const s = (y: number, w: number, t: number, a: number, dx: number) => { const c = Math.cos(a), q = Math.sin(a); return ([[-w, 0], [0, t], [w, 0], [0, -t]] as const).map(([x, z]) => [dx + x * c - z * q, y, x * q + z * c]); }; k.skin([s(0.2, 0.09, 0.06, 1.0, 0), s(0.55, 0.15, 0.035, 0.85, 0.0), s(1.2, 0.2, 0.024, 0.6, -0.03), s(1.75, 0.18, 0.016, 0.45, -0.1), s(2.05, 0.09, 0.01, 0.4, -0.17)], i2 => i2 === 3 ? '#dba034' : INK, { wrap: true, flip: true }); }); return k.finish();
}
/** disc of a turning propeller */
export const propDisc = () => new THREE.RingGeometry(0.3, PLANE.prop, 36, 1);
