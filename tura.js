'use strict';
// Kliens-modul (a game.js ELŐTT töltődik, a temak2.js UTÁN): betöltéskor a TEMA, a TEMA_EMOJI és a PIAC_THING tábláit bővíti; a többi modul neveit csak a függvények használják, futás közben.
// ===== KEMPING ÉS TÚRA (ADR-0076): a TÚRABOLT (BIZ8) és a játékos saját felszerelése =====
// A boltban háromféle vevő jön (o.tura): 'csomag' (mire lesz szükség, hány kiló, melyik zsákba fér), 'csoport' (hány embernek mennyi), 'sator' (építés sorrendben).
// A saját felszerelés: turaOwn (cica.tura + buildProgress().tura = azonosítók listája). Új tárgy: TURA_GEAR sor + turaIcon.
Object.assign(PIAC_THING, {
  P_KE_LAMPA: ['LÁMPA', 'katt'], P_KE_ESO: ['ESŐKABÁT', 'suhan'], P_KE_ZSAK: ['HÁLÓZSÁK', 'huppan', ['HÁLÓ-', 'ZSÁK']], P_KE_BAKANCS: ['BAKANCS', 'kopp'], P_KE_KULACS: ['KULACS', 'kortyol'], P_KE_IRANY: ['IRÁNYTŰ', 'csillan'],
  P_KE_KIS: ['3 KG', 'gumi'], P_KE_KOZEP: ['5 KG', 'gumi'], P_KE_NAGY: ['10 KG', 'gumi'], P_KE_PAKOL: ['BEPAKOLÁS', 'gumi', ['BEPA-', 'KOLÁS']],
  P_KE_RUD: ['RUDAK', 'kopp'], P_KE_PONYVA: ['PONYVA', 'suhan'], P_KE_COVEK: ['CÖVEKEK', 'kopp'], P_KE_BUJJ: ['BEBÚJOK', 'kacag'],
});
Object.assign(TEMA_EMOJI, { P_KE_LAMPA: '🔦', P_KE_ESO: '🧥', P_KE_ZSAK: '🛌', P_KE_BAKANCS: '🥾', P_KE_IRANY: '🧭', P_KE_PAKOL: '🎒', P_KE_BUJJ: '😴' });
const TURA_KELL = Object.freeze({                        // tárgy → { jel: mi vár rá az úton, ask, kg }; minden kérdésre pontosan egy tárgy jó
  P_KE_LAMPA: { jel: '🌙', ask: 'SÖTÉT LESZ! MI VILÁGÍT?', kg: 1 }, P_KE_ESO: { jel: '🌧️', ask: 'ESNI FOG! MIT VEGYEN FEL?', kg: 1 }, P_KE_ZSAK: { jel: '💤', ask: 'OTT IS ALSZIK! MIBEN?', kg: 3 },
  P_KE_BAKANCS: { jel: '⛰️', ask: 'KÖVES AZ ÚT! MI LEGYEN A LÁBÁN?', kg: 2 }, P_KE_KULACS: { jel: '💧', ask: 'SZOMJAS LESZ! MIBEN VIGYEN VIZET?', kg: 2 }, P_KE_IRANY: { jel: '🗺️', ask: 'MERRE VAN ÉSZAK? MI MUTATJA MEG?', kg: 1 },
});
const TURA_MI = Object.keys(TURA_KELL), TURA_KIND = ['csomag', 'csoport', 'sator'], TURA_ZSAK = Object.freeze({ P_KE_KIS: 3, P_KE_KOZEP: 5, P_KE_NAGY: 10 }), TURA_ZSAKOK = Object.keys(TURA_ZSAK), TURA_EPIT = ['P_KE_RUD', 'P_KE_PONYVA', 'P_KE_COVEK'], TURA_HANYAN = { 2: 'KETTEN', 3: 'HÁRMAN', 4: 'NÉGYEN', 5: 'ÖTEN' };
Object.assign(TEMA, {
  turabolt: {
    order(o, T) {
      const tura = T.turn(TURA_KIND);
      if (tura === 'csomag') { const sor = T.mix(TURA_MI).slice(0, 2 + o.lv), kg = sor.reduce((a, k) => a + TURA_KELL[k].kg, 0), zsak = TURA_ZSAKOK.find((k) => TURA_ZSAK[k] >= kg); return { tura, sor, kg, zsak, lep: [...sor.map((k) => T.one(TURA_KELL[k].ask, TURA_MI, k)), temaNum(T, 'HÁNY KILÓ ÖSSZESEN?', kg), temaThink(T.one('MELYIK A LEGKISEBB ZSÁK, AMI ELBÍRJA?', TURA_ZSAKOK, zsak))] }; }
      if (tura === 'csoport') { const k = T.int(...[[2, 3], [2, 4], [3, 5]][o.lv]), p = o.lv > 1 && learn.max >= 20 ? T.int(2, 3) : 2; return { tura, k, p, lep: [temaNum(T, 'HÁNY HÁLÓZSÁK KELL NEKIK?', k), temaNum(T, 'HÁNY SZENDVICS KELL ÖSSZESEN?', k * p), T.one('PAKOLD BE NEKIK!', ['P_KE_PAKOL'])] }; }
      const szin = T.mix(TERV_SZINEK)[0]; return { tura, szin, lep: [temaThink(T.one('ELŐSZÖR MI TARTJA A SÁTRAT?', TURA_EPIT, 'P_KE_RUD')), temaThink(T.one('MI KERÜL A RUDAKRA?', TURA_EPIT, 'P_KE_PONYVA')), T.one('MILYEN SZÍNŰT KÉR?', TERV_SZINEK, szin), temaThink(T.one('MI RÖGZÍTI A FÖLDHÖZ?', TURA_EPIT, 'P_KE_COVEK')), T.one('PRÓBÁLD KI!', ['P_KE_BUJJ'])] };
    },
    product(s, has) {
      const o = s.o, n = s.got.length;
      if (o.tura === 'csomag') {
        if (!n) { temaAsk(); return; } const zsak = has(o.zsak); if (zsak) { drawTuraZsak(0, 0, 1.5, `${TURA_ZSAK[o.zsak]} KG`); temaSor(o.sor, 96, (k, x) => turaThing(k, x, -84, 20)); return; }
        temaSor(o.sor.slice(0, n), 104, (k, x, g) => { turaThing(k, x, -48, Math.min(28, g * 0.9)); szR(x - 12, -26, 24, 19, '#fffaf0'); bizText(`${TURA_KELL[k].kg} KG`, x, -12.5, 11, 21, '#3a2c20'); }); return;
      }
      if (o.tura === 'csoport') {
        if (has('P_KE_PAKOL')) { temaSor(Array(o.k).fill(0), 104, (_, x) => drawTuraZsak(x, 0, Math.min(0.9, 2.2 / o.k), '')); return; } if (!n) { temaAsk(); return; }
        temaSor(Array(o.k).fill(0), 104, (_, x, g) => { bizEmoji('🛌', x, -14, g * 0.8); if (n > 1) for (let i = 0; i < o.p; i++) bizEmoji('🥪', x, -36 - i * 18, 16); }); return;
      }
      drawTuraSator(has('P_KE_RUD'), has('P_KE_PONYVA') ? (has(o.szin) ? TERV_SZIN[o.szin] : '#d8d0c4') : '', has('P_KE_COVEK')); if (has('P_KE_BUJJ')) bizEmoji('😊', 0, -16 + Math.sin(time * 3), 22);
    },
    wish(o, s) {
      const n = s.got.length;
      if (o.tura === 'csomag') return { pic: () => temaSor(o.sor, 60, (k, x, g, i) => { if (i < n) bizEl(x, 0, g * 0.48, g * 0.56, '#bff0c4'); bizEmoji(TURA_KELL[k].jel, x, 0, g * 0.82); }), L: [['TÚRÁRA MEGYEK!'], ['MIT VIGYEK MAGAMMAL?', n >= o.sor.length]] };
      if (o.tura === 'csoport') return { pic: () => temaSor(Array(o.k).fill(0), 62, (_, x) => { bizEmoji('🧒', x, -16, 12); for (let i = 0; i < o.p; i++) bizEmoji('🥪', x, -3 + i * 8.4, 8.4); }), L: [[`${TURA_HANYAN[o.k]} MEGYÜNK TÚRÁZNI,`, n > 0], [`MINDENKI ${o.p} SZENDVICSET KÉR.`, n > 1]] };
      return { pic: () => { ctx.translate(0, 20); ctx.scale(0.5, 0.5); drawTuraSator(true, TERV_SZIN[o.szin], true); }, L: [['ILYEN SÁTRAT KÉREK,', n > 1], [`A SZÍNE: ${PIAC_THING[o.szin][0]}.`, n > 2]] };
    },
  },
});

// ---- a játékos saját felszerelése ----
const TURA_KEY = 'cica.tura', TURA_GEAR = Object.freeze([
  { id: 'kulacs', label: 'KULACS', price: 100, help: 'LEGYEN NÁLAD VÍZ' }, { id: 'lampa', label: 'LÁMPA', price: 150, help: 'VILÁGÍT A SÖTÉTBEN' }, { id: 'iranytu', label: 'IRÁNYTŰ', price: 200, help: 'MEGMUTATJA, MERRE VAN ÉSZAK' },
  { id: 'tavcso', label: 'TÁVCSŐ', price: 300, help: 'MESSZIRE LÁTSZ VELE' }, { id: 'halozsak', label: 'HÁLÓZSÁK', price: 300, help: 'EBBEN ALSZOL A TÁBORBAN' }, { id: 'sator', label: 'SÁTOR', price: 600, help: 'EBBEN LAKSZ A TÁBORBAN' },
]);
let turaOwn = [];                                        // a megvett tárgyak azonosítói, a TURA_GEAR sorrendjében
const turaHas = (id) => turaOwn.includes(id), cleanTura = (o) => (Array.isArray(o) ? TURA_GEAR.map((g) => g.id).filter((id) => o.includes(id)) : []);
const packTura = () => turaOwn.slice(), applyTura = (o) => { turaOwn = cleanTura(o); };
function turaBuy(id) {
  const g = TURA_GEAR.find((q) => q.id === id); if (!g) return { ok: false, msg: '' }; if (turaHas(id)) return { ok: false, msg: 'EZ MÁR A TIÉD!' };
  if (!(player.money >= g.price)) return { ok: false, msg: `GYŰJTS MÉG ${g.price - player.money} Ft-OT` };
  player.money -= g.price; turaOwn = cleanTura([...turaOwn, id]); saveEconomy(); return { ok: true, msg: turaOwn.length === TURA_GEAR.length ? 'MINDENED MEGVAN A TÚRÁHOZ!' : `A TIÉD: ${g.label}!` };
}
function turaRows(page) {
  if (page === 'cucc') return [`FELSZERELÉSEM: ${turaOwn.length} / ${TURA_GEAR.length}`, [...TURA_GEAR.map((g) => (turaHas(g.id) ? { id: g.id, label: `✓ ${g.label}` } : { id: g.id, label: g.label, price: g.price })), { id: '<', label: 'VISSZA' }]];
  return ['TÚRABOLT', [{ id: 'pult', label: 'A PULT MÖGÉ' }, { id: 'cucc', label: 'A FELSZERELÉSEM' }, { id: '', label: 'BEZÁR' }]];
}
function openTura(page = 'fo') { const [title, rows] = turaRows(page); openList('tura', title, rows); Object.assign(player.list, { page, wide: true, sel: page === 'fo' ? 0 : rows.length - 1 }); bankAt = [clockNow(), wallNow()]; }   // a dupla koppintás ellen, mint a bankban (bankSoon)
function turaConfirm(row) {
  if (bankSoon()) return; if (row.id === '<') { openTura(); return; }
  if (player.list.page === 'fo') { if (row.id === 'pult') { closeList(); enterBiz('turabolt'); } else openTura('cucc'); return; }
  const r = turaBuy(row.id); soundPlay(r.ok ? 'vasarlas' : turaHas(row.id) ? 'jo' : 'hibas'); showMsg(r.msg); openTura('cucc');
}
function turaHelp(row) { const g = TURA_GEAR.find((q) => q.id === row.id); return g ? (turaHas(g.id) ? ['🎒', g.help] : player.money < g.price ? ['💰', `GYŰJTS MÉG ${g.price - player.money} Ft-OT`] : ['🛒', `MEGVESZED: ${g.help}`]) : { pult: ['⛺', 'BEÁLLSZ A PULT MÖGÉ'], '<': ['↩️', 'VISSZALÉPSZ'] }[row.id] || ['🎒', 'FELSZERELÉST VESZEL MAGADNAK']; }
const turaBag = () => (turaOwn.length ? [{ k: 'tura', icon: '⛺', title: `TÚRAFELSZERELÉS: ${turaOwn.length} / ${TURA_GEAR.length}`, use: 'EZEK MINDIG MEGMARADNAK', empty: '', things: TURA_GEAR.filter((g) => turaHas(g.id)).map((g) => ({ id: g.id, n: 1, label: g.label, price: 0, draw: turaIcon })) }] : []);

// ---- rajz ----
function turaThing(k, x, y, s) { if (k === 'P_KE_KULACS') drawPiacThing('P_KULACS', x, y, s * 1.1); else temaE(k, x, y, s); }
function turaIcon(id, cx, cy, s) {                       // a saját tárgyak képe (lista, TÁSKÁM)
  if (id === '<') { drawBankIcon('<', cx, cy, s); return; } if (id === 'sator') { ctx.save(); ctx.translate(cx, cy + s * 0.34); ctx.scale(s / 104, s / 104); drawTuraSator(true, '#f0903a', true); ctx.restore(); } else if (id === 'kulacs') turaThing('P_KE_KULACS', cx, cy, s * 0.9); else bizEmoji({ pult: '🧑‍💼', cucc: '🎒', lampa: '🔦', iranytu: '🧭', tavcso: '🔭', halozsak: '🛌' }[id] || '⛺', cx, cy, s * 0.8);
  ctx.textBaseline = 'middle';
}
function drawTuraZsak(x, y, u, txt) {                    // hátizsák, alja az x,y-nál (~40 magas)
  ctx.save(); ctx.translate(x, y); ctx.scale(u, u); szL('#7a3f1c', 3, [-6, -36], [-6, -42], [6, -42], [6, -36]); bizEl(0, -30, 16, 9, '#c8602a'); szR(-16, -30, 32, 30, '#d9743a'); szR(-20, -18, 5, 15, '#b8541f'); szR(15, -18, 5, 15, '#b8541f'); szR(-16, -25, 32, 3, '#a84a1a'); szR(-11, -17, 22, 13, txt ? '#fffaf0' : '#c8602a'); if (txt) bizText(txt, 0, txt.length > 2 ? -7.5 : -4.5, txt.length > 2 ? 8 : 15, 19, '#3a2c20'); ctx.restore();
}
function drawTuraSator(rud, szin, covek) {               // sátor, alja: 0, ~±48 széles, ~66 magas
  if (!rud && !szin) { temaAsk(); return; } szR(-50, -3, 100, 3, '#7fb85a'); if (szin) { szP(szin, [0, -62], [40, -3], [-40, -3]); szP(shade(szin, 0.25), [0, -62], [13, -3], [-13, -3]); szP('#3a3028', [0, -44], [8, -3], [-8, -3]); }
  if (rud) { szL('#8a5a34', 3, [-41, -2], [2, -66]); szL('#8a5a34', 3, [41, -2], [-2, -66]); } if (covek) for (const d of [-1, 1]) { szL('#f5e6b8', 1.4, [d * 20, -33], [d * 50, -4]); szL('#5a6470', 3, [d * 48, -9], [d * 51, 1]); }
}
function drawTuraThing(k) {                              // a rajzolt gombok (a többi emoji, lásd TEMA_EMOJI); a drawPiacThing hívja
  if (k === 'P_KE_KULACS') drawPiacThing('P_KULACS', 0, 0, 40); else if (hasOwn(TURA_ZSAK, k)) drawTuraZsak(0, 18, { P_KE_KIS: 0.66, P_KE_KOZEP: 0.78, P_KE_NAGY: 0.9 }[k], String(TURA_ZSAK[k]));
  else if (k === 'P_KE_RUD') { szL('#8a5a34', 4, [-15, 15], [3, -17]); szL('#8a5a34', 4, [15, 15], [-3, -17]); } else if (k === 'P_KE_PONYVA') { szP('#f0903a', [-10, -13], [10, -13], [18, 13], [-18, 13]); szP('#c8702a', [-1.5, -13], [1.5, -13], [3, 13], [-3, 13]); for (const [x, y] of [[-8, -10], [8, -10], [-14, 10], [14, 10]]) bizEl(x, y, 1.8, 1.8, '#fffaf0'); } else if (k === 'P_KE_COVEK') for (const d of [-9, 0, 9]) { szL('#5a6470', 3.4, [d, -12], [d, 14]); szL('#5a6470', 3.4, [d, -12], [d + 5, -12]); }
}
