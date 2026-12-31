// Everything that flashes, smokes, flies about and splashes. The parts are in fx/: shots, impacts and explosions, smoke grenades, the edge of the circle, and the pools they are all made of.
import type { Frame, Layer, Stage } from '../shared/view.ts';
import type { World } from '../shared/types.ts';
import { createCircle } from './fx/circle.ts';
import { createClouds } from './fx/clouds.ts';
import { createConfetti } from './fx/confetti.ts';
import { MOST } from './fx/data.ts';
import { Marks, Rings } from './fx/ground.ts';
import { createImpacts } from './fx/impacts.ts';
import { Chips, Puffs } from './fx/pools.ts';
import { lump, rod } from './fx/shapes.ts';
import { createShots } from './fx/shots.ts';
import { gustAt, WIND } from './motion/wind.ts';

/** m/s at which smoke drifts in the strongest gust */
const AIR = 1.05;
declare const __DEV__: boolean;
export function createEffects(stage: Stage, world: World): Layer {
  const puffs = new Puffs(stage, lump(0), MOST.puffs[2]), chips = new Chips(stage, rod(), MOST.chips[2], (x, y, z) => world.floor(x, y, z, 0.1)), marks = new Marks(stage), rings = new Rings(stage), shots = createShots(stage, puffs, chips), hits = createImpacts(stage, world, puffs, chips, marks, rings), clouds = createClouds(stage, puffs), circle = createCircle(stage), confetti = createConfetti(stage, world);
  let told = false; const stats = { cost: 0, clear() { puffs.clear(); chips.clear(); marks.clear(); rings.clear(); } }; if (__DEV__) (window as unknown as { brFx: unknown }).brFx = stats;
  const onVehicle = (f: Frame, x: number, y: number, z: number) => { for (const v of f.match.vehicles) if ((v.pos.x - x) ** 2 + (v.pos.z - z) ** 2 < 9 && Math.abs(v.pos.y + 0.8 - y) < 2) return true; return false; };
  const events = (f: Frame) => {
    hits.begin(); for (let i = 0; i < f.events.length; i++) {
      const e = f.events[i]; switch (e.k) {
        case 'shot': shots.event(e, f); break; case 'reload': shots.reload(e.who, f); break;
        case 'impact': hits.bullet(e.x, e.y, e.z, e.nx, e.ny, e.nz, e.surface, f, 1, e.surface !== 'metal' || !onVehicle(f, e.x, e.y, e.z)); break;
        case 'hit': if (!(f.me && e.who === f.me.id && f.firstPerson)) hits.body(e.x, e.y, e.z, e.armour, e.broke, f); break;
        case 'melee': if (e.on === 'wall') { const p = f.match.pawns[e.who], dx = p.pos.x - e.x, dz = p.pos.z - e.z, l = Math.hypot(dx, dz) || 1; hits.bullet(e.x, e.y, e.z, dx / l, 0, dz / l, e.surface, f, 0.6); } break;
        case 'step': { const p = f.match.pawns[e.who]; if (p?.state === 'swim') hits.step(e.x, e.y, e.z, 'water', 0.5, f, 0, 0); else hits.step(e.x, e.y, e.z, e.surface, e.loud, f, p?.vel.x ?? 0, p?.vel.z ?? 0); break; }
        case 'land': case 'roll': if (world.waterLevel(e.x, e.z) < e.y + 0.05) hits.land(e.x, world.floor(e.x, e.y + 0.3, e.z, 0.3), e.z, world.surface(e.x, e.z), f); break;
        case 'splash': hits.splash(e.x, Math.max(e.y, world.waterLevel(e.x, e.z)), e.z, 2.6); break;
        case 'boom': hits.blast(e.x, e.y, e.z, f); break; case 'smoke': clouds.burst(e.x, e.y, e.z); break;
        case 'door': marks.wipe(e.x, e.y + 1.1, e.z, 1.7); break;
        case 'vehicle': /* a wreck explodes through 'boom' */ if (e.what === 'crash') hits.bullet(e.x, e.y + 0.5, e.z, 0, 1, 0, 'metal', f, 1 + e.power, false); break;
      }
    }
  };
  return {
    reset(m) { puffs.clear(); chips.clear(); marks.clear(); rings.clear(); shots.reset(m); clouds.reset(m); circle.reset(); confetti.clear(); },
    leave() { circle.reset(); confetti.clear(); },
    update(f) {
      // looks never stop a match: a fault is told once
      try {
        const t0 = __DEV__ ? performance.now() : 0, q = stage.quality, g = gustAt(f.eye.x, f.eye.z) * AIR, wx = WIND.value.x * g, wz = WIND.value.y * g; puffs.most = MOST.puffs[q]; chips.most = MOST.chips[q];
        events(f); shots.update(f, wx, wz); clouds.update(f); circle.update(f); puffs.update(f.dt, WIND.value.x * AIR, WIND.value.y * AIR, f.eye, f.t); chips.update(f.dt, wx, wz); marks.update(f.dt); rings.update(f.dt, f.t); confetti.update(f, wx, wz); if (__DEV__) stats.cost += (performance.now() - t0 - stats.cost) * 0.05;
      } catch (e) { if (!told) { told = true; console.error('effects:', e); } }
    },
  };
}
