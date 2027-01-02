'use strict';
// Kliens-modul (a game.js ELŐTT töltődik, a temak.js UTÁN): betöltéskor a TEMA, a TEMA_EMOJI és a PIAC_THING tábláit bővíti; a többi modul neveit csak a függvények használják, futás közben.
// ===== TÉMÁS SOROK II. (ADR-0075): jövő és űr (BIZ5), mesevilág (BIZ6), múzeumok (BIZ7) =====
// Ugyanaz a rend, mint a temak.js-ben: TEMA[id] = { order, product, wish }; a product 0,0-ja a pult közepe, a wish képe egy 60 × 46-os mező közepe.
Object.assign(PIAC_THING, {                              // gomb → [SZÓ, hang, két sorba törve?]
  P_BEKAPCS: ['BEKAPCSOLÁS', 'pity', ['BEKAP-', 'CSOLÁS']], P_RFEL: ['FEL', 'kopp'], P_RLE: ['LE', 'kopp'], P_RJOBB: ['JOBBRA', 'kopp'], P_RALKAT: ['FOGASKERÉK', 'csattan', ['FOGAS-', 'KERÉK']],
  P_HAJTOMU: ['HAJTÓMŰ', 'kopp'], P_TORZS: ['TÖRZS', 'kopp'], P_KABIN: ['KABIN', 'kopp'], P_ORR: ['ORR', 'kopp'], P_START: ['RAJT', 'raketa'],
  P_AKKU: ['TÖLTÉS', 'pity'], P_DPIZZA: ['PIZZA', 'polc'], P_DKONYV: ['KÖNYV', 'lapoz'], P_DMACI: ['MACI', 'puff'], P_LEENGED: ['LETESZEM', 'zummog'],
  P_JCICA: ['CICA', 'miau'], P_JROBOT: ['ROBOT', 'pity'], P_JUNI: ['UNIKORNIS', 'nyerit', ['UNI-', 'KORNIS']], P_JUR: ['ŰR', 'raketa'], P_JERDO: ['DZSUNGEL', 'csip'], P_JVIZ: ['VÍZ ALATT', 'csobban'], P_JCSILLAG: ['CSILLAG', 'csillan'], P_JERME: ['ÉRME', 'ermek'], P_JALMA: ['ALMA', 'ropog'], P_JPLAY: ['JÁTÉK', 'jo'],
  P_INAP: ['NAPOS', 'csip'], P_IESO: ['ESŐS', 'eso'], P_IHO: ['HAVAS', 'szel'], P_INAPSZ: ['NAPSZEMÜVEG', 'polc', ['NAP-', 'SZEMÜVEG']], P_IERNYO: ['ESERNYŐ', 'suhan'], P_ISAL: ['SÁL', 'suhan'], P_IMIKRO: ['MIKROFON', 'katt'],
  P_XKIR: ['KIRÁLYNŐ', 'suhan'], P_XBOSZ: ['BOSZORKÁNY', 'suhan', ['BOSZOR-', 'KÁNY']], P_XKAL: ['KALÓZ', 'suhan'], P_XTUN: ['TÜNDÉR', 'suhan'], P_XKORONA: ['KORONA', 'csillan'], P_XGYURU: ['GYŰRŰ', 'csillan'], P_XSEPRU: ['SEPRŰ', 'suhan'], P_XBEKA: ['BÉKA', 'hap'], P_XKARD: ['KARD', 'csattan'], P_XPAPA: ['PAPAGÁJ', 'csip'], P_XSZARNY: ['SZÁRNY', 'suhan'], P_XPALCA: ['VARÁZSPÁLCA', 'csillan', ['VARÁZS-', 'PÁLCA']], P_XTUKOR: ['TÜKÖR', 'csillan'],
  P_VMEGVAN: ['MEGJEGYEZTEM', 'jo', ['MEGJE-', 'GYEZTEM']], P_VGOMBA: ['GOMBA', 'huppan'], P_VLOHERE: ['LÓHERE', 'szal'], P_VHOLD: ['HOLDPOR', 'szoras'], P_VKAGYLO: ['KAGYLÓ', 'kopp'], P_VTOLL: ['TOLL', 'suhan'], P_VKEVER: ['KEVERÉS', 'locs'],
  P_SPAPRIKA: ['PAPRIKA', 'ropog'], P_SALTATO: ['ALTATÓDAL', 'altato', ['ALTATÓ-', 'DAL']], P_SFURDO: ['FÜRDÉS', 'viz'], P_SOLEL: ['ÖLELÉS', 'dorombol'], P_SREPUL: ['REPÜLÉS', 'suhan'],
  P_TKUPOLA: ['KUPOLA', 'kopp'], P_TCSUCS: ['HEGYES', 'kopp'], P_TBASTYA: ['BÁSTYA', 'kopp'], P_KAPU: ['KAPU', 'ajto'],
  P_GTULI: ['TULIPÁN', 'szal'], P_GGOMBA: ['GOMBA', 'huppan'], P_GNAPR: ['NAPRAFORGÓ', 'szal', ['NAPRA-', 'FORGÓ']], P_GROZSA: ['RÓZSA', 'szal'], P_GVIZ: ['LOCSOLÁS', 'viz'], P_GPOR: ['TÜNDÉRPOR', 'csillan', ['TÜNDÉR-', 'POR']],
  P_ASO: ['ÁSÁS', 'csiszol'], P_KOPONYA: ['KOPONYA', 'kopp'], P_GERINC: ['BORDÁK', 'kopp'], P_LABCSONT: ['LÁB', 'kopp'], P_FAROK: ['FAROK', 'kopp'],
  P_OA: ['A BETŰ', 'betu'], P_OB: ['B BETŰ', 'betu'], P_OC: ['C BETŰ', 'betu'], P_OD: ['D BETŰ', 'betu'],
  P_KPPORTRE: ['ARCKÉP', 'lapoz'], P_KPTAJ: ['TÁJKÉP', 'lapoz'], P_KPALLAT: ['ÁLLATKÉP', 'lapoz'], P_KRNEGY: ['NÉGYZET', 'kopp'], P_KRKOR: ['KÖR', 'kopp'], P_KRHAROM: ['HÁROMSZÖG', 'kopp', ['HÁROM-', 'SZÖG']], P_KRCSIL: ['CSILLAG', 'kopp'], P_HBAL: ['BALRA', 'suhan'], P_HKOZ: ['KÖZÉPRE', 'suhan'], P_HJOBB: ['JOBBRA', 'suhan'], P_KALAPACS: ['KALAPÁCS', 'kopp'],
  P_FUGGONY: ['FÜGGÖNY', 'suhan'], P_B1A: ['TOJÁS', 'kopp'], P_B1B: ['CSIBE', 'csip'], P_B1C: ['TYÚK', 'szal'], P_B2A: ['HAJTÁS', 'szal'], P_B2B: ['BIMBÓ', 'szal'], P_B2C: ['VIRÁG', 'csillan'], P_B3A: ['FELHŐ', 'szel'], P_B3B: ['ESŐ', 'eso'], P_B3C: ['SZIVÁRVÁNY', 'csillan', ['SZIVÁR-', 'VÁNY']], P_TAPS: ['TAPS', 'taps'],
  P_MFKUTYA: ['KUTYÁS', 'vau'], P_MFMESE: ['MESÉS', 'nyerit'], P_MFUR: ['ŰRLÉNYES', 'pity', ['ŰR-', 'LÉNYES']], P_POPCORN: ['POPCORN', 'ropog'], P_UDITO: ['ÜDÍTŐ', 'kortyol'], P_PEREC: ['PEREC', 'ropog'], P_VETIT: ['VETÍTÉS', 'katt'],
});
Object.assign(TEMA_EMOJI, {
  P_BEKAPCS: '🔋', P_RALKAT: '⚙️', P_START: '🚀', P_AKKU: '🔌', P_DPIZZA: '🍕', P_DKONYV: '📘', P_DMACI: '🧸', P_LEENGED: '📦', P_JCICA: '🐱', P_JROBOT: '🤖', P_JUNI: '🦄', P_JERDO: '🌴', P_JVIZ: '🐠', P_JCSILLAG: '⭐', P_JERME: '💰', P_JALMA: '🍎', P_JPLAY: '🎮',
  P_INAP: '☀️', P_IESO: '🌧️', P_IHO: '❄️', P_INAPSZ: '🕶️', P_IERNYO: '☂️', P_ISAL: '🧣', P_IMIKRO: '🎤', P_XKIR: '👸', P_XBOSZ: '🧙‍♀️', P_XKAL: '🏴‍☠️', P_XTUN: '🧚', P_XKORONA: '👑', P_XGYURU: '💍', P_XSEPRU: '🧹', P_XBEKA: '🐸', P_XKARD: '⚔️', P_XPAPA: '🦜', P_XSZARNY: '🦋', P_XPALCA: '🌟', P_XTUKOR: '✨',
  P_VMEGVAN: '👍', P_VGOMBA: '🍄', P_VLOHERE: '🍀', P_VHOLD: '🌙', P_VKAGYLO: '🐚', P_VTOLL: '🦚', P_VKEVER: '🥄', P_SPAPRIKA: '🌶️', P_SALTATO: '🎵', P_SFURDO: '🛁', P_SOLEL: '🤗', P_SREPUL: '☁️', P_KAPU: '🚪', P_GTULI: '🌷', P_GGOMBA: '🍄', P_GNAPR: '🌻', P_GROZSA: '🌹', P_GVIZ: '💧', P_GPOR: '✨',
  P_ASO: '⛏️', P_KALAPACS: '🔨', P_FUGGONY: '🎭', P_B1A: '🥚', P_B1B: '🐣', P_B1C: '🐔', P_B2A: '🌱', P_B2B: '🌷', P_B2C: '🌻', P_B3A: '☁️', P_B3B: '🌧️', P_B3C: '🌈', P_TAPS: '👏', P_MFKUTYA: '🐶', P_MFMESE: '🦄', P_MFUR: '👽', P_POPCORN: '🍿', P_UDITO: '🥤', P_PEREC: '🥨', P_VETIT: '🎬', P_KPPORTRE: '👩', P_KPTAJ: '🏞️', P_KPALLAT: '🐈',
});
const ROB_LEP = Object.freeze({ P_RFEL: [0, -1], P_RLE: [0, 1], P_RJOBB: [1, 0] }), ROB_LEPEK = Object.keys(ROB_LEP), ROB_W = 5, ROB_H = 4;
const RAK_RESZ = ['P_HAJTOMU', 'P_TORZS', 'P_KABIN', 'P_ORR'], DRON_MI = ['P_DPIZZA', 'P_DKONYV', 'P_DMACI'];
const JAT_HOS = ['P_JCICA', 'P_JROBOT', 'P_JUNI'], JAT_HELY = Object.freeze({ P_JUR: '#1c2450', P_JERDO: '#8fd08a', P_JVIZ: '#7fc8ee' }), JAT_HELYEK = Object.keys(JAT_HELY), JAT_CEL = ['P_JCSILLAG', 'P_JERME', 'P_JALMA'];
const IDO = Object.freeze({ P_INAP: { ask: 'SÜT A NAP! MIT VIGYENEK?', kell: 'P_INAPSZ', fok: [[8, 10], [16, 20]], ég: '#8fd0f5' }, P_IESO: { ask: 'ESIK! MIT VIGYENEK?', kell: 'P_IERNYO', fok: [[5, 7], [9, 14]], ég: '#a8b4c0' }, P_IHO: { ask: 'HIDEG VAN! MIT VIGYENEK?', kell: 'P_ISAL', fok: [[1, 3], [1, 5]], ég: '#d8e4f0' } }), IDOK = Object.keys(IDO), IDO_KELL = IDOK.map((k) => IDO[k].kell);   // a sál csak hóban gomb: 8 fokban napsütéskor is jó válasz volna
const JELM = Object.freeze({ P_XKIR: ['P_XKORONA', 'P_XGYURU'], P_XBOSZ: ['P_XSEPRU', 'P_XBEKA'], P_XKAL: ['P_XKARD', 'P_XPAPA'], P_XTUN: ['P_XSZARNY', 'P_XPALCA'] }), JELMEZEK = Object.keys(JELM);
const JELM_MAS = Object.freeze({ P_XKIR: ['P_XSEPRU', 'P_XKARD', 'P_XPAPA'], P_XBOSZ: ['P_XKORONA', 'P_XKARD', 'P_XPAPA'], P_XKAL: ['P_XSEPRU', 'P_XBEKA', 'P_XSZARNY', 'P_XPALCA'], P_XTUN: ['P_XSEPRU', 'P_XBEKA', 'P_XKARD', 'P_XPAPA'] });   // ami biztosan NEM illik hozzá: csak ez lehet rossz gomb (a boszorkánynak is jó a pálca)
const VAR_MI = ['P_VGOMBA', 'P_VLOHERE', 'P_VHOLD', 'P_VKAGYLO', 'P_VTOLL'];
const SARK = Object.freeze({ P_SPAPRIKA: ['ÉHES!', '🍽️'], P_SALTATO: ['ÁLMOS!', '💤'], P_SFURDO: ['PISZKOS!', '🐾'], P_SOLEL: ['SZOMORÚ!', '😢'] }), SARK_KELL = Object.keys(SARK);   // amit kap → mi a baja, a jele
const TORONY = ['P_TKUPOLA', 'P_TCSUCS', 'P_TBASTYA'], TUND_MI = ['P_GTULI', 'P_GGOMBA', 'P_GNAPR', 'P_GROZSA'], DINO_CSONT = ['P_KOPONYA', 'P_GERINC', 'P_LABCSONT', 'P_FAROK'], KINCS_B = ['P_OA', 'P_OB', 'P_OC', 'P_OD'];
const KEP_TEMA = ['P_KPPORTRE', 'P_KPTAJ', 'P_KPALLAT'], KEP_KERET = ['P_KRNEGY', 'P_KRKOR', 'P_KRHAROM', 'P_KRCSIL'], KEP_HELY = ['P_HBAL', 'P_HKOZ', 'P_HJOBB'], KEP_MIT = { P_KPPORTRE: ['👩', '👨', '👵'], P_KPTAJ: ['🏞️', '🌄', '🏔️'], P_KPALLAT: ['🐈', '🐴', '🦊'] };
const BAB_MESE = [['P_B1A', 'P_B1B', 'P_B1C'], ['P_B2A', 'P_B2B', 'P_B2C'], ['P_B3A', 'P_B3B', 'P_B3C']], MOZI_FILM = ['P_MFKUTYA', 'P_MFMESE', 'P_MFUR'], MOZI_FALAT = ['P_POPCORN', 'P_UDITO', 'P_PEREC'];
const temaE = (k, x, y, s) => (k === 'P_JUR' ? drawBolygo(x, y, s) : bizEmoji(TEMA_EMOJI[k], x, y, s)), temaSor = (L, w, f) => { const g = w / Math.max(3, L.length); L.forEach((k, i) => f(k, (i - (L.length - 1) / 2) * g, g, i)); };

Object.assign(TEMA, {
  // ---- jövő és űr ----
  robot: {                                               // egyetlen kirajzolt út egy 5 × 4-es táblán: lépésenként egy parancs
    order(o, T) {
      let x = 0, y = T.int(0, ROB_H - 1), was = ''; const ut = [[x, y]], par = []; for (let i = 0; i < 4 + o.lv; i++) { const L = ROB_LEPEK.filter((k) => { const [a, b] = ROB_LEP[k]; return x + a < ROB_W && y + b >= 0 && y + b < ROB_H && !(k === 'P_RFEL' && was === 'P_RLE') && !(k === 'P_RLE' && was === 'P_RFEL'); }); if (!L.length) break; was = T.mix(L)[0]; x += ROB_LEP[was][0]; y += ROB_LEP[was][1]; ut.push([x, y]); par.push(was); }
      return { ut, par, lep: [T.one('KAPCSOLD BE A ROBOTOT!', ['P_BEKAPCS']), ...par.map((k) => temaThink(T.one('MERRE LÉPJEN A ROBOT?', ROB_LEPEK, k))), T.one('VEDD FEL A FOGASKEREKET!', ['P_RALKAT'])] };
    },
    product(s, has) {
      const o = s.o, g = 20, at = ([x, y]) => [(x - 2) * g, -76 + y * g], n = Math.max(0, Math.min(o.par.length, s.got.length - 1)), last = o.ut.length - 1; szR(-52, -88, 104, 86, '#3a4a6a'); for (let x = 0; x < ROB_W; x++) for (let y = 0; y < ROB_H; y++) { const [a, b] = at([x, y]); szR(a - 9, b - 9, 18, 18, '#54688e'); }
      o.ut.forEach((p, i) => { const [a, b] = at(p); szR(a - 9, b - 9, 18, 18, i <= n ? '#9fe0a8' : '#ffe9a8'); }); szL('#c7903f', 2, ...o.ut.map(at)); if (!has('P_RALKAT')) bizEmoji('⚙️', ...at(o.ut[last]), 15); const [a, b] = at(o.ut[n]); bizEmoji('🤖', a, b - (has('P_RALKAT') ? Math.abs(Math.sin(time * 6)) * 4 : 0), 18); if (!s.got.length) { ctx.globalAlpha = 0.5; szR(a - 9, b - 9, 18, 18, '#3a4a6a'); ctx.globalAlpha = 1; }
    },
    wish: (o, s) => ({ pic: () => { bizEmoji('🤖', -18, 0, 22); szL('#c7903f', 3, [-4, 0], [6, 0]); szP('#c7903f', [5, -5], [12, 0], [5, 5]); bizEmoji('⚙️', 22, 0, 18); }, L: [['VEZESD EL AZ ÚTON'], ['A FOGASKERÉKIG!', s.got.length > o.par.length + 1]] }),
  },
  raketa: {
    order(o, T) { const a = T.int(...(o.lv && learn.max >= 20 ? [[4, 6], [6, 10], [11, 15]][o.lv] : [4, o.lv ? 10 : 6])); return { a, lep: [...RAK_RESZ.map((k, i) => T.one(['ALULRÓL KEZDJÜK! MI KERÜL LEGALULRA?', 'MI JÖN RÁ?', 'HOL ÜLNEK AZ ŰRHAJÓSOK?', 'MI KERÜL A TETEJÉRE?'][i], RAK_RESZ, k)), ...[1, 2, 3].map((d) => temaNum(T, 'VISSZASZÁMLÁLÁS! MI JÖN?', a - d)), T.one('INDULHAT!', ['P_START'])] }; },
    product(s, has) {
      const up = has('P_START') ? Math.min(60, (time - s.okT) * 26) : 0, n = s.got.length; szR(-34, -5, 68, 5, '#6a7686'); ctx.save(); ctx.translate(0, -up); RAK_RESZ.forEach((k, i) => { if (i < n) drawRakResz(k, 0, [-16, -41, -66, -86][i], 1); }); if (up) for (const d of [-7, 0, 7]) szP(d ? '#ffb52e' : '#ff7a2e', [d - 5, -6], [d + 5, -6], [d, 12 + Math.sin(time * 30 + d) * 5]); ctx.restore(); if (!n) temaAsk();
    },
    wish(o, s) { const n = s.got.length - 4; if (n < 0) return { pic: () => { ctx.scale(0.46, 0.46); RAK_RESZ.forEach((k, i) => drawRakResz(k, 0, [33, 8, -17, -37][i], 1)); }, L: [['ÍGY ÉPÍTSD FEL!']] }; return { pic: () => temaSor([0, 1, 2, 3], 60, (d, x) => { szR(x - 6.4, -9, 12.8, 18, d > n ? '#ffe9a8' : '#e6eef6'); bizText(d > n ? '?' : String(o.a - d), x, 5, 12, 12, '#3a2c20'); }), L: [['SZÁMOLJ VISSZAFELÉ!', n > 2]] }; },
  },
  dron: {                                                // a házszámot a buborék mondja meg (az első szint után összeadással)
    order(o, T) { const top = o.lv > 1 && learn.max >= 20 ? 20 : 10, a = T.int(1, top / 2), b = T.int(1, top / 2), hsz = a + b, mi = T.turn(DRON_MI), lepH = temaNum(T, 'MELYIK HÁZHOZ VIGYE?', hsz); return { mi, a, b, hsz, hazak: lepH.opts.map((k) => +k.slice(1)), lep: [T.one('TÖLTSD FEL A DRÓNT!', ['P_AKKU']), T.one('MIT VIGYEN?', DRON_MI, mi), lepH, T.one('TEDD LE AZ AJTÓ ELÉ!', ['P_LEENGED'])] }; },
    product(s, has) {
      const o = s.o, on = has('P_AKKU'), sok = s.got.length > 2, i = o.hazak.indexOf(o.hsz), X = (k) => (k - 1.5) * 27; o.hazak.forEach((h, k) => { const c = ['#f0b0a0', '#a8d0f0', '#f5e0a0', '#b8e0b0'][k]; szR(X(k) - 11, -30, 22, 30, shade(c, 0.2)); szR(X(k) - 10, -29, 20, 29, c); szP('#a8503c', [X(k) - 13, -29], [X(k) + 13, -29], [X(k), -44]); szR(X(k) - 8, -25, 16, 12, '#ffffff'); bizText(String(h), X(k), -15, 11, 15, '#3a2c20'); szR(X(k) - 3.5, -11, 7, 11, '#7a4a2a'); });
      const x = sok ? X(i) : 0, y = -72 + (on ? Math.sin(time * 5) * 2 : 8); for (const d of [-1, 1]) { szL('#5a6470', 2, [x, y], [x + d * 15, y - 4]); bizEl(x + d * 15, y - 7, on ? 9 + Math.sin(time * 40) * 2 : 9, 1.8, '#8fb8d8'); } bizEl(x, y, 9, 5.5, '#3a4a6a'); bizEl(x, y + 1, 2.4, 2.4, on ? '#7fe08a' : '#a0a8b0'); if (has(o.mi)) temaE(o.mi, x, has('P_LEENGED') ? -6 : y + 15, 15);
    },
    wish: (o, s) => ({ pic: () => { temaE(o.mi, -16, 0, 24); bizText(o.lv ? `${o.a} + ${o.b}` : String(o.hsz), 14, 6, 17, 32, '#3a2c20'); }, L: [[PIAC_THING[o.mi][0], s.got.length > 1], [o.lv ? 'ENNYI A HÁZSZÁM!' : `${o.hsz === 1 || o.hsz === 5 ? 'AZ' : 'A'} ${o.hsz}. HÁZHOZ!`, s.got.length > 2]] }),
  },
  jatekkesz: {                                           // csak a hős a kérés, a többit a játékos találja ki
    order(o, T) { const hos = T.turn(JAT_HOS); return { hos, lep: [T.one('KI LEGYEN A HŐS?', JAT_HOS, hos), T.one('HOL JÁTSZÓDJON? TALÁLD KI!', JAT_HELYEK), T.one('MIT GYŰJTSÖN? TALÁLD KI!', JAT_CEL), T.one('PRÓBÁLD KI!', ['P_JPLAY'])] }; },
    product(s, has) {
      const g = s.got, hely = g[1], jar = has('P_JPLAY'); szR(-54, -88, 108, 72, '#3a4450'); szR(-49, -83, 98, 62, hely ? JAT_HELY[hely] : '#e6eef6'); szR(-8, -16, 16, 10, '#5a6470'); szR(-24, -7, 48, 7, '#3a4450'); if (!g.length) { bizText('?', 0, -40, 34, 60, '#a08a6a'); return; }
      szR(-49, -31, 98, 10, hely === 'P_JUR' ? '#8a8fa8' : hely === 'P_JVIZ' ? '#e8d09a' : '#5fa85a'); if (hely) { temaE(hely, -34, -66, 17); temaE(hely, 32, -69, 14); } const v = jar ? (time * 0.5) % 1 : 0.15, x = -40 + v * 76, y = -40 - (jar ? Math.abs(Math.sin(v * 12.566)) * 16 : 0); temaE(g[0], x, y, 19); if (g[2]) [-12, 12, 36].forEach((a, i) => { if (!jar || a > x + 4) temaE(g[2], a, -46 - (i % 2) * 8, 11); });
    },
    wish: (o, s) => ({ pic: () => { bizEmoji('🎮', -15, 0, 24); temaE(o.hos, 16, 0, 24); }, L: [[PIAC_THING[o.hos][0], s.got.length > 0], ['LEGYEN A JÁTÉKBAN!']] }),
  },
  idojaras: {
    order(o, T) { const ido = T.turn(IDOK), fok = T.int(...IDO[ido].fok[o.lv > 1 && learn.max >= 20 ? 1 : 0]); return { ido, fok, lep: [temaNum(T, 'HÁNY FOK VAN? NÉZD A HŐMÉRŐT!', fok), T.one('MIT LÁTSZ AZ ÉGEN?', IDOK, ido), temaThink(T.one(IDO[ido].ask, ido === 'P_IHO' ? IDO_KELL : ['P_INAPSZ', 'P_IERNYO'], IDO[ido].kell)), T.one('MONDD BE A TÉVÉBEN!', ['P_IMIKRO'])] }; },
    product(s, has) {
      const o = s.o, top = o.fok > 10 ? 20 : 10, y = (f) => -12 - f * 66 / top; szR(-54, -88, 78, 84, '#8a94a8'); szR(-50, -84, 70, 76, IDO[o.ido].ég); temaE(o.ido, -15, -54 + Math.sin(time * 1.5) * 2, 38); if (has(IDO[o.ido].kell)) temaE(IDO[o.ido].kell, -32, -22, 20); if (has('P_IMIKRO')) temaE('P_IMIKRO', 6, -22, 20);
      szR(30, -90, 26, 90, '#fffaf0'); szR(40, -84, 6, 74, '#e6eef6'); szR(40, y(o.fok), 6, -6 - y(o.fok), '#e0304a'); bizEl(43, -7, 6, 6, '#e0304a'); for (let f = 0; f <= top; f++) { const big = f % 5 === 0; szR(47, y(f) - 0.5, big ? 4 : 2.4, 1, '#5a6470'); if (big) bizText(String(f), 35, y(f) + 3, 8, 9, '#3a2c20'); }
    },
    wish: (o, s) => ({ pic: () => { bizEmoji('📺', 0, 0, 32); }, L: [['MILYEN IDŐ LESZ?'], ['MIT VIGYEK MAGAMMAL?', s.got.length > 2]] }),
  },
  // ---- mesevilág ----
  jelmez: {
    order(o, T) { const ki = T.turn(JELMEZEK), kell = JELM[ki], opts = T.mix([...kell, ...T.mix(JELM_MAS[ki]).slice(0, o.lv ? 3 : 2)]); return { ki, lep: [T.one('MINEK ÖLTÖZIK?', JELMEZEK, ki), temaThink({ ask: 'MELYIK KETTŐ ILLIK HOZZÁ?', opts, need: { [kell[0]]: 1, [kell[1]]: 1 } }), T.one('NÉZZE MEG MAGÁT!', ['P_XTUKOR'])] }; },
    product(s, has) { const o = s.o; if (!s.got.length) { temaAsk(); return; } bizEl(0, -46, 44, 48, '#c9973a'); bizEl(0, -46, 40, 44, '#e6f1f8'); ctx.save(); ctx.translate(0, -10); ctx.scale(2, 2); drawBizGuest({ ...o, hat: false }, has('P_XTUKOR')); ctx.restore(); temaE(o.ki, -31, -80, 20); JELM[o.ki].forEach((k, i) => { if (has(k)) temaE(k, k === 'P_XKORONA' ? 0 : i ? 30 : -30, k === 'P_XKORONA' ? -73 : -24, 24); }); if (has('P_XTUKOR')) for (const d of [-1, 1]) szStar(d * 38, -66 + Math.sin(time * 4 + d) * 4, 6, '#ffd23a'); },
    wish: (o, s) => ({ pic: () => temaE(o.ki, 0, 0, 36), L: [[PIAC_THING[o.ki][0], s.got.length > 0], ['SZERETNÉK LENNI!', s.got.length > 2]] }),
  },
  varazs: {                                              // memória: a recept az első gombnyomásig látszik
    order(o, T) { const rec = T.mix(VAR_MI).slice(0, 2 + o.lv); return { rec, lep: [T.one('JEGYEZD MEG A RECEPTET!', ['P_VMEGVAN']), ...rec.map((k, i) => temaThink(T.one(i ? 'MI JÖTT UTÁNA?' : 'MIVEL KEZDŐDÖTT A RECEPT?', VAR_MI, k))), T.one('KEVERD MEG!', ['P_VKEVER'])] }; },
    product(s, has) { const o = s.o, n = Math.max(0, Math.min(o.rec.length, s.got.length - 1)), c = ['#7fb8d8', '#7fd08a', '#e8b84a', '#d870b0', '#9a62d6'][n]; for (const d of [-1, 1]) szR(d * 24 - 3, -8, 6, 8, '#2a2e36'); bizEl(0, -30, 40, 27, '#2a2e36'); bizEl(0, -48, 36, 9, '#4a5058'); bizEl(0, -48, 32, 7, c); for (let i = 0; i < 3 + n * 2; i++) { const v = (time * 0.5 + i * 0.27) % 1; bizEl(Math.sin(i * 2.1) * 24, -50 - v * 18, 3 * (1 - v) + 1, 3 * (1 - v) + 1, bizTint(c, 0.3)); } temaSor(o.rec.slice(0, n), 78, (k, x) => temaE(k, x, -80, 18)); if (has('P_VKEVER')) for (const d of [-1, 0, 1]) szStar(d * 30, -72 - Math.abs(Math.sin(time * 3 + d)) * 14, 8, '#ffd23a'); },
    wish(o, s) { const n = s.got.length; return { pic: () => temaSor(o.rec, 58, (k, x, g, i) => { if (!n || i < n - 1) temaE(k, x, -3, g * 0.86); else bizText('?', x, 4, 20, g, '#a08a6a'); bizText(`${i + 1}.`, x, 20, 9, g, '#3a2c20'); }), L: [[n ? 'EMLÉKSZEL MÉG?' : 'EZ A VARÁZSLAT RECEPTJE!', n > o.rec.length ? true : undefined]] }; },
  },
  sarkany: {
    order(o, T) { const kell = T.mix(SARK_KELL).slice(0, o.lv ? 4 : 3); return { kell, lep: [...kell.map((k) => T.one('MIRE VAN SZÜKSÉGE?', SARK_KELL, k)), T.one('MEHET RÖPKÖDNI!', ['P_SREPUL'])] }; },
    product(s, has) { const o = s.o, n = s.got.length, fly = has('P_SREPUL'), most = o.kell[n], y = fly ? -58 + Math.sin(time * 4) * 7 : -32; if (fly) { bizEmoji('☁️', -38, -22, 26); bizEmoji('☁️', 38, -30, 22); } else { bizEl(0, -5, 44, 7, '#8a5a34'); bizEl(0, -7, 40, 5, '#e8c070'); } bizEmoji('🐉', 0, y, 60); if (most) bizEmoji(SARK[most][1], 36, -74 + Math.sin(time * 3) * 2, 24); else if (!fly) bizEmoji('😊', 36, -74, 24); if (n && !fly) temaE(o.kell[n - 1], -38, -18, 20); },
    wish(o, s) { const k = o.kell[s.got.length]; return k ? { pic: () => { bizEmoji('🐲', -13, 0, 30); bizEmoji(SARK[k][1], 18, 0, 20); }, L: [['A SÁRKÁNYOM'], [SARK[k][0]]] } : { pic: () => bizEmoji('🐲', 0, 0, 34), L: [['MÁR JÓL VAN!', true]] }; },
  },
  kastely: {                                             // tükörkép: a bal oldal tornyai belülről kifelé a jobb oldalra
    order(o, T) { const bal = Array.from({ length: o.lv ? 3 : 2 }, () => T.mix(TORONY)[0]); if (new Set(bal).size < 2) bal[0] = TORONY[(TORONY.indexOf(bal[0]) + 1) % 3]; const zaszlo = T.mix(TERV_SZINEK)[0]; return { bal, zaszlo, lep: [...[...bal].reverse().map((k, i) => temaThink(T.one(i ? 'MI JÖN KÍVÜLRE? TÜKÖRKÉP!' : 'ÉPÍTSD MEG A TÜKÖRKÉPÉT!', TORONY, k))), T.one('MILYEN SZÍNŰ ZÁSZLÓT KÉR?', TERV_SZINEK, zaszlo), T.one('KERÜLJÖN RÁ KAPU!', ['P_KAPU'])] }; },
    product(s, has) { const o = s.o; if (o.bal.length > 2) ctx.scale(0.84, 0.84); drawKastely(o.bal, [...o.bal].reverse().slice(0, s.got.length), has(o.zaszlo) ? TERV_SZIN[o.zaszlo] : '', has('P_KAPU'), true); },
    wish: (o, s) => ({ pic: () => { ctx.translate(0, 20); ctx.scale(0.46, 0.46); drawKastely(o.bal, [], TERV_SZIN[o.zaszlo], false, false); }, L: [['KÉT EGYFORMA OLDAL,', s.got.length >= o.bal.length], [`${PIAC_THING[o.zaszlo][0]} ZÁSZLÓ!`, s.got.length > o.bal.length]] }),
  },
  tunder: {
    order(o, T) { const L = [T.turn(TUND_MI)]; L.push(T.mix(TUND_MI.filter((k) => k !== L[0]))[0]); const kell = Object.fromEntries(L.map((k) => [k, T.int(1, o.lv ? 3 : 2)])); return { kell, lep: [{ ask: 'ÜLTESD EL, AMIT KÉR!', opts: TUND_MI, need: kell }, T.one('LOCSOLD MEG!', ['P_GVIZ', 'P_GPOR'], 'P_GVIZ'), T.one('SZÓRD MEG TÜNDÉRPORRAL!', ['P_GVIZ', 'P_GPOR'], 'P_GPOR')] }; },
    product(s, has) { const L = s.got.filter((k) => TUND_MI.includes(k)), nagy = has('P_GVIZ'); bizEl(0, -8, 52, 10, '#6a4a2c'); bizEl(0, -11, 48, 8, '#7fb85a'); L.forEach((k, i) => temaE(k, (i - (L.length - 1) / 2) * Math.min(18, 84 / L.length), (nagy ? -32 : -24) - (i % 2) * 6, nagy ? 27 : 19)); if (nagy && !has('P_GPOR')) for (let i = 0; i < 12; i++) { const v = (time + i * 0.19) % 1; bizEl((i * 31) % 90 - 45, -84 + v * 66, 1.4, 3, '#5fb4ee'); } if (has('P_GPOR')) { bizEmoji('🧚', Math.sin(time * 2) * 30, -78, 24); for (let i = 0; i < 10; i++) szStar((i * 37) % 96 - 48, -62 + ((time * 14 + i * 13) % 50), 2.6, '#ffd23a'); } },
    wish(o, s) { const L = Object.keys(o.kell).flatMap((k) => Array.from({ length: o.kell[k] }, (_, i) => [k, i])); return { pic: () => Object.keys(o.kell).forEach((k, r) => { const have = s.got.filter((g) => g === k).length; bizText(String(o.kell[k]), -22, r * 21 - 5, 14, 14, '#3a2c20'); for (let i = 0; i < o.kell[k]; i++) { const x = -7 + i * 14; if (i < have) bizEl(x, r * 21 - 10.5, 7.5, 9, '#bff0c4'); temaE(k, x, r * 21 - 10.5, 14); } }), L: [['EZEKET ÜLTESD EL!', s.got.length >= L.length]] }; },
  },
  // ---- múzeumok ----
  dino: {
    order(o, T) { const sor = T.mix(DINO_CSONT); return { sor, lep: [T.one('ÁSD KI A CSONTOKAT!', ['P_ASO', 'P_ECSET'], 'P_ASO'), T.one('SEPERD LE RÓLUK A PORT!', ['P_ASO', 'P_ECSET'], 'P_ECSET'), ...sor.map((k) => temaThink(T.one('MELYIK CSONT KERÜL A KÉRDŐJELHEZ?', DINO_CSONT, k)))] }; },
    product(s) {
      const o = s.o, n = s.got.length; if (n < 2) { szP('#a87a4a', [-54, 0], [-40, -26], [0, -36], [40, -26], [54, 0]); if (n) for (const [x, y, r] of [[-20, -14, 0.4], [14, -18, -0.5], [30, -8, 0.2]]) { ctx.save(); ctx.translate(x, y); ctx.rotate(r); bizEmoji('🦴', 0, 0, 20); ctx.restore(); } else bizText('?', 0, -8, 26, 40, '#6a4a2a'); return; }
      szR(-54, -6, 108, 6, '#8a5a34'); DINO_CSONT.forEach((k) => { const i = o.sor.indexOf(k); if (i < n - 2) drawDinoCsont(k, '#f6ecd2'); else drawDinoCsont(k, 'rgba(110,90,70,0.25)'); }); const k = o.sor[n - 2]; if (k) { const [x, y] = DINO_HELY[k]; bizEl(x, y, 10, 10, '#ffe9a8'); bizText('?', x, y + 6, 17, 20, '#c7563f'); } else for (const d of [-1, 1]) szStar(d * 44, -88, 6, '#ffd23a');
    },
    wish: (o, s) => ({ pic: () => bizEmoji('🦕', 0, 0, 38), L: [['RAKD ÖSSZE'], ['A DÍNÓ CSONTVÁZÁT!', s.got.length > 5]] }),
  },
  kincs: {                                               // betű és szám egy négyzethálós térképen
    order(o, T) { const x = T.int(0, 3), y = T.int(0, 3); return { x, y, lep: [temaThink(T.one('MELYIK BETŰ ALATT VAN AZ X?', KINCS_B, KINCS_B[x])), temaThink(T.one('ÉS MELYIK SZÁM MELLETT?', ['N1', 'N2', 'N3', 'N4'], `N${y + 1}`)), T.one('ÁSD KI A KINCSET!', ['P_ASO']), T.one('NYISD KI A LÁDÁT!', ['P_KULCS'])] }; },
    product(s, has) {
      const o = s.o, n = s.got.length; if (n > 2) { const ny = has('P_KULCS'); szR(-34, -36, 68, 36, '#6a3f1c'); szR(-31, -33, 62, 30, '#a8692c'); szR(-34, -22, 68, 4, '#e0b43a'); if (ny) { szP('#6a3f1c', [-34, -36], [34, -36], [28, -64], [-28, -64]); for (let i = 0; i < 9; i++) bizEl(-26 + i * 6.5, -38 - (i % 3) * 4, 5, 5, i % 2 ? '#ffd23a' : '#f0b020'); bizEmoji('💎', 8, -50, 16); } else { bizEl(0, -44, 34, 12, '#8a5426'); szR(-34, -44, 68, 9, '#8a5426'); szR(-6, -26, 12, 13, '#e0b43a'); } return; }
      const g = 18, X = (i) => -24 + i * g, Y = (i) => -66 + i * g; szR(-50, -94, 100, 92, '#c8a060'); szR(-47, -91, 94, 86, '#f6e2b0'); for (let i = 0; i < 4; i++) { bizText('ABCD'[i], X(i), -78, 11, 14, n > 0 && i === o.x ? '#c7563f' : '#5a3a1c'); bizText(String(i + 1), -40, Y(i) + 4, 11, 12, n > 1 && i === o.y ? '#c7563f' : '#5a3a1c'); for (let j = 0; j < 4; j++) szR(X(i) - 8, Y(j) - 8, 16, 16, (n > 0 && i === o.x) || (n > 1 && j === o.y) ? '#ffd88a' : ['#cfe6b0', '#bfe0f0', '#e8d49a'][(i * 2 + j + o.n) % 3]); } const a = X(o.x), b = Y(o.y); szL('#d6342b', 3, [a - 5, b - 5], [a + 5, b + 5]); szL('#d6342b', 3, [a + 5, b - 5], [a - 5, b + 5]);
    },
    wish: (o, s) => ({ pic: () => { bizEmoji('🗺️', -14, 0, 26); bizEmoji('💎', 17, 0, 22); }, L: [['HOL VAN A KINCS?', s.got.length > 1]] }),
  },
  keptar: {
    order(o, T) { const mi = T.turn(KEP_TEMA), kep = T.int(0, 2), keret = T.mix(KEP_KERET)[0], hely = T.mix(KEP_HELY)[0]; return { mi, kep, keret, hely, lep: [temaThink(T.one('MI VAN A KÉPEN?', KEP_TEMA, mi)), temaThink(T.one('MILYEN ALAKÚ KERET ILLIK RÁ?', KEP_KERET, keret)), T.one('HOVÁ KERÜLJÖN A FALON?', KEP_HELY, hely), T.one('SZÖGEZD FEL!', ['P_KALAPACS'])] }; },
    product(s, has) { const o = s.o, n = s.got.length, x = n > 2 ? (KEP_HELY.indexOf(o.hely) - 1) * 32 : 0, k = n > 2 ? 0.54 : 1; szR(-56, -92, 112, 92, '#e8dcc8'); szR(-56, -6, 112, 6, '#a8713c'); if (n > 2) for (const d of [-1, 0, 1]) if (d * 32 !== x) { ctx.globalAlpha = 0.5; szR(d * 32 - 12, -66, 24, 30, '#cfc0a8'); ctx.globalAlpha = 1; } ctx.save(); ctx.translate(x, n > 2 ? -52 : -46); ctx.scale(k, k); if (n > 1) drawKepKeret(o.keret, 38, '#b8842a'); drawKepKeret(o.keret, 31, '#cfe8f5'); bizEmoji(KEP_MIT[o.mi][o.kep], 0, o.keret === 'P_KRHAROM' ? 7 : 1, o.keret === 'P_KRNEGY' || o.keret === 'P_KRKOR' ? 34 : 22); ctx.restore(); if (has('P_KALAPACS')) for (const d of [-1, 1]) szStar(x + d * 17, -80, 5, '#ffd23a'); },
    wish: (o, s) => ({ pic: () => KEP_HELY.forEach((k, i) => { szR((i - 1) * 20 - 8, -11, 16, 20, k === o.hely ? '#f0b84a' : '#e6ddd0'); if (k === o.hely) bizEmoji('🖼️', (i - 1) * 20, -1, 13); }), L: [['KERETEZD BE, ÉS TEDD', s.got.length > 1], [`${PIAC_THING[o.hely][0]}!`, s.got.length > 2]] }),
  },
  babszinhaz: {                                          // három jelenet időrendben; a buborék a mese végét mutatja, hogy egyértelmű legyen (a tyúk tojik is), és az eső nem keveredik a virágos mesébe
    order(o, T) { const i = T.turn([0, 1, 2]), mese = BAB_MESE[i], opts = T.mix([...mese, ...(o.lv ? [T.mix(BAB_MESE[i ? 0 : 2])[0]] : [])]); return { mese, opts, lep: [T.one('HÚZD FEL A FÜGGÖNYT!', ['P_FUGGONY']), ...mese.map((k, j) => temaThink(T.one(['MI TÖRTÉNT LEGELŐSZÖR?', 'MI TÖRTÉNT UTÁNA?', 'ÉS MI LETT A VÉGE?'][j], opts, k))), T.one('VÉGE! MEGHAJLÁS!', ['P_TAPS'])] }; },
    product(s) { const o = s.o, n = s.got.length, open = n > 0; szR(-56, -94, 112, 94, '#8a2a3a'); szR(-46, -80, 92, 62, open ? '#ffe9b8' : '#c0392b'); szR(-52, -18, 104, 14, '#a8713c'); for (let i = 0; i < 7; i++) bizEl(-45 + i * 15, -82, 8, 6, '#d6453a'); if (!open) { for (let i = -4; i <= 4; i++) szL('#a02a20', 2, [i * 10, -76], [i * 10, -20]); return; } for (const d of [-1, 1]) szP('#d6453a', [d * 46, -80], [d * 30, -80], [d * 40, -50], [d * 46, -18]); const L = o.mese.slice(0, Math.min(3, n - 1)); L.forEach((k, i) => temaE(k, (i - 1) * 24, -42 - (i === L.length - 1 ? Math.abs(Math.sin(time * 4)) * 6 : 0), 22)); if (L.length < 3) bizText('?', (L.length - 1) * 24, -34, 22, 24, '#c7903f'); },
    wish: (o, s) => ({ pic: () => { bizEmoji('🎭', -17, 0, 22); szL('#c7903f', 3, [-3, 0], [4, 0]); szP('#c7903f', [3, -5], [10, 0], [3, 5]); temaE(o.mese[2], 20, 0, 18); }, L: [['MESÉLD EL SORBAN!', s.got.length > 3], ['EZ LESZ A VÉGE.']] }),
  },
  mozi: {                                                // óraleolvasás egész órákkal
    order(o, T) { const film = T.turn(MOZI_FILM), ora = T.int(1, Math.min(12, learn.max)), falat = T.mix(MOZI_FALAT)[0], opts = T.mix([ora, ...T.mix([-3, -2, -1, 1, 2, 3].map((d) => ora + d).filter((v) => v > 0 && v <= Math.min(12, learn.max))).slice(0, 3)]).map((v) => 'N' + v); return { film, ora, falat, lep: [T.one('MELYIK FILMET NÉZI?', MOZI_FILM, film), temaThink(T.one('HÁNYKOR KEZDŐDIK? NÉZD AZ ÓRÁT!', opts, 'N' + ora)), T.one('MIT KÉR MELLÉ?', MOZI_FALAT, falat), T.one('INDÍTSD EL A FILMET!', ['P_VETIT'])] }; },
    product(s, has) {
      const o = s.o, n = s.got.length; if (n === 1) { bizEl(0, -48, 44, 44, '#3a4450'); bizEl(0, -48, 40, 40, '#fffaf0'); for (let i = 1; i <= 12; i++) { const a = i * Math.PI / 6; bizText(String(i), Math.sin(a) * 32, -48 - Math.cos(a) * 32 + 4, 10, 14, '#3a2c20'); } const a = o.ora * Math.PI / 6; szL('#3a2c20', 2, [0, -48], [0, -73]); szL('#d6342b', 4, [0, -48], [Math.sin(a) * 17, -48 - Math.cos(a) * 17]); bizEl(0, -48, 3, 3, '#3a2c20'); return; }
      szR(-54, -92, 108, 66, '#2a2e36'); szR(-50, -88, 100, 58, has('P_VETIT') ? '#fff6d8' : '#d8dee6'); if (n) temaE(o.film, has('P_VETIT') ? Math.sin(time * 2) * 24 : 0, -58, 36); for (let i = 0; i < 5; i++) { bizEl(-40 + i * 20, -8, 8, 9, '#a8342a'); szR(-48 + i * 20, -8, 16, 8, '#a8342a'); } if (has(o.falat)) temaE(o.falat, 34, -14, 24);
    },
    wish: (o, s) => ({ pic: () => { temaE(o.film, -15, 0, 26); temaE(o.falat, 16, 0, 24); }, L: [[`${PIAC_THING[o.film][0]} FILM`, s.got.length > 0], [{ P_POPCORN: 'ÉS POPCORN', P_UDITO: 'ÉS ÜDÍTŐ', P_PEREC: 'ÉS PEREC' }[o.falat], s.got.length > 2]] }),
  },
});

// ---- rajz ----
function drawBolygo(x, y, s) { szL('#f5d08a', s * 0.12, [x - s * 0.52, y + s * 0.16], [x + s * 0.52, y - s * 0.16]); bizEl(x, y, s * 0.32, s * 0.32, '#e8a04a'); bizEl(x - s * 0.08, y - s * 0.1, s * 0.13, s * 0.1, '#f5c47a'); szL('#f5d08a', s * 0.1, [x - s * 0.5, y + s * 0.2], [x, y + s * 0.1], [x + s * 0.5, y - s * 0.12]); }   // gyűrűs bolygó (a 🪐 emoji a régi tableten hiányozhat)
function drawRakResz(k, x, y, u) {                       // egy rakétarész, középen az x,y
  ctx.save(); ctx.translate(x, y); ctx.scale(u, u); if (k === 'P_HAJTOMU') { szP('#d6453a', [-12, -11], [-24, 11], [-12, 7]); szP('#d6453a', [12, -11], [24, 11], [12, 7]); szR(-12, -13, 24, 20, '#aab4c0'); szP('#5a6470', [-8, 7], [8, 7], [11, 13], [-11, 13]); } else if (k === 'P_TORZS') { szR(-12, -13, 24, 26, '#f2f5f8'); szR(-12, -3, 24, 6, '#3f7fd0'); } else if (k === 'P_KABIN') { szR(-12, -12, 24, 24, '#f2f5f8'); bizEl(0, 0, 8, 8, '#5a6470'); bizEl(0, 0, 6, 6, '#8fd0f0'); } else szP('#d6453a', [-12, 9], [12, 9], [0, -12]); ctx.restore();
}
function drawTorony(k, x, c) {                           // egy torony (alja: 0; x: a közepe)
  szR(x - 7, -44, 14, 44, shade(c, 0.2)); szR(x - 6, -43, 12, 43, c); szR(x - 2, -32, 4, 8, '#5a4a6a'); if (k === 'P_TKUPOLA') { bizEl(x, -46, 8.5, 9, '#5f8fd8'); szR(x - 8.5, -46, 17, 4, '#4a78c0'); } else if (k === 'P_TCSUCS') szP('#d65f8a', [x - 10, -43], [x + 10, -43], [x, -66]); else { for (const d of [-7, -1.5, 4]) szR(x + d, -51, 3.6, 8, shade(c, 0.2)); }
}
function drawKastely(bal, jobb, zaszlo, kapu, help) {    // középen a főtorony, balra a minta, jobbra (belülről kifelé) a már megépített tükörkép
  const n = bal.length, c = '#e8dcf0', X = (i) => 21 + i * 15; bal.forEach((k, i) => drawTorony(k, -X(n - 1 - i), c)); jobb.forEach((k, i) => drawTorony(k, X(i), c)); if (help && jobb.length < n) bizText('?', X(jobb.length), -16, 20, 18, '#a08a6a');
  szR(-13, -62, 26, 62, shade(c, 0.25)); szR(-11.6, -60.6, 23.2, 60.6, c); for (const d of [-13, -3, 7]) szR(d, -68, 6, 8, shade(c, 0.25)); if (zaszlo) { szL('#6a5a4a', 1.8, [0, -62], [0, -92]); szP(zaszlo, [1, -92], [21, -85], [1, -78]); } if (kapu) { bizEl(0, -18, 8, 8, '#7a4a2a'); szR(-8, -18, 16, 18, '#7a4a2a'); bizEl(4, -10, 1.4, 1.4, '#ffd23a'); }
}
const DINO_HELY = { P_KOPONYA: [-42, -76], P_GERINC: [-4, -46], P_LABCSONT: [0, -18], P_FAROK: [38, -38] };
function drawDinoCsont(k, c) {                           // hosszúnyakú dínó csontváza, a pult koordinátáiban
  if (k === 'P_KOPONYA') { bizEl(-43, -76, 11, 7, c); szP(c, [-54, -74], [-38, -74], [-42, -66], [-53, -68]); bizEl(-41, -78, 2.2, 2.2, '#5a4a3a'); szL(c, 4, [-35, -73], [-29, -62], [-26, -54]); } else if (k === 'P_GERINC') { szL(c, 5, [-25, -52], [-12, -50], [4, -50], [19, -46]); for (let i = 0; i < 5; i++) szL(c, 2.6, [-16 + i * 7, -50], [-19 + i * 7, -40], [-14 + i * 7, -32]); } else if (k === 'P_LABCSONT') for (const x of [-20, 14]) { szL(c, 5, [x, -42], [x + 3, -24], [x, -8]); bizEl(x - 2, -8, 6, 3, c); bizEl(x + 3, -24, 3.6, 3.6, c); } else { szL(c, 4.4, [21, -45], [32, -38]); szL(c, 3.2, [33, -37], [43, -32]); szL(c, 2, [44, -32], [53, -33]); }
}
function drawKepKeret(k, r, c) { if (k === 'P_KRNEGY') szR(-r, -r, 2 * r, 2 * r, c); else if (k === 'P_KRKOR') bizEl(0, 0, r, r, c); else if (k === 'P_KRHAROM') szP(c, [0, -r * 1.12], [r * 1.15, r * 0.9], [-r * 1.15, r * 0.9]); else szStar(0, 0, r * 1.2, c); }
function drawTema2Thing(k) {                             // a rajzolt gombok (a többi emoji, lásd TEMA_EMOJI); a drawPiacThing hívja
  const nyil = { P_RFEL: -Math.PI / 2, P_RLE: Math.PI / 2, P_RJOBB: 0 }[k]; if (nyil !== undefined) { bizEl(0, 0, 17, 17, '#3f7fd0'); ctx.save(); ctx.rotate(nyil); szR(-10, -3, 11, 6, '#ffffff'); szP('#ffffff', [0, -9], [11, 0], [0, 9]); ctx.restore(); } else if (k === 'P_JUR') drawBolygo(0, 0, 34); else if (RAK_RESZ.includes(k)) drawRakResz(k, 0, 0, 1.25); else if (TORONY.includes(k)) { ctx.save(); ctx.translate(0, 17); ctx.scale(0.58, 0.58); drawTorony(k, 0, '#e8dcf0'); ctx.restore(); }
  else if (DINO_CSONT.includes(k)) { const [x, y] = DINO_HELY[k]; szR(-19, -17, 38, 34, '#8a6a4a'); ctx.save(); ctx.scale(0.8, 0.8); ctx.translate(-x, -y); if (k === 'P_LABCSONT') ctx.translate(1.5, 7); drawDinoCsont(k, '#f6ecd2'); ctx.restore(); } else if (KINCS_B.includes(k)) bizText(k[3], 0, 12, 34, 40, '#3a2c20'); else if (KEP_KERET.includes(k)) { drawKepKeret(k, 14, '#b8842a'); drawKepKeret(k, 10, '#fffaf0'); }
  else if (KEP_HELY.includes(k)) KEP_HELY.forEach((q, i) => szR((i - 1) * 13 - 5.5, -9, 11, 18, q === k ? '#f0a030' : '#d8cfc0'));
}
