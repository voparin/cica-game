'use strict';
// Kliens-modul (a game.js-ből kivágva; az index.html-ben a game.js ELŐTT töltődik, közös globális tér). Betöltéskor csak definiál.
// ===== Menetrendszerinti busz és vonat (ADR-0040) =====
// A világ adja a vonalakat (World.transit) és a jármű helyét az időből (World.transitAt): minden vonalon 2 jármű jár, felváltva áll meg a két végén.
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
    const stop = player.ride.line.stops[st.at], c = clampToIsland(stop.x + Math.cos(stop.a + Math.PI / 2) * (player.ride.line.w / 2 + 40), stop.y + Math.sin(stop.a + Math.PI / 2) * (player.ride.line.w / 2 + 40));
    player.x = c.x; player.y = c.y; player.ride = null; navClear(); showMsg(`LESZÁLLTÁL: ${stop.town.toUpperCase()}`, 3);
    return true;
  }
  const t = transitStopNear(player.x, player.y); if (!t) return false;
  for (const k of [0, 1]) if (World.transitAt(t.line, k, t0).at === t.idx) {
    player.ride = { line: t.line, k }; player.a = World.transitAt(t.line, k, t0).a; navClear();
    showMsg(`${t.line.name} → ${t.line.stops[1 - t.idx].town.toUpperCase()}`, 3.5); return true;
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
function drawTrainSprite(sx, sy, a, color, cars) {
  ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.beginPath(); ctx.ellipse(sx, sy + 4, 100 + cars * 40, 30, 0, 0, Math.PI * 2); ctx.fill();
  const L = 96, gap = 8, total = cars * L + (cars - 1) * gap;
  for (let c = 0; c < cars; c++) {
    const x0 = -total / 2 + c * (L + gap), loco = c === cars - 1;
    drawVehBox(sx, sy, a, x0, x0 + L, -22, 22, 8, 14, '#2c2f36', '#2c2f36');
    drawVehBox(sx, sy, a, x0, x0 + L, -23, 23, 14, 48, loco ? color : '#f4f4f0', loco ? shade(color, -0.2) : '#d8d8d4', true);
    if (!loco) drawVehBox(sx, sy, a, x0 + 0.5, x0 + L - 0.5, -23.5, 23.5, 14, 22, color, color);   // színes sáv a kocsin
  }
  const q = vehPt(sx, sy, a, total / 2, 0, 30); ctx.fillStyle = '#ffe9a0'; ctx.beginPath(); ctx.arc(q[0], q[1], 4, 0, Math.PI * 2); ctx.fill();
}
function drawTransit(sx, sy, e) { if (e.line.kind === 'bus') drawBusSprite(sx, sy, e.a, e.line.color); else drawTrainSprite(sx, sy, e.a, e.line.color, e.line.cars); }
function drawStop(sx, sy, e) {                           // megálló: oszlop + tábla + menetrend (kövekező jármű mp-ben); vonatnál peron + állomásépület
  const L = e.line, other = L.stops[1 - e.idx].town.toUpperCase(), wait = transitWait(L, e.idx, worldClock()), bus = L.kind === 'bus';
  if (!bus) {
    const o = e.o, P = [[-70, -12], [70, -12], [70, 12], [-70, 12]].map(([lx, ly]) => vehPt(sx, sy, e.pa, lx, ly, 6)), G = [[-70, -12], [70, -12], [70, 12], [-70, 12]].map(([lx, ly]) => vehPt(sx, sy, e.pa, lx, ly, 0));
    fillPoly(P, '#c9c4b8'); ctx.strokeStyle = '#8a8478'; ctx.lineWidth = 1; ctx.beginPath(); P.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.closePath(); ctx.stroke();
    drawVehBox(sx, sy, e.pa, -78, -48, 14, 40, 0, 40, '#b5503a', '#6b2f22', true);   // kis állomásépület a peron mögött
  }
  const bx = sx, by = sy - 64;
  ctx.strokeStyle = '#555'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx, by + 30); ctx.stroke();
  ctx.fillStyle = L.color; ctx.beginPath(); ctx.arc(bx, by, 17, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5; ctx.stroke();
  ctx.fillStyle = '#fff'; ctx.font = '19px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(bus ? '🚌' : '🚆', bx, by + 1);
  const txt1 = `${L.name} → ${other}`, txt2 = wait === 0 ? 'MOST ÁLL ITT – E' : `${wait} MP`;
  ctx.font = 'bold 12px sans-serif'; const w = Math.max(ctx.measureText(txt1).width, ctx.measureText(txt2).width) + 14;
  ctx.fillStyle = 'rgba(20,28,40,0.88)'; ctx.fillRect(bx - w / 2, by - 56, w, 34); ctx.strokeStyle = L.color; ctx.lineWidth = 2; ctx.strokeRect(bx - w / 2, by - 56, w, 34);
  ctx.fillStyle = '#fff'; ctx.fillText(txt1, bx, by - 45); ctx.fillStyle = wait === 0 ? '#9fe6a8' : '#ffd36a'; ctx.fillText(txt2, bx, by - 29);
  ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
}
function drawRails() {                                   // a vonatvonalak sínei: talpfák + két sín, a képernyő körüli szakaszon
  const R = viewRadius() + 200;
  for (const L of transitLines()) {
    if (L.kind !== 'vonat') continue;
    const pts = L.path;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i];
      if (Math.hypot((a.x + b.x) / 2 - player.x, (a.y + b.y) / 2 - player.y) > R + Math.hypot(b.x - a.x, b.y - a.y) / 2) continue;
      const dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1, ux = dx / l, uy = dy / l, nx = -uy, ny = ux;
      ctx.strokeStyle = '#6b5641'; ctx.lineWidth = 3; ctx.beginPath();                          // talpfák
      for (let s = 0; s < l; s += 26) { const [p, q] = [worldToScreen(a.x + ux * s + nx * 24, a.y + uy * s + ny * 24), worldToScreen(a.x + ux * s - nx * 24, a.y + uy * s - ny * 24)]; ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]); }
      ctx.stroke();
      for (const k of [-1, 1]) for (const lane of [-14, 14]) {                                     // két sínpár (két irány)
        const o = lane + k * 5, [p, q] = [worldToScreen(a.x + nx * o, a.y + ny * o), worldToScreen(b.x + nx * o, b.y + ny * o)];
        ctx.strokeStyle = k > 0 ? '#c9ccd2' : '#7a7d84'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]); ctx.stroke();
      }
    }
  }
}
function pushTransitItems(list, R) {
  const t = worldClock();
  for (const L of transitLines()) {
    L.stops.forEach((st, idx) => { if (Math.hypot(st.x - player.x, st.y - player.y) < R + 200) { const side = Math.cos(st.a + Math.PI / 2), sideY = Math.sin(st.a + Math.PI / 2), o = L.kind === 'bus' ? L.w / 2 + 16 : 46; const x = st.x + side * o, y = st.y + sideY * o; list.push({ type: 'megallo', line: L, idx, wx: x, wy: y, pa: st.a, key: depthKey(x, y) }); } });
    for (const k of [0, 1]) {
      if (player.ride && player.ride.line === L && player.ride.k === k) continue;      // amelyiken ülünk, azt nem rajzoljuk (benne vagyunk)
      const v = World.transitAt(L, k, t);
      if (Math.hypot(v.x - player.x, v.y - player.y) < R + 300) list.push({ type: 'transit', line: L, k, a: v.a, wx: v.x, wy: v.y, key: depthKey(v.x, v.y) });
    }
  }
}
// utazás: a „belső”: plafon, ablakoszlopok, ülések; fent a vonal és a következő megálló, lent az E-szöveg
function drawRideHud() {
  const r = player.ride; if (!r) return;
  const L = r.line, st = World.transitAt(L, r.k, worldClock()), next = L.stops[st.at >= 0 ? 1 - st.at : st.dir > 0 ? 1 : 0], bus = L.kind === 'bus';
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
