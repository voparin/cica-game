'use strict';
// Kliens-modul (a game.js-ből kivágva; az index.html-ben a game.js ELŐTT töltődik, közös globális tér). Betöltéskor csak definiál.
// ===== Kezek (ADR-0038): a játékos karja látszik, és munka közben mozog =====
// player.act = { k, t }: egy rövid mozdulat (startAct); a folyamatos munkák (szövés, íróasztal, ugrálás) az állapotból jönnek.
// A póz { k, u }: u 0..1 a mozdulat előrehaladása (folyamatosnál az idő), a drawPerson a `pose` argumentuma.
const ACT_T = { dig: 1.2, water: 1.2, harvest: 1.0, feed: 1.0, collect: 0.9, build: 1.1, shelf: 0.7, pay: 0.8 };
function startAct(k) { if (ACT_T[k]) player.act = { k, t: time }; }
function playerPose() {
  const a = player.act;
  if (a && time - a.t >= 0 && time - a.t < ACT_T[a.k]) return { k: a.k, u: (time - a.t) / ACT_T[a.k] };
  if (player.bounce != null) return { k: 'up', u: time };
  const r = player.inHouse;
  if (r && player.sitting != null && r.room) {
    if (r.room.work === 'gyar' && player.weave.kind) return { k: 'weave', u: time };
    if (r.room.work === 'iroda') return { k: 'type', u: time };
  }
  return null;
}
function npcPose(n) {
  if (n.act === 'valaszt') return { k: 'shelf', u: (time * 0.6 + n.x * 0.01) % 1 };
  if (n.act === 'szov') return { k: 'weave', u: time + n.x * 0.1 };
  if (n.item === 'kassza') return { k: 'type', u: time };
  return null;
}
// a két kéz helye a láb (0,0) pontjához képest; r = jobb, l = bal (képernyő-oldalak)
function armsFor(pose) {
  const rest = { l: [-9, -6], r: [9, -6] };
  if (!pose) return rest;
  const u = pose.u, S = Math.sin;
  switch (pose.k) {
    case 'dig': { const d = Math.abs(S(u * Math.PI * 3)); return { l: [-5, -6 + 12 * d], r: [5, -6 + 12 * d] }; }              // vetés: a kezek a földbe nyúlnak
    case 'water': return { l: [-9, -6], r: [16, -16 + 3 * S(u * 10)], tool: 'can' };                                       // öntözés: kanna a kézben
    case 'harvest': { const d = S(u * Math.PI); return { l: [-6, -6 + 11 * d - 14 * u * u], r: [6, -6 + 11 * d - 14 * u * u] }; }   // aratás: lehajol, felhúz
    case 'feed': return { l: [-9, -6], r: [12 + 6 * S(u * 16), -13 + 2 * S(u * 8)], tool: 'seed' };                          // etetés: szórás
    case 'collect': { const d = S(u * Math.PI); return { l: [-7, -6 + 9 * d], r: [7, -6 + 9 * d] }; }                         // gyűjtés: két kézzel
    case 'build': { const d = Math.abs(S(u * Math.PI * 5)); return { l: [-7, -4 + 8 * d], r: [7, -4 + 8 * d] }; }            // homokvár: paskolás
    case 'shelf': { const d = S(u * Math.PI); return { l: [-9, -6], r: [10 + 2 * d, -6 - 20 * d] }; }                        // polcról vesz: felnyúl
    case 'pay': { const d = S(u * Math.PI); return { l: [-9, -6], r: [10 + 8 * d, -8 - 5 * d], tool: 'coin' }; }              // fizet: nyújtja a pénzt
    case 'weave': return { l: [-8, -9 + 5 * S(u * 9)], r: [8, -9 - 5 * S(u * 9)] };                                       // szövés: váltakozó kezek
    case 'type': return { l: [-6, -7 + 2 * S(u * 14)], r: [6, -7 - 2 * S(u * 14 + 1)] };                                  // gépelés: gyors kezek
    case 'up': return { l: [-10, -26 + 4 * S(u * 12)], r: [10, -26 - 4 * S(u * 12)] };                                      // ugrálás: karok fent
  }
  return rest;
}
// kidolgozott kar: váll → könyök → csukló, ujjas felkar (a ruha színe), bőrszínű alkar, mandzsetta és kéz hüvelykujjal.
// A koordináták a hívó vásznán értendők; side −1 = bal, +1 = jobb (a könyök kifelé hajlik)
const ARM_MAX = 17;                                      // a kar valódi hossza (váll → tenyér, px): távolabbra nem nyúlik
function armTo(sx, sy, hx, hy, sleeve, side) {              // visszaadja a tenyér tényleges helyét (a kézben lévő dolog oda kerül)
  const far = Math.hypot(hx - sx, hy - sy); if (far > ARM_MAX) { hx = sx + (hx - sx) * ARM_MAX / far; hy = sy + (hy - sy) * ARM_MAX / far; }
  const dx = hx - sx, dy = hy - sy, d = Math.hypot(dx, dy) || 0.001, L = Math.max(7.5, d * 0.56);
  const bend = Math.sqrt(Math.max(0, L * L - d * d / 4)), nx = -dy / d, ny = dx / d, sg = (nx * side >= 0 ? 1 : -1);
  const ex = (sx + hx) / 2 + nx * bend * sg * 0.6, ey = (sy + hy) / 2 + ny * bend * sg * 0.6;   // a könyök: a felezőpont kifelé tolva
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.strokeStyle = '#d9b88e'; ctx.lineWidth = 3.4; ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(hx, hy); ctx.stroke();      // alkar
  ctx.strokeStyle = sleeve; ctx.lineWidth = 4.4; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(ex, ey); ctx.stroke();           // ujjas felkar
  const wx = ex + (hx - ex) * 0.35, wy = ey + (hy - ey) * 0.35;
  ctx.strokeStyle = sleeve; ctx.lineWidth = 4.4; ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(wx, wy); ctx.stroke();            // a hosszú ujj az alkar elejéig
  ctx.fillStyle = '#e8c9a0'; ctx.beginPath(); ctx.arc(hx, hy, 2.9, 0, Math.PI * 2); ctx.fill();                                   // tenyér
  ctx.beginPath(); ctx.arc(hx + side * 1.9, hy - 1.7, 1.3, 0, Math.PI * 2); ctx.fill();                                           // hüvelykujj
  ctx.strokeStyle = 'rgba(120,80,50,0.55)'; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.arc(hx, hy, 2.9, 0.3, Math.PI * 1.1); ctx.stroke();   // ujjak vonala
  ctx.lineCap = 'butt'; ctx.lineJoin = 'miter';
  return { x: hx, y: hy };
}
function drawArms(top, pose) {                          // a drawPerson (0,0)-ra fordított vásznán
  if (pose && pose.k === 'hide') return;                // az ülő / célzott kezeket a hívó rajzolja
  const A = armsFor(pose);
  armTo(-6, -15, A.l[0], A.l[1], top, -1); armTo(6, -15, A.r[0], A.r[1], top, 1);
  if (A.tool === 'can') { ctx.fillStyle = '#4f8fcf'; ctx.fillRect(A.r[0] - 3, A.r[1] - 3, 9, 7); ctx.fillRect(A.r[0] + 5, A.r[1] - 5, 5, 2); ctx.fillStyle = '#5ab8f0'; ctx.beginPath(); ctx.arc(A.r[0] + 11, A.r[1] + 1, 1.5, 0, Math.PI * 2); ctx.fill(); }
  else if (A.tool === 'seed') { ctx.fillStyle = '#f0d060'; for (let i = 0; i < 4; i++) ctx.fillRect(A.r[0] + 3 + i * 2.5, A.r[1] + 2 + (i % 2) * 3, 1.5, 1.5); }
  else if (A.tool === 'coin') { ctx.fillStyle = '#ffd33a'; ctx.beginPath(); ctx.arc(A.r[0] + 3, A.r[1] - 1, 3, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = '#b8860b'; ctx.lineWidth = 1; ctx.stroke(); }
}
function drawPerson(sx, sy, a, color, name, holding, _eat, outfit, pose) {
  drawShadow(sx, sy, 10, 5);
  const has = c => !!outfit && outfit.indexOf(c) >= 0, K = id => CLOTHES[id].color;
  ctx.save(); ctx.translate(sx, sy);
  if (has('n')) { ctx.fillStyle = K('nadrag'); ctx.fillRect(-5, -3, 4, 8); ctx.fillRect(1, -3, 4, 8); }                // nadrág: két láb
  if (has('z')) { ctx.fillStyle = K('zokni'); ctx.fillRect(-5, 3, 4, 3); ctx.fillRect(1, 3, 4, 3); }                  // zokni: a lábfejen
  const bath = has('f'), SK = '#e8c9a0', coat = has('c'), top = bath ? SK : coat ? K('kabat') : has('p') ? K('pulover') : (color || '#2f6fd0');
  if (bath) { ctx.fillStyle = SK; ctx.fillRect(-5, -3, 4, 9); ctx.fillRect(1, -3, 4, 9); }                              // fürdőruha: csupasz lábak
  ctx.fillStyle = top; ctx.beginPath(); ctx.ellipse(0, -10, coat ? 8.5 : 7, 11, 0, 0, Math.PI * 2); ctx.fill();   // törzs/kabát
  if (bath) { ctx.fillStyle = '#ff6f9f'; ctx.fillRect(-6, -15, 12, 5); ctx.fillStyle = '#2fb8d8'; ctx.fillRect(-6.5, -4, 13, 6); ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.fillRect(-6, -13, 12, 1); }   // fürdőruha: felső + alsó
  if (has('p')) { ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.fillRect(-6, -9, 12, 2); }                              // pulóver: csík
  if (coat) { ctx.fillStyle = '#f4e4a0'; for (const y of [-14, -9, -4]) ctx.fillRect(-1, y, 2, 2); }                  // kabát: gombok
  drawArms(top, pose);                                                                                          // karok és kezek (ADR-0038)
  ctx.fillStyle = '#e8c9a0'; ctx.beginPath(); ctx.arc(0, -22, 6, 0, Math.PI * 2); ctx.fill();                       // fej
  ctx.fillStyle = '#3a2d22'; ctx.fillRect(Math.cos(a) * 3 - 2, -24 + Math.sin(a) * 2, 4, 2);                        // nézési jelzés
  if (has('s')) { ctx.fillStyle = K('sapka'); ctx.beginPath(); ctx.arc(0, -24, 6.6, Math.PI, 0); ctx.fill(); ctx.fillRect(-6.6, -25, 13.2, 2.5); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(0, -31, 2.2, 0, Math.PI * 2); ctx.fill(); }   // sapka + bojt
  if (has('k') && !(pose && pose.k === 'hide')) { ctx.fillStyle = K('kesztyu'); for (const x of [-9, 9]) { ctx.beginPath(); ctx.arc(x, -8, 2.6, 0, Math.PI * 2); ctx.fill(); } }   // kesztyű: két kéz
  ctx.restore();
  if (holding) drawItem(sx + 12, sy - 8, holding);  // a kézben tartott tárgy
  nameTag(sx, sy, name);
}
// evő kezek (a játékos és az NPC-k is): az egyik kéz a tányér mellett pihen, a másik a tányér és a száj közt jár.
// (x, y) = a láb pontja, (px, py) = a tányér közepe, p = az evés haladása (null = most nem eszik); food = a kézben tartott étel (üresen: kanál)
function drawEatArms(x, y, px, py, p, col, food) {
  const q = p == null ? { lift: 0, scale: 1, crumbs: 0 } : eatPose(p), act = px < x - 4 ? -1 : 1, sy = y - 14;
  const nx = px + act * 7, ny = py - 2, mx = x + act * 3, my = y - 18;                                  // a tányér széle és a száj
  armTo(x - act * 6, sy, px - act * 12, py + 1, col, -act);
  const h = armTo(x + act * 6, sy, nx + (mx - nx) * q.lift, ny + (my - ny) * q.lift, col, act);
  if (food) { if (q.scale > 0) { ctx.save(); ctx.translate(h.x - act * 2, h.y - 4); ctx.scale(q.scale * 0.8, q.scale * 0.8); drawItem(0, 0, food); ctx.restore(); } }
  else {                                                 // kanál: a tányér, illetve a száj felé mutat
    const tx = h.x - act * 6, ty = h.y - 1 + 3 * (1 - q.lift);
    ctx.strokeStyle = '#d5d8de'; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.moveTo(h.x, h.y); ctx.lineTo(tx, ty); ctx.stroke();
    ctx.fillStyle = '#d5d8de'; ctx.beginPath(); ctx.ellipse(tx, ty, 2.6, 1.8, 0, 0, Math.PI * 2); ctx.fill();
  }
  if (q.crumbs > 0) {                                    // a szájtól lehulló morzsák
    ctx.fillStyle = '#e3b768';
    for (let i = 0; i < 5; i++) ctx.fillRect(x - 6 + i * 3 + (i - 2) * 2 * q.crumbs, y - 19 + (8 + (i * 7) % 5) * q.crumbs, 2, 2);
  }
}
// egy jármű-lokális pontot (lx = menetirány, ly = oldal, lz = magasság) a képernyő-horgonyhoz
// képez: a szöggel a VILÁGBAN forgat, majd izometriába vetít – így a jármű a talajon fekszik (nem dől)
function vehPt(sx, sy, a, lx, ly, lz = 0) {
  const c = Math.cos(a), s = Math.sin(a);
  const wx = lx * c - ly * s, wy = lx * s + ly * c;     // elforgatott világ-eltolás
  return [sx + (wx - wy) * ISO_X, sy + (wx + wy) * ISO_Y - lz];
}
function fillPoly(pts, fill) { ctx.fillStyle = fill; ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.closePath(); ctx.fill(); }

// ===== Lányos autómodellek (kabrió, bogár, kupé, kisbusz, limuzin) =====
// Mind a VEH_BODY.auto (120×60) testén belül marad, ugyanazzal a vehPt-vetítéssel; nincs véletlen
// (a díszek a karosszéria színéből / fix puha színekből), modellenként ≲ 50 rajzművelet.
const CAR_GLASS = 'rgba(190,224,255,0.78)', CAR_SOFT = '#ffd6e8', CAR_HOT = '#ff5fa2';
function carHeart(x, y, r, col) {                       // lapos szív-matrica (képernyő-koordinátában)
  ctx.fillStyle = col; ctx.beginPath();
  ctx.moveTo(x, y + r * 0.9);
  ctx.bezierCurveTo(x - r * 1.5, y - r * 0.1, x - r * 0.7, y - r * 1.2, x, y - r * 0.4);
  ctx.bezierCurveTo(x + r * 0.7, y - r * 1.2, x + r * 1.5, y - r * 0.1, x, y + r * 0.9);
  ctx.closePath(); ctx.fill();
}
function carFlower(x, y, r, petal, center) {            // ötszirmú virág: szirmok egy úton, középpont
  ctx.fillStyle = petal; ctx.beginPath();
  for (let k = 0; k < 5; k++) {
    const t = k * Math.PI * 2 / 5 - Math.PI / 2, px = x + Math.cos(t) * r * 0.9, py = y + Math.sin(t) * r * 0.9;
    ctx.moveTo(px + r * 0.6, py); ctx.arc(px, py, r * 0.6, 0, Math.PI * 2);
  }
  ctx.fill();
  ctx.fillStyle = center; ctx.beginPath(); ctx.arc(x, y, r * 0.45, 0, Math.PI * 2); ctx.fill();
}
function carBow(x, y, s, col) {                         // masni: két háromszög + csomó
  ctx.fillStyle = col; ctx.beginPath();
  ctx.moveTo(x, y); ctx.lineTo(x - s * 1.7, y - s); ctx.lineTo(x - s * 1.7, y + s); ctx.closePath();
  ctx.moveTo(x, y); ctx.lineTo(x + s * 1.7, y - s); ctx.lineTo(x + s * 1.7, y + s); ctx.closePath();
  ctx.fill();
  ctx.fillStyle = shade(col, 0.25); ctx.beginPath(); ctx.arc(x, y, s * 0.55, 0, Math.PI * 2); ctx.fill();
}
// melyik oldal (+1 = +y, -1 = -y) van közelebb a kamerához (lejjebb a képernyőn)
function carNear(P, hw) { return P(0, hw, 0)[1] >= P(0, -hw, 0)[1] ? 1 : -1; }
// kerekek az adott oldalon (ly előjele = side); sparkle: csillogó kerékagy
function carWheels(P, xs, ly, side, sparkle) {
  for (const lx of xs) {
    const w = P(lx, ly * side, 3);
    ctx.fillStyle = '#1b1b22'; ctx.beginPath(); ctx.ellipse(w[0], w[1], 10, 7, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = sparkle ? '#fff' : '#e6e6ee'; ctx.beginPath(); ctx.ellipse(w[0], w[1], 4.5, 3.2, 0, 0, Math.PI * 2); ctx.fill();
    if (sparkle) {                                      // csillag-szikra a kerékagyon
      ctx.strokeStyle = '#ff9ccb'; ctx.lineWidth = 1.2; ctx.beginPath();
      ctx.moveTo(w[0] - 7, w[1]); ctx.lineTo(w[0] + 7, w[1]); ctx.moveTo(w[0], w[1] - 5); ctx.lineTo(w[0], w[1] + 5);
      ctx.moveTo(w[0] - 4, w[1] - 3); ctx.lineTo(w[0] + 4, w[1] + 3); ctx.moveTo(w[0] - 4, w[1] + 3); ctx.lineTo(w[0] + 4, w[1] - 3);
      ctx.stroke();
    }
  }
}
// téglatest-oldalfalak távolról közelre rendezve (a magas testnél is helyes takarás); deco(fal) az adott fal
// után rajzol: fal.W(u, z) a fal mentén (u 0..1) és magasságban (z) ad képernyőpontot, fal.n = 'l'|'r'|'f'|'b'
function carBox(P, cx, lx, wy, z0, z1, col, deco) {
  const walls = [
    { n: 'l', a: [cx + lx, -wy], b: [cx - lx, -wy], d: 0.1 },
    { n: 'f', a: [cx + lx, -wy], b: [cx + lx, wy], d: 0.18 },
    { n: 'b', a: [cx - lx, -wy], b: [cx - lx, wy], d: 0.34 },
    { n: 'r', a: [cx + lx, wy], b: [cx - lx, wy], d: 0.26 },
  ];
  for (const w of walls) { w.W = (u, z) => P(w.a[0] + (w.b[0] - w.a[0]) * u, w.a[1] + (w.b[1] - w.a[1]) * u, z); w.sy = w.W(0.5, (z0 + z1) / 2)[1]; }
  walls.sort((p, q) => p.sy - q.sy);
  for (const w of walls) { fillPoly([w.W(0, z0), w.W(1, z0), w.W(1, z1), w.W(0, z1)], shade(col, w.d)); if (deco) deco(w); }
}
function carLid(P, cx, lx, wy, z, col) { fillPoly([P(cx + lx, -wy, z), P(cx + lx, wy, z), P(cx - lx, wy, z), P(cx - lx, -wy, z)], col); }
function carLights(P, hl, hw, z) {                      // fényszórók az orron
  ctx.fillStyle = '#fff';
  for (const ly of [-hw * 0.6, hw * 0.6]) { const w = P(hl, ly, z); ctx.fillRect(w[0] - 2.5, w[1] - 2.5, 5, 5); }
}

// KABRIÓ: nyitott utastér, rózsaszín ülések, szív-matrica az oldalán, masni a motorháztetőn
function carKabrio(P, col, hl, hw) {
  const BELT = 20, near = carNear(P, hw);
  carWheels(P, [hl * 0.6, -hl * 0.6], hw + 2, -near, false);
  carBox(P, 0, hl, hw, 0, BELT, col, w => { if (w.n === 'l' || w.n === 'r') { const h = w.W(0.5, BELT * 0.5); carHeart(h[0], h[1], 5, '#fff'); } });
  carWheels(P, [hl * 0.6, -hl * 0.6], hw + 2, near, false);
  carLid(P, 0, hl, hw, BELT, col);
  fillPoly([P(hl, -hw, BELT), P(hl, hw, BELT), P(hl * 0.35, hw * 0.9, BELT + 6), P(hl * 0.35, -hw * 0.9, BELT + 6)], shade(col, -0.06));   // motorháztető
  fillPoly([P(-hl, -hw, BELT), P(-hl, hw, BELT), P(-hl * 0.35, hw * 0.9, BELT + 5), P(-hl * 0.35, -hw * 0.9, BELT + 5)], shade(col, 0.05)); // csomagtartó
  fillPoly([P(hl * 0.32, -hw * 0.8, BELT + 6), P(hl * 0.32, hw * 0.8, BELT + 6), P(-hl * 0.32, hw * 0.8, BELT + 5), P(-hl * 0.32, -hw * 0.8, BELT + 5)], '#8a4a66');   // nyitott utastér
  ctx.fillStyle = CAR_SOFT;                             // két rózsaszín ülés
  for (const lx of [hl * 0.12, -hl * 0.12]) { const s0 = P(lx, 0, BELT + 10); ctx.beginPath(); ctx.ellipse(s0[0], s0[1], 7, 5, 0, 0, Math.PI * 2); ctx.fill(); }
  fillPoly([P(hl * 0.34, -hw * 0.8, BELT + 6), P(hl * 0.34, hw * 0.8, BELT + 6), P(hl * 0.22, hw * 0.7, BELT + 20), P(hl * 0.22, -hw * 0.7, BELT + 20)], CAR_GLASS);   // szélvédő
  carLights(P, hl, hw, BELT * 0.6);
  const b = P(hl * 0.66, 0, BELT + 5); carBow(b[0], b[1], 4, '#fff');
}

// BOGÁR: kerek, kupolás tető (egymásra rakott, szűkülő ellipszis-gyűrűk), virág a motorháztetőn
function carBogar(P, col, hl, hw) {
  const ring = (rx, ry, z) => { const pts = []; for (let k = 0; k < 14; k++) { const t = k * Math.PI * 2 / 14; pts.push(P(Math.cos(t) * rx, Math.sin(t) * ry, z)); } return pts; };
  const near = carNear(P, hw);
  carWheels(P, [hl * 0.55, -hl * 0.55], hw * 0.88 + 2, -near, false);
  const levels = [[0.95, 0.92, 0, 0.3], [0.97, 0.94, 7, 0.18], [0.92, 0.9, 14, 0.08], [0.84, 0.8, 20, 0], [0.7, 0.62, 26, -0.08]];
  for (const [fx, fy, z, d] of levels) fillPoly(ring(hl * fx, hw * fy, z), shade(col, d));
  carWheels(P, [hl * 0.55, -hl * 0.55], hw * 0.88 + 2, near, false);
  fillPoly(ring(hl * 0.5, hw * 0.5, 33), shade(col, -0.18));                       // kupola teteje
  fillPoly([P(hl * 0.36, -hw * 0.42, 24), P(hl * 0.36, hw * 0.42, 24), P(hl * 0.18, hw * 0.34, 32), P(hl * 0.18, -hw * 0.34, 32)], CAR_GLASS);   // szélvédő
  fillPoly([P(-hl * 0.3, -hw * 0.4, 24), P(-hl * 0.3, hw * 0.4, 24), P(-hl * 0.16, hw * 0.3, 31), P(-hl * 0.16, -hw * 0.3, 31)], 'rgba(150,180,215,0.7)'); // hátsó ablak
  ctx.fillStyle = '#fff';                                                          // kerek fényszórók
  for (const ly of [-hw * 0.55, hw * 0.55]) { const w = P(hl * 0.92, ly, 14); ctx.beginPath(); ctx.arc(w[0], w[1], 3.2, 0, Math.PI * 2); ctx.fill(); }
  const f = P(hl * 0.62, 0, 22); carFlower(f[0], f[1], 5, '#fff', '#ffd84a');       // virág a motorháztetőn
}

// KUPÉ: alacsony, ívelt (lépcsőzetesen szűkülő) tető, csillogó kerékagy, versenycsík
function carKupe(P, col, hl, hw) {
  const BELT = 14, near = carNear(P, hw), W2 = hw * 0.95, xs = [hl * 0.62, -hl * 0.62];
  carWheels(P, xs, W2 + 2, -near, true);
  carBox(P, 0, hl, W2, 0, BELT, col, w => { if (w.n === 'l' || w.n === 'r') { const h = w.W(0.4, BELT * 0.5); carHeart(h[0], h[1], 4, '#fff'); } });
  carWheels(P, xs, W2 + 2, near, true);
  carLid(P, 0, hl, W2, BELT, col);
  fillPoly([P(hl, -W2 * 0.18, BELT), P(hl, W2 * 0.18, BELT), P(hl * 0.3, W2 * 0.18, BELT + 4), P(hl * 0.3, -W2 * 0.18, BELT + 4)], CAR_SOFT);   // csík a motorháztetőn
  const glass = '#cfe6fb';
  carBox(P, -hl * 0.1, hl * 0.4, W2 * 0.82, BELT, 20, glass);
  carBox(P, -hl * 0.14, hl * 0.3, W2 * 0.66, 20, 25, glass);
  carBox(P, -hl * 0.18, hl * 0.2, W2 * 0.5, 25, 28, col);
  carLid(P, -hl * 0.18, hl * 0.2, W2 * 0.5, 28, shade(col, -0.12));
  carLights(P, hl, W2, BELT * 0.55);
}

// KISBUSZ: magas és hosszú, ablaksor az oldalán, virágmintás oldal és tető
function carBusz(P, col, hl, hw) {
  const H = 44, Y = hw * 0.95, near = carNear(P, hw), xs = [hl * 0.6, -hl * 0.6];
  carWheels(P, xs, Y + 2, -near, false);
  carBox(P, 0, hl, Y, 0, H, col, w => {
    if (w.n === 'l' || w.n === 'r') {
      for (let k = 0; k < 4; k++) fillPoly([w.W(0.1 + k * 0.215, 24), w.W(0.28 + k * 0.215, 24), w.W(0.28 + k * 0.215, 37), w.W(0.1 + k * 0.215, 37)], CAR_GLASS);   // ablaksor
      for (let k = 0; k < 3; k++) { const f = w.W(0.2 + k * 0.3, 12); carFlower(f[0], f[1], 4.5, k === 1 ? CAR_SOFT : '#fff', '#ffd84a'); }   // virágminta az ajtó alatt
    } else if (w.n === 'f') fillPoly([w.W(0.1, 22), w.W(0.9, 22), w.W(0.9, 37), w.W(0.1, 37)], CAR_GLASS);                                      // szélvédő
    else fillPoly([w.W(0.15, 24), w.W(0.85, 24), w.W(0.85, 36), w.W(0.15, 36)], 'rgba(150,180,215,0.7)');                                          // hátsó ablak
  });
  carWheels(P, xs, Y + 2, near, false);
  carLid(P, 0, hl, Y, H, shade(col, -0.12));
  const r = P(-hl * 0.1, 0, H); carFlower(r[0], r[1], 7, '#fff', '#ffd84a');          // nagy virág a tetőn
  carLights(P, hl, Y, 12);
}

// LIMUZIN: hosszú, alacsony, sötétített ablakok, szív-díszek sora az oldalán
function carLimuzin(P, col, hl, hw) {
  const Y = hw * 0.8, BELT = 16, near = carNear(P, hw), xs = [hl * 0.68, -hl * 0.68];
  carWheels(P, xs, Y + 2, -near, false);
  carBox(P, 0, hl, Y, 0, BELT, col, w => {
    if (w.n === 'l' || w.n === 'r') {
      for (let k = 0; k < 3; k++) { const h = w.W(0.25 + k * 0.25, 8); carHeart(h[0], h[1], 3.6, '#fff'); }                                       // szív-díszek
      fillPoly([w.W(0, 12.5), w.W(1, 12.5), w.W(1, 14), w.W(0, 14)], CAR_SOFT);                                                              // díszcsík
    }
  });
  carWheels(P, xs, Y + 2, near, false);
  carLid(P, 0, hl, Y, BELT, col);
  const tint = '#3b2a4d';
  carBox(P, -hl * 0.04, hl * 0.62, Y * 0.84, BELT, 28, col, w => {
    if (w.n === 'l' || w.n === 'r') for (let k = 0; k < 3; k++) fillPoly([w.W(0.04 + k * 0.32, 18), w.W(0.3 + k * 0.32, 18), w.W(0.3 + k * 0.32, 26), w.W(0.04 + k * 0.32, 26)], tint);   // sötétített ablakok
    else fillPoly([w.W(0.1, 18), w.W(0.9, 18), w.W(0.9, 26), w.W(0.1, 26)], tint);
  });
  carLid(P, -hl * 0.04, hl * 0.62, Y * 0.84, 28, shade(col, -0.1));
  const h = P(hl * 0.8, 0, BELT + 1); carHeart(h[0], h[1], 4, '#fff');                // szív a motorháztetőn
  carLights(P, hl, Y, 8);
}

const CAR_DRAW = { kabrio: carKabrio, bogar: carBogar, kupe: carKupe, busz: carBusz, limuzin: carLimuzin };
// autó: lányos modellek (model: 'kabrio'|'bogar'|'kupe'|'busz'|'limuzin'; ismeretlen/hiányzó = kabrió),
// a talajon, menetirányba forgatva (nem dől)
function drawCarSprite(sx, sy, a, color, name, model) {
  const col = color || '#d42020', draw = Object.prototype.hasOwnProperty.call(CAR_DRAW, model) ? CAR_DRAW[model] : carKabrio;
  drawShadow(sx, sy, 46, 22);
  draw((lx, ly, lz) => vehPt(sx, sy, a, lx, ly, lz), col, 60, 30);
  nameTag(sx, sy, name);
}
// ló: a talajon álló, menetirányba forgatott test (nem dől); lábak, nyak+fej, farok. ~2×
// ló (Szilaj-szerű): ívelt nyak, fej orral, lobogó sörény + farok, 4 láb ügetés-animációval
function drawHorseSprite(sx, sy, a, color, name, flags) {
  flags = flags || {};
  const LEN = 104, WID = 40, Z = 36, col = color || '#c08a4a';   // meleg, Szilaj-szerű tónus
  const mane = '#5a3a1e';                                         // sötét sörény/farok
  drawShadow(sx, sy, 38, 18);
  const P = (lx, ly, lz) => vehPt(sx, sy, a, lx, ly, lz);
  const ph = flags.moving === false ? 0 : (time * 7);            // ügetés-fázis (állóban nincs lépés)
  const amp = flags.moving === false ? 0 : 1;
  // 4 láb: átlós párok ellenfázisban (ügetés), a lépéskor előre-hátra leng
  ctx.strokeStyle = shade(col, 0.35); ctx.lineWidth = 6;
  const legs = [[LEN * 0.32, -WID / 2, 0], [LEN * 0.32, WID / 2, Math.PI], [-LEN * 0.34, -WID / 2, Math.PI], [-LEN * 0.34, WID / 2, 0]];
  for (const [lx, ly, pp] of legs) {
    const swing = Math.sin(ph + pp) * 8 * amp, lift = Math.max(0, Math.sin(ph + pp)) * 5 * amp;
    const foot = P(lx + swing, ly, lift), hip = P(lx, ly, Z * 0.62);
    ctx.beginPath(); ctx.moveTo(foot[0], foot[1]); ctx.lineTo(hip[0], hip[1]); ctx.stroke();
  }
  // test (izmos törzs: felső lap + oldal)
  fillPoly([P(LEN / 2, -WID / 2, Z), P(LEN / 2, WID / 2, Z), P(-LEN / 2, WID / 2, Z), P(-LEN / 2, -WID / 2, Z)], col);
  fillPoly([P(LEN / 2, WID / 2, Z * 0.55), P(-LEN / 2, WID / 2, Z * 0.55), P(-LEN / 2, WID / 2, Z), P(LEN / 2, WID / 2, Z)], shade(col, 0.22));
  fillPoly([P(LEN / 2, -WID / 2, Z * 0.55), P(LEN / 2, WID / 2, Z * 0.55), P(LEN / 2, WID / 2, Z), P(LEN / 2, -WID / 2, Z)], shade(col, 0.12));   // mellkas eleje
  // ívelt nyak (a törzs elejétől felfelé-előre) + fej orral
  const base = P(LEN * 0.42, 0, Z), withers = P(LEN * 0.5, 0, Z + 18), poll = P(LEN * 0.66, 0, Z + 22), head = P(LEN * 0.78, 0, Z + 14), muzzle = P(LEN * 0.9, 0, Z + 6);
  ctx.strokeStyle = col; ctx.lineWidth = 13; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(base[0], base[1]); ctx.lineTo(withers[0], withers[1]); ctx.lineTo(poll[0], poll[1]); ctx.stroke();   // ívelt nyak
  ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(poll[0], poll[1]); ctx.lineTo(head[0], head[1]); ctx.lineTo(muzzle[0], muzzle[1]); ctx.stroke();   // fej + orr
  ctx.lineCap = 'butt';
  // fülek
  ctx.fillStyle = col; const ear = P(LEN * 0.64, 0, Z + 30); ctx.beginPath(); ctx.moveTo(ear[0] - 3, ear[1]); ctx.lineTo(ear[0], ear[1] - 7); ctx.lineTo(ear[0] + 3, ear[1]); ctx.closePath(); ctx.fill();
  // sörény (a nyak ívén végig, lobog)
  ctx.strokeStyle = mane; ctx.lineWidth = 4;
  for (let k = 0; k <= 4; k++) { const u = k / 4, mx = base[0] + (poll[0] - base[0]) * u, my = base[1] + (poll[1] - base[1]) * u; ctx.beginPath(); ctx.moveTo(mx, my); ctx.lineTo(mx - 4, my + 7 + Math.sin(ph + k) * 2 * amp); ctx.stroke(); }
  // farok (hátul, lobogó)
  const t0 = P(-LEN / 2, 0, Z), t1 = P(-LEN * 0.74, Math.sin(ph) * 3 * amp, Z * 0.2);
  ctx.strokeStyle = mane; ctx.lineWidth = 7; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(t0[0], t0[1]); ctx.quadraticCurveTo((t0[0] + t1[0]) / 2 - 6, (t0[1] + t1[1]) / 2, t1[0], t1[1]); ctx.stroke(); ctx.lineCap = 'butt';
  nameTag(sx, sy, name);
}
// fa evezős csónak (VEH_BODY.csonak: 68×28): halvány vízgyűrű árnyék helyett, hullám mögötte menet közben, test (palánk +
// belső), ülőpad, két evező; lágy ringás az időből (seed: a hely szerinti fáziseltolás, hogy ne egyszerre ringjanak)
function boatBob(seed) { return Math.sin(time * 2.1 + (seed || 0)) * 1.6; }
function drawBoatSprite(sx, sy, a, color, name, flags) {
  flags = flags || {};
  const LEN = 68, WID = 28, Z = 9, wood = '#9a6a3c', trim = color || '#e07aa8', seed = flags.seed || 0;
  const bob = boatBob(seed), roll = Math.sin(time * 1.7 + seed * 1.3) * 1.2;
  const P = (lx, ly, lz) => vehPt(sx, sy, a, lx, ly, lz + bob + (ly > 0 ? roll : -roll) * 0.5);
  const W0 = (lx, ly) => vehPt(sx, sy, a, lx, ly, 0);
  ctx.save(); ctx.globalAlpha = 0.35; ctx.strokeStyle = '#e8f6ff'; ctx.lineWidth = 2;   // vízgyűrű
  ctx.beginPath(); ctx.ellipse(sx, sy + 2, 40 + bob, 20 + bob * 0.5, 0, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
  if (flags.moving) {                                                  // hullám (V alakú nyom) a tat mögött
    ctx.save(); ctx.globalAlpha = 0.5; ctx.strokeStyle = '#f4fbff'; ctx.lineWidth = 2;
    const ph = (time * 3) % 1;
    for (let k = 0; k < 3; k++) {
      const u = (k + ph) / 3, back = -LEN / 2 - 8 - u * 46, spread = WID / 2 + u * 22;
      const p0 = W0(back, -spread), p1 = W0(back + 14, 0), p2 = W0(back, spread);
      ctx.globalAlpha = 0.5 * (1 - u);
      ctx.beginPath(); ctx.moveTo(p0[0], p0[1]); ctx.lineTo(p1[0], p1[1]); ctx.lineTo(p2[0], p2[1]); ctx.stroke();
    }
    ctx.restore();
  }
  // a hajótest: alul keskenyebb (a vízvonal), felül a perem; orr hegyes, tat lapos
  const hull = (z, k) => [P(LEN / 2, 0, z), P(LEN * 0.3, WID / 2 * k, z), P(-LEN * 0.4, WID / 2 * k, z), P(-LEN / 2, WID * 0.32 * k, z), P(-LEN / 2, -WID * 0.32 * k, z), P(-LEN * 0.4, -WID / 2 * k, z), P(LEN * 0.3, -WID / 2 * k, z)];
  const lo = hull(0, 0.8), hi = hull(Z, 1);
  for (let i = 0; i < hi.length; i++) {                                // oldalpalánkok (a hátsók előbb, sötétebben)
    const j = (i + 1) % hi.length;
    fillPoly([lo[i], lo[j], hi[j], hi[i]], shade(wood, 0.18 + 0.1 * (i % 2)));
  }
  fillPoly(hi, shade(wood, 0.32));                                     // a belső (fenék a perem alatt)
  fillPoly(hull(Z - 4, 0.82), shade(wood, 0.05));
  ctx.strokeStyle = trim; ctx.lineWidth = 2.5; ctx.beginPath();         // színes perem
  hi.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.closePath(); ctx.stroke();
  fillPoly([P(4, -WID / 2 + 2, Z - 1), P(4, WID / 2 - 2, Z - 1), P(-6, WID / 2 - 2, Z - 1), P(-6, -WID / 2 + 2, Z - 1)], '#c89a62');   // ülőpad
  // két evező: a peremtől kifelé-hátra, a lapát a vízen; menet közben lassan húznak
  const pull = flags.moving ? Math.sin(time * 4 + seed) * 10 : 0;
  ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    const lock = P(0, side * WID / 2, Z), tip = W0(-10 + pull, side * (WID / 2 + 26));
    ctx.strokeStyle = '#7a5230'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(lock[0], lock[1]); ctx.lineTo(tip[0], tip[1]); ctx.stroke();
    ctx.fillStyle = '#c89a62'; ctx.beginPath(); ctx.ellipse(tip[0], tip[1], 6, 3, 0, 0, Math.PI * 2); ctx.fill();   // lapát
  }
  ctx.lineCap = 'butt';
  nameTag(sx, sy, name);
}

function draw() {
  bagBox = null;                                       // csak az ebben a képkockában kirajzolt táskagomb koppintható
  if (mapOpen) { drawFullMap(); return; }              // a teljes térkép mindent elfed
  if (player.inHouse) { drawInterior(); drawBagFx(); return; }
  if (rideViewSync()) drawRideView();                  // utazás: a táj a jármű ablakából (ADR-0051)
  else { drawCity(); drawNavMark(); }                  // a talaj az egész képet kitölti
  drawFutHud(); drawHud(); drawBagFx();
}
// HUD (bal felül): hálózat, vezérlés, és ha a játékos egy város korongjában van, a város neve
function drawHud() {
  if (player.ride) drawRideHud();                          // utazás: a belső (a HUD többi része fölé kerül)
  if (rental) {                                          // vízibicikli: hátralévő idő (az utolsó 15 mp-ben villog)
    const t = rentalLeft(), txt = `🚲 ${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
    ctx.font = 'bold 18px sans-serif'; ctx.textAlign = 'center'; const w = ctx.measureText(txt).width + 20;
    ctx.fillStyle = t <= 15 && Math.floor(time * 3) % 2 ? 'rgba(200,60,50,0.85)' : 'rgba(0,0,0,0.5)'; ctx.fillRect(W / 2 - w / 2, 8, w, 28); ctx.fillStyle = '#fff'; ctx.fillText(txt, W / 2, 28);
  }
  ctx.textAlign = 'left'; ctx.font = '14px sans-serif';
  const msgOn = hudMsg.text && time < hudMsg.until;        // üzenet közben a súgósor nem látszik (különben egymásra lógnának kis képernyőn)
  const lines = msgOn ? [net.online ? `Online – ${net.others.size + 1} játékos` : 'Offline (egyjátékos)'] : [net.online ? `Online – ${net.others.size + 1} játékos` : 'Offline (egyjátékos)', controlsHint()];
  const town = World.townAt(player.x, player.y);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.fillRect(6, 6, Math.max(...lines.map(t => ctx.measureText(t).width)) + 14, town ? 70 : 42);
  ctx.fillStyle = '#fff';
  ctx.fillText(lines[0], 12, 22);
  if (lines[1]) ctx.fillText(lines[1], 12, 40);
  if (town) { ctx.font = 'bold 18px sans-serif'; ctx.fillText(town.name, 12, 66); }
  drawSkyHud();
  drawMiniMap(); drawHouseMapButton();
  drawEconomyHud();
  if (menuActive()) drawMenuPanel();                      // kint: a vetőmag-menü (tanyaudvar)
  if (player.ride) drawRideButton();                      // utazás: nézetváltó gomb (jobb felül)
}
// napszak- és évszak-jelző (bal alul): nap/hold + a játékbeli óra, 10 perces lépésekben + az évszak ikonja és neve
function skyHudText(t) {
  const { hour, daylight } = World.dayInfo(t), m = Math.floor(hour * 6 + 1e-6) * 10, two = n => String(n).padStart(2, '0');
  return `${daylight >= 0.5 ? '☀️' : '🌙'} ${two(Math.floor(m / 60))}:${two(m % 60)} · ${SEASON_LABEL[World.seasonInfo(t).id]}`;
}
function drawSkyHud() {
  const text = (timeFrozen ? '⏸ ' : '') + skyHudText(cycleClock());
  ctx.font = '14px sans-serif'; ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(6, H - 32, ctx.measureText(text).width + 14, 26);
  ctx.fillStyle = '#fff'; ctx.fillText(text, 12, H - 14);
  if (!touchMode) return;
  const b = timeButton();                                // érintős gomb: ⏸ megállít, ▶ elindít
  ctx.fillStyle = 'rgba(30,40,60,.55)'; ctx.fillRect(b.x, b.y, b.w, b.h);
  ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = 2; ctx.strokeRect(b.x + 1, b.y + 1, b.w - 2, b.h - 2);
  ctx.fillStyle = '#fff'; ctx.font = '22px sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(timeFrozen ? '▶' : '⏸', b.x + b.w / 2, b.y + b.h / 2 + 8); ctx.textAlign = 'left';
}
// az idő-gomb helye: a napszak-jelző fölött, bal alul (az E-gomb jobb alul van); csak érintős módban, szabadban él
function timeButton() { return { x: 6, y: H - 84, w: 48, h: 46 }; }
function timeButtonHit(sx, sy) {
  const b = timeButton();
  return touchMode && !player.inHouse && sx >= b.x && sx <= b.x + b.w && sy >= b.y && sy <= b.y + b.h;
}
