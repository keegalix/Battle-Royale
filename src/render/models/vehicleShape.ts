// The measures of every vehicle, for the models, the physics, the cameras and the driver. Plain numbers: no three.js here, so src/sim may import it.
// Metres. The origin of a car is on the ground under its middle when it stands at rest, that of the boat on the waterline. -z is forwards, x is right.
import type { VehicleKind } from '../../shared/types.ts';
import type { Vec3 } from '../../shared/math.ts';
export interface VehicleShape {
  /** half sizes of the collision box and how high its middle is */ hx: number; hy: number; hz: number; cy: number;
  /** wheels: front left, front right, back left, back right; middle of the hub at rest */ wheelR: number; wheelW: number; wheels: Vec3[]; /** Vehicle.comp in metres: 0 hangs free, `sag` at rest, `travel` fully pressed. hub height = wheels[i].y + comp[i] - sag */ sag: number; travel: number;
  /** hips of the driver */ seat: Vec3; /** eye for the first-person camera */ eye: Vec3; /** what a chase camera looks at, and how far behind it stays */ look: Vec3; chase: number;
  /** middle and radius of the steering wheel, how much it leans back */ helm: Vec3 & { r: number; tilt: number };
  headlights: Vec3[]; tail: Vec3[]; exhaust: Vec3; /** where someone gets out, left side */ door: Vec3; /** engine, where smoke comes from */ engine: Vec3; /** kg, as a hint */ mass: number;
}
const w = (x: number, y: number, zf: number, zr: number): Vec3[] => [{ x: -x, y, z: zf }, { x, y, z: zf }, { x: -x, y, z: zr }, { x, y, z: zr }], v = (x: number, y: number, z: number): Vec3 => ({ x, y, z });
export const VEHICLE_SHAPE: Record<VehicleKind, VehicleShape> = {
  hatch: { hx: 0.84, hy: 0.62, hz: 1.9, cy: 0.8, wheelR: 0.3, wheelW: 0.2, wheels: w(0.71, 0.3, -1.2, 1.18), sag: 0.09, travel: 0.2, seat: v(-0.36, 0.44, 0.13), eye: v(-0.36, 1.17, -0.02), look: v(0, 1.35, 0), chase: 6, helm: { ...v(-0.36, 0.8, -0.37), r: 0.18, tilt: 0.42 }, headlights: [v(-0.58, 0.67, -1.86), v(0.58, 0.67, -1.86)], tail: [v(-0.68, 0.8, 1.84), v(0.68, 0.8, 1.84)], exhaust: v(0.45, 0.24, 1.92), door: v(-1.45, 0, 0.1), engine: v(0, 0.85, -1.35), mass: 950 },
  pickup: { hx: 0.92, hy: 0.7, hz: 2.36, cy: 0.98, wheelR: 0.37, wheelW: 0.25, wheels: w(0.77, 0.37, -1.52, 1.42), sag: 0.12, travel: 0.28, seat: v(-0.4, 0.74, -0.18), eye: v(-0.4, 1.47, -0.33), look: v(0, 1.7, 0), chase: 7.2, helm: { ...v(-0.4, 1.1, -0.68), r: 0.19, tilt: 0.42 }, headlights: [v(-0.7, 0.92, -2.32), v(0.7, 0.92, -2.32)], tail: [v(-0.83, 0.94, 2.35), v(0.83, 0.94, 2.35)], exhaust: v(0.6, 0.32, 2.3), door: v(-1.55, 0, -0.2), engine: v(0, 1.1, -1.7), mass: 1700 },
  fourby: { hx: 0.92, hy: 0.76, hz: 2.05, cy: 1.08, wheelR: 0.41, wheelW: 0.28, wheels: w(0.77, 0.41, -1.28, 1.26), sag: 0.14, travel: 0.32, seat: v(-0.4, 0.82, 0.02), eye: v(-0.4, 1.55, -0.13), look: v(0, 1.8, 0), chase: 6.8, helm: { ...v(-0.4, 1.17, -0.48), r: 0.19, tilt: 0.38 }, headlights: [v(-0.6, 1.02, -1.96), v(0.6, 1.02, -1.96)], tail: [v(-0.8, 0.98, 2.0), v(0.8, 0.98, 2.0)], exhaust: v(-0.55, 0.4, 2.0), door: v(-1.55, 0, 0), engine: v(0, 1.2, -1.45), mass: 1600 },
  boat: { hx: 1.1, hy: 0.6, hz: 3.0, cy: 0.35, wheelR: 0, wheelW: 0, wheels: [], sag: 0, travel: 0, seat: v(0.42, 0.62, 0.62), eye: v(0.42, 1.36, 0.46), look: v(0, 1.5, 0), chase: 8.5, helm: { ...v(0.42, 1.0, 0.12), r: 0.18, tilt: 0.5 }, headlights: [v(0, 0.75, -2.75)], tail: [v(0, 1.5, 2.3)], exhaust: v(0, -0.2, 3.2), door: v(-1.7, 0, 0.6), engine: v(0, 0.75, 2.85), mass: 900 },
};
