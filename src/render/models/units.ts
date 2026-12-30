// How each special forces unit is dressed. Order as in src/shared/outfits.ts. Colours and pieces only; the pieces themselves are in people.ts.
import { OUTFITS } from '../../shared/outfits.ts';
import type { Pawn } from '../../shared/types.ts';

/** pieces that are only drawn for whoever has them. Numbers are bits, 1 to 47 */
export const KIT = {
  hair: 1, long: 2, curls: 3, beard: 4, cap: 5, beret: 6, bush: 7, beanie: 8, balaclava: 9, gasmask: 10, halfmask: 11, gaiter: 12, shemagh: 13, shades: 14, brow: 15, ears: 16, helmet1: 17, helmet2: 18, helmet3: 19, nvg: 20, visorUp: 21, visorClear: 22, visorSlit: 23, goggles: 24, cover: 25,
  vest1: 26, vest2: 27, vest3: 28, rig: 29, pack1: 30, pack2: 31, pack3: 32, chute: 33, letters: 34, flagV: 35, flagH: 36, flagX: 37, flagDot: 38, flagUS: 39, holster: 40, knees: 41, sleeve: 42, rolled: 43, stripe: 44, hood: 45, belt: 46, face: 47,
} as const;
export type KitId = keyof typeof KIT;
/** For the simpler people: a part with kind GROUP + i is drawn for whoever wears any piece of the i-th list */
export const GROUP = 48, GROUPS = {
  helmet: ['helmet1', 'helmet2', 'helmet3'], heavy: ['helmet2', 'helmet3'], ears: ['ears', 'helmet2', 'helmet3'], brow: ['brow', 'goggles'], vest: ['vest1', 'vest2', 'vest3'], pouches: ['vest2', 'vest3', 'rig'], bag: ['pack2', 'pack3'], back: ['pack1', 'pack2', 'pack3', 'chute'], flag: ['flagV', 'flagH', 'flagX', 'flagDot', 'flagUS'],
} as const satisfies Record<string, readonly KitId[]>;
export type GroupId = keyof typeof GROUPS;
export const groupKind = (g: GroupId) => GROUP + Object.keys(GROUPS).indexOf(g);
/** the two 24-bit numbers of each group, as in kitOf */
export const GROUP_BITS = Object.values(GROUPS).map(l => (l as readonly KitId[]).reduce((o, id) => { const k = KIT[id]; if (k < 24) o[0] |= 1 << k; else o[1] |= 1 << (k - 24); return o; }, [0, 0]));
/** whether a part of this kind is drawn; the same test as in the shader (rig.ts) */
export const worn = (kind: number, a: number, b: number) => !kind || (kind >= GROUP ? (a & GROUP_BITS[kind - GROUP][0]) !== 0 || (b & GROUP_BITS[kind - GROUP][1]) !== 0 : ((kind < 24 ? a : b) >> (kind < 24 ? kind : kind - 24) & 1) === 1);
/** colour slots. camo is the first of six. top, jaw, nape and fore are for the simpler people: what covers the top, front and back of the head without a helmet, and the forearm. 30 is the last possible number */
export const SLOT = { skin: 1, hair: 2, camo: 3, trim: 9, gear: 10, gearD: 11, shell: 12, shellD: 13, glove: 14, boot: 15, mask: 16, f1: 17, f2: 18, f3: 19, lens: 20, chuteA: 21, chuteB: 22, stripe: 23, scarf: 24, mark: 25, hat: 26, top: 27, jaw: 28, nape: 29, fore: 30 } as const;
export const SLOTS = 30;
interface Unit {
  /** cloth: three broad patches, each with a second tone. All alike for a plain suit */ camo: readonly [string, string, string, string, string, string];
  trim: string; gear: string; gearD: string; shell: string; shellD: string; glove: string; boot: string; mask: string; lens: string; hat: string; scarf?: string; stripe?: string; mark?: string;
  flag: readonly [KitId, string, string, string];
  /** always worn */ always: readonly KitId[]; /** without a looted helmet, by variation */ soft: readonly (readonly KitId[])[]; /** with one */ hard: readonly KitId[];
}
const plain = (a: string, b: string): Unit['camo'] => [a, b, a, a, b, a];
export const UNITS: readonly Unit[] = [
  /* seal */ { camo: ['#c9ab79', '#b8966a', '#a07c50', '#c9ab79', '#7c5b3a', '#dcc79c'], trim: '#a98a5c', gear: '#b1905c', gearD: '#7f6540', shell: '#c2a675', shellD: '#8d7248', glove: '#8a6d46', boot: '#9a7b50', mask: '#c9ab79', lens: '#7fd08a', hat: '#b1905c', scarf: '#8f7a52', flag: ['flagUS', '#c0392b', '#f1ead8', '#2b3f73'], always: ['beard', 'shemagh', 'holster', 'belt', 'sleeve'], soft: [['cap', 'shades'], ['cap', 'ears']], hard: ['nvg', 'ears'] },
  /* gign */ { camo: plain('#27314d', '#2f3b5c'), trim: '#1c2338', gear: '#20273c', gearD: '#151a29', shell: '#26304a', shellD: '#171d2e', glove: '#1b1f2a', boot: '#1f1f24', mask: '#1d2436', lens: '#8fb4bf', hat: '#1d2436', flag: ['flagV', '#2f4fa0', '#f1ead8', '#c0392b'], always: ['balaclava', 'knees', 'holster', 'belt', 'sleeve'], soft: [[], ['brow']], hard: ['visorUp'] },
  /* sas */ { camo: plain('#2b2b2e', '#343438'), trim: '#1e1e21', gear: '#232326', gearD: '#161618', shell: '#29292d', shellD: '#18181b', glove: '#1c1c1e', boot: '#1e1d1f', mask: '#19191b', lens: '#a8b89a', hat: '#2b2b2e', flag: ['flagX', '#2b3f7d', '#f1ead8', '#c0392b'], always: ['gasmask', 'hood', 'holster', 'belt', 'sleeve'], soft: [[]], hard: [] },
  /* fbi */ { camo: plain('#66703f', '#707b48'), trim: '#4d5530', gear: '#4f5936', gearD: '#363e26', shell: '#5d6a3c', shellD: '#434d2b', glove: '#2f3226', boot: '#2c2a28', mask: '#4d5530', lens: '#4a6a70', hat: '#222d49', mark: '#f0c52e', flag: ['flagUS', '#c0392b', '#f1ead8', '#2b3f73'], always: ['letters', 'holster', 'belt', 'sleeve'], soft: [['cap'], ['cap', 'shades'], ['cap', 'ears']], hard: ['goggles', 'ears'] },
  /* gsg9 */ { camo: plain('#56625a', '#616e65'), trim: '#3f4943', gear: '#47524b', gearD: '#2e3631', shell: '#8a9294', shellD: '#5e6668', glove: '#2b2f2e', boot: '#28282a', mask: '#3c4540', lens: '#b9dbe2', hat: '#2f5a3e', flag: ['flagH', '#262424', '#c0392b', '#e0b030'], always: ['knees', 'holster', 'belt', 'sleeve'], soft: [['beret'], ['balaclava'], ['beret', 'shades']], hard: ['visorClear'] },
  /* alpha */ { camo: ['#3d4f36', '#2b3a29', '#5b6d48', '#3d4f36', '#222c22', '#4a5d3e'], trim: '#2b3a29', gear: '#354231', gearD: '#20291f', shell: '#485741', shellD: '#2d382a', glove: '#22261f', boot: '#25231f', mask: '#22261f', lens: '#86a7a0', hat: '#22261f', flag: ['flagH', '#f1ead8', '#34549a', '#c0392b'], always: ['balaclava', 'knees', 'holster', 'belt', 'sleeve'], soft: [['ears'], ['brow']], hard: ['visorSlit'] },
  /* jtf2 */ { camo: ['#6f8a4a', '#4f6a38', '#8ea35f', '#6f8a4a', '#5a4a33', '#33422a'], trim: '#4f6a38', gear: '#5e7341', gearD: '#3e4e2d', shell: '#6b8249', shellD: '#46582f', glove: '#4b4433', boot: '#6a5539', mask: '#3f4a30', lens: '#4a6a70', hat: '#5e7341', flag: ['flagV', '#c8372b', '#f1ead8', '#c8372b'], always: ['halfmask', 'holster', 'belt', 'sleeve'], soft: [['beanie'], ['beanie', 'ears'], ['cap']], hard: ['ears'] },
  /* sasr */ { camo: ['#b7ab78', '#a39764', '#7f8f55', '#b7ab78', '#8c6b42', '#5f7443'], trim: '#8f8757', gear: '#8b8a58', gearD: '#5f6039', shell: '#9d9a66', shellD: '#6d6c43', glove: '#6e5a3a', boot: '#a8895c', mask: '#8b8a58', lens: '#2e2b2b', hat: '#a39764', flag: ['flagUS', '#2b3f7d', '#2b3f7d', '#e8dccb'], always: ['shades', 'holster', 'belt', 'rolled'], soft: [['bush'], ['bush', 'beard'], ['bush']], hard: ['ears'] },
  /* recce */ { camo: ['#8a6a42', '#6f7440', '#a58455', '#8a6a42', '#553d28', '#5d6636'], trim: '#5e4a2e', gear: '#6d5c38', gearD: '#473b24', shell: '#77653d', shellD: '#4e4228', glove: '#4d3b26', boot: '#6a4a2c', mask: '#5e4a2e', lens: '#4a5a50', hat: '#7c2434', flag: ['flagH', '#c8372b', '#2f7a4d', '#2b3f8f'], always: ['rig', 'holster', 'belt', 'rolled'], soft: [['beret'], ['bush'], ['beret', 'beard']], hard: ['goggles'] },
  /* grom */ { camo: ['#a39c84', '#8c8a76', '#bfb594', '#a39c84', '#6d6a5a', '#7f8a6e'], trim: '#7d786a', gear: '#a08e6a', gearD: '#6f624a', shell: '#bda478', shellD: '#887451', glove: '#5b564a', boot: '#8a7656', mask: '#8c7f63', lens: '#8fd096', hat: '#a08e6a', flag: ['flagH', '#f1ead8', '#c8372b', '#c8372b'], always: ['gaiter', 'holster', 'belt', 'sleeve', 'knees'], soft: [['cap', 'ears'], ['beanie', 'ears'], ['cap', 'shades']], hard: ['ears', 'goggles'] },
  /* gis */ { camo: ['#23262f', '#2a2f3e', '#1d1f26', '#23262f', '#2c3450', '#23262f'], trim: '#17181d', gear: '#1b1d24', gearD: '#101115', shell: '#1d1e22', shellD: '#111214', glove: '#17171a', boot: '#1b1a1c', mask: '#17181c', lens: '#7d99a8', hat: '#8f2030', stripe: '#c8372b', flag: ['flagV', '#2f8a4d', '#f1ead8', '#c8372b'], always: ['balaclava', 'stripe', 'holster', 'belt', 'sleeve'], soft: [['beret'], ['brow']], hard: ['goggles'] },
  /* sfgp */ { camo: ['#4e6138', '#3c4c2c', '#6d5334', '#4e6138', '#2c3322', '#7d8a55'], trim: '#3c4c2c', gear: '#5a6440', gearD: '#3a422a', shell: '#66734a', shellD: '#454f31', glove: '#3d3f2c', boot: '#3a322a', mask: '#3a4530', lens: '#4a6a70', hat: '#4e6138', flag: ['flagDot', '#f1ead8', '#c8372b', '#c8372b'], always: ['balaclava', 'knees', 'belt', 'sleeve'], soft: [['bush'], ['brow']], hard: ['cover'] },
];
const SKINS = ['#f0c9a0', '#e3b087', '#d39a6e', '#b97a50', '#93593a', '#6e4129', '#54321f', '#f3d3b4'], HAIRS = ['#2f2622', '#4a3224', '#7a4c2a', '#b9853e', '#8f3f22', '#1f1d1f', '#8d8a82'];
/** skin tones that are likelier for a unit come first; the variation walks through them */
const TONES: readonly (readonly number[])[] = [[1, 3, 0, 5], [0, 1, 4, 7], [7, 0, 5, 1], [1, 4, 0, 2], [7, 0, 1, 2], [7, 0, 1, 0], [0, 7, 2, 4], [1, 0, 2, 4], [5, 1, 6, 4], [7, 0, 1, 0], [1, 2, 0, 1], [1, 7, 2, 1]];
const CHUTES = [['#cf5a2c', '#f3e8d0'], ['#2f5658', '#dba034'], ['#dba034', '#f3e8d0'], ['#4f7f8f', '#f3e8d0'], ['#8f9f6d', '#5f6d4a'], ['#8c4a3a', '#e6d6b4'], ['#3f5573', '#cf5a2c']];

/** The 30 colours of one look, [0] unused, as hex */
export function coloursOf(skin: number): string[] {
  const n = OUTFITS.length, u = UNITS[((skin % n) + n) % n], v = Math.floor(Math.max(0, skin) / n), t = TONES[((skin % n) + n) % n], c = CHUTES[(skin * 5 + v) % CHUTES.length], o: string[] = [];
  o[0] = '#ffffff'; o[SLOT.skin] = SKINS[t[v % t.length]]; o[SLOT.hair] = HAIRS[(skin * 3 + v * 5) % HAIRS.length]; u.camo.forEach((h, i) => { o[SLOT.camo + i] = h; });
  o[SLOT.trim] = u.trim; o[SLOT.gear] = u.gear; o[SLOT.gearD] = u.gearD; o[SLOT.shell] = u.shell; o[SLOT.shellD] = u.shellD; o[SLOT.glove] = u.glove; o[SLOT.boot] = u.boot; o[SLOT.mask] = u.mask; o[SLOT.f1] = u.flag[1]; o[SLOT.f2] = u.flag[2]; o[SLOT.f3] = u.flag[3]; o[SLOT.lens] = u.lens; o[SLOT.chuteA] = c[0]; o[SLOT.chuteB] = c[1]; o[SLOT.stripe] = u.stripe ?? u.trim; o[SLOT.scarf] = u.scarf ?? u.mask; o[SLOT.mark] = u.mark ?? '#f3e8d0'; o[SLOT.hat] = u.hat;
  const on = (k: KitId) => u.always.includes(k) || u.soft[v % u.soft.length].includes(k), full = on('balaclava') || on('gasmask'), hair = o[SLOT.hair]; o[SLOT.top] = on('cap') || on('beanie') || on('beret') ? u.hat : on('hood') ? u.camo[0] : full ? u.mask : hair; o[SLOT.nape] = on('hood') ? u.camo[0] : full ? u.mask : hair; o[SLOT.jaw] = MASKED.some(on) ? u.mask : on('beard') ? hair : o[SLOT.skin]; o[SLOT.fore] = on('rolled') ? o[SLOT.skin] : u.camo[0]; return o;
}
const MASKED: readonly KitId[] = ['balaclava', 'halfmask', 'gaiter', 'gasmask'];
/** Which pieces someone wears right now, as two 24-bit numbers */
export function kitOf(p: Pick<Pawn, 'skin' | 'inv' | 'state'>, out: { a: number; b: number }) {
  const n = OUTFITS.length, i = ((p.skin % n) + n) % n, u = UNITS[i], v = Math.floor(Math.max(0, p.skin) / n); out.a = out.b = 0; const add = (k: number) => { if (k < 24) out.a |= 1 << k; else out.b |= 1 << (k - 24); };
  const h = p.inv.helmet?.id, w = p.inv.vest?.id, soft = u.soft[v % u.soft.length]; for (const k of u.always) add(KIT[k]); add(KIT[u.flag[0]]);
  if (h) { add(KIT[h as 'helmet1']); for (const k of u.hard) add(KIT[k]); for (const k of soft) if (k === 'balaclava' || k === 'beard') add(KIT[k]); } else for (const k of soft) add(KIT[k]);
  if (!h && !soft.some(k => k === 'cap' || k === 'beret' || k === 'bush' || k === 'beanie') && !u.always.includes('balaclava') && !u.always.includes('hood')) add([KIT.hair, KIT.curls, KIT.long][v % 3]);
  if (!MASKED.some(k => u.always.includes(k) || soft.includes(k))) add(KIT.face);
  if (w) add(KIT[w as 'vest1']); if (p.state === 'plane' || p.state === 'freefall' || p.state === 'chute') add(KIT.chute); else if (p.inv.pack) add(KIT[p.inv.pack as 'pack1']); return out;
}
export const hasRolled = (skin: number) => UNITS[skin % OUTFITS.length].always.includes('rolled');
