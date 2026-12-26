'use strict';
// Körforgalmak a játékban (ADR-0057): a világ (World.roundsIn) adja a helyüket, a traffic.js az autók szabályait; itt a rajz (burkolat, virágágyás,
// működő szökőkút, szobrok), a szilárd részek és a koppintásos út a kör körül van. A game.js előtt töltődik, annak neveit (ctx, worldToScreen, …) híváskor éri el.
const ROUND_STATUES = ['cica', 'kapibara', 'lo', 'nyuszi'];
const ROUND_FLOWERS = [['#ff7fae', '#ffd84a', '#ffffff'], ['#ff5d5d', '#ffb347', '#fff2a8'], ['#e0763a', '#c9473a', '#f0c33c'], ['#ffffff', '#cfe6ff', '#e8f3ff']];   // tavasz, nyár, ősz, tél
const roundLayouts = new Map();
// egy elrendezés-forrás (rajz + ütközés + belső nézet): szobrok és virágok a szökőkút körül
function roundLayout(R) {
  let L = roundLayouts.get(R.id); if (L && L.R === R) return L;
  const mid = (R.basin + R.isle) / 2 + 1, a0 = 0, statues = [], flowers = [];
  for (let i = 0; i < 4; i++) { const a = a0 + i * Math.PI / 2; statues.push({ x: R.x + Math.cos(a) * mid, y: R.y + Math.sin(a) * mid, r: 9, kind: ROUND_STATUES[(i + R.seed % 4) % 4] }); }
  for (let i = 0; i < 4; i++) for (let j = 0; j < 7; j++) for (let k = 0; k < 3; k++) {   // négy virágágyás a szobrok között
    const a = a0 + Math.PI / 4 + i * Math.PI / 2 + (j - 3) * 0.14, q = R.basin + 8 + (R.isle - R.basin - 15) * (k + 0.5) / 3; flowers.push({ x: R.x + Math.cos(a) * q, y: R.y + Math.sin(a) * q, c: (i + j + k) % 3 });
  }
  L = { R, statues, flowers }; roundLayouts.set(R.id, L); return L;
}
// ---- szilárd részek: járműnek az egész sziget, gyalogosnak csak a medence és a szobrok ----
function roundSolids(x, y, r, veh) {
  const out = []; for (const R of World.roundsIn(x, y, r)) if (veh) out.push({ x: R.x, y: R.y, r: R.isle - 4 }); else out.push({ x: R.x, y: R.y, r: R.basin }, ...roundLayout(R).statues);
  return out;
}
const roundBlocked = (x, y, clear) => World.roundsIn(x, y, clear).some((R) => (clear >= CLEAR_VEH ? Math.hypot(x - R.x, y - R.y) < R.isle + 22 : roundSolids(x, y, clear, false).some((c) => Math.hypot(x - c.x, y - c.y) < c.r + clear)));
// ha a cél (a település közepe) épp egy körforgalom: a körön kívül, az utak mellé vezet, ahol senkit sem zavar
function roundGoal(p) {
  const R = World.roundsIn(p.x, p.y, 0).find((q) => Math.hypot(p.x - q.x, p.y - q.y) < q.r); if (!R) return p;
  // kifelé haladva az első szabad hely, ahol egy jármű sem a kört, sem egy út sávját nem zárja el
  let any = null;
  for (let d = R.r + 100; d <= R.r + 420; d += 20) for (let i = 0; i < 24; i++) {
    const m = R.arms[0].ang + 0.2 + i * Math.PI / 12, x = R.x + Math.cos(m) * d, y = R.y + Math.sin(m) * d; if (blockedAt(x, y, CLEAR_VEH) || World.onTracks(x, y, 70)) continue;
    const q = World.roadDist(x, y); if (!q.road || q.d > q.road.w / 2 + 62) return { x, y }; if (!any) any = { x, y };
  }
  return any || p;
}
// a koppintásos út pontjai közül a körbe esők helyett a kör íve, a forgalom irányában
function roundDetour(from, pts) {
  let out = pts;
  for (const R of World.roundsIn((ISLE.x0 + ISLE.x1) / 2, (ISLE.y0 + ISLE.y1) / 2, ISLE.x1 - ISLE.x0)) {
    const lim = R.rho + 24, inn = (p) => Math.hypot(p.x - R.x, p.y - R.y) < lim, cut = (p, q) => { const vx = q.x - p.x, vy = q.y - p.y, l2 = vx * vx + vy * vy, u = l2 ? Math.max(0, Math.min(1, ((R.x - p.x) * vx + (R.y - p.y) * vy) / l2)) : 0; return Math.hypot(p.x + vx * u - R.x, p.y + vy * u - R.y) < R.isle + 22; };
    const next = []; let prev = from;
    for (let i = 0; i < out.length; i++) {
      const p = out[i]; if (!inn(p) && !cut(prev, p)) { next.push(p); prev = p; continue; }
      let j = i; while (j < out.length && inn(out[j])) j++;
      const to = j < out.length ? out[j] : out[out.length - 1], a = Math.atan2(prev.y - R.y, prev.x - R.x), b = Math.atan2(to.y - R.y, to.x - R.x); let span = (a - b) % (2 * Math.PI); if (span < 0) span += 2 * Math.PI;
      const n = Math.max(1, Math.ceil(span / 0.45)); for (let k = inn(prev) ? 1 : 0; k <= n; k++) next.push({ x: R.x + Math.cos(a - span * k / n) * R.rho, y: R.y + Math.sin(a - span * k / n) * R.rho });
      if (j < out.length) next.push(to); prev = to; i = j;
    }
    out = next;
  }
  return out;
}
// ---- rajz ----
const roundEl = (sx, sy, a, b) => { ctx.beginPath(); ctx.ellipse(sx, sy, a, b, 0, 0, Math.PI * 2); };
const roundsInView = () => World.roundsIn(player.x, player.y, viewRadius()).filter((R) => !boxOffScreen(R.x - R.r, R.y - R.r, R.x + R.r, R.y + R.r, 4));
function drawRoundEdges() { for (const R of roundsInView()) { const [sx, sy] = worldToScreen(R.x, R.y); roundEl(sx, sy, R.r * ISO_X * Math.SQRT2, R.r * ISO_Y * Math.SQRT2); ctx.stroke(); } }
function drawRound(R) {
  const [sx, sy] = worldToScreen(R.x, R.y), A = ISO_X * Math.SQRT2, B = ISO_Y * Math.SQRT2, t = cycleClock(), sn = snowCover(t), el = (r, c) => { roundEl(sx, sy, r * A, r * B); ctx.fillStyle = c; ctx.fill(); };
  const pt = (a, r) => worldToScreen(R.x + Math.cos(a) * r, R.y + Math.sin(a) * r), quad = (...ps) => { ps.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); };
  el(R.r, R.town ? STREET_COLOR : ROAD_COLOR);
  ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.beginPath();
  for (const arm of R.arms) {                            // elsőbbségadás: fogazott vonal a behajtó sáv végén (jobb oldalt), és haladási nyíl a körben
    const w = arm.roads[0].w / 2 - 8; for (let k = 0; k < 4; k++) { const o0 = 6 + (w - 6) * k / 4, o1 = o0 + (w - 6) / 4 - 3, q = (d, o) => worldToScreen(R.x + Math.cos(arm.ang) * d + Math.sin(arm.ang) * o, R.y + Math.sin(arm.ang) * d - Math.cos(arm.ang) * o); quad(q(R.r - 6, o0), q(R.r - 6, o1), q(R.r + 6, (o0 + o1) / 2)); }
    const m = arm.ang + Math.PI / 4, da = 15 / R.rho; quad(pt(m + da, R.rho - 2.5), pt(m + da, R.rho + 2.5), pt(m, R.rho + 2.5), pt(m, R.rho + 8), pt(m - da, R.rho), pt(m, R.rho - 8), pt(m, R.rho - 2.5));
  }
  ctx.fill();
  el(R.isle, '#d8d4c8'); el(R.isle - 4, mixHex('#7fb865', SNOW_GROUND, sn));
  const pal = ROUND_FLOWERS[World.seasonInfo(t).id], L = roundLayout(R);
  ctx.fillStyle = mixHex('#7a5a3c', SNOW_GROUND, sn * 0.6); ctx.beginPath(); for (const f of L.flowers) { const [x, y] = worldToScreen(f.x, f.y); ctx.moveTo(x + 6, y); ctx.ellipse(x, y, 6, 4, 0, 0, Math.PI * 2); } ctx.fill();   // föld
  for (let c = 0; c < 3; c++) { ctx.fillStyle = pal[c]; ctx.beginPath(); for (const f of L.flowers) if (f.c === c) { const [x, y] = worldToScreen(f.x, f.y); ctx.moveTo(x + 3, y - 3); ctx.arc(x, y - 3, 3, 0, Math.PI * 2); } ctx.fill(); }
}
function drawRounds() { for (const R of roundsInView()) drawRound(R); }
// a világban álló részek a rajzlistába: a szökőkút és a szobrok
function pushRoundItems(list) {
  for (const R of World.roundsIn(player.x, player.y, viewRadius())) {
    list.push({ type: 'szokokut', R, wx: R.x, wy: R.y, key: depthKey(R.x, R.y) });
    for (const s of roundLayout(R).statues) list.push({ type: 'szobor', kind: s.kind, wx: s.x, wy: s.y, key: depthKey(s.x, s.y) });
  }
}
// működő szökőkút: a, b = a medence fél-tengelyei (képernyő-px); a vízcseppek az idő tiszta függvényei
function drawFountain(sx, sy, a, b, t, col = (c) => c) {
  const h = 9, k = a / 46, bowl = 30 * k + 14, top = bowl + 14 + 6 * k;
  ctx.fillStyle = col('#a9adb5'); roundEl(sx, sy, a, b); ctx.fill(); ctx.fillRect(sx - a, sy - h, 2 * a, h);
  ctx.fillStyle = col('#d9dce2'); roundEl(sx, sy - h, a, b); ctx.fill(); ctx.fillStyle = col('#4fb4e6'); roundEl(sx, sy - h, a * 0.86, b * 0.84); ctx.fill();
  ctx.strokeStyle = col('#c8ecff'); ctx.lineWidth = 1.2; for (let i = 0; i < 3; i++) { const q = (t * 0.5 + i / 3) % 1; ctx.globalAlpha = 0.8 * (1 - q); roundEl(sx, sy - h, a * (0.3 + 0.52 * q), b * (0.3 + 0.52 * q)); ctx.stroke(); } ctx.globalAlpha = 1;
  ctx.fillStyle = col('#c3c7ce'); ctx.fillRect(sx - 4, sy - bowl, 8, bowl - h + 2);
  ctx.fillStyle = col('#a9adb5'); roundEl(sx, sy - bowl + 2, a * 0.4, b * 0.4 + 2); ctx.fill(); ctx.fillStyle = col('#d9dce2'); roundEl(sx, sy - bowl, a * 0.4, b * 0.4); ctx.fill(); ctx.fillStyle = col('#7fd0f5'); roundEl(sx, sy - bowl, a * 0.32, b * 0.3); ctx.fill();
  ctx.fillStyle = col('#c3c7ce'); ctx.fillRect(sx - 2.5, sy - top, 5, top - bowl);
  ctx.fillStyle = col('#e4f6ff'); ctx.beginPath();
  for (let i = 0; i < 10; i++) for (let j = 0; j < 6; j++) {   // tíz vízsugár, hat-hat csepp: fel, majd ívben a medencébe
    const q = (t * 0.9 + j / 6 + i * 0.037) % 1, an = i * Math.PI / 5, d = 0.7 * q, z = top + (4 * 20 * k + 24) * q * (1 - q) - (top - h) * q * q, x = sx + Math.cos(an) * a * d, y = sy - z + Math.sin(an) * b * d, r = 1.5 + 0.9 * q; ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, Math.PI * 2);
  }
  ctx.fill();
}
// kőszobor talapzaton: kedves állatok
function drawStatue(sx, sy, kind, col = (c) => c) {
  const S = col('#cdd2d9'), D = col('#8d949e'), y = sy - 12, el = (x, yy, a, b, c = S, r = 0) => { ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(sx + x, y + yy, a, b, r, 0, Math.PI * 2); ctx.fill(); }, tri = (x0, y0, x1, y1, x2, y2) => { ctx.fillStyle = S; ctx.beginPath(); ctx.moveTo(sx + x0, y + y0); ctx.lineTo(sx + x1, y + y1); ctx.lineTo(sx + x2, y + y2); ctx.closePath(); ctx.fill(); };
  ctx.fillStyle = D; ctx.fillRect(sx - 9, sy - 11, 18, 12); ctx.fillStyle = col('#b4bac3'); ctx.fillRect(sx - 11, sy - 13, 22, 3);
  if (kind === 'cica') { el(8, -4, 2, 7, S, 0.5); el(0, -7, 6, 8); el(0, -17, 5.5, 5); tri(-5, -19, -4.5, -26, -0.5, -21); tri(5, -19, 4.5, -26, 0.5, -21); el(-2, -17, 0.9, 1.2, D); el(2, -17, 0.9, 1.2, D); el(0, -15, 1, 0.7, D); }
  else if (kind === 'kapibara') { el(1, -8, 10, 6.5); el(-6, -2, 2, 3); el(7, -2, 2, 3); el(-8, -14, 5.5, 4.5); el(-12, -12.5, 3, 3); el(-5, -18.5, 1.6, 1.8); el(-9, -15, 0.9, 1, D); el(-13.5, -13, 0.8, 0.8, D); el(-7, -21, 2.4, 2.2, col('#e8a33a')); }
  else if (kind === 'lo') { for (const x of [-6, -3, 4, 7]) { ctx.fillStyle = S; ctx.fillRect(sx + x - 1, y - 9, 2.2, 10); } el(1, -12, 8.5, 4.8); el(-7, -19, 3, 7, S, 0.5); el(-11, -24, 4.8, 2.6, S, -0.45); tri(-9, -25, -7.5, -30, -6, -25); el(9.5, -10, 1.6, 5.5, D, -0.3); el(-5.4, -20, 1.4, 6, D, 0.5); el(-10.5, -25, 0.8, 0.8, D); }
  else { el(6, -4, 2.6, 2.6); el(0, -6, 6, 7); el(0, -15, 4.8, 4.5); el(-2.3, -23, 1.7, 6, S, -0.12); el(2.3, -23, 1.7, 6, S, 0.12); el(-1.8, -15.5, 0.8, 1, D); el(1.8, -15.5, 0.8, 1, D); el(0, -13.5, 0.9, 0.7, D); }
}
function drawFountainAt(sx, sy, R) { drawFountain(sx, sy, R.basin * ISO_X * Math.SQRT2, R.basin * ISO_Y * Math.SQRT2, worldClock()); }
function drawRoundSign(sx, sy) {                         // kék korong, három körbe futó fehér nyíllal
  const cy = sy - 46; ctx.fillStyle = '#ffffff'; roundEl(sx, cy, 15, 15); ctx.fill(); ctx.fillStyle = '#1f62c4'; roundEl(sx, cy, 13.4, 13.4); ctx.fill(); ctx.strokeStyle = ctx.fillStyle = '#ffffff'; ctx.lineWidth = 2.6;
  for (let i = 0; i < 3; i++) { const a = -Math.PI / 2 - i * Math.PI * 2 / 3, e = a - 1.35; ctx.beginPath(); ctx.arc(sx, cy, 7.4, a, e, true); ctx.stroke(); const x = sx + Math.cos(e) * 7.4, y = cy + Math.sin(e) * 7.4, tx = Math.sin(e), ty = -Math.cos(e), nx = Math.cos(e), ny = Math.sin(e); ctx.beginPath(); ctx.moveTo(x + tx * 5, y + ty * 5); ctx.lineTo(x + nx * 4, y + ny * 4); ctx.lineTo(x - nx * 4, y - ny * 4); ctx.closePath(); ctx.fill(); }
}
// belső nézet (busz, vonat): burkolat, sziget, virágok; a kút és a szobrok a RIDE_DRAW-ból
function rideRounds(col, sn) {
  for (const R of World.roundsIn(RV.x, RV.y, 1800)) {
    rvFill(rvDisc(R.x, R.y, R.r), col(R.town ? STREET_COLOR : ROAD_COLOR)); rvFill(rvDisc(R.x, R.y, R.isle), col('#d8d4c8')); rvFill(rvDisc(R.x, R.y, R.isle - 4), col(mixHex('#7fb865', SNOW_GROUND, sn)));
    if (rvDist(R.x, R.y) > 900) continue; const pal = ROUND_FLOWERS[World.seasonInfo(cycleClock()).id];
    for (let c = 0; c < 3; c++) { ctx.fillStyle = col(pal[c]); ctx.beginPath(); for (const f of roundLayout(R).flowers) if (f.c === c) rvPath(rvDisc(f.x, f.y, 4, 6)); ctx.fill(); }
  }
}
