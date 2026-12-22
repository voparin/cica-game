'use strict';
// Világgenerátor (régió-alapú, determinisztikus) – tiszta függvények, nincs rajzolás és nincs hálózat.
// Böngészőben globális `World`, Node-ban `module.exports` (a tesztek és a szerver is ezt használja).
// Jelenleg: hash-függvények, hangolható állandók, a régiók (típus, csomópont, gyorsítótár) és az országutak; a városok és a táj a következő lépésekben jönnek.
(function () {
  // pozíció-alapú egész hash → 0..2^32-1, determinisztikus (ugyanaz a bemenet → ugyanaz a kimenet)
  function hash32(ix, iy) {
    let h = (ix | 0) * 374761393 + (iy | 0) * 668265263;
    h = (h ^ (h >>> 13)) >>> 0;
    h = (h * 1274126177) >>> 0;
    return (h ^ (h >>> 16)) >>> 0;
  }
  const rand01 = (ix, iy, salt = 0) => hash32(ix * 2654435761 + salt, iy) / 4294967296;   // 0..1

  // Hangolható állandók (px-ben, ha nincs másképp jelölve)
  const C = {
    REGION: 1800,                         // egy régió oldala
    LEAD: 450,                            // a kamera előtti előretöltés (a régiók / utak betöltéséhez)
    NODE_U_MIN: 0.3, NODE_U_MAX: 0.7,     // a régió csomópontjának eltolása a régión belül (x és y külön)
    TOWN_PAIR_PROB: 1, TOWN_ODD_PROB: 0.15,   // páros (rx+ry) régió mindig város, páratlan 15%
    TOWN_R_MIN: 380, TOWN_R_MAX: 520,     // a város sugara
    ROAD_EAST_PROB: 1, ROAD_SOUTH_PROB: 0.6,  // keleti él mindig, déli él 60%
    BEZIER_OFFSET: 0.25,                  // a Bézier vezérpont-eltolás legfeljebb ennyi · az út hossza
    SAMPLE: 40,                           // útmintavétel
    ROAD_W_MIN: 110, ROAD_W_MAX: 170,     // országút szélessége
    TOWN_STREET_W: 104,                   // városi utca szélessége
    STREET_GAP_MIN: 300, STREET_GAP_MAX: 380,   // az E–W utcák távolsága
    LOT_W_MIN: 80, LOT_W_MAX: 170,        // telek szélessége
    LOT_SPECIAL_W_MIN: 120,               // speciális épület minimális telek-szélessége
    LOT_GAP_MIN: 20, LOT_GAP_MAX: 70,     // térköz a telkek között
    LAKE_R_MIN: 220, LAKE_R_MAX: 420, LAKE_CIRCLES_MIN: 2, LAKE_CIRCLES_MAX: 3,   // tó
    PEAKS_MIN: 3, PEAKS_MAX: 6, PEAK_R_MIN: 70, PEAK_R_MAX: 150, PEAK_AREA: 450,  // hegy
    WOOD_R_MIN: 500, WOOD_R_MAX: 700, TREE_GRID_MIN: 70, TREE_GRID_MAX: 90,       // erdő
    PATCH_MAX_R: 700,                     // táj-folt legfeljebb ekkora sugarú
    REGION_CACHE: 96,                     // a régió-gyorsítótár legfeljebb ennyi régiót tart
  };

  // --- régiók: a világ REGION×REGION-es cellákra osztott; minden cellának típusa és egy csomópontja van ---
  const TAJ_TIPUSOK = ['erdo', 'to', 'hegy', 'mezo'];
  const regionOf = (x, y) => ({ rx: Math.floor(x / C.REGION), ry: Math.floor(y / C.REGION) });

  // régió-gyorsítótár (LRU): a Map beszúrási sorrendje adja a „legrégebben használtat”
  const regionCache = new Map();
  function regionAt(rx, ry) {
    const key = rx + ',' + ry;
    let reg = regionCache.get(key);
    if (reg) { regionCache.delete(key); regionCache.set(key, reg); return reg; }   // találat: a végére (legfrissebb)
    const u = C.NODE_U_MIN + rand01(rx, ry, 1) * (C.NODE_U_MAX - C.NODE_U_MIN);
    const v = C.NODE_U_MIN + rand01(rx, ry, 2) * (C.NODE_U_MAX - C.NODE_U_MIN);
    const even = (((rx + ry) % 2) + 2) % 2 === 0;   // negatívra is helyes paritás
    const isTown = rand01(rx, ry, 3) < (even ? C.TOWN_PAIR_PROB : C.TOWN_ODD_PROB);
    const type = isTown ? 'varos' : TAJ_TIPUSOK[Math.floor(rand01(rx, ry, 4) * TAJ_TIPUSOK.length)];
    const town = isTown ? { r: Math.round(C.TOWN_R_MIN + rand01(rx, ry, 5) * (C.TOWN_R_MAX - C.TOWN_R_MIN)), name: '' } : null;
    reg = { rx, ry, type, node: { x: (rx + u) * C.REGION, y: (ry + v) * C.REGION }, town };
    regionCache.set(key, reg);
    if (regionCache.size > C.REGION_CACHE) regionCache.delete(regionCache.keys().next().value);   // a legrégebbi kiesik
    return reg;
  }
  const cacheSize = () => regionCache.size;

  // a (x,y) pontot tartalmazó város (a legközelebbi csomópont korongja); a szomszéd régiók koronga is átnyúlhat
  function townAt(x, y) {
    const { rx, ry } = regionOf(x, y);
    let best = null, bestD = Infinity;
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      const reg = regionAt(rx + dx, ry + dy);
      if (!reg.town) continue;
      const d = Math.hypot(x - reg.node.x, y - reg.node.y);
      if (d <= reg.town.r && d < bestD) { bestD = d; best = { rx: reg.rx, ry: reg.ry, name: reg.town.name, r: reg.town.r, x: reg.node.x, y: reg.node.y }; }
    }
    return best;
  }

  // --- országutak: minden régióhoz tartozik egy keleti (`e_<rx>_<ry>`) és egy déli (`s_<rx>_<ry>`) él ---
  // Alak: A → A+bevezető (tengelyirányú) → köbös Bézier → B−bevezető → B (tengelyirányú). A bevezető hossza
  // a végpont régiójának város-sugara, nem-város régiónál C.LEAD. Az útpontok legfeljebb C.SAMPLE távolságra vannak,
  // a törésszög két szakasz között kicsi (a sűrű görbét mohón ritkítjuk).
  const ROAD_CACHE = 512;          // az utak gyorsítótára (LRU), a régió-cache-hez hasonlóan
  const MAX_TURN = 20;             // a mintavétel ennél élesebb törést nem enged (a teszt határa 25°)
  const roadCache = new Map();
  const leadOf = (reg) => (reg.town ? reg.town.r : C.LEAD);
  const turnDeg = (ax, ay, bx, by) => {
    const la = Math.hypot(ax, ay), lb = Math.hypot(bx, by);
    if (!la || !lb) return 0;
    return Math.acos(Math.max(-1, Math.min(1, (ax * bx + ay * by) / (la * lb)))) * 180 / Math.PI;
  };

  function buildRoad(kind, rx, ry) {   // kind: 'e' (keleti él) | 's' (déli él)
    const east = kind === 'e';
    const salt = east ? 11 : 21;
    if (rand01(rx, ry, salt) >= (east ? C.ROAD_EAST_PROB : C.ROAD_SOUTH_PROB)) return null;
    const ra = regionAt(rx, ry), rb = east ? regionAt(rx + 1, ry) : regionAt(rx, ry + 1);
    const A = ra.node, B = rb.node;
    const dir = east ? { x: 1, y: 0 } : { x: 0, y: 1 };        // az él iránya (tengely)
    const cross = east ? { x: 0, y: 1 } : { x: 1, y: 0 };      // a keresztirány
    const la = leadOf(ra), lb = leadOf(rb);
    const S = { x: A.x + dir.x * la, y: A.y + dir.y * la };    // a bevezető vége
    const E = { x: B.x - dir.x * lb, y: B.y - dir.y * lb };    // a második bevezető eleje
    const D = (E.x - S.x) * dir.x + (E.y - S.y) * dir.y;       // tengelyirányú táv a két bevezető között (> 0)
    const L = Math.hypot(E.x - S.x, E.y - S.y);
    const k = Math.min(0.35 * L, 0.45 * D);                    // tengelyirányú vezérpont-távolság (nincs túllövés)
    const o1 = (rand01(rx, ry, salt + 1) * 2 - 1) * C.BEZIER_OFFSET * L;
    const o2 = (rand01(rx, ry, salt + 2) * 2 - 1) * C.BEZIER_OFFSET * L;
    const w = Math.round(C.ROAD_W_MIN + rand01(rx, ry, salt + 3) * (C.ROAD_W_MAX - C.ROAD_W_MIN));
    // a vezérpontok tengelyirányú tangensűek (nincs törés a bevezetőnél); az oldalirányú kanyart a w(t) adja,
    // ami a végeken (és a deriváltja is) nulla: w(t) = 16 t²(1−t)² · (o1(1−t) + o2 t), a keresztirányban
    const P1 = { x: S.x + dir.x * k, y: S.y + dir.y * k }, P2 = { x: E.x - dir.x * k, y: E.y - dir.y * k };
    const polyLen = Math.hypot(P1.x - S.x, P1.y - S.y) + Math.hypot(P2.x - P1.x, P2.y - P1.y) + Math.hypot(E.x - P2.x, E.y - P2.y);
    const N = Math.max(60, Math.ceil((polyLen + 2 * Math.max(Math.abs(o1), Math.abs(o2))) / 3));
    // sűrű útvonal (≈3–4 px lépés); a kényszerpontok (S, E) tengelyirányú bevezető-határok
    const dense = [], forced = new Set();
    const nA = Math.max(1, Math.ceil(la / 4)), nB = Math.max(1, Math.ceil(lb / 4));
    for (let i = 0; i <= nA; i++) dense.push({ x: i === nA ? S.x : A.x + dir.x * la * i / nA, y: i === nA ? S.y : A.y + dir.y * la * i / nA });
    forced.add(dense.length - 1);
    for (let i = 1; i < N; i++) {
      const t = i / N, m = 1 - t;
      const wt = 16 * t * t * m * m * (o1 * m + o2 * t);
      dense.push({
        x: m * m * m * S.x + 3 * m * m * t * P1.x + 3 * m * t * t * P2.x + t * t * t * E.x + cross.x * wt,
        y: m * m * m * S.y + 3 * m * m * t * P1.y + 3 * m * t * t * P2.y + t * t * t * E.y + cross.y * wt,
      });
    }
    for (let i = 0; i <= nB; i++) {
      dense.push(i === 0 ? { x: E.x, y: E.y } : { x: i === nB ? B.x : E.x + dir.x * lb * i / nB, y: i === nB ? B.y : E.y + dir.y * lb * i / nB });
      if (i === 0) forced.add(dense.length - 1);
    }
    // mohó ritkítás: a lehető legtávolabbi következő pont, ≤ SAMPLE távolságra és ≤ MAX_TURN törésszöggel
    const pts = [{ x: dense[0].x, y: dense[0].y }];
    let i = 0, px = dir.x, py = dir.y;
    while (i < dense.length - 1) {
      let best = i + 1;
      for (let j = i + 1; j < dense.length; j++) {
        const cx = dense[j].x - dense[i].x, cy = dense[j].y - dense[i].y;
        if (Math.hypot(cx, cy) > C.SAMPLE) break;
        if (turnDeg(px, py, cx, cy) > MAX_TURN) break;
        if (forced.has(j) && turnDeg(cx, cy, dir.x, dir.y) > MAX_TURN) break;   // a kényszerpontnál a tengelyirányba való átmenet is kicsi
        // előretekintés: a következő sűrű lépés iránya se térjen el a szakasztól (különben a következő szakasz törne)
        const nx = j + 1 < dense.length ? dense[j + 1] : null;
        if (nx && turnDeg(cx, cy, nx.x - dense[j].x, nx.y - dense[j].y) > MAX_TURN) { if (forced.has(j)) break; continue; }
        best = j;
        if (forced.has(j)) break;
      }
      px = dense[best].x - dense[i].x; py = dense[best].y - dense[i].y;
      pts.push({ x: dense[best].x, y: dense[best].y });
      i = best;
    }
    return { id: `${kind}_${rx}_${ry}`, kind: 'ut', w, pts };
  }

  function roadOf(kind, rx, ry) {   // gyorsítótárazott; null, ha nincs ilyen él
    const key = kind + rx + ',' + ry;
    if (roadCache.has(key)) { const r = roadCache.get(key); roadCache.delete(key); roadCache.set(key, r); return r; }
    const road = buildRoad(kind, rx, ry);
    roadCache.set(key, road);
    if (roadCache.size > ROAD_CACHE) roadCache.delete(roadCache.keys().next().value);
    return road;
  }

  // a (cx,cy) középpontú, r sugarú körhöz közeli utak (a kör ±2 régiós szomszédságából; a középvonal befoglaló dobozára szűrve)
  function roadsNear(cx, cy, r) {
    const R = C.REGION, out = [];
    const x0 = Math.floor((cx - r) / R) - 2, x1 = Math.floor((cx + r) / R) + 2;
    const y0 = Math.floor((cy - r) / R) - 2, y1 = Math.floor((cy + r) / R) + 2;
    for (let rx = x0; rx <= x1; rx++) for (let ry = y0; ry <= y1; ry++) {
      for (const kind of ['e', 's']) {
        const road = roadOf(kind, rx, ry);
        if (!road) continue;
        if (!road.box) { let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (const p of road.pts) { a = Math.min(a, p.x); b = Math.min(b, p.y); c = Math.max(c, p.x); d = Math.max(d, p.y); } Object.defineProperty(road, 'box', { value: { a, b, c, d }, enumerable: false }); }
        const m = r + road.w / 2, bx = road.box;
        if (cx + m < bx.a || cx - m > bx.c || cy + m < bx.b || cy - m > bx.d) continue;
        out.push(road);
      }
    }
    return out;
  }

  // a legközelebbi út középvonalának távolsága (és az út); út nélkül {d: Infinity, road: null}
  function roadDist(x, y) {
    let bestD = Infinity, best = null;
    for (const road of roadsNear(x, y, C.REGION)) {
      const pts = road.pts;
      for (let i = 1; i < pts.length; i++) {
        const ax = pts[i - 1].x, ay = pts[i - 1].y, vx = pts[i].x - ax, vy = pts[i].y - ay;
        const len2 = vx * vx + vy * vy;
        const t = len2 ? Math.max(0, Math.min(1, ((x - ax) * vx + (y - ay) * vy) / len2)) : 0;
        const d = Math.hypot(x - (ax + vx * t), y - (ay + vy * t));
        if (d < bestD) { bestD = d; best = road; }
      }
    }
    return { d: bestD, road: best };
  }
  function onRoad(x, y) { const r = roadDist(x, y); return !!r.road && r.d <= r.road.w / 2; }

  const World = { hash32, rand01, C, regionOf, regionAt, cacheSize, townAt, roadsNear, roadDist, onRoad };
  globalThis.World = World;
  if (typeof module !== 'undefined') module.exports = World;
})();
