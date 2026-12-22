'use strict';
// Forgalmi szimuláció (szabálykövető autók a játékos körül) – állapotos, de determinisztikus: a véletlen seedelt hash
// (World.rand01), az idő paraméter (step(dt, t, view)); nincs Math.random, nincs Date, nincs rajzolás.
// Böngészőben globális `Traffic`, Node-ban `module.exports` (a world.js mintájára).
//
// Modell: minden autó egy út (World.roadsNear polyline-ja: 'ut' országút vagy 'utca' városi utca) mentén halad, ívhossz
// szerint (s), `dir` = +1 (a pts sorrendjében) vagy −1, a haladási irány jobb oldalán (sáv-eltolás w·LANE_OFFSET_FACTOR;
// a jobb kéz a (dx,dy) irányhoz (−dy, dx) – a táblák konvenciója). Az út végén egy ott csatlakozó útra fordul (ha van),
// különben eltűnik. Szabályok (egyszerű előre-nézés, csak a saját sávban, előre): lámpa (megállóvonal, ew/ns a haladási
// irány szerint), átkelő állat, előtte haladó autó / a játékos járműve (követési távolság), gyalogos játékos az úton.
// A megállás egy „legfeljebb ennyit mehetek” távolsággal történik: v ≤ √(2·BRAKE·d), és a lépés sosem több d-nél – így
// sosem fut bele abba, ami előtte áll. Holtpont nincs: kör alakú várakozásnál (A vár B-re, B vár A-ra) a nagyobb
// sorszámú nem veszi figyelembe a másikat.
(function () {
  const C = {
    MAX_CARS: 14,               // egyszerre legfeljebb ennyi aktív autó
    SPAWN_MIN_R_FACTOR: 1.05,   // a spawn a nézet középpontjától [1,05·r; 1,25·r] távolságra (a látótéren kívül)
    SPAWN_MAX_R_FACTOR: 1.25,
    DESPAWN_R_FACTOR: 1.3,      // ennél messzebb eltűnik
    SPAWN_EVERY: 0.4,           // mp-enként ennyi időnként egy spawn-próba
    LANE_OFFSET_FACTOR: 0.25,   // a sáv közepe a középvonaltól w·0,25-re, jobbra
    TOWN_SPEED: 150,            // px/mp a városban (a „30” tábla szellemében)
    ROAD_SPEED: 300,            // px/mp országúton (a játékos autója 520-at tud: lehet előzni)
    ACCEL: 160,                 // px/mp² gyorsulás
    BRAKE: 400,                 // px/mp² kényelmes fékezés (a √(2·BRAKE·d) profil és a sárga döntése)
    HL: 60,                     // az autó fél hossza (a VEH_BODY.auto 120×60-ával egyező)
    STOP_LINE: 70,              // a megállóvonal a kereszteződés közepétől ennyire (az utca fél szélessége 52 + 18)
    FOLLOW_GAP: 40,             // álló helyzetben ennyi rés (lökhárító–lökhárító) az előtte lévő jármű mögött
    PED_GAP: 40,                // a gyalogos játékos előtt ennyivel áll meg az autó eleje
    ANIMAL_GAP: 50,             // az átkelő állat előtt ennyivel (az átkelő középvonalától) áll meg az autó eleje
    LOOK: 500,                  // ennyire néz előre
    LANE_LAT: 30,               // más autó / a sáv ennyi oldaltávolságon belül „a saját sávban” van
    PLAYER_LAT: 50,             // a játékos járműve ennyi oldaltávolságon belül akadály
    PED_LAT: 40,                // a gyalogos játékos ennyi oldaltávolságon belül akadály
    LIGHT_LAT: 60,              // a lámpa (a kereszteződés közepe) ennyi oldaltávolságon belül vonatkozik az autóra
    SAME_HEADING: 0.7,          // két autó iránya legalább ennyire egyezzen (cos), hogy egymás mögött legyenek
    BUMP_MIN: 1, BUMP_MAX: 2,   // a bump utáni megállás (mp)
    BUMP_PUSH_MAX: 40,          // a lökés eltolása legfeljebb ennyi px, és elhal
    JOIN_EPS: 3,                // az út vége ennyire legyen egy másik úttól, hogy rá tudjon fordulni
    GEOM_CACHE: 128,            // az útgeometria-gyorsítótár mérete (LRU)
    SEED: 4242,
  };

  // ---- útgeometria (ívhossz) – a World útjait nem módosítjuk, külön, korlátos gyorsítótárban számolunk ----
  function makeGeom(road) {
    const cum = [0];
    for (let i = 1; i < road.pts.length; i++) cum.push(cum[i - 1] + Math.hypot(road.pts[i].x - road.pts[i - 1].x, road.pts[i].y - road.pts[i - 1].y));
    return { road, id: road.id, cum, L: cum[cum.length - 1] };
  }
  function at(g, s) {   // a középvonal pontja és egységérintője (a pts irányában) az s ívhossznál
    const cum = g.cum, pts = g.road.pts;
    let lo = 0, hi = cum.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cum[m] <= s) lo = m; else hi = m; }
    const a = pts[lo], b = pts[hi] || a, l = (cum[hi] - cum[lo]) || 1, u = Math.max(0, Math.min(1, (s - cum[lo]) / l));
    const tx = (b.x - a.x) / l, ty = (b.y - a.y) / l, tl = Math.hypot(tx, ty) || 1;
    return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u, tx: tx / tl, ty: ty / tl };
  }
  function project(g, x, y) {   // a (x,y) legközelebbi középvonal-pontja: { s, d }
    const pts = g.road.pts; let best = Infinity, bs = 0;
    for (let i = 1; i < pts.length; i++) {
      const ax = pts[i - 1].x, ay = pts[i - 1].y, vx = pts[i].x - ax, vy = pts[i].y - ay, l2 = vx * vx + vy * vy;
      const u = l2 ? Math.max(0, Math.min(1, ((x - ax) * vx + (y - ay) * vy) / l2)) : 0;
      const d = Math.hypot(x - ax - vx * u, y - ay - vy * u);
      if (d < best) { best = d; bs = g.cum[i - 1] + (g.cum[i] - g.cum[i - 1]) * u; }
    }
    return { s: bs, d: best };
  }

  function create(W, opts = {}) {
    const autoSpawn = opts.autoSpawn !== false;
    const geoms = new Map();
    const geomOf = (road) => {
      let g = geoms.get(road.id);
      if (g && g.road.pts.length === road.pts.length) { geoms.delete(road.id); geoms.set(road.id, g); return g; }
      g = makeGeom(road); geoms.set(road.id, g);
      if (geoms.size > C.GEOM_CACHE) geoms.delete(geoms.keys().next().value);
      return g;
    };
    const cars = [];
    let serial = 0, spawnTry = 0, spawnAcc = 0, lastT = 0, lastView = null;
    let near = { t: -Infinity, x: 0, y: 0, r: 0, lights: [], crossings: [] };

    function place(c) {   // a sávbeli pozíció és irány az s-ből (+ a lökés elhaló eltolása)
      const p = at(c._g, c._s), dx = p.tx * c.dir, dy = p.ty * c.dir, off = c._g.road.w * C.LANE_OFFSET_FACTOR;
      c.x = p.x - dy * off + c._ox; c.y = p.y + dx * off + c._oy; c.a = Math.atan2(dy, dx);
      c._dx = dx; c._dy = dy;
    }
    const vmaxAt = (c) => (c._g.road.kind === 'utca' || W.townAt(c.x, c.y) ? C.TOWN_SPEED : C.ROAD_SPEED);

    function addCar(g, s, dir, speed) {
      const n = ++serial;
      const c = {
        id: 't' + n, x: 0, y: 0, a: 0, speed: 0, road: g.id, dir,
        model: W.CAR_MODELS[Math.floor(W.rand01(n, C.SEED, 1) * W.CAR_MODELS.length)],
        color: W.CAR_COLORS[Math.floor(W.rand01(n, C.SEED, 2) * W.CAR_COLORS.length)],
        stopped: false,
        _n: n, _g: g, _s: Math.max(0, Math.min(g.L, s)), _ox: 0, _oy: 0, _until: -Infinity, _leader: null, _dx: 1, _dy: 0,
      };
      place(c);
      c.speed = speed != null ? speed : vmaxAt(c);
      cars.push(c);
      return c;
    }

    // teszt/hibakereső segéd: autó letétele egy útra (az út objektuma vagy azonosítója), s ívhossznál, dir iránnyal
    function spawn(road, s, dir, o = {}) {
      let r = road;
      if (typeof road === 'string') {
        const g0 = geoms.get(road);
        if (g0) r = g0.road;
        else { const v = lastView || { x: 0, y: 0, r: 2000 }; r = W.roadsNear(v.x, v.y, v.r).find((q) => q.id === road); }
      }
      if (!r) return null;
      return addCar(geomOf(r), s, dir >= 0 ? 1 : -1, o.speed);
    }

    function bump(car, impulse) {
      if (!car) return;
      const c = cars.find((q) => q.id === car.id);
      if (!c) return;
      c.speed = 0; c.stopped = true;
      c._until = lastT + C.BUMP_MIN + W.rand01(c._n, Math.floor(lastT * 10), 3) * (C.BUMP_MAX - C.BUMP_MIN);
      if (impulse && typeof impulse === 'object' && Number.isFinite(impulse.x) && Number.isFinite(impulse.y)) {
        c._ox += impulse.x; c._oy += impulse.y;
        const m = Math.hypot(c._ox, c._oy);
        if (m > C.BUMP_PUSH_MAX) { c._ox *= C.BUMP_PUSH_MAX / m; c._oy *= C.BUMP_PUSH_MAX / m; }
        place(c);
      }
    }

    function refreshNear(view, t) {   // a nézet körüli lámpák / átkelők (fél mp-enként vagy nagy elmozdulásnál)
      if (t - near.t < 0.5 && t >= near.t && Math.hypot(view.x - near.x, view.y - near.y) < view.r * 0.1 && view.r === near.r) return;
      const R = view.r * C.DESPAWN_R_FACTOR + C.LOOK;
      near = { t, x: view.x, y: view.y, r: view.r, lights: W.lightsIn(view.x, view.y, R), crossings: W.crossingsIn(view.x, view.y, R) };
    }

    function trySpawn(view) {
      const n = ++spawnTry, rMin = view.r * C.SPAWN_MIN_R_FACTOR, rMax = view.r * C.SPAWN_MAX_R_FACTOR;
      const cand = [];
      for (const road of W.roadsNear(view.x, view.y, rMax)) {
        if (road.kind !== 'ut' && road.kind !== 'utca') continue;
        const g = geomOf(road), off = road.w * C.LANE_OFFSET_FACTOR;
        for (let i = 0; i < road.pts.length; i++) {
          const p = road.pts[i], d0 = Math.hypot(p.x - view.x, p.y - view.y);
          if (d0 < rMin - off || d0 > rMax + off) continue;
          const q = at(g, g.cum[i]);
          // a nézet felé haladjon; merőlegesnél a hash dönt
          const toward = (view.x - p.x) * q.tx + (view.y - p.y) * q.ty;
          const dir = Math.abs(toward) > 0.2 * d0 ? Math.sign(toward) : (W.rand01(n, i, 7) < 0.5 ? 1 : -1);
          const dx = q.tx * dir, dy = q.ty * dir, x = p.x - dy * off, y = p.y + dx * off, d = Math.hypot(x - view.x, y - view.y);
          if (d < rMin || d > rMax) continue;
          if ((dir > 0 && g.cum[i] > g.L - 80) || (dir < 0 && g.cum[i] < 80)) continue;   // ne az út legvégére
          cand.push({ g, s: g.cum[i], dir, x, y });
        }
      }
      if (!cand.length) return;
      const k = cand[Math.floor(W.rand01(n, C.SEED, 5) * cand.length)];
      const clear = 2 * C.HL + C.FOLLOW_GAP + 20;
      if (cars.some((c) => Math.hypot(c.x - k.x, c.y - k.y) < clear)) return;
      const pl = view.player;
      if (pl && !pl.inHouse && Math.hypot(pl.x - k.x, pl.y - k.y) < clear) return;
      addCar(k.g, k.s, k.dir);
    }

    // az út végén: egy ott csatlakozó (a végponttól JOIN_EPS-en belül haladó) útra fordul; nincs ilyen → false
    function joinNext(c, t) {
      const end = at(c._g, c.dir > 0 ? c._g.L : 0), cands = [];
      for (const road of W.roadsNear(end.x, end.y, 10)) {
        if (road.id === c._g.id || (road.kind !== 'ut' && road.kind !== 'utca')) continue;
        const g = geomOf(road), pr = project(g, end.x, end.y);
        if (pr.d > C.JOIN_EPS) continue;
        for (const dir of [1, -1]) {
          if ((dir > 0 ? g.L - pr.s : pr.s) < 80) continue;
          const q = at(g, pr.s);
          if (q.tx * dir * c._dx + q.ty * dir * c._dy < -0.2) continue;   // nincs visszafordulás
          cands.push({ g, s: pr.s, dir });
        }
      }
      if (!cands.length) return false;
      const k = cands[Math.floor(W.rand01(c._n, Math.floor(t * 8), 9) * cands.length)];
      c._g = k.g; c._s = k.s; c.dir = k.dir; c.road = k.g.id;
      return true;
    }

    // az autó előtti legközelebbi kötöttség: { other: d (nem-autó akadályok), car: d, leader }
    function limits(c, view, t) {
      const fx = c._dx, fy = c._dy, rx = -fy, ry = fx;
      const rel = (x, y) => ({ al: (x - c.x) * fx + (y - c.y) * fy, lat: (x - c.x) * rx + (y - c.y) * ry });
      let other = Infinity, car = Infinity, leader = null;
      // lámpa: ew, ha inkább vízszintesen halad, különben ns
      const axis = Math.abs(fx) >= Math.abs(fy) ? 'ew' : 'ns';
      for (const l of near.lights) {
        const p = rel(l.x, l.y);
        if (p.al <= 0 || p.al > C.LOOK || Math.abs(p.lat) > C.LIGHT_LAT) continue;
        const st = W.lightState(l, t)[axis], d = p.al - C.STOP_LINE - C.HL;
        if (st === 'zold') continue;
        const stop = st === 'piros' ? d > -5 : (c.speed * c.speed) / (2 * C.BRAKE) <= d + 2;
        if (stop) other = Math.min(other, Math.max(0, d));
      }
      // átkelő állat: amíg az eleje nem érte el az átkelőt, megáll előtte
      for (const cr of near.crossings) {
        const p = rel(cr.x, cr.y);
        if (p.al - C.HL <= 0 || p.al > C.LOOK || Math.abs(p.lat) > cr.w / 2 + 20) continue;
        if (W.crossingAnimal(cr, t)) other = Math.min(other, Math.max(0, p.al - C.HL - C.ANIMAL_GAP));
      }
      // a játékos: járműben a követési távolság, gyalogosan (az úton, a sávunkban) megállás előtte
      const pl = view.player;
      if (pl && !pl.inHouse) {
        if (pl.riding) {
          const p = rel(pl.riding.x, pl.riding.y);
          if (p.al > 0 && p.al < C.LOOK && Math.abs(p.lat) < C.PLAYER_LAT) other = Math.min(other, Math.max(0, p.al - 2 * C.HL - C.FOLLOW_GAP));
        } else {
          const p = rel(pl.x, pl.y);
          if (p.al > 0 && p.al < C.LOOK && Math.abs(p.lat) < C.PED_LAT) other = Math.min(other, Math.max(0, p.al - C.HL - C.PED_GAP));
        }
      }
      // az előtte haladó autó a saját sávban (ugyanazon az úton, egy irányban: ívhossz szerint; különben geometriailag)
      for (const o of cars) {
        if (o === c) continue;
        let al;
        if (o._g === c._g && o.dir === c.dir) al = (o._s - c._s) * c.dir;
        else {
          if (o._dx * fx + o._dy * fy < C.SAME_HEADING) continue;
          const p = rel(o.x, o.y);
          if (Math.abs(p.lat) > C.LANE_LAT) continue;
          al = p.al;
        }
        if (al <= 0 || al > C.LOOK) continue;
        const d = Math.max(0, al - 2 * C.HL - C.FOLLOW_GAP);
        if (d < car) { car = d; leader = o; }
      }
      return { other, car, leader };
    }

    function step(dt, t, view) {
      if (!(dt > 0) || !view) return;
      lastT = t; lastView = view;
      refreshNear(view, t);
      // 1) kötöttségek a lépés eleji helyzetekből (a sorrendtől független)
      const lim = cars.map((c) => limits(c, view, t));
      cars.forEach((c, i) => { c._leader = lim[i].leader ? lim[i].leader._n : null; });
      // 2) holtpont-feloldás: körbe váró autóknál a legnagyobb sorszámú figyelmen kívül hagyja az előtte lévőt
      const byN = new Map(cars.map((c, i) => [c._n, i]));
      cars.forEach((c, i) => {
        let k = c._leader, steps = 0, maxN = c._n;
        while (k != null && k !== c._n && steps++ < cars.length) { maxN = Math.max(maxN, k); const j = byN.get(k); k = j == null ? null : cars[j]._leader; }
        if (k === c._n && maxN === c._n) lim[i].car = Infinity;
      });
      // 3) mozgás
      const keep = [];
      cars.forEach((c, i) => {
        const decay = Math.exp(-4 * dt);
        c._ox *= decay; c._oy *= decay;
        if (t < c._until) { c.speed = 0; c.stopped = true; place(c); keep.push(c); return; }
        c.stopped = false;
        const vmax = vmaxAt(c), d = Math.min(lim[i].other, lim[i].car);
        let v = c.speed > vmax ? Math.max(vmax, c.speed - C.BRAKE * dt) : Math.min(vmax, c.speed + C.ACCEL * dt);
        v = Math.min(v, Math.sqrt(2 * C.BRAKE * Math.max(0, d)));
        const ds = Math.min(v * dt, Math.max(0, d));
        c.speed = v;
        c._s += ds * c.dir;
        if (c._s > c._g.L || c._s < 0) {
          const over = c.dir > 0 ? c._s - c._g.L : -c._s;
          if (!joinNext(c, t)) return;                     // az út vége: eltűnik
          c._s = Math.max(0, Math.min(c._g.L, c._s + over * c.dir));
        }
        place(c);
        if (Math.hypot(c.x - view.x, c.y - view.y) > view.r * C.DESPAWN_R_FACTOR) return;   // a látótéren túl: eltűnik
        keep.push(c);
      });
      cars.length = 0; cars.push(...keep);
      // 4) spawn (a képernyőn kívül, korlátos számban)
      if (autoSpawn) {
        spawnAcc += dt;
        while (spawnAcc >= C.SPAWN_EVERY) { spawnAcc -= C.SPAWN_EVERY; if (cars.length < C.MAX_CARS) trySpawn(view); }
      }
    }

    return { step, bump, spawn, get cars() { return cars; } };
  }

  const Traffic = { C, create };
  globalThis.Traffic = Traffic;
  if (typeof module !== 'undefined') module.exports = Traffic;
})();
