// The whole chain from the simulation to the picture without a picture: match, camera, characters and first-person arms, drawn at any number of pictures per second. Other tests drive it and look at every joint.
import './motionDev.ts';
import * as THREE from 'three';
import type { Frame, Stage } from '../src/shared/view.ts';
import type { MatchState, SimEvent, World } from '../src/shared/types.ts';
import type { Match } from '../src/sim/match.ts';
import { createCameraRig } from '../src/render/cameras.ts';
import { createCharacters } from '../src/render/characters.ts';
import { createViewmodel } from '../src/render/viewmodel.ts';
export function stageFor(world: World, m: Match, fps: number, firstPerson = false) {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(70, 1.6, 0.08, 2000); scene.add(camera); const stage = { scene, camera, renderer: { getContext: () => ({ depthRange() {} }) } } as unknown as Stage, S: any = { fov: 70 };
  const rig = createCameraRig(world), people = createCharacters(stage, world), arms = createViewmodel(stage, world); people.reset?.(m as MatchState); arms.reset?.(m as MatchState); rig.reset(); rig.firstPerson = firstPerson; const me = m.pawns[0], dt = 1 / fps; let left = 0, t = 0;
  const f = { eye: camera.position, match: m, me, dt, t: 0, alpha: 0, zoom: 1, firstPerson, settings: S, paused: false } as unknown as Frame & { t: number; alpha: number; firstPerson: boolean; zoom: number };
  return { rig, camera, scene, f, dt, events: [] as SimEvent[], get time() { return t; },
    /** one picture: as many steps as are due, then everything that is drawn. before: called ahead of every step */
    picture(before?: () => void) { left += dt; t += dt; while (left >= 1 / 60 - 1e-9) { left -= 1 / 60; before?.(); m.step(); this.events.push(...m.events); m.events.length = 0; } f.alpha = Math.max(0, Math.min(1, left * 60)); f.t = t; rig.update(camera, m, me, f.alpha, dt, S); camera.updateMatrixWorld(); f.firstPerson = rig.firstPerson; f.zoom = rig.zoom; people.update(f); arms.update(f); },
    /** one picture that covers n steps of the simulation, as at a higher speed or after a hitch; the picture itself still lasts dt */
    pictureOf(n: number, before?: () => void) { t += dt; for (let k = 0; k < n; k++) { before?.(); m.step(); m.events.length = 0; } f.alpha = 0.5; f.t = t; rig.update(camera, m, f.me!, 0.5, dt, S); camera.updateMatrixWorld(); f.firstPerson = rig.firstPerson; f.zoom = rig.zoom; people.update(f); arms.update(f); } };
}
