export const TICK = 1 / 60;             // the simulation always steps by this much
export const WORLD = 2048;              // metres, square. x and z run from -1024 to 1024
export const HALF = WORLD / 2;
export const CHUNK = 128;               // terrain, buildings and foliage are grouped in 16 x 16 of these
export const SEA = 0;                   // sea level. The river and lake have their own level, see World.waterLevel
export const PLAYERS = 50;
export const GRAVITY = 9.81;

// people
export const RADIUS = 0.35;             // capsule
export const HEIGHT = { stand: 1.8, crouch: 1.25, prone: 0.55, swim: 0.6 } as const;
export const EYE = { stand: 1.65, crouch: 1.1, prone: 0.35, swim: 0.35 } as const;
export const STEP_UP = 0.45;            // walked up without jumping. Stairs are boxes of at most 0.22 high
export const MAX_HEALTH = 100;
export const SWIM_DEPTH = 1.25;         // deeper than this and people swim

// buildings
export const STOREY = 3.2;              // floor to floor
export const DOOR = { w: 1.2, h: 2.2 } as const;

// airdrop
export const PLANE_ALTITUDE = 380;      // above sea level
export const PLANE_SPEED = 62;
export const CHUTE_AUTO = 90;           // metres above ground where the parachute opens by itself
