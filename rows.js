'use strict';
// Kliens-modul (a game.js ELŐTT töltődik, közös globális tér): betöltéskor csak definiál; a shops.js, a game.js és a world.js neveit csak a függvények használják, futás közben.
// ===== BOLTSOR minden településen (ADR-0068): mindenhol külön sor, külön megvehető boltokkal =====
// Az a sor él a megszokott helyen (bizOwn, fab, konyv), amelyikbe utoljára bementünk: rowAt = a település kulcsa ('rx,ry'); a többi eltéve a rowSaved-ben: kulcs → { own, polc, konyv, szep }.
// rowAt = '' : a 0.68.0 előtti, közös boltok, még hely nélkül; az a település kapja meg őket, amelyik BOLTSOR-ba a játékos először bemegy (enterRow).
// Új sorban csak akkor vehető bolt, ha a már megkezdett sorokban mind a 12 megvan (rowBlock). Az átírt árak (prices.js) minden sorra érvényesek.
// Mentés a packBiz-ben: a legutóbbi sor a régi, lapos alakban + `hely` (a kulcsa) + `sorok` (a többi: kulcs → [szívek, FABRIKA polca | 0, KÖNYVESBOLT polca | 0, a díszek, ha vannak (packSzep)]).
let rowAt = '';
const rowSaved = {};
const rowOk = (k) => { const m = typeof k === 'string' && /^(0|-?[1-9]),(0|-?[1-9])$/.exec(k); return !!m && [m[1], m[2]].every((v) => +v >= World.C.ISLAND_MIN && +v <= World.C.ISLAND_MAX); };   // csak a sziget régiói: legfeljebb 25 kulcs
const rowKey = (h) => `${h.town.rx},${h.town.ry}`;
const rowName = (k) => (rowOk(k) ? World.townName(...k.split(',').map(Number)).toUpperCase() : '');
const rowOwn = (k) => (k === rowAt ? bizOwn : hasOwn(rowSaved, k) ? rowSaved[k].own : {});
const rowCount = (k) => Object.keys(rowOwn(k)).length;
const rowUsed = () => Object.keys(bizOwn).length > 0 || fab.shelf.length > 0 || konyv.shelf.length > 0 || szepUsed();
function rowBlock() {                                    // annak a megkezdett sornak a kulcsa, amelyiket előbb be kell fejezni; '' = itt lehet boltot nyitni
  if (rowCount(rowAt)) return ''; return Object.keys(rowSaved).filter((k) => k !== rowAt && rowCount(k) && rowCount(k) < BIZ.length).sort((a, b) => rowCount(b) - rowCount(a))[0] || '';
}
function enterRow(h) {                                   // a h BOLTSOR-ház sora lesz az élő; igaz, ha most kapott helyet a régi, közös sor
  const k = rowKey(h); if (k === rowAt || !rowOk(k)) return false;
  if (!rowAt) { rowAt = k; if (rowUsed()) return true; } else if (rowUsed()) rowSaved[rowAt] = { own: { ...bizOwn }, polc: fab, konyv, szep };
  const q = hasOwn(rowSaved, k) ? rowSaved[k] : { own: {}, polc: cleanFab(null), konyv: cleanKonyv(null), szep: szepNew() }; delete rowSaved[k];
  rowAt = k; playRoom = null; fab = q.polc; konyv = q.konyv; szep = q.szep; for (const id of Object.keys(bizOwn)) delete bizOwn[id]; Object.assign(bizOwn, q.own); return false;
}
function packRows(o) {                                   // a packBiz-be: hely és a többi sor
  if (rowAt) o.hely = rowAt; const out = {}; for (const k of Object.keys(rowSaved)) { const q = rowSaved[k]; out[k] = [{ ...q.own }, q.polc.shelf.length ? packFab(q.polc) : 0, q.konyv.shelf.length ? packKonyv(q.konyv) : 0]; const d = packSzep(q.szep); if (d) out[k].push(d); }
  if (Object.keys(out).length) o.sorok = out; return o;
}
function applyRows(o) {                                  // tisztított betöltés; ha épp egy BOLTSOR-ban állunk, annak a sora lesz az élő
  const S = o && typeof o === 'object' ? o : {}, L = S.sorok; for (const k of Object.keys(rowSaved)) delete rowSaved[k]; rowAt = rowOk(S.hely) ? S.hely : '';
  if (L && typeof L === 'object' && !Array.isArray(L)) for (const k of Object.keys(L)) {
    if (!rowOk(k) || k === rowAt || !Array.isArray(L[k])) continue; const q = { own: cleanBiz(L[k][0]), polc: cleanFab(L[k][1]), konyv: cleanKonyv(L[k][2]), szep: cleanSzep(L[k][3]) };
    if (Object.keys(q.own).length || q.polc.shelf.length || q.konyv.shelf.length || szepUsed(q.szep)) rowSaved[k] = q;
  }
  const r = player.inHouse; if (r && r.type === 'uzlet') enterRow(r.house);
}
function rowSign() {                                     // a csarnok közepén: hol vagyunk, és mennyi van meg; [szöveg, szín]
  const b = rowBlock(), n = rowCount(rowAt); if (b) return [`🔒 ELŐBB LEGYEN MEG MIND: ${rowName(b)} (${rowCount(b)} / ${BIZ.length})`, '#8a5a4a'];
  return n >= BIZ.length ? ['⭐ MIND A TIÉD! MEHETSZ EGY MÁSIK TELEPÜLÉSRE!', '#2f8f4a'] : [`${rowName(rowAt) || 'BOLTSOR'}: ${n} / ${BIZ.length} BOLT A TIÉD`, '#4a5a7a'];
}
