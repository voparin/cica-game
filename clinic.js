'use strict';
// Kliens-modul (a game.js ELŐTT töltődik, közös globális tér): betöltéskor csak definiál; a game.js, a shops.js és a hair.js neveit csak a függvények használják, futás közben.
// ===== Orvosi rendelő (ADR-0061): a BOLTSOR üzlete – panasz → lázmérés (→ vérvétel) → vizsgálat → te döntöd el, mi segít =====
// A rendelés menete kész sor (o.flow, clinicOrder építi): { opts, ok, ask } = választás gombbal, { tool, ask } = a szerszám odavezetése (hairWork / hairTo a hair.js-ből).
// Csonttörésnél a röntgenkép mutatja, eltört-e: a gipsz vagy a kötés közül a játékos dönt. Nincs idő, nincs büntetés. Új panasz: CLINIC sor + clinicSpots + (ha kell) drawClinicBody ág.
// say: a panasz; exam: a vizsgálat; see: amit látunk; cure: a kezelés (sorban); blood: kell-e vérvétel; head: közelről nézzük; temp: a láza; no: ami szintén észszerű volna, ezért nem kerül a rossz gombok közé
const CLINIC = Object.freeze({
  SZEM: { say: 'FÁJ A SZEMEM!', exam: 'LAMPA_O', see: 'PIROS A SZEME!', cure: ['SZEMCSEPP'], head: true, no: ['BOROGATAS'] },
  FUL: { say: 'FÁJ A FÜLEM!', exam: 'FULTUKOR', see: 'PIROS A FÜLE!', cure: ['FULCSEPP'], head: true, temp: 37.4, no: ['LAMPA_O', 'MELEGITO', 'BOROGATAS'] },
  TOROK: { say: 'FÁJ A TORKOM!', exam: 'SPATULA', see: 'PIROS A TORKA!', cure: ['TOROKSPRAY'], head: true, temp: 38.1, no: ['LAMPA_O', 'FOGTUKOR', 'BOROGATAS', 'ORRSPRAY', 'TAPINTAS', 'FONENDO'] },
  HAS: { say: 'FÁJ A HASAM!', exam: 'FONENDO', see: 'KOROG A HASA!', cure: ['MELEGITO'], blood: true, no: ['TAPINTAS', 'RONTGEN', 'BOROGATAS', 'KREM'] },
  HAT: { say: 'FÁJ A HÁTAM!', exam: 'TAPINTAS', see: 'KEMÉNY AZ IZMA!', cure: ['KREM'], no: ['FONENDO', 'RONTGEN', 'MELEGITO', 'BOROGATAS', 'KOTES'] },
  HANYAS: { say: 'HÁNYTAM!', exam: 'TAPINTAS', see: 'ÉRZÉKENY A GYOMRA!', cure: ['TEA'], blood: true, temp: 37.8, no: ['FONENDO', 'MELEGITO', 'BOROGATAS', 'ZSEBKENDO'] },
  ORR: { say: 'FOLYIK AZ ORROM!', exam: 'LAMPA_O', see: 'NÁTHÁS AZ ORRA!', cure: ['ZSEBKENDO', 'ORRSPRAY'], head: true, no: ['FULTUKOR', 'SPATULA', 'TOROKSPRAY', 'BOROGATAS'] },
  LAZ: { say: 'FELMENT A LÁZAM!', exam: 'FONENDO', see: 'TISZTA A TÜDEJE, DE LÁZAS!', cure: ['BOROGATAS'], blood: true, temp: 39.2, no: ['TAPINTAS', 'SPATULA', 'LAMPA_O', 'FULTUKOR', 'TOROKSPRAY'] },
  KAR: { say: 'BEÜTÖTTEM A KAROM!', exam: 'RONTGEN', bone: 0.65, no: ['TAPINTAS', 'BOROGATAS', 'KREM'] },
  LAB: { say: 'BEÜTÖTTEM A LÁBAM!', exam: 'RONTGEN', bone: 0.65, no: ['TAPINTAS', 'BOROGATAS', 'KREM'] },
  BOKA: { say: 'KIBICSAKLOTT A BOKÁM!', exam: 'RONTGEN', bone: 0.3, no: ['TAPINTAS', 'BOROGATAS', 'KREM'] },
  FEJ: { say: 'FÁJ A FEJEM!', exam: 'LAMPA_O', see: 'FÁRADT A SZEME!', cure: ['PIHENES'], blood: true, head: true, no: ['BOROGATAS', 'SZEMCSEPP', 'FONENDO', 'RONTGEN', 'TAPINTAS'] },
  FOG: { say: 'FÁJ A FOGAM!', exam: 'FOGTUKOR', see: 'LYUKAS A FOGA!', cure: ['FURO', 'TOMES'], head: true, no: ['LAMPA_O', 'SPATULA', 'BOROGATAS', 'RONTGEN'] },
  OLTAS: { say: 'OLTÁST KÉREK!', cure: ['OLTAS'], no: [] },
});
const CLINIC_KEYS = Object.keys(CLINIC), CLINIC_EXAM = ['LAMPA_O', 'FULTUKOR', 'SPATULA', 'FONENDO', 'TAPINTAS', 'RONTGEN', 'FOGTUKOR'];
const CLINIC_CURE = ['SZEMCSEPP', 'FULCSEPP', 'TOROKSPRAY', 'MELEGITO', 'KREM', 'ZSEBKENDO', 'ORRSPRAY', 'BOROGATAS', 'FURO', 'TOMES', 'GIPSZ', 'KOTES'];   // a TEA és a PIHENÉS sok mindenre jó: csak akkor gomb, ha az a megoldás
const CLINIC_CAST = { GFEHER: '#ffffff', GPIROS: '#e8606a', GKEK: '#6fa8e8', GROZSA: '#ff9ac4' }, CLINIC_CASTS = Object.keys(CLINIC_CAST);
const CLINIC_DO = {
  LAZMERO: 'MÉRD MEG A LÁZÁT!', VERVETEL: 'VEGYÉL EGY CSEPP VÉRT!', LAMPA_O: 'VILÁGÍTS RÁ A LÁMPÁVAL!', FULTUKOR: 'NÉZZ BELE A FÜLÉBE!', SPATULA: 'MONDD: ÁÁÁ! NÉZD MEG A TORKÁT!', FONENDO: 'HALLGASD MEG!', TAPINTAS: 'TAPINTSD MEG ÓVATOSAN!',
  RONTGEN: 'CSINÁLJ RÖNTGENKÉPET!', FOGTUKOR: 'NÉZD MEG A FOGÁT!', SZEMCSEPP: 'CSEPPENTS A SZEMÉBE!', FULCSEPP: 'CSEPPENTS A FÜLÉBE!', TOROKSPRAY: 'FÚJD BE A TORKÁT!', MELEGITO: 'TEDD A HASÁRA!', KREM: 'KEND BE A HÁTÁT!', TEA: 'ADJ NEKI TEÁT!',
  ZSEBKENDO: 'TÖRÖLD MEG AZ ORRÁT!', ORRSPRAY: 'FÚJD BE AZ ORRÁT!', BOROGATAS: 'TEDD A HOMLOKÁRA!', PIHENES: 'TEDD ALÁ A PÁRNÁT!', FURO: 'FÚRD KI A LYUKAT!', TOMES: 'TÖMD BE A LYUKAT!', GIPSZ: 'TEDD FEL A GIPSZET!', KOTES: 'KÖSD BE!', OLTAS: 'ADD BE AZ OLTÁST!',
};
// hová kell vinni a szerszámot (a (0, 0) a vizsgálóágy előtt, a beteg ~95 egység magas)
const CLINIC_AT = { SZEM: [[-5.5, -81], [5.5, -81]], FUL: [[-15, -80], [15, -80]], TOROK: [[0, -72]], HAS: [[-6, -48], [6, -48], [0, -40]], HAT: [[-7, -58], [7, -58], [-7, -45], [7, -45]], ORR: [[0, -77]], MELLKAS: [[-6, -57], [6, -57], [0, -48]], HOMLOK: [[-6, -90], [6, -90]], PARNA: [[-14, -68], [14, -68]], KAR: [[15, -56], [19, -48], [23, -40]], LAB: [[8, -33], [8, -24], [8, -15]], BOKA: [[8, -14], [9, -5]], FOG: [[3, -71]], SZAJ: [[0, -72]], VALL: [[-16, -55]], KONYOK: [[-20, -47]] };
const CLINIC_ZOOM = 2, CLINIC_FACE = -79;                 // a fej panaszainál közelről nézzük: ennyiszeres, erre a magasságra igazítva

// ---- a rendelés és a menete (tiszta függvények, a bizOrder / bizStage hívja) ----
function clinicOrder(o, n, seed) {                       // tizennégy betegenként mind a tizennégy panasz sorra kerül
  const shuf = (L, k) => L.map((q, i) => [rand01(n + 1, seed + k + i, 616), q]).sort((a, b) => a[0] - b[0]).map((q) => q[1]), N = CLINIC_KEYS.length;
  const turn = Math.floor(n / N), round = (q) => CLINIC_KEYS.map((k, i) => [rand01(q + 1, seed + i, 617), k]).sort((a, b) => a[0] - b[0]).map((e) => e[1]), seq = round(turn); if (turn && round(turn - 1)[N - 1] === seq[0]) [seq[0], seq[1]] = [seq[1], seq[0]];
  const care = seq[n % N], c = CLINIC[care], broken = !!c.bone && rand01(n + 1, seed, 618) < c.bone, cure = c.bone ? [broken ? 'GIPSZ' : 'KOTES'] : c.cure, flow = [], drive = (t) => flow.push({ tool: t, ask: CLINIC_DO[t] });
  const near = (t, L, later, k) => shuf([t, ...shuf(L.filter((q) => q !== t && !c.no.includes(q) && !later.includes(q)), k).slice(0, 3)], k + 30);   // három rossz gomb; ami észszerű volna vagy szintén a kezelés része, nem kerül közéjük
  const one = (t, ask) => { flow.push({ opts: [t], ok: [t], ask }); drive(t); };
  one('LAZMERO', 'ELŐSZÖR MÉRJÜK MEG A LÁZÁT!'); if (c.blood) one('VERVETEL', 'KELL EGY KIS VÉR IS!');
  const exam = flow.length; if (c.exam) { flow.push({ opts: near(c.exam, CLINIC_EXAM, [], 100), ok: [c.exam], ask: 'MIVEL VIZSGÁLOD MEG?' }); drive(c.exam); }
  const seen = flow.length; if (care === 'OLTAS') one('OLTAS', 'NINCS LÁZA, JÖHET AZ OLTÁS!');
  else cure.forEach((t, i) => { const two = c.bone ? shuf(['GIPSZ', 'KOTES'], 200) : near(t, CLINIC_CURE, cure, 200 + i * 60); flow.push({ opts: two, ok: [t], ask: c.bone ? 'NÉZD A KÉPET! GIPSZ VAGY KÖTÉS KELL?' : i ? 'ÉS MI KELL MÉG?' : `${c.see} MI SEGÍT?` }); drive(t); });
  if (cure[0] === 'GIPSZ') flow.push({ opts: CLINIC_CASTS, ok: CLINIC_CASTS, ask: 'MILYEN SZÍNŰ LEGYEN A GIPSZ?' });
  return { ...o, care, broken, temp: c.temp || 36.6, flow, exam, seen };
}
function clinicStage(o, got) {
  const q = o.flow[got.length]; if (!q) return { ask: 'KÉSZ! ADJ NEKI MATRICÁT!', opts: ['MATRICA'], ok: ['MATRICA'], end: true };
  return q.tool ? { ask: q.ask, opts: [], ok: ['KESZ'], tool: q.tool } : { ask: q.ask, opts: q.opts, ok: q.ok };
}
const clinicDone = (o, got, t) => { const i = o.flow.findIndex((q) => q.tool === t); return i >= 0 && got.length > i; };
const clinicNear = (o, got) => !!CLINIC[o.care].head && got.length >= o.exam && got.length <= o.flow.length;   // közelről nézzük-e
function clinicSpots(o, t, got) {                        // a szerszám célpontjai a képernyő-egységekben (nagyításkor is ott, ahol látszanak)
  const at = { LAZMERO: 'HOMLOK', VERVETEL: 'KONYOK', OLTAS: 'VALL', TEA: 'SZAJ', PIHENES: 'PARNA', BOROGATAS: 'HOMLOK' }[t] || (o.care === 'FEJ' ? 'SZEM' : o.care === 'HANYAS' ? 'HAS' : o.care === 'LAZ' ? 'MELLKAS' : o.care), L = CLINIC_AT[at], z = clinicNear(o, got);
  return z ? L.map(([x, y]) => [x * CLINIC_ZOOM, (y - CLINIC_FACE) * CLINIC_ZOOM - 50]) : L;
}

// ---- rajz ----
function drawClinicTool(k, x, y, s) {                    // eszközök és gyógyszerek ~s × s; a dolgozó vége bal felül. false: nem ismeri
  if (!hasOwn(CLINIC_DO, k) && !hasOwn(CLINIC_CAST, k) && k !== 'MATRICA') return false; if (k === 'BOROGATAS' || k === 'KOTES' || k === 'TEA') return false;   // ezeket az állatorvosé rajzolja
  ctx.save(); ctx.translate(x, y); ctx.scale(s / 40, s / 40); ctx.lineCap = 'round'; const ln = (L, w, c) => { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); L.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.stroke(); }, box = (a, b, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(a, b, w, h); };
  const bottle = (c, mark) => { box(-3, -17, 6, 8, '#5a6a7a'); box(-9, -9, 18, 25, c); box(-9, -1, 18, 11, '#ffffff'); bizEmoji(mark, 0, 5, 10); };
  if (hasOwn(CLINIC_CAST, k)) { ln([[-9, -9], [9, 9]], 18, '#b8bfc6'); ln([[-9, -9], [9, 9]], 15.5, CLINIC_CAST[k]); ln([[-9, 1], [1, -9]], 1.4, 'rgba(0,0,0,0.18)'); ln([[-1, 9], [9, -1]], 1.4, 'rgba(0,0,0,0.18)'); }
  else if (k === 'LAZMERO') { ln([[-12, -12], [13, 13]], 9, '#cfd8e0'); ln([[-12, -12], [13, 13]], 6.5, '#ffffff'); ln([[-10, -10], [5, 5]], 2.4, '#e0303a'); bizEl(-13, -13, 5, 5, '#e0303a'); }
  else if (k === 'VERVETEL' || k === 'OLTAS') { ln([[-18, -18], [-9, -9]], 1.8, '#8a949c'); ln([[-7, -7], [7, 7]], 11, '#c4d4e0'); ln([[-6, -6], [6, 6]], 7.5, k === 'OLTAS' ? '#7fd8a0' : '#e0506a'); ln([[8, 8], [14, 14]], 3, '#5a6a7a'); ln([[10, 18], [18, 10]], 3.4, '#5a6a7a'); }
  else if (k === 'LAMPA_O') { ctx.fillStyle = 'rgba(255,225,90,0.55)'; ctx.beginPath(); ctx.moveTo(-5, -9); ctx.lineTo(-9, -5); ctx.lineTo(-20, -10); ctx.lineTo(-10, -20); ctx.closePath(); ctx.fill(); ln([[-5, -5], [14, 14]], 8, '#3a4a5c'); ln([[-8, -4], [-4, -8]], 7, '#8a949c'); }
  else if (k === 'FULTUKOR') { ctx.fillStyle = '#3a4a5c'; ctx.beginPath(); ctx.moveTo(-17, -13); ctx.lineTo(3, -9); ctx.lineTo(-3, 3); ctx.closePath(); ctx.fill(); bizEl(3, -5, 8, 8, '#6f8296'); bizEl(3, -5, 4, 4, '#cfeaf5'); ln([[5, 3], [13, 17]], 6, '#3a4a5c'); }
  else if (k === 'SPATULA') { ln([[-13, -13], [13, 13]], 9, '#d9a866'); ln([[-12, -12], [12, 12]], 5, '#f0cf9a'); }
  else if (k === 'FONENDO') { ctx.strokeStyle = '#3f6fb0'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(4, -17); ctx.bezierCurveTo(2, 2, 18, 2, 16, -17); ctx.moveTo(10, -3); ctx.bezierCurveTo(10, 20, -8, 20, -10, 0); ctx.stroke(); bizEl(-11, -6, 7.5, 7.5, '#8a949c'); bizEl(-11, -6, 4.5, 4.5, '#dfe6ec'); bizEl(4, -17, 2.4, 2.4, '#333'); bizEl(16, -17, 2.4, 2.4, '#333'); }
  else if (k === 'TAPINTAS') bizEmoji('✋', 0, 0, 32);
  else if (k === 'RONTGEN') { box(-17, -17, 34, 34, '#1d2b45'); ctx.strokeStyle = '#7f95b8'; ctx.lineWidth = 2; ctx.strokeRect(-17, -17, 34, 34); ln([[-6, 6], [6, -6]], 5, '#dff0ff'); for (const [a, b] of [[-9, 5], [-5, 9], [9, -5], [5, -9]]) bizEl(a, b, 4, 4, '#dff0ff'); }
  else if (k === 'FOGTUKOR') { ln([[-6, -6], [15, 15]], 3.4, '#8a949c'); bizEl(-10, -10, 8, 8, '#8a949c'); bizEl(-10, -10, 5.8, 5.8, '#dff1f7'); }
  else if (k === 'SZEMCSEPP') bottle('#5fb8f0', '👁️'); else if (k === 'FULCSEPP') bottle('#ffb84a', '👂'); else if (k === 'TOROKSPRAY') bottle('#7fcf8a', '👄'); else if (k === 'ORRSPRAY') bottle('#b48af0', '👃');
  else if (k === 'MELEGITO') { box(-4, -18, 8, 8, '#b83048'); ctx.fillStyle = '#e0506a'; ctx.beginPath(); ctx.ellipse(0, 4, 13, 14, 0, 0, Math.PI * 2); ctx.fill(); for (const d of [-5, 0, 5]) ln([[d, -3], [d, 11]], 1.6, '#f7a0b0'); }
  else if (k === 'KREM') { ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.moveTo(-6, -10); ctx.lineTo(6, -10); ctx.lineTo(11, 15); ctx.lineTo(-11, 15); ctx.closePath(); ctx.fill(); ctx.strokeStyle = '#8ac0d8'; ctx.lineWidth = 2; ctx.stroke(); box(-5, -17, 10, 7, '#3fa7c4'); box(-8, 0, 16, 6, '#3fa7c4'); }
  else if (k === 'ZSEBKENDO') { box(-15, -2, 30, 17, '#6fb8f0'); bizEl(0, -2, 10, 3, '#3f7fb8'); ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.moveTo(-8, -2); ctx.lineTo(-10, -17); ctx.lineTo(-1, -11); ctx.lineTo(8, -18); ctx.lineTo(8, -2); ctx.closePath(); ctx.fill(); }
  else if (k === 'PIHENES') { bizEl(0, 2, 18, 11, '#8fc0f0'); bizEl(0, 0, 17, 10, '#dfeeff'); bizText('Zzz', 0, 4, 11, 40, '#4a6fb0'); }
  else if (k === 'FURO') { ln([[-17, -17], [-9, -9]], 2.4, '#8a949c'); ln([[-8, -8], [0, 0]], 7, '#c4ced6'); ln([[1, 1], [14, 14]], 10, '#3fa7c4'); }
  else if (k === 'TOMES') { ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#a8b8c4'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-12, -10); ctx.quadraticCurveTo(0, -18, 12, -10); ctx.quadraticCurveTo(14, 4, 8, 16); ctx.quadraticCurveTo(3, 16, 0, 4); ctx.quadraticCurveTo(-3, 16, -8, 16); ctx.quadraticCurveTo(-14, 4, -12, -10); ctx.fill(); ctx.stroke(); bizEl(0, -7, 5, 4, '#6fd0c8'); }
  else if (k === 'GIPSZ') { ln([[-10, -8], [2, 6]], 15, '#c4ccd4'); ln([[-10, -8], [2, 6]], 12.5, '#ffffff'); ln([[3, 8], [15, 8]], 14, '#c4ccd4'); ln([[3, 8], [15, 8]], 11.5, '#ffffff'); }
  else bizEmoji('🌟', 0, 0, 32);
  ctx.restore(); return true;
}
function drawClinicXray(care, broken, x, y, s) {         // röntgenkép: a csont ép, vagy láthatóan eltört (külön jel nincs: a játékos nézi meg)
  ctx.save(); ctx.translate(x, y); ctx.scale(s / 100, s / 100); ctx.fillStyle = '#14203a'; ctx.fillRect(-62, -48, 124, 96); ctx.lineCap = 'round'; ctx.save(); ctx.beginPath(); ctx.rect(-62, -48, 124, 96); ctx.clip();
  const ln = (L, w, c) => { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); L.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.stroke(); }, B = '#e2f0ff', G = '#2a3d63';
  ln([[-50, -6], [30, -6]], 44, G); if (care === 'KAR') ln([[30, -4], [48, -4]], 34, G); else ln([[34, 0], [40, 28]], 26, G);
  const bone = (yy, br) => { if (br) { ln([[-46, yy], [-14, yy]], 9, B); ln([[-4, yy + 9], [26, yy + 1]], 9, B); ctx.fillStyle = '#14203a'; ctx.beginPath(); ctx.moveTo(-10, yy - 7); ctx.lineTo(-13, yy); ctx.lineTo(-8, yy + 3); ctx.lineTo(-13, yy + 9); ctx.lineTo(-4, yy + 5); ctx.lineTo(-6, yy - 2); ctx.closePath(); ctx.fill(); } else ln([[-46, yy], [26, yy]], 9, B); bizEl(-49, yy, 7, 7.5, B); bizEl(29, yy, 6, 6.5, B); };
  bone(-15, broken); bone(3, false); if (care === 'KAR') for (let i = -1; i <= 1; i++) ln([[38, -6 + i * 9], [53, -6 + i * 12]], 5, B); else ln([[36, 4], [40, 30], [54, 34]], 7, B);
  ctx.restore(); ctx.strokeStyle = '#6f86ac'; ctx.lineWidth = 3; ctx.strokeRect(-62, -48, 124, 96); ctx.restore();
}
function drawClinicBody(o, got, happy, t) {              // a beteg az ágyon, a (0, 0) az ágy előtt; got szerint a baja és a kezelése is látszik
  const care = o.care, done = (k) => clinicDone(o, got, k), well = got.length >= o.flow.length, c = BIZ_CLOTHES[o.who], hair = BIZ_HAIR[(o.who * 3 + o.n) % BIZ_HAIR.length], sk = ['#f2cfa6', '#e0b080', '#a8744a'][(o.who + o.n) % 3], long = (o.who + o.n) % 2 === 0, two = (f) => { f(-1); f(1); }, blink = (time + o.who) % 3.4 < 0.12, sad = !well && !happy, red = 'rgba(230,40,50,0.55)', back = care === 'HAT' && got.length >= o.exam && got.length <= o.flow.length && !happy;
  const ln = (L, w, col) => { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.lineCap = 'round'; ctx.beginPath(); L.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.stroke(); };
  if (done('PIHENES')) { bizEl(0, -72, 25, 13, '#8fc0f0'); bizEl(0, -73, 24, 12, '#dfeeff'); }   // a párna a feje mögött
  if (long && !back) { bizEl(0, -76, 17.5, 19, hair); ctx.fillStyle = hair; ctx.fillRect(-17.5, -76, 35, 18); }
  two((d) => { ln([[d * 7, -36], [d * 8, -10]], 9.5, sk); ln([[d * 7, -36], [d * 7.6, -29]], 11, '#4a5f8a'); bizEl(d * 9, -5, 6.5, 4, d > 0 && care === 'BOKA' ? sk : '#ffffff'); });
  two((d) => { ln([[d * 12, -58], [d * 19, -48], [d * 24, -39]], 7, sk); ln([[d * 12, -59], [d * 16, -53]], 9, c); }); bizEl(0, -50, 14.5, 17, c); bizEl(0, -65, 5, 4, sk);
  // a baj és a kezelés a testen
  const cast = got.find((k) => hasOwn(CLINIC_CAST, k)), limb = { KAR: [[14, -56], [19, -48], [23, -41]], LAB: [[7.4, -33], [8, -12]], BOKA: [[8, -16], [8.6, -7]] }[care];
  if (limb) { if (done('GIPSZ')) { ln(limb, 14, '#aeb8c2'); ln(limb, 12, cast ? CLINIC_CAST[cast] : '#ffffff'); if (well) bizText('♥', limb[limb.length - 1][0], limb[limb.length - 1][1] - 3, 7, 20, cast === 'GFEHER' ? '#e0457a' : '#ffffff'); } else if (done('KOTES')) { ln(limb, 11, '#f0e2c8'); for (let i = 0; i < 4; i++) { const a = limb[0], b = limb[limb.length - 1], q = (i + 0.5) / 4; ln([[a[0] + (b[0] - a[0]) * q - 4, a[1] + (b[1] - a[1]) * q + 1.5], [a[0] + (b[0] - a[0]) * q + 4, a[1] + (b[1] - a[1]) * q - 1.5]], 1.2, '#c9b48a'); } } else limb.forEach(([x, y]) => bizEl(x, y, 6.4, 5.4, red)); }
  if (care === 'HAS' || care === 'HANYAS') { if (done('MELEGITO')) drawClinicTool('MELEGITO', 0, -45, 20); else if (!well) { bizEl(0, -45, 8, 6.5, care === 'HAS' ? red : 'rgba(120,190,70,0.6)'); if (got.length >= o.seen) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.beginPath(); for (let i = 0; i <= 12; i++) { const a = i * 0.8; ctx.lineTo(Math.cos(a + time * 3) * i * 0.45, -45 + Math.sin(a + time * 3) * i * 0.4); } ctx.stroke(); } } }
  if (care === 'LAZ' && got.length === o.exam + 2) bizEmoji('💚', 0, -52, 9); if (done('VERVETEL')) ln([[-22, -47], [-17, -46]], 3.4, '#f0b48a'); if (done('OLTAS')) ln([[-19, -56], [-13, -55]], 3.6, '#ff9ac4');
  // fej
  two((d) => bizEl(d * 15, -80, 3.4, 4.4, care === 'FUL' && !done('FULCSEPP') ? '#f0606a' : sk)); bizEl(0, -80, 15, 15.5, sk);
  if (back) { bizEl(0, -81, 15.6, 15.5, hair); if (long) { ctx.fillStyle = hair; ctx.fillRect(-14, -78, 28, 16); } if (!done('KREM')) two((d) => bizEl(d * 7, -51, 4.6, 10, red)); else two((d) => bizEl(d * 7, -51, 4, 8, 'rgba(255,255,255,0.75)')); return; }
  ctx.fillStyle = hair; ctx.beginPath(); ctx.arc(0, -83, 15.6, Math.PI, 0); ctx.quadraticCurveTo(4, -91, -15.6, -83); ctx.fill();
  const hot = o.temp > 37.6 && !well; two((d) => bizEl(d * 9.5, -75.5, hot ? 3.8 : 2.8, hot ? 2.6 : 1.7, hot ? 'rgba(240,60,60,0.6)' : 'rgba(240,110,110,0.45)'));
  two((d) => { const x = d * 5.5, y = -81, sleepy = care === 'FEJ' && got.length >= o.seen && !well; if (care === 'SZEM' && !well) { bizEl(x, y, 3.6, 3.6, '#ffffff'); bizEl(x, y, 3.6, 3.6, red); } if (happy || (blink && !t)) { ctx.strokeStyle = '#2a2220'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(x, y + 1, 2.4, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke(); } else { bizEl(x, y, 1.9, sleepy ? 1 : 2.4, '#2a2220'); bizEl(x + 0.6, y - 0.8, 0.7, 0.7, '#fff'); if (sleepy) ln([[x - 2.6, y - 1.4], [x + 2.6, y - 1.4]], 1, '#8a6a58'); } if (sad) ln([[d * 3.4, -86.6], [d * 7.6, -85.2]], 1, '#5a4030'); });
  bizEl(0, -77, 1.6, 1.3, care === 'ORR' && !well ? '#e8505a' : shade(sk, 0.18)); if (care === 'ORR' && !done('ZSEBKENDO')) bizEl(1.4, -73.6 + Math.sin(time * 3) * 0.6, 1.1, 2.2, '#8fd0f0');
  const open = !happy && (t === 'SPATULA' || t === 'TOROKSPRAY' || t === 'FOGTUKOR' || t === 'FURO' || t === 'TOMES' || ((care === 'TOROK' || care === 'FOG') && got.length >= o.seen && !well));
  if (open) { bizEl(0, -71, 5.2, 4.4, '#7a2a33'); if (care === 'TOROK') bizEl(0, -70, 3, 2.4, done('TOROKSPRAY') ? '#f0a0a8' : '#ff3040'); else { ctx.fillStyle = '#ffffff'; ctx.fillRect(-3.8, -74.4, 7.6, 2.4); ctx.fillStyle = '#ffffff'; ctx.fillRect(1.4, -72.4, 3, 2.8); bizEl(2.9, -71, 0.9, 0.9, done('TOMES') ? '#6fd0c8' : done('FURO') ? '#c8a888' : '#3a2620'); } }
  else { ctx.strokeStyle = '#8a3a2a'; ctx.lineWidth = 1.3; ctx.lineCap = 'round'; ctx.beginPath(); if (sad) ctx.arc(0, -68.5, 3, Math.PI * 1.15, Math.PI * 1.85); else ctx.arc(0, -73, happy ? 4 : 3, 0.25, Math.PI - 0.25); ctx.stroke(); }
  if (done('BOROGATAS')) { ctx.fillStyle = '#9fd4f5'; ctx.fillRect(-10, -92, 20, 6); ctx.fillStyle = '#dff2ff'; ctx.fillRect(-10, -92, 20, 2); } if (happy) bizEmoji('🌟', -6, -55, 9);
}
function drawClinicGuest(s, x, y, u) {                   // a beteg a vizsgálóágyon, a kézben lévő eszközzel
  const o = s.o, done = s.doneT > -Infinity, t = hairWork(s), w = s.work, v = done ? Math.min(1, (time - s.doneT) / BIZ_DONE_T) : 0, off = (1 - Math.min(1, (time - s.t0) / 0.5) + (done ? Math.max(0, (v - 0.75) * 4) : 0)) * W * 0.4, z = clinicNear(o, s.got) && !done;
  ctx.save(); ctx.translate(x, y); ctx.scale(u, u); if (z) { ctx.beginPath(); ctx.rect(-56, -103, 112, 108); ctx.clip(); }
  if (!z) { ctx.fillStyle = '#8a9aa8'; ctx.fillRect(-46, -30, 5, 33); ctx.fillRect(41, -30, 5, 33); ctx.fillStyle = '#ffffff'; ctx.fillRect(-50, -38, 100, 9); ctx.fillStyle = '#9fd4e8'; ctx.fillRect(-50, -29, 100, 3); }
  ctx.save(); ctx.translate(off / u, done ? -Math.abs(Math.sin(time * 7)) * 3 : 0); if (z) { ctx.translate(0, -50); ctx.scale(CLINIC_ZOOM, CLINIC_ZOOM); ctx.translate(0, -CLINIC_FACE); } drawClinicBody(o, s.got, done, t); ctx.restore(); ctx.restore();
  if (!t || !w) return; ctx.save(); ctx.translate(x, y); ctx.scale(u, u); hairRings(clinicSpots(o, t, s.got), w.hit); const j = time - (w.okT || -9) < 0.25 ? Math.sin(time * 50) * 1.2 : 0, q = t === 'KOTES' || t === 'BOROGATAS' || t === 'TEA'; (q ? drawBizThing : drawClinicTool)(t, w.x + (q ? 5 : 11) + j, w.y + (q ? 5 : 11), 28); ctx.restore();
}
function drawClinicCard(s, V) {                          // a falon a karton: láz, vér, vizsgálat – ami kész, az látszik rajta; ami még hátravan, csak egy ? (ne árulja el a jó eszközt)
  const o = s.o, g = s.got, h = Math.min(V.cy * 0.62, V.bubble.x * 1.4), w = Math.min(h * 0.8, V.bubble.x - V.exit.x - 22), x = V.cust.x, y = V.cy - h - 14, rows = [['LAZMERO', `${String(o.temp).replace('.', ',')}°`, o.temp > 37.6 ? '#d0303a' : '#1f8a3a']]; if (CLINIC[o.care].blood) rows.push(['VERVETEL', 'BÁTOR!', '#1f8a3a']); if (CLINIC[o.care].exam) rows.push([CLINIC[o.care].exam, 'KÉSZ', '#1f8a3a']);
  const x0 = Math.max(V.exit.x + 4, Math.min(V.bubble.x - w - 10, x - w / 2)), rh = (h - 22) / 3, f = Math.max(12, Math.min(18, rh * 0.42)); ctx.fillStyle = '#b98552'; ctx.fillRect(x0 - 4, y - 4, w + 8, h + 8); ctx.fillStyle = '#ffffff'; ctx.fillRect(x0, y, w, h); ctx.fillStyle = '#8a949c'; ctx.fillRect(x0 + w / 2 - 14, y - 8, 28, 10);
  rows.forEach(([k, txt, c], i) => { const ry = y + 14 + rh * (i + 0.5), ok = clinicDone(o, g, k), r = Math.min(rh * 0.8, w * 0.36); if (ok) drawClinicTool(k, x0 + r * 0.62, ry, r); else bizText('?', x0 + r * 0.62, ry + r * 0.25, Math.round(r * 0.7), r, '#b8c0c8'); bizText(ok ? txt : '…', x0 + w * 0.68, ry + f * 0.35, f, w * 0.6, ok ? c : '#a0a8b0'); });
}
function drawClinicWish(s, B, dark) {                    // a buborék: előbb a panasz, a vizsgálat után az, amit láttunk (törésnél a röntgenkép: a játékos dönt)
  const o = s.o, c = CLINIC[o.care], x = B.x + B.w / 2, big = Math.max(13, Math.min(24, B.h * 0.16)), ph = B.h - big - 20, y = B.y + 8 + ph / 2, seen = !!c.exam && s.got.length >= o.seen;
  if (seen && c.bone) drawClinicXray(o.care, o.broken, x, y, Math.min(ph, (B.w - 16) / 1.28)); else if (seen) bizEmoji('🔎', B.x + B.w * 0.14, B.y + ph * 0.24, ph * 0.26);
  if (!(seen && c.bone)) { const zoom = c.head ? 2.1 : 1.05, k = ph / 100 * zoom, fy = c.head ? CLINIC_FACE : -47, got = seen ? s.got.slice(0, o.seen) : []; ctx.save(); ctx.beginPath(); ctx.rect(B.x + 3, B.y + 3, B.w - 6, ph + 6); ctx.clip(); if (o.care === 'OLTAS') drawClinicTool('OLTAS', x, y, ph * 0.9); else { ctx.translate(x, y); ctx.scale(k, k); ctx.translate(0, -fy); drawClinicBody(o, o.care === 'HAT' ? o.flow.slice(0, o.exam).map(() => 'KESZ') : got, false, ''); } ctx.restore(); }
  bizText(seen ? (c.bone ? 'ILYEN A CSONTJA' : c.see) : c.say, x, B.y + B.h - 10, big, B.w - 12, seen ? '#2f6b9a' : dark);
}
