'use strict';
// Kliens-modul (a game.js ELŐTT töltődik, közös globális tér): betöltéskor csak definiál; a game.js neveit csak a függvények használják, futás közben.
// ===== ÁRLISTA (ADR-0064): a BOLTSOR üzleteinek árai átírhatók =====
// bizSet[id] = { open?, pay? }: open = mennyibe kerül megnyitni, pay = mennyit fizet a vevő (a fagyizóban gombóconként, a játszóházban gyerekenként).
// Ami nincs benne, az az alapár (bizPrice / bizPay, shops.js). Mentés a boltokkal együtt: packBiz `arak` mezője, [open | null, pay | null] párok.
// A lap a SZÜLŐI MENÜ BOLTSOR lapja (cheat.js, ADR-0065): priceFill.
const PRICE_LIM = Object.freeze({ open: Object.freeze({ min: 0, max: 50000, step: 100 }), pay: Object.freeze({ min: 10, max: 5000, step: 10 }) });
const PRICE_UNIT = Object.freeze({ cirkusz: '1 JEGY', fagyizo: '1 GOMBÓC / JÉGKRÉM', jatszohaz: '1 GYEREK', rendelo: '1 BETEG', fabrika: '1 DARAB', konyves: '1 KÖNYV', halbolt: '1 HAL', fenyofa: '1 FENYŐ', karacsony: '1 DÍSZ', csokibolt: '1 CSOKI', butorbolt: '1 BÚTOR', jatekbolt: '1 JÁTÉK', iskolaszer: '1 DARAB', bank: '1 ÜGYFÉL', mosoda: '1 RUHA', szerviz: '1 TÁRGY', nyomozo: '1 ÜGY' });   // a többi: 1 VEVŐ
const bizSet = {};
const priceOwn = (id, k) => (hasOwn(bizSet, id) && bizSet[id][k] !== undefined ? bizSet[id][k] : null);
const priceFit = (k, v) => Math.max(PRICE_LIM[k].min, Math.min(PRICE_LIM[k].max, Math.round(v / 5) * 5));   // 5 Ft-ra kerekítve (a legkisebb érme), a határok közé
const priceNow = (id, k) => (k === 'open' ? bizPrice(id) : bizPay(id));
function setPrice(id, k, v) {                            // egy ár átírása; igaz, ha érvényes szám volt
  if (!bizOf(id) || !hasOwn(PRICE_LIM, k) || !Number.isFinite(v)) return false;
  if (!hasOwn(bizSet, id)) bizSet[id] = {}; bizSet[id][k] = priceFit(k, v); saveEconomy(); return true;
}
function stepPrice(id, k, d) {                           // − / +: a lépésköz következő többszörösére
  const s = PRICE_LIM[k].step, v = priceNow(id, k); return setPrice(id, k, (d > 0 ? Math.floor(v / s) + 1 : Math.ceil(v / s) - 1) * s);
}
function resetPrices() { for (const k of Object.keys(bizSet)) delete bizSet[k]; saveEconomy(); }
function packPrices() {                                  // a mentett alak; null, ha minden ár az alapár
  const out = {}; for (const b of BIZ_ALL) { const o = priceOwn(b.id, 'open'), p = priceOwn(b.id, 'pay'); if (o !== null || p !== null) out[b.id] = [o, p]; }
  return Object.keys(out).length ? out : null;
}
function applyPrices(o) {                                // tisztított betöltés: csak ismert bolt, véges szám, a határok közé vágva
  for (const k of Object.keys(bizSet)) delete bizSet[k];
  if (!o || typeof o !== 'object' || Array.isArray(o)) return;
  for (const b of BIZ_ALL) if (hasOwn(o, b.id) && Array.isArray(o[b.id])) { const e = {}; ['open', 'pay'].forEach((k, i) => { if (Number.isFinite(o[b.id][i])) e[k] = priceFit(k, o[b.id][i]); }); if (Object.keys(e).length) bizSet[b.id] = e; }
}

// ---- a SZÜLŐI MENÜ boltsor-lapja (U: a cheat.js építőelemei) ----
function priceFill(U) {
  const RESET = '↺ ALAPÁRAK VISSZA'; let sure = false;
  U.text(U.B, 'Koppints a − és + gombra, vagy írd be a számot. Az átírt ár sárga. Ha nem írod át, minden új bolt egyre drágább. 5, 15 és 30 ❤️-nél új dísz jár. A vevő adhat az árnál többet is: FRISS hozzávalóért, kedvenc krémért és ha már sok ❤️ van.');
  U.head(U.B, rowAt ? `${rowName(rowAt)} BOLTSORA` : 'BOLTSOR'); U.text(U.B, 'Minden településnek saját boltjai vannak. A nyitás és a szívek arra a sorra szólnak, ahol utoljára jártál; az árak mindegyikre. A karácsonyboltban a gyertya és a girland a dísz árának kétszerese, a mézeskalács és a koszorú a háromszorosa.');
  for (const b of BIZ_ALL) {
    const row = U.add(U.B, 'div', 'display:flex;flex-wrap:wrap;align-items:center;gap:6px 12px;padding:8px 10px;margin-bottom:6px;border-radius:10px;background:rgba(255,255,255,.09);');
    const n = U.add(row, 'div', 'flex:1 1 140px;display:flex;align-items:center;gap:8px;font:bold 15px sans-serif;'); U.add(n, 'div', 'font-size:26px;line-height:1;', b.icon); U.add(n, 'div', '', b.label);
    const cell = (label, q) => { const c = U.add(row, 'div', 'flex:none;width:172px;'); U.add(c, 'div', 'font:bold 12px sans-serif;color:#c3cad8;margin-bottom:3px;', label); U.num(c, { name: `${b.label}: ${label}`, ...q }); };
    const price = (k, label) => cell(label, { unit: 'Ft', get: () => priceNow(b.id, k), set: (v) => setPrice(b.id, k, v), step: (d) => stepPrice(b.id, k, d), own: () => priceOwn(b.id, k) !== null });
    const has = bizHas(b.id), here = rowShops().includes(b); if (has) cell('SZÍVEK', { unit: '❤️', get: () => bizOwn[b.id] || 0, set: (v) => setHearts(b.id, v), step: (d) => setHearts(b.id, (bizOwn[b.id] || 0) + d) }); else price('open', 'KINYITNI');
    price('pay', `${PRICE_UNIT[b.id] || '1 VEVŐ'} FIZET`);
    if (!here) continue;                                 // ez a bolt nem ezen a soron van: csak az árai állíthatók
    const t = U.btn(U.add(row, 'div', 'flex:none;width:104px;align-self:flex-end;'), has ? 'BEZÁROM' : 'KINYITOM', () => { setBizOpen(b.id, !has); const y = U.B.scrollTop; cheatFill(); U.B.scrollTop = y; }, () => !has); t.ariaLabel = `${b.label}: ${has ? 'BEZÁROM' : 'KINYITOM INGYEN'}`;
  }
  const r = U.act(U.add(U.B, 'button', `${CHEAT_BTN}display:block;margin:10px auto 2px;padding:0 18px;min-height:44px;background:#7a5a3a;font:bold 15px sans-serif;`, RESET), () => { if (sure) resetPrices(); else sure = 2; });
  U.sync.push(() => { sure = sure === 2 ? 1 : false; r.textContent = sure ? 'BIZTOS? KOPPINTS MÉG EGYSZER!' : RESET; });   // két koppintás; bármi más változás után újra kettő kell
}
