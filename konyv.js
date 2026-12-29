'use strict';
// Kliens-modul (a game.js ELŐTT töltődik, közös globális tér): betöltéskor csak definiál; a többi modul neveit csak a függvények használják, futás közben.
// ===== KÖNYVESBOLT (ADR-0067): délelőtt te írod a könyveket, délután a vevők színt és fajtát kérnek =====
// Két szakasz, a bolt saját idejével (mint a FABRIKA): konyv.open = false: délelőtt (könyv / füzet / újság → fajta → szín → a tartalma → POLCRA),
// true: délután (a kért színű ÉS fajtájú darabot kell levenni a polcról; ami nincs ott, azt megírhatod neki). KONYV_MIN darabtól nyithatsz; ha elfogy a polc, új délelőtt jön.
// Egy darab: { t: fajta, c: szín, w: tartalom }; mentés: packBiz `konyv` mezője. Számoláshoz és betűkhöz a learn.js beállításai (learn.max, learn.letters).
// Új fajta: KONYV_TYPE sor + konyvSteps ág (mit írunk bele) + drawKonyvPage ág (hogyan látszik) + jel a drawKonyv-ben. Új szín: KONYV_COLOR sor.
const KONYV_MIN = 3, KONYV_MAX = 6;
const KONYV_GROUP = Object.freeze({ KONYV: ['MESE', 'KEPES', 'SZAMOLO'], FUZET: ['ZENE', 'ISKOLA'], UJSAG: ['UJSAG', 'MAGAZIN'] }), KONYV_GROUPS = Object.keys(KONYV_GROUP).map((k) => 'KG_' + k);
const KONYV_TYPE = Object.freeze({
  MESE: { label: 'MESEKÖNYV', half: ['MESE-', 'KÖNYV'], say: 'MESEKÖNYVET' }, KEPES: { label: 'KÉPESKÖNYV', half: ['KÉPES-', 'KÖNYV'], say: 'KÉPESKÖNYVET' }, SZAMOLO: { label: 'SZÁMOLÓ', say: 'SZÁMOLÓT' },
  ZENE: { label: 'ZENEFÜZET', half: ['ZENE-', 'FÜZET'], say: 'ZENEFÜZETET' }, ISKOLA: { label: 'ISKOLAFÜZET', half: ['ISKOLA-', 'FÜZET'], say: 'ISKOLAFÜZETET' }, UJSAG: { label: 'ÚJSÁG', say: 'ÚJSÁGOT' }, MAGAZIN: { label: 'FOLYÓIRAT', half: ['FOLYÓ-', 'IRAT'], say: 'FOLYÓIRATOT' },
});
const KONYV_COLOR = Object.freeze({ CITROM: ['#ffe62e', 'CITROMSÁRGA', ['CITROM-', 'SÁRGA']], PIROS: ['#e0332e', 'PIROS'], KEK: ['#3f86dc', 'KÉK'], ZOLD: ['#4fae4a', 'ZÖLD'], ROZSA: ['#ff8cc0', 'RÓZSASZÍN', ['RÓZSA-', 'SZÍN']], LILA: ['#9a62d6', 'LILA'] });
const KONYV_TYPES = Object.keys(KONYV_TYPE), KONYV_COLORS = Object.keys(KONYV_COLOR), KONYV_PAINTS = KONYV_COLORS.map((c) => 'KC_' + c);
const KONYV_PICK = Object.freeze({                       // amiből írunk: [kép, SZÓ a gombon, a sor a lapon]
  CICA: ['🐱', 'KISCICA', 'VOLT EGY KISCICA.'], KIRALY: ['👸', 'KIRÁLYLÁNY', 'VOLT EGY KIRÁLYLÁNY.'], SARKANY: ['🐉', 'SÁRKÁNY', 'VOLT EGY SÁRKÁNY.'], UNI: ['🦄', 'UNIKORNIS', 'VOLT EGY UNIKORNIS.'],
  ERDO: ['🌲', 'ERDŐ', 'AZ ERDŐBEN LAKOTT.'], VAR: ['🏰', 'VÁR', 'EGY VÁRBAN LAKOTT.'], TENGER: ['🌊', 'TENGER', 'A TENGERNÉL LAKOTT.'], HOLD: ['🌙', 'HOLD', 'A HOLDON LAKOTT.'],
  KINCS: ['💎', 'KINCS', 'KINCSET TALÁLT.'], BARAT: ['🐻', 'BARÁT', 'BARÁTOT TALÁLT.'], TORTA: ['🎂', 'TORTA', 'TORTÁT TALÁLT.'], TERKEP: ['🗺️', 'TÉRKÉP', 'TÉRKÉPET TALÁLT.'],
  BULI: ['🎉', 'BULI', 'NAGY BULI LETT!'], ALOM: ['😴', 'ALVÁS', 'JÓT ALUDTAK UTÁNA.'], HAZA: ['🏠', 'HAZAMENT', 'BOLDOGAN HAZAMENT.'], UTAZAS: ['🚀', 'UTAZÁS', 'AZTÁN ELUTAZTAK.'],
  RAJZ_NAP: ['🌞', 'NAP'], RAJZ_HAL: ['🐟', 'HAL'], RAJZ_ALMA: ['🍎', 'ALMA'], RAJZ_LO: ['🐴', 'LÓ'], RAJZ_HAZ: ['🏠', 'HÁZ'], RAJZ_VIRAG: ['🌸', 'VIRÁG'],
  DO: ['', 'DÓ'], RE: ['', 'RÉ'], MI: ['', 'MI'], FA: ['', 'FÁ'], SZO: ['', 'SZÓ'],
  KISCICAK: ['🐈', 'KISCICÁK', 'KISCICÁK SZÜLETTEK!'], CIRKUSZ: ['🎪', 'CIRKUSZ', 'JÖN A CIRKUSZ!'], VERSENY: ['🏆', 'VERSENY', 'NAGY VERSENY LESZ!'],
  NAPOS: ['☀️', 'NAPOS', 'HOLNAP SÜT A NAP.'], ESOS: ['🌧️', 'ESŐS', 'HOLNAP ESIK AZ ESŐ.'], HAVAS: ['❄️', 'HAVAS', 'HOLNAP ESIK A HÓ.'],
  REJTVENY: ['🧩', 'REJTVÉNY', 'A VÉGÉN: REJTVÉNY'], RECEPT: ['🥞', 'RECEPT', 'A VÉGÉN: RECEPT'], VICC: ['😂', 'VICC', 'A VÉGÉN: VICC'],
  ALLATOK: ['🐼', 'ÁLLATOK', 'MINDEN AZ ÁLLATOKRÓL'], DIVAT: ['👗', 'DIVAT', 'MINDEN A DIVATRÓL'], SPORT: ['⚽', 'SPORT', 'MINDEN A SPORTRÓL'], AUTOK: ['🚗', 'AUTÓK', 'MINDEN AZ AUTÓKRÓL'],
  TESZT: ['✅', 'TESZT', 'BENNE: TESZT'], POSZTER: ['🖼️', 'POSZTER', 'BENNE: POSZTER'], KIFESTO: ['🖍️', 'KIFESTŐ', 'BENNE: KIFESTŐ'],
  KARKOTO: ['📿', 'KARKÖTŐ', 'AJÁNDÉK: KARKÖTŐ'], LEGGOMB: ['🎈', 'LUFI', 'AJÁNDÉK: LUFI'], MATRICAK: ['🌟', 'MATRICA', 'AJÁNDÉK: MATRICA'],
});
const KONYV_ASK = Object.freeze({                        // fajta → a lépések: [kérdés, választék]; minden választás jó
  MESE: [['KIRŐL SZÓL A MESE?', ['CICA', 'KIRALY', 'SARKANY', 'UNI']], ['HOL LAKOTT?', ['ERDO', 'VAR', 'TENGER', 'HOLD']], ['MIT TALÁLT?', ['KINCS', 'BARAT', 'TORTA', 'TERKEP']], ['MI LETT A VÉGE?', ['BULI', 'ALOM', 'HAZA', 'UTAZAS']]],
  KEPES: ['MIT RAJZOLSZ ELŐSZÖR?', 'MI LEGYEN MELLETTE?', 'ÉS MÉG MI LEGYEN RAJTA?'].map((q) => [q, ['RAJZ_NAP', 'RAJZ_HAL', 'RAJZ_ALMA', 'RAJZ_LO', 'RAJZ_HAZ', 'RAJZ_VIRAG']]),
  ZENE: ['ÍRJ EGY DALT! MI AZ ELSŐ HANG?', 'MI A MÁSODIK HANG?', 'MI A HARMADIK HANG?', 'MI AZ UTOLSÓ HANG?'].map((q) => [q, ['DO', 'RE', 'MI', 'FA', 'SZO']]),
  UJSAG: [['MI A LEGNAGYOBB HÍR?', ['KISCICAK', 'CIRKUSZ', 'VERSENY']], ['MILYEN IDŐ LESZ HOLNAP?', ['NAPOS', 'ESOS', 'HAVAS']], ['MI LEGYEN A VÉGÉN?', ['REJTVENY', 'RECEPT', 'VICC']]],
  MAGAZIN: [['MIRŐL SZÓLJON?', ['ALLATOK', 'DIVAT', 'SPORT', 'AUTOK']], ['MI LEGYEN BENNE?', ['TESZT', 'POSZTER', 'KIFESTO']], ['MI LEGYEN AZ AJÁNDÉK?', ['KARKOTO', 'LEGGOMB', 'MATRICAK']]],
});
const KONYV_NOTE = Object.freeze({ DO: ['#e0332e', 0], RE: ['#f08a2c', 1], MI: ['#e0b400', 2], FA: ['#4fae4a', 3], SZO: ['#3f86dc', 4] });   // hang → [szín, magasság]
const KONYV_SUM = /^\d{1,2} [+−] \d{1,2} = \d{1,2}$/, KONYV_WORD = /^[A-ZÁÉÍÓÖŐÚÜŰ]{2,5}$/;
let konyv = { shelf: [], open: false };                  // shelf: { t, c, w } darabok (≤ KONYV_MAX); open: délután van
const konyvKey = (b) => `KB_${b.t}_${b.c}`;              // egy polcon lévő darab gombja

// ---- mentés: [nyitva 0/1, [[fajta, szín, [tartalom]], …]] ----
const packKonyv = (o = konyv) => [o.open ? 1 : 0, o.shelf.map((b) => [b.t, b.c, b.w.slice()])];
function cleanKonyvText(t, w) {                          // ismeretlen vagy hiányos tartalom: üres lap, a könyv megmarad
  if (!Array.isArray(w)) return []; const A = KONYV_ASK[t];
  if (A) return w.length === A.length && w.every((k, i) => A[i][1].includes(k)) ? w.slice() : [];
  return w.length <= 3 && w.every((k) => typeof k === 'string' && (KONYV_SUM.test(k) || (t === 'ISKOLA' && KONYV_WORD.test(k)))) ? w.slice() : [];
}
function cleanKonyv(o) {
  const shelf = Array.isArray(o) && Array.isArray(o[1]) ? o[1].filter((q) => Array.isArray(q) && hasOwn(KONYV_TYPE, q[0]) && hasOwn(KONYV_COLOR, q[1])).slice(0, KONYV_MAX).map((q) => ({ t: q[0], c: q[1], w: cleanKonyvText(q[0], q[2]) })) : [];
  return { shelf, open: shelf.length > 0 && o[0] === 1 };
}

// ---- a rendelés és a menete (a bizOrder / bizStage hívja) ----
function konyvOrder(o, n, seed) {
  const R = learnRnd(n * 7 + (konyv.open ? 0 : konyv.shelf.length), seed), top = o.lv ? Math.min(20, learn.max) : 10, words = R.mix([...new Set([...Object.keys(SCHOOL_PICS), ...Object.keys(LEARN_PICS)])].filter((w) => w.length <= 5 && learnKnows(w)));
  let first = ''; const sums = [0, 1, 2].map((i) => { let a, b; do { a = R.int(2, top - 2); b = R.int(1, i === 1 ? a - 1 : top - a); } while (i === 2 && `${a} + ${b}` === first); if (!i) first = `${a} + ${b}`; const res = i === 1 ? a - b : a + b; return { txt: `${a} ${i === 1 ? '−' : '+'} ${b}`, ok: 'N' + res, nums: learnNums(R, res, [-2, -1, 1, 2], 0, top) }; });
  const word = words.length ? words[0].toUpperCase() : '', own = [...new Set(word)], more = R.mix([...learn.letters].filter((c) => !own.includes(c))).slice(0, Math.max(1, 5 - own.length)), keys = R.mix([...own, ...more]).map((c) => 'L' + c);
  const q = { ...o, sums, word, keys }; if (!konyv.open) return { ...q, day: 'reggel' };
  const have = [...new Map(konyv.shelf.map((b) => [konyvKey(b), { t: b.t, c: b.c }])).values()], all = KONYV_TYPES.flatMap((t) => KONYV_COLORS.map((c) => ({ t, c }))), make = n % 4 === 3;
  const book = R.mix(make ? all.filter((b) => !have.some((h) => konyvKey(h) === konyvKey(b))) : have)[0], near = (b) => (b.t === book.t ? 1 : 0) + (b.c === book.c ? 1 : 0);   // a közeli tévesztők elöl: jó szín, rossz fajta, és fordítva
  const others = R.mix(have.filter((b) => konyvKey(b) !== konyvKey(book))).sort((a, b) => near(b) - near(a)).slice(0, 3); return { ...q, day: 'delutan', book, make, opts: R.mix([book, ...others]).map(konyvKey) };
}
function konyvSteps(t, o, w) {                           // mit írunk bele: a lépések listája { ask, opts, ok, think }
  if (KONYV_ASK[t]) return KONYV_ASK[t].map(([ask, L]) => { const opts = (t === 'KEPES' ? L.filter((k) => !w.includes('KP_' + k)) : L).map((k) => 'KP_' + k); return { ask, opts, ok: opts }; });
  if (t === 'ISKOLA' && o.word) return [...o.word].map((c) => ({ ask: 'ÍRD LE A SZÓT!', opts: o.keys, ok: ['L' + c], think: true }));
  return o.sums.map((q) => ({ ask: `MENNYI ${q.txt}?`, opts: q.nums, ok: [q.ok], think: true }));
}
function konyvBook(o, got) {                             // amin épp dolgozunk: { t, c, w }, ami még nincs meg, az ''
  const [t, c, ...w] = o.day === 'delutan' ? [o.book.t, ...got.slice(1).map((k, i) => (i ? k : k.slice(3)))] : got.slice(1).map((k, i) => (i < 2 ? k.slice(3) : k)); return { t: t || '', c: c || '', w };
}
function konyvStage(o, got) {
  const fin = (q) => ({ ...q, ok: q.ok || q.opts }), end = { ask: 'KÉSZ! ADD ODA!', opts: ['AD'], end: true }, pm = o.day === 'delutan', n = konyv.shelf.length;
  if (pm && !o.make) return fin(got.length ? end : { ask: 'MELYIKET KÉRI? NÉZD A SZÍNÉT IS!', opts: o.opts, ok: [konyvKey(o.book)] });
  if (!got.length) return fin(pm ? { ask: 'EZ NINCS A POLCON. ÍRD MEG NEKI!', opts: ['MEGIROM'] } : n >= KONYV_MAX ? { ask: 'TELE A POLC! JÖHETNEK A VEVŐK!', opts: ['NYITAS'] } : { ask: 'MIT SZERETNÉL ÍRNI?', opts: n >= KONYV_MIN ? [...KONYV_GROUPS, 'NYITAS'] : KONYV_GROUPS });
  if (!pm && got.length === 1) return fin({ ask: 'MILYEN LEGYEN?', opts: (KONYV_GROUP[got[0].slice(3)] || KONYV_GROUP.KONYV).map((t) => 'KT_' + t) });
  const b = konyvBook(o, got); if (!b.c) return fin({ ask: pm ? 'MILYEN SZÍNŰT KÉRT?' : 'MILYEN SZÍNŰ LEGYEN?', opts: KONYV_PAINTS, ok: pm ? ['KC_' + o.book.c] : KONYV_PAINTS });
  return fin(konyvSteps(b.t, o, b.w)[b.w.length] || (pm ? end : { ask: 'KÉSZ A MŰVED! TEDD A POLCRA!', opts: ['POLCRA'], end: true }));
}
function konyvDone(o, b) {                               // a kész darab mentett alakja
  const w = KONYV_ASK[b.t] ? b.w.map((k) => k.slice(3)) : b.t === 'ISKOLA' && o.word ? [o.word] : o.sums.map((q) => `${q.txt} = ${q.ok.slice(1)}`); return { t: b.t, c: b.c, w };
}
function konyvAct(s, k) {                                // a szakaszok saját gombjai; igaz, ha elintézte
  if (k === 'NYITAS') { konyv.open = true; bizNext(s); saveEconomy(); return true; }
  if (k !== 'POLCRA') return false;
  konyv.shelf.push(konyvDone(s.o, konyvBook(s.o, s.got))); bizNext(s); s.okT = time; saveEconomy(); return true;
}
function konyvSold(s) {                                  // eladtuk: lekerül a polcról; az utolsó után új délelőtt jön
  if (!s.o.make) { const i = konyv.shelf.findIndex((b) => konyvKey(b) === konyvKey(s.o.book)); if (i >= 0) s.o.sold = konyv.shelf.splice(i, 1)[0]; }
  if (!konyv.shelf.length) konyv.open = false;
}

// ---- a gombok szava és képe ----
function konyvThing(k) {                                 // [ikon, SZÓ, két sorba törve], mint a BIZ_THING; a többi gombnál null
  const [, p, q] = /^(KG|KT|KC|KP|KB)_(.+)$/.exec(k) || []; if (k === 'MEGIROM') return ['✍️', 'MEGÍROM'];
  if (p === 'KG') return ['', { KONYV: 'KÖNYV', FUZET: 'FÜZET', UJSAG: 'ÚJSÁG' }[q]]; if (p === 'KC') return ['', KONYV_COLOR[q][1], KONYV_COLOR[q][2]]; if (p === 'KP') return KONYV_PICK[q].slice(0, 2);
  if (p) { const T = KONYV_TYPE[p === 'KB' ? q.split('_')[0] : q]; return ['', T.label, T.half]; } return null;
}
function bizWords(k, w) { const T = bizThing(k); return T[2] && w < 110 ? T[2] : T[1].split(' '); }   // a gomb felirata; keskeny gombon a hosszú szó kötőjellel két sorba törik, hogy olvasható maradjon
function drawKonyv(t, c, x, y, u) {                      // egy darab szemből (alja: y; ~72 × 94 egység); c '' = még nincs színe
  ctx.save(); ctx.translate(x, y); ctx.scale(u, u); const col = c ? KONYV_COLOR[c][0] : '#f7f1e4', dark = shade(col, 0.3), box = (a, b, w, h, q) => { ctx.fillStyle = q; ctx.fillRect(a, b, w, h); }, edge = (a, b, w, h) => { ctx.strokeStyle = shade(col, 0.5); ctx.lineWidth = 2; ctx.strokeRect(a, b, w, h); };
  if (t === 'UJSAG') {                                   // összehajtott lap: fejléc, kép, sorok
    box(-35, -90, 72, 88, dark); box(-38, -93, 72, 88, col); edge(-38, -93, 72, 88); box(-33, -88, 62, 17, '#ffffff'); bizText('HÍREK', -2, -75, 14, 58, '#33231a'); box(-33, -66, 28, 24, '#ffffff'); bizEmoji('📷', -19, -53, 17); ctx.fillStyle = 'rgba(40,25,15,0.55)'; for (let i = 0; i < 8; i++) ctx.fillRect(i < 4 ? 0 : -33, i < 4 ? -65 + i * 6.5 : -36 + (i - 4) * 7, i < 4 ? 28 : 61, 2.6);
  } else if (t === 'MAGAZIN') {                          // vékony, fényes borító nagy képpel
    box(-31, -92, 66, 90, '#ffffff'); box(-34, -94, 66, 90, col); edge(-34, -94, 66, 90); box(-34, -94, 66, 18, dark); bizText('FOLYÓIRAT', -1, -80, 13, 62, '#ffffff'); bizEl(-1, -44, 24, 24, '#ffffff'); bizEmoji('⭐', -1, -43, 32); box(-34, -14, 66, 5, 'rgba(255,255,255,0.7)');
  } else if (t === 'ZENE' || t === 'ISKOLA') {           // füzet: spirál és címke
    box(-30, -91, 66, 90, '#ffffff'); box(-33, -94, 66, 90, col); edge(-33, -94, 66, 90); for (let i = 0; i < 8; i++) { bizEl(-33, -86 + i * 10.6, 5, 2.4, '#8a949c'); bizEl(-31, -86 + i * 10.6, 2, 1.6, '#e8edf0'); }
    box(-20, -78, 46, 44, '#ffffff'); if (t === 'ISKOLA') bizEmoji('✏️', 3, -55, 30); else bizEmoji('🎵', 3, -55, 32); ctx.fillStyle = 'rgba(40,25,15,0.35)'; for (const d of [-26, -18]) ctx.fillRect(-18, d, 42, 2.4);
  } else {                                               // könyv: vastag gerinc, lapok, címtábla
    box(-32, -88, 70, 88, dark); box(-30, -86, 66, 82, '#fffaf0'); for (const d of [-82, -79]) box(-28, d, 63, 1, '#cfc4ae'); box(-36, -94, 68, 88, col); edge(-36, -94, 68, 88); box(-36, -94, 10, 88, dark); bizEl(3, -52, 24, 26, '#ffffff');
    if (t === 'SZAMOLO') { bizText('1 2 3', 3, -52, 16, 42, '#c0356a'); bizText('+ −', 3, -36, 16, 40, '#3f6fc0'); } else if (t) bizEmoji(t === 'MESE' ? '🏰' : '🎨', 3, -51, 32); ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.fillRect(-18, -16, 42, 4);
  }
  ctx.restore();
}
function drawKonyvThing(k, x, y, s) {                    // egy gomb képe ~s × s; false: nem ismeri (a képes szavakat a drawBizThing rajzolja)
  const [, p, q] = /^(KG|KT|KC|KP|KB)_(.+)$/.exec(k) || []; if (!p) return false;
  if (p === 'KC') { bizEl(x, y, s * 0.42, s * 0.42, shade(KONYV_COLOR[q][0], 0.3)); bizEl(x, y, s * 0.38, s * 0.38, KONYV_COLOR[q][0]); bizEl(x - s * 0.13, y - s * 0.15, s * 0.1, s * 0.06, 'rgba(255,255,255,0.7)', -0.6); return true; }
  if (p === 'KP') { if (!hasOwn(KONYV_NOTE, q)) return false; const c = KONYV_NOTE[q][0]; ctx.fillStyle = '#33231a'; ctx.fillRect(x + s * 0.12, y - s * 0.4, s * 0.05, s * 0.6); bizEl(x, y + s * 0.2, s * 0.17, s * 0.13, c, -0.3); return true; }
  const [t, c] = p === 'KG' ? [KONYV_GROUP[q][0], ''] : p === 'KB' ? q.split('_') : [q, '']; drawKonyv(t, c, x, y + s * 0.48, s / 98); return true;
}

// ---- a bolt rajza ----
function drawKonyvShelf(x, y, w, h) {                    // a polc hat hellyel
  ctx.fillStyle = '#8a5a34'; ctx.fillRect(x, y, w, h); ctx.fillStyle = '#f7ead2'; ctx.fillRect(x + 5, y + 5, w - 10, h - 10); const cw = (w - 10) / 3, ch = (h - 10) / 2, u = Math.min((ch - 12) / 96, (cw - 6) / 78);
  for (let r = 0; r < 2; r++) { ctx.fillStyle = '#8a5a34'; ctx.fillRect(x, y + 5 + (r + 1) * ch - 6, w, 6); }
  for (let i = 0; i < KONYV_MAX; i++) { const b = konyv.shelf[i], cx = x + 5 + (i % 3 + 0.5) * cw, by = y + 5 + (Math.floor(i / 3) + 1) * ch - 6; if (b) drawKonyv(b.t, b.c, cx, by, u); else bizEl(cx, by - 2, Math.min(cw, ch) * 0.2, 2, 'rgba(120,80,40,0.25)'); }
}
function drawKonyvPage(b, o, B) {                        // a nyitott lap: amit eddig írtunk bele (a polcról levett darabnál a mentett tartalom)
  ctx.fillStyle = '#fffdf4'; ctx.fillRect(B.x, B.y, B.w, B.h); ctx.strokeStyle = b.c ? shade(KONYV_COLOR[b.c][0], 0.15) : '#4a3a2c'; ctx.lineWidth = 5; ctx.strokeRect(B.x, B.y, B.w, B.h);
  const x = B.x + B.w / 2, ink = '#3a2c20', w = b.w.map((k) => (k.startsWith('KP_') ? k.slice(3) : k)), row = (i, n) => B.y + 6 + (B.h - 12) * (i + 0.5) / n, px = (n) => Math.max(13, Math.min(22, (B.h - 12) / n * 0.55)), dots = (y) => { ctx.fillStyle = '#d8cbb4'; ctx.fillRect(B.x + 18, y + 4, B.w - 36, 2); };
  if (b.t === 'KEPES') { for (let i = 0; i < 3; i++) { const cx = B.x + B.w * (i + 0.5) / 3, q = w[i] && KONYV_PICK[w[i]], z = Math.min(B.w / 3.6, B.h * 0.5); if (q) { bizEmoji(q[0], cx, B.y + B.h * 0.4, z); bizText(q[1], cx, B.y + B.h * 0.86, 17, B.w / 3 - 8, ink); } else { ctx.strokeStyle = '#d8cbb4'; ctx.lineWidth = 2; ctx.strokeRect(cx - z / 2, B.y + B.h * 0.4 - z / 2, z, z); } } return; }
  if (b.t === 'ZENE') {
    const gap = B.h * 0.1, y0 = B.y + B.h * 0.62; ctx.fillStyle = '#8a7a68'; for (let i = 0; i < 5; i++) ctx.fillRect(B.x + 12, y0 - i * gap, B.w - 24, 1.5); bizText('♪', B.x + 24, y0 - gap, Math.round(gap * 3), 40, ink);
    for (let i = 0; i < 4; i++) { const cx = B.x + 40 + (B.w - 56) * (i + 0.5) / 4, q = KONYV_NOTE[w[i]]; if (!q) { bizText('?', cx, y0 - gap, 18, 30, '#b9a48c'); continue; } const ny = y0 + gap - q[1] * gap / 2; if (!q[1]) { ctx.fillStyle = '#8a7a68'; ctx.fillRect(cx - gap, ny, gap * 2, 1.5); } ctx.fillStyle = ink; ctx.fillRect(cx + gap * 0.52, ny - gap * 2.6, 2, gap * 2.6); bizEl(cx, ny, gap * 0.62, gap * 0.48, q[0], -0.3); bizText(KONYV_PICK[w[i]][1], cx, B.y + B.h - 9, 17, (B.w - 56) / 4 - 4, ink); } return;
  }
  const taken = o.day === 'delutan' && !o.make, word = b.t !== 'ISKOLA' ? '' : !taken ? o.word : KONYV_WORD.test(w[0] || '') ? w[0] : '';   // levett darabnál a mentett szó, írás közben a rendelésé
  if (word) {                                            // a szó képpel; halványan elöl, ahogy írja, sötét lesz
    const n = taken ? word.length : w.length, z = Math.min(B.h * 0.42, B.w * 0.3), cw = Math.min(44, (B.w - 24) / word.length), y = B.y + B.h * 0.82, fs = Math.round(Math.min(cw * 1.05, B.h * 0.34)); bizEmoji(schoolPic(word.toLowerCase()) || '✏️', x, B.y + B.h * 0.27, z);
    [...word].forEach((c, i) => { const cx = x + (i - (word.length - 1) / 2) * cw; ctx.fillStyle = '#7fa8d8'; ctx.fillRect(cx - cw * 0.42, y + 5, cw * 0.84, 2); bizText(c, cx, y, fs, cw, i < n ? '#24488a' : '#cbbfa8'); if (i === n) { ctx.fillStyle = '#c7563f'; ctx.fillRect(cx - cw * 0.42, y + 5, cw * 0.84, 4); } }); return;
  }
  if (KONYV_ASK[b.t]) {                                  // mese, újság, folyóirat: soronként egy mondat, elöl a képe
    const head = { UJSAG: 'CICA HÍREK', MAGAZIN: 'CICA FOLYÓIRAT' }[b.t], n = KONYV_ASK[b.t].length, m = n + (head ? 1 : 0); if (head) bizText(head, x, row(0, m) + px(m) * 0.35, px(m) + 2, B.w - 20, '#c0356a');
    for (let i = 0; i < n; i++) { const y = row(i + m - n, m), q = w[i] && KONYV_PICK[w[i]], f = px(m); if (!q) { dots(y); continue; } bizEmoji(q[0], B.x + 8 + f * 0.8, y, f * 1.1); bizText(q[2], B.x + (B.w + f * 1.6 + 4) / 2, y + f * 0.35, f, B.w - f * 1.6 - 22, ink); } return;
  }
  const saved = taken; for (let i = 0; i < 3; i++) { const y = row(i, 3), q = (o.sums || [])[i], t = saved ? w[i] : !q ? '' : i < w.length ? `${q.txt} = ${w[i].slice(1)}` : i === w.length ? `${q.txt} = ?` : ''; if (t) bizText(t, x, y + px(3) * 0.4, px(3) + 3, B.w - 20, i === w.length && !saved ? '#c7563f' : ink); else dots(y); }
}
function drawKonyvLeft(s, V) {                           // délelőtt a vevő helyén: írás közben a lap, különben a polc
  const b = konyvBook(s.o, s.got), n = konyv.shelf.length, B = V.bubble, h = B.h - 26; if (b.c) { drawKonyvPage(b, s.o, bizWide(V)); return; }
  drawKonyvShelf(B.x, B.y, B.w, h); bizText(n >= KONYV_MAX ? 'TELE A POLC!' : n >= KONYV_MIN ? 'MÁR NYITHATSZ!' : `MÉG ${KONYV_MIN - n} KELL A NYITÁSHOZ`, B.x + B.w / 2, B.y + h + 20, 17, B.w, n >= KONYV_MIN ? '#2f6b3a' : '#5a3a20');
}
const konyvTaken = (o) => o.sold || konyv.shelf.find((b) => konyvKey(b) === konyvKey(o.book));   // a vevőnek levett darab
function drawKonyvWish(s, B) {                           // délután: külön mutatja a színt és (színtelenül) a fajtát, így mindkettőre figyelni kell
  const o = s.o, x = B.x + B.w / 2, big = Math.max(13, Math.min(22, B.h * 0.14)), ph = B.h - 2 * big - 20, cy = B.y + 6 + ph / 2, z = Math.min(ph, B.w * 0.36), dark = '#3a2c20', b = konyvBook(o, s.got);
  if (s.doneT > -Infinity) { bizEmoji('😊', x, cy, ph * 0.8); bizText('KÖSZÖNÖM!', x, B.y + B.h - 12, big, B.w - 12, dark); return; }
  if (o.make ? b.c : s.got.length) { drawKonyvPage(o.make ? b : konyvTaken(o) || { ...o.book, w: [] }, o, B); return; }   // írás közben, illetve a levett darabnál a lap
  drawKonyvThing('KC_' + o.book.c, x - B.w * 0.24, cy, z); bizText('+', x, cy + big * 0.4, Math.round(big * 1.3), 40, '#a08a6a'); drawKonyv(o.book.t, '', x + B.w * 0.24, cy + ph / 2, ph / 98);
  bizText(KONYV_COLOR[o.book.c][1], x, B.y + B.h - big - 12, big, B.w - 12, dark); bizText(`${KONYV_TYPE[o.book.t].say} KÉREK!`, x, B.y + B.h - 8, big, B.w - 12, '#2f6b3a');
}
function drawKonyvProduct(s, x, y, u) {                  // a pulton: délután választás előtt a polc, egyébként az épp készülő vagy levett darab
  const o = s.o, b = konyvBook(o, s.got), pm = o.day === 'delutan'; if (pm && !o.make && !s.got.length) { drawKonyvShelf(x - 50 * u, y - 100 * u, 104 * u, 98 * u); return; }
  bizEl(x, y, 46 * u, 6 * u, 'rgba(0,0,0,0.16)'); if (pm && !o.make) { drawKonyv(o.book.t, o.book.c, x, y, u); return; }
  if (!b.t) { ctx.fillStyle = '#ffffff'; ctx.fillRect(x - 32 * u, y - 84 * u, 64 * u, 82 * u); ctx.strokeStyle = '#b9a48c'; ctx.lineWidth = 2; ctx.strokeRect(x - 32 * u, y - 84 * u, 64 * u, 82 * u); bizEmoji('✏️', x, y - 43 * u, 38 * u); return; }
  drawKonyv(b.t, b.c, x, y, u);
}
