'use strict';
// Kliens-modul (a piacnap.js UTÁN, a game.js ELŐTT töltődik, közös globális tér): betöltéskor csak definiál; a többi modul neveit csak a függvények használják, futás közben.
// ===== KISZÁLLÍTÁS (ADR-0078): csomagok a saját boltokból a település házaihoz – a játékos pakol, útvonalat tervez, és vezet =====
// Menet: 'rend' (mi fér be a csomagtartóba) → 'ut' (a házak sorrendje a térképen, jármű) → vezetés (futK, a lap zárva) → 'este' (fizetség, megtett és legrövidebb út). A lap DOM, mint a piacnapé.
// fut = { n: hányadik kör, rec: { településkulcs: rekord tizedmp-ben } } és futK = a folyó kör { k, f (futam), L: hátralévő csomagok a tervezett sorrendben, d: átadottak, inc } mentődik
// (cica.szallit + buildProgress().fut; a futam nem). futS = a lap állása, csak a memóriában. Csomag: { id: bolt, h: a ház seedje, s: hány helyet foglal }.
// Nincs véletlen, késés és büntetés. A World házait csak olvassuk.
const FUT_KEY = 'cica.szallit', FUT_VAN = 'ber:furgon', FUT_SPACE = 6, FUT_SIZES = Object.freeze([[1, 3], [1, 2, 3], [2, 3, 4], [1, 2, 2], [1, 3, 4], [1, 1, 4], [2, 3, 3]]);   // körönként a csomagok mérete: hol minden befér, hol választani kell
const FUT_FOOT = 52, FUT_CAR = 150, FUT_WAIT = 0.8, FUT_PAW = 100, FUT_REC_MAX = 36000;   // átadás: gyalog / járműből ilyen közel az ajtóhoz; átadás után ennyi mp-ig az E nem csinál mást (dupla E); egy 🐾 ennyi világ-px
const FUT_ICON = Object.freeze({ lakohaz: '🏠', gyar: '🏭', iskola: '🏫', iroda: '🏢', bolt: '🛒', etterem: '🍽️', tanya: '🐄', szalon: '🚗', allatkert: '🦁', istallo: '🐴' });
let fut = { n: 0, rec: {} }, futK = null, futS = null, futLast = -Infinity;
const futPay = (s) => 40 + 20 * s, futSum = (L) => L.reduce((a, q) => a + q.s, 0), futTime = (t) => `${(t / 10).toFixed(1).replace('.', ',')} MP`;

// ---- a település: a BOLTSOR háza és a címek ----
const futTowns = new Map();
function futTown(k) {                                    // { t, row, hs } vagy null; a World megosztott objektumaira mutat
  if (!rowOk(k)) return null; if (futTowns.has(k)) return futTowns.get(k);
  const t = World.townsOnIsland().find((q) => `${q.rx},${q.ry}` === k), all = t ? World.housesIn(t.x, t.y, t.r + 300).filter((h) => h.town && rowKey(h) === k) : [], row = all.find((h) => h.type === 'uzlet');
  const out = row ? { t, row, hs: all.filter((h) => h.type !== 'uzlet').sort((a, b) => a.seed - b.seed) } : null; futTowns.set(k, out); return out;
}
const futHouse = (k, seed) => { const T = futTown(k); return (T && T.hs.find((h) => h.seed === seed)) || null; };
const futHIcon = (h) => FUT_ICON[h.type] || '🏠', futHName = (h) => (TYPE_LABEL[h.type] || 'Lakóház').toLocaleUpperCase('hu');
const futPick = (k, n, m) => { const hs = futTown(k).hs, key = new Map(hs.map((h) => [h, World.hash32(h.seed | 0, n)])); return hs.slice().sort((a, b) => key.get(a) - key.get(b) || a.seed - b.seed).slice(0, m); };
function futOrders(k, n, ids) { const S = FUT_SIZES[n % FUT_SIZES.length]; return ids.length && futTown(k) ? futPick(k, n, S.length).map((h, i) => ({ id: ids[(n + i) % ids.length], h: h.seed, s: S[i] })) : []; }   // tiszta függvény
const futRace = (k) => (futTown(k) ? futPick(k, 977, 3).map((h) => ({ id: '', h: h.seed, s: 1 })) : []);   // a futam pályája településenként mindig ugyanaz, így a rekord összemérhető; a fizetség címenként annyi, mint egy kis csomagért
const futShops = () => BIZ_ALL.filter((b) => bizHas(b.id)).map((b) => b.id);

// ---- az út hossza: légvonalban, ahogy a térképen látszik; 🐾-ban ----
function futLen(k, L) { let p = futTown(k).row.door, l = 0; for (const q of L) { const d = futHouse(k, q.h).door; l += Math.hypot(d.x - p.x, d.y - p.y); p = d; } return l; }
const futPaws = (k, L) => Math.max(1, Math.round(futLen(k, L) / FUT_PAW));
const futPerms = (L) => (L.length < 2 ? [L] : L.flatMap((q, i) => futPerms(L.filter((_, j) => j !== i)).map((r) => [q, ...r])));
const futBest = (k, L) => futPerms(L).reduce((a, b) => (futLen(k, b) < futLen(k, a) - 0.01 ? b : a));

// ---- mentés ----
function cleanFut(o) {
  o = o && typeof o === 'object' ? o : {}; const rec = {}, R = o.rec && typeof o.rec === 'object' && !Array.isArray(o.rec) ? o.rec : {}, used = new Set();
  for (const k of Object.keys(R)) if (rowOk(k) && Number.isInteger(R[k]) && R[k] > 0 && R[k] <= FUT_REC_MAX) rec[k] = R[k];
  const list = (L) => (Array.isArray(L) ? L.slice(0, 3) : []).filter((q) => Array.isArray(q) && bizOf(q[0]) && Number.isInteger(q[2]) && q[2] >= 1 && q[2] <= 4 && futHouse(K.k, q[1]) && !used.has(q[1]) && used.add(q[1])).map(([id, h, s]) => ({ id, h, s }));
  const K = o.kor && typeof o.kor === 'object' && futTown(o.kor.k) ? o.kor : null; let kor = null;
  if (K) { const L = list(K.L), d = list(K.d); if (L.length && futSum([...L, ...d]) <= FUT_SPACE) kor = { k: K.k, f: false, L, d, inc: d.reduce((a, q) => a + futPay(q.s), 0), t: 0, from: null }; }
  return { n: Number.isSafeInteger(o.n) && o.n >= 0 ? o.n % 1e6 : 0, rec, kor };
}
function packFut() { const L = (M) => M.map((q) => [q.id, q.h, q.s]); return { n: fut.n, rec: { ...fut.rec }, kor: futK && !futK.f ? { k: futK.k, L: L(futK.L), d: L(futK.d) } : 0 }; }
function applyFut(o) { const c = cleanFut(o); fut = { n: c.n, rec: c.rec }; futK = c.kor; futS = null; }

// ---- a kör: indulás, átadás, vége ----
function futVanHome() {                                  // a kölcsön furgon hazamegy; ha épp benne ül, a játékos mellé száll ki
  const v = player.riding && player.riding.id === FUT_VAN ? player.riding : null; if (!v && !movedVehicles.has(FUT_VAN)) return;
  if (v) { const h = nearestDoor(v.x, v.y, FUT_CAR + 50); player.riding = null; navClear(); if (h) { player.x = h.door.x; player.y = h.door.y + 18; } }
  movedVehicles.delete(FUT_VAN); vehiclesVer++; saveVehicles();
}
const futCars = () => ownedVehicles().filter((v) => v.kind === 'auto');
function futSpot(h, vid, race) {                        // hová áll a jármű: a választott autó és a furgon a saját helyét nem foglalja
  const near = () => vehiclesIn(h.door.x, h.door.y, 700, true).filter((v) => v.id !== vid && v.id !== FUT_VAN); if (!race) return vehicleSpotNear(h, near());
  // futam: mindig ugyanaz a rajthely, hogy az idők összemérhetők legyenek – csak az állandó dolgok számítanak (ház, fa, út, gyári parkoló), a hóember és a mozgatott járművek nem
  const fixed = (x, y, c) => isBlocked({ ...collectObstacles(x, y, c + 60), circles: World.circlesIn(x, y, c + 120) }, x, y, c), at = vehicleSpotNear(h, World.vehicleSlotsIn(h.door.x, h.door.y, 700), fixed); if (!at) return null;
  for (const [id, m] of [...movedVehicles]) if (id !== vid && id !== FUT_VAN && m.kind !== 'csonak' && Math.hypot(m.x - at.x, m.y - at.y) < 130) { const to = vehicleSpotNear(h, [...near(), at]); if (to) setVehicleMoved(id, { ...m, x: to.x, y: to.y, speed: 0 }); }   // ami ott áll, arrébb kerül
  return at;
}
function futGo(vid, race = false) {                                    // kimegy a csarnokból, és beül: a furgon vagy a saját autó a BOLTSOR elé áll; hamis, ha nincs hely
  const h = player.inHouse && player.inHouse.house; if (!h) return false; const own = vid !== FUT_VAN ? futCars().find((v) => v.id === vid) : null;
  const spot = futSpot(h, vid, race); if (!spot) return false; futVanHome(); const id = own ? vid : FUT_VAN;
  setVehicleMoved(id, { x: spot.x, y: spot.y, angle: Math.PI / 2, speed: 0, kind: 'auto', color: own ? own.color : '#ffd84a', model: own ? own.model : 'busz' }); saveVehicles();
  leaveHouse(); player.riding = vehicleFrom(id, movedVehicles.get(id)); player.x = spot.x; player.y = spot.y; player.a = Math.PI / 2; return true;
}
function futStart() {                                    // a megtervezett kör (vagy futam) indul
  const S = futS, L = S.ut.map((i) => S.L[i]); if (!L.length || !futGo(S.veh, S.futam)) return false;
  futK = { k: S.k, f: S.futam, L, d: [], inc: 0, t: 0, from: S.futam ? { x: player.x, y: player.y } : null }; futS = null; saveEconomy(); return true;
}
function futNear() {                                     // a csomag, amelyik most átadható (a sorrendtől el lehet térni), vagy null
  if (!futK || player.inHouse || player.ride || player.isle || (player.riding && player.riding.kind === 'csonak')) return null;
  let best = null, bd = player.riding ? FUT_CAR : FUT_FOOT; for (const q of futK.L) { const h = futHouse(futK.k, q.h), d = Math.hypot(h.door.x - player.x, h.door.y - player.y); if (d < bd) { bd = d; best = q; } } return best;
}
function futUse() {                                      // E kint; igaz, ha a kiszállításé volt
  const since = time - futLast; if (since >= 0 && since < FUT_WAIT) return true; const q = futNear(); if (!q) return false; futLast = time; const K = futK, pay = futPay(q.s);
  K.L.splice(K.L.indexOf(q), 1); K.d.push(q); K.inc += pay; player.money = Math.min(MONEY_MAX, player.money + pay); if (!player.riding) startAct('pay');
  if (!K.L.length) { futFinish(); return true; }
  const h = futHouse(K.k, K.L[0].h); soundPlay('atad'); showMsg(`${K.f ? 'MEGVAN!' : 'KÖSZÖNÖM!'} +${pay} Ft. MOST IDE: ${futHIcon(h)} ${futHName(h)}`, 3.5); saveEconomy(); return true;
}
function futFinish() {                                   // az utolsó csomag is megvan: rekord, esti lap
  const K = futK, t = Math.max(1, Math.min(FUT_REC_MAX, Math.round(K.t * 10))), old = fut.rec[K.k] || 0; futK = null;
  if (K.f) { if (!old || t < old) fut.rec[K.k] = t; } else fut.n = (fut.n + 1) % 1e6;
  futS = { ph: 'este', k: K.k, futam: K.f, L: K.d, inc: K.inc, t, old, best: futBest(K.k, K.d), msg: '' }; if (player.riding) player.riding.speed = 0; futVanHome(); saveEconomy(); futShow(); soundPlay('unnep');
}
function futDrop() { if (futK && !futK.f && futK.d.length) fut.n = (fut.n + 1) % 1e6; futK = null; futVanHome(); saveEconomy(); }   // abbahagyja: ami eddig megvan, azt kifizették; a többit a cica viszi ki
function futTick(dt) {
  if (!futK) { futVanHome(); return; }                   // pl. másik mentés töltődött be: a furgon nem marad kint
  const K = futK; if (!K.f) return; if (K.from && Math.hypot(player.x - K.from.x, player.y - K.from.y) > 6) K.from = null; if (!K.from) K.t += dt;   // az óra az első mozdulattól jár
}

// ---- kint: nyíl, jelek, csík alul ----
function futMark(x, y, r, txt, on) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = on ? '#ffd84a' : '#fff'; ctx.fill(); ctx.strokeStyle = '#8a4a1e'; ctx.lineWidth = 3; ctx.stroke(); bizText(txt, x, y + r * 0.36, r, r * 1.8, '#2a2210'); }
function drawFutHud() {
  if (!futK || player.inHouse) return; const K = futK, N = isIce(player.holding) ? null : futNear();   // fagyival a kézben az E előbb a fagyit eszi meg
  if (!player.ride) {
    for (let i = K.L.length - 1; i >= 0; i--) { const d = futHouse(K.k, K.L[i].h).door, [x, y] = worldToScreen(d.x, d.y), r = i ? 15 : 22, up = i ? 46 : 54 + Math.sin(time * 5) * 6; if (x < -40 || x > W + 40 || y < -20 || y > H + 90) continue; ctx.fillStyle = '#8a4a1e'; ctx.beginPath(); ctx.moveTo(x - 7, y - up + r - 2); ctx.lineTo(x + 7, y - up + r - 2); ctx.lineTo(x, y - up + r + 12); ctx.closePath(); ctx.fill(); futMark(x, y - up, r, String(K.d.length + i + 1), !i); }
    const d = futHouse(K.k, K.L[0].h).door, [tx, ty] = worldToScreen(d.x, d.y), [px, py] = worldToScreen(player.x, player.y);
    if (Math.hypot(tx - px, ty - py) > 120) { ctx.save(); ctx.translate(px, py - 10); ctx.rotate(Math.atan2(ty - py, tx - px)); ctx.translate(84 + Math.sin(time * 5) * 4, 0); ctx.beginPath(); ctx.moveTo(26, 0); ctx.lineTo(-4, -20); ctx.lineTo(-4, -8); ctx.lineTo(-22, -8); ctx.lineTo(-22, 8); ctx.lineTo(-4, 8); ctx.lineTo(-4, 20); ctx.closePath(); ctx.fillStyle = '#ffd84a'; ctx.fill(); ctx.strokeStyle = '#8a4a1e'; ctx.lineWidth = 3; ctx.lineJoin = 'round'; ctx.stroke(); ctx.restore(); }
  }
  const h = futHouse(K.k, (N || K.L[0]).h), b = futBar(); szR(b.x, b.y, b.w, b.h, N ? 'rgba(47,143,74,.95)' : 'rgba(20,24,36,.85)');
  bizText(`${K.f ? `⏱️ ${futTime(Math.floor(K.t * 10))}  ` : ''}${N ? '📦 E: ÁTADOD' : `${K.d.length + 1}. ${futHIcon(h)} ${futHName(h)}`}  ·  📦 ${K.L.length}`, b.x + b.w / 2, b.y + 22, 16, b.w - 12); ctx.textAlign = 'left';
}
function futBar() { const x0 = 186, x1 = W - (touchMode ? 122 : 10), w = Math.min(340, x1 - x0); return { x: Math.round(Math.max(x0, Math.min(W / 2 - w / 2, x1 - w))), y: H - 38, w, h: 32 }; }   // alul, az óra és az E gomb között
function futMapPin(V, s) { if (!futK) return; const d = futHouse(futK.k, futK.L[0].h).door, [x, y] = worldToMap(V, d.x, d.y); futMark(x, y, s, String(futK.d.length + 1), true); ctx.textAlign = 'left'; }

// ---- a gomb a csarnokban ----
const futUi = { on: false, panel: null, body: null, title: null, L: [], lockT: -Infinity };
const futOpen = () => futUi.on;
function futBtn() { const q = napBtn(); return touchMode ? { ...q, x: W - q.x - q.w } : { ...q, y: q.y - q.h - 8 }; }   // érintős módban bal oldalt, a 🎪 tükörképe: jobbra fent már a ❓ és a fiók gombja van
function drawFutBtn() { if (!szepHall() || menuActive()) return; const q = futBtn(); szR(q.x, q.y, q.w, q.h, 'rgba(255,216,74,0.95)'); ctx.strokeStyle = '#8a6a1e'; ctx.lineWidth = 2; ctx.strokeRect(q.x, q.y, q.w, q.h); bizEmoji('🚚', q.x + (touchMode ? q.w / 2 : 62), q.y + q.h / 2 + 1, touchMode ? 32 : 30); if (!touchMode) bizText('K', q.x + 26, q.y + 34, 24, 30, '#2a2210'); ctx.textAlign = 'left'; }
function futTap(sx, sy) { if (!szepHall() || menuActive() || mapOpen || !inBox(futBtn(), sx, sy)) return false; openFut(); return true; }

// ---- a lap ----
const futNew = (k) => ({ ph: 'rend', k, futam: false, L: futOrders(k, fut.n, futShops()), in: [], ut: [], veh: FUT_VAN, msg: '' });
function futAct(what, g) {                               // a lap gombjai
  const S = futS, ph = S.ph; S.msg = '';
  if (what === 'csomag') {
    const at = S.in.indexOf(g), free = FUT_SPACE - futSum(S.in.map((i) => S.L[i])), s = S.L[g].s; if (at >= 0) { S.in.splice(at, 1); soundPlay('lep'); }
    else if (s > free) { S.msg = free ? `${free} HELY VAN, DE EHHEZ ${s} KELL` : 'TELE VAN! VEGYÉL KI VALAMIT'; soundPlay('hibas'); } else { S.in.push(g); soundPlay('polc'); }
  } else if (what === 'utvonal') { if (S.in.length) { S.ut = S.ut.filter((i) => S.in.includes(i)); S.ph = 'ut'; soundPlay('jo'); } else { S.msg = 'TEGYÉL BE LEGALÁBB EGY CSOMAGOT!'; soundPlay('hibas'); } }
  else if (what === 'futam') { futS = { ...futNew(S.k), ph: 'ut', futam: true, L: futRace(S.k), in: [0, 1, 2], veh: S.veh }; soundPlay('nyitas'); }
  else if (what === 'vissza') { if (S.futam) futS = futNew(S.k); else S.ph = 'rend'; soundPlay('lep'); }
  else if (what === 'cel') { const at = S.ut.indexOf(g); if (at >= 0) S.ut.splice(at, 1); else S.ut.push(g); soundPlay(at >= 0 ? 'lep' : 'katt'); }
  else if (what === 'auto') { S.veh = g; soundPlay('lep'); }
  else if (what === 'indul') {
    if (S.ut.length < S.in.length) { S.msg = 'KOPPINTS MINDEN HÁZRA!'; soundPlay('hibas'); }
    else if (futStart()) { closeFut(); soundPlay('duda'); const h = futHouse(futK.k, futK.L[0].h); showMsg(`KÖVESD A NYILAT: ${futHIcon(h)} ${futHName(h)}`, 4); return; } else { S.msg = 'NINCS HELY A BOLTSOR ELŐTT'; soundPlay('hibas'); }
  } else if (what === 'folytat') { if (futGo(FUT_VAN)) { closeFut(); futS = null; soundPlay('duda'); return; } S.msg = 'NINCS HELY A BOLTSOR ELŐTT'; soundPlay('hibas'); }
  else if (what === 'eleg') { futDrop(); futS = futNew(rowAt); soundPlay('lep'); }
  else if (what === 'kesz') { closeFut(); return; }
  const moved = futS.ph !== ph; if (moved) futUi.lockT = performance.now() + NAP_LOCK; futFill(); if (moved) futUi.body.scrollTop = 0;
}
function futView(k, L, w, h) {                           // a térképrészlet: a BOLTSOR és a címek; pts[0] a BOLTSOR, utána L sorrendjében; bx, by: a gomb közepe (nem érnek össze)
  const T = futTown(k), ds = [T.row, ...L.map((q) => futHouse(k, q.h))].map((q) => q.door), P = ds.map((d) => [(d.x - d.y) * ISO_X, (d.x + d.y) * ISO_Y]), m = 30, R = 50, X = P.map((p) => p[0]), Y = P.map((p) => p[1]), x0 = Math.min(...X), x1 = Math.max(...X), y0 = Math.min(...Y), y1 = Math.max(...Y);
  const s = Math.min((w - 2 * m) / Math.max(60, x1 - x0), (h - 2 * m) / Math.max(60, y1 - y0), 0.9), V = { k: s, ox: w / 2 - (x0 + x1) / 2 * s, oy: h / 2 - (y0 + y1) / 2 * s }, pts = ds.map((d) => { const [x, y] = worldToMap(V, d.x, d.y); return { x, y, bx: x, by: y }; });
  for (let n = 0; n < 60; n++) for (let i = 0; i < pts.length; i++) { for (let j = 0; j < i; j++) { const a = pts[i], b = pts[j], dx = a.bx - b.bx || 0.1, dy = a.by - b.by || 0.1, d = Math.hypot(dx, dy); if (d >= R) continue; const q = (R - d) / 2 / d; a.bx += dx * q; a.by += dy * q; b.bx -= dx * q; b.by -= dy * q; } for (const p of pts) { p.bx = Math.max(24, Math.min(w - 24, p.bx)); p.by = Math.max(24, Math.min(h - 24, p.by)); } }
  return { V, pts, T };
}
function futDraw(g, F, w, h, lines) {                    // utak, házak, útvonalak: lines = [{ L: a pontok sorszámai, col, dash, w }]
  g.fillStyle = GROUND_COLOR; g.fillRect(0, 0, w, h); g.lineCap = g.lineJoin = 'round'; const at = (p) => worldToMap(F.V, p.x, p.y), t = F.T.t;
  for (const q of World.roadsNear(t.x, t.y, t.r + 300)) { g.strokeStyle = '#f3e3b0'; g.lineWidth = Math.max(5, q.w * F.V.k * 0.6); g.beginPath(); q.pts.forEach((p, i) => { const [x, y] = at(p); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke(); }
  for (const q of [F.T.row, ...F.T.hs]) { g.fillStyle = 'rgba(90,70,60,.45)'; g.beginPath(); rectPoly(q.x, q.y, q.w, q.h).forEach(([x, y], i) => { const [a, b] = worldToMap(F.V, x, y); i ? g.lineTo(a, b) : g.moveTo(a, b); }); g.closePath(); g.fill(); }
  for (const p of F.pts) { g.strokeStyle = '#8a4a1e'; g.lineWidth = 2; g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.bx, p.by); g.stroke(); }
  for (const q of lines) { g.strokeStyle = q.col; g.lineWidth = q.w; g.setLineDash(q.dash); g.beginPath(); q.L.forEach((i, n) => { const p = F.pts[i]; n ? g.lineTo(p.bx, p.by) : g.moveTo(p.bx, p.by); }); g.stroke(); } g.setLineDash([]);
}
function futFill() {
  const U = futUi, S = futS, B = U.body, top = B.scrollTop || 0, was = (U.L.find((q) => typeof document !== 'undefined' && q === document.activeElement) || {}).fut; B.textContent = ''; U.L = [];
  const add = (p, tag, css, txt) => { const e = helpEl(tag, css, txt); p.appendChild(e); return e; }, row = (p, css = '') => add(p, 'div', `display:flex;flex-wrap:wrap;align-items:center;gap:8px;${css}`);
  const btn = (p, css, txt, ...act) => { const e = add(p, 'button', `min-height:46px;border:0;border-radius:10px;font:bold 16px sans-serif;cursor:pointer;touch-action:manipulation;color:#fff;background:#2f8f4a;${css}`, txt); e.fut = act.join(':'); e.onclick = (ev) => { if ((U.panel.armed || !ev || ev.detail === 0) && performance.now() >= U.lockT) futAct(...act); }; U.L.push(e); return e; };   // mint a piacnapnál: csak a lapon kezdődött koppintás számít
  const head = (txt, ...acts) => { const h = row(B, `position:sticky;top:-12px;z-index:3;padding:6px 8px;border-radius:12px;color:#2a2210;background:${S.msg ? '#ffd84a' : '#8fd0f5'};`); add(h, 'div', 'flex:1 1 150px;white-space:pre-line;font:bold 16px/19px sans-serif;', S.msg || txt); for (const a of acts) btn(h, 'padding:0 14px;' + a[0], ...a.slice(1)); };
  const line = (txt, css = '') => add(B, 'div', `font:bold 16px/21px sans-serif;text-align:center;padding:7px;margin-top:8px;border-radius:10px;background:rgba(255,255,255,.09);${css}`, txt), name = (q) => { const h = futHouse(S.k, q.h); return `${futHIcon(h)} ${futHName(h)}`; };
  const map = (L, lines, num, tap) => {                  // a térkép; a házak gombok (tap) vagy jelek
    const w = Math.max(240, Math.min(620, W - 76)), h = Math.max(128, Math.min(300, H - 192)), F = futView(S.k, L, w, h), M = add(B, 'div', `position:relative;width:${w}px;height:${h}px;margin:8px auto 0;border-radius:12px;overflow:hidden;`), c = add(M, 'canvas', `position:absolute;left:0;top:0;width:${w}px;height:${h}px;`);
    c.width = Math.round(w * DPR); c.height = Math.round(h * DPR); const g = c.getContext ? c.getContext('2d') : null; if (g) { g.scale(DPR, DPR); futDraw(g, F, w, h, lines); }
    const css = (p, col) => `position:absolute;box-sizing:border-box;left:${Math.round(p.bx - 23)}px;top:${Math.round(p.by - 23)}px;width:46px;height:46px;padding:0;border-radius:50%;border:3px solid #8a4a1e;background:${col};color:#2a2210;font:bold 16px/18px sans-serif;text-align:center;white-space:pre-line;`;
    add(M, 'div', css(F.pts[0], '#f7c9e0') + 'line-height:38px;font-size:24px;', '🚚');
    L.forEach((q, i) => { const n = num(i), t = `${futHIcon(futHouse(S.k, q.h))}${n ? '\n' + n : ''}`, st = css(F.pts[i + 1], n ? '#ffd84a' : '#fff') + (n ? '' : 'font-size:24px;line-height:38px;'); if (tap) btn(M, st, t, 'cel', S.in[i]).ariaLabel = `${name(q)}${n ? `, ${n}.` : ''}`; else add(M, 'div', st, t); });
  };
  U.title.textContent = S.futam ? '⏱️ FUTAM' : `🚚 KISZÁLLÍTÁS   💰 ${player.money} Ft`;
  if (S.ph === 'kozben') {
    const here = futK.k === rowAt; head(`ÚTON VAGY: MÉG ${futK.L.length} CÍM VAN HÁTRA.`, ...(here ? [['', 'FOLYTATOM ▶', 'folytat']] : []));
    for (const q of futK.L) line(`📦 ➜ ${futHIcon(futHouse(futK.k, q.h))} ${futHName(futHouse(futK.k, q.h))}`); if (!here) line(`A HÁZAK ITT VANNAK: ${rowName(futK.k)}`);
    btn(row(B, 'margin-top:8px;'), 'flex:1 1 200px;background:#5a6478;', futK.f ? 'ABBAHAGYOM' : 'ABBAHAGYOM, A TÖBBIT VIGYE A CICA', 'eleg');
  } else if (S.ph === 'rend') {
    const T = S.in.map((i) => S.L[i]), full = futSum(T); if (S.L.length) head(`MI FÉR BE? A CSOMAGTARTÓ: ${full} / ${FUT_SPACE}`, ['', 'ÚTVONAL ▶', 'utvonal']); else head('ELŐBB NYISS EGY BOLTOT EZEN A SORON: ONNAN VISZED A CSOMAGOKAT!');
    if (S.L.length) {
      const C = add(B, 'div', `display:grid;grid-template-columns:repeat(${FUT_SPACE},1fr);gap:4px;margin:6px 0;padding:4px;border-radius:10px;background:#3a4560;`), cells = T.flatMap((q) => Array(q.s).fill(bizOf(q.id))); for (let i = 0; i < FUT_SPACE; i++) add(C, 'div', `height:30px;border-radius:6px;text-align:center;font-size:20px;line-height:30px;${cells[i] ? `background:${cells[i].color};` : 'border:2px dashed rgba(255,255,255,.45);box-sizing:border-box;'}`, cells[i] ? cells[i].icon : '');
      const G = add(B, 'div', 'display:grid;grid-template-columns:repeat(auto-fit,minmax(min(160px,100%),1fr));gap:8px;'); S.L.forEach((q, i) => { const b = bizOf(q.id), on = S.in.includes(i), e = btn(G, `padding:4px;white-space:pre-line;font-size:15px;line-height:21px;border:3px solid ${on ? '#ffd84a' : 'transparent'};background:${on ? '#2f8f4a' : '#4a5570'};`, `${on ? '✔ ' : ''}${b.icon} ${b.label}\n➜ ${name(q)}\n${'🟧'.repeat(q.s)}  ${futPay(q.s)} Ft`, 'csomag', i); e.ariaLabel = `${b.label}, ${q.s} hely, ${futPay(q.s)} Ft, ide: ${name(q)}${on ? ', bent van' : ''}`; });
      if (S.L.length > S.in.length && S.in.length) line('AMI KINT MARAD, AZT A CICA VISZI KI.', 'font-size:14px;color:#d5dbe6;');
    }
    btn(row(B, 'margin-top:10px;'), 'flex:1 1 200px;background:#3f6fa8;', `⏱️ IDŐMÉRŐS FUTAM${fut.rec[S.k] ? `   🏆 ${futTime(fut.rec[S.k])}` : ''}`, 'futam');
  } else if (S.ph === 'ut') {
    const L = S.in.map((i) => S.L[i]), pos = (i) => S.ut.indexOf(S.in[i]), P = S.ut.map((i) => S.L[i]), txt = S.ut.length < S.in.length ? (S.ut.length ? 'ÉS AZTÁN HOVÁ?' : 'HOVÁ MÉSZ ELŐSZÖR? KOPPINTS!') : 'JÓ LESZ EZ A SORREND?';
    head(`${txt}${P.length ? `\nAZ UTAD: 🐾 ${futPaws(S.k, P)}` : ''}`, ['background:#5a6478;', '◀', 'vissza'], ['', 'INDULÁS ▶', 'indul']);
    map(L, [{ L: [0, ...S.ut.map((i) => S.in.indexOf(i) + 1)], col: '#ffb400', dash: [], w: 6 }], (i) => pos(i) + 1 || '', true);
    const cars = futCars(), R = row(B, 'margin-top:8px;'); for (const [id, t] of [[FUT_VAN, '🚐 KÖLCSÖN FURGON'], ...cars.map((v) => [v.id, `🚗 ${(SALON.find((q) => q.model === v.model) || SALON[0]).label}`])]) { const on = S.veh === id; btn(R, `flex:1 1 130px;border:3px solid ${on ? '#ffd84a' : 'transparent'};background:${on ? '#2f8f4a' : '#5a6478'};`, t, 'auto', id); }
  } else {
    const a = futPaws(S.k, S.L), b = futPaws(S.k, S.best), many = S.L.length > 1, short = a <= b, way = !many ? `AZ UTAD: 🐾 ${a}` : short ? `⭐ A LEGRÖVIDEBB UTAT VÁLASZTOTTAD: 🐾 ${a}` : `A TE UTAD 🟡: 🐾 ${a}   RÖVIDEBB ÚT 🟢: 🐾 ${b}`; head(`${S.futam ? `⏱️ AZ IDŐD: ${futTime(S.t)}   +${S.inc} Ft` : `MINDENT KIVITTÉL! ${S.L.length} CSOMAG: +${S.inc} Ft`}\n${way}`, ['', 'KÉSZ ✔', 'kesz']);
    if (S.futam) line(!S.old ? '🏆 EZ AZ ELSŐ REKORDOD!' : S.t < S.old ? `🏆 ÚJ REKORD! A RÉGI: ${futTime(S.old)}` : `🏆 A REKORDOD: ${futTime(S.old)}. PRÓBÁLD MEG ÚJRA!`, 'background:#ffd84a;color:#2a2210;');
    map(S.L, [{ L: [0, ...S.L.map((_, i) => i + 1)], col: '#ffb400', dash: [], w: 6 }, ...(many && !short ? [{ L: [0, ...S.best.map((q) => S.L.indexOf(q) + 1)], col: '#1f7a3c', dash: [9, 9], w: 4 }] : [])], (i) => i + 1, false);
    if (many && !short) line(`🟢 ${S.best.map((q, i) => `${i + 1}. ${futHIcon(futHouse(S.k, q.h))}`).join('  ➜  ')}`);
  }
  B.scrollTop = top; if (was) { const e = U.L.find((q) => q.fut === was); if (e && e.focus) e.focus({ preventScroll: true }); }
}
function futShow() { const U = futUi; if (!U.panel) return; releaseKeys(); navClear(); U.L = []; U.lockT = performance.now() + NAP_LOCK; U.on = true; futFill(); U.panel.armed = false; U.panel.style.display = 'flex'; U.body.scrollTop = 0; }
function openFut() {                                     // K / 🚚 a BOLTSOR csarnokában; a félbehagyott tervezés folytatódik
  const U = futUi; if (!U.panel || U.on || mapOpen || helpOpen() || bagOpen() || cheatOpen() || szepOpen() || napOpen() || player.list || !szepHall() || !futTown(rowAt)) return false;
  if (futK) futS = { ph: 'kozben', k: futK.k, futam: futK.f, msg: '' }; else if (!futS || futS.k !== rowAt || (futS.ph !== 'rend' && futS.ph !== 'ut') || (!futS.futam && (!futS.L.length || futS.L.some((q) => !bizHas(q.id))))) futS = futNew(rowAt);
  if (futS.veh && futS.veh !== FUT_VAN && !futCars().some((v) => v.id === futS.veh)) futS.veh = FUT_VAN; futS.msg = ''; futShow(); soundPlay('disz'); return true;
}
function closeFut() { if (!futUi.on || !futUi.panel) return; futUi.on = false; futUi.panel.style.display = 'none'; if (typeof document !== 'undefined' && document.activeElement && document.activeElement.blur) document.activeElement.blur(); }
function futKey(e) {                                     // igaz, ha a kiszállításé volt a billentyű (nyitva mindent elnyel); nyilak: a következő gomb, E: megnyomja
  const plain = !e.ctrlKey && !e.metaKey && !e.altKey, v = (e.key === 'k' || e.key === 'K') && plain && !e.repeat, U = futUi;
  if (!U.on) return v ? openFut() : false; if (!plain) return true; if (v || e.key === 'Escape') { closeFut(); return true; }
  const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key], i = U.L.indexOf(document.activeElement);
  if (d && U.L.length) { const q = U.L[i < 0 ? (d > 0 ? 0 : U.L.length - 1) : (i + d + U.L.length) % U.L.length]; if (q.focus) q.focus(); if (e.preventDefault) e.preventDefault(); }
  else if ((e.key === 'e' || e.key === 'E') && !e.repeat && i >= 0) U.L[i].onclick();
  return true;
}
function initFutUi() { const S = panelShell(closeFut, 'Nincs késés: annyi időd van, amennyit szeretnél'); if (S) Object.assign(futUi, { on: false, panel: S.panel, body: S.body, title: S.title }); }
