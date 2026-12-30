'use strict';
// Kliens-modul (a game.js ELŐTT töltődik, közös globális tér): betöltéskor csak definiál; a game.js és a shops.js neveit csak a függvények használják, futás közben.
// ===== Fodrászat (ADR-0061): a BOLTSOR üzlete – a vendég beül, elmondja, mit szeretne; te viszed a szerszámot a fején =====
// Egy szolgáltatás lépések sora (HAIR_SVC[].steps): szerszámot választasz (gomb), aztán végigviszed a pontokon (HAIR_SPOTS): ujjal, egérrel vagy a nyilakkal.
// A got sorban minden szerszám után egy 'KESZ' áll: páratlan hossznál épp dolgozunk (hairWork). player.shop.work = { hit: [melyik pont van kész], x, y (a szerszám), bits (hulló haj) }.
// Nincs idő, nincs büntetés, elrontani nem lehet. Új szolgáltatás: HAIR_SVC (+ HAIR_SPOTS, BIZ_THING, drawHairTool, ha új szerszám kell) + drawHairHead.
const HAIR_SVC = Object.freeze({
  MOSAS: { say: 'HAJMOSÁST KÉREK', steps: ['SAMPON', 'ZUHANY'], long: true }, VAGAS: { say: 'HAJVÁGÁST KÉREK', steps: ['OLLO'], long: true },
  COPF: { say: 'COPFOT KÉREK', steps: ['FESU', 'GUMI'], long: true }, SZAKALL: { say: 'SZAKÁLLVÁGÁST KÉREK', steps: ['BOROTVA'], long: false },
  KOPASZ: { say: 'KOPASZ FEJET KÉREK', steps: ['HAJNYIRO'], long: false }, SZEP: { say: 'SZÉP FRIZURÁT KÉREK', steps: ['FESU', 'SUTOVAS', 'VIRAG'], long: true },
});
const HAIR_KEYS = Object.keys(HAIR_SVC), HAIR_TOOLS = ['SAMPON', 'ZUHANY', 'OLLO', 'FESU', 'GUMI', 'BOROTVA', 'HAJNYIRO', 'SUTOVAS', 'VIRAG'], HAIR_CUT = ['OLLO', 'BOROTVA', 'HAJNYIRO'];
const HAIR_ASK = { SAMPON: 'KEND BE A HAJÁT SAMPONNAL!', ZUHANY: 'ÖBLÍTSD LE A HABOT!', OLLO: 'VÁGD LE A HAJA VÉGÉT!', FESU: 'FÉSÜLD KI A HAJÁT!', GUMI: 'KÖSD MEG A KÉT COPFOT!', BOROTVA: 'VÁGD LE A SZAKÁLLÁT!', HAJNYIRO: 'NYÍRD LE A HAJÁT!', SUTOVAS: 'CSINÁLJ FÜRTÖKET!', VIRAG: 'TEGYÉL VIRÁGOT A HAJÁBA!' };
// pontok a fejen (a (0, 0) a pult széle a vendég előtt, ~100 egység magas): fejtető, oldalt lelógó tincsek (soronként bal, jobb), szakáll
const HAIR_TOP = [[-21, -60], [-17, -71], [-7, -79], [7, -79], [17, -71], [21, -60], [0, -72]], HAIR_SIDE = [-46, -34, -22, -10].flatMap((y) => [[-25, y], [25, y]]), HAIR_ALL = [...HAIR_TOP, ...HAIR_SIDE];
const HAIR_BEARD = [[-16, -40], [16, -40], [-10, -32], [10, -32], [0, -29]];
const HAIR_SPOTS = Object.freeze({ SAMPON: HAIR_ALL, ZUHANY: HAIR_ALL, FESU: HAIR_ALL, OLLO: HAIR_SIDE.slice(2), GUMI: [[-25, -50], [25, -50]], BOROTVA: HAIR_BEARD, HAJNYIRO: HAIR_TOP, SUTOVAS: HAIR_SIDE, VIRAG: [[-15, -78], [0, -84], [15, -78]] });
const HAIR_REACH = 11, HAIR_SPEED = 75, HAIR_BIT_T = 0.9;       // a szerszám hatóköre (egység), sebessége a nyilakkal (egység/mp), a hulló haj ideje (mp)

// ---- a rendelés és a menete (tiszta függvények, a bizOrder / bizStage hívja) ----
function hairOrder(o, n, seed) {                         // hat vendégenként mind a hat szolgáltatás sorra kerül; öt szívtől a hosszú hajúak hajmosást is kérnek hozzá
  const shuf = (L, k) => L.map((q, i) => [rand01(n + 1, seed + k + i, 613), q]).sort((a, b) => a[0] - b[0]).map((q) => q[1]);
  const turn = Math.floor(n / 6), round = (q) => HAIR_KEYS.map((k, i) => [rand01(q + 1, seed + i, 614), k]).sort((a, b) => a[0] - b[0]).map((e) => e[1]), seq = round(turn);
  if (turn && round(turn - 1)[5] === seq[0]) [seq[0], seq[1]] = [seq[1], seq[0]];   // két egymás utáni vendég ne kérje ugyanazt
  const svc = seq[n % 6], wash = o.lv > 0 && svc !== 'MOSAS' && HAIR_SVC[svc].long;
  const steps = [...(wash ? HAIR_SVC.MOSAS.steps : []), ...HAIR_SVC[svc].steps];
  const near = (t, i, k) => shuf([t, ...shuf(HAIR_TOOLS.filter((q) => q !== t && !steps.slice(i + 1).includes(q) && !(HAIR_CUT.includes(t) && HAIR_CUT.includes(q))), k).slice(0, 3)], k + 20);   // ne legyen félrevezető: vágáshoz csak egyféle vágószerszám látszik, és ami később jön sorra, az sem
  return { ...o, svc, wash, steps, tools: steps.map((t, i) => near(t, i, 100 + i * 50)) };
}
function hairStage(o, got) {
  const i = Math.floor(got.length / 2), t = o.steps[i]; if (!t) return { ask: 'KÉSZ! MUTASD MEG A TÜKÖRBEN!', opts: ['TUKOR'], ok: ['TUKOR'], end: true };
  return got.length % 2 ? { ask: HAIR_ASK[t], opts: [], ok: ['KESZ'], tool: t } : { ask: i ? 'MI JÖN EZUTÁN?' : 'MELYIK SZERSZÁM KELL?', opts: o.tools[i], ok: [t] };
}

// ---- a szerszám vezetése ----
const hairWork = (s) => (s && (s.id === 'fodrasz' || s.id === 'rendelo' || s.id === 'fabrika') && s.doneT === -Infinity && bizStage(s.o, s.got).tool) || '';   // a kézben lévő szerszám ('' = most nem dolgozunk)
const hairSpots = (s, t) => (s.id === 'rendelo' ? clinicSpots(s.o, t, s.got) : s.id === 'fabrika' ? fabSpots(s.o, t, s.got) : HAIR_SPOTS[t]);   // a szerszám célpontjai (az orvosi rendelő is ezt a vezetést használja)
function hairStart(s, t) { s.work = { hit: hairSpots(s, t).map(() => false), x: 42, y: -92, bits: [], t: time, on: false, pid: null }; }
function hairTo(s, x, y, from, reach = HAIR_REACH) {                         // a szerszám az (x, y) pontra megy; amit az útja közben elér, kész (gyors húzásnál sem ugrik át semmit)
  const w = s.work, t = hairWork(s); if (!w || !t) return; x = Math.max(-52, Math.min(52, x)); y = Math.max(-100, Math.min(4, y));
  const x0 = from ? w.x : x, y0 = from ? w.y : y, dx = x - x0, dy = y - y0, q = dx * dx + dy * dy; w.x = x; w.y = y;
  hairSpots(s, t).forEach(([a, b], i) => { if (w.hit[i]) return; const v = q ? Math.max(0, Math.min(1, ((a - x0) * dx + (b - y0) * dy) / q)) : 0; if (Math.hypot(a - x0 - dx * v, b - y0 - dy * v) > reach) return; w.hit[i] = true; w.okT = time; w.doneAt = wallNow(); soundTool(s, t); if (HAIR_CUT.includes(t)) w.bits.push({ x: a, y: b, t: time }); });
}
function hairPointer(sx, sy, start) {                    // ujj / egér a képernyőn → a fej egységeiben; start: most ért oda (nincs húzás az előző helyről)
  const s = player.shop; if (mapOpen || !hairWork(s) || !s.work) return; const I = bizView(W, H, 0).item, u = I.s / 104; hairTo(s, (sx - I.x) / u, (sy - I.y) / u, !start && s.work.on, touchMode ? Math.max(HAIR_REACH, 20 / u) : HAIR_REACH); s.work.on = true;   // ujjal, kis telefonon nagyobb a hatókör
}
function hairTick() {                                    // képkockánként: a nyilak viszik a szerszámot; ha minden pont kész, jön a következő lépés
  const s = player.shop; if (!hairWork(s) || !s.work) return; const w = s.work, dt = Math.max(0, Math.min(0.05, time - w.t)); w.t = time;
  const dx = (keys.ArrowRight ? 1 : 0) - (keys.ArrowLeft ? 1 : 0), dy = (keys.ArrowDown ? 1 : 0) - (keys.ArrowUp ? 1 : 0), k = HAIR_SPEED * dt / (Math.hypot(dx, dy) || 1); if (dx || dy) hairTo(s, w.x + dx * k, w.y + dy * k, true);
  if (w.hit.every(Boolean) && (time - w.okT > 0.35 || Math.abs(wallNow() - w.doneAt) > 1000)) bizPick('KESZ');   // a gép órája a tartalék
}
function hairBind(cv, pos) {                             // a vászon: egérrel elég fölé vinni, ujjal húzni kell
  const work = () => (hairWork(player.shop) && player.shop.work) || null, mouse = (e) => e.pointerType === 'mouse';   // egyszerre egy ujj viszi a szerszámot; ha az REST_T óta nem mozdult (a tabletet tartó kéz), vagy az új ujj az elsődleges (elveszett felengedés), az új veszi át
  const mark = (w, p) => { w.pp = p; }, rests = (w, p) => !w.pp || p.t - w.pp.t > REST_T;
  cv.addEventListener('pointerdown', (e) => { const w = work(); if (!w) return; const p = pos(e); if (!mouse(e)) { if (w.pid != null && !e.isPrimary && !rests(w, p)) return; w.pid = e.pointerId; mark(w, p); } hairPointer(p.x, p.y, !mouse(e)); });
  cv.addEventListener('pointermove', (e) => { const w = work(); if (!w || (!mouse(e) && w.pid !== e.pointerId)) return; const p = pos(e); if (!w.pp || Math.hypot(p.x - w.pp.x, p.y - w.pp.y) > 6) mark(w, p); hairPointer(p.x, p.y, false); });
  const up = (e) => { const w = work(); if (w && w.pid === e.pointerId) w.pid = null; }; cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
}

// ---- rajz ----
function drawHairTool(k, x, y, s) {                      // szerszám ~s × s; a dolgozó vége a bal felső sarok felé néz
  ctx.save(); ctx.translate(x, y); ctx.scale(s / 40, s / 40); ctx.lineCap = 'round';
  const ln = (L, w, c) => { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); L.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.stroke(); };
  if (k === 'FESU') { ctx.rotate(-Math.PI / 4); ln([[-16, 2], [17, 2]], 6, '#e0567a'); for (let i = 0; i < 9; i++) ln([[-16 + i * 3, 2], [-16 + i * 3, -9]], 1.7, '#e0567a'); }
  else if (k === 'GUMI') { for (const [r, w, c] of [[11, 7, '#d63a78'], [11, 3, '#ff9ac0']]) { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); ctx.arc(0, 2, r, 0, Math.PI * 2); ctx.stroke(); } for (const d of [-1, 1]) { ctx.fillStyle = '#ff5f98'; ctx.beginPath(); ctx.moveTo(0, -10); ctx.lineTo(d * 11, -17); ctx.lineTo(d * 11, -4); ctx.closePath(); ctx.fill(); } bizEl(0, -10, 3, 3, '#d63a78'); }
  else if (k === 'BOROTVA') { ln([[-7, -7], [15, 15]], 6, '#3f8fd0'); ln([[-17, -5], [-5, -17]], 8, '#cfd6dc'); ln([[-19, -7], [-7, -19]], 2.4, '#7d8790'); }
  else if (k === 'HAJNYIRO') { ln([[-4, -4], [13, 13]], 14, '#3a4a5c'); ln([[-1, -1], [5, 5]], 4, '#ffd23a'); ln([[-13, -3], [-3, -13]], 6, '#cfd6dc'); for (let i = 0; i < 5; i++) ln([[-15 + i * 2.6, -5 - i * 2.6], [-18 + i * 2.6, -8 - i * 2.6]], 1.6, '#8a949c'); }
  else if (k === 'SUTOVAS') { ln([[-15, -15], [3, 3]], 8, '#ffb05a'); ln([[-13, -13], [1, 1]], 2, '#ffe0b0'); ln([[4, 4], [15, 15]], 9, '#8a5fc4'); ln([[1, -5], [7, 1]], 3, '#5f3f94'); }
  else if (k === 'TUKOR') { ln([[0, 8], [0, 18]], 6, '#c98a3a'); bizEl(0, -5, 13, 15, '#c98a3a'); bizEl(0, -5, 10, 12, '#cfeaf5'); ln([[-4, -8], [2, -13]], 2.4, '#ffffff'); }
  else bizEmoji({ SAMPON: '🧴', ZUHANY: '🚿', OLLO: '✂️', VIRAG: '🌸' }[k], 0, 0, 34);
  ctx.restore();
}
function hairRings(L, hit) {                              // rózsaszín karikák: ide vidd a szerszámot
  L.forEach(([x, y], i) => { if (hit[i]) return; const r = 4.4 + Math.sin(time * 5 + i) * 0.9; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke(); ctx.strokeStyle = '#e0457a'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke(); });
}
// a vendég szemből, a pult mögött ülve (0,0: a pult széle). has(szerszám, pont) = az a pont kész-e már; happy: örül
function drawHairHead(o, has, happy, targets) {
  const sv = HAIR_SVC[o.svc], c = BIZ_CLOTHES[o.who], hair = BIZ_HAIR[(o.who * 3 + o.n) % BIZ_HAIR.length], hi = shade(hair, 0.22), sk = ['#f2cfa6', '#e0b080', '#a8744a'][(o.who + o.n) % 3], blink = (time + o.who) % 3.4 < 0.12, two = (f) => { f(-1); f(1); };
  const tie = (i) => has('GUMI', i % 2), side = (i) => sv.long && !tie(i) && !(i > 1 && has('OLLO', i - 2)), wavy = (i) => has('SUTOVAS', i);
  if (sv.long) {
    HAIR_SIDE.forEach(([x, y], i) => { if (!side(i)) return; const d = Math.sign(x); bizEl(x - d * 3, y - 2, 9, 9.5, hair); });
    HAIR_SIDE.forEach(([x, y], i) => { if (!side(i)) return; if (wavy(i)) { bizEl(x, y, 8.5, 7, hair); ctx.strokeStyle = hi; ctx.lineWidth = 1.7; ctx.beginPath(); ctx.arc(x, y, 5, 0.4, 5.4); ctx.stroke(); ctx.beginPath(); ctx.arc(x + 0.8, y, 2, 3, 8); ctx.stroke(); } });
    two((d) => { if (!has('GUMI', d < 0 ? 0 : 1)) return; const w = Math.sin(time * 2 + d) * 1.5; bizEl(d * 33, -48, 8, 9, hair, d * -0.5); bizEl(d * 38 + w, -36, 8, 12, hair, d * -0.25); bizEl(d * 38 + w, -24, 5, 8, hair, d * 0.25); ctx.strokeStyle = hi; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(d * 34, -48); ctx.quadraticCurveTo(d * 41 + w, -36, d * 38 + w, -20); ctx.stroke(); });
  }
  bizEl(0, 2, 30, 22, c); bizEl(0, -17, 13, 5, shade(c, 0.35)); for (let i = -1; i <= 1; i++) bizEl(i * 14, -4 + Math.abs(i) * 3, 2.4, 2.4, shade(c, 0.35));   // fodrászköpeny
  ctx.fillStyle = sk; ctx.fillRect(-6, -34, 12, 16); two((d) => bizEl(d * 20, -50, 4, 5.5, sk)); bizEl(0, -52, 20, 23, sk);
  if (o.svc === 'SZAKALL') HAIR_BEARD.forEach(([x, y], i) => { if (!has('BOROTVA', i)) { bizEl(x, y, 8.4, 8, hair); ctx.strokeStyle = hi; ctx.lineWidth = 1.4; for (const a of [-3, 2]) { ctx.beginPath(); ctx.moveTo(x + a, y - 1); ctx.lineTo(x + a + 0.6, y + 5); ctx.stroke(); } } });
  two((d) => { if (happy || blink) { ctx.strokeStyle = '#2a2220'; ctx.lineWidth = 1.7; ctx.lineCap = 'round'; ctx.beginPath(); ctx.arc(d * 8, -51, 3.2, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke(); } else { bizEl(d * 8, -53, 2.8, 3.6, '#2a2220'); bizEl(d * 8 + 0.9, -54.2, 1, 1, '#fff'); } bizEl(d * 12.5, -45, 3.6, 2.2, 'rgba(240,110,110,0.45)'); });
  bizEl(0, -47.5, 1.8, 1.4, shade(sk, 0.18)); ctx.strokeStyle = '#8a3a2a'; ctx.lineWidth = 1.8; ctx.lineCap = 'round'; ctx.beginPath(); ctx.arc(0, -43, happy ? 6 : 4.4, 0.25, Math.PI - 0.25); ctx.stroke();
  HAIR_TOP.forEach(([x, y], i) => { if (!has('HAJNYIRO', i)) bizEl(x * 0.93, y + 2, i === 6 ? 13 : 9.6, i === 6 ? 7.5 : 9.6, hair); });
  if (HAIR_TOP.every((_, i) => !has('HAJNYIRO', i))) { ctx.strokeStyle = hi; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.arc(0, -60, 17, Math.PI * 1.2, Math.PI * 1.5); ctx.stroke(); } else if (HAIR_TOP.every((_, i) => has('HAJNYIRO', i))) bizEl(-7, -69, 5, 2.6, 'rgba(255,255,255,0.55)', -0.5);
  if (o.steps.includes('FESU')) HAIR_ALL.forEach(([x, y], i) => { if (has('FESU', i) || (i > 6 && !side(i - 7))) return; ctx.strokeStyle = hair; ctx.lineWidth = 2; for (const a of [-0.7, 0, 0.7]) { const q = Math.atan2(y + 52, x || 0.1) + a; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(q) * 13, y + Math.sin(q) * 13); ctx.stroke(); } });   // kócos tincsek
  two((d) => { const i = d < 0 ? 0 : 1; if (has('GUMI', i)) { bizEl(d * 25, -51, 4.4, 5.6, '#ff5f98'); bizEl(d * 25, -51, 2, 2.6, '#ffd0e0'); } });
  HAIR_ALL.forEach(([x, y], i) => { if (!has('SAMPON', i) || has('ZUHANY', i)) return; for (const [a, b, r] of [[0, 0, 8], [-6, 4, 5], [6, 3, 5.5], [2, -6, 5]]) { bizEl(x + a, y + b, r, r, '#d5e6f2'); bizEl(x + a - 0.6, y + b - 0.8, r - 1, r - 1, '#ffffff'); } });   // hab
  HAIR_SPOTS.VIRAG.forEach(([x, y], i) => { if (has('VIRAG', i)) for (let j = 0; j < 6; j++) { if (j < 5) bizEl(x + Math.cos(j * 1.257) * 4, y + 4 + Math.sin(j * 1.257) * 4, 3.4, 3.4, ['#ff8fb4', '#ffffff', '#c79af0'][i]); else bizEl(x, y + 4, 2.4, 2.4, '#ffc93a'); } });
  if (targets) hairRings(targets.L, targets.hit);
}
const hairHas = (o, got, hit) => (t, j) => { const i = o.steps.indexOf(t); return i >= 0 && (got.length >= 2 * i + 2 || (got.length === 2 * i + 1 && !!(hit && hit[j]))); };
const hairWant = (o) => (t) => o.steps.includes(t) && !(o.svc === 'MOSAS' && t === 'ZUHANY');   // a kért eredmény (a hajmosásnál a habos fej)
function drawHairGuest(s, x, y, u) {                     // a vendég a székben, a fején a kiválasztott szerszám; bejön, a végén kimegy
  const o = s.o, done = s.doneT > -Infinity, t = hairWork(s), w = s.work, v = done ? Math.min(1, (time - s.doneT) / BIZ_DONE_T) : 0, off = (1 - Math.min(1, (time - s.t0) / 0.5) + (done ? Math.max(0, (v - 0.75) * 4) : 0)) * W * 0.4;
  ctx.save(); ctx.translate(x, y); ctx.scale(u, u); ctx.fillStyle = '#7a3f5c'; ctx.fillRect(-27, -44, 54, 46); bizEl(0, -44, 27, 9, '#7a3f5c'); bizEl(0, -44, 22, 6, '#96527a');   // szék
  ctx.translate(off / u, done ? -Math.abs(Math.sin(time * 7)) * 3 : 0); drawHairHead(o, hairHas(o, s.got, w && w.hit), done, t && w ? { L: HAIR_SPOTS[t], hit: w.hit } : null);
  if (w) for (const b of w.bits) { const q = (time - b.t) / HAIR_BIT_T; if (q < 0 || q >= 1) continue; ctx.save(); ctx.globalAlpha *= 1 - q; bizEl(b.x + Math.sign(b.x || 1) * q * 10, b.y + q * q * 40, 5, 3, BIZ_HAIR[(o.who * 3 + o.n) % BIZ_HAIR.length], q * 6); ctx.restore(); }
  if (t && w) { const j = time - (w.okT || -9) < 0.25 ? Math.sin(time * 50) * 1.5 : 0; if (t === 'ZUHANY') for (let i = 0; i < 6; i++) { const q = (time * 2.2 + i / 6) % 1; bizEl(w.x - 4 + (i % 3) * 4, w.y + q * 20, 1.2, 2.6, 'rgba(80,170,240,0.8)'); } if (t === 'VIRAG') drawHairTool(t, w.x, w.y, 17); else drawHairTool(t, w.x + 11 + j, w.y + 11, 34); }
  ctx.restore();
}
function drawHairMirror(s, V) {                          // a falon tükör: a vendég épp így látja magát
  const x = V.cust.x, h = Math.min(V.cy * 0.62, V.bubble.x * 1.5), w = Math.min(h * 0.72, V.bubble.x * 0.8), y = V.cy - h / 2 - 14, u = h / 118; bizEl(x, y, w / 2 + 6, h / 2 + 6, '#c98a3a'); bizEl(x, y, w / 2, h / 2, '#dff1f7');
  if (time - s.t0 < 0.5) return; ctx.save(); ctx.beginPath(); ctx.ellipse(x, y, w / 2, h / 2, 0, 0, Math.PI * 2); ctx.clip(); ctx.translate(x, y + h * 0.46); ctx.scale(-u, u); drawHairHead(s.o, hairHas(s.o, s.got, s.work && s.work.hit), s.doneT > -Infinity, null); ctx.restore();
}
function drawHairWish(s, B, dark) {                      // a buborék: a kért frizura képe és nagy betűkkel a kérés
  const o = s.o, x = B.x + B.w / 2, big = Math.max(12, Math.min(22, B.h * 0.15)), rows = o.wash ? 2 : 1, ph = B.h - rows * (big + 6) - 12, u = Math.min(ph / 104, B.w / 100);
  ctx.save(); ctx.beginPath(); ctx.rect(B.x + 2, B.y + 2, B.w - 4, ph + 4); ctx.clip(); ctx.translate(x, B.y + 6 + ph); ctx.scale(u, u); drawHairHead(o, hairWant(o), true, null); ctx.restore();
  bizText(HAIR_SVC[o.wash ? 'MOSAS' : o.svc].say, x, B.y + B.h - 9 - (rows - 1) * (big + 6), big, B.w - 12, dark); if (o.wash) bizText(`ÉS ${HAIR_SVC[o.svc].say.replace(' KÉREK', ' IS')}`, x, B.y + B.h - 9, big, B.w - 12, '#2f6b9a');
}
function drawHairBar(s, V) {                             // munka közben a gombok helyén: hogyan kell, és mennyi van kész
  const w = s.work; if (!w) return; const n = w.hit.length, d = w.hit.filter(Boolean).length, bw = Math.min(360, V.ask.w), x = V.ask.x - bw / 2, y = V.ask.y + V.ask.h + 14;
  ctx.fillStyle = '#fffaf0'; ctx.fillRect(x, y, bw, 22); ctx.fillStyle = '#5fc07a'; ctx.fillRect(x + 3, y + 3, (bw - 6) * d / n, 16); ctx.strokeStyle = '#8a6a48'; ctx.lineWidth = 2; ctx.strokeRect(x, y, bw, 22);
  bizText(touchMode ? 'HÚZD AZ UJJAD A RÓZSASZÍN KARIKÁKON!' : 'VIDD A KARIKÁKRA: EGÉR VAGY NYILAK', V.ask.x, y + 44, 16, V.ask.w, '#fff');
}
