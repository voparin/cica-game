'use strict';
// Forgalmi szimuláció (szabálykövető autók a játékos körül) – állapotos, de determinisztikus: a véletlen seedelt hash
// (World.rand01), az idő paraméter (step(dt, t, view)); nincs Math.random, nincs Date, nincs rajzolás.
// Böngészőben globális `Traffic`, Node-ban `module.exports` (a world.js mintájára).
//
// Modell: minden autó egy út (World.roadsNear polyline-ja: 'ut' országút vagy 'utca' városi utca) mentén halad, ívhossz
// szerint (s), `dir` = +1 (a pts sorrendjében) vagy −1, a haladási irány jobb oldalán (sáv-eltolás laneOffset(w) =
// max(w·LANE_OFFSET_FACTOR, LANE_MIN); a jobb kéz a (dx,dy) irányhoz (−dy, dx) – a táblák konvenciója). Az út végén egy ott
// csatlakozó útra fordul (ha van, és a célszakasz szabad – különben a végén vár), különben eltűnik. Szabályok (egyszerű
// előre-nézés, csak a saját sávban, előre): lámpa (megállóvonal, ew/ns a haladási irány szerint), átkelő állat, előtte
// haladó autó / a játékos járműve (követési távolság), gyalogos játékos az úton, álló jármű (view.obstacles: parkoló és
// mozgatott járművek, + a játékos járműve): ha a középvonalon át (a szemközti sávba) kikerülhető és a szemközti sáv szabad,
// oldalra húzódva kikerüli, különben mögötte megáll. A megállás egy „legfeljebb ennyit mehetek” távolsággal történik:
// v ≤ √(2·BRAKE·d), és a lépés sosem több d-nél. Holtpont nincs: kör alakú várakozásnál (A vár B-re, B vár A-ra) a nagyobb
// sorszámú nem veszi figyelembe a másikat; az álló jármű mögött (vagy a csatlakozásnál) BLOCK_FADE mp-nél tovább álló autó
// eltűnik (a game.js a képernyőn belül elhalványítja).
(function () {
  const C = {
    MAX_CARS: 14,               // egyszerre legfeljebb ennyi aktív autó (a view.max felülírja: a buszból / vonatból messzebb látunk)
    SPAWN_MIN_R_FACTOR: 1.05,   // a spawn a nézet középpontjától [1,05·r; 1,25·r] távolságra (a látótéren kívül)
    SPAWN_MAX_R_FACTOR: 1.25,
    DESPAWN_R_FACTOR: 1.3,      // ennél messzebb eltűnik
    SPAWN_EVERY: 0.4,           // mp-enként ennyi időnként egy spawn-próba
    LANE_OFFSET_FACTOR: 0.25,   // a sáv közepe a középvonaltól max(w·0,25, LANE_MIN)-re, jobbra
    LANE_MIN: 31,               // legalább ennyi: a két sáv közepe ≥ 62 px – a 60 széles autók a keskeny utcán sem fedik egymást
    TOWN_SPEED: 150,            // px/mp a városban (a „30” tábla szellemében)
    ROAD_SPEED: 300,            // px/mp országúton (a játékos autója 520-at tud: lehet előzni)
    ACCEL: 160,                 // px/mp² gyorsulás
    BRAKE: 400,                 // px/mp² kényelmes fékezés (a √(2·BRAKE·d) profil és a sárga döntése)
    HL: 60,                     // az autó fél hossza (a VEH_BODY.auto 120×60-ával egyező)
    HW: 30,                     // az autó fél szélessége
    BODY: { auto: { hl: 60, hw: 30 }, lo: { hl: 80, hw: 20 } },   // a játékos járműve (a game.js VEH_BODY-jával egyező)
    SWERVE_MARGIN: 8,           // kikerüléskor ennyi oldalrés az álló jármű mellett
    SWERVE_DET: 3,              // ennyi ráhagyással számít ütközőnek (kanyarban a test kissé eltér az egyenestől)
    SWERVE_RIGHT: 10,           // a túloldali padkán parkoló miatt legfeljebb ennyit húzódik jobbra
    SWERVE_OVER: 10,            // a kikerülés legfeljebb a szemközti sáv közepén túl ennyire húzódik (a keskeny úton kicsit le az útról)
    SWERVE_RATE: 3,             // az oldalirányú eltolás közelítése (1/mp, exponenciális)
    BLOCK_FADE: 6,              // ennyi mp álló jármű mögött (vagy csatlakozásra várva) állás után: a látótéren BELÜL megfordul (nem tűnik el), azon kívül eltűnik
    KMH: 5,                     // px/mp egy km/h-nak megfelelő sebességhez (30 km/h → 150 px/mp, 60 → 300, 70 → 350)
    TURN_SPEED: 110, ROUND_SPEED: 130, ROUND_YIELD: 460, LANE_IN: 44, MOUTH: 190,            // px/mp a fordulóban (ADR-0054)
    APPROACH: 170,              // az út vége / csatlakozás előtt ennyin belül lassabb
    APPROACH_FACTOR: 0.6,
    CROWD_R: 650, CROWD_N: 2,   // spawn: ennyi sugarú körben legfeljebb ennyi másik autó (nincs sűrű fürt, kevesebb dugó)
    TOWN_MAX: 5,                // egy városkorongon belül legfeljebb ennyi autó (spawn)
    HEAD_LAT: 62,               // a szemből jövő (kikerülő) autó ennyi oldaltávolságon belül a mi sávunkban van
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

  const laneOffset = (w) => Math.max(w * C.LANE_OFFSET_FACTOR, C.LANE_MIN);
  // két elforgatott téglalap metszi-e egymást (SAT)
  function obbOverlap(ax, ay, aa, ahl, ahw, bx, by, ba, bhl, bhw) {
    const ca = Math.cos(aa), sa = Math.sin(aa), cb = Math.cos(ba), sb = Math.sin(ba), dx = bx - ax, dy = by - ay;
    for (const [nx, ny] of [[ca, sa], [-sa, ca], [cb, sb], [-sb, cb]]) {
      const ra = ahl * Math.abs(ca * nx + sa * ny) + ahw * Math.abs(-sa * nx + ca * ny);
      const rb = bhl * Math.abs(cb * nx + sb * ny) + bhw * Math.abs(-sb * nx + cb * ny);
      if (Math.abs(dx * nx + dy * ny) >= ra + rb) return false;
    }
    return true;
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
    // az út vége a haladási irányban (ADR-0054): null = csatlakozás (vagy nincs adat); forduló: { id, cut, pts, … }; zsákutca forduló nélkül:
    // { zsak: true, cut } – cut: a végétől az utolsó keresztező útig mért táv (ott kanyarodik el), Infinity: nincs keresztező út (a végén helyben fordul)
    const turnGeoms = new Map();
    const endOf = (g, dir) => {
      if (!W.roadEnd || g.turn) return null; const k = dir > 0 ? 1 : 0, E = g.ends || (g.ends = []);
      if (E[k] === undefined) { const e = W.roadEnd(g.road, k); E[k] = e === 'zsak' ? { zsak: true, cut: lastCross(g, k) } : e || null; }
      return E[k];
    };
    function lastCross(g, k) {                             // az út k végéhez legközelebbi, más úttal közös pont távolsága a végtől
      const P = g.road.pts, mid = at(g, g.L / 2); let best = Infinity;
      for (const o of W.roadsNear(mid.x, mid.y, g.L / 2 + 50)) if (o.id !== g.id && (o.kind === 'ut' || o.kind === 'utca')) for (let j = 1; j < o.pts.length; j++) for (let i = 1; i < P.length; i++) {
        const a = P[i - 1], b = P[i], c = o.pts[j - 1], d = o.pts[j], rx = b.x - a.x, ry = b.y - a.y, sx = d.x - c.x, sy = d.y - c.y, den = rx * sy - ry * sx; if (Math.abs(den) < 1e-6) continue;
        const u = ((c.x - a.x) * sy - (c.y - a.y) * sx) / den, v = ((c.x - a.x) * ry - (c.y - a.y) * rx) / den; if (u < -0.01 || u > 1.01 || v < -0.01 || v > 1.01) continue;
        const s = g.cum[i - 1] + (g.cum[i] - g.cum[i - 1]) * u; best = Math.min(best, k ? g.L - s : s);
      }
      return best;
    }
    const turnGeom = (T, g) => {
      let q = turnGeoms.get(T.id);
      if (!q) { q = makeGeom({ id: T.id, kind: 'fordulo', w: 62, pts: T.pts }); q.turn = T; turnGeoms.set(T.id, q); }
      q.back = g; return q;
    };
    // ---- körforgalom (ADR-0057) ----
    // a soron következő behajtás az úton a haladási irányban: { round, arm, out, s } + al (a hátralévő ívhossz) vagy null
    const nextRound = (g, s, dir) => {
      if (!W.roundsOn || g.turn) return null; let best = null, al = Infinity;
      for (const e of W.roundsOn(g.id)) if (e.out === -dir) { const d = (e.s - s) * dir; if (d > -30 && d < al) { al = d; best = e; } }
      return best && { e: best, al };
    };
    const TAU = Math.PI * 2, mod = (a) => ((a % TAU) + TAU) % TAU;
    const angOf = (R, o) => Math.atan2(o.y - R.y, o.x - R.x);
    const roundGeom = (R, i, j, wi, wj) => { const T = W.roundPath(R, i, j, wi, wj); let q = turnGeoms.get(T.key); if (!q) { q = makeGeom({ id: R.id, kind: 'fordulo', w: 62, pts: T.pts }); q.turn = T; q.round = R; q.from = i; q.to = j; q.wi = wi; q.a0 = q.cum[8]; q.a1 = q.cum[q.cum.length - 9]; turnGeoms.set(T.key, q); } return q; };
    // egy test fél-kiterjedése a kör sugara mentén
    const radExt = (R, o) => { const da = (o.a || 0) - angOf(R, o); return (o.hl || C.HL) * Math.abs(Math.cos(da)) + (o.hw || C.HW) * Math.abs(Math.sin(da)); };
    const riderOf = (view) => { const p = view.player, r = p && !p.inHouse && p.riding; if (!r) return null; const b = C.BODY[r.kind] || C.BODY.auto; return { x: r.x, y: r.y, a: r.a != null ? r.a : r.angle || 0, hl: b.hl, hw: b.hw, speed: Math.abs(r.speed || 0) }; };
    // az x = { g, q } kihajtó sávjában hol van a test: { al (a kihajtási ponttól), d (a sáv közepétől), dot (irány-egyezés) }
    function onExit(x, o) {
      const p = project(x.g, o.x, o.y), q = at(x.g, p.s), dx = q.tx * x.q.out, dy = q.ty * x.q.out, w = laneOffset(x.g.road.w);
      return { al: (p.s - x.q.s) * x.q.out, d: Math.hypot(o.x - q.x + dy * w, o.y - q.y - dx * w), dot: (o._dx || 0) * dx + (o._dy || 0) * dy };
    }
    // van-e a kihajtó szakaszon hely egy egész autónak (és azoknak, akik ugyanoda már kihajtanak)
    function exitRoom(R, x, c, view) {
      let need = 2 * C.HL + 120; for (const o of cars) if (o !== c && o._g.round === R && o._out && o._out.j === x.j && o._s > o._g.a1 - 60) need += 2 * C.HL + C.FOLLOW_GAP;
      const inWay = (o, dmax) => { if (Math.hypot(o.x - R.x, o.y - R.y) > R.r + 600) return false; const e = onExit(x, o); return e.al > -70 && e.al < need && e.d < (o._g && e.dot < 0.3 ? C.LANE_IN : dmax); };   // a szembejövő csak akkor zavar, ha a kihajtó sávba lóg
      const r = riderOf(view);
      return !cars.some((o) => o !== c && !o._g.round && o.speed < 70 && inWay(o, 50)) && !(view.obstacles || []).some((o) => inWay(o, 62)) && !(r && r.speed < 70 && inWay(r, 62));
    }
    // a körben haladó, akinek a kijárata megtelt: továbbmegy egy másik kijáratig (ha egyik sem szabad, még egy kört)
    function roundReroute(R, c, view) {
      if (c._s < c._g.a0) {                                // még a behajtó íven: ugyanonnan másik kijárat felé (a behajtó ív azonos, a helye nem változik)
        const f = c._g.from, q = R.arms[f].roads[0], x = exitsOf(R, f).filter((o) => o.j !== c._out.j && exitRoom(R, o, c, view))[0] || { j: f, g: geomOf(roadById(R, q.id)), q };
        if (x.j !== c._out.j) { c._out = x; c._path = c._g = roundGeom(R, f, x.j, c._g.wi, x.g.road.w); } return;
      }
      const th = angOf(R, c); let i = 0, used = Infinity; R.arms.forEach((a, k) => { const u = mod(a.ang - R.delta - th); if (u < used) { used = u; i = k; } });
      const span = (j) => mod(R.arms[i].ang - R.arms[j].ang - 2 * R.delta), opt = exitsOf(R, -1).filter((x) => x.j !== c._out.j && span(x.j) - used > 0.15);
      const good = opt.filter((x) => exitRoom(R, x, c, view)).sort((p, q) => span(p.j) - span(q.j))[0], q0 = R.arms[i].roads[0];
      const x = good || { j: i, g: geomOf(roadById(R, q0.id)), q: q0 }; if (x.j === i && !good && span(i) - used <= 0.15) return;
      const g = roundGeom(R, i, x.j, undefined, x.g.road.w); c._out = x; c._path = c._g = g; c._s = Math.max(g.a0, project(g, c.x, c.y).s);
    }
    // behajthat-e: '' = igen; 'foglalt' = jön valaki a körben (neki van elsőbbsége); 'dugo' = álló jármű van a körben
    function roundBusy(R, arm, c, view, late = false) {   // late: már régóta vár – kisebb résbe is behajt
      const te = R.arms[arm].ang - R.delta, inR = (o) => Math.abs(Math.hypot(o.x - R.x, o.y - R.y) - R.rho) < C.HW + 2 + radExt(R, o), r = riderOf(view);
      if ((view.obstacles || []).some(inR)) return 'dugo';
      if (r && inR(r)) { if (r.speed < 5) return 'dugo'; const up = mod(angOf(R, r) - te); if (up < 2.4 || (TAU - up) * R.rho < 2 * C.HL + 60) return 'foglalt'; }
      let n = 0;
      for (const o of cars) {
        if (o === c || (o._rnd !== R.id && o.road !== R.id)) continue; n++;
        const own = o._g.round === R, phi = own && Math.hypot(o.x - R.x, o.y - R.y) < R.rho + 25 ? angOf(R, o) : (own && o._s > o._g.L / 2 ? R.arms[o._g.to].ang + R.delta : R.arms[own ? o._g.from : o._rndArm].ang - R.delta);
        if (own && o._g.to === arm && o._s > o._g.L - 190) return 'foglalt';   // épp ezen a karon hajt ki: megvárja, míg elfér mellette
        const up = mod(phi - te), rem = own ? mod(phi - R.arms[o._g.to].ang - R.delta) : TAU, down = mod(te - phi);
        if (down * R.rho < 2 * C.HL + 50) { if (!(own && o._s > o._g.L - 40)) return 'foglalt'; }        // közvetlenül a behajtás után van még valaki
        else if (up * R.rho < (late ? 270 : C.ROUND_YIELD) && !(rem < up - 0.25 && up * R.rho > 2 * C.HL + 20)) return 'foglalt';   // felőlünk jön, és nem hajt ki előttünk
      }
      return n >= (R.rho < 100 ? 3 : 5) + (late ? 1 : 0) ? 'foglalt' : '';
    }
    function exitsOf(R, arm) {                             // a kihajtásra jó utak (az arm kar kivételével): [{ j, g, q }]
      const opt = [];
      R.arms.forEach((a, j) => { if (j === arm) return; for (const q of a.roads) { const road = roadById(R, q.id); if (!road) continue; const g = geomOf(road), left = q.out > 0 ? g.L - q.s : q.s, e = endOf(g, q.out); if (left < 120 || (e && e.zsak && left < e.cut + 20)) continue; opt.push({ j, g, q }); } });
      return opt;
    }
    function roundExit(R, arm, c, view) {                  // melyik karon hajt ki: véletlen (determinista) azok közül, ahol van hely; vissza csak akkor, ha másfelé nincs út; null: most sehol nincs hely
      let opt = exitsOf(R, arm); if (!opt.length) { const q = R.arms[arm].roads[0]; opt = [{ j: arm, g: geomOf(roadById(R, q.id)), q }]; }
      opt = opt.filter((x) => exitRoom(R, x, c, view)); if (!opt.length) return null;
      return opt[Math.floor(W.rand01(c._n, Math.floor(c._s) + arm * 7919, 11) * opt.length)];
    }
    const roadById = (R, id) => { const g = geoms.get(id); return g ? g.road : W.roadsNear(R.x, R.y, R.r).find((o) => o.id === id) || null; };
    const offOf = (g) => (g.turn ? 0 : laneOffset(g.road.w));   // a forduló pontjai már a sáv közepén mennek
    const cars = [];
    let serial = 0, spawnTry = 0, spawnAcc = 0, lastT = 0, lastView = null;
    let near = { t: -Infinity, x: 0, y: 0, r: 0, lights: [], crossings: [], gates: [] };

    function place(c) {   // a sávbeli pozíció és irány az s-ből (+ a lökés elhaló eltolása)
      const p = at(c._g, c._s), dx = p.tx * c.dir, dy = p.ty * c.dir, off = offOf(c._g) - c._lat;   // _lat: kikerülés (balra)
      c.x = p.x - dy * off + c._ox; c.y = p.y + dx * off + c._oy; c.a = Math.atan2(dy, dx);
      c._dx = dx; c._dy = dy;
    }
    const vmaxAt = (c) => {
      if (c._g.turn) return c._g.round ? C.ROUND_SPEED : C.TURN_SPEED;   // a sebességkorlát (W.speedLimit, ha van) szerint: város 30, országút 60/70; az út vége / csatlakozás előtt lassabb
      const base = c._g.road.kind === 'utca' || W.townAt(c.x, c.y) ? C.TOWN_SPEED : (W.speedLimit ? W.speedLimit(c._g.road) * C.KMH : C.ROAD_SPEED);
      const e = endOf(c._g, c.dir), toEnd = (c.dir > 0 ? c._g.L - c._s : c._s) - (e && e.cut < Infinity ? e.cut : 0);
      const rd = nextRound(c._g, c._s, c.dir); if (rd && rd.al < C.APPROACH) return Math.min(base, C.ROUND_SPEED);   // körforgalom előtt lassít
      return toEnd >= 0 && toEnd < C.APPROACH ? Math.min(base, Math.max(C.TOWN_SPEED * 0.7, base * C.APPROACH_FACTOR)) : base;
    };
    function uTurn(c) {   // megfordul a helyén: a sáv-váltás ugrását egy elhaló eltolás simítja (mint a lökésé)
      const x0 = c.x, y0 = c.y;
      c.dir = -c.dir; c._lat = 0; c._latT = 0; c._ox = 0; c._oy = 0; c._blocked = 0; c._leader = null; c.speed = 0;
      place(c); c._ox = x0 - c.x; c._oy = y0 - c.y; place(c);
    }

    function addCar(g, s, dir, speed) {
      const n = ++serial;
      const c = {
        id: 't' + n, x: 0, y: 0, a: 0, speed: 0, road: g.id, dir,
        model: W.CAR_MODELS[Math.floor(W.rand01(n, C.SEED, 1) * W.CAR_MODELS.length)],
        color: W.CAR_COLORS[Math.floor(W.rand01(n, C.SEED, 2) * W.CAR_COLORS.length)],
        stopped: false,
        _n: n, _g: g, _s: Math.max(0, Math.min(g.L, s)), _ox: 0, _oy: 0, _until: -Infinity, _leader: null, _dx: 1, _dy: 0,
        _lat: 0, _latT: 0, _blocked: 0,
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
      near = { t, x: view.x, y: view.y, r: view.r, lights: W.lightsIn(view.x, view.y, R), crossings: W.crossingsIn(view.x, view.y, R), gates: W.gatesIn ? W.gatesIn(view.x, view.y, R + 300).filter((g) => g.road) : [] };
    }

    function trySpawn(view) {
      const n = ++spawnTry, rMin = view.r * C.SPAWN_MIN_R_FACTOR, rMax = view.r * C.SPAWN_MAX_R_FACTOR;
      const cand = [];
      for (const road of W.roadsNear(view.x, view.y, rMax)) {
        if (road.kind !== 'ut' && road.kind !== 'utca') continue;
        const g = geomOf(road), off = laneOffset(road.w);
        for (let i = 0; i < road.pts.length; i++) {
          const p = road.pts[i], d0 = Math.hypot(p.x - view.x, p.y - view.y);
          if (d0 < rMin - off || d0 > rMax + off) continue;
          const q = at(g, g.cum[i]);
          // a nézet felé haladjon; merőlegesnél a hash dönt
          const toward = (view.x - p.x) * q.tx + (view.y - p.y) * q.ty;
          const dir = Math.abs(toward) > 0.2 * d0 ? Math.sign(toward) : (W.rand01(n, i, 7) < 0.5 ? 1 : -1);
          const dx = q.tx * dir, dy = q.ty * dir, x = p.x - dy * off, y = p.y + dx * off, d = Math.hypot(x - view.x, y - view.y);
          if (d < rMin || d > rMax) continue;
          const e = endOf(g, dir), e2 = endOf(g, -dir), left = dir > 0 ? g.L - g.cum[i] : g.cum[i];
          if (W.roundsIn && W.roundsIn(p.x, p.y, 130).length) continue;   // körforgalomba és a torkolatába nem születik autó
          if (left < 80 + (e ? e.cut : 0) || (e2 && !e2.zsak && g.L - left < e2.cut)) continue;   // ne az út legvégére, fordulóba vagy zsákutca felé
          cand.push({ g, s: g.cum[i], dir, x, y });
        }
      }
      if (!cand.length) return;
      const k = cand[Math.floor(W.rand01(n, C.SEED, 5) * cand.length)];
      if (near.gates.some((q) => Math.hypot(q.x - k.x, q.y - k.y) < 320 && W.gateState(q, lastT).red)) return;   // zárt átkelőbe nem kerül új autó
      const clear = 2 * C.HL + C.FOLLOW_GAP + 20;
      if (cars.some((c) => Math.hypot(c.x - k.x, c.y - k.y) < clear)) return;
      const pl = view.player;
      if (pl && !pl.inHouse && Math.hypot(pl.x - k.x, pl.y - k.y) < clear) return;
      if (view.obstacles && view.obstacles.some((o) => Math.hypot(o.x - k.x, o.y - k.y) < clear + (o.hl || C.HL) - C.HL)) return;   // álló jármű mellé sem
      if (cars.filter((c) => Math.hypot(c.x - k.x, c.y - k.y) < C.CROWD_R).length >= C.CROWD_N) return;   // ne legyen sűrű fürt
      const tw = W.townAt(k.x, k.y);
      if (tw && cars.filter((c) => { const o = W.townAt(c.x, c.y); return o && o.name === tw.name; }).length >= C.TOWN_MAX) return;
      addCar(k.g, k.s, k.dir);
    }

    // az út végén: egy ott csatlakozó (a végponttól JOIN_EPS-en belül haladó) útra fordul; nincs ilyen → false; ha a
    // célszakasz (2·HL + FOLLOW_GAP az érkezési pont körül, egy irányban) foglalt → 'wait' (a végén vár)
    // – és arra az útra sem fordul, ahol az érkezési helyén (a sávjában) álló jármű van (a kereszteződésnél parkoló)
    function joinNext(c, t, view, sJ = c.dir > 0 ? c._g.L : 0) {   // sJ: a csatlakozás helye (alapból az út vége)
      const end = at(c._g, sJ), cands = [], obs = view && view.obstacles;
      let blocked = 0;
      for (const road of W.roadsNear(end.x, end.y, 10)) {
        if (road.id === c._g.id || (road.kind !== 'ut' && road.kind !== 'utca')) continue;
        const g = geomOf(road), pr = project(g, end.x, end.y);
        if (pr.d > C.JOIN_EPS) continue;
        for (const dir of [1, -1]) {
          if ((dir > 0 ? g.L - pr.s : pr.s) < 80) continue;
          const q = at(g, pr.s);
          if (near.gates.some((k) => { const al = (k.rs - pr.s) * dir; return k.road === g.id && al > 0 && al - k.stop - C.HL < 5 && (W.gateState(k, t).red || cars.some((o) => { const b = (o._s - pr.s) * dir; return o !== c && o._g === g && o.dir === dir && b > 0 && b < al + k.stop + 3 * C.HL + C.FOLLOW_GAP; })); })) { blocked++; continue; }   // közvetlenül a csatlakozás után zárt átkelő, vagy a túloldalán nincs hely: itt vár
          if (q.tx * dir * c._dx + q.ty * dir * c._dy < -0.2) continue;   // nincs visszafordulás
          if (obs && obs.length) {
            const dx = q.tx * dir, dy = q.ty * dir, off = laneOffset(road.w), F = C.FOLLOW_GAP / 2;
            const x = q.x - dy * off + dx * F, y = q.y + dx * off + dy * F, a = Math.atan2(dy, dx);
            if (obs.some((o) => Math.abs(o.x - x) < 250 && Math.abs(o.y - y) < 250 && obbOverlap(x, y, a, C.HL + F, C.HW, o.x, o.y, o.a || 0, o.hl || C.HL, o.hw || C.HW))) { blocked++; continue; }
          }
          cands.push({ g, s: pr.s, dir });
        }
      }
      const open = cands.filter((q) => { const e = endOf(q.g, q.dir); return !e || !e.zsak || (q.dir > 0 ? q.g.L - q.s : q.s) > e.cut + 5; }); if (open.length) { cands.length = 0; cands.push(...open); }   // forduló nélküli zsákutcába csak akkor, ha nincs más
      if (!cands.length) return blocked ? 'wait' : false;
      let pool = cands;   // inkább tovább (egyenesen / enyhe kanyarral), mint éles kanyar: körbejárható, kevésbé cikkcakkos útvonal
      const fwd = cands.filter((q) => { const p = at(q.g, q.s); return p.tx * q.dir * c._dx + p.ty * q.dir * c._dy > 0.3; });
      if (fwd.length) pool = fwd;
      const win = 2 * C.HL + C.FOLLOW_GAP, free = (q) => !cars.some((o) => o !== c && o._g === q.g && o.dir === q.dir && Math.abs(o._s - q.s) < win);
      let freePool = pool.filter(free); if (!freePool.length) freePool = cands.filter(free);   // ha az előre-ág foglalt, egy szabad másik ág is jó (nem áll sorba feleslegesen)
      if (!freePool.length) return 'wait';
      const k = freePool[Math.floor(W.rand01(c._n, Math.floor(t * 8), 9) * freePool.length)];
      c._g = k.g; c._s = k.s; c.dir = k.dir; c.road = k.g.id;
      c._lat = 0; c._latT = 0;                             // a kikerülés eltolása útonként értelmes: az új úton a saját sávban kezd
      return true;
    }

    // álló járművek a sávban (view.obstacles: { x, y, a, hl, hw, id }, + a játékos járműve): a kikerülés oldal-eltolása
    // (c._latT; balra, a középvonalon át) és a megállási távolság { d, need }. A sáv-koordináta: 0 = a saját sáv közepe,
    // + = jobbra; a test oldalirányú kiterjedése az út menti (a vetület ívhossza) helyzetből, ha az akadály az úton van,
    // különben az autó saját irányából.
    function obstacleLimit(c, view) {
      const fx = c._dx, fy = c._dy, rx = -fy, ry = fx, g = c._g, off = offOf(g), R = C.LOOK + 150;
      const latMax = 2 * off + C.SWERVE_OVER, items = [];
      const consider = (o, moving) => {
        const dx = o.x - c.x, dy = o.y - c.y;
        if (Math.abs(dx) > R || Math.abs(dy) > R) return;
        const al0 = dx * fx + dy * fy, lat0 = dx * rx + dy * ry;
        if (al0 < -(C.HL + 160) || al0 > C.LOOK + 100 || Math.abs(lat0) > 250) return;
        const hl = o.hl || C.HL, hw = o.hw || C.HW;
        const push = (sRel, ll, head) => {
          const da = (o.a || 0) - head, cs = Math.abs(Math.cos(da)), sn = Math.abs(Math.sin(da));
          const hal = hl * cs + hw * sn, hla = hl * sn + hw * cs;
          if (sRel < -(C.HL + hal + 10) || sRel - hal - C.HL > C.LOOK) return;
          if (!moving && sRel < 0 && ll < -off) return;   // a túloldalon álló, amelynek a közepét már elhagyta: továbbhalad (a kanyarban ne ragadjon mellé)
          items.push({ s: sRel, hal, lo: ll - hla, hi: ll + hla, moving });
        };
        const pr = project(g, o.x, o.y);
        const onRoad = pr.d < g.road.w / 2 + 100 && pr.s > 0 && pr.s < g.L;
        if (onRoad) {                                      // az úton: az út menti koordináták (a távolabbi kanyarban is jó)
          const q = at(g, pr.s), tx = q.tx * c.dir, ty = q.ty * c.dir;
          push((pr.s - c._s) * c.dir, (o.x - q.x) * -ty + (o.y - q.y) * tx - off, Math.atan2(ty, tx));
        }
        // közelben (vagy ha nincs az úton) az autó saját iránya szerint is: a kanyarban a kettő eltér, mindkettőnek
        // meg kell felelni (óvatos)
        if (!onRoad || Math.abs(al0) < 260) push(al0, lat0 - c._lat, c.a);
      };
      if (view.obstacles) for (const o of view.obstacles) consider(o, false);
      const pl = view.player;
      if (pl && !pl.inHouse && pl.riding) {
        const b = C.BODY[pl.riding.kind] || C.BODY.auto, r = pl.riding;
        consider({ x: r.x, y: r.y, a: r.a != null ? r.a : r.angle || 0, hl: b.hl, hw: b.hw }, Math.abs(r.speed || 0) > 5);
      }
      if (!items.length) { c._latT = 0; return { d: Infinity, block: false }; }
      // ütközik-e a test L oldal-eltolásnál (L > 0: balra, L < 0: jobbra) az elemmel, m ráhagyással
      const hits = (L, it, m) => -L + C.HW > it.lo - m && -L - C.HW < it.hi + m;
      const gap = (it) => it.s - it.hal - C.HL;   // lökhárító–test távolság (út mentén)
      let blockS = Infinity, blockD = Infinity;
      const block = (it) => { if (it.s < blockS) { blockS = it.s; blockD = gap(it) - C.FOLLOW_GAP; } };
      const sw = [];   // kikerülhetők: { it, need } – need > 0: balra (a szemközti sáv felé), need < 0: kicsit jobbra
      for (const it of items) {
        if (!hits(0, it, C.SWERVE_DET) && !hits(c._lat, it, C.SWERVE_DET)) continue;
        if (it.moving) { block(it); continue; }
        if ((it.lo + it.hi) / 2 >= -off) {                 // a mi oldalunkon (a sávunkban): balról kerüljük
          const need = C.HW + C.SWERVE_MARGIN - it.lo;
          if (need > latMax) block(it); else sw.push({ it, need });
        } else {                                           // a túloldalon (a szemközti padkán): egy kicsit jobbra húzódunk
          const need = Math.min(0, -(it.hi + C.SWERVE_DET + 1 + C.HW));
          if (need < -C.SWERVE_RIGHT) block(it); else sw.push({ it, need });
        }
      }
      const act = sw.filter((q) => q.it.s < blockS);
      const lefts = act.filter((q) => q.need > 0), rights = act.filter((q) => q.need <= 0);
      let need = 0;
      if (lefts.length) for (const q of lefts) need = Math.max(need, q.need);
      else for (const q of rights) need = Math.min(need, q.need);
      let nearest = null; for (const q of act) if (!nearest || q.it.s < nearest.it.s) nearest = q;
      const alongside = act.some((q) => gap(q.it) < 0);
      let ok = act.length > 0;
      // a cél-eltolásnál egyik (blokk előtti) elemmel se ütközzön (pl. két oldalt parkolók között)
      if (ok && items.some((it) => it.s < blockS && hits(need, it, 0))) ok = false;
      // új (nagyobb) kikerülés a szemközti sávba csak akkor, ha az szabad: ennyi távon belül nem jöhet szembe senki
      if (ok && need > 0 && need > c._latT + 6) {        // (a már elkezdett kikerülés kis igazítása nem kér újabb ellenőrzést)
        let far = 0; for (const q of lefts) far = Math.max(far, q.it.s + q.it.hal + C.HL + 10);
        const FREE = 3 * far + 2 * C.HL + 100;
        for (const o of cars) {
          if (o === c) continue;
          let al;
          if (o._g === c._g) { if (o.dir === c.dir) continue; al = (o._s - c._s) * c.dir; }
          else {
            if (o._dx * fx + o._dy * fy > -C.SAME_HEADING) continue;
            const dx = o.x - c.x, dy = o.y - c.y;
            if (Math.abs(dx * rx + dy * ry) > 150) continue;
            al = dx * fx + dy * fy;
          }
          if (al > -2 * C.HL && al < FREE) { ok = false; break; }
        }
        if (ok && pl && !pl.inHouse && pl.riding) {
          const r = pl.riding, dx = r.x - c.x, dy = r.y - c.y, al = dx * fx + dy * fy, ra = r.a != null ? r.a : r.angle || 0;
          if (Math.cos(ra) * fx + Math.sin(ra) * fy < -C.SAME_HEADING && Math.abs(dx * rx + dy * ry) < 150 && al > -2 * C.HL && al < FREE) ok = false;
        }
      }
      let d = blockD;
      if (ok) {
        c._latT = need + (need > 0 ? 0.5 : need < 0 ? -0.5 : 0);
        for (const q of act) {                             // még húzódik: legfeljebb mellé ér
          const short = q.need > 0 ? c._lat < q.need - 0.25 : c._lat > q.need + 0.25;
          if (short && (q.need > 0 ? need > 0 : need <= 0)) d = Math.min(d, gap(q.it) - 2);
        }
      } else if (act.length) {
        // mellette / közvetlenül mögötte már nem húzódhat vissza (oldalt belecsúszna); különben vissza a sávba
        if (!alongside && (!nearest || gap(nearest.it) > 10)) c._latT = 0;
        if (nearest) d = Math.min(d, gap(nearest.it) - C.FOLLOW_GAP);
        if (alongside) d = Math.min(d, 0);
      } else if (!(c._lat > 1 && blockD + C.FOLLOW_GAP < 10)) c._latT = 0;   // a blokkoló mellett/előtt nem csúszik vissza
      return { d: Math.max(0, d), block: d < Infinity };
    }

    // az autó előtti legközelebbi kötöttség: { other: d (nem-autó akadályok), car: d, leader, obs: d (álló jármű), head }
    // van-e hely az autónak az átkelő túloldalán: a need (ívtávolság a közepétől) előtt ne álljon / haladjon előtte autó, ne kelljen ott megállnia (másik
    // piros átkelő, átkelő állat), és ne zárja el álló jármű, amelyet most nem tud rögtön kikerülni. → 'szabad' | 'var' (hamarosan felszabadul) | 'dugo' (álló akadály)
    function exitClear(c, gate, need, view, t) {
      for (const o of cars) if (o !== c && o._g === c._g && o.dir === c.dir) { const al = (o._s - c._s) * c.dir; if (al > 0 && al - C.HL < need) return 'var'; }
      for (const o of cars) if (o._g === c._g && o.dir !== c.dir && Math.max(o._lat, o._latT) > 5) { const al = (o._s - c._s) * c.dir; if (al > 0 && al - C.HL < need) return 'var'; }   // a sávunkba kihúzódott szembejövő
      const soon = (al, stop) => al > 0 && al - stop - 2 * C.HL < need - C.FOLLOW_GAP - C.HL;     // az ottani megállóvonalnál állva a sínre lógna
      for (const k of near.gates) if (k !== gate && k.road === gate.road) { const al = (k.rs - gate.rs) * c.dir; if (al > 0 && soon((k.rs - c._s) * c.dir, k.stop) && (W.gateState(k, t).red || W.gateState(k, t + 3).red)) return 'var'; }
      for (const cr of near.crossings) { const p = project(c._g, cr.x, cr.y); if (p.d < 30 && (p.s - gate.rs) * c.dir > 0 && soon((p.s - c._s) * c.dir, C.ANIMAL_GAP) && (W.crossingAnimal(cr, t) || W.crossingAnimal(cr, t + 1.5) || W.crossingAnimal(cr, t + 3))) return 'var'; }
      const off = offOf(c._g), latMax = 2 * off + C.SWERVE_OVER;
      const shut = (o, solid) => {                         // az út menti helyzetéből: a sávunkban van, és nem kerülhető ki
        if (Math.abs(o.x - c.x) > C.LOOK + 300 || Math.abs(o.y - c.y) > C.LOOK + 300) return false;
        const pr = project(c._g, o.x, o.y); if (pr.d > c._g.road.w / 2 + 100) return false;
        const al = (pr.s - c._s) * c.dir, q = at(c._g, pr.s), tx = q.tx * c.dir, ty = q.ty * c.dir, da = (o.a || 0) - Math.atan2(ty, tx), hl = o.hl || C.HL, hw = o.hw || C.HW;
        const hal = hl * Math.abs(Math.cos(da)) + hw * Math.abs(Math.sin(da)), hla = hl * Math.abs(Math.sin(da)) + hw * Math.abs(Math.cos(da)), ll = (o.x - q.x) * -ty + (o.y - q.y) * tx - off;
        if ((pr.s - gate.rs) * c.dir < -gate.stop || al - hal >= need || ll - hla > C.HW + C.SWERVE_DET || ll + hla < -C.HW - C.SWERVE_DET) return false;
        const come = () => cars.some((q) => q !== c && q._g === c._g && q.dir !== c.dir && (q._s - c._s) * c.dir > -2 * C.HL && (q._s - c._s) * c.dir < 900);
        return solid || come() || W.gateState(gate, t + 5).red || ll < -off || C.HW + C.SWERVE_MARGIN - (ll - hla) > latMax;
      };
      for (const o of (view.obstacles || [])) if (shut(o, false)) return 'dugo';
      const v = view.player && !view.player.inHouse && (view.player.riding || view.player);
      if (v && Math.abs(v.speed || 0) < 60) { const b = view.player.riding ? C.BODY[v.kind] || C.BODY.auto : { hl: 10, hw: 10 }; if (shut({ x: v.x, y: v.y, a: v.a, hl: b.hl, hw: b.hw }, true)) return 'dugo'; }
      return 'szabad';
    }
    // a forduló foglaltsága: 'dugo' = álló jármű van benne, 'foglalt' = másik autó épp ott jár (kis fordulóban egyszerre egy), '' = szabad
    function turnBusy(T, c, view) {
      // a körön belül, vagy a torkolat két sávjában (a be- / kihajtás előtti MOUTH px-en; az út mellett parkoló nem számít)
      const near1 = (o) => { if (Math.hypot(o.x - T.x, o.y - T.y) < T.r + 40) return true; return [T.pts[0], T.pts[T.pts.length - 1]].some((p) => { const al = (p.x - o.x) * T.ux + (p.y - o.y) * T.uy, lat = Math.abs((p.x - o.x) * T.uy - (p.y - o.y) * T.ux); return al > -60 && al < C.MOUTH && lat < 40; }); }, r = view.player && !view.player.inHouse && view.player.riding;
      if ((view.obstacles || []).some(near1) || (r && near1(r))) return 'dugo';
      return cars.some((o) => o !== c && o.road === T.id && (T.rho < 75 || o._s < 2 * C.HL + C.FOLLOW_GAP)) ? 'foglalt' : '';
    }
    function limits(c, view, t) {
      const fx = c._dx, fy = c._dy, rx = -fy, ry = fx;
      const rel = (x, y) => ({ al: (x - c.x) * fx + (y - c.y) * fy, lat: (x - c.x) * rx + (y - c.y) * ry });
      let other = Infinity, car = Infinity, leader = null, jam = false, trapped = false, hold = false;
      // lámpa: ew, ha inkább vízszintesen halad, különben ns
      const axis = Math.abs(fx) >= Math.abs(fy) ? 'ew' : 'ns';
      for (const l of near.lights) {
        const p = rel(l.x, l.y);
        if (p.al <= 0 || p.al > C.LOOK || Math.abs(p.lat) > C.LIGHT_LAT) continue;
        const st = W.lightState(l, t)[axis], d = p.al - C.STOP_LINE - C.HL;
        if (st === 'zold') continue;
        // pirosnál megáll – kivéve, ha (a sárgán már továbbhaladva) épp a vonalnál (±5 px) halad, és kényelmesen már nem tudna
        // megállni: annak nem kell satuféket húznia (a vonalhoz fékező autó a √(2·BRAKE·d) profilon van, az megáll)
        const late = (c.speed * c.speed) / (2 * C.BRAKE) > d + 2;
        const stop = st === 'piros' ? d > -5 && !(d < 5 && late) : !late;
        if (stop) other = Math.min(other, Math.max(0, d));
      }
      // vasúti átkelő / buszsáv (ADR-0050): pirosnál a megállóvonalnál megáll (kivéve, ha már nem tudna); szabad jelzésnél is csak akkor hajt rá,
      // ha a túloldalon elfér (az előtte álló kocsisor vagy a játékos nem kényszeríti a sínen várakozásra)
      for (const g of near.gates) {
        if (g.road !== c._g.id) continue;
        const al = (g.rs - c._s) * c.dir, d = al - g.stop - C.HL;
        if (Math.abs(al) < g.stop + C.HL - 12 && (g.kind === 'vonat' || W.gateState(g, t).red)) trapped = true;   // a pálya fölött van: ott nem állhat sokáig
        if (al <= 0 || al > C.LOOK || d <= -5) continue;
        const late = (c.speed * c.speed) / (2 * C.BRAKE) > d + 20, st = W.gateState(g, t);   // (a 20 px a lépésköz ráhagyása)
        if (st.red) { if (!late || st.since > 1.2) { other = Math.min(other, Math.max(0, d)); hold = true; } }
        else if (!late) { const e = exitClear(c, g, al + g.stop + 2 * C.HL + C.FOLLOW_GAP, view, t); if (e !== 'szabad') { hold = true; other = Math.min(other, Math.max(0, d)); if (e === 'dugo' && d < 20) jam = true; } }
      }
      // körforgalom (ADR-0057): a körben haladónak elsőbbsége van; a megállóvonal a kör széle előtt (a c._rnd jelzi, aki már elindult befelé)
      const rd = nextRound(c._g, c._s, c.dir);
      if (rd && rd.al < C.LOOK + 160) {
        const R = rd.e.round, d = rd.al - (R.r + C.HL + 24 - R.cut);
        if (c._rnd !== R.id && d > -12) {
          let b = roundBusy(R, rd.e.arm, c, view, c._rw != null && t - c._rw > 10), x = null; if (!b && d < 6 && !(x = roundExit(R, rd.e.arm, c, view))) b = 'foglalt';
          if (b) { other = Math.min(other, Math.max(0, d)); if (b === 'dugo' && d < 20) jam = true; if (d < 30 && c._rw == null) c._rw = t; }
          else if (d < 6) { c._rnd = R.id; c._rw = null; c._rndArm = rd.e.arm; c._out = x; c._path = roundGeom(R, rd.e.arm, x.j, c._g.road.w, x.g.road.w); }
        }
      } else if (c._rnd && !c._g.round) { c._rnd = null; c._path = null; }
      if (!rd) c._rw = null;
      // a körben (és a megállóvonalon már túl): ami a saját íve mentén előtte van, azt követi – másik autó, álló jármű
      const own = c._g.round ? c._g : c._rnd && c._path && rd ? c._path : null;
      if (own) {
        const R = own.round, s0 = c._g.round ? c._s : -rd.al;
        const ahead = (o, hl) => { if (Math.hypot(o.x - R.x, o.y - R.y) > R.r + 170) return Infinity; const p = project(own, o.x, o.y); if (p.d < 50 && p.s > s0 + 4 && p.s < own.L - 1) return Math.max(0, p.s - s0 - C.HL - hl - 26);
          if (s0 < own.L - 320) return Infinity; const e = onExit(c._out, o); return e.al > -20 && e.al < 260 && e.d < 50 && !(o._g && e.dot < 0.3) ? Math.max(0, own.L - s0 + e.al - C.HL - hl - 26) : Infinity; };   // a kihajtás utáni szakaszon álló / haladó
        for (const o of cars) if (o !== c && o._dx * fx + o._dy * fy > -0.75) { const d = ahead(o, C.HL); if (d < car) { car = d; leader = o; } }
        for (const o of view.obstacles || []) other = Math.min(other, ahead(o, o.hl || C.HL));
        const pr = riderOf(view); if (pr) other = Math.min(other, ahead(pr, pr.hl));
      }
      // forduló az út végén (ADR-0054): amíg foglalt, egy autónyival a kanyarodási pont előtt vár (a kijövőnek marad hely); ha álló jármű van benne, BLOCK_FADE után visszafordul
      const T = endOf(c._g, c.dir);
      if (T && !T.zsak) {
        const al = (c.dir > 0 ? c._g.L - T.cut - c._s : c._s - T.cut), d = al - 2 * C.HL - C.FOLLOW_GAP;
        if (al > 0 && al < C.LOOK + 160) { const b = turnBusy(T, c, view); if (b) { other = Math.min(other, Math.max(0, d)); if (b === 'dugo' && d < 20) jam = true; } }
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
        if (pl.riding && c._g.round) { /* a körben a saját íve szerint nézi (fent) */ }
        else if (pl.riding) {
          const p = rel(pl.riding.x, pl.riding.y);
          if (p.al > 0 && p.al < C.LOOK && Math.abs(p.lat) < C.PLAYER_LAT) other = Math.min(other, Math.max(0, p.al - 2 * C.HL - C.FOLLOW_GAP));
        } else {
          const p = rel(pl.x, pl.y);
          if (p.al > 0 && p.al < C.LOOK && Math.abs(p.lat) < C.PED_LAT) other = Math.min(other, Math.max(0, p.al - C.HL - C.PED_GAP));
        }
      }
      // az előtte haladó autó a saját sávban (ugyanazon az úton, egy irányban: ívhossz szerint; különben geometriailag).
      // Pontosan egy helyen álló két autónál (al ≈ 0, pl. egyszerre fordultak egy útra) a nagyobb sorszámú vár.
      let head = false;
      for (const o of cars) {
        if (o === c || (c._g.round && o.road === c.road && o._g !== c._g)) continue;   // (a körben a szög szerinti követés számít)
        let al;
        if (o._g === c._g && o.dir === c.dir) al = (o._s - c._s) * c.dir;
        else {
          const hd = o._dx * fx + o._dy * fy;
          if (hd < -C.SAME_HEADING && (c._lat > 5 || o._lat > 5)) {   // szemből, a kikerülés miatt a mi sávunkban
            if (c._g.round && onExit(c._out, o).d > C.LANE_IN) continue;   // a körből kihajtónak csak az számít, aki tényleg a kihajtó sávjába lóg (különben egymásra várnának)
            const p = rel(o.x, o.y);
            if (p.al > 0 && p.al < C.LOOK && Math.abs(p.lat) < C.HEAD_LAT) { other = Math.min(other, Math.max(0, p.al - 2 * C.HL - 20)); if (c._lat > 5) head = true; }
            continue;
          }
          if (hd < C.SAME_HEADING || c._g.round) continue;   // (a körben a saját íve szerint követ, nem az érintő irányában)
          const p = rel(o.x, o.y);
          if (Math.abs(p.lat) > C.LANE_LAT) continue;
          al = p.al;
        }
        if (al < -1e-6 || al > C.LOOK || (al <= 1e-6 && o._n > c._n)) continue;
        const d = Math.max(0, al - 2 * C.HL - C.FOLLOW_GAP);
        if (d < car) { car = d; leader = o; }
      }
      const ob = c._g.round || t < (c._free || 0) || (trapped && t < (c._flee || 0)) ? { d: Infinity } : obstacleLimit(c, view);
      if (hold && c._lat < 6) c._latT = Math.min(c._latT, 0);   // az átkelő előtt várva a saját sávjában marad
      return { other, car, leader, obs: ob.d, head, jam, trapped };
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
      const keep = [], latK = 1 - Math.exp(-C.SWERVE_RATE * dt);
      cars.forEach((c, i) => {
        const decay = Math.exp(-4 * dt);
        c._ox *= decay; c._oy *= decay;
        c._lat += (c._latT - c._lat) * latK;
        if (Math.abs(c._lat) < 0.01 && c._latT === 0) c._lat = 0;
        if (t < c._until) { c.speed = 0; c.stopped = true; place(c); keep.push(c); return; }
        c.stopped = false;
        const vmax = vmaxAt(c), d = Math.min(lim[i].other, lim[i].car, lim[i].obs);
        let v = c.speed > vmax ? Math.max(vmax, c.speed - C.BRAKE * dt) : Math.min(vmax, c.speed + C.ACCEL * dt);
        v = Math.min(v, Math.sqrt(2 * C.BRAKE * Math.max(0, d)));
        const ds = Math.min(v * dt, Math.max(0, d));
        c.speed = v;
        c._s += ds * c.dir;
        let waiting = false;
        const T = endOf(c._g, c.dir), sT = T && T.cut < Infinity ? (c.dir > 0 ? c._g.L - T.cut : T.cut) : null, win = 2 * C.HL + C.FOLLOW_GAP;
        const nr = c._g.turn ? null : nextRound(c._g, c._s, c.dir), x0 = c.x, y0 = c.y, g0 = c._g;
        if (c._g.round) {                                  // a körforgalomból kihajt a választott útra (ha ott van hely)
          if (c._s < 0) c._s = 0;
          if (c._s < c._g.a1 && c._g.a1 - c._s < 60 && !exitRoom(c._g.round, c._out, c, view)) roundReroute(c._g.round, c, view);
          if (c._s > c._g.L) {
            const { g, q } = c._out, w = laneOffset(g.road.w), p = at(g, q.s), x = p.x - p.ty * q.out * w, y = p.y + p.tx * q.out * w;
            if (cars.some((o) => o !== c && !o._g.turn && o._dx * p.tx * q.out + o._dy * p.ty * q.out > 0.5 && Math.hypot(o.x - x, o.y - y) < win)) { c._s = c._g.L; c.speed = 0; waiting = true; }
            else { const over = c._s - c._g.L; c._g = g; c.road = g.id; c.dir = q.out; c._s = q.s + over * q.out; c._lat = 0; c._latT = 0; c._rnd = null; c._path = null; }
          }
        } else if (nr && nr.al <= 0) {                     // behajt a körbe (a megállóvonalnál már megkapta az utat)
          const R = nr.e.round; if (c._rnd !== R.id || !c._path) { const q = R.arms[nr.e.arm].roads[0]; c._out = roundExit(R, nr.e.arm, c, view) || exitsOf(R, nr.e.arm)[0] || { j: nr.e.arm, g: geomOf(roadById(R, q.id)), q }; c._path = roundGeom(R, nr.e.arm, c._out.j, c._g.road.w, c._out.g.road.w); } c._g = c._path; c.road = R.id; c.dir = 1; c._s = -nr.al; c._lat = 0; c._latT = 0; c._rnd = R.id; c._rndArm = nr.e.arm;
        } else if (c._g.turn) {                            // a fordulóban: a végén vissza ugyanarra az útra, a szemközti sávba
          const F = c._g.turn, b = c._g.back, dir = F.end ? -1 : 1, s0 = F.end ? b.L - F.cut : F.cut;
          if (c._s < 0) c._s = 0;
          if (c._s > c._g.L) {
            if (cars.some((o) => o !== c && o._g === b && o.dir === dir && Math.abs(o._s - s0) < win)) { c._s = c._g.L; c.speed = 0; waiting = true; }
            else { const over = c._s - c._g.L; c._g = b; c.road = b.id; c.dir = dir; c._s = s0 + over * dir; c._lat = 0; c._latT = 0; }
          }
        } else if (T && T.zsak && sT != null && (c._s - sT) * c.dir > 0 && (c._s - sT) * c.dir < 40) {   // forduló nélküli zsákutca előtt: az utolsó kereszteződésben elkanyarodik
          const over = (c._s - sT) * c.dir, j = joinNext(c, t, view, sT);
          if (j === 'wait') { c._s = sT; c.speed = 0; waiting = true; } else if (j) c._s = Math.max(0, Math.min(c._g.L, c._s + over * c.dir));
        } else if (sT != null && !T.zsak && (c._s - sT) * c.dir > 0) {   // az út végén a fordulóba hajt (ha a bejárata szabad)
          const q = turnGeom(T, c._g), over = (c._s - sT) * c.dir;
          if (over > win) { /* a kanyarodási ponton túlról indult (lökés, teszt): az út végén fordul meg */ if (c._s > c._g.L || c._s < 0) { c._s = Math.max(0, Math.min(c._g.L, c._s)); uTurn(c); keep.push(c); return; } }
          else if (turnBusy(T, c, view))
            { c._s = sT; c.speed = 0; waiting = true; }
          else { c._g = q; c.road = q.id; c.dir = 1; c._s = over; c._lat = 0; c._latT = 0; }
        } else if (c._s > c._g.L || c._s < 0) {
          const over = c.dir > 0 ? c._s - c._g.L : -c._s, j = joinNext(c, t, view);
          if (!j) { c._s = Math.max(0, Math.min(c._g.L, c._s)); uTurn(c); keep.push(c); return; }   // zsákutca: megfordul (nem tűnik el)
          if (j === 'wait') { c._s = Math.max(0, Math.min(c._g.L, c._s)); c.speed = 0; waiting = true; }   // a célszakasz foglalt: vár
          else c._s = Math.max(0, Math.min(c._g.L, c._s + over * c.dir));
        }
        // álló jármű mögött / szemből kikerülőként / csatlakozásra várva álló: BLOCK_FADE mp után eltűnik (nincs holtpont)
        const blockedNow = c.speed < 1 && (waiting || lim[i].jam || lim[i].head || (lim[i].obs < Infinity && lim[i].obs <= d + 1e-9));
        c._blocked = blockedNow ? c._blocked + dt : 0;
        c._trap = lim[i].trapped && c.speed < 1 ? (c._trap || 0) + dt : 0;
        if (c._trap > 1.5 && !(t - (c._trapT || -99) < 4)) { c._trapT = t; c._trap = 0; c._flee = t + 4; uTurn(c); }   // a sínen rekedt: visszafordul, és a pályáról lejutásig az álló járművet sem nézi
        if (c._g.turn && Math.hypot(c.x - view.x, c.y - view.y) <= view.r * 0.95) c._blocked = 0;   // a fordulóban megvárja, amíg szabad lesz az út (se megfordulni, se kikerülni nincs hely)
        if (c._blocked > C.BLOCK_FADE) {
          if (Math.hypot(c.x - view.x, c.y - view.y) > view.r * 0.95) return;   // a látótéren kívül: eltűnik
          if (c._uG === c._g && Math.abs(c._uS - c._s) < 40 && t - c._uT < 25) { c._free = t + 4; c._latT = 0; }   // ugyanott már megfordult: két irányból is beszorult egy álló jármű mellé – kihajt
          c._uG = c._g; c._uS = c._s; c._uT = t;
          uTurn(c);                                         // a látótéren belül: megfordul, nem tűnik el a szem előtt
        }
        place(c);
        if (c._g !== g0 && (c._g.round || g0.round) && Math.hypot(c.x - x0, c.y - y0) > ds + 1.5) { c._ox += x0 - c.x; c._oy += y0 - c.y; place(c); }   // kikerülésből hajt a körbe / keskenyebb útra ki: az oldal-eltérés elhal, nem ugrik
        if (Math.hypot(c.x - view.x, c.y - view.y) > view.r * C.DESPAWN_R_FACTOR) return;   // a látótéren túl: eltűnik
        keep.push(c);
      });
      cars.length = 0; cars.push(...keep);
      // 4) spawn (a képernyőn kívül, korlátos számban)
      if (autoSpawn) {
        spawnAcc += dt;
        while (spawnAcc >= C.SPAWN_EVERY) { spawnAcc -= C.SPAWN_EVERY; if (cars.length < (view.max || C.MAX_CARS)) trySpawn(view); }
      }
    }

    return { step, bump, spawn, get cars() { return cars; } };
  }

  const Traffic = { C, create, laneOffset };
  globalThis.Traffic = Traffic;
  if (typeof module !== 'undefined') module.exports = Traffic;
})();
