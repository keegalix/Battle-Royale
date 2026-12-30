// One wind for the whole island: everything that sways, flaps or drifts asks here, so a gust crosses a field, reaches the trees behind it and then the flag. The direction comes from the match, the gusts travel with it.
// characters.ts calls `blow` once a picture. In a shader: add WIND_GLSL to the declarations and windOn(shader) for its values. In code: gustAt(x, z) and WIND.
import { Vector4 } from 'three';
import type { Frame } from '../../shared/view.ts';
/** x, z of the direction it blows to (length 1), how strong 0..1, seconds */
export const WIND = { value: new Vector4(1, 0, 0.6, 0) };
/** People who push plants aside, the nearest ones: x, z, radius in m, how hard 0..1. Unused places have no strength */
export const PUSHERS = 8, PUSH = { value: Array.from({ length: PUSHERS }, () => new Vector4(0, 0, 1, 0)) };
/** Values for a material that uses WIND_GLSL. Call it in onBeforeCompile */
export const windOn = (s: { uniforms: Record<string, unknown> }) => { s.uniforms.wind = WIND; s.uniforms.pushers = PUSH; };
export const WIND_GLSL = `
uniform vec4 wind, pushers[${PUSHERS}];
/** how hard it blows at a place, 0..1: slow waves that travel with the wind, bent so that they are no straight lines */
float gustAt(vec2 p) { float a = dot(p, wind.xy), b = dot(p, vec2(-wind.y, wind.x)); float g = .5 + .5 * sin(a * .055 - wind.w * .95 + 1.4 * sin(b * .031 + wind.w * .11)); return wind.z * (.3 + .7 * g * (.75 + .25 * sin(a * .17 - wind.w * 2.1 + b * .09))); }
/** metres that something h high and rooted at p leans over: with the wind, trembling a little. soft: 1 grass, 0.1 a trunk */
vec2 sway(vec2 p, float h, float soft) { float g = gustAt(p), t = sin(wind.w * 2.3 + dot(p, vec2(.9, 1.3))) * .35 + sin(wind.w * 3.9 + dot(p, vec2(2.1, -1.7))) * .15; return (wind.xy * (g * .8 + g * t) + vec2(-wind.y, wind.x) * g * t * .4) * h * h * soft; }
/** x, z: how far people push the top of something rooted at p aside, z: how much it is pressed down, 0..1 */
vec3 pushed(vec2 p) { vec3 o = vec3(0.); for (int i = 0; i < ${PUSHERS}; i++) { vec4 q = pushers[i]; vec2 d = p - q.xy; float l = length(d), k = q.w * (1. - smoothstep(q.z * .35, q.z, l)); o.xy += d / max(l, .05) * k; o.z = max(o.z, k); } return o; }
/** cloth fixed along one side: metres sideways at free metres from that side */
float flap(vec2 p, float free) { float g = gustAt(p); return sin(free * 4.2 - wind.w * (5. + 4. * wind.z) + p.x) * free * (.05 + .16 * g); }
`;
/** the same as in the shader, for smoke, sound, windmills and anything moved in code */
export function gustAt(x: number, z: number): number { const w = WIND.value, a = x * w.x + z * w.y, b = z * w.x - x * w.y, g = 0.5 + 0.5 * Math.sin(a * 0.055 - w.w * 0.95 + 1.4 * Math.sin(b * 0.031 + w.w * 0.11)); return w.z * (0.3 + 0.7 * g * (0.75 + 0.25 * Math.sin(a * 0.17 - w.w * 2.1 + b * 0.09))); }

const dist = new Float64Array(PUSHERS);
/** Once a picture, before anything is drawn: direction and time, and the eight people nearest to the eye who stand among plants */
export function blow(f: Frame) {
  const m = f.match, v = (m as unknown as { wind?: { x: number; z: number } }).wind, w = WIND.value, l = v ? Math.hypot(v.x, v.z) : 0; if (v && l > 1e-6) { w.x = v.x / l; w.y = v.z / l; } w.z = 0.62 + 0.18 * Math.sin(f.t * 0.05); w.w = f.t;
  dist.fill(45 * 45); const P = PUSH.value; for (const q of P) q.w = 0; const ex = f.eye.x, ez = f.eye.z;
  for (const p of m.pawns) {
    if (p.state !== 'ground' && p.state !== 'vehicle' || !p.grounded && p.state === 'ground') continue; const x = p.prev.x + (p.pos.x - p.prev.x) * f.alpha, z = p.prev.z + (p.pos.z - p.prev.z) * f.alpha, d = (x - ex) * (x - ex) + (z - ez) * (z - ez); let k = PUSHERS - 1; if (d >= dist[k]) continue;
    for (; k > 0 && dist[k - 1] > d; k--) { dist[k] = dist[k - 1]; P[k].copy(P[k - 1]); } dist[k] = d; const car = p.state === 'vehicle', v = Math.hypot(p.vel.x, p.vel.z); P[k].set(x, z, car ? 1.9 : p.stance === 'prone' ? 1.15 : 0.7 + Math.min(0.25, v * 0.04), car ? 1 : p.stance === 'prone' ? 0.95 : 0.6 + Math.min(0.3, v * 0.06));
  }
}
