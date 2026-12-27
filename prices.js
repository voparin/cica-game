'use strict';
// Kliens-modul (a game.js ELŐTT töltődik, közös globális tér): betöltéskor csak definiál; a game.js neveit csak a függvények használják, futás közben.
// ===== ÁRLISTA (ADR-0064): a BOLTSOR üzleteinek árai átírhatók =====
// bizSet[id] = { open?, pay? }: open = mennyibe kerül megnyitni, pay = mennyit fizet a vevő (a fagyizóban gombóconként, a játszóházban gyerekenként).
// Ami nincs benne, az az alapár (bizPrice / bizPay, shops.js). Mentés a boltokkal együtt: packBiz `arak` mezője, [open | null, pay | null] párok.
// Rejtett, felnőttnek szánt lap: a BOLTSOR-ban a felirat 3 mp-es nyomva tartása vagy Shift+P nyitja; se gomb, se súgó nem említi. Nyitva a játék áll.
const PRICE_LIM = Object.freeze({ open: Object.freeze({ min: 0, max: 50000, step: 100 }), pay: Object.freeze({ min: 10, max: 5000, step: 10 }) });
const PRICE_UNIT = Object.freeze({ fagyizo: '1 GOMBÓC / JÉGKRÉM', jatszohaz: '1 GYEREK', rendelo: '1 BETEG', fabrika: '1 DARAB' });   // a többi: 1 VEVŐ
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
  const out = {}; for (const b of BIZ) { const o = priceOwn(b.id, 'open'), p = priceOwn(b.id, 'pay'); if (o !== null || p !== null) out[b.id] = [o, p]; }
  return Object.keys(out).length ? out : null;
}
function applyPrices(o) {                                // tisztított betöltés: csak ismert bolt, véges szám, a határok közé vágva
  closePrices(); for (const k of Object.keys(bizSet)) delete bizSet[k];
  if (!o || typeof o !== 'object' || Array.isArray(o)) return;
  for (const b of BIZ) if (hasOwn(o, b.id) && Array.isArray(o[b.id])) { const e = {}; ['open', 'pay'].forEach((k, i) => { if (Number.isFinite(o[b.id][i])) e[k] = priceFit(k, o[b.id][i]); }); if (Object.keys(e).length) bizSet[b.id] = e; }
}

// ---- a lap (DOM, a súgó és a táska közös panelje) ----
const priceUi = { on: false, panel: null, body: null };
const pricesOpen = () => priceUi.on;
const pricesHere = () => !!(player.inHouse && player.inHouse.room && player.inHouse.room.biz) && !mapOpen && !menuActive();   // csak a BOLTSOR-ban, a pult mögött nem
function priceBlur() { const a = typeof document !== 'undefined' ? document.activeElement : null; if (a && a.blur) a.blur(); }   // a félbehagyott beírás is érvényes (blur → onchange); telefonon a gomb nem veszi el magától a fókuszt
function priceFill() {
  const B = priceUi.body, sync = [], RESET = '↺ ALAPÁRAK VISSZA'; let sure = false, r = null; B.textContent = '';
  const add = (parent, tag, css, txt) => { const e = helpEl(tag, css, txt); parent.appendChild(e); return e; }, all = () => { for (const f of sync) f(); sure = false; if (r) r.textContent = RESET; };   // minden árváltozás után a visszaállítás újra két koppintás
  add(B, 'div', 'font:14px sans-serif;color:#d5dbe6;margin-bottom:10px;', 'Koppints a − és + gombra, vagy írd be a számot. Amit átírtál, az sárga. Ha nem írod át, minden új bolt egyre drágább. A vevő adhat az árnál többet is: FRISS hozzávalóért, kedvenc krémért és ha már sok ❤️-ed van.');
  const cell = (row, b, k, label) => {
    const c = add(row, 'div', 'flex:none;width:176px;'); add(c, 'div', 'font:bold 12px sans-serif;color:#c3cad8;margin-bottom:3px;', label);
    if (k === 'open' && bizHas(b.id)) { add(c, 'div', 'font:bold 15px sans-serif;color:#9fe6a8;line-height:40px;', '✔ MÁR KINYITOTTAD'); return; }
    const q = add(c, 'div', 'display:flex;align-items:center;gap:4px;'), css = 'flex:none;width:40px;height:40px;border:0;border-radius:10px;background:#4a6fa8;color:#fff;font:bold 24px sans-serif;cursor:pointer;touch-action:manipulation;';
    const less = add(q, 'button', css, '−'), inp = add(q, 'input', ''), more = add(q, 'button', css, '+'); add(q, 'div', 'font:bold 14px sans-serif;', 'Ft');
    inp.type = 'text'; inp.inputMode = 'numeric'; inp.maxLength = 6; inp.ariaLabel = `${b.label}: ${label}`; less.ariaLabel = `${b.label}: ${label}, kevesebb`; more.ariaLabel = `${b.label}: ${label}, több`;
    less.onclick = () => { priceBlur(); stepPrice(b.id, k, -1); all(); }; more.onclick = () => { priceBlur(); stepPrice(b.id, k, 1); all(); };
    inp.onchange = () => { const t = String(inp.value).replace(/\s/g, ''); if (/^\d+$/.test(t)) setPrice(b.id, k, Number(t)); all(); };   // ami nem szám: visszaáll az előző ár
    inp.onkeydown = (e) => { if (e.key === 'Enter' || e.key === 'Escape') inp.blur(); };
    sync.push(() => { inp.value = String(priceNow(b.id, k)); inp.style.cssText = `box-sizing:border-box;width:66px;height:40px;border-radius:8px;border:2px solid ${priceOwn(b.id, k) !== null ? '#ffd84a' : 'rgba(255,255,255,.35)'};background:rgba(0,0,0,.35);color:${priceOwn(b.id, k) !== null ? '#ffd84a' : '#fff'};font:bold 17px sans-serif;text-align:center;`; });
  };
  for (const b of BIZ) {
    const row = add(B, 'div', 'display:flex;flex-wrap:wrap;align-items:center;gap:6px 14px;padding:8px 10px;margin-bottom:6px;border-radius:10px;background:rgba(255,255,255,.09);');
    const n = add(row, 'div', 'flex:1 1 170px;display:flex;align-items:center;gap:8px;font:bold 16px sans-serif;'); add(n, 'div', 'font-size:26px;line-height:1;', b.icon); add(n, 'div', '', b.label);
    cell(row, b, 'open', 'KINYITNI'); cell(row, b, 'pay', `${PRICE_UNIT[b.id] || '1 VEVŐ'} FIZET`);
  }
  r = add(B, 'button', 'display:block;margin:10px auto 2px;padding:0 18px;height:44px;border:0;border-radius:10px;background:#7a5a3a;color:#fff;font:bold 16px sans-serif;cursor:pointer;touch-action:manipulation;', RESET);
  r.onclick = () => { priceBlur(); if (sure) { resetPrices(); all(); } else { sure = true; r.textContent = 'BIZTOS? KOPPINTS MÉG EGYSZER!'; } };   // két koppintás: véletlenül ne vesszenek el az árak
  all();
}
function openPrices() { if (!priceUi.panel || priceUi.on || helpOpen() || bagOpen() || !pricesHere()) return; releaseKeys(); navClear(); priceFill(); priceUi.on = true; priceUi.panel.armed = false; priceUi.panel.style.display = 'flex'; priceUi.body.scrollTop = 0; }
function closePrices() {
  if (!priceUi.on) return; priceBlur();                  // még a bizSet törlése / betöltése előtt fut (applyPrices)
  priceUi.on = false; priceUi.panel.style.display = 'none';
}
function priceKey(e) {                                   // igaz, ha az árlistáé volt a billentyű (nyitva mindent elnyel)
  const p = (e.key === 'p' || e.key === 'P') && e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey && !e.repeat;
  if (!priceUi.on) { if (!p) return false; openPrices(); return priceUi.on; }
  if (p || e.key === 'Escape') closePrices();
  else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { priceUi.body.scrollTop += e.key === 'ArrowDown' ? 60 : -60; if (e.preventDefault) e.preventDefault(); }
  return true;
}
// a rejtett nyitás: a BOLTSOR feliraton PRICE_HOLD mp-ig tartott ujj / egérgomb; elmozdulás, felengedés, második ujj vagy elveszett fókusz (releaseKeys) megszakítja
const PRICE_HOLD = 3, PRICE_SLIP = 20;
let priceHold = null;                                    // { id, x, y, t0 }; t0: a képkocka valódi ideje (last, ms), mert a játék órája lassú gépen késik
function priceSpot() {                                   // a felirat helye a képernyőn (a drawRoomHeader szerint), ujjnyi méretűre bővítve
  const r = player.inHouse, V = roomView(r), w = Math.max(160, 150 * V.k), h = 44; return { x: V.cx - w / 2, y: V.cy - (r.rh / 2 + 17) * V.k - h / 2, w, h };
}
function priceDown(id, x, y) { priceHold = !priceHold && !priceUi.on && pricesHere() && inBox(priceSpot(), x, y) ? { id, x, y, t0: last } : null; }
function priceMove(id, x, y) { if (priceHold && priceHold.id === id && Math.hypot(x - priceHold.x, y - priceHold.y) > PRICE_SLIP) priceHold = null; }
function priceTick() {                                   // képkockánként
  if (!priceHold) return; if (!pricesHere() || helpOpen() || bagOpen()) { priceHold = null; return; }
  if (last - priceHold.t0 >= PRICE_HOLD * 1000) { priceHold = null; openPrices(); }
}
function priceBind(cv, pos) {
  cv.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse' && (e.button !== 0 || e.ctrlKey)) return; const p = pos(e); priceDown(e.pointerId, p.x, p.y); });
  cv.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' && e.buttons === 0) priceHold = null; const p = pos(e); priceMove(e.pointerId, p.x, p.y); });
  const up = () => { priceHold = null; }; for (const k of ['pointerup', 'pointercancel', 'pointerleave']) cv.addEventListener(k, up);
  cv.addEventListener('contextmenu', (e) => { if (priceHold) e.preventDefault(); });   // a hosszú nyomás ne hozzon böngésző-menüt
}
function initPriceUi() {
  const S = panelShell(closePrices, 'Az árak maguktól mentődnek'); if (!S) return; S.title.textContent = '💰 ÁRLISTA';
  Object.assign(priceUi, { on: false, panel: S.panel, body: S.body });
}
