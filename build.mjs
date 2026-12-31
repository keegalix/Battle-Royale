// Bundles the game into a folder: index.html, game.js, style.css and the fonts. node build.mjs [folder] [--dev]
import { build } from 'esbuild'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
export async function bundle(out, dev = false) {
  fs.mkdirSync(path.join(out, 'fonts'), { recursive: true });
  await build({ absWorkingDir: here, entryPoints: ['src/main.ts'], bundle: true, minify: !dev, sourcemap: dev ? 'inline' : false, format: 'iife', target: 'es2022', outfile: path.join(out, 'game.js'), legalComments: 'none', define: { __DEV__: String(dev) }, logLevel: 'error' });
  let css = '';
  for (const [family, pkg, weights] of [['Barlow', 'barlow', [500, 600]], ['Barlow Condensed', 'barlow-condensed', [600, 700]]]) for (const w of weights) { const f = `${pkg}-latin-${w}-normal.woff2`; fs.copyFileSync(path.join(here, 'node_modules/@fontsource', pkg, 'files', f), path.join(out, 'fonts', f)); css += `@font-face{font-family:"${family}";font-weight:${w};src:url(fonts/${f}) format("woff2")}\n`; }
  fs.writeFileSync(path.join(out, 'style.css'), css + ['style', 'ending', 'stats'].map(n => fs.readFileSync(path.join(here, `src/ui/${n}.css`), 'utf8')).join('\n')); fs.copyFileSync(path.join(here, 'src/page.html'), path.join(out, 'index.html'));
}
if (process.argv[1] === fileURLToPath(import.meta.url)) { const a = process.argv.slice(2), out = path.resolve(a.find(x => !x.startsWith('--')) || 'dist'); await bundle(out, a.includes('--dev')); console.log('built', out, (fs.statSync(path.join(out, 'game.js')).size / 1024).toFixed(0) + ' KB'); }
