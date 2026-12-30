'use strict';
// Kliens-modul (a game.js ELŐTT töltődik, közös globális tér): betöltéskor csak definiál; a többi modul neveit csak a függvények használják, futás közben.
// ===== SZOLGÁLTATÁSOK (ADR-0073) a második boltsoron: mosoda, szerviz, nyomozóiroda =====
// A menet a piac.js lépéstáblája (o.lep → piacStage), a gombok a PIAC_THING-ben, a rajzuk itt (drawSzolgThing). A rendelés o.szolg mezője jelzi, hogy a termék és a buborék is itt rajzolódik.
const SZOLG = ['mosoda', 'szerviz', 'nyomozo'];
const MOS_RUHA = ['P_RPOLO', 'P_RNADRAG', 'P_RSZOKNYA', 'P_RZOKNI', 'P_RPULCSI'], MOS_COLOR = ['#e0506a', '#4a90e0', '#4fae5a', '#f0a830'], MOS_WHITE = '#fbfbf8', MOS_KOSAR = ['P_KFEHER', 'P_KSZINES'], MOS_STEP = ['P_MPOR', 'P_MGEP', 'P_MKOTEL', 'P_MVASALO'];
const SZERV = Object.freeze({                            // tárgy → a kis baj szövege, a hozzá való szerszám, és mi áll a buborékban, ha menthetetlen (a macinál nincs ilyen: őt mindig megvarrjuk); jo2: ez a szerszám is segíthetne, ezért nem kerül a rossz válaszok közé
  P_TELO: { baj: 'ROSSZ AZ ELEME', fix: 'P_ELEM', vege: 'DARABOKRA TÖRT!' }, P_KONZOL: { baj: 'KILAZULT A GOMBJA', fix: 'P_CSAVARH', jo2: 'P_RAGASZTO', vege: 'DARABOKRA TÖRT!' }, P_SZEK: { baj: 'MEGREPEDT', fix: 'P_RAGASZTO', vege: 'DARABOKRA TÖRT!' },
  P_PLUSS: { baj: 'KILYUKADT', fix: 'P_TU', jo2: 'P_RAGASZTO' }, P_LAMPA: { baj: 'KIÉGETT AZ IZZÓJA', fix: 'P_IZZO', vege: 'DARABOKRA TÖRT!' },
}), SZERV_ALL = Object.keys(SZERV), SZERV_FIX = SZERV_ALL.map((k) => SZERV[k].fix), SZERV_MIT = ['P_JAVIT', 'P_CSERE'];
const NYOM_KI = Object.freeze({ P_SARI: { hair: '#7a4a24', skin: '#f3cda4', shirt: '#e86ab0', print: 0 }, P_BENCE: { hair: '#2a211c', skin: '#e0b080', shirt: '#4a90e0', print: 1 }, P_PANNI: { hair: '#e8a24a', skin: '#f6d8b8', shirt: '#4fae5a', print: 2 }, P_MARCI: { hair: '#b8482a', skin: '#c98a5a', shirt: '#f0a830', print: 3 } }), NYOM_KIK = Object.keys(NYOM_KI);
const NYOM_UGY = Object.freeze([['🎂', 'KI ETTE MEG', 'A TORTÁMAT?'], ['⚽', 'KI VITTE EL', 'A LABDÁMAT?'], ['🏺', 'KI TÖRTE EL', 'A VÁZÁMAT?'], ['🧁', 'KI KÓSTOLTA MEG', 'A SÜTIMET?']]), NYOM_STEP = ['P_NAGYITO', 'P_ECSET', 'P_SZALAG'];

function szolgOrder(o, T) {                              // T: a piacOrder véletlenjei { rnd, mix, int, turn, one }
  const { rnd, mix, turn, one } = T, q = { ...o, szolg: o.id, db: 1 }, think = (s) => ({ ...s, think: true });
  if (o.id === 'mosoda') {                               // 1–3 ruha, mind fehér vagy mind színes; darabonként fizetnek
    const first = turn(MOS_RUHA), ruha = [first, ...mix(MOS_RUHA.filter((k) => k !== first))].slice(0, 1 + Math.min(o.lv, 1) + (o.lv > 1 ? 1 : 0)), feher = rnd() < 0.5, cols = mix(MOS_COLOR), szin = ruha.map((_, i) => (feher ? MOS_WHITE : cols[i]));
    return { ...q, ruha, szin, feher, db: ruha.length, lep: [{ ask: 'MIT HOZOTT? VEDD ÁT!', opts: MOS_RUHA, need: Object.fromEntries(ruha.map((k) => [k, 1])) }, think(one('MELYIK KOSÁRBA VALÓ?', MOS_KOSAR, feher ? 'P_KFEHER' : 'P_KSZINES')), one('KELL BELE MOSÓPOR!', MOS_STEP, 'P_MPOR'), one('MOSD KI A GÉPBEN!', MOS_STEP, 'P_MGEP'), one('TEREGESD KI!', MOS_STEP, 'P_MKOTEL'), one('VASALD KI!', MOS_STEP, 'P_MVASALO')] };
  }
  if (o.id === 'szerviz') {
    const mi = turn(SZERV_ALL), S = SZERV[mi], jo = rnd() < 0.55 || !S.vege, head = [one('MIT HOZOTT?', SZERV_ALL, mi), think(one('JAVÍTÁS VAGY CSERE?', SZERV_MIT, jo ? 'P_JAVIT' : 'P_CSERE'))];
    return { ...q, mi, jo, lep: [...head, ...(jo ? [one('MIVEL JAVÍTOD MEG?', mix([S.fix, ...mix(SZERV_FIX.filter((k) => k !== S.fix && k !== S.jo2)).slice(0, 2)]), S.fix), one('PRÓBÁLD KI, JÓ-E!', ['P_PROBA'])] : [one('A RÉGIT VIDD A HULLADÉKBA!', ['P_KUKA']), one('ADJ NEKI ÚJAT!', SZERV_ALL, mi)])] };
  }
  const ki = turn(NYOM_KIK), ugy = Math.floor(rnd() * NYOM_UGY.length), kik = mix([ki, ...mix(NYOM_KIK.filter((k) => k !== ki)).slice(0, o.lv ? 3 : 2)]);   // nyomozóiroda
  return { ...q, ki, ugy, lep: [one('KERESD MEG A NYOMOT!', NYOM_STEP, 'P_NAGYITO'), one('SZÓRJ RÁ PORT AZ ECSETTEL!', NYOM_STEP, 'P_ECSET'), one('VEDD LE A SZALAGGAL!', NYOM_STEP, 'P_SZALAG'), think(one('KIÉ EZ AZ UJJLENYOMAT?', kik, ki))] };
}

// ---- rajz: a darabok 40 × 40-es képben, középen a 0,0 ----
function drawSzolgRuha(k, c, dirty) {
  const e = shade(c, 0.32), poly = (...p) => { szP(e, ...p.map(([x, y]) => [x * 1.09, y * 1.09])); szP(c, ...p); }, two = (d, ...p) => poly(...p.map(([x, y]) => [x * d, y]));
  if (k === 'P_RPOLO') { poly([-7, -14], [7, -14], [17, -6], [12, 1], [9, -2], [9, 15], [-9, 15], [-9, -2], [-12, 1], [-17, -6]); bizEl(0, -14, 4.6, 3, e); }
  else if (k === 'P_RNADRAG') { poly([-10, -15], [10, -15], [13, 16], [3, 16], [0, -3], [-3, 16], [-13, 16]); szR(-10, -15, 20, 3, e); }
  else if (k === 'P_RSZOKNYA') { poly([-7, -11], [7, -11], [16, 13], [-16, 13]); szR(-7, -13, 14, 4, e); for (const a of [-5, 0, 5]) szL(e, 1, [a * 0.6, -8], [a * 1.8, 12]); }
  else if (k === 'P_RZOKNI') { for (const d of [-1, 1]) { two(d, [3, -14], [11, -14], [11, 6], [17, 10], [16, 15], [6, 15], [3, 9]); szR(d > 0 ? 3 : -11, -14, 8, 3.4, e); } }
  else { poly([-7, -14], [7, -14], [13, -9], [17, 11], [12, 12], [9, 0], [9, 15], [-9, 15], [-9, 0], [-12, 12], [-17, 11], [-13, -9]); szR(-9, 12, 18, 3, e); szR(-5, -15, 10, 3.4, e); szStar(0, 0, 5, e); }
  if (dirty) { bizEl(k === 'P_RZOKNI' ? 7 : -3, 5, 3.6, 2.8, '#8a6a3a'); bizEl(k === 'P_RZOKNI' ? -7 : 4, k === 'P_RNADRAG' ? -8 : -3, 2.6, 2.2, '#8a6a3a'); }
}
function drawSzolgKosar(white, w) { const h = w * 0.55, c = white ? '#e8eef4' : '#f0b84a'; szP(shade(c, 0.3), [-w / 2 - 1, -h / 2 - 1], [w / 2 + 1, -h / 2 - 1], [w * 0.4 + 1, h / 2 + 1], [-w * 0.4 - 1, h / 2 + 1]); szP(c, [-w / 2, -h / 2], [w / 2, -h / 2], [w * 0.4, h / 2], [-w * 0.4, h / 2]); for (let i = -2; i <= 2; i++) szL(shade(c, 0.25), Math.max(1, w * 0.03), [i * w * 0.16, -h * 0.28], [i * w * 0.14, h * 0.34]); }
function drawSzolgGep(s, spin, cols) {                   // mosógép; s: méret, cols: a dobban forgó ruhák színe
  szR(-s / 2, -s / 2, s, s, '#8a9aac'); szR(-s / 2 + 1, -s / 2 + 1, s - 2, s - 2, '#f2f5f8'); szR(-s / 2 + 1, -s / 2 + 1, s - 2, s * 0.17, '#cfd9e4'); bizEl(s * 0.32, -s * 0.4, s * 0.05, s * 0.05, '#4fae5a'); bizEl(0, s * 0.09, s * 0.34, s * 0.34, '#6a7a8c'); bizEl(0, s * 0.09, s * 0.28, s * 0.28, '#8fd0f0');
  cols.forEach((c, i) => { const a = spin + i * 6.283 / cols.length; bizEl(Math.cos(a) * s * 0.13, s * 0.09 + Math.sin(a) * s * 0.13, s * 0.1, s * 0.08, c); }); for (let i = 0; i < 5; i++) { const a = -spin * 0.7 + i * 1.257; bizEl(Math.cos(a) * s * 0.2, s * 0.09 + Math.sin(a) * s * 0.2, s * 0.03, s * 0.03, '#ffffff'); }
}
function drawSzolgTargy(k, on = true) {                  // a szervizbe hozott tárgy; on: működik (világít)
  if (k === 'P_TELO') { szR(-9.5, -18, 19, 36, '#2a2e36'); szR(-7.5, -14, 15, 26, on ? '#8fd0f0' : '#4a5058'); if (on) bizEmoji('🐱', 0, -1, 12); bizEl(0, 15, 1.6, 1.6, '#8a94a0'); }
  else if (k === 'P_KONZOL') { szR(-19, -9, 38, 19, '#4a90e0'); szR(-9, -7, 18, 15, on ? '#bfe8a0' : '#4a5058'); if (on) szStar(0, 0, 5, '#2f8f4a'); szR(-16.4, -1.4, 5, 2.4, '#ffffff'); szR(-15, -2.8, 2.4, 5, '#ffffff'); bizEl(14, -3, 2, 2, '#ffd23a'); bizEl(14, 4, 2, 2, '#e0506a'); }
  else if (k === 'P_LAMPA') { if (on) szP('rgba(255,225,110,0.45)', [-9, -4], [9, -4], [18, 17], [-18, 17]); szL('#6a5a4a', 2.4, [0, -4], [0, 14]); szP('#e86ab0', [-6, -17], [6, -17], [13, -3], [-13, -3]); bizEl(0, 15.5, 9, 2.6, '#6a5a4a'); bizEl(0, -2, 3.4, 3.4, on ? '#fff2a0' : '#6a6a70'); }
  else drawPiacThing(k, 0, 0, 40);
}
function drawSzolgHibas(k, jo) {                         // jo: kis baj (javítható); különben kettétört
  if (!jo) { for (const d of [-1, 1]) { ctx.save(); ctx.translate(d * 5, d * 1.5); ctx.rotate(d * 0.2); ctx.beginPath(); ctx.moveTo(d * 24, -24); ctx.lineTo(0, -24); for (let i = 1; i <= 6; i++) ctx.lineTo(i % 2 ? 3 : -3, -24 + i * 8); ctx.lineTo(d * 24, 24); ctx.closePath(); ctx.clip(); drawSzolgTargy(k, false); ctx.restore(); } for (const [x, y] of [[-3, 19], [4, 17], [0, -19]]) szP('#8a94a0', [x - 2, y], [x, y - 3], [x + 2, y + 1]); return; }
  drawSzolgTargy(k, k === 'P_KONZOL'); if (k === 'P_TELO') { szR(-5.5, -5, 10, 7, '#ffffff'); szR(4.5, -3, 1.6, 3, '#ffffff'); szR(-4.4, -3.9, 7.8, 4.8, '#4a5058'); szR(-4.4, -3.9, 2, 4.8, '#e0304a'); }
  else if (k === 'P_KONZOL') { bizEl(14, 4, 2.8, 2.8, '#23507a'); szL('#8a94a0', 1, [14, 5], [17, 13]); bizEl(17, 15, 2.6, 2.6, '#e0506a'); } else if (k === 'P_SZEK') szL('#2a1a10', 2, [-6, 1], [-2, 4], [0, 0], [4, 5], [7, 2]);
  else if (k === 'P_PLUSS') { bizEl(3, 7, 4.6, 3.4, '#5a3a24'); for (const [x, y] of [[1, 7], [4, 6], [5, 9], [3, 11]]) bizEl(x, y, 2, 2, '#ffffff'); } else { szL('#3a3a40', 1, [-2, -4], [2, 0]); for (const d of [-1, 1]) szL('#8a94a0', 1.2, [d * 7, 2], [d * 11, 7]); }
}
function drawSzolgNyom(t, r, c) {                        // ujjlenyomat: négy jól megkülönböztethető minta (körök, hullám, hurok, V); r: fél szélesség
  const h = r * 1.3, w = Math.max(1, r * 0.13), half = (y) => r * Math.sqrt(Math.max(0, 1 - (y / h) ** 2));
  ctx.strokeStyle = c; ctx.lineWidth = w; const ring = (a, b) => { ctx.beginPath(); ctx.ellipse(0, 0, a, b, 0, 0, Math.PI * 2); ctx.stroke(); };
  if (t === 0) { for (const f of [1, 0.72, 0.44, 0.16]) ring(r * f, h * f); return; }
  ring(r, h); for (const f of t === 2 ? [0.7, 0.42, 0.14] : [-0.68, -0.34, 0, 0.34, 0.68]) {
    if (t === 2) { const a = r * f, top = -h * 0.62 * f, P = [[-a, h * Math.sqrt(1 - f * f) * 0.9]]; for (let i = 0; i <= 8; i++) { const g = Math.PI + i * Math.PI / 8; P.push([Math.cos(g) * a, top + Math.sin(g) * a * 0.6]); } P.push([a, P[0][1]]); szL(c, w, ...P); continue; }
    const m = half(f * h) * 0.88, n = t === 1 ? 12 : 2, A = r * (t === 1 ? 0.13 : 0.3); szL(c, w, ...Array.from({ length: n + 1 }, (_, i) => [-m + i * 2 * m / n, f * h + (t === 1 ? Math.sin(i * 6.283 / 6) * A : (i % 2 ? -1 : 1) * A)]));
  }
}
function drawSzolgArc(k, r, sorry) { const q = NYOM_KI[k]; bizEl(0, r * 0.05, r * 1.08, r * 1.08, q.hair); bizEl(0, r * 0.18, r * 0.86, r * 0.84, q.skin); if (k === 'P_SARI' || k === 'P_PANNI') for (const d of [-1, 1]) bizEl(d * r * 1.12, r * 0.4, r * 0.28, r * 0.42, q.hair); for (const d of [-1, 1]) { bizEl(d * r * 0.34, r * 0.12, r * 0.11, r * 0.14, '#241a18'); bizEl(d * r * 0.52, r * 0.42, r * 0.14, r * 0.09, 'rgba(230,90,90,0.5)'); } szL('#8a3a2a', Math.max(1, r * 0.09), [-r * 0.24, r * (sorry ? 0.64 : 0.52)], [0, r * (sorry ? 0.56 : 0.62)], [r * 0.24, r * (sorry ? 0.64 : 0.52)]); }
function drawSzolgThing(k) {                             // a gombok képe (a drawPiacThing hívja)
  if (MOS_RUHA.includes(k)) drawSzolgRuha(k, '#b8a8d8'); else if (hasOwn(SZERV, k)) drawSzolgTargy(k); else if (hasOwn(NYOM_KI, k)) { ctx.save(); ctx.translate(-9, 0); drawSzolgArc(k, 8.4); ctx.restore(); ctx.save(); ctx.translate(11, 0); drawSzolgNyom(NYOM_KI[k].print, 9.4, '#2a3a6a'); ctx.restore(); }
  else switch (k) {
    case 'P_KFEHER': case 'P_KSZINES': { const f = k === 'P_KFEHER'; [-9, 0, 9].forEach((x, i) => { bizEl(x, -6, 7.6, 7.6, f ? '#b8c4d0' : shade(MOS_COLOR[i], 0.25)); bizEl(x, -6, 6.6, 6.6, f ? '#ffffff' : MOS_COLOR[i]); }); ctx.save(); ctx.translate(0, 5); drawSzolgKosar(f, 36); ctx.restore(); break; }
    case 'P_MPOR': szR(-12, -15, 24, 31, '#2f6fc0'); szR(-12, -15, 24, 6, '#ffd84a'); bizEl(0, 3, 8, 8, '#ffffff'); for (const [x, y, r] of [[-3, 2, 3], [3, 0, 2.2], [1, 6, 2.6]]) bizEl(x, y, r, r, '#8fd0f0'); break;
    case 'P_MGEP': drawSzolgGep(34, 0.6, ['#e0506a', '#4a90e0']); break;
    case 'P_MKOTEL': szL('#8a5a2c', 2, [-19, -12], [0, -9], [19, -12]); for (const [x, c] of [[-9, '#e0506a'], [8, '#4a90e0']]) { ctx.save(); ctx.translate(x, 1); ctx.scale(0.5, 0.62); drawSzolgRuha('P_RPOLO', c); ctx.restore(); szR(x - 4, -13, 1.8, 5, '#f0b84a'); szR(x + 2.4, -13, 1.8, 5, '#f0b84a'); } break;
    case 'P_MVASALO': szP('#c8d0da', [-17, 12], [17, 12], [17, 8], [-12, 8]); szP('#e0506a', [-13, 8], [16, 8], [14, -3], [-2, -3]); szL('#8a2a3a', 3.4, [-1, -4], [1, -11], [13, -11], [13, -3]); for (const x of [-15, -9]) szL('#b8d8ea', 1.6, [x, 1], [x - 2, -4], [x + 1, -9]); break;
    case 'P_JAVIT': ctx.save(); ctx.rotate(0.75); szR(-3, -8, 6, 26, '#8a9aac'); bizEl(0, -11, 7.6, 7.6, '#8a9aac'); szR(-2.8, -20, 5.6, 9, '#fffaf0'); ctx.restore(); break;
    case 'P_CSERE': for (const d of [-1, 1]) { ctx.save(); ctx.scale(d, d); szL('#2f8f4a', 4, [-13, -2], [-13, -9], [7, -9]); szP('#2f8f4a', [6, -16], [16, -9], [6, -2]); ctx.restore(); } break;
    case 'P_ELEM': szR(-8, -13, 16, 29, '#2a2e36'); szR(-8, -13, 16, 10, '#d9a02a'); szR(-3.4, -17, 6.8, 4, '#c8d0da'); bizText('+', 0, -4, 11, 20, '#2a2e36'); szP('#ffd84a', [2, 0], [-4, 7], [0, 7], [-2, 14], [4, 6], [0, 6]); break;
    case 'P_CSAVARH': ctx.save(); ctx.rotate(0.7); szR(-4, -18, 8, 16, '#e0506a'); szR(-4, -14, 8, 2, '#a8304a'); szR(-1.4, -2, 2.8, 17, '#8a9aac'); szP('#6a7a8c', [-2.4, 13], [2.4, 13], [1.2, 18], [-1.2, 18]); ctx.restore(); break;
    case 'P_RAGASZTO': szR(-8, -6, 16, 23, '#ffd84a'); szP('#ffd84a', [-8, -6], [8, -6], [3, -12], [-3, -12]); szP('#e0506a', [-3, -12], [3, -12], [1.2, -19], [-1.2, -19]); szR(-6, 0, 12, 10, '#ffffff'); bizEl(0, 5, 3, 3, '#4a90e0'); break;
    case 'P_TU': szL('#8a94a0', 2.2, [-13, 14], [11, -13]); bizEl(11.4, -13.4, 2.8, 2.8, '#8a94a0'); bizEl(11.4, -13.4, 1.2, 1.2, '#ffffff'); szL('#e0506a', 1.8, [11, -13], [17, -5], [9, 1], [15, 8], [5, 14]); break;
    case 'P_IZZO': bizEl(0, -5, 11, 11, '#d9a02a'); bizEl(0, -5, 9.8, 9.8, '#fff2a0'); szL('#d9a02a', 1.6, [-3, 4], [-4, -4], [0, -1], [4, -4], [3, 4]); szR(-5, 5, 10, 9, '#8a94a0'); for (const y of [7, 10]) szL('#5a6470', 1.2, [-5, y], [5, y]); bizEl(0, 15, 2.6, 1.8, '#3a4450'); break;
    case 'P_PROBA': bizEl(0, 0, 16, 16, '#2f8f4a'); szL('#ffffff', 4.4, [-8, 0], [-2, 7], [9, -7]); break;
    case 'P_KUKA': szP('#3f9a50', [-12, -9], [12, -9], [9, 17], [-9, 17]); szR(-14, -13, 28, 4, '#2f7a40'); szR(-4, -16, 8, 3, '#2f7a40'); for (const x of [-5, 0, 5]) szL('#bfe8c8', 1.8, [x, -4], [x * 0.8, 12]); break;
    case 'P_NAGYITO': szL('#8a5a2c', 5, [5, 5], [16, 16]); bizEl(-3, -3, 12.6, 12.6, '#3a4450'); bizEl(-3, -3, 10, 10, '#d8f0fa'); szL('#ffffff', 2, [-9, -3], [-7, -8], [-3, -10]); break;
    case 'P_ECSET': szL('#8a5a2c', 4, [15, -16], [3, -3]); szP('#6a7686', [5, -7], [8, -3], [0, 4], [-3, 1]); szP('#2a2e36', [-2, -1], [2, 4], [-9, 13], [-13, 9]); for (const [x, y] of [[-14, 15], [-8, 17], [-3, 13], [-16, 8]]) bizEl(x, y, 1.4, 1.4, '#5a6070'); break;
    case 'P_SZALAG': bizEl(-3, -2, 14, 14, '#d9a02a'); bizEl(-3, -2, 11.6, 11.6, '#f6e2a8'); bizEl(-3, -2, 7, 7, '#d9a02a'); bizEl(-3, -2, 5.6, 5.6, '#fffaf0'); szP('#f6e2a8', [-3, 9], [17, 9], [15, 11], [17, 13], [-3, 12]); break;
  }
}
function drawSzolgProduct(s, x, y, u) {                  // ami a pulton látszik (alja: y)
  const o = s.o, got = s.got, has = (k) => got.includes(k), at = (dx, dy, z, f) => { ctx.save(); ctx.translate(x + dx * u, y - dy * u); ctx.scale(z * u, z * u); f(); ctx.restore(); }, thing = (k, dx, dy, z) => drawPiacThing(k, x + dx * u, y - dy * u, z * u);
  const stars = (h) => { for (const d of [-1, 1]) szStar(x + d * 46 * u, y - h * u, 6 * u, '#ffd23a'); };
  if (o.szolg === 'mosoda') {
    const L = o.ruha.map((k, i) => [k, o.szin[i]]), n = L.length, off = (i, w) => (i - (n - 1) / 2) * w;
    if (has('P_MVASALO')) { L.forEach(([, c], i) => { szR(x - 30 * u, y - (15 + i * 14) * u, 60 * u, 13 * u, shade(c, 0.3)); szR(x - 28.6 * u, y - (13.6 + i * 14) * u, 57.2 * u, 10.2 * u, c); szL(shade(c, 0.2), 1.4 * u, [x - 28 * u, y - (8.4 + i * 14) * u], [x + 28 * u, y - (8.4 + i * 14) * u]); }); stars(48); return; }
    if (has('P_MKOTEL')) { for (const d of [-1, 1]) szR(x + d * 50 * u - 2 * u, y - 84 * u, 4 * u, 84 * u, '#8a5a2c'); szL('#6a5a4a', 1.6 * u, [x - 50 * u, y - 80 * u], [x, y - 76 * u], [x + 50 * u, y - 80 * u]); L.forEach(([k, c], i) => at(off(i, 32), 58, n > 1 ? 0.8 : 1.15, () => drawSzolgRuha(k, c))); return; }
    if (has('P_MGEP')) { at(0, 42, 1, () => drawSzolgGep(82, time * 4, o.szin)); return; }
    const kos = has('P_KFEHER') || has('P_KSZINES'), here = L.filter(([k]) => has(k)), m = here.length; if (!m) { at(0, 24, 1.1, () => { szP('#7a8a9c', [-24, -20], [24, -20], [30, 20], [-30, 20]); szP('#9aaabc', [-22, -18], [22, -18], [27, 18], [-27, 18]); bizText('?', 0, 12, 30, 60, '#ffffff'); }); return; }
    here.forEach(([k, c], i) => at((i - (m - 1) / 2) * (kos ? 24 : 32), kos ? 46 : 22, m > 1 ? 0.8 : 1.1, () => drawSzolgRuha(k, c, true))); if (kos) at(0, 19, 1, () => drawSzolgKosar(o.feher, 78)); if (has('P_MPOR')) for (let i = 0; i < 14; i++) bizEl(x + ((i * 17) % 70 - 34) * u, y - (42 + (i * 11) % 30) * u, 2 * u, 2 * u, i % 2 ? '#ffffff' : '#8fd0f0'); return;
  }
  if (o.szolg === 'szerviz') {
    if (has('P_PROBA')) { at(0, 42, 1.9, () => drawSzolgTargy(o.mi)); stars(76); return; } if (has(SZERV[o.mi].fix) && o.jo) { at(0, 42, 1.9, () => drawSzolgTargy(o.mi, false)); return; }
    if (has('P_KUKA')) { if (got.length > 3) { at(0, 42, 1.9, () => drawSzolgTargy(o.mi)); stars(76); } else thing('P_KUKA', 0, 36, 66); return; }
    at(0, 42, 1.9, () => drawSzolgHibas(o.mi, o.jo)); return;
  }
  const P = NYOM_KI[o.ki].print; if (has(o.ki)) { at(-15, 38, 1, () => drawSzolgArc(o.ki, 24, true)); at(34, 40, 1, () => drawSzolgNyom(P, 17, '#2a3a6a')); bizText('BOCSÁNAT!', x, y - 86 * u, Math.round(12 * u), 100 * u, '#3a2c20'); return; }
  if (has('P_SZALAG')) { szR(x - 33 * u, y - 82 * u, 66 * u, 80 * u, '#c8a24a'); szR(x - 31 * u, y - 80 * u, 62 * u, 76 * u, '#fffaf0'); at(0, 42, 1, () => drawSzolgNyom(P, 25, '#2a2e36')); return; }
  bizEmoji(NYOM_UGY[o.ugy][0], x - 24 * u, y - 34 * u, 46 * u); szR(x + 6 * u, y - 72 * u, 44 * u, 68 * u, '#a8c4d8'); szR(x + 8 * u, y - 70 * u, 40 * u, 64 * u, '#e6f1f8');
  if (!got.length) bizText('?', x + 28 * u, y - 26 * u, Math.round(34 * u), 60, '#7f9aaa'); else at(28, 38, 1, () => drawSzolgNyom(P, 16, has('P_ECSET') ? '#2a2e36' : '#b4cbd9'));
}
function drawSzolgWish(s, B, dark) {                     // a buborék: nagy kép és két rövid sor
  const o = s.o, x = B.x + B.w / 2, L = o.szolg === 'mosoda' ? [o.ruha.map((k) => PIAC_THING[k][0]).join(', '), 'PISZKOS LETT!'] : o.szolg === 'szerviz' ? [PIAC_THING[o.mi][0], o.jo ? SZERV[o.mi].baj : SZERV[o.mi].vege] : NYOM_UGY[o.ugy].slice(1);
  const big = Math.max(13, Math.min(22, B.h * 0.13)), ph = B.h - L.length * (big + 4) - 16, z = Math.min(ph, B.w * 0.6); ctx.save(); ctx.translate(x, B.y + 6 + ph / 2);
  if (o.szolg === 'mosoda') { const n = o.ruha.length, q = Math.min(ph, (B.w - 16) / n) / 42; o.ruha.forEach((k, i) => { ctx.save(); ctx.translate((i - (n - 1) / 2) * 42 * q, 0); ctx.scale(q * 0.94, q * 0.94); drawSzolgRuha(k, o.szin[i], true); ctx.restore(); }); }
  else if (o.szolg === 'szerviz') { ctx.scale(z / 46, z / 46); drawSzolgHibas(o.mi, o.jo); } else bizEmoji(NYOM_UGY[o.ugy][0], 0, 0, z * 0.7);
  ctx.restore(); L.forEach((t, i) => bizText(t, x, B.y + B.h - 9 - (L.length - 1 - i) * (big + 4), big, B.w - 14, dark));
}
