// SEAM, to be filled by the supply agent: the AC-130 comes back with a crate under a parachute.
// To use: rollSupply(m.rng.supply) from loot.ts for the contents, m.addCrate({ kind: 'supply', falling: true, ... }), and m.plane with purpose 'supply' (the first flight has ended when m.plane.active is false).
import type { Match } from './match.ts';
export function stepSupply(_m: Match) {}
