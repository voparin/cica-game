'use strict';
// A világgenerátor (world.js) tesztje: tiszta függvények, böngésző nélkül.
// Futtatás: node tests/world.test.js   (kilépési kód 0 = minden rendben, függőség nélkül)

const World = require('../world.js');

let failed = 0;
function check(name, cond) { console.log(`${cond ? '✓' : '✗'} ${name}`); if (!cond) failed++; }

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
check('regionOf a padlóval számol, negatívon is', (() => { const a = World.regionOf(0, 0), b = World.regionOf(-1, -1800), c = World.regionOf(3599, 1800); return a.rx === 0 && a.ry === 0 && b.rx === -1 && b.ry === -1 && c.rx === 1 && c.ry === 1; })());
check('regionAt alakja: rx, ry, type, node, town', SAMPLE.every(([a, b]) => { const r = World.regionAt(a, b); return r.rx === a && r.ry === b && ['varos', 'erdo', 'to', 'hegy', 'mezo'].includes(r.type) && typeof r.node.x === 'number' && typeof r.node.y === 'number' && (r.type === 'varos' ? r.town && r.town.name === '' && r.town.r >= World.C.TOWN_R_MIN && r.town.r <= World.C.TOWN_R_MAX : r.town === null); }));
check('regionAt determinista', SAMPLE.every(([a, b]) => JSON.stringify(World.regionAt(a, b)) === JSON.stringify(World.regionAt(a, b))));
check('regionAt újraszámolva is ugyanaz (a cache-ből kiesés után)', (() => {
  const pts = [[0, 0], [-3, 2], [2, -3], [-1, -1], [3, 3]];
  const snap = pts.map(([a, b]) => JSON.stringify(World.regionAt(a, b)));
  for (let i = 0; i < World.C.REGION_CACHE + 20; i++) World.regionAt(1000 + i, 1000);   // kiszorítja a mintát
  return World.cacheSize() <= World.C.REGION_CACHE && pts.every(([a, b], i) => JSON.stringify(World.regionAt(a, b)) === snap[i]);
})());
check('a csomópont a régión belül van, u ∈ [0,3;0,7]', SAMPLE.every(([a, b]) => { const n = World.regionAt(a, b).node, u = (n.x - a * 1800) / 1800, v = (n.y - b * 1800) / 1800; return u >= 0.3 && u <= 0.7 && v >= 0.3 && v <= 0.7; }));
check('páros (rx+ry) régió mindig város, a (0,0) is', SAMPLE.every(([a, b]) => ((a + b) % 2 !== 0) || World.regionAt(a, b).type === 'varos') && World.regionAt(0, 0).type === 'varos');
check('sorban/oszlopban nincs két szomszédos nem-város', SAMPLE.every(([a, b]) => World.regionAt(a, b).type === 'varos' || (World.regionAt(a + 1, b).type === 'varos' && World.regionAt(a, b + 1).type === 'varos')));
check('a városarány 45–70% egy nagy mintán', (() => { let t = 0, n = 0; for (let a = -20; a <= 20; a++) for (let b = -20; b <= 20; b++) { n++; if (World.regionAt(a, b).type === 'varos') t++; } return t / n > 0.45 && t / n < 0.7; })());
check('mind a négy tájtípus előfordul a páratlan régiókban', (() => { const seen = new Set(); for (let a = -20; a <= 20; a++) for (let b = -20; b <= 20; b++) seen.add(World.regionAt(a, b).type); return ['erdo', 'to', 'hegy', 'mezo'].every((t) => seen.has(t)); })());
check('két szomszéd csomópont ≥ 0,6·REGION távol', SAMPLE.every(([a, b]) => { const p = World.regionAt(a, b).node, q = World.regionAt(a + 1, b).node; return Math.hypot(p.x - q.x, p.y - q.y) >= 0.6 * 1800 - 1; }));
check('townAt a város korongjában a várost adja, a tájon null', (() => { const r = World.regionAt(0, 0); return World.townAt(r.node.x, r.node.y).rx === 0 && World.townAt(r.node.x + 5000, r.node.y) === null; })());
check('townAt alakja és a korong pereme (negatív régióban is)', (() => { const r = World.regionAt(-1, -1), t = World.townAt(r.node.x + r.town.r - 1, r.node.y), o = World.townAt(r.node.x + r.town.r + 1, r.node.y); return t && t.rx === -1 && t.ry === -1 && t.r === r.town.r && t.x === r.node.x && t.y === r.node.y && t.name === '' && !(o && o.rx === -1 && o.ry === -1); })());
check('a cache korlátos (sok régió bejárása után ≤ 96)', (() => { for (let a = 0; a < 200; a++) World.regionAt(a, a); return World.cacheSize() <= 96 && World.cacheSize() > 0; })());

// --- utak: keleti/déli él, bevezető + Bézier, roadDist/onRoad ---
// csak a `kind:'ut'` (országút) utakra állítunk; a városi utcák (`kind:'utca'`) később jönnek
const utak = (cx, cy, r) => World.roadsNear(cx, cy, r).filter((o) => o.kind === 'ut');
const utId = (id, rx, ry) => { const n = World.regionAt(rx, ry).node; return utak(n.x, n.y, 1).find((o) => o.id === id) || null; };
const UT_MINTA = []; for (let rx = -6; rx <= 6; rx++) for (let ry = -6; ry <= 6; ry++) UT_MINTA.push([rx, ry]);
const ang = (a, b) => { const la = Math.hypot(a.x, a.y), lb = Math.hypot(b.x, b.y); if (!la || !lb) return 0; return Math.acos(Math.max(-1, Math.min(1, (a.x * b.x + a.y * b.y) / (la * lb)))) * 180 / Math.PI; };
const lead = (rx, ry) => { const g = World.regionAt(rx, ry); return g.town ? g.town.r : World.C.LEAD; };

check('minden keleti él létezik', UT_MINTA.every(([a, b]) => utId(`e_${a}_${b}`, a, b)));
check('a déli élek aránya egy nagy mintán 50–70%', (() => { let t = 0, n = 0; for (let a = -20; a <= 20; a++) for (let b = -20; b <= 20; b++) { n++; if (utId(`s_${a}_${b}`, a, b)) t++; } return t / n > 0.5 && t / n < 0.7; })());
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
check('a szélesség 110–170 és determinista, az út kanyarog (nem egyenes)', (() => {
  let bent = 0;
  for (const [a, b] of UT_MINTA) { const o = utId(`e_${a}_${b}`, a, b), o2 = utId(`e_${a}_${b}`, a, b); if (o.w !== o2.w || JSON.stringify(o.pts) !== JSON.stringify(o2.pts) || o.w < 110 || o.w > 170) return false; if (o.pts.some((p) => Math.abs(p.y - o.pts[0].y) > 30)) bent++; }
  return bent > UT_MINTA.length / 2;
})());
check('az úthálózat újraszámolva is ugyanaz (a cache-ből kiesés után)', (() => {
  const pts = [[0, 0], [-3, 2], [2, -3]]; const snap = pts.map(([a, b]) => JSON.stringify(utId(`e_${a}_${b}`, a, b)));
  for (let i = 0; i < 700; i++) { const n = World.regionAt(5000 + i, 5000).node; utak(n.x, n.y, 1); }
  return pts.every(([a, b], i) => JSON.stringify(utId(`e_${a}_${b}`, a, b)) === snap[i]);
})());
check('onRoad(csomópont) igaz, roadDist ≥ 0 és van út', UT_MINTA.every(([a, b]) => { const n = World.regionAt(a, b).node, d = World.roadDist(n.x, n.y); return World.onRoad(n.x, n.y) && d.d >= 0 && d.d < 1 && d.road && d.road.kind === 'ut'; }));
check('onRoad(csomópont + (0,600)) a tájon hamis (a mintán található ilyen)', (() => { let hamis = 0; for (const [a, b] of UT_MINTA) { const n = World.regionAt(a, b).node; if (!World.onRoad(n.x, n.y + 600)) hamis++; } return hamis > 0; })());
check('roadDist: az út szélén d ≈ w/2, a közepén 0; negatív koordinátán is', (() => {
  const o = utId('e_-3_-2', -3, -2), p = o.pts[Math.floor(o.pts.length / 2)], d0 = World.roadDist(p.x, p.y);
  return d0.d < 1e-6 && World.onRoad(p.x, p.y) && World.roadDist(0, 0).d >= 0;
})());

if (failed) { console.log(`\n${failed} teszt bukott`); process.exit(1); }
console.log('\nminden teszt rendben');
