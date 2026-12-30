// Sheets of close-ups from the asset viewer: node dev/gallery.mjs && node dev/run.mjs dev/scripts/models-guns-close.mjs --app verification/gallery --size 1800x1200
// GUNS=0,3 picks, VIEWS=right,below picks, ZOOM=0.45 how close, KIT=1 fits everything, TAB=1 attachments, COLS=3
export default async api => {
  await api.ready(); const { ev, wait, shot } = api, P = Math.PI, tab = +(process.env.TAB || 0), n = tab ? 8 : 12, G = process.env.GUNS?.split(',').map(Number) ?? Array.from({ length: n }, (_, i) => i), zoom = +(process.env.ZOOM || 0.45), cols = +(process.env.COLS || 3);
  await ev("for (const i of ['side','help','info']) document.getElementById(i).style.display = 'none'; for (let i = 0; i < 3; i++) gal.option('hour'); 0"); if (process.env.KIT) await ev("gal.option('kit')");
  const views = { right: [P / 2, 0.08], front34: [P / 2 - 0.85, 0.25], below: [P / 2 - 0.35, -0.2], left: [-P / 2, 0.08], back34: [-P / 2 - 0.8, 0.35], front: [0.12, 0.05], top: [P / 2 - 0.2, 1.2] };
  await ev(`window.sheet = Object.assign(document.createElement('canvas'), { style: 'position:fixed;inset:0;width:100vw;height:100vh;z-index:99;display:none' }); document.body.append(sheet); 0`);
  const list = (process.env.VIEWS?.split(',') ?? Object.keys(views)), rows = Math.ceil(G.length / cols);
  for (const v of list) { await ev(`sheet.width = innerWidth * 2; sheet.height = innerHeight * 2; sheet.style.display = 'none'; 0`);
    for (let q = 0; q < G.length; q++) { await ev(`gal.go(${tab}, ${G[q]}, ${views[v]}); document.getElementById('view').dispatchEvent(new WheelEvent('wheel', { deltaY: ${Math.log(zoom) * 1000}, bubbles: true })); 0`); await wait(60);
      await ev(`new Promise(r => requestAnimationFrame(() => { const c = document.getElementById('view'), W = sheet.width / ${cols}, H = sheet.height / ${rows}, k = Math.min(c.width / W, c.height / H), w = W * k, h = H * k; sheet.getContext('2d').drawImage(c, c.width * 0.57 - w / 2, c.height * 0.45 - h / 2, w, h, ${q % cols} * W, ${Math.floor(q / cols)} * H, W, H); r(0); }))`); }
    await ev(`sheet.style.display = 'block'; 0`); await wait(120); await shot((tab ? 'fit-' : '') + v, 1800); }
};
