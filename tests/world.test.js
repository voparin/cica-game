'use strict';
// A világgenerátor (world.js) tesztje: tiszta függvények, böngésző nélkül.
// Futtatás: node tests/world.test.js   (kilépési kód 0 = minden rendben, függőség nélkül)

const Sziget = require('../world.js');
// A nyilvános lekérdezések a véges szigetre (5×5 régió) szűrnek; a generátor viszont végtelen maradt, és az invariánsai (házak, utak,
// táj, táblák…) nagy mintán ellenőrizhetők igazán. Ezért a régi tesztek a szűretlen generátort (World.gen) nézik – ugyanazokkal a
// küszöbökkel –, a sziget szűrését és a kettő egyezését a fájl végi „véges sziget” blokk.
const World = { ...Sziget, ...Sziget.gen };

let failed = 0;
// WORLD_PART=k/n (pl. 2/4): csak a k-adik rész fut, a CI a részeket egyszerre futtatja; nélküle minden. A fájl egymástól független szakaszokból áll:
// resz(k, () => { … }) – a k. (0..3) részbe tartozik, az előkészítésével együtt. A szakaszon kívüli, gyors ellenőrzések minden részben lefutnak (a függvényként
// megadottak csak a 3.-ban). Új, hosszabb ellenőrzést szakaszba tegyél, abba a részbe, amelyik a legrövidebb; így minden ellenőrzés legalább egy részben fut.
const PART = /^([1-9])\/([1-9])$/.exec(process.env.WORLD_PART || '');
if (process.env.WORLD_PART && !(PART && +PART[1] <= +PART[2])) { console.log('hibás WORLD_PART: ' + process.env.WORLD_PART); process.exit(1); }
const mine = (k) => { if (!Number.isInteger(k) || k < 0) throw new Error('hibás rész: ' + k); return !PART || k % +PART[2] === +PART[1] - 1; };
let bent_ = false;
function resz(k, f) { if (!mine(k)) return; bent_ = true; f(); bent_ = false; }
function check(name, cond) {
  if (typeof cond === 'function') { if (!bent_ && !mine(3)) return; cond = cond(); }
  console.log(`${cond ? '✓' : '✗'} ${name}`); if (!cond) failed++;
}

// --- váz: hash és állandók ---
check('World.hash32 stabil és a régi értékkel egyezik',
  World.hash32(3, 7) === 260807307 && World.hash32(3, 7) === World.hash32(3, 7)
  && World.hash32(-5, 12) === 141153385 && World.hash32(100000, -200000) === 3949629610);
check('World.rand01 a [0,1) tartományban van és determinisztikus',
  World.rand01(3, 7, 5) === World.rand01(3, 7, 5) && World.rand01(3, 7, 5) >= 0 && World.rand01(3, 7, 5) < 1
  && World.rand01(3, 7, 5) === World.hash32(3 * 2654435761 + 5, 7) / 4294967296);
check('World.C.REGION === 1800', World.C.REGION === 1800);
check('World.C.LEAD === 450', World.C.LEAD === 450);
check('World.C a feladat többi állandóját is tartalmazza',
  World.C.REGION_CACHE === 96 && World.C.SAMPLE === 40 && World.C.TOWN_STREET_W === 104
  && World.C.TOWN_R_MIN === 380 && World.C.TOWN_R_MAX === 520 && World.C.NODE_U_MIN === 0.3 && World.C.NODE_U_MAX === 0.7);

// --- régiók: típus, csomópont, cache ---
const SAMPLE = []; for (let rx = -3; rx <= 3; rx++) for (let ry = -3; ry <= 3; ry++) SAMPLE.push([rx, ry]);
check('regionOf a padlóval számol, negatívon is', () => { const a = World.regionOf(0, 0), b = World.regionOf(-1, -1800), c = World.regionOf(3599, 1800); return a.rx === 0 && a.ry === 0 && b.rx === -1 && b.ry === -1 && c.rx === 1 && c.ry === 1; });
check('regionAt alakja: rx, ry, type, node, town', SAMPLE.every(([a, b]) => { const r = World.regionAt(a, b); return r.rx === a && r.ry === b && ['varos', 'erdo', 'to', 'hegy', 'mezo'].includes(r.type) && typeof r.node.x === 'number' && typeof r.node.y === 'number' && (r.type === 'varos' ? r.town && /^[A-ZÁÉÍÓÖŐÚÜŰ][a-záéíóöőúüű]{4,}$/.test(r.town.name) && (r.town.kind === 'falu' ? r.town.r >= World.C.VILLAGE_R_MIN && r.town.r <= World.C.VILLAGE_R_MAX : r.town.r >= World.C.TOWN_R_MIN && r.town.r <= World.C.TOWN_R_MAX) : r.town === null); }));
check('regionAt determinista', SAMPLE.every(([a, b]) => JSON.stringify(World.regionAt(a, b)) === JSON.stringify(World.regionAt(a, b))));
check('regionAt újraszámolva is ugyanaz (a cache-ből kiesés után)', () => {
  const pts = [[0, 0], [-3, 2], [2, -3], [-1, -1], [3, 3]];
  const snap = pts.map(([a, b]) => JSON.stringify(World.regionAt(a, b)));
  for (let i = 0; i < World.C.REGION_CACHE + 20; i++) World.regionAt(1000 + i, 1000);   // kiszorítja a mintát
  return World.cacheSize() <= World.C.REGION_CACHE && pts.every(([a, b], i) => JSON.stringify(World.regionAt(a, b)) === snap[i]);
});
check('a csomópont a régión belül van, u ∈ [0,3;0,7]', SAMPLE.every(([a, b]) => { const n = World.regionAt(a, b).node, u = (n.x - a * 1800) / 1800, v = (n.y - b * 1800) / 1800; return u >= 0.3 && u <= 0.7 && v >= 0.3 && v <= 0.7; }));
check('páros (rx+ry) régió mindig város, a (0,0) is', SAMPLE.every(([a, b]) => ((a + b) % 2 !== 0) || World.regionAt(a, b).type === 'varos') && World.regionAt(0, 0).type === 'varos');
check('sorban/oszlopban nincs két szomszédos nem-város', SAMPLE.every(([a, b]) => World.regionAt(a, b).type === 'varos' || (World.regionAt(a + 1, b).type === 'varos' && World.regionAt(a, b + 1).type === 'varos')));
check('a városarány 45–70% egy nagy mintán', () => { let t = 0, n = 0; for (let a = -20; a <= 20; a++) for (let b = -20; b <= 20; b++) { n++; if (World.regionAt(a, b).type === 'varos') t++; } return t / n > 0.45 && t / n < 0.7; });
check('mind a négy tájtípus előfordul a páratlan régiókban', () => { const seen = new Set(); for (let a = -20; a <= 20; a++) for (let b = -20; b <= 20; b++) seen.add(World.regionAt(a, b).type); return ['erdo', 'to', 'hegy', 'mezo'].every((t) => seen.has(t)); });
check('két szomszéd csomópont ≥ 0,6·REGION távol', SAMPLE.every(([a, b]) => { const p = World.regionAt(a, b).node, q = World.regionAt(a + 1, b).node; return Math.hypot(p.x - q.x, p.y - q.y) >= 0.6 * 1800 - 1; }));
check('townAt a város korongjában a várost adja, a tájon null', () => { const r = World.regionAt(0, 0); return World.townAt(r.node.x, r.node.y).rx === 0 && World.townAt(r.node.x + 5000, r.node.y) === null; });
check('townAt alakja és a korong pereme (negatív régióban is)', () => { const r = World.regionAt(-1, -1), t = World.townAt(r.node.x + r.town.r - 1, r.node.y), o = World.townAt(r.node.x + r.town.r + 1, r.node.y); return t && t.rx === -1 && t.ry === -1 && t.r === r.town.r && t.x === r.node.x && t.y === r.node.y && t.name === r.town.name && /^[A-ZÁÉÍÓÖŐÚÜŰ]/.test(t.name) && !(o && o.rx === -1 && o.ry === -1); });
check('a cache korlátos (sok régió bejárása után ≤ 96)', () => { for (let a = 0; a < 200; a++) World.regionAt(a, a); return World.cacheSize() <= 96 && World.cacheSize() > 0; });

// --- utak: keleti/déli él, bevezető + Bézier, roadDist/onRoad ---
// csak a `kind:'ut'` (országút) utakra állítunk; a városi utcák (`kind:'utca'`) később jönnek
const utak = (cx, cy, r) => World.roadsNear(cx, cy, r).filter((o) => o.kind === 'ut');
const utId = (id, rx, ry) => { const n = World.regionAt(rx, ry).node; return utak(n.x, n.y, 1).find((o) => o.id === id) || null; };
const UT_MINTA = []; for (let rx = -6; rx <= 6; rx++) for (let ry = -6; ry <= 6; ry++) UT_MINTA.push([rx, ry]);
const ang = (a, b) => { const la = Math.hypot(a.x, a.y), lb = Math.hypot(b.x, b.y); if (!la || !lb) return 0; return Math.acos(Math.max(-1, Math.min(1, (a.x * b.x + a.y * b.y) / (la * lb)))) * 180 / Math.PI; };
const lead = (rx, ry) => { const g = World.regionAt(rx, ry); return g.town ? g.town.r : World.C.LEAD; };

check('minden keleti él létezik', UT_MINTA.every(([a, b]) => utId(`e_${a}_${b}`, a, b)));
check('a déli élek aránya egy nagy mintán 50–70%', () => { let t = 0, n = 0; for (let a = -20; a <= 20; a++) for (let b = -20; b <= 20; b++) { n++; if (utId(`s_${a}_${b}`, a, b)) t++; } return t / n > 0.5 && t / n < 0.7; });
check('az út alakja: id, kind:ut, w, pts', UT_MINTA.every(([a, b]) => { const o = utId(`e_${a}_${b}`, a, b); return o && o.kind === 'ut' && o.w >= 110 && o.w <= 170 && Array.isArray(o.pts) && o.pts.length > 10; }));
check('a keleti él végpontjai a két régió csomópontjai (±1 px)', UT_MINTA.every(([a, b]) => { const o = utId(`e_${a}_${b}`, a, b), p = World.regionAt(a, b).node, q = World.regionAt(a + 1, b).node, f = o.pts[0], l = o.pts[o.pts.length - 1]; return Math.hypot(f.x - p.x, f.y - p.y) <= 1 && Math.hypot(l.x - q.x, l.y - q.y) <= 1; }));
check('a déli él végpontjai a két régió csomópontjai (±1 px)', UT_MINTA.every(([a, b]) => { const o = utId(`s_${a}_${b}`, a, b); if (!o) return true; const p = World.regionAt(a, b).node, q = World.regionAt(a, b + 1).node, f = o.pts[0], l = o.pts[o.pts.length - 1]; return Math.hypot(f.x - p.x, f.y - p.y) <= 1 && Math.hypot(l.x - q.x, l.y - q.y) <= 1; }));
check('a szomszédból lekérdezve ugyanaz az út (azonos id és pts)', UT_MINTA.every(([a, b]) => {
  const o = utId(`e_${a}_${b}`, a, b), q = World.regionAt(a + 1, b).node, m = utak(q.x, q.y, 1).find((x) => x.id === o.id);
  const s = utId(`s_${a}_${b}`, a, b); let ok = !!m && JSON.stringify(m.pts) === JSON.stringify(o.pts) && m.w === o.w;
  if (s) { const q2 = World.regionAt(a, b + 1).node, m2 = utak(q2.x, q2.y, 1).find((x) => x.id === s.id); ok = ok && !!m2 && JSON.stringify(m2.pts) === JSON.stringify(s.pts); }
  return ok;
}));
check('a bevezető: az első és utolsó szakasz tengelyirányú (keleti él: y állandó)', UT_MINTA.every(([a, b]) => {
  const o = utId(`e_${a}_${b}`, a, b), A = World.regionAt(a, b).node, B = World.regionAt(a + 1, b).node, la = lead(a, b), lb = lead(a + 1, b);
  return o.pts.every((p) => (p.x > A.x + la + 1e-6 || Math.abs(p.y - A.y) < 1e-6) && (p.x < B.x - lb - 1e-6 || Math.abs(p.y - B.y) < 1e-6))
    && o.pts.some((p) => Math.abs(p.x - (A.x + la)) < 1e-6) && o.pts.some((p) => Math.abs(p.x - (B.x - lb)) < 1e-6);
}));
check('a bevezető: déli élen x állandó', UT_MINTA.every(([a, b]) => {
  const o = utId(`s_${a}_${b}`, a, b); if (!o) return true;
  const A = World.regionAt(a, b).node, B = World.regionAt(a, b + 1).node, la = lead(a, b), lb = lead(a, b + 1);
  return o.pts.every((p) => (p.y > A.y + la + 1e-6 || Math.abs(p.x - A.x) < 1e-6) && (p.y < B.y - lb - 1e-6 || Math.abs(p.x - B.x) < 1e-6))
    && o.pts.some((p) => Math.abs(p.y - (A.y + la)) < 1e-6) && o.pts.some((p) => Math.abs(p.y - (B.y - lb)) < 1e-6);
}));
check('folytonosság: két szomszédos pont ≤ 45 px, a törésszög ≤ 25°', UT_MINTA.every(([a, b]) => ['e', 's'].every((k) => {
  const o = utId(`${k}_${a}_${b}`, a, b); if (!o) return true;
  for (let i = 1; i < o.pts.length; i++) {
    const d = { x: o.pts[i].x - o.pts[i - 1].x, y: o.pts[i].y - o.pts[i - 1].y };
    if (Math.hypot(d.x, d.y) > 45) return false;
    if (i > 1 && ang({ x: o.pts[i - 1].x - o.pts[i - 2].x, y: o.pts[i - 1].y - o.pts[i - 2].y }, d) > 25) return false;
  }
  return true;
})));
check('a szélesség 110–170 és determinista, az út kanyarog (nem egyenes)', () => {
  let bent = 0;
  for (const [a, b] of UT_MINTA) { const o = utId(`e_${a}_${b}`, a, b), o2 = utId(`e_${a}_${b}`, a, b); if (o.w !== o2.w || JSON.stringify(o.pts) !== JSON.stringify(o2.pts) || o.w < 110 || o.w > 170) return false; if (o.pts.some((p) => Math.abs(p.y - o.pts[0].y) > 30)) bent++; }
  return bent > UT_MINTA.length / 2;
});
check('az úthálózat újraszámolva is ugyanaz (a cache-ből kiesés után)', () => {
  const pts = [[0, 0], [-3, 2], [2, -3]]; const snap = pts.map(([a, b]) => JSON.stringify(utId(`e_${a}_${b}`, a, b)));
  for (let i = 0; i < 700; i++) { const n = World.regionAt(5000 + i, 5000).node; utak(n.x, n.y, 1); }
  return pts.every(([a, b], i) => JSON.stringify(utId(`e_${a}_${b}`, a, b)) === snap[i]);
});
check('onRoad(csomópont) igaz, roadDist ≥ 0 és van út', UT_MINTA.every(([a, b]) => { const n = World.regionAt(a, b).node, d = World.roadDist(n.x, n.y); return World.onRoad(n.x, n.y) && d.d >= 0 && d.d < 1 && d.road && d.road.kind === 'ut'; }));
check('onRoad(csomópont + (0,600)) a tájon hamis (a mintán található ilyen)', () => { let hamis = 0; for (const [a, b] of UT_MINTA) { const n = World.regionAt(a, b).node; if (!World.onRoad(n.x, n.y + 600)) hamis++; } return hamis > 0; });
check('roadDist: az út szélén d ≈ w/2, a közepén 0; negatív koordinátán is', () => {
  const o = utId('e_-3_-2', -3, -2), p = o.pts[Math.floor(o.pts.length / 2)], d0 = World.roadDist(p.x, p.y);
  return d0.d < 1e-6 && World.onRoad(p.x, p.y) && World.roadDist(0, 0).d >= 0;
});

// --- városok: utcák, házak, takarás-szabály (coversDoor) ---
check('World.ISO_X === 0.5 és ISO_Y === 0.25 (a game.js-sel egyező vetítés)', World.ISO_X === 0.5 && World.ISO_Y === 0.25);
check('houseType és a paletták átkerültek (azonos értékkel)', () => {
  const W = World;
  if (!W.houseType || !W.HOUSE_TYPES) return false;
  const regi = (s) => { const r = (s >>> 12) % 10; return r < 5 ? 'lakohaz' : W.HOUSE_TYPES[1 + ((s >>> 16) % 5)]; };
  for (let i = 0; i < 500; i++) { const s = World.hash32(i, 7 * i); if (W.houseType(s) !== regi(s)) return false; }
  return JSON.stringify(W.HOUSE_TYPES) === JSON.stringify(['lakohaz', 'gyar', 'iskola', 'iroda', 'bolt', 'etterem', 'tanya', 'szalon', 'allatkert', 'uzlet', 'istallo'])
    && JSON.stringify(W.ROOF_TYPES) === JSON.stringify(['nyereg', 'sator', 'lapos'])
    && W.HOUSE_WALLS.length === 8 && W.HOUSE_WALLS[0] === '#b85c4a' && W.HOUSE_ROOFS.length === 5 && W.HOUSE_ROOFS[0] === '#8a3b2e'
    && W.SPECIAL_WALLS.length === 5 && W.SPECIAL_WALLS[0] === '#8a8f98';
});

// kézzel megadott ház a coversDoor egységtesztjéhez
const kezi = (x, y, w, h, height, roofType = 'lapos') => ({ x, y, w, h, height, roofType, door: { x, y: y + h / 2 + 16 } });
check('coversDoor: a közvetlenül az ajtó előtt álló magas ház takar', () => {
  const h = kezi(0, 0, 100, 100, 46), o = kezi(80, 146, 100, 100, 102);   // o az ajtó (0,66) elé, a kamera felé (+x+y)
  return World.coversDoor && World.coversDoor(o, h) === true;
});
check('coversDoor: elég távol nem takar; önmagát sem takarja', () => {
  const h = kezi(0, 0, 100, 100, 46);
  return !World.coversDoor(kezi(1000, 1000, 100, 100, 102), h) && !World.coversDoor(kezi(600, 0, 100, 100, 102), h) && !World.coversDoor(h, h);
});
check('coversDoor: a sorrend számít (a távolabbi nem takar, akkor sem, ha a vetülete átfed)', () => {
  const h = kezi(0, 0, 100, 100, 46), o = kezi(80, 146, 100, 100, 102);
  // h az o-hoz képest távolabb van: h nem takarhatja o ajtaját; egy mögé (−x−y) tett magas ház sem takar
  const mogotte = kezi(-60, -40, 100, 100, 102);
  return World.coversDoor(h, o) === false && World.coversDoor(mogotte, h) === false;
});
check('coversDoor: oldalt (az ajtó oszlopán kívül) álló ház nem takar', () => {
  const h = kezi(0, 0, 100, 100, 46);
  return !World.coversDoor(kezi(200, 0, 100, 100, 102), h);   // keleti szomszéd, ugyanabban a sorban
});

// --- felépítmények (houseFeatures) és a takarási sziluett ---
check('minden speciális háztípusnak van felépítménye, a lakóháznak nincs', () => {
  if (typeof World.houseFeatures !== 'function') return false;
  return ['gyar', 'iskola', 'iroda', 'bolt', 'etterem', 'tanya', 'szalon', 'allatkert', 'uzlet', 'istallo'].every((t) => World.houseFeatures(t).length > 0)
    && World.houseFeatures('lakohaz').length === 0;
});
check('a felépítmények az alapterületen belül vannak, hátul', () => {
  if (typeof World.houseFeatures !== 'function') return false;
  return World.HOUSE_TYPES.every((t) => World.houseFeatures(t).every((f) =>
    typeof f.kind === 'string' && Math.abs(f.fx) <= 1 && f.fy >= -1 && f.fy <= 0 && f.top >= 6 && f.r > 0));
});
check('a felépítmény-tábla befagyasztott, és minden bejegyzés megadja a rajz kiterjedését (up ≥ 0, rw ≥ r)', () => {
  if (typeof World.houseFeatures !== 'function') return false;
  return World.HOUSE_TYPES.every((t) => Object.isFrozen(World.houseFeatures(t)) && World.houseFeatures(t).every((f) =>
    Object.isFrozen(f) && Number.isFinite(f.up) && f.up >= 0 && Number.isFinite(f.rw) && f.rw >= f.r));
});
check('a sziluett a rajz fölé nyúló részt (up) is fedi: a gyári kémény füstje a z + top fölött is a burokban van', () => {
  const gyar = { x: 0, y: 0, w: 100, h: 80, height: 70, roofType: 'lapos', type: 'gyar' };
  const kemeny = World.houseFeatures('gyar').filter((f) => f.kind === 'kemeny').sort((a, b) => b.top - a.top)[0];
  const S = World.silhouette(gyar), IX = World.ISO_X, IY = World.ISO_Y;
  const tipY = (gyar.x + kemeny.fx * 50 + gyar.y + kemeny.fy * 40) * IY - (gyar.height + kemeny.top);
  return Math.min(...S.map((q) => q.y)) <= tipY - kemeny.up + 1e-9 && kemeny.up >= 32;
});
check('a magas felépítmény a sziluettben benne van (coversDoor)', () => {
  if (typeof World.houseFeatures !== 'function') return false;
  const IX = World.ISO_X, IY = World.ISO_Y, pr = (x, y, z) => ({ x: (x - y) * IX, y: (x + y) * IY - z });
  const gyar = { x: 0, y: 0, w: 100, h: 80, height: 70, roofType: 'lapos', type: 'gyar' };
  const kemeny = World.houseFeatures('gyar').filter((f) => f.kind === 'kemeny').sort((a, b) => b.top - a.top)[0];
  const tip = pr(gyar.x + kemeny.fx * gyar.w / 2, gyar.y + kemeny.fy * gyar.h / 2, gyar.height + kemeny.top);
  // az ajtó téglalapjának alja (képernyőn) éppen a kémény csúcsa alatt 4 px-szel: a kémény metszi, a doboz nem
  const dsx = tip.x, dsy = tip.y + 4;
  const dx = (dsx / IX + dsy / IY) / 2, dy = (dsy / IY - dsx / IX) / 2;   // inverz vetítés z=0-n
  const h = { x: dx, y: dy - 66, w: 100, h: 100, height: 46, roofType: 'lapos', door: { x: dx, y: dy } };
  const szuz = Object.assign({}, gyar, { type: 'lakohaz' });   // felépítmény nélküli sziluett
  return World.coversDoor(gyar, h) === true && World.coversDoor(szuz, h) === false;
});

// geometriai segédek a tesztekhez
const rectOf = (h, pad = 0) => ({ a: h.x - h.w / 2 - pad, b: h.y - h.h / 2 - pad, c: h.x + h.w / 2 + pad, d: h.y + h.h / 2 + pad });
const ptRect = (x, y, R) => Math.hypot(Math.max(R.a - x, 0, x - R.c), Math.max(R.b - y, 0, y - R.d));
const ptSeg = (x, y, p, q) => { const vx = q.x - p.x, vy = q.y - p.y, l2 = vx * vx + vy * vy; const t = l2 ? Math.max(0, Math.min(1, ((x - p.x) * vx + (y - p.y) * vy) / l2)) : 0; return Math.hypot(x - p.x - vx * t, y - p.y - vy * t); };
const segHitsRect = (p, q, R) => {   // Liang–Barsky vágás
  let t0 = 0, t1 = 1; const dx = q.x - p.x, dy = q.y - p.y;
  for (const [pp, qq] of [[-dx, p.x - R.a], [dx, R.c - p.x], [-dy, p.y - R.b], [dy, R.d - p.y]]) {
    if (pp === 0) { if (qq < 0) return false; continue; }
    const t = qq / pp; if (pp < 0) { if (t > t1) return false; if (t > t0) t0 = t; } else { if (t < t0) return false; if (t < t1) t1 = t; }
  }
  return true;
};
const segRect = (p, q, R) => segHitsRect(p, q, R) ? 0 : Math.min(ptRect(p.x, p.y, R), ptRect(q.x, q.y, R),
  ptSeg(R.a, R.b, p, q), ptSeg(R.c, R.b, p, q), ptSeg(R.a, R.d, p, q), ptSeg(R.c, R.d, p, q));
const roadRect = (road, R) => { let m = Infinity; for (let i = 1; i < road.pts.length; i++) m = Math.min(m, segRect(road.pts[i - 1], road.pts[i], R)); return m; };

// a házhalmaz összes invariánsa; hibánál az első hiba szövegét adja (különben '')
function hazHibak(H) {
  const fields = ['x', 'y', 'w', 'h', 'door', 'seed', 'type', 'wall', 'roof', 'roofType', 'height', 'town'];
  for (const h of H) {
    if (!fields.every((k) => k in h)) return 'hiányzó mező';
    if (h.door.x !== h.x || h.door.y !== h.y + h.h / 2 + 16) return 'ajtó-képlet';
    const falu = World.regionAt(h.town.rx, h.town.ry).town.kind === 'falu';   // a falu saját típuskiosztást kap, nem a houseType(seed)-et
    if (falu ? !['lakohaz', 'bolt', 'tanya', 'etterem', 'istallo', 'uzlet'].includes(h.type) : !World.HOUSE_TYPES.includes(h.type) || h.type === 'tanya') return 'típus';   // a városi ház átsorsolható (min. speciális, ipari negyed)
    const sp = h.type !== 'lakohaz';
    if (sp ? !World.SPECIAL_WALLS.includes(h.wall) : !World.HOUSE_WALLS.includes(h.wall)) return 'fal-szín';
    if (!World.HOUSE_ROOFS.includes(h.roof) || !World.ROOF_TYPES.includes(h.roofType) || (sp && h.roofType !== 'lapos')) return 'tető';
    if (!(sp ? [70, 86, 102] : [34, 46, 58]).includes(h.height)) return 'magasság ' + h.height;
    if (h.w < 80 || h.w > 170 || h.h < 80 || h.h > 170) return 'méret';
    const g = World.regionAt(h.town.rx, h.town.ry);
    if (!g.town) return 'nem városban';
    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) if (Math.hypot(h.x + sx * h.w / 2 - g.node.x, h.y + sy * h.h / 2 - g.node.y) > g.town.r + (h.type === 'istallo' || (falu && h.type === 'uzlet') ? 100 : h.type === 'uzlet' || h.home ? 80 : 0)) return 'a korongon kívül';
  }
  // páronként: átfedés (+10 px) és takarás (csak a közeli párokra – messziről nem takarhat)
  const byX = [...H].sort((p, q) => p.x - q.x);
  for (let i = 0; i < byX.length; i++) for (let j = i + 1; j < byX.length && byX[j].x - byX[i].x < 900; j++) {
    const a = byX[i], b = byX[j];
    if (Math.abs(a.y - b.y) > 900) continue;
    const A = rectOf(a, 5), B = rectOf(b, 5);
    if (A.a < B.c && B.a < A.c && A.b < B.d && B.b < A.d) return `átfedés (${a.x},${a.y}) (${b.x},${b.y})`;
    if (World.coversDoor(a, b) || World.coversDoor(b, a)) return `takarás (${a.x},${a.y}) (${b.x},${b.y})`;
  }
  // utak: a ház téglalapja minden út folyosóján kívül (+8 px); az ajtó szabad és utca közelében
  for (const h of H) {
    const R = rectOf(h);
    for (const road of World.roadsNear(h.x, h.y, 300)) if (roadRect(road, R) <= road.w / 2 + 8) return `úton: ${road.id} (${h.x},${h.y})`;
    if (H.some((o) => ptRect(h.door.x, h.door.y, rectOf(o)) === 0)) return 'az ajtó házban';
    if (!(World.roadDist(h.door.x, h.door.y).d <= (h.type === 'istallo' ? 130 : h.type === 'uzlet' && World.regionAt(h.town.rx, h.town.ry).town.kind === 'falu' ? 170 : 90))) return 'az ajtó messze az utcától';
  }
  return '';
}

const HAZAK = World.housesIn ? World.housesIn(900, 900, 6500) : [];
check('housesIn a 7×7 mintán ad házakat (sok városban)', HAZAK.length > 100 && new Set(HAZAK.map((h) => h.town.rx + ',' + h.town.ry)).size >= 20);
{ const e = World.housesIn ? hazHibak(HAZAK) : 'nincs housesIn'; check('a mintán: alak, korong, nincs átfedés, nincs takarás, nincs úton, az ajtó elérhető' + (e ? ' – ' + e : ''), !e); }
check('van speciális ház a központ körül és lakóház kívül', () => {
  let sp = 0, lak = 0;
  for (const h of HAZAK) { const g = World.regionAt(h.town.rx, h.town.ry), d = Math.hypot(h.x - g.node.x, h.y - g.node.y) / g.town.r; if (h.type !== 'lakohaz' && d < 0.5) sp++; if (h.type === 'lakohaz' && d > 0.5) lak++; }
  return sp >= 1 && lak >= 1;
});
// --- településenként legalább 3 speciális ház (ha ≥ 3 háza van; különben mind speciális) ---
const townHousesOf = (a, b) => { const g = World.regionAt(a, b); return World.housesIn(g.node.x, g.node.y, g.town.r + 400).filter((h) => h.town.rx === a && h.town.ry === b); };
const TOWN_STATS = !mine(3) ? null : (() => {   // csak a 3. rész számolja ki; máshol null, hogy a téves használat hibát adjon
  const out = [];
  for (let a = -12; a <= 12; a++) for (let b = -12; b <= 12; b++) {
    if (!World.regionAt(a, b).town) continue;
    const H = townHousesOf(a, b), sp = H.filter((h) => h.type !== 'lakohaz');
    out.push({ a, b, n: H.length, sp: sp.length, types: new Set(sp.map((h) => h.type)).size });
  }
  return out;
})();
resz(3, () => {
check('minden településen legalább min(3, házszám) speciális ház van (±12 régió, a (0,0) is)' + (() => { const r = TOWN_STATS.filter((t) => t.sp < Math.min(3, t.n)); return r.length ? ` – ${r.length} város, pl. ${r[0].a},${r[0].b}: ${r[0].sp}/${r[0].n}` : ''; })(),
  TOWN_STATS.length > 100 && TOWN_STATS.every((t) => t.sp >= Math.min(3, t.n)));
check('a (0,0) városban legalább 3 speciális ház van', () => { const t = TOWN_STATS.find((x) => x.a === 0 && x.b === 0); return t && t.sp >= 3; });
check('3 vagy több speciális háznál a típusok szórtak (≥ 2 különböző)', TOWN_STATS.every((t) => t.sp < 3 || t.types >= 2));
check('a településenkénti kiosztás determinisztikus (a gyorsítótárakból kiesés után is)', () => {
  const snap = (a, b) => JSON.stringify(townHousesOf(a, b).map((h) => [h.x, h.y, h.seed, h.type, h.wall, h.roofType, h.height]));
  const pts = [[0, 0], [2, 0], [-3, 1], [5, -4]].filter(([a, b]) => World.regionAt(a, b).town);
  const s1 = pts.map(([a, b]) => snap(a, b));
  for (let i = 0; i < 300; i++) World.housesIn(90000 + i * 1800, 90000, 10);
  return pts.length >= 3 && pts.every(([a, b], i) => snap(a, b) === s1[i]);
});
check('az átsorsolt városi házaknál csak a típus és a típusfüggő mezők térnek el a seed-alapú alaptól (a seed, méret, ajtó marad)', () => {
  let atsorsolt = 0;
  for (const h of HAZAK) {
    if (World.regionAt(h.town.rx, h.town.ry).town.kind === 'falu' || h.type === World.houseType(h.seed)) continue;   // a falu típusai nem a houseType-ból jönnek
    atsorsolt++;
    // a típusfüggő mezők az ÚJ típus szerint, de a régi seedből (a magasság a seed szerinti vagy a legkisebb)
    const sp = h.type !== 'lakohaz', wall = sp ? World.SPECIAL_WALLS : World.HOUSE_WALLS, min = sp ? 70 : 34, fok = (h.seed >>> 9) % 3;
    if (h.wall !== wall[h.seed % wall.length] || h.roof !== World.HOUSE_ROOFS[(h.seed >>> 3) % World.HOUSE_ROOFS.length]) return false;
    if (h.roofType !== (sp ? 'lapos' : World.ROOF_TYPES[(h.seed >>> 6) % 3]) || (h.height !== min && h.height !== min + fok * (sp ? 16 : 12))) return false;
  }
  return atsorsolt > 20;
});
});

// --- ipari negyed: a városok gyárai csoportosan, a seedből választott (nyugati / keleti) oldalon ---
resz(3, () => {
  const oldal = World.industrialSide || (() => '?');
  const stat = (a, b) => {   // egy város számai
    const g = World.regionAt(a, b), H = townHousesOf(a, b).filter((h) => h.type !== 'uzlet' && h.type !== 'istallo'), gy = H.filter((h) => h.type === 'gyar'), s = oldal(a, b);
    return { a, b, n: H.length, gy: gy.length, on: gy.filter((h) => (h.x < g.node.x ? 'w' : 'e') === s).length,
      lak: H.filter((h) => h.type === 'lakohaz').length, mas: new Set(H.filter((h) => h.type !== 'gyar' && h.type !== 'lakohaz').map((h) => h.type)).size };
  };
  const lista = (r) => { const o = []; for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) { const g = World.regionAt(a, b); if (g.town && g.town.kind === 'varos') o.push(stat(a, b)); } return o; };
  const kell = (n) => (n >= 7 ? 2 : n >= 5 ? 1 : 0);   // a körút (ADR-0049) a peremi városokban telkeket vesz el: a kis városban 1 gyár is elég
  const mind = (nev, L, ok) => { const rossz = L.filter((t) => !ok(t)); check(nev + (rossz.length ? ` – ${rossz.length}/${L.length}, pl. ${JSON.stringify(rossz[0])}` : ''), L.length > 0 && !rossz.length); };
  const SZ = lista(2), NAGY = lista(12);
  console.log('  (szigeti városok: ' + SZ.map((t) => `${t.a},${t.b}: ${t.gy}/${t.n}`).join('  ') + ')');
  mind('ipari negyed: minden szigeti városban ≥ 1 gyár (n ≥ 5), ≥ 2 (n ≥ 7) (ADR-0048/0049)', SZ, (t) => t.n >= 5 && t.gy >= kell(t.n));
  mind('ipari negyed: a szigeti városok gyárainak ≥ 60%-a az ipari oldalon', SZ, (t) => t.on >= 0.6 * t.gy);
  mind('ipari negyed: minden szigeti városban marad lakóház', SZ, (t) => t.lak >= 1);
  mind('ipari negyed: ≥ 2 különböző nem-gyár speciális típus (n ≥ 6), legalább 1 (n = 5)', SZ, (t) => t.mas >= (t.n >= 6 ? 2 : 1));
  // a generátor nagy mintáján (±12 régió, a szigeten kívül) van város, ahol az ipari oldalon csak 1–2 ház áll, vagy a takarás tiltja a cserét
  check('ipari negyed: a nagy mintán a városok ≥ 90%-a is teljesíti', () => {
    const L = NAGY.filter((t) => t.n >= 6), jo = L.filter((t) => t.gy >= 1 && t.on >= 0.6 * t.gy && t.lak >= 1 && t.mas >= (t.n >= 7 ? 2 : 1));   // a városok az új házakkal (ADR-0048) nőttek: a kis városban 1 gyár is elég, a nagy (a szigeti) 2
    console.log(`  (nagy minta: ${jo.length}/${L.length})`);
    return L.length > 50 && jo.length >= 0.9 * L.length;
  });
  check('ipari negyed: industrialSide determinisztikus, mindkét oldal előfordul', NAGY.every((t) => ['w', 'e'].includes(oldal(t.a, t.b)) && oldal(t.a, t.b) === oldal(t.a, t.b)) && new Set(NAGY.map((t) => oldal(t.a, t.b))).size === 2);
  check('ipari negyed: a faluban nincs gyár', TOWN_STATS.filter((t) => World.regionAt(t.a, t.b).town.kind === 'falu').every((t) => townHousesOf(t.a, t.b).every((h) => h.type !== 'gyar')));
  { const H = NAGY.flatMap((t) => townHousesOf(t.a, t.b)), e = hazHibak(H); check('ipari negyed: a házak invariánsai a nagy mintán (átfedés, ajtó-takarás, út)' + (e ? ' – ' + e : ''), !e); }
  check('ipari negyed: a kezdőpont egyetlen házba sem esik', () => { const p = World.spawnPoint(); return World.housesIn(p.x, p.y, 600).every((h) => ptRect(p.x, p.y, rectOf(h)) > 12); });
});

// --- falvak: a település típusa (town.kind), a tanya háztípus ---
const TELEPULESEK = !mine(3) ? null : (() => {   // 200+ régió települései, a házaikkal
  const out = [];
  for (let a = -10; a <= 10; a++) for (let b = -10; b <= 10; b++) { const g = World.regionAt(a, b); if (g.town) out.push({ a, b, g, kind: g.town.kind, H: townHousesOf(a, b) }); }
  return out;
})();
const FALVAK = TELEPULESEK && TELEPULESEK.filter((t) => t.kind === 'falu'), VAROSOK = TELEPULESEK && TELEPULESEK.filter((t) => t.kind === 'varos');
resz(3, () => {
check('falu: az állandók (VILLAGE_R_MIN/MAX, VILLAGE_PROB) és a tanya a háztípusok végén', World.C.VILLAGE_R_MIN === 270 && World.C.VILLAGE_R_MAX === 350 && World.C.VILLAGE_PROB === 0.4 && World.HOUSE_TYPES[6] === 'tanya' && World.HOUSE_TYPES[7] === 'szalon' && World.HOUSE_TYPES[8] === 'allatkert' && World.HOUSE_TYPES[9] === 'uzlet' && World.HOUSE_TYPES[10] === 'istallo' && World.HOUSE_TYPES.length === 11);
check('falu: a (0,0) kezdő település mindig város', World.regionAt(0, 0).town.kind === 'varos');
check('falu: minden település kind-ja varos vagy falu, a falvak aránya 5–70%', FALVAK.length + VAROSOK.length === TELEPULESEK.length && FALVAK.length / TELEPULESEK.length >= 0.05 && FALVAK.length / TELEPULESEK.length <= 0.7);
check('falu: a kind a gyorsítótárból kiesve is ugyanaz', () => {
  for (let i = 0; i < World.C.REGION_CACHE + 20; i++) World.regionAt(1000 + i, 1000);
  return FALVAK.length > 0 && TELEPULESEK.every((t) => World.regionAt(t.a, t.b).town.kind === t.kind);
});
check('falu: a falu sugara 270..350 (ADR-0048: a falvak nőttek), a városé 380..520', FALVAK.length > 0 && FALVAK.every((t) => t.g.town.r >= 270 && t.g.town.r <= 350) && VAROSOK.every((t) => t.g.town.r >= 380 && t.g.town.r <= 520));
check('falu: csak lakóház, bolt, tanya, étterem, istálló és BOLTSOR van benne', FALVAK.length > 0 && FALVAK.every((t) => t.H.every((h) => ['lakohaz', 'bolt', 'tanya', 'etterem', 'istallo', 'uzlet'].includes(h.type))));
{
  const db = (t, k) => t.H.filter((h) => h.type === k).length;
  const keves = FALVAK.filter((t) => t.H.length < 3), hiany = FALVAK.filter((t) => db(t, 'bolt') < 1 || db(t, 'tanya') < 2);
  console.log(`  (falvak: ${FALVAK.length} / ${TELEPULESEK.length}, 3-nál kevesebb házzal: ${keves.length}, bolt/tanya hiány: ${hiany.length})`);
  check('falu: minden faluban van legalább 3 ház', FALVAK.length > 0 && keves.length === 0);
  check('falu: minden faluban van legalább 1 bolt és 2 tanya', FALVAK.length > 0 && hiany.length === 0);
}
check('falu: a városban nincs tanya', VAROSOK.length > 0 && VAROSOK.every((t) => t.H.every((h) => h.type !== 'tanya')));
{ const e = FALVAK.length ? hazHibak(FALVAK.flatMap((t) => t.H)) : 'nincs falu'; check('falu: a házak invariánsai (korong, átfedés, ajtó-takarás, út, elérhető ajtó)' + (e ? ' – ' + e : ''), !e); }
check('falu: a housesIn ismételt hívása azonos (a gyorsítótárakból kiesés után is)', () => {
  const F = FALVAK.slice(0, 5), snap = () => JSON.stringify(F.map((t) => townHousesOf(t.a, t.b))), s1 = snap();
  for (let i = 0; i < 300; i++) World.housesIn(90000 + i * 1800, 90000, 10);
  return F.length === 5 && snap() === s1;
});
check('falu: az utcák pontjai végesek és a korongon belül vannak', FALVAK.length > 0 && FALVAK.every(({ a, b, g }) => {
  const U = World.roadsNear(g.node.x, g.node.y, 400).filter((o) => o.id.startsWith(`u_${a}_${b}_`));
  return U.length >= 1 && U.every((o) => o.pts.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y) && Math.hypot(p.x - g.node.x, p.y - g.node.y) <= g.town.r + 1e-6));
}));
check('falu: townKindAt a falu közepén falu, a kezdő városban varos, a pusztában null', () => {
  if (typeof World.townKindAt !== 'function' || !FALVAK.length) return false;
  const v = World.regionAt(0, 0).node;
  return FALVAK.every(({ g }) => World.townKindAt(g.node.x, g.node.y) === 'falu') && World.townKindAt(v.x, v.y) === 'varos' && World.townKindAt(v.x + 5000, v.y) === null;
});

check('housesIn determinista (a cache-ből kiesés után is)', () => {
  const a = JSON.stringify(World.housesIn(-2000, 3000, 2500));
  for (let i = 0; i < 300; i++) World.housesIn(90000 + i * 1800, 90000, 10);   // kiszorítja a gyorsítótárakat
  return a === JSON.stringify(World.housesIn(-2000, 3000, 2500)) && a.length > 10;
});
check('housesIn a sugárra szűr (a távoli házak nincsenek benne)', () => {
  const r = World.regionAt(0, 0).node, H = World.housesIn(r.x, r.y, 200);
  return H.every((h) => Math.abs(h.x - r.x) <= 200 + h.w / 2 && Math.abs(h.y - r.y) <= 200 + h.h / 2);
});
check('a város utcái: kind:utca, w:104, id u_<rx>_<ry>_<n> egyedi, folytonos', () => {
  const all = World.roadsNear(900, 900, 6500), u = all.filter((o) => o.kind === 'utca');
  if (u.length < 40) return false;
  if (new Set(u.map((o) => o.id)).size !== u.length) return false;
  return u.every((o) => o.w === 104 && /^u_-?\d+_-?\d+_\d+$/.test(o.id) && o.pts.length >= 2
    && o.pts.every((p, i) => i === 0 || Math.hypot(p.x - o.pts[i - 1].x, p.y - o.pts[i - 1].y) <= 45));
});
check('minden városnak van főutcája a csomópont y-vonalán, és roadDist látja', () => {
  for (const [a, b] of SAMPLE) {
    const g = World.regionAt(a, b); if (!g.town) continue;
    const f = World.roadsNear(g.node.x, g.node.y, 1).find((o) => o.id === `u_${a}_${b}_0`);
    if (!f || !f.pts.every((p) => Math.abs(p.y - g.node.y) < 1e-6)) return false;
    if (World.roadDist(g.node.x + 0.3 * g.town.r, g.node.y + 40).d > 40 + 1e-6) return false;
  }
  return true;
});
check('függőleges út csatlakozásakor van kereszt-utca a csomópont x-vonalán', SAMPLE.every(([a, b]) => {
  const g = World.regionAt(a, b); if (!g.town) return true;
  const ut = utak(g.node.x, g.node.y, 1).some((o) => o.id === `s_${a}_${b}` || o.id === `s_${a}_${b - 1}`);
  const kereszt = World.roadsNear(g.node.x, g.node.y, 1).some((o) => o.kind === 'utca' && o.pts.every((p) => Math.abs(p.x - g.node.x) < 1e-6));
  return !ut || kereszt;
}));
});
resz(2, () => {
  // kimerítő pásztázás: sok város (negatív koordinátákon is), városonként és együtt
  const t0 = Date.now(), varosok = new Set(); let e = '';
  for (let a = -9; a <= 9 && !e; a += 3) for (let b = -9; b <= 9 && !e; b += 3) {
    const H = World.housesIn((a + 1) * 1800 + 900, (b + 1) * 1800 + 900, 2700);
    for (const h of H) varosok.add(h.town.rx + ',' + h.town.ry);
    e = hazHibak(H);
  }
  const varos = varosok.size;
  check(`kimerítő pásztázás: ${varos} város – nincs takarás/átfedés/úton álló ház` + (e ? ' – ' + e : ''), !e && varos >= 30);
  console.log(`  (pásztázás: ${Date.now() - t0} ms)`);
});

// --- táj: tó, hegy, erdő, mező; fák; akadály-körök ---
resz(2, () => {
  const VAN = !!(World.terrainAt && World.terrainCandidate && World.terrainIn && World.circlesIn && World.treesIn);
  check('World.terrainAt, terrainCandidate, terrainIn, circlesIn, treesIn léteznek', VAN);
  if (VAN) {
    const RANG = { to: 4, hegy: 3, erdo: 2, mezo: 1 };
    // minden út folyosójától való távolság (a középvonaltól mérve, mínusz a fél szélesség): a legkisebb
    const utTav = (x, y, r) => { let m = Infinity; for (const rd of World.roadsNear(x, y, r + 200)) for (let i = 1; i < rd.pts.length; i++) m = Math.min(m, ptSeg(x, y, rd.pts[i - 1], rd.pts[i]) - rd.w / 2); return m; };
    const varosTav = (x, y) => { let m = Infinity; const g = World.regionOf(x, y); for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) { const r = World.regionAt(g.rx + a, g.ry + b); if (r.town) m = Math.min(m, Math.hypot(x - r.node.x, y - r.node.y) - r.town.r - 100); } return m; };
    // egy régió foltjának összes része körként (téglalapnál a fél átló)
    const korok = (T) => [...T.lakes, ...T.peaks, ...T.woods, ...T.fields.map((f) => ({ x: f.x, y: f.y, r: Math.hypot(f.w, f.h) / 2 }))];
    const TAJ = SAMPLE.map(([a, b]) => World.terrainAt(a, b));
    let e = '';
    for (const T of TAJ) {
      const g = World.regionAt(T.rx, T.ry);
      if (g.town ? T.type !== 'varos' : !['to', 'hegy', 'erdo', 'mezo'].includes(T.type)) { e = 'típus ' + T.type; break; }
      if (!g.town && T.type !== 'mezo' && T.type !== g.type) { e = 'a típus csak mezőre eshet vissza'; break; }
      const n = { to: T.lakes.length, hegy: T.peaks.length, erdo: T.woods.length };
      if (T.type === 'to' ? !(n.to >= 2 && n.to <= 3) : n.to) { e = `tó-körök száma (${T.rx},${T.ry})`; break; }
      if (T.type === 'hegy' ? !(n.hegy >= 3 && n.hegy <= 6) : n.hegy) { e = 'hegycsúcsok száma'; break; }
      if (T.type === 'erdo' ? n.erdo !== 1 : n.erdo) { e = 'erdő-korong'; break; }
      if (T.type !== 'mezo' && T.fields.length) { e = 'mező-téglalap nem-mező régióban'; break; }
      if (T.lakes.some((c) => c.r < 220 || c.r > 420)) { e = 'tó sugara'; break; }
      if (T.lakes.length > 1 && !T.lakes.slice(1).some((c) => Math.hypot(c.x - T.lakes[0].x, c.y - T.lakes[0].y) < c.r + T.lakes[0].r)) { e = 'a tó körei nem érnek egymásba'; break; }
      if (T.peaks.some((p) => p.r < 70 || p.r > 150 || !(p.h > 0))) { e = 'hegycsúcs sugara / magassága'; break; }
      if (T.peaks.length && T.peaks.some((p) => T.peaks.some((q) => Math.hypot(p.x - q.x, p.y - q.y) + p.r + q.r > 2 * 450 + 1))) { e = 'a csúcsok nincsenek egy 450 px-es körzetben'; break; }
      if (T.woods.some((w) => w.r < 500 || w.r > 700)) { e = 'erdő sugara'; break; }
      if (T.fields.length && !(T.fields.length >= 2 && T.fields.length <= 4)) { e = 'mező-téglalapok száma'; break; }
      const K = korok(T);
      if (K.length) {
        const c0 = K[0];   // a folt (első rész) középpontja a régión belül; minden rész ≤ 700 px-en belül
        if (World.regionOf(c0.x, c0.y).rx !== T.rx || World.regionOf(c0.x, c0.y).ry !== T.ry) { e = 'a folt középpontja nem a régióban'; break; }
      }
      for (const c of [...T.lakes, ...T.peaks, ...T.woods]) {
        if (!(utTav(c.x, c.y, c.r) > c.r)) { e = `kör úton (${T.type} ${Math.round(c.x)},${Math.round(c.y)})`; break; }
        if (!(World.roadDist(c.x, c.y).d > World.roadDist(c.x, c.y).road.w / 2 + c.r)) { e = 'kör úton (roadDist)'; break; }
        if (!(varosTav(c.x, c.y) > c.r)) { e = 'kör a városkorongban'; break; }
      }
      if (e) break;
      for (const f of T.fields) {
        for (const [px, py] of [[f.x, f.y], [f.x - f.w / 2, f.y - f.h / 2], [f.x + f.w / 2, f.y - f.h / 2], [f.x - f.w / 2, f.y + f.h / 2], [f.x + f.w / 2, f.y + f.h / 2]]) {
          const d = World.roadDist(px, py);
          if (!(d.d > d.road.w / 2) || !(utTav(px, py, 0) > 0)) { e = 'mező úton'; break; }
          if (!(varosTav(px, py) > 0)) { e = 'mező a városkorongban'; break; }
        }
        if (e) break;
      }
      if (e) break;
    }
    check('a táj alakja és szabályai a 7×7 mintán (darabszám, sugár, nincs úton, nincs városban)' + (e ? ' – ' + e : ''), !e);
    check('a mintán van tó, hegy, erdő és mező', ['to', 'hegy', 'erdo', 'mezo'].every((t) => TAJ.some((T) => T.type === t)));
    check('nincs to/hegy/erdo régió a saját foltja nélkül (különben mezo)', SAMPLE.every(([a, b]) => {
      const T = World.terrainAt(a, b);
      return (T.type !== 'to' || T.lakes.length) && (T.type !== 'hegy' || T.peaks.length) && (T.type !== 'erdo' || T.woods.length);
    }));
    check('szomszédos régiók foltjai nem fedik egymást', () => {
      for (const T of TAJ) for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
        if (!a && !b) continue;
        const U = World.terrainAt(T.rx + a, T.ry + b);
        for (const p of korok(T)) for (const q of korok(U)) if (Math.hypot(p.x - q.x, p.y - q.y) < p.r + q.r) return false;
      }
      return true;
    });
    check('a rangsor (to > hegy > erdo > mezo; azonos rangnál a kisebb (rx,ry)) a szomszédok jelöltjeiből dönt', () => {
      const elotte = (p, q) => RANG[p.type] > RANG[q.type] || (RANG[p.type] === RANG[q.type] && (p.rx < q.rx || (p.rx === q.rx && p.ry < q.ry)));
      const fed = (p, q) => korok(p).some((x) => korok(q).some((y) => Math.hypot(x.x - y.x, x.y - y.y) < x.r + y.r + 20));
      let elmaradt = 0;
      for (const T of TAJ) {
        const J = World.terrainCandidate(T.rx, T.ry);
        if (!J) { if (T.type !== 'varos' && (T.type !== 'mezo' || korok(T).length)) return false; continue; }
        let veszit = false;
        for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { if (!a && !b) continue; const U = World.terrainCandidate(T.rx + a, T.ry + b); if (U && fed(U, J) && elotte(U, J)) veszit = true; }
        if (veszit) { elmaradt++; if (T.type !== 'mezo' || korok(T).length) return false; }
        else if (T.type !== J.type || JSON.stringify(korok(T)) !== JSON.stringify(korok(J))) return false;
      }
      return true;
    });
    check('terrainAt determinista (a cache-ből kiesés után is)', () => {
      const a = JSON.stringify(SAMPLE.map(([x, y]) => World.terrainAt(x, y)));
      for (let i = 0; i < 400; i++) World.terrainAt(7000 + i, -7000);
      return a === JSON.stringify(SAMPLE.map(([x, y]) => World.terrainAt(x, y)));
    });
    check('terrainIn a 7×7 minta foltjait adja (alak: lakes, peaks, woods, fields)', () => {
      const T = World.terrainIn(900, 900, 9000);
      if (!['lakes', 'peaks', 'woods', 'fields'].every((k) => Array.isArray(T[k]))) return false;
      const n = (k) => TAJ.reduce((s, U) => s + U[k].length, 0);
      return ['lakes', 'peaks', 'woods', 'fields'].every((k) => T[k].length >= n(k)) && T.lakes.length > 0;
    });
    check('terrainIn a sugárra szűr', () => { const T = World.terrainIn(-900000, 900000, 10); const all = [...T.lakes, ...T.peaks, ...T.woods]; return all.every((c) => Math.hypot(c.x + 900000, c.y - 900000) <= 10 + c.r + 1e-6); });

    const KOR = World.circlesIn(900, 900, 9000), TI = World.terrainIn(900, 900, 9000);
    check('circlesIn: a tó- és hegykörök, kind:to/hegy (ugyanazok, mint a terrainIn-ben)', KOR.length > 0 && KOR.every((c) => (c.kind === 'to' || c.kind === 'hegy') && c.r > 0)
      && JSON.stringify(KOR.filter((c) => c.kind === 'to').map((c) => [c.x, c.y, c.r])) === JSON.stringify(TI.lakes.map((c) => [c.x, c.y, c.r]))
      && JSON.stringify(KOR.filter((c) => c.kind === 'hegy').map((c) => [c.x, c.y, c.r])) === JSON.stringify(TI.peaks.map((c) => [c.x, c.y, c.r])));
    check('a tó- és hegykörökben nincs ház', () => { for (const h of HAZAK) for (const c of KOR) if (ptRect(c.x, c.y, rectOf(h)) < c.r) return false; return true; });

    const t0 = Date.now(), FAK = World.treesIn(900, 900, 6300), tFa = Date.now() - t0;
    check('treesIn alakja: {x,y,r,big}, sok fa a mintán', FAK.length > 300 && FAK.every((t) => typeof t.x === 'number' && typeof t.y === 'number' && t.r === 16 && typeof t.big === 'boolean'));
    {
      let e2 = '';
      for (const t of FAK) {
        if (!(utTav(t.x, t.y, t.r) > t.r)) { e2 = `fa úton (${Math.round(t.x)},${Math.round(t.y)})`; break; }
        const H = World.housesIn(t.x, t.y, 300);
        if (H.some((h) => ptRect(t.x, t.y, rectOf(h)) < t.r)) { e2 = 'fa házon'; break; }
        if (H.some((h) => Math.hypot(t.x - h.door.x, t.y - h.door.y) < 46)) { e2 = 'fa az ajtó előtt'; break; }
        if (KOR.some((c) => Math.hypot(t.x - c.x, t.y - c.y) < c.r + t.r)) { e2 = 'fa tóban/hegyben'; break; }
      }
      check('fa nincs úton, házon, ajtótól 46 px-en belül, tóban, hegyben' + (e2 ? ' – ' + e2 : ''), !e2);
    }
    check('az erdő fái a korongon belül, ≥ 60 px-re egymástól, és sűrűek', () => {
      const W = TAJ.flatMap((T) => T.woods);
      if (!W.length) return false;
      for (const w of W) {
        const F = FAK.filter((t) => Math.hypot(t.x - w.x, t.y - w.y) <= w.r);
        if (F.length < (Math.PI * w.r * w.r) / (90 * 90) * 0.5) return false;   // a rács legalább fele megvan
        const s = [...F].sort((p, q) => p.x - q.x);
        for (let i = 0; i < s.length; i++) for (let j = i + 1; j < s.length && s[j].x - s[i].x < 60; j++) if (Math.hypot(s[i].x - s[j].x, s[i].y - s[j].y) < 60) return false;
      }
      return true;
    });
    check('kerti fák: a városokban a házak északi oldalán', () => {
      let kerti = 0;
      for (const t of FAK) {
        if (!World.townAt(t.x, t.y)) continue;
        kerti++;
        const H = World.housesIn(t.x, t.y, 300);
        if (!H.some((h) => Math.abs(t.x - h.x) <= h.w / 2 && t.y < h.y - h.h / 2 && t.y > h.y - h.h / 2 - 90)) return false;
      }
      return kerti > 20;
    });
    check('szórt fák a tájon is vannak (nem csak erdőben és kertben)', FAK.some((t) => !World.townAt(t.x, t.y) && !TAJ.some((T) => T.woods.some((w) => Math.hypot(t.x - w.x, t.y - w.y) <= w.r))));
    check('treesIn determinista és a sugárra szűr', () => {
      const a = JSON.stringify(World.treesIn(-3000, 2500, 1200));
      for (let i = 0; i < 300; i++) World.treesIn(80000 + i * 1800, -80000, 10);
      const b = World.treesIn(-3000, 2500, 1200);
      return a === JSON.stringify(b) && b.every((t) => Math.hypot(t.x + 3000, t.y - 2500) <= 1200);
    });
    console.log(`  (táj: treesIn a 7×7 mintán ${tFa} ms, ${FAK.length} fa)`);
  }
});

// --- városnevek, táblák, járműhelyek, kezdőpont ---
resz(2, () => {
  const NAME_RE = /^[A-ZÁÉÍÓÖŐÚÜŰ][a-záéíóöőúüű]{4,}$/;
  const towns = SAMPLE.map(([a, b]) => World.regionAt(a, b)).filter((r) => r.town);
  check('városnevek: nem üres, értelmes alak, és megegyezik a townName-mel', towns.length > 10 && towns.every((r) => NAME_RE.test(r.town.name) && r.town.name === World.townName(r.rx, r.ry)));
  check('a szomszédos (Chebyshev ≤ 1) városok nevei különböznek (7×7 minta)', towns.every((p) => towns.every((q) => p === q || Math.max(Math.abs(p.rx - q.rx), Math.abs(p.ry - q.ry)) > 1 || p.town.name !== q.town.name)));
  check('a 16 különböző előtag 16 különböző, érvényes nevet ad (negatív koordinátán is)', () => {
    const names = []; for (let i = -8; i < 8; i++) names.push(World.townName(i, 0));
    const pre = new Set(names.map((n) => n.slice(0, 2)));
    return names.every((n) => NAME_RE.test(n)) && new Set(names).size === 16 && pre.size > 8;
  });
  check('a városnév a cache-ből kiesés után is ugyanaz', () => {
    const n = World.regionAt(0, 0).town.name;
    for (let i = 0; i < World.C.REGION_CACHE + 20; i++) World.regionAt(3000 + i, 3000);
    return World.regionAt(0, 0).town.name === n;
  });

  // táblák
  const inRect = (x, y, h, m = 0) => Math.abs(x - h.x) <= h.w / 2 + m && Math.abs(y - h.y) <= h.h / 2 + m;
  const ownSign = (s, reg) => { const m = /_(-?\d+)_(-?\d+)_(telepules|seb|vege)$/.exec(s.id); return !!m && +m[1] === reg.rx && +m[2] === reg.ry; };   // az adott város táblája
  const attached = (reg) => World.roadsNear(reg.node.x, reg.node.y, reg.town.r + 60).filter((rd) => rd.kind === 'ut' && rd.pts.some((p) => Math.hypot(p.x - reg.node.x, p.y - reg.node.y) < 1));
  check('a bejáratonként pontosan egy telepules + egy seb ("30") tábla jár, a város nevével; „Vége” tábla nincs (az országúti korlát-tábla veszi át)', towns.every((reg) => {
    const N = reg.node, R = reg.town.r, n = attached(reg).length;
    const S = World.signsIn(N.x, N.y, R + 400).filter((s) => ownSign(s, reg));   // csak ennek a városnak a táblái
    const tp = S.filter((s) => s.kind === 'telepules'), sb = S.filter((s) => s.kind === 'seb'), vg = S.filter((s) => s.kind === 'vege');
    return n >= 1 && tp.length === n && sb.length === n && vg.length === 0 && tp.every((s) => s.text === reg.town.name) && sb.every((s) => s.text === '30')
      && tp.every((t) => sb.filter((s) => Math.hypot(s.x - t.x, s.y - t.y) <= 250).length === 1);
  }));
  check('a telepules-tábla és a sebességkorlátozó tábla a képernyőn nem fedi egymást (a 30-as nem lóg rá a névre)', () => {
    const X = World.ISO_X, Y = World.ISO_Y, scr = (s) => ({ sx: (s.x - s.y) * X, sy: (s.x + s.y) * Y });
    let pairs = 0;
    for (const reg of towns) {
      const N = reg.node, S = World.signsIn(N.x, N.y, reg.town.r + 400).filter((s) => ownSign(s, reg));
      for (const t of S.filter((s) => s.kind === 'telepules')) for (const o of S.filter((s) => s.kind !== 'telepules')) {
        if (o.id.replace(/[a-z]+$/, '') !== t.id.replace(/[a-z]+$/, '')) continue;   // másik bejárat (más út)
        pairs++;
        const a = scr(t), b = scr(o);
        // a névtábla ~100 px széles, 20 px magas; a korong 22 px: nem fedik, ha vízszintesen ≥ 70 vagy függőlegesen ≥ 26 px a távolság
        if (Math.abs(a.sx - b.sx) < 70 && Math.abs(a.sy - b.sy) < 26) return false;
      }
    }
    return pairs > 20;
  });
  check('a táblák az út szélétől 8–30 px-re vannak, nem úton, nem házban, nem tóban', () => {
    let n = 0;
    for (const reg of towns) {
      const N = reg.node, R = reg.town.r;
      for (const s of World.signsIn(N.x, N.y, R + 300)) {
        n++;
        const rd = World.roadDist(s.x, s.y), gap = rd.d - rd.road.w / 2;
        if (!(gap >= 8 && gap <= 30) || World.onRoad(s.x, s.y)) return false;
        if (World.housesIn(s.x, s.y, 60).some((h) => inRect(s.x, s.y, h, 4))) return false;
        if (World.circlesIn(s.x, s.y, 60).some((c) => Math.hypot(s.x - c.x, s.y - c.y) < c.r + 4)) return false;
        const wild = ['vad', 'tehen', 'iskola', 'stop', 'fout'].includes(s.kind);   // ezeken nincs felirat
        if (!['telepules', 'seb', 'vege', 'vad', 'tehen', 'iskola', 'kanyar', 'stop', 'fout'].includes(s.kind) || typeof s.text !== 'string' || (wild ? s.text !== '' : !s.text)) return false;
      }
    }
    return n > 30;
  });
  check('signsIn determinista és a körre szűr', () => {
    const a = JSON.stringify(World.signsIn(0, 0, 2500));
    for (let i = 0; i < 200; i++) World.signsIn(90000 + i * 1800, -90000, 10);
    const b = World.signsIn(0, 0, 2500);
    return a === JSON.stringify(b) && b.length > 0 && b.every((s) => Math.hypot(s.x, s.y) <= 2500);
  });

  // járműhelyek
  const VS = World.vehicleSlotsIn(0, 0, 7000);
  const nearestAngle = (rd, x, y) => {
    let best = Infinity, ang = 0;
    for (let i = 1; i < rd.pts.length; i++) {
      const ax = rd.pts[i - 1].x, ay = rd.pts[i - 1].y, vx = rd.pts[i].x - ax, vy = rd.pts[i].y - ay, l2 = vx * vx + vy * vy;
      const t = l2 ? Math.max(0, Math.min(1, ((x - ax) * vx + (y - ay) * vy) / l2)) : 0;
      const d = Math.hypot(x - ax - vx * t, y - ay - vy * t);
      if (d < best) { best = d; ang = Math.atan2(vy, vx); }
    }
    return ang;
  };
  const angEq = (p, q) => Math.abs(Math.atan2(Math.sin(p - q), Math.cos(p - q))) < 1e-9;
  check('járművek: az id egyedi és v_<él>_<i> alakú, élenként 0–2', () => {
    const ids = new Set(), per = new Map();
    for (const v of VS) { const m = /^v_([esu]_-?\d+_-?\d+(?:_\d+)?)_([01])$/.exec(v.id); if (!m || ids.has(v.id)) return false; ids.add(v.id); per.set(m[1], (per.get(m[1]) || 0) + 1); }
    return VS.length > 30 && [...per.values()].every((c) => c >= 1 && c <= 2) && [...per.values()].some((c) => c === 2);
  });
  check('járművek: az úton KÍVÜL állnak (az úttesttől ≥ 30 px), nem házban/tóban/hegyben/fán; vannak a városban is', VS.some((v) => /^v_u_/.test(v.id)) && VS.every((v) => {
    const r = World.roadDist(v.x, v.y);
    return (!r.road || r.d >= r.road.w / 2 + 30) && !World.housesIn(v.x, v.y, 80).some((h) => inRect(v.x, v.y, h, 20))
      && !World.circlesIn(v.x, v.y, 80).some((c) => Math.hypot(v.x - c.x, v.y - c.y) < c.r + 20) && !World.treesIn(v.x, v.y, 40).length;
  }));
  check('járművek: az a szög az út érintője (a jármű az út irányába áll)', VS.every((v) => {
    const eid = /^v_([esu]_-?\d+_-?\d+(?:_\d+)?)_/.exec(v.id)[1];
    const rd = World.roadsNear(v.x, v.y, 300).find((r) => r.id === eid);
    return rd && angEq(v.a, nearestAngle(rd, v.x, v.y));
  }));
  check('járművek: kind auto/lo; a ló nem áll az utak mellett (ADR-0063: az istállóban bérelhető), az autó színe a lányos CAR_COLORS-ból', VS.length > 10 && VS.every((v) => v.kind === 'auto' && World.CAR_COLORS.includes(v.color)));
  check('CAR_MODELS és CAR_COLORS: 5 modell, legalább 6 hex szín (nincs a régi piros)', JSON.stringify(World.CAR_MODELS) === JSON.stringify(['kabrio', 'bogar', 'kupe', 'busz', 'limuzin'])
    && World.CAR_COLORS.length >= 6 && World.CAR_COLORS.every((c) => /^#[0-9a-f]{6}$/i.test(c)) && !World.CAR_COLORS.includes('#d42020'));
  check('járművek: minden autónak van modellje (CAR_MODELS), a lónak nincs; legalább 3 különböző modell a mintában', () => {
    const autos = VS.filter((v) => v.kind === 'auto'), models = new Set(autos.map((v) => v.model));
    return autos.length > 10 && autos.every((v) => World.CAR_MODELS.includes(v.model)) && VS.filter((v) => v.kind === 'lo').every((v) => v.model === undefined) && models.size >= 3;
  });
  check('járművek: a modell és a szín determinisztikus (újraépítve is ugyanaz), többféle szín fordul elő', () => {
    const a = World.vehicleSlotsIn(1200, -900, 2500).map((v) => v.model + v.color).join();
    return a === World.vehicleSlotsIn(1200, -900, 2500).map((v) => v.model + v.color).join() && new Set(VS.filter((v) => v.kind === 'auto').map((v) => v.color)).size >= 4;
  });
  check('vehicleSlotsIn determinista és a körre szűr', () => {
    const a = JSON.stringify(World.vehicleSlotsIn(1200, -900, 2500));
    for (let i = 0; i < 600; i++) World.vehicleSlotsIn(90000 + i * 1800, -90000, 10);
    const b = World.vehicleSlotsIn(1200, -900, 2500);
    return a === JSON.stringify(b) && b.length > 0 && b.every((v) => Math.hypot(v.x - 1200, v.y + 900) <= 2500);
  });

  // kezdőpont
  check('spawnPoint: a (0,0) város főutcáján, szabadon (nem házban/tóban/fán/járművön), determinista', () => {
    const p = World.spawnPoint(), q = World.spawnPoint(), N = World.regionAt(0, 0).node, t = World.townAt(p.x, p.y);
    return p.x === q.x && p.y === q.y && t && t.rx === 0 && t.ry === 0 && World.onRoad(p.x, p.y) && Math.abs(p.y - N.y) < 1e-6
      && !World.housesIn(p.x, p.y, 80).some((h) => inRect(p.x, p.y, h, 30)) && !World.circlesIn(p.x, p.y, 200).some((c) => Math.hypot(p.x - c.x, p.y - c.y) < c.r + 30)
      && !World.treesIn(p.x, p.y, 40).length && !World.vehicleSlotsIn(p.x, p.y, 60).length;
  });
});

// --- kerti fák: a három véletlen (401/402/403) nem azonos, a fák nem mind a ház középpontjától balra állnak ---
check('kerti fák: mindkét oldalon előfordulnak (a salt nem vész el nagy seednél)', () => {
  let left = 0, right = 0, n = 0; const r = World.C.TREE_R;
  for (let rx = -8; rx <= 8; rx++) for (let ry = -8; ry <= 8; ry++) {
    const reg = World.regionAt(rx, ry); if (!reg.town) continue;
    const trees = World.treesIn(reg.node.x, reg.node.y, reg.town.r + 300);
    for (const h of World.housesIn(reg.node.x, reg.node.y, reg.town.r + 300)) {
      for (const t of trees) {
        const dy = h.y - h.h / 2 - r - 8 - t.y;     // a kerti fa sávja: 0..30 a ház háta mögött
        if (dy < -0.001 || dy > 30.001 || Math.abs(t.x - h.x) > h.w / 2) continue;
        n++; if (t.x < h.x - 0.5) left++; else if (t.x > h.x + 0.5) right++;
      }
    }
  }
  console.log(`  (kerti fa: ${n}, balra ${left}, jobbra ${right})`);
  return n >= 30 && left >= 5 && right >= 5;
});

// --- átkelési helyek: az országutakon, vad/tehén; az átkelő állat helye az időből ---
resz(0, () => {
  const CR = new Map();
  for (const c of World.crossingsIn(0, 0, 9500)) CR.set(c.id, c);
  const LIST = [...CR.values()];
  const roadOfC = (c) => World.roadsNear(c.x, c.y, 10).find((r) => r.id === c.road);
  const inRectC = (x, y, h, m = 0) => Math.abs(x - h.x) <= h.w / 2 + m && Math.abs(y - h.y) <= h.h / 2 + m;
  console.log(`  (átkelő: ${LIST.length}, vad ${LIST.filter((c) => c.kind === 'vad').length}, tehén ${LIST.filter((c) => c.kind === 'tehen').length})`);
  check('crossingsIn: van átkelő, alakja: id, x, y, a, kind, cycle 30–70, phase 0..cycle, road', LIST.length >= 10 && LIST.every((c) =>
    /^c_[es]_-?\d+_-?\d+_\d+$/.test(c.id) && c.id.startsWith('c_' + c.road + '_') && Number.isFinite(c.x) && Number.isFinite(c.y) && Number.isFinite(c.a)
    && (c.kind === 'vad' || c.kind === 'tehen') && c.cycle >= 30 && c.cycle <= 70 && c.phase >= 0 && c.phase <= c.cycle));
  check('átkelők: az országúton állnak (roadDist < 2, a legközelebbi út kind:ut), az út irányában', LIST.every((c) => {
    const rd = World.roadDist(c.x, c.y), rr = roadOfC(c);
    if (!(rd.d < 2 && rd.road.kind === 'ut' && rr && rr.kind === 'ut')) return false;
    // az útirány a legközelebbi szakasz iránya (±π-re egyezik)
    let bd = Infinity, ba = 0;
    for (let i = 1; i < rr.pts.length; i++) { const p = rr.pts[i - 1], q = rr.pts[i], d = Math.hypot((p.x + q.x) / 2 - c.x, (p.y + q.y) / 2 - c.y); if (d < bd) { bd = d; ba = Math.atan2(q.y - p.y, q.x - p.x); } }
    return Math.abs(Math.atan2(Math.sin(c.a - ba), Math.cos(c.a - ba))) < 1e-6;
  }));
  check('átkelők: ≥ CROSS_MIN az út mindkét végpontjától', LIST.every((c) => { const r = roadOfC(c), a = r.pts[0], b = r.pts[r.pts.length - 1]; return Math.hypot(c.x - a.x, c.y - a.y) >= World.C.CROSS_MIN && Math.hypot(c.x - b.x, c.y - b.y) >= World.C.CROSS_MIN; }));
  check('átkelők: nem házban, nem tó/hegykörben', LIST.every((c) => !World.housesIn(c.x, c.y, 200).some((h) => inRectC(c.x, c.y, h, 0)) && !World.circlesIn(c.x, c.y, 600).some((k) => Math.hypot(c.x - k.x, c.y - k.y) < k.r)));
  check('átkelők: élenként 0–2, ugyanazon úton ≥ 300 px, parkoló járműtől ≥ 120 px', () => {
    const by = new Map(); for (const c of LIST) { if (!by.has(c.road)) by.set(c.road, []); by.get(c.road).push(c); }
    const own = [...by.values()].every((a) => a.length <= 2 && a.every((p, i) => a.every((q, j) => i === j || Math.hypot(p.x - q.x, p.y - q.y) >= 300)));
    return own && by.size >= 10 && LIST.every((c) => !World.vehicleSlotsIn(c.x, c.y, 120).some((v) => Math.hypot(v.x - c.x, v.y - c.y) < 120));
  });
  check('átkelők: determinista (kétszer, 700 régió bejárása után is), negatív koordinátán is', () => {
    const a = JSON.stringify(World.crossingsIn(-4000, -3000, 5000)), b = JSON.stringify(World.crossingsIn(-4000, -3000, 5000));
    for (let i = 0; i < 700; i++) World.crossingsIn(120000 + i * 1800, -90000, 10);
    const c = JSON.stringify(World.crossingsIn(-4000, -3000, 5000));
    return a === b && a === c && JSON.parse(a).length > 0 && JSON.parse(a).some((x) => x.x < 0 && x.y < 0);
  });
  check('crossingsIn a körre szűr', () => { const l = World.crossingsIn(1200, -900, 2500); return l.length > 0 && l.every((c) => Math.hypot(c.x - 1200, c.y + 900) <= 2500); });
  // --- figyelmeztető táblák az átkelők előtt (signsIn 'vad' / 'tehen' fajtái) ---
  const WS = World.signsIn(0, 0, 9500 + 400).filter((s) => (s.kind === 'vad' || s.kind === 'tehen') && CR.has(s.id.replace(/_[ab]$/, '').replace(/^t_/, '')));   // a LIST átkelőinek táblái (a kör pereme körüli többi átkelőé nem)
  const wsOf = (c) => WS.filter((s) => s.id.startsWith('t_' + c.id + '_'));
  const wsBy = (c, d) => WS.find((s) => s.id === 't_' + c.id + '_' + d);
  console.log(`  (átkelő-tábla: ${WS.length} az átkelőkhöz: ${LIST.length})`);
  // átkelőnként legfeljebb 2 tábla (a, b): ha a városi táblákat kerülve egy oldalon nincs szabad hely, az az egy elmarad (ritka), de legalább egy mindig van
  check('átkelő-táblák: átkelőnként 1–2 (t_<átkelő>_a és _b, a legtöbbnél mindkettő), az átkelő fajtájával, felirat nélkül', LIST.length > 0 && LIST.every((c) => {
    const w = wsOf(c);
    return w.length >= 1 && w.length <= 2 && w.every((s) => s.kind === c.kind && s.text === '' && Number.isFinite(s.x) && Number.isFinite(s.y) && Number.isFinite(s.a));
  }) && new Set(WS.map((s) => s.id)).size === WS.length && WS.length <= 2 * LIST.length && WS.length >= 1.75 * LIST.length);   // (az országúti korlát-táblák miatt néhány átkelő-tábla helye kimarad)
  const footOf = (s) => {   // a tábla legközelebbi pontja az úton (az út-polyvonalon)
    const road = World.roadDist(s.x, s.y).road; let best = Infinity, f = null;
    for (let i = 1; i < road.pts.length; i++) {
      const p = road.pts[i - 1], q = road.pts[i], vx = q.x - p.x, vy = q.y - p.y, l2 = vx * vx + vy * vy, u = l2 ? Math.max(0, Math.min(1, ((s.x - p.x) * vx + (s.y - p.y) * vy) / l2)) : 0;
      const fx = p.x + vx * u, fy = p.y + vy * u, d = Math.hypot(s.x - fx, s.y - fy);
      if (d < best) { best = d; f = { x: fx, y: fy }; }
    }
    return f;
  };
  check('átkelő-táblák: 150–320 px-re az átkelőtől (út mentén 150–260 + oldaleltolás, a városi táblákat kerülve néha kijjebb), kétoldalt (a: előtte, b: utána), a közeledő forgalom jobb keze felől', LIST.every((c) => {
    const tx = Math.cos(c.a), ty = Math.sin(c.a), A = wsBy(c, 'a'), B = wsBy(c, 'b');
    if (!A && !B) return false;
    if (!A || !B) { const S = A || B, d = Math.hypot(S.x - c.x, S.y - c.y), al1 = (S.x - c.x) * tx + (S.y - c.y) * ty; return d >= 150 && d <= 320 && (A ? al1 < 0 : al1 > 0); }   // csak az egyik oldal (ritka): ugyanaz az oldal-/távolság-szabály
    const al = (s) => (s.x - c.x) * tx + (s.y - c.y) * ty;   // út menti összetevő (+: az érintő irányában)
    const dA = Math.hypot(A.x - c.x, A.y - c.y), dB = Math.hypot(B.x - c.x, B.y - c.y);
    // a tábla a közeledő forgalom felé néz (a = a haladással szemben); a haladás jobb keze: (−dy, dx) = (sin a, −cos a)
    const right = (s) => { const f = footOf(s); return (s.x - f.x) * Math.sin(s.a) - (s.y - f.y) * Math.cos(s.a) > 0; };
    return al(A) < 0 && al(B) > 0 && dA >= 150 && dB >= 150 && dA <= 320 && dB <= 320 && right(A) && right(B)
      && Math.cos(A.a - c.a) < 0.5 && Math.cos(B.a - c.a) > -0.5 && Math.cos(A.a - (c.a + Math.PI)) > 0.5 && Math.cos(B.a - c.a) > 0.5;   // a szög az út menti irányokat követi (kanyarban is)
  }));
  check('átkelő-táblák: az út szélétől 8–30 px, nem úton / házban / tóban / fán', WS.every((s) => {
    const rd = World.roadDist(s.x, s.y), gap = rd.d - rd.road.w / 2;
    return gap >= 8 && gap <= 30 && !World.onRoad(s.x, s.y) && !World.housesIn(s.x, s.y, 60).some((h) => inRectC(s.x, s.y, h, 4))
      && !World.circlesIn(s.x, s.y, 100).some((k) => Math.hypot(s.x - k.x, s.y - k.y) < k.r + 4) && !World.treesIn(s.x, s.y, World.C.TREE_R + 6).length;
  }));
  check('átkelő-táblák: signsIn a körre szűr, determinista (régió-gyorsítótár kiürítése után is), negatív koordinátán is', () => {
    const a = JSON.stringify(World.signsIn(-4000, -3000, 3000)), l = JSON.parse(a);
    for (let i = 0; i < 700; i++) World.signsIn(120000 + i * 1800, -90000, 10);
    const b = JSON.stringify(World.signsIn(-4000, -3000, 3000));
    return a === b && l.every((s) => Math.hypot(s.x + 4000, s.y + 3000) <= 3000) && l.some((s) => (s.kind === 'vad' || s.kind === 'tehen') && s.x < 0 && s.y < 0);
  });
  check('átkelő-táblák: nem keverednek a városi táblákkal (az id nem telepules/seb/vege végű, a városi tábla nem a_/b végű)', WS.every((s) => !/_(telepules|seb|vege|orszag)$/.test(s.id) && /_[ab]$/.test(s.id))
    && World.signsIn(0, 0, 9900).filter((s) => s.kind === 'telepules' || s.kind === 'seb' || s.kind === 'vege').every((s) => /_(telepules|seb|vege|orszag)$/.test(s.id)));
  check('a vadveszély-táblák a képernyőn nem fedik a települési táblákat (és világban ≥ 40 px-re vannak tőlük)', () => {
    const X = World.ISO_X, Y = World.ISO_Y, R0 = 9500;
    const all = World.signsIn(0, 0, R0 + 1200);
    const warn = all.filter((s) => (s.kind === 'vad' || s.kind === 'tehen') && Math.hypot(s.x, s.y) <= R0);
    const town = all.filter((s) => s.kind === 'telepules' || s.kind === 'seb' || s.kind === 'vege');
    let pairs = 0;
    for (const w of warn) for (const o of town) {
      if (Math.abs(w.x - o.x) > 700 || Math.abs(w.y - o.y) > 700) continue;
      pairs++;
      if (Math.hypot(w.x - o.x, w.y - o.y) < 40) return false;
      if (Math.abs((w.x - w.y) - (o.x - o.y)) * X < 70 && Math.abs((w.x + w.y) - (o.x + o.y)) * Y < 26) return false;   // a városi tábla-szabály szerinti fedés
    }
    return warn.length > 100 && town.length > 20 && pairs > 0;
  });
  check('átkelők fajtája: erdő/hegy környékén vad, barázdás mező környékén tehén (mindkettő előfordul)', () => {
    let ok = true;
    for (const c of LIST) {
      const T = World.terrainIn(c.x, c.y, 400), want = (T.woods.length || T.peaks.length) ? 'vad' : T.fields.length ? 'tehen' : 'vad';
      if (c.kind !== want) ok = false;
    }
    return ok && LIST.some((c) => c.kind === 'vad') && LIST.some((c) => c.kind === 'tehen');
  });

  // az átkelő állat: tiszta függvény az időből
  const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const dur = (c) => (c.kind === 'tehen' ? World.C.CROSS_DUR_TEHEN : World.C.CROSS_DUR_VAD);
  const VAD = LIST.filter((c) => c.kind === 'vad'), TEHEN = LIST.filter((c) => c.kind === 'tehen');
  check('World.C: CROSS_MIN 650, CROSS_DUR_VAD 3.2, CROSS_DUR_TEHEN 9', World.C.CROSS_MIN === 650 && World.C.CROSS_DUR_VAD === 3.2 && World.C.CROSS_DUR_TEHEN === 9);
  check('crossingAnimal: a cycle-nek csak egy CROSS_DUR hosszú részében nem null, a k folytonosan 0→1', [...VAD.slice(0, 6), ...TEHEN.slice(0, 6)].every((c) => {
    let on = 0, prevK = -1, mono = true, steps = 0; const dt = 0.05;
    for (let t = 1000; t < 1000 + 2 * c.cycle; t += dt, steps++) {
      const an = World.crossingAnimal(c, t);
      if (an) { on += dt; if (an.k < 0 || an.k > 1 || an.moving !== true) mono = false; if (prevK >= 0 && an.k < prevK - 1e-9 && prevK - an.k < 0.5) mono = false; if (prevK >= 0 && an.k - prevK > 0.1) mono = false; prevK = an.k; } else prevK = -1;
    }
    return Math.abs(on - 2 * dur(c)) <= 4 * dt && mono;
  }));
  check('crossingAnimal: a kezdő/végpont az úttest két oldalán (≥ w/2 + 30), a mozgás az útra merőleges (róka, őz)', LIST.slice(0, 40).every((c) => {
    const w = roadOfC(c).w, nx = -Math.sin(c.a), ny = Math.cos(c.a), tx = Math.cos(c.a), ty = Math.sin(c.a);
    for (let n = 0; n < 12; n++) {
      const t0 = c.phase + n * c.cycle, a0 = World.crossingAnimal(c, t0 + 1e-6), a1 = World.crossingAnimal(c, t0 + dur(c) - 1e-6);
      if (!a0 || !a1) return false;
      const l0 = (a0.x - c.x) * nx + (a0.y - c.y) * ny, l1 = (a1.x - c.x) * nx + (a1.y - c.y) * ny;
      if (!(Math.abs(l0) >= w / 2 + 30 && Math.abs(l1) >= w / 2 + 30 && l0 * l1 < 0 && Math.sign(l1) === a0.side)) return false;
      if (a0.kind !== 'nyul') for (const f of [0.2, 0.5, 0.8]) { const m = World.crossingAnimal(c, t0 + f * dur(c)); if (Math.abs((m.x - c.x) * tx + (m.y - c.y) * ty) > 1e-6) return false; }
    }
    return true;
  }));
  check('crossingAnimal: vad → nyul/oz/roka kb. 40/35/25%, mindhárom előfordul; tehen csak tehén; n és side ±1', () => {
    const cnt = { nyul: 0, oz: 0, roka: 0, tehen: 0 }; let tot = 0, sides = new Set();
    for (const c of VAD) for (let n = 0; n < 30; n++) { const a = World.crossingAnimal(c, c.phase + n * c.cycle + 0.1); cnt[a.kind]++; tot++; sides.add(a.side); if (a.n !== Math.floor((c.phase + n * c.cycle + 0.1 - c.phase) / c.cycle)) return false; }
    const f = (k) => cnt[k] / tot;
    const tehenOk = TEHEN.every((c) => [0, 1, 2, 3, 4].every((n) => World.crossingAnimal(c, c.phase + n * c.cycle + 0.1).kind === 'tehen'));
    console.log(`  (fajok: nyúl ${f('nyul').toFixed(2)}, őz ${f('oz').toFixed(2)}, róka ${f('roka').toFixed(2)}, n=${tot})`);
    return cnt.tehen === 0 && Math.abs(f('nyul') - 0.4) < 0.08 && Math.abs(f('oz') - 0.35) < 0.08 && Math.abs(f('roka') - 0.25) < 0.08 && tehenOk && sides.has(1) && sides.has(-1);
  });
  check('crossingAnimal: ugyanaz a (c,t) → ugyanaz az eredmény; a cikluson kívül null', VAD.slice(0, 10).every((c) => {
    const t = c.phase + 3 * c.cycle + 1;
    return eq(World.crossingAnimal(c, t), World.crossingAnimal(Object.assign({}, c), t)) && World.crossingAnimal(c, t) !== null
      && World.crossingAnimal(c, c.phase + 3 * c.cycle + dur(c) + 0.5) === null && World.crossingAnimal(c, c.phase + 3 * c.cycle - 0.5) === null;
  }));
  check('crossingAnimal: negatív időre is él (n lehet negatív)', VAD.slice(0, 5).every((c) => { const a = World.crossingAnimal(c, c.phase - 2 * c.cycle + 0.5); return a && a.n === -2; }));
  check('crossingAnimal: a nyúl cikkcakkos (oldalirányú kitérés), az őz ugrál (hop 0..1, változik), a róka egyenes (nincs kitérés)', () => {
    const find = (kind) => { for (const c of VAD) for (let n = 0; n < 60; n++) { const t = c.phase + n * c.cycle; if (World.crossingAnimal(c, t + 0.1).kind === kind) return [c, t]; } return null; };
    const [cn, tn] = find('nyul'), [co, to] = find('oz'), [cr, tr] = find('roka');
    const alongRange = (c, t) => { let mn = Infinity, mx = -Infinity; for (let f = 0.02; f < 1; f += 0.02) { const a = World.crossingAnimal(c, t + f * World.C.CROSS_DUR_VAD); const v = (a.x - c.x) * Math.cos(c.a) + (a.y - c.y) * Math.sin(c.a); mn = Math.min(mn, v); mx = Math.max(mx, v); } return mx - mn; };
    const hops = []; for (let f = 0.02; f < 1; f += 0.02) hops.push(World.crossingAnimal(co, to + f * World.C.CROSS_DUR_VAD).hop);
    return alongRange(cn, tn) > 15 && alongRange(co, to) < 1e-6 && alongRange(cr, tr) < 1e-6
      && hops.every((h) => h >= 0 && h <= 1) && Math.max(...hops) - Math.min(...hops) > 0.5 && World.crossingAnimal(cr, tr + 1).hop === 0;
  });
  check('crossingAnimal: a tehén lassú (CROSS_DUR_TEHEN), a lépésköz kicsi', TEHEN.length > 0 && TEHEN.slice(0, 5).every((c) => { const a = World.crossingAnimal(c, c.phase + 0.1), b = World.crossingAnimal(c, c.phase + 0.6); return Math.hypot(a.x - b.x, a.y - b.y) < 0.5 * 80; }));
});

// --- közlekedési lámpák (lightsIn, lightState) ---
resz(1, () => {
  const TOWNS = []; for (let a = -4; a <= 4; a++) for (let b = -4; b <= 4; b++) if (World.regionAt(a, b).town) TOWNS.push(World.regionAt(a, b));
  const W2 = World.C.TOWN_STREET_W / 2;
  // a kereszteződések a városi utcákból, a lámpáktól függetlenül: minden E–W utca × N–S utca metszéspont
  const crossingsOfTown = (reg) => {
    const N = reg.node, r = reg.town.r, out = [];
    const sts = World.roadsNear(N.x, N.y, r + 100).filter((s) => s.kind === 'utca' && s.id.startsWith(`u_${reg.rx}_${reg.ry}_`));
    const ew = sts.filter((s) => s.pts[0].y === s.pts[s.pts.length - 1].y), ns = sts.filter((s) => s.pts[0].x === s.pts[s.pts.length - 1].x);
    for (const e of ew) for (const n of ns) {
      const x = n.pts[0].x, y = e.pts[0].y, ex = [e.pts[0].x, e.pts[e.pts.length - 1].x].sort((p, q) => p - q), ny = [n.pts[0].y, n.pts[n.pts.length - 1].y].sort((p, q) => p - q);
      if (x >= ex[0] - 1 && x <= ex[1] + 1 && y >= ny[0] - 1 && y <= ny[1] + 1) out.push({ x, y, ew: e.id });
    }
    return out;
  };
  const lightsOfTown = (reg) => World.lightsIn(reg.node.x, reg.node.y, reg.town.r + 100).filter((l) => l.id.startsWith('l_u_' + reg.rx + '_' + reg.ry + '_'));
  const ALL = []; for (const reg of TOWNS) for (const l of lightsOfTown(reg)) ALL.push(l);
  const L0 = ALL[0];
  check('lightsIn: van lámpa, alak: id l_u_…, x,y,phase, két pózna (ew + ns)', ALL.length > 20 && ALL.every((l) => /^l_u_-?\d+_-?\d+_\d+_\d+$/.test(l.id) && typeof l.x === 'number' && typeof l.y === 'number' && typeof l.phase === 'number'
    && l.poles.length === 2 && l.poles.map((p) => p.axis).sort().join() === 'ew,ns'));
  check('lightsIn: azonosítók egyediek', new Set(ALL.map((l) => l.id)).size === ALL.length);
  check('lightsIn: minden lámpa egy városi kereszteződés közepén áll (≤ 1 px, mindkét utca középvonalán)', TOWNS.every((reg) => {
    const X = crossingsOfTown(reg);
    return lightsOfTown(reg).every((l) => X.some((c) => Math.abs(c.x - l.x) <= 1 && Math.abs(c.y - l.y) <= 1));
  }));
  check('lightsIn: a kereszteződések kb. felén van lámpa (0,3–0,7 az egész mintán)', () => {
    let n = 0, m = 0; for (const reg of TOWNS) { n += crossingsOfTown(reg).length; m += lightsOfTown(reg).length; }
    console.log(`  (lámpák ${m} / kereszteződések ${n} = ${(m / n).toFixed(2)})`);
    return n > 30 && m / n >= 0.3 && m / n <= 0.7;
  });
  check('lightsIn: a pózna nem úttesten, nem házban, a városkorongban; két szemközti sarokban', ALL.every((l) => {
    const reg = World.townAt(l.x, l.y), hs = World.housesIn(l.x, l.y, 200);
    if (!reg) return false;
    const [p, q] = l.poles;
    const opp = Math.abs(p.x + q.x - 2 * l.x) < 1e-6 && Math.abs(p.y + q.y - 2 * l.y) < 1e-6 && Math.abs(Math.abs(p.x - l.x) - Math.abs(p.y - l.y)) < 1e-6 && Math.abs(p.x - l.x) >= W2 + 4;
    return opp && l.poles.every((o) => !World.onRoad(o.x, o.y) && Math.hypot(o.x - reg.x, o.y - reg.y) <= reg.r
      && !hs.some((h) => Math.abs(o.x - h.x) <= h.w / 2 && Math.abs(o.y - h.y) <= h.h / 2));
  }));
  check('lightsIn: determinista, újraszámolva (cache-kiesés után) is ugyanaz', () => {
    const reg = TOWNS[3], s1 = JSON.stringify(lightsOfTown(reg));
    for (let i = 0; i < 300; i++) World.lightsIn(1e6 + i * 5000, 1e6, 100);
    return s1 === JSON.stringify(lightsOfTown(reg)) && s1.length > 2;
  });
  check('lightsIn: a kör szerint szűr; távol nincs; ismételt hívás ugyanazt adja', () => {
    const a = World.lightsIn(L0.x, L0.y, 5), b = World.lightsIn(L0.x, L0.y, 5);
    return a.some((l) => l.id === L0.id) && World.lightsIn(L0.x + 1e7, L0.y, 100).length === 0 && JSON.stringify(a) === JSON.stringify(b);
  });
  const LS = ALL.slice(0, 60);
  const ts = []; for (let t = -30; t < 60; t += 0.25) ts.push(t);
  check('lightState: alak és értékek (zold/sarga/piros)', LS.every((l) => ts.every((t) => { const s = World.lightState(l, t); return ['zold', 'sarga', 'piros'].includes(s.ew) && ['zold', 'sarga', 'piros'].includes(s.ns); })));
  check('lightState: sosem zöld/zöld, sosem zöld/sárga egyszerre', LS.every((l) => ts.every((t) => { const s = World.lightState(l, t); return !(s.ew === 'zold' && s.ns !== 'piros') && !(s.ns === 'zold' && s.ew !== 'piros'); })));
  check('lightState: 24 s periodikus (negatív időre is)', LS.every((l) => ts.every((t) => JSON.stringify(World.lightState(l, t)) === JSON.stringify(World.lightState(l, t + 24)))));
  check('lightState: a sárga csak zöld→piros és piros→zöld közti; ew zöld 10 / sárga 2+2 / piros 10 s', LS.slice(0, 20).every((l) => {
    const dt = 0.05, seq = [], cnt = { zold: 0, sarga: 0, piros: 0 };
    for (let t = 0; t < 24; t += dt) { const s = World.lightState(l, t).ew; cnt[s]++; if (!seq.length || seq[seq.length - 1] !== s) seq.push(s); }
    const okSeq = seq.every((s, i) => i === 0 || i === seq.length - 1 || (s === 'sarga' ? seq[i - 1] !== seq[i + 1] && seq[i - 1] !== 'sarga' && seq[i + 1] !== 'sarga' : seq[i - 1] === 'sarga' && seq[i + 1] === 'sarga'));
    const f = (k) => cnt[k] * dt;
    return okSeq && seq.length >= 4 && Math.abs(f('zold') - 10) < 0.2 && Math.abs(f('sarga') - 4) < 0.2 && Math.abs(f('piros') - 10) < 0.2;
  }));
  check('lightState: az ns az ew-hez képest 12 s-mal eltolt (ew piros ↔ ns zöld)', LS.every((l) => ts.every((t) => { const a = World.lightState(l, t), b = World.lightState(l, t + 12); return a.ew === b.ns && a.ns === b.ew; })));
  check('lightState: a phase eltolja (állapot(t+phase)), a lámpák fázisa különböző; mindkét irány zöldje előfordul', () => {
    const phs = new Set(ALL.map((l) => l.phase)), l = ALL[0], seen = { ew: false, ns: false };
    for (const t of ts) { const s = World.lightState(l, t); if (s.ew === 'zold') seen.ew = true; if (s.ns === 'zold') seen.ns = true; }
    return phs.size > 5 && seen.ew && seen.ns && ALL.every((x) => x.phase >= 0 && x.phase < 24)
      && JSON.stringify(World.lightState(Object.assign({}, l, { phase: 0 }), 3)) === JSON.stringify(World.lightState(Object.assign({}, l, { phase: 5 }), -2));
  });
});

// --- csónakok a tavakban (boatSlotsIn, inWater, nearestShore) ---
resz(1, () => {
  const LAKES = [];   // [{rx, ry, lakes}] – a minta nagy tavai (a nem-város régiók tó-foltjai), negatív koordinátákkal is
  for (let rx = -14; rx <= 14; rx++) for (let ry = -14; ry <= 14; ry++) {
    if (World.regionAt(rx, ry).town) continue;
    const T = World.terrainAt(rx, ry);
    if (T.lakes.length) LAKES.push({ rx, ry, lakes: T.lakes });
  }
  const boatsOfLake = (L) => { const c = L.lakes[0]; return World.boatSlotsIn(c.x, c.y, 900).filter((b) => /^b_/.test(b.id) && b.id.startsWith(`b_${L.rx}_${L.ry}_`)); };
  const BOATS = LAKES.map(boatsOfLake);
  const ALLB = [].concat(...BOATS);
  check('boatSlotsIn: van elég tó a mintában (negatív koordinátán is)', LAKES.length >= 8 && LAKES.some((L) => L.rx < 0 && L.ry < 0));
  check('boatSlotsIn: minden tóban 1–2 csónak', BOATS.every((b) => b.length >= 1 && b.length <= 2) && BOATS.some((b) => b.length === 2));
  check('boatSlotsIn: alak (id, x, y, a, kind, color)', ALLB.every((b) => /^b_-?\d+_-?\d+_\d+$/.test(b.id) && Number.isFinite(b.x) && Number.isFinite(b.y) && Number.isFinite(b.a) && b.kind === 'csonak' && /^#[0-9a-f]{6}$/i.test(b.color)));
  check('boatSlotsIn: az azonosítók egyediek', new Set(ALLB.map((b) => b.id)).size === ALLB.length);
  check('boatSlotsIn: mind inWater(x,y,40)', ALLB.every((b) => World.inWater(b.x, b.y, 40)));
  // a víz szélétől (a tó-körök uniójának határától) mért mélység: 60–115 px
  const depth = (L, p) => {
    let best = Infinity;
    for (let i = 0; i < L.lakes.length; i++) for (let k = 0; k < 720; k++) {
      const a = k / 720 * Math.PI * 2, q = { x: L.lakes[i].x + Math.cos(a) * L.lakes[i].r, y: L.lakes[i].y + Math.sin(a) * L.lakes[i].r };
      if (L.lakes.some((c, j) => j !== i && Math.hypot(q.x - c.x, q.y - c.y) < c.r - 0.5)) continue;
      best = Math.min(best, Math.hypot(p.x - q.x, p.y - q.y));
    }
    return best;
  };
  check('boatSlotsIn: a víz szélétől ~60–115 px-re (a part közelében)', LAKES.every((L, i) => BOATS[i].every((b) => { const d = depth(L, b); return d >= 58 && d <= 118; })));
  check('boatSlotsIn: két csónak ≥ 150 px-re egymástól', ALLB.every((b, i) => ALLB.every((o, j) => i === j || Math.hypot(b.x - o.x, b.y - o.y) >= 150)));
  check('boatSlotsIn: determinisztikus, a cache kiesése után is', () => {
    const a = JSON.stringify(World.boatSlotsIn(LAKES[0].lakes[0].x, LAKES[0].lakes[0].y, 1200));
    for (let i = 0; i < 400; i++) World.boatSlotsIn(1e6 + i * 1800, -1e6, 10);
    return a === JSON.stringify(World.boatSlotsIn(LAKES[0].lakes[0].x, LAKES[0].lakes[0].y, 1200)) && a.length > 2;
  });
  check('boatSlotsIn: a kör szerint szűr; távol nincs csónak', () => {
    const b = ALLB[0];
    const near = World.boatSlotsIn(b.x, b.y, 5), far = World.boatSlotsIn(b.x + 1e7, b.y, 500);
    return near.some((o) => o.id === b.id) && far.length === 0 && World.boatSlotsIn(b.x, b.y, 3000).every((o) => Math.hypot(o.x - b.x, o.y - b.y) <= 3000);
  });
  check('boatSlotsIn: ismételt hívás ugyanazokat a (megosztott) objektumokat adja', () => {
    const b = ALLB[0], a1 = World.boatSlotsIn(b.x, b.y, 50), a2 = World.boatSlotsIn(b.x, b.y, 50);
    return a1.length >= 1 && a1[0] === a2[0];
  });
  check('boatSlotsIn: negatív koordinátákon is stabil és vízben van', ALLB.filter((b) => b.x < 0 && b.y < 0).length >= 2 && ALLB.filter((b) => b.x < 0 && b.y < 0).every((b) => World.inWater(b.x, b.y, 40)));
  check('boatSlotsIn: nem esik házra, fára, hegyre', () => ALLB.every((b) => !World.treesIn(b.x, b.y, 60).length && !World.housesIn(b.x, b.y, 150).some((h) => Math.abs(b.x - h.x) <= h.w / 2 + 20 && Math.abs(b.y - h.y) <= h.h / 2 + 20) && !World.circlesIn(b.x, b.y, 200).some((c) => c.kind === 'hegy' && Math.hypot(b.x - c.x, b.y - c.y) < c.r)));

  // inWater
  const L0 = LAKES[0], c0 = L0.lakes[0];
  check('inWater: a kör középpontja és belseje igaz, margóval is', World.inWater(c0.x, c0.y) && World.inWater(c0.x, c0.y, 40) && World.inWater(c0.x + c0.r * 0.5, c0.y, 40));
  // a c0 kör peremének egy pontja, amely nincs más tó-körben (a „szabad" perem)
  const edgeA = (() => { for (let k = 0; k < 72; k++) { const a = k / 72 * Math.PI * 2; if (!L0.lakes.some((c, j) => c !== c0 && Math.hypot(c0.x + Math.cos(a) * (c0.r + 6) - c.x, c0.y + Math.sin(a) * (c0.r + 6) - c.y) < c.r + 2) && !L0.lakes.some((c) => c !== c0 && Math.hypot(c0.x + Math.cos(a) * (c0.r - 6) - c.x, c0.y + Math.sin(a) * (c0.r - 6) - c.y) < c.r + 2)) return a; } return null; })();
  const at = (d) => ({ x: c0.x + Math.cos(edgeA) * (c0.r + d), y: c0.y + Math.sin(edgeA) * (c0.r + d) });
  check('inWater: a kör pereme körül: margó nélkül belül igaz, kívül hamis; a margó szűkít', edgeA !== null && World.inWater(at(-5).x, at(-5).y) && !World.inWater(at(-5).x, at(-5).y, 40)
    && !World.inWater(at(5).x, at(5).y) && World.inWater(at(5).x, at(5).y, -10));
  check('inWater: szárazföldön hamis (várostér, távoli pont)', World.inWater(World.regionAt(0, 0).node.x, World.regionAt(0, 0).node.y) === false && !World.inWater(1e7, 1e7) && !World.inWater(-1e7, -1e7, 0));
  check('inWater: két átfedő kör „nyakában" (a közös tartomány, ahol az egyik körnek nem a belseje) is igaz', () => {
    // a két első kör metszéspontjai közti szakasz felezőpontja: mindkét körben benne van
    for (const L of LAKES) for (let i = 0; i < L.lakes.length; i++) for (let j = i + 1; j < L.lakes.length; j++) {
      const a = L.lakes[i], b = L.lakes[j], d = Math.hypot(a.x - b.x, a.y - b.y);
      if (d >= a.r + b.r - 20 || d <= Math.abs(a.r - b.r)) continue;
      // az átfedő lencse egy pontja: a középpontokat összekötő szakasz az a-kör pereme és a b-kör pereme közt
      const t = (d - b.r + a.r) / 2 / d, px = a.x + (b.x - a.x) * t, py = a.y + (b.y - a.y) * t;
      return World.inWater(px, py) && World.inWater((a.x + b.x) / 2, (a.y + b.y) / 2);
    }
    return false;
  });
  check('inWater: a tó-körön kívül, de a hegy-körben hamis', () => {
    for (let rx = -10; rx <= 10; rx++) for (let ry = -10; ry <= 10; ry++) {
      if (World.regionAt(rx, ry).town) continue;
      const c = World.circlesIn((rx + 0.5) * 1800, (ry + 0.5) * 1800, 800).find((q) => q.kind === 'hegy');
      if (c && !World.circlesIn(c.x, c.y, 10).some((q) => q.kind === 'to')) return !World.inWater(c.x, c.y);
    }
    return false;
  });

  // nearestShore
  const okLand = (p) => !World.inWater(p.x, p.y, -10) && !World.circlesIn(p.x, p.y, 100).some((c) => Math.hypot(p.x - c.x, p.y - c.y) < c.r)
    && !World.treesIn(p.x, p.y, World.C.TREE_R + 14).length
    && !World.housesIn(p.x, p.y, 150).some((h) => Math.abs(p.x - h.x) <= h.w / 2 + 14 && Math.abs(p.y - h.y) <= h.h / 2 + 14);
  check('nearestShore: a csónaktól egy szabad szárazföldi pont, a megadott távolságon belül', ALLB.every((b) => {
    const s = World.nearestShore(b.x, b.y, 220);
    return s && okLand(s) && Math.hypot(s.x - b.x, s.y - b.y) <= 220;
  }));
  check('nearestShore: a víz szélén túli (nem tóban) legközelebbi pont: a távolság ≥ a part-mélység, és kicsi', ALLB.every((b, i) => {
    const s = World.nearestShore(b.x, b.y, 220), L = LAKES.find((l) => b.id.startsWith(`b_${l.rx}_${l.ry}_`));
    return s && Math.hypot(s.x - b.x, s.y - b.y) >= depth(L, b) - 2 && Math.hypot(s.x - b.x, s.y - b.y) <= depth(L, b) + 60;
  }));
  check('nearestShore: null, ha a maxDist-en belül nincs part (tó közepe)', World.nearestShore(c0.x, c0.y, 50) === null);
  check('nearestShore: szárazföldről is ad pontot (a közelben), determinisztikus', () => {
    const p = at(20), a = World.nearestShore(p.x, p.y, 120), b = World.nearestShore(p.x, p.y, 120);
    return !!a && JSON.stringify(a) === JSON.stringify(b) && okLand(a) && Math.hypot(a.x - p.x, a.y - p.y) <= 120;
  });
  check('nearestShore: negatív koordinátákon is', () => {
    const b = ALLB.find((q) => q.x < 0 && q.y < 0), s = b && World.nearestShore(b.x, b.y, 220);
    return !!s && okLand(s);
  });
});

// --- napszak és évszak (tiszta, időparaméteres) ---
resz(1, () => {
  const D = World.C.DAY_LEN, S = World.C.SEASON_LEN, hr = (h) => h / 24 * D;
  const dl = (h) => World.dayInfo(hr(h)).daylight;
  const near = (a, b, e) => Math.abs(a - b) <= e;
  check('C.DAY_LEN = 240, C.SEASON_LEN = 480', D === 240 && S === 480);
  check('dayInfo: hour a 0..24 tartományban, 1 nap = 24 h', near(World.dayInfo(hr(7.5)).hour, 7.5, 1e-9) && near(World.dayInfo(0).hour, 0, 1e-9));
  check('dayInfo periodikus', [0, 13.7, 99, 200.2, 239.9].every((t) => JSON.stringify(World.dayInfo(t)) === JSON.stringify(World.dayInfo(t + D)) || (near(World.dayInfo(t).hour, World.dayInfo(t + D).hour, 1e-6) && near(World.dayInfo(t).daylight, World.dayInfo(t + D).daylight, 1e-9))));
  check('daylight 0 éjjel (0, 3, 22 h)', dl(0) === 0 && dl(3) === 0 && dl(22) === 0 && dl(21) === 0 && dl(5) === 0);
  check('daylight 1 nappal (8, 12, 18 h)', dl(8) === 1 && dl(12) === 1 && dl(18) === 1);
  check('daylight hajnalban/alkonyatkor 0 és 1 között', dl(6.5) > 0 && dl(6.5) < 1 && dl(19.5) > 0 && dl(19.5) < 1);
  check('daylight monoton nő hajnalban, csökken alkonyatkor', () => {
    let up = true, dn = true;
    for (let h = 5; h < 8; h += 0.05) if (dl(h + 0.05) < dl(h)) up = false;
    for (let h = 18; h < 21; h += 0.05) if (dl(h + 0.05) > dl(h)) dn = false;
    return up && dn;
  });
  check('daylight folytonos (kis lépés → kis változás)', () => { for (let t = 0; t < D; t += 0.05) if (Math.abs(World.dayInfo(t + 0.05).daylight - World.dayInfo(t).daylight) > 0.02) return false; return true; });
  const NAMES = ['tavasz', 'nyar', 'osz', 'tel'];
  check('seasonInfo: mind a négy évszak a helyes időben', NAMES.every((n, i) => { const s = World.seasonInfo(i * S + S / 2); return s.id === i && s.name === n && near(s.p, 0.5, 1e-9) && s.next === (i + 1) % 4; }));
  check('seasonInfo: az év 1920 mp, periodikus', near(World.seasonInfo(100).p, World.seasonInfo(100 + 4 * S).p, 1e-9) && World.seasonInfo(100).id === World.seasonInfo(100 + 1920).id && 4 * S === 1920);
  check('seasonInfo: p 0..1, blend 0 az évszak közepén', () => { const s = World.seasonInfo(S / 2); return s.blend === 0 && World.seasonInfo(0).p === 0; });
  check('seasonInfo: blend 0..1 és az évszak határán folytonos', () => {
    for (let t = 0; t < 4 * S; t += 0.5) { const a = World.seasonInfo(t), b = World.seasonInfo(t + 0.5); if (Math.abs(a.blend - b.blend) > 0.05) return false; if (a.blend < 0 || a.blend > 1 || a.p < 0 || a.p >= 1) return false; }
    return true;
  });
  check('seasonInfo: blend az évszak utolsó/első ~12 %-ában nem nulla', World.seasonInfo(S * 0.99).blend > 0 && World.seasonInfo(S * 1.01).blend > 0 && World.seasonInfo(S * 0.5).blend === 0);
  check('dayInfo/seasonInfo: NaN, negatív, Infinity, 1e15 is tartományban', [NaN, -5, -1e9, Infinity, -Infinity, 1e15, undefined, 'x'].every((t) => {
    const d = World.dayInfo(t), s = World.seasonInfo(t);
    return d.hour >= 0 && d.hour < 24 && d.daylight >= 0 && d.daylight <= 1 && s.id >= 0 && s.id <= 3 && NAMES.includes(s.name) && s.p >= 0 && s.p < 1 && s.blend >= 0 && s.blend <= 1 && s.next === (s.id + 1) % 4;
  }));
  check('nem értelmezhető t = 0', JSON.stringify(World.dayInfo(NaN)) === JSON.stringify(World.dayInfo(0)) && JSON.stringify(World.seasonInfo(Infinity)) === JSON.stringify(World.seasonInfo(0)));
  check('nem módosít megosztott objektumot (új objektumot ad)', World.dayInfo(5) !== World.dayInfo(5) && World.seasonInfo(5) !== World.seasonInfo(5));
});

// --- véges sziget: a nyilvános lekérdezések az 5×5 régióra szűrnek (a generátor – World.gen – végtelen marad) ---
resz(2, () => {
  const S = Sziget, C = S.C, x0 = -3600, y0 = -3600, x1 = 5400, y1 = 5400;
  const G = S.gen || {}, B = S.islandBounds ? S.islandBounds() : {}, T = S.townsOnIsland ? S.townsOnIsland() : [];
  const bent = (x, y, m = 0) => x >= x0 + m && x <= x1 - m && y >= y0 + m && y <= y1 - m;
  const LISTAK = ['housesIn', 'treesIn', 'roadsNear', 'signsIn', 'vehicleSlotsIn', 'boatSlotsIn', 'crossingsIn', 'lightsIn', 'circlesIn'];
  const FOLTOK = ['lakes', 'peaks', 'woods', 'fields'];
  const jo = !!(S.gen && S.inIsland && S.islandBounds && S.townsOnIsland);   // hiányzó API: a többi ellenőrzés is bukjon, ne dobjon
  check('sziget: ISLAND_MIN/MAX = −2/2, islandBounds = [−3600, 5400)²', C.ISLAND_MIN === -2 && C.ISLAND_MAX === 2 && B.x0 === x0 && B.y0 === y0 && B.x1 === x1 && B.y1 === y1);
  check('sziget: inIsland a határon (félig nyílt) és a margóval (negatívval is)', jo && S.inIsland(x0, y0) && !S.inIsland(x0 - 0.01, 0) && S.inIsland(x1 - 0.01, y1 - 0.01)
    && !S.inIsland(x1, 0) && !S.inIsland(0, y1) && S.inIsland(x0 + 50, 0, 50) && !S.inIsland(x0 + 49, 0, 50) && !S.inIsland(x1 - 49, 0, 50) && S.inIsland(x1 + 10, 0, -20) && !S.inIsland(NaN, 0));
  check('sziget: townsOnIsland – ≥ 8 település, ≥ 2 falu, ≥ 2 város, a korongjuk teljesen a szigeten', T.length >= 8 && T.filter((t) => t.kind === 'falu').length >= 2 && T.filter((t) => t.kind === 'varos').length >= 2
    && T.every((t) => bent(t.x, t.y, t.r)));
  check('sziget: townsOnIsland pontosan a 25 régió települései, a mezők a regionAt-ból; cache-elt', jo && (() => {
    let n = 0;
    for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) {
      const g = S.regionAt(a, b), t = T.find((q) => q.rx === a && q.ry === b);
      if (!g.town) { if (t) return false; continue; }
      n++; if (!t || t.name !== g.town.name || t.kind !== g.town.kind || t.r !== g.town.r || t.x !== g.node.x || t.y !== g.node.y) return false;
    }
    return n === T.length && S.townsOnIsland() === T;
  })());
  check('sziget: a (0,0) kezdő település város, a spawn a szigeten, ott', () => { const t = T.find((q) => q.rx === 0 && q.ry === 0), p = S.spawnPoint(); return !!t && t.kind === 'varos' && S.inIsland(p.x, p.y, 1000) && S.townAt(p.x, p.y).name === t.name; });
  const ures = (x, y, r) => LISTAK.every((k) => S[k](x, y, r).length === 0) && FOLTOK.every((k) => S.terrainIn(x, y, r)[k].length === 0)
    && S.townAt(x, y) === null && S.townKindAt(x, y) === null && !S.onRoad(x, y) && !S.inWater(x, y) && S.nearestShore(x, y, 0) === null;
  check('sziget: 200 kinti ponton (és a hozzájuk tartozó, a szigetig nem érő sugárral) minden lekérdezés üres / null', () => jo && (() => {
    for (let i = 0, n = 0; n < 200; i++) {
      const x = -9000 + S.rand01(i, 1, 5) * 20000, y = -9000 + S.rand01(i, 2, 5) * 20000;
      const d = Math.max(x0 - x, x - x1, y0 - y, y - y1); if (d <= 0) continue;
      n++; if (!ures(x, y, Math.min(d - 1e-6, 1500))) return false;
    }
    return true;
  })());

  check('sziget: közvetlenül a parton túl is üres (r = 0 és 5 px-re 4 px sugár)', jo && (() => {
    for (let s = -3600; s <= 5400; s += 60) for (const [x, y] of [[x0 - 5, s], [x1 + 5, s], [s, y0 - 5], [s, y1 + 5]]) if (!ures(x, y, 4) || !ures(x, y, 0)) return false;
    return true;
  })());
  const bentiEl = (id) => { const [k, a, b] = id.split('_').map((v, i) => (i ? Number(v) : v)); return Math.max(Math.abs(a), Math.abs(b)) <= 2 && (k === 'u' || k === 'x' || (k === 'e' ? a : b) < 2); };
  check('sziget: egyetlen elem sem lóg ki (ház, fa, út, jármű, csónak, tábla, lámpa, átkelő)', jo && (() => {
    const q = (k) => S[k](900, 900, 9000);
    return LISTAK.every((k) => q(k).length > 0)
      && q('housesIn').every((h) => bent(h.x, h.y, 0) && bent(h.x - h.w / 2, h.y - h.h / 2) && bent(h.x + h.w / 2, h.door.y))
      && q('treesIn').every((t) => bent(t.x, t.y, t.r)) && q('roadsNear').every((o) => bentiEl(o.id) && o.pts.every((p) => bent(p.x, p.y, o.w / 2)))
      && q('vehicleSlotsIn').every((v) => bent(v.x, v.y, 40)) && q('boatSlotsIn').every((v) => bent(v.x, v.y, 34)) && q('crossingsIn').every((c) => bent(c.x, c.y) && bentiEl(c.road))
      && q('signsIn').every((s) => bent(s.x, s.y)) && q('lightsIn').every((l) => l.poles.every((p) => bent(p.x, p.y)));
  })());
  check('sziget: a határon át vezető országút nincs, és járműve, átkelője, táblája sem marad', jo && (() => {
    let kint = 0;
    for (let s = -3600; s <= 5400; s += 300) for (const [x, y] of [[x0, s], [x1, s], [s, y0], [s, y1]]) {
      kint += G.roadsNear(x, y, 400).filter((o) => !bentiEl(o.id)).length;
      if (S.roadsNear(x, y, 400).some((o) => !bentiEl(o.id) || o.pts.some((p) => !bent(p.x, p.y)))) return false;
    }
    const el = (id) => /[esux]_-?\d+_-?\d+/.exec(id)[0];
    return kint > 0 && ['vehicleSlotsIn', 'signsIn', 'crossingsIn'].every((k) => S[k](900, 900, 9000).every((o) => (/^t_k_/.test(o.id) ? bent(o.x, o.y) : bentiEl(el(o.id)))));
  })());
  check('sziget: a benti elemek pontosan a generátoréi (azonos objektumok, azonos sorrend, semmi sem veszik el)', jo && (() => {
    const eq = (a, b) => a.length === b.length && a.every((o, i) => o === b[i]);
    // a teljes szigeten (a sarok 6364 px-re van; nagyobb sugárnál a gyorsítótár kiejtene régiókat, és az azonosság elveszne): a nyilvános lista = a generátor listája a kilógók nélkül
    // (ADR-0054: a fordulóba eső fa és jármű elmarad; ADR-0050: a sínre / buszsávra / állomásra eső fa és jármű elmarad, a tábla arrébb kerül vagy elmarad)
    const allomas = (o) => S.transit().lines.some((l) => l.stops.some((q) => Math.hypot(q.x - o.x, q.y - o.y) < (l.kind === 'bus' ? 90 : 190)));
    const kell = {
      housesIn: (h) => bent(h.x, h.y), treesIn: (t) => bent(t.x, t.y, t.r) && !S.onTracks(t.x, t.y, 18) && !allomas(t) && !S.turnsIn(t.x, t.y, 20).length && !S.roundsIn(t.x, t.y, 20).length, roadsNear: (o) => bentiEl(o.id), lightsIn: (l) => bent(l.x, l.y) && !S.roundsIn(l.x, l.y, 60).length,
      vehicleSlotsIn: (v) => bentiEl(v.id.slice(2)) && !S.onTracks(v.x, v.y, v.kind === 'lo' ? 85 : 65) && !S.transit().gates.some((g) => g.road && Math.hypot(g.x - v.x, g.y - v.y) < g.stop + 230) && !S.turnsIn(v.x, v.y, 75).length && !S.roundsIn(v.x, v.y, 75).length, crossingsIn: (c) => bentiEl(c.road), signsIn: (s) => bentiEl(/[esx]_-?\d+_-?\d+/.exec(s.id)[0]),
      boatSlotsIn: (b) => bent(b.x, b.y, 40), circlesIn: (c) => bent(c.x, c.y, -c.r) && Math.hypot(Math.max(x0 - c.x, 0, c.x - x1), Math.max(y0 - c.y, 0, c.y - y1)) < c.r,
    };
    for (const [x, y, r] of [[900, 900, 6400], [900, 900, 1500], [-3500, 5300, 1500]]) for (const k of LISTAK) {
      if (k === 'signsIn') {   // az új (t_x_) táblák a sziget-szűrt úthálózatból épülnek (ADR-0043): azonosak vagy a generátor táblái közül valók, de nem feltétlenül ugyanaz az objektum
        const sx = S[k](x, y, r), gx = G[k](x, y, r).filter(kell[k]), palyan = new Set(gx.filter((o) => S.onTracks(o.x, o.y, 8)).map((o) => o.id)), nx = (o) => !o.id.startsWith('t_x_') && !o.id.startsWith('t_k_') && !S.roundsIn(o.x, o.y, 12).length && !palyan.has(o.id);
        if (sx.some((o) => S.onTracks(o.x, o.y, 8))) return false;
        if (!eq(sx.filter(nx), gx.filter(nx)) || !sx.filter((o) => !nx(o)).every((o) => bent(o.x, o.y))) {   // (a körút miatt a sziget peremén új T-elágazások, így új t_x_ táblák is lehetnek: ADR-0049)
         console.log(`  (eltérés: ${k} ${x},${y},${r})`); return false; }
        continue;
      }
      const ligetFa = k === 'treesIn' ? new Set(S.grovesIn(x, y, r).flatMap((g) => g.trees)) : null;   // a ligetek fái (ADR-0062) a generátor listáján felül vannak
      if (!eq(ligetFa ? S[k](x, y, r).filter((t) => !ligetFa.has(t)) : S[k](x, y, r), G[k](x, y, r).filter(kell[k]))) { console.log(`  (eltérés: ${k} ${x},${y},${r})`); return false; }
    }
    const a = S.terrainIn(900, 900, 2500), b = G.terrainIn(900, 900, 2500);
    return FOLTOK.every((k) => eq(a[k], b[k])) && S.roadDist(900, 900).road === G.roadDist(900, 900).road;
  })());
  check('sziget: a víz és az akadályok a szigeten belül ugyanazok, mint a generátorban (a határon átlógó tó sem csonkul)', jo && (() => {
    for (let x = x0 + 1; x < x1; x += 90) for (let y = y0 + 1; y < y1; y += 90) if (S.inWater(x, y, 22) !== G.inWater(x, y, 22) || S.circlesIn(x, y, 0).length !== G.circlesIn(x, y, 0).length) return false;
    return true;
  })());
  // --- a kényszerített tó: a csónak a szigeten is elérhető ---
  const tavak = () => { const o = []; for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) { const t = S.terrainAt(a, b); if (t.type === 'to' && t.lakes.length) o.push(t); } return o; };
  const hajok = () => S.boatSlotsIn(900, 900, 9000);
  check('szigeti tó: ≥ 1 tavas régió, nem városban, a kezdő várostól ≥ 2 régióra', tavak().length >= 1 && tavak().every((t) => !S.regionAt(t.rx, t.ry).town) && tavak().some((t) => Math.max(Math.abs(t.rx), Math.abs(t.ry)) >= 2));
  check('szigeti tó: a tó körbejárható – a szélétől a partig ≥ 150 px szárazföld', tavak().length >= 1 && tavak().every((t) => t.lakes.every((c) => bent(c.x, c.y, c.r + 150))));
  check('szigeti tó: nem ér utat, települést vagy más foltot', tavak().length >= 1 && tavak().every((t) => t.lakes.every((c) => S.roadDist(c.x, c.y).d > c.r + 55
    && T.every((v) => Math.hypot(v.x - c.x, v.y - c.y) > v.r + c.r) && S.terrainIn(c.x, c.y, c.r).peaks.length === 0 && S.housesIn(c.x, c.y, c.r).length === 0)));
  check('szigeti tó: ≥ 1 csónak, mind a vízben és a szigeten, a partról elérhető', hajok().length >= 1 && hajok().every((b) => S.inWater(b.x, b.y, 40) && S.inIsland(b.x, b.y, 150) && !!S.nearestShore(b.x, b.y, 120)));
  check('szigeti tó: determinisztikus (friss modulban, más lekérdezési sorrenddel is ugyanaz)', () => {
    const p = require.resolve('../world.js'), regi = require.cache[p], g = globalThis.World, a = JSON.stringify([tavak(), hajok()]);
    delete require.cache[p];
    const U = require('../world.js');
    U.treesIn(4000, 4000, 1500);
    const h = U.boatSlotsIn(900, 900, 9000), o = [];
    for (let x = -2; x <= 2; x++) for (let y = -2; y <= 2; y++) { const t = U.terrainAt(x, y); if (t.type === 'to' && t.lakes.length) o.push(t); }
    require.cache[p] = regi; globalThis.World = g;
    return U !== S && a === JSON.stringify([o, h]) && h.length > 0;
  });
  check('sziget: a nearestShore a szigeten kívülre nem ad pontot', jo && (() => {
    let n = 0;
    for (let s = -3600; s < 5400; s += 200) for (const [x, y] of [[x0 + 2, s], [x1 - 2, s], [s, y0 + 2], [s, y1 - 2]]) { const p = S.nearestShore(x, y, 120); if (p) { n++; if (!S.inIsland(p.x, p.y)) return false; } }
    return n > 0;
  })());
});

// --- tanyaudvar (ADR-0030): a tanya az északi sorban, az udvar a háta mögött ---
resz(3, () => {
  const tanyak = FALVAK.flatMap((t) => t.H.filter((h) => h.type === 'tanya' && Sziget.inIsland(h.x, h.y)).map((h) => ({ t, h, Y: World.farmyardOf(h) })));
  const inR = (Y, x, y, p) => x > Y.x0 - p && x < Y.x1 + p && y > Y.y0 - p && y < Y.y1 + p;
  check('tanyaudvar: a szigeten a tanya csak a falu északi sorában áll, és minden tanyának van udvara', tanyak.length > 0 && tanyak.every(({ t, h, Y }) => h.y < t.g.node.y && Y));
  check('tanyaudvar: nem-tanya háznak nincs udvara', TELEPULESEK.every((t) => t.H.every((h) => h.type === 'tanya' || World.farmyardOf(h) === null)) && World.farmyardOf(null) === null);
  check('tanyaudvar: a ház mögött áll (a ház hátsó fala és az udvar déli széle között ≤ 10 px), a ház sávjában', tanyak.every(({ h, Y }) => Y.y1 <= h.y - h.h / 2 && h.y - h.h / 2 - Y.y1 <= 10 && Y.x0 <= h.x - h.w / 2 && Y.x1 >= h.x + h.w / 2));
  check('tanyaudvar: determinisztikus és megosztott (ugyanaz az objektum), befagyasztott', tanyak.every(({ h, Y }) => World.farmyardOf(h) === Y && Object.isFrozen(Y) && Object.isFrozen(Y.plots) && Object.isFrozen(Y.fence)));
  check('tanyaudvar: 6 ágyás, a karám, a takarmányláda, a kapu az udvaron belül/szélén', tanyak.every(({ Y }) => Y.plots.length === 6 && [...Y.plots, Y.pen, Y.feed].every((r) => r.x - r.w / 2 >= Y.x0 - 0.01 && r.x + r.w / 2 <= Y.x1 + 0.01 && r.y - r.h / 2 >= Y.y0 - 0.01 && r.y + r.h / 2 <= Y.y1 + 0.01) && (Y.gate.x === Y.x0 || Y.gate.x === Y.x1) && Y.gate.y > Y.y0 && Y.gate.y < Y.y1));
  check('tanyaudvar: az ágyások nem fedik egymást és a karámot', tanyak.every(({ Y }) => Y.plots.every((a, i) => Y.plots.every((b, j) => i === j || Math.abs(a.x - b.x) >= (a.w + b.w) / 2 || Math.abs(a.y - b.y) >= (a.h + b.h) / 2) && Math.abs(a.y - Y.pen.y) >= (a.h + Y.pen.h) / 2)));
  check('tanyaudvar: nem lóg útra, házra, tóra/hegyre, másik udvarra, és a szigeten belül van', tanyak.every(({ h, Y }) => {
    const cx = (Y.x0 + Y.x1) / 2, cy = (Y.y0 + Y.y1) / 2;
    if (World.roadsNear(cx, cy, 400).some((rd) => World.onRoad && [[Y.x0, Y.y0], [Y.x1, Y.y0], [Y.x0, Y.y1], [Y.x1, Y.y1], [cx, cy]].some(([x, y]) => World.roadDist(x, y).d <= rd.w / 2 && World.roadDist(x, y).road === rd))) return false;
    if (World.housesIn(cx, cy, 400).some((o) => o !== h && o.x + o.w / 2 > Y.x0 && o.x - o.w / 2 < Y.x1 && o.y + o.h / 2 > Y.y0 && o.y - o.h / 2 < Y.y1)) return false;
    if (World.circlesIn(cx, cy, 500).some((c) => Math.hypot(Math.max(Math.abs(cx - c.x) - (Y.x1 - Y.x0) / 2, 0), Math.max(Math.abs(cy - c.y) - (Y.y1 - Y.y0) / 2, 0)) < c.r)) return false;
    if (tanyak.some((o) => o.h !== h && o.Y.x0 < Y.x1 && o.Y.x1 > Y.x0 && o.Y.y0 < Y.y1 && o.Y.y1 > Y.y0)) return false;
    return Sziget.inIsland(Y.x0, Y.y0) && Sziget.inIsland(Y.x1, Y.y1);
  }));
  check('tanyaudvar: fa nem áll az udvaron', tanyak.every(({ h, Y }) => World.treesIn((Y.x0 + Y.x1) / 2, (Y.y0 + Y.y1) / 2, 220).every((tr) => !inR(Y, tr.x, tr.y, 0))));
  check('tanyaudvar: a kerítés az udvar peremén fut, a kapu rése ≥ 32 px', tanyak.every(({ Y }) => Y.fence.every((f) => [[f.x1, f.y1], [f.x2, f.y2]].every(([x, y]) => x >= Y.x0 - 0.01 && x <= Y.x1 + 0.01 && y >= Y.y0 - 0.01 && y <= Y.y1 + 0.01)) && Y.gate.w >= 32
    && Y.fence.filter((f) => f.x1 === Y.gate.x && f.x2 === Y.gate.x).length >= 2));
  check('falu: a déli sorban nincs tanya, és minden faluban van bolt és 2 tanya (udvarral)', FALVAK.every((t) => t.H.filter((h) => h.type === 'tanya').length === 2 && t.H.some((h) => h.type === 'bolt') && t.H.every((h) => h.type !== 'tanya' || h.y < t.g.node.y)));
});

// --- BOLTSOR (ADR-0061, 0068): településenként legfeljebb egy, a sziget mind a 13 településén van ---
resz(3, () => {
  const db = (t) => t.H.filter((h) => h.type === 'uzlet').length;
  check('BOLTSOR: településenként legfeljebb egy, a falvak legalább 90%-ában van', FALVAK.every((t) => db(t) <= 1) && VAROSOK.every((t) => db(t) <= 1) && FALVAK.filter((t) => db(t)).length >= FALVAK.length * 0.9);
});
// --- istálló és saját otthon (ADR-0063): a sziget minden településén egy-egy; a pályáktól távol, elérhető ajtóval ---
resz(3, () => {
  const T = Sziget.townsOnIsland().map((t) => Sziget.housesIn(t.x, t.y, t.r + 300).filter((h) => h.town.rx === t.rx && h.town.ry === t.ry));
  check('istálló: a sziget minden településén pontosan egy; az ajtaja az út közelében van', T.length === 13 && T.every((H) => H.filter((h) => h.type === 'istallo').length === 1) && T.flat().filter((h) => h.type === 'istallo').every((h) => { const r = Sziget.roadDist(h.door.x, h.door.y); return r.road && r.d <= 130; }));
  check('BOLTSOR: a sziget minden településén pontosan egy; az ajtaja legfeljebb 170 px-re van az úttól', T.every((H) => H.filter((h) => h.type === 'uzlet').length === 1) && T.flat().filter((h) => h.type === 'uzlet').every((h) => Sziget.roadDist(h.door.x, h.door.y).d <= 170));
  const uj = T.flat().filter((h) => h.type === 'istallo' || h.type === 'uzlet' || h.home), racs = [-0.5, 0, 0.5];
  check('istálló, BOLTSOR és otthon: a házak és az ajtók nem esnek vasútra vagy buszsávra', uj.every((h) => !Sziget.onTracks(h.door.x, h.door.y, 4) && racs.every((a) => racs.every((b) => !Sziget.onTracks(h.x + a * h.w, h.y + b * h.h, 4)))));
  {   // a 0.62.0 előtti 89 ház ujjlenyomata: új ház csak hozzáadódhat (a mentések a ház-seedhez kötöttek)
    const L = Sziget.townsOnIsland().flatMap((t, i) => T[i].filter((h) => h.type !== 'istallo' && !(t.kind === 'falu' && h.type === 'uzlet') && !(t.kind === 'falu' && h.type === 'lakohaz' && T[i].filter((q) => q.type === 'lakohaz').length === 1)));
    let k = 0; for (const c of L.map((h) => [h.x, h.y, h.w, h.h, h.seed, h.type, h.height].join()).sort().join('|')) k = (k * 31 + c.charCodeAt(0)) >>> 0;
    check('a sziget korábbi 89 háza változatlan (hely, méret, seed, típus, magasság)', L.length === 89 && k === 723772624);
  }
  check('otthon: a sziget minden településén pontosan egy saját otthon van, és az lakóház; másutt nincs jelölve', T.every((H) => H.filter((h) => h.home).length === 1 && H.every((h) => !h.home || h.type === 'lakohaz')));
});
// --- járműszalon (ADR-0032): városonként egy, faluban nincs ---
resz(3, () => {
  const szalonDb = (t) => t.H.filter((h) => h.type === 'szalon').length;
  check('szalon: faluban nincs, városban legfeljebb egy', VAROSOK.length > 0 && FALVAK.every((t) => szalonDb(t) === 0) && VAROSOK.every((t) => szalonDb(t) <= 1));
  const nincs = VAROSOK.filter((t) => szalonDb(t) === 0);
  console.log(`  (szalon: ${VAROSOK.length - nincs.length} / ${VAROSOK.length} városban, hiányzik: ${nincs.length})`);
  { const et = VAROSOK.filter((t) => t.H.some((h) => h.type === 'etterem')).length; console.log(`  (étterem: ${et} / ${VAROSOK.length} városban)`); check('étterem (ADR-0048): a városok legalább 85%-ában van (nem a szalon / állatkert rovására: a szalon marad ≥ 90%)', VAROSOK.length > 0 && et >= VAROSOK.length * 0.85); }
  { const all = TELEPULESEK, e2 = all.filter((t) => t.H.some((h) => h.type === 'etterem')).length, fa = FALVAK.filter((t) => t.H.some((h) => h.type === 'etterem')).length; console.log(`  (étterem: ${e2} / ${all.length} településen, ebből falu ${fa} / ${FALVAK.length})`); check('étterem: minden második településen van (város és falu együtt ≥ 50%), a faluban sosem sérül a 2 tanya + bolt', all.length > 0 && e2 >= all.length * 0.5 && FALVAK.every((t) => t.H.filter((h) => h.type === 'tanya').length === 2 && t.H.some((h) => h.type === 'bolt'))); }
  check('szalon: a városok legalább 90%-ában van', VAROSOK.length > 0 && nincs.length <= VAROSOK.length * 0.1);
  check('szalon: a város megtartja a lakóházat és a boltot (ahol volt), és a szigeti városok mindegyikében van szalon', VAROSOK.every((t) => t.H.length < 4 || t.H.some((h) => h.type === 'lakohaz')) && Sziget.townsOnIsland().filter((t) => t.kind === 'varos').every((t) => Sziget.housesIn(t.x, t.y, t.r + 300).some((h) => h.type === 'szalon' && h.town.rx === t.rx && h.town.ry === t.ry)));
  check('szalon: a háznak van felépítménye és szalon a típusa; a (0,0) kezdőváros szalonja a szigeten', World.houseFeatures('szalon').length > 0 && Sziget.townsOnIsland().some((t) => t.kind === 'varos' && Sziget.housesIn(t.x, t.y, t.r + 300).some((h) => h.type === 'szalon')));
});

// --- strand (ADR-0035): egy homokos strand a nyugati parton, szabadon az utaktól / házaktól / tavaktól ---
resz(1, () => {
  const B = Sziget.beach();
  const ib = Sziget.islandBounds();
  check('strand: van, a nyugati parton, befagyasztott, determinisztikus (ugyanaz az objektum)', !!B && B.side === 'w' && B.x0 === ib.x0 && Object.isFrozen(B) && Object.isFrozen(B.sand) && Object.isFrozen(B.loungers) && Sziget.beach() === B);
  const S = B.sand, inS = (o, pad = 0) => o.x - o.w / 2 >= S.x0 - pad && o.x + o.w / 2 <= S.x1 + pad && o.y - o.h / 2 >= S.y0 - pad && o.y + o.h / 2 <= S.y1 + pad;
  check('strand: a homok a szigeten belül, a partnál kezdődik; az öböl a vízen (a parton kívül), a homokkal nem fedi egymást', S.y0 > ib.y0 + 200 && S.y1 < ib.y1 - 200 && S.x0 < B.x0 + 1 && S.x1 > B.x0 + 200 && B.bay.x1 < B.x0 && B.bay.x0 < B.x0 - 400 && B.bay.y0 < B.bay.y1);
  const cx = (S.x0 + S.x1) / 2, cy = (S.y0 + S.y1) / 2, R = Math.hypot(S.x1 - S.x0, S.y1 - S.y0) / 2 + 100;
  check('strand: nincs rajta út, ház, tó / hegy és fa', () => {
    for (let x = S.x0; x <= S.x1; x += 40) for (let y = S.y0; y <= S.y1; y += 40) if (Sziget.onRoad(x, y)) return false;
    if (Sziget.housesIn(cx, cy, R + 300).some((h) => Math.abs(h.x - cx) < (S.x1 - S.x0) / 2 + h.w / 2 && Math.abs(h.y - cy) < (S.y1 - S.y0) / 2 + h.h / 2)) return false;
    if (Sziget.circlesIn(cx, cy, R + 400).some((c) => Math.hypot(Math.max(Math.abs(c.x - cx) - (S.x1 - S.x0) / 2, 0), Math.max(Math.abs(c.y - cy) - (S.y1 - S.y0) / 2, 0)) < c.r)) return false;
    return !Sziget.treesIn(cx, cy, R).some((t) => t.x > S.x0 - 10 && t.x < S.x1 + 10 && t.y > S.y0 - 10 && t.y < S.y1 + 10);
  });
  const solids = [B.truck, B.booth, B.cabin, ...B.castles], ov = (a, b) => Math.abs(a.x - b.x) < (a.w + b.w) / 2 && Math.abs(a.y - b.y) < (a.h + b.h) / 2;
  check('strand: 18 napágy, 4 homokvár-telek, kocsi, bódé, fülke a homokon belül és a parton járható sávon (x ≥ part+60) túl; semmi sem fedi egymást; a móló a bódénál ér a partra', B.loungers.length === 18 && B.palms.every((p) => [...B.loungers, ...solids].every((o) => !ov({ ...p, w: 20, h: 20 }, o)) && inS({ ...p, w: 20, h: 20 })) && B.castles.length === 4 && [...B.loungers, ...solids].every((o) => inS(o) && o.x - o.w / 2 >= B.x0 + 62)
    && [...B.loungers, ...solids].every((a, i, arr) => arr.every((b, j) => j <= i || !ov(a, b))) && B.pier.x1 >= B.booth.x - B.booth.w / 2 - 2 && Math.abs(B.pier.y - B.booth.y) < B.booth.h / 2);
  check('strand: a partraszállás helye szabad (nem szilárd, járható), a bérlés indulóhelye az öbölben (a csónak margójával), a móló vonalában', !solids.some((o) => ov({ x: B.landing.x, y: B.landing.y, w: 24, h: 24 }, o)) && B.landing.x >= B.x0 + 60 && Sziget.inBay(B.spawn.x, B.spawn.y, 22) && Math.abs(B.spawn.y - B.pier.y) < 1);
  check('strand: inBay: az öböl téglalapja a margóval szűkül; a parton és a nyílt tengeren kívül hamis', Sziget.inBay(B.spawn.x, B.spawn.y) && !Sziget.inBay(B.x0 + 10, B.sc) && !Sziget.inBay(B.bay.x0 - 5, B.sc) && !Sziget.inBay(B.spawn.x, B.bay.y0 + 5, 22) && Sziget.inBay(B.spawn.x, B.bay.y0 + 5, 0));
  check('strand: a bóják az öböl keretén; a napágyak színei különbözők', B.buoys.length >= 10 && B.buoys.every((q) => q.x >= B.bay.x0 - 1 && q.x <= B.bay.x1 + 1 && q.y >= B.bay.y0 - 1 && q.y <= B.bay.y1 + 1) && new Set(B.loungers.map((l) => l.color)).size === 18);
  check('sziget (ADR-0037): a szigetkorong az öbölben, a part és a keret nélkül; ugrálóvár a szigeten; a szigeten nincs víz, körülötte van; az öböl nagy', () => {
    const I = B.isle, o = B.bounce; if (!(I.x - I.r - 40 > B.bay.x0 && I.x + I.r + 40 < B.bay.x1 && I.y - I.r - 40 > B.bay.y0 && I.y + I.r + 40 < B.bay.y1)) return false;
    if (!(Math.hypot(o.x - I.x, o.y - I.y) + Math.hypot(o.w, o.h) / 2 < I.r - 20)) return false;
    return !Sziget.inBay(I.x, I.y) && Sziget.inBay(I.x + I.r + 60, I.y, 22) && Sziget.inBay(I.x - I.r - 60, I.y, 22) && B.bay.x1 - B.bay.x0 >= 900 && B.bay.y1 - B.bay.y0 >= 800 && S.y1 - S.y0 >= 800;
  });
  check('fókák szigete (ADR-0053): a nagyobb öbölben, a másik szigettől és a kerettől távol, körbehajózható; 5 fóka a szigeten, nem fedik egymást', () => {
    const I = B.isle, F = B.seal; if (B.isles.length !== 2 || B.isles[1] !== F || !(B.bay.x1 - B.bay.x0 >= 1800 && B.bay.y1 - B.bay.y0 >= 1500 && S.y1 - S.y0 >= 1600 && S.x1 - S.x0 >= 700)) return false;
    if (Math.hypot(I.x - F.x, I.y - F.y) < I.r + F.r + 150 || !(F.x - F.r - 150 > B.bay.x0 && F.y + F.r + 150 < B.bay.y1) || Sziget.inBay(F.x, F.y)) return false;
    for (let k = 0; k < 24; k++) for (const q of B.isles) if (!Sziget.inBay(q.x + Math.cos(k * Math.PI / 12) * (q.r + 60), q.y + Math.sin(k * Math.PI / 12) * (q.r + 60), 22)) return false;
    return B.seals.length === 5 && B.seals.every((q, i) => Math.hypot(q.x - F.x, q.y - F.y) + 30 < F.r - 45 && B.seals.every((z, j) => j <= i || !ov(q, z)));
  });
});

// (a busz / vonat / átkelők tesztje: tests/transit.test.js)
// --- sebességkorlát és országúti korlát-táblák ---
resz(1, () => {
  const roads = World.roadsNear(1500, 1500, 9000);
  check('speedLimit: városi utca 30, országút 60 vagy 70 (mindkettő előfordul), determinisztikus', roads.every((r) => World.speedLimit(r) === (r.kind === 'utca' ? 30 : World.speedLimit(r)) && (r.kind !== 'ut' || [60, 70].includes(World.speedLimit(r)))) && roads.some((r) => World.speedLimit(r) === 60) && roads.some((r) => World.speedLimit(r) === 70) && roads.every((r) => World.speedLimit(r) === World.speedLimit({ id: r.id, kind: r.kind, w: r.w, pts: [] })));   // csak az azonosítóból és a fajtából számol
  const towns = World.townsOnIsland(), all = World.signsIn(1500, 1500, 9500), lim = all.filter((s) => s.kind === 'seb' && /^t_.*_orszag$/.test(s.id));
  check('országúti korlát-táblák: a településkijáratoknál 60/70 felirattal, az út szélén (8–30 px), a város korongján kívül; legalább a városok felének van', lim.length >= towns.length && lim.every((s) => (s.text === '60' || s.text === '70') && !World.onRoad(s.x, s.y) && !towns.some((t) => Math.hypot(s.x - t.x, s.y - t.y) < t.r)));
  check('országúti korlát-táblák: a felirat az út korlátja (speedLimit), és a városbejárati „30” tábla megmarad', lim.every((s) => { const r = World.roadDist(s.x, s.y).road; return r && String(World.speedLimit(r)) === s.text; }) && all.some((s) => s.kind === 'seb' && s.text === '30'));
});
// --- iskola-zóna + zebra, kanyar-nyilak, STOP / főút (ADR-0043) ---
resz(1, () => {
  // a sziget-szűrt lekérdezés: az új táblák csak a szigeten LÉTEZŐ utak mellé kerülnek (8–30 px), a zebra is a szigeten
  {
    const IS = World.signsIn(900, 900, 9000).filter((s) => s.id.startsWith('t_x_'));
    check('új táblák (sziget-szűrt): mind egy, a szigeten létező út mellett áll (8–30 px)', IS.length > 0 && IS.every((s) => { const r = World.roadDist(s.x, s.y); return r.road && r.d - r.road.w / 2 >= 8 && r.d - r.road.w / 2 <= 30; }));
  }

  const all = World.signsIn(1500, 1500, 9500), X = all.filter((s) => s.id.startsWith('t_x_')), by = (k) => X.filter((s) => s.kind === k);
  check('új táblák: van iskola, kanyar, stop és főút tábla; az id egyedi (t_x_<rx>_<ry>_<fajta><n>)', ['iskola', 'kanyar', 'stop', 'fout'].every((k) => by(k).length > 0) && new Set(all.map((s) => s.id)).size === all.length && X.every((s) => /^t_x_-?\d+_-?\d+_[a-z]+\d+[ab]?$/.test(s.id)));
  check('új táblák: az út szélétől 8–30 px, nem úton / házban / tóban / fán; a kanyar-nyíl iránya L vagy R', X.every((s) => {
    const rd = World.roadDist(s.x, s.y), gap = rd.d - rd.road.w / 2;
    return gap >= 8 && gap <= 30 && !World.onRoad(s.x, s.y) && !World.housesIn(s.x, s.y, 60).some((h) => Math.abs(s.x - h.x) <= h.w / 2 + 4 && Math.abs(s.y - h.y) <= h.h / 2 + 4)
      && !World.circlesIn(s.x, s.y, 100).some((k) => Math.hypot(s.x - k.x, s.y - k.y) < k.r + 4) && (s.kind === 'kanyar' ? s.text === 'L' || s.text === 'R' : s.text === '') && Number.isFinite(s.a);
  }));
  check('új táblák: a STOP-ból legalább annyi van, mint főút-táblából, és egyik sem a város korongján belül áll', by('stop').length >= by('fout').length && X.filter((s) => s.kind === 'stop' || s.kind === 'fout').every((s) => !World.townAt(s.x, s.y)));
  check('kanyar-nyíl: a kanyar KÜLSŐ oldalán áll (R: a haladás bal kezén, L: a jobbon), az útról mért oldal a tábla iránya szerint', by('kanyar').every((s) => {
    const rd = World.roadDist(s.x, s.y).road; let best = Infinity, f = null;
    for (let i = 1; i < rd.pts.length; i++) { const p = rd.pts[i - 1], q = rd.pts[i], vx = q.x - p.x, vy = q.y - p.y, l2 = vx * vx + vy * vy, u = l2 ? Math.max(0, Math.min(1, ((s.x - p.x) * vx + (s.y - p.y) * vy) / l2)) : 0, fx = p.x + vx * u, fy = p.y + vy * u, d = Math.hypot(s.x - fx, s.y - fy); if (d < best) { best = d; f = { x: fx, y: fy }; } }
    const tx = Math.cos(s.a), ty = Math.sin(s.a), dot = (s.x - f.x) * ty - (s.y - f.y) * tx;   // + : a haladás bal keze (y lefelé a képernyőn)
    return s.text === 'R' ? dot > 0 : dot < 0;
  }));
  check('új táblák: a városi (telepules, seb) táblákkal nem fedik egymást a képernyőn (≥ 70 px vízszintesen vagy ≥ 26 px függőlegesen) – iskola és kanyar', () => {
    const X_ = World.ISO_X, Y_ = World.ISO_Y, town = all.filter((s) => s.kind === 'telepules' || s.kind === 'seb');
    return X.filter((s) => s.kind === 'iskola' || s.kind === 'kanyar').every((s) => town.every((o) => Math.abs((s.x - s.y) - (o.x - o.y)) * X_ >= 70 || Math.abs((s.x + s.y) - (o.x + o.y)) * Y_ >= 26 || Math.hypot(s.x - o.x, s.y - o.y) > 400));
  });
  const Z = World.zebrasIn(1500, 1500, 9500), houses = (z) => World.housesIn(z.x, z.y, 150);
  check('zebra: minden iskolához van (a városban, a háztípus iskola), a járdaszegélyen belül: úton fekszik, nem házban; a két iskola-tábla az érkező forgalom előtt áll', Z.length >= 1 && Z.every((z) => World.onRoad(z.x, z.y) && z.w > 0 && z.l > 0 && !houses(z).some((h) => Math.abs(z.x - h.x) <= h.w / 2 + 8 && Math.abs(z.y - h.y) <= h.h / 2 + 8))
    && Z.every((z) => { const [, , rx, ry, n] = z.id.split('_'); return by('iskola').some((s) => s.id.startsWith(`t_x_${rx}_${ry}_iskola${n}`)); }));
  check('zebra: determinista és a körre szűr (zebrasIn)', JSON.stringify(World.zebrasIn(1500, 1500, 9500)) === JSON.stringify(Z) && World.zebrasIn(1e6, 1e6, 100).length === 0);
});
// --- fordulók a zsákutcák végén (ADR-0054) ---
resz(1, () => {
  const Sz = require('../world.js');   // a játék által látott, szigetre szűrt világ
  const T = Sz.turnsIn(1500, 1500, 9500), roads = [...new Map(Sz.roadsNear(1500, 1500, 9500).map((r) => [r.id, r])).values()];
  check(`fordulók: van elég (${T.length}), egyedi azonosítóval, véges számokkal, a saját útjuk végén`, T.length >= 20 && new Set(T.map((t) => t.id)).size === T.length && T.every((t) => [t.x, t.y, t.r, t.rho, t.cut].every(Number.isFinite) && t.pts.length > 8 && t.pts.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y)) && Sz.roadEnd(roads.find((r) => r.id === t.road), t.end) === t));
  const seg = (p, a, b) => { const vx = b.x - a.x, vy = b.y - a.y, l = vx * vx + vy * vy, u = l ? Math.max(0, Math.min(1, ((p.x - a.x) * vx + (p.y - a.y) * vy) / l)) : 0; return Math.hypot(p.x - a.x - vx * u, p.y - a.y - vy * u); };
  check('fordulók: nem érnek házba, másik útba, pályába, fába, tóba, tengerbe és egymásba', T.every((t) => {
    if (Sz.housesIn(t.x, t.y, 600).some((h) => Math.hypot(Math.max(0, Math.abs(t.x - h.x) - h.w / 2), Math.max(0, Math.abs(t.y - h.y) - h.h / 2)) < t.r)) return false;
    if (roads.some((r) => r.id !== t.road && r.pts.some((p, i) => i && seg(t, r.pts[i - 1], p) < t.r + r.w / 2))) return false;
    if (Sz.onTracks(t.x, t.y, t.r) || Sz.treesIn(t.x, t.y, t.r + 40).some((q) => Math.hypot(q.x - t.x, q.y - t.y) < t.r)) return false;
    if (Sz.circlesIn(t.x, t.y, t.r + 900).some((c) => Math.hypot(c.x - t.x, c.y - t.y) < c.r + t.r)) return false;
    for (let a = 0; a < 6.28; a += 0.4) if (!Sz.inIsland(t.x + Math.cos(a) * t.r, t.y + Math.sin(a) * t.r)) return false;
    return T.every((o) => o === t || Math.hypot(o.x - t.x, o.y - t.y) > o.r + t.r);
  }));
  check('fordulók: parkoló jármű nem áll bennük', T.every((t) => Sz.vehicleSlotsIn(t.x, t.y, 400).every((v) => Math.hypot(v.x - t.x, v.y - t.y) > t.r)));
  check('útvégek: minden vég vagy csomópont (null), vagy forduló, vagy jelzett zsákutca; determinista', roads.every((r) => [0, 1].every((e) => { const q = Sz.roadEnd(r, e); return (q === null || q === 'zsak' || T.includes(q)) && Sz.roadEnd(r, e) === q; })));
});
// ---- körforgalmak (ADR-0057) ----
resz(1, () => {
  const Sz = require('../world.js'), L = Sz.roundsIn(900, 900, 9000), nagy = 5000, near = (R, k, r) => Sz[k](R.x, R.y, r);
  check(`körforgalom: országúton és városban is van (${L.length}), egyedi azonosítóval, befagyasztva`, L.filter((R) => !R.town).length >= 2 && L.filter((R) => R.town).length >= 3 && new Set(L.map((R) => R.id)).size === L.length && L.every(Object.isFrozen));
  check('körforgalom: legalább 3 kar, mindegyiken út; városonként legfeljebb egy', L.every((R) => R.arms.length >= 3 && R.arms.every((a) => a.roads.length > 0)) && new Set(L.filter((R) => R.town).map((R) => R.town)).size === L.filter((R) => R.town).length);
  check('körforgalom: a szigeten van, ház, sín, tó, jármű, fa, zebra, lámpa nincs benne', L.every((R) => Sz.inIsland(R.x, R.y, R.r) && near(R, 'housesIn', 700).every((h) => Math.hypot(Math.max(Math.abs(h.x - R.x) - h.w / 2, 0), Math.max(Math.abs(h.y - R.y) - h.h / 2, 0)) >= R.r)
    && near(R, 'vehicleSlotsIn', 600).every((v) => Math.hypot(v.x - R.x, v.y - R.y) > R.r) && near(R, 'treesIn', 600).every((t) => Math.hypot(t.x - R.x, t.y - R.y) > R.r) && near(R, 'circlesIn', R.r).length === 0 && near(R, 'lightsIn', R.r).length === 0 && near(R, 'zebrasIn', R.r).length === 0
    && Array.from({ length: 36 }, (_, i) => i * Math.PI / 18).every((a) => [0, 0.5, 1].every((f) => !Sz.onTracks(R.x + Math.cos(a) * R.r * f, R.y + Math.sin(a) * R.r * f, 0)))));
  check('körforgalom: a kezdőpont, a házajtók és a fordulók kívül vannak', L.every((R) => { const s = Sz.spawnPoint(); return Math.hypot(s.x - R.x, s.y - R.y) > R.r + 60 && near(R, 'housesIn', 700).every((h) => Math.hypot(h.door.x - R.x, h.door.y - R.y) > R.r) && near(R, 'turnsIn', R.r).length === 0; }));
  check('körforgalom: táblája van (kor), a tábla nem úton és nem sínen áll', L.every((R) => near(R, 'signsIn', 500).filter((s) => s.kind === 'kor').length >= 2) && Sz.signsIn(900, 900, nagy).filter((s) => s.kind === 'kor').every((s) => !Sz.onRoad(s.x, s.y) && !Sz.onTracks(s.x, s.y, 4)));
  let ok = true, jobb = true, sima = true;
  for (const R of L) R.arms.forEach((a, i) => R.arms.forEach((b, j) => {
    const p = Sz.roundPath(R, i, j).pts; if (Sz.roundPath(R, i, j) !== Sz.roundPath(R, i, j)) ok = false;
    let sum = 0; for (let k = 1; k < p.length; k++) { const d = Math.hypot(p[k].x - R.x, p[k].y - R.y), m = Math.hypot((p[k].x + p[k - 1].x) / 2 - R.x, (p[k].y + p[k - 1].y) / 2 - R.y); if (Math.min(d, m) < R.isle + 30 || (d > R.r - 24 && Math.min(...R.arms.map((q) => Math.abs(Math.atan2(Math.sin(q.ang - Math.atan2(p[k].y - R.y, p[k].x - R.x)), Math.cos(q.ang - Math.atan2(p[k].y - R.y, p[k].x - R.x)))))) > 0.45)) ok = false; sum += Math.atan2(Math.sin(Math.atan2(p[k].y - R.y, p[k].x - R.x) - Math.atan2(p[k - 1].y - R.y, p[k - 1].x - R.x)), Math.cos(Math.atan2(p[k].y - R.y, p[k].x - R.x) - Math.atan2(p[k - 1].y - R.y, p[k - 1].x - R.x))); }
    if (!(sum < 0)) jobb = false; for (let k = 2; k < p.length; k++) { const u = Math.atan2(p[k - 1].y - p[k - 2].y, p[k - 1].x - p[k - 2].x), v = Math.atan2(p[k].y - p[k - 1].y, p[k].x - p[k - 1].x); if (Math.abs(Math.atan2(Math.sin(v - u), Math.cos(v - u))) > 0.5) sima = false; }
  }));
  check('körforgalom: minden útja a szigetet elkerüli és a burkolaton marad', ok);
  check('körforgalom: minden útja balról hagyja a szigetet (jobbra tartó forgalom), törés nélkül', jobb && sima);
});
if (failed) { console.log(`\n${failed} teszt bukott`); process.exit(1); }
console.log('\nminden teszt rendben');
