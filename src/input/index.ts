// STUB: keys and mouse only. To be replaced.
import { clamp } from '../shared/math.ts';
import type { GameInput, Settings } from '../shared/view.ts';
export function createInput(canvas: HTMLCanvasElement, s: Settings): GameInput {
  const K = new Set<string>(), P = new Set<string>(); let mx = 0, my = 0;
  addEventListener('keydown', e => { if (!e.repeat) P.add(e.code); K.add(e.code); }); addEventListener('keyup', e => K.delete(e.code));
  addEventListener('mousemove', e => { if (document.pointerLockElement === canvas) { mx += e.movementX; my += e.movementY; } });
  const k = (c: string) => K.has(c) ? 1 : 0, now = new Set<string>();
  return { device: 'keys', poll() { now.clear(); for (const c of P) now.add(c); P.clear(); }, apply(_m, _me, i) { i.mx = k('KeyD') - k('KeyA'); i.mz = k('KeyW') - k('KeyS'); i.sprint = !!k('ShiftLeft'); i.yaw -= mx * 0.0022 * s.mouse; i.pitch = clamp(i.pitch - my * 0.0022 * s.mouse, -1.5, 1.5); mx = my = 0; },
    ui: () => ({ up: false, down: false, left: false, right: false, ok: now.has('Enter'), back: now.has('Escape'), tabL: false, tabR: false, alt: false, alt2: false, scroll: 0, lx: 0, ly: 0 }), hit: n => now.has(n), held: n => K.has(n), label: n => n, rumble() {}, lock(on) { if (on) canvas.requestPointerLock()?.catch?.(() => {}); else document.exitPointerLock(); }, get locked() { return document.pointerLockElement === canvas; }, listen() {} };
}
