// Puts the built game and the window code into desktop/out.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { bundle } from '../../build.mjs';
const desk = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), out = path.join(desk, 'out');
await bundle(out); for (const f of ['main.js', 'preload.cjs']) fs.copyFileSync(path.join(desk, 'src', f), path.join(out, f)); console.log('bundled into desktop/out');
