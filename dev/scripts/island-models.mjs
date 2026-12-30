// Checks every outdoor model for holes and loose pieces and draws sheets of them.
//   node dev/scripts/island-models.mjs && node dev/run.mjs dev/scripts/island-models.mjs --app verification/island-models/app --size 1600x1000
// ONLY=crate,lamp picks some. SHEETS=0 leaves the pictures out. FAR=1 looks at the plain versions.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), app = path.join(here, '../../verification/island-models/app');
if (!process.versions.electron) { const { build } = await import('esbuild'), r = await build({ absWorkingDir: here, entryPoints: ['island-viewer.ts'], bundle: true, format: 'iife', target: 'es2022', write: false, define: { __DEV__: 'false' }, logLevel: 'error' }); fs.mkdirSync(app, { recursive: true }); fs.writeFileSync(path.join(app, 'index.html'), `<!doctype html><meta charset="utf-8"><style>body{margin:0;overflow:hidden}canvas{width:100vw;height:100vh}</style><canvas id="view"></canvas><script>${r.outputFiles[0].text.replace(/<\/script/gi, '<\\/script')}</script>`); console.log('made', app); }
export default async ({ ready, ev, shot, wait, log, ok }) => {
  await ready(); const all = await ev('isle.kinds'), list = process.env.ONLY ? process.env.ONLY.split(',') : all, far = !!process.env.FAR; let bad = 0, tris = 0;
  for (const v of far ? [0] : [0, 5]) { const r = await ev(`isle.check(${JSON.stringify(list)},${v},${far})`); for (const [k, q] of Object.entries(r)) { tris += v ? 0 : q.tris; if (q.worst > 0.05 || q.loose.length) { bad++; log('bad', k.padEnd(14), 'v' + v, 'inside showing', q.first + '% then', q.worst + '%', q.views[0] ? `from ${q.views[0].dir} near ${q.views[0].at}` : '', q.loose.length ? `| ${q.loose.length} loose: ` + q.loose.slice(0, 3).map(l => `${l.from}..${l.to}`).join('  ') : ''); } } }
  ok(!bad, `${list.length} models, ${bad} faults, ${tris} triangles in all`); if (process.env.SHEETS === '0') return;
  const N = 24; for (let i = 0; i < list.length; i += N) for (const [n, yaw, pitch] of [['front', Math.PI + 0.55, 0.5], ['back', 0.6, 0.75]]) { await ev(`isle.sheet(${JSON.stringify(list.slice(i, i + N))},6,${yaw},${pitch},15,${i / N},${far})`); await wait(80); await shot(`${far ? 'far-' : ''}${n}-${i / N}`, 1600); }
};
