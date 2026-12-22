'use strict';
// Világgenerátor (régió-alapú, determinisztikus) – tiszta függvények, nincs rajzolás és nincs hálózat.
// Böngészőben globális `World`, Node-ban `module.exports` (a tesztek és a szerver is ezt használja).
// Jelenleg: hash-függvények, hangolható állandók és a régiók (típus, csomópont, gyorsítótár); az utak, városok és a táj a következő lépésekben jönnek.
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

  const World = { hash32, rand01, C, regionOf, regionAt, cacheSize, townAt };
  globalThis.World = World;
  if (typeof module !== 'undefined') module.exports = World;
})();
