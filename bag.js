'use strict';
// Kliens-modul (a help.js után, a game.js ELŐTT töltődik, közös globális tér): betöltéskor csak definiál; a game.js neveit csak a függvények használják, futás közben.
// ===== TÁSKÁM (ADR-0060): mi van nálad – pénztárca, kéz, szatyor, takarmány, termények =====
// A képernyőn csak a pénz és egy táskagomb látszik (darabszámmal); a tanyán a két zsák rekeszei, a boltban a kosár is. A gomb / a B billentyű nyitja a lapot
// (DOM, mint a súgó; nyitva a játék áll). A változásokat a bagWatch képkockánként, az előző állapothoz mérve veszi észre, ezért új szerzési módnál nincs teendő.
const BAG_FX_T = 2.2, BAG_FLY_T = 0.7, BAG_FX_MAX = 5;
const HAND_LABEL = { konyv: 'KÖNYV', ceruza: 'CERUZA', tarsas: 'TÁRSASJÁTÉK', maci: 'MACI' };
const MONEY_CUTS = [20000, 10000, 5000, 2000, 1000, 500, 200, 100, 50, 20, 10, 5];   // 500-tól bankjegy, alatta érme
const NOTE_COLOR = { 20000: '#8d8f9c', 10000: '#5d7fb8', 5000: '#c98a3a', 2000: '#9a6a4a', 1000: '#4f86b8', 500: '#c0564f' };
const bagUi = { on: false, panel: null, body: null };
const bagOpen = () => bagUi.on;
const bagCount = () => countSum(player.bag) + player.feedSack + prodCount();
const thingLabel = (id) => (id === FEED ? 'TAKARMÁNY' : isFood(id) ? FOODS[id].label.toUpperCase() : isOrn(id) ? 'KARÁCSONYFADÍSZ' : isIce(id) ? 'FAGYI' : hasOwn(HAND_LABEL, id) ? HAND_LABEL[id] : 'TÁRGY');
function moneyPieces(v) {                                // a pénz címletekben: [{ v, n }], a nagyoktól lefelé (az 5 alatti maradék nem látszik)
  const out = []; let m = Math.max(0, Math.floor(v)); for (const c of MONEY_CUTS) { const n = Math.floor(m / c); if (n) { out.push({ v: c, n }); m -= n * c; } } return out;
}
const slotList = (o) => Object.keys(o).filter((k) => o[k] > 0).flatMap((k) => Array(o[k]).fill(k));   // { tej: 2 } → ['tej', 'tej']

// ---- a változások: ami nő, az a táskába repül („+1 TEJ”), a pénz zölden / pirosan jelenik meg ----
let bagPrev = null, bagFx = [];
function bagReset() { bagPrev = null; bagFx = []; }        // betöltésnél / belépésnél: a különbség nem szerzés
function bagSnap() { const o = carried(); if (player.feedSack > 0) o[FEED] = player.feedSack; return { money: player.money, o, hand: player.holding }; }
function bagWatch() {
  const now = bagSnap(), was = bagPrev; bagPrev = now; bagFx = bagFx.filter((f) => time - f.t < BAG_FX_T && time >= f.t); if (!was) return;
  for (const k of Object.keys(now.o)) {
    const d = now.o[k] - (was.o[k] || 0) - (was.hand === k && now.hand !== k ? 1 : 0); if (d <= 0) continue;   // ami a kézből került a táskába, az nem szerzés
    const same = bagFx.find((f) => f.id === k); if (same) { same.n += d; same.t = time; } else bagFx.push({ id: k, n: d, t: time });
  }
  const items = bagFx.filter((f) => f.id).slice(-BAG_FX_MAX), cash = now.money !== was.money ? { id: '', n: now.money - was.money, t: time } : bagFx.find((f) => !f.id);
  bagFx = cash ? [...items, cash] : items;                // a pénz mindig látszik, akárhány dolog jött
}
function playerOnScreen() {
  const r = player.inHouse; if (!r) return worldToScreen(player.x, player.y);
  const V = roomView(r); return [V.cx + (player.ix - r.rw / 2) * V.k, V.cy + (player.iy - r.rh / 2) * V.k];
}
function drawBagFx() {                                    // a HUD után, legfelül
  bagWatch(); if (!bagFx.length || !ecoBox || !bagBox) return;
  const inside = !!player.inHouse, [px, py] = playerOnScreen(); ctx.font = 'bold 16px sans-serif'; ctx.textAlign = 'left';
  bagFx.slice().reverse().forEach((f, i) => {
    const u = time - f.t, txt = f.id ? `+${f.n} ${thingLabel(f.id)}` : `${f.n > 0 ? '+' : '−'}${Math.abs(f.n)} Ft`, w = ctx.measureText(txt).width + 20;
    const x = inside ? ecoBox.x : ecoBox.x - w - 8, y = inside ? ecoBox.y - 34 - i * 30 : ecoBox.y + i * 30;
    ctx.globalAlpha = Math.max(0, Math.min(1, (BAG_FX_T - u) / 0.5)); ctx.fillStyle = f.id ? '#ffd84a' : f.n > 0 ? '#2f8f4a' : '#c0392b'; ctx.fillRect(x, y, w, 26);
    ctx.fillStyle = f.id ? '#2a2210' : '#fff'; ctx.fillText(txt, x + 10, y + 19);
    if (f.id && u < BAG_FLY_T) { const v = u / BAG_FLY_T, e = v * v * (3 - 2 * v), bx = bagBox.x + 14, by = bagBox.y + bagBox.h / 2; drawWare(f.id, px + (bx - px) * e, py - 30 + (by - py + 30) * e - Math.sin(v * Math.PI) * 40, 26); }
  });
  ctx.globalAlpha = 1;
}

// ---- a gomb és a kint maradó zsákok ----
let bagBox = null;                                       // a legutóbb rajzolt táskagomb doboza
function drawBagButton(x, y, w, h) {
  bagBox = { x, y, w, h }; ctx.fillStyle = 'rgba(255,216,74,0.95)'; ctx.fillRect(x, y, w, h);
  const s = h >= 30 ? 18 : 15; ctx.textAlign = 'left'; ctx.fillStyle = '#2a2210'; ctx.font = `bold ${s}px sans-serif`; ctx.fillText('🎒', x + 6, y + h / 2 + s * 0.36);
  ctx.font = `bold ${s - 2}px sans-serif`; ctx.fillText(bagLabel(), x + 12 + s * 1.25, y + h / 2 + s * 0.34);
}
const bagLabel = () => `TÁSKÁM ${bagCount()}`;
function bagButtonW(h) { const s = h >= 30 ? 18 : 15; ctx.font = `bold ${s - 2}px sans-serif`; return Math.ceil(ctx.measureText(bagLabel()).width + 20 + s * 1.25); }
function bagTap(sx, sy) {                                 // legalább ~44 px magas tapintófelület
  const b = bagBox; if (!b || mapOpen) return false; const m = Math.max(4, (44 - b.h) / 2);
  if (!inBox({ x: b.x - 4, y: b.y - m, w: b.w + 8, h: b.h + 2 * m }, sx, sy)) return false;
  openBag(); return bagOpen();
}

// ---- a lap ----
function bagIcon(id, size, draw) {                             // egy dolog képe külön kis vásznon (a játék rajzával)
  const c = helpEl('canvas', `flex:none;width:${size}px;height:${size}px;`), g = c.getContext ? c.getContext('2d') : null; c.width = c.height = Math.round(size * DPR);
  if (g) withCtx(g, () => { ctx.scale(DPR, DPR); if (draw) { draw(id, size / 2, size / 2, size * 0.9); return; } drawWare(id, size / 2, size / 2, size * (isFood(id) || id === FEED ? 0.72 : 0.5)); });
  return c;
}
function withCtx(g, fn) { const old = ctx; ctx = g; try { fn(); } finally { ctx = old; } }
function bagSections() {                                 // a lap tartalma (tiszta adat): { icon, title, use, empty, things | slots + cap | money }
  const things = (o) => Object.keys(o).filter((k) => o[k] > 0).map((k) => ({ id: k, n: o[k], label: thingLabel(k), price: hasSellPrice(k) ? SELL_PRICE[k] : 0 })), hand = player.holding, food = isFood(hand);
  return [
    { k: 'penz', icon: '💰', title: `PÉNZTÁRCA: ${player.money} Ft`, use: 'EBBŐL VÁSÁROLSZ', empty: 'ÜRES: DOLGOZZ VAGY ADJ EL VALAMIT', money: moneyPieces(player.money) },
    ...(bankSum() ? [{ k: 'bank', icon: '🏦', title: 'A BANKBAN', use: '', empty: bankSum(), things: [] }] : []),
    ...turaBag(),
    ...napBag(),
    { k: 'kez', icon: '✋', title: 'A KEZEMBEN', use: !hand ? '' : food ? 'EDD MEG OTTHON, VAGY TEDD EL' : isIce(hand) ? 'EDD MEG!' : isOrn(hand) ? 'TEDD A KARÁCSONYFÁRA' : hand === FEED ? 'ETESD MEG VELE AZ ÁLLATOKAT' : 'LE IS TEHETED', empty: 'ÜRES A KEZED', things: hand ? things({ [hand]: 1 }).map((q) => ({ ...q, price: 0 })) : [] },
    { k: 'szatyor', icon: '🛍️', title: 'SZATYOR', use: 'EDD MEG OTTHON, VAGY TEDD A HŰTŐBE', empty: 'ÜRES: VEGYÉL ÉTELT A BOLTBAN', things: things(player.bag) },
    { k: 'takarmany', icon: '🌾', title: `TAKARMÁNY: ${player.feedSack} / ${FEED_SACK_MAX}`, use: 'ETESD MEG VELE AZ ÁLLATOKAT', empty: 'ÜRES: A TANYÁN A LÁDÁNÁL TÖLTSD MEG', slots: Array(player.feedSack).fill(FEED), cap: FEED_SACK_MAX },
    { k: 'termeny', icon: '🥚', title: `TERMÉNYEK: ${prodCount()} / ${PROD_SACK_MAX}`, use: 'VIDD HAZA, VAGY ADD EL A BOLTBAN', empty: 'ÜRES: AZ ÁLLATOK ADJÁK A TANYÁN', slots: slotList(player.prodSack), cap: PROD_SACK_MAX, things: things(player.prodSack) },
  ];
}
function bagFill() {
  const B = bagUi.body; B.textContent = '';
  const add = (parent, tag, css, txt) => { const e = helpEl(tag, css, txt); parent.appendChild(e); return e; };
  const grid = add(B, 'div', 'display:grid;grid-template-columns:repeat(auto-fit,minmax(min(300px,100%),1fr));gap:10px;');
  for (const s of bagSections()) {
    const some = s.money ? s.money.length : s.slots ? s.slots.length : s.things.length;
    const c = add(grid, 'div', 'padding:10px 12px;border-radius:12px;background:rgba(255,255,255,.09);' + ((s.k === 'szatyor' && s.things.length > 4) || s.k === 'termeny' ? 'grid-column:1/-1;' : ''));
    const h = add(c, 'div', 'display:flex;align-items:center;gap:8px;font:bold 17px sans-serif;'); add(h, 'div', 'font-size:24px;line-height:1;', s.icon); add(h, 'div', '', s.title);
    add(c, 'div', `font:bold 13px sans-serif;margin:3px 0 8px;color:${some ? '#9fe6a8' : '#e8d9a0'};`, some ? s.use : s.empty);
    const row = () => add(c, 'div', 'display:flex;flex-wrap:wrap;gap:6px;margin-top:6px;');
    if (s.money) { const r = row(); for (const p of s.money) { const note = p.v >= 500, q = add(r, 'div', 'display:flex;align-items:center;gap:3px;'); add(q, 'div', note ? `box-sizing:border-box;width:62px;height:32px;border-radius:4px;border:2px solid rgba(255,255,255,.6);background:${NOTE_COLOR[p.v]};color:#fff;font:bold 14px/28px sans-serif;text-align:center;` : `box-sizing:border-box;width:36px;height:36px;border-radius:50%;border:3px solid #a87a1e;background:${p.v >= 100 ? '#f0d890' : p.v >= 50 ? '#d5dae2' : '#e6b64a'};color:#4a3610;font:bold 13px/30px sans-serif;text-align:center;`, String(p.v)); if (p.n > 1) add(q, 'div', 'font:bold 14px sans-serif;', '×' + p.n); } }
    if (s.slots) { const r = add(c, 'div', `display:grid;grid-template-columns:repeat(${s.cap > 8 ? 6 : 4},38px);gap:6px;margin-top:6px;` + (s.cap > 8 ? 'float:left;margin-right:14px;' : '')); for (let i = 0; i < s.cap; i++) { const q = add(r, 'div', `box-sizing:border-box;width:38px;height:38px;border-radius:8px;border:2px ${s.slots[i] ? 'solid #ffd84a' : 'dashed rgba(255,255,255,.35)'};`); if (s.slots[i]) q.appendChild(bagIcon(s.slots[i], 34)); } }
    if (s.things && s.things.length) { const r = row(); for (const t of s.things) {
      const q = add(r, 'div', 'display:flex;align-items:center;gap:6px;padding:4px 10px 4px 4px;border-radius:10px;background:rgba(0,0,0,.28);'); q.appendChild(bagIcon(t.id, s.slots ? 30 : 46, t.draw));
      const w = add(q, 'div', ''); add(w, 'div', 'font:bold 15px sans-serif;', t.label + (t.n > 1 ? ' ×' + t.n : '')); if (t.price) add(w, 'div', 'font:13px sans-serif;color:#ffd84a;', `ELADVA: ${t.price} Ft` + (t.n > 1 ? ' DARABJA' : ''));
    } }
  }
}
function openBag() { if (!bagUi.panel || bagUi.on || mapOpen || helpOpen() || szepOpen() || napOpen() || futOpen()) return; releaseKeys(); bagFill(); bagUi.on = true; bagUi.panel.armed = false; bagUi.panel.style.display = 'flex'; bagUi.body.scrollTop = 0; }
function closeBag() { if (!bagUi.panel) return; bagUi.on = false; bagUi.panel.style.display = 'none'; }
function bagKey(e) {                                     // igaz, ha a táskáé volt a billentyű (nyitva mindent elnyel)
  const plain = !e.ctrlKey && !e.metaKey && !e.altKey, b = (e.key === 'b' || e.key === 'B') && plain && !e.repeat;
  if (!bagUi.on) { if (!b || !bagUi.panel || mapOpen) return false; openBag(); return bagUi.on; }
  if (b || e.key === 'Escape') closeBag();
  else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { bagUi.body.scrollTop += e.key === 'ArrowDown' ? 60 : -60; if (e.preventDefault) e.preventDefault(); }
  return true;
}
function initBagUi() { const S = panelShell(closeBag, 'Koppints mellé, vagy az ✕-re, és mehet tovább a játék'); if (!S) return; S.title.textContent = '🎒 TÁSKÁM'; Object.assign(bagUi, { on: false, panel: S.panel, body: S.body }); }
