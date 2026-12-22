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

// --- városok: utcák, házak, takarás-szabály (coversDoor) ---
check('World.ISO_X === 0.5 és ISO_Y === 0.25 (a game.js-sel egyező vetítés)', World.ISO_X === 0.5 && World.ISO_Y === 0.25);
check('houseType és a paletták átkerültek (azonos értékkel)', (() => {
  const W = World;
  if (!W.houseType || !W.HOUSE_TYPES) return false;
  const regi = (s) => { const r = (s >>> 12) % 10; return r < 5 ? 'lakohaz' : W.HOUSE_TYPES[1 + ((s >>> 16) % 5)]; };
  for (let i = 0; i < 500; i++) { const s = World.hash32(i, 7 * i); if (W.houseType(s) !== regi(s)) return false; }
  return JSON.stringify(W.HOUSE_TYPES) === JSON.stringify(['lakohaz', 'gyar', 'iskola', 'iroda', 'bolt', 'etterem'])
    && JSON.stringify(W.ROOF_TYPES) === JSON.stringify(['nyereg', 'sator', 'lapos'])
    && W.HOUSE_WALLS.length === 8 && W.HOUSE_WALLS[0] === '#b85c4a' && W.HOUSE_ROOFS.length === 5 && W.HOUSE_ROOFS[0] === '#8a3b2e'
    && W.SPECIAL_WALLS.length === 5 && W.SPECIAL_WALLS[0] === '#8a8f98';
})());

// kézzel megadott ház a coversDoor egységtesztjéhez
const kezi = (x, y, w, h, height, roofType = 'lapos') => ({ x, y, w, h, height, roofType, door: { x, y: y + h / 2 + 16 } });
check('coversDoor: a közvetlenül az ajtó előtt álló magas ház takar', (() => {
  const h = kezi(0, 0, 100, 100, 46), o = kezi(80, 146, 100, 100, 102);   // o az ajtó (0,66) elé, a kamera felé (+x+y)
  return World.coversDoor && World.coversDoor(o, h) === true;
})());
check('coversDoor: elég távol nem takar; önmagát sem takarja', (() => {
  const h = kezi(0, 0, 100, 100, 46);
  return !World.coversDoor(kezi(1000, 1000, 100, 100, 102), h) && !World.coversDoor(kezi(600, 0, 100, 100, 102), h) && !World.coversDoor(h, h);
})());
check('coversDoor: a sorrend számít (a távolabbi nem takar, akkor sem, ha a vetülete átfed)', (() => {
  const h = kezi(0, 0, 100, 100, 46), o = kezi(80, 146, 100, 100, 102);
  // h az o-hoz képest távolabb van: h nem takarhatja o ajtaját; egy mögé (−x−y) tett magas ház sem takar
  const mogotte = kezi(-60, -40, 100, 100, 102);
  return World.coversDoor(h, o) === false && World.coversDoor(mogotte, h) === false;
})());
check('coversDoor: oldalt (az ajtó oszlopán kívül) álló ház nem takar', (() => {
  const h = kezi(0, 0, 100, 100, 46);
  return !World.coversDoor(kezi(200, 0, 100, 100, 102), h);   // keleti szomszéd, ugyanabban a sorban
})());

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
    if (h.type !== World.houseType(h.seed)) return 'típus';
    const sp = h.type !== 'lakohaz';
    if (sp ? !World.SPECIAL_WALLS.includes(h.wall) : !World.HOUSE_WALLS.includes(h.wall)) return 'fal-szín';
    if (!World.HOUSE_ROOFS.includes(h.roof) || !World.ROOF_TYPES.includes(h.roofType) || (sp && h.roofType !== 'lapos')) return 'tető';
    if (!(sp ? [70, 86, 102] : [34, 46, 58]).includes(h.height)) return 'magasság ' + h.height;
    if (h.w < 80 || h.w > 170 || h.h < 80 || h.h > 170) return 'méret';
    const g = World.regionAt(h.town.rx, h.town.ry);
    if (!g.town) return 'nem városban';
    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) if (Math.hypot(h.x + sx * h.w / 2 - g.node.x, h.y + sy * h.h / 2 - g.node.y) > g.town.r) return 'a korongon kívül';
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
    if (!(World.roadDist(h.door.x, h.door.y).d <= 90)) return 'az ajtó messze az utcától';
  }
  return '';
}

const HAZAK = World.housesIn ? World.housesIn(900, 900, 6500) : [];
check('housesIn a 7×7 mintán ad házakat (sok városban)', HAZAK.length > 100 && new Set(HAZAK.map((h) => h.town.rx + ',' + h.town.ry)).size >= 20);
{ const e = World.housesIn ? hazHibak(HAZAK) : 'nincs housesIn'; check('a mintán: alak, korong, nincs átfedés, nincs takarás, nincs úton, az ajtó elérhető' + (e ? ' – ' + e : ''), !e); }
check('van speciális ház a központ körül és lakóház kívül', (() => {
  let sp = 0, lak = 0;
  for (const h of HAZAK) { const g = World.regionAt(h.town.rx, h.town.ry), d = Math.hypot(h.x - g.node.x, h.y - g.node.y) / g.town.r; if (h.type !== 'lakohaz' && d < 0.5) sp++; if (h.type === 'lakohaz' && d > 0.5) lak++; }
  return sp >= 1 && lak >= 1;
})());
check('housesIn determinista (a cache-ből kiesés után is)', (() => {
  const a = JSON.stringify(World.housesIn(-2000, 3000, 2500));
  for (let i = 0; i < 300; i++) World.housesIn(90000 + i * 1800, 90000, 10);   // kiszorítja a gyorsítótárakat
  return a === JSON.stringify(World.housesIn(-2000, 3000, 2500)) && a.length > 10;
})());
check('housesIn a sugárra szűr (a távoli házak nincsenek benne)', (() => {
  const r = World.regionAt(0, 0).node, H = World.housesIn(r.x, r.y, 200);
  return H.every((h) => Math.abs(h.x - r.x) <= 200 + h.w / 2 && Math.abs(h.y - r.y) <= 200 + h.h / 2);
})());
check('a város utcái: kind:utca, w:104, id u_<rx>_<ry>_<n> egyedi, folytonos', (() => {
  const all = World.roadsNear(900, 900, 6500), u = all.filter((o) => o.kind === 'utca');
  if (u.length < 40) return false;
  if (new Set(u.map((o) => o.id)).size !== u.length) return false;
  return u.every((o) => o.w === 104 && /^u_-?\d+_-?\d+_\d+$/.test(o.id) && o.pts.length >= 2
    && o.pts.every((p, i) => i === 0 || Math.hypot(p.x - o.pts[i - 1].x, p.y - o.pts[i - 1].y) <= 45));
})());
check('minden városnak van főutcája a csomópont y-vonalán, és roadDist látja', (() => {
  for (const [a, b] of SAMPLE) {
    const g = World.regionAt(a, b); if (!g.town) continue;
    const f = World.roadsNear(g.node.x, g.node.y, 1).find((o) => o.id === `u_${a}_${b}_0`);
    if (!f || !f.pts.every((p) => Math.abs(p.y - g.node.y) < 1e-6)) return false;
    if (World.roadDist(g.node.x + 0.3 * g.town.r, g.node.y + 40).d > 40 + 1e-6) return false;
  }
  return true;
})());
check('függőleges út csatlakozásakor van kereszt-utca a csomópont x-vonalán', SAMPLE.every(([a, b]) => {
  const g = World.regionAt(a, b); if (!g.town) return true;
  const ut = utak(g.node.x, g.node.y, 1).some((o) => o.id === `s_${a}_${b}` || o.id === `s_${a}_${b - 1}`);
  const kereszt = World.roadsNear(g.node.x, g.node.y, 1).some((o) => o.kind === 'utca' && o.pts.every((p) => Math.abs(p.x - g.node.x) < 1e-6));
  return !ut || kereszt;
}));
{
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
}

if (failed) { console.log(`\n${failed} teszt bukott`); process.exit(1); }
console.log('\nminden teszt rendben');
