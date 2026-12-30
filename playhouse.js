'use strict';
// Kliens-modul (a game.js ELŐTT töltődik, közös globális tér): betöltéskor csak definiál; a game.js és a shops.js neveit csak a függvények használják, futás közben.
// ===== Játszóház (ADR-0061): a BOLTSOR üzlete – vigyázol a babákra és a kiscsoportosokra, amíg a szülők visszajönnek =====
// Más, mint a többi bolt: nem rendelés van, hanem egy futó „délután” (playRoom), ezért a shops.js belépési pontjai (bizOpts, bizPick, bizTick, bizTap, drawBizScene …)
// a 'jatszohaz'-nál ide ágaznak. phase: 'erkezik' (a szülők hozzák a gyerekeket) → PLAY_MIN gyerektől 'jatszik' (a terem) → 'szulok' (hazaviszik őket, fizetnek).
// Aki bajban van vagy sír, piros körben áll (need), és vár: nincs idő, nincs büntetés, baja senkinek nem lehet. Csak futásidejű: kilépéskor megáll, visszatérve folytatódik.
// Új kérés: PLAY_NEED + BIZ_THING + drawPlayKid. A koordináták: 0..100 × 0..100 a padlón (playAt → képernyő).
const PLAY_MIN = 3, PLAY_T = 60, PLAY_REACH = 9, PLAY_HAPPY_T = 1.3, PLAY_LEAVE_T = 1.8;
const PLAY_NEED = Object.freeze({
  ETEL: { say: 'ÉHES VAGYOK!', give: 'ETEL', busy: 4 }, ITAL: { say: 'SZOMJAS VAGYOK!', give: 'ITAL', busy: 4 }, ALVAS: { say: 'ÁLMOS VAGYOK!', give: 'ALVAS', busy: 9 },
  KACSA: { say: 'HOL A GUMIKACSÁM?', give: 'KACSA', busy: 2 }, CUMI: { say: 'HOL A CUMIM?', give: 'CUMI', busy: 2 },
  TORONY: { say: 'FÉLEK ITT FENT!', give: 'SEGIT', busy: 1, at: [83, 12], danger: true }, ALAGUT: { say: 'BESZORULTAM!', give: 'SEGIT', busy: 1, at: [17, 14], danger: true },
});
const PLAY_NEEDS = Object.keys(PLAY_NEED), PLAY_GIVE = ['ETEL', 'ITAL', 'ALVAS', 'KACSA', 'CUMI', 'SEGIT'], PLAY_BEDS = [[38, 6], [52, 6], [66, 6]], PLAY_DOOR = [5, 62];
let playRoom = null;                                     // { phase, seed, t (a játék ideje), kids, me: { x, y, go }, open (akinél épp segítünk), happy, leaveT, want (hány gyerek jön) }

// ---- az állapot (nem rajzol) ----
const playRnd = (P, k) => rand01(P.seed + 1, k, 615);
function playNew() { const n = bizOwn.jatszohaz || 0; return { phase: 'erkezik', seed: n, t: 0, kids: [], me: { x: 50, y: 60, go: null }, open: -1, happy: null, leaveT: 0, paid: 0, want: PLAY_MIN + Math.min(2, bizLevel(n)) }; }
function playKid(P, i) {                                 // az i. gyerek: baba (mászik) vagy kiscsoportos (jár); a kérései sorban jönnek, hogy ne ismétlődjenek
  const r = (k) => playRnd(P, 100 * (i + 1) + k), needs = PLAY_NEEDS.map((k, j) => [r(10 + j), k]).sort((a, b) => a[0] - b[0]).map((q) => q[1]);
  return { i, small: (P.seed + i) % 3 !== 2, who: (P.seed * 3 + i * 5) % BIZ_CLOTHES.length, tone: (P.seed + i) % 3, x: PLAY_DOOR[0] + 8, y: PLAY_DOOR[1], to: [25 + r(1) * 55, 40 + r(2) * 40], rest: 0, needs, k: 0, step: 0, next: 4 + i * 5 + r(3) * 3, plan: '', need: '', busy: 0, act: '', toy: '', helped: 0, opts: null };
}
function playAdd(P) { P.kids.push(playKid(P, P.kids.length)); }
const playRed = (P) => P.kids.filter((b) => b.need || b.plan).length;
function playSay(txt, t) { if (playRoom) playRoom.say = { txt, until: time + t }; }   // üzenet a terem alján
function playOpts() {                                   // a gombok: érkezéskor BEHOZOM, a gyereknél négy tárgy, a teremben nincs
  const P = playRoom; if (!P || P.happy) return []; if (P.phase === 'erkezik') return ['BEHOZOM']; const b = P.kids[P.open]; return b && b.need ? b.opts : [];
}
const playFree = (s) => !!s && s.id === 'jatszohaz' && !playOpts().length;   // most nincs gomb: a teremben járunk (vagy örülünk egy pillanatig)
const playInRoom = (s) => !!s && s.id === 'jatszohaz' && !!playRoom && playRoom.phase !== 'erkezik' && playRoom.open < 0;   // a termet látjuk (nem egy gyereket közelről)
function playStage() {                                   // a bizStage ága: a kérdés, a gombok és a jó gomb
  const P = playRoom, opts = playOpts(), b = P && P.kids[P.open]; return { ask: !P || P.phase === 'erkezik' ? 'JÖN EGY ÚJ GYEREK!' : P.happy ? 'NAGYON ÜGYES VAGY!' : 'MI SEGÍT NEKI?', opts, ok: opts[0] === 'BEHOZOM' ? opts : b && b.need ? [PLAY_NEED[b.need].give] : [] };
}
function playNeed(P, b) {                                // a baba szól: piros körbe kerül, és kitaláljuk a négy gombját
  b.need = b.plan; b.plan = ''; b.cry = SOUND_CRY_T; b.cryN = 0; soundNeed(b); const ok = PLAY_NEED[b.need].give, r = (k) => playRnd(P, 1000 * (b.i + 1) + b.k * 20 + k);
  const rest = PLAY_GIVE.filter((q) => q !== ok).map((q, j) => [r(j), q]).sort((a, c) => a[0] - c[0]).slice(0, 3).map((q) => q[1]); rest.splice(Math.floor(r(9) * 4), 0, ok); b.opts = rest;
}
function playPick(k) {                                   // egy gomb; igaz, ha jó volt
  const s = player.shop, P = playRoom; if (!P || bizSoon(s)) return false;
  if (P.phase === 'erkezik') { if (k !== 'BEHOZOM') return false; playAdd(P); s.okT = s.t0 = time; s.sel = 0; if (P.kids.length >= PLAY_MIN) { P.phase = 'jatszik'; playSay('VIGYÁZZ RÁJUK! AKI PIROS KÖRBEN VAN, ANNAK SEGÍTS!', 5); } return true; }
  const b = P.kids[P.open]; if (!b || !b.need || P.happy) return false; const q = PLAY_NEED[b.need]; if (k !== q.give) { s.badT = time; return false; }
  P.happy = { i: b.i, k, t: 0 }; b.need = ''; b.act = k; b.busy = q.busy; b.helped++; b.k++; b.next = 12 + playRnd(P, 50 * (b.i + 1) + b.k) * 8; b.opts = null; if (k === 'KACSA' || k === 'CUMI') b.toy = k;
  if (k === 'ALVAS') [b.x, b.y] = PLAY_BEDS.find((q) => !P.kids.some((c) => c !== b && c.act === 'ALVAS' && c.x === q[0])) || PLAY_BEDS[0];   // az első szabad kiságyba fekszik; onnan ébred
  s.okT = time; s.badT = -Infinity; s.sel = 0; return true;
}
function playGo(P, i) {                                  // a gondozó odaért a gyerekhez: ha baj van, segítünk, különben csak megsimogatjuk
  const b = P.kids[i], s = player.shop; P.me.go = null; if (!b) return; if (b.need) { P.open = i; s.sel = 0; s.badT = -Infinity; s.okT = time; s.actW = wallNow(); } else { b.joy = 1.5; soundPlay('kacag', 0, 1.1); }
}
function playTick() {                                    // képkockánként, a játszóházban állva
  const s = player.shop, P = playRoom; if (!s || s.id !== 'jatszohaz' || !P) return; const dt = Math.max(0, Math.min(0.1, time - (s.pt == null ? time : s.pt))); s.pt = time;
  if (P.happy) { P.happy.t += dt; if (P.happy.t >= PLAY_HAPPY_T) { P.happy = null; P.open = -1; s.sel = 0; } }
  if (P.phase !== 'erkezik') {
    const m = P.me; let dx = 0, dy = 0;
    if (P.open < 0) { dx = (keys.ArrowRight ? 1 : 0) - (keys.ArrowLeft ? 1 : 0); dy = (keys.ArrowDown ? 1 : 0) - (keys.ArrowUp ? 1 : 0); if (dx || dy) m.go = null; }
    if (m.go && P.open < 0) { const g = m.go.kid != null ? P.kids[m.go.kid] : m.go, near = m.go.kid != null ? PLAY_REACH - 2 : 1; if (!g) m.go = null; else { const d = Math.hypot(g.x - m.x, g.y - m.y); if (d <= near) { if (m.go.kid != null) playGo(P, m.go.kid); else m.go = null; } else { dx = (g.x - m.x) / d; dy = (g.y - m.y) / d; } } }
    const q = Math.hypot(dx, dy), v = 42 * dt; m.walk = q > 0; if (q) { m.x = Math.max(2, Math.min(98, m.x + dx / q * v)); m.y = Math.max(4, Math.min(98, m.y + dy / q * v)); }
  }
  if (P.phase === 'jatszik') {
    P.t += dt; if (P.kids.length < P.want && P.t > 9 * (P.kids.length - PLAY_MIN + 1)) { playAdd(P); playSay('ÚJ GYEREK JÖTT JÁTSZANI!', 2.5); }
    for (const b of P.kids) {
      if (b.joy) b.joy = Math.max(0, b.joy - dt); if (b.need) { b.cry -= dt; if (b.cry <= 0 && b.cryN < SOUND_CRY_N) { b.cryN++; b.cry = SOUND_CRY_T; soundNeed(b); } continue; } if (b.busy > 0) { b.busy -= dt; if (b.busy <= 0) b.act = ''; continue; }
      b.next -= dt; if (!b.plan && b.next <= 0 && (P.t < PLAY_T || !b.helped) && playRed(P) < (P.want > 3 ? 2 : 1)) { b.plan = b.needs[b.k % b.needs.length]; const at = PLAY_NEED[b.plan].at; if (at) b.to = at; }
      if (b.plan && PLAY_NEED[b.plan].at && P.kids.some((c) => c !== b && (c.need === b.plan || (c.plan === b.plan && c.i < b.i)))) { b.plan = ''; b.k++; b.next = 1; b.to = [30 + playRnd(P, 70 + b.i) * 40, 60]; continue; }   // a hely foglalt: mást kér
      const at = b.plan && PLAY_NEED[b.plan].at; if (b.plan && !at) { playNeed(P, b); continue; }
      if (b.rest > 0) { b.rest -= dt; if (!b.plan) continue; }
      const d = Math.hypot(b.to[0] - b.x, b.to[1] - b.y), v = (b.small ? 9 : 14) * dt; if (d > v) { b.x += (b.to[0] - b.x) / d * v; b.y += (b.to[1] - b.y) / d * v; b.dir = Math.sign(b.to[0] - b.x) || 1; continue; }
      b.x = b.to[0]; b.y = b.to[1]; if (at) { playNeed(P, b); continue; } b.step++; const r = (k) => playRnd(P, 5000 * (b.i + 1) + b.step * 3 + k); b.rest = 1.5 + r(0) * 3; b.to = [12 + r(1) * 76, 34 + r(2) * 46];
    }
    if (P.t >= PLAY_T && P.kids.length >= P.want && P.open < 0 && P.kids.every((b) => b.helped && !b.need && !b.plan && !(b.busy > 0))) { P.phase = 'szulok'; P.leaveT = 0; }
  } else if (P.phase === 'szulok') {
    P.leaveT += dt; const b = P.kids[0]; if (b) { const d = Math.hypot(PLAY_DOOR[0] + 8 - b.x, PLAY_DOOR[1] - b.y), v = 60 * dt; if (d > v) { b.x += (PLAY_DOOR[0] + 8 - b.x) / d * v; b.y += (PLAY_DOOR[1] - b.y) / d * v; } else { b.x = PLAY_DOOR[0] + 8; b.y = PLAY_DOOR[1]; if (P.leaveT >= PLAY_LEAVE_T) { P.kids.shift(); P.leaveT = 0; playPay(P); } } }
    else if (P.leaveT > 2.2) { playRoom = playNew(); Object.assign(s, { t0: time, sel: 0 }); }
  }
}
function playPay(P) {                                    // egy szülő fizet: gyerekenként bizPay (alapból 100 Ft) és egy szív
  const s = player.shop, a = bizLevel(bizOwn.jatszohaz), pay = bizPay('jatszohaz'); player.money = Math.min(MONEY_MAX, player.money + pay); bizOwn.jatszohaz = Math.min(BIZ_MAX, bizOwn.jatszohaz + 1); P.paid += pay; soundPlay('penz'); soundPlay('orul', 0.7); P.deco = bizLevel(bizOwn.jatszohaz) > a; s.sel = 0; saveEconomy();
}
function playUse() {                                     // E a teremben: a közeli gyereknél segít, különben elindul a legközelebbi piros körhöz
  const P = playRoom; if (!P || P.phase !== 'jatszik' || P.open >= 0) return; const m = P.me, by = (L) => L.map((b) => [Math.hypot(b.x - m.x, b.y - m.y), b.i]).sort((a, b) => a[0] - b[0])[0], red = by(P.kids.filter((b) => b.need)), any = by(P.kids);
  if (red) { if (red[0] <= PLAY_REACH) playGo(P, red[1]); else m.go = { kid: red[1] }; } else if (any && any[0] <= PLAY_REACH) playGo(P, any[1]);
}
function playTouch(sx, sy) {                             // koppintás a teremben: a gyerekhez vagy a padló pontjához megy
  const P = playRoom; if (!P || P.phase !== 'jatszik' || P.open >= 0) return; let best = null;
  for (const b of P.kids) { const [x, y, u] = playKidAt(b), r = b.need ? 42 : 32, d = Math.min(Math.hypot(sx - x, sy - (y - 28 * u)) - Math.max(26, r * u), b.need ? Math.hypot(sx - x - 24 * u, sy - (y - 60 * u)) - Math.max(18, 13 * u) : 1); if (d < 0 && (!best || d - (b.need ? 999 : 0) < best[0])) best = [d - (b.need ? 999 : 0), b.i]; }   // a piros kör és a „!” is a gyerek; aki bajban van, elsőbbséget kap
  if (best) { P.me.go = { kid: best[1] }; return; } const V = playView(); P.me.go = { x: Math.max(2, Math.min(98, (sx - V.x) / V.w * 100)), y: Math.max(4, Math.min(98, (sy - V.y) / V.h * 100)) };
}
// hol látszik a gyerek a képernyőn: a rajz és a koppintás közös forrása (a toronyra mászott gyerek a kockák tetején, az alvó az ágyban van)
function playKidAt(b) { const [x, y, u] = playAt(b.x, b.y); return [x, y - (b.need === 'TORONY' ? H * 0.125 : b.act === 'ALVAS' ? H * 0.02 : 0), u]; }
function playView() { const r = bizRight(W), l = touchMode ? r - 112 : 0; return { x: l + 24, y: H * 0.36, w: W - l - (touchMode ? r : 10) - 44, h: H * 0.6 }; }
function playAt(x, y) { const V = playView(); return [V.x + V.w * x / 100, V.y + V.h * y / 100, H * 0.0024 * (0.85 + 0.3 * y / 100)]; }

// ---- rajz ----
function drawPlayThing(k, x, y, s) {                     // GUMIKACSA és CUMI: nincs mindenhol emoji hozzá
  ctx.save(); ctx.translate(x, y); ctx.scale(s / 40, s / 40);
  if (k === 'KACSA') { bizEl(0, 7, 16, 10, '#ffd23a'); bizEl(-8, -7, 9, 9, '#ffd23a'); bizEl(-18, -5, 5, 2.8, '#ff8a2e'); bizEl(-10, -9, 1.7, 2.2, '#2a2220'); bizEl(5, 5, 8, 5, '#f2b81e', -0.3); }
  else { bizEl(0, 2, 15, 8, '#6fc0ea'); bizEl(0, -6, 6, 8, '#f4c89a'); ctx.strokeStyle = '#ff7fb0'; ctx.lineWidth = 3.4; ctx.beginPath(); ctx.arc(0, 13, 7, 0, Math.PI * 2); ctx.stroke(); bizEl(0, 2, 5, 4, '#ff7fb0'); }
  ctx.restore();
}
function drawPlayKid(b, x, y, u, o = {}) {               // szemből, a talp (0,0), ~58 egység magas; o: { sad, happy, act, walk }
  const c = BIZ_CLOTHES[b.who], hair = BIZ_HAIR[(b.who + b.i) % BIZ_HAIR.length], sk = ['#f2cfa6', '#e0b080', '#a8744a'][b.tone], two = (f) => { f(-1); f(1); }, t = time + b.i, sleep = o.act === 'ALVAS', w = o.walk ? Math.sin(t * 9) : 0, hop = o.happy && !sleep ? -Math.abs(Math.sin(t * 7)) * 4 : 0;
  ctx.save(); ctx.translate(x, y); ctx.scale(u, u); bizEl(0, 0, 18, 4, 'rgba(0,0,0,0.16)'); ctx.translate(0, hop + Math.abs(w) * -1.5); ctx.rotate(w * 0.05);
  if (b.small) { two((d) => bizEl(d * 11, -4 + w * d, 7, 5, c, d * 0.3)); two((d) => bizEl(d * 16, -4 + w * d, 3.6, 3.6, sk)); bizEl(0, -13, 14, 13, c); bizEl(0, -11, 8, 7, bizTint(c, 0.45)); }   // baba: ül, rugdalózóban
  else { two((d) => { ctx.fillStyle = '#4a5f8a'; ctx.fillRect(d * 5 - 3.4, -13, 6.8, 12 + w * d); bizEl(d * 5, -1 + w * d, 5, 3, '#ffffff'); }); bizEl(0, -20, 11, 12, c); }
  const hy = b.small ? -37 : -43, up = o.sad || o.happy; two((d) => bizEl(d * 14, up ? -25 : -17, 3.4, 8, c, up ? d * 0.8 : d * -0.35)); two((d) => bizEl(d * (up ? 19 : 17), up ? -31 : -10, 3, 3, sk));
  two((d) => bizEl(d * 15.5, hy, 3.4, 4, sk)); bizEl(0, hy, 16, 15, sk);
  if (b.small) { ctx.strokeStyle = hair; ctx.lineWidth = 2.6; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(0, hy - 14); ctx.quadraticCurveTo(7, hy - 24, 1, hy - 21); ctx.stroke(); } else { ctx.fillStyle = hair; ctx.beginPath(); ctx.arc(0, hy - 2, 16.4, Math.PI, 0); ctx.quadraticCurveTo(4, hy - 11, -16.4, hy - 2); ctx.fill(); if (b.i % 2) two((d) => bizEl(d * 17, hy + 1, 5, 7, hair, d * -0.3)); }
  two((d) => { if (sleep || o.happy || o.sad || t % 3.6 < 0.12) { ctx.strokeStyle = '#2a2220'; ctx.lineWidth = 1.6; ctx.lineCap = 'round'; ctx.beginPath(); if (o.happy && !sleep) ctx.arc(d * 6, hy + 2, 3, Math.PI * 1.1, Math.PI * 1.9); else ctx.arc(d * 6, hy - 1, 3, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke(); } else { bizEl(d * 6, hy, 2.3, 3, '#2a2220'); bizEl(d * 6 + 0.8, hy - 1, 0.9, 0.9, '#fff'); } bizEl(d * 10, hy + 5, 3.2, 2, 'rgba(240,110,110,0.45)'); });
  if (o.sad) { const q = (t * 1.3) % 1; two((d) => bizEl(d * 7.5, hy + 4 + q * 10, 1.7, 2.6, '#5fb8f0')); bizEl(0, hy + 8.5, 4, 3 + Math.sin(t * 8) * 0.7, '#8a2f33'); } else if (b.toy !== 'CUMI' || o.act === 'ETEL' || o.act === 'ITAL') { ctx.strokeStyle = '#8a3a2a'; ctx.lineWidth = 1.5; ctx.lineCap = 'round'; ctx.beginPath(); ctx.arc(0, hy + 5, 3.6, 0.2, Math.PI - 0.2); ctx.stroke(); }
  if (b.toy === 'CUMI' && !o.sad && o.act !== 'ETEL' && o.act !== 'ITAL') { bizEl(0, hy + 8, 5, 3.4, '#6fc0ea'); bizEl(0, hy + 8, 2, 1.8, '#ff7fb0'); } if (b.toy === 'KACSA' && !o.sad) drawPlayThing('KACSA', 17, -8, 17);
  if (o.act === 'ETEL') bizEmoji('🍌', 14, hy + 11, 14); if (o.act === 'ITAL') bizEmoji('🍼', 12, hy + 10, 15); ctx.restore();
}
function drawPlayStuff(P) {                              // a terem: fal, ablak, szőnyeg, kockatorony, alagút, kiságy, ajtó
  const b = bizOf('jatszohaz'), fy = H * 0.34, V = playView(); ctx.fillStyle = bizTint(b.color, 0.72); ctx.fillRect(0, 0, W, fy); ctx.fillStyle = '#e8c894'; ctx.fillRect(0, fy, W, H - fy); ctx.fillStyle = '#d9b67e'; for (let y = fy + 26; y < H; y += 34) ctx.fillRect(0, y, W, 2);
  ['#ff7f7f', '#ffb84a', '#ffe15a', '#7fd88a', '#6fb8f0', '#b48af0'].forEach((c, i) => { ctx.strokeStyle = c; ctx.lineWidth = H * 0.013; ctx.beginPath(); ctx.arc(V.x + V.w * 0.36, fy, H * (0.19 - i * 0.013), Math.PI, 0); ctx.stroke(); });   // szivárvány a falon
  ctx.fillStyle = '#ffffff'; ctx.fillRect(0, fy - 5, W, 6); const [rx, ry] = playAt(50, 62); bizEl(rx, ry, V.w * 0.36, V.h * 0.3, '#f7a8c4'); bizEl(rx, ry, V.w * 0.31, V.h * 0.25, '#ffe3ee'); for (const [i, c] of [[-2, '#8fd0f0'], [0, '#ffd86a'], [2, '#a6e0a0']]) bizEl(rx + i * V.w * 0.09, ry, V.h * 0.055, V.h * 0.045, c);
  const box = (x, y, s, c, l) => { ctx.fillStyle = c; ctx.fillRect(x - s / 2, y - s, s, s); ctx.strokeStyle = 'rgba(0,0,0,0.18)'; ctx.lineWidth = 2; ctx.strokeRect(x - s / 2, y - s, s, s); bizText(l, x, y - s * 0.25, Math.round(s * 0.62), s, '#fff'); };
  { const [x, y] = playAt(83, 12), s = H * 0.075; box(x - s * 0.55, y + s * 0.3, s, '#e0565a', 'A'); box(x + s * 0.55, y + s * 0.3, s, '#4a90d8', 'B'); box(x, y - s * 0.7, s, '#5fb85a', 'C'); }
  { const [x, y] = playAt(17, 14), r = H * 0.085; ctx.fillStyle = '#7a5fd0'; ctx.fillRect(x - r * 1.5, y - r, r * 3, r * 1.4); bizEl(x - r * 1.5, y - r * 0.3, r * 0.5, r * 0.72, '#7a5fd0'); bizEl(x + r * 1.5, y - r * 0.3, r * 0.5, r * 0.72, '#7a5fd0'); for (let i = -1; i <= 1; i++) { ctx.fillStyle = '#ffd86a'; ctx.fillRect(x + i * r - 4, y - r, 8, r * 1.4); } bizEl(x, y - r * 0.2, r * 0.62, r * 0.62, '#33265c'); }
  for (const q of PLAY_BEDS) { const [x, y] = playAt(...q), w = Math.min(H * 0.17, V.w * 0.125), h = H * 0.09; ctx.fillStyle = '#ffffff'; ctx.fillRect(x - w / 2, y - h, w, h); ctx.fillStyle = '#bfe0f5'; ctx.fillRect(x - w / 2 + 5, y - h + 5, w - 10, h - 10); ctx.fillStyle = '#c98a50'; for (const d of [-1, 1]) ctx.fillRect(x + d * w / 2 - 4, y - h * 1.35, 8, h * 1.5); }
  { const x = V.x - 14, y = playAt(0, PLAY_DOOR[1])[1], h = H * 0.42; ctx.fillStyle = '#8a5a34'; ctx.fillRect(x - 22, y - h, 48, h); ctx.fillStyle = '#c98a50'; ctx.fillRect(x - 17, y - h + 5, 38, h - 5); bizEl(x + 14, y - h * 0.45, 3, 3, '#ffd23a'); }
  for (const [x, y, e] of [[68, 88, '⚽'], [30, 92, '🧸'], [90, 60, '🚂']]) { const [a, c, u] = playAt(x, y); bizEmoji(e, a, c - 8 * u, 24 * u); }
}
function drawPlayParent(i, x, y, k, happy) { ctx.save(); ctx.translate(x, y); ctx.scale(k, k); drawBizGuest({ who: (i * 3 + 1) % BIZ_CLOTHES.length, n: i, hat: false }, happy); ctx.restore(); }
function drawPlayRoom(s, P) {                            // a terem felülről-szemből: gyerekek, gondozó, piros körök, folyamat
  drawPlayStuff(P); const L = [], pulse = 0.5 + 0.5 * Math.sin(time * 6), lv = bizLevel(bizOwn.jatszohaz || 0); if (lv >= 2) for (let i = 0; i < 16; i++) bizEl(W * (i + 0.5) / 16, 66 + Math.sin(i * 1.9) * 4, 4, 5, ['#ffd23a', '#ff7f6a', '#7fd8a0'][(i + Math.floor(time * 2)) % 3]); if (lv >= 3) bizEmoji('🏆', W * 0.9, H * 0.28, 34);
  for (const b of P.kids) L.push([b.y, () => {
    const bed = b.act === 'ALVAS', [x, y, u] = playKidAt(b);
    if (b.need) { bizEl(x, y, 30 * u, 12 * u, `rgba(230,30,40,${0.35 + pulse * 0.3})`); ctx.strokeStyle = '#e01e28'; ctx.lineWidth = 4; ctx.beginPath(); ctx.ellipse(x, y - 27 * u, (31 + pulse * 3) * u, (35 + pulse * 3) * u, 0, 0, Math.PI * 2); ctx.stroke(); }
    drawPlayKid(b, x, y, u, { sad: !!b.need, happy: b.joy > 0, act: b.act, walk: !b.need && !(b.busy > 0) && !(b.rest > 0) }); if (b.need) { bizEl(x + 24 * u, y - 60 * u, 11 * u, 11 * u, '#e01e28'); bizText('!', x + 24 * u, y - 54 * u, Math.round(17 * u), 40); } if (bed) bizText('Zzz', x + 26 * u, y - 48 * u - Math.sin(time * 2) * 3, Math.round(13 * u), 60, '#4a6fb0'); if (b.joy > 0) bizEmoji('❤️', x, y - 66 * u, 15 * u);
  }]);
  const m = P.me, [mx, my, mu] = playAt(m.x, m.y); L.push([m.y + 0.5, () => { ctx.save(); ctx.translate(mx, my + (m.walk ? -Math.abs(Math.sin(time * 9)) * 3 : 0)); ctx.scale(mu * 2.9, mu * 2.9); bizEl(0, 0, 8, 2, 'rgba(0,0,0,0.16)'); drawBizGuest({ who: 1, n: 1, hat: szepOn(szepLook('jatszohaz'), 'sapka') }, false); ctx.restore(); }]);
  if (P.phase === 'szulok' && P.kids.length) { const [x, y, u] = playAt(...PLAY_DOOR), n = P.seed + P.kids[0].i; L.push([PLAY_DOOR[1] - 1, () => drawPlayParent(n, x + 4 * u, y, u * 3.2, P.leaveT > 0.9)]); }
  L.sort((a, b) => a[0] - b[0]).forEach((q) => q[1]());
  const red = P.kids.filter((b) => b.need).length, msg = P.phase === 'szulok' ? (P.deco ? `+${bizPay('jatszohaz')} Ft  ÚJ DÍSZ A BOLTBAN!` : P.paid ? `+${bizPay('jatszohaz')} Ft  KÖSZÖNJÜK, HOGY VIGYÁZTÁL RÁ!` : 'MEGJÖTTEK A SZÜLŐK!') : P.say && time < P.say.until ? P.say.txt : red ? 'VALAKINEK SEGÍTSÉG KELL! MENJ ODA!' : 'JÁTSZANAK A GYEREKEK', V = playView(), w = Math.min(420, V.w), x = V.x + V.w / 2;
  ctx.fillStyle = P.phase === 'szulok' ? '#2f8f4a' : red ? '#d0303a' : 'rgba(20,16,12,0.82)'; ctx.fillRect(x - w / 2, H - 34, w, 28); bizText(msg, x, H - 14, 16, w - 14);
}
function drawPlayClose(s, P, V) {                        // közelről a gyerek, akinek segítünk: elmondja, mi a baj; vagy érkezéskor a szülő a babával
  const I = V.item, u = I.s / 66, B = bizWide(V), x = B.x + B.w / 2, dark = '#3a2c20', arrive = P.phase === 'erkezik', b = arrive ? playKid(P, P.kids.length) : P.kids[P.open], hp = P.happy; if (!b) return;
  if (arrive) { const come = Math.min(1, (time - s.t0) / 0.5); drawPlayParent(P.seed + b.i, V.cust.x - (1 - come) * W * 0.3, V.cy + H * 0.06, V.cust.k, false); }
  ctx.fillStyle = '#e8c894'; ctx.fillRect(0, V.cy, W, H - V.cy); ctx.fillStyle = '#d9b67e'; ctx.fillRect(0, V.cy, W, 6);
  if (arrive) { bizEl(I.x, I.y, I.s * 0.62, I.s * 0.13, '#f7a8c4'); P.kids.forEach((c, i) => drawPlayKid(c, I.x + (i - (P.kids.length - 1) / 2) * I.s * 0.55, I.y, u * 0.62, { happy: Math.floor(time / 2 + i) % 3 === 0 })); if (!P.kids.length) bizEmoji('🧸', I.x, I.y - I.s * 0.16, I.s * 0.3); bizText(`${P.kids.length} / ${PLAY_MIN}`, I.x, I.y - I.s * 0.78, 24, 100, dark); }
  else { bizEl(I.x, I.y, I.s * 0.5, I.s * 0.11, '#f7a8c4'); drawPlayKid(b, I.x, I.y, u, { sad: !hp, happy: !!hp, act: hp ? hp.k : '' }); if (hp) for (let i = 0; i < 5; i++) { const q = Math.min(1, hp.t / PLAY_HAPPY_T); ctx.globalAlpha = 1 - q; bizEmoji('❤️', I.x + (i - 2) * I.s * 0.2, I.y - I.s * (0.6 + q * 0.4), 22); ctx.globalAlpha = 1; } }
  if (arrive && time - s.t0 < 0.5) return; const big = Math.max(13, Math.min(24, B.h * 0.15)), ph = B.h - 2 * (big + 4) - 14, py = B.y + 6 + ph / 2;
  ctx.fillStyle = '#ffffff'; ctx.strokeStyle = arrive || hp ? '#4a3a2c' : '#d0303a'; ctx.lineWidth = arrive || hp ? 2.5 : 4; ctx.fillRect(B.x, B.y, B.w, B.h); ctx.strokeRect(B.x, B.y, B.w, B.h);
  if (arrive) { drawPlayKid(b, x, py + ph * 0.48, ph / 64, {}); bizText('VIGYÁZOL RÁ?', x, B.y + B.h - big - 14, big, B.w - 12, dark); bizText(`${bizPay('jatszohaz')} Ft-OT FIZETEK`, x, B.y + B.h - 9, big, B.w - 12, '#2f6b3a'); return; }
  if (hp) { bizEmoji('🥰', x, py, ph * 0.8); bizText('KÖSZÖNÖM!', x, B.y + B.h - 9, big, B.w - 12, dark); return; }
  const q = PLAY_NEED[b.need]; if (q.danger) bizEmoji('😱', x, py, ph * 0.8); else drawBizThing(q.give, x, py, ph * 0.95); bizText(q.say, x, B.y + B.h - 9, big, B.w - 12, dark); if (q.danger) bizText('SEGÍTS!', x, B.y + B.h - big - 14, big, B.w - 12, '#d0303a');
}
