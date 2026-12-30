// What the controller feels like: shots by weapon, hits, blasts, landings, crashes.
import type { WeaponId } from '../shared/items.ts';
import type { MatchState, Pawn, SimEvent, Surface } from '../shared/types.ts';
import type { GameInput } from '../shared/view.ts';
/** strong motor, weak motor, milliseconds */
export const KICK: Record<WeaponId, readonly [number, number, number]> = {
  kestrel: [0.12, 0.35, 60], bulldog: [0.55, 0.5, 120], wasp: [0.08, 0.3, 45], hornet: [0.12, 0.32, 50], marsh: [0.8, 0.5, 170], drake: [0.65, 0.5, 130], falcon: [0.2, 0.4, 60], sable: [0.3, 0.45, 70], heron: [0.4, 0.45, 100], osprey: [0.5, 0.5, 120], goshawk: [0.85, 0.6, 200], condor: [1, 0.9, 300],
};
/** Reads what happened this frame. me is the player, or null while watching someone else. */
export function feel(events: readonly SimEvent[], m: MatchState, me: Pawn | null, input: Pick<GameInput, 'rumble'>) {
  if (!me) return; const id = me.id;
  for (let i = 0; i < events.length; i++) {
    const e = events[i]; switch (e.k) {
      case 'shot': if (e.who === id) { const k = KICK[e.weapon]; input.rumble(k[0], k[1], k[2]); } break;
      case 'hit': if (e.who === id) { const p = Math.min(1, 0.3 + e.amount / 60); input.rumble(p, p * 0.7, 110 + e.amount * 2); } break;
      case 'boom': { const d = Math.hypot(e.x - me.pos.x, e.y - me.pos.y, e.z - me.pos.z); if (d < 45) { const p = 1 - d / 45; input.rumble(p, p * 0.8, 180 + 320 * p); } break; }
      case 'land': if (e.who === id) input.rumble(0.35, 0.2, 90); break;
      case 'melee': if (e.who === id && e.on !== 'air') { if (e.on === 'person') input.rumble(0.35, 0.5, 90); else input.rumble(0.25, 0.3, 70); } break;
      case 'roll': if (e.who === id) input.rumble(0.08, 0.22, 160); break;
      case 'splash': if (e.who === id) input.rumble(0.25, 0.35, 160); break;
      case 'chute': if (e.who === id) input.rumble(0.7, 0.4, 260); break;
      case 'exitPlane': if (e.who === id) input.rumble(0.4, 0.6, 350); break;
      case 'dry': if (e.who === id) input.rumble(0, 0.2, 30); break;
      case 'vehicle': if (e.who === id && (e.what === 'crash' || e.what === 'wreck')) { const p = e.what === 'wreck' ? 1 : Math.min(1, 0.25 + e.power * 0.75); input.rumble(p, p * 0.6, 120 + 200 * p); } break;
      case 'out': if (e.who === id) input.rumble(1, 1, 500); else if (e.by === id) input.rumble(0.15, 0.6, 140); break;
      default: }
  }
  // driving: tyres that slide and rough ground, felt as a faint hum. Short pieces, each renewed only while it lasts, so it is gone within a tenth of a second
  const v = me.state === 'vehicle' ? m.vehicles[me.vehicle] : undefined; if (!v || v.kind === 'boat' || v.health <= 0) { hum = -1; return; } if (m.time < hum && hum - m.time < 0.1) return;
  const pace = Math.abs(v.speed), ground = pace > 2 && v.comp.some(c => c > 0) ? ROUGH[m.world.surface(v.pos.x, v.pos.z)] ?? 0 : 0, slide = v.skid > 0.25 ? 0.24 * Math.min(1, v.skid) * Math.min(1, pace / 6) : 0, weak = Math.max(slide, ground * Math.min(1, pace / 16));
  if (weak > 0.02) { input.rumble(slide * 0.3, weak, 90); hum = m.time + 0.075; }
}
/** weak motor at full speed */
const ROUGH: Partial<Record<Surface, number>> = { grass: 0.1, dirt: 0.08, sand: 0.07, rock: 0.14 };
/** match time at which the next piece of the hum is due */
let hum = -1;
