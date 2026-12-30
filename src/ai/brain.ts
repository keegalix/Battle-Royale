// STUB: wanders. To be replaced.
import { Rng } from '../shared/math.ts';
import type { BrainFactory } from '../shared/types.ts';
export const createBrain: BrainFactory = (_m, me, seed) => { const r = new Rng(seed); let t = 0; return { mood: 'wander', think(_m2, p, dt) { if ((t -= dt) < 0) { t = r.range(1, 4); me.intent.yaw = r.range(-3, 3); } p.intent.mz = 0.6; } }; };
