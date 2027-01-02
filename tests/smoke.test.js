'use strict';
// Füstteszt: a game.js-t egy kamu böngészőkörnyezetben futtatja, és ellenőrzi a csonk fő funkcióit.
// Futtatás: node tests/smoke.test.js   (kilépési kód 0 = minden rendben, függőség nélkül)

const fs = require('fs');
const path = require('path');

// --- kamu böngésző (canvas, window, requestAnimationFrame) ---
const ctxStub = new Proxy({}, {
  get: (t, p) => {
    if (p in t) return t[p];
    if (p === 'measureText') return txt => ({ width: String(txt).length * 7 });
    return () => {};
  },
  set: (t, p, v) => { t[p] = v; return true; },
});
const mkCanvas = () => ({ width: 0, height: 0, getContext: () => ctxStub });
const listeners = Object.create(null);
let rafCb = null, now = 0;
const lsStore = Object.create(null);                 // kamu localStorage a mentés-teszthez
global.localStorage = {
  getItem: k => (k in lsStore ? lsStore[k] : null),
  setItem: (k, v) => { lsStore[k] = String(v); },
  removeItem: k => { delete lsStore[k]; },
};
global.window = {
  innerWidth: 1280, innerHeight: 720,
  addEventListener: (e, f) => (listeners[e] = f),
  location: { hostname: 'localhost', host: 'localhost:8080', protocol: 'http:' },
  WebSocket: undefined,   // a smoke tesztben nincs valódi hálózat; a kapcsolatot a szerverteszt fedi
  localStorage: global.localStorage,
};
global.document = { getElementById: mkCanvas, createElement: mkCanvas };
global.performance = { now: () => now };
// A CI (GitHub Actions, CI=true) gépe a kamu-vászonnal ~3,5× lassabb, mint egy fejlesztői gép: az időmérő perf-tesztek ott ne bukjanak el (PERF_SLACK felülírja; 1 = szigorú).
{ const slack = +(process.env.PERF_SLACK || (process.env.CI ? 4 : 1)); if (slack > 1) { const hr = process.hrtime.bigint.bind(process.hrtime); process.hrtime.bigint = () => hr() / BigInt(Math.round(slack)); } }
global.requestAnimationFrame = f => (rafCb = f);

let failed = 0;
const P_noSale = () => { if (G.player.inHouse) G.player.inHouse.sale = null; };   // a napi akció kikapcsolása a teljes árral számoló tesztekhez
function check(name, cond) { console.log(`${cond ? '✓' : '✗'} ${name}`); if (!cond) failed++; }

// --- a játék betöltése ---
eval(fs.readFileSync(path.join(__dirname, '..', 'world.js'), 'utf8'));   // a világ-modul (global.World) a game.js előtt töltődik
eval(fs.readFileSync(path.join(__dirname, '..', 'traffic.js'), 'utf8')); // a forgalom (global.Traffic) a world.js után, a game.js előtt (mint az index.html-ben)
// a kliens-scriptek az index.html sorrendjében (a world.js és a traffic.js fent külön töltődik, a többi – ma a game.js – egy összefűzött forrás: több modulnál is egyetlen eval, hogy a const/let közös maradjon)
const SCRIPTS = [...fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8').matchAll(/<script src="([^"?]+)/g)].map((m) => m[1]);
const src = SCRIPTS.filter((f) => f !== 'world.js' && f !== 'traffic.js').map((f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8')).join('\n') + '\n' + fs.readFileSync(path.join(__dirname, 'testexport.js'), 'utf8');
eval(src);
const G = global.G;

{   // a G (tesztfelület) kulcsainak pillanatképe: egy kulcs sem tűnhet el csendben (refaktornál); újakat a `G_KEYS=1 node tests/smoke.test.js` frissíti
  const kf = path.join(__dirname, 'fixtures', 'g-keys.json'), now = Object.keys(G).sort();
  if (process.env.G_KEYS) fs.writeFileSync(kf, JSON.stringify(now, null, 0).replace(/","/g, '",\n"') + '\n');
  const was = JSON.parse(fs.readFileSync(kf, 'utf8')), lost = was.filter((k) => !(k in G));
  check('a G kulcsai megvannak a pillanatképből (tests/fixtures/g-keys.json)', lost.length === 0 && was.length > 300); if (lost.length) console.log('  hiányzik: ' + lost.join(', '));
}
check('a game.js lefut és közzéteszi a felületét (G)', !!G && !!G.player && !!G.net);

// --- Átállás a World-re (régió-alapú világ) ---
const SP = World.spawnPoint();                         // a kezdőpont: a (0,0) város főutcáján
// a kezdőponthoz legközelebbi házak (az útkereső PATH_MAX-on belül)
const NEAR = G.housesIn(SP.x, SP.y, 1500).slice().sort((a, b) => Math.hypot(a.x - SP.x, a.y - SP.y) - Math.hypot(b.x - SP.x, b.y - SP.y));
check('a játékos a World.spawnPoint()-on indul (nem a (0,0)-n), és G.spawnPoint ugyanazt adja', (() => {
  const g = typeof G.spawnPoint === 'function' ? G.spawnPoint() : null;
  return !!g && g.x === SP.x && g.y === SP.y && G.player.x === SP.x && G.player.y === SP.y && (SP.x !== 0 || SP.y !== 0);
})());
check('a kezdőpont szabad (blockedAt hamis) és úton van (G.onRoad)', G.blockedAt(SP.x, SP.y, 12) === false && G.onRoad(SP.x, SP.y) === true);
// A szigeten egyetlen tó van: a KÉT közeli tavat igénylő teszt a szűretlen generátoron (World.gen) fut, minden más a szigeten.
const SZIGET = Object.fromEntries(Object.keys(World.gen).map(k => [k, World[k]]));
const vegtelen = (fn) => { Object.assign(World, World.gen); try { return fn(); } finally { Object.assign(World, SZIGET); } };
// egy tó / hegy akadály-körei (a tájból, determinisztikusan): az első talált régió foltja
function clusterOf(kind) {
  for (let d = 0; d <= 6; d++) for (let rx = -d; rx <= d; rx++) for (let ry = -d; ry <= d; ry++) {
    if (Math.max(Math.abs(rx), Math.abs(ry)) !== d) continue;
    const T = World.terrainAt(rx, ry), parts = kind === 'to' ? T.lakes : T.peaks;
    if (parts.length) return parts.map(c => ({ x: c.x, y: c.y, r: c.r }));
  }
  return null;
}
const LAKE = clusterOf('to'), PEAKS = clusterOf('hegy');
// a kör szélén (kifelé), egyik körön sem belül, szabad pont – a kör közepe felé indulunk innen
function edgeStart(cl, pad) {
  for (const c of cl) for (let k = 0; k < 16; k++) {
    const ang = k * Math.PI / 8, x = c.x + Math.cos(ang) * (c.r + pad), y = c.y + Math.sin(ang) * (c.r + pad);
    if (cl.some(o => Math.hypot(x - o.x, y - o.y) < o.r + pad - 1)) continue;
    if (G.treesIn(x, y, pad + 40).length || G.housesIn(x, y, 200).length) continue;
    return { c, x, y };
  }
  return null;
}
check('van tó és hegy a szigeten (a tesztek alapja)', !!LAKE && !!PEAKS && [LAKE, PEAKS].every(cl => cl.every(c => World.inIsland(c.x, c.y))));
check('a gyalogos nem tud a tóba sétálni (a tó szélétől a közepe felé)', (() => {
  const s = edgeStart(LAKE, 14); if (!s) return false;
  G.navClear(); G.player.inHouse = null; G.player.riding = null; G.player.x = s.x; G.player.y = s.y;
  G.navSet({ x: s.c.x, y: s.c.y }, [{ x: s.c.x, y: s.c.y }]);
  let ok = true;
  for (let i = 0; i < 120; i++) { G.updatePlayer(0.016); if (LAKE.some(c => Math.hypot(G.player.x - c.x, G.player.y - c.y) < c.r)) ok = false; }
  G.navClear(); G.player.x = SP.x; G.player.y = SP.y; return ok;
})());
check('a jármű nem hajt át a hegyen (a hegy szélétől a csúcs felé gyorsítva)', (() => {
  const s = edgeStart(PEAKS, 40); if (!s) return false;
  const v = { x: s.x, y: s.y, angle: Math.atan2(s.c.y - s.y, s.c.x - s.x), speed: 0, kind: 'auto' };
  let ok = true;
  for (let i = 0; i < 200; i++) { G.updateVehiclePhysics(v, { fwd: 1, turn: 0 }, 0.016); if (PEAKS.some(c => Math.hypot(v.x - c.x, v.y - c.y) < c.r)) ok = false; }
  return ok;
})());
check('az útkereső a tavat megkerülő, ütközésmentes utat ad (a tó két oldala között)', (() => {
  const x0 = Math.min(...LAKE.map(c => c.x - c.r)) - 60, x1 = Math.max(...LAKE.map(c => c.x + c.r)) + 60;
  const cy = LAKE.reduce((s, c) => s + c.y, 0) / LAKE.length;
  for (const dy of [0, 60, -60, 120, -120, 180, -180]) {
    const a = { x: x0, y: cy + dy }, b = { x: x1, y: cy + dy };
    if (G.blockedAt(a.x, a.y, 12) || G.blockedAt(b.x, b.y, 12) || G.lineClear(a.x, a.y, b.x, b.y, 12)) continue;
    const p = G.findPath(a.x, a.y, b.x, b.y, 12);
    if (!p || p.length < 2) return false;
    let px = a.x, py = a.y;
    for (const w of p) { if (!G.lineClear(px, py, w.x, w.y, 12)) return false; px = w.x; py = w.y; }
    return Math.hypot(px - b.x, py - b.y) < 25;
  }
  return false;                                           // kell lennie a tavon átvágó, két szabad végpontú szakasznak
})());
check('a világjárművek az úton kívül állnak (a csónak a vízben), van köztük autó, gazdátlan ló viszont nincs (a kezdőpont körül)', (() => {
  const v = G.vehiclesIn(SP.x, SP.y, 3000);
  return v.length > 0 && v.every(x => x.kind === 'csonak' ? World.inWater(x.x, x.y) : !G.onRoad(x.x, x.y)) && v.some(x => x.kind === 'auto') && !v.some(x => x.kind === 'lo');
})());
check('a vehiclesIn a World.vehicleSlotsIn és boatSlotsIn helyeit adja (azonos id, hely, irány)', (() => {
  const a = G.vehiclesIn(SP.x, SP.y, 2500), b = [...World.vehicleSlotsIn(SP.x, SP.y, 2500), ...World.boatSlotsIn(SP.x, SP.y, 2500)];
  return a.length === b.length && b.every(s => a.some(v => v.id === s.id && v.x === s.x && v.y === s.y && v.a === s.a && v.angle === s.a && v.speed === 0));
})());
check('a mozgatott jármű az új helyén jelenik meg, a vehiclesIn a movedVehicles-t is visszaadja', (() => {
  const v0 = G.vehiclesIn(SP.x, SP.y, 3000)[0];
  G.setVehicleMoved(v0.id, { x: v0.x + 4777, y: v0.y + 3555, angle: 1, speed: 0, kind: v0.kind, color: v0.color });
  const far = G.vehiclesIn(v0.x + 4777, v0.y + 3555, 50).find(w => w.id === v0.id);
  const near = G.vehiclesIn(v0.x, v0.y, 10).find(w => w.id === v0.id);   // a régi helyén már nincs
  G.movedVehicles.delete(v0.id);
  return !!far && Math.abs(far.x - (v0.x + 4777)) < 1 && !near;
})());
check('a mozgatott jármű mentése/betöltése megőrzi a modellt; hiányzó modell → kabrió', (() => {
  G.movedVehicles.clear(); global.localStorage.removeItem('cica.vehicles2');
  G.setVehicleMoved('v_modell', { x: 7, y: 8, angle: 0, speed: 0, kind: 'auto', color: '#f4a6c8', model: 'busz' });
  G.setVehicleMoved('v_regi_auto', { x: 9, y: 9, angle: 0, speed: 0, kind: 'auto', color: '#f4a6c8' });
  G.saveVehicles(); G.movedVehicles.clear(); G.loadVehicles();
  const near = G.vehiclesIn(7, 8, 5).find(v => v.id === 'v_modell'), old = G.vehiclesIn(9, 9, 5).find(v => v.id === 'v_regi_auto');
  G.movedVehicles.clear(); G.saveVehicles();
  return !!near && near.model === 'busz' && !!old && old.model === 'kabrio';
})());
check('a vehiclesIn a parkoló autók modelljét is adja', (() => {
  const autos = G.vehiclesIn(SP.x, SP.y, 3000).filter(v => v.kind === 'auto');
  return autos.length > 0 && autos.every(v => World.CAR_MODELS.includes(v.model));
})());
check('netState járműben a modellt is küldi (hiányzó → kabrió), gyalogosan üres', (() => {
  G.player.inHouse = null; G.player.x = 10; G.player.y = 20;
  G.player.riding = { x: 10, y: 20, a: 0.5, angle: 0.5, kind: 'auto', model: 'limuzin' };
  const s1 = G.netState();
  G.player.riding = { x: 10, y: 20, a: 0.5, angle: 0.5, kind: 'auto' };
  const s2 = G.netState();
  G.player.riding = null; const s3 = G.netState();
  return s1.model === 'limuzin' && s2.model === 'kabrio' && s3.model === '';
})());
check('a mozgatott járművek az új kulccsal (cica.vehicles2) mentődnek, a régi szofi.vehicles kimarad', (() => {
  G.movedVehicles.clear();
  global.localStorage.setItem('szofi.vehicles', JSON.stringify({ v_regi: { x: 1, y: 2, angle: 0, speed: 0, kind: 'auto', color: '#d42020' } }));
  global.localStorage.removeItem('cica.vehicles2');
  G.loadVehicles();
  const ignored = !G.movedVehicles.has('v_regi');
  G.setVehicleMoved('v_teszt', { x: 5, y: 6, angle: 0, speed: 0, kind: 'auto', color: '#f4a6c8' }); G.setVehicleMoved('v_regilo', { x: 5, y: 60, angle: 0, speed: 0, kind: 'lo', color: '#8a5a2b' }); G.setVehicleMoved('own:7', { x: 5, y: 160, angle: 0, speed: 0, kind: 'lo', color: '#8a5a2b' }); G.saveVehicles();
  const raw = global.localStorage.getItem('cica.vehicles2');
  G.movedVehicles.clear(); G.loadVehicles();
  const back = G.movedVehicles.has('v_teszt') && G.movedVehicles.has('own:7') && !G.movedVehicles.has('v_regilo');   // a régi, utak mellett hagyott ló eltűnik, a megvett marad
  G.movedVehicles.clear(); G.saveVehicles();
  return ignored && typeof raw === 'string' && /v_teszt/.test(raw) && back;
})());
check('offline a letett tárgyak az új kulccsal (cica.items2) mentődnek', (() => {
  G.net.online = false; G.localDropped.length = 0;
  G.dropHere('maci', SP.x, SP.y);
  const raw = global.localStorage.getItem('cica.items2');
  G.localDropped.length = 0;
  return typeof raw === 'string' && /maci/.test(raw);
})());
check('egy képkocka világ-lekérdezése (rajzlista + talaj + utak) mozgó kamerával is gyors (átlag < 40 ms, melegen < 10 ms)', (() => {
  G.player.inHouse = null; G.player.riding = null;
  let t0 = Date.now(); for (let i = 0; i < 10; i++) { G.player.x = SP.x + i * 150; G.buildDrawList(); G.drawGround(); G.drawRoads(); }
  const moving = (Date.now() - t0) / 10;
  t0 = Date.now(); for (let i = 0; i < 10; i++) { G.buildDrawList(); G.drawGround(); G.drawRoads(); }
  const warm = (Date.now() - t0) / 10;
  G.player.x = SP.x; G.player.y = SP.y;
  const ps = +(process.env.PERF_SLACK || (process.env.CI ? 4 : 1));   // Date.now()-os mérés: a CI lassú gépe (ADR-0048: a nagyobb települések ~30%-kal többet generálnak)
  return moving < 40 * ps && warm < 10 * ps;
})());
check('a G palettái és házfüggvényei a World-re mutatnak', G.HOUSE_WALLS === World.HOUSE_WALLS && G.SPECIAL_WALLS === World.SPECIAL_WALLS && G.houseType === World.houseType && G.coversDoor === World.coversDoor);

// --- Világ: utcarács ---
check('a world.js betöltődik (global.World), a G.hash32 ugyanazt adja', !!global.World && G.hash32(3, 7) === World.hash32(3, 7));
check('a hash determinisztikus és stabil', G.hash32(3, 7) === G.hash32(3, 7) && G.hash32(3, 7) !== G.hash32(7, 3));
check('G.onRoad a World.onRoad-ot adja: a kezdőpont körüli utakon igaz, a házak közepén hamis', (() => {
  const roads = World.roadsNear(SP.x, SP.y, 1500), hs = G.housesIn(SP.x, SP.y, 1500);
  const mids = roads.map(r => r.pts[Math.floor(r.pts.length / 2)]);
  return roads.length > 0 && hs.length > 0 && mids.every(p => G.onRoad(p.x, p.y) === true && World.onRoad(p.x, p.y) === true) && hs.every(h => G.onRoad(h.x, h.y) === false);
})());
check('az utak szélessége: városi utca 104, országút 110–170 px', (() => {
  const roads = World.roadsNear(SP.x, SP.y, 3000);
  return roads.some(r => r.kind === 'utca') && roads.some(r => r.kind === 'ut') &&
    roads.every(r => r.kind === 'utca' ? r.w === 104 : r.w >= 110 && r.w <= 170);
})());
check('egyik ház sem lóg az út folyosójába (a közepe és a négy sarka sincs úton)', (() => {
  return G.housesIn(SP.x, SP.y, 3000).every(h => [[0, 0], [-1, -1], [1, -1], [1, 1], [-1, 1]].every(([kx, ky]) => !G.onRoad(h.x + kx * h.w / 2, h.y + ky * h.h / 2)));
})());

// --- Izometrikus vetítés ---
check('iso a sík pontját képernyő-eltolásra képezi (origó = 0,0)', (() => { const p = G.iso(0, 0, 0); return p.x === 0 && p.y === 0; })());
check('iso a magasságot (z) felfelé tolja', (() => { const a = G.iso(100, 100, 0), b = G.iso(100, 100, 50); return b.y < a.y && b.x === a.x; })());
check('iso +x és +y ellentétes vízszintes irányba visz (izometria)', (() => { const px = G.iso(100, 0, 0), py = G.iso(0, 100, 0); return Math.sign(px.x) !== Math.sign(py.x) && px.y > 0 && py.y > 0; })());
check('worldToScreen a játékost a képernyő közepére teszi', (() => { const sx = G.player.x, sy = G.player.y; G.player.x = 500; G.player.y = -300; const s = G.worldToScreen(500, -300); G.player.x = sx; G.player.y = sy; return Math.abs(s[0] - G.W / 2) < 1 && Math.abs(s[1] - G.H / 2) < 1; })());

// --- Bemenet a képernyőhöz forgatva ---
check('screenToWorldDir(0,0) nulla', (() => { const d = G.screenToWorldDir(0, 0); return d.x === 0 && d.y === 0; })());
check('a képernyőn „fel" a világban -x,-y felé visz (a kamera felé)', (() => { const d = G.screenToWorldDir(0, -1); return d.x < 0 && d.y < 0; })());
check('a képernyőn „jobbra" +x,-y felé visz', (() => { const d = G.screenToWorldDir(1, 0); return d.x > 0 && d.y < 0; })());
check('az irány egységnyi hosszú (normált)', (() => { const d = G.screenToWorldDir(1, 1); return Math.abs(Math.hypot(d.x, d.y) - 1) < 1e-6; })());

// --- Világ: házak ---
check('housesIn determinisztikus (ugyanaz a terület → ugyanaz a ház)', (() => {
  const a = G.housesIn(SP.x, SP.y, 1200), b = G.housesIn(SP.x, SP.y, 1200);
  return a.length > 0 && a.length === b.length && a[0].x === b[0].x && a[0].y === b[0].y;
})());
check('a ház nincs az úttesten (a háztömb belsejében van)', G.housesIn(SP.x, SP.y, 1800).every(h => !G.onRoad(h.x, h.y)));
check('a ház ajtaja a kamera felőli (elülső) falon van, mindig látható és megközelíthető', (() => {
  return G.housesIn(SP.x, SP.y, 3000).every(h => {
    const front = Math.abs(h.door.x - h.x) < 1 && h.door.y > h.y;   // a py (elülső) falon, a ház alatt
    return front && G.doorSide(h) === 'py';
  });
})());
check('egyetlen ház ajtaját sem takarja egy másik ház vetített sziluettje (coversDoor)', (() => {
  const hs = G.housesIn(SP.x, SP.y, 4000);
  return hs.every(h => !hs.some(o => o !== h && G.coversDoor(o, h)));
})());
check('egyetlen fa sem esik egy ház ajtaja elé (a fát kihagyjuk)', (() => {
  const hs = G.housesIn(SP.x, SP.y, 4000);
  return G.treesIn(SP.x, SP.y, 4000).every(t => !hs.some(h => G.treeBlocksDoor(t, h)));
})());

// --- Házak vizuális mezői ---
check('a ház falszíne a típusának megfelelő palettából, a tetőszíne a tető-palettából való', (() => {
  return G.housesIn(SP.x, SP.y, 2400).every(h => {
    const wallOk = h.type === 'lakohaz' ? G.HOUSE_WALLS.includes(h.wall) : G.SPECIAL_WALLS.includes(h.wall);
    return wallOk && G.HOUSE_ROOFS.includes(h.roof);
  });
})());
check('a tetőtípus a három érték egyike, a magasság pozitív', (() => {
  return G.housesIn(SP.x, SP.y, 3000).every(h => ['nyereg', 'sator', 'lapos'].includes(h.roofType) && h.height > 0);
})());
check('a vizuális mezők determinisztikusak (ugyanaz a ház → ugyanaz a szín)', (() => {
  const a = G.housesIn(SP.x, SP.y, 2400)[0], b = G.housesIn(SP.x, SP.y, 2400)[0];
  return a.wall === b.wall && a.roofType === b.roofType && a.height === b.height;
})());

// --- Háztípusok ---
check('houseType determinisztikus és a hat érték egyike', (() => {
  const t = G.houseType(12345);
  return G.houseType(12345) === t && ['lakohaz', 'gyar', 'iskola', 'iroda', 'bolt', 'etterem'].includes(t);
})());
check('a lakóház a leggyakoribb típus', (() => {
  const cnt = {}; for (let s = 0; s < 4000; s++) { const t = G.houseType(s); cnt[t] = (cnt[t] || 0) + 1; }
  return cnt.lakohaz > (cnt.gyar || 0) && cnt.lakohaz > (cnt.bolt || 0);
})());
check('minden háznak van type mezője (a hat városi típus vagy a falusi tanya)', (() => {
  return G.housesIn(SP.x, SP.y, 3000).every(h => ['lakohaz', 'gyar', 'iskola', 'iroda', 'bolt', 'etterem', 'tanya', 'szalon', 'allatkert', 'uzlet', 'istallo'].includes(h.type));
})());
check('a lakóházak átlagosan kisebbek, mint a speciális épületek', (() => {
  const hs = G.housesIn(SP.x, SP.y, 4000);
  const avg = sel => { const a = hs.filter(sel); return a.reduce((s, h) => s + h.w + h.h, 0) / (a.length || 1); };
  return avg(h => h.type === 'lakohaz') < avg(h => h.type !== 'lakohaz');
})());
check('a speciális épület fala a saját (hűvös) palettából való, nem a lakó-palettából', (() => {
  const sp = G.housesIn(SP.x, SP.y, 4000).find(h => h.type !== 'lakohaz');
  const lak = G.housesIn(SP.x, SP.y, 4000).find(h => h.type === 'lakohaz');
  return G.SPECIAL_WALLS.includes(sp.wall) && G.HOUSE_WALLS.includes(lak.wall);
})());
check('houseSign a típushoz címkét és színt ad', (() => {
  const s = G.houseSign('gyar');
  return s && typeof s.label === 'string' && s.label.length >= 1 && typeof s.color === 'string';
})());
check('minden speciális típushoz van jel, a lakóházhoz nincs', (() => {
  const special = ['gyar', 'iskola', 'iroda', 'bolt', 'etterem', 'tanya', 'szalon', 'allatkert', 'uzlet', 'istallo'];
  return special.every(t => { const s = G.houseSign(t); return s && s.label && s.color; }) && G.houseSign('lakohaz') === null;
})());
check('houseSign teljes (rövidítés nélküli) nevet és ikon-azonosítót ad', (() => {
  const want = { gyar: 'Gyár', iskola: 'Iskola', iroda: 'Iroda', bolt: 'Bolt', etterem: 'Étterem', tanya: 'TANYA' };
  return Object.keys(want).every(t => { const s = G.houseSign(t); return s.label === want[t] && typeof s.icon === 'string' && s.icon.length > 0; });
})());
check('drawHouseIcon létezik és nem dob hibát minden ikonra', (() => {
  if (typeof G.drawHouseIcon !== 'function') return false;
  try { for (const t of ['gyar', 'iskola', 'iroda', 'bolt', 'etterem', 'tanya', 'szalon', 'allatkert', 'uzlet', 'istallo']) G.drawHouseIcon(100, 100, 10, G.houseSign(t).icon); return true; } catch (e) { return false; }
})());

// --- Tető-felépítmények (drawRoofFeatures): a World.houseFeatures táblából rajzol ---
(function () {
  const OPS = ['fill', 'stroke', 'fillRect', 'strokeRect', 'moveTo', 'lineTo', 'arc', 'ellipse', 'quadraticCurveTo', 'rect', 'fillText'];
  // a kamu ctx hívásainak számlálása; NaN/∞ koordinátát is figyel
  function rec(fn) {
    const res = { draws: 0, bad: 0, fills: new Set() }; let cur = '';
    for (const m of OPS) ctxStub[m] = (...a) => {
      if (m === 'fill' || m === 'stroke' || m === 'fillRect' || m === 'strokeRect') res.draws++;
      for (const v of a) if (typeof v === 'number' && !Number.isFinite(v)) res.bad++;
    };
    Object.defineProperty(ctxStub, 'fillStyle', { configurable: true, get: () => cur, set: v => { cur = v; res.fills.add(String(v)); } });
    try { fn(); } finally { for (const m of OPS) delete ctxStub[m]; delete ctxStub.fillStyle; }
    return res;
  }
  const mk = (type, roofType, seed) => ({ x: SP.x + 300, y: SP.y + 300, w: 140, h: 100, height: type === 'lakohaz' ? 46 : 86, type, roofType, seed,
    wall: '#8a8f98', roof: '#8a3b2e', door: { x: SP.x + 300, y: SP.y + 366 }, town: { rx: 0, ry: 0 } });
  const SPECIAL = ['gyar', 'iskola', 'iroda', 'bolt', 'etterem', 'tanya', 'szalon', 'allatkert', 'uzlet', 'istallo'];
  check('drawRoofFeatures létezik (G-n át elérhető)', typeof G.drawRoofFeatures === 'function');
  check('drawRoofFeatures: a speciális típusok rajzolnak (nem dob, nincs NaN), a lakóház semmit', (() => {
    if (typeof G.drawRoofFeatures !== 'function') return false;
    try {
      const lak = rec(() => G.drawRoofFeatures(mk('lakohaz', 'nyereg', 7)));
      return lak.draws === 0 && SPECIAL.every(t => { const r = rec(() => G.drawRoofFeatures(mk(t, 'lapos', 12345))); return r.draws > 0 && r.bad === 0; });
    } catch (e) { console.error(e); return false; }
  })());
  check('drawRoofFeatures: minden felépítmény-fajta rajzol (típusonként legalább annyi rajzművelet, ahány felépítmény)', (() => {
    if (typeof G.drawRoofFeatures !== 'function') return false;
    return SPECIAL.every(t => rec(() => G.drawRoofFeatures(mk(t, 'lapos', 99))).draws >= World.houseFeatures(t).length);
  })());
  check('drawRoofFeatures: házanként korlátos rajzmennyiség (≤ 120 művelet)', SPECIAL.every(t => typeof G.drawRoofFeatures === 'function' && rec(() => G.drawRoofFeatures(mk(t, 'lapos', 4242))).draws <= 120));
  check('drawRoofFeatures: determinisztikus (azonos seed → azonos rajz, nincs idő/véletlen)', (() => {
    if (typeof G.drawRoofFeatures !== 'function') return false;
    return SPECIAL.every(t => { const a = rec(() => G.drawRoofFeatures(mk(t, 'lapos', 31337))), b = rec(() => G.drawRoofFeatures(mk(t, 'lapos', 31337))); return a.draws === b.draws && [...a.fills].join() === [...b.fills].join(); });
  })());
  check('drawHouse: minden háztípus + mindhárom lakóház-tetőtípus kirajzolódik hiba és NaN nélkül; a felépítmény többletet ad', (() => {
    if (typeof G.drawRoofFeatures !== 'function') return false;
    try {
      for (const rt of ['nyereg', 'sator', 'lapos']) { const r = rec(() => G.drawHouse(mk('lakohaz', rt, 5))); if (r.bad || !r.draws) return false; }
      return SPECIAL.every(t => {
        const full = rec(() => G.drawHouse(mk(t, 'lapos', 777))), part = rec(() => G.drawRoofFeatures(mk(t, 'lapos', 777)));
        const base = rec(() => G.drawHouse(Object.assign(mk(t, 'lapos', 777), { type: 'ures' })));   // ismeretlen típus: nincs felépítmény, nincs tábla
        return full.bad === 0 && part.draws > 0 && full.draws > base.draws;
      });
    } catch (e) { console.error(e); return false; }
  })());
  check('a felépítmények a ház tető-színeiből (shade) készülnek: a színváltoztatás megváltoztatja a rajzot', (() => {
    if (typeof G.drawRoofFeatures !== 'function') return false;
    const a = rec(() => G.drawRoofFeatures(mk('iskola', 'lapos', 3)));
    const h2 = mk('iskola', 'lapos', 3); h2.roof = '#3f5e46'; h2.wall = '#c9b47e';
    const b = rec(() => G.drawRoofFeatures(h2));
    return [...a.fills].join() !== [...b.fills].join();
  })());
  // --- a rajzolt felépítmény-pontok a takarási sziluetten belül vannak (≤ 1 px tűréssel): különben egy előbbi ház ráfesthetne a szomszéd ajtajára ---
  // (a sziluett a World.silhouette, a képernyő-pont a G.worldToScreen-ből a kamera-eltolás levonásával a vetített síkra képezve)
  function drawnPoints(h) {
    const pts = []; let cur = null;
    const off = G.worldToScreen(0, 0, 0), add = (x, y) => pts.push({ x: x - off[0], y: y - off[1] });
    const R = {
      moveTo: (x, y) => { add(x, y); cur = [x, y]; }, lineTo: (x, y) => { add(x, y); cur = [x, y]; },
      arc: (x, y, r) => { for (let k = 0; k < 16; k++) add(x + r * Math.cos(k * Math.PI / 8), y + r * Math.sin(k * Math.PI / 8)); },
      rect: (x, y, w, hh) => { add(x, y); add(x + w, y); add(x + w, y + hh); add(x, y + hh); },
      quadraticCurveTo: (cx, cy, x, y) => { if (cur) for (let k = 1; k <= 8; k++) { const t = k / 8, u = 1 - t; add(u * u * cur[0] + 2 * u * t * cx + t * t * x, u * u * cur[1] + 2 * u * t * cy + t * t * y); } cur = [x, y]; },
    };
    for (const m of Object.keys(R)) ctxStub[m] = R[m];
    try { G.drawRoofFeatures(h); } finally { for (const m of Object.keys(R)) delete ctxStub[m]; }
    return pts;
  }
  function outsideHull(S, p) {   // a p pont távolsága a konvex burkon kívül (0, ha benne van)
    let area = 0; for (let i = 0; i < S.length; i++) { const a = S[i], b = S[(i + 1) % S.length]; area += a.x * b.y - b.x * a.y; }
    const sgn = area >= 0 ? 1 : -1; let worst = 0;
    for (let i = 0; i < S.length; i++) {
      const a = S[i], b = S[(i + 1) % S.length], len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      const d = sgn * ((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x)) / len;   // + = a burok belseje felé
      if (-d > worst) worst = -d;
    }
    return worst;
  }
  let maxOut = 0, worstCase = '';
  for (const t of SPECIAL) for (const rt of ['lapos', 'nyereg', 'sator']) for (const w of [100, 140, 190]) for (const d of [80, 120, 169]) for (const ht of [70, 86, 102]) for (const seed of [3, 99, 4242, 31337]) {
    const h = Object.assign(mk(t, rt, seed), { w, h: d, height: ht });
    const S = World.silhouette(h);
    for (const p of drawnPoints(h)) { const o = outsideHull(S, p); if (o > maxOut) { maxOut = o; worstCase = `${t} ${rt} ${w}x${d}x${ht} s${seed}`; } }
  }
  console.log(`  (a rajz legfeljebb ${maxOut.toFixed(2)} px-re lóg ki a sziluettből: ${worstCase})`);
  check('a rajzolt tető-felépítmények (füstpöffek, doboz-sarkok) a World.silhouette-en belül vannak (≤ 1 px)', typeof World.silhouette === 'function' && maxOut <= 1);
  // --- Falrészletek (windowSlots / drawWallDetails): a két látható falon (px, py) ---
  const DOORHALF = G.DOOR_W / 2;
  const mkW = (type, w, d, H, seed) => Object.assign(mk(type, 'lapos', seed || 11), { w, h: d, height: H });
  const sizes = t => t === 'lakohaz' ? { ws: [80, 95, 110], ds: [80, 95, 110], Hs: [34, 46, 58] } : { ws: [120, 145, 170], ds: [120, 145, 170], Hs: [70, 86, 102] };
  const ALL = ['lakohaz'].concat(SPECIAL);
  const overlap = (a, b) => a.u0 < b.u1 && b.u0 < a.u1 && a.z0 < b.z1 && b.z0 < a.z1;
  const doorRect = h => ({ u0: h.x - DOORHALF, u1: h.x + DOORHALF, z0: 0, z1: Math.min(G.DOOR_H, h.height - 4) });
  const wallRange = (h, side) => side === 'py' ? [h.x - h.w / 2, h.x + h.w / 2] : [h.y - h.h / 2, h.y + h.h / 2];
  function eachHouse(fn) {
    for (const t of ALL) { const s = sizes(t); for (const w of s.ws) for (const d of s.ds) for (const H of s.Hs) if (!fn(mkW(t, w, d, H, w * 7 + d + H), t)) return false; }
    return true;
  }
  check('windowSlots és drawWallDetails létezik (G-n át elérhető)', typeof G.windowSlots === 'function' && typeof G.drawWallDetails === 'function' && typeof G.gateSlot === 'function');
  check('windowSlots: minden hely a falon belül van (nem lóg ki), véges, nem üres téglalap', typeof G.windowSlots === 'function' && eachHouse(h => ['px', 'py'].every(side => {
    const [lo, hi] = wallRange(h, side);
    return G.windowSlots(h, side).every(s => [s.u0, s.u1, s.z0, s.z1].every(Number.isFinite) && s.u0 < s.u1 && s.z0 < s.z1 && s.u0 >= lo && s.u1 <= hi && s.z0 >= 0 && s.z1 <= h.height);
  })));
  check('windowSlots: a py falon egyetlen hely sem metszi az ajtó téglalapját (minden méretre és magasságra)', typeof G.windowSlots === 'function' && eachHouse(h => {
    const dr = doorRect(h); return G.windowSlots(h, 'py').every(s => !overlap(s, dr));
  }));
  check('windowSlots: az ablakok nem fedik egymást', typeof G.windowSlots === 'function' && eachHouse(h => ['px', 'py'].every(side => {
    const a = G.windowSlots(h, side); for (let i = 0; i < a.length; i++) for (let j = i + 1; j < a.length; j++) if (overlap(a[i], a[j])) return false; return true;
  })));
  check('windowSlots: ismeretlen típusra / hátsó falra üres, determinisztikus (azonos bemenet → azonos hely)', typeof G.windowSlots === 'function' && (() => {
    const h = mkW('iroda', 140, 100, 86);
    return G.windowSlots(Object.assign(h, { type: 'ures' }), 'py').length === 0 && G.windowSlots(mkW('iroda', 140, 100, 86), 'ny').length === 0
      && JSON.stringify(G.windowSlots(mkW('iroda', 140, 100, 86), 'py')) === JSON.stringify(G.windowSlots(mkW('iroda', 140, 100, 86), 'py'));
  })());
  check('windowSlots: a lakóháznak (még a 34 px-es falon is) van ablaka a py falon, az ajtó két oldalán, és a px falon is', typeof G.windowSlots === 'function' && (() => {
    const h = mkW('lakohaz', 100, 90, 34), py = G.windowSlots(h, 'py');
    return py.some(s => s.u1 <= h.x - DOORHALF) && py.some(s => s.u0 >= h.x + DOORHALF) && G.windowSlots(h, 'px').length >= 1 && G.windowSlots(h, 'px').length <= 2;
  })());
  check('windowSlots: túl alacsony falon kevesebb / nulla sor (nincs hiba, nincs kilógás)', typeof G.windowSlots === 'function' && [0, 5, 12, 20].every(H => {
    const h = mkW('lakohaz', 100, 90, H); return ['px', 'py'].every(side => G.windowSlots(h, side).every(s => s.z1 <= H && s.z0 >= 0));
  }) && G.windowSlots(mkW('lakohaz', 100, 90, 10), 'py').length === 0);
  check('windowSlots: az iskolán két sor, az irodán sűrű rács (a lakóháznál sokkal több hely), a gyáron keskeny magas ablakok', typeof G.windowSlots === 'function' && (() => {
    const rows = h => new Set(G.windowSlots(h, 'px').map(s => s.z0)).size;
    const isk = mkW('iskola', 140, 140, 86), iro = mkW('iroda', 140, 140, 86), gy = mkW('gyar', 140, 140, 86), lak = mkW('lakohaz', 100, 100, 46);
    const sl = G.windowSlots(gy, 'px');
    return rows(isk) === 2 && rows(iro) >= 4 && G.windowSlots(iro, 'px').length >= 3 * G.windowSlots(lak, 'px').length
      && sl.length >= 2 && sl.every(s => (s.z1 - s.z0) >= 2.5 * (s.u1 - s.u0));
  })());
  check('windowSlots: a tanyának a legkeskenyebb falusi telken (80 px) is van ablaka az ajtó két oldalán és a px falon', typeof G.windowSlots === 'function' && (() => {
    const h = mkW('tanya', 80, 80, 70), py = G.windowSlots(h, 'py');
    return py.some(s => s.u1 <= h.x - DOORHALF) && py.some(s => s.u0 >= h.x + DOORHALF) && G.windowSlots(h, 'px').length >= 1;
  })());
  check('windowSlots: a bolt kirakata az ajtó két oldalán, nagy üveg', typeof G.windowSlots === 'function' && (() => {
    const h = mkW('bolt', 140, 120, 86), py = G.windowSlots(h, 'py');
    const L = py.filter(s => s.u1 <= h.x - DOORHALF), R = py.filter(s => s.u0 >= h.x + DOORHALF);
    return L.length === 1 && R.length === 1 && L[0].u1 - L[0].u0 >= 25 && R[0].u1 - R[0].u0 >= 25 && (L[0].z1 - L[0].z0) >= 20;
  })());
  check('gateSlot: csak a gyárnak van kapuja; az ajtót és az ablakokat nem fedi, a falon belül van', typeof G.gateSlot === 'function' && (() => {
    if (['lakohaz', 'iskola', 'iroda', 'bolt', 'etterem', 'tanya'].some(t => G.gateSlot(mkW(t, 140, 120, 86)) !== null)) return false;
    return [120, 145, 170].every(w => [70, 86, 102].every(H => {
      const h = mkW('gyar', w, 130, H), g = G.gateSlot(h);
      return !!g && !overlap(g, doorRect(h)) && g.u0 >= h.x - w / 2 && g.u1 <= h.x + w / 2 && g.z0 >= 0 && g.z1 <= H && g.u1 - g.u0 >= 20
        && G.windowSlots(h, 'py').every(s => !overlap(s, g));
    }));
  })());
  check('drawWallDetails: minden típus rajzol (nem dob, nincs NaN); ismeretlen típus semmit', typeof G.drawWallDetails === 'function' && (() => {
    try {
      return ALL.every(t => { const r = rec(() => G.drawWallDetails(mkW(t, t === 'lakohaz' ? 100 : 140, 100, t === 'lakohaz' ? 34 : 86, 5))); return r.draws > 0 && r.bad === 0; })
        && rec(() => G.drawWallDetails(mkW('ures', 140, 100, 86, 5))).draws === 0;
    } catch (e) { console.error(e); return false; }
  })());
  check('drawWallDetails: házanként korlátos rajzmennyiség (≤ 120 művelet, a legnagyobb méretekre is)', typeof G.drawWallDetails === 'function' && eachHouse(h => rec(() => G.drawWallDetails(h)).draws <= 120));
  check('drawWallDetails: kis magasságon (0..30 px) sem dob és nincs NaN', typeof G.drawWallDetails === 'function' && (() => {
    try { return ALL.every(t => [0, 4, 10, 20, 30].every(H => rec(() => G.drawWallDetails(mkW(t, 100, 90, H, 9))).bad === 0)); } catch (e) { console.error(e); return false; }
  })());
  check('drawWallDetails: determinisztikus (azonos seed → azonos rajz)', typeof G.drawWallDetails === 'function' && ALL.every(t => {
    const a = rec(() => G.drawWallDetails(mkW(t, 140, 100, 86, 31337))), b = rec(() => G.drawWallDetails(mkW(t, 140, 100, 86, 31337)));
    return a.draws === b.draws && [...a.fills].join() === [...b.fills].join();
  }));
  check('drawHouse: a falrészletek többletet adnak mind a hét háztípuson (az ismeretlen típushoz képest)', typeof G.drawWallDetails === 'function' && (() => {
    try {
      return ALL.every(t => {
        const full = rec(() => G.drawHouse(mkW(t, t === 'lakohaz' ? 100 : 140, 100, t === 'lakohaz' ? 46 : 86, 777)));
        const part = rec(() => G.drawWallDetails(mkW(t, t === 'lakohaz' ? 100 : 140, 100, t === 'lakohaz' ? 46 : 86, 777)));
        const base = rec(() => G.drawHouse(mkW('ures', 140, 100, 86, 777)));
        return full.bad === 0 && part.draws > 0 && full.draws >= part.draws && (t === 'lakohaz' || full.draws > base.draws);
      });
    } catch (e) { console.error(e); return false; }
  })());
})();

// --- Házrajz (tömör, nem átlátszó) ---
check('visibleWalls a két kamera felőli falat adja (a +x és +y irányút, hátulról előre)', (() => {
  const walls = G.visibleWalls();     // oldalak nevei, hátulról előre
  return Array.isArray(walls) && walls.length === 2 && walls.includes('px') && walls.includes('py');
})());
check('doorSide az ajtó oldalát adja a négy érték egyikeként, a h.door helyéhez illően', (() => {
  const base = { x: 0, y: 0, w: 100, h: 100 };
  const top = G.doorSide({ ...base, door: { x: 0, y: -66 } });
  const bottom = G.doorSide({ ...base, door: { x: 0, y: 66 } });
  const left = G.doorSide({ ...base, door: { x: -66, y: 0 } });
  const right = G.doorSide({ ...base, door: { x: 66, y: 0 } });
  return top === 'ny' && bottom === 'py' && left === 'nx' && right === 'px';
})());
check('doorQuad a fal síkjában fekszik (a py falnál minden sarok y = cy+hh)', (() => {
  const h = { x: 0, y: 0, w: 100, h: 100, height: 40, door: { x: 0, y: 66 } };
  const q = G.doorQuad(h, 'py');                       // 4 világ-sarok [x,y,z]
  return q.length === 4 && q.every(p => Math.abs(p[1] - 50) < 1e-6) && q.some(p => p[2] > 0) && q.some(p => p[2] === 0);
})());
check('doorQuad a px falnál minden sarok x = cx+hw', (() => {
  const h = { x: 0, y: 0, w: 100, h: 100, height: 40, door: { x: 66, y: 0 } };
  const q = G.doorQuad(h, 'px');
  return q.length === 4 && q.every(p => Math.abs(p[0] - 50) < 1e-6);
})());

// --- Ütközés a házakkal ---
check('pushOutOfRect kitol egy ponton belülről a legközelebbi él felé', (() => {
  const p = { x: 5, y: 1 };                 // egy 0,0 középpontú 20x20 téglalap belsejében
  G.pushOutOfRect(p, 0, 0, 20, 20, 0);
  return Math.abs(p.x) >= 10 - 1e-6 || Math.abs(p.y) >= 10 - 1e-6;
})());
check('collideHouses a házba lépő pontot kitolja', (() => {
  const h = G.housesIn(SP.x, SP.y, 1800)[0];
  const p = { x: h.x, y: h.y };             // pont a ház közepén
  G.collideHouses(p, 0);
  return Math.abs(p.x - h.x) > 0 || Math.abs(p.y - h.y) > 0;
})());
check('a drawCity függvény létezik', typeof G.drawCity === 'function');

// --- Mélység szerinti rajzolás ---
check('depthKey monoton: a kamerától távolabbi (kisebb x+y) kisebb kulcsot ad', (() => {
  return G.depthKey(0, 0) < G.depthKey(100, 100);
})());
check('buildDrawList a játékost és a közeli házakat tartalmazza, y szerint rendezve', (() => {
  G.player.inHouse = null; G.player.riding = null; G.player.x = SP.x; G.player.y = SP.y;
  const list = G.buildDrawList();
  const hasPlayer = list.some(e => e.type === 'player');
  const hasHouse = list.some(e => e.type === 'house');
  let sorted = true; for (let i = 1; i < list.length; i++) if (list[i].key < list[i - 1].key) sorted = false;
  return hasPlayer && hasHouse && sorted;
})());
check('járművön ülve a rajzlista a járművet ÉS a rajta ülő személyt is tartalmazza', (() => {
  G.player.inHouse = null; G.player.x = SP.x; G.player.y = SP.y;
  G.player.riding = { id: 'teszt', kind: 'lo', x: 0, y: 0, a: 0, angle: 0, speed: 0, color: '#8a5a2b' };
  const list = G.buildDrawList();
  G.player.riding = null;
  const hasHorse = list.some(e => e.type === 'horse' && e.self);
  const hasRider = list.some(e => e.type === 'person' && e.rider);
  return hasHorse && hasRider;
})());

// --- Járművek a világban ---
check('vehiclesIn determinisztikus', (() => {
  const a = G.vehiclesIn(SP.x, SP.y, 1800), b = G.vehiclesIn(SP.x, SP.y, 1800);
  return a.length === b.length && (a.length === 0 || (a[0].x === b[0].x && a[0].kind === b[0].kind));
})());

// --- Fák ---
check('treesIn determinisztikus és a fák nincsenek az úton', (() => {
  const a = G.treesIn(SP.x, SP.y, 2000), b = G.treesIn(SP.x, SP.y, 2000);
  return a.length > 0 && a.length === b.length && a[0].x === b[0].x && a.every(t => !G.onRoad(t.x, t.y));
})());
check('collideTrees a fába lépő pontot kitolja', (() => {
  const t = G.treesIn(SP.x, SP.y, 2000)[0];
  const p = { x: t.x, y: t.y };
  G.collideTrees(p, 0);
  return Math.hypot(p.x - t.x, p.y - t.y) > 0;
})());

// --- Állatok (kutya/macska) ---
check('animalFor determinisztikus (faj, szín, kezdőpont)', (() => {
  const h = G.housesIn(SP.x, SP.y, 3000)[0];
  const a = G.animalFor(h), b = G.animalFor(h);
  return a.kind === b.kind && ['kutya', 'macska'].includes(a.kind) && a.hx === b.hx && typeof a.color === 'string';
})());
check('animalPose a kóborlás közben a kezdőpont körül marad (korlátos távolság)', (() => {
  const h = G.housesIn(SP.x, SP.y, 3000)[0]; const an = G.animalFor(h);
  let far = 0; for (let t = 0; t < 20; t += 1.3) { const p = G.animalPose(an, t); if (!p.onTree && !p.peeing && Math.hypot(p.x - an.hx, p.y - an.hy) > 90) far++; }   // a fára mászás/pisilés külön teszt (a fa messzebb lehet)
  return far === 0;
})());
check('az állat sosem kerül a ház alaprajzába (nem mászik a falra)', (() => {
  const h = G.housesIn(SP.x, SP.y, 3000)[0]; const an = G.animalFor(h);
  let inside = 0;
  for (let t = 0; t < 40; t += 0.5) {
    const p = G.animalPose(an, t);
    if (Math.abs(p.x - h.x) < h.w / 2 && Math.abs(p.y - h.y) < h.h / 2) inside++;
  }
  return inside === 0;
})());
check('a macska időnként felmászik a fára (onTree), a kutya soha', (() => {
  const base = G.animalFor(G.housesIn(SP.x, SP.y, 3000)[0]);
  const cat = { ...base, kind: 'macska', tree: { x: base.hx + 30, y: base.hy } };
  const dog = { ...base, kind: 'kutya', tree: { x: 0, y: 0 } };
  let catUp = 0, dogUp = 0;
  for (let t = 0; t < 60; t += 0.5) { if (G.animalPose(cat, t).onTree) catUp++; if (G.animalPose(dog, t).onTree) dogUp++; }
  return catUp > 0 && dogUp === 0;
})());
check('fán ülve a macska pozíciója a fánál van', (() => {
  const base = G.animalFor(G.housesIn(SP.x, SP.y, 3000)[0]); const tree = { x: base.house.x + 200, y: base.house.y + 40 };
  const cat = { ...base, kind: 'macska', tree };
  for (let t = 0; t < 60; t += 0.25) { const p = G.animalPose(cat, t); if (p.onTree) return Math.hypot(p.x - tree.x, p.y - tree.y) < 1; }
  return false;
})());
check('két állat NEM szinkronban mozog (eltérő fázis a seedből)', (() => {
  const a = { kind: 'macska', hx: 0, hy: 0, seed: 111 }, b = { kind: 'macska', hx: 0, hy: 0, seed: 222 };
  let apart = 0; for (let t = 0; t < 8; t += 0.7) { const pa = G.animalPose(a, t), pb = G.animalPose(b, t); if (Math.hypot(pa.x - pb.x, pa.y - pb.y) > 8) apart++; }
  return apart >= 4;                                    // a legtöbb pillanatban külön helyen (nem együtt mozognak)
})());
check('a macska és a kutya másképp mozog (eltérő pálya ugyanazzal a seeddel)', (() => {
  const cat = { kind: 'macska', hx: 0, hy: 0, seed: 500 }, dog = { kind: 'kutya', hx: 0, hy: 0, seed: 500 };
  let diff = 0; for (let t = 0; t < 12; t += 0.9) { const c = G.animalPose(cat, t), d = G.animalPose(dog, t); if (Math.hypot(c.x - d.x, c.y - d.y) > 3) diff++; }
  return diff >= 3;
})());
check('a kutya mozgása sima (nincs nagy ugrás két közeli időpont közt)', (() => {
  const dog = { kind: 'kutya', hx: 0, hy: 0, seed: 777 };
  let maxStep = 0, prev = null;
  for (let t = 0; t < 30; t += 0.1) { const p = G.animalPose(dog, t); if (prev) maxStep = Math.max(maxStep, Math.hypot(p.x - prev.x, p.y - prev.y)); prev = p; }
  return maxStep < 12;                                   // 0.1 mp alatt max ~12px → nincs teleport/rángás
})());
check('a kutya időnként megáll (moving=false) és a póz ad lépésfázist (phase)', (() => {
  const dog = { kind: 'kutya', hx: 0, hy: 0, seed: 321 };
  let paused = 0; for (let t = 0; t < 40; t += 0.3) { const p = G.animalPose(dog, t); if (p.moving === false) paused++; }
  const sample = G.animalPose(dog, 1);
  return paused > 0 && typeof sample.phase === 'number';
})());
check('a kutya időnként a fához megy és pisil (peeing=true, a fánál)', (() => {
  const dog = { kind: 'kutya', hx: 0, hy: 0, seed: 321, tree: { x: 40, y: 10 } };
  let pee = 0, atTree = true;
  for (let t = 0; t < 80; t += 0.25) { const p = G.animalPose(dog, t); if (p.peeing) { pee++; if (Math.hypot(p.x - 40, p.y - 10) > 18) atTree = false; } }
  const noTree = { kind: 'kutya', hx: 0, hy: 0, seed: 321, tree: null };
  let peeNoTree = 0; for (let t = 0; t < 80; t += 0.25) if (G.animalPose(noTree, t).peeing) peeNoTree++;
  return pee > 0 && atTree && peeNoTree === 0;            // fa nélkül nincs pisilés
})());
check('két közeli kutya ugat (barking), és a küszöb (BARK_RANGE) létezik', (() => {
  if (typeof G.BARK_RANGE !== 'number' || G.BARK_RANGE <= 0) return false;
  const dogs = G.animalsIn(SP.x, SP.y, 4000).filter(g => g.an.kind === 'kutya');
  let ok = true;                                         // a definíció: ha két kutya < BARK_RANGE, mindkettő barking
  for (let i = 0; i < dogs.length; i++) for (let j = i + 1; j < dogs.length; j++) {
    const close = Math.hypot(dogs[i].x - dogs[j].x, dogs[i].y - dogs[j].y) < G.BARK_RANGE;
    if (close && !(dogs[i].barking && dogs[j].barking)) ok = false;
  }
  return ok;
})());
check('a rajzlista tartalmaz fát és állatot', (() => {
  G.player.inHouse = null; G.player.riding = null; G.player.x = SP.x; G.player.y = SP.y;
  const list = G.buildDrawList();
  return list.some(e => e.type === 'fa') && list.some(e => e.type === 'allat');
})());
check('drawTree és drawAnimal nem dob hibát', (() => {
  try { G.drawTree(100, 100, true); G.drawAnimal(100, 100, 0, 'kutya', '#8a6b4a'); return true; } catch (e) { return false; }
})());
check('drawAnimal a onTree és barking jelzőkkel nem dob hibát', (() => {
  try { G.drawAnimal(100, 100, 0, 'macska', '#9a9a9a', { onTree: true }); G.drawAnimal(100, 100, 0, 'kutya', '#8a6b4a', { barking: true }); return true; } catch (e) { return false; }
})());
check('drawDog létezik és a láb-animációs jelzőkkel (phase, moving) nem dob hibát', (() => {
  if (typeof G.drawDog !== 'function') return false;
  try { for (const a of [0, 1.5, 3.1, -1.2]) { G.drawDog(100, 100, a, '#8a6b4a', { phase: 2, moving: true }); G.drawDog(100, 100, a, '#8a6b4a', { phase: 0, moving: false }); } return true; } catch (e) { return false; }
})());
check('drawCat létezik és a jelzőkkel (phase, moving, onTree) nem dob hibát', (() => {
  if (typeof G.drawCat !== 'function') return false;
  try { for (const a of [0, 1.5, 3.1, -1.2]) { G.drawCat(100, 100, a, '#c98a3a', { phase: 2, moving: true }); G.drawCat(100, 100, a, '#c98a3a', { moving: false, onTree: true }); } return true; } catch (e) { return false; }
})());

// --- Járműfizika (irányított) ---
check('előre gyorsít', (() => { const v = { x: 0, y: 0, angle: 0, speed: 0, kind: 'auto' }; G.updateVehiclePhysics(v, { fwd: 1, turn: 0 }, 0.1); return v.speed > 0; })());
check('a forgatás változtatja a szöget és mozog', (() => { const v = { x: 0, y: 0, angle: 0, speed: 100, kind: 'auto' }; const a0 = v.angle; G.updateVehiclePhysics(v, { fwd: 0, turn: 1 }, 0.1); return v.angle !== a0 && (v.x !== 0 || v.y !== 0); })());
check('súrlódás lassít bemenet nélkül', (() => { const v = { x: 0, y: 0, angle: 0, speed: 100, kind: 'auto' }; G.updateVehiclePhysics(v, { fwd: 0, turn: 0 }, 0.1); return v.speed < 100; })());

// --- Be-/felszállás ---
check('a közeli járműbe beszáll, majd kiszáll', (() => {
  G.player.riding = null; G.player.inHouse = null;
  const v = G.vehiclesIn(SP.x, SP.y, 4000)[0];
  G.player.x = v.x + 10; G.player.y = v.y;               // a jármű mellé
  G.toggleVehicle();
  const inside = G.player.riding && G.player.riding.id === v.id;
  G.toggleVehicle();
  return inside && !G.player.riding;
})());
check('a ló/autó testének bármelyik oldalánál (fej, nyak, far) fel lehet szállni, a távolabbról nem', (() => {
  const place = (v, lx, ly) => { const c = Math.cos(v.a), sn = Math.sin(v.a); G.player.riding = null; G.player.inHouse = null; G.player.holding = '';
    G.player.x = v.x + lx * c - ly * sn; G.player.y = v.y + lx * sn + ly * c; G.toggleVehicle(); const r = !!G.player.riding; G.player.riding = null; return r; };
  const all = G.vehiclesIn(SP.x, SP.y, 4000), alone = q => all.every(o => o === q || Math.hypot(o.x - q.x, o.y - q.y) > 400);   // magányos jármű: a távoli próbák ne egy szomszédot érjenek el
  const car = all.find(q => q.kind === 'auto' && alone(q)); G.setVehicleMoved('own:9', { x: car.x, y: car.y, angle: car.a, speed: 0, kind: 'lo', color: '#8a5a2b' });
  const horse = { ...G.vehiclesIn(car.x, car.y, 5).find(q => q.id === 'own:9') };
  const skipCar = G.movedVehicles; skipCar.set(car.id, { x: car.x + 3000, y: car.y, angle: 0, speed: 0, kind: 'auto', color: car.color });   // az autó félreáll, amíg a lovat próbáljuk
  const okHorse = place(horse, 0, 30) && place(horse, 60, 28) && place(horse, 95, 0) && place(horse, -70, 0) && place(horse, 50, 25);   // közép, fej, a fej előtt, far, nyak
  const farHorse = place(horse, 0, 90) || place(horse, 140, 0) || place(horse, -130, 0);       // túl messze: nem száll fel
  skipCar.delete(car.id); skipCar.delete('own:9');
  const okCar = place(car, 0, 50) && place(car, 85, 0) && place(car, -85, 0) && place(car, 55, 45);
  const farCar = place(car, 0, 110) || place(car, 150, 0);
  return okHorse && okCar && !farHorse && !farCar;
})());
check('messziről nincs beszállás', (() => {
  G.player.riding = null; G.player.x = 1e6; G.player.y = 1e6; G.toggleVehicle(); return !G.player.riding;
})());

// --- Házba belépés ---
check('ajtónál E-re bemegy, majd a kijáraton kijön az ajtó elé', (() => {
  G.player.riding = null; G.player.inHouse = null;
  const h = G.housesIn(SP.x, SP.y, 1800)[0];
  G.player.x = h.door.x; G.player.y = h.door.y;
  G.onUse();                                              // belépés
  const inside = !!G.player.inHouse && G.player.inHouse.house.x === h.x && G.player.inHouse.house.y === h.y;
  // a belső szoba kijáratához megyünk, és E-vel kilépünk
  G.player.ix = G.player.inHouse.exit.x; G.player.iy = G.player.inHouse.exit.y;
  G.onUse();
  const outside = !G.player.inHouse && Math.hypot(G.player.x - h.door.x, G.player.y - h.door.y) < 40;
  return inside && outside;
})());
check('MINDEN háztípusba be lehet lépni az ajtajánál E-vel (a nagy speciális épületekbe is)', (() => {
  for (const type of ['lakohaz', 'gyar', 'iskola', 'iroda', 'bolt', 'etterem']) {
    const h = G.housesIn(SP.x, SP.y, 4000).find(x => x.type === type);
    if (!h) continue;
    G.player.riding = null; G.player.inHouse = null;
    G.player.x = h.door.x; G.player.y = h.door.y; G.onUse();
    const inside = !!G.player.inHouse && G.player.inHouse.type === type;
    if (G.player.inHouse) G.leaveHouse();
    if (!inside) return false;
  }
  return true;
})());

// --- Szoba típus szerint ---
check('roomFor a lakóháznak berendezést ad (nincs felirat), a többinek feliratot', (() => {
  const lak = G.roomFor('lakohaz'), gyar = G.roomFor('gyar');
  return lak.furnished === true && !lak.label && gyar.furnished === false && typeof gyar.label === 'string' && gyar.label.length > 0;
})());
check('roomFor az iskolát school jelzővel adja (nem furnished)', (() => {
  const r = G.roomFor('iskola');
  return r.school === true && r.furnished === false && r.label === 'Iskola';
})());
check('schoolLayout 4-6 padot, táblát és kijáratot ad, mind a szobán belül', (() => {
  const L = G.schoolLayout(520, 380);
  const inside = z => z.x >= 0 && z.y >= 0 && z.x <= 520 && z.y <= 380;
  return Array.isArray(L.desks) && L.desks.length >= 4 && L.desks.length <= 6 && L.desks.every(inside) && L.board && inside(L.board) && L.exit && inside(L.exit);
})());
check('SCHOOL_WORDS minden szava csak a tanult betűkből áll (a á e i m o r t u)', (() => {
  const allowed = 'aáeimortu'.split('');   // a tanult betűk kis- és ékezetes alakjai
  return Array.isArray(G.SCHOOL_WORDS) && G.SCHOOL_WORDS.length >= 6 &&
    G.SCHOOL_WORDS.every(w => w.length >= 1 && w.toLowerCase().split('').every(ch => allowed.includes(ch)));
})());
check('makeMathProblems 3-4 példát ad: 1–10 operandusok, 0–10 eredmény, van kész és befejezetlen is', (() => {
  for (let k = 0; k < 20; k++) {
    const ps = G.makeMathProblems();
    if (!Array.isArray(ps) || ps.length < 3 || ps.length > 4) return false;
    for (const p of ps) {
      if (p.a < 1 || p.a > 10 || p.b < 1 || p.b > 10) return false;
      const res = p.op === '+' ? p.a + p.b : p.a - p.b;
      if (res < 0 || res > 10) return false;
      if (p.done && p.answer !== res) return false;       // a kész példa eredménye helyes
    }
    if (!ps.some(p => p.done) || !ps.some(p => !p.done)) return false;   // van kész ÉS befejezetlen
  }
  return true;
})());
check('roomFor az éttermet dining jelzővel adja (nem furnished/school)', (() => {
  const r = G.roomFor('etterem');
  return r.dining === true && r.furnished === false && !r.school && r.label === 'Étterem';
})());
check('restaurantLayout 4 vagy 6 asztalt és kijáratot ad, mind a szobán belül', (() => {
  const L = G.restaurantLayout(520, 380);
  const inside = z => z.x >= 0 && z.y >= 0 && z.x <= 520 && z.y <= 380;
  return Array.isArray(L.tables) && L.tables.length === 4 && G.restaurantLayout(600, 380).tables.length === 6 && G.restaurantLayout(599, 380).tables.length === 4 && L.tables.every(inside) && L.exit && inside(L.exit);
})());
check('roomFor a boltot shop, az irodát és a gyárat work jelzővel adja', (() => {
  const b = G.roomFor('bolt'), ir = G.roomFor('iroda'), gy = G.roomFor('gyar');
  return b.shop === true && b.furnished === false && ir.work === 'iroda' && gy.work === 'gyar';
})());
check('shopLayout: minden évszakban minden részleg minden (most kapható) áruja pontosan egyszer a polcon, nincs üres polc', (() => [0, 1, 2, 3].every(season => {
  const L = G.shopLayout(780, 570, season), names = L.goods.map(g => g.name), foods = names.filter(n => G.FOODS[n]);
  return new Set(names).size === names.length && [...G.DECOR_KEYS, ...G.CLOTH_KEYS].every(k => names.includes(k)) && foods.length >= 12 && foods.every(n => G.inStock(n, season)) && names.every(n => G.wareOf(n))
    && ['eper', 'gorogdinnye', 'szolo', 'alma', 'narancs'].every(n => names.includes(n) === G.inStock(n, season))
    && L.shelves.length === 7 && L.shelves.every(sh => sh.goods.length >= 5 && G.DEPT[sh.dept]) && new Set(L.shelves.map(sh => sh.dept)).size === 6;
}))());
check('workLayout (iroda/gyár) 2-4 asztalt és kijáratot ad, a szobán belül', (() => {
  const inside360 = z => z.x >= 0 && z.y >= 0 && z.x <= 520 && z.y <= 380;
  const a = G.workLayout(520, 380);
  return Array.isArray(a.tables) && a.tables.length >= 2 && a.tables.length <= 4 && a.tables.every(inside360) && a.exit && inside360(a.exit);
})());
check('belépéskor a szoba megkapja a ház típusát', (() => {
  G.player.riding = null; G.player.inHouse = null;
  const h = G.housesIn(SP.x, SP.y, 3000)[0];
  G.enterHouse(h);
  const t = G.player.inHouse.type;
  G.leaveHouse();
  return t === h.type;
})());
check('a belső szoba mérete mindig elég nagy (a seed előjeles eltolása nem ad apró szobát)', (() => {
  return G.housesIn(SP.x, SP.y, 4000).every(h => {
    G.enterHouse(h); const r = G.player.inHouse; G.leaveHouse();
    return r.type === 'lakohaz' ? r.rw >= 620 && r.rw <= 720 && r.rh >= 440 && r.rh <= 520
      : r.type === 'bolt' ? r.rw >= 760 && r.rw <= 820 && r.rh >= 560 && r.rh <= 600 : r.type === 'uzlet' ? r.rw >= 920 && r.rw <= 1020 && r.rh >= 520 && r.rh <= 600 : r.type === 'allatkert' ? r.rw >= 720 && r.rw <= 820 && r.rh >= 520 && r.rh <= 600 : r.rw >= 520 && r.rw <= 640 && r.rh >= 380 && r.rh <= 480;
  });
})());
check('egyetlen háztípus berendezése sem lóg ki a szobából', (() => {
  const inside = (z, rw, rh) => z.x - (z.w || 0) / 2 >= 0 && z.y - (z.h || 0) / 2 >= 0 && z.x + (z.w || 0) / 2 <= rw && z.y + (z.h || 0) / 2 <= rh;
  for (const type of ['lakohaz', 'iskola', 'etterem', 'bolt', 'iroda', 'gyar']) {
    const h = G.housesIn(SP.x, SP.y, 4000).find(x => x.type === type); if (!h) continue;
    G.enterHouse(h); const r = G.player.inHouse, rw = r.rw, rh = r.rh; G.leaveHouse();
    const zones = type === 'lakohaz' ? (() => { const L = G.bedroomLayout(rw, rh); return [L.bed, L.wardrobe, L.rug, L.fridge, L.kitchenTable, L.chair, ...L.items]; })()
      : type === 'iskola' ? (() => { const L = G.schoolLayout(rw, rh); return [...L.desks, L.board]; })()
      : type === 'etterem' ? G.restaurantLayout(rw, rh).tables
      : type === 'bolt' ? (() => { const L = G.shopLayout(rw, rh); return [...L.shelves, ...L.goods]; })()
      : G.workLayout(rw, rh, type).tables;
    if (!zones.every(z => inside(z, rw, rh))) return false;
  }
  return true;
})());
check('bedroomLayout az ágy/szekrény/tárgyak zónáit adja, a szobán belül', (() => {
  const L = G.bedroomLayout(360, 260);
  const inside = z => z.x >= 0 && z.y >= 0 && z.x <= 360 && z.y <= 260;
  return L.bed && L.wardrobe && Array.isArray(L.items) && L.items.length === 4 && inside(L.bed) && L.items.every(inside) && L.exit && inside(L.exit);
})());
check('a lakószoba minden tárgya a nyitott szekrény polcain van (a szekrény területén belül)', (() => {
  const L = G.bedroomLayout(360, 260), w = L.wardrobe;
  const onShelf = it => Math.abs(it.x - w.x) <= w.w / 2 && it.y >= w.y - w.h / 2 && it.y <= w.y + w.h / 2;
  return Array.isArray(L.shelves) && L.shelves.length >= 2 && L.items.every(onShelf);
})());
check('a lakószoba tárgyai megvannak: könyv, ceruza, társas, maci', (() => {
  const names = G.bedroomLayout(360, 260).items.map(i => i.name).sort().join(',');
  return names === ['ceruza', 'konyv', 'maci', 'tarsas'].sort().join(',');
})());
check('az ágynál E-re lefekszik; a szekrénynél E-re felvesz; a kijáratnál E-re kilép', (() => {
  G.player.riding = null; G.player.inHouse = null; G.player.holding = '';
  const h = { ...G.housesIn(SP.x, SP.y, 3000)[0], type: 'lakohaz' }; G.enterHouse(h);   // másolat: a World háza megosztott
  const L = G.bedroomLayout(G.player.inHouse.rw, G.player.inHouse.rh);
  G.player.ix = L.bed.x; G.player.iy = L.bed.y; G.onUse(); const inBed = G.player.inBed === true;
  G.player.inBed = false;                                  // a teszt kézzel kelti fel
  const maci = L.items.find(i => i.name === 'maci'); G.player.ix = maci.x; G.player.iy = maci.y; G.onUse();
  const holds = G.player.holding === 'maci';
  G.player.ix = L.exit.x; G.player.iy = L.exit.y; G.onUse(); const left = !G.player.inHouse;
  return inBed && holds && left;
})());
check('iskolában a padnál E-re leül, a kijáratnál E-re kilép', (() => {
  G.player.riding = null; G.player.inHouse = null; G.player.sitting = null;
  const h = G.housesIn(SP.x, SP.y, 4000).find(x => x.type === 'iskola');
  if (!h) return true;                                    // ha a közelben nincs iskola, kihagyjuk
  G.enterHouse(h);
  const L = G.schoolLayout(G.player.inHouse.rw, G.player.inHouse.rh);
  G.player.ix = L.desks[0].x; G.player.iy = L.desks[0].y; G.onUse();
  const sat = G.player.sitting === 0;
  G.player.meal.sel = G.MENU.length + 1; G.onUse(); const stood = G.player.sitting === null;     // „Felállok” sor + E → feláll
  G.player.ix = L.exit.x; G.player.iy = L.exit.y; G.onUse();
  const left = !G.player.inHouse;
  return sat && stood && left;
})());
check('iskolába lépve van matek a táblán, padhoz ülve szó jelenik meg, a táblánál E új matekot ad', (() => {
  G.player.riding = null; G.player.inHouse = null; G.player.sitting = null;
  const h = G.housesIn(SP.x, SP.y, 4000).find(x => x.type === 'iskola');
  if (!h) return true;
  G.enterHouse(h);
  const hasMath = Array.isArray(G.player.schoolMath) && G.player.schoolMath.length >= 3;
  const L = G.schoolLayout(G.player.inHouse.rw, G.player.inHouse.rh);
  G.player.ix = L.desks[0].x; G.player.iy = L.desks[0].y; G.onUse();
  const word = G.player.schoolWord, wordOk = G.SCHOOL_WORDS.includes(word) && G.player.sitting === 0;
  G.onUse();                                              // feláll
  G.player.ix = L.board.x; G.player.iy = L.board.y + 6;
  let changed = false; for (let k = 0; k < 10 && !changed; k++) { const before = JSON.stringify(G.player.schoolMath); G.onUse(); if (JSON.stringify(G.player.schoolMath) !== before) changed = true; }
  G.leaveHouse();
  return hasMath && wordOk && changed;
})());
check('étteremben az asztalnál E-re leül, a kijáratnál E-re kilép', (() => {
  G.player.riding = null; G.player.inHouse = null; G.player.sitting = null;
  const h = G.housesIn(SP.x, SP.y, 4000).find(x => x.type === 'etterem');
  if (!h) return true;                                    // ha a közelben nincs étterem, kihagyjuk
  G.enterHouse(h);
  const L = G.restaurantLayout(G.player.inHouse.rw, G.player.inHouse.rh);
  G.player.ix = L.tables[0].x; G.player.iy = L.tables[0].y; G.onUse();
  const sat = G.player.sitting === 0;
  G.player.meal.sel = G.MENU.length + 1; G.onUse(); const stood = G.player.sitting === null;     // „Felállok” sor + E → feláll
  G.player.ix = L.exit.x; G.player.iy = L.exit.y; G.onUse();
  const left = !G.player.inHouse;
  return sat && stood && left;
})());
check('irodában/gyárban az asztalnál E-re leül, a kijáratnál E-re kilép', (() => {
  for (const type of ['iroda', 'gyar']) {
    G.player.riding = null; G.player.inHouse = null; G.player.sitting = null;
    const h = G.housesIn(SP.x, SP.y, 4000).find(x => x.type === type);
    if (!h) continue;
    G.enterHouse(h);
    const L = G.workLayout(G.player.inHouse.rw, G.player.inHouse.rh);
    G.player.ix = L.tables[0].x; G.player.iy = L.tables[0].y; G.onUse();
    if (G.player.sitting !== 0) { G.leaveHouse(); return false; }
    if (type === 'gyar') G.player.weave.sel = G.factoryProducts(G.factoryKind(h.seed)).length;   // a gyárban ülve a menü „Felállok” sora áll fel
    G.onUse(); if (G.player.sitting !== null) { G.leaveHouse(); return false; }
    G.player.ix = L.exit.x; G.player.iy = L.exit.y; G.onUse();
    if (G.player.inHouse) return false;
  }
  return true;
})());
check('drawBedroom létezik és a lakószoba nem dob hibát', (() => {
  G.player.riding = null; const h = { ...G.housesIn(SP.x, SP.y, 3000)[0], type: 'lakohaz' }; G.enterHouse(h);   // másolat: a World háza megosztott
  let ok = true; try { G.drawInterior(); } catch (e) { ok = false; console.error(e); }
  G.leaveHouse(); return ok && typeof G.drawBedroom === 'function';
})());
check('drawRestaurant és az ételrajz nem dob hibát (ülve és állva)', (() => {
  if (typeof G.drawRestaurant !== 'function' || typeof G.drawDish !== 'function') return false;
  const h = G.housesIn(SP.x, SP.y, 4000).find(x => x.type === 'etterem');
  if (!h) { try { G.drawRestaurant(0, 0, 360, 260); G.drawDish(100, 100, 'husleves'); return true; } catch (e) { return false; } }
  G.player.riding = null; G.enterHouse(h); G.player.sitting = null;
  let ok = true; try { G.drawInterior(); G.player.sitting = 0; G.drawInterior(); } catch (e) { ok = false; console.error(e); }
  G.player.sitting = null; G.leaveHouse(); return ok;
})());
check('drawSchool létezik és nem dob hibát (ülve és állva)', (() => {
  if (typeof G.drawSchool !== 'function') return false;
  const h = G.housesIn(SP.x, SP.y, 4000).find(x => x.type === 'iskola');
  if (!h) { try { G.drawSchool(0, 0, 360, 260); return true; } catch (e) { return false; } }
  G.player.riding = null; G.enterHouse(h); G.player.sitting = null;
  let ok = true; try { G.drawInterior(); G.player.sitting = 0; G.drawInterior(); } catch (e) { ok = false; console.error(e); }
  G.player.sitting = null; G.leaveHouse(); return ok;
})());
check('a bolt/iroda/gyár belseje nem dob hibát (ülve is), és a rajzolók léteznek', (() => {
  if (typeof G.drawShop !== 'function' || typeof G.drawWork !== 'function') return false;
  let ok = true;
  for (const type of ['bolt', 'iroda', 'gyar']) {
    const h = G.housesIn(SP.x, SP.y, 4000).find(x => x.type === type);
    if (!h) continue;
    G.player.riding = null; G.enterHouse(h); G.player.sitting = null;
    try { G.drawInterior(); G.player.sitting = 0; G.drawInterior(); } catch (e) { ok = false; console.error(e); }
    G.player.sitting = null; G.leaveHouse();
  }
  try { G.drawShop(0, 0, 360, 260); G.drawWork(0, 0, 360, 260); } catch (e) { ok = false; console.error(e); }
  return ok;
})());
check('drawRoomHeader (belső fejléc: teljes név + ikon) létezik, speciális típusra rajzol, lakóra nem', (() => {
  if (typeof G.drawRoomHeader !== 'function') return false;
  let drewSpecial = false;
  try {
    drewSpecial = G.drawRoomHeader(0, 0, 360, G.roomFor('etterem')) === true;   // visszaadja, hogy rajzolt-e fejlécet
    const lak = G.drawRoomHeader(0, 0, 360, G.roomFor('lakohaz'));
    return drewSpecial && lak === false;
  } catch (e) { return false; }
})());
check('a speciális típusok belseje sem dob hibát (mind a 6)', (() => {
  let ok = true;
  for (const t of ['gyar', 'iskola', 'iroda', 'bolt', 'etterem', 'tanya', 'szalon', 'allatkert', 'uzlet', 'istallo']) {
    const h = { ...G.housesIn(SP.x, SP.y, 3000)[0], type: t }; G.enterHouse(h);   // másolat: a World háza megosztott
    try { G.drawInterior(); } catch (e) { ok = false; console.error(e); }
    G.leaveHouse();
  }
  return ok;
})());

// --- Többjátékos: jármű és házban lét ---
check('netState járműben a car/kind mezőt küldi', (() => {
  G.player.inHouse = null; G.player.riding = { x: 10, y: 20, a: 0.5, angle: 0.5, kind: 'auto' };
  G.player.x = 10; G.player.y = 20;
  const s = G.netState();
  G.player.riding = null;
  return s.car === true && s.kind === 'auto';
})());
check('netState a hold és bed mezőt is küldi', (() => {
  G.player.inHouse = null; G.player.riding = null; G.player.holding = 'konyv'; G.player.inBed = false;
  const s = G.netState(); G.player.holding = '';
  return s.hold === 'konyv' && s.bed === false;
})());
check('buildDrop és buildTake a helyes üzenetet állítja össze (drop: w:2 világverzió)', (() => {
  const d = G.buildDrop('maci', 10, 20), t = G.buildTake(7);
  return d.t === 'drop' && d.name === 'maci' && d.x === 10 && d.y === 20 && d.w === 2 && t.t === 'take' && t.id === 7;
})());
check('az items üzenetet a net.items-be tölti', (() => {
  G.netReceive(JSON.stringify({ t: 'items', list: [{ id: 1, name: 'maci', x: 5, y: 6 }] }));
  return G.net.items.length === 1 && G.net.items[0].name === 'maci';
})());
check('offline a letett tárgy a helyi listába kerül és groundItems visszaadja', (() => {
  G.net.online = false; G.localDropped.length = 0;
  G.dropHere('maci', 100, 200);
  const g = G.groundItems();
  return g.length === 1 && g[0].name === 'maci' && g[0].x === 100;
})());
check('offline a tárgy felvehető (eltűnik a helyi listából)', (() => {
  G.net.online = false; G.localDropped.length = 0;
  G.dropHere('konyv', 0, 0); const it = G.groundItems()[0];
  G.takeItem(it.id);
  return G.groundItems().length === 0;
})());
check('kint E: ha nálad van tárgy, leteszed (a kéz kiürül, a földön megjelenik)', (() => {
  G.net.online = false; G.localDropped.length = 0;
  G.player.inHouse = null; G.player.riding = null; G.player.x = 9000; G.player.y = 9000; G.player.holding = 'maci';
  G.onUse();
  return G.player.holding === '' && G.groundItems().some(it => it.name === 'maci');
})());
check('kint E: üres kézzel a közeli letett tárgyat felveszed', (() => {
  G.net.online = false; G.localDropped.length = 0;
  G.player.inHouse = null; G.player.riding = null; G.player.holding = '';
  G.player.x = 9000; G.player.y = 9000; G.dropHere('konyv', 9010, 9000);
  G.onUse();
  return G.player.holding === 'konyv' && G.groundItems().length === 0;
})());
check('netState házban a bejárati ajtó pozícióját küldi (nem a belső koordinátát)', (() => {
  const h = G.housesIn(SP.x, SP.y, 1800)[0];
  G.enterHouse(h);
  const s = G.netState();
  G.leaveHouse();
  return Math.abs(s.x - h.door.x) < 1 && Math.abs(s.y - h.door.y) < 1 && s.car === false;
})());
check('a netConnect függvény létezik (a szerver ezt várja a kiszolgált fájlban)', /netConnect/.test(src));
check('a vászon méretet kapott (resize lefutott)', G.W === 1280 && G.H === 720);
check('resize: a belső felbontás a DPR-t követi (max 2×), a logikai W/H marad', (() => {
  window.devicePixelRatio = 3; G.resize();
  const ok = G.canvas.width === 1280 * 2 && G.canvas.height === 720 * 2 && G.W === 1280 && G.H === 720;
  window.devicePixelRatio = 1; G.resize(); return ok && G.canvas.width === 1280;
})());
check('controlsHint: asztali módban nyilak, érintős módban koppintás + E-gomb', (() => {
  G.setTouchMode(false); const a = G.controlsHint();
  G.setTouchMode(true); const b = G.controlsHint(); G.setTouchMode(false);
  return /Nyilak/.test(a) && /Koppints/.test(b) && /E-gomb/.test(b) && !/Nyilak/.test(b);
})());

// --- Útkeresés ---
check('blockedAt: ház belsejében igaz, az úton hamis', (() => {
  const h = G.housesIn(SP.x, SP.y, 3000)[0];
  return G.blockedAt(h.x, h.y, 12) === true && G.blockedAt(SP.x, SP.y, 12) === false;
})());
check('findPath: szabad terepen egyenes (egyetlen útpont = a cél)', (() => {
  const p = G.findPath(SP.x, SP.y, SP.x + 300, SP.y, 12);   // a főutcán kelet felé
  return !!p && p.length === 1 && Math.hypot(p[0].x - SP.x - 300, p[0].y - SP.y) < 1;
})());
check('findPath: a ház mögötti célhoz kerülő, ütközésmentes útvonalat ad', (() => {
  const TOL = 25;
  for (const h of G.housesIn(SP.x, SP.y, 3000)) {
    const a = { x: h.x - h.w / 2 - 40, y: h.y }, b = { x: h.x + h.w / 2 + 40, y: h.y };
    if (G.blockedAt(a.x, a.y, 12) || G.blockedAt(b.x, b.y, 12) || G.lineClear(a.x, a.y, b.x, b.y, 12)) continue;
    const p = G.findPath(a.x, a.y, b.x, b.y, 12);
    if (!p || p.length < 2) return false;
    let cx = a.x, cy = a.y;
    for (const w of p) { if (!G.lineClear(cx, cy, w.x, w.y, 12)) return false; cx = w.x; cy = w.y; }
    return Math.hypot(cx - b.x, cy - b.y) < TOL;
  }
  return false;                                           // kell lennie ilyen háznak a közelben
})());
check('findPath: akadályon belüli célt a legközelebbi szabad pontra igazítja', (() => {
  const h = NEAR[0];
  const p = G.findPath(SP.x, SP.y, h.x, h.y, 12);
  return !!p && p.length >= 1 && !G.blockedAt(p[p.length - 1].x, p[p.length - 1].y, 12);
})());
check('findPath: a falnak nyomódó kiindulásból is talál utat', (() => {
  const h = G.housesIn(SP.x, SP.y, 3000)[0];
  const sx = h.x - h.w / 2 - 12, sy = h.y;               // pont az ütközési határon
  return G.findPath(sx, sy, sx - 200, sy, 12) !== null;
})());
check('findPath: túl távoli célra null (nincs lefagyás), gyors', (() => {
  const t0 = Date.now(); const p = G.findPath(SP.x, SP.y, SP.x + 9000, SP.y, 12);
  return p === null && Date.now() - t0 < 500;
})());

// --- Koppintás ---
check('screenToWorld a worldToScreen inverze', (() => {
  G.player.x = 120; G.player.y = -80;
  const s = G.worldToScreen(500, 260), w = G.screenToWorld(s[0], s[1]);
  G.player.x = SP.x; G.player.y = SP.y; return Math.hypot(w.x - 500, w.y - 260) < 0.01;
})());
check('isTap: rövid, kis mozgású érintés koppintás; húzás vagy hosszú nyomás nem', (() =>
  G.isTap({ x: 10, y: 10, t: 0 }, { x: 14, y: 12, t: 120 }) &&
  !G.isTap({ x: 10, y: 10, t: 0 }, { x: 60, y: 10, t: 120 }) &&
  !G.isTap({ x: 10, y: 10, t: 0 }, { x: 10, y: 10, t: 900 }))());
check('koppintás: a gyalogos az útvonalon halad és megérkezik, a cél törlődik', (() => {
  G.navClear(); G.player.inHouse = null; G.player.riding = null; G.player.x = SP.x; G.player.y = SP.y;
  const s = G.worldToScreen(SP.x + 300, SP.y); G.handleTap(s[0], s[1]);
  if (!G.nav.goal) return false;
  for (let i = 0; i < 400 && G.nav.goal; i++) G.updatePlayer(0.016);
  const ok = !G.nav.goal && Math.hypot(G.player.x - SP.x - 300, G.player.y - SP.y) < 12;
  G.player.x = SP.x; G.player.y = SP.y; return ok;
})());
check('koppintás: ház mögötti célhoz a játékos megkerüli a házat és odaér', (() => {
  for (const h of G.housesIn(SP.x, SP.y, 3000)) {
    const a = { x: h.x - h.w / 2 - 40, y: h.y }, b = { x: h.x + h.w / 2 + 40, y: h.y };
    if (G.blockedAt(a.x, a.y, 12) || G.blockedAt(b.x, b.y, 12) || G.lineClear(a.x, a.y, b.x, b.y, 12)) continue;
    G.navClear(); G.player.inHouse = null; G.player.riding = null; G.player.x = a.x; G.player.y = a.y;
    const s = G.worldToScreen(b.x, b.y); G.handleTap(s[0], s[1]);
    for (let i = 0; i < 1500 && G.nav.goal; i++) G.updatePlayer(0.016);
    const ok = !G.nav.goal && Math.hypot(G.player.x - b.x, G.player.y - b.y) < 25;
    G.player.x = SP.x; G.player.y = SP.y; return ok;
  }
  return false;
})());
check('nyíl lenyomása azonnal törli a koppintásos célt', (() => {
  G.navClear(); G.player.x = SP.x; G.player.y = SP.y;
  const s = G.worldToScreen(SP.x + 300, SP.y); G.handleTap(s[0], s[1]);
  G.keys.ArrowLeft = true; G.updatePlayer(0.016); G.keys.ArrowLeft = false;
  const ok = !G.nav.goal; G.player.x = SP.x; G.player.y = SP.y; return ok;
})());
check('elakadás (1,5 mp alig mozdul) után a cél törlődik, a játékos nem megy a házba', (() => {
  const h = NEAR[0];
  G.navClear(); G.player.x = h.x - h.w / 2 - 14; G.player.y = h.y;
  G.navSet({ x: h.x + h.w / 2 + 60, y: h.y }, [{ x: h.x + h.w / 2 + 60, y: h.y }]);   // egyenesen a házon át
  for (let i = 0; i < 200 && G.nav.goal; i++) G.updatePlayer(0.016);
  const ok = !G.nav.goal && !G.blockedAt(G.player.x, G.player.y, 4);
  G.player.x = SP.x; G.player.y = SP.y; return ok;
})());
check('távoli (> 3000 px) koppintás nem fagy le: egyenes cél lesz', (() => {
  G.navClear(); G.player.x = SP.x; G.player.y = SP.y;
  const s = G.worldToScreen(SP.x + 9000, SP.y); const t0 = Date.now(); G.handleTap(s[0], s[1]);
  const ok = Date.now() - t0 < 500 && G.nav.goal && G.nav.pts.length === 1; G.navClear(); return ok;
})());
check('házba lépéskor a koppintásos cél törlődik', (() => {
  G.navClear(); G.player.x = SP.x; G.player.y = SP.y; G.navSet({ x: SP.x + 50, y: SP.y }, [{ x: SP.x + 50, y: SP.y }]);
  const h = G.housesIn(SP.x, SP.y, 3000)[0]; G.enterHouse(h); const a = !G.nav.goal; G.leaveHouse();
  G.player.x = SP.x; G.player.y = SP.y; return a;
})());
check('szobában koppintásra a játékos a falakon belüli pontra lép és megáll', (() => {
  G.navClear(); G.player.inHouse = null;
  const h = G.housesIn(SP.x, SP.y, 3000).find(x => x.type === 'lakohaz'); G.enterHouse(h);
  const r = G.player.inHouse, ox = G.W / 2 - r.rw / 2, oy = G.H / 2 - r.rh / 2;
  G.handleTap(ox + r.rw / 2 + 40, oy + r.rh / 2 - 30);
  const ok = G.nav.indoor && !!G.nav.goal;
  for (let i = 0; i < 300 && G.nav.goal; i++) G.updateInterior(0.016);
  const arrived = !G.nav.goal && Math.hypot(G.player.ix - (r.rw / 2 + 40), G.player.iy - (r.rh / 2 - 30)) < 8;
  G.handleTap(ox - 500, oy - 500);                        // a szobán kívülre: a falra szorul
  const clamped = !!G.nav.goal && G.nav.goal.x >= 16 && G.nav.goal.y >= 16;
  G.navClear(); G.leaveHouse(); G.player.x = SP.x; G.player.y = SP.y; return ok && arrived && clamped;
})());
check('szobában ülve / alvás közben a koppintás nem csinál semmit', (() => {
  G.navClear(); const h = G.housesIn(SP.x, SP.y, 3000).find(x => x.type === 'lakohaz'); G.enterHouse(h);
  G.player.sitting = 0; G.handleTap(G.W / 2, G.H / 2); const a = !G.nav.goal; G.player.sitting = null;
  G.player.inBed = true; G.handleTap(G.W / 2, G.H / 2); const b = !G.nav.goal; G.player.inBed = false;
  G.leaveHouse(); G.player.x = SP.x; G.player.y = SP.y; return a && b;
})());
check('szobában ha leülünk/lefekszünk, a koppintásos cél törlődik (nem sétál tovább felálláskor)', (() => {
  G.navClear(); const h = G.housesIn(SP.x, SP.y, 3000).find(x => x.type === 'lakohaz'); G.enterHouse(h);
  G.handleTap(G.W / 2, G.H / 2); G.player.sitting = 0; G.updateInterior(0.016); const a = !G.nav.goal; G.player.sitting = null;
  G.handleTap(G.W / 2, G.H / 2); G.player.inBed = true; G.updateInterior(0.016); const b = !G.nav.goal; G.player.inBed = false;
  G.leaveHouse(); G.player.x = SP.x; G.player.y = SP.y; return a && b;
})());
check('szobában a nyíl lenyomása törli a koppintásos célt', (() => {
  G.navClear(); const h = G.housesIn(SP.x, SP.y, 3000).find(x => x.type === 'lakohaz'); G.enterHouse(h);
  G.handleTap(G.W / 2, G.H / 2); G.keys.ArrowLeft = true; G.updateInterior(0.016); G.keys.ArrowLeft = false;
  const ok = !G.nav.goal; G.leaveHouse(); G.player.x = SP.x; G.player.y = SP.y; return ok;
})());
check('navVehicleInput: előre gyorsít, a cél felé fordul, közel fékez', (() => {
  const v = { x: 0, y: 0, angle: 0, speed: 100, kind: 'auto' };
  const ahead = G.navVehicleInput(v, 400, 0, 50);
  const left = G.navVehicleInput(v, 0, -400, 50);          // negatív y felé: a szög csökken
  const right = G.navVehicleInput(v, 0, 400, 50);
  const near = G.navVehicleInput(v, 30, 0, 50);
  return ahead.fwd === 1 && Math.abs(ahead.turn) < 0.2 && left.turn < 0 && right.turn > 0 && near.fwd < 0;
})());
check('detectTouch: az elsődleges mutató dönt (érintőképernyős laptop = nem telefon)', (() => {
  const old = window.matchMedia, oldT = window.ontouchstart;
  window.ontouchstart = null;                                           // van érintés-API
  window.matchMedia = q => ({ matches: false });                        // de az elsődleges mutató pontos (egér)
  const laptop = G.detectTouch();
  window.matchMedia = q => ({ matches: /coarse/.test(q) });             // telefon: durva mutató
  const phone = G.detectTouch();
  window.matchMedia = undefined;                                        // nincs matchMedia: az érintés-API dönt
  const fallback = G.detectTouch();
  delete window.ontouchstart; const none = G.detectTouch();
  window.matchMedia = old; if (oldT !== undefined) window.ontouchstart = oldT;
  return laptop === false && phone === true && fallback === true && none === false;
})());
check('tapTracker: elveszett pointerup után sem némul el a koppintás', (() => {
  const t = G.makeTapTracker();
  t.down({ id: 1, primary: true, x: 10, y: 10, t: 0 });                 // ennek az up-ja sosem érkezik
  t.down({ id: 2, primary: true, x: 50, y: 50, t: 1000 });
  const tap = t.up({ id: 2, x: 52, y: 51, t: 1100 });
  return !!tap && tap.x === 52 && tap.y === 51;
})());
check('tapTracker: húzás és kétujjas mozdulat nem koppintás', (() => {
  const t = G.makeTapTracker();
  t.down({ id: 1, primary: true, x: 10, y: 10, t: 0 });
  const drag = t.up({ id: 1, x: 90, y: 10, t: 100 });
  t.down({ id: 1, primary: true, x: 10, y: 10, t: 200 }); t.down({ id: 2, primary: false, x: 60, y: 10, t: 210 });
  const a = t.up({ id: 2, x: 61, y: 10, t: 300 }), b = t.up({ id: 1, x: 11, y: 10, t: 310 });
  t.down({ id: 3, primary: true, x: 5, y: 5, t: 400 }); const ok = t.up({ id: 3, x: 6, y: 5, t: 450 });   // utána újra működik
  return !drag && !a && !b && !!ok;
})());
check('autó: ha egy köztes útpont a fordulókörén belül van, nem kerengi örökké', (() => {
  G.navClear(); G.player.inHouse = null;
  const v = { x: SP.x, y: SP.y, angle: 0, a: 0, speed: 520, kind: 'auto' }; G.player.riding = v;
  const goal = { x: SP.x + 700, y: SP.y };
  G.navSet(goal, [{ x: SP.x, y: SP.y + 100 }, goal]);                             // az első útpont oldalt, a fordulókörön belül
  for (let i = 0; i < 2200 && G.nav.goal; i++) G.updateDriving(0.016);  // 35 s
  const ok = !G.nav.goal; G.player.riding = null; G.navClear(); G.player.x = SP.x; G.player.y = SP.y; return ok;
})());
check('autóval koppintott pontig vezet, megérkezik és nem kerengi (15 s alatt kész)', (() => {
  G.navClear(); G.player.inHouse = null; G.player.riding = null;
  const v = G.vehiclesIn(SP.x, SP.y, 1500).find(q => q.kind === 'auto') || G.vehiclesIn(SP.x, SP.y, 1500)[0];
  v.speed = 0; v.angle = v.a; G.player.riding = v; G.player.x = v.x; G.player.y = v.y;
  const gx = v.x + Math.cos(v.angle) * 400 + Math.cos(v.angle + 1.2) * 120, gy = v.y + Math.sin(v.angle) * 400 + Math.sin(v.angle + 1.2) * 120;
  const s = G.worldToScreen(gx, gy); G.handleTap(s[0], s[1]);
  const had = !!G.nav.goal;
  for (let i = 0; i < 940 && G.nav.goal; i++) G.updateDriving(0.016);
  const done = !G.nav.goal && Math.hypot(v.x - gx, v.y - gy) < 80;
  G.player.riding = null; G.navClear(); G.player.x = SP.x; G.player.y = SP.y; return had && done;
})());

// mozgás: a jobbra nyíl nyomva a játékos x nő, és a GitHub Pages-en nincs kapcsolat
const x0 = G.player.x;
G.keys.ArrowRight = true;
G.updatePlayer(0.1);
check('a jobbra nyílra a játékos jobbra mozog', G.player.x > x0);
G.keys.ArrowRight = false;

// a netState csak a helyzetet és a kinézetet adja ki (a szerver úgyis szűri)
const s = G.netState();
check('a netState a helyzetet és a nevet adja', typeof s.x === 'number' && typeof s.y === 'number' && s.name === 'Szofi');

// a szerver „players” üzenetét feldolgozza: megjelenik egy másik játékos
G.net.id = 1;
G.netReceive(JSON.stringify({ t: 'players', list: [
  { id: 1, x: 0, y: 0, a: 0, name: 'Szofi', shirt: '#2f6fd0' },      // mi magunk: kihagyva
  { id: 2, x: 300, y: 400, a: 1, name: 'Bence', shirt: '#d42020' },
] }));
check('a többi játékost felveszi a listába (magát kihagyva)', G.net.others.size === 1 && G.net.others.get(2).x === 300);

// a kilépett játékos eltűnik
G.netReceive(JSON.stringify({ t: 'players', list: [{ id: 1, x: 0, y: 0, a: 0, name: 'Szofi' }] }));
check('a kilépett játékos eltűnik a listából', G.net.others.size === 0);

// a hibás üzenet nem dob hibát
G.netReceive('nem json');
G.netReceive(JSON.stringify({ t: 'ismeretlen' }));
check('a hibás / ismeretlen üzenetet csendben kihagyja', true);

// --- Szereplő-sprite-ok ---
check('a sprite-rajzolók léteznek', typeof G.drawPerson === 'function' && typeof G.drawCarSprite === 'function' && typeof G.drawHorseSprite === 'function');
check('egy sprite rajzolása nem dob hibát (kamu ctx)', (() => { try { G.drawPerson(100, 100, 0, '#fff', 'A'); G.drawCarSprite(100, 100, 1, '#f00'); G.drawHorseSprite(100, 100, 2, '#8a5a2b'); return true; } catch (e) { return false; } })());
// --- Autómodellek (drawCarSprite model-paraméter): öt lányos modell, kabrió az alapértelmezett ---
(function () {
  const MODELS = ['kabrio', 'bogar', 'kupe', 'busz', 'limuzin'];
  const OPS = ['fill', 'stroke', 'fillRect', 'strokeRect', 'moveTo', 'lineTo', 'arc', 'ellipse', 'quadraticCurveTo', 'bezierCurveTo', 'rect', 'fillText', 'save', 'restore', 'translate', 'rotate', 'scale', 'beginPath', 'closePath'];
  // a kamu ctx hívássorozata (név + argumentumok + az aktuális fillStyle/strokeStyle): ujjlenyomat, rajzművek száma, NaN
  function rec(fn) {
    const res = { sig: [], draws: 0, bad: 0 }; let fs_ = '', ss = '';
    for (const m of OPS) ctxStub[m] = (...a) => {
      if (m === 'fill' || m === 'stroke' || m === 'fillRect' || m === 'strokeRect' || m === 'fillText') res.draws++;
      for (const v of a) if (typeof v === 'number' && !Number.isFinite(v)) res.bad++;
      res.sig.push(m + '(' + a.map(v => typeof v === 'number' ? v.toFixed(2) : String(v)).join(',') + ')' + fs_ + '|' + ss);
    };
    Object.defineProperty(ctxStub, 'fillStyle', { configurable: true, get: () => fs_, set: v => { fs_ = String(v); } });
    Object.defineProperty(ctxStub, 'strokeStyle', { configurable: true, get: () => ss, set: v => { ss = String(v); } });
    try { fn(); } finally { for (const m of OPS) delete ctxStub[m]; delete ctxStub.fillStyle; delete ctxStub.strokeStyle; }
    res.sig = res.sig.join(';'); return res;
  }
  const draw = (model, a) => rec(() => G.drawCarSprite(300, 300, a === undefined ? 0.7 : a, '#f2a6c8', undefined, model));
  check('drawCarSprite: mind az öt modell kirajzolódik, nem dob, nincs NaN, és rajzol', MODELS.every(m => {
    try { for (const a of [0, 1.6, 3.14, -1.6]) { const r = draw(m, a); if (r.bad || r.draws < 5) return false; } return true; } catch (e) { return false; }
  }));
  const sigs = MODELS.map(m => draw(m).sig);
  check('drawCarSprite: a modellek rajzolatai páronként különböznek', new Set(sigs).size === MODELS.length);
  check('drawCarSprite: ismeretlen / hiányzó modell = kabrió rajza', draw('trabant').sig === sigs[0] && draw('constructor').sig === sigs[0] && draw(undefined).sig === sigs[0] && draw(null).sig === sigs[0]);
  check('drawCarSprite: modellenként a rajzműveletek száma korlátos (≤ 80), és determinisztikus', MODELS.every(m => { const r = draw(m); return r.draws <= 80 && draw(m).sig === r.sig; }));
})();
check('drawHorseSprite a mozgás-jelzővel (flags) sem dob hibát több irányban', (() => {
  try { for (const a of [0, 1.6, 3.14, -1.6]) { G.drawHorseSprite(100, 100, a, '#8a5a2b', 'Ló', { moving: true }); G.drawHorseSprite(100, 100, a, '#8a5a2b', 'Ló', { moving: false }); } return true; } catch (e) { return false; }
})());
check('a kézben tartott tárgy rajza nem dob hibát', (() => { try { G.drawPerson(100, 100, 0, '#fff', 'A', 'maci'); return true; } catch (e) { return false; } })());
check('vehicleQuad a talajon fekvő téglalapot ad (szemközti oldalak egyenlők)', (() => {
  const q = G.vehicleQuad(0, 0, 0, 120, 60);        // 4 világ-sarok: [elöl-bal, elöl-jobb, hátul-jobb, hátul-bal]
  const d = (p, r) => Math.hypot(p[0] - r[0], p[1] - r[1]);
  const s01 = d(q[0], q[1]), s23 = d(q[2], q[3]), s12 = d(q[1], q[2]), s30 = d(q[3], q[0]);
  return Math.abs(s01 - s23) < 1e-6 && Math.abs(s12 - s30) < 1e-6 && q.length === 4;
})());
check('vehicleQuad a szöggel forgat (a=π/2 esetén más, mint a=0)', (() => {
  const a = G.vehicleQuad(0, 0, 0, 120, 60), b = G.vehicleQuad(0, 0, Math.PI / 2, 120, 60);
  return Math.abs(a[0][0] - b[0][0]) > 1 || Math.abs(a[0][1] - b[0][1]) > 1;
})());

// --- Ház- és utcarajz ---
check('a drawHouse és a talaj/út/tó rajza léteznek és nem dobnak', (() => {
  try { const h = G.housesIn(SP.x, SP.y, 2400)[0]; G.drawHouse(h); G.drawGround(); G.drawLakes(); G.drawRoads(); return true; } catch (e) { console.error(e); return false; }
})());
check('a régi ideiglenes rajz (drawStreets) és a használatlan streetStyle eltűnt', G.drawStreets === undefined && G.streetStyle === undefined);
check('drawHomeDetails (kémény + kertkapu) létezik és a lakóházra nem dob hibát', (() => {
  if (typeof G.drawHomeDetails !== 'function') return false;
  const lak = G.housesIn(SP.x, SP.y, 4000).find(h => h.type === 'lakohaz');
  try { G.drawHouse(lak); return true; } catch (e) { return false; }
})());

// --- Rajz: talaj, görbe utak, tavak, hegyek, táblák, HUD (8. lépés) ---
const sortedByKey = (list) => list.every((e, i) => i === 0 || list[i - 1].key <= e.key);
check('drawGround/drawRoads/drawLakes/drawSign léteznek és nem dobnak a kezdőpont körül', (() => {
  G.player.inHouse = null; G.player.riding = null; G.player.x = SP.x; G.player.y = SP.y;
  if (![G.drawGround, G.drawRoads, G.drawLakes, G.drawSign].every(f => typeof f === 'function')) return false;
  try { G.drawGround(); G.drawLakes(); G.drawRoads(); for (const k of ['telepules', 'seb', 'vege']) G.drawSign(100, 100, k, k === 'telepules' ? 'Almafalva' : k === 'seb' ? '30' : 'Vége'); return true; } catch (e) { console.error(e); return false; }
})());
check('a talaj/tó/út rajza egy tó mellett sem dob (a terrainIn ott tavat ad)', (() => {
  const c = LAKE[0]; G.player.x = c.x + c.r + 40; G.player.y = c.y;
  const T = World.terrainIn(G.player.x, G.player.y, 500);
  try { G.drawGround(); G.drawLakes(); G.drawRoads(); G.drawCity(); } catch (e) { console.error(e); return false; } finally { G.player.x = SP.x; G.player.y = SP.y; }
  return T.lakes.length > 0;
})());
check('egy hegy mellett a rajzlistában van \'hegy\' elem (csúccsal, h magassággal), és a lista kulcs szerint rendezett', (() => {
  const c = PEAKS[0]; G.player.x = c.x + c.r + 40; G.player.y = c.y;
  const list = G.buildDrawList();
  let ok = true; try { G.drawCity(); } catch (e) { console.error(e); ok = false; }
  G.player.x = SP.x; G.player.y = SP.y;
  const hegy = list.filter(e => e.type === 'hegy');
  return ok && hegy.length > 0 && hegy.every(e => e.h > 0 && e.r > 0) && sortedByKey(list);
})());
check('a kezdőváros körül a rajzlistában van \'tabla\' elem (kind + text), és a lista kulcs szerint rendezett', (() => {
  G.player.x = SP.x; G.player.y = SP.y;
  const list = G.buildDrawList(), t = list.filter(e => e.type === 'tabla');
  return t.length > 0 && t.every(e => ['telepules', 'seb', 'vege', 'vad', 'tehen', 'iskola', 'kanyar', 'stop', 'fout', 'kor'].includes(e.kind) && typeof e.text === 'string' && (['vad', 'tehen', 'iskola', 'stop', 'fout', 'kor'].includes(e.kind) ? e.text === '' : e.text.length > 0)) && sortedByKey(list);
})());
check('HUD: a városban a bal felső sarokban a város neve (kiírva), a városon kívül nincs', (() => {
  if (typeof G.drawHud !== 'function') return false;
  const texts = []; ctxStub.fillText = (t) => texts.push(String(t));
  const town = World.townAt(SP.x, SP.y);
  G.player.x = SP.x; G.player.y = SP.y; G.drawHud();
  const inTown = !!town && texts.includes(town.name);
  texts.length = 0;
  const c = LAKE[0]; G.player.x = c.x + c.r + 40; G.player.y = c.y;   // a tó tájrégióban van
  const out = World.townAt(G.player.x, G.player.y); G.drawHud();
  const outside = !out && !texts.some(t => town && t === town.name);
  delete ctxStub.fillText; G.player.x = SP.x; G.player.y = SP.y;
  return inTown && outside;
})());
// --- Átkelő állatok (vadveszély): rajzlista, rajz, enyhe ütközés (Task 4) ---
{
  const crossings = World.crossingsIn(SP.x, SP.y, 20000).slice().sort((a, b) => Math.hypot(a.x - SP.x, a.y - SP.y) - Math.hypot(b.x - SP.x, b.y - SP.y));
  const CV = crossings.find(c => c.kind === 'vad') || crossings[0];
  const durOf = (c) => c.kind === 'tehen' ? World.C.CROSS_DUR_TEHEN : World.C.CROSS_DUR_VAD;
  const midT = (c, n) => c.phase + c.cycle * n + durOf(c) * 0.5;            // az n-edik átkelés közepe
  const hasApi = typeof G.crossingAnimalsIn === 'function' && typeof G.setWorldClock === 'function' && typeof G.checkAnimalHits === 'function';
  check('van átkelő a kezdőpont körül (a tesztekhez)', !!CV);
  check('crossingAnimalsIn: az átkelés közepén állatot ad (c + an új fajjal), az ablakon kívül []', (() => {
    if (!hasApi || !CV) return false;
    const t = midT(CV, 3), a = G.crossingAnimalsIn(CV.x, CV.y, 200, t), b = G.crossingAnimalsIn(CV.x, CV.y, 200, t + durOf(CV) + 1);
    return a.length === 1 && a[0].c.id === CV.id && ['nyul', 'oz', 'roka', 'tehen'].includes(a[0].an.kind) && Number.isFinite(a[0].an.x) && b.length === 0;
  })());
  check('buildDrawList: egy átkelőnél az átkelés alatt \'allat\' elem új fajjal, a lista kulcs szerint rendezett', (() => {
    if (!hasApi || !CV) return false;
    const t = midT(CV, 3); G.setWorldClock(() => t);
    G.player.inHouse = null; G.player.riding = null; G.player.x = CV.x + 80; G.player.y = CV.y;
    const list = G.buildDrawList();
    let ok = true; try { G.drawCity(); } catch (e) { console.error(e); ok = false; }
    G.player.x = SP.x; G.player.y = SP.y;
    return ok && list.some(e => e.type === 'allat' && ['nyul', 'oz', 'roka', 'tehen'].includes(e.kind)) && sortedByKey(list);
  })());
  check('drawAnimal: a nyúl/őz/róka/tehén rajza nem dob (mozgásban, ugrásban, ijedten is)', (() => {
    try { for (const k of ['nyul', 'oz', 'roka', 'tehen']) for (const f of [{}, { phase: 2, moving: true, hop: 0.8, scared: true }, { moving: false }]) G.drawAnimal(200, 200, 0.7, k, null, f); return true; } catch (e) { console.error(e); return false; }
  })());
  check('ütközés: 120 px/s-os jármű az állat útjában → sebesség 0,4×, camShake > 0; a második képkockán ugyanabból az átkelésből nincs újabb lassítás', (() => {
    if (!hasApi || !CV) return false;
    const t = midT(CV, 4); G.setWorldClock(() => t);
    const an = G.crossingAnimalsIn(CV.x, CV.y, 200, t)[0].an;
    const v = { id: 'teszt_auto', kind: 'auto', x: an.x, y: an.y, a: 0, angle: 0, speed: 120, color: '#d42020' };
    G.player.inHouse = null; G.player.riding = v; G.player.x = v.x; G.player.y = v.y;
    G.checkAnimalHits(0.016);
    const s1 = v.speed, sh1 = G.camShake;
    G.checkAnimalHits(0.016);
    const s2 = v.speed;
    return Math.abs(s1 - 48) < 1e-9 && sh1 > 0 && sh1 <= 0.25 && s2 === s1;
  })());
  check('ütközés: lassú (< 60 px/s) jármű nem üt; a camShake lecseng 0-ra (nem negatív, nem NaN)', (() => {
    if (!hasApi || !CV) return false;
    G.checkAnimalHits(1); const decayed = G.camShake;
    const t = midT(CV, 5); G.setWorldClock(() => t);
    const an = G.crossingAnimalsIn(CV.x, CV.y, 200, t)[0].an;
    const v = { id: 'teszt_auto2', kind: 'auto', x: an.x, y: an.y, a: 0, angle: 0, speed: 50 };
    G.player.riding = v; G.player.x = v.x; G.player.y = v.y;
    G.checkAnimalHits(0.016);
    return decayed === 0 && v.speed === 50 && G.camShake === 0;
  })());
  check('ütközés: gyalogosan és házban nincs ütközés (camShake 0 marad)', (() => {
    if (!hasApi || !CV) return false;
    const t = midT(CV, 6); G.setWorldClock(() => t);
    const an = G.crossingAnimalsIn(CV.x, CV.y, 200, t)[0].an;
    G.player.riding = null; G.player.x = an.x; G.player.y = an.y;
    G.checkAnimalHits(0.016);
    const foot = G.camShake === 0;
    const v = { id: 'teszt_auto3', kind: 'auto', x: an.x, y: an.y, a: 0, angle: 0, speed: 200 };
    G.player.riding = v; G.player.inHouse = { back: { x: an.x, y: an.y } };
    G.checkAnimalHits(0.016);
    const house = G.camShake === 0 && v.speed === 200;
    G.player.inHouse = null; G.player.riding = null; G.player.x = SP.x; G.player.y = SP.y;
    G.setWorldClock(() => Date.now() / 1000);
    return foot && house;
  })());
  // az ütött állat valóban elszalad: a rajzolt helye a hit óta eltelt idővel (korlátosan) távolodik az átkelő vonalától / az autótól
  const hitAt = (n, spd) => {   // egy 'spd' sebességű autó pont az n-edik átkelés közepén álló állatnál; visszaadja { t, v, an }
    const t = midT(CV, n); G.setWorldClock(() => t);
    const an = G.crossingAnimalsIn(CV.x, CV.y, 200, t)[0].an;
    const v = { id: 'teszt_auto_f' + n, kind: 'auto', x: an.x, y: an.y, a: 0, angle: 0, speed: spd, color: '#d42020' };
    G.player.inHouse = null; G.player.riding = v; G.player.x = v.x; G.player.y = v.y;
    return { t, v, an };
  };
  const drawnNear = (x, y) => G.buildDrawList().filter(e => e.type === 'allat' && e.moving && e.kind !== 'kutya' && e.kind !== 'macska').sort((a, b) => Math.hypot(a.wx - x, a.wy - y) - Math.hypot(b.wx - x, b.wy - y))[0];   // a (x,y)-hoz legközelebbi átkelő állat (más átkelők is lehetnek a látótérben)
  check('animalHits: a véget ért átkelés bejegyzése kiesik (házban is: nincs korlátlan növekedés)', (() => {
    if (!hasApi || !CV) return false;
    G.animalHits.clear();
    const { t, v } = hitAt(7, 120);
    G.checkAnimalHits(0.016);
    const added = G.animalHits.size === 1;
    G.player.inHouse = { back: { x: v.x, y: v.y } };   // házban a checkAnimalHits korán visszatér: a takarításnak ez előtt kell lennie
    G.setWorldClock(() => t + 45);
    G.checkAnimalHits(0.016);
    const prunedInHouse = G.animalHits.size === 0;
    G.player.inHouse = null; G.player.riding = null; G.player.x = SP.x; G.player.y = SP.y; G.animalHits.clear();
    G.setWorldClock(() => Date.now() / 1000);
    return added && prunedInHouse;
  })());
  check('az ütött állat elszalad: hit után a rajzolt helye távolabb van az autótól, mint a nem ütötté ugyanabban a pillanatban (korlátosan), a \'scared\' jelző be van állítva', (() => {
    if (!hasApi || !CV) return false;
    G.animalHits.clear();
    const { t, v } = hitAt(8, 120);
    G.checkAnimalHits(0.016);
    const hitSpeed = v.speed; v.speed = 0;
    const dist = (e) => Math.hypot(e.wx - v.x, e.wy - v.y);
    G.setWorldClock(() => t); const e0 = drawnNear(v.x, v.y);
    const res = [];
    for (const dt of [0.4, 0.8, 1.2]) {
      G.setWorldClock(() => t + dt);
      const base = G.crossingAnimalsIn(CV.x, CV.y, 200, t + dt)[0].an;   // a nem megijedt állat helye ugyanekkor
      const e = drawnNear(base.x, base.y);
      res.push({ e, far: dist(e) - Math.hypot(base.x - v.x, base.y - v.y), shift: Math.hypot(e.wx - base.x, e.wy - base.y) });
    }
    // nem tűnik el az út mellett: az átkelés vége után is szalad, folytonosan, és a ligetben (alpha → 0) lesz vége (ADR-0062)
    const nth = G.crossingAnimalsIn(CV.x, CV.y, 200, t)[0].an.n; let prev = null, jump = 0, lastA = 1, longer = false;
    for (let u = 0; u < 12; u += 0.05) { G.setWorldClock(() => t + u); const q = G.crossingRunsIn(CV.x, CV.y, 2000, t + u).find(o => o.c.id === CV.id && o.an.n === nth); if (!q) break; if (prev) jump = Math.max(jump, Math.hypot(q.an.x - prev.x, q.an.y - prev.y)); prev = q.an; lastA = q.an.alpha; if (Math.hypot(q.an.x - CV.x, q.an.y - CV.y) > 300) longer = true; }
    // a valódi képkocka-sorrendben (takarítás + rajz): ha a megijedt állat egyszer beért a ligetbe, ugyanaz az átkelés nem jelenik meg újra
    let was = null, lost = false, again = 0, back = 0;   // back: a legnagyobb elmozdulás két képkocka között (a visszaugrás itt látszik)
    for (let u = 0; u < 45; u += 0.05) { G.setWorldClock(() => t + u); G.checkAnimalHits(0.05); const q = G.crossingRunsIn(CV.x, CV.y, 2000, t + u).find(o => o.c.id === CV.id && o.an.n === nth); if (q && lost) again++; if (q && was) back = Math.max(back, Math.hypot(q.an.x - was.x, q.an.y - was.y)); if (q) was = q.an; else if (was) lost = true; }
    const smooth = longer && jump < 45 && lastA < 0.35 && lost && again === 0 && back < 45;
    G.setWorldClock(() => t + 45); G.checkAnimalHits(0.016); const gone = G.animalHits.size === 0;   // a ligetben a bejegyzés kiesik
    G.animalHits.clear(); G.setWorldClock(() => t + 1.2);
    const unscared = drawnNear(v.x, v.y);
    G.player.riding = null; G.player.x = SP.x; G.player.y = SP.y; G.setWorldClock(() => Date.now() / 1000);
    return !!e0 && e0.scared === true && res.every(r => r.e && r.e.scared === true && r.far > 1 && r.shift <= 300) && res[2].shift > res[0].shift && !!unscared && unscared.scared === false && gone && smooth && hitSpeed < 120;
  })());
}

// --- Lámpák és vadveszély-táblák rajza (Task 5) ---
{
  const lights = World.lightsIn(SP.x, SP.y, 20000).slice().sort((a, b) => Math.hypot(a.x - SP.x, a.y - SP.y) - Math.hypot(b.x - SP.x, b.y - SP.y));
  const LT = lights[0];
  const atPhase = (l, k) => -l.phase + k;                                  // a ciklus k. másodperce (ew: 0–10 zöld, 12–22 piros)
  const standAt = (x, y) => { G.player.inHouse = null; G.player.riding = null; G.player.x = x; G.player.y = y; };
  // a ctx.fillStyle értékeinek megfigyelése (a kamu ctx a beállított értéket tárolja; egy tulajdonság-csapda gyűjti)
  function recordFills(fn) {
    const seen = new Set(); let cur = '';
    Object.defineProperty(ctxStub, 'fillStyle', { configurable: true, get: () => cur, set: v => { cur = v; seen.add(String(v)); } });
    try { fn(); } finally { delete ctxStub.fillStyle; }
    return seen;
  }
  check('van lámpa a kezdőpont körül (a tesztekhez)', !!LT);
  check('drawSign: a \'vad\' és \'tehen\' tábla (üres szöveggel is) nem dob, és nem az ismeretlen-korong ágra esik', (() => {
    try {
      const a = recordFills(() => G.drawSign(300, 300, 'vad', '')), b = recordFills(() => G.drawSign(300, 300, 'tehen', '')), v = recordFills(() => G.drawSign(300, 300, 'vege', ''));
      return a.size > 0 && b.size > 0 && a.has('#ffffff') && b.has('#ffffff') && a.has('#111111') && b.has('#111111') && !v.has('#111111');
    } catch (e) { console.error(e); return false; }
  })());
  check('drawLight: a három állapot (zold/sarga/piros) nem dob; a piros állapot a piros lámpaszínt, a zöld a zöldet rajzolja, és különböznek', (() => {
    if (typeof G.drawLight !== 'function') return false;
    try {
      const f = {}; for (const st of ['zold', 'sarga', 'piros']) f[st] = recordFills(() => G.drawLight(200, 200, st));
      const LC = G.LIGHT_COLORS;
      return !!LC && f.piros.has(LC.piros) && !f.piros.has(LC.zold) && f.zold.has(LC.zold) && !f.zold.has(LC.piros) && f.sarga.has(LC.sarga)
        && f.piros.has(LC.zoldDim) && f.zold.has(LC.pirosDim) && LC.piros !== LC.zold;
    } catch (e) { console.error(e); return false; }
  })());
  check('buildDrawList: egy lámpánál két \'lampa\' elem a pózna helyén, a tengelye szerinti állapottal (ew zöld ↔ ns piros, majd fordítva), rendezett lista', (() => {
    if (!LT) return false;
    const poles = LT.poles; let ok = true;
    standAt(LT.x, LT.y);
    for (const [k, ew, ns] of [[5, 'zold', 'piros'], [15, 'piros', 'zold'], [11, 'sarga', 'sarga']]) {
      G.setWorldClock(() => atPhase(LT, k));
      const list = G.buildDrawList(), ls = list.filter(e => e.type === 'lampa' && poles.some(p => p.x === e.wx && p.y === e.wy));
      const st = { ew, ns };
      ok = ok && ls.length === 2 && poles.every(p => { const e = ls.find(x => x.wx === p.x && x.wy === p.y); return e && e.axis === p.axis && e.state === st[p.axis]; }) && sortedByKey(list)
        && ls.every(e => e.key === G.depthKey(e.wx, e.wy));
    }
    try { G.drawCity(); } catch (e) { console.error(e); ok = false; }
    G.setWorldClock(() => Date.now() / 1000); G.player.x = SP.x; G.player.y = SP.y;
    return ok;
  })());
  check('drawCity: a rajzlista minden lámpa-állapotának színe tényleg kirajzolódik (a lámpánál piros ↔ zöld, majd sárga), idővel változik', (() => {
    if (!LT || !G.LIGHT_COLORS) return false;
    const LC = G.LIGHT_COLORS; standAt(LT.x, LT.y); let ok = true;
    for (const k of [5, 15, 11]) {
      G.setWorldClock(() => atPhase(LT, k));
      const states = new Set(G.buildDrawList().filter(e => e.type === 'lampa').map(e => e.state)), fills = recordFills(() => G.drawCity());
      ok = ok && states.size > 0 && [...states].every(st => fills.has(LC[st]));
      const mine = G.buildDrawList().filter(e => LT.poles.some(p => p.x === e.wx && p.y === e.wy && e.type === 'lampa')).map(e => e.state).join();
      ok = ok && mine === (k === 5 ? 'zold,piros' : k === 15 ? 'piros,zold' : 'sarga,sarga');
    }
    G.setWorldClock(() => Date.now() / 1000); G.player.x = SP.x; G.player.y = SP.y;
    return ok;
  })());
  check('a lámpa nem akadály: az oszlop helye szabad (blockedAt hamis), és a lineClear igaz marad az úton / az oszlopon át', (() => {
    if (!LT) return false;
    return LT.poles.every(p => G.blockedAt(p.x, p.y, 12) === false && G.lineClear(p.x - 30, p.y, p.x + 30, p.y, 12))
      && G.lineClear(LT.x - 60, LT.y, LT.x + 60, LT.y, 12);
  })());
}

// --- Forgalom a játékban (traffic.js integráció, Task 5) ---
{
  const hasT = !!G.traffic && typeof G.updateTraffic === 'function' && typeof G.checkTrafficHits === 'function' && typeof G.resetTraffic === 'function';
  check('a traffic.js betöltődik (global.Traffic), a game.js létrehozza a szimulációt (G.traffic)', !!global.Traffic && hasT);
  // két elforgatott téglalap (120×60) metszi-e egymást (SAT, a teszt saját számolása)
  const BODY = { auto: { hl: 60, hw: 30 }, lo: { hl: 80, hw: 20 } };
  function overlap(a, b) {
    const A = BODY[a.kind] || BODY.auto, B = BODY[b.kind] || BODY.auto, aa = a.a, ba = b.a;
    const ax = [[Math.cos(aa), Math.sin(aa)], [-Math.sin(aa), Math.cos(aa)]], bx = [[Math.cos(ba), Math.sin(ba)], [-Math.sin(ba), Math.cos(ba)]];
    const dx = b.x - a.x, dy = b.y - a.y;
    for (const n of [...ax, ...bx]) {
      const ra = A.hl * Math.abs(ax[0][0] * n[0] + ax[0][1] * n[1]) + A.hw * Math.abs(ax[1][0] * n[0] + ax[1][1] * n[1]);
      const rb = B.hl * Math.abs(bx[0][0] * n[0] + bx[0][1] * n[1]) + B.hw * Math.abs(bx[1][0] * n[0] + bx[1][1] * n[1]);
      if (Math.abs(dx * n[0] + dy * n[1]) >= ra + rb - 1e-6) return false;
    }
    return true;
  }
  const screenR = () => Math.sqrt(((G.W / (2 * G.ISO_X)) ** 2 + (G.H / (2 * G.ISO_Y)) ** 2) / 2);   // a képernyő sarkának világ-távolsága
  let tc = 1000;
  const tick = (dt) => { tc += dt; G.updateTraffic(dt); };
  check('forgalom: néhány lépés után a kezdőpont körül \'car\' elemek a rajzlistában (érvényes modell, névtábla nélkül), rendezett lista; nem a képernyőn belül tűnnek fel / el', (() => {
    if (!hasT) return false;
    G.setWorldClock(() => tc); G.resetTraffic();
    G.player.inHouse = null; G.player.riding = null; G.player.x = SP.x; G.player.y = SP.y;
    const sr = screenR(); let seen = new Map(), popIn = 0, popOut = 0, ghosts = 0, maxN = 0;
    for (let i = 0; i < 1200; i++) {   // 60 mp
      tick(0.05);
      const now = new Map(G.traffic.cars.map(c => [c.id, c]));
      for (const [id, c] of now) if (!seen.has(id) && Math.hypot(c.x - SP.x, c.y - SP.y) < sr) popIn++;
      for (const [id, c] of seen) if (!now.has(id) && Math.hypot(c.x - SP.x, c.y - SP.y) < sr) { if (G.trafficGhosts.some(g => g.id === id)) ghosts++; else popOut++; }
      seen = new Map([...now].map(([id, c]) => [id, { x: c.x, y: c.y }]));
      maxN = Math.max(maxN, now.size);
    }
    const list = G.buildDrawList(), tr = list.filter(e => e.type === 'car' && e.traffic);
    let ok = true; try { G.drawCity(); } catch (e) { console.error(e); ok = false; }
    console.log(`  (forgalom: max ${maxN} autó, a rajzlistában ${tr.length}, elhalványuló ${ghosts})`);
    return ok && tr.length > 0 && tr.every(e => World.CAR_MODELS.includes(e.model) && typeof e.color === 'string' && !e.name && Number.isFinite(e.key))
      && sortedByKey(list) && popIn === 0 && popOut === 0;
  })());
  // egy hosszú utca a kezdőpont közelében, rá egy álló forgalmi autó
  const road = World.roadsNear(SP.x, SP.y, 800).filter(r => r.kind === 'utca' || r.kind === 'ut').map(r => {
    let L = 0; for (let i = 1; i < r.pts.length; i++) L += Math.hypot(r.pts[i].x - r.pts[i - 1].x, r.pts[i].y - r.pts[i - 1].y); return { r, L };
  }).sort((a, b) => b.L - a.L)[0];
  check('ütközés: a játékos autója egy forgalmi autóba hajtva 0,4×-re lassul, camShake > 0, szétlökődnek (a következő képkockán sincs átfedés), az autó megáll (bump); a cooldown alatt nincs újabb lassítás', (() => {
    if (!hasT || !road) return false;
    G.resetTraffic(); G.setWorldClock(() => tc);
    const c = G.traffic.spawn(road.r, road.L / 2, 1, { speed: 0 }); if (!c) return false;
    G.player.inHouse = null; G.player.riding = null; tick(0.016);   // egy lépés (a szimuláció órája a mostani időn)
    const v = { id: 'teszt_tr', kind: 'auto', x: c.x - Math.cos(c.a) * 100, y: c.y - Math.sin(c.a) * 100, a: c.a, angle: c.a, speed: 300, color: '#f4a6c8', model: 'kupe' };
    G.player.inHouse = null; G.player.riding = v; G.player.x = v.x; G.player.y = v.y;
    const pre = overlap(v, c);
    G.checkAnimalHits(1);                                  // a korábbi rázkódás lecsengése
    G.checkTrafficHits(0.016);
    const s1 = v.speed, sh = G.camShake, apart1 = !overlap(v, c), synced = G.player.x === v.x && G.player.y === v.y;
    G.updateVehiclePhysics(v, { fwd: 1, turn: 0 }, 0.016); G.player.x = v.x; G.player.y = v.y;   // tovább nyomja
    tick(0.016); G.checkTrafficHits(0.016);
    const apart2 = !overlap(v, c), s2 = v.speed, stopped = c.speed === 0;
    G.player.riding = null; G.player.x = SP.x; G.player.y = SP.y;
    return pre && Math.abs(s1 - 120) < 1e-9 && sh > 0 && apart1 && synced && apart2 && s2 > s1 * 0.9 && stopped;
  })());
  check('ütközés: a gyalogos játékos kitolódik a forgalmi autó testéből (tömör), sebzés / rázkódás nélkül', (() => {
    if (!hasT || !road) return false;
    G.resetTraffic(); G.checkAnimalHits(1);
    const c = G.traffic.spawn(road.r, road.L / 2, 1, { speed: 0 }); if (!c) return false;
    G.player.inHouse = null; G.player.riding = null; G.player.x = c.x + Math.cos(c.a) * 20; G.player.y = c.y + Math.sin(c.a) * 20 + 5;
    G.checkTrafficHits(0.016);
    const out = G.vehicleReach({ kind: 'auto', x: c.x, y: c.y, a: c.a }, G.player.x, G.player.y) >= 9.5;
    G.player.x = SP.x; G.player.y = SP.y;
    return out && G.camShake === 0;
  })());
  // a test behatolási mélysége (SAT; 0, ha nem metszik egymást)
  function depth(a, b) {
    const A = BODY[a.kind] || BODY.auto, B = BODY[b.kind] || BODY.auto, aa = a.a != null ? a.a : a.angle, ba = b.a != null ? b.a : b.angle;
    const ax = [[Math.cos(aa), Math.sin(aa)], [-Math.sin(aa), Math.cos(aa)]], bx = [[Math.cos(ba), Math.sin(ba)], [-Math.sin(ba), Math.cos(ba)]];
    const dx = b.x - a.x, dy = b.y - a.y; let m = Infinity;
    for (const n of [...ax, ...bx]) {
      const ra = A.hl * Math.abs(ax[0][0] * n[0] + ax[0][1] * n[1]) + A.hw * Math.abs(ax[1][0] * n[0] + ax[1][1] * n[1]);
      const rb = B.hl * Math.abs(bx[0][0] * n[0] + bx[0][1] * n[1]) + B.hw * Math.abs(bx[1][0] * n[0] + bx[1][1] * n[1]);
      const o = ra + rb - Math.abs(dx * n[0] + dy * n[1]); if (o <= 0) return 0; m = Math.min(m, o);
    }
    return m;
  }
  const frame = (dt) => { const v = G.player.riding; if (v) { G.updateVehiclePhysics(v, { fwd: 0, turn: 0 }, dt); G.player.x = v.x; G.player.y = v.y; } tick(dt); G.checkTrafficHits(dt); };
  const inHouse = (p) => World.housesIn(p.x, p.y, 300).some(h => Math.abs(p.x - h.x) < h.w / 2 && Math.abs(p.y - h.y) < h.h / 2);
  const street = World.roadsNear(SP.x, SP.y, 800).filter(r => r.kind === 'utca').map(r => {
    let L = 0; for (let i = 1; i < r.pts.length; i++) L += Math.hypot(r.pts[i].x - r.pts[i - 1].x, r.pts[i].y - r.pts[i - 1].y); return { r, L };
  }).sort((a, b) => b.L - a.L)[0];
  for (const lat of [55, 70, 85]) {
    check(`forgalom: a játékos sávra keresztben álló autóját (sávtól ${lat} px) a forgalmi autó nem tolja el és nem megy át rajta (20 s)`, (() => {
      if (!hasT || !street) return false;
      G.resetTraffic(); G.setWorldClock(() => tc); G.checkAnimalHits(1);
      G.player.inHouse = null; G.player.riding = null;
      const c = G.traffic.spawn(street.r, street.L / 2 - 400, 1, { speed: 150 }); if (!c) return false;
      const fx = Math.cos(c.a), fy = Math.sin(c.a), px = c.x + fx * 400 - fy * lat, py = c.y + fy * 400 + fx * lat;
      const v = { id: 'teszt_kereszt', kind: 'auto', x: px, y: py, a: c.a + Math.PI / 2, angle: c.a + Math.PI / 2, speed: 0, color: '#f4a6c8', model: 'kupe' };
      G.player.riding = v; G.player.x = px; G.player.y = py;
      let maxD = 0;
      for (let i = 0; i < 1200; i++) { frame(1 / 60); const q = G.traffic.cars.find(q => q.id === c.id); if (q) maxD = Math.max(maxD, depth(v, q)); }
      const moved = Math.hypot(v.x - px, v.y - py), q = G.traffic.cars.find(q => q.id === c.id);
      console.log(`  (keresztben ${lat}: a játékos autója ${moved.toFixed(1)} px-t mozdult, legnagyobb mélység ${maxD.toFixed(1)}; a forgalmi autó ${q ? 'x ' + Math.round(q.x) + ' ' + q.road : 'eltűnt'}, út ${street.r.id})`);
      G.player.riding = null; G.player.x = SP.x; G.player.y = SP.y;
      return moved < 40 && maxD <= 3 && !inHouse(v);
    })());
  }
  check('forgalom: lassú érintkezésnél a forgalmi autó enged (megáll, ő tolódik), a játékos autója legfeljebb néhány px-t mozdul', (() => {
    if (!hasT || !road) return false;
    G.resetTraffic(); G.player.inHouse = null; G.player.riding = null; G.checkAnimalHits(1);
    const c = G.traffic.spawn(road.r, road.L / 2, 1, { speed: 100 }); if (!c) return false;
    const v = { id: 'teszt_lassu', kind: 'auto', x: c.x + Math.cos(c.a) * 110, y: c.y + Math.sin(c.a) * 110, a: c.a, angle: c.a, speed: 0, color: '#f4a6c8', model: 'kupe' };
    G.player.riding = v; G.player.x = v.x; G.player.y = v.y;
    const x0 = v.x, y0 = v.y, cx0 = c.x, cy0 = c.y;
    G.checkTrafficHits(0.016);
    const moved = Math.hypot(v.x - x0, v.y - y0), pushed = Math.hypot(c.x - cx0, c.y - cy0);
    G.player.riding = null; G.player.x = SP.x; G.player.y = SP.y;
    return moved <= 3 && c.stopped === true && pushed > 0 && G.camShake === 0;
  })());
  // valódi járműhely egy országúton (a kezdőpont környékén)
  let slot = null, sroad = null;
  for (let k = 0; k < 40 && !slot; k++) for (const v of World.vehicleSlotsIn(SP.x + k * 3000, SP.y + 1500, 1500)) {
    if (v.kind !== 'auto') continue; const rd = World.roadDist(v.x, v.y); if (rd.road && rd.road.kind === 'ut') { slot = v; sroad = rd.road; break; }
  }
  // az út menti ívhossz és az irány, amelyben a pont a jobb oldalon van
  const along = (r, x, y) => {
    let cum = 0, best = Infinity, bs = 0, side = 1;
    for (let i = 1; i < r.pts.length; i++) {
      const p = r.pts[i - 1], q = r.pts[i], vx = q.x - p.x, vy = q.y - p.y, l = Math.hypot(vx, vy);
      const u = Math.max(0, Math.min(1, ((x - p.x) * vx + (y - p.y) * vy) / (l * l))), d = Math.hypot(x - p.x - vx * u, y - p.y - vy * u);
      if (d < best) { best = d; bs = cum + l * u; side = ((x - p.x) * -vy + (y - p.y) * vx) > 0 ? 1 : -1; }
      cum += l;
    }
    return { s: bs, side };
  };
  check('forgalom: a parkoló (járműhelyen álló) autó akadály – a forgalmi autó kikerüli vagy megáll mögötte, nem fut bele', (() => {
    if (!hasT || !slot) return false;
    const slots = World.vehicleSlotsIn(slot.x, slot.y, 1500), { s: bs, side } = along(sroad, slot.x, slot.y);
    let worst = 0, okStart = false;
    for (const back of [500, 420, 600, 350, 700]) {
      G.resetTraffic(); G.player.inHouse = null; G.player.riding = null; G.player.x = slot.x; G.player.y = slot.y + 900;
      const c = G.traffic.spawn(sroad, side > 0 ? bs - back : bs + back, side, { speed: 0 }); if (!c) return false;
      if (!slots.every(o => Math.hypot(o.x - c.x, o.y - c.y) > 200)) continue;
      okStart = true;
      for (let i = 0; i < 900; i++) { frame(1 / 60); const q = G.traffic.cars.find(q => q.id === c.id); if (q) for (const o of slots) worst = Math.max(worst, depth(q, o)); }
      break;
    }
    console.log(`  (parkoló autó: legnagyobb mélység ${worst.toFixed(1)})`);
    G.player.x = SP.x; G.player.y = SP.y;
    return okStart && worst <= 3;
  })());
  check('forgalom: a mozgatott (letett) jármű is akadály – keresztben az úton: a forgalmi autó megáll előtte', (() => {
    if (!hasT || !street) return false;
    G.resetTraffic(); G.player.inHouse = null; G.player.riding = null;
    const c = G.traffic.spawn(street.r, street.L / 2 - 400, 1, { speed: 150 }); if (!c) return false;
    const fx = Math.cos(c.a), fy = Math.sin(c.a), m = { x: c.x + fx * 350 - fy * 20, y: c.y + fy * 350 + fx * 20, angle: c.a + Math.PI / 2, kind: 'auto', color: '#f4a6c8', model: 'bogar' };
    G.setVehicleMoved('teszt_mozgatott', m);
    G.player.x = m.x - fy * 600; G.player.y = m.y + fx * 600;   // a játékos (gyalog) oldalt, az úton kívül
    let worst = 0;
    for (let i = 0; i < 300; i++) { frame(1 / 60); const q = G.traffic.cars.find(q => q.id === c.id); if (q) worst = Math.max(worst, depth(q, { x: m.x, y: m.y, a: m.angle, kind: 'auto' })); }
    G.movedVehicles.delete('teszt_mozgatott'); G.player.x = SP.x; G.player.y = SP.y;
    return worst <= 3;
  })());
  check('házban nincs forgalom-lépés (az autók helye és száma nem változik)', (() => {
    if (!hasT || !road) return false;
    G.resetTraffic();
    const c = G.traffic.spawn(road.r, road.L / 2, 1, { speed: 100 }); if (!c) return false;
    const x0 = c.x, y0 = c.y, n0 = G.traffic.cars.length;
    G.player.inHouse = { back: { x: SP.x, y: SP.y } }; G.player.riding = null;
    for (let i = 0; i < 20; i++) tick(0.05);
    const same = c.x === x0 && c.y === y0 && G.traffic.cars.length === n0;
    G.player.inHouse = null;
    return same;
  })());
  check('a forgalmi autók nem akadályok az útkeresőnek (collectObstacles / blockedAt)', (() => {
    if (!hasT || !road) return false;
    const c = G.traffic.cars[0]; if (!c) return false;
    const o = G.collectObstacles(c.x, c.y, 100);
    return Object.keys(o).every(k => ['houses', 'trees', 'circles', 'rects'].includes(k)) && G.blockedAt(c.x, c.y, 12) === false;
  })());
  check('teljesítmény: a forgalom lépése (updateTraffic + checkTrafficHits) 1280×720-ban és 3840×2160-ban is átlag ≤ 2 ms / képkocka', (() => {
    if (!hasT) return false;
    const run = () => {
      G.resetTraffic(); G.player.inHouse = null; G.player.riding = null; G.player.x = SP.x; G.player.y = SP.y;
      for (let i = 0; i < 300; i++) tick(0.05);              // feltöltés
      const t0 = process.hrtime.bigint();
      for (let i = 0; i < 120; i++) { G.player.x = SP.x + i * 4; tick(1 / 60); G.checkTrafficHits(1 / 60); }
      return Number(process.hrtime.bigint() - t0) / 1e6 / 120;
    };
    const a = run();
    window.innerWidth = 3840; window.innerHeight = 2160; G.resize();
    const b = run();
    window.innerWidth = 1280; window.innerHeight = 720; G.resize();
    console.log(`  (forgalom: ${a.toFixed(3)} ms, 4K ${b.toFixed(3)} ms / képkocka)`);
    return a <= 2 && b <= 2;
  })());
  // a lenti teljesítmény-tesztek aktív forgalommal futnak: feltöltjük a kezdőpont körül
  if (hasT) { G.resetTraffic(); G.player.x = SP.x; G.player.y = SP.y; for (let i = 0; i < 400; i++) tick(0.05); console.log(`  (a perf-tesztek alatt ${G.traffic.cars.length} forgalmi autó)`); }
  G.setWorldClock(() => Date.now() / 1000);
}

// --- Keréknyom a mezőn (ADR-0021): a játékos autójának útról letért szakaszai ---
{
  const hasTr = ['updateTracks', 'drawTracks', 'resetTracks'].every(k => typeof G[k] === 'function') && !!G.tracks;
  check('a keréknyom-egység létezik (updateTracks / drawTracks / resetTracks / tracks) és az állandók a tervezettek', hasTr && G.TRACK_STEP === 14 && G.TRACK_HALF === 18 && G.TRACK_MAX === 600 && G.TRACK_FADE === 6);
  if (!hasTr) { check('a keréknyom többi tesztje kihagyva (nincs API)', false); } else {
    const pairsN = () => G.trackCount();
    const strokesN = () => G.tracks.strokes.length;
    const car = (x, y, speed = 300, kind = 'auto') => ({ id: 'nyomteszt', kind, x, y, a: 0, angle: 0, speed });
    // az autó (x,y)-ra áll, és a nyomkövető egy lépést kap; a játékos a járművön ül
    const put = (v, x, y, dt = 0.016) => { v.x = x; v.y = y; G.player.x = x; G.player.y = y; G.updateTracks(dt); };
    const reset = () => { G.resetTracks(); G.player.inHouse = null; G.player.riding = null; G.player.x = SP.x; G.player.y = SP.y; };
    // egy 500 px hosszú, teljesen szabad (nem út, nem akadály) szakasz +x irányba
    const CLEAR = (() => {
      for (let d = 400; d <= 4000; d += 200) for (let i = -d; i <= d; i += 200) for (const j of [-d, d, i, -i]) {
        const x = SP.x + i, y = SP.y + j; let ok = true;
        for (let s = 0; s <= 500 && ok; s += 10) if (G.onRoad(x + s, y)) ok = false;
        if (ok && G.lineClear(x - 60, y, x + 560, y, G.CLEAR_VEH) && !G.blockedAt(x, y, G.CLEAR_VEH)) return { x, y };
      }
      return null;
    })();
    check('van szabad, út nélküli szakasz a kezdőpont környékén (a keréknyom-tesztek alapja)', !!CLEAR);
    // a kezdőpont főutcáján egy út-középvonal szakasz
    const ROAD = World.roadsNear(SP.x, SP.y, 600).filter(r => r.pts.length >= 2).sort((a, b) => b.pts.length - a.pts.length)[0];
    const drive = (v, x0, y0, dx, dy, len, stepPx = 5) => {            // egyenesen halad len px-t stepPx-es lépésekkel (dt a sebességhez igazítva)
      const n = Math.round(len / stepPx);
      for (let i = 0; i <= n; i++) put(v, x0 + dx * i * stepPx, y0 + dy * i * stepPx, stepPx / Math.max(1, Math.abs(v.speed)));
    };
    check('úton haladva nincs keréknyom', (() => {
      if (!ROAD) return false;
      reset(); const v = car(0, 0); G.player.riding = v;
      for (let k = 0; k + 1 < ROAD.pts.length; k++) {
        const a = ROAD.pts[k], b = ROAD.pts[k + 1], L = Math.hypot(b.x - a.x, b.y - a.y), dx = (b.x - a.x) / L, dy = (b.y - a.y) / L;
        if (!G.onRoad(a.x, a.y)) continue;
        drive(v, a.x, a.y, dx, dy, L);
      }
      const n = pairsN(); reset(); return n === 0;
    })());
    check('letérve az útról két kerékpont-sor keletkezik ~14 px-enként, a tengely két oldalán ±18 px-re, a nyom a jármű mögött/alatt', (() => {
      if (!CLEAR) return false;
      reset(); const v = car(CLEAR.x, CLEAR.y); G.player.riding = v;
      drive(v, CLEAR.x, CLEAR.y, 1, 0, 300);
      const pts = G.tracks.strokes.flatMap(s => s.pts), n = pts.length;
      const spacing = pts.every((p, i) => i === 0 || Math.abs(Math.hypot(p.lx - pts[i - 1].lx, p.ly - pts[i - 1].ly) - 14) < 0.5);
      const sides = pts.every(p => Math.abs(p.ly - (CLEAR.y - 18)) < 1e-6 && Math.abs(p.ry - (CLEAR.y + 18)) < 1e-6 && Math.abs(p.lx - p.rx) < 1e-6) || pts.every(p => Math.abs(p.ly - (CLEAR.y + 18)) < 1e-6 && Math.abs(p.ry - (CLEAR.y - 18)) < 1e-6 && Math.abs(p.lx - p.rx) < 1e-6);
      const one = strokesN() === 1, alpha1 = G.tracks.strokes.every(s => G.trackAlpha(s) === 1);
      reset(); return n >= 21 && n <= 23 && spacing && sides && one && alpha1;
    })());
    check('álló autó (sebesség 0 / küszöb alatt) nem hagy nyomot, és a nyom nem nő a helyben állástól', (() => {
      if (!CLEAR) return false;
      reset(); const v = car(CLEAR.x, CLEAR.y, 0); G.player.riding = v;
      for (let i = 0; i < 100; i++) put(v, CLEAR.x + (i % 2) * 0.1, CLEAR.y, 0.016);
      const a = pairsN(); v.speed = 5; for (let i = 0; i < 100; i++) put(v, CLEAR.x + i * 3, CLEAR.y, 0.016);
      const b = pairsN(); reset(); return a === 0 && b === 0;
    })());
    check('gyalogosan nincs nyom; lovon patkónyom marad: váltott lábbal, a tengelyhez közel, és 6 mp alatt tűnik el, mint az autóé', (() => {
      if (!CLEAR) return false;
      reset(); G.player.riding = null; drive({ speed: 300 }, CLEAR.x, CLEAR.y, 1, 0, 300);
      const foot = pairsN();
      reset(); const h = car(CLEAR.x, CLEAR.y, 300, 'lo'); G.player.riding = h; drive(h, CLEAR.x, CLEAR.y, 1, 0, 300);
      const st = G.tracks.strokes[0], n = pairsN(), ok = !!st && st.hoof === true && st.pts.every((p, i) => p.s === i % 2 && Math.abs(Math.hypot(p.lx - p.rx, p.ly - p.ry) - 14) < 1e-6);
      G.drawTracks(); G.player.riding = null; G.updateTracks(0.016); G.updateTracks(3); const mid = Math.abs(G.trackAlpha(st) - 0.5) < 1e-6; G.updateTracks(3.1); const gone = pairsN() === 0;
      reset(); return foot === 0 && n > 10 && ok && mid && gone;
    })());
    check('lóról autóra váltva új, keréknyom-szakasz indul', (() => {
      if (!CLEAR) return false;
      reset(); const h = car(CLEAR.x, CLEAR.y, 300, 'lo'); G.player.riding = h; drive(h, CLEAR.x, CLEAR.y, 1, 0, 60);
      const v = car(h.x, h.y); G.player.riding = v; drive(v, h.x, h.y, 1, 0, 60);
      const S = G.tracks.strokes, ok = S.length === 2 && S[0].hoof === true && S[1].hoof === false; reset(); return ok;
    })());
    check('házban ülve (inHouse) nincs keréknyom', (() => {
      if (!CLEAR) return false;
      reset(); const v = car(CLEAR.x, CLEAR.y); G.player.riding = v; G.player.inHouse = { back: { x: SP.x, y: SP.y } };
      drive(v, CLEAR.x, CLEAR.y, 1, 0, 300); const n = pairsN(); reset(); return n === 0;
    })());
    check('tavon és hegyen nincs keréknyom (a körön belül, ahol nincs út)', (() => {
      reset(); let ok = true, tested = 0;
      for (const cl of [LAKE, PEAKS]) {
        const c = cl[0], w = c.r * 0.4;
        if (G.onRoad(c.x - w, c.y) || G.onRoad(c.x + w, c.y)) continue;
        tested++;
        const v = car(c.x - w, c.y); G.player.riding = v; drive(v, c.x - w, c.y, 1, 0, 2 * w);
        if (pairsN() !== 0) ok = false; reset();
      }
      return ok && tested >= 1;
    })());
    check('visszatérve az útra az alfa ~6 mp alatt lineárisan 0-ra csökken, utána a pontok törlődnek', (() => {
      if (!CLEAR) return false;
      reset(); const v = car(CLEAR.x, CLEAR.y); G.player.riding = v; drive(v, CLEAR.x, CLEAR.y, 1, 0, 300);
      const n0 = pairsN(), s = G.tracks.strokes[0];
      put(v, SP.x, SP.y, 0.016);                              // az útra tér (a főutca)
      const a0 = G.trackAlpha(s), kept = pairsN() === n0;
      v.speed = 0; for (let i = 0; i < 94; i++) G.updateTracks(1 / 60);   // ~1,57 s
      const a1 = G.trackAlpha(s);
      for (let i = 0; i < 120; i++) G.updateTracks(1 / 60);               // ~3,57 s
      const a2 = G.trackAlpha(s);
      for (let i = 0; i < 120; i++) G.updateTracks(1 / 60);               // ~5,57 s
      const a3 = G.trackAlpha(s), still = pairsN() === n0;
      for (let i = 0; i < 40; i++) G.updateTracks(1 / 60);                // > 6 s
      const gone = pairsN() === 0 && strokesN() === 0; reset();
      return a0 === 1 && kept && Math.abs(a1 - (1 - 1.57 / 6)) < 0.03 && Math.abs(a2 - (1 - 3.57 / 6)) < 0.03 && a2 < a1 && a3 > 0 && a3 < 0.1 && still && gone;
    })());
    check('kiszállva (riding = null) is halványul a nyom, majd törlődik', (() => {
      if (!CLEAR) return false;
      reset(); const v = car(CLEAR.x, CLEAR.y); G.player.riding = v; drive(v, CLEAR.x, CLEAR.y, 1, 0, 200);
      G.player.riding = null; G.updateTracks(0.016); G.updateTracks(3); const mid = G.tracks.strokes.length === 1 && Math.abs(G.trackAlpha(G.tracks.strokes[0]) - 0.5) < 1e-6;
      G.updateTracks(3.1); const gone = pairsN() === 0; reset(); return mid && gone;
    })());
    check('újra letérve új nyom indul a halványuló régi mellett', (() => {
      if (!CLEAR) return false;
      reset(); const v = car(CLEAR.x, CLEAR.y); G.player.riding = v; drive(v, CLEAR.x, CLEAR.y, 1, 0, 200);
      put(v, SP.x, SP.y, 0.016); v.speed = 300;
      for (let i = 0; i < 60; i++) G.updateTracks(1 / 60);     // 1 s halványodás
      drive(v, CLEAR.x, CLEAR.y + 0, 1, 0, 100);
      const ss = G.tracks.strokes, two = ss.length === 2, old = G.trackAlpha(ss[0]), fresh = ss[1] && G.trackAlpha(ss[1]);
      reset(); return two && old < 1 && old > 0.7 && fresh === 1;
    })());
    check('a nyom korlátos: hosszú menet után legfeljebb TRACK_MAX pont, a legrégebbi esik ki', (() => {
      if (!CLEAR) return false;
      reset(); const v = car(CLEAR.x, CLEAR.y); G.player.riding = v; let max = 0;
      for (let lap = 0; lap < 30; lap++) { drive(v, CLEAR.x, CLEAR.y, 1, 0, 500, 7); max = Math.max(max, pairsN()); drive(v, CLEAR.x + 500, CLEAR.y, -1, 0, 500, 7); max = Math.max(max, pairsN()); }
      const n = pairsN(); reset(); return max <= 600 && n === 600;
    })());
    check('drawTracks: üresen nem rajzol; nyommal nem dob, a ctx-nek csak véges számot ad, és a nézeten kívüli nyomból nem rajzol', (() => {
      if (!CLEAR) return false;
      const calls = { n: 0, bad: 0 };
      const spy = (name) => { ctxStub[name] = (...a) => { calls.n++; if (a.some(q => typeof q === 'number' && !Number.isFinite(q))) calls.bad++; }; };
      reset(); G.player.x = CLEAR.x + 100; G.player.y = CLEAR.y;
      spy('moveTo'); spy('lineTo');
      let ok = true; try { G.drawTracks(); } catch (e) { console.error(e); ok = false; }
      const empty = calls.n;
      const v = car(CLEAR.x, CLEAR.y); G.player.riding = v; drive(v, CLEAR.x, CLEAR.y, 1, 0, 400); G.player.x = CLEAR.x + 200; G.player.y = CLEAR.y;
      calls.n = 0; try { G.drawTracks(); G.drawCity(); } catch (e) { console.error(e); ok = false; }
      const drawn = calls.n;
      G.player.x = CLEAR.x + 200000; G.player.y = CLEAR.y; calls.n = 0;
      G.player.riding = null; try { G.drawTracks(); } catch (e) { console.error(e); ok = false; }
      const far = calls.n;
      delete ctxStub.moveTo; delete ctxStub.lineTo; const bad = calls.bad; reset();
      return ok && empty === 0 && drawn > 20 && far === 0 && bad === 0;
    })());
    check('a főciklus (frame) is léptet: a letért, haladó autó nyomot hagy, és a drawCity megrajzolja', (() => {
      if (!CLEAR) return false;
      reset(); const v = car(CLEAR.x, CLEAR.y, 400); v.id = 'nyomfr'; G.player.riding = v; G.player.x = CLEAR.x; G.player.y = CLEAR.y; G.keys.ArrowUp = true;
      let ok = true; try { for (let i = 0; i < 40; i++) { now += 16; rafCb && rafCb(now); } } catch (e) { console.error(e); ok = false; }
      G.keys.ArrowUp = false; const n = pairsN(); reset(); G.player.x = SP.x; G.player.y = SP.y;
      return ok && n > 10;
    })());
    check('teljesítmény: a tele (600 pontpár) nyom rajza 3840×2160-ban átlag ≤ 4 ms', (() => {
      if (!CLEAR) return false;
      window.innerWidth = 3840; window.innerHeight = 2160; G.resize();
      reset(); const v = car(CLEAR.x, CLEAR.y); G.player.riding = v;
      for (let lap = 0; lap < 30; lap++) { drive(v, CLEAR.x, CLEAR.y, 1, 0, 500, 7); drive(v, CLEAR.x + 500, CLEAR.y, -1, 0, 500, 7); }
      G.player.x = CLEAR.x + 250; G.player.y = CLEAR.y; G.drawTracks();
      const t0 = process.hrtime.bigint(); for (let i = 0; i < 50; i++) G.drawTracks();
      const avg = Number(process.hrtime.bigint() - t0) / 1e6 / 50, n = pairsN();
      window.innerWidth = 1280; window.innerHeight = 720; G.resize(); reset();
      console.log(`  (keréknyom rajz 3840×2160: ${n} pontpár, átlag ${avg.toFixed(3)} ms)`);
      return n === 600 && avg <= 4;
    })());
    reset();
  }
}

// --- Csónak a tóban: beszállás a partról, vízi vezetés (a vízben marad), kiszállás a part közelében, rajz, hálózat ---
(() => {   // a sziget tavának csónakjával
  let BOAT = null;                                       // a kezdőponthoz legközelebbi csónak
  for (let r = 4000; r <= 40000 && !BOAT; r += 6000) {
    const bs = World.boatSlotsIn(SP.x, SP.y, r).slice().sort((a, b) => Math.hypot(a.x - SP.x, a.y - SP.y) - Math.hypot(b.x - SP.x, b.y - SP.y));
    if (bs.length) BOAT = bs[0];
  }
  const resetB = () => { G.navClear(); G.player.inHouse = null; G.player.riding = null; G.player.holding = ''; for (const k of ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']) G.keys[k] = false; };
  const boatCopy = (x, y, a) => ({ id: 'teszt_csonak', kind: 'csonak', x, y, a, angle: a, speed: 0, color: '#e07aa8' });
  check('van csónak a kezdőpont környékén (a csónak-tesztek alapja)', !!BOAT);
  if (BOAT) {
    check('a csónak megjelenik a vehiclesIn-ben (kind csonak), és van VEH_BODY.csonak / VEH.csonak (csúcssebesség az autóé ~⅓-a)', (() => {
      const v = G.vehiclesIn(BOAT.x, BOAT.y, 300).find(q => q.id === BOAT.id);
      const k = G.VEH.csonak, b = G.VEH_BODY && G.VEH_BODY.csonak;
      return !!v && v.kind === 'csonak' && !!k && !!b && k.max <= G.VEH.auto.max * 0.4 && k.max >= G.VEH.auto.max * 0.25 && b.hl < G.VEH_BODY.auto.hl;
    })());
    const SHORE = World.nearestShore(BOAT.x, BOAT.y, 220);
    check('a partról az E (onUse) beszállít a csónakba', (() => {
      if (!SHORE) return false;
      resetB(); G.player.x = SHORE.x; G.player.y = SHORE.y;
      const dry = !World.inWater(SHORE.x, SHORE.y);
      G.onUse();
      const r = G.player.riding, ok = dry && !!r && r.kind === 'csonak' && r.id === BOAT.id;
      resetB(); G.player.x = SP.x; G.player.y = SP.y;
      return ok;
    })());
    check('az autó / ló beszállása változatlan: a csónak nem „lopja el” a közeli autót', (() => {
      const car = G.vehiclesIn(SP.x, SP.y, 4000).find(q => q.kind === 'auto');
      if (!car) return false;
      resetB(); const c = Math.cos(car.a), sn = Math.sin(car.a); G.player.x = car.x - sn * 40; G.player.y = car.y + c * 40;
      G.toggleVehicle(); const ok = !!G.player.riding && G.player.riding.kind === 'auto';
      resetB(); G.player.x = SP.x; G.player.y = SP.y; return ok;
    })());
    // vezetés: dt-nként updateDriving a megadott nyilakkal; igaz, ha végig a vízben maradt
    const sail = (v, secs, dt, keysOn, onStep) => {
      resetB(); G.player.riding = v; G.player.x = v.x; G.player.y = v.y;
      for (const k of keysOn) G.keys[k] = true;
      let wet = true, maxV = 0, path = 0, px = v.x, py = v.y;
      for (let t = 0; t < secs; t += dt) {
        G.updateDriving(dt);
        if (!World.inWater(v.x, v.y) || !Number.isFinite(v.x) || !Number.isFinite(v.y)) wet = false;
        maxV = Math.max(maxV, Math.abs(v.speed)); path += Math.hypot(v.x - px, v.y - py); px = v.x; py = v.y;
        if (onStep) onStep(t);
      }
      resetB(); G.player.x = SP.x; G.player.y = SP.y;
      return { wet, maxV, path };
    };
    check('extrém sebességgel / nagy dt-vel hajtva a csónak 10 mp-ig sem hagyja el a vizet, és a csúcssebesség alatt marad', (() => {
      const runs = [
        [boatCopy(BOAT.x, BOAT.y, BOAT.a), 0.016, ['ArrowUp']],
        [boatCopy(BOAT.x, BOAT.y, BOAT.a + 1), 0.05, ['ArrowUp']],
        [boatCopy(BOAT.x, BOAT.y, BOAT.a + 2), 0.5, ['ArrowUp']],
        [boatCopy(BOAT.x, BOAT.y, BOAT.a + 3), 0.2, ['ArrowUp', 'ArrowRight']],
        [boatCopy(BOAT.x, BOAT.y, BOAT.a + 4), 0.3, ['ArrowDown', 'ArrowLeft']],
      ];
      let ok = true;
      for (const [v, dt, ks] of runs) { v.speed = 5000; const r = sail(v, 10, dt, ks); if (!r.wet || r.maxV > G.VEH.csonak.max + 1e-6) ok = false; }
      return ok;
    })());
    check('a part felé tartva a csónak a part mentén csúszik (nem ragad be), és közben a vízben marad', (() => {
      // a csónak tavának egy köre, amelynek a széle valódi part (kívül nincs víz); a szélétől 40 px-re, ferdén a part felé
      const lakes = World.circlesIn(BOAT.x, BOAT.y, 0).filter(c => c.kind === 'to');
      for (const c of lakes) for (let k = 0; k < 24; k++) {
        const ang = k * Math.PI / 12, nx = Math.cos(ang), ny = Math.sin(ang);
        if (World.inWater(c.x + nx * (c.r + 30), c.y + ny * (c.r + 30)) || !World.inWater(c.x + nx * (c.r - 40), c.y + ny * (c.r - 40), 30)) continue;
        if (World.inWater(c.x + Math.cos(ang + 0.3) * (c.r + 30), c.y + Math.sin(ang + 0.3) * (c.r + 30))) continue;
        const v = boatCopy(c.x + nx * (c.r - 40), c.y + ny * (c.r - 40), ang + 0.7), sx = v.x, sy = v.y;
        const r = sail(v, 3, 0.05, ['ArrowUp']);
        return r.wet && Math.hypot(v.x - sx, v.y - sy) > 70;   // a parthoz ~1 mp alatt ér (≈ 20 px), utána csúszik
      }
      return false;
    })());
    check('kiszállás a part közelében: a játékos szabad szárazföldi pontra kerül, a csónak a vízben marad (mentve)', (() => {
      resetB(); const v = boatCopy(BOAT.x, BOAT.y, BOAT.a); v.id = BOAT.id; G.player.riding = v; G.player.x = v.x; G.player.y = v.y;
      G.onUse();
      const out = !G.player.riding && !World.inWater(G.player.x, G.player.y) && !G.blockedAt(G.player.x, G.player.y, 10) && Math.hypot(G.player.x - v.x, G.player.y - v.y) < 260;
      const m = G.movedVehicles.get(BOAT.id), saved = !!m && m.kind === 'csonak' && World.inWater(m.x, m.y);
      G.movedVehicles.delete(BOAT.id); G.saveVehicles(); resetB(); G.player.x = SP.x; G.player.y = SP.y;
      return out && saved;
    })());
    // invariáns: ha a kiszállás sikerül, a játékos onnan, ahol landolt, mindig újra fel tud szállni (BOAT_ENTER a csónak TESTÉTŐL mérve)
    const coastSpots = (n) => {       // valódi partú (kívül nincs víz) tó-körök szélének pontjai: { c, ang, nx, ny }
      const out = [], lakes = World.circlesIn(BOAT.x, BOAT.y, 0).filter(c => c.kind === 'to' && c.r > 200);
      for (const c of lakes) for (let k = 0; k < 24 && out.length < n; k++) {
        const ang = k * Math.PI / 12, nx = Math.cos(ang), ny = Math.sin(ang);
        if (World.inWater(c.x + nx * (c.r + 30), c.y + ny * (c.r + 30)) || World.inWater(c.x + nx * (c.r + 150), c.y + ny * (c.r + 150))) continue;
        if (!World.inWater(c.x + nx * (c.r - 160), c.y + ny * (c.r - 160), 30)) continue;
        out.push({ c, ang, nx, ny });
      }
      return out;
    };
    const dismountProbe = (sp, depth, heading) => {      // a csónak a víz szélétől `depth` px-re, kiszállás próba; { out, reboard }
      const v = boatCopy(sp.c.x + sp.nx * (sp.c.r - depth), sp.c.y + sp.ny * (sp.c.r - depth), heading);
      const far = [];                                        // a tó világ-csónakjai félre (különben az lehet közelebb a partra szálláshoz)
      for (const b of World.boatSlotsIn(sp.c.x, sp.c.y, 3000)) { G.movedVehicles.set(b.id, { x: b.x + 1e6, y: b.y, angle: b.a, speed: 0, kind: 'csonak', color: b.color }); far.push(b.id); }
      resetB(); G.player.riding = v; G.player.x = v.x; G.player.y = v.y;
      G.onUse();
      const out = !G.player.riding;
      let reboard = false, dry = true;
      if (out) {
        dry = !World.inWater(G.player.x, G.player.y) && !G.blockedAt(G.player.x, G.player.y, 10);
        const px = G.player.x, py = G.player.y;
        resetB(); G.player.x = px; G.player.y = py; G.onUse();
        reboard = !!G.player.riding && G.player.riding.kind === 'csonak' && G.player.riding.id === v.id;
      }
      G.movedVehicles.delete(v.id); for (const id of far) G.movedVehicles.delete(id); G.saveVehicles(); resetB(); G.player.x = SP.x; G.player.y = SP.y;
      return { out, dry, reboard };
    };
    check('kiszállás oldalról ~130–140 px mélyről: vagy a csónakban marad, vagy olyan helyre száll, ahonnan újra fel lehet szállni', (() => {
      const spots = coastSpots(6); if (!spots.length) return false;
      for (const sp of spots) for (const depth of [130, 135, 140]) for (const side of [Math.PI / 2, -Math.PI / 2]) {
        const r = dismountProbe(sp, depth, sp.ang + side);
        if (r.out && !(r.dry && r.reboard)) return false;
      }
      return true;
    })());
    check('a kiszállás invariánsa: minden sikeres kiszállás után újra fel lehet szállni (mélység 100..150, több irány); sekélyen sikerül', (() => {
      const spots = coastSpots(10); if (!spots.length) return false;
      let outs = 0, bad = 0, shallowOut = 0, shallowN = 0;
      for (const sp of spots) for (let depth = 100; depth <= 150; depth += 10) for (const h of [0, Math.PI / 4, Math.PI / 2, Math.PI, 3 * Math.PI / 2, -Math.PI / 4]) {
        const r = dismountProbe(sp, depth, sp.ang + h);
        if (r.out) { outs++; if (!(r.dry && r.reboard)) bad++; }
        if (depth === 100) { shallowN++; if (r.out) shallowOut++; }
      }
      return bad === 0 && outs > 0 && shallowOut >= shallowN * 0.5;
    })());
    check('a tó közepén nincs kiszállás: a játékos a csónakban marad, és jelzést kap („Menj a partra…”)', (() => {
      let deep = null;
      for (let r = 4000; r <= 40000 && !deep; r += 6000) {
        for (const c of World.circlesIn(SP.x, SP.y, r)) if (c.kind === 'to' && c.r > 200 && World.inWater(c.x, c.y, 150) && !World.nearestShore(c.x, c.y, 170)) { deep = c; break; }
      }
      if (!deep) return false;
      resetB(); const v = boatCopy(deep.x, deep.y, 0); G.player.riding = v; G.player.x = v.x; G.player.y = v.y;
      G.onUse();
      const ok = G.player.riding === v && G.player.x === v.x && /partra/i.test((G.hudMsg && G.hudMsg.text) || '');
      resetB(); G.player.x = SP.x; G.player.y = SP.y;
      return ok;
    })());
    check('a mozgatott csónak mentése / visszatöltése: az új helyén jelenik meg, a formula-helyén nem', (() => {
      resetB(); const v = boatCopy(BOAT.x, BOAT.y, BOAT.a); v.id = BOAT.id;
      sail(v, 2, 0.05, ['ArrowUp', 'ArrowLeft']);
      G.setVehicleMoved(v.id, v); G.saveVehicles(); G.movedVehicles.clear(); G.loadVehicles();
      const list = G.vehiclesIn(BOAT.x, BOAT.y, 2000).filter(q => q.id === BOAT.id);
      const ok = list.length === 1 && Math.abs(list[0].x - v.x) < 1e-6 && Math.abs(list[0].y - v.y) < 1e-6 && list[0].kind === 'csonak' && Math.hypot(v.x - BOAT.x, v.y - BOAT.y) > 20;
      G.movedVehicles.delete(BOAT.id); G.saveVehicles(); resetB(); G.player.x = SP.x; G.player.y = SP.y;
      return ok;
    })());
    check('koppintás csónakban: a cél (és minden útpont) a vízre vágódik, szárazföldi koppintásnál is', (() => {
      if (!SHORE) return false;
      resetB(); const v = boatCopy(BOAT.x, BOAT.y, BOAT.a); G.player.riding = v; G.player.x = v.x; G.player.y = v.y;
      const land = { x: SHORE.x + (SHORE.x - BOAT.x) * 2, y: SHORE.y + (SHORE.y - BOAT.y) * 2 };
      const [sx, sy] = G.worldToScreen(land.x, land.y);
      G.handleTap(sx, sy);
      const g = G.nav.goal, ok = !!g && World.inWater(g.x, g.y) && G.nav.pts.length > 0 && G.nav.pts.every(p => World.inWater(p.x, p.y));
      resetB(); G.player.x = SP.x; G.player.y = SP.y;
      return ok;
    })());
    check('koppintás csónakban két közeli tónál: a cél a csónak SAJÁT tavába (az összefüggő tó-körök közé) vágódik, nem a közelebbi másik tóba', vegtelen(() => {
      const all = World.circlesIn(SP.x, SP.y, 60000).filter(c => c.kind === 'to' && c.r > 100);
      const clusterOf = (c0) => { const m = [c0], seen = new Set([c0]); for (let i = 0; i < m.length; i++) for (const b of all) if (!seen.has(b) && Math.hypot(m[i].x - b.x, m[i].y - b.y) < m[i].r + b.r) { seen.add(b); m.push(b); } return m; };
      const done = new Set(); let pair = null;
      for (const c0 of all) {
        if (done.has(c0)) continue; const A = clusterOf(c0); for (const c of A) done.add(c);
        for (const b of all) {
          if (A.includes(b)) continue;
          for (const a of A) {
            const g = Math.hypot(a.x - b.x, a.y - b.y) - a.r - b.r;
            if (g > 60 && g < 600 && (!pair || g < pair.g)) pair = { A, B: clusterOf(b), a, b, g };
          }
        }
      }
      if (!pair) return false;
      const { A, a, b, g } = pair, ux = (b.x - a.x) / Math.hypot(b.x - a.x, b.y - a.y), uy = (b.y - a.y) / Math.hypot(b.x - a.x, b.y - a.y);
      const inA = (x, y) => A.some(c => Math.hypot(x - c.x, y - c.y) < c.r);
      resetB(); const v = boatCopy(a.x + ux * (a.r - 50), a.y + uy * (a.r - 50), 0); G.player.riding = v; G.player.x = v.x; G.player.y = v.y;
      if (!World.inWater(v.x, v.y, 30) || !inA(v.x, v.y)) { resetB(); G.player.x = SP.x; G.player.y = SP.y; return false; }
      const tap = { x: a.x + ux * (a.r + 0.75 * g), y: a.y + uy * (a.r + 0.75 * g) };   // a parton, a másik tóhoz közelebb
      const [sx, sy] = G.worldToScreen(tap.x, tap.y);
      G.handleTap(sx, sy);
      const gl = G.nav.goal, ok = !!gl && World.inWater(gl.x, gl.y) && inA(gl.x, gl.y) && G.nav.pts.every(p => inA(p.x, p.y));
      resetB(); G.player.x = SP.x; G.player.y = SP.y;
      return ok;
    }));
    check('drawBoatSprite nem dob és nincs NaN; a rajzlistában a csónak „boat”, csónakban a saját is', (() => {
      if (typeof G.drawBoatSprite !== 'function') return false;
      const calls = { n: 0, bad: 0 }, names = ['moveTo', 'lineTo', 'ellipse', 'quadraticCurveTo', 'fillRect', 'arc'];
      for (const n of names) ctxStub[n] = (...a) => { calls.n++; if (a.some(q => typeof q === 'number' && !Number.isFinite(q))) calls.bad++; };
      let ok = true;
      try { G.drawBoatSprite(300, 200, 0.7, '#e07aa8', 'Szofi', { moving: true }); G.drawBoatSprite(300, 200, -2, undefined, '', {}); } catch (e) { console.error(e); ok = false; }
      resetB(); G.player.x = SHORE ? SHORE.x : BOAT.x; G.player.y = SHORE ? SHORE.y : BOAT.y;
      const parked = G.buildDrawList().some(e => e.type === 'boat' && Math.abs(e.wx - BOAT.x) < 1e-6);
      const v = boatCopy(BOAT.x, BOAT.y, BOAT.a); v.speed = 100; G.player.riding = v; G.player.x = v.x; G.player.y = v.y;
      const self = G.buildDrawList().some(e => e.type === 'boat' && e.self);
      try { G.drawCity(); } catch (e) { console.error(e); ok = false; }
      for (const n of names) delete ctxStub[n];
      resetB(); G.player.x = SP.x; G.player.y = SP.y;
      return ok && calls.n > 10 && calls.bad === 0 && parked && self;
    })());
    check('hálózat: csónakban a netState car:true, kind csonak, kisebb len/wid; a távoli csónakos „boat”-ként rajzolódik', (() => {
      resetB(); const v = boatCopy(BOAT.x, BOAT.y, BOAT.a); G.player.riding = v; G.player.x = v.x; G.player.y = v.y;
      const s = G.netState(); resetB();
      const netOk = s.car === true && s.kind === 'csonak' && s.model === '' && s.len > 0 && s.len < 120 && s.wid > 0 && s.wid < 60;
      G.player.x = BOAT.x + 500; G.player.y = BOAT.y;
      G.netReceive(JSON.stringify({ t: 'players', list: [{ id: 777, name: 'Evező', x: BOAT.x + 520, y: BOAT.y, a: 1, car: true, kind: 'csonak', shirt: '#ff66aa' }] }));
      const L = G.buildDrawList();
      const drawn = L.some(e => e.type === 'boat' && e.wx === BOAT.x + 520) && L.some(e => e.type === 'person' && e.rider && e.wx === BOAT.x + 520);
      let ok = true; try { G.drawCity(); } catch (e) { console.error(e); ok = false; }
      G.netReceive(JSON.stringify({ t: 'players', list: [] })); G.player.x = SP.x; G.player.y = SP.y;
      return netOk && drawn && ok;
    })());
  }
})();

check('teljesítmény: 30 egymást követő buildDrawList + drawGround + drawRoads mozgó játékossal átlag ≤ 6 ms és nem lassabb a baseline-nál (3,88 ms), a régió-cache ≤ 96', (() => {
  G.player.inHouse = null; G.player.riding = null; G.player.x = SP.x; G.player.y = SP.y;
  G.buildDrawList(); G.drawGround(); G.drawRoads();                     // bemelegítés
  const t0 = process.hrtime.bigint();
  for (let i = 0; i < 30; i++) { G.player.x = SP.x + i * 20; G.player.y = SP.y + i * 5; G.buildDrawList(); G.drawGround(); G.drawRoads(); }
  const avg = Number(process.hrtime.bigint() - t0) / 1e6 / 30;
  G.player.x = SP.x; G.player.y = SP.y;
  console.log(`  (átlag ${avg.toFixed(2)} ms/képkocka, cache ${World.cacheSize()})`);
  return avg <= 6 && avg <= 3.88 && World.cacheSize() <= World.C.REGION_CACHE;
})());

check('teljesítmény: nagyon nagy nézetben (3840×2160) is átlag ≤ 10 ms a 30 mozgó képkockán (a lekérdezési sugár korlátos, a LRU nem verdes)', (() => {
  window.innerWidth = 3840; window.innerHeight = 2160; G.resize();
  G.player.inHouse = null; G.player.riding = null; G.player.x = SP.x; G.player.y = SP.y;
  G.buildDrawList(); G.drawGround(); G.drawRoads();                     // bemelegítés
  const t0 = process.hrtime.bigint();
  for (let i = 0; i < 30; i++) { G.player.x = SP.x + i * 20; G.player.y = SP.y + i * 5; G.buildDrawList(); G.drawGround(); G.drawRoads(); }
  const avg = Number(process.hrtime.bigint() - t0) / 1e6 / 30;
  const capped = G.viewRadius() <= G.MAX_VIEW_R;
  G.player.x = SP.x; G.player.y = SP.y;
  window.innerWidth = 1280; window.innerHeight = 720; G.resize();
  console.log(`  (3840×2160: átlag ${avg.toFixed(2)} ms/képkocka)`);
  return avg <= 10 && capped;
})());

check('teljesítmény: a teljes drawCity (házak, tető-felépítmények, falrészletek) 3840×2160-ban a legsűrűbb városközpontban átlag ≤ 30 ms (kamu ctx; a CI-gép ~2×-esen lassabb, a határ a durva visszaesést fogja)', (() => {
  window.innerWidth = 3840; window.innerHeight = 2160; G.resize();
  G.player.inHouse = null; G.player.riding = null;
  // a legsűrűbb hely: a kezdőpont körüli mintapontok közül az, ahol a rajzlistában a legtöbb ház van
  let best = { x: SP.x, y: SP.y, n: -1 };
  for (let i = -6; i <= 6; i++) for (let j = -6; j <= 6; j++) {
    G.player.x = SP.x + i * 150; G.player.y = SP.y + j * 150;
    const n = G.buildDrawList().filter(e => e.type === 'house').length;
    if (n > best.n) best = { x: G.player.x, y: G.player.y, n };
  }
  G.player.x = best.x; G.player.y = best.y; G.drawCity();                  // bemelegítés
  const t0 = process.hrtime.bigint();
  for (let i = 0; i < 20; i++) { G.player.x = best.x + i * 6; G.player.y = best.y + i * 3; G.drawCity(); }
  const avg = Number(process.hrtime.bigint() - t0) / 1e6 / 20;
  G.player.x = SP.x; G.player.y = SP.y;
  window.innerWidth = 1280; window.innerHeight = 720; G.resize();
  console.log(`  (drawCity 3840×2160: ${best.n} ház a nézetben, átlag ${avg.toFixed(2)} ms/képkocka)`);
  return best.n >= 10 && avg <= 30;   // helyben ~6 ms, CI-n ~14 ms
})());

// --- Éjszaka: sötétítés, fények, ?ido= felülírás, napszak-jelző ---
(() => {
  const test = (name, fn) => check('éjszaka: ' + name, (() => { try { return !!fn(); } catch (e) { console.error(e.message); return false; } })());
  const DAY = 120, NIGHT = 10, OPS = ['fill', 'stroke', 'fillRect', 'clearRect', 'beginPath', 'moveTo', 'lineTo', 'closePath', 'arc', 'ellipse', 'save', 'restore', 'drawImage', 'setTransform', 'fillText', 'createRadialGradient'];   // t = 120 mp: dél, 10 mp: 1 óra
  const at = t => G.setWorldClock(() => t);
  const finite = log => log.every(c => c.args.every(a => typeof a !== 'number' || Number.isFinite(a)));
  // a fő (kamu) ctx hívásainak naplója az fn alatt
  function record(fn) {
    const log = [];
    for (const n of OPS) ctxStub[n] = (...args) => { log.push({ n, args, fill: ctxStub.fillStyle }); };
    try { fn(); } finally { for (const n of OPS) delete ctxStub[n]; }
    return log;
  }
  // valódihoz hasonló offscreen réteg: van színátmenete, a hívásokat a kompozit-móddal együtt naplózza
  function withLayer(fn) {
    const env = { canvases: [], log: [], stops: 0 }, old = document.createElement;
    document.createElement = () => {
      const c = { globalAlpha: 1, globalCompositeOperation: 'source-over', fillStyle: '' };
      for (const n of OPS) c[n] = (...args) => { env.log.push({ n, args, op: c.globalCompositeOperation, alpha: c.globalAlpha }); };
      c.createRadialGradient = () => ({ addColorStop: () => { env.stops++; } });
      const cv = { width: 0, height: 0, getContext: () => c }; env.canvases.push(cv); return cv;
    };
    G.resetNight();
    try { return fn(env); } finally { document.createElement = old; G.resetNight(); }
  }
  const home = () => { G.player.inHouse = null; G.player.riding = null; G.player.x = SP.x; G.player.y = SP.y; };
  const size = (w, h) => { window.innerWidth = w; window.innerHeight = h; G.resize(); };
  home();

  test('nightState: éjfélkor 1, délben 0, hajnalban/alkonyatkor sima, monoton átmenet', () => {
    const d = t => G.nightState(t).dark; let ok = d(0) === 1 && d(DAY) === 0 && d(NIGHT) === 1;
    for (let t = 50; t < 80; t += 0.5) ok = ok && d(t + 0.5) <= d(t) && d(t) - d(t + 0.5) < 0.05;
    for (let t = 180; t < 210; t += 0.5) ok = ok && d(t + 0.5) >= d(t) && d(t + 0.5) - d(t) < 0.05;
    return ok && d(65) > 0 && d(65) < 1 && d(NaN) === 1;
  });
  test('nappal a drawNight semmit nem rajzol és nem foglal réteget', () => withLayer(env => {
    at(DAY); const log = record(() => G.drawNight());
    G.drawCity();
    return log.length === 0 && env.canvases.length === 0;
  }));
  test('éjjel réteg nélkül (nincs színátmenet) egyszerű, NaN-mentes félátlátszó sötétítés a teljes képre', () => {
    G.resetNight(); at(NIGHT); const log = record(() => G.drawNight());
    const f = log.filter(c => c.n === 'fillRect');
    return f.length === 1 && f[0].args.join() === [0, 0, G.W, G.H].join() && log.some(c => c.n === 'fill') && !log.some(c => c.n === 'drawImage') && finite(log);
  });
  test('createElement hibája / hiányzó ctx esetén sem dob', () => {
    const old = document.createElement; at(NIGHT); let ok = true;
    for (const f of [undefined, () => { throw new Error('nincs'); }, () => ({ getContext: () => null })]) {
      document.createElement = f; G.resetNight(); ok = ok && record(() => G.drawNight()).some(c => c.n === 'fillRect');
    }
    document.createElement = old; G.resetNight(); return ok;
  });
  test('éjjel réteggel: sötét réteg, destination-out fénykörök, egy drawImage a fő vászonra', () => withLayer(env => {
    at(NIGHT); const log = record(() => G.drawNight());
    return env.log.some(c => c.n === 'fillRect' && c.op === 'source-over') && env.log.some(c => c.n === 'fill' && c.op === 'destination-out')
      && log.filter(c => c.n === 'drawImage').length === 1 && env.stops > 0 && finite(env.log) && finite(log);
  }));
  test('a réteg és a színátmenetek újrahasznosulnak; a vászon csak méretváltáskor méreteződik át', () => withLayer(env => {
    at(NIGHT); G.drawNight(); const cv = env.canvases[0], s = env.stops, w0 = cv.width; let sets = 0, w = cv.width;
    Object.defineProperty(cv, 'width', { get: () => w, set: v => { sets++; w = v; } });
    for (let i = 0; i < 5; i++) G.drawNight();
    const same = env.canvases.length === 1 && env.stops === s && sets === 0;
    size(1000, 500); G.drawNight(); const re = sets === 1 && w < w0; size(1280, 720);
    return same && re;
  }));
  test('a lámpák fénye a lightState színét kapja', () => {
    const L = World.lightsIn(SP.x, SP.y, 6000)[0]; if (!L) return false;
    let ok = true;
    for (let t = 0; t < 24; t += 4) {
      at(t); G.player.x = L.x; G.player.y = L.y; const st = World.lightState(L, t), ls = G.nightLights(G.buildDrawList(), 1);
      for (const p of L.poles) { const e = ls.find(q => q.type === 'lampa' && q.wx === p.x && q.wy === p.y); ok = ok && !!e && e.color === G.LIGHT_COLORS[st[p.axis]]; }
    }
    home(); return ok;
  });
  test('a házak ~60 %-a világít, a seedből (állandó); az ablakok éjjel meleg színűek, nappal nem', () => {
    const hs = World.housesIn(SP.x, SP.y, 7000), n = hs.filter(G.houseLit).length, h = hs.find(q => G.houseLit(q) && G.windowSlots(q, 'py').length);
    const dark = hs.find(q => !G.houseLit(q)); if (!h || !dark) return false;
    const warm = (q, t) => { at(t); G.player.x = q.x; G.player.y = q.y; let k = 0; const old = record(() => G.drawCity()); for (const c of old) if (c.n === 'fill' && String(c.fill).startsWith('rgba(255,217,138')) k++; return k; };
    const r = n / hs.length > 0.45 && n / hs.length < 0.75 && warm(h, NIGHT) > 0 && warm(h, DAY) === 0; home(); return r;
  });
  test('fényszóró: a játékos autója és a forgalmi autók előre világítanak, a parkoló autó nem; a csónaknak lámpája van', () => {
    const mk = (o) => ({ type: 'car', wx: SP.x, wy: SP.y, a: 0.7, ...o });
    const f = e => G.nightLights([e], 1)[0];
    const t = f(mk({ traffic: true })), me = f(mk({ self: true })), boat = f({ type: 'boat', wx: SP.x, wy: SP.y, a: 1, self: true });
    return t && t.cone === true && t.a === 0.7 && me && me.cone === true && !f(mk({})) && boat && !boat.cone;
  });
  test('a gyalogos játékosnak kicsi saját fényköre van (a legközelebbi, mindig megmarad)', () => {
    at(NIGHT); const ls = G.nightLights(G.buildDrawList(), 1); return ls[0].type === 'player';
  });
  test('a fénykúp a jármű menetirányába mutat (a képernyőn is)', () => withLayer(env => {
    at(NIGHT); let ok = true;
    for (const a of [0, 1.3, 2.9, -2]) {
      env.log.length = 0; G.drawNight([{ type: 'car', wx: SP.x, wy: SP.y, a, self: true }]);
      const cone = env.log.filter(c => c.n === 'setTransform').find(c => Math.abs(c.args[1]) > 1e-6 || Math.abs(c.args[2]) > 1e-6); if (!cone) return false;
      const p = G.iso(Math.cos(a), Math.sin(a)), [ma, mb] = cone.args;
      ok = ok && Math.abs(ma * p.y - mb * p.x) < 1e-6 && ma * p.x + mb * p.y > 0;
    }
    return ok;
  }));
  test('legfeljebb NIGHT_MAX fény 4K-ban, a legközelebbiek, a levágás határán elhalványulva', () => {
    size(3840, 2160); at(NIGHT); const list = [];
    for (let i = 0; i < 400; i++) list.push({ type: 'car', wx: SP.x + i, wy: SP.y, a: 0, traffic: true });
    const ls = G.nightLights(list, 1), ok = ls.length === G.NIGHT_MAX && ls.every(e => e.wx < SP.x + G.NIGHT_MAX) && ls[ls.length - 1].k < 0.1 && ls[0].k > 0.5;
    size(1280, 720); return ok;
  });
  test('a képernyőn kívüli fény kimarad', () => G.nightLights([{ type: 'lampa', wx: SP.x + 9000, wy: SP.y, state: 'zold' }], 1).length === 0);
  test('a HUD a sötétítés fölött rajzolódik; a házban nincs sötétítés', () => withLayer(env => {
    at(NIGHT); const log = record(() => G.draw()), i = log.findIndex(c => c.n === 'drawImage'), j = log.findIndex(c => c.n === 'fillText' && /^(Online|Offline)/.test(c.args[0]));
    const h = NEAR[0]; G.enterHouse(h); env.log.length = 0;
    const inside = record(() => { G.draw(); G.drawNight(); }); G.leaveHouse(); home();
    return i >= 0 && j > i && !inside.some(c => c.n === 'drawImage') && env.log.length === 0;
  }));
  test('napszak-jelző: nap/hold ikon és óra, a HUD-ban kirajzolva', () => {
    at(DAY); const d = G.skyHudText(DAY), n = G.skyHudText(NIGHT), log = record(() => G.drawHud());
    return d === '☀️ 12:00 · 🌸 tavasz' && n === '🌙 01:00 · 🌸 tavasz' && G.skyHudText(239.99) === '🌙 23:50 · 🌸 tavasz' && log.some(c => c.n === 'fillText' && c.args[0] === d);
  });
  test('?ido=: az értelmezés szigorú, a megadott időről indul és halad tovább', () => {
    const f = G.clockFromSearch, c = f('?a=1&ido=130.5'); if (!c) return false;
    const v = c(); return v >= 130.5 && v < 131.5 && ['', '?ido=', '?ido=abc', '?xido=5', undefined, null].every(s => f(s) === null);
  });
  test('?ido=: a játék betöltésekor a világórát állítja (URL-ből)', () => {
    const g0 = global.G, raf0 = rafCb, L0 = { ...listeners }; let ok = false;
    window.location.search = '?ido=1450';
    try { eval(src); const v = global.G.worldClock(); ok = global.G !== g0 && v >= 1450 && v < 1452; }
    finally { delete window.location.search; global.G = g0; rafCb = raf0; Object.assign(listeners, L0); }
    return ok;
  });
  test('teljesítmény: drawCity 4K éjjel átlag ≤ 30 ms, a drawNight ≤ 6 ms, a 720p kép ≤ 9 ms (réteggel és réteg nélkül)', () => {
    const run = () => {
      size(3840, 2160); home(); at(NIGHT); G.drawCity();
      const time = fn => { const t0 = process.hrtime.bigint(); for (let i = 0; i < 20; i++) { G.player.x = SP.x + i * 6; fn(); } return Number(process.hrtime.bigint() - t0) / 1e6 / 20; };
      const city = time(() => G.drawCity()); const list = G.buildDrawList(), night = time(() => G.drawNight(list));
      size(1280, 720); home(); const frame = time(() => G.draw()); home();
      console.log(`  (éjjel: drawCity 4K ${city.toFixed(2)} ms, ebből drawNight ${night.toFixed(2)} ms; 1280×720 képkocka ${frame.toFixed(2)} ms)`);
      return city <= 30 && night <= 6 && frame <= 9;   // (a kezdőpont mellett busz-megálló van: a CI gépén ~3,5× lassabb a kamu ctx)
    };
    G.resetNight(); const a = run(), b = withLayer(env => { const r = run(); env.log.length = 0; return r; });
    return a && b;
  });
  home(); G.resetNight(); G.setWorldClock(() => Date.now() / 1000);
})();

// --- Évszakok: lombozat, hótakaró, szél, falevelek, hópelyhek ---
(() => {
  const test = (name, fn) => check('évszak: ' + name, (() => { try { return !!fn(); } catch (e) { console.error(e.message); return false; } })());
  // mind dél; a határok: 480 (tavasz/nyár), 960 (nyár/ősz), 1440 (ősz/tél), 1920 (tél/tavasz)
  const SPRING = 120, SUMMER = 600, AUTUMN = 1080, WINTER = 1560, SEASONS = [SPRING, SUMMER, AUTUMN, WINTER], YEAR = 1920;
  const OPS = ['fill', 'stroke', 'fillRect', 'beginPath', 'moveTo', 'lineTo', 'quadraticCurveTo', 'closePath', 'arc', 'ellipse', 'save', 'restore', 'translate', 'rotate', 'scale', 'drawImage', 'fillText'];
  const at = t => G.setWorldClock(() => t);
  function record(fn) {
    const log = [];
    for (const n of OPS) ctxStub[n] = (...args) => { log.push({ n, args, fill: ctxStub.fillStyle, line: ctxStub.strokeStyle }); };
    try { fn(); } finally { for (const n of OPS) delete ctxStub[n]; }
    return log;
  }
  const finite = log => log.every(c => c.args.every(a => typeof a !== 'number' || Number.isFinite(a)) && !/NaN|undefined/.test(String(c.fill) + String(c.line)));
  const size = (w, h) => { window.innerWidth = w; window.innerHeight = h; G.resize(); };
  const home = () => { G.player.inHouse = null; G.player.riding = null; G.player.x = SP.x; G.player.y = SP.y; };
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const far = (a, b) => Math.hypot(...rgb(a).map((v, i) => v - rgb(b)[i]));
  const run = (t, secs, dt = 0.05) => { for (let i = 0; i < secs / dt; i++) { at(t + i * dt); G.updateLeaves(dt); } };
  const kinds = () => { const n = { level: 0, pehely: 0 }; for (const p of G.particles) n[p.kind]++; return n; };
  home();

  test('treeTint: a seedből determinisztikus, évszakonként eltérő fő szín', () => {
    for (let s = 0; s < 40; s++) for (let t = 0; t < YEAR; t += 60) { const a = JSON.stringify(G.treeTint(s, t)); G.treeTint(s + 1, t + 7); if (JSON.stringify(G.treeTint(s, t)) !== a) return false; }
    const c = SEASONS.map(t => G.treeTint(7, t).main);
    return c.every((a, i) => /^#[0-9a-f]{6}$/.test(a) && c.every((b, j) => i === j || far(a, b) > 40));
  });
  test('treeTint: ősszel fánként más (≥ 4 szín), tavasszal/nyáron egyforma; a seed bármilyen szám lehet', () => {
    const n = t => new Set(Array.from({ length: 200 }, (_, i) => G.treeTint(G.hash32(i, 5), t).main)).size;
    return n(AUTUMN) >= 4 && n(SPRING) === 1 && n(SUMMER) === 1 && [undefined, NaN, -3, 2.5, 4294967295].every(s => /^#/.test(G.treeTint(s, AUTUMN).main));
  });
  test('treeTint: virág csak tavasszal, hó csak télen, a lomb ősszel ritkul, télen nincs', () => {
    const f = t => G.treeTint(3, t), [sp, su, au, wi] = SEASONS.map(f);
    return sp.blossom === 1 && su.blossom === 0 && au.blossom === 0 && wi.blossom === 0 && sp.snow === 0 && su.snow === 0 && au.snow === 0 && wi.snow === 1
      && sp.density === 1 && su.density === 1 && au.density < 1 && f(1350).density < au.density && wi.density === 0;
  });
  test('treeTint: az évszakhatárokon folytonos (szín, sűrűség, hó, virág)', () => {
    for (const s of [0, 1, 2, 3, 4]) for (let t = 0; t < YEAR; t += 0.5) {
      const a = G.treeTint(s, t), b = G.treeTint(s, t + 0.5);
      if (Math.abs(a.density - b.density) > 0.03 || Math.abs(a.snow - b.snow) > 0.03 || Math.abs(a.blossom - b.blossom) > 0.03) return false;
      if (a.density > 0.02 && b.density > 0.02 && far(a.main, b.main) > 12) return false;   // (kopasz fánál a lombszín közömbös)
    }
    return true;
  });
  test('drawTree: minden évszakban, átmenetben, méretben, seeddel és szélben NaN-mentes; tint nélkül is rajzol', () => {
    for (let t = 0; t <= YEAR; t += 20) for (const big of [true, false]) for (const s of [0, 1, 9]) {
      const log = record(() => G.drawTree(100, 100, big, G.treeTint(s, t), 3 - s)); if (!finite(log) || log.length < 8) return false;
    }
    return SEASONS.every(t => { at(t); const log = record(() => G.drawTree(100, 100, true)); return finite(log) && log.some(c => c.n === 'fill'); });
  });
  test('drawTree: a lomb színe a tintből; tavasszal virágpöttyök; télen lomb helyett ágak hóval', () => {
    const f = t => { const k = G.treeTint(3, t); return { k, log: record(() => G.drawTree(100, 100, true, k)) }; };
    const crown = ({ k, log }) => log.some(c => c.n === 'fill' && c.fill === k.main), strokes = ({ log }) => log.filter(c => c.n === 'stroke').length;
    const [sp, su, au, wi] = SEASONS.map(f), pink = ({ log }) => log.some(c => c.n === 'fill' && String(c.fill).startsWith('rgba(' + G.BLOSSOM_RGB));
    return crown(sp) && crown(su) && crown(au) && !crown(wi) && pink(sp) && !pink(su) && !pink(au) && !pink(wi) && strokes(su) === 0 && strokes(au) > 0 && strokes(wi) > strokes(au);
  });
  test('a rajzlista fái seedet kapnak a helyükből (két híváskor azonos)', () => {
    const f = () => G.buildDrawList().filter(e => e.type === 'fa').map(e => e.seed), a = f(), b = f();
    return a.length > 0 && a.every(Number.isFinite) && a.join() === b.join() && new Set(a).size > a.length / 2;
  });
  test('snowCover: télen 1, tavasz/nyár/ősz közepén 0, a határokon folytonos', () => {
    let ok = G.snowCover(WINTER) === 1 && [SPRING, SUMMER, AUTUMN].every(t => G.snowCover(t) === 0);
    for (let t = 0; t < YEAR; t += 0.5) { const a = G.snowCover(t); ok = ok && a >= 0 && a <= 1 && Math.abs(a - G.snowCover(t + 0.5)) < 0.03; }
    return ok && G.snowCover(1439) > 0.4 && G.snowCover(1441) > 0.4 && Number.isFinite(G.snowCover(NaN));
  });
  test('drawGround: télen hótakaró, máskor zöld, átmenetben a kettő közt; az út és a víz színe változatlan', () => {
    const base = t => { at(t); return record(() => G.drawGround()).find(c => c.n === 'fillRect').fill; };
    const zold = new Set(['#7fb865', '#e6edf3', '#ff7fae', '#ffd84a', '#ffffff']);   // a forduló közepének füve, hava és virágai évszakosak
    const rest = t => { at(t); return record(() => { G.drawLakes(); G.drawRoads(); }).filter(c => (c.n === 'fill' || c.n === 'stroke') && !zold.has(c.fill)).map(c => c.fill + '|' + c.line).join(); };
    const lum = h => rgb(h).reduce((a, b) => a + b, 0), g = base(SUMMER), w = base(WINTER), m = base(1440);
    return g === '#6a9a4c' && base(SPRING) === g && base(AUTUMN) === g && Math.min(...rgb(w)) > 210 && lum(m) > lum(g) && lum(m) < lum(w) && rest(SUMMER).length > 0 && rest(SUMMER) === rest(WINTER);
  });
  test('drawGround: a mezők és az erdők is havasak, NaN nélkül', () => {
    let fields = 0, ok = true;
    for (let i = 0; i < 40; i++) {
      G.player.x = SP.x + i * 700; G.player.y = SP.y + i * 300; at(WINTER); const log = record(() => G.drawGround()); ok = ok && finite(log);
      for (const c of log) if (c.n === 'fill' && /^#/.test(c.fill)) { fields++; ok = ok && Math.min(...rgb(c.fill)) > 170; }
    }
    home(); return ok && fields > 40;
  });
  test('windInfo: determinisztikus, tartományban, folytonos, vannak széllökések és irányváltás', () => {
    let lo = 1, hi = 0, l = 0, r = 0;
    for (const t0 of [0, 1.77e9]) for (let i = 0; i < 6000; i++) {
      const t = t0 + i * 0.1, a = G.windInfo(t), b = G.windInfo(t + 0.1);
      if (JSON.stringify(a) !== JSON.stringify(G.windInfo(t)) || !(a.gust >= 0 && a.gust <= 1) || !(a.dir >= 0 && a.dir <= Math.PI)) return false;
      if (Math.abs(a.gust - b.gust) > 0.08 || Math.abs(a.dir - b.dir) > 0.08) return false;
      lo = Math.min(lo, a.gust); hi = Math.max(hi, a.gust); if (Math.cos(a.dir) > 0.5) r++; if (Math.cos(a.dir) < -0.5) l++;
    }
    return lo < 0.35 && hi > 0.8 && l > 500 && r > 500 && [NaN, Infinity, undefined].every(t => Number.isFinite(G.windInfo(t).dir) && Number.isFinite(G.windInfo(t).gust));
  });
  test('tavasszal és nyáron nincs részecske és nincs rajzhívás (az évszak elejétől a végéig)', () => {
    for (let t = 0; t < 960; t += 5) { at(t); G.updateLeaves(0.05); if (G.particles.length || record(() => G.drawLeaves()).length) return false; }
    return true;
  });
  test('ősz: 1..80 falevél az őszi lombszínekkel, hópehely nincs', () => {
    G.resetLeaves(); run(AUTUMN, 20); const k = kinds(), log = record(() => G.drawLeaves());
    const cols = new Set(log.filter(c => c.n === 'fill').map(c => c.fill)), leafs = new Set(Array.from({ length: 200 }, (_, i) => G.treeTint(i, AUTUMN).main));
    return k.level > 40 && k.level <= G.LEAF_MAX && G.LEAF_MAX === 80 && k.pehely === 0 && finite(log) && cols.size >= 3 && [...cols].every(c => leafs.has(c));
  });
  test('tél: 1..120 hópehely, falevél nincs; az ősz/tél átmenetben mindkettő', () => {
    G.resetLeaves(); run(WINTER, 20); const w = kinds(), ok = w.pehely > 60 && w.pehely <= G.FLAKE_MAX && G.FLAKE_MAX === 120 && w.level === 0 && finite(record(() => G.drawLeaves()));
    G.resetLeaves(); run(1435, 10); const m = kinds(); return ok && m.level > 0 && m.pehely > 0;
  });
  test('egy teljes éven át a korlátok állnak, a részecskék végesek és a kép közelében maradnak; a határon nem ugrik a darabszám', () => {
    G.resetLeaves(); let n0 = 0;
    for (let t = 900; t < 900 + YEAR; t += 0.05) {
      at(t); G.updateLeaves(0.05); const k = kinds(), n = G.particles.length;
      if (k.level > 80 || k.pehely > 120 || Math.abs(n - n0) > 12) { console.log(`  (t=${t.toFixed(2)}: ${n0} → ${n})`); return false; } n0 = n;
      for (const p of G.particles) if (!Number.isFinite(p.x + p.y + p.k) || p.x < -200 || p.x > G.W + 200 || p.y < -200 || p.y > G.H + 200) return false;
    }
    return true;
  });
  test('a levelek a széllel sodródnak, az új levél a szél felőli szélen lép be', () => {
    let ok = true, right = 0, left = 0, ups = 0;
    for (let t = 1030; t < 1370; t += 10) {
      const c = Math.cos(G.windInfo(t).dir); if (Math.abs(c) < 0.8) continue;
      G.resetLeaves(); at(t); G.updateLeaves(0.05); const old = G.particles.map(p => ({ p, x: p.x }));
      const seen = new Set(G.particles.map(p => p.id)); let up = 0, down = 0;
      for (let i = 0; i < 40; i++) { G.updateLeaves(0.05); for (const p of G.particles) if (!seen.has(p.id)) { seen.add(p.id); if (p.x < 0) c > 0 ? up++ : down++; else if (p.x > G.W) c > 0 ? down++ : up++; } }   // (a felső szélen belépők x-e 0..W)
      const same = old.filter(o => G.particles.includes(o.p) && seen.has(o.p.id)), mean = same.reduce((a, o) => a + o.p.x - o.x, 0) / same.length;
      ok = ok && down === 0 && mean * c > 0; ups += up; c > 0 ? right++ : left++;
    }
    return ok && right > 0 && left > 0 && ups > 50;
  });
  test('a kamera mozgását a részecskék követik (nem tapadnak a képernyőre); nagy ugrás után is tartományban', () => {
    G.resetLeaves(); at(AUTUMN); G.updateLeaves(0.05); const p = G.particles.find(q => q.x > 300 && q.x < G.W - 300 && q.y > 200 && q.y < G.H - 200), x = p.x;
    G.player.x += 100; G.player.y -= 100; G.updateLeaves(0.001); const moved = Math.abs(p.x - x + 100) < 2;   // a világ 100 px-szel balra csúszik
    G.player.x += 90000; G.updateLeaves(0.05); const ok = G.particles.every(q => q.x > -200 && q.x < G.W + 200); home(); return moved && ok;
  });
  test('hibás dt (NaN, negatív, 0, óriási) ártalmatlan', () => {
    G.resetLeaves(); at(AUTUMN); for (const dt of [NaN, -5, 0, undefined, Infinity, 1e6]) { G.updateLeaves(dt); if (!G.particles.every(p => Number.isFinite(p.x + p.y + p.k + p.rot))) return false; }
    return G.particles.length <= 80 && finite(record(() => G.drawLeaves()));
  });
  test('a házban nincs részecske és nincs rajz; kilépve újra van', () => {
    G.resetLeaves(); at(WINTER); G.updateLeaves(0.05); const out = G.particles.length, h = NEAR[0];
    G.enterHouse(h); G.updateLeaves(0.05); const n = G.particles.length, log = record(() => G.drawLeaves()); G.leaveHouse(); home();
    G.updateLeaves(0.05); return out > 0 && n === 0 && log.length === 0 && G.particles.length > 0;
  });
  test('éjjel a részecskék a sötétítés ELŐTT rajzolódnak (együtt sötétednek a világgal)', () => {
    G.resetLeaves(); G.resetNight(); at(1450); G.updateLeaves(0.05); if (!(G.nightState(1450).dark > 0)) return false;
    const log = record(() => G.drawCity()), i = log.map(c => c.n === 'fill' && c.fill === G.FLAKE_COLOR).lastIndexOf(true), j = log.map(c => c.n === 'fillRect' && c.args[2] === G.W && c.args[3] === G.H).lastIndexOf(true);
    return i > 0 && j > i;
  });
  test('a részecskék nem mentettek és nem hálózatiak', () => {
    const keys = Object.keys(lsStore).sort().join(), net = Object.keys(G.netState()).join(); run(AUTUMN, 2); return Object.keys(lsStore).sort().join() === keys && Object.keys(G.netState()).join() === net;
  });
  test('treeSway: nyáron/tavasszal 0, ősszel kicsi, a szélirányba hajló', () => {
    let sum = 0, any = false;
    for (let t = 1030; t < 1370; t += 0.5) { const s = G.treeSway(5, t), c = Math.cos(G.windInfo(t).dir); if (Math.abs(s) > 6) return false; any = any || Math.abs(s) > 1; sum += s * c; }
    return any && sum > 0 && G.treeSway(5, SPRING) === 0 && G.treeSway(5, SUMMER) === 0;
  });
  test('HUD: az évszak ikonja és neve mind a négy évszakban', () => {
    const want = ['🌸 tavasz', '🌻 nyár', '🍂 ősz', '❄️ tél'];
    return SEASONS.every((t, i) => { at(t); return G.skyHudText(t) === '☀️ 12:00 · ' + want[i] && record(() => G.drawHud()).some(c => c.n === 'fillText' && c.args[0] === G.skyHudText(t)); });
  });
  test('drawCity mind a négy évszakban és a határokon NaN-mentes', () => [...SEASONS, 0, 470, 960, 1440, 1900].every(t => { G.resetLeaves(); run(t, 1); return finite(record(() => G.drawCity())); }));
  test('teljesítmény: mind a négy évszakban drawCity 4K ≤ 30 ms, 1280×720 képkocka ≤ 6 ms (részecskékkel)', () => {
    let ok = true;
    for (const t of [...SEASONS, 1440]) {
      const time = fn => { const t0 = process.hrtime.bigint(); for (let i = 0; i < 20; i++) { G.player.x = SP.x + i * 6; fn(); } return Number(process.hrtime.bigint() - t0) / 1e6 / 20; };
      const step = f => () => { G.updateLeaves(0.016); f(); };
      at(t); G.resetLeaves(); size(3840, 2160); home(); step(G.drawCity)(); const city = time(step(G.drawCity)), n = G.particles.length;
      size(1280, 720); home(); step(G.draw)(); const frame = time(step(G.draw)); home();
      console.log(`  (t=${t}: drawCity 4K ${city.toFixed(2)} ms, képkocka ${frame.toFixed(2)} ms, ${n} részecske)`);
      ok = ok && city <= 30 && frame <= 6;
    }
    return ok;
  });
  home(); G.resetLeaves(); G.setWorldClock(() => Date.now() / 1000);
})();

// --- Gazdasági egység: pénztárca, kosár, szatyor, hűtő (bolt-konyha, 1. feladat) ---
(() => {
  const E = G;
  const reset = () => { E.player.money = 500; for (const k of Object.keys(E.player.bag)) delete E.player.bag[k]; for (const k of Object.keys(E.player.basket)) delete E.player.basket[k]; for (const k of Object.keys(E.fridges)) delete E.fridges[k]; E.player.holding = ''; E.player.sitting = null; E.player.inHouse = null; E.player.ate = 0; };
  const sum = o => Object.values(o).reduce((a, b) => a + b, 0);
  check('economy: FOODS egész Ft árakkal (kifli 40, tojas 60, croissant 90)', !!E.FOODS && E.FOODS.kifli.price === 40 && E.FOODS.tojas.price === 60 && E.FOODS.croissant.price === 90 && Object.values(E.FOODS).every(f => Number.isInteger(f.price) && f.label));
  reset();
  check('economy: induló pénz 500 Ft', E.player.money === 500);
  check('economy: basketAdd ismeretlenre nem', E.basketAdd('kavics') === false && E.basketTotal() === 0);
  for (let i = 0; i < 9; i++) E.basketAdd('kifli');
  check('economy: a 10. darab nem kerül a kosárba (≤ 9/fajta)', E.basketAdd('kifli') === false && E.player.basket.kifli === 9);
  E.basketRemove('kifli'); E.basketRemove('kifli'); E.basketRemove('kifli'); E.basketRemove('kifli'); E.basketRemove('kifli'); E.basketRemove('kifli');
  E.basketAdd('tojas');
  check('economy: basketTotal = összeg (3 kifli + 1 tojás = 180)', E.basketTotal() === 180);
  E.basketRemove('tojas');
  check('economy: basketRemove a nullát törli a kosárból', !('tojas' in E.player.basket));
  E.basketAdd('tojas');
  let r = E.checkout();
  check('economy: checkout elég pénznél levon, szatyorba önt, kosár üres', r.ok === true && E.player.money === 320 && E.player.bag.kifli === 3 && E.player.bag.tojas === 1 && sum(E.player.basket) === 0);
  reset(); E.player.money = 100; for (let i = 0; i < 3; i++) E.basketAdd('croissant');
  r = E.checkout();
  check('economy: kevés pénznél ok:false, üzenet a hiányzó összeggel, minden változatlan', r.ok === false && /Nincs elég pénz: kell 270 Ft/.test(r.msg) && E.player.money === 100 && E.player.basket.croissant === 3 && sum(E.player.bag) === 0);
  reset(); r = E.checkout();
  check('economy: üres kosárnál ok:false', r.ok === false && E.player.money === 500);
  reset(); E.player.bag.kifli = 2; E.player.bag.tojas = 1;
  const before = sum(E.player.bag);
  check('economy: fridgeStash a szatyorból a hűtőbe, darabszám megmarad', E.fridgeStash(7) === true && sum(E.player.bag) + sum(E.fridges[7]) === before);
  E.fridgeStash(7); E.fridgeStash(7);
  check('economy: üres szatyorból nincs stash', E.fridgeStash(7) === false && sum(E.fridges[7]) === 3);
  reset(); E.player.bag.kifli = 30; for (let i = 0; i < 30; i++) E.fridgeStash(1);
  check('economy: a hűtő ≤ 24 db, a maradék a szatyorban', sum(E.fridges[1]) === 24 && E.player.bag.kifli === 6);
  reset(); E.fridges[2] = { tojas: 2 }; E.player.holding = 'maci';
  check('economy: fridgeTake csak üres kézzel', E.fridgeTake(2, 'tojas') === false && E.player.holding === 'maci' && E.fridges[2].tojas === 2);
  E.player.holding = '';
  check('economy: fridgeTake a hűtőből a kézbe', E.fridgeTake(2, 'tojas') === true && E.player.holding === 'tojas' && E.fridges[2].tojas === 1);
  check('economy: fridgeTake ami nincs a hűtőben: nem', E.fridgeTake(2, 'virsli') === false);
  E.player.ate = 0; E.eatHeld();
  check('economy: eatHeld törli a kézből és számol', E.player.holding === '' && E.player.ate === 1);
  E.eatHeld();
  check('economy: eatHeld üres kézzel nem számol', E.player.ate === 1);
  // mentés / betöltés
  reset(); E.player.money = 321; E.player.bag.virsli = 2; E.fridges[5] = { uborka: 4 }; E.saveEconomy();
  E.player.money = 1; delete E.player.bag.virsli; delete E.fridges[5]; E.loadEconomy();
  check('economy: mentés/betöltés körút', E.player.money === 321 && E.player.bag.virsli === 2 && E.fridges[5].uborka === 4);
  for (const k of ['cica.wallet', 'cica.bag', 'cica.fridge']) global.localStorage.setItem(k, '{nem json');
  E.loadEconomy();
  check('economy: sérült JSON → alapértékek (500 Ft, üres szatyor/hűtő)', E.player.money === 500 && sum(E.player.bag) === 0 && Object.keys(E.fridges).length === 0);
  global.localStorage.setItem('cica.wallet', '"-5"'); global.localStorage.setItem('cica.bag', '{"kifli":-3,"kavics":4,"tojas":2.7}'); global.localStorage.setItem('cica.fridge', '[1]');
  E.loadEconomy();
  check('economy: érvénytelen értékek (negatív/ismeretlen/tört) kiszűrve', E.player.money === 500 && !('kifli' in E.player.bag) && !('kavics' in E.player.bag) && Number.isInteger(E.player.bag.tojas || 0));
  global.localStorage.removeItem('cica.wallet'); global.localStorage.removeItem('cica.bag'); global.localStorage.removeItem('cica.fridge');
  // fizetés
  reset(); E.player.inHouse = { room: { work: 'iroda' } }; E.player.sitting = 0;
  E.earnTick(2); const m2 = E.player.money; E.earnTick(3);
  check('economy: earnTick ülve irodában 5 mp alatt +10', m2 === 500 && E.player.money === 510);
  E.player.inHouse = { room: { work: 'gyar' } }; E.earnTick(20);
  check('economy: a gyárban az óránkénti fizetés megszűnt (szövésből van bér)', E.player.money === 510);
  E.player.inHouse = { room: { work: 'iroda' } };
  E.player.sitting = null; E.earnTick(20);
  check('economy: állva nincs fizetés', E.player.money === 510);
  E.player.sitting = 0; E.player.inHouse = { room: { work: false } }; E.earnTick(20);
  check('economy: otthon (nem iroda/gyár) ülve sincs fizetés', E.player.money === 510);
  E.player.inHouse = null; E.earnTick(20); E.earnTick(NaN);
  check('economy: házon kívül nincs fizetés, NaN dt ártalmatlan; a pénz egész, ≥ 0, nem NaN', E.player.money === 510 && Number.isInteger(E.player.money));
  reset(); E.player.money = 5; E.basketAdd('virsli');
  check('economy: a pénz sosem negatív (kevés pénz → nincs levonás)', E.checkout().ok === false && E.player.money === 5);
  // darabszám-megőrzés teljes úton
  reset(); E.basketAdd('kifli'); E.basketAdd('kifli'); E.basketAdd('tojas'); E.checkout();
  for (let i = 0; i < 3; i++) E.fridgeStash(9);
  E.fridgeTake(9, 'kifli'); E.eatHeld();
  check('economy: darabszám-megőrzés kosár→szatyor→hűtő→kéz→megevett (3 vásárolt = 2 hűtőben + 1 megevett)', sum(E.fridges[9]) === 2 && E.player.ate === 1 && sum(E.player.bag) === 0);
  check('economy: drawItem az új ételekre nem dob hibát', (() => { try { for (const n of ['kifli', 'tojas', 'croissant', 'repa', 'paradicsom', 'virsli', 'uborka']) E.drawItem(10, 10, n); return true; } catch (e) { console.error(e); return false; } })());
  check('economy: drawHud a pénzzel/szatyorral nem dob hibát', (() => { try { E.player.bag.kifli = 2; E.drawHud(); return true; } catch (e) { console.error(e); return false; } })());
  reset(); E.saveEconomy();
})();

// --- Bolt: kosár, pénztár, új áru (bolt-konyha, 2. feladat) ---
(() => {
  const E = G;
  const sum = o => Object.values(o).reduce((a, b) => a + b, 0);
  const reset = () => { E.player.money = 500; for (const k of Object.keys(E.player.bag)) delete E.player.bag[k]; for (const k of Object.keys(E.player.basket)) delete E.player.basket[k]; E.player.holding = ''; E.player.sitting = null; E.player.inHouse = null; };
  const shopHouse = () => ({ ...E.housesIn(SP.x, SP.y, 4000).find(x => x.type === 'bolt') });
  const enter = () => { reset(); E.player.riding = null; E.enterHouse(shopHouse()); E.player.inHouse.sale = null; return E.player.inHouse; };   // itt a teljes árakat nézzük; az akciót a napi akció tesztjei
  const goTo = z => { E.player.ix = z.x; E.player.iy = z.y; };
  const L0 = E.shopLayout(780, 570);
  check('bolt: az új áru (kifli, tojás, croissant) a shopLayout.goods-ban, a régi is', ['kifli', 'tojas', 'croissant', 'repa', 'paradicsom', 'virsli', 'uborka'].every(n => L0.goods.some(g => g.name === n)));
  check('bolt: a pénztár a kijárat mellett, basketSpot és exit megvan', !!L0.counter && L0.counter.x > 780 / 2 && Math.hypot(L0.counter.x - L0.exit.x, L0.counter.y - L0.exit.y) < 220 && L0.counter.w > 0 && L0.counter.h > 0 && !!L0.basketSpot && !!L0.exit);
  check('bolt: a zónák nem fedik egymást (pult/polcok/kosárzóna/kijárat/áru), minden szobaméretre', (() => {
    const box = z => ({ l: z.x - (z.w || 0) / 2, r: z.x + (z.w || 0) / 2, t: z.y - (z.h || 0) / 2, b: z.y + (z.h || 0) / 2 });
    const ov = (a, b) => { const p = box(a), q = box(b); return p.l < q.r && q.l < p.r && p.t < q.b && q.t < p.b; };
    for (const [rw, rh] of [[760, 560], [820, 560], [760, 600], [820, 600], [790, 577]]) {
      const L = E.shopLayout(rw, rh);
      const bs = { ...L.basketSpot, w: L.basketSpot.w || 40, h: L.basketSpot.h || 30 };
      const ex = { x: L.exit.x, y: L.exit.y, w: 52, h: 20 };
      const zs = [...L.shelves, L.counter, L.sell, bs, ex, ...[L.cashier, L.buyer].map(q => ({ ...q, w: 18, h: 10 }))];
      for (let i = 0; i < zs.length; i++) for (let j = i + 1; j < zs.length; j++) if (ov(zs[i], zs[j])) return false;
      for (const g of L.goods) for (const z of [L.counter, bs, ex]) if (ov({ x: g.x, y: g.y, w: 12, h: 12 }, z)) return false;
      for (const z of [...L.shelves, L.counter, bs]) { const b = box(z); if (b.l < 0 || b.t < 0 || b.r > rw || b.b > rh) return false; }
    }
    return true;
  })());
  check('bolt: E áru mellett → kosárba (összeg nő, ≤ 9/fajta)', (() => {
    const r = enter(), L = E.shopLayout(r.rw, r.rh), g = L.goods.find(x => x.name === 'kifli');
    goTo(g); E.onUse(); const a = E.basketTotal() === 40;
    for (let i = 0; i < 12; i++) E.onUse();
    const out = a && E.player.basket.kifli === 9 && E.player.inHouse === r;
    reset(); return out;
  })());
  check('bolt: pult, elég pénz → pénz csökken, szatyor nő, kosár üres', (() => {
    const r = enter(), L = E.shopLayout(r.rw, r.rh);
    E.basketAdd('kifli'); E.basketAdd('tojas');
    goTo(L.counter); E.onUse();
    const out = E.player.money === 400 && E.player.bag.kifli === 1 && E.player.bag.tojas === 1 && sum(E.player.basket) === 0;
    reset(); return out;
  })());
  check('bolt: pult, kevés pénz → üzenet a hiányzó összeggel, minden változatlan', (() => {
    const r = enter(), L = E.shopLayout(r.rw, r.rh);
    E.player.money = 50; E.basketAdd('croissant'); E.basketAdd('croissant');   // 180 Ft
    goTo(L.counter); E.onUse();
    const m = E.hudMsg.text || '';
    const out = E.player.money === 50 && E.player.basket.croissant === 2 && sum(E.player.bag) === 0 && /180/.test(m);
    reset(); return out;
  })());
  check('bolt: kosár-zónánál E → kosár-panel: a kijelölt fajtából egy darab visszakerül, a többi marad; az utolsó után bezárul', (() => {
    const r = enter(), L = E.shopLayout(r.rw, r.rh);
    goTo(L.basketSpot); E.onUse(); if (E.menuActive() || !/ÜRES/.test(E.hudMsg.text)) return false;
    E.basketAdd('kifli'); E.basketAdd('tojas'); E.basketAdd('tojas'); E.basketAdd('labda');
    E.onUse(); if (E.menuKind() !== 'lista') return false;
    E.menuNav(1); E.onUse();                                        // 2. sor: tojás
    if (E.player.basket.tojas !== 1 || E.player.basket.kifli !== 1 || !E.menuActive()) return false;
    E.onUse(); if (E.player.basket.tojas || !E.player.basket.labda || !E.player.basket.kifli) return false;
    E.onUse(); E.onUse(); const out = sum(E.player.basket) === 0 && !E.menuActive() && E.player.inHouse === r && E.player.money === 500;
    reset(); return out;
  })());
  check('bolt: a képernyő alján lévő kosárra koppintva nyílik a panel; a sorra koppintva kivesz; a szobába koppintva bezárul', (() => {
    enter(); E.basketAdd('kifli'); E.basketAdd('alma') || E.basketAdd('banan'); E.drawInterior(); const b = E.basketHud();
    E.handleTap(b.x + b.w / 2, b.y + b.h / 2); if (E.menuKind() !== 'lista') return false;
    const q = E.menuLayout(E.W, E.H).rows[0]; E.handleTap(q.x + 5, q.y + 5); if (E.player.basket.kifli || sum(E.player.basket) !== 1) return false;
    E.handleTap(E.W - 60, E.H / 2); E.updateInterior(0.05); const out = !E.menuActive(); reset(); return out;
  })());
  check('bolt: ruha és holmi is a kosárba kerül (egy darab), a pénztárnál fizet: a ruha rajta, a holmi megvan, az étel a szatyorban', (() => {
    const r = enter(), L = E.shopLayout(r.rw, r.rh), at = n => { goTo(L.goods.find(g => g.name === n)); E.onUse(); };
    const w0 = { ...E.wardrobe }, d0 = { ...E.decor.own }, wr = { ...E.wear }; delete E.wardrobe.sapka; delete E.wear.fej; delete E.decor.own.labda;
    at('sapka'); at('sapka'); at('labda'); at('kifli');
    const before = E.player.money === 500 && !E.wardrobe.sapka && !E.decor.own.labda && E.player.basket.sapka === 1 && E.basketTotal() === 270;
    goTo(L.counter); E.onUse();
    const paid = E.player.money === 230 && E.wardrobe.sapka && E.wear.fej === 'sapka' && E.decor.own.labda && E.player.bag.kifli === 1 && sum(E.player.basket) === 0;
    at('labda'); const has = /MÁR MEGVAN/.test(E.hudMsg.text) && !E.player.basket.labda; at('sapka'); const off = !E.wear.fej && E.player.money === 230;
    for (const [o, v] of [[E.wardrobe, w0], [E.decor.own, d0], [E.wear, wr]]) { for (const k of Object.keys(o)) delete o[k]; Object.assign(o, v); }
    reset(); return before && paid && has && off;
  })());
  check('bolt: fizetéskor a közben megkapott holmi ingyen kimarad, és csak annyi ételt fizet, amennyi a szatyorba fér (a többi a kosárban marad)', (() => {
    const r = enter(), L = E.shopLayout(r.rw, r.rh), own = E.decor.own.labda; delete E.decor.own.labda; E.player.bag.kifli = 97;
    for (let i = 0; i < 5; i++) E.basketAdd('kifli'); E.basketAdd('labda'); E.decor.own.labda = true;
    goTo(L.counter); E.onUse(); const a = E.player.bag.kifli === 99 && E.player.basket.kifli === 3 && !E.player.basket.labda && E.player.money === 500 - 2 * E.FOODS.kifli.price;
    E.onUse(); const b = /TELE A SZATYOR/.test(E.hudMsg.text) && E.player.basket.kifli === 3 && E.player.money === 500 - 2 * E.FOODS.kifli.price;
    if (own) E.decor.own.labda = own; else delete E.decor.own.labda; reset(); return a && b;
  })());
  check('bolt: minden áru elérhető a polc elől (E a saját áruját teszi a kosárba); legfeljebb BASKET_KINDS fajta', (() => {
    const r = enter(), L = E.shopLayout(r.rw, r.rh);
    const all = L.shelves.every(sh => sh.goods.every(g => { const q = E.shopTarget(L, g.x, sh.y + 28); return q && q.k === 'aru' && q.g === g; }));
    for (const g of L.goods) E.basketAdd(g.name); const out = Object.keys(E.player.basket).length === E.BASKET_KINDS; reset(); return all && out;
  })());
  check('bolt: kilépés és belépés törli a kosarat; a kijárat működik', (() => {
    const r = enter(), L = E.shopLayout(r.rw, r.rh);
    E.basketAdd('kifli'); goTo(L.exit); E.onUse();
    const a = E.player.inHouse === null && sum(E.player.basket) === 0;
    E.basketAdd('tojas'); E.enterHouse(shopHouse()); const b = sum(E.player.basket) === 0;
    reset(); return a && b;
  })());
  check('bolt: drawShop kosárral nem dob, nincs NaN a rajzban', (() => {
    const r = enter(); E.basketAdd('kifli'); E.basketAdd('croissant');
    try { E.drawShop(100, 100, r.rw, r.rh); E.drawInterior(); reset(); return true; } catch (e) { console.error(e); reset(); return false; }
  })());
  check('bolt: a legközelebbi zóna nyer, a falon belül marad a mozgás (kijárat, pult, kosár, áru elérhető)', (() => {
    const r = enter(), L = E.shopLayout(r.rw, r.rh);
    return [L.counter, L.basketSpot, ...L.goods].every(z => z.x >= 16 && z.x <= r.rw - 16 && z.y >= 16 && z.y <= r.rh - 16) && Math.hypot(L.exit.x - L.exit.x, (r.rh - 16) - L.exit.y) < 40;
  })());
  check('bolt: a lakóház/iskola/étterem/iroda/gyár onUse változatlan (kijárat működik)', (() => {
    for (const t of ['lakohaz', 'iskola', 'etterem', 'iroda', 'gyar']) {
      const h = E.housesIn(SP.x, SP.y, 4000).find(x => x.type === t); if (!h) continue;
      reset(); E.player.riding = null; E.enterHouse({ ...h }); const r = E.player.inHouse; E.player.basket.kifli = 1;
      goTo(r.exit); E.onUse(); if (E.player.inHouse !== null) return false;
    }
    reset(); return true;
  })());
})();

// --- Otthon: nagyobb szoba, konyha, hűtő, evés (bolt-konyha, 3. feladat) ---
(() => {
  const E = G;
  const sum = o => Object.values(o || {}).reduce((a, b) => a + b, 0);
  const clear = o => { for (const k of Object.keys(o)) delete o[k]; };
  const reset = () => { E.player.money = 500; clear(E.player.bag); clear(E.player.basket); clear(E.fridges); clear(E.xmas); E.player.holding = ''; E.player.sitting = null; E.player.eating = null; E.player.inBed = false; E.player.inHouse = null; E.player.riding = null; E.player.ate = 0; E.navClear(); };
  // a hibát dobó ellenőrzés bukás, nem a tesztfutás vége
  const test = (name, f) => { let ok = false; try { reset(); ok = f() === true; } catch (e) { console.error(String(e)); } reset(); check('otthon: ' + name, ok); };
  const base = E.housesIn(SP.x, SP.y, 4000).find(x => x.type === 'lakohaz');
  const enter = (seed = base.seed) => { E.enterHouse({ ...base, seed }); return E.homeLayout(E.player.inHouse.rw, E.player.inHouse.rh); };
  const goTo = z => { E.player.ix = z.x; E.player.iy = z.y; };
  const useAt = z => { goTo(z); E.onUse(); };
  const useFr = L => { goTo(L.fridge); E.useFridge(E.player.inHouse.house.seed); };   // a hűtő gyors művelete (a panelen kívül is él)
  const run = secs => { for (let i = 0; i < Math.round(secs / 0.05); i++) E.updateInterior(0.05); };
  const seeds = []; for (let i = 0; i < 300; i++) seeds.push(World.hash32 ? World.hash32(i, 77) >>> 0 : (i * 2654435761) >>> 0);

  test('a szoba 620–720 × 440–520, determinisztikus; a többi típus 520–640 × 380–480', () => seeds.every(seed => {
    enter(seed); const a = E.player.inHouse; enter(seed); const b = E.player.inHouse;
    E.enterHouse({ ...base, seed, type: 'bolt' }); const c = E.player.inHouse;
    return a.rw >= 620 && a.rw <= 720 && a.rh >= 440 && a.rh <= 520 && a.rw === b.rw && a.rh === b.rh
      && c.rw === 760 + ((seed >>> 3) % 61) && c.rh === 560 + ((seed >>> 11) % 41);
  }));
  test('minden bútor a falakon belül, átfedés nélkül (300 seed + a szélső méretek)', () => {
    const box = z => ({ l: z.x - z.w / 2, r: z.x + z.w / 2, t: z.y - z.h / 2, b: z.y + z.h / 2 });
    const ov = (a, b) => { const p = box(a), q = box(b); return p.l < q.r && q.l < p.r && p.t < q.b && q.t < p.b; };
    const sizes = [[620, 440], [720, 520], [620, 520], [720, 440]];
    for (const s of seeds) { enter(s); sizes.push([E.player.inHouse.rw, E.player.inHouse.rh]); }
    return sizes.every(([rw, rh]) => {
      const L = E.homeLayout(rw, rh), zs = [L.bed, L.rug, L.wardrobe, L.fridge, L.kitchenTable, L.chair, L.tree, L.cabinet, { ...L.exit, w: 52, h: 20 }];
      for (const z of zs) { const b = box(z); if (![b.l, b.r, b.t, b.b].every(Number.isFinite) || b.l < 0 || b.t < 0 || b.r > rw || b.b > rh) return false; }
      for (let i = 0; i < zs.length; i++) for (let j = i + 1; j < zs.length; j++) if (ov(zs[i], zs[j])) return false;
      return L.items.length === 4 && L.items.every(it => ov({ ...it, w: 2, h: 2 }, L.wardrobe)) && L.exit.x === rw / 2 && L.exit.y === rh - 10
        && Math.hypot(L.fridge.x - L.kitchenTable.x, L.fridge.y - L.kitchenTable.y) > 48 + 52;   // a két zóna nem mosódik össze
    });
  });
  test('az ágy szabványos arányú (190:90), a hossza az y-tengely mentén; a hűtő magas', () => {
    const L = E.homeLayout(660, 480);
    return Math.abs(L.bed.h / L.bed.w - 190 / 90) < 0.05 && L.bed.h >= 110 && L.bed.h <= 150 && L.fridge.h > L.fridge.w;
  });
  test('dísz-szekrény: 3 hely a szekrényen belül, 3 akasztóhely a fán belül, a fa mellett', () => {
    const L = enter(), inside = (pt, z) => Math.abs(pt.x - z.x) <= z.w / 2 && Math.abs(pt.y - z.y) <= z.h / 2;
    return L.ornSlots.length === 3 && L.ornSlots.every(o => inside(o, L.cabinet)) && L.treeSlots.length === 3 && L.treeSlots.every(o => inside(o, L.tree))
      && Math.abs(L.cabinet.y - L.tree.y) < 30 && L.cabinet.x > L.tree.x && L.cabinet.x - L.tree.x < 120;
  });
  test('dísz: a szekrényből egyesével kiveszed (E), a fánál felrakod (E); 3 után a szekrény üres', () => {
    const L = enter(), seed = E.player.inHouse.house ? E.player.inHouse.house.seed : base.seed, hung = () => (E.xmas[seed] || []).length;
    for (let i = 0; i < 3; i++) {
      useAt(L.cabinet); if (!/^disz[0-2]$/.test(E.player.holding)) return false;
      useAt(L.tree); if (E.player.holding !== '' || hung() !== i + 1) return false;
    }
    useAt(L.cabinet); return E.player.holding === '' && new Set(E.xmas[seed]).size === 3;
  });
  test('dísz: kézben díszzel a szekrénynél az E visszateszi; a fánál üres kézzel nem történik semmi; más tárgy mellett nem vehető ki', () => {
    const L = enter(); useAt(L.cabinet); const d = E.player.holding; useAt(L.cabinet);
    if (d === '' || E.player.holding !== '') return false;
    useAt(L.tree); if (E.player.holding !== '') return false;
    E.player.holding = 'maci'; useAt(L.cabinet); return E.player.holding === 'maci';
  });
  test('dísz: házból kilépve a kézben lévő dísz visszakerül a szekrénybe (nem vész el, nem kerül ki a szerverre)', () => {
    const L = enter(); useAt(L.cabinet); if (!E.player.holding) return false;
    E.leaveHouse(); if (E.player.holding !== '') return false;
    const L2 = enter(); useAt(L2.cabinet); useAt(L2.cabinet); useAt(L2.cabinet); return /^disz/.test(E.player.holding);
  });
  test('dísz: a felrakott dísz mentődik, betöltéskor korlátos (nincs __proto__, ismeretlen/dupla id, túl hosszú)', () => {
    const L = enter(), seed = base.seed; useAt(L.cabinet); useAt(L.tree);
    const mine = (E.xmas[seed] || []).slice(); if (mine.length !== 1) return false;
    E.saveEconomy(); delete E.xmas[seed]; E.loadEconomy(); if ((E.xmas[seed] || []).join() !== mine.join()) return false;
    global.localStorage.setItem('cica.xmas', JSON.stringify({ __proto__: [0], '5': [0, 0, 1, 7, -1, 'x', 2, 1], 'a': [0] })); E.loadEconomy();
    const ok = Object.keys(E.xmas).every(k => /^\d+$/.test(k)) && E.xmas[5].join() === '0,1,2' && E.xmas.a === undefined;
    global.localStorage.setItem('cica.xmas', '{rossz'); E.loadEconomy(); return ok && Object.keys(E.xmas).length === 0;
  });
  test('hűtő-panel: az E kinyitja (menü), a sorok: kivesz / betesz / bezár, a tartalom látszik', () => {
    const L = enter(); E.fridges[base.seed] = { kifli: 2, uborka: 1 }; E.player.bag.tojas = 3;
    useAt(L.fridge);
    if (!E.player.fridgeOpen || !E.menuActive() || E.menuKind() !== 'hut' || E.player.holding) return false;
    const rows = E.fridgeRows(base.seed);
    return rows.map(r => r.kind + ':' + (r.name || '') + ':' + (r.n || 0)).join() === 'take:kifli:2,take:uborka:1,put:tojas:3,close::0';
  });
  test('hűtő-panel: E a kijelölt sort végrehajtja (kivesz / visszatesz a kézből / betesz a szatyorból / bezár)', () => {
    const L = enter(), f = () => E.fridges[base.seed]; E.fridges[base.seed] = { kifli: 2 }; E.player.bag.tojas = 2;
    useAt(L.fridge); E.onUse();                                     // 0. sor: kifli a kézbe
    if (E.player.holding !== 'kifli' || f().kifli !== 1 || E.fridgeRows(base.seed)[0].kind !== 'hand') return false;
    if (E.fridgeRows(base.seed)[E.player.fridgeSel].name !== 'kifli' || E.fridgeRows(base.seed)[E.player.fridgeSel].kind !== 'take') return false;
    E.player.fridgeSel = 0; E.onUse();                              // a kéz-sor: vissza a hűtőbe
    if (E.player.holding || f().kifli !== 2) return false;
    E.menuNav(1); E.onUse();                                        // 1. sor = betesz: tojás a szatyorból
    if (E.player.bag.tojas !== 1 || f().tojas !== 1) return false;
    E.player.holding = 'maci'; E.player.fridgeSel = 0; E.onUse();   // tele a kéz: a szatyorba kerül
    if (E.player.holding !== 'maci' || f().kifli !== 1 || E.player.bag.kifli !== 1) return false;
    E.player.holding = ''; E.player.fridgeSel = E.fridgeRows(base.seed).length - 1; E.onUse();
    return !E.player.fridgeOpen && !E.menuActive();
  });
  test('hűtő-panel: tele hűtőnél a betétel üzenetet ad; a kijelölés sosem lóg ki a sorokból (ürítés után is)', () => {
    const L = enter(); E.fridges[base.seed] = { kifli: 24 }; E.player.bag.tojas = 1; useAt(L.fridge);
    E.menuNav(1); E.onUse(); if (E.player.bag.tojas !== 1 || E.fridges[base.seed].kifli !== 24 || !E.hudMsg.text) return false;
    E.player.fridgeSel = 0; for (let i = 0; i < 24; i++) { E.onUse(); if (E.player.holding) { E.player.fridgeSel = 0; E.onUse(); E.player.fridgeSel = 0; break; } }
    E.menuNav(-1); E.menuNav(-1); E.menuNav(-1);
    const n = E.fridgeRows(base.seed).length; return E.player.fridgeSel >= 0 && E.player.fridgeSel < n;
  });
  test('hűtő: az ismételt E ugyanazzal az étellel dolgozik (betevés és kivétel is); ha elfogyott, a szomszédra lép', () => {
    const L = enter(), seed = base.seed; E.fridges[seed] = { kifli: 1 }; E.player.bag = { alma: 3 }; useAt(L.fridge);
    E.player.fridgeSel = 1; for (let i = 0; i < 3; i++) E.onUse(); if (E.fridges[seed].alma !== 3 || E.fridges[seed].kifli !== 1 || E.player.bag.alma || E.player.holding || !E.player.fridgeOpen) return false;
    E.onUse(); if (E.player.fridgeOpen) return false;   // nincs több betennivaló: a BEZÁR soron áll
    E.fridges[seed] = { repa: 3, alma: 3, kifli: 3 }; E.player.bag = {}; useAt(L.fridge); E.player.fridgeSel = 2; const nm = Object.keys(E.FOODS).filter(k => ['repa', 'alma', 'kifli'].includes(k))[2];
    for (let i = 0; i < 3; i++) E.onUse(); const out = !E.fridges[seed][nm] && E.player.holding === nm && E.player.bag[nm] === 2; E.player.holding = ''; E.player.bag = {}; return out;
  });
  test('hűtő-panel: koppintással máshová, kilépéskor és belépéskor bezárul; a nyilak nem mozgatnak, a rácsban lépnek', () => {
    const L = enter(); E.fridges[base.seed] = { kifli: 1, tojas: 1, alma: 1 }; useAt(L.fridge); const y0 = E.player.iy;
    E.keys.ArrowUp = true; run(0.3); E.keys.ArrowUp = false; if (!E.player.fridgeOpen || E.player.iy !== y0) return false;
    E.player.fridgeSel = 0; E.keys.ArrowLeft = true; run(0.1); E.keys.ArrowLeft = false; if (!E.player.fridgeOpen) return false;
    E.menuNavSide(1); if (E.player.fridgeSel !== 1) return false; E.menuNavSide(-1); E.menuNavSide(-1); if (E.player.fridgeSel !== 3) return false;   // körbe: BEZÁR
    const M = E.menuLayout(E.W, E.H); E.handleTap(M.x + M.w - 6, M.bag.y + 4); run(0.1); if (!E.player.fridgeOpen) return false;   // a rács üres helye nem zár be
    E.handleTap(E.W / 2 + 200, E.H / 2 + 150); run(0.1); if (E.player.fridgeOpen) return false;
    useAt(L.fridge); E.leaveHouse(); if (E.player.fridgeOpen) return false;
    useAt(L.fridge); return !!E.player.fridgeOpen === false;
  });
  test('hűtő-panel: koppintás a sorra kijelöl és végrehajt; a panelon kívüli koppintás nem', () => {
    const L = enter(); E.fridges[base.seed] = { kifli: 1, tojas: 1 }; useAt(L.fridge);
    const M = E.menuLayout(E.W, E.H), q = M.rows[1];
    if (!E.menuTap(q.x + 5, q.y + 3) || E.player.holding !== 'tojas') return false;
    return E.menuTap(E.W - 3, E.H - 3) === false;
  });
  test('hűtő-panel fekvő telefonon: tele hűtő + szatyor sorai is koppinthatók (≥ 24 px), nem fedik egymást, a képen belül', () => {
    const old = [window.innerWidth, window.innerHeight];
    try {
      return [[568, 320], [667, 375], [844, 390], [740, 447]].every(([w, h]) => {
        window.innerWidth = w; window.innerHeight = h; E.resize();
        const L = enter(), ks = Object.keys(E.FOODS).slice(0, 8); E.fridges[base.seed] = Object.fromEntries(ks.map(k => [k, 3])); for (const k of ks) E.player.bag[k] = 2;
        E.player.holding = 'kifli'; useAt(L.fridge); const M = E.menuLayout(E.W, E.H), R = M.rows, V = E.roomView(E.player.inHouse);
        if (R.length !== 18 || !R.every(q => q.h >= 28 && q.w >= 28 && q.x >= 0 && q.y >= 0 && q.x + q.w <= M.x + M.w + 0.01 && q.y + q.h <= E.H)) return false;
        if (R.some((a, i) => R.some((b, j) => j > i && a.x < b.x + b.w - 0.01 && b.x < a.x + a.w - 0.01 && a.y < b.y + b.h - 0.01 && b.y < a.y + a.h - 0.01))) return false;
        if (!(V.k > 0.2)) return false;
        const q = R[17]; E.menuTap(q.x + q.w / 2, q.y + q.h / 2); return !E.player.fridgeOpen;   // az utolsó sor: bezár
      });
    } finally { window.innerWidth = old[0]; window.innerHeight = old[1]; E.resize(); }
  });
  test('hűtő-panel: kirajzolja a fejlécet, a fajtákat darabszámmal; kamu ctx-szel hibátlan, a hűtőajtó nyitva', () => {
    const L = enter(), txt = []; E.fridges[base.seed] = { kifli: 2, uborka: 1 }; E.player.bag.tojas = 3; useAt(L.fridge);
    ctxStub.fillText = t => txt.push(String(t));
    try { E.drawInterior(); } finally { delete ctxStub.fillText; }
    return txt.some(t => /HŰTŐ/.test(t)) && ['KIFLI', 'UBORKA', 'TOJÁS', '2', '3', 'BEZÁR'].every(q => txt.includes(q));
  });
  test('hűtő: E a szatyorból egyet betesz, a fajtákat sorban váltogatva; a darabszám megmarad', () => {
    const L = enter(); Object.assign(E.player.bag, { kifli: 3, tojas: 2, virsli: 1 });
    const f = () => E.fridges[base.seed];
    for (let i = 1; i <= 6; i++) {
      useFr(L);
      if (sum(f()) !== i || sum(E.player.bag) !== 6 - i || E.player.holding) return false;
      if (i === 3 && !(f().kifli === 1 && f().tojas === 1 && f().virsli === 1)) return false;
    }
    return f().kifli === 3 && f().tojas === 2 && f().virsli === 1;
  });
  test('hűtő: üres szatyorral a legtöbb darabú fajta kerül a kézbe, E visszateszi, majd a többi fajta jön sorra', () => {
    const L = enter(); E.fridges[base.seed] = { kifli: 1, tojas: 4, uborka: 2 };
    const seen = [];
    for (let i = 0; i < 3; i++) {
      useFr(L); seen.push(E.player.holding); if (sum(E.fridges[base.seed]) !== 6) return false;
      E.useFridge(base.seed); if (E.player.holding || sum(E.fridges[base.seed]) !== 7) return false;
    }
    return seen[0] === 'tojas' && [...seen].sort().join() === 'kifli,tojas,uborka';
  });
  test('hűtő: üres hűtő / foglalt kéz üzenetet ad, semmi nem változik', () => {
    const L = enter(); useFr(L); const a = E.hudMsg.text === 'Üres a hűtő' && !E.player.holding;
    E.fridges[base.seed] = { kifli: 2 }; E.player.holding = 'maci'; E.showMsg(''); E.useFridge(base.seed);
    return a && E.player.holding === 'maci' && E.fridges[base.seed].kifli === 2 && !!E.hudMsg.text;
  });
  test('hűtő: 24 db a korlát (betétel és visszatétel is), nem vész el étel és nem szorul be a játékos', () => {
    const L = enter(); E.player.bag.kifli = 26;
    for (let i = 0; i < 24; i++) useFr(L);
    if (sum(E.fridges[base.seed]) !== 24 || E.player.bag.kifli !== 2) return false;
    E.player.holding = 'tojas'; E.showMsg(''); E.useFridge(base.seed);
    if (E.hudMsg.text !== 'A hűtő tele van' || E.player.holding !== 'tojas' || sum(E.fridges[base.seed]) !== 24) return false;
    E.player.holding = ''; E.showMsg(''); E.useFridge(base.seed);                       // tele hűtő + szatyor + üres kéz: kivesz egyet, hogy ehessen
    return E.hudMsg.text === 'A hűtő tele van' && E.player.holding === 'kifli' && sum(E.fridges[base.seed]) === 23 && E.player.bag.kifli === 2;
  });
  test('a hűtő tartalma házanként külön, kilépés/belépés és újratöltés után is megvan', () => {
    let L = enter(101); E.player.bag.kifli = 2; useFr(L); useFr(L); useAt(L.exit);
    if (E.player.inHouse) return false;
    L = enter(202); useFr(L); if (E.player.holding || sum(E.fridges[202])) return false;
    clear(E.fridges); E.loadEconomy();
    L = enter(101); useFr(L);
    return E.player.holding === 'kifli' && E.fridges[101].kifli === 1;
  });
  test('evés: az asztalnál étellel leül, ~3 mp alatt megeszi, ate nő, feláll; közben E/koppintás/nyíl nem hat', () => {
    const L = enter(); E.player.holding = 'croissant'; useAt(L.kitchenTable);
    if (E.player.sitting !== 'konyha' || !E.player.eating) return false;
    run(1); const x = E.player.ix, y = E.player.iy, r = E.player.inHouse;
    E.onUse(); E.handleTap(E.W / 2, E.H / 2); E.keys.ArrowLeft = true; run(0.5); E.keys.ArrowLeft = false;
    if (!E.player.eating || E.player.inHouse !== r || E.player.ix !== x || E.player.iy !== y || E.nav.goal || E.player.holding !== 'croissant' || E.player.ate) return false;
    goTo(L.bed); E.onUse(); if (E.player.inBed) return false;              // evés közben nem lehet lefeküdni
    goTo(L.exit); E.onUse(); if (E.player.inHouse !== r) return false;
    run(1.3); if (!E.player.eating) return false;
    run(0.4);
    return !E.player.eating && E.player.sitting === null && E.player.holding === '' && E.player.ate === 1;
  });
  test('evés: étel nélkül vagy más tárggyal nem ül le; alvás közben nem indul', () => {
    E.setFamilyAct(() => 'tarsas'); const L = enter(); useAt(L.kitchenTable); if (E.player.eating || E.player.sitting != null) return false;
    E.player.holding = 'maci'; E.onUse(); if (E.player.eating || E.player.holding !== 'maci') return false;
    E.player.holding = 'kifli'; E.player.inBed = true; E.onUse(); const ok = !E.player.eating; E.setFamilyAct(null); return ok;
  });
  test('evés: érvénytelen dt nem rontja el; a ki-/belépés törli az állapotot', () => {
    const L = enter(); E.player.holding = 'kifli'; useAt(L.kitchenTable); E.updateInterior(NaN); E.updateInterior(0);
    if (!E.player.eating || !Number.isFinite(E.player.eating.t)) return false;
    E.leaveHouse(); const a = !E.player.eating && E.player.holding === 'kifli'; enter();
    return a && !E.player.eating && E.player.sitting === null;
  });
  test('eatPose: 3 harapás, az étel fogy, a szájhoz emelkedik, morzsázik', () => {
    const sc = [0, 1 / 6 + 0.02, 0.5 + 0.02, 5 / 6 + 0.02].map(p => E.eatPose(p).scale);
    if (!(sc[0] === 1 && sc[1] < sc[0] && sc[2] < sc[1] && sc[3] < sc[2] && sc[3] === 0)) return false;
    let peaks = 0, crumbs = 0, prev = 1;
    for (let i = 0; i <= 300; i++) {
      const q = E.eatPose(i / 300);
      if (![q.scale, q.lift].every(v => Number.isFinite(v) && v >= 0 && v <= 1) || q.scale > prev) return false;
      prev = q.scale; if (q.crumbs > 0) crumbs++;
    }
    for (const p of [1 / 6, 0.5, 5 / 6]) if (E.eatPose(p).lift > 0.99) peaks++;
    return peaks === 3 && crumbs > 0 && E.eatPose(0).lift < 0.01 && E.eatPose(1 / 3).lift < 0.01;
  });
  test('teljes lánc: vásárlás → szatyor → hűtő → kéz → evés, darabszám-megőrzéssel', () => {
    E.enterHouse({ ...base, type: 'bolt' }); P_noSale(); const S = E.shopLayout(E.player.inHouse.rw, E.player.inHouse.rh);
    const total = () => sum(E.player.basket) + sum(E.player.bag) + sum(E.fridges[base.seed]) + (E.FOODS[E.player.holding] ? 1 : 0) + E.player.ate;
    for (const n of ['kifli', 'tojas', 'croissant']) useAt(S.goods.find(g => g.name === n));
    useAt(S.counter); if (E.player.money !== 310 || total() !== 3) return false;
    useAt(S.exit); const L = enter();
    for (let n = 0; n < 3; n++) { useFr(L); if (total() !== 3) return false; }
    for (let n = 1; n <= 3; n++) {
      useFr(L); if (!E.player.holding || total() !== 3) return false;
      useAt(L.kitchenTable); run(3.2); if (E.player.ate !== n || total() !== 3) return false;
    }
    return sum(E.fridges[base.seed]) === 0 && sum(E.player.bag) === 0;
  });
  test('ágy (a végénél is), szekrény-tárgy és kijárat változatlan; a kézben tartott étel nem vész el a szekrénynél', () => {
    const L = enter(); useAt({ x: L.bed.x, y: L.bed.y - L.bed.h / 2 - 10 }); if (!E.player.inBed) return false;
    run(2.5); if (E.player.inBed) return false;
    for (const it of L.items) { useAt(it); if (E.player.holding !== it.name) return false; E.onUse(); if (E.player.holding) return false; }
    E.player.holding = 'kifli'; useAt(L.items[0]); if (E.player.holding !== 'kifli') return false;
    useAt({ x: L.exit.x, y: E.player.inHouse.rh - 16 }); return E.player.inHouse === null && E.player.holding === 'kifli';
  });
  test('iskola/étterem: leülés, felállás és kijárat változatlan', () => ['iskola', 'etterem'].every(type => {
    E.enterHouse({ ...base, type }); const r = E.player.inHouse;
    useAt(type === 'iskola' ? E.schoolLayout(r.rw, r.rh).desks[0] : E.restaurantLayout(r.rw, r.rh).tables[0]); if (E.player.sitting !== 0) return false;
    if (type === 'etterem') E.player.meal.sel = E.MENU.length + 1; E.onUse(); if (E.player.sitting !== null) return false;
    useAt(r.exit); return E.player.inHouse === null;
  }));
  test('a rajz evés közben minden fázisban hibátlan, nincs NaN', () => {
    const L = enter(); let bad = 0, n = 0;
    const ops = ['fillRect', 'arc', 'ellipse', 'moveTo', 'lineTo', 'translate', 'scale', 'fillText', 'strokeRect'];
    for (const o of ops) ctxStub[o] = (...a) => { n++; if (a.some(v => typeof v === 'number' && !Number.isFinite(v))) bad++; };
    try {
      for (const name of Object.keys(E.FOODS)) {
        E.player.holding = name; useAt(L.kitchenTable);
        for (let i = 0; i < 70; i++) { E.updateInterior(0.05); E.drawInterior(); }
        if (E.player.eating) return false;
      }
    } finally { for (const o of ops) delete ctxStub[o]; }
    return n > 100 && bad === 0;
  });
  test('az üzenet és a pénz a házban is látszik', () => {
    const L = enter(), txt = []; ctxStub.fillText = t => txt.push(String(t));
    try { useFr(L); E.drawInterior(); } finally { delete ctxStub.fillText; }
    return txt.includes('Üres a hűtő') && txt.some(t => /500 Ft/.test(t));
  });
  test('telefonon (800×360) a teljes szoba kifér, a koppintás a látott pontra visz', () => {
    window.innerWidth = 800; window.innerHeight = 360; E.resize();
    try {
      const L = enter(), r = E.player.inHouse, k = E.roomScale(r);
      if (!(k < 1 && r.rw * k <= E.W && r.rh * k <= E.H)) return false;
      E.handleTap(E.W / 2 + (L.fridge.x - r.rw / 2) * k, E.H / 2 + (L.fridge.y - r.rh / 2) * k);
      return Math.hypot(E.nav.goal.x - L.fridge.x, E.nav.goal.y - L.fridge.y) < 0.01;
    } finally { window.innerWidth = 1280; window.innerHeight = 720; E.resize(); }
  });
  reset(); E.saveEconomy();
})();

// --- Javítások: étel letétele, mentés és korlátok, bolt-zónák, HUD (bolt-konyha, review) ---
(() => {
  const E = G;
  const sum = o => Object.values(o || {}).reduce((a, b) => a + b, 0);
  const clear = o => { for (const k of Object.keys(o)) delete o[k]; };
  const reset = () => { E.player.money = 500; clear(E.player.bag); clear(E.player.basket); clear(E.fridges); E.player.holding = ''; E.player.sitting = null; E.player.eating = null; E.player.inBed = false; E.player.inHouse = null; E.player.riding = null; E.player.ate = 0; E.navClear(); };
  const test = (name, f) => { let ok = false; try { reset(); ok = f() === true; } catch (e) { console.error(String(e)); } reset(); check('javítás: ' + name, ok); };
  const LS = ['cica.wallet', 'cica.bag', 'cica.fridge', 'cica.hand'];
  const clearLS = () => LS.forEach(k => global.localStorage.removeItem(k));

  test('kint, online: a kézben tartott étel E-re a szatyorba megy vissza, nem a szerverre (darabszám megmarad)', () => {
    const sent = [], oldWs = E.net.ws, oldOn = E.net.online, ld = E.localDropped.length;
    E.net.ws = { send: m => sent.push(m) }; E.net.online = true;
    try {
      E.player.bag.kifli = 2; E.player.holding = 'kifli';
      E.onUse();
      return sent.length === 0 && E.player.holding === '' && E.player.bag.kifli === 3 && E.localDropped.length === ld && /szatyor/i.test(E.hudMsg.text || '');
    } finally { E.net.ws = oldWs; E.net.online = oldOn; }
  });
  test('kint, offline: az étel sem kerül a földre, és a nem-étel tárgy letétele változatlan', () => {
    const ld = E.localDropped.length;
    E.player.holding = 'tojas'; E.onUse();
    const a = E.player.bag.tojas === 1 && E.localDropped.length === ld;
    E.player.holding = 'maci'; E.onUse();
    return a && E.player.holding === '' && E.localDropped.length === ld + 1;
  });
  test('controlsHint étellel a kézben nem „tárgy letétele”', () => {
    E.player.holding = 'kifli'; const a = E.controlsHint(); E.player.holding = 'maci'; const b = E.controlsHint();
    return !/tárgy letétele/.test(a) && /tárgy letétele/.test(b);
  });
  test('a kézben tartott étel mentődik és betöltődik; ismeretlen/nem étel nem', () => {
    clearLS();
    E.player.holding = 'tojas'; E.saveEconomy(); E.player.holding = ''; E.loadEconomy();
    const a = E.player.holding === 'tojas';
    global.localStorage.setItem('cica.hand', '"kavics"'); E.loadEconomy(); const b = E.player.holding === '';
    global.localStorage.setItem('cica.hand', '"maci"'); E.loadEconomy(); const c = E.player.holding === '';
    E.player.holding = 'virsli'; E.saveEconomy(); E.player.holding = ''; E.loadEconomy(); const d = E.player.holding === 'virsli';
    E.eatHeld(); E.player.holding = ''; E.loadEconomy();                 // az evés után mentve: nincs a kézben
    clearLS(); return a && b && c && d && E.player.holding === '';
  });
  test('loadEconomy: 1e300 és nem biztonságos egészek elvetve, korlátok (pénz ≤ 1e9, szatyor ≤ 99/fajta, hűtő ≤ 24)', () => {
    clearLS();
    global.localStorage.setItem('cica.wallet', '1e300'); E.loadEconomy(); const a = E.player.money === 500;
    global.localStorage.setItem('cica.wallet', '5000000000'); E.loadEconomy(); const b = E.player.money === 1e9;
    global.localStorage.setItem('cica.bag', '{"kifli":1e300,"tojas":5000,"repa":3}'); E.loadEconomy();
    const c = !('kifli' in E.player.bag) && E.player.bag.tojas === 99 && E.player.bag.repa === 3;
    global.localStorage.setItem('cica.fridge', '{"12":{"kifli":30,"tojas":9},"13":{"repa":1e300}}'); E.loadEconomy();
    const d = sum(E.fridges[12]) === 24 && !('13' in E.fridges);
    clearLS(); return a && b && c && d;
  });
  test('loadEconomy: a „__proto__” és nem számjegy hűtőkulcs nem szennyez', () => {
    clearLS();
    global.localStorage.setItem('cica.fridge', '{"__proto__":{"kifli":3},"abc":{"tojas":1},"7":{"uborka":2}}'); E.loadEconomy();
    const clean = ({}).kifli === undefined && E.fridges.kifli === undefined && Object.getPrototypeOf(E.fridges) === Object.prototype || Object.getPrototypeOf(E.fridges) === null;
    const keys = Object.keys(E.fridges);
    clearLS(); return clean && keys.length === 1 && keys[0] === '7' && E.fridges[7].uborka === 2;
  });
  test('HUD: szűk vásznon (360 px) a táskagomb nem lóg ki, a darabszám rajta van, nincs NaN/undefined', () => {
    const oldW = window.innerWidth, oldH = window.innerHeight, texts = [];
    try {
      window.innerWidth = 360; window.innerHeight = 200; E.resize();
      for (const k of ['kifli', 'tojas', 'croissant', 'repa', 'paradicsom', 'virsli', 'uborka']) E.player.bag[k] = 12;
      ctxStub.fillText = t => texts.push(String(t));
      E.drawHud();
      delete ctxStub.fillText;
      const b = E.ecoHudBox();
      return texts.some(t => /Ft/.test(t)) && texts.includes('TÁSKÁM ' + E.bagCount()) && E.bagCount() >= 84 && b.x >= 0 && b.x + b.w <= E.W && !texts.some(t => /NaN|undefined/.test(t));
    } finally { delete ctxStub.fillText; window.innerWidth = oldW; window.innerHeight = oldH; E.resize(); }
  });
  test('HUD: a boltban nincs külön „Kosár:” sor (a drawShop mutatja)', () => {
    const house = { ...E.housesIn(SP.x, SP.y, 4000).find(x => x.type === 'bolt') };
    E.enterHouse(house); E.basketAdd('kifli');
    const texts = []; ctxStub.fillText = t => texts.push(String(t));
    try { E.drawHud(); } finally { delete ctxStub.fillText; }
    return !texts.some(t => /^Kosár:/.test(t));
  });
  clearLS(); reset();
})();

// --- Oldal-helyes ülés, nagyobb asztalok és szobák (ülés-étterem-szövés, 1. feladat) ---
(() => {
  const E = G, P = E.player;
  const reset = () => { P.holding = ''; P.sitting = null; P.seat = null; P.eating = null; P.inBed = false; P.inHouse = null; P.riding = null; P.money = 500; E.showMsg(''); E.navClear(); };
  const test = (name, f) => { let ok = false; try { reset(); ok = f() === true; } catch (e) { console.error(String(e)); } reset(); check('ülés: ' + name, ok); };
  const base = E.housesIn(SP.x, SP.y, 4000).find(x => x.type === 'lakohaz');
  const TYPES = ['iskola', 'etterem', 'iroda', 'gyar', 'lakohaz'], SIZE = { iskola: [76, 40], etterem: [112, 64], iroda: [104, 56], gyar: [110, 70], lakohaz: [130, 73] };
  const layout = (type, rw, rh) => type === 'iskola' ? E.schoolLayout(rw, rh) : type === 'etterem' ? E.restaurantLayout(rw, rh) : type === 'lakohaz' ? E.homeLayout(rw, rh) : E.workLayout(rw, rh, type);
  const tables = (type, L) => type === 'iskola' ? L.desks : type === 'lakohaz' ? [L.kitchenTable] : L.tables;
  const enter = (type, seed = base.seed) => { E.enterHouse({ ...base, seed, type }); const r = P.inHouse, L = layout(type, r.rw, r.rh); r.occupied = []; return { r, L, T: tables(type, L) }; };
  const seeds = []; for (let i = 0; i < 300; i++) seeds.push(World.hash32(i, 78) >>> 0);
  const corners = type => type === 'lakohaz' ? [[620, 440], [720, 440], [620, 520], [720, 520]] : [[520, 380], [599, 380], [600, 380], [640, 380], [520, 480], [640, 480]];
  const sizes = type => corners(type).concat(seeds.map(s => { const { r } = enter(type, s); return [r.rw, r.rh]; }));
  const edge = (t, x, y) => Math.hypot(Math.max(0, Math.abs(x - t.x) - t.w / 2), Math.max(0, Math.abs(y - t.y) - t.h / 2));
  const at = (t, side, d) => side === 'n' ? [t.x, t.y - t.h / 2 - d] : side === 's' ? [t.x, t.y + t.h / 2 + d] : side === 'w' ? [t.x - t.w / 2 - d, t.y] : [t.x + t.w / 2 + d, t.y];
  const ov = (a, b) => Math.abs(a.x - b.x) < (a.w + b.w) / 2 && Math.abs(a.y - b.y) < (a.h + b.h) / 2;
  const SIDES = ['n', 's', 'w', 'e'];
  const standRow = () => E.factoryProducts(E.factoryKind(P.inHouse.house.seed)).length;   // a gyári menü „Felállok” sora

  test('nem-lakóházi szoba 520–640 × 380–480 (a teljes tartomány előfordul), a lakóház változatlan', () => ['iskola', 'etterem', 'iroda', 'gyar', 'bolt', 'lakohaz'].every(type => seeds.every(seed => {
    E.enterHouse({ ...base, seed, type }); const r = P.inHouse;
    return type === 'lakohaz' ? r.rw === 620 + ((seed >>> 3) % 101) && r.rh === 440 + ((seed >>> 11) % 81) : type === 'bolt' ? r.rw === 760 + ((seed >>> 3) % 61) && r.rh === 560 + ((seed >>> 11) % 41) : r.rw === 520 + ((seed >>> 3) % 121) && r.rh === 380 + ((seed >>> 11) % 101);
  })));
  test('az asztalok a spec szerinti méretűek; a gyár szövőszékei looms/tables/kind néven', () => {
    const g = E.workLayout(560, 400, 'gyar'), i = E.workLayout(560, 400, 'iroda');
    return TYPES.every(t => tables(t, layout(t, 640, 460)).every(z => z.w === SIZE[t][0] && z.h === SIZE[t][1])) && g.kind === 'gyar' && g.looms === g.tables && i.kind === 'iroda' && !i.looms;
  });
  test('minden asztal és minden ülőhely a falakon belül, átfedés nélkül, minden helyre le lehet ülni (300 seed + szélső méretek)', () => TYPES.every(type => sizes(type).every(([rw, rh]) => {
    const L = layout(type, rw, rh), T = tables(type, L), free = E.freeSeats(type, L, rw, rh, []);
    const solid = T.concat(type === 'iskola' ? [L.board] : type === 'lakohaz' ? [L.fridge, L.wardrobe, L.bed] : [], [{ ...L.exit, w: 52, h: 20 }]);
    for (let i = 0; i < solid.length; i++) {
      const z = solid[i]; if (z.x - z.w / 2 < 0 || z.y - z.h / 2 < 0 || z.x + z.w / 2 > rw || z.y + z.h / 2 > rh) return false;
      for (let j = i + 1; j < solid.length; j++) if (ov(z, solid[j])) return false;
    }
    if (free.length !== T.length * 4) return false;
    for (let i = 0; i < free.length; i++) {
      const s = free[i];
      if (s.x < 14 || s.y < 14 || s.x > rw - 14 || s.y > rh - 14 || solid.some(z => ov({ x: s.x, y: s.y, w: 20, h: 12 }, z))) return false;
      for (let j = i + 1; j < free.length; j++) if (Math.hypot(s.x - free[j].x, s.y - free[j].y) < 22) return false;
    }
    return true;
  })));
  test('seatsOf: négy oldal, az asztal szélétől 20 px, az asztal felé néz', () => {
    const t = { x: 200, y: 150, w: 112, h: 64 }, S = E.seatsOf(t);
    return S.map(s => s.side).join() === 'n,s,w,e' && S.every(s => Math.abs(edge(t, s.x, s.y) - 20) < 1e-9
      && Math.abs(Math.cos(s.face) - Math.sign(t.x - s.x)) < 1e-9 && Math.abs(Math.sin(s.face) - Math.sign(t.y - s.y)) < 1e-9);
  });
  test('placeAt: az asztalon belül, a saját oldalon; a megadott doboz sem lóg le', () => {
    const t = { x: 200, y: 150, w: 112, h: 64 };
    return SIDES.every(side => {
      const p = E.placeAt(t, side), q = E.placeAt(t, side, 43, 13), [sx, sy] = at(t, side, 20);
      return edge(t, p.x, p.y) === 0 && Math.hypot(p.x - sx, p.y - sy) < Math.hypot(t.x - sx, t.y - sy)
        && Math.abs(q.x - t.x) + 43 <= t.w / 2 && Math.abs(q.y - t.y) + 13 <= t.h / 2;
    });
  });
  test('pickSeat: a játékos oldalát adja; foglaltat kihagy; tele → null; 44 px-en túl → null', () => {
    const t = { x: 260, y: 190, w: 112, h: 64 }, pick = (x, y, occ) => E.pickSeat([t], 520, 380, x, y, occ);
    for (const side of SIDES) {
      for (const d of [2, 20, 43]) { const p = pick(...at(t, side, d), []); if (!p || p.table !== 0 || p.seat.side !== side) return false; }
      if (!pick(...at(t, side, 44)) || pick(...at(t, side, 44.5), [])) return false;
      const p = pick(...at(t, side, 20), [{ table: 0, side }]); if (!p || p.seat.side === side) return false;
      if (!pick(...at(t, side, 20), [{ table: 1, side }]) || pick(...at(t, side, 20), [{ table: 1, side }]).seat.side !== side) return false;
    }
    return pick(...at(t, 'n', 5), SIDES.map(side => ({ table: 0, side }))) === null && pick(NaN, 5) === null && E.pickSeat([], 520, 380, 1, 1, []) === null;
  });
  test('pickSeat: falon kívüli, falhoz közeli és másik asztalba lógó hely nem választható; másik asztal szabad helye igen', () => {
    const wall = { x: 60, y: 45, w: 76, h: 40 }, a = { x: 200, y: 190, w: 100, h: 60 }, b = { x: 310, y: 190, w: 100, h: 60 };
    const p = E.pickSeat([wall], 520, 380, 60, 20, []); if (!p || p.seat.side === 'n' || p.seat.side === 'w') return false;
    const f = E.freeSeats('etterem', { tables: [a, b] }, 520, 380, []);
    if (f.some(s => (s.table === 0 && s.side === 'e') || (s.table === 1 && s.side === 'w')) || f.length !== 6) return false;
    const q = E.pickSeat([a, b], 520, 380, 255, 150, SIDES.map(side => ({ table: 0, side })));
    return !!q && q.table === 1 && q.seat.side === 'n';
  });
  test('leülés: minden szobában, minden asztalnál a közeli oldalra ül; E felállít, a hely törlődik', () => TYPES.every(type => {
    const { r, T } = enter(type);
    return T.every((t, i) => SIDES.every(side => {
      const [x, y] = at(t, side, 12);
      P.ix = x; P.iy = y; P.holding = type === 'lakohaz' ? 'kifli' : ''; E.onUse();
      if (P.inHouse !== r || P.sitting !== (type === 'lakohaz' ? 'konyha' : i) || !P.seat || P.seat.side !== side) return false;
      if (P.ix !== P.seat.x || P.iy !== P.seat.y) return false;             // a játékos tényleg az ülőhelyen van
      if (type === 'lakohaz') { for (let k = 0; k < 70; k++) E.updateInterior(0.05); } else { if (type === 'etterem') P.meal.sel = E.MENU.length + 1; if (type === 'gyar') P.weave.sel = standRow(); E.onUse(); }
      return P.sitting === null && P.seat === null && !P.eating;
    }));
  }));
  test('minden hely foglalt → „Foglalt”, állva marad; távol az asztaltól nincs üzenet; ki-/belépés törli a helyet', () => TYPES.every(type => {
    const { r, T } = enter(type); r.occupied = T.flatMap((t, table) => SIDES.map(side => ({ table, side })));
    [P.ix, P.iy] = at(T[0], 'w', 10); P.holding = type === 'lakohaz' ? 'kifli' : ''; E.showMsg(''); E.onUse();
    if (P.sitting !== null || P.seat || P.eating || E.hudMsg.text !== 'Foglalt') return false;
    P.ix = 16; P.iy = r.rh / 2; E.showMsg(''); if (T.every(t => edge(t, P.ix, P.iy) > 44)) { E.onUse(); if (E.hudMsg.text === 'Foglalt') return false; }
    r.occupied = []; [P.ix, P.iy] = at(T[0], 'w', 10); E.onUse(); if (!P.seat) return false;
    E.leaveHouse(); if (P.seat || P.sitting !== null) return false;
    P.seat = E.seatsOf(T[0])[0]; enter(type); return P.seat === null;
  }));
  // rajzfigyelő: a transzformált (translate) pontok és a hibás számok
  const watch = f => {
    let bad = 0, n = 0; const tr = [], ops = ['fillRect', 'arc', 'ellipse', 'moveTo', 'lineTo', 'translate', 'scale', 'fillText', 'strokeRect'];
    for (const o of ops) ctxStub[o] = (...a) => { n++; if (a.some(v => typeof v === 'number' && !Number.isFinite(v))) bad++; if (o === 'translate') tr.push(a); };
    try { f(); } finally { for (const o of ops) delete ctxStub[o]; }
    return { bad, n, tr };
  };
  test('ülve minden szobatípus minden oldala NaN nélkül rajzolódik, a játékos az ülőhelyen', () => TYPES.every(type => {
    const { r, T } = enter(type);
    return T.every((t, i) => SIDES.every(side => {
      [P.ix, P.iy] = at(t, side, 12); P.holding = type === 'lakohaz' ? 'kifli' : ''; E.onUse(); const s = P.seat, V = E.roomView(r), ox = V.cx - r.rw / 2, oy = V.cy - r.rh / 2;
      const w = watch(() => E.drawInterior());
      P.sitting = null; P.seat = null; P.eating = null;
      return s.side === side && w.bad === 0 && w.n > 20 && w.tr.some(([x, y]) => { const d = E.seatDraw(t, side); return Math.abs(x - ox - d.x) < 1e-6 && Math.abs(y - oy - d.y) < 1e-6; });
    }));
  }));
  // --- 2. feladat: étterem-menü, rendelés, étel az asztalon ---
  const menuNames = ['limonade', 'palacsinta', 'salata', 'fagyi', 'husleves', 'ranthus'];
  const sitEt = (side = 's', ti = 0) => { const { r, T } = enter('etterem'); [P.ix, P.iy] = at(T[ti], side, 12); E.onUse(); return { r, T, t: T[ti] }; };
  const keyDown = k => listeners.keydown({ key: k, preventDefault() {} });
  const tick = secs => { for (let i = 0; i < Math.round(secs / 0.05); i++) E.updateInterior(0.05); };
  test('MENU: 6 tétel a megadott névvel és árral', () => E.MENU.map(m => m.name).join() === menuNames.join()
    && E.MENU.map(m => m.price).join() === '80,120,110,90,150,260' && E.MENU.every(m => m.label && m.name.length <= 12 && /^[a-z]+$/.test(m.name)));
  test('rendelés: levonja az árat, a tétel 2,5 mp múlva ready; menti a pénzt', () => {
    sitEt(); const r = E.orderDish('palacsinta');
    if (!r.ok || P.money !== 380 || P.meal.dishes.length !== 1 || P.meal.dishes[0].ready) return false;
    if (JSON.parse(localStorage.getItem('cica.wallet')) !== 380) return false;
    tick(2.3); if (P.meal.dishes[0].ready) return false;
    tick(0.4); return P.meal.dishes[0].ready === true;
  });
  test('kevés pénz: nem rendel, üzenet, a pénz változatlan, sosem negatív', () => {
    sitEt(); P.money = 100; const r = E.orderDish('ranthus');
    return !r.ok && r.msg === 'Nincs elég pénz: kell 260 Ft' && P.money === 100 && P.meal.dishes.length === 0 && !E.orderDish('husleves').ok && P.money === 100;
  });
  test('az 5. tétel: „Tele az asztal”, nincs levonás', () => {
    sitEt(); P.money = 1000; for (let i = 0; i < 4; i++) if (!E.orderDish('limonade').ok) return false;
    const r = E.orderDish('fagyi'); return !r.ok && r.msg === 'Tele az asztal' && P.money === 1000 - 320 && P.meal.dishes.length === 4;
  });
  test('eatDish: nincs ready → false; ready → 3 mp alatt eltűnik; a legrégebbi ready megy előbb', () => {
    sitEt(); if (E.eatDish()) return false;
    E.orderDish('fagyi'); tick(1); E.orderDish('salata'); if (E.eatDish()) return false;   // az első még nem kész
    tick(1.6); if (!P.meal.dishes[0].ready || P.meal.dishes[1].ready) return false;
    if (!E.eatDish() || !P.meal.eating) return false;
    tick(1.5); if (P.meal.dishes.length !== 2) return false;
    tick(1.6); return P.meal.dishes.length === 1 && P.meal.dishes[0].name === 'salata' && !P.meal.eating && P.sitting !== null;
  });
  test('Felállok / belépés / kilépés: a meal üres, a játékos áll', () => {
    sitEt(); E.orderDish('fagyi'); P.meal.sel = 7; E.onUse();
    if (P.sitting !== null || P.seat || P.meal.dishes.length || P.meal.sel !== 0 || P.meal.eating) return false;
    sitEt(); E.orderDish('fagyi'); E.enterHouse({ ...base, type: 'etterem' }); if (P.meal.dishes.length) return false;
    sitEt(); E.orderDish('fagyi'); E.leaveHouse(); return P.meal.dishes.length === 0 && P.meal.eating === null;
  });
  test('ülve a fel/le nyíl a menüt váltja (körbeér), a játékost nem mozdítja', () => {
    sitEt(); const x = P.ix, y = P.iy; P.meal.sel = 0;
    keyDown('ArrowDown'); keyDown('ArrowDown'); if (P.meal.sel !== 2) return false;
    keyDown('ArrowUp'); keyDown('ArrowUp'); keyDown('ArrowUp'); if (P.meal.sel !== E.MENU.length + 1) return false;
    E.keys.ArrowLeft = true; E.keys.ArrowDown = true; tick(1); E.keys.ArrowLeft = false; E.keys.ArrowDown = false;
    return P.ix === x && P.iy === y;
  });
  test('állva a nyíl nem nyúl a menühöz', () => { enter('etterem'); const s = P.meal.sel; keyDown('ArrowDown'); return P.meal.sel === s; });
  test('E a kiválasztott sort erősíti meg: rendelés, Eszem, Felállok', () => {
    sitEt(); P.meal.sel = 2; E.onUse(); if (P.meal.dishes.length !== 1 || P.meal.dishes[0].name !== 'salata' || P.money !== 390) return false;
    P.meal.sel = E.MENU.length; E.onUse(); if (P.meal.eating) return false;       // még nem kész
    tick(2.6); E.onUse(); if (!P.meal.eating) return false;
    P.meal.sel = E.MENU.length + 1; E.onUse(); return P.sitting === null;
  });
  test('a menüsor koppintása választ és megerősít; a panelen kívüli koppintás nem mozdít', () => {
    sitEt(); const M = E.menuLayout(E.W, E.H), row = M.rows[4];
    E.handleTap(row.x + row.w / 2, row.y + row.h / 2); if (P.meal.sel !== 4 || P.meal.dishes.length !== 1 || P.meal.dishes[0].name !== 'husleves') return false;
    const x = P.ix, y = P.iy; E.handleTap(E.W - 3, E.H - 3); tick(0.5);
    if (E.nav.goal || P.ix !== x || P.iy !== y || P.sitting === null) return false;
    const last = M.rows[M.rows.length - 1]; E.handleTap(last.x + 4, last.y + 4);
    return P.sitting === null;
  });
  test('az ételek a játékos oldalán az asztalon belül maradnak (4 tétel, mind a 4 oldal, 6 étel)', () => {
    const t = { x: 200, y: 150, w: 112, h: 64 };
    return SIDES.every(side => {
      let ok = true, n = 0;
      const pt = (x, y) => { n++; if (x < t.x - t.w / 2 || x > t.x + t.w / 2 || y < t.y - t.h / 2 || y > t.y + t.h / 2) ok = false; };
      ctxStub.fillRect = ctxStub.strokeRect = (x, y, w, h) => { pt(x, y); pt(x + w, y + h); };
      ctxStub.moveTo = ctxStub.lineTo = pt; ctxStub.ellipse = (x, y, a, b) => { pt(x - a, y - b); pt(x + a, y + b); }; ctxStub.arc = (x, y, rr) => { pt(x - rr, y - rr); pt(x + rr, y + rr); };
      try { E.dishSpots(t, side, 4).forEach((p, i) => E.drawDish(p.x, p.y, menuNames[i])); E.dishSpots(t, side, 4).forEach(p => menuNames.forEach(nm => E.drawDish(p.x, p.y, nm))); }
      finally { for (const o of ['fillRect', 'strokeRect', 'moveTo', 'lineTo', 'ellipse', 'arc']) delete ctxStub[o]; }
      return ok && n > 50;
    });
  });
  test('drawDish ≤ 30 px széles, NaN-mentes minden tételre', () => menuNames.every(nm => {
    let minX = Infinity, maxX = -Infinity, bad = 0;
    const pt = x => { minX = Math.min(minX, x); maxX = Math.max(maxX, x); if (!Number.isFinite(x)) bad++; };
    ctxStub.fillRect = ctxStub.strokeRect = (x, y, w) => { pt(x); pt(x + w); bad += [x, y, w].some(v => !Number.isFinite(v)); };
    ctxStub.moveTo = ctxStub.lineTo = (x, y) => { pt(x); bad += !Number.isFinite(y); }; ctxStub.ellipse = (x, y, a) => { pt(x - a); pt(x + a); }; ctxStub.arc = (x, y, rr) => { pt(x - rr); pt(x + rr); };
    try { E.drawDish(100, 100, nm); } finally { for (const o of ['fillRect', 'strokeRect', 'moveTo', 'lineTo', 'ellipse', 'arc']) delete ctxStub[o]; }
    return maxX - minX <= 30 && maxX > minX && !bad;
  }));
  test('a menü-panel és az ételek rajza NaN nélkül, kis képernyőn is a vásznon belül', () => {
    try {
      for (const [w, h] of [[800, 360], [480, 320], [1280, 720]]) {
        window.innerWidth = w; window.innerHeight = h; E.resize();
        for (const side of SIDES) {
          sitEt(side); P.money = 1000; for (const nm of menuNames.slice(0, 4)) E.orderDish(nm); tick(2.6); E.eatDish(); tick(1);
          const wt = watch(() => E.drawInterior()); if (wt.bad || wt.n < 50) return false;
          const M = E.menuLayout(E.W, E.H);
          if (!M.rows.every(rw => rw.x >= 0 && rw.y >= 0 && rw.x + rw.w <= E.W && rw.y + rw.h <= E.H && rw.h >= 10 && Number.isFinite(rw.w))) return false;
        }
      }
      return true;
    } finally { window.innerWidth = 1280; window.innerHeight = 720; E.resize(); }
  });
  test('iskola/iroda ülése változatlan: E feláll, nincs meal-tétel', () => ['iskola', 'iroda'].every(type => {
    const { T } = enter(type); [P.ix, P.iy] = at(T[0], 's', 12); E.onUse(); if (P.sitting !== 0) return false;
    if (type === 'iskola') { if (!P.quiz || P.quiz.sel !== 3) return false; E.onUse(); return P.sitting === null && P.quiz === null; }   // az iskolában a FELÁLLOK soron indul: a második E feláll
    keyDown('ArrowDown'); if (P.meal.sel !== 0) return false; E.onUse(); return P.sitting === null;
  }));
  // --- javítások: menüpanel kis képernyőn, E-súgó, ülőhely-választás, tábla-zóna ---
  test('menüpanel: az ülőhely és az asztal-pont a panelen kívül marad (568×320, 667×375, 740×360; 40 seed, minden asztal)', () => {
    try {
      for (const [w, h] of [[568, 320], [667, 375], [740, 360]]) {
        window.innerWidth = w; window.innerHeight = h; E.resize();
        for (const type of ['etterem', 'gyar']) for (let seed = 1; seed <= 40; seed++) {
          const { r, T } = enter(type, seed * 7919);
          for (let ti = 0; ti < T.length; ti++) for (const side of ['s', 'n']) {
            P.sitting = null; P.seat = null; P.inHouse = r;
            [P.ix, P.iy] = at(T[ti], side, 12); E.onUse(); if (P.sitting === null) continue;
            const M = E.menuLayout(E.W, E.H), V = E.roomView(r), s = P.seat, pa = E.placeAt(T[P.sitting], s.side);
            for (const [px, py] of [[s.x, s.y], [pa.x, pa.y]]) {
              const sx = V.cx + (px - r.rw / 2) * V.k, sy = V.cy + (py - r.rh / 2) * V.k;
              if (sx >= M.x - 2 && sx <= M.x + M.w + 2 && sy >= M.y - 2 && sy <= M.y + M.h + 2) return false;
            }
          }
        }
      }
      return true;
    } finally { window.innerWidth = 1280; window.innerHeight = 720; E.resize(); P.sitting = null; P.seat = null; }
  });
  test('E-súgó: ülve étteremben/gyárban „kiválasztott sor”, állva „kijárat”', () => {
    const texts = f => { const out = []; ctxStub.fillText = t => out.push(String(t)); try { f(); } finally { delete ctxStub.fillText; } return out; };
    sitEt(); let t = texts(() => E.drawInterior());
    if (!t.some(x => x.includes('E: kiválasztott sor')) || t.some(x => x.includes('/ kijárat'))) return false;
    P.sitting = null; P.seat = null; t = texts(() => E.drawInterior());
    return t.some(x => x.includes('kijárat')) && !t.some(x => x.includes('kiválasztott sor'));
  });
  test('ülés után a menü a „Felállok” soron áll: az első E nem költ pénzt, a második feláll', () => {
    sitEt(); if (P.meal.sel !== E.MENU.length + 1) return false;
    const m = P.money; E.onUse(); return P.sitting === null && P.money === m && P.meal.dishes.length === 0;
  });
  test('ülés után a szövés-menü is a „Felállok” soron áll', () => { enter('gyar'); const { T } = enter('gyar'); [P.ix, P.iy] = at(T[0], 's', 12); E.onUse(); const ok = P.sitting === 0 && P.weave.sel === standRow(); E.onUse(); return ok && P.sitting === null && P.weave.kind === null; });
  test('menü-nyíl: a lenyomva tartott (e.repeat) billentyű nem lép', () => {
    sitEt(); const s = P.meal.sel; listeners.keydown({ key: 'ArrowUp', repeat: true, preventDefault() {} }); if (P.meal.sel !== s) return false;
    listeners.keyup({ key: 'ArrowUp' }); keyDown('ArrowUp'); return P.meal.sel === s - 1;
  });
  test('iskola: a felső középső pad északi oldalára 26–40 px-ről is le lehet ülni; a tábla közelében új matek', () => {
    const { r, L, T } = enter('iskola'); const d = T[1];
    for (const dd of [26, 30, 35, 40]) {
      P.sitting = null; P.seat = null; [P.ix, P.iy] = at(d, 'n', dd); E.onUse(); if (P.sitting === null || P.seat.side !== 'n') return false;
    }
    P.sitting = null; P.seat = null; const before = P.schoolMath; [P.ix, P.iy] = [L.board.x, L.board.y + L.board.h / 2 + 3]; E.onUse();
    return P.sitting === null && P.schoolMath !== before;
  });
  test('pickSeat: ha a saját oldal foglalt, a szemközti nem nyer, amíg szabad Ny/K hely van', () => {
    const t = { x: 260, y: 190, w: 104, h: 56 }, occ = [{ table: 0, side: 's' }];
    const p = E.pickSeat([t], 520, 380, t.x, t.y + t.h / 2 + 30, occ); if (!p || (p.seat.side !== 'w' && p.seat.side !== 'e')) return false;
    const q = E.pickSeat([t], 520, 380, t.x, t.y + t.h / 2 + 30, occ); if (q.seat.side !== p.seat.side) return false;
    const o = E.pickSeat([t], 520, 380, t.x + 3, t.y + t.h / 2 + 30, [{ table: 0, side: 's' }, { table: 0, side: 'w' }, { table: 0, side: 'e' }]);
    return !!o && o.seat.side === 'n';          // nincs más szabad: a szemközti még mindig jobb a semminél
  });
  // --- gyár: fajták (ruha / játék / telefon), termékek, gyártás ---
  const SPEC = {                                         // a tervezet szerinti [idő mp, bér Ft, felirat]
    ruha: { zokni: [12, 30, 'ZOKNI'], sapka: [15, 40, 'SAPKA'], kesztyu: [18, 50, 'KESZTYŰ'], pulover: [24, 70, 'PULÓVER'], nadrag: [28, 85, 'NADRÁG'], kabat: [36, 120, 'KABÁT'] },
    jatek: { kocka: [10, 25, 'ÉPÍTŐKOCKA'], plusz: [16, 45, 'PLÜSS'], kisauto: [22, 65, 'KISAUTÓ'], baba: [30, 100, 'DIVATBABA'], nintendo: [38, 140, 'NINTENDO'] },
    telefon: { fejhallgato: [14, 45, 'FEJHALLGATÓ'], okosora: [22, 75, 'OKOSÓRA'], telefon: [34, 130, 'TELEFON'], tablet: [42, 160, 'TABLET'] },
  };
  const FK = Object.keys(SPEC), gySeed = k => seeds.find(s => E.factoryKind(s) === k);
  const sitGy = (side = 's', ti = 0, kind = 'ruha') => { const { r, T } = enter('gyar', gySeed(kind)); [P.ix, P.iy] = at(T[ti], side, 12); E.onUse(); return { r, T, t: T[ti] }; };
  const WK = FK.flatMap(k => Object.keys(SPEC[k]));
  test('PRODUCTS a spec szerint (sorrend, idő, bér, NAGYBETŰS felirat), nincs szvetter; player.weave alapállapot', () => JSON.stringify(Object.keys(E.PRODUCTS)) === JSON.stringify(FK)
    && FK.every(k => JSON.stringify(E.factoryProducts(k)) === JSON.stringify(Object.keys(SPEC[k])) && Object.keys(SPEC[k]).every(n => { const d = E.PRODUCTS[k][n]; return JSON.stringify([d.time, d.pay, d.label]) === JSON.stringify(SPEC[k][n]); }))
    && !WK.includes('szvetter') && !('WEAVE' in E) && P.weave.kind === null && P.weave.sel === 0 && P.weave.t === 0 && P.weave.done === 0);
  test('factoryKind: determinisztikus, 300 seedből mindhárom fajta ≥ 20%; ismeretlen fajtának nincs terméke', () => {
    const n = {}; for (const s of seeds) { const k = E.factoryKind(s); if (k !== E.factoryKind(s)) return false; n[k] = (n[k] || 0) + 1; }
    return Object.keys(n).length === 3 && FK.every(k => n[k] >= 60) && ['x', '__proto__', 'constructor', undefined].every(k => E.factoryProducts(k).length === 0);
  });
  test('startWeave csak a saját gyár termékét indítja; gyáron kívül semmit', () => {
    for (const k of FK) {
      sitGy('s', 0, k);
      for (const n of [...WK.filter(n => !(n in SPEC[k])), 'szvetter', '__proto__', 'constructor', 'toString', '', null, undefined]) if (E.startWeave(n).ok || P.weave.kind !== null) return false;
      for (const n of Object.keys(SPEC[k])) { if (!E.startWeave(n).ok || P.weave.kind !== n) return false; P.weave.kind = null; }
    }
    enter('iroda', gySeed('ruha')); if (E.startWeave('zokni').ok) return false;
    P.inHouse = null; return !E.startWeave('zokni').ok && P.weave.kind === null;
  });
  test('minden termék: az idő leteltével pontosan egyszer fizet, done++', () => FK.every(k => {
    sitGy('s', 0, k);
    return Object.keys(SPEC[k]).every((n, i) => {
      const m0 = P.money, [time, pay] = SPEC[k][n]; P.weave.sel = i; E.onUse();
      E.weaveTick(time - 0.1); if (P.money !== m0 || P.weave.done !== i || P.weave.kind !== n) return false;
      E.weaveTick(0.2); if (P.money !== m0 + pay || P.weave.done !== i + 1 || P.weave.kind !== null) return false;
      E.weaveTick(100); return P.money === m0 + pay && P.weave.done === i + 1;
    });
  }));
  test('done: felállás után megmarad, a félkész nem számít bele; kilépéskor és belépéskor nulla', () => {
    const { T } = sitGy(); E.startWeave('zokni'); tick(12.5); E.startWeave('zokni'); tick(3); P.weave.sel = standRow(); E.onUse();
    if (P.sitting !== null || P.weave.done !== 1) return false;
    [P.ix, P.iy] = at(T[0], 's', 12); E.onUse(); if (P.sitting !== 0 || P.weave.done !== 1) return false;
    E.leaveHouse(); if (P.weave.done !== 0) return false;
    P.weave.done = 5; enter('gyar'); return P.weave.done === 0;
  });
  test('a gyári menü sorai = termékek + Felállok (minden fajta), kis telefonon is ≥ 24 px és kifér; minden sor koppintható', () => {
    try {
      for (const [w, h] of [[1280, 720], [568, 320]]) {
        window.innerWidth = w; window.innerHeight = h; E.resize();
        for (const k of FK) {
          const N = Object.keys(SPEC[k]); sitGy('s', 0, k);
          const R = E.menuLayout(E.W, E.H).rows, z = R[R.length - 1];
          if (R.length !== N.length + 1 || R.some(q => q.h < 24) || z.y + z.h > E.H) return false;
          for (let i = 0; i < N.length; i++) { E.handleTap(R[i].x + 20, R[i].y + R[i].h / 2); if (P.weave.sel !== i || P.weave.kind !== N[i]) return false; P.weave.kind = null; }
          E.handleTap(z.x + 20, z.y + z.h / 2); if (P.sitting !== null) return false;
        }
      }
      return true;
    } finally { window.innerWidth = 1280; window.innerHeight = 720; E.resize(); }
  });
  test('a menü-rajz a saját gyár termékeit írja ki', () => FK.every(k => {
    const out = []; sitGy('s', 0, k); ctxStub.fillText = t => out.push(String(t));
    try { E.drawInterior(); } finally { delete ctxStub.fillText; }
    return FK.every(o => Object.values(SPEC[o]).every(([, , label]) => out.some(t => t === label) === (o === k)));
  }));
  // --- ikonok, gép-rajz, táblák, dolgozók ---
  // minden rajzolt pont befoglaló doboza + a hibás (NaN) számok és a kitöltő színek
  const extents = f => {
    const e = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity, bad: 0, n: 0, cols: new Set(), texts: [] }, ops = {};
    const pt = (x, y) => { e.n++; if (!Number.isFinite(x) || !Number.isFinite(y)) e.bad++; e.x0 = Math.min(e.x0, x); e.y0 = Math.min(e.y0, y); e.x1 = Math.max(e.x1, x); e.y1 = Math.max(e.y1, y); };
    ops.fillRect = ops.strokeRect = ops.rect = (x, y, w, h) => { pt(x, y); pt(x + w, y + h); };
    ops.moveTo = ops.lineTo = pt; ops.quadraticCurveTo = (a, b, x, y) => { pt(a, b); pt(x, y); };
    ops.arc = (x, y, r) => { pt(x - r, y - r); pt(x + r, y + r); }; ops.ellipse = (x, y, a, b) => { pt(x - a, y - b); pt(x + a, y + b); };
    ops.fill = () => e.cols.add(ctxStub.fillStyle); ops.fillText = (t, x, y) => { pt(x, y); e.texts.push(String(t)); };
    Object.assign(ctxStub, ops); try { f(); } finally { for (const o of Object.keys(ops)) delete ctxStub[o]; }
    return e;
  };
  test('drawProductIcon: mind a 15 termék rajzol, véges, a méret 1,5-szeresén belül; ismeretlen névre semmit', () => WK.length === 15 && WK.every(n => [18, 40, 80].every(sz => {
    const e = extents(() => E.drawProductIcon(n, 300, 200, sz)), m = sz * 0.75;
    return e.n > 6 && !e.bad && e.x0 >= 300 - m && e.x1 <= 300 + m && e.y0 >= 200 - m && e.y1 <= 200 + m && Math.max(e.x1 - e.x0, e.y1 - e.y0) >= sz * 0.8;
  })) && ['szvetter', '__proto__', 'constructor', null, undefined].every(n => extents(() => E.drawProductIcon(n, 0, 0, 20)).n === 0));
  test('drawProductIcon: a 15 rajz páronként különböző', () => new Set(WK.map(n => { const l = []; ctxStub.moveTo = ctxStub.lineTo = ctxStub.fillRect = ctxStub.quadraticCurveTo = ctxStub.arc = (...a) => l.push(a.join()); try { E.drawProductIcon(n, 0, 0, 20); } finally { for (const o of ['moveTo', 'lineTo', 'fillRect', 'quadraticCurveTo', 'arc']) delete ctxStub[o]; } return l.join('|'); })).size === 15);
  test('drawLoom: minden termék, p = 0 / 0,5 / 1, egész és fél asztalon is hibátlan és az asztalon belül marad; üres gép is', () => [...WK, null].every(n => [0, 0.5, 1].every(pr => [110, 51].every(w => [0, 3, 120].every(done => {
    const e = extents(() => E.drawLoom(200, 150, w, 70, n, pr, 2.2, { done, last: done ? 'zokni' : null }));
    return !e.bad && e.n > 6 && e.x0 >= 200 - w / 2 - 0.5 && e.x1 <= 200 + w / 2 + 0.5 && e.y0 >= 115 - 0.5 && e.y1 <= 185.5;
  })))));
  test('drawLoom: a termék ikonja a haladással alulról teljesedik (a kivágás magassága p-vel arányos)', () => WK.every(n => {
    const cut = pr => { let h = 0; ctxStub.rect = (x, y, w, hh) => { h = hh; }; try { E.drawLoom(200, 150, 110, 70, n, pr, 1); } finally { delete ctxStub.rect; } return h; };
    const full = cut(1); return cut(0) === 0 && full > 25 && Math.abs(cut(0.5) - full / 2) < 0.01;
  }));
  test('a gépen és a panelen is ott a „N DARAB KÉSZ” számláló; nulla darabnál nincs', () => FK.every(k => {
    const { r } = sitGy('s', 0, k), n = Object.keys(SPEC[k])[1]; r.occupied = undefined;
    const cnt = () => extents(() => E.drawInterior()).texts.filter(t => /KÉSZ$/.test(t));
    if (cnt().length !== 0) return false;
    for (let i = 0; i < 2; i++) { E.startWeave(n); E.weaveTick(SPEC[k][n][0] + 0.1); }
    return P.weave.done === 2 && P.weave.last === n && cnt().includes('2 DARAB KÉSZ') && extents(() => E.drawWork(0, 0, 560, 400, 'gyar', [])).texts.includes('2 DARAB KÉSZ');
  }));
  const FL = { ruha: 'RUHAGYÁR', jatek: 'JÁTÉKGYÁR', telefon: 'TELEFONGYÁR' };
  test('külső tábla és belső fejléc: RUHAGYÁR / JÁTÉKGYÁR / TELEFONGYÁR a gyár seedjéből; más típus változatlan', () => seeds.slice(0, 60).every(seed => {
    const want = FL[E.factoryKind(seed)], h = { x: 0, y: 0, w: 140, h: 100, height: 86, type: 'gyar', roofType: 'lapos', seed, wall: '#8a8f98', roof: '#8a3b2e', door: { x: 0, y: 66 }, town: { rx: 0, ry: 0 } };
    if (E.houseSign('gyar', seed).label !== want || E.roomFor('gyar', seed).label !== want || E.houseSign('bolt', seed).label !== 'Bolt') return false;
    if (extents(() => E.drawHouse(h)).texts.join() !== want) return false;
    enter('gyar', seed); const t = extents(() => E.drawInterior()).texts; return t.includes(want) && !t.includes('Gyár');
  }));
  test('a dolgozók a saját gyáruk termékeit készítik, és a gépük azt rajzolja', () => FK.every(k => {
    enter('gyar', gySeed(k)); const r = P.inHouse, N = E.roomNpcs(r, 5); if (!N.length || !N.every(n => n.item in SPEC[k])) return false;
    const cols = extents(() => E.drawWork(0, 0, r.rw, r.rh, 'gyar', N)).cols;
    return N.every(n => [...extents(() => E.drawProductIcon(n.item, 0, 0, 20)).cols].every(c => cols.has(c)));
  }));
  test('gyári menü telefonon (568×320, 667×375): sorok ≥ 24 px, ikon + név + „+N Ft” egymást nem fedve, a sorban', () => {
    const fw = t => { const px = +(/(\d+)px/.exec(String(ctxStub.font)) || [0, 14])[1]; return { width: String(t).length * px * 0.68 }; };
    try {
      for (const [w, h] of [[568, 320], [667, 375], [1280, 720]]) {
        window.innerWidth = w; window.innerHeight = h; E.resize();
        for (const k of FK) for (const done of [0, 25]) {
          sitGy('s', 0, k); P.weave.done = done; P.weave.last = null; const M = E.menuLayout(E.W, E.H), T = [], IC = [];
          ctxStub.measureText = fw; ctxStub.fillText = (t, x, y, mw) => { const tw = Math.min(fw(t).width, mw || Infinity); T.push({ t, l: ctxStub.textAlign === 'right' ? x - tw : x, r: ctxStub.textAlign === 'right' ? x : x + tw, y, squeeze: fw(t).width / tw }); };
          try { E.drawMenuPanel(); } finally { delete ctxStub.measureText; delete ctxStub.fillText; }
          const e = extents(() => E.drawMenuPanel()); if (e.bad || e.x0 < M.x - 0.5 || e.x1 > M.x + M.w + 0.5 || e.y1 > M.y + M.h + 0.5 || M.y + M.h > E.H) return false;
          for (const q of M.rows) {
            const row = T.filter(z => z.y > q.y && z.y < q.y + q.h).sort((a, b) => a.l - b.l), d = Object.values(SPEC[k])[q.i];
            if (q.h < 24 || row.some(z => z.l < q.x || z.r > q.x + q.w || z.squeeze > 1.2)) return false;
            if (d && (row.length !== 2 || row[0].t !== d[2] || row[1].t !== `+${d[1]} Ft` || row[0].r > row[1].l || row[0].l < q.x + q.h - 2)) return false;
          }
          const head = T.filter(z => z.y < M.y + M.headH).sort((a, b) => a.l - b.l); if (head.length !== (done ? 2 : 1) || head.some(z => z.r > M.x + M.w || z.squeeze > 1.2) || (done && head[0].r > head[1].l)) return false;
          const V = E.roomView(P.inHouse); if (V.cx - P.inHouse.rw / 2 * V.k < M.x + M.w) return false;   // a szoba (a gépekkel) a panel mellett
        }
      }
      return true;
    } finally { window.innerWidth = 1280; window.innerHeight = 720; E.resize(); }
  });
  test('gyárban ülve menü van (fel/le nyíl körbeér: 6 ruha + Felállok), állva nincs', () => {
    enter('gyar'); if (E.menuActive()) return false;
    sitGy(); if (!E.menuActive() || P.sitting !== 0) return false;
    if (P.weave.sel !== 6) return false;
    keyDown('ArrowDown'); if (P.weave.sel !== 0) return false;
    keyDown('ArrowUp'); return P.weave.sel === 6 && E.menuLayout(E.W, E.H).rows.length === 7;
  });
  test('szövés: zokni 12 mp alatt kész, pontosan +30 Ft, a gép újra szabad', () => {
    sitGy(); P.weave.sel = 0; const m0 = P.money; E.onUse();
    if (P.weave.kind !== 'zokni' || P.sitting === null) return false;
    tick(11.5); if (P.weave.kind !== 'zokni' || P.money !== m0) return false;
    tick(1); return P.weave.kind === null && P.money === m0 + 30 && P.weave.t === 0 && P.sitting === 0;
  });
  test('pulóver 24 mp / +70 Ft, kabát 36 mp / +120 Ft', () => {
    sitGy(); P.weave.sel = 0; const m0 = P.money;
    P.weave.sel = 3; E.onUse(); tick(23.5); if (P.money !== m0) return false; tick(1); if (P.money !== m0 + 70) return false;
    P.weave.sel = 5; E.onUse(); tick(35.5); if (P.money !== m0 + 70) return false; tick(1); return P.money === m0 + 190;
  });
  test('egyszerre egy szövés: a második indítás nem fut, nincs dupla fizetés', () => {
    sitGy(); P.weave.sel = 0; const m0 = P.money; E.onUse(); P.weave.sel = 2; E.onUse(); if (P.weave.kind !== 'zokni') return false;
    const r = E.startWeave('pulover'); if (r.ok) return false;
    tick(12.5); return P.money === m0 + 30 && P.weave.kind === null;
  });
  test('félkész darab felálláskor elvész (üzenet), nincs fizetés', () => {
    sitGy(); P.weave.sel = 0; const m0 = P.money; E.onUse(); tick(6); E.showMsg('');
    P.weave.sel = standRow(); E.onUse();
    return P.sitting === null && P.weave.kind === null && P.weave.t === 0 && P.money === m0 && /elveszett/i.test(E.hudMsg.text);
  });
  test('belépés/kilépés alapállapot; kilépéskor a félkész elvész', () => {
    sitGy(); P.weave.sel = 2; E.onUse(); tick(3); E.leaveHouse();
    if (P.weave.kind !== null || P.weave.sel !== 0 || P.weave.t !== 0) return false;
    enter('gyar'); return P.weave.kind === null && P.weave.sel === 0;
  });
  test('ülve a nyíl nem mozdít (vízszintesen sem), szövés közben sem', () => {
    sitGy(); P.weave.sel = 0; E.onUse(); const x = P.ix, y = P.iy;
    E.keys.ArrowLeft = true; E.keys.ArrowRight = true; tick(1); E.keys.ArrowLeft = false; E.keys.ArrowRight = false;
    return P.ix === x && P.iy === y;
  });
  test('saveEconomy hívódik fizetéskor (localStorage-ban az új pénz)', () => {
    sitGy(); P.weave.sel = 0; global.localStorage.setItem('cica.wallet', '1'); E.onUse(); tick(12.5);
    return global.localStorage.getItem('cica.wallet') === String(P.money);
  });
  test('a menüsor koppintása szövést indít', () => {
    sitGy(); const M = E.menuLayout(E.W, E.H), q = M.rows[1];
    E.handleTap(q.x + q.w / 2, q.y + q.h / 2); return P.weave.kind === 'sapka';
  });
  test('az iroda nem szövőszék: ott nincs menü, E feláll', () => {
    const { T } = enter('iroda'); [P.ix, P.iy] = at(T[0], 's', 12); E.onUse(); if (E.menuActive()) return false;
    E.onUse(); return P.sitting === null;
  });
  test('NaN/negatív dt ártalmatlan, a pénz sosem negatív', () => {
    sitGy(); P.weave.sel = 0; E.onUse(); E.weaveTick(NaN); E.weaveTick(-5); E.weaveTick(Infinity); tick(0.5);
    return P.money >= 0 && Number.isFinite(P.weave.t) && P.weave.kind === 'zokni';
  });
  test('rajz: minden fázisban, minden darab, minden oldal, kis képernyőn is NaN-mentes', () => {
    try {
      for (const [w, h] of [[1280, 720], [480, 320]]) {
        window.innerWidth = w; window.innerHeight = h; E.resize();
        for (const side of SIDES) for (const k of FK) for (const [i, n] of Object.keys(SPEC[k]).entries()) {
          sitGy(side, i % 3, k); P.weave.sel = i; E.onUse(); if (P.weave.kind !== n) return false;
          for (const secs of [0, 3, 8, 14, 20, 29]) {
            P.weave.t = Math.min(secs, SPEC[k][n][0] * 0.999); const wt = watch(() => E.drawInterior()); if (wt.bad || wt.n < 50) return false;
          }
        }
        const lm = watch(() => { for (const k of WK) for (const pr of [0, 0.01, 0.5, 1, 7, -1, NaN]) E.drawLoom(200, 150, 110, 70, k, pr, 3.3); E.drawLoom(200, 150, 110, 70, null, 0, 0); });
        if (lm.bad) return false;
      }
      return true;
    } finally { window.innerWidth = 1280; window.innerHeight = 720; E.resize(); }
  });
  test('drawLoom az asztal (w×h) határain belül marad', () => WK.every(k => [0.1, 0.6, 1].every(pr => {
    const t = { x: 200, y: 150, w: 110, h: 70 }; let ok = true, n = 0;
    const pt = (x, y) => { n++; if (x < t.x - t.w / 2 - 0.5 || x > t.x + t.w / 2 + 0.5 || y < t.y - t.h / 2 - 0.5 || y > t.y + t.h / 2 + 0.5) ok = false; };
    ctxStub.fillRect = ctxStub.strokeRect = (x, y, w, h) => { pt(x, y); pt(x + w, y + h); }; ctxStub.moveTo = ctxStub.lineTo = pt;
    try { E.drawLoom(t.x, t.y, t.w, t.h, k, pr, 1.7); } finally { delete ctxStub.fillRect; delete ctxStub.strokeRect; delete ctxStub.moveTo; delete ctxStub.lineTo; }
    return ok && n > 20;
  })));
  test('kis képernyőn minden szoba kifér (fejléccel), a koppintás a látott pontra visz', () => {
    try {
      for (const [w, h] of [[800, 360], [667, 375], [480, 320], [1280, 720]]) {
        window.innerWidth = w; window.innerHeight = h; E.resize();
        for (const type of [...TYPES, 'bolt']) for (const seed of seeds.slice(0, 20)) {
          E.enterHouse({ ...base, seed, type }); const r = P.inHouse, k = E.roomScale(r);
          if (!(k > 0 && k <= 1 && r.rw * k <= E.W && r.rh * k <= E.H)) return false;
          if (type !== 'lakohaz' && E.H / 2 - (r.rh / 2 + 30) * k < 0) return false;    // a szoba neve sem lóg ki
          const w0 = watch(() => E.drawInterior()); if (w0.bad) return false;
          const gx = r.rw * 0.3, gy = r.rh * 0.7;
          E.handleTap(E.W / 2 + (gx - r.rw / 2) * k, E.H / 2 + (gy - r.rh / 2) * k);
          if (Math.hypot(E.nav.goal.x - gx, E.nav.goal.y - gy) > 0.01) return false;
        }
      }
      return true;
    } finally { window.innerWidth = 1280; window.innerHeight = 720; E.resize(); }
  });
  // --- 4. feladat: NPC-k a szobákban ---
  const NT = ['iskola', 'etterem', 'bolt', 'iroda', 'gyar'], TS = [0, 0.7, 3.3, 8, 17.9, 42, 123.4, 1e4 + 0.5, 1.77e9];
  const npcRoom = (type, seed = base.seed) => { E.enterHouse({ ...base, seed, type, home: false }); return P.inHouse; };   // itt az NPC-k helye foglalt
  const RANGE = { iskola: [3, 5], etterem: [2, 4], iroda: [2, 3], gyar: [2, 3], bolt: [0, 0] };
  const ACTS = ['ir', 'olvas', 'eszik', 'szov', 'setal', 'valaszt', 'all'];
  const everyRoom = f => NT.every(type => seeds.every(seed => f(npcRoom(type, seed), type, seed)));
  test('npc: determinisztikus (két hívás egyenlő, Math.random nélkül), nem módosítja a szobát', () => {
    const rnd = Math.random, dn = Date.now;
    const rooms = NT.flatMap(type => seeds.slice(0, 40).map(seed => npcRoom(type, seed)));
    Math.random = () => { throw new Error('Math.random'); }; Date.now = () => { throw new Error('Date.now'); };
    try {
      return rooms.every(r => { const b = JSON.stringify(r); return TS.every(t => JSON.stringify(E.roomNpcs(r, t)) === JSON.stringify(E.roomNpcs(r, t))) && JSON.stringify(r) === b; });
    } finally { Math.random = rnd; Date.now = dn; }
  });
  test('npc: darabszám típusonként (a teljes tartomány előfordul), lakóházban 2–4 családtag', () => {
    const seen = {};
    if (!everyRoom((r, type) => {
      const N = E.roomNpcs(r, 5), sit = N.filter(n => n.seat).length, stand = N.length - sit, [lo, hi] = RANGE[type];
      (seen[type] = seen[type] || new Set()).add(type === 'bolt' ? stand - 2 : sit);
      if (type === 'bolt') return sit === 0 && stand >= 4 && stand <= 5;                    // 2–3 vásárló + pénztáros + felvásárló
      return sit >= lo && sit <= hi && stand === (type === 'iskola' || type === 'etterem' ? 1 : 0);   // tanár / pincér
    })) return false;
    if (seen.iskola.size !== 3 || seen.etterem.size !== 3 || seen.bolt.size !== 2 || seen.iroda.size !== 2 || seen.gyar.size !== 2) return false;
    return seeds.slice(0, 20).every(seed => { const N = E.roomNpcs(npcRoom('lakohaz', seed), 5); return N.length >= 2 && N.length <= 4 && N.every(n => n.fam) && N.filter(n => n.seat).length <= 3; });   // a lakóházban család él (ADR-0047)
  });
  test('npc: mezők, falakon belül, a kijárattól ≥ 40 px, bútorban nem áll (minden szoba, sok időpont)', () => everyRoom((r, type) => {
    const S = type === 'bolt' ? E.shopLayout(r.rw, r.rh) : null, solid = S ? [...S.shelves, S.counter, S.sell, S.basketSpot] : E.roomTables(r);
    return TS.every(t => E.roomNpcs(r, t).every(n => [n.x, n.y, n.a].every(Number.isFinite) && typeof n.color === 'string' && ACTS.includes(n.act)
      && n.x >= 14 && n.y >= 14 && n.x <= r.rw - 14 && n.y <= r.rh - 14 && Math.hypot(n.x - r.exit.x, n.y - r.exit.y) >= 40 && solid.every(z => edge(z, n.x, n.y) >= 6)));
  }));
  test('npc: az ülők valódi, egymástól különböző ülőhelyen, az asztal felé néznek; az occupiedSeats ezeket adja', () => everyRoom((r, type) => {
    const T = E.roomTables(r), sit = E.roomNpcs(r, 9).filter(n => n.seat), occ = E.occupiedSeats(r);
    if (occ.length !== sit.length || new Set(occ.map(o => o.table + o.side)).size !== occ.length) return false;
    const free = E.freeSeats(type, layout(type, r.rw, r.rh), r.rw, r.rh, occ);
    return sit.every(n => {
      const s = E.seatsOf(T[n.seat.table]).find(z => z.side === n.seat.side);
      return s.x === n.x && s.y === n.y && s.face === n.a && occ.some(o => o.table === n.seat.table && o.side === n.seat.side)
        && !free.some(f => Math.hypot(f.x - n.x, f.y - n.y) < 22) && sit.every(m => m === n || Math.hypot(m.x - n.x, m.y - n.y) >= 22);
    }) && free.length > 0;
  }));
  test('npc: a játékos az NPC helyénél állva másik (szabad) oldalra ül, az NPC-re sosem', () => ['iskola', 'etterem', 'iroda', 'gyar'].every(type => seeds.slice(0, 40).every(seed => {
    const r = npcRoom(type, seed);
    return E.roomNpcs(r, 0).filter(n => n.seat).every(n => {
      P.holding = ''; P.ix = n.x; P.iy = n.y; E.onUse();
      const s = P.seat, ok = !!s && Math.hypot(s.x - n.x, s.y - n.y) >= 22; P.sitting = null; P.seat = null; return ok;
    });
  })));
  test('npc: az ülők a helyükön maradnak, a sétálók mozognak, ugrás nélkül (≤ 80 px/s)', () => everyRoom((r, type, seed) => {
    if (seeds.indexOf(seed) >= 40) return true;
    const A = E.roomNpcs(r, 0), moved = A.map(() => 0); let prev = A;
    for (let t = 0.1; t < 60; t += 0.1) {
      const B = E.roomNpcs(r, t); if (B.length !== A.length) return false;
      for (let i = 0; i < B.length; i++) { const d = Math.hypot(B[i].x - prev[i].x, B[i].y - prev[i].y); moved[i] += d; if (d > 8.01) return false; }
      prev = B;
    }
    const walkers = A.map((n, i) => i).filter(i => !A[i].seat && moved[i] > 100).length;
    return A.every((n, i) => !n.seat || moved[i] === 0) && walkers === (type === 'bolt' ? A.length - 2 : type === 'iskola' || type === 'etterem' ? 1 : 0);
  }));
  test('npc: a tevékenységek helyén: írás/olvasás, evés étellel, szövés növő szövettel, választás áruval, tanár a táblánál', () => {
    const all = (type, f) => seeds.slice(0, 30).every(seed => { const r = npcRoom(type, seed), N = []; for (let t = 0; t < 90; t += 0.5) N.push(E.roomNpcs(r, t)); return f(r, N); });
    const acts = N => new Set(N.flat().map(n => n.act));
    return ['iskola', 'iroda'].every(type => all(type, (r, N) => { const a = new Set(N.flat().filter(n => n.seat).map(n => n.act)); return a.has('ir') && a.has('olvas') && a.size === 2; }))
      && all('iskola', (r, N) => { const b = E.schoolLayout(r.rw, r.rh).board, T = N.map(x => x.find(n => !n.seat)); return T.every(n => Math.abs(n.x - b.x) <= b.w / 2 && n.y > b.y && n.y < b.y + b.h) && T.some(n => n.act === 'ir') && T.some(n => n.act === 'setal'); })
      && all('etterem', (r, N) => N.flat().filter(n => n.seat).every(n => n.act === 'eszik' && menuNames.includes(n.item) && n.p >= 0 && n.p <= 1) && acts(N).has('setal'))
      && all('gyar', (r, N) => N.flat().every(n => n.act === 'szov' && E.factoryProducts(E.factoryKind(r.house.seed)).includes(n.item) && n.p >= 0 && n.p <= 1) && N[4].some((n, i) => N[5][i].p > n.p))
      && all('bolt', (r, N) => acts(N).has('valaszt') && acts(N).has('setal') && N.flat().filter(n => n.act === 'valaszt' && n.item).every(n => E.wareOf(n.item)));
  });
  test('npc: hibás idő (NaN, negatív, végtelen) ártalmatlan', () => NT.every(type => { const r = npcRoom(type); return [NaN, -7.3, Infinity, undefined].every(t => E.roomNpcs(r, t).every(n => Number.isFinite(n.x) && Number.isFinite(n.y) && (n.p === undefined || (n.p >= 0 && n.p <= 1)))); }));
  test('npc: rajz NaN nélkül, mindenki a helyén, y szerint rendezve a játékossal (állva), név csak a játékosé', () => {
    P.name = 'JATEKOS';
    try {
      return NT.every(type => seeds.slice(0, 15).every(seed => {
        const r = npcRoom(type, seed), ox = E.W / 2 - r.rw / 2, oy = E.H / 2 - r.rh / 2;
        for (const y of [30, r.rh / 2, r.rh - 40]) {
          P.ix = 30; P.iy = y; const heads = [], names = []; let tr = [0, 0];
          const w = watch(() => {
            const ar = ctxStub.arc, tl = ctxStub.translate, ft = ctxStub.fillText;
            ctxStub.translate = (...a) => { tl(...a); tr = a; }; ctxStub.arc = (...a) => { ar(...a); if (a[0] === 0 && a[1] === -22 && a[2] === 6) heads.push([tr[0] - ox, tr[1] - oy]); };
            ctxStub.fillText = (...a) => { ft(...a); if (a[0] === 'JATEKOS') names.push(a); };
            E.drawInterior();
          });
          const N = E.roomNpcs(r, E.time, E.cycleClock());
          if (w.bad || heads.length !== N.length + 1 || names.length !== 1) return false;
          for (let i = 1; i < heads.length; i++) if (heads[i][1] < heads[i - 1][1] - 4) return false;      // (a testringás ≤ 2 px)
          if (!heads.some(([a, b]) => Math.abs(a - 30) < 0.01 && Math.abs(b - y) < 0.01)) return false;
        }
        return true;
      }));
    } finally { P.name = 'Szofi'; }
  });
  test('npc: NPC-vel közös asztalnál ülve is hibátlan a rajz (minden szabad hely)', () => ['iskola', 'etterem', 'iroda', 'gyar'].every(type => seeds.slice(0, 15).every(seed => {
    const r = npcRoom(type, seed);
    return E.freeSeats(type, layout(type, r.rw, r.rh), r.rw, r.rh, E.occupiedSeats(r)).every(s => {
      P.sitting = s.table; P.seat = s; if (type === 'gyar') { P.weave.kind = E.factoryProducts(E.factoryKind(seed))[0]; P.weave.t = 4; }
      const w = watch(() => E.drawInterior()); P.sitting = null; P.seat = null; P.weave.kind = null; P.weave.t = 0; return !w.bad && w.n > 50;
    });
  })));
  test('npc: közös szövőszéken két külön, egymást nem fedő szövet (a dolgozóé és a játékosé)', () => {
    const r = npcRoom('gyar'), n = E.roomNpcs(r, 0)[0], t = E.roomTables(r)[n.seat.table];
    const S = E.loomSlots(t, true, 'w'), Q = E.loomSlots(t, true, 'n'), one = E.loomSlots(t, false, 'n');
    const inT = z => z.x - z.w / 2 >= t.x - t.w / 2 && z.x + z.w / 2 <= t.x + t.w / 2 && z.h <= t.h;
    return [S, Q].every(q => inT(q.npc) && inT(q.me) && !ov(q.npc, q.me)) && S.me.x < S.npc.x && one.me.w === t.w && one.npc.w === t.w;
  });
  test('bolt: a polcok közt járható folyosó (≥ 20 px az ikonok és a felső polc közt), az áru a polcán, a pénztáros és a felvásárló a pultja mögött', () => [[760, 560], [820, 560], [760, 600], [820, 600], [790, 577]].every(([rw, rh]) => {
    const L = E.shopLayout(rw, rh), S = L.shelves, ys = [...new Set(S.map(q => q.y))];
    return ys.length === 4 && ys.every((y, i) => !i || (y - 9 - 60) - (ys[i - 1] + 9) >= 20) && [[L.cashier, L.counter], [L.buyer, L.sell]].every(([a, c]) => Math.abs(a.x - c.x) < c.w / 2 && a.y < c.y - c.h / 2)
      && S.every(q => q.goods.every((g, i) => Math.abs(g.x - q.x) <= q.w / 2 && g.y < q.y && g.zone.w >= 54 && (!i || g.x - q.goods[i - 1].x >= 54)));
  }));
  test('teljesítmény: drawInterior NPC-kkel minden szobatípusra átlag ≤ 4 ms (kamu ctx)', () => [...NT, 'lakohaz'].every(type => {
    npcRoom(type); E.drawInterior();
    const t0 = process.hrtime.bigint(); for (let i = 0; i < 50; i++) E.drawInterior();
    const avg = Number(process.hrtime.bigint() - t0) / 1e6 / 50; console.log(`  (drawInterior ${type}: ${avg.toFixed(3)} ms)`);
    return avg <= 4;
  }));
  reset(); E.showMsg('');
})();

// --- Hóember télen (Task 4) ---
(function snowmanTests() {
  const hasApi = typeof G.canBuildSnowman === 'function' && typeof G.buildSnowman === 'function' && typeof G.loadSnowmen === 'function' && typeof G.saveSnowmen === 'function' && typeof G.drawSnowman === 'function' && typeof G.snowmanMelt === 'function';
  check('hóember: a G kínálja a canBuildSnowman/buildSnowman/load/save/drawSnowman/snowmanMelt felületet', hasApi);
  if (!hasApi) return;
  const WINTER = 1680, SUMMER = 720, SPRING_MELT = 1920 + 20, SPRING_GONE = 1920 + 100;   // az 1. év tele / nyara; a 2. év tavaszának elején olvad, utána eltűnt
  const clock = t => G.setWorldClock(() => t);
  // szabad pont (nem út, nem víz, nincs akadály), előtte (a=0 → +36 px) is szabad
  function freeSpot() {
    for (let r = 150; r < 1500; r += 60) for (let k = 0; k < 24; k++) {
      const x = SP.x + Math.cos(k / 24 * 6.2832) * r, y = SP.y + Math.sin(k / 24 * 6.2832) * r;
      if (!G.onRoad(x, y) && !G.onRoad(x + 36, y) && !World.inWater(x, y, 60) && !G.blockedAt(x, y, 70) && !G.blockedAt(x + 36, y, 70) && !G.onRoad(x + 80, y) && !World.transit().lines.some(l => l.stops.some(s => Math.hypot(s.x - x, s.y - y) < 160))) return { x, y };
    }
    return null;
  }
  const F = freeSpot();
  check('hóember: van szabad kipróbáló hely', !!F);
  if (!F) return;
  function reset(t) {
    clock(t); G.player.x = F.x; G.player.y = F.y; G.player.a = 0; G.player.riding = null; G.player.inHouse = null; G.player.holding = '';
    G.snowmen.length = 0; G.saveSnowmen(); G.showMsg('');
  }
  reset(SUMMER); check('hóember: nyáron nem épül', G.canBuildSnowman() === false);
  reset(WINTER); check('hóember: télen szabadban, üres kézzel épülhet', G.canBuildSnowman() === true);
  reset(WINTER); G.player.holding = 'konyv'; check('hóember: tele kézzel nem épül', G.canBuildSnowman() === false);
  reset(WINTER); G.player.riding = { kind: 'auto', x: F.x, y: F.y, angle: 0, speed: 0, id: 'x' }; check('hóember: járműben nem épül', G.canBuildSnowman() === false);
  reset(WINTER); G.player.inHouse = { rw: 600, rh: 400 }; check('hóember: házban nem épül', G.canBuildSnowman() === false);
  reset(WINTER); G.player.x = SP.x; G.player.y = SP.y; check('hóember: úton nem épül', G.onRoad(SP.x, SP.y) && G.canBuildSnowman() === false);
  check('hóember: vízben nem épül', (() => {
    reset(WINTER); const c = LAKE[0];
    if (!World.inWater(c.x, c.y, 0)) return false;
    G.player.x = c.x; G.player.y = c.y; return G.canBuildSnowman() === false;
  })());
  reset(WINTER); check('hóember: 3 E → s == 3, közben üzenetek', (() => {
    G.onUse(); const a = G.snowmen.length === 1 && G.snowmen[0].s === 1 && /1\/3/.test(G.hudMsg.text);
    G.onUse(); const b = G.snowmen.length === 1 && G.snowmen[0].s === 2 && /2\/3/.test(G.hudMsg.text);
    G.onUse(); const c = G.snowmen.length === 1 && G.snowmen[0].s === 3 && /Kész a hóember!/.test(G.hudMsg.text);
    return a && b && c;
  })());
  reset(WINTER); check('hóember: kész hóember mellett az E új hóembert kezd (nem fér a régi mellé → nem épül)', (() => {
    G.onUse(); G.onUse(); G.onUse();
    return G.snowmen.length === 1 && G.canBuildSnowman() === false;   // a kész hóember 30 px-en belül akadály
  })());
  reset(WINTER); check('hóember: a 41. a legrégebbit törli (legfeljebb 40)', (() => {
    for (let i = 0; i < 40; i++) G.snowmen.push({ x: F.x + 5000 + i * 100, y: F.y + 5000, s: 3, year: 0 });
    const first = G.snowmen[0];
    G.player.x = F.x; G.player.y = F.y; G.buildSnowman();
    return G.snowmen.length === 40 && !G.snowmen.includes(first) && G.snowmen[39].s === 1;
  })());
  reset(WINTER); check('hóember: mentés/betöltés körút (x, y, s, year)', (() => {
    G.onUse(); G.onUse(); const before = JSON.stringify(G.snowmen.map(m => [m.x, m.y, m.s, m.year]));
    G.saveSnowmen(); G.snowmen.length = 0; G.loadSnowmen();
    return G.snowmen.length === 1 && JSON.stringify(G.snowmen.map(m => [m.x, m.y, m.s, m.year])) === before && JSON.parse(localStorage.getItem('cica.snowmen')).length === 1;
  })());
  check('hóember: sérült / óriás / másik évi adat → üres', (() => {
    clock(WINTER); const bad = ['{', 'null', '{"a":1}', '[1,2]', '[{"x":"a","y":1,"s":1,"year":0}]', '[{"x":1e300,"y":1,"s":1,"year":0}]', '[{"x":1,"y":2,"s":9,"year":0}]', '[{"x":1,"y":2,"s":1,"year":5}]', '[{"x":1,"y":2,"s":1}]'];
    for (const b of bad) { localStorage.setItem('cica.snowmen', b); G.loadSnowmen(); if (G.snowmen.length !== 0) return false; }
    localStorage.setItem('cica.snowmen', JSON.stringify(Array.from({ length: 500 }, (_, i) => ({ x: i, y: i, s: 3, year: 0 })))); G.loadSnowmen();
    return G.snowmen.length <= 40;
  })());
  check('hóember: tavasszal olvad (a blend alatt), utána eltűnik; nyáron nincs', (() => {
    reset(WINTER); G.onUse(); G.onUse(); G.onUse(); G.saveSnowmen();
    clock(SPRING_MELT); G.loadSnowmen();
    const m = G.snowmanMelt(SPRING_MELT), melting = G.snowmen.length === 1 && m > 0 && m < 1 && G.snowmanMelt(WINTER) === 0;
    G.snowmen.length && G.buildDrawList();
    clock(SPRING_GONE); G.buildDrawList();
    const gone = G.snowmen.length === 0;
    reset(WINTER); G.onUse(); clock(SUMMER + 1920); G.buildDrawList();
    return melting && gone && G.snowmen.length === 0;
  })());
  check('hóember: akadály a collectObstacles / blockedAt szerint (az útkereső kikerüli)', (() => {
    reset(WINTER); G.snowmen.push({ x: F.x + 400, y: F.y, s: 3, year: 0 });
    const blocked = G.blockedAt(F.x + 400, F.y, 12) && G.blockedAt(F.x + 400 + 20, F.y, 12) && !G.blockedAt(F.x + 400 + 60, F.y, 12);
    const o = G.collectObstacles(F.x + 400, F.y, 100), inCircles = o.circles.some(c => c.x === F.x + 400 && c.y === F.y && c.r === 14);
    const p = G.findPath(F.x + 300, F.y, F.x + 500, F.y, 12);
    return blocked && inCircles && !!p && p.every(q => Math.hypot(q.x - (F.x + 400), q.y - F.y) >= 14 + 12 - 1);
  })());
  check('hóember: a gyalogos nem sétál át rajta', (() => {
    reset(WINTER); G.snowmen.push({ x: F.x + 10, y: F.y, s: 3, year: 0 }); G.player.x = F.x + 12; G.player.y = F.y;
    G.updatePlayer(0.016); return Math.hypot(G.player.x - (F.x + 10), G.player.y - F.y) >= 14;
  })());
  check('hóember: a rajzlistában megjelenik (hoember), és a rajz minden szintre NaN-mentes', (() => {
    reset(WINTER); G.snowmen.push({ x: F.x + 60, y: F.y + 10, s: 2, year: 0 });
    const e = G.buildDrawList().find(q => q.type === 'hoember');
    if (!e || e.s !== 2) return false;
    const bad = []; const names = ['arc', 'ellipse', 'moveTo', 'lineTo', 'fillRect', 'addColorStop', 'createRadialGradient'];
    for (const n of names) ctxStub[n] = (...a) => { if (a.some(v => typeof v === 'number' && !isFinite(v)) || (['arc', 'ellipse'].includes(n) && a.slice(0, n === 'arc' ? 3 : 4).some(v => typeof v !== 'number' || !isFinite(v)))) bad.push(n); return { addColorStop() {} }; };
    for (const s of [1, 2, 3]) for (const melt of [0, 0.5, 0.99]) for (const grow of [0, 0.5, 1]) G.drawSnowman(300, 300, s, melt, grow);
    for (const n of names) delete ctxStub[n];
    return bad.length === 0;
  })());
  check('hóember: a meglévő E-szabályok télen is változatlanok (kézbeli tárgy letétele, ajtó, felvétel)', (() => {
    reset(WINTER); G.player.holding = 'konyv'; const n0 = G.groundItems().length; G.onUse();
    const dropped = G.player.holding === '' && G.groundItems().length === n0 + 1 && G.snowmen.length === 0;
    G.onUse(); const tookBack = G.player.holding !== '' && G.snowmen.length === 0;   // a letett tárgy felvétele előbbre való a hóembernél
    G.player.holding = '';
    reset(WINTER); G.player.x = NEAR[0].x; G.player.y = NEAR[0].y + NEAR[0].h / 2 + 4;
    const door = G.nearestDoor(G.player.x, G.player.y, 52);
    if (door) { G.onUse(); const entered = !!G.player.inHouse && G.snowmen.length === 0; G.leaveHouse(); G.player.inHouse = null; return dropped && tookBack && entered; }
    return dropped && tookBack;
  })());
  check('hóember: nem épül parkoló autó testére / mellé (jármű-szabad hely)', (() => {
    reset(WINTER); const p = { x: F.x + 36, y: F.y };   // a hóember helye (a=0 → +36 px)
    G.setVehicleMoved('snowtest', { x: p.x + 10, y: p.y, angle: 0, speed: 0, kind: 'auto' });
    const blocked = G.canBuildSnowman() === false;
    G.movedVehicles.delete('snowtest');
    return blocked && G.canBuildSnowman() === true;
  })());
  check('hóember: E-súgó télen, gyalog, üres kézzel említi a hóembert; máskor nem', (() => {
    G.setTouchMode(false); reset(WINTER); const a = /hóember/.test(G.controlsHint());
    reset(SUMMER); const b = !/hóember/.test(G.controlsHint());
    reset(WINTER); G.player.holding = 'konyv'; const c = !/hóember/.test(G.controlsHint()); G.player.holding = '';
    return a && b && c;
  })());
  check('hóember: a rajz árnyéka (drawShadow) véges ellipszis-sugarakkal készül', (() => {
    reset(WINTER); const bad = []; const old = ctxStub.ellipse;
    ctxStub.ellipse = (...a) => { if (a.slice(0, 4).some(v => !Number.isFinite(v))) bad.push(a); };
    const grad = ctxStub.createRadialGradient; ctxStub.createRadialGradient = () => ({ addColorStop() {} });
    G.drawSnowman(300, 300, 2, 0, 1); ctxStub.ellipse = old; if (!old) delete ctxStub.ellipse;
    ctxStub.createRadialGradient = grad; if (!grad) delete ctxStub.createRadialGradient;
    return bad.length === 0;
  })());
  clock(Date.now() / 1000); G.snowmen.length = 0; G.saveSnowmen(); G.player.holding = ''; G.player.inHouse = null; G.player.x = SP.x; G.player.y = SP.y; G.showMsg('');
})();

// --- Az idő megállítása (Task 5): a nap-/évszak-ciklus befagy, a világ többi része megy tovább ---
(() => {
  const test = (name, fn) => check('idő megállítása: ' + name, (() => { try { reset(); return !!fn(); } catch (e) { console.error(e.message); return false; } })());
  const KEY = 'cica.idofagy', DAY = 120, NIGHT = 1450, WINTER = 1680, YEAR = 1920;
  const at = t => G.setWorldClock(() => t);
  const key = (k, extra) => { listeners.keydown({ key: k, preventDefault() {}, ...extra }); listeners.keyup({ key: k }); };
  const saved = () => JSON.parse(localStorage.getItem(KEY));
  function reset() {
    localStorage.removeItem(KEY); G.loadTimeFreeze(); at(DAY); G.setTouchMode(false); G.navClear(); G.showMsg(''); G.resetLeaves();
    G.player.inHouse = null; G.player.riding = null; G.player.holding = ''; G.player.x = SP.x; G.player.y = SP.y;
  }
  function record(names, fn) {
    const log = [];
    for (const n of names) ctxStub[n] = (...args) => { log.push({ n, args, fill: ctxStub.fillStyle }); };
    try { fn(); } finally { for (const n of names) delete ctxStub[n]; }
    return log;
  }
  const texts = () => record(['fillText'], () => G.drawHud()).map(c => c.args[0]);
  const ground = () => record(['fillRect'], () => G.drawGround())[0].fill;
  const button = () => { const b = G.timeButton(); return [b.x + b.w / 2, b.y + b.h / 2]; };

  test('szabadon a cycleClock a világóra', () => !G.timeFrozen && G.cycleClock() === DAY && (at(DAY + 7), G.cycleClock() === DAY + 7));
  test('befagyasztva a ciklus áll (HUD, talaj), a világóra halad', () => {
    const g0 = ground(); G.toggleTimeFreeze(); at(WINTER);
    const ok = G.timeFrozen && G.cycleClock() === DAY && G.worldClock() === WINTER && texts().includes('⏸ ☀️ 12:00 · 🌸 tavasz') && ground() === g0;
    G.toggleTimeFreeze(); at(WINTER + WINTER - DAY); return ok && ground() !== g0;
  });
  test('az éjszaka is áll: délben megállítva éjfélkor sincs sötétítés, éjjel megállítva délben is van', () => {
    const dark = () => record(['fillRect', 'drawImage'], () => G.drawNight([])).length > 0;
    G.resetNight(); G.toggleTimeFreeze(); at(NIGHT); const a = !dark();
    reset(); at(NIGHT); G.toggleTimeFreeze(); at(DAY); return a && dark();
  });
  test('feloldáskor nincs ugrás, a ciklus onnan folytatódik; ismételten is', () => {
    G.toggleTimeFreeze(); at(DAY + 500); G.toggleTimeFreeze();
    const a = G.cycleClock() === DAY; at(DAY + 510); const b = G.cycleClock() === DAY + 10;
    G.toggleTimeFreeze(); const c = G.cycleClock() === DAY + 10; at(DAY + 900); const d = G.cycleClock() === DAY + 10;
    G.toggleTimeFreeze(); at(DAY + 903); return a && b && c && d && G.cycleClock() === DAY + 13;
  });
  test('a lámpák, az átkelő állatok és a forgalom befagyasztva is haladnak', () => {
    const seen = () => { const out = new Set(), l = World.lightsIn(SP.x, SP.y, 6000)[0]; G.player.x = l.x; G.player.y = l.y;
      for (let k = 0; k < 24; k += 2) { at(DAY + k); out.add(G.buildDrawList().filter(e => e.type === 'lampa').map(e => e.state).join()); } return [...out].join('|'); };
    const free = seen(); reset(); G.toggleTimeFreeze(); const frozen = seen();
    const c = World.crossingsIn(SP.x, SP.y, 20000)[0], an = () => JSON.stringify(G.crossingAnimalsIn(c.x, c.y, 400, G.worldClock()).map(q => q.an));
    const moves = new Set(); for (let k = 0; k < 200; k += 2) { at(DAY + k); moves.add(an()); }
    G.player.x = SP.x; G.player.y = SP.y; G.resetTraffic(); for (let i = 0; i < 30; i++) { at(DAY + i * 0.05); G.updateTraffic(0.05); }
    const p0 = G.traffic.cars.map(q => q.x + ',' + q.y).join(); for (let i = 30; i < 60; i++) { at(DAY + i * 0.05); G.updateTraffic(0.05); }
    const p1 = G.traffic.cars.map(q => q.x + ',' + q.y).join(); G.resetTraffic();
    return free === frozen && free.includes('|') && moves.size > 1 && p0 !== '' && p0 !== p1;
  });
  test('a szél fúj tovább: ősszel megállítva a levelek és a lombok mozognak, az évszak marad', () => {
    at(1080); G.toggleTimeFreeze(); at(1080 + 700); G.updateLeaves(0.05); const x0 = G.particles.map(p => p.x);
    G.updateLeaves(0.05);
    const leaves = G.particles.length > 0 && G.particles.every(p => p.kind === 'level') && G.particles.some((p, i) => p.x !== x0[i]);
    const ts = [0, 0.4, 0.8, 1.2].map(d => G.treeSway(5, 1080, 1780 + d));
    return leaves && new Set(ts).size > 1 && G.treeSway(5, 600, 1780) === 0;
  });
  test('a hóember télen megállítva nem olvad el, feloldás után viszont igen', () => {
    at(WINTER); G.toggleTimeFreeze(); G.snowmen.push({ x: SP.x + 60, y: SP.y + 60, s: 3, year: 0 });
    const has = () => G.buildDrawList().some(e => e.type === 'hoember' && e.melt === 0);
    at(WINTER + YEAR); const a = has(); G.toggleTimeFreeze(); const b = has(); at(WINTER + YEAR + 700); return a && b && !has() && G.snowmen.length === 0;
  });
  test('T kapcsol (kis/nagybetű), üzenettel; a nyomva tartás és a Cmd/Ctrl+T nem', () => {
    key('t'); const a = G.timeFrozen && G.hudMsg.text === 'Az idő megállt';
    listeners.keydown({ key: 't', repeat: true }); key('t', { metaKey: true }); key('t', { ctrlKey: true }); const b = G.timeFrozen;
    key('T'); return a && b && !G.timeFrozen && G.hudMsg.text === 'Újra telik az idő';
  });
  test('T a házban is működik, az üzenet látszik', () => {
    G.enterHouse(NEAR[0]); key('t'); const log = record(['fillText'], () => G.draw()); const ok = G.timeFrozen && !!G.player.inHouse && log.some(c => c.args[0] === 'Az idő megállt');
    G.leaveHouse(); return ok;
  });
  test('érintős gomb: kapcsol, nem indít mozgást, a meglévő célt sem bántja', () => {
    G.setTouchMode(true); G.handleTap(...button()); const a = G.timeFrozen && !G.nav.goal;
    const goal = { x: SP.x + 50, y: SP.y }; G.navSet(goal, [goal]); G.handleTap(...button());
    const b = !G.timeFrozen && G.nav.goal === goal; G.navClear();
    const q = G.timeButton(); G.handleTap(q.x + q.w + 20, q.y); return a && b && !G.timeFrozen && !!G.nav.goal;
  });
  test('a gomb csak érintős módban, szabadban él (különben a koppintás mozgás)', () => {
    const [x, y] = button(); G.handleTap(x, y); const a = !G.timeFrozen && !!G.nav.goal; G.navClear();
    G.setTouchMode(true); G.enterHouse(NEAR[0]); G.handleTap(x, y); const b = !G.timeFrozen; G.leaveHouse(); return a && b;
  });
  test('a gomb kis telefonon is a képernyőn van, ≥ 44 px, nem ér az E-gombhoz és a kijelzőhöz', () => {
    const ok = [[480, 320], [568, 320], [667, 375], [320, 568]].every(([w, h]) => {
      window.innerWidth = w; window.innerHeight = h; G.resize(); const b = G.timeButton();
      return b.w >= 44 && b.h >= 44 && b.x >= 0 && b.y >= 80 && b.x + b.w < w - 100 - 8 && b.y + b.h <= h - 32;
    });
    window.innerWidth = 1280; window.innerHeight = 720; G.resize(); return ok;
  });
  test('a gomb rajza: érintős módban ⏸ / ▶, asztalin nincs', () => {
    const has = s => texts().includes(s); const a = !has('⏸') && !has('▶');
    G.setTouchMode(true); const b = has('⏸') && !has('▶'); G.toggleTimeFreeze(); return a && b && has('▶') && !has('⏸');
  });
  test('a súgó asztali módban említi a T-t', () => /T: idő megállítása/.test(G.controlsHint()) && (G.toggleTimeFreeze(), /T: idő indítása/.test(G.controlsHint())));
  test('mentés/betöltés: a megállítás és az eltolás is megmarad', () => {
    G.toggleTimeFreeze(); const s = saved(); at(DAY + 300); G.loadTimeFreeze(); const a = s.frozen === true && s.t === DAY && s.off === 0 && G.timeFrozen && G.cycleClock() === DAY;
    G.toggleTimeFreeze(); const u = saved(); at(DAY + 400); G.loadTimeFreeze(); return a && u.frozen === false && u.off === -300 && !G.timeFrozen && G.cycleClock() === DAY + 100;
  });
  test('sérült mentés → nem fagyasztott, eltolás nélkül', () => ['{', 'null', '5', '[]', '"x"', '{}', '{"frozen":true}', '{"frozen":"true","t":1,"off":0}', '{"frozen":true,"t":"1","off":0}',
    '{"frozen":true,"t":1e999,"off":0}', '{"frozen":true,"t":1,"off":null}', '{"frozen":false,"t":0,"off":1e300}', '{"frozen":1,"t":1,"off":5}'].every(b => {
    localStorage.setItem(KEY, '{"frozen":true,"t":50,"off":3}'); G.loadTimeFreeze(); if (!G.timeFrozen || G.cycleClock() !== 50) return false;
    localStorage.setItem(KEY, b); G.loadTimeFreeze(); return !G.timeFrozen && G.cycleClock() === DAY;
  }));
  test('hibát dobó localStorage mellett is kapcsol', () => {
    const { getItem, setItem } = localStorage; localStorage.getItem = localStorage.setItem = () => { throw new Error('tiltva'); };
    try { G.toggleTimeFreeze(); const a = G.timeFrozen; G.loadTimeFreeze(); return a && !G.timeFrozen; } finally { Object.assign(localStorage, { getItem, setItem }); }
  });
  test('?ido=: a mentett megállítás nem írja felül, de ott is megállítható; a mentés érintetlen marad', () => {
    const g0 = global.G, raf0 = rafCb, L0 = { ...listeners }, raw = '{"frozen":true,"t":50,"off":3}'; let ok = false;
    localStorage.setItem(KEY, raw); window.location.search = '?ido=1450';
    try {
      eval(src); const g = global.G, c = g.cycleClock(); ok = !g.timeFrozen && c >= 1450 && c < 1452;
      g.toggleTimeFreeze(); g.setWorldClock(() => 9000); ok = ok && g.timeFrozen && g.cycleClock() < 1452 && localStorage.getItem(KEY) === raw;
    } finally { delete window.location.search; global.G = g0; rafCb = raf0; Object.assign(listeners, L0); }
    return ok;
  });
  test('?ido=: a valódi hóember-mentés érintetlen marad (építés + mentés után is)', () => {
    const g0 = global.G, raf0 = rafCb, L0 = { ...listeners }, raw = '[{"x":1,"y":2,"s":3,"year":7}]'; let ok = false;
    localStorage.setItem('cica.snowmen', raw); window.location.search = '?ido=1450';
    try {
      eval(src); const g = global.G;
      g.snowmen.push({ x: 5, y: 5, s: 1, year: 0 }); g.saveSnowmen(); g.loadSnowmen();
      ok = localStorage.getItem('cica.snowmen') === raw && g.snowmen.length === 0;
    } finally { delete window.location.search; global.G = g0; rafCb = raf0; Object.assign(listeners, L0); localStorage.removeItem('cica.snowmen'); }
    return ok;
  });
  test('betöltéskor a mentett megállítás a hóemberek előtt áll helyre (nem vesznek el)', () => {
    const g0 = global.G, raf0 = rafCb, L0 = { ...listeners }; let ok = false;
    localStorage.setItem(KEY, `{"frozen":true,"t":${WINTER},"off":0}`); localStorage.setItem('cica.snowmen', '[{"x":1,"y":2,"s":3,"year":0}]');
    try { eval(src); ok = global.G.timeFrozen && global.G.cycleClock() === WINTER && global.G.snowmen.length === 1; }
    finally { global.G = g0; rafCb = raf0; Object.assign(listeners, L0); localStorage.removeItem('cica.snowmen'); }
    return ok;
  });
  if (typeof G.loadTimeFreeze === 'function') reset();
  G.resetNight(); G.setWorldClock(() => Date.now() / 1000);
})();


// --- Tanya: szoba, ágyások, vetés–öntözés–aratás (falu, 2. feladat) ---
(() => {
  const E = G, P = E.player, clr = o => { for (const k of Object.keys(o)) delete o[k]; };
  let T0 = 1e6;
  const at = t => E.setWorldClock(() => t);
  const reset = () => {
    T0 += 1e6; at(T0);                                     // tesztenként későbbi idő (az óra nem ugrik vissza)
    P.holding = ''; P.sitting = null; P.seat = null; P.eating = null; P.inBed = false; P.inHouse = null; P.riding = null; P.money = 500; P.seedPlot = null; P.seedSel = 0;
    clr(P.bag); P.feedSack = 0; clr(P.prodSack); if (E.farm) clr(E.farm); E.showMsg(''); E.navClear(); for (const k of ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']) E.keys[k] = false;
  };
  const test = (name, f) => { let ok = false; try { reset(); ok = f() === true; } catch (e) { console.error(String(e)); } reset(); check('tanya: ' + name, ok); };
  const base = E.housesIn(SP.x, SP.y, 4000).find(x => x.type === 'lakohaz'), S = base.seed;
  const enter = (seed = S) => { E.enterHouse({ ...base, seed, type: 'tanya' }); const r = P.inHouse; return { r, L: E.farmLayout(r.rw, r.rh) }; };
  const stand = (z, dx = 0, dy = 0) => { P.ix = z.x + dx; P.iy = z.y + dy; };
  const seeds = []; for (let i = 0; i < 300; i++) seeds.push(World.hash32(i, 91) >>> 0);
  const sizes = () => [[520, 380], [640, 380], [520, 480], [640, 480]].concat(seeds.map(s => { const { r } = enter(s); return [r.rw, r.rh]; }));
  const zones = L => [...L.plots, ...L.coop, ...L.hutch, ...L.sheep, L.stall, L.feed];
  const ov = (a, b) => Math.abs(a.x - b.x) < (a.w + b.w) / 2 && Math.abs(a.y - b.y) < (a.h + b.h) / 2;
  const key = k => { listeners.keydown({ key: k, preventDefault() {} }); listeners.keyup({ key: k }); };
  const run = secs => { for (let i = 0; i < Math.round(secs / 0.05); i++) E.updateInterior(0.05); };
  const watch = f => {                                     // rajz-figyelő: NaN, feliratok, rajzműveletek
    const o = { bad: 0, n: 0, texts: [] }, ops = ['fillRect', 'arc', 'ellipse', 'moveTo', 'lineTo', 'translate', 'scale', 'fillText', 'strokeRect', 'quadraticCurveTo'];
    for (const m of ops) ctxStub[m] = (...a) => { o.n++; if (a.some(v => typeof v === 'number' && !Number.isFinite(v))) o.bad++; if (m === 'fillText') o.texts.push(String(a[0])); };
    try { f(); } finally { for (const m of ops) delete ctxStub[m]; }
    return o;
  };
  const screen = (w, h, f) => { try { window.innerWidth = w; window.innerHeight = h; E.resize(); return f(); } finally { window.innerWidth = 1280; window.innerHeight = 720; E.resize(); } };

  test('roomFor: nem lakóház, a felirat „Tanya”, farm-szoba; TYPE_LABEL és a tábla („TANYA”)', () => {
    const q = E.roomFor('tanya'), s = E.houseSign('tanya');
    return q.furnished === false && q.label === 'Tanya' && q.farm === true && q.type === 'tanya' && E.TYPE_LABEL.tanya === 'Tanya' && s.label === 'TANYA'
      && World.houseFeatures('tanya').length > 0;
  });
  test('FOODS.tej: 80 Ft, „tej”; a PLANT növekedési idői', () => E.FOODS.tej.price === 80 && E.FOODS.tej.label === 'tej'
    && Object.keys(E.PLANT).join() === 'repa,paradicsom,uborka' && E.PLANT.repa.grow === 40 && E.PLANT.paradicsom.grow === 60 && E.PLANT.uborka.grow === 80);
  test('farmLayout: 6 ágyás, 2 ól, istálló, láda; falakon belül, átfedés nélkül, a kijárat szabad (300 seed + szélső méretek)', () => sizes().every(([rw, rh]) => {
    const L = E.farmLayout(rw, rh), Z = zones(L), all = Z.concat([{ ...L.exit, w: 52, h: 20 }]);
    if (L.plots.length !== 6 || L.coop.length !== 2 || L.exit.x !== rw / 2 || L.exit.y !== rh - 10) return false;
    if (!Z.every(z => z.x - z.w / 2 >= 8 && z.y - z.h / 2 >= 8 && z.x + z.w / 2 <= rw - 8 && z.y + z.h / 2 <= rh - 8 && Math.hypot(z.x - L.exit.x, z.y - L.exit.y) > 60)) return false;
    return all.every((a, i) => all.every((b, j) => j <= i || !ov(a, b)));
  }));
  test('telefonon (568×320) minden elem és minden vetőmag-sor legalább ujjnyi (≥ 40 px)', () => screen(568, 320, () => seeds.slice(0, 40).every(s => {
    const { r, L } = enter(s), k = E.roomScale(r);
    if (!zones(L).every(z => z.w * k >= 40 && z.h * k >= 28) || !L.plots.every(z => z.h * k >= 40)) return false;
    stand(L.plots[0]); E.onUse(); const M = E.menuLayout(E.W, E.H);
    return E.menuKind() === 'mag' && M.rows.length === 4 && M.rows.every(q => q.h >= 40 && q.y >= 0 && q.y + q.h <= E.H && q.x + q.w <= E.W);
  })));
  test('nyulak és bárányok (ADR-0039): a szoba zónái nem fedik egymást, a szobán belül vannak, minden szobaméretre; az E a saját állatukat használja; termék: csokinyuszi, vattacukor', () => {
    const ov = (a, b) => Math.abs(a.x - b.x) < (a.w + b.w) / 2 && Math.abs(a.y - b.y) < (a.h + b.h) / 2;
    for (const [rw, rh] of [[520, 380], [640, 380], [520, 480], [640, 480]]) {
      const F = E.farmLayout(rw, rh), zs = [...F.plots, ...F.coop, ...F.hutch, ...F.sheep, F.stall, F.feed];
      if (!zs.every((z, i) => z.x - z.w / 2 >= 4 && z.x + z.w / 2 <= rw - 4 && z.y - z.h / 2 >= 4 && z.y + z.h / 2 <= rh - 26 && zs.every((q, j) => j <= i || !ov(z, q)))) return false;
    }
    const { L } = enter(); const hs = [[L.hutch[0], 3], [L.hutch[1], 4], [L.sheep[0], 5], [L.sheep[1], 6]];
    for (const [z, i] of hs) {
      at(T0 + 1000 * i); P.holding = 'takarmany'; stand(z); E.onUse(); if (!(E.farm[S].animals[i].fed > 0)) return false;
      at(T0 + 1000 * i + 200); E.onUse(); const w = E.ANIMALS[i].makes; if (!(P.prodSack[w] >= 1)) return false;
    }
    return true;
  });
  test('rajz: minden állat (tyúk, tehén, nyúl, bárány) minden állapotban NaN nélkül; a termék-ikonok rajzolódnak', () => {
    let bad = 0; for (const m of ['arc', 'ellipse', 'moveTo', 'lineTo', 'fillRect', 'bezierCurveTo']) ctxStub[m] = (...a) => { if (a.some(v => typeof v === 'number' && !Number.isFinite(v))) bad++; };
    try { for (const kind of ['tyuk', 'tehen', 'nyul', 'juh', true, false]) for (const st of ['ehes', 'termel', 'kesz']) E.drawAnimalBody(kind, st); for (const n of ['csokinyuszi', 'vattacukor']) E.drawItem(10, 10, n); }
    finally { for (const m of ['arc', 'ellipse', 'moveTo', 'lineTo', 'fillRect', 'bezierCurveTo']) ctxStub[m] = () => {}; }
    return bad === 0;
  });
  test('plotPhase: ures / mag / hajtas / erett a határokon', () => Object.keys(E.PLANT).every(crop => {
    const g = E.PLANT[crop].grow, p = { crop, t0: 1000, watered: false }, f = d => E.plotPhase(p, 1000 + d);
    return E.plotPhase(null, 1000) === 'ures' && f(0) === 'mag' && f(g / 2 - 0.01) === 'mag' && f(g / 2) === 'hajtas' && f(g - 0.001) === 'hajtas' && f(g) === 'erett' && f(1e9) === 'erett';
  }));
  test('plotPhase: az óra visszaugrásánál (now < t0) és NaN-nál „mag”; ismeretlen növény nem dob hibát', () => {
    const p = { crop: 'repa', t0: 1000, watered: false };
    return E.plotPhase(p, 10) === 'mag' && E.plotPhase(p, NaN) === 'mag' && E.plotPhase({ crop: '__proto__', t0: 0 }, 5) === 'ures';
  });
  test('sow: csak üres ágyásba, csak ismert növényt, csak létező helyre; tanyánként külön', () => {
    if (E.sow(S, 0, 'kavics') || E.sow(S, 0, 'constructor') || E.sow(S, 0, 'virsli') || E.sow(S, 6, 'repa') || E.sow(S, -1, 'repa') || E.sow(S, 0.5, 'repa')) return false;
    if (E.sow(S, 0, 'repa') !== true || E.sow(S, 0, 'uborka') !== false) return false;
    const f = E.farm[S];
    return f.plots.length === 6 && f.plots[0].crop === 'repa' && f.plots[0].t0 === T0 && f.plots[0].watered === false && f.plots.slice(1).every(p => p === null)
      && f.animals.length === 7 && f.animals.every(a => a.fed === 0 && a.ready === 0) && f.animals[0] !== f.animals[1] && !E.farm[S + 1];
  });
  test('waterPlot: csak hajtásnál, egyszer, a hátralévő idő a felére csökken', () => {
    if (E.waterPlot(S, 0)) return false;
    E.sow(S, 0, 'repa'); if (E.waterPlot(S, 0)) return false;                        // mag
    at(T0 + 24); if (E.waterPlot(S, 0) !== true || E.waterPlot(S, 0) !== false) return false;   // maradt 16 mp → 8
    const p = E.farm[S].plots[0];
    if (E.plotPhase(p, T0 + 24) !== 'hajtas' || E.plotPhase(p, T0 + 31.9) !== 'hajtas' || E.plotPhase(p, T0 + 32.001) !== 'erett') return false;
    at(T0 + 33); return E.waterPlot(S, 0) === false;                                  // érett
  });
  test('harvestPlot: csak érettnél, +1 a szatyorba (mentve), az ágyás üres; kétszer nem ad', () => {
    if (E.harvestPlot(S, 2)) return false;
    E.sow(S, 2, 'paradicsom'); if (E.harvestPlot(S, 2)) return false;
    at(T0 + 40); if (E.harvestPlot(S, 2)) return false;
    at(T0 + 60); if (E.harvestPlot(S, 2) !== true || P.bag.paradicsom !== 1 || E.farm[S].plots[2] !== null) return false;
    return E.harvestPlot(S, 2) === false && P.bag.paradicsom === 1 && JSON.parse(localStorage.getItem('cica.bag')).paradicsom === 1;
  });
  test('harvestPlot: tele szatyornál (99) nem vész el a termés, az ágyáson marad', () => {
    E.sow(S, 0, 'repa'); at(T0 + 41); P.bag.repa = 99;
    if (E.harvestPlot(S, 0) || P.bag.repa !== 99 || !E.farm[S].plots[0]) return false;
    P.bag.repa = 98; return E.harvestPlot(S, 0) === true && P.bag.repa === 99;
  });
  test('óraugrás visszafelé: a növény nem „visszanő”, onnan folytatja', () => {
    E.sow(S, 0, 'repa'); at(T0 + 25); if (!E.waterPlot(S, 0)) return false;           // hátra 7,5 mp
    at(T0 - 5000); enter(); E.drawInterior();
    const p = E.farm[S].plots[0]; if (E.plotPhase(p, T0 - 5000) !== 'hajtas') return false;
    at(T0 - 5000 + 7.6); return E.harvestPlot(S, 0) === true;
  });
  test('E az ágyásnál: üres → menü, E vet; mag → „MÉG NŐ”; hajtás → öntöz; érett → arat', () => {
    const { L } = enter(); stand(L.plots[4], 0, L.plots[4].h / 2 + 10); E.onUse();
    if (E.menuKind() !== 'mag' || !E.menuActive() || P.seedPlot !== 4) return false;
    key('ArrowDown'); E.onUse(); const p = E.farm[S].plots[4];
    if (!p || p.crop !== 'paradicsom' || E.menuActive()) return false;
    E.onUse(); if (E.menuActive() || p.watered || !/MÉG NŐ/.test(E.hudMsg.text)) return false;
    at(T0 + 31); E.onUse(); if (!p.watered) return false;
    at(T0 + 60); E.onUse(); return P.bag.paradicsom === 1 && E.farm[S].plots[4] === null && /PARADICSOM/.test(E.hudMsg.text);
  });
  test('minden ágyás elérhető: a közepén és a szélén állva is a saját menüje nyílik', () => seeds.slice(0, 30).every(s => {
    const { L } = enter(s);
    return L.plots.every((z, i) => [[0, 0], [z.w / 2 - 3, 0], [3 - z.w / 2, 0], [0, 12 - z.h / 2], [0, z.h / 2 - 3]].every(([dx, dy]) => { P.seedPlot = null; stand(z, dx, dy); E.onUse(); return P.seedPlot === i; }));
  }));
  test('vetőmag-menü: a nyíl körbelép, a BEZÁR sor nem vet, oldalra lépés / kilépés / üres helyre koppintás bezárja', () => {
    const { L } = enter(), open = () => { P.seedPlot = null; stand(L.plots[0]); E.onUse(); return E.menuKind() === 'mag'; };
    if (!open() || P.seedSel !== 0) return false;
    key('ArrowUp'); if (P.seedSel !== 3) return false; E.onUse(); if (E.menuActive() || E.farm[S] && E.farm[S].plots[0]) return false;
    if (!open()) return false; const y = P.iy; E.keys.ArrowDown = true; run(0.2); E.keys.ArrowDown = false; if (!E.menuActive() || P.iy !== y) return false;
    E.keys.ArrowRight = true; run(0.1); E.keys.ArrowRight = false; if (E.menuActive()) return false;
    if (!open()) return false; E.handleTap(E.W - 60, E.H - 60); run(0.1); if (E.menuActive()) return false;
    if (!open()) return false; E.leaveHouse(); if (P.seedPlot !== null || E.menuActive()) return false;
    enter(); return !E.menuActive();
  });
  test('vetőmag-menü koppintással: a sor kiválaszt és vet; a szoba nem csúszik a panel alá', () => screen(667, 375, () => {
    const { r, L } = enter(); stand(L.plots[0]); E.onUse();
    const M = E.menuLayout(E.W, E.H), V = E.roomView(r), q = M.rows[2];
    if (V.cx - r.rw / 2 * V.k < M.x + M.w) return false;
    E.handleTap(q.x + q.w / 2, q.y + q.h / 2); return E.farm[S].plots[0].crop === 'uborka' && !E.menuActive() && !E.nav.goal;
  }));
  test('koppintás az ágyásra: odamegy (roomScale mellett is), és az E ott a menüt nyitja', () => screen(568, 320, () => {
    const { r, L } = enter(), V = E.roomView(r), z = L.plots[1];
    E.handleTap(V.cx + (z.x - r.rw / 2) * V.k, V.cy + (z.y - r.rh / 2) * V.k); run(6); E.onUse(); return P.seedPlot === 1;
  }));
  test('kijárat: belépés után az E kivisz; az ágyások a kinti idő alatt is nőnek', () => {
    enter(); E.sow(S, 0, 'repa'); E.onUse(); if (P.inHouse) return false;
    at(T0 + 41); const { L } = enter(); stand(L.plots[0]); E.onUse(); return P.bag.repa === 1;
  });
  test('rajz: minden fázis hiba és NaN nélkül, NAGYBETŰS szavakkal; a hátralévő mp csak hajtásnál (felfelé kerekítve)', () => {
    enter(); E.sow(S, 0, 'repa');
    let w = watch(() => E.drawInterior()); if (w.bad || !w.texts.includes('VET') || !w.texts.includes('MAG') || !w.texts.includes('Tanya') || w.texts.some(t => /^\d+$/.test(t))) return false;
    at(T0 + 25.5); w = watch(() => E.drawInterior()); if (w.bad || !w.texts.includes('ÖNTÖZ') || !w.texts.includes('15')) return false;
    E.waterPlot(S, 0); w = watch(() => E.drawInterior()); if (w.bad || !w.texts.includes('NŐ') || !w.texts.includes('8')) return false;
    at(T0 + 40); w = watch(() => E.drawInterior()); if (w.bad || !w.texts.includes('ARAT') || w.texts.some(t => /^\d+$/.test(t))) return false;
    E.harvestPlot(S, 0); w = watch(() => E.drawInterior()); return !w.bad && !w.texts.includes('ARAT');
  });
  test('öntözéskor vízcseppek látszanak, majd eltűnnek', () => {
    enter(); E.sow(S, 0, 'repa'); at(T0 + 25); const n0 = watch(() => E.drawInterior()).n;
    E.waterPlot(S, 0); const n1 = watch(() => E.drawInterior()).n; if (!(n1 > n0)) return false;
    for (let i = 0; i < 60; i++) rafCb(now += 50);          // ~3 mp játékidő
    return watch(() => E.drawInterior()).n < n1;
  });
  test('vetőmag-panel: kép + RÉPA / PARADICSOM / UBORKA / BEZÁR, hiba nélkül minden képernyőn', () => [[1280, 720], [568, 320], [360, 640]].every(([a, b]) => screen(a, b, () => {
    const { L } = enter(); stand(L.plots[0]); E.onUse(); const w = watch(() => E.drawInterior()); P.seedPlot = null;
    return !w.bad && ['RÉPA', 'PARADICSOM', 'UBORKA', 'BEZÁR'].every(t => w.texts.includes(t));
  })));
  test('teljesítmény: drawInterior a teli tanyára átlag ≤ 4 ms', () => {
    enter(); for (let i = 0; i < 6; i++) E.sow(S, i, 'uborka'); at(T0 + 45); E.drawInterior();
    const t0 = process.hrtime.bigint(); for (let i = 0; i < 50; i++) E.drawInterior();
    return Number(process.hrtime.bigint() - t0) / 1e6 / 50 <= 4;
  });
  // --- 3. feladat: állatok és takarmány ---
  const animalZone = (L, i) => i < 2 ? L.coop[i] : L.stall;
  test('ANIMALS: 2 tyúk (tojás, 45 mp) + 1 tehén (tej, 90 mp) + 2 nyúl (csokinyuszi) + 2 bárány (vattacukor)', () => {
    const A = E.ANIMALS; return A.length === 7 && A[3].kind === 'nyul' && A[4].makes === 'csokinyuszi' && A[5].kind === 'juh' && A[6].makes === 'vattacukor' && A.slice(3).every(a => E.FOODS[a.makes]) && A[0].kind === 'tyuk' && A[1].kind === 'tyuk' && A[2].kind === 'tehen'
      && A[0].makes === 'himtojas' && A[0].every === 45 && A[1].every === 45 && A[2].makes === 'tej' && A[2].every === 90;
  });
  test('animalState: ehes → termel → kesz a határon; óraugrásnál / NaN-nál nem dob hibát', () => {
    if (E.animalState({ fed: 0, ready: 0 }, T0) !== 'ehes' || E.animalState(null, T0) !== 'ehes') return false;
    const b = { fed: 1000, ready: 1045 };
    return E.animalState(b, 1000) === 'termel' && E.animalState(b, 1044.9) === 'termel' && E.animalState(b, 1045) === 'kesz' && E.animalState(b, 1e9) === 'kesz'
      && E.animalState(b, 5) === 'termel' && E.animalState(b, NaN) === 'termel';
  });
  test('feedAnimal: takarmány nélkül nem indít; takarmánnyal igen (a takarmány elfogy), kétszer nem', () => {
    if (E.feedAnimal(S, 0) !== false || E.farm[S] && E.farm[S].animals[0].fed) return false;
    P.holding = 'takarmany'; if (E.feedAnimal(S, 0) !== true || P.holding !== '') return false;
    const a = E.farm[S].animals[0]; if (a.fed !== T0 || a.ready !== T0 + 45) return false;
    P.holding = 'takarmany'; return E.feedAnimal(S, 0) === false && P.holding === 'takarmany' && a.ready === T0 + 45;
  });
  test('feedAnimal: rossz index / más kéz-tárgy nem etet', () => {
    P.holding = 'takarmany'; if (E.feedAnimal(S, 7) || E.feedAnimal(S, -1) || E.feedAnimal(S, 0.5) || E.feedAnimal(S, '0')) return false;
    P.holding = 'repa'; return E.feedAnimal(S, 0) === false && P.holding === 'repa';
  });
  test('collectAnimal: kész nélkül nem ad; tyúk tojást (45 mp), tehén tejet (90 mp); utána újra éhes, nincs duplán', () => {
    if (E.collectAnimal(S, 0)) return false;
    P.holding = 'takarmany'; E.feedAnimal(S, 0); P.holding = 'takarmany'; E.feedAnimal(S, 2);
    at(T0 + 44); if (E.collectAnimal(S, 0)) return false;
    at(T0 + 45); if (E.collectAnimal(S, 0) !== true || P.prodSack.himtojas !== 1 || E.collectAnimal(S, 0) !== false || P.prodSack.himtojas !== 1) return false;
    if (E.animalState(E.farm[S].animals[0], T0 + 45) !== 'ehes' || E.collectAnimal(S, 2)) return false;
    at(T0 + 90); return E.collectAnimal(S, 2) === true && P.prodSack.tej === 1 && E.animalState(E.farm[S].animals[2], T0 + 90) === 'ehes' && JSON.parse(localStorage.getItem('cica.sacks')).prod.tej === 1;
  });
  test('tele szatyor (99): a termék nem vész el, az állat „kész” marad', () => {
    P.holding = 'takarmany'; E.feedAnimal(S, 1); at(T0 + 50); P.prodSack.himtojas = 12;
    if (E.collectAnimal(S, 1) || E.animalState(E.farm[S].animals[1], T0 + 50) !== 'kesz') return false;
    P.prodSack.himtojas = 11; return E.collectAnimal(S, 1) === true && P.prodSack.himtojas === 12;
  });
  test('nincs büntetés: hosszú várakozás után is megetethető és gyűjthető', () => {
    at(T0 + 1e6); P.holding = 'takarmany'; if (!E.feedAnimal(S, 2)) return false;
    at(T0 + 1e7); return E.collectAnimal(S, 2) === true && P.prodSack.tej === 1 && E.farm[S].animals.length === 7;
  });
  test('óraugrás visszafelé: az állat időbélyegei vele tolódnak (nem termel előre, nem negatív)', () => {
    P.holding = 'takarmany'; E.feedAnimal(S, 0); at(T0 + 10); E.drawInterior ? enter() : 0; E.drawInterior();
    at(T0 - 5000); E.drawInterior(); const a = E.farm[S].animals[0];
    if (!(a.fed > 0) || !Number.isFinite(a.ready) || E.animalState(a, T0 - 5000) !== 'termel' || E.collectAnimal(S, 0)) return false;
    at(T0 - 5000 + 34.9); if (E.animalState(a, T0 - 5000 + 34.9) !== 'termel') return false;
    at(T0 - 5000 + 35); return E.animalState(a, T0 - 5000 + 35) === 'kesz' && E.farm[S].animals[1].fed === 0 && E.farm[S].animals[1].ready === 0;
  });
  test('E a ládánál: üres kézzel egy adag takarmány a zsákba (nem a kézbe), egész a zsák-határig; tele zsáknál üzenet', () => {
    const { L } = enter(); stand(L.feed); E.onUse(); if (P.feedSack !== 1 || P.holding !== '') return false;
    for (let i = 0; i < 20; i++) E.onUse(); return P.feedSack === E.FEED_SACK_MAX && /TELE/.test(E.hudMsg.text) && !!P.inHouse;
  });
  test('E a ládánál étellel a kézben: az étel a szatyorba, a takarmány a zsákba; tele szatyornál az étel nem vész el; a régi kézbeli takarmány a zsákba kerül', () => {
    const { L } = enter(); stand(L.feed);
    P.holding = 'repa'; E.onUse(); if (P.feedSack !== 1 || P.bag.repa !== 1 || P.holding !== '') return false;
    P.holding = 'repa'; P.bag.repa = 99; E.onUse(); if (!(P.holding === 'repa' && P.bag.repa === 99 && E.hudMsg.text === 'TELE A SZATYOR' && P.feedSack === 1)) return false;
    P.holding = 'takarmany'; E.onUse(); return P.holding === '' && P.feedSack === 2;
  });
  test('zsákok: egy zsák takarmány több állatot etet egyesével; a termék-zsákba gyűlik a termék; a tehén felváltva tejet, vajat, smoothie-t ad; a tyúk hímzett tojást', () => {
    P.feedSack = 3; at(T0); if (!E.feedAnimal(S, 0) || !E.feedAnimal(S, 1) || !E.feedAnimal(S, 2) || P.feedSack !== 0 || E.feedAnimal(S, 3)) return false;
    at(T0 + 100); for (const i of [0, 1, 2]) if (!E.collectAnimal(S, i)) return false;
    const got = [E.makesOf(S, 2)]; P.feedSack = 1; E.feedAnimal(S, 2); at(T0 + 300); E.collectAnimal(S, 2); got.push(E.makesOf(S, 2)); P.feedSack = 1; E.feedAnimal(S, 2); at(T0 + 500); E.collectAnimal(S, 2); got.push(E.makesOf(S, 2));
    return P.prodSack.himtojas === 2 && P.prodSack.tej === 1 && P.prodSack.vaj === 1 && P.prodSack.smoothie === 1 && got.join() === 'vaj,smoothie,tej';
  });
  test('zsákok: mentés / betöltés körút, sérült adat tisztítva; a termék-zsák egy lakóház asztalánál kirakható (hűtőbe is kerül, az asztalon látszik)', () => {
    P.feedSack = 5; P.prodSack.vaj = 2; P.prodSack.smoothie = 1; E.saveEconomy(); P.feedSack = 0; for (const k of Object.keys(P.prodSack)) delete P.prodSack[k]; E.loadEconomy();
    if (P.feedSack !== 5 || P.prodSack.vaj !== 2 || P.prodSack.smoothie !== 1) return false;
    E.applySacks({ feed: 1e9, prod: { vaj: -3, __proto__: 5, repa: 1e9, nincs: 2 } }); if (P.feedSack !== E.FEED_SACK_MAX || P.prodSack.vaj || P.prodSack.repa !== 12 || P.prodSack.nincs) return false;
    E.applySacks({ feed: 'x', prod: 7 }); if (P.feedSack !== 0 || Object.keys(P.prodSack).length) return false;
    const h = E.housesIn(SP.x, SP.y, 4000).find(x => x.type === 'lakohaz'); E.enterHouse(h); const L = E.bedroomLayout(P.inHouse.rw, P.inHouse.rh);
    P.prodSack.vaj = 2; P.prodSack.himtojas = 1; P.holding = ''; delete E.fridges[h.seed]; stand(L.kitchenTable); E.onUse();
    const ok = Object.keys(P.prodSack).length === 0 && E.fridges[h.seed].vaj === 2 && E.fridges[h.seed].himtojas === 1 && /KITETTED/.test(E.hudMsg.text);
    E.drawInterior(); E.leaveHouse(); delete E.fridges[h.seed]; return ok;
  });
  test('E az állatnál: takarmány nélkül üzenet, takarmánnyal etet, kész állatnál gyűjt (takarmány a kézben marad)', () => {
    const { L } = enter(); stand(animalZone(L, 0)); E.onUse(); if (E.farm[S] && E.farm[S].animals[0].fed || !/TAKARMÁNY/.test(E.hudMsg.text)) return false;
    P.holding = 'takarmany'; E.onUse(); if (P.holding !== '' || E.farm[S].animals[0].ready !== T0 + 45) return false;
    E.onUse(); if (!/TERMEL/.test(E.hudMsg.text)) return false;
    at(T0 + 46); P.holding = 'takarmany'; E.onUse(); return P.prodSack.himtojas === 1 && P.holding === 'takarmany' && /TOJÁS/.test(E.hudMsg.text);
  });
  test('minden állat és a láda elérhető: közepén és szélén állva is a saját zónája működik', () => seeds.slice(0, 30).every(s => {
    const { L } = enter(s);
    return [0, 1, 2].every(i => { const z = animalZone(L, i); return [[0, 0], [z.w / 2 - 3, 0], [3 - z.w / 2, 0], [0, z.h / 2 - 3]].every(([dx, dy]) => {
      if (E.farm[s]) E.farm[s].animals[i] = { fed: 0, ready: 0 }; P.holding = 'takarmany'; stand(z, dx, dy); E.onUse(); return E.farm[s].animals[i].fed > 0;
    }); }) && (() => { P.holding = ''; P.feedSack = 0; stand(L.feed, 3, 3); E.onUse(); const ok = P.feedSack === 1; P.feedSack = 0; return ok; })();
  }));
  test('kilépéskor a takarmány eltűnik a kézből (mint a dísz), az étel marad', () => {
    enter(); P.holding = 'takarmany'; E.leaveHouse(); if (P.holding !== '') return false;
    enter(); P.holding = 'kifli'; E.leaveHouse(); return P.holding === 'kifli';
  });
  test('hálózat: a hold átmegy a szerver cleanState-jén (≤ 12 karakter); a drawItem ismeretlen nevet sem dob hibával', () => {
    P.holding = 'takarmany'; const s = E.netState(); P.holding = '';
    try { E.drawItem(0, 0, 'ismeretlen'); E.drawItem(0, 0, 'takarmany'); } catch (e) { return false; }
    return s.hold === 'takarmany' && s.hold.length <= 12;
  });
  test('rajz: ÉHES / TERMEL / KÉSZ nagybetűs szavak, takarmány a kézben, hiba és NaN nélkül minden képernyőn', () => [[1280, 720], [568, 320], [360, 640]].every(([a, b]) => screen(a, b, () => {
    at(T0); enter(); E.farm[S] && (E.farm[S].animals = [0, 1, 2].map(() => ({ fed: 0, ready: 0 })));
    let w = watch(() => E.drawInterior()); if (w.bad || !w.texts.includes('ÉHES') || w.texts.includes('KÉSZ') || w.texts.includes('TERMEL')) return false;
    P.holding = 'takarmany'; E.feedAnimal(S, 0); P.holding = 'takarmany'; E.feedAnimal(S, 2); P.holding = 'takarmany';
    w = watch(() => E.drawInterior()); if (w.bad || !w.texts.includes('TERMEL') || !w.texts.includes('ÉHES')) return false;
    at(T0 + 46); w = watch(() => E.drawInterior()); if (w.bad || !w.texts.includes('KÉSZ') || !w.texts.includes('TERMEL')) return false;
    E.collectAnimal(S, 0); P.holding = ''; w = watch(() => E.drawInterior()); return !w.bad && !w.texts.includes('KÉSZ');
  })));
  test('koppintás az állatra / a ládára: odamegy (roomScale mellett is), és az E ott működik', () => screen(568, 320, () => {
    const { r, L } = enter(), V = E.roomView(r), px = z => [V.cx + (z.x - r.rw / 2) * V.k, V.cy + (z.y - r.rh / 2) * V.k];
    E.handleTap(...px(L.feed)); run(8); E.onUse(); if (P.feedSack < 1) return false;
    E.handleTap(...px(L.stall)); run(8); E.onUse(); return E.farm[S].animals[2].fed > 0;
  }));
  test('teljesítmény: drawInterior kész állatokkal is átlag ≤ 4 ms', () => {
    enter(); for (let i = 0; i < 3; i++) { P.holding = 'takarmany'; E.feedAnimal(S, i); } at(T0 + 100); E.drawInterior();
    const t0 = process.hrtime.bigint(); for (let i = 0; i < 50; i++) E.drawInterior();
    return Number(process.hrtime.bigint() - t0) / 1e6 / 50 <= 4;
  });
  // ----- mentés és fiók-szinkron (ADR-0027) -----
  const fill = () => {                                   // egy játszott tanya: öntözött paradicsom, vetett répa, etetett tyúk
    enter(); E.sow(S, 0, 'paradicsom'); at(T0 + 30); E.waterPlot(S, 0); E.sow(S, 3, 'repa'); P.holding = 'takarmany'; E.feedAnimal(S, 1); P.holding = '';
  };
  const snap = () => JSON.stringify(E.farm);
  test('mentés: a tanya körút a localStorage-on át (ágyások, öntözés, állatok), az idő nem változik', () => {
    fill(); const before = snap(); if (!localStorage.getItem('cica.farm')) return false;
    for (const k of Object.keys(E.farm)) delete E.farm[k]; E.loadEconomy();
    const f = E.farm[S]; return !!f && f.plots.length === 6 && f.animals.length === 7 && f.plots[0].crop === 'paradicsom' && f.plots[0].watered === true
      && f.plots[3].crop === 'repa' && f.plots[1] === null && f.animals[1].fed > 0 && f.animals[1].ready === f.animals[1].fed + 45 && f.animals[0].fed === 0
      && Math.abs(f.plots[0].t0 - JSON.parse(before)[S].plots[0].t0) <= 1;
  });
  test('betöltés: a sérült mentés nem dob hibát és tisztított (__proto__, szöveg-időbélyeg, óriás szám, hibás növény, rossz hosszúság)', () => {
    const now = T0, ok = (a, b) => a === b;
    const bad = JSON.parse('{"__proto__":[[],[]],"x":[[],[]],"7":[[null,null,null,null,null,null],[[0,0],[0,0],[0,0]]],'
      + '"5":[[[0,"abc",1],[9,' + now + ',0],[1,1e300,0],[0,' + (now + 1e9) + ',0],[0,' + now + ',"ja"],[2,' + (now - 10) + ',1],[0,' + now + ',0],[0,1,0]],'
      + '[["x",5],[' + (now - 5) + ',' + (now + 1e9) + '],[' + (now - 5) + ',' + (now + 30) + '],[0,0],[0,0]]],"6":"szoveg","8":[1,2],"9":null}');
    global.localStorage.setItem('cica.farm', JSON.stringify(bad)); global.localStorage.setItem('cica.farm', JSON.stringify(bad));
    for (const k of Object.keys(E.farm)) delete E.farm[k];
    E.loadEconomy();
    const f = E.farm[5];
    return ok(Object.keys(E.farm).sort().join(), '5,7') && f.plots.length === 6 && f.animals.length === 7 && ({}).plots === undefined
      && [0, 1, 4].every(i => f.plots[i] === null) && f.plots[2].t0 === now && f.plots[3].t0 === now && f.plots[5].crop === 'uborka' && f.plots[5].watered === true && Number.isFinite(f.plots[5].t0)
      && f.animals[0].fed === 0 && f.animals[1].fed === now - 5 && f.animals[1].ready === now + 40 && f.animals[2].fed === now - 5 && f.animals[2].ready === now + 30
      && E.farm[7].plots.every(p => p === null);
  });
  // jövőbeli időbélyeg (visszaállított óra / másik eszköz órája): vágás, nem eldobás – helyi mentésből és a fiókból is
  const viaStorage = o => { localStorage.setItem('cica.farm', JSON.stringify(o)); E.loadEconomy(); }, viaAcct = o => E.applyProgress({ farm: o });
  for (const [how, load] of [['helyi mentés', viaStorage], ['fiók', viaAcct]]) for (const jump of [600, 90000, 1e7])
    test(`betöltés (${how}): ${jump} mp-cel jövőbeli t0/fed a mostanira vágva, a termés és az etetés nem vész el`, () => {
      const f = T0 + jump;
      load({ [S]: [[[0, f, 0], [1, T0 - 20, 0], null, null, null, [2, f, 1]], [[f, f + 45], [T0 - 10, T0 + 35], [f, f + 90]]] });
      E.waterPlot(S, 2);                                    // a farmNow() sem tolhatja el a vágott időbélyegeket
      const q = E.farm[S]; if (!q || !q.plots[0] || !q.plots[5]) return false;
      return q.plots[0].t0 === T0 && q.plots[5].t0 === T0 && q.plots[5].watered && q.plots[1].t0 === T0 - 20
        && q.animals[0].fed === T0 && q.animals[0].ready === T0 + 45 && q.animals[1].fed === T0 - 10 && q.animals[1].ready === T0 + 35 && q.animals[2].ready === T0 + 90;
    });
  test('betöltés visszaállított óra után: a farmNow() nem tolja el még egyszer a már vágott időbélyeget', () => {
    fill(); const packed = JSON.parse(localStorage.getItem('cica.farm'));   // az óra itt T0 + 30
    at(T0 - 5000); viaAcct(packed); E.waterPlot(S, 2);
    const q = E.farm[S]; return q.plots[0].t0 === T0 - 5000 && q.plots[3].t0 === T0 - 5000 && q.animals[1].fed === T0 - 5000 && q.animals[1].ready === T0 - 4955;
  });
  test('betöltés: a „ready” legfeljebb fed + every', () => {
    viaStorage({ [S]: [[null, null, null, null, null, null], [[T0 - 5, T0 + 5000], [0, 0], [T0 - 5, T0 + 5000]]] });
    const a = E.farm[S].animals; return a[0].ready === T0 + 40 && a[2].ready === T0 + 85;
  });
  test('betöltés: sérült JSON / nem objektum nem dob hibát, üres tanya lesz', () => {
    fill(); for (const v of ['{rossz', '[]', '5', '"x"', 'null']) { global.localStorage.setItem('cica.farm', v); E.loadEconomy(); if (Object.keys(E.farm).length) return false; }
    return true;
  });
  test('betöltés: legfeljebb 1000 tanya (FRIDGES_MAX), a többi eldobódik', () => {
    const o = {}; for (let i = 0; i < 1100; i++) o[200000 + i] = [[[0, T0, 0], null, null, null, null, null], [[0, 0], [0, 0], [0, 0]]];
    global.localStorage.setItem('cica.farm', JSON.stringify(o)); E.loadEconomy(); return Object.keys(E.farm).length === 1000;
  });
  test('fiók-szinkron: a buildProgress tartalmazza a tanyát (kompakt, ≤ 150 tanya), és az applyProgress tisztítva tölti be', () => {
    fill(); const pr = E.buildProgress(); if (!pr.farm || !pr.farm[S]) return false;
    for (let i = 0; i < 400; i++) E.farm[300000 + i] = { plots: [{ crop: 'uborka', t0: T0 + 0.123456789, watered: true }, { crop: 'repa', t0: T0, watered: true }, { crop: 'paradicsom', t0: T0, watered: true }, { crop: 'repa', t0: T0, watered: false }, { crop: 'repa', t0: T0, watered: false }, { crop: 'repa', t0: T0, watered: false }], animals: [{ fed: T0, ready: T0 + 45 }, { fed: T0, ready: T0 + 45 }, { fed: T0, ready: T0 + 45 }] };
    const big = E.buildProgress(); if (Object.keys(big.farm).length !== 150) return false;
    const txt = JSON.stringify({ t: 'save', progress: { rev: 1, ...big } }); if (txt.length > 30000) return false;
    for (let i = 0; i < 1000; i++) { E.fridges[100000 + i] = { kifli: 4, tojas: 4, croissant: 4, repa: 4, paradicsom: 4, virsli: 4 }; E.xmas[100000 + i] = [0, 1, 2]; }
    if (JSON.stringify({ t: 'save', progress: { rev: 1, ...E.buildProgress() } }).length >= 50000) return false;   // a legrosszabb eset együtt is a szerver határa alatt
    for (const k of Object.keys(E.fridges)) delete E.fridges[k]; for (const k of Object.keys(E.xmas)) delete E.xmas[k];
    for (const k of Object.keys(E.farm)) delete E.farm[k];
    const bad = JSON.parse(JSON.stringify(pr)); bad.farm['__proto__'] = [[], []]; bad.farm['q'] = [[], []]; bad.farm[S][0][0] = [77, T0, 0];
    E.applyProgress(bad);
    return Object.keys(E.farm).join() === String(S) && E.farm[S].plots[0] === null && E.farm[S].plots[3].crop === 'repa' && E.farm[S].animals[1].fed > 0
      && JSON.parse(localStorage.getItem('cica.farm'))[S] !== undefined;
  });
  test('fiók-szinkron: a tanya-változás (vetés) a mentést is jelzi (acct dirty), a szerver alapállása törli a tanyát', () => {
    fill(); E.applyProgress({}); return Object.keys(E.farm).length === 0 && localStorage.getItem('cica.farm') === '{}';
  });
  test('fiók-szinkron: méret-őr – a valódi legrosszabb eset is ≤ 45 000, és a sorrend farm → fák → hűtők', () => {
    const FK = Object.keys(E.FOODS), size = p => JSON.stringify({ t: 'save', progress: { rev: 999999, ...p } }).length, ID = 4294000000;   // 10 jegyű házkulcsok
    const worst = nf => {
      P.money = 1e9; for (const k of FK) P.bag[k] = 99;
      for (let i = 0; i < 150; i++) {
        E.fridges[ID + i] = Object.fromEntries(FK.map(k => [k, 3])); E.xmas[ID + i] = [0, 1, 2];   // 24 db, mind a 8 fajta
        if (i < nf) E.farm[ID + i] = { plots: Array.from({ length: 6 }, () => ({ crop: 'uborka', t0: 1.8e9, watered: true })), animals: [0, 1, 2, 3, 4, 5, 6].map(() => ({ fed: 1.8e9, ready: 1.8e9 + 90 })) };
      }
      E.snowmen.length = 0; for (let i = 0; i < 40; i++) E.snowmen.push({ x: -1234567, y: -1234567, s: 3, year: 926000 });
    };
    try {
      if (FK.length < 8) return false;
      worst(150); const a = E.buildProgress(), nA = Object.keys(a.farm).length;
      if (size(a) > 45100 || nA >= 150 || (nA > 0 ? Object.keys(a.xmas).length !== 150 : Object.keys(a.xmas).length < 100) || Object.keys(a.fridges).length !== 150 || a.snowmen.length !== 40) return false;   // 11 fajtás hűtőkkel (ADR-0046) előbb a tanyák esnek ki, majd a fák vége
      
      if (Object.keys(a.farm).join() !== Object.keys(E.farm).slice(0, nA).join() || JSON.stringify(E.buildProgress()) !== JSON.stringify(a)) return false;   // az eleje marad, determinisztikus
      if (Object.keys(E.farm).length !== 150 || Object.keys(E.fridges).length !== 150) return false;   // a helyi állás érintetlen
      for (const k of Object.keys(E.fridges)) E.fridges[k] = Object.fromEntries(FK.map(f => [f, 'x'.repeat(50)]));   // mesterségesen óriás hűtők
      const b = E.buildProgress(); return size(b) <= 45100 && Object.keys(b.farm).length === 0 && Object.keys(b.xmas).length === 0 && Object.keys(b.fridges).length > 0 && Object.keys(b.fridges).length < 150;
    } finally { clr(E.fridges); clr(E.xmas); E.snowmen.length = 0; }
  });
  test('kijelentkezés: a tanya a memóriából és a mentésből is törlődik', () => {
    fill(); E.acctLogout(); const ok = Object.keys(E.farm).length === 0 && localStorage.getItem('cica.farm') === '{}'; E.acctClear(); return ok;
  });
  reset(); E.saveEconomy(); E.setWorldClock(() => Date.now() / 1000);
})();

// --- Fiók: belépés / regisztráció, a játékállás (pénz, szatyor, hűtő, díszek, hóemberek) szinkronja a szerverrel (ADR-0026) ---
(() => {
  const E = G, sent = [], fakeWs = { send: m => sent.push(m) }, js = () => sent.map(m => JSON.parse(m)), last = t => js().filter(m => m.t === t).pop();
  const clr = o => { for (const k of Object.keys(o)) delete o[k]; };
  const fresh = () => { E.acctClear(); sent.length = 0; E.net.ws = fakeWs; E.net.online = true; E.player.money = 500; clr(E.player.bag); clr(E.fridges); clr(E.xmas); E.player.holding = ''; E.snowmen.length = 0; E.player.name = 'Szofi'; };
  const done = () => { E.acctClear(); E.net.ws = null; E.net.online = false; E.player.name = 'Szofi'; E.player.money = 500; clr(E.player.bag); clr(E.fridges); clr(E.xmas); E.player.holding = ''; E.snowmen.length = 0; E.saveEconomy(); };
  const test = (name, f) => { let ok = false; try { fresh(); ok = f() === true; } catch (e) { console.error(String(e)); } done(); check('fiók: ' + name, ok); };
  const PRG = { money: 1234, bag: { kifli: 2 }, hand: 'tojas', fridges: { '5': { tojas: 3 } }, xmas: { '5': [0, 2] }, snowmen: [] };

  test('regisztráció: a játékállást is elküldi, a kérés kicsi kerete (t) elöl áll (a szerver csak így fogad nagy üzenetet)', () => {
    E.player.money = 777; E.player.bag.virsli = 1; E.acctRegister('Cica Mici', 'titok12');
    const raw = sent[0], m = JSON.parse(raw);
    return raw.startsWith('{"t":"register"') && m.name === 'Cica Mici' && m.pass === 'titok12' && m.progress.money === 777 && m.progress.bag.virsli === 1 && m.progress.rev === 1;
  });
  test('belépés: csak név + jelszó megy; offline (nincs kapcsolat) érthető üzenet, nem dob hibát', () => {
    E.acctLogin('Cica Mici', 'titok12'); const a = last('login') && !last('login').progress;
    E.net.online = false; sent.length = 0; E.acctLogin('x', 'y'); return a && sent.length === 0 && /kapcsolat|szerver/i.test(E.acct.msg);
  });
  test('belépés után a szerveren lévő állás lecseréli a helyit (pénz, szatyor, hűtő, díszek, kéz), a token és a rev mentődik', () => {
    E.acctLogin('Cica Mici', 'titok12');
    E.netReceive(JSON.stringify({ t: 'auth_ok', name: 'Cica Mici', token: 'tok.en', progress: PRG, rev: 7 }));
    const saved = JSON.parse(localStorage.getItem('cica.acct'));
    return E.player.money === 1234 && E.player.bag.kifli === 2 && E.player.holding === 'tojas' && E.fridges[5].tojas === 3 && E.xmas[5].join() === '0,2'
      && E.acct.name === 'Cica Mici' && E.acct.rev === 7 && !E.acct.dirty && E.player.name === 'Cica Mici'
      && saved.token === 'tok.en' && saved.rev === 7 && localStorage.getItem('cica.wallet') === '1234';
  });
  test('belépés üres szerver-állással (új fiók): a helyi állás marad, és felmegy a szerverre', () => {
    E.player.money = 321; E.acctLogin('Cica Mici', 'titok12');
    E.netReceive(JSON.stringify({ t: 'auth_ok', name: 'Cica Mici', token: 'a.b', progress: null, rev: 0 }));
    if (E.player.money !== 321 || !E.acct.dirty) return false;
    E.acctTick(6); const m = last('save'); return !!m && m.progress.money === 321 && m.progress.rev === 1 && js()[js().length - 1].t === 'save';
  });
  test('mentés: változás után legfeljebb 5 mp-enként egy üzenet, válaszig nincs újabb, a visszaigazolás után csak új változásra', () => {
    E.acctLogin('Cica Mici', 'titok12'); E.netReceive(JSON.stringify({ t: 'auth_ok', name: 'Cica Mici', token: 'a.b', progress: PRG, rev: 2 })); sent.length = 0;
    E.acctTick(10); if (sent.length) return false;                           // nincs változás: nincs mentés
    E.player.money += 50; E.saveEconomy(); E.acctTick(1); if (sent.length) return false;   // túl korai
    E.acctTick(5); const n1 = js().filter(m => m.t === 'save').length; if (n1 !== 1 || last('save').progress.rev !== 3 || last('save').progress.money !== 1284) return false;
    E.acctTick(10); if (js().filter(m => m.t === 'save').length !== 1) return false;       // válaszig vár
    E.player.money += 1; E.saveEconomy();                                                   // közben újabb változás
    E.netReceive(JSON.stringify({ t: 'saved', ok: true, rev: 3 })); if (E.acct.rev !== 3 || !E.acct.dirty) return false;
    E.acctTick(6); if (last('save').progress.rev !== 4 || last('save').progress.money !== 1285) return false;
    E.netReceive(JSON.stringify({ t: 'saved', ok: true, rev: 4 })); const n = sent.length; E.acctTick(20); return !E.acct.dirty && sent.length === n;
  });
  test('vendégként (nincs belépve) a változás nem küld semmit a szerverre', () => {
    E.player.money = 9; E.saveEconomy(); E.acctTick(30); return sent.length === 0 && !E.acct.dirty;
  });
  test('elavult mentés (másik eszközön újabb állás): letölti a szerver állását és azt fogadja el', () => {
    E.acctLogin('Cica Mici', 'titok12'); E.netReceive(JSON.stringify({ t: 'auth_ok', name: 'Cica Mici', token: 'a.b', progress: PRG, rev: 2 }));
    E.player.money = 5; E.saveEconomy(); E.acctTick(6); sent.length = 0;
    E.netReceive(JSON.stringify({ t: 'saved', ok: false, stale: true, rev: 9 }));
    if (!last('auth') || last('auth').token !== 'a.b') return false;
    E.netReceive(JSON.stringify({ t: 'auth_ok', name: 'Cica Mici', token: 'a.b', progress: { ...PRG, money: 4000 }, rev: 9 }));
    return E.player.money === 4000 && E.acct.rev === 9 && !E.acct.dirty;
  });
  test('újratöltés (token): kapcsolódáskor auth; a szerver újabb állása (rev) nyer, a helyi el nem mentett változás megmarad', () => {
    E.acctOnOpen(); if (sent.length) return false;                         // token nélkül nincs auth
    localStorage.setItem('cica.acct', JSON.stringify({ name: 'Cica Mici', token: 'a.b', rev: 3, dirty: true })); E.acctRestore();
    E.acctOnOpen(); if (!last('auth') || last('auth').token !== 'a.b') return false;
    E.player.money = 4242;                                                  // a helyi, el nem mentett állás
    E.netReceive(JSON.stringify({ t: 'auth_ok', name: 'Cica Mici', token: 'a.b', progress: { ...PRG, money: 1 }, rev: 3 }));
    if (E.player.money !== 4242 || !E.acct.dirty) return false;           // azonos rev + helyi változás: a helyi marad, feltöltődik
    E.acctOnOpen(); E.netReceive(JSON.stringify({ t: 'auth_ok', name: 'Cica Mici', token: 'a.b', progress: { ...PRG, money: 99 }, rev: 8 }));
    return E.player.money === 99 && E.acct.rev === 8 && !E.acct.dirty;
  });
  test('lejárt token / hibás belépés: üzenet, a token törlődik (lejáratnál), az állás nem változik', () => {
    localStorage.setItem('cica.acct', JSON.stringify({ name: 'Cica Mici', token: 'a.b', rev: 3, dirty: false })); E.acctRestore(); E.player.money = 55;
    E.acctOnOpen(); E.netReceive(JSON.stringify({ t: 'auth_err', msg: 'Lejárt a belépés – lépj be újra', expired: true }));
    const a = E.acct.token === '' && E.acct.msg.length > 0 && E.player.money === 55 && JSON.parse(localStorage.getItem('cica.acct') || 'null') === null;
    E.acctLogin('x', 'y'); E.netReceive(JSON.stringify({ t: 'auth_err', msg: 'Hibás név vagy jelszó' }));
    return a && E.acct.msg === 'Hibás név vagy jelszó' && E.player.money === 55;
  });
  test('kilépés: logout üzenet, a token törlődik, a fiók állása NEM marad a gépen (alapállapot), és nem küld több mentést', () => {
    E.acctLogin('Cica Mici', 'titok12'); E.netReceive(JSON.stringify({ t: 'auth_ok', name: 'Cica Mici', token: 'a.b', progress: PRG, rev: 2 })); sent.length = 0;
    E.acctLogout();
    if (!last('logout')) return false;
    const n = sent.length; E.acctTick(30); E.player.money += 1; E.saveEconomy(); E.acctTick(30);
    return sent.length === n && E.acct.token === '' && E.player.money === 501 && E.player.holding === '' && Object.keys(E.fridges).length === 0 && Object.keys(E.xmas).length === 0
      && Object.keys(E.player.bag).length === 0 && localStorage.getItem('cica.acct') === null && E.player.name === 'Szofi';
  });
  test('a szerver állása tisztítva töltődik be: negatív/túl nagy/ismeretlen értékek, __proto__, rossz típus, túl sok elem', () => {
    const bad = { money: -5, bag: { kifli: 1e12, kavics: 3, tojas: 2.5, repa: 4 }, hand: 'maci', fridges: JSON.parse('{"__proto__":{"kifli":2},"x":{"kifli":1},"7":{"kifli":99,"kavics":1,"tojas":-1}}'),
      xmas: JSON.parse('{"__proto__":[0],"3":[0,0,1,7,-1,"x",2,1],"a":[1]}'), snowmen: [{ x: 1, y: 2, s: 9, year: 0 }, 'x', null, { x: 'a', y: 1, s: 1, year: 0 }] };
    E.applyProgress(bad);
    return E.player.money === 500 && E.player.bag.kifli === 99 && !('kavics' in E.player.bag) && E.player.bag.repa === 4 && Number.isInteger(E.player.bag.tojas || 0)
      && E.player.holding === '' && Object.keys(E.fridges).join() === '7' && E.fridges[7].kifli === 24 && !('kavics' in E.fridges[7]) && Object.keys(E.xmas).join() === '3' && E.xmas[3].join() === '0,1,2'
      && E.snowmen.length === 0 && ({}).kifli === undefined;
  });
  test('értelmetlen szerver-válasz (nem objektum / tömb / szöveg) nem dob hibát és nem rontja az állást', () => {
    E.player.money = 321; for (const p of [null, 5, 'x', [], [1, 2]]) E.applyProgress(p);
    for (const m of ['{rossz', '[]', '"x"', '{"t":"auth_ok","progress":"x"}', '{"t":"saved"}', '{"t":"auth_ok","name":5,"token":7}']) E.netReceive(m);
    return E.player.money === 321 || E.player.money === 500;
  });
  test('a mentett állás mérete korlátos: 1000 hűtő + 1000 díszes ház is a szerver 50 000 karakteres határa alatt marad', () => {
    for (let i = 0; i < 1000; i++) { E.fridges[100000 + i] = { kifli: 4, tojas: 4, croissant: 4, repa: 4, paradicsom: 4, virsli: 4 }; E.xmas[100000 + i] = [0, 1, 2]; }
    const pr = E.buildProgress(); return JSON.stringify({ t: 'save', progress: { rev: 1, ...pr } }).length < 50000 && Object.keys(pr.fridges).length <= 150;
  });
  test('az űrlap (DOM) felépül és követi a fiók állapotát: gomb felirata, üzenet, bejelentkezett nézet (kamu DOM-mal)', () => {
    const els = [], mk = () => { const e = { style: {}, textContent: '', append() {}, appendChild() {}, children: [] }; els.push(e); return e; };
    const doc0 = global.document, g0 = global.G, raf0 = rafCb, L0 = { ...listeners }; let ok = false;
    global.document = { getElementById: mkCanvas, createElement: mk, body: { appendChild() {}, classList: { toggle() {} } } };
    try {
      eval(src); const g = global.G;
      const open = els[0], info = els[3];                       // sorrend: gomb, panel, cím, infó, ...
      const a = /Belépés/.test(open.textContent);
      g.net.ws = fakeWs; g.net.online = true; g.acctLogin('x', 'y'); g.netReceive(JSON.stringify({ t: 'auth_err', msg: 'Hibás név vagy jelszó' }));
      const b = info.textContent === 'Hibás név vagy jelszó';
      g.netReceive(JSON.stringify({ t: 'auth_ok', name: 'Cica Mici', token: 'a.b', progress: PRG, rev: 2 }));
      ok = a && b && /Cica Mici/.test(open.textContent) && /✓/.test(open.textContent);
      g.acctClear(); g.net.ws = null; g.net.online = false; localStorage.removeItem('cica.acct');
    } finally { global.document = doc0; global.G = g0; rafCb = raf0; Object.assign(listeners, L0); }
    return ok;
  });
  test('az űrlapba gépelt billentyűk (E, T, nyilak) nem játékparancsok; a vászonra igen', () => {
    listeners.keydown({ key: 'q', target: { tagName: 'INPUT' } }); const a = !E.keys.q;
    listeners.keyup({ key: 'q', target: { tagName: 'INPUT' } }); listeners.keydown({ key: 'q', target: { tagName: 'CANVAS' } }); const b = !!E.keys.q;
    listeners.keyup({ key: 'q', target: { tagName: 'CANVAS' } }); return a && b && !E.keys.q;
  });
})();

// --- Eladás a boltban (falu-terv, 4. feladat) ---
(() => {
  const E = G;
  const clear = o => { for (const k of Object.keys(o)) delete o[k]; };
  const reset = () => { E.player.money = 500; clear(E.player.bag); clear(E.player.basket); E.player.holding = ''; E.player.sitting = null; E.player.inHouse = null; E.player.riding = null; };
  const test = (name, f) => { let ok = false; try { reset(); ok = f() === true; } catch (e) { console.error(String(e)); } reset(); check('eladás: ' + name, ok); };
  const shopHouse = () => ({ ...E.housesIn(SP.x, SP.y, 4000).find(x => x.type === 'bolt') });
  const enter = () => { E.enterHouse(shopHouse()); P_noSale(); return E.player.inHouse; };
  const goTo = z => { E.player.ix = z.x; E.player.iy = z.y; };
  test('SELL_PRICE: répa 25, paradicsom 35, uborka 30, tojás 30, tej 40; a többi nem eladható', () => {
    const P = E.SELL_PRICE;
    return P.repa === 25 && P.paradicsom === 35 && P.uborka === 30 && P.tojas === 30 && P.tej === 40 && Object.keys(P).length === 10 && P.himtojas === 60 && P.vaj === 50 && P.smoothie === 65 && P.csokinyuszi === 45 && P.vattacukor === 40 && Object.keys(P).every(k => P[k] === Math.round(E.FOODS[k].price / 2 / 5) * 5);
  });
  test('sellable: csak a SELL_PRICE-os, nem üres fajták, a FOODS sorrendjében', () => {
    E.player.bag.kifli = 2; E.player.bag.tej = 1; E.player.bag.repa = 3; E.player.bag.uborka = 0;
    const s = E.sellable(E.player.bag); return JSON.stringify(s) === JSON.stringify(['tojas', 'repa', 'tej'].filter(k => E.player.bag[k] > 0).sort((a, b) => Object.keys(E.FOODS).indexOf(a) - Object.keys(E.FOODS).indexOf(b)));
  });
  test('sellKind: az egész készlet, n × ár, a pénz nő, a készlet nullázódik, üzenet', () => {
    E.player.bag.repa = 3; const r = E.sellKind('repa');
    return r.ok && r.n === 3 && r.total === 75 && E.player.money === 575 && !E.player.bag.repa && r.msg === '3 × 25 = 75 Ft';
  });
  test('sellKind kétszer: másodszor 0, nincs duplázás', () => {
    E.player.bag.tej = 2; E.sellKind('tej'); const m = E.player.money; const r = E.sellKind('tej');
    return !r.ok && r.n === 0 && r.total === 0 && E.player.money === m && m === 580;
  });
  test('sellKind: ismeretlen / nem eladható / 0 készlet nem ad pénzt', () => {
    E.player.bag.kifli = 2; E.player.bag.paradicsom = 0;
    const rs = ['nincs', 'kifli', 'paradicsom', '', null, undefined, '__proto__', 'constructor'].map(k => E.sellKind(k));
    return rs.every(r => !r.ok && r.n === 0 && r.total === 0) && E.player.money === 500 && E.player.bag.kifli === 2;
  });
  test('sellKind: a kézben lévőt nem adja el', () => {
    E.player.holding = 'tojas'; E.player.bag.tojas = 1; E.sellKind('tojas');
    return E.player.holding === 'tojas' && E.player.money === 530;
  });
  test('sellKind: sérült készlet (NaN, tört, negatív) nem ad pénzt', () => {
    for (const v of [NaN, -3, 1.5, Infinity]) { E.player.bag.repa = v; if (E.sellKind('repa').ok || E.player.money !== 500) return false; }
    return true;
  });
  test('E az eladó-zónánál: az első eladható fajta, üzenet 3 × 25 = 75 Ft, a következő E a következő fajta', () => {
    const r = enter(), L = E.shopLayout(r.rw, r.rh); E.player.bag.repa = 3; E.player.bag.tej = 1; E.player.bag.kifli = 4;
    goTo(L.sell); E.onUse(); const a = E.hudMsg.text === '3 × 25 = 75 Ft' && E.player.money === 575 && !E.player.bag.repa && E.player.bag.tej === 1;
    E.onUse(); return a && E.player.money === 615 && !E.player.bag.tej && E.player.bag.kifli === 4 && E.player.inHouse === r;
  });
  test('E az eladó-zónánál, nincs eladható: kép + NINCS ELADNI VALÓ, a pénz marad', () => {
    const r = enter(), L = E.shopLayout(r.rw, r.rh); E.player.bag.kifli = 2;
    goTo(L.sell); E.onUse(); return /NINCS ELADNI VALÓ/.test(E.hudMsg.text) && E.player.money === 500;
  });
  test('a pultnál a vásárlás változatlan (a legközelebbi zóna nyer)', () => {
    const r = enter(), L = E.shopLayout(r.rw, r.rh); E.player.bag.repa = 2; E.basketAdd('kifli');
    goTo(L.counter); E.onUse(); return E.player.money === 460 && E.player.bag.repa === 2 && E.player.bag.kifli === 1;
  });
  test('drawShop / drawWordCard eladnivalóval nem dob, a zóna közelében sem', () => {
    const r = enter(), L = E.shopLayout(r.rw, r.rh); E.player.bag.repa = 3; E.player.bag.tej = 2; goTo(L.sell);
    E.drawShop(100, 100, r.rw, r.rh); E.drawInterior(); E.drawWordCard(50, 50, 'repa', 'RÉPA'); return typeof E.drawWordCard === 'function';
  });
  const below = (S, d) => goTo({ x: S.counter.x, y: S.counter.y + d });
  test('a pult előtt (23–56 px) teli kosárral mindig a FIZETÉS nyer, és a második E sem adja el a most vett árut', () => {
    for (let d = 23; d <= 55; d += 3) {
      reset(); const r = enter(), S = E.shopLayout(r.rw, r.rh); E.basketAdd('paradicsom'); E.player.bag.tej = 1; below(S, d);
      const m = E.player.money; E.onUse(); if (E.player.money !== m - E.FOODS.paradicsom.price || E.player.bag.paradicsom !== 1 || E.player.bag.tej !== 1) return false;
      E.onUse(); if (E.player.bag.paradicsom !== 1 || E.player.bag.tej !== 1) return false;
    }
    return true;
  });
  test('az eladó-zóna a valódi szobákban külön áll: a két pult köre nem ér össze', () => {
    for (let rw = 760; rw <= 820; rw += 20) for (let rh = 560; rh <= 600; rh += 10) { const S = E.shopLayout(rw, rh); if (Math.hypot(S.sell.x - S.counter.x, S.sell.y - S.counter.y) <= 112) return false; }
    return true;
  });
  test('eladáskor és fizetéskor az áru átadása látszik (shopFx), majd eltűnik; NaN nélkül', () => {
    const r = enter(), S = E.shopLayout(r.rw, r.rh); E.player.bag.repa = 2; goTo(S.sell); E.onUse(); const f = E.shopFx();
    if (!f || f.ids.join() !== 'repa,repa' || f.to.y >= S.sell.y) return false; const t0 = E.time;
    try { E.drawInterior(); E.setTime(t0 + 0.4); E.drawInterior(); if (!E.shopFx()) return false; E.setTime(t0 + 2); E.drawInterior(); return !E.shopFx(); } finally { E.setTime(t0); }
  });
  test('rajz: a PÉNZTÁR felirat a pulton van, sem az ELAD tábla, sem a kártyák nem takarják', () => {
    const r = enter(), S = E.shopLayout(r.rw, r.rh), c = S.counter; Object.assign(E.player.bag, { repa: 3, tej: 2, tojas: 1, uborka: 4, paradicsom: 5 }); goTo(S.sell);
    const rects = []; let lab = null;
    ctxStub.fillRect = (x, y, w, h) => rects.push([x, y, w, h]); ctxStub.fillText = (t, x, y) => { if (/PÉNZTÁR/.test(t)) { lab = { x, y }; rects.length = 0; } };
    try { E.drawShop(0, 0, r.rw, r.rh); } finally { delete ctxStub.fillRect; delete ctxStub.fillText; }
    if (!lab || Math.abs(lab.x - c.x) > 1 || lab.y > c.y + c.h / 2 || lab.y - 10 < c.y - c.h / 2) return false;
    return rects.length > 5 && rects.every(([x, y, w, h]) => x >= lab.x + 40 || x + w <= lab.x - 40 || y >= lab.y + 2 || y + h <= lab.y - 9);
  });
  // betűméret-érzékeny szélességmérés: a félkövér 20 px szélesebb, mint a 14 px-es
  const fontW = t => { const f = String(ctxStub.font), px = +(/(\d+)px/.exec(f) || [0, 14])[1]; return { width: String(t).length * px * (/bold/.test(f) ? 0.62 : 0.5) }; };
  const PHONES = [[568, 320], [667, 375], [844, 390], [740, 447]];
  const onScreen = (w, h, f) => { const old = [window.innerWidth, window.innerHeight]; window.innerWidth = w; window.innerHeight = h; ctxStub.measureText = fontW; E.resize(); try { return f(); } finally { delete ctxStub.measureText; window.innerWidth = old[0]; window.innerHeight = old[1]; E.resize(); } };
  const fullBag = () => { for (const k of Object.keys(E.FOODS)) E.player.bag[k] = 99; };
  test('HUD házban, fekvő telefonon: nem takarja a tanya és a bolt zónáit, a menüsorokat sem; a képen belül marad', () => PHONES.every(([w, h]) => onScreen(w, h, () => {
    for (const type of ['bolt']) for (const money of [500, 1e9]) for (const [rw, rh] of [[760, 560], [820, 560], [760, 600], [820, 600], [790, 577]]) for (const menu of [false, true]) {
      reset(); E.enterHouse({ ...shopHouse(), type }); const r = E.player.inHouse; r.rw = rw; r.rh = rh; E.player.money = money; fullBag();
      if (menu) { if (type !== 'tanya') continue; E.player.seedPlot = 0; }
      E.drawInterior(); const b = E.ecoHudBox(), V = E.roomView(r), F = E.shopLayout(rw, rh);
      const Z = [...F.shelves, F.counter, F.sell, F.basketSpot];
      const R = [...Z, { ...F.exit, w: 52, h: 20 }].map(z => ({ x: V.cx + (z.x - z.w / 2 - rw / 2) * V.k, y: V.cy + (z.y - z.h / 2 - rh / 2) * V.k, w: z.w * V.k, h: z.h * V.k })).concat(menu ? E.menuLayout(E.W, E.H).rows : []);
      E.player.seedPlot = null;
      if (b.x < 0 || b.y < 0 || b.x + b.w > E.W || b.y + b.h > E.H || R.some(z => z.x < b.x + b.w && b.x < z.x + z.w && z.y < b.y + b.h && b.y < z.y + z.h)) return false;
    }
    return true;
  })));
  test('HUD: a doboz a valóban rajzolt betűvel mér – minden felirat belefér (kint és házban)', () => [[1280, 720], [568, 320]].every(([w, h]) => onScreen(w, h, () => [500, 123456, 1e9].every(money => [false, true].every(inside => {
    reset(); if (inside) enter(); E.player.money = money; E.player.bag.repa = 1; E.showMsg(''); const T = [];
    ctxStub.fillText = (t, x, y) => { const tw = fontW(t).width; T.push({ l: ctxStub.textAlign === 'right' ? x - tw : x, r: ctxStub.textAlign === 'right' ? x : x + tw, y, t }); };
    try { E.drawEconomyHud(); } finally { delete ctxStub.fillText; }
    const b = E.ecoHudBox(); return T.some(q => q.t.includes(String(money))) && T.every(q => q.l >= b.x && q.r <= b.x + b.w && q.y > b.y && q.y <= b.y + b.h);
  })))));
  test('a pénz-HUD nem fedi a fiók-gombot (jobb felül), fekvő telefonon sem', () => {
    const old = [window.innerWidth, window.innerHeight];
    try {
      for (const [w, h] of [[1280, 720], [800, 360], [667, 375], [568, 320]]) {
        window.innerWidth = w; window.innerHeight = h; E.resize(); E.player.bag.repa = 3; E.player.bag.tej = 1;
        E.drawEconomyHud(); const b = E.ecoHudBox();
        if (!b || b.y < E.ACCT_BTN_BOTTOM || b.x + b.w > E.W || b.y + b.h > E.H) return false;
      }
      return true;
    } finally { window.innerWidth = old[0]; window.innerHeight = old[1]; E.resize(); }
  });
})();

// --- Sziget: a part, a tenger és a szigeten tartás ---
(() => {
  const test = (name, fn) => { let ok = false; try { ok = !!fn(); } catch (e) { console.error(e); } check('sziget: ' + name, ok); };
  const B = World.islandBounds(), M = 60, E = 0.001, P = G.player;
  const inside = p => p.x >= B.x0 + M - E && p.x <= B.x1 - M + E && p.y >= B.y0 + M - E && p.y <= B.y1 - M + E;
  const reset = () => { for (const k of Object.keys(G.keys)) G.keys[k] = false; G.navClear(); P.inHouse = null; P.riding = null; P.holding = ''; P.x = SP.x; P.y = SP.y; };
  // a négy part: a kifelé mutató irány, és a part mentén több, akadálytól mentes indulópont 200 px-re a szélétől
  const SIDES = [['nyugat', -1, 0], ['kelet', 1, 0], ['észak', 0, -1], ['dél', 0, 1]].map(([name, dx, dy]) => {
    const pts = [];
    for (let k = 0.04; k < 0.97; k += 0.06) {
      const along = v => B[v + '0'] + (B[v + '1'] - B[v + '0']) * k;
      const x = dx ? (dx < 0 ? B.x0 + 200 : B.x1 - 200) : along('x'), y = dy ? (dy < 0 ? B.y0 + 200 : B.y1 - 200) : along('y');
      if (G.lineClear(x, y, x + dx * 135, y + dy * 135, 30)) pts.push({ x, y });
    }
    return { name, dx, dy, pts };
  });
  const atCoast = (p, s) => Math.abs((s.dx < 0 ? p.x - B.x0 : s.dx > 0 ? B.x1 - p.x : s.dy < 0 ? p.y - B.y0 : B.y1 - p.y) - M) < 1;

  test('COAST_MARGIN = 60, mind a négy parton van szabad indulópont, a kezdőpont a szigeten', () =>
    G.COAST_MARGIN === M && SIDES.every(s => s.pts.length >= 3) && inside(SP) && World.inIsland(SP.x, SP.y));
  test('clampToIsland: a kinti pont a legközelebbi szigeti pontra kerül, a benti nem változik, a megosztott pontot nem módosítja', () => {
    const c = (x, y) => G.clampToIsland(x, y), src_ = { x: 100, y: 200 };
    const a = c(B.x0 - 900, 300), b = c(B.x1 + 5, B.y1 + 9999), d = c(src_.x, src_.y);
    return a.x === B.x0 + M && a.y === 300 && b.x === B.x1 - M && b.y === B.y1 - M && d.x === 100 && d.y === 200 && [a, b, d].every(p => World.inIsland(p.x, p.y));
  });
  test('a gyalogos (nyíllal és koppintásos céllal is) megáll a part előtt, mind a négy oldalon', () => {
    let ok = true;
    for (const s of SIDES) for (const p of s.pts) {
      reset(); P.x = p.x; P.y = p.y; const g = { x: p.x + s.dx * 900, y: p.y + s.dy * 900 }; G.navSet(g, [g]);
      for (let i = 0; i < 100; i++) { G.updatePlayer(0.02); ok = ok && inside(P); }
      ok = ok && atCoast(P, s);
    }
    for (const key of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']) for (const s of SIDES) {
      reset(); P.x = s.pts[0].x; P.y = s.pts[0].y; G.keys[key] = true;
      for (let i = 0; i < 200; i++) { G.updatePlayer(0.05); ok = ok && inside(P); }
    }
    reset(); return ok;
  });
  test('az autó és a ló teljes sebességgel, nagy dt-vel sem lép ki', () => {
    let ok = true;
    for (const kind of ['auto', 'lo']) for (const s of SIDES) for (const p of s.pts) {
      const v = { x: p.x, y: p.y, angle: Math.atan2(s.dy, s.dx), speed: 300, kind };
      for (let i = 0; i < 60; i++) { G.updateVehiclePhysics(v, { fwd: 1, turn: 0 }, 0.05); ok = ok && inside(v); }
      ok = ok && atCoast(v, s) && Math.abs(v.speed) < 60;     // a partnak ütközve meg is áll
      for (let i = 0; i < 40; i++) G.updateVehiclePhysics(v, { fwd: -1, turn: 0 }, 0.05);
      ok = ok && !atCoast(v, s);                             // tolatva el tud jönni
    }
    return ok;
  });
  test('a part mentén haladva a jármű csúszik, nem ragad le', () => {
    const p = SIDES[0].pts[0], v = { x: B.x0 + M, y: p.y, angle: Math.PI / 2 + 0.3, speed: 200, kind: 'auto' }, y0 = v.y;
    for (let i = 0; i < 20; i++) G.updateVehiclePhysics(v, { fwd: 1, turn: 0 }, 0.02);
    return inside(v) && v.y > y0 + 50;
  });
  test('a déli hegynél (a parton átlógó csúcsok) sem lehet a tengerbe vagy a hegybe jutni', () => {
    const T = World.terrainIn(-1850, 5300, 400).peaks; if (T.length < 3) return false;
    let ok = true;
    for (const [x0, dir] of [[-2150, 1], [-1450, -1]]) for (const y0 of [5200, 5300, 5340]) for (const dy of [0, 0.3, 1]) {
      reset(); P.x = x0; P.y = y0; const g = { x: x0 + dir * 3000, y: y0 + dy * 3000 }; G.navSet(g, [g]);
      for (let i = 0; i < 300; i++) { G.updatePlayer(0.02); ok = ok && inside(P) && T.every(c => Math.hypot(P.x - c.x, P.y - c.y) > c.r); }
    }
    reset(); return ok;
  });
  test('a csónak a szigeti tóban marad, bármerre indul és bárhová koppintunk', () => {
    const slot = World.boatSlotsIn(LAKE[0].x, LAKE[0].y, 900)[0]; if (!slot) return false;
    let ok = true;
    for (let k = 0; k < 8; k++) {
      const v = { x: slot.x, y: slot.y, angle: k * Math.PI / 4, speed: 170, kind: 'csonak' };
      for (let i = 0; i < 200; i++) { G.updateVehiclePhysics(v, { fwd: 1, turn: 0 }, 0.05); ok = ok && World.inIsland(v.x, v.y) && World.inWater(v.x, v.y); }
      const c = G.clampToWater(v.x + Math.cos(v.angle) * 5000, v.y + Math.sin(v.angle) * 5000, v);
      ok = ok && !!c && inside(c) && World.inWater(c.x, c.y);
    }
    return ok;
  });
  test('isBlocked / blockedAt: a parti sáv és a tenger foglalt, a part előtti sáv széle szabad', () => SIDES.every(s => s.pts.every(p => {
    const at = d => G.blockedAt(p.x + s.dx * d, p.y + s.dy * d, 12);   // az indulópont 200 px-re van a széltől
    return !at(0) && !at(200 - M) && at(200 - M + 3) && at(200) && at(700);
  })));
  test('findPath: tengeri célra nincs út vagy a legközelebbi szigeti pontra visz; az útpontok mind a szigeten', () => {
    let near = 0;
    for (const s of SIDES) for (const p of s.pts) for (const d of [250, 1000]) for (const clear of [G.CLEAR_FOOT, G.CLEAR_VEH]) {
      const r = G.findPath(p.x, p.y, p.x + s.dx * d, p.y + s.dy * d, clear);
      if (r && !r.every(inside)) return false;
      if (r) near++;
    }
    return near > 0;
  });
  test('handleTap: a tengerre koppintva a cél a legközelebbi szigeti pont, gyalog és járműben is odaér', () => {
    let ok = true;
    for (const s of SIDES) for (const riding of [false, true]) {
      reset(); const p = s.pts[0]; P.x = p.x; P.y = p.y;
      if (riding) P.riding = { id: 'v_part', kind: 'auto', x: p.x, y: p.y, a: 0, angle: Math.atan2(s.dy, s.dx), speed: 0 };
      const [sx, sy] = G.worldToScreen(p.x + s.dx * 420, p.y + s.dy * 420); G.handleTap(sx, sy);
      ok = ok && !!G.nav.goal && inside(G.nav.goal) && G.nav.pts.length > 0 && G.nav.pts.every(inside)
        && Math.hypot(G.nav.goal.x - (p.x + s.dx * (200 - M)), G.nav.goal.y - (p.y + s.dy * (200 - M))) < 1;
      if (!riding) { for (let i = 0; i < 200; i++) G.updatePlayer(0.02); ok = ok && (atCoast(P, s) === true || Math.hypot(P.x - (p.x + s.dx * 140), P.y - (p.y + s.dy * 140)) < 10); }
    }
    reset(); return ok;
  });
  test('a kiszállás a part mellett a szigeten tesz le', () => {
    const ok = SIDES.every(s => [0, Math.PI / 2, Math.PI, -Math.PI / 2].every(a => {
      reset(); const p = { x: s.pts[0].x + s.dx * 140, y: s.pts[0].y + s.dy * 140 };
      P.x = p.x; P.y = p.y; P.riding = { id: 'v_part', kind: 'auto', x: p.x, y: p.y, a, angle: a, speed: 0, color: '#f4a6c8', model: 'kabrio' };
      G.toggleVehicle(); return !P.riding && inside(P);
    }));
    G.movedVehicles.delete('v_part'); G.saveVehicles(); reset(); return ok;
  });
  test('a forgalmi autó nem lép ki, és a partnál a gyalogost / járművet sem löki a tengerbe', () => {
    let n = 0, ok = true;
    for (const t of World.townsOnIsland()) {
      if (Math.abs(t.rx) !== 2 && Math.abs(t.ry) !== 2) continue;
      reset(); P.x = t.x; P.y = t.y; G.resetTraffic();
      for (let i = 0; i < 300; i++) { G.updateTraffic(0.05); for (const c of G.traffic.cars) { n++; ok = ok && World.inIsland(c.x, c.y, 70); } }
    }
    const fake = { id: 'k', x: 0, y: 0, a: 0, speed: 0 };
    for (const s of SIDES) for (const riding of [false, true]) {
      reset(); G.resetTraffic(); const p = { x: s.pts[0].x + s.dx * 140, y: s.pts[0].y + s.dy * 140 };
      P.x = p.x; P.y = p.y; if (riding) P.riding = { id: 'v_part', kind: 'auto', x: p.x, y: p.y, a: 0, angle: 0, speed: 200 };
      G.traffic.bump = () => {};                          // a kamu autónak nincs útja
      G.traffic.cars.push({ ...fake, x: p.x - s.dx * 15, y: p.y - s.dy * 15 }); G.checkTrafficHits(0.02); ok = ok && inside(P);
    }
    G.resetTraffic(); reset(); return ok && n > 100;
  });
  test('a szigeten kívül mentett (régi világbeli) jármű visszakerül az eredeti helyére; a hibás mentés nem dob', () => {
    G.movedVehicles.clear(); const v0 = G.vehiclesIn(SP.x, SP.y, 3000).find(v => v.kind === 'auto');
    const old = { x: B.x1 + 4000, y: 0, angle: 1, speed: 0, kind: 'auto', color: '#f4a6c8' };
    global.localStorage.setItem('cica.vehicles2', JSON.stringify({ [v0.id]: old, rossz: null, jo: { ...old, x: 7, y: 8 } }));
    G.loadVehicles();
    const ok = !G.movedVehicles.has(v0.id) && !G.movedVehicles.has('rossz') && G.movedVehicles.has('jo') && G.vehiclesIn(v0.x, v0.y, 5).some(v => v.id === v0.id);
    G.movedVehicles.clear(); G.saveVehicles(); return ok;
  });

  test('a tóba eső régi mentett autó nem marad a vízben (visszakerül az eredeti helyére); a csónak a vízben maradhat', () => {
    G.movedVehicles.clear(); const L0 = LAKE[0];
    global.localStorage.setItem('cica.vehicles2', JSON.stringify({ auto_tavon: { x: L0.x, y: L0.y, angle: 0, speed: 0, kind: 'auto', color: '#f4a6c8' }, csonak_tavon: { x: L0.x, y: L0.y, angle: 0, speed: 0, kind: 'csonak', color: '#f4a6c8' } }));
    G.loadVehicles();
    const ok = World.inWater(L0.x, L0.y) && !G.movedVehicles.has('auto_tavon') && G.movedVehicles.has('csonak_tavon');
    G.movedVehicles.clear(); G.saveVehicles(); return ok;
  });
  test('a szigeten kívül (a tengerben) álló másik játékos nem kerül a rajzlistába', () => {
    const was = new Map(G.net.others);
    G.net.others.clear(); G.net.others.set(901, { x: B.x0 - 400, y: 0, a: 0, name: 'Tenger' }); G.net.others.set(902, { x: SP.x + 30, y: SP.y, a: 0, name: 'Szigeten' });
    G.player.x = SP.x; G.player.y = SP.y;
    const list = G.buildDrawList(), names = list.filter(d => d.name === 'Tenger' || d.name === 'Szigeten').map(d => d.name);
    G.net.others.clear(); for (const [k, v] of was) G.net.others.set(k, v);
    return names.includes('Szigeten') && !names.includes('Tenger');
  });

  // rajz: a ctx hívásai (név, argumentumok, kitöltőszín)
  function record(fn) {
    const log = [], names = ['fill', 'stroke', 'fillRect', 'moveTo', 'lineTo', 'quadraticCurveTo', 'ellipse', 'clip', 'save', 'restore'];
    for (const n of names) ctxStub[n] = (...args) => log.push({ n, args, col: String(ctxStub.fillStyle), line: String(ctxStub.strokeStyle) });
    try { fn(); } finally { for (const n of names) delete ctxStub[n]; }
    return log;
  }
  const finite = log => log.every(c => c.args.every(a => typeof a !== 'number' || Number.isFinite(a)) && !/NaN|undefined/.test(c.col + c.line));
  const size = (w, h) => { window.innerWidth = w; window.innerHeight = h; G.resize(); };
  test('drawSea: minden kamera-helyzetben hibátlan (NaN nélkül); a part közelében rajzol, a sziget közepén semmit', () => {
    let ok = true;
    try {
      for (const [w, h] of [[1280, 720], [568, 320], [3840, 2160]]) {
        size(w, h);
        for (const fx of [0, 0.25, 0.5, 0.75, 1]) for (const fy of [0, 0.25, 0.5, 0.75, 1]) {
          P.x = B.x0 + M + (B.x1 - B.x0 - 2 * M) * fx; P.y = B.y0 + M + (B.y1 - B.y0 - 2 * M) * fy;
          const log = record(() => G.drawSea()), edge = fx % 1 === 0 || fy % 1 === 0;
          ok = ok && finite(log) && (!edge || log.some(c => c.n === 'fill' && c.col === G.SEA_COLOR)) && log.filter(c => c.n === 'save').length === log.filter(c => c.n === 'restore').length;
          if (fx === 0.5 && fy === 0.5 && w < 3000) ok = ok && log.length === 0;
        }
      }
    } finally { size(1280, 720); reset(); }
    return ok;
  });
  test('drawCity: a tenger a talaj és a tavak után, az utak előtt; a part mentén végig NaN nélkül', () => {
    let ok = true;
    for (const s of SIDES) for (const p of s.pts) { P.x = p.x + s.dx * 140; P.y = p.y + s.dy * 140; ok = ok && finite(record(() => G.drawCity())); }
    P.x = B.x0 + M; const log = record(() => G.drawCity());
    ok = ok && log[0].n === 'fillRect' && log.findIndex(c => c.col === G.SEA_COLOR) > 0;
    reset(); return ok;
  });
  test('a parton átlógó hegycsúcsok a partvonalra vágva rajzolódnak, a szárazföldi hegy nem kap vágást', () => {
    P.x = -1850; P.y = 5240; const n = record(() => G.drawCity()).filter(c => c.n === 'clip').length;
    P.x = PEAKS[0].x; P.y = PEAKS[0].y; const over = World.terrainIn(P.x, P.y, G.viewRadius()).peaks.filter(c => c.x - c.r < B.x0 || c.x + c.r > B.x1 || c.y - c.r < B.y0 || c.y + c.r > B.y1).length;
    const n2 = record(() => G.drawCity()).filter(c => c.n === 'clip').length;
    reset(); return n === 3 && n2 === over;
  });
  test('a szigeten kívül maradt régi tárgy és hóember nem kerül a rajzlistába', () => {
    G.net.online = false; G.localDropped.length = 0; reset(); P.x = B.x1 - M;
    G.localDropped.push({ id: 1, name: 'maci', x: B.x1 + 200, y: P.y }, { id: 2, name: 'konyv', x: B.x1 - 100, y: P.y });
    const L = G.buildDrawList().filter(e => e.type === 'targy'); G.localDropped.length = 0; reset();
    return L.length === 1 && L[0].name === 'konyv';
  });
  test('teljesítmény: a parton 1280×720-ban a képkocka ≤ 6 ms, 4K-ban a drawCity ≤ 30 ms, a drawSea ≤ 2 ms', () => {
    const avg = fn => { fn(); const t0 = process.hrtime.bigint(); for (let i = 0; i < 20; i++) { P.x = B.x0 + M + i; fn(); } return Number(process.hrtime.bigint() - t0) / 1e6 / 20; };
    let a, b, c;
    try { P.y = B.y0 + M; a = avg(() => G.drawCity()); size(3840, 2160); b = avg(() => G.drawCity()); c = avg(() => G.drawSea()); } finally { size(1280, 720); reset(); }
    console.log(`  (part: képkocka ${a.toFixed(2)} ms, drawCity 4K ${b.toFixed(2)} ms, drawSea 4K ${c.toFixed(2)} ms)`);
    return a <= 6 && b <= 30 && c <= 2;
  });
})();

// --- Térkép: kis térkép a HUD-ban, teljes térkép, koppintás a településre ---
(() => {
  const test = (name, fn) => { let ok = false; try { reset(); ok = !!fn(); } catch (e) { console.error(e); } finally { try { reset(); } catch (e) { /* a RED futásnál még nincs térkép */ } } check('térkép: ' + name, ok); };
  const P = G.player, T = World.townsOnIsland(), B = World.islandBounds();
  const SIZES = [[568, 320], [667, 375], [844, 390], [1280, 720]];
  const fontW = t => { const f = String(ctxStub.font), px = +(/(\d+)px/.exec(f) || [0, 14])[1]; return { width: String(t).length * px * (/bold/.test(f) ? 0.72 : 0.55) }; };
  const size = (w, h) => { window.innerWidth = w; window.innerHeight = h; G.resize(); };
  const onScreens = f => SIZES.every(([w, h]) => { size(w, h); ctxStub.measureText = fontW; try { return f(w, h); } finally { delete ctxStub.measureText; size(1280, 720); } });
  const reset = () => {
    for (const k of Object.keys(G.keys)) G.keys[k] = false;
    G.navClear(); P.inHouse = null; P.riding = null; P.holding = ''; P.x = SP.x; P.y = SP.y; G.setTouchMode(false); G.showMsg(''); G.resetTraffic();
    if (G.mapOpen) G.closeMap();
  };
  const key = (k, o) => { listeners.keydown({ key: k, ...o }); listeners.keyup({ key: k }); };
  const hit = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  const inScreen = b => b.x >= 0 && b.y >= 0 && b.x + b.w <= G.W && b.y + b.h <= G.H;
  function record(fn) {
    const log = [], names = ['fill', 'stroke', 'fillRect', 'strokeRect', 'fillText', 'strokeText', 'moveTo', 'lineTo', 'arc', 'ellipse', 'rect', 'clip', 'save', 'restore', 'drawImage'];
    for (const n of names) ctxStub[n] = (...args) => log.push({ n, args });
    try { fn(); } finally { for (const n of names) delete ctxStub[n]; }
    return log;
  }
  const clean = log => log.every(c => c.args.every(a => typeof a !== 'number' || Number.isFinite(a))) && log.filter(c => c.n === 'save').length === log.filter(c => c.n === 'restore').length;
  const tapTown = t => { const e = G.mapTowns(G.fullMapView()).find(q => q.t === t); G.mapTap(e.x, e.y); };

  test('worldToMap / mapToWorld körút (±1 px), a játékos a kis térkép közepén, az irány a képernyővel egyezik', () => onScreens(() => {
    for (const V of [G.fullMapView(), G.miniMapView()]) for (let i = 0; i < 100; i++) {
      const x = B.x0 + 9000 * ((i * 37) % 100) / 100, y = B.y0 + 9000 * ((i * 71) % 100) / 100, [mx, my] = G.worldToMap(V, x, y), w = G.mapToWorld(V, mx, my), [bx, by] = G.worldToMap(V, w.x, w.y);
      if (Math.hypot(w.x - x, w.y - y) > 1 || Math.hypot(bx - mx, by - my) > 1) return false;
    }
    const b = G.miniMapBox(), [px, py] = G.worldToMap(G.miniMapView(), P.x, P.y), V = G.fullMapView(), [ax, ay] = G.worldToMap(V, 0, 0), d = G.screenToWorldDir(0, -1), [ux, uy] = G.worldToMap(V, d.x * 500, d.y * 500);
    return Math.abs(px - b.x - b.w / 2) <= 1 && Math.abs(py - b.y - b.h / 2) <= 1 && Math.abs(ux - ax) < 0.01 && uy < ay;
  }));
  test('minden település ikonja a saját világbeli helyén, a teljes sziget a képen belül', () => onScreens(() => {
    const V = G.fullMapView(), L = G.mapTowns(V);
    return L.length === T.length && L.every(e => { const w = G.mapToWorld(V, e.x, e.y); return T.includes(e.t) && Math.hypot(w.x - e.t.x, w.y - e.t.y) <= 1; })
      && [[B.x0, B.y0], [B.x1, B.y0], [B.x0, B.y1], [B.x1, B.y1]].every(([x, y]) => { const [a, b] = G.worldToMap(V, x, y); return a >= 0 && a <= G.W && b >= 0 && b <= G.H; });
  }));
  test('teljes térkép: az ikonok ≥ 24 px, minden ikon és NAGYBETŰS név a képen, egymást és a gombokat nem fedik', () => onScreens(() => {
    const L = G.mapTowns(G.fullMapView()), boxes = L.flatMap(e => [e.icon, e.label]), acct = { x: G.W - 208, y: 0, w: 208, h: G.ACCT_BTN_BOTTOM };
    return L.every(e => e.icon.w >= 24 && e.icon.h >= 24 && e.hit.w >= 24 && e.hit.h >= 24 && e.name === e.t.name.toLocaleUpperCase('hu')) && G.mapCloseBox().w >= 44 && G.mapCloseBox().h >= 44
      && boxes.every((b, i) => inScreen(b) && !hit(b, G.mapCloseBox()) && !hit(b, acct) && boxes.every((c, j) => i === j || !hit(b, c)));
  }));
  test('a rajz: 13 név, a város és a falu ikonja különbözik, NaN nincs', () => onScreens(() => {
    G.openMap(); G.navSet({ x: 0, y: 0 }, [{ x: 0, y: 0 }]); G.movedVehicles.set('v_t', { x: 100, y: 100, angle: 0, speed: 0, kind: 'auto', color: '#f4a6c8' });
    const log = record(() => G.draw()), texts = log.filter(c => c.n === 'fillText').map(c => c.args[0]); G.movedVehicles.delete('v_t');
    const icon = kind => record(() => G.drawTownIcon(100, 100, 40, kind)).map(c => c.n).join();
    return clean(log) && T.every(t => texts.includes(t.name.toLocaleUpperCase('hu'))) && icon('varos') !== icon('falu') && icon('falu') !== '';
  }));
  test('csónakban a településre koppintás őszinte üzenetet ad (nem „IRÁNY”): csak a tó széléig megy', () => {
    const t = T[0], was = P.riding; G.movedVehicles.clear();
    P.riding = { kind: 'csonak', x: P.x, y: P.y, angle: 0, speed: 0 }; G.openMap(); tapTown(t);
    const msg = G.hudMsg.text; P.riding = was; G.closeMap(); G.navClear(); G.showMsg('');
    return /CSÓNAK/.test(msg) && !/^IRÁNY/.test(msg);
  });
  test('házban is van térkép-gomb (koppintásra nyit, nem fedi a pénz-sort és a Belépés-gombot), kint nincs', () => onScreens((w, h) => {
    G.setTouchMode(true); const b = G.houseMapBox();
    G.enterHouse(NEAR.find((q) => q.type !== 'bolt')); G.drawEconomyHud(); const eco = G.ecoHudBox(), log = record(() => G.drawHud());
    const drawn = log.some(c => c.n === 'fillText' && c.args[0] === '🗺️'); G.handleTap(b.x + b.w / 2, b.y + b.h / 2); const opened = G.mapOpen; G.closeMap(); G.leaveHouse();
    const outDrawn = record(() => G.drawHud()).some(c => c.n === 'fillText' && c.args[0] === '🗺️');
    return drawn && !outDrawn && opened && inScreen(b) && b.w >= 40 && b.h >= 40 && !hit(b, eco) && !hit(b, { x: w - 208, y: 0, w: 208, h: G.ACCT_BTN_BOTTOM });
  }));
  test('üzenet közben a súgósor nem látszik (nem lóg egymásra)', () => onScreens(() => {
    G.showMsg('IRÁNY: TESZT', 2.5); const withMsg = record(() => G.drawHud()).filter(c => c.n === 'fillText').map(c => String(c.args[0]));
    G.showMsg('', 0); const without = record(() => G.drawHud()).filter(c => c.n === 'fillText').map(c => String(c.args[0]));
    return without.length > withMsg.length - 1 && withMsg.length < without.length + 1 && withMsg.includes('IRÁNY: TESZT') && withMsg.length === without.length;
  }));
  test('kis térkép: kint rajzol, házban nem; nem fedi a többi HUD-dobozt', () => onScreens((w, h) => {
    G.setTouchMode(true); P.money = 500; const b = G.miniMapBox(), log = record(() => G.drawMiniMap()), hud = record(() => G.drawHud());
    const rects = hud.filter(c => c.n === 'fillRect').map(c => ({ x: c.args[0], y: c.args[1], w: c.args[2], h: c.args[3] })), sky = rects.find(r => r.y === h - 32);
    const boxes = [G.timeButton(), G.ecoHudBox(), sky, rects.find(r => r.x === 6 && r.y === 6), { x: w - 208, y: 0, w: 208, h: G.ACCT_BTN_BOTTOM }, { x: w - 100, y: h - 100, w: 100, h: 100 }];
    const inTown = !!World.townAt(P.x, P.y); G.enterHouse(NEAR[0]); const none = record(() => G.drawMiniMap()).length === 0; G.leaveHouse();
    return inTown && clean(log) && log.some(c => c.n === 'drawImage') && none && inScreen(b) && b.w >= 84 && b.w <= 0.2 * w && boxes.every(q => q && !hit(b, q)) && !hit(b, { x: w / 2 - 40, y: h / 2 - 60, w: 80, h: 80 });
  }));
  test('kis térkép: tele szatyornál a pénz-HUD sem ér bele', () => onScreens(() => {
    const old = { ...P.bag }; for (const k of Object.keys(G.FOODS)) P.bag[k] = 99;
    G.drawEconomyHud(); const ok = !hit(G.miniMapBox(), G.ecoHudBox()); for (const k of Object.keys(P.bag)) delete P.bag[k]; Object.assign(P.bag, old); return ok;
  }));
  test('M nyit/zár (kis- és nagybetű), Esc csak zár; nyomva tartás és Cmd/Ctrl+M nem; házban is nyitható', () => {
    key('Escape'); const a = !G.mapOpen; key('m'); const b = G.mapOpen; key('M'); const c = !G.mapOpen;
    listeners.keydown({ key: 'm', repeat: true }); key('m', { metaKey: true }); key('m', { ctrlKey: true }); const d = !G.mapOpen;
    key('m'); key('Escape'); const e = !G.mapOpen; G.enterHouse(NEAR[0]); key('m'); const f = G.mapOpen && clean(record(() => G.draw()));
    tapTown(T[0]); const g = !G.nav.goal; G.closeMap(); G.leaveHouse(); return a && b && c && d && e && f && g;
  });
  test('koppintás: a kis térkép nyit (nem mozgás), a gomb zár', () => {
    const b = G.miniMapBox(); G.handleTap(b.x + b.w / 2, b.y + b.h / 2); const a = G.mapOpen && !G.nav.goal;
    const q = G.mapCloseBox(); G.handleTap(q.x + q.w / 2, q.y + q.h / 2); return a && !G.mapOpen && !G.nav.goal;
  });
  test('nyitott térképnél nincs mozgás (gyalog, autóval, házban), az E sem csinál semmit; zárás után a cél folytatódik', () => {
    const frames = n => { for (let i = 0; i < n; i++) rafCb((now += 50)); };
    frames(1); G.navSet({ x: SP.x + 300, y: SP.y }, [{ x: SP.x + 300, y: SP.y }]); G.openMap(); listeners.keydown({ key: 'ArrowUp' }); frames(10);
    let ok = P.x === SP.x && P.y === SP.y && !!G.nav.goal; listeners.keyup({ key: 'ArrowUp' });
    P.riding = { id: 'v_t', kind: 'auto', x: SP.x, y: SP.y, a: 0, angle: 0, speed: 200, color: '#f4a6c8', model: 'kabrio' }; frames(10); key('e'); ok = ok && P.x === SP.x && P.riding && P.riding.speed === 200; P.riding = null;
    G.closeMap(); frames(5); ok = ok && P.x !== SP.x; G.enterHouse(NEAR[0]); const ix = P.ix, iy = P.iy; G.navSet({ x: 50, y: 50 }, [], true); G.openMap(); frames(10); ok = ok && P.ix === ix && P.iy === iy;
    G.closeMap(); G.leaveHouse(); return ok;
  });
  test('mapTap: a településre a főtere lesz a cél (szabad, szigeti pont), a térkép bezár', () => onScreens(() => T.every(t => {
    reset(); G.openMap(); tapTown(t); const g = G.nav.goal;
    return !G.mapOpen && !!g && Math.hypot(g.x - t.x, g.y - t.y) < t.r + 20 && !G.blockedAt(g.x, g.y, G.CLEAR_VEH) && (World.onRoad(g.x, g.y) || World.roundsIn(t.x, t.y, 0).length > 0) && G.nav.pts.length > 0 && G.nav.pts.every(p => World.inIsland(p.x, p.y, G.COAST_MARGIN - 1));
  })));
  test('mapTap: a tengerre vagy üres földre koppintva nincs új cél, a régi marad, a térkép nyitva', () => onScreens(() => {
    const goal = { x: SP.x + 50, y: SP.y }; G.navSet(goal, [goal]); G.openMap(); const V = G.fullMapView();
    for (const [x, y] of [[B.x0 - 300, B.y0 + 4500], [B.x1 + 300, B.y1 - 4500], [B.x1 - 1500, B.y0 - 900]]) G.handleTap(...G.worldToMap(V, x, y));
    G.handleTap(G.W - 4, G.H - 4); G.handleTap(4, G.H - 4); return G.mapOpen && G.nav.goal === goal;
  }));
  test('csónakban a cél a víz településhez közeli széle (a csónak a tóban marad)', () => {
    const s = World.boatSlotsIn(LAKE[0].x, LAKE[0].y, 900)[0]; P.x = s.x; P.y = s.y; P.riding = { ...s, speed: 0 };
    G.openMap(); tapTown(T.find(t => t.rx === 0 && t.ry === 0)); return !!G.nav.goal && World.inWater(G.nav.goal.x, G.nav.goal.y);
  });
  // a kijelölt településre tényleg oda is ér, a sziget túlsó végéből is (az útkereső önmagában csak 3000 px-ig keres)
  const travel = (from, to, kind, traffic) => {
    reset(); P.x = from.x; P.y = from.y; if (kind) P.riding = { id: 'v_t', kind, x: from.x, y: from.y, a: 0, angle: 0, speed: 0, color: '#f4a6c8', model: 'kabrio' };
    G.openMap(); tapTown(to);
    for (let i = 0; i < 8000 && G.nav.goal; i++) { G.updatePlayer(0.03); G.updateDriving(0.03); const t = 100 + i * 0.03; G.setWorldClock(() => t); if (traffic) { G.updateTraffic(0.03); G.checkTrafficHits(0.03); } }
    const c = World.roundsIn(to.x, to.y, 0).length ? G.roundGoal(to) : to; return Math.hypot(P.x - c.x, P.y - c.y);   // körforgalmas főtérnél a kör mellé vezet (ADR-0057)
  };
  const far = [[-2, -2, 2, 2], [2, 2, -2, -2], [-2, 2, 2, -2], [2, -2, 0, 0], [0, 0, -2, 2], [-1, 1, 0, 2]].map(q => [T.find(t => t.rx === q[0] && t.ry === q[1]), T.find(t => t.rx === q[2] && t.ry === q[3])]);
  test('gyalog, autóval és lóval a sziget túlsó végéről is odaér', () => {
    let ok = true;
    for (const [a, b] of far) for (const kind of [null, 'auto', 'lo']) { const d = travel(a, b, kind); if (d > 90) { ok = false; console.log(`  (${a.name} → ${b.name}, ${kind || 'gyalog'}: ${Math.round(d)} px-re elakadt)`); } }
    return ok;
  });
  test('forgalomban is odaér: az álló kocsisornál kitolat, vár, sávot vált, nem adja fel rögtön', () => {
    const c0 = G.worldClock, at = n => T.find(t => t.name === n); let ok = true;
    try {
      for (const [a, b, kind] of [['Kisdomb', 'Mezőtelek', 'auto'], ['Hegypart', 'Fenyőváros', 'auto'], ['Almatelek', 'Almamajor', 'auto'], ['Kisvölgy', 'Kisdomb', 'lo'], ['Almatelek', 'Kisdomb', null], ['Napváros', 'Almapart', null]]) {
        const d = travel(at(a), at(b), kind, true); if (d > at(b).r) { ok = false; console.log(`  (forgalomban ${a} → ${b}, ${kind || 'gyalog'}: ${Math.round(d)} px-re elakadt)`); }
      }
    } finally { G.setWorldClock(c0); }
    return ok;
  });
  test('ha végleg elállják az utat, egy idő után feladja (nem próbálkozik örökké)', () => {
    G.openMap(); tapTown(T[0]); let i = 0; const x = P.x, y = P.y;
    for (; i < 4000 && G.nav.goal; i++) { G.updatePlayer(0.03); P.x = x; P.y = y; } return i > 100 && i < 1500 && !G.nav.goal;
  });
  test('az útról letérve, a mezőről indulva is odaér', () => [[-2000, -1500], [1900, 3700], [4900, 300]].every(([x, y]) => {
    let p = { x, y }; for (let i = 0; i < 40 && G.blockedAt(p.x, p.y, 40); i++) p = { x: x + i * 25, y };
    return travel(p, T.find(t => t.rx === 0 && t.ry === 0), null) < 20;
  }));
  test('a térkép alapja egyszer épül (sok képkocka, átméretezés, nyitás után is), és a rajz gyors', () => {
    G.drawMiniMap(); const n = G.mapBuilds, avg = fn => { const t0 = process.hrtime.bigint(); for (let i = 0; i < 50; i++) { P.x = SP.x + i; fn(); } return Number(process.hrtime.bigint() - t0) / 5e7; };
    const a = avg(() => G.drawMiniMap()); G.openMap(); const b = avg(() => G.drawFullMap()); size(568, 320); G.drawFullMap(); size(1280, 720);
    console.log(`  (térkép: kicsi ${a.toFixed(3)} ms, teljes ${b.toFixed(3)} ms)`); return n === 1 && G.mapBuilds === 1 && a <= 2 && b <= 4;
  });
})();

// egy képkocka lerajzolása nem dob hibát (kamu ctx)
let drewOk = true;
try { rafCb && rafCb(16); } catch (e) { drewOk = false; console.error(e); }
check('egy képkocka lerajzolása nem dob hibát', drewOk);
check('a teljes izometrikus képkocka (utcák + rajzlista) nem dob hibát', (() => {
  G.player.inHouse = null; try { rafCb && rafCb(32); return true; } catch (e) { console.error(e); return false; }
})());


// --- állatkert (ADR-0045): kapibara + 10 egzotikus állat, simogatás / etetés ---
{
  const E = G, P = G.player, zh = World.townsOnIsland().flatMap((t) => World.housesIn(t.x, t.y, t.r + 300)).find((h) => h.type === 'allatkert');
  const reset = () => { if (P.inHouse) E.leaveHouse(); P.holding = ''; P.x = SP.x; P.y = SP.y; };
  const test = (name, f) => { let ok = false; try { reset(); ok = f() === true; } catch (e) { console.error(e && e.stack || String(e)); } reset(); check(name, ok); };
  const enter = () => { E.enterHouse(zh); return P.inHouse; };
  const at = (z) => { P.ix = z.x; P.iy = z.y + z.h / 2 + 6; };   // a kifutó alatti szélén
  test('van állatkert a szigeten: a jele ZOO, a szoba állatkert (nem sima felirat), a szoba áruház-méretű', () => { const r = enter(); return !!zh && E.houseSign('allatkert').label === 'ZOO' && !!r.room.zoo && r.rw >= 720 && r.rh >= 520; });
  test('11 állat (kapibara + 10), minden kifutó a szobán belül, nem fedik egymást, a kijárat szabad', () => {
    const r = enter(), L = E.zooLayout(r.rw, r.rh), ids = new Set(E.ZOO.map((a) => a.id));
    const inside = (z) => z.x - z.w / 2 >= 0 && z.x + z.w / 2 <= r.rw && z.y - z.h / 2 >= 0 && z.y + z.h / 2 <= r.rh;
    const ovl = (a, b) => Math.abs(a.x - b.x) < (a.w + b.w) / 2 && Math.abs(a.y - b.y) < (a.h + b.h) / 2;
    const all = L.pens;
    return E.ZOO.length === 11 && ids.size === 11 && ids.has('kapibara') && L.pens.length === 11 && all.every(inside) && all.every((a, i) => all.every((b, j) => i === j || !ovl(a, b))) && all.every((z) => Math.abs(z.x - L.exit.x) > z.w / 2 || Math.abs(z.y - L.exit.y) > z.h / 2 + 20);
  });
  const go = (i) => { const r = enter(), L = E.zooLayout(r.rw, r.rh); at(L.pens[i]); E.onUse(); return P.pen; };
  test('E a kifutónál: bemegyünk az állathoz (mind a 11-hez); távol nem; a kapunál E: vissza a kifutó elé, a kézben lévő tárgy marad', () => {
    const r = enter(), L = E.zooLayout(r.rw, r.rh); P.ix = L.exit.x; P.iy = L.exit.y; if (E.zooTarget(r, P.ix, P.iy) !== null) return false;
    for (let i = 0; i < 11; i++) {
      at(L.pens[i]); const x = P.ix, y = P.iy; P.holding = 'kosar'; E.onUse(); if (!P.pen || P.pen.i !== i || E.menuKind() !== 'allat' || P.pen.sel !== 1) return false;
      E.menuNavSide(1); if (P.pen.sel !== 2) return false; E.onUse(); if (P.pen || !P.inHouse || P.ix !== x || P.iy !== y || P.holding !== 'kosar') return false;
    }
    return true;
  });
  test('simogatás: az állat reagál (boldog, belesimul), minden 2. simogatás után jön a mutatvány; étel nem fogy', () => {
    const p = go(0), t = p.t0; E.onUse(); const s1 = E.penState(p, t + 0.5), m = E.penMove('kapibara', s1, t + 0.5, 0, false); if (!(s1.pet >= 0) || m.happy !== 1 || p.food) return false;
    const none = E.penState(p, t + 2.5).sp; E.onUse(); return none === -1 && E.penState(p, t + 2.5).sp >= 0 && E.zooMood.kapibara.petT === t;
  });
  test('etetés: az eleség a kifutó ládájából jön (egyszerre egy), odaadva elfogy, az állat eszik, utána mutatvány; a szatyor / kéz érintetlen', () => {
    const p = go(3), t = p.t0, bag = JSON.stringify(P.bag); E.menuNavSide(-1); if (p.sel !== 0) return false; E.onUse(); if (!p.food || p.sel !== 1) return false;
    E.menuNavSide(-1); E.onUse(); if (!p.food || p.sel !== 1) return false;
    E.onUse(); const eat = E.penState(p, t + 1); if (p.food || !(eat.fed >= 0) || eat.pet !== -1) return false;
    E.onUse(); if (p.petT !== -Infinity) return false;                                   // evés közben nem indul simogatás
    return E.penState(p, t + 4).sp >= 0 && E.zooMood.oroszlan.fedT === t && P.holding === '' && JSON.stringify(P.bag) === bag;
  });
  test('magától is megmutatja, mit tud (nyugalomban, 15 mp-en belül), és ha étel van a kezedben, vár', () => {
    const p = go(10), t = p.t0; let n = 0; for (let k = 0; k < 150; k++) if (E.penState(p, t + k / 10).sp >= 0) n++; p.food = true; let m = 0; for (let k = 0; k < 150; k++) if (E.penState(p, t + k / 10).sp >= 0) m++; return n > 20 && m === 0;
  });
  test('koppintás: a láda, az állat és a kapu dobozai a képen vannak, nem fedik egymást, a koppintás azt teszi, amit az E', () => {
    for (const [w, h] of [[1280, 720], [844, 390], [568, 320]]) { const L = E.penLayout(w, h), B = [L.crate, L.gate]; for (const b of B) if (b.x - b.w / 2 < 0 || b.x + b.w / 2 > w || b.y - b.h / 2 < 0 || b.y + b.h / 2 > h || b.w < 38 || b.h < 38) return false; if (Math.abs(L.crate.x - L.gate.x) < (L.crate.w + L.gate.w) / 2) return false; if (L.gate.x + L.gate.w / 2 + 14 > w - 100 && L.gate.y + L.gate.h / 2 + 14 > h - 110 && L.gate.y > h - 110) return false; }
    const p = go(1), L = E.penLayout(G.W, G.H); E.menuTap(L.crate.x, L.crate.y); if (!p.food) return false; E.menuTap(L.animal.x, L.animal.y); if (p.food || p.fedT === -Infinity) return false; E.menuTap(L.gate.x, L.gate.y); return P.pen === null;
  });
  test('Esc: ki a kifutóból, a szobában maradunk', () => { const p = go(2); if (!p) return false; listeners.keydown({ key: 'Escape', preventDefault() {} }); listeners.keyup({ key: 'Escape' }); return P.pen === null && !!P.inHouse; });
  test('a kifutó képe mind a 11 állattal, minden hangulatban lefut, véges számokkal, és gyors; a házból kilépés a kifutót is lezárja', () => {
    let sum = 0, n = 0;
    for (let i = 0; i < 11; i++) { const p = go(i), id = E.ZOO[i].id, t = p.t0; if (!E.PEN[id]) return false;
      for (const f of [() => {}, () => { p.t0 = t - 5; }, () => { p.food = true; }, () => { p.food = false; p.petT = t - 1; }, () => { p.petT = -Infinity; p.fedT = t - 0.3; }, () => { p.fedT = t - 1.5; }, () => { p.fedT = t - 3; }, ...[0.05, 0.8, 1.6, 2.4, 3.1].map((u) => () => { p.fedT = -Infinity; p.spT = t - u; })]) {
        f(); const o = E.penMove(id, E.penState(p, t), t, i, p.food); if (!Object.values(o).every(Number.isFinite) || !o.sx) return false; const a = process.hrtime.bigint(); E.drawInterior(); sum += Number(process.hrtime.bigint() - a) / 1e6; n++; } }
    E.leaveHouse(); return P.pen === null && sum / n < 6 * (process.env.CI ? 4 : 1);
  });
  test('minden állat rajza hibátlanul lefut (mind a három hangulatban), és a drawInterior az állatkertre gyors', () => {
    const r = enter(); for (const a of E.ZOO) for (const fx of [null, 'fed', 'pet']) E.drawZooAnimal(a.id, 100, 100, 0.9, false, 1, fx);
    const t0 = process.hrtime.bigint(); for (let i = 0; i < 20; i++) E.drawZoo(0, 0, r.rw, r.rh); const ms = Number(process.hrtime.bigint() - t0) / 1e6 / 20;
    return ms < 6 * (process.env.CI ? 4 : 1);
  });
  test('a kijárat: E a kijáratnál kilép, a kifutó-zónán kívül', () => { const r = enter(); P.ix = r.exit.x; P.iy = r.exit.y - 5; E.onUse(); return !P.inHouse; });
}


// --- a tanyai termék is ennivaló (ADR-0055): eladás, hűtő és evés a szatyorból ÉS a termékzsákból ---
{
  const E = G, P = G.player, all = World.townsOnIsland().flatMap((t) => World.housesIn(t.x, t.y, t.r + 300)), home = all.find((h) => h.type === 'lakohaz'), shop = all.find((h) => h.type === 'bolt');
  const clr = (o) => { for (const k of Object.keys(o)) delete o[k]; }, sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
  const reset = () => { if (P.inHouse) E.leaveHouse(); P.holding = ''; clr(P.bag); clr(P.prodSack); delete E.fridges[home.seed]; P.x = SP.x; P.y = SP.y; };
  const test = (name, f) => { let ok = false; try { reset(); ok = f() === true; } catch (e) { console.error(e && e.stack || String(e)); } reset(); check(name, ok); };
  test('a zsák és a szatyor együtt: carried összeadja, takeCarried előbb a zsákból vesz, semmi nem vész el', () => {
    P.bag.tej = 1; P.prodSack.tej = 2; if (E.carried().tej !== 3) return false; E.takeCarried('tej'); E.takeCarried('tej'); if (P.prodSack.tej || P.bag.tej !== 1) return false; E.takeCarried('tej'); return !P.bag.tej && !E.carried().tej;
  });
  test('hűtő: a zsákban lévő tej és tojás betehető, darabra pontosan', () => {
    E.enterHouse(home); P.bag.tej = 1; P.prodSack.tej = 2; P.prodSack.himtojas = 1; for (let i = 0; i < 9; i++) E.fridgeStash(home.seed);
    const F = E.fridges[home.seed]; return F.tej === 3 && F.himtojas === 1 && sum(P.bag) === 0 && sum(P.prodSack) === 0;
  });
  test('eladás: a fajta teljes készlete (zsák + szatyor) elmegy, a pénz pontos', () => {
    E.enterHouse(shop); P.bag.tej = 1; P.prodSack.tej = 2; const m = P.money; E.sellKind('tej'); const ok = P.money === m + 3 * E.SELL_PRICE.tej && !P.bag.tej && !P.prodSack.tej; P.money = m; return ok;
  });
  test('evés: a konyhaasztalnál üres kézzel, szatyorban étellel lista jön; a választott étel a kézbe kerül, leül és eszik; ha minden szék foglalt, semmi nem fogy', () => {
    E.enterHouse(home); const r = P.inHouse, L = E.homeLayout(r.rw, r.rh); P.bag.tej = 2; P.bag.repa = 1; P.ix = L.kitchenTable.x; P.iy = L.kitchenTable.y + L.kitchenTable.h / 2 + 12;
    E.onUse(); if (E.menuKind() !== 'lista' || P.list.kind !== 'eves') return false; const n = P.list.rows.length; P.list.sel = P.list.rows.findIndex((q) => q.id === 'tej'); E.onUse();
    if (n !== 3 || P.list || P.holding !== 'tej' || P.bag.tej !== 1 || P.sitting !== 'konyha' || !P.eating) return false;
    P.sitting = null; P.seat = null; P.eating = null; P.holding = ''; r.occupied = ['n', 'e', 's', 'w'].map((side) => ({ table: 0, side })); const before = JSON.stringify(P.bag); if (E.eatFromBag('tej') || JSON.stringify(P.bag) !== before || P.holding) return false;
    r.occupied = null; return true;
  });
  test('evés: teli hűtőnél a zsákból is lehet választani; 7-nél több fajta lapozható, mind elérhető', () => {
    E.enterHouse(home); const r = P.inHouse, L = E.homeLayout(r.rw, r.rh), T = L.kitchenTable; P.ix = T.x; P.iy = T.y + T.h / 2 + 12; E.fridges[home.seed] = { kifli: 24 }; P.prodSack.tej = 1;
    const ks = Object.keys(E.FOODS).filter((k) => k !== 'tej').slice(0, 10); for (const k of ks) P.bag[k] = 1; E.onUse(); if (E.menuKind() !== 'lista') return false;
    const seen = new Set(); for (let i = 0; i < 2; i++) { for (const q of P.list.rows) if (q.id && q.id !== '>') seen.add(q.id); P.list.sel = P.list.rows.findIndex((q) => q.id === '>'); if (P.list.rows.length > 9) return false; E.drawInterior(); E.listConfirm(); }
    if (seen.size !== 11 || !P.list) return false; P.list = null; return E.eatFromBag('tej') && P.holding === 'tej' && !P.prodSack.tej;
  });
}

// --- napi akció a boltban (ADR-0056) ---
{
  const E = G, P = G.player, shop = World.townsOnIsland().flatMap((t) => World.housesIn(t.x, t.y, t.r + 300)).find((h) => h.type === 'bolt'), D = World.C.DAY_LEN;
  const clr = (o) => { for (const k of Object.keys(o)) delete o[k]; };
  const test = (name, f) => { const keep = [P.money, { ...P.bag }, { ...E.wardrobe }, { ...E.wear }, { ...E.decor.own }]; let ok = false; try { if (P.inHouse) E.leaveHouse(); ok = f() === true; } catch (e) { console.error(e && e.stack || String(e)); } if (P.inHouse) E.leaveHouse(); P.money = keep[0]; [P.bag, E.wardrobe, E.wear, E.decor.own].forEach((o, i) => { clr(o); Object.assign(o, keep[i + 1]); }); P.x = SP.x; P.y = SP.y; check(name, ok); };
  const none = () => false;
  test('akció: naponta 4 különböző, a polcon lévő, drága (≥ 200 Ft) ruha vagy holmi, sosem étel; egy napon belül állandó, másnap és másik boltban más', () => {
    const sets = new Set(), ids = (...a) => E.saleOf(...a).map((q) => q.id).join(); for (let d = 0; d < 60; d++) {
      const a = E.saleOf(shop.seed, d * D + 1, none), shelf = new Set(E.shopLayout(800, 580, World.seasonInfo(d * D + 1).id).goods.map((g) => g.name)); if (JSON.stringify(a) !== JSON.stringify(E.saleOf(shop.seed, d * D + D - 1, none))) return false;
      if (a.length !== 4 || new Set(a.map((q) => q.id)).size !== 4 || !a.every((q) => shelf.has(q.id) && !(q.id in E.FOODS) && q.old >= 200 && q.price < q.old && q.price > 0 && q.price % 10 === 0)) return false; sets.add(a.map((q) => q.id).join()); }
    return sets.size > 40 && ids(shop.seed + 1, 1, none) !== ids(shop.seed, 1, none);
  });
  test('akció: ami már megvan, az nem akciós; a megvett helyére másik lép, a többi marad; ha elfogy, kevesebb a plakát, végül nincs', () => {
    clr(E.wardrobe); clr(E.wear); clr(E.decor.own); const cyc = 5 * D + 1, all = E.saleOf(shop.seed, cyc).map((q) => q.id), have = new Set(), sizes = [];
    for (let n = 0; n < 40; n++) { const S = E.saleOf(shop.seed, cyc, (id) => have.has(id)); sizes.push(S.length); if (S.some((q) => have.has(q.id))) return false; if (!S.length) break; have.add(S[0].id); }
    if (sizes[0] !== 4 || sizes[sizes.length - 1] !== 0 || sizes.some((s, i) => i && s > sizes[i - 1])) return false;
    const own = (id) => { (id in E.CLOTHES ? E.wardrobe : E.decor.own)[id] = true; }; own(all[0]); const next = E.saleOf(shop.seed, cyc).map((q) => q.id); if (next.includes(all[0]) || !all.slice(1).every((id) => next.includes(id))) return false;
    const L = [...have]; for (const id of L.slice(0, -2)) own(id); E.enterHouse(shop); const r = P.inHouse, two = E.salePosters(1280, 720, r); E.drawInterior(); if (r.sale.length !== 2 || two.map((p) => p.i).join() !== '0,1' || !(two[0].x < 400 && two[1].x > 800) || E.salePosters(844, 390, r).length !== 2) return false;
    E.leaveHouse(); L.forEach(own); E.enterHouse(shop); E.drawInterior(); return P.inHouse.sale.length === 0 && E.salePosters(1280, 720, P.inHouse).length === 0;
  });
  test('akció: a pénztárnál pontosan az akciós ár fogy, a boltból kilépve nincs akció', () => {
    clr(E.wardrobe); clr(E.wear); clr(E.decor.own); E.enterHouse(shop); const S = P.inHouse.sale; P.money = 9000; let sum = 0;
    for (const q of S) { if (!E.basketAdd(q.id)) return false; sum += q.price; } if (S.length !== 4 || E.basketTotal() !== sum) return false;
    const c = E.checkout(); if (!c.ok || P.money !== 9000 - sum || !S.every((q) => E.wardrobe[q.id] || E.decor.own[q.id])) return false;
    E.leaveHouse(); return S.every((q) => E.priceOf(q.id) === q.old);
  });
  test('akció: a plakátok minden képernyőn láthatók, nem fedik a szobát, egymást, az E-gombot; koppintásra a jó áruhoz visznek', () => {
    const sep = (a, b) => a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y;
    try {
      for (const touch of [false, true]) for (const [w, h] of [[1280, 720], [1024, 768], [844, 390], [568, 320]]) {
        G.setTouchMode(touch); window.innerWidth = w; window.innerHeight = h; G.resize(); clr(E.wardrobe); clr(E.decor.own); E.enterHouse(shop); const r = P.inHouse, V = E.roomView(r), L = E.salePosters(w, h, r), room = { x: V.cx - r.rw * V.k / 2, y: V.cy - r.rh * V.k / 2, w: r.rw * V.k, h: r.rh * V.k };
        if (L.length < 3 || !L.every((p) => p.w >= 56 && p.x >= 0 && p.x + p.w <= w && p.y >= 50 && p.y + p.h <= h - 30 && sep(p, room)) || !L.every((p, i) => L.every((o, j) => i === j || sep(p, o)))) { console.error(w, h, touch, JSON.stringify(L)); return false; }
        if (touch && !L.every((p) => sep(p, { x: w - 100, y: h - 100, w: 100, h: 100 }))) return false;
        E.drawInterior();
        for (const p of L) for (const [fx, fy] of [[0.05, 0.05], [0.95, 0.05], [0.5, 0.9]]) {   // valódi koppintás, a sarkokon is
          E.navClear(); E.handleTap(p.x + p.w * fx, p.y + p.h * fy); const t = E.nav.goal && E.shopTarget(E.shopLayout(r.rw, r.rh), E.nav.goal.x, E.nav.goal.y); if (G.mapOpen || !t || t.k !== 'aru' || t.g.name !== r.sale[p.i].id) { console.error('koppintás', w, h, touch, r.sale[p.i].id, t && t.g && t.g.name); return false; }
        }
        E.leaveHouse();
      }
      return true;
    } finally { G.setTouchMode(false); window.innerWidth = 1280; window.innerHeight = 720; G.resize(); }
  });
}

// --- fordulók (ADR-0054): rajz és a belső nézet nagyobb autó-köre ---
check('a fordulók rajza hibátlanul lefut, és a buszról / vonatról nézve nagyobb körben élnek az autók', (() => { try { const T = World.turnsIn(1500, 1500, 9000), x = G.player.x, y = G.player.y; for (const t of T) { G.player.x = t.x; G.player.y = t.y; G.drawTurn(t); } G.player.x = x; G.player.y = y; const a = G.trafficViewR(), rd = G.player.ride, st = World.transit().lines[0]; G.player.ride = { line: st, k: 0 }; const b = G.trafficViewR(); G.player.ride = rd; return T.length > 20 && a < 2400 && b === 2400; } catch (e) { console.error(e); return false; } })());
// ---- vadak a vonat és a busz előtt (ADR-0058) ----
check('vadak a pályán: vonaton és buszon utazva is a kép elé kerülnek (rajzlista, belső nézet), és a rajzuk hibátlan', (() => {
  const P = G.player, was = { x: P.x, y: P.y, ride: P.ride, inHouse: P.inHouse, riding: P.riding }, c0 = G.worldClock;
  try {
    P.inHouse = null; P.riding = null;
    return ['vonat', 'bus'].every((kind) => { const L = World.transit().lines.find((l) => l.kind === kind); for (let t = 1000; t < 1600; t += 0.5) { const v = World.transitAt(L, 0, t); if (!World.transitAnimals(t, v.x, v.y, 600).some((q) => q.line === L && q.n === 0 && q.k > 0.4 && q.k < 0.6)) continue;
      G.setWorldClock(() => t); P.x = v.x; P.y = v.y; P.ride = { line: L, k: 0 }; const n = G.buildDrawList().filter((e) => e.type === 'allat' && e.alpha != null).length; G.drawRideView(); const m = G.rideItems().filter((o) => o.e.type === 'allat' && o.e.alpha != null).length; G.drawRideView(); P.ride = null; G.drawCity(); return n > 0 && m > 0; } return false; });
  } catch (e) { console.error(e); return false; } finally { Object.assign(P, was); G.setWorldClock(c0); }
})());
check('vadak a pályán: a belső nézetben az állat a saját átlátszóságával rajzolódik, és utána a többi dolog nem lesz átlátszó', (() => {
  const P = G.player, was = { x: P.x, y: P.y, ride: P.ride, inHouse: P.inHouse }, L = World.transit().lines[0], fill = ctxStub.fill, v = World.transitAt(L, 0, 300);
  try {
    P.inHouse = null; P.x = v.x; P.y = v.y; P.ride = { line: L, k: 0 }; G.drawRideView(); let al = []; ctxStub.fill = function () { al.push(ctxStub.globalAlpha); };
    return [300, 1300].every((d) => ['nyul', 'oz', 'roka'].every((kind) => { al = []; ctxStub.globalAlpha = 1; G.RIDE_DRAW.allat({ type: 'allat', kind, wx: G.RV.x + G.RV.c * d, wy: G.RV.y + G.RV.s * d, a: 0, moving: true, hop: 0.5, alpha: 0.1 }, d); return al.length > 3 && al[al.length - 1] === 0.1 && ctxStub.globalAlpha === 1; }));
  } catch (e) { console.error(e); return false; } finally { ctxStub.fill = fill; ctxStub.globalAlpha = 1; Object.assign(P, was); }
})());
// ---- TÁSKÁM (ADR-0060) ----
{
  const P = G.player, was = { money: P.money, feedSack: P.feedSack, holding: P.holding, inHouse: P.inHouse, x: P.x, y: P.y }, bag0 = { ...P.bag }, prod0 = { ...P.prodSack };
  const put = (o, src) => { for (const k of Object.keys(o)) delete o[k]; Object.assign(o, src); }, texts = (fn) => { const T = []; ctxStub.fillText = (t) => T.push(String(t)); try { fn(); } finally { delete ctxStub.fillText; } return T; };
  const mk = () => ({ style: {}, textContent: '', kids: [], appendChild(c) { this.kids.push(c); }, getContext: () => ctxStub }), all = (e) => [e.textContent, ...e.kids.flatMap(all)];
  const withUi = (fn) => { const doc = global.document, ui = { ...G.bagUi }; global.document = { ...doc, createElement: mk }; Object.assign(G.bagUi, { panel: mk(), body: mk(), on: false }); try { return fn(); } catch (e) { console.error(e); return false; } finally { global.document = doc; Object.assign(G.bagUi, ui); } };
  const key = (k) => { listeners.keydown({ key: k, preventDefault() {} }); listeners.keyup({ key: k }); }, S = World.spawnPoint();
  P.inHouse = null; P.x = S.x; P.y = S.y; P.holding = ''; put(P.bag, { repa: 3, kifli: 2 }); put(P.prodSack, { tej: 2 }); P.feedSack = 4; P.money = 3785;
  check('táska: a pénz címletekben pontosan kiadja az összeget (5 Ft-ig)', [0, 5, 500, 3785, 123455, 1e9].every((v) => G.moneyPieces(v).reduce((a, q) => a + q.v * q.n, 0) === v) && G.moneyPieces(3785).length === 8);
  check('táska: a gomb a darabszámot mutatja, kint és házban is; a tanyán a két zsák, a boltban a kosár is látszik', (() => {
    const out = texts(() => G.drawEconomyHud()), h = (t) => World.housesIn(0, 0, 20000).find((q) => q.type === t); const a = G.bagCount() === 11 && out.includes('TÁSKÁM 11') && out.some((t) => /3785 Ft/.test(t)) && G.packs().length === 0;
    G.enterHouse(h('tanya')); const f = G.packs(), b = f.length === 2 && f[0].cap === G.FEED_SACK_MAX && f[0].slots.length === 4 && f[1].slots.join() === 'tej,tej' && texts(() => G.drawEconomyHud()).includes('TÁSKÁM 11'); G.leaveHouse();
    G.enterHouse(h('bolt')); const c = G.packs().length === 1 && G.packs()[0].id === 'kosar'; G.leaveHouse(); return a && b && c;
  })());
  check('táska: a lap részei: pénztárca, kéz, szatyor, takarmány, termények; darabszám, eladási ár, üres helyzetben útmutatás', (() => {
    const s = Object.fromEntries(G.bagSections().map((q) => [q.k, q])), a = s.szatyor.things.find((q) => q.id === 'repa'), b = s.szatyor.things.find((q) => q.id === 'kifli');
    return Object.keys(s).join() === 'penz,kez,szatyor,takarmany,termeny' && a.n === 3 && a.price === G.SELL_PRICE.repa && b.price === 0 && s.takarmany.slots.length === 4 && s.termeny.slots.length === 2 && Object.values(s).every((q) => q.icon && q.title && q.empty) &&
      ['konyv', 'ceruza', 'tarsas', 'maci', 'disz1', 'takarmany', ...Object.keys(G.FOODS), G.BEACH_ICE[0].id].every((k) => G.thingLabel(k) !== 'TÁRGY');
  })());
  check('táska: B nyitja, B és Esc zárja; a gombra koppintva is nyílik; nyitva a játék áll, az E, az M és a H nem csinál semmit', withUi(() => {
    P.x = S.x; P.y = S.y; key('b'); const a = G.bagOpen(), T = all(G.bagUi.body); key('e'); key('m'); key('h'); const b = !P.inHouse && !G.mapOpen && !G.helpOpen(); listeners.keydown({ key: 'ArrowRight', preventDefault() {} }); const x0 = P.x; for (let i = 0; i < 5; i++) { now += 40; rafCb(now); } const c = P.x === x0;
    key('Escape'); const d = !G.bagOpen(); G.drawEconomyHud(); const q = G.bagButton(); G.handleTap(q.x + q.w / 2, q.y + q.h / 2); const e = G.bagOpen(); key('B'); G.openMap(); key('b'); const f = !G.bagOpen(); G.closeMap();
    G.enterHouse(World.housesIn(0, 0, 20000).find((h) => h.type === 'allatkert')); G.drawEconomyHud(); G.enterPen(0); G.draw(); const g = G.bagButton() === null; G.leavePen(); G.leaveHouse();
    return a && b && c && d && e && f && g && T.some((t) => t === 'RÉPA ×3') && T.some((t) => /ELADVA: 25 Ft/.test(t)) && T.some((t) => t === 'TAKARMÁNY: 4 / 8') && ctxStub === G.ctx;
  }));
  check('táska: szerzéskor „+N”, pénznél zöld / piros összeg jelenik meg, majd eltűnik; betöltéskor és fogyáskor nem', (() => {
    G.drawEconomyHud(); G.bagReset(); G.bagWatch(); const a = G.bagFx().length === 0; P.prodSack.tej = 3; P.money += 30; const T = texts(() => G.drawBagFx()), b = T.includes('+1 TEJ') && T.includes('+30 Ft'); P.money -= 150; const c = texts(() => G.drawBagFx()).includes('−150 Ft');
    delete P.bag.kifli; const n = G.bagFx().length; G.bagWatch(); const d = G.bagFx().length === n; G.setTime(G.time + 5); G.bagWatch(); const e = G.bagFx().length === 0; P.bag.alma = 2; G.bagReset(); G.bagWatch(); return a && b && c && d && e && G.bagFx().length === 0 && ctxStub.globalAlpha === 1;
  })());
  check('táska: a megnyitó koppintás click-je nem zárja be; a lapon kezdett kattintás a háttéren és az ✕-en igen', withUi(() => {
    const top = []; global.document.body = { appendChild: (e) => top.push(e) }; G.initBagUi(); const p = top[0], x = p.kids[0].kids[0].kids[1]; G.openBag(); if (!G.bagOpen()) return false;
    p.onclick({ target: p, detail: 1 }); x.onclick({ target: x, detail: 1 }); const a = G.bagOpen(); p.onpointerdown(); p.onclick({ target: p, detail: 1 }); const b = !G.bagOpen(); G.openBag(); p.onclick({ target: p, detail: 1 }); const c = G.bagOpen(); p.onpointerdown(); x.onclick({ target: x, detail: 1 }); return a && b && c && !G.bagOpen();
  }));
  check('táska: sok dolog egyszerre: a pénz akkor is látszik; a kézből eltett étel nem „+1”', (() => {
    G.drawEconomyHud(); put(P.bag, {}); P.holding = ''; G.bagReset(); G.bagWatch(); for (const k of ['repa', 'kifli', 'alma', 'banan', 'eper', 'szolo', 'narancs']) P.bag[k] = 1; P.money -= 350; const T = texts(() => G.drawBagFx()), a = T.includes('−350 Ft') && T.filter((t) => t[0] === '+').length === 5;
    G.setTime(G.time + 5); P.holding = 'alma'; G.bagReset(); G.bagWatch(); P.holding = ''; P.bag.alma = 2; G.bagWatch(); return a && G.bagFx().length === 0;
  })());
  check('táska: a tanyán a zsákok sora nem csúszik az E-gomb alá; ha a rekeszek nem férnek ki, szám áll helyettük', (() => {
    const old = [window.innerWidth, window.innerHeight], h = World.housesIn(0, 0, 20000).find((q) => q.type === 'tanya'); let ok = true; P.feedSack = 8; put(P.prodSack, { tej: 12 }); P.money = 3785; G.setTouchMode(true);
    try { for (const [w, hh] of [[568, 320], [667, 375], [844, 390], [1280, 720]]) for (const seed of [null, 0]) { window.innerWidth = w; window.innerHeight = hh; G.resize(); G.enterHouse(h); P.seedPlot = seed; P.seedYard = seed == null ? null : h.seed; let slots = 0; ctxStub.strokeRect = (x, y, a, c) => { if (Math.abs(a / c - 15 / 16) < 0.01) slots++; }; const T = texts(() => G.drawEconomyHud()); delete ctxStub.strokeRect; const b = G.ecoHudBox(); if (b.x + b.w > w - 100 || !(slots === 20 || (T.includes('8/8') && T.includes('12/12')) || (w === 568 && seed === 0 && T.length === 3))) { ok = false; console.log('  ', w, seed, b, slots, T.join('|')); } P.seedPlot = null; G.leaveHouse(); } }
    finally { G.setTouchMode(false); window.innerWidth = old[0]; window.innerHeight = old[1]; G.resize(); } return ok;
  })());
  put(P.bag, bag0); put(P.prodSack, prod0); Object.assign(P, was); G.bagReset();
}
// ---- saját boltok (ADR-0061) ----
{
  const P = G.player, uh = World.townsOnIsland().flatMap((t) => World.housesIn(t.x, t.y, t.r + 300)).find((h) => h.type === 'uzlet'), all = G.BIZ.map((b) => b.id), ids = all.filter((k) => k !== 'jatszohaz'), was = { money: P.money, x: P.x, y: P.y }, bag0 = { ...P.bag }, prod0 = { ...P.prodSack }, own0 = { ...G.bizOwn }, learn0 = G.packLearn(); G.learn.on = false;   // a boltok alapmenete feladatok nélkül; a feladatok tesztje bekapcsolja
  const put = (o, v) => { for (const k of Object.keys(o)) delete o[k]; Object.assign(o, v); };
  const reset = () => { if (P.inHouse) G.leaveHouse(); G.applyBiz({}); G.applyLearn({ on: false }); P.money = 500; P.holding = ''; put(P.bag, {}); put(P.prodSack, {}); };
  const test = (name, f) => { let ok = false; try { reset(); ok = f() === true; } catch (e) { console.error(e && e.stack || String(e)); } reset(); check('saját bolt: ' + name, ok); };
  const at = (id) => { G.enterHouse(uh); const r = P.inHouse, z = G.bizLayout(r.rw, r.rh).units.find((q) => q.id === id); P.ix = z.x; P.iy = z.y + z.h / 2 + 10; return z; };
  const wait = (n) => { for (let i = 0; i < n; i++) { now += 50; rafCb(now); } }, skip = () => { P.shop.ovenT = P.shop.okT = P.shop.t0 = -Infinity; }, goIn = (id) => { G.enterBiz(id); skip(); }, pick = (k) => { skip(); return G.bizPick(k); };
  const serve = (last) => { for (let i = 0; i < 40; i++) { skip(); const st = G.bizStage(P.shop.o, P.shop.got); if (st.end) return G.bizPick(last || st.ok[0]); if (!G.bizPick(st.ok[0])) return false; } return false; };
  test('a sziget minden településén (városban és faluban is) pontosan egy BOLTSOR van', () => World.townsOnIsland().every((t) => World.housesIn(t.x, t.y, t.r + 300).filter((h) => h.type === 'uzlet' && World.townAt(t.x, t.y).rx === h.town.rx && World.townAt(t.x, t.y).ry === h.town.ry).length === 1));
  test('tizenkét üzlet, a szobán belül, átfedés nélkül; a kijárat és a belépési pont nem esik üzlet hatókörébe', () => {
    for (const [rw, rh] of [[720, 520], [820, 600]]) { const L = G.bizLayout(rw, rh), U = L.units; if (U.length !== 12 || U.some((z) => z.x - z.w / 2 < 8 || z.x + z.w / 2 > rw - 8 || z.y - z.h / 2 < 8 || z.y + z.h / 2 > rh - 20) || U.some((a, i) => U.some((b, j) => j > i && Math.abs(a.x - b.x) < (a.w + b.w) / 2 && Math.abs(a.y - b.y) < (a.h + b.h) / 2 + 26)) || G.bizTarget({ rw, rh }, rw / 2, rh - 40) || G.bizTarget({ rw, rh }, rw / 2, rh - 10)) return false; } return true;
  });
  test('megnyitás: E → kérdés → KINYITOM; az első 200 Ft, az induló pénzből telik; a következő drágább; kevés pénznél nem nyílik és nem fogy', () => {
    at('allatorvos'); G.onUse(); if (!P.list || P.list.kind !== 'nyitas' || P.money !== 500) return false; G.drawInterior(); G.onUse(); if (P.list || P.money !== 500) return false; G.onUse(); G.menuNav(-1); G.onUse(); if (P.money !== 300 || G.bizOwn.allatorvos !== 0 || !P.shop || P.shop.id !== 'allatorvos' || G.menuKind() !== 'sajat') return false;
    listeners.keydown({ key: 'Escape', preventDefault() {} }); listeners.keyup({ key: 'Escape' }); if (P.shop || !P.inHouse) return false;
    at('pizzeria'); G.onUse(); G.menuNav(-1); if (!/GYŰJTS/.test(G.helpNow().text)) return false; G.onUse(); if (P.shop || P.money !== 300 || 'pizzeria' in G.bizOwn || G.bizPrice() !== 500) return false; G.closeList();
    at('allatorvos'); G.onUse(); return !!P.shop && P.money === 300 && G.openBiz('allatorvos').ok === false && P.money === 300;
  });
  test('minden bolt első 40 rendelése végigvihető, a jó gomb mindig a gombok közt van, legfeljebb 17 lépés; a rendelés kilépve is ugyanaz', () => {
    for (const id of ids) for (let n = 0; n < 40; n++) { const o = G.bizOrder(id, n), got = []; if (JSON.stringify(o) !== JSON.stringify(G.bizOrder(id, n))) return false; let st; for (let k = 0; ; k++) { st = G.bizStage(o, got); if (!st.ok.length || !(st.tool ? !st.opts.length && (G.HAIR_SPOTS[st.tool] || (id === 'fabrika' ? G.fabSpots(o, st.tool, got) : G.clinicSpots(o, st.tool, got)).length) : st.ok.every((q) => st.opts.includes(q))) || !st.opts.every((q) => G.bizThing(q)) || st.opts.length > 6 || !st.ask) return false; if (st.end) break; if (k > 17) return false; got.push(st.ok[k % st.ok.length]); } } return true;
  });
  test('kiszolgálás: +pénz, +1 szív, mentődik, majd jön a következő vevő; közben a dupla nyomás nem fizet kétszer', () => {
    for (const id of ids) { G.applyBiz({ [id]: 0, polc: [1, [['FENYO', 'FZOLD'], ['CSIBE', 'FSARGA']]], konyv: [1, [['MESE', 'CITROM'], ['UJSAG', 'PIROS']]] }); P.money = 0; G.enterHouse(uh); goIn(id); if (!serve() || P.money < (id === 'fagyizo' ? 10 : 40) || G.bizOwn[id] !== 1 || JSON.parse(lsStore['cica.shops'])[id] !== 1) return false; const m = P.money; G.onUse(); G.bizPick('AD'); G.bizPick('SIMI'); if (P.money !== m || G.bizOwn[id] !== 1) return false; wait(60); if (!P.shop || P.shop.o.n !== 1 || P.shop.got.length || P.shop.doneT !== -Infinity) return false; G.leaveHouse(); if (P.shop) return false; } return true;
  });
  test('rossz gomb: nincs büntetés, semmi nem vész el, csak jelzés; a pizzára nem kerül több, mint amit kért', () => {
    G.applyBiz({ burgeres: 0, pizzeria: 0 }); G.enterHouse(uh); goIn('burgeres'); pick('ALJA'); const m = P.money; if (pick('ALJA') || P.shop.got.length !== 1 || P.money !== m || !(P.shop.badT > -Infinity)) return false;
    goIn('pizzeria'); for (const q of ['TESZTA', 'SZOSZ', 'SAJT']) if (!pick(q)) return false; const k = Object.keys(P.shop.o.need)[0]; for (let i = 0; i < P.shop.o.need[k]; i++) if (!pick(k)) return false; return !pick(k) && !pick('SUTO') && P.shop.got.length === 3 + P.shop.o.need[k];
  });
  test('pizza: előbb a tészta, a szósz és a sajt, csak utána a feltét, a végén a sütés; sülés közben nem adható oda, utána igen', () => {
    G.applyBiz({ pizzeria: 0 }); G.enterHouse(uh); goIn('pizzeria'); const top = Object.keys(P.shop.o.need)[0]; if (pick(top) || pick('SZOSZ') || pick('SUTO') || P.shop.got.length) return false; for (const q of ['TESZTA', 'SZOSZ', 'SAJT']) if (!pick(q)) return false; if (pick('SUTO')) return false;
    for (const [k, n] of Object.entries(P.shop.o.need)) for (let i = 0; i < n; i++) if (!pick(k)) return false; if (!pick('SUTO')) return false; wait(20); G.drawInterior(); if (G.bizPick('AD') || P.shop.doneT !== -Infinity) return false; wait(50); return G.bizPick('AD') && G.bizOwn.pizzeria === 1;
  });
  test('pizza: a SAJT dupla koppintása után a kijelölés az első feltéten marad; sülés közben a KI él', () => {
    G.applyBiz({ pizzeria: 0 }); G.enterHouse(uh); goIn('pizzeria'); pick('TESZTA'); pick('SZOSZ'); skip(); const tap = (i) => { const V = G.bizView(G.W, G.H, G.bizOpts(P.shop).length), b = i < 0 ? V.exit : V.btn[i]; G.handleTap(b.x + b.w / 2, b.y + b.h / 2); };
    tap(2); if (P.shop.got.length !== 3 || P.shop.sel !== 0) return false; tap(4); if (P.shop.sel !== 0 || P.shop.got.length !== 3 || P.shop.badT > -Infinity) return false; for (const [k, n] of Object.entries(P.shop.o.need)) for (let i = 0; i < n; i++) pick(k); if (!pick('SUTO')) return false; tap(-1); return P.shop === null && !!P.inHouse;
  });
  test('fagyizó: fagyit és jégkrémet is kérnek; a jégkrém keverhető (bármilyen sorrendben), a fagyihoz mindkét tölcsér és mind a négy íz jön; egy jégkrém és minden gombóc 10 Ft', () => {
    const seen = new Set(), O = Array.from({ length: 60 }, (_, n) => G.bizOrder('fagyizo', n)); for (const o of O) for (const k of [o.ice, ...(o.mix || [o.cone, ...o.scoops])]) seen.add(k);
    if (!['FAGYI', 'JEGKREM', 'TOLCSER', 'CSOKITOLCSER', 'JBANAN', 'JVANILIA', 'JCSOKI', 'GEPER', 'GCSOKI', 'GCSERESZNYE', 'GVANILIA'].every((k) => seen.has(k)) || !O.some((o) => o.mix && o.mix.length === 1) || O.some((o) => o.mix && new Set(o.mix).size !== o.mix.length) || O.some((o) => o.scoops && !(o.scoops.length >= 1 && o.scoops.length <= 3))) return false;
    if (O.slice(0, 4).filter((o) => o.cone).map((o) => o.cone).sort().join() !== 'CSOKITOLCSER,TOLCSER' || O.slice(0, 4).filter((o) => o.mix).map((o) => o.mix.length).join() !== '1,2') return false;   // az első négy vevőnél már minden választás előjön
    const m = O.find((o) => o.mix && o.mix.length === 2), f = O.find((o) => o.scoops && o.scoops.length > 1); if (!m || !f) return false; G.applyBiz({ fagyizo: m.n }); G.enterHouse(uh); goIn('fagyizo'); P.money = 0;
    if (pick('FAGYI') || !pick('JEGKREM') || !pick(m.mix[1]) || pick(m.mix[1]) || pick('AD') || !pick(m.mix[0]) || !pick('AD') || P.money !== 10) return false;
    G.applyBiz({ fagyizo: f.n }); goIn('fagyizo'); P.money = 0; if (!pick('FAGYI') || pick(f.scoops[0]) || !pick(f.cone)) return false; for (const k of f.scoops) if (!pick(k)) return false; if (!pick('AD') || P.money !== 10 * f.scoops.length) return false;
    const big = Array.from({ length: 60 }, (_, i) => G.bizOrder('fagyizo', 200 + i)).find((o) => o.scoops && o.scoops.length === 3); G.applyBiz({ fagyizo: big.n }); goIn('fagyizo'); P.money = 0; return serve() && P.money === 30;
  });
  test('állatmenhely: kilenc vevőnként mind a kilenc állat sorra kerül; a holmi az állathoz illik; négy gomb, köztük a jó, a szintén illő holmi nem félrevezető; két holmi bármilyen sorrendben; a kérés telefonon is olvasható', () => {
    const PAL = { KUTYA: 'CSONT,PORAZ', MACSKA: 'GOMBOLYAG,HAL', NYUL: 'REPA,SZENA', HORCSOG: 'KEREK,MAG', TENGERIMALAC: 'HAZIKO,UBORKA', TEKNOS: 'SALATALEVEL,KO', GEKKO: 'LAMPA,TUCSOK', KAPIBARA: 'MEDENCE,NARANCS', FARKAS: 'GYUMOLCS,PLED' }, at0 = new Set();
    for (let n = 0; n < 90; n += 9) if (new Set(Array.from({ length: 9 }, (_, i) => G.bizOrder('menhely', n + i).adopt)).size !== 9) return false;
    for (let n = 0; n < 3000; n++) if (G.bizOrder('menhely', n).adopt === G.bizOrder('menhely', n + 1).adopt) return false;
    const ALSO = { TEKNOS: ['UBORKA', 'LAMPA', 'MEDENCE'], KAPIBARA: ['UBORKA', 'SALATALEVEL'], HORCSOG: ['HAZIKO'], FARKAS: ['NARANCS'] };
    for (let n = 0; n < 120; n++) { const o = G.bizOrder('menhely', n), own = PAL[o.adopt].split(','); at0.add(o.pets.indexOf(o.adopt)); if (o.want.length !== (n < 5 ? 1 : 2) || !o.want.every((k) => own.includes(k)) || new Set(o.pets).size !== 4 || new Set(o.things).size !== 4 || o.things.some((k) => (ALSO[o.adopt] || []).includes(k)) || !o.pets.includes(o.adopt) || !o.want.every((k) => o.things.includes(k)) || o.things.some((k) => own.includes(k) && !o.want.includes(k))) return false; }
    if (at0.size !== 4) return false;
    { const old = [window.innerWidth, window.innerHeight], mt = ctxStub.measureText, ft = ctxStub.fillText, px = () => parseFloat(/([\d.]+)px/.exec(ctxStub.font)[1]), small = []; G.enterHouse(uh); G.setTouchMode(true); window.innerWidth = 568; window.innerHeight = 320; G.resize();
      try { ctxStub.measureText = (t) => ({ width: String(t).length * px() * 0.7 }); ctxStub.fillText = (t) => { if (/[A-ZÁÉÍÓÖŐÚÜŰ]{4}/.test(t) && px() < 11) small.push(`${t} ${px()}`); }; for (let n = 0; n < 45; n++) { G.applyBiz({ menhely: n }); goIn('menhely'); P.shop.t0 = G.time - 5; G.drawBizScene(); P.shop.got = [P.shop.o.adopt]; G.drawBizScene(); } }
      finally { ctxStub.measureText = mt; ctxStub.fillText = ft; G.setTouchMode(false); window.innerWidth = old[0]; window.innerHeight = old[1]; G.resize(); G.leaveHouse(); } if (small.length) { console.log('  ', [...new Set(small)].join(' | ')); return false; } }
    G.applyBiz({ menhely: 5 }); G.enterHouse(uh); goIn('menhely'); { const q = P.shop.o; P.money = 0; if (!pick(q.adopt) || !pick(q.want[1]) || pick(q.want[1]) || !pick(q.want[0]) || !pick('AD') || P.money !== 50) return false; } G.leaveHouse();
    G.applyBiz({ menhely: 0 }); G.enterHouse(uh); goIn('menhely'); const o = P.shop.o, bad = o.pets.find((k) => k !== o.adopt), said = [], ft = ctxStub.fillText; P.shop.t0 = G.time - 5; ctxStub.fillText = (t) => said.push(String(t)); try { G.drawInterior(); } finally { ctxStub.fillText = ft; }
    if (!said.some((t) => / KÉREK$/.test(t)) || !said.some((t) => /^ÉS /.test(t)) || said.some((t) => /undefined/.test(t))) return false; P.money = 0; return !pick(bad) && pick(o.adopt) && !pick(o.adopt) && pick(o.want[0]) && pick('AD') && P.money === 40;
  });
  test('fodrászat: hat vendégenként mind a hat kérés; a szerszámot tényleg végig kell vinni a fején (egér / ujj és nyilak); munka közben az E nem lép ki, a KI igen; a végén fizet', () => {
    const at1 = (x, y) => { const I = G.bizView(G.W, G.H, 0).item, u = I.s / 104; return [I.x + x * u, I.y + y * u]; }, tick = (n) => { for (let i = 0; i < n; i++) { now += 50; rafCb(now); } };
    for (let n = 0; n < 60; n += 6) if (new Set(Array.from({ length: 6 }, (_, i) => G.bizOrder('fodrasz', n + i).svc)).size !== 6) return false;
    for (let n = 0; n < 120; n++) { const o = G.bizOrder('fodrasz', n); if (o.svc === G.bizOrder('fodrasz', n + 1).svc || o.steps.some((t, i) => !G.HAIR_SPOTS[t] || o.tools[i].some((q) => o.steps.indexOf(q) > i) || o.tools[i].length !== 4 || new Set(o.tools[i]).size !== 4 || !o.tools[i].includes(t) || o.tools[i].filter((q) => ['OLLO', 'BOROTVA', 'HAJNYIRO'].includes(q)).length > (['OLLO', 'BOROTVA', 'HAJNYIRO'].includes(t) ? 1 : 3))) return false; }
    const seen = new Set(); G.enterHouse(uh);
    for (let n = 0; n < 12; n++) {
      G.applyBiz({ fodrasz: n }); goIn('fodrasz'); const s = P.shop, o = s.o; seen.add(o.svc); P.money = 0; if (pick(o.tools[0].find((k) => k !== o.steps[0]))) return false;
      for (const t of o.steps) {
        if (!pick(t) || G.hairWork(s) !== t || G.bizOpts(s).length) return false; const L = G.HAIR_SPOTS[t], len = s.got.length;
        G.onUse(); G.menuNav(1); if (P.shop !== s || s.got.length !== len) return false; tick(12); if (s.got.length !== len || s.work.hit.some(Boolean)) return false;   // magától nem halad
        L.forEach(([x, y], i) => { const [a, b] = at1(x, y); G.hairPointer(a, b, true); if (!s.work.hit[i]) throw new Error('nem ért el: ' + t + i); if (i === 0 && L.length > 3 && s.work.hit.every(Boolean)) throw new Error('egy pont mind'); }); G.drawBizScene(); tick(14); if (s.got.length !== len + 1) return false;
      }
      if (!G.bizStage(o, s.got).end || !pick('TUKOR') || P.money !== 40 + 10 * o.lv || G.bizOwn.fodrasz !== n + 1) return false; G.drawBizScene();
    }
    if (seen.size !== 6) return false; let n = 0; while (G.bizOrder('fodrasz', n).svc !== 'VAGAS') n++; G.applyBiz({ fodrasz: n }); goIn('fodrasz'); const s = P.shop; for (const t of s.o.steps) if (t !== 'OLLO') { pick(t); s.work.hit.fill(true); s.work.okT = -9; skip(); tick(1); } pick('OLLO');
    { const H = {}, cv = { addEventListener: (k, f) => { (H[k] = H[k] || []).push(f); } }, ev = (k, id, x, y, type = 'touch') => { const [a, b] = at1(x, y); for (const f of H[k]) f({ pointerId: id, pointerType: type, clientX: a, clientY: b }); }, hits = () => s.work.hit.filter(Boolean).length;
      G.hairBind(cv, (e) => ({ id: e.pointerId, x: e.clientX, y: e.clientY })); ev('pointerdown', 1, -45, -95); ev('pointerdown', 2, 45, 0); ev('pointermove', 2, 44, 0); ev('pointermove', 1, -44, -95); ev('pointermove', 2, 25, -10); if (hits()) return false;   // a második ujj nem számít
      ev('pointercancel', 1, 0, 0); ev('pointermove', 1, 25, -10); if (hits()) return false; ev('pointerdown', 3, 25, -10); if (hits() !== 1) return false; ev('pointerup', 3, 25, -10); s.work.hit.fill(false); }
    G.hairPointer(...at1(-25, -40), true); G.hairPointer(...at1(-25, 0), false); if (s.work.hit.filter(Boolean).length !== 3) return false;   // egy gyors húzás a bal oldal mindhárom pontját eléri
    const len = s.got.length; let left = 400; while (s.got.length === len && left--) { const i = s.work.hit.indexOf(false), [x, y] = i < 0 ? [s.work.x, s.work.y] : G.HAIR_SPOTS.OLLO[i]; for (const [k, on] of [['ArrowRight', x > s.work.x + 3], ['ArrowLeft', x < s.work.x - 3], ['ArrowDown', y > s.work.y + 3], ['ArrowUp', y < s.work.y - 3]]) G.keys[k] = on; tick(1); }
    for (const k of ['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp']) G.keys[k] = false; if (s.got.length !== len + 1) return false;   // csak nyilakkal is végigvihető
    const V = G.bizView(G.W, G.H, 0); G.handleTap(V.exit.x + 5, V.exit.y + 5); return P.shop === null;
  });
  test('játszóház: két gyerekig a pultnál, a harmadiktól a teremben; a piros körhöz oda kell menni; minden kérés teljesíthető; a végén gyerekenként 100 Ft és egy szív; kilépve megáll', () => {
    const tick = (n, f) => { for (let i = 0; i < n; i++) { now += 50; rafCb(now); if (f && f()) return true; } return !f; }, R = () => G.playState(), kinds = new Set();
    for (const own of [0, 1, 2, 5, 15]) {
      G.applyBiz({ jatszohaz: own }); if (!P.inHouse) G.enterHouse(uh); goIn('jatszohaz'); P.money = 0; const want = 3 + (own >= 15 ? 2 : own >= 5 ? 1 : 0);
      for (let i = 0; i < 3; i++) { if (R().phase !== 'erkezik' || G.bizOpts(P.shop).join() !== 'BEHOZOM') return false; G.drawBizScene(); if (!pick('BEHOZOM')) return false; } if (R().phase !== 'jatszik' || G.bizOpts(P.shop).length) return false;
      if (own === 0) { tick(20); const t = R().t; G.leaveBiz(); tick(40); if (R().t !== t || R().kids.length !== 3) return false; goIn('jatszohaz'); if (R().phase !== 'jatszik') return false; }
      let guard = 0; while (R().phase === 'jatszik' && guard++ < 80) {
        if (!tick(1600, () => R().phase !== 'jatszik' || R().kids.some((b) => b.need))) return false; if (R().phase !== 'jatszik') break; const b = R().kids.find((q) => q.need); G.drawBizScene();
        if (guard % 2) G.onUse(); else { G.playState().kids.filter((q) => q !== b).forEach((q) => { q.need = q.plan = ''; q.next = 9; }); const E = []; const el = ctxStub.ellipse; ctxStub.ellipse = (x, y, a, c) => { if (ctxStub.strokeStyle === '#e01e28' && c > a) E.push([x, y, c]); }; G.drawBizScene(); ctxStub.ellipse = el; const [cx, cy, cr] = E[0]; for (const dy of [0, -cr * 0.75, cr * 0.75]) { R().me.go = null; G.handleTap(cx, cy + dy); if (!R().me.go || R().me.go.kid !== b.i) return false; } }   // a KIRAJZOLT piros körre koppintunk: a közepére, a tetejére, az aljára
        if (R().open < 0 && !tick(400, () => R().open >= 0)) return false;
        const k = R().kids[R().open], o = G.bizOpts(P.shop), ok = G.PLAY_NEED[k.need].give; kinds.add(k.need); if (o.length !== 4 || new Set(o).size !== 4 || !o.includes(ok) || o.some((q) => !G.BIZ_THING[q])) return false;
        G.drawBizScene(); if (pick(o.find((q) => q !== ok)) || !pick(ok) || pick(ok)) return false; G.drawBizScene(); tick(30); if (R().open >= 0 || k.need) return false;
      }
      if (R().phase !== 'szulok' || R().kids.length !== want || P.money) return false; G.drawBizScene(); if (!tick(1200, () => R().phase === 'erkezik') || P.money !== 100 * want || G.bizOwn.jatszohaz !== own + want) return false;
    }
    {
      const old = [window.innerWidth, window.innerHeight]; let ok = true; try { G.setTouchMode(true); for (const [w, h] of [[568, 320], [667, 375], [844, 390], [1280, 720]]) { window.innerWidth = w; window.innerHeight = h; G.resize(); G.applyBiz({ jatszohaz: 0 }); goIn('jatszohaz'); for (let i = 0; i < 3; i++) pick('BEHOZOM'); const b = R().kids[0];
        for (const k of Object.keys(G.PLAY_NEED)) { b.need = k; [b.x, b.y] = G.PLAY_NEED[k].at || [50, 60]; const [x, y, u] = G.playKidAt(b); for (const [dx, dy] of [[0, 0], [0, -28], [0, -55], [24, -60]]) { R().me.go = null; G.handleTap(x + dx * u, y + dy * u); if (!R().me.go || R().me.go.kid !== 0) { ok = false; console.log('  ', w, h, k, dx, dy); } } } } }
      finally { G.setTouchMode(false); window.innerWidth = old[0]; window.innerHeight = old[1]; G.resize(); } if (!ok) return false;
      G.applyBiz({ jatszohaz: 3 }); goIn('jatszohaz'); for (let i = 0; i < 3; i++) pick('BEHOZOM'); const q = R(); q.phase = 'szulok'; let deco = false; const ft = ctxStub.fillText; ctxStub.fillText = (t) => { if (/ÚJ DÍSZ/.test(t)) deco = true; }; try { tick(300, () => { G.drawBizScene(); return R().phase === 'erkezik'; }); } finally { ctxStub.fillText = ft; } if (!deco) return false;   // a csillagot ki is írja
    }
    if (kinds.size !== 7) { console.log('  ', [...kinds].join()); return false; } G.applyBiz({ jatszohaz: 0 }); goIn('jatszohaz'); for (let i = 0; i < 3; i++) pick('BEHOZOM'); const x = R().me.x; G.keys.ArrowRight = true; tick(8); G.keys.ArrowRight = false; if (!(R().me.x > x + 5)) return false;
    const V = G.bizView(G.W, G.H, 0); G.handleTap(V.exit.x + 5, V.exit.y + 5); return P.shop === null;
  });
  test('rendelő: tizennégy betegenként minden panasz; lázmérés mindenkinél, vérvétel a panasztól függ; röntgen után a játékos dönt; a gipsz fehér is lehet; mindig 80 Ft', () => {
    const tick = (n) => { for (let i = 0; i < n; i++) { now += 50; rafCb(now); } }, seen = new Set(), bones = new Set(); G.enterHouse(uh);
    for (let n = 0; n < 140; n += 14) if (new Set(Array.from({ length: 14 }, (_, i) => G.bizOrder('rendelo', n + i).care)).size !== 14) return false;
    for (let n = 0; n < 400; n++) {
      const o = G.bizOrder('rendelo', n), c = G.CLINIC[o.care], T = o.flow.filter((q) => q.tool).map((q) => q.tool); if (o.care === G.bizOrder('rendelo', n + 1).care || T[0] !== 'LAZMERO' || T.includes('VERVETEL') !== !!c.blood || (c.exam && !T.includes(c.exam))) return false;
      if (c.bone) { bones.add(o.care + o.broken); const q = o.flow[o.seen]; if (T.includes('GIPSZ') !== o.broken || T.includes('KOTES') === o.broken || q.opts.length !== 2 || /TÖR|TÖRT/.test(q.ask)) return false; }
      for (const q of o.flow) if (q.opts && (new Set(q.opts).size !== q.opts.length || !q.ok.every((k) => q.opts.includes(k)) || q.opts.some((k) => c.no.includes(k)) || q.opts.some((k) => !q.ok.includes(k) && T.includes(k) && !c.bone))) return false;
    }
    if (bones.size !== 6) return false;
    for (let n = 0; n < 28; n++) {
      G.applyBiz({ rendelo: n }); goIn('rendelo'); const s = P.shop, o = s.o; seen.add(o.care); P.money = 0; let guard = 0;
      while (!G.bizStage(o, s.got).end) { if (guard++ > 20) return false; skip(); const st = G.bizStage(o, s.got), len = s.got.length; G.drawBizScene(); if (!st.tool) { const bad = st.opts.find((k) => !st.ok.includes(k)); if (bad && pick(bad)) return false; if (!pick(st.ok[0])) return false; continue; }
        const I = G.bizView(G.W, G.H, 0).item, u = I.s / 104, L = G.clinicSpots(o, st.tool, s.got); if (L.some(([x, y]) => Math.abs(x) > 52 || y < -100 || y > 4)) return false; tick(6); if (s.got.length !== len) return false; L.forEach(([x, y]) => G.hairPointer(I.x + x * u, I.y + y * u, true)); G.drawBizScene(); tick(16); if (s.got.length !== len + 1) return false; }
      if (!pick('MATRICA') || P.money !== 80 || G.bizOwn.rendelo !== n + 1) return false; G.drawBizScene();
    }
    // a döntést semmilyen felirat nem árulja el: a röntgen után eltört és ép csontnál ugyanazok a szövegek látszanak
    for (let n = 0, k = 0; k < 6; n++) {
      const o = G.bizOrder('rendelo', n); if (!G.CLINIC[o.care].bone) continue; k++;
      const texts = [true, false].map((broken) => { G.applyBiz({ rendelo: n }); goIn('rendelo'); const s = P.shop; s.o.broken = broken; s.got = o.flow.slice(0, o.seen).map((q) => (q.tool ? 'KESZ' : q.ok[0])); skip(); const L = [], old = ctxStub.fillText; ctxStub.fillText = (t) => L.push(String(t)); G.drawBizScene(); if (old) ctxStub.fillText = old; else delete ctxStub.fillText; return L.join('|'); });
      if (!texts[0].includes('GIPSZ') || texts[0] !== texts[1]) return false;
    }
    return seen.size === 14;
  });
  test('FABRIKA: reggel ünnep → forma → fűrész → csiszoló → szín → polc; 3 darabtól NYITÁS; délután a kért formát adod, 100 Ft; elfogyott polc után új reggel; mentődik', () => {
    const tick = (n) => { for (let i = 0; i < n; i++) { now += 50; rafCb(now); } }, steer = () => { const s = P.shop, st = G.bizStage(s.o, s.got), I = G.bizView(G.W, G.H, 0).item, u = I.s / 104, L = G.fabSpots(s.o, st.tool, s.got), len = s.got.length; G.drawBizScene(); if (!L.length || L.some(([x, y]) => Math.abs(x) > 52 || y < -100 || y > 4)) return false; tick(6); if (s.got.length !== len) return false; L.forEach(([x, y]) => G.hairPointer(I.x + x * u, I.y + y * u, true)); G.drawBizScene(); tick(16); return s.got.length === len + 1; };
    const make = (theme, f, c) => { if (!pick(theme) || !pick(f) || !steer() || !steer() || !pick(c) || (c !== 'FNATUR' && !steer())) return false; G.drawBizScene(); return pick('POLCRA'); };
    G.applyBiz({ fabrika: 0 }); G.enterHouse(uh); goIn('fabrika'); P.money = 0; if (P.shop.o.day !== 'reggel' || pick('NYITAS')) return false;
    if (!make('HUSVET', 'NYUSZI', 'FNATUR') || !make('KARACSONY', 'FENYO', 'FZOLD') || pick('NYITAS') || !make('SZULINAP', 'LUFI', 'FPIROS')) return false;
    if (G.fab.shelf.length !== 3 || G.bizOwn.fabrika !== 0 || P.money !== 0 || JSON.stringify(JSON.parse(lsStore['cica.shops']).polc) !== '[0,[["NYUSZI","FNATUR"],["FENYO","FZOLD"],["LUFI","FPIROS"]]]') return false;
    G.leaveBiz(); G.applyBiz({}); G.loadEconomy(); if (G.fab.shelf.length !== 3 || G.buildProgress().shops.polc[1].length !== 3) return false; goIn('fabrika'); if (!pick('NYITAS') || P.shop.o.day !== 'delutan') return false;
    for (let n = 0; n < 3; n++) { const o = P.shop.o, left = G.fab.shelf.length; if (o.make || !G.fab.shelf.some((q) => q.f === o.form)) return false; const bad = o.opts.find((f) => f !== o.form); G.drawBizScene(); if (bad && pick(bad)) return false; if (!pick(o.form)) return false; G.drawBizScene(); if (!pick('AD') || P.money !== 100 * (n + 1) || G.fab.shelf.length !== left - 1) return false; G.drawBizScene(); wait(60); }
    if (P.shop.o.day !== 'reggel' || G.fab.open || G.bizOwn.fabrika !== 3 || 'polc' in G.packBiz()) return false;
    G.applyBiz({ fabrika: 3, polc: [1, [['LUFI', 'FPIROS']]] }); goIn('fabrika'); const o = P.shop.o; if (!o.make || o.form === 'LUFI' || !pick('KESZITEM') || !steer() || !steer() || !pick('FROZSA') || !steer() || !pick('AD')) return false;   // ami nincs a polcon, helyben készül
    return P.money === 400 && G.fab.shelf.length === 1 && G.fab.open;
  });
  test('FABRIKA: hat darabnál tele a polc; a hibás mentés tisztul; mind a 12 forma rajzolható, a fűrész pontjai a körvonalon vannak', () => {
    const q = ['LUFI', 'FPIROS']; G.applyBiz({ fabrika: 1, polc: [0, Array(9).fill(q)] }); goIn('fabrika'); if (G.fab.shelf.length !== 6 || JSON.stringify(G.bizOpts(P.shop)) !== '["NYITAS"]') return false; G.drawBizScene();
    for (const bad of [null, 5, 'x', [1], [1, 'x'], [1, [['LUFI', 'kek'], ['constructor', 'FPIROS'], null]]]) { const c = G.cleanFab(bad); if (c.shelf.length || c.open) return false; }
    const F = Object.keys(G.FAB_FORM); for (const f of F) { for (const c of ['', ...Object.keys(G.FAB_PAINT)]) G.drawFabPiece(f, c, 100, 100, 1, 0.5); if (G.fabCut[f].length !== 10 || G.fabCut[f].flat().some((v) => !Number.isFinite(v))) return false; }
    return F.length === 12 && Object.values(G.FAB_THEME).flat().sort().join() === F.slice().sort().join();
  });
  test('FABRIKA: a csiszoló és az ecset pontjai a formán belül vannak; a lent tartott ujj a fűrész után a csiszolót is viszi; a dupla gomb nem számít kétszer; a 0.63.0 mentése betölthető', () => {
    const inside = (L, x, y) => { let c = false; for (let i = 0, j = L.length - 1; i < L.length; j = i++) { const [a, b] = L[i], [d, e] = L[j]; if ((b > y) !== (e > y) && x < (d - a) * (y - b) / (e - b) + a) c = !c; } return c; };
    for (const f of Object.keys(G.FAB_FORM)) if (G.fabIn(f).length !== 5 || G.fabIn(f).some(([x, y]) => !inside(G.fabLine(f), x, y))) throw new Error('kívül: ' + f);
    G.applyBiz({ fabrika: 0 }); G.enterHouse(uh); goIn('fabrika'); if (!pick('HUSVET') || !pick('NYUSZI')) return false;
    const L = {}, cv = { addEventListener: (t, f) => { L[t] = f; } }, I = G.bizView(G.W, G.H, 0).item, u = I.s / 104, ev = (t, [x, y]) => L[t]({ pointerType: 'touch', pointerId: 7, x: I.x + x * u, y: I.y + y * u }), s = P.shop, tick = (n) => { for (let i = 0; i < n; i++) { now += 50; rafCb(now); } };
    G.hairBind(cv, (e) => ({ x: e.x, y: e.y })); G.fabCut.NYUSZI.forEach((p, i) => ev(i ? 'pointermove' : 'pointerdown', p)); tick(12); if (s.got.length !== 3) return false;
    G.fabIn('NYUSZI').forEach((p) => ev('pointermove', p)); tick(12); if (s.got.length !== 4) return false; ev('pointerup', [0, 0]);
    if (!pick('FNATUR') || !pick('POLCRA')) return false; G.bizPick('POLCRA'); if (G.fab.shelf.length !== 1) return false;
    const fx = JSON.parse(require('fs').readFileSync(require('path').join(__dirname, 'fixtures', 'saves-0.63.json'), 'utf8')); G.leaveBiz(); lsStore['cica.shops'] = fx['cica.shops']; G.loadEconomy();
    if (G.bizOwn.fabrika !== 4 || !G.fab.open || G.fab.shelf.length !== 2 || G.fab.shelf[0].c !== 'FFEHER') return false; goIn('fabrika'); P.money = 0; const form = P.shop.o.form; if (!pick(form) || !pick('AD')) return false; G.bizPick('AD'); return P.money === 100 && G.fab.shelf.length === 1;
  });
  test('KÖNYVESBOLT: délelőtt mind a hét fajta megírható, a tartalma mentődik; 3 darabtól NYITÁS; délután csak a jó szín ÉS fajta jó, 80 Ft; elfogyott polc után új délelőtt', () => {
    const write = (g, t, c) => { if (!pick('KG_' + g) || !pick('KT_' + t)) return false; G.drawBizScene(); if (!pick('KC_' + c)) return false; for (let i = 0; i < 9; i++) { G.drawBizScene(); skip(); const st = G.bizStage(P.shop.o, P.shop.got); if (st.end) return pick('POLCRA'); if (!pick(st.ok[i % st.ok.length])) return false; } return false; };
    G.applyBiz({ konyves: 0 }); G.enterHouse(uh); goIn('konyves'); P.money = 0; const seen = [];
    for (const [g, T] of Object.entries(G.KONYV_GROUP)) for (const t of T) { if (G.konyv.shelf.length === 6) { seen.push(...G.konyv.shelf); G.applyBiz({ konyves: 0 }); goIn('konyves'); } if (G.konyv.shelf.length < 3 && pick('NYITAS')) return false; if (!write(g, t, Object.keys(G.KONYV_COLOR)[seen.length % 6])) { console.log('  ', t, JSON.stringify(P.shop.got)); return false; } } seen.push(...G.konyv.shelf);
    if (seen.map((b) => b.t).sort().join() !== Object.keys(G.KONYV_TYPE).sort().join() || seen.some((b) => !b.w.length) || P.money !== 0 || G.bizOwn.konyves !== 0) return false;
    G.applyBiz({ konyves: 0, konyv: [0, [['MESE', 'CITROM', ['CICA', 'VAR', 'KINCS', 'BULI']], ['MESE', 'PIROS', ['UNI', 'HOLD', 'TORTA', 'ALOM']], ['UJSAG', 'CITROM', ['CIRKUSZ', 'ESOS', 'VICC']]]] }); G.saveEconomy(); const pr = JSON.parse(JSON.stringify(G.buildProgress())), want = JSON.stringify(G.packKonyv()); G.applyBiz({}); G.loadEconomy(); if (JSON.stringify(G.packKonyv()) !== want || JSON.stringify(pr.shops.konyv) !== want || G.konyv.shelf[0].w.length !== 4) return false;
    goIn('konyves'); if (!pick('NYITAS')) return false;
    for (let n = 0; n < 3; n++) { const o = P.shop.o, key = G.konyvKey(o.book); if (o.make || o.opts.length !== 3 - n || !o.opts.includes(key)) return false; G.drawBizScene(); for (const k of o.opts) if (k !== key && pick(k)) return false; if (!pick(key)) return false; G.drawBizScene(); if (!pick('AD') || G.konyv.shelf.length !== 2 - n || P.money !== 80 * (n + 1)) return false; G.bizPick('AD'); if (P.money !== 80 * (n + 1)) return false; G.drawBizScene(); wait(60); }
    return P.shop.o.day === 'reggel' && !G.konyv.open && G.bizOwn.konyves === 3 && !('konyv' in G.packBiz());
  });
  test('KÖNYVESBOLT: ami nincs a polcon, azt helyben megírja (csak a kért színben); a polc marad; tele polcnál csak nyitni lehet; a hibás mentés tisztul', () => {
    for (let n = 3; n < 200; n += 4) { G.applyBiz({ konyves: n, konyv: [1, [['MESE', 'CITROM', ['CICA', 'VAR', 'KINCS', 'BULI']]]] }); G.enterHouse(uh); goIn('konyves'); const o = P.shop.o; P.money = 0; if (!o.make || G.konyvKey(o.book) === 'KB_MESE_CITROM' || !pick('MEGIROM')) return false; const bad = Object.keys(G.KONYV_COLOR).find((c) => c !== o.book.c); if (pick('KC_' + bad) || !pick('KC_' + o.book.c)) return false; for (let i = 0; i < 9; i++) { G.drawBizScene(); const st = G.bizStage(o, P.shop.got); if (st.end) break; if (!pick(st.ok[0])) return false; } if (!pick('AD') || P.money !== 80 || G.konyv.shelf.length !== 1 || !G.konyv.open) return false; G.drawBizScene(); G.leaveHouse(); }
    G.applyBiz({ konyves: 1, konyv: [0, Array(9).fill(['ZENE', 'LILA', ['DO', 'RE', 'MI', 'SZO']])] }); G.enterHouse(uh); goIn('konyves'); if (G.konyv.shelf.length !== 6 || G.bizOpts(P.shop).join() !== 'NYITAS') return false; G.drawBizScene(); pick('NYITAS'); if (P.shop.o.opts.length !== 1) return false;
    for (const bad of [null, 5, 'x', [1], [1, 'x'], [1, [['MESE', 'barna'], ['constructor', 'PIROS'], null]]]) { const c = G.cleanKonyv(bad); if (c.shelf.length || c.open) return false; }
    const c = G.cleanKonyv([1, [['MESE', 'KEK', ['CICA', 'constructor', 'KINCS', 'BULI']], ['SZAMOLO', 'KEK', ['2 + 3 = 5', '<b>']], ['ISKOLA', 'KEK', ['ALMA']], ['ZENE', 'KEK', 5]]]); if (c.shelf.map((b) => b.w.length).join() !== '0,0,1,0') return false;
    G.leaveBiz(); lsStore['cica.shops'] = JSON.parse(require('fs').readFileSync(require('path').join(__dirname, 'fixtures', 'saves-0.67.json'), 'utf8'))['cica.shops']; G.loadEconomy(); return G.konyv.open && G.konyv.shelf.map((b) => b.w.length).join() === '4,3' && G.bizOwn.konyves === 2;
  });
  test('KÖNYVESBOLT: a számolások jók, a szó csak tanult betűkből áll (ha nincs ilyen, számolás jön); hibánál csak a második után villog; minden felirat olvasható, a legkisebb telefonon is', () => {
    for (const letters of [G.LEARN_LETTERS, 'XQ', 'AÁBCDEÉFGHIÍJKLMNOÓÖŐPRSTUÚÜŰVZ']) for (const max of [10, 20, 100]) for (let n = 0; n < 90; n++) { G.applyBiz({}); G.applyLearn({ letters, max }); const o = G.bizOrder('konyves', n); if (letters === 'XQ' ? o.word : !o.word || !G.learnKnows(o.word) || o.keys.length > 6 || [...o.word].some((c) => !o.keys.includes('L' + c))) return false; for (const q of o.sums) { const [a, op, b] = q.txt.split(' '), r = op === '+' ? +a + +b : a - b; if ('N' + r !== q.ok || r < 0 || Math.max(r, +a) > max || +b < 1 || new Set(q.nums).size !== 3 || !q.nums.includes(q.ok) || q.nums.some((k) => +k.slice(1) > max)) return false; } if (new Set(o.sums.map((q) => q.txt)).size !== 3) return false; }
    const old = [window.innerWidth, window.innerHeight], small = new Set(), mt = ctxStub.measureText, ft = ctxStub.fillText, px = () => +(/(\d+(?:\.\d+)?)px/.exec(ctxStub.font) || [0, 0])[1]; let ok = true, inBook = 0; const sc = ctxStub.scale, rs = ctxStub.restore;
    try { ctxStub.measureText = (t) => ({ width: String(t).length * px() * 0.68 }); ctxStub.scale = () => { inBook++; }; ctxStub.restore = () => { inBook = 0; }; ctxStub.fillText = (t, x, y) => { if (!Number.isFinite(x) || !Number.isFinite(y)) ok = false; if (!inBook && /[A-ZÁÉÍÓÖŐÚÜŰ]{3}/.test(t) && px() < 11) small.add(`${t} ${px()}`); };
      for (const [w, h] of [[568, 320], [667, 375], [1280, 720]]) { window.innerWidth = w; window.innerHeight = h; G.setTouchMode(w < 900); G.resize();
        for (const letters of [G.LEARN_LETTERS, 'XQ']) for (const [g, T] of Object.entries(G.KONYV_GROUP)) for (const t of T) for (const pm of [false, true]) { G.applyLearn({ on: false, letters }); G.applyBiz({ konyves: pm ? 3 : 0, ...(pm ? { konyv: [1, [['MESE', 'CITROM']]] } : {}) }); if (!P.inHouse) G.enterHouse(uh); goIn('konyves'); if (pm) Object.assign(P.shop.o, { book: { t, c: 'ROZSA' } }); const plan = pm ? ['MEGIROM', 'KC_ROZSA'] : ['KG_' + g, 'KT_' + t, 'KC_CITROM'];
          for (let i = 0; i < 12; i++) { skip(); P.shop.t0 = G.time - 5; G.drawBizScene(); G.bizOpts(P.shop).forEach((k, j) => { P.shop.sel = j; const q = G.helpNow(); if (!q || !q.text || /undefined/.test(q.text)) ok = false; }); const st = G.bizStage(P.shop.o, P.shop.got); if (st.end) break; if (!pick(plan[i] || st.ok[0])) ok = false; } } }
    } finally { ctxStub.measureText = mt; ctxStub.fillText = ft; ctxStub.scale = sc; ctxStub.restore = rs; G.setTouchMode(false); window.innerWidth = old[0]; window.innerHeight = old[1]; G.resize(); }
    if (small.size) console.log('   kicsi:', [...small].slice(0, 14).join(' | '));
    G.applyBiz({ konyves: 0 }); goIn('konyves'); for (const k of ['KG_KONYV', 'KT_SZAMOLO', 'KC_KEK']) pick(k); const st = G.bizStage(P.shop.o, P.shop.got), bad = st.opts.find((k) => !st.ok.includes(k)), said = () => { const L = [], f0 = ctxStub.fillText; ctxStub.fillText = (t) => L.push(String(t)); try { G.drawBizScene(); } finally { ctxStub.fillText = f0; } return L.join('|'); };
    if (pick(bad) || !/PRÓBÁLD ÚJRA/.test(said()) || pick(bad) || !/VILLOG/.test(said())) return false; return ok && !small.size && pick(st.ok[0]);
  });
  test('KÖNYVESBOLT: a levett darab lapján az áll, amit beleírt (kétbetűs szó, számolás, mese); kilépve ugyanaz a vevő vár; pénztár közben kilépve nem vész el könyv; a megírt könyvnél is van pénztár', () => {
    const lines = () => { const L = [], f0 = ctxStub.fillText; ctxStub.fillText = (t) => L.push(String(t)); P.shop.t0 = G.time - 5; try { G.drawBizScene(); } finally { ctxStub.fillText = f0; } return L; }; G.enterHouse(uh);
    for (const [t, w, want] of [['ISKOLA', ['LÓ'], ['🐴', 'L', 'Ó']], ['ISKOLA', ['TORTA'], ['🎂', 'O', 'R']], ['ISKOLA', ['2 + 3 = 5'], ['2 + 3 = 5']], ['SZAMOLO', ['4 + 4 = 8', '7 − 4 = 3', '6 + 2 = 8'], ['4 + 4 = 8', '7 − 4 = 3']], ['MESE', ['CICA', 'VAR', 'KINCS', 'BULI'], ['VOLT EGY KISCICA.', 'KINCSET TALÁLT.']]]) for (const letters of [G.LEARN_LETTERS, 'XQ', 'AÁBCDEÉFGHIÍJKLMNOÓÖŐPRSTUÚÜŰVZ']) { G.applyLearn({ on: false, letters }); G.applyBiz({ konyves: 0, konyv: [1, [[t, 'PIROS', w]]] }); goIn('konyves'); pick('KB_' + t + '_PIROS'); const T = lines(); if (want.some((q) => !T.includes(q)) || (w[0] === 'LÓ' && T.filter((q) => /^[A-ZÁÓÍÉ]$/.test(q)).join('') !== 'LÓ')) { console.log('  ', t, T.join('|')); return false; } G.drawBizScene(); }
    G.applyLearn({}); const shelf = [['MESE', 'CITROM', []], ['ZENE', 'KEK', []], ['MESE', 'PIROS', []]]; G.applyBiz({ konyves: 2, konyv: [1, shelf] }); goIn('konyves'); P.money = 0; const was = JSON.stringify(P.shop.o); pick(G.konyvKey(P.shop.o.book)); pick('AD'); if (!P.shop.cash) return false; G.leaveBiz(); goIn('konyves'); if (JSON.stringify(P.shop.o) !== was || G.konyv.shelf.length !== 3 || P.money) return false;
    G.applyBiz({ konyves: 11, konyv: [1, shelf] }); goIn('konyves'); let cash = false; for (let i = 0; i < 60 && P.shop.doneT === -Infinity; i++) { skip(); if (P.shop.cash) cash = true; pick(G.bizNow(P.shop).ok[0]); } return cash && P.money === 80 && G.konyv.shelf.length === 3;
  });
  test('minden boltnak van nyitási ára (emelkedő); a boltok sorrendje rögzített (a rendelések a sorszámból jönnek); a fagyizó is mentődik', () => {
    if (G.BIZ_PRICE.length !== all.length || G.BIZ_PRICE.some((p, i) => i && p <= G.BIZ_PRICE[i - 1]) || all.join() !== 'cukraszda,allatorvos,pizzeria,burgeres,viragbolt,fagyizo,menhely,fodrasz,jatszohaz,rendelo,fabrika,konyves') return false;
    G.applyBiz({ fagyizo: 9, menhely: 4 }); G.saveEconomy(); G.applyBiz({}); G.loadEconomy(); return G.bizOwn.menhely === 4 && G.bizOwn.fagyizo === 9 && G.buildProgress().shops.fagyizo === 9;
  });
  test('friss hozzávaló: csak ha van nálad; egy darab fogy, több pénz jár érte; a felár több, mint a bolti eladás, de kevesebb, mint a bolti ár', () => {
    const go = () => { G.applyBiz({ cukraszda: 0 }); P.money = 0; G.enterHouse(uh); goIn('cukraszda'); return serve('FRISS'); };
    if (go() || P.money) return false; reset(); P.prodSack.tojas = 2; if (!go() || P.prodSack.tojas !== 1 || !(P.money >= 90)) return false;
    return G.BIZ.every((b) => b.fresh.every((f) => G.bizBonus(f) > G.SELL_PRICE[f] && G.bizBonus(f) < G.FOODS[f].price));
  });
  test('billentyű és koppintás: nyíl körbe lép a gombokon és a KI-n; a gombok a képen vannak, nem fedik egymást, sem az E-gombot, és elég nagyok', () => {
    const old = [window.innerWidth, window.innerHeight]; let ok = true; G.applyBiz(Object.fromEntries(ids.map((k) => [k, 0]))); G.enterHouse(uh);
    try { for (const touch of [true, false]) for (const [w, h] of [[568, 320], [667, 375], [844, 390], [1180, 820], [1920, 1080]]) { window.innerWidth = w; window.innerHeight = h; G.setTouchMode(touch); G.resize(); for (let n = 2; n <= 6; n++) { const V = G.bizView(w, h, n), B = [...V.btn, V.exit]; if (B.some((b, i) => b.x < 0 || b.y < 0 || b.x + b.w > w || b.y + b.h > h || b.w < 44 || b.h < 44 || (touch && b.x + b.w > w - 104 && b.y + b.h > h - 104) || B.some((c, j) => j > i && b.x < c.x + c.w && c.x < b.x + b.w && b.y < c.y + c.h && c.y < b.y + b.h)) || V.cy > V.ask.y || V.item.s < 90 || V.bubble.y < V.exit.y + V.exit.h) { ok = false; console.log('  ', w, h, n, touch, JSON.stringify(V)); } }
      for (const id of ids) { goIn(id); const L = G.bizOpts(P.shop), V = G.bizView(w, h, L.length), i = L.indexOf(G.bizStage(P.shop.o, []).ok[0]); G.handleTap(V.btn[i].x + 5, V.btn[i].y + 5); if (P.shop.got.length !== 1) ok = false; G.handleTap(w - 30, 70); if (!P.shop || P.shop.got.length !== 1 || G.mapOpen) ok = false; G.handleTap(V.exit.x + 5, V.exit.y + 5); if (P.shop || !P.inHouse) ok = false; } }
    } finally { G.setTouchMode(false); [window.innerWidth, window.innerHeight] = old; G.resize(); }
    goIn('cukraszda'); for (let i = 0; i < 3; i++) G.menuNavSide(1); if (P.shop.sel !== 3) return false; G.menuNav(1); if (P.shop.sel !== 0) return false; G.menuNavSide(-1); G.onUse(); return ok && P.shop === null && !!P.inHouse;
  });
  test('dupla koppintás: egy jó választás után a második nem lép tovább; kicsit később már igen; új vevőnél sem ragad át', () => {
    G.applyBiz({ cukraszda: 0 }); G.enterHouse(uh); G.enterBiz('cukraszda'); if (G.bizPick('TORTA')) return false; wait(10); if (!G.bizPick('TORTA') || G.bizPick('CSOKIS') || P.shop.got.length !== 1) return false; wait(10); return G.bizPick('CSOKIS') && P.shop.got.length === 2;
  });
  test('bevágásos telefon: a gombok az E-gombtól balra maradnak, a KI a bal oldali sávon kívül', () => {
    try { G.setTouchMode(true); for (const [w, h] of [[812, 375], [844, 390], [932, 430]]) for (let n = 1; n <= 6; n++) { const V = G.bizView(w, h, n, 159); if (V.btn.some((b) => b.x < 47 || b.x + b.w > w - 147 || b.w < 44) || V.exit.x < 47 || V.head.x + V.head.w > w - 47 - 150) return false; } return true; } finally { G.setTouchMode(false); }
  });
  test('árlista: az átírt ár él nyitáskor és fizetéskor, minden boltban; a többi alapár marad', () => {
    if (!G.setPrice('pizzeria', 'open', 50) || G.bizPrice('pizzeria') !== 50 || G.bizPrice('burgeres') !== 200) return false;
    P.money = 60; if (!G.openBiz('pizzeria').ok || P.money !== 10 || G.bizPrice('burgeres') !== 500) return false;
    G.setPrice('burgeres', 'open', 0); P.money = 0; if (!G.openBiz('burgeres').ok || P.money !== 0) return false;
    G.enterHouse(uh);
    for (const id of ids) { const own = id === 'fabrika' ? { fabrika: 0, polc: [1, [['FENYO', 'FZOLD']]] } : id === 'konyves' ? { konyves: 0, konyv: [1, [['MESE', 'CITROM']]] } : { [id]: 0 }; G.applyBiz(own); P.money = 0; goIn(id); const n = P.shop.o.scoops ? P.shop.o.scoops.length : 1; G.setPrice(id, 'pay', 200); if (!serve()) return false; const like = P.shop.like ? 10 : 0; if (P.money !== 200 * n + like) { console.log('  ', id, P.money); return false; } }
    G.applyBiz({ jatszohaz: 0 }); G.setPrice('jatszohaz', 'pay', 30); goIn('jatszohaz'); P.money = 0; for (let i = 0; i < 3; i++) pick('BEHOZOM'); const R = G.playState(), kids = R.kids.length; R.phase = 'szulok'; for (let i = 0; i < 800 && G.playState() === R; i++) wait(1);
    return kids === 3 && P.money === 90;
  });
  test('árlista: lépésköz, határok, 5 Ft-os kerekítés, rossz érték', () => {
    G.stepPrice('fagyizo', 'pay', 1); if (G.bizPay('fagyizo') !== 20) return false; for (let i = 0; i < 5; i++) G.stepPrice('fagyizo', 'pay', -1); if (G.bizPay('fagyizo') !== 10) return false;
    G.setPrice('fodrasz', 'open', 233); if (G.bizPrice('fodrasz') !== 235) return false; G.stepPrice('fodrasz', 'open', 1); if (G.bizPrice('fodrasz') !== 300) return false; G.setPrice('fodrasz', 'open', 1e12); G.setPrice('fodrasz', 'pay', -4);
    return G.bizPrice('fodrasz') === 50000 && G.bizPay('fodrasz') === 10 && !G.setPrice('fodrasz', 'pay', NaN) && !G.setPrice('nincs', 'pay', 20) && !G.setPrice('fodrasz', '__proto__', 20);
  });
  test('árlista: mentés és fiók oda-vissza; a régi mentés alapárral jön; a sérült érték kiesik; kijelentkezéskor az alapár él', () => {
    const fx = JSON.parse(require('fs').readFileSync(require('path').join(__dirname, 'fixtures', 'saves-0.64.json'), 'utf8')); lsStore['cica.shops'] = fx['cica.shops']; G.loadEconomy();
    if (G.bizOwn.cukraszda !== 7 || G.bizPrice('pizzeria') !== 300 || G.bizPay('pizzeria') !== 40 || G.bizPay('cukraszda') !== 75) return false;
    const pr = JSON.parse(JSON.stringify(G.buildProgress())); G.applyProgress({}); if (G.packPrices() || 'arak' in G.packBiz()) return false; G.applyProgress(pr); if (G.bizPay('cukraszda') !== 75 || G.bizPrice('pizzeria') !== 300) return false;
    for (const bad of [5, 'x', [], { pizzeria: 5 }, { pizzeria: ['a', null] }, { valami: [1, 2] }, JSON.parse('{"__proto__":{"pizzeria":[1,2]}}')]) { G.applyBiz({ arak: bad }); if (G.packPrices()) return false; }
    G.applyBiz({ arak: { pizzeria: [-5, 1e9] } }); if (G.bizPrice('pizzeria') !== 0 || G.bizPay('pizzeria') !== 5000) return false; G.resetPrices(); return !G.packPrices();
  });
  test('árlista lap: Shift+P nyitja a BOLTSOR lapján, térképnél és sima P-re nem; nyitva a játék áll; a gombok, a beírás és a visszaállítás működik; Esc zár', () => {
    const mk = (tag) => ({ tag, style: {}, textContent: '', kids: [], appendChild(c) { this.kids.push(c); }, blur() {} }), flat = (e) => [e, ...e.kids.flatMap(flat)], doc = global.document, ui = { ...G.cheatUi }, key = (k) => { listeners.keydown({ key: k, shiftKey: k === 'P', preventDefault() {} }); listeners.keyup({ key: k }); };
    global.document = { ...doc, createElement: mk, body: mk('body') };
    try {
      G.initCheatUi(); G.openMap(); key('P'); if (G.cheatOpen()) return false; G.closeMap();
      G.applyBiz({ cukraszda: 2 }); at('pizzeria'); key('p'); if (G.cheatOpen()) return false; key('P'); if (!G.cheatOpen()) return false;
      const x = P.ix; key('e'); listeners.keydown({ key: 'ArrowRight', preventDefault() {} }); wait(5); listeners.keyup({ key: 'ArrowRight' }); if (P.list || P.ix !== x) return false;
      const E = () => flat(G.cheatUi.body), by = (l) => E().find((e) => e.ariaLabel === l), pay = by('PIZZÉRIA: 1 VEVŐ FIZET'); if (E().filter((e) => e.tag === 'input').length !== 2 * G.BIZ_ALL.length || by('CUKRÁSZDA: KINYITNI') || pay.value !== '40') return false;
      by('PIZZÉRIA: 1 VEVŐ FIZET, több').onclick(); if (pay.value !== '50' || G.bizPay('pizzeria') !== 50) return false; pay.value = '1 20'; pay.onchange(); if (G.bizPay('pizzeria') !== 120) return false; pay.value = 'abc'; pay.onchange(); if (pay.value !== '120') return false;
      const r = E().find((e) => /ALAPÁRAK/.test(e.textContent)); r.onclick(); if (G.bizPay('pizzeria') !== 120) return false; r.onclick(); if (G.bizPay('pizzeria') !== 40 || pay.value !== '40') return false;
      const type = (v) => { pay.value = v; global.document.activeElement = { blur() { global.document.activeElement = null; pay.onchange(); } }; };   // félbehagyott beírás: a fókusz még a mezőben van
      r.onclick(); by('BURGERES: 1 VEVŐ FIZET, több').onclick(); if (/BIZTOS/.test(r.textContent)) return false; r.onclick(); if (G.bizPay('burgeres') !== 50) return false;   // árváltozás után újra két koppintás kell
      type('120'); by('PIZZÉRIA: 1 VEVŐ FIZET, több').onclick(); if (G.bizPay('pizzeria') !== 130) return false;
      type('150'); listeners.keydown({ key: 'p', target: { tagName: 'INPUT' }, preventDefault() {} }); if (!G.cheatOpen()) return false; key('Escape'); if (G.cheatOpen() || !P.inHouse || G.bizPay('pizzeria') !== 150 || !/150/.test(lsStore['cica.shops'])) return false;
      G.openCheat(); type('170'); G.applyProgress({ shops: { cukraszda: 2, arak: { pizzeria: [null, 90] } } }); if (G.cheatOpen() || G.bizPay('pizzeria') !== 90 || /170/.test(lsStore['cica.shops'])) return false;   // betöltéskor a betöltött ár nyer
      if (!P.inHouse) at('pizzeria'); G.enterBiz('cukraszda'); key('P'); if (G.cheatOpen()) return false; G.leaveBiz();
      G.openCheat(); G.applyProgress({ money: 5 }); return !G.cheatOpen();
    } finally { global.document = doc; Object.assign(G.cheatUi, ui); }
  });
  test('árlista: a BOLTSOR felirat 3 mp-es nyomva tartása nyitja; rövid, elcsúszó, melléfogott vagy kétujjas nyomás nem; a súgó nem említi', () => {
    const mk = () => ({ style: {}, textContent: '', kids: [], appendChild(c) { this.kids.push(c); } }), doc = global.document, ui = { ...G.cheatUi }, L = {}, old = [window.innerWidth, window.innerHeight]; global.document = { ...doc, createElement: mk, body: mk() };
    G.cheatBind({ addEventListener: (k, f) => { L[k] = f; } }, (e) => ({ x: e.x, y: e.y })); const ev = (k, id, x, y, o = {}) => L[k]({ pointerId: id, pointerType: 'touch', button: 0, x, y, ...o });
    try {
      G.initCheatUi();
      for (const [w, h] of [[568, 320], [667, 375], [1280, 720]]) {
        window.innerWidth = w; window.innerHeight = h; G.resize(); if (P.inHouse) G.leaveHouse(); G.enterHouse(uh); const S = G.cheatSpot(), x = S.x + S.w / 2, y = S.y + S.h / 2; if (x < 0 || y < 0 || S.h < 44) return false;
        ev('pointerdown', 1, x, y); wait(40); ev('pointerup', 1, x, y); wait(40); if (G.cheatOpen()) return false;
        ev('pointerdown', 1, x, y); ev('pointermove', 1, x + 30, y); wait(70); if (G.cheatOpen()) return false; ev('pointerup', 1, x, y);
        ev('pointerdown', 1, x, y + 120); wait(70); ev('pointerup', 1, x, y); if (G.cheatOpen()) return false;
        ev('pointerdown', 1, x, y); ev('pointerdown', 2, x, y); wait(70); ev('pointerup', 1, x, y); ev('pointerup', 2, x, y); if (G.cheatOpen()) return false;
        ev('pointerdown', 1, x, y, { pointerType: 'mouse', button: 2 }); wait(70); if (G.cheatOpen()) return false;
        for (const stop of [() => ev('pointercancel', 1, x, y), () => ev('pointerleave', 1, x, y), () => listeners.blur(), () => ev('pointermove', 1, x, y, { pointerType: 'mouse', buttons: 0 })]) { ev('pointerdown', 1, x, y); wait(20); stop(); wait(70); if (G.cheatOpen()) return false; }
        ev('pointerdown', 1, x, y, { pointerType: 'mouse', ctrlKey: true }); wait(70); if (G.cheatOpen()) return false;
        ev('pointerdown', 1, x, y); ev('pointermove', 1, x + 5, y); wait(50); if (G.cheatOpen()) return false; wait(20); if (!G.cheatOpen()) return false; ev('pointerup', 1, x, y); G.closeCheat(); wait(70); if (G.cheatOpen()) return false;
      }
      if (/ÁRLIST|ÁRAK/.test(JSON.stringify([G.helpControls('uzlet'), G.helpRows('uzlet')]))) return false;
      G.applyBiz({ cukraszda: 0 }); const S = G.cheatSpot(); G.enterBiz('cukraszda'); ev('pointerdown', 1, S.x + S.w / 2, S.y + S.h / 2); wait(70); return !G.cheatOpen();
    } finally { global.document = doc; Object.assign(G.cheatUi, ui); window.innerWidth = old[0]; window.innerHeight = old[1]; G.resize(); }
  });
  test('szülői menü: a kis térkép 3 mp-es nyomása nyitja (kint), házban nem; a rövid koppintás a térképet nyitja; nyitás után nincs séta', () => {
    const mk = () => ({ style: {}, textContent: '', kids: [], appendChild(c) { this.kids.push(c); } }), doc = global.document, ui = { ...G.cheatUi }, L = {}; global.document = { ...doc, createElement: mk, body: mk() }; const xy = [P.x, P.y];
    G.cheatBind({ addEventListener: (k, f) => { L[k] = f; } }, (e) => ({ x: e.x, y: e.y })); const ev = (k, x, y) => L[k]({ pointerId: 1, pointerType: 'touch', button: 0, x, y });
    try {
      G.initCheatUi(); const sp = World.spawnPoint(); P.x = sp.x; P.y = sp.y; const S = G.cheatSpot(), x = S.x + S.w / 2, y = S.y + S.h / 2;
      ev('pointerdown', x, y); wait(4); ev('pointerup', x, y); G.handleTap(x, y); if (!G.mapOpen || G.cheatOpen()) return false; ev('pointerdown', x, y); wait(70); if (G.cheatOpen()) return false; G.closeMap(); ev('pointerup', x, y);
      ev('pointerdown', x, y); wait(65); if (!G.cheatOpen() || G.mapOpen || G.nav.goal) return false; const t = G.time; ev('pointerup', x, y); wait(2); G.closeCheat();
      ev('pointerdown', G.W / 2, G.H / 2); wait(70); if (G.cheatOpen()) return false; ev('pointerup', 0, 0);
      const home = World.townsOnIsland().flatMap((q) => World.housesIn(q.x, q.y, q.r)).find((h) => h.type === 'iroda'); G.enterHouse(home); return G.cheatSpot() === null;
    } finally { global.document = doc; Object.assign(G.cheatUi, ui); [P.x, P.y] = xy; }
  });
  test('szülői menü: pénz, csillag, szívek, nyitás és bezárás – határok és rossz érték', () => {
    if (!G.setMoney(1234) || P.money !== 1234 || JSON.parse(lsStore['cica.wallet']) !== 1234) return false; G.setMoney(-5); if (P.money !== 0) return false; G.setMoney(1e15); if (P.money !== 1e9 || G.setMoney(NaN)) return false;
    const st = G.school.stars; G.setStars(7.4); if (G.school.stars !== 7) return false; G.setStars(-1); if (G.school.stars !== 0) return false; G.setStars(st);
    if (G.setHearts('pizzeria', 5) || !G.setBizOpen('pizzeria', true) || G.bizOwn.pizzeria !== 0 || !G.setHearts('pizzeria', 15) || G.bizLevel(G.bizOwn.pizzeria) !== 2) return false; G.setBizOpen('pizzeria', true); if (G.bizOwn.pizzeria !== 15) return false;
    G.setBizOpen('pizzeria', false); return !('pizzeria' in G.bizOwn) && !G.setBizOpen('nincs', true);
  });
  test('szülői menü: napszak és évszak – futó és megállított időnél is pontos, átmenet nélkül, a másikat nem változtatja', () => {
    const s0 = G.cheatSnap(); try {
      for (const frozen of [false, true]) { if (G.timeFrozen !== frozen) G.toggleTimeFreeze(); for (let i = 0; i < 40; i++) { const sn = (i * 7) % 4, h = [8, 12, 19.5, 23, 0.5][i % 5]; G.setCycle(sn, null); const h0 = World.dayInfo(G.cycleClock()).hour; if (i && Math.abs(h0 - [8, 12, 19.5, 23, 0.5][(i - 1) % 5]) > 0.1) return false; G.setCycle(null, h); const t = G.cycleClock(), q = World.seasonInfo(t); if (q.id !== sn || q.blend !== 0 || Math.abs(World.dayInfo(t).hour - h) > 0.1) return false; } }
      return true;
    } finally { G.cheatUndo(s0); }
  });
  test('szülői menü: tanya – minden növény érett, minden állat kész, a zsákok tele; a mentés után is', () => {
    const s0 = G.cheatSnap(); try {
      G.sow('123', 0, 'repa'); G.sow('123', 5, 'uborka'); if (G.ripenFarms() < 2 || G.readyAnimals() < 7) return false; G.applyProgress(JSON.parse(JSON.stringify(G.buildProgress()))); const now = G.worldClock();
      if (![0, 5].every((i) => G.plotPhase(G.farm['123'].plots[i], now) === 'erett') || G.farm['123'].plots[1] || !G.farm['123'].animals.every((a) => G.animalState(a, now) === 'kesz')) return false;
      put(P.prodSack, { tej: 3 }); G.fillFeed(); G.fillProd(); return P.feedSack === 8 && P.prodSack.tej >= 3 && Object.values(P.prodSack).reduce((a, b) => a + b, 0) === 12;
    } finally { G.cheatUndo(s0); }
  });
  test('szülői menü: minden lap felépül, a gombok hatnak, a VISSZAVONÁS mindent visszaállít (a hóembert is); betöltéskor a félbehagyott beírás nem ír a betöltött állásba', () => {
    const mk = (tag) => ({ tag, style: {}, textContent: '', kids: [], appendChild(c) { this.kids.push(c); }, blur() {} }), doc = global.document, ui = { ...G.cheatUi }, s0 = G.cheatSnap(); global.document = { ...doc, createElement: mk, body: mk('body') };
    const flat = (e) => { const own = e === G.cheatUi.body ? e.kids.slice(e.kids.map((k) => /sticky/.test(k.style.cssText || '')).lastIndexOf(true)) : e.kids; return [e, ...own.flatMap(flat)]; }, E = () => flat(G.cheatUi.body), hit = (re) => { const b = E().find((e) => e.onclick && re.test(e.ariaLabel || e.textContent)); if (!b) throw new Error('nincs gomb: ' + re); b.onclick(); };
    try {
      G.initCheatUi(); G.applyBiz({ cukraszda: 3 }); P.money = 500; G.setCycle(3, 12); G.snowmen.push({ x: 1e5, y: 1e5, s: 1, year: Math.floor(G.cycleClock() / 1920) }); const n = G.snowmen.length, before = JSON.stringify(G.cheatSnap()); G.openCheat(); if (!G.cheatOpen()) return false;
      const dim = () => /opacity:0\.4/.test(E().find((e) => /VISSZAVONÁS/.test(e.textContent)).style.cssText); if (!dim()) return false; hit(/PÉNZ$/); hit(/\+1000 Ft/); if (P.money !== 1500) return false;
      hit(/BOLTSOR/); hit(/PIZZÉRIA: KINYITOM/); hit(/CUKRÁSZDA: SZÍVEK, több/); if (G.bizOwn.pizzeria !== 0 || G.bizOwn.cukraszda !== 4) return false; hit(/CUKRÁSZDA: BEZÁROM/); if ('cukraszda' in G.bizOwn) return false;
      hit(/IDŐ/); hit(/NYÁR/); hit(/ÉJSZAKA/); hit(/ÁLL/); if (World.seasonInfo(G.cycleClock()).id !== 1 || !G.timeFrozen) return false; G.snowmen.length = 0;
      hit(/TANYA/); hit(/TAKARMÁNNYAL/); hit(/ISKOLA/); hit(/CSILLAG, több/); if (P.feedSack !== 8 || G.school.stars !== s0.stars + 1) return false;
      hit(/VISSZAVONÁS/); if (JSON.stringify(G.cheatSnap()) !== before || G.snowmen.length !== n || !G.cheatOpen() || !dim()) return false;
      hit(/PÉNZ$/); const inp = E().find((e) => e.tag === 'input'); inp.value = '99'; global.document.activeElement = { blur() { global.document.activeElement = null; inp.onchange(); } }; G.applyProgress({ money: 321 }); if (G.cheatOpen() || P.money !== 321) return false;
      const typed = (v) => { hit(/PÉNZ$/); const q = E().find((e) => e.tag === 'input'); q.value = v; global.document.activeElement = { blur() { global.document.activeElement = null; q.onchange(); } }; };
      G.openCheat(); typed('9000'); hit(/VISSZAVONÁS/); G.closeCheat(); if (P.money !== 321) return false;   // félbehagyott beírás, majd rögtön visszavonás
      G.applyBiz({}); G.setBizOpen('fabrika', true); G.setBizOpen('jatszohaz', true); G.setBizOpen('cukraszda', true); G.enterHouse(uh); goIn('jatszohaz'); pick('BEHOZOM'); G.leaveBiz(); const room = G.playState();
      G.openCheat(); hit(/PÉNZ$/); hit(/\+500 Ft/); hit(/VISSZAVONÁS/); if (G.playState() !== room || !room.kids.length || !dim()) return false;   // a futó délután megmarad
      hit(/BOLTSOR/); hit(/CUKRÁSZDA: SZÍVEK, több/); if (dim()) return false; hit(/VISSZAVONÁS/); if (G.bizOwn.cukraszda !== 0 || !dim()) return false;   // nem BIZ-sorrendben nyitott boltokkal is
      G.sow('123', 0, 'repa'); P.feedSack = 1; G.feedAnimal('123', 0); G.closeCheat(); G.openCheat(); const f0 = JSON.stringify(G.cheatSnap().farm); hit(/TANYA/); hit(/NÖVÉNY/); hit(/ÁLLAT AD/); hit(/TERMÉNNYEL/); if (JSON.stringify(G.cheatSnap().farm) === f0) return false; hit(/VISSZAVONÁS/); if (JSON.stringify(G.cheatSnap().farm) !== f0 || !dim()) return false;
      return !/SZÜLŐI/.test(JSON.stringify([G.HELP_PLACES, G.helpControls('utca')]));
    } finally { G.closeCheat(); global.document = doc; Object.assign(G.cheatUi, ui); G.cheatUndo(s0); }
  });
  const work = (wrong = 0) => {                            // egy vevő végig; wrong: ennyi rossz gomb minden feladat-lépésnél az első alkalommal
    const s = P.shop, seen = { task: s.o.task || '', cash: '', steps: 0 }; for (let i = 0; i < 60 && s.doneT === -Infinity; i++) { skip(); const st = G.bizNow(s); if (s.cash) seen.cash = s.cash.kind; const L = G.bizOpts(s), no = L.find((k) => !st.ok.includes(k) && k !== 'FRISS'); if ((s.cash || s.o.task) && no) for (let j = 0; j < wrong; j++) { if (pick(no)) throw new Error('rossz gomb jó lett: ' + no); } if (!st.ok.some((k) => L.includes(k)) || L.length > 6 || new Set(L).size !== L.length) throw new Error('nincs jó gomb: ' + JSON.stringify(st)); if (!pick(st.ok[st.ok.length - 1])) throw new Error('jó gomb rossz lett'); seen.steps++; } if (!(s.doneT > -Infinity)) throw new Error('nem ért véget'); return seen; };
  test('tanulás: három vevőből egy sima, egy feladatos, egy pénztáras; minden fajta előjön minden szinten; a pénz és a szív pontos', () => {
    for (const id of ids.filter((k) => !['fabrika', 'fodrasz', 'rendelo', 'konyves'].includes(k))) for (const lv of [0, 1, 2]) { const T = new Set(), C = new Set(); G.applyBiz({ [id]: 0 }); G.enterHouse(uh);
      for (let n = 0; n < 27; n++) { G.applyLearn({ sk: Object.fromEntries(['penztar', 'burgeres', 'cukraszda'].map((k) => [k, [lv, 0, 0]])) }); G.bizOwn[id] = n; goIn(id); P.money = 1000; const q = work(); if (P.money !== 1000 + P.shop.pay || G.bizOwn[id] !== n + 1 || (q.task && q.cash)) return false; if (q.task) T.add(q.task); if (q.cash) C.add(q.cash); if ((n % 3 === 0 && (q.task || q.cash)) || (n % 3 === 1 && !!q.task !== !!G.LEARN_TASKS[id]) || (n % 3 === 2 && !q.cash)) return false; }
      G.leaveHouse(); if ((G.LEARN_TASKS[id] || []).some((t) => !T.has(t)) || (lv === 0 && [...C].join() !== 'szamol') || (lv === 1 && [...C].join() !== 'elker')) { console.log('  ', id, lv, [...T], [...C]); return false; } if (lv === 2 && id === 'pizzeria' && !C.has('vissza')) return false; }
    return true;
  });
  test('tanulás: pénztár a fodrászatban, a rendelőben, a FABRIKÁBAN és a KÖNYVESBOLTBAN is; a játszóházban nincs', () => {
    G.enterHouse(uh); for (const id of ['fodrasz', 'rendelo', 'fabrika', 'konyves']) { G.applyLearn({}); G.applyBiz({ [id]: 2, ...(id === 'fabrika' ? { polc: [1, [['LUFI', 'FPIROS'], ['FENYO', 'FZOLD']]] } : id === 'konyves' ? { konyv: [1, [['MESE', 'CITROM'], ['ZENE', 'KEK']]] } : {}) }); goIn(id); P.money = 0; let cash = false; for (let i = 0; i < 80 && P.shop.doneT === -Infinity; i++) { skip(); if (P.shop.cash) cash = true; const w = G.hairWork(P.shop); if (w) { P.shop.work.hit.fill(true); P.shop.work.okT = -9; wait(2); skip(); if (G.hairWork(P.shop)) pick('KESZ'); continue; } pick(G.bizNow(P.shop).ok[0]); } if (!cash || P.money !== P.shop.pay || !P.money) { console.log('  ', id, cash, P.money); return false; } }
    return true;
  });
  test('tanulás: első hiba után nincs segítség, a második után villog a jó; hibátlan sorozat nehezít, hiba könnyít; pénz nem vész el', () => {
    G.enterHouse(uh); G.applyLearn({}); G.applyBiz({ burgeres: 1 }); goIn('burgeres'); const said = () => { const L = [], ft = ctxStub.fillText; P.shop.t0 = G.time - 5; ctxStub.fillText = (t) => L.push(String(t)); try { G.drawInterior(); } finally { ctxStub.fillText = ft; } return L.join('|'); };
    if (P.shop.o.task !== 'mem' || !pick('JEGYZEM')) return false; const bad = 'TETO', m = P.money; if (pick(bad) || !/PRÓBÁLD ÚJRA/.test(said()) || pick(bad) || !/VILLOG/.test(said()) || P.money !== m) return false; work(); if (G.learn.sk.burgeres.join() !== '0,0,1') return false;
    for (const [n, want] of [[4, '0,1,0'], [7, '0,2,0'], [10, '1,0,0'], [13, '1,1,0']]) { G.bizOwn.burgeres = n; goIn('burgeres'); work(); if (G.learn.sk.burgeres.join() !== want) return false; }
    for (const [n, want] of [[16, '1,0,1'], [19, '0,0,0']]) { G.bizOwn.burgeres = n; goIn('burgeres'); work(2); if (G.learn.sk.burgeres.join() !== want) return false; } return true;
  });
  test('tanulás: a nevek csak tanult betűkből állnak; a válaszok jók és különbözők; kevés betűnél számolós torta jön; a számkör él', () => {
    for (const letters of [G.LEARN_LETTERS, 'AMIR', 'XQ', 'AÁBCDEÉFGHIÍJKLMNOÓÖŐPRSTUÚÜŰVZ']) for (const max of [10, 20, 100]) for (const lv of [0, 1, 2]) { G.applyLearn({ letters, max, sk: { cukraszda: [lv, 0, 0], burgeres: [lv, 0, 0] } });
      for (let n = 1; n < 120; n += 3) { const o = G.learnOrder(G.bizOrder('cukraszda', n)); if (o.name && (!G.learnKnows(o.name) || (o.keys || []).some((k) => !G.learn.letters.includes(k.slice(1))))) return false; if (o.task === 'gyertya' && (o.all > max || o.has < 1 || new Set(o.nums).size !== 3 || !o.nums.includes('N' + (o.all - o.has)))) return false; if (o.alts && (new Set(o.alts).size !== 3 || o.alts[o.right] !== o.name)) return false; if (letters === 'XQ' && o.task !== 'gyertya') return false;
        const b = G.learnOrder(G.bizOrder('burgeres', n)); if (b.alts && (new Set(b.alts.map((q) => q.join())).size !== b.alts.length || b.alts.length < 2 || b.alts[b.right].join() !== b.stack.join())) return false; if (b.no && b.no.some((k) => k in b.want)) return false; } }
    for (let pay = 0; pay <= 130; pay += 5) for (const lv of [0, 1, 2]) for (let n = 0; n < 12; n++) { G.applyLearn({ sk: { penztar: [lv, 0, 0] } }); const c = G.cashNew(pay, n); if (!c !== (pay < 10 || pay > 100)) return false; if (c && c.coins && (c.coins.reduce((a, b) => a + b, 0) !== pay || new Set(c.nums).size !== 3 || !c.nums.includes('N' + pay))) return false; if (c && c.kind === 'vissza' && !(c.sum > 0 && c.sum + pay === c.given)) return false; } return G.cashNew(42, 1) === null;
  });
  test('tanulás: mentés és fiók oda-vissza, a sérült érték alapérték; a szülői lap átírja, a visszavonás visszaállítja; az iskola is ezekből a betűkből kérdez', () => {
    G.applyLearn({ letters: 'ALMBK', max: 100, on: false, sk: { penztar: [2, 1, 0] } }); G.saveEconomy(); const pr = JSON.parse(JSON.stringify(G.buildProgress())), want = JSON.stringify(G.packLearn()); G.applyLearn(null); G.loadEconomy(); if (JSON.stringify(G.packLearn()) !== want) { console.log('  mentés', want, JSON.stringify(G.packLearn())); return false; } G.applyProgress({}); if (G.learn.letters !== G.LEARN_LETTERS || !G.learn.on || G.learn.max !== 20) return false; G.applyProgress(pr); if (JSON.stringify(G.packLearn()) !== want || G.learn.letters !== 'ABKLM') return false;
    for (const bad of [5, [], { letters: 5, max: 21, sk: { penztar: [3, 0, 0], valami: [1, 0, 0], burgeres: 'x' }, on: 'x' }, JSON.parse('{"sk":{"__proto__":{"penztar":[1,0,0]}}}')]) { G.applyLearn(bad); if (JSON.stringify(G.packLearn()) !== JSON.stringify({ on: true, letters: G.LEARN_LETTERS, max: 20, sk: {} })) { console.log('  rossz betöltés', JSON.stringify(G.packLearn())); return false; } }
    lsStore['cica.learn'] = JSON.parse(require('fs').readFileSync(require('path').join(__dirname, 'fixtures', 'saves-0.66.json'), 'utf8'))['cica.learn']; G.loadEconomy(); if (!G.learn.letters.includes('L') || G.learn.max !== 100 || G.learn.sk.penztar.join() !== '1,2,0') return false; G.applyLearn(null);
    const s0 = G.cheatSnap(); G.setLearn({ letters: 'ALM', max: 10 }); if (G.schoolWords(1).join() !== 'mama,alma'.split(',').filter(G.learnKnows).join()) { console.log('  szavak', G.schoolWords(1).join()); return false; } const st = G.school.stars; G.school.stars = 20; let ok = true; for (let i = 0; i < 90; i++) { const q = G.newQuiz(); if (q.word && !['mama', 'alma'].includes(q.word)) ok = false; if (q.type === 'betu' && !q.choices.every((c) => 'ALM'.includes(c.key))) ok = false; if (q.type === 'szam' && +q.choices[q.ans].key > 10) ok = false; if (new Set(q.choices.map((c) => c.key)).size !== 3) ok = false; }
    for (const max of [20, 100]) { G.setLearn({ max, letters: '' }); let top = 0; for (let i = 0; i < 300; i++) { const q = G.newQuiz(), r = q.op === '+' ? q.a + q.b : q.a - q.b; if (q.type !== 'szam' || +q.choices[q.ans].key !== r || r > max || r < 0 || q.b < 1 || new Set(q.choices.map((c) => c.key)).size !== 3) { console.log('  ', JSON.stringify(q)); ok = false; } top = Math.max(top, r, q.a); } if (top <= 10) ok = false; } G.school.stars = st; P.quiz = null; G.cheatUndo(s0); return ok && G.learn.letters === G.LEARN_LETTERS;
  });
  test('tanulás: FRISS áru a pénztárnál: egyszer fizet, a felárral; kilépve nem vész el semmi; 10-es számkörnél nincs pénztár', () => {
    G.enterHouse(uh); for (const quit of [true, false]) { G.applyLearn({}); G.applyBiz({ pizzeria: 2 }); Object.assign(P.bag, { paradicsom: 2 }); goIn('pizzeria'); P.money = 0; for (let i = 0; i < 30 && !P.shop.cash; i++) { skip(); const st = G.bizNow(P.shop); pick(st.end && G.bizOpts(P.shop).includes('FRISS') ? 'FRISS' : st.ok[0]); }
      const c = P.shop.cash; if (!c || !c.food || c.pay <= G.bizPay('pizzeria') || P.money !== 0) { console.log('  ', JSON.stringify(c), P.money); return false; } const n = P.bag[c.food] || 0; if (quit) { G.leaveBiz(); if (P.money || G.bizOwn.pizzeria !== 2 || (P.bag[c.food] || 0) !== n) return false; continue; } work(); if (P.money !== c.pay || P.shop.pay !== c.pay || (P.bag[c.food] || 0) !== n - 1) return false; pick('AD'); if (P.money !== c.pay) return false; }
    G.applyLearn({ max: 10 }); return G.cashNew(40, 2) === null;
  });
  test('tanulás: az iskolai almák és érmék 10 fölött is a képlet fölött, a panelen belül maradnak, és annyi van, amennyi kell', () => {
    const arc = ctxStub.arc, ell = ctxStub.ellipse, ft = ctxStub.fillText, mv = ctxStub.moveTo; let ok = true, lines = 0; const sch = World.townsOnIsland().flatMap((t) => World.housesIn(t.x, t.y, t.r + 300)).find((h) => h.type === 'iskola'); if (P.inHouse) G.leaveHouse(); G.enterHouse(sch); const T0 = G.schoolLayout(P.inHouse.rw, P.inHouse.rh).desks[0]; P.inHouse.occupied = []; P.ix = T0.x; P.iy = T0.y + T0.h / 2 + 12; G.onUse(); if (G.menuKind() !== 'iskola') return false;
    try { for (const [a, op, b, num] of [[19, '−', 7, 19], [20, '−', 10, 2], [15, '+', 5, 20], [12, '−', 9, 12], [11, '+', 9, 20], [90, '−', 40, 9], [100, '−', 90, 10], [10, '+', 90, 10], [50, '+', 50, 10], [7, '+', 3, 10], [10, '−', 4, 10]]) { P.quiz = { type: 'szam', a, b, op, sel: 0, ans: 0, wrong: [false, false, false], choices: ['1', '2', '3'].map((t) => ({ key: t, text: t })) }; const D = []; let y0 = null; lines = 0; ctxStub.moveTo = () => { if (y0 === null) lines++; }; const add = (x, y, r) => D.push([x, y, r]); ctxStub.arc = add; ctxStub.ellipse = add; ctxStub.fillText = (t, x, y) => { if (/ = \?$/.test(t)) y0 = y; }; G.drawSchoolPanel(); const M = G.menuLayout(G.W, G.H), body = D.filter((q) => q[2] > 3); if (y0 === null || body.length !== num * (Math.max(a, b) > 10 && a % 10 === 0 && b % 10 === 0 ? 2 : 1) || lines !== (op === '+' ? 0 : 2 * (a % 10 === 0 && b % 10 === 0 && a > 10 ? b / 10 : b)) || body.some(([x, y, r]) => !(y + r <= y0 - 10) || x - r < M.x || x + r > M.x + M.w)) { console.log('  ', a, op, b, body.length, y0, JSON.stringify(body.filter(([x, y, r]) => !(y + r <= y0 - 10) || x - r < M.x || x + r > M.x + M.w).slice(0, 4))); ok = false; } } }
    finally { ctxStub.arc = arc; ctxStub.ellipse = ell; ctxStub.fillText = ft; ctxStub.moveTo = mv; G.standUp(); G.leaveHouse(); }
    return ok;
  });
  test('tanulás: a feladatok rajza minden szinten és kijelzőn elfér, olvasható (≥ 11 px), véges számokkal; a súgó minden gombhoz ír', () => {
    const old = [window.innerWidth, window.innerHeight], small = new Set(), mt = ctxStub.measureText, ft = ctxStub.fillText, px = () => +(/(\d+(?:\.\d+)?)px/.exec(ctxStub.font) || [0, 0])[1]; let ok = true; G.enterHouse(uh);
    try { ctxStub.measureText = (t) => ({ width: String(t).length * px() * 0.62 }); ctxStub.fillText = (t, x, y) => { if (!Number.isFinite(x) || !Number.isFinite(y)) ok = false; if (/[A-ZÁÉÍÓÖŐÚÜŰ]{3}/.test(t) && t !== 'PARADICSOM' && px() < 11) small.add(`${t} ${px()}`); };
      for (const [w, h] of [[568, 320], [844, 390], [1280, 720]]) { window.innerWidth = w; window.innerHeight = h; G.setTouchMode(w < 900); G.resize();
        for (const id of ['burgeres', 'cukraszda', 'pizzeria']) for (const lv of [0, 1, 2]) for (let n = 1; n < 12; n++) { if (n % 3 === 0) continue; G.applyLearn({ sk: { penztar: [lv, 0, 0], burgeres: [lv, 0, 0], cukraszda: [lv, 0, 0] } }); G.applyBiz({ [id]: n }); goIn(id); for (let i = 0; i < 60 && P.shop.doneT === -Infinity; i++) { skip(); P.shop.t0 = G.time - 5; G.drawBizScene(); G.bizOpts(P.shop).forEach((k, j) => { P.shop.sel = j; const q = G.helpNow(); if (!q || !q.text || /undefined/.test(q.text)) ok = false; }); const V = G.bizView(G.W, G.H, G.bizOpts(P.shop).length); if (V.btn.some((b) => b.w < 44)) ok = false; pick(G.bizNow(P.shop).ok[0]); } G.drawBizScene(); } }
    } finally { ctxStub.measureText = mt; ctxStub.fillText = ft; G.setTouchMode(false); window.innerWidth = old[0]; window.innerHeight = old[1]; G.resize(); }
    if (small.size) console.log('   kicsi:', [...small].slice(0, 12).join(' | ')); return ok && !small.size;
  });
  test('fiókbetöltés nyitott boltban: a pult bezárul, a betöltött állás él, a játék megy tovább', () => { G.applyBiz({ cukraszda: 3 }); G.enterHouse(uh); goIn('cukraszda'); G.applyProgress({ money: 777, shops: { burgeres: 4 } }); wait(3); return !P.shop && !!P.inHouse && P.money === 777 && G.bizOwn.burgeres === 4 && !('cukraszda' in G.bizOwn); });
  test('a BOLTSOR-ok nem állnak sínen, buszsávon, megállóban, körforgalmon', () => World.townsOnIsland().every((t) => { const h = World.housesIn(t.x, t.y, t.r + 300).find((q) => q.type === 'uzlet' && q.town.rx === t.rx && q.town.ry === t.ry); for (let x = -1; x <= 1; x += 0.25) for (let y = -1; y <= 1; y += 0.25) if (World.onTracks(h.x + x * h.w / 2, h.y + y * h.h / 2, 6)) return false; return !World.onTracks(h.door.x, h.door.y, 0) && World.transit().lines.every((l) => l.stops.every((q) => Math.hypot(q.x - h.x, q.y - h.y) > 120)) && World.roundsIn(h.x, h.y, 150).length === 0; }));
  test('mentés: a cica.shops és a fiók körútja azonos; a sérült érték kiesik; kijelentkezéskor törlődik', () => {
    G.applyBiz({ cukraszda: 7, pizzeria: 0 }); const pr = JSON.parse(JSON.stringify(G.buildProgress())); G.saveEconomy(); G.applyBiz({}); G.loadEconomy(); if (G.bizOwn.cukraszda !== 7 || G.bizOwn.pizzeria !== 0) return false; G.applyProgress({}); if (Object.keys(G.bizOwn).length) return false; G.applyProgress(pr); if (G.bizOwn.cukraszda !== 7) return false;
    return JSON.stringify(G.cleanBiz({ cukraszda: -1, pizzeria: 'x', burgeres: 1.5, valami: 3, viragbolt: 2, __proto__: { allatorvos: 4 } })) === '{"viragbolt":2}' && [null, [], 5, 'a'].every((v) => JSON.stringify(G.cleanBiz(v)) === '{}');
  });
  test('a rajz minden boltban, minden lépésnél, minden szinten lefut, véges számokkal és gyorsan; a BOLTSOR is', () => {
    let sum = 0, n = 0; G.applyBiz(Object.fromEntries(ids.map((k) => [k, 0]))); G.enterHouse(uh); P.bag.tojas = 1; P.bag.paradicsom = 1; P.bag.repa = 1;
    const shot = () => { const a = process.hrtime.bigint(); G.drawInterior(); sum += Number(process.hrtime.bigint() - a) / 1e6; n++; };
    for (const id of ids) for (const hearts of [0, 1, 2, 3, 5, 6, 16, 17, 31]) { G.bizOwn[id] = hearts; goIn(id); shot(); G.bizPick('XX'); shot(); for (let i = 0; i < 20; i++) { const st = G.bizStage(P.shop.o, P.shop.got); G.bizPick(st.ok[0]); shot(); skip(); shot(); if (st.end) break; } P.shop.doneT = G.time - 2.2; shot(); } G.leaveHouse(); at('cukraszda'); shot(); G.leaveHouse(); G.applyBiz({}); at('cukraszda'); shot();
    return sum / n < 6 * (process.env.CI ? 4 : 1);
  });
  // ---- boltsor minden településen, hangok, képes fizetés (ADR-0068) ----
  const rowsAll = World.townsOnIsland().map((t) => World.housesIn(t.x, t.y, t.r + 300).find((h) => h.type === 'uzlet' && h.town.rx === t.rx && h.town.ry === t.ry)), full = () => Object.fromEntries(all.map((k) => [k, 1])), fx = (v) => JSON.parse(require('fs').readFileSync(require('path').join(__dirname, 'fixtures', `saves-${v}.json`), 'utf8'))['cica.shops'];
  const second = () => rowsAll.find((h) => G.rowKey(h) === G.rowSecond());
  test('sorok: minden településnek külön boltjai, szívei és polcai vannak; oda-vissza járva semmi nem keveredik', () => {
    const A = rowsAll[0]; G.enterHouse(A); G.applyBiz({ ...full(), cukraszda: 9, polc: [1, [['FENYO', 'FZOLD']]], konyv: [1, [['MESE', 'PIROS', []]]] }); G.leaveHouse(); const B = second();
    G.enterHouse(B); if (Object.keys(G.bizOwn).length || G.fab.shelf.length || G.konyv.shelf.length || G.bizPrice('halbolt') !== 200) return false; P.money = 900; if (G.openBiz('cukraszda').ok || !G.openBiz('halbolt').ok || P.money !== 700) return false; G.bizOwn.halbolt = 2; G.drawInterior(); G.leaveHouse();
    G.enterHouse(A); if (G.bizOwn.cukraszda !== 9 || Object.keys(G.bizOwn).length !== 12 || G.fab.shelf[0].f !== 'FENYO' || !G.fab.open || G.konyv.shelf[0].c !== 'PIROS' || !/MIND A TIÉD/.test(G.rowSign()[0])) return false; G.leaveHouse(); G.enterHouse(B); return G.bizOwn.halbolt === 2 && Object.keys(G.bizOwn).length === 1 && !G.fab.shelf.length;
  });
  test('sorok: minden településen az első bolt bármikor nyitható; a másodikhoz a megkezdett (legalább két boltos) sornak késznek kell lennie; addig a zár és a súgó megmondja, hol kell folytatni; pénz nem fogy', () => {
    const A = rowsAll[0]; G.enterHouse(A); P.money = 90000; if (G.rowBlock() || !G.openBiz('cukraszda').ok || !G.openBiz('burgeres').ok || !G.openBiz('pizzeria').ok) return false; G.leaveHouse(); const pl = G.rowPlaces(), by = (k) => rowsAll.find((h) => G.rowKey(h) === k), r = P.inHouse;
    for (const s of Object.keys(pl)) {                   // kóstoló mindenhol, a második már zárt (az egyboltos túrasoron nincs második)
      const L = G.ROW_KINDS[s - 1], h = by(pl[s]); if (L.length < 2) continue; G.enterHouse(h); if (G.rowBlock() || !/EGY BOLTOT MÁR/.test(G.rowSign()[0]) || !G.openBiz(L[1].id).ok) { console.log('  ', s, G.rowSign()[0]); return false; }
      const m = P.money, q = P.inHouse, z = G.bizLayout(q.rw, q.rh).units[2]; P.ix = z.x; P.iy = z.y + z.h / 2 + 10; if (G.rowBlock() !== G.rowKey(A) || !G.helpNow().text.includes(G.rowName(G.rowKey(A))) || !/ELŐBB FEJEZD BE/.test(G.rowSign()[0])) return false; G.drawInterior(); G.onUse(); if (P.list || P.shop || G.openBiz(L[0].id).ok || P.money !== m || Object.keys(G.bizOwn).length !== 1) return false; G.leaveHouse();
    }
    G.enterHouse(A); if (G.rowBlock()) return false; for (const k of all) G.openBiz(k); if (Object.keys(G.bizOwn).length !== 12) return false; G.leaveHouse();
    G.enterHouse(by(pl[5])); if (G.rowBlock() || !G.openBiz(G.BIZ5[0].id).ok) return false; G.leaveHouse(); G.enterHouse(by(pl[3])); if (G.rowBlock() !== pl[5] || G.openBiz('fotos').ok) return false; G.leaveHouse();   // most az 5. a megkezdett
    G.enterHouse(by(pl[5])); for (const b of G.BIZ5) G.openBiz(b.id); G.leaveHouse(); G.enterHouse(by(pl[3])); return !G.rowBlock() && G.openBiz('fotos').ok && r === null;
  });
  test('sorok: amelyik települést a felirat ajánlja, ott tényleg nyitható bolt (kóstolókkal, félkész és kész sorokkal is)', () => {
    const A = rowsAll[0], by = (k) => rowsAll.find((h) => G.rowKey(h) === k), rnd = ((s) => () => (s = (s * 48271) % 2147483647) / 2147483647)(7); let seen = 0;
    for (let n = 0; n < 60; n++) {
      reset(); P.money = 1e9; G.enterHouse(A); const first = n % 3 ? 12 : 3; for (const k of all.slice(0, first)) G.openBiz(k); G.leaveHouse(); const pl = { ...G.rowPlaces() };
      for (const s of Object.keys(pl)) { G.enterHouse(by(pl[s])); const c = n ? [0, 1, 1, 2, 12][Math.floor(rnd() * 5)] : 1; for (const b of G.ROW_KINDS[s - 1].slice(0, c)) G.openBiz(b.id); G.leaveHouse(); }
      for (const h of rowsAll) { G.enterHouse(h); const m = /(?:FOLYTASD|ÚJ BOLTOK) ITT: (.+)$/.exec(G.rowSign()[0]); G.leaveHouse(); if (!m) continue; seen++; const t = rowsAll.find((q) => G.rowName(G.rowKey(q)) === m[1]); G.enterHouse(t); const ok = G.rowShops().length > G.rowCount(G.rowAt) && !G.rowBlock(), txt = G.rowSign()[0]; G.leaveHouse(); if (!ok) { console.log('  ', n, m[0], '→', txt); return false; } }
    } return seen > 100;
  });
  test('sorok: ha már csak az első soron maradt nyitható bolt, a kész témás sor felirata oda küld', () => {
    const A = rowsAll[0], by = (k) => rowsAll.find((h) => G.rowKey(h) === k); P.money = 1e9; G.enterHouse(A); G.openBiz('cukraszda'); G.leaveHouse(); const pl = { ...G.rowPlaces() };
    for (const s of Object.keys(pl)) { G.enterHouse(by(pl[s])); for (const b of G.ROW_KINDS[s - 1]) if (!G.openBiz(b.id).ok) return false; G.leaveHouse(); } G.enterHouse(by(pl[5])); return G.rowSign()[0].endsWith('FOLYTASD ITT: ' + G.rowName(G.rowKey(A)));
  });
  test('sorok: a csarnok felirata időnként elárulja, melyik új téma hol van; ahol már van bolt, azt nem hirdeti', () => {
    const A = rowsAll[0]; if (G.rowNews(5) !== null) return false; G.enterHouse(A); G.bizOwn.cukraszda = 1; const pl = G.rowPlaces(), seen = new Set(); for (let t = 0; t < 120; t += 1) { const q = G.rowNews(t); if (!!q !== (Math.floor(t / 4) % 2 === 1)) return false; if (q) seen.add(q[0]); } for (const s of Object.keys(pl)) if (![...seen].some((x) => x.endsWith(G.rowName(pl[s])))) return false; if (seen.size !== 7) return false;
    G.leaveHouse(); G.enterHouse(rowsAll.find((h) => G.rowKey(h) === pl[5])); P.money = 900; G.openBiz('robot'); G.leaveHouse(); G.enterHouse(A); for (let t = 0; t < 120; t++) { const q = G.rowNews(t); if (q && q[0].endsWith(G.rowName(pl[5]))) return false; } return true;
  });
  test('sorok: a régi (0.67.0-s) közös boltok annál a BOLTSOR-nál maradnak, ahová a játékos először bemegy, és ez rögtön mentődik', () => {
    const [A, B] = rowsAll; lsStore['cica.shops'] = fx('0.67'); G.loadEconomy(); if (G.rowAt !== '' || G.bizOwn.konyves !== 2) return false; G.enterHouse(B); if (G.rowAt !== G.rowKey(B) || G.bizOwn.konyves !== 2 || G.konyv.shelf.length !== 2 || JSON.parse(lsStore['cica.shops']).hely !== G.rowKey(B)) return false; G.leaveHouse();
    G.loadEconomy(); G.enterHouse(A); if (Object.keys(G.bizOwn).length || G.konyv.shelf.length || G.rowKind(G.rowKey(B)) !== 1) return false; G.leaveHouse(); G.enterHouse(B); return G.bizOwn.konyves === 2;
  });
  test('sorok: mentés és fiók oda-vissza (saves-0.68.json); a sérült sor kiesik; betöltés a csarnokban állva a hely saját sorát mutatja', () => {
    lsStore['cica.shops'] = fx('0.68'); G.loadEconomy(); if (G.rowAt !== '1,-1' || G.bizOwn.cukraszda !== 4 || !G.fab.open || G.rowSaved['0,0'].own.cukraszda !== 31 || !G.rowSaved['0,0'].konyv.open || G.bizPay('fagyizo') !== 20) return false;
    const want = G.cheatSig(JSON.parse(fx('0.68'))); if (G.cheatSig(G.packBiz()) !== want) { console.log('  ', JSON.stringify(G.packBiz())); return false; } const pr = JSON.parse(JSON.stringify(G.buildProgress())); G.applyProgress({}); if (G.rowAt !== '' || Object.keys(G.rowSaved).length) return false;
    const home0 = rowsAll.find((h) => G.rowKey(h) === '0,0'); G.enterHouse(home0); G.applyProgress(pr); if (G.rowAt !== '0,0' || G.bizOwn.cukraszda !== 31 || G.rowSaved['1,-1'].own.cukraszda !== 4 || JSON.parse(lsStore['cica.shops']).hely !== '0,0') return false; G.leaveHouse();
    G.applyBiz(JSON.parse('{"cukraszda":1,"hely":"9,9","sorok":{"__proto__":[{"cukraszda":1}],"3,0":[{"cukraszda":1}],"-0,1":[{"cukraszda":1}],"01,1":[{"cukraszda":1}],"1,1":[{"valami":2,"cukraszda":-1},5,"x"],"2,2":"x","0,0":[{"pizzeria":3},0,0]}}')); if (G.rowAt !== '' || Object.keys(G.rowSaved).join() !== '0,0' || G.rowSaved['0,0'].own.pizzeria !== 3) return false;
    for (const bad of [null, 5, [], { sorok: 5 }, { sorok: [] }, { hely: {} }]) { G.applyBiz(bad); if (G.rowAt !== '' || Object.keys(G.rowSaved).length) return false; } return true;
  });
  test('sorok: mind a 25 lehetséges sor teli polcokkal is a fiók mérethatára alatt marad', () => {
    const own = Object.fromEntries(all.map((k) => [k, 99999])), polc = [1, Array(6).fill(['FCSILLAG', 'FFEHER'])], konyv = [1, Array(6).fill(['KEPES', 'CITROM', ['RAJZ_VIRAG', 'RAJZ_ALMA', 'RAJZ_HAZ']])], sorok = {}; for (let x = -2; x <= 2; x++) for (let y = -2; y <= 2; y++) sorok[`${x},${y}`] = [own, polc, konyv];
    G.applyBiz({ ...own, polc, konyv, sorok }); const n = JSON.stringify(G.packBiz()).length, all2 = JSON.stringify(G.buildProgress()).length; if (Object.keys(G.rowSaved).length !== 25 || n > 30000 || all2 > 45000) { console.log('  ', Object.keys(G.rowSaved).length, n, all2); return false; } return true;
  });
  // ---- a második sor boltjai (ADR-0071) ----
  const ids2 = G.BIZ2.map((b) => b.id), idsT = [...G.BIZ3, ...G.BIZ4, ...G.BIZ5, ...G.BIZ6, ...G.BIZ7, ...G.BIZ8].map((b) => b.id), ids9 = [...ids2, ...idsT];   // ids9: minden bolt, ami a piacStage lépéstáblájából megy
  test('második sor: az első sor bárhol indulhat; a hozzá legközelebbi település kapja az új boltokat, a többi üres: „HAMAROSAN NYITUNK”, ott semmi sem vehető', () => {
    if (rowsAll.some((h) => G.rowKind(G.rowKey(h)) !== 1) || G.rowSecond() !== '') return false;
    for (const A of rowsAll) {
      reset(); G.enterHouse(A); G.bizOwn.cukraszda = 1; const T = World.townsOnIsland(), at0 = T.find((t) => `${t.rx},${t.ry}` === G.rowKey(A)), dist = (h) => { const t = T.find((q) => `${q.rx},${q.ry}` === G.rowKey(h)); return Math.hypot(t.x - at0.x, t.y - at0.y); }, B = second();
      if (!B || B === A || rowsAll.some((h) => h !== A && dist(h) < dist(B)) || rowsAll.map((h) => G.rowKind(G.rowKey(h))).sort().join('') !== '0'.repeat(rowsAll.length - 8) + '12345678') return false;
    }
    reset(); G.enterHouse(rowsAll[0]); G.applyBiz(full()); G.leaveHouse(); const B = second(), C = rowsAll.find((h) => G.rowKind(G.rowKey(h)) === 0); G.enterHouse(C); P.money = 90000; const r = P.inHouse, U = G.bizLayout(r.rw, r.rh).units;
    if (U.length !== 12 || U.some((z) => z.id) || !/HAMAROSAN NYITUNK/.test(G.rowSign()[0]) || !G.rowSign()[0].includes(G.rowName(G.rowKey(B)))) return false; P.ix = U[3].x; P.iy = U[3].y + U[3].h / 2 + 10; if (!/HAMAROSAN/.test(G.helpNow().text)) return false; G.drawInterior(); G.onUse();
    for (const b of G.BIZ_ALL) if (G.openBiz(b.id).ok || G.setBizOpen(b.id, true)) return false; if (P.list || P.shop || P.money !== 90000 || Object.keys(G.bizOwn).length) return false; G.leaveHouse();
    G.enterHouse(B); const V = G.bizLayout(r.rw, r.rh).units; if (V.map((z) => z.id).join() !== [...ids2, ...Array(12 - ids2.length).fill('')].join()) return false; for (const id of ids2) if (!G.openBiz(id).ok) return false; G.drawInterior(); return !G.rowBlock() && /MIND A TIÉD/.test(G.rowSign()[0]) && G.rowKind() === 2;
  });
  test('második sor: ahol korábban már több településen nyíltak régi boltok, ott maradnak, és folytathatók', () => {
    lsStore['cica.shops'] = fx('0.68'); G.loadEconomy(); for (const k of ['1,-1', '0,0']) if (G.rowKind(k) !== 1) return false; if (['1,-1', '0,0', ''].includes(G.rowSecond())) return false;
    G.enterHouse(rowsAll.find((h) => G.rowKey(h) === '1,-1')); P.money = 90000; const free = all.find((k) => !(k in G.bizOwn)); return !!free && G.openBiz(free).ok;
  });
  test('második sor: két megkezdett régi sornál egy teljes elég; a kihirdetett hely nem ugrik át, akkor sem, ha a másik is megtelik, és mentés után sem', () => {
    const keys = rowsAll.map((h) => G.rowKey(h)), at = (k) => rowsAll[keys.indexOf(k)]; let n = 0;
    for (const a of keys) for (const c of keys) if (a !== c) {
      reset(); G.applyBiz({ ...full(), hely: a, sorok: { [c]: [{ cukraszda: 1 }, 0, 0] } }); G.enterHouse(at(a)); const b = G.rowSecond(); if (!b || b === c || b === a || !G.rowSign()[0].includes(G.rowName(b))) return false; G.leaveHouse();
      G.enterHouse(at(b)); P.money = 1000; if (G.rowBlock() || G.rowKind() !== 2) return false; G.leaveHouse(); G.enterHouse(at(c)); Object.assign(G.bizOwn, full()); if (G.rowSecond() !== b) return false;
      G.applyBiz(JSON.parse(JSON.stringify(G.packBiz()))); if (G.rowSecond() !== b || G.rowTwo !== b) return false; G.leaveHouse(); G.enterHouse(at(b)); if (!G.openBiz('halbolt').ok) return false; n++;
    }
    for (const bad of ['9,9', 5, null, '__proto__']) { G.applyBiz({ ...full(), hely: keys[0], masodik: bad }); if (!keys.includes(G.rowSecond())) return false; } return n === keys.length * (keys.length - 1);
  });
  test('második sor: a szülői menüben bezárt utolsó régi bolt újra kinyitható, egy és több megkezdett sornál is; polccal betöltés után is', () => {
    const [A, C] = rowsAll, k = G.rowKey(A), c = G.rowKey(C); for (const more of [{}, { [k]: [full(), 0, 0] }]) { reset(); G.applyBiz({ fabrika: 2, polc: [0, [['FENYO', 'FZOLD']]], hely: c, sorok: more }); G.enterHouse(C); if (!G.setBizOpen('fabrika', false) || G.rowKind() !== 1) return false; G.applyBiz(JSON.parse(JSON.stringify(G.packBiz()))); if (G.rowKind() !== 1 || !G.setBizOpen('fabrika', true) || G.fab.shelf.length !== 1) return false; G.applyBiz({ cukraszda: 1, hely: c, sorok: more }); if (!G.setBizOpen('cukraszda', false) || G.rowKind() !== 1 || !G.setBizOpen('cukraszda', true)) return false; G.setBizOpen('cukraszda', false); const snap = G.cheatSnap(); G.setBizOpen('burgeres', true); G.cheatUndo(snap); if (G.bizOwn.burgeres !== undefined || G.rowKind() !== 1 || !G.setBizOpen('cukraszda', true)) return false; G.leaveHouse(); } return true;
  });
  test('második sor: üres soron állva is épen mentődik és töltődik minden bolt', () => {
    const A = rowsAll[0]; G.enterHouse(A); G.applyBiz(full()); G.leaveHouse(); G.enterHouse(second()); P.money = 1000; if (!G.openBiz('halbolt').ok) return false; G.bizOwn.halbolt = 7; const b = G.rowAt; G.leaveHouse(); G.enterHouse(rowsAll.find((h) => G.rowKind(G.rowKey(h)) === 0)); G.saveEconomy(); G.applyBiz({}); G.loadEconomy();
    return G.rowKind() === 0 && G.rowSaved[b].own.halbolt === 7 && Object.keys(G.rowSaved[G.rowKey(A)].own).length === 12;
  });
  test('második sor: mentés és betöltés (saves-0.70.json); a díszek a jó bolthoz kerülnek vissza', () => {
    lsStore['cica.shops'] = fx('0.70'); G.loadEconomy(); if (G.rowAt !== '-1,-1' || G.rowTwo !== '-1,-1' || G.bizOwn.halbolt !== 6 || G.bizOwn.iskolaszer !== 0 || G.rowKind() !== 2 || G.rowKind('0,0') !== 1 || G.bizPay('butorbolt') !== 350) return false;
    const want = G.cheatSig(JSON.parse(fx('0.70'))); if (G.cheatSig(G.packBiz()) !== want) { console.log('  ', JSON.stringify(G.packBiz())); return false; } G.szep.bolt.karacsony = { fa: [1, 0] }; const p = JSON.parse(JSON.stringify(G.packBiz())); G.applyBiz({}); G.applyBiz(p); return G.szepOn(G.szepLook('karacsony'), 'fa') && Object.keys(G.szep.bolt).join() === 'karacsony';
  });
  test('második sor: minden rendelés végigvihető csak jó gombokkal; a gombok ismertek, kevesen vannak; a fizetség = darab × ár; minden áru sorra kerül', () => {
    const seen = {}, pay = { P_DISZ: 100, P_GYERTYA: 200, P_GIRLAND: 200, P_MEZES: 300, P_KOSZORU: 300 };
    for (const id of ids9) for (let n = 0; n < 60; n++) {
      const o = G.bizOrder(id, n), got = [], S = seen[id] = seen[id] || new Set(); if (JSON.stringify(o) !== JSON.stringify(G.bizOrder(id, n))) return false; let st, i = 0;
      for (; i < 20; i++) { st = G.bizStage(o, got); if (st.end) break; if (!st.ok.length || st.opts.length > 6 || new Set(st.opts).size !== st.opts.length || st.ok.some((k) => !st.opts.includes(k)) || st.opts.some((k) => !G.bizThing(k) || !(G.bizThing(k)[1] || /^N\d+$/.test(k)))) { console.log('  ', id, n, JSON.stringify(st)); return false; } st.ok.forEach((k) => S.add(k)); got.push(st.ok[(n + i) % st.ok.length]); }
      if (!st.end || i > 9) return false; const goods = o.need ? Object.entries(o.need) : [], want = id === 'karacsony' ? goods.reduce((a, [k, m]) => a + pay[k] * m, 0) : id === 'halbolt' ? 100 * goods.reduce((a, q) => a + q[1], 0) : id === 'jatekbolt' ? 200 * goods.reduce((a, q) => a + q[1], 0) : id === 'iskolaszer' ? 50 * (1 + goods.reduce((a, q) => a + q[1], 0)) : { fenyofa: 100, csokibolt: 150, butorbolt: 300, bank: 50, mosoda: 50 * o.db, szerviz: 100, nyomozo: 100, posta: 100, ruhatervezo: 200, ekszeresz: 150, fotos: 100, hangszer: 150, fazekas: 100, labor: 100, csillagda: 100, cirkusz: 50 * o.jegy, szabadulo: 150, robot: 150, raketa: 200, dron: 100, jatekkesz: 150, idojaras: 100, jelmez: 150, varazs: 150, sarkany: 100, kastely: 200, tunder: 100, dino: 150, kincs: 150, keptar: 100, babszinhaz: 100, mozi: 100, turabolt: 150 }[id];
      if (G.bizSum({ id, o, got }, '') !== want) { console.log('  ', id, n, G.bizSum({ id, o, got }, ''), want); return false; }
    }
    const used = new Set(Object.values(seen).flatMap((q) => [...q])), miss = Object.keys(G.PIAC_THING).filter((k) => !used.has(k)); if (miss.length) console.log('  sosem kell:', miss.join()); return !miss.length;
  });
  test('második sor: a pult mögött a valódi gombokkal is végigmegy, rossz gombra nem lép; a pénz és a szív megjön; a pénztár is működik', () => {
    G.enterHouse(uh); G.applyBiz(Object.fromEntries(ids9.map((k) => [k, 0])));
    for (const id of ids9) for (let n = 0; n < 3; n++) { goIn(id); const st = G.bizStage(P.shop.o, P.shop.got), bad = st.opts.find((k) => !st.ok.includes(k)), m = P.money, sum = G.bizSum(P.shop, ''); if (bad && (pick(bad) || P.shop.got.length)) return false; if (!serve() || P.money !== m + sum || G.bizOwn[id] !== n + 1) return false; }
    G.applyLearn({}); G.applyBiz({ fenyofa: 2 }); goIn('fenyofa'); serve(); if (!P.shop.cash || P.shop.cash.pay !== 100) return false; const m = P.money; for (let i = 0; i < 30 && P.shop.doneT === -Infinity; i++) pick(G.bizNow(P.shop).ok[0]); return P.money === m + 100;
  });
  test('második sor: minden lépés, buborék és gomb kirajzolódik telefonon is, véges koordinátákkal; egy kép átlagosan < 6 ms', () => {
    const old = [window.innerWidth, window.innerHeight]; let sum = 0, n = 0, bad = ''; const shot = () => { const a = process.hrtime.bigint(); G.drawInterior(); sum += Number(process.hrtime.bigint() - a) / 1e6; n++; }, keep = {}; for (const f of ['ellipse', 'fillRect', 'moveTo', 'lineTo', 'arc', 'translate', 'scale']) { ctxStub[f] = (...q) => { if (q.some((v) => typeof v === 'number' && !Number.isFinite(v))) bad = bad || `${f}(${q.join()})`; }; keep[f] = 1; }
    try {
      for (const [w, h] of [[1280, 720], [568, 320]]) { window.innerWidth = w; window.innerHeight = h; G.setTouchMode(w < 600); G.resize(); G.enterHouse(uh); G.applyBiz(Object.fromEntries(ids9.map((k) => [k, 0]))); shot(); for (const id of ids9) for (const hearts of [...idsT, 'posta', 'bank', 'mosoda', 'szerviz', 'nyomozo'].includes(id) ? [0, 1, 2, 3, 4, 5, 16, 17, 18, 19, 20, 21] : [0, 1, 2, 6, 17]) { G.bizOwn[id] = hearts; goIn(id); for (let i = 0; i < 20; i++) { shot(); const st = G.bizStage(P.shop.o, P.shop.got), V = G.bizView(G.W, G.H, st.opts.length); if (V.btn[0].w < 50) return false; pick(st.ok[0]); if (st.end) break; } shot(); } G.leaveHouse(); }
    } finally { for (const f of Object.keys(keep)) delete ctxStub[f]; G.setTouchMode(false); window.innerWidth = old[0]; window.innerHeight = old[1]; G.resize(); }
    if (bad) console.log('  ', bad); return !bad && sum / n < 6 * (process.env.CI ? 4 : 1);
  });
  // ---- bank (ADR-0072) ----
  test('bank: hat ügyfél alatt mind a hat ügy sorra kerül; csak a váltó ügyfél turista; a kérdezett szám a valódi érmeszám', () => {
    for (let t = 0; t < 8; t++) { const L = Array.from({ length: 6 }, (_, i) => G.bizOrder('bank', t * 6 + i)); if (L.map((o) => o.bank).sort().join() !== [...G.BANK_KIND].sort().join()) return false; for (const o of L) if (!!o.turista !== (o.bank === 'valtas') || (o.coins && o.lep[0].ok[0] !== 'N' + o.coins) || (o.line && (o.line[6] > o.line[0]) !== o.up) || (o.line && o.line.some((v) => v < 0 || v > 105))) { console.log('  ', JSON.stringify(o)); return false; } } return true;
  });
  test('bank: betét – a pénz levonódik, idő előtt kamat nélkül, lejárat után 10% kamattal jön vissza; egyszerre egy; visszaugró óránál sem vész el', () => {
    let t = 1e6; G.setWorldClock(() => t); try {
      P.money = 700; if (!G.bankPut(500).ok || P.money !== 200 || G.bankPut(100).ok || G.bankPut(77).ok) return false; t += G.BANK_TERM - 1; if (G.bankBack() !== 500 || !G.bankTake().ok || P.money !== 700 || G.bankTake().ok) return false;
      if (G.bankPut(1000).ok || P.money !== 700) return false; G.bankPut(500); t -= 5000; if (G.bankBack() !== 500) return false; t += G.BANK_TERM; if (G.bankBack() !== 550) return false; G.bankTake(); return P.money === 750;
    } finally { G.setWorldClock(() => 100); G.applyBank(null); }
  });
  test('bank: részvény – az ár tiszta függvény, 30–170 Ft, ötösével, nő és csökken is; venni és eladni a kiírt áron lehet, veszteséggel is', () => {
    let t = 1e6, up = 0, down = 0; G.setWorldClock(() => t); try {
      for (const f of G.BANK_FIRMS) for (let i = 0, old = 0; i < 3000; i++) { const v = G.bankPrice(f.id, 1.8e9 + i * 60); if (v !== G.bankPrice(f.id, 1.8e9 + i * 60 + 59) || v < 30 || v > 170 || v % 5) return false; if (old && v > old) up++; if (old && v < old) down++; old = v; } if (up < 1500 || down < 1500) return false;
      const jump = (want) => { const p = G.bankPrice('pizza'); for (let i = 0; i < 5000; i++) { t += 60; if (want(G.bankPrice('pizza'), p)) return p; } return null; };
      for (const [want, sign] of [[(a, b) => a < b, -1], [(a, b) => a > b, 1]]) { P.money = 1000; if (!G.bankBuy('pizza').ok) return false; const p = jump(want), q = G.bankPrice('pizza'), r = G.bankSell('pizza'); if (!r.ok || P.money !== 1000 - p + q || Math.sign(P.money - 1000) !== sign || !(sign < 0 ? /VESZTETTÉL/ : /NYERTÉL/).test(r.msg) || G.bank.own.pizza.cost !== 0) return false; }
      P.money = 0; if (G.bankBuy('vonat').ok || G.bankSell('vonat').ok || P.money !== 0) return false; P.money = 99999; for (let i = 0; i < 12; i++) G.bankBuy('vonat'); return G.bank.own.vonat.n === 10;
    } finally { G.setWorldClock(() => 100); G.applyBank(null); }
  });
  test('bank: mentés, fiók és kijelentkezés; a hibás mentés tisztul', () => {
    let t = 1e6; G.setWorldClock(() => t); try {
      P.money = 5000; G.bankPut(500); G.bankBuy('jatek'); const want = JSON.stringify(G.packBank()); G.applyBank(null); if (G.bankSum()) return false; G.loadEconomy(); if (JSON.stringify(G.packBank()) !== want || JSON.stringify(G.buildProgress().bank) !== want) return false; const pr = JSON.parse(JSON.stringify(G.buildProgress())); G.applyProgress({}); if (G.bank.dep || G.bankSum()) return false; G.applyProgress(pr); if (JSON.stringify(G.packBank()) !== want) return false;
      for (const bad of [5, [], { b: [77, 1], r: 5 }, { b: [500, 'x'], r: [[99, 1], [-1, 5], [1.5, 2]] }, { b: [500, -1] }]) { G.applyBank(bad); if (G.bank.dep || G.bankSum()) return false; } G.applyBank({ b: [500, 9e9], r: [[2, 1e12]] }); return G.bank.dep.t0 === t && G.bank.own.pizza.cost <= 400;
    } finally { G.setWorldClock(() => 100); G.applyBank(null); }
  });
  test('bank: a csarnokban az E lapot nyit; onnan a pult, a betét és a részvény is elérhető; ha közben változik az ár, nem köt üzletet; telefonon is elfér', () => {
    const old = [window.innerWidth, window.innerHeight]; let t = 1e6; G.setWorldClock(() => t); const L = () => P.list, go = (id) => { P.list.sel = P.list.rows.findIndex((r) => r.id === id); if (P.list.sel < 0) throw new Error('nincs ' + id); if (!G.helpNow()) throw new Error('súgó'); G.drawInterior(); G.bankReady(); G.onUse(); };
    try {
      G.enterHouse(uh); G.applyBiz(Object.fromEntries(ids2.map((k) => [k, 0]))); at('bank'); P.money = 2000; G.onUse(); if (!L() || L().kind !== 'bank' || L().sel !== 0) return false; G.bankReady(); G.onUse(); if (!P.shop || P.shop.id !== 'bank') return false; G.leaveBiz();
      G.onUse(); go('betet'); go('be1000'); if (P.money !== 1000 || !L().rows.some((r) => r.id === 'var')) return false; go('var'); t += G.BANK_TERM; go('<'); go('betet'); go('ki'); if (P.money !== 2100) return false; go('<'); go('resz'); go('vonat'); const p = G.bankPrice('vonat'); go('vesz'); if (P.money !== 2100 - p || !L().rows.some((r) => r.id === 'elad')) return false;
      while (G.bankPrice('vonat') === p) t += 60; const m = P.money; go('elad'); if (P.money !== m || G.bank.own.vonat.n !== 1) return false; go('elad'); if (P.money !== m + G.bankPrice('vonat')) return false;
      window.innerWidth = 568; window.innerHeight = 320; G.resize(); for (const g of ['fo', 'betet', 'biztos', 'resz', 'pizza']) { G.openBank(g); const M = G.menuLayout(G.W, G.H); if (M.rowH < 30 || M.y + M.h > G.H) return false; G.drawInterior(); } G.openBank(); go(''); return !P.list;
    } finally { G.setWorldClock(() => 100); G.applyBank(null); window.innerWidth = old[0]; window.innerHeight = old[1]; G.resize(); }
  });
  test('bank: dupla koppintás / dupla E nem köt és nem bont üzletet; a kamat nélküli kivétel rákérdez', () => {
    let t = 1e6; G.setWorldClock(() => t); const tap = (id) => { const i = P.list.rows.findIndex((r) => r.id === id), q = G.menuLayout(G.W, G.H).rows[i]; if (!q) throw new Error('nincs ' + id); for (let k = 0; k < 2; k++) G.menuTap(q.x + 20, q.y + q.h / 2); G.bankReady(); }, E2 = (n) => { for (let k = 0; k < n; k++) G.onUse(); };
    try {
      G.enterHouse(uh); G.applyBiz(Object.fromEntries(ids2.map((k) => [k, 0]))); at('bank'); P.money = 5000; const same = (m, d) => P.money === m && (G.bank.dep ? G.bank.dep.sum : 0) === d && G.bank.own.pizza.n === 0;
      G.openBank(); G.bankReady(); tap('betet'); if (!same(5000, 0) || P.list.page !== 'betet') return false; tap('be500'); if (!same(4500, 500)) return false; tap('<'); tap('betet'); if (!same(4500, 500)) return false;
      tap('most'); if (!same(4500, 500) || P.list.page !== 'biztos') return false; tap('<'); if (!same(4500, 500) || P.list.page !== 'betet') return false; tap('most'); tap('ki'); if (!same(5000, 0)) return false;
      tap('be500'); t += G.BANK_TERM; tap('<'); tap('betet'); tap('ki'); if (!same(5050, 0)) return false;
      for (const n of [1, 2]) { G.openBank(); G.bankReady(); P.list.sel = n; E2(3); G.bankReady(); E2(3); G.bankReady(); E2(3); if (!same(5050, 0)) return false; } return true;
    } finally { G.setWorldClock(() => 100); G.applyBank(null); }
  });
  test('bank: a lapok megálló vagy visszaugró böngészőóránál sem ragadnak be; 0,15 mp-en belül viszont zárnak', () => {
    const p0 = performance.now, d0 = Date.now; let p = 5e6, d = 1.8e12; performance.now = () => p; Date.now = () => d; G.setWorldClock(() => 1e6);
    try {
      G.enterHouse(uh); G.applyBiz(Object.fromEntries(ids2.map((k) => [k, 0]))); at('bank'); const press = () => { P.list.sel = 1; G.onUse(); return P.list.page === 'betet'; };
      for (const [dp, dd, want] of [[150, 150, false], [500, 500, true], [0, 500, true], [500, 0, true], [-36e5, 500, true], [500, -36e5, true], [-36e5, 0, true]]) { G.openBank(); p += dp; d += dd; if (press() !== want) { console.log('  ', dp, dd); return false; } } return true;
    } finally { performance.now = p0; Date.now = d0; G.setWorldClock(() => 100); G.applyBank(null); }
  });
  test('bank: a számolásnál és a grafikonnál a jó gomb csak a második hiba után villog', () => {
    let n = 0; for (let i = 0; i < 12; i++) { const o = G.bizOrder('bank', i); if (o.bank !== 'betet' && o.bank !== 'reszveny') continue; n++; if (!G.bizStage(o, []).think || G.bizStage(o, [o.lep[0].ok[0]]).think) return false; } return n === 4;
  });
  // ---- témás sorok: posta, művészet és divat, kaland és tudomány (ADR-0074) ----
  test('témás sorok: a 2–8. sor hét különböző település; mindegyik a saját boltjait nyitja; oda-vissza mentve minden a helyén marad', () => {
    for (const A of rowsAll) {
      reset(); G.enterHouse(A); G.applyBiz(full()); G.leaveHouse(); const P0 = { ...G.rowPlaces() }, S = Object.keys(P0), at = (k) => rowsAll.find((h) => G.rowKey(h) === k); if (S.join() !== '2,3,4,5,6,7,8' || new Set([...Object.values(P0), G.rowKey(A)]).size !== 8 || S.some((s) => !at(P0[s]))) return false; P.money = 1e6;
      for (const s of S.reverse()) {
        G.enterHouse(at(P0[s])); if (G.rowKind() !== +s || G.rowBlock() || !G.rowSign()[0].startsWith(G.ROW_THEME[s]) || G.openBiz(G.ROW_KINDS[s === '3' ? 3 : 2][0].id).ok) return false; for (const b of G.ROW_KINDS[s - 1]) if (!G.openBiz(b.id).ok) return false; if (!/MIND A TIÉD/.test(G.rowSign()[0])) return false; G.drawInterior(); G.leaveHouse();
        const left = S.find((q) => !G.rowSaved[P0[q]] && P0[q] !== G.rowAt); if (left) { G.enterHouse(A); if (!/ÚJ BOLTOK ITT/.test(G.rowSign()[0])) return false; G.leaveHouse(); }
      }
      const p = JSON.parse(JSON.stringify(G.packBiz())); G.applyBiz({}); if (Object.values(G.rowPins).some(Boolean)) return false; G.applyBiz(p); if (JSON.stringify(G.rowPlaces()) !== JSON.stringify(P0) || S.some((s) => G.rowKind(P0[s]) !== +s)) return false;
    } return true;
  });
  test('témás sorok: régi mentésből (saves-0.70.json) a második sor helyén marad, a két új sor szabad települést kap; az új mentés (saves-0.73.json) oda-vissza azonos; a sérült hely kiesik', () => {
    lsStore['cica.shops'] = fx('0.70'); G.loadEconomy(); let Q = G.rowPlaces(); if (Q[2] !== '-1,-1' || new Set([Q[2], Q[3], Q[4], '0,0', '']).size !== 5) return false;
    lsStore['cica.shops'] = fx('0.73'); G.loadEconomy(); const want = G.cheatSig(JSON.parse(fx('0.73'))); if (G.cheatSig(G.packBiz()) !== want) { console.log('  ', JSON.stringify(G.packBiz())); return false; } if (G.rowAt !== '1,-1' || G.bizOwn.fotos !== 4 || G.rowKind() !== 3 || G.rowSaved['-1,-1'].own.posta !== 2 || G.rowPlaces()[4] !== '1,1') return false;
    G.applyBiz({ ...full(), hely: '0,0', masodik: '1,1', harmadik: '1,1', negyedik: '9,9' }); Q = G.rowPlaces(); if (new Set(['0,0', Q[2], Q[3], Q[4], '']).size !== 5) return false;
    if (rowsAll.some((h) => G.rowKey(h) === '-1,0')) return false; G.applyBiz({ ...full(), hely: '0,0', sorok: { '-1,0': [{ halbolt: 1 }, 0, 0] } }); const S2 = G.rowPlaces()[2]; G.enterHouse(rowsAll.find((h) => G.rowKey(h) === S2)); P.money = 1000; if (S2 === '-1,0' || G.rowBlock() || !G.openBiz('halbolt').ok || G.rowSaved['-1,0'].own.halbolt !== 1) return false; G.leaveHouse();   // település nélküli kulcs: nem zár el semmit, és nem is vész el
    G.applyBiz({ ...full(), hely: '0,0', masodik: '1,1', harmadik: '1,1', negyedik: '9,9' }); Q = G.rowPlaces(); return Q[2] === '1,1' && new Set(['0,0', Q[2], Q[3], Q[4], '']).size === 5;
  });
  test('témás sorok: a szülői menüben bezárt utolsó új bolt sora a helyén marad, és újra kinyitható', () => {
    const A = rowsAll[0]; G.enterHouse(A); G.applyBiz(full()); G.leaveHouse(); for (const [s, id] of [[3, 'fotos'], [4, 'labor'], [5, 'robot'], [6, 'jelmez'], [7, 'mozi']]) { const k = G.rowPlaces()[s]; G.enterHouse(rowsAll.find((h) => G.rowKey(h) === k)); if (!G.setBizOpen(id, true) || !G.setBizOpen(id, false) || G.rowKind() !== s || !G.setBizOpen(id, true) || !G.setBizOpen(id, false)) return false; G.leaveHouse(); } return true;
  });
  test('témás sorok: a jó válasz tényleg jó (súly, minta, színkeverés, számsor, jegy, rejtvény), és a számok a szülői határon belül maradnak', () => {
    const num = (q) => +q.ok[0].slice(1), up = (L) => L.every((v, i) => !i || v > L[i - 1]); try {
      for (const max of [10, 20, 100]) { G.applyLearn({ max }); for (let n = 0; n < 60; n++) {
        const all = ['posta', ...idsT].map((id) => G.bizOrder(id, n)); for (const o of all) for (const q of o.lep) for (const k of q.opts) if (/^N\d+$/.test(k) && (+k.slice(1) < 1 || +k.slice(1) > max)) { console.log('  ', max, n, o.id, q.opts.join()); return false; }
        const by = Object.fromEntries(all.map((o) => [o.id, o])), e = by.ekszeresz, l = by.labor, c = by.csillagda, z = by.szabadulo; if (num(by.posta.lep[1]) !== by.posta.kilo || by.posta.lep[4].ok[0] !== by.posta.hova || num(by.cirkusz.lep[0]) !== by.cirkusz.jegy || by.cirkusz.db !== by.cirkusz.jegy) return false;
        const ok = (o, from, L) => L.every((k, i) => o.lep[from + i].ok.join() === k), r = by.ruhatervezo, f = by.fotos, h = by.hangszer, z2 = by.fazekas;   // a jó gomb az, amit a buborék kér
        if (!ok(r, 0, [r.ruha, r.szin]) || !ok(r, 4, [r.minta]) || !ok(f, 0, [f.hatter, f.kellek]) || !ok(h, 0, [h.mi, ...h.dal]) || !ok(z2, 1, [z2.forma]) || !ok(z2, 3, [z2.szin, z2.minta]) || !ok(by.cirkusz, 1, by.cirkusz.musor) || !ok(e, 0, [e.mi])) return false;
        const p = e.elore / 2; if (!e.sor.every((k, i) => k === e.sor[i % p]) || e.lep.slice(1, 1 + G.GYONGY_KELL).some((q, i) => q.ok[0] !== e.sor[e.elore + i])) return false; if (Object.keys(l.lep[1].need).sort().join() !== [...G.LAB_CEL[l.cel].of].sort().join() || !G.bizStage(l, ['P_VEDO']).think) return false;
        if (!up(c.szam) || new Set(c.szam.map((v, i) => v - (c.szam[i - 1] ?? v - (c.szam[1] - c.szam[0])))).size !== 1 || c.szam.some((v, i) => num(c.lep[1 + i]) !== v) || c.lep[7].ok[0] !== c.kep) return false;
        z.fel.forEach((f, i) => { const q = z.lep[i], ok = f[0] === 'sor' ? num(q) === f[1][2] * 2 - f[1][1] : f[0] === 'db' ? num(q) === f[1] : f[0] === 'ossz' ? num(q) === f[1] + f[2] : f[1].every((k) => q.opts.includes(k)) && !f[1].includes(q.ok[0]) && q.opts.length === 4; if (!ok || !q.think) throw new Error(`rejtvény ${n} ${f.join()} ${q.ok}`); });
      } } return true;
    } finally { G.applyLearn({}); }
  });
  test('témás sorok II.: a jó gomb az, amit a kép és a buborék mutat (út, visszaszámlálás, házszám, hőmérő, jelmez, recept, sárkány, tükörkép, csontok, térkép, képtár, mese, óra)', () => {
    const num = (q) => +q.ok[0].slice(1), ok = (o, from, L) => L.every((k, i) => o.lep[from + i].ok.join() === k), bad = (n, id, why) => { console.log('  ', n, id, why); return false; }; try {
      for (const max of [10, 20, 100]) { G.applyLearn({ max }); for (let n = 0; n < 60; n++) {
        const b = Object.fromEntries([...G.BIZ5, ...G.BIZ6, ...G.BIZ7].map((q) => [q.id, G.bizOrder(q.id, n)]));
        for (const o of Object.values(b)) for (const q of o.lep) for (const k of q.opts) if (/^N\d+$/.test(k) && (+k.slice(1) < 1 || +k.slice(1) > max)) return bad(n, o.id, q.opts.join());
        const r = b.robot, D = G.ROB_LEP; if (r.par.length < 3 || !ok(r, 1, r.par) || r.par.some((k, i) => r.ut[i][0] + D[k][0] !== r.ut[i + 1][0] || r.ut[i][1] + D[k][1] !== r.ut[i + 1][1]) || new Set(r.ut.map(String)).size !== r.ut.length || r.ut.some(([x, y]) => x < 0 || x > 4 || y < 0 || y > 3)) return bad(n, 'robot', JSON.stringify(r.ut));
        if ([1, 2, 3].some((d) => num(b.raketa.lep[3 + d]) !== b.raketa.a - d)) return bad(n, 'raketa'); const d = b.dron; if (num(d.lep[2]) !== d.hsz || d.a + d.b !== d.hsz || !d.hazak.includes(d.hsz) || !ok(d, 1, [d.mi])) return bad(n, 'dron'); if (!ok(b.jatekkesz, 0, [b.jatekkesz.hos])) return bad(n, 'jatek');
        const w = b.idojaras; if (num(w.lep[0]) !== w.fok || !ok(w, 1, [w.ido, { P_INAP: 'P_INAPSZ', P_IESO: 'P_IERNYO', P_IHO: 'P_ISAL' }[w.ido]])) return bad(n, 'ido'); const j = b.jelmez; if (!ok(j, 0, [j.ki]) || Object.keys(j.lep[1].need).join() !== G.JELM[j.ki].join()) return bad(n, 'jelmez');
        if (!ok(b.varazs, 1, b.varazs.rec) || !ok(b.sarkany, 0, b.sarkany.kell)) return bad(n, 'varázs / sárkány'); const k = b.kastely; if (!ok(k, 0, [...k.bal].reverse()) || !ok(k, k.bal.length, [k.zaszlo]) || new Set(k.bal).size < 2) return bad(n, 'kastély'); if (JSON.stringify(b.tunder.lep[0].need) !== JSON.stringify(b.tunder.kell)) return bad(n, 'tündér');
        const c = b.kincs; if (c.lep[0].ok[0] !== 'P_O' + 'ABCD'[c.x] || num(c.lep[1]) !== c.y + 1) return bad(n, 'kincs'); const g = b.keptar; if (!ok(b.dino, 2, b.dino.sor) || !ok(g, 0, [g.mi, g.keret, g.hely])) return bad(n, 'múzeum'); const z = b.babszinhaz; if (!ok(z, 1, z.mese) || z.mese.some((q) => !z.opts.includes(q)) || !['A', 'B', 'C'].every((q, i) => z.mese[i].endsWith(q))) return bad(n, 'báb');
        const m = b.mozi; if (num(m.lep[1]) !== m.ora || m.ora > 12 || m.lep[1].opts.some((q) => +q.slice(1) > 12) || !ok(m, 0, [m.film]) || !ok(m, 2, [m.falat])) return bad(n, 'mozi');
      } } return true;
    } finally { G.applyLearn({}); }
  });
  test('túrabolt: az új mentés (saves-0.75.json) oda-vissza azonos: a túrabolt helye és a saját felszerelés is', () => {
    const f = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'saves-0.75.json'), 'utf8')); try { Object.assign(lsStore, f); G.loadEconomy(); return G.cheatSig(G.packBiz()) === G.cheatSig(JSON.parse(f['cica.shops'])) && JSON.stringify(G.packTura()) === f['cica.tura'] && G.rowKind(G.rowPlaces()[8]) === 8 && G.rowSaved[G.rowPlaces()[8]].own.turabolt === 3; } finally { G.applyTura(null); }
  });
  test('túrabolt: félkész első sor mellett is késznek látszik az egyboltos sor; a zsák gombján a valódi kiló áll; állapotváltáskor a nyitott lista bezárul', () => {
    const A = rowsAll[0]; G.enterHouse(A); P.money = 2000; G.openBiz('cukraszda'); G.openBiz('burgeres'); G.leaveHouse(); G.enterHouse(rowsAll.find((q) => G.rowKey(q) === G.rowPlaces()[8])); if (!G.openBiz('turabolt').ok || G.rowBlock() || !/MIND A TIÉD/.test(G.rowSign()[0])) return false;
    for (const k of Object.keys(G.TURA_ZSAK)) if (G.PIAC_THING[k][0] !== `${G.TURA_ZSAK[k]} KG`) return false; G.openTura(); const had = !!P.list; G.applyProgress({}); return had && !P.list && !P.shop;
  });
  test('túrabolt: a jó gomb az, amit a kép mutat; a kilók és a szendvicsek összege jó, a zsák a legkisebb, ami elbírja; mindhárom vevő jön, a számok a határon belül', () => {
    try { for (const max of [10, 20, 100]) { G.applyLearn({ max }); const seen = new Set(); for (let n = 0; n < 200; n++) {
      const o = G.bizOrder('turabolt', n), L = o.lep, num = (i) => +L[i].ok[0].slice(1); seen.add(o.tura); if (L.some((q) => q.opts.some((k) => /^N\d+$/.test(k) && (+k.slice(1) < 1 || +k.slice(1) > max)))) return false;
      if (o.tura === 'csomag') { const m = o.sor.length, kg = o.sor.reduce((a, k) => a + G.TURA_KELL[k].kg, 0), Z = Object.values(G.TURA_ZSAK), z = L[m + 1].ok[0]; if (new Set(o.sor).size !== m || o.sor.some((k, i) => L[i].ok.join() !== k || L[i].ask !== G.TURA_KELL[k].ask) || num(m) !== kg || G.TURA_ZSAK[z] < kg || Z.some((v) => v >= kg && v < G.TURA_ZSAK[z])) { console.log('  ', n, JSON.stringify(o)); return false; } }
      else if (o.tura === 'csoport') { if (num(0) !== o.k || num(1) !== o.k * o.p) return false; } else if (L.map((q) => q.ok.join()).join('|') !== `P_KE_RUD|P_KE_PONYVA|${o.szin}|P_KE_COVEK|P_KE_BUJJ`) return false;
    } if (seen.size !== 3) return false; } return true; } finally { G.applyLearn({}); }
  });
  test('túrabolt: saját felszerelés – E listát nyit, a vásárlás levonja az árat, kétszer nem vehető, kevés pénznél nem; a dupla E nem vesz; a táskában látszik; mentés, fiók, sérült adat', () => {
    try {
      const A = rowsAll[0]; G.enterHouse(A); P.money = 1000; G.openBiz('cukraszda'); G.leaveHouse(); const h = rowsAll.find((q) => G.rowKey(q) === G.rowPlaces()[8]); G.enterHouse(h); if (!G.openBiz('turabolt').ok || !/MIND A TIÉD/.test(G.rowSign()[0])) return false; const q = P.inHouse, z = G.bizLayout(q.rw, q.rh).units[0]; P.ix = z.x; P.iy = z.y + z.h / 2 + 10;
      const sel = (id) => { P.list.sel = P.list.rows.findIndex((r) => r.id === id); G.bankReady(); G.helpNow(); G.drawInterior(); G.onUse(); }; if (!G.helpNow().text.includes('FELSZERELÉS')) return false; G.onUse(); if (!P.list || P.list.kind !== 'tura' || P.shop) return false; sel('cucc'); const m = P.money = 700; G.onUse(); if (P.list.page !== 'cucc' || G.turaOwn.length) return false;
      sel('sator'); if (P.money !== 100 || G.turaOwn.join() !== 'sator') return false; sel('sator'); sel('tavcso'); if (P.money !== 100 || G.turaOwn.length !== 1) return false; sel('kulacs'); if (P.money !== 0 || G.turaOwn.join() !== 'kulacs,sator') return false; sel('<'); sel('pult'); if (P.list || !P.shop || P.shop.id !== 'turabolt') return false; G.leaveBiz();
      const S = G.bagSections().find((v) => v.k === 'tura'); if (!S || S.things.map((v) => v.label).join() !== 'KULACS,SÁTOR' || m !== 700) return false; const pr = JSON.parse(JSON.stringify(G.buildProgress())); if (pr.tura.join() !== 'kulacs,sator') return false;
      G.applyTura(null); if (G.bagSections().some((v) => v.k === 'tura')) return false; G.loadEconomy(); if (G.turaOwn.length !== 2) return false; G.applyTura(null); G.applyProgress(pr); if (G.turaOwn.length !== 2) return false;
      for (const bad of [5, 'sator', {}, ['x', 3, null, '__proto__']]) { G.applyTura(bad); if (G.turaOwn.length) return false; } G.applyTura(['sator', 'sator', 'kulacs']); return G.turaOwn.join() === 'kulacs,sator';
    } finally { G.applyTura(null); }
  });
  test('témás sorok II.: a rossz gomb tényleg rossz (jelmez, bábszínház, időjárás)', () => {
    for (const max of [10, 20, 100]) { G.applyLearn({ max }); for (let n = 0; n < 300; n++) {
      const j = G.bizOrder('jelmez', n), q = j.lep[1], nem = { P_XKIR: 'P_XPALCA P_XSZARNY P_XBEKA', P_XBOSZ: 'P_XPALCA P_XGYURU P_XSZARNY', P_XKAL: 'P_XGYURU P_XKORONA', P_XTUN: 'P_XKORONA P_XGYURU' }[j.ki].split(' '); if (q.opts.some((k) => nem.includes(k)) || q.opts.length < 4) { console.log('  ', n, j.ki, q.opts.join()); return false; }
      const b = G.bizOrder('babszinhaz', n); if (b.mese[0] === 'P_B2A' && b.opts.some((k) => k.startsWith('P_B3'))) return false; const i = G.bizOrder('idojaras', n); if (i.ido !== 'P_IHO' && i.lep[2].opts.includes('P_ISAL')) return false;
    } } G.applyLearn({}); return true;
  });
  test('témás sorok II.: az új mentés (saves-0.74.json: hat kóstoló és egy megkezdett sor) oda-vissza azonos; a megkezdett sor folytatható, a kóstoló sorban a második bolt zárt', () => {
    const raw = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'saves-0.74.json'), 'utf8'))['cica.shops'], by = (k) => rowsAll.find((h) => G.rowKey(h) === k); lsStore['cica.shops'] = raw; G.loadEconomy(); if (G.cheatSig(G.packBiz()) !== G.cheatSig(JSON.parse(raw))) { console.log('  ', JSON.stringify(G.packBiz())); return false; }
    const pl = { ...G.rowPlaces() }; if (G.rowAt !== '0,0' || G.rowSaved[pl[5]].own.robot !== 4 || G.rowSaved[pl[7]].own.mozi !== 1) return false; P.money = 9000; for (const s of Object.keys(pl)) { G.enterHouse(by(pl[s])); if (G.rowBlock() !== (s === '8' ? '' : '0,0')) return false; G.leaveHouse(); } G.enterHouse(by('0,0')); return !G.rowBlock() && G.openBiz('viragbolt').ok;
  });
  test('témás sorok II.: a varázsbolt receptje az első gomb után eltűnik a buborékból', () => {
    const o = G.bizOrder('varazs', 20), keep = ctxStub.fillText, icon = (k) => G.TEMA_EMOJI[k], see = (got) => { const L = []; ctxStub.fillText = (t) => L.push(t); try { G.TEMA.varazs.wish(o, { got }).pic(); } finally { if (keep) ctxStub.fillText = keep; else delete ctxStub.fillText; } return L; };
    return o.rec.every((k) => see([]).includes(icon(k))) && !o.rec.some((k) => see(['P_VMEGVAN']).includes(icon(k))) && see(['P_VMEGVAN', o.rec[0]]).includes(icon(o.rec[0])) && !see(['P_VMEGVAN', o.rec[0]]).includes(icon(o.rec[1]));
  });
  test('témás sorok: a gyöngysor a pulton is balról jobbra fut, mint a buborékban; a cirkusz ára jegyenként értendő', () => {
    const keep = ctxStub.ellipse; for (const mi of ['P_NYAKLANC', 'P_KARLANC']) { const xs = []; ctxStub.ellipse = (x, y, rx) => { if (Math.abs(rx - 6) < 1e-6) xs.push(x); }; try { G.drawTemaLanc(mi, ['P_GYPIROS', 'P_GYKEK', 'P_GYARANY', 'P_GYZOLD'], 30, false); } finally { if (keep) ctxStub.ellipse = keep; else delete ctxStub.ellipse; } if (xs.length !== 4 || !xs.every((v, i) => !i || v > xs[i - 1])) { console.log('  ', mi, xs.join()); return false; } }
    return G.PRICE_UNIT.cirkusz === '1 JEGY';
  });
  // ---- mosoda, szerviz, nyomozóiroda (ADR-0073) ----
  test('szolgáltatások: a mosoda kosara a ruhák színe, a szerviz döntése a látott baj, a nyomozóé az ujjlenyomat szerint jó; a gondolkodós lépés csak a második hiba után segít', () => {
    const seen = new Set(), prints = new Set(G.NYOM_KIK.map((k) => G.NYOM_KI[k].print)); if (prints.size !== G.NYOM_KIK.length) return false;
    for (let n = 0; n < 60; n++) {
      const m = G.bizOrder('mosoda', n), white = m.szin.every((c) => c === G.MOS_WHITE); if (m.db !== m.ruha.length || new Set(m.ruha).size !== m.db || (!white && m.szin.includes(G.MOS_WHITE)) || m.lep[1].ok[0] !== (white ? 'P_KFEHER' : 'P_KSZINES') || !m.lep[1].think) return false; seen.add('m' + white + m.db);
      const z = G.bizOrder('szerviz', n), S = G.SZERV[z.mi]; if (z.lep[0].ok[0] !== z.mi || z.lep[1].ok[0] !== (z.jo ? 'P_JAVIT' : 'P_CSERE') || !z.lep[1].think || (z.jo && z.lep[2].opts.includes(S.jo2)) || (z.mi === 'P_PLUSS' && !z.jo) || (z.jo ? z.lep[2].ok[0] !== S.fix || new Set(z.lep[2].opts).size !== 3 : z.lep[2].ok[0] !== 'P_KUKA' || z.lep[3].ok[0] !== z.mi)) return false; seen.add('s' + z.mi + z.jo);
      const y = G.bizOrder('nyomozo', n), L = y.lep[3]; if (L.ok[0] !== y.ki || !L.opts.includes(y.ki) || new Set(L.opts).size !== L.opts.length || L.opts.length < 3 || !L.think) return false; seen.add('n' + y.ki); seen.add('u' + y.ugy);
    } return ['mtrue1', 'mfalse1', 'mtrue3', 'mfalse3', ...G.NYOM_KIK.map((k) => 'n' + k), 'u0', 'u1', 'u2', 'u3', ...Object.keys(G.SZERV).flatMap((k) => ['s' + k + true, ...(k === 'P_PLUSS' ? [] : ['s' + k + false])])].every((k) => seen.has(k) || (console.log('  hiányzik', k), false));
  });
  test('hang: minden bolt minden gombjának és szerszámának van hangja, létező recepttel; a receptek rövidek, halkak, érvényesek', () => {
    const miss = new Set(), used = new Set(), see = (k) => { const q = G.soundOf(k); if (!q || !G.soundHas(q)) miss.add(k); else used.add(q); };
    for (const lv of [0, 1, 2]) { G.applyLearn({ sk: Object.fromEntries(['penztar', 'burgeres', 'cukraszda'].map((k) => [k, [lv, 0, 0]])) }); for (const id of [...ids, ...ids9]) for (const pm of id === 'fabrika' || id === 'konyves' ? [0, 1] : [0]) { G.applyBiz({ polc: [pm, [['FENYO', 'FZOLD'], ['LUFI', 'FPIROS'], ['CSIBE', 'FSARGA']]], konyv: [pm, [['MESE', 'CITROM', []], ['UJSAG', 'PIROS', []], ['ZENE', 'KEK', []]]] });
      for (let n = 0; n < 40; n++) { const o = G.learnOrder(G.bizOrder(id, n)), got = []; for (let i = 0; i < 30; i++) { const st = G.bizStage(o, got); st.opts.forEach(see); if (st.tool) see(st.tool); st.ok.forEach(see); if (st.end) break; got.push(st.ok[(n + i) % st.ok.length]); } } } }
    for (const t of Object.keys(G.KONYV_TYPE)) for (const [, L] of G.KONYV_ASK[t] || []) L.forEach((k) => see('KP_' + k)); for (const q of Object.values(G.PLAY_NEED)) see(q.give); ['BEHOZOM', 'FRISS', 'C5', 'C10', 'C20', 'C50', 'KESZ'].forEach(see); if (miss.size) { console.log('  hang nélkül:', [...miss].join()); return false; }
    const bad = Object.entries(G.SOUND).filter(([, L]) => !L.length || L.some((q) => q.length !== 6 || !['sine', 'triangle', 'square', 'sawtooth', 'zaj'].includes(q[0]) || !(q[1] >= 40 && q[2] >= 40 && q[1] < 8000 && q[2] < 8000) || !(q[3] >= 0 && q[4] > 0.01 && q[3] + q[4] <= 1.7) || !(q[5] > 0 && q[5] <= 0.6))).map((q) => q[0]); if (bad.length) console.log('  rossz recept:', bad.join()); return !bad.length && used.size > 50 && !G.soundOf('NINCSILYEN');
  });
  test('élethű hangok: mind elkészül, véges, ugyanaz marad, nem torzít, nem néma, végig szól, és gyorsan megvan; minden hivatkozott név létezik', () => {
    const bad = [], t0 = performance.now(); for (const k of Object.keys(G.VOICES)) { const B = G.voiceMake(k), n = B.length; let top = 0, end = 0, fin = true; B.forEach((v, i) => { if (!Number.isFinite(v)) fin = false; top = Math.max(top, Math.abs(v)); }); B.forEach((v, i) => { if (Math.abs(v) > top * 0.03) end = i; }); if (!fin || !(top > 0.05 && top <= 0.81) || Math.abs(B[n - 1]) > 0.001 || G.VOICES[k][0] > 3 || (n > 22050 && end < n * 0.55)) bad.push(k + ' ' + top.toFixed(2) + ' ' + (end / n).toFixed(2)); }
    const ms = performance.now() - t0, a = G.voiceMake('s_kutya'), b = G.voiceMake('s_kutya'); if (a.some((v, i) => v !== b[i])) bad.push('nem ugyanaz'); if (ms > 1500 * (process.env.CI ? 4 : 1)) bad.push(ms.toFixed(0) + ' ms');
    for (const q of [...Object.values(G.SOUND_BOOK), ...Object.values(G.SOUND_PET).flat(), ...Object.values(G.SOUND_CARE).filter(Boolean), ...Object.values(G.SOUND_KEY)]) if (!G.soundHas(q)) bad.push('nincs ' + q); const src = ['sound', 'shops', 'piac', 'bank', 'szolg', 'temak', 'temak2', 'tura', 'piacnap', 'szepit', 'playhouse', 'hair', 'game'].map((f) => require('fs').readFileSync(require('path').join(__dirname, '..', f + '.js'), 'utf8')).join('\n'); for (const m of src.matchAll(/soundPlay\('(\w+)'(?! \+)/g)) if (!G.soundHas(m[1])) bad.push('nincs ' + m[1]);
    if (bad.length) console.log('  ', bad.join(' | ')); return !bad.length;
  });
  test('hang a helyzet szerint: a beteg kutya szomorú, újra szól, amíg nem kap segítséget, gyógyultan boldog; a rendelőben a panasz szól; íráskor ceruza, utána a megírt dolog; a menhelyen az állat', () => {
    const L = G.snd.log, clear = () => { L.length = 0; for (const k of Object.keys(G.snd.last)) delete G.snd.last[k]; }, step = () => { clear(); pick(G.bizNow(P.shop).ok[0]); return L.slice(); }, go = (id, n) => { G.bizOwn[id] = n; clear(); goIn(id); return P.shop; }; G.soundSet(true); G.enterHouse(uh); G.applyLearn({}); G.applyBiz({});
    for (let n = 0; n < 4; n++) { const s = go('allatorvos', n), V = G.SOUND_PET[s.o.pet]; if (L.join() !== 'belep,' + V[0]) return false; clear(); G.setTime(G.time + 10); G.bizTick(); G.bizTick(); if (L.join() !== V[0]) return false; clear(); for (let i = 0; i < 6; i++) { G.setTime(G.time + 10); G.bizTick(); } if (L.join() !== V[0]) return false; if (step()[0] !== V[1]) return false; while (!G.bizNow(s).end) step(); clear(); G.setTime(G.time + 30); G.bizTick(); if (L.length) return false; if (step()[0] !== V[2]) return false; }
    const seen = new Set(); for (let n = 0; n < 14; n++) { const s = go('rendelo', n), c = s.o.care, w = c in G.SOUND_CARE ? G.SOUND_CARE[c] : 'nyog'; seen.add(L.join()); if (L.join() !== 'belep,' + (w || 'szia')) { console.log('  ', c, L.join()); return false; } if (step()[0] !== 'csipp') return false; } if (seen.size < 6) return false;
    const m = go('menhely', 0); if (L.join() !== 'belep,szia' || step()[0] !== G.soundOf(m.o.adopt)) return false; while (!G.bizNow(m).end) step(); if (!step().includes(G.soundOf(m.o.adopt))) return false;
    G.applyBiz({ konyves: 0 }); goIn('konyves'); pick('KG_KONYV'); pick('KT_MESE'); clear(); pick('KC_KEK'); if (L.join() !== 'filc') return false; clear(); pick('KP_CICA'); return L.join() === 'toll,miau';
  });
  test('egér: csak a játék vászna rejti el a mutatót, a lapok kis képei (szintén canvas) nem', () => {
    const css = require('fs').readFileSync(require('path').join(__dirname, '..', 'index.html'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, ''), rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter((m) => /cursor:\s*none|touch-action:\s*none/.test(m[2])).map((m) => m[1].trim()); return rules.includes('#game') && rules.every((r) => r.startsWith('#'));
  });
  test('hang: érkezés, lépés, hibás és jó válasz, érmék, fizetés, nyitás, kilépés; némítva semmi, és a némítás megmarad', () => {
    const L = G.snd.log, last = () => { const q = L.slice(); L.length = 0; return q.join(); }, clear = () => { L.length = 0; for (const k of Object.keys(G.snd.last)) delete G.snd.last[k]; }; G.soundSet(true); G.enterHouse(uh); G.applyLearn({}); clear(); at('burgeres'); G.onUse(); G.menuNav(-1); G.onUse(); if (last() !== 'vasarlas,nyitas,belep,szia') return false;
    G.bizOwn.burgeres = 2; clear(); goIn('burgeres'); if (last() !== 'belep,szia') return false; clear(); pick('TETO'); if (last() !== 'hibas') return false; clear(); pick('ALJA'); if (last() !== 'puff') return false; while (!G.bizNow(P.shop).end) { clear(); pick(G.bizNow(P.shop).ok[0]); } clear(); pick('AD'); if (last() !== 'atad,ermek' || !P.shop.cash) return false; const c = P.shop.cash, no = c.nums.find((k) => k !== 'N' + c.sum); clear(); pick(no); if (last() !== 'hibas') return false; clear(); pick('N' + c.sum); if (last() !== 'gep,jo,penz,nyam') return false;
    clear(); const V = G.bizView(G.W, G.H, 1); G.handleTap(V.snd.x + 9, V.snd.y + 9); if (G.snd.on || lsStore['cica.hang'] !== '0' || !P.shop) return false; clear(); goIn('burgeres'); pick('ALJA'); if (last()) return false; G.soundLoad(); if (G.snd.on) return false; listeners.keydown({ key: 'n', preventDefault() {} }); if (!G.snd.on || !P.shop) return false; clear(); G.handleTap(V.exit.x + 5, V.exit.y + 5); return !P.shop && last() === 'ajto';
  });
  test('hang: a böngésző hangkeltőjével minden recept lejátszható; hangkeltő nélkül és hibánál sem áll meg a játék', () => {
    let n = 0, ok = true; const par = () => ({ value: 1, setValueAtTime(v, t) { if (!(v > 0) || !(t >= 0)) ok = false; }, exponentialRampToValueAtTime(v, t) { if (!(v > 0) || !(t >= 0)) ok = false; } }), node = () => ({ connect() {}, start() { n++; }, stop() {}, gain: par(), frequency: par(), Q: par(), playbackRate: par() });
    class A { constructor() { this.currentTime = 1; this.sampleRate = 100; this.state = 'suspended'; this.destination = {}; } resume() { this.state = 'running'; return Promise.resolve(); } createGain() { return node(); } createOscillator() { return node(); } createBufferSource() { return node(); } createBiquadFilter() { return node(); } createBuffer(c, l) { return { getChannelData: () => new Float32Array(l) }; } }
    const S = G.snd; try { G.soundWake(); if (S.ctx) return false; window.AudioContext = A; G.soundWake(); for (const k of Object.keys(S.last)) delete S.last[k]; for (const k of Object.keys(G.SOUND)) { const was = n; G.soundPlay(k); if (n - was !== G.SOUND[k].length) ok = false; } for (const k of Object.keys(G.VOICES)) { const was = n; G.soundPlay(k); if (n - was !== 1) ok = false; } const one = S.buf.jo; delete S.last.jo; G.soundPlay('jo'); if (!one || S.buf.jo !== one) ok = false; S.ctx.createGain = S.ctx.createBufferSource = () => { throw new Error('x'); }; delete S.last.jo; delete S.last.unnep; G.soundPlay('jo'); G.soundPlay('unnep'); } finally { delete window.AudioContext; S.ctx = null; S.out = null; } return ok;
  });
  test('fizetés képpel: minden összegnél és szinten látszik az ár, az adott pénz és a visszajáró; minden szám ≥ 11 px, a táblán belül, a gombokat nem takarja; mondat nincs', () => {
    const old = [window.innerWidth, window.innerHeight], mt = ctxStub.measureText, ft = ctxStub.fillText, px = () => +(/(\d+(?:\.\d+)?)px/.exec(ctxStub.font) || [0, 0])[1]; const err = new Set(); G.applyBiz({ pizzeria: 2 }); G.enterHouse(uh);
    try { ctxStub.measureText = (t) => ({ width: String(t).length * px() * 0.58 }); for (const [w, h] of [[568, 320], [667, 375], [844, 390], [1280, 720]]) { window.innerWidth = w; window.innerHeight = h; G.setTouchMode(w < 900); G.resize();
      for (const lv of [0, 1, 2]) for (let pay = 10; pay <= 100; pay += 5) { G.applyLearn({ sk: { penztar: [lv, 0, 0] } }); goIn('pizzeria'); const s = P.shop, c = s.cash = { ...G.cashNew(pay, 2), food: '' }; s.miss = 0;
        for (let i = 0; i < 25 && s.doneT === -Infinity; i++) { const V = G.bizView(w, h, G.bizNow(s).opts.length), B = V.pay, T = []; if (B.y + B.h > V.btn[0].y || B.x + B.w > w || B.y < V.exit.y + V.exit.h || V.head.x < V.snd.x + V.snd.w || V.snd.x < V.exit.x + V.exit.w) err.add(`tábla ${w}`); for (const miss of [0, 2]) { s.miss = miss; ctxStub.fillText = (t, x, y) => { t = String(t); T.push(t); if (/\d/.test(t) && px() < 11) err.add(`kicsi ${t} ${px()} ${w}`); if (/\d/.test(t) && (x < B.x || x > B.x + B.w || y < B.y || y > B.y + B.h)) err.add(`kint ${t} ${w}`); if (/[A-ZÁÉÍÓÖŐÚÜŰ]{3}/.test(t)) err.add('mondat ' + t); }; G.drawCash(s, B, false); ctxStub.fillText = ft; } s.miss = 0;
          if (c.kind === 'szamol' ? T.includes(`${pay} Ft`) || !T.includes('? Ft') : !T.includes(`${pay} Ft`)) err.add('ár ' + c.kind); if (c.kind === 'vissza' && !T.includes(`${c.given} Ft`)) err.add('adott'); P.shop.t0 = G.time - 5; G.drawBizScene(); pick(G.bizNow(s).ok[0]); } if (!(s.doneT > -Infinity)) err.add('nem ért véget'); }
      for (const pay of [10, 95, 240, 1235, 5000, 50000]) { const T = []; ctxStub.fillText = (t) => { T.push(String(t)); if (/\d/.test(t) && px() < 11) err.add(`fizetség kicsi ${t} ${px()}`); }; G.drawPaid({ pay }, G.bizView(w, h, 1).done); ctxStub.fillText = ft; if (!T.includes(`+${pay} Ft`)) err.add('fizetség'); } }
    } finally { ctxStub.measureText = mt; ctxStub.fillText = ft; G.setTouchMode(false); window.innerWidth = old[0]; window.innerHeight = old[1]; G.resize(); } if (err.size) console.log('  ', [...err].slice(0, 12).join(' | ')); return !err.size;
  });
  // ---- szépítés (ADR-0069) ----
  const allOn = () => { const f = (tab, sh) => Object.fromEntries(Object.keys(tab).map((k) => [k, [k === 'fal' && sh ? 0 : 1, (tab[k].styles || 1) - 1]])); return { sor: f(G.SZEP_ROW), bolt: Object.fromEntries(all.map((k) => [k, f(G.SZEP_SHOP, true)])) }; };
  const mkEl = () => { const e = { style: {}, kids: [], appendChild(c) { e.kids.push(c); }, set textContent(t) { e.txt = t; e.kids.length = 0; }, get textContent() { return e.txt || ''; }, focus() { global.document.activeElement = e; }, blur() { global.document.activeElement = null; }, scrollTop: 0 }; return e; };
  const withSzep = (fn) => { const doc = global.document, ui = { ...G.szepUi }; global.document = { ...doc, createElement: mkEl, activeElement: null }; Object.assign(G.szepUi, { panel: mkEl(), body: mkEl(), title: mkEl(), on: false, tab: 0 }); try { return fn(); } finally { global.document = doc; Object.assign(G.szepUi, ui, { on: false }); } };
  const rkey = (k) => listeners.keydown({ key: k, preventDefault() {} }), flat = (e) => [e, ...(e.kids || []).flatMap(flat)], btnOf = (t) => flat(G.szepUi.body).filter((e) => e.onclick && e.txt === t);
  // ---- PIACNAP (ADR-0077) ----
  const withNap = (fn) => { const doc = global.document, ui = { ...G.napUi }; global.document = { ...doc, createElement: mkEl, activeElement: null }; Object.assign(G.napUi, { panel: mkEl(), body: mkEl(), title: mkEl(), on: false }); G.leaveBiz(); G.applyBiz({}); G.applyNap(null); G.enterHouse(uh); try { return fn(); } finally { global.document = doc; Object.assign(G.napUi, ui, { on: false }); G.applyNap(null); } };
  const napEls = () => flat(G.napUi.body), napGo = (id, ev) => { const e = G.napUi.L.find((q) => q.nap === id); if (!e) throw new Error('nincs gomb: ' + id); now += 500; e.onclick(ev); }, napEnd = () => { while (G.napS.ask.length) G.napAnswer(G.napS.ask[0].ok[0]); };
  test('piacnap: négynaponként mind a négy fajta nap; minden ár a beszerzési fölött; olcsón több, drágán kevesebb vevő; minden napon van, amit keresnek', () => {
    for (let b = 0; b < 40; b += 4) if (new Set([0, 1, 2, 3].map((i) => G.napKind(b + i))).size !== 4) return false; for (let n = 0; n < 40; n++) if (G.napKind(n) === G.napKind(n + 1)) return false;
    for (let g = 0; g < G.NAP_ARU.length; g++) { if (!(G.napPrice(g, 0) > G.NAP_ARU[g].cost && G.napPrice(g, 1) > G.napPrice(g, 0) && G.napPrice(g, 2) > G.napPrice(g, 1))) return false; for (let k = 0; k < 4; k++) { const w = [0, 1, 2].map((l) => G.napWant(k, g, l)); if (G.NAP_KIND[k].kell[g] ? !(w[0] > w[1] && w[1] > w[2]) : w.some((v) => v)) return false; } }
    return G.NAP_KIND.every((k) => k.kell.length === G.NAP_ARU.length && k.kell.some((v) => v >= 5));
  });
  test('piacnap: a vevők sora pontosan annyit vesz, amennyi kell és van; az „elfogyott” az utolsó darab után jön; 3000 véletlen nap: a pénz pontos, a nap sosem veszteséges', () => {
    let r = 7; const rnd = (n) => (r = (r * 48271) % 2147483647) % n; try { for (let t = 0; t < 3000; t++) {
      G.applyNap({ n: rnd(50), st: G.NAP_ARU.map(() => rnd(4)) }); P.money = rnd(900); G.napNew(); const S = G.napS, m0 = P.money, was = G.nap.st.slice(), n0 = G.nap.n;
      for (let i = 0; i < 30; i++) { const g = rnd(6); if (!G.napWhy(g)) S.buy[g]++; } if (S.buy.some((b, g) => b + was[g] > G.NAP_ONE) || S.buy.reduce((a, b) => a + b) + was.reduce((a, b) => a + b) > G.NAP_CAP) return false; S.lv = S.lv.map(() => rnd(3)); const buy = S.buy.slice(); if (!G.napOpenStand()) return false;
      const cost = buy.reduce((a, b, g) => a + b * G.NAP_ARU[g].cost, 0); if (cost > Math.min(500, m0) || S.cost !== cost) return false; if (S.ph === 'elad' && P.money !== m0 - cost) return false;
      while (S.ph === 'elad') { const c = S.q[S.i], g = c.g; if (c.why === 'nincs' ? S.had[g] : c.why === 'elfogyott' ? G.nap.st[g] : !c.why && G.nap.st[g] < c.n) return false; if (!c.why && (G.napServe((g + 1) % 6) || G.napServe(-1))) return false; if (c.why && G.napServe(g)) return false; if (!G.napServe(c.why ? -1 : g)) return false; }
      const inc = S.sold.reduce((a, n, g) => a + n * G.napPrice(g, S.lv[g]), 0), left = G.nap.st.reduce((a, n, g) => a + n * G.NAP_ARU[g].cost, 0), before = was.reduce((a, n, g) => a + n * G.NAP_ARU[g].cost, 0); if (P.money !== m0 - cost + inc || S.inc !== inc || P.money + left < m0 + before || G.nap.n !== n0 + 1) return false;
      for (let g = 0; g < 6; g++) if (S.sold[g] !== Math.min(S.had[g], G.napWant(S.kind, g, S.lv[g])) || G.nap.st[g] !== S.had[g] - S.sold[g]) return false;
      for (const a of S.ask) { const ids = a.opts.map((o) => o.id); if (!a.ok.length || a.ok.some((i) => !ids.includes(i))) return false; } if (S.cost && S.inc < S.cost && !G.nap.st.some((n) => n)) return false; if (S.ask.some((a) => a.opts.length < 2)) return false; napEnd(); const tip = G.napTips(); if (!tip.length || tip.length > 3 || /⭐/.test(tip[0]) && G.nap.st.some((n) => n)) return false;
    } return true; } finally { G.applyNap(null); }
  });
  test('piacnap: a 🎪 gomb és a V nyitja, az Esc zárja; a nyitó koppintás nem vesz; végigjátszva a gombokkal; a félbehagyott nap folytatódik; nyitva a játék áll', () => withNap(() => {
    P.money = 1000; const B = G.napBtn(); G.handleTap(B.x + 5, B.y + 5); if (!G.napOpen()) return false; napGo('plusz:0', { detail: 1 }); if (G.napS.buy[0]) return false; G.napUi.panel.armed = true; napGo('arak'); if (G.napS.ph !== 'terv' || !G.napS.msg) return false;
    for (let i = 0; i < 4; i++) napGo('plusz:0', { detail: 1 }); napGo('minusz:0'); napGo('plusz:5'); if (G.napS.buy.join() !== '3,0,0,0,0,1' || P.money !== 1000) return false; const x0 = P.ix; listeners.keydown({ key: 'ArrowRight', preventDefault() {} }); for (let i = 0; i < 3; i++) { now += 40; rafCb(now); } listeners.keyup({ key: 'ArrowRight' }); if (P.ix !== x0) return false;
    napGo('arak'); napGo('nyit'); if (G.napS.ph !== 'ar' || !/ÁRAT/.test(G.napS.msg)) return false; napGo('ar:0:1'); napGo('ar:5:0'); rkey('Escape'); if (G.napOpen()) return false; rkey('v'); if (!G.napOpen() || G.napS.lv[0] !== 1) return false; napGo('nyit'); if (G.napS.ph !== 'elad' || P.money !== 1000 - 110) return false;
    G.napUi.L[0].blur(); G.napUi.L.find((q) => q.nap === 'ad:5').focus(); napGo('ad:5'); if (G.napS.i || !/EZT KÉRI/.test(G.napS.msg)) return false; napGo('ad:0'); if (G.napS.i !== 1 || P.money !== 890 + 80) return false; napGo('gyors'); if (G.napS.ph !== 'este' || P.money !== 890 + 120 || G.nap.st.join() !== '0,0,0,0,0,1') return false;
    napGo('valasz:5'); if (G.napS.ask[0].k !== 'top' || !G.napS.msg || napEls().some((e) => /❓/.test(e.txt))) return false; napGo('valasz:0'); napGo('valasz:0'); if (G.napS.ask[0].k !== 'penz') return false; napGo('valasz:1'); if (G.napS.ask[0].k !== 'tobb' || !napEls().some((e) => e.txt === '🥤 ❓') || !napEls().some((e) => e.txt === '☂️ MARADT: 1')) return false; napGo('valasz:0'); if (G.napS.ask.length || !napEls().some((e) => /LIMONÁDÉ: ELFOGYOTT/.test(e.txt)) || !napEls().some((e) => /ESERNYŐ: ILYEN NAPON/.test(e.txt))) return false;
    const bag = G.bagSections().find((q) => q.k === 'nap'); if (!bag || bag.things.length !== 1 || bag.things[0].label !== 'ESERNYŐ') return false; napGo('ujnap'); return G.napS.ph === 'terv' && G.napS.kind === G.napKind(1) && G.nap.n === 1;
  }) === true);
  test('piacnap: mentés oda-vissza (helyi, fiók); sérült adat tisztul; állapotváltáskor a lap bezárul; pénz nélkül nem vehet; közben elfogyott pénznél nem megy mínuszba; boltban nem nyílik', () => withNap(() => {
    G.applyNap({ n: 5, st: [1, 2, 0, 0, 3, 0] }); P.money = 300; const pr = JSON.parse(JSON.stringify(G.buildProgress())); if (JSON.stringify(pr.nap) !== '{"n":5,"st":[1,2,0,0,3,0]}') return false; G.openNap(); if (!G.napOpen()) return false; G.applyProgress({}); if (G.napOpen() || G.nap.n || G.napS) return false; G.applyProgress(pr); if (G.nap.st.join() !== '1,2,0,0,3,0') return false;
    for (const bad of [5, 'x', [], { n: -1, st: 'a' }, { n: 1.5, st: [-3, 'a', null, NaN, {}, 2.5] }]) { G.applyNap(bad); if (G.nap.n || G.nap.st.join() !== '0,0,0,0,0,0') return false; } G.applyNap({ st: [99, 99, 99, 99, 99, 99, 99] }); if (G.nap.st.join() !== '10,10,0,0,0,0') return false;
    G.applyNap(null); P.money = 10; G.openNap(); napGo('plusz:0'); if (G.napS.buy[0]) return false; napGo('arak'); if (!/GYŰJTS/.test(G.napS.msg)) return false; P.money = 100; napGo('plusz:0'); napGo('arak'); napGo('ar:0:0'); P.money = 5; napGo('nyit'); if (P.money !== 5 || G.napS.ph !== 'terv' || G.nap.st[0]) return false; P.money = 500; napGo('plusz:5'); napGo('plusz:5'); G.closeNap(); P.money = 60; G.openNap(); if (G.napS.buy.some((v) => v) || !/KEVESEBB/.test(G.napS.msg) || napEls().some((e) => /-\d/.test(e.txt))) return false; napGo('plusz:5'); napGo('arak'); napGo('ar:5:0'); G.napUi.L.find((q) => q.nap === 'nyit').focus(); napGo('nyit'); if (G.napS.ph !== 'elad' || global.document.activeElement.nap !== G.napUi.L[1].nap) return false; G.closeNap(); goIn('pizzeria'); return !G.openNap();
  }) === true);
  test('piacnap: az új mentés (saves-0.76.json) betöltődik, a régiekből (nap nélkül) üres stand lesz', () => {
    const f = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'saves-0.76.json'), 'utf8')); try { Object.assign(lsStore, f); G.loadEconomy(); if (JSON.stringify(G.packNap()) !== f['cica.piacnap'] || G.cheatSig(G.packBiz()) !== G.cheatSig(JSON.parse(f['cica.shops']))) return false; delete lsStore['cica.piacnap']; G.loadEconomy(); return G.nap.n === 0 && !G.nap.st.some((v) => v); } finally { G.applyNap(null); G.applyTura(null); }
  });
  test('piacnap: a 🎪 gomb minden képernyőn a képen belül van, és nem takarja a 🎨 gombot, az E gombot és a táskát', () => {
    const old = [window.innerWidth, window.innerHeight]; G.leaveBiz(); G.enterHouse(uh); let ok = true; try { for (const [w, h] of [[568, 320], [667, 375], [1280, 720]]) { window.innerWidth = w; window.innerHeight = h; G.setTouchMode(w < 900); G.resize(); G.drawInterior(); const q = G.napBtn(), s = G.szepBtn(); if (q.x < 0 || q.x + q.w > w || q.y < 50 || q.y + q.h > s.y || q.h < 44) ok = false; } } finally { G.setTouchMode(false); window.innerWidth = old[0]; window.innerHeight = old[1]; G.resize(); } return ok;
  });
  // ---- KISZÁLLÍTÁS (ADR-0078) ----
  const futRows = World.townsOnIsland().map((t) => World.housesIn(t.x, t.y, t.r + 300).find((h) => h.type === 'uzlet' && h.town.rx === t.rx && h.town.ry === t.ry)), futIds = ['cukraszda', 'pizzeria', 'viragbolt'];
  const withFut = (fn, h = uh) => { const doc = global.document, ui = { ...G.futUi }, was = { ...lsStore }, moved = [...G.movedVehicles]; global.document = { ...doc, createElement: mkEl, activeElement: null }; Object.assign(G.futUi, { panel: mkEl(), body: mkEl(), title: mkEl(), on: false }); G.leaveBiz(); P.riding = null; G.applyBiz({}); G.applyFut(null); G.enterHouse(h); futIds.forEach((k, i) => { G.bizOwn[k] = i; }); G.futLast = -1e9;
    try { return fn(); } finally { global.document = doc; Object.assign(G.futUi, ui, { on: false }); G.applyFut(null); P.riding = null; G.movedVehicles.clear(); for (const [k, v] of moved) G.movedVehicles.set(k, v); for (const k of Object.keys(lsStore)) delete lsStore[k]; Object.assign(lsStore, was); G.applyBiz({}); G.enterHouse(uh); } };
  const futEls = () => flat(G.futUi.body).map((e) => e.txt || '').join('|'), futGo = (id, ev) => { const e = G.futUi.L.find((q) => q.fut === id); if (!e) throw new Error('nincs gomb: ' + id); now += 500; e.onclick(ev); }, futAt = (q, dy = 30) => { const d = G.futHouse(G.futK.k, q.h).door; P.x = d.x; P.y = d.y + dy; if (P.riding) { P.riding.x = P.x; P.riding.y = P.y; } G.futLast = -1e9; };
  test('kiszállítás: minden településen minden kör érvényes: különböző, létező címek, saját boltok, van, amikor minden befér, és van, amikor választani kell; ugyanaz a kör mindig ugyanaz', () => {
    const fits = new Set(); for (const h of futRows) { const k = G.rowKey(h); for (let n = 0; n < 40; n++) { const L = G.futOrders(k, n, futIds), sum = L.reduce((a, q) => a + q.s, 0); if (L.length < 2 || L.length > 3 || new Set(L.map((q) => q.h)).size !== L.length || L.some((q) => !G.futHouse(k, q.h) || G.futHouse(k, q.h).type === 'uzlet' || !futIds.includes(q.id) || q.s < 1 || q.s > 4)) return false; if (JSON.stringify(L) !== JSON.stringify(G.futOrders(k, n, futIds))) return false; if (!L.some((a, i) => L.some((b, j) => i < j && a.s + b.s <= G.FUT_SPACE))) return false; fits.add(sum <= G.FUT_SPACE); }
      const R = G.futRace(k); if (R.length !== 3 || new Set(R.map((q) => q.h)).size !== 3) return false; if (G.futOrders(k, 1, []).length) return false; } return fits.size === 2 && G.futPay(4) > G.futPay(1);
  });
  test('kiszállítás: a legrövidebb sorrend tényleg a legrövidebb, ugyanazokból a címekből áll; a World házai nem változnak', () => {
    const snap = () => JSON.stringify(futRows.map((h) => G.futTown(G.rowKey(h)).hs)), s0 = snap(); for (const h of futRows) { const k = G.rowKey(h); for (let n = 0; n < 14; n++) { const L = G.futOrders(k, n, futIds), b = G.futBest(k, L), P6 = G.futPerms(L); if (P6.length !== (L.length === 3 ? 6 : 2) || P6.some((p) => G.futLen(k, p) < G.futLen(k, b) - 0.02) || b.some((q) => !L.includes(q)) || new Set(b).size !== L.length) return false; } } return snap() === s0;
  });
  test('kiszállítás: minden településen minden cím ajtajához oda lehet állni a furgonnal, és a BOLTSOR előtt van hely neki', () => {
    const bad = []; for (const h of futRows) { if (!G.vehicleSpotNear(h)) bad.push('hely ' + h.town.name); for (const q of G.futTown(G.rowKey(h)).hs) { let ok = false; for (let a = 0; a < 24 && !ok; a++) for (const d of [60, 90, 120, 145]) { const x = q.door.x + Math.cos(a * Math.PI / 12) * d, y = q.door.y + Math.sin(a * Math.PI / 12) * d; if (!G.blockedAt(x, y, 40) && !World.inWater(x, y, 30)) { ok = true; break; } } if (!ok) bad.push(h.town.name + ' ' + q.type); } } if (bad.length) console.log('  ', bad.join(' | ')); return !bad.length;
  });
  test('kiszállítás: a 🚚 gomb és a K nyit, az Esc zár; a nyitó koppintás nem pakol; ami nem fér be, nem megy be; csak teljes útvonallal indul; a furgonban ülsz a BOLTSOR előtt', () => withFut(() => {
    G.applyFut({ n: 2 }); const B = G.futBtn(); G.handleTap(B.x + 5, B.y + 5); if (!G.futOpen() || G.futS.L.map((q) => q.s).join() !== '2,3,4') return false; futGo('csomag:0', { detail: 1 }); if (G.futS.in.length) return false; G.futUi.panel.armed = true; futGo('utvonal'); if (G.futS.ph !== 'rend' || !G.futS.msg) return false;
    futGo('csomag:1', { detail: 1 }); futGo('csomag:2'); if (G.futS.in.join() !== '1' || !/3 HELY VAN, DE EHHEZ 4 KELL/.test(G.futS.msg)) return false; futGo('csomag:1'); futGo('csomag:2'); futGo('csomag:0'); if (G.futS.in.join() !== '2,0') return false; futGo('csomag:1'); if (!/TELE VAN/.test(G.futS.msg)) return false; rkey('Escape'); if (G.futOpen()) return false; rkey('k'); if (!G.futOpen() || G.futS.in.join() !== '2,0') return false;
    futGo('utvonal'); futGo('indul'); if (G.futK || !/MINDEN HÁZRA/.test(G.futS.msg)) return false; futGo('cel:0'); futGo('cel:2'); futGo('cel:0'); futGo('cel:0'); if (G.futS.ut.join() !== '2,0' || !/🐾/.test(futEls())) return false; const L = G.futS.L, r = P.inHouse.house; futGo('indul');
    return !G.futOpen() && !P.inHouse && P.riding && P.riding.id === G.FUT_VAN && P.riding.model === 'busz' && Math.hypot(P.x - r.door.x, P.y - r.door.y) < 500 && G.futK.L.length === 2 && G.futK.L[0] === L[2] && G.futK.L[1] === L[0];
  }) === true);
  test('kiszállítás: az E az ajtónál átad (nem lép be, nem száll ki), fizet, a dupla E nem csinál mást; más sorrendben is lehet; a végén a furgon hazamegy, jön az esti lap, és a kör száma nő', () => withFut(() => {
    G.applyFut({ n: 1 }); P.money = 100; G.openFut(); [0, 1, 2].forEach((i) => futGo('csomag:' + i)); futGo('utvonal'); [0, 1, 2].forEach((i) => futGo('cel:' + i)); futGo('indul'); const [a, b, c] = G.futK.L; P.x += 5000; if (G.futNear() || G.futUse()) return false; futAt(b, 60); if (G.futNear() !== b || G.helpNow().k !== 'csomag') return false; G.onUse(); if (P.money !== 100 + G.futPay(b.s) || !P.riding || P.inHouse || G.futK.L.join() !== [a, c].join()) return false; G.onUse(); if (!P.riding || P.inHouse) return false;
    G.player.riding = null; futAt(a, 20); P.holding = 'maci'; G.onUse(); if (P.holding !== 'maci' || P.inHouse || G.futK.L.length !== 1) return false; P.holding = ''; P.riding = { ...G.movedVehicles.get(G.FUT_VAN), id: G.FUT_VAN, a: 0, kind: 'auto', speed: 200 }; futAt(c, 60); G.onUse();
    if (G.futK || P.riding || G.movedVehicles.has(G.FUT_VAN) || !G.futOpen() || G.futS.ph !== 'este' || G.fut.n !== 2 || P.money !== 100 + [a, b, c].reduce((s, q) => s + G.futPay(q.s), 0) || G.futS.L.map((q) => q.h).join() !== [b.h, a.h, c.h].join() || !/🐾/.test(futEls())) return false; futGo('kesz'); return !G.futOpen() && !G.openFut();
  }) === true);
  test('kiszállítás: saját autóval is megy: a BOLTSOR elé áll, és a végén a tiéd marad', () => withFut(() => {
    G.setVehicleMoved('own:7', { x: 10, y: 20, angle: 0, speed: 0, kind: 'auto', color: '#ff00aa', model: 'kupe' }); G.applyFut({ n: 0 }); G.openFut(); futGo('csomag:0'); futGo('utvonal'); futGo('auto:own:7'); futGo('cel:0'); futGo('indul'); if (!P.riding || P.riding.id !== 'own:7' || P.riding.model !== 'kupe' || G.movedVehicles.has(G.FUT_VAN)) return false; futAt(G.futK.L[0], 60); G.onUse(); return G.futS.ph === 'este' && P.riding && P.riding.id === 'own:7' && P.riding.speed === 0 && G.movedVehicles.has('own:7');
  }) === true);
  test('kiszállítás: a félbehagyott kör mentődik (helyi, fiók), a csarnokban folytatható vagy abbahagyható; másik állás betöltésekor a furgon eltűnik; sérült mentés tisztul', () => withFut(() => {
    G.applyFut({ n: 1 }); G.openFut(); [0, 1, 2].forEach((i) => futGo('csomag:' + i)); futGo('utvonal'); [0, 1, 2].forEach((i) => futGo('cel:' + i)); futGo('indul'); futAt(G.futK.L[0]); G.onUse(); const s = JSON.stringify(G.packFut()), pr = JSON.parse(JSON.stringify(G.buildProgress())); if (lsStore['cica.szallit'] !== s || JSON.stringify(pr.fut) !== s) return false;
    G.applyProgress({}); if (G.futK || G.fut.n) return false; G.futTick(0.1); if (P.riding || G.movedVehicles.has(G.FUT_VAN)) return false; G.applyProgress(pr); if (JSON.stringify(G.packFut()) !== s || G.futK.L.length !== 2 || G.futK.inc !== pr.fut.kor.d.reduce((a, q) => a + G.futPay(q[2]), 0)) return false;
    G.enterHouse(uh); G.openFut(); if (G.futS.ph !== 'kozben') return false; futGo('folytat'); if (!P.riding || P.riding.id !== G.FUT_VAN || G.futK.L.length !== 2) return false; G.player.riding = null; G.enterHouse(futRows.find((h) => h !== uh)); G.openFut(); if (G.futUi.L.some((e) => e.fut === 'folytat')) return false; futGo('eleg'); if (G.futK || G.movedVehicles.has(G.FUT_VAN) || G.fut.n !== 2) return false; G.closeFut();
    const k = G.rowKey(uh), hs = G.futTown(k).hs, q = ['pizzeria', hs[0].seed, 2]; for (const kor of [5, { k: '9,9', L: [q] }, { k, L: [] }, { k, L: 'x' }, { k, L: [['nincs', hs[0].seed, 2]] }, { k, L: [['pizzeria', 1, 2]] }, { k, L: [['pizzeria', hs[0].seed, 9]] }, { k, L: [['pizzeria', hs[0].seed, 4], ['pizzeria', hs[1].seed, 4]] }]) { G.applyFut({ n: -1, rec: { x: 5, [k]: -3, '0,1': 1.5 }, kor }); if (G.futK || G.fut.n || Object.keys(G.fut.rec).length) return false; }
    G.applyFut({ kor: { k, L: [q, q], d: [q] } }); return G.futK.L.length === 1 && !G.futK.d.length;
  }) === true);
  test('kiszállítás: futam bolt nélkül is; az óra az első mozdulattól jár, nyitott lapnál áll; címenként fizet; csak a jobb idő írja át a rekordot, településenként külön', () => withFut(() => {
    for (const k of futIds) delete G.bizOwn[k]; P.money = 50; const k = G.rowKey(uh), run = (t) => { G.leaveBiz(); P.riding = null; G.enterHouse(uh); if (!G.openFut()) throw new Error('nem nyílt'); futGo('futam'); [0, 1, 2].forEach((i) => futGo('cel:' + i)); futGo('indul'); if (!G.futK.f) throw new Error('nem futam'); G.futTick(3); if (G.futK.t) throw new Error('korán indult'); P.x += 50; G.futTick(t); if (G.packFut().kor) throw new Error('mentett futam'); for (let i = 0; i < 3; i++) { futAt(G.futK.L[0], 60); G.onUse(); } const S = G.futS, T = futEls(); futGo('kesz'); return [S.t, S.old, T]; };
    G.openFut(); if (!/ELŐBB NYISS EGY BOLTOT/.test(futEls())) return false; G.closeFut(); const a = run(40), b = run(45), c = run(38.52); return a[0] === 400 && !a[1] && /ELSŐ REKORDOD/.test(a[2]) && b[1] === 400 && /PRÓBÁLD/.test(b[2]) && c[0] === 385 && /ÚJ REKORD/.test(c[2]) && G.fut.rec[k] === 385 && Object.keys(G.fut.rec).length === 1 && P.money === 50 + 9 * G.futPay(1) && /\+180 Ft/.test(a[2]) && G.fut.n === 0;
  }) === true);
  test('kiszállítás: a futam rajthelye minden településen mindig ugyanaz (saját autóval egymás után, odaparkolt járművekkel, hóemberrel is), szabad, és onnan mozdulat nélkül nem adható át csomag', () => {
    const bad = []; for (const h of futRows) withFut(() => {
      const start = (veh) => { G.leaveBiz(); P.riding = null; G.applyFut(null); G.enterHouse(h); G.openFut(); futGo('futam'); if (veh) futGo('auto:' + veh); [0, 1, 2].forEach((i) => futGo('cel:' + i)); futGo('indul'); if (G.futNear()) bad.push('rajtnál átadható ' + h.town.name); return [P.x, P.y].join(); }, car = (id, x, y) => G.setVehicleMoved(id, { x, y, angle: 0, speed: 0, kind: 'auto', color: '#ff00aa', model: 'kupe' });
      const a = start(), [x, y] = a.split(',').map(Number); car('own:1', x + 20, y); const L = [start(), start('own:1'), start('own:1')]; car('own:2', x, y); car('own:3', x + 60, y + 30); L.push(start('own:1')); const m = G.movedVehicles.get('own:2'); if (Math.hypot(m.x - x, m.y - y) < 130) bad.push('rajta áll ' + h.town.name);
      const sm = G.snowmen.slice(); try { G.setWorldClock(() => 1590); G.snowmen.push({ x, y, s: 3, year: 0 }); if (!G.blockedAt(x, y, 40)) bad.push('a hóember nem él ' + h.town.name); L.push(start()); } finally { G.setWorldClock(() => Date.now() / 1000); G.snowmen.length = 0; G.snowmen.push(...sm); } if (L.some((q) => q !== a)) bad.push(h.town.name + ' ' + a + ' ≠ ' + L.join(' '));
    }, h); if (bad.length) console.log('  ', bad.slice(0, 6).join(' | ')); return !bad.length;
  });
  test('kiszállítás: nyitott lapnál a játék és a futam órája áll; másik lap nem nyílik fölé', () => withFut(() => {
    G.openFut(); futGo('futam'); [0, 1, 2].forEach((i) => futGo('cel:' + i)); futGo('indul'); P.riding.x += 50; now += 40; rafCb(now); now += 40; rafCb(now); const t = G.futK.t; if (!(t > 0)) return false; G.futUi.on = true; for (let i = 0; i < 5; i++) { now += 40; rafCb(now); } const same = G.futK.t === t; G.openNap(); G.openBag(); G.openSzep(); const none = !G.napOpen() && !G.bagOpen() && !G.szepOpen(); G.futUi.on = false; return same && none;
  }) === true);
  test('kiszállítás: az új mentés (saves-0.77.json) betöltődik a félbehagyott körrel és a rekordokkal; a régiekből üres', () => {
    const f = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'saves-0.77.json'), 'utf8')); try { Object.assign(lsStore, f); G.loadEconomy(); if (JSON.stringify(G.packFut()) !== f['cica.szallit'] || G.futK.L.length !== 2 || G.futK.d.length !== 1) return false; delete lsStore['cica.szallit']; G.loadEconomy(); return !G.futK && G.fut.n === 0; } finally { G.applyFut(null); G.applyNap(null); G.applyTura(null); }
  });
  test('kiszállítás: a térképen minden településen és képernyőn a képen belül vannak és nem érnek össze a házak gombjai; a 🚚 gomb és az alsó csík nem takar mást', () => {
    const err = new Set(); for (const h of futRows) { const k = G.rowKey(h); for (const [w, hh] of [[492, 128], [591, 183], [620, 300]]) for (let n = 0; n < 15; n++) { const L = n === 14 ? G.futRace(k) : G.futOrders(k, n, futIds), p = G.futView(k, L, w, hh).pts; p.forEach((a, i) => { if (!(a.bx >= 23 && a.by >= 23 && a.bx <= w - 23 && a.by <= hh - 23)) err.add('kint ' + k); for (let j = 0; j < i; j++) if (Math.hypot(a.bx - p[j].bx, a.by - p[j].by) < 44) err.add(`összeér ${k} ${w} ${n}`); }); } }
    const old = [window.innerWidth, window.innerHeight]; G.leaveBiz(); G.enterHouse(uh); try { for (const [w, h] of [[568, 320], [667, 375], [1280, 720]]) { window.innerWidth = w; window.innerHeight = h; G.setTouchMode(w < 900); G.resize(); G.drawInterior(); const q = G.futBtn(), s = G.napBtn(), hit = q.x < s.x + s.w && s.x < q.x + q.w && q.y < s.y + s.h && s.y < q.y + q.h, b = G.futBar(); if (hit || q.x < 0 || q.x + q.w > w || q.y < 50 || q.y + q.h > h - 30 || q.h < 44) err.add('gomb ' + w); if (b.x < 180 || b.x + b.w > w - (w < 900 ? 116 : 4) || b.w < 200) err.add('csík ' + w); } } finally { G.setTouchMode(false); window.innerWidth = old[0]; window.innerHeight = old[1]; G.resize(); } if (err.size) console.log('  ', [...err].slice(0, 8).join(' | ')); return !err.size;
  });
  test('kiszállítás: kint a nyíl, a jelek, a csík, a kis és a nagy térkép hiba nélkül rajzol; utazás közben is', () => withFut(() => {
    G.openFut(); futGo('futam'); [0, 1, 2].forEach((i) => futGo('cel:' + i)); futGo('indul'); const T = [], ft = ctxStub.fillText; try { ctxStub.fillText = (t) => T.push(String(t)); now += 40; rafCb(now); G.openMap(); now += 40; rafCb(now); G.closeMap(); futAt(G.futK.L[0], 60); now += 40; rafCb(now); } finally { ctxStub.fillText = ft; } return T.some((t) => /⏱️/.test(t)) && T.some((t) => /E: ÁTADOD/.test(t)) && T.includes('1') && T.includes('3');
  }) === true);
  test('szépítés: a jóváhagyott árak; mentés oda-vissza minden díszre és stílusra; a sérült mentés kiesik; településenként külön', () => {
    const sum = (tab, x) => Object.values(tab).filter((d) => !!d.xmas === x).reduce((a, d) => a + d.price, 0); if ([sum(G.SZEP_SHOP, false), sum(G.SZEP_SHOP, true), sum(G.SZEP_ROW, false), sum(G.SZEP_ROW, true)].join() !== '2170,1300,4300,5500') return false;
    for (const [tab, put1] of [[G.SZEP_SHOP, (o) => ({ sor: {}, bolt: { konyves: o } })], [G.SZEP_ROW, (o) => ({ sor: o, bolt: {} })]]) for (const k of Object.keys(tab)) for (let s = 0; s < (tab[k].styles || 1); s++) for (const on of [0, 1]) { const q = put1({ [k]: [on, s] }); if (JSON.stringify(G.cleanSzep(G.packSzep(q))) !== JSON.stringify(q)) { console.log('  ', k, s, on); return false; } }
    for (const bad of [null, 5, {}, [], '||||||||||||||||||||', 'ZZZZZZZZZZZZZZZZZZZZ|$$é%|zzzz']) { const q = G.cleanSzep(bad); for (const [tab, o] of [[G.SZEP_ROW, q.sor], ...Object.values(q.bolt).map((o) => [G.SZEP_SHOP, o])]) for (const k of Object.keys(o)) if (!(o[k][1] >= 0 && o[k][1] < (tab[k].styles || 1))) return false; }
    lsStore['cica.shops'] = fx('0.68'); G.loadEconomy(); if (!G.szepOn(G.szep.sor, 'viraglada') || G.szepStyle(G.szepLook('cukraszda'), 'fal') !== 2 || G.szepStyle(G.szepLook('cukraszda'), 'falminta') !== 7) return false; const A = rowsAll.find((h) => G.rowKey(h) === '0,0'), B = rowsAll.find((h) => G.rowKey(h) === '1,-1'), one = G.packSzep(); G.enterHouse(A); const two = G.packSzep(); if (one === two || !G.szepOn(G.szep.sor, 'padok') || !G.szepOn(G.szep.sor, 'egosor')) return false; G.leaveHouse(); G.enterHouse(B); const back = G.packSzep(); G.leaveHouse(); G.applyBiz({}); return back === one && G.packSzep() === '';
  });
  test('szépítés: R és a 🎨 gomb nyit, az R / Esc zár; nyitva a játék áll; vétel egyszer, le-fel és stílus ingyen, kevés pénznél nem vesz; karácsonyi egyszerre', () => withSzep(() => {
    G.applyBiz({ pizzeria: 2 }); G.enterHouse(uh); P.money = 1000; rkey('r'); if (!G.szepOpen()) return 0; const T = flat(G.szepUi.body).map((e) => e.txt); if (!T.includes('VIRÁGLÁDÁK') || T.includes('HÓEMBER') || T.includes('NÖVÉNYEK')) return false; const x0 = P.ix, t0 = G.time; listeners.keydown({ key: 'ArrowRight', preventDefault() {} }); rkey('e'); for (let i = 0; i < 3; i++) { now += 40; rafCb(now); } listeners.keyup({ key: 'ArrowRight' }); if (P.ix !== x0 || P.shop) return false; rkey('r'); if (G.szepOpen()) return false;
    G.szepUi.tab = 0; const B = G.szepBtn(); G.handleTap(B.x + 5, B.y + 5); if (!G.szepOpen()) return false; now += 500; btnOf('300 Ft')[0].onclick(); now += 500; if (P.money !== 700 || !G.szepOn(G.szep.sor, 'viraglada') || !btnOf('LEVESZEM').length) return false; btnOf('LEVESZEM')[0].onclick(); if (G.szepOn(G.szep.sor, 'viraglada') || P.money !== 700) return false; btnOf('FELTESZEM')[0].onclick(); btnOf('1500 Ft')[0].onclick(); if (P.money !== 700 || G.szep.sor.kut || !/800/.test(G.szepUi.msg) || !G.szepOn(G.szep.sor, 'viraglada')) return false; rkey('Escape'); if (G.szepOpen() || !P.inHouse) return false;
    goIn('pizzeria'); P.money = 1000; const V = G.bizView(G.W, G.H, G.bizOpts(P.shop).length); G.handleTap(V.pal.x + 5, V.pal.y + 5); if (!G.szepOpen()) return false; G.szepAct('fal', 'stilus', 3); if (P.money !== 1000 || G.szepLook('pizzeria').fal) return false; G.szepAct('fal', 'vesz'); G.szepAct('fal', 'vesz'); if (P.money !== 900 || G.szepStyle(G.szepLook('pizzeria'), 'fal') !== 3) return false; G.szepAct('falminta', 'vesz'); G.szepAct('falminta', 'stilus', 14); if (P.money !== 700 || G.szepOn(G.szepLook('pizzeria'), 'fal') || G.szepStyle(G.szepLook('pizzeria'), 'falminta') !== 14) return false;
    G.szepAct('koszoru', 'vesz'); G.szepAct('sapka', 'vesz'); G.szepAct('', 'semmi'); if (G.szepOn(G.szepLook('pizzeria'), 'koszoru') || !G.szepOn(G.szepLook('pizzeria'), 'falminta')) return false; G.szepAct('', 'mind'); if (!G.szepOn(G.szepLook('pizzeria'), 'sapka') || G.szepLook('pizzeria').fa) return false; const saved = JSON.parse(lsStore['cica.shops']).disz; if (!saved || saved !== G.packSzep()) return false; rkey('R'); if (G.szepOpen() || !P.shop) return false;
    G.leaveBiz(); G.applyBiz({}); rkey('r'); return !G.szepOpen();
  }) === true);
  test('szépítés: a lapot nyitó koppintás nem vesz semmit; dupla koppintás után a dísz fent marad; a fókusz ugyanazon a gombon marad; fiók-betöltéskor a lap bezárul', () => withSzep(() => {
    G.applyBiz({ pizzeria: 2 }); G.enterHouse(uh); P.money = 5000; G.openSzep(); const tap = { detail: 1 }, U = G.szepUi; btnOf('400 Ft')[0].onclick(tap); if (P.money !== 5000 || G.szep.sor.padok) return false;
    U.panel.armed = true; now += 130; btnOf('400 Ft')[0].onclick(tap); if (P.money !== 5000) return false; now += 500; btnOf('400 Ft')[0].onclick(tap); if (P.money !== 4600) return false; now += 130; btnOf('LEVESZEM')[0].onclick(tap); if (!G.szepOn(G.szep.sor, 'padok')) return false; now += 500; btnOf('LEVESZEM')[0].onclick(tap); if (G.szepOn(G.szep.sor, 'padok') || P.money !== 4600) return false;
    btnOf('🎄 KARÁCSONY')[0].onclick(tap); btnOf('1000 Ft')[0].focus(); rkey('e'); if (P.money !== 3600 || !G.szepOn(G.szep.sor, 'szan') || !btnOf('MINDET LEVESZEM').length || global.document.activeElement.szep !== 'szan' || global.document.activeElement.txt !== 'LEVESZEM') return false; const pr = JSON.parse(JSON.stringify(G.buildProgress())); G.applyProgress(pr); if (G.szepOpen() || !G.szepOn(G.szep.sor, 'szan')) return false; const inp = mkEl(); inp.focus(); G.closeSzep(); return global.document.activeElement === inp;
  }) === true);
  test('szépítés: minden dísszel, minden boltban és képernyőn hiba nélkül rajzol, a 🎨 gomb semmit nem takar; a cica megsimogatható, a zenedoboz szól; a mérethatár mindennel tartható', () => {
    const old = [window.innerWidth, window.innerHeight], ell = ctxStub.ellipse, err = new Set(); G.enterHouse(uh); G.applyBiz(full()); G.setSzep(allOn()); G.soundSet(true);
    try { ctxStub.ellipse = (x, y, a, b) => { if (![x, y, a, b].every(Number.isFinite)) err.add('NaN'); }; for (const [w, h] of [[568, 320], [667, 375], [1280, 720]]) { window.innerWidth = w; window.innerHeight = h; G.setTouchMode(w < 900); G.resize(); G.leaveBiz(); G.drawInterior(); const q = G.szepBtn(); if (q.x < 0 || q.x + q.w > w || q.y + q.h > h - (w < 900 ? 100 : 0)) err.add('gomb');
      for (const id of ids) { goIn(id); P.shop.t0 = G.time - 5; G.drawInterior(); const V = G.bizView(w, h, 3); if (V.pal.x < V.snd.x + V.snd.w || V.head.x < V.pal.x + V.pal.w || V.head.x + V.head.w > w) err.add('fejléc'); } goIn('pizzeria'); P.shop.t0 = G.time - 5; const [x, y, s] = G.szepSpots(G.bizView(w, h, G.bizOpts(P.shop).length)).cica; if (x < 0 || x > w || y > h) err.add('cica kint'); G.snd.log.length = 0; for (const k of Object.keys(G.snd.last)) delete G.snd.last[k]; G.setTime(G.time + 4); G.handleTap(x, y - s / 2); if (!G.snd.log.includes('dorombol')) err.add('cica ' + w); }
    G.snd.log.length = 0; G.szepTick(); G.setTime(G.time + 2); G.szepTick(); if (G.snd.log.join() !== 'dal1') err.add('zene ' + G.snd.log.join()); G.leaveBiz(); G.szepTick();
    } finally { ctxStub.ellipse = ell; G.setTouchMode(false); window.innerWidth = old[0]; window.innerHeight = old[1]; G.resize(); }
    const d = G.packSzep(allOn()), o = full(), polc = [1, Array(6).fill(['FCSILLAG', 'FFEHER'])], konyv = [1, Array(6).fill(['KEPES', 'CITROM', ['RAJZ_VIRAG', 'RAJZ_ALMA', 'RAJZ_HAZ']])], sorok = {}; for (const k of Object.keys(o)) o[k] = 99999; for (let x = -2; x <= 2; x++) for (let y = -2; y <= 2; y++) sorok[`${x},${y}`] = [o, polc, konyv, d];
    G.applyBiz({ ...o, polc, konyv, disz: d, sorok }); const n = JSON.stringify(G.buildProgress()).length; if (n > 45000) err.add('méret ' + n); G.applyBiz({}); if (err.size) console.log('  ', [...err].slice(0, 9).join(' | ')); return !err.size;
  });
  put(P.bag, bag0); put(P.prodSack, prod0); G.applyBiz(own0); G.applyLearn(learn0); Object.assign(P, was); G.saveEconomy(); G.bagReset();
}
// ---- súgó (ADR-0059) ----
{
  const P = G.player, fields = ['x', 'y', 'inHouse', 'ix', 'iy', 'holding', 'riding', 'ride', 'sitting', 'seat', 'inBed', 'eating', 'pen', 'list', 'fridgeOpen', 'salonOpen', 'seedPlot', 'seedYard', 'lounge', 'bounce', 'isle', 'game', 'money', 'feedSack'];
  const was = {}; for (const k of fields) was[k] = P[k];
  const clear = () => { G.leaveHouse && P.inHouse && G.leaveHouse(); Object.assign(P, { inHouse: null, holding: '', riding: null, ride: null, sitting: null, seat: null, inBed: false, eating: null, pen: null, list: null, fridgeOpen: false, salonOpen: false, seedPlot: null, seedYard: null, lounge: null, bounce: null, game: null }); };
  const effect = () => (!P.inHouse ? 'kijarat' : P.inBed ? 'agy' : P.fridgeOpen ? 'huto' : P.pen ? 'kifutoba' : P.salonOpen ? 'szalon' : P.seedPlot != null ? 'agyas' : P.list ? 'kosar' : Object.keys(P.basket).length ? 'aru' : P.game ? 'tarsas' : P.sitting != null ? 'leul' : 'mas');
  const SURE = ['kijarat', 'agy', 'huto', 'kifutoba', 'szalon', 'agyas', 'kosar', 'aru', 'leul'], all = World.housesIn(0, 0, 20000), types = ['lakohaz', 'bolt', 'etterem', 'iskola', 'iroda', 'gyar', 'szalon', 'allatkert', 'uzlet', 'tanya'];
  const bad = [], seen = {};
  try {
    for (const type of types) {
      const h = all.find((q) => (q.type || 'lakohaz') === type); if (!h) { bad.push(type + ' nincs'); continue; }
      clear(); G.enterHouse(h); const { rw, rh } = P.inHouse;
      for (let x = 20; x < rw; x += 26) for (let y = 20; y < rh; y += 26) {
        clear(); G.enterHouse(h); P.ix = x; P.iy = y; P.holding = '';
        const n = G.helpNow(), k = n ? n.k : null; if (n && !(n.icon && n.text)) bad.push(type + ' üres szöveg'); G.onUse(); const e = effect(); seen[k] = (seen[k] || 0) + 1;
        const same = e === k || (e === 'mas' && !SURE.includes(k)) || (k === 'asztal' && ['leul', 'kosar', 'mas'].includes(e)) || (k === 'tarsas' && e === 'leul');
        if (!same) bad.push(`${type} ${x},${y}: súgó ${k}, valójában ${e}`);
      }
    }
  } catch (err) { console.error(err); bad.push(String(err)); }
  if (bad.length) console.log('  ' + bad.slice(0, 6).join(' | '), bad.length);
  check(`súgó: a szobákban a „MOST” sor azt mondja, amit az E tényleg tesz (${Object.keys(seen).length} féle)`, bad.length === 0 && SURE.every((k) => k === 'kosar' || seen[k]));
  const bad2 = [], got = {}; let cnt = 0;
  try {
    const S = World.spawnPoint(), T = World.transit().lines[0].stops[0], b = G.beach(), spots = [[S.x, S.y, 700, 50], [T.x, T.y, 150, 40], [b.truck.x, b.truck.y, 90, 30]];
    for (const v of G.vehiclesIn(S.x, S.y, 3000).slice(0, 6)) spots.push([v.x, v.y, 60, 40]);
    for (const [cx, cy, R, st] of spots) for (let x = cx - R; x <= cx + R; x += st) for (let y = cy - R; y <= cy + R; y += st) {
      clear(); P.x = x; P.y = y; const n = G.helpNow(), k = n ? n.k : null; if (['strand', 'hoember', 'felvesz'].includes(k)) { got[k] = 1; continue; }   // ezek mentett állapotot írnának
      G.onUse(); cnt++; const e = P.inHouse ? 'be' : P.riding ? 'beszall' : P.ride ? 'felszall' : null; got[k] = 1;
      if (e !== (k === 'var' ? null : k)) bad2.push(`${Math.round(x)},${Math.round(y)}: súgó ${k}, valójában ${e}`);
    }
  } catch (err) { console.error(err); bad2.push(String(err)); }
  if (bad2.length) console.log('  ' + bad2.slice(0, 6).join(' | '), bad2.length);
  check(`súgó: kint is azt mondja, amit az E tesz (ajtó, jármű, megálló; ${cnt} pont)`, bad2.length === 0 && got.be && got.beszall && got.strand && (got.var || got.felszall));
  clear();
  check('súgó: menüben a kijelölt sort mondja (felállsz, bezárod, választasz); fánál, szekrénynél, tele zsáknál és üres bútorhelynél azt, ami tényleg történik', (() => {
    const F = (t) => all.find((q) => (q.type || 'lakohaz') === t), txt = () => { const n = G.helpNow(); return n ? n.text : ''; }, out = [], ok = (n, c) => { if (!c) out.push(n + ': ' + txt()); };
    const sit = (type, L) => { clear(); G.enterHouse(F(type)); const r = P.inHouse; r.occupied = []; const t = L(r); P.ix = t.x; P.iy = t.y + t.h / 2 + 12; G.onUse(); };
    sit('iskola', (r) => G.schoolLayout(r.rw, r.rh).desks[0]); if (P.quiz) { P.quiz.sel = 3; ok('iskola fel', txt() === 'FELÁLLSZ'); P.quiz.sel = 0; ok('iskola', /VÁLASZOLSZ/.test(txt())); } else out.push('nincs feladat');
    sit('gyar', (r) => G.workLayout(r.rw, r.rh, 'gyar').tables[0]); ok('gyár fel', txt() === 'FELÁLLSZ'); P.weave.sel = 0; ok('gyár', /ELKÉSZÍTED/.test(txt()));
    sit('etterem', (r) => G.restaurantLayout(r.rw, r.rh).tables[0]); ok('étterem fel', txt() === 'FELÁLLSZ'); P.meal.sel = 0; ok('étterem', txt() === 'MEGRENDELED');
    clear(); const b = G.beach(); P.x = b.truck.x; P.y = b.truck.y; G.openIceMenu(); ok('fagyi bezár', txt() === 'BEZÁROD'); P.list.sel = 0; ok('fagyi', /FAGYIT/.test(txt()));
    clear(); const h = F('lakohaz'); G.enterHouse(h); const r = P.inHouse, L = G.homeLayout(r.rw, r.rh), at = (z) => { P.ix = z.x; P.iy = z.y; }; G.setFamilyAct(() => 'x');
    const x0 = G.xmas[h.seed]; delete G.xmas[h.seed]; at(L.tree); ok('fa üres kéz', /ELŐBB VEGYÉL/.test(txt())); at(L.cabinet); ok('szekrény', /DÍSZT VESZEL/.test(txt())); P.holding = 'disz0'; ok('szekrény dísszel', /VISSZATESZED/.test(txt())); at(L.tree); ok('fa dísszel', /FELTESZED/.test(txt())); P.holding = ''; if (x0) G.xmas[h.seed] = x0;
    G.setFamilyAct(null);
    if (F('tanya')) { G.enterHouse(F('tanya')); const T = G.farmLayout(P.inHouse.rw, P.inHouse.rh), f0 = P.feedSack; P.ix = T.feed.x; P.iy = T.feed.y; P.feedSack = 0; ok('láda', /TAKARMÁNYT/.test(txt())); P.feedSack = G.FEED_SACK_MAX; ok('láda tele', /TELE/.test(txt())); P.feedSack = f0; }
    clear(); if (out.length) console.log('  ' + out.join(' | ')); return out.length === 0;
  })());
  check('súgó: nyitva a bérelt vízibicikli ideje nem fogy; a lenyomva tartott E (ismétlés) nem csinál semmit', (() => {
    const mk = () => ({ style: {}, textContent: '', appendChild() {} }), ui = { ...G.helpUi }, old = G.rental, S = World.spawnPoint();
    try { clear(); P.x = S.x; P.y = S.y; Object.assign(G.helpUi, { panel: mk(), body: mk(), title: mk(), now: null, on: true }); G.setRental({ until: G.time + 100 }); const a = G.rentalLeft(); for (let i = 0; i < 60; i++) { now += 50; rafCb(now); } const b = G.rentalLeft(); Object.assign(G.helpUi, ui);
      G.setRental(null); const d = G.housesIn(S.x, S.y, 1500)[0].door; P.x = d.x; P.y = d.y + 18; G.releaseKeys(); listeners.keydown({ key: 'e', repeat: true }); const c = !P.inHouse; listeners.keydown({ key: 'e' }); listeners.keyup({ key: 'e' }); return Math.abs(a - b) <= 1 && c && !!P.inHouse;
    } catch (e) { console.error(e); return false; } finally { Object.assign(G.helpUi, ui); G.setRental(old); clear(); }
  })());
  check('súgó: minden helynek van címe, ikonja és 2–6 lehetősége, minden háztípusnak és menünek van szövege', Object.values(G.HELP_PLACES).every((p) => p.icon && p.title && p.rows.length >= 2 && p.rows.length <= 6 && p.rows.every((r) => r.length === 3 && r.every((s) => typeof s === 'string' && s))) &&
    types.every((t) => G.HELP_DOOR[t] && G.HELP_PLACES[t]) && ['lista', 'mag', 'hut', 'szalon', 'iskola', 'etterem', 'gyar'].every((k) => G.HELP_MENU[k].length === 2));
  check('súgó: a hely a helyzetet követi (kint, busz, vonat, autó, strand, térkép)', (() => {
    const L = World.transit().lines, S = World.spawnPoint(), b = G.beach(), out = []; clear();
    P.x = S.x; P.y = S.y; out.push(G.helpPlace()); for (const kind of ['bus', 'train']) { const l = L.find((q) => (q.kind === 'bus') === (kind === 'bus')); P.ride = { line: l, k: 0 }; out.push(G.helpPlace()); G.helpNow(); G.helpControls(); } P.ride = null;
    P.riding = { kind: 'auto', x: S.x, y: S.y, angle: 0, id: 'x' }; out.push(G.helpPlace()); P.riding = null; P.x = b.truck.x; P.y = b.truck.y; out.push(G.helpPlace()); G.openMap(); out.push(G.helpPlace()); const none = G.helpNow() === null; G.closeMap();
    return none && out.join() === 'utca,busz,vonat,auto,strand,terkep';
  })());
  check('súgó: H nyitja, Esc és H zárja; nyitva a játék áll, az E és az M nem csinál semmit; az alján a verzió és a dátum', (() => {
    const mk = () => { const e = { style: {}, textContent: '', kids: [], appendChild(c) { this.kids.push(c); } }; return e; }, doc = global.document, ui = { ...G.helpUi }, S = World.spawnPoint(), key = (k) => { listeners.keydown({ key: k, preventDefault() {} }); listeners.keyup({ key: k }); };
    global.document = { ...doc, createElement: mk };
    try {
      clear(); P.x = S.x; P.y = S.y; key('h'); const none = !G.helpOpen(); Object.assign(G.helpUi, { panel: mk(), body: mk(), title: mk() });
      key('h'); const a = G.helpOpen() && G.helpUi.panel.style.display === 'flex' && G.helpUi.body.kids.length >= 5; key('m'); key('e'); const b = !G.mapOpen && !P.inHouse;
      listeners.keydown({ key: 'ArrowRight', preventDefault() {} }); const x0 = P.x, y0 = P.y; for (let i = 0; i < 5; i++) { now += 40; rafCb(now); } const c = P.x === x0 && P.y === y0;
      key('Escape'); const d = !G.helpOpen(); key('h'); key('H'); return none && a && b && c && d && !G.helpOpen() && /^Verzió: \d+\.\d+\.\d+ · Kiadva: 20\d\d\. [a-zíáéúőóüö]+ \d+\.$/.test(G.helpVersion());
    } catch (e) { console.error(e); return false; } finally { global.document = doc; Object.assign(G.helpUi, ui); }
  })());
  clear(); Object.assign(P, was);
}
// ---- körforgalmak (ADR-0057) ----
{
  const P = G.player, L = World.roundsIn(900, 900, 9000), was = { x: P.x, y: P.y, riding: P.riding, inHouse: P.inHouse }, c0 = G.worldClock;
  const K = [L.find((R) => !R.town), L.find((R) => R.town)], go = (R, dx = 0, dy = 0) => { P.inHouse = null; P.riding = null; P.x = R.x + dx; P.y = R.y + dy; };
  check('körforgalom: a rajzlistán szökőkút és négy különböző állatszobor van', K.every((R) => { go(R, 0, R.r); const q = G.buildDrawList(); return q.some((e) => e.type === 'szokokut' && e.R === R) && new Set(q.filter((e) => e.type === 'szobor' && Math.hypot(e.wx - R.x, e.wy - R.y) < R.isle).map((e) => e.kind)).size === 4; }));
  check('körforgalom: a szobrok és a virágok a szigeten, a medencén kívül vannak', L.every((R) => { const q = G.roundLayout(R); return [...q.statues, ...q.flowers].every((o) => { const d = Math.hypot(o.x - R.x, o.y - R.y); return d < R.isle - 3 && d > R.basin + 3; }); }));
  check('szökőkút: a víz mozog (két időpontban más a rajz), ugyanakkor ugyanaz; véges számok', (() => {
    const arc = ctxStub.arc, rec = (t) => { const o = []; ctxStub.arc = (x, y, r) => o.push(x, y, r); G.drawFountain(100, 100, 46, 23, t); return o; };
    try { const a = rec(10), b = rec(10.3), c = rec(10); return a.length === 180 && a.every(Number.isFinite) && a.join() === c.join() && a.join() !== b.join(); } finally { ctxStub.arc = arc; }
  })());
  check('körforgalom: minden évszakban, éjjel is, belső nézetben is hibátlanul rajzolódik', (() => { try { for (const t of [100, 225, 580, 1060, 1540]) { G.setWorldClock(() => t); for (const R of K) { go(R, 0, R.r); G.drawCity(); } } for (const type of ['szokokut', 'szobor']) if (!G.RIDE_DRAW[type]) return false; return true; } finally { G.setWorldClock(c0); } })());
  check('körforgalom: éjjel a szökőkút fényt kap', (() => { const R = K[0]; go(R, 0, R.r); return G.nightLights(G.buildDrawList(), 1).some((e) => Math.hypot(e.wx - R.x, e.wy - R.y) < 1); })());
  check('körforgalom: a jármű nem hajt a szigetre, a gyalogos a medencébe nem, de a virágokhoz odamehet', K.every((R) => {
    const v = { x: R.x + R.isle - 20, y: R.y }; G.collideTerrain(v, 14); const p = { x: R.x + 4, y: R.y + 3 }; G.collideTerrain(p, 10); const w = (R.basin + R.isle) / 2 / Math.SQRT2, f = { x: R.x + w, y: R.y + w }; G.collideTerrain(f, 10);
    return Math.hypot(v.x - R.x, v.y - R.y) >= R.isle && Math.hypot(p.x - R.x, p.y - R.y) >= R.basin + 9 && Math.hypot(f.x - R.x, f.y - R.y) < R.isle && G.blockedAt(R.x, R.y, G.CLEAR_FOOT) && G.blockedAt(R.x + R.isle, R.y, G.CLEAR_VEH) && !G.blockedAt(R.x + R.rho, R.y, G.CLEAR_VEH);
  }));
  check('körforgalom: koppintásra az autó körbemegy a szigeten a túloldalra', K.every((R) => {
    const A = R.arms[0].ang, B = R.arms[2].ang, d = R.r + 60; go(R, Math.cos(A) * d, Math.sin(A) * d); P.riding = { id: 'v_t', kind: 'auto', x: P.x, y: P.y, a: A + Math.PI, angle: A + Math.PI, speed: 0, color: '#f4a6c8', model: 'kabrio' };
    const goal = { x: R.x + Math.cos(B) * d, y: R.y + Math.sin(B) * d }, p = G.findPath(P.x, P.y, goal.x, goal.y, G.CLEAR_VEH); if (!p) return false; G.navSet(goal, p); let min = Infinity;
    for (let i = 0; i < 1500 && G.nav.goal; i++) { G.updatePlayer(0.03); G.updateDriving(0.03); min = Math.min(min, Math.hypot(P.x - R.x, P.y - R.y)); } return min >= R.isle && Math.hypot(P.x - goal.x, P.y - goal.y) < 90;
  }));
  check('körforgalom: a hosszú út (térkép) a kör ívén, a forgalom irányában megy, a cél a kör mellett szabad hely', L.every((R) => {
    const A = R.arms[0].ang, at = (a, d) => ({ x: R.x + Math.cos(a) * d, y: R.y + Math.sin(a) * d }), q = G.roundDetour(at(A, 400), [at(A, 200), { x: R.x, y: R.y }, at(R.arms[2].ang, 300)]);
    let s = 0; for (let i = 1; i < q.length; i++) { const u = Math.atan2(q[i - 1].y - R.y, q[i - 1].x - R.x), v = Math.atan2(q[i].y - R.y, q[i].x - R.x); s += Math.atan2(Math.sin(v - u), Math.cos(v - u)); } const g = G.roundGoal({ x: R.x, y: R.y });
    return s < -1 && q.every((p) => Math.hypot(p.x - R.x, p.y - R.y) > R.isle + 20) && !G.blockedAt(g.x, g.y, G.CLEAR_VEH) && Math.hypot(g.x - R.x, g.y - R.y) >= R.r + 99 && World.roadDist(g.x, g.y).d > World.roadDist(g.x, g.y).road.w / 2 + 60;
  }));
  G.navClear(); Object.assign(P, was);
}
check('a kliens-scriptek legfelső szintű nevei egyediek (egy későbbi script csendben felülírná a függvényt)', (() => { const S = new Map(), dup = []; for (const f of SCRIPTS) for (const l of fs.readFileSync(path.join(__dirname, '..', f), 'utf8').split('\n')) { const m = /^(?:async )?(?:function\*?|const|let|class) ([A-Za-z_$][\w$]*)/.exec(l); if (m) { if (S.has(m[1])) dup.push(m[1]); S.set(m[1], f); } } if (dup.length) console.error('dupla:', dup.join(', ')); return dup.length === 0; })());

// --- családok a lakóházakban (ADR-0047): díszítenek, társasoznak, esznek vagy alszanak; a játékos csatlakozhat ---
{
  const E = G, P = G.player, house = E.housesIn(SP.x, SP.y, 4000).find((h) => h.type === 'lakohaz' && !E.isHome(h));
  const reset = () => { E.setFamilyAct(null); if (P.inHouse) E.leaveHouse(); P.holding = ''; P.game = null; P.sitting = null; P.eating = null; P.inBed = false; for (const k of Object.keys(E.xmas)) delete E.xmas[k]; for (const k of Object.keys(E.fridges)) delete E.fridges[k]; P.x = SP.x; P.y = SP.y; };
  const test = (name, f) => { let ok = false; try { reset(); ok = f() === true; } catch (e) { console.error(e && e.stack || String(e)); } reset(); check('család: ' + name, ok); };
  const enter = () => { E.enterHouse(house); return P.inHouse; };
  const at = (z, dy = 0) => { P.ix = z.x; P.iy = z.y + dy; };
  test('familyAct: éjjel (21–6) alszik, nappal a három tevékenység váltja egymást 50 mp-enként; determinisztikus; hibás bemenetre nem dob', () => {
    const night = E.familyAct(5, 100, 21 * 10), day = new Set(); for (let k = 0; k < 6; k++) day.add(E.familyAct(5, k * 50, 12 * 10));
    return E.familyAct(5, 100, 3 * 10) === 'alszik' && E.familyAct(5, 100, 12 * 10) === E.familyAct(5, 100, 12 * 10) && day.size === 3 && [...day].every((a) => E.FAMILY_ACTS.includes(a)) && E.FAMILY_ACTS.concat('alszik').includes(E.familyAct(NaN, NaN, NaN)) && E.FAMILY_ACTS.includes(E.familyAct(7, -123, 120)) && night === 'alszik';
  });
  test('a lakóházban 2–4 családtag él minden tevékenységnél, a szobán belül, a kijárattól ≥ 40 px-re, nem fedik a szőnyeg-szélen kívüli bútort; az asztalnál legfeljebb 3 ül', () => {
    const r = enter();
    return E.FAMILY_ACTS.concat('alszik').every((act) => {
      E.setFamilyAct(() => act); const N = E.roomNpcs(r, 5, 5);
      return N.length >= 2 && N.length <= 4 && N.every((n) => n.fam && n.x > 10 && n.x < r.rw - 10 && n.y > 10 && n.y < r.rh - 10 && Math.hypot(n.x - r.exit.x, n.y - r.exit.y) >= 40) && N.filter((n) => n.seat).length <= 3 && N.every((n) => n.act === act);
    });
  });
  test('a játékos saját otthonában nincs család', () => { E.claimHome(house); const r = enter(), n = E.roomNpcs(r, 5, 5).length; E.claimHome({ seed: 12345 }); return n === 0; });
  test('az asztalnál ebédelő családhoz leülhetsz: üres kézzel is (kapsz egy kiflit), a család ülőhelye nem foglalt neked, és eszel', () => {
    E.setFamilyAct(() => 'eszik'); const r = enter(), L = E.bedroomLayout(r.rw, r.rh); P.holding = '';
    const used = E.occupiedSeats(r).map((q) => q.side); at(L.kitchenTable, L.kitchenTable.h / 2 + 24); E.onUse();
    return used.length >= 2 && P.sitting != null && !!P.eating && !used.includes(P.seat.side) && /ÉTVÁGY/.test(E.hudMsg.text);
  });
  test('társasjáték: a szőnyegnél E dob és lép (a báb előrehalad), a cél után győzelem és újra az elején; a család megtapsolja; a kéz üres marad', () => {
    E.setFamilyAct(() => 'tarsas'); const r = enter(), L = E.bedroomLayout(r.rw, r.rh); at(L.rug, L.rug.h / 2 + 10); let moved = 0, won = false;
    for (let i = 0; i < 40 && !won; i++) { const before = P.game ? P.game.pos : 0; E.onUse(); if (/NYERTÉL/.test(E.hudMsg.text)) won = true; else if (P.game.pos > before) moved++; }
    return moved >= 1 && won && P.game.pos === 0 && P.holding === '' && E.drawInterior() === undefined;
  });
  test('díszítés: a fánál E felakasztja a következő díszt (3-ig), utána „SZÉP A FA”; kézben tárgynál nem; a mentés is viszi', () => {
    E.setFamilyAct(() => 'disz'); const r = enter(), L = E.bedroomLayout(r.rw, r.rh), seed = house.seed; at(L.tree, L.tree.h / 2 + 8);
    P.holding = 'maci'; E.onUse(); if ((E.xmas[seed] || []).length) return false; P.holding = '';
    E.onUse(); E.onUse(); E.onUse(); const full = (E.xmas[seed] || []).length === 3; E.onUse();
    return full && /SZÉP A FA/.test(E.hudMsg.text) && JSON.parse(localStorage.getItem('cica.xmas'))[seed].length === 3;
  });
  test('alvás: éjjel a család a szőnyegen alszik, az ágy szabad: E az ágynál lefekszik és üzenetet kap', () => {
    E.setFamilyAct(() => 'alszik'); const r = enter(), L = E.bedroomLayout(r.rw, r.rh); at(L.bed); E.onUse();
    return P.inBed === true && /CSALÁDDAL/.test(E.hudMsg.text);
  });
  test('rajz: minden családi tevékenység hibátlan, NaN nélkül, a drawInterior ≤ 4 ms (4× CI-n)', () => {
    const r = enter(); let worst = 0;
    for (const act of E.FAMILY_ACTS.concat('alszik')) { E.setFamilyAct(() => act); E.drawInterior(); const t0 = process.hrtime.bigint(); for (let i = 0; i < 30; i++) E.drawInterior(); worst = Math.max(worst, Number(process.hrtime.bigint() - t0) / 1e6 / 30); }
    return worst <= 4 * (process.env.CI ? 4 : 1);
  });
}

// --- ruhák (ADR-0031): vásárlás, viselés, mentés, hálózat, rajz ---
(() => {
  const E = G, P = E.player;
  const hz = E.housesIn(SP.x, SP.y, 4000).find(x => x.type === 'lakohaz');
  const reset = () => { P.money = 500; P.inHouse = null; P.riding = null; for (const k of Object.keys(E.wardrobe)) delete E.wardrobe[k]; for (const k of Object.keys(E.wear)) delete E.wear[k]; E.showMsg(''); E.navClear(); for (const k of ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']) E.keys[k] = false; };
  const test = (name, f) => { let ok = false; try { reset(); ok = f() === true; } catch (e) { console.error(String(e)); } reset(); check('ruha: ' + name, ok); };
  const enterShop = () => { E.enterHouse({ ...hz, type: 'bolt' }); P_noSale(); return E.shopLayout(P.inHouse.rw, P.inHouse.rh); };
  const at = (z, dx = 0, dy = 0) => { P.ix = z.x + dx; P.iy = z.y + dy; };
  const key = k => { listeners.keydown({ key: k, preventDefault() {} }); listeners.keyup({ key: k }); };
  const ops = ['fillRect', 'arc', 'ellipse', 'moveTo', 'lineTo', 'translate', 'scale', 'fillText'];
  const watch = f => { const o = { bad: 0, texts: [] }; for (const m of ops) ctxStub[m] = (...a) => { if (a.some(v => typeof v === 'number' && !Number.isFinite(v))) o.bad++; if (m === 'fillText') o.texts.push(String(a[0])); }; try { f(); } finally { for (const m of ops) delete ctxStub[m]; } return o; };
  test('a katalógus: 6 ruha a gyár termékeiből, fix árak, egyedi betűkód, helyek', () => {
    const C = E.CLOTHES, ks = E.CLOTH_KEYS;
    return ks.join() === 'zokni,sapka,kesztyu,pulover,nadrag,kabat' && ks.every(k => Number.isInteger(C[k].price) && C[k].price >= 100 && E.PRODUCTS.ruha[k]) && new Set(ks.map(k => C[k].code)).size === 6
      && C.pulover.slot === C.kabat.slot && new Set(ks.map(k => C[k].slot)).size === 5;
  });
  test('vásárlás: elég pénzzel levon, megvesz és fel is vesz; kevés pénzzel nem, üzenet', () => {
    P.money = 120; let r = E.buyCloth('sapka'); if (r.ok || P.money !== 120 || E.wardrobe.sapka || !/KEVÉS/.test(r.msg)) return false;
    r = E.buyCloth('zokni'); return r.ok && P.money === 20 && E.wardrobe.zokni && E.wear.zokni === 'zokni' && /MEGVETTED/.test(r.msg) && E.outfitCode() === 'z';
  });
  test('birtokolt ruha: fel-/levétel pénz nélkül; a pulóver és a kabát egy helyen osztozik; ismeretlen id nem tesz semmit', () => {
    P.money = 1000; E.buyCloth('pulover'); E.buyCloth('kabat'); const m = P.money;
    if (E.wear.top !== 'kabat' || E.outfitCode() !== 'c') return false;
    E.buyCloth('pulover'); if (E.wear.top !== 'pulover' || P.money !== m) return false;
    E.buyCloth('pulover'); if (E.wear.top || E.outfitCode() !== '') return false;
    const before = JSON.stringify([P.money, E.wardrobe, E.wear]);
    for (const bad of ['', 'x', '__proto__', 'constructor', null, 5]) if (E.buyCloth(bad).ok) return false;
    return JSON.stringify([P.money, E.wardrobe, E.wear]) === before;
  });
  test('outfitCode / cleanOutfit: csak ismert betűk, ≤ 9, duplikáció nélkül, hibás bemenet üres', () => {
    P.money = 5000; for (const k of E.CLOTH_KEYS) E.buyCloth(k);
    const full = E.outfitCode(); return full.length === 5 && E.cleanOutfit(full + 'zzzz') === full && E.cleanOutfit('<>!?qxy') === '' && E.cleanOutfit('szkpncxx'.repeat(3)).length <= 6
      && E.cleanOutfit(null) === '' && E.cleanOutfit({}) === '' && E.cleanOutfit('__oto__') === '';
  });
  test('rajz: a ruhás polc minden állapotban, a ruhás alak (mind az 5 ruha) NaN nélkül, a feliratok NAGYBETŰSEK', () => {
    enterShop(); P.money = 5000;
    let w = watch(() => E.drawInterior()); if (w.bad || !['RUHA', '100 Ft', '500 Ft'].every(t => w.texts.includes(t))) return false;
    for (const k of E.CLOTH_KEYS) E.buyCloth(k);
    w = watch(() => E.drawInterior()); if (w.bad || !w.texts.includes('LE')) return false;
    w = watch(() => { for (const o of ['', 'z', 'snkpnz', 'cs', 'abc']) E.drawPerson(100, 100, 0.3, '#2f6fd0', 'X', 'repa', null, o); E.drawPerson(100, 100, 0.3, '#2f6fd0', 'X', '', null, undefined); });
    return !w.bad;
  });
  test('rajzlista: a saját alak és a másik játékos is viszi a ruhakódot; a hálózati mező tisztított', () => {
    P.money = 5000; E.buyCloth('sapka'); E.buyCloth('kabat'); P.inHouse = null; P.x = SP.x; P.y = SP.y;
    const me = E.buildDrawList().find(e => e.self && e.type === 'player'); if (!me || me.outfit !== 'sc') return false;
    const st = E.netState(); if (st.legs !== 'sc' || st.legs.length > 9) return false;
    E.net.others.set('t1', { x: SP.x + 30, y: SP.y, a: 0, name: 'T', color: '#d42020', outfit: E.cleanOutfit('nz<x>') });
    const o = E.buildDrawList().find(e => e.type === 'person' && e.name === 'T'); E.net.others.delete('t1');
    return !!o && o.outfit === 'nz';
  });
  test('mentés: a ruhák a localStorage-on át megmaradnak; a sérült mentés tisztított', () => {
    P.money = 5000; E.buyCloth('nadrag'); E.buyCloth('kabat'); E.buyCloth('pulover');
    const raw = localStorage.getItem('cica.clothes'); if (!raw) return false;
    for (const k of Object.keys(E.wardrobe)) delete E.wardrobe[k]; for (const k of Object.keys(E.wear)) delete E.wear[k]; E.loadEconomy();
    if (!E.wardrobe.nadrag || !E.wardrobe.kabat || E.wear.top !== 'pulover' || E.wear.nadrag !== 'nadrag') return false;
    const c = E.cleanClothes({ own: ['sapka', '__proto__', 'constructor', 7, 'kabat', 'kabat'], wear: { fej: 'zokni', top: 'sapka', kez: 'kesztyu', nadrag: 'kabat', __proto__: 'sapka' } });
    return Object.keys(c.own).sort().join() === 'kabat,sapka' && Object.keys(c.wear).length === 0 && JSON.stringify(E.cleanClothes('szöveg')) === '{"own":{},"wear":{}}' && JSON.stringify(E.cleanClothes(null)) === '{"own":{},"wear":{}}';
  });
  test('fiók-szinkron: a buildProgress tartalmazza a ruhákat, az applyProgress tisztítva tölti be', () => {
    P.money = 5000; E.buyCloth('sapka'); E.buyCloth('nadrag'); const pr = E.buildProgress();
    if (!pr.clothes || pr.clothes.own.join() !== 'sapka,nadrag' || pr.clothes.wear.fej !== 'sapka') return false;
    for (const k of Object.keys(E.wardrobe)) delete E.wardrobe[k]; for (const k of Object.keys(E.wear)) delete E.wear[k];
    E.applyProgress({ ...pr, clothes: { own: ['kabat', 'hack'], wear: { top: 'kabat', fej: 'hack' } } });
    return E.wardrobe.kabat === true && !E.wardrobe.sapka && E.wear.top === 'kabat' && Object.keys(E.wear).length === 1;
  });
})();

// --- járműszalon (ADR-0032): vásárlás, a jármű a szalon előtt, mentés, panel ---
(() => {
  const E = G, P = E.player;
  const szal = World.townsOnIsland().flatMap(t => World.housesIn(t.x, t.y, t.r + 300)).find(h => h.type === 'szalon');
  const reset = () => { P.money = 500; P.inHouse = null; P.riding = null; E.closeSalon(); for (const id of [...E.movedVehicles.keys()]) if (id.startsWith('own:')) E.movedVehicles.delete(id); E.showMsg(''); E.navClear(); for (const k of ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']) E.keys[k] = false; };
  const test = (name, f) => { let ok = false; try { reset(); ok = f() === true; } catch (e) { console.error(e && e.stack || String(e)); } reset(); check('szalon: ' + name, ok); };
  const enter = () => { E.enterHouse(szal); return E.salonLayout(P.inHouse.rw, P.inHouse.rh); };
  const at = (z, dx = 0, dy = 0) => { P.ix = z.x + dx; P.iy = z.y + dy; };
  const key = k => { listeners.keydown({ key: k, preventDefault() {} }); listeners.keyup({ key: k }); };
  const watch = f => { const o = { bad: 0, texts: [] }; for (const m of ['fillRect', 'arc', 'ellipse', 'moveTo', 'lineTo', 'translate', 'scale', 'fillText']) ctxStub[m] = (...a) => { if (a.some(v => typeof v === 'number' && !Number.isFinite(v))) o.bad++; if (m === 'fillText') o.texts.push(String(a[0])); }; try { f(); } finally { for (const m of ['fillRect', 'arc', 'ellipse', 'moveTo', 'lineTo', 'translate', 'scale', 'fillText']) delete ctxStub[m]; } return o; };
  test('van szalon a szigeten, a jele SZALON, a szoba járműszalon (nem sima felirat)', () => !!szal && E.houseSign('szalon').label === 'SZALON' && E.roomFor('szalon').salon === true && E.TYPE_LABEL.szalon === 'Szalon');
  test('a katalógus: 5 autómodell + ló, fix árak, ismert modellek', () => E.SALON.length === 6 && E.SALON.slice(0, 5).every(v => v.kind === 'auto' && World.CAR_MODELS.includes(v.model)) && E.SALON[5].kind === 'lo' && E.SALON.every(v => Number.isInteger(v.price) && v.price >= 1500));
  test('az elrendezés: 6 talapzat a szobán belül, nem fedik egymást és a kijárat útját (minden szobaméret)', () => [[520, 380], [640, 380], [520, 480], [640, 480], [580, 430]].every(([rw, rh]) => {
    const L = E.salonLayout(rw, rh), ov = (a, b) => Math.abs(a.x - b.x) < (a.w + b.w) / 2 && Math.abs(a.y - b.y) < (a.h + b.h) / 2;
    return L.pads.length === 6 && L.pads.every(z => z.x - z.w / 2 >= 8 && z.x + z.w / 2 <= rw - 8 && z.y - z.h / 2 >= 8 && z.y + z.h / 2 <= rh - 8 && !ov(z, { ...L.exit, w: 52, h: 20 })) && L.pads.every((a, i) => L.pads.every((b, j) => j <= i || !ov(a, b)));
  }));
  test('E a talapzatnál panelt nyit (a játékos áll); E vásárol: levon, a jármű a szalon előtt áll, szabad helyen, mentve', () => {
    const L = enter(); at(L.pads[1]); E.onUse(); if (E.menuKind() !== 'szalon' || P.salonSel !== 1) return false;
    P.money = 2500; E.onUse(); const v = E.ownedVehicles();
    if (v.length !== 1 || P.money !== 500 || v[0].kind !== 'auto' || v[0].model !== 'bogar' || !/MEGVETTED: BOGÁR/.test(E.hudMsg.text)) return false;
    if (Math.hypot(v[0].x - szal.door.x, v[0].y - szal.door.y) > 400 || E.blockedAt(v[0].x, v[0].y, 30) || World.inWater(v[0].x, v[0].y, 10)) return false;
    return /own:/.test(localStorage.getItem('cica.vehicles2') || '') && E.vehiclesIn(v[0].x, v[0].y, 50).some(q => q.id === v[0].id);
  });
  test('kevés pénzzel nem vásárol, üzenet; a ló 1500 Ft, lóként jelenik meg', () => {
    const L = enter(); at(L.pads[0]); E.onUse(); P.money = 1999; E.onUse(); if (E.ownedVehicles().length || P.money !== 1999 || !/KEVÉS/.test(E.hudMsg.text)) return false;
    P.salonSel = 5; P.money = 1600; E.onUse(); const v = E.ownedVehicles(); return v.length === 1 && v[0].kind === 'lo' && P.money === 100;
  });
  test('több vásárlás: a járművek nem fedik egymást; legfeljebb 8, aztán TELE A GARÁZS, a pénz marad', () => {
    const L = enter(); at(L.pads[5]); E.onUse(); P.money = 1e6;
    for (let i = 0; i < 8; i++) E.onUse();
    const v = E.ownedVehicles(); if (v.length !== 8 || new Set(v.map(q => q.id)).size !== 8) return false;
    for (let i = 0; i < 8; i++) for (let j = i + 1; j < 8; j++) if (Math.hypot(v[i].x - v[j].x, v[i].y - v[j].y) < 100) return false;
    const m = P.money; E.onUse(); return E.ownedVehicles().length === 8 && P.money === m && /TELE/.test(E.hudMsg.text);
  });
  test('a BEZÁR sor és az oldalra lépés bezárja; fel/le nem mozgat; kilépés is zár', () => {
    const L = enter(); at(L.pads[0]); E.onUse(); key('ArrowUp'); if (P.salonSel !== 6) return false; E.onUse(); if (E.menuActive()) return false;
    at(L.pads[0]); E.onUse(); const y = P.iy; E.keys.ArrowDown = true; E.updateInterior(0.2); E.keys.ArrowDown = false; if (!E.menuActive() || P.iy !== y) return false;
    E.keys.ArrowLeft = true; E.updateInterior(0.1); E.keys.ArrowLeft = false; if (E.menuActive()) return false;
    at(L.pads[0]); E.onUse(); E.leaveHouse(); return !P.salonOpen && !E.menuActive();
  });
  test('koppintással: a sor kiválaszt és vesz; telefonon (568×320) a sorok a képen belül', () => {
    try {
      window.innerWidth = 568; window.innerHeight = 320; E.resize();
      const L = enter(); at(L.pads[0]); E.onUse(); const M = E.menuLayout(E.W, E.H);
      if (M.rows.length !== 7 || !M.rows.every(q => q.h >= 24 && q.y >= 0 && q.y + q.h <= E.H && q.x + q.w <= E.W)) return false;
      const q = M.rows[2]; P.money = 2300; E.handleTap(q.x + q.w / 2, q.y + q.h / 2); return E.ownedVehicles().length === 1 && P.money === 100;
    } finally { window.innerWidth = 1280; window.innerHeight = 720; E.resize(); }
  });
  test('rajz: a szoba és a panel NaN nélkül, NAGYBETŰS nevek és árak', () => {
    const L = enter(); const w0 = watch(() => E.drawInterior()); if (w0.bad || !['KABRIÓ', 'BOGÁR', 'KUPÉ', 'KISBUSZ', 'LIMUZIN', 'LÓ'].every(t => w0.texts.includes(t))) return false;
    at(L.pads[0]); E.onUse(); const w = watch(() => E.drawInterior()); return !w.bad && w.texts.includes('SZALON – ↑↓ és E') && w.texts.includes('BEZÁR');
  });
  test('a vásárolt jármű beszállható és vezethető; kintről a rajzlistában látszik', () => {
    const L = enter(); at(L.pads[0]); E.onUse(); P.money = 2000; E.onUse(); const v = E.ownedVehicles()[0]; E.leaveHouse();
    P.x = v.x - 40; P.y = v.y; if (!E.buildDrawList().some(e => e.type === 'car' && Math.hypot(e.wx - v.x, e.wy - v.y) < 1)) return false;
    E.onUse(); return !!P.riding && P.riding.id === v.id;
  });
})();

// --- istálló és saját otthon minden településen (ADR-0063) ---
(() => {
  const E = G, P = E.player, st = World.townsOnIsland().flatMap(t => World.housesIn(t.x, t.y, t.r + 300)).filter(h => h.type === 'istallo');
  const test = (name, fn) => { let r = false; try { r = !!fn(); } catch (e) { console.log('  ', e.stack.split('\n').slice(0, 3).join(' | ')); } check('istálló: ' + name, r); };
  const oldMoney = P.money, clean = () => { if (P.inHouse) E.leaveHouse(); P.riding = null; P.holding = ''; E.returnHorse(); };
  const go = (h, i) => { E.enterHouse(h); const r = P.inHouse, z = E.stableLayout(r.rw, r.rh).stalls[i]; P.ix = z.x; P.iy = z.y + z.h / 2 + 20; return r; };
  test('minden településen egy; az ISTÁLLÓ szobájában négy állás van, a kijáratnál nem bérel', () => { clean(); if (st.length !== 13 || E.houseSign('istallo').label !== 'ISTÁLLÓ') return false; const r = go(st[0], 0), L = E.stableLayout(r.rw, r.rh); E.drawInterior();
    return r.room.stable && L.stalls.length === 4 && L.stalls.every((z, i) => E.stableTarget(r, z.x, z.y + z.h / 2 + 20) === i && z.x - z.w / 2 > 0 && z.x + z.w / 2 < r.rw) && E.stableTarget(r, L.exit.x, r.rh - 40) === -1; });
  test('bérlés minden istállóban: 50 Ft, rögtön a lovon ülsz, szabad helyen; a súgó is ezt mondja', () => st.every((h) => { clean(); P.money = 60; go(h, 2); if (!/KIBÉRELED: ÉJFÉL/.test(E.helpNow().text)) return false; E.onUse();
    const v = P.riding; return P.money === 10 && !P.inHouse && !!v && v.id === E.RENT_HORSE && v.kind === 'lo' && v.color === E.STABLE_HORSES[2].color && !E.blockedAt(v.x, v.y, 20) && E.vehiclesIn(v.x, v.y, 129, true).every((q) => q.id === v.id) && !World.onTracks(v.x, v.y, 80) && !!E.rentedHorse() && !E.returnAtDoor(); }));
  test('kevés pénzzel nincs bérlés, és semmi sem vész el', () => { clean(); P.money = 49; go(st[0], 1); E.onUse(); return P.money === 49 && !!P.inHouse && !P.riding && !E.rentedHorse(); });
  test('leszállva a ló ott marad, vissza lehet ülni rá, és a mentés is viszi; nem számít megvett járműnek', () => { clean(); P.money = 50; go(st[1], 0); E.onUse(); E.onUse(); if (P.riding || !E.rentedHorse() || E.ownedVehicles().length) return false;
    E.saveVehicles(); E.movedVehicles.clear(); E.loadVehicles(); if (!E.rentedHorse()) return false; E.toggleVehicle(); return !!P.riding && P.riding.id === E.RENT_HORSE; });
  test('visszaadás: lóháton bármelyik istálló ajtajánál, vagy gyalog az üres állásnál; másik ló bérlésekor az előző hazamegy', () => { clean(); P.money = 200; go(st[1], 0); E.onUse(); const h = st[2]; P.x = P.riding.x = h.door.x; P.y = P.riding.y = h.door.y + 110; E.stableTick(); if (!/VISSZAADOD/.test(E.helpNow().text)) return false; E.onUse(); if (P.riding || E.rentedHorse() || P.money !== 150) return false;
    go(st[1], 0); E.onUse(); if (E.returnAtDoor()) return false; E.onUse(); go(st[3], 0); if (!E.stallEmpty(0) || !/VISSZAADOD/.test(E.helpNow().text)) return false; E.drawInterior(); E.onUse(); E.onUse(); if (E.rentedHorse() || P.money !== 100 || !P.inHouse) return false; E.leaveHouse(); for (let i = 0; i < 40; i++) { now += 50; rafCb(now); }   // a dupla E nem bérli ki újra
   
    go(st[1], 0); E.onUse(); E.onUse(); go(st[3], 3); E.onUse(); return P.money === 0 && P.riding.color === E.STABLE_HORSES[3].color && [...E.movedVehicles.values()].filter((v) => v.kind === 'lo').length === 1; });
  test('minden településen van saját otthon OTTHON táblával, ott nincs család, és a bútor mindegyikben ott van; a máshol választott ház is otthon marad', () => { clean(); const H = World.townsOnIsland().flatMap(t => World.housesIn(t.x, t.y, t.r + 300)).filter(h => h.home), other = World.townsOnIsland().flatMap(t => World.housesIn(t.x, t.y, t.r + 300)).find(h => h.type === 'lakohaz' && !h.home), old = E.home.seed;
    E.home.seed = null; const a = H.length === 13 && H.every((h) => E.isHome(h) && E.signFor(h).label === 'OTTHON') && !E.isHome(other) && !E.signFor(other); E.home.seed = other.seed; const b = E.isHome(other) && E.isHome(H[0]) && E.signFor(other).label === 'OTTHON'; E.home.seed = old;
    E.enterHouse(H[5]); let c = E.roomNpcs(P.inHouse, 5, 5).length === 0; { const s0 = E.home.seed, L = [], ot = ctxStub.fillText; E.home.seed = null; ctxStub.fillText = (t) => L.push(String(t)); E.drawInterior(); if (ot) ctxStub.fillText = ot; else delete ctxStub.fillText; E.home.seed = s0; c = c && L.includes('🏠 OTTHON') && !L.includes('ITT LAKOM'); } E.leaveHouse(); for (const h of [H[0], st[0]]) E.drawHouse(h); return a && b && c; });
  clean(); P.money = oldMoney; E.movedVehicles.clear(); E.saveVehicles();
})();

// --- otthon és bútor (ADR-0033): „Itt lakom”, bútor a boltban, elhelyezés, mentés, hálózat-mentes ---
(() => {
  const E = G, P = E.player;
  const lak = World.townsOnIsland().flatMap(t => World.housesIn(t.x, t.y, t.r + 300)).filter(h => h.type === 'lakohaz' && !h.home);
  const h1 = lak[0], h2 = lak.find(h => h.seed !== h1.seed);
  const bolt = World.townsOnIsland().flatMap(t => World.housesIn(t.x, t.y, t.r + 300)).find(h => h.type === 'bolt');
  const reset = () => { P.money = 500; P.inHouse = null; P.riding = null; E.applyHomeDecor(null, null); E.showMsg(''); E.navClear(); for (const k of ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']) E.keys[k] = false; };
  const test = (name, f) => { let ok = false; try { reset(); ok = f() === true; } catch (e) { console.error(e && e.stack || String(e)); } reset(); check('bútor: ' + name, ok); };
  const at = (z, dx = 0, dy = 0) => { P.ix = z.x + dx; P.iy = z.y + dy; };
  const home = () => { E.enterHouse(h1); return E.homeLayout(P.inHouse.rw, P.inHouse.rh); };
  const shop = () => { E.enterHouse(bolt); P_noSale(); return E.shopLayout(P.inHouse.rw, P.inHouse.rh); };
  const watch = f => { const o = { bad: 0, texts: [] }; for (const m of ['fillRect', 'arc', 'moveTo', 'lineTo', 'translate', 'scale', 'fillText', 'strokeRect']) ctxStub[m] = (...a) => { if (a.some(v => typeof v === 'number' && !Number.isFinite(v))) o.bad++; if (m === 'fillText') o.texts.push(String(a[0])); }; try { f(); } finally { for (const m of ['fillRect', 'arc', 'moveTo', 'lineTo', 'translate', 'scale', 'fillText', 'strokeRect']) delete ctxStub[m]; } return o; };
  test('a katalógus: 23 fajta 4 részlegben, fix árak, ikon mindegyiknek (nem dob)', () => E.DECOR_KEYS.length === 23 && ['butor', 'elektro', 'barkacs', 'sport'].every(c => E.furnKeys(c).length >= 5) && E.DECOR_KEYS.every(k => E.DEPT[E.DECOR[k].cat]) && E.DECOR_KEYS.every(k => Number.isInteger(E.DECOR[k].price) && E.DECOR[k].price >= 60 && /^[A-ZÁÉÍÓÖŐÚÜŰ]+$/.test(E.DECOR[k].label)) && (E.DECOR_KEYS.forEach(k => E.drawDecor(k, 10, 10, 24)), true));
  test('a lakóházban az „ITT LAKOM” lábtörlő beállítja az otthont; az otthonon kívül nincs bútor-hely hatása; más háznál másik otthon', () => {
    const L = home(); if (E.isHome(h1)) return false; at(L.claim); E.onUse();
    if (!E.isHome(h1) || E.home.seed !== h1.seed || !/ITT LAKOM/.test(E.hudMsg.text)) return false;
    E.leaveHouse(); E.enterHouse(h2); const L2 = E.homeLayout(P.inHouse.rw, P.inHouse.rh); if (E.isHome(h2)) return false; at(L2.decorSlots[0]); E.onUse(); if (E.decor.placed[0]) return false;
    at(L2.claim); E.onUse(); return E.isHome(h2) && !E.isHome(h1);
  });
  test('az elrendezés: 6 hely a szobán belül, a bútorokat, ágyat, hűtőt, kijárat útját és egymást nem fedik (minden szobaméret)', () => [[620, 440], [720, 440], [620, 520], [720, 520], [670, 480]].every(([rw, rh]) => {
    const L = E.homeLayout(rw, rh), ov = (a, b) => Math.abs(a.x - b.x) < (a.w + b.w) / 2 && Math.abs(a.y - b.y) < (a.h + b.h) / 2;
    const fixed = [L.bed, L.wardrobe, L.fridge, L.kitchenTable, L.chair, L.tree, L.cabinet, L.rug, { ...L.exit, w: 52, h: 24 }, L.claim];
    return L.decorSlots.length === 6 && L.decorSlots.every(z => z.x - z.w / 2 >= 4 && z.x + z.w / 2 <= rw - 4 && z.y - z.h / 2 >= 4 && z.y + z.h / 2 <= rh - 4 && !fixed.some(f => ov(z, f))) && L.decorSlots.every((a, i) => L.decorSlots.every((b, j) => j <= i || !ov(a, b)));
  }));
  test('az otthonban E a helynél leteszi a megvett bútort (a következőt körbe), újabb E felveszi; nem tesz le kétszer ugyanazt; nincs mit letenni → üzenet', () => {
    const L = home(); at(L.claim); E.onUse(); at(L.decorSlots[0]); E.onUse(); if (!/NINCS MIT LETENNI/.test(E.hudMsg.text)) return false;
    P.money = 1e5; E.buyDecor('lampa'); E.buyDecor('tv');
    at(L.decorSlots[0]); E.onUse(); if (E.decor.placed[0] !== 'lampa') return false;
    at(L.decorSlots[1]); E.onUse(); if (E.decor.placed[1] !== 'tv') return false;
    at(L.decorSlots[2]); E.onUse(); if (E.decor.placed[2] !== null) return false;     // csak két bútor van, mindkettő kint
    at(L.decorSlots[0]); E.onUse(); return E.decor.placed[0] === null && E.decor.placed.filter(Boolean).length === 1 && E.decor.own.lampa === true;
  });
  test('az ágy, a hűtő, a szekrény, a fa és a kijárat az otthonban változatlan (a bútor-hely nem nyeli el)', () => {
    const L = home(); at(L.claim); E.onUse(); at(L.fridge); E.onUse(); if (E.menuKind() !== 'hut') return false; P.fridgeOpen = false;
    at(L.bed); E.onUse(); if (!P.inBed) return false; P.inBed = false; at(L.exit); E.onUse(); return !P.inHouse;
  });
  test('mentés: a localStorage-ban, újratöltés után ugyanaz; a sérült adat tisztítva (ismeretlen bútor, kétszer, nem megvett, rossz seed, tömb/szöveg)', () => {
    P.money = 1e5; E.claimHome(h1); E.buyDecor('kep'); E.buyDecor('tv'); const L = home(); at(L.decorSlots[0]); E.onUse(); at(L.decorSlots[1]); E.onUse();
    const saved = [localStorage.getItem('cica.home'), localStorage.getItem('cica.decor')]; if (!saved[0] || !saved[1]) return false;
    E.applyHomeDecor(JSON.parse(saved[0]), JSON.parse(saved[1])); if (E.home.seed !== h1.seed || E.decor.placed.filter(Boolean).length !== 2 || !E.decor.own.kep) return false;
    const c = E.cleanHomeDecor(-5, { own: ['kep', 'xx', '__proto__', 'kep', 'tv'], placed: ['tv', 'tv', 'zongora', 'xx', null, 'kep', 'lampa'] });
    if (c.seed !== null || c.placed[0] !== 'tv' || c.placed[1] !== null || c.placed[2] !== null || c.placed[5] !== 'kep' || c.placed.length !== 6 || Object.keys(c.own).sort().join() !== 'kep,tv') return false;
    const d = E.cleanHomeDecor(1.5, 'x'), e = E.cleanHomeDecor('7', [1]), f = E.cleanHomeDecor(2 ** 60, { own: 'tv', placed: 'tv' });
    return d.seed === null && e.seed === null && f.seed === null && Object.keys(d.own).length === 0 && Object.keys(f.own).length === 0 && d.placed.every(x => x === null);
  });
  test('fiók: a buildProgress viszi az otthont és a bútort, az applyProgress ugyanazon a tisztítón át tölti vissza', () => {
    P.money = 1e5; E.claimHome(h1); E.buyDecor('akvarium'); const L = home(); at(L.decorSlots[3]); E.onUse(); E.leaveHouse();
    const pr = JSON.parse(JSON.stringify(E.buildProgress())); if (pr.home !== h1.seed || !pr.decor || pr.decor.placed[3] !== 'akvarium') return false;
    E.applyHomeDecor(null, null); if (E.home.seed !== null) return false;
    E.applyProgress({ ...pr, decor: { own: ['akvarium', 'hack'], placed: [null, null, null, 'akvarium', 'hack', null] } }); return E.home.seed === h1.seed && E.decor.placed[3] === 'akvarium' && E.decor.placed[4] === null;
  });
  test('rajz: az otthon (lábtörlő, helyek, bútor) és a bútor-polc NaN nélkül; NAGYBETŰS nevek és árak', () => {
    P.money = 1e5; E.claimHome(h1); E.buyDecor('kanape'); let L = home(); at(L.decorSlots[2]); E.onUse();
    const w0 = watch(() => E.drawInterior()); if (w0.bad || !w0.texts.some(t => /OTTHON/.test(t))) return false;
    E.leaveHouse(); const S = shop(); at(S.goods.find(g => g.name === 'kanape')); const w = watch(() => E.drawInterior());   // a kijelölt áru kártyája: kép, szó, MEGVAN
    return !w.bad && w.texts.includes('BÚTOR') && w.texts.includes('KANAPÉ') && w.texts.includes('MEGVAN') && w.texts.includes('✓') && w.texts.includes('120 Ft');
  });
  test('a szezonális gyümölcs: csak a saját évszakában van a polcon (üres hely nélkül); az NPC sem választ mást', () => {
    shop(); let ok = true;
    for (const [season, has] of [[0, true], [1, true], [2, false], [3, false]]) {
      E.setWorldClock(() => season * 480 + 100);
      const S = E.shopLayout(P.inHouse.rw, P.inHouse.rh); if (S.goods.some(g => g.name === 'eper') !== has) ok = false;
      if (!has && E.roomNpcs(P.inHouse, 5, season * 480 + 100).some(n => n.item === 'eper')) ok = false;
    }
    E.setWorldClock(() => Date.now() / 1000);
    return ok && E.inStock('kifli', 3) && E.inStock('banan', 2) && !E.inStock('narancs', 1) && E.inStock('narancs', 3);
  });
})();

// --- iskola (ADR-0034): feladatok, csillag, jutalom, szintek, mentés, tanár-taps ---
(() => {
  const E = G, P = E.player;
  const sch = World.townsOnIsland().flatMap(t => World.housesIn(t.x, t.y, t.r + 300)).find(h => h.type === 'iskola');
  const reset = () => { P.money = 500; P.inHouse = null; P.sitting = null; P.quiz = null; E.school.stars = 0; E.showMsg(''); E.navClear(); for (const k of ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']) E.keys[k] = false; };
  const test = (name, f) => { let ok = false; try { reset(); ok = f() === true; } catch (e) { console.error(e && e.stack || String(e)); } reset(); check('iskola: ' + name, ok); };
  const sit = () => { E.enterHouse(sch); const L = E.schoolLayout(P.inHouse.rw, P.inHouse.rh); P.ix = L.desks[0].x; P.iy = L.desks[0].y + L.desks[0].h / 2 + 12; E.onUse(); return L; };
  const LET = 'aáeimortu', watch = f => { const o = { bad: 0, texts: [] }; for (const m of ['fillRect', 'arc', 'moveTo', 'lineTo', 'fillText']) ctxStub[m] = (...a) => { if (a.some(v => typeof v === 'number' && !Number.isFinite(v))) o.bad++; if (m === 'fillText') o.texts.push(String(a[0])); }; try { f(); } finally { for (const m of ['fillRect', 'arc', 'moveTo', 'lineTo', 'fillText']) delete ctxStub[m]; } return o; };
  test('a szavak és betűk csak a tanultak (a á e i m o r t u); minden képes szónak van képe', () => Object.keys(E.SCHOOL_PICS).every(w => w.split('').every(c => LET.includes(c))) && Object.values(E.SCHOOL_POOL).every(p => p.every(w => w in E.SCHOOL_PICS)));
  test('leülve feladat nyílik, a FELÁLLOK soron indul; a panel menü (iskola), a második E feláll', () => { sit(); return P.sitting === 0 && E.menuKind() === 'iskola' && !!P.quiz && P.quiz.sel === 3 && P.quiz.choices.length === 3; });
  test('300 feladat: mindhárom fajta, 3 különböző válasz, pontosan egy helyes, a szint szerinti szavak/számok; 1. szinten nincs kivonás', () => {
    const seen = {}; for (let lv = 1; lv <= 2; lv++) { E.school.stars = lv === 1 ? 0 : 5;
      for (let i = 0; i < 150; i++) { const q = E.newQuiz(); seen[q.type] = true; if (q.level !== lv || new Set(q.choices.map(c => c.key)).size !== 3 || !(q.ans >= 0 && q.ans < 3)) return false;
        if (q.type === 'kep' && (!E.SCHOOL_POOL[lv].includes(q.word) || q.choices[q.ans].key !== q.word)) return false;
        if (q.type === 'betu' && (q.choices[q.ans].key !== q.word[q.at].toUpperCase() || !q.choices.every(c => LET.toUpperCase().includes(c.key)))) return false;
        if (q.type === 'szam') { const res = q.op === '+' ? q.a + q.b : q.a - q.b; if (+q.choices[q.ans].key !== res || res < 0 || res > 10 || q.a < 1 || q.b < 1 || (lv === 1 && q.op !== '+')) return false; } } }
    return seen.kep && seen.betu && seen.szam; });
  test('a helyes válasz: ⭐ +1, +20 Ft, új feladat, üzenet; a tanár tapsol; hibára nincs büntetés, PRÓBÁLD ÚJRA, a feladat marad', () => {
    sit(); const q = P.quiz, wrong = [0, 1, 2].find(i => i !== q.ans); P.money = 100;
    P.quiz.sel = wrong; E.onUse(); if (P.quiz !== q || E.school.stars !== 0 || P.money !== 100 || !/PRÓBÁLD ÚJRA/.test(E.hudMsg.text) || !q.wrong[wrong]) return false;
    P.quiz.sel = q.ans; E.onUse(); return E.school.stars === 1 && P.money === 120 && P.quiz !== q && /HELYES/.test(E.hudMsg.text) && P.sitting === 0;
  });
  test('az 5. csillag: ISKOLAI CSILLAG jelvény +50 Ft, 2. szint; a rossz válasz után a helyes is kijelölhető; érvénytelen index semmi', () => {
    sit(); E.school.stars = 4; P.money = 0; const q = P.quiz; if (E.answerQuiz(7).ok || E.answerQuiz(-1).ok || E.answerQuiz(1.5).ok) return false;
    const r = E.answerQuiz(q.ans); return E.school.stars === 5 && P.money === 70 && E.schoolBadges() === 1 && E.schoolLevel() === 2 && /JELVÉNY.*2\. SZINT/.test(r.msg);
  });
  test('billentyű és koppintás: a ↑↓ a sorokat járja (FELÁLLOK is), a koppintás a sorra kiválaszt és megerősít', () => {
    sit(); const q = P.quiz; E.menuNav(1); if (q.sel !== 0) return false; E.menuNav(-1); if (q.sel !== 3) return false;
    const M = E.menuLayout(E.W, E.H); if (M.rows.length !== 4 || !M.rows.every(r => r.h >= 24 && r.y + r.h <= E.H)) return false;
    const r = M.rows[q.ans]; E.handleTap(r.x + r.w / 2, r.y + r.h / 2); return E.school.stars === 1;
  });
  test('a FELÁLLOK sor feláll és törli a feladatot; kilépés is', () => { sit(); E.onUse(); if (P.sitting !== null || P.quiz) return false; sit(); E.leaveHouse(); return P.quiz === null; });
  test('telefonon (568×320) a panel a képen belül, a sorok ≥ 24 px', () => { try { window.innerWidth = 568; window.innerHeight = 320; E.resize(); sit(); const M = E.menuLayout(E.W, E.H); return M.y + M.h <= E.H && M.x + M.w <= E.W && M.rows.every(r => r.h >= 24); } finally { window.innerWidth = 1280; window.innerHeight = 720; E.resize(); } });
  test('rajz: mindhárom fajta, NaN nélkül; fejléc ⭐/🎖; a tanár-taps látszik 2,5 mp-ig', () => {
    sit(); for (let i = 0; i < 3; i++) { const q = E.newQuiz(); const w = watch(() => E.drawInterior()); if (w.bad || !w.texts.some(t => /ISKOLA 1\. SZINT/.test(t)) || !w.texts.includes('FELÁLLOK')) return false; }
    E.setSchoolCheer(1e9); const none = watch(() => E.drawInterior()).texts.includes('👏'); E.setSchoolCheer(-1e9); return !none;
  });
  test('mentés: cica.school; a sérült érték 0 (negatív, tört, szöveg, óriás); fiók: buildProgress.school', () => {
    E.school.stars = 7; E.answerQuiz(0); E.school.stars = 12; E.applySchool(E.cleanStars(JSON.parse(JSON.stringify(E.buildProgress())).school));
    if (E.school.stars !== 12) return false; return [-1, 1.5, '5', null, 2 ** 60, NaN].every(v => E.cleanStars(v) === 0) && E.cleanStars(33) === 33;
  });
})();

// --- strand (ADR-0035): napágy, fagyis kocsi, vízibicikli-bérlés, átöltöző fülke, öböl, rajz ---
(() => {
  const E = G, P = E.player, B = E.beach();
  const reset = () => { P.money = 500; P.inHouse = null; P.riding = null; P.lounge = null; P.holding = ''; E.closeList(); E.setRental(null); E.showMsg(''); E.navClear(); for (const k of ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']) E.keys[k] = false; for (const k of Object.keys(E.wardrobe)) delete E.wardrobe[k]; for (const k of Object.keys(E.wear)) delete E.wear[k]; };
  const test = (name, f) => { let ok = false; try { reset(); ok = f() === true; } catch (e) { console.error(e && e.stack || String(e)); } reset(); check('strand: ' + name, ok); };
  const at = (o, dx = 0, dy = 0) => { P.x = o.x + dx; P.y = o.y + dy; };
  const key = k => listeners.keydown({ key: k, preventDefault() {} });
  const watch = f => { const o = { bad: 0, texts: [] }; for (const m of ['fillRect', 'arc', 'moveTo', 'lineTo', 'fillText', 'ellipse', 'translate', 'quadraticCurveTo']) ctxStub[m] = (...a) => { if (a.some(v => typeof v === 'number' && !Number.isFinite(v))) o.bad++; if (m === 'fillText') o.texts.push(String(a[0])); }; try { f(); } finally { for (const m of ['fillRect', 'arc', 'moveTo', 'lineTo', 'fillText', 'ellipse', 'translate', 'quadraticCurveTo']) delete ctxStub[m]; } return o; };
  test('a strand elérhető (World.beach), a rajzlistában a napágyak, a kocsi, a bódé és a fülke ott vannak', () => {
    at(B.booth, 0, 80); const kinds = E.buildDrawList().filter(e => e.type === 'strand').map(e => e.kind);
    return !!B && kinds.filter(k => k === 'agy').length === 18 && kinds.filter(k => k === 'var').length === 4 && ['truck', 'booth', 'cabin'].every(k => kinds.includes(k));
  });
  test('a kocsi, a bódé és a fülke szilárd (kitolják a játékost, az útkereső kerüli); a napágy nem szilárd', () => {
    const o = E.collectObstacles(B.truck.x, B.truck.y, 200); if (!B.truck || o.rects.length < 3) return false;
    for (const z of [B.truck, B.booth, B.cabin]) { at(z, 2, 2); E.collideFences(P, 8); if (!(Math.abs(P.x - z.x) >= z.w / 2 || Math.abs(P.y - z.y) >= z.h / 2)) return false; }
    const l = B.loungers[0]; at(l); const x = P.x, y = P.y; E.collideFences(P, 8); return P.x === x && P.y === y && !E.blockedAt(l.x, l.y, 10);
  });
  test('napágy: E rafekszik (a játékos a napágyon, a nyilak felkeltik, az E is); fekve a rajzlistában nincs álló játékos', () => {
    const l = B.loungers[2]; at(l, 0, 40); if (E.beachTarget(P.x, P.y).kind !== 'agy') return false;
    E.onUse(); if (P.lounge !== 2 || P.x !== l.x || P.y !== l.y || E.buildDrawList().some(e => e.type === 'player') || !E.buildDrawList().some(e => e.kind === 'agy' && e.occ)) return false;
    E.updatePlayer(0.1); if (P.lounge !== 2) return false;                       // mozdulat nélkül fekve marad
    E.keys.ArrowLeft = true; E.updatePlayer(0.05); E.keys.ArrowLeft = false; if (P.lounge !== null) return false;
    E.lieDown(1); E.onUse(); return P.lounge === null && E.buildDrawList().some(e => e.type === 'player');
  });
  test('fagyi: a kocsinál E panelt nyit (4 íz + BEZÁR, a BEZÁR soron), vásárlás: levon, a kézbe kerül, ICE_EAT mp után elfogy; kevés pénz / telt kéz: üzenet, semmi változás', () => {
    at(B.truck, -B.truck.w / 2 - 20, 0); if (E.beachTarget(P.x, P.y).kind !== 'fagyi') return false;
    E.onUse(); const L = P.list; if (E.menuKind() !== 'lista' || L.rows.length !== 5 || L.sel !== 4) return false;
    E.menuNav(1); if (L.sel !== 0) return false; P.money = 50; E.onUse(); if (P.money !== 50 || P.holding || !/KEVÉS/.test(E.hudMsg.text)) return false;
    P.money = 500; P.holding = 'maci'; E.onUse(); if (P.money !== 500 || P.holding !== 'maci' || !/TEDD LE/.test(E.hudMsg.text)) return false;
    P.holding = ''; E.onUse(); if (P.money !== 440 || P.holding !== 'fagyi_v' || P.list) return false;
    E.iceTick(); if (P.holding !== 'fagyi_v') return false;
    for (let i = 0; i < 8; i++) { E.setTime(E.time + 1); E.iceTick(); } return P.holding === '';
  });
  test('fagyi: kint az E megeszi (nem a szatyorba / földre kerül); minden íz ára és képe; a panel koppintással is vesz', () => {
    P.money = 500; if (!E.buyIce('fagyi_k').ok || P.money !== 390) return false; at(B.cabin, 0, 200); E.onUse(); if (P.holding !== '' || !/FINOM/.test(E.hudMsg.text)) return false;
    if (E.BEACH_ICE.length !== 4 || !E.BEACH_ICE.every(r => Number.isInteger(r.price) && r.price >= 60 && /^[A-ZÁÉÍÓÖŐÚÜŰ ]+$/.test(r.label))) return false;
    at(B.truck, -B.truck.w / 2 - 20, 0); E.onUse(); const M = E.menuLayout(E.W, E.H), q = M.rows[1]; E.handleTap(q.x + q.w / 2, q.y + q.h / 2); return P.holding === 'fagyi_e' && P.money === 320;
  });
  test('bérlés: a bódénál E panelt nyit; 100 Ft-ért a játékos a vízibiciklin ül az öbölben (a mólónál); kevés pénz: nem; kétszer nem', () => {
    at(B.booth, 0, B.booth.h / 2 + 24); if (E.beachTarget(P.x, P.y).kind !== 'berles') return false;
    E.onUse(); P.money = 90; E.menuNav(1); E.onUse(); if (P.riding || P.money !== 90 || !/KEVÉS/.test(E.hudMsg.text)) return false;
    P.money = 300; E.onUse(); const v = P.riding; if (!v || !v.ped || P.money !== 200 || !E.rental || E.rentalLeft() < E.RENT_TIME - 2 || !World.inBay(v.x, v.y, 22) || P.list) return false;
    return !E.rentPedal().ok && P.money === 200;
  });
  test('a bérelt vízibicikli az öbölben marad: minden irányba hajtva (nyíl és koppintás) sosem hagyja el a bója-keretet, nem kerül a mentett járművek közé', () => {
    P.money = 500; E.rentPedal(); const v = P.riding, before = JSON.stringify([...E.movedVehicles.keys()]);
    for (const dir of [{ ArrowUp: 1 }, { ArrowDown: 1 }, { ArrowLeft: 1 }, { ArrowRight: 1 }, { ArrowUp: 1, ArrowLeft: 1 }, { ArrowDown: 1, ArrowRight: 1 }]) {
      for (const k of Object.keys(dir)) E.keys[k] = true;
      for (let i = 0; i < 200; i++) { E.updateDriving(0.05); if (!World.inBay(v.x, v.y, 21.5)) return false; }
      for (const k of Object.keys(dir)) E.keys[k] = false;
    }
    const c = E.clampToBay(B.bay.x0 - 900, B.bay.y1 + 900); if (!World.inBay(c.x, c.y, 21.5)) return false;
    return JSON.stringify([...E.movedVehicles.keys()]) === before && P.riding === v;
  });
  test('a bérlés lejár: a bicikli visszamegy, a játékos a partra kerül (szabad helyre, járható sávra); az E is lezárja; a mentés nem kapja meg', () => {
    P.money = 500; E.rentPedal(); const raw = () => localStorage.getItem('cica.vehicles2') || '';
    P.riding.x = B.bay.x0 + 100; E.setRental({ until: -1e9 }); E.rentalTick(); if (P.riding || E.rental || Math.hypot(P.x - B.landing.x, P.y - B.landing.y) > 1 || !/IDŐ LEJÁRT/.test(E.hudMsg.text)) return false;
    if (E.blockedAt(P.x, P.y, 12)) return false;
    E.rentPedal(); E.onUse(); if (P.riding || E.rental || Math.hypot(P.x - B.landing.x, P.y - B.landing.y) > 1) return false;
    return !/"rent"/.test(raw());
  });
  test('az idő HUD: a hátralévő idő NAGY számmal; a vízibicikli kirajzolódik (NaN nélkül) mozgásban is, a bódé-jel is', () => {
    P.money = 500; E.rentPedal(); P.riding.speed = 120; const w = watch(() => { E.drawCity(); E.drawHud(); });
    return !w.bad && w.texts.some(t => /^🚲 \d:\d\d$/.test(t)) && E.buildDrawList().some(e => e.type === 'boat' && e.ped);
  });
  test('átöltöző fülke (ADR-0041): E fürdőruhára vált (a ruha ott marad), második E visszaadja; nincs panel, nem von le pénzt', () => {
    E.applyClothes({ own: ['zokni'], wear: { zokni: 'zokni' } }); P.money = 1000; at(B.cabin, -B.cabin.w / 2 - 14, 0); if (E.beachTarget(P.x, P.y).kind !== 'fulke') return false;
    E.onUse(); if (E.menuKind() === 'ruha' || !E.swim || E.outfitCode() !== 'f' || E.stash.zokni !== 'zokni' || P.money !== 1000) return false;
    E.onUse(); const ok = !E.swim && E.wear.zokni === 'zokni' && E.outfitCode() === 'z' && /VISSZAKAPTAD/.test(E.hudMsg.text); E.applyClothes({ own: [], wear: {} }); return ok;
  });
  test('a panelnél (lista / ruha) kint áll a játékos; oldalra lépés bezárja; a BEZÁR sor is', () => {
    at(B.truck, -B.truck.w / 2 - 20, 0); E.onUse(); const x = P.x, y = P.y; E.keys.ArrowUp = true; E.updatePlayer(0.2); E.keys.ArrowUp = false; if (!E.menuActive() || P.x !== x || P.y !== y) return false;
    E.keys.ArrowLeft = true; E.updatePlayer(0.1); E.keys.ArrowLeft = false; if (E.menuActive()) return false;
    E.openIceMenu(); E.onUse(); return !E.menuActive();
  });
  test('rajz: a strand, a panelek (fagyi, bérlés) és a teljes térkép STRAND jele NaN nélkül; a súgósor a strandon a valódi E-t mutatja', () => {
    at(B.loungers[1], 0, 70); const w = watch(() => E.drawCity()); if (w.bad) return false;
    E.openIceMenu(); const w2 = watch(() => E.drawMenuPanel()); if (w2.bad || !['VANÍLIA', 'EPER', 'CSOKI', 'KÉT GOMBÓC', 'BEZÁR'].every(t => w2.texts.includes(t))) return false; E.closeList();
    E.openRentMenu(); const w3 = watch(() => E.drawMenuPanel()); if (w3.bad || !w3.texts.includes('5 PERC') || !w3.texts.includes('BEZÁR')) return false; E.closeList();
    at(B.loungers[1], 0, 20); if (!/napozás/.test(E.controlsHint())) return false;
    E.openMap(); const w4 = watch(() => E.drawFullMap()); E.closeMap(); return !w4.bad && w4.texts.includes('STRAND');
  });
  test('homokvár (ADR-0037): 8 lépésben épül, kész vár után csak a második E (4 mp-en belül) kezdi újra; mentett és tisztított', () => {
    const c = B.castles[0]; at(c, 0, -60); E.castles.fill(0); if (E.beachTarget(P.x, P.y).kind !== 'var') return false;
    for (let i = 1; i <= 8; i++) { E.onUse(); if (E.castles[0] !== i) return false; }
    E.onUse(); if (E.castles[0] !== 8 || !/KÉSZ A VÁR/.test(E.hudMsg.text)) return false;
    E.onUse(); if (E.castles[0] !== 0) return false;
    E.castles[1] = 5; E.saveCastles(); const k = JSON.parse(localStorage.getItem('cica.castle')); if (k[1] !== 5) return false;
    const d = E.cleanCastles([3, 99, -1, 'x', 7]); if (d.join() !== '3,0,0,0') return false;
    for (let n = 0; n <= 8; n++) { E.castles[0] = n; const w = watch(() => E.drawCity()); if (w.bad) return false; }
    E.castles.fill(0); return true;
  });
  test('sziget: bérlés → hajózás a szigetre → partraszállás (a bicikli kikötve áll) → ugrálóvár → vissza a biciklire; lejáratkor a partra kerül', () => {
    const I = B.isle; P.money = 500; E.openRentMenu(); E.player.list.sel = 0; E.listConfirm(); if (!P.riding || !P.riding.ped) return false;
    P.riding.x = I.x + I.r + 60; P.riding.y = I.y; P.x = P.riding.x; P.y = P.riding.y;
    E.toggleVehicle(); if (!P.isle || P.riding || !E.rentalParked() || Math.hypot(P.x - I.x, P.y - I.y) > I.r) return false;
    P.x = I.x + 4000; P.y = I.y; E.collideCoast(P, 0); if (Math.hypot(P.x - I.x, P.y - I.y) > I.r) return false;   // a szigeten a korong a világ
    at(B.bounce, 0, 70); const t = E.beachTarget(P.x, P.y); if (!t || t.kind !== 'ugral') return false; E.onUse(); if (P.bounce == null) return false;
    const w = watch(() => E.drawCity()); if (w.bad) return false; E.onUse(); if (P.bounce != null) return false;
    const pk = E.rentalParked(); P.x = pk.x - 40; P.y = pk.y; P.x = I.x + I.r - 30; P.y = I.y; const t2 = E.beachTarget(pk.x - 20, pk.y); if (!t2 || t2.kind !== 'bicikli') return false;
    t2.act(); if (!P.riding || !P.riding.ped || P.isle || E.rentalParked()) return false;
    P.riding.x = I.x + I.r + 60; P.riding.y = I.y; E.toggleVehicle(); if (!P.isle) return false;
    E.endRental('x'); return !P.isle && !P.riding && Math.abs(P.x - B.landing.x) < 1;
  });
  test('fókák szigete (ADR-0053): partraszállás minden irányból szabad helyre, minden fóka etethető (hal repül, tapsol), a sziget a világ határa, vissza a biciklire', () => {
    const F = B.seal; P.money = 500;
    for (let k = 0; k < 16; k++) {
      if (!E.rental) { E.rentPedal(); if (!P.riding) return false; }
      const a = k * Math.PI / 8; P.riding.x = F.x + Math.cos(a) * (F.r + 125); P.riding.y = F.y + Math.sin(a) * (F.r + 125); E.toggleVehicle();
      if (P.isle !== 2 || P.riding || !/FÓK/.test(E.hudMsg.text) || Math.hypot(P.x - F.x, P.y - F.y) > F.r || E.blockedAt(P.x, P.y, 10)) return false;
      const e = E.clampToIsland(F.x + Math.cos(a) * 900, F.y + Math.sin(a) * 900), bt = E.beachTarget(e.x, e.y); if (!bt || bt.kind !== 'bicikli') return false; bt.act(); if (!P.riding || P.isle) return false;
    }
    P.riding.x = F.x + F.r + 60; P.riding.y = F.y; E.toggleVehicle(); const t0 = E.time;
    try {
      for (const q of B.seals) {
        P.x = q.x; P.y = q.y + 40; const t = E.beachTarget(P.x, P.y); if (!t || t.kind !== 'foka' || t.i !== q.i || !/fóka/.test(E.controlsHint())) return false;
        E.onUse(); if (!E.sealMood(q.i).fly || E.sealMood(q.i).joy || watch(() => E.drawCity()).bad) return false;
        E.setTime(E.time + 1); if (!E.sealMood(q.i).joy || watch(() => E.drawCity()).bad) return false; E.setTime(E.time + 3); if (E.sealMood(q.i).joy) return false;
      }
      if (E.buildDrawList().filter(e => e.kind === 'foka' && !e.swim).length !== 5) return false;
    } finally { E.setTime(t0); }
    P.x = F.x + 4000; P.y = F.y; E.collideCoast(P, 0); if (Math.hypot(P.x - F.x, P.y - F.y) > F.r) return false;
    for (let t = 0; t < 200; t += 1.7) if (!E.sealSwim(F, t).every(q => World.inBay(q.x, q.y, 10))) return false;
    E.endRental('x'); return !P.isle && !P.riding;
  });
  test('az öböl közepén is látszanak a bóják és a móló felé a strand; a két sziget közt végig lehet hajózni', () => {
    P.money = 500; E.rentPedal(); const v = P.riding, F = B.seal; for (let i = 0; i < 4000 && Math.hypot(v.x - F.x, v.y - F.y) > F.r + 80; i++) { const d = Math.hypot(F.x - v.x, F.y - v.y); E.movePedal(v, (F.x - v.x) / d * 5, (F.y - v.y) / d * 5, 0.03); }
    P.x = v.x; P.y = v.y; const out = Math.hypot(v.x - F.x, v.y - F.y) <= F.r + 80 && !watch(() => E.drawCity()).bad; E.endRental(); return out;
  });
  test('telefonon (568×320) a fagyi- és bérlés-panel a képen belül, a sorok ≥ 24 px', () => {
    try { window.innerWidth = 568; window.innerHeight = 320; E.resize(); E.openIceMenu(); const M = E.menuLayout(E.W, E.H); const ok1 = M.y + M.h <= E.H && M.rows.every(r => r.h >= 24); E.closeList(); E.openRentMenu(); const M2 = E.menuLayout(E.W, E.H); return ok1 && M2.y + M2.h <= E.H && M2.rows.every(r => r.h >= 24); }
    finally { window.innerWidth = 1280; window.innerHeight = 720; E.resize(); }
  });
})();

// --- busz és vonat (ADR-0040): felszállás, utazás, leszállás, rajz ---
(() => {
  const E = G, P = E.player, lines = E.transitLines(), L = lines.find(l => l.kind === 'bus'), V = lines.find(l => l.kind === 'vonat');
  const clock = t => E.setWorldClock(() => t);
  const test = (name, f) => { let ok = false; try { P.ride = null; P.riding = null; P.inHouse = null; P.holding = ''; E.navClear(); ok = f() === true; } catch (e) { console.error(e && e.stack || String(e)); } P.ride = null; E.setWorldClock(() => Date.now() / 1000); check('busz/vonat: ' + name, ok); };
  const near = (line, idx) => { const s = line.stops[idx]; P.x = s.x + 20; P.y = s.y + 20; };
  const tWhen = (line, idx) => { for (let t = 0; t < line.period * 3; t += 0.5) if (E.setWorldClock(() => t) || true) { if ([0, 1, 2].some(k => k < line.fleet && World.transitAt(line, k, t).at === idx)) return t; } return 0; };
  test('megállónál, amikor áll a jármű: E felszáll (P.ride), a játékos a jármű helyén megy, közben mozdulat nem visz; E menet közben nem száll le', () => {
    const t0 = tWhen(L, 0); clock(t0); near(L, 0); if (E.transitStopNear(P.x, P.y).line !== L) return false;
    E.onUse(); if (!P.ride || P.ride.line !== L) return false;
    clock(t0 + 20); E.transitTick(); const v = World.transitAt(L, P.ride.k, t0 + 20); if (Math.hypot(P.x - v.x, P.y - v.y) > 1e-6) return false;
    const before = [P.x, P.y]; E.keys.ArrowLeft = true; E.updatePlayer(0.2); E.keys.ArrowLeft = false; if (P.x !== before[0] || P.y !== before[1]) return false;
    if (v.at >= 0) return false; E.onUse(); return !!P.ride && /MEGÁLLÓ/.test(E.hudMsg.text);
  });
  test('a célmegállóban az E leszállít (a megálló mellett, szabadon); ismét felszállni lehet', () => {
    const t0 = tWhen(L, 0); clock(t0); near(L, 0); E.onUse(); const k = P.ride.k; const arrive = (() => { for (let t = t0 + 1; t < t0 + L.period; t += 0.5) if (World.transitAt(L, k, t).at === 1) return t; return -1; })(); if (arrive < 0) return false;
    clock(arrive); E.transitTick(); E.onUse(); if (P.ride) return false;
    const s = L.stops[1]; return Math.hypot(P.x - s.x, P.y - s.y) < 200 && /LESZÁLLTÁL/.test(E.hudMsg.text);
  });
  test('felszállás nélküli megállónál: ha nem áll jármű, az E üzenetet ad a hátralévő időről (mp), nem száll fel', () => {
    let t = -1; for (let x = 0; x < L.period && t < 0; x += 1) if (![0, 1, 2].some(k => k < L.fleet && World.transitAt(L, k, x).at === 0)) t = x; if (t < 0) return false;
    clock(t); near(L, 0); E.onUse(); return !P.ride && /MP MÚLVA/.test(E.hudMsg.text);
  });
  test('a vonat is: felszállás, utazás, a két megálló között a kamera a vonaton; a rajz (belső, jármű, megálló, sín) NaN nélkül minden időpontban', () => {
    let bad = 0; for (const m of ['arc', 'moveTo', 'lineTo', 'fillRect', 'fillText', 'ellipse', 'strokeRect']) ctxStub[m] = (...a) => { if (a.some(v => typeof v === 'number' && !Number.isFinite(v))) bad++; };
    try {
      const t0 = tWhen(V, 0); clock(t0); near(V, 0); E.onUse(); if (!P.ride || P.ride.line !== V) return false;
      for (const dt of [0, 3, 7, 12, 20]) { clock(t0 + dt); E.transitTick(); E.drawCity(); E.drawHud(); }
      P.ride = null; near(V, 1); E.drawCity();
    } finally { for (const m of ['arc', 'moveTo', 'lineTo', 'fillRect', 'fillText', 'ellipse', 'strokeRect']) ctxStub[m] = () => {}; }
    return bad === 0;
  });
  test('a rajzlistában a megálló és a jármű ott van; amelyiken ülünk, az nincs; a súgósor a megállónál „felszállás”, utazás közben „leszállás”', () => {
    const t0 = tWhen(L, 0); clock(t0); near(L, 0); let list = E.buildDrawList(); if (!list.some(e => e.type === 'megallo' && e.line === L) || !list.some(e => e.type === 'transit' && e.line === L)) return false;
    if (!/felszállás/.test(E.controlsHint())) return false;
    E.onUse(); list = E.buildDrawList(); const k = P.ride.k; if (list.some(e => e.type === 'transit' && e.line === L && e.k === k)) return false;
    return /leszállás/.test(E.controlsHint());
  });
  // --- vasúti átkelő (ADR-0050) ---
  const gate = World.transit().gates.find(g => g.kind === 'vonat' && g.road), arm = gate.arms[0], gc = Math.cos(gate.a) * arm.dir, gs = Math.sin(gate.a) * arm.dir;
  const gWhen = f => { for (let t = 0; t < gate.period; t += 0.1) if (f(World.gateState(gate, t))) return t; return -1; }, shut = gWhen(s => s.arm >= 1), open = gWhen(s => !s.red && s.arm === 0 && s.left === 0) + 1;
  const car = (back, spd) => { const w = gate.w / 4, a = Math.atan2(gs, gc), x = gate.x - gc * back - gs * w, y = gate.y - gs * back + gc * w; P.riding = { id: 'v_g', kind: 'auto', x, y, a, angle: a, speed: spd, color: '#f4a6c8', model: 'kabrio' }; P.x = x; P.y = y; return P.riding; };
  const along = v => (v.x - gate.x) * gc + (v.y - gate.y) * gs;
  test('a zárt sorompó megállítja a játékos autóját (üzenettel), a nyitott átengedi', () => {
    clock(shut); let v = car(300, 400); E.keys.ArrowUp = true; for (let i = 0; i < 90; i++) { E.updateDriving(0.03); E.checkTransitHits(0.03); }
    const stop = along(v) < -20 && /JÖN A VONAT/.test(E.hudMsg.text);
    clock(open); v = car(300, 400); for (let i = 0; i < 60; i++) { E.updateDriving(0.03); E.checkTransitHits(0.03); } E.keys.ArrowUp = false; return stop && along(v) > 60;
  });
  test('a sínről ki lehet hajtani zárt sorompónál is (csak a belépő oldal zárt)', () => {
    clock(shut); const v = car(0, 200); let ok = true; for (let i = 0; i < 40; i++) { const b = along(v); E.keys.ArrowUp = true; E.updateDriving(0.03); E.checkTransitHits(0.0001); if (along(v) < b - 3) ok = false; } E.keys.ArrowUp = false; return ok && along(v) > 120;
  });
  test('koppintásos vezetés: a piros átkelő előtt vár, a cél megmarad; nyitás után továbbmegy', () => {
    clock(shut); const v = car(420, 100), goal = { x: gate.x + gc * 260 - gs * gate.w / 4, y: gate.y + gs * 260 + gc * gate.w / 4 }; E.navSet(goal, [goal]);
    for (let i = 0; i < 300; i++) { E.updateDriving(0.03); E.checkTransitHits(0.03); } if (!E.nav.goal || along(v) > -gate.stop - 40 || v.speed !== 0) return false;
    clock(open); for (let i = 0; i < 300 && E.nav.goal; i++) { E.updateDriving(0.03); E.checkTransitHits(0.03); } return along(v) > 100;
  });
  test('két, a sínen hagyott saját jármű sem kerül egymásra, és egyik sem vész el', () => {
    let t = 0; while (World.transitAt(V, 0, t).v < 300) t += 0.5; clock(t); const c = World.transitCars(V, 0, t)[1], A = { x: c.x, y: c.y, angle: 0, speed: 0, kind: 'auto', color: '#fff', model: 'kabrio' };
    P.x = c.x - Math.sin(c.a) * 300; P.y = c.y + Math.cos(c.a) * 300; try { for (const id of ['own:ga', 'own:gb']) { E.setVehicleMoved(id, { ...A }); for (let i = 0; i < 5; i++) E.checkTransitHits(0.03); } const a = E.movedVehicles.get('own:ga'), b = E.movedVehicles.get('own:gb'); return !!a && !!b && Math.hypot(a.x - b.x, a.y - b.y) >= 130 && Math.hypot(a.x - c.x, a.y - c.y) > 50; }
    finally { for (const id of ['own:ga', 'own:gb']) { E.setVehicleMoved(id, { ...A }); E.movedVehicles.delete(id); } }
  });
  test('a vonat félretolja a sínen álló játékost és az otthagyott járművet is; a megállóban álló jármű nem tol', () => {
    let t = 0; while (World.transitAt(V, 0, t).v < 300) t += 0.5; clock(t); const c = World.transitCars(V, 0, t)[1]; P.x = c.x + 3; P.y = c.y + 3; E.setVehicleMoved('own:gt', { x: c.x, y: c.y, angle: 0, speed: 0, kind: 'auto', color: '#fff', model: 'kabrio' });
    for (let i = 0; i < 20; i++) E.checkTransitHits(0.03); const m = E.movedVehicles.get('own:gt'); E.movedVehicles.delete('own:gt'); E.setVehicleMoved('x', m); E.movedVehicles.delete('x');
    const lat = o => Math.abs(-(o.x - c.x) * Math.sin(c.a) + (o.y - c.y) * Math.cos(c.a)); return lat(P) > 30 && lat(m) > 50 && !World.onRoad(m.x, m.y) && !World.inWater(m.x, m.y) && !World.onTracks(m.x, m.y, 50) && !E.blockedAt(m.x, m.y, 30);
  });
  test('a vasúti átkelő fehér lámpája villog, ha nem jön vonat; pirosnál és a buszsávnál sosem ég', () => {
    const on = [], rail = g => ({ kind: g }); for (let i = 0; i < 40; i++) { clock(1000 + i * 0.1); on.push(E.gateWhite(rail('vonat'), { red: false })); if (E.gateWhite(rail('vonat'), { red: true }) || E.gateWhite(rail('busz'), { red: false })) return false; }
    let sw = 0; for (let i = 1; i < on.length; i++) if (on[i] !== on[i - 1]) sw++;
    return sw >= 5 && sw <= 8;
  });
  test('a sorompó a rajzlistában van (állapottal), NaN nélkül rajzolódik nyitva, csukódva, zárva; pirosnál és fehérnél éjjeli fény', () => {
    let bad = 0; const ms = ['arc', 'moveTo', 'lineTo', 'fillRect', 'fillText', 'ellipse']; for (const m of ms) ctxStub[m] = (...a) => { if (a.some(v => typeof v === 'number' && !Number.isFinite(v))) bad++; };
    try { P.x = gate.x + 60; P.y = gate.y + 60; for (const t of [open, gWhen(s => s.arm > 0.3 && s.arm < 0.7), shut]) { clock(t); const l = E.buildDrawList().filter(e => e.type === 'sorompo' && e.g === gate); if (l.length !== 2) return false; E.drawCity(); if (E.nightLights(l, 1).length !== (l[0].st.red || E.gateWhite(gate, l[0].st) ? 2 : 0)) return false; } } finally { for (const m of ms) ctxStub[m] = () => {}; }
    return bad === 0;
  });
  test('teljesítmény: drawCity a megállónál (jármű + sín + tábla) ≤ 40 ms átlag; telefonon a belső sávok a képen belül', () => {
    const t0 = tWhen(V, 0); clock(t0); near(V, 0); E.drawCity(); const a = process.hrtime.bigint(); for (let i = 0; i < 20; i++) E.drawCity(); const ms = Number(process.hrtime.bigint() - a) / 1e6 / 20; console.log(`  (busz/vonat: drawCity ${ms.toFixed(2)} ms)`);
    return ms < 40;
  });
})();

(() => {
  const E = G, P = E.player;
  const test = (name, f) => { let ok = false; try { ok = f() === true; } catch (e) { console.error(e && e.stack || String(e)); } check('átöltöző: ' + name, ok); };
  test('fürdőruhára váltás: a ruhák a fülkében maradnak, a kód „f”, vissza: ugyanaz a viselet; a mentés a ruhákat őrzi (swim jelzővel), a betöltés visszaállítja', () => {
    const w0 = { ...E.wear }; E.applyClothes({ own: ['sapka', 'pulover'], wear: { fej: 'sapka', top: 'pulover' } }); if (E.swim) return false;
    const before = E.outfitCode(); const r = E.changeClothes(); if (!E.swim || E.outfitCode() !== 'f' || Object.keys(E.wear).length || E.stash.top !== 'pulover' || !/FÜRDŐRUHÁ/.test(r.msg)) return false;
    const pk = E.cleanClothes(JSON.parse(JSON.stringify({ ...E.buildProgress().clothes }))); if (!pk.swim || pk.wear.top !== 'pulover') return false;
    E.applyClothes(E.buildProgress().clothes); if (!E.swim || E.outfitCode() !== 'f' || E.stash.fej !== 'sapka') return false;
    E.changeClothes(); const ok = !E.swim && E.outfitCode() === before && E.wear.top === 'pulover' && !Object.keys(E.stash).length;
    E.applyClothes({ own: [], wear: {} }); return ok;
  });
  test('fürdőruhában a vásárlás/felvétel a fülkei készletre megy; visszaváltáskor ott van; a hálózati kód tisztítása átengedi az „f”-et, a rajz hibátlan', () => {
    E.applyClothes({ own: [], wear: {} }); E.changeClothes(); P.money = 1000; const buy = E.buyCloth('sapka'); if (E.outfitCode() !== 'f' || E.stash.fej !== 'sapka' || !/FÜLKÉBEN VÁR/.test(buy.msg) || /FELVETTED/.test(buy.msg)) return false;
    if (!/LEVETTED/.test(E.buyCloth('sapka').msg) || E.stash.fej) return false;   // levétel
    const put = E.buyCloth('sapka'); if (E.stash.fej !== 'sapka' || !/FÜLKÉBEN VÁR/.test(put.msg) || /FELVETTED/.test(put.msg)) return false;   // felvétel: a fülkében vár
    E.changeClothes(); const ok = E.wear.fej === 'sapka' && E.cleanOutfit('fs') === 'fs' && E.cleanOutfit('fx') === 'f';
    E.applyClothes({ own: [], wear: {} }); return ok;
  });
})();

// --- javítások egy független review után: utas, fiók-szinkron, beragadt billentyű, térkép utazás közben, végállomás-fejléc ---
(() => {
  const E = G, P = E.player, L = E.transitLines().find(l => l.kind === 'bus');
  const test = (name, f) => { let ok = false; try { P.ride = null; P.riding = null; P.inHouse = null; ok = f() === true; } catch (e) { console.error(e && e.stack || String(e)); } P.ride = null; E.setWorldClock(() => Date.now() / 1000); check('review-javítás: ' + name, ok); };
  test('utazás közben nincs gyalogos „player” elem a rajzlistában (a drawRideHud a belső); utazás nélkül van', () => {
    P.x = L.stops[0].x; P.y = L.stops[0].y;
    const has = () => E.buildDrawList().some(e => e.type === 'player' && e.self);
    const before = has(); P.ride = { line: L, k: 0 }; const during = has(); P.ride = null;
    return before && !during;
  });
  test('utazás közben a forgalmi ütközés nem mozdítja a játékost (és gyalogosként sem kezeli)', () => {
    const road = World.roadsNear(L.stops[0].x, L.stops[0].y, 800).filter(r => r.kind === 'utca' || r.kind === 'ut').sort((a, b) => b.pts.length - a.pts.length)[0];
    if (!road || !E.traffic) return false;
    E.resetTraffic(); let len = 0; for (let i = 1; i < road.pts.length; i++) len += Math.hypot(road.pts[i].x - road.pts[i - 1].x, road.pts[i].y - road.pts[i - 1].y);
    const c = E.traffic.spawn(road, len / 2, 1, { speed: 0 }); if (!c) return false;
    P.x = c.x; P.y = c.y; P.ride = { line: L, k: 0 }; E.checkTrafficHits(0.016); const same = P.x === c.x && P.y === c.y;
    P.ride = null; E.checkTrafficHits(0.016); const pushed = P.x !== c.x || P.y !== c.y;   // gyalogosan kitolja (az ellenpróba)
    E.resetTraffic(); return same && pushed;
  });
  test('fiók-szinkron: a szalonban vett jármű és a homokvár a buildProgress-ben; az applyProgress visszaállítja; a kijelentkezés törli az own: járműveket és a várakat, a világ többi járműve marad', () => {
    for (const id of [...E.movedVehicles.keys()]) if (id.startsWith('own:')) E.movedVehicles.delete(id);
    E.movedVehicles.set('v_vilag', { x: 10, y: 10, angle: 0, speed: 0, kind: 'auto', color: '#f4a6c8', model: 'kabrio' });
    const sp = E.spawnPoint ? E.spawnPoint() : { x: 0, y: 0 };
    E.movedVehicles.set('own:1', { x: sp.x + 300, y: sp.y + 300, angle: 1.234567, speed: 5, kind: 'auto', color: '#f4a6c8', model: 'bogar' });
    E.castles[0] = 3; E.castles[2] = 8;
    const pr = E.buildProgress();
    if (Object.keys(pr.vehicles).join() !== 'own:1' || pr.vehicles['own:1'].model !== 'bogar' || pr.castle.join() !== '3,0,8,0' || JSON.stringify(pr).length > 45000) return false;
    const wire = JSON.parse(JSON.stringify(pr));
    E.acctLogout();                                         // alaphelyzet
    if ([...E.movedVehicles.keys()].some(k => k.startsWith('own:')) || !E.movedVehicles.has('v_vilag') || E.castles.join() !== '0,0,0,0') return false;
    E.applyProgress(wire);
    const v = E.movedVehicles.get('own:1');
    const ok = !!v && v.kind === 'auto' && v.model === 'bogar' && v.speed === 0 && E.castles.join() === '3,0,8,0' && E.movedVehicles.has('v_vilag');
    E.applyProgress({}); E.movedVehicles.delete('v_vilag'); return ok;
  });
  test('fiók-szinkron: a rossz jármű-/vármentés tisztítva (ismeretlen kulcs/fajta/szín, szigeten kívül, > OWN_MAX, rossz vár-érték)', () => {
    const good = { x: 100, y: 100, angle: 0, kind: 'auto', color: '#aabbcc', model: 'kupe' };
    const w = { 'own:1': good, 'x:2': good, 'own:3': { ...good, kind: 'tank' }, 'own:4': { ...good, color: 'red' }, 'own:5': { ...good, x: 1e9 }, 'own:6': { ...good, x: 'a' }, __proto__: null };
    for (let i = 10; i < 30; i++) w['own:' + i] = good;
    const c = E.cleanOwned(w);
    return !c['x:2'] && !c['own:3'] && !c['own:4'] && !c['own:5'] && !c['own:6'] && Object.keys(c).length === 8 && c['own:1'].model === 'kupe'
      && Object.keys(E.cleanOwned([1, 2])).length === 0 && Object.keys(E.cleanOwned('x')).length === 0
      && E.cleanCastles([1, 99, -1, 'a', 5]).join() === '1,0,0,0';
  });
  test('billentyű-beragadás: a blur (és a releaseKeys) kiüríti a keys-t és a keys._e-t', () => {
    E.keys.ArrowUp = true; E.keys._e = true; E.keys.a = true;
    if (typeof window.addEventListener !== 'function') return false;
    if (typeof listeners.blur !== 'function') return false;
    listeners.blur();
    return Object.keys(E.keys).length === 0 && !E.keys._e && !E.keys.ArrowUp;
  });
  test('térkép utazás közben csak nézni való: a településre koppintás nem állít célt és nem ír „IRÁNY”-t', () => {
    const t = E.mapTowns(E.fullMapView()).find(q => Math.hypot(q.t.x - P.x, q.t.y - P.y) > 800); if (!t) return false;
    E.navClear(); E.showMsg('SEMMI', 1); P.ride = { line: L, k: 0 }; E.openMap(); E.mapTap(t.x, t.y);
    const ok = !E.nav.goal && !/IRÁNY/.test(E.hudMsg.text); E.closeMap(); return ok;
  });
  test('drawRideHud: a megállóban és menet közben is a KÖVETKEZŐ megálló szerepel a fejlécben', () => {
    const texts = []; const f0 = ctxStub.fillText; ctxStub.fillText = (...a) => { texts.push(String(a[0])); };
    try {
      for (const idx of [0, 1, 2]) {
        let t = -1; for (let q = 0; q < L.period * 3; q += 0.5) if ([0, 1, 2].some(k => k < L.fleet && World.transitAt(L, k, q).at === idx)) { t = q; break; }
        const k = [0, 1, 2].find(k => k < L.fleet && World.transitAt(L, k, t).at === idx); E.setWorldClock(() => t); P.ride = { line: L, k };
        texts.length = 0; E.drawRideHud(); if (!texts.some(x => x.includes('→ ' + L.stops[(idx + 1) % L.stops.length].town.toUpperCase()))) return false;
      }
      return true;
    } finally { ctxStub.fillText = f0; }
  });
})();

// --- kezek (ADR-0038): a kar látszik, munka közben mozog; a tanya szoba-alapú (ADR-0038) ---
(() => {
  const E = G, P = E.player;
  const test = (name, f) => { let ok = false; try { ok = f() === true; } catch (e) { console.error(e && e.stack || String(e)); } check('kezek: ' + name, ok); };
  test('nyugalmi póz: két kéz a test mellett; minden mozdulat véges, a kéz a testtől ≤ 40 px-re, és a mozdulat közben változik', () => {
    const r = E.armsFor(null); if (r.l[0] >= 0 || r.r[0] <= 0) return false;
    return Object.keys(E.ACT_T).every(k => {
      let moved = false, last = null;
      for (let u = 0; u <= 1; u += 0.05) {
        const A = E.armsFor({ k, u }); if (![...A.l, ...A.r].every(Number.isFinite) || [...A.l, ...A.r].some(v => Math.abs(v) > 40)) return false;
        if (last && (A.r[0] !== last.r[0] || A.r[1] !== last.r[1] || A.l[1] !== last.l[1])) moved = true; last = A;
      }
      return moved;
    }) && ['weave', 'type', 'up'].every(k => E.armsFor({ k, u: 0 }).l[1] !== E.armsFor({ k, u: 0.2 }).l[1]);
  });
  test('startAct: a póz a mozdulat idejéig él, utána nincs; ismeretlen mozdulat nem indít', () => {
    P.act = null; E.startAct('nincs'); if (P.act) return false;
    E.startAct('dig'); const p = E.playerPose(); if (!p || p.k !== 'dig' || !(p.u >= 0 && p.u < 1)) return false;
    P.act = { k: 'dig', t: E.time - 5 }; const q = E.playerPose(); P.act = null; return !q;
  });
  test('vásárlás / szüret / kosárba tétel: a megfelelő mozdulat indul (shelf, pay)', () => {
    P.act = null; P.money = 500; E.basketAdd('kifli'); if (!P.act || P.act.k !== 'shelf') return false;
    P.act = null; E.checkout(); const ok = !!P.act && P.act.k === 'pay'; for (const k of Object.keys(P.basket)) delete P.basket[k]; P.act = null; return ok;
  });
  test('rajz: a kéz-pózok minden mozdulatnál NaN nélkül rajzolódnak (kamu ctx)', () => {
    let bad = 0; for (const m of ['arc', 'moveTo', 'lineTo', 'fillRect', 'ellipse']) ctxStub[m] = (...a) => { if (a.some(v => typeof v === 'number' && !Number.isFinite(v))) bad++; };
    try { for (const k of Object.keys(E.ACT_T)) for (const u of [0, 0.3, 0.9]) E.drawPerson(100, 100, 0, '#2f6fd0', 'x', '', null, 'nps', { k, u }); E.drawPerson(100, 100, 0, '#2f6fd0', 'x'); } finally { for (const m of ['arc', 'moveTo', 'lineTo', 'fillRect', 'ellipse']) ctxStub[m] = () => {}; }
    return bad === 0;
  });
  test('reális karhossz: a kar sosem nyúlik ARM_MAX-nál messzebb, a tenyér tényleges helyét adja vissza', () => {
    for (const [x, y] of [[0, 0], [30, 40], [-60, 5], [2, -30], [5, 6]]) {
      const h = E.armTo(3, 4, x, y, '#2f6fd0', 1), d = Math.hypot(h.x - 3, h.y - 4), want = Math.hypot(x - 3, y - 4);
      if (d > E.ARM_MAX + 1e-9 || (want <= E.ARM_MAX && (h.x !== x || h.y !== y))) return false;
    }
    return E.ARM_MAX <= 20;
  });
  test('mindenkinek saját tányérja van: a négy oldal tányérja az asztalon van, nem fedik egymást, és a kar eléri', () => [{ w: 112, h: 64 }, { w: 130, h: 73 }].every(q => {
    const t = { x: 200, y: 200, ...q }, P4 = ['n', 's', 'w', 'e'].map(side => ({ side, p: E.platePos(t, side), d: E.seatDraw(t, side) }));
    return P4.every((a, i) => Math.abs(a.p.x - t.x) + 12 <= t.w / 2 && Math.abs(a.p.y - t.y) + 7 <= t.h / 2
      && Math.min(...[-1, 1].map(k => Math.hypot(a.d.x + k * 6 - a.p.x, a.d.y - 14 - a.p.y))) <= E.ARM_MAX + 12
      && P4.every((b, j) => j <= i || Math.abs(a.p.x - b.p.x) >= 24 || Math.abs(a.p.y - b.p.y) >= 14));
  }));
  test('étterem: az épp evett étel (1–4 tételnél, minden oldalon) a saját tányér helyén, karnyújtásra; a tételek nem fedik egymást, sem más tányérját', () => {
    const t = { x: 200, y: 200, w: 112, h: 64 }, SD = ['n', 's', 'w', 'e'], hit = (a, b) => Math.abs(a.x - b.x) < 25 && Math.abs(a.y - b.y) < 14.5;
    return SD.every(side => [1, 2, 3, 4].every(n => { for (let f = 0; f < n; f++) {
      const D = E.dishSpots(t, side, n, f), p = E.platePos(t, side), d = E.seatDraw(t, side);
      if (D[f].x !== p.x || D[f].y !== p.y || Math.min(...[-1, 1].map(k => Math.hypot(d.x + k * 6 - p.x, d.y - 14 - p.y))) > E.ARM_MAX + 7) return false;
      if (D.some((a, i) => D.some((b, j) => j > i && hit(a, b)) || Math.abs(a.x - t.x) + 13 > t.w / 2 || Math.abs(a.y - t.y) + 7 > t.h / 2 || SD.some(o => o !== side && hit(a, E.platePos(t, o))))) return false;
    } return true; }));
  });
  test('kidolgozott kar: az armTo minden távolságra / oldalra NaN nélkül rajzol; az elrejtett póz nem rajzol kart; ülő játékos és NPC-k a gyárban hiba nélkül', () => {
    let bad = 0, arcs = 0; for (const m of ['arc', 'moveTo', 'lineTo', 'stroke']) ctxStub[m] = (...a) => { if (m === 'arc') arcs++; if (a.some(v => typeof v === 'number' && !Number.isFinite(v))) bad++; };
    try {
      for (const side of [-1, 1]) for (const [x, y] of [[0, 0], [30, 40], [-60, 5], [2, -30]]) E.armTo(0, 0, x, y, '#2f6fd0', side);
      arcs = 0; E.drawPerson(50, 50, 0, '#2f6fd0', '', '', null, '', { k: 'hide' }); const hidden = arcs; arcs = 0; E.drawPerson(50, 50, 0, '#2f6fd0', '', '', null, '', null);
      if (!(arcs > hidden)) return false;
    } finally { for (const m of ['arc', 'moveTo', 'lineTo', 'stroke']) ctxStub[m] = () => {}; }
    return bad === 0;
  });
  test('a tanya belseje a teljes képernyős gazdaság-szoba (farm), a kinti udvar ki van kapcsolva', () => {
    const falu = World.townsOnIsland().find(t => t.kind === 'falu'), h = World.housesIn(falu.x, falu.y, 400).find(x => x.type === 'tanya');
    E.enterHouse(h); const r = P.inHouse, F = E.farmLayout(r.rw, r.rh), ok = !!r.room.farm && F.plots.length === 6 && F.coop.length === 2 && r.rw >= 520 && r.rw <= 640;
    E.leaveHouse(); return ok;
  });
})();

// --- mentés-kompatibilitás: a régi (0.39.x) helyi mentések és a sérült mentések épen betöltődnek ---
(() => {
  const E = G, fx = JSON.parse(require('fs').readFileSync(require('path').join(__dirname, 'fixtures', 'saves-0.39.json'), 'utf8'));
  const keys = Object.keys(fx.saves), saved = {}; for (const k of keys) saved[k] = lsStore[k];
  const restore = () => { for (const k of keys) { if (saved[k] === undefined) delete lsStore[k]; else lsStore[k] = saved[k]; } };
  const test = (name, f) => { let ok = false; try { ok = f() === true; } catch (e) { console.error(e && e.stack || String(e)); } restore(); try { E.loadEconomy(); } catch (e) { /* alaphelyzet */ } check('mentés-kompatibilitás: ' + name, ok); };
  test('a 0.39.x mentések betöltődnek: pénz, szatyor, ruhák, homokvár', () => {
    Object.assign(lsStore, fx.saves); E.loadEconomy(); const v = fx.varhato;
    return E.player.money === v.money && Object.keys(v.bag).every(k => E.player.bag[k] === v.bag[k]) && Object.keys(v.wear).every(k => E.wear[k] === v.wear[k]) && E.bizOwn.cukraszda === v.shops.cukraszda && E.bizOwn.pizzeria === v.shops.pizzeria && (E.applyProgress({ castle: v.castle }), E.castles.every((c, i) => c === v.castle[i]));
  });
  test('a régi, 3 állatos tanya-mentés nem dob hibát, és hét állatra bővül vagy épen marad', () => {
    Object.assign(lsStore, fx.saves); lsStore['cica.farm'] = fx.regi_farm_3_allat; E.loadEconomy(); const f = E.farm['4711']; return !!f && f.animals.length === 7 && f.plots.length === 6 && f.animals[0].fed > 0 && f.animals[3].fed === 0;
  });
  test('a sérült mentések (rossz típus, hibás JSON, hiányzó mező) alapértékre esnek, nem dobnak, és a játék használható marad', () => {
    Object.assign(lsStore, fx.saves, fx.serult); E.loadEconomy();
    return Number.isSafeInteger(E.player.money) && E.player.money >= 0 && typeof E.player.bag === 'object' && E.buildProgress() && JSON.stringify(E.buildProgress()).length < 50000;
  });
  test('a fiók-állás (buildProgress) visszatöltve ugyanazt adja (körút)', () => {
    Object.assign(lsStore, fx.saves); E.loadEconomy(); const a = JSON.stringify(E.buildProgress()); E.applyProgress(JSON.parse(a)); return JSON.stringify(E.buildProgress()) === a;
  });
})();

// --- új táblák és zebra (ADR-0043): rajz NaN nélkül, a rajzlistában ott vannak, a zebra a talajra kerül ---
(() => {
  const E = G, P = E.player;
  const test = (name, f) => { let ok = false; try { ok = f() === true; } catch (e) { console.error(e && e.stack || String(e)); } check('közlekedési táblák: ' + name, ok); };
  const bad = () => { let n = 0; for (const m of ['arc', 'moveTo', 'lineTo', 'fillRect', 'strokeRect', 'fillText']) ctxStub[m] = (...a) => { if (a.some(v => typeof v === 'number' && !Number.isFinite(v))) n++; }; return () => { for (const m of ['arc', 'moveTo', 'lineTo', 'fillRect', 'strokeRect', 'fillText']) ctxStub[m] = () => {}; return n; }; };
  test('a stop, főút, kanyar (L és R) és iskola tábla rajza hibátlan, a kanyar két iránya különbözik', () => {
    const end = bad(); for (const [k, tx] of [['stop', ''], ['fout', ''], ['kanyar', 'L'], ['kanyar', 'R'], ['iskola', '']]) E.drawSign(200, 200, k, tx);
    const r = (tx) => { const log = []; ctxStub.lineTo = (x, y) => log.push(x + ',' + y); E.drawSign(200, 200, 'kanyar', tx); ctxStub.lineTo = () => {}; return log.join(';'); };
    return end() === 0 && r('L') !== r('R');
  });
  test('a zebra a kezdőváros körül a talajon rajzolódik (drawZebras), a rajzlistában a táblák ott vannak, nincs NaN', () => {
    const z = World.zebrasIn(0, 0, 9500)[0]; if (!z) return false;
    P.inHouse = null; P.riding = null; P.x = z.x; P.y = z.y; const end = bad(); E.drawCity(); E.drawZebras();
    const near = World.signsIn(z.x, z.y, 600), list = E.buildDrawList();
    return end() === 0 && near.some(s => s.kind === 'iskola') && list.some(e => e.type === 'tabla' && e.kind === 'iskola');
  });
})();

// --- belső nézet utazás közben (ADR-0051): vetítés, vágás, minden napszak / évszak, elemek, váltás, körülnézés, teljesítmény ---
(() => {
  const E = G, P = E.player, lines = E.transitLines(), L = lines.find(l => l.kind === 'bus'), V = lines.find(l => l.kind === 'vonat');
  const NUM = ['arc', 'moveTo', 'lineTo', 'fillRect', 'strokeRect', 'rect', 'fillText', 'ellipse', 'quadraticCurveTo', 'bezierCurveTo', 'translate', 'scale', 'rotate', 'clearRect', 'createLinearGradient'];
  const reset = () => { P.ride = null; P.riding = null; P.inHouse = null; P.holding = ''; E.rideView.on = true; E.rideView.drag = null; E.rideView.yaw = 0; for (const k of Object.keys(E.keys)) E.keys[k] = false; E.navClear(); };
  const test = (name, f) => { let ok = false; try { reset(); ok = f() === true; } catch (e) { console.error(e && e.stack || String(e)); } reset(); E.draw(); E.setWorldClock(() => Date.now() / 1000); check('belső nézet: ' + name, ok); };
  // a kamu vászon számolja a hívásokat, a nem véges / óriási számokat, a rossz színeket, a save / restore egyensúlyát; és gyűjti a feliratokat
  const spy = (f) => {
    const r = { bad: 0, n: 0, huge: 0, depth: 0, texts: [] };
    for (const m of NUM) ctxStub[m] = (...a) => { r.n++; for (const v of a) if (typeof v === 'number') { if (!Number.isFinite(v)) r.bad++; else if (Math.abs(v) > 1e6) r.huge++; } if ((m === 'arc' && a[2] < 0) || (m === 'ellipse' && (a[2] < 0 || a[3] < 0))) r.bad++; if (m === 'fillText') r.texts.push(String(a[0])); if (/NaN|undefined/.test(String(ctxStub.fillStyle) + ctxStub.strokeStyle + ctxStub.font) && m !== 'createLinearGradient') r.bad++; };
    ctxStub.save = () => { r.depth++; }; ctxStub.restore = () => { r.depth--; };
    try { f(); } finally { for (const m of [...NUM, 'save', 'restore']) delete ctxStub[m]; } return r;
  };
  const board = (line, k, t) => { E.setWorldClock(() => t); P.ride = { line, k }; E.transitTick(); };
  test('vetítés: az előttem lévő pont középen, a jobbra lévő jobbra, a magasabb feljebb; a kétszer távolabbi fele akkora; a kamera mögötti null', () => {
    for (const a of [0, 0.7, Math.PI / 2, -2.4, Math.PI]) {
      E.rvSetCam(100, -50, 40, a); const at = (f, r, z) => E.rvPt(100 + Math.cos(a) * f - Math.sin(a) * r, -50 + Math.sin(a) * f + Math.cos(a) * r, z);
      const m = at(300, 0, 40), j = at(300, 80, 40), b = at(300, -80, 40), hi = at(300, 0, 90), lo = at(300, 0, 0), far = at(600, 80, 40);
      if (Math.abs(m.x - E.W / 2) > 1e-6 || !(j.x > m.x && b.x < m.x) || !(hi.y < m.y && lo.y > m.y) || Math.abs((far.x - m.x) * 2 - (j.x - m.x)) > 1e-6 || at(-50, 0, 0) !== null || at(2, 0, 0) !== null) return false;
    }
    return true;
  });
  test('a távolabbi ház kisebb a képen (ugyanaz a doboz 300 és 900 px-re)', () => {
    E.rvSetCam(0, 0, 40, 0); const size = (x) => { let x0 = 1e9, x1 = -1e9; ctxStub.moveTo = ctxStub.lineTo = (X) => { x0 = Math.min(x0, X); x1 = Math.max(x1, X); }; E.rvBox(x, 0, 0, -50, 50, -50, 50, 0, 60, '#aa8866', x); delete ctxStub.moveTo; delete ctxStub.lineTo; return x1 - x0; };
    const a = size(300), b = size(900); return a > 0 && b > 0 && a > 2.5 * b;
  });
  test('vágás: a kamera mögé lógó sokszög a közeli síkra vágódik (véges, korlátos pontok), a teljesen mögötte lévő kimarad', () => {
    E.rvSetCam(0, 0, 40, 0); const pts = []; ctxStub.moveTo = ctxStub.lineTo = (x, y) => pts.push([x, y]);
    const hit = E.rvPath([-5000, -60, 0, 5000, -60, 0, 5000, 60, 0, -5000, 60, 0]), n = pts.length, back = E.rvPath([-100, -60, 0, -20, -60, 0, -20, 60, 0]), m = pts.length;
    E.rvSeg(-300, 10, 0, 300, 10, 0); E.rvSeg(-300, 10, 0, -30, 10, 0); delete ctxStub.moveTo; delete ctxStub.lineTo;
    return hit === true && n >= 4 && back === false && m === n && pts.length === n + 2 && pts.every(([x, y]) => Number.isFinite(x) && Number.isFinite(y) && Math.abs(x) < 1e5 && Math.abs(y) < 1e5) && pts.slice(0, n).every(([, y]) => y > E.RV.hy);
  });
  test('a teljes kép minden vonalon, minden évszakban, éjjel-nappal-alkonyatkor hibátlan (véges számok, érvényes színek, save = restore)', () => {
    let n = 0;
    for (const line of lines) for (let s = 0; s < 4; s++) for (const h of [2, 60, 120, 205]) { board(line, s % line.fleet, s * 480 + 240 * ((s + 1) % 2) + h); const r = spy(() => E.draw()); if (r.bad || r.huge || r.depth || r.n < 200) { console.log('   ', line.id, s, h, r.bad, r.huge, r.depth, r.n); return false; } n++; }
    return n === lines.length * 16;
  });
  test('végig a körön, körülnézve is (minden 3. mp, ±100°) nincs hibás szám', () => {
    for (const line of [L, V]) for (let t = 0; t < line.period; t += 3) { board(line, 0, t); E.draw(); E.rideView.yaw = [0, E.RIDE_LOOK, -E.RIDE_LOOK][(t / 3) % 3]; const r = spy(() => E.drawRideView()); if (r.bad || r.huge || r.depth) { console.log('   ', line.id, t, r.bad, r.huge, r.depth); return false; } }
    return true;
  });
  test('minden rajzlista-típusnak van rajza (a buildDrawList típusai a sziget több pontján), az ismeretlen típus csendben kimarad', () => {
    const seen = new Set(); for (const t of World.townsOnIsland()) { P.x = t.x; P.y = t.y; for (const e of E.buildDrawList()) seen.add(e.type); } const b = World.beach(); if (b) { P.x = b.spawn.x; P.y = b.spawn.y; for (const e of E.buildDrawList()) seen.add(e.type); }
    const miss = [...seen].filter(t => typeof E.RIDE_DRAW[t] !== 'function'); if (miss.length) console.log('    hiányzik:', miss.join()); return seen.size > 8 && miss.length === 0;
  });
  test('minden típus és változat rajza hibátlan közelről, távolról, minden irányból (autómodellek, állatok, ember, jármű-kocsik, strand, táblák, hóember)', () => {
    E.setWorldClock(() => 100); E.rvSky(100); const h = World.housesIn(0, 0, 9000), types = [...new Set(h.map(q => q.type + q.roofType))].map(k => h.find(q => q.type + q.roofType === k)), items = [];
    for (const m of [...World.CAR_MODELS, undefined, 'constructor']) items.push({ type: 'car', color: '#ff7eb6', model: m, traffic: true }, { type: 'car', color: 'rossz', model: m, alpha: 0.4 });
    for (const k of ['tehen', 'oz', 'nyul', 'roka', 'kutya', 'macska', 'sarkany']) items.push({ type: 'allat', kind: k, moving: true, hop: 4 }, { type: 'allat', kind: k, color: 'rgb(10, 20, 30)', onTree: true });
    items.push({ type: 'horse', color: '#c08a4a' }, { type: 'boat', color: '#aa7744' }, { type: 'boat', ped: true }, { type: 'person', name: 'Anna', color: '#ff0000' }, { type: 'player', self: true }, { type: 'person', rider: true, boat: true }, { type: 'hoember', s: 3, melt: 0.2, grow: 1 }, { type: 'hoember', s: 1 });
    for (const st of ['piros', 'sarga', 'zold']) items.push({ type: 'lampa', state: st }); for (const k of ['telepules', 'seb', 'vege', 'vad', 'tehen', 'iskola', 'stop', 'fout', 'kanyar']) items.push({ type: 'tabla', kind: k, text: 'L' });
    for (const line of [L, V]) { items.push({ type: 'transit', line, k: 0 }, { type: 'transit', line, k: 0, part: 1 }); line.stops.forEach((s, idx) => items.push({ type: 'megallo', line, idx, pa: s.a })); }
    for (const [s, d] of [['fa', 1], ['fa', 0]]) items.push({ type: s, big: !!d, seed: 12345 }); items.push({ type: 'hegy', r: 120, h: 220 }, { type: 'hegy', r: 80, h: 130 }, { type: 'targy', name: 'alma' });
    for (const dist of [10, 45, 130, 700, 1600]) for (const a of [0, 1.1, 2.6, -1.9]) {
      E.rvSetCam(0, 0, 42, 0); const parts = []; for (const it of items) { const e = { a, ...it, wx: dist, wy: dist * 0.2 }; if (E.RIDE_SPLIT[e.type]) E.RIDE_SPLIT[e.type](e, (q) => parts.push(q)); else parts.push(e); }
      const r = spy(() => { for (const e of parts) E.RIDE_DRAW[e.type](e, Math.hypot(e.wx, e.wy)); for (const q of types) { E.rvSetCam(q.x + Math.cos(a) * (dist + 90), q.y + Math.sin(a) * (dist + 90), 42, a + Math.PI); E.RIDE_DRAW.house({ type: 'house', h: q }, dist + 90); } }); if (r.bad || r.depth) { console.log('   ', dist, a, r.bad, r.depth); return false; }
    }
    return types.length > 6;
  });
  test('a sorrend hátulról előre megy, korlátos (≤ RIDE_MAX), a saját jármű nincs benne', () => {
    for (const line of lines) for (let t = 0; t < 120; t += 20) { board(line, 0, t); E.draw(); const it = E.rideItems(); if (it.length > E.RIDE_MAX || it.some((q, i) => i && it[i - 1].key < q.key) || it.some(q => q.e.type === 'transit' && q.e.line === line && q.e.k === 0)) return false; } return true;
  });
  test('a kamera a pályán, a jármű mögött ül és a menetirányba néz; két egymást követő képkocka között nem ugrik', () => {
    for (const line of lines) { let p = null; for (let t = 0; t < line.period; t += 1 / 30) { const v = World.transitAt(line, 0, t), c = E.rideCamera({ line, k: 0 }, t); if (!Number.isFinite(c.x + c.y + c.a) || Math.hypot(c.x - v.x, c.y - v.y) > 140) return false; if (p && Math.hypot(c.x - p.x, c.y - p.y) > line.speed / 30 * 1.3 + 1) return false; p = c; } } return true;
  });
  test('utazás nélkül (és felülnézetben) nem fut: a kép az izometrikus; a V és a gomb oda-vissza vált, leszálláskor azonnal vissza', () => {
    let sky = 0; const count = (f) => { sky = 0; ctxStub.createLinearGradient = () => { sky++; }; f(); delete ctxStub.createLinearGradient; return sky; };
    P.x = SP.x; P.y = SP.y; E.setWorldClock(() => 100); if (E.rideViewOn() || E.toggleRideView() || count(() => E.draw()) !== 0) return false;
    board(V, 0, 100); if (!E.rideViewOn() || count(() => E.draw()) === 0) return false;
    listeners.keydown({ key: 'v' }); if (E.rideViewOn() || count(() => E.draw()) !== 0) return false; listeners.keydown({ key: 'V', ctrlKey: true }); if (E.rideViewOn()) return false;
    const b = E.rideViewButton(); E.handleTap(b.x + b.w / 2, b.y + b.h / 2); if (!E.rideViewOn()) return false; E.handleTap(E.W / 2, E.H / 2); if (!E.rideViewOn()) return false;
    P.ride = null; return !E.rideViewOn() && count(() => E.draw()) === 0;
  });
  test('körülnézés: nyíllal és húzással legfeljebb ±100°, elengedve visszaáll előre; a húzás nem koppintás', () => {
    board(V, 0, 100); const run = (s) => { for (let i = 0; i < s * 30; i++) { E.setTime(E.time + 1 / 30); E.drawRideView(); } return E.rideView.yaw; };
    E.keys.ArrowRight = true; if (Math.abs(run(3) - E.RIDE_LOOK) > 1e-6) return false; E.keys.ArrowRight = false; if (run(3) !== 0) return false;
    E.keys.ArrowLeft = true; if (Math.abs(run(3) + E.RIDE_LOOK) > 1e-6) return false; E.keys.ArrowLeft = false; run(3);
    E.rideDragStart(7, 600); E.rideDragMove(8, 0); E.rideDragMove(7, 400); if (!(run(0.1) > 0.1)) return false; E.rideDragMove(7, -9000); if (run(0.1) > E.RIDE_LOOK) return false;
    return E.rideDragEnd(8) === false && E.rideDragEnd(7) === true && run(3) === 0;
  });
  test('a feliratok a belső nézetben is: a vonal és a következő megálló, alul a megálló / hátralévő idő; telefonon (568×320) is a képen belül', () => {
    try {
      window.innerWidth = 568; window.innerHeight = 320; E.resize(); board(V, 0, 100); const v = World.transitAt(V, 0, 100), r = spy(() => E.draw()), b = E.rideViewButton();
      return r.bad === 0 && r.texts.some(x => x.includes('→ ' + V.stops[v.next].town.toUpperCase())) && r.texts.some(x => /^(MEGÁLLÓ|KÖVETKEZŐ): /.test(x)) && b.x >= 0 && b.x + b.w <= E.W && b.y + b.h < E.H - 100;
    } finally { window.innerWidth = 1280; window.innerHeight = 720; E.resize(); }
  });
  test('a vászon mutató-eseményei: húzás elfogással, jobb gomb nem, elveszett elengedés / pointercancel / fókuszvesztés nem ragad be', () => {
    const h = {}, cap = [], cv = { addEventListener: (n, f) => { h[n] = f; }, setPointerCapture: (id) => cap.push(id) }, ev = (x, o) => ({ pointerId: 1, pointerType: 'mouse', button: 0, buttons: 1, x, y: 300, ...o });
    E.rideBind(cv, (e) => ({ id: e.pointerId, x: e.x, y: e.y })); board(V, 0, 100); E.draw(); const b = E.rideViewButton(), on = { x: b.x + 5, y: b.y + 5 };
    h.pointerdown(ev(600, { button: 2, buttons: 2 })); if (E.rideView.drag) return false; h.pointerup(ev(0, { ...on, button: 2, buttons: 0 })); if (!E.rideView.on) return false;
    h.pointerdown(ev(600)); h.pointermove(ev(400)); if (!E.rideView.drag || !E.rideView.drag.moved || cap[0] !== 1) return false; h.pointermove(ev(380, { buttons: 0 })); if (E.rideView.drag) return false;
    h.pointerdown(ev(600)); listeners.blur({}); if (E.rideView.drag) return false;
    const T = { pointerType: 'touch', pointerId: 5 }; h.pointerdown(ev(600, T)); h.pointermove(ev(500, { ...T, buttons: 0 })); if (!E.rideView.drag) return false; h.pointercancel(ev(500, T)); if (E.rideView.drag) return false;
    h.pointerdown(ev(0, on)); h.pointerup(ev(0, { ...on, buttons: 0 })); return E.rideView.on === false;
  });
  test('felszálláskor mindig a belső nézet jön; közben a vászon touch-action-je none, leszállva visszaáll', () => {
    const ta = () => E.canvas.style.touchAction || ''; E.canvas.style = E.canvas.style || {};
    board(V, 0, 100); E.draw(); if (!E.rideViewOn() || ta() !== 'none') return false; E.toggleRideView(); E.draw(); if (E.rideViewOn() || ta() !== '') return false;
    P.ride = null; E.draw(); board(L, 0, 100); E.draw(); if (!E.rideViewOn() || ta() !== 'none') return false; P.ride = null; E.draw(); return ta() === '';
  });
  test('átméretezés után a távoli táj újra lekérdeződik; a kis térkép és az idő-gomb utazás közben is él', () => {
    try {
      window.innerWidth = 568; window.innerHeight = 320; E.resize(); board(V, 0, 100); E.draw(); const n = E.rvLandQuery().far;
      window.innerWidth = 1920; window.innerHeight = 1080; E.resize(); E.draw(); if (!(E.rvLandQuery().far > n) || E.rvLandQuery().far !== E.RV.far) return false;
      const m = E.miniMapBox(); E.handleTap(m.x + m.w / 2, m.y + m.h / 2); const ok = E.mapOpen; if (ok) E.closeMap(); return ok && !!P.ride;
    } finally { window.innerWidth = 1280; window.innerHeight = 720; E.resize(); }
  });
  test('vonatállomáson a névtáblát sem a tető, sem az oszlopok, sem az épület nem takarja (minden megállóban)', () => {
    const seen = new Set(); for (let t = 0; t < V.period; t += 0.5) {
      const v = World.transitAt(V, 0, t); if (v.at < 0 || seen.has(v.at)) continue; seen.add(v.at); board(V, 0, t); E.draw();
      const items = E.rideItems(), i = items.findIndex(q => q.e.type === 'allomasnev' && q.e.idx === v.at); if (i < 0) { console.error('nincs névtábla', V.stops[v.at].town); return false; }
      const e = items[i].e, p = E.rvPt(e.wx, e.wy, 0), x0 = p.x - 42 * p.k, x1 = p.x + 42 * p.k, y0 = p.y - 105.5 * p.k, y1 = p.y - 90 * p.k;
      if (p.x < 0 || p.x > E.W || y0 < 0) { console.error('a képen kívül', V.stops[v.at].town, p.x, y0); return false; }
      for (const q of items.slice(i + 1)) if (q.e.type === 'doboz') for (const b of q.e.boxes) for (let a = 0; a <= 10; a++) for (const ly of [b[2], b[3]]) for (const z of [b[4], b[5]]) {
        const lx = b[0] + (b[1] - b[0]) * a / 10, c = Math.cos(q.e.a), s = Math.sin(q.e.a), r = E.rvPt(q.e.wx + lx * c - ly * s, q.e.wy + lx * s + ly * c, z);
        if (r && r.x > x0 && r.x < x1 && r.y > y0 && r.y < y1) { console.error('takarja', V.stops[v.at].town, b); return false; }
      }
    }
    return seen.size === V.stops.length;
  });
  test('teljesítmény: egy képkocka ≤ 12 ms átlag (menet közben, városban és éjjel is)', () => {
    let worst = 0; for (const [line, t0] of [[L, 64], [V, 50], [lines[1], 60], [V, 1560]]) { board(line, 0, t0); E.draw(); const a = process.hrtime.bigint(); for (let i = 0; i < 40; i++) { board(line, 0, t0 + i / 30); E.drawRideView(); } worst = Math.max(worst, Number(process.hrtime.bigint() - a) / 1e6 / 40); }
    console.log(`  (belső nézet: ${worst.toFixed(2)} ms / képkocka)`); return worst <= 12;
  });
})();

// ---- érintés tableten (0.68.1); a fájl végén, mert a közös órát is előre állítja ----
check('tapTracker: a régóta pihenő ujj mellett lehet koppintani', (() => {
  const t = G.makeTapTracker(); t.down({ id: 1, primary: true, x: 10, y: 10, t: 0 }); t.down({ id: 2, primary: false, x: 90, y: 50, t: 900 }); const a = t.up({ id: 2, x: 91, y: 50, t: 960 }); t.down({ id: 3, primary: false, x: 90, y: 50, t: 1300 }); return !!a && !!t.up({ id: 3, x: 90, y: 50, t: 1350 });
})());
check('lassú gép: két lassú mérés után kisebb a felbontás (2 → 1,5 → 1), egy lassú mérés után nem; megakadás közben a rajz ritkul', (() => {
  const old = window.devicePixelRatio, H = { ...G.health }, sv = ctxStub.setTransform; try {
    G.beatRest(); G.health.on = false; window.devicePixelRatio = 2; G.dprMax = 2; G.resize(); const L = []; for (const f of [20, 60, 20, 20, 20, 60, 20, 20, 10, 10]) { G.paceSlow(f); L.push(G.DPR); } if (L.join() !== '2,2,2,1.5,1.5,1.5,1.5,1,1,1') return false;
    let n = 0; const ft = ctxStub.fillRect; ctxStub.fillRect = () => { n++; }; try { now += 16; G.frame(now); const one = n; now += 1000; G.beat(); const first = n; now += 50; G.beat(); now += 50; G.beat(); if (!(one > 0) || !(first > one) || n !== first) return false; now += 500; G.beat(); if (n === first) return false; } finally { if (ft) ctxStub.fillRect = ft; else delete ctxStub.fillRect; }
    const run = (fps, ms) => { for (let t = 0; t < ms; t += 1000 / fps) { now += 1000 / fps; G.health.on = false; G.frame(now); } };
    G.dprMax = 2; G.resize(); G.beatRest(); run(30, 15000); if (G.DPR !== 2) return false;                    // az energiatakarékos 30 kép/mp nem lassúság
    G.beatRest(); run(15, 5500); if (G.DPR !== 2) return false; G.beatRest(); run(15, 5500); if (G.DPR !== 2) return false;   // betöltés / háttér után az első mp-ek nem számítanak
    run(15, 9000); if (G.DPR !== 1.5 && G.DPR !== 1) return false;
    { const ft2 = ctxStub.fillRect; let slow = true, k = 0; ctxStub.fillRect = () => { k++; if (slow) { now += 900; slow = false; } }; try { now += 1000; G.beat(); const k1 = k; now += 60; G.beat(); if (!k1 || k !== k1) return false; } finally { if (ft2) ctxStub.fillRect = ft2; else delete ctxStub.fillRect; } }   // 500 ms-nál hosszabb rajz után sem rajzol azonnal
    return true;
  } finally { window.devicePixelRatio = old; G.dprMax = 2; G.resize(); Object.assign(G.health, H); }
})());
check('bolti zár: a játszóházban a babához érve is véd a dupla koppintás ellen; a távozó vevő gombja nem számít hibának az új vevőnél', (() => {
  const P = G.player, was = { inHouse: P.inHouse, riding: P.riding, m: P.money }, own = G.packBiz(), dn = Date.now; let ms = 1e12; P.riding = null; try {
    Date.now = () => ms; G.applyBiz({ menhely: 0, jatszohaz: 0 }); G.enterHouse(World.housesIn(0, 0, 9000).find((h) => h.type === 'uzlet')); G.enterBiz('jatszohaz'); ms += 5000; G.setTime(G.time + 5); if (G.bizSoon(P.shop)) return false;
    G.playGo({ kids: [{ need: 'EHES' }], me: { go: 0 } }, 0); if (!G.bizSoon(P.shop)) return false; ms += 400; if (G.bizSoon(P.shop)) return false;
    G.enterBiz('menhely'); const s = P.shop, go = (k) => { ms += 400; return G.bizPick(k); }; if (!go(s.o.adopt) || !go(s.o.want[0]) || !go('AD')) return false; ms += 2500; return !G.bizPick('AD') && s.o.n === 1 && s.err === 0 && s.miss === 0;
  } finally { Date.now = dn; G.applyBiz(own); P.inHouse = was.inHouse; P.riding = was.riding; P.money = was.m; P.shop = null; }
})());
check('bolti koppintás: a gép órája akkor is kinyitja a gombot, ha a játéké áll; a napló kiírja, melyik koppintásból mi lett', (() => {
  const P = G.player, was = { inHouse: P.inHouse, riding: P.riding, m: P.money }, own = G.packBiz(), dn = Date.now; let ms = 1e12; P.riding = null; try {
    Date.now = () => ms; G.applyBiz({ menhely: 15 }); G.enterHouse(World.housesIn(0, 0, 9000).find((h) => h.type === 'uzlet')); G.enterBiz('menhely'); G.setTime(G.time + 1); G.tapLog.length = 0;
    const s = P.shop, T = G.makeShopTaps(), tap = (k, dx = 0) => { const L = G.bizOpts(s), q = G.bizView(G.W, G.H, L.length).btn[L.indexOf(k)], p = { id: 1, primary: true, x: q.x + 9, y: q.y + 9, t: 0 }; T.down(p); T.up({ ...p, x: p.x + dx }); };
    const w = s.o.want; tap('KAPIBARA'); if (s.got.length !== 1) return false; tap(w[0]); ms += 200; tap(w[0]); if (s.got.length !== 1) return false; ms += 200; tap(w[0]); if (s.got.length !== 2) return false;   // a játék órája végig áll, a dupla koppintás ellen mégis véd
    tap(w[1]); if (s.got.length !== 2) return false; ms += 400; tap(w[1]); if (s.got.length !== 3) return false; ms += 400; tap('AD'); if (!(s.doneT > -Infinity) || !G.bizBusy(s)) return false; T.down({ id: 2, primary: true, x: 300, y: 200, t: 0 }); T.cancel(2);
    const x = G.tapText(); ms += 2500; G.bizTick(); if (s.got.length || s.doneT > -Infinity) return false;                      // jön a következő vevő
    return /KAPIBARA \d+,\d+ jó \| \S+ \d+,\d+ vár\(0\.00\) \| .* jó \| .*AD \d+,\d+ jó \| mellé 300,200 a böngésző elvette · Gép: 1280×720/.test(x) || (console.log(x), false);
  } finally { Date.now = dn; G.applyBiz(own); P.inHouse = was.inHouse; P.riding = was.riding; P.money = was.m; P.shop = null; G.tapLog.length = 0; }
})());
check('bolti érintés: hosszú nyomás, csúszó ujj és pihenő ujj mellett is működik a gomb; másik gombra csúszva vagy bolton kívül nem', (() => {
  const P = G.player, was = { inHouse: P.inHouse, x: P.x, y: P.y, riding: P.riding }, own = G.packBiz(); P.riding = null; try {
    G.applyBiz({ pizzeria: 0 }); G.enterHouse(World.housesIn(0, 0, 9000).find((h) => h.type === 'uzlet')); const T = G.makeShopTaps(), start = () => { G.enterBiz('pizzeria'); G.setTime(G.time + 1); const s = P.shop, L = G.bizOpts(s), B = G.bizView(G.W, G.H, L.length).btn, i = L.indexOf(G.bizNow(s).ok[0]); return [B[i], B[(i + 1) % L.length]]; }, n = () => P.shop.got.length;
    let [q, o] = start(); T.down({ id: 1, primary: true, x: q.x + 8, y: q.y + 8, t: 0 }); if (!T.up({ id: 1, x: q.x + q.w - 8, y: q.y + q.h - 8, t: 5000 }) || n() !== 1) return false;
    [q, o] = start(); T.down({ id: 1, primary: true, x: 3, y: G.H / 2, t: 0 }); T.down({ id: 2, primary: false, x: q.x + 9, y: q.y + 9, t: 100 }); T.up({ id: 2, x: q.x + 9, y: q.y + 9, t: 150 }); if (n() !== 1) return false;
    [q, o] = start(); T.down({ id: 1, primary: true, x: o.x + 9, y: o.y + 9, t: 0 }); T.up({ id: 1, x: q.x + 9, y: q.y + 9, t: 90 }); if (n()) return false; T.down({ id: 4, primary: true, x: q.x + 9, y: q.y + 9, t: 0 }); T.cancel(4); if (T.up({ id: 4, x: q.x + 9, y: q.y + 9, t: 50 }) || n()) return false; G.leaveBiz(); T.down({ id: 5, primary: true, x: 9, y: 9, t: 0 }); return !T.up({ id: 5, x: 9, y: 9, t: 50 });
  } finally { G.leaveBiz(); G.leaveHouse(); G.applyBiz(own); Object.assign(P, was); }
})());
check('bolti érintés: a rossz gombon pihenő ujj felemelve nem választ, ha közben másik ujj nyomott; új gomb az ujj alatt nem nyomódik meg; a szerszámot a pihenő ujjtól az új ujj átveszi', (() => {
  const P = G.player, was = { inHouse: P.inHouse, x: P.x, y: P.y, riding: P.riding }, own = G.packBiz(); P.riding = null; try {
    G.applyBiz({ pizzeria: 0, fodrasz: 3 }); G.enterHouse(World.housesIn(0, 0, 9000).find((h) => h.type === 'uzlet')); const T = G.makeShopTaps(), box = () => { const L = G.bizOpts(P.shop); return [L, G.bizView(G.W, G.H, L.length).btn]; };
    G.enterBiz('pizzeria'); G.setTime(G.time + 1); let [L, B] = box(), i = L.indexOf(G.bizNow(P.shop).ok[0]), j = (i + 1) % L.length; const err0 = P.shop.err; T.down({ id: 1, primary: true, x: B[j].x + 9, y: B[j].y + 9, t: 0 }); T.down({ id: 2, primary: false, x: B[i].x + 9, y: B[i].y + 9, t: 50 }); T.up({ id: 2, x: B[i].x + 9, y: B[i].y + 9, t: 90 }); G.setTime(G.time + 1); T.up({ id: 1, x: B[j].x + 9, y: B[j].y + 9, t: 2000 }); if (P.shop.got.length !== 1 || P.shop.err !== err0) return false;
    G.enterBiz('fodrasz'); for (let n = 0; n < 6 && !G.hairWork(P.shop); n++) { G.setTime(G.time + 1); G.bizPick(G.bizNow(P.shop).ok[0]); } const s = P.shop; if (!G.hairWork(s)) return false; const tn = s.got.length;
    const H = {}, I = G.bizView(G.W, G.H, 0).item, u = I.s / 104, ev = (k, id, x, y, t, pr) => H[k].forEach((f) => f({ pointerId: id, pointerType: 'touch', isPrimary: pr, x, y, t })); G.hairBind({ addEventListener: (k, f) => { (H[k] = H[k] || []).push(f); } }, (e) => ({ x: e.x, y: e.y, t: e.t }));
    ev('pointerdown', 1, 5, 300, 0, true); const S = G.HAIR_SPOTS[G.hairWork(s)] || G.hairSpots(s, G.hairWork(s)); ev('pointerdown', 2, I.x, I.y, 100, false); if (s.work.pid !== 1) return false; ev('pointerdown', 3, I.x + S[0][0] * u, I.y + S[0][1] * u, 900, false); for (const [a, b] of S) ev('pointermove', 3, I.x + a * u, I.y + b * u, 950, false); return s.work.pid === 3 && s.work.hit.every(Boolean) && s.got.length === tn;
  } finally { G.leaveBiz(); G.leaveHouse(); G.applyBiz(own); Object.assign(P, was); }
})());
check('ha a képkocka-jelzés elmarad, vagy az óra visszaugrik, a boltban akkor is tovább lehet lépni (menhely, rendelő), a súgó pedig kiírja', (() => {
  const P = G.player, old = { h: P.inHouse, s: P.shop, m: P.money }, own = { ...G.bizOwn }, H = { ...G.health }, uh = World.housesIn(0, 0, 9000).find((h) => h.type === 'uzlet'), keep = rafCb;
  try {
    G.enterHouse(uh); Object.assign(G.health, { stall: 0, gap: 0, back: 0, still: 0, skew: 0, lost: 0, err: '', on: false }); now += 16; G.frame(now); if (G.beat() || G.healthText() !== '') return false;   // rendes futásnál nem lép közbe
    const idle = () => { now += 400; return G.beat(); };                       // nincs képkocka, csak az őr
    G.applyBiz({ menhely: 2, rendelo: 0 }); G.enterBiz('menhely'); idle(); idle(); const s = P.shop; if (s.o.adopt !== 'KAPIBARA' || !G.bizPick('KAPIBARA') || G.bizPick(s.o.want[0])) return false;
    idle(); idle(); if (!G.bizPick(s.o.want[0]) || s.got.length !== 2) return false;
    now -= 5000; G.frame(now); if (G.health.back !== 1) return false; const t0 = G.time; now += 200; G.frame(now); now += 200; G.frame(now); if (!(G.time > t0 + 0.35) || !G.bizPick('AD')) return false;
    G.enterBiz('rendelo'); idle(); idle(); const c = P.shop; if (!G.bizPick('LAZMERO') || !c.work) return false; c.work.hit = c.work.hit.map(() => true); c.work.okT = G.time; for (let i = 0; i < 4; i++) idle();
    if (c.got.length < 2) return false;                                        // a mérés után magától továbblép
    if (G.health.stall !== 1 || !/Napló: megakadt 1× \(max \d+ ms\), óra vissza 1×/.test(G.healthText())) return false;
    // a böngésző képkocka-ideje áll, majd visszaugrik: a játék órája megy, a napló jelzi; a jelzés visszatérte után egy hurok fut
    let asked = 0; const raf = global.requestAnimationFrame; try { global.requestAnimationFrame = (f) => { asked++; return raf(f); }; now += 1200; G.beat(); rafCb(now); asked = 0; Object.assign(G.health, { back: 0, still: 0, skew: 0 });
      const bt = now, t1 = G.time; for (let i = 0; i < 20; i++) { now += 50; rafCb(bt); if (G.beat()) return false; } if (asked !== 20 || G.health.on || !(G.time - t1 > 0.9) || !G.health.still) return false; for (let i = 0; i < 6; i++) rafCb(bt - 60000 + i); if (G.health.back !== 1 || G.health.skew < 60) return false;
      const logged = G.healthText(); rafCb(now); Object.assign(G.health, { stall: 0, gap: 0, back: 0, still: 0, skew: 0 }); now += 60000; G.beatRest(); now += 100; if (G.beat()) return false; rafCb(now); now += 2600; rafCb(now - 2590); rafCb(now); if (G.healthText() !== '') return false;   // háttérből visszatérve és egyetlen hosszú akadás után a napló üres
      if (!/óra állt/.test(logged)) return false; Object.assign(G.health, { still: 1 }); } finally { global.requestAnimationFrame = raf; }
    const ui = { ...G.helpUi }, mk = () => ({ style: {}, children: [], appendChild(c) { this.children.push(c); return c; }, textContent: '' }), doc = global.document; let ok = false;
    try { global.document = { ...doc, createElement: mk }; Object.assign(G.helpUi, { panel: mk(), body: mk(), title: mk(), foot: mk(), on: false }); G.openHelp(); ok = /^Verzió: .*Napló: .*óra állt/.test(G.helpUi.foot.textContent); G.closeHelp(); } finally { global.document = doc; Object.assign(G.helpUi, ui); }
    return ok;
  } finally { G.leaveHouse(); P.inHouse = old.h; P.shop = old.s; P.money = old.m; G.applyBiz(own); Object.assign(G.health, H); rafCb = keep; }
})());
check('a játék hurok hiba után is fut tovább', (() => { const old = G.player.inHouse; let threw = false; G.player.inHouse = 5; rafCb = null; const err = console.error; try { now += 16; G.frame(now); } catch (e) { threw = true; } finally { G.player.inHouse = old; console.error = err; } return threw && typeof rafCb === 'function'; })());
console.log(failed ? `\n${failed} teszt elbukott` : '\nMinden füstteszt sikeres');
process.exit(failed ? 1 : 0);
