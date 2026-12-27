'use strict';
// Kliens-modul (az index.html-ben a game.js ELŐTT töltődik, közös globális tér). Betöltéskor csak definiál: a game.js / transit.js / sprites.js
// neveit (ctx, W, H, player, buildDrawList, …) csak a függvények használják, futás közben.
// ===== Belső nézet utazás közben (ADR-0051): perspektivikus kép a busz / vonat elejéből =====
// Szoftveres 3D a 2D vásznon, WebGL nélkül: a világ (x, y) síkja a talaj, z fölfelé. Kamera a jármű pályáján (line.path), szemmagasságban, előre néz.
// Menet: ég → tenger / sziget / táj / utak / sínek (talaj) → pára → az álló dolgok hátulról előre (a buildDrawList listájából) → hópelyhek → a fülke (drawRideHud).
// Új, a világban álló elem: RIDE_DRAW[típus] = (e, d) => rajz (d = távolság a kamerától); ha több, külön rendezendő darabból áll: RIDE_SPLIT[típus] = (e, push) => push({ type, wx, wy, … }).
const RIDE_EYE = { bus: 42, vonat: 47 };                 // szemmagasság (világ-px; az ajtó 42, egy autó 28–44 magas)
const RIDE_BACK = 130;                                   // a kamera ennyivel a jármű közepe mögött ül: így megállóban a tábla / peron a képen marad (a saját jármű nem rajzolódik)
const RIDE_NEAR = 8, RIDE_FAR = 3000, RIDE_MAX = 240;    // közeli sík, legnagyobb látótáv (álló dolgok), legfeljebb ennyi elem egy képkockán
const RIDE_LOOK = 100 * Math.PI / 180, RIDE_FADE = 0.6, RIDE_TURN = 1.4;   // körülnézés szélső szöge; a felszállás utáni áttűnés (mp); a kocsi legnagyobb fordulási sebessége (rad/mp)
const RIDE_PEAK_FAR = 5200;                              // a hegyek messzebbről is látszanak
const rideView = { on: true, yaw: 0, last: 0, drag: null, ride: null, t0: 0, head: null, headT: 0 };   // on: belső nézet (V / gomb váltja); yaw: a körülnézés szöge
const RV = { x: 0, y: 0, eye: 40, a: 0, c: 1, s: 0, f: 600, hx: 0, hy: 0, tx: 1, far: RIDE_FAR, dark: 0, snow: 0, haze: [200, 220, 235], hazeHex: '#c8dceb', sky: '#5aa7e6', key: '' };

// ---- vezérlés: nézetváltás, körülnézés ----
function rideViewOn() { return !!player.ride && rideView.on; }
function toggleRideView() { if (!player.ride) return false; rideView.on = !rideView.on; rideView.yaw = 0; rideView.drag = null; rideView.t0 = worldClock(); return true; }
function rideViewButton() { return { x: W - 78, y: (ecoBox ? ecoBox.y + ecoBox.h : 84) + 8, w: 72, h: 50 }; }   // jobb felül, a pénz alatt
function rideTap(sx, sy) { return !!player.ride && inBox(rideViewButton(), sx, sy) && toggleRideView(); }
function rideDragStart(id, x) { if (rideViewOn() && !mapOpen && !rideView.drag) rideView.drag = { id, x, x0: x, yaw: rideView.yaw, moved: false }; }
function rideDragMove(id, x) {                           // a tájat „megfogva” húzza: balra húzva jobbra nézünk
  const g = rideView.drag; if (!g || g.id !== id) return;
  g.x = x; if (Math.abs(x - g.x0) > 8) g.moved = true;
}
function rideDragEnd(id) { const g = rideView.drag; if (!g || g.id !== id) return false; rideView.drag = null; return g.moved; }
function rideBind(cv, pos) {                             // a vászon húzása egérrel és ujjal; az egér kattintása a nézet-gombon
  const left = (e) => e.pointerType !== 'mouse' || !e.button;   // egérnél csak a bal gomb
  cv.addEventListener('pointerdown', (e) => {
    if (!left(e)) return; const p = pos(e); rideDragStart(p.id, p.x);
    if (rideView.drag && cv.setPointerCapture) try { cv.setPointerCapture(e.pointerId); } catch (_) { /* a mutató már nem él */ }   // a vásznon kívüli elengedés is ide érkezzen
  });
  cv.addEventListener('pointermove', (e) => { if (rideView.drag) { if (e.pointerType === 'mouse' && e.buttons === 0) { rideDragEnd(e.pointerId); return; } const p = pos(e); rideDragMove(p.id, p.x); } });
  cv.addEventListener('pointerup', (e) => { if (!left(e)) return; const p = pos(e), moved = rideDragEnd(p.id); if (e.pointerType === 'mouse' && !mapOpen && !moved) rideTap(p.x, p.y); });
  cv.addEventListener('pointercancel', (e) => rideDragEnd(e.pointerId));
}
// a draw() hívja minden képkockán: igaz, ha a belső nézetet kell rajzolni; a fel- / leszállás pillanatát is itt vesszük észre
function rideViewSync() {
  if (rideView.ride !== player.ride) { rideView.ride = player.ride; if (player.ride) rideView.on = true; rideView.head = null; rideView.yaw = 0; rideView.drag = null; rideView.t0 = worldClock(); }
  if (canvas.style) { const c = canvas.style.cursor; if (player.ride) { if (!c) canvas.style.cursor = 'grab'; } else if (c === 'grab') canvas.style.cursor = '';
    const ta = rideViewOn() || hairWork(player.shop) ? 'none' : ''; if ((canvas.style.touchAction || '') !== ta) canvas.style.touchAction = ta; }   // különben a böngésző görgetése (pointercancel) elveszi a húzást
  return rideViewOn();
}
// a kocsi iránya simítva, legfeljebb RIDE_TURN szögsebességgel: a pálya éles sarkain sem rántja el a képet
function rideHead(a, t) {                                // t: világóra (azon megy a jármű is); nagy ugrásnál (háttérből visszatérés) azonnal beáll
  const dt = t - rideView.headT; rideView.headT = t; if (rideView.head == null || !(dt >= 0 && dt < 1)) return rideView.head = a;
  const d = Math.atan2(Math.sin(a - rideView.head), Math.cos(a - rideView.head)), m = RIDE_TURN * dt;
  return rideView.head += Math.max(-m, Math.min(m, d * (1 - Math.exp(-5 * dt))));
}
function rideLookTick(dt) {                              // bal / jobb nyíl vagy húzás; elengedve visszaáll előre
  const g = rideView.drag;
  const clamp = (v) => Math.max(-RIDE_LOOK, Math.min(RIDE_LOOK, v));
  if (g) { rideView.yaw = clamp(g.yaw - (g.x - g.x0) / (RV.f || 600) * 1.3); return; }
  const dir = (keys.ArrowRight ? 1 : 0) - (keys.ArrowLeft ? 1 : 0);
  if (dir) rideView.yaw = clamp(rideView.yaw + dir * 2 * dt);
  else { rideView.yaw *= Math.exp(-5 * dt); if (Math.abs(rideView.yaw) < 0.002) rideView.yaw = 0; }
}

// ---- kamera és vetítés ----
function ridePathAt(line, s) {                           // pont a vonal zárt pályáján az s ívhossznál
  const C = line.cum, P = line.path, L = line.len; s = ((s % L) + L) % L;
  let lo = 1, hi = P.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (C[m] < s) lo = m + 1; else hi = m; }
  const a = P[lo - 1], b = P[lo], l = C[lo] - C[lo - 1] || 1, u = Math.max(0, Math.min(1, (s - C[lo - 1]) / l));
  return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u };
}
function rvSetCam(x, y, eye, a) {                        // a kamera helye, magassága és nézési iránya; a képernyő méretéből a látószög (kb. 78–88°)
  RV.x = x; RV.y = y; RV.eye = eye; RV.a = a; RV.c = Math.cos(a); RV.s = Math.sin(a);
  RV.f = Math.min(0.62 * W, 1.15 * H); RV.hx = W / 2; RV.hy = Math.round(H * 0.43); RV.tx = (W / 2) / RV.f;
}
function rideCamera(ride, t) {                           // a pályán, a jármű közepe mögött RIDE_BACK-kel; az irány a pálya húrja, így a törtvonal sarkain sem ugrik
  const L = ride.line, v = World.transitAt(L, ride.k, t); let x, y, a = v.a;
  if (Number.isFinite(v.s) && L.cum) {
    const s = v.s - RIDE_BACK, p = ridePathAt(L, s), q = ridePathAt(L, s - 90), r = ridePathAt(L, s + 130);
    x = p.x; y = p.y; if (Math.hypot(r.x - q.x, r.y - q.y) > 1) a = Math.atan2(r.y - q.y, r.x - q.x);
  } else { x = v.x - Math.cos(a) * RIDE_BACK; y = v.y - Math.sin(a) * RIDE_BACK; }
  return { x, y, a };
}
function rvPt(x, y, z) {                                 // világ-pont → { x, y, k (nagyítás: képernyő-px / világ-px), d (mélység) } vagy null, ha a közeli sík mögött van
  const dx = x - RV.x, dy = y - RV.y, d = dx * RV.c + dy * RV.s; if (d < RIDE_NEAR) return null;
  const k = RV.f / d; return { x: RV.hx + (dy * RV.c - dx * RV.s) * k, y: RV.hy + (RV.eye - z) * k, k, d };
}
const rvDist = (x, y) => Math.hypot(x - RV.x, y - RV.y);
// sokszög a jelenlegi útvonalhoz: pts = [x, y, z, x, y, z, …]. A közeli síkra (és a nagyon széles oldalsíkokra) vágva: a kamera mögötti csúcs sosem vetül.
const rvA = [], rvB = [];
function rvClipPlane(src, dst, kd, kr, c) {              // megtartja: kd·d + kr·r ≥ c  (src: [d, r, z, …])
  dst.length = 0; const n = src.length; if (!n) return;
  let pd = src[n - 3], pr = src[n - 2], pz = src[n - 1], pv = kd * pd + kr * pr - c;
  for (let i = 0; i < n; i += 3) {
    const d = src[i], r = src[i + 1], z = src[i + 2], v = kd * d + kr * r - c;
    if ((v >= 0) !== (pv >= 0)) { const u = pv / (pv - v); dst.push(pd + (d - pd) * u, pr + (r - pr) * u, pz + (z - pz) * u); }
    if (v >= 0) dst.push(d, r, z);
    pd = d; pr = r; pz = z; pv = v;
  }
}
function rvPath(pts) {
  const n = pts.length, c = RV.c, s = RV.s, tx = RV.tx; let front = 0, left = 0, right = 0, wide = false, m = n / 3; rvA.length = 0;
  for (let i = 0; i < n; i += 3) {
    const dx = pts[i] - RV.x, dy = pts[i + 1] - RV.y, d = dx * c + dy * s, r = dy * c - dx * s; rvA.push(d, r, pts[i + 2]);
    if (d >= RIDE_NEAR) front++; if (r > d * tx) right++; if (-r > d * tx) left++;
    if (Math.abs(r) > 6 * Math.max(d, RIDE_NEAR)) wide = true;
  }
  if (!front || left === m || right === m) return false;
  let P = rvA;
  if (front < m) { rvClipPlane(P, rvB, 1, 0, RIDE_NEAR); P = rvB; }
  if (wide) { const q = P === rvA ? rvB : rvA; rvClipPlane(P, q, 6, -1, 0); rvClipPlane(q, P, 6, 1, 0); }
  if (P.length < 9) return false;
  for (let i = 0; i < P.length; i += 3) { const k = RV.f / P[i], x = RV.hx + P[i + 1] * k, y = RV.hy + (RV.eye - P[i + 2]) * k; if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); }
  ctx.closePath(); return true;
}
function rvFill(pts, col, line, lw) {                    // egy sokszög kitöltve (és körvonalazva)
  ctx.beginPath(); if (!rvPath(pts)) return;
  ctx.fillStyle = col; ctx.fill(); if (line) { ctx.strokeStyle = line; ctx.lineWidth = lw || 1; ctx.stroke(); }
}
function rvSeg(x0, y0, z0, x1, y1, z1) {                 // vonalszakasz a jelenlegi útvonalhoz, a közeli síkra vágva
  let ax = x0 - RV.x, ay = y0 - RV.y, bx = x1 - RV.x, by = y1 - RV.y, d0 = ax * RV.c + ay * RV.s, d1 = bx * RV.c + by * RV.s; if (d0 < RIDE_NEAR && d1 < RIDE_NEAR) return;
  let r0 = ay * RV.c - ax * RV.s, r1 = by * RV.c - bx * RV.s; const N = RIDE_NEAR;
  if ((r0 > d0 * RV.tx && r1 > d1 * RV.tx) || (-r0 > d0 * RV.tx && -r1 > d1 * RV.tx)) return;
  if (d0 < N) { const u = (N - d0) / (d1 - d0); r0 += (r1 - r0) * u; z0 += (z1 - z0) * u; d0 = N; } else if (d1 < N) { const u = (N - d1) / (d0 - d1); r1 += (r0 - r1) * u; z1 += (z0 - z1) * u; d1 = N; }
  const k0 = RV.f / d0, k1 = RV.f / d1; ctx.moveTo(RV.hx + r0 * k0, RV.hy + (RV.eye - z0) * k0); ctx.lineTo(RV.hx + r1 * k1, RV.hy + (RV.eye - z1) * k1);
}

// ---- színek: árnyalás → éjszaka → pára, egy gyorsítótárból ----
const rvRgbs = new Map(), rvCols = new Map();
function rvRgb(c) {                                      // '#rrggbb' vagy 'rgb(r,g,b)' → egész; bármi más: szürke
  let v = rvRgbs.get(c); if (v !== undefined) return v;
  v = 0x9a9a9a;
  if (typeof c === 'string') { if (/^#[0-9a-f]{6}$/i.test(c)) v = parseInt(c.slice(1), 16); else { const m = /^rgba?\((\d+), ?(\d+), ?(\d+)/.exec(c); if (m) v = (Math.min(255, +m[1]) << 16) + (Math.min(255, +m[2]) << 8) + Math.min(255, +m[3]); } }
  if (rvRgbs.size > 2000) rvRgbs.clear(); rvRgbs.set(c, v); return v;
}
const rvHazeK = (d) => { const u = Math.max(0, Math.min(1, (d - 500) / (RV.far - 500))); return 0.93 * Math.pow(u, 1.25); };
const rvNightK = (d) => RV.dark * (0.72 - 0.4 * Math.exp(-d / 330));   // közel a fényszóró világít
function rvCol(hex, sh = 1, d = 0, glow = false) {       // sh: fényesség-szorzó; d: távolság; glow: önfényű (az éjszaka nem sötétíti)
  const n = glow ? 0 : Math.round(rvNightK(d) * 30), hz = Math.round(rvHazeK(d) * 30), sq = Math.max(0, Math.min(60, Math.round(sh * 40)));
  const key = ((rvRgb(hex) * 64 + sq) * 32 + n) * 32 + hz; let v = rvCols.get(key); if (v) return v;
  const c = rvRgb(hex), nk = n / 30, hk = hz / 30, H0 = RV.haze, NC = [10, 18, 48];
  const ch = (i) => { let q = Math.min(255, ((c >> (16 - 8 * i)) & 255) * sq / 40); q += (NC[i] - q) * nk; return Math.round(q + (H0[i] - q) * hk); };
  v = `rgb(${ch(0)},${ch(1)},${ch(2)})`; if (rvCols.size > 6000) rvCols.clear(); rvCols.set(key, v); return v;
}
function rvGrad(x0, y0, x1, y1, stops, fallback) {       // színátmenet; ha nincs (kamu vászon), egyszínű
  const g = ctx.createLinearGradient(x0, y0, x1, y1); if (!g || typeof g.addColorStop !== 'function') return fallback;
  for (const [u, c] of stops) g.addColorStop(u, c); return g;
}
// az ég és a pára színe a napszakból (éjjel → pirkadat / alkony → nappal) és az évszakból
function rvSky(t) {
  const di = World.dayInfo(t), D = di.daylight, sn = snowCover(t), day = [mixHex('#4f9fe3', '#9db8cf', sn), mixHex('#cfe9f7', '#e8eef3', sn)], dusk = ['#4a5596', '#f7b57c'], night = ['#060b20', '#1d2b55'];
  const mix = (i) => D < 0.5 ? mixHex(night[i], dusk[i], D * 2) : mixHex(dusk[i], day[i], D * 2 - 1);
  RV.dark = 1 - D; RV.snow = sn; RV.hour = di.hour; RV.sky = mix(0); RV.hazeHex = mix(1);
  const h = rvRgb(RV.hazeHex), q = [(h >> 16) & 252, (h >> 8) & 252, h & 252], key = q.join();
  if (key !== RV.key) { RV.key = key; RV.haze = q; rvCols.clear(); }
}

// ---- az ég ----
const rvAz = (az) => { let d = (az - RV.a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
function rvSkyPt(az, el) { const d = rvAz(az), c = Math.cos(d); return c < 0.25 ? null : { x: RV.hx + RV.f * Math.tan(d), y: RV.hy - RV.f * Math.tan(el) / c }; }
function rvDrawSky() {
  ctx.fillStyle = rvGrad(0, 0, 0, RV.hy, [[0, RV.sky], [0.55, mixHex(RV.sky, RV.hazeHex, 0.45)], [1, RV.hazeHex]], RV.sky); ctx.fillRect(0, 0, W, RV.hy + 2);
  if (RV.dark > 0.35) {                                  // csillagok
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < 130; i++) { const p = rvSkyPt(rand01(i, 1, 710) * Math.PI * 2, 0.03 + rand01(i, 2, 711) * 0.75); if (!p || p.x < 0 || p.x > W || p.y < 0) continue; ctx.globalAlpha = (RV.dark - 0.35) * (0.6 + 0.9 * rand01(i, 3, 712)); const r = 1 + 1.4 * rand01(i, 4, 713); ctx.fillRect(p.x, p.y, r, r); }
    ctx.globalAlpha = 1;
  }
  const h = RV.hour, sun = h > 5 && h < 21, u = sun ? (h - 5) / 16 : ((h + 3) % 24) / 8, b = rvSkyPt(u * Math.PI, 0.05 + 0.42 * Math.sin(u * Math.PI)), R = Math.max(14, RV.f * 0.045);   // nap / hold: keletről délen át nyugatra
  if (b && b.x > -90 && b.x < W + 90) {
    if (sun) for (const [k, al] of [[3.4, 0.12], [2, 0.2], [1, 1]]) { ctx.globalAlpha = al * Math.min(1, 1.4 - RV.dark); ctx.fillStyle = mixHex('#fff3b8', '#ffb457', RV.dark); ctx.beginPath(); ctx.arc(b.x, b.y, R * k, 0, Math.PI * 2); ctx.fill(); }
    else { ctx.globalAlpha = Math.min(1, RV.dark * 1.3); ctx.fillStyle = '#f4f1dc'; ctx.beginPath(); ctx.arc(b.x, b.y, R * 0.8, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#dcd8c0'; ctx.beginPath(); ctx.arc(b.x - R * 0.25, b.y - R * 0.15, R * 0.18, 0, Math.PI * 2); ctx.arc(b.x + R * 0.22, b.y + R * 0.25, R * 0.13, 0, Math.PI * 2); ctx.fill(); }
    ctx.globalAlpha = 1;
  }
  const drift = worldClock() * 0.0025; ctx.fillStyle = mixHex(mixHex('#ffffff', RV.hazeHex, 0.25), RV.sky, 0.72 * RV.dark); ctx.globalAlpha = 0.85; ctx.beginPath();   // felhők
  for (let i = 0; i < 13; i++) {
    const p = rvSkyPt(i / 13 * Math.PI * 2 + rand01(i, 5, 714) * 0.3 + drift % (Math.PI * 2), 0.1 + 0.32 * rand01(i, 6, 715)); if (!p || p.x < -200 || p.x > W + 200) continue;
    const s = RV.f * (0.035 + 0.035 * rand01(i, 7, 716));
    for (const [ox, oy, r] of [[-1.5, 0.15, 0.75], [-0.5, -0.25, 1], [0.6, -0.1, 0.9], [1.6, 0.2, 0.65]]) { ctx.moveTo(p.x + ox * s + r * s * 1.25, p.y + oy * s); ctx.ellipse(p.x + ox * s, p.y + oy * s, r * s * 1.25, r * s * 0.62, 0, 0, Math.PI * 2); }
  }
  ctx.fill(); ctx.globalAlpha = 1;
}

// ---- a talaj ----
const rvLand = { x: NaN, y: NaN, far: 0, terrain: null, roads: null, peaks: null };   // a tágabb táj: csak ha a kamera 250 px-t mozdult, akkor kérdezzük újra
function rvLandQuery() {
  if (rvLand.far !== RV.far || !(Math.hypot(RV.x - rvLand.x, RV.y - rvLand.y) < 250)) {   // (átméretezéskor a látótáv is változik)
    rvLand.far = RV.far; rvLand.x = RV.x; rvLand.y = RV.y; rvLand.terrain = World.terrainIn(RV.x, RV.y, RV.far + 600); rvLand.roads = World.roadsNear(RV.x, RV.y, RV.far + 300);
    rvLand.peaks = World.terrainIn(RV.x, RV.y, RIDE_PEAK_FAR).peaks; rvLand.zebras = World.zebrasIn(RV.x, RV.y, 1500);
  }
  return rvLand;
}
function rvDisc(x, y, r, n = 28) { const q = []; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; q.push(x + Math.cos(a) * r, y + Math.sin(a) * r, 0); } return q; }
const rvRect = (x0, y0, x1, y1, z = 0) => [x0, y0, z, x1, y0, z, x1, y1, z, x0, y1, z];
// egy vonal-pálya kamera körüli összefüggő szakaszai: [[{x,y,nx,ny}, …], …]; távolabb ritkítva
function rvRuns(line, R) {
  const P = line.path, runs = []; let cur = null;
  for (let i = 0; i < P.length; i++) {
    const p = P[i], d = Math.abs(p.x - RV.x) + Math.abs(p.y - RV.y); if (d > R * 1.4 || Math.hypot(p.x - RV.x, p.y - RV.y) > R) { cur = null; continue; }
    if (d > 900 && i % 3 && cur && cur.length > 1) continue;
    const a = P[i ? i - 1 : Math.max(0, P.length - 2)], b = P[i < P.length - 1 ? i + 1 : 1], l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    if (!cur) runs.push(cur = []); cur.push({ x: p.x, y: p.y, nx: -(b.y - a.y) / l, ny: (b.x - a.x) / l });
  }
  return runs.filter((r) => r.length > 1);
}
function rvStrip(run, o0, o1) { const q = []; for (const p of run) q.push(p.x + p.nx * o0, p.y + p.ny * o0, 0); for (let i = run.length - 1; i >= 0; i--) { const p = run[i]; q.push(p.x + p.nx * o1, p.y + p.ny * o1, 0); } return q; }
function rvStrips(runs, o0, o1, col) { ctx.fillStyle = col; ctx.beginPath(); for (const r of runs) rvPath(rvStrip(r, o0, o1)); ctx.fill(); }
// p0→p1 menti ismétlődő téglalapok (talpfa, felezővonal): `fn(x, y, ux, uy)` minden `step` px-en, csak a kamera közelében
function rvAlong(run, step, R, fn) {
  let s = 0;
  for (let i = 1; i < run.length; i++) {
    const a = run[i - 1], b = run[i], l = Math.hypot(b.x - a.x, b.y - a.y); if (!(l > 0)) continue; const ux = (b.x - a.x) / l, uy = (b.y - a.y) / l;
    if (rvDist((a.x + b.x) / 2, (a.y + b.y) / 2) < R + l / 2) for (let q = (step - s % step) % step; q < l; q += step) { const x = a.x + ux * q, y = a.y + uy * q; if ((x - RV.x) * RV.c + (y - RV.y) * RV.s > -30) fn(x, y, ux, uy); }
    s += l;
  }
}
const rvBar = (x, y, ux, uy, hl, hw) => [x - ux * hl + uy * hw, y - uy * hl - ux * hw, 0, x + ux * hl + uy * hw, y + uy * hl - ux * hw, 0, x + ux * hl - uy * hw, y + uy * hl + ux * hw, 0, x - ux * hl - uy * hw, y - uy * hl + ux * hw, 0];   // fektetett csík: hl hosszában, hw keresztben
function rvDrawGround() {
  const Q = rvLandQuery(), T = Q.terrain, sn = RV.snow, D = 420, col = (h, sh = 1) => rvCol(h, sh, D), I = ISLE;   // a távolság páráját a talajon utólag egy színátmenet adja
  ctx.fillStyle = col(SEA_COLOR); ctx.fillRect(0, RV.hy, W, H - RV.hy);
  const ground = mixHex(GROUND_COLOR, SNOW_GROUND, sn), isle = (o, c) => rvFill(rvRect(I.x0 - o, I.y0 - o, I.x1 + o, I.y1 + o), c);
  isle(SHALLOW_W, col(SHALLOW_COLOR)); isle(12, col(FOAM_COLOR)); isle(0, col(mixHex(SAND_COLOR, SNOW_SAND, 0.8 * sn))); isle(-SAND_W, col(ground));
  const cx = Math.floor(RV.x / 240), cy = Math.floor(RV.y / 240);                                                  // halvány foltok a gyepen: a mozgás érzete
  for (const k of [0, 1]) {
    ctx.fillStyle = col(ground, k ? 1.07 : 0.92); ctx.beginPath();
    for (let i = cx - 6; i <= cx + 6; i++) for (let j = cy - 6; j <= cy + 6; j++) { const h = hash32(i * 7 + 3, j * 5 + 1); if ((h & 1) !== k || (h & 6) === 0) continue; const x = (i + 0.2 + ((h >>> 4) & 63) / 100) * 240, y = (j + 0.2 + ((h >>> 11) & 63) / 100) * 240; if (World.inIsland(x, y, 130)) rvPath(rvDisc(x, y, 45 + ((h >>> 18) & 63), 9)); }
    ctx.fill();
  }
  ctx.fillStyle = col(mixHex(WOOD_COLOR, SNOW_WOOD, sn)); ctx.beginPath(); for (const w of T.woods) rvPath(rvDisc(w.x, w.y, w.r)); ctx.fill();
  for (const f of T.fields) {                                                                                      // mezők, közel barázdákkal
    const c = mixHex(FIELD_COLORS[hash32(Math.round(f.x), Math.round(f.y)) % FIELD_COLORS.length], SNOW_FIELD, 0.9 * sn), x0 = f.x - f.w / 2, y0 = f.y - f.h / 2, x1 = f.x + f.w / 2, y1 = f.y + f.h / 2;
    rvFill(rvRect(x0, y0, x1, y1), col(c)); if (rvDist(f.x, f.y) > 1300) continue;
    ctx.strokeStyle = col(c, 0.84); ctx.lineWidth = 1.6; ctx.beginPath();
    if (f.w >= f.h) for (let y = y0 + FIELD_FURROW / 2; y < y1; y += FIELD_FURROW) rvSeg(x0, y, 0, x1, y, 0); else for (let x = x0 + FIELD_FURROW / 2; x < x1; x += FIELD_FURROW) rvSeg(x, y0, 0, x, y1, 0);
    ctx.stroke();
  }
  rvTufts(ground, sn);
  if (T.lakes.length) { for (const [o, c] of [[SHORE_W, SHORE_COLOR], [0, WATER_COLOR]]) { ctx.fillStyle = col(c); ctx.beginPath(); for (const l of T.lakes) rvPath(rvDisc(l.x, l.y, l.r + o)); ctx.fill(); } rvGlints(T.lakes); }
  const b = beachNear(RV.x, RV.y, RV.far); if (b) {                                                 // strand: homok és móló
    rvFill(rvRect(b.sand.x0, b.sand.y0, b.sand.x1, b.sand.y1), col(mixHex(SAND_BEACH, SNOW_SAND, 0.8 * sn))); for (const q of b.isles) rvFill(rvDisc(q.x, q.y, q.r), col(SAND_BEACH)); rvFill(rvRect(b.pier.x0, b.pier.y - b.pier.w / 2, b.pier.x1, b.pier.y + b.pier.w / 2, 4), col('#9a6a3c'));
  }
  rvRoads(Q.roads, col);
  for (const t of World.turnsIn(RV.x, RV.y, 1800)) { rvFill(rvDisc(t.x, t.y, t.r), col(STREET_COLOR)); if (t.rho > 44) { rvFill(rvDisc(t.x, t.y, t.rho - 36), col('#d8d4c8')); rvFill(rvDisc(t.x, t.y, t.rho - 40), col(mixHex('#7fb865', SNOW_GROUND, sn))); } }   // fordulók (ADR-0054)
  rideRounds(col, sn);
  ctx.fillStyle = col('#ffffff', 0.96); ctx.beginPath();                                                           // zebrák
  for (const z of Q.zebras) { const tx = Math.cos(z.a), ty = Math.sin(z.a), n = Math.max(3, Math.round(z.w / 18)), st = z.w / n; if (rvDist(z.x, z.y) < 1500) for (let i = 0; i < n; i++) { const c = -z.w / 2 + st * (i + 0.5); rvPath(rvBar(z.x - ty * c, z.y + tx * c, tx, ty, z.l / 2, st * 0.28)); } }
  ctx.fill();
  for (const L of transitLines()) if (L.kind === 'bus') {                                                          // buszsáv: külön piros út az országút mellett, szegéllyel és nyilakkal
    const runs = rvRuns(L, 2000), hw = World.TRANSIT.LANE_HW; if (!runs.length) continue;
    rvStrips(runs, -hw - 4, hw + 4, col('#8d8a84')); rvStrips(runs, -hw, hw, col('#b9493c')); for (const o of [-hw + 4, hw - 4]) rvStrips(runs, o - 1.2, o + 1.2, col('#ffffff', 0.95));
    ctx.fillStyle = col('#ffffff', 0.9); ctx.beginPath(); for (const r of runs) rvAlong(r, 240, 900, (x, y, ux, uy) => rvPath([x + ux * 22, y + uy * 22, 0, x - ux * 12 - uy * 9, y - uy * 12 + ux * 9, 0, x - ux * 12 + uy * 9, y - uy * 12 - ux * 9, 0])); ctx.fill();
  }
  for (const L of transitLines()) if (L.kind === 'vonat') {                                                        // sín: kavicságy, talpfák, két sínszál
    const runs = rvRuns(L, 2600); if (!runs.length) continue;
    rvStrips(runs, -34, 34, col('#8f897e')); rvStrips(runs, -27, 27, col('#aca698'));
    ctx.fillStyle = col('#5e4a38'); ctx.beginPath(); for (const r of runs) rvAlong(r, 20, 800, (x, y, ux, uy) => rvPath(rvBar(x, y, ux, uy, 4, 21))); ctx.fill();
    for (const g of World.gatesIn(RV.x, RV.y, 1500)) if (g.kind === 'vonat') {                                      // az átkelő burkolata és a megállóvonalak
      const sn3 = Math.max(0.35, Math.abs(Math.sin(g.a - g.ta))), h = (38 + g.w / 2 * Math.abs(Math.cos(g.a - g.ta))) / sn3; rvFill(rvGateQuad(g, -h, h, -g.w / 2, g.w / 2), col(g.road ? '#6f7278' : '#b9493c'));
      if (g.road) for (const m of g.arms) { const l = -m.dir * (g.stop + 5); rvFill(rvGateQuad(g, l - 3, l + 3, m.dir > 0 ? 4 : -g.w / 2 + 4, m.dir > 0 ? g.w / 2 - 4 : -4), col('#f4f4f0')); }
    }
    for (const o of [-10.5, 10.5]) { rvStrips(runs, o - 2.2, o + 2.2, col('#6d7078')); rvStrips(runs, o - 1.1, o + 1.1, col('#dfe3e8')); }
  }
  const hz = `rgba(${RV.haze.join()},`, y0 = RV.hy, st = [[0, hz + '0.93)']], yMax = H, at = (d) => RV.f * RV.eye / d;   // a talaj párája: y ↔ távolság pontosan megfelel egymásnak
  for (const d of [RV.far, 2000, 1400, 1000, 700, 500]) { const u = at(d) / (yMax - y0); if (u < 1) st.push([u, hz + rvHazeK(d).toFixed(3) + ')']); }
  ctx.fillStyle = rvGrad(0, y0, 0, yMax, st, 'rgba(0,0,0,0)'); ctx.fillRect(0, y0, W, H - y0);
  if (RV.dark > 0.1) {                                                                                             // a fényszóró fénye a talajon (csak előre)
    const a = RV.a - rideView.yaw, c = Math.cos(a), sn2 = Math.sin(a), px = RV.x + c * 330, py = RV.y + sn2 * 330; ctx.fillStyle = `rgba(255,240,190,${(0.034 * RV.dark).toFixed(3)})`;
    for (let k = 1; k > 0.15; k -= 0.08) { const q = []; for (let i = 0; i < 36; i++) { const u = i / 18 * Math.PI, X = Math.cos(u) * 320 * k, Y = Math.sin(u) * 150 * k; q.push(px + X * c - Y * sn2, py + X * sn2 + Y * c, 0); } ctx.beginPath(); if (rvPath(q)) ctx.fill(); }   // egyre kisebb ellipszisek: lágy szélű fényfolt
  }
}
function rvRoads(roads, col) {                           // az utak sávja (roadOutline: bal / jobb szél pontpárok), széle, a széleseken felezővonal
  const strip = (o) => { const e = o.e, q = []; for (let i = 0; i < o.n; i++) q.push(e[i * 4], e[i * 4 + 1], 0); for (let i = o.n - 1; i >= 0; i--) q.push(e[i * 4 + 2], e[i * 4 + 3], 0); return q; };
  const near = roads.filter((r) => r.pts.length > 1).map((r) => ({ r, q: strip(roadOutline(r)) }));
  ctx.strokeStyle = col(ROAD_EDGE); ctx.lineWidth = 3;
  for (const kind of ['ut', 'utca']) { ctx.fillStyle = col(kind === 'ut' ? ROAD_COLOR : STREET_COLOR); ctx.beginPath(); for (const e of near) if (e.r.kind === kind) rvPath(e.q); if (kind === 'ut') ctx.stroke(); ctx.fill(); }
  ctx.fillStyle = col(ROAD_LINE); ctx.beginPath();
  for (const { r } of near) if (r.w >= ROAD_LINE_MIN_W) rvAlong(r.pts, 52, 1100, (x, y, ux, uy) => rvPath(rvBar(x, y, ux, uy, 14, 1.8)));
  ctx.fill();
}
function rvTufts(ground, sn) {                           // fűcsomók és virágok a közelben (rögzített világ-rácson, a hash-ből)
  const S = 64, R = 620, id = World.seasonInfo(cycleClock()).id, flowers = id < 2 ? ['#ffffff', '#ffd84a', '#ff8fc0'] : id === 2 ? ['#d98a2b', '#c2402c', '#ecc455'] : [], spots = [[], [], []];
  ctx.strokeStyle = rvCol(mixHex(ground, sn > 0.5 ? '#9fb0a0' : '#2f5f2a', 0.5), 1, 200); ctx.lineWidth = 1.5; ctx.beginPath();
  for (let i = Math.floor((RV.x - R) / S); i <= (RV.x + R) / S; i++) for (let j = Math.floor((RV.y - R) / S); j <= (RV.y + R) / S; j++) {
    const h = hash32(i * 3 + 11, j * 9 + 5), x = (i + ((h >>> 3) & 63) / 64) * S, y = (j + ((h >>> 10) & 63) / 64) * S, p = rvPt(x, y, 0); if (!p || p.d > R || p.d < 24 || p.x < -20 || p.x > W + 20 || !World.inIsland(x, y, 60)) continue;
    const t = 7 * p.k * (0.7 + ((h >>> 17) & 7) / 10); for (const o of [-0.5, 0, 0.5]) { ctx.moveTo(p.x + o * t * 0.6, p.y); ctx.lineTo(p.x + o * t * 1.4, p.y - t); }
    if (flowers.length && (h >>> 21) % 3 === 0) spots[(h >>> 24) % 3].push(p.x + t, p.y - t * 0.8, Math.max(0.8, 1.7 * p.k));
  }
  ctx.stroke();
  flowers.forEach((c, i) => { ctx.fillStyle = rvCol(c, 1, 200); ctx.beginPath(); const s = spots[i]; for (let q = 0; q < s.length; q += 3) { ctx.moveTo(s[q] + s[q + 2], s[q + 1]); ctx.arc(s[q], s[q + 1], s[q + 2], 0, Math.PI * 2); } ctx.fill(); });
}
function rvGlints(lakes) {                               // csillogás a tó vizén
  ctx.fillStyle = rvCol('#a9d4ee', 1, 420); ctx.beginPath();
  lakes.forEach((l, q) => { for (let i = 0; i < 16; i++) { const a = rand01(i, q, 720) * 6.283, r = l.r * 0.9 * Math.sqrt(rand01(i, q, 721)); const p = rvPt(l.x + Math.cos(a) * r, l.y + Math.sin(a) * r, 0); if (!p || p.x < -50 || p.x > W + 50) continue; const w = (14 + 6 * Math.sin(worldClock() * 1.5 + i)) * p.k; ctx.rect(p.x - w, p.y, 2 * w, Math.max(0.8, 1.6 * p.k * RV.eye / p.d)); } });
  ctx.fill();
}

// ---- álló dolgok: építőkockák ----
// csonka gúla (doboz) az (x, y) pont körül `a` irányba forgatva; B / T = [x0, x1, y0, y1, z] az alja és a teteje jármű-lokálisan (x = előre, y = jobbra).
// Csak a kamera felé néző lapok. o: { top, front, back: lapszínek, line: körvonal, band: csík a falon (nincs teteje), win: { f, b, s: [db, u-margó, v0, v1] }, glass, glow }
function rvFrus(x, y, a, B, T, col, d, o = RV_NONE) {
  const c = Math.cos(a), s = Math.sin(a), X = [B[0], B[1], B[1], B[0], T[0], T[1], T[1], T[0]], Y = [B[2], B[2], B[3], B[3], T[2], T[2], T[3], T[3]], P = [];
  for (let i = 0; i < 8; i++) P.push(x + X[i] * c - Y[i] * s, y + X[i] * s + Y[i] * c, i < 4 ? B[4] : T[4]);
  const mx = (P[0] + P[6] + P[12] + P[18]) / 4, my = (P[1] + P[7] + P[13] + P[19]) / 4, mz = (B[4] + T[4]) / 2, line = o.line ? rvCol(o.line, 1, d) : null;
  for (const [n, i, j, k, l] of RV_FACES) { if (o.band && n === 't') continue;              // n: 'f' eleje, 'b' hátulja, 's' oldala, 't' teteje
    const ax = P[i * 3], ay = P[i * 3 + 1], az = P[i * 3 + 2], ux = P[j * 3] - ax, uy = P[j * 3 + 1] - ay, uz = P[j * 3 + 2] - az, vx = P[l * 3] - ax, vy = P[l * 3 + 1] - ay, vz = P[l * 3 + 2] - az;
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; if (nx * (ax - mx) + ny * (ay - my) + nz * (az - mz) < 0) { nx = -nx; ny = -ny; nz = -nz; }
    if (nx * (RV.x - ax) + ny * (RV.y - ay) + nz * (RV.eye - az) <= 0) continue;
    const nl = Math.hypot(nx, ny, nz) || 1, sh = 0.84 + 0.1 * nx / nl + 0.14 * ny / nl + 0.2 * nz / nl, base = n === 't' ? o.top || col : n === 'f' ? o.front || col : n === 'b' ? o.back || col : col;
    rvFill([ax, ay, az, P[j * 3], P[j * 3 + 1], P[j * 3 + 2], P[k * 3], P[k * 3 + 1], P[k * 3 + 2], P[l * 3], P[l * 3 + 1], P[l * 3 + 2]], rvCol(base, sh, d, o.glow), line, 1);
    const w = o.win && o.win[n]; if (!w || d > 1500) continue;
    const at = (u, v) => { for (let q = 0; q < 3; q++) { const lo = P[i * 3 + q] + (P[j * 3 + q] - P[i * 3 + q]) * u, hi = P[l * 3 + q] + (P[k * 3 + q] - P[l * 3 + q]) * u; rvQ.push(lo + (hi - lo) * v); } }, m = w[1], st = (1 - 2 * m) / w[0], g = w[0] > 1 ? Math.min(0.02, st * 0.12) : 0;
    ctx.fillStyle = rvCol(o.glass || '#bfe0f4', o.lit ? 1 : sh, d, !!o.lit); ctx.beginPath();
    for (let q = 0; q < w[0]; q++) { rvQ.length = 0; const u0 = m + q * st + g, u1 = m + (q + 1) * st - g; at(u0, w[2]); at(u1, w[2]); at(u1, w[3]); at(u0, w[3]); rvPath(rvQ); }
    ctx.fill();
  }
}
const RV_NONE = {}, RV_BAND = { band: true }, rvQ = [], RV_FACES = [['b', 3, 0, 4, 7], ['s', 0, 1, 5, 4], ['s', 2, 3, 7, 6], ['f', 1, 2, 6, 5], ['t', 4, 5, 6, 7]];
const rvBox = (x, y, a, x0, x1, y0, y1, z0, z1, col, d, o) => rvFrus(x, y, a, [x0, x1, y0, y1, z0], [x0, x1, y0, y1, z1], col, d, o);
function rvBoxes(x, y, a, list, d) {                     // több doboz ([x0, x1, y0, y1, z0, z1, szín, o]) hátulról előre
  const c = Math.cos(a), s = Math.sin(a), lx = (RV.x - x) * c + (RV.y - y) * s, ly = (RV.y - y) * c - (RV.x - x) * s;
  const gap = (b) => Math.hypot(lx - (b[0] + b[1]) / 2, ly - (b[2] + b[3]) / 2, RV.eye - (b[4] + b[5]) / 2);
  for (const b of list.slice().sort((p, q) => gap(q) - gap(p))) rvBox(x, y, a, b[0], b[1], b[2], b[3], b[4], b[5], b[6], d, b[7]);
}
// a kamera felé forduló „tábla”: a talpponthoz tolt, világ-méretre nagyított vászon (1 egység = 1 világ-px, y fölfelé negatív)
function rvSprite(x, y, z, fn, minK = 0) {
  const p = rvPt(x, y, z); if (!p || p.d < 14 || p.k < minK || p.x < -160 * p.k || p.x > W + 160 * p.k) return;
  ctx.save(); ctx.translate(p.x, p.y); ctx.scale(p.k, p.k); fn(p); ctx.restore();
}
function rvGlow(x, y, z, r, rgb, al) {                   // lágy fényfolt (egymásra rajzolt körök)
  const p = rvPt(x, y, z); if (!p || !(al > 0)) return;
  for (const [k, q] of [[1, 0.1], [0.82, 0.12], [0.65, 0.14], [0.5, 0.16], [0.35, 0.2], [0.2, 0.4]]) { ctx.fillStyle = `rgba(${rgb},${(al * q).toFixed(3)})`; ctx.beginPath(); ctx.arc(p.x, p.y, Math.min(400, r * k * p.k), 0, Math.PI * 2); ctx.fill(); }
}
const rvCircle = (x, y, r) => { ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, Math.PI * 2); };
function rvLabel(txt, y, size, bg, fg, edge) {           // felirat-tábla rvSprite-on belül, a (0, y) pont fölé
  ctx.font = `bold ${size}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; const w = ctx.measureText(txt).width + size, h = size * 1.6;
  ctx.fillStyle = bg; ctx.fillRect(-w / 2, y - h, w, h); if (edge) { ctx.strokeStyle = edge; ctx.lineWidth = size * 0.12; ctx.strokeRect(-w / 2, y - h, w, h); }
  ctx.fillStyle = fg; ctx.fillText(txt, 0, y - h / 2 + size * 0.05); ctx.textBaseline = 'alphabetic';
}

// ---- ház ----
function rvHouse(e, d) {
  const h = e.h, x0 = h.x - h.w / 2, x1 = h.x + h.w / 2, y0 = h.y - h.h / 2, y1 = h.y + h.h / 2, z = h.height, feats = World.houseFeatures(h.type), rim = feats.some((f) => f.kind === 'tetoperem') ? 6 : 0;
  const lit = RV.dark > 0.25 && houseLit(h), near = d < 900, edge = near ? rvCol(OUTLINE, 1, d + 300) : null, lw = Math.max(0.6, Math.min(2, 260 / Math.max(60, d)));
  const sides = []; if (RV.y < y0) sides.push(['ny', 0.8, 1]); if (RV.x > x1) sides.push(['px', 0.86, 0]); if (RV.x < x0) sides.push(['nx', 0.8, 0]); if (RV.y > y1) sides.push(['py', 1, 1]);   // csak a kamera felőli falak
  for (const f of feats.slice().sort((p, q) => rvDist(h.x + q.fx * h.w / 2, h.y + q.fy * h.h / 2) - rvDist(h.x + p.fx * h.w / 2, h.y + p.fy * h.h / 2))) rvRoofFeature(h, f, d);   // a falak előtt: a felépítmény alját a fal teteje takarja
  const pt = (side, u, zz, o = 0) => { if (side === 'py') rvQ.push(u, y1 + o, zz); else if (side === 'ny') rvQ.push(u, y0 - o, zz); else if (side === 'px') rvQ.push(x1 + o, u, zz); else rvQ.push(x0 - o, u, zz); };
  const quad = (side, u0, u1, a, b, o) => { rvQ.length = 0; pt(side, u0, a, o); pt(side, u1, a, o); pt(side, u1, b, o); pt(side, u0, b, o); return rvPath(rvQ); };
  const wall = (side, u0, u1, a, b, c) => { ctx.fillStyle = c; ctx.beginPath(); if (quad(side, u0, u1, a, b)) ctx.fill(); };
  const chim = h.type === 'lakohaz' ? () => { const cx = h.x + h.w * 0.25, cy = h.y - h.h * 0.25; rvBox(cx, cy, 0, -6, 6, -6, 6, z, z + 34, '#8a4a38', d); rvSmoke(cx, cy, z + 38, h.seed, d); } : null;
  if (chim && RV.y > h.y) chim();                        // a gerinc túloldalán álló kéményt a tető takarja
  if (h.roofType !== 'lapos' && RV.eye < z + 26) rvRoof(h, x0, x1, y0, y1, z, d, edge, lw, true);
  for (const [side, sh, alongX] of sides) {
    const u0 = alongX ? x0 : y0, u1 = alongX ? x1 : y1, mid = (u0 + u1) / 2;
    ctx.beginPath(); if (!quad(side, u0, u1, 0, z + rim)) continue; ctx.fillStyle = rvCol(h.wall, sh, d); ctx.fill(); if (edge) { ctx.strokeStyle = edge; ctx.lineWidth = lw; ctx.stroke(); }
    if (d < 800) wall(side, u0, u1, 0, 5, rvCol(h.wall, sh * 0.62, d)); if (rim || h.roofType === 'lapos') wall(side, u0, u1, z + rim - 4, z + rim, rvCol(h.roof, sh, d));   // lábazat, párkány
    if (h.roofType === 'nyereg' && !alongX) { rvQ.length = 0; pt(side, y0, z); pt(side, y1, z); pt(side, h.y, z + 22); ctx.beginPath(); if (rvPath(rvQ)) { ctx.fillStyle = rvCol(h.wall, sh * 0.96, d); ctx.fill(); } }   // oromfal
    if (d < 1900) {
      const slots = windowSlots(h, alongX ? 'py' : 'px'); // a hátsó és a bal fal ablakai a szemközti falét tükrözik
      if (slots.length) {
        if (near) { ctx.fillStyle = rvCol('#f3ead6', sh, d); ctx.beginPath(); for (const s of slots) quad(side, s.u0 - 1.6, s.u1 + 1.6, s.z0 - 2.4, s.z1 + 1.6); ctx.fill(); }
        if (near && h.type === 'lakohaz') { ctx.fillStyle = rvCol(['#3f6e57', '#6b4a8a', '#a8403a', '#31566e'][(h.seed >>> 5) & 3], sh, d); ctx.beginPath(); for (const s of slots) { quad(side, s.u0 - 6.5, s.u0 - 1.6, s.z0, s.z1); quad(side, s.u1 + 1.6, s.u1 + 6.5, s.z0, s.z1); } ctx.fill(); }
        ctx.fillStyle = lit ? rvCol('#ffd98a', 1, d, true) : rvCol(WALL_GLASS[h.type] || GLASS, sh, d); ctx.beginPath(); for (const s of slots) quad(side, s.u0, s.u1, s.z0, s.z1); ctx.fill();
        if (d < 700) { ctx.fillStyle = rvCol('#f3ead6', sh, d); ctx.beginPath(); for (const s of slots) { const um = (s.u0 + s.u1) / 2, zm = (s.z0 + s.z1) / 2; quad(side, um - 0.6, um + 0.6, s.z0, s.z1); if (s.z1 - s.z0 > 13) quad(side, s.u0, s.u1, zm - 0.6, zm + 0.6); } ctx.fill(); }
      }
    }
    if (side === 'py') {                                 // az ajtó felőli fal: ajtó, gyárkapu, napellenző
      const Z = Math.min(DOOR_H, z - 4), w2 = DOOR_W / 2, G = gateSlot(h);
      wall(side, mid - w2, mid + w2, 0, Z, rvCol('#e8d9a0', 1, d)); wall(side, mid - w2 + 2.5, mid + w2 - 2.5, 0, Z - 2.5, rvCol('#5a3a22', 1, d));
      if (near) { wall(side, mid - 5.5, mid + 5.5, Z * 0.58, Z - 6, lit ? rvCol('#ffd98a', 1, d, true) : rvCol(GLASS, 0.9, d)); wall(side, mid + 5, mid + 7, Z * 0.4, Z * 0.4 + 3, rvCol('#f0c850', 1, d)); }
      if (G) { wall(side, G.u0, G.u1, 0, G.z1, rvCol('#6f767d', 1, d)); if (near) { ctx.strokeStyle = rvCol('#4a5056', 1, d); ctx.lineWidth = 1; ctx.beginPath(); for (let q = 6; q < G.z1; q += 6) rvSeg(G.u0, y1, q, G.u1, y1, q); ctx.stroke(); } }
      if (rim || h.type === 'etterem') { const n = Math.max(2, Math.floor((h.w - 8) / 13)), sw = (h.w - 8) / n, zt = Math.min(z - 10, 58); for (const k of [0, 1]) { ctx.fillStyle = rvCol(k ? '#f4efe0' : UMBRELLA_COLORS[h.seed & 3], 1, d); ctx.beginPath(); for (let i = k; i < n; i += 2) { const a = x0 + 4 + i * sw; rvPath([a, y1, zt, a + sw, y1, zt, a + sw, y1 + 15, zt - 10, a, y1 + 15, zt - 10]); } ctx.fill(); } }
      if (h.type === 'lakohaz' && near) rvFence(h, y1 + 30, d);
    }
  }
  if (h.roofType === 'lapos') { if (RV.eye > z + rim) rvFill(rvRect(x0, y0, x1, y1, z + rim), rvCol(mixHex(h.roof, SNOW_GROUND, RV.snow * 0.85), 1.05, d), edge, lw); }
  else rvRoof(h, x0, x1, y0, y1, z, d, edge, lw, false);
  if (chim && RV.y <= h.y) chim();
  const sign = houseSign(h.type, h.seed); if (sign && d < 2000) rvSprite(h.x, h.y + (RV.y > h.y ? h.h / 2 : -h.h / 2), z + rim + 3, () => {   // cégtábla a tető szélén, mindig a kamera felé
    ctx.font = 'bold 17px sans-serif'; const tw = ctx.measureText(sign.label.toUpperCase()).width, bw = tw + 46, bh = 27;
    ctx.fillStyle = rvCol('#4a4038', 1, d); ctx.fillRect(-bw / 2 + 8, -4, 3, 5); ctx.fillRect(bw / 2 - 11, -4, 3, 5);
    ctx.globalAlpha = Math.min(1, 1.25 - rvHazeK(d)); ctx.fillStyle = '#1d1a17'; ctx.fillRect(-bw / 2, -4 - bh, bw, bh); ctx.strokeStyle = sign.color; ctx.lineWidth = 2.5; ctx.strokeRect(-bw / 2, -4 - bh, bw, bh);
    drawHouseIcon(-bw / 2 + 17, -4 - bh / 2, 9, sign.icon); ctx.fillStyle = '#ffffff'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(sign.label.toUpperCase(), -bw / 2 + 32, -3.5 - bh / 2); ctx.textBaseline = 'alphabetic';
  }, 0.17);
}
function rvRoof(h, x0, x1, y0, y1, z, d, edge, lw, back) {   // nyereg- / sátortető eresszel; back: csak a túlsó lapok (a falak előtt), különben a kamera felőliek
  const E = 6, pk = z + (h.roofType === 'nyereg' ? 22 : 26), dz = z - 2, roof = mixHex(h.roof, SNOW_GROUND, 0.88 * RV.snow), sat = h.roofType !== 'nyereg', X0 = x0 - E, X1 = x1 + E, Y0 = y0 - E, Y1 = y1 + E, cx = h.x, cy = h.y;
  const see = (off, half) => off * (pk - dz) + (RV.eye - pk) * half > 0;    // a tetősík kamera felőli oldalán vagyunk-e (off: a kamera távolsága a gerinctől a lap felé)
  const L = sat ? [[[X0, Y0, dz, X1, Y0, dz, cx, cy, pk], see(cy - RV.y, cy - Y0), 0.8], [[X0, Y0, dz, X0, Y1, dz, cx, cy, pk], see(cx - RV.x, cx - X0), 0.85], [[X1, Y0, dz, X1, Y1, dz, cx, cy, pk], see(RV.x - cx, X1 - cx), 0.92], [[X0, Y1, dz, X1, Y1, dz, cx, cy, pk], see(RV.y - cy, Y1 - cy), 1.05]]
    : [[[X0, Y0, dz, X1, Y0, dz, X1, cy, pk, X0, cy, pk], see(cy - RV.y, cy - Y0), 0.82], [[X0, Y1, dz, X1, Y1, dz, X1, cy, pk, X0, cy, pk], see(RV.y - cy, Y1 - cy), 1.05]];
  for (const [q, vis, sh] of L) if (vis !== back) {
    rvFill(q, rvCol(roof, vis ? sh : 0.55, d), vis ? edge : null, lw);
    if (vis && !sat && d < 600) { ctx.strokeStyle = rvCol(roof, sh * 0.82, d); ctx.lineWidth = 1; ctx.beginPath(); for (let k = 1; k < 4; k++) rvSeg(X0, q[1] + (cy - q[1]) * k / 4, dz + (pk - dz) * k / 4, X1, q[1] + (cy - q[1]) * k / 4, dz + (pk - dz) * k / 4); ctx.stroke(); }
  }
}
function rvFence(h, y, d) {                              // léckerítés az ajtó előtt, kapunyílással
  const x0 = h.x - h.w / 2 + 6, x1 = h.x + h.w / 2 - 6; ctx.strokeStyle = rvCol('#e6cda0', 1, d); ctx.lineWidth = Math.max(1, Math.min(4, 420 / Math.max(80, d))); ctx.beginPath();
  for (const [a, b] of [[x0, h.x - 16], [h.x + 16, x1]]) { rvSeg(a, y, 10, b, y, 10); rvSeg(a, y, 5, b, y, 5); for (let x = a; x <= b; x += 9) rvSeg(x, y, 0, x, y, 13); }
  ctx.stroke();
}
function rvSmoke(x, y, z, seed, d) { if (d > 1300) return; const t = worldClock() * 0.25 + (seed % 97) / 97; rvSprite(x, y, z, () => { for (let k = 0; k < 4; k++) { const u = (t + k / 4) % 1; ctx.globalAlpha = 0.55 * (1 - u); ctx.fillStyle = rvCol('#e4e6ea', 1, d); ctx.beginPath(); ctx.arc(u * 16 + Math.sin(u * 7 + k) * 3, -u * 44, 4 + u * 9, 0, Math.PI * 2); ctx.fill(); } }); }
function rvRoofFeature(h, f, d) {                        // a World.houseFeatures táblából, egyszerűsítve
  const x = h.x + f.fx * h.w / 2, y = h.y + f.fy * h.h / 2, z = h.height, r = f.r;
  if (f.kind === 'kemeny') { rvBox(x, y, 0, -r, r, -r, r, z, z + f.top, '#a0523d', d); rvBox(x, y, 0, -r - 1.5, r + 1.5, -r - 1.5, r + 1.5, z + f.top, z + f.top + 4, '#7d3f30', d); rvSmoke(x, y, z + f.top + 8, h.seed, d); }
  else if (f.kind === 'fureszfog') { const hw = h.w * 0.4, st = h.h * 0.6 / 3, L = [0, 1, 2].map((i) => y - h.h * 0.3 + (i + 0.5) * st); if (RV.y < y) L.reverse(); for (const q of L) rvFrus(x, q, 0, [-hw, hw, -st / 2, st / 2, z], [-hw, hw, -st / 2, -st / 2 + 2, z + 20], '#8fb0c0', d); }
  else if (f.kind === 'torony') { const s = r * 0.9, zb = z + f.top * 0.62; rvBox(x, y, 0, -s, s, -s, s, z, zb, h.wall, d); rvFrus(x, y, 0, [-r - 2, r + 2, -r - 2, r + 2, zb], [-0.5, 0.5, -0.5, 0.5, z + f.top - 4], h.roof, d); rvSprite(x, y, z + f.top * 0.4, () => { ctx.fillStyle = rvCol('#f4efe0', 1, d); ctx.strokeStyle = rvCol('#2b2b2b', 1, d); ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(0, 0, 6.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.moveTo(0, -4.5); ctx.lineTo(0, 0); ctx.lineTo(3, 1.5); ctx.stroke(); }, 0.2); }
  else if (f.kind === 'antenna') { const p = rvPt(x, y, z), q = rvPt(x, y, z + f.top); if (p && q) { ctx.strokeStyle = rvCol('#4a4e55', 1, d); ctx.lineWidth = Math.max(0.8, 2 * p.k); ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke(); ctx.fillStyle = rvCol('#ff4040', 1, d, true); ctx.beginPath(); ctx.arc(q.x, q.y, Math.max(1, 3 * q.k), 0, Math.PI * 2); ctx.fill(); } }
  else if (f.kind === 'tetodoboz') rvBox(x, y, 0, -r, r, -r, r, z, z + f.top + 6, h.wall, d);
  else if (f.kind === 'terasz') for (const k of [-1, 0, 1]) rvSprite(x + k * r * 0.9, y, z, () => { ctx.fillStyle = rvCol('#6b5a45', 1, d); ctx.fillRect(-0.8, -24, 1.6, 24); ctx.fillStyle = rvCol(UMBRELLA_COLORS[(h.seed >>> (k * 3 + 3)) & 3], 1, d); ctx.beginPath(); ctx.moveTo(-12, -20); ctx.quadraticCurveTo(0, -36, 12, -20); ctx.closePath(); ctx.fill(); });
  else if (f.kind === 'silo') rvSprite(x, y, 0, () => { const t = z + f.top + 8; ctx.fillStyle = rvCol('#c9ced3', 1, d); ctx.fillRect(-r - 3, -t, 2 * r + 6, t); ctx.fillStyle = rvCol('#a9aeb4', 1, d); ctx.fillRect(r * 0.4, -t, r * 0.6 + 3, t); ctx.fillStyle = rvCol('#c0453a', 1, d); ctx.beginPath(); ctx.arc(0, -t, r + 3, Math.PI, 0); ctx.closePath(); ctx.fill(); });
}

// ---- növény, hegy ----
function rvTree(e, d) {
  const T = treeTint(e.seed, cycleClock()), k = e.big ? 1.25 : 1, s = treeSway(e.seed, cycleClock(), worldClock()), lean = ((e.seed >>> 4) & 7) / 7 - 0.5;
  rvSprite(e.wx, e.wy, 0, () => {
    ctx.fillStyle = 'rgba(0,0,0,0.13)'; ctx.beginPath(); ctx.ellipse(0, 0, 24 * k, 24 * k * Math.min(0.3, RV.eye / d), 0, 0, Math.PI * 2); ctx.fill();
    ctx.scale(k, k); ctx.fillStyle = rvCol(BARK, 1, d); ctx.beginPath(); ctx.moveTo(-5, 1); ctx.lineTo(-3, -34); ctx.lineTo(3, -34); ctx.lineTo(5, 1); ctx.closePath(); ctx.fill();
    if (T.density < 0.9) { ctx.strokeStyle = rvCol(BARK, 1, d); ctx.lineWidth = 2.6; ctx.lineCap = 'round'; ctx.beginPath(); for (const [ax, ay, bx, by] of TREE_LIMBS) { ctx.moveTo(ax + s * -ay / 40, ay * 1.15); ctx.lineTo(bx * 1.2 + s * -by / 40, by * 1.25); } ctx.stroke(); ctx.lineCap = 'butt'; }
    const puffs = (list, c, R, sh) => { ctx.fillStyle = rvCol(c, sh, d); ctx.beginPath(); for (const [x, y, r] of list) rvCircle(lean * 5 + s + x * 27, -56 + y * 25, r * R * Math.sqrt(Math.max(0, T.density))); ctx.fill(); };
    if (T.density > 0.02) { puffs(TREE_PUFFS, T.main, 27, 0.8); if (d < 1600) { puffs(TREE_PUFFS.slice(0, 5), T.main, 23, 1); puffs(TREE_LIGHTS, T.hi, 24, 1.03); } }
    if (T.blossom > 0 && d < 1300) { ctx.globalAlpha = T.blossom; ctx.fillStyle = rvCol('#f8a8c8', 1, d); ctx.beginPath(); for (const [x, y] of TREE_BLOSSOMS) rvCircle(x * 27 + s, -56 + y * 25, 3.4); ctx.fill(); ctx.globalAlpha = 1; }
    if (T.snow > 0) { ctx.globalAlpha = T.snow; ctx.fillStyle = rvCol('#f6fafd', 1, d); ctx.beginPath(); for (const [, , x, y] of TREE_LIMBS) { ctx.moveTo(x * 1.2 + 7, y * 1.25 - 2); ctx.ellipse(x * 1.2, y * 1.25 - 2, 7, 3.4, 0, 0, Math.PI * 2); } ctx.moveTo(14, 0); ctx.ellipse(0, 0, 14, 3, 0, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1; }
  });
}
function rvPeak(e, d) {                                  // szögletes kúp lapokból; a magasakon (télen mindegyiken) hósapka
  const N = 11, R = [], cap = e.h >= SNOW_MIN_H || RV.snow > 0.5 ? 0.3 : 0, sd = hash32(Math.round(e.wx), Math.round(e.wy)), rock = mixHex(ROCK_LIGHT, SNOW_GROUND, RV.snow * 0.35);
  for (let i = 0; i < N; i++) { const a = i / N * Math.PI * 2, r = e.r * (0.92 + ((sd >>> i) & 3) * 0.04); R.push([e.wx + Math.cos(a) * r, e.wy + Math.sin(a) * r, a]); }
  const ox = e.wx + e.r * 0.08, oy = e.wy - e.r * 0.05;
  for (let i = 0; i < N; i++) {
    const p = R[i], q = R[(i + 1) % N], m = p[2] + Math.PI / N, vis = (RV.x - e.wx) * Math.cos(m) + (RV.y - e.wy) * Math.sin(m) + (RV.eye - e.h) * e.r / e.h; if (vis <= 0) continue;
    const sh = 0.8 + 0.12 * Math.cos(m) + 0.2 * Math.sin(m); rvFill([p[0], p[1], 0, q[0], q[1], 0, ox, oy, e.h], rvCol(rock, sh, Math.min(d, RV.far * 0.86)));
    if (cap) { const c0 = cap + ((sd >>> (i + 5)) & 1) * 0.1, c1 = cap + ((sd >>> ((i + 1) % N + 5)) & 1) * 0.1; rvFill([ox + (p[0] - ox) * c0, oy + (p[1] - oy) * c0, e.h * (1 - c0), ox + (q[0] - ox) * c1, oy + (q[1] - oy) * c1, e.h * (1 - c1), ox, oy, e.h], rvCol(SNOW_COLOR, sh + 0.06, Math.min(d, RV.far * 0.86))); }
  }
}

// ---- járművek ----
function rvWheels(x, y, a, xs, hw, r, d, z = r) {        // a kamera felőli oldal kerekei (12-szög a jármű síkjában), kerékaggyal
  const c = Math.cos(a), s = Math.sin(a), ly = (RV.y - y) * c - (RV.x - x) * s; if (Math.abs(ly) < hw) return; const Y = ly > 0 ? hw : -hw, n = d < 700 ? 12 : 7;
  for (const [R, col] of d < 900 ? [[r, '#1b1b22'], [r * 0.55, '#e6e6ee'], [r * 0.2, '#8a8d96']] : [[r, '#1b1b22']]) { ctx.fillStyle = rvCol(col, 1, d); ctx.beginPath(); for (const lx of xs) { rvQ.length = 0; for (let i = 0; i < n; i++) { const u = lx + Math.cos(i / n * 6.2832) * R; rvQ.push(x + u * c - Y * s, y + u * s + Y * c, z + Math.sin(i / n * 6.2832) * R); } rvPath(rvQ); } ctx.fill(); }
}
function rvShadow(x, y, a, hl, hw, d) { if (d < 1200) { const c = Math.cos(a), s = Math.sin(a), g = 5; ctx.globalAlpha = 0.22; rvFill([x - (hl + g) * c + (hw + g) * s, y - (hl + g) * s - (hw + g) * c, 0, x + (hl + g) * c + (hw + g) * s, y + (hl + g) * s - (hw + g) * c, 0, x + (hl + g) * c - (hw + g) * s, y + (hl + g) * s + (hw + g) * c, 0, x - (hl + g) * c - (hw + g) * s, y - (hl + g) * s + (hw + g) * c, 0], '#000000'); ctx.globalAlpha = 1; } }
// lámpák egy lapon: elöl fehér, hátul piros; éjjel önfényű, fényudvarral, ha a jármű megy
function rvLamps(x, y, a, hl, w, z, d, on) {
  const c = Math.cos(a), s = Math.sin(a), lx = (RV.x - x) * c + (RV.y - y) * s; if (Math.abs(lx) < hl) return; const X = lx > 0 ? hl + 0.4 : -hl - 0.4, front = lx > 0, col = front ? '#fff6cf' : '#e3342c';
  for (const q of [-w, w]) { const wx = x + X * c - q * s, wy = y + X * s + q * c; rvFill([wx + 4.5 * s, wy - 4.5 * c, z - 3, wx - 4.5 * s, wy + 4.5 * c, z - 3, wx - 4.5 * s, wy + 4.5 * c, z + 3, wx + 4.5 * s, wy - 4.5 * c, z + 3], rvCol(col, 1, d, on && RV.dark > 0.2)); if (on && RV.dark > 0.2 && d < 1600) rvGlow(wx, wy, z, front ? 26 : 13, front ? '255,240,190' : '255,70,60', RV.dark * 0.8); }
}
// modellenként: belt = az övvonal, cab = [alja x0, x1, fél-szélesség, teteje x0, x1, fél-szélesség, magasság], win = oldalablakok száma
const RV_CARS = {
  kabrio: { belt: 21, cab: null, r: 10 }, bogar: { belt: 21, cab: [-40, 32, 25, -24, 10, 18, 40], win: 2, r: 11 }, kupe: { belt: 18, cab: [-44, 26, 26, -26, 2, 20, 33], win: 2, r: 10 },
  busz: { belt: 23, cab: [-57, 55, 28, -54, 46, 26, 46], win: 4, r: 10 }, limuzin: { belt: 19, cab: [-48, 34, 25, -40, 20, 21, 34], win: 4, glass: '#4a3a5e', r: 10 },
};
function rvCar(e, d) {
  const x = e.wx, y = e.wy, a = e.a || 0, M = hasOwn(RV_CARS, e.model) ? RV_CARS[e.model] : RV_CARS.kabrio, col = /^#[0-9a-f]{6}$/i.test(e.color) ? e.color : '#d42020', b = M.belt, on = !!(e.traffic || e.moving), hw = 28;
  if (e.alpha != null) ctx.globalAlpha = Math.max(0, Math.min(1, e.alpha));
  rvShadow(x, y, a, 60, 30, d); ctx.globalAlpha = e.alpha != null ? Math.max(0, Math.min(1, e.alpha)) : 1;
  rvFrus(x, y, a, [-59, 59, -hw, hw, 5], [-57, 56, -hw + 1, hw - 1, b], col, d, { top: mixHex(col, '#ffffff', 0.12), line: d < 500 ? '#4a3540' : null });
  rvBox(x, y, a, -60, 60, -hw - 0.5, hw + 0.5, 5, 8, '#d9dbe2', d, RV_BAND);                                               // lökhárító-csík
  rvWheels(x, y, a, [38, -38], hw + 1.2, M.r, d); rvLamps(x, y, a, 59.5, 19, b * 0.66, d, on);
  if (M.cab) { const q = M.cab; rvFrus(x, y, a, [q[0], q[1], -q[2], q[2], b], [q[3], q[4], -q[5], q[5], q[6]], col, d, { top: mixHex(col, '#ffffff', 0.18), glass: M.glass || '#c4e3f6', win: { f: [1, 0.07, 0.1, 0.92], b: [1, 0.1, 0.18, 0.88], s: [M.win, 0.05, 0.1, 0.9] } }); }
  else {                                                 // kabrió: rózsaszín ülések, benne szélvédő
    const seats = [[-14, -6, -20, -3, b, b + 15, CAR_SOFT], [-14, -6, 3, 20, b, b + 15, CAR_SOFT], [-26, 16, -22, 22, b - 1, b + 1, '#8a4a66']], glass = () => rvFrus(x, y, a, [18, 20, -23, 23, b], [8, 10, -20, 20, b + 17], '#cfe8fa', d, { line: '#ffffff' });
    const ahead = (RV.x - x) * Math.cos(a) + (RV.y - y) * Math.sin(a) > 14; if (!ahead) glass(); rvBoxes(x, y, a, seats, d); if (ahead) glass();
  }
  if (d < 700) { const c = Math.cos(a), s = Math.sin(a), ly = (RV.y - y) * c - (RV.x - x) * s; if (Math.abs(ly) > hw + 10) { const Y = (hw + 0.6) * Math.sign(ly); rvSprite(x - Y * s, y + Y * c, b * 0.62, () => carHeart(0, 0, 4.6, rvCol('#ffffff', 1, d))); } }   // szív az ajtón
  ctx.globalAlpha = 1;
}
function rvTransit(e, d) {                               // egy busz vagy EGY vasúti kocsi (a szerelvényt a RIDE_SPLIT bontja szét)
  const L = e.line, x = e.wx, y = e.wy, a = e.a, col = L.color, lit = RV.dark > 0.3;
  if (L.kind === 'bus') {
    rvShadow(x, y, a, 70, 22, d); rvBox(x, y, a, -70, 70, -22, 22, 7, 52, col, d, { top: '#f4f1e6', line: d < 600 ? '#40382a' : null, lit, glass: lit ? '#ffe6a6' : '#bfe0f4', win: { s: [6, 0.04, 0.45, 0.86], f: [1, 0.05, 0.34, 0.92], b: [1, 0.12, 0.5, 0.88] } });
    rvBox(x, y, a, -70.6, 70.6, -22.6, 22.6, 14, 18, '#ffffff', d, RV_BAND); rvWheels(x, y, a, [44, -44], 23, 10, d); rvLamps(x, y, a, 71, 15, 15, d, true); return;
  }
  const end = e.loco != null ? e.loco : e.part === (L.cars || 1) - 1, body = end ? col : '#f4f4f0';
  rvShadow(x, y, a, 48, 23, d); rvBoxes(x, y, a, [[-44, -20, -19, 19, 1, 9, '#23262d'], [20, 44, -19, 19, 1, 9, '#23262d']], d); rvWheels(x, y, a, [-38, -26, 26, 38], 20, 6, d);
  rvBox(x, y, a, -48, 48, -23, 23, 9, 56, body, d, { top: '#c9ccd2', line: d < 600 ? '#33353c' : null, lit, glass: lit ? '#ffe6a6' : '#9fc8e2', win: { s: [5, 0.05, 0.46, 0.84], f: [1, 0.12, 0.48, 0.9], b: [1, 0.12, 0.48, 0.9] } });
  rvBox(x, y, a, -48.5, 48.5, -23.5, 23.5, 17, 25, end ? '#ffffff' : col, d, RV_BAND); if (end) rvLamps(x, y, a, 49, 14, 21, d, true);
}
function rvBoat(e, d) { const col = e.color || '#a8703c'; rvFrus(e.wx, e.wy, e.a || 0, [-28, 28, -9, 9, 0], [-34, 36, -14, 14, 11], col, d, { top: '#7a5230' }); if (e.ped) { rvBox(e.wx, e.wy, e.a || 0, -22, 14, -13, 13, 34, 37, '#ffffff', d); rvSprite(e.wx + Math.cos(e.a || 0) * 30, e.wy + Math.sin(e.a || 0) * 30, 10, () => { ctx.fillStyle = rvCol('#ffffff', 1, d); ctx.fillRect(-2, -20, 4, 20); ctx.beginPath(); ctx.arc(0, -21, 5, 0, Math.PI * 2); ctx.fill(); }); } }

// ---- élőlények ----
// négylábú dobozokból: L hossz, w szélesség, leg lábhossz, h törzsmagasság, neck nyak, head fej-méret, ear fül, tail farok-szín
const RV_BEASTS = {
  lo: { L: 65.5, w: 18.7, leg: 25, h: 20.3, neck: 18.7, head: 10.1, ear: 4.7, col: '#c08a4a', tail: '#5a3a1e', mane: true }, tehen: { L: 61.9, w: 24.1, leg: 18.9, h: 24.1, neck: 3.4, head: 12, ear: 3.4, col: '#f4f0e8', spot: '#2c2622', tail: '#2c2622' },
  oz: { L: 35, w: 10.6, leg: 19.8, h: 11.4, neck: 12.2, head: 6.1, ear: 5.3, col: '#b07a45', tail: '#f6efe2' }, roka: { L: 36, w: 11, leg: 11, h: 11, neck: 2, head: 8, ear: 5, col: '#dd7a30', tail: '#fff4e6', bushy: true },
  nyul: { L: 14.4, w: 8.1, leg: 3.6, h: 9, neck: 0.9, head: 6.3, ear: 9.9, col: '#b9a58c', tail: '#ffffff' }, kutya: { L: 27.9, w: 9.8, leg: 10.7, h: 9.8, neck: 4.9, head: 7.4, ear: 4.1, col: '#b07a45', tail: null }, macska: { L: 24, w: 9, leg: 9, h: 9, neck: 3, head: 8, ear: 4, col: '#8a8f98', tail: null },
};
function rvBeast(kind, e, d) {
  const B = hasOwn(RV_BEASTS, kind) ? RV_BEASTS[kind] : RV_BEASTS.kutya, col = e.color || B.col, x = e.wx, y = e.wy, a = e.a || 0, z0 = (e.onTree ? 44 : 0) + (Number.isFinite(e.hop) ? Math.min(1, Math.abs(e.hop)) * (kind === 'oz' ? 34 : 20) : 0), hl = B.L / 2, hw = B.w / 2, zt = B.leg + B.h, sw = e.moving ? Math.sin(time * 9) * B.leg * 0.3 : 0, lw = Math.max(1.6, B.w * 0.13), hx = hl + B.head * 0.55, hz = z0 + zt + B.neck;
  const al = e.alpha != null ? Math.max(0, Math.min(1, e.alpha)) : 1; ctx.globalAlpha = al;
  if (!e.onTree) rvShadow(x, y, a, hl - 3, hw - 3, d);
  ctx.globalAlpha = al;                                  // az árnyék 1-re állítja
  const leg = (lx, ly, s) => [lx + s - lw, lx + s + lw, ly - lw, ly + lw, z0, z0 + B.leg + 2, mixHex(rvHex(col), '#201810', 0.25)], q = hl * 0.74, r = hw * 0.62, dark = mixHex(rvHex(col), '#201810', 0.35);
  const L = [leg(q, r, sw), leg(q, -r, -sw), leg(-q, r, -sw), leg(-q, -r, sw), [-hl, hl, -hw, hw, z0 + B.leg, z0 + zt, col], [hx - B.head * 0.7, hx + B.head * 0.75, -B.head * 0.5, B.head * 0.5, hz - B.head * 0.75, hz + B.head * 0.3, col], [hx + B.head * 0.7, hx + B.head * 1.2, -B.head * 0.3, B.head * 0.3, hz - B.head * 0.7, hz - B.head * 0.15, dark]];
  for (const k of [-1, 1]) L.push([hx + B.head * 0.3, hx + B.head * 0.55, k * B.head * 0.5 - 0.5, k * B.head * 0.5 + 0.5, hz - B.head * 0.15, hz + B.head * 0.1, '#14100c']);   // szemek
  if (B.neck > 3) L.push([hl - B.head * 0.8, hl + B.head * 0.2, -B.head * 0.4, B.head * 0.4, z0 + zt - 3, hz, B.mane ? B.tail : col]);
  for (const k of [-1, 1]) L.push([hx - B.head * 0.5, hx - B.head * 0.25, k * B.head * 0.32 - 1.2, k * B.head * 0.32 + 1.2, hz + B.head * 0.3, hz + B.head * 0.3 + B.ear, dark]);
  L.push(B.bushy ? [-hl - 20, -hl, -4, 4, z0 + B.leg + 1, z0 + B.leg + 9, col] : [-hl - 3, -hl, -1.8, 1.8, z0 + zt - B.h * 0.9, z0 + zt - 1, B.tail || col]);
  if (B.spot) L.push([-hl * 0.6, -hl * 0.05, -hw - 0.3, hw + 0.3, z0 + B.leg + B.h * 0.35, z0 + zt + 0.3, B.spot], [hl * 0.3, hl * 0.7, -hw - 0.3, hw + 0.3, z0 + B.leg + B.h * 0.2, z0 + B.leg + B.h * 0.8, B.spot]);
  rvBoxes(x, y, a, L, d);
  ctx.globalAlpha = 1;
}
const rvHex = (c) => '#' + (16777216 + rvRgb(c)).toString(16).slice(1);
function rvPerson(e, d) {                                // álló alak: cipő, láb, ruha, karok, fej hajjal; az arc csak felénk nézve látszik
  const to = Math.atan2(RV.y - e.wy, RV.x - e.wx) - (e.a || 0), face = Math.cos(to), side = Math.sin(to), z = (e.lift || 0) + (e.rider ? (e.boat ? 6 : 14) : 0), C = (c, s = 1) => rvCol(c, s, d), w = e.moving ? Math.sin(time * 8) * 3 : 0, col = e.color || '#d42020';
  rvSprite(e.wx, e.wy, z, () => {
    if (!z) { ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.beginPath(); ctx.ellipse(0, 0, 9, 2.2, 0, 0, Math.PI * 2); ctx.fill(); }
    ctx.fillStyle = C('#3a4a7a'); ctx.fillRect(-4.6, -13, 3.8, 12 + w * 0.3); ctx.fillRect(0.8, -13, 3.8, 12 - w * 0.3); ctx.fillStyle = C('#ffffff'); ctx.fillRect(-5.4, -2, 5, 2.4); ctx.fillRect(0.6, -2, 5, 2.4);
    ctx.fillStyle = C('#f9d5b5'); ctx.fillRect(-9, -24, 2.8, 10); ctx.fillRect(6.2, -24, 2.8, 10);
    ctx.fillStyle = C(col); ctx.beginPath(); ctx.moveTo(-5.5, -26); ctx.lineTo(5.5, -26); ctx.lineTo(9, -21); ctx.lineTo(6.2, -19); ctx.lineTo(7.2, -11); ctx.lineTo(-7.2, -11); ctx.lineTo(-6.2, -19); ctx.lineTo(-9, -21); ctx.closePath(); ctx.fill();
    ctx.fillStyle = C('#6b4426'); ctx.beginPath(); ctx.arc(0, -32.5, 7, 0, Math.PI * 2); ctx.fill(); ctx.fillRect(-7, -32, 14, face > 0 ? 6 : 9);
    if (face > -0.2) { const o = -side * 2.2; ctx.fillStyle = C('#f9d5b5'); ctx.beginPath(); ctx.arc(o, -31, 5.5, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = C('#2a1c14'); ctx.fillRect(o - 2.8, -32, 1.5, 2); ctx.fillRect(o + 1.3, -32, 1.5, 2); ctx.fillStyle = C('#d8607a'); ctx.fillRect(o - 1.4, -28.6, 2.8, 1); }
    if (e.name && !e.self && d < 900) { ctx.font = '8px sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#ffffff'; ctx.fillText(e.name, 0, -43); }
  });
}
function rvSnowman(e, d) { const k = 1 - 0.7 * (e.melt || 0), lv = Math.max(1, Math.min(3, e.s | 0)); rvSprite(e.wx, e.wy, 0, () => { let y = 0; [15, 11, 8].slice(0, lv).forEach((r0, i) => { const r = r0 * k; ctx.fillStyle = rvCol('#f4f8fc', i === 0 ? 0.95 : 1, d); ctx.strokeStyle = rvCol('#9fb3c8', 1, d); ctx.lineWidth = 0.8; ctx.beginPath(); ctx.arc(0, y - r, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); if (i === 2) { ctx.fillStyle = rvCol('#2b2b2b', 1, d); ctx.fillRect(-3.5, y - r - 2.5, 1.8, 1.8); ctx.fillRect(1.7, y - r - 2.5, 1.8, 1.8); ctx.fillRect(-8, y - 2 * r - 1, 16, 2); ctx.fillRect(-5, y - 2 * r - 9, 10, 9); ctx.fillStyle = rvCol('#f08a24', 1, d); ctx.fillRect(-1, y - r, 6, 2); } y -= r * 1.75; }); }); }

// ---- lámpa, tábla, megálló, strand ----
function rvLight(e, d) {
  rvSprite(e.wx, e.wy, 0, () => { ctx.fillStyle = rvCol('#8d9399', 1, d); ctx.fillRect(-1.6, -52, 3.2, 52); ctx.fillStyle = rvCol('#2a2d33', 1, d); ctx.fillRect(-8, -78, 16, 40); for (const [n, y] of [['piros', -70], ['sarga', -58], ['zold', -46]]) { const on = e.state === n; ctx.fillStyle = on ? rvCol(LIGHT_COLORS[n], 1, d * 0.4, true) : rvCol(LIGHT_COLORS[n + 'Dim'], 1, d); ctx.beginPath(); ctx.arc(0, y, 4.8, 0, Math.PI * 2); ctx.fill(); if (on) { ctx.globalAlpha = 0.25; ctx.beginPath(); ctx.arc(0, y, 10, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1; } } });
}
function rvSign(e, d) { if (d < 1500) rvSprite(e.wx, e.wy, 0, () => { ctx.globalAlpha = Math.max(0.1, Math.min(1, (1500 - d) / 400, d / 70 - 0.3)); drawSign(0, 0, e.kind, e.text); }, 0.15); }   // ugyanaz a tábla, mint fölülről
function rvGateQuad(g, l0, l1, w0, w1) { const c = Math.cos(g.a), s = Math.sin(g.a), q = []; for (const [l, w] of [[l0, w0], [l1, w0], [l1, w1], [l0, w1]]) q.push(g.x + c * l - s * w, g.y + s * l + c * w, 0); return q; }
function rvGate(e, d) {                                  // vasúti átkelő (ADR-0050): félsorompó, két felváltva villogó piros lámpa, András-kereszt; buszsávnál csak lámpa
  if (d > 1800) return;
  const { g, m, st } = e, rail = g.kind === 'vonat', top = rail ? 62 : 46;
  rvBox(e.wx, e.wy, m.a, -7, 7, -6, 6, 0, 22, '#e8b52a', d);
  if (rail) {                                            // a kar csíkjai: álló és felső lap, hogy a kar irányából nézve is látszódjon
    const th = (1 - st.arm) * 1.36, c = Math.cos(m.a), s = Math.sin(m.a), n = Math.max(5, Math.round(m.len / 15)), P = (l, o, z) => [e.wx + c * l * Math.cos(th) - s * o, e.wy + s * l * Math.cos(th) + c * o, 17 + l * Math.sin(th) + z];
    for (let i = 0; i < n; i++) { const a = m.len * i / n, b = m.len * (i + 1) / n, col = rvCol(i % 2 ? '#ffffff' : '#e2332a', 1, d); rvFill([...P(a, 0, 0), ...P(b, 0, 0), ...P(b, 0, 6), ...P(a, 0, 6)], col); rvFill([...P(a, -3, 6), ...P(b, -3, 6), ...P(b, 3, 6), ...P(a, 3, 6)], col); }
  }
  rvSprite(e.wx, e.wy, 0, () => {
    ctx.globalAlpha = Math.max(0.1, Math.min(1, d / 70 - 0.3));
    ctx.fillStyle = rvCol('#8d9399', 1, d); ctx.fillRect(-2, -top, 4, top); const y = -top + 14;
    ctx.fillStyle = rvCol('#23262d', 1, d); ctx.fillRect(-17, y - 9, 34, 18);
    [-8.5, 8.5].forEach((dx, i) => { ctx.fillStyle = rvCol(st.red && st.blink === i ? '#ff3b2f' : '#4a1a18', 1, d, st.red && st.blink === i); ctx.beginPath(); ctx.arc(dx, y, 6, 0, Math.PI * 2); ctx.fill(); });
    if (rail) { const on = gateWhite(g, st); ctx.fillStyle = rvCol('#23262d', 1, d); ctx.beginPath(); ctx.arc(0, y + 14, 8.5, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = rvCol(on ? '#ffffff' : '#5a5e66', 1, d, on); ctx.beginPath(); ctx.arc(0, y + 14, 5.5, 0, Math.PI * 2); ctx.fill(); }   // fehér villogó: szabad
    if (rail) for (const [w, c] of [[8, '#d6342b'], [4.5, '#ffffff']]) { ctx.strokeStyle = rvCol(c, 1, d); ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(-17, -top - 14); ctx.lineTo(17, -top); ctx.moveTo(17, -top - 14); ctx.lineTo(-17, -top); ctx.stroke(); }
  });
  if (gateWhite(g, st)) rvGlow(e.wx, e.wy, top - 28, 22, '255,255,255', 0.3);
  if (st.red) rvGlow(e.wx, e.wy, top - 14, 26, '255,59,47', 0.3);
}
function rvStationSign(e, d) {                           // vonatállomás: magas oszlopon, a peron menetirány szerinti végén, a tető fölé nyúlik, így sem a tető, sem az oszlopok nem takarják; ikon és név egy sorban
  const st = e.line.stops[e.idx], name = st.town.toUpperCase();   // (az irányt a felső sáv írja ki)
  rvSprite(e.wx, e.wy, 0, () => {
    ctx.globalAlpha = Math.max(0.1, Math.min(1, d / 70 - 0.3)); ctx.fillStyle = rvCol('#555a62', 1, d); ctx.fillRect(-1.8, -92, 3.6, 86);
    if (d > 1100) { ctx.fillStyle = rvCol('#1f4f9e', 1, d); ctx.fillRect(-32, -105, 64, 15); return; }
    rvLabel(`🚆 ${name}`, -90, 9.5, '#1f4f9e', '#ffffff', '#ffffff'); if (st.hub) rvLabel('🚌🔁🚆 ÁTSZÁLL', -107.5, 6.5, '#2b6cb0', '#ffffff', '#ffffff');
  });
}
function rvStopSign(e, d) {
  const L = e.line, st = L.stops[e.idx], nx = L.stops[(e.idx + 1) % L.stops.length].town.toUpperCase();
  rvSprite(e.wx, e.wy, 0, () => {
    ctx.globalAlpha = Math.max(0.1, Math.min(1, d / 70 - 0.3));   // egészen közelről áttűnik, ne takarja el a képet
    ctx.fillStyle = rvCol('#555a62', 1, d); ctx.fillRect(-1.6, -62, 3.2, 62); ctx.fillStyle = rvCol(L.color, 1, d); ctx.beginPath(); ctx.arc(0, -66, 13, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = rvCol('#ffffff', 1, d); ctx.lineWidth = 2; ctx.stroke();
    if (d > 1100) return; ctx.font = '14px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#ffffff'; ctx.fillText('🚌', 0, -65);
    rvLabel(st.town.toUpperCase(), -82, 9, '#1f4f9e', '#ffffff', '#ffffff'); if (d < 600 && d > 130) rvLabel(`${L.name} → ${nx}`, -36, 5.5, '#ffffff', '#1c2430', L.color); if (st.hub) rvLabel('🚌🔁🚆 ÁTSZÁLL', -99, 6.5, '#2b6cb0', '#ffffff', '#ffffff');
  });
}
function rvStrand(e, d) {
  const o = e.o, box = (z, c, t, w) => rvBox(o.x, o.y, 0, -o.w / 2, o.w / 2, -o.h / 2, o.h / 2, 0, z, c, d, { top: t, win: w }), sign = (z, s) => rvSprite(o.x, o.y, z, () => rvLabel(s, 0, 10, '#ffffff', '#c7563f', '#e0453a'), 0.2);
  if (e.kind === 'truck') { box(46, '#9fd8f0', '#e8f6ff', { b: [1, 0.2, 0.4, 0.85], s: [1, 0.2, 0.4, 0.85] }); sign(50, '🍦 FAGYI'); } else if (e.kind === 'booth') { box(38, '#ffd37a', '#e0453a'); sign(42, 'BÉRLÉS'); } else if (e.kind === 'cabin') { box(46, '#f4a6c4', '#ffffff'); sign(50, 'ÁTÖLTÖZŐ'); }
  else if (e.kind === 'agy') { const l = e.l; rvBox(l.x, l.y, 0, -32, 32, -15, 15, 0, 8, '#f6f1e3', d, { top: l.color }); rvSprite(l.x + 34, l.y - 14, 0, () => { ctx.fillStyle = rvCol('#7a5230', 1, d); ctx.fillRect(-1.2, -56, 2.4, 56); for (let k = 0; k < 6; k++) { ctx.fillStyle = rvCol(k % 2 ? '#ffffff' : l.color, 1, d); ctx.beginPath(); ctx.moveTo(0, -72); ctx.lineTo(-32 + k * 64 / 6, -50); ctx.lineTo(-32 + (k + 1) * 64 / 6, -50); ctx.closePath(); ctx.fill(); } }); }
  else if (e.kind === 'var') { if (e.n > 0) { rvBox(o.x, o.y, 0, -36, 36, -36, 36, 0, 18, '#e8cf8c', d); if (e.n > 2) rvBoxes(o.x, o.y, 0, [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([p, q]) => [p * 33 - 10, p * 33 + 10, q * 33 - 10, q * 33 + 10, 0, 44, '#efd699']), d); } }
  else if (e.kind === 'ugral') rvBoxes(o.x, o.y, 0, [[-o.w / 2, o.w / 2, -o.h / 2, o.h / 2, 0, 14, '#ff9fc0'], ...[[-1, -1, '#f7d046'], [1, -1, '#4fb8d8'], [-1, 1, '#8fd18f'], [1, 1, '#c79bf2']].map(([p, q, c]) => [p * (o.w / 2 - 8) - 8, p * (o.w / 2 - 8) + 8, q * (o.h / 2 - 8) - 8, q * (o.h / 2 - 8) + 8, 14, 56, c])], d);
  else if (e.kind === 'foka') { if (d < 1600) rvSprite(e.wx, e.wy, 0, () => drawSeal(0, 0, { ...e, i: e.i, swim: e.swim })); }
  else if (e.kind === 'palm') rvSprite(e.wx, e.wy, 0, () => { ctx.strokeStyle = rvCol('#8a5a2c', 1, d); ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(6, -34, 1, -66); ctx.stroke(); ctx.fillStyle = rvCol('#3fa05a', 1, d); for (const q of [-2.9, -2.2, -1.5, -0.8, -0.1]) { ctx.beginPath(); ctx.ellipse(1 + Math.cos(q) * 17, -67 + Math.sin(q) * 9 + 4, 19, 5, q * 0.6, 0, Math.PI * 2); ctx.fill(); } });
}

// típus → rajz (e = a rajzlista eleme, d = távolság). Ismeretlen típus kimarad. Bővíthető.
const RIDE_DRAW = {
  house: rvHouse, fa: rvTree, hegy: rvPeak, car: rvCar, boat: rvBoat, horse: (e, d) => rvBeast('lo', e, d), allat: (e, d) => rvBeast(e.kind, e, d), person: rvPerson, player: rvPerson, transit: rvTransit,
  megallo: rvStopSign, allomasnev: rvStationSign, sorompo: rvGate, lampa: rvLight, tabla: rvSign, hoember: rvSnowman, strand: rvStrand, targy: (e, d) => { if (d < 700) rvSprite(e.wx, e.wy, 0, () => drawItem(0, 0, e.name)); },
  szokokut: (e, d) => { if (d < 1600) rvSprite(e.wx, e.wy, 0, () => drawFountain(0, 0, e.R.basin, e.R.basin * 0.28, worldClock(), (c) => rvCol(c, 1, d))); }, szobor: (e, d) => { if (d < 1100) rvSprite(e.wx, e.wy, 0, () => drawStatue(0, 0, e.kind, (c) => rvCol(c, 1, d))); },   // körforgalom (ADR-0057)
  doboz: (e, d) => rvBoxes(e.wx, e.wy, e.a || 0, e.boxes, d),   // általános: egy vagy több doboz (rvBoxes alakban)
};
// típus → felbontás külön rendezendő darabokra (különben a hosszú dolgok rosszul takarnának); a push-olt elem a RIDE_DRAW-ba kerül
const RIDE_SPLIT = {
  transit(e, push) {                                     // ha a rajzlistán kocsinként van (part), marad; különben a szerelvény kocsijai 104 px-enként
    const n = e.line.kind === 'vonat' && e.part == null ? e.line.cars || 1 : 1; if (n === 1) { push(e); return; }
    for (let i = 0; i < n; i++) { const o = (i - (n - 1) / 2) * 104; push({ ...e, part: i, wx: e.wx + Math.cos(e.a) * o, wy: e.wy + Math.sin(e.a) * o }); }
  },
  megallo(e, push) {                                     // vonatnál: peron, tető oszlopokkal (szakaszonként), állomásépület; a névtábla a tető fölött; busznál csak a megállótábla
    if (e.line.kind !== 'vonat') { push(e); return; } const a = e.pa, c = Math.cos(a), s = Math.sin(a), col = e.line.color, at = (lx, ly, boxes) => push({ type: 'doboz', wx: e.wx + lx * c - ly * s, wy: e.wy + lx * s + ly * c, a, boxes });
    const end = 100 * (Math.cos(a - e.line.stops[e.idx].a) < 0 ? -1 : 1); push({ ...e, type: 'allomasnev', wx: e.wx + end * c + 10 * s, wy: e.wy + end * s - 10 * c });   // a sín felőli szélen
    for (const lx of [-82.5, -27.5, 27.5, 82.5]) at(lx, 0, [[-27.5, 27.5, -10, 14, 0, 7, '#cfcabd'], [-27.5, 27.5, -14, -10, 0, 7, col], [-2, 2, 6, 10, 7, 62, '#5a5f68'], [-27.5, 27.5, -4, 18, 62, 66, col]]);
    at(-134, 34, [[-18, 18, -18, 18, 0, 52, '#b5503a', { win: { s: [2, 0.12, 0.35, 0.75], f: [2, 0.12, 0.35, 0.75], b: [2, 0.12, 0.35, 0.75] } }], [-21, 21, -21, 21, 52, 58, '#6b2f22']]);
  },
};
function rideItems() {                                   // a látható álló dolgok távolság szerint (a legközelebbiek legfeljebb RIDE_MAX), hátulról előre
  const out = [], cars = trafficViewR(), r = player.ride, houses = [];
  const push = (e) => {
    const dx = e.wx - RV.x, dy = e.wy - RV.y, z = dx * RV.c + dy * RV.s, q = dy * RV.c - dx * RV.s, m = e.type === 'house' ? Math.max(e.h.w, e.h.h) : e.type === 'hegy' ? e.r * 1.2 : 110; if (z < -m || Math.abs(q) > Math.max(0, z) * RV.tx + m * 1.4) return;
    let d = Math.hypot(dx, dy), key = d; if (d > (e.type === 'hegy' ? RIDE_PEAK_FAR : RV.far)) return;
    if (e.type === 'house') { const h = e.h; key = Math.hypot(Math.max(Math.abs(dx) - h.w / 2, 0), Math.max(Math.abs(dy) - h.h / 2, 0)); }   // a háznál a legközelebbi pont számít
    else if (e.type === 'hegy') key = d - e.r * 0.4;
    else if (e.type === 'car' && e.traffic && e.alpha == null && d > cars - 320) { const al = (cars - 60 - d) / 260; if (al <= 0) return; e = { ...e, alpha: Math.min(1, al) }; }   // a szimuláció szélén úszik be, nem ugrik
    const it = { e, d, key }; out.push(it); if (e.type === 'house' && d < 1000) houses.push(it);
  };
  for (const e of buildDrawList()) {
    if (e.type === 'hegy' || !hasOwn(RIDE_DRAW, e.type) && !hasOwn(RIDE_SPLIT, e.type) || (e.type === 'transit' && r && e.line === r.line && e.k === r.k)) continue;
    if (hasOwn(RIDE_SPLIT, e.type)) RIDE_SPLIT[e.type](e, push); else push(e);
  }
  for (const c of rvLandQuery().peaks) push({ type: 'hegy', wx: c.x, wy: c.y, r: c.r, h: c.h });
  // ház ↔ kis dolog: ha ugyanannak a falsíknak a kamera felőli oldalán állnak, a kis dolog van elöl (a hosszú ház legközelebbi pontja félrevezetne)
  for (const it of out) if (it.e.type !== 'house' && it.e.type !== 'hegy') for (const b of houses) {
    const h = b.e.h, x = it.e.wx, y = it.e.wy; if (Math.abs(x - h.x) > h.w / 2 + 260 || Math.abs(y - h.y) > h.h / 2 + 260) continue;
    const x0 = h.x - h.w / 2, x1 = h.x + h.w / 2, y0 = h.y - h.h / 2, y1 = h.y + h.h / 2, front = (RV.x > x1 && x > x1) || (RV.x < x0 && x < x0) || (RV.y > y1 && y > y1) || (RV.y < y0 && y < y0);
    if (front) it.key = Math.min(it.key, b.key - 0.1); else it.key = Math.max(it.key, b.key + 0.1);
  }
  out.sort((p, q) => q.key - p.key); return out.length > RIDE_MAX ? out.slice(out.length - RIDE_MAX) : out;
}
function rvFlakes() {                                    // hó / őszi levelek a kamera körüli, a világhoz rögzített térben: menet közben szembe jönnek
  const S = seasonMix(cycleClock()), n = Math.round(170 * S.flakes), m = Math.round(26 * S.leaves), B = 360, t = worldClock(), wrap = (v, c) => c + ((((v - c) % B) + B * 1.5) % B) - B / 2; if (!n && !m) return;
  const cx = RV.x + RV.c * 150, cy = RV.y + RV.s * 150, w = windAt(t), one = (i, sp) => rvPt(wrap(rand01(i, 1, 730) * B + t * 14 * w.gust, cx), wrap(rand01(i, 2, 731) * B + Math.sin(t + i) * 9, cy), 130 - ((rand01(i, 3, 732) * 130 + t * sp) % 130));
  if (n) { ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.beginPath(); for (let i = 0; i < n; i++) { const p = one(i, 26 + 14 * rand01(i, 4, 733)); if (p && p.d > 22) rvCircle(p.x, p.y, Math.min(6, 1.1 * p.k)); } ctx.fill(); }
  for (let i = 0; i < m; i++) { const p = one(i + 500, 16); if (!p || p.d < 30) continue; const r = Math.min(9, 2.4 * p.k), a = t * 2 + i; ctx.fillStyle = rvCol(LEAF_AUTUMN[i % LEAF_AUTUMN.length][0], 1, p.d); ctx.beginPath(); ctx.ellipse(p.x, p.y, r, r * (0.3 + 0.5 * Math.abs(Math.sin(a))), a, 0, Math.PI * 2); ctx.fill(); }
}
function drawRideView() {                                // a teljes belső kép (a fülke és a feliratok: drawRideHud)
  const r = player.ride; if (!r) return;
  const dt = Math.max(0, Math.min(0.1, time - rideView.last)); rideView.last = time;
  rvSky(cycleClock()); rideLookTick(dt);
  const c = rideCamera(r, worldClock()); rvSetCam(c.x, c.y, RIDE_EYE[r.line.kind] || 44, rideHead(c.a, worldClock()) + rideView.yaw); RV.far = Math.min(RIDE_FAR, viewRadius() - 100);
  rvDrawSky(); rvDrawGround();
  for (const it of rideItems()) RIDE_DRAW[it.e.type](it.e, it.d);
  rvFlakes(); drawRideFade();
}

// ---- a fülke: szélvédő-keret, keskeny műszerfal (a drawRideHud hívja a feliratok alá) ----
function rideHudBox() { return { top: Math.min(46, H * 0.09), bot: Math.max(54, Math.min(84, H * 0.17)) }; }
function drawRideCab(L, moving) {
  const { top, bot } = rideHudBox(), bus = L.kind === 'bus', wall = bus ? '#2c3a4a' : '#3a2f33', yb = H - bot, f = RV.f || W, dim = 0.45 * RV.dark, C = (h, s = 0) => shade(mixHex(h, '#0b1024', dim), s);
  const half = Math.atan(W / 2 / f), pil = (az, w) => { const q = az - rideView.yaw; if (Math.abs(q) > 1.35) return; const x = W / 2 + f * Math.tan(q), s = Math.sign(az); fillPoly([[x - w * (s > 0 ? 0.25 : 1), top], [x + w * (s > 0 ? 1 : 0.25), top], [x + w * (s > 0 ? 1.5 : 0.7), yb + 8], [x - w * (s > 0 ? 0.7 : 1.5), yb + 8]], C(wall)); };
  const pw = Math.max(9, W * 0.014); pil(-half * 0.985, pw); pil(half * 0.985, pw); pil(-half - 0.95, pw * 1.6); pil(half + 0.95, pw * 1.6);   // ablakoszlopok: a szélvédő két széle és az oldalablakoké
  ctx.fillStyle = C(wall); ctx.fillRect(0, 0, W, top); ctx.fillStyle = C(L.color); ctx.fillRect(0, top - 4, W, 4);                             // felső keret
  if (Math.abs(rideView.yaw) < 0.7) { const x = W / 2 - f * Math.tan(rideView.yaw) - W * 0.12; ctx.strokeStyle = 'rgba(20,22,28,0.75)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x, yb + 4); ctx.lineTo(x + W * 0.17, yb - H * 0.035); ctx.stroke(); }   // ablaktörlő
  const arch = (dy, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(0, yb + 10 + dy); ctx.quadraticCurveTo(W / 2, yb - 12 + dy, W, yb + 10 + dy); ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath(); ctx.fill(); };
  arch(0, C(L.color)); arch(5, C(wall)); arch(bot * 0.62, C(wall, 0.18));                                                                       // műszerfal: színes perem, két tónusú test
  const R = bot * 0.33, gx = W * 0.5 + Math.min(230, W * 0.27), gy = H - bot * 0.42, km = moving / 5, ang = Math.PI * (0.8 + 1.4 * Math.min(1, km / 90));   // sebességmérő
  ctx.fillStyle = '#10141c'; ctx.beginPath(); ctx.arc(gx, gy, R, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = '#c9ced6'; ctx.lineWidth = 2; ctx.stroke();
  ctx.lineWidth = 1.5; ctx.beginPath(); for (let i = 0; i < 8; i++) { const q = Math.PI * (0.8 + 1.4 * i / 7); ctx.moveTo(gx + Math.cos(q) * R * 0.75, gy + Math.sin(q) * R * 0.75); ctx.lineTo(gx + Math.cos(q) * R * 0.92, gy + Math.sin(q) * R * 0.92); } ctx.stroke();
  ctx.strokeStyle = '#ff5a4a'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx + Math.cos(ang) * R * 0.72, gy + Math.sin(ang) * R * 0.72); ctx.stroke();
  ['#ffd36a', '#8fe39a', '#ff8fb0'].forEach((c, i) => { ctx.fillStyle = i === (moving ? 1 : 0) ? c : C(c, 0.55); ctx.beginPath(); ctx.arc(gx - R - 14 - i * 15, gy + R * 0.35, 4.5, 0, Math.PI * 2); ctx.fill(); });   // jelzőlámpák
}
function drawRideButton() {                              // nézetváltó gomb (V): belülről → felülnézet, felülről → vissza az ablakhoz
  const b = rideViewButton(), inside = rideView.on; ctx.fillStyle = 'rgba(30,40,60,.62)'; ctx.fillRect(b.x, b.y, b.w, b.h); ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = 2; ctx.strokeRect(b.x + 1, b.y + 1, b.w - 2, b.h - 2);
  ctx.textAlign = 'center'; ctx.fillStyle = '#fff'; ctx.font = '20px sans-serif'; ctx.fillText(inside ? '🗺️' : '👀', b.x + b.w / 2, b.y + 24); ctx.font = 'bold 11px sans-serif'; ctx.fillText((inside ? 'FELÜLRŐL' : 'BELÜLRŐL'), b.x + b.w / 2, b.y + 42); ctx.textAlign = 'left';
}
function drawRideFade() {                                // felszállás / nézetváltás: rövid áttűnés sötétből
  const u = (worldClock() - rideView.t0) / RIDE_FADE; if (!(u >= 0 && u < 1)) return; ctx.fillStyle = `rgba(12,16,26,${(1 - u).toFixed(3)})`; ctx.fillRect(0, 0, W, H);
}
