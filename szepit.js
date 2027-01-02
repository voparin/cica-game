'use strict';
// Kliens-modul (a game.js ELŐTT töltődik, közös globális tér): betöltéskor csak definiál; a game.js, a shops.js és a rows.js neveit csak a függvények használják, futás közben.
// ===== Szépítés (ADR-0069): a boltok és a BOLTSOR megvehető díszei – R betű / 🎨 gomb =====
// Csak látvány: a fizetséget nem változtatja. Amit egyszer megvettél, ingyen le- és felteheted, a színe / mintája is ingyen cserélhető.
// Az élő sor díszei: szep = { sor: {dísz: [fent van-e 0/1, stílus]}, bolt: { boltazonosító: {…} } }; településenként külön (rows.js). Mentés: packSzep (egy jel díszenként, a táblák sorrendjében),
// ezért ÚJ DÍSZ MINDIG A TÁBLA VÉGÉRE kerül. Rajz: SZEP_DRAW, 100 × 100 egységes képben (x = közép, y = alja, u = méret); ugyanaz a listában és a helyén.
const SZEP_COLORS = Object.freeze(['#ffd9e6', '#cfe6ff', '#d6f2d0', '#fff0b8', '#e6d8fa', '#ffe0c4']);
const SZEP_SHOP = Object.freeze({
  fal: { label: 'FALSZÍN', price: 100, styles: 6 }, falminta: { label: 'MINTÁS FAL', price: 200, styles: 18 }, noveny: { label: 'NÖVÉNYEK', price: 120 }, ponyva: { label: 'PONYVA', price: 150, styles: 6 },
  padlo: { label: 'PADLÓ', price: 150, styles: 3 }, pad: { label: 'PAD', price: 200 }, cegtabla: { label: 'FÉNYES TÁBLA', price: 200 }, kirakat: { label: 'KIRAKAT', price: 250 }, zene: { label: 'ZENEDOBOZ', price: 300 }, cica: { label: 'BOLTI CICA', price: 500 },
  hopehely: { label: 'HÓPELYHEK', price: 100, xmas: true }, koszoru: { label: 'KOSZORÚ', price: 150, xmas: true }, zokni: { label: 'ZOKNIK', price: 150, xmas: true }, sapka: { label: 'MIKULÁSSAPKA', price: 150, xmas: true },
  ajandek: { label: 'AJÁNDÉKOK', price: 200, xmas: true }, mezes: { label: 'MÉZESKALÁCS HÁZ', price: 250, xmas: true }, fa: { label: 'KIS KARÁCSONYFA', price: 300, xmas: true },
});
const SZEP_ROW = Object.freeze({
  viraglada: { label: 'VIRÁGLÁDÁK', price: 300 }, padok: { label: 'PADOK', price: 400 }, szonyeg: { label: 'SZŐNYEG', price: 500, styles: 6 }, fuzer: { label: 'FÉNYFÜZÉR', price: 600 }, lufikapu: { label: 'LUFIKAPU', price: 1000 }, kut: { label: 'SZÖKŐKÚT', price: 1500 },
  hoember: { label: 'HÓEMBER', price: 400, xmas: true }, egosor: { label: 'KARÁCSONYI ÉGŐK', price: 600, xmas: true }, szan: { label: 'RÉNSZARVAS SZÁN', price: 1000, xmas: true }, nagyfa: { label: 'NAGY KARÁCSONYFA', price: 1500, xmas: true }, vonat: { label: 'KISVONAT', price: 2000, xmas: true },
});

// ---- állapot és mentés ----
const szepHas = (tab, k) => Object.prototype.hasOwnProperty.call(tab, k);
const szepNew = () => ({ sor: {}, bolt: {} });
let szep = szepNew();
const szepLook = (id) => szep.bolt[id] || {};            // egy bolt díszei (olvasásra)
function packSzepOne(tab, own) { return Object.keys(tab).map((k) => (!own || !own[k] ? '-' : own[k][0] ? String.fromCharCode(65 + own[k][1]) : own[k][1].toString(36))).join('').replace(/-+$/, ''); }   // nincs: '-', levéve: 0–h, fent: A–R
function cleanSzepOne(tab, s) {
  const r = {}; if (typeof s !== 'string') return r;
  Object.keys(tab).forEach((k, i) => { const c = s[i] || '-', on = c >= 'A' && c <= 'Z', v = on ? c.charCodeAt(0) - 65 : /[0-9a-z]/.test(c) ? parseInt(c, 36) : -1; if (v >= 0) r[k] = [on ? 1 : 0, v < (tab[k].styles || 1) ? v : 0]; });
  if (szepOn(r, 'fal') && szepOn(r, 'falminta')) r.fal[0] = 0; return r;
}
const szepUsed = (q = szep) => Object.keys(q.sor).length > 0 || Object.values(q.bolt).some((o) => Object.keys(o).length > 0);
function packSzep(q = szep) { return szepUsed(q) ? [packSzepOne(SZEP_ROW, q.sor), ...BIZ_ALL.map((b) => packSzepOne(SZEP_SHOP, q.bolt[b.id]))].join('|').replace(/\|+$/, '') : ''; }   // 'sor|1. bolt|2. bolt|…' a BIZ_ALL sorrendjében
function cleanSzep(s) { const L = typeof s === 'string' ? s.split('|') : [], q = szepNew(); q.sor = cleanSzepOne(SZEP_ROW, L[0]); BIZ_ALL.forEach((b, i) => { const o = cleanSzepOne(SZEP_SHOP, L[i + 1]); if (Object.keys(o).length) q.bolt[b.id] = o; }); return q; }
const szepOn = (own, k) => !!(own && own[k] && own[k][0]);
const szepStyle = (own, k) => (own && own[k] ? own[k][1] : 0);
function szepWear(own, k, on, style) {                   // fel / le és stílus; a kétféle fal egymást váltja
  own[k] = [on ? 1 : 0, style ?? szepStyle(own, k)]; const other = { fal: 'falminta', falminta: 'fal' }[k]; if (on && other && own[other]) own[other][0] = 0;
}
function szepBuy(tab, own, k, purse, style = 0) {        // purse: { money }; { ok, msg }
  if (!szepHas(tab, k)) return { ok: false, msg: '' }; if (own[k]) return { ok: false, msg: 'EZ MÁR A TIÉD' };
  const p = tab[k].price; if (!(purse.money >= p)) return { ok: false, msg: `GYŰJTS MÉG ${p - purse.money} Ft-OT` };
  purse.money -= p; szepWear(own, k, true, style); return { ok: true, msg: `KÉSZ: ${tab[k].label}!` };
}
function szepXmas(tab, own, on) { for (const k of Object.keys(own)) if (tab[k].xmas) own[k][0] = on ? 1 : 0; }   // minden megvett karácsonyi dísz egyszerre

// ---- rajz ----
const szR = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };
const szP = (c, ...p) => { ctx.fillStyle = c; ctx.beginPath(); p.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); ctx.fill(); };
const szL = (c, w, ...p) => { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.lineCap = 'round'; ctx.beginPath(); p.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke(); };
function szStar(x, y, r, c) { szP(c, ...Array.from({ length: 10 }, (_, i) => { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * 0.45 : r; return [x + Math.cos(a) * q, y + Math.sin(a) * q]; })); }
const SZ_BULB6 = Object.freeze(['#d6342b', '#e0a820', '#3f9a50', '#3f7fd0', '#e86a9a', '#8a5fc4']);   // ponyva és szőnyeg színei
const SZ_BULB = ['#ff5a5a', '#ffd23a', '#5fd07a', '#5fb4ff', '#ff8fd0'];
const szBulb = (i, x, y, r) => { const on = (Math.floor(time * 2) + i) % 3; if (on) bizEl(x, y, r * 2, r * 2, 'rgba(255,240,170,0.28)'); bizEl(x, y, r, r * 1.2, on ? SZ_BULB[i % 5] : bizTint(SZ_BULB[i % 5], 0.6)); };

function szepFace(kind, x, y, s) {                       // a fal mintája: cica (0), kutya (1), kapibara (2)
  const c = ['#e8a860', '#b98552', '#a8794a'][kind], d = ['#c9803a', '#7d5230', '#80562f'][kind];
  if (kind === 0) for (const q of [-1, 1]) szP(c, [x + q * s * 0.9, y - s * 1.15], [x + q * s * 0.95, y - s * 0.1], [x + q * s * 0.15, y - s * 0.75]);
  if (kind < 2) bizEl(x, y, s, s * 0.88, c); else { bizEl(x - s * 0.62, y - s * 0.72, s * 0.2, s * 0.2, d); bizEl(x + s * 0.62, y - s * 0.72, s * 0.2, s * 0.2, d); bizEl(x, y - s * 0.1, s * 0.85, s * 0.8, c); bizEl(x, y + s * 0.35, s * 0.72, s * 0.58, c); }
  if (kind === 1) for (const q of [-1, 1]) bizEl(x + q * s * 0.95, y + s * 0.02, s * 0.3, s * 0.68, d, q * -0.2);
  if (kind < 2) bizEl(x, y + s * 0.38, s * 0.5, s * 0.36, '#fff3e0'); else bizEl(x, y + s * 0.45, s * 0.5, s * 0.34, d);
  for (const q of [-1, 1]) bizEl(x + q * s * 0.4, y - s * 0.16, s * 0.11, s * 0.14, '#2a2220');
  if (kind === 2) { for (const q of [-1, 1]) bizEl(x + q * s * 0.17, y + s * 0.32, s * 0.07, s * 0.1, '#2a2220'); bizEl(x, y - s * 1.1, s * 0.34, s * 0.32, '#ff9a2e'); bizEl(x + s * 0.12, y - s * 1.42, s * 0.16, s * 0.08, '#5aa84a', -0.4); }
  else bizEl(x, y + s * 0.2, s * 0.14, s * 0.1, kind ? '#2a2220' : '#e07b8a');
  if (kind === 0) for (const q of [-1, 1]) for (const t of [-0.08, 0.1]) szL('#8a5a2c', s * 0.05, [x + q * s * 0.45, y + s * (0.34 + t)], [x + q * s * 1.05, y + s * (0.3 + t * 2)]);
}
function szepSmall(kind, x, y, s) {                      // a fejek közé: mancs / csont / narancs
  if (kind === 0) { bizEl(x, y + s * 0.2, s * 0.5, s * 0.4, '#d98a5a'); for (const q of [-1.5, -0.5, 0.5, 1.5]) bizEl(x + q * s * 0.36, y - s * (Math.abs(q) > 1 ? 0.2 : 0.45), s * 0.16, s * 0.2, '#d98a5a'); }
  else if (kind === 1) { szL('#a08a70', s * 0.36, [x - s * 0.5, y], [x + s * 0.5, y]); for (const q of [-1, 1]) for (const t of [-1, 1]) bizEl(x + q * s * 0.62, y + t * s * 0.2, s * 0.24, s * 0.24, '#a08a70'); }
  else { bizEl(x, y, s * 0.5, s * 0.5, '#ff9a2e'); bizEl(x + s * 0.2, y - s * 0.5, s * 0.26, s * 0.13, '#5aa84a', -0.4); }
}
function drawSzepWall(own, w, h) {                       // a bolt fala; igaz, ha rajzolt (különben marad a csíkos tapéta)
  const pat = szepOn(own, 'falminta'); if (!pat && !szepOn(own, 'fal')) return false;
  szR(0, 0, w, h, SZEP_COLORS[szepStyle(own, pat ? 'falminta' : 'fal') % 6]); if (!pat) return true;
  const g = Math.max(46, h * 0.24), k = Math.floor(szepStyle(own, 'falminta') / 6); ctx.save(); ctx.globalAlpha *= 0.32;   // halvány: a feladat és a számok előtte olvashatók maradnak
  for (let r = 0, y = g * 0.7; y < h + g * 0.3; r++, y += g) for (let c = 0, x = g * 0.5; x < w + g; c++, x += g) (r + c) % 2 ? szepSmall(k, x, y, g * 0.17) : szepFace(k, x, y, g * 0.25);
  ctx.restore(); return true;
}
function drawSzepFloor(style, x, y, w, h, s) {           // fa (0), kockás (1), csillagos (2)
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  if (style === 0) { szR(x, y, w, h, '#c98f58'); for (let r = 0; r * s * 0.5 < h; r++) { szR(x, y + r * s * 0.5, w, 1.5, '#9a6637'); for (let q = (r % 2) * s; q < w; q += s * 2) szR(x + q, y + r * s * 0.5, 1.5, s * 0.5, '#9a6637'); } }
  else if (style === 1) { szR(x, y, w, h, '#fff6ea'); for (let r = 0; r * s < h; r++) for (let q = r % 2; q * s < w; q += 2) szR(x + q * s, y + r * s, s, s, '#f09ab4'); }
  else { szR(x, y, w, h, '#5a62b0'); for (let r = 0; r * s < h + s; r++) for (let q = 0; q * s < w + s; q++) szStar(x + (q + (r % 2) * 0.5) * s, y + (r + 0.5) * s, s * 0.24, '#ffe27a'); }
  ctx.restore();
}
function szTree(x, y, u, n) {                            // karácsonyfa: n emelet, 100 egység magas
  szR(x - 5 * u, y - 12 * u, 10 * u, 12 * u, '#7a4a26');
  for (let i = 0; i < n; i++) { const b = y - (10 + i * 62 / n) * u, w = (36 - i * 26 / n) * u, t = b - (62 / n + 14) * u; szP(i % 2 ? '#2f8f4a' : '#257a3e', [x - w, b], [x, t], [x + w, b]); bizEl(x, b, w, 3.5 * u, i % 2 ? '#2f8f4a' : '#257a3e'); szL('#ffe27a', 1.4 * u, [x - w * 0.72, b - 5 * u], [x, b - 1 * u], [x + w * 0.6, b - 9 * u]); for (let q = 0; q < 4; q++) szBulb(i * 2 + q, x + (q - 1.5) * w * 0.42, b - (4 + (q % 2) * 5) * u, 2.5 * u); }
  szStar(x, y - 93 * u, 9 * u, '#ffd23a');
}
const SZEP_DRAW = {
  noveny(x, y, u) { szP('#c7663f', [x - 17 * u, y - 30 * u], [x + 17 * u, y - 30 * u], [x + 12 * u, y], [x - 12 * u, y]); szR(x - 19 * u, y - 34 * u, 38 * u, 7 * u, '#dd7b50'); for (const [a, l] of [[-0.95, 44], [-0.5, 54], [0, 60], [0.5, 54], [0.95, 44]]) bizEl(x + Math.sin(a) * l * 0.5 * u, y - (33 + Math.cos(a) * l * 0.5) * u, 7 * u, l * 0.52 * u, Math.abs(a) > 0.6 ? '#3f9a50' : '#56b566', a); },
  pad(x, y, u) { for (const q of [-36, 36]) szR(x + (q - 3) * u, y - 26 * u, 6 * u, 26 * u, '#5a4636'); for (const h of [58, 44]) szR(x - 44 * u, y - h * u, 88 * u, 9 * u, '#d99a58'); for (const q of [-36, 36]) szR(x + (q - 2) * u, y - 60 * u, 4 * u, 36 * u, '#5a4636'); szR(x - 48 * u, y - 30 * u, 96 * u, 9 * u, '#e8ad6c'); },
  cegtabla(x, y, u) { szR(x - 46 * u, y - 60 * u, 92 * u, 38 * u, '#7a2f58'); szR(x - 40 * u, y - 54 * u, 80 * u, 26 * u, '#ff9acb'); szStar(x, y - 41 * u, 11 * u, '#fff3b0'); for (let i = 0; i < 9; i++) { szBulb(i, x + (i - 4) * 11 * u, y - 60 * u, 2.6 * u); szBulb(i + 2, x + (i - 4) * 11 * u, y - 22 * u, 2.6 * u); } },
  kirakat(x, y, u, o = {}) { szR(x - 46 * u, y - 78 * u, 92 * u, 78 * u, '#8a5a34'); szR(x - 40 * u, y - 72 * u, 80 * u, 62 * u, '#dff3fb'); for (const q of [-1, 1]) szP('#f07aa0', [x + q * 40 * u, y - 72 * u], [x + q * 8 * u, y - 72 * u], [x + q * 34 * u, y - 40 * u], [x + q * 40 * u, y - 12 * u]); if (o.back) return; bizEl(x - 13 * u, y - 24 * u, 11 * u, 11 * u, '#ffd23a'); szR(x + 3 * u, y - 32 * u, 20 * u, 20 * u, '#5fb4ff'); szR(x + 11 * u, y - 32 * u, 4 * u, 20 * u, '#fff'); szStar(x, y - 50 * u, 9 * u, '#ff9a2e'); },
  zene(x, y, u) { szR(x - 28 * u, y - 34 * u, 56 * u, 34 * u, '#b5563f'); szR(x - 31 * u, y - 39 * u, 62 * u, 7 * u, '#d9744f'); bizEl(x, y - 16 * u, 11 * u, 11 * u, '#ffe7b0'); szL('#8a6a48', 4 * u, [x + 28 * u, y - 18 * u], [x + 40 * u, y - 18 * u], [x + 40 * u, y - 28 * u]); for (let i = 0; i < 3; i++) { const a = (time * 0.4 + i / 3) % 1, nx = x + (i - 1) * 20 * u + Math.sin(time * 2 + i) * 3 * u, ny = y - (46 + a * 40) * u; ctx.save(); ctx.globalAlpha *= 1 - a * 0.8; bizEl(nx, ny, 5 * u, 4 * u, '#6a3fa0', -0.3); szL('#6a3fa0', 2 * u, [nx + 4 * u, ny], [nx + 4 * u, ny - 15 * u], [nx + 11 * u, ny - 11 * u]); ctx.restore(); } },
  cica(x, y, u, o = {}) { const w = Math.sin(time * 2) * 6 * u, blink = o.happy || time % 3.7 < 0.14; ctx.strokeStyle = '#d98a3a'; ctx.lineWidth = 8 * u; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x + 20 * u, y - 6 * u); ctx.quadraticCurveTo(x + 46 * u, y - 8 * u, x + 38 * u + w, y - 40 * u); ctx.stroke(); bizEl(x, y - 22 * u, 23 * u, 24 * u, '#f0a04a'); bizEl(x, y - 17 * u, 13 * u, 16 * u, '#fff0d8'); for (const q of [-1, 1]) { bizEl(x + q * 11 * u, y - 4 * u, 8 * u, 5 * u, '#fff0d8'); szP('#f0a04a', [x + q * 21 * u, y - 82 * u], [x + q * 22 * u, y - 56 * u], [x + q * 4 * u, y - 70 * u]); szP('#ffc0c8', [x + q * 18 * u, y - 76 * u], [x + q * 18 * u, y - 63 * u], [x + q * 9 * u, y - 70 * u]); } bizEl(x, y - 55 * u, 23 * u, 19 * u, '#f0a04a'); for (const q of [-7, 0, 7]) szL('#c9742a', 2.6 * u, [x + q * u, y - 73 * u], [x + q * 0.8 * u, y - 66 * u]); bizEl(x, y - 48 * u, 11 * u, 8 * u, '#fff0d8'); for (const q of [-1, 1]) { if (blink) szL('#2a2220', 2 * u, [x + q * 13 * u, y - 57 * u], [x + q * 9.5 * u, y - 59 * u], [x + q * 6 * u, y - 57 * u]); else { bizEl(x + q * 9.5 * u, y - 57 * u, 4 * u, 5 * u, '#3f7a3a'); bizEl(x + q * 9.5 * u, y - 57 * u, 1.8 * u, 4.4 * u, '#1a1a1a'); bizEl(x + q * 9.5 * u + u, y - 59 * u, 1.2 * u, 1.2 * u, '#fff'); } for (const t of [0, 5]) szL('#a8794a', u, [x + q * 12 * u, y - (49 - t) * u], [x + q * 29 * u, y - (52 - t * 1.6) * u]); } szP('#e0607a', [x - 3 * u, y - 52 * u], [x + 3 * u, y - 52 * u], [x, y - 48 * u]); szR(x - 13 * u, y - 38 * u, 26 * u, 4 * u, '#d6342b'); bizEl(x, y - 33 * u, 3.6 * u, 3.6 * u, '#ffd23a'); if (o.happy) bizEmoji('❤️', x + 26 * u, y - 88 * u, 18 * u); },
  hopehely(x, y, u) { for (const [q, h, r] of [[-26, 68, 17], [22, 74, 13], [4, 32, 20], [34, 26, 9], [-34, 22, 10]]) for (let i = 0; i < 3; i++) { const a = i * Math.PI / 3 + time * 0.15, dx = Math.cos(a) * r * u, dy = Math.sin(a) * r * u, cx = x + q * u, cy = y - h * u; szL('#8fcdf0', 4.4 * u, [cx - dx, cy - dy], [cx + dx, cy + dy]); szL('#ffffff', 2.4 * u, [cx - dx, cy - dy], [cx + dx, cy + dy]); for (const s of [-1, 1]) bizEl(cx + s * dx * 0.7, cy + s * dy * 0.7, 2.6 * u, 2.6 * u, '#ffffff'); } },
  koszoru(x, y, u) { for (let i = 0; i < 18; i++) { const a = i * Math.PI / 9; bizEl(x + Math.cos(a) * 30 * u, y - 50 * u + Math.sin(a) * 30 * u, 12 * u, 6 * u, i % 2 ? '#2f8f4a' : '#3fa65c', a + 0.9); } for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + 0.3; bizEl(x + Math.cos(a) * 30 * u, y - 50 * u + Math.sin(a) * 30 * u, 3.6 * u, 3.6 * u, '#e0304a'); } for (const q of [-1, 1]) { szP('#d6342b', [x, y - 20 * u], [x + q * 20 * u, y - 31 * u], [x + q * 20 * u, y - 9 * u]); szP('#b5281f', [x, y - 20 * u], [x + q * 13 * u, y], [x + q * 4 * u, y - 1 * u]); } bizEl(x, y - 20 * u, 5 * u, 5 * u, '#ff6a5a'); },
  zokni(x, y, u) { szL('#8a5a34', 2.5 * u, [x - 46 * u, y - 76 * u], [x, y - 70 * u], [x + 46 * u, y - 76 * u]); ['#d6342b', '#2f8f4a', '#4a90e0'].forEach((c, i) => { const q = x + (i - 1) * 30 * u, t = y - (i === 1 ? 70 : 73) * u; szR(q - 8 * u, t, 16 * u, 40 * u, c); bizEl(q + 5 * u, t + 42 * u, 14 * u, 9 * u, c); szR(q - 10 * u, t - 3 * u, 20 * u, 11 * u, '#fff'); szStar(q, t + 23 * u, 6 * u, '#ffe27a'); }); },
  sapka(x, y, u) { ctx.fillStyle = '#d6342b'; ctx.beginPath(); ctx.moveTo(x - 32 * u, y - 18 * u); ctx.quadraticCurveTo(x - 20 * u, y - 80 * u, x + 14 * u, y - 72 * u); ctx.quadraticCurveTo(x + 42 * u, y - 64 * u, x + 42 * u, y - 36 * u); ctx.quadraticCurveTo(x + 28 * u, y - 54 * u, x + 22 * u, y - 48 * u); ctx.lineTo(x + 32 * u, y - 18 * u); ctx.closePath(); ctx.fill(); for (let i = 0; i < 7; i++) bizEl(x + (i - 3) * 11 * u, y - 14 * u, 8 * u, 8 * u, '#fff'); bizEl(x + 42 * u, y - 32 * u, 9 * u, 9 * u, '#fff'); },
  ajandek(x, y, u) { for (const [q, h, w, t, c, r] of [[-24, 0, 38, 34, '#4a90e0', '#fff'], [20, 0, 44, 28, '#d6342b', '#ffe27a'], [2, 31, 32, 28, '#5aa84a', '#ff8fb4']]) { const cx = x + q * u, b = y - h * u; szR(cx - w / 2 * u, b - t * u, w * u, t * u, c); szR(cx - 3 * u, b - t * u, 6 * u, t * u, r); szR(cx - w / 2 * u, b - t * 0.6 * u, w * u, 5 * u, r); for (const s of [-1, 1]) bizEl(cx + s * 7 * u, b - (t + 4) * u, 8 * u, 4.5 * u, r, s * -0.45); } },
  mezes(x, y, u) { szR(x - 30 * u, y - 42 * u, 60 * u, 42 * u, '#b5733a'); szP('#8f5527', [x - 42 * u, y - 38 * u], [x, y - 82 * u], [x + 42 * u, y - 38 * u]); szL('#fff', 5 * u, [x - 41 * u, y - 38 * u], [x, y - 81 * u], [x + 41 * u, y - 38 * u]); for (let i = 0; i < 8; i++) bizEl(x + (i - 3.5) * 11 * u, y - 37 * u, 5.5 * u, 5 * u, '#fff'); szR(x - 8 * u, y - 24 * u, 16 * u, 24 * u, '#6b3a20'); bizEl(x + 4 * u, y - 12 * u, 1.8 * u, 1.8 * u, '#ffe27a'); for (const q of [-19, 19]) { szR(x + (q - 6) * u, y - 25 * u, 12 * u, 12 * u, '#ffe99a'); szL('#fff', 1.6 * u, [x + q * u, y - 25 * u], [x + q * u, y - 13 * u]); } [[-14, 50, '#ff5a5a'], [0, 62, '#5fd07a'], [14, 50, '#5fb4ff']].forEach(([q, h, c]) => bizEl(x + q * u, y - h * u, 4 * u, 4 * u, c)); },
  fa(x, y, u) { szTree(x, y, u, 3); }, nagyfa(x, y, u) { szTree(x, y, u, 5); },
  viraglada(x, y, u) { for (let i = 0; i < 5; i++) { const q = x + (i - 2) * 17 * u; szL('#3f9a50', 3 * u, [q, y - 24 * u], [q, y - 44 * u]); for (let k = 0; k < 5; k++) bizEl(q + Math.cos(k * 1.257) * 5.5 * u, y - 47 * u + Math.sin(k * 1.257) * 5.5 * u, 4.5 * u, 4.5 * u, ['#e0304a', '#ffd23a', '#ff8fd0', '#9a5fd8', '#ff9a2e'][i]); bizEl(q, y - 47 * u, 3.5 * u, 3.5 * u, '#fff3b0'); } szR(x - 46 * u, y - 26 * u, 92 * u, 26 * u, '#a8693a'); szR(x - 48 * u, y - 29 * u, 96 * u, 6 * u, '#c78550'); },
  lufikapu(x, y, u) { for (let i = 0; i <= 16; i++) { const a = Math.PI * i / 16; bizEl(x - Math.cos(a) * 42 * u, y - 6 * u - Math.sin(a) * 78 * u, 9 * u, 10 * u, SZ_BULB[i % 5]); bizEl(x - Math.cos(a) * 42 * u - 3 * u, y - 10 * u - Math.sin(a) * 78 * u, 2 * u, 3 * u, 'rgba(255,255,255,0.7)'); } },
  kut(x, y, u) { bizEl(x, y - 14 * u, 46 * u, 14 * u, '#a9a39a'); szR(x - 46 * u, y - 24 * u, 92 * u, 10 * u, '#c4beb4'); bizEl(x, y - 24 * u, 46 * u, 12 * u, '#d8d2c8'); bizEl(x, y - 24 * u, 40 * u, 9 * u, '#6cc3ea'); szR(x - 5 * u, y - 56 * u, 10 * u, 32 * u, '#c4beb4'); bizEl(x, y - 56 * u, 20 * u, 6 * u, '#d8d2c8'); bizEl(x, y - 57 * u, 16 * u, 4 * u, '#6cc3ea'); for (let i = 0; i < 18; i++) { const a = Math.abs(time * 0.7 + i / 6) % 1, q = i % 3 - 1, d = q || (i % 2 ? 0.5 : -0.5); bizEl(x + d * a * 32 * u, y - (60 + 95 * a - 128 * a * a) * u, 2.6 * u, 3.6 * u, '#9fdcf7'); } },
  hoember(x, y, u) { bizEl(x, y - 21 * u, 25 * u, 22 * u, '#e9f2fa'); bizEl(x, y - 21 * u, 23 * u, 20 * u, '#fff'); bizEl(x, y - 52 * u, 18 * u, 17 * u, '#fff'); for (const q of [-1, 1]) szL('#7a4a26', 3 * u, [x + q * 17 * u, y - 54 * u], [x + q * 37 * u, y - 68 * u]); bizEl(x, y - 76 * u, 14 * u, 13 * u, '#fff'); for (const q of [-1, 1]) bizEl(x + q * 5 * u, y - 79 * u, 2 * u, 2.4 * u, '#222'); szP('#ff8a2e', [x, y - 77 * u], [x + 15 * u, y - 73 * u], [x, y - 72 * u]); szR(x - 14 * u, y - 67 * u, 28 * u, 7 * u, '#d6342b'); szR(x + 5 * u, y - 63 * u, 8 * u, 20 * u, '#d6342b'); for (const h of [50, 42]) bizEl(x - 3 * u, y - h * u, 2 * u, 2 * u, '#222'); szR(x - 16 * u, y - 90 * u, 32 * u, 4 * u, '#2a2a32'); szR(x - 10 * u, y - 100 * u, 20 * u, 12 * u, '#2a2a32'); },
  szan(x, y, u) { szL('#c9a03a', 4 * u, [x - 2 * u, y - 4 * u], [x + 42 * u, y - 4 * u], [x + 48 * u, y - 12 * u]); szP('#d6342b', [x + 2 * u, y - 34 * u], [x + 12 * u, y - 24 * u], [x + 32 * u, y - 24 * u], [x + 44 * u, y - 46 * u], [x + 40 * u, y - 10 * u], [x + 4 * u, y - 10 * u]); bizEl(x + 24 * u, y - 30 * u, 11 * u, 10 * u, '#5aa84a'); szL('#8a5a34', 1.6 * u, [x - 14 * u, y - 34 * u], [x + 4 * u, y - 26 * u]); for (const q of [-38, -31, -19, -13]) szL('#7d5230', 3.6 * u, [x + q * u, y - 24 * u], [x + q * u, y]); bizEl(x - 25 * u, y - 30 * u, 17 * u, 10 * u, '#a8703f'); bizEl(x - 38 * u, y - 44 * u, 6 * u, 14 * u, '#a8703f', -0.3); bizEl(x - 42 * u, y - 58 * u, 9 * u, 7 * u, '#a8703f'); bizEl(x - 50 * u, y - 57 * u, 3.6 * u, 3.6 * u, '#e0304a'); bizEl(x - 43 * u, y - 60 * u, 1.6 * u, 1.8 * u, '#222'); for (const q of [-40, -34]) { szL('#6b4a2a', 2.2 * u, [x + q * u, y - 64 * u], [x + (q + 3) * u, y - 80 * u]); szL('#6b4a2a', 2 * u, [x + (q + 1.5) * u, y - 72 * u], [x + (q - 5) * u, y - 79 * u]); } bizEl(x - 9 * u, y - 34 * u, 3 * u, 4 * u, '#fff'); },
  vonat(x, y, u) { szR(x - 48 * u, y - 4 * u, 96 * u, 3 * u, '#7a7a82'); [['#d6342b', -30], ['#4a90e0', 4], ['#5aa84a', 34]].forEach(([c, q], i) => { const cx = x + q * u; if (!i) { szR(cx - 16 * u, y - 28 * u, 30 * u, 18 * u, c); szR(cx + 2 * u, y - 42 * u, 14 * u, 32 * u, '#b5281f'); szR(cx + 5 * u, y - 38 * u, 8 * u, 9 * u, '#dff3fb'); szR(cx - 12 * u, y - 40 * u, 7 * u, 12 * u, '#33333b'); for (let k = 0; k < 3; k++) { const a = (time * 0.5 + k / 3) % 1; bizEl(cx - 8 * u + a * 14 * u, y - (44 + a * 32) * u, (3 + a * 6) * u, (3 + a * 5) * u, `rgba(200,205,215,${0.8 - a * 0.7})`); } } else { szR(cx - 13 * u, y - 24 * u, 26 * u, 14 * u, c); szR(cx - 7 * u, y - 34 * u, 14 * u, 10 * u, i === 1 ? '#ffd23a' : '#ff8fb4'); szR(cx - 1.5 * u, y - 34 * u, 3 * u, 10 * u, '#fff'); } for (const w of [-8, 8]) { bizEl(cx + w * u, y - 8 * u, 5 * u, 5 * u, '#33333b'); bizEl(cx + w * u, y - 8 * u, 2 * u, 2 * u, '#c9c9d2'); } }); },
};
SZEP_DRAW.padok = SZEP_DRAW.pad;
function drawSzepLights(x0, x1, y, r, xmas) {            // füzér két pont között, ívekben
  const n = Math.max(8, Math.round((x1 - x0) / 26)), at = (i) => [x0 + (x1 - x0) * i / n, y + Math.abs(Math.sin(i * Math.PI / 4)) * r * 3]; szL(xmas ? '#257a3e' : '#8a7a68', r * 0.5, ...Array.from({ length: n + 1 }, (_, i) => at(i)));
  for (let i = 0; i <= n; i++) { const [a, b] = at(i); if (xmas) szBulb(i, a, b + r, r); else { bizEl(a, b + r, r * 2, r * 2, 'rgba(255,232,150,0.3)'); bizEl(a, b + r, r, r, '#ffe99a'); } }
}
function drawSzepIcon(k, x, y, s, style = 0) {           // a lista képe; y: alja
  if (SZEP_DRAW[k]) { SZEP_DRAW[k](x, y, s / 104); return; }
  const l = x - s * 0.44, t = y - s * 0.86, w = s * 0.88, h = s * 0.8;
  if (k === 'fal' || k === 'szonyeg') { szR(l, t, w, h, k === 'fal' ? SZEP_COLORS[style] : SZ_BULB6[style]); ctx.strokeStyle = '#8a6a48'; ctx.lineWidth = 2; ctx.strokeRect(l, t, w, h); }
  else if (k === 'falminta') { szR(l, t, w, h, SZEP_COLORS[style % 6]); szepFace(Math.floor(style / 6), x, y - s * 0.42, s * 0.25); }
  else if (k === 'padlo') drawSzepFloor(style, l, t, w, h, s * 0.22);
  else if (k === 'ponyva') for (let i = 0; i < 6; i++) { const c = i % 2 ? '#fff' : SZ_BULB6[style]; szR(l + i * w / 6, t + h * 0.2, w / 6 + 0.5, h * 0.4, c); bizEl(l + (i + 0.5) * w / 6, t + h * 0.6, w / 12, h * 0.12, c); }
  else drawSzepLights(l, l + w, y - s * 0.55, s * 0.05, k === 'egosor');
}

// ---- a boltban: a fal, a pult eleje, a holmik helye (a buborék, a termék és a vevő elé semmi nem kerül: mind ezek mögött rajzolódik) ----
function szepSpots(V) {                                  // hely díszenként: [x, y (alja), méret]; a jobb oszlop a termék mellett áll
  const x0 = Math.min(W - 60, V.item.x + V.item.s * 0.5), cw = (W - x0) / 2, s = Math.min(cw * 1.02, (V.cy - 54) / 2.7), b = V.cy + 3, z = Math.min(H * 0.13, W * 0.07);
  return { kirakat: [V.item.x, b, V.item.s * 1.12], pad: [V.cust.x, b, H * 0.34], noveny: [V.exit.x + 12, b, H * 0.2], fa: [x0 + cw * 0.5, b - s * 0.95, s * 1.7], zokni: [x0 + cw * 1.5, b - s * 1.75, s * 0.95], koszoru: [x0 + cw * 1.5, b - s * 0.95, s * 0.8], cica: [x0 + cw * 0.5, b, s], ajandek: [x0 + cw * 1.5, b, s * 0.95], mezes: [W * 0.555, b, z], zene: [W * 0.555 + z * 0.95, b, z] };
}
function drawSzepScene(id, V, own = szepLook(id)) {      // a fal után, a vevő és a termék előtt
  if (szepOn(own, 'hopehely')) for (let i = 0; i < 5; i++) SZEP_DRAW.hopehely(W * (0.1 + i * 0.2), H * (0.36 + (i % 2) * 0.08), H * 0.0018);
  const P = szepSpots(V); for (const k of Object.keys(P)) if (szepOn(own, k)) { const [x, y, s] = P[k]; SZEP_DRAW[k](x, y, s / 100, k === 'kirakat' ? { back: true } : { happy: time < szepUi.petT }); }
}
function drawSzepSign(id, h, own = szepLook(id)) {       // a fejléc körül: égők, mikulássapka
  if (szepOn(own, 'cegtabla')) for (let i = 0, n = Math.max(6, Math.round(h.w / 26)); i <= n; i++) for (const y of [h.y, h.y + h.h]) szBulb(i + (y > h.y ? 2 : 0), h.x + h.w * i / n, y, 3);
  if (szepOn(own, 'sapka')) SZEP_DRAW.sapka(h.x + h.w - 12, h.y + 22, 0.34);
}
function szepPet(sx, sy) {                               // a bolti cica megsimogatása; igaz, ha rá esett a koppintás
  const s = player.shop; if (!s || !szepOn(szepLook(s.id), 'cica') || playInRoom(s) || (s.cash && s.doneT === -Infinity)) return false;
  const [x, y, z] = szepSpots(bizView(W, H, bizOpts(s).length)).cica, r = Math.max(22, z * 0.5); if (!inBox({ x: x - r, y: y - Math.max(44, z), w: 2 * r, h: Math.max(44, z) }, sx, sy)) return false;
  szepUi.petT = time + 2; soundPlay('dorombol'); soundPlay('miau', 0.45); return true;
}
function szepTick() {                                    // a zenedoboz: négy halk dallamrész, aztán szünet
  const s = player.shop; if (!s || !szepOn(szepLook(s.id), 'zene')) { szepUi.tune = null; return; }
  if (!szepUi.tune) szepUi.tune = { i: 0, t: time + 1.5 }; const q = szepUi.tune; if (time < q.t) return; soundPlay('dal' + (q.i + 1)); q.i = (q.i + 1) % 4; q.t = time + (q.i ? 1.75 : 9);
}

// ---- a BOLTSOR csarnokában ----
const SZEP_WING = 100;                                   // a csarnok két szélén ennyi hely marad a nagy díszeknek (bizLayout)
function drawSzepUnit(id, x, y, w, h) {                  // egy bolt homlokzatán, a kirakatüveg után, az ikon előtt
  const own = szepLook(id), gx = x + 12, gy = y + 34, gw = w - 24, gh = h - 74, k = Math.min(gw * 0.3, gh * 0.5) / 100, b = gy + gh;
  if (szepOn(own, 'padlo')) drawSzepFloor(szepStyle(own, 'padlo'), gx, gy + gh * 0.72, gw, gh * 0.28, 12);
  if (szepOn(own, 'kirakat')) for (const q of [-1, 1]) szP('#f07aa0', [gx + (q > 0 ? gw : 0), gy], [gx + gw * (q > 0 ? 0.62 : 0.38), gy], [gx + gw * (q > 0 ? 0.92 : 0.08), gy + gh * 0.5], [gx + (q > 0 ? gw : 0), gy + gh * 0.8]);
  if (szepOn(own, 'hopehely')) for (const q of [0.2, 0.8]) SZEP_DRAW.hopehely(gx + gw * q, gy + gh * 0.55, k);
  if (szepOn(own, 'zokni')) SZEP_DRAW.zokni(x + w / 2, gy + gh * 0.42, k * 1.2);
  const L = ['noveny', 'pad', 'zene', 'cica'].filter((q) => szepOn(own, q)), R = ['fa', 'mezes', 'ajandek'].filter((q) => szepOn(own, q));   // bal és jobb sarok: legfeljebb kettő-kettő fér
  L.slice(-2).forEach((q, i) => SZEP_DRAW[q](gx + gw * (0.14 + i * 0.2), b, k)); R.slice(0, 2).forEach((q, i) => SZEP_DRAW[q](gx + gw * (0.86 - i * 0.2), b, k));
}
function drawSzepUnitSign(id, x, y, w, h) {              // a homlokzat felirata körül
  const own = szepLook(id), t = y + h - 36; if (szepOn(own, 'cegtabla')) for (let i = 0; i <= 8; i++) for (const q of [t, t + 36]) szBulb(i + (q > t ? 1 : 0), x + w * i / 8, q, 2.4);
  if (szepOn(own, 'koszoru')) SZEP_DRAW.koszoru(x + 14, y + 58, 0.32); if (szepOn(own, 'sapka')) SZEP_DRAW.sapka(x + w - 12, t + 8, 0.3);
}
function drawSzepFloorRow(ox, oy, rw, rh) {              // a padló után, a boltok előtt
  if (!szepOn(szep.sor, 'szonyeg')) return; const c = SZ_BULB6[szepStyle(szep.sor, 'szonyeg')];
  for (const [y, h] of [[rh * 0.37 + 28, rh * 0.14 - 32], [rh * 0.81 + 30, rh * 0.19 - 42]]) { szR(ox + 14, oy + y, rw - 28, h, bizTint(c, 0.15)); szR(ox + 20, oy + y + 4, rw - 40, h - 8, bizTint(c, 0.45)); }
}
function drawSzepRow(ox, oy, rw, rh) {                   // a boltok után, az emberek előtt
  const on = (k) => szepOn(szep.sor, k), D = SZEP_DRAW, l = ox + SZEP_WING / 2 + 5, r = ox + rw - SZEP_WING / 2 - 5, f = oy + rh - 12;
  if (on('fuzer')) drawSzepLights(ox + 14, ox + rw - 14, oy + 12, 4, false); if (on('egosor')) drawSzepLights(ox + SZEP_WING, ox + rw - SZEP_WING, oy + rh * 0.505, 3.6, true);
  const a = time * 0.7, tx = l + Math.cos(a) * 24, ty = oy + rh * 0.4 + 4 + Math.sin(a) * 15, train = () => { ctx.save(); ctx.translate(tx, ty); if (Math.sin(a) < 0) ctx.scale(-1, 1); D.vonat(0, 0, 0.58); ctx.restore(); };   // a kisvonat a fa körül jár: hátul balról jobbra, elöl vissza
  if (on('vonat') && Math.sin(a) < 0) train(); if (on('nagyfa')) D.nagyfa(l, oy + rh * 0.4, 1.3); if (on('vonat') && Math.sin(a) >= 0) train();
  if (on('kut')) D.kut(l, oy + rh * 0.74, 0.95); if (on('szan')) D.szan(r, oy + rh * 0.27, 0.92); if (on('hoember')) D.hoember(r, oy + rh * 0.52, 1);
  if (on('padok')) for (const q of [0.3, 0.7]) D.pad(ox + rw * q, f, 0.62); if (on('viraglada')) for (const q of [0.17, 0.83]) D.viraglada(ox + rw * q, f, 0.72); if (on('lufikapu')) D.lufikapu(ox + rw / 2, f + 6, 0.78);
}

// ---- a gomb és a lap ----
const szepUi = { on: false, panel: null, body: null, title: null, tab: 0, pick: {}, msg: '', petT: -Infinity, tune: null, L: [], lockT: -Infinity };
const SZEP_LOCK = 450;                                    // nyitás és vétel után ennyi ms-ig nem fogad gombot a lap: a dupla koppintás ne vegye le rögtön (a játék ideje nyitott lapnál áll)
const szepOpen = () => szepUi.on;
const szepHall = () => !!(player.inHouse && player.inHouse.room && player.inHouse.room.biz && !player.shop);
function szepBtn() { return touchMode ? { x: W - bizRight(W) + 40, y: H - 172, w: 60, h: 56 } : { x: W - 104, y: H - 62, w: 92, h: 50 }; }   // a csarnokban: érintős módban az E gomb fölött; a boltban a bizView `pal` gombja
function drawSzepBtn() { if (!szepHall() || menuActive()) return; const q = szepBtn(); szR(q.x, q.y, q.w, q.h, 'rgba(255,216,74,0.95)'); ctx.strokeStyle = '#8a6a1e'; ctx.lineWidth = 2; ctx.strokeRect(q.x, q.y, q.w, q.h); if (touchMode) bizEmoji('🎨', q.x + q.w / 2, q.y + q.h / 2 + 1, 32); else { bizEmoji('🎨', q.x + 62, q.y + q.h / 2 + 1, 30); bizText('R', q.x + 26, q.y + 34, 24, 30, '#2a2210'); } ctx.textAlign = 'left'; }
function szepTap(sx, sy) { if (!szepHall() || menuActive() || mapOpen || !inBox(szepBtn(), sx, sy)) return false; openSzep(); return true; }
const szepHere = () => (player.shop ? { tab: SZEP_SHOP, own: szep.bolt[player.shop.id] || (szep.bolt[player.shop.id] = {}) } : { tab: SZEP_ROW, own: szep.sor });
function szepAct(k, what, style) {                       // a lap gombjai: 'vesz' | 'fel' | 'le' | 'stilus' | 'mind' | 'semmi'
  const { tab, own } = szepHere(), U = szepUi; U.msg = '';
  if (what === 'vesz') { const q = szepBuy(tab, own, k, player, U.pick[k] || 0); U.msg = q.msg; if (q.ok) U.lockT = performance.now() + SZEP_LOCK; soundPlay(q.ok ? 'vasarlas' : 'hibas'); }
  else if (what === 'mind' || what === 'semmi') { szepXmas(tab, own, what === 'mind'); soundPlay('disz'); }
  else if (what === 'stilus' && !own[k]) { U.pick[k] = style; soundPlay('lep'); }
  else if (own[k]) { szepWear(own, k, what !== 'le', what === 'stilus' ? style : undefined); soundPlay(what === 'le' ? 'lep' : 'disz'); }
  saveEconomy(); szepFill();
}
function szepIcon(k, size, style) { const c = helpEl('canvas', `flex:none;width:${size}px;height:${size}px;`), g = c.getContext ? c.getContext('2d') : null; c.width = c.height = Math.round(size * DPR); if (g) withCtx(g, () => { ctx.scale(DPR, DPR); drawSzepIcon(k, size / 2, size * 0.96, size * 0.96, style); }); return c; }
function szepFill() {
  const U = szepUi, B = U.body, { tab, own } = szepHere(), top = B.scrollTop || 0, was = (U.L.find((q) => typeof document !== 'undefined' && q === document.activeElement) || {}).szep; B.textContent = ''; U.L = [];
  // egy gomb csak akkor él, ha a koppintás már a lapon kezdődött (panel.armed, lásd panelShell): a lapot nyitó koppintás ne vegyen semmit
  const add = (p, tag, css, txt) => { const e = helpEl(tag, css, txt); p.appendChild(e); return e; }, btn = (p, id, css, txt, fn) => { const e = add(p, 'button', `min-height:44px;border:0;border-radius:10px;font:bold 15px sans-serif;cursor:pointer;touch-action:manipulation;color:#fff;${css}`, txt); e.szep = id; e.onclick = (ev) => { if ((U.panel.armed || !ev || ev.detail === 0) && performance.now() >= U.lockT) fn(); }; U.L.push(e); return e; };
  U.title.textContent = `🎨 ${player.shop ? bizOf(player.shop.id).label : 'BOLTSOR'}   💰 ${player.money} Ft`;
  const T = add(B, 'div', 'display:flex;flex-wrap:wrap;gap:8px;margin-bottom:10px;'); ['🎨 DÍSZEK', '🎄 KARÁCSONY'].forEach((t, i) => btn(T, 'lap' + i, `flex:1 1 130px;background:${U.tab === i ? '#c7563f' : 'rgba(255,255,255,.16)'};`, t, () => { U.tab = i; U.msg = ''; soundPlay('lep'); szepFill(); B.scrollTop = 0; }));
  const mine = Object.keys(own).filter((k) => tab[k].xmas); if (U.tab && mine.length) { const all = mine.every((k) => own[k][0]); btn(T, 'mind', 'flex:1 1 130px;background:#2f8f4a;', all ? 'MINDET LEVESZEM' : 'MINDET FELTESZEM', () => szepAct('', all ? 'semmi' : 'mind')); }
  add(B, 'div', `font:bold 16px/20px sans-serif;text-align:center;padding:8px;margin-bottom:10px;border-radius:10px;${U.msg ? 'background:#ffd84a;color:#2a2210;' : 'background:rgba(255,255,255,.09);'}`, U.msg || 'MIVEL DÍSZÍTESZ?');   // mindig van helye: az üzenettől nem ugrik el a lap
  const G = add(B, 'div', 'display:grid;grid-template-columns:repeat(auto-fill,minmax(min(230px,100%),1fr));gap:10px;');
  for (const k of Object.keys(tab)) {
    const d = tab[k]; if (!!d.xmas !== (U.tab === 1)) continue; const o = own[k], st = o ? o[1] : U.pick[k] || 0, rich = player.money >= d.price;
    const c = add(G, 'div', `box-sizing:border-box;padding:8px;border-radius:12px;background:${o && o[0] ? 'rgba(80,190,110,.28)' : 'rgba(255,255,255,.09)'};`), r = add(c, 'div', 'display:flex;align-items:center;gap:10px;'), pic = add(r, 'div', 'flex:none;border-radius:10px;background:#e6dccb;line-height:0;'); pic.appendChild(szepIcon(k, 72, st));
    const q = add(r, 'div', 'flex:1;min-width:0;'); add(q, 'div', 'font:bold 15px sans-serif;margin-bottom:6px;', d.label + (o && o[0] ? ' ✔' : ''));
    btn(q, k, `width:100%;background:${o ? (o[0] ? '#5a6478' : '#2f8f4a') : rich ? '#2f8f4a' : '#8a5a4a'};`, o ? (o[0] ? 'LEVESZEM' : 'FELTESZEM') : `${d.price} Ft`, () => szepAct(k, o ? (o[0] ? 'le' : 'fel') : 'vesz'));
    const pick = (n, now, to, id = ':') => { const w = add(c, 'div', 'display:flex;flex-wrap:wrap;gap:4px;margin-top:6px;'); for (let i = 0; i < n; i++) { const e = btn(w, k + id + i, `flex:none;width:44px;padding:0;line-height:0;background:#e6dccb;box-sizing:border-box;border:3px solid ${i === now ? '#ffd84a' : 'transparent'};`, '', () => szepAct(k, 'stilus', to(i))); e.ariaLabel = `${d.label} ${i + 1}`; e.appendChild(szepIcon(k, 36, to(i))); } };
    if (k === 'falminta') { pick(3, Math.floor(st / 6), (i) => i * 6 + st % 6); pick(6, st % 6, (i) => Math.floor(st / 6) * 6 + i, '::'); } else if (d.styles) pick(d.styles, st, (i) => i);
  }
  B.scrollTop = top; if (was) { const e = U.L.find((q) => q.szep === was); if (e && e.focus) e.focus({ preventScroll: true }); }   // a fókusz ugyanazon a gombon marad, akkor is, ha elé új gomb került
}
function openSzep() {                                    // R / 🎨: a boltban a bolté, a csarnokban a soré
  const U = szepUi; if (!U.panel || U.on || mapOpen || helpOpen() || bagOpen() || cheatOpen() || napOpen() || futOpen() || player.list || !(player.shop || szepHall())) return false;
  if (!player.shop && !bizCount()) { showMsg('ELŐBB NYISS ITT EGY BOLTOT!'); return false; }
  releaseKeys(); navClear(); U.pick = {}; U.msg = ''; U.L = []; U.lockT = performance.now() + SZEP_LOCK; U.on = true; szepFill(); U.panel.armed = false; U.panel.style.display = 'flex'; U.body.scrollTop = 0; soundPlay('disz'); return true;
}
function closeSzep() { if (!szepUi.on || !szepUi.panel) return; szepUi.on = false; szepUi.panel.style.display = 'none'; if (typeof document !== 'undefined' && document.activeElement && document.activeElement.blur) document.activeElement.blur(); }
function szepKey(e) {                                    // igaz, ha a szépítésé volt a billentyű (nyitva mindent elnyel); nyilak: a következő gomb, E: megnyomja
  const plain = !e.ctrlKey && !e.metaKey && !e.altKey, r = (e.key === 'r' || e.key === 'R') && plain && !e.repeat, U = szepUi;
  if (!U.on) return r ? openSzep() : false; if (!plain) return true;
  if (r || e.key === 'Escape') { closeSzep(); return true; }
  const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key], i = U.L.indexOf(document.activeElement);
  if (d && U.L.length) { const q = U.L[i < 0 ? (d > 0 ? 0 : U.L.length - 1) : (i + d + U.L.length) % U.L.length]; if (q.focus) q.focus(); if (e.preventDefault) e.preventDefault(); }
  else if ((e.key === 'e' || e.key === 'E') && !e.repeat && i >= 0) U.L[i].onclick();
  return true;
}
function initSzepUi() { const S = panelShell(closeSzep, 'Amit megvettél, a tiéd marad: ingyen le- és felteheted'); if (S) Object.assign(szepUi, { on: false, panel: S.panel, body: S.body, title: S.title }); }
