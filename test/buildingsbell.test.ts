// The church bell is solid: shots and the camera stop at it. That the stairs below it can still be walked is tested in buildingswalk and navIsland.
import { ok } from './check.ts';
import { createWorld } from '../src/world/index.ts';
import type { RayHit } from '../src/shared/types.ts';
const w = createWorld(), h: RayHit = { t: 0, x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0, surface: 'grass', what: 'ground' }; let n = 0, stopped = 0;
for (const b of w.buildings) if (b.type === 'church') { n++; const bell = b.boxes.filter(q => q.surface === 'metal' && q.y > b.plot.y + 8).sort((p, q) => p.y - q.y)[0]; if (!bell) continue; if (w.raycast({ x: bell.x + 1.3, y: bell.y, z: bell.z }, { x: -1, y: 0, z: 0 }, 3, h, { sight: true }) && h.t < 1) stopped++; }
ok(n > 0 && stopped === n, `${stopped} of ${n} bells stop a ray`);
