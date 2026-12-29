'use strict';
// Világgenerátor (régió-alapú, determinisztikus) – tiszta függvények, nincs rajzolás és nincs hálózat.
// Böngészőben globális `World`, Node-ban `module.exports` (a tesztek és a szerver is ezt használja).
// Jelenleg: hash-függvények, hangolható állandók, a régiók (típus, csomópont, gyorsítótár), az országutak, a városok (utcák,
// sorházak, takarás-szabály: coversDoor), a ház-paletták, a táj (tó, hegy, erdő, mező), a fák és az akadály-körök,
// a városnevek, a táblák (település, sebesség, vége), a parkoló járművek helyei, az állat-átkelők és a kezdőpont.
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
    ISLAND_MIN: -2, ISLAND_MAX: 2,        // a sziget régióindexei (rx, ry ∈ [MIN, MAX]): 5×5 régió
    LEAD: 450,                            // az út bevezető szakasza a nem-város régióban (a csomópont és a régióhatár között)
    NODE_U_MIN: 0.3, NODE_U_MAX: 0.7,     // a régió csomópontjának eltolása a régión belül (x és y külön)
    TOWN_PAIR_PROB: 1, TOWN_ODD_PROB: 0.15,   // páros (rx+ry) régió mindig város, páratlan 15%
    TOWN_R_MIN: 380, TOWN_R_MAX: 520,     // a város sugara
    VILLAGE_R_MIN: 270, VILLAGE_R_MAX: 350, VILLAGE_PROB: 0.4,   // a falu sugara; a települések ekkora része falu
    ROAD_EAST_PROB: 1, ROAD_SOUTH_PROB: 0.6,  // keleti él mindig, déli él 60%
    BEZIER_OFFSET: 0.25,                  // a Bézier vezérpont-eltolás legfeljebb ennyi · az út hossza
    SAMPLE: 40,                           // útmintavétel
    ROAD_W_MIN: 110, ROAD_W_MAX: 170,     // országút szélessége
    DAY_LEN: 240, SEASON_LEN: 480,        // egy nap / egy évszak másodpercben (az év 4 évszak = 1920 mp)
    TOWN_STREET_W: 104,                   // városi utca szélessége
    STREET_GAP_MIN: 300, STREET_GAP_MAX: 380,   // az E–W utcák távolsága
    LOT_W_MIN: 80, LOT_W_MAX: 170,        // telek szélessége
    LOT_SPECIAL_W_MIN: 120,               // speciális épület minimális telek-szélessége
    LOT_GAP_MIN: 20, LOT_GAP_MAX: 70,     // térköz a telkek között
    LAKE_R_MIN: 220, LAKE_R_MAX: 420, LAKE_CIRCLES_MIN: 2, LAKE_CIRCLES_MAX: 3,   // tó
    PEAKS_MIN: 3, PEAKS_MAX: 6, PEAK_R_MIN: 70, PEAK_R_MAX: 150, PEAK_AREA: 450,  // hegy
    WOOD_R_MIN: 500, WOOD_R_MAX: 700, TREE_GRID_MIN: 70, TREE_GRID_MAX: 90,       // erdő
    PATCH_MAX_R: 700,                     // táj-folt legfeljebb ekkora sugarú
    PATCH_TRIES: 6,                       // ennyi jelölt-hely a hash-ből (utána mező, végül folt nélkül)
    PATCH_PAD: 40,                        // ráhagyás a folt és az utak folyosója / a városkorongok között
    TOWN_PAD: 100,                        // a városkorong = a város sugara + ennyi
    PATCH_GAP: 20,                        // két szomszéd régió foltja között legalább ennyi hely
    PEAK_H_MIN: 120, PEAK_H_MAX: 260,     // a hegycsúcs magassága
    FIELDS_MIN: 2, FIELDS_MAX: 4, FIELD_MIN: 180, FIELD_MAX: 420,   // mező: téglalapok száma és oldalhossza
    TREE_R: 16,                           // a fatörzs ütközési sugara (a game.js TREE_R-ével egyező)
    TREE_GAP: 60,                         // két fa legalább ennyire egymástól
    DOOR_TREE_GAP: 46,                    // a fa legalább ennyire a ház ajtajától (treeBlocksDoor)
    GARDEN_TREE_PROB: 0.4,                // a ház mögött ekkora eséllyel áll kerti fa
    SCATTER_TREES: 10,                    // régiónként ennyi szórt fa-próbálkozás a tájon
    REGION_CACHE: 96,                     // a régió-gyorsítótár legfeljebb ennyi régiót tart
    CROSS_MIN: 650,                       // az átkelési hely legalább ennyire van az út mindkét végpontjától (a város-bevezető ≤ 520 + ráhagyás)
    CROSS_DUR_VAD: 3.2, CROSS_DUR_TEHEN: 9,   // az átkelés ideje másodpercben (nyúl/őz/róka, illetve tehén)
  };

  // --- régiók: a világ REGION×REGION-es cellákra osztott; minden cellának típusa és egy csomópontja van ---
  const TAJ_TIPUSOK = ['erdo', 'to', 'hegy', 'mezo'];
  const regionOf = (x, y) => ({ rx: Math.floor(x / C.REGION), ry: Math.floor(y / C.REGION) });

  // régió-gyorsítótár (LRU): a Map beszúrási sorrendje adja a „legrégebben használtat”
  const regionCache = new Map();
  // városnevek: 16 előtag × 12 utótag; az előtag-index = (5·rx + 3·ry) mod 16 – a Chebyshev-szomszédoknál sosem egyezik
  // (5dx+3dy ∈ [−8,8]∖{0}, így sosem ≡ 0 mod 16), az utótagot a hash adja
  const TOWN_PREFIXES = ['Alma', 'Cica', 'Hegy', 'Tó', 'Mező', 'Erdő', 'Kis', 'Nagy', 'Rét', 'Szél', 'Nap', 'Hold', 'Fenyő', 'Szilva', 'Tölgy', 'Bodza'];
  const TOWN_SUFFIXES = ['falva', 'város', 'hely', 'kert', 'völgy', 'telek', 'mező', 'liget', 'domb', 'part', 'vár', 'major'];
  function townName(rx, ry) {
    const pi = (((5 * rx + 3 * ry) % 16) + 16) % 16, pre = TOWN_PREFIXES[pi];
    let si = Math.floor(rand01(rx, ry, 6) * TOWN_SUFFIXES.length);
    if (pre.toLowerCase() === TOWN_SUFFIXES[si]) si = (si + 1) % TOWN_SUFFIXES.length;   // ne legyen „Mezőmező”
    return pre + TOWN_SUFFIXES[si];
  }
  // országút szélessége (px), vagy 0, ha nincs ilyen él; kind: 'e' (keleti) | 's' (déli). Csak a hash-ből számol (régió nélkül),
  // így a falu mérete is használhatja.
  function roadWidth(kind, rx, ry) {
    const east = kind === 'e', salt = east ? 11 : 21;
    // a sziget peremén a déli él mindig megvan: körút (ADR-0049), így minden út körbejárható, nincs zsákutca
    const ring = !east && (rx === C.ISLAND_MIN || rx === C.ISLAND_MAX) && ry >= C.ISLAND_MIN && ry < C.ISLAND_MAX;
    if (!ring && rand01(rx, ry, salt) >= (east ? C.ROAD_EAST_PROB : C.ROAD_SOUTH_PROB)) return 0;
    return Math.round(C.ROAD_W_MIN + rand01(rx, ry, salt + 3) * (C.ROAD_W_MAX - C.ROAD_W_MIN));
  }
  // --- a falu alaprajza: főutca + kereszt-utca a csomóponton, és egy rövid déli utca; két házsor (a főutca és a déli utca
  // északi oldalán), mindkettőben a kereszt-utca két oldalán legalább egy-egy telekkel. A telkek a korongon belül maradnak,
  // ezért a sugár a csatlakozó országutak szélességéhez igazodik: legalább akkora, hogy a négy legkisebb telek elférjen (≤ ~265 px).
  const VILLAGE_FRONT_GAP = 20, VILLAGE_LOT = 80, LOT_ROAD_PAD = 12, VILLAGE_DOOR_MAX = 90;   // előkert, legkisebb telek, telek–út térköz, ajtó–útközép távolság
  function villagePlan(rx, ry) {   // { main, cross: az utcák fél-szélessége, south: a déli utca távolsága, rMin }
    const half = (...ws) => Math.max(C.TOWN_STREET_W, ...ws) / 2;
    const main = half(roadWidth('e', rx - 1, ry), roadWidth('e', rx, ry)), cross = half(roadWidth('s', rx, ry - 1), roadWidth('s', rx, ry));
    const south = Math.ceil(main + LOT_ROAD_PAD + 2 + VILLAGE_LOT + VILLAGE_FRONT_GAP + C.TOWN_STREET_W / 2);
    const x0 = cross + LOT_ROAD_PAD + 2, x1 = x0 + VILLAGE_LOT + 2;          // a kereszt-utca melletti legkisebb telek széle
    const rNorth = Math.hypot(x1, main + VILLAGE_FRONT_GAP + VILLAGE_LOT);   // az északi sor hátsó sarka is a korongban
    const reach = x0 + VILLAGE_LOT / 2 + 2 - 65;                             // a déli utca idáig ér, hogy az ajtók mellette legyenek
    return { main, cross, south, rMin: Math.ceil(Math.max(rNorth, Math.hypot(south, reach))) };
  }
  function townRadius(rx, ry, kind) {
    const u = rand01(rx, ry, 5);
    if (kind === 'varos') return Math.round(C.TOWN_R_MIN + u * (C.TOWN_R_MAX - C.TOWN_R_MIN));
    return Math.min(C.VILLAGE_R_MAX, Math.max(villagePlan(rx, ry).rMin, Math.round(C.VILLAGE_R_MIN + u * (C.VILLAGE_R_MAX - C.VILLAGE_R_MIN))));
  }
  function regionAt(rx, ry) {
    const key = rx + ',' + ry;
    let reg = regionCache.get(key);
    if (reg) { regionCache.delete(key); regionCache.set(key, reg); return reg; }   // találat: a végére (legfrissebb)
    const u = C.NODE_U_MIN + rand01(rx, ry, 1) * (C.NODE_U_MAX - C.NODE_U_MIN);
    const v = C.NODE_U_MIN + rand01(rx, ry, 2) * (C.NODE_U_MAX - C.NODE_U_MIN);
    const even = (((rx + ry) % 2) + 2) % 2 === 0;   // negatívra is helyes paritás
    const isTown = rand01(rx, ry, 3) < (even ? C.TOWN_PAIR_PROB : C.TOWN_ODD_PROB);
    const type = isTown ? 'varos' : TAJ_TIPUSOK[Math.floor(rand01(rx, ry, 4) * TAJ_TIPUSOK.length)];
    const kind = rx === 0 && ry === 0 ? 'varos' : rand01(rx, ry, 7) < C.VILLAGE_PROB ? 'falu' : 'varos';   // a kezdő település mindig város
    const town = isTown ? { r: townRadius(rx, ry, kind), name: townName(rx, ry), kind } : null;   // a név a generálásban dől el: a gyorsítótárból kiesve is ugyanaz
    reg = { rx, ry, type /* a szándékolt típus; a tényleges: World.terrainAt(rx,ry).type */, node: { x: (rx + u) * C.REGION, y: (ry + v) * C.REGION }, town };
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
  // a (x,y) pontot tartalmazó település típusa: 'varos' | 'falu', a tájon null
  function townKindAt(x, y) {
    const t = townAt(x, y);
    return t ? regionAt(t.rx, t.ry).town.kind : null;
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
    const w = roadWidth(kind, rx, ry);
    if (!w) return null;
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

  // az út középvonalának befoglaló doboza (lustán, nem felsorolható mezőként – a JSON-alakot nem változtatja)
  function boxOf(road) {
    if (!road.box) { let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (const p of road.pts) { a = Math.min(a, p.x); b = Math.min(b, p.y); c = Math.max(c, p.x); d = Math.max(d, p.y); } Object.defineProperty(road, 'box', { value: { a, b, c, d }, enumerable: false }); }
    return road.box;
  }

  // a (cx,cy) középpontú, r sugarú körhöz közeli utak (a kör ±2 régiós szomszédságából; a középvonal befoglaló dobozára szűrve).
  // Előbb az országutak (`kind:'ut'`), utánuk a városi utcák (`kind:'utca'`) – egyenlő távolságnál a roadDist az országutat adja.
  function roadsNear(cx, cy, r) {
    const R = C.REGION, out = [];
    const x0 = Math.floor((cx - r) / R) - 2, x1 = Math.floor((cx + r) / R) + 2;
    const y0 = Math.floor((cy - r) / R) - 2, y1 = Math.floor((cy + r) / R) + 2;
    const near = (road) => { const m = r + road.w / 2, bx = boxOf(road); return !(cx + m < bx.a || cx - m > bx.c || cy + m < bx.b || cy - m > bx.d); };
    for (let rx = x0; rx <= x1; rx++) for (let ry = y0; ry <= y1; ry++) {
      for (const kind of ['e', 's']) {
        const road = roadOf(kind, rx, ry);
        if (road && near(road)) out.push(road);
      }
    }
    // a városi utcák csak a saját régiójuk városkorongjában vannak: elég a kör ±1 régiós szomszédsága
    for (let rx = x0 + 1; rx <= x1 - 1; rx++) for (let ry = y0 + 1; ry <= y1 - 1; ry++) {
      for (const st of townStreets(rx, ry)) if (near(st)) out.push(st);
    }
    return out;
  }

  // a legközelebbi út középvonalának távolsága (és az út); út nélkül {d: Infinity, road: null}
  function roadDist(x, y, roads = roadsNear) {
    let bestD = Infinity, best = null;
    for (const road of roads(x, y, C.REGION)) {
      const bx = boxOf(road);   // a doboza a mostani legjobbnál messzebb van: nem lehet közelebb
      if (Math.hypot(Math.max(bx.a - x, 0, x - bx.c), Math.max(bx.b - y, 0, y - bx.d)) >= bestD) continue;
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

  // --- kis LRU-gyorsítótár (a régió-cache mintájára) ---
  function lru(limit, make) {
    const m = new Map();
    return (rx, ry) => {
      const key = rx + ',' + ry;
      if (m.has(key)) { const v = m.get(key); m.delete(key); m.set(key, v); return v; }
      const v = make(rx, ry);
      m.set(key, v);
      if (m.size > limit) m.delete(m.keys().next().value);
      return v;
    };
  }
  const sampleLine = (ax, ay, bx, by) => {   // egyenes szakasz pontjai, legfeljebb C.SAMPLE lépéssel
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / C.SAMPLE)), pts = [];
    for (let i = 0; i <= n; i++) pts.push({ x: i === n ? bx : ax + (bx - ax) * i / n, y: i === n ? by : ay + (by - ay) * i / n });
    return pts;
  };

  // --- városi utcák (`kind:'utca'`, `u_<rx>_<ry>_<n>`): tengelyirányúak, a városkorongon belül ---
  // 0: főutca a csomópont y-vonalán (a két bevezető vonalában); 1–2 párhuzamos E–W utca ±SP-re; utánuk 1–3 N–S kereszt-utca
  // (ha függőleges út csatlakozik, az első a csomópont x-vonalán van, a bevezető ebbe torkollik).
  function buildTown(rx, ry) {   // a város utca-váza: { streets, ew:[{y, half, id}], sp } vagy null
    const reg = regionAt(rx, ry);
    if (!reg.town) return null;
    const N = reg.node, r = reg.town.r, village = reg.town.kind === 'falu';
    const sp = village ? villagePlan(rx, ry).south : Math.round(C.STREET_GAP_MIN + rand01(rx, ry, 31) * (Math.min(C.STREET_GAP_MAX, r - 60) - C.STREET_GAP_MIN));
    // egy párhuzamos utca mindig délre kerül (az északi utca házsora a korongon kívül esne), kettő: ±SP
    const offs = village || rand01(rx, ry, 32) < 0.5 ? [sp] : [-sp, sp];
    const streets = [], ew = [];
    const add = (pts) => { const id = `u_${rx}_${ry}_${streets.length}`; streets.push({ id, kind: 'utca', w: C.TOWN_STREET_W, pts }); return id; };
    for (const off of [0, ...offs]) {
      const y = N.y + off, half = off === 0 ? r : Math.sqrt(r * r - off * off);
      ew.push({ y, half, main: off === 0, id: add(sampleLine(N.x - half, y, N.x + half, y)) });
    }
    const yMin = Math.min(...ew.map((s) => s.y)), yMax = Math.max(...ew.map((s) => s.y));
    const xs = [];
    if (village || roadOf('s', rx, ry) || roadOf('s', rx, ry - 1)) xs.push(N.x);
    const want = village ? 1 : 1 + Math.floor(rand01(rx, ry, 34) * (r > 450 ? 3 : 2));   // kis városban legfeljebb 2 (különben nem marad telek)
    for (let k = 0; k < 8 && xs.length < want; k++) {
      const x = Math.round(N.x + (rand01(rx, ry, 40 + k) * 2 - 1) * 0.65 * r);
      if (xs.every((o) => Math.abs(o - x) >= 220)) xs.push(x);
    }
    xs.forEach((x, i) => {
      const ch = Math.sqrt(Math.max(0, r * r - (x - N.x) ** 2));
      const a = i === 0 && x === N.x ? N.y - r : Math.max(yMin, N.y - ch), b = i === 0 && x === N.x ? N.y + r : Math.min(yMax, N.y + ch);
      if (b - a >= 60) add(sampleLine(x, a, x, b));
    });
    return { reg, streets, ew };
  }
  const townOf = lru(256, buildTown);
  function townStreets(rx, ry) { const t = townOf(rx, ry); return t ? t.streets : []; }

  // --- házak: típus és paletták (a game.js-ből átemelve, azonos értékekkel) ---
  const HOUSE_WALLS = ['#b85c4a', '#d9a05b', '#6f8f6a', '#5b7fa6', '#c9b47e', '#9a6fa0', '#c77f9e', '#7a8a99'];
  const HOUSE_ROOFS = ['#8a3b2e', '#5a4632', '#394a5a', '#6b5641', '#3f5e46'];
  const SPECIAL_WALLS = ['#8a8f98', '#9aa6b2', '#7f93a8', '#86a0a6', '#9c9aa8'];   // hűvös/semleges: a speciális épületeknek
  const ROOF_TYPES = ['nyereg', 'sator', 'lapos'];
  const HOUSE_TYPES = ['lakohaz', 'gyar', 'iskola', 'iroda', 'bolt', 'etterem', 'tanya', 'szalon', 'allatkert', 'uzlet', 'istallo'];   // az istallo (ADR-0063) minden településen, az uzlet (BOLTSOR, ADR-0061, 0068) is, mindig ÚJ ház; az állatkert (ADR-0045) városonként legfeljebb egy, mint a szalon; a tanya csak faluban van, a szalon csak városban (városonként egy, ADR-0032)
  // determinisztikus városi típus a seedből: a lakóház ~50%, a másik öt a maradékon osztozik
  function houseType(seed) {
    const r = (seed >>> 12) % 10;
    if (r < 5) return 'lakohaz';
    return HOUSE_TYPES[1 + ((seed >>> 16) % 5)];     // gyar..etterem
  }
  // falusi típus a seedből: lakóház ~60%, tanya ~25%, bolt ~15%
  function villageType(seed) {
    const r = (seed >>> 12) % 100;
    return r < 60 ? 'lakohaz' : r < 85 ? 'tanya' : 'bolt';
  }
  const HOUSE_H_MIN = 34, SPECIAL_H_MIN = 70;          // a legkisebb magasság (lakóház / speciális)
  const houseHeight = (seed, special) => (special ? SPECIAL_H_MIN + ((seed >>> 9) % 3) * 16 : HOUSE_H_MIN + ((seed >>> 9) % 3) * 12);
  function makeHouse(cx, cy, w, h, seed, rx, ry, forceType) {   // forceType: a településenkénti kiosztás (átsorsolt típus); alapból a seedből
    const type = forceType || houseType(seed), special = type !== 'lakohaz';
    return {
      x: cx, y: cy, w, h, door: { x: cx, y: cy + h / 2 + 16 }, seed, type,
      wall: special ? SPECIAL_WALLS[seed % SPECIAL_WALLS.length] : HOUSE_WALLS[seed % HOUSE_WALLS.length],
      roof: HOUSE_ROOFS[(seed >>> 3) % HOUSE_ROOFS.length],
      roofType: special ? 'lapos' : ROOF_TYPES[(seed >>> 6) % ROOF_TYPES.length],   // a speciális épület lapos tetős
      height: houseHeight(seed, special),
      town: { rx, ry },
    };
  }

  // --- felépítmények a lapos tetőn / a ház körül (típusonként; konstans tábla, befagyasztva, sosem módosítjuk) ---
  // fx,fy ∈ [−1,1]: a ház alapterületén belül (x = h.x + fx*w/2, y = h.y + fy*h/2); fy ≤ 0: a hátsó fél, az ajtó/tábla elöl szabad.
  // top: a felépítmény testének teteje a lapos tető fölött (z); r: a test képernyőn vett fél-szélessége (px; a game.js ebből rajzol).
  // A takarási sziluett nem a testet, hanem az összes RAJZOLT pontot fedi: up: ennyi px-szel nyúlik a rajz a z + top pont FÖLÉ
  // (füstpöfök, hátsó sarkok; felfelé kerekítve); rw ≥ r: a teljes rajz képernyőn vett fél-szélessége (a füst szélesebb a kéménynél);
  // foot: a felépítmény az egész alapterületen fut (tetőperem): a sziluett a 4 alapterület-sarkot is felveszi z + top magasságban.
  // Új felépítménynél az up/rw-t a rajzoló kódból kell mérni (a smoke teszt a rajzolt pontokat a sziluetthez méri).
  const feat = (o) => Object.freeze(o);
  const HOUSE_FEATURES = Object.freeze({
    lakohaz: Object.freeze([]),
    gyar: Object.freeze([
      feat({ kind: 'kemeny', fx: 0.55, fy: -0.55, top: 56, r: 7, up: 33, rw: 16 }),   // 3 füstpöff: 7 + 18 + 7,2 = 32,2 px a fej fölött
      feat({ kind: 'kemeny', fx: 0.15, fy: -0.55, top: 46, r: 7, up: 33, rw: 16 }),
      feat({ kind: 'fureszfog', fx: 0, fy: -0.1, top: 14, r: 30, up: 15, rw: 30 }),
    ]),
    iskola: Object.freeze([feat({ kind: 'torony', fx: 0, fy: -0.5, top: 52, r: 12, up: 1, rw: 12 })]),
    iroda: Object.freeze([
      feat({ kind: 'antenna', fx: -0.3, fy: -0.4, top: 34, r: 3, up: 1, rw: 3 }),
      feat({ kind: 'tetodoboz', fx: 0.3, fy: -0.3, top: 12, r: 12, up: 6, rw: 12 }),
    ]),
    bolt: Object.freeze([feat({ kind: 'tetoperem', fx: 0, fy: -0.9, top: 6, r: 22, up: 0, rw: 22, foot: true })]),
    etterem: Object.freeze([
      feat({ kind: 'terasz', fx: 0, fy: -0.4, top: 22, r: 24, up: 6, rw: 24 }),
      feat({ kind: 'kemeny', fx: 0.6, fy: -0.6, top: 30, r: 6, up: 22, rw: 12 }),   // 2 füstpöff: 7 + 9 + 5,6 = 21,6 px
    ]),
    szalon: Object.freeze([feat({ kind: 'tetoperem', fx: 0, fy: -0.9, top: 6, r: 22, up: 0, rw: 22, foot: true })]),   // lapos, peremes tető (mint a bolt; a tábla és a nagy kirakat különbözteti meg)
    allatkert: Object.freeze([feat({ kind: 'tetoperem', fx: 0, fy: -0.9, top: 6, r: 22, up: 0, rw: 22, foot: true })]),   // lapos, peremes tető; a tábla (ZOO) és az ikon különbözteti meg
    uzlet: Object.freeze([feat({ kind: 'tetoperem', fx: 0, fy: -0.9, top: 6, r: 22, up: 0, rw: 22, foot: true })]),   // BOLTSOR: mint a bolt; a tábla, az ikon és a ponyva különbözteti meg
    istallo: Object.freeze([feat({ kind: 'silo', fx: 0.5, fy: -0.5, top: 20, r: 9, up: 0, rw: 9 })]),   // istálló (ADR-0063): kis takarmány-siló
    tanya: Object.freeze([feat({ kind: 'silo', fx: 0.5, fy: -0.5, top: 34, r: 11, up: 0, rw: 11 })]),   // gabonasiló; a kupola teteje = top
  });
  const NO_FEATURES = Object.freeze([]);
  const houseFeatures = (type) => HOUSE_FEATURES[type] || NO_FEATURES;

  // --- takarás-szabály: az `o` ház vetített sziluettje metszi-e a `h` ház ajtajának képernyő-téglalapját ---
  const ISO_X = 0.5, ISO_Y = 0.25;                      // a game.js iso() vetítésével egyező
  const DOOR_RECT_W = 22, DOOR_RECT_H = 56;             // az ajtó-téglalap: ±22 px széles, 56 px magas (felfelé)
  const ROOF_PEAK = { nyereg: 22, sator: 26, lapos: 0 };   // a tető csúcsa a fal fölött (a game.js drawHouse-ával egyező)
  const proj = (x, y, z) => ({ x: (x - y) * ISO_X, y: (x + y) * ISO_Y - z });
  function silhouette(o) {   // konvex burok a képernyőn (az alapterület z=0-n és z=height-en, plusz a tetőcsúcs)
    const hw = o.w / 2, hh = o.h / 2, z = o.height, p = [];
    for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { p.push(proj(o.x + sx * hw, o.y + sy * hh, 0)); p.push(proj(o.x + sx * hw, o.y + sy * hh, z)); }
    const pk = ROOF_PEAK[o.roofType] || 0;
    if (o.roofType === 'nyereg') { p.push(proj(o.x - hw, o.y, z + pk)); p.push(proj(o.x + hw, o.y, z + pk)); }
    else if (pk) p.push(proj(o.x, o.y, z + pk));
    for (const f of houseFeatures(o.type)) {              // felépítmények: a rajzolt pontok fölső burka (z + top + up) és az oldalpontok (±rw)
      const q = proj(o.x + f.fx * hw, o.y + f.fy * hh, z + f.top);
      p.push({ x: q.x, y: q.y - f.up }, { x: q.x - f.rw, y: q.y - f.up }, { x: q.x + f.rw, y: q.y - f.up }, { x: q.x - f.rw, y: q.y }, { x: q.x + f.rw, y: q.y });
      if (f.foot) for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) p.push(proj(o.x + sx * hw, o.y + sy * hh, z + f.top));
    }
    p.sort((a, b) => a.x - b.x || a.y - b.y);             // monoton lánc (Andrew)
    const cr = (o2, a, b) => (a.x - o2.x) * (b.y - o2.y) - (a.y - o2.y) * (b.x - o2.x);
    const lo = [], up = [];
    for (const q of p) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
    for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
    return lo.slice(0, -1).concat(up.slice(0, -1));
  }
  function coversDoor(o, h) {
    if (o === h || !(o.x + o.y > h.x + h.y)) return false;   // csak a kamerához közelebbi ház takarhat
    const d = proj(h.door.x, h.door.y, 0);
    const R = [{ x: d.x - DOOR_RECT_W, y: d.y - DOOR_RECT_H }, { x: d.x + DOOR_RECT_W, y: d.y - DOOR_RECT_H }, { x: d.x + DOOR_RECT_W, y: d.y }, { x: d.x - DOOR_RECT_W, y: d.y }];
    const S = silhouette(o);
    // szétválasztó tengelyek (SAT): a téglalap két tengelye és a burok éleinek normálisai; érintés nem számít metszésnek
    const axes = [{ x: 1, y: 0 }, { x: 0, y: 1 }];
    for (let i = 0; i < S.length; i++) { const a = S[i], b = S[(i + 1) % S.length]; axes.push({ x: a.y - b.y, y: b.x - a.x }); }
    for (const ax of axes) {
      let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
      for (const q of S) { const v = q.x * ax.x + q.y * ax.y; if (v < a0) a0 = v; if (v > a1) a1 = v; }
      for (const q of R) { const v = q.x * ax.x + q.y * ax.y; if (v < b0) b0 = v; if (v > b1) b1 = v; }
      if (a1 <= b0 + 1e-9 || b1 <= a0 + 1e-9) return false;
    }
    return true;
  }

  // --- a város házai: sorházak az E–W utcák északi oldalán ---
  // Telkenként: a telek (+12 px) nem metszi egyetlen út folyosóját sem, a ház a városkorongon belül van, nem fed más házat
  // (+10 px), és a coversDoor minden már elfogadott házzal mindkét irányban hamis; ha az első magasság sért, a legkisebb
  // magassággal próbáljuk, ha az is, a telek üres. Utólagos szűrés nincs.
  const segRectDist = (p, q, a, b, c, d) => {   // szakasz és tengelyirányú téglalap távolsága (0, ha metszik)
    let t0 = 0, t1 = 1; const dx = q.x - p.x, dy = q.y - p.y; let hit = true;
    for (const [pp, qq] of [[-dx, p.x - a], [dx, c - p.x], [-dy, p.y - b], [dy, d - p.y]]) {
      if (pp === 0) { if (qq < 0) { hit = false; break; } continue; }
      const t = qq / pp;
      if (pp < 0) { if (t > t1) { hit = false; break; } if (t > t0) t0 = t; } else { if (t < t0) { hit = false; break; } if (t < t1) t1 = t; }
    }
    if (hit) return 0;
    const pr = (x, y) => Math.hypot(Math.max(a - x, 0, x - c), Math.max(b - y, 0, y - d));
    const ps = (x, y) => { const l2 = dx * dx + dy * dy, t = l2 ? Math.max(0, Math.min(1, ((x - p.x) * dx + (y - p.y) * dy) / l2)) : 0; return Math.hypot(x - p.x - dx * t, y - p.y - dy * t); };
    return Math.min(pr(p.x, p.y), pr(q.x, q.y), ps(a, b), ps(c, b), ps(a, d), ps(c, d));
  };
  function rectHitsRoad(road, a, b, c, d, pad) {   // a téglalap (pad-del) belelóg-e az út folyosójába
    const m = road.w / 2 + pad, bx = boxOf(road);
    if (a - m > bx.c || c + m < bx.a || b - m > bx.d || d + m < bx.b) return false;
    const pts = road.pts;
    for (let i = 1; i < pts.length; i++) {
      const p = pts[i - 1], q = pts[i];
      if (Math.min(p.x, q.x) - m > c || Math.max(p.x, q.x) + m < a || Math.min(p.y, q.y) - m > d || Math.max(p.y, q.y) + m < b) continue;
      if (segRectDist(p, q, a, b, c, d) <= m) return true;
    }
    return false;
  }
  const HOUSE_GAP = 10, FRONT_GAP = 40, LOT_STEP = 8;

  function buildTownHouses(rx, ry) {   // 1. kör: a város saját házai (a szomszéd városoktól függetlenül)
    const t = townOf(rx, ry);
    if (!t) return [];
    if (t.reg.town.kind === 'falu') return buildVillageHouses(t, rx, ry);
    const N = t.reg.node, r = t.reg.town.r;
    const roads = roadsNear(N.x, N.y, r + 200);
    const out = [];
    const ok = (H) => {   // a már elfogadottakkal: nincs átfedés és nincs takarás (mindkét irány)
      for (const o of out) {
        if (Math.abs(o.x - H.x) < (o.w + H.w) / 2 + HOUSE_GAP && Math.abs(o.y - H.y) < (o.h + H.h) / 2 + HOUSE_GAP) return false;
        if (coversDoor(o, H) || coversDoor(H, o)) return false;
      }
      return true;
    };
    const rows = [...t.ew].sort((p, q) => p.y - q.y);   // északról délre
    rows.forEach((st, row) => {
      let hw = C.TOWN_STREET_W / 2, gap = FRONT_GAP;
      if (st.main) {   // a főutcán az országút-bevezetők is futnak (szélesebbek lehetnek): az előlap a legszélesebbtől mér
        for (const rd of [roadOf('e', rx - 1, ry), roadOf('e', rx, ry)]) if (rd) hw = Math.max(hw, rd.w / 2);
        gap = Math.min(FRONT_GAP, 104 - hw);             // az ajtó így is ≤ 90 px-re marad az utca középvonalától
      }
      const front = st.y - hw - gap;
      const north = row > 0 ? rows[row - 1].y + C.TOWN_STREET_W / 2 + LOT_ROAD_PAD + 2 : -Infinity;
      const avail = Math.floor(front - north);            // a sor mögötti utcáig ennyi mélység fér
      if (avail < C.LOT_W_MIN) return;
      let x = N.x - st.half + 10, j = 0;
      const xEnd = N.x + st.half;
      const ix = rx * 64 + row * 8, iy = ry * 4096;
      while (x < xEnd && j < 4000) {
        j++;
        const rnd = (salt) => rand01(ix, iy + j, salt);
        const f = Math.hypot(x + 60 - N.x, front - 60 - N.y) / r;    // a központ felé a speciális gyakoribb
        const wantSpecial = rnd(1) < (f < 0.5 ? 0.65 : 0.12);
        let seed = hash32(ix, iy + j);
        for (let k = 1; k < 8 && (houseType(seed) !== 'lakohaz') !== wantSpecial; k++) seed = hash32(ix + k, iy + j);
        const special = houseType(seed) !== 'lakohaz';
        const wMin = special ? C.LOT_SPECIAL_W_MIN : C.LOT_W_MIN;
        let w = special ? C.LOT_SPECIAL_W_MIN + Math.floor(rnd(2) * (C.LOT_W_MAX - C.LOT_SPECIAL_W_MIN)) : C.LOT_W_MIN + Math.floor(rnd(2) * 30);
        const h = Math.min(avail, special ? 120 + Math.floor(rnd(3) * 50) : 80 + Math.floor(rnd(3) * 30));
        const gapX = C.LOT_GAP_MIN + Math.floor(rnd(4) * (C.LOT_GAP_MAX - C.LOT_GAP_MIN));
        const b = front - h, d = front;
        // a telek érvényes-e: a korongon belül (mind a négy sarok) és egyetlen út folyosójába sem lóg (+12 px)
        const inDisc = (ww) => [[x, b], [x + ww, b], [x, d], [x + ww, d]].every(([px, py]) => Math.hypot(px - N.x, py - N.y) <= r);
        const free = (ww) => !roads.some((rd) => rectHitsRoad(rd, x, b, x + ww, d, LOT_ROAD_PAD));
        if (!inDisc(w) && inDisc(wMin)) w = wMin;          // a korong szélén a keskenyebb még befér
        if (!inDisc(w)) { if (x > N.x) break; x += LOT_STEP; continue; }   // a jobb szélen innen már semmi sem fér
        if (!free(w)) { if (w > wMin && free(wMin)) w = wMin; else { x += LOT_STEP; continue; } }
        if (rnd(5) < 0.1) { x += w + gapX; continue; }   // néhány (amúgy jó) telek üres
        const cx = x + w / 2, cy = front - h / 2;
        let H = makeHouse(cx, cy, w, h, seed, rx, ry);
        if (!ok(H)) {
          const minH = special ? SPECIAL_H_MIN : HOUSE_H_MIN;
          H = H.height > minH ? Object.assign(H, { height: minH }) : null;
          if (H && !ok(H)) H = null;
        }
        if (H) out.push(H);
        x += w + gapX;                                   // elfogadva vagy üres telek
      }
    });
    return out;
  }
  // a falu házai: kis telkek két sorban (villagePlan); a telek szélességét és mélységét szükség esetén a legkisebbre vesszük
  function buildVillageHouses(t, rx, ry) {
    const N = t.reg.node, r = t.reg.town.r, plan = villagePlan(rx, ry), L = VILLAGE_LOT;
    const roads = roadsNear(N.x, N.y, r + 200), out = [];
    const inDisc = (a, b, c, d) => [[a, b], [c, b], [a, d], [c, d]].every(([px, py]) => Math.hypot(px - N.x, py - N.y) <= r);
    const lotOk = (a, b, c, d) => inDisc(a, b, c, d) && !roads.some((rd) => rectHitsRoad(rd, a, b, c, d, LOT_ROAD_PAD))
      && roadDist((a + c) / 2, d + 16).d <= VILLAGE_DOOR_MAX;   // az ajtó utca mellett van
    const houseOk = (H) => !out.some((o) => (Math.abs(o.x - H.x) < (o.w + H.w) / 2 + HOUSE_GAP && Math.abs(o.y - H.y) < (o.h + H.h) / 2 + HOUSE_GAP)
      || coversDoor(o, H) || coversDoor(H, o));
    [N.y - plan.main, N.y + plan.south - C.TOWN_STREET_W / 2].forEach((edge, row) => {   // a sorok: a főutca, majd a déli utca északi széle
      const front = edge - VILLAGE_FRONT_GAP, ix = rx * 64 + row * 8, iy = ry * 4096;
      for (let x = Math.ceil(N.x - r), j = 1; x + L <= N.x + r;) {
        const rnd = (salt) => rand01(ix, iy + j, salt);
        const w0 = L + Math.floor(rnd(2) * 30), h0 = L + Math.floor(rnd(3) * 30);
        const size = [[w0, h0], [L, h0], [w0, L], [L, L]].find(([w, h]) => lotOk(x, front - h, x + w, front));
        if (!size) { x += 1; continue; }
        const [w, h] = size, seed = hash32(ix, iy + j), H = makeHouse(x + w / 2, front - h / 2, w, h, seed, rx, ry, row && villageType(seed) === 'tanya' ? 'lakohaz' : villageType(seed));   // a déli sor mögött nincs hely udvarnak
        if (!houseOk(H)) H.height = H.type === 'lakohaz' ? HOUSE_H_MIN : SPECIAL_H_MIN;   // takarásnál a legkisebb magasság
        if (houseOk(H)) out.push(H);
        x += w + C.LOT_GAP_MIN + Math.floor(rnd(4) * 20);
        j++;
      }
    });
    return out;
  }
  const townHouses0 = lru(160, buildTownHouses);

  // 1,5. kör: településenkénti kiosztás – minden városban legalább min(3, házszám) speciális ház, a típusok szórva.
  // A hiányzó speciálisokat a központhoz legközelebbi lakóházakból sorsoljuk át (a seed, méret és ajtó marad; a típus és a típusfüggő
  // wall/roofType/height változik). Az átsorsolás ELŐTT dől el a takarás: egy jelölt csak akkor kap felépítményeket, ha a város
  // többi házával és a szomszéd városok (még át nem sorsolt) házaival mindkét irányban takarásmentes – a magasabb (70+) magasság
  // sért, a legkisebbet (70) próbáljuk, ha az is, a jelölt kimarad. Determinisztikus: a sorrend (központtól való távolság, seed) rögzített.
  const SPECIAL_TYPES = HOUSE_TYPES.filter((t) => t !== 'lakohaz' && t !== 'tanya' && t !== 'szalon' && t !== 'allatkert' && t !== 'uzlet' && t !== 'istallo');   // a városi speciálisok (a szalont és az állatkertet külön osztjuk ki)
  const MIN_SPECIAL = 3;
  // --- ipari negyed: a város gyárai csoportosan, a csomóponttól nyugatra ('w') vagy keletre ('e') állnak; az oldal a régió hash-éből jön ---
  const industrialSide = (rx, ry) => (rand01(rx, ry, 8) < 0.5 ? 'w' : 'e');
  const FACTORY_SHARE = 0.3, FACTORY_ON_SIDE = 0.6;      // a házak ennyi része gyár (5 → 2, 7 → 2; ADR-0048: így több hely jut étteremnek); a gyárak legalább ekkora része az ipari oldalon
  // A kiosztás négy lépése, mind a `swap(i, type)`-on át (az ellenőrzi a takarást, sikertelen cserénél a ház marad):
  // 1) gyárak az ipari oldalon (ha nem fér, részben a túloldalon), 2) a túloldali fölös gyár más típust kap, 3) legalább 2 különböző egyéb speciális, 4) marad lakóház.
  function industrialize(out, swap, N, side) {
    const n = out.length, need = Math.round(n * FACTORY_SHARE);
    const on = (h) => (h.x < N.x ? 'w' : 'e') === side, plant = (h) => h.type === 'gyar', other = (h) => !plant(h) && h.type !== 'lakohaz';
    const count = (f) => out.reduce((k, h) => k + (f(h) ? 1 : 0), 0), ofType = (t) => count((h) => h.type === t);
    const kinds = () => new Set(out.filter(other).map((h) => h.type));
    const dist = (h) => Math.hypot(h.x - N.x, h.y - N.y);
    const sideOk = () => count((h) => plant(h) && on(h)) >= FACTORY_ON_SIDE * count(plant);
    const missing = (h) => {                             // a még hiányzó egyéb típusok, a seedből választott sorrendben
      const used = kinds(), pool = SPECIAL_TYPES.filter((t) => t !== 'gyar' && !used.has(t)), k = pool.length ? h.seed % pool.length : 0;
      return pool.slice(k).concat(pool.slice(0, k));
    };
    // az első sikeres csere: a jelöltek a rank szerint (−1: nem jelölt), azon belül a központtól mért távolság és a seed szerint
    const change = (rank, types) => {
      const order = out.map((h, i) => ({ i, h, k: rank(h) })).filter((e) => e.k >= 0).sort((a, b) => a.k - b.k || dist(a.h) - dist(b.h) || a.h.seed - b.h.seed);
      return order.some((e) => types(e.h).some((t) => swap(e.i, t)));
    };
    // mennyire nélkülözhető a ház: fölös lakóház (0), ismétlődő egyéb (1), az utolsó lakóház / egyedi egyéb (2)
    const spare = (h) => (h.type === 'lakohaz' ? (ofType('lakohaz') > 1 ? 0 : 2) : ofType(h.type) > 1 ? 1 : 2);
    while (count((h) => plant(h) && on(h)) < need && change((h) => (on(h) && !plant(h) ? spare(h) : -1), () => ['gyar']));
    // ha a takarás miatt az ipari oldalon nem fér el mind, a maradék a túloldalra kerül, amíg az arány engedi
    while (count(plant) < need && count((h) => plant(h) && on(h)) >= FACTORY_ON_SIDE * (count(plant) + 1) && change((h) => (!on(h) && !plant(h) ? spare(h) : -1), () => ['gyar']));
    while (!sideOk() && change((h) => (plant(h) && !on(h) ? 0 : -1), (h) => missing(h).concat('lakohaz')));
    while (kinds().size < Math.min(2, n - need) && change((h) => (plant(h) ? (!on(h) && count(plant) > need ? 0 : -1) : spare(h) < 2 ? spare(h) : -1), missing));
    if (n > MIN_SPECIAL && !ofType('lakohaz')) change((h) => (!other(h) ? -1 : ofType(h.type) > 1 ? 0 : kinds().size > (n > 5 ? 2 : 1) ? 1 : -1), () => ['lakohaz']);
  }
  const STABLE_MARGINS = [0, 40, 80, 100], STABLE_LOTS = [[96, 110], [84, 96], [80, 80]], STABLE_DOOR_MAX = 130, ROW_DOOR_MAX = 170;   // 100 = TOWN_PAD: azon túl már a vasút és a táj jön
  function buildTownHouses1(rx, ry) {
    const raw = townHouses0(rx, ry);
    if (!raw.length) return raw;
    const g = regionAt(rx, ry), N = g.node;
    const near = (o, h) => Math.abs(o.x - h.x) < 900 && Math.abs(o.y - h.y) < 900;
    const others = [];
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) if (dx || dy) for (const h of townHouses0(rx + dx, ry + dy)) others.push(h);
    const out = raw.slice();
    const fits = (H, skip) => !out.some((o) => o !== skip && near(o, H) && (coversDoor(o, H) || coversDoor(H, o)))
      && !others.some((o) => near(o, H) && (coversDoor(o, H) || coversDoor(H, o)));
    const swap = (i, type) => {   // az i. ház típusának cseréje; igaz, ha sikerült (különben a ház marad)
      const o = out[i];
      for (const hh of [null, type === 'lakohaz' ? HOUSE_H_MIN : SPECIAL_H_MIN]) {   // először a seedből adódó magasság, aztán a legkisebb
        const H = makeHouse(o.x, o.y, o.w, o.h, o.seed, rx, ry, type);
        if (hh !== null) H.height = hh;
        if (fits(H, o)) { out[i] = H; return true; }
      }
      return false;
    };
    // ÚJ ház a település szabad helyére (ADR-0048: étterem minden második településen): a központhoz legközelebbi érvényes telek – a korongon belül,
    // nem lóg útba, nem fedi a szomszédot / ajtót, az ajtaja az út közelében van. null, ha nem fér.
    // MARGINS: ennyivel lóghat túl a ház a korongon (a TOWN_PAD sávjában); a kisebb nyer. signs: elsősorban olyan telek, ahol a cégtáblája nem fedi a szomszédét.
    const signOf = (h) => proj(h.x, h.y + h.h / 2, h.height);   // a cégtábla képernyő-helye: ~110 × 22 px
    const signClear = (H) => { const p = signOf(H); return !out.some((o) => { if ((o.type === 'lakohaz' && !o.home) || o.seed === H.seed) return false; const q = signOf(o); return Math.abs(p.x - q.x) < 125 && Math.abs(p.y - q.y) < 26; }); };
    const addHouse = (type, margins = [0], signs = false, sizes = [[96, 110], [84, 96]], tried = -Infinity, doorMax = type === 'istallo' ? STABLE_DOOR_MAX : VILLAGE_DOOR_MAX) => {   // doorMax: ennyire lehet az ajtó az úttól; tried: eddig a túllógásig már hiába kerestünk, azokat nem nézi újra
      const r0 = g.town.r, r = r0 + margins[margins.length - 1], roads = roadsNear(N.x, N.y, r + 200), sd = hash32(rx * 131 + 7 + out.length * 977, ry * 137 + 11), cand = [], best = [];
      for (let gx = -r; gx <= r; gx += 20) for (let gy = -r; gy <= r; gy += 20) { const d = Math.hypot(gx, gy); if (d <= r) cand.push({ x: N.x + gx, y: N.y + gy, d }); }
      cand.sort((a, b) => a.d - b.d || a.x - b.x || a.y - b.y);
      for (const c of cand) for (const [w, h] of sizes) {
        const x0 = c.x - w / 2, x1 = c.x + w / 2, y0 = c.y - h / 2, y1 = c.y + h / 2;
        const far = Math.max(...[[x0, y0], [x1, y0], [x0, y1], [x1, y1]].map(([px, py]) => Math.hypot(px - N.x, py - N.y))), m = margins.findIndex((ex) => far <= r0 + ex);
        if (m < 0 || far <= r0 + tried || (best[m] && (!signs || best[margins.length + m]))) continue;   // kilóg, vagy ilyen telek már van
        if (out.some((o) => Math.abs(o.x - c.x) < (o.w + w) / 2 + HOUSE_GAP && Math.abs(o.y - c.y) < (o.h + h) / 2 + HOUSE_GAP)) continue;
        if (out.some((o) => { if (o.type !== 'tanya') return false; const Y = yardRect(o, o.x < N.x ? -1 : 1); return x1 + 8 > Y.x0 && x0 - 8 < Y.x1 && y1 + 8 > Y.y0 && y0 - 8 < Y.y1; })) continue;   // a tanya udvarába nem épül ház
        if (roads.some((rd) => rectHitsRoad(rd, x0, y0, x1, y1, LOT_ROAD_PAD))) continue;
        const H = makeHouse(c.x, c.y, w, h, sd, rx, ry, type), rd = roadDist(H.door.x, H.door.y);
        if (!rd.road || rd.d > doorMax || rd.d - rd.road.w / 2 < 4) continue;
        const full = H.height;
        for (const hh of [full, SPECIAL_H_MIN]) {
          H.height = hh; if (!fits(H, null)) continue;
          const k = !signs || signClear(H) ? m : margins.length + m;   // sorrend: jó tábla (kisebb túllógás előbb), aztán a többi
          if (k === 0) { out.push(H); return true; }
          if (!best[k]) best[k] = { ...H };
        }
      }
      const H = best.find(Boolean); if (H) out.push(H); return !!H;
    };
    // falu: új ház a sorok üres szakaszán (a kisebb telekkel, a korong peremén túl is); az ajtó a sor utcája felé néz
    const addVillageHouse = (type) => {
      const r = g.town.r, roads = roadsNear(N.x, N.y, r + 200), plan = villagePlan(rx, ry), L = VILLAGE_LOT, sd = hash32(rx * 131 + 7 + out.length * 977, ry * 137 + 11);
      const fronts = [N.y - plan.main - VILLAGE_FRONT_GAP, N.y + plan.south - C.TOWN_STREET_W / 2 - VILLAGE_FRONT_GAP];
      const cand = []; for (const f of fronts) for (let x = N.x - r; x + L <= N.x + r; x += 4) cand.push({ x, f });
      cand.sort((a, b) => Math.abs(a.x + L / 2 - N.x) - Math.abs(b.x + L / 2 - N.x) || a.f - b.f);
      for (const c of cand) {
        const H = makeHouse(c.x + L / 2, c.f - L / 2, L, L, sd, rx, ry, type), x0 = c.x, x1 = c.x + L, y0 = c.f - L, y1 = c.f;
        if (![[x0, y0], [x1, y0], [x0, y1], [x1, y1]].every(([px, py]) => Math.hypot(px - N.x, py - N.y) <= r)) continue;
        if (roads.some((rd) => rectHitsRoad(rd, x0, y0, x1, y1, LOT_ROAD_PAD))) continue;
        if (out.some((o) => Math.abs(o.x - H.x) < (o.w + L) / 2 + HOUSE_GAP && Math.abs(o.y - H.y) < (o.h + L) / 2 + HOUSE_GAP)) continue;
        const rd = roadDist(H.door.x, H.door.y);
        if (!rd.road || rd.d > VILLAGE_DOOR_MAX) continue;
        for (const hh of [null, SPECIAL_H_MIN]) { if (hh !== null) H.height = hh; if (fits(H, null)) { out.push(H); return true; } }
      }
      return false;
    };
    // minden település legvégén (ADR-0063), új házként, így a meglévő házak (és a hozzájuk kötött mentések) nem változnak: istálló + a saját otthon.
    // Az otthon a legkésőbb épült olyan lakóház, ahol a táblája elfér (`home: true`); ahol nincs lakóház (a legtöbb falu), új épül. Az istálló lépésenként kijjebb keres telket (STABLE_MARGINS).
    const finish = () => {
      if (!out.some((h) => h.type === 'lakohaz') && !addVillageHouse('lakohaz')) addHouse('lakohaz', [0, 40, 80], false, STABLE_LOTS);
      const L = out.map((h, i) => i).filter((i) => out[i].type === 'lakohaz').reverse(), own = L.find((i) => signClear(out[i])) ?? L[0];   // olyan ház, ahol az OTTHON tábla nem takar másikat
      if (own !== undefined) out[own] = { ...out[own], home: true };
      STABLE_MARGINS.some((m, i) => addHouse('istallo', [m], true, STABLE_LOTS, i ? STABLE_MARGINS[i - 1] : -Infinity));
      // BOLTSOR a faluban is (ADR-0068): a legutolsó ház, hogy az istálló és az otthon se változzon; ahol az út mellett nincs hely, kicsit távolabb az úttól
      if (g.town.kind === 'falu') [STABLE_DOOR_MAX, ROW_DOOR_MAX].some((d) => STABLE_MARGINS.some((m, i) => addHouse('uzlet', [m], true, STABLE_LOTS, i ? STABLE_MARGINS[i - 1] : -Infinity, d)));
      return out;
    };
    if (g.town.kind === 'falu') {   // falu: a tanyák az északi sorban (ott van hely az udvarnak), a bolt lehetőleg délen; a többi lakóház
      const north = (h) => h.y < N.y, count = (t) => out.reduce((n, h) => n + (h.type === t ? 1 : 0), 0);
      const dist = (h) => Math.hypot(h.x - N.x, h.y - N.y), by = (a, b) => dist(out[a]) - dist(out[b]) || out[a].seed - out[b].seed;
      const idx = out.map((h, i) => i);
      for (const i of idx.filter((i) => !north(out[i]) && out[i].type === 'tanya')) swap(i, 'lakohaz');   // a déli tanya lakóház lesz
      // 1. tanyák: előbb az északi lakóházak, aztán az északi boltok (a bolt úgyis délre kerül)
      const rank = (i) => (out[i].type === 'lakohaz' ? 0 : out[i].type === 'bolt' ? 1 : 2);
      for (const i of idx.filter((i) => north(out[i]) && out[i].type !== 'tanya').sort((a, b) => rank(a) - rank(b) || by(a, b))) {
        if (count('tanya') >= 2) break;
        swap(i, 'tanya');
      }
      for (const i of idx.filter((i) => out[i].type === 'tanya').sort((a, b) => by(b, a))) if (count('tanya') > 2) swap(i, 'lakohaz');   // a nagyobb faluban is pontosan 2 tanya (a fölös lakóház lesz)
      // 2. bolt: legalább egy; a déli lakóházak elsőbbséggel (a tanya ne vesszen el)
      if (!count('bolt') && out.length > count('tanya')) {
        const order = idx.filter((i) => out[i].type === 'lakohaz').sort((a, b) => (north(out[a]) - north(out[b])) || by(a, b));
        order.some((i) => swap(i, 'bolt'));
      }
      if (rand01(rx, ry, 48) < 0.5) {   // ADR-0048: a falvak felében étterem is áll (a déli sor egy lakóháza helyén; nincs lakóház → új ház)
        const south = idx.filter((i) => out[i].type === 'lakohaz' && !north(out[i])).sort(by);
        if (!south.some((i) => swap(i, 'etterem'))) addVillageHouse('etterem');
      }
      return finish();
    }
    const want = Math.min(MIN_SPECIAL, out.length);
    const typesOf = () => { const t = new Set(); for (const h of out) if (h.type !== 'lakohaz') t.add(h.type); return t; };
    const specials = () => out.reduce((n, h) => n + (h.type !== 'lakohaz' ? 1 : 0), 0);
    if (specials() < want) {
      const order = out.map((h, i) => i).filter((i) => out[i].type === 'lakohaz')
        .sort((a, b) => (Math.hypot(out[a].x - N.x, out[a].y - N.y) - Math.hypot(out[b].x - N.x, out[b].y - N.y)) || (out[a].seed - out[b].seed));
      for (const i of order) {
        if (specials() >= want) break;
        const used = typesOf(), pool = SPECIAL_TYPES.filter((t) => !used.has(t));
        const list = pool.length ? pool : SPECIAL_TYPES, k = out[i].seed % list.length;
        for (let j = 0; j < list.length; j++) if (swap(i, list[(k + j) % list.length])) break;   // a seedből választott típus, ha nem fér, a következő
      }
    }
    industrialize(out, swap, N, industrialSide(rx, ry));
    // járműszalon (ADR-0032): városonként egy. Jelöltek, sorrendben: fölös lakóház, ismétlődő (nem gyár) speciális, végül az egyedi iroda / étterem
    // (a bolt, iskola, gyár és az utolsó lakóház marad). A központhoz legközelebbi jelölt kapja; a speciális típusok száma nem csökken.
    // állatkert (ADR-0045): ugyanígy, a maradék jelöltekből (ahol nincs szabad jelölt, ott nincs: a gyárak, a lakóház és az egyedi speciálisok előnyben)
    for (const extra of ['szalon', 'etterem', 'allatkert']) {
      if (out.some((h) => h.type === extra)) continue;
      const cnt = (t) => out.reduce((n, h) => n + (h.type === t ? 1 : 0), 0);
      const dist = (h) => Math.hypot(h.x - N.x, h.y - N.y);
      const rank = (h) => (h.type === 'gyar' ? (cnt('gyar') > Math.round(out.length * FACTORY_SHARE) ? 3 : -1) : cnt(h.type) > 1 ? (h.type === 'lakohaz' ? 0 : 1) : h.type === 'iroda' ? 2 : h.type === 'etterem' && extra === 'szalon' ? 4 : -1);   // az étterem (ADR-0048) már nem jelölt: nem veszi el a szalon / állatkert
      const order = out.map((h, i) => i).filter((i) => rank(out[i]) >= 0).sort((a, b) => rank(out[a]) - rank(out[b]) || dist(out[a]) - dist(out[b]) || out[a].seed - out[b].seed);
      order.some((i) => swap(i, extra));
    }
    if (!out.some((h) => h.type === 'etterem')) addHouse('etterem');   // ADR-0048: minden városnak van étterme (új ház, ha nem volt kit átalakítani)
    // a város nő: egy új lakóház és egy új, a városban még hiányzó (vagy a seedből választott) speciális ház, ahol van hely
    addHouse('lakohaz');
    { const have = new Set(out.map((h) => h.type)), pool = ['iskola', 'iroda', 'bolt'], miss = pool.filter((t) => !have.has(t)), list = miss.length ? miss : pool; addHouse(list[hash32(rx * 17 + 3, ry * 19 + 5) % list.length]); }
    addHouse('uzlet', [0, 40, 80], true);   // BOLTSOR (ADR-0061): utolsóként, új háznak, így a meglévő házak (és a hozzájuk kötött mentések) nem változnak
    return finish();
  }
  const townHouses1 = lru(160, buildTownHouses1);

  // 2. kör: a szomszéd (±1 régió) városok 1. körös házaival is egyeztet – a saját ház alacsonyabb lesz, vagy a telek üres,
  // ha egy szomszéd ajtaját takarná. (A szomszéd a saját köréből ugyanezt teszi; a kisebb/hiányzó ház csak csökkenti a takarást.)
  function buildFinalHouses(rx, ry) {
    const own = townHouses1(rx, ry);
    if (!own.length) return own;
    const others = [];
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) if (dx || dy) for (const h of townHouses1(rx + dx, ry + dy)) others.push(h);
    if (!others.length) return own;
    const near = (o, h) => Math.abs(o.x - h.x) < 900 && Math.abs(o.y - h.y) < 900;
    const bad = (o) => others.some((h) => near(o, h) && coversDoor(o, h));
    const out = [];
    for (const o of own) {
      if (!bad(o)) { out.push(o); continue; }
      const minH = o.type === 'lakohaz' ? HOUSE_H_MIN : SPECIAL_H_MIN;
      const low = Object.assign({}, o, { door: { x: o.door.x, y: o.door.y }, town: { rx, ry }, height: minH });
      if (!bad(low)) out.push(low);
    }
    return out;
  }
  const townHouses = lru(160, buildFinalHouses);

  // a (cx, cy) körüli r „sugarú” négyzetbe belógó összes ház (a megosztott, gyorsítótárazott objektumok – ne módosítsd őket)
  function housesIn(cx, cy, r) {
    const R = C.REGION, out = [];
    const x0 = Math.floor((cx - r) / R) - 1, x1 = Math.floor((cx + r) / R) + 1;
    const y0 = Math.floor((cy - r) / R) - 1, y1 = Math.floor((cy + r) / R) + 1;
    for (let rx = x0; rx <= x1; rx++) for (let ry = y0; ry <= y1; ry++) {
      if (!regionAt(rx, ry).town) continue;
      for (const h of townHouses(rx, ry)) if (Math.abs(h.x - cx) <= r + h.w / 2 && Math.abs(h.y - cy) <= r + h.h / 2) out.push(h);
    }
    return out;
  }

  // --- tanyaudvar: a falu északi sorában álló tanya-ház mögötti, kerítéses udvar (ADR-0030) ---
  // Az udvar a ház hátsó fala mögött (északra) áll, a ház szélességénél YARD_PAD-dal szélesebben, YARD_D mélyen. Elöl (a ház felől) 2×3 ágyás,
  // mögötte a karám (3 állat: 2 tyúk, 1 tehén) és a takarmányláda; a kapu a kereszt-utcától távolabbi oldalon van (ott szabad a hely).
  // Érvényes, ha az udvar a szigeten van (part-ráhagyással), nem lóg útra, tóra/hegyre, házra, másik udvarra; különben null.
  const YARD_PAD = 10, YARD_D = 190, YARD_BACK = 6, YARD_GATE = 50, YARD_ROAD_PAD = 0, YARD_COAST = 70;
  const yardRect = (h, out) => ({ x0: h.x - h.w / 2 - (out < 0 ? YARD_PAD : 0), x1: h.x + h.w / 2 + (out > 0 ? YARD_PAD : 0), y1: h.y - h.h / 2 - YARD_BACK, y0: h.y - h.h / 2 - YARD_BACK - YARD_D });
  const yards = new WeakMap();
  function buildYard(h) {
    if (h.type !== 'tanya') return null;
    const g = regionAt(h.town.rx, h.town.ry);
    if (!g.town || h.y >= g.node.y) return null;                       // csak az északi sor
    const out = (h.x < g.node.x ? -1 : 1), R = yardRect(h, out), W = R.x1 - R.x0;   // out: a kereszt-utcától távolabbi oldal
    if (![[R.x0, R.y0], [R.x1, R.y0], [R.x0, R.y1], [R.x1, R.y1]].every(([x, y]) => inIsland(x, y, YARD_COAST))) return null;
    if (roadsNear((R.x0 + R.x1) / 2, (R.y0 + R.y1) / 2, 400).some((rd) => rectHitsRoad(rd, R.x0, R.y0, R.x1, R.y1, YARD_ROAD_PAD))) return null;
    const cx = (R.x0 + R.x1) / 2, cy = (R.y0 + R.y1) / 2;
    if (circlesIn(cx, cy, 500).some((c) => Math.hypot(Math.max(Math.abs(cx - c.x) - W / 2, 0), Math.max(Math.abs(cy - c.y) - YARD_D / 2, 0)) < c.r + 12)) return null;
    for (const o of housesIn(cx, cy, 400)) {
      if (o === h) continue;
      if (o.x + o.w / 2 + 6 > R.x0 && o.x - o.w / 2 - 6 < R.x1 && o.y + o.h / 2 + 6 > R.y0 && o.y - o.h / 2 - 6 < R.y1) return null;
      if (o.type === 'tanya' && o.seed !== h.seed) {                   // másik udvarral nem fedhet át
        const Q = yardRect(o, o.x < g.node.x ? -1 : 1);
        if (Q.x0 - 6 < R.x1 && Q.x1 + 6 > R.x0 && Q.y0 - 6 < R.y1 && Q.y1 + 6 > R.y0) return null;
      }
    }
    const gx = out < 0 ? R.x0 : R.x1, gy = R.y1 - 60;   // a kapu a kereszt-utcától távolabbi oldalon
    const seg = (x1, y1, x2, y2) => Object.freeze({ x1, y1, x2, y2 });
    const fence = [seg(R.x0, R.y0, R.x1, R.y0), seg(R.x0, R.y1, R.x1, R.y1),
      seg(out < 0 ? R.x1 : R.x0, R.y0, out < 0 ? R.x1 : R.x0, R.y1),                                   // a kapu nélküli oldal
      seg(gx, R.y0, gx, gy - YARD_GATE / 2), seg(gx, gy + YARD_GATE / 2, gx, R.y1)];                    // a kapus oldal két fele
    const pw = (W - 3 * 8) / 2, ph = 30, plots = [];
    for (let r = 0; r < 3; r++) for (let c = 0; c < 2; c++) plots.push(Object.freeze({ x: R.x0 + 8 + pw / 2 + c * (pw + 8), y: R.y1 - 12 - ph / 2 - r * (ph + 6), w: pw, h: ph }));
    const penY1 = R.y1 - 12 - 3 * ph - 2 * 6 - 8;                                                        // a karám déli széle
    const pen = Object.freeze({ x: cx, y: (R.y0 + 8 + penY1) / 2, w: W - 16, h: penY1 - R.y0 - 8 });
    const feed = Object.freeze({ x: out < 0 ? R.x1 - 18 : R.x0 + 18, y: penY1 - 14, w: 24, h: 18 });
    return Object.freeze({ x0: R.x0, y0: R.y0, x1: R.x1, y1: R.y1, out, plots: Object.freeze(plots), pen, feed,
      gate: Object.freeze({ x: gx, y: gy, w: YARD_GATE }), fence: Object.freeze(fence) });
  }
  function farmyardOf(h) {   // a tanya-ház udvara (megosztott, befagyasztott) vagy null
    if (!h || h.type !== 'tanya') return null;
    if (!yards.has(h)) yards.set(h, buildYard(h));
    return yards.get(h);
  }

  // --- táj: tó, hegy, erdő, mező (csak nem-város régióban) ---
  // Régiónként egy jelölt folt: a középpontja a saját régióban, legfeljebb C.PATCH_TRIES próbálkozás a hash-ből. Egy rész
  // (kör vagy téglalap a fél átlójával) akkor érvényes, ha minden út folyosójától és minden városkorongtól (+C.TOWN_PAD)
  // ≥ a sugara + C.PATCH_PAD távol van. Ha a régió típusa nem fér el, mező-jelöltet próbálunk; ha az sem, nincs jelölt.
  // A végleges folt a ±1 szomszéd jelöltjeivel dönt (rang: to > hegy > erdo > mezo; azonos rangnál a kisebb (rx,ry) marad):
  // ha egy szomszéd jelöltje felülírná, a folt elmarad, a régió mező lesz (folt nélkül). Nincs körkörös függés.
  const RANK = { to: 4, hegy: 3, erdo: 2, mezo: 1 };
  const minRoadClear = (x, y, reach, near = roadsNear) => {   // a legkisebb (középvonal-távolság − fél szélesség) a reach-en belüli utakra
    let m = Infinity;
    for (const road of near(x, y, reach)) {
      const bx = boxOf(road), hw = road.w / 2;
      if (Math.hypot(Math.max(bx.a - x, 0, x - bx.c), Math.max(bx.b - y, 0, y - bx.d)) - hw >= m) continue;
      const pts = road.pts;
      for (let i = 1; i < pts.length; i++) {
        const ax = pts[i - 1].x, ay = pts[i - 1].y, vx = pts[i].x - ax, vy = pts[i].y - ay, l2 = vx * vx + vy * vy;
        const t = l2 ? Math.max(0, Math.min(1, ((x - ax) * vx + (y - ay) * vy) / l2)) : 0;
        const d = Math.hypot(x - ax - vx * t, y - ay - vy * t) - hw;
        if (d < m) m = d;
      }
    }
    return m;
  };
  const minTownClear = (x, y) => {   // a legkisebb távolság a városkorongok (+TOWN_PAD) szélétől (±1 régió)
    const g = regionOf(x, y); let m = Infinity;
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      const reg = regionAt(g.rx + dx, g.ry + dy);
      if (reg.town) m = Math.min(m, Math.hypot(x - reg.node.x, y - reg.node.y) - reg.town.r - C.TOWN_PAD);
    }
    return m;
  };
  // a (x,y) középpontú, r sugarú rész szabad-e (út, város + ráhagyás)
  const partFits = (x, y, r) => minTownClear(x, y) >= r + C.PATCH_PAD && minRoadClear(x, y, r + C.PATCH_PAD) >= r + C.PATCH_PAD;
  const blobsOf = (p) => [...p.lakes, ...p.peaks, ...p.woods, ...p.fields.map((f) => ({ x: f.x, y: f.y, r: Math.hypot(f.w, f.h) / 2 }))];
  const emptyPatch = (rx, ry, type) => ({ rx, ry, type, lakes: [], peaks: [], woods: [], fields: [] });

  function placeShape(type, rx, ry, k) {   // a k-adik próbálkozás alakja (érvényességi vizsgálat nélkül)
    const R = C.REGION, s = 200 + k * 20 + (type === 'mezo' ? 300 : 0);
    const rnd = (i) => rand01(rx, ry, s + i);
    const cx = (rx + rnd(0)) * R, cy = (ry + rnd(1)) * R, P = emptyPatch(rx, ry, type);
    if (type === 'to') {
      const n = C.LAKE_CIRCLES_MIN + Math.floor(rnd(2) * (C.LAKE_CIRCLES_MAX - C.LAKE_CIRCLES_MIN + 1));
      const r0 = C.LAKE_R_MIN + rnd(3) * (C.LAKE_R_MAX - C.LAKE_R_MIN);
      P.lakes.push({ x: cx, y: cy, r: r0 });
      for (let i = 1; i < n; i++) {   // a többi kör az elsőbe ér; a folt legfeljebb PATCH_MAX_R sugarú
        const ri = C.LAKE_R_MIN + rnd(4 + i * 3) * (C.LAKE_R_MAX - C.LAKE_R_MIN), a = rnd(5 + i * 3) * Math.PI * 2;
        const off = Math.min((0.4 + 0.3 * rnd(6 + i * 3)) * (r0 + ri), C.PATCH_MAX_R - ri);
        P.lakes.push({ x: cx + Math.cos(a) * off, y: cy + Math.sin(a) * off, r: ri });
      }
    } else if (type === 'hegy') {
      const n = C.PEAKS_MIN + Math.floor(rnd(2) * (C.PEAKS_MAX - C.PEAKS_MIN + 1));
      for (let i = 0; i < n; i++) {   // a csúcsok teljes alapterülete a PEAK_AREA sugarú körzetben
        const r = C.PEAK_R_MIN + rnd(3 + i * 4) * (C.PEAK_R_MAX - C.PEAK_R_MIN), a = rnd(4 + i * 4) * Math.PI * 2;
        const off = i === 0 ? 0 : rnd(5 + i * 4) * (C.PEAK_AREA - r);
        P.peaks.push({ x: cx + Math.cos(a) * off, y: cy + Math.sin(a) * off, r, h: Math.round(C.PEAK_H_MIN + rnd(6 + i * 4) * (C.PEAK_H_MAX - C.PEAK_H_MIN)) });
      }
    } else if (type === 'erdo') {
      // a sugár a hash-ből, de legfeljebb akkora, amekkora a helyen elfér (ha az ≥ WOOD_R_MIN)
      const room = Math.min(minTownClear(cx, cy), minRoadClear(cx, cy, C.WOOD_R_MAX + C.PATCH_PAD)) - C.PATCH_PAD - 1;
      P.woods.push({ x: cx, y: cy, r: Math.max(C.WOOD_R_MIN, Math.min(C.WOOD_R_MIN + rnd(2) * (C.WOOD_R_MAX - C.WOOD_R_MIN), Math.floor(room))) });
    } else {   // mező: 2–4 tengelyirányú téglalap; a nem férő téglalap kimarad
      const n = C.FIELDS_MIN + Math.floor(rnd(2) * (C.FIELDS_MAX - C.FIELDS_MIN + 1));
      for (let i = 0; i < n; i++) {
        const w = Math.round(C.FIELD_MIN + rnd(3 + i * 4) * (C.FIELD_MAX - C.FIELD_MIN)), h = Math.round(C.FIELD_MIN + rnd(4 + i * 4) * (C.FIELD_MAX - C.FIELD_MIN));
        const half = Math.hypot(w, h) / 2, a = rnd(5 + i * 4) * Math.PI * 2;
        const off = i === 0 ? 0 : rnd(6 + i * 4) * Math.min(0.6 * C.PATCH_MAX_R, C.PATCH_MAX_R - half);
        const f = { x: Math.round(cx + Math.cos(a) * off), y: Math.round(cy + Math.sin(a) * off), w, h };
        if (partFits(f.x, f.y, half)) P.fields.push(f);
      }
    }
    return P;
  }
  // --- a sziget tava: a véges szigeten legalább egy tónak lennie kell, különben a csónak elérhetetlen (ADR-0022) ---
  // Egy szigeti nem-város régió mindenképp tavat kap: előbb a kezdő várostól legalább 2 régióra lévők, azok közül a szándékoltan
  // tavasak, majd a hash szerint. Az első hely nyer, ahol az egész tó elfér az utak és városok között, és körbejárható szárazföld
  // (ISLE_LAKE_PAD) marad a part és a tenger között. Csak a régiókból és az utakból számol, így nincs körkörös függés.
  const ISLE_LAKE_PAD = 150, ISLE_LAKE_TRIES = 200;
  let isleLake;                                          // a kész folt, null: sehol sem fér el, undefined: még nem számoltuk
  function forcedLake() {
    if (isleLake !== undefined) return isleLake;
    const list = [], lo = C.ISLAND_MIN * C.REGION + ISLE_LAKE_PAD, hi = (C.ISLAND_MAX + 1) * C.REGION - ISLE_LAKE_PAD;
    for (let rx = C.ISLAND_MIN; rx <= C.ISLAND_MAX; rx++) for (let ry = C.ISLAND_MIN; ry <= C.ISLAND_MAX; ry++) {
      const reg = regionAt(rx, ry);
      if (!reg.town) list.push({ rx, ry, k: (Math.max(Math.abs(rx), Math.abs(ry)) >= 2 ? 0 : 2) + (reg.type === 'to' ? 0 : 1) + rand01(rx, ry, 9) });
    }
    list.sort((a, b) => a.k - b.k);
    for (const { rx, ry } of list) for (let k = 0; k < ISLE_LAKE_TRIES; k++) {
      const P = placeShape('to', rx, ry, k);
      if (P.lakes.every((c) => c.x - c.r >= lo && c.x + c.r <= hi && c.y - c.r >= lo && c.y + c.r <= hi && partFits(c.x, c.y, c.r))) return (isleLake = P);
    }
    return (isleLake = null);
  }
  function buildCandidate(rx, ry) {
    const reg = regionAt(rx, ry);
    if (reg.town) return null;
    if (rx >= C.ISLAND_MIN && rx <= C.ISLAND_MAX && ry >= C.ISLAND_MIN && ry <= C.ISLAND_MAX) {
      const L = forcedLake();
      if (L && L.rx === rx && L.ry === ry) return L;
    }
    const tries = (type) => {
      for (let k = 0; k < C.PATCH_TRIES; k++) {
        const P = placeShape(type, rx, ry, k);
        if (type === 'mezo') { if (P.fields.length >= C.FIELDS_MIN) return P; continue; }
        if (blobsOf(P).every((b) => partFits(b.x, b.y, b.r))) return P;
      }
      return null;
    };
    return tries(reg.type) || (reg.type !== 'mezo' ? tries('mezo') : null);
  }
  const candidateOf = lru(256, buildCandidate);
  const beats = (p, q) => RANK[p.type] > RANK[q.type] || (RANK[p.type] === RANK[q.type] && (p.rx < q.rx || (p.rx === q.rx && p.ry < q.ry)));
  const overlaps = (p, q) => { const B = blobsOf(q); return blobsOf(p).some((a) => B.some((b) => Math.hypot(a.x - b.x, a.y - b.y) < a.r + b.r + C.PATCH_GAP)); };
  function buildTerrain(rx, ry) {   // a végleges folt (a megosztott objektum – ne módosítsd)
    const reg = regionAt(rx, ry);
    if (reg.town) return emptyPatch(rx, ry, 'varos');
    const J = candidateOf(rx, ry);
    if (!J) return emptyPatch(rx, ry, 'mezo');
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      if (!dx && !dy) continue;
      const U = candidateOf(rx + dx, ry + dy);
      if (U && beats(U, J) && overlaps(U, J)) return emptyPatch(rx, ry, 'mezo');
    }
    return J;
  }
  const terrainOf = lru(256, buildTerrain);

  // a régiók, amelyek foltja (≤ PATCH_MAX_R) belóghat a (cx,cy) körüli r sugarú négyzetbe
  function eachPatchRegion(cx, cy, r, fn) {
    const R = C.REGION, m = r + C.PATCH_MAX_R;
    const x0 = Math.floor((cx - m) / R), x1 = Math.floor((cx + m) / R), y0 = Math.floor((cy - m) / R), y1 = Math.floor((cy + m) / R);
    for (let rx = x0; rx <= x1; rx++) for (let ry = y0; ry <= y1; ry++) fn(rx, ry);
  }
  function terrainIn(cx, cy, r) {   // a (cx,cy) körüli r sugarú körbe belógó foltrészek (megosztott objektumok)
    const out = { lakes: [], peaks: [], woods: [], fields: [] };
    const nearC = (c) => Math.hypot(c.x - cx, c.y - cy) <= r + c.r;
    const nearF = (f) => Math.hypot(Math.max(Math.abs(f.x - cx) - f.w / 2, 0), Math.max(Math.abs(f.y - cy) - f.h / 2, 0)) <= r;
    eachPatchRegion(cx, cy, r, (rx, ry) => {
      if (regionAt(rx, ry).town) return;
      const T = terrainOf(rx, ry);
      for (const k of ['lakes', 'peaks', 'woods']) for (const c of T[k]) if (nearC(c)) out[k].push(c);
      for (const f of T.fields) if (nearF(f)) out.fields.push(f);
    });
    return out;
  }
  const circlesOf = lru(256, (rx, ry) => {   // a régió akadály-körei (tó, hegy)
    const T = terrainOf(rx, ry);
    return [...T.lakes.map((c) => ({ x: c.x, y: c.y, r: c.r, kind: 'to' })), ...T.peaks.map((c) => ({ x: c.x, y: c.y, r: c.r, kind: 'hegy' }))];
  });
  function circlesIn(cx, cy, r) {   // akadály-körök [{x,y,r,kind:'to'|'hegy'}] (megosztott objektumok)
    const out = [];
    eachPatchRegion(cx, cy, r, (rx, ry) => {
      if (regionAt(rx, ry).town) return;
      for (const c of circlesOf(rx, ry)) if (Math.hypot(c.x - cx, c.y - cy) <= r + c.r) out.push(c);
    });
    return out;
  }

  // --- fák: erdő (eltolt rács), szórt fák a tájon, kerti fák a városokban (a házak mögött) ---
  // Egyik sem esik útra, házra, tóba, hegybe, és egyik sincs egy ház ajtajától C.DOOR_TREE_GAP-en belül (treeBlocksDoor).
  const treeBlocksDoor = (t, h) => Math.hypot(t.x - h.door.x, t.y - h.door.y) < C.DOOR_TREE_GAP;
  // --- strand (ADR-0035): egyetlen homokos strand a nyugati parton, a kezdőváros magasságához legközelebb ---
  // Helyi koordináták: d = a parttól befelé (a víz felé negatív), s = a part mentén; világ: x = X0 + d, y = sc + s. Tiszta, megosztott, befagyasztott.
  // A helyet a part mentén keressük: szabad az utaktól, háztól, tótól / hegytől. Egy elrendezés-forrás: rajz, akadályok, E-zónák, vízibicikli-öböl.
  const BEACH = { SAND_IN: 700, HALF: 800, BAY_OUT: 1900, BAY_IN: 24, BAY_S0: -780, BAY_S1: 780, PIER_S: 60, PAD: 70, ISLE_D: -700, ISLE_S: -330, ISLE_R: 170, SEAL_D: -1300, SEAL_S: 330, SEAL_R: 260 };   // ADR-0053: nagy strand és öböl, két sziget
  let beachCache;
  function beachAt(sc) {
    const X0 = C.ISLAND_MIN * C.REGION, R = (d0, d1, s0, s1) => Object.freeze({ x0: X0 + d0, x1: X0 + d1, y0: sc + s0, y1: sc + s1 });
    const box = (d, s, w, h, extra) => Object.freeze({ x: X0 + d, y: sc + s, w, h, ...extra });   // w: x-irányú, h: y-irányú méret
    const loungers = [];
    [280, 370, 460].forEach((d, row) => [-300, -210, -120].forEach((s, col) => loungers.push(box(d, s, 64, 30, { i: row * 3 + col, color: ['#ff7fae', '#4fb8d8', '#f4c542', '#8fd18f', '#c79bf2', '#ff9a62', '#7fe0d0', '#e06a6a', '#a0b8ff'][row * 3 + col], umb: row * 3 + col }))));
    [340, 430, 520].forEach((d, row) => [430, 520, 610].forEach((s, col) => { const i = 9 + row * 3 + col; loungers.push(box(d, s, 64, 30, { i, color: ['#ffb3cf', '#8ad4ea', '#f7dd8a', '#b5e3b5', '#dcc0f7', '#ffbf9a', '#b0efe4', '#f0a0a0', '#c8d6ff'][row * 3 + col], umb: i })); }));   // a déli napozó
    const castles = [-330, -220, -110, 300].map((s, i) => box(108, s, 80, 80, { i }));   // homokvár-telkek a víz mellett (ADR-0037)
    const isle = Object.freeze({ x: X0 + BEACH.ISLE_D, y: sc + BEACH.ISLE_S, r: BEACH.ISLE_R });      // az ugrálóváras sziget az öbölben
    const seal = Object.freeze({ x: X0 + BEACH.SEAL_D, y: sc + BEACH.SEAL_S, r: BEACH.SEAL_R });    // a fókák szigete (ADR-0053)
    const seals = [[-135, -60, 0], [40, -140, 1], [-20, 20, 0], [140, 20, 1], [-90, 135, 1]].map(([dx, dy, f], i) => Object.freeze({ x: seal.x + dx, y: seal.y + dy, w: 46, h: 30, flip: !!f, i }));
    const palms = [[640, -700], [600, -560], [650, -400], [560, -30], [640, 120], [650, 380], [600, 720], [330, 740], [120, 690], [90, -720], [340, -730]].map(([d, s], i) => Object.freeze({ x: X0 + d, y: sc + s, i }));   // pálmák a homokon (nem szilárd dísz)
    const buoys = [];
    for (let s = BEACH.BAY_S0; s <= BEACH.BAY_S1; s += 76) buoys.push(Object.freeze({ x: X0 - BEACH.BAY_OUT, y: sc + s }));
    for (let d = -BEACH.BAY_OUT + 100; d <= -BEACH.BAY_IN; d += 100) for (const s of [BEACH.BAY_S0, BEACH.BAY_S1]) buoys.push(Object.freeze({ x: X0 + d, y: sc + s }));
    return Object.freeze({
      side: 'w', x0: X0, sc, sand: R(-8, BEACH.SAND_IN, -BEACH.HALF, BEACH.HALF), bay: R(-BEACH.BAY_OUT, -BEACH.BAY_IN, BEACH.BAY_S0, BEACH.BAY_S1),
      pier: Object.freeze({ x0: X0 - 260, x1: X0 + 78, y: sc + BEACH.PIER_S, w: 40 }),
      isle, isles: Object.freeze([isle, seal]), seal, seals: Object.freeze(seals), palms: Object.freeze(palms), bounce: Object.freeze({ x: isle.x, y: isle.y - 20, w: 110, h: 70 }), castles: Object.freeze(castles),
      booth: box(100, BEACH.PIER_S, 44, 56, {}), truck: box(170, 190, 64, 100, {}), cabin: box(240, 270, 40, 40, {}),
      loungers: Object.freeze(loungers), buoys: Object.freeze(buoys),
      spawn: Object.freeze({ x: X0 - 240, y: sc + BEACH.PIER_S, a: Math.PI }),        // a bérelt vízibicikli indulóhelye (a mólón túl, a víz felé néz)
      landing: Object.freeze({ x: X0 + 68, y: sc + BEACH.PIER_S + 56 }),               // ide tér vissza a játékos a bérlés végén (a bódé mellett, a parton)
    });
  }
  function beachFree(b) {                              // a strand téglalapja (kis ráhagyással) szabad-e az utaktól, háztól, tótól / hegytől
    const P = BEACH.PAD, r = b.sand, cx = (r.x0 + r.x1) / 2, cy = (r.y0 + r.y1) / 2, hx = (r.x1 - r.x0) / 2 + P, hy = (r.y1 - r.y0) / 2 + P;
    if (cy - hy < C.ISLAND_MIN * C.REGION + 300 || cy + hy > (C.ISLAND_MAX + 1) * C.REGION - 300) return false;
    for (const h of housesIn(cx, cy, Math.hypot(hx, hy) + 300)) if (Math.abs(h.x - cx) < hx + h.w / 2 && Math.abs(h.y - cy) < hy + h.h / 2) return false;
    for (const c of circlesIn(cx, cy, Math.hypot(hx, hy) + 400)) if (Math.hypot(Math.max(Math.abs(c.x - cx) - hx, 0), Math.max(Math.abs(c.y - cy) - hy, 0)) < c.r) return false;
    for (let x = r.x0 + 20; x <= r.x1 + P; x += 90) for (let y = r.y0 - P; y <= r.y1 + P; y += 90) if (minRoadClear(x, y, 60, isleRoadsNear) < 60) return false;   // csak a szigeten tényleg meglévő utak
    return true;
  }
  function beach() {                                   // a strand vagy null (ha nincs szabad hely a parton)
    if (beachCache !== undefined) return beachCache;
    const ref = regionAt(0, 0).node.y, lo = C.ISLAND_MIN * C.REGION + 400, hi = (C.ISLAND_MAX + 1) * C.REGION - 400, cand = [];
    for (let y = lo; y <= hi; y += 60) cand.push(y);
    cand.sort((a, b) => Math.abs(a - ref) - Math.abs(b - ref) || a - b);
    beachCache = null;
    for (const sc of cand) { const b = beachAt(sc); if (beachFree(b)) { beachCache = b; break; } }
    return beachCache;
  }
  const inBeachSand = (x, y, pad = 0) => { const b = beach(); return !!b && x > b.sand.x0 - pad && x < b.sand.x1 + pad && y > b.sand.y0 - pad && y < b.sand.y1 + pad; };
  // a vízibicikli öble: a (x,y) a vízen van-e, a bója-keretben, a szélétől `margin` px-re
  const inBay = (x, y, margin = 0) => { const b = beach(); return !!b && x >= b.bay.x0 + margin && x <= b.bay.x1 - margin && y >= b.bay.y0 + margin && y <= b.bay.y1 - margin && b.isles.every((I) => Math.hypot(x - I.x, y - I.y) >= I.r + 14 + margin); };   // a szigeteken nincs víz
  function treeFree(x, y, houses, circles) {   // szabad-e a fa helye (út, ház, ajtó, tó/hegy)
    const r = C.TREE_R;
    if (circles.some((c) => Math.hypot(x - c.x, y - c.y) < c.r + r)) return false;
    if (inBeachSand(x, y, r + 6)) return false;     // a strandon nincs fa
    for (const h of houses) {
      const Y = farmyardOf(h);
      if (Y && x > Y.x0 - r - 2 && x < Y.x1 + r + 2 && y > Y.y0 - r - 2 && y < Y.y1 + r + 2) return false;
      if (Math.hypot(Math.max(Math.abs(x - h.x) - h.w / 2, 0), Math.max(Math.abs(y - h.y) - h.h / 2, 0)) < r + 2) return false;
      if (treeBlocksDoor({ x, y }, h)) return false;
    }
    return minRoadClear(x, y, r + 4) >= r + 4;
  }
  function buildTrees(rx, ry) {
    const reg = regionAt(rx, ry), out = [], R = C.REGION, r = C.TREE_R;
    const big = (i, salt) => rand01(rx * 977 + i, ry, salt) > 0.5;
    const span = C.REGION + 2 * C.PATCH_MAX_R;
    const circles = circlesIn((rx + 0.5) * R, (ry + 0.5) * R, span / 2);
    if (reg.town) {   // kerti fák: a ház északi (hátsó) oldalán, ritkán
      const own = townHouses(rx, ry), N = reg.node;
      const houses = housesIn(N.x, N.y, reg.town.r + 300);
      own.forEach((h, i) => {
        const hs = h.seed >>> 11;   // 21 bit: a rand01 szorzata (· 2654435761) 2^53 alatt marad, így a salt nem vész el
        if (rand01(hs, i, 401) >= C.GARDEN_TREE_PROB) return;
        const x = h.x + (rand01(hs, i, 402) - 0.5) * Math.max(0, h.w - 2 * r);
        const y = h.y - h.h / 2 - r - 8 - rand01(hs, i, 403) * 30;
        if (out.some((t) => Math.hypot(t.x - x, t.y - y) < C.TREE_GAP)) return;
        if (treeFree(x, y, houses, circles)) out.push({ x, y, r, big: big(i, 404) });
      });
    }
    const T = terrainOf(rx, ry);
    const woods = terrainIn((rx + 0.5) * R, (ry + 0.5) * R, span / 2).woods;
    for (const w of T.woods) {   // erdő: eltolt (méhsejt) rács + kis elmozdítás; a szomszéd fák így ≥ TREE_GAP távolságra
      const g = C.TREE_GRID_MIN + rand01(rx, ry, 410) * (C.TREE_GRID_MAX - C.TREE_GRID_MIN), dy = g * Math.sqrt(3) / 2;
      const jit = (g - C.TREE_GAP) / 3;
      const houses = housesIn(w.x, w.y, w.r + 200);
      const nr = Math.floor(w.r / dy);
      for (let j = -nr; j <= nr; j++) {
        const shift = (j & 1) ? g / 2 : 0, nc = Math.floor(w.r / g) + 1;
        for (let i = -nc; i <= nc; i++) {
          const ix = i * 8191 + j, x = w.x + i * g + shift + (rand01(ix, rx * 31 + ry, 411) * 2 - 1) * jit, y = w.y + j * dy + (rand01(ix, rx * 31 + ry, 412) * 2 - 1) * jit;
          if (Math.hypot(x - w.x, y - w.y) > w.r) continue;
          if (treeFree(x, y, houses, circles)) out.push({ x, y, r, big: rand01(ix, rx * 31 + ry, 413) > 0.5 });
        }
      }
    }
    // szórt fák a régióban: a foltokon (erdő, mező), a városkorongokon (+TOWN_PAD) kívül
    const houses = reg.town ? housesIn(reg.node.x, reg.node.y, reg.town.r + 300) : [];
    for (let i = 0; i < C.SCATTER_TREES; i++) {
      const x = (rx + rand01(rx * 977 + i, ry, 420)) * R, y = (ry + rand01(rx * 977 + i, ry, 421)) * R;
      if (woods.some((w) => Math.hypot(x - w.x, y - w.y) < w.r + C.TREE_GAP)) continue;
      if (T.fields.some((f) => Math.abs(x - f.x) < f.w / 2 + r && Math.abs(y - f.y) < f.h / 2 + r)) continue;
      if (minTownClear(x, y) < r) continue;
      if (out.some((t) => Math.hypot(t.x - x, t.y - y) < C.TREE_GAP)) continue;
      if (treeFree(x, y, houses, circles)) out.push({ x, y, r, big: big(i, 422) });
    }
    return out;
  }
  const treesOf = lru(160, buildTrees);
  function treesIn(cx, cy, radius) {   // a (cx,cy) körüli radius sugarú körben álló fák [{x,y,r,big}] (megosztott objektumok)
    const out = [];
    eachPatchRegion(cx, cy, radius, (rx, ry) => { for (const t of treesOf(rx, ry)) if (Math.hypot(t.x - cx, t.y - cy) <= radius) out.push(t); });
    return out;
  }

  // --- járműhelyek: országút-élenként 0–2, városi utcánként 0–1 parkoló jármű az ÚTON KÍVÜL (a padkán, az út szélétől VEH_GAP px-re), az út érintője irányába ---
  // Az `i`-edik jármű helye az út egy szakaszának közepe (hash-ből), az út fél szélességénél VEH_GAP px-szel kijjebb (nem akadályozza a forgalmat).
  // Érvényes, ha nem esik útra, házba, tóba/hegybe vagy fa mellé; ha nem, a hely kimarad (az id marad).
  const VEH_GAP = 46, VEH_PAD = 40, VEH_APART = 120;
  // Autómodellek és lányos (pasztell / rózsaszín) színek; a parkoló autó modellje és színe a seedből jön.
  const CAR_MODELS = ['kabrio', 'bogar', 'kupe', 'busz', 'limuzin'];
  const CAR_COLORS = ['#f4a6c8', '#ff7eb6', '#c9a7f0', '#a8d8f0', '#b8e6c8', '#ffd1a8', '#fff0a0', '#f7b5b5'];
  function buildVehicles(road) {
    const [kind, rx, ry, un] = road.id.split('_'), town = kind === 'u', kx = Number(rx), ky = Number(ry) + (town ? 1000 * (1 + Number(un)) : 0), out = [];
    const salt = kind === 'e' ? 51 : town ? 71 : 61, nSeg = road.pts.length - 1;
    const want = town ? (rand01(kx, ky, salt) < 0.55 ? 1 : 0) : Math.floor(rand01(kx, ky, salt) * 3);   // országút: 0, 1 vagy 2; városi utca: 0 vagy 1
    for (let i = 0; i < want; i++) {
      for (let k = 0; k < 8; k++) {
        const j = 1 + Math.floor(rand01(kx * 131 + i * 17 + k, ky, salt + 1) * nSeg);
        const p = road.pts[j - 1], q = road.pts[j], len = Math.hypot(q.x - p.x, q.y - p.y);
        if (!len) continue;
        const side = rand01(kx * 131 + i * 17 + k, ky, salt + 2) < 0.5 ? 1 : -1, off = side * (road.w / 2 + VEH_GAP);
        const x = (p.x + q.x) / 2 - (q.y - p.y) / len * off, y = (p.y + q.y) / 2 + (q.x - p.x) / len * off;
        if (out.some((o) => Math.hypot(o.x - x, o.y - y) < VEH_APART)) continue;
        const rd = roadDist(x, y);
        if (rd.road && rd.d < rd.road.w / 2 + 30) continue;   // egyik úttest mellett sem: a jármű nem áll az úton, és a lökhárítója sem lóg rá
        if (housesIn(x, y, 80).some((h) => Math.abs(x - h.x) <= h.w / 2 + VEH_PAD && Math.abs(y - h.y) <= h.h / 2 + VEH_PAD)) continue;
        if (circlesIn(x, y, 100).some((c) => Math.hypot(x - c.x, y - c.y) < c.r + VEH_PAD)) continue;
        if (treesIn(x, y, VEH_PAD + C.TREE_R).length) continue;
        const k2 = rand01(kx * 131 + i, ky, salt + 3) < 0.5 ? 'auto' : 'lo';   // a régi lovas helyek (ADR-0063 óta üresek): csak a kiosztásban számítanak, hogy az autók helye és azonosítója ne változzon
        const veh = { id: `v_${road.id}_${i}`, x, y, a: Math.atan2(q.y - p.y, q.x - p.x), kind: k2, color: k2 === 'auto' ? CAR_COLORS[Math.floor(rand01(kx * 131 + i, ky, salt + 4) * CAR_COLORS.length)] : '#8a5a2b' };
        if (k2 === 'auto') veh.model = CAR_MODELS[Math.floor(rand01(kx * 131 + i, ky, salt + 5) * CAR_MODELS.length)];
        out.push(veh);
        break;
      }
    }
    return out.filter((v) => v.kind === 'auto');   // ló nem áll az utak mellett: az istállóban bérelhető
  }
  const vehCache = new Map();
  const vehiclesOf = (road) => {   // gyorsítótárazott (LRU), útazonosítónként
    if (vehCache.has(road.id)) { const v = vehCache.get(road.id); vehCache.delete(road.id); vehCache.set(road.id, v); return v; }
    const v = buildVehicles(road);
    vehCache.set(road.id, v);
    if (vehCache.size > ROAD_CACHE) vehCache.delete(vehCache.keys().next().value);
    return v;
  };
  // `roads`: az út-lekérdezés (a sziget a saját, szűrt változatát adja át)
  function vehicleSlotsIn(cx, cy, r, roads = roadsNear) {   // a (cx,cy) körüli r sugarú körben parkoló járművek (megosztott objektumok – ne módosítsd)
    const out = [];
    for (const road of roads(cx, cy, r + 60)) {
      if (road.kind !== 'ut' && road.kind !== 'utca') continue;
      for (const v of vehiclesOf(road)) if (Math.hypot(v.x - cx, v.y - cy) <= r) out.push(v);
    }
    return out;
  }

  // --- víz és csónakhelyek: a tó a foltja kör-uniója (a nagy kör + a kisebb társak) ---
  // `inWater`: a pont legalább egy tó-körben van, a kör pereme alatt `margin` px-szel (negatív margó: a parton túlra is kiterjed).
  function inWater(x, y, margin = 0) {
    for (const c of circlesIn(x, y, Math.max(0, -margin))) if (c.kind === 'to' && Math.hypot(x - c.x, y - c.y) <= c.r - margin) return true;
    return false;
  }
  // a pont távolsága a tó-unió határától (a tó-körök határpontjainak mintavételezésével; csak a víz belsejére értelmes)
  const BOAT_SAMPLES = 180;
  function unionDepth(lakes, x, y) {
    let best = Infinity;
    for (let i = 0; i < lakes.length; i++) {
      const c = lakes[i];
      for (let k = 0; k < BOAT_SAMPLES; k++) {
        const a = k / BOAT_SAMPLES * Math.PI * 2, qx = c.x + Math.cos(a) * c.r, qy = c.y + Math.sin(a) * c.r;
        let inside = false;
        for (let j = 0; j < lakes.length; j++) if (j !== i && Math.hypot(qx - lakes[j].x, qy - lakes[j].y) < lakes[j].r - 0.5) { inside = true; break; }
        if (!inside) { const d = Math.hypot(x - qx, y - qy); if (d < best) best = d; }
      }
    }
    return best;
  }
  const BOAT_MIN_D = 60, BOAT_MAX_D = 110, BOAT_APART = 150;
  function buildBoats(rx, ry) {
    const T = terrainOf(rx, ry), lakes = T.lakes, out = [];
    if (!lakes.length || regionAt(rx, ry).town) return out;
    const want = lakes.reduce((s, c) => s + c.r, 0) >= 800 ? 2 : 1;   // nagyobb tóba kettő
    const place = (x, y, i) => {
      if (out.some((o) => Math.hypot(o.x - x, o.y - y) < BOAT_APART)) return false;
      if (!inWater(x, y, BOAT_MIN_D - 20)) return false;                     // egyetlen körben is legalább 40 px mélyen
      const d = unionDepth(lakes, x, y);
      if (!(d >= BOAT_MIN_D && d <= BOAT_MAX_D)) return false;
      out.push({ id: `b_${rx}_${ry}_${i}`, x, y, a: rand01(rx * 131 + i, ry, 92) * Math.PI * 2, kind: 'csonak', color: CAR_COLORS[Math.floor(rand01(rx * 131 + i, ry, 93) * CAR_COLORS.length)] });
      return true;
    };
    for (let i = 0; i < want; i++) {
      let ok = false;
      for (let k = 0; k < 60 && !ok; k++) {
        const s = rx * 131 + i * 17 + k, c = lakes[Math.floor(rand01(s, ry, 90) * lakes.length)];
        const a = rand01(s, ry, 91) * Math.PI * 2, d = BOAT_MIN_D + rand01(s, ry, 94) * (BOAT_MAX_D - BOAT_MIN_D);
        ok = place(c.x + Math.cos(a) * (c.r - d), c.y + Math.sin(a) * (c.r - d), i);
      }
      for (let ci = 0; ci < lakes.length && !ok && i === 0; ci++) {   // tartalék: szabályos bejárás (az első csónaknak mindig lennie kell)
        for (const d of [BOAT_MIN_D + 10, 85, BOAT_MAX_D - 5]) for (let k = 0; k < 72 && !ok; k++) {
          const a = k / 72 * Math.PI * 2, c = lakes[ci];
          ok = place(c.x + Math.cos(a) * (c.r - d), c.y + Math.sin(a) * (c.r - d), i);
        }
      }
    }
    return out;
  }
  const boatsOf = lru(128, buildBoats);   // tavanként (a régió azonosítója szerint) gyorsítótárazott
  function boatSlotsIn(cx, cy, r) {   // a (cx,cy) körüli r sugarú körben álló csónakok (megosztott objektumok – ne módosítsd)
    const out = [];
    eachPatchRegion(cx, cy, r, (rx, ry) => { for (const b of boatsOf(rx, ry)) if (Math.hypot(b.x - cx, b.y - cy) <= r) out.push(b); });
    return out;
  }
  // a (x,y)-hoz legközelebbi szabad szárazföldi pont (nem tó, hegy, ház, fa), `maxDist`-en belül; null, ha nincs.
  // Az opcionális `accept(px, py)` további feltétel (pl. a csónak testétől mért beszállási távolság): csak olyan pontot adunk vissza, amelyre igaz.
  const SHORE_PAD = 20;
  function nearestShore(x, y, maxDist, accept) {
    const R = maxDist + 200;
    const circles = circlesIn(x, y, R), houses = housesIn(x, y, R), trees = treesIn(x, y, R);
    const free = (px, py) => {
      for (const c of circles) if (Math.hypot(px - c.x, py - c.y) < c.r + (c.kind === 'to' ? SHORE_PAD : 14)) return false;
      for (const h of houses) if (Math.abs(px - h.x) <= h.w / 2 + 14 && Math.abs(py - h.y) <= h.h / 2 + 14) return false;
      for (const t of trees) if (Math.hypot(px - t.x, py - t.y) < t.r + 14) return false;
      return true;
    };
    for (let d = 0; d <= maxDist; d += 8) {
      const n = d ? Math.max(16, Math.ceil(2 * Math.PI * d / 16)) : 1;
      for (let k = 0; k < n; k++) {
        const a = k / n * Math.PI * 2, px = x + Math.cos(a) * d, py = y + Math.sin(a) * d;
        if (free(px, py) && (!accept || accept(px, py))) return { x: px, y: py };
      }
    }
    return null;
  }

  // --- átkelési helyek: országút-élenként 0–2 hely, ahol időnként átkel egy állat (vad vagy tehén) ---
  // A hely az út egy szakaszának közepe (hash-ből, a járműhelyek mintájára). Érvényes, ha ≥ CROSS_MIN az út mindkét végpontjától,
  // az úton van (saját út), nincs házban / tó- vagy hegykörben (az állat útja is: fél útszélesség + CROSS_PAD), ≥ CROSS_APART
  // a testvér-átkelőtől és ≥ CROSS_VEH a parkoló járműtől; ha nincs szabad hely, kevesebb átkelő lesz.
  // Fajta: erdő/hegy a közelben → 'vad'; különben barázdás mező → 'tehen'; különben 'vad'.
  const CROSS_PAD = 60, CROSS_APART = 300, CROSS_VEH = 120, CROSS_KIND_R = 400, CROSS_MARGIN = 40;
  function buildCrossings(road) {
    const [kind, rx, ry] = road.id.split('_'), kx = Number(rx), ky = Number(ry), out = [];
    const salt = kind === 'e' ? 71 : 81, nSeg = road.pts.length - 1, A = road.pts[0], B = road.pts[nSeg];
    const want = Math.floor(rand01(kx, ky, salt) * 3);                 // 0, 1 vagy 2
    const clear = road.w / 2 + CROSS_PAD;
    for (let i = 0; i < want; i++) {
      for (let k = 0; k < 8; k++) {
        const s = kx * 131 + i * 17 + k, j = 1 + Math.floor(rand01(s, ky, salt + 1) * nSeg);
        const p = road.pts[j - 1], q = road.pts[j];
        if (!(Math.hypot(q.x - p.x, q.y - p.y) > 0)) continue;
        const x = (p.x + q.x) / 2, y = (p.y + q.y) / 2;
        if (Math.hypot(x - A.x, y - A.y) < C.CROSS_MIN || Math.hypot(x - B.x, y - B.y) < C.CROSS_MIN) continue;
        if (out.some((o) => Math.hypot(o.x - x, o.y - y) < CROSS_APART)) continue;
        const rd = roadDist(x, y);
        if (!rd.road || rd.road.id !== road.id || rd.d >= 2) continue;
        if (housesIn(x, y, 200).some((h) => Math.abs(x - h.x) <= h.w / 2 + clear && Math.abs(y - h.y) <= h.h / 2 + clear)) continue;
        if (circlesIn(x, y, 700).some((c) => Math.hypot(x - c.x, y - c.y) < c.r + clear)) continue;
        if (vehicleSlotsIn(x, y, CROSS_VEH).length) continue;
        const T = terrainIn(x, y, CROSS_KIND_R);
        const cycle = 30 + rand01(kx * 131 + i, ky, salt + 2) * 40, phase = rand01(kx * 131 + i, ky, salt + 3) * cycle;
        out.push({ id: `c_${road.id}_${i}`, x, y, a: Math.atan2(q.y - p.y, q.x - p.x), kind: (T.woods.length || T.peaks.length) ? 'vad' : T.fields.length ? 'tehen' : 'vad', cycle, phase, road: road.id, w: road.w });
        break;
      }
    }
    return out;
  }
  const crossCache = new Map();
  const crossingsOf = (road) => {   // gyorsítótárazott (LRU), útazonosítónként
    if (crossCache.has(road.id)) { const v = crossCache.get(road.id); crossCache.delete(road.id); crossCache.set(road.id, v); return v; }
    const v = buildCrossings(road);
    crossCache.set(road.id, v);
    if (crossCache.size > ROAD_CACHE) crossCache.delete(crossCache.keys().next().value);
    return v;
  };
  function crossingsIn(cx, cy, r, roads = roadsNear) {   // a (cx,cy) körüli r sugarú körben lévő átkelők (megosztott objektumok – ne módosítsd)
    const out = [];
    for (const road of roads(cx, cy, r + 60)) {
      if (road.kind !== 'ut') continue;
      for (const c of crossingsOf(road)) if (Math.hypot(c.x - cx, c.y - cy) <= r) out.push(c);
    }
    return out;
  }
  // az átkelő állat a `t` másodpercben (tiszta függvény): ciklusonként egy átkelés, a phase-től CROSS_DUR_* ideig.
  // Faj és irány a (c.id, n) hash-éből; az állat az úttestet merőlegesen keresztezi (nyúl: cikkcakkban, őz: ugrálva).
  const strHash = (str) => { let h = 7; for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) | 0; return h & 0xfffff; };
  function crossingAnimal(c, t) {
    const n = Math.floor((t - c.phase) / c.cycle), local = t - c.phase - n * c.cycle;
    const dur = c.kind === 'tehen' ? C.CROSS_DUR_TEHEN : C.CROSS_DUR_VAD;
    if (!(local >= 0 && local < dur)) return null;
    const k = local / dur, sh = strHash(c.id);
    const side = rand01(sh, n, 92) < 0.5 ? 1 : -1;
    let kind = 'tehen';
    if (c.kind !== 'tehen') { const u = rand01(sh, n, 91); kind = u < 0.4 ? 'nyul' : u < 0.75 ? 'oz' : 'roka'; }
    const H = c.w / 2 + CROSS_MARGIN, lat = side * H * (2 * k - 1);
    const tx = Math.cos(c.a), ty = Math.sin(c.a), nx = -ty, ny = tx;
    const ZZ = 20, ZF = 6 * Math.PI, HOP_LEN = 90;   // nyúl: kitérés és ütem; őz: egy ugrás hossza
    const along = kind === 'nyul' ? ZZ * Math.sin(ZF * k) : 0;
    const dLat = 2 * H * side, dAlong = kind === 'nyul' ? ZZ * ZF * Math.cos(ZF * k) : 0;
    return {
      x: c.x + nx * lat + tx * along, y: c.y + ny * lat + ty * along,
      a: Math.atan2(dLat * ny + dAlong * ty, dLat * nx + dAlong * tx),
      kind, moving: true, k, side, n,
      hop: kind === 'oz' ? Math.abs(Math.sin(Math.PI * (k * 2 * H) / HOP_LEN)) : 0,
    };
  }

  // --- sebességkorlát (km/h): városi utcán 30, az országúton útonként 60 vagy 70 (az azonosítóból); a forgalom px/mp-ben 5×-ösen használja ---
  const TOWN_LIMIT = 30;
  function speedLimit(road) {
    if (!road || road.kind === 'utca') return TOWN_LIMIT;
    return rand01(strHash(String(road.id)), 3, 98) < 0.5 ? 60 : 70;
  }
  // --- táblák: minden városbejáratnál (a város korongját metsző út) telepules + seb (30) + (kifelé) országúti korlát (60/70); „Vége” tábla nincs ---
  // A metszéspont az út és a város-sugarú kör találkozása (a bevezető vége). A táblák a városon KÍVÜL állnak (a város házai
  // mind a korongon belül vannak), az út mentén kifelé tolva; a telepules + seb a bejövő forgalom jobb oldalán, a vege a másikon.
  const SIGN_GAPS = [16, 24, 11, 28];            // az út szélétől mért távolság-jelöltek (8–30 px)
  const SIGN_FAR = [54, 70, 86, 102];            // a névtábla tartalék-helyei, ha a közeliek mind úttestre esnek
  const SIGN_ALONG = { telepules: [30, 22, 38, 14], seb: [90, 110, 130, 150, 170, 190, 220, 260], vege: [6, 14, 22, 0, 30, 40, 70, 110], orszag: [150, 180, 210, 240, 280, 330, 120] };   // a 30-as a névtábla mögött (kijjebb); a place() a képernyőn való fedést is kizárja   // a metszésponttól kifelé, az út mentén
  function signFree(x, y, roads = roadsNear) {   // szabad hely az út mellett: 8–30 px a (legközelebbi) út szélétől, nem ház/tó/fa (városi és átkelő-táblákhoz)
    const rd = roadDist(x, y, roads);
    if (!rd.road || rd.d - rd.road.w / 2 < 8 || rd.d - rd.road.w / 2 > 30) return false;
    if (housesIn(x, y, 60).some((h) => Math.abs(x - h.x) <= h.w / 2 + 4 && Math.abs(y - h.y) <= h.h / 2 + 4)) return false;
    if (circlesIn(x, y, 100).some((c) => Math.hypot(x - c.x, y - c.y) < c.r + 4)) return false;
    return !treesIn(x, y, C.TREE_R + 6).length;
  }
  function buildSigns(rx, ry) {
    const reg = regionAt(rx, ry);
    if (!reg.town) return [];
    const N = reg.node, R = reg.town.r, out = [];
    const free = signFree;
    for (const road of roadsNear(N.x, N.y, R + 100)) {
      if (road.kind !== 'ut') continue;
      for (let i = 1; i < road.pts.length; i++) {
        const p = road.pts[i - 1], q = road.pts[i], dx = q.x - p.x, dy = q.y - p.y, a = dx * dx + dy * dy;
        const f0 = Math.hypot(p.x - N.x, p.y - N.y) - R, f1 = Math.hypot(q.x - N.x, q.y - N.y) - R;
        if (!((f0 < 0 && f1 >= 0) || (f0 >= 0 && f1 < 0))) continue;   // nem metszi a kört
        const ex = p.x - N.x, ey = p.y - N.y, b = 2 * (ex * dx + ey * dy), c = ex * ex + ey * ey - R * R, disc = Math.sqrt(Math.max(0, b * b - 4 * a * c));
        const ts = [(-b - disc) / (2 * a), (-b + disc) / (2 * a)].filter((t) => t >= -1e-9 && t <= 1 + 1e-9);
        const t = ts.length ? ts[0] : Math.max(0, Math.min(1, f0 / (f0 - f1)));
        // a kifelé vezető útpont-lánc a metszésponttól (a városból kifelé nő a távolság)
        const outward = f0 < 0, chain = [{ x: p.x + dx * t, y: p.y + dy * t }];
        if (outward) for (let j = i; j < road.pts.length; j++) chain.push(road.pts[j]); else for (let j = i - 1; j >= 0; j--) chain.push(road.pts[j]);
        const walk = (s) => {   // az út mentén s hosszra a metszésponttól: pont + kifelé mutató egység-érintő
          let rem = s;
          for (let j = 1; j < chain.length; j++) {
            const l = Math.hypot(chain[j].x - chain[j - 1].x, chain[j].y - chain[j - 1].y);
            if (l >= rem || j === chain.length - 1) {
              const u = l ? rem / l : 0, ux = l ? (chain[j].x - chain[j - 1].x) / l : 1, uy = l ? (chain[j].y - chain[j - 1].y) / l : 0;
              return { x: chain[j - 1].x + (chain[j].x - chain[j - 1].x) * u, y: chain[j - 1].y + (chain[j].y - chain[j - 1].y) * u, ux, uy };
            }
            rem -= l;
          }
          return null;
        };
        // a névtábla ~100 px széles, 20 px magas, a többi korong 22 px: a képernyőn nem fedik egymást, ha vízszintesen ≥ 70 vagy függőlegesen ≥ 26 px a távolság
        const clear = (x, y, o) => !o || Math.abs((x - y) - (o.x - o.y)) * ISO_X >= 70 || Math.abs((x + y) - (o.x + o.y)) * ISO_Y >= 26;
        const place = (kind, text, side, avoid, alongs = SIGN_ALONG[kind], tag = kind) => {   // az első érvényes (along, gap) jelölt; a bejövő forgalom jobb keze = +side
          for (const along of alongs) {
            const w = walk(along);
            for (const gap of SIGN_GAPS) {
              const x = w.x + w.uy * side * (road.w / 2 + gap), y = w.y - w.ux * side * (road.w / 2 + gap);
              if (clear(x, y, avoid) && free(x, y)) return { id: `t_${road.id}_${rx}_${ry}_${tag}`, kind, x, y, text, a: Math.atan2(w.uy, w.ux) };
            }
          }
          return null;
        };
        let side = 1, tp = place('telepules', reg.town.name, 1);
        if (!tp) { side = -1; tp = place('telepules', reg.town.name, -1); }   // a jobb oldal nem jó: a bal oldalra
        for (const sd of [1, -1]) if (!tp) { side = sd; tp = place('telepules', reg.town.name, sd, null, SIGN_FAR); }   // falu: a déli utca a korong szélén fut, a tábla mögé kerül
        if (tp) out.push(tp);
        const sb = place('seb', '30', side, tp);   // a „30” tábla nincs feloldva „Vége” táblával: az országúti korlát-tábla (lent) átveszi
        if (sb) out.push(sb);
        // a város elhagyása után az országúti korlát (60 vagy 70), a kifelé haladók jobb keze felől (a „Vége” táblával azonos oldal), a „Vége” mögött
        const ol = place('seb', String(speedLimit(road)), -side, tp, SIGN_ALONG.orszag, 'orszag') || place('seb', String(speedLimit(road)), side, tp, SIGN_ALONG.orszag, 'orszag');
        if (ol) out.push(ol);
      }
    }
    return out;
  }
  const signsOf = lru(160, buildSigns);


  // --- további közlekedési táblák és burkolati jelek (ADR-0043): iskola-zóna + zebra, kanyar-nyilak, STOP / főút ---
  // Azonosító: `t_x_<rx>_<ry>_<fajta><n>` (a régió a tábla „gazdája”: városi iskola, az ő keleti/déli országútjának kanyarja, a csomópont).
  const nearestOn = (road, x, y) => {   // a legközelebbi pont az út polyvonalán + a (nem negatív irányú) érintő
    let best = Infinity, r = null;
    for (let i = 1; i < road.pts.length; i++) {
      const p = road.pts[i - 1], q = road.pts[i], vx = q.x - p.x, vy = q.y - p.y, l2 = vx * vx + vy * vy, u = l2 ? Math.max(0, Math.min(1, ((x - p.x) * vx + (y - p.y) * vy) / l2)) : 0;
      const fx = p.x + vx * u, fy = p.y + vy * u, d = Math.hypot(x - fx, y - fy);
      if (d < best) { best = d; const l = Math.sqrt(l2) || 1; r = { x: fx, y: fy, tx: vx / l, ty: vy / l, d }; }
    }
    return r;
  };
  // `isle`: igaz → csak a szigeten létező utakból dolgozik (a kikerülő utak mellé nem kerül tábla, a főút/STOP besorolás is a valódi utakra épül)
  function buildExtras(rx, ry, isle = false) {   // { signs, zebras } egy régióhoz (egyszer számolva, megosztott objektumok)
    const reg = regionAt(rx, ry), N = reg.node, signs = [], zebras = [], rn = isle ? isleRoadsNear : roadsNear, free = (x, y) => signFree(x, y, rn);
    const townClear = (x, y) => townSignsNear(x, y, 400).every((o) => Math.hypot(x - o.x, y - o.y) >= 40 && (Math.abs((x - y) - (o.x - o.y)) * ISO_X >= 70 || Math.abs((x + y) - (o.x + o.y)) * ISO_Y >= 26));   // a városi táblákkal ne fedjék egymást (képernyőn sem)
    const sideSign = (id, kind, text, road, f, ahead, side, gap) => {   // a tábla az út mentén `ahead` px-szel a f pont előtt (az érintő ellenében), az út `side` oldalán
      const off = road.w / 2 + gap;
      return { id, kind, x: f.x - f.tx * ahead + f.ty * side * off, y: f.y - f.ty * ahead - f.tx * side * off, text, a: Math.atan2(f.ty, f.tx) };
    };
    if (reg.town) {   // iskola-zóna: az iskola ajtajához legközelebbi úton zebra + két tábla (mindkét irányból)
      const R = reg.town.r;
      housesIn(N.x, N.y, R + 40).filter((h) => h.type === 'iskola' && Math.hypot(h.x - N.x, h.y - N.y) <= R).forEach((h, n) => {
        const rd = roadDist(h.door.x, h.door.y, rn).road; if (!rd) return;
        const f = nearestOn(rd, h.door.x, h.door.y); if (!f || f.d > 220) return;
        const z = { id: `z_x_${rx}_${ry}_${n}`, x: f.x, y: f.y, a: Math.atan2(f.ty, f.tx), w: rd.w, l: 64 };
        if (housesIn(z.x, z.y, 120).some((q) => Math.abs(z.x - q.x) <= q.w / 2 + 8 && Math.abs(z.y - q.y) <= q.h / 2 + 8)) return;
        zebras.push(Object.freeze(z));
        for (const [dir, side, k] of [[1, 1, 'a'], [-1, 1, 'b']]) {   // az érkező forgalom jobb keze, a zebra előtt 150 px-szel
          const g = { x: f.x, y: f.y, tx: f.tx * dir, ty: f.ty * dir };
          let put = false;
          for (const ahead of [150, 200, 110, 260, 80]) { for (const sd of [side, -side]) { for (const gap of SIGN_GAPS) { const t = sideSign(`t_x_${rx}_${ry}_iskola${n}${k}`, 'iskola', '', rd, g, ahead, sd, gap); if (free(t.x, t.y) && townClear(t.x, t.y)) { signs.push(t); put = true; break; } } if (put) break; } if (put) break; }
        }
      });
    }
    // kanyar-nyilak: a saját (e_, s_) országutak éles kanyarjainál, a város korongján kívül, a kanyar külső oldalán
    for (const road of rn(N.x, N.y, 12)) {
      if (road.kind !== 'ut' || (road.id !== `e_${rx}_${ry}` && road.id !== `s_${rx}_${ry}`)) continue;
      let last = -1e9, along = 0;
      const cum = [0]; for (let i = 1; i < road.pts.length; i++) cum.push(cum[i - 1] + Math.hypot(road.pts[i].x - road.pts[i - 1].x, road.pts[i].y - road.pts[i - 1].y));
      const pointAt = (sv) => { let j = 1; while (j < road.pts.length - 1 && cum[j] < sv) j++; const p = road.pts[j - 1], q = road.pts[j], l = cum[j] - cum[j - 1] || 1, u = Math.max(0, Math.min(1, (sv - cum[j - 1]) / l)); return { x: p.x + (q.x - p.x) * u, y: p.y + (q.y - p.y) * u }; };
      const SPAN = 180, L = cum[cum.length - 1];
      for (let i = 1; i < road.pts.length - 1; i++) {
        const q = road.pts[i]; if (cum[i] < SPAN || cum[i] > L - SPAN) continue;
        const p = pointAt(cum[i] - SPAN), r = pointAt(cum[i] + SPAN);   // a kanyar a ±180 px-es szakasz irányváltása (az egyes csúcsok kis szögei összeadódnak)
        const a1 = Math.atan2(q.y - p.y, q.x - p.x), a2 = Math.atan2(r.y - q.y, r.x - q.x), da = Math.atan2(Math.sin(a2 - a1), Math.cos(a2 - a1));
        if (Math.abs(da) < 0.6 || cum[i] - last < 500) continue;
        if (townAt(q.x, q.y)) continue;
        // a kanyar külső oldala: jobbra kanyarodásnál (da > 0, a képernyőn y lefelé) a bal oldal, és fordítva; a nyíl a kanyar irányába mutat
        const f = { x: q.x, y: q.y, tx: Math.cos(a1), ty: Math.sin(a1) }, side = da > 0 ? 1 : -1;
        for (const gap of SIGN_GAPS) { const t = sideSign(`t_x_${rx}_${ry}_kanyar${signs.length}`, 'kanyar', da > 0 ? 'R' : 'L', road, f, 0, side, gap); if (free(t.x, t.y) && townClear(t.x, t.y)) { signs.push(t); last = cum[i]; break; } }
      }
    }
    if (!reg.town) {   // csomópont a tájon: STOP minden mellékúton, főút-tábla a legszélesebbiken (a jelzések a csomópont előtt 110 px-szel, jobb oldalon)
      const ends = [];
      for (const road of rn(N.x, N.y, 12)) {
        if (road.kind !== 'ut') continue;
        const a = road.pts[0], b = road.pts[road.pts.length - 1];
        const atStart = Math.hypot(a.x - N.x, a.y - N.y) < 4, atEnd = Math.hypot(b.x - N.x, b.y - N.y) < 4;
        if (atStart === atEnd) continue;
        ends.push({ road, rev: atEnd ? 0 : 1 });
      }
      if (ends.length >= 3) {
        const wmax = Math.max(...ends.map((e) => e.road.w));
        ends.forEach((e, n) => {
          const pts = e.rev ? e.road.pts.slice().reverse() : e.road.pts;   // a csomópont felé tartó lánc: a vége a csomópont
          let rem = 110, k = pts.length - 1; while (k > 1 && rem > Math.hypot(pts[k].x - pts[k - 1].x, pts[k].y - pts[k - 1].y)) { rem -= Math.hypot(pts[k].x - pts[k - 1].x, pts[k].y - pts[k - 1].y); k--; }
          const p = pts[k - 1], q = pts[k], l = Math.hypot(q.x - p.x, q.y - p.y) || 1, u = (l - rem) / l;
          const f = { x: p.x + (q.x - p.x) * u + (q.x - p.x) / l * rem, y: p.y + (q.y - p.y) * u + (q.y - p.y) / l * rem, tx: (q.x - p.x) / l, ty: (q.y - p.y) / l };
          const major = e.road.w >= wmax && ends.filter((o) => o.road.w >= wmax).length <= 2;
          for (const gap of SIGN_GAPS) { const t = sideSign(`t_x_${rx}_${ry}_${major ? 'fout' : 'stop'}${n}`, major ? 'fout' : 'stop', '', e.road, f, rem, 1, gap); if (free(t.x, t.y)) { signs.push(t); break; } }
        });
      }
    }
    return { signs: Object.freeze(signs.map((x) => Object.freeze(x))), zebras: Object.freeze(zebras) };
  }
  const extrasOf = lru(160, (rx, ry) => buildExtras(rx, ry, false)), extrasIsleOf = lru(160, (rx, ry) => buildExtras(rx, ry, true));
  function zebrasIn(cx, cy, r, isle = false) {   // az iskolák előtti gyalogátkelők [{id,x,y,a,w,l}] (megosztott objektumok)
    const out = [], R = C.REGION;
    for (let rx = Math.floor((cx - r) / R) - 1; rx <= Math.floor((cx + r) / R) + 1; rx++) for (let ry = Math.floor((cy - r) / R) - 1; ry <= Math.floor((cy + r) / R) + 1; ry++) for (const z of (isle ? extrasIsleOf : extrasOf)(rx, ry).zebras) if (Math.hypot(z.x - cx, z.y - cy) <= r) out.push(z);
    return out;
  }

  // --- figyelmeztető táblák az átkelők előtt: átkelőnként kettő (a: a +érintő irányába haladóknak, az átkelő ELŐTT; b: a másik irányból jövőknek,
  // az átkelő túloldalán), az út mentén 150–260 px-re, a haladási irány szerinti jobb kéz felől. Fajta = az átkelő fajtája ('vad'|'tehen'), felirat nélkül.
  // Az `a` szög a tábla "nézési" iránya: a közeledő forgalom felé (a haladással szemben), a városi táblák mintájára. ---
  // A városbejárati táblákkal (telepules/seb/vege) nem fedhetik egymást a képernyőn (ugyanaz a szabály, mint a városi táblák közt),
  // és világban is ≥ CROSS_SIGN_TOWN px-re állnak tőlük; ha egy jelölt ütközik, a következő jön, ha egy sem jó, az az egy tábla elmarad.
  const CROSS_SIGN_ALONG = [200, 170, 230, 150, 260, 185, 215, 245, 160], CROSS_SIGN_TOWN = 40, CROSS_SIGN_NEAR = 700;
  function townSignsNear(x, y, r) {   // a (x,y) körüli r sugarú négyzet városi táblái (megosztott, gyorsítótárazott objektumok – nem módosítjuk)
    const out = [], R = C.REGION;
    for (let rx = Math.floor((x - r) / R); rx <= Math.floor((x + r) / R); rx++) for (let ry = Math.floor((y - r) / R); ry <= Math.floor((y + r) / R); ry++) for (const s of signsOf(rx, ry)) out.push(s);
    return out;
  }
  function buildCrossSigns(c) {
    const road = roadsNear(c.x, c.y, 10).find((r) => r.id === c.road);
    if (!road) return [];
    let seg = 1, bd = Infinity;   // az átkelő szakasza (az út pts[seg-1]→pts[seg])
    for (let i = 1; i < road.pts.length; i++) {
      const p = road.pts[i - 1], q = road.pts[i], vx = q.x - p.x, vy = q.y - p.y, l2 = vx * vx + vy * vy;
      const u = l2 ? Math.max(0, Math.min(1, ((c.x - p.x) * vx + (c.y - p.y) * vy) / l2)) : 0, d = Math.hypot(c.x - p.x - vx * u, c.y - p.y - vy * u);
      if (d < bd) { bd = d; seg = i; }
    }
    const fwd = [{ x: c.x, y: c.y }], back = [{ x: c.x, y: c.y }];   // útpont-láncok az átkelőtől előre / hátra
    for (let j = seg; j < road.pts.length; j++) fwd.push(road.pts[j]);
    for (let j = seg - 1; j >= 0; j--) back.push(road.pts[j]);
    const walk = (chain, s) => {   // az átkelőtől s hosszra az út mentén: pont + a lánc irányába mutató egység-érintő
      let rem = s;
      for (let j = 1; j < chain.length; j++) {
        const l = Math.hypot(chain[j].x - chain[j - 1].x, chain[j].y - chain[j - 1].y);
        if (l >= rem || j === chain.length - 1) {
          const u = l ? rem / l : 0, ux = l ? (chain[j].x - chain[j - 1].x) / l : 1, uy = l ? (chain[j].y - chain[j - 1].y) / l : 0;
          return { x: chain[j - 1].x + (chain[j].x - chain[j - 1].x) * u, y: chain[j - 1].y + (chain[j].y - chain[j - 1].y) * u, ux, uy };
        }
        rem -= l;
      }
      return null;
    };
    const out = [], town = townSignsNear(c.x, c.y, CROSS_SIGN_NEAR);
    const clearOf = (x, y) => town.every((o) => Math.hypot(x - o.x, y - o.y) >= CROSS_SIGN_TOWN
      && (Math.abs((x - y) - (o.x - o.y)) * ISO_X >= 70 || Math.abs((x + y) - (o.x + o.y)) * ISO_Y >= 26));   // a városi tábla-szabály (névtábla ~100×20, korong 22 px)
    // a forgalom az átkelő felé tart, vagyis a lánccal szemben: jobb keze (uy, −ux) – a városi táblákkal azonos konvenció
    for (const [dir, chain] of [['a', back], ['b', fwd]]) {
      let found = null;
      for (const along of CROSS_SIGN_ALONG) {
        const w = walk(chain, along);
        if (!w || Math.hypot(w.x - c.x, w.y - c.y) < 150) continue;   // kanyarban se kerüljön közelebb 150 px-nél
        for (const gap of SIGN_GAPS) {
          const off = road.w / 2 + gap, x = w.x + w.uy * off, y = w.y - w.ux * off;
          if (signFree(x, y) && clearOf(x, y)) { found = { id: `t_${c.id}_${dir}`, kind: c.kind, x, y, text: '', a: Math.atan2(w.uy, w.ux) }; break; }
        }
        if (found) break;
      }
      if (found) out.push(found);
    }
    return out;
  }
  const crossSignCache = new Map();
  const crossSignsOf = (c) => {   // gyorsítótárazott (LRU), átkelőnként
    if (crossSignCache.has(c.id)) { const v = crossSignCache.get(c.id); crossSignCache.delete(c.id); crossSignCache.set(c.id, v); return v; }
    const v = buildCrossSigns(c);
    crossSignCache.set(c.id, v);
    if (crossSignCache.size > ROAD_CACHE) crossSignCache.delete(crossSignCache.keys().next().value);
    return v;
  };
  function signsIn(cx, cy, r, isle = false) {   // a (cx,cy) körüli r sugarú körben álló táblák [{id,kind,x,y,text,a}] (megosztott objektumok)
    const out = [], R = C.REGION;
    const x0 = Math.floor((cx - r) / R) - 1, x1 = Math.floor((cx + r) / R) + 1, y0 = Math.floor((cy - r) / R) - 1, y1 = Math.floor((cy + r) / R) + 1;
    for (let rx = x0; rx <= x1; rx++) for (let ry = y0; ry <= y1; ry++) for (const s of signsOf(rx, ry)) if (Math.hypot(s.x - cx, s.y - cy) <= r) out.push(s);
    for (let rx = x0; rx <= x1; rx++) for (let ry = y0; ry <= y1; ry++) for (const s of (isle ? extrasIsleOf : extrasOf)(rx, ry).signs) if (Math.hypot(s.x - cx, s.y - cy) <= r) out.push(s);   // iskola-zóna, kanyar, STOP / főút (ADR-0043)
    for (const c of crossingsIn(cx, cy, r + 300)) for (const s of crossSignsOf(c)) if (Math.hypot(s.x - cx, s.y - cy) <= r) out.push(s);   // a tábla ≤ ~270 px-re áll az átkelőtől
    return out;
  }

  // --- közlekedési lámpák: a városi E–W utcák és N–S kereszt-utcák kereszteződéseiben (kb. a felén) ---
  // A lámpa `x,y`-ja a kereszteződés közepe; két póznája két szemközti sarokban áll (a járdán, mindkét úttesten kívül):
  // az `ew` póznája az E–W forgalomnak, az `ns` az N–S-nek szól. Ha egy sarok úttestre/házba esik, a másik sarokpár jön;
  // ha az sem jó, a sarok távolabbra kerül (széles országút mellett), végül a kereszteződésben nincs lámpa. Az azonosító `l_<E–W utca azonosítója>_<kereszt-utca sorszáma>`.
  const LIGHT_CYCLE = 24, LIGHT_P = 0.5, LIGHT_POLE_OFF = C.TOWN_STREET_W / 2 + 10;
  function buildLights(rx, ry) {   // a város lámpái (egyszer számolva, megosztott objektumok)
    const t = townOf(rx, ry);
    if (!t) return [];
    const N = t.reg.node, r = t.reg.town.r, out = [];
    const cross = t.streets.filter((st) => st.pts[0].x === st.pts[st.pts.length - 1].x);   // az N–S utcák
    const d = LIGHT_POLE_OFF;
    const poleOk = (x, y) => Math.hypot(x - N.x, y - N.y) <= r && !onRoad(x, y)
      && !housesIn(x, y, 80).some((h) => Math.abs(x - h.x) <= h.w / 2 + 4 && Math.abs(y - h.y) <= h.h / 2 + 4);
    for (const e of t.ew) {
      cross.forEach((cs, j) => {
        const x = cs.pts[0].x, y = e.y, y0 = Math.min(cs.pts[0].y, cs.pts[cs.pts.length - 1].y), y1 = Math.max(cs.pts[0].y, cs.pts[cs.pts.length - 1].y);
        if (Math.abs(x - N.x) > e.half + 1 || y < y0 - 1 || y > y1 + 1) return;   // nem metszik egymást
        const id = `l_${e.id}_${j}`, sh = strHash(id);
        if (rand01(sh, j, 96) >= LIGHT_P) return;
        // sarokpárok: (ÉK, DNy) és (ÉNy, DK); az első az ew-é, a második az ns-é
        // a főutcán az országút szélesebb lehet a városi utcánál: a sarok távolsága ilyenkor lépésenként nő
        let poles = null;
        for (let k = 0; k < 6 && !poles; k++) {
          const dd = d + 8 * k;
          for (const [a, b] of [[[1, -1], [-1, 1]], [[-1, -1], [1, 1]]]) {
            const pa = { x: x + a[0] * dd, y: y + a[1] * dd, axis: 'ew' }, pb = { x: x + b[0] * dd, y: y + b[1] * dd, axis: 'ns' };
            if (poleOk(pa.x, pa.y) && poleOk(pb.x, pb.y)) { poles = [pa, pb]; break; }
          }
        }
        if (poles) out.push({ id, x, y, phase: rand01(sh, j, 97) * LIGHT_CYCLE, poles });
      });
    }
    return out;
  }
  const lightsOf = lru(160, buildLights);
  function lightsIn(cx, cy, r) {   // a (cx,cy) körüli r sugarú körben álló lámpák (megosztott objektumok – ne módosítsd)
    const out = [], R = C.REGION;
    const x0 = Math.floor((cx - r) / R) - 1, x1 = Math.floor((cx + r) / R) + 1, y0 = Math.floor((cy - r) / R) - 1, y1 = Math.floor((cy + r) / R) + 1;
    for (let rx = x0; rx <= x1; rx++) for (let ry = y0; ry <= y1; ry++) for (const l of lightsOf(rx, ry)) if (Math.hypot(l.x - cx, l.y - cy) <= r) out.push(l);
    return out;
  }
  // a lámpa állapota a `t` másodpercben (tiszta függvény): 24 s ciklus, az ew zöld 10 → sárga 2 → piros 10 → sárga 2 s;
  // az ns 12 s-mal eltolt (az ew pirosa alatt zöld), a `phase` az egész lámpát tolja
  function lightState(l, t) {
    const phaseOf = (u) => { const m = (((u % LIGHT_CYCLE) + LIGHT_CYCLE) % LIGHT_CYCLE); return m < 10 ? 'zold' : m < 12 ? 'sarga' : m < 22 ? 'piros' : 'sarga'; };
    return { ew: phaseOf(t + l.phase), ns: phaseOf(t + l.phase + LIGHT_CYCLE / 2) };
  }

  // --- napszak és évszak: tiszta, a világórából (t, mp); nem értelmezhető t = 0 ---
  const finiteT = (t) => (typeof t === 'number' && Number.isFinite(t) ? t : 0);
  const smooth01 = (x) => { const u = x <= 0 ? 0 : x >= 1 ? 1 : x; return u * u * (3 - 2 * u); };
  const SEASON_NAMES = ['tavasz', 'nyar', 'osz', 'tel'], SEASON_BLEND = 0.12;
  function dayInfo(t) {   // {hour 0..24, daylight 0..1}: 21–5 h éjjel 0, 8–18 h nappal 1, közte sima átmenet
    const m = ((finiteT(t) % C.DAY_LEN) + C.DAY_LEN) % C.DAY_LEN, hour = Math.min(m / C.DAY_LEN * 24, 24 - 1e-9);
    const daylight = hour < 5 || hour >= 21 ? 0 : hour < 8 ? smooth01((hour - 5) / 3) : hour <= 18 ? 1 : smooth01((21 - hour) / 3);
    return { hour, daylight };
  }
  function seasonInfo(t) {   // {id, name, p 0..1, next, prev, blend 0..0.5}: a blend az évszakhatár körül 0 → 0,5 → 0 (határon 0,5); p < 0,5-nél a `prev`, p ≥ 0,5-nél a `next` felé keverendő
    const y = 4 * C.SEASON_LEN, m = ((finiteT(t) % y) + y) % y, id = Math.min(3, Math.floor(m / C.SEASON_LEN));
    const p = Math.min(Math.max((m - id * C.SEASON_LEN) / C.SEASON_LEN, 0), 1 - 1e-9);
    const blend = p > 1 - SEASON_BLEND ? 0.5 * smooth01((p - (1 - SEASON_BLEND)) / SEASON_BLEND) : p < SEASON_BLEND ? 0.5 * (1 - smooth01(p / SEASON_BLEND)) : 0;
    return { id, name: SEASON_NAMES[id], p, next: (id + 1) % 4, prev: (id + 3) % 4, blend };
  }

  // --- kezdőpont: a (0,0) város főutcáján, a csomóponttól keletre/nyugatra, szabad helyen ---
  let spawnCache = null;
  function spawnPoint() {
    if (spawnCache) return { x: spawnCache.x, y: spawnCache.y };
    const N = regionAt(0, 0).node;
    const free = (x, y) => onRoad(x, y)
      && !housesIn(x, y, 80).some((h) => Math.abs(x - h.x) <= h.w / 2 + 30 && Math.abs(y - h.y) <= h.h / 2 + 30)
      && !circlesIn(x, y, 300).some((c) => Math.hypot(x - c.x, y - c.y) < c.r + 30)
      && !treesIn(x, y, 40).length && !vehicleSlotsIn(x, y, 80).length;
    let best = { x: N.x, y: N.y };
    for (let k = 0; k < 40; k++) {   // 80, −80, 120, −120, …
      const x = N.x + (k % 2 ? -1 : 1) * (80 + 40 * (k >> 1));
      if (free(x, N.y)) { best = { x, y: N.y }; break; }
    }
    spawnCache = best;
    return { x: best.x, y: best.y };
  }

  // --- a véges sziget: a generátor végtelen marad, csak a NYILVÁNOS lekérdezések szűrnek a szigetre ---
  // A fenti függvények egymást a szűretlen változatban hívják, ezért a szigeten minden pontosan ugyanott van, mint a végtelen
  // világban. A szűrés új tömböt ad ugyanazokkal a (megosztott) objektumokkal; a gyorsítótárazott objektumokat nem módosítja.
  // A települések teljesen a saját régiójukban vannak, az országutak a két végponti régiójuk között futnak: a kivezető él
  // (az egyik végpontja kint van) egészében kimarad, a járműveivel, átkelőivel és tábláival együtt.
  const ISLE = Object.freeze({ x0: C.ISLAND_MIN * C.REGION, y0: C.ISLAND_MIN * C.REGION, x1: (C.ISLAND_MAX + 1) * C.REGION, y1: (C.ISLAND_MAX + 1) * C.REGION });
  const BOAT_EDGE = 40;                                  // a csónak (fél hossza 34 px) legalább ennyire a sziget szélétől
  const islandBounds = () => ({ x0: ISLE.x0, y0: ISLE.y0, x1: ISLE.x1, y1: ISLE.y1 });
  // a pont a szigeten van-e, a szélétől legalább `margin` px-re (negatív margó: a parton túlra is kiterjed); félig nyílt, mint a régiók
  const inIsland = (x, y, margin = 0) => x >= ISLE.x0 + margin && x < ISLE.x1 - margin && y >= ISLE.y0 + margin && y < ISLE.y1 - margin;
  const islandRegion = (rx, ry) => rx >= C.ISLAND_MIN && rx <= C.ISLAND_MAX && ry >= C.ISLAND_MIN && ry <= C.ISLAND_MAX;
  // egy w×h-s téglalap (kör: w = h = 0) legközelebbi szárazföldi távolsága < r: a kör / téglalap ráér a szigetre
  const reaches = (x, y, r, w = 0, h = 0) => inIsland(x, y)
    || Math.hypot(Math.max(ISLE.x0 - x - w / 2, 0, x - w / 2 - ISLE.x1), Math.max(ISLE.y0 - y - h / 2, 0, y - h / 2 - ISLE.y1)) < r;
  const roadInside = (road) => { const a = road.pts[0], b = road.pts[road.pts.length - 1]; return inIsland(a.x, a.y) && inIsland(b.x, b.y); };   // a végpontok a csomópontok (utcánál a korongon belül)

  function isleTownAt(x, y) { const t = inIsland(x, y) ? townAt(x, y) : null; return t && islandRegion(t.rx, t.ry) ? t : null; }
  function isleTownKindAt(x, y) { return inIsland(x, y) ? townKindAt(x, y) : null; }
  function isleRoadsNear(cx, cy, r) { return roadsNear(cx, cy, r).filter(roadInside); }
  function isleRoadDist(x, y) { return roadDist(x, y, isleRoadsNear); }
  function isleOnRoad(x, y) { const r = isleRoadDist(x, y); return (!!r.road && r.d <= r.road.w / 2) || inTurn(x, y); }
  function isleHousesIn(cx, cy, r) { return housesIn(cx, cy, r).filter((h) => islandRegion(h.town.rx, h.town.ry)); }
  const treeOk = new WeakMap();                          // fa → marad-e a szigeten (a fák megosztott, cache-elt objektumok)
  function isleBaseTrees(cx, cy, r) { return treesIn(cx, cy, r).filter((t) => { let ok = treeOk.get(t); if (ok === undefined) treeOk.set(t, ok = inIsland(t.x, t.y, t.r) && !onTracks(t.x, t.y, 18) && !nearStation(t.x, t.y) && !inTurn(t.x, t.y, 20)); return ok; }); }   // a sín és a buszsáv szabad (ADR-0050)
  function isleTreesIn(cx, cy, r) {                      // + a ligetek (ADR-0062), ahová az úton / pályán átfutó állatok bemennek
    const out = isleBaseTrees(cx, cy, r), D = GROVE.CELL; if (!reaches(cx, cy, r)) return out;
    for (let i = Math.floor((cx - r) / D); i <= Math.floor((cx + r) / D); i++) for (let j = Math.floor((cy - r) / D); j <= Math.floor((cy + r) / D); j++) for (const t of groveCell(i, j)) if (Math.hypot(t.x - cx, t.y - cy) <= r) out.push(t);
    return out;
  }
  function isleVehicleSlotsIn(cx, cy, r) { return vehicleSlotsIn(cx, cy, r, isleRoadsNear).filter((v) => !onTracks(v.x, v.y, v.kind === 'lo' ? 85 : 65) && !nearGate(v.x, v.y) && !inTurn(v.x, v.y, 75)); }
  function isleBoatSlotsIn(cx, cy, r) { return boatSlotsIn(cx, cy, r).filter((b) => inIsland(b.x, b.y, BOAT_EDGE)); }
  function isleCrossingsIn(cx, cy, r) { return crossingsIn(cx, cy, r, isleRoadsNear); }
  function isleLightsIn(cx, cy, r) { return lightsIn(cx, cy, r).filter((l) => inIsland(l.x, l.y) && !roundsIn(l.x, l.y, 60).length); }   // a körforgalomban nincs lámpa
  function isleZebrasIn(cx, cy, r) { return zebrasIn(cx, cy, r, true).filter((z) => { const p = z.id.split('_'); return islandRegion(Number(p[2]), Number(p[3])); }); }
  function isleSignsIn(cx, cy, r) {   // a tábla azonosítójában benne van az útja: `t_<e|s>_<rx>_<ry>_…` (városi) vagy `t_c_<e|s>_<rx>_<ry>_…` (átkelő)
    return signsIn(cx, cy, r, true).filter((s) => {
      const p = s.id.split('_'), i = p[1] === 'c' ? 2 : 1, rx = Number(p[i + 1]), ry = Number(p[i + 2]);
      if (p[1] === 'x') return islandRegion(rx, ry);   // a régió saját táblája (ADR-0043)
      return islandRegion(rx, ry) && (p[i] === 'e' ? islandRegion(rx + 1, ry) : islandRegion(rx, ry + 1));
    }).map(signOffTracks).filter(Boolean).filter((s) => !roundsIn(s.x, s.y, 12).length && !((s.kind === 'stop' || s.kind === 'fout') && roundsIn(s.x, s.y, 260).length)).concat(roundSigns(cx, cy, r));
  }
  // „körforgalom” tábla minden kar jobb oldalán, a behajtás előtt (id: t_k_<kör>_<kar>)
  const roundSignMap = new Map();
  function roundSigns(cx, cy, r) {
    const out = []; for (const R of roundsIn(cx, cy, r + 200)) {
      if (!roundSignMap.has(R.id)) roundSignMap.set(R.id, Object.freeze(R.arms.map((a, i) => {
        for (const [d, k] of [[R.r + 46, 26], [R.r + 90, 26], [R.r + 46, 44], [R.r + 130, 26]]) { const w = Math.max(...a.roads.map((q) => q.w)) / 2 + k, x = R.x + Math.cos(a.ang) * d + Math.sin(a.ang) * w, y = R.y + Math.sin(a.ang) * d - Math.cos(a.ang) * w; if (!onTracks(x, y, 10) && !isleHousesIn(x, y, 300).some((h) => Math.abs(x - h.x) < h.w / 2 + 10 && Math.abs(y - h.y) < h.h / 2 + 10) && !isleRoadsNear(x, y, 60).some((o) => o.pts.some((p, n) => n && segDist(x, y, o.pts[n - 1], p) < o.w / 2 + 8))) return Object.freeze({ id: `t_k_${R.id}_${i}`, x, y, a: a.ang + Math.PI, kind: 'kor', text: '' }); }
        return null; }).filter(Boolean)));
      out.push(...roundSignMap.get(R.id).filter((s) => Math.hypot(s.x - cx, s.y - cy) < r));
    }
    return out;
  }
  // a buszsávba eső táblát az úttól kifelé, a sáv mögé tesszük; ha ott sincs hely (sín, ház), elmarad (null)
  const movedSigns = new Map();
  function signOffTracks(s) {
    if (movedSigns.has(s.id)) { const m = movedSigns.get(s.id); return m === true ? s : m; }   // true: a helyén marad
    let out = s;
    if (onTracks(s.x, s.y, 8)) {
      out = null; let nx = 0, ny = 0, bd = Infinity;
      for (const q of isleRoadsNear(s.x, s.y, 200)) for (const p of q.pts) { const d = Math.hypot(s.x - p.x, s.y - p.y); if (d < bd) { bd = d; nx = (s.x - p.x) / (d || 1); ny = (s.y - p.y) / (d || 1); } }
      for (let k = 20; k <= 100 && !out; k += 10) {
        const x = s.x + nx * k, y = s.y + ny * k;
        if (inIsland(x, y, 20) && !onTracks(x, y, 10) && !isleOnRoad(x, y) && !isleHousesIn(x, y, 260).some((h) => Math.abs(h.x - x) < h.w / 2 + 24 && Math.abs(h.y - y) < h.h / 2 + 24)) out = Object.freeze({ ...s, x, y });
      }
    }
    movedSigns.set(s.id, out === s ? true : out); return out;
  }
  // --- ligetek (ADR-0062): az átfutó állatok nem az út mellett tűnnek el, hanem egy kis facsoportig szaladnak, és onnan is jönnek ---
  // groveLeg(id, x, y, a, m): az (x, y) pontból (az út / pálya melletti hely) az a irányú út m (±1) oldalán a legközelebbi hely, ahová egyenes, szabad futás vezet:
  // { x0, y0, x, y (a liget közepe), len, trees } vagy null. Tiszta függvény, igény szerint számolódik (a többi ligettől nem függ).
  const GROVE = Object.freeze({ MIN: 260, MAX: 1100, REACH: 1500, GAP: 66, FADE: 70, CELL: 600 }), groveMap = new Map();
  const groveSpots = (n) => { const o = [[0, 0]]; for (let q = 1; q <= n; q++) for (let i = 0; i < 6 * q; i++) { const e = Math.floor(i / q), f = (i % q) / q, a = e * Math.PI / 3, b = a + Math.PI / 3; o.push([q * GROVE.GAP * (Math.cos(a) * (1 - f) + Math.cos(b) * f), q * GROVE.GAP * (Math.sin(a) * (1 - f) + Math.sin(b) * f)]); } return o; };
  function groveLeg(id, x, y, a, m, skip = 40) {         // skip: az első ennyi px-en lehet pálya (átkelőnél a crossBlocked figyeli a járműveket)
    const key = id + '|' + m; if (groveMap.has(key)) return groveMap.get(key);
    const T = isleTerrainIn(x, y, GROVE.REACH), houses = isleHousesIn(x, y, GROVE.REACH), rocks = isleCirclesIn(x, y, GROVE.REACH), circ = [...turnsIn(x, y, GROVE.REACH), ...roundsIn(x, y, GROVE.REACH)];
    const segs = []; for (const q of isleRoadsNear(x, y, GROVE.MAX + 300)) for (let i = 1; i < q.pts.length; i++) { const A = q.pts[i - 1], B = q.pts[i]; if (Math.min(dist2(A, { x, y }), dist2(B, { x, y })) < GROVE.MAX + 400) segs.push([A, B, q.w / 2]); }   // egyszer gyűjtve: a roadDist pontonként lassú
    const noHouse = (px, py, pad) => !houses.some((h) => Math.abs(px - h.x) < h.w / 2 + pad && Math.abs(py - h.y) < h.h / 2 + pad), noRock = (px, py, pad) => !rocks.some((q) => Math.hypot(q.x - px, q.y - py) < q.r + pad);
    const roadFree = (px, py, pad) => segs.every(([A, B, w]) => { const dx = B.x - A.x, dy = B.y - A.y, u = Math.max(0, Math.min(1, ((px - A.x) * dx + (py - A.y) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(px - A.x - dx * u, py - A.y - dy * u) > w + pad; }) && !circ.some((q) => Math.hypot(q.x - px, q.y - py) < q.r + pad);
    const run = (px, py) => {                             // szabad-e az egyenes futás a (px, py) pontig (az induló buszsávot elhagyva pálya sincs rajta)
      const L = Math.hypot(px - x, py - y);
      for (let d = 0; d < L; d += 20) { const qx = x + (px - x) * d / L, qy = y + (py - y) * d / L; if (!inIsland(qx, qy, 40) || (d > 0 && !roadFree(qx, qy, 6)) || (d > skip && onTracks(qx, qy, 12)) || !noRock(qx, qy, 14) || !noHouse(qx, qy, 22) || inBeachSand(qx, qy, 10)) return false; }
      return true;
    };
    // e: a liget fél szélessége – a középpontra egyszer, a fák mindegyike helyett (a tópart szabad marad a csónakból kiszállni)
    const free = (px, py, e) => inIsland(px, py, 60 + e) && noHouse(px, py, 70 + e) && noRock(px, py, 160 + e) && !inBeachSand(px, py, 60 + e) && !isleTownAt(px, py) && roadFree(px, py, 60 + e)
      && !T.fields.some((f) => Math.abs(px - f.x) < f.w / 2 + 30 + e && Math.abs(py - f.y) < f.h / 2 + 30 + e);
    const bare = (px, py, r) => !isleVehicleSlotsIn(px, py, r + 90).length && !isleSignsIn(px, py, r + 60).length;   // a teljes ligetre egyszerre, kis sugárral (a nagy sugarú lekérdezés lassú)
    let out = null; const nx = -Math.sin(a) * m, ny = Math.cos(a) * m;
    for (const w of T.woods) {                            // valódi erdő a közelben: annak a szélétől beljebb
      const d = Math.hypot(w.x - x, w.y - y), k = d - w.r + 110, px = x + (w.x - x) * k / d, py = y + (w.y - y) * k / d;
      if (k > 60 && k < GROVE.MAX && (px - x) * nx + (py - y) * ny > 0.3 * k && run(px, py)) { out = { x: px, y: py, trees: [] }; break; }
    }
    for (const [n, d0] of [[2, GROVE.MIN], [1, 160], [0, 120]]) for (let d = d0; d <= GROVE.MAX && !out; d += 60) for (const u of [0, 0.25, -0.25, 0.5, -0.5, 0.75, -0.75, 1, -1, 1.25, -1.25]) {   // 19, 7, végül 3 fa
      const c = Math.cos(u), q = Math.sin(u), px = x + (nx * c - ny * q) * d, py = y + (ny * c + nx * q) * d; if (!free(px, py, Math.max(42, n * GROVE.GAP))) continue;
      const P = (n ? groveSpots(n) : [[-36, -20], [36, -20], [0, 42]]).map(([dx, dy], i) => { const j = strHash(key) + i * 37; return { x: px + dx + (rand01(j, 1, 97) - 0.5) * 10, y: py + dy + (rand01(j, 2, 97) - 0.5) * 10, big: rand01(j, 3, 97) > 0.4 }; });
      if (P.some((t) => onTracks(t.x, t.y, 45) || nearStation(t.x, t.y)) || !run(px, py) || !bare(px, py, Math.max(40, n * GROVE.GAP))) continue;
      const base = isleBaseTrees(px, py, 260); out = { x: px, y: py, trees: P.filter((t) => !base.some((b) => Math.hypot(b.x - t.x, b.y - t.y) < C.TREE_GAP)).map((t) => Object.freeze({ x: t.x, y: t.y, r: C.TREE_R, big: t.big })) }; break;
    }
    if (out) out = Object.freeze({ ...out, key, trees: Object.freeze(out.trees), x0: x, y0: y, len: Math.hypot(out.x - x, out.y - y) });
    groveMap.set(key, out); return out;
  }
  // a futás pontja: d px-re az úttól (0 = az út mellett, len = a liget közepe); a liget fái között tűnik el
  const legAt = (g, d, away) => { const u = d / g.len, a = Math.atan2(g.y - g.y0, g.x - g.x0); return { x: g.x0 + (g.x - g.x0) * u, y: g.y0 + (g.y - g.y0) * u, a: away ? a : a + Math.PI, alpha: Math.max(0, Math.min(1, (g.len - d) / GROVE.FADE)) }; };
  const crossLeg = (c, m) => { const H = c.w / 2 + CROSS_MARGIN; return groveLeg(c.id, c.x - Math.sin(c.a) * H * m, c.y + Math.cos(c.a) * H * m, c.a, m, 260); };
  function grovesIn(cx, cy, r) {                          // a ligetek, amiknek a fái beleérhetnek a körbe
    const out = [], R = r + GROVE.MAX + 400, add = (g) => { if (g && g.trees.length && Math.hypot(g.x - cx, g.y - cy) < r + 200) out.push(g); };
    for (const c of isleCrossingsIn(cx, cy, R)) for (const m of [1, -1]) add(crossLeg(c, m));
    for (const l of transit().lines) for (const q of hopSpotsNear(l, cx, cy, R)) for (const m of q.side ? [q.side] : [1, -1]) add(hopLeg(l, q, m));
    return out;
  }
  const groveCells = new Map();                          // cella → a benne álló liget-fák (egyszer számolva: a treesIn képkockánként sokszor fut)
  function groveCell(i, j) {
    const key = i + ',' + j; if (groveCells.has(key)) return groveCells.get(key);
    const D = GROVE.CELL, x = (i + 0.5) * D, y = (j + 0.5) * D, out = []; if (reaches(x, y, D)) {
      const gs = grovesIn(x, y, D * 0.75);                // egymásba érő ligeteknél a kisebb kulcsú fái maradnak (a hívási sorrendtől független)
      for (const g of gs) for (const t of g.trees) if (Math.floor(t.x / D) === i && Math.floor(t.y / D) === j && !gs.some((o) => o.key < g.key && o.trees.some((q) => dist2(q, t) < C.TREE_GAP))) out.push(t);
    }
    groveCells.set(key, out); return out;
  }
  // átkelő állat: abban a körben, amikor busz menne át rajta, nem indul el (a crossingAnimal a szűretlen változat)
  const crossBus = new Map(), CROSS_BUS_PAD = 2.5;       // ennyi mp-cel az átkelés előtt / után se járjon ott busz (az állat a buszsávon is átfut)
  const crossDur = (c) => (c.kind === 'tehen' ? C.CROSS_DUR_TEHEN : C.CROSS_DUR_VAD);
  function crossBlocked(c, t0) {                          // a t0-kor kezdődő átkelést busz vagy vonat zavarná
    let ws = crossBus.get(c.id);
    if (!ws) {
      ws = []; const need = c.w / 2 + CROSS_MARGIN + 60;
      if (inIsland(c.x, c.y)) for (const l of transit().lines) { const s = nearestS(l.path, l.cum, c); if (dist2(arcAt(l.path, l.cum, s), c) < need) for (const o of l.offs) { const a = phaseAtS(l, s - 130, true); ws.push({ on: mod(a - o, l.period), len: mod(phaseAtS(l, s + 130, false) - a, l.period), period: l.period }); } }
      crossBus.set(c.id, ws);
    }
    const dur = crossDur(c) + 2 * CROSS_BUS_PAD, hits = (w, a, len) => { const x = mod(w.on - a, w.period); return x < len || x + w.len > w.period; };
    if (ws.some((w) => hits(w, t0 - CROSS_BUS_PAD, dur))) return true;
    const an = crossingAnimal(c, t0 + crossDur(c) * 1e-6); if (!an) return false;   // a ligetig vezető futás is keresztezhet pályát
    const v = legSpeed(an.kind); return [an.side, -an.side].some((m) => legTracks(c, m).some((w) => hits(w, (m === an.side ? t0 + crossDur(c) + w.d0 / v : t0 - w.d1 / v) - 1, (w.d1 - w.d0) / v + 2)));
  }
  const legTrackMap = new Map();
  function legTracks(c, m) {                             // a futás pályán vezető szakaszai a járművek idejével: [{ d0, d1 (px az úttól), on, len, period }]
    const key = c.id + '|' + m; if (legTrackMap.has(key)) return legTrackMap.get(key);
    const out = [], g = crossLeg(c, m);
    if (g) for (const l of transit().lines) {
      let d0 = -1, d1 = 0, best = Infinity, bs = 0; const hw = l.kind === 'bus' ? TRANSIT.LANE_HW : TRANSIT.RAIL_HW;
      for (let d = 0; d <= Math.min(g.len, 320); d += 10) { const p = legAt(g, d, true), s = nearestS(l.path, l.cum, p), q = dist2(arcAt(l.path, l.cum, s), p); if (q > hw + 20) continue; if (d0 < 0) d0 = d; d1 = d; if (q < best) { best = q; bs = s; } }
      const pad = (l.kind === 'bus' ? TRANSIT.BUS_HL : TRAIN_LEN / 2) + 60 + (d1 - d0) / 2;
      if (d0 >= 0) for (const o of l.offs) { const a = phaseAtS(l, bs - pad, true); out.push({ d0, d1, on: mod(a - o, l.period), len: mod(phaseAtS(l, bs + pad, false) - a, l.period), period: l.period }); }
    }
    legTrackMap.set(key, out); return out;
  }
  function isleCrossingAnimal(c, t) { const an = crossingAnimal(c, t); return an && !crossBlocked(c, t - an.k * crossDur(c)) ? an : null; }
  // az átkelő állatok a teljes futásukkal (ADR-0062): ligettől az útig, át az úton, és tovább a túloldali ligetig. [{ …mint a crossingAnimal, alpha, leg: 'be' | 'at' | 'ki', step }]
  // boost(n): az n-edik állat ennyi px-szel előrébb jár (megijedt: gyorsabban szalad); a liget közepén túl nincs.
  const legSpeed = (kind) => (kind === 'tehen' ? 40 : 95);
  function crossingRun(c, t, boost) {
    const out = [], dur = crossDur(c), n0 = Math.floor((t - c.phase) / c.cycle);
    for (const n of [n0 - 1, n0, n0 + 1]) {
      const t0 = c.phase + n * c.cycle, first = crossingAnimal(c, t0 + dur * 1e-6); if (!first || crossBlocked(c, t0)) continue;
      const v = legSpeed(first.kind), H2 = c.w + 2 * CROSS_MARGIN, ex = boost ? boost(n) : 0; let u = t - t0, over = 0;
      if (ex > 0 && u >= 0) { const sp = H2 / dur, d = u * sp + ex; if (u >= dur || d >= H2) { over = u >= dur ? (u - dur) * v + ex : d - H2; u = dur; } else u = d / sp; } else if (u >= dur) over = (u - dur) * v;
      const base = { kind: first.kind, side: first.side, n, moving: true };
      if (u < 0) {
        const g = crossLeg(c, -first.side), d = -u * v; if (!g || d >= g.len) continue;
        out.push({ ...base, ...legAt(g, d, false), leg: 'be', k: 0, step: -d / 8, hop: first.kind === 'oz' ? Math.abs(Math.sin(Math.PI * d / 90)) : 0 });
      } else if (u < dur) out.push({ ...crossingAnimal(c, Math.min(t0 + u, t0 + dur * (1 - 1e-6))), leg: 'at', alpha: 1, step: u / dur * H2 / 8 });
      else {
        const g = crossLeg(c, first.side); if (!g || over >= g.len) continue;
        out.push({ ...base, ...legAt(g, over, true), leg: 'ki', k: 1, step: (H2 + over) / 8, hop: first.kind === 'oz' ? Math.abs(Math.sin(Math.PI * (H2 + over) / 90)) : 0 });
      }
    }
    return out;
  }
  // A táj-foltok a határon átlóghatnak: ami a szigetre ráér, az egészben megmarad (a tó és a hegy a parton innen ne csonkuljon),
  // de a teljesen kinti lekérdezés (a kör nem ér a szigetre) üres.
  function isleTerrainIn(cx, cy, r) {
    if (!reaches(cx, cy, r)) return { lakes: [], peaks: [], woods: [], fields: [] };
    const T = terrainIn(cx, cy, r), on = (c) => reaches(c.x, c.y, c.r);
    return { lakes: T.lakes.filter(on), peaks: T.peaks.filter(on), woods: T.woods.filter(on), fields: T.fields.filter((f) => reaches(f.x, f.y, 1e-9, f.w, f.h)) };
  }
  function isleCirclesIn(cx, cy, r) { return reaches(cx, cy, r) ? circlesIn(cx, cy, r).filter((c) => reaches(c.x, c.y, c.r)) : []; }
  function isleInWater(x, y, margin = 0) { return inIsland(x, y) && inWater(x, y, margin); }
  function isleNearestShore(x, y, maxDist, accept) {   // csak szigeti pont, a szélétől a fák/hegyek 14 px-es ráhagyásával
    return nearestShore(x, y, maxDist, (px, py) => inIsland(px, py, 14) && (!accept || accept(px, py)));
  }
  let isleTowns = null;
  function townsOnIsland() {   // a sziget települései [{rx, ry, name, kind, x, y, r}] (megosztott, befagyasztott)
    if (isleTowns) return isleTowns;
    const out = [];
    for (let rx = C.ISLAND_MIN; rx <= C.ISLAND_MAX; rx++) for (let ry = C.ISLAND_MIN; ry <= C.ISLAND_MAX; ry++) {
      const g = regionAt(rx, ry);
      if (g.town) out.push(Object.freeze({ rx, ry, name: g.town.name, kind: g.town.kind, x: g.node.x, y: g.node.y, r: g.town.r }));
    }
    return (isleTowns = Object.freeze(out));
  }


  // --- menetrendszerinti busz és vonat (ADR-0040, 0049, pálya és átkelők: ADR-0050) ---
  // Zárt körjáratok; a jármű helye az idő tiszta függvénye (transitAt), nincs szerver és nincs véletlen.
  // BUSZ: saját buszsáv az országút jobb széle MELLETT (nem az úttesten); a településeket a korongon kívül futó buszúton kerüli meg, így házat sosem ér.
  // VONAT: saját sín; a nyomvonalat útkereső adja (drága az út közelében → rövid, közel merőleges keresztezések), tó / hegy / település / strand tiltott.
  // ÁTKELŐK (gates): ahol a sín vagy a buszsáv utat metsz. A zárás a menetrendből jön (gateState). A busz menetrendje a vonatéhoz igazodik: a zárt
  // sorompónál a menetrend szerint megáll, ezért a busz körideje a vonatok követési idejének egész többszöröse.
  const TRANSIT = { BUS_SPEED: 150, BUS_ACCEL: 75, TRAIN_SPEED: 330, TRAIN_ACCEL: 110, DWELL: 12, BUS_FLEET: 3, TRAIN_FLEET: 3, TRAIN_CARS: 4, CAR_LEN: 96, CAR_GAP: 8, CAR_HW: 23, BUS_HL: 70, BUS_HW: 22,
    LANE_HW: 26, LANE_OFF: 32, BYPASS: 125, RAIL_HW: 32, HUB_GAP: 165, STATION_OUT: 150, STATION_HALF: 230, STEP: 20,
    GATE_LEAD: 8, GATE_TAIL: 1, ARM_DELAY: 2, ARM_T: 2.5, OPEN_T: 2, BUS_LEAD: 4, STOP_GAP: 10, MEET: 6 };
  const TRAIN_LEN = TRANSIT.TRAIN_CARS * TRANSIT.CAR_LEN + (TRANSIT.TRAIN_CARS - 1) * TRANSIT.CAR_GAP;
  const mod = (a, n) => ((a % n) + n) % n, dist2 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  // zárt pontsor egyenletes mintavétele (az utolsó pont NEM ismétli az elsőt), majd zárt Gauss-simítás (3 dobozszűrő)
  function resampleLoop(pts, step) {
    const cum = [0], m = pts.length; for (let i = 1; i <= m; i++) cum.push(cum[i - 1] + dist2(pts[i % m], pts[i - 1]));
    const n = Math.max(8, Math.round(cum[m] / step)), out = []; let j = 1;
    for (let i = 0; i < n; i++) { const s = cum[m] * i / n; while (j < m && cum[j] < s) j++; const a = pts[j - 1], b = pts[j % m], u = (s - cum[j - 1]) / (cum[j] - cum[j - 1] || 1); out.push({ x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u }); }
    return out;
  }
  function smoothLoop(pts, sigma, step) {
    const h = Math.max(1, Math.round(sigma / step)), n = pts.length, w = 2 * h + 1; let cur = pts;
    for (let k = 0; k < 3; k++) {
      let sx = 0, sy = 0; for (let i = -h; i <= h; i++) { const p = cur[mod(i, n)]; sx += p.x; sy += p.y; }
      const out = []; for (let i = 0; i < n; i++) { out.push({ x: sx / w, y: sy / w }); const a = cur[mod(i - h, n)], b = cur[(i + h + 1) % n]; sx += b.x - a.x; sy += b.y - a.y; }
      cur = out;
    }
    return cur;
  }
  // a túl szűk kanyarok (sugár < R) helyi tágítása: a csúcs környékét a jobban simított pályával keverjük
  function relaxLoop(pts, R, step) {
    for (let it = 0; it < 14; it++) {
      const n = pts.length, w = new Float32Array(n); let any = false;
      for (let i = 0; i < n; i++) {
        const a = pts[mod(i - 2, n)], b = pts[i], c = pts[(i + 2) % n], cr = Math.abs((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x));
        if (cr * 2 * R > dist2(a, b) * dist2(b, c) * dist2(a, c)) { any = true; for (let j = -9; j <= 9; j++) { const q = mod(i + j, n); w[q] = Math.max(w[q], (1 + Math.cos(j / 10 * Math.PI)) / 2); } }
      }
      if (!any) break;
      const sm = smoothLoop(pts, 40, step); pts = resampleLoop(pts.map((p, i) => ({ x: p.x + (sm[i].x - p.x) * w[i], y: p.y + (sm[i].y - p.y) * w[i] })), step);
    }
    return pts;
  }
  const loopCum = (path) => { const c = [0]; for (let i = 1; i < path.length; i++) c.push(c[i - 1] + dist2(path[i], path[i - 1])); return c; };
  function arcAt(pts, cum, s) {   // zárt pálya pontja az s ívnél (bináris keresés)
    s = mod(s, cum[cum.length - 1]);
    let lo = 1, hi = pts.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (cum[m] < s) lo = m + 1; else hi = m; }
    const a = pts[lo - 1], b = pts[lo], l = cum[lo] - cum[lo - 1] || 1, u = Math.max(0, Math.min(1, (s - cum[lo - 1]) / l));
    return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u, a: Math.atan2(b.y - a.y, b.x - a.x) };
  }
  const nearestS = (path, cum, p) => { let bi = 0, bd = Infinity; for (let i = 0; i < path.length - 1; i++) { const d = dist2(path[i], p); if (d < bd) { bd = d; bi = i; } } return cum[bi]; };
  // mozgás álló helyzetből álló helyzetbe d px-en (v sebesség, a gyorsulás): idő, hely a τ időben, idő az s helynél
  const moveT = (d, v, a) => (d >= v * v / a ? d / v + v / a : 2 * Math.sqrt(d / a));
  function moveS(d, v, a, tau) {
    const T = moveT(d, v, a), u = Math.max(0, Math.min(T, tau)), vp = Math.min(v, Math.sqrt(d * a)), ta = vp / a;
    return u < ta ? a * u * u / 2 : u > T - ta ? d - a * (T - u) * (T - u) / 2 : vp * ta / 2 + vp * (u - ta);
  }
  function moveInv(d, v, a, s) {
    const T = moveT(d, v, a), vp = Math.min(v, Math.sqrt(d * a)), ta = vp / a, sa = vp * ta / 2;
    return s <= sa ? Math.sqrt(2 * Math.max(0, s) / a) : s >= d - sa ? T - Math.sqrt(2 * Math.max(0, d - s) / a) : ta + (s - sa) / vp;
  }
  // a menetrend szakaszai: { t0, t1, s0, d, stop } (d = 0: áll; stop: a megálló indexe vagy −1 = sorompónál vár / menet közben); s0 „kitekert” ív
  const segAt = (line, ph) => { const g = line.segs; let lo = 0, hi = g.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (g[m].t0 <= ph) lo = m; else hi = m - 1; } return g[lo]; };
  const segS = (line, g, ph) => (g.d ? g.s0 + moveS(g.d, line.speed, line.accel, ph - g.t0) : g.s0);
  function phaseAtS(line, s, last) {   // mikor ér (a 0. jármű fázisában) a közép az s ívhez; állásnál az érkezés (last: az indulás) ideje
    const s0 = line.segs[0].s0, u = s0 + mod(s - s0, line.len);
    for (const g of line.segs) if (g.d && u >= g.s0 - 1e-9 && u <= g.s0 + g.d + 1e-9 && !(last && u > g.s0 + g.d - 1e-6)) return g.t0 + moveInv(g.d, line.speed, line.accel, u - g.s0);
    return 0;
  }
  const vehPhase = (line, k, t) => mod(t + line.phase + line.offs[k], line.period);

  let transitCache;
  function transit() {
    if (transitCache) return transitCache;
    const K = TRANSIT, T = townsOnIsland(), ib = islandBounds(), at = (rx, ry) => T.find((t) => t.rx === rx && t.ry === ry) || null;
    const roads = isleRoadsNear((ib.x0 + ib.x1) / 2, (ib.y0 + ib.y1) / 2, ib.x1 - ib.x0).filter((q) => q.kind === 'ut'), byId = new Map(roads.map((q) => [q.id, q]));
    const circles = isleCirclesIn((ib.x0 + ib.x1) / 2, (ib.y0 + ib.y1) / 2, ib.x1 - ib.x0);
    const lines = [], gates = [];
    // ---- busz: régió-csomópontok zárt sora (szomszédosak, óramutató szerint: a jobb oldal a kör belseje) ----
    const busPath = (nodes) => {
      const n = nodes.length, chunks = [], arcs = [];
      const cut = nodes.map(([rx, ry]) => { const g = regionAt(rx, ry); return { x: g.node.x, y: g.node.y, r: g.town ? g.town.r + K.BYPASS : 210, town: g.town ? at(rx, ry) : null }; });
      for (let i = 0; i < n; i++) {
        const [ax, ay] = nodes[i], [bx, by] = nodes[(i + 1) % n], back = bx < ax || by < ay, east = ay === by;
        const road = byId.get(`${east ? 'e' : 's'}_${Math.min(ax, bx)}_${Math.min(ay, by)}`); if (!road) return null;
        const pts = back ? road.pts.slice().reverse() : road.pts, off = road.w / 2 + K.LANE_OFF, lane = [];
        for (let j = 0; j < pts.length; j++) { const p = pts[Math.max(0, j - 1)], q = pts[Math.min(pts.length - 1, j + 1)], l = dist2(p, q) || 1; lane.push({ x: pts[j].x - (q.y - p.y) / l * off, y: pts[j].y + (q.x - p.x) / l * off }); }
        chunks.push(lane.filter((p) => dist2(p, cut[i]) > cut[i].r && dist2(p, cut[(i + 1) % n]) > cut[(i + 1) % n].r));
      }
      const out = [];
      for (let i = 0; i < n; i++) {   // az i-edik csomópont megkerülése (a település a busz bal keze felől marad), majd az i → i+1 sáv
        const c = cut[i], prev = chunks[(i + n - 1) % n], A = prev[prev.length - 1], B = chunks[i][0];
        if (c.town) {
          const a0 = Math.atan2(A.y - c.y, A.x - c.x), sweep = mod(a0 - Math.atan2(B.y - c.y, B.x - c.x), 2 * Math.PI), m = Math.ceil(sweep * c.r / K.STEP);
          for (let j = 1; j < m; j++) out.push({ x: c.x + Math.cos(a0 - sweep * j / m) * c.r, y: c.y + Math.sin(a0 - sweep * j / m) * c.r });
          arcs.push({ town: c.town, a0, sweep, r: c.r });
        }
        out.push(...chunks[i]);
      }
      let path = relaxLoop(smoothLoop(resampleLoop(out, K.STEP), 60, K.STEP), 100, K.STEP);
      const own = nodes.map(([ax, ay], i) => { const [bx, by] = nodes[(i + 1) % n]; return byId.get(`${ay === by ? 'e' : 's'}_${Math.min(ax, bx)}_${Math.min(ay, by)}`); });
      for (let it = 0; it < 6; it++) {   // a simítás a kanyarokban az úttestre húzhatja a sávot: a saját útjaitól a szükséges távolságra visszatoljuk
        const push = path.map((p) => { let vx = 0, vy = 0, need = 0; for (const q of own) { const b = boxOf(q); if (p.x < b.a - 150 || p.x > b.c + 150 || p.y < b.b - 150 || p.y > b.d + 150) continue;
          for (let j = 1; j < q.pts.length; j++) { const a = q.pts[j - 1], c = q.pts[j], ex = c.x - a.x, ey = c.y - a.y, u = Math.max(0, Math.min(1, ((p.x - a.x) * ex + (p.y - a.y) * ey) / (ex * ex + ey * ey || 1))), dx = p.x - a.x - ex * u, dy = p.y - a.y - ey * u, d = Math.hypot(dx, dy) || 1, m = Math.max(q.w / 2, 62) + K.LANE_HW + 12 - d; if (m > need) { need = m; vx = dx / d; vy = dy / d; } } }
          return { x: vx * need, y: vy * need }; });
        if (!push.some((v) => v.x || v.y)) break;
        const sp = smoothLoop(push, 60, K.STEP); path = path.map((p, i) => ({ x: p.x + sp[i].x * 1.6, y: p.y + sp[i].y * 1.6 }));
      }
      path = resampleLoop(path, K.STEP); path.push({ x: path[0].x, y: path[0].y });
      return { path, arcs };
    };
    // ---- költségtérkép a sínhez: 0 = tiltott, 1 = szabad, nagyobb = drága (út, buszsáv, elágazás közelében) ----
    const CELL = 60, GW = Math.round((ib.x1 - ib.x0) / CELL), GH = Math.round((ib.y1 - ib.y0) / CELL), cost = new Float32Array(GW * GH).fill(1);
    const paint = (x, y, r, f) => {
      const i0 = Math.max(0, Math.floor((x - r - ib.x0) / CELL)), i1 = Math.min(GW - 1, Math.floor((x + r - ib.x0) / CELL)), j0 = Math.max(0, Math.floor((y - r - ib.y0) / CELL)), j1 = Math.min(GH - 1, Math.floor((y + r - ib.y0) / CELL));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (Math.hypot(ib.x0 + (i + 0.5) * CELL - x, ib.y0 + (j + 0.5) * CELL - y) < r) { const q = j * GW + i; cost[q] = f === 0 || cost[q] === 0 ? 0 : Math.max(cost[q], f); }
    };
    const costAt = (x, y) => { const i = Math.floor((x - ib.x0) / CELL), j = Math.floor((y - ib.y0) / CELL); return i < 0 || j < 0 || i >= GW || j >= GH ? 0 : cost[j * GW + i]; };
    // ---- a buszvonalak nyomvonala és megállóhelyei ----
    const plans = [
      { id: 'busz0', name: 'BUSZ 1', color: '#f2c230', nodes: [[-2, -2], [-1, -2], [0, -2], [1, -2], [2, -2], [2, -1], [2, 0], [2, 1], [2, 2], [1, 2], [0, 2], [-1, 2], [-2, 2], [-2, 1], [-2, 0], [-2, -1]], stops: [[-2, -2], [0, -2], [2, -2], [2, 2], [0, 2], [-2, 2]], hubs: [[0, -2], [0, 2]] },
      { id: 'busz1', name: 'BUSZ 2', color: '#4fb8d8', nodes: [[0, 0], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]], stops: [[0, 0], [1, 1], [-1, 1]], hubs: [[1, 1], [-1, 1]] },
    ].map((p) => ({ ...p, geo: busPath(p.nodes) })).filter((p) => p.geo);
    for (const q of roads) for (const p of q.pts) paint(p.x, p.y, q.w / 2 + 95, 7);
    for (const p of plans) for (const q of p.geo.path) paint(q.x, q.y, 120, 7);
    for (let rx = C.ISLAND_MIN; rx <= C.ISLAND_MAX; rx++) for (let ry = C.ISLAND_MIN; ry <= C.ISLAND_MAX; ry++) { const g = regionAt(rx, ry); if (!g.town) paint(g.node.x, g.node.y, 430, 40); }   // elágazás közelében ne legyen átkelő
    for (const t of T) { paint(t.x, t.y, t.r + 330, 3); paint(t.x, t.y, t.r + 110, 0); }
    for (const c of circles) paint(c.x, c.y, c.r + 110, 0);
    { const b = beach(); if (b) for (let x = b.sand.x0; x <= b.sand.x1 + 60; x += 60) for (let y = b.sand.y0; y <= b.sand.y1; y += 60) paint(x, y, 120, 0); }
    for (let i = 0; i < GW; i++) for (let j = 0; j < GH; j++) if (i < 5 || j < 5 || i >= GW - 5 || j >= GH - 5) cost[j * GW + i] = 0;
    // ---- állomás: a korongon kívül, a körív érintőjén; az állomás menti ±STATION_HALF px szabad az úttól és akadálytól ----
    const trainRegs = [[0, -2], [1, -1], [2, 0], [1, 1], [0, 2], [-1, 1], [-2, 0], [-1, -1]], tts = trainRegs.map(([rx, ry]) => at(rx, ry)).filter(Boolean);
    const railSt = tts.map((t, i) => {
      const prev = tts[(i + tts.length - 1) % tts.length], next = tts[(i + 1) % tts.length], plan = plans.find((p) => p.hubs.some(([rx, ry]) => rx === t.rx && ry === t.ry));
      const arc = plans.flatMap((p) => p.geo.arcs).find((a) => a.town === t), R = arc ? arc.r + K.HUB_GAP : t.r + K.STATION_OUT;
      let best = null;
      for (let k = 0; k < 96; k++) {
        const th = k / 96 * 2 * Math.PI; if (arc) { const m = 190 / arc.r, d = mod(arc.a0 - th, 2 * Math.PI); if (d < m || d > arc.sweep - m) continue; }
        const x = t.x + Math.cos(th) * R, y = t.y + Math.sin(th) * R; let tx = -Math.sin(th), ty = Math.cos(th);
        if (tx * (next.x - prev.x) + ty * (next.y - prev.y) < 0) { tx = -tx; ty = -ty; }
        let bad = 0; for (let s = -K.STATION_HALF; s <= K.STATION_HALF; s += 46) { let near = Infinity; for (const q of roads) { const bx = boxOf(q); if (x < bx.a - 500 || x > bx.c + 500 || y < bx.b - 500 || y > bx.d + 500) continue; for (const p of q.pts) near = Math.min(near, Math.hypot(p.x - x - tx * s, p.y - y - ty * s) - q.w / 2); } if (near < 80) bad++; const co = costAt(x + tx * s, y + ty * s); if (co === 0 && Math.hypot(x + tx * s - t.x, y + ty * s - t.y) > t.r + 175) bad += 3; }
        const A = { x: x - tx * K.STATION_HALF, y: y - ty * K.STATION_HALF }, B = { x: x + tx * K.STATION_HALF, y: y + ty * K.STATION_HALF };
        const sc = bad * 3000 + dist2(prev, A) + dist2(B, next); if (!best || sc < best.sc) best = { sc, x, y, tx, ty, A, B, th, t, plan, arc };
      }
      return best;
    });
    // ---- a sín: útkereső az állomások között (16 irány, kupacos Dijkstra a célig), simítás ----
    const DIRS = []; for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) if ((i || j) && !(i % 2 === 0 && j % 2 === 0)) DIRS.push([i, j, Math.hypot(i, j)]);
    const cellOf = (p) => { let i = Math.floor((p.x - ib.x0) / CELL), j = Math.floor((p.y - ib.y0) / CELL); return j * GW + i; };
    const route = (P, Q) => {
      const s = cellOf(P), g = cellOf(Q), d = new Float32Array(GW * GH).fill(Infinity), via = new Int32Array(GW * GH).fill(-1), hk = [0], hv = [s], gi = g % GW, gj = (g - gi) / GW; d[s] = 0;
      const push = (k, v) => { let i = hk.length; hk.push(k); hv.push(v); while (i) { const p = (i - 1) >> 1; if (hk[p] <= k) break; hk[i] = hk[p]; hv[i] = hv[p]; i = p; } hk[i] = k; hv[i] = v; };
      const pop = () => { const v = hv[0], k = hk.pop(), w = hv.pop(), n = hk.length; if (n) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && hk[c + 1] < hk[c]) c++; if (hk[c] >= k) break; hk[i] = hk[c]; hv[i] = hv[c]; i = c; } hk[i] = k; hv[i] = w; } return v; };
      const done = new Uint8Array(GW * GH);
      while (hk.length) {
        const u = pop(); if (done[u]) continue; done[u] = 1; if (u === g) break; const ui = u % GW, uj = (u - ui) / GW;
        for (const [di, dj, l] of DIRS) { const i = ui + di, j = uj + dj; if (i < 0 || j < 0 || i >= GW || j >= GH) continue; const v = j * GW + i, m = (uj + (dj / 2 | 0)) * GW + ui + (di / 2 | 0);
          const cv = cost[v] || (v === g ? 1 : 0), cm = l > 1.5 ? cost[m] || (u === s ? 1 : 0) : cv; if (!cv || !cm) continue;
          const nd = d[u] + l * (cv + cm) / 2; if (nd < d[v]) { d[v] = nd; via[v] = u; push(nd + Math.hypot(i - gi, j - gj), v); } }
      }
      const out = []; if (via[g] < 0) return out; for (let v = via[g]; v !== s && v >= 0; v = via[v]) { const i = v % GW; out.unshift({ x: ib.x0 + (i + 0.5) * CELL, y: ib.y0 + ((v - i) / GW + 0.5) * CELL }); } return out;
    };
    const rough = []; for (let i = 0; i < railSt.length; i++) { const a = railSt[i], b = railSt[(i + 1) % railSt.length]; rough.push(a.A, { x: a.x, y: a.y }, a.B, ...route(a.B, b.A)); }
    const rail = relaxLoop(smoothLoop(resampleLoop(rough, K.STEP), 95, K.STEP), 160, K.STEP); rail.push({ x: rail[0].x, y: rail[0].y });
    // ---- a pályák metszései ----
    const cutsOf = (P, Pc, Q, Qc) => {   // két törtvonal metszéspontjai: { x, y, sp, sq, ap, aq }
      const out = [];
      for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i], x0 = Math.min(a.x, b.x), x1 = Math.max(a.x, b.x), y0 = Math.min(a.y, b.y), y1 = Math.max(a.y, b.y);
        for (let j = 1; j < Q.length; j++) { const c = Q[j - 1], d = Q[j]; if ((c.x < x0 && d.x < x0) || (c.x > x1 && d.x > x1) || (c.y < y0 && d.y < y0) || (c.y > y1 && d.y > y1)) continue;
          const dx = b.x - a.x, dy = b.y - a.y, ex = d.x - c.x, ey = d.y - c.y, D = dx * ey - dy * ex; if (!D) continue;
          const u = ((c.x - a.x) * ey - (c.y - a.y) * ex) / D, v = ((c.x - a.x) * dy - (c.y - a.y) * dx) / D; if (u < 0 || u >= 1 || v < 0 || v >= 1) continue;
          out.push({ x: a.x + dx * u, y: a.y + dy * u, sp: Pc[i - 1] + dist2(a, b) * u, sq: Qc[j - 1] + dist2(c, d) * v, ap: Math.atan2(dy, dx), aq: Math.atan2(ey, ex) }); } }
      return out;
    };
    // a keresztezés mértani adatai: half = a pálya mentén a foglalt fél hossz (a W széles keresztező fölött), stop = a megállóvonal a keresztező mentén
    const zone = (ap, aq, trackHw, crossHw) => { const sn = Math.max(0.35, Math.abs(Math.sin(ap - aq))), cs = Math.abs(Math.cos(ap - aq)); return { half: (crossHw + trackHw * cs) / sn, stop: (trackHw + crossHw * cs) / sn + K.STOP_GAP }; };
    // ---- vonat: menetrend ----
    const railCum = loopCum(rail), railLen = railCum[railCum.length - 1];
    const rs = railSt.map((q) => ({ town: q.t.name, s: nearestS(rail, railCum, q), hub: !!q.plan, to: q.t })).sort((a, b) => a.s - b.s);
    const mkLine = (o) => {
      const P = o.path, n = o.stops.length;
      const stops = o.stops.map((q) => { const p = arcAt(P, o.cum, q.s); return Object.freeze({ x: p.x, y: p.y, a: p.a, town: q.town, s: q.s, hub: !!q.hub, side: (q.to.x - p.x) * -Math.sin(p.a) + (q.to.y - p.y) * Math.cos(p.a) < 0 ? -1 : 1 }); });
      const tStart = stops.map((_, i) => o.segs.find((g) => g.stop === i).t0), tEnd = stops.map((_, i) => o.segs.find((g) => g.stop === i).t1);
      const line = { ...o, loop: true, stops: Object.freeze(stops), tStart: Object.freeze(tStart), tEnd: Object.freeze(tEnd), segs: Object.freeze(o.segs.map(Object.freeze)), dwell: K.DWELL, fleet: o.offs.length, phase: 0, n };
      P.forEach(Object.freeze); Object.freeze(P); Object.freeze(o.cum); Object.freeze(o.offs); lines.push(Object.freeze(line)); return line;
    };
    let train = null;
    if (rs.length >= 3) {
      const segs = []; let t = 0;
      rs.forEach((q, i) => { segs.push({ t0: t, t1: t += K.DWELL, s0: q.s, d: 0, stop: i }); const d = mod(rs[(i + 1) % rs.length].s - q.s, railLen), T = moveT(d, K.TRAIN_SPEED, K.TRAIN_ACCEL); segs.push({ t0: t, t1: t += T, s0: q.s, d, stop: -1 }); });
      train = mkLine({ id: 'vonat0', kind: 'vonat', name: 'VONAT', color: '#d6342b', path: rail, cum: railCum, len: railLen, stops: rs, segs, period: t, speed: K.TRAIN_SPEED, accel: K.TRAIN_ACCEL, cars: K.TRAIN_CARS, w: 2 * K.RAIL_HW, offs: Array.from({ length: K.TRAIN_FLEET }, (_, k) => k * t / K.TRAIN_FLEET) });
    }
    // a line járművei által lefoglalt idő-ablakok az s ív körüli ±half szakaszon (body = a jármű fél hossza)
    const windows = (line, s, half, body, lead, tail) => Object.freeze(line.offs.map((o) => { const a = phaseAtS(line, s - half - body, true), b = a + mod(phaseAtS(line, s + half + body, false) - a, line.period); return Object.freeze({ on: mod(a - o - lead, line.period), len: b - a + lead + tail }); }));
    // ---- átkelők: sín × út, sín × buszsáv ----
    const laneOn = (g, side) => plans.some((p) => p.geo.path.some((q) => { const dx = q.x - g.x, dy = q.y - g.y, l = dx * Math.cos(g.a) + dy * Math.sin(g.a), h = (-dx * Math.sin(g.a) + dy * Math.cos(g.a)) * side; return Math.abs(l) < 90 && h > g.w / 2 - 10 && h < g.w / 2 + 90; }));
    const addGate = (o) => {   // arms: minden belépő oldalon egy kar: a tövétől (jobb szél) az út közepéig; { x, y, a (a kar iránya), len, dir }
      const c = Math.cos(o.a), s = Math.sin(o.a), at2 = (al, la) => ({ x: o.x + c * al - s * la, y: o.y + s * al + c * la }), arms = [];
      for (const dir of o.road ? [1, -1] : [1]) { const ext = o.road && o.kind === 'vonat' ? (laneOn(o, dir) ? K.LANE_OFF + K.LANE_HW : 0) : 0, edge = o.w / 2 + ext + 9; let p = at2(-dir * o.stop, dir * edge), a = o.a;
        if (o.road) { const P = byId.get(o.road).pts, cu = loopCum(P), q = arcAt(P, cu, Math.max(1, Math.min(cu[cu.length - 1] - 1, o.rs - dir * o.stop))); a = q.a; p = { x: q.x - Math.sin(a) * dir * edge, y: q.y + Math.cos(a) * dir * edge }; }   // a kanyarodó úthoz igazítva
        arms.push(Object.freeze({ x: p.x, y: p.y, a: a - dir * Math.PI / 2, len: o.road ? edge - 4 : edge + o.w / 2, dir, ext })); }
      gates.push(Object.freeze({ ...o, arms: Object.freeze(arms) }));
    };
    const planCum = plans.map((p) => loopCum(p.geo.path)), holds = plans.map(() => []);
    if (train) {
      let n = 0;
      for (const q of roads) for (const c of cutsOf(rail, railCum, q.pts, loopCum(q.pts))) {
        const z = zone(c.ap, c.aq, K.RAIL_HW, q.w / 2);
        addGate({ id: `sor_${n++}`, kind: 'vonat', x: c.x, y: c.y, a: c.aq, ta: c.ap, road: q.id, rs: c.sq, w: q.w, stop: z.stop, period: train.period, wins: windows(train, c.sp, z.half, TRAIN_LEN / 2, K.GATE_LEAD, K.GATE_TAIL) });
      }
      const onRoads = gates.slice();
      plans.forEach((p, i) => { for (const c of cutsOf(rail, railCum, p.geo.path, planCum[i])) {   // a buszsáv saját átkelője; ha közvetlenül az úté mellett van, az ottani hosszabb kar zárja (joined)
        const z = zone(c.ap, c.aq, K.RAIL_HW, K.LANE_HW), g = onRoads.find((r) => Math.hypot(r.x - c.x, r.y - c.y) < 260 && r.arms.some((m) => m.ext && Math.cos(r.a - c.aq) * m.dir > 0.7));
        const stop = g ? Math.max(z.stop, g.stop + 25) : z.stop, wins = windows(train, c.sp, z.half, TRAIN_LEN / 2, K.GATE_LEAD, K.GATE_TAIL + 0.5);
        holds[i].push({ s: c.sq, stop, wins });
        addGate({ id: `sor_${n++}`, kind: 'vonat', x: c.x, y: c.y, a: c.aq, ta: c.ap, road: null, joined: !!g, w: 2 * K.LANE_HW, stop, period: train.period, wins });
      } });
    }
    // ---- busz: megállók és a sorompókhoz igazított menetrend ----
    const H = train ? train.period / K.TRAIN_FLEET : 60;
    plans.forEach((p, i) => {
      const path = p.geo.path, cum = planCum[i], len = cum[cum.length - 1];
      const stops = p.stops.map(([rx, ry]) => {
        const t = at(rx, ry), arc = p.geo.arcs.find((a) => a.town === t); if (!t || !arc) return null;
        const st = p.hubs.some((h) => h[0] === rx && h[1] === ry) ? railSt.find((q) => q.t === t) : null;
        if (st) {   // átszálló: a vonat megállójától ~140 px-re a sáv mentén, a sorompótól és úttól távolabbi oldalon
          const s0 = nearestS(path, cum, st), sc = (s) => { const q = arcAt(path, cum, s); let m = Infinity; for (const r of roads) for (const e of r.pts) m = Math.min(m, dist2(e, q) - r.w / 2); return m; }, a = mod(s0 - 140, len), b = mod(s0 + 140, len);
          return { town: t.name, s: sc(a) >= sc(b) ? a : b, hub: true, to: st };
        }
        let best = null;
        for (let u = 0.1; u <= 0.901; u += 0.05) {   // a kerülő ív közepe táján, az úttól és a sorompótól távol
          const th = arc.a0 - arc.sweep * u, s = nearestS(path, cum, { x: t.x + Math.cos(th) * arc.r, y: t.y + Math.sin(th) * arc.r }), q = arcAt(path, cum, s); let near = Infinity;
          for (const r of roads) for (const e of r.pts) near = Math.min(near, dist2(e, q) - r.w / 2); for (const h of holds[i]) near = Math.min(near, Math.abs(h.s - s) - 200);
          const sc = Math.abs(u - 0.5) * 100 + Math.max(0, 130 - near) * 5; if (!best || sc < best.sc) best = { sc, s };
        }
        return { town: t.name, s: best.s, hub: false, to: t };
      }).filter(Boolean).sort((a, b) => a.s - b.s);
      const V = K.BUS_SPEED, A = K.BUS_ACCEL, B = K.BUS_HL;
      const blocked = (h, a, b) => h.wins.some((w) => { const e = w.len + K.OPEN_T, x = mod(w.on - a, train.period); return x < b - a || x + e > train.period; });   // az [a, b] áthaladás közben tilos-e
      // átszálló: a busz megvárja a vonatot (ADR-0062): legalább MEET mp-ig egyszerre állnak ott
      const trainAt = stops.map((q) => (q.hub ? mod(train.tStart[train.stops.findIndex((r) => r.town === q.town)], H) : -1)), meet = (k, t) => { const a = t - K.DWELL + K.MEET; return trainAt[k] < 0 ? 0 : a + mod(trainAt[k] - a, H) + K.MEET; };
      const sim = (t0, extra) => {   // egy kör: megálló → (sorompónál várakozás) → megálló …
        const segs = []; let t = t0, held = 0;
        for (let k = 0; k < stops.length; k++) {
          const S0 = stops[k].s, D = mod(stops[(k + 1) % stops.length].s - S0, len), hs = holds[i].map((h) => ({ ...h, d: mod(h.s - S0, len) })).filter((h) => h.d < D).sort((a, b) => a.d - b.d);
          segs.push({ t0: t - t0, t1: (t = Math.max(t + K.DWELL + extra, meet(k, t))) - t0, s0: S0, d: 0, stop: k });
          let x = 0;
          for (let guard = 0; x < D - 1e-6 && guard < 20; guard++) {
            let goal = D;
            for (let ch = true; ch;) { ch = false; for (const h of hs) { const a = h.d - h.stop - B - 6, b = h.d + h.stop + B; if (a < x - 1 || a >= goal - 1e-6) continue;
              const T0 = moveInv(goal - x, V, A, Math.max(0, a - x)), T1 = moveInv(goal - x, V, A, Math.min(goal, b) - x);
              if (blocked(h, t + T0, t + T1)) { goal = a; ch = true; break; } } }
            if (goal - x < 1.5) { segs.push({ t0: t - t0, t1: (t += 0.5) - t0, s0: S0 + x, d: 0, stop: -1 }); held += 0.5; guard--; if (held > 200) return null; continue; }
            const T = moveT(goal - x, V, A); segs.push({ t0: t - t0, t1: (t += T) - t0, s0: S0 + x, d: goal - x, stop: -1 }); x = goal;
          }
        }
        return { segs, lap: t - t0, held };
      };
      let best = null;
      for (let f = 0; f < 12; f++) {
        const t0 = f * H / 12; let r = sim(t0, 0); if (!r) continue; const n = Math.max(2, Math.ceil(r.lap / H - 1e-6)); let extra = 0;
        for (let k = 0; k < 10; k++) { const e = extra + (n * H - r.lap) / stops.length * 0.7, q = sim(t0, e); if (!q || q.lap > n * H) break; extra = e; r = q; }
        const rest = n * H - r.lap, sc = n * 1000 + r.held * 2 + rest; if (!best || sc < best.sc) best = { sc, t0, r, n, rest };
      }
      const per = best.n * H, segs = best.r.segs.map((g, k) => (k ? { ...g, t0: g.t0 + best.rest, t1: g.t1 + best.rest } : { ...g, t1: g.t1 + best.rest })), F = Math.min(best.n, Math.max(K.BUS_FLEET, Math.round(per / 95)));
      // a maradékidő az első megállóban telik: a kör az induláshoz képest korábban kezdődik
      const offs = Array.from({ length: F }, (_, k) => mod(Math.round(k * best.n / F) * H - best.t0 + best.rest, per));
      const line = mkLine({ id: p.id, kind: 'bus', name: p.name, color: p.color, path, cum, len, stops, segs, period: per, speed: V, accel: A, cars: 1, w: 2 * K.BUS_HW, offs });
      let n = 0;
      for (const q of roads) for (const c of cutsOf(path, cum, q.pts, loopCum(q.pts))) {   // a buszsáv keresztezi az utat: villogó piros az autóknak, a busz elsőbbségben
        const z = zone(c.ap, c.aq, K.LANE_HW, q.w / 2);
        addGate({ id: `${p.id}_at_${n++}`, kind: 'busz', x: c.x, y: c.y, a: c.aq, ta: c.ap, road: q.id, rs: c.sq, w: q.w, stop: z.stop, period: per, wins: windows(line, c.sp, z.half, B, K.BUS_LEAD, 0.3) });
      }
    });
    // ---- a pályák rácsa (onTracks): fa, tábla, parkoló jármű ne kerüljön rájuk ----
    const grid = new Map();
    for (const l of lines) for (const p of l.path) { const k = Math.floor(p.x / 100) * 4096 + Math.floor(p.y / 100), v = { x: p.x, y: p.y, hw: l.kind === 'bus' ? K.LANE_HW : K.RAIL_HW }; if (grid.has(k)) grid.get(k).push(v); else grid.set(k, [v]); }
    trackGrid = grid;
    return (transitCache = Object.freeze({ lines: Object.freeze(lines), gates: Object.freeze(gates) }));
  }
  let trackGrid = null;
  // a (x, y) a sín / buszsáv szélétől pad px-en belül van-e (pad ≤ 150)
  function onTracks(x, y, pad = 0) {
    transit(); const i = Math.floor(x / 100), j = Math.floor(y / 100);
    const n = pad > 60 ? 2 : 1;
    for (let a = i - n; a <= i + n; a++) for (let b = j - n; b <= j + n; b++) { const c = trackGrid.get(a * 4096 + b); if (c) for (const p of c) if (Math.hypot(p.x - x, p.y - y) < p.hw + pad + 2) return true; }
    return false;
  }
  const nearGate = (x, y) => transit().gates.some((g) => g.road && Math.hypot(g.x - x, g.y - y) < g.stop + 230);   // az átkelő előtt / után nem parkol jármű (dugót okozna)
  const nearStation = (x, y) => transit().lines.some((l) => l.stops.some((q) => Math.hypot(q.x - x, q.y - y) < (l.kind === 'bus' ? 90 : 190)));   // a peron és az állomásépület helye
  const gatesIn = (x, y, r) => transit().gates.filter((g) => Math.hypot(g.x - x, g.y - y) <= r);
  // az átkelő állapota: { red: tilos (villog), arm: 0 nyitva … 1 zárva, blink: melyik lámpa ég (0 / 1), left: mp a nyílásig, since: mp a pirosra váltás óta }
  function gateState(g, t) {
    let red = false, arm = 0, left = 0, since = 0;
    for (const w of g.wins) {
      const u = mod(t - w.on, g.period);
      if (u < w.len) { red = true; since = Math.max(since, u); left = Math.max(left, w.len - u); arm = Math.max(arm, Math.min(1, Math.max(0, (u - TRANSIT.ARM_DELAY) / TRANSIT.ARM_T))); }
      else if (u < w.len + TRANSIT.OPEN_T) arm = Math.max(arm, 1 - (u - w.len) / TRANSIT.OPEN_T);
    }
    return { red, arm: g.kind === 'vonat' ? arm : 0, blink: Math.floor(mod(t, 1000) * 2) % 2, left, since };
  }
  // hány mp múlva áll a vonal valamelyik járműve a idx-edik megállónál (0 = most áll ott)
  function transitNext(line, idx, t) {
    let best = Infinity;
    for (let k = 0; k < line.fleet; k++) { const ph = vehPhase(line, k, t); if (ph >= line.tStart[idx] && ph < line.tEnd[idx]) return 0; best = Math.min(best, mod(line.tStart[idx] - ph, line.period)); }
    return best;
  }
  // a k-adik jármű a t időben: { x, y, a (a közepe), at: −1 | megálló, next: a következő megálló, held: sorompónál vár, u 0..1, wait (mp az indulásig / érkezésig), s (ív px), v (px/mp) }
  function transitAt(line, k, t) {
    const ph = vehPhase(line, k, t), g = segAt(line, ph), s = mod(segS(line, g, ph), line.len), p = arcAt(line.path, line.cum, s), n = line.stops.length;
    let i = n - 1; while (i > 0 && line.tStart[i] > ph) i--;
    const next = (i + 1) % n, wait = g.stop >= 0 ? line.tEnd[i] - ph : mod(line.tStart[next] - ph, line.period);
    const v = g.d ? (segS(line, g, Math.min(g.t1, ph + 0.05)) - segS(line, g, Math.max(g.t0, ph - 0.05))) / 0.1 : 0;
    return { x: p.x, y: p.y, a: p.a, at: g.stop, next, held: !g.d && g.stop < 0, dir: 1, u: s / line.len, wait, s, v };
  }
  // --- vadak a vonat és a busz előtt (ADR-0058): róka, őz, nyúl átszalad a pályán; a jármű hátralévő távolsága vezérli, így sosem éri el őket ---
  const HOP_H = 220, HOP_IN = 2.3, HOP_T = 0.65;          // a futás fél-hossza a pálya két oldalán (px); ennyi mp-cel a jármű eleje előtt indul, illetve ér középre (onnan megijedve, gyorsabban szalad el)
  const hopMid = (line) => (line.kind === 'bus' ? TRANSIT.BUS_HL : TRAIN_LEN / 2) + HOP_T * line.speed;   // ekkora távolságban (a jármű közepétől) ér az állat a pálya közepére
  const hopReach = (line) => (line.kind === 'bus' ? TRANSIT.BUS_HL : TRAIN_LEN / 2) + HOP_IN * line.speed;
  const hopFree = (x, y, near) => inIsland(x, y, 30) && !isleOnRoad(x, y) && (near || !onTracks(x, y, 6)) && !inBeachSand(x, y, 10) && !isleCirclesIn(x, y, 6).length && !isleInWater(x, y, -10) && !isleBaseTrees(x, y, 22).length && !isleHousesIn(x, y, 200).some((h) => Math.abs(x - h.x) < h.w / 2 + 16 && Math.abs(y - h.y) < h.h / 2 + 16);
  // a pálya gap hosszú szakaszokra van osztva, mindegyiken legfeljebb egy hely: { s, x, y, a, side } vagy null. side: 0 = mindkét oldal szabad (átszalad), ±1 = csak az az oldal
  // (kiugrik a pályára, és visszafut). Szakaszonként, csak akkor számoljuk, amikor jármű közelít (induláskor nem terhel).
  const hopGap = (line) => (line.kind === 'bus' ? 1300 : 1600), hopCount = (line) => Math.floor(line.len / hopGap(line)), hopSpots = new Map();
  function animalSpot(line, i) {
    const key = line.id + '|' + i; if (hopSpots.has(key)) return hopSpots.get(key);
    const reach = hopReach(line), rest = line.segs.filter((g) => !g.d).map((g) => mod(g.s0, line.len)), G = hopGap(line); let out = null, half = null;
    for (let s = i * G; s < (i + 1) * G - 700 && !out; s += 60) {
      if (rest.some((q) => mod(s - q, line.len) < reach + 5 || mod(q - s, line.len) < 260)) continue;   // közben nem állhat meg a jármű
      const p = arcAt(line.path, line.cum, s), cam = arcAt(line.path, line.cum, mod(s - hopMid(line) - 130, line.len)), off = Math.atan2(p.y - cam.y, p.x - cam.x) - cam.a; if (Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) > 0.24) continue;   // a fülkéből (rideview.js RIDE_BACK) nézve a kép közepén legyen
      const okOn = (m) => { for (let d = 0; d <= HOP_H; d += 20) for (const e of [0, -22, 22]) if (!hopFree(p.x - Math.sin(p.a) * d * m + Math.cos(p.a) * e, p.y + Math.cos(p.a) * d * m + Math.sin(p.a) * e, d < 60)) return false; return true; };
      const leg = (m) => okOn(m) && !!hopLeg(line, { s, x: p.x, y: p.y, a: p.a }, m), a = leg(1), b = leg(-1); if (a && b) out = Object.freeze({ s, x: p.x, y: p.y, a: p.a, side: 0 }); else if ((a || b) && !half) half = Object.freeze({ s, x: p.x, y: p.y, a: p.a, side: a ? 1 : -1 });
    }
    out = out || half; hopSpots.set(key, out); return out;
  }
  // a vonal helyei, amik az (x, y) körüli R sugárba eshetnek (csak ezeket számoljuk ki)
  function hopSpotsNear(line, x, y, R) {
    const out = [], G = hopGap(line); for (let i = 0; i < hopCount(line); i++) { const p = arcAt(line.path, line.cum, (i + 0.5) * G); if (Math.hypot(p.x - x, p.y - y) > R + G / 2 + 60) continue; const q = animalSpot(line, i); if (q) out.push(q); }
    return out;
  }
  const hopLeg = (line, q, m) => groveLeg(`${line.id}@${Math.round(q.s)}`, q.x - Math.sin(q.a) * HOP_H * m, q.y + Math.cos(q.a) * HOP_H * m, q.a, m);   // a pályától HOP_H px-re a ligetig (ADR-0062)
  const HOP_V_IN = 135, HOP_V_OUT = 260;                  // a ligettől a pályáig / a pályától a ligetig (px/mp): a pálya menti futás sebességéhez illik
  // az épp futó állatok az (x, y) körüli r sugárban: [{ id, x, y, a, kind, hop, k (0..1), side, back, alpha, leg, step, line, n (jármű) }]; tiszta függvény.
  // A pálya HOP_H px-es körzetében a jármű hátralévő távolsága vezérli (k), előtte a ligetből jön (leg 'be'), utána a ligetig fut ('ki').
  function transitAnimals(t, x, y, r) {
    const out = [];
    for (const line of transit().lines) { const front = line.kind === 'bus' ? TRANSIT.BUS_HL : TRAIN_LEN / 2, reach = hopReach(line), c = hopMid(line), G = hopGap(line);
      for (const q of hopSpotsNear(line, x, y, r + GROVE.MAX + HOP_H)) {
        const i = Math.floor(q.s / G), p0 = phaseAtS(line, q.s - reach), p1 = p0 + mod(phaseAtS(line, q.s - front) - p0, line.period);   // ekkor ér a jármű a hely elé / a helyhez
        for (let n = 0; n < line.fleet; n++) {
          const T = t + line.phase + line.offs[n], lap = Math.round((T - (p0 + p1) / 2) / line.period), u = T - lap * line.period, sh = strHash(line.id) + i * 131 + n * 17, w0 = rand01(sh, lap, 94), kind = w0 < 0.4 ? 'nyul' : w0 < 0.7 ? 'oz' : 'roka';
          const back = q.side !== 0, side = q.side || (rand01(sh, lap, 95) < 0.5 ? 1 : -1), tx = Math.cos(q.a), ty = Math.sin(q.a), id = `${line.id}|${i}|${n}`;
          for (let m = 0; m < (kind === 'nyul' ? 2 : 1); m++) {   // a nyulak párban ugrálnak
            const base = { id: `${id}|${m}|${lap}`, kind, moving: true, side, back, line, n }, ZF = 6 * Math.PI;
            const at = (k) => { const w = back ? Math.abs(2 * k - 1) : 2 * k - 1, dir = back && k < 0.5 ? -1 : 1, lat = side * (HOP_H * w + (back ? m * 26 : -m * 34)), al = kind === 'nyul' ? 14 * Math.sin(ZF * k + m) + m * 16 : 0, dl = 2 * HOP_H * side * dir, da = kind === 'nyul' ? 14 * ZF * Math.cos(ZF * k + m) : 0; return { x: q.x - ty * lat + tx * al, y: q.y + tx * lat + ty * al, a: Math.atan2(dl * tx + da * ty, -dl * ty + da * tx) }; };
            if (u > p0 && u < p1) {
              const D = mod(q.s - transitAt(line, n, t).s, line.len), k = Math.max(0, Math.min(1, D > c ? 0.5 * (reach - D) / (reach - c) : 1 - 0.5 * (D - front) / (c - front)));
              out.push({ ...base, ...at(k), hop: kind === 'oz' ? Math.abs(Math.sin(Math.PI * k * 2 * HOP_H / 90)) : kind === 'nyul' ? 0.5 * Math.abs(Math.sin(ZF * 1.5 * k + m)) : 0, k, alpha: 1, leg: 'at', step: k * 40 }); continue;
            }
            const inn = u <= p0, d = inn ? (p0 - u) * HOP_V_IN : (u - p1) * HOP_V_OUT, g = hopLeg(line, q, inn && !back ? -side : side); if (!g || d >= g.len) continue;
            const e = at(inn ? 0 : 1), f = 1 - d / g.len, z = legAt(g, d, !inn), h = kind === 'oz' ? Math.abs(Math.sin(Math.PI * d / 90)) : kind === 'nyul' ? 0.5 * Math.abs(Math.sin(d / 26 + m)) : 0;
            out.push({ ...base, ...z, x: z.x + (e.x - g.x0) * f, y: z.y + (e.y - g.y0) * f, hop: h, k: inn ? 0 : 1, leg: inn ? 'be' : 'ki', step: inn ? -d / 11 : 40 + d / 11 });
          }
        }
      } }
    return out.filter((q) => Math.hypot(q.x - x, q.y - y) <= r + 100);
  }
  // a szerelvény kocsijai hátulról előre: [{ x, y, a, loco }] – mindegyik a sínen, a két forgóváza közti húr irányában
  function transitCars(line, k, t) {
    const { s } = transitAt(line, k, t), out = [], P = TRANSIT.CAR_LEN + TRANSIT.CAR_GAP, B = line.kind === 'bus' ? 45 : 32;
    for (let c = 0; c < line.cars; c++) { const m = s + (c - (line.cars - 1) / 2) * P, a = arcAt(line.path, line.cum, m - B), b = arcAt(line.path, line.cum, m + B); out.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, a: Math.atan2(b.y - a.y, b.x - a.x), loco: c === line.cars - 1 }); }
    return out;
  }

  // --- fordulók a zsákutcák végén (ADR-0054): kör alakú burkolat, amin az autó körbemegy és visszatér a forgalomba ---
  // Minden szigeti út mindkét végére: null = más útba csatlakozik, 'zsak' = zsákutca, ahol nincs hely fordulónak (oda autó ne menjen),
  // különben a forduló: { id, road, end (0 = az út eleje, 1 = a vége), x, y, r (burkolat), rho (az autó íve), cut (ennyivel az út vége előtt kanyarodik ki), pts }.
  const TURN = Object.freeze({ R: [120, 110, 100, 92, 86], SHIFT: [0.5, 0.2, -0.3, -0.8, -1.3, -1.8], EDGE: 38, LANE: 31 });
  let turnMap = null, turnList = null;
  function turnPath(x, y, ux, uy, rho, A) {                // a sávból (a haladási irány jobb oldala) kikanyarodva körbe, vissza a szemközti sávba
    const out = [], W0 = (u, v) => out.push(Object.freeze({ x: x + ux * u - uy * v, y: y + uy * u + ux * v })), q = rho * Math.SQRT1_2, L = TURN.LANE, h = (A - q) * 0.5;
    const bez = (p) => { for (let i = 0; i < 8; i++) { const t = i / 8, k = 1 - t, c = [k * k * k, 3 * k * k * t, 3 * k * t * t, t * t * t]; W0(c.reduce((s, w, j) => s + w * p[j][0], 0), c.reduce((s, w, j) => s + w * p[j][1], 0)); } };
    bez([[-A, L], [-A + h, L], [-q - h * 0.7, q - h * 0.7], [-q, q]]);
    for (let i = 0; i <= 24; i++) { const a = 0.75 * Math.PI - i / 24 * 1.5 * Math.PI; W0(rho * Math.cos(a), rho * Math.sin(a)); }
    const n = out.length; bez([[-A, -L], [-A + h, -L], [-q - h * 0.7, -q + h * 0.7], [-q, -q]]);
    out.push(...out.splice(n).reverse());
    return Object.freeze(out);
  }
  function turnFits(x, y, r, road, roads) {
    if (roundsIn(x, y, r + 40).length) return false;
    if (!inIsland(x, y, r + 80) || inBeachSand(x, y, r + 10)) return false;
    if (isleHousesIn(x, y, r + 400).some((h) => Math.hypot(Math.max(Math.abs(h.x - x) - h.w / 2, 0), Math.max(Math.abs(h.y - y) - h.h / 2, 0)) < r + 5)) return false;
    if (isleCirclesIn(x, y, r + 20).length || isleLightsIn(x, y, r + 70).length || isleSignsIn(x, y, r + 10).some((s) => Math.hypot(s.x - x, s.y - y) < r + 8) || isleZebrasIn(x, y, r + 30).length) return false;
    if (gatesIn(x, y, r + 160).length || nearStation(x, y)) return false;
    for (let k = 0; k < 16; k++) for (const f of [0.5, 1]) if (onTracks(x + Math.cos(k * Math.PI / 8) * r * f, y + Math.sin(k * Math.PI / 8) * r * f, 14)) return false;
    return roads.every((o) => { if (o === road) return true; for (let i = 1; i < o.pts.length; i++) if (segDist(x, y, o.pts[i - 1], o.pts[i]) < r + o.w / 2 + 6) return false; return true; });
  }
  const segDist = (x, y, a, b) => { const vx = b.x - a.x, vy = b.y - a.y, l = vx * vx + vy * vy, u = l ? Math.max(0, Math.min(1, ((x - a.x) * vx + (y - a.y) * vy) / l)) : 0; return Math.hypot(x - a.x - vx * u, y - a.y - vy * u); };
  function buildTurns() {
    turnMap = new Map(); const c = (ISLE.x0 + ISLE.x1) / 2, list = [], all = isleRoadsNear(c, (ISLE.y0 + ISLE.y1) / 2, ISLE.x1 - ISLE.x0);
    for (const road of all) for (const end of [0, 1]) {
      const P = road.pts, e = end ? P[P.length - 1] : P[0], p = end ? P[P.length - 2] : P[1], l = Math.hypot(e.x - p.x, e.y - p.y) || 1, ux = (e.x - p.x) / l, uy = (e.y - p.y) / l, near = isleRoadsNear(e.x, e.y, 600);
      if (near.some((o) => o !== road && o.pts.some((q, i) => i && segDist(e.x, e.y, o.pts[i - 1], q) <= 3))) continue;   // csatlakozás
      let t = 'zsak';
      find: for (const r of TURN.R) for (const s of TURN.SHIFT) {
        const x = e.x + ux * r * s, y = e.y + uy * r * s; if (!turnFits(x, y, r, road, near) || list.some((o) => Math.hypot(o.x - x, o.y - y) < o.r + r + 20)) continue;
        const rho = r - TURN.EDGE, A = rho * Math.SQRT1_2 + 60, cut = A - r * s; if (cut < 0) continue;
        t = Object.freeze({ id: `f_${road.id}_${end}`, road: road.id, end, x, y, r, rho, cut, ux, uy, pts: turnPath(x, y, ux, uy, rho, A) }); list.push(t); break find;
      }
      turnMap.set(road.id + '|' + end, t);
    }
    turnList = Object.freeze(list);
  }
  function roadEnd(road, end) { if (!turnMap) buildTurns(); return turnMap.get(road.id + '|' + end) || null; }
  function turnsIn(x, y, r) { if (!turnList) buildTurns(); return turnList.filter((t) => Math.hypot(t.x - x, t.y - y) < r + t.r); }
  const inTurn = (x, y, pad = 0) => turnsIn(x, y, pad).length > 0 || roundsIn(x, y, pad).length > 0;

  // ---- körforgalmak (ADR-0057): országúti és városi kereszteződésekben, ahol elférnek (ház, sín, tó nem mozdul miattuk) ----
  // { id: 'k_<n>', x, y, r (burkolat), rho (az autó íve), isle (a középső sziget), basin (a szökőkút medencéje), delta, cut (ennyire a középponttól ér véget / kezdődik az út sávja),
  //   town (név vagy null), seed, arms: [{ ang, roads: [{ id, out (±1: az út kifelé vezető iránya), s (ívhossz a cut távolságban) }] }] }. Haladás: csökkenő szög felé, a szigetet balról hagyva el.
  const ROUND = Object.freeze({ R_UT: [170, 150, 135, 125], R_VAROS: [135, 128, 122], EDGE: 38, KERB: 38, GAP: 620, MAX_UT: 6 });
  let roundList = null; const roundRoads = new Map();
  const lens = (P) => { const c = [0]; for (let i = 1; i < P.length; i++) c.push(c[i - 1] + Math.hypot(P[i].x - P[i - 1].x, P[i].y - P[i - 1].y)); return c; };
  function roadJunctions(roads) {                          // az utak közös pontjai: [{ x, y, roads: Set }]
    const X = [];
    for (let i = 0; i < roads.length; i++) for (let j = i + 1; j < roads.length; j++) {
      const A = roads[i].pts, B = roads[j].pts;
      for (let a = 1; a < A.length; a++) for (let b = 1; b < B.length; b++) {
        const p = A[a - 1], q = A[a], c = B[b - 1], d = B[b];
        if (Math.max(p.x, q.x) + 5 < Math.min(c.x, d.x) || Math.max(c.x, d.x) + 5 < Math.min(p.x, q.x) || Math.max(p.y, q.y) + 5 < Math.min(c.y, d.y) || Math.max(c.y, d.y) + 5 < Math.min(p.y, q.y)) continue;
        const rx = q.x - p.x, ry = q.y - p.y, sx = d.x - c.x, sy = d.y - c.y, D = rx * sy - ry * sx; if (Math.abs(D) < 1e-6) continue;
        const u = ((c.x - p.x) * sy - (c.y - p.y) * sx) / D, v = ((c.x - p.x) * ry - (c.y - p.y) * rx) / D; if (u < -0.02 || u > 1.02 || v < -0.02 || v > 1.02) continue;
        const x = p.x + rx * u, y = p.y + ry * u; let n = X.find((k) => Math.hypot(k.x - x, k.y - y) < 60); if (!n) X.push(n = { x, y, roads: new Set() });
        n.roads.add(roads[i]); n.roads.add(roads[j]);
      }
    }
    return X;
  }
  function roundArms(n, cut) {                             // a karok a cut távolságban; null, ha két kar túl közel van egymáshoz vagy kevesebb mint 3
    const arms = [];
    for (const road of n.roads) {
      const P = road.pts, cum = lens(P);
      for (let i = 1; i < P.length; i++) {
        const a = P[i - 1], b = P[i], da = Math.hypot(a.x - n.x, a.y - n.y), db = Math.hypot(b.x - n.x, b.y - n.y); if ((da < cut) === (db < cut)) continue;
        let lo = 0, hi = 1; for (let k = 0; k < 24; k++) { const m = (lo + hi) / 2, d = Math.hypot(a.x + (b.x - a.x) * m - n.x, a.y + (b.y - a.y) * m - n.y); if ((d < cut) === (da < cut)) lo = m; else hi = m; }
        const x = a.x + (b.x - a.x) * lo, y = a.y + (b.y - a.y) * lo, ang = Math.atan2(y - n.y, x - n.x), one = Object.freeze({ id: road.id, w: road.w, out: da < cut ? 1 : -1, s: cum[i - 1] + (cum[i] - cum[i - 1]) * lo });
        const arm = arms.find((q) => Math.abs(Math.atan2(Math.sin(q.ang - ang), Math.cos(q.ang - ang))) < 0.35); if (arm) arm.roads.push(one); else arms.push({ ang, roads: [one] });
      }
    }
    arms.sort((p, q) => p.ang - q.ang); let sep = 9;
    arms.forEach((p, i) => { const q = arms[(i + 1) % arms.length]; sep = Math.min(sep, i + 1 < arms.length ? q.ang - p.ang : q.ang + 2 * Math.PI - p.ang); });
    return arms.length >= 3 && sep > 1.15 ? { arms, sep } : null;
  }
  function buildRounds() {
    roundList = []; const c = (ISLE.x0 + ISLE.x1) / 2, roads = isleRoadsNear(c, (ISLE.y0 + ISLE.y1) / 2, ISLE.x1 - ISLE.x0), X = roadJunctions(roads), sp = spawnPoint(), found = [];
    for (const n of X) {
      const town = isleTownAt(n.x, n.y); if (town && isleTownKindAt(n.x, n.y) !== 'varos') continue;
      for (const r of town ? ROUND.R_VAROS : ROUND.R_UT) {
        const rho = r - ROUND.EDGE, delta = 0.78, cut = rho * Math.cos(delta) + 62;
        if (!inIsland(n.x, n.y, r + 90) || inBeachSand(n.x, n.y, r + 10) || Math.hypot(sp.x - n.x, sp.y - n.y) < r + 90) continue;
        if (isleCirclesIn(n.x, n.y, r + 20).length || isleZebrasIn(n.x, n.y, r + 60).length || isleCrossingsIn(n.x, n.y, r + 180).length || gatesIn(n.x, n.y, r + 330).length || nearStation(n.x, n.y)) continue;
        let bad = false; for (let k = 0; k < 24 && !bad; k++) for (const f of [0.4, 0.75, 1]) if (onTracks(n.x + Math.cos(k * Math.PI / 12) * r * f, n.y + Math.sin(k * Math.PI / 12) * r * f, 12)) bad = true;
        if (bad || X.some((o) => o !== n && Math.hypot(o.x - n.x, o.y - n.y) < r + 170)) continue;
        if (roads.some((o) => !n.roads.has(o) && o.pts.some((p, i) => i && segDist(n.x, n.y, o.pts[i - 1], p) < r + o.w / 2 + 10))) continue;
        const A = roundArms(n, cut); if (!A) continue;
        if (isleHousesIn(n.x, n.y, r + 160).some((h) => Math.hypot(Math.max(Math.abs(h.x - n.x) - h.w / 2, 0), Math.max(Math.abs(h.y - n.y) - h.h / 2, 0)) < r + 5 || Math.hypot(h.door.x - n.x, h.door.y - n.y) < r + 15)) continue;
        found.push({ n, r, rho, cut, town, A, delta: Math.min(delta, A.sep / 2) }); break;
      }
    }
    found.sort((p, q) => q.A.arms.length - p.A.arms.length || q.r - p.r || p.n.x - q.n.x);   // a több ágú, tágasabb nyer; városonként egy
    let ut = 0;
    for (const f of found) {
      if (roundList.some((o) => Math.hypot(o.x - f.n.x, o.y - f.n.y) < ROUND.GAP || (f.town && o.town === f.town.name)) || (!f.town && ut >= ROUND.MAX_UT)) continue;
      if (!f.town) ut++;
      const isle = f.rho - ROUND.KERB, id = `k_${roundList.length}`;
      const R = Object.freeze({ id, x: f.n.x, y: f.n.y, r: f.r, rho: f.rho, isle, basin: Math.min(46, isle * 0.52), delta: f.delta, cut: f.cut, town: f.town ? f.town.name : null, seed: hash32(Math.round(f.n.x), Math.round(f.n.y)), arms: Object.freeze(f.A.arms.map((a) => Object.freeze({ ang: a.ang, roads: Object.freeze(a.roads) }))) });
      roundList.push(R);
      R.arms.forEach((a, arm) => a.roads.forEach((q) => { if (!roundRoads.has(q.id)) roundRoads.set(q.id, []); roundRoads.get(q.id).push(Object.freeze({ round: R, arm, out: q.out, s: q.s })); }));
    }
    Object.freeze(roundList);
  }
  function roundsIn(x, y, r) { if (!roundList) buildRounds(); return roundList.filter((t) => Math.hypot(t.x - x, t.y - y) < r + t.r); }
  function roundsOn(roadId) { if (!roundList) buildRounds(); return roundRoads.get(roadId) || NO_ROUNDS; }   // az úton lévő be- / kihajtások: [{ round, arm, out, s }]
  const NO_ROUNDS = Object.freeze([]), roundPaths = new Map();
  // az autó útja az i. karból a j.-be (i = j: teljes kör, visszafordulás): a be- és kihajtó sáv között a körön, csökkenő szög felé
  // wi, wj: a behajtó / kihajtó út szélessége (egy karon több, eltérő széles út is lehet)
  function roundPath(R, i, j, wi = R.arms[i].roads[0].w, wj = R.arms[j].roads[0].w) {
    const key = [R.id, i, j, wi, wj].join('|'); if (roundPaths.has(key)) return roundPaths.get(key);
    const out = [], ti = R.arms[i].ang, tj = R.arms[j].ang, a0 = ti - R.delta; let span = (a0 - (tj + R.delta)) % (2 * Math.PI); if (span < -1e-6) span += 2 * Math.PI;
    const P = (ang, side) => { const w = Math.max((side > 0 ? wj : wi) * 0.25, 26); return { x: R.x + Math.cos(ang) * R.cut - Math.sin(ang) * w * side, y: R.y + Math.sin(ang) * R.cut + Math.cos(ang) * w * side }; };   // side: +1 kihajtó, −1 behajtó sáv
    const C1 = (a) => ({ x: R.x + Math.cos(a) * R.rho, y: R.y + Math.sin(a) * R.rho }), bez = (p, q, s, e) => { for (let k = 0; k < 8; k++) { const t = k / 8, m = 1 - t; out.push(Object.freeze({ x: m * m * m * p.x + 3 * m * m * t * q.x + 3 * m * t * t * s.x + t * t * t * e.x, y: m * m * m * p.y + 3 * m * m * t * q.y + 3 * m * t * t * s.y + t * t * t * e.y })); } };
    const h = R.cut * 0.2, E = P(ti, -1), Q = C1(a0); bez(E, { x: E.x - Math.cos(ti) * h, y: E.y - Math.sin(ti) * h }, { x: Q.x - Math.sin(a0) * h, y: Q.y + Math.cos(a0) * h }, Q);
    const n = Math.max(1, Math.ceil(span / 0.2)); for (let k = 0; k < n; k++) out.push(Object.freeze(C1(a0 - span * k / n)));
    const a1 = a0 - span, Z = C1(a1), F = P(tj, 1); bez(Z, { x: Z.x + Math.sin(a1) * h, y: Z.y - Math.cos(a1) * h }, { x: F.x - Math.cos(tj) * h, y: F.y - Math.sin(tj) * h }, F); out.push(Object.freeze(F));
    const o = Object.freeze({ id: R.id, key, round: R, from: i, to: j, pts: Object.freeze(out) }); roundPaths.set(key, o); return o;
  }

  // a szűretlen (végtelen) generátor – csak a teszteknek, a játék a szigetre szűrt lekérdezéseket használja
  const gen = Object.freeze({ townAt, townKindAt, roadsNear, roadDist, onRoad, housesIn, treesIn, vehicleSlotsIn, boatSlotsIn, inWater, nearestShore, signsIn, crossingsIn, crossingAnimal, lightsIn, terrainIn, circlesIn });

  const World = {
    hash32, rand01, C, regionOf, regionAt, cacheSize, islandBounds, inIsland, townsOnIsland, industrialSide, gen,
    townAt: isleTownAt, townKindAt: isleTownKindAt, roadsNear: isleRoadsNear, roadDist: isleRoadDist, onRoad: isleOnRoad,
    housesIn: isleHousesIn, treesIn: isleTreesIn, vehicleSlotsIn: isleVehicleSlotsIn, boatSlotsIn: isleBoatSlotsIn,
    inWater: isleInWater, nearestShore: isleNearestShore, signsIn: isleSignsIn, crossingsIn: isleCrossingsIn, lightsIn: isleLightsIn,
    terrainIn: isleTerrainIn, circlesIn: isleCirclesIn,
    coversDoor, silhouette, houseFeatures, farmyardOf, beach, inBay, inBeachSand, BEACH, ISO_X, ISO_Y, townName, spawnPoint, crossingAnimal: isleCrossingAnimal, crossingRun, grovesIn, lightState, dayInfo, seasonInfo,
    terrainAt: terrainOf, terrainCandidate: candidateOf, treeBlocksDoor, speedLimit, zebrasIn: isleZebrasIn, transit, transitAt, transitNext, transitCars, gatesIn, gateState, onTracks, TRANSIT, turnsIn, roadEnd, roundsIn, roundsOn, roundPath, animalSpot, transitAnimals,
    CAR_MODELS, CAR_COLORS, houseType, HOUSE_TYPES, HOUSE_WALLS, HOUSE_ROOFS, ROOF_TYPES, SPECIAL_WALLS,
  };
  globalThis.World = World;
  if (typeof module !== 'undefined') module.exports = World;
})();
