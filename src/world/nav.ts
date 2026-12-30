// STUB: straight lines. To be replaced.
import type { Nav, NavParts } from './parts.ts';
export function createNav(p: NavParts): Nav { return { findPath: (a, b) => ({ done: true, path: [a, b], step: () => true, cancel() {} }), nearestWalkable: (x, z) => ({ x, y: p.ground(x, z), z }) }; }
