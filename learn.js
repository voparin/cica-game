'use strict';
// Kliens-modul (a game.js ELŐTT töltődik, közös globális tér): betöltéskor csak definiál; a game.js neveit csak a függvények használják, futás közben.
// ===== Tanulás a boltokban (ADR-0066): a feladat maga a munka =====
// learn = { on, letters (a tanult betűk), max (meddig számol: 10 / 20 / 100), sk: { penztar | burgeres | cukraszda: [szint 0..2, jó sorozat, hibás] } }; mentés: cica.learn + buildProgress().learn.
// Három vevőből egy sima, egy gondolkodós rendelést ad (learnOrder → o.task), egy a pénztárnál fizet (cashNew → s.cash); egy vevőnél legfeljebb egy feladat van.
// Nincs idő, nincs büntetés: az első hiba után újra próbálhatja, a második után villog a jó gomb. Három hibátlan feladat: eggyel nehezebb; két hibás: eggyel könnyebb.
// Új feladat: LEARN_TASKS + learnOrder ág + learnStage ág (tiszta függvények, mint a bizOrder / bizStage) + rajz a drawLearnBubble / drawLearnProduct-ban.
const LEARN_KEY = 'cica.learn', LEARN_ABC = 'AÁBCDEÉFGHIÍJKLMNOÓÖŐPRSTUÚÜŰVZ', LEARN_LETTERS = 'AÁEIMORTU', LEARN_MAX = Object.freeze([10, 20, 100]);
const LEARN_SKILL = Object.freeze({ penztar: 'PÉNZTÁR', burgeres: 'BURGERES', cukraszda: 'CUKRÁSZDA' });
const LEARN_TASKS = Object.freeze({ burgeres: ['mem', 'nem', 'jo'], cukraszda: ['gyertya', 'nev', 'kinek'] });   // felváltva ezek jönnek
const LEARN_NAMES = Object.freeze(['MIRA', 'TOMI', 'EMMA', 'MARI', 'TIMI', 'IRMA', 'MIMI', 'MÁRTA', 'TEO', 'ANNA', 'LILI', 'KATA', 'PETI', 'SÁRI', 'ZITA', 'NÓRA', 'DÓRA', 'LUCA', 'BENI', 'JANI', 'OLI', 'ÉVA', 'VERA', 'ADÉL', 'PANNI', 'MILÁN', 'DÁVID', 'KATICA', 'ZALÁN']);
const LEARN_PICS = Object.freeze({ alma: '🍎', eper: '🍓', répa: '🥕', autó: '🚗', ló: '🐴', fa: '🌳', hal: '🐟', róka: '🦊', béka: '🐸', majom: '🐒', robot: '🤖', banán: '🍌', pizza: '🍕', zebra: '🦓', lámpa: '💡', sapka: '🧢', virág: '🌺', hold: '🌙' });   // iskolai szavak, ha már minden betűjüket tanulta
const learn = { on: true, letters: LEARN_LETTERS, max: 20, sk: {} };
const learnLv = (k) => (hasOwn(learn.sk, k) ? learn.sk[k][0] : 0);
const learnKnows = (w) => [...w.toUpperCase()].every((c) => learn.letters.includes(c));
const learnNames = () => LEARN_NAMES.filter(learnKnows);
const schoolPic = (w) => SCHOOL_PICS[w] || LEARN_PICS[w];
const schoolWords = (level) => [...SCHOOL_POOL[level], ...Object.keys(LEARN_PICS)].filter(learnKnows);
const schoolLetters = () => (learn.letters.length >= 3 ? learn.letters : LEARN_LETTERS).split('');
function cleanLearn(o) {                                 // tisztított betöltés: ismert betű, szám, szint; ami hibás, az alapérték
  const out = { on: true, letters: LEARN_LETTERS, max: 20, sk: {} }; if (!o || typeof o !== 'object' || Array.isArray(o)) return out;
  if (o.on === false) out.on = false; if (typeof o.letters === 'string') out.letters = [...LEARN_ABC].filter((c) => o.letters.includes(c)).join(''); if (LEARN_MAX.includes(o.max)) out.max = o.max;
  if (o.sk && typeof o.sk === 'object') for (const k of Object.keys(LEARN_SKILL)) { const v = hasOwn(o.sk, k) ? o.sk[k] : null; if (Array.isArray(v) && v.length === 3 && v.every((q) => Number.isInteger(q) && q >= 0 && q <= 2)) out.sk[k] = v.slice(); }
  return out;
}
const packLearn = () => ({ on: learn.on, letters: learn.letters, max: learn.max, sk: Object.fromEntries(Object.entries(learn.sk).map(([k, v]) => [k, v.slice()])) });
const applyLearn = (o) => { Object.assign(learn, cleanLearn(o)); };
function learnDone(k, err) {                             // egy feladat vége: err = hány hiba volt benne
  const v = hasOwn(learn.sk, k) ? learn.sk[k] : (learn.sk[k] = [0, 0, 0]);
  if (!err) { v[2] = 0; if (++v[1] >= 3) { v[1] = 0; v[0] = Math.min(2, v[0] + 1); } } else { v[1] = 0; if (++v[2] >= 2) { v[2] = 0; v[0] = Math.max(0, v[0] - 1); } }
}
const learnRnd = (n, s) => { let k = 0; const rnd = () => rand01(n + 1, s + k++, 613), mix = (L) => L.map((v) => [rnd(), v]).sort((a, b) => a[0] - b[0]).map((q) => q[1]); return { rnd, mix, int: (a, b) => a + Math.floor(rnd() * (b - a + 1)) }; };
function learnNums(R, ok, near, min, max) {              // három különböző szám: a jó és két közeli
  const L = near.map((d) => ok + d).filter((v) => v >= min && v <= max && v !== ok), two = R.mix([...new Set(L)]).slice(0, 2); return R.mix([ok, ...two]).map((v) => 'N' + v);
}

// ---- a gondolkodós rendelés (tiszta függvények) ----
function learnOrder(o) {                                 // minden harmadik vevő: a rendelés mellé feladat (o.task)
  const T = learn.on && LEARN_TASKS[o.id]; if (!T || o.n % 3 !== 1) return o;
  const turn = Math.floor(o.n / 3), lv = learnLv(o.id), R = learnRnd(o.n, o.id === 'burgeres' ? 100 : 200); let task = T[turn % T.length];
  if (o.id === 'burgeres') {
    const mids = (m) => R.mix(['HUS', ...R.mix(BIZ_BURGER.slice(1)).slice(0, m - 1)]), full = (L) => ['ALJA', ...L, 'TETO'];
    if (task === 'mem') return { ...o, task, stack: full(mids(2 + lv)) };
    if (task === 'nem') {                                // mindent kér, csak az áthúzottat nem; a 3. szinten az egyikből kettőt
      const L = R.mix(BIZ_BURGER.slice(1)), no = L.slice(0, lv === 1 ? 2 : 1), need = {}; for (const k of BIZ_BURGER) if (!no.includes(k)) need[k] = 1; if (lv > 1) need[L[2]] = 2;
      const { stack, ...rest } = o; return { ...rest, task, no, want: need };
    }
    const L = mids(lv > 1 ? 3 : 2), out = BIZ_BURGER.filter((k) => !L.includes(k)), alts = [];   // melyik burger egyezik a képpel?
    if (lv > 1) for (const p of R.mix([[0, 2, 1], [1, 0, 2], [2, 1, 0], [1, 2, 0], [2, 0, 1]])) alts.push(p.map((i) => L[i])); else for (const i of [0, 1]) for (const k of out) alts.push(L.map((v, j) => (j === i ? k : v)));
    const right = full(L), A = R.mix([right, ...(lv > 1 ? alts : R.mix(alts)).slice(0, lv ? 2 : 1).map(full)]); return { ...o, task, stack: right, alts: A, right: A.indexOf(right) };
  }
  const names = R.mix(learnNames()); if ((task === 'nev' && !names.length) || (task === 'kinek' && names.length < 3)) task = 'gyertya';   // kevés tanult betűnél számolós lesz
  if (task === 'gyertya') {
    const top = Math.min(learn.max, lv > 1 ? 20 : 10), all = lv > 1 && top > 10 ? R.int(11, top) : R.int(lv ? 7 : 4, lv ? top : 6), miss = R.int(lv ? 2 : 1, Math.min(lv > 1 ? 9 : 5, all - 1));
    return { ...o, task, all, has: all - miss, nums: learnNums(R, miss, [-2, -1, 1, 2], 1, 20) };
  }
  if (task === 'nev') {
    const long = names.filter((w) => w.length > 4), short = names.filter((w) => w.length <= 4), name = (lv > 1 && long.length ? long : short.length ? short : names)[0], own = [...new Set(name)];
    return { ...o, task, name, hide: lv > 0, keys: R.mix([...own, ...R.mix([...learn.letters].filter((c) => !own.includes(c))).slice(0, Math.max(1, 5 - own.length))]).map((c) => 'L' + c) };
  }
  const name = names[0], like = (w) => [...new Set(w)].filter((c) => name.includes(c)).length + (w[0] === name[0] ? 2 : 0) + (w.length === name.length ? 1 : 0), rest = names.slice(1).sort((a, b) => (lv ? like(b) - like(a) : like(a) - like(b))).slice(0, 2), alts = R.mix([name, ...rest]);
  return { ...o, task, name, alts, right: alts.indexOf(name) };
}
const LEARN_LOOK = ['JEGYZEM'];
function learnStage(o, got) {                            // mint a bizStage: { ask, opts, ok, end }
  const g = got.length, end = { ask: 'KÉSZ! ADD ODA!', opts: ['AD'], ok: ['AD'], end: true };
  if (o.task === 'mem') { if (!g) return { ask: 'NÉZD MEG JÓL, ÉS JEGYEZD MEG!', opts: LEARN_LOOK, ok: LEARN_LOOK }; return g - 1 < o.stack.length ? { ask: g > 1 ? 'MI JÖTT UTÁNA?' : 'MI VOLT LEGALUL?', opts: BIZ_STACK, ok: [o.stack[g - 1]] } : end; }
  if (o.task === 'nem') { if (!g) return { ask: 'ALULRÓL KEZDJÜK!', opts: BIZ_STACK, ok: ['ALJA'] }; const left = bizLeft(o.want, got); return left.length ? { ask: 'MINDENT KÉR, CSAK AZ ÁTHÚZOTTAT NEM!', opts: BIZ_STACK, ok: left } : got.includes('TETO') ? end : { ask: 'MEHET RÁ A TETEJE!', opts: BIZ_STACK, ok: ['TETO'] }; }
  if (o.task === 'jo') return g ? end : { ask: 'MELYIK BURGER ILYEN?', opts: o.alts.map((_, i) => 'B' + i), ok: ['B' + o.right] };
  if (o.task === 'kinek') return g ? end : { ask: `KERESD MEG ${o.name} TORTÁJÁT!`, opts: o.alts.map((_, i) => 'K' + i), ok: ['K' + o.right] };
  if (o.task === 'gyertya') return !g ? { ask: 'MILYEN KRÉM LEGYEN A TORTÁN?', opts: BIZ_CREAM, ok: BIZ_CREAM } : g === 1 ? { ask: `${o.all} GYERTYA KELL. MENNYI HIÁNYZIK?`, opts: o.nums, ok: ['N' + (o.all - o.has)] } : end;
  if (!g) return { ask: 'MILYEN KRÉM LEGYEN A TORTÁN?', opts: BIZ_CREAM, ok: BIZ_CREAM };   // nev
  if (o.hide && g === 1) return { ask: 'OLVASD EL, ÉS JEGYEZD MEG!', opts: LEARN_LOOK, ok: LEARN_LOOK };
  const i = g - (o.hide ? 2 : 1); return i < o.name.length ? { ask: 'ÍRD RÁ A NEVÉT!', opts: o.keys, ok: ['L' + o.name[i]] } : end;
}

// ---- a pénztár: a kész áru után a vevő érmékkel fizet (s.cash) ----
const CASH_MAX = 100, CASH_COINS = Object.freeze([5, 10, 20, 50]);
function cashNew(pay, n) {                               // null: ennél az árnál nincs feladat. szamol: mennyi ez?; elkér: rakd ki az árát; vissza: adj vissza
  if (learn.max <= 10 || !(pay >= 10 && pay <= CASH_MAX) || pay % 5) return null;
  const R = learnRnd(n, 300), given = pay < 50 ? 50 : 100, lv = learnLv('penztar'), kind = !lv ? 'szamol' : lv > 1 && pay < 100 && pay !== 50 ? 'vissza' : 'elker';
  if (kind !== 'szamol') return { kind, pay, given, sum: kind === 'vissza' ? given - pay : pay, got: [] };
  const unit = pay <= 50 && (pay === 10 || R.rnd() < 0.5) ? 5 : 10, coins = Array(Math.floor(pay / unit)).fill(unit); if (pay % unit) coins.push(5);   // egyforma érmék: ötösével vagy tízesével számolható
  return { kind, pay, sum: pay, coins, got: [], nums: learnNums(R, pay, unit === 5 ? [-10, -5, 5, 10] : [-20, -10, 10, 20], 5, 120) };
}
const cashSum = (c) => c.got.reduce((a, b) => a + b, 0);
function cashStage(c) {
  if (c.kind === 'szamol') return { ask: 'SZÁMOLD MEG! HÁNY FORINT EZ?', opts: c.nums, ok: ['N' + c.sum] };
  const left = c.sum - cashSum(c), ok = CASH_COINS.filter((v) => v <= left).map((v) => 'C' + v), opts = CASH_COINS.map((v) => 'C' + v);
  return { ask: c.kind === 'elker' ? `VEGYÉL EL ${c.sum} FORINTOT!` : `${c.given} FORINTOT ADOTT. ADJ VISSZA!`, opts, ok };
}
function cashStart(s, food) {                            // az átadás után: igaz, ha most a pénztár jön
  if (!learn.on || s.o.task || s.o.n % 3 !== 2) return false; const c = cashNew(bizSum(s, food), s.o.n); if (!c) return false;
  Object.assign(s, { cash: { ...c, food }, miss: 0, err: 0, sel: 0, okT: time, badT: -Infinity }); return true;
}
function cashPick(s, k) {                                // egy gomb a pénztárnál; igaz, ha jó volt
  const c = s.cash; if (!cashStage(c).ok.includes(k)) { learnMiss(s); return false; }
  s.okT = time; s.badT = -Infinity; s.miss = 0; c.got.push(c.kind === 'szamol' ? c.sum : +k.slice(1)); if (cashSum(c) === c.sum) bizServe(c.food); return true;
}
const learnOn = (s) => !!(s.cash || s.o.task);           // most feladat megy
function learnMiss(s) { s.badT = time; s.miss++; s.err++; }
const learnHint = (s) => !(learnOn(s) || bizNow(s).think) || s.miss >= 2;     // villoghat-e a jó gomb: feladatnál (és a könyvbe írt számolásnál, szónál) csak a második hiba után

// ---- rajz ----
function learnThing(k) {                                 // a feladatok gombjai: [ikon, SZÓ], mint a BIZ_THING; a többi gombnál null
  if (k === 'JEGYZEM') return ['👀', 'MEGJEGYEZTEM']; return /^([NC]\d+|B\d|K\d|L.)$/.test(k) ? ['', ''] : null;
}
const bizThing = (k) => (hasOwn(BIZ_THING, k) ? BIZ_THING[k] : piacThing(k) || konyvThing(k) || learnThing(k));
function learnSay(k, o) { return k[0] === 'B' ? `${+k.slice(1) + 1}. BURGER` : k[0] === 'K' ? `${o.alts[+k.slice(1)]} TORTÁJA` : k[0] === 'C' ? `${k.slice(1)} Ft` : k.slice(1); }   // a súgónak
function drawCoin(v, x, y, r) {                          // egy érme; 500-tól bankjegy, mint a táskában
  if (v >= 500) { const w = r * 2, h = r * 1.15; ctx.fillStyle = '#ffffff'; ctx.fillRect(x - w / 2, y - h / 2, w, h); ctx.fillStyle = NOTE_COLOR[v] || '#4f86b8'; ctx.fillRect(x - w / 2 + 2, y - h / 2 + 2, w - 4, h - 4); bizText(String(v), x, y + 5, 14, w - 6, '#ffffff'); return; }
  bizEl(x, y, r, r, '#a87a1e'); bizEl(x, y, r * 0.86, r * 0.86, v >= 100 ? '#f0d890' : v >= 50 ? '#d5dae2' : '#e6b64a'); bizText(String(v), x, y + r * 0.34, Math.max(11, Math.round(r * 0.95)), r * 1.75, '#4a3610');
}
function drawCoins(L, B) {                               // érmék sorokban, ötösével: könnyebb megszámolni
  if (!L.length) return; const per = 5, rows = Math.ceil(L.length / per), r = Math.min(B.w / per, B.h / rows, 56) * 0.46, w = r / 0.46;
  L.forEach((v, i) => { const row = Math.floor(i / per), n = Math.min(per, L.length - row * per); drawCoin(v, B.x + B.w / 2 + (i % per - (n - 1) / 2) * w, B.y + B.h / 2 + (row - (rows - 1) / 2) * w, r); });
}
function drawLearnCake(cream, x, y, u, { name = '', candles = 0, ghosts = 0 } = {}) {   // széles torta (alja: y): oldalán a név, tetején gyertyák tízes sorokban
  const c = { EPRES: '#ff9cc0', CSOKIS: '#7b4a2c', VANILIAS: '#fff3cf' }[cream] || '#d99a52', w = 44, h = 30; bizEl(x, y, 50 * u, 7 * u, '#ffffff');
  ctx.fillStyle = c; ctx.fillRect(x - w * u, y - h * u, 2 * w * u, (h - 3) * u); bizEl(x, y - 3 * u, w * u, 5 * u, c); bizEl(x, y - h * u, w * u, 7 * u, shade(c, cream === 'CSOKIS' ? 0.15 : -0.06));
  const all = candles + ghosts; for (let i = all - 1; i >= 0; i--) { const row = Math.floor(i / 10), n = Math.min(10, all - row * 10), cx = x + (i % 10 - (n - 1) / 2) * 8 * u, cy = y - (h + row * 22) * u; ctx.globalAlpha = i < candles ? 1 : 0.28; ctx.fillStyle = ['#e0567a', '#4a90e0', '#58b868'][i % 3]; ctx.fillRect(cx - 1.6 * u, cy - 13 * u, 3.2 * u, 13 * u); if (i < candles) bizEl(cx, cy - 16 * u, 1.8 * u, 3.2 * u, '#ffb52e'); } ctx.globalAlpha = 1;
  if (name) bizText(name, x, y - 10 * u, Math.round(20 * u), 80 * u, cream === 'CSOKIS' ? '#ffffff' : '#7a2448');
}
function drawLearnThing(k, x, y, s, o) {                 // egy gomb képe; igaz, ha ennek a modulnak a gombja
  if (!learnThing(k) || k === 'JEGYZEM') return false; const v = k.slice(1);
  if (k[0] === 'N' || k[0] === 'L') bizText(v, x, y + s * 0.42, Math.round(s * 0.85), s * 1.3, '#3a2c20'); else if (k[0] === 'C') drawCoin(+v, x, y, s * 0.46);
  else if (k[0] === 'B') { const L = o.alts[+v], u = Math.min(s * 1.2 / L.reduce((a, q) => a + BIZ_LAYER[q], 0), s / 62); drawBizBurger(L, x, y + s * 0.66, u); } else drawLearnCake(BIZ_CREAM[+v % 3], x, y + s * 0.6, s / 66, { name: o.alts[+v] });
  return true;
}
function drawLearnProduct(s, x, y, u) {                  // a készülő áru; igaz, ha feladat van
  const o = s.o, g = s.got; if (!o.task) return false;
  if (o.id === 'burgeres') { bizEl(x, y, 44 * u, 7 * u, '#ffffff'); if (o.task === 'jo' && !g.length) bizText('?', x, y - 22 * u, Math.round(40 * u), 200, '#b9a48c'); else drawBizBurger(o.task === 'jo' ? o.stack : g.filter((k) => hasOwn(BIZ_LAYER, k)), x, y - 2 * u, u); }
  else if (o.task === 'kinek') { if (g.length) drawLearnCake(BIZ_CREAM[o.right % 3], x, y, u, { name: o.name }); else { bizEl(x, y, 50 * u, 7 * u, '#ffffff'); bizText('?', x, y - 22 * u, Math.round(40 * u), 200, '#b9a48c'); } }
  else if (o.task === 'gyertya') drawLearnCake(g[0], x, y, u, { candles: g.length > 1 ? o.all : o.has });
  else drawLearnCake(g[0], x, y, u, { name: g.filter((k) => k[0] === 'L').map((k) => k.slice(1)).join('') });
  return true;
}
function drawLearnBubble(s, B, f, dark) {                // a vevő buborékja feladatnál; igaz, ha rajzolt
  const o = s.o, x = B.x + B.w / 2, foot = (t) => bizText(t, x, B.y + B.h - 7, f, B.w - 10, dark), box = { x: B.x + 6, y: B.y + 6, w: B.w - 12, h: B.h - f - 18 };
  if (!o.task) return false;
  const seen = o.task === 'mem' ? !s.got.length : !o.hide || s.got.length < 2, peek = seen || (s.miss >= 2 && time - s.badT < 1.8);   // a második hiba után egy pillanatra újra látszik
  if (o.id === 'burgeres' && o.task !== 'nem') {
    if (!peek) { bizEmoji('🤔', x, B.y + B.h * 0.42, Math.min(B.h, B.w) * 0.4); foot('EMLÉKSZEL?'); return true; }
    const u = Math.min((B.h - 16) / o.stack.reduce((a, k) => a + BIZ_LAYER[k], 0), B.w / 100); drawBizBurger(o.stack, x, B.y + B.h - 7, u); return true;
  }
  if (o.task === 'nem') {                                // két sor: amit kér, és amit nem (áthúzva)
    const K = [...Object.keys(o.want).map((k) => [k, o.want[k]]), ...o.no.map((k) => [k, 0])], w = box.w / 2, h = box.h / 2, z = Math.min(w, h) * 0.8;
    K.forEach(([k, n], i) => { const cx = box.x + w * (i % 2 + 0.5), cy = box.y + h * (Math.floor(i / 2) + 0.5); drawBizThing(k, cx, cy, z); if (n > 1) bizText(`×${n}`, cx + w * 0.36, cy + z * 0.4, Math.round(f * 1.2), 40, dark);
      if (!n) { ctx.strokeStyle = '#d6342b'; ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(cx - z * 0.5, cy - z * 0.5); ctx.lineTo(cx + z * 0.5, cy + z * 0.5); ctx.moveTo(cx + z * 0.5, cy - z * 0.5); ctx.lineTo(cx - z * 0.5, cy + z * 0.5); ctx.stroke(); }
      else if (s.got.filter((q) => q === k).length >= n) bizText('✔', cx - w * 0.38, cy + 6, 15, 30, '#1f8a3a'); });
    foot('AZ ÁTHÚZOTTAT NEM KÉREM!'); return true;
  }
  if (o.task === 'gyertya') { drawLearnCake(s.got[0] || o.wish, x, B.y + B.h - f - 16, Math.min(box.w / 104, box.h / 76), { candles: o.all }); foot(`${o.all} GYERTYÁT KÉREK!`); return true; }
  if (o.task === 'nev' && !peek) { bizEmoji('🤔', x, B.y + B.h * 0.42, Math.min(B.h, B.w) * 0.4); foot('EMLÉKSZEL A NEVEMRE?'); return true; }
  bizText(o.name, x, B.y + B.h * 0.52, Math.round(Math.min(46, B.h * 0.36)), B.w - 14, '#c0356a'); foot(o.task === 'nev' ? 'EZ A NEVEM!' : 'A TORTÁMÉRT JÖTTEM!'); return true;
}

// ---- a fizetés képe: szöveg nélkül látszik, mennyi az ára, mennyit adott a vevő, és mennyi jár vissza (ADR-0068) ----
const moneyList = (v) => moneyPieces(v).flatMap((p) => Array(p.n).fill(p.v));   // az összeg darabonként, a nagyoktól lefelé
function drawMoney(L, B, ghost = []) {                   // pénz egy dobozban, darabonként; ha úgy túl apró lenne a szám rajta, fajtánként összefogva (×3); ghost: halványan, ami még jár
  const n = L.length + ghost.length; if (!n) return; const fit = (k) => { let best = [1, 0]; for (let p = 1; p <= Math.min(5, k); p++) { const r = Math.min(B.w / p, B.h / Math.ceil(k / p), 60) * 0.46; if (r > best[1] + 0.01) best = [p, r]; } return best; };
  let A = [...L.map((v) => [v, 1, 1]), ...ghost.map((v) => [v, 1, 0.3])], [per, r] = fit(n);
  if (r < 13) { const G = new Map(); for (const [v, , a] of A) { const k = v + '/' + a; G.set(k, [v, (G.has(k) ? G.get(k)[1] : 0) + 1, a]); } A = [...G.values()]; [per, r] = fit(A.length); if (A.some((q) => q[1] > 1)) r = Math.max(12, r * 0.86); }
  const rows = Math.ceil(A.length / per), w = Math.min(B.w / per, r * 2.5), h = Math.min(B.h / rows, r * 2.3);
  A.forEach(([v, k, a], i) => { const row = Math.floor(i / per), m = Math.min(per, A.length - row * per), x = B.x + B.w / 2 + (i % per - (m - 1) / 2) * w, y = B.y + B.h / 2 + (row - (rows - 1) / 2) * h; ctx.globalAlpha = a; drawCoin(v, x, y, r); if (k > 1) { bizEl(x + r * 0.8, y - r * 0.6, 11, 9, '#c7563f'); bizText('×' + k, x + r * 0.8, y - r * 0.6 + 4, 12, 24, '#ffffff'); } ctx.globalAlpha = 1; });
}
function drawTag(x, y, w, h, txt) {                      // árcédula: lyukas, hegyes végű címke
  ctx.fillStyle = '#ffd84a'; ctx.strokeStyle = '#a87a1e'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(x, y + h / 2); ctx.lineTo(x + h * 0.45, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w, y + h); ctx.lineTo(x + h * 0.45, y + h); ctx.closePath(); ctx.fill(); ctx.stroke(); bizEl(x + h * 0.42, y + h / 2, h * 0.1, h * 0.1, '#7a5a1e');
  bizText(txt, x + w / 2 + h * 0.25, y + h * 0.72, Math.round(h * 0.66), w - h * 0.75, '#3a2c10');
}
// a pénztár táblája. szamol: a vevő pénze → ? ; elker: ár = amit elvettél ; vissza: amit adott − ár = amit visszaadsz
function cashCells(c) { return c.kind === 'szamol' ? [['ad', 2], ['→'], ['ar', 1]] : c.kind === 'elker' ? [['ar', 1], ['='], ['talca', 1.5]] : [['ad', 1], ['−'], ['ar', 1], ['='], ['talca', 1.25]]; }
function drawCash(s, B, bad) {
  const c = s.cash, L = cashCells(c), sum = cashSum(c), op = 26, all = L.reduce((a, q) => a + (q[1] || 0), 0), unit = (B.w - op * (L.length - 1) / 2 - 12) / all, big = Math.max(18, Math.min(30, B.h * 0.16)), dark = '#3a2c20'; let x = B.x + 6;
  ctx.fillStyle = '#fffaf0'; ctx.fillRect(B.x, B.y, B.w, B.h); ctx.strokeStyle = bad ? '#e08a3a' : '#4a3a2c'; ctx.lineWidth = bad ? 6 : 3; ctx.strokeRect(B.x, B.y, B.w, B.h);
  for (const [k, m] of L) {
    if (!m) { bizText(k, x + op / 2, B.y + B.h * 0.5 + 10, 30, op, '#c7563f'); x += op; continue; }
    const w = unit * m, C = { x: x + 3, y: B.y + 7, w: w - 6, h: B.h - 14 }, top = Math.min(46, C.h * 0.3), cx = C.x + C.w / 2, body = { x: C.x + 5, y: C.y + top + 4, w: C.w - 10, h: C.h - top - big - 16 }, num = (t, col) => bizText(t, cx, C.y + C.h - 8, big, C.w - 8, col); x += w;
    ctx.fillStyle = k === 'talca' ? '#dff3e2' : k === 'ad' ? '#e3eefb' : '#fff3cf'; ctx.fillRect(C.x, C.y, C.w, C.h);
    if (k === 'ad') { ctx.save(); ctx.translate(cx - top * 0.45, C.y + top * 0.98); ctx.scale(top / 32, top / 32); drawBizGuest(s.o, false); ctx.restore(); bizEmoji('👉', cx + top * 0.6, C.y + top * 0.6, top * 0.55); drawMoney(c.kind === 'szamol' ? c.coins : [c.given], body); if (c.kind === 'szamol') num('?', '#c7563f'); else num(`${c.given} Ft`, dark); }   // a vevő adja
    else if (k === 'ar') { const hide = c.kind === 'szamol'; bizEmoji(bizOf(s.id).icon, cx, C.y + top * 0.55, top * 0.8); if (hide) drawTag(C.x + 6, C.y + C.h * 0.45, C.w - 12, Math.min(48, C.h * 0.32), '? Ft'); else { drawMoney(moneyList(c.pay), { ...body, h: body.h - 6 }); drawTag(C.x + 4, C.y + C.h - big - 14, C.w - 8, big + 10, `${c.pay} Ft`); } }   // az áru ára; számolásnál épp ez a kérdés
    else {                                               // amit a játékos rak: elkérésnél a pénztárba, visszaadásnál a vevő kezébe
      bizEmoji(c.kind === 'vissza' ? '🤲' : '👛', cx, C.y + top * 0.55, top * 0.8); const left = c.sum - sum; drawMoney(c.got, body, c.kind === 'vissza' && s.miss >= 2 ? moneyList(left).filter((v) => v < 500) : []); num(left ? `${sum} Ft …` : `${sum} Ft`, left ? '#c7563f' : '#1f8a3a');
      if (!c.got.length && s.miss < 2) { ctx.strokeStyle = '#8fb59a'; ctx.lineWidth = 2.5; ctx.setLineDash && ctx.setLineDash([5, 5]); const r = Math.min(body.w, body.h) * 0.36; ctx.beginPath(); ctx.arc(cx, body.y + body.h / 2, Math.max(4, r), 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash && ctx.setLineDash([]); }
    }
  }
}
function drawPaid(s, B) {                                // az átadás után a gombok helyén: ennyit kaptál, pénzben és számmal
  ctx.fillStyle = '#eafbe9'; ctx.fillRect(B.x, B.y, B.w, B.h); ctx.strokeStyle = '#2f8f4a'; ctx.lineWidth = 4; ctx.strokeRect(B.x, B.y, B.w, B.h); bizEmoji('👛', B.x + 32, B.y + B.h / 2, 34);
  drawMoney(moneyList(s.pay), { x: B.x + 60, y: B.y + 6, w: B.w - 190, h: B.h - 12 }); bizText(`+${s.pay} Ft`, B.x + B.w - 66, B.y + B.h / 2 + 10, 28, 118, '#1f6a34');
}

// ---- a SZÜLŐI MENÜ TANULÁS lapja (U: a cheat.js építőelemei) ----
function setLearn(o) { Object.assign(learn, cleanLearn({ ...packLearn(), ...o })); saveEconomy(); }
function learnFill(U) {
  U.head(U.B, 'FELADATOK A BOLTSORON'); const a = U.row(U.B); U.btn(a, 'VAN', () => setLearn({ on: true }), () => learn.on); U.btn(a, 'NINCS', () => setLearn({ on: false }), () => !learn.on);
  U.head(U.B, 'MEDDIG SZÁMOL?'); const b = U.row(U.B); for (const m of LEARN_MAX) U.btn(b, `${m}-IG`, () => setLearn({ max: m }), () => learn.max === m);
  U.head(U.B, 'MELYIK BETŰKET ISMERI?'); const c = U.row(U.B); for (const k of LEARN_ABC) U.btn(c, k, () => setLearn({ letters: learn.letters.includes(k) ? learn.letters.replace(k, '') : learn.letters + k }), () => learn.letters.includes(k));
  U.text(U.add(U.B, 'div', 'margin-top:8px;'), 'Csak ezekből a betűkből álló szót és nevet kell olvasnia vagy leírnia, az iskolában is.');
  U.head(U.B, 'NEHÉZSÉG (1–3, magától is változik)');
  for (const k of Object.keys(LEARN_SKILL)) { const r = U.add(U.B, 'div', 'display:flex;align-items:center;gap:10px;margin-bottom:6px;'), set = (v) => setLearn({ sk: { ...learn.sk, [k]: [Math.max(0, Math.min(2, v - 1)), 0, 0] } }); U.add(r, 'div', 'width:120px;font:bold 15px sans-serif;', LEARN_SKILL[k]); U.num(r, { name: `${LEARN_SKILL[k]}: NEHÉZSÉG`, get: () => learnLv(k) + 1, set, step: (d) => set(learnLv(k) + 1 + d) }); }
  U.text(U.B, 'A pénztár 10 és 100 Ft között ad feladatot. Ha egy bolt ára ennél több, vagy csak 10-ig számol, a fizetés magától megy. A könyvesboltban a számoló és az iskolafüzet mindig feladat: ez a tartalmuk.');
}
