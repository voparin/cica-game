'use strict';
// Kliens-modul (a game.js ELŐTT töltődik, közös globális tér): betöltéskor csak definiál; a többi modul neveit csak a függvények használják, futás közben.
// ===== A második boltsor üzletei (ADR-0071): halbolt, fenyőfabolt, karácsonybolt, csokibolt, bútorbolt, játékbolt, iskolaszerbolt =====
// Mind táblából megy: a rendelés `lep` mezője lépések sora, a menetet a tiszta piacStage adja:
//   { ask, opts, ok }  – egy választás (ok: az elfogadott gombok), { ask, opts, need } – a kért darabok, bármilyen sorrendben.
// o.db = hány egységet fizet a vevő (egység: bizPay). Új bolt: BIZ2 sor (shops.js) + piacOrder ág + a termék rajza (drawPiacProduct) + a buborék (drawPiacWish, ha nincs o.need).
// Új gomb: PIAC_THING sor ([SZÓ, hang, két sorba törve?]) + drawPiacThing ág. A gombok P_ előtagúak.
const PIAC_THING = {                                       // a temak2.js betöltéskor bővíti

  P_PONTY: ['PONTY', 'locs'], P_LAZAC: ['LAZAC', 'locs'], P_PISZTRANG: ['PISZTRÁNG', 'locs', ['PISZT-', 'RÁNG']], P_RAK: ['RÁK', 'csattan'], P_LANGUSZTA: ['LANGUSZTA', 'csattan', ['LANGUSZ-', 'TA']], P_JEG: ['JÉG', 'jeg'], P_PAPIR: ['PAPÍR', 'lapoz'],
  P_TAG: ['TÁG', 'suhan'], P_VEKONY: ['VÉKONY', 'suhan'], P_MAGAS: ['MAGAS', 'suhan'], P_ALACSONY: ['ALACSONY', 'suhan', ['ALA-', 'CSONY']], P_TPIROS: ['PIROS TALP', 'kopp'], P_TZOLD: ['ZÖLD TALP', 'kopp'], P_TKEK: ['KÉK TALP', 'kopp'], P_HALO: ['HÁLÓ', 'gumi'],
  P_DISZ: ['DÍSZ', 'csillan'], P_GYERTYA: ['GYERTYA', 'gyufa'], P_GIRLAND: ['GIRLAND', 'csengettyu'], P_MEZES: ['MÉZESKALÁCS', 'ropog', ['MÉZES-', 'KALÁCS']], P_KOSZORU: ['KOSZORÚ', 'suhan'], P_DOBOZ: ['DOBOZ', 'polc'],
  P_TEJ: ['TEJCSOKI', 'krem'], P_ET: ['ÉTCSOKI', 'krem'], P_FEHER: ['FEHÉR CSOKI', 'krem'], P_SZIV: ['SZÍV', 'puff'], P_CSILLAG: ['CSILLAG', 'puff'], P_MACI: ['MACI', 'puff'], P_EPER: ['EPER', 'szoras'], P_MOGYORO: ['MOGYORÓ', 'szoras'], P_CUKOR: ['CUKORKA', 'szoras'],
  P_SZEK: ['SZÉK', 'polc'], P_ASZTAL: ['ASZTAL', 'polc'], P_AGY: ['ÁGY', 'polc'], P_SZEKRENY: ['SZEKRÉNY', 'polc'], P_BFEHER: ['FEHÉR', 'ecset'], P_BFA: ['BARNA', 'ecset'], P_BROZSA: ['RÓZSASZÍN', 'ecset', ['RÓZSA-', 'SZÍN']], P_CSAVAR: ['CSAVAROZÁS', 'furo', ['CSAVA-', 'ROZÁS']],
  P_LABAK: ['LÁBAK', 'kopp'], P_ULES: ['ÜLÉS', 'kopp'], P_TAMLA: ['TÁMLA', 'kopp'], P_LAP: ['ASZTALLAP', 'kopp', ['ASZTAL-', 'LAP']], P_KERET: ['KERET', 'kopp'], P_MATRAC: ['MATRAC', 'huppan'], P_PARNA: ['PÁRNA', 'huppan'], P_HAZ: ['OLDALAK', 'kopp'], P_POLC: ['POLCOK', 'kopp'], P_AJTO: ['AJTÓK', 'ajto'],
  P_PLUSS: ['PLÜSSMACI', 'v_maci', ['PLÜSS-', 'MACI']], P_TARSAS: ['TÁRSASJÁTÉK', 'szoras', ['TÁRSAS-', 'JÁTÉK']], P_KONYV: ['KÖNYV', 'lapoz'], P_CICA: ['PLÜSSCICA', 'miau', ['PLÜSS-', 'CICA']], P_KUTYA: ['PLÜSSKUTYA', 'vau', ['PLÜSS-', 'KUTYA']], P_HORCSOG: ['PLÜSSHÖRCSÖG', 'cincog', ['PLÜSS-', 'HÖRCSÖG']], P_DUMPLING: ['DUMPLING', 'hap', ['DUMP-', 'LING']],
  P_CPIROS: ['PÖTTYÖS', 'lapoz'], P_CKEK: ['CSÍKOS', 'lapoz'], P_CZOLD: ['CSILLAGOS', 'lapoz', ['CSILLA-', 'GOS']],
  P_ZROZSA: ['RÓZSASZÍN', 'polc', ['RÓZSA-', 'SZÍN']], P_ZKEK: ['KÉK', 'polc'], P_ZZOLD: ['ZÖLD', 'polc'], P_TOLLTARTO: ['TOLLTARTÓ', 'polc', ['TOLL-', 'TARTÓ']], P_CERUZA: ['SZÍNES CERUZA', 'toll'], P_KULACS: ['KULACS', 'kortyol'], P_UZSONNA: ['UZSONNÁS DOBOZ', 'polc'], P_TOLL: ['TOLL', 'toll'], P_FUZET: ['FÜZET', 'lapoz'], P_CIPZAR: ['CIPZÁR', 'gumi'],
  // bank (bank.js)
  P_KROZSA: ['RÓZSASZÍN', 'polc', ['RÓZSA-', 'SZÍN']], P_KKEK: ['KÉK', 'polc'], P_KARANY: ['ARANY', 'csillan'], P_KCICA: ['CICA', 'miau'], P_KSZIV: ['SZÍV', 'matrica'], P_KVIRAG: ['VIRÁG', 'matrica'], P_NYOMTAT: ['NYOMTATÁS', 'gep', ['NYOM-', 'TATÁS']],
  P_EUR: ['EURÓ', 'lapoz'], P_USD: ['DOLLÁR', 'lapoz'], P_FT400: ['400 FORINT', 'ermek'], P_FT300: ['300 FORINT', 'ermek'], P_SZEF: ['SZÉF', 'ajto'], P_IGAZOL: ['IGAZOLVÁNY', 'lapoz', ['IGAZOL-', 'VÁNY']], P_ALAIR: ['ALÁÍRÁS', 'toll'], P_PECSET: ['PECSÉT', 'puff'],
  P_NOTT: ['NŐTT', 'csillan'], P_CSOKKENT: ['CSÖKKENT', 'huppan', ['CSÖK-', 'KENT']], P_RESZV: ['RÉSZVÉNY', 'lapoz'], P_KARTYA: ['BANKKÁRTYA', 'csipp', ['BANK-', 'KÁRTYA']], P_TARCA: ['PÉNZTÁRCA', 'ermek', ['PÉNZ-', 'TÁRCA']],
  // mosoda, szerviz, nyomozóiroda (szolg.js)
  P_RPOLO: ['PÓLÓ', 'suhan'], P_RNADRAG: ['NADRÁG', 'suhan'], P_RSZOKNYA: ['SZOKNYA', 'suhan'], P_RZOKNI: ['ZOKNI', 'suhan'], P_RPULCSI: ['PULÓVER', 'suhan'], P_KFEHER: ['FEHÉR', 'polc'], P_KSZINES: ['SZÍNES', 'polc'], P_MPOR: ['MOSÓPOR', 'szoras'], P_MGEP: ['MOSÁS', 'locs'], P_MKOTEL: ['TEREGETÉS', 'suhan', ['TERE-', 'GETÉS']], P_MVASALO: ['VASALÁS', 'puff'],
  P_TELO: ['TELEFON', 'csipp'], P_KONZOL: ['JÁTÉKGÉP', 'csipp'], P_LAMPA: ['LÁMPA', 'kopp'], P_JAVIT: ['JAVÍTÁS', 'kopp'], P_CSERE: ['CSERE', 'suhan'], P_ELEM: ['ELEM', 'csattan'], P_CSAVARH: ['CSAVARHÚZÓ', 'furo', ['CSAVAR-', 'HÚZÓ']], P_RAGASZTO: ['RAGASZTÓ', 'krem', ['RAGASZ-', 'TÓ']], P_TU: ['TŰ ÉS CÉRNA', 'suhan'], P_IZZO: ['IZZÓ', 'csillan'], P_PROBA: ['PRÓBA', 'csillan'], P_KUKA: ['HULLADÉK', 'huppan', ['HULLA-', 'DÉK']],
  // posta, művészet és divat, kaland és tudomány (temak.js)
  P_MERLEG: ['MÉRLEG', 'kopp'], P_BELYEG: ['BÉLYEG', 'matrica'], P_CVAROS: ['VÁROS', 'duda'], P_CFALU: ['FALU', 'csip'], P_CSTRAND: ['STRAND', 'tenger'], P_CZOO: ['ÁLLATKERT', 'morog', ['ÁLLAT-', 'KERT']],
  P_TRUHA: ['RUHA', 'suhan'], P_SROZSA: ['RÓZSASZÍN', 'ecset', ['RÓZSA-', 'SZÍN']], P_SKEK: ['KÉK', 'ecset'], P_SSARGA: ['SÁRGA', 'ecset'], P_SZOLD: ['ZÖLD', 'ecset'], P_SZABAS: ['SZABÁS', 'ollo'], P_VARRO: ['VARRÁS', 'gep'], P_KIFUTO: ['KIFUTÓ', 'taps'], P_MPOTTY: ['PÖTTY', 'puff'], P_MCSIK: ['CSÍK', 'ecset'], P_MSZIV: ['SZÍV', 'matrica'],
  P_NYAKLANC: ['NYAKLÁNC', 'csillan', ['NYAK-', 'LÁNC']], P_KARLANC: ['KARKÖTŐ', 'csillan'], P_GYPIROS: ['PIROS', 'kopp'], P_GYKEK: ['KÉK', 'kopp'], P_GYARANY: ['ARANY', 'csillan'], P_GYZOLD: ['ZÖLD', 'kopp'], P_KAPOCS: ['KAPOCS', 'csattan'], P_DISZDOBOZ: ['DÍSZDOBOZ', 'polc', ['DÍSZ-', 'DOBOZ']],
  P_HTENGER: ['TENGER', 'tenger'], P_HERDO: ['ERDŐ', 'csip'], P_HVAR: ['VÁR', 'ajto'], P_KKORONA: ['KORONA', 'csillan'], P_KKALAP: ['KALAP', 'puff'], P_KSZEMUV: ['SZEMÜVEG', 'polc'], P_FENY: ['LÁMPA', 'katt'], P_KATT: ['KATT', 'katt'], P_FKERET: ['KERET', 'kopp'],
  P_ZONGORA: ['ZONGORA', 'dallam'], P_HEGEDU: ['HEGEDŰ', 'dal1'], P_GITAR: ['GITÁR', 'dal2'], P_TROMBITA: ['TROMBITA', 'dal3'], P_NDO: ['DÓ', 'DO'], P_NRE: ['RÉ', 'RE'], P_NMI: ['MI', 'MI'], P_NFA: ['FÁ', 'FA'], P_NSZO: ['SZÓ', 'SZO'], P_TOK: ['TOK', 'csattan'],
  P_AGYAG: ['AGYAG', 'nyom'], P_KEMENCE: ['KEMENCE', 'sut'], P_VAZA: ['VÁZA', 'nyujt'], P_BOGRE: ['BÖGRE', 'nyujt'], P_TAL: ['TÁL', 'nyujt'],
  P_VEDO: ['SZEMÜVEG', 'polc'], P_LPIROS: ['PIROS', 'cseppen'], P_LSARGA: ['SÁRGA', 'cseppen'], P_LKEK: ['KÉK', 'cseppen'], P_RAZAS: ['RÁZÁS', 'locs'], P_HABPOR: ['HABPOR', 'hab'],
  P_TAVCSO: ['TÁVCSŐ', 'csillan'], P_CSHAL: ['HAL', 'csobban'], P_CSHAZ: ['HÁZ', 'ajto'], P_CSNYIL: ['NYÍL', 'suhan'], P_CSKORONA: ['KORONA', 'csillan'],
  P_BOHOC: ['BOHÓC', 'kacag'], P_ZSONGLOR: ['ZSONGLŐR', 'hap'], P_AKROBATA: ['AKROBATA', 'suhan'], P_BUVESZ: ['BŰVÉSZ', 'csillan'], P_KONFETTI: ['KONFETTI', 'pukkan'], P_KULCS: ['KULCS', 'ajto'],
  P_NAGYITO: ['NAGYÍTÓ', 'csillan'], P_ECSET: ['ECSET', 'szoras'], P_SZALAG: ['SZALAG', 'gumi'], P_SARI: ['SÁRI', 'lapoz'], P_BENCE: ['BENCE', 'lapoz'], P_PANNI: ['PANNI', 'lapoz'], P_MARCI: ['MARCI', 'lapoz'],
};
const piacThing = (k) => (hasOwn(PIAC_THING, k) ? ['', PIAC_THING[k][0], PIAC_THING[k][2]] : null);
const PIAC_FISH = ['P_PONTY', 'P_LAZAC', 'P_PISZTRANG', 'P_RAK', 'P_LANGUSZTA'], PIAC_FISH_END = ['P_JEG', 'P_PAPIR'];
const PIAC_TREE = Object.freeze({ P_TAG: [40, 78], P_VEKONY: [16, 78], P_MAGAS: [27, 100], P_ALACSONY: [24, 46] }), PIAC_TREES = Object.keys(PIAC_TREE), PIAC_FOOT = Object.freeze({ P_TPIROS: '#d6342b', P_TZOLD: '#3f9a50', P_TKEK: '#3f7fd0' }), PIAC_FEET = Object.keys(PIAC_FOOT);   // fenyő: [félszélesség, magasság]
const PIAC_XMAS = Object.freeze({ P_DISZ: 1, P_GYERTYA: 2, P_GIRLAND: 2, P_MEZES: 3, P_KOSZORU: 3 }), PIAC_XMAS_ALL = Object.keys(PIAC_XMAS);   // hányszoros áron: 100 / 200 / 200 / 300 / 300 Ft
const PIAC_CHOCO = Object.freeze({ P_TEJ: '#8a5230', P_ET: '#4a2818', P_FEHER: '#fbeccb' }), PIAC_CHOCOS = Object.keys(PIAC_CHOCO), PIAC_SHAPE = ['P_SZIV', 'P_CSILLAG', 'P_MACI'], PIAC_TOP = ['P_EPER', 'P_MOGYORO', 'P_CUKOR'];
const PIAC_PAINT = Object.freeze({ P_BFEHER: '#f6f2ea', P_BFA: '#b9814a', P_BROZSA: '#f29abd' }), PIAC_PAINTS = Object.keys(PIAC_PAINT);
const PIAC_FURN = Object.freeze({                        // bútor → { say: tárgyeset, parts: [alkatrész, kérdés] az összerakás sorrendjében }
  P_SZEK: { say: 'SZÉKET', parts: [['P_LABAK', 'ELŐSZÖR A LÁBAK!'], ['P_ULES', 'JÖHET AZ ÜLÉS!'], ['P_TAMLA', 'VÉGÜL A TÁMLA!']] }, P_ASZTAL: { say: 'ASZTALT', parts: [['P_LABAK', 'ELŐSZÖR A LÁBAK!'], ['P_LAP', 'RÁ AZ ASZTALLAP!']] },
  P_AGY: { say: 'ÁGYAT', parts: [['P_KERET', 'ELŐSZÖR A KERET!'], ['P_MATRAC', 'JÖHET A MATRAC!'], ['P_PARNA', 'VÉGÜL A PÁRNA!']] }, P_SZEKRENY: { say: 'SZEKRÉNYT', parts: [['P_HAZ', 'ELŐSZÖR AZ OLDALAK!'], ['P_POLC', 'BELE A POLCOK!'], ['P_AJTO', 'VÉGÜL AZ AJTÓK!']] },
});
const PIAC_FURNS = Object.keys(PIAC_FURN), PIAC_TOY = ['P_PLUSS', 'P_TARSAS', 'P_KONYV', 'P_CICA', 'P_KUTYA', 'P_HORCSOG', 'P_DUMPLING'], PIAC_WRAP = Object.freeze({ P_CPIROS: '#e0506a', P_CKEK: '#4a90e0', P_CZOLD: '#3f9a6a' }), PIAC_WRAPS = Object.keys(PIAC_WRAP);
const PIAC_BAG = Object.freeze({ P_ZROZSA: ['#f07fb0', 'RÓZSASZÍN'], P_ZKEK: ['#4a90e0', 'KÉK'], P_ZZOLD: ['#4fae5a', 'ZÖLD'] }), PIAC_BAGS = Object.keys(PIAC_BAG), PIAC_SCHOOL = ['P_TOLLTARTO', 'P_CERUZA', 'P_KULACS', 'P_UZSONNA', 'P_TOLL', 'P_FUZET'];
const PIAC_TREE_SAY = { P_TAG: 'TÁG', P_VEKONY: 'VÉKONY', P_MAGAS: 'MAGAS', P_ALACSONY: 'ALACSONY' };

function piacOrder(o, n, s) {                            // az n. vevő kérése: mindig ugyanaz (mint a bizOrder); a szívekkel (o.lv: 0..2) kicsit több
  let c = 0; const lv = o.lv, rnd = () => rand01(n + 1, s + c++, 614), mix = (L) => L.map((v) => [rnd(), v]).sort((a, b) => a[0] - b[0]).map((q) => q[1]), int = (a, b) => a + Math.floor(rnd() * (b - a + 1));
  const turn = (L) => { const seq = (q) => L.map((v, i) => [rand01(q + 1, s + i, 615), v]).sort((a, b) => a[0] - b[0]).map((e) => e[1]), t = Math.floor(n / L.length), A = seq(t); if (t && seq(t - 1)[L.length - 1] === A[0]) [A[0], A[1]] = [A[1], A[0]]; return A[n % L.length]; };   // körbe: mindegyik sorra kerül, egymás után kétszer egyik sem
  const wants = (L, kinds, max) => { const first = turn(L), need = {}; [first, ...mix(L.filter((k) => k !== first))].slice(0, kinds).forEach((k) => { need[k] = int(1, max); }); return need; }, one = (ask, opts, ok) => ({ ask, opts, ok: ok ? [ok] : opts });
  if (o.id === 'bank') return bankOrder(o, { rnd, mix, int, turn, one });
  if (hasOwn(TEMA, o.id)) return temaOrder(o, { rnd, mix, int, turn, one });
  if (SZOLG.includes(o.id)) return szolgOrder(o, { rnd, mix, int, turn, one });
  if (o.id === 'halbolt') { const need = wants(PIAC_FISH, lv ? 2 : 1 + n % 2, lv > 1 ? 3 : 2); return { ...o, need, db: bizNeedN(need), lep: [{ ask: 'MIT KÉR A HALASTÓL?', opts: PIAC_FISH, need }, one('TEGYÉL RÁ JEGET!', PIAC_FISH_END, 'P_JEG'), one('CSOMAGOLD PAPÍRBA!', PIAC_FISH_END, 'P_PAPIR')] }; }
  if (o.id === 'fenyofa') { const fa = turn(PIAC_TREES), foot = mix(PIAC_FEET)[0]; return { ...o, fa, foot, db: 1, lep: [one('MILYEN FENYŐT KÉR?', PIAC_TREES, fa), one('MILYEN TALPAT KÉR?', PIAC_FEET, foot), one('CSOMAGOLD HÁLÓBA!', ['P_HALO'])] }; }
  if (o.id === 'karacsony') { const need = wants(PIAC_XMAS_ALL, Math.max(1 + n % 2, lv + 1), lv > 1 ? 2 : 1); return { ...o, need, db: Object.keys(need).reduce((a, k) => a + need[k] * PIAC_XMAS[k], 0), lep: [{ ask: 'SZEDD ÖSSZE, AMIT KÉR!', opts: PIAC_XMAS_ALL, need }, one('TEDD DOBOZBA!', ['P_DOBOZ']), one('MILYEN MASNI LEGYEN RAJTA?', BIZ_BOW)] }; }
  if (o.id === 'csokibolt') { const choco = [turn(PIAC_CHOCOS), mix(PIAC_SHAPE)[0], mix(PIAC_TOP)[0]]; return { ...o, choco, db: 1, lep: [one('MILYEN CSOKIBÓL ÖNTSÜK?', PIAC_CHOCOS, choco[0]), one('MILYEN FORMA LEGYEN?', PIAC_SHAPE, choco[1]), one('MIT TEGYÜNK RÁ?', PIAC_TOP, choco[2]), one('TEDD DOBOZBA!', ['P_DOBOZ'])] }; }
  if (o.id === 'butorbolt') {
    const furn = turn(PIAC_FURNS), paint = mix(PIAC_PAINTS)[0], F = PIAC_FURN[furn], parts = mix([...F.parts.map((q) => q[0]), 'P_CSAVAR']);
    return { ...o, furn, paint, db: 1, lep: [one('MILYEN BÚTORT KÉR?', PIAC_FURNS, furn), one('MILYEN SZÍNŰ LEGYEN?', PIAC_PAINTS, paint), ...F.parts.map(([k, ask]) => one(ask, parts, k)), one('CSAVAROZD ÖSSZE!', parts, 'P_CSAVAR')] };
  }
  if (o.id === 'jatekbolt') { const need = wants(PIAC_TOY, lv ? 2 : 1 + n % 2, lv > 1 ? 2 : 1), K = Object.keys(need), opts = mix([...K, ...mix(PIAC_TOY.filter((k) => !K.includes(k))).slice(0, 4 - K.length)]); return { ...o, need, db: bizNeedN(need), lep: [{ ask: 'MELYIK JÁTÉKOT KÉRI?', opts, need }, one('MILYEN PAPÍRBA CSOMAGOLOD?', PIAC_WRAPS), one('MILYEN MASNI LEGYEN RAJTA?', BIZ_BOW)] }; }
  const bag = turn(PIAC_BAGS), L = mix(PIAC_SCHOOL).slice(0, lv ? 3 : 2), need = Object.fromEntries(L.map((k) => [k, lv > 1 && k === L[0] ? 2 : 1])), opts = mix([...L, ...mix(PIAC_SCHOOL.filter((k) => !L.includes(k))).slice(0, 5 - L.length)]);   // iskolaszerbolt
  return { ...o, need, bow: bag, bag, db: 1 + bizNeedN(need), lep: [one('MILYEN HÁTIZSÁKOT KÉR?', PIAC_BAGS, bag), { ask: 'PAKOLD BELE, AMIT KÉR!', opts, need }, one('HÚZD BE A CIPZÁRT!', ['P_CIPZAR'])] };   // bow: a hátizsák a buborék alján, a darabok alatt
}
function piacStage(o, got) {                             // mint a bizStage: a lépések sorban; a need lépés annyi gomb, ahány darabot kérnek
  let i = 0; for (const q of o.lep) {
    if (q.need) { const left = bizLeft(q.need, got); if (left.length) return { ask: q.ask, opts: q.opts, ok: left, think: q.think }; i += bizNeedN(q.need); }
    else { if (got.length <= i) return { ask: q.ask, opts: q.opts, ok: q.ok, think: q.think }; i++; }
  }
  return { ask: 'KÉSZ! ADD ODA!', opts: ['AD'], ok: ['AD'], end: true };
}

// ---- rajz: a gombok és kellékek 40 × 40-es képben, középen a 0,0 ----
const piacTri = (c, x, y, w, h) => szP(c, [x - w, y], [x, y - h], [x + w, y]);
function drawPiacTree(k, x, y, u, foot, net) {           // fenyő (alja: y; u: egység); net: hálóban, összehúzva
  const [w0, h] = PIAC_TREE[k], w = net ? w0 * 0.55 : w0, n = 4, base = y - 9 * u; szR(x - 3 * u, base - 4 * u, 6 * u, 10 * u, '#7a4f2c');
  if (foot) { szP(PIAC_FOOT[foot], [x - 15 * u, y], [x - 9 * u, y - 7 * u], [x + 9 * u, y - 7 * u], [x + 15 * u, y]); szR(x - 15 * u, y - 2 * u, 30 * u, 2 * u, shade(PIAC_FOOT[foot], 0.2)); }
  for (let i = 0; i < n; i++) { const b = base - 3 * u - i * (h - 12) * 0.22 * u, q = w * (1 - i * 0.2) * u, hh = (h - 12) * 0.36 * u; piacTri(i % 2 ? '#2f8a48' : '#277a3f', x, b, q, hh); szL('rgba(190,240,190,0.45)', 1.2 * u, [x - q * 0.7, b - hh * 0.12], [x - q * 0.2, b - hh * 0.5]); }
  if (!net) return; const top = base - (h - 14) * u; for (let i = 0; i < 7; i++) { const a = base - 4 * u - i * (base - top) / 8, q = w * (1 - i * 0.12) * u; szL('rgba(255,255,255,0.85)', 1 * u, [x - q, a], [x + q * 0.86, a - (base - top) / 8]); szL('rgba(255,255,255,0.85)', 1 * u, [x + q, a], [x - q * 0.86, a - (base - top) / 8]); }
}
function drawPiacFish(k) {
  if (k === 'P_RAK') { for (const d of [-1, 1]) { for (const a of [2, 7, 12]) szL('#c93a20', 2, [d * 8, 3], [d * 16, a]); szL('#c93a20', 3, [d * 9, -2], [d * 14, -10]); bizEl(d * 14, -13, 5, 4.4, '#e8502e'); szP('#fff4e4', [d * 14, -13], [d * 11, -19], [d * 17, -19]); szL('#c93a20', 1.6, [d * 3, -5], [d * 4, -11]); bizEl(d * 4, -12, 2, 2, '#241a18'); } bizEl(0, 3, 12, 9, '#e8502e'); bizEl(0, 0, 8, 3.4, '#f58a66'); return; }
  if (k === 'P_LANGUSZTA') { for (const d of [-1, 1]) { szL('#d9582a', 1.6, [d * 3, -11], [d * 13, -19]); for (const a of [-5, -1, 3]) szL('#b8401c', 1.8, [d * 5, a], [d * 13, a + 4]); bizEl(d * 3, -11, 1.4, 1.4, '#241a18'); } bizEl(0, -5, 6.6, 9, '#e0622e'); for (let i = 0; i < 4; i++) bizEl(0, 4 + i * 3.4, 5.6 - i * 0.7, 2.6, i % 2 ? '#c94a1e' : '#ee7a44'); for (const a of [-5, 0, 5]) bizEl(a, 18, 3.2, 2, '#e0622e'); return; }
  const [c, b, w, h] = { P_PONTY: ['#b98a3a', '#f0d69a', 13, 9], P_LAZAC: ['#f0826a', '#ffd0c0', 15, 6.4], P_PISZTRANG: ['#7f9a8c', '#dfe9e0', 14, 5.6] }[k];
  szP(c, [w - 3, 0], [19, -8], [17, 0], [19, 8]); szP(shade(c, 0.15), [-3, -h + 1], [4, -h - 5], [7, -h + 2]); bizEl(-2, 0, w, h, c); bizEl(-3, h * 0.36, w * 0.8, h * 0.5, b); szL(shade(c, 0.25), 1.2, [-w + 6, -h * 0.5], [-w + 7.5, h * 0.5]); bizEl(-w + 2, -1.6, 1.8, 1.8, '#ffffff'); bizEl(-w + 1.8, -1.6, 1, 1, '#1c1614');
  if (k === 'P_PONTY') for (const [x, y] of [[-3, -3], [2, -4], [0, 0], [5, -1], [4, 3]]) bizEl(x, y, 1.6, 1.2, shade(c, 0.18)); else if (k === 'P_PISZTRANG') for (const [x, y] of [[-4, -2], [0, -3], [4, -1.6], [7, 0], [-1, 1]]) bizEl(x, y, 1, 1, '#c0394a');
}
function drawPiacChoco([base, shape, top], r) {          // egy csoki (középen: 0,0; r: fél méret); a még hiányzó rész egyszerűen nincs
  const c = PIAC_CHOCO[base] || '#cdb9a4', dark = shade(c, 0.22), body = (q, col) => {
    if (shape === 'P_SZIV') { bizEl(-q * 0.46, -q * 0.3, q * 0.54, q * 0.52, col); bizEl(q * 0.46, -q * 0.3, q * 0.54, q * 0.52, col); szP(col, [-q * 0.95, -q * 0.08], [q * 0.95, -q * 0.08], [0, q]); }
    else if (shape === 'P_CSILLAG') szStar(0, 0, q * 1.08, col); else if (shape === 'P_MACI') { for (const d of [-1, 1]) bizEl(d * q * 0.62, -q * 0.64, q * 0.34, q * 0.34, col); bizEl(0, q * 0.06, q * 0.86, q * 0.8, col); }
    else szR(-q * 0.8, -q * 0.6, q * 1.6, q * 1.2, col);
  };
  body(r, dark); body(r * 0.88, c); if (!shape) { for (const d of [-0.27, 0.27]) szL(dark, r * 0.07, [d * r, -r * 0.5], [d * r, r * 0.5]); szL(dark, r * 0.07, [-r * 0.7, 0], [r * 0.7, 0]); }
  if (shape === 'P_MACI') { const e = base === 'P_FEHER' ? '#6b3a20' : '#fff4dc'; for (const d of [-1, 1]) bizEl(d * r * 0.3, -r * 0.06, r * 0.08, r * 0.1, e); bizEl(0, r * 0.2, r * 0.13, r * 0.09, e); }
  if (top) (shape === 'P_MACI' ? [[-0.62, -0.64], [0.62, -0.64], [0, -0.42], [-0.5, 0.32], [0.5, 0.32]] : [[-0.36, -0.36], [0.36, -0.34], [0, 0.5], [-0.24, 0.2], [0.28, 0.18]]).forEach(([a, b], i) => { const x = a * r, y = b * r, q = r * 0.13; if (top === 'P_EPER') { bizEl(x, y, q, q * 1.15, '#e0304a'); bizEl(x, y - q, q * 0.7, q * 0.35, '#4fae4a'); } else if (top === 'P_MOGYORO') { bizEl(x, y, q * 1.1, q, '#d99a52'); bizEl(x, y - q * 0.5, q * 0.7, q * 0.4, '#8a5a2c'); } else bizEl(x, y, q, q, ['#ff6f9f', '#5fc0e8', '#ffd23a', '#7fd8a0', '#b98af0'][i]); });
}
function drawPiacFurn(furn, paint, has, x, y, u, done) { // bútor az eddig felrakott alkatrészekkel (alja: y); has(k): megvan-e
  const c = PIAC_PAINT[paint] || '#d8cbb8', d = shade(c, 0.18), box = (a, b, w, h, col) => { szR(x + a * u, y - b * u, w * u, h * u, d); szR(x + (a + 1) * u, y - (b - 1) * u, (w - 2) * u, (h - 2) * u, col || c); };
  if (furn === 'P_SZEK') { if (has('P_TAMLA')) { box(-20, 84, 40, 44); for (const q of [-9, 0, 9]) szR(x + (q - 1.5) * u, y - 76 * u, 3 * u, 28 * u, d); } if (has('P_LABAK')) for (const q of [-20, 14]) box(q, 36, 6, 36); if (has('P_ULES')) box(-24, 42, 48, 9); }
  else if (furn === 'P_ASZTAL') { if (has('P_LABAK')) for (const q of [-36, 29]) box(q, 48, 7, 48); if (has('P_LAP')) { box(-46, 56, 92, 10); if (done) bizEmoji('🌷', x, y - 68 * u, 22 * u); } }
  else if (furn === 'P_AGY') { if (has('P_KERET')) { box(-48, 58, 9, 58); box(39, 42, 9, 42); box(-42, 24, 84, 14); } if (has('P_MATRAC')) { szR(x - 39 * u, y - 36 * u, 78 * u, 13 * u, '#ffffff'); szR(x - 10 * u, y - 38 * u, 49 * u, 16 * u, '#8fc4ee'); } if (has('P_PARNA')) bizEl(x - 26 * u, y - 40 * u, 12 * u, 6.5 * u, '#fff0b8'); }
  else { if (has('P_HAZ')) { box(-30, 94, 60, 94, shade(c, 0.32)); szR(x - 28 * u, y - 2 * u, 56 * u, 2 * u, d); } if (has('P_POLC')) for (const q of [28, 50, 72]) { szR(x - 27 * u, y - q * u, 54 * u, 4 * u, c); szR(x - 18 * u, y - (q + 9) * u, 14 * u, 9 * u, '#e07bb0'); szR(x + 4 * u, y - (q + 7) * u, 14 * u, 7 * u, '#5fb4d8'); } if (has('P_AJTO')) for (const q of [-1, 1]) { box(q < 0 ? -29 : 0.5, 92, 28.5, 88); bizEl(x + q * 5 * u, y - 46 * u, 2.2 * u, 2.2 * u, '#e0b43a'); } }
}
function drawPiacBag(k, x, y, u, open) {                 // hátizsák (alja: y, ~66 egység magas)
  const c = PIAC_BAG[k][0], d = shade(c, 0.22); ctx.strokeStyle = d; ctx.lineWidth = 4 * u; ctx.beginPath(); ctx.arc(x, y - 60 * u, 8 * u, Math.PI, 0); ctx.stroke(); for (const q of [-1, 1]) bizEl(x + q * 25 * u, y - 20 * u, 6 * u, 15 * u, d);
  bizEl(x, y - 40 * u, 25 * u, 22 * u, c); szR(x - 25 * u, y - 40 * u, 50 * u, 38 * u, c); bizEl(x, y - 3 * u, 25 * u, 4 * u, c); if (open) bizEl(x, y - 50 * u, 19 * u, 7 * u, '#3a2c30'); else szL('#ffe08a', 2.4 * u, [x - 20 * u, y - 46 * u], [x + 20 * u, y - 46 * u]);
  szR(x - 17 * u, y - 26 * u, 34 * u, 20 * u, d); szR(x - 15.5 * u, y - 24.5 * u, 31 * u, 17 * u, bizTint(c, 0.25)); szStar(x, y - 16 * u, 6 * u, '#ffffff');
}
function drawPiacToy(k) {
  const two = (f) => { f(-1); f(1); }, face = (y) => { two((d) => { bizEl(d * 5, y, 1.7, 2, '#241a18'); bizEl(d * 5 + 0.6, y - 0.8, 0.6, 0.6, '#fff'); }); };
  if (k === 'P_TARSAS') { szR(-17, -13, 34, 28, '#3f8f5a'); szR(-15, -11, 30, 24, '#fff6dc'); for (let i = 0; i < 5; i++) for (const y of [-9, 8]) szR(-13 + i * 5.4, y, 4.4, 4, ['#e0506a', '#ffd23a', '#4a90e0', '#7fd8a0', '#b98af0'][(i + (y > 0 ? 2 : 0)) % 5]); two((d) => { bizEl(d * 6, 4, 3.2, 2, d < 0 ? '#e0304a' : '#3f6fc0'); piacTri(d < 0 ? '#e0304a' : '#3f6fc0', d * 6, 4, 2.6, 7); bizEl(d * 6, -3, 2, 2, d < 0 ? '#e0304a' : '#3f6fc0'); }); return; }
  if (k === 'P_KONYV') { szR(-14, -16, 28, 33, '#7a3fb0'); szR(-11, -14, 24, 29, '#9a62d6'); szR(-14, 13, 27, 3, '#fff6e6'); szStar(1, -3, 8, '#ffd84a'); return; }
  if (k === 'P_DUMPLING') { bizEl(0, 6, 17, 11, '#e6d2b0'); bizEl(0, 4, 16.5, 11, '#fff4dc'); piacTri('#fff4dc', 0, -3, 9, 12); for (const q of [-6, -2, 2, 6]) szL('#dcc49c', 1.3, [q * 0.35, -13], [q * 1.4, -4]); face(5); two((d) => bizEl(d * 9.5, 8, 2.4, 1.5, '#ffb0b8')); szL('#8a3a2a', 1.2, [-2, 9], [0, 10.4], [2, 9]); return; }
  const [c, b] = { P_PLUSS: ['#a8713c', '#ecd0a0'], P_CICA: ['#f0a04a', '#fff0d8'], P_KUTYA: ['#d9b080', '#fff4e2'], P_HORCSOG: ['#eba04c', '#fff6e6'] }[k];
  two((d) => { bizEl(d * 8, 15, 5, 3.6, c); bizEl(d * 11, 6, 3.6, 5, c, d * -0.5); if (k === 'P_CICA') szP(c, [d * 2, -14], [d * 11, -20], [d * 11, -8]); else if (k !== 'P_KUTYA') bizEl(d * 9, -14, k === 'P_PLUSS' ? 5 : 3.6, k === 'P_PLUSS' ? 5 : 3.6, c); }); bizEl(0, 8, 10, 9.4, c); bizEl(0, 9, 6.4, 6.4, b); bizEl(0, -6, 12.6, 10.6, c);
  two((d) => { if (k === 'P_KUTYA') bizEl(d * 12, -5, 3.8, 8, '#8a5a2c', d * -0.2); if (k === 'P_HORCSOG') bizEl(d * 7, -2, 5.4, 4.6, b); if (k === 'P_CICA') for (const q of [-1, 1.4]) szL('#8a5a2c', 0.8, [d * 6, -2 + q], [d * 14, -3 + q * 2]); }); bizEl(0, -2, 5, 3.8, b); face(-7.4); bizEl(0, -3.6, 1.8, 1.3, '#3a2620'); szL('#e0506a', 2.4, [-6, 2.6], [6, 2.6]); bizEl(0, 3.4, 2, 2, '#ffd23a');
}
function drawPiacThing(k, x, y, s) {                     // egy gomb / kellék képe, kb. s × s; igaz, ha ennek a modulnak a gombja
  if (!hasOwn(PIAC_THING, k)) return false; ctx.save(); ctx.translate(x, y); ctx.scale(s / 40, s / 40);
  if (PIAC_FISH.includes(k)) drawPiacFish(k); else if (PIAC_TOY.includes(k)) drawPiacToy(k); else if (hasOwn(PIAC_TREE, k)) drawPiacTree(k, 0, 19, 0.37, '', false); else if (hasOwn(PIAC_FOOT, k)) { szR(-3, -14, 6, 18, '#7a4f2c'); szP(PIAC_FOOT[k], [-17, 12], [-10, 2], [10, 2], [17, 12]); szR(-17, 11, 34, 3, shade(PIAC_FOOT[k], 0.2)); }
  else if (hasOwn(PIAC_CHOCO, k)) drawPiacChoco([k], 17); else if (PIAC_SHAPE.includes(k)) drawPiacChoco(['P_TEJ', k], 15); else if (hasOwn(PIAC_FURN, k)) drawPiacFurn(k, 'P_BFA', () => true, 0, 18, 0.38, false);
  else if (hasOwn(PIAC_PAINT, k)) { szR(-12, -8, 24, 24, '#aab4c0'); bizEl(0, -8, 12, 4.4, '#d5dae2'); bizEl(0, -8, 10, 3.4, PIAC_PAINT[k]); szR(-12, -2, 24, 10, PIAC_PAINT[k]); szL('#8a94a0', 1.6, [-12, -8], [0, -18], [12, -8]); } else if (hasOwn(PIAC_WRAP, k)) drawPiacGift(k, '', 0, 15, 0.52);
  else if (hasOwn(PIAC_BAG, k)) drawPiacBag(k, 0, 18, 0.5, false);
  else switch (k) {
    case 'P_JEG': for (const [a, b] of [[-8, 6], [7, 7], [0, -6]]) { szR(a - 7, b - 7, 14, 14, '#8fd0f0'); szR(a - 5.6, b - 5.6, 11, 11, '#cdefff'); szL('#ffffff', 1.6, [a - 3, b - 1], [a + 1, b - 4]); } break;
    case 'P_PAPIR': szP('#e6d3ae', [-15, -13], [12, -16], [16, 13], [-12, 16]); szP('#f6e8cc', [-15, -13], [12, -16], [3, 0]); szL('#c8ad7c', 1.2, [-8, 8], [9, 6]); break;
    case 'P_HALO': for (let i = -3; i <= 3; i++) { szL('#4a90e0', 1.4, [i * 5 - 3, -16], [i * 5 + 3, 16]); szL('#4a90e0', 1.4, [-17, i * 5 - 2], [17, i * 5 + 2]); } break;
    case 'P_DISZ': szL('#b98a2a', 1.6, [0, -11], [0, -18]); bizEl(0, 3, 13.5, 13.5, '#b81f38'); bizEl(0, 3, 12.4, 12.4, '#e0304a'); szR(-4, -13, 8, 4.4, '#e0b43a'); for (let i = -2; i <= 2; i++) bizEl(i * 4.6, 4 + (i % 2) * 2, 1.5, 1.5, '#ffe08a'); bizEl(-5, -3, 2.8, 3.8, 'rgba(255,255,255,0.6)', 0.5); break;
    case 'P_GYERTYA': szR(-6, -5, 12, 19, '#fff0d0'); szR(-6, 3, 12, 4, '#e0304a'); bizEl(0, 15, 14, 4, '#d9a840'); szL('#3a2c20', 1.4, [0, -5], [0, -9]); bizEl(0, -12, 3.4, 5.6, '#ffb52e'); bizEl(0, -11, 1.6, 3, '#fff6c0'); break;
    case 'P_GIRLAND': { const L = Array.from({ length: 9 }, (_, i) => [-18 + i * 4.5, -7 + Math.sin(i / 8 * Math.PI) * 13]); szL('#277a3f', 6, ...L); szL('#3fa05a', 2.4, ...L); L.forEach(([a, b], i) => { if (i % 2) bizEl(a, b + 3.4, 2.7, 3.2, SZ_BULB[i % 5]); }); break; }
    case 'P_MEZES': for (const [a, b, r] of [[0, -10, 7.4], [-9, 1, 4.4], [9, 1, 4.4], [-5, 13, 4.8], [5, 13, 4.8]]) bizEl(a, b, r, r, '#b87333'); bizEl(0, 3, 7.4, 10, '#b87333'); for (const d of [-1, 1]) bizEl(d * 2.8, -11, 1.1, 1.3, '#ffffff'); szL('#ffffff', 1.2, [-3, -7], [0, -5.6], [3, -7]); for (const b of [0, 5]) bizEl(0, b, 1.5, 1.5, '#e0304a'); for (const d of [-1, 1]) szL('#ffffff', 1.3, [d * 3, 15], [d * 8, 13]); break;
    case 'P_KOSZORU': ctx.strokeStyle = '#277a3f'; ctx.lineWidth = 8; ctx.beginPath(); ctx.arc(0, -1, 12, 0, Math.PI * 2); ctx.stroke(); for (let i = 0; i < 9; i++) { const a = i * 0.698; bizEl(Math.cos(a) * 12, -1 + Math.sin(a) * 12, 3.4, 2, i % 3 ? '#3fa05a' : '#e0304a', a); } drawBizBow('RMASNI', 0, 11, 7); break;
    case 'P_DOBOZ': szR(-15, -4, 30, 19, '#c98a50'); szR(-15, -4, 30, 4, '#a8703a'); szP('#dba66c', [-15, -4], [-19, -13], [-3, -13], [0, -4]); szP('#dba66c', [15, -4], [19, -13], [3, -13], [0, -4]); break;
    case 'P_EPER': bizEl(0, 3, 11, 12, '#e0304a'); for (const [a, b] of [[-5, 0], [1, -2], [5, 3], [-2, 6], [2, 10]]) bizEl(a, b, 1, 1.5, '#ffe08a'); for (const d of [-0.7, 0, 0.7]) bizEl(d * 9, -9, 5, 2.6, '#4fae4a', d); break;
    case 'P_MOGYORO': for (const [a, b] of [[-7, 4], [7, 5], [0, -6]]) { bizEl(a, b, 7, 7.6, '#c98a46'); bizEl(a, b - 4, 6, 3.4, '#8a5a2c'); bizEl(a - 2, b + 1, 1.6, 2.4, '#ecc48c'); } break;
    case 'P_CUKOR': [[-9, -5], [2, -9], [10, 0], [-3, 3], [6, 10], [-10, 9]].forEach(([a, b], i) => bizEl(a, b, 4.6, 4.6, ['#ff6f9f', '#5fc0e8', '#ffd23a', '#7fd8a0', '#b98af0', '#ff9a4a'][i])); break;
    case 'P_CSAVAR': szR(-4, -18, 8, 15, '#e0304a'); szR(-1.6, -18, 3.2, 15, '#ff8a9a'); szR(-1.6, -3, 3.2, 14, '#8a94a0'); szP('#8a94a0', [-3, 11], [3, 11], [1.4, 17], [-1.4, 17]); break;
    case 'P_LABAK': for (const a of [-13, -5, 3, 11]) { szR(a - 1, -14, 5, 28, '#8a5a2c'); szR(a, -14, 3, 28, '#b9814a'); } break;
    case 'P_ULES': case 'P_LAP': { const w = k === 'P_LAP' ? 18 : 12; szP('#c8935a', [-w, 3], [-w + 5, -6], [w, -6], [w - 5, 3]); szR(-w, 3, 2 * w - 5, 4, '#8a5a2c'); break; }
    case 'P_TAMLA': szR(-12, -15, 24, 30, '#8a5a2c'); szR(-10, -13, 20, 26, '#c8935a'); for (const a of [-5, 0, 5]) szR(a - 1, -9, 2, 18, '#8a5a2c'); break;
    case 'P_KERET': szR(-18, -13, 4, 27, '#8a5a2c'); szR(14, -5, 4, 19, '#8a5a2c'); szR(-14, 0, 28, 7, '#b9814a'); break;
    case 'P_MATRAC': szR(-18, -6, 36, 13, '#c8d6e6'); szR(-17, -5, 34, 9, '#ffffff'); for (const a of [-11, -4, 3, 10]) szL('#a8c0dc', 1, [a, -5], [a, 4]); break;
    case 'P_PARNA': szP('#ecd27a', [-16, -9], [16, -9], [14, 0], [16, 10], [-16, 10], [-14, 0]); bizEl(0, 0, 13, 7.6, '#fff0b8'); break;
    case 'P_HAZ': szR(-12, -18, 24, 36, '#8a5a2c'); szR(-9, -15, 18, 30, '#e8d0ac'); break;
    case 'P_POLC': for (const b of [-11, 0, 11]) { szR(-15, b - 2, 30, 5, '#8a5a2c'); szR(-14, b - 2, 28, 2.4, '#c8935a'); } break;
    case 'P_AJTO': for (const d of [-1, 1]) { szR(d < 0 ? -14 : 1, -16, 13, 32, '#8a5a2c'); szR(d < 0 ? -12.6 : 2.4, -14.6, 10, 29, '#c8935a'); bizEl(d * 3.8, 1, 1.4, 1.4, '#ffd23a'); } break;
    case 'P_TOLLTARTO': szR(-17, -7, 34, 16, '#b0478a'); szR(-17, -7, 34, 14, '#e86ab0'); szL('#ffe08a', 2, [-14, -3], [12, -3]); szR(11, -4, 4, 5, '#d9a840'); szStar(0, 3, 4, '#ffffff'); break;
    case 'P_CERUZA': ['#e0304a', '#ffb52e', '#4fae4a', '#3f86dc', '#9a62d6'].forEach((c, i) => { const a = -14 + i * 7; szR(a - 2.4, -8, 4.8, 23, c); szP('#f0d6a8', [a - 2.4, -8], [a, -16], [a + 2.4, -8]); szP(c, [a - 0.9, -13], [a, -16], [a + 0.9, -13]); }); break;
    case 'P_KULACS': szR(-7, -9, 14, 26, '#2f8fc4'); szR(-7, -1, 14, 9, '#8fd0f0'); szR(-5, -14, 10, 6, '#1f5f88'); szL('#1f5f88', 2.4, [0, -14], [0, -18], [5, -18]); bizEl(0, 3.4, 2.4, 3, '#ffffff'); break;
    case 'P_UZSONNA': szR(-16, -6, 32, 20, '#4fae7a'); szR(-16, -9, 32, 6, '#7fd8a0'); szR(-4, -5, 8, 5, '#ffe08a'); bizEl(-7, 6, 4, 4, '#e0304a'); szL('#4a8a3a', 1.4, [-7, 2], [-6, 0]); szP('#f0c878', [1, 10], [6, 2], [11, 10]); break;
    case 'P_TOLL': ctx.rotate(0.7); szR(-3, -18, 6, 26, '#2f5fc0'); szR(-3, -18, 6, 7, '#1c3a7a'); szL('#d5dae2', 1.6, [4, -16], [4, -5]); szP('#d5dae2', [-3, 8], [3, 8], [0, 17]); bizEl(0, 17, 1, 1, '#1c2a5a'); break;
    case 'P_FUZET': szR(-12, -16, 26, 32, '#2f9f8a'); szR(-7, -11, 17, 9, '#ffffff'); szL('#9ab0c0', 1.2, [-5, -8], [8, -8]); szL('#9ab0c0', 1.2, [-5, -5], [5, -5]); for (let i = -2; i <= 2; i++) szL('#d5dae2', 2, [-15, i * 6], [-10, i * 6]); break;
    case 'P_CIPZAR': szR(-18, -5, 36, 10, '#8a94a0'); for (let i = -6; i <= 6; i++) szR(i * 2.7 - 0.8, i % 2 ? -4 : 0, 1.6, 4, '#f0f4f8'); szR(3, -7, 8, 14, '#e0b43a'); szR(5, 6, 4, 9, '#b98a2a'); break;
    default: drawBankThing(k); drawSzolgThing(k); drawTemaThing(k); drawTema2Thing(k); drawTuraThing(k);
  }
  ctx.restore(); return true;
}
function drawPiacGift(wrap, bow, x, y, u) {              // becsomagolt ajándék (alja: y); wrap: PIAC_WRAP kulcs vagy '' (kartondoboz)
  const c = PIAC_WRAP[wrap] || '#c98a50'; szR(x - 34 * u, y - 52 * u, 68 * u, 52 * u, shade(c, 0.2)); szR(x - 32.5 * u, y - 50.5 * u, 65 * u, 49 * u, c);
  if (wrap) for (let r = 0; r < 4; r++) for (let q = 0; q < 5; q++) { const a = x + (q * 13 - 28 + (r % 2 ? 4 : 0)) * u, b = y - (9 + r * 11.4) * u; if (wrap === 'P_CPIROS') bizEl(a, b, 2.8 * u, 2.8 * u, '#ffffff'); else if (wrap === 'P_CZOLD') szStar(a, b, 4 * u, '#ffe08a'); else if (!r) szR(a - 2 * u, y - 50.5 * u, 4 * u, 49 * u, '#bfe0ff'); }
  if (!bow) return; const m = BIZ_BOWC[bow]; szR(x - 4 * u, y - 52 * u, 8 * u, 52 * u, m); szR(x - 34 * u, y - 31 * u, 68 * u, 8 * u, m); drawBizBow(bow, x, y - 55 * u, 15 * u);
}
function piacRow(L, x, y, u, top = 34) {                 // a kiválasztott darabok egymás mellett, két sorban
  const n = L.length, per = n > 3 ? Math.ceil(n / 2) : n, z = Math.min(top, 96 / Math.max(1, per)); L.forEach((k, i) => { const row = Math.floor(i / per), m = Math.min(per, n - row * per); drawPiacThing(k, x + (i % per - (m - 1) / 2) * z * u, y - (z * 0.5 + row * z * 0.92) * u, z * 0.92 * u); });
}
function drawPiacProduct(s, x, y, u) {                   // ami eddig elkészült (alja: y, ~100 egység magas)
  const o = s.o, got = s.got, has = (k) => got.includes(k), goods = o.need ? got.filter((k) => hasOwn(o.need, k)) : [], ask = () => bizText('?', x, y - 24 * u, Math.round(40 * u), 200, '#a08a6a'), bow = got.find((k) => BIZ_BOW.includes(k)); bizEl(x, y, 48 * u, 6 * u, 'rgba(0,0,0,0.16)');
  if (o.id === 'bank') { drawBankProduct(s, x, y, u); return; }
  if (o.tema) { drawTemaProduct(s, x, y, u); return; }
  if (o.szolg) { drawSzolgProduct(s, x, y, u); return; }
  if (o.id === 'halbolt') {
    if (has('P_PAPIR')) { szP('#d8c090', [x - 44 * u, y - 8 * u], [x - 30 * u, y - 44 * u], [x + 30 * u, y - 44 * u], [x + 44 * u, y - 8 * u], [x + 34 * u, y], [x - 34 * u, y]); szP('#f6e8cc', [x - 30 * u, y - 44 * u], [x + 30 * u, y - 44 * u], [x, y - 14 * u]); szL('#3f86dc', 3 * u, [x - 40 * u, y - 20 * u], [x + 40 * u, y - 20 * u]); drawPiacThing('P_PONTY', x, y - 32 * u, 24 * u); return; }
    szR(x - 50 * u, y - 14 * u, 100 * u, 14 * u, '#8fa8b8'); szR(x - 47 * u, y - 12 * u, 94 * u, 9 * u, '#dff2fb'); if (goods.length) piacRow(goods, x, y - 12 * u, u); else bizText('?', x, y - 34 * u, Math.round(38 * u), 200, '#7f9aaa');
    if (has('P_JEG')) for (let i = 0; i < 13; i++) { const a = x + (i * 7.2 - 43) * u, b = y - (12 + (i * 5) % 11) * u; szR(a - 4 * u, b - 4 * u, 8 * u, 8 * u, 'rgba(150,215,245,0.9)'); szR(a - 2.8 * u, b - 2.8 * u, 4 * u, 4 * u, '#ffffff'); } return;
  }
  if (o.id === 'fenyofa') { if (!got.length) ask(); else drawPiacTree(got[0], x, y, u * 0.96, got[1], has('P_HALO')); return; }
  if (o.id === 'csokibolt') {
    if (has('P_DOBOZ')) { szR(x - 40 * u, y - 60 * u, 80 * u, 60 * u, '#a8315a'); szR(x - 36 * u, y - 56 * u, 72 * u, 52 * u, '#ffe3ec'); }
    if (!got.length) { bizEl(x, y - 4 * u, 36 * u, 6 * u, '#ffffff'); ask(); return; } ctx.save(); ctx.translate(x, y - (has('P_DOBOZ') ? 30 : 34) * u); drawPiacChoco(got, (has('P_DOBOZ') ? 22 : 31) * u); ctx.restore(); return;
  }
  if (o.id === 'butorbolt') {
    if (!got.length) { ask(); return; } if (!got.some((k) => PIAC_FURN[got[0]].parts.some((p) => p[0] === k))) { szR(x - 44 * u, y - 26 * u, 88 * u, 26 * u, '#c98a50'); szR(x - 44 * u, y - 26 * u, 88 * u, 5 * u, '#a8703a'); if (got[1]) szR(x - 44 * u, y - 15 * u, 88 * u, 7 * u, PIAC_PAINT[got[1]]); drawPiacThing(got[0], x, y - 48 * u, 38 * u); return; }   // lapra szerelt doboz
    drawPiacFurn(got[0], got[1], has, x, y, u, has('P_CSAVAR')); if (has('P_CSAVAR')) for (const d of [-1, 1]) szStar(x + d * 46 * u, y - 82 * u, 6 * u, '#ffd23a'); return;
  }
  if (o.id === 'iskolaszer') { if (!got.length) { ask(); return; } const shut = has('P_CIPZAR'); drawPiacBag(got[0], x - (goods.length && !shut ? 22 : 0) * u, y, u * (shut ? 1.3 : 0.92), !shut); if (!shut) goods.forEach((k, i) => drawPiacThing(k, x + (22 + (i % 2) * 24) * u, y - (14 + Math.floor(i / 2) * 27) * u, 25 * u)); return; }
  const wrap = got.find((k) => hasOwn(PIAC_WRAP, k)); if (wrap || has('P_DOBOZ')) { drawPiacGift(wrap || '', bow, x, y, u * 1.15); return; }   // karácsonybolt, játékbolt
  if (goods.length) piacRow(goods, x, y - 2 * u, u, 48); else ask();
}
function drawPiacWish(s, B, f, dark) {                   // a buborék ott, ahol nem darabokat kérnek: kép és rövid sorok; ami megvan, ✔-t kap
  if (s.o.bank) { drawBankWish(s, B, f, dark); return; }
  if (s.o.tema) { drawTemaWish(s, B, dark); return; }
  if (s.o.szolg) { drawSzolgWish(s, B, dark); return; }
  const o = s.o, L = o.fa ? [[`${PIAC_TREE_SAY[o.fa]} FENYŐT`], [`${PIAC_THING[o.foot][0]}PAL`]] : o.choco ? o.choco.map((k) => [PIAC_THING[k][0]]) : [[`${PIAC_THING[o.paint][0]}`], [PIAC_FURN[o.furn].say]];
  const done = o.furn ? [s.got.length > 1, s.got.length > 0] : L.map((_, i) => s.got.length > i), n = L.length, big = Math.max(13, Math.min(24, B.h * 0.13)), foot = B.y + B.h - 9, ph = B.h - n * (big + 4) - 18, x = B.x + B.w / 2;
  if (o.fa) { const u = Math.min(ph / 102, B.w / 100); drawPiacTree(o.fa, x, B.y + 8 + ph, u, o.foot, false); szL('#c0b49c', 2, [x - 46 * u, B.y + 8 + ph], [x - 46 * u, B.y + 8 + ph - 100 * u]); }   // mellette mérce: mennyire magas
  else if (o.choco) { const r = Math.min(ph, B.w * 0.6) * 0.46; ctx.save(); ctx.translate(x, B.y + 8 + ph / 2); drawPiacChoco(o.choco, r); ctx.restore(); } else drawPiacFurn(o.furn, o.paint, () => true, x, B.y + 8 + ph, Math.min(ph / 98, B.w / 110), false);
  L.forEach(([t], i) => { const y = foot - (n - 1 - i) * (big + 4); bizText(t, x, y, big, B.w - 44, dark); if (done[i]) bizText('✔', B.x + B.w - 13, y, Math.round(big * 0.9), 26, '#1f8a3a'); });
}
