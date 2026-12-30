// STUB: ground only. To be replaced.
import type { Solid, SolidParts } from './parts.ts';
export function createCollision(p: SolidParts): Solid {
  return { floor: (x, _y, z) => p.ground(x, z), raycast: () => false, clear: () => true, cover: () => 0, pushOut: () => null,
    move(x, y, z, dx, dy, dz, _r, _h, o) { o.x = x + dx; o.z = z + dz; const g = p.ground(o.x, o.z); o.y = Math.max(g, y + dy); o.grounded = o.y <= g + 0.02; o.hitWall = o.hitHead = false; o.surface = 'grass'; return o; },
    setDoor(i, open) { p.doors[i].open = open; }, resetDoors() { for (const d of p.doors) d.open = false; } };
}
