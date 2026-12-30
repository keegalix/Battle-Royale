// What the simulation remembers about someone beyond what the contract shows, and small questions about people that every part asks.
import { EYE, HEIGHT } from '../shared/constants.ts';
import { dirFrom, type Vec3 } from '../shared/math.ts';
import type { Action, Pawn, Stance, WeaponInst } from '../shared/types.ts';
export interface Body {
  /** seconds until the next shot */ cool: number; /** a pull of the trigger that still waits to be answered, seconds */ want: number; /** shots in this burst */ burst: number; bloom: number; /** where the recoil is heading; kickYaw and kickPitch follow it */ kickP: number; kickY: number; /** trigger was down last step */ trigger: boolean;
  /** seconds until the weapon is up after a sprint */ out: number; sprinting: boolean; /** weapon slot held before grenades or empty hands */ last: 0 | 1 | 2;
  /** throwing: pin is out, waiting for the release */ pulled: boolean; soft: boolean;
  /** roll: stands up after it, seconds until the next, seconds a wish for one still counts, what to do as it ends */ rollUp: boolean; rollRest: number; rollWish: number; next: Action | null;
  /** blow: has landed, whom it is meant for (-1 nobody), seconds a wish for another still counts */ struck: boolean; foe: number; meleeWish: number;
  /** seconds left of a heavy landing */ heavy: number; /** seconds without a step */ still: number; coyote: number; wish: number; rest: number; /** slow while changing stance */ shift: number; turning: boolean;
  /** climbing over something: seconds gone, whole time, from and to */ vault: number; vaultT: number; vx0: number; vy0: number; vz0: number; vx1: number; vy1: number; vz1: number; /** speed going in and coming out, as shares of the way */ vin: number; vout: number;
  /** height of the feet when they jumped, NaN if they did not */ leap: number; /** out of the plane, seconds */ fell: number; /** when lastHurtBy was set */ credit: number; /** seconds outside the circle not yet paid for */ outside: number; drown: number; /** was standing before a climb; must stand up again when there is room */ stood: boolean; upAgain: boolean; /** has looked up since falling in, so looking down now means diving */ dive: boolean;
}
export const newBody = (): Body => ({ cool: 0, want: 0, burst: 0, bloom: 0, kickP: 0, kickY: 0, trigger: false, out: 0, sprinting: false, stood: true, upAgain: false, last: 0, pulled: false, soft: false, rollUp: false, rollRest: 0, rollWish: 0, next: null, struck: false, foe: -1, meleeWish: 0, heavy: 0, still: 0, coyote: 0, wish: 0, rest: 0, shift: 0, turning: false, vault: -1, vaultT: 0, vx0: 0, vy0: 0, vz0: 0, vx1: 0, vy1: 0, vz1: 0, vin: 0, vout: 0, leap: NaN, fell: 0, credit: -1e9, outside: 0, drown: 0, dive: false });
export const heightOf = (s: Stance) => HEIGHT[s];
/** Height of the eyes above pos. */
export const eyeHeight = (p: Pawn) => p.state === 'swim' ? EYE.swim : p.state === 'vehicle' ? 1.2 : EYE[p.stance];
export const eyeOf = (p: Pawn, o: Vec3): Vec3 => { o.x = p.pos.x; o.y = p.pos.y + eyeHeight(p); o.z = p.pos.z; return o; };
/** Where a shot would go right now, spread left out: the look plus the recoil. The camera must look this way too. */
export const aimDir = (p: Pawn, o: Vec3): Vec3 => dirFrom(p.yaw + p.kickYaw, p.pitch + p.kickPitch, o);
export const weaponOf = (p: Pawn): WeaponInst | null => p.held >= 0 && p.held < 3 ? p.inv.weapons[p.held as 0 | 1 | 2] : null;
export const aliveP = (p: Pawn) => p.state !== 'dead';
export const inAir = (p: Pawn) => p.state === 'plane' || p.state === 'freefall' || p.state === 'chute';
/** Hands are free for weapons, healing and picking things up. */
export const onFoot = (p: Pawn) => p.state === 'ground';
