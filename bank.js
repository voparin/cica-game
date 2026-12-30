'use strict';
// Kliens-modul (a game.js ELŐTT töltődik, közös globális tér): betöltéskor csak definiál; a többi modul neveit csak a függvények használják, futás közben.
// ===== BANK (ADR-0072): a második boltsor nyolcadik üzlete =====
// 1) A pult mögött: hatféle ügyfél (BANK_KIND), ugyanazzal a lépéstáblával, mint a piac.js boltjai (o.lep → piacStage). A gombok a PIAC_THING-ben vannak, a rajzuk itt.
// 2) SAJÁT PÉNZ (a csarnokban, az E a banknál): bank = { dep: null | { sum, t0 }, own: { cég: { n, cost } } } – egy lekötött betét (BANK_TERM mp után BANK_RATE kamat; előbb kamat nélkül kivehető)
//    és három cég részvényei. Az ár a világóra tiszta függvénye (bankPrice), nő és csökken: itt pénzt is lehet veszíteni (a felhasználó döntése). A játékosé, nem a boltsoré.
//    Mentés: cica.bank + buildProgress().bank = { b: [összeg, t0] | 0, r: [[db, amennyiért vette], …] } a BANK_FIRMS sorrendjében.
const BANK_KEY = 'cica.bank', BANK_KIND = ['kartya', 'valtas', 'betet', 'szamla', 'reszveny', 'tanacs'];
const BANK_CARD = Object.freeze({ P_KROZSA: '#f07fb0', P_KKEK: '#3f7fd0', P_KARANY: '#e0b43a' }), BANK_CARDS = Object.keys(BANK_CARD), BANK_PIC = Object.freeze({ P_KCICA: '🐱', P_KSZIV: '💗', P_KVIRAG: '🌸' }), BANK_PICS = Object.keys(BANK_PIC);
const BANK_CASH = Object.freeze({ P_EUR: { say: 'EURÓ', sign: '€', color: '#5d8fc8', ft: 'P_FT400' }, P_USD: { say: 'DOLLÁR', sign: '$', color: '#6fa86a', ft: 'P_FT300' } }), BANK_CASHES = Object.keys(BANK_CASH), BANK_FT = ['P_FT300', 'P_FT400'];   // 1 euró = 400 Ft, 1 dollár = 300 Ft
const BANK_PAPER = ['P_IGAZOL', 'P_ALAIR', 'P_PECSET'], BANK_TREND = ['P_NOTT', 'P_CSOKKENT'], BANK_TIP = ['P_SZEF', 'P_RESZV', 'P_KARTYA', 'P_TARCA'];
const BANK_ASK = Object.freeze([['P_SZEF', 'NE VESSZEN EL,', 'ÉS KAPJAK KAMATOT!'], ['P_RESZV', 'NŐHET ÉS CSÖKKENHET,', 'NEM BAJ!'], ['P_KARTYA', 'PÉNZ NÉLKÜL', 'SZERETNÉK FIZETNI!'], ['P_TARCA', 'MOST VESZEK FAGYIT,', 'KELL AZ APRÓ!']]);
function bankOrder(o, T) {                               // T: a piacOrder véletlenjei { rnd, mix, int, turn, one }
  const kind = T.turn(BANK_KIND), q = { ...o, bank: kind, db: 1 }, { one } = T;
  if (kind === 'kartya') { const c = T.mix(BANK_CARDS)[0], p = T.mix(BANK_PICS)[0]; return { ...q, card: [c, p], lep: [one('MILYEN SZÍNŰ KÁRTYÁT KÉR?', BANK_CARDS, c), one('MI LEGYEN RAJTA?', BANK_PICS, p), one('NYOMTASD KI!', ['P_NYOMTAT'])] }; }
  if (kind === 'valtas') { const cash = T.mix(BANK_CASHES)[0], n = T.int(1, o.lv ? 3 : 2); return { ...q, turista: true, hat: false, cash, n0: n, lep: [one('MILYEN PÉNZT HOZOTT?', BANK_CASHES, cash), { ask: 'MINDEGYIKÉRT ADJ FORINTOT!', opts: BANK_FT, need: { [BANK_CASH[cash].ft]: n } }] }; }
  if (kind === 'betet') { const n = T.int(3, o.lv ? 9 : 6); return { ...q, coins: n, lep: [{ ...one('HÁNY ÉRMÉT HOZOTT?', T.mix([n - 1, n, n + 1]).map((v) => 'N' + v), 'N' + n), think: true }, one('TEDD A SZÉFBE!', ['P_SZEF'])] }; }
  if (kind === 'szamla') return { ...q, lep: [one('KÉRD EL AZ IGAZOLVÁNYT!', BANK_PAPER, 'P_IGAZOL'), one('ÍRASD ALÁ!', BANK_PAPER, 'P_ALAIR'), one('PECSÉTELD LE!', BANK_PAPER, 'P_PECSET')] };
  if (kind === 'reszveny') { const up = T.rnd() < 0.5; let v = up ? 20 : 80; const line = Array.from({ length: 7 }, (_, i) => { const y = v; v += (up ? 1 : -1) * (i % 3 === 1 ? -4 : 13 + T.int(0, 3)); return y; }); return { ...q, up, line, lep: [{ ...one('NŐTT VAGY CSÖKKENT AZ ÁRA?', BANK_TREND, up ? 'P_NOTT' : 'P_CSOKKENT'), think: true }, one('ADD ODA A RÉSZVÉNYT!', ['P_RESZV'])] }; }
  const asks = T.mix([0, 1, 2, 3]).slice(0, 2); return { ...q, asks, lep: asks.map((i) => one('MIT TANÁCSOLSZ NEKI?', BANK_TIP, BANK_ASK[i][0])) };
}

// ---- a játékos saját pénze ----
const BANK_TERM = 600, BANK_RATE = 0.1, BANK_SUMS = Object.freeze([100, 500, 1000]), BANK_STEP = 60, BANK_OWN_MAX = 10;   // 10 perc alatt 10%
const BANK_FIRMS = Object.freeze([{ id: 'pizza', icon: '🍕', label: 'PIZZA' }, { id: 'vonat', icon: '🚂', label: 'VONAT' }, { id: 'jatek', icon: '🧸', label: 'JÁTÉK' }]);
const bankNew = () => ({ dep: null, own: Object.fromEntries(BANK_FIRMS.map((f) => [f.id, { n: 0, cost: 0 }])) });
let bank = bankNew();
function bankPrice(id, t = worldClock()) {               // egy részvény ára (30–170 Ft, ötösével): percenként változik, lassú hullámok és kis ugrálás
  const f = BANK_FIRMS.findIndex((q) => q.id === id), k = Math.floor(t / BANK_STEP), a = Math.floor(k / 8), u = k / 8 - a, s = u * u * (3 - 2 * u), r = (i) => rand01(i, f, 616);
  return Math.round((40 + 120 * (r(a) + (r(a + 1) - r(a)) * s) + 20 * (rand01(k, f, 617) - 0.5)) / 5) * 5;
}
function bankLeft() { const d = bank.dep; if (!d) return 0; const now = worldClock(); if (now < d.t0) d.t0 = now; return Math.max(0, BANK_TERM - (now - d.t0)); }   // hány mp van még hátra; visszaugró óránál innen indul újra
const bankBack = () => (bank.dep ? bank.dep.sum + (bankLeft() ? 0 : Math.round(bank.dep.sum * BANK_RATE)) : 0);
function bankPut(sum) {
  if (bank.dep || !BANK_SUMS.includes(sum)) return { ok: false, msg: '' }; if (player.money < sum) return { ok: false, msg: `GYŰJTS MÉG ${sum - player.money} Ft-OT` };
  player.money -= sum; bank.dep = { sum, t0: worldClock() }; saveEconomy(); return { ok: true, msg: `A SZÉFBEN VAN: ${sum} Ft` };
}
function bankTake() { if (!bank.dep) return { ok: false, msg: '' }; const got = bankBack(), plus = got - bank.dep.sum; player.money = Math.min(MONEY_MAX, player.money + got); bank.dep = null; saveEconomy(); return { ok: true, msg: plus ? `VISSZAKAPTAD, ÉS +${plus} Ft KAMAT!` : 'VISSZAKAPTAD A PÉNZEDET' }; }
function bankBuy(id) {
  const q = bank.own[id], p = bankPrice(id); if (q.n >= BANK_OWN_MAX) return { ok: false, msg: `LEGFELJEBB ${BANK_OWN_MAX} LEHET` }; if (player.money < p) return { ok: false, msg: `GYŰJTS MÉG ${p - player.money} Ft-OT` };
  player.money -= p; q.n++; q.cost += p; saveEconomy(); return { ok: true, msg: `VETTÉL EGY RÉSZVÉNYT: ${p} Ft` };
}
function bankSell(id) {                                  // egy darab eladása a mostani áron; a nyereség / veszteség az átlagos vételi árhoz képest
  const q = bank.own[id], p = bankPrice(id); if (!q.n) return { ok: false, msg: 'NINCS ILYEN RÉSZVÉNYED' }; const paid = Math.round(q.cost / q.n), d = p - paid;
  player.money = Math.min(MONEY_MAX, player.money + p); q.n--; q.cost = q.n ? q.cost - paid : 0; saveEconomy(); return { ok: true, msg: d > 0 ? `ELADTAD ${p} Ft-ÉRT. NYERTÉL ${d} Ft-OT!` : d < 0 ? `ELADTAD ${p} Ft-ÉRT. VESZTETTÉL ${-d} Ft-OT.` : `ELADTAD ${p} Ft-ÉRT` };
}
const packBank = () => ({ b: bank.dep ? [bank.dep.sum, bank.dep.t0] : 0, r: BANK_FIRMS.map((f) => [bank.own[f.id].n, bank.own[f.id].cost]) });
function cleanBank(o) {                                  // tisztított betöltés: ismert összeg, véges idő (a jövőbeli a mostanira vágva), korlátos darab
  const q = bankNew(), S = o && typeof o === 'object' ? o : {}, b = S.b; if (Array.isArray(b) && BANK_SUMS.includes(b[0]) && Number.isFinite(b[1]) && b[1] >= 0) q.dep = { sum: b[0], t0: Math.min(b[1], worldClock()) };
  if (Array.isArray(S.r)) BANK_FIRMS.forEach((f, i) => { const e = S.r[i]; if (Array.isArray(e) && Number.isInteger(e[0]) && e[0] > 0 && e[0] <= BANK_OWN_MAX) q.own[f.id] = { n: e[0], cost: Number.isSafeInteger(e[1]) && e[1] >= 0 ? Math.min(e[1], e[0] * 200) : 0 }; }); return q;
}
const applyBank = (o) => { bank = cleanBank(o); };
const bankShares = () => BANK_FIRMS.reduce((a, f) => a + bank.own[f.id].n, 0);
function bankSum() { const L = []; if (bank.dep) L.push(`BETÉT: ${bank.dep.sum} Ft`); if (bankShares()) L.push(`RÉSZVÉNY: ${bankShares()} DB`); return L.join(' · '); }   // a táskának; '' = nincs semmi

// ---- a lista-lapok (player.list, kind 'bank'); page: fo | betet | resz | egy cég ----
function bankRows(page) {
  const back = { id: '<', label: 'VISSZA' }, firm = BANK_FIRMS.find((f) => f.id === page);
  if (page === 'betet') return ['BETÉT: 10 PERC, +10%', bank.dep ? (bankLeft() ? [{ id: 'var', label: `KÉSZ: ${Math.ceil(bankLeft() / 60)} PERC MÚLVA` }, { id: 'most', label: 'KIVESZEM MOST' }, back] : [{ id: 'ki', label: `KIVESZEM: ${bankBack()} Ft` }, back]) : [...BANK_SUMS.map((v) => ({ id: 'be' + v, label: 'BETESZEK', price: v })), back]];
  if (page === 'biztos') return ['NEM KAPSZ KAMATOT!', [{ id: '<', label: 'INKÁBB VÁROK' }, { id: 'ki', label: `KIVESZEM: ${bankBack()} Ft` }]];
  if (page === 'resz') return ['RÉSZVÉNYEK', [...BANK_FIRMS.map((f) => ({ id: f.id, label: `${f.label}${bank.own[f.id].n ? ` ×${bank.own[f.id].n}` : ''} ${bankPrice(f.id) >= bankPrice(f.id, worldClock() - BANK_STEP) ? '▲' : '▼'}`, price: bankPrice(f.id) })), back]];
  if (firm) { const q = bank.own[page]; return [q.n ? `${firm.label}: ${q.n} DB, VETTED: ${Math.round(q.cost / q.n)} Ft` : `${firm.label} RÉSZVÉNY`, [{ id: 'vesz', label: 'VESZEK EGYET', price: bankPrice(page) }, ...(q.n ? [{ id: 'elad', label: `ELADOK EGYET: ${bankPrice(page)} Ft`, now: bankPrice(page) }] : []), back]]; }
  return ['BANK', [{ id: 'pult', label: 'A PULT MÖGÉ' }, { id: 'betet', label: 'A BETÉTEM' }, { id: 'resz', label: 'A RÉSZVÉNYEIM' }, { id: '', label: 'BEZÁR' }]];
}
// Dupla koppintás / dupla E ellen: új lapon BANK_TAP_T ms-ig nincs megerősítés, és ahol pénz mozog, a lap a VISSZA soron indul.
// Két óra (mint a bizOver): csak akkor zár, ha mindkettő szerint 0–BANK_TAP_T ms telt el; megálló vagy visszaugró óránál a lap nem ragad be.
const BANK_TAP_T = 450; let bankAt = [-1e9, -1e9]; const bankReady = () => { bankAt = [-1e9, -1e9]; }, bankSoon = () => [clockNow(), wallNow()].every((v, i) => v - bankAt[i] >= 0 && v - bankAt[i] < BANK_TAP_T);
function openBank(page = 'fo') { const [title, rows] = bankRows(page); openList('bank', title, rows); Object.assign(player.list, { page, wide: true, sel: page === 'fo' || page === 'resz' ? 0 : rows.findIndex((r) => r.id === '<') }); bankAt = [clockNow(), wallNow()]; }
function bankConfirm(row) {
  if (bankSoon()) return;
  const p = player.list.page, say = (r, to = p) => { soundPlay(r.ok ? 'ermek' : 'hibas'); showMsg(r.msg); openBank(to); };
  if (row.id === '<') { openBank(p === 'betet' || p === 'resz' ? 'fo' : p === 'biztos' ? 'betet' : 'resz'); return; }
  if (p === 'fo') { if (row.id === 'pult') { closeList(); enterBiz('bank'); } else openBank(row.id); return; }
  if (p === 'betet') { if (row.id === 'var') { showMsg('A KAMATHOZ VÁRJ MÉG EGY KICSIT!'); openBank(p); } else if (row.id === 'most') openBank(bankLeft() ? 'biztos' : p); else say(row.id === 'ki' ? bankTake() : bankPut(+row.id.slice(2))); return; }
  if (p === 'biztos') { say(bankTake(), 'betet'); return; }
  if (p === 'resz') { openBank(row.id); return; }
  if ((row.price ?? row.now) !== bankPrice(p)) { showMsg('MOST VÁLTOZOTT AZ ÁRA, NÉZD MEG!'); openBank(p); return; }   // csak azon az áron, ami ki volt írva
  say(row.id === 'vesz' ? bankBuy(p) : bankSell(p));
}
const BANK_ICON = { pult: '🧑‍💼', betet: '🔒', resz: '📈', var: '⏳', most: '💰', ki: '💰', vesz: '🛒', elad: '🤝' };
function drawBankIcon(id, cx, cy, s) { const f = BANK_FIRMS.find((q) => q.id === id); if (id === '<') { szP('#ffd84a', [cx + s / 3, cy - s / 3], [cx - s / 3, cy], [cx + s / 3, cy + s / 3]); return; } bizEmoji(f ? f.icon : BANK_ICON[id] || '🪙', cx, cy, s * 0.8); ctx.textBaseline = 'middle'; }
function bankHelp(row) { return { pult: ['🏦', 'BEÁLLSZ A PULT MÖGÉ'], betet: ['🔒', 'A BETÉTED: KAMATOT KAPSZ'], resz: ['📈', 'NŐHET ÉS CSÖKKENHET AZ ÁRA'], var: ['⏳', 'A PÉNZED MÉG A SZÉFBEN VAN'], most: ['💰', 'KIVESZED, KAMAT NÉLKÜL'], ki: ['💰', 'KIVESZED A PÉNZEDET'], vesz: ['🛒', 'VESZEL EGY RÉSZVÉNYT'], elad: ['🤝', 'ELADSZ EGY RÉSZVÉNYT'], '<': ['↩️', 'VISSZALÉPSZ'] }[row.id] || (row.id.startsWith('be') ? ['🔒', 'BETESZED A SZÉFBE'] : ['📈', 'MEGNÉZED EZT A CÉGET']); }
function drawBankList(M) {                               // egy cég lapja alatt: az ára az utolsó 20 percben, és amennyiért vetted
  const L = player.list, f = BANK_FIRMS.find((q) => q.id === L.page), h = Math.min(130, H - M.y - M.h - 14); if (!f || h < 54) return;
  const y = M.y + M.h + 6, n = 20, t = worldClock(), V = Array.from({ length: n }, (_, i) => bankPrice(f.id, t - (n - 1 - i) * BANK_STEP)), at = (v) => y + h - 10 - (v - 20) / 160 * (h - 20), q = bank.own[f.id], x = (i) => M.x + 12 + i * (M.w - 66) / (n - 1);
  szR(M.x, y, M.w, h, 'rgba(20,16,12,0.88)'); if (q.n) { const v = at(q.cost / q.n); for (let i = 0; i < n - 1; i += 2) szL('#ffd84a', 1.5, [x(i), v], [x(i + 1), v]); }
  szL(V[n - 1] >= V[0] ? '#7fe08a' : '#ff8a7a', 3, ...V.map((v, i) => [x(i), at(v)])); bizEl(x(n - 1), at(V[n - 1]), 4, 4, '#ffffff'); bizText(`${V[n - 1]} Ft`, M.x + M.w - 28, at(V[n - 1]) + 5, 14, 46);
}

// ---- rajz ----
function drawBankNote(k, w) { const c = BANK_CASH[k], h = w * 0.54; szR(-w / 2, -h / 2, w, h, shade(c.color, 0.25)); szR(-w / 2 + 1.5, -h / 2 + 1.5, w - 3, h - 3, c.color); bizEl(0, 0, h * 0.36, h * 0.36, '#ffffff'); bizText(c.sign, 0, h * 0.2, Math.max(8, Math.round(h * 0.6)), w, shade(c.color, 0.35)); }
function drawBankCard(L, w, back) { const h = w * 0.62, c = BANK_CARD[L[0]] || '#c8ccd4'; szR(-w / 2, -h / 2, w, h, shade(c, 0.2)); szR(-w / 2 + 1, -h / 2 + 1, w - 2, h - 2, c); szR(-w * 0.4, -h * 0.12, w * 0.17, h * 0.24, '#ffe9a0'); for (let i = 0; i < 4; i++) szR(-w * 0.4 + i * w * 0.2, h * 0.24, w * 0.15, h * 0.09, back ? 'rgba(255,255,255,0.9)' : 'rgba(255,255,255,0.45)'); if (L[1]) bizEmoji(BANK_PIC[L[1]], w * 0.26, -h * 0.12, h * 0.44); }
function drawBankChart(L, x, y, w, h, up) { szR(x, y, w, h, '#ffffff'); szL('#8a94a0', 1.5, [x, y], [x, y + h], [x + w, y + h]); szL(up ? '#2f8f4a' : '#d6342b', Math.max(2, h * 0.05), ...L.map((v, i) => [x + (i + 0.4) * w / 7, y + h - v / 105 * h])); }
function drawBankShare(s) { szR(-s * 0.4, -s * 0.46, s * 0.8, s * 0.92, '#c8a24a'); szR(-s * 0.36, -s * 0.42, s * 0.72, s * 0.84, '#fff8e2'); szL('#2f8f4a', s * 0.06, [-s * 0.24, s * 0.04], [-s * 0.08, -s * 0.12], [s * 0.06, -s * 0.02], [s * 0.24, -s * 0.26]); szL('#b8a888', s * 0.03, [-s * 0.24, s * 0.16], [s * 0.1, s * 0.16]); bizEl(s * 0.18, s * 0.26, s * 0.09, s * 0.09, '#d6342b'); }
function drawBankThing(k) {                              // a gombok 40 × 40-es képe (a drawPiacThing hívja)
  if (hasOwn(BANK_CARD, k)) drawBankCard([k], 34); else if (hasOwn(BANK_PIC, k)) bizEmoji(BANK_PIC[k], 0, 0, 30); else if (hasOwn(BANK_CASH, k)) drawBankNote(k, 36);
  else switch (k) {
    case 'P_FT400': case 'P_FT300': { const n = k === 'P_FT400' ? 4 : 3; for (let i = 0; i < n; i++) drawCoin(100, n === 4 ? (i % 2 ? 9 : -9) : [0, -9, 9][i], n === 4 ? (i < 2 ? -9 : 9) : i ? 8 : -8, 9); break; }
    case 'P_NYOMTAT': szR(-16, -4, 32, 15, '#6a7686'); szR(-10, -15, 20, 12, '#ffffff'); szR(-16, -4, 32, 4, '#8a96a6'); bizEl(11, 3, 1.8, 1.8, '#7fe08a'); szR(-9, 6, 18, 11, '#f07fb0'); szR(-6, 9, 5, 3, '#ffe9a0'); break;
    case 'P_SZEF': szR(-16, -16, 32, 30, '#5a6878'); szR(-13.5, -13.5, 27, 25, '#8a9aac'); for (const d of [-11, 7]) szR(d, 14, 5, 3, '#3a4450'); bizEl(0, -1, 7.5, 7.5, '#d5dde6'); for (let i = 0; i < 3; i++) { const a = i * 1.047; szL('#3a4450', 2, [Math.cos(a) * 7, -1 + Math.sin(a) * 7], [-Math.cos(a) * 7, -1 - Math.sin(a) * 7]); } break;
    case 'P_IGAZOL': szR(-17, -11, 34, 23, '#5fa8b8'); szR(-16, -10, 32, 21, '#e6f4f2'); bizEl(-8, -2, 4, 4.4, '#e0b080'); szP('#e07bb0', [-14, 8], [-8, 2], [-2, 8]); for (const y of [-4, 1, 6]) szL('#7a96a0', 1.6, [2, y], [y > 4 ? 8 : 13, y]); break;
    case 'P_ALAIR': szR(-14, -16, 24, 31, '#ffffff'); for (const y of [-11, -7, -3]) szL('#b8c0ca', 1.4, [-10, y], [6, y]); szL('#2f5fc0', 1.8, [-10, 9], [-6, 4], [-4, 10], [0, 5], [4, 9]); szL('#2f5fc0', 4, [6, 6], [15, -6]); szP('#1c3a7a', [4.4, 5], [8, 8], [3.4, 9.6]); break;
    case 'P_PECSET': bizEl(0, -12, 6, 5.4, '#8a5a2c'); szR(-3, -10, 6, 12, '#a8703a'); szR(-12, 1, 24, 6, '#8a5a2c'); szR(-12, 7, 24, 2.4, '#d6342b'); bizEl(0, 14, 12, 2.4, 'rgba(214,52,43,0.45)'); break;
    case 'P_NOTT': szP('#2f8f4a', [0, -16], [14, 0], [6, 0], [6, 15], [-6, 15], [-6, 0], [-14, 0]); break;
    case 'P_CSOKKENT': szP('#d6342b', [0, 16], [14, 0], [6, 0], [6, -15], [-6, -15], [-6, 0], [-14, 0]); break;
    case 'P_RESZV': drawBankShare(36); break;
    case 'P_KARTYA': drawBankCard(['P_KKEK', 'P_KSZIV'], 34); break;
    case 'P_TARCA': szR(-16, -9, 32, 22, '#8a4a2c'); szR(-16, -9, 32, 6, '#a8603a'); szR(6, -1, 11, 8, '#6b3a20'); bizEl(10, 3, 2, 2, '#ffd23a'); drawCoin(50, -6, -11, 6); break;
  }
}
function drawBankTurist() {                              // a turista a ruhájáról ismerszik meg: szalmakalap, napszemüveg, virágos ing, fényképezőgép (a drawBizGuest koordinátáiban)
  for (const [x, y, c] of [[-5, -8, '#ffffff'], [4.6, -9, '#ffe08a'], [-3, -3, '#ffe08a'], [5.4, -4, '#ffffff']]) { for (let i = 0; i < 5; i++) bizEl(x + Math.cos(i * 1.257) * 1.1, y + Math.sin(i * 1.257) * 1.1, 0.8, 0.8, c); bizEl(x, y, 0.6, 0.6, '#d6342b'); }
  szL('#3a2c20', 0.7, [-5, -13.4], [0, -8], [5, -13.4]); szR(-3.6, -8.6, 7.2, 5, '#2a2e36'); szR(-1.4, -9.6, 2.8, 1.2, '#2a2e36'); bizEl(0, -6.1, 1.8, 1.8, '#8fb8d8'); bizEl(0, -6.1, 0.9, 0.9, '#1c2230');
  for (const d of [-1, 1]) bizEl(d * 2.9, -20.6, 2.2, 1.7, '#241f2c'); szL('#241f2c', 0.6, [-6.6, -21], [6.6, -21]); bizEl(0, -25, 11.4, 2.4, '#d9b45a'); bizEl(0, -25.4, 11, 2, '#f0d488'); szP('#f0d488', [-6, -25.4], [-5, -31], [5, -31], [6, -25.4]); szR(-5.9, -27.2, 11.8, 1.8, '#d6342b');
}
function drawBankProduct(s, x, y, u) {                   // ami a pulton látszik (alja: y)
  const o = s.o, got = s.got, has = (k) => got.includes(k), at = (dx, dy, f) => { ctx.save(); ctx.translate(x + dx * u, y - dy * u); f(); ctx.restore(); }, thing = (k, dx, dy, z) => drawPiacThing(k, x + dx * u, y - dy * u, z * u);
  if (o.bank === 'kartya') { if (!got.length) thing('P_NYOMTAT', 0, 34, 66); else at(0, 36, () => drawBankCard(got, 82 * u, has('P_NYOMTAT'))); return; }
  if (o.bank === 'valtas') { const n = got.filter((k) => BANK_FT.includes(k)).length; for (let i = 0; i < o.n0; i++) { const dx = (i - (o.n0 - 1) / 2) * 33; at(dx, 66, () => drawBankNote(o.cash, 29 * u)); if (i < n) thing(BANK_CASH[o.cash].ft, dx, 22, 32); else bizText('?', x + dx * u, y - 12 * u, Math.round(24 * u), 60, '#a08a6a'); } return; }
  if (o.bank === 'betet') { if (has('P_SZEF')) { thing('P_SZEF', 0, 40, 84); return; } const per = 5; for (let i = 0; i < o.coins; i++) { const row = Math.floor(i / per), m = Math.min(per, o.coins - row * per); drawCoin(10, x + (i % per - (m - 1) / 2) * 20 * u, y - (12 + (Math.ceil(o.coins / per) - 1 - row) * 21) * u, 9.4 * u); } return; }
  if (o.bank === 'szamla') { szR(x - 32 * u, y - 86 * u, 64 * u, 84 * u, '#c8ccd4'); szR(x - 30.5 * u, y - 84.5 * u, 61 * u, 81 * u, '#ffffff'); bizText('SZÁMLA', x, y - 70 * u, Math.round(11 * u), 54 * u, '#3a4a5a'); for (const q of [58, 50]) szL('#b8c0ca', 1.6 * u, [x - 22 * u, y - q * u], [x + 22 * u, y - q * u]); if (has('P_IGAZOL')) thing('P_IGAZOL', -10, 36, 28); if (has('P_ALAIR')) szL('#2f5fc0', 2.2 * u, ...[[-24, 14], [-18, 22], [-14, 12], [-8, 20], [-2, 14], [2, 18]].map(([a, b]) => [x + a * u, y - b * u])); if (has('P_PECSET')) at(16, 18, () => { ctx.rotate(-0.25); ctx.strokeStyle = '#d6342b'; ctx.lineWidth = 2 * u; ctx.beginPath(); ctx.arc(0, 0, 10 * u, 0, Math.PI * 2); ctx.stroke(); szStar(0, 0, 6 * u, '#d6342b'); }); return; }
  if (o.bank === 'reszveny') { if (has('P_RESZV')) at(0, 44, () => drawBankShare(84 * u)); else drawBankChart(o.line, x - 44 * u, y - 76 * u, 88 * u, 70 * u, o.up); return; }
  if (!got.length) bizEmoji('💡', x, y - 34 * u, 50 * u); else got.forEach((k, i) => thing(k, (i - (got.length - 1) / 2) * 48, 34, 44));
}
function drawBankWish(s, B, f, dark) {                   // a buborék: nagy kép és egy-két rövid sor
  const o = s.o, x = B.x + B.w / 2, ask = o.asks ? BANK_ASK[o.asks[Math.min(s.got.length, 1)]] : null, cash = o.cash && BANK_CASH[o.cash];
  const L = { kartya: ['BANKKÁRTYÁT KÉREK!'], valtas: cash && [`${o.n0} ${cash.say}`, `1 ${cash.say} = ${cash.ft.slice(4)} Ft`], betet: ['TEDD EL A PÉNZEMET!'], szamla: ['SZÁMLÁT NYITNÉK!'], reszveny: ['RÉSZVÉNYT VENNÉK!'], tanacs: ask && [ask[1], ask[2]] }[o.bank];
  const big = Math.max(13, Math.min(22, B.h * 0.13)), ph = B.h - L.length * (big + 4) - 16, cy = B.y + 6 + ph / 2, z = Math.min(ph, B.w * 0.6); ctx.save(); ctx.translate(x, cy);
  if (o.bank === 'kartya') drawBankCard(o.card, Math.min(ph * 1.4, B.w * 0.7), true); else if (cash) for (let i = 0; i < o.n0; i++) { ctx.save(); ctx.translate((i - (o.n0 - 1) / 2) * B.w * 0.29, 0); drawBankNote(o.cash, Math.min(B.w * 0.27, ph * 1.5)); ctx.restore(); }
  else if (o.bank === 'reszveny') drawBankShare(z * 0.95); else bizEmoji({ betet: '🪙', szamla: '📄', tanacs: '🤔' }[o.bank], 0, 0, z * 0.7);
  ctx.restore(); L.forEach((t, i) => bizText(t, x, B.y + B.h - 9 - (L.length - 1 - i) * (big + 4), big, B.w - 14, dark));
}
