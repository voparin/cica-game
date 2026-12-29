'use strict';
// Kliens-modul (a game.js ELŐTT töltődik, közös globális tér): betöltéskor csak definiál; a game.js, a shops.js és a hair.js neveit csak a függvények használják, futás közben.
// ===== FABRIKA (ADR-0061): a BOLTSOR barkácsműhelye – reggel fából ünnepi formákat készítesz, délután a vevők megveszik =====
// Két folyamat, a műhely saját idejével (nem a játék órája): fab.open = false: reggel (ünnep → forma → fűrész → csiszoló → szín → ecset → POLCRA),
// true: délután (a vevő egy formát kér: leveszed a polcról; ami nincs ott, azt elkészítheted neki). FAB_MIN darabtól a NYITÁS gombbal nyitsz; ha elfogy a polc, új reggel jön.
// A polc a boltokkal együtt mentődik (packBiz `polc` mezője). A szerszám vezetése a hair.js-ből (hairWork, hairTo). Nincs idő, nincs büntetés.
// Új forma: FAB_FORM sor (say: tárgyeset; half: a jobb oldal pontjai fentről lefelé, tükrözve; pts: teljes körvonal; soft: lekerekített) + FAB_THEME + BIZ_THING + (ha kell) arc a fabFace-ben.
const FAB_MAX = 6, FAB_MIN = 3;
const FAB_THEME = Object.freeze({ KARACSONY: ['FENYO', 'FCSILLAG', 'ANGYAL', 'HOEMBER'], SZULINAP: ['FTORTA', 'LUFI', 'FSZIV', 'SZAM'], HUSVET: ['NYUSZI', 'FTOJAS', 'CSIBE', 'BARANY'] });
const FAB_FORM = Object.freeze({
  FENYO: { say: 'FENYŐT', half: [[0, -92], [17, -68], [9, -68], [26, -45], [15, -45], [34, -20], [6, -20], [6, -7]] },
  FCSILLAG: { say: 'CSILLAGOT', in: [[0, -70], [-22, -54], [22, -54], [-13, -26], [13, -26]], pts: Array.from({ length: 10 }, (_, i) => { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 18 : 42; return [Math.cos(a) * r, -46 + Math.sin(a) * r]; }) },
  ANGYAL: { say: 'ANGYALT', soft: true, half: [[0, -92], [11, -87], [12, -74], [7, -65], [16, -60], [38, -72], [40, -50], [17, -40], [28, -9]] },
  HOEMBER: { say: 'HÓEMBERT', soft: true, half: [[0, -92], [12, -88], [16, -76], [10, -65], [21, -58], [23, -46], [15, -38], [29, -29], [30, -14], [18, -6]] },
  FTORTA: { say: 'TORTÁT', half: [[0, -94], [5, -85], [3, -74], [20, -74], [20, -48], [34, -48], [34, -9]] },
  LUFI: { say: 'LUFIT', soft: true, half: [[0, -93], [21, -87], [31, -67], [25, -46], [9, -29], [3, -24], [9, -10]] },
  FSZIV: { say: 'SZÍVET', soft: true, half: [[0, -66], [10, -84], [29, -86], [40, -68], [33, -45], [16, -24], [0, -8]] },
  SZAM: { say: 'HETES SZÁMOT', in: [[-14, -80], [16, -80], [13, -60], [5, -38], [-4, -18]], pts: [[-28, -90], [31, -90], [31, -72], [2, -8], [-19, -8], [9, -70], [-28, -70]] },
  NYUSZI: { say: 'NYUSZIT', soft: true, half: [[0, -64], [4, -90], [14, -95], [19, -82], [14, -62], [24, -51], [23, -35], [15, -28], [28, -14], [20, -6]] },
  FTOJAS: { say: 'TOJÁST', soft: true, half: [[0, -92], [17, -81], [30, -54], [31, -33], [22, -14], [8, -7]] },
  CSIBE: { say: 'CSIBÉT', soft: true, half: [[0, -90], [15, -85], [20, -70], [15, -59], [38, -52], [28, -34], [22, -16], [10, -7]] },
  BARANY: { say: 'BÁRÁNYT', soft: true, half: [[0, -86], [11, -92], [19, -82], [34, -78], [25, -66], [21, -61], [32, -51], [33, -35], [25, -21], [17, -19], [17, -6], [6, -6], [5, -17]] },
});
const FAB_FORMS = Object.keys(FAB_FORM), FAB_PAINT = Object.freeze({ FNATUR: '#d9ab6c', FFEHER: '#ffffff', FPIROS: '#e2503f', FSARGA: '#ffcf3f', FZOLD: '#57a951', FROZSA: '#f58ab8' }), FAB_PAINTS = Object.keys(FAB_PAINT);
const FAB_DO = { FURESZ: 'FŰRÉSZELD KÖRBE A VONALAT!', CSISZOLO: 'CSISZOLD SIMÁRA!', ECSET: 'FESTD KI!' };
const FAB_IN = [[-9, -58], [9, -58], [-10, -38], [10, -38], [0, -22]];   // csiszolás és festés: öt pont a forma belsejében (ahol ez nem jó, a forma saját `in` pontjai)
const fabIn = (f) => (FAB_FORM[f] && FAB_FORM[f].in) || FAB_IN;
const fabLine = (f) => { const q = FAB_FORM[f]; return q.pts || [...q.half, ...q.half.slice().reverse().filter((p) => p[0] > 0).map(([x, y]) => [-x, y])]; };
const fabCut = Object.fromEntries(FAB_FORMS.map((f) => {   // a fűrész célpontjai: tíz egyenletes pont a körvonalon
  const L = fabLine(f), seg = L.map((p, i) => { const q = L[(i + 1) % L.length]; return [p, q, Math.hypot(q[0] - p[0], q[1] - p[1])]; }), all = seg.reduce((a, q) => a + q[2], 0);
  return [f, Array.from({ length: 10 }, (_, i) => { let d = all * i / 10; for (const [p, q, l] of seg) { if (d <= l) return [p[0] + (q[0] - p[0]) * d / l, p[1] + (q[1] - p[1]) * d / l]; d -= l; } return L[0]; })];
}));
let fab = { shelf: [], open: false };                    // shelf: [{ f: forma, c: szín }] (≤ FAB_MAX); open: délután van

// ---- mentés: a cica.shops / buildProgress().shops `polc` mezője: [nyitva 0/1, [[forma, szín], …]] ----
const packFab = (o = fab) => [o.open ? 1 : 0, o.shelf.map((q) => [q.f, q.c])];
function cleanFab(o) {
  const shelf = Array.isArray(o) && Array.isArray(o[1]) ? o[1].filter((q) => Array.isArray(q) && hasOwn(FAB_FORM, q[0]) && hasOwn(FAB_PAINT, q[1])).slice(0, FAB_MAX).map((q) => ({ f: q[0], c: q[1] })) : [];
  return { shelf, open: shelf.length > 0 && o[0] === 1 };
}

// ---- a rendelés és a menete (a bizOrder / bizStage hívja) ----
function fabOrder(o, n, seed) {                          // reggel nincs vevő; délután többnyire olyat kérnek, ami a polcon van, minden negyedik vevő mást
  if (!fab.open) return { ...o, day: 'reggel' };
  const have = FAB_FORMS.filter((f) => fab.shelf.some((q) => q.f === f)), miss = FAB_FORMS.filter((f) => !have.includes(f)), make = n % 4 === 3, L = make ? miss : have, form = L[Math.floor(rand01(n + 1, seed + 3, 619) * L.length) % L.length];
  const opts = [form, ...have.filter((f) => f !== form).map((f, i) => [rand01(n + 1, seed + 20 + i, 619), f]).sort((a, b) => a[0] - b[0]).slice(0, 3).map((q) => q[1])];
  return { ...o, day: 'delutan', form, make, opts: opts.map((f, i) => [rand01(n + 1, seed + 40 + i, 619), f]).sort((a, b) => a[0] - b[0]).map((q) => q[1]) };
}
function fabStage(o, got) {                              // a munka sora: … → fűrész → csiszoló → szín → (ecset) → kész
  const work = (g, end) => { const c = g[2]; return !g.length ? { tool: 'FURESZ' } : g.length === 1 ? { tool: 'CSISZOLO' } : g.length === 2 ? { ask: 'MILYEN SZÍNŰ LEGYEN?', opts: FAB_PAINTS } : g.length === 3 && c !== 'FNATUR' ? { tool: 'ECSET' } : end; };
  const fin = (q) => (q.tool ? { ask: FAB_DO[q.tool], opts: [], ok: ['KESZ'], tool: q.tool } : { ...q, ok: q.ok || q.opts });
  if (o.day === 'delutan') {
    const end = { ask: 'KÉSZ! ADD ODA!', opts: ['AD'], end: true };
    if (!o.make) return fin(got.length ? end : { ask: 'MELYIKET KÉRI? VEDD LE A POLCRÓL!', opts: o.opts, ok: [o.form] });
    return fin(got.length ? work(got.slice(1), end) : { ask: 'EZ NINCS A POLCON. KÉSZÍTSD EL NEKI!', opts: ['KESZITEM'] });
  }
  const themes = Object.keys(FAB_THEME), n = fab.shelf.length;
  if (!got.length) return fin(n >= FAB_MAX ? { ask: 'TELE A POLC! JÖHETNEK A VEVŐK!', opts: ['NYITAS'] } : { ask: 'MILYEN ÜNNEPRE KÉSZÍTESZ FORMÁT?', opts: n >= FAB_MIN ? [...themes, 'NYITAS'] : themes });
  if (got.length === 1) return fin({ ask: 'MI LEGYEN BELŐLE?', opts: FAB_THEME[got[0]] || FAB_THEME.KARACSONY });
  return fin(work(got.slice(2), { ask: 'GYÖNYÖRŰ! TEDD A POLCRA!', opts: ['POLCRA'], end: true }));
}
const fabForm = (o, got) => (o.day === 'delutan' ? o.form : got[1]) || '';   // amin épp dolgozunk
const fabWork = (o, got) => got.slice(o.day === 'delutan' ? 1 : 2);          // a munka eddigi lépései: [fűrész, csiszoló, szín, ecset]
function fabSpots(o, t, got) { return t === 'FURESZ' ? fabCut[fabForm(o, got)] || [] : fabIn(fabForm(o, got)); }
function fabAct(s, k) {                                  // a két folyamat saját gombjai; igaz, ha elintézte
  if (k === 'NYITAS') { fab.open = true; bizNext(s); saveEconomy(); return true; }
  if (k !== 'POLCRA') return false;
  fab.shelf.push({ f: fabForm(s.o, s.got), c: fabWork(s.o, s.got)[2] }); bizNext(s); s.okT = time; saveEconomy(); return true;
}
function fabSold(s) {                                    // eladtuk: lekerül a polcról; az utolsó után új reggel jön
  if (!s.o.make) { const i = fab.shelf.findIndex((q) => q.f === s.o.form); if (i >= 0) { s.o.sold = fab.shelf[i].c; fab.shelf.splice(i, 1); } }
  if (!fab.shelf.length) fab.open = false;
}

// ---- rajz ----
function fabPath(f) {
  const L = fabLine(f), n = L.length, mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; ctx.beginPath();
  if (FAB_FORM[f].soft) { const m = mid(L[n - 1], L[0]); ctx.moveTo(m[0], m[1]); L.forEach((p, i) => { const q = mid(p, L[(i + 1) % n]); ctx.quadraticCurveTo(p[0], p[1], q[0], q[1]); }); } else L.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
  ctx.closePath();
}
function fabFace(f, c) {                                 // a kész forma rajzolt részletei; fehér formán a fehér minták rózsaszínek
  const wh = c === 'FFEHER' ? '#f58ab8' : '#ffffff';
  const ln = (L, col = '#4a3020', w = 2) => { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); L.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.stroke(); }, eye = (y, d = 5) => { bizEl(-d, y, 2, 2.4, '#33231a'); bizEl(d, y, 2, 2.4, '#33231a'); }, smile = (y) => { ctx.strokeStyle = '#33231a'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(0, y, 4, 0.3, Math.PI - 0.3); ctx.stroke(); };
  if (f === 'FENYO') [[0, -74, wh], [-8, -52, '#ffe08a'], [9, -50, wh], [-15, -28, wh], [2, -30, '#ffe08a'], [17, -27, wh]].forEach(([x, y, q]) => bizEl(x, y, 3, 3, q));
  else if (f === 'FCSILLAG') { eye(-50, 7); smile(-45); }
  else if (f === 'ANGYAL') { eye(-78, 4); smile(-75); ctx.strokeStyle = '#f0b429'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.ellipse(0, -90, 11, 3.6, 0, 0, Math.PI * 2); ctx.stroke(); ln([[-13, -26], [13, -26]], wh, 2.5); ln([[-17, -18], [17, -18]], wh, 2.5); }
  else if (f === 'HOEMBER') { eye(-79); ctx.fillStyle = '#f08a2c'; ctx.beginPath(); ctx.moveTo(0, -76); ctx.lineTo(10, -73); ctx.lineTo(0, -71); ctx.closePath(); ctx.fill(); [-54, -46, -26, -17].forEach((y) => bizEl(0, y, 2.2, 2.2, '#33231a')); }
  else if (f === 'FTORTA') { bizEl(0, -86, 2.6, 5, '#ffb52e'); [-12, 0, 12].forEach((x) => bizEl(x, -72, 6, 5, wh)); [-25, -12, 0, 12, 25].forEach((x) => bizEl(x, -46, 6.5, 5.5, wh)); ln([[-34, -24], [34, -24]], wh, 3); }
  else if (f === 'LUFI') { bizEl(-11, -72, 5, 9, 'rgba(255,255,255,0.6)', 0.4); ln([[-5, -25], [5, -25]], '#4a3020', 2.5); }
  else if (f === 'FSZIV') bizEl(-20, -68, 5, 8, 'rgba(255,255,255,0.6)', 0.5);
  else if (f === 'SZAM') [[-18, -80], [0, -80], [19, -80], [12, -58], [2, -36], [-7, -18]].forEach(([x, y]) => bizEl(x, y, 3, 3, wh));
  else if (f === 'NYUSZI') { eye(-50, 7); bizEl(0, -44, 2.6, 2, '#e0608a'); smile(-42); bizEl(-10, -78, 2.4, 9, 'rgba(255,255,255,0.55)', -0.1); bizEl(10, -78, 2.4, 9, 'rgba(255,255,255,0.55)', 0.1); }
  else if (f === 'FTOJAS') { for (const y of [-64, -30]) ln(Array.from({ length: 9 }, (_, i) => [-24 + i * 6, y + (i % 2 ? 5 : -2)]), wh, 3); [-16, 0, 16].forEach((x) => bizEl(x, -46, 3.4, 3.4, wh)); }
  else if (f === 'CSIBE') { eye(-76, 6); ctx.fillStyle = '#f08a2c'; ctx.beginPath(); ctx.moveTo(-5, -71); ctx.lineTo(5, -71); ctx.lineTo(0, -64); ctx.closePath(); ctx.fill(); ln([[-20, -46], [-14, -40], [-20, -36]], wh, 2.5); ln([[20, -46], [14, -40], [20, -36]], wh, 2.5); }
  else if (f === 'BARANY') { bizEl(0, -71, 11, 12, '#5a4334'); bizEl(-4, -73, 2, 2.4, '#ffffff'); bizEl(4, -73, 2, 2.4, '#ffffff'); for (const [x, y] of [[-15, -48], [0, -50], [15, -48], [-10, -34], [8, -33]]) { ctx.strokeStyle = wh; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, 5, 0.3, 4.4); ctx.stroke(); } }
}
function drawFabPiece(f, c, x, y, u, rough = 0) {        // egy kivágott forma (alja: y, ~94 egység magas); c: szín vagy '' (még festetlen); rough 1..0: mennyire érdes
  ctx.save(); ctx.translate(x, y); ctx.scale(u, u); ctx.lineJoin = 'round'; ctx.lineCap = 'round'; const col = c ? FAB_PAINT[c] : '#d9ab6c';
  ctx.save(); ctx.translate(2.5, 2.5); fabPath(f); ctx.fillStyle = shade(col, 0.35); ctx.fill(); ctx.restore(); fabPath(f); ctx.fillStyle = col; ctx.fill();
  if (!c || c === 'FNATUR') { ctx.save(); fabPath(f); ctx.clip(); ctx.strokeStyle = 'rgba(140,90,40,0.35)'; ctx.lineWidth = 1.5; for (let i = -4; i <= 4; i++) { ctx.beginPath(); ctx.moveTo(i * 10 - 3, -96); ctx.quadraticCurveTo(i * 10 + 6, -50, i * 10 - 2, 0); ctx.stroke(); } if (rough > 0) for (let i = 0; i < 40 * rough; i++) bizEl(-34 + (i * 29) % 70, -90 + (i * 47) % 84, 2.2, 1.2, 'rgba(110,65,25,0.7)', i); ctx.restore(); }
  fabPath(f); ctx.strokeStyle = shade(col, 0.45); ctx.lineWidth = 2; ctx.stroke(); if (c) fabFace(f, c); ctx.restore();
}
function drawFabThing(k, x, y, s) {                      // gombok és szerszámok ~s × s; false: nem ismeri
  if (hasOwn(FAB_FORM, k)) { const q = fab.open && fab.shelf.find((e) => e.f === k); drawFabPiece(k, q ? q.c : 'FNATUR', x, y + s * 0.47, s / 100); return true; }
  if (!hasOwn(FAB_PAINT, k) && !hasOwn(FAB_DO, k)) return false; ctx.save(); ctx.translate(x, y); ctx.scale(s / 40, s / 40); ctx.lineCap = 'round'; const box = (a, b, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(a, b, w, h); };
  if (k === 'FURESZ') { ctx.rotate(Math.PI / 4); box(-22, -5, 30, 10, '#cfd6dc'); ctx.fillStyle = '#8a949c'; for (let i = 0; i < 7; i++) { ctx.beginPath(); ctx.moveTo(-22 + i * 4.2, 5); ctx.lineTo(-18 + i * 4.2, 5); ctx.lineTo(-20 + i * 4.2, 9); ctx.closePath(); ctx.fill(); } box(8, -7, 13, 14, '#c7563f'); box(12, -3, 5, 6, '#7a2f20'); }
  else if (k === 'CSISZOLO') { box(-16, -9, 32, 13, '#b98552'); box(-16, 4, 32, 5, '#8a4f2a'); bizEl(0, -10, 9, 5, '#d9a56c'); }
  else if (k === 'ECSET') { ctx.rotate(-Math.PI / 4); box(-3, -4, 6, 22, '#c7563f'); box(-5, -9, 10, 6, '#b8c0c8'); bizEl(0, -13, 5, 7, '#6fb8f0'); }
  else if (k === 'FNATUR') { box(-15, -9, 30, 20, '#d9ab6c'); ctx.strokeStyle = '#a8743c'; ctx.lineWidth = 1.5; for (const d of [-4, 1, 6]) { ctx.beginPath(); ctx.moveTo(-13, d); ctx.quadraticCurveTo(0, d - 4, 13, d); ctx.stroke(); } }
  else { box(-13, -6, 26, 21, '#cfd6dc'); bizEl(0, 15, 13, 4, '#b8c0c8'); bizEl(0, -6, 13, 5, FAB_PAINT[k]); box(-9, -5, 5, 11, FAB_PAINT[k]); bizEl(-6.5, 6, 2.5, 3, FAB_PAINT[k]); }
  ctx.restore(); return true;
}
function drawFabShelf(x, y, w, h) {                      // a polc hat hellyel
  ctx.fillStyle = '#a0703f'; ctx.fillRect(x, y, w, h); ctx.fillStyle = '#f3e2c4'; ctx.fillRect(x + 5, y + 5, w - 10, h - 10); const cw = (w - 10) / 3, ch = (h - 10) / 2, u = Math.min((ch - 14) / 98, (cw - 6) / 84);
  for (let r = 0; r < 2; r++) { ctx.fillStyle = '#a0703f'; ctx.fillRect(x, y + 5 + (r + 1) * ch - 6, w, 6); }
  for (let i = 0; i < FAB_MAX; i++) { const q = fab.shelf[i], cx = x + 5 + (i % 3 + 0.5) * cw, by = y + 5 + (Math.floor(i / 3) + 1) * ch - 7; if (q) drawFabPiece(q.f, q.c, cx, by, u); else bizEl(cx, by - 2, Math.min(cw, ch) * 0.2, 2, 'rgba(120,80,40,0.25)'); }
}
function drawFabWindow(s, V, am0) {                         // ablak: reggel felkel a nap, délután magasan jár
  const am = s.o.day !== 'delutan', r = Math.min(H * 0.13, W * 0.075), x = V.cust.x, y = 62 + r, q = Math.min(1, (time - s.t0) / 1.5); ctx.save(); ctx.fillStyle = '#8a5a34'; ctx.fillRect(x - r - 5, y - r - 5, 2 * r + 10, 2 * r + 10); ctx.beginPath(); ctx.rect(x - r, y - r, 2 * r, 2 * r); ctx.clip();
  ctx.fillStyle = am ? '#ffe0c0' : '#8fd0f5'; ctx.fillRect(x - r, y - r, 2 * r, 2 * r); bizEl(x + (am ? -r * 0.3 : r * 0.35), am ? y + r * (1.1 - q * 0.75) : y - r * 0.4, r * 0.32, r * 0.32, am ? '#ff9f43' : '#ffd23a'); bizEl(x, y + r * 1.05, r * 1.5, r * 0.45, '#7fbf5a'); ctx.restore();
  ctx.fillStyle = '#8a5a34'; ctx.fillRect(x - 2, y - r, 4, 2 * r); if (am) bizText(am0, x, y + r + 24, 16, 2 * r + 30, '#5a3a20');
}
function drawFabLeft(s, V) {                             // reggel, a vevő helyén: a polc, és hogy mennyi kell még a nyitáshoz
  const B = V.bubble, n = fab.shelf.length, h = B.h - 26; drawFabShelf(B.x, B.y, B.w, h); bizText(n >= FAB_MAX ? 'TELE A POLC!' : n >= FAB_MIN ? 'MÁR NYITHATSZ!' : `MÉG ${FAB_MIN - n} KELL A NYITÁSHOZ`, B.x + B.w / 2, B.y + h + 20, 17, B.w, n >= FAB_MIN ? '#2f6b3a' : '#5a3a20');
}
function drawFabWish(s, B) {                             // délután: a vevő képpel és szóval kéri a formát
  const f = s.o.form, x = B.x + B.w / 2, big = Math.max(13, Math.min(24, B.h * 0.15)), ph = B.h - 2 * big - 18, th = Object.keys(FAB_THEME).find((k) => FAB_THEME[k].includes(f)), done = s.doneT > -Infinity;
  if (done) { bizEmoji('😊', x, B.y + 6 + ph / 2, ph * 0.8); bizText('KÖSZÖNÖM!', x, B.y + B.h - 12, big, B.w - 12, '#3a2c20'); return; }
  drawFabPiece(f, 'FNATUR', x, B.y + 6 + ph, ph / 98); bizText(`${FAB_FORM[f].say} KÉREK`, x, B.y + B.h - big - 12, big, B.w - 12, '#3a2c20'); bizText({ KARACSONY: 'KARÁCSONYRA!', SZULINAP: 'SZÜLINAPRA!', HUSVET: 'HÚSVÉTRA!' }[th], x, B.y + B.h - 8, big, B.w - 12, '#2f6b3a');
}
function drawFabProduct(s, x, y, u) {                    // a munkapad: polc (délután, választás előtt), nyers deszka, a vágás vonala, a készülő forma és a szerszám
  const o = s.o, f = fabForm(o, s.got), g = fabWork(o, s.got), t = hairWork(s), w = s.work, hit = (w && t && w.hit) || [], part = hit.length ? hit.filter(Boolean).length / hit.length : 0;
  if (o.day === 'delutan' && !o.make) { if (!s.got.length) drawFabShelf(x - 48 * u, y - 100 * u, 104 * u, 98 * u); else { const q = fab.shelf.find((e) => e.f === f); drawFabPiece(f, o.sold || (q ? q.c : 'FNATUR'), x, y - 2 * u, u); } return; }
  if (!f || !g.length) {                                 // deszka
    ctx.fillStyle = '#b98552'; ctx.fillRect(x - 47 * u, y - 98 * u, 94 * u, 98 * u); ctx.fillStyle = '#e0b678'; ctx.fillRect(x - 45 * u, y - 96 * u, 90 * u, 94 * u); ctx.strokeStyle = 'rgba(140,90,40,0.35)'; ctx.lineWidth = 1.5 * u; for (let i = -3; i <= 3; i++) { ctx.beginPath(); ctx.moveTo(x + i * 13 * u, y - 96 * u); ctx.quadraticCurveTo(x + (i * 13 + 7) * u, y - 50 * u, x + i * 13 * u, y - 2 * u); ctx.stroke(); }
    if (!f) return; ctx.save(); ctx.translate(x, y); ctx.scale(u, u); ctx.lineJoin = 'round'; fabPath(f); ctx.strokeStyle = '#5a3a20'; ctx.lineWidth = 2.5; if (ctx.setLineDash) ctx.setLineDash([6, 4]); ctx.stroke(); if (ctx.setLineDash) ctx.setLineDash([]);
    fabCut[f].forEach(([a, b], i) => { if (hit[i]) bizEl(a, b, 4, 4, '#7a4a20'); }); ctx.restore();
  } else { const painting = t === 'ECSET', c = g[2] && !painting ? g[2] : ''; drawFabPiece(f, c, x, y, u, g.length > 1 ? 0 : 1 - part); if (painting) { ctx.save(); ctx.translate(x, y); ctx.scale(u, u); fabPath(f); ctx.clip(); fabIn(f).forEach(([a, b], i) => { if (hit[i]) bizEl(a, b, 24, 20, FAB_PAINT[g[2]]); }); ctx.restore(); } }
  if (t && w) { ctx.save(); ctx.translate(x, y); ctx.scale(u, u); hairRings(fabSpots(o, t, s.got), w.hit); const j = time - (w.okT || -9) < 0.25 ? Math.sin(time * 50) * 1.5 : 0; if (t === 'FURESZ' && time - (w.okT || -9) < 0.5) for (let i = 0; i < 5; i++) bizEl(w.x + (i - 2) * 4, w.y + 4 + ((time * 40 + i * 7) % 14), 1.2, 1.2, '#f0d8a8'); drawFabThing(t, w.x + 12 + j, w.y + 12, 32); ctx.restore(); }
}
