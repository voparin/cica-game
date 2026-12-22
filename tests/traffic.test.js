'use strict';
// A forgalmi szimuláció (traffic.js) tesztje: kamu (kézzel szerkesztett) és valódi világon, böngésző nélkül.
// Futtatás: node tests/traffic.test.js   (kilépési kód 0 = minden rendben, függőség nélkül)

const World = require('../world.js');
const Traffic = require('../traffic.js');

let failed = 0;
function check(name, cond) { console.log(`${cond ? '✓' : '✗'} ${name}`); if (!cond) failed++; }

const C = Traffic.C, DT = 1 / 60;

// --- kamu világ: egyetlen egyenes országút (0,0) → (4000,0), w = 120; opcionális lámpa és átkelő ---
function fakeWorld(opts = {}) {
  const road = { id: 'e_0_0', kind: 'ut', w: 120, pts: [] };
  for (let x = 0; x <= 4000; x += 40) road.pts.push({ x, y: 0 });
  const lights = opts.light ? [opts.light] : [];
  const crossings = opts.crossing ? [opts.crossing] : [];
  return Object.assign({}, World, {
    roadsNear: () => [road],
    townAt: () => (opts.town ? { rx: 0, ry: 0, r: 5000, x: 2000, y: 0, name: 'Kamu' } : null),
    lightsIn: (x, y, r) => lights.filter((l) => Math.hypot(l.x - x, l.y - y) <= r),
    crossingsIn: (x, y, r) => crossings.filter((c) => Math.hypot(c.x - x, c.y - y) <= r),
    crossingAnimal: opts.animal || (() => null),
  });
}
const view = (x, y, r, player) => ({ x, y, r, player: player || { x, y, riding: null, inHouse: true } });
function run(sim, t0, t1, v, each) { let t = t0; while (t < t1 - 1e-9) { sim.step(DT, t, typeof v === 'function' ? v(t) : v); t += DT; if (each) each(t); } return t; }
const byId = (sim, id) => sim.cars.find((c) => c.id === id);
const front = (c) => c.x + C.HL;   // +x irányban haladó autó eleje

// --- (a) spawn: a nézet körül, a látótéren kívül, legfeljebb MAX_CARS ---
{
  const sp = World.spawnPoint(), R = 900, sim = Traffic.create(World);
  const seen = new Set(); let okOut = true, okMax = true, minD = Infinity;
  run(sim, 0, 40, view(sp.x, sp.y, R), () => {
    if (sim.cars.length > C.MAX_CARS) okMax = false;
    for (const c of sim.cars) if (!seen.has(c.id)) {
      seen.add(c.id); const d = Math.hypot(c.x - sp.x, c.y - sp.y); minD = Math.min(minD, d);
      if (d < R || d > C.DESPAWN_R_FACTOR * R) okOut = false;
    }
  });
  check(`(a) spawn: van forgalom (${seen.size} autó 40 s alatt)`, seen.size >= 5);
  check(`(a) spawn: mind a látótéren kívül jelenik meg (legkisebb táv ${Math.round(minD)} ≥ ${R})`, okOut);
  check('(a) spawn: soha nincs MAX_CARS-nál több aktív autó', okMax && C.MAX_CARS >= 8 && C.MAX_CARS <= 16);
}

// --- (b) az autók az úton, a haladási irány jobb oldalán ---
{
  const sp = World.spawnPoint(), R = 900, sim = Traffic.create(World);
  let n = 0, onRoad = 0, right = 0;
  run(sim, 0, 30, view(sp.x, sp.y, R), () => {
    for (const c of sim.cars) {
      const road = World.roadsNear(c.x, c.y, 200).find((r) => r.id === c.road);
      if (!road) continue;
      // a legközelebbi középvonal-pont és érintő
      let best = Infinity, fx = 0, fy = 0, tx = 1, ty = 0;
      for (let i = 1; i < road.pts.length; i++) {
        const a = road.pts[i - 1], b = road.pts[i], vx = b.x - a.x, vy = b.y - a.y, l2 = vx * vx + vy * vy;
        const u = l2 ? Math.max(0, Math.min(1, ((c.x - a.x) * vx + (c.y - a.y) * vy) / l2)) : 0;
        const px = a.x + vx * u, py = a.y + vy * u, d = Math.hypot(c.x - px, c.y - py);
        if (d < best) { best = d; fx = px; fy = py; const l = Math.sqrt(l2) || 1; tx = vx / l; ty = vy / l; }
      }
      n++;
      if (best <= road.w / 2) onRoad++;
      const dx = tx * c.dir, dy = ty * c.dir;            // haladási irány; a jobb kéz (−dy, dx)
      if ((c.x - fx) * -dy + (c.y - fy) * dx > 5) right++;
    }
  });
  check(`(b) az autók az úttesten vannak (${onRoad}/${n})`, n > 100 && onRoad === n);
  check(`(b) a haladási irány jobb oldalán (${right}/${n})`, right >= n * 0.98);
  const fw = fakeWorld(), s2 = Traffic.create(fw, { autoSpawn: false });
  const e = s2.spawn('e_0_0', 1000, 1), w = s2.spawn('e_0_0', 3000, -1);
  s2.step(DT, 0, view(2000, 0, 2000));
  check('(b) kamu úton: +x irányban y = +w/4, −x irányban y = −w/4', Math.abs(byId(s2, e.id).y - 120 * C.LANE_OFFSET_FACTOR) < 0.01 && Math.abs(byId(s2, w.id).y + 120 * C.LANE_OFFSET_FACTOR) < 0.01);
  check('(b) városban lassabb, mint országúton, és mindkettő a játékos csúcssebessége (520) alatt', C.TOWN_SPEED < C.ROAD_SPEED && C.ROAD_SPEED < 520);
}

// --- (c) piros lámpánál a megállóvonal előtt áll, zöldnél elindul ---
{
  // a phase = 12: t ∈ [0,10) ew piros, [10,12) sárga, [12,22) zöld
  const light = { id: 'l_kamu', x: 2000, y: 0, phase: 12, poles: [] };
  const sim = Traffic.create(fakeWorld({ light }), { autoSpawn: false });
  const car = sim.spawn('e_0_0', 1400, 1), V = view(1800, 0, 1500);
  let crossed = false;
  run(sim, 0, 9.5, V, () => { if (front(byId(sim, car.id)) > light.x - C.STOP_LINE + 1) crossed = true; });
  const c1 = byId(sim, car.id);
  check(`(c) pirosnál nem lépi át a megállóvonalat (eleje ${Math.round(front(c1))} ≤ ${light.x - C.STOP_LINE})`, !crossed);
  check(`(c) pirosnál áll, a vonal közelében (sebesség ${c1.speed.toFixed(1)})`, c1.speed < 1 && front(c1) > light.x - C.STOP_LINE - 30);
  run(sim, 9.5, 11.9, V);
  check('(c) sárgánál (piros után) még áll', byId(sim, car.id).speed < 1);
  run(sim, 11.9, 16, V);
  const c2 = byId(sim, car.id);
  check(`(c) zöldnél elindul és áthalad (x = ${Math.round(c2 ? c2.x : -1)})`, c2 && c2.x > light.x + 100 && c2.speed > 50);
  // sárga a zöld után: messziről megáll, a vonal előtt közvetlenül (nem tud megállni) továbbmegy
  const l2 = { id: 'l_kamu2', x: 2000, y: 0, phase: 0, poles: [] };   // t ∈ [0,10) zöld, [10,12) sárga
  const s3 = Traffic.create(fakeWorld({ light: l2, town: true }), { autoSpawn: false });
  const near = s3.spawn('e_0_0', 2000 - C.STOP_LINE - C.HL - 8, 1, { speed: C.TOWN_SPEED });
  run(s3, 9.9, 13, view(2000, 0, 1500));
  check('(c) sárgánál, ha már nem tud megállni, továbbhalad', byId(s3, near.id).x > 2000);
}

// --- (d) követési távolság egy álló autó mögött; nincs ütközés ---
{
  const sim = Traffic.create(fakeWorld(), { autoSpawn: false });
  const ped = { x: 2400, y: 30, riding: null, inHouse: false };   // gyalogos játékos az úton (+x sáv)
  const a = sim.spawn('e_0_0', 1500, 1), b = sim.spawn('e_0_0', 1100, 1);
  let minGap = Infinity, pedOk = true;
  run(sim, 0, 15, view(2000, 0, 1500, ped), () => {
    const A = byId(sim, a.id), B = byId(sim, b.id);
    minGap = Math.min(minGap, A.x - B.x - 2 * C.HL);
    if (front(A) > ped.x - 10) pedOk = false;
  });
  const A = byId(sim, a.id), B = byId(sim, b.id);
  check(`(d) a gyalogos játékos előtt megáll (eleje ${Math.round(front(A))} < ${ped.x})`, pedOk && A.speed < 1);
  check(`(d) a hátsó autó a követési távolságot tartja (legkisebb rés ${minGap.toFixed(1)} ≥ ${C.FOLLOW_GAP})`, minGap >= C.FOLLOW_GAP - 1 && B.speed < 1);
  check('(d) a rés álló helyzetben nem túl nagy (a sor összezárkózik)', A.x - B.x - 2 * C.HL < C.FOLLOW_GAP + 40);
  // a játékos járműve is akadály: mögötte tartja a távolságot
  const s2 = Traffic.create(fakeWorld(), { autoSpawn: false }), c = s2.spawn('e_0_0', 1500, 1);
  const rid = { x: 2300, y: 30, riding: { x: 2300, y: 30, a: 0, speed: 0, kind: 'auto' }, inHouse: false };
  run(s2, 0, 12, view(2000, 0, 1500, rid));
  const cc = byId(s2, c.id);
  check(`(d) a játékos álló autója mögött is megáll (rés ${Math.round(2300 - C.HL - front(cc))})`, cc.speed < 1 && 2300 - C.HL - front(cc) >= C.FOLLOW_GAP - 1);
  // a szembe sávban álló gyalogos nem állítja meg
  const s3 = Traffic.create(fakeWorld(), { autoSpawn: false }), d = s3.spawn('e_0_0', 1500, 1);
  run(s3, 0, 6, view(2000, 0, 1500, { x: 2000, y: -40, riding: null, inHouse: false }));
  check('(d) a szemközti sávban álló gyalogos nem állítja meg', byId(s3, d.id).x > 2100);
  // a gyalogos ellép: a sor továbbindul
  run(sim, 15, 19, view(2000, 0, 1500, { x: 2400, y: 300, riding: null, inHouse: false }));
  check('(d) a gyalogos ellépése után mindkettő továbbmegy', byId(sim, a.id).x > 2500 && byId(sim, b.id).x > 2300);
}

// --- (e) átkelő állat előtt lassít/megáll, az átkelés után elindul ---
{
  const crossing = { id: 'c_kamu', x: 2000, y: 0, a: 0, kind: 'tehen', cycle: 100, phase: 0, road: 'e_0_0', w: 120 };
  const animal = (c, t) => (t >= 2 && t < 8 ? { x: c.x, y: c.y + 60 - (t - 2) * 20, a: -Math.PI / 2, kind: 'tehen', moving: true } : null);
  const sim = Traffic.create(fakeWorld({ crossing, animal }), { autoSpawn: false });
  const car = sim.spawn('e_0_0', 1000, 1); let ok = true;
  run(sim, 0, 7.9, view(1800, 0, 1500), (t) => { const c = byId(sim, car.id); if (t > 2.05 && front(c) > crossing.x - 20) ok = false; });
  const c1 = byId(sim, car.id);
  check(`(e) az átkelő állat előtt megáll (eleje ${Math.round(front(c1))})`, ok && c1.speed < 1);
  run(sim, 7.9, 14, view(1800, 0, 1500));
  check('(e) az átkelés után továbbmegy', byId(sim, car.id).x > crossing.x + 100);
}

// --- (f) az út végén eltűnik ---
{
  const sim = Traffic.create(fakeWorld(), { autoSpawn: false });
  const car = sim.spawn('e_0_0', 3700, 1), back = sim.spawn('e_0_0', 300, -1);
  run(sim, 0, 4, view(3500, 0, 2000));
  check('(f) az út végén (+x) eltűnik', !byId(sim, car.id));
  check('(f) az út elején (−x irányban) is eltűnik', !byId(sim, back.id) && sim.cars.length === 0);
  const s2 = Traffic.create(fakeWorld(), { autoSpawn: false }), far = s2.spawn('e_0_0', 2000, 1);
  s2.step(DT, 0, view(2000 - 2000, 0, 1000));
  check('(f) a nézettől DESPAWN_R_FACTOR·r-en túl eltűnik', !byId(s2, far.id));
}

// --- (g) a bump megállítja 1–2 mp-re, majd továbbmegy ---
{
  const sim = Traffic.create(fakeWorld(), { autoSpawn: false }), V = view(2000, 0, 1500);
  const car = sim.spawn('e_0_0', 1000, 1);
  run(sim, 0, 2, V);
  const c = byId(sim, car.id), sp0 = c.speed;
  sim.bump(c, { x: 0, y: 10 });
  check('(g) a bump után azonnal áll, stopped = true', c.speed === 0 && c.stopped === true && sp0 > 50);
  run(sim, 2, 2.95, V);
  check('(g) 0,95 mp múlva még áll', byId(sim, car.id).speed < 1 && byId(sim, car.id).stopped);
  run(sim, 2.95, 4.5, V);
  check('(g) 2,5 mp múlva újra megy', byId(sim, car.id).speed > 10 && !byId(sim, car.id).stopped);
  check('(g) a bump egy nem létező autóra nem dob hibát', (() => { try { sim.bump({ id: 'nincs' }, 5); sim.bump(null); return true; } catch (e) { return false; } })());
}

// --- (h) determinizmus ---
{
  const sp = World.spawnPoint();
  const go = () => {
    const sim = Traffic.create(World);
    run(sim, 100, 130, (t) => view(sp.x + (t - 100) * 60, sp.y, 900, { x: sp.x, y: sp.y, riding: null, inHouse: false }));
    return JSON.stringify(sim.cars.map((c) => [c.id, c.x, c.y, c.a, c.speed, c.model, c.color, c.road, c.dir, c.stopped]));
  };
  const a = go(), b = go();
  check(`(h) két azonos bemenetű futás azonos (${JSON.parse(a).length} autó)`, a === b && JSON.parse(a).length > 0);
  const cars = JSON.parse(a);
  check('(h) modell és szín a World listáiból', cars.every((c) => World.CAR_MODELS.includes(c[5]) && World.CAR_COLORS.includes(c[6])));
}

// --- (i) 10 perc 60 fps-sel: nincs NaN, ≤ MAX_CARS, nem ragad senki ---
{
  const sp = World.spawnPoint(), sim = Traffic.create(World);
  let nan = false, over = false, gone = 0, maxStill = 0; const still = new Map(), prev = new Set();
  const t0 = Date.now();
  // az első 5 percben a város közepén áll a nézet, utána keletre indul az országúton (más városok, utak)
  run(sim, 0, 600, (t) => view(sp.x + Math.max(0, t - 300) * 80, sp.y, 1000), () => {
    if (sim.cars.length > C.MAX_CARS) over = true;
    const now = new Set();
    for (const c of sim.cars) {
      now.add(c.id);
      if (![c.x, c.y, c.a, c.speed].every(Number.isFinite)) nan = true;
      const s = c.speed < 1 ? (still.get(c.id) || 0) + DT : 0;
      still.set(c.id, s); if (s > maxStill) maxStill = s;
    }
    for (const id of prev) if (!now.has(id)) { gone++; still.delete(id); }
    prev.clear(); for (const id of now) prev.add(id);
  });
  const ms = Date.now() - t0;
  check('(i) nincs NaN/Infinity', !nan);
  check('(i) soha nincs MAX_CARS-nál több autó', !over);
  check(`(i) sok autó eltűnik / halad tovább (${gone})`, gone >= 40);
  check(`(i) egyik sem áll egyfolytában 40 mp-nél tovább (leghosszabb ${maxStill.toFixed(1)} s)`, maxStill < 40);
  check(`(i) gyors: 36 000 lépés ${ms} ms (< 15 s)`, ms < 15000);
}

console.log(failed ? `\n${failed} teszt elbukott` : '\nMinden forgalom-teszt rendben');
process.exit(failed ? 1 : 0);
