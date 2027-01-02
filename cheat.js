'use strict';
// Kliens-modul (a game.js ELŐTT töltődik, közös globális tér): betöltéskor csak definiál; a game.js neveit csak a függvények használják, futás közben.
// ===== SZÜLŐI MENÜ (ADR-0065): rejtett beállítások felnőtteknek =====
// Megnyitás: 3 mp-ig nyomva tartva a kis térképet (kint) vagy a BOLTSOR feliratot, gépen Shift+P. Se gomb, se súgó nem említi. Nyitva a játék áll.
// Lapok (CHEAT_TABS): pénz, boltsor (árak: prices.js), idő, tanya, iskola, tanulás (learn.js). Új lap: CHEAT_TABS sor + cheatPages ág. Amit egy lap átír, az kerüljön a cheatSnap / cheatUndo párba is.
const CHEAT_TABS = Object.freeze([['penz', '💰 PÉNZ'], ['bolt', '🏪 BOLTSOR'], ['ido', '🌞 IDŐ'], ['tanya', '🌱 TANYA'], ['iskola', '⭐ ISKOLA'], ['tanulas', '🔤 TANULÁS']]);
const CHEAT_HOURS = Object.freeze([['REGGEL', 8, '🌅'], ['DÉL', 12, '☀️'], ['ESTE', 19.5, '🌇'], ['ÉJSZAKA', 23, '🌙']]), CHEAT_SEASONS = Object.freeze([['TAVASZ', '🌷'], ['NYÁR', '🌻'], ['ŐSZ', '🍂'], ['TÉL', '⛄']]);   // az évszakok a World.seasonInfo().id sorrendjében

// ---- amit a lapok átírnak (DOM nélkül is hívható) ----
const cheatInt = (v, max) => Math.max(0, Math.min(max, Math.round(v)));
function setMoney(v) { if (!Number.isFinite(v)) return false; player.money = cheatInt(v, MONEY_MAX); saveEconomy(); return true; }
function setStars(v) { if (!Number.isFinite(v)) return false; school.stars = cheatInt(v, STARS_MAX); saveEconomy(); return true; }
function setHearts(id, v) { if (!bizHas(id) || !Number.isFinite(v)) return false; bizOwn[id] = cheatInt(v, BIZ_MAX); if (id === 'jatszohaz') playRoom = null; saveEconomy(); return true; }   // a játszóház futó délutánja a szívek számából indul: újrakezdődik
function setBizOpen(id, on) { if (!bizOf(id) || !rowShops().includes(bizOf(id))) return false; if (on) { if (!bizHas(id)) bizOwn[id] = 0; } else { const old = rowOld(rowAt); delete bizOwn[id]; if (old && !rowCount(rowAt)) rowShut.add(rowAt); } rowPin(); if (id === 'jatszohaz') playRoom = null; saveEconomy(); return true; }   // ingyen nyit / bezár (a szívek elvesznek)
function setCycle(season, hour) {                        // null: marad, ami volt. Az évszak előre lép (tél → tavasz: a hóember rendesen olvad); az évszak közepe táján áll meg, hogy ne legyen átmenet
  const t = cycleClock(), S = World.C.SEASON_LEN, D = World.C.DAY_LEN, cur = World.seasonInfo(t).id, sn = season === null ? cur : season, h = hour === null ? World.dayInfo(t).hour : hour;
  const to = (Math.floor(t / (4 * S)) + (sn < cur ? 1 : 0)) * 4 * S + sn * S + h * D / 24 + (h >= 12 ? 0 : D);
  if (timeFrozen) frozenT = to; else cycleOffset = to - worldClock(); saveTimeFreeze();
}
function ripenFarms() {                                  // minden elvetett növény beérik; a darabszámuk
  const now = farmNow(); let n = 0; for (const id of Object.keys(farm)) for (const p of farm[id].plots) if (p && isPlant(p.crop) && plotPhase(p, now) !== 'erett') { p.t0 = now - PLANT[p.crop].grow - 1; n++; }
  saveEconomy(); return n;
}
function readyAnimals() {                                // minden állat terménye kész (az éhes állatoké is); a darabszámuk
  const now = farmNow(); let n = 0; for (const id of Object.keys(farm)) farm[id].animals.forEach((a, i) => { if (animalState(a, now) === 'kesz') return; a.fed = now - ANIMALS[i].every - 1; a.ready = now - 1; n++; });
  saveEconomy(); return n;
}
function fillFeed() { player.feedSack = FEED_SACK_MAX; saveEconomy(); }
function fillProd() { const L = ['himtojas', ...COW_CYCLE]; for (let i = 0; prodCount() < PROD_SACK_MAX; i++) { const k = L[i % L.length]; player.prodSack[k] = (player.prodSack[k] || 0) + 1; } saveEconomy(); }
function cheatSnap() { return { money: player.money, shops: packBiz(), shut: [...rowShut], farm: packFarm(), sacks: packSacks(), stars: school.stars, learn: packLearn(), time: [timeFrozen, frozenT, cycleOffset], snow: snowmen.map((m) => ({ ...m })) }; }
const cheatSig = (s) => JSON.stringify(s, (k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort((a, b) => (a[0] < b[0] ? -1 : 1))) : v));   // összehasonlításhoz: a kulcsok sorrendje nem számít
function cheatUndo(s) {                                  // vissza a megnyitáskori állásra; a hóemberek is, mert egy évszakváltás eltünteti őket; a játszóház futó délutánja megmarad, ha a boltok nem változtak
  player.money = s.money; if (cheatSig(packBiz()) !== cheatSig(s.shops)) applyBiz(s.shops); rowShut.clear(); for (const k of s.shut) rowShut.add(k); unpackFarm(s.farm); applySacks(s.sacks); school.stars = s.stars; applyLearn(s.learn); [timeFrozen, frozenT, cycleOffset] = s.time; snowmen = s.snow.map((m) => ({ ...m })); saveEconomy(); saveTimeFreeze(); saveSnowmen();
}

// ---- a panel (DOM, a súgó és a táska közös panelje) ----
const cheatUi = { on: false, panel: null, body: null, tab: 'penz', snap: null };
const cheatOpen = () => cheatUi.on;
const cheatHere = () => !mapOpen && !menuActive();       // nyitott menünél, a pult mögött, a kifutóban nem
const CHEAT_BTN = 'min-height:40px;border:0;border-radius:10px;color:#fff;cursor:pointer;touch-action:manipulation;';
function cheatBlur() { const a = typeof document !== 'undefined' ? document.activeElement : null; if (a && a.blur) a.blur(); }   // a félbehagyott beírás is érvényes (blur → onchange); telefonon a gomb nem veszi el magától a fókuszt
function cheatFill() {
  const B = cheatUi.body, sync = []; B.textContent = '';
  const add = (parent, tag, css, txt) => { const e = helpEl(tag, css, txt); parent.appendChild(e); return e; }, all = () => { for (const f of sync) f(); };
  const act = (e, fn) => { e.onclick = () => { cheatBlur(); fn(); all(); }; return e; };   // minden gomb: a félbehagyott beírás érvényes, aztán a művelet, végül frissül a lap
  const bar = add(B, 'div', 'position:sticky;top:-12px;z-index:1;display:flex;flex-wrap:wrap;gap:6px;margin:-12px -14px 10px;padding:10px 14px;background:#1b2132;');
  for (const [k, label] of CHEAT_TABS) { const b = add(bar, 'button', `${CHEAT_BTN}flex:1 1 auto;padding:0 8px;font:bold 14px sans-serif;background:${k === cheatUi.tab ? '#c7563f' : '#3a4560'};`, label); b.onclick = () => { cheatBlur(); cheatUi.tab = k; cheatFill(); B.scrollTop = 0; }; }
  const U = {
    B, sync, add, all, act,
    text: (p, txt) => add(p, 'div', 'font:14px sans-serif;color:#d5dbe6;margin-bottom:10px;', txt),
    head: (p, txt) => add(p, 'div', 'font:bold 14px sans-serif;letter-spacing:.06em;color:#e8d9a0;margin:12px 0 6px;', txt),
    row: (p) => add(p, 'div', 'display:flex;flex-wrap:wrap;gap:8px;'),
    btn: (p, txt, fn, on) => { const b = act(add(p, 'button', '', txt), fn), css = `${CHEAT_BTN}min-height:44px;padding:0 14px;font:bold 15px sans-serif;`; sync.push(() => { b.style.cssText = `${css}background:${on && on() ? '#2f8f4a' : '#4a6fa8'};`; }); return b; },
    num: (p, q) => {                                     // − [szám] + ; q: { name, get, set, step(d), own?, w?, unit? }
      const c = add(p, 'div', 'display:flex;align-items:center;gap:4px;'), css = `${CHEAT_BTN}flex:none;width:40px;height:40px;background:#4a6fa8;font:bold 24px sans-serif;`, less = add(c, 'button', css, '−'), inp = add(c, 'input', ''), more = add(c, 'button', css, '+'); if (q.unit) add(c, 'div', 'font:bold 14px sans-serif;', q.unit);
      inp.type = 'text'; inp.inputMode = 'numeric'; inp.maxLength = 10; inp.ariaLabel = q.name; less.ariaLabel = `${q.name}, kevesebb`; more.ariaLabel = `${q.name}, több`; act(less, () => q.step(-1)); act(more, () => q.step(1));
      inp.onchange = () => { const t = String(inp.value).replace(/\s/g, ''); if (/^\d+$/.test(t)) q.set(Number(t)); all(); };   // ami nem szám: visszaáll az előző érték
      inp.onkeydown = (e) => { if (e.key === 'Enter' || e.key === 'Escape') inp.blur(); };
      sync.push(() => { const own = q.own && q.own(); inp.value = String(q.get()); inp.style.cssText = `box-sizing:border-box;width:${q.w || 66}px;height:40px;border-radius:8px;border:2px solid ${own ? '#ffd84a' : 'rgba(255,255,255,.35)'};background:rgba(0,0,0,.35);color:${own ? '#ffd84a' : '#fff'};font:bold 17px sans-serif;text-align:center;`; });
    },
  };
  cheatPages[cheatUi.tab](U);
  const undo = act(add(B, 'button', '', '↶ VISSZAVONÁS: MINDEN, AMIT MOST ÁTÍRTÁL'), () => { cheatUndo(cheatUi.snap); cheatFill(); });
  sync.push(() => { const ch = cheatSig(cheatSnap()) !== cheatSig(cheatUi.snap); undo.style.cssText = `${CHEAT_BTN}display:block;margin:16px auto 2px;padding:0 18px;min-height:44px;font:bold 15px sans-serif;background:#7a5a3a;opacity:${ch ? 1 : 0.4};`; });   // csak halvány, nem letiltott: a félbehagyott beírást is vissza kell tudni vonni
  all();
}
const cheatPages = {
  penz(U) {
    U.head(U.B, 'MENNYI PÉNZE VAN?'); U.num(U.B, { name: 'PÉNZ', w: 130, unit: 'Ft', get: () => player.money, set: setMoney, step: (d) => setMoney(player.money + d * 100) });
    U.head(U.B, 'GYORSAN'); const r = U.row(U.B); for (const n of [100, 500, 1000, 5000]) U.btn(r, `+${n} Ft`, () => setMoney(player.money + n)); U.btn(r, `LEGYEN ${START_MONEY} Ft`, () => setMoney(START_MONEY));
  },
  bolt: (U) => priceFill(U),
  tanulas: (U) => learnFill(U),
  ido(U) {
    const now = () => cycleClock(), near = () => { const h = World.dayInfo(now()).hour; return h >= 5 && h < 11 ? 0 : h >= 11 && h < 18 ? 1 : h >= 18 && h < 21 ? 2 : 3; };
    U.head(U.B, 'NAPSZAK'); const a = U.row(U.B); CHEAT_HOURS.forEach(([label, h, icon], i) => U.btn(a, `${icon} ${label}`, () => setCycle(null, h), () => near() === i));
    U.head(U.B, 'ÉVSZAK'); const b = U.row(U.B); CHEAT_SEASONS.forEach(([label, icon], i) => U.btn(b, `${icon} ${label}`, () => setCycle(i, null), () => World.seasonInfo(now()).id === i));
    U.head(U.B, 'TELJEN AZ IDŐ?'); const c = U.row(U.B); U.btn(c, '▶ TELIK', () => { if (timeFrozen) toggleTimeFreeze(); }, () => !timeFrozen); U.btn(c, '⏸ ÁLL', () => { if (!timeFrozen) toggleTimeFreeze(); }, () => timeFrozen);
    U.text(add2(U), 'Az idő csak ezen a készüléken változik. Ha elhagyjátok a telet, a hóemberek elolvadnak, belépve a fiókban is.');
  },
  tanya(U) {
    const said = (e, f) => () => { e.textContent = f(); }, L = Object.keys(farm).length; if (!L) U.text(U.B, 'A növényekhez és az állatokhoz előbb vessetek el egy magot, vagy etessetek meg egy állatot a tanyán.');
    U.head(U.B, 'NÖVÉNYEK ÉS ÁLLATOK'); const r = U.row(U.B), msg = U.add(U.B, 'div', 'font:bold 14px sans-serif;color:#9fe6a8;min-height:20px;margin-top:6px;', '');
    U.btn(r, '🌱 MINDEN NÖVÉNY BEÉRIK', said(msg, () => `${ripenFarms()} növény érett be most.`)); U.btn(r, '🥚 MINDEN ÁLLAT AD VALAMIT', said(msg, () => `${readyAnimals()} állatnál lett kész a termény.`));
    U.head(U.B, 'ZSÁKOK'); const q = U.row(U.B); U.btn(q, '🌾 TELE TAKARMÁNNYAL', fillFeed, () => player.feedSack >= FEED_SACK_MAX); U.btn(q, '🧺 TELE TERMÉNNYEL', fillProd, () => prodCount() >= PROD_SACK_MAX);
  },
  iskola(U) {
    U.head(U.B, 'HÁNY CSILLAGA VAN?'); U.num(U.B, { name: 'CSILLAG', w: 90, unit: '⭐', get: () => school.stars, set: setStars, step: (d) => setStars(school.stars + d) });
    const t = U.text(add2(U), ''); U.sync.push(() => { t.textContent = `Jelvény: ${schoolBadges()}. A feladatok szintje: ${schoolLevel()}. (Minden ${BADGE_EVERY}. csillag jelvény; az első jelvénytől 2. szint: több szó és kivonás is.)`; });
  },
};
function add2(U) { return U.add(U.B, 'div', 'margin-top:12px;'); }
function openCheat(tab) {
  if (!cheatUi.panel || cheatUi.on || helpOpen() || bagOpen() || szepOpen() || napOpen() || futOpen() || !cheatHere()) return;
  releaseKeys(); navClear(); if (tab) cheatUi.tab = tab; cheatUi.snap = cheatSnap(); cheatFill(); cheatUi.on = true; cheatUi.panel.armed = false; cheatUi.panel.style.display = 'flex'; cheatUi.body.scrollTop = 0;
}
function closeCheat() { if (!cheatUi.on) return; cheatBlur(); cheatUi.on = false; cheatUi.panel.style.display = 'none'; }   // betöltéskor az applyEconomy hívja, mielőtt bármit átírna
function cheatKey(e) {                                   // igaz, ha a menüé volt a billentyű (nyitva mindent elnyel)
  const p = (e.key === 'p' || e.key === 'P') && e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey && !e.repeat;
  if (!cheatUi.on) { if (!p) return false; openCheat(cheatHall() ? 'bolt' : ''); return cheatUi.on; }
  if (p || e.key === 'Escape') closeCheat();
  else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { cheatUi.body.scrollTop += e.key === 'ArrowDown' ? 60 : -60; if (e.preventDefault) e.preventDefault(); }
  return true;
}
// a rejtett nyitás: CHEAT_HOLD mp-ig tartott ujj / egérgomb; elmozdulás, felengedés, második ujj vagy elveszett fókusz (releaseKeys) megszakítja
const CHEAT_HOLD = 3, CHEAT_SLIP = 20;
let cheatHold = null;                                    // { id, x, y, t0 }; t0: a képkocka valódi ideje (last, ms), mert a játék órája lassú gépen késik
const cheatHall = () => !!(player.inHouse && player.inHouse.room && player.inHouse.room.biz);
function cheatSpot() {                                   // hol kell nyomni: kint a kis térkép, a BOLTSOR-ban a felirat (a drawRoomHeader szerint, ujjnyira bővítve); máshol sehol
  if (!player.inHouse) return miniMapBox(); if (!cheatHall()) return null;
  const r = player.inHouse, V = roomView(r), w = Math.max(160, 150 * V.k), h = 44; return { x: V.cx - w / 2, y: V.cy - (r.rh / 2 + 17) * V.k - h / 2, w, h };
}
function cheatDown(id, x, y) { const s = !cheatHold && !cheatUi.on && cheatHere() ? cheatSpot() : null; cheatHold = s && inBox(s, x, y) ? { id, x, y, t0: last } : null; }
function cheatMove(id, x, y) { if (cheatHold && cheatHold.id === id && Math.hypot(x - cheatHold.x, y - cheatHold.y) > CHEAT_SLIP) cheatHold = null; }
function cheatTick() {                                   // képkockánként
  if (!cheatHold) return; const s = cheatHere() && !helpOpen() && !bagOpen() && !szepOpen() && !napOpen() && !futOpen() ? cheatSpot() : null; if (!s || !inBox(s, cheatHold.x, cheatHold.y)) { cheatHold = null; return; }
  if (last - cheatHold.t0 >= CHEAT_HOLD * 1000) { cheatHold = null; openCheat(cheatHall() ? 'bolt' : ''); }
}
function cheatBind(cv, pos) {
  cv.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse' && (e.button !== 0 || e.ctrlKey)) return; const p = pos(e); cheatDown(e.pointerId, p.x, p.y); });
  cv.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' && e.buttons === 0) cheatHold = null; const p = pos(e); cheatMove(e.pointerId, p.x, p.y); });
  const up = () => { cheatHold = null; }; for (const k of ['pointerup', 'pointercancel', 'pointerleave']) cv.addEventListener(k, up);
  cv.addEventListener('contextmenu', (e) => { if (cheatHold) e.preventDefault(); });   // a hosszú nyomás ne hozzon böngésző-menüt
}
function initCheatUi() { const S = panelShell(closeCheat, 'Minden magától mentődik'); if (!S) return; S.title.textContent = '⚙️ SZÜLŐI MENÜ'; Object.assign(cheatUi, { on: false, panel: S.panel, body: S.body }); }
