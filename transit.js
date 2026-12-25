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
function useTransit() {                                  // E: felszállás / leszállás; igaz, ha kezelte
  const t0 = worldClock();
  if (player.ride) {
    const st = World.transitAt(player.ride.line, player.ride.k, t0);
    if (st.at < 0) { showMsg('LESZÁLLNI A MEGÁLLÓNÁL LEHET', 2.5); return true; }
    const stop = player.ride.line.stops[st.at], off = player.ride.line.kind === 'bus' ? 62 : 80, c = clampToIsland(stop.x + Math.cos(stop.a + Math.PI / 2) * off, stop.y + Math.sin(stop.a + Math.PI / 2) * off);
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
  ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.beginPath(); ctx.ellipse(sx, sy + 4, 74, 28, 0, 0, Math.PI * 2); ctx.fill();
  drawVehBox(sx, sy, a, -68, 68, -21, 21, 6, 12, '#3a3f48', '#3a3f48');
  drawVehBox(sx, sy, a, -70, 70, -22, 22, 12, 44, color, shade(color, -0.18), true);
  const f = vehPt(sx, sy, a, 70, 0, 26); ctx.fillStyle = '#ffe9a0'; for (const k of [-12, 12]) { const q = vehPt(sx, sy, a, 70, k, 20); ctx.beginPath(); ctx.arc(q[0], q[1], 3, 0, Math.PI * 2); ctx.fill(); }
}
function drawTrainSprite(sx, sy, a, color, cars) {      // korszerű motorvonat: fehér kocsik színes sávval, lekerekített (lépcsős) orrú mozdony, kerékcsapágyak, áramszedő
  ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.beginPath(); ctx.ellipse(sx, sy + 4, 100 + cars * 40, 30, 0, 0, Math.PI * 2); ctx.fill();
  const L = 96, gap = 8, total = cars * L + (cars - 1) * gap;
  for (let c = 0; c < cars; c++) {
    const x0 = -total / 2 + c * (L + gap), loco = c === cars - 1, x1 = x0 + L;
    for (const bx of [x0 + 16, x1 - 16]) drawVehBox(sx, sy, a, bx - 12, bx + 12, -20, 20, 2, 9, '#23262d', '#23262d');            // forgóvázak
    drawVehBox(sx, sy, a, x0, loco ? x1 - 22 : x1, -22, 22, 9, 15, '#2c2f36', '#2c2f36');                                          // alváz
    drawVehBox(sx, sy, a, x0, loco ? x1 - 22 : x1, -23, 23, 15, 48, loco ? color : '#f4f4f0', loco ? shade(color, -0.2) : '#e4e4de', true);   // törzs, ablaksorral
    if (!loco) { drawVehBox(sx, sy, a, x0 + 0.5, x1 - 0.5, -23.5, 23.5, 15, 24, color, color); drawVehBox(sx, sy, a, x0 + 8, x1 - 8, -10, 10, 48, 51, '#9aa0aa', '#9aa0aa'); }   // színes sáv, tetőszellőző
    if (loco) {
      drawVehBox(sx, sy, a, x1 - 22, x1 - 8, -22, 22, 15, 44, color, shade(color, -0.25));                                         // az orr 1. lépcsője
      drawVehBox(sx, sy, a, x1 - 8, x1, -17, 17, 15, 36, shade(color, -0.08), shade(color, -0.3));                                 // az orr 2. lépcsője
      const ws = [[x1 - 8, -13], [x1 - 8, 13]].map(([lx, ly]) => vehPt(sx, sy, a, lx, ly, 32)), we = [[x1 - 8, 13], [x1 - 8, -13]].map(([lx, ly]) => vehPt(sx, sy, a, lx, ly, 22));
      fillPoly([...ws, ...we], '#25344a');                                                                                          // szélvédő
      for (const k of [-11, 11]) { const q = vehPt(sx, sy, a, x1, k * 1.2, 20); ctx.fillStyle = '#fff3b0'; ctx.beginPath(); ctx.arc(q[0], q[1], 3.4, 0, Math.PI * 2); ctx.fill(); }   // fényszórók
      const p0 = vehPt(sx, sy, a, x0 + 30, 0, 48), p1 = vehPt(sx, sy, a, x0 + 40, 0, 60), p2 = vehPt(sx, sy, a, x0 + 56, 0, 60), p3 = vehPt(sx, sy, a, x0 + 66, 0, 48);   // áramszedő
      ctx.strokeStyle = '#30333a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(p0[0], p0[1]); ctx.lineTo(p1[0], p1[1]); ctx.lineTo(p2[0], p2[1]); ctx.lineTo(p3[0], p3[1]); ctx.stroke();
    }
  }
}
function drawTransit(sx, sy, e) { if (e.line.kind === 'bus') drawBusSprite(sx, sy, e.a, e.line.color); else drawTrainSprite(sx, sy, e.a, e.line.color, e.line.cars); }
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
    ctx.fillStyle = '#2b6cb0'; ctx.fillRect(bx - 46, by - 80, 92, 22); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.strokeRect(bx - 46, by - 80, 92, 22);
    ctx.fillStyle = '#fff'; ctx.fillText('🚌🔁🚆 ÁTSZÁLL', bx, by - 69);
  }
  ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
}
function drawBusLanes() {                                // a buszsáv: az út jobb szélén piros sáv, fehér szegéllyel (csak a képernyő körüli szakaszon)
  const R = viewRadius() + 200, hw = World.TRANSIT.BUS_LANE_W / 2;
  for (const L of transitLines()) {
    if (L.kind !== 'bus') continue;
    const pts = L.path; ctx.fillStyle = 'rgba(196,74,58,0.92)'; ctx.beginPath(); let any = false;
    const edge = [];
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i];
      if (Math.hypot((a.x + b.x) / 2 - player.x, (a.y + b.y) / 2 - player.y) > R + Math.hypot(b.x - a.x, b.y - a.y) / 2) continue;
      const dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l;
      const q = [[a.x + nx * hw, a.y + ny * hw], [b.x + nx * hw, b.y + ny * hw], [b.x - nx * hw, b.y - ny * hw], [a.x - nx * hw, a.y - ny * hw]];
      q.forEach(([x, y], k) => k ? ctx.lineTo(scrX(x, y), scrY(x, y)) : ctx.moveTo(scrX(x, y), scrY(x, y))); ctx.closePath(); any = true;
      edge.push([a.x - nx * hw, a.y - ny * hw, b.x - nx * hw, b.y - ny * hw]);   // a belső (úttest felőli) szél
    }
    if (!any) continue;
    ctx.fill(); ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 2; ctx.setLineDash([14, 10]); ctx.beginPath();
    for (const [x0, y0, x1, y1] of edge) { ctx.moveTo(scrX(x0, y0), scrY(x0, y0)); ctx.lineTo(scrX(x1, y1), scrY(x1, y1)); }
    ctx.stroke(); ctx.setLineDash([]);
  }
}
function drawRails() {                                   // a vonat saját vágánya: kavicságy + talpfák + két sín, a képernyő körüli szakaszon
  const R = viewRadius() + 200;
  for (const L of transitLines()) {
    if (L.kind !== 'vonat') continue;
    const pts = L.path, seg = [];
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i];
      if (Math.hypot((a.x + b.x) / 2 - player.x, (a.y + b.y) / 2 - player.y) > R + Math.hypot(b.x - a.x, b.y - a.y) / 2) continue;
      const dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1; seg.push({ a, b, l, ux: dx / l, uy: dy / l });
    }
    const quad = (g, o0, o1) => { const nx = -g.uy, ny = g.ux; return [[g.a.x + nx * o0, g.a.y + ny * o0], [g.b.x + nx * o0, g.b.y + ny * o0], [g.b.x + nx * o1, g.b.y + ny * o1], [g.a.x + nx * o1, g.a.y + ny * o1]]; };
    const path = (qs) => { ctx.beginPath(); for (const q of qs) q.forEach(([x, y], k) => k ? ctx.lineTo(scrX(x, y), scrY(x, y)) : ctx.moveTo(scrX(x, y), scrY(x, y))); };
    path(seg.map((g) => quad(g, -32, 32))); ctx.fillStyle = '#9b958a'; ctx.fill();            // kavicságy
    path(seg.map((g) => quad(g, -26, 26))); ctx.fillStyle = '#b3ad9f'; ctx.fill();
    ctx.strokeStyle = '#5e4a38'; ctx.lineWidth = 3; ctx.beginPath();                              // talpfák
    for (const g of seg) { const nx = -g.uy, ny = g.ux; for (let s = 0; s < g.l; s += 20) { const x = g.a.x + g.ux * s, y = g.a.y + g.uy * s; ctx.moveTo(scrX(x + nx * 22, y + ny * 22), scrY(x + nx * 22, y + ny * 22)); ctx.lineTo(scrX(x - nx * 22, y - ny * 22), scrY(x - nx * 22, y - ny * 22)); } }
    ctx.stroke();
    for (const o of [-10, 10]) {                                                                   // a két sín
      ctx.strokeStyle = o > 0 ? '#d4d7dc' : '#8a8d94'; ctx.lineWidth = 2; ctx.beginPath();
      for (const g of seg) { const nx = -g.uy, ny = g.ux, x0 = g.a.x + nx * o, y0 = g.a.y + ny * o, x1 = g.b.x + nx * o, y1 = g.b.y + ny * o; ctx.moveTo(scrX(x0, y0), scrY(x0, y0)); ctx.lineTo(scrX(x1, y1), scrY(x1, y1)); }
      ctx.stroke();
    }
  }
}
function pushTransitItems(list, R) {
  const t = worldClock();
  for (const L of transitLines()) {
    L.stops.forEach((st, idx) => { if (Math.hypot(st.x - player.x, st.y - player.y) < R + 200) { const side = Math.cos(st.a + Math.PI / 2), sideY = Math.sin(st.a + Math.PI / 2), o = L.kind === 'bus' ? 40 : 46; const x = st.x + side * o, y = st.y + sideY * o; list.push({ type: 'megallo', line: L, idx, wx: x, wy: y, pa: st.a, key: depthKey(x, y) }); } });
    for (let k = 0; k < L.fleet; k++) {
      if (player.ride && player.ride.line === L && player.ride.k === k) continue;      // amelyiken ülünk, azt nem rajzoljuk (benne vagyunk)
      const v = World.transitAt(L, k, t);
      if (Math.hypot(v.x - player.x, v.y - player.y) < R + 300) list.push({ type: 'transit', line: L, k, a: v.a, wx: v.x, wy: v.y, key: depthKey(v.x, v.y) });
    }
  }
}
// utazás: a „belső”: plafon, ablakoszlopok, ülések; fent a vonal és a következő megálló, lent az E-szöveg
function drawRideHud() {
  const r = player.ride; if (!r) return;
  const L = r.line, st = World.transitAt(L, r.k, worldClock()), next = L.stops[st.next], bus = L.kind === 'bus';
  const top = Math.min(46, H * 0.09), bot = Math.min(96, H * 0.2);
  ctx.fillStyle = bus ? '#2c3a4a' : '#3a2f2f'; ctx.fillRect(0, 0, W, top); ctx.fillRect(0, H - bot, W, bot);                 // plafon + padló/ülések sávja
  ctx.fillStyle = shade(bus ? '#2c3a4a' : '#3a2f2f', 0.15); for (const f of [0.02, 0.5, 0.98]) ctx.fillRect(W * f - 8, top, 16, H - top - bot);   // ablakoszlopok
  ctx.fillStyle = L.color; ctx.fillRect(0, top - 5, W, 5); ctx.fillRect(0, H - bot, W, 5);
  const n = Math.max(3, Math.floor(W / 120));                                                                              // ülések: háttámla + ülőlap
  for (let i = 0; i < n; i++) { const x = (i + 0.5) * W / n; ctx.fillStyle = shade(L.color, -0.25); ctx.fillRect(x - 38, H - bot + 14, 76, 44); ctx.fillStyle = L.color; ctx.fillRect(x - 38, H - bot + 8, 76, 14); ctx.fillStyle = shade(L.color, -0.4); ctx.fillRect(x - 38, H - bot + 58, 76, 12); }
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#fff'; ctx.font = `bold ${Math.round(Math.min(20, top * 0.5))}px sans-serif`;
  ctx.fillText(`${bus ? '🚌' : '🚆'} ${L.name} → ${next.town.toUpperCase()}`, W / 2, top / 2);
  const msg = st.at >= 0 ? `MEGÁLLÓ: ${L.stops[st.at].town.toUpperCase()} – E: LESZÁLLSZ` : `KÖVETKEZŐ: ${next.town.toUpperCase()} – ${Math.ceil(st.wait)} MP`;
  ctx.font = `bold ${Math.round(Math.min(18, bot * 0.2))}px sans-serif`; ctx.fillStyle = st.at >= 0 ? '#9fe6a8' : '#ffd36a'; ctx.fillText(msg, W / 2, H - bot / 2 + 20);
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
}
