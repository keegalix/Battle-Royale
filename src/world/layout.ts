// The map itself, composed by hand: every place, road, bridge and building plot. Names and numbers only; terrain and props follow from it.
import type { BuildingType as T } from '../shared/buildings.ts';
import { FACE, Frame, Plan, quad, type P2 } from './plan.ts';
import { LAKE, QUARRY } from './terrain.ts';

export const KESTREL = new Frame(255, -190, 0.2), PORT = new Frame(600, 500), BASE = new Frame(640, -660), QUAY = { x0: 728, x1: 750, z0: 398, z1: 604, y: 3.4 };
export interface Layout { plan: Plan; id: Record<string, number> }

export function drawMap(): Layout {
  const P = new Plan(), id: Record<string, number> = {}, K = KESTREL, k = (u: number, v: number) => K.at(u, v);
  const put = (key: string, ...a: Parameters<Plan['place']>) => { id[key] = P.place(...a); };
  put('kestrel', 'Kestrel City', 'city', 255, -190, 185, 0.95, { yaw: 0.2, hw: 156, hd: 140, y: 11, blend: 70 });
  put('port', 'Port Brannock', 'harbour', 605, 500, 170, 0.85, { x: 604, z: 500, hw: 146, hd: 142, y: 3.4, blend: 60 });
  put('mill', 'Millbrook', 'town', -210, 122, 125, 0.6, { x: -212, z: 122, hw: 114, hd: 100, y: 8, blend: 60 });
  put('salt', 'Saltwick', 'town', -400, 735, 125, 0.55, { x: -400, z: 722, hw: 118, hd: 58, y: 4.6, tz: -0.03, blend: 46 });
  put('high', 'Highcombe', 'town', 110, -612, 130, 0.6, { x: 110, z: -612, hw: 122, hd: 74, y: 18.5, tz: -0.075, blend: 70 });
  put('east', 'Eastvale', 'town', 742, -112, 140, 0.6, { x: 742, z: -112, hw: 118, hd: 98, y: 9.2, tz: -0.012, blend: 60 });
  put('base', 'Fort Ravenscar', 'military', 640, -660, 160, 1, { hw: 134, hd: 110, y: 20.5, blend: 75 });
  put('quarry', 'Redstone Quarry', 'quarry', QUARRY.x, QUARRY.z, 125, 0.55, { x: -664, z: -300, hw: 26, hd: 40, y: 25.5, blend: 45 });
  put('saw', 'Grimwood Sawmill', 'sawmill', -712, 330, 90, 0.6, { hw: 58, hd: 50, y: 24, blend: 45 });
  put('tarn', 'Tarnside', 'hamlet', -545, 48, 85, 0.4, { x: -545, z: 50, hw: 78, hd: 22, y: LAKE.level + 1.4, blend: 36 });
  put('fern', 'Fernhope', 'hamlet', -250, -192, 70, 0.35, { hw: 48, hd: 34, y: 9.4, blend: 50 });
  put('ashby', 'Ashby Farm', 'farm', -432, 325, 70, 0.4, { hw: 36, hd: 32, y: 8.6, blend: 45 });
  put('harrow', 'Harrow Farm', 'farm', 122, 118, 70, 0.4, { hw: 36, hd: 32, y: 8.8, blend: 45 });
  put('fallow', 'Fallow Farm', 'farm', 430, 190, 70, 0.4, { hw: 36, hd: 34, y: 12.2, tz: -0.04, blend: 55 });
  put('windle', 'Windle Farm', 'farm', 575, -352, 70, 0.4, { hw: 38, hd: 34, y: 9.6, blend: 50 });
  put('orchard', 'Orchard End', 'farm', -110, 552, 75, 0.4, { hw: 40, hd: 34, y: 9.6, blend: 45 });
  put('marsh', 'Marsh Farm', 'farm', 340, 800, 70, 0.4, { hw: 36, hd: 30, y: 8, blend: 45 });
  put('light', 'Gull Light', 'landmark', -838, 722, 70, 0.45, { hw: 26, hd: 22, y: 29, tx: -0.03, blend: 45 });
  put('peak', 'Signal Peak', 'landmark', -480, -592, 70, 0.55, { hw: 22, hd: 18, y: 101, blend: 34 });
  put('sisters', 'The Nine Sisters', 'landmark', -322, -60, 55, 0.3, { hw: 20, hd: 20, y: 25, blend: 40 });
  put('abbey', 'Saint Orrin\'s Abbey', 'landmark', 412, -488, 70, 0.45, { hw: 34, hd: 26, y: 24, blend: 45 });
  put('falls', 'Veil Falls', 'landmark', -262, -420, 60, 0.3);
  put('camp', 'Pinewater Camp', 'landmark', -798, 84, 70, 0.35, { hw: 34, hd: 26, y: 9, blend: 40 });
  put('wreck', 'Wreckers\' Bay', 'landmark', 545, 846, 75, 0.45);
  put('battery', 'Battery Point', 'landmark', 938, 112, 65, 0.6, { hw: 24, hd: 26, y: 25, blend: 34 });
  put('cove', 'Cockle Cove', 'landmark', 60, -808, 65, 0.3, { x: 56, z: -792, hw: 34, hd: 10, y: 3, blend: 34 });

  const street = (a: P2[], w = 8, pave = 2.4, sharp = true) => P.road('street', w, a, { pave, sharp, lamps: true }), lane = (a: P2[], w = 6.5, sharp = false) => P.road('street', w, a, { pave: 0, sharp, lamps: true, mark: 0 });
  // ---------------------------------------------------------------- Kestrel City
  const U = [-132, -66, 0, 66, 132], V = [-118, -59, 0, 59, 118], wide = (i: number) => i === 2 ? 12 : 8;
  U.forEach((u, i) => street([k(u, V[0]), k(u, V[4])], wide(i), 2.6)); V.forEach((v, i) => street([k(U[0], v), k(U[4], v)], wide(i), 2.6));
  const block = (i: number, j: number, north: T[], south: T[]) => { const g = 2.6 + 2.2, u0 = U[i] + wide(i) / 2 + 3, u1 = U[i + 1] - wide(i + 1) / 2 - 3; if (north.length) P.row(K, id.kestrel, north, u0, u1, V[j] + wide(j) / 2 + g, 'n'); if (south.length) P.row(K, id.kestrel, south, u0, u1, V[j + 1] - wide(j + 1) / 2 - g, 's'); };
  block(0, 0, ['apartment', 'apartment'], ['shop', 'shop']); block(1, 0, ['apartment', 'apartment'], ['shop', 'office']); block(2, 0, ['house', 'apartment', 'house'], ['market']); block(3, 0, ['house', 'house'], ['apartment']);
  block(0, 1, ['shop', 'shop'], ['apartment', 'office']); block(1, 1, ['office', 'office'], ['shop', 'shop']); block(2, 1, ['office', 'shop'], ['shop', 'office']); block(3, 1, ['apartment', 'apartment'], ['clinic', 'shop']);
  block(0, 2, ['apartment', 'apartment'], ['house', 'house']); block(2, 2, ['office', 'office'], ['shop', 'shop']); block(3, 2, ['warehouse'], ['shop', 'shop']);
  block(0, 3, ['house', 'house'], []); block(2, 3, ['apartment', 'apartment'], []); block(3, 3, ['market'], []);
  P.plot('church', ...k(-32, 92), K.yaw + FACE.w, id.kestrel);
  // ---------------------------------------------------------------- Port Brannock
  const X = [470, 536, 602, 674], Z = [392, 448, 504, 560, 616]; X.forEach(x => street([[x, Z[0]], [x, Z[4]]], x === 674 ? 10 : 8)); Z.forEach(z => street([[X[0], z], [X[3], z]], z === 504 ? 10 : 8));
  const O = new Frame(0, 0), dock = (i: number, j: number, north: T[], south: T[]) => { const u0 = X[i] + 7, u1 = X[i + 1] - 7; if (north.length) P.row(O, id.port, north, u0, u1, Z[j] + 9, 'n'); if (south.length) P.row(O, id.port, south, u0, u1, Z[j + 1] - 9.4, 's'); };
  dock(0, 0, ['apartment', 'apartment'], ['house', 'house']); dock(1, 0, ['shop', 'apartment'], ['shop', 'shop']); dock(2, 0, ['warehouse'], []);
  dock(0, 1, ['house', 'house'], ['shop', 'apartment']); dock(1, 1, ['clinic', 'shop'], ['market']); dock(2, 1, ['warehouse'], ['shop', 'shop']);
  dock(0, 2, ['shop', 'shop'], ['apartment']); dock(2, 2, ['office'], ['shop', 'shop']);
  dock(0, 3, ['house', 'house'], []); dock(1, 3, ['shop', 'house'], ['apartment']); dock(2, 3, ['warehouse'], []);
  P.plot('church', 578, 532, FACE.w, id.port);
  for (const x of [640, 656, 672]) P.plot('boathouse', x, 634, 0, id.port);
  P.plot('warehouse', 702, 420, FACE.w, id.port); P.plot('warehouse', 702, 582, FACE.w, id.port);
  // ---------------------------------------------------------------- Millbrook: a market town on the river
  { const m = id.mill, main: P2[] = [[-88, 118], [-330, 118]], lE = street([[-150, 118], [-150, 34]], 7, 1.8), lE2 = street([[-150, 118], [-150, 206]], 7, 1.8), lW = street([[-268, 118], [-268, 34]], 7, 1.8), lW2 = street([[-268, 118], [-268, 212]], 7, 1.8), n = street([[-150, 34], [-268, 34]], 7, 1.8), s = street([[-150, 206], [-268, 206]], 7, 1.8), H = P.road('highway', 9, main, { pave: 2.2, sharp: true, lamps: true });
    P.plot('church', -210, 62, FACE.s, m); P.patch('cobble', quad(-209, 94, 44, 15.5), 0, 'concrete');
    P.along(H, m, -1, 6, 242, ['shop', 'house', 'shop', 'market', 'shop', 'house', 'shop', 'cottage'], 2.6, 5); P.along(H, m, 1, 6, 242, ['house', 'shop', 'clinic', 'cottage'], 2.6, 6);
    P.along(lE, m, -1, 8, 90, ['cottage', 'house'], 3, 12); P.along(n, m, 1, 14, 118, ['house', 'cottage'], 3, 40); P.along(lW, m, 1, 14, 90, ['house', 'cottage'], 3, 16); P.along(lE2, m, 1, 30, 92, ['cottage'], 3, 8); P.along(s, m, -1, 14, 118, ['cottage', 'house'], 3, 40); P.along(lW2, m, -1, 34, 92, ['house', 'cottage'], 3, 14); P.along(lE2, m, -1, 34, 92, ['cottage', 'house'], 3, 14); }
  // ---------------------------------------------------------------- Saltwick: a fishing village strung along its beach
  { const m = id.salt, H = P.road('highway', 7.5, [[-505, 748], [-450, 738], [-400, 742], [-350, 750], [-296, 746]], { pave: 1.8, lamps: true }), a = lane([[-440, 738], [-446, 690], [-430, 650]]), b = lane([[-362, 748], [-358, 700], [-352, 650]]); lane([[-430, 652], [-352, 652]]);
    P.along(H, m, -1, 4, 205, ['cottage', 'house', 'shop', 'cottage', 'shop', 'house', 'cottage'], 2.6, 8); P.along(H, m, 1, 10, 205, ['boathouse', 'cottage', 'boathouse', 'shop', 'boathouse'], 3.2, 16);
    P.along(a, m, -1, 30, 92, ['cottage', 'cottage'], 3, 8); P.along(b, m, 1, 34, 92, ['cottage'], 3, 8); P.along(b, m, -1, 32, 92, ['church'], 3, 8); P.along(a, m, 1, 30, 92, ['house', 'cottage'], 3, 8); }
  // ---------------------------------------------------------------- Highcombe: terraces on the hillside
  { const m = id.high, F = new Frame(110, -612), top = street([F.at(-112, -56), F.at(-40, -60), F.at(40, -60), F.at(112, -54)], 7, 1.8, false), mid = street([F.at(-116, 0), F.at(0, -4), F.at(122, 0)], 8, 2, false), low = street([F.at(-100, 54), F.at(0, 50), F.at(104, 54)], 7, 1.8, false); for (const u of [-66, 48]) street([F.at(u, -59), F.at(u, 52)], 7, 1.8);
    P.along(top, m, -1, 4, 224, ['cottage', 'house', 'church', 'house', 'cottage'], 3, 20); P.along(mid, m, -1, 8, 236, ['house', 'shop', 'shop', 'clinic', 'shop', 'house'], 2.8, 9); P.along(mid, m, 1, 8, 236, ['house', 'shop', 'market', 'shop', 'house'], 2.8, 10); P.along(low, m, 1, 6, 200, ['cottage', 'house', 'cottage'], 3, 40); }
  // ---------------------------------------------------------------- Eastvale: a garden suburb round a crescent
  { const m = id.east, F = new Frame(742, -112), ring: P2[] = []; for (let i = 0; i <= 16; i++) { const a = Math.PI + i / 16 * Math.PI * 2; ring.push(F.at(Math.cos(a) * 88, Math.sin(a) * 68)); }
    const R = P.road('street', 7.5, ring, { pave: 2, lamps: true, mark: 0 }), gate = P.road('highway', 9, [F.at(-126, 0), F.at(-88, 0)], { pave: 2, sharp: true, lamps: true }), cross = street([F.at(-88, 0), F.at(88, 0)], 7.5, 2), n = street([F.at(0, -68), F.at(0, -104)], 8, 2), s = street([F.at(0, 68), F.at(0, 102)], 8, 2); void gate; void n; void s;
    P.along(cross, m, -1, 6, 172, ['clinic', 'shop', 'shop', 'house', 'house'], 2.8, 9); P.along(cross, m, 1, 6, 172, ['market', 'shop', 'house', 'house'], 2.8, 12); P.along(R, m, -1, 12, 490, ['house', 'house', 'house', 'apartment', 'house', 'cottage', 'house', 'house', 'cottage', 'house'], 4, 26); }
  // ---------------------------------------------------------------- Fort Ravenscar
  { const m = id.base, F = BASE; P.road('street', 8, [F.at(-126, 0), F.at(112, 0)], { sharp: true, lamps: true }); P.road('street', 8, [F.at(0, 100), F.at(0, 0)], { sharp: true, lamps: true });
    P.patch('concrete', quad(...F.at(-2, -36), 114, 28), 0, 'concrete');
    for (const u of [-78, -34, 10]) P.plot('hangar', ...F.at(u, -80), FACE.s, m); P.plot('warehouse', ...F.at(58, -78), FACE.s, m);
    for (const v of [30, 60]) P.plot('barracks', ...F.at(-38, v), FACE.e, m); for (const v of [30, 60]) P.plot('barracks', ...F.at(38, v), FACE.w, m); P.plot('clinic', ...F.at(82, 22), FACE.n, m); P.plot('barracks', ...F.at(-86, 22), FACE.n, m);
    for (const [u, v, f] of [[-114, -92, FACE.s], [112, -92, FACE.s], [-114, 90, FACE.n], [112, 90, FACE.n], [-112, 14, FACE.n], [16, 90, FACE.w]] as const) P.plot('watchtower', ...F.at(u, v), f, m); }
  // ---------------------------------------------------------------- the roads between places
  const E = (r: Parameters<Plan['road']>[3] = {}) => r, hw = (a: P2[]) => P.road('highway', 8.5, a), track = (a: P2[], w = 4.6, steep = 0.11) => P.road('track', w, a, { steep }), path = (a: P2[]) => P.road('path', 2, a, { steep: 0.3 });
  P.crossing('highway', 8.5, [k(-132, 0), k(-165, 2), [40, -196]], { name: 'Fernhope Iron Bridge', style: 'iron', y: 11.6, a: [-34, -222], b: [-90, -188], width: 10.5 }, [[-160, -170], [-205, -186], [-300, -188], [-372, -190], [-416, -150], [-424, -60], [-440, 14], [-470, 46]]);
  P.road('highway', 7.5, [[-470, 46], [-545, 50], [-625, 48]], { pave: 1.6, lamps: true });
  hw([k(0, 118), [288, -36], [300, 50], [334, 140], [400, 250], [470, 316], [520, 356], [536, 392]]);
  hw([k(132, 0), [440, -226], [520, -196], [580, -130], [616, -112]]);
  hw([[742, -10], [738, 60], [768, 150], [742, 240], [690, 320], [674, 392]]);
  hw([k(0, -118), [224, -380], [180, -455], [150, -510], [158, -560]]);
  hw([[232, -612], [320, -632], [430, -646], [514, -660]]);
  hw([[640, -560], [648, -480], [696, -400], [716, -300], [742, -216]]);
  P.crossing('highway', 9, [k(-132, 59), [104, -96], [106, -20], [84, 54], [20, 112]], { name: 'Old Mill Bridge', style: 'stone', y: 8, a: [-40, 118], b: [-88, 118], width: 10.5 }, [[-100, 118]]);
  hw([[-330, 118], [-400, 124], [-470, 96], [-510, 50]]);
  hw([[-268, 212], [-272, 300], [-322, 400], [-360, 520], [-368, 590], [-352, 652]]);
  P.crossing('highway', 8.5, [[-296, 746], [-220, 762], [-130, 828], [-40, 858], [60, 826]], { name: 'Wend Mouth Bridge', style: 'concrete', y: 7.2, a: [130, 791], b: [236, 747], width: 10.5 }, [[300, 726], [380, 704], [436, 650], [470, 616]]);
  // tracks
  track([[-505, 748], [-600, 772], [-690, 748], [-780, 726], [-816, 722]]); track([[-625, 48], [-684, 96], [-704, 170], [-700, 240], [-706, 290], [-704, 366], [-668, 440], [-612, 540], [-560, 650], [-505, 748]]);
  track([[-625, 48], [-692, 10], [-722, -80], [-716, -170], [-676, -240], [-672, -300]]);
  { const q = QUARRY, a: P2[] = [[-672, -300]]; for (let i = 0; i <= 16; i++) { const t = i / 16, w = -0.25 - t * 5.6, r = 90 - 66 * t; a.push([q.x + Math.cos(w) * r, q.z + Math.sin(w) * r / 1.12]); } P.road('track', 5.5, a, { steep: 0.118 }); }
  P.road('track', 4.6, [[-372, -190], [-420, -262], [-520, -318], [-620, -372], [-650, -440], [-596, -486], [-500, -430], [-410, -404], [-362, -446], [-372, -520], [-430, -556], [-470, -582]], { steep: 0.118 });
  track([[-400, 124], [-424, 200], [-430, 300], [-400, 380], [-322, 400]]); track([k(132, 0), [430, -262], [520, -330], [576, -334], [640, -352], [704, -372]]);
  track([[-335, 440], [-230, 500], [-116, 532], [-104, 620], [-168, 720], [-170, 800]]); track([[-684, 96], [-740, 108], [-790, 92]]);
  /* straight down the nave of the abbey, under its arches */ track([[430, -646], [418, -570], [402.6, -524.8], [407.05, -507.4], [410, -495.8], [414, -480.2], [416.95, -468.6], [420.4, -455], [430, -420], [410, -350], k(132, -118)]); track([[380, 704], [430, 776], [500, 824], [560, 810], [620, 730], [636, 664], [602, 616]]);
  track([[738, 60], [810, 84], [880, 104], [924, 112]]); track([[85.5, -671], [86.5, -698], [122, -712], [148, -736], [120, -758], [82, -748], [54, -756], [48, -772], [64, -780]], 4.6, 0.092); track([[334, 140], [390, 168], [424, 180], [432, 230], [400, 250]]); track([[84, 54], [108, 84], [120, 116]]); track([[300, 726], [318, 770], [336, 792]]);
  // footpaths
  path([[-250, -188], [-286, -290], [-296, -370], [-282, -398]]); P.crossing('path', 2.4, [[-322, -34], [-240, -20], [-130, -66], [-60, -62]], { name: 'Withy Footbridge', style: 'wood', y: 9.6, a: [-27, -58], b: [31, -58], width: 3 }, [[70, -62], [106, -40]]); path([[-424, -60], [-370, -56], [-340, -58]]); path([[-60, -62], [-100, 10], [-150, 34]]); path([[-562, 60], [-560, 100], [-470, 96]]);
  // the timber railway
  P.crossing('rail', 5, [[716, 358], [620, 358], [560, 344], [450, 366], [360, 428], [250, 462]], { name: 'Timberline Viaduct', style: 'truss', y: 6.6, a: [152, 456], b: [82, 440], width: 6.4 }, [[0, 404], [-90, 320], [-190, 256], [-330, 246], [-450, 236], [-560, 262], [-640, 300], [-676, 312]]); void E;
  // ---------------------------------------------------------------- small places
  P.plot('warehouse', -735, 354, FACE.e, id.saw); P.plot('warehouse', -742, 312, FACE.e, id.saw); P.plot('barn', -680, 352, FACE.w, id.saw); P.plot('cottage', -684, 376, FACE.w, id.saw); P.plot('cottage', -690, 270, FACE.w, id.saw);
  P.plot('warehouse', -652, -318, FACE.w, id.quarry); P.plot('cottage', -658, -286, FACE.w, id.quarry); P.plot('barracks', -656, -262, FACE.w, id.quarry);
  { const h = P.roads.find(r => r.pts[0][0] === -470 && r.kind === 'highway')!; P.along(h, id.tarn, -1, 6, 150, ['cottage', 'cottage', 'house', 'cottage'], 3, 16); P.along(h, id.tarn, 1, 14, 150, ['boathouse', 'shop', 'boathouse'], 3, 26); }
  P.plot('cottage', -226, -168, FACE.n, id.fern); P.plot('shop', -248, -168, FACE.n, id.fern); P.plot('cottage', -272, -168, FACE.n, id.fern); P.plot('house', -232, -206, FACE.s, id.fern); P.plot('cottage', -268, -206, FACE.s, id.fern);
  const farm = (m: number, f: Frame, list: [T, number, number, number][]) => { for (const [t, u, v, a] of list) P.plot(t, ...f.at(u, v), f.yaw + a, m); };
  farm(id.ashby, new Frame(-432, 325, 0.1), [['farmhouse', -22, -8, FACE.e], ['barn', -22, 16, FACE.e], ['barn', 22, -16, FACE.w]]);
  farm(id.harrow, new Frame(126, 122, -0.35), [['farmhouse', 0, 20, FACE.n], ['barn', 22, 0, FACE.w], ['barn', 22, -22, FACE.w]]);
  farm(id.fallow, new Frame(448, 200, 0.15), [['farmhouse', 2, 20, FACE.n], ['barn', 24, 2, FACE.w], ['barn', 0, -24, FACE.s]]);
  farm(id.windle, new Frame(575, -356), [['farmhouse', -16, -12, FACE.s], ['barn', 14, -14, FACE.s], ['barn', 18, 36, FACE.n]]);
  farm(id.orchard, new Frame(-96, 556, 0.1), [['farmhouse', 18, -16, FACE.w], ['barn', 20, 10, FACE.w], ['cottage', -30, -8, FACE.e]]);
  farm(id.marsh, new Frame(340, 806, -0.1), [['farmhouse', 2, 14, FACE.n], ['barn', 24, -6, FACE.w], ['barn', -22, 2, FACE.e]]);
  P.plot('cottage', -828, 742, FACE.n, id.light); P.plot('barracks', -492, -600, FACE.e, id.peak); P.plot('watchtower', -466, -604, FACE.s, id.peak); P.plot('cottage', -812, 102, FACE.n, id.camp); P.plot('cottage', -786, 66, FACE.s, id.camp); P.plot('barracks', 944, 92, FACE.s, id.battery); P.plot('watchtower', 956, 122, FACE.w, id.battery); P.plot('boathouse', 40, -794, FACE.s, id.cove); P.plot('boathouse', 86, -796, FACE.s, id.cove);
  return { plan: P, id };
}
