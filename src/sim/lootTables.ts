// What lies where. Each table is [item, chances out of the table's total, smallest pile, biggest pile].
import type { ItemId, Rarity, WeaponId, AmmoId } from '../shared/items.ts';
import type { LootZone } from '../shared/types.ts';
export const RARITY: Record<ItemId, Rarity> = {
  kestrel: 'common', bulldog: 'uncommon', wasp: 'common', hornet: 'uncommon', marsh: 'common', drake: 'rare', falcon: 'uncommon', sable: 'uncommon', heron: 'rare', osprey: 'rare', goshawk: 'epic', condor: 'legendary',
  light: 'common', shell: 'common', medium: 'common', heavy: 'common', reddot: 'common', scope2: 'uncommon', scope4: 'rare', scope8: 'epic', suppressor: 'rare', compensator: 'uncommon', extmag: 'uncommon', grip: 'uncommon',
  vest1: 'common', vest2: 'uncommon', vest3: 'epic', helmet1: 'common', helmet2: 'uncommon', helmet3: 'epic', pack1: 'common', pack2: 'uncommon', pack3: 'rare', bandage: 'common', medkit: 'rare', drink: 'common', syringe: 'rare', frag: 'uncommon', smoke: 'common',
};
/** Chances are multiplied by a number between these two: the first in the poorest places (heat 0), the second in the hottest (heat 1). */
export const HEAT: Record<Rarity, [number, number]> = { common: [1.2, 0.75], uncommon: [0.9, 1.15], rare: [0.45, 1.5], epic: [0.12, 2], legendary: [0, 1] };
export type Row = readonly [ItemId, number, number?, number?];
const bits: Row[] = [['reddot', 3], ['scope2', 2], ['extmag', 1.5], ['grip', 1.5], ['compensator', 1.2], ['suppressor', 0.8]];
export const LOOT: Record<LootZone, readonly Row[]> = {
  home: [['kestrel', 9], ['bulldog', 3], ['wasp', 7], ['hornet', 3], ['marsh', 7], ['falcon', 3], ['sable', 2.5], ['light', 8, 20, 40], ['shell', 4, 6, 12], ['medium', 4, 20, 30], ['heavy', 3, 10, 20], ['bandage', 11, 2, 5], ['drink', 6], ['medkit', 1.5], ['vest1', 6], ['helmet1', 6], ['pack1', 7], ['pack2', 2], ['smoke', 4], ['frag', 1.5], ...bits],
  shop: [['kestrel', 6], ['bulldog', 3], ['wasp', 7], ['hornet', 6], ['marsh', 4], ['falcon', 4.5], ['sable', 3], ['heron', 0.8], ['light', 8, 20, 40], ['shell', 3, 6, 12], ['medium', 6, 20, 30], ['heavy', 3, 10, 20], ['bandage', 8, 2, 5], ['drink', 9, 1, 2], ['medkit', 2], ['syringe', 0.8], ['vest1', 5], ['vest2', 2.5], ['helmet1', 5], ['helmet2', 2.5], ['pack1', 5], ['pack2', 4], ['pack3', 0.8], ['smoke', 5], ['frag', 2], ...bits, ['scope4', 0.8]],
  industry: [['wasp', 5], ['hornet', 6], ['marsh', 6], ['drake', 2.5], ['falcon', 6], ['sable', 6], ['osprey', 1], ['light', 5, 20, 40], ['shell', 5, 6, 12], ['medium', 7, 20, 30], ['heavy', 7, 10, 20], ['bandage', 6, 2, 5], ['drink', 5], ['medkit', 2], ['vest1', 4], ['vest2', 4], ['helmet1', 4], ['helmet2', 4], ['pack2', 5], ['pack3', 1.2], ['smoke', 5], ['frag', 4], ...bits, ['scope4', 1.2]],
  farm: [['kestrel', 5], ['bulldog', 6], ['wasp', 3], ['marsh', 11], ['sable', 3], ['osprey', 2], ['goshawk', 1.4], ['light', 5, 20, 40], ['shell', 9, 6, 14], ['heavy', 6, 10, 20], ['medium', 3, 20, 30], ['bandage', 9, 2, 5], ['drink', 5], ['medkit', 1.5], ['vest1', 6], ['helmet1', 6], ['pack1', 8], ['pack2', 2], ['smoke', 4], ['frag', 2], ...bits, ['scope4', 1]],
  medical: [['kestrel', 6], ['wasp', 6], ['hornet', 5], ['falcon', 1.5], ['light', 9, 20, 40], ['medium', 3, 20, 30], ['bandage', 20, 3, 6], ['drink', 12, 1, 3], ['medkit', 9], ['syringe', 5], ['vest1', 4], ['helmet1', 3], ['pack1', 4], ['pack2', 3], ['smoke', 5]],
  military: [['hornet', 4], ['drake', 3.5], ['falcon', 10], ['sable', 9], ['heron', 4.5], ['osprey', 4], ['goshawk', 2.4], ['light', 3, 30, 60], ['shell', 3, 8, 16], ['medium', 10, 30, 60], ['heavy', 10, 15, 30], ['bandage', 4, 2, 5], ['medkit', 3], ['syringe', 1.8], ['drink', 3], ['vest1', 2], ['vest2', 7], ['vest3', 1.8], ['helmet1', 2], ['helmet2', 7], ['helmet3', 1.8], ['pack2', 6], ['pack3', 3], ['frag', 6, 1, 2], ['smoke', 7], ...bits, ['scope4', 2.6], ['scope8', 1.2]],
  boathouse: [['kestrel', 7], ['bulldog', 4], ['wasp', 6], ['marsh', 8], ['sable', 2], ['light', 7, 20, 40], ['shell', 6, 6, 12], ['heavy', 4, 10, 20], ['bandage', 9, 2, 5], ['drink', 8], ['medkit', 1.5], ['vest1', 6], ['helmet1', 5], ['pack1', 7], ['pack2', 2], ['smoke', 5], ['frag', 2], ...bits],
  wild: [['kestrel', 6], ['marsh', 5], ['goshawk', 1], ['osprey', 1], ['light', 6, 20, 40], ['shell', 4, 6, 12], ['heavy', 4, 10, 20], ['bandage', 10, 1, 4], ['drink', 7], ['pack1', 4], ['smoke', 5], ['vest1', 3], ['helmet1', 3]],
};
/** Rounds in each pile that lies beside a weapon, and how many piles. */
export const WITH_WEAPON: Record<AmmoId, { count: number; piles: number }> = { light: { count: 30, piles: 2 }, shell: { count: 10, piles: 2 }, medium: { count: 30, piles: 2 }, heavy: { count: 20, piles: 2 } };
export const FULL_PILES = 0.55;            // chance of the second pile
export const FITTED = 0.16;                // chance that a weapon has something fitted, times 2 x heat
export const ITEMS_ON_MAP = 7000;          // stop once this many things lie about
export const FILLED = { poor: 0.55, rich: 0.8 } as const;   // share of the loot spots that hold something: in the poorest places (heat 0) and the hottest (heat 1)
/** Chance that a floor of a building surely has a weapon, and surely something to wear or a pack: heat 0, heat 1. Over 1 on purpose: both cities (heat 0.85 and more) are certain. Only floors with at least `spots` places for loot. */
export const FLOOR = { weapon: [0.4, 1.12], gear: [0.2, 1.15], spots: 2 } as const;
export const ARMED = { share: 0.14, least: 3, most: 22 } as const;   // weapons that every place must have: this share of its loot spots, within limits
/** What the guaranteed weapons are drawn from when a table has none. */
export const SPARE: readonly WeaponId[] = ['kestrel', 'wasp', 'marsh', 'falcon'];
/** Supply drops: one weapon, always with its best kit, and enough to change a fight. */
export const SUPPLY = {
  weapon: [['condor', 40], ['goshawk', 14], ['osprey', 16], ['heron', 16], ['drake', 14]] as readonly (readonly [WeaponId, number])[], sight: { condor: 'scope8', goshawk: 'scope8', osprey: 'scope4', heron: 'scope4', drake: 'reddot' } as Partial<Record<WeaponId, 'scope8' | 'scope4' | 'reddot'>>,
  ammo: { condor: 25, goshawk: 30, osprey: 50, heron: 60, drake: 32 } as Partial<Record<WeaponId, number>>, gear: [['vest3', 50], ['helmet3', 50]] as readonly (readonly [ItemId, number])[],
  extra: [['medkit', 25, 1, 2], ['syringe', 25, 1, 2], ['frag', 15, 2, 3], ['suppressor', 10], ['pack3', 15], ['drink', 10, 2, 3]] as readonly Row[], extras: 3,
} as const;
