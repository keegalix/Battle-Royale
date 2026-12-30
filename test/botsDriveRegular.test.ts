// Driving in five whole matches of regulars, and the same seed gives the same match with cars in it.
import { ok } from './check.ts';
import { hash, newMatch } from './botsLib.ts';
import { drives, w } from './botsDriveLib.ts';
const seen = drives('regular', [111, 112, 113, 114, 115]), m = newMatch(w, 111, 'regular'); while (m.phase !== 'over' && m.time < 1200) { m.step(); m.events.length = 0; } ok(hash(m) === seen[0], 'the same seed plays out the same');
