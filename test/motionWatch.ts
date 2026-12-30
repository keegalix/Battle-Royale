// Watches every joint in every picture: used by motionPose.test.ts and motionStates.test.ts.
import { B, BONES } from '../src/render/models/people.ts';
import { rigOf } from '../src/render/characters.ts';
import type { Pawn } from '../src/shared/types.ts';
import { ok } from './check.ts';
import type { stageFor } from './motionStage.ts';
const NAMES = Object.entries(B), nameOf = (i: number) => NAMES.find(n => n[1] === i)![0];
/** watches every joint of the player in the world, and the camera */
export function watcher(fps: number) {
  const n = BONES + 2, was = new Float64Array(n * 12), was2 = new Float64Array(n * 12), now = new Float64Array(n * 12), worst = new Map<string, { v: number; what: string }>(); let seen = 0, nan = false;
  const note = (k: string, v: number, what: string) => { const o = worst.get(k); if (!o || v > o.v) worst.set(k, { v, what }); };
  return { worst, get nan() { return nan; }, restart() { seen = 0; }, look(st: ReturnType<typeof stageFor>, p: Pawn, what: string) {
    const r = rigOf(0), first = st.f.firstPerson; was2.set(was); was.set(now); if (first) { seen = 0; } else { for (let i = 0; i < BONES * 12; i++) now[i] = r.m[i]; for (let i = 0; i < 12; i++) now[BONES * 12 + i] = r.armed ? r.gun[i] : 0; }
    const e = st.camera.matrixWorld.elements, a = st.f.alpha, base = (BONES + 1) * 12, px = p.prev.x + (p.pos.x - p.prev.x) * a, py = p.prev.y + (p.pos.y - p.prev.y) * a, pz = p.prev.z + (p.pos.z - p.prev.z) * a; for (let i = 0; i < 3; i++) { now[base + i * 4] = e[i]; now[base + i * 4 + 1] = e[4 + i]; now[base + i * 4 + 2] = e[8 + i]; now[base + i * 4 + 3] = e[12 + i] - [px, 0, pz][i]; } if (!first) for (let b = 0; b <= BONES; b++) { now[b * 12 + 3] += px; now[b * 12 + 7] += py; now[b * 12 + 11] += pz; } { const c = Math.cos(p.intent.yaw), s = Math.sin(p.intent.yaw), x = now[base + 3], z = now[base + 11]; now[base + 3] = x * c - z * s; now[base + 11] = x * s + z * c; }
    for (let i = 0; i < now.length; i++) if (!Number.isFinite(now[i])) nan = true; if (!first) seen++; if (seen < 3) return;
    for (let b = 0; b < n; b++) { if (b === B.chute || b === B.outer || b === B.crown) continue; const o = b * 12, name = b === BONES ? 'weapon' : b > BONES ? 'camera' : nameOf(b); if (b === BONES && (!r.armed || was2[o] === 0 && was2[o + 5] === 0 || was[o] === 0 && was[o + 5] === 0)) continue;
      // a jump: the place it is at against the place it was heading for. 5.5 cm in 1/144 s is a change of speed of 8 m/s: a foot that lands after a jump does 5
      const j = Math.hypot(now[o + 3] - 2 * was[o + 3] + was2[o + 3], now[o + 7] - 2 * was[o + 7] + was2[o + 7], now[o + 11] - 2 * was[o + 11] + was2[o + 11]); let t1 = 0, t2 = 0; for (let k = 0; k < 11; k++) if (k % 4 !== 3) { t1 += now[o + k] * was[o + k]; t2 += was[o + k] * was2[o + k]; } const g1 = Math.acos(Math.max(-1, Math.min(1, (t1 - 1) / 2))), g2 = Math.acos(Math.max(-1, Math.min(1, (t2 - 1) / 2))); note(name + ' place', j, what); note(name + ' turn', Math.abs(g1 - g2), what); }
  } };
}
export const report = (w: ReturnType<typeof watcher>, name: string, place: number, turn: number) => { const bad = [...w.worst].filter(([k, o]) => o.v > (k.endsWith('place') ? place : turn)).sort((a, b) => b[1].v - a[1].v), top = (e: string) => [...w.worst].filter(k => k[0].endsWith(e)).sort((a, b) => b[1].v - a[1].v)[0]; ok(!bad.length && !w.nan, `${name}: no joint, weapon or camera jumps. Most ${(top('place')?.[1].v * 100).toFixed(1)} cm (${top('place')?.[0]}, ${top('place')?.[1].what}), ${top('turn')?.[1].v.toFixed(2)} rad (${top('turn')?.[0]}, ${top('turn')?.[1].what})${w.nan ? ' NOT A NUMBER' : ''}`); for (const [k, o] of bad.slice(0, 14)) console.log(`      ${k} ${o.v.toFixed(3)} at ${o.what}`); };
