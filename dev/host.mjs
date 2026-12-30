// The Electron side of dev/run.mjs: a window, and the tools a script gets.
import { app, BrowserWindow, session } from 'electron'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { pathToFileURL } from 'node:url';
const { BR_APP, BR_SCRIPT, BR_OUT, BR_SIZE, BR_UNCAPPED } = process.env, [W, H] = BR_SIZE.split('x').map(Number), wait = ms => new Promise(r => setTimeout(r, ms));
app.commandLine.appendSwitch('mute-audio'); app.commandLine.appendSwitch('disable-background-timer-throttling'); app.commandLine.appendSwitch('disable-renderer-backgrounding'); app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');
if (BR_UNCAPPED) { app.commandLine.appendSwitch('disable-frame-rate-limit'); app.commandLine.appendSwitch('disable-gpu-vsync'); }
app.setPath('userData', process.env.BR_USER || fs.mkdtempSync(path.join(os.tmpdir(), 'br-user-')));   // taken away by run.mjs once Electron has really gone
process.on('uncaughtException', e => { console.log('the test tool failed:', e?.stack || e); app.exit(1); });   // never a dialog on the user's screen
app.whenReady().then(async () => {
  let code = 0; const errors = [], asked = [];
  session.defaultSession.webRequest.onBeforeRequest((d, cb) => { const net = /^(https?|wss?):/.test(d.url); if (net) asked.push(d.url); cb({ cancel: net }); });
  session.defaultSession.setDisplayMediaRequestHandler((_r, cb) => cb({ video: win.webContents.mainFrame }));
  const win = new BrowserWindow({ width: W, height: H, useContentSize: true, show: false, webPreferences: { backgroundThrottling: false, contextIsolation: true, sandbox: true, autoplayPolicy: 'no-user-gesture-required' } }); win.webContents.setAudioMuted(true); win.showInactive();
  win.webContents.on('console-message', e => { if (e.level === 'error' || e.level === 'warning') { errors.push(e.message); if (errors.length < 30) console.log(`[${e.level}] ${e.message.slice(0, 600)}`); } else if (e.message.startsWith('>')) console.log(e.message); });
  win.webContents.on('render-process-gone', (_e, d) => { console.log('the page crashed:', d.reason); app.exit(1); });
  // no controller, unless a script asks for a pretend one: api.pad({ b: [0], axes: [0,0,0,0] })
  win.webContents.on('did-start-navigation', () => win.webContents.executeJavaScript('window.__pad=null;navigator.getGamepads=()=>window.__pad?[window.__pad]:[];0').catch(() => {}));
  try { await win.loadFile(path.join(BR_APP, 'index.html')); } catch (e) { console.log('the page did not load:', e.message); return app.exit(1); } await win.webContents.executeJavaScript('window.__pad??=null;navigator.getGamepads=()=>window.__pad?[window.__pad]:[];0');
  const ev = (c, ...args) => win.webContents.executeJavaScript(typeof c === 'function' ? `(${c})(...${JSON.stringify(args)})` : c, true), wc = win.webContents, file = n => path.join(BR_OUT, n);
  const api = {
    win, ev, wait, out: BR_OUT, errors, asked, log: (...x) => console.log(...x), fail(t) { code = 1; console.log('FAIL', t); }, ok(c, t) { if (c) console.log('ok  ', t); else api.fail(t); },
    async until(c, ms = 30000, what = String(c)) { const t = Date.now(); while (Date.now() - t < ms) { const r = await ev(c); if (r) return r; await wait(60); } throw new Error('waited too long for ' + what); },
    ready: () => api.until('window.br && br.ready', 90000, 'the game to load'),
    /** a picture of the whole window, interface included */
    async shot(n, w = 1280) { const i = await wc.capturePage(), f = file(n + '.png'); fs.writeFileSync(f, i.resize({ width: w, quality: 'best' }).toPNG()); return f; },
    key(k, down) { wc.sendInputEvent({ type: down ? 'keyDown' : 'keyUp', keyCode: k }); }, async tap(k, ms = 60) { api.key(k, true); await wait(ms); api.key(k, false); await wait(30); },
    mouse(type, x = W / 2, y = H / 2, button = 'left') { wc.sendInputEvent({ type, x, y, button, clickCount: 1 }); },
    /** pretend Xbox controller. b: buttons held (standard layout), axes: [lx, ly, rx, ry], lt, rt 0..1. null unplugs it */
    pad: p => ev(p ? `(()=>{const q=${JSON.stringify({ b: [], axes: [0, 0, 0, 0], lt: 0, rt: 0, ...p })},b=Array.from({length:17},(_,i)=>({pressed:q.b.includes(i),touched:q.b.includes(i),value:q.b.includes(i)?1:0}));for(const[i,v]of[[6,q.lt],[7,q.rt]])if(v){b[i]={pressed:v>.1,touched:true,value:v}};window.__pad={id:'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)',index:0,connected:true,mapping:'standard',timestamp:performance.now(),axes:q.axes,buttons:b,vibrationActuator:{playEffect:async()=>{window.__rumbles=(window.__rumbles||0)+1;return'complete'}}}})();0` : 'window.__pad=null;0'),
    async press(b, ms = 90) { await api.pad({ b: [b] }); await wait(ms); await api.pad({}); await wait(90); },
    /** records the window, interface included, while fn runs. Writes name.webm and name.png, a sheet of frames taken from it */
    async record(n, fn, frames = 12) {
      await ev(`(async()=>{const s=await navigator.mediaDevices.getDisplayMedia({video:{frameRate:30,width:${W},height:${H}}});const r=new MediaRecorder(s,{mimeType:'video/webm;codecs=vp9',videoBitsPerSecond:6e6});const c=[];r.ondataavailable=e=>c.push(e.data);window.__rec={r,c,s};r.start(500);})()`);
      try { await fn(); } finally { const b64 = await ev(`new Promise(d=>{const{r,c,s}=__rec;r.onstop=async()=>{s.getTracks().forEach(t=>t.stop());const u=new Uint8Array(await new Blob(c).arrayBuffer());let o='';for(let i=0;i<u.length;i+=32768)o+=String.fromCharCode(...u.subarray(i,i+32768));d(btoa(o))};r.stop()})`); fs.writeFileSync(file(n + '.webm'), Buffer.from(b64, 'base64')); }
      return api.sheet(file(n + '.webm'), file(n + '.png'), frames);
    },
    /** plays a recording back and lays frames from it out on one picture */
    async sheet(video, png, frames = 12) {
      const v = new BrowserWindow({ width: 800, height: 600, show: false, webPreferences: { backgroundThrottling: false, webSecurity: false } }), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'br-sheet-')), page = path.join(dir, 's.html'); fs.writeFileSync(page, '<video id=v muted></video>'); await v.loadFile(page);
      const b64 = await v.webContents.executeJavaScript(`(async()=>{const v=document.getElementById('v');v.src=${JSON.stringify(pathToFileURL(video).href)};await new Promise((r,j)=>{v.onloadeddata=r;v.onerror=()=>j(new Error('cannot play the recording'))});if(!isFinite(v.duration)){v.currentTime=1e7;await new Promise(r=>{v.onseeked=r})}const D=isFinite(v.duration)?v.duration:v.currentTime,n=${frames},k=4,w=480,h=Math.round(w*v.videoHeight/v.videoWidth),c=document.createElement('canvas');c.width=w*k;c.height=h*Math.ceil(n/k);const x=c.getContext('2d');for(let i=0;i<n;i++){v.currentTime=D*(i+.5)/n;await new Promise(r=>{v.onseeked=r});x.drawImage(v,i%k*w,Math.floor(i/k)*h,w,h);x.fillStyle='#000a';x.fillRect(i%k*w,Math.floor(i/k)*h,56,20);x.fillStyle='#fff';x.font='14px sans-serif';x.fillText((D*(i+.5)/n).toFixed(1)+' s',i%k*w+6,Math.floor(i/k)*h+15)}return c.toDataURL('image/png').split(',')[1]+'|'+D})()`, true);
      const [img, D] = b64.split('|'); fs.writeFileSync(png, Buffer.from(img, 'base64')); v.destroy(); fs.rmSync(dir, { recursive: true, force: true }); return { png, seconds: +D };
    },
    /** frame times while fn runs: average, 95th and 99th percentile, worst, and how many took over 33 ms */
    async frames(fn) { await ev('br.times.frame.length=0;br.times.keep=true;0'); await fn(); return ev(`(()=>{br.times.keep=false;const a=br.times.frame.slice(2).sort((x,y)=>x-y),q=p=>+a[Math.min(a.length-1,Math.floor(a.length*p))].toFixed(2);return{n:a.length,mean:+(a.reduce((x,y)=>x+y,0)/a.length).toFixed(2),p50:q(.5),p95:q(.95),p99:q(.99),max:q(1),over33:a.filter(x=>x>33.4).length,...br.info()}})()`); },
  };
  try { await (await import(pathToFileURL(BR_SCRIPT).href)).default(api); } catch (e) { code = 1; console.log('the script failed:', e?.stack || e); try { await api.shot('failed'); } catch {} }
  if (asked.length) { code = 1; console.log('the game asked for the network:', asked); } if (errors.some(e => /error|uncaught/i.test(e))) code = 1; app.exit(code);
});
