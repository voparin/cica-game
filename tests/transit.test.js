'use strict';
// A menetrendszerinti busz és vonat, a vasúti átkelők és a buszsáv tesztje (ADR-0040, 0049, 0050) – a valódi szigeten, böngésző nélkül.
// Futtatás: node tests/transit.test.js   (kilépési kód 0 = minden rendben, függőség nélkül)
const W = require('../world.js'), Traffic = require('../traffic.js');
let failed = 0;
function check(name, cond) { console.log(`${cond ? '✓' : '✗'} ${name}`); if (!cond) failed++; }

const TR = W.transit(), K = W.TRANSIT, towns = W.townsOnIsland(), bus = TR.lines.filter((l) => l.kind === 'bus'), vonat = TR.lines.filter((l) => l.kind === 'vonat');
const ks = (l) => Array.from({ length: l.fleet }, (_, k) => k), dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
// két elforgatott téglalap átfed-e (saját számolás)
function overlap(a, b) {
  const dx = b.x - a.x, dy = b.y - a.y, ca = Math.cos(a.a), sa = Math.sin(a.a), cb = Math.cos(b.a), sb = Math.sin(b.a);
  for (const [nx, ny] of [[ca, sa], [-sa, ca], [cb, sb], [-sb, cb]]) if (a.hl * Math.abs(ca * nx + sa * ny) + a.hw * Math.abs(-sa * nx + ca * ny) + b.hl * Math.abs(cb * nx + sb * ny) + b.hw * Math.abs(-sb * nx + cb * ny) <= Math.abs(dx * nx + dy * ny)) return false;
  return true;
}
const bodies = (l, k, t) => W.transitCars(l, k, t).map((c) => ({ ...c, hl: l.kind === 'bus' ? K.BUS_HL : K.CAR_LEN / 2, hw: l.kind === 'bus' ? K.BUS_HW : K.CAR_HW, line: l.id }));

// --- vonalak, megállók, menetrend ---
check('≥ 2 buszkör és ≥ 1 vonatkör, befagyasztott, ugyanaz az objektum, zárt pálya, ≥ 3 megálló', bus.length >= 2 && vonat.length >= 1 && Object.isFrozen(TR) && Object.isFrozen(TR.lines[0]) && Object.isFrozen(TR.gates) && W.transit() === TR
  && TR.lines.every((l) => l.loop && dist(l.path[0], l.path[l.path.length - 1]) < 1e-6 && l.stops.length >= 3));
check('a megállók a települések mellett, a szigeten; a pálya a szigeten belül', TR.lines.every((l) => l.stops.every((s) => { const t = towns.find((q) => q.name === s.town), d = dist(s, t); return W.inIsland(s.x, s.y) && d > t.r && d < t.r + (l.kind === 'bus' ? 220 : 450); })
  && Math.abs(l.cum[l.cum.length - 1] - l.len) < 1e-6 && l.len > 5000 && l.path.every((p) => W.inIsland(p.x, p.y, 100))));
check('a pálya sima: nincs hajtű (a kanyarok sugara: busz ≥ 85, vonat ≥ 150 px)', TR.lines.every((l) => { const P = l.path, n = P.length - 1; let R = Infinity;
  for (let i = 0; i < n; i++) { const a = P[(i - 3 + n) % n], b = P[i], c = P[(i + 3) % n], ar = Math.abs((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)) / 2; R = Math.min(R, dist(a, b) * dist(b, c) * dist(a, c) / 4 / (ar || 1e-9)); } return R >= (l.kind === 'bus' ? 85 : 150); }));
check('a menetrend periodikus és folytonos, a megállóban a megállónál áll, lassít és gyorsít', TR.lines.every((l) => ks(l).every((k) => {
  let prev = W.transitAt(l, k, 0), slow = false;
  for (let t = 0.25; t <= l.period * 1.1; t += 0.25) {
    const v = W.transitAt(l, k, t); if (![v.x, v.y, v.a, v.v, v.wait].every(Number.isFinite) || v.wait < 0 || dist(v, prev) > l.speed * 0.25 + 2 || Math.abs(v.v - prev.v) > l.accel * 0.25 * 1.6 + 1) return false;
    if (v.at >= 0 && dist(v, l.stops[v.at]) > 2) return false; if (v.v > 5 && v.v < l.speed / 2) slow = true; prev = v;
  }
  return slow && dist(W.transitAt(l, k, 7), W.transitAt(l, k, 7 + l.period)) < 1e-6;
})));
check('minden megállóban ≥ DWELL mp-ig áll jármű, a leghosszabb állás ≤ 40 mp', TR.lines.every((l) => l.stops.every((_, i) => l.tEnd[i] - l.tStart[i] >= K.DWELL - 1e-9 && l.tEnd[i] - l.tStart[i] <= 40)));
check('a transitNext egyezik a léptetett kereséssel', TR.lines.every((l) => l.stops.every((_, idx) => { for (let t = 3.3; t < l.period; t += 23.7) { let w = 0; while (w < l.period * 2 && !ks(l).some((k) => W.transitAt(l, k, t + w).at === idx)) w += 0.05; if (Math.abs(W.transitNext(l, idx, t) - w) > 0.06) return false; } return true; })));
check('a kezdővárosban van buszmegálló', bus.some((l) => l.stops.some((s) => s.town === towns.find((t) => t.rx === 0 && t.ry === 0).name)));
check('a busz és a vonat más településeket is összeköt, és van ≥ 2 átszálló (≤ 250 px)', (() => {
  const bt = new Set(bus.flatMap((l) => l.stops.map((s) => s.town))), vt = new Set(vonat.flatMap((l) => l.stops.map((s) => s.town)));
  const near = [...bt].filter((n) => bus.some((b) => b.stops.some((s) => s.town === n && s.hub && vonat.some((v) => v.stops.some((q) => q.town === n && q.hub && dist(q, s) <= 250)))));
  return [...bt].filter((n) => !vt.has(n)).length >= 2 && [...vt].filter((n) => !bt.has(n)).length >= 2 && near.length >= 2;
})());
check('a szerelvény kocsijai a sínen, 90–110 px-re egymástól, a mozdony elöl', vonat.every((l) => [0, 9, 31, 77].every((t) => { const c = W.transitCars(l, 0, t); return c.length === l.cars && c[c.length - 1].loco && c.every((q, i) => (!i || (dist(q, c[i - 1]) > 90 && dist(q, c[i - 1]) < 110)) && l.path.some((p) => dist(p, q) < 14)); })));

// --- a pályák helye ---
const onRoad = (p, pad) => { const r = W.roadDist(p.x, p.y); return r.road && r.d < r.road.w / 2 + pad; };
check('a buszsáv az úttesten KÍVÜL fut (útra csak az átkelőkben lép), a vonat csak keresztezi az utat', TR.lines.every((l) => l.path.every((p) => !onRoad(p, l.kind === 'bus' ? K.LANE_HW : 0) || TR.gates.some((g) => dist(g, p) < g.w / 2 / 0.6 + 80))));
check('a pálya nem megy házba, tóba, hegybe, településre', TR.lines.every((l) => l.path.every((p, i) => { if (i % 2) return true; const pad = l.w / 2 + 8;
  return !W.housesIn(p.x, p.y, 260).some((h) => Math.hypot(Math.max(0, Math.abs(h.x - p.x) - h.w / 2), Math.max(0, Math.abs(h.y - p.y) - h.h / 2)) < pad) && !W.circlesIn(p.x, p.y, 400).some((c) => dist(c, p) < c.r + pad) && !towns.some((t) => dist(t, p) < t.r); })));
{
  const q = [900, 900, 6400], v = new Map(); for (let x = -3000; x < 5400; x += 1200) for (let y = -3000; y < 5400; y += 1200) for (const s of W.vehicleSlotsIn(x, y, 900)) v.set(s.id, s);
  const signs = W.signsIn(...q), raw = W.gen.signsIn(...q);
  check('fa, tábla, parkoló jármű nincs a pályákon', W.treesIn(...q).every((t) => !W.onTracks(t.x, t.y, 10)) && signs.every((t) => !W.onTracks(t.x, t.y, 6)) && [...v.values()].every((t) => !W.onTracks(t.x, t.y, t.kind === 'lo' ? 80 : 60)));
  check('a buszsáv miatt arrébb tett táblák nem az úton és nem házban állnak', signs.length > 100 && signs.every((s) => !W.onRoad(s.x, s.y) && !W.housesIn(s.x, s.y, 220).some((h) => Math.abs(h.x - s.x) < h.w / 2 && Math.abs(h.y - s.y) < h.h / 2)) && raw.length >= signs.length);
}

// --- átkelők ---
const rg = TR.gates.filter((g) => g.kind === 'vonat'), roadRg = rg.filter((g) => g.road);
check(`minden sín–út keresztezésnél van sorompó (${roadRg.length} átkelő), 45°-nál nem laposabb`, roadRg.length >= 6 && vonat.every((l) => l.path.every((p) => !onRoad(p, -20) || roadRg.some((g) => dist(g, p) < 200))) && rg.every((g) => Math.abs(Math.sin(g.a - g.ta)) > 0.7));
check('az átkelők nincsenek a vasútállomáson, és a sorompók töve nem az úton áll', roadRg.every((g) => vonat.every((l) => l.stops.every((s) => dist(s, g) > 240)) && g.arms.length === 2 && g.arms.every((m) => !W.onRoad(m.x, m.y))));
{
  let ok = true, lead = Infinity, over = 0;
  for (const g of rg) for (const l of vonat) {
    const half = g.w / 2;
    let redSince = null, inside = false;
    for (let t = 0; t < l.period; t += 0.1) {
      const st = W.gateState(g, t); if (st.red) { if (redSince === null) redSince = t; } else redSince = null;
      let on = false; for (const k of ks(l)) for (const b of bodies(l, k, t)) if (dist(b, g) < 300 && overlap(b, { x: g.x, y: g.y, a: g.a, hl: 20, hw: half })) on = true;
      if (on) { over++; if (!st.red || st.arm < 0.999) ok = false; if (!inside && redSince !== null && redSince > 0) lead = Math.min(lead, t - redSince); }
      inside = on;
    }
  }
  check(`amíg vonat van az átkelőben, a sorompó zárva és villog (${over} minta); a lámpa ≥ 6 mp-cel előbb jelez (${lead.toFixed(1)})`, ok && over > 100 && lead >= 6);
}
check('a kar fokozatosan mozog; az átkelő az idő ≥ 70%-ában nyitva; a buszos átkelőnek nincs karja', TR.gates.every((g) => { let open = 0, n = 0, prev = W.gateState(g, 0).arm; for (let t = 0.05; t < g.period; t += 0.05) { const s = W.gateState(g, t); if (Math.abs(s.arm - prev) > 0.05) return false; prev = s.arm; n++; if (!s.red) open++; if (g.kind === 'busz' && s.arm) return false; } return open / n >= 0.7; }));
{
  let hit = 0, wrong = 0; const T = Math.max(...bus.map((l) => l.period));
  for (let t = 0; t < T; t += 0.15) { const tr = vonat.flatMap((l) => ks(l).flatMap((k) => bodies(l, k, t))); for (const l of bus) for (const k of ks(l)) { const [b] = bodies(l, k, t); for (const c of tr) if (dist(b, c) < 200 && overlap(b, c)) hit++; for (const g of rg) if (!g.road && dist(g, b) < 300 && W.gateState(g, t).arm > 0.5 && overlap(b, { x: g.x, y: g.y, a: g.a, hl: K.RAIL_HW, hw: g.w / 2 })) wrong++; } }
  check('a busz sosem ér a vonathoz, és zárt sorompónál nincs a sínen', hit === 0 && wrong === 0);
}
{
  let n = 0, bad = 0; const T = Math.max(...bus.map((l) => l.period));
  for (const c of W.crossingsIn(900, 900, 6400)) for (let t = 0; t < T; t += 0.5) { const an = W.crossingAnimal(c, t); if (!an) continue; n++; for (const l of TR.lines) for (const k of ks(l)) for (const b of bodies(l, k, t)) if (dist(b, an) < 150 && overlap(b, { x: an.x, y: an.y, a: 0, hl: 10, hw: 10 })) bad++; }
  check(`átkelő állat nem kerül busz / vonat elé (${n} minta)`, n > 100 && bad === 0);
}

// --- forgalom az átkelőkben: az autók megállnak, senki sem ér a vonathoz / buszhoz, utána továbbmennek ---
// extra: az átkelő után, a sávban álló jármű (a játékos ott hagyott autója); a világ parkoló járművei mindig akadályok
function flow(g, T0, T1, extra) {
  const DT = 1 / 30, sim = Traffic.create(W), wait = new Map(), r = { hits: 0, stopped: 0, went: 0, pass: 0, track: 0, still: 0, thru: 0, out: 0 };
  const obs = W.vehicleSlotsIn(g.x, g.y, 1900).map((v) => ({ id: v.id, x: v.x, y: v.y, a: v.a, hl: v.kind === 'lo' ? 80 : 60, hw: v.kind === 'lo' ? 20 : 30 })).concat(extra || []), side = new Map(), on = new Map(), rest = new Map(), inn = new Set();
  const road = W.roadsNear(g.x, g.y, 300).find((q) => q.id === g.road); let L = 0, next = T0 + 1; for (let i = 1; i < road.pts.length; i++) L += dist(road.pts[i], road.pts[i - 1]);
  for (let t = T0; t < T1; t += DT) {
    if (t >= next) { next += 16; for (const dir of [1, -1]) { const s = g.rs - dir * 420; if (s > 90 && s < L - 90 && !TR.gates.some((q) => q.road === g.road && Math.abs(q.rs - s) < 250) && !sim.cars.some((c) => c.road === g.road && Math.abs(c._s - s) < 260)) sim.spawn(road, s, dir); } }   // a ritkán járt utakon is legyen forgalom
    sim.step(DT, t, { x: g.x, y: g.y, r: 900, obstacles: obs, player: { x: g.x, y: g.y, riding: null, inHouse: true } });
    const bs = TR.lines.flatMap((l) => ks(l).flatMap((k) => (dist(W.transitAt(l, k, t), g) < 900 ? bodies(l, k, t) : [])));
    for (const c of sim.cars) {
      if (c.road === g.road) {
        for (const o of extra || []) if (overlap(o, { x: c.x, y: c.y, a: c.a, hl: 45, hw: 14 })) { if (!inn.has(c.id)) r.thru++; inn.add(c.id); } else inn.delete(c.id);   // az álló járművön áthajt
        if (c.road === g.road && c.speed < 1 && W.gateState(g, t).red && Math.abs(Math.abs((c._s - g.rs)) - g.stop - 60) < 25 && (g.rs - c._s) * c.dir > 0 && c._lat > 20) r.out++;   // a pirosnál kihúzódva áll
        if (dist(c, g) < 330 && c.speed < 1) { const n = (rest.get(c.id) || 0) + DT; rest.set(c.id, n); r.still = Math.max(r.still, n); } else rest.delete(c.id);
        const al = (c.x - g.x) * Math.cos(g.a) + (c.y - g.y) * Math.sin(g.a), sd = Math.sign(al);
        if (dist(c, g) < 260) { if (c.speed < 1 && W.gateState(g, t).red) { if (!wait.has(c.id)) r.stopped++; wait.set(c.id, 1); } else if (c.speed > 100 && wait.delete(c.id)) r.went++; if (side.get(c.id) === -sd) r.pass++; side.set(c.id, sd); } else side.delete(c.id);
        if (g.kind === 'vonat' && Math.abs(al) < K.RAIL_HW + 40 && dist(c, g) < 200 && c.speed < 1) { const n = (on.get(c.id) || 0) + DT; on.set(c.id, n); r.track = Math.max(r.track, n); } else on.delete(c.id);
      }
      for (const b of bs) if (dist(b, c) < 200 && overlap(b, { x: c.x, y: c.y, a: c.a, hl: 60, hw: 28 })) { r.hits++; if (!r.first) r.first = `${g.id} t=${t.toFixed(1)} ${b.line} ${c.road} ${c.id} v=${Math.round(c.speed)} d=${Math.round(dist(c, g))}`; }
    }
  }
  return r;
}
{
  const R = TR.gates.filter((q) => q.road).map((g) => ({ g, r: flow(g, 100, 260) })), sum = (k) => R.reduce((n, q) => n + q.r[k], 0); for (const { r } of R) if (r.first) console.log('  ', r.first);
  check(`forgalom a parkoló járművekkel: a pirosnál megállnak (${sum('stopped')}), továbbmennek (${sum('went')}), ütközés nincs (${sum('hits')})`, sum('hits') === 0 && sum('stopped') >= 10 && sum('went') >= sum('stopped') * 0.5);
  if (process.env.RESZLET) for (const { g, r } of R) console.log(g.id, g.road, JSON.stringify(r));
  check(`forgalom: az átkelőkön áthaladnak (${sum('pass')}), a sínen senki sem áll 3 mp-nél tovább (${Math.max(...R.map((q) => q.r.track)).toFixed(1)})`, R.every((q) => (q.r.pass >= 3 || q.r.still === 0) && q.r.track <= 3) && R.filter((q) => q.r.pass < 3).length <= 1);
}
{
  let hits = 0, track = 0, few = 0, still = 0, thru = 0, out = 0;
  for (const D of [90, 150]) for (const g of roadRg) { const q = W.roadsNear(g.x, g.y, 300).find((r) => r.id === g.road), off = Traffic.laneOffset(q.w); let cu = 0, i = 1; while (i < q.pts.length - 1 && cu + dist(q.pts[i], q.pts[i - 1]) < g.rs + g.stop + D) cu += dist(q.pts[i], q.pts[i - 1]), i++;
    const p = q.pts[i - 1], n = q.pts[i], A = Math.atan2(n.y - p.y, n.x - p.x), l = g.rs + g.stop + D - cu; const r = flow(g, 100, 220, [{ id: 'hagyott', x: p.x + Math.cos(A) * l - Math.sin(A) * off, y: p.y + Math.sin(A) * l + Math.cos(A) * off, a: A, hl: 60, hw: 30 }]); hits += r.hits; track = Math.max(track, r.track); few += r.pass; still = Math.max(still, r.still); thru += r.thru; out += r.out; if (r.first) console.log('  ', r.first); if (process.env.RESZLET) console.log('hagyott', D, g.id, JSON.stringify(r)); }
  check(`az átkelő után hagyott autó nem okoz dugót: áthaladás ${few}, ütközés ${hits}, áthajtás az álló autón (${thru}), pirosnál kihúzódva ${out}, állás a sínen ≤ 8 mp (${track.toFixed(1)}), bárhol ≤ 40 mp (${still.toFixed(1)})`, hits === 0 && thru === 0 && out === 0 && few >= 60 && track <= 8 && still <= 40);
}
check('a peron és az állomásépület nem ér a buszsávhoz, és a busz megállótáblája sem áll bennük', vonat.every((l) => l.stops.every((s) => { const sd = s.side, a = sd > 0 ? s.a : s.a + Math.PI, px = s.x - Math.sin(s.a) * 48 * sd, py = s.y + Math.cos(s.a) * 48 * sd;
  const inside = (p, pad) => { const dx = p.x - px, dy = p.y - py, lx = dx * Math.cos(a) + dy * Math.sin(a), ly = -dx * Math.sin(a) + dy * Math.cos(a); return lx > -152 - pad && lx < 112 + pad && ly > -14 - pad && ly < 52 + pad; };
  return bus.every((b) => b.path.every((p) => !inside(p, K.LANE_HW + 2)) && b.stops.every((q) => !inside({ x: q.x - Math.sin(q.a) * 44 * q.side, y: q.y + Math.cos(q.a) * 44 * q.side }, 10))); })));
check('a sín és a buszsáv csak az átkelőkben ér egymáshoz', vonat.every((l) => l.path.every((p) => bus.every((b) => !b.path.some((q) => dist(p, q) < K.RAIL_HW + K.LANE_HW + 4) || rg.some((g) => !g.road && dist(g, p) < 160)))));

// ---- átszállás (ADR-0062): a busz megvárja a vonatot ----
check('minden átszállónál, minden busz legalább 5 mp-ig együtt áll a vonattal, és a vonat a busz indulása előtt beér', bus.every((l) => l.stops.every((s, i) => !s.hub || ks(l).every((k) => {
  const tr = vonat[0], j = tr.stops.findIndex((q) => q.town === s.town); let both = 0, end = false;
  for (let t = 0; t < l.period; t += 0.1) { const here = W.transitAt(l, k, t).at === i, train = W.transitNext(tr, j, t) === 0; if (here && train) both += 0.1; if (here && W.transitAt(l, k, t + 0.1).at !== i && !train && W.transitNext(tr, j, t) < 8) end = true; }
  return both >= 5 && !end;
}))));
// ---- ligetek: az állatok nem az út mellett tűnnek el (ADR-0062) ----
{
  let runs = 0, jump = 0, pop = 0, onRd = 0, hit = 0, noLeg = 0; const T0 = 1000, T1 = 1300, dt = 0.1, last = new Map(), CR = W.crossingsIn(900, 900, 6400);
  const spots = CR.map((c) => W.grovesIn(c.x, c.y, 1200)); if (spots.some((g) => !g.length)) noLeg++;
  for (const c of CR) for (let t = T0; t < T1; t += dt) {
    const now = W.crossingRun(c, t), at = W.crossingAnimal(c, t); if (at && !now.some((q) => q.leg === 'at' && dist(q, at) < 1e-3)) jump++;
    for (const q of now) {
      const id = c.id + '|' + q.n, p = last.get(id); if (p) { if (dist(p, q) > 20) jump++; } else if (t > T0 && q.alpha > 0.4) pop++;   // ahol megjelenik, ott még a fák között van
      last.set(id, q); if (q.leg !== 'at' && W.onRoad(q.x, q.y)) onRd++;
      if (W.onTracks(q.x, q.y, 10)) for (const l of TR.lines) for (const k of ks(l)) for (const b of bodies(l, k, t)) if (dist(b, q) < 150 && overlap(b, { x: q.x, y: q.y, a: 0, hl: 10, hw: 10 })) hit++;
    }
    for (const [id, p] of last) if (id.startsWith(c.id + '|') && !now.some((q) => c.id + '|' + q.n === id)) { runs++; if (p.alpha > 0.4) pop++; last.delete(id); }
  }
  check(`átkelő állatok: ligettől ligetig futnak (${runs} futás), nem az út mellett tűnnek el / fel (${pop}), nem ugranak (${jump}), másik útra (${onRd}) és jármű elé (${hit}) nem mennek`, runs > 100 && noLeg === 0 && pop === 0 && jump === 0 && onRd === 0 && hit === 0);
  let pp = 0, n = 0; const seen = new Map();
  for (let t = T0; t < T1; t += dt) { const now = new Map(W.transitAnimals(t, 900, 900, 9000).map((q) => [q.id, q])); for (const [id, q] of now) if (!seen.has(id) && t > T0 && q.alpha > 0.7) pp++; for (const [id, q] of seen) if (!now.has(id)) { n++; if (q.alpha > 0.7) pp++; } seen.clear(); for (const [id, q] of now) seen.set(id, q); }
  check(`a pályán átfutó vadak is a ligetben tűnnek el (${n} futás, ${pp} hirtelen eltűnés)`, n > 50 && pp === 0);
  const G = W.grovesIn(900, 900, 6400);
  { const own = new Set(G.flatMap((g) => g.trees)), F = W.treesIn(900, 900, 6400).filter((t) => own.has(t)), tight = F.filter((t, i) => F.some((q, j) => j > i && dist(t, q) < 50)).length; check(`a ligetek nem nőnek egymásba (${F.length} fa, ${tight} túl közeli pár)`, F.length > 800 && tight === 0); }
  check(`ligetek (${G.length}): a fák nem úton, házban, vízben, pályán; a treesIn is adja őket`, G.length > 40 && G.every((g) => { const near = new Set(W.treesIn(g.x, g.y, 200)); return g.trees.every((t) => (near.has(t) || G.some((o) => o.key < g.key && o.trees.some((q) => dist(q, t) < W.C.TREE_GAP))) && !W.onRoad(t.x, t.y) && !W.onTracks(t.x, t.y, 18) && !W.circlesIn(t.x, t.y, 20).length && W.inIsland(t.x, t.y, 20) && !W.housesIn(t.x, t.y, 200).some((h) => Math.abs(t.x - h.x) < h.w / 2 + 20 && Math.abs(t.y - h.y) < h.h / 2 + 20)); }));
}

// ---- vadak a vonat és a busz előtt (ADR-0058) ----
{
  const seen = {}, per = {}, kinds = new Set(), last = new Map(); let near = Infinity, road = 0, cross = Infinity, bad = 0, jump = 0, back = 0, still = 0, swap = 0;
  for (let t = 1000; t < 1900; t += 0.05) for (const q of W.transitAnimals(t, 900, 900, 9000)) {
    const id = q.id.split('|').slice(0, 4).join('|'), p = last.get(id); if (q.leg === 'at' && W.transitAt(q.line, q.n, t).at >= 0) still++; if (p && t - p.t < 0.2 && p.kind !== q.kind) swap++; if (!p || t - p.t > 0.2) per[q.line.id + q.n] = (per[q.line.id + q.n] || 0) + 1; else if (p.kind === q.kind && p.k < q.k && dist(p, q) > 40) jump++; last.set(id, { t, x: q.x, y: q.y, k: q.k, kind: q.kind });
    kinds.add(q.kind); seen[q.kind] = 1; if (q.back) back = 1; if (![q.x, q.y, q.a, q.hop, q.alpha].every(Number.isFinite) || !(q.alpha >= 0 && q.alpha <= 1)) bad++; if (W.onRoad(q.x, q.y) || !W.inIsland(q.x, q.y)) road++;
    const hl = q.line.kind === 'bus' ? 70 : 48; for (const c of W.transitCars(q.line, q.n, t)) { const dx = q.x - c.x, dy = q.y - c.y; near = Math.min(near, Math.hypot(Math.max(0, Math.abs(dx * Math.cos(c.a) + dy * Math.sin(c.a)) - hl), Math.max(0, Math.abs(-dx * Math.sin(c.a) + dy * Math.cos(c.a)) - 24))); }
    if (Math.abs(q.k - 0.5) < 0.02) { const s = W.arcAt ? 0 : Math.min(...q.line.path.map((p) => dist(p, q))); cross = Math.min(cross, s); }
  }
  check(`vadak a pályán: róka, őz és nyúl is jön, van, amelyik visszafordul; minden járat elé ugrik (${Object.values(per).join('/')} 15 perc alatt)`, kinds.size === 3 && back === 1 && Object.keys(per).length === 9 && Object.values(per).every((n) => n >= 20));
  check(`vadak a pályán: a jármű sosem éri el őket (legkisebb távolság ${near.toFixed(0)} px), a pályára kiérnek (${cross.toFixed(0)} px)`, near > 30 && cross < 25);
  check(`vadak a pályán: nem futnak az úton vagy a tengerben (${road}), nem ugranak helyet (${jump}), véges értékek (${bad})`, road === 0 && jump === 0 && bad === 0);
  check(`vadak a pályán: amíg a jármű megállóban áll, nincs előtte (megdermedt) állat (${still}), és futás közben nem változik át (${swap})`, still === 0 && swap === 0);
  check('vadak a pályán: tiszta függvény, távoli helyen üres', JSON.stringify(W.transitAnimals(1234.5, 900, 900, 9000).map((q) => [q.x, q.y, q.kind])) === JSON.stringify(W.transitAnimals(1234.5, 900, 900, 9000).map((q) => [q.x, q.y, q.kind])) && W.transitAnimals(1234.5, 90000, 90000, 500).length === 0);
}

console.log(failed ? `\n${failed} teszt elbukott` : '\nMinden busz- és vonatteszt rendben');
process.exit(failed ? 1 : 0);
