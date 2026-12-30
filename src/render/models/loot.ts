// Small models of everything that can lie on the ground, each standing or lying on y = 0 around its own middle, and the crates.
import * as THREE from 'three';
import { Shape, slot, type P2 } from './shapes.ts';
import { attachmentGeo, weaponPlain } from './weapons.ts';
import { pieceGeo } from './people.ts';
import { SLOT, SLOTS } from './units.ts';
import { AMMO, ATTACHMENTS, GEAR, HEALS, THROWABLES, WEAPONS, type ItemId } from '../../shared/items.ts';
import { PAL } from '../look/style.js';

const INK = '#2e2b2b', ST = '#9d988d', BR = '#c79a4a', W = '#f3e8d0', OL = '#66754b', OD = '#4c5839', RED = '#c8432e', LID = '#d8cdb0';
/** gear lying about has no unit yet: one plain colour per level */
const LEVEL: [string, string][] = [['#8f9f6d', '#66754b'], ['#c09a60', '#8c6c40'], ['#5a6670', '#363d44']];
function gearFill(l: number): string[] { const f = Array.from({ length: SLOTS + 1 }, () => LEVEL[l][0]); f[SLOT.gear] = f[SLOT.shell] = LEVEL[l][0]; f[SLOT.gearD] = f[SLOT.shellD] = LEVEL[l][1]; f[SLOT.trim] = l === 2 ? '#dba034' : LEVEL[l][1]; return f; }
/** moves a model so that it stands on the ground around its middle */
export function settle(g: THREE.BufferGeometry, y = 0) { g.computeBoundingBox(); const b = g.boundingBox!; g.translate(-(b.min.x + b.max.x) / 2, y - b.min.y, -(b.min.z + b.max.z) / 2); return g; }

function ammoBox(k: Shape, c: string, d: string, round: (x: number, z: number) => void) {
  k.box(0.2, 0.1, 0.13, 0, 0.05, 0, c).box(0.206, 0.022, 0.136, 0, 0.111, 0, d).box(0.207, 0.03, 0.07, 0, 0.055, 0, W).box(0.03, 0.014, 0.15, 0, 0.126, 0, INK).box(0.12, 0.014, 0.05, 0, 0.127, 0, d); for (const s of [-1, 1]) k.box(0.012, 0.05, 0.03, s * 0.103, 0.09, 0, ST); round(-0.055, 0.065); round(0, 0.065); round(0.052, 0.065);
}
const bullet = (k: Shape, r: number, h: number, tip: number, c = BR, t = '#b5713c') => (x: number, f: number) => { const z = f + r * 0.9; k.drum(r, h, x, h / 2, z, c, 'y', 8).drum(r, tip + 0.003, x, h + tip / 2 - 0.0015, z, t, 'y', 8, r * 0.25); };

const MAKE: Record<string, (k: Shape) => void> = {
  light: k => ammoBox(k, '#dba034', '#b57f22', bullet(k, 0.011, 0.04, 0.018)), medium: k => ammoBox(k, '#6f8f4f', '#4f6a38', bullet(k, 0.01, 0.062, 0.028)), heavy: k => ammoBox(k, '#4f7f8f', '#355c6a', bullet(k, 0.0125, 0.082, 0.036)),
  shell: k => ammoBox(k, '#c8432e', '#963020', (x, f) => { const z = f + 0.0135; k.drum(0.0155, 0.018, x, 0.009, z, BR, 'y', 9).drum(0.0148, 0.048, x, 0.042, z, '#d9573f', 'y', 9); }),
  bandage: k => { k.put(0, 0.055, 0, 0, 0.5, 0, () => { k.drum(0.055, 0.085, 0, 0, 0, W, 'x', 14).drum(0.03, 0.087, 0, 0, 0, '#d9c9a6', 'x', 12).drum(0.012, 0.089, 0, 0, 0, '#a8977a', 'x', 8).box(0.085, 0.006, 0.09, 0, -0.052, 0.05, W).box(0.026, 0.008, 0.026, 0, 0.0535, 0, RED); }); },
  medkit: k => { k.slab([[-0.11, 0], [0.11, 0], [0.115, 0.02], [0.115, 0.15], [0.1, 0.17], [-0.1, 0.17], [-0.115, 0.15], [-0.115, 0.02]], 0.32, RED, { bevel: 0.014 }).box(0.324, 0.014, 0.232, 0, 0.11, 0, '#93301f').box(0.13, 0.006, 0.042, 0, 0.1715, 0, W).box(0.042, 0.006, 0.13, 0, 0.1715, 0, W).box(0.042, 0.07, 0.005, 0, 0.055, 0.116, W).box(0.07, 0.024, 0.006, 0, 0.055, 0.116, W); for (const s of [-1, 1]) k.box(0.03, 0.04, 0.012, s * 0.1, 0.11, 0.12, ST); k.rod([-0.06, 0.17, 0], [-0.05, 0.2, 0], 0.008, INK).rod([-0.05, 0.2, 0], [0.05, 0.2, 0], 0.01, INK).rod([0.05, 0.2, 0], [0.06, 0.17, 0], 0.008, INK); },
  drink: k => { k.turn([[0.0001, 0], [0.026, 0], [0.033, 0.008], [0.033, 0.045]], ST, 0, 0, 12, 'y').turn([[0.0332, 0.012], [0.0332, 0.112]], '#2f8f8a', 0, 0, 12, 'y').turn([[0.0338, 0.05], [0.0338, 0.078]], PAL.mustard, 0, 0, 12, 'y').turn([[0.033, 0.112], [0.033, 0.116], [0.026, 0.126], [0.0001, 0.126]], ST, 0, 0, 12, 'y').box(0.014, 0.003, 0.024, 0, 0.128, 0.004, INK).slab([[-0.004, 0.1], [0.01, 0.072], [0.002, 0.072], [0.006, 0.03], [-0.012, 0.066], [-0.003, 0.066]], 0.069, W, { bevel: 0 }); },
  syringe: k => { k.put(0, 0.03, 0, 0, 0.4, 0, () => { k.drum(0.02, 0.15, 0, 0, 0, '#dba034', 'z', 10).drum(0.0205, 0.05, 0, 0, 0.005, W, 'z', 10).drum(0.024, 0.026, 0, 0, 0.082, INK, 'z', 10).drum(0.014, 0.028, 0, 0, 0.105, RED, 'z', 8).drum(0.015, 0.03, 0, 0, -0.088, '#e88a35', 'z', 8, 0.008).box(0.03, 0.01, 0.09, 0, 0.018, 0.02, INK); }); },
  frag: k => { k.ball(0.042, 0.05, 0.042, 0, 0.05, 0, OL, 9); for (const y of [0.032, 0.052, 0.07]) k.turn([[0.0405, y - 0.004], [0.0435, y], [0.0405, y + 0.004]], OD, 0, 0, 9, 'y'); k.drum(0.016, 0.024, 0, 0.108, 0, ST, 'y', 8).slab([[-0.01, 0.122], [0.014, 0.12], [0.05, 0.1], [0.054, 0.045], [0.046, 0.045], [0.043, 0.094], [0.01, 0.108]], 0.012, ST); k.tube(0.017, 0.012, -0.002, 0.002, 0, 0, ST, 10); const g = k.l.pop()!; g.rotateY(Math.PI / 2).translate(0, 0.112, -0.028); k.l.push(g); },
  smoke: k => { k.drum(0.032, 0.125, 0, 0.0625, 0, '#8d989b', 'y', 12).turn([[0.0325, 0.05], [0.0325, 0.085]], W, 0, 0, 12, 'y').turn([[0.0328, 0.1], [0.0328, 0.112]], PAL.orange, 0, 0, 12, 'y').drum(0.034, 0.006, 0, 0.003, 0, '#5d6668', 'y', 12).drum(0.034, 0.006, 0, 0.123, 0, '#5d6668', 'y', 12).drum(0.014, 0.022, 0, 0.137, 0, ST, 'y', 8).slab([[-0.01, 0.15], [0.014, 0.148], [0.042, 0.13], [0.044, 0.07], [0.037, 0.07], [0.035, 0.124], [0.01, 0.136]], 0.012, ST); },
};
/** hi is only used in first person; on the ground everything takes its plain form */
export function itemGeo(id: ItemId, hi = false): THREE.BufferGeometry {
  if ((WEAPONS as readonly string[]).includes(id)) { const g = weaponPlain(id as any); g.computeBoundingBox(); const b = g.boundingBox!, z = (b.min.z + b.max.z) / 2; return settle(g.translate(0, -0.03, -z).rotateZ(Math.PI / 2)); } // on its side, sights to the left
  if ((ATTACHMENTS as readonly string[]).includes(id)) { const g = attachmentGeo(id as any, true).clone().scale(1.5, 1.5, 1.5); if (id === 'extmag') g.rotateZ(Math.PI / 2); return settle(g); }
  if ((GEAR as readonly string[]).includes(id)) { const g = pieceGeo(id as any, gearFill(+id.slice(-1) - 1)); if (id.startsWith('pack')) g.rotateX(-0.12); return settle(g); }
  const k = new Shape(hi || true); MAKE[id](k); return k.finish();
}
export const EVERY_ITEM: readonly ItemId[] = [...WEAPONS, ...AMMO, ...ATTACHMENTS, ...GEAR, ...HEALS, ...THROWABLES];

/** what someone leaves behind: a field box in the colour of the instance, with their pack on it */
export function deathCrate() {
  const k = new Shape(true), P = slot(1), D = slot(1, 0.66); k.slab([[-0.29, 0.05], [0.29, 0.05], [0.31, 0.09], [0.31, 0.32], [-0.31, 0.32], [-0.31, 0.09]], 0.84, P, { bevel: 0.015 }).slab([[-0.32, 0.325], [0.32, 0.325], [0.32, 0.38], [0.27, 0.43], [-0.27, 0.43], [-0.32, 0.38]], 0.88, D, { bevel: 0.015 });
  for (const x of [-0.26, 0.26]) k.box(0.05, 0.4, 0.66, x, 0.24, 0, INK).box(0.052, 0.012, 0.6, x, 0.441, 0, INK).box(0.07, 0.07, 0.03, x, 0.33, 0.335, ST).box(0.07, 0.07, 0.03, x, 0.33, -0.335, ST); k.box(0.7, 0.05, 0.54, 0, 0.025, 0, '#4a4440').box(0.22, 0.014, 0.07, 0, 0.437, 0, W).box(0.07, 0.014, 0.22, 0, 0.437, 0, W); for (const s of [-1, 1]) k.rod([s * 0.405, 0.22, -0.09], [s * 0.47, 0.18, -0.07], 0.012, INK).rod([s * 0.47, 0.18, -0.07], [s * 0.47, 0.18, 0.07], 0.014, INK).rod([s * 0.47, 0.18, 0.07], [s * 0.405, 0.22, 0.09], 0.012, INK); return k.finish();
}
/** the big one from the sky, about 1.5 m */
export function supplyCrate() {
  const k = new Shape(true), O = PAL.orange, D = '#a5441f', T = PAL.teal, T2 = '#234345', s = 0.72; k.box(1.7, 0.1, 1.36, 0, 0.13, 0, '#8d5430'); for (const x of [-0.7, 0, 0.7]) k.box(0.14, 0.09, 1.36, x, 0.045, 0, '#653d24'); // pallet
  k.slab([[-0.62, 0.18], [0.62, 0.18], [0.64, 0.22], [0.64, 1.18], [0.6, 1.24], [-0.6, 1.24], [-0.64, 1.18], [-0.64, 0.22]], 1.56, T, { bevel: 0.03 }); k.box(1.6, 0.2, 1.32, 0, 0.88, 0, O).box(1.61, 0.05, 1.33, 0, 0.99, 0, D).box(1.61, 0.05, 1.33, 0, 0.77, 0, D);
  for (const x of [-1, 1]) for (const z of [-1, 1]) k.box(0.13, 1.08, 0.13, x * 0.745, 0.71, z * 0.6, T2).box(0.17, 0.13, 0.17, x * 0.735, 0.235, z * 0.59, INK).box(0.17, 0.11, 0.17, x * 0.735, 1.2, z * 0.59, INK);
  for (const x of [-0.36, 0.36]) k.box(0.09, 0.02, 1.32, x, 1.252, 0, W).box(0.09, 1.08, 0.02, x, 0.71, 0.652, W).box(0.09, 1.08, 0.02, x, 0.71, -0.652, W).box(0.13, 0.09, 0.04, x, 0.55, 0.665, ST).box(0.13, 0.09, 0.04, x, 0.55, -0.665, ST); for (const z of [-0.648, 0.648]) { k.box(0.34, 0.26, 0.02, 0, 0.46, z, W).box(0.2, 0.06, 0.03, 0, 0.46, z, O).box(0.06, 0.2, 0.03, 0, 0.46, z, O); } for (const x of [-0.79, 0.79]) k.box(0.02, 0.4, 0.7, x, 0.47, 0, T2).box(0.05, 0.05, 0.3, x * 1.02, 0.56, 0, ST);
  k.box(0.26, 0.1, 0.26, 0, 1.29, 0, INK).drum(0.075, 0.09, 0, 1.385, 0, '#e2503a', 'y', 10).drum(0.09, 0.02, 0, 1.345, 0, ST, 'y', 10).rod([s * 0.95, 1.24, -0.5], [s * 0.95, 1.95, -0.5], 0.01, INK, 5); return k.finish();
}
/** three round cargo canopies with their lines. Origin at the top of the crate */
export function cargoChute() {
  const k = new Shape(true), n = 12; for (let q = 0; q < 3; q++) { const t = q / 3 * Math.PI * 2 + 0.5; k.put(Math.sin(t) * 2.3, 6.6, Math.cos(t) * 2.3, Math.cos(t) * 0.36, 0, -Math.sin(t) * 0.36, () => {
    const st: P2[] = [[2.05, -0.35], [2.12, 0.05], [1.9, 0.62], [1.3, 1.12], [0.55, 1.36], [0.16, 1.4]], ring = (r: number, y: number, d = 0) => Array.from({ length: n * 2 }, (_, i) => { const a = i / (n * 2) * Math.PI * 2, b = r * (i % 2 ? 1.035 : 0.97) + d; return [Math.sin(a) * b, y + d, Math.cos(a) * b]; }), c = (j: number) => { const s = Math.floor(j / 2) % 3; return s === 0 ? PAL.orange : W; };
    k.skin([...st.map(p => ring(p[0], p[1])), ...[...st].reverse().map(p => ring(p[0], p[1], -0.03)), ring(st[0][0], st[0][1])], (i, j) => i < st.length - 1 ? c(j) : c(j) === W ? '#b8ad93' : '#8f3d1e', { wrap: true, caps: false, flip: true }); });
    const m = new THREE.Matrix4().compose(new THREE.Vector3(Math.sin(t) * 2.3, 6.6, Math.cos(t) * 2.3), new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.cos(t) * 0.36, 0, -Math.sin(t) * 0.36, 'YXZ')), new THREE.Vector3(1, 1, 1)); // the lines of all three meet in one ring
    for (let i = 0; i < n; i += 2) { const a = (i * 2) / (n * 2) * Math.PI * 2, v = new THREE.Vector3(Math.sin(a) * 1.975, -0.33, Math.cos(a) * 1.975).applyMatrix4(m); k.rod([v.x, v.y, v.z], [0, 2.1, 0], 0.014, LID, 3); } } k.ball(0.07, 0.05, 0.07, 0, 2.1, 0, INK, 6); k.rod([0.6, 0, 0.5], [0.0, 2.1, 0.0], 0.02, INK, 4).rod([-0.6, 0, 0.5], [0.0, 2.1, 0.0], 0.02, INK, 4).rod([0.6, 0, -0.5], [0.0, 2.1, 0.0], 0.02, INK, 4).rod([-0.6, 0, -0.5], [0.0, 2.1, 0.0], 0.02, INK, 4); return k.finish();
}
export function puff() { const k = new Shape(true); k.ball(1, 0.9, 1, 0, 0, 0, slot(1), 7).ball(0.62, 0.6, 0.62, 0.7, 0.25, 0.2, slot(1, 1.08), 6).ball(0.55, 0.5, 0.6, -0.62, 0.1, -0.35, slot(1, 0.93), 6); return k.finish(); }
