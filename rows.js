'use strict';
// Kliens-modul (a game.js ELŐTT töltődik, közös globális tér): betöltéskor csak definiál; a shops.js, a game.js és a world.js neveit csak a függvények használják, futás közben.
// ===== BOLTSOR minden településen (ADR-0068): mindenhol külön sor, külön megvehető boltokkal =====
// Az a sor él a megszokott helyen (bizOwn, fab, konyv), amelyikbe utoljára bementünk: rowAt = a település kulcsa ('rx,ry'); a többi eltéve a rowSaved-ben: kulcs → { own, polc, konyv, szep }.
// rowAt = '' : a 0.68.0 előtti, közös boltok, még hely nélkül; az a település kapja meg őket, amelyik BOLTSOR-ba a játékos először bemegy (enterRow).
// Minden sorban az ELSŐ bolt bármikor megvehető; a másodiktól kell, hogy a már megkezdett (legalább két boltos) sorokban minden bolt meglegyen (rowBlock, ADR-0075). Az átírt árak (prices.js) minden sorra érvényesek.
// Mentés a packBiz-ben: a legutóbbi sor a régi, lapos alakban + `hely` (a kulcsa) + `sorok` (a többi: kulcs → [szívek, FABRIKA polca | 0, KÖNYVESBOLT polca | 0, a díszek, ha vannak (packSzep)]).
let rowAt = '';
const rowSaved = {};
const rowOk = (k) => { const m = typeof k === 'string' && /^(0|-?[1-9]),(0|-?[1-9])$/.exec(k); return !!m && [m[1], m[2]].every((v) => +v >= World.C.ISLAND_MIN && +v <= World.C.ISLAND_MAX); };   // csak a sziget régiói: legfeljebb 25 kulcs
const rowKey = (h) => `${h.town.rx},${h.town.ry}`;
const rowName = (k) => (rowOk(k) ? World.townName(...k.split(',').map(Number)).toUpperCase() : '');
const rowOwn = (k) => (k === rowAt ? bizOwn : hasOwn(rowSaved, k) ? rowSaved[k].own : {});
const rowCount = (k) => Object.keys(rowOwn(k)).length;
const rowUsed = () => Object.keys(bizOwn).length > 0 || fab.shelf.length > 0 || konyv.shelf.length > 0 || szepUsed();
// Melyik soron mik a boltok (ADR-0071, 0074): a sor fajtája az ROW_KINDS sorszáma + 1: 1 = az első sor (BIZ; ahol a játékos elkezdte), 2, 3, … = a későbbi, témás sorok (BIZ2, BIZ3, …), 0 = még üres, „HAMAROSAN NYITUNK”.
// A megnyitott boltokból következik, ezért a korábban több településen megnyitott régi boltok is a helyükön maradnak. A későbbi sorok helye (rowPins: fajta → kulcs; az elsőhöz legközelebbi szabad települések)
// belépéskor és nyitáskor eldől, és mentődik (ROW_SAVE mezők): később nem ugrik át máshová. Új témás sor: BIZ… lista (shops.js) + ROW_KINDS + ROW_SAVE + ROW_THEME.
const ROW_KINDS = [BIZ, BIZ2, BIZ3, BIZ4, BIZ5, BIZ6, BIZ7, BIZ8], ROW_LATER = ROW_KINDS.slice(1).map((_, i) => i + 2), ROW_SAVE = Object.freeze({ 2: 'masodik', 3: 'harmadik', 4: 'negyedik', 5: 'otodik', 6: 'hatodik', 7: 'hetedik', 8: 'nyolcadik' });
const ROW_THEME = Object.freeze({ 2: '🛍️ BOLTOK ÉS POSTA', 3: '🎨 MŰVÉSZET ÉS DIVAT', 4: '🔭 KALAND ÉS TUDOMÁNY', 5: '🚀 JÖVŐ ÉS ŰR', 6: '👑 MESEVILÁG', 7: '🦕 MÚZEUMOK', 8: '⛺ KEMPING ÉS TÚRA' }), rowNone = () => Object.fromEntries(ROW_LATER.map((s) => [s, '']));
const rowPins = rowNone();
const rowShut = new Set();                               // ahol a szülői menüben most zárták be az utolsó régi boltot: ott újra ki lehet nyitni
const rowOld = (k) => BIZ.some((b) => hasOwn(rowOwn(k), b.id));
function rowLeft(k) {                                    // bolt nélküli régi sor: maradt polca vagy díszes régi boltja, vagy most zárták be
  if (rowCount(k)) return false; const q = k === rowAt ? { polc: fab, konyv, szep } : hasOwn(rowSaved, k) ? rowSaved[k] : null;
  return rowShut.has(k) || (!!q && (q.polc.shelf.length > 0 || q.konyv.shelf.length > 0 || BIZ.some((b) => Object.keys(q.szep.bolt[b.id] || {}).length > 0)));
}
const rowTown = (k) => k === '' || World.townsOnIsland().some((t) => `${t.rx},${t.ry}` === k);   // sérült mentésben lehet olyan kulcs, ahol nincs település: az nem zárhat el más sort ('' = a régi, még hely nélküli boltok)
const rowStarted = () => [rowAt, ...Object.keys(rowSaved).filter((k) => k !== rowAt)].filter((k) => rowCount(k) && rowTown(k));
const rowSort = (k) => ROW_KINDS.findIndex((L) => L.some((b) => hasOwn(rowOwn(k), b.id))) + 1;   // a megnyitott boltjai szerint; 0 = nincs megnyitott bolt
function rowPlaces() {                                   // fajta → a sor kulcsa; '' = még nincs első sor, vagy nincs szabad település
  const out = rowNone(), L = rowStarted(); if (!L.length) return out; for (const k of L) { const s = rowSort(k); if (s > 1 && !out[s]) out[s] = k; }
  const T = World.townsOnIsland(), key = (t) => `${t.rx},${t.ry}`, used = new Set([...L, ...T.map(key).filter(rowLeft)]), free = (k) => k !== '' && !used.has(k) && T.some((t) => key(t) === k);
  for (const s of ROW_LATER) if (!out[s] && free(rowPins[s])) used.add(out[s] = rowPins[s]);   // a már kihirdetett helyek elsőbbsége
  const old = L.filter(rowOld), first = (old.length ? old : L).sort((a, b) => rowCount(b) - rowCount(a) || (a < b ? -1 : 1))[0], A = T.find((t) => key(t) === first); if (!A) return out;
  const near = T.map((t) => [Math.hypot(t.x - A.x, t.y - A.y), key(t)]).sort((a, b) => a[0] - b[0]).map((q) => q[1]);
  for (const s of ROW_LATER) if (!out[s]) { const k = near.find(free); if (k) used.add(out[s] = k); } return out;
}
const rowSecond = () => rowPlaces()[2];
function rowPin() { Object.assign(rowPins, rowPlaces()); }   // belépéskor és nyitáskor: a kihirdetett hely megmarad
function rowKind(k = rowAt) { if (rowCount(k)) return rowSort(k); if (rowLeft(k) || !rowStarted().some(rowOld)) return 1; const P = rowPlaces(); return ROW_LATER.find((s) => P[s] === k) || 0; }
const rowShops = (k = rowAt) => ROW_KINDS[rowKind(k) - 1] || [];
const rowFull = (k) => rowShops(k).every((b) => hasOwn(rowOwn(k), b.id));
function rowMain() {                                     // a másik megkezdett, még nem teljes sor (legalább két bolttal; az egy „kóstoló” bolt nem számít), vagy ''
  const skip = rowKind() > 1 && rowStarted().some((k) => rowOld(k) && rowFull(k));   // a témás sorokhoz a régiek közül egy teljes elég
  return rowStarted().filter((k) => k !== rowAt && rowCount(k) > 1 && !rowFull(k) && !(skip && rowOld(k))).sort((a, b) => rowCount(b) - rowCount(a))[0] || '';
}
const rowBlock = () => (rowCount(rowAt) === 1 && !rowFull(rowAt) ? rowMain() : '');   // amelyik sort előbb be kell fejezni; '' = itt lehet boltot nyitni: az első bolt bárhol szabad, és ahol már kettő van, ott folytatható
function enterRow(h) { const moved = enterRowDo(h); rowPin(); return moved; }
function enterRowDo(h) {                                   // a h BOLTSOR-ház sora lesz az élő; igaz, ha most kapott helyet a régi, közös sor
  const k = rowKey(h); if (k === rowAt || !rowOk(k)) return false;
  if (!rowAt) { rowAt = k; if (rowUsed()) return true; } else if (rowUsed()) rowSaved[rowAt] = { own: { ...bizOwn }, polc: fab, konyv, szep };
  const q = hasOwn(rowSaved, k) ? rowSaved[k] : { own: {}, polc: cleanFab(null), konyv: cleanKonyv(null), szep: szepNew() }; delete rowSaved[k];
  rowAt = k; playRoom = null; fab = q.polc; konyv = q.konyv; szep = q.szep; for (const id of Object.keys(bizOwn)) delete bizOwn[id]; Object.assign(bizOwn, q.own); return false;
}
function packRows(o) {                                   // a packBiz-be: hely és a többi sor
  if (rowAt) o.hely = rowAt; for (const s of ROW_LATER) if (rowPins[s]) o[ROW_SAVE[s]] = rowPins[s]; const out = {}; for (const k of Object.keys(rowSaved)) { const q = rowSaved[k]; out[k] = [{ ...q.own }, q.polc.shelf.length ? packFab(q.polc) : 0, q.konyv.shelf.length ? packKonyv(q.konyv) : 0]; const d = packSzep(q.szep); if (d) out[k].push(d); }
  if (Object.keys(out).length) o.sorok = out; return o;
}
function applyRows(o) {                                  // tisztított betöltés; ha épp egy BOLTSOR-ban állunk, annak a sora lesz az élő
  const S = o && typeof o === 'object' ? o : {}, L = S.sorok; for (const k of Object.keys(rowSaved)) delete rowSaved[k]; rowAt = rowOk(S.hely) ? S.hely : ''; for (const s of ROW_LATER) rowPins[s] = rowOk(S[ROW_SAVE[s]]) ? S[ROW_SAVE[s]] : ''; rowShut.clear();
  if (L && typeof L === 'object' && !Array.isArray(L)) for (const k of Object.keys(L)) {
    if (!rowOk(k) || k === rowAt || !Array.isArray(L[k])) continue; const q = { own: cleanBiz(L[k][0]), polc: cleanFab(L[k][1]), konyv: cleanKonyv(L[k][2]), szep: cleanSzep(L[k][3]) };
    if (Object.keys(q.own).length || q.polc.shelf.length || q.konyv.shelf.length || szepUsed(q.szep)) rowSaved[k] = q;
  }
  const r = player.inHouse; if (r && r.type === 'uzlet') enterRow(r.house);
}
function rowNext() {                                     // hová menjen: ahol biztosan nyithat; megkezdett témás sor → üres témás sor (az első bolt szabad) → a többit záró régi sor → kóstoló sor → bármi, ahol még van bolt
  const P = rowPlaces(), L = ROW_LATER.map((s) => P[s]).filter((k) => k && k !== rowAt && !rowFull(k)); return L.find((k) => rowCount(k) > 1) || L.find((k) => !rowCount(k)) || rowMain() || L[0] || rowStarted().find((k) => k !== rowAt && !rowFull(k)) || '';
}
function rowSign() {                                     // a csarnok közepén: hol vagyunk, és mennyi van meg; [szöveg, szín]
  const b = rowBlock(), n = rowCount(rowAt), all = rowShops().length, to = rowNext(), hol = to ? `${rowCount(to) ? 'FOLYTASD ITT' : 'ÚJ BOLTOK ITT'}: ${rowName(to)}` : '', name = ROW_THEME[rowKind()] || rowName(rowAt) || 'BOLTSOR';
  if (!all) return [`🚧 HAMAROSAN NYITUNK! ${hol}`.trim(), '#a8742a'];
  if (b) return [`🔒 ELŐBB FEJEZD BE: ${rowName(b)} (${rowCount(b)} / ${rowShops(b).length})`, '#8a5a4a'];
  if (!n && rowMain()) return [`${name}: EGY BOLTOT MÁR NYITHATSZ!`, '#2f7f8f'];
  return n >= all ? [to ? `⭐ MIND A TIÉD! ${hol}` : '⭐ MIND A TIÉD! HAMAROSAN JÖN A TÖBBI!', '#2f8f4a'] : [`${name}: ${n} / ${all} BOLT A TIÉD`, '#4a5a7a'];
}
const ROW_NEWS_T = 4;                                    // ennyi mp-enként vált a felirat
function rowNews(t) {                                    // a felirat helyén minden második szakaszban: melyik témát hol találni (ahol még egy bolt sincs); különben null
  if (!(t >= 0) || Math.floor(t / ROW_NEWS_T) % 2 === 0) return null; const P = rowPlaces(), L = ROW_LATER.filter((s) => P[s] && P[s] !== rowAt && !rowCount(P[s])); if (!L.length) return null;
  const s = L[Math.floor(t / (2 * ROW_NEWS_T)) % L.length]; return [`${ROW_THEME[s]} ITT: ${rowName(P[s])}`, '#6a4f9a'];
}
