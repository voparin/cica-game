'use strict';
// Kliens-modul (a game.js ELŐTT töltődik, közös globális tér): betöltéskor csak definiál; a többi modul neveit csak a függvények használják, futás közben.
// ===== A BOLTSOR hangjai (ADR-0068): minden lépésnek saját, rövid hangja van =====
// Nincs hangfájl: a SOUND receptjeit a böngésző hangkeltője (Web Audio) játssza le. Recept = hangok listája: [hullám, kezdő Hz, záró Hz, mikor (mp), meddig (mp), hangerő];
// hullám: 'sine' | 'triangle' | 'square' | 'sawtooth', vagy 'zaj' (szűrt sustorgás, a Hz a szűrő közepe; a szűrő halkít, ezért 1,6-szoros). Gomb → recept: SOUND_KEY (és a KG_, C10, NÉV-betű … előtagok: soundOf).
// A böngésző csak érintés / billentyű után enged hangot: soundBind. Ki-be: a 🔊 gomb a boltban vagy N; mentve az eszközön (cica.hang). Új gomb: SOUND_KEY sor (a teszt jelzi, ha hiányzik).
const SOUND_LS = 'cica.hang', SOUND_VOL = 0.9;
const soundRep = (n, gap, f) => Array.from({ length: n }, (_, i) => f(i, i * gap)).flat(1);   // n-szer ugyanaz, gap mp-enként
const soundTune = (L, d, vol = 0.3, w = 'triangle') => L.map((f, i) => [w, f, f, i * d, d * 1.7, vol]);
const SOUND = Object.freeze({
  // keret: vevő, válasz, pénz, bolt
  belep: soundTune([784, 988], 0.13, 0.22, 'sine'), nyitas: soundTune([523, 659, 784, 1047], 0.11), vasarlas: [['zaj', 2500, 900, 0, 0.12, 0.3], ...soundTune([1319, 1760], 0.09, 0.25).map((q) => [q[0], q[1], q[2], q[3] + 0.12, q[4], q[5]])], ajto: [['sine', 240, 150, 0, 0.16, 0.3], ['zaj', 500, 300, 0.1, 0.12, 0.25]],
  lep: [['sine', 520, 520, 0, 0.04, 0.12]], jo: soundTune([659, 988], 0.09, 0.24), hibas: [['sine', 330, 294, 0, 0.16, 0.2], ['sine', 294, 262, 0.17, 0.22, 0.17]], kesz: soundTune([587, 740, 880], 0.08, 0.24), atad: [['sine', 440, 660, 0, 0.16, 0.25], ['zaj', 1800, 2600, 0, 0.1, 0.12]],
  penz: [['zaj', 3000, 1500, 0, 0.07, 0.25], ['triangle', 1568, 1568, 0.07, 0.12, 0.25], ['triangle', 2093, 2093, 0.16, 0.35, 0.25]], ermek: soundRep(3, 0.09, (i, t) => [['triangle', 2300 + i * 260, 2200 + i * 260, t, 0.13, 0.17]]), unnep: soundTune([523, 659, 784, 1047, 784, 1047], 0.1, 0.24), szol: [['sine', 520, 700, 0, 0.12, 0.24], ['sine', 700, 540, 0.14, 0.2, 0.22]],
  csipp: [['triangle', 660, 820, 0, 0.07, 0.22]], ding: [['sine', 1760, 1760, 0, 0.7, 0.28], ['sine', 3520, 3520, 0, 0.3, 0.08]],
  // konyha
  puff: [['sine', 190, 90, 0, 0.13, 0.42], ['zaj', 700, 300, 0, 0.1, 0.18]], krem: [['zaj', 350, 1100, 0, 0.26, 0.4], ['sine', 260, 380, 0, 0.22, 0.12]], szoras: soundRep(6, 0.045, (i, t) => [['zaj', 4500 + i % 3 * 900, 5200, t, 0.035, 0.28], ['sine', 1900 + i * 170, 1900 + i * 170, t, 0.05, 0.06]]), disz: soundTune([1047, 1319, 1568], 0.06, 0.18, 'sine'),
  nyujt: [['zaj', 260, 520, 0, 0.2, 0.42], ['zaj', 520, 260, 0.22, 0.22, 0.42]], locs: [['zaj', 900, 300, 0, 0.16, 0.36], ['sine', 420, 180, 0.02, 0.14, 0.24]], huppan: [['sine', 380, 210, 0, 0.1, 0.36]], sut: [['zaj', 3200, 2600, 0, 1.6, 0.16], ['zaj', 900, 700, 0, 1.4, 0.12]], serceg: [['zaj', 3600, 2800, 0, 0.5, 0.26]], ropog: soundRep(3, 0.06, (i, t) => [['zaj', 1700 + i * 400, 1300, t, 0.045, 0.42]]), gomboc: [['sine', 260, 620, 0, 0.12, 0.34], ['sine', 620, 300, 0.12, 0.07, 0.2]],
  // virág, csomag, állatok
  szal: [['triangle', 880, 1100, 0, 0.08, 0.2], ['zaj', 2600, 3400, 0, 0.07, 0.16]], masni: [['zaj', 1200, 4200, 0, 0.2, 0.26], ['sine', 1175, 1175, 0.2, 0.16, 0.14]], csomag: [['zaj', 1500, 2300, 0, 0.09, 0.26], ['sine', 330, 440, 0.08, 0.1, 0.24]],
  vau: soundRep(2, 0.17, (i, t) => [['sawtooth', 330, 170, t, 0.11, 0.18], ['zaj', 700, 400, t, 0.09, 0.2]]), miau: [['triangle', 560, 860, 0, 0.16, 0.26], ['triangle', 860, 500, 0.16, 0.26, 0.24]], cincog: soundRep(3, 0.09, (i, t) => [['sine', 2300, 2800, t, 0.06, 0.16]]), vonit: [['sine', 330, 620, 0, 0.3, 0.26], ['sine', 620, 430, 0.3, 0.45, 0.24]], futty: [['sine', 1000, 1500, 0, 0.16, 0.2], ['sine', 1500, 1150, 0.18, 0.16, 0.18]], szimat: soundRep(3, 0.1, (i, t) => [['zaj', 1500, 2100, t, 0.055, 0.26]]), kattog: soundRep(4, 0.06, (i, t) => [['square', 1100, 700, t, 0.025, 0.1]]), kocog: soundRep(2, 0.14, (i, t) => [['sine', 300, 240, t, 0.07, 0.34]]),
  dorombol: soundRep(8, 0.06, (i, t) => [['triangle', 95, 80, t, 0.045, 0.42]]), jaj: [['sine', 620, 440, 0, 0.24, 0.24]],
  // fodrász
  hab: soundRep(4, 0.06, (i, t) => [['sine', 500 + i * 140, 900 + i * 140, t, 0.05, 0.16], ['zaj', 2600, 3300, t, 0.05, 0.12]]), viz: [['zaj', 2300, 1800, 0, 0.5, 0.24], ['zaj', 5200, 4600, 0, 0.45, 0.12]], ollo: soundRep(2, 0.13, (i, t) => [['zaj', 5200, 6400, t, 0.03, 0.4], ['zaj', 4000, 3000, t + 0.045, 0.03, 0.34]]), fesu: [['zaj', 2000, 3400, 0, 0.18, 0.24]], gumi: [['triangle', 300, 520, 0, 0.09, 0.28], ['triangle', 420, 240, 0.09, 0.12, 0.24]], zummog: [['sawtooth', 130, 145, 0, 0.32, 0.11], ['zaj', 1200, 1200, 0, 0.3, 0.07]], csillan: soundTune([1568, 2093, 2637], 0.05, 0.12, 'sine'),
  // játszóház
  kortyol: soundRep(3, 0.13, (i, t) => [['sine', 300, 480 + i * 50, t, 0.08, 0.3]]), altato: soundTune([659, 523, 587, 392], 0.17, 0.17, 'sine'), hap: soundRep(2, 0.15, (i, t) => [['square', 620, 420, t, 0.1, 0.09]]), cupp: [['sine', 700, 1150, 0, 0.05, 0.3], ['sine', 500, 900, 0.12, 0.05, 0.24]], hopp: [['sine', 330, 880, 0, 0.22, 0.26]],
  // rendelő
  pity: soundRep(2, 0.14, (i, t) => [['sine', 1650, 1650, t, 0.08, 0.2]]), cseppen: [['sine', 900, 1500, 0, 0.05, 0.28], ['sine', 1500, 700, 0.05, 0.08, 0.16]], pottyan: [['sine', 700, 1100, 0, 0.08, 0.24], ['sine', 1319, 1319, 0.1, 0.16, 0.16]], katt: [['zaj', 3200, 2400, 0, 0.025, 0.45], ['sine', 1100, 1100, 0.02, 0.06, 0.14]], aaa: [['triangle', 330, 392, 0, 0.42, 0.24]], szivhang: soundRep(2, 0.42, (i, t) => [['sine', 95, 60, t, 0.1, 0.6], ['sine', 80, 52, t + 0.15, 0.1, 0.45]]), rontgen: [['sawtooth', 110, 220, 0, 0.35, 0.08], ['sine', 1320, 1320, 0.36, 0.16, 0.2]], fujas: soundRep(2, 0.16, (i, t) => [['zaj', 4300, 5200, t, 0.11, 0.24]]), orrfujas: [['sawtooth', 210, 160, 0, 0.26, 0.11], ['zaj', 900, 600, 0, 0.28, 0.24]], furo: [['sawtooth', 420, 520, 0, 0.32, 0.07], ['sine', 1200, 1350, 0, 0.3, 0.07]], nyom: [['zaj', 420, 260, 0, 0.14, 0.4], ['sine', 330, 392, 0.1, 0.12, 0.2]],
  // műhely
  csengettyu: soundRep(4, 0.1, (i, t) => [['sine', 2093 + (i % 2) * 260, 2093 + (i % 2) * 260, t, 0.12, 0.14]]), dallam: soundTune([523, 523, 587, 523, 698, 659], 0.12, 0.2), csip: soundRep(3, 0.13, (i, t) => [['sine', 2500, 3300, t, 0.05, 0.16], ['sine', 3300, 2700, t + 0.05, 0.04, 0.12]]), kopp: soundRep(2, 0.12, (i, t) => [['sine', 420, 280, t, 0.05, 0.42], ['zaj', 1300, 900, t, 0.03, 0.26]]), furesz: soundRep(2, 0.13, (i, t) => [['zaj', i ? 1500 : 1000, i ? 1000 : 1500, t, 0.12, 0.34]]), csiszol: soundRep(2, 0.12, (i, t) => [['zaj', 3300, 3900, t, 0.1, 0.2]]), ecset: [['zaj', 1100, 1900, 0, 0.2, 0.26], ['sine', 440, 587, 0.02, 0.14, 0.12]], polc: [['sine', 220, 160, 0, 0.09, 0.42], ['triangle', 784, 784, 0.1, 0.16, 0.18]], csengo: soundRep(3, 0.12, (i, t) => [['sine', 1568, 1568, t, 0.2, 0.2], ['sine', 2349, 2349, t, 0.1, 0.07]]),
  // könyv és írás; a hangjegy gomb a saját hangját adja
  lapoz: [['zaj', 1500, 3600, 0, 0.17, 0.3]], toll: soundRep(3, 0.07, (i, t) => [['zaj', 2700 + i * 300, 3500, t, 0.05, 0.22]]), DO: soundTune([523], 0.3), RE: soundTune([587], 0.3), MI: soundTune([659], 0.3), FA: soundTune([698], 0.3), SZO: soundTune([784], 0.3),
  // a zenedoboz négy halk dallamrésze (szepit.js)
  dal1: soundTune([784, 659, 784, 880, 784, 659], 0.24, 0.07, 'sine'), dal2: soundTune([587, 659, 698, 587, 523, 587], 0.24, 0.07, 'sine'), dal3: soundTune([784, 659, 784, 1047, 880, 784], 0.24, 0.07, 'sine'), dal4: soundTune([698, 587, 659, 494, 523], 0.24, 0.07, 'sine'),
  // érmék: a nagyobb pénz mélyebben csendül
  C5: soundTune([2637, 3136], 0.05, 0.16), C10: soundTune([2093, 2637], 0.05, 0.18), C20: soundTune([1760, 2217], 0.06, 0.2), C50: soundTune([1319, 1760], 0.07, 0.22),
});
const SOUND_KEY = Object.freeze(Object.fromEntries(Object.entries({
  puff: 'MUFFIN TORTA FANK ALJA TETO TAPINTAS MELEGITO', krem: 'EPRES CSOKIS VANILIAS KREM', szoras: 'CUKORKA CSILLAG SZIV SAJT', disz: 'GYERTYA CSERESZNYE ZASZLO VIRAG MATRICA', jaj: 'FEJ HAS MANCS', locs: 'BOROGATAS SZOSZ PARAKARIKA GIPSZ', kortyol: 'TEA ITAL', masni: 'KOTES RMASNI KMASNI', dorombol: 'SIMI',
  nyujt: 'TESZTA', huppan: 'GOMBA PARADICSOM SZALAMI KUKORICA SAJTLAP', sut: 'SUTO', serceg: 'HUS SUTOVAS', ropog: 'SALATA TOLCSER CSOKITOLCSER ETEL', szal: 'PIROS SARGA LILA FEHER', csipp: 'FAGYI JEGKREM JEGYZEM', gomboc: 'JBANAN JVANILIA JCSOKI GEPER GCSOKI GCSERESZNYE GVANILIA',
  vau: 'KUTYA', miau: 'MACSKA', szimat: 'NYUL TENGERIMALAC', cincog: 'HORCSOG', vonit: 'FARKAS', futty: 'KAPIBARA', kattog: 'GEKKO', kocog: 'TEKNOS', csomag: Object.values(BIZ_ADOPT).flatMap((q) => q.own).join(' '),
  hab: 'SAMPON', viz: 'ZUHANY', ollo: 'OLLO', fesu: 'FESU', gumi: 'GUMI', zummog: 'BOROTVA HAJNYIRO', csillan: 'TUKOR FOGTUKOR', csengo: 'BEHOZOM NYITAS', altato: 'ALVAS PIHENES', hap: 'KACSA', cupp: 'CUMI', hopp: 'SEGIT',
  pity: 'LAZMERO', cseppen: 'VERVETEL SZEMCSEPP FULCSEPP', pottyan: 'OLTAS', katt: 'LAMPA_O FULTUKOR', aaa: 'SPATULA', szivhang: 'FONENDO', rontgen: 'RONTGEN', fujas: 'TOROKSPRAY ORRSPRAY', orrfujas: 'ZSEBKENDO', furo: 'FURO', nyom: 'TOMES', ecset: 'GFEHER GPIROS GKEK GROZSA ECSET FNATUR FFEHER FPIROS FSARGA FZOLD FROZSA',
  csengettyu: 'KARACSONY', dallam: 'SZULINAP', csip: 'HUSVET', kopp: 'KESZITEM FENYO FCSILLAG ANGYAL HOEMBER FTORTA LUFI FSZIV SZAM NYUSZI FTOJAS CSIBE BARANY', furesz: 'FURESZ', csiszol: 'CSISZOLO', polc: 'POLCRA', toll: 'MEGIROM', atad: 'AD FRISS', kesz: 'KESZ',
}).flatMap(([s, L]) => L.split(' ').map((k) => [k, s]))));
function soundOf(k) {                                    // egy gomb vagy szerszám hangja; '' = nincs (a teszt szerint ilyen nem lehet)
  if (hasOwn(SOUND_KEY, k)) return SOUND_KEY[k]; if (/^C\d+$/.test(k) && hasOwn(SOUND, k)) return k;
  const [, p, q] = /^(KG|KT|KC|KP|KB)_(.+)$/.exec(k) || []; if (p) return p === 'KC' ? 'ecset' : p === 'KB' ? 'polc' : p === 'KP' ? (hasOwn(KONYV_NOTE, q) ? q : 'toll') : 'lapoz';
  return /^(N\d+|L.)$/.test(k) ? 'toll' : /^B\d$/.test(k) ? 'puff' : /^K\d$/.test(k) ? 'csillan' : '';
}

// ---- lejátszás ----
const snd = { on: true, ctx: null, out: null, noise: null, log: [], last: {} };   // log: a legutóbb megszólalt receptek (a teszthez)
function soundLoad() { try { snd.on = typeof localStorage === 'undefined' || localStorage.getItem(SOUND_LS) !== '0'; } catch (e) { snd.on = true; } }
function soundSet(on) { snd.on = !!on; try { localStorage.setItem(SOUND_LS, on ? '1' : '0'); } catch (e) { /* nem kritikus */ } if (snd.out) snd.out.gain.value = on ? SOUND_VOL : 0; if (on) { soundWake(); soundPlay('jo'); } }
function soundWake() {                                   // érintésre / billentyűre: a hangkeltő létrejön, illetve felébred
  if (!snd.on || typeof window === 'undefined') return; const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
  try {
    if (!snd.ctx) { const c = snd.ctx = new A(); snd.out = c.createGain(); snd.out.gain.value = SOUND_VOL; snd.out.connect(c.destination); const b = snd.noise = c.createBuffer(1, c.sampleRate, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    if (snd.ctx.state !== 'running' && snd.ctx.resume) { const p = snd.ctx.resume(); if (p && p.catch) p.catch(() => {}); }
  } catch (e) { snd.ctx = null; snd.out = null; }        // hang nélkül is megy minden
}
function soundPlay(name, wait = 0) {                     // egy recept, wait mp múlva; ugyanaz 0,07 mp-en belül csak egyszer
  if (!snd.on || !hasOwn(SOUND, name) || Math.abs(time - (snd.last[name] ?? -9)) < 0.07) return; snd.last[name] = time; snd.log.push(name); if (snd.log.length > 24) snd.log.shift();
  const c = snd.ctx; if (!c || !snd.out || c.state !== 'running') return;   // ha a böngésző még nem enged hangot, a kimaradt hang nem torlódik fel
  try {
    for (const [w, f0, f1, at, len, vol] of SOUND[name]) {
      const t = c.currentTime + wait + at + 0.005, g = c.createGain(), noise = w === 'zaj', src = noise ? c.createBufferSource() : c.createOscillator(); let f = src.frequency;
      if (noise) { src.buffer = snd.noise; src.loop = true; const q = c.createBiquadFilter(); q.type = 'bandpass'; q.Q.value = 1.1; f = q.frequency; src.connect(q); q.connect(g); } else { src.type = w; src.connect(g); }
      f.setValueAtTime(f0, t); f.exponentialRampToValueAtTime(f1, t + len); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(noise ? vol * 1.6 : vol, t + Math.min(0.012, len / 3)); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
      g.connect(snd.out); src.start(t); src.stop(t + len + 0.02);
    }
  } catch (e) { /* a hang nem kritikus */ }
}
function soundPick(s, k, ok, was) {                      // egy gomb után: a művelet hangja, feladatnál a jó válasz jele, a végén a pénz; was: a gomb előtti helyzet { task, cash }
  if (!ok) { if (s.badT === time) soundPlay('hibas'); return; }
  soundPlay(soundOf(k)); if (was.task) soundPlay('jo', 0.22);
  if (s.cash && !was.cash) soundPlay('ermek', 0.3); if (s.doneT === time) { soundPlay('penz', 0.3); if (s.deco) soundPlay('unnep', 0.9); }
}
function soundBind() {                                   // csak a BOLTSOR-on ébred: máshol nincs hang
  const wake = () => { if (player.inHouse && player.inHouse.type === 'uzlet') soundWake(); }; soundLoad();
  if (typeof document !== 'undefined' && document.addEventListener) for (const t of ['pointerup', 'touchend', 'keydown']) document.addEventListener(t, wake, true);
}
