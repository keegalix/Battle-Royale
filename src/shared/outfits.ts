// The special forces units people play as. Looks only: no unit is stronger, faster or harder to see on purpose. The user asked for these.
// Pawn.skin picks the look: skin % OUTFITS.length is the unit, Math.floor(skin / OUTFITS.length) varies face, skin tone and small details within it.
export const OUTFITS = [
  { id: 'seal',  name: 'Navy SEAL',     country: 'United States',  look: 'sand and brown desert camouflage, high-cut helmet with ear cups and raised four-tube night goggles, beard, shemagh; cap without a helmet' },
  { id: 'gign',  name: 'GIGN',          country: 'France',         look: 'midnight blue assault suit, balaclava, heavy rounded helmet with thick raised visor' },
  { id: 'sas',   name: 'SAS',           country: 'United Kingdom', look: 'all-black assault kit, hood and black gas mask with round lenses, leg holster' },
  { id: 'fbi',   name: 'FBI HRT',       country: 'United States',  look: 'plain olive green flight suit, green helmet with goggles, bold yellow FBI letters on the back and chest; navy cap without a helmet' },
  { id: 'gsg9',  name: 'GSG 9',         country: 'Germany',        look: 'dark grey-green suit, grey helmet with clear visor, knee pads' },
  { id: 'alpha', name: 'Alpha Group',   country: 'Russia',         look: 'dark green pixel camouflage, bulky steel helmet with narrow-window visor' },
  { id: 'jtf2',  name: 'JTF2',          country: 'Canada',         look: 'green woodland pixel camouflage, light helmet, half-face mask' },
  { id: 'sasr',  name: 'SASR',          country: 'Australia',      look: 'khaki and green camouflage, floppy bush hat, sunglasses, rolled sleeves' },
  { id: 'recce', name: 'Recces',        country: 'South Africa',   look: 'brown and olive soldier-pattern camouflage, bush hat or maroon beret, chest rig, rolled sleeves' },
  { id: 'grom',  name: 'GROM',          country: 'Poland',         look: 'grey-tan multi-terrain camouflage, tan high-cut helmet, neck gaiter' },
  { id: 'gis',   name: 'GIS',           country: 'Italy',          look: 'black and dark blue suit, balaclava, black helmet, red trouser stripe' },
  { id: 'sfgp',  name: 'Special Forces Group', country: 'Japan',   look: 'dark green and brown spotted camouflage, balaclava, olive helmet with cover' },
] as const;
export type OutfitId = typeof OUTFITS[number]['id'];
