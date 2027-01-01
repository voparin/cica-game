'use strict';
// Kliens-modul (a game.js ELŐTT töltődik, közös globális tér): betöltéskor csak definiál; a többi modul neveit csak a függvények használják, futás közben.
// ===== TÉMÁS SOROK (ADR-0074): a posta (2. sor), a művészet és divat (BIZ3), a kaland és tudomány (BIZ4) boltjai =====
// A menet a piac.js lépéstáblája (o.lep → piacStage), a gombok a PIAC_THING-ben. Új bolt: a BIZ… sor (shops.js) + TEMA sor: { order(o, T), product(s, has), wish(o, s) }.
//   order: a rendelés; T = a piacOrder véletlenjei { rnd, mix, int, turn, one }
//   product: ami a pulton látszik; a 0,0 a pult közepe, fölfelé negatív, ~100 egység magas
//   wish: a buborék: { pic (a kép rajza egy 60 × 46-os, középre tett mezőben), L: [[sor, kész?], …] }
const TEMA_EMOJI = Object.freeze({
  P_MERLEG: '⚖️', P_CVAROS: '🏙️', P_CFALU: '🏡', P_CSTRAND: '🏖️', P_CZOO: '🦁', P_SZABAS: '✂️', P_VARRO: '🧵', P_KIFUTO: '✨', P_KAPOCS: '🔗', P_DISZDOBOZ: '🎁',
  P_HTENGER: '🌊', P_HERDO: '🌲', P_HVAR: '🏰', P_KKORONA: '👑', P_KKALAP: '🎩', P_KSZEMUV: '🕶️', P_FENY: '💡', P_KATT: '📸', P_FKERET: '🖼️', P_ZONGORA: '🎹', P_HEGEDU: '🎻', P_GITAR: '🎸', P_TROMBITA: '🎺', P_TOK: '🧳',
  P_KEMENCE: '🔥', P_VEDO: '🥽', P_RAZAS: '🧪', P_HABPOR: '🧂', P_TAVCSO: '🔭', P_BOHOC: '🤡', P_ZSONGLOR: '🤹', P_AKROBATA: '🤸', P_BUVESZ: '🧙', P_KONFETTI: '🎉', P_KULCS: '🗝️',
});
const POSTA_HOVA = Object.freeze({ P_CVAROS: 'A VÁROSBA!', P_CFALU: 'A FALUBA!', P_CSTRAND: 'A STRANDRA!', P_CZOO: 'AZ ÁLLATKERTBE!' }), POSTA_HELY = Object.keys(POSTA_HOVA), POSTA_STEP = ['P_MERLEG', 'P_BELYEG', 'P_PECSET'];
const TERV_RUHA = ['P_TRUHA', 'P_RSZOKNYA', 'P_RPOLO'], TERV_SZIN = Object.freeze({ P_SROZSA: '#f07fb0', P_SKEK: '#4a90e0', P_SSARGA: '#f5c030', P_SZOLD: '#4fae5a' }), TERV_SZINEK = Object.keys(TERV_SZIN), TERV_MINTA = ['P_MPOTTY', 'P_MCSIK', 'P_MSZIV'], TERV_STEP = ['P_SZABAS', 'P_VARRO', 'P_KIFUTO'];
const TERV_JELZO = { P_MPOTTY: 'PÖTTYÖS', P_MCSIK: 'CSÍKOS', P_MSZIV: 'SZÍVES' };
const GYONGY = Object.freeze({ P_GYPIROS: '#e0304a', P_GYKEK: '#3f7fd0', P_GYARANY: '#e8b830', P_GYZOLD: '#3f9a50' }), GYONGYOK = Object.keys(GYONGY), GYONGY_KELL = 3;   // ennyi gyöngyöt kell folytatni; előre a minta kétszer áll ott (o.elore), így egyértelmű
const GYONGY_MINTA = [[[0, 1]], [[0, 1, 2], [0, 0, 1]], [[0, 1, 2], [0, 1, 1], [0, 0, 1]]];   // szintenként: melyik gyöngy jön sorban
const FOTO_HATTER = Object.freeze({ P_HTENGER: '#9fd8f0', P_HERDO: '#a8d8a0', P_HVAR: '#d8c8f0' }), FOTO_HATTEREK = Object.keys(FOTO_HATTER), FOTO_KELLEK = ['P_KKORONA', 'P_KKALAP', 'P_KSZEMUV'], FOTO_STEP = ['P_FENY', 'P_KATT', 'P_FKERET'];
const HANG_SZER = ['P_ZONGORA', 'P_HEGEDU', 'P_GITAR', 'P_TROMBITA'], HANG_JEGY = Object.freeze({ P_NDO: '#e0304a', P_NRE: '#f0a030', P_NMI: '#e0c020', P_NFA: '#3f9a50', P_NSZO: '#3f7fd0' }), HANG_JEGYEK = Object.keys(HANG_JEGY);
const FAZ_FORMA = ['P_VAZA', 'P_BOGRE', 'P_TAL'];
const LAB_CSEPP = Object.freeze({ P_LPIROS: '#e0303a', P_LSARGA: '#f5d020', P_LKEK: '#2f6fd8' }), LAB_CSEPPEK = Object.keys(LAB_CSEPP), LAB_STEP = ['P_VEDO', 'P_RAZAS', 'P_HABPOR'];
const LAB_CEL = Object.freeze([{ say: 'ZÖLD', c: '#3fa84a', of: ['P_LSARGA', 'P_LKEK'] }, { say: 'NARANCSSÁRGA', c: '#f08a20', of: ['P_LPIROS', 'P_LSARGA'] }, { say: 'LILA', c: '#8a4fc0', of: ['P_LPIROS', 'P_LKEK'] }]);
const CSILLAG_KEP = Object.freeze({                      // csillagkép → hat csillag az összekötés sorrendjében (100 × 70-es képben) és a maradék vonalak
  P_CSHAL: { at: [[10, 35], [34, 14], [64, 28], [90, 12], [90, 58], [64, 42]], more: [[5, 0]] }, P_CSHAZ: { at: [[22, 64], [22, 34], [50, 8], [78, 34], [78, 64], [50, 64]], more: [[5, 0], [1, 3]] },
  P_CSNYIL: { at: [[8, 36], [50, 36], [62, 10], [92, 36], [62, 62], [50, 36.1]], more: [] }, P_CSKORONA: { at: [[14, 62], [10, 18], [36, 40], [50, 10], [66, 40], [90, 18]], more: [[5, 6], [6, 0]], plus: [86, 62] },
}), CSILLAG_KEPEK = Object.keys(CSILLAG_KEP);
const CIRK_MUSOR = ['P_BOHOC', 'P_ZSONGLOR', 'P_AKROBATA', 'P_BUVESZ'];
const SZAB_CSOPORT = [['P_PONTY', 'P_LAZAC', 'P_PISZTRANG'], ['P_SZEK', 'P_ASZTAL', 'P_AGY'], ['P_RPOLO', 'P_RNADRAG', 'P_RPULCSI'], ['P_ZONGORA', 'P_GITAR', 'P_TROMBITA']];

const temaThink = (q) => ({ ...q, think: true });        // gondolkodós lépés: a jó gomb csak a második hiba után villog
function temaNums(T, ok, n = 4) {                        // n számgomb a jó válasszal; a rosszak a közelében, 1-től
  const near = T.mix([-3, -2, -1, 1, 2, 3].map((d) => ok + d).filter((v) => v > 0 && v <= Math.max(learn.max, ok))).slice(0, n - 1); return T.mix([ok, ...near]).map((v) => 'N' + v);
}
const temaNum = (T, ask, ok) => temaThink(T.one(ask, temaNums(T, ok), 'N' + ok));

const TEMA = Object.freeze({
  posta: {
    order(o, T) {
      const hova = T.turn(POSTA_HELY), kilo = T.int(o.lv ? 4 : 1, [5, 8, 10][o.lv]);
      return { kilo, hova, lep: [T.one('TEDD A MÉRLEGRE!', POSTA_STEP, 'P_MERLEG'), temaNum(T, 'HÁNY KILÓ? SZÁMOLD MEG A SÚLYOKAT!', kilo), T.one('RAGASSZ RÁ BÉLYEGET!', POSTA_STEP, 'P_BELYEG'), T.one('ÜSD RÁ A PECSÉTET!', POSTA_STEP, 'P_PECSET'), T.one('HOVÁ MEGY A CSOMAG?', POSTA_HELY, hova)] };
    },
    product(s, has) {
      const o = s.o, n = s.got.length, up = n === 1 || n === 2 ? -16 : 0, w = 27;
      if (n === 1 || n === 2) {                          // mérleg: a csomag mellett annyi egykilós súly, ahány kiló
        szR(-50, -12, 100, 12, '#7a8a9c'); szR(-50, -16, 100, 5, '#b8c4d0'); for (let i = 0; i < o.kilo; i++) { const x = 15 + (i % 3) * 14, y = -16 - Math.floor(i / 3) * 16; szR(x - 2, y - 15, 4, 4, '#4a5058'); szR(x - 5.5, y - 12, 11, 12, '#5a6470'); bizText('1', x, y - 2, 9, 10); }
      }
      const x = up ? -23 : 0, k = up ? 0.9 : 1.35; ctx.save(); ctx.translate(x, up); ctx.scale(k, k); szR(-w, -44, 2 * w, 44, '#a8713c'); szR(-w + 1.5, -42.5, 2 * w - 3, 41, '#d3a063'); szR(-4, -42.5, 8, 41, '#eccf9a');
      if (has('P_BELYEG')) { szR(9, -40, 15, 17, '#ffffff'); szR(10.5, -38.5, 12, 14, '#8fd0f0'); bizEmoji('🐱', 16.5, -31, 10); } if (has('P_PECSET')) { ctx.strokeStyle = '#2a3a6a'; ctx.lineWidth = 1.4; for (const r of [8, 5.6]) { ctx.beginPath(); ctx.arc(9, -24, r, 0, Math.PI * 2); ctx.stroke(); } }
      szR(-24, -19, 27, 15, '#fffaf0'); bizEmoji(TEMA_EMOJI[o.hova], -10.5, -11, 12); ctx.restore(); if (n > 4) bizEmoji('🚚', 0, -80, 34);
    },
    wish: (o, s) => ({ pic: () => { bizEmoji('📦', -14, 0, 26); bizEmoji(TEMA_EMOJI[o.hova], 16, 0, 26); }, L: [['EZ A CSOMAG MEGY'], [POSTA_HOVA[o.hova], s.got.length > 4]] }),
  },
  ruhatervezo: {
    order(o, T) {
      const ruha = T.turn(TERV_RUHA), szin = T.mix(TERV_SZINEK)[0], minta = T.mix(TERV_MINTA)[0];
      return { ruha, szin, minta, lep: [T.one('MIT TERVEZÜNK?', TERV_RUHA, ruha), T.one('MILYEN SZÍNŰ ANYAGBÓL?', TERV_SZINEK, szin), T.one('SZABD KI AZ OLLÓVAL!', TERV_STEP, 'P_SZABAS'), T.one('VARRD ÖSSZE!', TERV_STEP, 'P_VARRO'), T.one('MILYEN MINTA LEGYEN RAJTA?', TERV_MINTA, minta), T.one('MEHET A KIFUTÓRA!', TERV_STEP, 'P_KIFUTO')] };
    },
    product(s, has) {
      const o = s.o, c = s.got[1] ? TERV_SZIN[o.szin] : '#d8d0c4', show = has('P_KIFUTO'); if (!s.got.length) { temaAsk(); return; }
      if (show) { szP('#b04f8a', [-50, 0], [-30, -14], [30, -14], [50, 0]); for (const d of [-1, 1]) szStar(d * 42, -70 + Math.sin(time * 4 + d) * 4, 7, '#ffd23a'); } else if (!has('P_SZABAS')) { szR(-40, -62, 80, 62, shade(c, 0.15)); szR(-38, -60, 76, 58, c); }
      if (!has('P_VARRO')) { ctx.strokeStyle = shade(c, 0.45); ctx.globalAlpha = has('P_SZABAS') ? 1 : 0.45; }
      ctx.save(); ctx.translate(0, show ? -54 : -36); ctx.scale(2.1, 2.1); drawTemaRuha(o.ruha, has('P_SZABAS') ? c : shade(c, 0.25), has(o.minta) ? o.minta : ''); ctx.restore(); ctx.globalAlpha = 1;
      if (has('P_SZABAS') && !has('P_VARRO')) for (let i = 0; i < 6; i++) szL('#ffffff', 1.6, [-14 + i * 5, -40], [-11.5 + i * 5, -40]);
    },
    wish: (o, s) => ({ pic: () => drawTemaRuha(o.ruha, TERV_SZIN[o.szin], o.minta), L: [[PIAC_THING[o.ruha][0], s.got.length > 0], [PIAC_THING[o.szin][0], s.got.length > 1], [TERV_JELZO[o.minta], s.got.length > 4]] }),
  },
  ekszeresz: {
    order(o, T) {
      const mi = T.turn(['P_NYAKLANC', 'P_KARLANC']), c = T.mix(GYONGYOK), M = GYONGY_MINTA[o.lv], m = M[T.int(0, M.length - 1)], elore = 2 * m.length, sor = Array.from({ length: elore + GYONGY_KELL }, (_, i) => c[m[i % m.length]]);
      return { mi, sor, elore, lep: [T.one('MIT FŰZZÜNK?', ['P_NYAKLANC', 'P_KARLANC'], mi), ...sor.slice(elore).map((k) => temaThink(T.one('MELYIK GYÖNGY JÖN A SORBAN?', GYONGYOK, k))), T.one('KAPCSOLD ÖSSZE!', ['P_KAPOCS', 'P_DISZDOBOZ'], 'P_KAPOCS'), T.one('TEDD DÍSZDOBOZBA!', ['P_KAPOCS', 'P_DISZDOBOZ'], 'P_DISZDOBOZ')] };
    },
    product(s, has) {
      const o = s.o, n = s.got.length; if (!n) { temaAsk(); return; } if (has('P_DISZDOBOZ')) { szR(-42, -34, 84, 34, '#8a3f6a'); szR(-38, -30, 76, 26, '#f6dbe8'); ctx.save(); ctx.translate(0, -38); drawTemaLanc(o.mi, o.sor, 30, true); ctx.restore(); return; }
      ctx.save(); ctx.translate(0, -46); drawTemaLanc(o.mi, o.sor.slice(0, o.elore + Math.min(GYONGY_KELL, n - 1)), 36, has('P_KAPOCS'), o.sor.length); ctx.restore();
    },
    wish(o, s) {
      const kesz = o.elore + Math.max(0, Math.min(GYONGY_KELL, s.got.length - 1)); return { pic: () => o.sor.forEach((k, i) => { const x = (i - (o.sor.length - 1) / 2) * 58 / o.sor.length; if (i < kesz) drawTemaGyongy(k, x, 0, 27 / o.sor.length); else bizText('?', x, 4, 11, 12, '#a08a6a'); }), L: [[PIAC_THING[o.mi][0], s.got.length > 0], ['FOLYTASD A SORT!', kesz === o.sor.length]] };
    },
  },
  fotos: {
    order(o, T) { const hatter = T.turn(FOTO_HATTEREK), kellek = T.mix(FOTO_KELLEK)[0]; return { hatter, kellek, lep: [T.one('MILYEN HÁTTERET KÉR?', FOTO_HATTEREK, hatter), T.one('MIT VEGYEN FEL?', FOTO_KELLEK, kellek), T.one('KAPCSOLD FEL A LÁMPÁT!', FOTO_STEP, 'P_FENY'), T.one('MOSOLY! KÉSZÍTSD EL A KÉPET!', FOTO_STEP, 'P_KATT'), T.one('TEDD KERETBE!', FOTO_STEP, 'P_FKERET')] }; },
    product(s, has) {
      const o = s.o; if (!s.got.length) { temaAsk(); return; } const ker = has('P_FKERET'); szR(-44, -86, 88, 86, ker ? '#b8842a' : '#ffffff'); szR(-38, -80, 76, 74, FOTO_HATTER[o.hatter]); if (ker) for (const [x, y] of [[-41, -83], [41, -83], [-41, -3], [41, -3]]) bizEl(x, y, 3, 3, '#ffe08a');
      bizEmoji(TEMA_EMOJI[o.hatter], -22, -56, 26); bizEmoji(TEMA_EMOJI[o.hatter], 24, -60, 20); ctx.save(); ctx.translate(0, -6); ctx.scale(1.9, 1.9); drawBizGuest({ ...o, hat: false }, has('P_KATT')); ctx.restore();
      if (has(o.kellek)) bizEmoji(TEMA_EMOJI[o.kellek], 0, o.kellek === 'P_KSZEMUV' ? -45 : -65, 24); if (has('P_FENY') && !has('P_KATT')) szP('rgba(255,240,150,0.4)', [-38, -80], [-20, -80], [30, -6], [-34, -6]);
      const v = time - s.okT; if (s.got.length === 4 && v >= 0 && v < 0.3) { ctx.globalAlpha = 1 - v / 0.3; szR(-44, -86, 88, 86, '#ffffff'); ctx.globalAlpha = 1; }   // vaku
    },
    wish: (o, s) => ({ pic: () => { bizEmoji(TEMA_EMOJI[o.hatter], -14, 0, 26); bizEmoji(TEMA_EMOJI[o.kellek], 16, 0, 26); }, L: [[PIAC_THING[o.hatter][0], s.got.length > 0], [PIAC_THING[o.kellek][0], s.got.length > 1]] }),
  },
  hangszer: {
    order(o, T) {
      const mi = T.turn(HANG_SZER), dal = Array.from({ length: 3 + o.lv }, () => HANG_JEGYEK[T.int(0, 4)]); return { mi, dal, lep: [T.one('MELYIK HANGSZERT KÉRI?', HANG_SZER, mi), ...dal.map((k, i) => T.one(i ? 'MI A KÖVETKEZŐ HANG?' : 'PRÓBÁLD KI! JÁTSZD EL A DALT!', HANG_JEGYEK, k)), T.one('TEDD A TOKJÁBA!', ['P_TOK'])] };
    },
    product(s, has) {
      const o = s.o, n = s.got.length; if (!n) { temaAsk(); return; } if (has('P_TOK')) { szR(-10, -66, 20, 10, '#4a2a18'); szR(-6, -62, 12, 6, '#e8d8c0'); szR(-44, -58, 88, 58, '#4a2a18'); szR(-40, -54, 80, 50, '#7a4a2a'); bizEmoji(TEMA_EMOJI[o.mi], 0, -29, 36); return; }
      const v = time - s.okT, b = n > 1 && v < 0.3 ? Math.sin(v / 0.3 * Math.PI) * 5 : 0; bizEmoji(TEMA_EMOJI[o.mi], 0, -32 - b, 60); o.dal.slice(0, n - 1).forEach((k, i) => drawTemaJegy(k, (i - (o.dal.length - 1) / 2) * 18, -82 - (i === n - 2 ? b : 0), 7));
    },
    wish: (o, s) => ({ pic: () => { bizEmoji(TEMA_EMOJI[o.mi], 0, -10, 24); const g = Math.min(12, 56 / o.dal.length); o.dal.forEach((k, i) => { const x = (i - (o.dal.length - 1) / 2) * g; drawTemaJegy(k, x, 14, 4.4); if (i === s.got.length - 1) szL('#c7563f', 1.6, [x - 4, 22], [x + 4, 22]); }); }, L: [[PIAC_THING[o.mi][0], s.got.length > 0], [o.dal.map((k) => PIAC_THING[k][0]).join(' '), s.got.length > o.dal.length]] }),
  },
  fazekas: {
    order(o, T) {
      const forma = T.turn(FAZ_FORMA), szin = T.mix(TERV_SZINEK)[0], minta = T.mix(TERV_MINTA)[0], step = ['P_AGYAG', 'P_KEMENCE']; return { forma, szin, minta, lep: [T.one('TEGYÉL AGYAGOT A KORONGRA!', step, 'P_AGYAG'), T.one('MIT FORMÁZZUNK?', FAZ_FORMA, forma), T.one('ÉGESD KI!', step, 'P_KEMENCE'), T.one('MILYEN SZÍNŰRE FESTED?', TERV_SZINEK, szin), T.one('MILYEN MINTA KERÜL RÁ?', TERV_MINTA, minta)] };
    },
    product(s, has) {
      const o = s.o; if (!s.got.length) { temaAsk(); return; } bizEl(0, -5, 40, 7, '#6a7686'); bizEl(0, -8, 38, 6, '#aab4c0'); if (!has(o.forma)) { bizEl(0, -24, 24, 18, '#a8603c'); bizEl(-4, -28, 17, 11, '#c07a50'); return; }
      ctx.save(); ctx.translate(0, -44); ctx.scale(1.9, 1.9); drawTemaEdeny(o.forma, has(o.szin) ? TERV_SZIN[o.szin] : has('P_KEMENCE') ? '#d98a5a' : '#a8603c', has(o.minta) ? o.minta : ''); ctx.restore();
    },
    wish: (o, s) => ({ pic: () => drawTemaEdeny(o.forma, TERV_SZIN[o.szin], o.minta), L: [[PIAC_THING[o.forma][0], s.got.length > 1], [PIAC_THING[o.szin][0], s.got.length > 3], [TERV_JELZO[o.minta], s.got.length > 4]] }),
  },
  labor: {                                               // két szín keveréke; az első szinten a buborék a receptet is mutatja
    order(o, T) { const cel = T.turn([0, 1, 2]), C = LAB_CEL[cel]; return { cel, lep: [T.one('VEDD FEL A VÉDŐSZEMÜVEGET!', LAB_STEP, 'P_VEDO'), temaThink({ ask: 'MELYIK KÉT SZÍNBŐL LESZ?', opts: LAB_CSEPPEK, need: { [C.of[0]]: 1, [C.of[1]]: 1 } }), T.one('RÁZD ÖSSZE!', LAB_STEP, 'P_RAZAS'), T.one('SZÓRJ BELE HABPORT!', LAB_STEP, 'P_HABPOR')] }; },
    product(s, has) {
      const C = LAB_CEL[s.o.cel], in2 = s.got.filter((k) => hasOwn(LAB_CSEPP, k)), mixed = has('P_RAZAS'), sh = mixed && time - s.okT < 0.5 && !has('P_HABPOR') ? Math.sin(time * 40) * 3 : 0; ctx.save(); ctx.translate(sh, 0);
      szP('#9fb8c8', [-11, -88], [11, -88], [11, -54], [40, -4], [36, 0], [-36, 0], [-40, -4], [-11, -54]); szP('#eef8fc', [-8, -86], [8, -86], [8, -53], [36, -4], [-36, -4], [-8, -53]);
      if (mixed) szP(C.c, [-22, -29], [22, -29], [36, -4], [-36, -4]); else in2.forEach((k, i) => szP(LAB_CSEPP[k], ...(i ? [[-22, -29], [22, -29], [29, -17], [-29, -17]] : [[-29, -17], [29, -17], [36, -4], [-36, -4]])));
      szR(-14, -92, 28, 5, '#9fb8c8'); if (has('P_HABPOR')) for (let i = 0; i < 13; i++) { const v = (time * 0.4 + i * 0.137) % 1; bizEl(Math.sin(i * 2.4) * (8 + v * 22), -40 - v * 62, 4 + (i % 3) * 2, 4 + (i % 3) * 2, bizTint(C.c, 0.3 + (i % 3) * 0.2)); }
      ctx.restore(); if (has('P_VEDO')) bizEmoji('🥽', 38, -60, 24);
    },
    wish(o, s) { const C = LAB_CEL[o.cel], n = s.got.length; return { pic: () => { if (o.lv) { drawTemaCsepp(C.c, 0, 0, 17); return; } drawTemaCsepp(LAB_CSEPP[C.of[0]], -22, 0, 8); bizText('+', -11, 4, 13, 20, '#3a2c20'); drawTemaCsepp(LAB_CSEPP[C.of[1]], 0, 0, 8); bizText('=', 11, 4, 13, 20, '#3a2c20'); drawTemaCsepp(C.c, 23, 0, 9); }, L: [[C.say, n > 3], ['HABZÓ LÖTTYÖT KÉREK!', n > 4]] }; },
  },
  csillagda: {                                           // számok növekvő sorrendben: egyesével, kettesével, ötösével, tízesével (a szülői „meddig számol” határig)
    order(o, T) {
      const kep = T.turn(CSILLAG_KEPEK), L = [[1, 4]]; if (o.lv && learn.max >= 20) L.push([2, 4]); if (o.lv && learn.max >= 100) L.push([5, 10], [10, 4]); const [d, m] = L[o.lv ? T.int(0, L.length - 1) : 0], a = T.int(0, m), szam = Array.from({ length: 6 }, (_, i) => (a + i + 1) * d), opts = T.mix(szam).map((v) => 'N' + v);
      return { kep, szam, lep: [T.one('ÁLLÍTSD BE A TÁVCSÖVET!', ['P_TAVCSO']), ...szam.map((v, i) => temaThink(T.one(i ? 'MELYIK SZÁM JÖN?' : 'MELYIK A LEGKISEBB SZÁM?', opts, 'N' + v))), temaThink(T.one('MIT RAJZOLNAK A CSILLAGOK?', CSILLAG_KEPEK, kep))] };
    },
    product(s) {
      const o = s.o, n = Math.max(0, Math.min(6, s.got.length - 1)), K = CSILLAG_KEP[o.kep], at = ([x, y]) => [x - 50, y - 80]; ctx.scale(0.86, 0.86); szR(-58, -94, 116, 92, '#8a94a8'); szR(-55, -91, 110, 86, '#1c2450'); if (!s.got.length) { bizEmoji('🔭', 0, -48, 46); return; }
      for (let i = 0; i < 14; i++) bizEl((i * 37) % 104 - 52, -88 + (i * 23) % 80, 0.8, 0.8, '#8a96d0'); const P = [...K.at, ...(K.plus ? [K.plus] : [])].map(at); if (n > 1) szL('#ffe58a', 2, ...P.slice(0, n)); if (n === 6) for (const [a, b] of K.more) szL('#ffe58a', 2, P[a], P[b]);
      P.forEach(([x, y], i) => { if (i < n || i > 5) { if (i < 6 || n === 6) szStar(x, y, 6, '#ffd23a'); } else szStar(x, y, 5, '#ffffff'); }); if (n < 6) P.slice(0, 6).forEach(([x, y], i) => { const two = o.kep === 'P_CSNYIL' && i === 5; bizText(String(o.szam[i]), x + (two || y < -70 ? 0 : x > 30 ? -9 : 9), y + (two ? 15 : y < -70 ? -6 : -4), 11, 20, i < n ? '#ffe58a' : '#ffffff'); });
    },
    wish: (o, s) => ({ pic: () => { szR(-26, -20, 52, 40, '#1c2450'); for (const [x, y] of [[-16, -8], [-4, 8], [8, -10], [18, 6]]) szStar(x, y, 5, '#ffd23a'); }, L: [['MIT RAJZOLNAK'], ['A CSILLAGOK?', s.got.length > 7]] }),
  },
  cirkusz: {                                             // annyi jegy, ahányan jöttek; aztán a műsor a kért sorrendben
    order(o, T) {
      const jegy = T.int(1 + o.lv, 3 + o.lv), musor = T.mix(CIRK_MUSOR).slice(0, o.lv ? 4 : 3), A = ['KI LÉPJEN FEL ELŐSZÖR?', 'KI JÖN UTÁNA?', 'ÉS UTÁNA?', 'KI ZÁRJA A MŰSORT?'];
      return { jegy, musor, db: jegy, lep: [temaNum(T, 'HÁNY JEGY KELL? SZÁMOLD MEG ŐKET!', jegy), ...musor.map((k, i) => T.one(A[i], CIRK_MUSOR, k)), T.one('ÉS A VÉGÉN…', ['P_KONFETTI'])] };
    },
    product(s, has) {
      const o = s.o, n = s.got.length; if (!n) { for (const d of [-1, 0, 1]) { ctx.save(); ctx.translate(d * 20, -34); ctx.rotate(d * 0.25); szR(-13, -24, 26, 46, '#a8342a'); szR(-11, -22, 22, 42, '#ffe9a8'); szStar(0, 0, 8, '#d6453a'); ctx.restore(); } return; }
      szP('#d6453a', [0, -96], [52, -62], [-52, -62]); szP('#fff4e0', [0, -96], [26, -62], [9, -62]); szP('#fff4e0', [0, -96], [-9, -62], [-26, -62]); szR(-46, -62, 92, 54, '#8a2a3a'); for (const d of [-1, 1]) szR(d > 0 ? 36 : -46, -62, 10, 54, '#d6453a'); bizEl(0, -6, 48, 8, '#e8c070');
      const L = o.musor.slice(0, n - 1), last = L[L.length - 1]; if (last) bizEmoji(TEMA_EMOJI[last], 0, -30 - Math.abs(Math.sin(time * 4)) * 5, 42); else bizText('?', 0, -22, 34, 40, '#ffe9a8'); if (has('P_KONFETTI')) for (let i = 0; i < 24; i++) { const v = (time * 0.5 + i * 0.173) % 1; szR((i * 29) % 100 - 50, -96 + v * 92, 4, 4, SZ_BULB[i % 5]); }
    },
    wish(o, s) {
      const n = s.got.length; if (!n) return { pic: () => { const g = Math.min(15, 56 / o.jegy); for (let i = 0; i < o.jegy; i++) bizEmoji(['👩', '👧', '👦', '👨', '👵'][i % 5], (i - (o.jegy - 1) / 2) * g, 0, g); }, L: [['ENNYIEN JÖTTÜNK!']] };
      return { pic: () => { const g = 58 / o.musor.length; o.musor.forEach((k, i) => { const x = (i - (o.musor.length - 1) / 2) * g; bizEmoji(TEMA_EMOJI[k], x, -5, g * 0.8); bizText(i < n - 1 ? '✔' : `${i + 1}.`, x, 16, 9, g, i < n - 1 ? '#1f8a3a' : '#3a2c20'); }); }, L: [['EBBEN A SORRENDBEN!', n > o.musor.length]] };
    },
  },
  szabadulo: {                                           // zárak: minden megoldott rejtvény kinyit egyet; a rejtvény a buborékban van (fel: [fajta, …])
    order(o, T) {
      const big = o.lv > 1 && learn.max >= 20, d = o.lv ? T.int(1, 2) : 1, a = T.int(0, d > 1 ? 1 : 4) * d, sor = [1, 2, 3].map((i) => a + i * d), jo = a + 4 * d, x = T.int(1, big ? 9 : 5), y = T.int(1, big ? 9 : 5), db = T.int(3, [5, 8, 10][o.lv]);
      const ki = T.int(0, SZAB_CSOPORT.length - 1), be = (ki + T.int(1, SZAB_CSOPORT.length - 1)) % SZAB_CSOPORT.length, mas = T.mix(SZAB_CSOPORT[be])[0];
      const fel = [['sor', sor], ['db', db], ...(o.lv ? [['ossz', x, y]] : []), ['mas', SZAB_CSOPORT[ki]]], lep = [temaNum(T, '1. ZÁR: MELYIK SZÁM JÖN?', jo), temaNum(T, '2. ZÁR: HÁNY CSILLAG VAN?', db), ...(o.lv ? [temaNum(T, '3. ZÁR: MENNYI AZ EREDMÉNY?', x + y)] : []), temaThink(T.one(`${o.lv ? 4 : 3}. ZÁR: MELYIK NEM ILLIK A TÖBBIHEZ?`, T.mix([...SZAB_CSOPORT[ki], mas]), mas))];
      return { fel, mas, lep: [...lep, T.one('NYISD KI AZ AJTÓT!', ['P_KULCS'])] };
    },
    product(s, has) {
      const o = s.o, n = o.fel.length, open = has('P_KULCS'); szR(-34, -96, 68, 96, '#5a3a24'); szR(-29, -91, 58, 91, open ? '#fff2b0' : '#a8713c'); if (open) { szP('#8a5a30', [-29, -91], [-46, -82], [-46, 4], [-29, 0]); for (let i = 0; i < 3; i++) szStar(-4 + (i % 2) * 14, -70 + i * 24, 8, '#ffb52e'); return; }
      for (const y of [-86, -44]) szR(-23, y, 46, 36, '#8f5d30'); for (let i = 0; i < n; i++) { const y = -80 + i * 74 / n, ok = i < s.got.length; ctx.strokeStyle = ok ? '#7fb88a' : '#d8dee6'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(ok ? 5 : 0, y, 5, Math.PI, 0); ctx.stroke(); szR(-8, y, 16, 12, ok ? '#3fa85a' : '#e0b43a'); bizText(ok ? '✔' : String(i + 1), 0, y + 10, 10, 14); }
    },
    wish(o, s) {
      const q = o.fel[s.got.length], dark = '#3a2c20'; if (!q) return { pic: () => bizEmoji('🗝️', 0, 0, 32), L: [['MINDEN ZÁR NYITVA!', true]] };
      if (q[0] === 'sor') return { pic: () => [...q[1], '?'].forEach((v, i) => { const x = (i - 1.5) * 15; szR(x - 6.6, -9, 13.2, 18, i > 2 ? '#ffe9a8' : '#e6eef6'); bizText(String(v), x, 5, 13, 13, dark); }), L: [['MI JÖN A SORBAN?']] };
      if (q[0] === 'db') return { pic: () => { for (let i = 0; i < q[1]; i++) szStar((i % 5 - (Math.min(5, q[1]) - 1) / 2) * 11, q[1] > 5 ? (i < 5 ? -8 : 8) : 0, 5.4, '#f0a820'); }, L: [['SZÁMOLD MEG!']] };
      if (q[0] === 'ossz') return { pic: () => bizText(`${q[1]} + ${q[2]} = ?`, 0, 6, 17, 58, dark), L: [['ADD ÖSSZE!']] };
      return { pic: () => bizEmoji('🤔', 0, 0, 34), L: [['HÁROM ÖSSZETARTOZIK,'], ['EGY NEM!']] };
    },
  },
});
function temaOrder(o, T) { return { ...o, tema: o.id, db: 1, ...TEMA[o.id].order(o, T) }; }

// ---- rajz: a darabok 40 × 40-es képben, középen a 0,0 ----
const temaAsk = () => bizText('?', 0, -24, 40, 200, '#a08a6a');
function drawTemaMinta(k, w) {                           // minta egy ruhán / edényen: w a fél szélesség, amin belül marad
  if (k === 'P_MCSIK') for (const y of [-3, 2, 7]) szL('#ffffff', 1.8, [-w, y], [w, y]); else if (k) for (const [x, y] of [[-0.7, -3], [0.7, -3], [0, 2], [-0.7, 7], [0.7, 7]]) { if (k === 'P_MPOTTY') bizEl(x * w, y, 1.8, 1.8, '#ffffff'); else { for (const d of [-1, 1]) bizEl(x * w + d * 1.1, y - 0.8, 1.4, 1.4, '#ffffff'); szP('#ffffff', [x * w - 2.3, y - 0.3], [x * w + 2.3, y - 0.3], [x * w, y + 2.8]); } }
}
function drawTemaRuha(k, c, minta) {
  if (k === 'P_TRUHA') { const e = shade(c, 0.32), P = [[-6, -16], [6, -16], [10, -9], [6, -5], [14, 15], [-14, 15], [-6, -5], [-10, -9]]; szP(e, ...P.map(([x, y]) => [x * 1.1, y * 1.07])); szP(c, ...P); szR(-6, -6, 12, 2.2, e); bizEl(0, -16, 3.6, 2.4, e); } else drawSzolgRuha(k, c);
  ctx.save(); ctx.translate(0, k === 'P_RPOLO' ? 1 : 4); drawTemaMinta(minta, 5.6); ctx.restore();
}
function drawTemaGyongy(k, x, y, r) { const c = GYONGY[k]; bizEl(x, y, r, r, shade(c, 0.25)); bizEl(x, y, r * 0.88, r * 0.88, c); bizEl(x - r * 0.3, y - r * 0.35, r * 0.28, r * 0.28, 'rgba(255,255,255,0.75)'); }
function drawTemaLanc(mi, L, r, shut, n = L.length) {    // gyöngysor egy íven, balról jobbra, mint a buborékban: a nyaklánc U alakú, a karkötő kör; n: ennyi hely van rajta
  const ring = mi === 'P_KARLANC', from = ring ? 0.75 : 0.02, to = ring ? 2.25 : 0.98, at = (f) => { const a = (ring ? -1 : 1) * Math.PI * (from + (to - from) * f) + (ring ? Math.PI : 0); return [-Math.cos(a) * r, Math.sin(a) * r * (ring ? 0.8 : 1.05) - (ring ? 0 : r * 0.35)]; }; ctx.strokeStyle = '#b8902a'; ctx.lineWidth = r * 0.05;
  ctx.beginPath(); for (let i = 0; i <= 24; i++) { const [x, y] = at(i / 24); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); } if (shut && ring) ctx.closePath(); ctx.stroke(); L.forEach((k, i) => drawTemaGyongy(k, ...at((i + 0.5) / n), r * Math.min(0.2, 1.5 / n))); if (shut) for (const f of [0, 1]) bizEl(...at(f), r * 0.1, r * 0.1, '#ffe08a');
}
function drawTemaJegy(k, x, y, r) { const c = HANG_JEGY[k]; szL(c, r * 0.3, [x + r * 0.85, y], [x + r * 0.85, y - r * 2.1]); bizEl(x, y, r, r * 0.8, c, -0.3); }
function drawTemaEdeny(k, c, minta) {
  const e = shade(c, 0.28); if (k === 'P_VAZA') { szP(e, [-7, -19], [7, -19], [5, -10], [12, 3], [8, 18], [-8, 18], [-12, 3], [-5, -10]); szP(c, [-5.6, -18], [5.6, -18], [3.6, -10], [10.6, 3], [7, 16.6], [-7, 16.6], [-10.6, 3], [-3.6, -10]); bizEl(0, -18, 6.6, 2, e); }
  else if (k === 'P_BOGRE') { ctx.strokeStyle = e; ctx.lineWidth = 3.4; ctx.beginPath(); ctx.arc(12, 2, 6.5, -1.5, 1.5); ctx.stroke(); szR(-13, -13, 26, 30, e); szR(-11.6, -12, 23.2, 27.6, c); bizEl(0, -12.5, 13, 3, e); } else { szP(e, [-19, -6], [19, -6], [10, 15], [-10, 15]); szP(c, [-17, -5], [17, -5], [9, 13.6], [-9, 13.6]); bizEl(0, -6, 19, 4, e); bizEl(0, -6, 16, 2.6, shade(c, 0.1)); }
  ctx.save(); ctx.translate(0, k === 'P_TAL' ? 2.6 : 1.5); drawTemaMinta(minta, 7); ctx.restore();
}
function drawTemaCsepp(c, x, y, r) { for (const [q, col] of [[1, shade(c, 0.25)], [0.88, c]]) { bizEl(x, y + r * 0.25, r * 0.8 * q, r * 0.8 * q, col); szP(col, [x - r * 0.7 * q, y], [x, y - r * 1.15 * q], [x + r * 0.7 * q, y]); } bizEl(x - r * 0.3, y + r * 0.3, r * 0.14, r * 0.24, 'rgba(255,255,255,0.7)'); }
function drawTemaThing(k) {                              // a gombok képe (a drawPiacThing hívja)
  if (hasOwn(TEMA_EMOJI, k)) bizEmoji(TEMA_EMOJI[k], 0, 1, 31); else if (k === 'P_TRUHA') drawTemaRuha(k, '#b8a8d8', ''); else if (hasOwn(TERV_SZIN, k)) { const c = TERV_SZIN[k]; for (const [x, y, r] of [[0, 0, 12], [-10, -6, 6], [9, -9, 7], [11, 7, 6], [-8, 10, 7]]) bizEl(x, y, r, r, c); bizEl(-4, -5, 3, 2, 'rgba(255,255,255,0.6)'); }
  else if (TERV_MINTA.includes(k)) { szR(-16, -16, 32, 32, '#9a7fc8'); ctx.save(); ctx.scale(1.7, 1.7); ctx.translate(0, -2); drawTemaMinta(k, 6); ctx.restore(); } else if (k === 'P_NYAKLANC' || k === 'P_KARLANC') drawTemaLanc(k, [0, 1, 2, 0, 1, 2, 0].map((i) => GYONGYOK[i]), 15, true); else if (hasOwn(GYONGY, k)) drawTemaGyongy(k, 0, 0, 14);
  else if (hasOwn(HANG_JEGY, k)) drawTemaJegy(k, -4, 10, 8.5); else if (FAZ_FORMA.includes(k)) drawTemaEdeny(k, '#d98a5a', ''); else if (hasOwn(LAB_CSEPP, k)) drawTemaCsepp(LAB_CSEPP[k], 0, 1, 15);
  else if (hasOwn(CSILLAG_KEP, k)) { const K = CSILLAG_KEP[k], P = [...K.at, ...(K.plus ? [K.plus] : [])].map(([x, y]) => [(x - 50) * 0.34, (y - 36) * 0.34]); szR(-19, -16, 38, 32, '#1c2450'); szL('#ffe58a', 1.6, ...P.slice(0, 6)); for (const [a, b] of K.more) szL('#ffe58a', 1.6, P[a], P[b]); for (const [x, y] of P) szStar(x, y, 3.4, '#ffd23a'); }
  else if (k === 'P_BELYEG') { szR(-13, -16, 26, 32, '#c8ccd4'); for (let i = 0; i < 5; i++) for (const d of [-1, 1]) bizEl(d * 13, -13 + i * 6.5, 1.7, 1.7, '#fffaf0'); szR(-10, -13, 20, 26, '#8fd0f0'); bizEmoji('🐱', 0, 0, 17); } else if (k === 'P_AGYAG') { bizEl(0, 6, 17, 11, '#8a4a2c'); bizEl(-1, 3, 15, 10, '#c07a50'); bizEl(-5, 0, 5, 3, '#d99a72'); }
}
function drawTemaProduct(s, x, y, u) { ctx.save(); ctx.translate(x, y); ctx.scale(u, u); TEMA[s.o.tema].product(s, (k) => s.got.includes(k)); ctx.restore(); }
function drawTemaWish(s, B, dark) {                      // a buborék: nagy kép és rövid sorok; ami megvan, ✔-t kap
  const { pic, L } = TEMA[s.o.tema].wish(s.o, s), big = Math.max(13, Math.min(22, B.h * 0.13)), ph = B.h - L.length * (big + 4) - 14, z = Math.min(ph / 46, (B.w - 16) / 62); ctx.save(); ctx.translate(B.x + B.w / 2, B.y + 6 + ph / 2); ctx.scale(z, z); pic(); ctx.restore();
  L.forEach(([t, ok], i) => { const y = B.y + B.h - 9 - (L.length - 1 - i) * (big + 4); bizText(t, B.x + B.w / 2, y, big, B.w - (ok === undefined ? 14 : 44), dark); if (ok) bizText('✔', B.x + B.w - 13, y, Math.round(big * 0.9), 26, '#1f8a3a'); });
}
