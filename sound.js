'use strict';
// Kliens-modul (a game.js ELŐTT töltődik, közös globális tér): betöltéskor csak definiál; a többi modul neveit csak a függvények használják, futás közben.
// ===== A BOLTSOR hangjai (ADR-0068, ADR-0070): minden lépésnek olyan hangja van, ami éppen történik =====
// A zörejek, állatok és emberek hangja a voices.js-ben van (VOICES), itt a dallamok: SOUND = [hullám, kezdő Hz, záró Hz, mikor (mp), meddig (mp), hangerő] sorok.
// Gomb → hang: SOUND_KEY (és a KG_, N, L … előtagok: soundOf); hogy a boltban, a vevőnél és a lépésnél épp mi illik oda: soundCtx, soundSad, soundGlad.
// A böngésző csak érintés / billentyű után enged hangot: soundBind. Ki-be: a 🔊 gomb a boltban vagy N; mentve az eszközön (cica.hang). Új gomb: SOUND_KEY sor (a teszt jelzi, ha hiányzik).
const SOUND_LS = 'cica.hang', SOUND_VOL = 0.9;
const soundTune = (L, d, vol = 0.3, w = 'triangle') => L.map((f, i) => [w, f, f, i * d, d * 1.7, vol]);
const SOUND = Object.freeze({
  nyitas: soundTune([523, 659, 784, 1047], 0.11), unnep: soundTune([523, 659, 784, 1047, 784, 1047], 0.1, 0.24), disz: soundTune([1047, 1319, 1568], 0.06, 0.18, 'sine'),
  altato: soundTune([659, 523, 587, 392], 0.17, 0.17, 'sine'), dallam: soundTune([523, 523, 587, 523, 698, 659], 0.12, 0.2), csengettyu: soundTune([2093, 2353, 2093, 2353], 0.1, 0.14, 'sine'),
  DO: soundTune([523], 0.3), RE: soundTune([587], 0.3), MI: soundTune([659], 0.3), FA: soundTune([698], 0.3), SZO: soundTune([784], 0.3),   // a hangjegy gomb a saját hangját adja
  // a zenedoboz négy halk dallamrésze (szepit.js)
  dal1: soundTune([784, 659, 784, 880, 784, 659], 0.24, 0.07, 'sine'), dal2: soundTune([587, 659, 698, 587, 523, 587], 0.24, 0.07, 'sine'), dal3: soundTune([784, 659, 784, 1047, 880, 784], 0.24, 0.07, 'sine'), dal4: soundTune([698, 587, 659, 494, 523], 0.24, 0.07, 'sine'),
});
const soundHas = (k) => hasOwn(VOICES, k) || hasOwn(SOUND, k);
const SOUND_KEY = Object.freeze(Object.fromEntries(Object.entries({
  puff: 'MUFFIN TORTA FANK ALJA TETO', krem: 'EPRES CSOKIS VANILIAS KREM JBANAN JVANILIA JCSOKI', szoras: 'CUKORKA CSILLAG SZIV SAJT KUKORICA MAG', gyufa: 'GYERTYA', masni: 'ZASZLO RMASNI KMASNI', matrica: 'MATRICA', jaj: 'FEJ HAS MANCS', locs: 'BOROGATAS SZOSZ GIPSZ HAL', kotes: 'KOTES', kortyol: 'TEA ITAL', dorombol: 'SIMI',
  nyujt: 'TESZTA', huppan: 'GOMBA PARADICSOM CSERESZNYE NARANCS GYUMOLCS', csattan: 'SZALAMI SAJTLAP PARAKARIKA', sut: 'SUTO', serceg: 'HUS SUTOVAS', ropog: 'SALATA TOLCSER CSOKITOLCSER CSONT REPA UBORKA SALATALEVEL', nyam: 'ETEL', szal: 'PIROS SARGA LILA FEHER VIRAG', csipp: 'JEGYZEM', gomboc: 'FAGYI GEPER GCSOKI GCSERESZNYE GVANILIA', jeg: 'JEGKREM',
  vau: 'KUTYA', miau: 'MACSKA', szimat: 'NYUL TENGERIMALAC', cincog: 'HORCSOG', vonit: 'FARKAS', futty: 'KAPIBARA', kattog: 'GEKKO', kocog: 'TEKNOS', suhan: 'PLED GOMBOLYAG MELEGITO PIHENES', poraz: 'PORAZ', szena: 'SZENA', kerek: 'KEREK', csobban: 'MEDENCE', tucsok: 'TUCSOK',
  hab: 'SAMPON', viz: 'ZUHANY', ollo: 'OLLO', fesu: 'FESU', gumi: 'GUMI', zummog: 'BOROTVA HAJNYIRO', csillan: 'TUKOR FOGTUKOR', csengo: 'NYITAS', belep: 'BEHOZOM', altato: 'ALVAS', hap: 'KACSA', cupp: 'CUMI', kacag: 'SEGIT',
  pity: 'LAZMERO', cseppen: 'VERVETEL SZEMCSEPP FULCSEPP', pottyan: 'OLTAS', katt: 'LAMPA LAMPA_O FULTUKOR', aaa: 'SPATULA', szivhang: 'FONENDO', rontgen: 'RONTGEN', fujas: 'TOROKSPRAY ORRSPRAY', orrfujas: 'ZSEBKENDO', furo: 'FURO', nyom: 'TOMES TAPINTAS', ecset: 'GFEHER GPIROS GKEK GROZSA ECSET FNATUR FFEHER FPIROS FSARGA FZOLD FROZSA',
  csengettyu: 'KARACSONY', dallam: 'SZULINAP', csip: 'HUSVET', kopp: 'KESZITEM', toll: 'MEGIROM FENYO FCSILLAG ANGYAL HOEMBER FTORTA LUFI FSZIV SZAM NYUSZI FTOJAS CSIBE BARANY', furesz: 'FURESZ', csiszol: 'CSISZOLO', polc: 'POLCRA HAZIKO KO', atad: 'AD FRISS', kesz: 'KESZ',
}).flatMap(([s, L]) => L.split(' ').map((k) => [k, s]))));
function soundOf(k) {                                    // egy gomb vagy szerszám hangja; '' = nincs (a teszt szerint ilyen nem lehet)
  if (hasOwn(SOUND_KEY, k)) return SOUND_KEY[k]; if (hasOwn(PIAC_THING, k)) return PIAC_THING[k][1]; if (/^C\d+$/.test(k) && hasOwn(VOICES, k)) return k;
  const [, p, q] = /^(KG|KT|KC|KP|KB)_(.+)$/.exec(k) || []; if (p) return p === 'KC' ? 'filc' : p === 'KB' ? 'polc' : p === 'KP' ? (hasOwn(KONYV_NOTE, q) ? q : 'toll') : 'lapoz';
  return /^(N\d+|L.)$/.test(k) ? 'betu' : /^B\d$/.test(k) ? 'puff' : /^K\d$/.test(k) ? 'huppan' : '';
}

// ---- mi illik ide: a bolt, a vevő és a lépés szerint ----
const SOUND_PET = Object.freeze({ kutya: ['s_kutya', 'j_kutya', 'v_kutya'], cica: ['s_cica', 'j_cica', 'dorombol'], nyuszi: ['s_nyuszi', 'j_nyuszi', 'v_nyuszi'], maci: ['s_maci', 'j_maci', 'v_maci'] });   // állatorvos: [szomorú, itt fáj, boldog]
const SOUND_CARE = Object.freeze({ TOROK: 'kohog', ORR: 'tusszent', HAS: 'korog', HANYAS: 'korog', KAR: 'jaj', LAB: 'jaj', BOKA: 'jaj', OLTAS: '' });   // a beteg panasza a rendelőben; a többi: nyög
const SOUND_NEED = Object.freeze({ ALVAS: 'asit', TORONY: 'felek', ALAGUT: 'felek' });   // játszóház: a többi kérésnél a baba sír
const SOUND_BOOK = Object.freeze({                       // amit a könyvbe írunk vagy rajzolunk, az írás után meg is szólal
  CICA: 'miau', KISCICAK: 'miau', KIRALY: 'orul', SARKANY: 'morog', UNI: 'nyerit', RAJZ_LO: 'nyerit', ERDO: 'csip', NAPOS: 'csip', RAJZ_NAP: 'csip', TENGER: 'tenger', RAJZ_HAL: 'csobban', HOLD: 'csillan', KINCS: 'ermek', BARAT: 'v_maci', TORTA: 'nyam', RAJZ_ALMA: 'ropog', TERKEP: 'lapoz', POSZTER: 'lapoz',
  BULI: 'taps', CIRKUSZ: 'taps', VERSENY: 'taps', SPORT: 'taps', ALOM: 'horkol', HAZA: 'ajto', RAJZ_HAZ: 'ajto', UTAZAS: 'raketa', ESOS: 'eso', HAVAS: 'szel', RECEPT: 'serceg', VICC: 'kacag', ALLATOK: 'vau', AUTOK: 'duda', KIFESTO: 'filc', KARKOTO: 'poraz', DIVAT: 'masni', LEGGOMB: 'pukkan', MATRICAK: 'matrica',
});
const SOUND_EAT = ['cukraszda', 'pizzeria', 'burgeres', 'fagyizo', 'csokibolt'], SOUND_CRY_T = 9, SOUND_CRY_N = 2;   // ennyi mp-enként és legfeljebb ennyiszer szól újra, aki beteg, és még nem kapott segítséget (egy gombnyomás után megint)
const soundVoice = (o) => 0.88 + (o.who % 4) * 0.08;     // minden vevőnek kicsit más a hangja
const soundSad = (s) => (s.id === 'allatorvos' ? (s.got.length < s.o.hurt.length * 2 ? SOUND_PET[s.o.pet][0] : '') : s.id === 'rendelo' && s.got.length < s.o.flow.length ? SOUND_CARE[s.o.care] ?? 'nyog' : '');   // a beteg panasza, amíg meg nem gyógyult
function soundGlad(s, wait) {                            // a kiszolgált vevő öröme: eszik, nevet, vagy a hazavitt állat szólal meg (az állatorvosnál a simogatásnál)
  if (s.id === 'menhely') soundPlay(soundOf(s.o.adopt), wait); else if (s.id !== 'allatorvos') soundPlay(SOUND_EAT.includes(s.id) ? 'nyam' : 'orul', wait, soundVoice(s.o));
}
function soundCome(s, wait) {                            // új vevő: a bolt csengője, aztán a köszönése vagy a panasza
  const sad = soundSad(s); soundPlay('belep', wait); soundPlay(sad || 'szia', wait + 0.6, s.id === 'allatorvos' ? 1 : soundVoice(s.o)); s.cryT = time + SOUND_CRY_T; s.cryN = 0;
}
function soundIdle(s) {                                  // képkockánként: a beteg, akinek még nem segítettünk, időnként újra szól
  if (!(time >= s.cryT) || s.cryN >= SOUND_CRY_N || s.doneT > -Infinity || s.cash || !soundSad(s)) return; s.cryT = time + SOUND_CRY_T; s.cryN++; soundPlay(soundSad(s), 0, s.id === 'allatorvos' ? 1 : soundVoice(s.o));
}
function soundNeed(b) { soundPlay(SOUND_NEED[b.need] || 'babasir', 0, b.small ? 1.1 : 0.94); }   // játszóház: aki piros körben van
function soundTool(s, t) { soundPlay(t === 'FONENDO' && s.o.care === 'HAS' ? 'korog' : soundOf(t)); }   // a szerszám munka közben
function soundCtx(s, k, was) {                           // egy jó gomb hangja az adott helyzetben
  const o = was.o || {}; if (was.cash) return k[0] === 'N' ? 'gep' : soundOf(k);
  if (s.id === 'allatorvos' && (BIZ_SPOT.includes(k) || k === 'SIMI')) return SOUND_PET[o.pet][k === 'SIMI' ? 2 : 1];
  if (k !== 'KESZ' && hairWork(s)) return 'csipp';       // a szerszámot most csak kézbe vettük: akkor szól, amikor dolgozik
  if (s.id === 'fabrika' && o.day === 'delutan' && !o.make && hasOwn(FAB_FORM, k)) return 'polc';
  if (s.id === 'cukraszda') { if (/^N\d+$/.test(k)) return 'gyufa'; if (/^L.$/.test(k)) return 'krem'; } return soundOf(k);   // gyertyagyújtás; a nevet krémmel írjuk
}

// ---- lejátszás ----
const snd = { on: true, ctx: null, out: null, noise: null, buf: {}, log: [], last: {} };   // log: a legutóbb megszólalt receptek (a teszthez)
function soundLoad() { try { snd.on = typeof localStorage === 'undefined' || localStorage.getItem(SOUND_LS) !== '0'; } catch (e) { snd.on = true; } }
function soundSet(on) { snd.on = !!on; try { localStorage.setItem(SOUND_LS, on ? '1' : '0'); } catch (e) { /* nem kritikus */ } if (snd.out) snd.out.gain.value = on ? SOUND_VOL : 0; if (on) { soundWake(); soundPlay('jo'); } }
function soundWake() {                                   // érintésre / billentyűre: a hangkeltő létrejön, illetve felébred
  if (!snd.on || typeof window === 'undefined') return; const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
  try {
    if (!snd.ctx) { const c = snd.ctx = new A(); snd.buf = {}; snd.out = c.createGain(); snd.out.gain.value = SOUND_VOL; snd.out.connect(c.destination); const b = snd.noise = c.createBuffer(1, c.sampleRate, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    if (snd.ctx.state !== 'running' && snd.ctx.resume) { const p = snd.ctx.resume(); if (p && p.catch) p.catch(() => {}); }
  } catch (e) { snd.ctx = null; snd.out = null; }        // hang nélkül is megy minden
}
function soundPlay(name, wait = 0, rate = 1) {           // egy hang, wait mp múlva, rate-szeres magassággal; ugyanaz röviden egymás után csak egyszer
  if (!snd.on || !soundHas(name) || Math.abs(time - (snd.last[name] ?? -9)) < (hasOwn(VOICES, name) ? Math.max(0.07, Math.min(0.3, VOICES[name][0] * 0.5)) : 0.07)) return; snd.last[name] = time; snd.log.push(name); if (snd.log.length > 24) snd.log.shift();
  const c = snd.ctx; if (!c || !snd.out || c.state !== 'running') return;   // ha a böngésző még nem enged hangot, a kimaradt hang nem torlódik fel
  try {
    if (hasOwn(VOICES, name)) {                          // élethű hang: egyszer elkészül, utána tárolva; minden megszólalás egy hajszállal más
      if (!snd.buf[name]) { const B = voiceMake(name), b = c.createBuffer(1, B.length, VOICE_RATE); b.getChannelData(0).set(B); snd.buf[name] = b; }
      const src = c.createBufferSource(); src.buffer = snd.buf[name]; src.playbackRate.value = rate * (0.97 + Math.random() * 0.06); src.connect(snd.out); src.start(c.currentTime + wait + 0.005); return;
    }
    for (const [w, f0, f1, at, len, vol] of SOUND[name]) {
      const t = c.currentTime + wait + at + 0.005, g = c.createGain(), noise = w === 'zaj', src = noise ? c.createBufferSource() : c.createOscillator(); let f = src.frequency;
      if (noise) { src.buffer = snd.noise; src.loop = true; const q = c.createBiquadFilter(); q.type = 'bandpass'; q.Q.value = 1.1; f = q.frequency; src.connect(q); q.connect(g); } else { src.type = w; src.connect(g); }
      f.setValueAtTime(f0, t); f.exponentialRampToValueAtTime(f1, t + len); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(noise ? vol * 1.6 : vol, t + Math.min(0.012, len / 3)); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
      g.connect(snd.out); src.start(t); src.stop(t + len + 0.02);
    }
  } catch (e) { /* a hang nem kritikus */ }
}
function soundPick(s, k, ok, was) {                      // egy gomb után: a művelet hangja, feladatnál a jó válasz jele, a végén a pénz; was: a gomb előtti helyzet { task, cash, o }
  if (!ok) { if (s.badT === time) soundPlay('hibas'); return; }
  soundPlay(soundCtx(s, k, was)); if (was.task) soundPlay('jo', 0.35); s.cryT = Math.max(s.cryT || 0, time + 5); s.cryN = 0;
  if (s.id === 'jatszohaz') { if (k === 'BEHOZOM') soundPlay('szia', 0.6, 1.15); else if (k !== 'ALVAS' && k !== 'SEGIT') soundPlay('kacag', 0.9, 1.1); return; }
  if (s.id === 'allatorvos' && k === 'SIMI' && was.o.pet === 'cica') soundPlay('miau', 0.5); if (k.startsWith('KP_') && hasOwn(SOUND_BOOK, k.slice(3))) soundPlay(SOUND_BOOK[k.slice(3)], 0.75);
  if (s.cash && !was.cash) soundPlay('ermek', 0.4); if (s.doneT === time) { soundPlay('penz', 0.35); soundGlad(s, 1); if (s.deco) soundPlay('unnep', 1.9); }
}
function soundBind() {                                   // csak a BOLTSOR-on ébred: máshol nincs hang
  const wake = () => { if (player.inHouse && player.inHouse.type === 'uzlet') soundWake(); }; soundLoad();
  if (typeof document !== 'undefined' && document.addEventListener) for (const t of ['pointerup', 'touchend', 'keydown']) document.addEventListener(t, wake, true);
}
