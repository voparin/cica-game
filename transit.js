'use strict';
// Kliens-modul (a game.js-ből kivágva; az index.html-ben a game.js ELŐTT töltődik, közös globális tér). Betöltéskor csak definiál.
// ===== Menetrendszerinti busz és vonat (ADR-0040) =====
// A világ adja a vonalakat (World.transit, ADR-0049: zárt körjáratok) és a jármű helyét az időből (World.transitAt): minden vonalon `fleet` jármű kering, a megállókban megáll.
// Felszállás: a megállónál (≤ TRANSIT_BOARD_R) az E, ha épp áll ott jármű; utazás közben a játékos a járművel megy (player.ride), a táj a „ablakban”
// látszik (drawRideHud), leszállni csak megállóban lehet (E).
const TRANSIT_BOARD_R = 110;
const transitLines = () => World.transit().lines;
function transitStopNear(x, y, r = TRANSIT_BOARD_R) {
  let best = null, bd = r;
  for (const line of transitLines()) line.stops.forEach((st, idx) => { const d = Math.hypot(st.x - x, st.y - y); if (d < bd) { bd = d; best = { line, idx, stop: st, d }; } });
  return best;
}
function transitWait(line, idx, t) { return Math.ceil(World.transitNext(line, idx, t)); }   // hány mp múlva áll ott jármű (0 = most)
// a megálló oldali pont (st.side: +1 jobbra, −1 balra a menetiránytól; a város, átszállónál a másik jármű felé)
function stopSpot(line, st, off) { return { x: st.x - Math.sin(st.a) * off * st.side, y: st.y + Math.cos(st.a) * off * st.side }; }
function useTransit() {                                  // E: felszállás / leszállás; igaz, ha kezelte
  const t0 = worldClock();
  if (player.ride) {
    const st = World.transitAt(player.ride.line, player.ride.k, t0);
    if (st.at < 0) { showMsg('LESZÁLLNI A MEGÁLLÓNÁL LEHET', 2.5); return true; }
    const stop = player.ride.line.stops[st.at], p = stopSpot(player.ride.line, stop, player.ride.line.kind === 'bus' ? 48 : 80), c = clampToIsland(p.x, p.y);
    player.x = c.x; player.y = c.y; player.ride = null; navClear(); showMsg(`LESZÁLLTÁL: ${stop.town.toUpperCase()}`, 3);
    return true;
  }
  const t = transitStopNear(player.x, player.y); if (!t) return false;
  for (let k = 0; k < t.line.fleet; k++) if (World.transitAt(t.line, k, t0).at === t.idx) {
    player.ride = { line: t.line, k }; player.a = World.transitAt(t.line, k, t0).a; navClear();
    showMsg(`${t.line.name} → ${t.line.stops[(t.idx + 1) % t.line.stops.length].town.toUpperCase()}`, 3.5); return true;
  }
  showMsg(`${t.line.name}: ${transitWait(t.line, t.idx, t0)} MP MÚLVA ÉRKEZIK`, 3); return true;
}
function transitTick() {
  if (!player.ride) return;
  const st = World.transitAt(player.ride.line, player.ride.k, worldClock());
  player.x = st.x; player.y = st.y; player.a = st.a;
}
// ---- rajz ----
function drawVehBox(sx, sy, a, x0, x1, y0, y1, z0, z1, wall, roof, win) {   // jármű-lokális doboz (menetirány = +x), a faláról ablaksor, ha win
  const C = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  const g = C.map(([lx, ly]) => vehPt(sx, sy, a, lx, ly, z0)), t = C.map(([lx, ly]) => vehPt(sx, sy, a, lx, ly, z1));
  const faces = [0, 1, 2, 3].map(i => ({ i, j: (i + 1) % 4, key: (g[i][1] + g[(i + 1) % 4][1]) / 2 })).sort((p, q) => p.key - q.key);
  faces.forEach((f, n) => {
    const { i, j } = f; fillPoly([g[i], g[j], t[j], t[i]], g[j][0] > g[i][0] ? shade(wall, 0.16) : wall);
    if (win && n >= 2 && (i % 2 === 0)) {                 // a hosszanti kamera felőli fal: ablaksor
      const P = (u, v) => [g[i][0] + (g[j][0] - g[i][0]) * u + (t[i][0] - g[i][0]) * v, g[i][1] + (g[j][1] - g[i][1]) * u + (t[i][1] - g[i][1]) * v];
      const N = Math.round(Math.hypot(g[j][0] - g[i][0], g[j][1] - g[i][1]) / 22);
      for (let w = 0; w < N; w++) { const u0 = 0.06 + w * 0.88 / N, u1 = u0 + 0.88 / N - 0.025; fillPoly([P(u0, 0.5), P(u1, 0.5), P(u1, 0.82), P(u0, 0.82)], 'rgba(190,226,250,0.92)'); }
    }
  });
  fillPoly(t, roof);
}
function drawBusSprite(sx, sy, a, color) {
  fillPoly([[-74, -26], [74, -26], [74, 26], [-74, 26]].map(([lx, ly]) => vehPt(sx, sy, a, lx, ly, 0)), 'rgba(0,0,0,0.18)');
  drawVehBox(sx, sy, a, -68, 68, -21, 21, 6, 12, '#3a3f48', '#3a3f48');
  drawVehBox(sx, sy, a, -70, 70, -22, 22, 12, 44, color, shade(color, -0.18), true);
  const f = vehPt(sx, sy, a, 70, 0, 26); ctx.fillStyle = '#ffe9a0'; for (const k of [-12, 12]) { const q = vehPt(sx, sy, a, 70, k, 20); ctx.beginPath(); ctx.arc(q[0], q[1], 3, 0, Math.PI * 2); ctx.fill(); }
}
// egy kocsi a szerelvényből (a helyi origó a kocsi közepe, menetirány +x): a kocsik külön rajzelemek, így a szerelvény a kanyarban a sínt követi
function drawTrainCar(sx, sy, a, color, loco) {
  const x0 = -48, x1 = 48, box = (...r) => drawVehBox(sx, sy, a, ...r);
  fillPoly([[-52, -27], [52, -27], [52, 27], [-52, 27]].map(([lx, ly]) => vehPt(sx, sy, a, lx, ly, 0)), 'rgba(0,0,0,0.18)');      // árnyék
  for (const bx of [x0 + 16, x1 - 16]) box(bx - 12, bx + 12, -20, 20, 2, 9, '#23262d', '#23262d');                                 // forgóvázak
  if (!loco) {
    box(x1, x1 + 9, -15, 15, 10, 42, '#33363d', '#2a2c32');                                                                         // harmonika-átjáró a következő kocsihoz
    box(x0, x1, -22, 22, 9, 15, '#2c2f36', '#2c2f36');
    box(x0, x1, -23, 23, 15, 48, '#f4f4f0', '#e4e4de', true);                                                                       // törzs, ablaksorral
    box(x0 + 0.5, x1 - 0.5, -23.5, 23.5, 15, 24, color, '#e4e4de'); fillPoly([[x0, -23], [x1, -23], [x1, 23], [x0, 23]].map(([lx, ly]) => vehPt(sx, sy, a, lx, ly, 48)), '#e4e4de');
    box(x0 + 8, x1 - 8, -10, 10, 48, 51, '#9aa0aa', '#b4b9c1');                                                                     // színes sáv, tetőszellőző
    return;
  }
  const nose = [[26, 40, 22, 44, 0], [40, 48, 17, 36, 0.08]], back = Math.cos(a) + Math.sin(a) < 0;                               // az orr két lépcsője; ha tőlünk el néz, előbb rajzoljuk
  const drawNose = () => {
    for (const [n0, n1, w, h, k] of back ? nose.slice().reverse() : nose) box(n0, n1, -w, w, 12, h, shade(color, k), shade(color, -0.25));
    if (back) return;
    fillPoly([vehPt(sx, sy, a, 40, -15, 42), vehPt(sx, sy, a, 40, 15, 42), vehPt(sx, sy, a, 48, 13, 30), vehPt(sx, sy, a, 48, -13, 30)], '#25344a');   // szélvédő
    for (const k of [-12, 12]) { const q = vehPt(sx, sy, a, 48.5, k, 20); ctx.fillStyle = '#fff3b0'; ctx.beginPath(); ctx.arc(q[0], q[1], 3.4, 0, Math.PI * 2); ctx.fill(); }   // fényszórók
  };
  if (back) drawNose();
  box(x0, 26, -22, 22, 9, 15, '#2c2f36', '#2c2f36'); box(x0, 26, -23, 23, 15, 48, color, shade(color, -0.2), true);
  if (!back) drawNose();
  const p = [[-20, 48], [-10, 60], [6, 60], [16, 48]].map(([lx, z]) => vehPt(sx, sy, a, lx, 0, z));                                 // áramszedő
  ctx.strokeStyle = '#30333a'; ctx.lineWidth = 2; ctx.beginPath(); p.forEach((q, i) => i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])); ctx.stroke();
}
function drawTransit(sx, sy, e) { if (e.line.kind === 'bus') drawBusSprite(sx, sy, e.a, e.line.color); else drawTrainCar(sx, sy, e.a, e.line.color, e.loco); }
function drawStop(sx, sy, e) {                           // megálló: oszlop + tábla + menetrend; vonatnál peron, tető, állomásépület; átszállónál ÁTSZÁLLÓ-jelzés
  const L = e.line, st = L.stops[e.idx], other = L.stops[(e.idx + 1) % L.stops.length].town.toUpperCase(), wait = transitWait(L, e.idx, worldClock()), bus = L.kind === 'bus';
  if (!bus) {
    const pf = (lx0, lx1, ly0, ly1, z) => [[lx0, ly0], [lx1, ly0], [lx1, ly1], [lx0, ly1]].map(([lx, ly]) => vehPt(sx, sy, e.pa, lx, ly, z));
    const P = pf(-110, 110, -14, 14, 7);
    fillPoly(P, '#cfcabd'); ctx.strokeStyle = '#8a8478'; ctx.lineWidth = 1; ctx.beginPath(); P.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.closePath(); ctx.stroke();
    fillPoly(pf(-110, 110, -14, -9, 7), L.color);                                                                                 // színes peremcsík
    for (const px of [-90, -30, 30, 90]) drawVehBox(sx, sy, e.pa, px - 2, px + 2, 2, 6, 7, 40, '#5a5f68', '#5a5f68');           // a tető oszlopai
    drawVehBox(sx, sy, e.pa, -104, 104, -2, 16, 40, 44, shade(L.color, -0.1), shade(L.color, -0.25));                            // peron-tető
    drawVehBox(sx, sy, e.pa, -150, -118, 18, 50, 0, 46, '#b5503a', '#6b2f22', true);                                              // állomásépület a peron mögött
  }
  const bx = sx, by = sy - 64;
  ctx.strokeStyle = '#555'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx, by + 30); ctx.stroke();
  ctx.fillStyle = L.color; ctx.beginPath(); ctx.arc(bx, by, 17, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5; ctx.stroke();
  ctx.fillStyle = '#fff'; ctx.font = '19px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(bus ? '🚌' : '🚆', bx, by + 1);
  const txt1 = `${L.name} → ${other}`, txt2 = wait === 0 ? 'MOST ÁLL ITT – E' : `${wait} MP`;
  ctx.font = 'bold 12px sans-serif'; const w = Math.max(ctx.measureText(txt1).width, ctx.measureText(txt2).width) + 14;
  ctx.fillStyle = 'rgba(20,28,40,0.88)'; ctx.fillRect(bx - w / 2, by - 56, w, 34); ctx.strokeStyle = L.color; ctx.lineWidth = 2; ctx.strokeRect(bx - w / 2, by - 56, w, 34);
  ctx.fillStyle = '#fff'; ctx.fillText(txt1, bx, by - 45); ctx.fillStyle = wait === 0 ? '#9fe6a8' : '#ffd36a'; ctx.fillText(txt2, bx, by - 29);
  if (st.hub) {   // átszálló pont: busz és vonat egy helyen
    ctx.fillStyle = '#2b6cb0'; ctx.fillRect(bx - 58, by - 80, 116, 22); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.strokeRect(bx - 58, by - 80, 116, 22);
    ctx.fillStyle = '#fff'; ctx.fillText('🚌🔁🚆 ÁTSZÁLL', bx, by - 69);
  }
  ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
}
// ---- a pályák a talajon: buszsáv, vágány, átkelők burkolata (ADR-0050) ----
const trackGeo = new WeakMap();                          // vonal → a pálya pontjainak normálisai (jobbra)
function trackNormals(L) {
  let n = trackGeo.get(L); if (n) return n;
  const P = L.path, m = P.length - 1; n = [];
  for (let i = 0; i <= m; i++) { const a = P[(i + m - 1) % m], b = P[(i + 1) % m], l = Math.hypot(b.x - a.x, b.y - a.y) || 1; n.push([-(b.y - a.y) / l, (b.x - a.x) / l]); }
  trackGeo.set(L, n); return n;
}
function trackRuns(L) {                                  // a képernyő körüli összefüggő pontszakaszok: [[i0, i1], …]
  const R = viewRadius() + 160, P = L.path, out = []; let s = -1;
  for (let i = 0; i < P.length; i++) { const on = Math.abs(P[i].x - player.x) < R && Math.abs(P[i].y - player.y) < R; if (on && s < 0) s = i; if (!on && s >= 0) { if (i - 1 > s) out.push([s, i - 1]); s = -1; } }
  if (s >= 0 && P.length - 1 > s) out.push([s, P.length - 1]);
  return out;
}
function trackBand(L, runs, o0, o1, fill) {               // a pálya o0..o1 oldaltávolságú sávja
  const P = L.path, N = trackNormals(L); ctx.fillStyle = fill; ctx.beginPath();
  for (const [a, b] of runs) {
    for (let i = a; i <= b; i++) { const x = P[i].x + N[i][0] * o0, y = P[i].y + N[i][1] * o0; i === a ? ctx.moveTo(scrX(x, y), scrY(x, y)) : ctx.lineTo(scrX(x, y), scrY(x, y)); }
    for (let i = b; i >= a; i--) { const x = P[i].x + N[i][0] * o1, y = P[i].y + N[i][1] * o1; ctx.lineTo(scrX(x, y), scrY(x, y)); }
    ctx.closePath();
  }
  ctx.fill();
}
function trackLine(L, runs, o, color, width, dash) {
  const P = L.path, N = trackNormals(L); ctx.strokeStyle = color; ctx.lineWidth = width; if (dash) ctx.setLineDash(dash); ctx.beginPath();
  for (const [a, b] of runs) for (let i = a; i <= b; i++) { const x = P[i].x + N[i][0] * o, y = P[i].y + N[i][1] * o; i === a ? ctx.moveTo(scrX(x, y), scrY(x, y)) : ctx.lineTo(scrX(x, y), scrY(x, y)); }
  ctx.stroke(); if (dash) ctx.setLineDash([]);
}
function groundQuad(x, y, a, l0, l1, w0, w1, fill) {      // téglalap a talajon az (x, y) körül, az a irány mentén
  const c = Math.cos(a), s = Math.sin(a);
  fillPoly([[l0, w0], [l1, w0], [l1, w1], [l0, w1]].map(([l, w]) => { const wx = x + c * l - s * w, wy = y + s * l + c * w; return [scrX(wx, wy), scrY(wx, wy)]; }), fill);
}
const gatesNear = (r) => World.gatesIn(player.x, player.y, r);
function drawBusLanes() {                                 // a buszsáv: külön, piros burkolatú út az országút mellett, szegéllyel, a haladási irányba mutató nyilakkal
  for (const L of transitLines()) {
    if (L.kind !== 'bus') continue;
    const runs = trackRuns(L); if (!runs.length) continue;
    const hw = World.TRANSIT.LANE_HW, P = L.path;
    trackBand(L, runs, -hw - 4, hw + 4, '#8d8a84'); trackBand(L, runs, -hw, hw, '#b9493c');
    trackLine(L, runs, -hw + 4, 'rgba(255,255,255,0.9)', 2); trackLine(L, runs, hw - 4, 'rgba(255,255,255,0.9)', 2);
    ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 3; ctx.beginPath();
    for (const [a, b] of runs) for (let i = Math.ceil(a / 12) * 12; i < b; i += 12) {
      const p = P[i], q = P[i + 1], l = Math.hypot(q.x - p.x, q.y - p.y) || 1, ux = (q.x - p.x) / l, uy = (q.y - p.y) / l;
      [[-8, -9], [6, 0], [-8, 9]].forEach(([f, r], k) => { const x = p.x + ux * f - uy * r, y = p.y + uy * f + ux * r; k ? ctx.lineTo(scrX(x, y), scrY(x, y)) : ctx.moveTo(scrX(x, y), scrY(x, y)); });
    }
    ctx.stroke();
  }
}
function drawRails() {                                    // a vonat saját vágánya: kavicságy, talpfák, az átkelőkben burkolat, végül a két sín
  const near = gatesNear(viewRadius() + 260);
  for (const L of transitLines()) {
    if (L.kind !== 'vonat') continue;
    const runs = trackRuns(L); if (!runs.length) continue;
    const P = L.path, N = trackNormals(L);
    trackBand(L, runs, -32, 32, '#9b958a'); trackBand(L, runs, -26, 26, '#b3ad9f');
    ctx.strokeStyle = '#5e4a38'; ctx.lineWidth = 3; ctx.beginPath();
    for (const [a, b] of runs) for (let i = a; i < b; i++) for (const u of [0, 0.5]) {
      const x = P[i].x + (P[i + 1].x - P[i].x) * u, y = P[i].y + (P[i + 1].y - P[i].y) * u, [nx, ny] = N[i];
      ctx.moveTo(scrX(x + nx * 20, y + ny * 20), scrY(x + nx * 20, y + ny * 20)); ctx.lineTo(scrX(x - nx * 20, y - ny * 20), scrY(x - nx * 20, y - ny * 20));
    }
    ctx.stroke();
    for (const g of near) if (g.kind === 'vonat') {       // az átkelő burkolata a sínek között is, az út színével
      const sn = Math.max(0.35, Math.abs(Math.sin(g.a - g.ta))), h = (38 + g.w / 2 * Math.abs(Math.cos(g.a - g.ta))) / sn;
      groundQuad(g.x, g.y, g.a, -h, h, -g.w / 2, g.w / 2, g.road ? '#6f7278' : '#b9493c');
    }
    for (const o of [-10, 10]) { trackLine(L, runs, o + 1.5, 'rgba(40,40,46,0.55)', 3); trackLine(L, runs, o, '#d4d7dc', 2); }
  }
  for (const g of near) if (!g.joined) for (const m of g.arms) {   // fehér megállóvonal a sorompó / lámpa előtt
    const d = -m.dir * (g.stop + 5); if (g.road) groundQuad(g.x, g.y, g.a, d - 3, d + 3, m.dir > 0 ? 4 : -g.w / 2 + 4, m.dir > 0 ? g.w / 2 - 4 : -4, '#f4f4f0'); else groundQuad(g.x, g.y, g.a, d - 3, d + 3, -g.w / 2 + 6, g.w / 2 - 6, '#f4f4f0');
  }
}
// ---- vasúti átkelő: félsorompó, váltakozva villogó piros lámpák, András-kereszt; buszsávnál csak lámpa ----
// szabad átkelő: a vasúti lámpa fehéren, lassan villog (mint a valóságban), ha nem jön vonat
function gateWhite(g, st) { return g.kind === 'vonat' && !st.red && Math.floor((worldClock() % 1000) * 1.6) % 2 === 0; }
function drawCrossingGate(sx, sy, e) {
  const { g, m, st } = e, rail = g.kind === 'vonat', top = rail ? 62 : 46;
  drawShadow(sx, sy, 8, 4);
  if (rail) {                                             // a kar: a tövén billen, piros-fehér csíkos
    const th = (1 - st.arm) * 1.36, c = Math.cos(m.a), s = Math.sin(m.a), at = (l) => [sx + (c - s) * l * Math.cos(th) * ISO_X, sy + (c + s) * l * Math.cos(th) * ISO_Y - 17 - l * Math.sin(th)];
    const n = Math.max(5, Math.round(m.len / 15)), ends = at(m.len);
    ctx.lineCap = 'butt';
    if (st.arm > 0.5) { ctx.strokeStyle = 'rgba(0,0,0,0.2)'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(ends[0], ends[1] + 17 + m.len * Math.sin(th)); ctx.stroke(); }
    ctx.strokeStyle = '#7d1f18'; ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(...at(-14)); ctx.lineTo(...ends); ctx.stroke();
    for (let i = 0; i < n; i++) { ctx.strokeStyle = i % 2 ? '#ffffff' : '#e2332a'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(...at(m.len * i / n)); ctx.lineTo(...at(m.len * (i + 1) / n)); ctx.stroke(); }
    ctx.fillStyle = '#4b4f57'; const w = at(-14); ctx.fillRect(w[0] - 5, w[1] - 5, 10, 10);                              // ellensúly
    if (st.red) { ctx.fillStyle = st.blink ? '#ff3b2f' : '#ffb3a8'; ctx.beginPath(); ctx.arc(ends[0], ends[1] - 3, 3.5, 0, Math.PI * 2); ctx.fill(); }
  }
  ctx.fillStyle = '#8d9399'; ctx.fillRect(sx - 2.5, sy - top, 5, top); ctx.fillStyle = '#e8b52a'; ctx.fillRect(sx - 7, sy - 22, 14, 22);   // oszlop + gépszekrény
  const y = sy - top + 14;
  ctx.fillStyle = '#23262d'; ctx.fillRect(sx - 17, y - 9, 34, 18);                                                       // lámpaház: két piros lámpa felváltva
  [-8.5, 8.5].forEach((dx, i) => {
    const on = st.red && st.blink === i;
    if (on) { ctx.globalAlpha = 0.35; ctx.fillStyle = '#ff3b2f'; ctx.beginPath(); ctx.arc(sx + dx, y, 13, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1; }
    ctx.fillStyle = on ? '#ff3b2f' : '#4a1a18'; ctx.beginPath(); ctx.arc(sx + dx, y, 6, 0, Math.PI * 2); ctx.fill();
  });
  if (rail) {                                             // alul a fehér lámpa: villog, amíg nem jön vonat
    const on = gateWhite(g, st);
    ctx.fillStyle = '#23262d'; ctx.beginPath(); ctx.arc(sx, y + 14, 8.5, 0, Math.PI * 2); ctx.fill();
    if (on) { ctx.globalAlpha = 0.4; ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(sx, y + 14, 13, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1; }
    ctx.fillStyle = on ? '#ffffff' : '#5a5e66'; ctx.beginPath(); ctx.arc(sx, y + 14, 5.5, 0, Math.PI * 2); ctx.fill();
  }
  if (rail) {                                             // András-kereszt
    for (const [w, col] of [[8, '#d6342b'], [4.5, '#ffffff']]) { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(sx - 17, sy - top - 14); ctx.lineTo(sx + 17, sy - top); ctx.moveTo(sx + 17, sy - top - 14); ctx.lineTo(sx - 17, sy - top); ctx.stroke(); }
  } else { ctx.font = '15px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('🚌', sx, sy - top - 3); ctx.textAlign = 'left'; }
}
// ---- a játékos és az átkelők / járművek ----
// a jármű előtt van-e tilos (villogó) átkelő: a megállóvonalig hátralévő út (px) a jármű elejétől, vagy Infinity
function gateAhead(v, hl) {
  let best = Infinity; const t = worldClock();
  for (const g of World.gatesIn(v.x, v.y, 560)) {
    if (!g.road || !World.gateState(g, t).red) continue;
    const c = Math.cos(g.a), s = Math.sin(g.a), al = (v.x - g.x) * c + (v.y - g.y) * s, la = -(v.x - g.x) * s + (v.y - g.y) * c, dir = al < 0 ? 1 : -1;
    if (Math.abs(la) > g.w / 2 + 90 || (Math.cos(v.angle) * c + Math.sin(v.angle) * s) * dir < 0.4) continue;
    const d = Math.abs(al) - g.stop - hl; if (d > -25 && d < best) best = d;
  }
  return best;
}
// a leeresztett sorompó megállítja a játékos járművét (a sínek felől ki lehet hajtani: a kar csak a belépő oldalt zárja)
function collideGates(v) {
  if (v.kind === 'csonak') return; const t = worldClock(), b = VEH_BODY[v.kind] || VEH_BODY.auto;
  for (const g of World.gatesIn(v.x, v.y, 420)) {
    if (g.kind !== 'vonat' || g.joined || World.gateState(g, t).arm < 0.6) continue;
    for (const m of g.arms) {
      const c = Math.cos(g.a) * m.dir, s = Math.sin(g.a) * m.dir;                                                        // befelé (a sín felé) mutató irány
      if ((v.x - m.x) * c + (v.y - m.y) * s > 0) continue;
      const ang = v.angle != null ? v.angle : v.a, p = obbPush(v.x, v.y, ang, b.hl, b.hw, m.x + Math.cos(m.a) * m.len / 2, m.y + Math.sin(m.a) * m.len / 2, m.a, m.len / 2, 4); if (!p) continue;
      const d = Math.min(p.d, 12);                                                                                         // finoman: a lecsukódó kar alól sem ugrik
      if (p.nx * c + p.ny * s < 0) { v.x += p.nx * d; v.y += p.ny * d; } else { v.x -= c * d; v.y -= s * d; }
      if ((Math.cos(ang) * c + Math.sin(ang) * s) * (v.speed || 0) > 0) v.speed = 0;
      showMsg('PIROS – JÖN A VONAT!', 1.5);
    }
  }
}
// a járművek testei a játékos körül: [{ x, y, a, hl, hw, moving }]
function transitBodies(r) {
  const t = worldClock(), out = [];
  for (const L of transitLines()) for (let k = 0; k < L.fleet; k++) {
    if (player.ride && player.ride.line === L && player.ride.k === k) continue;
    const v = World.transitAt(L, k, t); if (Math.hypot(v.x - player.x, v.y - player.y) > r + 260) continue;
    for (const c of World.transitCars(L, k, t)) out.push({ x: c.x, y: c.y, a: c.a, hl: L.kind === 'bus' ? 70 : 52, hw: L.kind === 'bus' ? 22 : 24, moving: Math.abs(v.v) > 5 });
  }
  return out;
}
// a busz / vonat oldalra tolja, ami az útjába kerül (sebzés nincs); step: legfeljebb ennyit egy képkockán. Igaz, ha hozzáért.
function pushFromTransit(o, ang, hl, hw, body, step) {
  const p = obbPush(o.x, o.y, ang, hl, hw, body.x, body.y, body.a, body.hl, body.hw); if (!p) return false;
  if (!body.moving) { o.x += p.nx * p.d; o.y += p.ny * p.d; return true; }
  const nx = -Math.sin(body.a), ny = Math.cos(body.a), la = (o.x - body.x) * nx + (o.y - body.y) * ny, sd = la < 0 ? -1 : 1;
  const ext = hl * Math.abs(Math.cos(ang) * nx + Math.sin(ang) * ny) + hw * Math.abs(-Math.sin(ang) * nx + Math.cos(ang) * ny), d = Math.min(step, body.hw + ext + 2 - Math.abs(la));
  o.x += nx * sd * d; o.y += ny * sd * d; return true;
}
// szabad hely a pálya mellett az ott hagyott járműnek (nem út, pálya, víz, ház, fa): a közelebbi oldalon, a legközelebbi; ha nincs, null (marad, ahol van)
function asideSpot(m, b) {
  const c = Math.cos(b.a), s = Math.sin(b.a), sd = -(m.x - b.x) * s + (m.y - b.y) * c < 0 ? -1 : 1;
  const free = (x, y) => { for (const o of movedVehicles.values()) if (Math.hypot(o.x - m.x, o.y - m.y) > 1 && Math.hypot(o.x - x, o.y - y) < 130) return false; return true; };   // másik jármű tetejére sem
  for (let d = 90; d <= 420; d += 30) for (const k of [sd, -sd]) for (const l of [0, 90, -90, 180, -180]) {
    const x = m.x - s * d * k + c * l, y = m.y + c * d * k + s * l;
    if (World.inIsland(x, y, COAST_MARGIN + 40) && !onRoad(x, y) && !World.onTracks(x, y, 66) && !World.inWater(x, y, 40) && !blockedAt(x, y, 45) && World.roadDist(x, y).d > 125 && free(x, y)) return { x, y };
  }
  return null;
}
let transitHitT = -9;
function checkTransitHits(dt) {
  if (player.inHouse || player.ride || !(dt > 0)) return;
  const v = player.riding; if (v && v.kind !== 'csonak') { collideGates(v); player.x = v.x; player.y = v.y; }
  const bodies = transitBodies(500); if (!bodies.length) return;
  let hit = false;
  for (const b of bodies) {
    if (v) { if (v.kind === 'csonak') break; const q = VEH_BODY[v.kind] || VEH_BODY.auto; if (pushFromTransit(v, v.angle != null ? v.angle : v.a, q.hl, q.hw, b, 700 * dt)) { hit = true; if (b.moving || Math.abs(v.speed || 0) > 60) v.speed *= 0.4; } }
    else if (pushFromTransit(player, 0, 10, 10, b, 700 * dt)) hit = true;
  }
  if (hit) {
    const o = v || player; collideHouses(o, 14); collideTrees(o, 12); collideTerrain(o, 14); collideCoast(o); player.x = o.x; player.y = o.y;
    if (time - transitHitT > 1) camShake = SHAKE_T; transitHitT = time;
  }
  for (const [id, m] of movedVehicles) {                  // az ott hagyott járművet is félretolja
    if (m.kind === 'csonak' || (v && v.id === id) || Math.abs(m.x - player.x) > 700 || Math.abs(m.y - player.y) > 700) continue;
    const q = VEH_BODY[m.kind] || VEH_BODY.auto, b = bodies.find(w => w.moving && obbPush(m.x, m.y, m.angle, q.hl, q.hw, w.x, w.y, w.a, w.hl, w.hw)), p = b && asideSpot(m, b);
    if (p) { setVehicleMoved(id, { ...m, x: p.x, y: p.y }); saveVehicles(); }
  }
}
function pushTransitItems(list, R) {
  const t = worldClock();
  for (const q of World.transitAnimals(t, player.x, player.y, R)) list.push({ type: 'allat', wx: q.x, wy: q.y, a: q.a, kind: q.kind, moving: true, hop: q.hop, phase: q.k * 40, alpha: q.alpha, key: depthKey(q.x, q.y) });   // róka, őz, nyúl a vonat / busz előtt (ADR-0058)
  for (const L of transitLines()) {
    const bus = L.kind === 'bus';
    L.stops.forEach((st, idx) => {
      if (Math.hypot(st.x - player.x, st.y - player.y) > R + 200) return;
      const p = stopSpot(L, st, bus ? 44 : 48); list.push({ type: 'megallo', line: L, idx, wx: p.x, wy: p.y, pa: st.side > 0 ? st.a : st.a + Math.PI, key: depthKey(p.x, p.y) });
    });
    for (let k = 0; k < L.fleet; k++) {
      if (player.ride && player.ride.line === L && player.ride.k === k) continue;      // amelyiken ülünk, azt nem rajzoljuk (benne vagyunk)
      const v = World.transitAt(L, k, t);
      if (Math.hypot(v.x - player.x, v.y - player.y) < R + 300) World.transitCars(L, k, t).forEach((c, part) => list.push({ type: 'transit', line: L, k, part, loco: c.loco, moving: Math.abs(v.v) > 1, a: c.a, wx: c.x, wy: c.y, key: depthKey(c.x, c.y) }));
    }
  }
  for (const g of World.gatesIn(player.x, player.y, R + 160)) {
    if (g.joined) continue;
    const st = World.gateState(g, t);
    for (const m of g.arms) list.push({ type: 'sorompo', g, m, st, wx: m.x, wy: m.y, key: depthKey(m.x, m.y) });
  }
}
// utazás: a járműből (ADR-0051: rideview.js) szélvédő-keret és műszerfal, felülnézetben két keskeny sáv; fent a vonal és a következő megálló, lent az E-szöveg
function drawRideHud() {
  const r = player.ride; if (!r) return;
  const L = r.line, st = World.transitAt(L, r.k, worldClock()), next = L.stops[st.next], bus = L.kind === 'bus', { top, bot } = rideHudBox();
  if (rideViewOn()) drawRideCab(L, Math.max(0, st.v));
  else { ctx.fillStyle = bus ? '#2c3a4a' : '#3a2f33'; ctx.fillRect(0, 0, W, top); ctx.fillRect(0, H - bot, W, bot); ctx.fillStyle = L.color; ctx.fillRect(0, top - 4, W, 4); ctx.fillRect(0, H - bot, W, 4); }
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#fff'; ctx.font = `bold ${Math.round(Math.min(20, top * 0.5))}px sans-serif`;
  const title = `${bus ? '🚌' : '🚆'} ${L.name} → ${next.town.toUpperCase()}`, tw = ctx.measureText(title).width / 2;
  ctx.fillText(title, Math.max(W / 2, Math.min(364 + tw, W - helpUi.right - 50 - tw)), top / 2 - 1);                   // keskeny képen a bal felső súgósor és a ? gomb közé
  const msg = st.at >= 0 ? `MEGÁLLÓ: ${L.stops[st.at].town.toUpperCase()} – E: LESZÁLLSZ` : `KÖVETKEZŐ: ${next.town.toUpperCase()} – ${Math.ceil(st.wait)} MP`;
  ctx.font = `bold ${Math.round(Math.min(18, bot * 0.26))}px sans-serif`; const w = ctx.measureText(msg).width + 24, h = Math.min(26, bot * 0.4), y = H - bot + 4 + h / 2;
  ctx.fillStyle = 'rgba(12,18,28,0.85)'; ctx.fillRect(W / 2 - w / 2, y - h / 2, w, h); ctx.fillStyle = st.at >= 0 ? '#9fe6a8' : '#ffd36a'; ctx.fillText(msg, W / 2, y + 1);   // kijelző
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
}
