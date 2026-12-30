// Names and ids of everything that can be carried. Behaviour (damage, recoil...) is in src/sim/weaponStats.ts, odds in src/sim/lootTables.ts.
export const RARITIES = ['common', 'uncommon', 'rare', 'epic', 'legendary'] as const;
export type Rarity = typeof RARITIES[number];
export const RARITY_COLOR: Record<Rarity, string> = { common: '#b9b3a4', uncommon: '#7f9f4c', rare: '#4f8fae', epic: '#a0608f', legendary: '#e0a030' };

export const WEAPONS = ['kestrel', 'bulldog', 'wasp', 'hornet', 'marsh', 'drake', 'falcon', 'sable', 'heron', 'osprey', 'goshawk', 'condor'] as const;
export type WeaponId = typeof WEAPONS[number];
export type WeaponClass = 'pistol' | 'smg' | 'shotgun' | 'rifle' | 'marksman' | 'sniper';
export const AMMO = ['light', 'shell', 'medium', 'heavy'] as const;
export type AmmoId = typeof AMMO[number];
export const ATTACHMENTS = ['reddot', 'scope2', 'scope4', 'scope8', 'suppressor', 'compensator', 'extmag', 'grip'] as const;
export type AttachmentId = typeof ATTACHMENTS[number];
export type AttachSlot = 'sight' | 'muzzle' | 'mag' | 'grip';
export const GEAR = ['vest1', 'vest2', 'vest3', 'helmet1', 'helmet2', 'helmet3', 'pack1', 'pack2', 'pack3'] as const;
export type GearId = typeof GEAR[number];
export const HEALS = ['bandage', 'medkit', 'drink', 'syringe'] as const;
export type HealId = typeof HEALS[number];
export const THROWABLES = ['frag', 'smoke'] as const;
export type ThrowId = typeof THROWABLES[number];
export type ItemId = WeaponId | AmmoId | AttachmentId | GearId | HealId | ThrowId;
export type ItemKind = 'weapon' | 'ammo' | 'attachment' | 'gear' | 'heal' | 'throwable';

export interface WeaponInfo { name: string; cls: WeaponClass; ammo: AmmoId; look: string }
export const WEAPON_INFO: Record<WeaponId, WeaponInfo> = {
  kestrel: { name: 'Kestrel 9', cls: 'pistol', ammo: 'light', look: 'compact square-slide pistol' },
  bulldog: { name: 'Bulldog .44', cls: 'pistol', ammo: 'heavy', look: 'chunky long-barrel revolver' },
  wasp: { name: 'Wasp', cls: 'smg', ammo: 'light', look: 'stubby machine pistol, magazine in the grip, wire stock' },
  hornet: { name: 'Hornet K', cls: 'smg', ammo: 'light', look: 'slim SMG, curved magazine ahead of the trigger' },
  marsh: { name: 'Marsh 12', cls: 'shotgun', ammo: 'shell', look: 'pump shotgun with wooden stock and tube magazine' },
  drake: { name: 'Drake Auto', cls: 'shotgun', ammo: 'shell', look: 'blocky automatic shotgun with drum magazine' },
  falcon: { name: 'Falcon AR', cls: 'rifle', ammo: 'medium', look: 'modern carbine with carry rail and straight magazine' },
  sable: { name: 'Sable 7', cls: 'rifle', ammo: 'heavy', look: 'wood-furnished rifle with banana magazine' },
  heron: { name: 'Heron DMR', cls: 'marksman', ammo: 'medium', look: 'long semi-automatic rifle, ventilated handguard' },
  osprey: { name: 'Osprey', cls: 'marksman', ammo: 'heavy', look: 'classic wooden semi-automatic battle rifle' },
  goshawk: { name: 'Goshawk', cls: 'sniper', ammo: 'heavy', look: 'bolt-action rifle, green thumbhole stock' },
  condor: { name: 'Condor .50', cls: 'sniper', ammo: 'heavy', look: 'huge rifle with box muzzle brake and bipod; supply drops only' },
};
export const ITEM_NAME: Record<ItemId, string> = {
  ...(Object.fromEntries(WEAPONS.map(w => [w, WEAPON_INFO[w].name])) as Record<WeaponId, string>),
  light: 'Light ammo', shell: 'Shells', medium: 'Medium ammo', heavy: 'Heavy ammo',
  reddot: 'Red dot sight', scope2: '2x scope', scope4: '4x scope', scope8: '8x scope', suppressor: 'Suppressor', compensator: 'Compensator', extmag: 'Extended magazine', grip: 'Foregrip',
  vest1: 'Light vest', vest2: 'Field vest', vest3: 'Heavy vest', helmet1: 'Cap helmet', helmet2: 'Field helmet', helmet3: 'Heavy helmet', pack1: 'Small backpack', pack2: 'Backpack', pack3: 'Large backpack',
  bandage: 'Bandage', medkit: 'Medkit', drink: 'Energy drink', syringe: 'Adrenaline', frag: 'Frag grenade', smoke: 'Smoke grenade',
};
export const ATTACH_SLOT: Record<AttachmentId, AttachSlot> = { reddot: 'sight', scope2: 'sight', scope4: 'sight', scope8: 'sight', suppressor: 'muzzle', compensator: 'muzzle', extmag: 'mag', grip: 'grip' };
const KINDS = new Map<ItemId, ItemKind>([...WEAPONS.map(i => [i, 'weapon'] as const), ...AMMO.map(i => [i, 'ammo'] as const), ...ATTACHMENTS.map(i => [i, 'attachment'] as const), ...GEAR.map(i => [i, 'gear'] as const), ...HEALS.map(i => [i, 'heal'] as const), ...THROWABLES.map(i => [i, 'throwable'] as const)]);
export const kindOf = (id: ItemId): ItemKind => KINDS.get(id)!;
export const isWeapon = (id: ItemId): id is WeaponId => kindOf(id) === 'weapon';
