'use strict';
// Kliens-modul (a game.js ELŐTT töltődik, közös globális tér): betöltéskor csak definiál; a game.js / sprites.js / rideview.js neveit (ctx, W, H, player, time,
// showMsg, shade, rvGrad, …) csak a függvények használják, futás közben.
// ===== Állatkert (ADR-0045): kapibara és 10 egzotikus állat – etethető, simogatható =====
// A szoba egy elrendezés-forrásból él (`zooLayout`: a rajz, az `E` és a koppintás ugyanazt olvassa). Az állapot (`zooMood`) csak futásidejű:
// az utolsó simogatás / etetés ideje; nincs mentés, nincs hálózat, nincs büntetés (az állat sosem éhezik, nem lesz mérges).
const ZOO = [
  { id: 'kapibara', s: 1.3, label: 'KAPIBARA', sound: 'Prrr!' }, { id: 'zsiraf', s: 0.95, label: 'ZSIRÁF', sound: 'Nyam!' }, { id: 'elefant', s: 1.1, label: 'ELEFÁNT', sound: 'Tütü!' },
  { id: 'oroszlan', s: 1.2, label: 'OROSZLÁN', sound: 'Rrrr!' }, { id: 'zebra', s: 1.1, label: 'ZEBRA', sound: 'Nyihaha!' }, { id: 'majom', s: 1.4, label: 'MAJOM', sound: 'Uh-uh!' },
  { id: 'pingvin', s: 1.3, label: 'PINGVIN', sound: 'Pip-pip!' }, { id: 'flamingo', s: 1.0, label: 'FLAMINGÓ', sound: 'Tyű!' }, { id: 'teknos', s: 1.5, label: 'TEKNŐS', sound: 'Lassan…' },
  { id: 'kenguru', s: 1.1, label: 'KENGURU', sound: 'Hopp!' }, { id: 'panda', s: 1.2, label: 'PANDA', sound: 'Mmm!' },
];
const ZOO_REACH = 44, ZOO_FX = 2.4;                      // az E hatótávja a kifutó szélétől; a szívek / rágás ideje (mp)
const zooMood = {};                                      // id → { petT, fedT } (a `time` órán)
function zooLayout(rw, rh) {
  const pens = ZOO.map((a, i) => ({ id: a.id, i, x: rw * (1 + 2 * (i % 4)) / 8, y: rh * (0.2 + 0.25 * Math.floor(i / 4)), w: 150, h: 96 }));
  return { pens, exit: { x: rw / 2, y: rh - 10 } };
}
function zooTarget(r, px, py) {                          // a legközelebbi kifutó: { kind: 'pen', i, d } vagy null
  let best = null;
  zooLayout(r.rw, r.rh).pens.forEach((z, i) => { const d = edgeDist(z, px, py); if (d <= ZOO_REACH && (!best || d < best.d)) best = { kind: 'pen', i, d }; });
  return best;
}
function zooAct(r) {                                     // E a kifutónál: bemegyünk az állathoz (ADR-0055); igaz, ha történt valami
  const t = zooTarget(r, player.ix, player.iy); if (!t) return false;
  enterPen(t.i); return true;
}
function drawZooAnimal(id, x, y, s, flip, bob, fx) {     // lábtól (x,y); s: méret; flip: balra néz; bob: lélegzés; fx: 'fed' | 'pet' | null
  ctx.save(); ctx.translate(x, y); ctx.scale(flip ? -s : s, s);
  const el = (cx, cy, rx, ry, c, rot = 0) => { ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, rot, 0, Math.PI * 2); ctx.fill(); };
  const ln = (x0, y0, x1, y1, w, c) => { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); };
  const eye = (ex, ey) => { if (fx === 'pet') { ln(ex - 2, ey, ex + 2, ey, 1.2, '#222'); } else el(ex, ey, 1.6, 1.6, '#222'); };
  const jaw = fx === 'fed' ? Math.sin(time * 22) * 1.2 : 0;   // rágás
  const b = bob;
  switch (id) {
    case 'kapibara':
      for (const lx of [-14, -6, 8, 15]) ln(lx, -8 + b, lx, 0, 4, '#7c5a38');
      el(0, -16 + b, 24, 13, '#9a7048'); el(23, -19 + b, 11, 9, '#a87a4e'); el(31, -16 + b + jaw, 5, 6, '#7a553a');   // test, fej, orr
      el(17, -26 + b, 3, 3, '#8a6240'); eye(24, -22 + b); el(34, -17 + b, 1.4, 1.2, '#2a1a10'); break;
    case 'zsiraf':
      for (const lx of [-12, -6, 8, 14]) ln(lx, -22 + b, lx, 0, 3.2, '#d9a43a');
      el(0, -28 + b, 18, 10, '#e8b84a'); ln(12, -32 + b, 23, -64 + b, 8, '#e8b84a'); el(27, -66 + b, 9, 5.5, '#e8b84a', -0.25);
      ln(24, -72 + b, 24, -78 + b, 2, '#8a5a2a'); ln(29, -72 + b, 30, -78 + b, 2, '#8a5a2a'); eye(28, -68 + b);
      for (const [px, py] of [[-6, -30], [4, -26], [10, -34], [16, -48], [19, -58], [-12, -24]]) el(px, py + b, 3, 2.5, '#a8702a');
      ln(-17, -30 + b, -22, -20 + b, 2, '#d9a43a'); break;
    case 'elefant':
      for (const lx of [-14, -4, 10, 18]) ln(lx, -14 + b, lx, 0, 7, '#8d949b');
      el(0, -26 + b, 24, 16, '#9aa2aa'); el(25, -30 + b, 12, 11, '#9aa2aa'); el(15, -30 + b, 9, 12, '#b4bbc2'); eye(30, -34 + b);
      ctx.strokeStyle = '#9aa2aa'; ctx.lineWidth = 6; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(34, -28 + b); ctx.quadraticCurveTo(42 + jaw * 2, -12, 36, -4 + b); ctx.stroke();
      ln(32, -23 + b, 40, -20 + b, 2.4, '#fff'); ln(-24, -28 + b, -28, -14 + b, 2, '#8d949b'); break;
    case 'oroszlan':
      for (const lx of [-12, -6, 8, 13]) ln(lx, -10 + b, lx, 0, 4, '#c98c3a');
      el(0, -18 + b, 20, 10, '#d9a14a'); ln(-19, -20 + b, -30, -10 + b, 2.4, '#c98c3a'); el(-31, -9 + b, 3.5, 3.5, '#8a4a1a');
      el(20, -26 + b, 14, 14, '#a8662a'); el(22, -25 + b, 9, 9, '#ecc070'); eye(24, -28 + b); el(27, -24 + b, 2, 1.6, '#5a2a1a'); ln(22, -20 + b + jaw, 28, -20 + b + jaw, 1.2, '#5a2a1a'); break;
    case 'zebra':
      for (const lx of [-13, -7, 9, 14]) ln(lx, -16 + b, lx, 0, 3.4, '#f4f4f4');
      el(0, -24 + b, 20, 11, '#f6f6f6'); ln(14, -28 + b, 22, -42 + b, 8, '#f6f6f6'); el(26, -44 + b, 9, 5, '#f6f6f6', -0.4);
      ctx.strokeStyle = '#222'; ctx.lineWidth = 2.2; for (let i = -14; i <= 12; i += 6) { ctx.beginPath(); ctx.moveTo(i, -33 + b); ctx.lineTo(i + 2, -15 + b); ctx.stroke(); }
      ln(16, -40 + b, 20, -30 + b, 2, '#222'); ln(19, -46 + b, 23, -36 + b, 2, '#222'); el(31, -43 + b + jaw, 3, 2.4, '#222'); eye(26, -46 + b);
      ln(-19, -28 + b, -24, -14 + b, 3, '#222'); break;
    case 'majom':
      ctx.strokeStyle = '#7a4a22'; ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(-8, -10 + b); ctx.quadraticCurveTo(-26, -6, -22, -26 + b); ctx.stroke();
      el(-5, -6, 6, 5, '#8a5a2c'); el(6, -6, 6, 5, '#8a5a2c'); el(0, -18 + b, 10, 12, '#8a5a2c'); el(0, -16 + b, 6, 8, '#d8b080');
      ln(-9, -20 + b, -15, -8 + b, 3.2, '#8a5a2c'); ln(9, -20 + b, 15, -10 + b, 3.2, '#8a5a2c');
      el(0, -36 + b, 8, 8, '#8a5a2c'); el(0, -34 + b, 5.5, 5, '#e0c090'); el(-8, -36 + b, 3, 3, '#e0c090'); el(8, -36 + b, 3, 3, '#e0c090'); eye(-2.4, -37 + b); eye(2.4, -37 + b); ln(-2, -32 + b + jaw, 2, -32 + b + jaw, 1.2, '#5a2a1a'); break;
    case 'pingvin':
      el(-4, 0, 4, 2, '#f0a030'); el(5, 0, 4, 2, '#f0a030'); el(0, -20 + b, 11, 18, '#1f2630'); el(0, -17 + b, 7, 13, '#f4f4f4');
      ln(-10, -22 + b, -15, -12 + b, 3, '#1f2630'); ln(10, -22 + b, 15, -12 + b, 3, '#1f2630'); el(0, -34 + b, 7, 7, '#1f2630'); eye(-3, -35 + b); eye(3, -35 + b);
      ctx.fillStyle = '#f0a030'; ctx.beginPath(); ctx.moveTo(-3, -32 + b); ctx.lineTo(3, -32 + b); ctx.lineTo(0, -28 + b + jaw); ctx.closePath(); ctx.fill(); break;
    case 'flamingo':
      ln(-2, -26 + b, -2, 0, 1.6, '#e07a98'); ln(5, -26 + b, 7, -12, 1.6, '#e07a98'); ln(7, -12, 3, -12, 1.6, '#e07a98');
      el(0, -32 + b, 13, 8, '#f08ab0'); ln(-10, -32 + b, -18, -26 + b, 4, '#f6a0c0');
      ctx.strokeStyle = '#f08ab0'; ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(9, -36 + b); ctx.bezierCurveTo(18, -50, 2, -56, 12, -66 + b); ctx.stroke();
      el(14, -68 + b, 4.5, 4, '#f08ab0'); ctx.fillStyle = '#2a2a2a'; ctx.beginPath(); ctx.moveTo(17, -69 + b); ctx.lineTo(25, -64 + b + jaw); ctx.lineTo(17, -65 + b); ctx.closePath(); ctx.fill(); eye(14, -69 + b); break;
    case 'teknos':
      for (const lx of [-12, -4, 6, 13]) ln(lx, -5, lx, 0, 4.5, '#6a9a4a');
      el(0, -12 + b, 19, 11, '#4f7a38'); ctx.fillStyle = '#4f7a38'; ctx.fillRect(-19, -12 + b, 38, 3); el(0, -14 + b, 15, 7, '#6a9a4a');
      ctx.strokeStyle = '#3a5a28'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(-8, -20 + b); ctx.lineTo(-4, -8 + b); ctx.moveTo(2, -21 + b); ctx.lineTo(2, -8 + b); ctx.moveTo(10, -20 + b); ctx.lineTo(6, -8 + b); ctx.stroke();
      ln(18, -9 + b, 25, -13 + b, 5, '#6a9a4a'); el(27, -14 + b + jaw, 5, 4, '#7aaa5a'); eye(29, -15 + b); break;
    case 'kenguru':
      ln(-14, -16 + b, -34, -2, 4, '#b8763a'); el(-8, -12, 9, 5, '#b8763a'); el(-6, -22 + b, 11, 15, '#c8864a', 0.25); el(-4, -20 + b, 6, 8, '#e8c898', 0.25);
      el(4, -40 + b, 6, 9, '#c8864a', 0.2); el(10, -50 + b, 6, 5.5, '#c8864a'); el(14, -50 + b + jaw, 3, 2.6, '#9a5a28'); ln(6, -55 + b, 3, -64 + b, 2.4, '#c8864a'); ln(9, -55 + b, 9, -65 + b, 2.4, '#c8864a'); eye(11, -52 + b);
      ln(6, -36 + b, 12, -30 + b, 2.4, '#c8864a'); break;
    case 'panda':
      el(-8, -4, 6, 5, '#262626'); el(8, -4, 6, 5, '#262626'); el(0, -16 + b, 14, 13, '#f4f4f4'); ln(-12, -22 + b, -18, -10 + b, 5, '#262626'); ln(12, -22 + b, 18, -10 + b, 5, '#262626');
      el(0, -38 + b, 11, 10, '#f8f8f8'); el(-9, -46 + b, 4, 4, '#262626'); el(9, -46 + b, 4, 4, '#262626'); el(-4.5, -39 + b, 3, 4, '#262626', 0.4); el(4.5, -39 + b, 3, 4, '#262626', -0.4);
      eye(-4.5, -39 + b); eye(4.5, -39 + b); el(0, -34 + b + jaw, 2.4, 1.8, '#262626'); break;
  }
  ctx.restore();
}
function drawZoo(ox, oy, rw, rh) {
  const L = zooLayout(rw, rh), t = player.inHouse ? zooTarget(player.inHouse, player.ix, player.iy) : null;
  ctx.fillStyle = '#6f8f58'; ctx.fillRect(ox + 8, oy + 8, rw - 16, rh - 16);                                  // fű a padló
  ctx.fillStyle = 'rgba(0,0,0,0.06)'; for (let i = 0; i < 40; i++) ctx.fillRect(ox + 20 + (i * 53) % (rw - 40), oy + 20 + (i * 97) % (rh - 60), 3, 7);   // fűszálak
  ctx.fillStyle = '#d9c9a0'; ctx.fillRect(ox + 8, oy + rh * 0.88 - 20, rw - 16, 26);                           // ösvény a kijárathoz
  L.pens.forEach((z, i) => {
    const a = ZOO[i], x = ox + z.x, y = oy + z.y, m = zooMood[a.id] || null, near = t && t.kind === 'pen' && t.i === i;
    ctx.fillStyle = near ? '#b89a5a' : '#a58a54'; ctx.fillRect(x - z.w / 2, y - z.h / 2 + 8, z.w, z.h);        // kifutó (föld)
    ctx.strokeStyle = near ? '#fff' : '#6a4a28'; ctx.lineWidth = near ? 3 : 2; ctx.strokeRect(x - z.w / 2, y - z.h / 2 + 8, z.w, z.h);   // kerítés
    for (let k = 0; k <= 6; k++) { const fx = x - z.w / 2 + k * z.w / 6; ctx.fillStyle = '#6a4a28'; ctx.fillRect(fx - 1.5, y - z.h / 2 + 2, 3, 10); }
    const fed = m && time - m.fedT < ZOO_FX, pet = m && time - m.petT < ZOO_FX;
    drawZooAnimal(a.id, x, y + z.h / 2 - 12, a.s, i % 2 === 1, Math.sin(time * 2.2 + i * 1.7) * 1.4, fed ? 'fed' : pet ? 'pet' : null);
    if (pet || fed) { const u = (time - Math.max(m.petT, m.fedT)) / ZOO_FX; ctx.fillStyle = `rgba(255,90,140,${1 - u})`; ctx.font = 'bold 20px sans-serif'; ctx.textAlign = 'center'; for (let k = 0; k < 3; k++) ctx.fillText('♥', x - 22 + k * 22, y - 20 - u * 26 - k * 5); }
    ctx.textAlign = 'center'; ctx.font = 'bold 12px sans-serif'; ctx.fillStyle = '#fff'; ctx.fillText(near ? a.label + ' – BE (E)' : a.label, x, y + z.h / 2 + 22);
  });
  ctx.textAlign = 'left';
}

// ===== A kifutóban (ADR-0055): bemegyünk az állathoz, az ő szintjén vagyunk =====
// player.pen = { i (ZOO index), t0, sel (0 = eleség-láda, 1 = állat, 2 = kapu), food (van-e a kezedben az eleségéből), pets, petT, fedT, spT, pan }.
// Csak futásidejű; az eleség a kifutóé (nem kerül a szatyorba, nem adható el), ingyen van, nincs büntetés.
// Új állat: ZOO + drawZooAnimal (felülnézet) + PEN sor + (ha kell) egyedi ág a drawZooFriend-ban és a penMove-ban.
const PEN_PET = 2.2, PEN_EAT = 3.4, PEN_SP = 3.2, PEN_AUTO = 15;   // simogatás, evés, mutatvány ideje; ennyi nyugalom után magától is mutat valamit (mp)
// s: méret; c / b / d: szín, has, sötét; bw / bh: test; hy / hr: fej helye és sugara; ex / ey: szem; mo: a száj a fej közepe alatt
const PEN = Object.freeze({
  kapibara: { biome: 'to', food: 'DINNYE', sp: 'NARANCSTORONY!', s: 1, c: '#a8784a', b: '#c79a68', d: '#7c5634', bw: 34, bh: 32, hy: -72, hr: 26, ex: 15, ey: -6, mo: 13 },
  zsiraf: { biome: 'szavanna', food: 'LOMB', sp: 'NYAL EGY PUSZIT!', s: 0.72, c: '#efc05a', b: '#f8e0a4', d: '#a8702a', bw: 28, bh: 30, hy: -122, hr: 19, ex: 12, ey: -4, mo: 13 },
  elefant: { biome: 'szavanna', food: 'ALMA', sp: 'ZUHANY!', s: 1.05, c: '#9fb0bf', b: '#c3cfd9', d: '#75879a', bw: 36, bh: 32, hy: -72, hr: 26, ex: 12, ey: -5, mo: 22 },
  oroszlan: { biome: 'szavanna', food: 'HÚS', sp: 'NAGY ORDÍTÁS… MIAÚ!', s: 1, c: '#e8b45c', b: '#f7dca4', d: '#a8602a', bw: 29, bh: 30, hy: -72, hr: 23, ex: 9, ey: -4, mo: 11 },
  zebra: { biome: 'szavanna', food: 'RÉPA', sp: 'SZIVÁRVÁNYTÁNC!', s: 0.98, c: '#fbfbfb', b: '#ffffff', d: '#2b2b33', bw: 28, bh: 31, hy: -76, hr: 22, ex: 11, ey: -6, mo: 14 },
  majom: { biome: 'dzsungel', food: 'BANÁN', sp: 'FEJJEL LEFELÉ!', s: 1, c: '#8f5f34', b: '#e2be90', d: '#6b4322', bw: 23, bh: 28, hy: -72, hr: 23, ex: 8, ey: -3, mo: 10 },
  pingvin: { biome: 'jeg', food: 'HAL', sp: 'HASON CSÚSZÁS!', s: 1.02, c: '#2a3442', b: '#ffffff', d: '#f2a531', bw: 27, bh: 38, hy: -76, hr: 21, ex: 8, ey: -2, mo: 7 },
  flamingo: { biome: 'to', food: 'RÁK', sp: 'PIRUETT!', s: 0.86, c: '#f79ac0', b: '#fcc7dc', d: '#e0608f', bw: 25, bh: 17, hy: -112, hr: 13, ex: 6, ey: -2, mo: 9 },
  teknos: { biome: 'to', food: 'SALÁTA', sp: 'KUKUCS!', s: 1.05, c: '#8cc063', b: '#d8e8a8', d: '#4f8a3c', bw: 42, bh: 28, hy: -58, hr: 19, ex: 8, ey: -4, mo: 8 },
  kenguru: { biome: 'puszta', food: 'FŰ', sp: 'HOPP! BÉBI KENGURU!', s: 0.95, c: '#c98a50', b: '#f0d2a4', d: '#96602f', bw: 25, bh: 34, hy: -86, hr: 19, ex: 9, ey: -3, mo: 11 },
  panda: { biome: 'dzsungel', food: 'BAMBUSZ', sp: 'BUKFENC!', s: 1.02, c: '#fafafa', b: '#ffffff', d: '#2a2a2e', bw: 33, bh: 31, hy: -73, hr: 26, ex: 11, ey: -2, mo: 11 },
});
function enterPen(i) {
  player.pen = { i, t0: time, sel: 1, food: false, pets: 0, petT: -Infinity, fedT: -Infinity, spT: -Infinity, pan: 0, last: time };
  navClear(); showMsg(`${ZOO[i].label}: SZIA!`, 2);
}
function leavePen() { player.pen = null; }
// az állat állapota: { fed / pet / sp: az eltelt mp, ha épp tart, különben −1; near: 0..1 mennyire jött oda }
function penState(p, t) {
  const on = (t0, len) => { const u = t - t0; return u >= 0 && u < len ? u : -1; }, fed = on(p.fedT, PEN_EAT), pet = on(p.petT, PEN_PET);
  let sp = on(p.spT, PEN_SP);
  const calm = t - Math.max(p.t0, p.petT + PEN_PET, p.fedT + PEN_EAT, p.spT + PEN_SP);
  if (fed < 0 && pet < 0 && sp < 0 && calm > 0 && !p.food) { const u = calm % PEN_AUTO; if (u > PEN_AUTO - PEN_SP) sp = u - (PEN_AUTO - PEN_SP); }
  if (fed >= 0 || pet >= 0) sp = -1;
  return { fed, pet, sp, near: Math.max(0, Math.min(1, (t - p.t0) / 1.4)) };
}
function penAct() {                                      // E / koppintás a kijelölt dolgon
  const p = player.pen; if (!p) return; const a = ZOO[p.i], q = PEN[a.id], st = penState(p, time);
  if (p.sel === 2) { leavePen(); return; }
  if (p.sel === 0) {
    if (p.food) showMsg(`MÁR NÁLAD VAN: ${q.food}`, 1.5); else { p.food = true; showMsg(`${q.food}! ADD ODA!`, 2); }
    p.sel = 1; return;
  }
  const m = zooMood[a.id] || (zooMood[a.id] = { petT: -Infinity, fedT: -Infinity });
  if (st.fed >= 0) { showMsg('NYAM-NYAM…', 1); return; }
  if (p.food) { p.food = false; p.fedT = m.fedT = time; p.petT = -Infinity; p.spT = time + PEN_EAT; showMsg(`${a.label}: NYAM-NYAM!`, 2.5); }   // evés után megmutatja, mit tud
  else { p.petT = m.petT = time; p.spT = ++p.pets % 2 ? -Infinity : time + PEN_PET; showMsg(`${a.label}: ${a.sound}`, 2); }                        // minden 2. simogatás után is
}
const penNav = d => { const p = player.pen; p.sel = (p.sel + (d < 0 ? 2 : 1)) % 3; };
// a kép elrendezése egy helyen (rajz + koppintás): horizont, az állat lába és mérete, a láda és a kapu doboza
function penLayout(w, h) {
  const k = h / 175, hz = h * 0.4, cr = Math.min(h * 0.17, w * 0.11), gw = Math.min(h * 0.2, w * 0.13);
  return { k, hz, ax: w * 0.5, ay: h * 0.86, crate: { x: w * 0.17, y: h * 0.76, w: cr * 1.7, h: cr }, gate: { x: w * 0.85, y: hz + h * 0.09, w: gw, h: h * 0.3 }, animal: { x: w * 0.5, y: h * 0.52, w: h * 0.72, h: h * 0.72 } };
}
function penTap(sx, sy) {
  const L = penLayout(W, H), hit = (b, m) => Math.abs(sx - b.x) <= b.w / 2 + m && Math.abs(sy - b.y) <= b.h / 2 + m, p = player.pen;
  const i = hit(L.crate, 14) ? 0 : hit(L.gate, 14) ? 2 : hit(L.animal, 0) ? 1 : -1; if (i >= 0) { p.sel = i; penAct(); }
  return true;
}
// az állat mozgása az állapotból: { dx, dy (egység), rot, sx, sy, head (fejbillentés), happy, open (száj), look }
function penMove(id, st, t, i, food) {
  const o = { dx: Math.sin(t * 0.5 + i) * 5, dy: 0, rot: 0, sx: 1, sy: 1 + Math.sin(t * 2.4 + i) * 0.012, head: Math.sin(t * 0.9 + i) * 0.06, happy: 0, open: 0, u: st.sp < 0 ? -1 : st.sp / PEN_SP };
  if (st.near < 1) { o.dy = -Math.abs(Math.sin(st.near * 9)) * 7; o.rot = Math.sin(st.near * 9) * 0.06; }
  if (food) { o.head = Math.sin(t * 5) * 0.07; o.dy -= Math.abs(Math.sin(t * 4)) * 3; }                       // izgatottan várja az ételt
  if (st.pet >= 0) { const e = Math.sin(Math.min(1, st.pet / PEN_PET) * Math.PI); o.happy = 1; o.head = Math.sin(st.pet * 5) * 0.16 * e; o.rot = Math.sin(st.pet * 5) * 0.04 * e; o.sy = 1 - 0.05 * e; }   // belesimul a kézbe
  if (st.fed >= 0) { o.happy = st.fed > 2.5 ? 1 : 0; o.open = st.fed < 0.6 ? st.fed / 0.6 : st.fed < 2.5 ? 0.35 + 0.35 * Math.abs(Math.sin(st.fed * 9)) : 0; o.head = st.fed > 0.6 && st.fed < 2.5 ? Math.sin(st.fed * 9) * 0.04 : 0; if (st.fed > 2.5) o.dy = -Math.abs(Math.sin((st.fed - 2.5) * 7)) * 8; }
  if (o.u >= 0) {
    const u = o.u, e = Math.sin(u * Math.PI); o.happy = 1;
    if (id === 'panda') { const v = Math.min(1, u / 0.75), z = v * v * (3 - 2 * v); o.rot = z * Math.PI * 2; o.dx = Math.sin(z * Math.PI * 2) * 34; }
    else if (id === 'majom') { o.rot = Math.PI * Math.min(1, Math.min(u, 1 - u) * 6); o.dy = -24 * e; o.head = Math.sin(t * 6) * 0.1; o.dx = Math.sin(t * 3) * 14 * e; }
    else if (id === 'pingvin') { const v = Math.min(1, Math.min(u, 1 - u) * 7), s = Math.sin(u * Math.PI * 2); o.rot = v * (u < 0.5 ? 1 : -1) * Math.PI / 2 * 0.95; o.dx = s * 78; o.dy = v * 14; }
    else if (id === 'flamingo') { o.sx = Math.cos(u * Math.PI * 8) || 0.05; if (Math.abs(o.sx) < 0.08) o.sx = 0.08; o.dy = -4 * e; }
    else if (id === 'kenguru') o.dy = -Math.abs(Math.sin(u * Math.PI * 4)) * 30;
    else if (id === 'zebra') { o.dx = Math.sin(u * Math.PI * 6) * 20; o.rot = Math.sin(u * Math.PI * 6) * 0.12; o.dy = -Math.abs(Math.sin(u * Math.PI * 6)) * 9; }
    else if (id === 'oroszlan') { o.open = u < 0.7 ? Math.sin(Math.min(1, u / 0.7) * Math.PI) : 0; o.happy = u > 0.7 ? 1 : 0; o.head = o.open * Math.sin(t * 30) * 0.03; }
    else if (id === 'zsiraf') { o.sy = 1 - 0.12 * e; o.head = Math.sin(t * 5) * 0.1 * e; o.open = e; }
    else o.dy = -Math.abs(Math.sin(u * Math.PI * 4)) * 3;
  }
  return o;
}
// szemből, a szemünk magasságában ülő állat; a (0, 0) a talpa, ~100 egység magas. o = penMove, look: −1..1 merre néz, blink: csukott szem, eat: a falat (0..1 mennyi maradt, −1 = nincs)
function drawZooFriend(id, o, look, blink, t) {
  const q = PEN[id], { c, b, d, bw, bh, hy, hr, ex, ey, mo } = q, u = o.u, e = u >= 0 ? Math.sin(u * Math.PI) : 0;
  const el = (x, y, rx, ry, col, rot = 0) => { ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), rot, 0, Math.PI * 2); ctx.fill(); };
  const ln = (x0, y0, x1, y1, w, col) => { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); };
  const cv = (x0, y0, x1, y1, x2, y2, w, col) => { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(x1, y1, x2, y2); ctx.stroke(); };
  const tri = (a, col) => { ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(a[2], a[3]); ctx.lineTo(a[4], a[5]); ctx.closePath(); ctx.fill(); };
  const two = f => { f(-1); f(1); }, sh = shade(c, 0.12), hide = id === 'teknos' && u >= 0 ? Math.min(1, Math.min(u, 1 - u) * 7) * (u > 0.45 && u < 0.6 ? 0.55 : 1) : 0;
  const eyes = (r = 5) => two(k => {
    const x = k * ex, y = ey;
    if (o.happy) { ctx.strokeStyle = '#2a1c18'; ctx.lineWidth = r * 0.45; ctx.lineCap = 'round'; ctx.beginPath(); ctx.arc(x, y + r * 0.4, r * 0.85, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke(); }
    else if (blink) ln(x - r * 0.8, y, x + r * 0.8, y, r * 0.4, '#2a1c18');
    else { el(x, y, r, r * 1.12, '#241a18'); el(x + look * r * 0.3 - r * 0.25, y - r * 0.4, r * 0.38, r * 0.38, '#fff'); el(x + look * r * 0.3 + r * 0.3, y + r * 0.35, r * 0.18, r * 0.18, '#fff'); }
  });
  const cheeks = (x = hr * 0.68, y = ey + 9) => { ctx.globalAlpha *= 0.55; two(k => el(k * x, y, 4.5, 3, '#ff8f9e')); ctx.globalAlpha /= 0.55; };
  const mouth = (y = mo, w = 5) => { if (o.open > 0.05) { el(0, y + 1, w * 0.9, 1.5 + o.open * 6, '#7a2a33'); el(0, y + 2 + o.open * 4, w * 0.55, 1 + o.open * 2, '#f08a96'); } else two(k => { ctx.strokeStyle = '#3a2620'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.arc(k * w * 0.5, y - 1, w * 0.5, 0.1, Math.PI - 0.1); ctx.stroke(); }); };
  // ---- test ----
  if (id === 'flamingo') {
    ln(-5, -60, -5, -2, 3.4, d); el(-5, -1, 7, 2.6, d); cv(6, -60, 22, -46, 4, -36, 3.4, d);                                  // egyik lábán áll, a másikat felhúzza
    el(0, -66, bw, bh, c); two(k => el(k * 17, -67 - e * 8, 13, 10 + e * 5, d, k * (0.5 + e * 0.6))); el(0, -62, 14, 10, b);
    cv(0, -74, 20, -92, 0, hy + 6, 9, c);
  } else if (id === 'teknos') {
    two(k => el(k * 30, -7, 13, 8 * (1 - hide * 0.8), c, k * 0.3)); el(0, -30, bw, bh, d); el(0, -33, bw * 0.86, bh * 0.82, '#6fae4f');
    for (const [x, y] of [[0, -40], [-20, -34], [20, -34], [-11, -20], [11, -20]]) el(x, y, 8.5, 7, '#8fcf68'); el(0, -10, bw * 0.92, 8, '#e4d79a');
  } else if (id === 'pingvin') {
    two(k => el(k * 12, -3, 11, 5, d)); el(0, -bh, bw, bh, c); el(0, -bh + 4, bw * 0.74, bh * 0.86, b);
    const f = o.happy ? Math.sin(t * 14) * 0.5 : 0; two(k => el(k * (bw + 2), -bh - 6, 6.5, 21, c, k * -(0.35 + Math.abs(f))));
  } else {
    if (id === 'oroszlan') { cv(24, -10, 46, -14, 40, -36, 4.5, c); el(40, -38, 6, 6, d); }
    if (id === 'majom') cv(20, -10, 48, -12, 38 + Math.sin(t * 2) * 5, -44, 5, c);
    if (id === 'kenguru') cv(20, -6, 44, -2, 54, -14 + Math.sin(t * 3) * 3, 9, sh);
    if (id === 'zebra' || id === 'zsiraf' || id === 'elefant') cv(bw * 0.8, -bh, bw + 14, -bh + 4, bw + 10 + Math.sin(t * 4) * 4, -bh + 22, 3, id === 'elefant' ? sh : d);
    if (id === 'zsiraf') { ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(-13, -44); ctx.lineTo(-8, hy + 6); ctx.lineTo(8, hy + 6); ctx.lineTo(13, -44); ctx.closePath(); ctx.fill(); for (const [x, y, r] of [[-4, -62, 4], [5, -74, 3.6], [-3, -86, 3.4], [4, -98, 3]]) el(x, y, r, r * 1.1, d); }
    el(0, -bh, bw, bh, c); el(0, -bh * 0.82, bw * 0.64, bh * 0.7, b);
    if (id === 'zsiraf') for (const [x, y] of [[-20, -44], [20, -42], [-22, -24], [22, -26], [-12, -54], [12, -54]]) el(x, y, 4.4, 4, d);
    if (id === 'zebra') for (let k = 0; k < 4; k++) two(s => cv(s * bw * 0.98, -52 + k * 12, s * bw * 0.75, -50 + k * 12, s * bw * 0.5, -46 + k * 12, 3.6, u >= 0 ? `hsl(${Math.floor((k * 50 + t * 260) % 360)},85%,58%)` : d));
    if (id === 'panda') el(0, -bh * 1.5, bw * 0.96, 12, d);
    if (id === 'kenguru') {                                 // az erszény; a mutatványnál kibújik a bébi
      const up = u >= 0 ? Math.min(1, Math.min(u, 1 - u) * 5) * 19 : 5; el(0, -30 - up, 9, 9, c); two(k => el(k * 5, -40 - up, 2.6, 7, c, k * 0.2)); two(k => el(k * 3.4, -31 - up, 1.7, 2, '#241a18')); el(0, -27 - up, 2, 1.4, '#3a2620');
      el(0, -20, bw * 0.62, 15, '#e6c08c'); cv(-bw * 0.6, -26, 0, -20, bw * 0.6, -26, 2, d);
    }
    const foot = id === 'panda' || id === 'majom' ? (id === 'panda' ? d : b) : id === 'elefant' ? sh : c; two(k => { el(k * bw * 0.62, -5, 12, 8, id === 'majom' ? c : foot); if (id === 'panda' || id === 'majom' || id === 'oroszlan') el(k * bw * 0.62, -4, 6, 4, id === 'panda' ? '#e8b8b8' : b); if (id === 'elefant') for (let j = -1; j < 2; j++) el(k * bw * 0.62 + j * 6, -1, 2.4, 1.8, '#f3ead8'); if (id === 'zebra' || id === 'zsiraf') el(k * bw * 0.62, -2, 9, 4.5, d); });
    const w = o.happy ? Math.sin(t * 9) * 0.25 : 0, arm = id === 'panda' ? d : sh; two(k => el(k * bw * 0.84, -bh * 1.02, id === 'kenguru' ? 5 : 8, 17, arm, k * -(0.35 + w * k)));
  }
  // ---- fej ----
  ctx.save(); ctx.translate(0, hy + hide * 26); ctx.rotate(o.head); if (hide) ctx.scale(1 - hide * 0.55, 1 - hide * 0.75);
  if (id === 'zsiraf' && e) ctx.scale(1 + e * 0.45, 1 + e * 0.45);                                                          // előrehajol hozzánk
  if (id === 'oroszlan') { const g = 1 + o.open * 0.18; for (let k = 0; k < 14; k++) { const a = k / 14 * Math.PI * 2; el(Math.cos(a) * 24 * g, Math.sin(a) * 24 * g, 10, 10, k % 2 ? d : shade(d, 0.14)); } el(0, 0, 27 * g, 27 * g, d); two(k => { el(k * 17, -19, 7, 7, c); el(k * 17, -18, 4, 4, b); }); }
  if (id === 'elefant') { const f = Math.sin(t * (o.happy ? 7 : 1.6)) * 0.12; two(k => { el(k * 33, 0, 20, 25, sh, k * f); el(k * 33, 1, 13, 18, '#e8b9c4', k * f); }); }
  if (id === 'kapibara') two(k => { el(k * 19, -20, 6, 6.5, d); el(k * 19, -19, 3.4, 4, '#d9a78a'); });
  if (id === 'majom') two(k => { el(k * 23, 0, 9, 9, c); el(k * 23, 0, 5.5, 5.5, b); });
  if (id === 'panda') two(k => el(k * 21, -20, 9.5, 9.5, d));
  if (id === 'zebra' || id === 'zsiraf') two(k => { el(k * (hr - 2), -hr * 0.75, 4.6, 10, c, k * 0.7); el(k * (hr - 2), -hr * 0.72, 2.5, 6.5, '#e8a8a8', k * 0.7); });
  if (id === 'kenguru') two(k => { const f = Math.sin(t * 2 + k) * 0.08; el(k * 10, -29, 6, 17, c, k * 0.22 + f); el(k * 10, -28, 3.4, 12, '#eab8a4', k * 0.22 + f); });
  if (id === 'zsiraf') two(k => { ln(k * 6, -15, k * 8, -27, 3, c); el(k * 8, -28, 3.6, 3.6, d); });
  el(0, 0, hr * (id === 'kapibara' ? 1 : 1.05), hr, c);
  switch (id) {
    case 'kapibara': el(0, 10, 19, 15, '#b98a5a'); el(0, 3, 9, 5, '#5d3f28'); two(k => el(k * 4, 3, 1.6, 1.3, '#2a1a10')); eyes(4.4); cheeks(20, 6); mouth(15, 5);
      { const n = u >= 0 ? 1 + Math.min(3, Math.floor(u * 6)) : 1; for (let k = 0; k < n; k++) { const w = Math.sin(t * 3 + k) * k * 1.3, y = -hr - 6 - k * 13 - (u >= 0 && k === n - 1 ? Math.max(0, 1 - (u * 6 - k + 0.0001)) * 24 : 0); el(w, y, 8, 7.4, '#ff9a2e'); el(w - 2.5, y - 2.5, 2, 1.6, '#ffc27a'); el(w + 3, y - 7, 4, 2, '#4f9a3c', 0.5); } } break;
    case 'zsiraf': el(0, 11, 13, 10, b); two(k => el(k * 4.5, 8, 1.5, 1.9, '#7a5230')); el(-9, -11, 3, 2.6, d); el(8, -12, 2.6, 2.4, d); eyes(4.2); two(k => { ln(k * 16, -8, k * 19, -11, 1.4, '#2a1c18'); }); cheeks(14, 6); mouth(14, 5);
      if (e > 0.1) { const l = 14 + e * 26, w = Math.sin(t * 7) * 12 * e; ctx.strokeStyle = '#8a5a9a'; ctx.lineWidth = 7; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(0, 15); ctx.quadraticCurveTo(w * 0.3, 15 + l * 0.6, w, 15 + l); ctx.stroke(); } break;
    case 'elefant': { eyes(4.6); cheeks(18, 6); if (o.open > 0.05) mouth(23, 6);
      ctx.strokeStyle = sh; ctx.lineCap = 'round'; ctx.lineWidth = 12; ctx.beginPath(); ctx.moveTo(0, 6); if (e) ctx.bezierCurveTo(4, 34, 34 * e, 30, 30 * e, 16 - 46 * e); else ctx.quadraticCurveTo(-2, 24, 9 + Math.sin(t * 1.8) * 5, 34 - o.open * 8); ctx.stroke();
      ctx.lineWidth = 1.2; ctx.strokeStyle = d; for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.moveTo(-5, 11 + k * 5); ctx.lineTo(5, 11 + k * 5); ctx.stroke(); } two(k => ln(k * 11, 14, k * 15, 21, 3.6, '#fffaf0')); break; }
    case 'oroszlan': eyes(4.4); el(0, 9, 11, 8, b); tri([-4.5, 3, 4.5, 3, 0, 8], '#8a4a3a'); two(k => { for (let j = 0; j < 3; j++) ln(k * 9, 8 + j * 2, k * 21, 5 + j * 4, 0.8, '#fff6e0'); }); cheeks(15, 6); mouth(12, 5 + o.open * 3); break;
    case 'zebra': { const col = k => (u >= 0 ? `hsl(${Math.floor((k * 60 + t * 260) % 360)},85%,58%)` : d); for (let k = 0; k < 5; k++) el(0, -hr - 5 + k * 3.4, 4.5, 6, col(k)); two(s => { cv(s * 21, -8, s * 14, -13, s * 8, -13, 3, col(1)); cv(s * 23, 1, s * 18, 0, s * 17, -1, 3, col(3)); }); el(0, 12, 14, 10, '#4a4a55'); two(k => el(k * 5, 9, 1.7, 2, '#1c1c22')); eyes(4.6); cheeks(17, 5); mouth(15, 5); break; }
    case 'majom': two(k => el(k * 8, -3, 10.5, 11, b)); el(0, 9, 15, 11, b); two(k => el(k * 2.6, 3, 1.3, 1.6, '#6b4322')); tri([-6, -hr + 2, 6, -hr + 2, 1, -hr - 8], c); eyes(4.6); cheeks(13, 6); mouth(10, 6); break;
    case 'pingvin': two(k => el(k * 7, 1, 9.5, 12, b)); el(0, 9, 11, 8, b); eyes(4.2); cheeks(12, 7); tri([-6, 3, 6, 3, 0, 9 - o.open * 2], d); if (o.open > 0.05) tri([-5, 6 + o.open * 3, 5, 6 + o.open * 3, 0, 9 + o.open * 6], '#d98a1e'); break;
    case 'flamingo': eyes(3.2); cheeks(8, 4); tri([-6, 3, 6, 3, 2, 15 - o.open * 3], '#fff0dc'); tri([-3, 9 - o.open, 5, 9 - o.open, 2, 17 + o.open * 3], '#2a2a2e'); el(-1, -14, 2.5, 5, d, 0.4); break;
    case 'teknos': eyes(4.6); two(k => el(k * 2.4, 3, 1, 1.2, '#4f8a3c')); cheeks(12, 5); mouth(8, 6); break;
    case 'kenguru': el(0, 10, 11, 9, b); el(0, 5, 5, 3.6, '#4a3020'); eyes(4.4); cheeks(14, 6); mouth(12, 5); break;
    case 'panda': two(k => el(k * 11, -1, 8.5, 9.5, d, k * -0.5)); if (o.happy || blink) { ctx.save(); two(k => { ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.2; ctx.beginPath(); if (o.happy) ctx.arc(k * ex, ey + 2, 4.2, Math.PI * 1.1, Math.PI * 1.9); else { ctx.moveTo(k * ex - 4, ey); ctx.lineTo(k * ex + 4, ey); } ctx.stroke(); }); ctx.restore(); } else { two(k => el(k * ex, ey, 5, 5.6, '#fff')); eyes(4); } el(0, 6, 4.4, 3.2, d); cheeks(18, 8); mouth(12, 5); break;
  }
  ctx.restore();
}
function drawPenFood(food, x, y, s, left = 1) {           // az állat kedvence; left: mennyi maradt (0..1) – harapásonként fogy
  if (left <= 0.02) return; ctx.save(); ctx.translate(x, y); ctx.scale(s, s); ctx.beginPath(); ctx.rect(-30, -30, 60 * left, 60); ctx.clip();
  const el = (a, b, rx, ry, c, r = 0) => { ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(a, b, rx, ry, r, 0, Math.PI * 2); ctx.fill(); }, ln = (a, b, c, d, w, col) => { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(a, b); ctx.lineTo(c, d); ctx.stroke(); };
  switch (food) {
    case 'DINNYE': ctx.fillStyle = '#3f9a4a'; ctx.beginPath(); ctx.arc(0, -6, 18, 0, Math.PI); ctx.fill(); ctx.fillStyle = '#ff5f6d'; ctx.beginPath(); ctx.arc(0, -6, 14.5, 0, Math.PI); ctx.fill(); for (const q of [-7, 0, 7]) el(q, 0, 1.4, 2, '#3a1a1a'); break;
    case 'LOMB': ln(-18, 6, 18, -4, 3, '#8a5a2c'); for (let i = 0; i < 6; i++) el(-13 + i * 5.4, 4 - i * 2 + (i % 2 ? 6 : -6), 6, 3.6, i % 2 ? '#5fb04a' : '#7cc860', i % 2 ? 0.8 : -0.8); break;
    case 'ALMA': el(-4, 1, 11, 12, '#e23b3b'); el(5, 1, 10, 12, '#e23b3b'); el(-6, -4, 3, 4, '#ff9a90'); ln(1, -10, 3, -17, 2.4, '#7a4a22'); el(8, -15, 5, 2.6, '#5fb04a', -0.4); break;
    case 'HÚS': ln(8, 6, 19, 14, 5, '#fff4e4'); el(19, 12, 3.4, 3.4, '#fff4e4'); el(16, 16, 3.4, 3.4, '#fff4e4'); el(-3, -2, 15, 12, '#b9583e', 0.5); el(-6, -5, 7, 5, '#e08a6a', 0.5); break;
    case 'RÉPA': ctx.fillStyle = '#ff8a2e'; ctx.beginPath(); ctx.moveTo(-18, 8); ctx.quadraticCurveTo(4, 6, 10, -7); ctx.quadraticCurveTo(0, -12, -18, 8); ctx.fill(); for (const a of [-0.3, 0.2, 0.7]) ln(9, -8, 9 + 11 * Math.cos(a - 0.9), -8 + 11 * Math.sin(a - 0.9), 3, '#5fb04a'); break;
    case 'BANÁN': ctx.strokeStyle = '#ffd84a'; ctx.lineWidth = 9; ctx.lineCap = 'round'; ctx.beginPath(); ctx.arc(0, -10, 15, 0.35, Math.PI - 0.35); ctx.stroke(); el(-14, -5, 2.6, 2.6, '#7a5a22'); el(14, -5, 2.6, 2.6, '#7a5a22'); break;
    case 'HAL': el(2, 0, 15, 8, '#5fa8d8'); ctx.fillStyle = '#4a90c2'; ctx.beginPath(); ctx.moveTo(-10, 0); ctx.lineTo(-21, -8); ctx.lineTo(-21, 8); ctx.fill(); el(4, 3, 9, 3.4, '#cfe8f7'); el(11, -2, 1.8, 1.8, '#14202a'); break;
    case 'RÁK': ctx.strokeStyle = '#ff7a5c'; ctx.lineWidth = 8; ctx.lineCap = 'round'; ctx.beginPath(); ctx.arc(0, 2, 11, Math.PI * 0.9, Math.PI * 2.1); ctx.stroke(); el(12, 6, 5, 4, '#ff9a80'); ln(-11, 4, -18, -2, 1.4, '#e0503a'); ln(-11, 4, -18, 6, 1.4, '#e0503a'); el(-11, 1, 1.6, 1.6, '#241a18'); break;
    case 'SALÁTA': for (let i = 0; i < 7; i++) el(Math.cos(i * 0.9) * 9, Math.sin(i * 0.9) * 7, 9, 7, i % 2 ? '#8fd45a' : '#6fbf46', i); el(0, 0, 7, 6, '#c9f08a'); break;
    case 'FŰ': for (let i = -4; i <= 4; i++) ln(i * 1.4, 12, i * 4, -13 + Math.abs(i) * 1.6, 3, i % 2 ? '#6fbf46' : '#4f9f38'); ln(-6, 6, 6, 6, 3, '#d8b060'); break;
    case 'BAMBUSZ': for (const q of [-6, 5]) { ln(q, 16, q + 3, -16, 7, '#7cc060'); for (const y of [6, -5]) ln(q - 2, y, q + 5, y - 1, 1.6, '#4f8f3c'); } el(13, -10, 9, 3, '#5fb04a', -0.6); break;
  }
  ctx.restore();
}
// ---- a kifutó tája: ég, háttér, kerítés, talaj, kellékek; pan: a tekintet eltolása (parallaxis) ----
const BIOME = Object.freeze({ szavanna: ['#8fd0f2', '#ffe9c2', '#e2bf6c', '#c99f4c', '#b9a95c'], dzsungel: ['#8fd9e8', '#d6f5d0', '#8cc065', '#6aa348', '#3f8a4a'], jeg: ['#86c8f0', '#e6f6fd', '#eef7fc', '#cfe4f0', '#a9d3ea'], to: ['#8ed3f5', '#dcf6f2', '#9ed276', '#7cb657', '#5fa35a'], puszta: ['#8fd0f2', '#ffe0c0', '#dd9560', '#bf7442', '#b5623c'] });
function drawPenScene() {
  const p = player.pen, a = ZOO[p.i], q = PEN[a.id], t = time, L = penLayout(W, H), [sky, low, gr, gd, bk] = BIOME[q.biome], st = penState(p, t), hz = L.hz, U = H / 100;
  const dt = Math.max(0, Math.min(0.1, t - p.last)); p.last = t; p.pan += ((p.sel - 1) * -W * 0.045 - p.pan) * (1 - Math.exp(-5 * dt));
  const el = (x, y, rx, ry, c, r = 0) => { ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, r, 0, Math.PI * 2); ctx.fill(); }, X = (f, k) => W * f + p.pan * k;
  ctx.fillStyle = rvGrad(0, 0, 0, hz, [[0, sky], [1, low]], sky); ctx.fillRect(0, 0, W, hz + 2);
  el(X(0.72, 0.1), hz * 0.32, 8 * U, 8 * U, '#fff3b8');
  for (let i = 0; i < 4; i++) { const x = ((i * 0.31 + t * 0.006) % 1.3 - 0.15) * W, y = hz * (0.2 + 0.12 * (i % 3)); for (const [dx, dy, r] of [[-5, 1, 4], [0, -1, 5.5], [6, 1, 4]]) el(x + dx * U, y + dy * U, r * U * 1.3, r * U * 0.7, 'rgba(255,255,255,0.85)'); }
  for (let i = 0; i < 7; i++) el(X(i / 6, 0.3), hz + 4 * U, W * 0.13, (11 + (i * 37) % 9) * U, i % 2 ? bk : shade(bk, 0.1));                                   // dombok
  if (q.biome === 'jeg') for (let i = 0; i < 5; i++) { const x = X(0.08 + i * 0.22, 0.4), h = (12 + (i * 5) % 9) * U; ctx.fillStyle = '#d8effa'; ctx.beginPath(); ctx.moveTo(x - 9 * U, hz); ctx.lineTo(x - 2 * U, hz - h); ctx.lineTo(x + 4 * U, hz - h * 0.7); ctx.lineTo(x + 10 * U, hz); ctx.fill(); }
  else for (let i = 0; i < 6; i++) {                                                                                                                             // fák
    const x = X(0.04 + i * 0.19, 0.45), h = (16 + (i * 7) % 8) * U; ctx.fillStyle = '#7a5230'; ctx.fillRect(x - 0.8 * U, hz - h, 1.6 * U, h + 3 * U);
    if (q.biome === 'szavanna') { el(x, hz - h, 11 * U, 3.6 * U, '#6f9a45'); el(x + 4 * U, hz - h - 3 * U, 7 * U, 2.8 * U, '#86b356'); } else if (q.biome === 'puszta') el(x, hz - h * 0.8, 5 * U, 6 * U, '#8fa35a'); else for (const [dx, dy] of [[-4, 0], [4, 0], [0, -4]]) el(x + dx * U, hz - h + dy * U, 6 * U, 5.4 * U, dx ? '#4f9a4a' : '#6ab85c');
  }
  ctx.fillStyle = rvGrad(0, hz, 0, H, [[0, gd], [0.25, gr], [1, gr]], gr); ctx.fillRect(0, hz, W, H - hz);
  ctx.fillStyle = '#a8743e'; for (const y of [-7, -3]) ctx.fillRect(0, hz + y * U, W, 1.6 * U); for (let i = -1; i < 22; i++) { const x = i / 20 * W + p.pan * 0.6; ctx.fillStyle = '#8f5f30'; ctx.fillRect(x, hz - 9 * U, 1.8 * U, 12 * U); }   // kerítés
  for (let i = 0; i < 26; i++) { const f = ((i * 73) % 97) / 97, d = ((i * 41) % 89) / 89, x = X(f * 1.1 - 0.05, 0.7 + d), y = hz + (H - hz) * (0.12 + d * 0.86), s = (0.5 + d) * U; if (q.biome === 'jeg') el(x, y, 5 * s, 1.2 * s, '#ffffff'); else { ctx.strokeStyle = gd; ctx.lineWidth = Math.max(1, 0.5 * s); ctx.beginPath(); for (const o of [-1, 0, 1]) { ctx.moveTo(x + o * s, y); ctx.lineTo(x + o * 2 * s, y - 3 * s); } ctx.stroke(); if (i % 4 === 0 && q.biome !== 'puszta') el(x + 2 * s, y - 2 * s, 0.9 * s, 0.9 * s, i % 8 ? '#fff' : '#ff8fc0'); } }
  if (q.biome === 'to' || q.biome === 'jeg') { const x = X(0.27, 0.8), y = hz + 13 * U; el(x, y, 25 * U, 6 * U, q.biome === 'to' ? '#c9b27a' : '#cfe4f0'); el(x, y, 23 * U, 5 * U, '#5fb6e0'); for (let k = 0; k < 3; k++) { const v = (t * 0.4 + k / 3) % 1; ctx.strokeStyle = `rgba(255,255,255,${(0.6 * (1 - v)).toFixed(2)})`; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.ellipse(x + (k - 1) * 8 * U, y, 6 * U * v + 1, 1.6 * U * v + 0.5, 0, 0, Math.PI * 2); ctx.stroke(); } }
  // kapu (ki)
  const G = L.gate, gx = G.x + p.pan * 0.7, on = k => p.sel === k; ctx.fillStyle = '#c98a4a'; ctx.fillRect(gx - G.w / 2, G.y - G.h / 2, G.w, G.h); ctx.fillStyle = '#5a3a1e'; ctx.fillRect(gx - G.w / 2 + 1.6 * U, G.y - G.h / 2 + 1.6 * U, G.w - 3.2 * U, G.h - 1.6 * U); ctx.fillStyle = '#a8743e'; ctx.fillRect(gx - G.w / 2 + 3 * U, G.y - G.h / 2 + 3 * U, G.w - 6 * U, G.h - 3 * U); el(gx + G.w * 0.25, G.y + 2 * U, 1.1 * U, 1.1 * U, '#ffe08a');
  // az állatok: a kicsi oldalt, hátrébb; a nagy előttünk
  const blink = v => (v + p.i) % 3.7 < 0.13, near = 0.55 + 0.45 * st.near, k = L.k * q.s, ax = L.ax + p.pan, ay = hz + (L.ay - hz) * (0.35 + 0.65 * st.near);
  const animal = (x, y, s, o, look, bl) => { const cy = -PEN[a.id].bh * 1.25; el(x + o.dx * s, y, PEN[a.id].bw * s * 1.15, 7 * s, 'rgba(0,0,0,0.16)'); ctx.save(); ctx.translate(x + o.dx * s, y + o.dy * s); ctx.scale(s, s); ctx.translate(0, cy); ctx.rotate(o.rot); ctx.scale(o.sx, o.sy); ctx.translate(0, -cy); drawZooFriend(a.id, o, look, bl, t); ctx.restore(); };
  const joy = st.pet >= 0 || st.sp >= 0, bo = penMove(a.id, { fed: -1, pet: joy ? st.pet : -1, sp: -1, near: 1 }, t * 1.2 + 3, p.i + 2, p.food); if (joy) bo.dy = -Math.abs(Math.sin(t * 7)) * 12;
  animal(X(0.71, 0.85) - Math.sin(t * 0.4) * W * 0.02, hz + (H - hz) * 0.42, k * 0.46, bo, p.food ? 1 : -1, blink(t + 1.3));
  const o = penMove(a.id, st, t, p.i, p.food);
  if (a.id === 'majom' && o.u >= 0) { ctx.strokeStyle = '#4f8a3c'; ctx.lineWidth = 1.6 * U; ctx.beginPath(); ctx.moveTo(ax, 0); ctx.quadraticCurveTo(ax + o.dx * k * 0.5, H * 0.15, ax + o.dx * k, ay - 62 * k); ctx.stroke(); }   // lián
  animal(ax, ay, k * near, o, p.food ? 0.5 : Math.sin(t * 0.7), blink(t));
  const mx = ax + o.dx * k, hy = ay + (o.dy + q.hy) * k * near, my = hy + q.mo * k * near;
  // kéz: simogat, etet, vagy tartja az ételt
  const top = typeof outfitTop === 'function' ? outfitTop() : player.color, hand = (x, y, x0) => { ctx.lineCap = 'round'; ctx.strokeStyle = top; ctx.lineWidth = 11 * U; ctx.beginPath(); ctx.moveTo(x0, H + 6 * U); ctx.lineTo(x0 + (x - x0) * 0.72, H + 6 * U + (y - H - 6 * U) * 0.72); ctx.stroke(); ctx.strokeStyle = '#e8c9a0'; ctx.lineWidth = 7.5 * U; ctx.beginPath(); ctx.moveTo(x0 + (x - x0) * 0.76, H + 6 * U + (y - H - 6 * U) * 0.76); ctx.lineTo(x, y); ctx.stroke(); el(x, y, 5.4 * U, 4.8 * U, '#e8c9a0'); for (let f = 0; f < 4; f++) el(x + (f - 1.5) * 2.6 * U, y - 4.2 * U, 1.5 * U, 2.9 * U, '#f0d4ae'); };
  if (st.pet >= 0) { const v = Math.min(1, st.pet / 0.3, (PEN_PET - st.pet) / 0.3), y0 = H + 8 * U, ty = hy - q.hr * k * 0.55, tx = mx + (0.75 + Math.sin(st.pet * 6) * 0.35) * q.hr * k; hand(tx, y0 + (ty - y0) * v, Math.min(W * 0.92, mx + H * 0.75)); }
  else if (st.fed >= 0) {
    const f = st.fed, v = Math.min(1, f / 0.5), left = f < 0.6 ? 1 : Math.max(0, 1 - Math.floor((f - 0.6) / 0.48 + 1) / 4), hx = W * 0.6 + (mx - W * 0.6) * v, yy = H * 0.9 + (my + 5 * U - H * 0.9) * v;
    if (f < 2.5) { hand(hx + 3 * U, yy + 9 * U, W * 0.66); drawPenFood(q.food, hx, yy, U * 0.42, left); }
    if (f > 0.6 && f < 2.6) for (let i = 0; i < 7; i++) { const c = (f * 1.8 + i / 7) % 1; el(mx + (i - 3) * 3 * U * (0.5 + c), my + c * 16 * U, 0.8 * U, 0.8 * U, i % 2 ? '#e8c27a' : '#9fd06a'); }   // morzsák
  } else if (p.food) { const yy = H * 0.86 + Math.sin(t * 3) * U; hand(W * 0.6, yy + 8 * U, W * 0.68); drawPenFood(q.food, W * 0.6, yy, U * 0.42); }
  if (a.id === 'elefant' && o.u >= 0) { const e = Math.sin(o.u * Math.PI); for (let i = 0; i < 34; i++) { const v = (t * 1.1 + i / 34) % 1, dir = (i % 7 - 3) * 7; el(mx + (30 * k * e) + dir * U * v * 1.6, hy - 30 * k * e - 22 * U * v + 78 * U * v * v, 1.1 * U, 1.6 * U, i % 3 ? '#7fd0f5' : '#d6f2ff'); } }   // zuhany
  if (a.id === 'oroszlan' && o.open > 0.2 && o.u >= 0) for (let i = 0; i < 3; i++) { const v = (t * 1.5 + i / 3) % 1; ctx.strokeStyle = `rgba(255,255,255,${(0.8 * (1 - v)).toFixed(2)})`; ctx.lineWidth = U; ctx.beginPath(); ctx.arc(mx, my, (16 + v * 34) * U, 0, Math.PI * 2); ctx.stroke(); }
  if (o.happy) { ctx.textAlign = 'center'; for (let i = 0; i < 5; i++) { const v = (t * 0.6 + i / 5) % 1; ctx.font = `${Math.round((4 + (i % 3) * 1.6) * U)}px sans-serif`; ctx.fillStyle = `rgba(255,86,140,${(1 - v).toFixed(2)})`; ctx.fillText('♥', mx + (i - 2) * 13 * U + Math.sin(t * 2 + i) * 2 * U, hy - q.hr * k * 0.6 - v * 22 * U); } }
  // eleség-láda, mindig elöl
  const C = L.crate, cx = C.x + p.pan * 1.3; el(cx, C.y + C.h * 0.55, C.w * 0.6, C.h * 0.16, 'rgba(0,0,0,0.18)'); for (let i = 0; i < 3; i++) drawPenFood(q.food, cx + (i - 1) * C.w * 0.27, C.y - C.h * 0.55 - (i === 1 ? C.h * 0.12 : 0), C.h / 46);
  ctx.fillStyle = '#b9824a'; ctx.fillRect(cx - C.w / 2, C.y - C.h * 0.35, C.w, C.h * 0.85); ctx.fillStyle = '#8f5f30'; for (const y of [-0.08, 0.2]) ctx.fillRect(cx - C.w / 2, C.y + C.h * y, C.w, C.h * 0.04);
  // feliratok: mit csinál az E; a kijelölt dolog kerete
  const tag = (x, y, s, hot) => { const f = Math.round(Math.max(13, 4.2 * U)); ctx.font = `bold ${f}px sans-serif`; ctx.textAlign = 'center'; const w = ctx.measureText(s).width + f; ctx.fillStyle = hot ? '#c7563f' : 'rgba(20,16,12,0.65)'; ctx.fillRect(x - w / 2, y - f * 0.85, w, f * 1.5); if (hot) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.strokeRect(x - w / 2, y - f * 0.85, w, f * 1.5); } ctx.fillStyle = '#fff'; ctx.fillText(s, x, y + f * 0.27); };
  tag(cx, C.y + C.h * 0.85, q.food, on(0)); tag(gx, G.y - G.h / 2 - 3.5 * U, 'KI', on(2)); tag(ax, Math.min(H - 12, L.ay + 7 * U), st.fed >= 0 ? 'NYAM-NYAM!' : o.u >= 0 ? q.sp : p.food ? 'ODAADOM' : 'SIMOGATOM', on(1));
  ctx.textAlign = 'left';
}
