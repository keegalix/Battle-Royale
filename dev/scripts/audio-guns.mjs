// Every weapon as it is heard: your own, others from near to far, suppressed. Writes .wav files to listen to and checks loudness, difference, distance and direction. --out verification/audio
import { GUNS } from './fx-lib.mjs'; import { bands, db, loud, peak, render, rms, studio } from './audio-lib.mjs';
export default async api => {
  const { log, ok } = api; await studio(api); const f = v => db(v).toFixed(1), prints = {}, high = b => { let e = 0; for (let k = 0; k < b.shares.length; k++) if (50 * 1.26 ** k > 1500) e += b.shares[k]; return e; };
  // own, own again, 12 m, 60 m, 200 m, 400 m, own suppressed, suppressed at 20 m
  for (const g of GUNS) {
    const s = await render(api, 'gun-' + g, 15.5, `(t, S) => { const at = [0.1, 1.6, 3.1, 4.6, 6.4, 8.8, 12, 13.5]; S.i ??= 0; if (S.i < at.length && t >= at[S.i]) { const i = S.i++, g = '${g}'; S.emit(i < 2 || i === 6 ? shotAt(g, 0, 0, i === 6, 0) : shotAt(g, [0, 0, 12, 60, 200, 400, 0, 20][i], [0, 0, 60, 60, -60, 40, 0, -40][i], i === 7)); } }`);
    const own = peak(s, 0, 1.5), near = loud(s, 3, 4.5), mid = loud(s, 4.5, 6.3), far = loud(s, 6.4, 8.7), edge = loud(s, 9.9, 11.4), q = peak(s, 12, 13.4), sp = bands(s.l, 0.1, 0.5); prints[g] = sp; const spF = bands(s.l, 6.95, 8.2), wind = loud(s, 14.4, 15.4);
    log(`${g.padEnd(9)} own peak ${f(own)} dB loud ${f(loud(s, 0, 1.5))} | 12 m ${f(near)} | 60 m ${f(mid)} | 200 m ${f(far)} | 400 m ${f(edge)} | suppressed ${f(q)} | middle ${sp.middle.toFixed(0)} Hz, far ${spF.middle.toFixed(0)} Hz | over ${s.over}`);
    ok(own > 0.3 && own < 0.95 && !s.over, `${g}: loud and clean`); ok(near > mid && mid > far, `${g}: softer with distance`); ok(q < own * 0.6, `${g}: suppressed is softer`); ok(high(spF) < Math.max(0.12, high(sp) * 0.5), `${g}: dull from far away, ${(high(sp) * 100).toFixed(0)} -> ${(high(spF) * 100).toFixed(0)} % above 1.5 kHz`); if (!'kestrel bulldog wasp hornet marsh drake'.includes(g)) ok(edge > wind * 1.6, `${g}: stands out at 400 m, ${(db(edge / wind)).toFixed(0)} dB above the wind`);
  }
  const diff = (a, b) => { let d = 0; for (let i = 0; i < a.shares.length; i++) d += Math.abs(a.shares[i] - b.shares[i]); return d / 2; }; let close = 9, who = ''; for (const a of GUNS) for (const b of GUNS) if (a < b) { const d = diff(prints[a], prints[b]); if (d < close) { close = d; who = a + '/' + b; } if (d < 0.14) log(`alike: ${a} ${b} ${(d * 100).toFixed(0)} %`); } ok(close > 0.07, `the two most alike, ${who}, differ in ${(close * 100).toFixed(0)} % of their spectrum`);
  void rms;
};
