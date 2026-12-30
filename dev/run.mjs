// Runs the real game in Electron and drives it. Always silent, always ignores a connected controller.
//   node dev/run.mjs dev/scripts/some.mjs [--out verification/some] [--size 1280x800] [--uncapped] [--app path/to/built/folder]
// Only one run at a time on this Mac: others wait their turn.
import { spawn, spawnSync } from 'node:child_process'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
import { bundle } from '../build.mjs';
const here = path.dirname(fileURLToPath(import.meta.url)), a = process.argv.slice(2), opt = (n, d) => { const i = a.indexOf('--' + n); return i < 0 ? d : a[i + 1]; };
const script = path.resolve(a[0] || path.join(here, 'scripts/smoke.mjs')), name = path.basename(script, '.mjs'), out = path.resolve(opt('out', path.join(here, '../verification', name)));
const app = opt('app', null) && path.resolve(opt('app', null)) || fs.mkdtempSync(path.join(os.tmpdir(), 'br-')); if (!opt('app', null)) await bundle(app, true); fs.mkdirSync(out, { recursive: true });
const user = fs.mkdtempSync(path.join(os.tmpdir(), 'br-user-')), gone = d => { try { fs.rmSync(d, { recursive: true, force: true, maxRetries: 8, retryDelay: 120 }); } catch (e) { console.log('left behind:', d, e.code); } };
const lock = path.join(os.tmpdir(), 'battle-royale-run.lock'), alive = p => { try { process.kill(p, 0); return true; } catch { return false; } };
// somebody is really playing: a second game window would make theirs stutter
const playing = () => spawnSync('pgrep', ['-f', 'MacOS/Electron desktop/?$|MacOS/Battle Royale$']).status === 0;
for (let told = false; ;) { if (playing()) { if (!told) { console.log('waiting: the game is being played'); told = true; } await new Promise(r => setTimeout(r, 3000)); continue; } try { fs.writeFileSync(lock, String(process.pid), { flag: 'wx' }); break; } catch { let p = 0; try { p = +fs.readFileSync(lock, 'utf8'); } catch {} if (p && !alive(p)) { fs.rmSync(lock, { force: true }); continue; } if (!told) { console.log('waiting for another run to finish'); told = true; } await new Promise(r => setTimeout(r, 400)); } }
const free = () => { try { if (+fs.readFileSync(lock, 'utf8') === process.pid) fs.rmSync(lock); } catch {} gone(user); if (!opt('app', null)) gone(app); };
const env = { ...process.env, BR_APP: app, BR_SCRIPT: script, BR_OUT: out, BR_USER: user, BR_SIZE: opt('size', '1280x800'), BR_UNCAPPED: a.includes('--uncapped') ? '1' : '' }; delete env.ELECTRON_RUN_AS_NODE;
const p = spawn(createRequire(import.meta.url)('electron'), [path.join(here, 'host.mjs')], { stdio: 'inherit', env }); const stop = setTimeout(() => { console.log('took too long, stopping'); p.kill('SIGKILL'); }, +opt('limit', 170) * 1000);
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => { p.kill('SIGKILL'); free(); process.exit(1); }); p.on('close', c => { clearTimeout(stop); free(); process.exit(c ?? 1); });
