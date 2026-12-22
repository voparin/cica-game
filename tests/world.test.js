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

if (failed) { console.log(`\n${failed} teszt bukott`); process.exit(1); }
console.log('\nminden teszt rendben');
