// Review: ten matches in a row, half of them left through the menu; memory, geometries, page nodes and listeners after each.
export default async api => {
  const { ev, wait, win, log, ready, ok } = api; await ready(); const d = win.webContents.debugger; d.attach('1.3');
  const look = async t => { await d.sendCommand('HeapProfiler.collectGarbage'); await wait(200); await d.sendCommand('HeapProfiler.collectGarbage'); const h = await d.sendCommand('Runtime.getHeapUsage'), c = await d.sendCommand('Memory.getDOMCounters'), i = await ev('br.info()'); const r = { heap: +(h.usedSize / 1e6).toFixed(1), buffers: +((h.backingStorageSize ?? 0) / 1e6).toFixed(1), nodes: c.nodes, listeners: c.jsEventListeners, geos: i.geos, tex: i.tex, programs: i.programs }; log(t.padEnd(10), JSON.stringify(r)); return r; };
  const all = [await look('menu')];
  for (let i = 0; i < 10; i++) { await ev(`br.begin({ seed: ${100 + i}, start: ${i % 3 ? "'ground'" : "'plane'"}, hour: ${[12, 22, 6][i % 3]}, cycle: ${i % 2 === 0} }); br.autopilot(); br.speed = 10; 0`); await wait(7000); await ev(`br.speed = 1; ${i % 2 ? 'br.host.toMenu()' : '0'}; 0`); await wait(300); all.push(await look('match ' + (i + 1))); }
  await ev('br.host.toMenu();0'); await wait(400); const z = await look('end'); log('time per frame', JSON.stringify(await api.frames(() => wait(1500))));
  ok(z.geos - all[2].geos < 30, 'geometries do not pile up'); ok(z.listeners - all[2].listeners < 20, 'listeners do not pile up'); ok(z.heap - all[2].heap < 25, 'memory does not pile up'); log('errors', api.errors.length);
};
