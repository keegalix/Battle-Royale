// Everything solid: turned boxes, door leaves, tree trunks and rocks in one grid of 4 m cells, plus the terrain. Used by people, bullets, cameras and vehicles.
// How it works: people are upright cylinders. Sideways they are pushed out of whatever is taller than a step; then the highest thing under their feet carries them.
// Nothing here allocates after createCollision.
import { HALF, STEP_UP, WORLD } from '../shared/constants.ts';
import type { Vec3 } from '../shared/math.ts';
import type { RayHit, Surface } from '../shared/types.ts';
import type { Solid, SolidParts } from './parts.ts';

const CELL = 4, N = WORLD / CELL, BUSH_CELL = 8, BN = WORLD / BUSH_CELL;
const STEEP = Math.tan(48 * Math.PI / 180);   // steeper terrain than this cannot be walked up and is slid down
const AIR_STEP = 0.15;                        // ledges this much above the feet still catch someone in the air
const LEAF = 0.035;                           // half the thickness of a door leaf
/** A downward move no larger than this counts as walking: the feet stay on stairs and slopes instead of leaving the ground. */
export const STICK = 0.02;
const BOX = 0, DOOR = 1, TREE = 2, ROCK = 3;
const WHAT = ['box', 'door', 'tree', 'rock'] as const;

/** Trunk radius by kind of tree and height. The drawing can use it so that what is seen is what stops bullets. */
export const trunkRadius = (kind: number, h: number) => kind === 3 ? 0 : Math.max(0.12, h * (kind === 1 ? 0.034 : kind === 2 ? 0.02 : 0.027));
/** A rock is solid as an upright cylinder of this radius from y - r to y + this height (times r). */
export const ROCK_SOLID = { r: 0.85, h: 0.7 } as const;
/** The compass directions of a door leaf: yaw follows the usual rule, 0 is -z and positive turns left. Open leaves have turned by 90 degrees. */
export const leafYaw = (d: { yaw: number; swing: number }, open: boolean) => d.yaw + (open ? d.swing * Math.PI / 2 : 0);

export function createCollision(p: SolidParts): Solid {
  const trunks = p.trees.filter(t => t.kind !== 3), bushes = p.trees.filter(t => t.kind === 3);
  const nb = p.boxes.length, nd = p.doors.length, total = nb + nd + trunks.length + p.rocks.length, F = () => new Float64Array(total);
  const X = F(), Z = F(), Y0 = F(), Y1 = F(), HX = F(), HZ = F(), C = F(), S = F(), kind = new Uint8Array(total), open = new Uint8Array(total), surf: Surface[] = new Array(total);
  const stamp = new Uint32Array(total); let mark = 0;
  const { ground, waterLevel } = p;

  p.boxes.forEach((b, i) => { X[i] = b.x; Z[i] = b.z; Y0[i] = b.y - b.hy; Y1[i] = b.y + b.hy; HX[i] = b.hx; HZ[i] = b.hz; C[i] = Math.cos(b.yaw); S[i] = Math.sin(b.yaw); kind[i] = BOX; open[i] = b.open ? 1 : 0; surf[i] = b.surface; });
  function layDoor(j: number) {
    const d = p.doors[j], i = nb + j, a = leafYaw(d, d.open), dx = -Math.sin(a), dz = -Math.cos(a);
    X[i] = d.x + dx * d.w / 2; Z[i] = d.z + dz * d.w / 2; Y0[i] = d.y; Y1[i] = d.y + d.h; HX[i] = d.w / 2; HZ[i] = LEAF; C[i] = dx; S[i] = -dz; kind[i] = DOOR; surf[i] = 'wood';
  }
  const doorAt = new Map<number, number>(); p.doors.forEach((d, j) => { doorAt.set(d.id, j); layDoor(j); });
  trunks.forEach((t, j) => { const i = nb + nd + j; X[i] = t.x; Z[i] = t.z; Y0[i] = t.y - 1; Y1[i] = t.y + t.h * 0.92; HX[i] = HZ[i] = trunkRadius(t.kind, t.h); kind[i] = TREE; surf[i] = 'wood'; });
  p.rocks.forEach((t, j) => { const i = nb + nd + trunks.length + j; X[i] = t.x; Z[i] = t.z; Y0[i] = t.y - t.r; Y1[i] = t.y + t.r * ROCK_SOLID.h; HX[i] = HZ[i] = t.r * ROCK_SOLID.r; kind[i] = ROCK; surf[i] = 'rock'; });

  // ---- grid: for each cell a run of object numbers in one long list
  const cellOf = (v: number) => { const c = Math.floor((v + HALF) / CELL); return c < 0 ? 0 : c >= N ? N - 1 : c; };
  const start = new Uint32Array(N * N + 1); let list = new Uint32Array(0);
  {
    const each = (i: number, put: (c: number) => void) => {
      let ex, ez, cx = X[i], cz = Z[i], turned = false;
      if (kind[i] === DOOR) { const d = p.doors[i - nb]; cx = d.x; cz = d.z; ex = ez = d.w + LEAF; } else if (kind[i] === BOX) { const c = Math.abs(C[i]), s = Math.abs(S[i]); ex = HX[i] * c + HZ[i] * s; ez = HX[i] * s + HZ[i] * c; turned = c > 0.01 && s > 0.01; } else ex = ez = HX[i];
      const x0 = cellOf(cx - ex), x1 = cellOf(cx + ex), z0 = cellOf(cz - ez), z1 = cellOf(cz + ez), pad = CELL / 2 * (Math.abs(C[i]) + Math.abs(S[i]));
      for (let gz = z0; gz <= z1; gz++) for (let gx = x0; gx <= x1; gx++) {
        if (turned) { const ox = (gx + 0.5) * CELL - HALF - cx, oz = (gz + 0.5) * CELL - HALF - cz; if (Math.abs(ox * C[i] - oz * S[i]) > HX[i] + pad || Math.abs(ox * S[i] + oz * C[i]) > HZ[i] + pad) continue; }
        put(gz * N + gx);
      }
    };
    for (let i = 0; i < total; i++) each(i, c => { start[c + 1]++; });
    for (let c = 0; c < N * N; c++) start[c + 1] += start[c];
    list = new Uint32Array(start[N * N]); const at = start.slice(); for (let i = 0; i < total; i++) each(i, c => { list[at[c]++] = i; });
  }
  // highest terrain in each cell, a little generous, so rays well above the ground need not feel for it
  const peak = new Float32Array(N * N);
  { const M = N * 2 + 1, h = new Float32Array(M * M); for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) h[j * M + i] = ground(i * 2 - HALF, j * 2 - HALF);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { let a = Infinity, b = -Infinity; for (let v = 0; v < 3; v++) for (let u = 0; u < 3; u++) { const y = h[(j * 2 + v) * M + i * 2 + u]; if (y < a) a = y; if (y > b) b = y; } peak[j * N + i] = b + (b - a) * 0.3 + 0.15; } }
  // bushes
  const bStart = new Uint32Array(BN * BN + 1), bStamp = new Uint32Array(bushes.length); let bList = new Uint32Array(0);
  const bR = new Float64Array(bushes.length), bY = new Float64Array(bushes.length); bushes.forEach((b, i) => { bR[i] = Math.max(0.5, b.h * 0.6); bY[i] = b.y + b.h * 0.45; });
  { const c8 = (v: number) => { const c = Math.floor((v + HALF) / BUSH_CELL); return c < 0 ? 0 : c >= BN ? BN - 1 : c; }, each = (i: number, put: (c: number) => void) => { const b = bushes[i], r = bR[i]; for (let z = c8(b.z - r); z <= c8(b.z + r); z++) for (let x = c8(b.x - r); x <= c8(b.x + r); x++) put(z * BN + x); };
    for (let i = 0; i < bushes.length; i++) each(i, c => { bStart[c + 1]++; }); for (let c = 0; c < BN * BN; c++) bStart[c + 1] += bStart[c];
    bList = new Uint32Array(bStart[BN * BN]); const at = bStart.slice(); for (let i = 0; i < bushes.length; i++) each(i, c => { bList[at[c]++] = i; }); }

  // ---- shared scratch
  let cand = new Int32Array(4096), nc = 0, pnx = 0, pnz = 0, pd = 0;
  function nextMark() { if (++mark === 0xffffffff) { stamp.fill(0); bStamp.fill(0); mark = 1; } return mark; }
  /** Collects what stops people near a rectangle. Open doors let them through. */
  function gather(x0: number, x1: number, z0: number, z1: number, y0: number, y1: number) {
    nc = 0; const m = nextMark(), a = cellOf(x0), b = cellOf(x1), c = cellOf(z0), d = cellOf(z1);
    for (let gz = c; gz <= d; gz++) for (let gx = a; gx <= b; gx++) { const g = gz * N + gx; for (let k = start[g], e = start[g + 1]; k < e; k++) { const i = list[k]; if (Y1[i] < y0 || Y0[i] > y1 || stamp[i] === m) continue; stamp[i] = m; if (kind[i] === DOOR && p.doors[i - nb].open) continue; if (nc === cand.length) { const n = new Int32Array(nc * 2); n.set(cand); cand = n; } cand[nc++] = i; } }
  }
  /** Does a circle touch object i? If so pnx, pnz, pd say which way and how far it has to go to be free. */
  function pen(i: number, x: number, z: number, r: number): boolean {
    const ox = x - X[i], oz = z - Z[i];
    if (kind[i] >= TREE) { const R = r + HX[i], q = ox * ox + oz * oz; if (q >= R * R) return false; const d = Math.sqrt(q); if (d < 1e-6) { pnx = 1; pnz = 0; pd = R; } else { pnx = ox / d; pnz = oz / d; pd = R - d; } return true; }
    const c = C[i], s = S[i], lx = ox * c - oz * s, lz = ox * s + oz * c, ax = (lx < 0 ? -lx : lx) - HX[i]; if (ax >= r) return false; const az = (lz < 0 ? -lz : lz) - HZ[i]; if (az >= r) return false;
    let nx = 0, nz = 0;
    if (ax > 0 && az > 0) { const q = ax * ax + az * az; if (q >= r * r) return false; const d = Math.sqrt(q); nx = (lx < 0 ? -ax : ax) / d; nz = (lz < 0 ? -az : az) / d; pd = r - d; }
    else if (ax > az) { nx = lx < 0 ? -1 : 1; pd = r - ax; } else { nz = lz < 0 ? -1 : 1; pd = r - az; }
    pnx = nx * c + nz * s; pnz = -nx * s + nz * c; return true;
  }
  const isWall = (i: number, y: number, step: number, h: number) => Y1[i] > y + step && Y0[i] < y + h - 0.001;
  function deepest(x: number, y: number, z: number, r: number, h: number, step: number, also: number) { let w = 0; for (let k = 0; k < nc; k++) { const i = cand[k]; if ((i === also || isWall(i, y, step, h)) && pen(i, x, z, r) && pd > w) w = pd; } return w; }

  const move: Solid['move'] = (x, y, z, dx, dy, dz, r, h, o) => {
    const walking = dy <= 0 && dy >= -STICK, step = walking ? STEP_UP : AIR_STEP, far = Math.hypot(dx, dz), n = Math.max(1, Math.ceil(far / 0.25), Math.ceil(Math.abs(dy) / 1.2)), ux = dx / n, uy = dy / n, uz = dz / n, stride = far / n;
    const pad = r + 0.25; gather((dx < 0 ? x + dx : x) - pad, (dx > 0 ? x + dx : x) + pad, (dz < 0 ? z + dz : z) - pad, (dz > 0 ? z + dz : z) + pad, y + Math.min(0, dy) - STEP_UP - 0.05, y + Math.max(0, dy) + h + STEP_UP + 0.05);
    let grounded = false, hitWall = false, hitHead = false, on = -1; const foot = r * 0.75;
    for (let q = 0; q < n; q++) {
      const sx = x, sz = z; x += ux; z += uz; let extra = -1, sup = -Infinity, g = 0;
      for (let round = 0; round < 2; round++) {
        // out of the walls. A few turns settle corners; if they do not, the last good place is kept
        let touched = false, more = true;
        for (let it = 0; it < 6 && more; it++) { more = false; for (let k = 0; k < nc; k++) { const i = cand[k]; if ((i === extra || isWall(i, y, step, h)) && pen(i, x, z, r)) { x += pnx * (pd + 1e-5); z += pnz * (pd + 1e-5); more = touched = true; } } }
        if (touched) hitWall = true;
        if (more && deepest(x, y, z, r, h, step, extra) > 0.004 && deepest(sx, y, sz, r, h, step, extra) < 0.02) { x = sx; z = sz; }
        // what is under the feet
        sup = -Infinity; on = -1; for (let k = 0; k < nc; k++) { const i = cand[k], t = Y1[i]; if (t > sup && t <= y + step + 1e-4 && i !== extra && kind[i] !== DOOR && pen(i, x, z, foot)) { sup = t; on = i; } }
        g = ground(x, z);
        // stepping up needs room for the head
        if (round === 0 && on >= 0 && sup > y + 0.01 && sup > g) { let low = false; for (let k = 0; k < nc && !low; k++) { const i = cand[k]; if (Y0[i] >= y + h - 0.001 && Y0[i] < sup + h - 0.001 && pen(i, x, z, r * 0.95)) low = true; } if (low) { extra = on; continue; } }
        break;
      }
      let steep = false;
      if (g >= sup) {
        sup = g; on = -1;
        if (y + uy <= g + 0.05) {
          let gx = (ground(x + 0.4, z) - g) / 0.4, gz = (ground(x, z + 0.4) - g) / 0.4, t = Math.hypot(gx, gz);
          if (t > STEEP) { gx /= t; gz /= t; const up = (ground(x + gx * 0.8, z + gz * 0.8) - ground(x - gx * 0.4, z - gz * 0.4)) / 1.2; if (up > STEEP) {
            steep = true; t = up; const climb = (x - sx) * gx + (z - sz) * gz; if (climb > 0) { x -= climb * gx; z -= climb * gz; hitWall = true; g = ground(x, z); }
            const ty = y + uy, deep = g - ty; if (deep > 0) { const k = 1 / (1 + t * t), slide = Math.min(0.5, deep * k * t); x -= gx * slide; z -= gz * slide; y = Math.max(ty + deep * k, ground(x, z)); } else y = ty;
          } }
        }
      }
      if (steep) grounded = false;
      else if (walking) { const d = sup - y; if (d >= -STEP_UP - 0.001) { const b = 0.025 / n + 1.25 * stride; y += d > b ? (on < 0 && d > STEP_UP ? d : b) : d < -b ? -b : d; grounded = true; } else { y += uy; grounded = false; } }
      else if (uy <= 0) { const ty = y + uy; if (ty <= sup) { y = sup; grounded = true; } else { y = ty; grounded = false; } }
      else {
        let ty = y + uy; for (let k = 0; k < nc; k++) { const i = cand[k], lim = Y0[i] - h; if (lim >= y - 0.02 && ty > lim && pen(i, x, z, r * 0.95)) { ty = Math.max(y, lim - 0.001); hitHead = true; } }
        y = ty < g ? g : ty; grounded = false;
      }
    }
    const lim = HALF - 3; o.x = x < -lim ? -lim : x > lim ? lim : x; o.z = z < -lim ? -lim : z > lim ? lim : z; o.y = y; o.grounded = grounded; o.hitWall = hitWall; o.hitHead = hitHead; if (grounded) o.surface = on >= 0 ? surf[on] : p.surface(o.x, o.z); return o;
  };

  const floor: Solid['floor'] = (x, y, z, reach = STEP_UP) => {
    let best = ground(x, z); const lim = y + reach, g = cellOf(z) * N + cellOf(x);
    for (let k = start[g], e = start[g + 1]; k < e; k++) { const i = list[k], t = Y1[i]; if (t <= best || t > lim || kind[i] === DOOR || kind[i] === TREE) continue; const ox = x - X[i], oz = z - Z[i]; if (kind[i] === ROCK ? ox * ox + oz * oz < HX[i] * HX[i] : Math.abs(ox * C[i] - oz * S[i]) <= HX[i] && Math.abs(ox * S[i] + oz * C[i]) <= HZ[i]) best = t; }
    return best;
  };

  // ---- rays
  let hitI = -1, hitT = 0, hnx = 0, hny = 0, hnz = 0;
  /** Nearest thing along the ray in hitT, hitI (-1 ground, -2 water). `any` stops at the first find. */
  function cast(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number, sight: boolean, water: boolean, any: boolean): boolean {
    let best = max, found = false, t = 0; const m = nextMark();
    // the part of the ray over the map
    const ix = Math.abs(dx) < 1e-9 ? 1e12 : 1 / dx, iz = Math.abs(dz) < 1e-9 ? 1e12 : 1 / dz;
    if (ox < -HALF || ox >= HALF || oz < -HALF || oz >= HALF) {
      if (Math.abs(dx) < 1e-9 ? (ox < -HALF || ox >= HALF) : false) return false; if (Math.abs(dz) < 1e-9 ? (oz < -HALF || oz >= HALF) : false) return false;
      let a = 0, b = max; if (Math.abs(dx) >= 1e-9) { const p0 = (-HALF - ox) * ix, p1 = (HALF - ox) * ix; a = Math.max(a, Math.min(p0, p1)); b = Math.min(b, Math.max(p0, p1)); } if (Math.abs(dz) >= 1e-9) { const p0 = (-HALF - oz) * iz, p1 = (HALF - oz) * iz; a = Math.max(a, Math.min(p0, p1)); b = Math.min(b, Math.max(p0, p1)); }
      if (a >= b) return false; t = a + 1e-6;
    }
    let cx = cellOf(ox + dx * t), cz = cellOf(oz + dz * t); const sx = dx > 0 ? 1 : -1, sz = dz > 0 ? 1 : -1, stepX = Math.abs(dx) < 1e-9 ? Infinity : CELL * Math.abs(ix), stepZ = Math.abs(dz) < 1e-9 ? Infinity : CELL * Math.abs(iz);
    let nextX = stepX === Infinity ? Infinity : ((cx + (dx > 0 ? 1 : 0)) * CELL - HALF - ox) * ix, nextZ = stepZ === Infinity ? Infinity : ((cz + (dz > 0 ? 1 : 0)) * CELL - HALF - oz) * iz;
    for (;;) {
      const t1 = Math.min(nextX, nextZ, best), ya = oy + dy * t, yb = oy + dy * t1, lo = ya < yb ? ya : yb, hi = ya < yb ? yb : ya, g = cz * N + cx;
      for (let k = start[g], e = start[g + 1]; k < e; k++) {
        const i = list[k]; if (Y1[i] < lo || Y0[i] > hi || stamp[i] === m) continue; stamp[i] = m; if (sight && open[i]) continue;
        const rx = ox - X[i], rz = oz - Z[i];
        if (kind[i] < TREE) {
          const c = C[i], s = S[i], lx = rx * c - rz * s, lz = rx * s + rz * c, vx = dx * c - dz * s, vz = dx * s + dz * c; let a = -Infinity, b = best, axis = 0;
          if (Math.abs(vx) < 1e-9) { if (Math.abs(lx) > HX[i]) continue; } else { const q = 1 / vx, w = HX[i] * Math.abs(q), n = -lx * q; a = n - w; if (n + w < b) b = n + w; }
          if (Math.abs(vz) < 1e-9) { if (Math.abs(lz) > HZ[i]) continue; } else { const q = 1 / vz, w = HZ[i] * Math.abs(q), n = -lz * q; if (n - w > a) { a = n - w; axis = 2; } if (n + w < b) b = n + w; }
          if (a > b) continue;
          if (Math.abs(dy) < 1e-9) { if (oy < Y0[i] || oy > Y1[i]) continue; } else { const q = 1 / dy, p0 = (Y0[i] - oy) * q, p1 = (Y1[i] - oy) * q, n = p0 < p1 ? p0 : p1, w = p0 < p1 ? p1 : p0; if (n > a) { a = n; axis = 1; } if (w < b) b = w; }
          if (a > b || a < -1e-4 || a >= best) continue;   // starting inside something does not count
          best = a < 0 ? 0 : a; found = true; hitI = i; if (any) return true;
          if (axis === 1) { hnx = hnz = 0; hny = dy > 0 ? -1 : 1; } else { const nx = axis === 0 ? (vx > 0 ? -1 : 1) : 0, nz = axis === 2 ? (vz > 0 ? -1 : 1) : 0; hnx = nx * c + nz * s; hnz = -nx * s + nz * c; hny = 0; }
        } else {
          const R = HX[i], A = dx * dx + dz * dz, B = rx * dx + rz * dz, Q = rx * rx + rz * rz - R * R;
          if (A > 1e-12 && Q > 0) { const D = B * B - A * Q; if (D > 0) { const a = (-B - Math.sqrt(D)) / A, y = oy + dy * a; if (a >= 0 && a < best && y >= Y0[i] && y <= Y1[i]) { best = a; found = true; hitI = i; if (any) return true; hnx = (rx + dx * a) / R; hnz = (rz + dz * a) / R; hny = 0; continue; } } }
          if (dy < 0 && oy > Y1[i]) { const a = (Y1[i] - oy) / dy, px = rx + dx * a, pz = rz + dz * a; if (a < best && px * px + pz * pz < R * R) { best = a; found = true; hitI = i; if (any) return true; hnx = hnz = 0; hny = 1; } }
        }
      }
      // terrain: feel along the ray where it is low. The steps shrink with the height above the ground
      if (lo < peak[g]) {
        const end = t1 < best ? t1 : best; let a = t, ha = oy + dy * a - ground(ox + dx * a, oz + dz * a);
        while (a < end) {
          let b = a + (ha > 0.6 ? ha < 4 ? ha : 4 : 0.6); if (b > end) b = end; const hb = oy + dy * b - ground(ox + dx * b, oz + dz * b);
          if (ha >= 0 && hb < 0) {
            let u = a, v = b, hu = ha, hv = hb; for (let k = 0; k < 8 && v - u > 0.004; k++) { const c = k & 1 ? (u + v) / 2 : u + (v - u) * hu / (hu - hv), hc = oy + dy * c - ground(ox + dx * c, oz + dz * c); if (hc >= 0) { u = c; hu = hc; } else { v = c; hv = hc; } }
            best = u; found = true; hitI = -1; if (any) return true; break;
          }
          a = b; ha = hb;
        }
      }
      if (water && dy < 0) { const e = Math.min(t1, best), c = (t + e) / 2, w = waterLevel(ox + dx * c, oz + dz * c); if (w > -1e6 && oy + dy * t >= w && oy + dy * e < w) { const a = (w - oy) / dy; if (a >= 0 && a < best && ground(ox + dx * a, oz + dz * a) < w) { best = a; found = true; hitI = -2; if (any) return true; } } }
      if (t1 >= best) break;
      if (nextX < nextZ) { t = nextX; nextX += stepX; cx += sx; if (cx < 0 || cx >= N) break; } else { t = nextZ; nextZ += stepZ; cz += sz; if (cz < 0 || cz >= N) break; }
    }
    hitT = best; return found;
  }
  const raycast: Solid['raycast'] = (o, d, max, out: RayHit, opts) => {
    if (!cast(o.x, o.y, o.z, d.x, d.y, d.z, max, !!opts?.sight, !!opts?.water, false)) return false;
    const x = out.x = o.x + d.x * hitT, z = out.z = o.z + d.z * hitT; out.t = hitT; out.y = o.y + d.y * hitT;
    if (hitI >= 0) { out.nx = hnx; out.ny = hny; out.nz = hnz; out.surface = surf[hitI]; out.what = WHAT[kind[hitI]]; }
    else if (hitI === -2) { out.nx = out.nz = 0; out.ny = 1; out.surface = 'water'; out.what = 'water'; }
    else { const gx = (ground(x + 0.3, z) - ground(x - 0.3, z)) / 0.6, gz = (ground(x, z + 0.3) - ground(x, z - 0.3)) / 0.6, l = 1 / Math.sqrt(1 + gx * gx + gz * gz); out.nx = -gx * l; out.ny = l; out.nz = -gz * l; out.surface = p.surface(x, z); out.what = 'ground'; }
    return true;
  };
  const clear: Solid['clear'] = (a, b) => { const x = b.x - a.x, y = b.y - a.y, z = b.z - a.z, l = Math.sqrt(x * x + y * y + z * z); return l < 0.03 || !cast(a.x, a.y, a.z, x / l, y / l, z / l, l - 0.02, true, false, true); };

  const cover: Solid['cover'] = (a: Vec3, b: Vec3) => {
    if (!bushes.length) return 0; const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, l = Math.sqrt(dx * dx + dy * dy + dz * dz); if (l < 0.1) return 0;
    const m = nextMark(), n = Math.ceil(l / 2.5), ux = dx / l, uy = dy / l, uz = dz / l; let sum = 0, last = -1;
    for (let q = 0; q <= n; q++) {
      const t = q / n, gx = Math.floor((a.x + dx * t + HALF) / BUSH_CELL), gz = Math.floor((a.z + dz * t + HALF) / BUSH_CELL); if (gx < 0 || gz < 0 || gx >= BN || gz >= BN) continue; const c = gz * BN + gx; if (c === last) continue; last = c;
      for (let k = bStart[c]; k < bStart[c + 1]; k++) { const i = bList[k]; if (bStamp[i] === m) continue; bStamp[i] = m; const s = bushes[i], rx = a.x - s.x, ry = a.y - bY[i], rz = a.z - s.z, B = rx * ux + ry * uy + rz * uz, D = B * B - (rx * rx + ry * ry + rz * rz - bR[i] * bR[i]); if (D <= 0) continue; const w = Math.sqrt(D), t0 = Math.max(0, -B - w), t1 = Math.min(l, -B + w); if (t1 > t0) { sum += (t1 - t0) / (bR[i] * 1.3); if (sum >= 1) return 1; } }
    }
    return sum;
  };

  // ---- vehicles: a turned box against everything, sideways only
  let bestD = 0, bestX = 0, bestZ = 0;
  /** One separating-axis test between the vehicle and object i. False if there is a gap along this axis; keeps the shallowest overlap. */
  function apart(ax: number, az: number, ox: number, oz: number, hx: number, hz: number, c: number, s: number, i: number) {
    const d = ox * ax + oz * az, ra = hx * Math.abs(c * ax - s * az) + hz * Math.abs(s * ax + c * az), rb = HX[i] * Math.abs(C[i] * ax - S[i] * az) + HZ[i] * Math.abs(S[i] * ax + C[i] * az), w = ra + rb - Math.abs(d);
    if (w < bestD) { bestD = w; const g = d < 0 ? -1 : 1; bestX = ax * g; bestZ = az * g; } return w > 0;
  }
  const pushOut: Solid['pushOut'] = (x, y, z, hx, hy, hz, yaw, out) => {
    const R = Math.hypot(hx, hz) + 0.6, c = Math.cos(yaw), s = Math.sin(yaw); gather(x - R, x + R, z - R, z + R, y - hy, y + hy); if (!nc) return null; let px = 0, pz = 0, any = false;
    for (let it = 0; it < 5; it++) {
      let more = false;
      for (let k = 0; k < nc; k++) {
        const i = cand[k]; if (Y1[i] <= y - hy || Y0[i] >= y + hy) continue; const ox = x + px - X[i], oz = z + pz - Z[i];
        if (kind[i] >= TREE) {
          const lx = -(ox * c - oz * s), lz = -(ox * s + oz * c), r = HX[i], qx = lx < -hx ? -hx : lx > hx ? hx : lx, qz = lz < -hz ? -hz : lz > hz ? hz : lz; let ex = qx - lx, ez = qz - lz, d = Math.hypot(ex, ez);
          if (d >= r) continue; if (d < 1e-6) { const a = hx - Math.abs(lx), b = hz - Math.abs(lz); if (a < b) { ex = lx < 0 ? 1 : -1; ez = 0; d = -a; } else { ex = 0; ez = lz < 0 ? 1 : -1; d = -b; } } else { ex /= d; ez /= d; }
          const w = r - d + 1e-4; px += (ex * c + ez * s) * w; pz += (-ex * s + ez * c) * w; more = any = true; continue;
        }
        bestD = Infinity; const c2 = C[i], s2 = S[i];
        if (!apart(c, -s, ox, oz, hx, hz, c, s, i) || !apart(s, c, ox, oz, hx, hz, c, s, i) || !apart(c2, -s2, ox, oz, hx, hz, c, s, i) || !apart(s2, c2, ox, oz, hx, hz, c, s, i)) continue;
        px += bestX * (bestD + 1e-4); pz += bestZ * (bestD + 1e-4); more = any = true;
      }
      if (!more) break;
    }
    if (!any) return null; out.x = px; out.y = 0; out.z = pz; return out;
  };

  const setDoor: Solid['setDoor'] = (id, to) => { const j = doorAt.get(id); if (j === undefined || p.doors[j].open === to) return; p.doors[j].open = to; layDoor(j); };
  return { floor, raycast, clear, cover, move, pushOut, setDoor, resetDoors() { for (const d of p.doors) setDoor(d.id, false); } };
}
