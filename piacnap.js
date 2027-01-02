'use strict';
// Kliens-modul (a bag.js UTÁN, a game.js ELŐTT töltődik, közös globális tér): betöltéskor csak definiál; a többi modul neveit csak a függvények használják, futás közben.
// ===== PIACNAP (ADR-0077): saját stand egy napra – a játékos itt nem eladó, hanem főnök: ő dönti el, miből mennyit vesz, és mennyiért adja =====
// Egy nap: 'terv' (milyen nap lesz, bevásárlás) → 'ar' (árak) → 'elad' (jönnek a vevők) → 'este' (számolás, kérdések, tanulság). A lap DOM, mint a szépítésé; nyitva a játék áll.
// nap = { n: hányadik nap, st: a stand készlete (NAP_ARU sorrendjében) } – ez mentődik (cica.piacnap + buildProgress().nap); napS = a folyó nap, csak a memóriában.
// Nincs véletlen és nincs vesztes nap: minden ár a beszerzési fölött van, a maradék másnap is eladható. Új áru: NAP_ARU VÉGÉRE + minden NAP_KIND `kell` sorába egy szám.
const NAP_KEY = 'cica.piacnap', NAP_BUDGET = 500, NAP_CAP = 20, NAP_ONE = 10, NAP_LOCK = 450, NAP_TAP = 220;   // legfeljebb ennyi Ft egy napra, ennyi áru fér a standra, egy fajtából ennyi
const NAP_ARU = Object.freeze([
  { icon: '🥤', label: 'LIMONÁDÉ', say: 'LIMONÁDÉT', cost: 20 }, { icon: '🧁', label: 'SÜTI', say: 'SÜTIT', cost: 30 }, { icon: '🎈', label: 'LUFI', say: 'LUFIT', cost: 20 },
  { icon: '☕', label: 'KAKAÓ', say: 'KAKAÓT', cost: 30 }, { icon: '🧣', label: 'SÁL', say: 'SÁLAT', cost: 50 }, { icon: '☂️', label: 'ESERNYŐ', say: 'ESERNYŐT', cost: 50 },
]);
const NAP_KIND = Object.freeze([                         // kell: közepes árnál ennyi darabot vinnének el (NAP_ARU sorrendjében)
  { icon: '☀️', label: 'MELEG LESZ, SÜT A NAP', sky: '#8fd0f5', kell: [6, 3, 3, 0, 0, 0] }, { icon: '❄️', label: 'HIDEG LESZ, FÚJ A SZÉL', sky: '#c9dcea', kell: [0, 3, 1, 5, 6, 0] },
  { icon: '🌧️', label: 'ESNI FOG EGÉSZ NAP', sky: '#93a4b4', kell: [0, 3, 0, 4, 1, 6] }, { icon: '🎉', label: 'GYEREKNAP: SOK GYEREK JÖN', sky: '#f7c9e0', kell: [3, 5, 6, 1, 0, 0] },
]);
const NAP_AR = Object.freeze([{ icon: '🙂', label: 'OLCSÓ', plus: 10, more: 2 }, { icon: '😀', label: 'KÖZEPES', plus: 20, more: 0 }, { icon: '🤑', label: 'DRÁGA', plus: 30, more: -3 }]);   // olcsón többen veszik, drágán kevesebben
const NAP_SOR = ['0123', '1302', '1320', '1203'], NAP_VEVO = ['👧', '👴', '👦', '👩', '🧒', '👵', '👨', '👱‍♀️'];   // négynaponként mind a négy fajta nap egyszer
let nap = { n: 0, st: NAP_ARU.map(() => 0) }, napS = null;
const napA = (a) => `${/^[AEIOUÁÉÍÓÖŐÚÜŰ]/.test(a.label) ? 'AZ' : 'A'} ${a.label}`, napSum = (L) => L.reduce((a, b) => a + b, 0), napKind = (n) => +NAP_SOR[Math.floor(n / 4) % NAP_SOR.length][n % 4], napPrice = (g, lv) => NAP_ARU[g].cost + NAP_AR[lv].plus;
const napWant = (kind, g, lv) => { const k = NAP_KIND[kind].kell[g]; return k ? Math.max(0, k + NAP_AR[lv].more) : 0; };
function cleanNap(o) {
  o = o && typeof o === 'object' ? o : {}; let left = NAP_CAP; const L = Array.isArray(o.st) ? o.st : [];
  return { n: Number.isSafeInteger(o.n) && o.n >= 0 ? o.n % 1e6 : 0, st: NAP_ARU.map((_, i) => { const v = Number.isInteger(L[i]) ? Math.max(0, Math.min(NAP_ONE, left, L[i])) : 0; left -= v; return v; }) };
}
const packNap = () => ({ n: nap.n, st: nap.st.slice() }), applyNap = (o) => { nap = cleanNap(o); napS = null; };

// ---- a nap menete ----
function napNew() { napS = { ph: 'terv', kind: napKind(nap.n), buy: NAP_ARU.map(() => 0), lv: NAP_ARU.map(() => -1), q: [], i: 0, had: [], sold: NAP_ARU.map(() => 0), cost: 0, inc: 0, ask: [], more: [], msg: '' }; }
const napCost = () => napSum(napS.buy.map((n, i) => n * NAP_ARU[i].cost)), napPurse = () => Math.min(NAP_BUDGET, player.money), napHave = (g) => nap.st[g] + napS.buy[g];
const napOnStand = () => NAP_ARU.map((_, g) => g).filter((g) => napHave(g) > 0);
function napWhy(g) {                                     // miért nem vehet még egyet; '' = vehet
  return napSum(nap.st) + napSum(napS.buy) >= NAP_CAP ? `TELE A STAND: ${NAP_CAP} DARAB FÉR RÁ` : napHave(g) >= NAP_ONE ? `EGY FAJTÁBÓL ${NAP_ONE} ELÉG` : napCost() + NAP_ARU[g].cost > napPurse() ? 'ERRE MÁR NINCS ELÉG PÉNZED' : '';
}
function napQueue(kind, st, lv) {                        // a nap vevői (tiszta függvény): { g, n, why }; why: '' vesz n darabot | 'nincs' | 'elfogyott' | 'draga'
  const all = []; NAP_ARU.forEach((_, g) => {
    const k = NAP_KIND[kind].kell[g], L = []; if (!st[g]) { if (k >= 5) L.push({ g, n: 1, why: 'nincs' }); } else {
      const want = napWant(kind, g, lv[g]); let left = Math.min(want, st[g]); for (let i = 0; left > 0; i++) { const n = Math.min(left, i % 2 ? 1 : 2); L.push({ g, n, why: '' }); left -= n; }
      if (want > st[g]) L.push({ g, n: 1, why: 'elfogyott' }); else if (k && NAP_AR[lv[g]].more < 0) L.push({ g, n: 1, why: 'draga' });
    }
    L.forEach((c, i) => all.push({ c, at: (i + 1) / (L.length + 1) + g * 1e-4 }));
  });
  return all.sort((a, b) => a.at - b.at).map((q) => q.c);   // egyenletesen keverve, egy fajtán belül a sorrend marad: az „elfogyott” tényleg az utolsó után jön
}
function napOpenStand() {                                // a bevásárlás és az árak megvannak: fizet, és nyit
  const S = napS, cost = napCost(); if (cost > napPurse()) { S.buy.fill(0); S.ph = 'terv'; S.msg = 'ERRE MÁR NINCS ELÉG PÉNZED'; return false; }
  player.money -= cost; S.cost = cost; nap.st = nap.st.map((n, g) => n + S.buy[g]); S.buy.fill(0); S.had = nap.st.slice(); S.q = napQueue(S.kind, nap.st, S.lv); S.i = 0; S.ph = 'elad'; if (!S.q.length) napEvening(); saveEconomy(); return true;
}
function napServe(g) {                                   // a soron lévő vevő: g = amit a játékos ad neki, -1 = elköszön tőle; hamis, ha mást kért
  const S = napS, c = S.q[S.i]; if (!c || (c.why ? g !== -1 : g !== c.g)) return false;
  if (!c.why) { const pay = c.n * napPrice(c.g, S.lv[c.g]); nap.st[c.g] -= c.n; S.sold[c.g] += c.n; S.inc += pay; player.money = Math.min(MONEY_MAX, player.money + pay); }
  if (++S.i >= S.q.length) napEvening(); saveEconomy(); return true;
}
function napRush() { while (napS.ph === 'elad') { const c = napS.q[napS.i]; napServe(c.why ? -1 : c.g); } }   // a többi vevőt a cica szolgálja ki
function napEvening() {                                  // zárás: a nap véget ért; a kérdések: { q, opts, ok, good }
  const S = napS, stand = NAP_ARU.map((_, g) => g).filter((g) => S.had[g] > 0), top = Math.max(...S.sold), more = [...new Set(S.q.filter((c) => c.why === 'nincs' || c.why === 'elfogyott').map((c) => c.g))].sort();
  S.ph = 'este'; S.msg = ''; S.ask = []; nap.n = (nap.n + 1) % 1e6; const pic = (g) => ({ id: g, txt: `${NAP_ARU[g].icon} ${NAP_ARU[g].label}` });
  if (top > 0 && stand.length > 1) S.ask.push({ k: 'top', q: 'MIBŐL VETTEK A LEGTÖBBET?', opts: stand.map(pic), ok: stand.filter((g) => S.sold[g] === top) });
  if (S.cost > 0 && S.inc !== S.cost) S.ask.push({ k: 'penz', q: 'TÖBB PÉNZ JÖTT BE, MINT AMENNYIT KÖLTÖTTÉL?', opts: [{ id: 1, txt: '👍 IGEN' }, { id: 0, txt: '👎 NEM' }], ok: [S.inc > S.cost ? 1 : 0] });
  const all = [...new Set([...stand, ...more])].sort(); S.more = more; if (more.length && all.length > 1) S.ask.push({ k: 'tobb', q: 'MIBŐL LETT VOLNA JÓ TÖBBET HOZNI?', opts: all.map(pic), ok: more });
}
function napAnswer(id) { const S = napS, a = S.ask[0]; if (!a) return false; if (!a.ok.includes(id)) { S.msg = { top: 'SZÁMOLD MEG ÚJRA A KÉPEKET!', penz: 'NÉZD MEG ÚJRA A KÉT SZÁMOT!', tobb: 'KERESD MEG A KÉPEKNÉL A ❓ JELET!' }[a.k]; return false; } S.ask.shift(); S.msg = S.ask.length ? 'ÚGY VAN!' : ''; return true; }
function napTips() {                                     // mit lehet ebből a napból tanulni (legfeljebb három mondat)
  const S = napS, L = [], w = (why) => S.q.filter((c) => c.why === why).map((c) => NAP_ARU[c.g]), zero = NAP_ARU.filter((_, g) => S.had[g] > 0 && !NAP_KIND[S.kind].kell[g]), dear = w('draga');
  for (const a of w('nincs')) L.push(`${a.icon} ${a.say} KERESTEK, DE NEM VOLT.`); for (const a of w('elfogyott')) L.push(`${a.icon} ${a.label}: ELFOGYOTT. ILYEN NAPRA VIHETSZ TÖBBET!`);
  for (const a of dear) L.push(`${a.icon} ${a.label}: NÉHÁNYAN DRÁGÁNAK TALÁLTÁK.`); for (const a of zero) L.push(`${a.icon} ${a.label}: ILYEN NAPON SENKINEK SEM KELLETT.`);
  NAP_ARU.forEach((a, g) => { const n = S.had[g] - S.sold[g]; if (n > 0 && S.sold[g] && !dear.includes(a)) L.push(`${a.icon} ${a.label}: MARADT ${n}. ILYEN NAPRA KEVESEBB IS ELÉG.`); });
  return L.length ? L.slice(0, 3) : ['⭐ NAGYON JÓL TERVEZTÉL!'];
}
const napBag = () => (napSum(nap.st) ? [{ k: 'nap', icon: '🎪', title: `A PIACI STANDOM: ${napSum(nap.st)} / ${NAP_CAP}`, use: 'A KÖVETKEZŐ PIACNAPON ELADHATOD', empty: '', things: NAP_ARU.map((a, g) => ({ id: g, n: nap.st[g], label: a.label, price: 0, draw: napIcon })).filter((q) => q.n > 0) }] : []);
function napIcon(g, cx, cy, s) { bizEmoji(NAP_ARU[g].icon, cx, cy, s * 0.8); ctx.textBaseline = 'middle'; }

// ---- a gomb a csarnokban (a 🎨 fölött) és a lap ----
const napUi = { on: false, panel: null, body: null, title: null, L: [], lockT: -Infinity };
const napOpen = () => napUi.on;
function napBtn() { const q = szepBtn(); return { ...q, y: q.y - q.h - 8 }; }
function drawNapBtn() { if (!szepHall() || menuActive()) return; const q = napBtn(); szR(q.x, q.y, q.w, q.h, 'rgba(255,216,74,0.95)'); ctx.strokeStyle = '#8a6a1e'; ctx.lineWidth = 2; ctx.strokeRect(q.x, q.y, q.w, q.h); bizEmoji('🎪', q.x + (touchMode ? q.w / 2 : 62), q.y + q.h / 2 + 1, touchMode ? 32 : 30); if (!touchMode) bizText('V', q.x + 26, q.y + 34, 24, 30, '#2a2210'); ctx.textAlign = 'left'; }
function napTap(sx, sy) { if (!szepHall() || menuActive() || mapOpen || !inBox(napBtn(), sx, sy)) return false; openNap(); return true; }
function napAct(what, g, v) {                            // a lap gombjai
  const S = napS, ph = S.ph; S.msg = '';
  if (what === 'plusz') { S.msg = napWhy(g); if (!S.msg) S.buy[g]++; soundPlay(S.msg ? 'hibas' : 'katt'); }
  else if (what === 'minusz') { if (S.buy[g] > 0) { S.buy[g]--; soundPlay('lep'); } }
  else if (what === 'arak') { if (napOnStand().length) { S.ph = 'ar'; soundPlay('jo'); } else { S.msg = napPurse() < Math.min(...NAP_ARU.map((a) => a.cost)) ? 'GYŰJTS EGY KIS PÉNZT A BOLTOKBAN!' : 'ELŐBB VEGYÉL VALAMIT, AMIT ELADHATSZ!'; soundPlay('hibas'); } }
  else if (what === 'vissza') { S.ph = 'terv'; soundPlay('lep'); }
  else if (what === 'ar') { S.lv[g] = v; soundPlay('lep'); }
  else if (what === 'nyit') { if (napOnStand().some((i) => S.lv[i] < 0)) { S.msg = 'MINDENNEK ADJ ÁRAT!'; soundPlay('hibas'); } else soundPlay(napOpenStand() ? 'nyitas' : 'hibas'); }
  else if (what === 'ad') { const c = S.q[S.i]; if (napServe(g)) soundPlay(c.why ? 'lep' : 'vasarlas'); else { S.msg = `EZT KÉRI: ${NAP_ARU[c.g].icon} ${NAP_ARU[c.g].label}`; soundPlay('hibas'); } napUi.lockT = performance.now() + NAP_TAP; }
  else if (what === 'gyors') { napRush(); soundPlay('vasarlas'); }
  else if (what === 'valasz') { const ok = napAnswer(g); soundPlay(ok ? (S.ask.length ? 'jo' : 'unnep') : 'hibas'); if (ok) napUi.lockT = performance.now() + NAP_LOCK; }
  else if (what === 'ujnap') { napNew(); soundPlay('nyitas'); }
  const moved = napS.ph !== ph; if (moved) napUi.lockT = performance.now() + NAP_LOCK; napFill(); if (moved) napUi.body.scrollTop = 0;
}
function napFill() {
  const U = napUi, S = napS, B = U.body, K = NAP_KIND[S.kind], top = B.scrollTop || 0, was = (U.L.find((q) => typeof document !== 'undefined' && q === document.activeElement) || {}).nap; B.textContent = ''; U.L = [];
  const add = (p, tag, css, txt) => { const e = helpEl(tag, css, txt); p.appendChild(e); return e; }, row = (p, css = '') => add(p, 'div', `display:flex;flex-wrap:wrap;align-items:center;gap:8px;${css}`);
  // mint a szépítésnél: csak az a koppintás számít, amelyik már a lapon kezdődött
  const btn = (p, css, txt, ...act) => { const e = add(p, 'button', `min-height:46px;border:0;border-radius:10px;font:bold 16px sans-serif;cursor:pointer;touch-action:manipulation;color:#fff;background:#2f8f4a;${css}`, txt); e.nap = act.join(':'); e.onclick = (ev) => { if ((U.panel.armed || !ev || ev.detail === 0) && performance.now() >= U.lockT) napAct(...act); }; U.L.push(e); return e; };
  const note = (txt) => add(B, 'div', `white-space:pre-line;font:bold 16px/20px sans-serif;text-align:center;padding:7px;margin:8px 0;border-radius:10px;${S.msg ? 'background:#ffd84a;color:#2a2210;' : 'background:rgba(255,255,255,.09);'}`, S.msg || txt);
  const head = (txt, ...acts) => { const h = row(B, 'position:sticky;top:-12px;z-index:1;padding:6px 8px;border-radius:12px;color:#2a2210;background:' + K.sky + ';'); add(h, 'div', 'font-size:32px;line-height:1;', K.icon); add(h, 'div', `flex:1 1 150px;white-space:pre-line;font:bold 16px/19px sans-serif;${S.msg && S.ph !== 'este' ? 'padding:5px 8px;border-radius:8px;background:#ffd84a;' : ''}`, S.ph === 'este' || S.ph === 'terv' ? txt : S.msg || txt);   // az üzenet a ragadós fejlécben: legörgetve is látszik
    for (const a of acts) btn(h, 'padding:0 14px;' + a[0], ...a.slice(1)); };
  const grid = (w) => add(B, 'div', `display:grid;grid-template-columns:repeat(auto-fill,minmax(min(${w}px,100%),1fr));gap:8px;`), card = (p, css = '') => add(p, 'div', `box-sizing:border-box;padding:7px 8px;border-radius:12px;background:rgba(255,255,255,.09);${css}`);
  const cash = (p, v) => { const r = row(p, 'gap:3px;margin-top:5px;'); for (const c of moneyPieces(v)) for (let i = 0; i < c.n; i++) add(r, 'div', c.v >= 500 ? `width:44px;height:24px;border-radius:3px;background:${NOTE_COLOR[c.v]};color:#fff;font:bold 12px/24px sans-serif;text-align:center;` : 'box-sizing:border-box;width:28px;height:28px;border-radius:50%;border:2px solid #a87a1e;background:#f0d890;color:#4a3610;font:bold 11px/24px sans-serif;text-align:center;', String(c.v)); };
  U.title.textContent = `🎪 PIACNAP   💰 ${player.money} Ft`;
  if (S.ph === 'terv') {
    const info = `💰 MÉG ${napPurse() - napCost()} Ft · 🎪 ${napSum(nap.st) + napSum(S.buy)} / ${NAP_CAP}`; head(`${S.msg || K.label + '. MI FOG KELLENI?'}\n${info}`, ['', 'ÁRAK ▶', 'arak']);
    const G = grid(150); G.style.marginTop = '8px'; NAP_ARU.forEach((a, g) => {
      const c = card(G), r = row(c, 'flex-wrap:nowrap;'); add(r, 'div', 'font-size:32px;line-height:1;', a.icon); const t = add(r, 'div', 'min-width:0;'); add(t, 'div', 'font:bold 15px sans-serif;', a.label); add(t, 'div', 'font:bold 14px sans-serif;color:#ffd84a;', `${a.cost} Ft`);
      const q = row(c, 'flex-wrap:nowrap;justify-content:space-between;margin-top:5px;'); btn(q, `width:46px;font-size:24px;background:${S.buy[g] ? '#c7563f' : '#5a6478'};`, '−', 'minusz', g).ariaLabel = `${a.label} kevesebb`; add(q, 'div', 'font:bold 22px sans-serif;text-align:center;', String(napHave(g))); btn(q, `width:46px;font-size:24px;${napWhy(g) ? 'background:#5a6478;' : ''}`, '+', 'plusz', g).ariaLabel = `${a.label} több`;
    });
  } else if (S.ph === 'ar') {
    head('MENNYIÉRT ADOD? OLCSÓN TÖBBEN VESZNEK, DRÁGÁN KEVESEBBEN.', ['background:#5a6478;', '◀', 'vissza'], ['', 'NYITÁS ▶', 'nyit']);
    for (const g of napOnStand()) { const a = NAP_ARU[g], r = row(card(B, 'margin-top:8px;')); add(r, 'div', 'font-size:30px;line-height:1;', a.icon); const t = add(r, 'div', 'flex:1 1 110px;'); add(t, 'div', 'font:bold 15px sans-serif;', `${a.label} ×${napHave(g)}`); add(t, 'div', 'font:13px sans-serif;color:#d5dbe6;', `NEKED: ${a.cost} Ft`); NAP_AR.forEach((p, i) => btn(r, `flex:1 1 96px;padding:0;font-size:13px;white-space:pre-line;box-sizing:border-box;border:3px solid ${S.lv[g] === i ? '#ffd84a' : 'transparent'};background:${S.lv[g] === i ? '#2f8f4a' : '#5a6478'};`, `${p.icon} ${p.label}\n${napPrice(g, i)} Ft`, 'ar', g, i)); }
  } else if (S.ph === 'elad') {
    const c = S.q[S.i], a = NAP_ARU[c.g]; head(`VEVŐ: ${S.i + 1} / ${S.q.length} · BEJÖTT: ${S.inc} Ft`, ['background:#5a6478;', '⏩ A CICA SEGÍT', 'gyors']);
    const r = row(B, 'flex-wrap:nowrap;margin:6px 0;'); add(r, 'div', 'flex:none;font-size:44px;line-height:1;', NAP_VEVO[(nap.n * 3 + S.i) % NAP_VEVO.length]); const q = add(r, 'div', 'padding:4px 12px;border-radius:14px;background:#fffaf0;color:#2a2210;');
    const w = row(q); add(w, 'div', 'font-size:26px;line-height:32px;', c.why ? a.icon + { nincs: '❓', elfogyott: '❓', draga: '💸' }[c.why] : a.icon.repeat(c.n)); add(q, 'div', 'font:bold 17px/21px sans-serif;', { nincs: `${a.say} KERESEK. NINCS?`, elfogyott: `MÁR ELFOGYOTT ${napA(a)}? KÁR!`, draga: `${napA(a)} NEKEM DRÁGA.`, '': `${c.n} ${a.say} KÉREK!` }[c.why]);
    if (!c.why) add(w, 'div', 'font:bold 16px sans-serif;color:#2f6f3a;', `${Array(c.n).fill(napPrice(c.g, S.lv[c.g])).join(' + ')}${c.n > 1 ? ` = ${c.n * napPrice(c.g, S.lv[c.g])}` : ''} Ft`);
    add(B, 'div', 'height:10px;border-radius:10px 10px 0 0;background:repeating-linear-gradient(90deg,#e86a9a 0 24px,#fff 24px 48px);'); const T = row(B, 'padding:6px;border-radius:0 0 12px 12px;background:#a87a4e;');
    if (c.why) btn(T, 'flex:1 1 200px;', c.why === 'draga' ? '👋 VISZONTLÁTÁSRA!' : '👋 SAJNÁLOM, LEGKÖZELEBB LESZ!', 'ad', -1); else S.had.forEach((n, g) => { if (n) btn(T, `flex:1 1 68px;color:#2a2210;background:${nap.st[g] ? '#fffaf0' : '#c9b8a0'};`, `${NAP_ARU[g].icon} ×${nap.st[g]}`, 'ad', g).ariaLabel = NAP_ARU[g].label; });
  } else {
    const a = S.ask[0], d = S.inc - S.cost; head(a ? 'ESTE VAN, SZÁMOLJUNK!' : 'VÉGE A NAPNAK!', ...(a ? [] : [['', 'ÚJ NAP ▶', 'ujnap']])); note(a ? a.q : S.cost && d ? (d > 0 ? `ENNYIVEL LETT TÖBB PÉNZED: ${d} Ft` : 'A PÉNZED EGY RÉSZE MÉG ÁRU: LEGKÖZELEBB ELADHATOD!') : `BEJÖTT: ${S.inc} Ft`); if (a && S.msg) add(B, 'div', 'font:bold 17px sans-serif;text-align:center;margin-bottom:8px;', a.q);
    const pics = () => { const P = card(B, 'margin:8px 0;'); S.had.forEach((n, g) => { const ask = !a && S.more.includes(g); if (!n && !ask) return; const r = row(P, 'gap:2px;font-size:20px;line-height:28px;'); for (let i = 0; i < n; i++) add(r, 'span', i < S.sold[g] ? '' : 'opacity:.25;', NAP_ARU[g].icon); if (nap.st[g]) add(r, 'span', 'font:13px sans-serif;margin-left:6px;color:#d5dbe6;', `MARADT: ${nap.st[g]}`); if (ask) add(r, 'span', 'font:bold 14px sans-serif;margin-left:6px;color:#ffd84a;', `${n ? '' : NAP_ARU[g].icon + ' '}❓ KERESTÉK MÉG`); }); };   // ami fogyott, halványan ami maradt; a ❓ csak ott, ahol számít
    if (a && a.k === 'tobb') { const P = row(card(B, 'margin:8px 0;'), 'gap:4px 16px;justify-content:center;'); for (const o of a.opts) { const g = o.id; add(P, 'span', 'font:bold 15px/24px sans-serif;', `${NAP_ARU[g].icon} ${a.ok.includes(g) ? '❓' : 'MARADT: ' + nap.st[g]}`); } }   // egy-két sorban, hogy a gombok is látsszanak
    if (a) { const r = row(B, 'margin-bottom:8px;'); for (const o of a.opts) btn(r, 'flex:1 1 120px;background:#3f6fa8;', o.txt, 'valasz', o.id); } else for (const t of napTips()) add(B, 'div', 'font:bold 15px/20px sans-serif;padding:6px 10px;margin-bottom:6px;border-radius:10px;background:rgba(80,190,110,.28);', t);
    if (!a || a.k === 'penz') { const G = grid(220); for (const [t, v] of [['🛒 KÖLTÖTTÉL', S.cost], ['💰 BEJÖTT', S.inc]]) { const c = card(G); add(c, 'div', 'font:bold 16px sans-serif;', `${t}: ${v} Ft`); cash(c, v); } }
    if (!a || a.k === 'top') pics();
  }
  B.scrollTop = top; if (was) { const e = U.L.find((q) => q.nap === was) || (S.ph === 'elad' ? U.L[1] : null); if (e && e.focus) e.focus({ preventScroll: true }); }
}
function openNap() {                                     // V / 🎪 a BOLTSOR csarnokában; a félbehagyott nap folytatódik
  const U = napUi; if (!U.panel || U.on || mapOpen || helpOpen() || bagOpen() || cheatOpen() || szepOpen() || futOpen() || player.list || !szepHall()) return false;
  releaseKeys(); navClear(); if (!napS || (napS.ph === 'este' && !napS.ask.length)) napNew(); napS.msg = ''; if ((napS.ph === 'terv' || napS.ph === 'ar') && napCost() > napPurse()) { napS.buy.fill(0); napS.ph = 'terv'; napS.msg = 'KEVESEBB PÉNZED VAN: VÁLASSZ ÚJRA!'; } U.L = []; U.lockT = performance.now() + NAP_LOCK; U.on = true; napFill(); U.panel.armed = false; U.panel.style.display = 'flex'; U.body.scrollTop = 0; soundPlay('disz'); return true;
}
function closeNap() { if (!napUi.on || !napUi.panel) return; napUi.on = false; napUi.panel.style.display = 'none'; if (typeof document !== 'undefined' && document.activeElement && document.activeElement.blur) document.activeElement.blur(); }
function napKey(e) {                                     // igaz, ha a piacnapé volt a billentyű (nyitva mindent elnyel); nyilak: a következő gomb, E: megnyomja
  const plain = !e.ctrlKey && !e.metaKey && !e.altKey, v = (e.key === 'v' || e.key === 'V') && plain && !e.repeat, U = napUi;
  if (!U.on) return v ? openNap() : false; if (!plain) return true; if (v || e.key === 'Escape') { closeNap(); return true; }
  const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key], i = U.L.indexOf(document.activeElement);
  if (d && U.L.length) { const q = U.L[i < 0 ? (d > 0 ? 0 : U.L.length - 1) : (i + d + U.L.length) % U.L.length]; if (q.focus) q.focus(); if (e.preventDefault) e.preventDefault(); }
  else if ((e.key === 'e' || e.key === 'E') && !e.repeat && i >= 0) U.L[i].onclick();
  return true;
}
function initNapUi() { const S = panelShell(closeNap, 'Ami nem fogy el, a standon marad: legközelebb is eladhatod'); if (S) Object.assign(napUi, { on: false, panel: S.panel, body: S.body, title: S.title }); }
