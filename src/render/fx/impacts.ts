// Where things hit: bullets by what they strike, armour, blows, feet, landings, water, and explosions.
import type { Frame, Stage } from '../../shared/view.ts';
import type { Surface, World } from '../../shared/types.ts';
import { FRAG } from '../../sim/balance.ts';
import { lin, type RGB } from './data.ts';
import type { Marks, Rings } from './ground.ts';
import { between, type Chips, DRAG, FADE, GLOW, HOP, type Puffs, RIM, RISE, rnd, WOB } from './pools.ts';

/** dust: colour of the puff, bits: colours of what flies out, n: how many, size and shape of them, glow: sparks. rim and hole of the mark, and its size */
interface Hit { dust: RGB; puff: number; bits: RGB[]; n: number; long: number; wide: number; glow: number; rim: RGB; hole: RGB; mark: number }
const c = lin, HIT: Record<Surface, Hit> = {
  grass: { dust: c('#8c7a52'), puff: 0.34, bits: [c('#7f9f4c'), c('#6d5a3c'), c('#94ab57')], n: 6, long: 0.05, wide: 0.018, glow: 0, rim: c('#7a6442'), hole: c('#4c3c2a'), mark: 0.075 },
  dirt: { dust: c('#a37e5a'), puff: 0.42, bits: [c('#8a6546'), c('#6b4e37')], n: 6, long: 0.035, wide: 0.028, glow: 0, rim: c('#8a6546'), hole: c('#4e382a'), mark: 0.08 },
  sand: { dust: c('#e6d3a4'), puff: 0.5, bits: [c('#d9c289'), c('#c4aa72')], n: 5, long: 0.025, wide: 0.02, glow: 0, rim: c('#d2bb84'), hole: c('#a68e5c'), mark: 0.09 },
  road: { dust: c('#a9a49a'), puff: 0.32, bits: [c('#57544f'), c('#7d7970')], n: 5, long: 0.03, wide: 0.02, glow: 0, rim: c('#8d897f'), hole: c('#2e2c2a'), mark: 0.05 },
  rock: { dust: c('#c9c1b2'), puff: 0.36, bits: [c('#a59d8f'), c('#7f7a70')], n: 6, long: 0.035, wide: 0.024, glow: 0, rim: c('#cfc7b8'), hole: c('#57534c'), mark: 0.055 },
  concrete: { dust: c('#d8d0c0'), puff: 0.4, bits: [c('#cdc4b3'), c('#a19a8c')], n: 6, long: 0.032, wide: 0.022, glow: 0, rim: c('#ddd5c5'), hole: c('#4c4944'), mark: 0.055 },
  wood: { dust: c('#c9a877'), puff: 0.26, bits: [c('#c08a52'), c('#e0b47c'), c('#8d5f38')], n: 7, long: 0.085, wide: 0.011, glow: 0, rim: c('#d9ab72'), hole: c('#3a2820'), mark: 0.045 },
  metal: { dust: c('#a8a69f'), puff: 0.16, bits: [c('#ffd070'), c('#ff9a3c')], n: 7, long: 0.05, wide: 0.008, glow: 1, rim: c('#b9b6ad'), hole: c('#232428'), mark: 0.036 },
  water: { dust: c('#eaf2ee'), puff: 0.4, bits: [c('#e8f3f2'), c('#bfdadb')], n: 6, long: 0.03, wide: 0.024, glow: 0.15, rim: c('#ffffff'), hole: c('#ffffff'), mark: 0 },
};
const STEEL = [c('#ffe1a0'), c('#b8b6ae'), c('#8c8a84')], CLOTH = c('#d6c9ae'), FOAM = c('#f4f6ee'), FIRE = [c('#fff0b8'), c('#ffb53e'), c('#ff7a24')], SOOT = [c('#5c5650'), c('#746c62'), c('#8b8276')], BURNT = c('#4a3d33'), CORE = c('#241f1c'), FLASH: [number, number, number] = [3, 1.8, 0.8];
const p0 = { x: 0, y: 0, z: 0 };

export interface Impacts { bullet(x: number, y: number, z: number, nx: number, ny: number, nz: number, s: Surface, f: Frame, strong?: number, /** leaves a hole; not on things that drive away */ mark?: boolean): void; body(x: number, y: number, z: number, armour: boolean, broke: boolean, f: Frame): void; step(x: number, y: number, z: number, s: Surface, loud: number, f: Frame, vx: number, vz: number): void; land(x: number, y: number, z: number, s: Surface, f: Frame): void; splash(x: number, y: number, z: number, big: number): void; blast(x: number, y: number, z: number, f: Frame): void; begin(): void }
export function createImpacts(stage: Stage, world: World, puffs: Puffs, chips: Chips, marks: Marks, rings: Rings): Impacts {
  let left = 0; const far = (x: number, y: number, z: number, f: Frame) => Math.hypot(x - f.eye.x, y - f.eye.y, z - f.eye.z);
  /** height of the waves in src/render/water.ts: on the sea, and on rivers and ponds */ const waves = (level: number) => level < 0.3 ? 0.16 : 0.055;
  const splash = (x: number, y: number, z: number, big: number) => {
    const k = Math.sqrt(big), n = Math.round(3 + 9 * k); for (let i = 0; i < n; i++) { const a = rnd() * 6.28, v = between(0.2, 1) * k, j = puffs.add(x + Math.cos(a) * 0.1 * k, y + 0.04, z + Math.sin(a) * 0.1 * k, Math.cos(a) * v, between(2, 4.4) * k, Math.sin(a) * v, 0.05 * k, between(0.1, 0.23) * k, between(0.4, 0.75), 0.7, FOAM), s = puffs.s; s[j + DRAG] = 1.6; s[j + RISE] = -7; }
    for (let i = 0; i < 9 * k; i++) { const a = rnd() * 6.28, v = between(0.6, 2) * k; chips.add(x, y + 0.05, z, Math.cos(a) * v, between(2, 4.6) * k, Math.sin(a) * v, 0.035, 0.03, 0.03, 0.7, HIT.water.bits[i & 1], 6); } rings.add(x, y + 0.03, z, 0.05, 0.9 * k + 0.4, 1.1, 0.07 * k + 0.03, 0.7, FOAM, waves(y)); rings.add(x, y + 0.03, z, 0.02, 0.5 * k + 0.25, 1.4, 0.05 * k + 0.02, 0.5, FOAM, waves(y));
  };
  return {
    splash, begin() { left = 26; },
    bullet(x, y, z, nx, ny, nz, s, f, strong = 1, mark = true) {
      const h = HIT[s], d = far(x, y, z, f); if (d > 420) return; if (s === 'water') { if (d < 160) splash(x, y, z, 0.35 * strong); return; } if (mark && h.mark && d < 130) marks.add(x, y, z, nx, ny, nz, h.mark * between(0.8, 1.25) * strong, h.rim, h.hole, 26); if (left-- <= 0) return;
      const grow = (1 + d / 70) * strong, n = d > 60 ? 1 : stage.quality ? 3 : 2; for (let i = 0; i < n; i++) { const v = between(0.7, 2.6) * (i ? 1 : 1.4), j = puffs.add(x + nx * 0.03, y + ny * 0.03, z + nz * 0.03, nx * v + between(-0.5, 0.5), ny * v + between(-0.2, 0.6), nz * v + between(-0.5, 0.5), 0.04 * grow, h.puff * between(0.4, 0.72) * grow, between(0.5, 0.95), 0.62, h.dust); puffs.s[j + DRAG] = 3.4; puffs.s[j + RISE] = s === 'sand' || s === 'dirt' || s === 'grass' ? -0.15 : 0.1; }
      if (d > 70) return; const m = Math.round(h.n * (stage.quality ? 1 : 0.5) * strong); for (let i = 0; i < m; i++) { const v = between(1.4, h.glow ? 6.5 : 4), e = between(0.6, 1.3), j = chips.add(x + nx * 0.02, y + ny * 0.02, z + nz * 0.02, nx * v + between(-1.7, 1.7), ny * v + between(-0.4, 2.2), nz * v + between(-1.7, 1.7), h.long * e, h.wide * e, h.wide * between(0.4, 1), h.glow ? between(0.18, 0.42) : between(0.7, 1.8), h.bits[i % h.bits.length], 18); chips.s[j + GLOW] = h.glow; chips.s[j + HOP] = 0.3; }
    },
    body(x, y, z, armour, broke, f) {
      const d = far(x, y, z, f); if (d > 150) return; const j = puffs.add(x, y, z, between(-0.4, 0.4), 0.3, between(-0.4, 0.4), 0.05, 0.26 * (1 + d / 80), 0.4, 0.6, CLOTH); puffs.s[j + DRAG] = 4; if (!armour) { for (let i = 0; i < 3; i++) chips.add(x, y, z, between(-1.5, 1.5), between(0.5, 2), between(-1.5, 1.5), 0.03, 0.02, 0.006, 0.7, CLOTH, 12); return; }
      const n = broke ? 16 : 6; for (let i = 0; i < n; i++) { const hot = i % 3 === 0, v = broke ? 3.4 : 2.4, k = chips.add(x, y, z, between(-v, v), between(0, v), between(-v, v), broke && !hot ? 0.09 : 0.04, broke && !hot ? 0.06 : 0.01, 0.012, hot ? 0.3 : 1.1, STEEL[i % 3], 16); if (hot) chips.s[k + GLOW] = 1; } if (broke) for (let i = 0; i < 4; i++) { const q = puffs.add(x, y, z, between(-1.4, 1.4), between(0, 1.2), between(-1.4, 1.4), 0.06, 0.24, 0.5, 0.5, STEEL[1]); puffs.s[q + DRAG] = 4; }
    },
    step(x, y, z, s, loud, f, vx, vz) {
      const d = far(x, y, z, f); if (d > 45 || loud < 0.35) return; const w = world.waterLevel(x, z); if (s === 'water' || w > y + 0.05) { const h = Math.max(y, w); rings.add(x, h + 0.04, z, 0.12, 0.85, 1.1, 0.08, 0.85, FOAM, waves(h)); rings.add(x, h + 0.04, z, 0.06, 0.45, 0.9, 0.05, 0.6, FOAM, waves(h)); if (loud > 0.5) for (let i = 0; i < 4; i++) { const a = rnd() * 6.28; chips.add(x, h + 0.05, z, Math.cos(a) * 0.9 + vx * 0.4, between(1.2, 2.4), Math.sin(a) * 0.9 + vz * 0.4, 0.03, 0.025, 0.025, 0.55, HIT.water.bits[i & 1], 6); } return; }
      const loose = s === 'sand' || s === 'dirt' ? 1 : s === 'grass' ? 0.55 : s === 'road' ? 0.4 : 0; if (!loose || loud * loose < 0.3) return; const n = loud > 0.75 && loose === 1 ? 2 : 1; for (let i = 0; i < n; i++) { const j = puffs.add(x + between(-0.08, 0.08), y + 0.05, z + between(-0.08, 0.08), -vx * 0.1 + between(-0.3, 0.3), between(0.2, 0.5), -vz * 0.1 + between(-0.3, 0.3), 0.05, between(0.18, 0.32) * (0.6 + loose * 0.6), between(0.5, 0.9), 0.36 * loud, HIT[s].dust); puffs.s[j + DRAG] = 3; puffs.s[j + RISE] = 0.08; }
    },
    land(x, y, z, s, f) { if (far(x, y, z, f) > 90) return; for (let i = 0; i < 7; i++) { const a = i / 7 * 6.28 + rnd(), v = between(0.9, 1.8), j = puffs.add(x + Math.cos(a) * 0.2, y + 0.06, z + Math.sin(a) * 0.2, Math.cos(a) * v, between(0.1, 0.5), Math.sin(a) * v, 0.07, between(0.24, 0.4), between(0.5, 0.9), 0.5, HIT[s].dust); puffs.s[j + DRAG] = 3.2; } },
    blast(x, y, z, f) {
      const d = far(x, y, z, f), w = world.waterLevel(x, z), g = world.floor(x, y, z, 0.6), s = world.surface(x, z), dust = HIT[s === 'water' ? 'sand' : s].dust, q = d > 200 ? 0.5 : stage.quality ? 1 : 0.6; if (w > y) { splash(x, w, z, 6); splash(x + 0.5, w, z, 4); return; }
      p0.x = x; p0.y = y + 0.8; p0.z = z; stage.glow.flash(p0, FLASH, 9, 0.38, 28);
      { const j = puffs.add(x, y + 0.5, z, 0, 1, 0, 1, 3.1, 0.13, 1, FIRE[0]); puffs.s[j + GLOW] = 1; puffs.s[j + RIM] = 0; } for (let i = 0; i < 12 * q; i++) { const a = rnd() * 6.28, e = between(0.1, 1.2), v = between(4, 10), j = puffs.add(x, y + 0.3, z, Math.cos(a) * Math.cos(e) * v, Math.sin(e) * v, Math.sin(a) * Math.cos(e) * v, 0.35, between(0.9, 1.7), between(0.3, 0.55), 1, FIRE[1 + (i & 1)]); puffs.s[j + GLOW] = 1; puffs.s[j + DRAG] = 5; puffs.s[j + RIM] = 0.2; }
      for (let i = 0; i < 15 * q; i++) { const a = rnd() * 6.28, v = between(0.6, 3.4), j = puffs.add(x + Math.cos(a) * 0.4, y + between(0.3, 1.5), z + Math.sin(a) * 0.4, Math.cos(a) * v, between(1.5, 5.5), Math.sin(a) * v, 0.5, between(1.3, 2.4), between(1.5, 3), 0.62, SOOT[i % 3]), S = puffs.s; S[j + FADE] = 0.3; S[j + DRAG] = 2.6; S[j + RISE] = 0.75; S[j + RIM] = 0.7; S[j + WOB] = 0.2; }
      for (let i = 0; i < 18 * q; i++) { const a = i / 18 / q * 6.28 + rnd() * 0.3, v = between(7, 11), j = puffs.add(x + Math.cos(a) * 0.5, g + 0.25, z + Math.sin(a) * 0.5, Math.cos(a) * v, between(0.2, 0.9), Math.sin(a) * v, 0.3, between(0.9, 1.5), between(0.8, 1.5), 0.6, dust); puffs.s[j + DRAG] = 3.4; puffs.s[j + RISE] = 0.15; puffs.s[j + RIM] = 0.5; }
      for (let i = 0; i < 26 * q; i++) { const a = rnd() * 6.28, v = between(3, 11), hot = i % 3 === 0, j = chips.add(x, y + 0.2, z, Math.cos(a) * v, between(3, 10), Math.sin(a) * v, hot ? 0.07 : between(0.05, 0.12), hot ? 0.012 : 0.06, hot ? 0.012 : 0.05, hot ? between(0.4, 0.8) : between(1.2, 2.6), hot ? FIRE[1] : HIT[s === 'water' ? 'sand' : s].bits[i % 2], 16); if (hot) chips.s[j + GLOW] = 1; }
      rings.add(x, g + 0.12, z, 0.6, FRAG.radius, 0.42, 0.7, 0.55, dust); if (y - g < 1.2) { const nx = world.ground(x - 0.6, z) - world.ground(x + 0.6, z), nz = world.ground(x, z - 0.6) - world.ground(x, z + 0.6), flat = Math.abs(g - world.ground(x, z)) > 0.1, l = flat ? 1 : Math.hypot(nx, 1.2, nz); marks.add(x, g, z, flat ? 0 : nx / l, flat ? 1 : 1.2 / l, flat ? 0 : nz / l, 1.35, BURNT, CORE, 40); }
    },
  };
}
