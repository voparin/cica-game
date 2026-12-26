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
  const road = { id: 'e_0_0', kind: 'ut', w: opts.w || 120, pts: [] };
  for (let x = 0; x <= 4000; x += 40) road.pts.push({ x, y: 0 });
  const roads = opts.roads || [road];
  const lights = opts.light ? [opts.light] : [];
  const crossings = opts.crossing ? [opts.crossing] : [];
  return Object.assign({}, World, {
    roadsNear: () => roads,
    townAt: () => (opts.town ? { rx: 0, ry: 0, r: 5000, x: 2000, y: 0, name: 'Kamu' } : null),
    lightsIn: (x, y, r) => lights.filter((l) => Math.hypot(l.x - x, l.y - y) <= r),
    crossingsIn: (x, y, r) => crossings.filter((c) => Math.hypot(c.x - x, c.y - y) <= r),
    crossingAnimal: opts.animal || (() => null),
    roundsOn: () => [], roundsIn: () => [],              // a kamu utakon nincs körforgalom (ADR-0057)
    gatesIn: () => opts.gates || [], gateState: opts.gateState || World.gateState,
  });
}
const view = (x, y, r, player) => ({ x, y, r, player: player || { x, y, riding: null, inHouse: true } });
function run(sim, t0, t1, v, each) { let t = t0; while (t < t1 - 1e-9) { sim.step(DT, t, typeof v === 'function' ? v(t) : v); t += DT; if (each) each(t); } return t; }
const byId = (sim, id) => sim.cars.find((c) => c.id === id);
const front = (c) => c.x + C.HL;   // +x irányban haladó autó eleje
// két elforgatott téglalap behatolási mélysége (SAT; 0, ha nem metszik egymást) – a teszt saját számolása
function obbDepth(a, b) {
  const ahl = a.hl || C.HL, ahw = a.hw || 30, bhl = b.hl || C.HL, bhw = b.hw || 30;
  const ca = Math.cos(a.a), sa = Math.sin(a.a), cb = Math.cos(b.a), sb = Math.sin(b.a), dx = b.x - a.x, dy = b.y - a.y;
  let m = Infinity;
  for (const [nx, ny] of [[ca, sa], [-sa, ca], [cb, sb], [-sb, cb]]) {
    const ra = ahl * Math.abs(ca * nx + sa * ny) + ahw * Math.abs(-sa * nx + ca * ny);
    const rb = bhl * Math.abs(cb * nx + sb * ny) + bhw * Math.abs(-sb * nx + cb * ny);
    const o = ra + rb - Math.abs(dx * nx + dy * ny);
    if (o <= 0) return 0;
    m = Math.min(m, o);
  }
  return m;
}
const laneOff = (w) => (Traffic.laneOffset || ((x) => x * C.LANE_OFFSET_FACTOR))(w);   // (a régi kód RED-futásához is)
const withObs = (v, obstacles) => Object.assign({}, v, { obstacles });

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
  const off120 = Math.max(120 * C.LANE_OFFSET_FACTOR, C.LANE_MIN);
  check('(b) kamu úton: +x irányban y = +max(w/4, LANE_MIN), −x irányban y = −max(w/4, LANE_MIN)', Math.abs(byId(s2, e.id).y - off120) < 0.01 && Math.abs(byId(s2, w.id).y + off120) < 0.01);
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
  // a haladó (100 px/mp) játékos-autó mögött a követési távolságot tartja (nem kerüli ki)
  let minGapP = Infinity;
  const ridAt = (t) => { const x = 2300 + 100 * t; return { x, y: 30, riding: { x, y: 30, a: 0, speed: 100, kind: 'auto' }, inHouse: false }; };
  run(s2, 0, 8, (t) => view(2000, 0, 2500, ridAt(t)), (t) => { const q = byId(s2, c.id); if (q) minGapP = Math.min(minGapP, ridAt(t).x - C.HL - front(q)); });
  const cc = byId(s2, c.id);
  check(`(d) a játékos haladó autója mögött tartja a távolságot (legkisebb rés ${Math.round(minGapP)}, sávban: y ${cc ? cc.y.toFixed(1) : '-'})`,
    cc && minGapP >= C.FOLLOW_GAP - 5 && Math.abs(cc.y - laneOff(120)) < 1);
  // az álló játékos-autó: vagy mögötte áll, vagy (szabad szemközti sávnál) kikerüli – de sosem fut bele
  const s2b = Traffic.create(fakeWorld(), { autoSpawn: false }), cb = s2b.spawn('e_0_0', 1500, 1);
  const ridS = { x: 2300, y: 30, riding: { x: 2300, y: 30, a: 0, speed: 0, kind: 'auto' }, inHouse: false };
  let ovS = 0;
  run(s2b, 0, 6, view(2000, 0, 1500, ridS), () => { const q = byId(s2b, cb.id); if (q) ovS = Math.max(ovS, obbDepth(q, ridS.riding)); });
  check(`(d) a játékos álló autójába sem fut bele (mélység ${ovS.toFixed(1)})`, ovS <= 3);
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

// --- (f) az út végén (zsákutca) megfordul, nem tűnik el ---
{
  const sim = Traffic.create(fakeWorld(), { autoSpawn: false });
  const car = sim.spawn('e_0_0', 3700, 1), back = sim.spawn('e_0_0', 300, -1);
  run(sim, 0, 4, view(2000, 0, 3000));
  const c1 = byId(sim, car.id), c2 = byId(sim, back.id);
  check('(f) az út végén (+x) megfordul (nem tűnik el): visszafelé (−x) halad', !!c1 && Math.cos(c1.a) < -0.9 && c1.x < 3990);
  check('(f) az út elején (−x irányban) is megfordul, és +x felé halad', !!c2 && Math.cos(c2.a) > 0.9 && sim.cars.length === 2);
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

// --- (j) sáv-eltolás: legalább LANE_MIN, így a szembejövő autók teste nem fedi egymást a keskeny utcán sem ---
{
  check('(j) C.LANE_MIN = 31, Traffic.laneOffset(w) = max(0,25·w, LANE_MIN)', C.LANE_MIN === 31 && typeof Traffic.laneOffset === 'function'
    && Traffic.laneOffset(104) === 31 && Traffic.laneOffset(160) === 40);
  const sim = Traffic.create(fakeWorld({ w: 104, town: true }), { autoSpawn: false });
  const a = sim.spawn('e_0_0', 1000, 1), b = sim.spawn('e_0_0', 3000, -1);
  let maxOv = 0, met = false;
  run(sim, 0, 14, view(2000, 0, 2500), () => {
    const A = byId(sim, a.id), B = byId(sim, b.id);
    if (A && B) { maxOv = Math.max(maxOv, obbDepth(A, B)); if (A.x > B.x) met = true; }
  });
  check(`(j) a 104 széles utcán a szembejövők elhaladnak egymás mellett átfedés nélkül (mélység ${maxOv.toFixed(1)})`, met && maxOv === 0);
}

// --- (k) álló (parkoló / mozgatott) jármű az úton: kikerüli, vagy megáll mögötte, majd ~6 s után eltűnik ---
{
  const w = 110, park = { id: 'p1', x: 2000, y: 0.275 * w, a: 0, hl: 60, hw: 30 };   // a World járműhelyének valódi eltolása (0,55·w/2)
  const sim = Traffic.create(fakeWorld({ w }), { autoSpawn: false }), car = sim.spawn('e_0_0', 1000, 1);
  let maxOv = 0, minV = Infinity;
  run(sim, 0, 7, withObs(view(2000, 0, 2500), [park]), (t) => {
    const c = byId(sim, car.id); if (!c) return;
    maxOv = Math.max(maxOv, obbDepth(c, park)); if (t > 2) minV = Math.min(minV, c.speed);
  });
  const c1 = byId(sim, car.id);
  check(`(k) a padkán parkoló autót megállás nélkül kikerüli (x ${c1 ? Math.round(c1.x) : '-'}, legkisebb sebesség ${minV.toFixed(0)}, mélység ${maxOv.toFixed(1)})`,
    c1 && c1.x > 2400 && minV > 20 && maxOv <= 3);
  check(`(k) a kikerülés után visszatér a sávjába (y ${c1 ? c1.y.toFixed(1) : '-'})`, c1 && Math.abs(c1.y - laneOff(w)) < 2);
  // szembejövő forgalom: megvárja, amíg elhalad, és csak utána kerül; senkibe sem fut bele
  const s2 = Traffic.create(fakeWorld({ w }), { autoSpawn: false });
  const a = s2.spawn('e_0_0', 1500, 1), b = s2.spawn('e_0_0', 2900, -1, { speed: C.ROAD_SPEED });
  let ovAB = 0, ovAP = 0;
  run(s2, 0, 10, withObs(view(2000, 0, 2500), [park]), () => {
    const A = byId(s2, a.id), B = byId(s2, b.id);
    if (A) ovAP = Math.max(ovAP, obbDepth(A, park));
    if (A && B) ovAB = Math.max(ovAB, obbDepth(A, B));
  });
  const A2 = byId(s2, a.id);
  check(`(k) szembejövő mellett nem kerül bele (A–B ${ovAB.toFixed(1)}, A–parkoló ${ovAP.toFixed(1)}), utána továbbmegy`, ovAB <= 3 && ovAP <= 3 && A2 && A2.x > 2300);
  // keresztben álló jármű (nem kerülhető ki): mögötte megáll, kb. 6 s múlva eltűnik (nincs holtpont)
  const wall = { id: 'p2', x: 2000, y: 0, a: Math.PI / 2, hl: 60, hw: 30 };
  const s3 = Traffic.create(fakeWorld({ w }), { autoSpawn: false }), d = s3.spawn('e_0_0', 1000, 1);
  let ov3 = 0, stopT = null, goneT = null;
  let turned3 = false;
  run(s3, 0, 20, withObs(view(2000, 0, 2500), [wall]), (t) => {
    const c = byId(s3, d.id);
    if (!c) { if (goneT == null) goneT = t; return; }
    if (Math.cos(c.a) < -0.5) turned3 = true;
    ov3 = Math.max(ov3, obbDepth(c, wall));
    if (c.speed < 1 && stopT == null) stopT = t;
  });
  check(`(k) a nem kikerülhető jármű előtt megáll (mélység ${ov3.toFixed(1)})`, stopT != null && ov3 === 0);
  check(`(k) álló helyzetben ~6 s után a látótéren belül megfordul, nem tűnik el (állt ${stopT != null ? stopT.toFixed(1) : '-'} s-tól)`, goneT == null && turned3);
  const s4 = Traffic.create(fakeWorld({ w }), { autoSpawn: false }), d4 = s4.spawn('e_0_0', 1000, 1);
  let gone4 = null; run(s4, 0, 20, withObs(view(4500, 0, 2800), [wall]), (tt) => { if (!byId(s4, d4.id) && gone4 == null) gone4 = tt; });
  check(`(k) a látótér pereme közelében (>0,95·r) állva ~6 s után eltűnik (eltűnt ${gone4 != null ? gone4.toFixed(1) : '-'} s-kor)`, gone4 != null && gone4 > 6 && gone4 < 14);
  // a játékos (álló) járműve az út keresztben, a sáv szélén (lat 55/70/85): nem fut bele
  for (const lat of [55, 70, 85]) {
    const s4 = Traffic.create(fakeWorld({ w }), { autoSpawn: false }), e = s4.spawn('e_0_0', 1000, 1);
    const ry = laneOff(w) + lat, rid = { x: 2000, y: ry, a: Math.PI / 2, speed: 0, kind: 'auto' };
    let ov = 0;
    run(s4, 0, 14, view(2000, 0, 2500, { x: 2000, y: ry, riding: rid, inHouse: false }), () => { const c = byId(s4, e.id); if (c) ov = Math.max(ov, obbDepth(c, rid)); });
    check(`(k) a játékos keresztben álló autójába (sávtól ${lat} px) nem fut bele (mélység ${ov.toFixed(1)})`, ov <= 3);
  }
  // valódi országúton, egy valódi járműhelynél
  const sp = World.spawnPoint(); let slot = null, road = null;
  for (let k = 0; k < 40 && !slot; k++) {
    for (const v of World.vehicleSlotsIn(sp.x + k * 3000, sp.y + 1500, 1500)) {
      if (v.kind !== 'auto') continue;
      const rd = World.roadDist(v.x, v.y);
      if (rd.road && rd.road.kind === 'ut') { slot = v; road = rd.road; break; }
    }
  }
  if (!slot) check('(k) valódi járműhely található', false);
  else {
    const sim5 = Traffic.create(World, { autoSpawn: false });
    // a helyhez legközelebbi pont ívhossza, és az irány, amelyben a hely a jobb oldalon van
    let cum = 0, best = Infinity, bs = 0, side = 1;
    for (let i = 1; i < road.pts.length; i++) {
      const p = road.pts[i - 1], q = road.pts[i], vx = q.x - p.x, vy = q.y - p.y, l = Math.hypot(vx, vy);
      const u = Math.max(0, Math.min(1, ((slot.x - p.x) * vx + (slot.y - p.y) * vy) / (l * l)));
      const d = Math.hypot(slot.x - p.x - vx * u, slot.y - p.y - vy * u);
      if (d < best) { best = d; bs = cum + l * u; side = ((slot.x - p.x) * -vy + (slot.y - p.y) * vx) > 0 ? 1 : -1; }
      cum += l;
    }
    const obs = World.vehicleSlotsIn(slot.x, slot.y, 1500).map((v) => ({ id: v.id, x: v.x, y: v.y, a: v.a, hl: v.kind === 'lo' ? 80 : 60, hw: v.kind === 'lo' ? 20 : 30 }));
    let car5 = null;   // a kezdőhely ne essen egy másik járműhelyre
    for (const back of [500, 420, 600, 350, 700]) {
      car5 = sim5.spawn(road, side > 0 ? bs - back : bs + back, side, { speed: 0 });
      if (obs.every((o) => Math.hypot(o.x - car5.x, o.y - car5.y) > 200)) break;
      sim5.cars.length = 0;
    }
    let ov5 = 0;
    run(sim5, 1000, 1015, withObs(view(slot.x, slot.y, 2000), obs), () => { const c = byId(sim5, car5.id); if (c) for (const o of obs) ov5 = Math.max(ov5, obbDepth(c, o)); });
    check(`(k) valódi országúton (${road.id}, w ${road.w}) a parkoló autó testébe sem fut bele (mélység ${ov5.toFixed(1)})`, ov5 <= 3);
  }
  // a spawn nem esik álló jármű közelébe
  const s6 = Traffic.create(fakeWorld({ w }), { autoSpawn: true });
  const many = []; for (let x = 120; x < 4000; x += 400) many.push({ id: 'q' + x, x, y: 0.275 * w, a: 0, hl: 60, hw: 30 });
  let bad = 0; const seen6 = new Set();
  run(s6, 0, 30, withObs(view(2000, 0, 900), many), () => {
    for (const c of s6.cars) if (!seen6.has(c.id)) { seen6.add(c.id); if (many.some((o) => obbDepth(c, o) > 0 || Math.hypot(o.x - c.x, o.y - c.y) < 2 * C.HL + C.FOLLOW_GAP)) bad++; }
  });
  check(`(k) a spawn nem esik álló jármű közelébe (${bad}/${seen6.size})`, seen6.size > 0 && bad === 0);
}

// --- (l) két autó ugyanarra az útra fordul ugyanabban a lépésben: nem csúsznak egymásba, és nem ragadnak le ---
{
  const A = { id: 'e_a', kind: 'ut', w: 120, pts: [] }, B = { id: 'e_b', kind: 'ut', w: 120, pts: [] }, T = { id: 'e_t', kind: 'ut', w: 120, pts: [] };
  for (let i = 0; i <= 50; i++) A.pts.push({ x: i * 40, y: 0 });
  for (let i = 0; i <= 50; i++) B.pts.push({ x: 1000 + i * 20, y: -2000 * Math.sin(Math.PI / 3) + i * 40 * Math.sin(Math.PI / 3) });   // 60°-ban érkezik: nem látják egymást előre
  for (let x = 2000; x <= 12000; x += 40) T.pts.push({ x, y: 0 });
  const sim = Traffic.create(fakeWorld({ roads: [A, B, T] }), { autoSpawn: false });
  const lb = 2000;
  const a = sim.spawn(A, 1800, 1, { speed: 0 }), b = sim.spawn(B, lb - 200, 1, { speed: 0 });
  let worst = 0, still = 0, maxStill = 0;
  run(sim, 0, 20, view(6000, 0, 8000), () => {
    const P = byId(sim, a.id), Q = byId(sim, b.id);
    if (P && Q) {
      if (P.road === 'e_t' && Q.road === 'e_t') worst = Math.max(worst, obbDepth(P, Q));   // (a csatlakozás előtti, kereszteződésbeli átfedés ismert korlát)
      const s = Math.min(P.speed, Q.speed); still = s < 1 ? still + DT : 0; maxStill = Math.max(maxStill, still);
    }
  });
  const P = byId(sim, a.id), Q = byId(sim, b.id);
  check(`(l) mindkettő a közös útra fordul (${P && P.road}, ${Q && Q.road})`, P && Q && P.road === 'e_t' && Q.road === 'e_t');
  check(`(l) nem csúsznak egymásba (legnagyobb mélység ${worst.toFixed(1)} ≤ 5)`, worst <= 5);
  check(`(l) egyik sem ragad le (leghosszabb közös állás ${maxStill.toFixed(1)} s)`, maxStill < 5 && P && Q && Math.min(P.x, Q.x) > 4000);
  // a már az úton (a csatlakozásnál) álló autóra sem fordul rá
  const s2 = Traffic.create(fakeWorld({ roads: [A, B, T] }), { autoSpawn: false });
  const q = s2.spawn(T, 40, 1, { speed: 0 }), r = s2.spawn(A, 1700, 1, { speed: 150 });
  let ov2 = 0;
  run(s2, 0, 3, view(6000, 0, 8000, { x: 2100, y: 30, riding: null, inHouse: false }), () => { const Q2 = byId(s2, q.id), R2 = byId(s2, r.id); if (Q2 && R2) ov2 = Math.max(ov2, obbDepth(Q2, R2)); });
  check(`(l) a csatlakozásnál álló autóra nem fordul rá (mélység ${ov2.toFixed(1)})`, ov2 <= 5);
}

// --- (m) pirosra váltáskor a megállóvonalnál (≤ 5 px) haladó autó nem fékez le hirtelen, hanem áthalad ---
{
  const l = { id: 'l_m', x: 2000, y: 0, phase: 0, poles: [] };   // [10,12) sárga, 12-től piros
  const sim = Traffic.create(fakeWorld({ light: l, town: true }), { autoSpawn: false });
  const c = sim.spawn('e_0_0', 2000 - C.STOP_LINE - C.HL - 3, 1, { speed: C.TOWN_SPEED });
  let minV = Infinity;
  run(sim, 11.995, 13, view(2000, 0, 1500), () => { const q = byId(sim, c.id); if (q) minV = Math.min(minV, q.speed); });
  check(`(m) a vonal előtt 3 px-re pirosra váltáskor továbbhalad (legkisebb sebesség ${minV.toFixed(0)})`, byId(sim, c.id).x > 2000 && minV > 100);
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

// --- (l) sebességkorlát: városban ≤ 30 km/h (150 px/mp), országúton az út korlátja (60/70 → 300/350 px/mp) ---
{
  const roads = World.roadsNear(1500, 1500, 9000).filter((r) => { if (r.kind !== 'ut') return false; let l = 0; for (let i = 1; i < r.pts.length; i++) l += Math.hypot(r.pts[i].x - r.pts[i - 1].x, r.pts[i].y - r.pts[i - 1].y); return l > 2000; });
  const r60 = roads.find((r) => World.speedLimit(r) === 60), r70 = roads.find((r) => World.speedLimit(r) === 70);
  const top = (road) => { const sim = Traffic.create(World, { autoSpawn: false }), m = road.pts[Math.floor(road.pts.length / 2)]; const car = sim.spawn(road, 200, 1, { speed: 0 }); let mx = 0; run(sim, 0, 4.2, view(car.x, car.y, 3000), () => { const c = byId(sim, car.id); if (c) mx = Math.max(mx, c.speed); }); return mx; };
  const a = top(r60), b = top(r70);
  check(`(l) országúton a sebesség az út korlátja szerint: 60 → ${Math.round(a)} px/mp, 70 → ${Math.round(b)} px/mp`, a > 280 && a <= 300 + 1 && b > 330 && b <= 350 + 1);
  const st = World.townAt(World.spawnPoint().x, World.spawnPoint().y), ur = World.roadsNear(st.x, st.y, 300).find((r) => r.kind === 'utca' && r.pts.length > 1);
  const sim = Traffic.create(World, { autoSpawn: false }), car = sim.spawn(ur, 100, 1, { speed: 0 }); let mxT = 0;
  run(sim, 0, 6, view(car.x, car.y, 3000), () => { const c = byId(sim, car.id); if (c) mxT = Math.max(mxT, c.speed); });
  check(`(l) városi utcán legfeljebb 30 km/h (150 px/mp): ${Math.round(mxT)}`, mxT <= 151);
}

// --- (m) a látótéren belül nem tűnik el autó (csak zsákutcánál megfordul), a spawn nem fürtöz ---
{
  const sp = World.spawnPoint(), R = 900, sim = Traffic.create(World), seen = new Map(), born = new Set(); let vanishedIn = 0, maxClose = 0;
  run(sim, 0, 300, view(sp.x, sp.y, R), (t) => {
    const now = new Set(sim.cars.map((c) => c.id));
    for (const [id, c] of seen) if (!now.has(id) && Math.hypot(c.x - sp.x, c.y - sp.y) < 0.9 * R) vanishedIn++;
    seen.clear(); for (const c of sim.cars) seen.set(c.id, { x: c.x, y: c.y });
    for (const c of sim.cars) if (!born.has(c.id)) { born.add(c.id); if (t > 1) maxClose = Math.max(maxClose, sim.cars.filter((o) => o !== c && Math.hypot(o.x - c.x, o.y - c.y) < C.CROWD_R).length); }
  });
  check(`(m) 5 perc alatt a látótér 0,9·r-én belül egy autó sem tűnik el (${vanishedIn})`, vanishedIn === 0);
  check(`(m) a spawn nem fürtöz: születéskor ${C.CROWD_R} px-en belül legfeljebb ${C.CROWD_N} másik autó (${maxClose})`, maxClose <= C.CROWD_N);
}

// --- (n) fordulók (ADR-0054): minden autó végigmegy a hurkon és visszatér a saját útjára; nem tűnik el, nem ugrik ---
{
  let back = 0, gone = 0, jump = 0, close = 0; const T = World.turnsIn(1500, 1500, 9500);
  for (const F of T) {
    const sim = Traffic.create(World, { autoSpawn: false }), R = World.roadsNear(F.x, F.y, 300).find((q) => q.id === F.road), g = R.pts.reduce((a, p, i) => (i ? a + Math.hypot(p.x - R.pts[i - 1].x, p.y - R.pts[i - 1].y) : 0), 0), d = Math.min(g - 10, F.cut + 250);
    const c = sim.spawn(R, F.end ? g - d : d, F.end ? 1 : -1), c2 = sim.spawn(R, F.end ? Math.max(0, g - d - 200) : Math.min(g, d + 200), F.end ? 1 : -1); let on = false, ok = false, p = { x: c.x, y: c.y };
    run(sim, 50, 71, view(F.x, F.y, 900), () => { const q = byId(sim, c.id), o = c2 && byId(sim, c2.id); if (!q) return; if ((q.road === F.id || p.r === F.id) && Math.hypot(q.x - p.x, q.y - p.y) > 12) jump++; p = { x: q.x, y: q.y, r: q.road }; if (q.road === F.id) on = true; else if (on && q.road === F.road) ok = true; if (o && (q.road === F.id || o.road === F.id) && Math.hypot(o.x - q.x, o.y - q.y) < 50) close++; });
    if (ok) back++; if (!byId(sim, c.id) && !ok) gone++;
  }
  check(`(n) mind a ${T.length} fordulóból visszajön az autó a saját útjára (${back}), egy sem tűnik el (${gone})`, T.length > 20 && back === T.length && gone === 0);
  check(`(n) a fordulóba be- és kihajtáskor, és közben sincs ugrás (${jump}) és két autó nem ér egymásba (${close})`, jump === 0 && close === 0);
  // álló jármű a fordulóban (valódi méret, 120 × 60): két autó közül egyik sem hajt bele, nem lógnak egymásba, visszafordulnak; aki bent van, megvárja, míg elviszik
  const corners = (o) => [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([i, j]) => [o.x + Math.cos(o.a) * 60 * i - Math.sin(o.a) * 30 * j, o.y + Math.sin(o.a) * 60 * i + Math.cos(o.a) * 30 * j]);
  const pen = (A, B) => Math.min(...[A.a, A.a + Math.PI / 2, B.a, B.a + Math.PI / 2].map((o) => { const p = (Q) => corners(Q).map((k) => k[0] * Math.cos(o) + k[1] * Math.sin(o)), a = p(A), b = p(B); return Math.min(Math.max(...a) - Math.min(...b), Math.max(...b) - Math.min(...a)); }));
  const setup = (F, far) => { const sim = Traffic.create(World, { autoSpawn: false }), R = World.roadsNear(F.x, F.y, 300).find((q) => q.id === F.road), g = R.pts.reduce((a, p, i) => (i ? a + Math.hypot(p.x - R.pts[i - 1].x, p.y - R.pts[i - 1].y) : 0), 0), put = (d) => (g > d + 5 ? sim.spawn(R, F.end ? g - d : d, F.end ? 1 : -1) : null); return { sim, c: put(Math.min(g - 6, F.cut + far)), c2: put(F.cut + far + 200) }; };
  const parked = (F, f) => { const i = Math.max(1, Math.round((F.pts.length - 1) * f)), a = F.pts[i - 1], b = F.pts[i]; return { id: 'z', x: a.x, y: a.y, a: Math.atan2(b.y - a.y, b.x - a.x), hl: 60, hw: 30 }; };
  let hit = 0, turnedBack = 0, tried = 0, waits = 0, inside = 0;
  for (const F of T) for (const f of [0.1, 0.5, 0.9]) {
    const { sim, c, c2 } = setup(F, 280), o = parked(F, f), v = { ...view(F.x, F.y, 900), obstacles: [o] }; tried++; let bad = false, dir0 = c.dir;
    run(sim, 50, 72, v, () => { for (const q of sim.cars) if (pen(q, o) > 8) bad = true; const q = byId(sim, c.id), q2 = c2 && byId(sim, c2.id); if (q && q.road === F.id) bad = true; if (q && q.dir !== dir0 && q.road === F.road) dir0 = 9; if (q && q2 && q.dir === c2.dir && q.road === q2.road && pen(q, q2) > 8 && dir0 !== 9) bad = true; });
    if (bad) hit++; if (dir0 === 9 || (byId(sim, c.id) && byId(sim, c.id).road !== F.road)) turnedBack++;
  }
  for (const F of T.filter((q) => q.rho >= 75)) {         // már bent jár, amikor elé állnak: vár, nem hajt át, és szabad úton kijut
    const { sim, c } = setup(F, 120), o = parked(F, 0.8), v = view(F.x, F.y, 900); let k = 0; while (k++ < 600 && !(byId(sim, c.id).road === F.id)) sim.step(DT, 50 + k * DT, v); if (byId(sim, c.id).road !== F.id) continue; inside++;
    let bad = false; run(sim, 90, 110, { ...v, obstacles: [o] }, () => { const q = byId(sim, c.id); if (!q || pen(q, o) > 12 || q.road !== F.id) bad = true; }); run(sim, 110, 115, v); const q = byId(sim, c.id); if (!bad && q && q.road !== F.id) waits++;
  }
  { const all = T.filter((F) => { const { sim, c } = setup(F, 250); let on = false; run(sim, 50, 62, { ...view(F.x, F.y, 900), obstacles: World.vehicleSlotsIn(F.x, F.y, 1200).map((q) => ({ id: q.id, x: q.x, y: q.y, a: q.a, hl: 60, hw: 30 })) }, () => { const q = byId(sim, c.id); if (q && q.road === F.id) on = true; }); return on; }).length; check(`(n) a szabályosan parkoló járművek egyik fordulót sem zárják el (${all} / ${T.length})`, all === T.length); }
  check(`(n) ha álló jármű van a fordulóban: senki nem hajt bele (${hit}), visszafordul (${turnedBack} / ${tried})`, hit === 0 && turnedBack === tried);
  check(`(n) aki már bent van, megvárja, amíg szabad az út, aztán kijut (${waits} / ${inside})`, inside > 0 && waits === inside);
  { const sp = World.spawnPoint(), n = (max) => { const sim = Traffic.create(World); let m = 0; run(sim, 0, 60, { ...view(sp.x, sp.y, 2400), max }, () => { m = Math.max(m, sim.cars.length); }); return m; }, a = n(0), b = n(24); check(`(n) a belső nézet nagyobb körében több autó lehet: ${a} ≤ ${C.MAX_CARS}, ${b} ≤ 24`, a <= C.MAX_CARS && b > C.MAX_CARS && b <= 24); }
  let lost = 0; for (const F of T.slice(0, 8)) { const sim = Traffic.create(World), seen = new Map(), v = view(F.x, F.y, 1100); run(sim, 5, 60, v, () => { const now = new Set(sim.cars.map((c) => c.id)); for (const [id, q] of seen) if (!now.has(id) && Math.hypot(q.x - F.x, q.y - F.y) < 0.9 * v.r) lost++; seen.clear(); for (const c of sim.cars) seen.set(c.id, { x: c.x, y: c.y }); }); }
  check(`(n) élő forgalomban a fordulók körül egy autó sem tűnik el a látótéren belül (${lost})`, lost === 0);
}

// --- (o) körforgalom (ADR-0057) ---
{
  const L = World.roundsIn(900, 900, 9000), K = [L.find((R) => !R.town), L.find((R) => R.town)];
  const cor = (o) => [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([i, j]) => [o.x + Math.cos(o.a) * 56 * i - Math.sin(o.a) * 24 * j, o.y + Math.sin(o.a) * 56 * i + Math.cos(o.a) * 24 * j]);
  const over = (A, B) => { let m = Infinity; const a = cor(A), b = cor(B); for (const q of [A.a, A.a + Math.PI / 2, B.a, B.a + Math.PI / 2]) { const p = (c) => c.map((k) => k[0] * Math.cos(q) + k[1] * Math.sin(q)), x = p(a), y = p(b); m = Math.min(m, Math.max(...x) - Math.min(...y), Math.max(...y) - Math.min(...x)); } return m; };
  // minden körben, a valódi parkolókkal, illetve egy a kar mellett / a kijáratban álló autóval sem ragad be a forgalom
  const slots = (R) => World.vehicleSlotsIn(R.x, R.y, 1500).map((q) => ({ id: q.id, x: q.x, y: q.y, a: q.a, hl: q.kind === 'lo' ? 45 : 60, hw: q.kind === 'lo' ? 18 : 30 }));
  const at = (R, k, d, o) => { const a = R.arms[k].ang; return [{ id: 'p', x: R.x + Math.cos(a) * d - Math.sin(a) * o, y: R.y + Math.sin(a) * d + Math.cos(a) * o, a, hl: 60, hw: 30 }]; };
  const beside = (R, k, da, d) => { const a = R.arms[k].ang + da; return [{ id: 'p', x: R.x + Math.cos(a) * (R.r + d), y: R.y + Math.sin(a) * (R.r + d), a: a + Math.PI / 2, hl: 60, hw: 30 }]; };   // a füvön, két kar között
  for (const [name, obs] of [['parkolókkal', slots], ['kijáratban álló autóval', (R) => at(R, 0, R.r + 70, 28)], ['bejáratban álló autóval', (R) => at(R, 1, R.r + 130, -28)],
    ['mellette álló autóval (1)', (R, n) => slots(R).concat(beside(R, n % 4, 0.5, 56))], ['mellette álló autóval (2)', (R, n) => slots(R).concat(beside(R, (n + 1) % 4, 0.78, 44))], ['mellette álló autóval (3)', (R, n) => slots(R).concat(beside(R, (n + 2) % 4, 1, 70))]]) {
    let worst = 0, few = Infinity, late = Infinity, jump = 0;
    for (const R of L) {
      const sim = Traffic.create(World), st = new Map(), prev = new Map(), v = { ...view(R.x, R.y, 1100), obstacles: obs(R, L.indexOf(R)) }; let n = 0, last = 0, k = 0;
      run(sim, 0, 120, v, () => { k++; for (const c of sim.cars) { const p = prev.get(c.id), d = Math.hypot(c.x - R.x, c.y - R.y); if (d < R.r + 60) { const w = c.speed < 1 ? (st.get(c.id) || 0) + DT : 0; st.set(c.id, w); if (d < R.r + 20) worst = Math.max(worst, w); if (p && Math.hypot(c.x - p.x, c.y - p.y) > c.speed * DT + 8) jump++; } if (p && p.road !== R.id && c.road === R.id) { n++; last = k * DT; } prev.set(c.id, { x: c.x, y: c.y, road: c.road }); } });
      few = Math.min(few, n); late = Math.min(late, last);
    }
    check(`(o) mind a ${L.length} kör ${name}: folyamatos a forgalom (legkevesebb behajtás ${few}, az utolsó ${late.toFixed(0)}. mp, leghosszabb állás a körben ${worst.toFixed(0)} mp, ugrás ${jump})`, few >= 10 && late > 90 && worst < 25 && jump === 0);
  }
  for (const R of K) {
    const sim = Traffic.create(World), name = R.town || 'országút', prev = new Map(); let through = 0, isle = 0, jump = 0, lost = 0, pairs = 0, fast = 0; const outs = new Set();
    run(sim, 5, 125, view(R.x, R.y, 1100), () => {
      const now = new Set(); for (const c of sim.cars) { now.add(c.id); const p = prev.get(c.id), d = Math.hypot(c.x - R.x, c.y - R.y); if (d < R.isle + 20) isle++; if (c.road === R.id && c.speed > C.ROUND_SPEED + 40) fast++; if (p && d < R.r + 200 && Math.hypot(c.x - p.x, c.y - p.y) > 10) jump++; if (p && p.road === R.id && c.road !== R.id) { through++; outs.add(c.road); } prev.set(c.id, { x: c.x, y: c.y, road: c.road }); }
      for (const [k, p] of prev) if (!now.has(k)) { if (Math.hypot(p.x - R.x, p.y - R.y) < 1000) lost++; prev.delete(k); }
      const N = sim.cars.filter((c) => Math.hypot(c.x - R.x, c.y - R.y) < R.r + 40); for (let i = 0; i < N.length; i++) for (let j = i + 1; j < N.length; j++) if (over(N[i], N[j]) > 14) pairs++;
    });
    check(`(o) ${name}: az autók áthaladnak (${through}), több irányba (${outs.size}), a szigetre nem hajtanak (${isle}), lassítanak (${fast})`, through >= 25 && outs.size >= 3 && isle === 0 && fast === 0);
    check(`(o) ${name}: nincs ugrás (${jump}), eltűnés (${lost}), összeérő autó (${pairs} képkocka)`, jump === 0 && lost === 0 && pairs <= 120);
    // elsőbbség: a körben haladó előtt a behajtó megáll, utána továbbmegy
    const V3 = view(R.x, R.y, 3000), s2 = Traffic.create(World, { autoSpawn: false }), q0 = R.arms[0].roads[0], q1 = R.arms[1].roads[0], put = (q, d) => s2.spawn(q.id, q.s + q.out * d, -q.out); s2.step(DT, 0, V3); const a = put(q1, 260), b = put(q0, 330); let both = 0, done = new Set();
    run(s2, 0, 25, view(R.x, R.y, 3000), () => { const A = byId(s2, a.id), B = byId(s2, b.id); if (A && B && over(A, B) > 6) both++; for (const c of [A, B]) if (c && c.road === R.id) done.add(c.id); });
    check(`(o) ${name}: két érkező autó egymás után, érintkezés nélkül jut át`, both === 0 && done.size === 2);
    // álló jármű a körben: nem hajt bele senki, és amikor elmegy, megindulnak
    const s3 = Traffic.create(World, { autoSpawn: false }); s3.step(DT, 0, V3); const m = R.arms[0].ang + 0.5, o = { id: 'o', x: R.x + Math.cos(m) * R.rho, y: R.y + Math.sin(m) * R.rho, a: m, hl: 60 }, e = s3.spawn(q1.id, q1.s + q1.out * 420, -q1.out); let hit = 0, in3 = 0;
    run(s3, 0, 5, { ...view(R.x, R.y, 3000), obstacles: [o] }, () => { const E = byId(s3, e.id); if (E && over(E, o) > 0) hit++; if (E && E.road === R.id) in3++; });
    const near = byId(s3, e.id); run(s3, 5, 25, view(R.x, R.y, 3000), () => { const E = byId(s3, e.id); if (E && E.road === R.id) in3 = -1; });
    check(`(o) ${name}: álló járműnél kint vár, utána behajt`, hit === 0 && !!near && in3 === -1);
  }
}

console.log(failed ? `\n${failed} teszt elbukott` : '\nMinden forgalom-teszt rendben');
process.exit(failed ? 1 : 0);
