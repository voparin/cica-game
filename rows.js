'use strict';
// Kliens-modul (a game.js ELŐTT töltődik, közös globális tér): betöltéskor csak definiál; a shops.js, a game.js és a world.js neveit csak a függvények használják, futás közben.
// ===== BOLTSOR minden településen (ADR-0068): mindenhol külön sor, külön megvehető boltokkal =====
// Az a sor él a megszokott helyen (bizOwn, fab, konyv), amelyikbe utoljára bementünk: rowAt = a település kulcsa ('rx,ry'); a többi eltéve a rowSaved-ben: kulcs → { own, polc, konyv, szep }.
// rowAt = '' : a 0.68.0 előtti, közös boltok, még hely nélkül; az a település kapja meg őket, amelyik BOLTSOR-ba a játékos először bemegy (enterRow).
// Új sorban csak akkor vehető bolt, ha a már megkezdett sorokban minden bolt megvan (rowBlock). Az átírt árak (prices.js) minden sorra érvényesek.
// Mentés a packBiz-ben: a legutóbbi sor a régi, lapos alakban + `hely` (a kulcsa) + `sorok` (a többi: kulcs → [szívek, FABRIKA polca | 0, KÖNYVESBOLT polca | 0, a díszek, ha vannak (packSzep)]).
let rowAt = '';
const rowSaved = {};
const rowOk = (k) => { const m = typeof k === 'string' && /^(0|-?[1-9]),(0|-?[1-9])$/.exec(k); return !!m && [m[1], m[2]].every((v) => +v >= World.C.ISLAND_MIN && +v <= World.C.ISLAND_MAX); };   // csak a sziget régiói: legfeljebb 25 kulcs
const rowKey = (h) => `${h.town.rx},${h.town.ry}`;
const rowName = (k) => (rowOk(k) ? World.townName(...k.split(',').map(Number)).toUpperCase() : '');
const rowOwn = (k) => (k === rowAt ? bizOwn : hasOwn(rowSaved, k) ? rowSaved[k].own : {});
const rowCount = (k) => Object.keys(rowOwn(k)).length;
const rowUsed = () => Object.keys(bizOwn).length > 0 || fab.shelf.length > 0 || konyv.shelf.length > 0 || szepUsed();
// Melyik soron mik a boltok (ADR-0071): 1 = az első sor (BIZ; ahol a játékos elkezdte), 2 = a második (BIZ2; az elsőhöz legközelebbi település), 0 = még üres, „HAMAROSAN NYITUNK”.
// A megnyitott boltokból következik, ezért a korábban több településen megnyitott régi boltok is a helyükön maradnak. A második sor helye (rowTwo) az első bolt nyitásakor eldől,
// és mentődik (`masodik`): később nem ugrik át máshová.
let rowTwo = '';
const rowShut = new Set();                               // ahol a szülői menüben most zárták be az utolsó régi boltot: ott újra ki lehet nyitni
const rowOld = (k) => BIZ.some((b) => hasOwn(rowOwn(k), b.id));
function rowLeft(k) {                                    // bolt nélküli régi sor: maradt polca vagy díszes régi boltja, vagy most zárták be
  if (rowCount(k)) return false; const q = k === rowAt ? { polc: fab, konyv, szep } : hasOwn(rowSaved, k) ? rowSaved[k] : null;
  return rowShut.has(k) || (!!q && (q.polc.shelf.length > 0 || q.konyv.shelf.length > 0 || BIZ.some((b) => Object.keys(q.szep.bolt[b.id] || {}).length > 0)));
}
const rowStarted = () => [rowAt, ...Object.keys(rowSaved).filter((k) => k !== rowAt)].filter((k) => rowCount(k));
function rowSecond() {                                   // a második sor kulcsa; '' = még nincs első sor
  const L = rowStarted(), on = L.find((k) => !rowOld(k)); if (on) return on; if (!L.length) return '';
  const T = World.townsOnIsland(), key = (t) => `${t.rx},${t.ry}`, free = T.filter((t) => !L.includes(key(t)) && !rowLeft(key(t))); if (free.some((t) => key(t) === rowTwo)) return rowTwo;
  const first = L.sort((a, b) => rowCount(b) - rowCount(a) || (a < b ? -1 : 1))[0], A = T.find((t) => key(t) === first), d = (t) => Math.hypot(t.x - A.x, t.y - A.y); if (!A) return '';
  const B = free.sort((a, b) => d(a) - d(b))[0]; return B ? key(B) : '';
}
function rowPin() { rowTwo = rowSecond(); }              // belépéskor és nyitáskor: a kihirdetett hely megmarad
function rowKind(k = rowAt) { if (rowCount(k)) return rowOld(k) ? 1 : 2; if (rowLeft(k)) return 1; const s = rowSecond(); return !rowStarted().some(rowOld) ? 1 : s === k ? 2 : 0; }
const rowShops = (k = rowAt) => [[], BIZ, BIZ2][rowKind(k)];
const rowFull = (k) => rowShops(k).every((b) => hasOwn(rowOwn(k), b.id));
function rowBlock() {                                    // annak a megkezdett sornak a kulcsa, amelyiket előbb be kell fejezni; '' = itt lehet boltot nyitni
  if (rowCount(rowAt)) return ''; if (rowKind() === 2 && rowStarted().some((k) => rowOld(k) && rowFull(k))) return '';   // a második sorhoz egy teljes régi sor elég
  return Object.keys(rowSaved).filter((k) => k !== rowAt && rowCount(k) && !rowFull(k)).sort((a, b) => rowCount(b) - rowCount(a))[0] || '';
}
function enterRow(h) { const moved = enterRowDo(h); rowPin(); return moved; }
function enterRowDo(h) {                                   // a h BOLTSOR-ház sora lesz az élő; igaz, ha most kapott helyet a régi, közös sor
  const k = rowKey(h); if (k === rowAt || !rowOk(k)) return false;
  if (!rowAt) { rowAt = k; if (rowUsed()) return true; } else if (rowUsed()) rowSaved[rowAt] = { own: { ...bizOwn }, polc: fab, konyv, szep };
  const q = hasOwn(rowSaved, k) ? rowSaved[k] : { own: {}, polc: cleanFab(null), konyv: cleanKonyv(null), szep: szepNew() }; delete rowSaved[k];
  rowAt = k; playRoom = null; fab = q.polc; konyv = q.konyv; szep = q.szep; for (const id of Object.keys(bizOwn)) delete bizOwn[id]; Object.assign(bizOwn, q.own); return false;
}
function packRows(o) {                                   // a packBiz-be: hely és a többi sor
  if (rowAt) o.hely = rowAt; if (rowTwo) o.masodik = rowTwo; const out = {}; for (const k of Object.keys(rowSaved)) { const q = rowSaved[k]; out[k] = [{ ...q.own }, q.polc.shelf.length ? packFab(q.polc) : 0, q.konyv.shelf.length ? packKonyv(q.konyv) : 0]; const d = packSzep(q.szep); if (d) out[k].push(d); }
  if (Object.keys(out).length) o.sorok = out; return o;
}
function applyRows(o) {                                  // tisztított betöltés; ha épp egy BOLTSOR-ban állunk, annak a sora lesz az élő
  const S = o && typeof o === 'object' ? o : {}, L = S.sorok; for (const k of Object.keys(rowSaved)) delete rowSaved[k]; rowAt = rowOk(S.hely) ? S.hely : ''; rowTwo = rowOk(S.masodik) ? S.masodik : ''; rowShut.clear();
  if (L && typeof L === 'object' && !Array.isArray(L)) for (const k of Object.keys(L)) {
    if (!rowOk(k) || k === rowAt || !Array.isArray(L[k])) continue; const q = { own: cleanBiz(L[k][0]), polc: cleanFab(L[k][1]), konyv: cleanKonyv(L[k][2]), szep: cleanSzep(L[k][3]) };
    if (Object.keys(q.own).length || q.polc.shelf.length || q.konyv.shelf.length || szepUsed(q.szep)) rowSaved[k] = q;
  }
  const r = player.inHouse; if (r && r.type === 'uzlet') enterRow(r.house);
}
function rowSign() {                                     // a csarnok közepén: hol vagyunk, és mennyi van meg; [szöveg, szín]
  const b = rowBlock(), n = rowCount(rowAt), all = rowShops().length, to = rowSecond();
  if (!all) return [`🚧 HAMAROSAN NYITUNK!${to ? ` ÚJ BOLTOK ITT: ${rowName(to)}` : ''}`, '#a8742a'];
  if (b) return [`🔒 ELŐBB LEGYEN MEG MIND: ${rowName(b)} (${rowCount(b)} / ${rowShops(b).length})`, '#8a5a4a'];
  return n >= all ? [rowKind() === 1 && to && !rowFull(to) ? `⭐ MIND A TIÉD! ÚJ BOLTOK ITT: ${rowName(to)}` : '⭐ MIND A TIÉD! HAMAROSAN JÖN A TÖBBI!', '#2f8f4a'] : [`${rowName(rowAt) || 'BOLTSOR'}: ${n} / ${all} BOLT A TIÉD`, '#4a5a7a'];
}
