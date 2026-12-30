// Where a bullet will be below the centre of a scope, from the same numbers that move the bullets. No browser code.
import { flight } from '../sim/weapons.ts';
const o = { time: 0, drop: 0 };
/** Pixels below the centre for a target `d` metres away. fov: whole vertical angle in degrees, half: half the height of the picture in pixels. */
export function dropAt(speed: number, d: number, fov: number, half: number) { flight(speed, d, o); return o.drop / d / Math.tan(fov * Math.PI / 360) * half; }
/** Marks in round steps, far enough apart to tell from each other. None when the drop is too small to see at this magnification. */
export function dropMarks(speed: number, fov: number, half: number, apart: number, most = 800): { d: number; y: number }[] {
  for (const step of [100, 200, 400]) if (dropAt(speed, step, fov, half) >= apart) { const l = []; for (let d = step; d <= most && l.length < 6; d += step) l.push({ d, y: dropAt(speed, d, fov, half) }); return l; } return [];
}
