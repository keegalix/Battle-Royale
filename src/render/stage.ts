// Renderer, camera, light and sky, and the resolution that adapts to hold the frame rate.
import * as THREE from 'three';
import { Glow } from './look/glow.js';
import { SkyView } from './look/sky.js';
import type { Stage, Settings } from '../shared/view.ts';

export interface StageCtl extends Stage { sky: any; ratio: number; auto: boolean; begin(hour: number): void; finish(dt: number, focus: THREE.Vector3, t: number): void; resize(): void; setQuality(q: Settings['quality']): void; cpu: number }
export function createStage(canvas: HTMLCanvasElement): StageCtl {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', stencil: false });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.info.autoReset = false;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(70, 1, 0.08, 5200), sky: any = new SkyView(renderer, scene), glow: any = new Glow(scene);
  scene.add(camera);
  let top = 1.5, low = 0.8, slow = 0, quick = 0;
  /** a new resolution waits for the next picture: changing it wipes the one just drawn */ let fresh = false;
  /** seconds of easy going before trying more pixels, and seconds since the last try. A try that fails makes the next one wait longer */ let patience = 12, since = 1e9;
  const S: StageCtl = {
    renderer, scene, camera, glow, sky, night: 0, lightDir: sky.dir, haze: sky.haze, amb: sky.amb, quality: 2, ratio: 1.25, auto: true, cpu: 0,
    unlit: (m, mist = 0) => sky.unlit(m, mist),
    begin(hour) { if (fresh) S.resize(); sky.clock.hour = hour; sky.apply(); S.night = sky.night; glow.begin(sky.night, false); },
    finish(dt, focus, t) {
      sky.update(t, focus, camera.position); glow.finish(dt, camera.position); const h = canvas.height; glow.scaleTo(h / (2 * Math.tan(camera.fov * Math.PI / 360)));
      renderer.info.reset(); renderer.render(scene, camera);
      if (!S.auto || document.hidden) return;
      // slower than the display for a while: fewer pixels. Easily fast enough for a longer while: more
      if (dt > 0.0185) { slow += dt; quick = 0; } else { slow = Math.max(0, slow - dt * 0.5); quick += dt; } since += dt;
      if (slow > 0.35 && S.ratio > low) { S.ratio = Math.max(low, S.ratio - 0.12); slow = 0; fresh = true; patience = since < 20 ? Math.min(120, patience * 2) : 12; since = 1e9; } else if (quick > patience && S.ratio < top) { S.ratio = Math.min(top, S.ratio + 0.06); quick = 0; fresh = true; since = 0; }
    },
    resize() { fresh = false; const w = innerWidth, h = innerHeight; renderer.setPixelRatio(S.ratio); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); },
    setQuality(q) { S.quality = q === 'low' ? 0 : q === 'medium' ? 1 : 2; S.auto = q === 'auto'; const d = devicePixelRatio || 1; top = Math.min(d, 1.5); low = Math.min(d, 0.8); S.ratio = Math.min(d, q === 'low' ? 0.8 : q === 'medium' ? 1.1 : q === 'high' ? 1.6 : 1.25); S.resize(); },
  };
  addEventListener('resize', () => S.resize()); S.resize(); return S;
}
