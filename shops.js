'use strict';
// Kliens-modul (a game.js ELŐTT töltődik, közös globális tér): betöltéskor csak definiál; a game.js neveit csak a függvények használják, futás közben.
// ===== Saját boltok (ADR-0061): a BOLTSOR üzletei – megnyitod, és te szolgálod ki a vevőket =====
// A BOLTSOR (`'uzlet'` háztípus, településenként egy) bent kis üzleteket mutat (`bizLayout`). Minden településen külön boltok vannak (rows.js, ADR-0068); az élő soré:
// bizOwn[id] = a kiszolgált vevők száma (❤️; mentve: cica.shops + buildProgress().shops). A pult mögött: player.shop = { id, o (rendelés), got (amit eddig
// választott), sel, okT, badT, doneT, ovenT, pay }. A játék menetét EGY tiszta függvény adja: bizStage(o, got) → mit kérdez, mik a gombok, melyik jó.
// Nincs idő, nincs büntetés: rossz gombnál a jó villan fel. Új bolt: BIZ sor + bizOrder / bizStage ág + a termék rajza (drawBizProduct).
const BIZ = Object.freeze([
  { id: 'cukraszda', icon: '🧁', label: 'CUKRÁSZDA', color: '#e86a9a', fresh: ['tojas', 'tej', 'vaj'] },
  { id: 'allatorvos', icon: '🐶', label: 'ÁLLATORVOS', color: '#3fa7c4', fresh: ['repa'] },
  { id: 'pizzeria', icon: '🍕', label: 'PIZZÉRIA', color: '#d9503a', fresh: ['paradicsom'] },
  { id: 'burgeres', icon: '🍔', label: 'BURGERES', color: '#d98a2a', fresh: ['uborka', 'paradicsom'] },
  { id: 'viragbolt', icon: '💐', label: 'VIRÁGBOLT', color: '#8a5fc4', fresh: [] },
  { id: 'fagyizo', icon: '🍨', label: 'FAGYIZÓ', color: '#2fa89a', fresh: [], pay: 10 },   // pay: gombóconként ennyi (egy jégkrém is 10 Ft); új bolt mindig a sor VÉGÉRE: a rendelések a sorszámból jönnek
  { id: 'menhely', icon: '🐾', label: 'ÁLLATMENHELY', color: '#6f9a3c', fresh: [] },
  { id: 'fodrasz', icon: '💇', label: 'FODRÁSZAT', color: '#d0609a', fresh: [] },   // hair.js
  { id: 'jatszohaz', icon: '🧸', label: 'JÁTSZÓHÁZ', color: '#4a9ad8', fresh: [], pay: 100 },   // playhouse.js; gyerekenként
  { id: 'rendelo', icon: '🏥', label: 'RENDELŐ', color: '#d9534a', fresh: [], pay: 80 },   // clinic.js
  { id: 'fabrika', icon: '🔨', label: 'FABRIKA', color: '#b5793a', fresh: [], pay: 100 },   // fabrika.js
  { id: 'konyves', icon: '📚', label: 'KÖNYVESBOLT', color: '#2f7fb0', fresh: [], pay: 80 },   // konyv.js; darabonként
]);
const BIZ2 = Object.freeze([                              // a második boltsor (piac.js, ADR-0071); pay: egy darab / egység ára (a karácsonyboltban a díszé, a többi ennek 2–3-szorosa)
  { id: 'halbolt', icon: '🐟', label: 'HALBOLT', color: '#2f8fc4', fresh: [], pay: 100 },
  { id: 'fenyofa', icon: '🌲', label: 'FENYŐFABOLT', color: '#3f8a50', fresh: [], pay: 100 },
  { id: 'karacsony', icon: '🎄', label: 'KARÁCSONYBOLT', color: '#c0392b', fresh: [], pay: 100 },
  { id: 'csokibolt', icon: '🍫', label: 'CSOKIBOLT', color: '#8a5230', fresh: [], pay: 150 },
  { id: 'butorbolt', icon: '🛋️', label: 'BÚTORBOLT', color: '#d9a02a', fresh: [], pay: 300 },
  { id: 'jatekbolt', icon: '🎲', label: 'JÁTÉKBOLT', color: '#b05fc4', fresh: [], pay: 200 },
  { id: 'iskolaszer', icon: '🎒', label: 'ISKOLASZERBOLT', color: '#2fa89a', fresh: [], pay: 50 },
  { id: 'bank', icon: '🏦', label: 'BANK', color: '#4a7a9a', fresh: [], pay: 50 },   // bank.js (ADR-0072)
  { id: 'mosoda', icon: '🧺', label: 'MOSODA', color: '#3fa0b8', fresh: [], pay: 50 },   // innen szolg.js (ADR-0073)
  { id: 'szerviz', icon: '🔧', label: 'SZERVIZ', color: '#e07a2a', fresh: [], pay: 100 },
  { id: 'nyomozo', icon: '🔍', label: 'NYOMOZÓ', color: '#5a5a9a', fresh: [], pay: 100 },
  { id: 'posta', icon: '📮', label: 'POSTA', color: '#d98a1f', fresh: [], pay: 100 },   // temak.js (ADR-0074)
]);
const BIZ3 = Object.freeze([                              // művészet és divat (temak.js, ADR-0074)
  { id: 'ruhatervezo', icon: '👗', label: 'RUHATERVEZŐ', color: '#d95f9a', fresh: [], pay: 200 },
  { id: 'ekszeresz', icon: '💎', label: 'ÉKSZERÉSZ', color: '#4f9fc8', fresh: [], pay: 150 },
  { id: 'fotos', icon: '📸', label: 'FOTÓS', color: '#6a70a8', fresh: [], pay: 100 },
  { id: 'hangszer', icon: '🎵', label: 'HANGSZERBOLT', color: '#b5653a', fresh: [], pay: 150 },
  { id: 'fazekas', icon: '🏺', label: 'FAZEKAS', color: '#a8713c', fresh: [], pay: 100 },
]);
const BIZ4 = Object.freeze([                              // kaland és tudomány (temak.js, ADR-0074)
  { id: 'labor', icon: '🧪', label: 'LABOR', color: '#3fa86a', fresh: [], pay: 100 },
  { id: 'csillagda', icon: '🔭', label: 'CSILLAGVIZSGÁLÓ', color: '#4a4f9a', fresh: [], pay: 100 },
  { id: 'cirkusz', icon: '🎪', label: 'CIRKUSZ', color: '#d6453a', fresh: [], pay: 50 },   // jegyenként
  { id: 'szabadulo', icon: '🗝️', label: 'SZABADULÓSZOBA', color: '#7a5fa8', fresh: [], pay: 150 },
]);
const BIZ5 = Object.freeze([                              // jövő és űr (temak2.js, ADR-0075)
  { id: 'robot', icon: '🤖', label: 'ROBOTMŰHELY', color: '#5a7ab8', fresh: [], pay: 150 },
  { id: 'raketa', icon: '🚀', label: 'RAKÉTAÁLLOMÁS', color: '#d9603a', fresh: [], pay: 200 },
  { id: 'dron', icon: '🛸', label: 'DRÓNFUTÁR', color: '#3f9fb8', fresh: [], pay: 100 },
  { id: 'jatekkesz', icon: '🎮', label: 'JÁTÉKKÉSZÍTŐ', color: '#8a5fc4', fresh: [], pay: 150 },
  { id: 'idojaras', icon: '🌦️', label: 'IDŐJÁRÁS', color: '#4a90d0', fresh: [], pay: 100 },
]);
const BIZ6 = Object.freeze([                              // mesevilág (temak2.js, ADR-0075)
  { id: 'jelmez', icon: '👸', label: 'JELMEZBOLT', color: '#d0609a', fresh: [], pay: 150 },
  { id: 'varazs', icon: '🔮', label: 'VARÁZSBOLT', color: '#6a4fa8', fresh: [], pay: 150 },
  { id: 'sarkany', icon: '🐉', label: 'SÁRKÁNYÓVODA', color: '#3f9a5a', fresh: [], pay: 100 },
  { id: 'kastely', icon: '🏰', label: 'MESEKASTÉLY', color: '#a87ac8', fresh: [], pay: 200 },
  { id: 'tunder', icon: '🧚', label: 'TÜNDÉRKERT', color: '#6fae4a', fresh: [], pay: 100 },
]);
const BIZ7 = Object.freeze([                              // múzeumok (temak2.js, ADR-0075)
  { id: 'dino', icon: '🦕', label: 'DÍNÓMÚZEUM', color: '#9a7a3c', fresh: [], pay: 150 },
  { id: 'kincs', icon: '🗺️', label: 'KINCSKERESŐ', color: '#c8903a', fresh: [], pay: 150 },
  { id: 'keptar', icon: '🖼️', label: 'KÉPTÁR', color: '#b0604a', fresh: [], pay: 100 },
  { id: 'babszinhaz', icon: '🎭', label: 'BÁBSZÍNHÁZ', color: '#b8344a', fresh: [], pay: 100 },
  { id: 'mozi', icon: '🎬', label: 'MOZI', color: '#4a5068', fresh: [], pay: 100 },
]);
const BIZ8 = Object.freeze([                              // kemping és túra (tura.js, ADR-0076)
  { id: 'turabolt', icon: '⛺', label: 'TÚRABOLT', color: '#4f8a4a', fresh: [], pay: 150 },
]);
const BIZ_ALL = Object.freeze([...BIZ, ...BIZ2, ...BIZ3, ...BIZ4, ...BIZ5, ...BIZ6, ...BIZ7, ...BIZ8]);   // minden bolt; új bolt ITT mindig a VÉGÉRE (egy korábbi sor későbbi bővítését külön, a végére kell fűzni): a rendelés (bizOrder) és a díszek mentése (packSzep) a sorszámból jön
const BIZ_SLOTS = 12;                                    // ennyi hely van egy soron; ahol nincs bolt: „HAMAROSAN NYITUNK”
const BIZ_PRICE = Object.freeze([200, 500, 900, 1400, 2000, 2700, 3500, 4500, 5500, 6500, 7500, 8500]);   // az 1., 2., … bolt ára (mindegy, melyiket nyitja előbb)
const BIZ_STARS = Object.freeze([5, 15, 30]);                   // ennyi ❤️-nél új dísz kerül a boltba, és (az első kettőnél) kicsit nagyobb a rendelés
const BIZ_PAY = 40, BIZ_WISH = 10, BIZ_DONE_T = 2.4, BIZ_OVEN_T = 2.8, BIZ_TAP_T = 0.35, BIZ_REACH = 44, BIZ_MAX = 99999;
const bizOwn = {};
const bizOf = (id) => BIZ_ALL.find((b) => b.id === id);
const bizHas = (id) => hasOwn(bizOwn, id);
const bizCount = () => BIZ_ALL.filter((b) => bizHas(b.id)).length;
const bizPrice = (id) => priceOwn(id, 'open') ?? BIZ_PRICE[Math.min(bizCount(), BIZ_PRICE.length - 1)];   // a megnyitás ára: az ÁRLISTÁN átírt (ADR-0064), különben sorban egyre drágább
const bizPay = (id) => priceOwn(id, 'pay') ?? bizOf(id).pay ?? BIZ_PAY;   // amit egy vevő fizet: az átírt ár vagy az alapár
const bizLevel = (hearts) => BIZ_STARS.filter((n) => hearts >= n).length;   // 0..3
function cleanBiz(o) {                                   // tisztított betöltés: csak ismert bolt, véges egész darabszám
  const out = {}; if (o && typeof o === 'object' && !Array.isArray(o)) for (const b of BIZ_ALL) if (hasOwn(o, b.id) && Number.isSafeInteger(o[b.id]) && o[b.id] >= 0) out[b.id] = Math.min(o[b.id], BIZ_MAX);
  return out;
}
function packBiz() { const o = { ...bizOwn }, arak = packPrices(); if (fab.shelf.length) o.polc = packFab(); if (konyv.shelf.length) o.konyv = packKonyv(); if (arak) o.arak = arak; const disz = packSzep(); if (disz) o.disz = disz; return packRows(o); }   // a mentett alak: a szívek, a FABRIKA és a KÖNYVESBOLT polca és az átírt árak
function applyBiz(o) { playRoom = null; applyPrices(o && typeof o === 'object' ? o.arak : null); fab = cleanFab(o && typeof o === 'object' ? o.polc : null); konyv = cleanKonyv(o && typeof o === 'object' ? o.konyv : null); szep = cleanSzep(o && typeof o === 'object' ? o.disz : null); for (const k of Object.keys(bizOwn)) delete bizOwn[k]; Object.assign(bizOwn, cleanBiz(o)); applyRows(o); }
function openBiz(id) {                                   // egy bolt megnyitása: { ok, msg }
  const b = bizOf(id), price = bizPrice(id); if (!b || bizHas(id) || !rowShops().includes(b)) return { ok: false, msg: '' };
  if (rowBlock()) { soundPlay('hibas'); return { ok: false, msg: `ELŐBB LEGYEN MEG MINDEN BOLT ITT: ${rowName(rowBlock())}` }; }   // ADR-0068
  if (!(player.money >= price)) { soundPlay('hibas'); return { ok: false, msg: `GYŰJTS MÉG ${price - player.money} Ft-OT` }; }
  player.money -= price; bizOwn[id] = 0; rowPin(); saveEconomy(); soundPlay('vasarlas'); return { ok: true, msg: `KINYITOTT: ${b.label}!` };
}

// ---- a BOLTSOR belseje: hat üzlet fent, hat lent, egy elrendezés-forrásból (rajz, E, súgó) ----
function bizLayout(rw, rh) {
  const side = rw >= 900 ? SZEP_WING : 0, cw = (rw - 20 - 2 * side) / 6, w = Math.min(190, cw - 8), h = rh * 0.3;
  const L = rowShops(); return { units: Array.from({ length: BIZ_SLOTS }, (_, i) => ({ i, id: L[i] ? L[i].id : '', x: 10 + side + cw * (i % 6 + 0.5), y: rh * (i < 6 ? 0.22 : 0.66), w, h })), exit: { x: rw / 2, y: rh - 10 } };
}
function bizTarget(r, px, py) {                          // a legközelebbi üzlet, ha elég közel van
  let best = null; for (const z of bizLayout(r.rw, r.rh).units) { const d = edgeDist(z, px, py); if (d <= BIZ_REACH && (!best || d < best.d)) best = { id: z.id, i: z.i, d }; }
  return best;
}
function bizAct(r) {                                     // E az üzletnél: a sajátba belép, a többinél a nyitás kérdése; igaz, ha történt valami
  const t = bizTarget(r, player.ix, player.iy); if (!t) return false; if (!t.id) { showMsg('HAMAROSAN NYITUNK!'); return true; }
  if (t.id === 'bank' && bizHas(t.id)) { openBank(); return true; }   // pult vagy a saját pénze
  if (t.id === 'turabolt' && bizHas(t.id)) { openTura(); return true; }   // pult vagy a saját felszerelés
  if (bizHas(t.id)) { enterBiz(t.id); return true; }
  if (rowBlock()) { showMsg(openBiz(t.id).msg); return true; }
  openList('nyitas', bizOf(t.id).label, [{ id: t.id, label: 'KINYITOM', price: bizPrice(t.id) }, { id: '', label: 'BEZÁR' }]); return true;   // a BEZÁR soron indul, mint a többi vásárlós lista: a dupla E nem vesz boltot
}

// ---- a rendelés és a menete (tiszta függvények) ----
const BIZ_THING = Object.freeze({                        // gomb → [ikon, SZÓ]; az ikon nélkülieket a drawBizThing rajzolja
  MUFFIN: ['🧁', 'MUFFIN'], TORTA: ['🎂', 'TORTA'], FANK: ['🍩', 'FÁNK'], EPRES: ['🍓', 'EPER'], CSOKIS: ['🍫', 'CSOKI'], VANILIAS: ['🍦', 'VANÍLIA'],
  CUKORKA: ['🍬', 'CUKORKA'], CSILLAG: ['⭐', 'CSILLAG'], SZIV: ['💗', 'SZÍV'], GYERTYA: ['🕯️', 'GYERTYA'], CSERESZNYE: ['🍒', 'MEGGY'], ZASZLO: ['🎀', 'MASNI'],
  FEJ: ['', 'FEJ'], HAS: ['', 'HAS'], MANCS: ['🐾', 'MANCS'], BOROGATAS: ['', 'BOROGATÁS'], TEA: ['🍵', 'TEA'], KOTES: ['', 'KÖTÉS'], SIMI: ['🤗', 'SIMOGATÁS'],
  TESZTA: ['', 'TÉSZTA'], SZOSZ: ['', 'SZÓSZ'], SAJT: ['🧀', 'SAJT'], GOMBA: ['', 'GOMBA'], PARADICSOM: ['', 'PARADICSOM'], SZALAMI: ['', 'SZALÁMI'], KUKORICA: ['🌽', 'KUKORICA'], SUTO: ['🔥', 'SÜTÉS'],
  ALJA: ['', 'ALJA'], HUS: ['', 'HÚS'], SAJTLAP: ['', 'SAJT'], SALATA: ['', 'SALÁTA'], PARAKARIKA: ['', 'PARADICSOM'], TETO: ['', 'TETEJE'],
  PIROS: ['', 'PIROS'], SARGA: ['', 'SÁRGA'], LILA: ['', 'LILA'], FEHER: ['', 'FEHÉR'], RMASNI: ['', 'RÓZSASZÍN'], KMASNI: ['', 'KÉK'],
  FAGYI: ['', 'FAGYI'], JEGKREM: ['', 'JÉGKRÉM'], TOLCSER: ['', 'SIMA'], CSOKITOLCSER: ['', 'CSOKIS'],
  JBANAN: ['', 'BANÁN'], JVANILIA: ['', 'VANÍLIA'], JCSOKI: ['', 'CSOKI'], GEPER: ['', 'EPER'], GCSOKI: ['', 'CSOKI'], GCSERESZNYE: ['', 'CSERESZNYE'], GVANILIA: ['', 'VANÍLIA'],
  FARKAS: ['', 'SÖRÉNYES FARKAS'], NYUL: ['', 'NYÚL'], KUTYA: ['', 'KUTYA'], MACSKA: ['', 'MACSKA'], KAPIBARA: ['', 'KAPIBARA'], HORCSOG: ['', 'HÖRCSÖG'], TENGERIMALAC: ['', 'TENGERIMALAC'], GEKKO: ['', 'GEKKÓ'], TEKNOS: ['', 'TEKNŐS'],
  GYUMOLCS: ['🍇', 'GYÜMÖLCS'], PLED: ['', 'TAKARÓ'], REPA: ['🥕', 'RÉPA'], SZENA: ['', 'SZÉNA'], CSONT: ['🦴', 'CSONT'], PORAZ: ['', 'PÓRÁZ'], GOMBOLYAG: ['🧶', 'GOMBOLYAG'], HAL: ['🐟', 'HAL'], MEDENCE: ['', 'MEDENCE'], NARANCS: ['🍊', 'NARANCS'],
  KEREK: ['', 'KERÉK'], MAG: ['🌻', 'NAPRAFORGÓ'], HAZIKO: ['', 'HÁZIKÓ'], UBORKA: ['🥒', 'UBORKA'], LAMPA: ['', 'LÁMPA'], TUCSOK: ['🦗', 'TÜCSÖK'], SALATALEVEL: ['🥬', 'SALÁTA'], KO: ['', 'NAPOZÓKŐ'],
  SAMPON: ['🧴', 'SAMPON'], ZUHANY: ['🚿', 'ZUHANY'], OLLO: ['✂️', 'OLLÓ'], FESU: ['', 'FÉSŰ'], GUMI: ['', 'HAJGUMI'], BOROTVA: ['', 'BOROTVA'], HAJNYIRO: ['', 'HAJNYÍRÓ'], SUTOVAS: ['', 'HAJSÜTŐ'], VIRAG: ['🌸', 'VIRÁG'], TUKOR: ['', 'TÜKÖR'],
  BEHOZOM: ['👋', 'GYERE BE!'], ETEL: ['🍌', 'ENNIVALÓ'], ITAL: ['🍼', 'INNIVALÓ'], ALVAS: ['🛏️', 'ALVÁS'], KACSA: ['', 'GUMIKACSA'], CUMI: ['', 'CUMI'], SEGIT: ['🤝', 'SEGÍTEK'],
  LAZMERO: ['🌡️', 'LÁZMÉRŐ'], VERVETEL: ['', 'VÉRVÉTEL'], OLTAS: ['', 'OLTÁS'], LAMPA_O: ['', 'LÁMPA'], FULTUKOR: ['', 'FÜLTÜKÖR'], SPATULA: ['', 'SPATULA'], FONENDO: ['', 'HALLGATÓ'], TAPINTAS: ['✋', 'TAPINTÁS'], RONTGEN: ['', 'RÖNTGEN'], FOGTUKOR: ['', 'FOGTÜKÖR'],
  SZEMCSEPP: ['', 'SZEMCSEPP'], FULCSEPP: ['', 'FÜLCSEPP'], TOROKSPRAY: ['', 'TOROKSPRAY'], ORRSPRAY: ['', 'ORRSPRAY'], MELEGITO: ['', 'MELEGÍTŐ'], KREM: ['', 'KRÉM'], ZSEBKENDO: ['', 'ZSEBKENDŐ'], PIHENES: ['', 'PIHENÉS'], FURO: ['', 'FÚRÓ'], TOMES: ['', 'TÖMÉS'], GIPSZ: ['', 'GIPSZ'],
  GFEHER: ['', 'FEHÉR'], GPIROS: ['', 'PIROS'], GKEK: ['', 'KÉK'], GROZSA: ['', 'RÓZSASZÍN'], MATRICA: ['🌟', 'MATRICA'],
  KARACSONY: ['🎄', 'KARÁCSONY'], SZULINAP: ['🎂', 'SZÜLINAP'], HUSVET: ['🐣', 'HÚSVÉT'], NYITAS: ['🔔', 'NYITÁS'], POLCRA: ['🖐️', 'A POLCRA'], KESZITEM: ['🔨', 'ELKÉSZÍTEM'],
  FENYO: ['', 'FENYŐ'], FCSILLAG: ['', 'CSILLAG'], ANGYAL: ['', 'ANGYAL'], HOEMBER: ['', 'HÓEMBER'], FTORTA: ['', 'TORTA'], LUFI: ['', 'LUFI'], FSZIV: ['', 'SZÍV'], SZAM: ['', 'HETES'], NYUSZI: ['', 'NYUSZI'], FTOJAS: ['', 'TOJÁS'], CSIBE: ['', 'CSIBE'], BARANY: ['', 'BÁRÁNY'],
  FNATUR: ['', 'NATÚR'], FFEHER: ['', 'FEHÉR'], FPIROS: ['', 'PIROS'], FSARGA: ['', 'SÁRGA'], FZOLD: ['', 'ZÖLD'], FROZSA: ['', 'RÓZSASZÍN'],
  AD: ['🤲', 'ODAADOM'], FRISS: ['⭐', 'FRISS'],
});
const BIZ_FORM = ['MUFFIN', 'TORTA', 'FANK'], BIZ_CREAM = ['EPRES', 'CSOKIS', 'VANILIAS'], BIZ_SPRINKLE = ['CUKORKA', 'CSILLAG', 'SZIV'], BIZ_TOP = ['GYERTYA', 'CSERESZNYE', 'ZASZLO'];
const BIZ_SPOT = ['FEJ', 'HAS', 'MANCS'], BIZ_CURE = { FEJ: 'BOROGATAS', HAS: 'TEA', MANCS: 'KOTES' }, BIZ_CURES = ['BOROGATAS', 'TEA', 'KOTES'];
const BIZ_BASE = ['TESZTA', 'SZOSZ', 'SAJT'], BIZ_BASE_ASK = ['NYÚJTSD KI A TÉSZTÁT!', 'KEND RÁ A SZÓSZT!', 'SZÓRD RÁ A SAJTOT!'];   // a pizza alapja, ebben a sorrendben
const BIZ_PIZZA = ['GOMBA', 'PARADICSOM', 'SZALAMI', 'KUKORICA'], BIZ_BURGER = ['HUS', 'SAJTLAP', 'SALATA', 'PARAKARIKA'], BIZ_STACK = ['ALJA', ...BIZ_BURGER, 'TETO'];
const BIZ_FLOWER = ['PIROS', 'SARGA', 'LILA', 'FEHER'], BIZ_BOW = ['RMASNI', 'KMASNI'], BIZ_PETS = ['kutya', 'cica', 'nyuszi', 'maci'];
const BIZ_ICE = ['FAGYI', 'JEGKREM'], BIZ_CONE = ['TOLCSER', 'CSOKITOLCSER'], BIZ_LOLLY = ['JBANAN', 'JVANILIA', 'JCSOKI'], BIZ_SCOOP = ['GEPER', 'GCSOKI', 'GCSERESZNYE', 'GVANILIA'];   // fagyizó: fagyi (tölcsér + gombócok) vagy jégkrém (egy íz vagy keverve)
// állatmenhely: állat → { say: a kért állat tárgyesetben, own: a két hozzá illő holmi, also: ami szintén illene hozzá, ezért nem kerül a gombok közé }; a holmik tárgyesete: BIZ_THINGS_SAY
const BIZ_ADOPT = Object.freeze({
  KUTYA: { say: 'KUTYÁT', own: ['CSONT', 'PORAZ'], also: ['PLED', 'HAZIKO'] }, MACSKA: { say: 'MACSKÁT', own: ['GOMBOLYAG', 'HAL'], also: ['PLED', 'HAZIKO', 'PORAZ'] }, NYUL: { say: 'NYULAT', own: ['REPA', 'SZENA'], also: ['SALATALEVEL', 'UBORKA', 'HAZIKO', 'PLED', 'GYUMOLCS'] },
  HORCSOG: { say: 'HÖRCSÖGÖT', own: ['KEREK', 'MAG'], also: ['HAZIKO', 'SZENA', 'REPA', 'UBORKA', 'SALATALEVEL', 'GYUMOLCS'] }, TENGERIMALAC: { say: 'TENGERIMALACOT', own: ['HAZIKO', 'UBORKA'], also: ['SZENA', 'REPA', 'SALATALEVEL', 'GYUMOLCS', 'PLED', 'NARANCS'] }, TEKNOS: { say: 'TEKNŐST', own: ['SALATALEVEL', 'KO'], also: ['LAMPA', 'UBORKA', 'MEDENCE', 'REPA', 'GYUMOLCS', 'HAZIKO'] },
  GEKKO: { say: 'GEKKÓT', own: ['LAMPA', 'TUCSOK'], also: ['KO', 'GYUMOLCS', 'HAZIKO'] }, KAPIBARA: { say: 'KAPIBARÁT', own: ['MEDENCE', 'NARANCS'], also: ['UBORKA', 'SALATALEVEL', 'REPA', 'SZENA', 'GYUMOLCS', 'HAL'] }, FARKAS: { say: 'SÖRÉNYES FARKAST', own: ['GYUMOLCS', 'PLED'], also: ['NARANCS', 'CSONT', 'PORAZ', 'HAL', 'HAZIKO'] },
});
const BIZ_ADOPT_KEYS = Object.keys(BIZ_ADOPT), BIZ_ADOPT_THINGS = BIZ_ADOPT_KEYS.flatMap((k) => BIZ_ADOPT[k].own);
const BIZ_THINGS_SAY = { CSONT: 'CSONTOT', PORAZ: 'PÓRÁZT', GOMBOLYAG: 'GOMBOLYAGOT', HAL: 'HALAT', REPA: 'RÉPÁT', SZENA: 'SZÉNÁT', KEREK: 'KEREKET', MAG: 'NAPRAFORGÓT', HAZIKO: 'HÁZIKÓT', UBORKA: 'UBORKÁT', SALATALEVEL: 'SALÁTÁT', KO: 'NAPOZÓKÖVET', LAMPA: 'LÁMPÁT', TUCSOK: 'TÜCSKÖT', MEDENCE: 'MEDENCÉT', NARANCS: 'NARANCSOT', GYUMOLCS: 'GYÜMÖLCSÖT', PLED: 'TAKARÓT' };
const BIZ_PATTERN_SHOWN = 4;                             // a mintasorból ennyi virág áll előre
function bizOrder(id, n) {                               // az n. vevő (n = az eddigi ❤️): mindig ugyanaz, ezért kilépve sem változik
  const s = BIZ_ALL.findIndex((b) => b.id === id) * 1000, rnd = (k) => rand01(n + 1, s + k, 611), pick = (L, k) => L[Math.floor(rnd(k) * L.length) % L.length], lv = Math.min(2, bizLevel(n));
  const mix = (L, k) => L.map((v, i) => [rnd(k + i), v]).sort((a, b) => a[0] - b[0]).map((q) => q[1]);
  const o = { id, n, lv, who: Math.floor(rnd(1) * 8), hat: rnd(2) < 0.4 };
  if (id === 'cukraszda') return { ...o, wish: pick(BIZ_CREAM, 3) };
  if (id === 'allatorvos') return { ...o, pet: BIZ_PETS[n % BIZ_PETS.length], hurt: mix(BIZ_SPOT, 3).slice(0, lv ? 2 : 1) };
  if (id === 'pizzeria') { const need = {}; mix(BIZ_PIZZA, 3).slice(0, lv ? 3 : 2).forEach((k, i) => { need[k] = 1 + Math.floor(rnd(10 + i) * (lv > 1 ? 4 : 3)); }); return { ...o, need }; }
  if (id === 'burgeres') { const mid = ['HUS', ...mix(BIZ_BURGER.slice(1), 3).slice(0, 1 + lv)]; return { ...o, stack: ['ALJA', ...mix(mid, 20), 'TETO'] }; }
  if (!BIZ.some((b) => b.id === id)) return piacOrder(o, n, s); if (id === 'fodrasz') return hairOrder(o, n, s); if (id === 'jatszohaz') return o; if (id === 'rendelo') return clinicOrder(o, n, s); if (id === 'fabrika') return fabOrder(o, n, s); if (id === 'konyves') return konyvOrder(o, n, s);
  if (id === 'menhely') {                                // kilenc vevőnként mind a kilenc állat sorra kerül; négy gomb közt kell megtalálni; öt szívtől mindkét holmit kérik
    const turn = Math.floor(n / 9), round = (q) => BIZ_ADOPT_KEYS.map((k, i) => [rand01(q + 1, s + i, 612), k]).sort((a, b) => a[0] - b[0]).map((e) => e[1]), seq = round(turn);
    if (turn && round(turn - 1)[8] === seq[0]) [seq[0], seq[1]] = [seq[1], seq[0]];   // két egymás utáni vevő ne kérje ugyanazt az állatot
    const pet = seq[n % 9], { own, also } = BIZ_ADOPT[pet];
    const want = lv ? mix(own, 3) : [pick(own, 3)], near = (all, ok, m, k) => mix([...ok, ...mix(all.filter((q) => !ok.includes(q)), k).slice(0, m - ok.length)], k + 30);
    return { ...o, adopt: pet, want, pets: near(BIZ_ADOPT_KEYS, [pet], 4, 40), things: near(BIZ_ADOPT_THINGS.filter((q) => want.includes(q) || !(own.includes(q) || also.includes(q))), want, 4, 100) };
  }
  if (id === 'fagyizo') {                                // felváltva fagyi és jégkrém, sima és csokis tölcsér, egy íz és kevert (így már az első vevőknél minden előjön); a szívekkel több gombóc, illetve több kevert íz
    if (n % 2) return { ...o, ice: 'JEGKREM', mix: mix(BIZ_LOLLY, 3).slice(0, lv > 1 ? 1 + Math.floor(rnd(9) * 3) : 1 + (n >> 1) % 2) };
    return { ...o, ice: 'FAGYI', cone: BIZ_CONE[(n >> 1) % 2], scoops: Array.from({ length: 1 + Math.floor(rnd(10) * (lv ? 3 : 2)) }, (_, i) => pick(BIZ_SCOOP, 11 + i)) };
  }
  const c = mix(BIZ_FLOWER, 3), bow = pick(BIZ_BOW, 9);
  if (n % 2) { const len = lv > 1 ? 3 : 2; return { ...o, bow, seq: Array.from({ length: 6 }, (_, i) => c[i % len]) }; }   // minden második vevő mintasort kér
  const need = {}; c.slice(0, lv ? 3 : 2).forEach((k, i) => { need[k] = 1 + Math.floor(rnd(10 + i) * 3); }); return { ...o, bow, need };
}
const bizLeft = (need, got) => Object.keys(need).filter((k) => got.filter((g) => g === k).length < need[k]);
const bizNeedN = (need) => Object.values(need).reduce((a, b) => a + b, 0);
// a következő lépés: { ask, opts (gombok), ok (elfogadott gombok), end (igaz: kész, át lehet adni) }
function bizStage(o, got) {
  if (o.lep) return piacStage(o, got); if (o.task) return learnStage(o, got);   // a második sor boltjai (piac.js); gondolkodós rendelés (learn.js)
  const g = got.length, end = { ask: 'KÉSZ! ADD ODA!', opts: ['AD'], ok: ['AD'], end: true };
  if (o.id === 'cukraszda') { const L = [['MIT SÜTÜNK?', BIZ_FORM], ['MILYEN KRÉM?', BIZ_CREAM], ['MIT SZÓRUNK RÁ?', BIZ_SPRINKLE], ['MI LEGYEN A TETEJÉN?', BIZ_TOP]][g]; return L ? { ask: L[0], opts: L[1], ok: L[1] } : end; }   // minden süti jó
  if (o.id === 'allatorvos') {
    const i = Math.floor(g / 2), h = o.hurt[i];
    return !h ? { ...end, ask: 'MEGGYÓGYULT! SIMOGASD MEG!', opts: ['SIMI'], ok: ['SIMI'] } : g % 2 === 0 ? { ask: 'HOL FÁJ?', opts: BIZ_SPOT, ok: [h] } : { ask: 'MIT KAPJON?', opts: BIZ_CURES, ok: [BIZ_CURE[h]] };
  }
  if (o.id === 'pizzeria') { if (g < BIZ_BASE.length) return { ask: BIZ_BASE_ASK[g], opts: BIZ_BASE, ok: [BIZ_BASE[g]] }; if (got.includes('SUTO')) return end; const left = bizLeft(o.need, got); return { ask: left.length ? 'TEDD RÁ, AMIT KÉR!' : 'MEHET A KEMENCÉBE!', opts: [...BIZ_PIZZA, 'SUTO'], ok: left.length ? left : ['SUTO'] }; }
  if (o.id === 'burgeres') return g < o.stack.length ? { ask: g ? 'MI JÖN RÁ?' : 'ALULRÓL KEZDJÜK!', opts: BIZ_STACK, ok: [o.stack[g]] } : end;
  if (o.id === 'fodrasz') return hairStage(o, got); if (o.id === 'jatszohaz') return playStage(); if (o.id === 'rendelo') return clinicStage(o, got); if (o.id === 'fabrika') return fabStage(o, got); if (o.id === 'konyves') return konyvStage(o, got);
  if (o.id === 'menhely') {
    if (!g) return { ask: 'MELYIK ÁLLATOT KÉRI?', opts: o.pets, ok: [o.adopt] };
    const left = o.want.filter((k) => !got.includes(k)); return left.length ? { ask: g > 1 ? 'MIT KÉR MÉG HOZZÁ?' : 'MIT KÉR HOZZÁ?', opts: o.things, ok: left } : { ...end, ask: 'MEHET AZ ÚJ OTTHONÁBA!' };
  }
  if (o.id === 'fagyizo') {
    if (!g) return { ask: 'FAGYIT VAGY JÉGKRÉMET KÉR?', opts: BIZ_ICE, ok: [o.ice] };
    if (o.ice === 'JEGKREM') { const left = o.mix.filter((k) => !got.includes(k)); return left.length ? { ask: g > 1 ? 'KEVERD HOZZÁ A MÁSIKAT!' : 'MILYEN ÍZŰ LEGYEN?', opts: BIZ_LOLLY, ok: left } : end; }
    return g === 1 ? { ask: 'MILYEN TÖLCSÉRT KÉR?', opts: BIZ_CONE, ok: [o.cone] } : g - 2 < o.scoops.length ? { ask: g > 2 ? 'JÖHET MÉG EGY GOMBÓC!' : 'MILYEN FAGYIT KÉR?', opts: BIZ_SCOOP, ok: [o.scoops[g - 2]] } : end;
  }
  if (o.seq) { const i = BIZ_PATTERN_SHOWN + g; if (i < o.seq.length) return { ask: 'MI JÖN A SORBAN?', opts: BIZ_FLOWER, ok: [o.seq[i]] }; }
  else { const left = bizLeft(o.need, got); if (left.length) return { ask: 'SZEDD ÖSSZE A CSOKROT!', opts: BIZ_FLOWER, ok: left }; }
  return got.some((k) => BIZ_BOW.includes(k)) ? end : { ask: 'MILYEN MASNIT KÉR?', opts: BIZ_BOW, ok: [o.bow] };
}
const bizFresh = (id) => { const have = carried(); return bizOf(id).fresh.find((k) => have[k] > 0) || ''; };   // a tanyáról hozott alapanyag (nem kötelező): több pénz jár érte
const bizBonus = (food) => FOODS[food].price - 10;       // több, mint amennyiért a bolt átveszi, de kevesebb, mint amennyiért árulja
const bizNow = (s) => (s.cash ? cashStage(s.cash) : bizStage(s.o, s.got));   // ami most látszik: a rendelés lépése vagy a pénztár
function bizOpts(s) { const st = bizNow(s); return st.end && bizFresh(s.id) ? [...st.opts, 'FRISS'] : st.opts; }

// ---- a pult mögött ----
function bizNext(s) { Object.assign(s, { o: learnOrder(bizOrder(s.id, bizOwn[s.id])), cash: null, miss: 0, err: 0, got: [], sel: 0, t0: time, actW: wallNow(), okT: -Infinity, badT: -Infinity, doneT: -Infinity, ovenT: -Infinity, rung: false, pay: 0, like: false, deco: false, work: null }); if (s.o.day !== 'reggel' && s.id !== 'jatszohaz') soundCome(s, time - s.newT < 0.01 ? 0.9 : 0.1); }
function enterBiz(id, fresh = false) { navClear(); if (id === 'jatszohaz' && !playRoom) playRoom = playNew(); player.shop = { id, newT: fresh ? time : -Infinity }; if (fresh) soundPlay('nyitas', 0.35); bizNext(player.shop); }
function leaveBiz() { player.shop = null; }
const bizBusy = (s) => !bizOver(s, s.doneT, BIZ_DONE_T) || !bizOver(s, s.ovenT, BIZ_OVEN_T);
// egy jó választás / új vevő után rövid ideig nem fogad gombot: a dupla koppintás ne lépjen kettőt
const wallNow = () => Date.now();
// a játék órája (time) mellett a gép órája is számít (s.actW: az utolsó jó gomb vagy új vevő ideje): ha a kép nagyon lassú vagy a time nem halad, a gombok akkor is időben kinyílnak
const bizOver = (s, t, T) => time - t >= T || wallNow() - s.actW >= T * 1000;
const bizSoon = (s) => !bizOver(s, Math.max(s.okT, s.t0), BIZ_TAP_T);
const tapLog = [];                                       // az utolsó bolti érintések a súgó naplójához (ADR-0070 utáni hibakeresés; nem mentett, nem küldött)
const rawN = { pointerdown: 0, pointerup: 0, pointercancel: 0, touchstart: 0, touchend: 0, touchcancel: 0 }; let rawLate = 0; Object.defineProperty(rawN, 'más', { value: 0, writable: true });   // nyers érintések a boltban: megérkezik-e egyáltalán, és a vászonra-e
function tapNote(txt) { tapLog.push(txt); if (tapLog.length > 24) tapLog.shift(); }
function bizTick() { const s = player.shop; if (s && s.ovenT > -Infinity && !s.rung && bizOver(s, s.ovenT, BIZ_OVEN_T)) { s.rung = true; soundPlay('ding'); } if (s && s.doneT > -Infinity && bizOver(s, s.doneT, BIZ_DONE_T)) bizNext(s); if (s && s.o) soundIdle(s); }   // jön a következő vevő
function bizPick(k) {                                    // egy gomb megnyomása a hangjával együtt; igaz, ha jó volt
  const s = player.shop, was = s && s.o ? { o: s.o, cash: s.cash, task: s.id !== 'jatszohaz' && (learnOn(s) || !!bizNow(s).think) } : {}, ok = bizPress(k); if (s && ok) { s.actW = wallNow(); redrawNow(); } if (s) soundPick(s, k, ok, was); return ok;
}
function bizPress(k) {
  const s = player.shop; if (!s || bizBusy(s) || bizSoon(s)) return false; if (s.doneT > -Infinity) { bizTick(); return false; }   // a régi gomb ne az épp belépő vevőnél számítson
  if (s.id === 'jatszohaz') return playPick(k); bizTick(); if (s.cash) return s.doneT > -Infinity ? false : cashPick(s, k);
  const st = bizStage(s.o, s.got);
  if (s.id === 'fabrika' && st.ok.includes(k) && fabAct(s, k)) return true; if (s.id === 'konyves' && st.ok.includes(k) && konyvAct(s, k)) return true;
  if (st.end) { if (k === 'FRISS' ? !bizFresh(s.id) : !st.ok.includes(k)) return false; const food = k === 'FRISS' ? bizFresh(s.id) : ''; if (!cashStart(s, food)) bizServe(food); return true; }
  if (!st.ok.includes(k)) { learnMiss(s); return false; }
  s.miss = 0; const old = st.opts, w0 = k === 'KESZ' ? s.work : null; s.got.push(k); s.okT = time; s.badT = -Infinity; if (k === 'SUTO') s.ovenT = time; if (hairWork(s)) { hairStart(s, hairWork(s)); if (w0) Object.assign(s.work, { x: w0.x, y: w0.y, on: w0.on, pid: w0.pid, pp: w0.pp }); }   // szerszám után rögtön szerszám: a lent tartott ujj viszi tovább
  if (bizStage(s.o, s.got).opts !== old && !old.includes('SUTO')) s.sel = 0; if (k === 'SUTO') s.sel = 0;
  return true;
}
function bizSum(s, food) {                              // mennyit fizet ez a vevő
  const like = s.id === 'cukraszda' && s.got.includes(s.o.wish);
  return bizOf(s.id).pay ? bizPay(s.id) * (s.o.db || (s.o.scoops ? s.o.scoops.length : 1)) : bizPay(s.id) + 10 * s.o.lv + (like ? BIZ_WISH : 0) + (food ? bizBonus(food) : 0);
}
function bizServe(food) {
  const s = player.shop; if (food && !takeCarried(food)) food = '';
  s.like = s.id === 'cukraszda' && s.got.includes(s.o.wish); s.pay = bizSum(s, food); if (learnOn(s)) learnDone(s.cash ? 'penztar' : s.id, s.err);
  player.money = Math.min(MONEY_MAX, player.money + s.pay); if (s.id === 'fabrika') fabSold(s); if (s.id === 'konyves') konyvSold(s); const a = bizLevel(bizOwn[s.id]); bizOwn[s.id] = Math.min(BIZ_MAX, bizOwn[s.id] + 1);
  s.deco = bizLevel(bizOwn[s.id]) > a; s.food = food; s.doneT = time; s.sel = 0; saveEconomy();
}
function bizConfirm() { const s = player.shop, L = bizOpts(s); if (hairWork(s)) return; if (playFree(s)) { playUse(); return; } if (s.sel >= L.length) { soundPlay('ajto'); leaveBiz(); return; } bizPick(L[s.sel]); }
function bizNav(d) { if (hairWork(player.shop) || playFree(player.shop)) return; const s = player.shop, n = bizOpts(s).length + 1; s.sel = (Math.min(s.sel, n - 1) + (d < 0 ? n - 1 : 1)) % n; soundPlay('lep'); }   // a gombok után a KI következik
// a kép elrendezése (rajz + koppintás): gombsor alul (érintős módban jobbra az E-gomb helye szabad), felette a kérdés, a pult és a KI gomb
function bizRight(w) {                                   // jobbra ennyi hely marad szabadon: az E-gomb tényleges helye (bevágásos telefonon beljebb áll)
  if (!touchMode) return 10; const e = typeof document !== 'undefined' && document.getElementById ? document.getElementById('eBtn') : null, q = e && e.getBoundingClientRect ? e.getBoundingClientRect() : null;
  return q && q.width > 0 ? Math.max(112, Math.min(w * 0.35, w - q.left + 12)) : 112;
}
function bizView(w, h, n, right = bizRight(w)) {
  const inset = touchMode ? right - 112 : 0, x0 = 10 + inset, uw = w - x0 - right, g = 6, bh = Math.max(66, Math.min(130, h * 0.24)), bw = Math.min(150, (uw - g * (n - 1)) / n), bx = x0 + (uw - n * bw - (n - 1) * g) / 2, y = h - bh - 10;
  const ask = y - 34, cy = Math.min(h * 0.62, ask - 14);
  return { btn: Array.from({ length: n }, (_, i) => ({ x: bx + i * (bw + g), y, w: bw, h: bh })), exit: { x: 8 + inset, y: 8, w: 76, h: 44 }, ask: { x: x0 + uw / 2, y: ask, w: Math.min(uw, 460), h: 28 }, cy,
    snd: { x: 90 + inset, y: 8, w: 44, h: 44 }, pal: { x: 138 + inset, y: 8, w: 44, h: 44 }, pay: { x: w * 0.23, y: 58, w: Math.min(620, w - w * 0.23 - right), h: Math.min(300, y - 66) }, done: { x: x0 + (uw - Math.min(uw, 420)) / 2, y, w: Math.min(uw, 420), h: bh },
    head: { x: 188 + inset, y: 8, w: Math.max(120, Math.min(420, w - 188 - 172 - 2 * inset)), h: 44 }, cust: { x: Math.max(w * 0.13, inset + h * 0.13), k: h * 0.0135 }, bubble: { x: w * 0.23, y: h * 0.19, w: w * 0.3, h: Math.max(60, cy - h * 0.19 - 14) }, item: { x: w * 0.72, y: cy + h * 0.05, s: Math.min(cy - 52, w * 0.32) } };
}
const bizWide = (V) => ({ ...V.bubble, w: Math.max(V.bubble.w, Math.min(V.bubble.w * 1.27, V.item.x - V.item.s * 0.48 - V.bubble.x - 4)) });   // szélesebb buborék a mondatokhoz, a termékig
function bizHit(sx, sy) {                                // a képernyőpont alatti gomb: 0.. = választás, n = KI, n + 1 = 🔊, n + 2 = 🎨, −1 = semmi
  const s = player.shop; if (!s) return -1; const L = bizOpts(s), V = bizView(W, H, L.length); if (inBox(V.exit, sx, sy)) return L.length; if (inBox(V.snd, sx, sy)) return L.length + 1; if (inBox(V.pal, sx, sy)) return L.length + 2;
  return V.btn.findIndex((b) => inBox(b, sx, sy));
}
function bizTap(sx, sy) {                                // a koppintás és a naplója: melyik gomb, és mi lett vele
  const s = player.shop, i = bizHit(sx, sy), L = bizOpts(s), st = bizNow(s), g = s.got.length, c = s.cash ? s.cash.got.length : -1, held = bizBusy(s) ? 'foglalt' : bizSoon(s) ? `vár(${(time - Math.max(s.okT, s.t0)).toFixed(2)})` : '';
  let r; try { r = bizTapDo(sx, sy); } catch (e) { tapNote(`${L[i] || i} HIBA: ${String((e && e.message) || e).slice(0, 80)}`); throw e; }
  tapNote(`${i < 0 ? 'mellé' : L[i] || ['KI', 'HANG', 'DÍSZ'][i - L.length]} ${Math.round(sx)},${Math.round(sy)} ${i < 0 || i >= L.length ? '' : held || (player.shop !== s || s.got.length !== g || (s.cash ? s.cash.got.length : -1) !== c || s.doneT > -Infinity ? 'jó' : `nem ez kell, hanem ${L.join('/')} közül ${st.ok.join('/')}`)}`.trim()); return r;
}
function bizTapDo(sx, sy) { const s = player.shop, i = bizHit(sx, sy); if (i === bizOpts(s).length + 2) { openSzep(); return true; } if (i < 0 && szepPet(sx, sy)) return true; if (i > bizOpts(s).length) { soundSet(!snd.on); return true; } if (i >= 0 && (i >= bizOpts(s).length || !(bizBusy(s) || bizSoon(s)))) { if (i >= bizOpts(s).length) { soundPlay('ajto'); leaveBiz(); } else { s.sel = i; bizConfirm(); } } else if (i < 0 && playFree(s)) playTouch(sx, sy); return true; }   // amíg a pult nem fogad gombot, a kijelölés sem ugrik el; a KI mindig él

// ---- rajz ----
const bizEl = (x, y, rx, ry, c, rot = 0) => { ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), rot, 0, Math.PI * 2); ctx.fill(); };
const bizEmoji = (e, x, y, s) => { ctx.font = `${Math.max(6, Math.round(s))}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#222'; ctx.fillText(e, x, y); ctx.textBaseline = 'alphabetic'; };
function bizText(txt, x, y, px, maxW, col = '#fff') {    // középre írt, a szélességhez kicsinyített felirat
  ctx.font = `bold ${px}px sans-serif`; const w = ctx.measureText(txt).width; if (w > maxW) ctx.font = `bold ${Math.max(8, Math.floor(px * maxW / w))}px sans-serif`;
  ctx.textAlign = 'center'; ctx.fillStyle = col; ctx.fillText(txt, x, y);
}
const BIZ_PETAL = { PIROS: '#e0304a', SARGA: '#ffd23a', LILA: '#9a5fd8', FEHER: '#ffffff' }, BIZ_BOWC = { RMASNI: '#ff7fb0', KMASNI: '#4a90e0' };
const bizTint = (hex, f) => '#' + [1, 3, 5].map((i) => { const v = parseInt(hex.slice(i, i + 2), 16); return Math.round(v + (255 - v) * f).toString(16).padStart(2, '0'); }).join('');   // fehérrel kevert, pasztell árnyalat
function drawBizFlower(k, x, y, r) { for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; bizEl(x + Math.cos(a) * r * 0.55, y + Math.sin(a) * r * 0.55, r * 0.48, r * 0.48, 'rgba(0,0,0,0.18)'); bizEl(x + Math.cos(a) * r * 0.55, y + Math.sin(a) * r * 0.55, r * 0.43, r * 0.43, BIZ_PETAL[k]); } bizEl(x, y, r * 0.34, r * 0.34, k === 'SARGA' ? '#b9682a' : '#ffb52e'); }
function drawBizBow(k, x, y, r) { const c = BIZ_BOWC[k]; for (const d of [-1, 1]) { ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + d * r, y - r * 0.6); ctx.lineTo(x + d * r, y + r * 0.6); ctx.closePath(); ctx.fill(); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + d * r * 0.6, y + r * 1.1); ctx.lineTo(x + d * r * 0.2, y + r * 1.1); ctx.closePath(); ctx.fill(); } bizEl(x, y, r * 0.28, r * 0.28, shade(c, 0.2)); }
const BIZ_LAYER = { ALJA: 12, HUS: 11, SAJTLAP: 5, SALATA: 8, PARAKARIKA: 8, TETO: 24 };   // egy réteg magassága (100 egységes képben)
function drawBizLayer(k, x, y, u) {                      // egy burger-réteg; y az alja; visszaadja a magasságát
  const h = BIZ_LAYER[k] * u, box = (w, c) => { ctx.fillStyle = c; ctx.fillRect(x - w * u, y - h, 2 * w * u, h); };
  if (k === 'ALJA') { box(32, '#d9963f'); bizEl(x, y, 32 * u, 4 * u, '#d9963f'); ctx.fillStyle = '#f2c98a'; ctx.fillRect(x - 32 * u, y - h, 64 * u, 3 * u); }
  else if (k === 'HUS') { box(33, '#6b3a22'); for (const d of [-33, 33]) bizEl(x + d * u, y - h / 2, 4 * u, h / 2, '#6b3a22'); ctx.fillStyle = '#8a4f30'; ctx.fillRect(x - 30 * u, y - h + 2 * u, 60 * u, 2 * u); }
  else if (k === 'SAJTLAP') { box(35, '#ffc933'); ctx.fillStyle = '#ffc933'; for (const d of [-22, 6]) { ctx.beginPath(); ctx.moveTo(x + d * u, y); ctx.lineTo(x + (d + 16) * u, y); ctx.lineTo(x + (d + 8) * u, y + 6 * u); ctx.closePath(); ctx.fill(); } }
  else if (k === 'SALATA') for (let i = -4; i <= 4; i++) bizEl(x + i * 8.4 * u, y - h / 2, 6 * u, h * 0.6, i % 2 ? '#7ccb4a' : '#5fae38');
  else if (k === 'PARAKARIKA') for (const d of [-20, 0, 20]) { bizEl(x + d * u, y - h / 2, 12 * u, h / 2, '#d6342b'); bizEl(x + d * u, y - h / 2, 8 * u, h * 0.25, '#f0705a'); }
  else { ctx.fillStyle = '#e0a04a'; ctx.beginPath(); ctx.ellipse(x, y, 34 * u, h, 0, Math.PI, 0); ctx.fill(); for (const [a, b] of [[-16, -9], [-4, -16], [10, -13], [20, -7], [2, -7]]) bizEl(x + a * u, y + b * u, 2.4 * u, 1.4 * u, '#fff3cf'); }
  return h;
}
function drawBizBurger(L, x, y, u) { for (const k of L) y -= drawBizLayer(k, x, y, u); return y; }
const BIZ_TASTE = { JBANAN: ['#ffdc3c', '🍌'], JVANILIA: ['#fff4d2', '🌼'], JCSOKI: ['#6b3a20', '🍫'], GEPER: ['#ff8fb4', '🍓'], GCSOKI: ['#6b3a20', '🍫'], GCSERESZNYE: ['#c4193f', '🍒'], GVANILIA: ['#fff0c0', '🌼'] };   // íz → [szín, jel]
function drawBizLolly(L, n, x, y, u) {                   // jégkrém pálcikán (alja: y, ~92 egység magas): n íz sávokban, a még hiányzó sáv üres forma
  const w = 21 * u, top = y - 90 * u, bot = y - 24 * u, path = () => { ctx.beginPath(); ctx.moveTo(x - w, bot); ctx.lineTo(x - w, top + w); ctx.arc(x, top + w, w, Math.PI, 0); ctx.lineTo(x + w, bot); ctx.closePath(); };
  ctx.fillStyle = '#d9a866'; ctx.fillRect(x - 5 * u, bot - 2 * u, 10 * u, 22 * u); bizEl(x, bot + 20 * u, 5 * u, 4 * u, '#d9a866'); ctx.fillStyle = '#eef3f7'; path(); ctx.fill();
  ctx.save(); path(); ctx.clip(); const h = (bot - top) / n;
  L.forEach((k, i) => { const b = bot - i * h, c = BIZ_TASTE[k][0]; ctx.fillStyle = c; ctx.fillRect(x - w, b - h, 2 * w, h + 1); if (i) for (let q = -2; q <= 2; q++) bizEl(x + q * 10.5 * u, b, 5.6 * u, 4 * u, q % 2 ? c : BIZ_TASTE[L[i - 1]][0]); });   // hullámos határ: kevert ízek
  if (L.length) { ctx.fillStyle = 'rgba(255,255,255,0.4)'; ctx.fillRect(x - 13 * u, top + 14 * u, 5 * u, 40 * u); }
  ctx.restore(); ctx.strokeStyle = L.length < n ? '#9aa7b4' : 'rgba(80,50,30,0.5)'; ctx.lineWidth = 1.8 * u; path(); ctx.stroke();
}
function drawBizScoop(k, x, y, r) { const c = BIZ_TASTE[k][0]; bizEl(x, y, r * 1.05, r * 1.05, shade(c, -0.25)); bizEl(x, y, r, r, c); for (let i = -2; i <= 2; i++) bizEl(x + i * r * 0.44, y + r * 0.72, r * 0.3, r * 0.26, c); bizEl(x - r * 0.35, y - r * 0.4, r * 0.26, r * 0.17, 'rgba(255,255,255,0.55)', -0.6); }
function drawBizCone(cone, L, x, y, u) {                 // tölcsér (alja: y, 46 egység) és rajta a gombócok alulról fölfelé; három gombóccal ~104 egység
  const dark = cone === 'CSOKITOLCSER', c = dark ? '#4a2616' : '#e3aa5c', l = dark ? '#75432a' : '#b97a34', top = y - 46 * u, w = 19 * u;
  ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(x - w, top); ctx.lineTo(x + w, top); ctx.lineTo(x, y); ctx.closePath(); ctx.fill(); ctx.save(); ctx.clip(); ctx.strokeStyle = l; ctx.lineWidth = 1.7 * u; ctx.beginPath();
  for (let i = -4; i <= 4; i++) { ctx.moveTo(x + (i * 9 - 16) * u, top); ctx.lineTo(x + (i * 9 + 16) * u, y); ctx.moveTo(x + (i * 9 + 16) * u, top); ctx.lineTo(x + (i * 9 - 16) * u, y); } ctx.stroke(); ctx.restore();
  bizEl(x, top, w + 1.5 * u, 4 * u, l); bizEl(x, top - u, w, 3 * u, c); L.forEach((k, i) => drawBizScoop(k, x, top - (11 + i * 17) * u, 13.5 * u));
}
// gekkó felülről, ahogy a falon kapaszkodik: a gerincvonal [x, y, félszélesség] pontjai az orrától a farka hegyéig; a körvonal egyszer számolódik ki
const GECKO_SPINE = [[-27, -108, 2.5], [-24, -102, 6.5], [-20, -93, 11.5], [-16, -84, 16.5], [-12, -76, 12], [-9, -70, 7.5], [-4, -62, 11.5], [0, -51, 14], [2, -41, 13], [2, -32, 9.5], [0, -25, 7.5], [-1, -18, 8], [3, -10, 7.4], [12, -5, 6.4], [23, -5, 5.3], [33, -10, 4.2], [39, -19, 3.2], [39, -28, 2.3], [34, -33, 1.5], [29, -32, 0.6]];
const GECKO_LEGS = [[-8, -65, -29, -58, -38, -71, -2.1], [-1, -65, 19, -73, 23, -88, -1.2], [-1, -35, -23, -42, -34, -26, 2.5], [5, -35, 27, -45, 38, -57, -0.75]];   // tő, könyök / térd, talp, a talp iránya
const geckoSide = (f) => { const at = (d) => GECKO_SPINE.map(([x, y, w], i, S) => { const a = S[Math.max(0, i - 1)], b = S[Math.min(S.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [x + d * f * w * (a[1] - b[1]) / l, y + d * f * w * (b[0] - a[0]) / l]; }); return [...at(1), ...at(-1).reverse()]; };
const GECKO_SKIN = geckoSide(1), GECKO_BACK = geckoSide(0.5);
function drawBizGecko(happy, blink) {
  const dark = '#2f7d3c', skin = '#62c24e', pad = '#c9ee9e', shape = (P) => { ctx.beginPath(); P.forEach((p, i) => { const q = P[(i + 1) % P.length], x = (p[0] + q[0]) / 2, y = (p[1] + q[1]) / 2; if (i) ctx.quadraticCurveTo(p[0], p[1], x, y); else ctx.moveTo(x, y); }); ctx.closePath(); };
  ctx.lineCap = ctx.lineJoin = 'round';
  for (const [c, more] of [[dark, 2.6], [skin, 0]]) for (const [x0, y0, x1, y1, x2, y2, a] of GECKO_LEGS) {   // behajlított láb, öt szétálló ujj, a végükön kerek tapadókorong
    ctx.strokeStyle = c; ctx.lineWidth = 7 + more; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); ctx.lineWidth = 2.6 + more;
    for (let i = -2; i <= 2; i++) { const t = a + i * 0.6, r = i ? 9.5 : 10.5, tx = x2 + Math.cos(t) * r, ty = y2 + Math.sin(t) * r; ctx.beginPath(); ctx.moveTo(x2, y2); ctx.lineTo(tx, ty); ctx.stroke(); bizEl(tx, ty, 2.7 + more / 2, 2.7 + more / 2, more ? c : pad); }
  }
  shape(GECKO_SKIN); ctx.strokeStyle = dark; ctx.lineWidth = 2.6; ctx.stroke(); ctx.fillStyle = skin; ctx.fill(); shape(GECKO_BACK); ctx.fillStyle = '#86d766'; ctx.fill();
  for (const [x, y, r] of [[-17, -89, 2.2], [-12, -80, 2], [-8, -66, 2.4], [2, -60, 2.8], [-6, -53, 2.8], [6, -49, 2.6], [-2, -43, 2.8], [6, -36, 2.4], [0, -28, 2.4], [-1, -18, 2.6], [6, -9, 2.4], [17, -5, 2.2], [28, -7, 1.9], [36, -15, 1.6]]) bizEl(x, y, r, r, '#e8602c');
  ctx.save(); ctx.translate(-19, -90); ctx.rotate(-0.42);                  // a fej: két oldalt nagy szem, függőleges pupilla; orrlyuk, mosoly
  for (const d of [-1, 1]) {
    bizEl(d * 12, 2, 8, 8.6, dark); bizEl(d * 12, 2, 6.8, 7.4, '#ffd84a');
    if (happy || blink) { bizEl(d * 12, 2, 6.8, 7.4, skin); ctx.strokeStyle = '#241a18'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(d * 12, 4, 4.6, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke(); } else { bizEl(d * 12, 2, 2, 6.2, '#1c1614'); bizEl(d * 12 + 1.8, -1, 1.6, 1.6, '#fff'); }
    bizEl(d * 2.2, -15, 0.9, 0.9, dark);
  }
  ctx.strokeStyle = dark; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(0, -11.5, 5.4, 0.35, Math.PI - 0.35); ctx.stroke(); ctx.restore();
}
// ---- állatmenhely: az állatok szemből (talp: 0,0; ~100 egység magas) ----
function drawBizPal(k, x, y, u, happy) {
  if (k === 'KUTYA' || k === 'MACSKA' || k === 'NYUL') { drawBizPet({ pet: { KUTYA: 'kutya', MACSKA: 'cica', NYUL: 'nyuszi' }[k], hurt: [] }, [], x, y, u * (k === 'NYUL' ? 0.88 : 1), happy); return; }
  const hop = happy ? -Math.abs(Math.sin(time * 7)) * 5 : 0, blink = (time + k.length) % 3.7 < 0.12, two = (f) => { f(-1); f(1); };
  ctx.save(); ctx.translate(x, y); ctx.scale(u, u); bizEl(0, 0, 36, 5, 'rgba(0,0,0,0.18)'); ctx.translate(0, hop);
  if (k === 'KAPIBARA' || k === 'TEKNOS') { drawZooFriend(k === 'TEKNOS' ? 'teknos' : 'kapibara', { u: -1, dx: 0, dy: 0, rot: 0, sx: 1, sy: 1, head: 0, open: 0, happy: happy ? 1 : 0 }, 0, blink, time); ctx.restore(); return; }
  const eyes = (ex, ey, r) => two((d) => { if (happy || blink) { ctx.strokeStyle = '#241a18'; ctx.lineWidth = r * 0.5; ctx.lineCap = 'round'; ctx.beginPath(); ctx.arc(d * ex, ey + r * 0.4, r * 0.9, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke(); } else { bizEl(d * ex, ey, r, r * 1.1, '#241a18'); bizEl(d * ex + r * 0.3, ey - r * 0.4, r * 0.36, r * 0.36, '#fff'); } });
  const smile = (y0, w) => { ctx.strokeStyle = '#3a2620'; ctx.lineWidth = 1.6; ctx.lineCap = 'round'; two((d) => { ctx.beginPath(); ctx.arc(d * w * 0.5, y0, w * 0.5, 0.1, Math.PI - 0.1); ctx.stroke(); }); };
  const tri = (a, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(a[2], a[3]); ctx.lineTo(a[4], a[5]); ctx.closePath(); ctx.fill(); };
  if (k === 'FARKAS') {                                  // sörényes farkas: rókavörös, hosszú fekete lábak, nagy fülek, fekete sörény, fehér torok
    ctx.strokeStyle = '#d9702f'; ctx.lineWidth = 9; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(14, -46); ctx.quadraticCurveTo(34, -44, 33, -26); ctx.stroke(); bizEl(33, -23, 5, 7, '#fff4e4');
    for (const d of [-13, -5, 5, 13]) { ctx.fillStyle = '#2b2220'; ctx.fillRect(d - 3, -36, 6, 35); bizEl(d, -1.5, 4.6, 2.8, '#2b2220'); }
    bizEl(0, -45, 20, 15, '#d9702f'); bizEl(0, -62, 15, 13, '#2b2220'); bizEl(0, -54, 9, 9, '#fff4e4');
    two((d) => { tri([d * 4, -84, d * 17, -84, d * 17, -108], '#d9702f'); tri([d * 7, -85, d * 15, -85, d * 15.4, -102], '#fbe0cc'); }); bizEl(0, -76, 16, 14, '#d9702f'); two((d) => bizEl(d * 7.5, -70, 7, 6, '#fff4e4')); bizEl(0, -67, 6.5, 8, '#3a2a26'); bizEl(0, -70, 3, 2.2, '#120c0a'); eyes(7.5, -79, 2.8);
  } else if (k === 'HORCSOG') {                          // hörcsög: gömbölyű, narancs-fehér, pufók pofa, kis kerek fül
    two((d) => bizEl(d * 13, -4, 9, 5, '#f2a8a0')); bizEl(0, -32, 33, 31, '#eba04c'); bizEl(0, -24, 23, 22, '#fff6e6'); two((d) => { bizEl(d * 20, -72, 8, 8, '#eba04c'); bizEl(d * 20, -72, 4.6, 4.6, '#f2a8a0'); });
    bizEl(0, -54, 29, 22, '#eba04c'); two((d) => bizEl(d * 15, -47, 14, 12, '#fff6e6')); bizEl(0, -62, 5, 13, '#fff6e6'); bizEl(0, -51, 3, 2.2, '#e06a7a'); eyes(12, -58, 4); smile(-47, 7); two((d) => bizEl(d * 7, -30, 5, 6, '#f2a8a0'));
  } else if (k === 'TENGERIMALAC') {                     // tengerimalac: hosszúkás, fekvő test, barna–fehér–fekete foltok, lógó fül, borzas búb
    two((d) => bizEl(d * 22, -3, 9, 4.5, '#f2b8b0')); bizEl(0, -25, 43, 25, '#ffffff'); bizEl(26, -28, 18, 20, '#a8622e'); bizEl(-29, -26, 14, 18, '#3a302c'); bizEl(0, -34, 26, 24, '#ffffff');
    ctx.save(); ctx.beginPath(); ctx.ellipse(0, -34, 26, 24, 0, 0, Math.PI * 2); ctx.clip(); bizEl(-19, -44, 16, 22, '#a8622e'); bizEl(19, -44, 16, 22, '#3a302c'); ctx.restore();
    two((d) => bizEl(d * 25, -46, 10, 6.5, d < 0 ? '#8a4e22' : '#2a2220', d * 0.6)); for (const d of [-8, -3, 3, 8]) tri([d - 4, -54, d + 4, -54, d * 1.7, -69], '#ffffff'); bizEl(0, -31, 4, 2.8, '#e88a96'); eyes(13, -39, 4); smile(-27, 7);
  } else drawBizGecko(happy, blink);
  ctx.restore();
}
function drawBizPetThing(k, x, y, s) {                   // az emoji nélküli holmik, kb. s × s
  ctx.save(); ctx.translate(x, y); ctx.scale(s / 40, s / 40); const box = (a, b, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(a, b, w, h); }, ln = (L, w, c) => { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.lineCap = 'round'; ctx.beginPath(); L.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.stroke(); };
  if (k === 'PLED') { box(-16, -12, 32, 24, '#e0567a'); for (const d of [-10, 0, 10]) { box(d - 1.5, -12, 3, 24, '#ffd0dc'); box(-16, d * 0.8 - 1.2, 32, 2.4, '#ffd0dc'); } for (let i = -3; i <= 3; i++) ln([[i * 5, 12], [i * 5, 16]], 1.6, '#e0567a'); }
  else if (k === 'SZENA') { bizEl(0, 6, 17, 10, '#d9b04a'); for (let i = -6; i <= 6; i++) ln([[i * 1.6, 12], [i * 2.8, -12 + Math.abs(i) * 1.7]], 2, i % 2 ? '#f0d070' : '#c49a34'); box(-10, 3, 20, 3.4, '#b5503a'); }
  else if (k === 'PORAZ') { ctx.strokeStyle = '#d6342b'; ctx.lineWidth = 4; ctx.beginPath(); ctx.ellipse(-6, 6, 10, 8, 0, 0, Math.PI * 2); ctx.stroke(); ln([[2, 1], [9, -6], [6, -12], [13, -16]], 3, '#3f6fc0'); bizEl(-6, 15, 3.4, 3.4, '#ffd23a'); }
  else if (k === 'MEDENCE') { bizEl(0, 5, 19, 11, '#e86a9a'); box(-19, -3, 38, 8, '#e86a9a'); for (const d of [-13, 0, 13]) bizEl(d, 7, 2.4, 2.4, '#fff'); bizEl(0, -3, 19, 9, '#f49abc'); bizEl(0, -3, 15.5, 6.6, '#6fc8f0'); bizEl(-4, -4, 6, 1.6, '#c8ecfb'); }
  else if (k === 'KEREK') { ln([[-9, 17], [0, 0], [9, 17]], 3, '#8a7a68'); ctx.strokeStyle = '#3fa7c4'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(0, -1, 14.5, 0, Math.PI * 2); ctx.stroke(); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 4; ln([[-Math.cos(a) * 14, -1 - Math.sin(a) * 14], [Math.cos(a) * 14, -1 + Math.sin(a) * 14]], 1.6, '#8fd0e0'); } bizEl(0, -1, 3, 3, '#ffd23a'); }
  else if (k === 'HAZIKO') { box(-14, -4, 28, 20, '#c98a50'); ctx.fillStyle = '#c0453a'; ctx.beginPath(); ctx.moveTo(-19, -3); ctx.lineTo(0, -18); ctx.lineTo(19, -3); ctx.closePath(); ctx.fill(); bizEl(0, 8, 7, 7, '#3a2418'); box(-7, 8, 14, 8, '#3a2418'); }
  else if (k === 'LAMPA') { ctx.globalAlpha *= 0.4; ctx.fillStyle = '#ffd23a'; ctx.beginPath(); ctx.moveTo(-9, -4); ctx.lineTo(9, -4); ctx.lineTo(17, 17); ctx.lineTo(-17, 17); ctx.closePath(); ctx.fill(); ctx.globalAlpha /= 0.4; ln([[0, -18], [0, -13]], 2.4, '#444'); ctx.fillStyle = '#d6342b'; ctx.beginPath(); ctx.arc(0, -3, 11, Math.PI, 0); ctx.closePath(); ctx.fill(); bizEl(0, -2, 5, 4.4, '#fff0a0'); }
  else { bizEl(0, 9, 19, 9, '#7d8288'); bizEl(0, 4, 18, 9, '#a9aeb4'); bizEl(-4, 1, 9, 3.4, '#c9cdd2'); ctx.globalAlpha *= 0.95; bizEl(11, -12, 5, 5, '#ffc93a'); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; ln([[11 + Math.cos(a) * 7, -12 + Math.sin(a) * 7], [11 + Math.cos(a) * 9, -12 + Math.sin(a) * 9]], 1.6, '#ffc93a'); } ctx.globalAlpha /= 0.95; }   // NAPOZÓKŐ
  ctx.restore();
}
function drawBizShelter(s, x, y, u, happy) {             // puha kosár; benne a kiválasztott állat, mellette a holmija
  const [pal, ...own] = s.got; bizEl(x, y + 2 * u, 48 * u, 9 * u, '#8a5a2c'); bizEl(x, y - u, 43 * u, 7 * u, '#f0d8b0');
  if (pal) drawBizPal(pal, x, y - u, u * 0.84, happy); else bizText('?', x, y - 20 * u, Math.round(44 * u), 200, '#8aa06a');
  own.forEach((k, i) => drawBizThing(k, x + (i ? -44 : 44) * u, y - 8 * u, 27 * u));
}
function drawBizWish(s, B, f, dark) {                    // a gazdi mondja: előbb az állat, aztán a holmi jelenik meg, képpel és nagy betűkkel; ami megvan, ✔-t kap
  const o = s.o, x = B.x + B.w / 2, second = time - s.t0 > 1.3, n = o.want.length, big = Math.max(13, Math.min(24, B.h * (n > 1 ? 0.13 : 0.15))), ph = B.h - (n + 1) * (big + 4) - 12, ps = Math.min(ph, B.w * 0.42), py = B.y + 6 + ph / 2, line = (i) => B.y + B.h - 8 - (n - i) * (big + 4), hs = Math.min(ph, B.w * 0.46 / n);
  const tick = (px, y, on) => { if (on) bizText('✔', Math.min(px, B.x + B.w - 14), y, Math.round(Math.max(13, Math.min(20, ps * 0.3))), 40, '#1f8a3a'); };   // a kép jobb felső sarkánál
  drawBizPal(o.adopt, B.x + B.w * 0.25, py + ps * 0.47, ps / 112, false); tick(B.x + B.w * 0.25 + ps * 0.4, py - ps * 0.28, s.got.length > 0); bizText(`${BIZ_ADOPT[o.adopt].say} KÉREK`, x, line(0), big, B.w - 12, dark); if (!second) return;
  bizText('+', B.x + B.w * 0.5, py + f * 0.5, Math.round(f * 1.5), 40, '#a08a6a');
  o.want.forEach((k, i) => { const px = B.x + B.w * 0.76 + (i - (n - 1) / 2) * hs; drawBizThing(k, px, py, hs * 0.8); tick(px + hs * 0.34, py - hs * 0.32, s.got.includes(k)); });
  o.want.forEach((k, i) => bizText(`ÉS ${BIZ_THINGS_SAY[k]}`, x, line(i + 1), big, B.w - 12, '#2f6b3a'));   // holmi soronként: telefonon is nagy betű
}
function drawBizThing(k, x, y, s) {                      // egy gomb / kellék képe, kb. s × s
  if (drawPiacThing(k, x, y, s * 0.94)) return; const T = bizThing(k); if (T[0]) { bizEmoji(T[0], x, y, s * 0.8); return; }
  if (drawKonyvThing(k, x, y, s * 0.96)) return;
  if (drawClinicTool(k, x, y, s * 0.9) || drawFabThing(k, x, y, s * 0.9)) return;
  if (k === 'KACSA' || k === 'CUMI') { drawPlayThing(k, x, y, s * 0.9); return; }
  if (HAIR_TOOLS.includes(k) || k === 'TUKOR') { drawHairTool(k, x, y, s * 0.9); return; }
  if (hasOwn(BIZ_ADOPT, k)) { drawBizPal(k, x, y + s * 0.48, s / 112, false); return; }
  if (hasOwn(BIZ_THINGS_SAY, k)) { drawBizPetThing(k, x, y, s * 0.92); return; }
  if (k === 'FAGYI') { drawBizCone('TOLCSER', ['GEPER', 'GVANILIA'], x, y + s * 0.47, s / 92); return; }
  if (k === 'JEGKREM') { drawBizLolly(['JCSOKI', 'JVANILIA'], 2, x, y + s * 0.47, s / 96); return; }
  if (BIZ_CONE.includes(k)) { drawBizCone(k, [], x, y + s * 0.42, s / 56); return; }
  if (hasOwn(BIZ_TASTE, k)) { if (BIZ_LOLLY.includes(k)) drawBizLolly([k], 1, x - s * 0.08, y + s * 0.47, s / 96); else drawBizScoop(k, x - s * 0.05, y, s * 0.36); bizEmoji(BIZ_TASTE[k][1], x + s * 0.3, y + s * 0.26, s * 0.36); return; }   // az íz jele is látszik, nem csak a szín
  if (BIZ_PIZZA.includes(k)) { drawBizTopping(k, x, y, s * 0.42); return; }
  if (k === 'TESZTA') { bizEl(x, y + s * 0.04, s * 0.42, s * 0.36, '#d9b878'); bizEl(x, y, s * 0.42, s * 0.36, '#f7e3b8'); bizEl(x - s * 0.13, y - s * 0.12, s * 0.12, s * 0.07, '#fff6e0'); return; }
  if (k === 'SZOSZ') { bizEl(x, y + s * 0.08, s * 0.42, s * 0.32, '#5f8fc0'); bizEl(x, y - s * 0.04, s * 0.42, s * 0.24, '#8fb8e0'); bizEl(x, y - s * 0.04, s * 0.35, s * 0.18, '#d8392a'); bizEl(x - s * 0.1, y - s * 0.08, s * 0.1, s * 0.04, '#f08068'); return; }   // tál paradicsomszósz
  if (BIZ_PETAL[k]) { drawBizFlower(k, x, y, s * 0.46); return; }
  if (BIZ_BOWC[k]) { drawBizBow(k, x, y - s * 0.08, s * 0.4); return; }
  if (hasOwn(BIZ_LAYER, k)) { const u = s / 74; drawBizLayer(k, x, y + BIZ_LAYER[k] * u / 2, u); return; }
  const u = s / 40, face = () => { bizEl(x, y, 14 * u, 13 * u, '#c98a50'); for (const d of [-1, 1]) { bizEl(x + d * 11 * u, y - 11 * u, 5 * u, 6 * u, '#a86e3a'); bizEl(x + d * 5 * u, y - 2 * u, 1.8 * u, 1.8 * u, '#222'); } bizEl(x, y + 4 * u, 2.6 * u, 2 * u, '#222'); };
  if (k === 'FEJ') face();
  else if (k === 'HAS') { bizEl(x, y, 14 * u, 16 * u, '#c98a50'); bizEl(x, y + 2 * u, 9 * u, 11 * u, '#f3dcb8'); bizEl(x, y + 5 * u, 1.4 * u, 1.4 * u, '#a86e3a'); }
  else if (k === 'BOROGATAS') { ctx.fillStyle = '#7cc4ee'; ctx.fillRect(x - 15 * u, y - 7 * u, 30 * u, 14 * u); ctx.fillStyle = '#d8f0ff'; for (const d of [-9, 0, 9]) ctx.fillRect(x + (d - 1.5) * u, y - 7 * u, 3 * u, 14 * u); bizEl(x + 9 * u, y + 13 * u, 2 * u, 3 * u, '#4aa8e0'); }
  else { bizEl(x, y, 14 * u, 14 * u, '#ffffff'); ctx.strokeStyle = '#c3ccd6'; ctx.lineWidth = 1.6 * u; for (const r of [13, 9, 5]) { ctx.beginPath(); ctx.arc(x, y, r * u, 0, Math.PI * 2); ctx.stroke(); } ctx.fillStyle = '#e0304a'; ctx.fillRect(x - 1.5 * u, y - 5 * u, 3 * u, 10 * u); ctx.fillRect(x - 5 * u, y - 1.5 * u, 10 * u, 3 * u); }   // KÖTÉS
}
function drawBizCake(got, x, y, u) {                     // süti: forma, krém, szórás, dísz (amennyi már kész)
  const cream = { EPRES: '#ff9cc0', CSOKIS: '#7b4a2c', VANILIAS: '#fff3cf' }[got[1]], F = got[0]; bizEl(x, y, 42 * u, 7 * u, '#ffffff'); bizEl(x, y - u, 34 * u, 5 * u, '#e6ecf4');
  if (!F) { bizText('?', x, y - 22 * u, Math.round(40 * u), 200, '#b9a48c'); return; }
  let top = y - 44 * u, spots;
  if (F === 'MUFFIN') {
    ctx.fillStyle = '#5fb8d8'; ctx.beginPath(); ctx.moveTo(x - 24 * u, y - 28 * u); ctx.lineTo(x + 24 * u, y - 28 * u); ctx.lineTo(x + 17 * u, y - 2 * u); ctx.lineTo(x - 17 * u, y - 2 * u); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)'; for (const d of [-14, -4, 6, 16]) ctx.fillRect(x + (d - 1) * u, y - 27 * u, 3 * u, 24 * u);
    bizEl(x, y - 30 * u, 27 * u, 11 * u, '#d99a52'); if (cream) { bizEl(x, y - 34 * u, 26 * u, 10 * u, cream); bizEl(x, y - 43 * u, 19 * u, 9 * u, cream); bizEl(x, y - 52 * u, 11 * u, 7 * u, cream); top = y - 60 * u; } else top = y - 42 * u;
    spots = [[-17, -35], [-6, -40], [8, -36], [18, -33], [-9, -48], [8, -49]];
  } else if (F === 'TORTA') {
    const tier = (w, a, b, c) => { ctx.fillStyle = c; ctx.fillRect(x - w * u, y - b * u, 2 * w * u, (b - a) * u); bizEl(x, y - a * u, w * u, 5 * u, c); bizEl(x, y - b * u, w * u, 5 * u, cream ? shade(cream, -0.08) : '#e8bd80'); };
    tier(32, 3, 27, cream || '#d99a52'); tier(20, 29, 49, cream || '#d99a52'); if (cream) { ctx.fillStyle = 'rgba(255,255,255,0.7)'; for (let i = -3; i <= 3; i++) ctx.fillRect(x + (i * 9 - 2) * u, y - 27 * u, 4 * u, (5 + (i & 1) * 4) * u); }
    top = y - 53 * u; spots = [[-24, -14], [-8, -10], [9, -15], [24, -10], [-10, -38], [10, -40]];
  } else {
    const ring = (r, w, c) => { ctx.strokeStyle = c; ctx.lineWidth = w * u; ctx.beginPath(); ctx.ellipse(x, y - 30 * u, r * u, r * 0.9 * u, 0, 0, Math.PI * 2); ctx.stroke(); };
    ring(20, 19, '#d99a52'); if (cream) ring(20, 13, cream); top = y - 58 * u; spots = [[-20, -30], [-13, -44], [6, -48], [19, -36], [15, -18], [-10, -14]];
  }
  if (got[2]) for (const [a, b] of spots) bizEmoji(BIZ_THING[got[2]][0], x + a * u, y + b * u, 10 * u);
  if (got[3]) bizEmoji(BIZ_THING[got[3]][0], x, top - 7 * u, 24 * u);
}
const bizMixC = (a, b, t) => '#' + [1, 3, 5].map((i) => { const p = parseInt(a.slice(i, i + 2), 16), q = parseInt(b.slice(i, i + 2), 16); return Math.round(p + (q - p) * Math.max(0, Math.min(1, t))).toString(16).padStart(2, '0'); }).join('');   // két szín közt: 0 = a, 1 = b
function drawBizTopping(k, x, y, r, turn = 0, bake = 0) {   // egy szelet feltét felülről (r: fél méret); ugyanez a gombon, a buborékban és a pizzán (a kukorica ott csőként látszik); bake 0..1: sültebb
  const C = (a, b) => bizMixC(a, b, bake); ctx.save(); ctx.translate(x, y); ctx.rotate(turn);
  if (k === 'SZALAMI') { bizEl(0, 0, r, r, C('#a8322c', '#7c1f1a')); bizEl(0, 0, r * 0.86, r * 0.86, C('#d4504a', '#b03a2c')); for (const [a, b] of [[-0.4, -0.3], [0.3, -0.45], [0.45, 0.2], [-0.15, 0.45], [0, 0], [-0.55, 0.2]]) bizEl(a * r, b * r, r * 0.12, r * 0.1, C('#f7c9bd', '#e09a7c')); }
  else if (k === 'PARADICSOM') { bizEl(0, 0, r, r, C('#d02a22', '#a82a1a')); bizEl(0, 0, r * 0.84, r * 0.84, C('#f2604e', '#dd5236')); for (let i = 0; i < 5; i++) { const a = i * Math.PI * 0.4; bizEl(Math.cos(a) * r * 0.48, Math.sin(a) * r * 0.48, r * 0.24, r * 0.17, C('#f9a878', '#ec9a55'), a); bizEl(Math.cos(a) * r * 0.52, Math.sin(a) * r * 0.52, r * 0.07, r * 0.05, '#fff0b8', a); } }
  else if (k === 'GOMBA') {                              // gombaszelet: kalap + tönk
    for (const [m, c] of [[1, C('#a08466', '#7a5a3a')], [0.86, C('#f6ead6', '#dfbf8e')]]) { ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(0, -r * 0.1, r * m, r * 0.82 * m, 0, Math.PI, 0); ctx.fill(); bizEl(0, -r * 0.1, r * m, r * 0.26 * m, c); ctx.fillRect(-r * 0.3 * m, -r * 0.1, r * 0.6 * m, r * 0.9 * m); }
    ctx.strokeStyle = C('#b89a78', '#8a6238'); ctx.lineWidth = r * 0.1; ctx.beginPath(); ctx.arc(0, -r * 0.05, r * 0.5, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
  } else for (const [a, b, t] of [[-0.62, -0.35, 0.9], [-0.05, -0.62, 0.2], [0.6, -0.3, -0.7], [-0.5, 0.42, 2.4], [0.12, 0.08, 1.3], [0.62, 0.5, 0.4]]) { bizEl(a * r, b * r, r * 0.27, r * 0.33, C('#c98f10', '#a8690e'), t); bizEl(a * r, b * r, r * 0.21, r * 0.27, C('#ffd937', '#f4b428'), t); }   // KUKORICA: szemek
  ctx.restore();
}
function drawBizPizza(got, x, y, u, oven, roll = 1) {    // felülnézet: tésztagombóc → kinyújtott tészta → szósz → reszelt sajt → feltétek → sütés; oven 0..1: épp sül (-1: nem), roll 0..1: nyújtás
  const has = (k) => got.includes(k), L = got.filter((k) => BIZ_PIZZA.includes(k)), cy = y - 38 * u, inOven = oven >= 0, b = inOven ? Math.max(0, (oven - 0.15) / 0.85) : has('SUTO') ? 1 : 0, C = (p, q) => bizMixC(p, q, b);
  const spot = (i, R) => { const a = i * 2.39996, r = R * Math.sqrt((i * 0.7549) % 1); return [x + Math.cos(a) * r * u, cy + Math.sin(a) * r * 0.88 * u, a]; };
  if (inOven) {                                          // kemence: téglaív, sötét belső, lángok
    ctx.fillStyle = '#a8553a'; ctx.beginPath(); ctx.ellipse(x, y - 28 * u, 66 * u, 60 * u, 0, Math.PI, 0); ctx.fill(); ctx.fillRect(x - 66 * u, y - 29 * u, 132 * u, 35 * u); ctx.strokeStyle = '#7c3a28'; ctx.lineWidth = 1.5 * u;
    for (let i = 0; i <= 10; i++) { const a = Math.PI + i * Math.PI / 10; ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * 57 * u, y - 28 * u + Math.sin(a) * 51 * u); ctx.lineTo(x + Math.cos(a) * 66 * u, y - 28 * u + Math.sin(a) * 60 * u); ctx.stroke(); }
    ctx.fillStyle = '#3a1a10'; ctx.beginPath(); ctx.ellipse(x, y - 28 * u, 57 * u, 51 * u, 0, Math.PI, 0); ctx.fill(); ctx.fillRect(x - 57 * u, y - 29 * u, 114 * u, 33 * u);
    ctx.globalAlpha = 0.35 + 0.12 * Math.sin(time * 8); bizEl(x, cy, 55 * u, 42 * u, '#ff7a1e'); ctx.globalAlpha = 1;
  } else { ctx.fillStyle = '#8a5a2c'; ctx.fillRect(x - 6 * u, y - 4 * u, 12 * u, 13 * u); bizEl(x, cy + 2 * u, 48 * u, 43 * u, '#8a5a2c'); bizEl(x, cy, 48 * u, 43 * u, '#c08a4e'); }   // falapát
  if (!has('TESZTA')) { for (let i = 0; i < 14; i++) { const [a, q] = spot(i, 40); bizEl(a, q, 1.6 * u, 1.2 * u, '#f6ead6'); } bizEl(x, cy + 4 * u, 21 * u, 16 * u, '#d9b878'); bizEl(x, cy, 20 * u, 17 * u, '#f7e3b8'); bizEl(x - 6 * u, cy - 6 * u, 6 * u, 4 * u, '#fff3d6'); return; }   // lisztes deszkán a gombóc
  const g = 0.45 + 0.55 * roll, R = (42 + 2 * b) * u * g; bizEl(x, cy + 2.5 * u, R, R * 0.89, C('#d9b878', '#8a4f1e')); bizEl(x, cy, R, R * 0.89, C('#f7e3b8', '#d08a3a'));   // perem: nyersen halvány, sülve aranybarna
  for (let i = 0; i < 12; i++) { const a = i * 0.5236 + 0.2; ctx.globalAlpha = 0.75 * b; bizEl(x + Math.cos(a) * 39.5 * u, cy + Math.sin(a) * 35 * u, (2 + i % 3) * u, 1.8 * u, i % 2 ? '#8f4d1c' : '#efb765', a + Math.PI / 2); } ctx.globalAlpha = 1;
  bizEl(x, cy, R * 0.85, R * 0.75, C('#efd6a2', '#c47a34'));
  if (has('SZOSZ')) { bizEl(x, cy, 35 * u, 31 * u, C('#d8392a', '#b52f1c')); ctx.strokeStyle = C('#ee6a50', '#cc4a2c'); ctx.lineWidth = 2 * u; ctx.beginPath(); for (let i = 0; i <= 60; i++) { const a = i * 0.32, r = i * 0.5 * u; ctx.lineTo(x + Math.cos(a) * r, cy + Math.sin(a) * r * 0.88); } ctx.stroke(); }
  if (has('SAJT')) {
    ctx.globalAlpha = b; bizEl(x, cy, 33 * u, 29 * u, '#f9c944'); for (let i = 0; i < 11; i++) { const a = i * 0.571; bizEl(x + Math.cos(a) * 30 * u, cy + Math.sin(a) * 26.5 * u, (5 + i % 3) * u, 4.5 * u, '#f9c944', a); } ctx.globalAlpha = 1 - b;   // olvadt sajt …
    ctx.lineWidth = 2 * u; ctx.lineCap = 'round'; if (b < 1) for (const [c, d] of [['#e9c85e', 0], ['#fff0a8', 1]]) { ctx.strokeStyle = c; ctx.beginPath(); for (let i = d; i < 110; i += 2) { const [p, q, a] = spot(i, 32); ctx.moveTo(p - Math.cos(a * 3) * 3 * u, q - Math.sin(a * 3) * 2.6 * u); ctx.lineTo(p + Math.cos(a * 3) * 3 * u, q + Math.sin(a * 3) * 2.6 * u); } ctx.stroke(); }   // … nyersen reszelék
    for (let i = 0; i < 16; i++) { const [p, q] = spot(i + 3, 31); ctx.globalAlpha = 0.6 * b; bizEl(p, q, (1.6 + i % 3) * u, (1.3 + i % 3 * 0.8) * u, i % 3 ? '#e08f2a' : '#fff0a0'); } ctx.globalAlpha = 1;   // pirult foltok
  }
  L.forEach((k, i) => { const a = i * 2.4, r = 27 * Math.sqrt((i + 0.6) / Math.max(L.length, 5)), px = x + Math.cos(a) * r * u, py = cy + Math.sin(a) * r * 0.88 * u; bizEl(px, py + 1.2 * u, 7.4 * u, 6.8 * u, 'rgba(90,30,10,0.22)'); drawBizTopping(k, px, py, 7.4 * u, a * 1.7, b); });
  if (inOven) { for (const d of [-50, -40, 40, 50]) bizEmoji('🔥', x + d * u, y - 4 * u + Math.sin(time * 9 + d) * 2 * u, (Math.abs(d) > 45 ? 22 : 16) * u); return; }
  if (!b) return;
  ctx.strokeStyle = 'rgba(110,50,16,0.7)'; ctx.lineWidth = 1.4 * u; for (let i = 0; i < 3; i++) { const a = i * Math.PI / 3 + 0.26; ctx.beginPath(); ctx.moveTo(x - Math.cos(a) * 43 * u, cy - Math.sin(a) * 38 * u); ctx.lineTo(x + Math.cos(a) * 43 * u, cy + Math.sin(a) * 38 * u); ctx.stroke(); }   // szeletek
  ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 2.4 * u; for (const d of [-16, 0, 16]) { const w = Math.sin(time * 3 + d) * 3 * u; ctx.beginPath(); ctx.moveTo(x + d * u, cy - 34 * u); ctx.quadraticCurveTo(x + d * u + w, cy - 42 * u, x + d * u - w, cy - 50 * u); ctx.stroke(); }   // gőz
}
function drawBizBouquet(o, got, x, y, u) {
  const F = got.filter((k) => hasOwn(BIZ_PETAL, k)), bow = got.find((k) => BIZ_BOW.includes(k));
  if (o.seq) {                                           // mintasor virágládában: a hiányzók helye „?”
    const L = [...o.seq.slice(0, BIZ_PATTERN_SHOWN), ...F], n = o.seq.length; ctx.fillStyle = '#a8743e'; ctx.fillRect(x - 52 * u, y - 18 * u, 104 * u, 18 * u); ctx.fillStyle = '#8a5a2c'; ctx.fillRect(x - 52 * u, y - 18 * u, 104 * u, 4 * u);
    for (let i = 0; i < n; i++) { const fx = x + (i - (n - 1) / 2) * 17 * u; if (L[i]) { ctx.strokeStyle = '#4f9a3c'; ctx.lineWidth = 2.4 * u; ctx.beginPath(); ctx.moveTo(fx, y - 18 * u); ctx.lineTo(fx, y - 38 * u); ctx.stroke(); drawBizFlower(L[i], fx, y - 42 * u, 9 * u); } else { ctx.strokeStyle = '#a89878'; ctx.lineWidth = 1.5 * u; ctx.beginPath(); ctx.arc(fx, y - 42 * u, 7.5 * u, 0, Math.PI * 2); ctx.stroke(); bizText('?', fx, y - 38 * u, Math.round(12 * u), 99, '#7a6a50'); } }
    if (bow) drawBizBow(bow, x, y - 8 * u, 9 * u); return;
  }
  const n = Math.max(1, F.length), at = (i) => { const row = i % 2, a = (i - (n - 1) / 2) * Math.min(11, 60 / n); return [x + a * u, y - (58 + row * 15 - Math.abs(a) * 0.35) * u]; };
  ctx.strokeStyle = '#4f9a3c'; ctx.lineWidth = 2.4 * u; F.forEach((k, i) => { const [fx, fy] = at(i); ctx.beginPath(); ctx.moveTo(x, y - 20 * u); ctx.lineTo(fx, fy); ctx.stroke(); });
  F.forEach((k, i) => { const [fx, fy] = at(i); drawBizFlower(k, fx, fy, 11 * u); });
  ctx.fillStyle = '#f6e6c8'; ctx.beginPath(); ctx.moveTo(x - 25 * u, y - 42 * u); ctx.lineTo(x + 25 * u, y - 42 * u); ctx.lineTo(x + 7 * u, y); ctx.lineTo(x - 7 * u, y); ctx.closePath(); ctx.fill(); ctx.strokeStyle = '#d8c090'; ctx.lineWidth = 1.5 * u; ctx.stroke();
  if (bow) drawBizBow(bow, x, y - 19 * u, 11 * u);
}
const BIZ_PET = { kutya: ['#c98a50', '#f3dcb8', '#8a5a2c'], cica: ['#f0a04a', '#fff0d8', '#c9742a'], nyuszi: ['#e6e0ea', '#ffffff', '#f2a8c0'], maci: ['#8f5f34', '#d8b080', '#6b4322'] };
const BIZ_HURT_AT = { FEJ: [0, -78], HAS: [0, -28], MANCS: [27, -8] };
function drawBizPet(o, got, x, y, u, happy) {            // ülő páciens szemből; a fájó hely piros, a meggyógyítotton ott a kötés / borogatás
  const [c, b, d] = BIZ_PET[o.pet], cured = o.hurt.filter((h, i) => got.length > 2 * i + 1), now = o.hurt[Math.floor(got.length / 2)], well = cured.length === o.hurt.length, bob = happy ? -Math.abs(Math.sin(time * 7)) * 6 * u : Math.sin(time * 2) * 0.6 * u;
  bizEl(x, y, 34 * u, 5 * u, 'rgba(0,0,0,0.18)'); y += bob;
  if (o.pet === 'cica' || o.pet === 'kutya') { ctx.strokeStyle = c; ctx.lineWidth = 7 * u; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x - 20 * u, y - 10 * u); ctx.quadraticCurveTo(x - 40 * u, y - 10 * u, x - (36 + (well ? Math.sin(time * 9) * 5 : 0)) * u, y - 34 * u); ctx.stroke(); }
  bizEl(x, y - 26 * u, 24 * u, 26 * u, c); bizEl(x, y - 23 * u, 15 * u, 19 * u, b);
  for (const k of [-1, 1]) {
    if (o.pet === 'kutya') bizEl(x + k * 22 * u, y - 66 * u, 7 * u, 15 * u, d, k * -0.25);
    else if (o.pet === 'nyuszi') { bizEl(x + k * 9 * u, y - 96 * u, 6 * u, 19 * u, c, k * 0.15); bizEl(x + k * 9 * u, y - 95 * u, 3 * u, 14 * u, d, k * 0.15); }
    else if (o.pet === 'maci') { bizEl(x + k * 17 * u, y - 83 * u, 8 * u, 8 * u, c); bizEl(x + k * 17 * u, y - 83 * u, 4.5 * u, 4.5 * u, b); }
    else { ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(x + k * 5 * u, y - 82 * u); ctx.lineTo(x + k * 22 * u, y - 96 * u); ctx.lineTo(x + k * 22 * u, y - 70 * u); ctx.closePath(); ctx.fill(); }
    bizEl(x + k * 14 * u, y - 5 * u, 11 * u, 7 * u, c); bizEl(x + k * 27 * u, y - 9 * u, 9 * u, 7 * u, c);
  }
  bizEl(x, y - 66 * u, 23 * u, 21 * u, c); bizEl(x, y - 58 * u, 11 * u, 8.5 * u, b); bizEl(x, y - 62 * u, 3.6 * u, 2.6 * u, o.pet === 'nyuszi' ? '#f08aa8' : '#2a2220');
  ctx.strokeStyle = '#2a2220'; ctx.lineWidth = 1.8 * u; ctx.lineCap = 'round'; ctx.beginPath(); if (well) ctx.arc(x, y - 58 * u, 5 * u, 0.2, Math.PI - 0.2); else ctx.arc(x, y - 50 * u, 4.5 * u, Math.PI + 0.3, -0.3); ctx.stroke();
  for (const k of [-1, 1]) { if (happy) { ctx.beginPath(); ctx.arc(x + k * 9.5 * u, y - 68 * u, 3.6 * u, Math.PI, 0); ctx.stroke(); } else { bizEl(x + k * 9.5 * u, y - 69 * u, 3.8 * u, 4.4 * u, '#2a2220'); bizEl(x + k * 9.5 * u + 1.2 * u, y - 70.5 * u, 1.3 * u, 1.3 * u, '#fff'); if (!well) { ctx.beginPath(); ctx.moveTo(x + k * 5 * u, y - 78 * u); ctx.lineTo(x + k * 13 * u, y - 75 * u); ctx.stroke(); } } }
  if (cured.includes('FEJ')) { ctx.fillStyle = '#7cc4ee'; ctx.fillRect(x - 17 * u, y - 85 * u, 34 * u, 9 * u); ctx.fillStyle = '#d8f0ff'; for (const q of [-10, 0, 10]) ctx.fillRect(x + (q - 1.5) * u, y - 85 * u, 3 * u, 9 * u); }
  if (cured.includes('HAS')) bizEmoji('🍵', x - 34 * u, y - 16 * u, 20 * u);
  if (cured.includes('MANCS')) { ctx.fillStyle = '#ffffff'; ctx.fillRect(x + 20 * u, y - 15 * u, 14 * u, 11 * u); ctx.fillStyle = '#e0304a'; ctx.fillRect(x + 26 * u, y - 13 * u, 2.4 * u, 7 * u); ctx.fillRect(x + 23.7 * u, y - 10.7 * u, 7 * u, 2.4 * u); }
  if (now) { const [hx, hy] = BIZ_HURT_AT[now], r = (6 + Math.sin(time * 5) * 1.6) * u; ctx.globalAlpha = 0.35; bizEl(x + hx * u, y + hy * u, r * 1.7, r * 1.7, '#ff2a2a'); ctx.globalAlpha = 0.85; bizEl(x + hx * u, y + hy * u, r * 0.8, r * 0.8, '#ff2a2a'); ctx.globalAlpha = 1; }
}
function drawBizIce(o, got, x, y, u) {                   // amennyi már kész: üres állvány → jégkrém forma / tölcsér → ízek
  if (!got.length) { bizEl(x, y, 34 * u, 6 * u, '#ffffff'); bizText('?', x, y - 22 * u, Math.round(40 * u), 200, '#8fb0ac'); return; }
  if (got[0] === 'JEGKREM') { bizEl(x, y, 34 * u, 6 * u, '#ffffff'); drawBizLolly(got.slice(1), o.mix.length, x, y, u); return; }
  bizEl(x, y, 26 * u, 5 * u, 'rgba(0,0,0,0.18)'); if (got[1]) drawBizCone(got[1], got.slice(2), x, y, u);
  else { ctx.strokeStyle = '#8fb0ac'; ctx.lineWidth = 2 * u; ctx.beginPath(); ctx.moveTo(x - 19 * u, y - 46 * u); ctx.lineTo(x + 19 * u, y - 46 * u); ctx.lineTo(x, y); ctx.closePath(); ctx.stroke(); }
  ctx.fillStyle = 'rgba(200,225,235,0.85)'; ctx.fillRect(x - 24 * u, y - 19 * u, 48 * u, 5 * u); for (const d of [-22, 19]) ctx.fillRect(x + d * u, y - 19 * u, 3 * u, 19 * u);   // tölcsértartó
}
function drawBizProduct(s, x, y, u) {
  const o = s.o, done = s.doneT > -Infinity, ov = (time - s.ovenT) / BIZ_OVEN_T; if (o.lep) { drawPiacProduct(s, x, y, u); return; } if (drawLearnProduct(s, x, y, u)) return;
  if (s.id === 'cukraszda') drawBizCake(s.got, x, y, u); else if (s.id === 'allatorvos') drawBizPet(o, s.got, x, y, u, done);
  else if (s.id === 'pizzeria') drawBizPizza(s.got, x, y, u, ov >= 0 && ov < 1 ? ov : -1, s.got.length === 1 ? Math.min(1, (time - s.okT) / 0.45) : 1); else if (s.id === 'viragbolt') drawBizBouquet(o, s.got, x, y, u); else if (s.id === 'fagyizo') drawBizIce(o, s.got, x, y, u); else if (s.id === 'fodrasz') drawHairGuest(s, x, y, u); else if (s.id === 'rendelo') drawClinicGuest(s, x, y, u); else if (s.id === 'fabrika') drawFabProduct(s, x, y, u); else if (s.id === 'konyves') drawKonyvProduct(s, x, y, u); else if (s.id === 'menhely') drawBizShelter(s, x, y, u, done);
  else { bizEl(x, y, 44 * u, 7 * u, '#ffffff'); drawBizBurger(s.got, x, y - 2 * u, u); }
}
function drawBizBubble(s, B) {                           // a vevő buborékja: képpel mutatja, mit kér; ami már megvan, ✔-t kap
  const o = s.o, st = bizNow(s), x = B.x + B.w / 2; ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#4a3a2c'; ctx.lineWidth = 2.5;
  const R = !!(o.svc || o.care), tx = R ? B.x + B.w - 2 : B.x + 2, tip = R ? B.x + B.w + 14 : B.x - 14;   // a beszélő felé mutat (a fodrásznál a vendég jobbra ül)
  ctx.beginPath(); ctx.moveTo(tx, B.y + B.h * 0.45); ctx.lineTo(tip, B.y + B.h * 0.62); ctx.lineTo(tx, B.y + B.h * 0.66); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.fillRect(B.x, B.y, B.w, B.h); ctx.strokeRect(B.x, B.y, B.w, B.h); ctx.fillRect(R ? B.x + B.w - 4 : B.x, B.y + B.h * 0.46, 4, B.h * 0.19);
  if (o.form) { drawFabWish(s, B); return; }
  if (o.book) { drawKonyvWish(s, B); return; }
  const cy = B.y + B.h / 2, dark = '#3a2c20', f = Math.max(11, Math.min(18, B.h * 0.15));
  if (s.doneT > -Infinity) { bizEmoji(s.like ? '😍' : '😊', x, cy - f * 0.7, Math.min(B.h * 0.5, B.w * 0.5)); bizText(s.id === 'allatorvos' || s.id === 'rendelo' ? 'KÖSZÖNÖM, DOKI!' : s.like ? 'PONT ILYET AKARTAM!' : s.id === 'menhely' ? 'SZERETNI FOGOM!' : s.id === 'fodrasz' ? 'DE JÓL NÉZEK KI!' : 'KÖSZÖNÖM!', x, B.y + B.h - 8, f, B.w - 10, dark); return; }
  if (drawLearnBubble(s, B, f, dark)) return;
  if (o.need) {                                          // darabszámok: soronként egy fajta, annyi kép, ahányat kér
    const K = Object.keys(o.need), n = K.length + (o.bow ? 1 : 0), rh = (B.h - 8) / n, sz = Math.min(rh * 0.86, (B.w - 34) / 4.4, o.lep ? Math.max(16, (B.w - 136) / Math.max(...Object.values(o.need))) : Infinity);   // a második soron az áru nevének is marad hely
    K.forEach((k, i) => { const y = B.y + 4 + rh * (i + 0.5), have = s.got.filter((g) => g === k).length; bizText(String(o.need[k]), B.x + 14, y + f * 0.4, Math.round(f * 1.2), 30, dark); for (let j = 0; j < o.need[k]; j++) { const ix = B.x + 30 + sz * (j + 0.5); if (j < have) { bizEl(ix, y, sz * 0.46, sz * 0.46, '#bff0c4'); } drawBizThing(k, ix, y, sz * 0.8); if (j < have) bizText('✔', ix + sz * 0.28, y + sz * 0.42, Math.round(sz * 0.42), 40, '#1f8a3a'); } if (o.lep) { const x0 = B.x + 36 + sz * o.need[k], w = B.x + B.w - 6 - x0; bizText(bizThing(k)[1], x0 + w / 2, y + f * 0.35, f, w, dark); } });   // a második soron a neve is ott van
    if (o.bow) drawBizThing(o.bow, o.bag ? B.x + 30 + sz / 2 : x, B.y + 4 + rh * (n - 0.5), Math.min(rh * 0.8, sz)); if (o.bag) bizText(`${PIAC_BAG[o.bag][1]} HÁTIZSÁK`, x + B.w * 0.12, B.y + 4 + rh * (n - 0.5) + f * 0.35, f, B.w * 0.7, dark); return;
  }
  if (o.lep) { drawPiacWish(s, B, f, dark); return; }
  if (o.stack) {                                         // a kért torony; a következő réteget nyíl mutatja
    const tot = o.stack.reduce((a, k) => a + BIZ_LAYER[k], 0), u = Math.min((B.h - 16) / tot, B.w / 100); let y = B.y + B.h - 7;
    o.stack.forEach((k, i) => { const h = drawBizLayer(k, x, y, u); if (i < s.got.length) bizText('✔', B.x + B.w - 14, y - h / 2 + 5, 15, 30, '#1f8a3a'); else if (i === s.got.length) bizText('▶', B.x + 13, y - h / 2 + 5, 15, 30, '#c7563f'); y -= h; }); return;
  }
  if (o.seq) { const n = o.seq.length, sz = Math.min((B.w - 12) / n, B.h * 0.4); for (let i = 0; i < n; i++) { const fx = x + (i - (n - 1) / 2) * sz; if (i < BIZ_PATTERN_SHOWN + s.got.length) drawBizFlower(o.seq[i], fx, cy - B.h * 0.12, sz * 0.42); else bizText('?', fx, cy - B.h * 0.12 + sz * 0.25, Math.round(sz * 0.8), 60, '#a08a6a'); } drawBizThing(o.bow, x, B.y + B.h * 0.8, B.h * 0.3); return; }
  if (o.care) { drawClinicWish(s, B, dark); return; }
  if (o.svc) { drawHairWish(s, B, dark); return; }
  if (o.adopt) { drawBizWish(s, B, f, dark); return; }
  if (o.ice) {                                           // balra a kész kép, jobbra a teendők sorban: ami megvan, ✔-t kap
    const lolly = o.ice === 'JEGKREM', L = lolly ? o.mix : [o.cone, ...o.scoops], had = s.got.slice(1), u = Math.min((B.h - f - 18) / 106, B.w / 130), by = B.y + B.h - f - 12, lx = B.x + B.w * 0.3;
    if (lolly) drawBizLolly(L, L.length, lx, by, u); else drawBizCone(o.cone, o.scoops, lx, by, u);
    const rh = (B.h - f - 16) / L.length, sz = Math.min(rh * 0.92, B.w * 0.3);
    L.forEach((k, i) => { const y = by - rh * (i + 0.5), ok = lolly ? had.includes(k) : i < had.length; drawBizThing(k, B.x + B.w * 0.68, y, sz * 0.9); if (ok) bizText('✔', B.x + B.w - 16, y + 6, Math.round(Math.max(13, Math.min(22, sz * 0.4))), 26, '#1f8a3a'); });
    bizText(lolly ? 'JÉGKRÉMET KÉREK!' : `${o.scoops.length} GOMBÓCOT KÉREK!`, x, B.y + B.h - 7, f, B.w - 10, dark); return;
  }
  if (s.id === 'allatorvos') {
    const now = st.end ? 'SIMI' : st.ok[0], show = st.end || s.got.length % 2 === 1; bizEmoji(st.end ? '🤗' : '🤕', show && !st.end ? x - B.w * 0.22 : x, cy - f * 0.6, Math.min(B.h, B.w) * 0.42); if (show && !st.end) drawBizThing(now, x + B.w * 0.2, cy - f * 0.6, Math.min(B.h, B.w) * 0.46);
    bizText(st.end ? 'MÁR JÓL VAGYOK!' : show ? 'EZ SEGÍT!' : `FÁJ A ${BIZ_THING[now][1]}${now === 'MANCS' ? 'OM' : now === 'HAS' ? 'AM' : 'EM'}!`, x, B.y + B.h - 8, f, B.w - 10, dark); return;
  }
  bizEmoji('🍰', x - B.w * 0.18, cy - f * 0.7, Math.min(B.h, B.w) * 0.42); drawBizThing(o.wish, x + B.w * 0.2, cy - f * 0.7, Math.min(B.h, B.w) * 0.36); bizText(`AZ ${BIZ_THING[o.wish][1]} A KEDVENCEM`.replace('AZ CS', 'A CS').replace('AZ V', 'A V'), x, B.y + B.h - 8, f, B.w - 10, dark);
}
const BIZ_CLOTHES = ['#e07bb0', '#3f8fd0', '#5aa84a', '#d98a3a', '#8a5fc4', '#c0453a', '#2f9f9a', '#e0b43a'];
const BIZ_HAIR = ['#6b3f22', '#f0c050', '#2a2220', '#b5502a', '#8a5a34', '#d9d4cc', '#3a2c20', '#e8a860'];
function drawBizGuest(o, happy) {                        // a vevő szemből (láb: 0,0; ~32 egység magas): haj, arc, ruha a sorszámából
  const c = BIZ_CLOTHES[o.who], hair = BIZ_HAIR[(o.who * 3 + o.n) % BIZ_HAIR.length], long = (o.who + o.n) % 2 === 0, sk = ['#f2cfa6', '#e0b080', '#a8744a'][(o.who + o.n) % 3], blink = (time + o.who) % 3.4 < 0.12;
  if (long) { bizEl(0, -19, 8, 9, hair); ctx.fillStyle = hair; ctx.fillRect(-8, -19, 16, 8); }
  bizEl(0, -7, 8.5, 9, c); for (const d of [-1, 1]) bizEl(d * 8, happy ? -13 : -6, 2.4, 5, c, happy ? d * 0.7 : d * -0.25); for (const d of [-1, 1]) bizEl(d * (happy ? 11 : 8.8), happy ? -17 : -1.6, 2, 2, sk);
  bizEl(0, -21, 7, 7.2, sk); ctx.fillStyle = hair; ctx.beginPath(); ctx.arc(0, -22.4, 7.4, Math.PI, 0); ctx.quadraticCurveTo(2, -26, -7.4, -22.4); ctx.fill();
  for (const d of [-1, 1]) { if (blink) { ctx.fillStyle = '#2a2220'; ctx.fillRect(d * 2.8 - 1, -20.6, 2, 0.5); } else { bizEl(d * 2.8, -20.6, 0.95, 1.25, '#2a2220'); bizEl(d * 2.8 + 0.3, -21, 0.35, 0.35, '#fff'); } bizEl(d * 4.4, -18, 1.3, 0.8, 'rgba(240,110,110,0.45)'); }
  ctx.strokeStyle = '#8a3a2a'; ctx.lineWidth = 0.7; ctx.lineCap = 'round'; ctx.beginPath(); ctx.arc(0, -18.6, happy ? 2.6 : 1.9, 0.25, Math.PI - 0.25); ctx.stroke();
  if (o.hat) { ctx.fillStyle = '#d6342b'; ctx.beginPath(); ctx.arc(0, -23.6, 7.6, Math.PI, 0); ctx.fill(); ctx.fillStyle = '#ffffff'; ctx.fillRect(-8, -24.6, 16, 2.4); bizEl(0, -32, 2, 2, '#fff'); }
  if (o.turista) drawBankTurist();
}
function drawBizScene() {
  const s = player.shop, b = bizOf(s.id), L = bizOpts(s), V = bizView(W, H, L.length), st = bizNow(s), hearts = bizOwn[s.id] || 0, lv = bizLevel(hearts), done = s.doneT > -Infinity, u = done ? Math.min(1, (time - s.doneT) / BIZ_DONE_T) : 0;
  ctx.fillStyle = rvGrad(0, 0, 0, V.cy, [[0, bizTint(b.color, 0.8)], [1, bizTint(b.color, 0.6)]], bizTint(b.color, 0.7)); ctx.fillRect(0, 0, W, H);
  const look = szepLook(s.id), awn = szepOn(look, 'ponyva') ? SZ_BULB6[szepStyle(look, 'ponyva')] : b.color;
  if (!drawSzepWall(look, W, V.cy)) { ctx.fillStyle = 'rgba(255,255,255,0.28)'; for (let x = 0; x < W; x += 56) ctx.fillRect(x, 0, 28, V.cy); }                       // csíkos tapéta
  for (let i = 0, n = Math.ceil(W / 44); i < n; i++) { ctx.fillStyle = i % 2 ? '#ffffff' : awn; ctx.fillRect(i * 44, 0, 44, 10); bizEl(i * 44 + 22, 10, 22, 11, i % 2 ? '#ffffff' : awn); }   // ponyva
  if (lv >= 1) ['#ff6f9f', '#ffd23a', '#5fc0e8'].forEach((c, i) => { const x = W * 0.56 + i * 22, y = H * 0.24 + Math.sin(time * 1.3 + i) * 5 - (i % 2) * 14; ctx.strokeStyle = '#8a7a68'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(W * 0.56 + 22, V.cy); ctx.stroke(); bizEl(x, y, 12, 15, c); });   // lufik
  if (lv >= 2) for (let i = 0; i < 16; i++) bizEl(W * (i + 0.5) / 16, 66 + Math.sin(i * 1.9) * 4, 4, 5, (Math.floor(time * 2) + i) % 3 ? ['#ffd23a', '#ff7f6a', '#7fd8a0'][i % 3] : '#fff8d8');   // fényfüzér
  const inRoom = playInRoom(s); if (!inRoom) drawSzepScene(s.id, V); if (lv >= 3) { const busy = ['fa', 'zokni', 'koszoru', 'cica', 'ajandek'].some((k) => szepOn(look, k)); bizEmoji('🏆', busy ? V.exit.x + 14 : W * 0.93, busy ? H * 0.27 : V.cy - 24, busy ? 28 : 40); }
  const bad = time - s.badT < 1.8, room = inRoom; if (room) drawPlayRoom(s, playRoom); else if (s.id === 'jatszohaz') drawPlayClose(s, playRoom, V); else {
  const come = Math.min(1, (time - s.t0) / 0.5), leave = done ? Math.max(0, (u - 0.75) * 4) : 0, C = V.cust, cx = C.x - (1 - come + leave) * W * 0.3;   // a vevő besétál, a végén kimegy
  const am = s.o.day === 'reggel'; if (s.id === 'fabrika') drawFabWindow(s, V, 'REGGEL'); else if (s.id === 'konyves') drawFabWindow(s, V, 'DÉLELŐTT');   // ilyenkor nincs vevő: a polc látszik
  if (am) (s.id === 'konyves' ? drawKonyvLeft : drawFabLeft)(s, V); else if (s.id === 'fodrasz') drawHairMirror(s, V); else if (s.id === 'rendelo') drawClinicCard(s, V);
  else { ctx.save(); ctx.translate(cx, V.cy + H * 0.06 + (done ? -Math.abs(Math.sin(time * 7)) * H * 0.02 : 0)); ctx.scale(C.k, C.k); drawBizGuest(s.o, done); ctx.restore(); }
  ctx.fillStyle = '#b98552'; ctx.fillRect(0, V.cy, W, H - V.cy); ctx.fillStyle = '#d9a56c'; ctx.fillRect(0, V.cy, W, Math.max(8, H * 0.035)); ctx.fillStyle = '#a0703f'; for (let x = 0; x < W; x += 90) ctx.fillRect(x, V.cy + H * 0.05, 3, H); if (szepOn(look, 'padlo')) drawSzepFloor(szepStyle(look, 'padlo'), 0, V.cy + Math.max(8, H * 0.035), W, H, 26);   // pult
  const paying = s.cash && !done; if (!am && come >= 1 && !leave && !paying) drawBizBubble(s, s.o.task || s.o.adopt || s.o.svc || s.o.care || s.o.form || s.o.book || s.o.lep ? bizWide(V) : V.bubble);
  if (paying) drawCash(s, V.pay, bad); const I = V.item, pop = time - s.okT < 0.25 ? 1 + 0.08 * Math.sin((time - s.okT) / 0.25 * Math.PI) : 1; if (!paying) drawBizProduct(s, I.x, I.y, I.s / 104 * pop);
  if (done) {                                            // siker: szívek, pénz
    for (let i = 0; i < 9; i++) { const v = Math.min(1, u * 1.3 + (i % 3) * 0.1); ctx.globalAlpha = Math.max(0, 1 - v); bizEmoji(i % 3 ? '❤️' : '⭐', I.x + (i - 4) * I.s * 0.13, I.y - I.s * (0.3 + v * 0.6), 24); } ctx.globalAlpha = 1;
  }
  }
  // felirat: a kérdés, siker után a szív; rossz gombnál biztatás; a pénztárnál csak kép van (drawCash), a fizetséget a drawPaid mutatja
  const open = !bad && time - s.newT < 2, msg = open ? `KINYITOTT: ${b.label}!` : done ? `+1 ❤️${s.food ? '  FRISS VOLT!' : ''}${s.deco ? '  ÚJ DÍSZ A BOLTBAN!' : ''}` : time - s.ovenT < BIZ_OVEN_T ? 'SÜL…' : bad ? (learnHint(s) ? 'MAJDNEM! NÉZD, MI VILLOG!' : 'MAJDNEM! PRÓBÁLD ÚJRA!') : st.ask;
  if (!room && !(s.cash && !done)) { ctx.fillStyle = done || open ? '#2f8f4a' : bad ? '#c7743f' : 'rgba(20,16,12,0.82)'; const aw = V.ask.w; ctx.fillRect(V.ask.x - aw / 2, V.ask.y, aw, V.ask.h); bizText(msg, V.ask.x, V.ask.y + 20, 17, aw - 14); }
  if (hairWork(s)) drawHairBar(s, V);
  const wait = bizBusy(s), fresh = L.includes('FRISS') ? bizFresh(s.id) : ''; if (done && s.id !== 'jatszohaz') drawPaid(s, V.done); else L.forEach((k, i) => {
    const q = V.btn[i], on = s.sel === i, hint = bad && learnHint(s) && st.ok.includes(k) && Math.floor(time * 5) % 2 === 0; ctx.globalAlpha = wait ? 0.45 : 1;
    ctx.fillStyle = hint ? '#9ff0a8' : k === 'FRISS' ? '#fff0b0' : '#fffaf0'; ctx.fillRect(q.x, q.y, q.w, q.h); ctx.strokeStyle = hint ? '#1f8a3a' : on ? '#c7563f' : '#8a6a48'; ctx.lineWidth = hint || on ? 5 : 2; ctx.strokeRect(q.x, q.y, q.w, q.h);
    const sz = Math.min(q.w * 0.8, q.h - 28); if (k === 'FRISS') { drawWare(fresh, q.x + q.w / 2, q.y + 6 + sz / 2, sz * 0.8); bizText(`⭐ FRISS +${bizBonus(fresh)} Ft`, q.x + q.w / 2, q.y + q.h - 8, 14, q.w - 8, '#3a2c20'); }
    else { const T = bizWords(k, q.w), two = T.length > 1 && q.w < 140; if (!drawLearnThing(k, q.x + q.w / 2, q.y + (T[0] ? 6 : 14) + sz / 2, sz, s.o)) drawBizThing(k, q.x + q.w / 2, q.y + 6 + (sz - (two ? 12 : 0)) / 2, sz - (two ? 12 : 0)); (two ? [T[0], T.slice(1).join(' ')] : [T.join(' ')]).forEach((t, j, A) => bizText(t, q.x + q.w / 2, q.y + q.h - 8 - (A.length - 1 - j) * 13, 14, q.w - 8, '#3a2c20')); }
  });
  ctx.globalAlpha = 1; const E = V.exit, out = s.sel >= L.length && !hairWork(s) && !playFree(s); ctx.fillStyle = '#c7563f'; ctx.fillRect(E.x, E.y, E.w, E.h); ctx.strokeStyle = out ? '#ffffff' : '#7a2f20'; ctx.lineWidth = out ? 5 : 2; ctx.strokeRect(E.x, E.y, E.w, E.h); bizText('🚪 KI', E.x + E.w / 2, E.y + 29, 18, E.w - 8);
  const S = V.snd; ctx.fillStyle = 'rgba(20,16,12,0.82)'; ctx.fillRect(S.x, S.y, S.w, S.h); bizEmoji(snd.on ? '🔊' : '🔇', S.x + S.w / 2, S.y + S.h / 2 + 1, 24); const Q = V.pal; ctx.fillStyle = 'rgba(255,216,74,0.95)'; ctx.fillRect(Q.x, Q.y, Q.w, Q.h); bizEmoji('🎨', Q.x + Q.w / 2, Q.y + Q.h / 2 + 1, 26);
  const h = V.head; ctx.fillStyle = 'rgba(20,16,12,0.82)'; ctx.fillRect(h.x, h.y, h.w, h.h); if (h.w < 340) { bizText(b.label, h.x + h.w / 2, h.y + 18, 15, h.w - 14); bizText(`❤️ ${hearts}   💰 ${player.money} Ft`, h.x + h.w / 2, h.y + 37, 15, h.w - 14); } else bizText(`${b.label}   ❤️ ${hearts}   💰 ${player.money} Ft`, h.x + h.w / 2, h.y + 29, 18, h.w - 14); drawSzepSign(s.id, h); ctx.textAlign = 'left'; ctx.lineCap = 'butt';
}
function drawBizSoon(x, y, z, near) {                    // üres üzlet: leeresztett redőny, rajta tábla
  ctx.fillStyle = '#c4bdb0'; ctx.fillRect(x, y, z.w, z.h); ctx.fillStyle = '#a9a296'; for (let q = y + 10; q < y + z.h - 6; q += 12) ctx.fillRect(x + 10, q, z.w - 20, 8);
  const h = Math.min(66, z.h * 0.5), ty = y + (z.h - h) / 2, w = z.w - 20; ctx.fillStyle = '#7a5a3a'; ctx.fillRect(x + 8, ty - 2, w + 4, h + 4); ctx.fillStyle = '#ffe9a8'; ctx.fillRect(x + 10, ty, w, h);
  bizText('HAMAROSAN', x + z.w / 2, ty + h * 0.43, Math.round(h * 0.3), w - 10, '#5a3a1c'); bizText('NYITUNK', x + z.w / 2, ty + h * 0.82, Math.round(h * 0.3), w - 10, '#5a3a1c');
  if (near) { ctx.strokeStyle = '#c7563f'; ctx.lineWidth = 4; ctx.strokeRect(x - 3, y - 3, z.w + 6, z.h + 6); }
}
function drawBizHall(ox, oy, rw, rh) {                   // a BOLTSOR: a kirakatok
  const L = bizLayout(rw, rh), t = player.inHouse && !menuActive() ? bizTarget(player.inHouse, player.ix, player.iy) : null;
  ctx.fillStyle = '#e6dccb'; ctx.fillRect(ox + 8, oy + 8, rw - 16, rh - 16); ctx.fillStyle = '#d8cbb4'; for (let y = 0; y < rh - 40; y += 48) for (let x = (y / 48) % 2 ? 0 : 48; x < rw - 40; x += 96) ctx.fillRect(ox + 8 + x, oy + 8 + y, 48, Math.min(48, rh - 16 - y));
  drawSzepFloorRow(ox, oy, rw, rh);
  { const [t, c] = rowNews(time) || rowSign(), w = Math.min(rw - 60, 520), y = oy + rh * 0.44 - 1; ctx.fillStyle = c; ctx.fillRect(ox + rw / 2 - w / 2, y, w, 30); bizText(t, ox + rw / 2, y + 21, 18, w - 16); }   // melyik település sora, és mennyi van meg
  const shut = rowBlock();
  L.units.forEach((z, i) => {
    const b = bizOf(z.id), x = ox + z.x - z.w / 2, y = oy + z.y - z.h / 2, near = t && t.i === i; if (!b) { drawBizSoon(x, y, z, near); return; } const own = bizHas(b.id);
    ctx.fillStyle = own ? bizTint(b.color, 0.6) : '#b9b2a6'; ctx.fillRect(x, y, z.w, z.h); ctx.fillStyle = own ? '#fff6dc' : '#8f897f'; ctx.fillRect(x + 12, y + 34, z.w - 24, z.h - 74);   // fal, kirakat
    const look = own ? szepLook(b.id) : {}, awn = !own ? '#9a948a' : szepOn(look, 'ponyva') ? SZ_BULB6[szepStyle(look, 'ponyva')] : b.color;
    if (own) { ctx.save(); ctx.translate(x, y); ctx.beginPath(); ctx.rect(0, 0, z.w, z.h - 36); ctx.clip(); if (drawSzepWall(look, z.w, z.h - 36)) { ctx.fillStyle = '#fff6dc'; ctx.fillRect(12, 34, z.w - 24, z.h - 74); } ctx.restore(); drawSzepUnit(b.id, x, y, z.w, z.h); }
    for (let k = 0, n = 8, sw = z.w / n; k < n; k++) { ctx.fillStyle = k % 2 ? '#ffffff' : awn; ctx.fillRect(x + k * sw, y, sw + 0.5, 20); bizEl(x + (k + 0.5) * sw, y + 20, sw / 2, 7, k % 2 ? '#ffffff' : awn); }
    ctx.globalAlpha = own ? 1 : 0.55; bizEmoji(b.icon, ox + z.x, y + 34 + (z.h - 74) / 2 + 2, Math.min(64, z.h - 82)); ctx.globalAlpha = 1;
    ctx.fillStyle = own ? b.color : '#5a544c'; ctx.fillRect(x, y + z.h - 36, z.w, 36); bizText(b.label, ox + z.x, y + z.h - 11, 21, z.w - 12); if (own) drawSzepUnitSign(b.id, x, y, z.w, z.h);
    if (own) { const lv = bizLevel(bizOwn[b.id]); bizText(`❤️ ${bizOwn[b.id]}${lv ? '  ' + '⭐'.repeat(lv) : ''}`, ox + z.x, y + z.h + 18, 16, z.w, '#3a2c20'); }
    else if (shut) { ctx.fillStyle = '#6a645c'; ctx.fillRect(x, y + z.h + 3, z.w, 22); bizText('🔒', ox + z.x, y + z.h + 19, 15, z.w - 6); }
    else { const price = bizPrice(z.id); ctx.fillStyle = player.money >= price ? '#2f8f4a' : '#8a5a4a'; ctx.fillRect(x, y + z.h + 3, z.w, 22); bizText(price ? `KINYITOM: ${price} Ft` : 'KINYITOM: INGYEN', ox + z.x, y + z.h + 19, 14, z.w - 6); }
    if (near) { ctx.strokeStyle = '#c7563f'; ctx.lineWidth = 4; ctx.strokeRect(x - 3, y - 3, z.w + 6, z.h + 6); }
  });
  drawSzepRow(ox, oy, rw, rh);
  ctx.textAlign = 'left';
}
