'use strict';
// Cica game – a kliens (ADR-0001). Tiszta Canvas 2D, nincs build, nincs függőség; a világot a world.js,
// a forgalmat a traffic.js adja (előbb töltődnek), a szerverrel a többjátékos mód köti össze (ADR-0002).
// Egy közös globális tér: a szakaszokat a „// =====” fejlécek jelölik (a szétvágás terve: docs/nyitott.md).

const canvas = document.getElementById('game');
let ctx = canvas.getContext('2d');                       // a bag.js withCtx-e rövid időre más vászonra állítja (ikonok a táska lapján)
let W = 0, H = 0, DPR = 1;
// A logikai méret (W×H) CSS-pixel; a vászon belső felbontása a képernyő sűrűségét követi (max. 2×),
// így telefonon éles a kép. A layout-viewport méretét használjuk, hogy a böngészős csippentéses
// nagyítás ne állítsa át a vásznat (ADR-0016).
let dprMax = 2;                                          // a rajz felbontása legfeljebb ennyiszeres; lassú gépen a paceTick lejjebb veszi (2 → 1,5 → 1)
function resize() {
  const de = typeof document !== 'undefined' ? document.documentElement : null;
  W = (de && de.clientWidth) || window.innerWidth;
  H = (de && de.clientHeight) || window.innerHeight;
  DPR = Math.min(dprMax, window.devicePixelRatio || 1);
  canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
  if (canvas.style) { canvas.style.width = W + 'px'; canvas.style.height = H + 'px'; }
}
window.addEventListener('resize', resize);
resize();

// ===== Érintős mód (ADR-0016) =====
// telefon/táblagép = az ELSŐDLEGES mutató durva (ujj); az érintőképernyős laptop egérrel/érintőpaddal asztali marad
function detectTouch() {
  if (typeof window.matchMedia === 'function') return !!window.matchMedia('(pointer: coarse)').matches;
  return ('ontouchstart' in window) || (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0);
}
let touchMode = detectTouch();
function setTouchMode(on) {
  touchMode = !!on;
  if (typeof document !== 'undefined' && document.body && document.body.classList) document.body.classList.toggle('touch', touchMode);
}
setTouchMode(touchMode);
// a vezérlés-súgó szövege: asztalon nyilak + E, telefonon koppintás + E-gomb
function controlsHint() {
  const snow = World.seasonInfo(cycleClock()).id === 3 && !player.inHouse && !player.riding && !player.holding;
  const bt = !player.inHouse && !player.riding && !menuActive() && player.lounge == null && player.bounce == null ? beachTarget(player.x, player.y) : null;   // a strandon az E a napágyat / kocsit / bérlést / fülkét használja
  const tt = !player.inHouse && !player.riding && !player.ride && !menuActive() ? transitStopNear(player.x, player.y) : null;
  if (player.ride) return touchMode ? 'E-gomb: leszállás (megállónál)' : (rideViewOn() ? '◀ ▶: körülnézés   ' : '') + 'E: leszállás (megállónál)   V: nézet';
  const act = futNear() && !isIce(player.holding) ? 'csomag átadása' : tt ? 'felszállás: ' + tt.line.name.toLowerCase() : menuActive() ? 'kiválasztott sor' : player.lounge != null ? 'felkelés' : bt ? ({ agy: 'napozás', fagyi: 'fagyi', berles: 'vízibicikli', fulke: 'átöltözés', var: 'homokvár', ugral: 'ugrálás', foka: 'fóka etetése', bicikli: 'vissza a biciklire' })[bt.kind]
    : isFood(player.holding) ? 'étel a szatyorba' : player.holding ? 'tárgy letétele' : 'ház/jármű/tárgy' + (snow ? '/hóember' : '');
  return touchMode ? 'Koppints: odamegy   E-gomb: ' + act : 'Nyilak: mozgás/vezetés   E: ' + act + (timeFrozen ? '   T: idő indítása' : '   T: idő megállítása');
}
// az E-gomb (DOM) az onUse()-t hívja; az első érintésre teljes képernyő (ahol a böngésző engedi)
{
  const btn = typeof document !== 'undefined' && document.getElementById ? document.getElementById('eBtn') : null;
  if (btn && typeof btn.addEventListener === 'function') {
    btn.addEventListener('pointerdown', e => { e.preventDefault(); onUse(); });
    btn.addEventListener('pointerup', () => goFullscreenOnce());
  }
}
let fullscreenTried = false;
function goFullscreenOnce() {
  if (fullscreenTried || !touchMode || typeof document === 'undefined') return;
  fullscreenTried = true;
  try {
    const de = document.documentElement;
    const p = de && de.requestFullscreen ? de.requestFullscreen() : null;
    const lock = () => { try { screen.orientation.lock('landscape').catch(() => {}); } catch (e) {} };
    if (p && p.then) p.then(lock, () => {}); else lock();
  } catch (e) { /* nem támogatott (pl. iOS Safari) */ }
}

// ===== Világ (véges sziget, determinisztikus, régió-alapú) – ADR-0003, a world.js-ből =====
// A világ (városok, utak, táj, házak, fák, járműhelyek) a world.js `World` moduljából jön; itt csak a
// játék-oldali burkolók vannak (azonos alakú objektumok, mint korábban). A World objektumai MEGOSZTOTTAK
// (gyorsítótár): a game.js sosem módosítja őket – ha kell, másolatot készít.
const VIEW_PAD = 600;            // a rajztávolság ráhagyása a látótér sugarán túl (px)

// a hash, a paletták és a háztípus a world.js-ből jön (a játékban és a tesztekben ugyanaz)
const { hash32, rand01, HOUSE_WALLS, HOUSE_ROOFS, SPECIAL_WALLS, ROOF_TYPES, HOUSE_TYPES, houseType, coversDoor, treeBlocksDoor } = World;
const TREE_R = World.C.TREE_R;   // a fatörzs ütközési sugara
// úton van-e (bármelyik út/utca folyosóján belül)
function onRoad(x, y) { return World.onRoad(x, y); }
// a (cx, cy) körüli sugárban lévő házak (a World befoglaló-téglalap szerint szűr)
function housesIn(cx, cy, radius) { return World.housesIn(cx, cy, radius); }
// a kezdőpont: a (0,0) város főutcáján, szabad helyen
function spawnPoint() { return World.spawnPoint(); }

// ha a (p.x,p.y) pont a (cx,cy) középpontú, w×h téglalapon (pad ráhagyással) belül van,
// a legkisebb elmozdulással kitolja a legközelebbi élre
function pushOutOfRect(p, cx, cy, w, h, pad) {
  const hw = w / 2 + pad, hh = h / 2 + pad;
  const dx = p.x - cx, dy = p.y - cy;
  if (Math.abs(dx) >= hw || Math.abs(dy) >= hh) return false;   // kívül
  const ox = hw - Math.abs(dx), oy = hh - Math.abs(dy);          // átfedés mindkét tengelyen
  if (ox < oy) p.x = cx + Math.sign(dx || 1) * hw;               // a kisebbik átfedés mentén tolunk ki
  else p.y = cy + Math.sign(dy || 1) * hh;
  return true;
}
// a pontot (játékos/jármű) kitolja minden közeli házból
function collideHouses(p, pad) {
  for (const h of housesIn(p.x, p.y, pad + 40)) pushOutOfRect(p, h.x, h.y, h.w, h.h, pad);   // a World a ház felméretével is bővít
}

// Elérhető (parkoló) járművek az utak mellett, az úton kívül – országúton és városi utcán is (World.vehicleSlotsIn), determinisztikusan.
// Ezek be-/felszállható, álló járművek (ADR-0004); a forgalomnak (traffic.js) akadályok (trafficObstacles, ADR-0020).
// Kivétel a determinisztikus világ alól (ADR-0009): a mozgatott járművek az új helyükön
// maradnak, és localStorage-ba mentődnek. A kulcs a jármű formula-ID-je.
const movedVehicles = new Map();                     // id → { x, y, angle, speed, kind, color, model }
let vehiclesVer = 0;                                 // a mozgatott járművek változásszámlálója (a forgalom akadály-gyorsítótárához)
const VEH_KEY = 'cica.vehicles2';                  // új világ → új kulcs; a régi (szofi.vehicles) tartalma kimarad
function loadVehicles() {
  try {
    const raw = (typeof localStorage !== 'undefined' && localStorage.getItem(VEH_KEY)) || null;
    if (!raw) return;
    const o = JSON.parse(raw);
    for (const id of Object.keys(o)) {                 // a szigeten kívül (a régi, végtelen világban) hagyott jármű az eredeti helyén indul
      const m = o[id];
      if (m && m.kind === 'lo' && id.startsWith('v_')) continue;   // a régi, gazdátlan lovak az istállóba kerültek (ADR-0063)
      if (m && World.inIsland(m.x, m.y) && (m.kind === 'csonak' || !World.inWater(m.x, m.y))) movedVehicles.set(id, m);   // a tóba (a kényszerített tó) esett autó/ló az eredeti helyére tér vissza
    }
    vehiclesVer++;
  } catch (e) { /* hibás/üres mentés – a formula-helyeket használjuk */ }
}
function saveVehicles() {
  try {
    if (typeof localStorage === 'undefined') return;
    const o = {}; for (const [id, v] of movedVehicles) o[id] = v;
    localStorage.setItem(VEH_KEY, JSON.stringify(o));
    if (ownedVehicles().length) acctMarkDirty();       // a saját (szalonban vett) járművek a fiókkal szinkronizáltak
  } catch (e) { /* a mentés nem kritikus */ }
}
function setVehicleMoved(id, v) { vehiclesVer++; movedVehicles.set(id, { x: v.x, y: v.y, angle: v.angle, speed: v.speed || 0, kind: v.kind, color: v.color, model: v.model }); }

// a (cx, cy) körüli sugárban álló járművek: a világ járműhelyei (másolatként, mert a World objektumai
// megosztottak), a mozgatottak az új helyükön (a formula-helyükön már nem)
function vehicleFrom(id, m) { return { x: m.x, y: m.y, a: m.angle, kind: m.kind, speed: m.speed, angle: m.angle, color: m.color, model: m.kind === 'auto' ? (m.model || 'kabrio') : undefined, id }; }
// a csónakok (World.boatSlotsIn, a tavakban) is ide tartoznak; noBoats → csak a szárazföldiek (pl. a forgalom akadályai)
function vehiclesIn(cx, cy, radius, noBoats) {
  const out = [];
  for (const s of World.vehicleSlotsIn(cx, cy, radius)) {
    if (movedVehicles.has(s.id)) continue;
    out.push({ x: s.x, y: s.y, a: s.a, kind: s.kind, speed: 0, angle: s.a, color: s.color, model: s.model, id: s.id });
  }
  if (!noBoats) for (const b of World.boatSlotsIn(cx, cy, radius)) {
    if (movedVehicles.has(b.id)) continue;
    out.push({ x: b.x, y: b.y, a: b.a, kind: 'csonak', speed: 0, angle: b.a, color: b.color, id: b.id });
  }
  if (noBoats) { for (const [id, m] of movedVehicles) if (m.kind !== 'csonak' && Math.hypot(m.x - cx, m.y - cy) <= radius) out.push(vehicleFrom(id, m)); return out; }
  for (const [id, m] of movedVehicles) if (Math.hypot(m.x - cx, m.y - cy) <= radius) out.push(vehicleFrom(id, m));
  return out;
}

// Fák (erdő, szórt, kerti) a World-ből: [{x,y,r,big}] – az úttól, házaktól, ajtóktól, tavaktól távol.
function treesIn(cx, cy, radius) { return World.treesIn(cx, cy, radius); }
// kör-akadályból kitolás: a sugáron (+pad) kívülre, a középpontból kifelé
function pushOutOfCircle(p, c, pad) {
  const dx = p.x - c.x, dy = p.y - c.y, d = Math.hypot(dx, dy), min = c.r + pad;
  if (d >= min) return false;
  const ux = d > 0 ? dx / d : 1, uy = d > 0 ? dy / d : 0;   // a középpontban is: adott irányba tolunk
  p.x = c.x + ux * min; p.y = c.y + uy * min;
  return true;
}
function collideTrees(p, pad) { for (const t of treesIn(p.x, p.y, pad + 60)) pushOutOfCircle(p, t, pad); }
// tó- és hegykörök (World.circlesIn): a fákhoz hasonlóan kitolnak; az egymásba lógó körök miatt
// néhány kört megyünk, amíg egyikben sem vagyunk
function collideTerrain(p, pad) {
  const cs = World.circlesIn(p.x, p.y, pad + 40).concat(roundSolids(p.x, p.y, pad + 40, pad >= 14));   // + a körforgalom szigete (jármű) / kútja, szobrai (gyalogos)
  for (let k = 0; k < 4; k++) { let moved = false; for (const c of cs) if (pushOutOfCircle(p, c, pad)) moved = true; if (!moved) break; }
}

// ===== A sziget partja: a parton túl tenger van, oda semmi sem mehet =====
const COAST_MARGIN = 60;         // a mozgás ennyivel a part (World.islandBounds) előtt áll meg (px)
const ISLE = World.islandBounds();
const COAST_X0 = ISLE.x0 + COAST_MARGIN, COAST_Y0 = ISLE.y0 + COAST_MARGIN, COAST_X1 = ISLE.x1 - COAST_MARGIN, COAST_Y1 = ISLE.y1 - COAST_MARGIN;
// a (x,y)-hoz legközelebbi bejárható szigeti pont (a benti pont önmaga)
function clampToIsland(x, y) {
  if (player.isle) { const I = curIsle(); if (I) { const d = Math.hypot(x - I.x, y - I.y), r = I.r - 18; return d <= r ? { x, y } : { x: I.x + (x - I.x) * r / d, y: I.y + (y - I.y) * r / d }; } }   // a szigeten a sziget korongja a világ (ADR-0037)
  return { x: Math.max(COAST_X0, Math.min(COAST_X1, x)), y: Math.max(COAST_Y0, Math.min(COAST_Y1, y)) };
}
// a part előtti sávban vagy a tengeren van-e (fél px tűréssel: a clampToIsland pontja biztosan szabad)
function pastCoast(x, y) { if (player.isle) return false; return x < COAST_X0 - 0.5 || x > COAST_X1 + 0.5 || y < COAST_Y0 - 0.5 || y > COAST_Y1 + 0.5; }
// láthatatlan fal: a játékost / járművet visszateszi a szigetre; a többi kitolás UTÁN hívandó. dt > 0 (vezetés): a jármű a
// partnak hajtva megáll, a part mentén csúszva alig lassul (a sebesség partra merőleges része számít)
function collideCoast(p, dt) {
  const c = clampToIsland(p.x, p.y), ox = p.x - c.x, oy = p.y - c.y;
  if (!ox && !oy) return false;
  p.x = c.x; p.y = c.y;
  if (dt > 0 && p.speed) {
    const dir = Math.sign(p.speed), vx = Math.cos(p.angle) * dir, vy = Math.sin(p.angle) * dir;
    const f = Math.max(vx * Math.sign(ox), vy * Math.sign(oy), 0);   // 1: szemből, 0: párhuzamosan
    p.speed *= Math.max(0, 1 - 12 * f * f * dt);
  }
  return true;
}

// ===== Hóember télen (a spec „Hóember télen”): helyi, mentett, tavasszal elolvad =====
// snowmen: [{x, y, s (1..3 szint), year (a tél éve), t0 (csak futásidejű: a legfelső szint növekedésének kezdete)}]
let snowmen = [];
const SNOWMAN_R = 14, SNOWMAN_MAX = 40, SNOWMAN_KEY = 'cica.snowmen', SNOWMAN_GROW = 0.6, SNOWMAN_REACH = 60, SNOWMAN_AHEAD = 36, SNOWMAN_GAP = 30, SNOWMAN_LIM = 1e7;
function snowYear(t) { return Math.floor(t / (4 * World.C.SEASON_LEN)); }
// a hóember olvadása 0..1: télen 0; a tavasz elején a hótakaróval együtt nő (a hótakaró 0,5 → 0)
function snowmanMelt(t) { return World.seasonInfo(t).id === 0 ? Math.max(0, Math.min(1, 1 - 2 * snowCover(t))) : 0; }
// él-e a hóember az adott időben: az idei télen, vagy a tavaszon (míg a hótakaró el nem fogy) a tavalyi télé
function snowmanAlive(m, t) {
  const id = World.seasonInfo(t).id, y = snowYear(t);
  return (id === 3 && m.year === y) || (id === 0 && m.year === y - 1 && snowCover(t) > 0);
}
function snowmenLive() {                              // az elavultak (más év, elolvadt) kiesnek; üres lista → nincs óra-számítás
  if (!snowmen.length) return snowmen;
  const t = cycleClock(), n = snowmen.length;
  snowmen = snowmen.filter(m => snowmanAlive(m, t));
  if (snowmen.length !== n) saveSnowmen();
  return snowmen;
}
function snowmenNear(x, y, r) { return snowmenLive().filter(m => Math.abs(m.x - x) <= r && Math.abs(m.y - y) <= r); }
function saveSnowmen() {
  if (urlClock) return;                               // a ?ido= kipróbáló munkamenet nem írja felül a valódi mentést
  try { if (typeof localStorage !== 'undefined') localStorage.setItem(SNOWMAN_KEY, JSON.stringify(snowmen.map(m => ({ x: Math.round(m.x), y: Math.round(m.y), s: m.s, year: m.year })))); } catch (e) { /* nem kritikus */ }
  acctMarkDirty();
}
function cleanSnowmen(list) {                         // hibatűrő: bármi gyanús elem kiesik; csak az érvényes (idei / tavalyi tavaszi) hóemberek maradnak
  const out = [];
  if (!Array.isArray(list)) return out;
  const t = cycleClock();
  for (const m of list) {
    if (!m || typeof m !== 'object') continue;
    const { x, y, s, year } = m;
    if (![x, y].every(v => Number.isFinite(v) && Math.abs(v) <= SNOWMAN_LIM) || !(Number.isInteger(s) && s >= 1 && s <= 3) || !Number.isInteger(year)) continue;
    if (snowmanAlive({ year }, t)) out.push({ x, y, s, year });
  }
  return out.length > SNOWMAN_MAX ? out.slice(-SNOWMAN_MAX) : out;
}
function loadSnowmen() {
  snowmen = [];
  if (urlClock) return;                               // ?ido=: nem olvassa a valódi mentést (mint a loadTimeFreeze)
  let list = null;
  try { const raw = typeof localStorage !== 'undefined' && localStorage.getItem(SNOWMAN_KEY); if (raw) list = JSON.parse(raw); } catch (e) { return; }
  snowmen = cleanSnowmen(list);
}
// a legközelebbi befejezetlen hóember a játékos közelében (azt építjük tovább)
function unfinishedSnowman() {
  let best = null, bd = SNOWMAN_REACH;
  for (const m of snowmenLive()) { const d = Math.hypot(m.x - player.x, m.y - player.y); if (m.s < 3 && d < bd) { bd = d; best = m; } }
  return best;
}
function snowmanSpot() { return { x: player.x + Math.cos(player.a) * SNOWMAN_AHEAD, y: player.y + Math.sin(player.a) * SNOWMAN_AHEAD }; }
function canBuildSnowman() {
  if (World.seasonInfo(cycleClock()).id !== 3) return false;
  if (player.inHouse || player.riding || player.holding) return false;
  if (onRoad(player.x, player.y) || World.inWater(player.x, player.y, 20)) return false;
  if (unfinishedSnowman()) return true;               // a félkész hóember folytatható (a szabad hely már akkor megvolt)
  const p = snowmanSpot();
  if (onRoad(p.x, p.y) || World.inWater(p.x, p.y, 20) || blockedAt(p.x, p.y, SNOWMAN_GAP) || World.onTracks(p.x, p.y, SNOWMAN_R)) return false;
  for (const v of vehiclesIn(p.x, p.y, 200)) if (vehicleReach(v, p.x, p.y) < SNOWMAN_R + 4) return false;   // nem épül jármű testére / mellé
  return true;   // a hóember is akadály (SNOWMAN_GAP-en belül nincs másik)
}
function buildSnowman() {
  if (!canBuildSnowman()) return false;
  let m = unfinishedSnowman();
  if (m) m.s++;
  else {
    const p = snowmanSpot();
    m = { x: Math.round(p.x), y: Math.round(p.y), s: 1, year: snowYear(cycleClock()) };
    snowmen.push(m);
    if (snowmen.length > SNOWMAN_MAX) snowmen.splice(0, snowmen.length - SNOWMAN_MAX);   // a legrégebbi eltűnik
  }
  m.t0 = time;
  saveSnowmen();
  showMsg(m.s >= 3 ? 'Kész a hóember!' : `Hóember épül (${m.s}/3)`);
  return true;
}
// gyalogos kitolása a hóemberekből (a nyilakkal sem sétál át rajta)
function collideSnowmen(p, pad) {
  for (const m of snowmenNear(p.x, p.y, SNOWMAN_R + pad + 10)) pushOutOfCircle(p, { x: m.x, y: m.y, r: SNOWMAN_R }, pad);
}

// ===== Útkeresés (ADR-0016) =====
// A* egy rácson a kiindulás és a cél köré vett ablakban; az akadályok (házak, fák, tó- és hegykörök) EGYSZER gyűlnek ki.
// Korlátos (távolság + csomópontszám), hogy sosem fagyaszthassa a játékot; nincs út → null.
const PATH_CELL = 20, PATH_MAX = 3000, PATH_MARGIN = 240, PATH_NODES = 12000, PATH_SNAP = 8;
const CLEAR_FOOT = 12, CLEAR_VEH = 40;       // a szereplő/jármű sugara az akadályoktól
// a hóemberek kör-akadályai (r = SNOWMAN_R); a World megosztott köreit nem módosítjuk: ha van közeli hóember, új tömb készül
function collectObstacles(cx, cy, r) {
  let circles = World.circlesIn(cx, cy, r + 60);
  const sm = snowmenNear(cx, cy, r + 60);
  if (sm.length) circles = circles.concat(sm.map(m => ({ x: m.x, y: m.y, r: SNOWMAN_R })));
  return { houses: housesIn(cx, cy, r + 200), trees: treesIn(cx, cy, r + 60), circles, rects: solidRectsNear(cx, cy, r + 60) };
}
function isBlocked(o, x, y, clear) {
  if (pastCoast(x, y)) return true;                      // a part előtti sáv és a tenger
  if (roundBlocked(x, y, clear)) return true;            // körforgalom (ADR-0057)
  for (const h of o.houses) if (Math.abs(x - h.x) < h.w / 2 + clear && Math.abs(y - h.y) < h.h / 2 + clear) return true;
  for (const t of o.trees) if (Math.hypot(x - t.x, y - t.y) < t.r + clear) return true;
  for (const c of o.circles || []) if (Math.hypot(x - c.x, y - c.y) < c.r + clear) return true;   // tó, hegy
  for (const f of o.rects || []) if (Math.abs(x - f.x) < f.w / 2 + Math.min(clear, FENCE_PAD_FOOT) && Math.abs(y - f.y) < f.h / 2 + Math.min(clear, FENCE_PAD_FOOT)) return true;   // strandi szilárd építmények
  return false;
}
function lineClearO(o, x0, y0, x1, y1, clear) {
  const len = Math.hypot(x1 - x0, y1 - y0), n = Math.max(1, Math.ceil(len / (PATH_CELL / 2)));
  for (let i = 0; i <= n; i++) if (isBlocked(o, x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n, clear)) return false;
  return true;
}
function blockedAt(x, y, clear) { return isBlocked(collectObstacles(x, y, clear + 60), x, y, clear); }
function lineClear(x0, y0, x1, y1, clear) {
  return lineClearO(collectObstacles((x0 + x1) / 2, (y0 + y1) / 2, Math.hypot(x1 - x0, y1 - y0) / 2 + 100), x0, y0, x1, y1, clear);
}
function findPath(x0, y0, x1, y1, clear) {
  const dist = Math.hypot(x1 - x0, y1 - y0);
  if (dist > PATH_MAX) return null;
  let bx0 = Math.min(x0, x1) - PATH_MARGIN, by0 = Math.min(y0, y1) - PATH_MARGIN;
  let bx1 = Math.max(x0, x1) + PATH_MARGIN, by1 = Math.max(y0, y1) + PATH_MARGIN;
  // a nagy kör-akadályok (tó, hegy) nem férnek a szokásos ablakba: az ablakot kitoljuk, hogy a
  // belelógó körök (+ a szereplő sugara + két cella) teljesen beleférjenek, és így körbe lehessen menni
  for (let k = 0; k < 3; k++) {
    let grew = false;
    for (const c of World.circlesIn((bx0 + bx1) / 2, (by0 + by1) / 2, Math.hypot(bx1 - bx0, by1 - by0) / 2)) {
      if (c.x + c.r < bx0 || c.x - c.r > bx1 || c.y + c.r < by0 || c.y - c.r > by1) continue;   // nem lóg az ablakba
      const m = c.r + clear + 2 * PATH_CELL;
      if (c.x - m < bx0) { bx0 = c.x - m; grew = true; }
      if (c.x + m > bx1) { bx1 = c.x + m; grew = true; }
      if (c.y - m < by0) { by0 = c.y - m; grew = true; }
      if (c.y + m > by1) { by1 = c.y + m; grew = true; }
    }
    if (!grew) break;
  }
  const o = collectObstacles((bx0 + bx1) / 2, (by0 + by1) / 2, Math.hypot(bx1 - bx0, by1 - by0) / 2);
  if (lineClearO(o, x0, y0, x1, y1, clear)) return [{ x: x1, y: y1 }];       // szabad terep: egyenes
  const cols = Math.ceil((bx1 - bx0) / PATH_CELL), rows = Math.ceil((by1 - by0) / PATH_CELL);
  const state = new Uint8Array(cols * rows);                                  // 0 ismeretlen, 1 szabad, 2 foglalt
  const cx = i => bx0 + (i + 0.5) * PATH_CELL, cy = j => by0 + (j + 0.5) * PATH_CELL;
  const free = (i, j) => {
    if (i < 0 || j < 0 || i >= cols || j >= rows) return false;
    const k = j * cols + i;
    if (!state[k]) state[k] = isBlocked(o, cx(i), cy(j), clear) ? 2 : 1;
    return state[k] === 1;
  };
  const cellOf = (x, y) => [Math.min(cols - 1, Math.max(0, Math.floor((x - bx0) / PATH_CELL))), Math.min(rows - 1, Math.max(0, Math.floor((y - by0) / PATH_CELL)))];
  const snap = (x, y) => {                                                   // a legközelebbi szabad cella (gyűrűkben)
    const [ci, cj] = cellOf(x, y);
    if (free(ci, cj)) return [ci, cj];
    for (let r = 1; r <= PATH_SNAP; r++) {
      let best = null, bd = Infinity;
      for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
        if (Math.max(Math.abs(di), Math.abs(dj)) !== r || !free(ci + di, cj + dj)) continue;
        const d = Math.hypot(cx(ci + di) - x, cy(cj + dj) - y);
        if (d < bd) { bd = d; best = [ci + di, cj + dj]; }
      }
      if (best) return best;
    }
    return null;
  };
  const s = snap(x0, y0), g = snap(x1, y1);
  if (!s || !g) return null;
  // A*: bináris kupac [f, idx], oktil-heurisztika, nincs sarokvágás
  const heap = [];
  const push = (f, idx) => { heap.push([f, idx]); let c = heap.length - 1; while (c > 0) { const p = (c - 1) >> 1; if (heap[p][0] <= heap[c][0]) break; [heap[p], heap[c]] = [heap[c], heap[p]]; c = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let c = 0; for (;;) { let l = 2 * c + 1, r = l + 1, m = c; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === c) break; [heap[m], heap[c]] = [heap[c], heap[m]]; c = m; } } return top; };
  const SQ2 = Math.SQRT2, gi = g[0], gj = g[1];
  const h = (i, j) => { const dx = Math.abs(i - gi), dy = Math.abs(j - gj); return dx + dy + (SQ2 - 2) * Math.min(dx, dy); };
  const gs = new Float32Array(cols * rows).fill(Infinity), par = new Int32Array(cols * rows).fill(-1);
  const sk = s[1] * cols + s[0], gk = gj * cols + gi;
  gs[sk] = 0; push(h(s[0], s[1]), sk);
  let expanded = 0, found = false;
  while (heap.length) {
    const [f, k] = pop(); const i = k % cols, j = (k / cols) | 0;
    if (f > gs[k] + h(i, j) + 1e-3) continue;                                // elavult bejegyzés
    if (k === gk) { found = true; break; }
    if (++expanded > PATH_NODES) return null;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      if (!di && !dj) continue;
      const ni = i + di, nj = j + dj;
      if (!free(ni, nj)) continue;
      if (di && dj && (!free(i + di, j) || !free(i, j + dj))) continue;
      const nk = nj * cols + ni, ng = gs[k] + (di && dj ? SQ2 : 1);
      if (ng < gs[nk]) { gs[nk] = ng; par[nk] = k; push(ng + h(ni, nj), nk); }
    }
  }
  if (!found) return null;
  const cells = []; for (let k = gk; k !== -1 && k !== sk; k = par[k]) cells.push({ x: cx(k % cols), y: cy((k / cols) | 0) });
  cells.reverse();
  const goalFree = !isBlocked(o, x1, y1, clear);
  if (cells.length) { if (goalFree) cells[cells.length - 1] = { x: x1, y: y1 }; } else cells.push(goalFree ? { x: x1, y: y1 } : { x: cx(gi), y: cy(gj) });
  // sztringhúzás: a lehető legtávolabbi, még szabad rálátású pontra ugrunk
  const P = [{ x: x0, y: y0 }].concat(cells), out = [];
  for (let a = 0; a < P.length - 1;) {
    let j = P.length - 1;
    while (j > a + 1 && !lineClearO(o, P[a].x, P[a].y, P[j].x, P[j].y, clear)) j--;
    out.push(P[j]); a = j;
  }
  return out;
}

// minden háznak egy kutya vagy macska, determinisztikusan a seedből; a kezdőpont a ház mellett
const ANIMAL_ROAM = 60;          // ennyit kóborol a kezdőpont körül
const BARK_RANGE = 130;          // ennyin belül két kutya egymásra ugat
const CAT_COLORS = ['#c98a3a', '#2b2b2b', '#e8e2d4', '#8a6b4a', '#6b6b6b'];   // cirmos, fekete, fehér, barna, szürke
const DOG_COLORS = ['#8a6b4a', '#4a3524', '#d9c7a0', '#5a4632'];
function animalFor(h) {
  const kind = (h.seed >>> 20) % 2 ? 'kutya' : 'macska';
  const color = kind === 'kutya' ? DOG_COLORS[(h.seed >>> 22) % DOG_COLORS.length] : CAT_COLORS[(h.seed >>> 22) % CAT_COLORS.length];
  const hx = h.x + h.w / 2 + 26, hy = h.y;
  let tree = null;                                       // a legközelebbi fa (macska: felmászik; kutya: odapisil)
  { let best = null, bd = 220;
    for (const tr of treesIn(hx, hy, 260)) { const d = Math.hypot(tr.x - hx, tr.y - hy); if (d < bd) { bd = d; best = tr; } }
    tree = best ? { x: best.x, y: best.y } : null;
  }
  return { kind, color, hx, hy, seed: h.seed, house: { x: h.x, y: h.y, w: h.w, h: h.h }, tree };
}
// determinisztikus „séta" a kezdőpont körül; fajfüggő jelleg + seedből vett fáziseltolás,
// hogy mindegyik máshol járjon és máshogy mozogjon; a ház alaprajzából kiszorítjuk (ne másszon a falra)
function animalPose(an, t) {
  const ph1 = (an.seed % 628) / 100, ph2 = ((an.seed >>> 5) % 628) / 100;   // 0..2π fázis
  const vary = 0.75 + (an.seed % 50) / 100;            // 0.75..1.25 egyéni tempó-szorzó
  let x, y, a, moving = true, phase = 0;
  if (an.kind === 'macska') {
    // cica: lassú, kis körzet, meg-megállással (dwell)
    const sp = 0.5 * vary, R = ANIMAL_ROAM * 0.45;
    const ex = Math.sin(t * sp + ph1), ey = Math.sin(t * sp * 0.7 + ph2);
    const dwellx = Math.sign(ex) * Math.pow(Math.abs(ex), 0.5), dwelly = Math.sign(ey) * Math.pow(Math.abs(ey), 0.5);
    x = an.hx + dwellx * R; y = an.hy + dwelly * R;
    const nx = an.hx + Math.sin(t * sp + 0.15 + ph1) * R; a = Math.atan2(0, nx - x);
    phase = t * sp * 4;
  } else {
    // kutya: céltudatos kocogás egy irányba, majd megáll szaglászni, aztán új irány (determinisztikus a seedből + ciklusból)
    const CYC = 4.2 / vary;                              // egy szakasz hossza (kocogás + megállás)
    const walk = 0.72;                                   // a szakasz ennyi hányadában kocog, utána megáll
    const seg = Math.floor(t / CYC), local = (t / CYC) - seg;   // hányadik szakasz, azon belül hol
    const heading = (hash32(an.seed, seg) / 4294967296) * Math.PI * 2;   // a szakasz iránya a seedből
    // a szakasz kezdőpontja: az előző szakaszok elmozdulásainak összege, a ház körül tartva
    const home = (sx, sy) => {                            // korlátos: a kezdőpont (hx,hy) körül
      const dx = sx - an.hx, dy = sy - an.hy, d = Math.hypot(dx, dy), max = ANIMAL_ROAM;
      return d > max ? [an.hx + dx / d * max, an.hy + dy / d * max] : [sx, sy];
    };
    // a szakaszon belül a kocogás-rész elején/vége között interpolálunk (ease), a megállás-részben állunk
    const prog = Math.min(1, local / walk);              // 0..1 a kocogás alatt, 1 a megálláskor
    const ease = prog < 0.5 ? 2 * prog * prog : 1 - Math.pow(-2 * prog + 2, 2) / 2;   // sima gyorsulás/lassulás
    const base = segStart(an, seg);                      // a szakasz eleje (determinisztikus)
    const dist = ANIMAL_ROAM * 0.6;
    let px = base.x + Math.cos(heading) * dist * ease, py = base.y + Math.sin(heading) * dist * ease;
    [px, py] = home(px, py);
    x = px; y = py; a = heading;
    moving = local < walk;                               // a szakasz vége fele megáll (szaglászik)
    phase = moving ? (local / walk) * Math.PI * 6 : 0;   // lépésfázis csak kocogás közben
  }
  // a ház a kezdőponttól balra van; tartsuk a háztól jobbra (sima, egyoldali korlát – nincs átugrás)
  if (an.house) { const edge = an.house.x + an.house.w / 2 + 8; if (x < edge) x = edge; }
  // a macska időnként felmászik a legközelebbi fára (determinisztikus ciklus a seedből + időből)
  let onTree = false, peeing = false;
  if (an.kind === 'macska' && an.tree) {
    const cyc = (t * 0.12 + (an.seed % 100) / 100) % 1;    // ~8 mp-es ciklus, seedből eltolva
    if (cyc > 0.55 && cyc < 0.8) { onTree = true; x = an.tree.x; y = an.tree.y; a = 0; moving = false; }
  }
  // a kutya időnként a fához megy és lepisili (determinisztikus ciklus)
  if (an.kind === 'kutya' && an.tree) {
    const cyc = (t * 0.1 + (an.seed % 100) / 100) % 1;     // ~10 mp-es ciklus
    const px = an.tree.x - 14, py = an.tree.y + 6;         // a fa törzse mellé állna
    const inHouse = an.house && Math.abs(px - an.house.x) < an.house.w / 2 + 6 && Math.abs(py - an.house.y) < an.house.h / 2 + 6;
    if (cyc > 0.6 && cyc < 0.78 && !inHouse) {             // csak ha a pisilő hely a házon kívül van
      peeing = true; moving = false; x = px; y = py;
      a = Math.atan2(an.tree.y - y, an.tree.x - x);        // a fa felé fordul
    }
  }
  return { x, y, a, onTree, peeing, moving, phase };
}
// egy kutya-szakasz kezdőpontja: az utóbbi néhány szakasz elmozdulásának összege a ház körül
// (a ház-körüli korlát miatt a régebbi szakaszok hatása elhanyagolható, ezért legfeljebb 8-at nézünk – korlátos költség)
function segStart(an, seg) {
  let x = an.hx, y = an.hy;
  for (let s = Math.max(0, seg - 8); s < seg; s++) {
    const heading = (hash32(an.seed, s) / 4294967296) * Math.PI * 2;
    x += Math.cos(heading) * ANIMAL_ROAM * 0.6; y += Math.sin(heading) * ANIMAL_ROAM * 0.6;
    const dx = x - an.hx, dy = y - an.hy, d = Math.hypot(dx, dy);
    if (d > ANIMAL_ROAM) { x = an.hx + dx / d * ANIMAL_ROAM; y = an.hy + dy / d * ANIMAL_ROAM; }   // a ház körül tartva
  }
  return { x, y };
}
function animalsIn(cx, cy, radius) {                     // a közeli házak állatai (a mostani pózukban)
  const out = [];
  for (const h of housesIn(cx, cy, radius)) { const an = animalFor(h); const p = animalPose(an, time); out.push({ an, x: p.x, y: p.y, a: p.a, onTree: p.onTree, peeing: p.peeing, moving: p.moving, phase: p.phase, barking: false }); }
  for (let i = 0; i < out.length; i++) for (let j = i + 1; j < out.length; j++) {   // két közeli kutya egymásra ugat
    if (out[i].an.kind === 'kutya' && out[j].an.kind === 'kutya' && Math.hypot(out[i].x - out[j].x, out[i].y - out[j].y) < BARK_RANGE) {
      out[i].barking = out[j].barking = true;
      const ang = Math.atan2(out[j].y - out[i].y, out[j].x - out[i].x);   // egymás felé fordulnak
      out[i].a = ang; out[j].a = ang + Math.PI;
    }
  }
  return out;
}

// ===== Átkelő állatok (vadveszély): nyúl, őz, róka, tehén az országúton =====
// A világ órája (mp) – a World tiszta függvényei paraméterként kapják; a tesztben felülírható (setWorldClock).
// Hibakereséshez az URL ?ido=<mp> paramétere felülírja: a megadott időről indul és onnan halad tovább.
function clockFromSearch(search) {                       // → óra-függvény, vagy null (nincs / hibás paraméter)
  const m = /[?&]ido=(-?\d+(?:\.\d+)?)(?:&|$)/.exec(typeof search === 'string' ? search : '');
  if (!m) return null;
  const start = Date.now() / 1000, t0 = Number(m[1]);
  return () => t0 + Date.now() / 1000 - start;
}
const urlClock = clockFromSearch(typeof window !== 'undefined' && window.location ? window.location.search : '');
let worldClock = urlClock || (() => Date.now() / 1000);
function setWorldClock(fn) { worldClock = fn; }

// ===== Az idő megállítása: a nap- és évszak-ciklus saját órája =====
// A cycleClock() a napszak (sötétítés, HUD) és az évszak (lombozat, hó, levelek, hóember) órája: szabadon a worldClock()
// + eltolás, megállítva a rögzített érték. Minden más (lámpák, állatok, forgalom, szél) a worldClock()-on megy tovább.
// Helyi, a többi játékost nem érinti. A ?ido= hibakereső munkamenet nem olvassa és nem írja a mentést.
const FREEZE_KEY = 'cica.idofagy', FREEZE_LIM = 1e12;
let timeFrozen = false, frozenT = 0, cycleOffset = 0;
function cycleClock() { return timeFrozen ? frozenT : worldClock() + cycleOffset; }
function toggleTimeFreeze() {
  if (timeFrozen) { cycleOffset = frozenT - worldClock(); timeFrozen = false; }   // onnan folytatódik, ahol megállt
  else { frozenT = cycleClock(); timeFrozen = true; }
  saveTimeFreeze();
  showMsg(timeFrozen ? 'Az idő megállt' : 'Újra telik az idő');
}
function saveTimeFreeze() {
  if (urlClock) return;
  try { if (typeof localStorage !== 'undefined') localStorage.setItem(FREEZE_KEY, JSON.stringify({ frozen: timeFrozen, t: frozenT, off: cycleOffset })); } catch (e) { /* nem kritikus */ }
}
function loadTimeFreeze() {                              // hibatűrő: bármi gyanús → szabadon futó idő, eltolás nélkül
  timeFrozen = false; frozenT = 0; cycleOffset = 0;
  if (urlClock) return;
  let o = null;
  try { const raw = typeof localStorage !== 'undefined' && localStorage.getItem(FREEZE_KEY); if (raw) o = JSON.parse(raw); } catch (e) { return; }
  const ok = v => Number.isFinite(v) && Math.abs(v) <= FREEZE_LIM;
  if (!o || typeof o.frozen !== 'boolean' || !ok(o.t) || !ok(o.off)) return;
  timeFrozen = o.frozen; frozenT = o.t; cycleOffset = o.off;
}
// az átkelők listáját helyenként memoizáljuk (megosztott World-objektumok, nem módosítjuk); az állatok helye időfüggő, azt nem
const crossMemo = { x: NaN, y: NaN, r: 0, list: [] };
function crossingAnimalsIn(cx, cy, r, t) {               // [{ c, an }] – az adott időben épp átkelő állatok
  if (crossMemo.x !== cx || crossMemo.y !== cy || crossMemo.r !== r) {
    crossMemo.x = cx; crossMemo.y = cy; crossMemo.r = r; crossMemo.list = World.crossingsIn(cx, cy, r);
  }
  const out = [];
  for (const c of crossMemo.list) { const an = World.crossingAnimal(c, t); if (an) out.push({ c, an }); }
  return out;
}
// a teljes futás (ADR-0062: ligettől az úton át a túloldali ligetig); a megijedt állat FLEE_SPEED-del gyorsabban szalad, és a ligetben tűnik el: [{ c, an, scared }]
const runMemo = { x: NaN, y: NaN, r: 0, list: [] };
function crossingRunsIn(cx, cy, r, t) {
  if (runMemo.x !== cx || runMemo.y !== cy || runMemo.r !== r) { runMemo.x = cx; runMemo.y = cy; runMemo.r = r; runMemo.list = World.crossingsIn(cx, cy, r + 1300); }   // a liget ≤ 1100 px-re van az úttól
  const out = [];
  for (const c of runMemo.list) for (const an of World.crossingRun(c, t, n => fleeBoost(c, n, t))) if (Math.hypot(an.x - cx, an.y - cy) <= r) out.push({ c, an, scared: animalHits.has(c.id + ':' + an.n) });
  return out;
}
const fleeBoost = (c, n, t) => { const h = animalHits.get(c.id + ':' + n); return h ? FLEE_SPEED * Math.max(0, t - h.t0) : 0; };
// a közlekedési lámpák listája helyenként memoizált (megosztott World-objektumok, nem módosítjuk); az állapotuk időfüggő, azt képkockánként számoljuk
const lightMemo = { x: NaN, y: NaN, r: 0, list: [] };
function lightsNear(cx, cy, r) {
  if (lightMemo.x !== cx || lightMemo.y !== cy || lightMemo.r !== r) {
    lightMemo.x = cx; lightMemo.y = cy; lightMemo.r = r; lightMemo.list = World.lightsIn(cx, cy, r);
  }
  return lightMemo.list;
}
// enyhe ütközés: átkelésenként egyszer (kulcs: c.id + ':' + n) lassít és megrántja a kamerát; az állat megijed (csak a rajzban)
const HIT_SPEED = 60, HIT_REACH = 20, HIT_SLOW = 0.4, SHAKE_T = 0.25, SHAKE_AMP = 5;
const FLEE_SPEED = 220;                                  // az ütött állat ennyivel (px/mp) gyorsabban szalad tovább a ligetig
const animalHits = new Map();                            // kulcs → { c, n, t0 } – csak a még futó állatok (korlátos); t0 = a hit ideje (worldClock)
let camShake = 0;
const shake = { x: 0, y: 0 };                            // a kamera additív eltolása (képernyő-px)
function checkAnimalHits(dt) {
  camShake = Math.max(0, camShake - (dt > 0 ? dt : 0));
  const f = camShake / SHAKE_T;                          // determinisztikus rezgés, lecsengő amplitúdóval
  shake.x = f > 0 ? Math.sin(time * 60) * SHAKE_AMP * f : 0; shake.y = f > 0 ? Math.cos(time * 47) * SHAKE_AMP * 0.5 * f : 0;
  const t = worldClock();
  for (const [key, h] of animalHits) { if (!World.crossingRun(h.c, t).some(an => an.n === h.n)) animalHits.delete(key); }   // csak ha a rendes futás is véget ért: előbb törölve az állat visszaugrana az útra; így kiesnek (házban is: nincs korlátlan növekedés)
  if (player.inHouse) return;
  const v = player.riding;
  if (!v || !(Math.abs(v.speed || 0) >= HIT_SPEED)) return;   // gyalogosan / lassan nincs ütközés
  for (const { c, an } of crossingAnimalsIn(player.x, player.y, viewRadius(), t)) {
    const key = c.id + ':' + an.n;
    if (animalHits.has(key) || vehicleReach(v, an.x, an.y) > HIT_REACH) continue;
    animalHits.set(key, { c, n: an.n, t0: t });
    v.speed *= HIT_SLOW; camShake = SHAKE_T;
    break;                                               // képkockánként legfeljebb egy ütközés
  }
}

// ===== Játékos =====
// A világ koordináta-rendszere független a képernyőtől; a kamera a játékost követi.
const SPEED = 240;                                   // px / mp
const SPAWN = spawnPoint();                          // a (0,0) város főutcáján
const player = { x: SPAWN.x, y: SPAWN.y, a: 0, name: 'Szofi', color: '#2f6fd0', riding: null, inHouse: null, ix: 0, iy: 0, inBed: false, holding: '', sleepT: 0, sitting: null, seat: null, eating: null, meal: { sel: 0, dishes: [], eating: null }, weave: { sel: 0, kind: null, t: 0, done: 0, last: null }, schoolWord: '', schoolMath: [], fridgeOpen: false, fridgeSel: 0, seedPlot: null, seedYard: null, salonOpen: false, salonSel: 0, quiz: null, lounge: null, list: null, seedSel: 0, money: 500, bag: {}, basket: {}, ate: 0 };
// ===== Gazdaság: pénztárca, kosár, szatyor, hűtő (bolt-konyha terv) =====
// Tiszta, tesztelhető egység a `player`-hez kötve. A pénz egész Ft és sosem negatív/NaN; a darabszámok megmaradnak
// (kosár → szatyor → hűtő → kéz → megevett). Mentés: localStorage (cica.wallet / cica.bag / cica.fridge).
const FOODS = {
  kifli: { price: 40, label: 'kifli' }, tojas: { price: 60, label: 'tojás' }, croissant: { price: 90, label: 'croissant' },
  repa: { price: 50, label: 'répa' }, paradicsom: { price: 70, label: 'paradicsom' }, virsli: { price: 120, label: 'virsli' }, uborka: { price: 60, label: 'uborka' },
  tej: { price: 80, label: 'tej' }, himtojas: { price: 120, label: 'hímzett tojás' }, vaj: { price: 100, label: 'vaj' }, smoothie: { price: 130, label: 'smoothie' }, csokinyuszi: { price: 90, label: 'csokinyuszi' }, vattacukor: { price: 80, label: 'vattacukor' },
  banan: { price: 60, label: 'banán' }, alma: { price: 50, label: 'alma' }, eper: { price: 90, label: 'eper' }, gorogdinnye: { price: 110, label: 'görögdinnye' },
  szolo: { price: 80, label: 'szőlő' }, narancs: { price: 70, label: 'narancs' }, kenyer: { price: 70, label: 'kenyér' }, sajt: { price: 100, label: 'sajt' }, sutemeny: { price: 90, label: 'sütemény' },
};
// ===== Ruhák (ADR-0031): a gyár termékei a boltban megvehetők és felvehetők =====
// CLOTHES[id] = { label, price, slot, code, color }; egy helyre egy ruha fér (a pulóver és a kabát a „top” helyen osztozik).
// wardrobe[id] = true (birtokolt), wear[slot] = id (viselt). A kód (code) egy betű; az outfitCode() ezekből áll, és a hálózaton a `legs` mezőben megy.
const CLOTHES = Object.freeze({
  zokni: { label: 'ZOKNI', price: 100, slot: 'zokni', code: 'z', color: '#f4f0fa' },
  sapka: { label: 'SAPKA', price: 150, slot: 'fej', code: 's', color: '#d6342b' },
  kesztyu: { label: 'KESZTYŰ', price: 200, slot: 'kez', code: 'k', color: '#e8a030' },
  pulover: { label: 'PULÓVER', price: 300, slot: 'top', code: 'p', color: '#e07bb0' },
  nadrag: { label: 'NADRÁG', price: 350, slot: 'nadrag', code: 'n', color: '#3f5fa8' },
  kabat: { label: 'KABÁT', price: 500, slot: 'top', code: 'c', color: '#8a4fb0' },
});
const CLOTH_KEYS = Object.keys(CLOTHES), isCloth = k => typeof k === 'string' && Object.prototype.hasOwnProperty.call(CLOTHES, k);
const CLOTH_BY_CODE = Object.freeze(Object.fromEntries(CLOTH_KEYS.map(k => [CLOTHES[k].code, k])));
let swim = false;                                      // fürdőruhában van (az átöltöző fülkében átöltözött; a ruhái a `stash`-ben várnak, ADR-0041)
const wardrobe = {}, wear = {}, stash = {};                        // birtokolt ruhák, viselt ruhák (hely → id); helyi, mentett (cica.clothes), a fiókkal szinkronizált
function outfitCode(w = wear) { if (swim && w === wear) return 'f'; return CLOTH_KEYS.filter(k => w[CLOTHES[k].slot] === k).map(k => CLOTHES[k].code).join(''); }   // pl. „snp”: a hálózati mező (legs) és a rajz bemenete
function cleanOutfit(s) { return typeof s === 'string' ? [...new Set(s.slice(0, 9).split('').filter(c => c === 'f' || hasOwn(CLOTH_BY_CODE, c)))].join('') : ''; }   // a másiktól kapott kód tisztítva
function buyCloth(id) {                                // vásárlás (elég pénz kell) és azonnali felvétel; birtokolt ruha: fel-/levétel
  if (!isCloth(id)) return { ok: false, msg: '' };
  const c = CLOTHES[id], price = priceOf(id), wr = swim ? stash : wear;     // fürdőruhában a ruha a fülkében marad: a vásárlás/felvétel a fülkei készletre megy
  if (wardrobe[id]) {
    if (wr[c.slot] === id) { delete wr[c.slot]; saveEconomy(); return { ok: true, msg: `LEVETTED: ${c.label}` }; }
    wr[c.slot] = id; saveEconomy(); return { ok: true, msg: swim ? `A FÜLKÉBEN VÁR: ${c.label}` : `FELVETTED: ${c.label}` };
  }
  if (!(player.money >= price)) return { ok: false, msg: 'KEVÉS A PÉNZ' };
  startAct('pay'); player.money -= price; wardrobe[id] = true; wr[c.slot] = id; saveEconomy();
  return { ok: true, msg: swim ? `MEGVETTED: ${c.label} −${price} Ft – A FÜLKÉBEN VÁR` : `MEGVETTED: ${c.label} −${price} Ft` };
}
function cleanClothes(src) {                           // tisztított betöltés: ismert ruha, birtokolt, a megfelelő helyen
  const own = {}, w = {};
  if (src && typeof src === 'object' && !Array.isArray(src)) {
    if (Array.isArray(src.own)) for (const id of src.own) if (isCloth(id)) own[id] = true;
    if (src.wear && typeof src.wear === 'object' && !Array.isArray(src.wear)) for (const slot of Object.keys(src.wear)) { const id = src.wear[slot]; if (isCloth(id) && own[id] && CLOTHES[id].slot === slot) w[slot] = id; }
  }
  return src && src.swim === true ? { own, wear: w, swim: true } : { own, wear: w };
}
function applyClothes(src) { const c = cleanClothes(src); for (const k of Object.keys(wardrobe)) delete wardrobe[k]; for (const k of Object.keys(wear)) delete wear[k]; Object.assign(wardrobe, c.own); Object.assign(wear, c.wear); for (const k of Object.keys(stash)) delete stash[k]; swim = false; if (c.swim) { Object.assign(stash, c.wear); for (const k of Object.keys(wear)) delete wear[k]; swim = true; } }   // fürdőruhában mentve: a mentett ruhák a fülkében vannak
const packClothes = () => ({ own: CLOTH_KEYS.filter(k => wardrobe[k]), wear: { ...(swim ? stash : wear) }, ...(swim ? { swim: true } : {}) });
// ===== Strand (ADR-0035): napágyak, fagylaltos kocsi, vízibicikli-bérlés, átöltöző fülke =====
// A geometriát a World.beach() adja (egy elrendezés-forrás: rajz, akadályok, E-zónák, öböl). Minden kliens-oldali, nincs szerverváltozás.
const BEACH_R = 700, BEACH_ICE = Object.freeze([
  { id: 'fagyi_v', label: 'VANÍLIA', price: 60, scoops: ['#fff3c4'] }, { id: 'fagyi_e', label: 'EPER', price: 70, scoops: ['#ff9fc0'] },
  { id: 'fagyi_c', label: 'CSOKI', price: 70, scoops: ['#7b4a2c'] }, { id: 'fagyi_k', label: 'KÉT GOMBÓC', price: 110, scoops: ['#ff9fc0', '#7b4a2c'] },
]);
const ICE_IDS = BEACH_ICE.map(r => r.id), isIce = n => ICE_IDS.includes(n);
const RENT_PRICE = 100, RENT_TIME = 300, ICE_EAT = 4;     // bérlés: 100 Ft, 3 perc; a fagyi 4 mp alatt elfogy
let rental = null, iceT0 = 0;                              // rental = { until } (a vízibicikli), iceT0 = a fagyi felvételének ideje
const beach = () => World.beach();
// a strand (homok + öböl) téglalapja a (x, y)-tól r-en belül van-e
function beachNear(x, y, r = BEACH_R) { const b = beach(); return b && x > b.bay.x0 - r && x < b.sand.x1 + r && y > b.sand.y0 - r && y < b.sand.y1 + r ? b : null; }
const curIsle = () => { const b = beach(); return (b && player.isle && b.isles[player.isle - 1]) || null; };   // player.isle: 0 / false = nem szigeten, 1 = ugrálóváras, 2 = fókás (ADR-0053)
const isleNear = (x, y, pad) => { const b = beach(); return (b && b.isles.find(I => Math.hypot(x - I.x, y - I.y) < I.r + pad)) || null; };
const beachSolidCache = new WeakMap();
function beachSolids(b) {                                  // a szilárd építmények (kocsi, bódé, fülke) – ugyanaz a téglalap, mint a rajzé
  let r = beachSolidCache.get(b); if (!r) beachSolidCache.set(b, r = [b.truck, b.booth, b.cabin, ...b.castles.map(c => ({ x: c.x, y: c.y, w: 70, h: 70 })), b.bounce, ...b.seals]);
  return r;
}
const FENCE_PAD_FOOT = 8, FENCE_PAD_VEH = 14;
function solidRectsNear(cx, cy, r) {                   // a (cx,cy) körüli r sugarú négyzetbe lógó strandi szilárd építmények (megosztott objektumok)
  const out = [], bb = beachNear(cx, cy, r + 40);
  if (bb) for (const f of beachSolids(bb)) if (Math.abs(f.x - cx) < r + f.w / 2 && Math.abs(f.y - cy) < r + f.h / 2) out.push(f);
  return out;
}
function collideFences(p, pad) { for (const f of solidRectsNear(p.x, p.y, pad + 40)) pushOutOfRect(p, f.x, f.y, f.w, f.h, pad); }
// ---- zónák az E-hez: { kind, i, d (a szélétől mért táv), act } a legközelebbi, ha elég közel van ----
function beachTarget(px, py) {
  const b = beach(); if (!b) return null;
  let best = null, bd = 44;
  const pick = (d, o) => { if (d < bd) { bd = d; best = o; } };
  const isl = isleNear(px, py, 60);
  if (isl) {                                                                       // a szigeteken: ugrálóvár / fókák, a kikötött vízibicikli
    if (isl === b.isle) pick(edgeDist(b.bounce, px, py), { kind: 'ugral', act: startBounce });
    else b.seals.forEach((q, i) => pick(edgeDist(q, px, py), { kind: 'foka', i, act: () => feedSeal(i) }));
    if (rental && rental.parked) pick(Math.hypot(px - rental.parked.x, py - rental.parked.y) - 60, { kind: 'bicikli', act: boardParked });
    return best;
  }
  if (!beachNear(px, py, 120)) return null;
  b.castles.forEach((c, i) => pick(edgeDist({ x: c.x, y: c.y, w: 70, h: 70 }, px, py), { kind: 'var', i, act: () => buildCastle(i) }));
  b.loungers.forEach((l, i) => pick(edgeDist(l, px, py) - 4, { kind: 'agy', i, act: () => lieDown(i) }));
  pick(edgeDist(b.truck, px, py), { kind: 'fagyi', act: openIceMenu });
  pick(edgeDist(b.booth, px, py), { kind: 'berles', act: openRentMenu });
  pick(edgeDist(b.cabin, px, py), { kind: 'fulke', act: openCabin });
  return best;
}
// ---- homokvár (ADR-0037): 4 telek a parton, mindegyiken 8 lépésben nagy vár; helyi, mentett ----
const CASTLE_KEY = 'cica.castle', CASTLE_MAX = 8, CASTLE_STEPS = ['DOMB', 'FAL', 'TORNYOK', 'MAGAS TORNYOK', 'VÁRTORONY', 'KAPU', 'ZÁSZLÓK', 'ÁROK – KÉSZ A VÁR!'];
const cleanCastles = v => Array.from({ length: 4 }, (_, i) => (Array.isArray(v) && Number.isInteger(v[i]) && v[i] >= 0 && v[i] <= CASTLE_MAX ? v[i] : 0));
let castles = cleanCastles(null), castleAsk = { i: -1, t: -9 };
try { if (typeof localStorage !== 'undefined') castles = cleanCastles(JSON.parse(localStorage.getItem(CASTLE_KEY) || 'null')); } catch (e) { /* nincs mentés */ }
function saveCastles() { try { if (typeof localStorage !== 'undefined') localStorage.setItem(CASTLE_KEY, JSON.stringify(castles)); acctMarkDirty(); } catch (e) { /* nem baj */ } }
function buildCastle(i) {
  if (!(i >= 0 && i < castles.length)) return;
  if (castles[i] >= CASTLE_MAX) {                          // kész: nem rombolunk véletlenül – másodszor (4 mp-en belül) kezdünk újat
    if (castleAsk.i === i && time - castleAsk.t < 4) { castles[i] = 0; castleAsk.i = -1; saveCastles(); showMsg('ÚJ HOMOKVÁR – KEZDD ELÖLRŐL!'); }
    else { castleAsk = { i, t: time }; showMsg('KÉSZ A VÁR! 🏰  ÚJAT? MÉG EGYSZER E', 3.5); }
    return;
  }
  castles[i]++; startAct('build'); saveCastles(); showMsg(`🏖 ${CASTLE_STEPS[castles[i] - 1]}  (${castles[i]}/${CASTLE_MAX})`, 2.5);
}
// ---- sziget: ugrálóvár, partraszállás ----
function startBounce() { const b = beach(); if (!b) return; player.bounce = time; player.x = b.bounce.x; player.y = b.bounce.y + 8; player.a = Math.PI / 2; navClear(); showMsg('BOING! BOING!  (mozdulj a leszálláshoz)'); }
function endBounce() { if (player.bounce == null) return; const b = beach(); player.bounce = null; if (b) { player.x = b.bounce.x; player.y = b.bounce.y + b.bounce.h / 2 + 26; } }
const bounceLift = () => (player.bounce == null ? 0 : 16 + Math.abs(Math.sin((time - player.bounce) * 6)) * 44);
function landOnIsle(v) {                                   // a vízibiciklivel a szigetre: a bicikli a vízben kikötve marad, a játékos a partra száll
  const b = beach(), I = isleNear(v.x, v.y, 130); if (!I || !rental) return false;
  const d = Math.hypot(v.x - I.x, v.y - I.y);
  const k = (I.r - 40) / Math.max(1, d);
  const e = Math.min(1, (I.r + 60) / Math.max(1, d));                            // a bicikli a partig úszik, hogy a szigetről mindig elérhető legyen
  v.speed = 0; rental.parked = { x: I.x + (v.x - I.x) * e, y: I.y + (v.y - I.y) * e, a: v.a, color: v.color };
  player.isle = b.isles.indexOf(I) + 1; player.riding = null; player.x = I.x + (v.x - I.x) * k; player.y = I.y + (v.y - I.y) * k; navClear();
  showMsg(I === b.seal ? 'A FÓKÁK SZIGETE! 🦭  HALAT ADNI: E' : 'A SZIGETEN VAGY! 🏝  ugrálóvár: E', 3.5); return true;
}
// ---- fókák (ADR-0053): E → halat dob a fókának; elkapja, tapsol, szívecske. Csak futásidejű állapot, ingyen, nincs büntetés ----
const SEAL_FLY = 0.6, SEAL_JOY = 3, sealFed = {};          // sealFed[i] = { t, x, y } – mikor és honnan repül a hal
const SEAL_SAY = ['ARF! ARF!', 'NYAMM!', 'TAPS! TAPS!'];
function feedSeal(i) {
  const b = beach(), q = b && b.seals[i]; if (!q) return;
  sealFed[i] = { t: time, x: player.x, y: player.y }; player.a = Math.atan2(q.y - player.y, q.x - player.x); startAct('feed'); showMsg('🐟 ' + SEAL_SAY[i % 3] + ' 🦭', 2);
}
const sealMood = i => { const f = sealFed[i], u = f ? time - f.t : -1; return { fly: f && u >= 0 && u < SEAL_FLY ? { ...f, u: u / SEAL_FLY } : null, joy: u >= SEAL_FLY && u < SEAL_JOY }; };
// a sziget körül úszó fókák (tiszta függvény az időből): csak a fejük és a hátuk látszik
const sealSwim = (S, t) => [0, 1, 2].map(k => { const a = t * (0.16 + k * 0.03) + k * 2.1, r = S.r + 70 + k * 26; return { x: S.x + Math.cos(a) * r, y: S.y + Math.sin(a) * r, flip: Math.sin(a) + Math.cos(a) > 0, dive: Math.sin(t * 0.9 + k * 2) < -0.55, i: 10 + k }; });
function boardParked() {
  if (!rental || !rental.parked) return;
  const p = rental.parked; player.riding = { x: p.x, y: p.y, angle: p.a, a: p.a, speed: 0, kind: 'csonak', ped: true, color: p.color, id: 'rent' };
  player.x = p.x; player.y = p.y; player.a = p.a; player.isle = 0; rental.parked = null; navClear();
}
// ---- napozás ----
function lieDown(i) {
  const b = beach(), l = b && b.loungers[i]; if (!l) return;
  player.lounge = i; player.x = l.x; player.y = l.y; player.a = Math.PI; navClear(); showMsg('NAPOZOL – ☀  (mozdulj a felkeléshez)');
}
function getUp() { if (player.lounge == null) return; const b = beach(), l = b && b.loungers[player.lounge]; if (l) { player.x = l.x + 30; player.y = l.y + 44; } player.lounge = null; }
// ---- általános lista-panel (kép + név + ár soronként) – a fagylaltos kocsi és a bérlés használja ----
function openList(kind, title, rows) { player.list = { kind, title, rows, sel: rows.length - 1 }; navClear(); }   // a BEZÁR soron indul: a szokásos második E zár
function closeList() { player.list = null; }
function openIceMenu() { openList('fagyi', 'FAGYI', [...BEACH_ICE.map(r => ({ id: r.id, label: r.label, price: r.price })), { id: '', label: 'BEZÁR' }]); }
function openRentMenu() { openList('berles', 'VÍZIBICIKLI', [{ id: 'bicikli', label: '5 PERC', price: RENT_PRICE }, { id: '', label: 'BEZÁR' }]); }
const EAT_PAGE = 7;
function eatRows(page = 0) {                           // a szatyor és a termékzsák ételei, laponként 7; ha több van, a „TOVÁBB” sor lapoz (körbe)
  const o = carried(), ks = Object.keys(FOODS).filter(k => o[k] > 0), n = Math.max(1, Math.ceil(ks.length / EAT_PAGE)), p = page % n;
  return [...ks.slice(p * EAT_PAGE, (p + 1) * EAT_PAGE).map(k => ({ id: k, label: FOODS[k].label.toUpperCase() + (o[k] > 1 ? ' ×' + o[k] : '') })), ...(n > 1 ? [{ id: '>', label: 'TOVÁBB', page: p + 1 }] : []), { id: '', label: 'BEZÁR' }];
}
function eatFromBag(id) {                              // a konyhaasztalnál: a szatyorból a kézbe, leül és megeszi; ha nincs hely, minden marad
  const r = player.inHouse; if (!r || player.holding || !(carried()[id] > 0)) return false;
  const L = homeLayout(r.rw, r.rh); if (!trySit(r, [L.kitchenTable]) || player.sitting == null) return false;
  takeCarried(id); player.holding = id; player.sitting = 'konyha'; player.eating = { t: 0 }; saveEconomy(); showMsg('JÓ ÉTVÁGYAT!'); return true;
}
function listConfirm() {
  const L = player.list; if (!L) return; const row = L.rows[L.sel];
  if (!row || !row.id) { closeList(); return; }
  if (L.kind === 'bank') { bankConfirm(row); return; }   // a saját pénze a bankban (ADR-0072)
  if (L.kind === 'tura') { turaConfirm(row); return; }   // a saját felszerelése a túraboltban (ADR-0076)
  if (L.kind === 'kosar') {                          // egy darab vissza a polcra; a panel nyitva marad, amíg van benne valami
    basketRemove(row.id); const sel = L.sel; showMsg(`VISSZATETTED: ${wareOf(row.id).label}`, 1.2);
    if (!countSum(player.basket)) closeList(); else { L.rows = basketRows(); L.sel = Math.min(sel, L.rows.length - 2); }
    return;
  }
  if (L.kind === 'eves' && row.id === '>') { L.rows = eatRows(row.page); L.sel = 0; return; }
  if (L.kind === 'eves') { closeList(); eatFromBag(row.id); return; }
  if (L.kind === 'nyitas') { const q = openBiz(row.id); if (q.ok) { closeList(); enterBiz(row.id, true); } else showMsg(q.msg); return; }   // saját bolt nyitása (ADR-0061): rögtön jön az első vevő
  const r = L.kind === 'fagyi' ? buyIce(row.id) : rentPedal();
  showMsg(r.msg); if (r.ok) closeList();
}
function buyIce(id) {                                      // a fagyi a kézbe kerül, és pár mp alatt elfogy (nincs szemét, nincs mentés)
  const row = BEACH_ICE.find(r => r.id === id); if (!row) return { ok: false, msg: '' };
  if (player.holding) return { ok: false, msg: 'ELŐBB TEDD LE, AMI A KEZEDBEN VAN' };
  if (!(player.money >= row.price)) return { ok: false, msg: 'KEVÉS A PÉNZ' };
  startAct('pay'); player.money -= row.price; player.holding = id; iceT0 = time; saveEconomy();
  return { ok: true, msg: `${row.label} FAGYI – FINOM!` };
}
function iceTick() { if (isIce(player.holding) && time - iceT0 >= ICE_EAT) { player.holding = ''; showMsg('MEGETTED, FINOM VOLT!'); } }
function drawCone(cx, cy, k, scoops) {                     // fagyi-tölcsér (k = nagyítás), a gombócok alulról felfelé
  ctx.save(); ctx.translate(cx, cy); ctx.scale(k, k);
  ctx.fillStyle = '#d9a35c'; ctx.beginPath(); ctx.moveTo(-5, -1); ctx.lineTo(5, -1); ctx.lineTo(0, 12); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#b07a3a'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(-3, 2); ctx.lineTo(2, 7); ctx.moveTo(3, 2); ctx.lineTo(-2, 7); ctx.stroke();
  scoops.forEach((c, i) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(0, -4 - i * 7, 5.5, 0, Math.PI * 2); ctx.fill(); });
  ctx.fillStyle = '#d6342b'; ctx.beginPath(); ctx.arc(0, -4 - scoops.length * 7 + 1, 1.6, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}
// ---- vízibicikli-bérlés ----
function rentPedal() {
  const b = beach(); if (!b) return { ok: false, msg: '' };
  if (rental) return { ok: false, msg: 'MÁR BÉRELSZ' };
  if (!(player.money >= RENT_PRICE)) return { ok: false, msg: 'KEVÉS A PÉNZ' };
  startAct('pay'); player.money -= RENT_PRICE; saveEconomy();
  rental = { until: time + RENT_TIME };
  const v = { x: b.spawn.x, y: b.spawn.y, angle: b.spawn.a, a: b.spawn.a, speed: 0, kind: 'csonak', ped: true, color: '#ff8fb8', id: 'rent' };
  player.x = v.x; player.y = v.y; player.a = v.a; player.riding = v; navClear();
  return { ok: true, msg: 'JÓ SZÓRAKOZÁST! 5 PERC – A SZIGETRE IS ELHAJÓZHATSZ' };
}
function endRental(msg) {                                   // vége: a bicikli visszamegy a mólóhoz, a játékos a partra kerül (nincs büntetés)
  const b = beach(); rental = null;
  if (player.isle) { endBounce(); player.isle = 0; if (b) { player.x = b.landing.x; player.y = b.landing.y; } navClear(); }   // a szigetről a partra vissza
  if (player.riding && player.riding.ped) { player.riding = null; if (b) { player.x = b.landing.x; player.y = b.landing.y; } navClear(); }
  if (msg) showMsg(msg, 3.5);
}
function rentalTick() {
  if (!rental) return;
  if (!(player.riding && player.riding.ped) && !(rental.parked && player.isle)) { rental = null; player.isle = 0; return; }   // másképp kiszállt (pl. újratöltés): a bérlés megszűnik
  if (time >= rental.until) endRental('AZ IDŐ LEJÁRT – A BICIKLI VISSZAMENT');
}
const rentalLeft = () => (rental ? Math.max(0, Math.ceil(rental.until - time)) : 0);
function clampToBay(x, y) { const b = beach(), m = BOAT_WATER; if (!b) return null; return { x: Math.max(b.bay.x0 + m, Math.min(b.bay.x1 - m, x)), y: Math.max(b.bay.y0 + m, Math.min(b.bay.y1 - m, y)) }; }
function movePedal(v, dx, dy, dt) {                        // a bója-keretben marad: a szélén tengelyenként csúszik, szemből megáll
  const n = Math.max(1, Math.min(400, Math.ceil(Math.hypot(dx, dy) / BOAT_STEP))), sx = dx / n, sy = dy / n, m = BOAT_WATER;
  let hit = false, stuck = false;
  for (let i = 0; i < n; i++) {
    if (World.inBay(v.x + sx, v.y + sy, m)) { v.x += sx; v.y += sy; continue; }
    hit = true;
    if (sx && World.inBay(v.x + sx, v.y, m)) { v.x += sx; continue; }
    if (sy && World.inBay(v.x, v.y + sy, m)) { v.y += sy; continue; }
    stuck = true; break;
  }
  if (stuck) v.speed *= 0.5; else if (hit) v.speed *= Math.max(0, 1 - 1.2 * (dt > 0 ? dt : 0));
}
// ---- rajz ----
const SAND_BEACH = '#f0dca4', SAND_WET = '#d9c58a';
function drawIsleGround() {
  const b = beach(); if (!b) return;
  for (const I of b.isles) if (Math.hypot(player.x - I.x, player.y - I.y) < viewRadius() + I.r) drawIsleDisc(I, I === b.seal);
}
function drawIsleDisc(I, rocky) {
  const sn = snowCover(cycleClock()), pts = [], ring = (r, col) => { const q = []; for (let k = 0; k < 28; k++) { const a = k * Math.PI / 14; q.push(worldToScreen(I.x + Math.cos(a) * r, I.y + Math.sin(a) * r)); } ctx.fillStyle = col; ctx.beginPath(); q.forEach((c, k) => k ? ctx.lineTo(c[0], c[1]) : ctx.moveTo(c[0], c[1])); ctx.closePath(); ctx.fill(); };
  ring(I.r + 22, 'rgba(255,255,255,0.35)'); ring(I.r + 8, '#bfe6f0'); ring(I.r, mixHex(SAND_BEACH, SNOW_SAND, 0.8 * sn)); ring(I.r - 55, mixHex(rocky ? '#b9bcc2' : '#9fd58a', SNOW_SAND, 0.8 * sn));   // a fókáké sima szikla
}
function drawBeachGround() {
  drawIsleGround();
  const b = beachNear(player.x, player.y, viewRadius()); if (!b) return;
  const sn = snowCover(cycleClock()), sand = mixHex(SAND_BEACH, SNOW_SAND, 0.8 * sn), wet = mixHex(SAND_WET, SNOW_SAND, 0.8 * sn), S = b.sand;
  fillIsoPoly(rectPoly((S.x0 + S.x1) / 2, (S.y0 + S.y1) / 2, S.x1 - S.x0, S.y1 - S.y0), sand);
  fillIsoPoly(rectPoly(S.x0 + 24, b.sc, 56, S.y1 - S.y0), wet);                                       // nedves homok a vízvonalnál
  for (let i = 0; i < 80; i++) {                                                                      // kagylók és tengeri csillagok (a seedből, fix helyen)
    const x = S.x0 + 70 + World.rand01(i, 1, 501) * (S.x1 - S.x0 - 90), y = S.y0 + 10 + World.rand01(i, 2, 502) * (S.y1 - S.y0 - 20), [sx, sy] = worldToScreen(x, y);
    if (sx < -20 || sx > W + 20 || sy < -20 || sy > H + 20) continue;
    ctx.fillStyle = i % 3 === 0 ? '#e8a09a' : '#fff4e0'; ctx.beginPath(); ctx.ellipse(sx, sy, 3.2, 1.8, 0.4, 0, Math.PI * 2); ctx.fill();
  }
  const P = b.pier, Z = 5;                                                                            // a móló: deszkák a víz fölött
  fillIsoPoly(rectPoly((P.x0 + P.x1) / 2, P.y, P.x1 - P.x0, P.w), '#9a6a3c');
  for (let x = P.x0 + 8; x < P.x1; x += 18) fillIsoPoly(rectPoly(x, P.y, 2, P.w), '#7a4f2a');
  for (const k of [-1, 1]) for (let x = P.x0 + 6; x < P.x1; x += 40) { const [px, py] = worldToScreen(x, P.y + k * P.w / 2); ctx.fillStyle = '#6b4a2c'; ctx.fillRect(px - 1.5, py - 9, 3, 9); }
  const t = worldClock();
  for (const q of b.buoys) {                                                                          // bóják: piros-fehér, ringanak
    const [sx, sy] = worldToScreen(q.x, q.y); if (sx < -20 || sx > W + 20 || sy < -20 || sy > H + 20) continue;
    const bob = Math.sin(t * 2 + q.x * 0.05 + q.y * 0.03) * 1.6;
    ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.beginPath(); ctx.ellipse(sx, sy + 3, 9, 4, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#e0453a'; ctx.beginPath(); ctx.arc(sx, sy - 3 + bob, 6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.fillRect(sx - 6, sy - 4 + bob, 12, 2.5);
  }
}
function pushBeachItems(list, R) {
  pushIsleItems(list);
  const b = beachNear(player.x, player.y, R); if (!b) return;
  for (const p of b.palms) list.push({ type: 'strand', kind: 'palm', i: p.i, wx: p.x, wy: p.y, key: depthKey(p.x, p.y) });
  b.loungers.forEach((l, i) => list.push({ type: 'strand', kind: 'agy', l, occ: player.lounge === i, wx: l.x, wy: l.y, key: depthKey(l.x, l.y) }));
  for (const k of ['truck', 'booth', 'cabin']) { const o = b[k]; list.push({ type: 'strand', kind: k, o, wx: o.x, wy: o.y, key: depthKey(o.x, o.y) }); }
  b.castles.forEach((c, i) => list.push({ type: 'strand', kind: 'var', o: c, n: castles[i], wx: c.x, wy: c.y, key: depthKey(c.x, c.y) }));
}
function pushIsleItems(list) {                              // a sziget: ugrálóvár, pálmák, a kikötött vízibicikli
  const b = beach(); if (!b) return; const I = b.isle, S = b.seal, o = b.bounce, near = q => Math.hypot(player.x - q.x, player.y - q.y) < viewRadius() + q.r + 150;
  if (near(S)) {
    for (const q of b.seals) list.push({ type: 'strand', kind: 'foka', o: q, i: q.i, wx: q.x, wy: q.y, key: depthKey(q.x, q.y) });
    for (const q of sealSwim(S, worldClock())) if (!q.dive) list.push({ type: 'strand', kind: 'foka', o: q, i: q.i, swim: true, wx: q.x, wy: q.y, key: depthKey(q.x, q.y) });
  }
  if (near(I)) list.push({ type: 'strand', kind: 'ugral', o, wx: o.x, wy: o.y, key: depthKey(o.x, o.y) });
  if (near(I)) [[-100, 30], [95, 55], [-40, 100], [60, -90], [-110, -50]].forEach(([dx, dy], i) => list.push({ type: 'strand', kind: 'palm', i, wx: I.x + dx, wy: I.y + dy, key: depthKey(I.x + dx, I.y + dy) }));
  if (rental && rental.parked) { const p = rental.parked; list.push({ type: 'boat', ped: true, wx: p.x, wy: p.y, a: p.a, color: p.color, name: '', key: depthKey(p.x, p.y) }); }
}
function boxPts(o, z0, z1) {                                // egy téglalap-test négy sarka a talajon (z0) és a tetőn (z1)
  const x0 = o.x - o.w / 2, x1 = o.x + o.w / 2, y0 = o.y - o.h / 2, y1 = o.y + o.h / 2;
  return [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(([x, y]) => ({ g: worldToScreen(x, y, z0), t: worldToScreen(x, y, z1) }));
}
function drawBoxSolid(o, z, wall, roof, shadeK = 0.18) {    // egyszerű izo-doboz: a két kamera felőli fal + tető
  const q = boxPts(o, 0, z), P = (a, c) => [a[0], a[1], c[0], c[1]];
  const side = (i, j, col) => { ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(...q[i].g); ctx.lineTo(...q[j].g); ctx.lineTo(...q[j].t); ctx.lineTo(...q[i].t); ctx.closePath(); ctx.fill(); };
  side(1, 2, shade(wall, shadeK)); side(2, 3, wall);
  ctx.fillStyle = roof; ctx.beginPath(); q.forEach((c, i) => i ? ctx.lineTo(...c.t) : ctx.moveTo(...c.t)); ctx.closePath(); ctx.fill();
  return q;
}
function drawLounger(e) {
  const l = e.l, [sx, sy] = worldToScreen(l.x, l.y), col = l.color;
  ctx.fillStyle = 'rgba(0,0,0,0.16)'; ctx.beginPath(); ctx.ellipse(sx, sy + 3, 30, 13, 0, 0, Math.PI * 2); ctx.fill();
  const bed = { x: l.x, y: l.y, w: 64, h: 30 };
  const q = drawBoxSolid(bed, 7, '#f6f1e3', col, 0.12);
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath();                                       // csíkok a fekvőlapon
  for (const f of [-0.5, 0, 0.5]) { const a = worldToScreen(l.x + f * 26, l.y - 13, 7), c = worldToScreen(l.x + f * 26, l.y + 13, 7); ctx.moveTo(a[0], a[1]); ctx.lineTo(c[0], c[1]); }
  ctx.stroke();
  const [px, py] = worldToScreen(l.x + 34, l.y - 14, 0);                                              // napernyő: pózna + csíkos ernyő a fej felett
  ctx.strokeStyle = '#7a5230'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px, py - 54); ctx.stroke();
  const top = py - 54;
  for (let k = 0; k < 6; k++) { const a0 = Math.PI + k * Math.PI / 6, a1 = a0 + Math.PI / 6; ctx.fillStyle = k % 2 ? '#fff' : col; ctx.beginPath(); ctx.moveTo(px, top); ctx.arc(px, top, 30, a0, a1); ctx.closePath(); ctx.fill(); }
  if (e.occ) {                                                                                        // a napozó: fekszik a napágyon
    const [hx, hy] = worldToScreen(l.x + 20, l.y, 11);
    ctx.fillStyle = player.color; ctx.fillRect(hx - 30, hy - 4, 30, 9); ctx.fillStyle = '#f9d5b5'; ctx.beginPath(); ctx.arc(hx + 3, hy, 6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#2a1c14'; ctx.fillRect(hx + 1, hy - 2, 2, 2);
    ctx.font = '16px sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#fff'; ctx.fillText('☀', hx + 8, hy - 26 - Math.abs(Math.sin(time * 2)) * 4);
    nameTag(hx - 10, hy + 28, player.name);
  }
}
function drawIceTruck(e) {
  const o = e.o, q = drawBoxSolid(o, 40, '#9fd8f0', '#e8f6ff', 0.15);
  const [wx, wy] = worldToScreen(o.x - o.w / 2, o.y, 22);                                           // kiszolgáló-ablak a tenger felé néző oldalon
  ctx.fillStyle = '#ffe9c8'; ctx.fillRect(wx - 16, wy - 14, 32, 24);
  ctx.strokeStyle = '#f2a3c0'; ctx.lineWidth = 3; for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(wx - 16 + i * 8, wy - 14); ctx.lineTo(wx - 12 + i * 8, wy - 24); ctx.stroke(); }
  drawCone(wx, wy - 40, 1.8, ['#ff9fc0', '#fff3c4']);                                                // nagy fagyi a tetőn
  const [cx, cy] = worldToScreen(o.x, o.y + o.h / 2, 10);
  ctx.fillStyle = '#fff'; ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('FAGYI', cx, cy + 12);
  ctx.fillStyle = '#222'; for (const k of [-1, 1]) { const [tx, ty] = worldToScreen(o.x + k * 22, o.y + o.h / 2, 2); ctx.beginPath(); ctx.arc(tx, ty, 6, 0, Math.PI * 2); ctx.fill(); }
}
function drawBooth(e) {
  const o = e.o; drawBoxSolid(o, 30, '#ffd37a', '#e0453a', 0.15);
  const [sx, sy] = worldToScreen(o.x, o.y, 36);
  ctx.fillStyle = '#e0453a'; ctx.beginPath(); ctx.moveTo(sx - 30, sy + 4); ctx.lineTo(sx, sy - 14); ctx.lineTo(sx + 30, sy + 4); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.fillRect(sx - 6, sy - 4, 12, 7);
  drawPedalBoat(sx, sy - 22, 0.4, '#ff8fb8', '', { icon: true });                                 // a bódé jele: kicsi vízibicikli a tetőn
  const [tx, ty] = worldToScreen(o.x, o.y + o.h / 2, 12); ctx.fillStyle = '#fff'; ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('BÉRLÉS', tx, ty + 12);
}
function drawCabin(e) {
  const o = e.o; drawBoxSolid(o, 46, '#f4a6c4', '#fff', 0.14);
  const q = boxPts(o, 0, 46); ctx.fillStyle = '#fff';
  for (const f of [0.3, 0.7]) { const a = [q[2].g[0] + (q[3].g[0] - q[2].g[0]) * f, q[2].g[1] + (q[3].g[1] - q[2].g[1]) * f]; ctx.fillRect(a[0] - 2, a[1] - 44, 4, 44); }   // csíkok a falon
  const [dx, dy] = worldToScreen(o.x - o.w / 2, o.y, 0);                                              // függöny az ajtó helyén (a tenger felől)
  ctx.fillStyle = '#7fc4e8'; ctx.fillRect(dx - 11, dy - 36, 22, 36); ctx.fillStyle = '#5aa0c8'; for (let i = 0; i < 4; i++) ctx.fillRect(dx - 10 + i * 6, dy - 36, 2, 36);
  const [tx, ty] = worldToScreen(o.x, o.y + o.h / 2, 24); ctx.fillStyle = '#fff'; ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('ÁTÖLTÖZŐ', tx, ty + 12);
}
// homokvár: a lépések (0..8) szerint nő – domb, fal, tornyok, magas tornyok, vártorony, kapu, zászlók, árok
function drawSandCastle(e) {
  const o = e.o, n = e.n || 0, W0 = '#e8cf8c', R0 = '#f2dfa6';
  if (n >= 8) fillIsoPoly(rectPoly(o.x, o.y, 98, 98), '#5fb4dc');                                      // árok
  fillIsoPoly(rectPoly(o.x, o.y, n >= 8 ? 78 : 90, n >= 8 ? 78 : 90), '#dcc387');                      // taposott homok
  if (n === 0) {                                                                                       // üres telek: vödör + lapát
    const [bx, by] = worldToScreen(o.x, o.y);
    ctx.fillStyle = '#e0453a'; ctx.beginPath(); ctx.moveTo(bx - 9, by - 14); ctx.lineTo(bx + 9, by - 14); ctx.lineTo(bx + 6, by); ctx.lineTo(bx - 6, by); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#4fa8e0'; ctx.fillRect(bx + 14, by - 18, 3, 18); ctx.fillRect(bx + 11, by - 22, 9, 5);
    ctx.fillStyle = '#fff'; ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('HOMOKVÁR', bx, by + 16);
    return;
  }
  const box = (cx, cy, w, h, z, wall, roof) => drawBoxSolid({ x: cx, y: cy, w, h }, z, wall, roof);
  if (n === 1) box(o.x, o.y, 64, 64, 14, W0, R0);
  if (n >= 2) box(o.x, o.y, 78, 78, 20, W0, R0);
  const th = n >= 4 ? 50 : 36, tw = 22, c = 33;
  if (n >= 3) for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    box(o.x + dx * c, o.y + dy * c, tw, tw, th, W0, R0);
    if (n >= 4) { const [tx, ty] = worldToScreen(o.x + dx * c, o.y + dy * c, th); ctx.fillStyle = '#c4a35a'; ctx.beginPath(); ctx.moveTo(tx - 12, ty); ctx.lineTo(tx + 12, ty); ctx.lineTo(tx, ty - 14); ctx.closePath(); ctx.fill(); }
  }
  if (n >= 5) box(o.x, o.y, 34, 34, 64, '#efd699', '#f8e8b8');
  if (n >= 6) { const [gx, gy] = worldToScreen(o.x - 39, o.y, 0); ctx.fillStyle = '#7a5a2a'; ctx.fillRect(gx - 8, gy - 20, 16, 20); ctx.beginPath(); ctx.arc(gx, gy - 20, 8, Math.PI, 0); ctx.fill(); }
  if (n >= 7) for (const [dx, dy, z] of [[-1, 1, th + 14], [1, 1, th + 14], [0, 0, 82]]) {
    const [fx, fy] = worldToScreen(o.x + dx * c, o.y + dy * c, z), w = Math.sin(time * 4 + dx) * 2;
    ctx.strokeStyle = '#6b4a2c'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(fx, fy); ctx.lineTo(fx, fy - 16); ctx.stroke();
    ctx.fillStyle = dx ? '#e0453a' : '#4fa8e0'; ctx.beginPath(); ctx.moveTo(fx, fy - 16); ctx.lineTo(fx + 12 + w, fy - 12); ctx.lineTo(fx, fy - 8); ctx.closePath(); ctx.fill();
  }
  if (n >= 8) { const [sx, sy] = worldToScreen(o.x, o.y + 54); ctx.font = '14px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('⭐', sx, sy); }
}
// vízi ugrálóvár: felfújható, pasztell tornyokkal, a közepén a ugráló felület
function drawBounceCastle(e) {
  const o = e.o, t = time;
  fillIsoPoly(rectPoly(o.x, o.y, o.w + 14, o.h + 14), '#5fb4dc');                                      // a ugrálóvár alatti víz-/gumi-párna
  drawBoxSolid({ x: o.x, y: o.y, w: o.w, h: o.h }, 14, '#ff9fc0', '#ffd0e0', 0.12);
  for (const [dx, dy, col] of [[-1, -1, '#f7d046'], [1, -1, '#4fb8d8'], [-1, 1, '#8fd18f'], [1, 1, '#c79bf2']]) {
    const [tx, ty] = worldToScreen(o.x + dx * (o.w / 2 - 8), o.y + dy * (o.h / 2 - 8), 14);
    ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(tx, ty - 18, 13, 26, 0, 0, Math.PI * 2); ctx.fill();                     // felfújt torony
    ctx.fillStyle = 'rgba(255,255,255,0.4)'; ctx.beginPath(); ctx.ellipse(tx - 4, ty - 26, 3, 10, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#e0453a'; ctx.beginPath(); ctx.moveTo(tx - 6, ty - 42); ctx.lineTo(tx + 6, ty - 42); ctx.lineTo(tx, ty - 56 + Math.sin(t * 3 + dx) * 1.5); ctx.closePath(); ctx.fill();
  }
  const [cx, cy] = worldToScreen(o.x, o.y + o.h / 2, 8); ctx.fillStyle = '#fff'; ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('UGRÁLÓVÁR', cx, cy + 14);
}
function drawPalm(sx, sy, i) {
  const sw = Math.sin(time * 1.6 + i) * 3;
  ctx.fillStyle = 'rgba(0,0,0,0.15)'; ctx.beginPath(); ctx.ellipse(sx, sy + 2, 16, 6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#8a5a2c'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.quadraticCurveTo(sx + 6, sy - 28, sx + sw, sy - 56); ctx.stroke();
  ctx.fillStyle = '#3fa05a'; for (const a of [-2.6, -1.9, -1.2, -0.5, 0.2]) { ctx.beginPath(); ctx.ellipse(sx + sw + Math.cos(a) * 14, sy - 58 + Math.sin(a) * 8 + 4, 15, 4.5, a * 0.6, 0, Math.PI * 2); ctx.fill(); }
  ctx.fillStyle = '#6b4a22'; ctx.beginPath(); ctx.arc(sx + sw - 3, sy - 52, 3, 0, Math.PI * 2); ctx.arc(sx + sw + 4, sy - 51, 3, 0, Math.PI * 2); ctx.fill();
}
// fóka: áramvonalas szürke test, világos has, bajusz; az 1. labdát egyensúlyoz, etetés után tapsol és szívecskét ad; `swim`: csak a feje és a háta
function drawSeal(sx, sy, e) {
  const t = time, i = e.i || 0, m = e.swim ? { fly: null, joy: false } : sealMood(i), col = ['#6f7885', '#8a929e', '#5b6470', '#9aa3ae', '#7d6f66'][i % 5], bob = Math.sin(t * 2 + i) * 1.5;
  ctx.save(); ctx.translate(sx, sy); if (e.o && e.o.flip) ctx.scale(-1, 1);
  if (e.swim) {
    ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(0, 1, 26, 8, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(-8, bob, 13, 5, 0, Math.PI, 0); ctx.fill(); ctx.translate(-6, 14 + bob);
  } else {
    ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.beginPath(); ctx.ellipse(-4, 3, 34, 9, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = shade(col, 0.15); ctx.beginPath(); ctx.moveTo(-28, -4); ctx.quadraticCurveTo(-42, -16 + bob, -46, -8 + bob); ctx.quadraticCurveTo(-40, -2, -46, 3); ctx.quadraticCurveTo(-34, 4, -26, 0); ctx.closePath(); ctx.fill();   // farokuszony
    ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(-32, 0); ctx.quadraticCurveTo(-14, -20, 6, -24); ctx.lineTo(22, -26); ctx.quadraticCurveTo(26, -4, 14, 2); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#d9dde2'; ctx.beginPath(); ctx.ellipse(15, -9, 6, 11, 0.15, 0, Math.PI * 2); ctx.fill();
    const clap = m.joy ? Math.abs(Math.sin(t * 12)) : 0; ctx.fillStyle = shade(col, 0.2);
    for (const k of [0, 1]) { ctx.save(); ctx.translate(12 + k * 6, -9); ctx.rotate(m.joy ? -0.5 + (k ? 0.5 : -0.5) * clap : 0.9 + k * 0.3); ctx.beginPath(); ctx.ellipse(8, 0, 10, 4, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore(); }
  }
  const hy = -32 + (e.swim ? 0 : bob * 0.6) - (m.joy ? 3 : 0);                                       // fej
  ctx.fillStyle = col; ctx.beginPath(); ctx.arc(15, hy, 11, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#d9dde2'; ctx.beginPath(); ctx.ellipse(22, hy + 3, 7, 5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#1d1d22'; ctx.beginPath(); ctx.arc(17, hy - 3, 2.2, 0, Math.PI * 2); ctx.arc(28, hy + 1, 2, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(17.7, hy - 3.7, 0.8, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#3a3f47'; ctx.lineWidth = 0.8; ctx.beginPath(); for (const k of [-1, 0, 1]) { ctx.moveTo(23, hy + 4); ctx.lineTo(32, hy + 5 + k * 3); } ctx.stroke();
  if (i === 1 && !e.swim && !m.joy && !m.fly) { const by = hy - 21 - Math.abs(Math.sin(t * 2.4)) * 7; ['#e0453a', '#fff', '#4fa8e0', '#f7d046'].forEach((c, k) => { ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(18, by); ctx.arc(18, by, 9, k * Math.PI / 2 + t, (k + 1) * Math.PI / 2 + t); ctx.closePath(); ctx.fill(); }); }   // strandlabda
  ctx.restore();
  if (m.joy) { ctx.font = '15px sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#e0457a'; ctx.fillText('❤', sx + Math.sin(t * 4) * 5, sy - 54 - ((t * 14) % 14)); }
  if (m.fly) { const u = m.fly.u, [ax, ay] = worldToScreen(m.fly.x, m.fly.y, 30), tx = sx + (e.o.flip ? -28 : 28), ty = sy - 32; drawFish(ax + (tx - ax) * u, ay + (ty - ay) * u - Math.sin(u * Math.PI) * 34, u * 6); }
}
function drawFish(x, y, a) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.fillStyle = '#5aa9d6'; ctx.beginPath(); ctx.ellipse(0, 0, 9, 4.5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.moveTo(-7, 0); ctx.lineTo(-14, -5); ctx.lineTo(-14, 5); ctx.closePath(); ctx.fill(); ctx.fillStyle = '#14202a'; ctx.beginPath(); ctx.arc(5, -1, 1.2, 0, Math.PI * 2); ctx.fill(); ctx.restore();
}
function drawStrand(sx, sy, e) { if (e.kind === 'var') drawSandCastle(e); else if (e.kind === 'foka') drawSeal(sx, sy, e); else if (e.kind === 'ugral') drawBounceCastle(e); else if (e.kind === 'palm') drawPalm(sx, sy, e.i); else if (e.kind === 'agy') drawLounger(e); else if (e.kind === 'truck') drawIceTruck(e); else if (e.kind === 'booth') drawBooth(e); else if (e.kind === 'cabin') drawCabin(e); }
// a vízibicikli: pasztell test, csíkos napellenző, elöl hattyúfej; a pedálkerekek menet közben forognak (flags.icon: kis jelkép, víz nélkül)
function drawPedalBoat(sx, sy, a, color, name, flags) {
  flags = flags || {}; const L = 60, Wd = 34, Z = 10, seed = flags.seed || 0, bob = flags.icon ? 0 : boatBob(seed), body = color || '#ff8fb8';
  const P = (lx, ly, lz) => vehPt(sx, sy, a, lx, ly, lz + bob), W0 = (lx, ly) => vehPt(sx, sy, a, lx, ly, 0);
  if (!flags.icon) {
    ctx.save(); ctx.globalAlpha = 0.35; ctx.strokeStyle = '#e8f6ff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(sx, sy + 2, 40 + bob, 20 + bob * 0.5, 0, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
    if (flags.moving) { ctx.save(); ctx.strokeStyle = '#f4fbff'; ctx.lineWidth = 2; const ph = (time * 3) % 1; for (let k = 0; k < 3; k++) { const u = (k + ph) / 3, back = -L / 2 - 6 - u * 40, sp = Wd / 2 + u * 20; ctx.globalAlpha = 0.5 * (1 - u); const p0 = W0(back, -sp), p1 = W0(back + 12, 0), p2 = W0(back, sp); ctx.beginPath(); ctx.moveTo(p0[0], p0[1]); ctx.lineTo(p1[0], p1[1]); ctx.lineTo(p2[0], p2[1]); ctx.stroke(); } ctx.restore(); }
  }
  const hull = (z, k) => [P(L / 2, 0, z), P(L * 0.32, Wd / 2 * k, z), P(-L * 0.4, Wd / 2 * k, z), P(-L / 2, Wd * 0.3 * k, z), P(-L / 2, -Wd * 0.3 * k, z), P(-L * 0.4, -Wd / 2 * k, z), P(L * 0.32, -Wd / 2 * k, z)];
  const lo = hull(0, 0.8), hi = hull(Z, 1);
  for (let i = 0; i < hi.length; i++) { const j = (i + 1) % hi.length; fillPoly([lo[i], lo[j], hi[j], hi[i]], shade(body, 0.14 + 0.1 * (i % 2))); }
  fillPoly(hi, shade(body, -0.1));
  fillPoly([P(8, -Wd / 2 + 3, Z + 1), P(8, Wd / 2 - 3, Z + 1), P(-12, Wd / 2 - 3, Z + 1), P(-12, -Wd / 2 + 3, Z + 1)], '#fff6e0');   // ülőke
  const spin = flags.moving ? time * 6 : 0;                                                           // pedálkerekek a két oldalon
  for (const side of [-1, 1]) { const c = P(-14, side * (Wd / 2 + 2), Z - 2); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; for (let k = 0; k < 3; k++) { const an = spin + k * 2.094; ctx.beginPath(); ctx.moveTo(c[0], c[1]); ctx.lineTo(c[0] + Math.cos(an) * 6, c[1] + Math.sin(an) * 3); ctx.stroke(); } }
  const neck = [P(L / 2 - 6, 0, Z), P(L / 2 + 6, 0, Z + 12), P(L / 2 + 8, 0, Z + 22)];               // hattyúnyak + fej + csőr
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 6; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(neck[0][0], neck[0][1]); ctx.quadraticCurveTo(neck[1][0], neck[1][1], neck[2][0], neck[2][1]); ctx.stroke();
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(neck[2][0], neck[2][1], 6, 0, Math.PI * 2); ctx.fill();
  const bk = P(L / 2 + 16, 0, Z + 21); ctx.strokeStyle = '#ff9f43'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(neck[2][0], neck[2][1]); ctx.lineTo(bk[0], bk[1]); ctx.stroke(); ctx.lineCap = 'butt';
  ctx.fillStyle = '#222'; ctx.beginPath(); ctx.arc(neck[2][0] + 1, neck[2][1] - 1, 1.2, 0, Math.PI * 2); ctx.fill();
  const c1 = P(6, -Wd / 2 + 2, Z + 20), c2 = P(6, Wd / 2 - 2, Z + 20), c3 = P(-14, Wd / 2 - 2, Z + 20), c4 = P(-14, -Wd / 2 + 2, Z + 20);   // csíkos napellenző
  ctx.strokeStyle = '#7a5230'; ctx.lineWidth = 2; for (const [g, t] of [[P(6, -Wd / 2 + 2, Z), c1], [P(6, Wd / 2 - 2, Z), c2], [P(-14, Wd / 2 - 2, Z), c3], [P(-14, -Wd / 2 + 2, Z), c4]]) { ctx.beginPath(); ctx.moveTo(g[0], g[1]); ctx.lineTo(t[0], t[1]); ctx.stroke(); }
  fillPoly([c1, c2, c3, c4], '#fff'); for (let k = 0; k < 4; k++) { const f0 = k / 4, f1 = (k + 0.5) / 4; fillPoly([[c1[0] + (c4[0] - c1[0]) * f0, c1[1] + (c4[1] - c1[1]) * f0], [c1[0] + (c4[0] - c1[0]) * f1, c1[1] + (c4[1] - c1[1]) * f1], [c2[0] + (c3[0] - c2[0]) * f1, c2[1] + (c3[1] - c2[1]) * f1], [c2[0] + (c3[0] - c2[0]) * f0, c2[1] + (c3[1] - c2[1]) * f0]], body); }
  if (!flags.icon) nameTag(sx, sy, name);
}
// a panelok soronkénti képe: fagyi-tölcsér / vízibicikli
function drawListIcon(kind, id, cx, cy, size) {
  if (id === '>') { ctx.fillStyle = '#ffd84a'; ctx.beginPath(); ctx.moveTo(cx - size / 3, cy - size / 3); ctx.lineTo(cx + size / 3, cy); ctx.lineTo(cx - size / 3, cy + size / 3); ctx.closePath(); ctx.fill(); return; }
  if (kind === 'kosar' || kind === 'eves') drawWare(id, cx, cy, size);
  else if (kind === 'fagyi') { const r = BEACH_ICE.find(q => q.id === id); if (r) drawCone(cx, cy - 2, size / 26, r.scoops); }
  else if (kind === 'bank') drawBankIcon(id, cx, cy, size);
  else if (kind === 'tura') turaIcon(id, cx, cy, size);
  else if (kind === 'nyitas') bizEmoji(bizOf(id).icon, cx, cy, size * 0.8);
  else if (kind === 'berles') drawPedalBoat(cx, cy + 4, 0.5, '#ff8fb8', '', { icon: true });
}
function drawListPanel() {
  const M = menuLayout(W, H), L = player.list; if (!L) return; if (L.kind === 'bank') drawBankList(M);
  ctx.fillStyle = 'rgba(20,16,12,0.88)'; ctx.fillRect(M.x, M.y, M.w, M.h);
  ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; ctx.font = 'bold 15px sans-serif'; ctx.fillStyle = '#e8d9a0';
  ctx.fillText(`${L.title} – ${touchMode ? 'koppints' : '↑↓ és E'}`, M.x + 10, M.y + M.headH / 2);
  for (const q of M.rows) {
    const r = L.rows[q.i], cy = q.y + q.h / 2; if (!r) continue;
    ctx.fillStyle = q.i === L.sel ? '#c7563f' : 'rgba(255,255,255,0.1)'; ctx.fillRect(q.x + 3, q.y + 2, q.w - 6, q.h - 4);
    if (r.id) drawListIcon(L.kind, r.id, q.x + 26, cy, Math.min(34, q.h - 6)); else drawCloseX(q.x + 26, cy, 6);
    ctx.fillStyle = '#fff'; ctx.font = `bold ${Math.min(16, q.h - 12)}px sans-serif`; ctx.textAlign = 'left'; ctx.fillText(r.label, q.x + 52, cy);
    if (r.price) { ctx.textAlign = 'right'; ctx.fillStyle = player.money >= r.price ? '#9fe6a8' : '#f0a0a0'; ctx.fillText(`${r.price} Ft`, q.x + q.w - 10, cy); }
  }
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
}
// az átöltöző fülke: fürdőruha fel / le (ADR-0041)
// Átöltözés (ADR-0041): fürdőruhára váltáskor a ruháid a fülkében maradnak (`stash`), visszaváltáskor visszakapod őket; a mentés a ruhákat „viseltként” + swim jelzővel őrzi.
function changeClothes() {
  if (!swim) { for (const k of Object.keys(stash)) delete stash[k]; Object.assign(stash, wear); for (const k of Object.keys(wear)) delete wear[k]; swim = true; saveEconomy(); return { ok: true, msg: 'FÜRDŐRUHÁBAN VAGY – A RUHÁD ITT VÁR' }; }
  for (const k of Object.keys(wear)) delete wear[k]; Object.assign(wear, stash); for (const k of Object.keys(stash)) delete stash[k]; swim = false; saveEconomy();
  return { ok: true, msg: 'VISSZAKAPTAD A RUHÁDAT' };
}
function openCabin() { if (rental) { showMsg('ELŐBB SZÁLLJ KI A BICIKLIBŐL'); return; } startAct('pay'); showMsg(changeClothes().msg); }
// ===== Járműszalon (ADR-0032): saját autó / ló vásárlása =====
// A vásárolt jármű a szalon előtt áll (movedVehicles, id „own:<n>”: a meglévő jármű-mentés viszi, `cica.vehicles2`). Fix árak, nincs büntetés.
const SALON = Object.freeze([
  { id: 'kabrio', kind: 'auto', model: 'kabrio', label: 'KABRIÓ', price: 2000 }, { id: 'bogar', kind: 'auto', model: 'bogar', label: 'BOGÁR', price: 2000 },
  { id: 'kupe', kind: 'auto', model: 'kupe', label: 'KUPÉ', price: 2200 }, { id: 'busz', kind: 'auto', model: 'busz', label: 'KISBUSZ', price: 2500 },
  { id: 'limuzin', kind: 'auto', model: 'limuzin', label: 'LIMUZIN', price: 3000 }, { id: 'lo', kind: 'lo', model: undefined, label: 'LÓ', price: 1500 },
]);
const OWN_MAX = 8, OWN_PREFIX = 'own:', HORSE_COLORS = Object.freeze(['#8a5a2b', '#c9a27a', '#3a2d22', '#d8d0c0']);
function ownedVehicles() { const out = []; for (const [id, m] of movedVehicles) if (id.startsWith(OWN_PREFIX)) out.push({ id, ...m }); return out; }
function vehicleSpotNear(h, others = vehiclesIn(h.door.x, h.door.y, 700, true), blocked = blockedAt) {   // szabad hely a ház ajtaja előtt: előbb útmentes, aztán bármi; nem fed másik járművet (others: alapból a mozgatott és a gyárilag parkoló járművek is)
  for (const [roadOk, rail] of [[false, 85], [true, 85], [true, 45]]) {   // rail: ennyire kerüli a vasutat és a buszsávot
    for (let ring = 0; ring < 8; ring++) for (let k = 0; k < 16; k++) {
      const ang = Math.PI / 2 + (k % 2 ? 1 : -1) * Math.floor((k + 1) / 2) * (Math.PI / 8), d = 90 + ring * 40;   // előbb délre (az ajtó elé), aztán oldalra
      const x = h.door.x + Math.cos(ang) * d, y = h.door.y + Math.sin(ang) * d;
      if (blocked(x, y, CLEAR_VEH) || World.inWater(x, y, 30) || (!roadOk && World.onRoad(x, y)) || World.onTracks(x, y, rail)) continue;
      if (others.some(m => Math.hypot(m.x - x, m.y - y) < 130)) continue;
      return { x, y };
    }
  }
  return null;
}
function buyVehicle(i) {                               // vásárlás: pénz levonva, a jármű a szalon előtt áll
  const row = SALON[i], h = player.inHouse && player.inHouse.house;
  if (!row || !h) return { ok: false, msg: '' };
  if (!(player.money >= row.price)) return { ok: false, msg: 'KEVÉS A PÉNZ' };
  if (ownedVehicles().length >= OWN_MAX) return { ok: false, msg: 'TELE A GARÁZS' };
  const spot = vehicleSpotNear(h); if (!spot) return { ok: false, msg: 'NINCS HELY' };
  let n = 1; for (const v of ownedVehicles()) n = Math.max(n, Number(v.id.slice(OWN_PREFIX.length)) + 1 || 1);
  const color = row.kind === 'lo' ? HORSE_COLORS[(n - 1) % HORSE_COLORS.length] : World.CAR_COLORS[(n - 1) % World.CAR_COLORS.length];
  setVehicleMoved(OWN_PREFIX + n, { x: spot.x, y: spot.y, angle: Math.PI / 2, speed: 0, kind: row.kind, color, model: row.model });
  saveVehicles(); startAct('pay'); player.money -= row.price; saveEconomy();
  return { ok: true, msg: `MEGVETTED: ${row.label} – KINT VÁR` };
}
// a fiók-szinkron járműalakja: csak az „own:<n>” bejegyzések (≤ OWN_MAX), kerekített számokkal; a betöltés tisztít (ismert fajta/modell, szigeten belül, nem vízben)
function packOwned() {
  const out = {};
  for (const v of ownedVehicles().slice(0, OWN_MAX)) out[v.id] = { x: Math.round(v.x), y: Math.round(v.y), angle: Math.round((v.angle || 0) * 100) / 100, kind: v.kind, color: v.color, model: v.model };
  return out;
}
function cleanOwned(src) {
  const out = {};
  if (!src || typeof src !== 'object' || Array.isArray(src)) return out;
  const models = SALON.map(r => r.model).filter(Boolean);
  for (const id of Object.keys(src)) {
    if (Object.keys(out).length >= OWN_MAX) break;
    const m = src[id];
    if (!/^own:\d{1,6}$/.test(id) || !m || typeof m !== 'object') continue;
    if (!Number.isFinite(m.x) || !Number.isFinite(m.y) || Math.abs(m.x) > 1e6 || Math.abs(m.y) > 1e6 || !World.inIsland(m.x, m.y) || World.inWater(m.x, m.y)) continue;
    if (m.kind !== 'auto' && m.kind !== 'lo') continue;
    if (typeof m.color !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(m.color)) continue;
    const model = m.kind === 'auto' ? (models.includes(m.model) ? m.model : 'kabrio') : undefined;
    out[id] = { x: m.x, y: m.y, angle: Number.isFinite(m.angle) ? m.angle : Math.PI / 2, speed: 0, kind: m.kind, color: m.color, model };
  }
  return out;
}
function applyOwned(src) {                              // csak az „own:” járművek cserélődnek, a világ többi mozgatott járműve marad
  const c = cleanOwned(src);
  if (player.riding && String(player.riding.id).startsWith(OWN_PREFIX)) player.riding = null;
  for (const id of [...movedVehicles.keys()]) if (id.startsWith(OWN_PREFIX)) movedVehicles.delete(id);
  for (const id of Object.keys(c)) movedVehicles.set(id, c[id]);
  vehiclesVer++; saveVehicles();
}
function openSalon(i) { player.salonOpen = true; player.salonSel = Number.isInteger(i) ? i : 0; navClear(); }
function closeSalon() { player.salonOpen = false; }
// ===== Otthon és bútor (ADR-0033): a lakóházban „Itt lakom”, a bútor a boltban vásárolható, az otthon 6 helyére tehető =====
// home = az otthon ház-seedje (a választott ház; null = nincs, ettől még minden településen van egy saját otthon: isHome); decor.own[id] = megvett bútor; decor.placed[i] = a i. helyen álló bútor (id | null). Egy darab/fajta.
const DECOR = Object.freeze({                              // cat = a bolti részleg: butor / elektro / barkacs / sport (ADR-0036)
  noveny: { label: 'NÖVÉNY', price: 120, cat: 'butor' }, kep: { label: 'KÉP', price: 150, cat: 'butor' }, lampa: { label: 'LÁMPA', price: 200, cat: 'butor' }, hinta: { label: 'HINTALÓ', price: 350, cat: 'butor' },
  akvarium: { label: 'AKVÁRIUM', price: 450, cat: 'butor' }, kanape: { label: 'KANAPÉ', price: 500, cat: 'butor' }, tv: { label: 'TÉVÉ', price: 600, cat: 'elektro' }, zongora: { label: 'ZONGORA', price: 800, cat: 'butor' },
  fejhallgato: { label: 'FEJHALLGATÓ', price: 150, cat: 'elektro' }, okosora: { label: 'OKOSÓRA', price: 250, cat: 'elektro' }, nintendo: { label: 'NINTENDO', price: 450, cat: 'elektro' },
  telefon: { label: 'TELEFON', price: 400, cat: 'elektro' }, tablet: { label: 'TABLET', price: 500, cat: 'elektro' },
  festek: { label: 'FESTÉK', price: 90, cat: 'barkacs' }, torp: { label: 'TÖRPE', price: 130, cat: 'barkacs' }, szerszamlada: { label: 'SZERSZÁM', price: 180, cat: 'barkacs' },
  letra: { label: 'LÉTRA', price: 220, cat: 'barkacs' }, furo: { label: 'FÚRÓ', price: 260, cat: 'barkacs' },
  ugrokotel: { label: 'UGRÓKÖTÉL', price: 60, cat: 'sport' }, labda: { label: 'LABDA', price: 80, cat: 'sport' }, gorkori: { label: 'GÖRKORI', price: 250, cat: 'sport' },
  szorf: { label: 'SZÖRF', price: 350, cat: 'sport' }, bicikli: { label: 'BICIKLI', price: 400, cat: 'sport' },
});
const DECOR_KEYS = Object.keys(DECOR), DECOR_SLOTS = 6, furnKeys = cat => DECOR_KEYS.filter(k => DECOR[k].cat === cat), isDecor = k => typeof k === 'string' && Object.prototype.hasOwnProperty.call(DECOR, k);
const home = { seed: null }, decor = { own: {}, placed: Array(DECOR_SLOTS).fill(null) };
let decorLast = -1;                                    // az utoljára felvett bútor indexe: a következő letételnél onnan folytatjuk (körbe)
const isHome = h => !!h && (h.home === true || (home.seed != null && h.seed === home.seed));   // minden településen van egy saját otthon (World: `home`, ADR-0063), és a régen választott ház is az marad
function claimHome(h) { if (!h || !Number.isSafeInteger(h.seed)) return false; home.seed = h.seed; saveEconomy(); return true; }
function buyDecor(id) {                                // vásárlás (elég pénz kell); az otthonba az E teszi a helyére
  if (!isDecor(id)) return { ok: false, msg: '' };
  if (decor.own[id]) return { ok: false, msg: 'MÁR MEGVAN' };
  const d = DECOR[id], price = priceOf(id); if (!(player.money >= price)) return { ok: false, msg: 'KEVÉS A PÉNZ' };
  startAct('pay'); player.money -= price; decor.own[id] = true; saveEconomy();
  return { ok: true, msg: `MEGVETTED: ${d.label} – TEDD A HELYÉRE` };
}
function useDecorSlot(i) {                             // az otthon i. helyénél: áll valami → felveszi; üres → a következő letehető bútor
  if (!Number.isInteger(i) || i < 0 || i >= DECOR_SLOTS) return { ok: false, msg: '' };
  const cur = decor.placed[i];
  if (cur) { decor.placed[i] = null; decorLast = DECOR_KEYS.indexOf(cur); saveEconomy(); return { ok: true, msg: `FELVETTED: ${DECOR[cur].label}` }; }
  for (let k = 1; k <= DECOR_KEYS.length; k++) {
    const id = DECOR_KEYS[(decorLast + k + DECOR_KEYS.length) % DECOR_KEYS.length];
    if (decor.own[id] && !decor.placed.includes(id)) { decor.placed[i] = id; decorLast = DECOR_KEYS.indexOf(id); saveEconomy(); return { ok: true, msg: `LETETTED: ${DECOR[id].label}` }; }
  }
  return { ok: false, msg: 'NINCS MIT LETENNI – BÚTOR A BOLTBAN' };
}
function cleanHomeDecor(srcHome, srcDecor) {          // tisztított betöltés: csak biztonságos egész seed, ismert bútor, egy-egy darab, megvett és csak egy helyen
  const own = {}, placed = Array(DECOR_SLOTS).fill(null), seen = {};
  const d = srcDecor && typeof srcDecor === 'object' && !Array.isArray(srcDecor) ? srcDecor : {};
  if (Array.isArray(d.own)) for (const id of d.own) if (isDecor(id)) own[id] = true;
  if (Array.isArray(d.placed)) for (let i = 0; i < DECOR_SLOTS; i++) { const id = d.placed[i]; if (isDecor(id) && own[id] && !seen[id]) { placed[i] = id; seen[id] = true; } }
  return { seed: Number.isSafeInteger(srcHome) && srcHome >= 0 ? srcHome : null, own, placed };
}
function applyHomeDecor(srcHome, srcDecor) { const c = cleanHomeDecor(srcHome, srcDecor); home.seed = c.seed; decor.own = c.own; decor.placed = c.placed; }
const packDecor = () => ({ own: DECOR_KEYS.filter(k => decor.own[k]), placed: decor.placed.slice() });
// ===== Iskola (ADR-0034): kép–szó párosítás, betű-vadászat, számolás képekkel; csillag + jutalom + szintek =====
// A pad mellett ülve feladat-panel: 3 válasz + „FELÁLLOK”. Helyes: ⭐ + 20 Ft (minden 5. csillag: ISKOLAI CSILLAG jelvény + 50 Ft, kinyílik a 2. szint).
// Hibára nincs büntetés: „PRÓBÁLD ÚJRA”, ugyanaz a feladat marad. A tanult betűk: a á e i m o r t u.
const SCHOOL_LETTERS = 'AÁEIMORTU';
const SCHOOL_PICS = Object.freeze({ mama: '👩', tea: '🍵', torta: '🎂', tiara: '👑', mamut: '🦣' });      // a képes szavak
const SCHOOL_POOL = Object.freeze({ 1: ['mama', 'tea', 'torta'], 2: ['mama', 'tea', 'torta', 'tiara', 'mamut'] });
const STAR_PAY = 20, BADGE_PAY = 50, BADGE_EVERY = 5, STARS_MAX = 1e6;
const school = { stars: 0 };
const schoolBadges = () => Math.floor(school.stars / BADGE_EVERY), schoolLevel = () => (schoolBadges() >= 1 ? 2 : 1);
let schoolCheer = -1e9, quizSeq = 0;                   // a tanár tapsának ideje; a feladat-fajta váltogatása
const pick = a => a[Math.floor(Math.random() * a.length)];
function shuffle3(a) { const o = a.slice(); for (let i = o.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; } return o; }
function newQuiz() {                                   // új feladat a szint szerint; 3 különböző válasz, az egyik helyes
  const level = schoolLevel(), pool = schoolWords(level), type0 = ['kep', 'szam', 'betu'][quizSeq++ % 3], type = pool.length ? type0 : 'szam';   // csak a tanult betűkből (learn.js)
  let q;
  if (type === 'kep') {
    const word = pick(pool), others = shuffle3([...Object.keys(SCHOOL_PICS), ...Object.keys(LEARN_PICS)].filter(w => w !== word)).slice(0, 2), ch = shuffle3([word, ...others]);
    q = { type, word, choices: ch.map(w => ({ key: w, pic: schoolPic(w) })), ans: ch.indexOf(word) };
  } else if (type === 'betu') {
    const word = pick(pool), at = Math.floor(Math.random() * word.length), right = word[at].toUpperCase();
    const ch = shuffle3([right, ...shuffle3(schoolLetters().filter(c => c !== right)).slice(0, 2)]);
    q = { type, word, at, choices: ch.map(c => ({ key: c, text: c })), ans: ch.indexOf(right) };
  } else {
    const sub = level >= 2 && Math.random() < 0.5; let a, b;
    if (sub) { a = 2 + Math.floor(Math.random() * 9); b = 1 + Math.floor(Math.random() * (a - 1)); } else { a = 1 + Math.floor(Math.random() * 8); b = 1 + Math.floor(Math.random() * (10 - a)); }
    if (learn.max > 10 && schoolBadges() >= 2 && Math.random() < 0.5) {   // a második jelvénytől: 20-ig, illetve százas körben kerek tízesekkel
      if (learn.max > 20 && Math.random() < 0.5) { a *= 10; b *= 10; } else { a += 10; if (!sub) b = Math.min(b, 20 - a); }
    }
    const res = sub ? a - b : a + b, near = res > 10 ? (res % 10 || a % 10 ? [-2, -1, 1, 2] : [-20, -10, 10, 20]).map(d => res + d) : [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10], ch = shuffle3([res, ...shuffle3(near.filter(n => n !== res && n >= 0)).slice(0, 2)]);
    q = { type, a, b, op: sub ? '−' : '+', choices: ch.map(n => ({ key: n, text: String(n) })), ans: ch.indexOf(res) };
  }
  q.level = level; q.sel = 3; q.wrong = [false, false, false];   // a „FELÁLLOK” soron indul: a szokásos második E feláll
  player.quiz = q;
  if (q.word) player.schoolWord = q.word;              // a könyvben is ugyanaz a szó áll
  return q;
}
function answerQuiz(i) {
  const q = player.quiz; if (!q || !Number.isInteger(i) || i < 0 || i >= q.choices.length || q.wrong[i]) return { ok: false, msg: '' };
  if (i !== q.ans) { q.wrong[i] = true; return { ok: false, msg: 'PRÓBÁLD ÚJRA' }; }
  const before = schoolLevel(); school.stars = Math.min(STARS_MAX, school.stars + 1); schoolCheer = time; player.money += STAR_PAY;
  const badge = school.stars % BADGE_EVERY === 0; if (badge) player.money += BADGE_PAY;
  const msg = badge ? (schoolLevel() > before ? 'ÚJ JELVÉNY: ISKOLAI CSILLAG! 2. SZINT' : 'ÚJ JELVÉNY: ISKOLAI CSILLAG!') : `HELYES! ⭐ +${STAR_PAY} Ft`;
  saveEconomy(); newQuiz();
  return { ok: true, msg };
}
const cleanStars = v => (Number.isSafeInteger(v) && v >= 0 && v <= STARS_MAX ? v : 0);
function applySchool(v) { school.stars = cleanStars(v); }
const START_MONEY = 500, BASKET_MAX = 9, FRIDGE_MAX = 24, EARN_EVERY = 5, EARN_AMOUNT = 10;
const XMAS_KEY = 'cica.xmas', ORN_COUNT = 3;
const ACCT_KEY = 'cica.acct', ACCT_GAP = 5, ACCT_SYNC_MAX = 150, ACCT_SYNC_CHARS = 45000, PLAYER_NAME0 = 'Szofi';
// a fiók (ADR-0026): token + rev; dirty = van el nem küldött változás; pending = függő kérés (login/register/resume); inflight = mentés válaszra vár
const acct = { name: '', token: '', rev: 0, dirty: false, msg: '', pending: null, inflight: false, since: 99, seq: 0, sentSeq: 0, applying: false, pull: false };
let acctUiHook = null;
const xmas = {};   // házseed → a fára akasztott díszek azonosítói (0..2), helyi, mentett
const SHOPS_KEY = 'cica.shops', SCHOOL_KEY = 'cica.school', HOME_KEY = 'cica.home', DECOR_KEY = 'cica.decor', CLOTHES_KEY = 'cica.clothes', WALLET_KEY = 'cica.wallet', BAG_KEY = 'cica.bag', FRIDGE_KEY = 'cica.fridge', HAND_KEY = 'cica.hand', FARM_KEY = 'cica.farm';   // a zsákok kulcsa: SACKS_KEY (lent)
const MONEY_MAX = 1e9, BAG_KIND_MAX = 99, FRIDGES_MAX = 1000;   // a betöltött értékek korlátai (sérült/kézzel írt mentés ellen)
const fridges = {};                                  // houseSeed → { fajta: db }
let earnAcc = 0;
const isFood = n => typeof n === 'string' && Object.prototype.hasOwnProperty.call(FOODS, n);
// ----- napi akció (ADR-0056): minden játékbeli napon és minden boltban más, legfeljebb 4 drága, még meg nem vett áru olcsóbb; belépéskor rögzül (r.sale), vásárlás közben nem változik -----
const SALE_N = 4;
const salePrice = p => Math.ceil(p * 0.6 / 10) * 10;   // −40%, tízesre felfelé: így egyik étel sem lesz olcsóbb, mint amennyiért a bolt visszaveszi
const SALE_MIN = 200;                                  // csak drága holmi lehet akciós (Ft, rendes ár); étel sosem
// [{ id, old, price }]: legfeljebb SALE_N ruha / holmi, ami drága és a játékosnak még nincs meg, lehetőleg más-más részlegből; tiszta függvény.
// A sorrend a naptól és a bolttól függ, a birtokolt dolgoktól nem: ha egyet megvesz, a többi marad, és a következő lép a helyére.
function saleOf(seed, cyc, owned = ownsWare) {
  const day = Math.floor((Number.isFinite(cyc) ? cyc : 0) / World.C.DAY_LEN), cat = id => (isCloth(id) ? 'ruha' : DECOR[id].cat);
  const all = [...CLOTH_KEYS, ...DECOR_KEYS].map((id, i) => ({ id, u: World.rand01(day, seed % 100003, 700 + i) })).filter(q => listPrice(q.id) >= SALE_MIN).sort((a, b) => a.u - b.u).map(q => q.id).filter(id => !owned(id));
  const seen = new Set(), first = all.filter(id => !seen.has(cat(id)) && seen.add(cat(id)));
  return [...first, ...all.filter(id => !first.includes(id))].slice(0, SALE_N).map(id => { const old = listPrice(id); return { id, old, price: salePrice(old) }; });
}
const saleNow = id => { const r = player.inHouse; return (r && r.sale && r.sale.find(q => q.id === id)) || null; };
const listPrice = id => (isFood(id) ? FOODS : isCloth(id) ? CLOTHES : DECOR)[id].price;
const priceOf = id => { const s = saleNow(id); return s ? s.price : listPrice(id); };   // amennyibe most, ebben a boltban kerül
// minden, ami a boltban kapható (ADR-0052): étel, ruha vagy otthoni holmi; { kind, price, label } vagy null
function wareOf(id) {
  if (isFood(id)) return { kind: 'etel', price: priceOf(id), label: FOODS[id].label.toUpperCase() };
  if (isCloth(id)) return { kind: 'ruha', price: priceOf(id), label: CLOTHES[id].label };
  if (isDecor(id)) return { kind: 'butor', price: priceOf(id), label: DECOR[id].label };
  return null;
}
const worn = id => (swim ? stash : wear)[CLOTHES[id].slot] === id;   // fürdőruhában a fülkében hagyott ruha számít
const ownsWare = id => (isCloth(id) ? !!wardrobe[id] : isDecor(id) ? !!decor.own[id] : false);
const countSum = o => { let n = 0; for (const k of Object.keys(o)) n += o[k]; return n; };
function basketTotal() { let t = 0; for (const k of Object.keys(player.basket)) t += wareOf(k).price * player.basket[k]; return t; }
const BASKET_KINDS = 10;                             // ennyi fajta fér a kosárba (a kosár-panel telefonon is olvasható maradjon)
function basketAdd(name) {                           // ételből fajtánként ≤ 9, ruhából / holmiból egy (ami már megvan, abból egy sem)
  const w = wareOf(name), n = player.basket[name] || 0;
  if (!w || ownsWare(name) || n >= (w.kind === 'etel' ? BASKET_MAX : 1) || (!n && Object.keys(player.basket).length >= BASKET_KINDS)) return false;
  player.basket[name] = n + 1; startAct('shelf'); return true;
}
function basketRemove(name) {
  if (!wareOf(name) || !player.basket[name]) return false;
  if (--player.basket[name] <= 0) delete player.basket[name];
  return true;
}
const basketRows = () => [...Object.keys(player.basket).map(k => ({ id: k, label: wareOf(k).label + (player.basket[k] > 1 ? ' ×' + player.basket[k] : ''), price: wareOf(k).price })), { id: '', label: 'BEZÁR' }];
function openBasket() {                              // a kosár-panel: soronként egy fajta, az E / koppintás egy darabot visszatesz a polcra
  if (!countSum(player.basket)) { showMsg('A KOSÁR ÜRES'); return; }
  openList('kosar', 'KOSÁR', basketRows()); player.list.sel = 0;
}
function takeWare(id) {                              // E a polcnál: a kosárba teszi; a már megvett ruhát fel- / leveszi
  const w = wareOf(id); if (!w) return;
  if (ownsWare(id)) { showMsg(w.kind === 'ruha' ? buyCloth(id).msg : 'MÁR MEGVAN'); return; }
  if (basketAdd(id)) { showMsg(`A KOSÁRBAN: ${w.label}`, 1.2); return; }
  showMsg(player.basket[id] ? (w.kind === 'etel' ? 'EBBŐL TÖBB NEM FÉR' : 'MÁR A KOSÁRBAN VAN') : 'TELE A KOSÁR');
}
// átadott holmi rövid repülése (eladás: a játékostól a felvásárlóhoz; fizetés: a pulttól a játékoshoz); szoba-koordináták
let shopFx = null; const SHOP_FX_T = 0.9;
function startShopFx(ids, from, to) { shopFx = ids.length ? { ids: ids.slice(0, 4), t: time, from, to } : null; }
// eladás (falu-terv): fix ár = a bolti ár fele, 5-re kerekítve; csak a termény és az állati termék adható el (a kifli, croissant, virsli nem)
const SELL_PRICE = Object.freeze(Object.fromEntries(['repa', 'paradicsom', 'uborka', 'tojas', 'himtojas', 'tej', 'vaj', 'smoothie', 'csokinyuszi', 'vattacukor'].map(k => [k, Math.round(FOODS[k].price / 2 / 5) * 5])));
const hasSellPrice = k => typeof k === 'string' && Object.prototype.hasOwnProperty.call(SELL_PRICE, k);
const sellN = (bag, k) => { const n = bag[k]; return Number.isSafeInteger(n) && n > 0 ? n : 0; };
function sellable(bag) { return Object.keys(FOODS).filter(k => hasSellPrice(k) && sellN(bag || {}, k) > 0); }   // a szatyor eladható fajtái, a FOODS sorrendjében
// ami eladható vagy a hűtőbe tehető: a szatyor és a tanyai termék-zsák együtt (a tanyán szerzett étel ugyanolyan, mint a bolti)
function carried() { const o = { ...player.bag }; for (const k of Object.keys(player.prodSack)) o[k] = (o[k] || 0) + player.prodSack[k]; return o; }
function takeCarried(name) {                         // egy darab a zsákból vagy a szatyorból (előbb a zsákból); igaz, ha volt
  const o = player.prodSack[name] > 0 ? player.prodSack : player.bag; if (!(o[name] > 0)) return false;
  if (--o[name] <= 0) delete o[name]; return true;
}
// az egész készletet eladja egy fajtából (a kézben lévőt nem érinti); nincs büntetés, a második hívás 0
function sellKind(kind) {
  const n = hasSellPrice(kind) ? sellN(carried(), kind) : 0;
  if (!n) return { ok: false, n: 0, total: 0, msg: '🧺 NINCS ELADNI VALÓ' };
  const total = n * SELL_PRICE[kind];
  player.money = Math.min(MONEY_MAX, player.money + total);
  delete player.bag[kind]; delete player.prodSack[kind]; startAct('pay');
  saveEconomy();
  return { ok: true, n, total, msg: `${n} × ${SELL_PRICE[kind]} = ${total} Ft` };
}
function checkout() {
  if (!countSum(player.basket)) return { ok: false, msg: 'A kosár üres' };
  for (const k of Object.keys(player.basket)) if (ownsWare(k)) delete player.basket[k];   // közben (fiók betöltésekor) meglett: nem kell még egyszer kifizetni
  // ételből csak annyit fizet, amennyi a szatyorba fér; a többi a kosárban marad
  const buy = Object.keys(player.basket).map(k => [k, isFood(k) ? Math.min(player.basket[k], Math.max(0, BAG_KIND_MAX - (player.bag[k] || 0))) : player.basket[k]]).filter(q => q[1] > 0);
  const total = buy.reduce((t, [k, n]) => t + wareOf(k).price * n, 0);
  if (!buy.length) return { ok: false, msg: countSum(player.basket) ? 'TELE A SZATYOR' : 'MÁR MEGVAN' };
  if (!(player.money >= total)) return { ok: false, msg: `Nincs elég pénz: kell ${total} Ft` };
  startAct('pay');
  for (const [k, n] of buy) {                        // az étel a szatyorba, a ruha a játékosra, a holmi az otthonba kerül
    if ((player.basket[k] -= n) <= 0) delete player.basket[k];
    if (isFood(k)) { player.money -= priceOf(k) * n; player.bag[k] = (player.bag[k] || 0) + n; }
    else if (isCloth(k)) buyCloth(k); else buyDecor(k);
  }
  saveEconomy();
  return { ok: true, msg: `Kifizetve: ${total} Ft` };
}
// a counts következő meglévő fajtája az `after` után, a FOODS sorrendjében körbe ('' = nincs semmi)
function nextFood(counts, after) {
  const ks = Object.keys(FOODS), s = ks.indexOf(after) + 1;
  for (let i = 0; i < ks.length; i++) { const k = ks[(s + i) % ks.length]; if (counts[k] > 0) return k; }
  return '';
}
let stashLast = '', putBackLast = '';                // az utoljára betett / visszatett fajta (a váltogatáshoz)
const fridgeFull = seed => countSum(fridges[seed] || {}) >= FRIDGE_MAX;
function fridgeAdd(seed, name) { const f = fridges[seed] || (fridges[seed] = {}); f[name] = (f[name] || 0) + 1; }
function fridgeStash(seed) {                         // szatyor → hűtő: egy darab, a fajták sorban váltakoznak
  const name = nextFood(carried(), stashLast);
  if (!name || fridgeFull(seed) || !takeCarried(name)) return false;
  fridgeAdd(seed, name); stashLast = name;
  saveEconomy(); return true;
}
function fridgePutBack(seed) {                       // kéz → hűtő
  if (!isFood(player.holding) || fridgeFull(seed)) return false;
  fridgeAdd(seed, player.holding); putBackLast = player.holding; player.holding = '';
  saveEconomy(); return true;
}
// melyik fajtát vegye ki: elsőre a legtöbb darabút, visszatétel után a soron következőt
function fridgePick(seed) {
  const f = fridges[seed] || {};
  if (putBackLast) return nextFood(f, putBackLast);
  return Object.keys(FOODS).reduce((b, k) => (f[k] || 0) > (f[b] || 0) ? k : b, '');
}
// E a hűtőnél: kézben étel → vissza; szatyorban étel → be; különben ki a kézbe
function useFridge(seed) {
  if (isFood(player.holding)) { if (!fridgePutBack(seed)) showMsg('A hűtő tele van'); return; }
  if (fridgeStash(seed)) return;
  if (countSum(carried())) showMsg('A hűtő tele van');   // ilyenkor is kivehet egyet, különben sosem fogyna a hűtőből
  const name = fridgePick(seed);
  if (!name) showMsg('Üres a hűtő');
  else if (!fridgeTake(seed, name)) showMsg('Tele van a kezed');
}
// ===== Hűtő-panel: a hűtő kinyitva – a tartalma látszik, soronként kivehető / betehető (a menü-vezérlés közös) =====
function fridgeStore(seed, name) {                   // egy darab a szatyorból a hűtőbe (a fajtát te választod)
  if (!isFood(name) || fridgeFull(seed) || !takeCarried(name)) return false;
  fridgeAdd(seed, name); saveEconomy(); return true;
}
function fridgeSeed() { const r = player.inHouse; return r && r.house ? r.house.seed : 0; }
function fridgeRows(seed) {                          // kéz → hűtő | hűtő → kéz (fajtánként) | szatyor → hűtő (fajtánként) | bezár
  const rows = [], f = fridges[seed] || {};
  if (isFood(player.holding)) rows.push({ kind: 'hand', name: player.holding, n: 1 });
  for (const k of Object.keys(FOODS)) if (f[k] > 0) rows.push({ kind: 'take', name: k, n: f[k] });
  const have = carried(); for (const k of Object.keys(FOODS)) if (have[k] > 0) rows.push({ kind: 'put', name: k, n: have[k] });
  rows.push({ kind: 'close', name: '', n: 0 });
  return rows;
}
function openFridge() { player.fridgeOpen = true; player.fridgeSel = 0; navClear(); }
function closeFridge() { player.fridgeOpen = false; }
function fridgeConfirm() {
  const seed = fridgeSeed(), rows = fridgeRows(seed), row = rows[Math.max(0, Math.min(player.fridgeSel, rows.length - 1))];
  if (row.kind === 'close') { closeFridge(); return; }
  if (row.kind === 'hand') { if (!fridgePutBack(seed)) showMsg('A hűtő tele van'); }
  else if (row.kind === 'take') {                    // üres kézbe (megehető), különben a szatyorba
    const lab = FOODS[row.name].label.toUpperCase();
    if (fridgeTake(seed, row.name)) showMsg(`A KEZEDBEN: ${lab}`, 1.2); else if (fridgeToBag(seed, row.name)) showMsg(`A SZATYORBAN: ${lab}`, 1.2); else showMsg('TELE A SZATYOR');
  } else if (!fridgeStore(seed, row.name)) showMsg('A hűtő tele van');
  // a kijelölés ugyanazon az ételen marad (az ismételt E ugyanazt teszi); ha elfogyott, a szomszédja; ha abból a fajtából nincs több sor, a BEZÁR (a kézből visszatett ételnél a hűtőbeli sora)
  const now = fridgeRows(seed), same = now.filter(q => q.kind === row.kind), k = rows.filter(q => q.kind === row.kind).indexOf(row);
  player.fridgeSel = now.indexOf((row.kind === 'hand' ? now : same).find(q => q.name === row.name) || same[Math.min(k, same.length - 1)] || now[now.length - 1]);
}
function fridgeToBag(seed, name) {                   // hűtő → szatyor, egy darab
  const f = fridges[seed]; if (!f || !isFood(name) || !(f[name] > 0) || (player.bag[name] || 0) >= BAG_KIND_MAX) return false;
  if (--f[name] <= 0) delete f[name];
  player.bag[name] = (player.bag[name] || 0) + 1; saveEconomy(); return true;
}
function fridgeTake(seed, name) {
  const f = fridges[seed];
  if (player.holding || !f || !isFood(name) || !(f[name] > 0)) return false;
  if (--f[name] <= 0) delete f[name];
  player.holding = name; saveEconomy(); return true;
}
function eatHeld() {
  if (!isFood(player.holding)) return false;
  player.holding = ''; player.ate++; putBackLast = ''; saveEconomy(); return true;
}
function foodToBag() {                               // a kézben tartott étel vissza a szatyorba (nem kerül a földre / a szerverre)
  if (!isFood(player.holding)) return false;
  player.bag[player.holding] = Math.min(BAG_KIND_MAX, (player.bag[player.holding] || 0) + 1);
  player.holding = ''; saveEconomy(); showMsg('Visszatetted a szatyorba'); return true;
}
// evés a konyhaasztalnál: EAT_TIME mp, EAT_BITES harapás. A póz a p = 0..1 haladásból:
// lift = mennyire van a szájnál, scale = mennyi maradt az ételből, crumbs = a morzsahullás fázisa (0 = nincs)
const EAT_TIME = 3, EAT_BITES = 3;
function eatPose(p) {
  const q = Math.max(0, Math.min(1, p)) * EAT_BITES, bite = Math.min(EAT_BITES - 1, Math.floor(q)), u = q - bite;
  const eaten = bite + (u > 0.5 ? 1 : 0);              // eddig ennyi harapás; a maradék is jól látszik (1 → 0,75 → 0,5 → 0)
  return { lift: Math.max(0, Math.sin(Math.PI * u)), scale: eaten >= EAT_BITES ? 0 : 1 - eaten * 0.25, crumbs: u > 0.5 ? (u - 0.5) * 2 : 0 };
}
// fizetés: az iroda asztalánál ülve EARN_EVERY mp-enként +EARN_AMOUNT Ft (a gyárban a szövés fizet)
function earnTick(dt) {
  const r = player.inHouse && player.inHouse.room;
  if (!(player.sitting != null && r && r.work === 'iroda')) { earnAcc = 0; return; }
  if (!(dt > 0) || !isFinite(dt)) return;
  earnAcc += dt;
  while (earnAcc >= EARN_EVERY) {
    earnAcc -= EARN_EVERY; player.money += EARN_AMOUNT;
    if (typeof showMsg === 'function') showMsg(`+${EARN_AMOUNT} Ft`, 1.2);
    saveEconomy();
  }
}
// ===== Étterem: menü, rendelés, étel az asztalon =====
// player.meal = { sel, dishes: [{ name, t, ready }], eating: null | { t, dish } }; a sorok: MENU.length db tétel, „Eszem”, „Felállok”
const MENU = [
  { name: 'limonade', label: 'Limonádé', price: 80 }, { name: 'palacsinta', label: 'Palacsinta', price: 120 },
  { name: 'salata', label: 'Saláta', price: 110 }, { name: 'fagyi', label: 'Fagyi', price: 90 },
  { name: 'husleves', label: 'Húsleves', price: 150 }, { name: 'ranthus', label: 'Rántott hús', price: 260 },
];
const MENU_MAX = 4, ORDER_TIME = 2.5;
const MENU_ROWS = MENU.length + 2, ROW_EAT = MENU.length, ROW_STAND = MENU.length + 1;
function resetMeal() { const m = player.meal; m.sel = 0; m.dishes.length = 0; m.eating = null; }
function menuKind() { const r = player.inHouse; if (player.pen && r) return 'allat'; if (player.shop && r) return 'sajat'; if (player.list) return 'lista'; if (!r) return player.seedPlot != null && player.seedYard != null ? 'mag' : null; if (player.fridgeOpen) return 'hut'; if (r.room && r.room.farm) return player.seedPlot != null ? 'mag' : null; if (player.salonOpen && r.room && r.room.salon) return 'szalon'; return r && r.room && player.sitting != null ? (r.room.school ? 'iskola' : r.room.dining ? 'etterem' : r.room.work === 'gyar' ? 'gyar' : null) : null; }
function menuActive() { return menuKind() !== null; }
// ===== Tanya: ágyások – vetés, öntözés, aratás =====
// farm[házseed] = { plots: [{ crop, t0, watered } | null ×6], animals: [{ fed, ready } ×3] }; minden idő worldClock-időbélyeg (mp),
// ezért a növény a szoba elhagyása közben is nő. Nincs büntetés: az érett termés korlátlan ideig megvár.
const farm = {};
const PLANT = { repa: { grow: 40 }, paradicsom: { grow: 60 }, uborka: { grow: 80 } };   // növekedési idő (mp)
const PLANT_KEYS = Object.keys(PLANT), SEED_ROWS = PLANT_KEYS.length + 1, PLOT_COUNT = 6, ANIMAL_COUNT = 7;
const isPlant = c => typeof c === 'string' && Object.prototype.hasOwnProperty.call(PLANT, c);
const cropWord = c => FOODS[c].label.toUpperCase();
let farmClock = -Infinity;                           // az utoljára látott világóra
let farmFx = null;                                   // rövid látvány-visszajelzés: { seed, i, kind: 'viz' | 'arat', crop, t }
const FARM_FX_T = 1.4;
// a tanya órája: ha a világóra visszaugrik, az időbélyegek vele tolódnak (a növény nem „visszanő”, onnan folytatja)
function farmNow() {
  const now = worldClock(), d = now - farmClock;
  if (d < 0 && Number.isFinite(d)) for (const id of Object.keys(farm)) {
    for (const p of farm[id].plots) if (p) p.t0 += d;
    for (const a of farm[id].animals) if (a.fed > 0) { a.fed += d; a.ready += d; }   // az éhes állatnak (fed = 0) nincs időbélyege
  }
  if (Number.isFinite(now)) farmClock = now;
  return now;
}
function farmOf(seed) {                              // a tanya állapota; az első használat hozza létre
  return farm[seed] || (farm[seed] = { plots: Array(PLOT_COUNT).fill(null), animals: Array.from({ length: ANIMAL_COUNT }, () => ({ fed: 0, ready: 0, n: 0 })) });
}
function plotAt(seed, i) { return (farm[seed] && farm[seed].plots[i]) || null; }   // olvasás: nem hoz létre állapotot
function plotAge(p, now) { const d = now - p.t0; return d > 0 ? d : 0; }   // sosem negatív / NaN
function plotPhase(p, now) {                         // 'ures' | 'mag' | 'hajtas' (a növekedés felétől) | 'erett'
  if (!p || !isPlant(p.crop)) return 'ures';
  const age = plotAge(p, now), grow = PLANT[p.crop].grow;
  return age >= grow ? 'erett' : age >= grow / 2 ? 'hajtas' : 'mag';
}
function sow(seed, i, crop) {
  if (!isPlant(crop) || !Number.isInteger(i) || i < 0 || i >= PLOT_COUNT || plotAt(seed, i)) return false;
  farmOf(seed).plots[i] = { crop, t0: farmNow(), watered: false };
  startAct('dig'); saveEconomy(); return true;
}
function waterPlot(seed, i) {                        // egyszer, hajtásnál: a hátralévő idő a felére csökken (a t0 előbbre kerül)
  const now = farmNow(), p = plotAt(seed, i);
  if (plotPhase(p, now) !== 'hajtas' || p.watered) return false;
  p.t0 -= (PLANT[p.crop].grow - plotAge(p, now)) / 2; p.watered = true;
  farmFx = { seed, i, kind: 'viz', crop: p.crop, t: time };
  startAct('water'); saveEconomy(); return true;
}
function harvestPlot(seed, i) {                      // +1 a szatyorba; tele szatyornál a termés az ágyáson marad
  const now = farmNow(), p = plotAt(seed, i);
  if (plotPhase(p, now) !== 'erett' || (player.bag[p.crop] || 0) >= BAG_KIND_MAX) return false;
  player.bag[p.crop] = (player.bag[p.crop] || 0) + 1; farm[seed].plots[i] = null;
  farmFx = { seed, i, kind: 'arat', crop: p.crop, t: time };
  startAct('harvest'); saveEconomy(); return true;
}
// ===== Tanya: állatok és takarmány =====
// az állat a farm[seed].animals[i]-ben él ({ fed, ready }: az etetés és a kész idő, 0 = éhes); indexre egyezik az ANIMALS-szal és a farmLayout
// coop[0], coop[1], stall zónáival. Nincs büntetés: az éhes állat örökké vár, a kész termék is megvár.
// ADR-0039: 0–1 tyúk, 2 tehén, 3–4 nyúl (csokinyuszi), 5–6 bárány (vattacukor); az első 3 a régi mentés / a kinti udvar sorrendje
const ANIMALS = [{ kind: 'tyuk', makes: 'himtojas', every: 45 }, { kind: 'tyuk', makes: 'himtojas', every: 45 }, { kind: 'tehen', makes: 'tej', every: 90 },
  { kind: 'nyul', makes: 'csokinyuszi', every: 50 }, { kind: 'nyul', makes: 'csokinyuszi', every: 50 }, { kind: 'juh', makes: 'vattacukor', every: 70 }, { kind: 'juh', makes: 'vattacukor', every: 70 }];
const FEED = 'takarmany';
const COW_CYCLE = ['tej', 'vaj', 'smoothie'];          // a tehén felváltva ezt adja (animals[i].n számolja a gyűjtéseket)
const makesOf = (seed, i) => i === 2 ? COW_CYCLE[(((animalAt(seed, 2) || {}).n || 0) % 3 + 3) % 3] : ANIMALS[i].makes;
// ===== Két zsák: a takarmány-zsák (több adag, egyesével etetni) és a termék-zsák (az állatoktól gyűjtött holmi; hazavihető és otthon kirakható) =====
const FEED_SACK_MAX = 8, PROD_SACK_MAX = 12, SACKS_KEY = 'cica.sacks';
player.feedSack = 0; player.prodSack = {};
const prodCount = () => countSum(player.prodSack);
function cleanSacks(o) {                              // tisztított betöltés: korlátos, csak ismert étel
  const feed = o && Number.isSafeInteger(o.feed) && o.feed > 0 ? Math.min(o.feed, FEED_SACK_MAX) : 0;
  return { feed, prod: cleanCounts(o && o.prod, PROD_SACK_MAX, PROD_SACK_MAX) };
}
function applySacks(o) { const c = cleanSacks(o); player.feedSack = c.feed; for (const k of Object.keys(player.prodSack)) delete player.prodSack[k]; Object.assign(player.prodSack, c.prod); }
const packSacks = () => ({ feed: player.feedSack, prod: { ...player.prodSack } });
const isAnimalIdx = i => Number.isInteger(i) && i >= 0 && i < ANIMALS.length;
function animalState(a, now) {                       // 'ehes' | 'termel' | 'kesz' (óraugrásnál / NaN-nál „termel”, sosem hiba)
  if (!a || !(a.fed > 0)) return 'ehes';
  return now >= a.ready ? 'kesz' : 'termel';
}
function animalAt(seed, i) { return (isAnimalIdx(i) && farm[seed] && farm[seed].animals[i]) || null; }   // olvasás: nem hoz létre állapotot
function feedAnimal(seed, i) {                       // takarmány-zsákból (vagy a régi módon a kézből) és csak éhes állatot; egy adag elfogy
  const now = farmNow();
  if (!isAnimalIdx(i) || !(player.feedSack > 0 || player.holding === FEED) || animalState(animalAt(seed, i), now) !== 'ehes') return false;
  const a = farmOf(seed).animals[i]; a.fed = now; a.ready = now + ANIMALS[i].every;
  if (player.feedSack > 0) player.feedSack--; else player.holding = ''; startAct('feed'); saveEconomy(); return true;
}
function collectAnimal(seed, i) {                    // kész termék: +1 a termék-zsákba, az állat újra éhes; tele zsáknál megvár
  const now = farmNow(), a = animalAt(seed, i);
  if (animalState(a, now) !== 'kesz') return false;
  const what = makesOf(seed, i);
  if (prodCount() >= PROD_SACK_MAX) return false;
  player.prodSack[what] = (player.prodSack[what] || 0) + 1; a.fed = 0; a.ready = 0; if (i === 2) a.n = ((a.n || 0) + 1) % 3;
  farmFx = { seed, i, kind: 'termek', crop: what, t: time };
  startAct('collect'); saveEconomy(); return true;
}
// E az állatnál: éhes → etet (takarmánnyal) / szó; termel → üzenet; kész → gyűjt
function useAnimal(seed, i) {
  const st = animalState(animalAt(seed, i), farmNow()), what = FOODS[makesOf(seed, i)].label.toUpperCase();
  if (st === 'kesz') showMsg(collectAnimal(seed, i) ? `+1 ${what}` : 'TELE A TERMÉK-ZSÁK');
  else if (st === 'termel') showMsg('MÉG TERMEL');
  else showMsg(feedAnimal(seed, i) ? `JÓL LAKOTT! (zsák: ${player.feedSack})` : 'ÜRES A TAKARMÁNY-ZSÁK');
}
function unloadProd(seed) {                          // a termék-zsák tartalma az asztalra kerül (látszik) és a hűtőbe is; ami nem fér, a zsákban marad
  let n = 0;
  for (const k of Object.keys(player.prodSack)) while (player.prodSack[k] > 0 && !fridgeFull(seed)) { fridgeAdd(seed, k); if (--player.prodSack[k] <= 0) delete player.prodSack[k]; n++; }
  if (n) { startAct('shelf'); saveEconomy(); }
  showMsg(n ? (prodCount() ? `KITETTED: ${n} DB (a hűtő megtelt)` : `KITETTED: ${n} DB`) : 'A HŰTŐ TELE VAN');
}
function useFeedBox() {   // a ládánál: +1 adag a takarmány-zsákba (több állatnak való; egyesével etethető); a régi kézbeli takarmány is a zsákba kerül
  if (player.holding === FEED) { player.holding = ''; player.feedSack = Math.min(FEED_SACK_MAX, player.feedSack + 1); saveEconomy(); showMsg(`ZSÁKBA: ${player.feedSack}/${FEED_SACK_MAX}`); return; }
  if (isFood(player.holding) && (player.bag[player.holding] || 0) >= BAG_KIND_MAX) { showMsg('TELE A SZATYOR'); return; }
  if (isFood(player.holding)) foodToBag();
  if (player.feedSack >= FEED_SACK_MAX) { showMsg('TELE A TAKARMÁNY-ZSÁK'); return; }
  player.feedSack++; startAct('collect'); saveEconomy(); showMsg(`TAKARMÁNY-ZSÁK: ${player.feedSack}/${FEED_SACK_MAX}`);
}
// E az ágyásnál: üres → vetőmag-menü, hajtás → öntözés, érett → aratás
function usePlot(seed, i) {
  const p = plotAt(seed, i), phase = plotPhase(p, farmNow());
  if (phase === 'ures') { player.seedPlot = i; player.seedYard = seed; player.seedSel = 0; navClear(); }
  else if (phase === 'erett') showMsg(harvestPlot(seed, i) ? `+1 ${cropWord(p.crop)}` : 'TELE A SZATYOR');
  else showMsg(waterPlot(seed, i) ? 'ÖNTÖZVE!' : 'MÉG NŐ');
}
function closeSeedMenu() { player.seedPlot = null; player.seedYard = null; }
function seedConfirm() {                             // a kijelölt mag elvetése, vagy BEZÁR
  const crop = PLANT_KEYS[player.seedSel], i = player.seedPlot, seed = player.seedYard;
  closeSeedMenu();
  if (crop && seed != null && sow(seed, i, crop)) showMsg(`ELVETVE: ${cropWord(crop)}`);
}
// ===== Gyár: három fajta, termékek, gyártás; közös menü-vezérlés (menuKind/menuNav/menuConfirm/menuLayout/menuTap); mentés/betöltés (applyEconomy, loadEconomy) =====
// player.weave = { sel, kind: null | a készülő termék kulcsa, t, done, last }; done = a belépés óta kész darabok száma, last = az utolsó kész termék.
// A menü sorai: a gyár termékei, majd „Felállok”
const PRODUCTS = {                                       // fajta → termék → { felirat, idő (mp), bér (Ft) }
  ruha: {
    zokni: { label: 'ZOKNI', time: 12, pay: 30 }, sapka: { label: 'SAPKA', time: 15, pay: 40 }, kesztyu: { label: 'KESZTYŰ', time: 18, pay: 50 },
    pulover: { label: 'PULÓVER', time: 24, pay: 70 }, nadrag: { label: 'NADRÁG', time: 28, pay: 85 }, kabat: { label: 'KABÁT', time: 36, pay: 120 },
  },
  jatek: {
    kocka: { label: 'ÉPÍTŐKOCKA', time: 10, pay: 25 }, plusz: { label: 'PLÜSS', time: 16, pay: 45 },
    kisauto: { label: 'KISAUTÓ', time: 22, pay: 65 }, baba: { label: 'DIVATBABA', time: 30, pay: 100 },
    nintendo: { label: 'NINTENDO', time: 38, pay: 140 },
  },
  telefon: {
    fejhallgato: { label: 'FEJHALLGATÓ', time: 14, pay: 45 }, okosora: { label: 'OKOSÓRA', time: 22, pay: 75 },
    telefon: { label: 'TELEFON', time: 34, pay: 130 }, tablet: { label: 'TABLET', time: 42, pay: 160 },
  },
};
const FACTORY_KINDS = Object.keys(PRODUCTS);
const FACTORY_LABEL = { ruha: 'RUHAGYÁR', jatek: 'JÁTÉKGYÁR', telefon: 'TELEFONGYÁR' };   // a külső tábla és a szoba felirata
const hasOwn = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
function factoryKind(seed) { return FACTORY_KINDS[(seed >>> 5) % FACTORY_KINDS.length]; }   // egy ház mindig ugyanaz a fajta
function factoryProducts(kind) { return hasOwn(PRODUCTS, kind) ? Object.keys(PRODUCTS[kind]) : []; }
// a belépett gyár fajtája (gyáron kívül null), termékkulcsai és egy saját terméke (idegen/ismeretlen kulcsra null)
function myFactory() { const r = player.inHouse; return r && r.room && r.room.work === 'gyar' && r.house ? factoryKind(r.house.seed) : null; }
function myProducts() { return factoryProducts(myFactory()); }
function myProduct(key) { const f = myFactory(); return f && hasOwn(PRODUCTS[f], key) ? PRODUCTS[f][key] : null; }
function resetWeave() { const w = player.weave; w.sel = 0; w.kind = null; w.t = 0; }   // a done-t csak a be-/kilépés nullázza
function startWeave(kind) {
  const w = player.weave, d = myProduct(kind);
  if (!d) return { ok: false, msg: 'Nincs ilyen darab' };
  if (w.kind) return { ok: false, msg: 'A gép még dolgozik' };
  w.kind = kind; w.t = 0; return { ok: true, msg: `Készül: ${d.label} (${d.time} mp)` };
}
function weaveTick(dt) {
  const w = player.weave;
  if (!w.kind || !(dt > 0) || !isFinite(dt)) return;
  const d = myProduct(w.kind);
  if (!d) { resetWeave(); return; }                      // nem ennek a gyárnak a terméke: nem készül el, nem fizet
  w.t += dt;
  if (w.t >= d.time) {
    player.money += d.pay; w.done++; w.last = w.kind; showMsg(`Kész: ${d.label}! +${d.pay} Ft`); w.kind = null; w.t = 0; saveEconomy();
  }
}
function orderDish(name) {
  const m = MENU.find(x => x.name === name);
  if (!m) return { ok: false, msg: 'Nincs ilyen étel' };
  if (player.meal.dishes.length >= MENU_MAX) return { ok: false, msg: 'Tele az asztal' };
  if (!(player.money >= m.price)) return { ok: false, msg: `Nincs elég pénz: kell ${m.price} Ft` };
  startAct('pay'); player.money -= m.price; player.meal.dishes.push({ name, t: 0, ready: false }); saveEconomy();
  return { ok: true, msg: `Rendelés: ${m.label} (${m.price} Ft)` };
}
function eatDish() {
  const m = player.meal;
  if (m.eating) return false;
  const d = m.dishes.find(x => x.ready);
  if (!d) return false;
  m.eating = { t: 0, dish: d }; return true;
}
// a rendelések elkészülése és az evés haladása (az updateInterior hívja, ülve is)
function stepMeal(dt) {
  if (!(dt > 0) || !isFinite(dt)) return;
  const m = player.meal;
  for (const d of m.dishes) if (!d.ready) { d.t += dt; if (d.t >= ORDER_TIME) d.ready = true; }
  if (m.eating) {
    m.eating.t += dt;
    if (m.eating.t >= EAT_TIME) { const i = m.dishes.indexOf(m.eating.dish); if (i >= 0) m.dishes.splice(i, 1); m.eating = null; player.ate++; }
  }
}
// a menü-vezérlés, EGY helyen (billentyű, E, koppintás; a 3. feladat is ezt használja)
function menuNav(dir) {
  if (menuKind() === 'allat') { penNav(dir); return; }
  if (menuKind() === 'sajat') { bizNav(dir); return; }
  if (menuKind() === 'lista') { const L = player.list, n = L.rows.length; L.sel = ((L.sel + (dir < 0 ? -1 : 1)) % n + n) % n; return; }
  if (menuKind() === 'iskola') { const q = player.quiz; if (q) q.sel = ((q.sel + (dir < 0 ? -1 : 1)) % 4 + 4) % 4; return; }
  if (menuKind() === 'szalon') { const n = SALON.length + 1; player.salonSel = ((player.salonSel + (dir < 0 ? -1 : 1)) % n + n) % n; return; }
  if (menuKind() === 'mag') { player.seedSel = (player.seedSel + (dir < 0 ? SEED_ROWS - 1 : 1)) % SEED_ROWS; return; }
  if (menuKind() === 'hut') {                          // ikonrács: a következő sor legközelebbi eleme; a szélén körbe
    const R = menuLayout(W, H).rows, cur = R[Math.min(player.fridgeSel, R.length - 1)], mid = q => q.x + q.w / 2;
    const ys = [...new Set(R.map(q => q.y))].sort((a, b) => a - b), y = ys[(ys.indexOf(cur.y) + (dir < 0 ? -1 : 1) + ys.length) % ys.length];
    player.fridgeSel = R.filter(q => q.y === y).reduce((b, q) => Math.abs(mid(q) - mid(cur)) < Math.abs(mid(b) - mid(cur)) ? q : b).i; return;
  }
  const m = menuKind() === 'gyar' ? player.weave : player.meal, n = menuKind() === 'gyar' ? myProducts().length + 1 : MENU_ROWS;
  m.sel = ((m.sel + (dir < 0 ? -1 : 1)) % n + n) % n;
}
function menuNavSide(dir) {                             // balra / jobbra: csak a hűtő ikonrácsában lép (sorfolytonosan, körbe)
  if (menuKind() === 'allat') { penNav(dir); return; }
  if (menuKind() === 'sajat') { bizNav(dir); return; }
  if (menuKind() !== 'hut') return; const n = fridgeRows(fridgeSeed()).length;
  player.fridgeSel = (Math.min(player.fridgeSel, n - 1) + (dir < 0 ? n - 1 : 1)) % n;
}
function menuConfirm() {
  if (menuKind() === 'allat') { penAct(); return; }
  if (menuKind() === 'sajat') { bizConfirm(); return; }
  if (menuKind() === 'lista') { listConfirm(); return; }
  if (menuKind() === 'iskola') { const q = player.quiz; if (!q || q.sel >= 3) standUp(); else showMsg(answerQuiz(q.sel).msg); return; }
  if (menuKind() === 'szalon') { if (player.salonSel >= SALON.length) closeSalon(); else showMsg(buyVehicle(player.salonSel).msg); return; }
  if (menuKind() === 'mag') { seedConfirm(); return; }
  if (menuKind() === 'hut') { fridgeConfirm(); return; }
  if (menuKind() === 'gyar') {
    const w = player.weave, keys = myProducts();
    if (w.sel < keys.length) showMsg(startWeave(keys[w.sel]).msg); else standUp();
    return;
  }
  const m = player.meal;
  if (m.sel < MENU.length) { showMsg(orderDish(MENU[m.sel].name).msg); return; }
  if (m.sel === ROW_EAT) { if (m.eating) showMsg('Épp eszel'); else if (!eatDish()) showMsg('Még nincs kész étel'); return; }
  standUp();
}
// a panel sorai képernyő-koordinátában (nem skálázott): { x, y, w, h, headH, rowH, rows: [{ x, y, w, h, i }] }
// a hűtő-panel rácsa: felül a hűtő tartalma, alatta a kézben + szatyorban lévő étel, legalul a BEZÁR; minden elem egy nagy, koppintható ikon
function fridgeGrid(w, h) {
  const all = fridgeRows(fridgeSeed()).map((r, i) => ({ ...r, i })), F = all.filter(r => r.kind === 'take'), B = all.filter(r => r.kind === 'hand' || r.kind === 'put');
  const x = 8, y = 34, headH = 24, pw = Math.max(80, Math.min(348, w * 0.56)), close = 30, avail = h - y - 8 - 2 * headH - close;
  let c = 57, cols, nf, nb;
  for (; ; c--) { cols = Math.max(1, Math.floor((pw - 8) / c)); nf = Math.max(1, Math.ceil(F.length / cols)); nb = Math.max(1, Math.ceil(B.length / cols)); if ((nf + nb) * c <= avail || c <= 22) break; }
  const rows = [], y1 = y + headH, y2 = y1 + nf * c, put = (L, y0) => L.forEach((r, k) => rows.push({ x: x + 4 + (k % cols) * c, y: y0 + Math.floor(k / cols) * c, w: c, h: c, i: r.i }));
  put(F, y1); put(B, y2 + headH);
  const yc = y2 + headH + nb * c; rows.push({ x, y: yc, w: pw, h: close, i: all.length - 1 }); rows.sort((a, b) => a.i - b.i);
  return { x, y, w: pw, h: yc + close - y, headH, rowH: c, rows, cols, fridge: { y: y1, h: nf * c }, bag: { y: y2 + headH, h: nb * c } };
}
function menuLayout(w, h) {
  if (menuKind() === 'hut') return fridgeGrid(w, h);
  const seeds = menuKind() === 'mag' || menuKind() === 'szalon';   // a vetőmag- és szalon-menü sorai ujjnyi magasak (kép + szó)
  const n = menuKind() === 'lista' ? player.list.rows.length : menuKind() === 'iskola' ? 4 : menuKind() === 'szalon' ? SALON.length + 1 : seeds ? SEED_ROWS : menuKind() === 'gyar' ? myProducts().length + 1 : MENU_ROWS;
  const maxH = menuKind() === 'szalon' ? 42 : menuKind() === 'iskola' || menuKind() === 'lista' ? 42 : menuKind() === 'etterem' ? 34 : seeds ? 60 : menuKind() === 'gyar' ? 32 : 24;   // a gyári sorokban ikon is van: magasabbak
  const x = 8, y = 34, headH = menuKind() === 'iskola' ? 96 : seeds || menuKind() === 'lista' ? 28 : 18, pw = Math.max(80, Math.min(menuKind() === 'lista' && player.list.wide ? 310 : 230, w - 16));
  const rowH = Math.max(12, Math.min(maxH, (h - y - 8 - headH) / n));
  const rows = []; for (let i = 0; i < n; i++) rows.push({ x, y: y + headH + i * rowH, w: pw, h: rowH, i });
  return { x, y, w: pw, h: headH + n * rowH, headH, rowH, rows };
}
function menuTap(sx, sy) {                               // igaz, ha a koppintás a panelra esett (választ + megerősít)
  if (menuKind() === 'allat') return penTap(sx, sy);     // a kifutóban a dolgokra koppintunk
  if (menuKind() === 'sajat') return bizTap(sx, sy);     // a saját boltban a gombokra (ADR-0061)
  const M = menuLayout(W, H), row = M.rows.find(q => sx >= q.x && sx <= q.x + q.w && sy >= q.y && sy < q.y + q.h);
  if (!row) return menuKind() === 'hut' && inBox(M, sx, sy);   // a rács üres helye nem zárja be a hűtőt
  if (menuKind() === 'lista') player.list.sel = row.i; else if (menuKind() === 'iskola') { if (player.quiz) player.quiz.sel = row.i; } else if (menuKind() === 'szalon') player.salonSel = row.i; else if (menuKind() === 'mag') player.seedSel = row.i; else if (menuKind() === 'hut') player.fridgeSel = row.i; else (menuKind() === 'gyar' ? player.weave : player.meal).sel = row.i;
  menuConfirm(); return true;
}
function cleanCounts(o, kindMax, totalMax) {         // ismert étel, pozitív biztonságos egész darabszám, korlátokkal
  const out = {};
  let left = totalMax === undefined ? Infinity : totalMax;
  if (o && typeof o === 'object' && !Array.isArray(o)) for (const k of Object.keys(o)) {
    if (!isFood(k) || !Number.isSafeInteger(o[k]) || o[k] <= 0 || left <= 0) continue;
    const n = Math.min(o[k], kindMax, left); out[k] = n; left -= n;
  }
  return out;
}
// a tanya tömör mentési alakja (helyi mentés és fiók-szinkron): farm[id] → [[ágyás ×6], [[fed, ready] ×3]],
// ágyás = null | [növény-index a PLANT_KEYS-ben, t0, öntözve 0/1]; az időbélyeg egész mp-re kerekítve (kicsi marad a progress)
function packFarm(cap = FRIDGES_MAX) {
  const out = {}; let n = 0;
  for (const id of Object.keys(farm)) {
    const f = farm[id]; if (n >= cap || !/^\d+$/.test(id) || !f || !Array.isArray(f.plots) || !Array.isArray(f.animals)) continue;
    const plots = f.plots.slice(0, PLOT_COUNT).map(p => p && isPlant(p.crop) && Number.isFinite(p.t0) ? [PLANT_KEYS.indexOf(p.crop), Math.round(p.t0), p.watered ? 1 : 0] : null);
    const an = f.animals.slice(0, ANIMAL_COUNT).map(a => { const c = a && Number.isInteger(a.n) && a.n > 0 ? a.n % 3 : 0; return a && a.fed > 0 && Number.isFinite(a.fed) && Number.isFinite(a.ready) ? [Math.round(a.fed), Math.round(a.ready), c] : [0, 0, c]; });
    if (plots.some(Boolean) || an.some(a => a[0] > 0 || a[2] > 0)) { out[id] = [plots, an]; n++; }
  }
  return out;
}
function unpackFarm(o) {                              // tisztított betöltés: 6 ágyás, 3 állat, csak ismert növény, véges időbélyeg
  // a jövőbeli időbélyeg (visszaállított óra, másik eszköz órája) a mostanira vágódik: a termés és az etetés nem vész el
  for (const k of Object.keys(farm)) delete farm[k];
  if (!o || typeof o !== 'object' || Array.isArray(o)) return;
  const now = worldClock(), okT = t => Number.isFinite(t) && t >= 0;
  if (Number.isFinite(now)) farmClock = now;            // a betöltött időbélyegek már a mostani órához igazodnak: a farmNow() ne tolja el őket újra
  let n = 0;
  for (const id of Object.keys(o)) {
    const e = o[id];
    if (!/^\d+$/.test(id) || n >= FRIDGES_MAX || !Array.isArray(e) || !Array.isArray(e[0]) || !Array.isArray(e[1])) continue;
    const plots = Array.from({ length: PLOT_COUNT }, (_, i) => {
      const p = e[0][i]; if (!Array.isArray(p) || !Number.isInteger(p[0]) || p[0] < 0 || p[0] >= PLANT_KEYS.length || !okT(p[1]) || (p[2] !== 0 && p[2] !== 1)) return null;
      return { crop: PLANT_KEYS[p[0]], t0: Math.min(p[1], now), watered: p[2] === 1 };
    });
    const animals = Array.from({ length: ANIMAL_COUNT }, (_, i) => {
      const a = e[1][i], n = Array.isArray(a) && Number.isInteger(a[2]) && a[2] > 0 ? a[2] % 3 : 0; if (!Array.isArray(a) || !okT(a[0]) || !(a[0] > 0) || !okT(a[1])) return { fed: 0, ready: 0, n };
      const fed = Math.min(a[0], now); return { fed, ready: Math.max(fed, Math.min(a[1], fed + ANIMALS[i].every)), n };
    });
    farm[id] = { plots, animals }; n++;
  }
}
function applyEconomy(src) {                          // tisztított betöltés (helyi mentésből és a szerver állásából is): korlátos, csak ismert fajták
  src = src && typeof src === 'object' ? src : {}; closeCheat(); closeSzep(); closeNap(); closeFut();   // a nyitott szülői menü előbb zár: a félbehagyott beírás ne a betöltött állásba írjon
  player.money = START_MONEY; player.holding = ''; bagReset();
  for (const k of Object.keys(player.bag)) delete player.bag[k];
  for (const k of Object.keys(fridges)) delete fridges[k];
  for (const k of Object.keys(xmas)) delete xmas[k];
  const m = src.money; if (Number.isSafeInteger(m) && m >= 0) player.money = Math.min(m, MONEY_MAX);
  Object.assign(player.bag, cleanCounts(src.bag, BAG_KIND_MAX));
  const o = src.fridges;
  if (o && typeof o === 'object' && !Array.isArray(o)) {
    let n = 0;
    for (const id of Object.keys(o)) {
      if (!/^\d+$/.test(id) || n >= FRIDGES_MAX) continue;       // csak szám-azonosító (nincs „__proto__”)
      const c = cleanCounts(o[id], FRIDGE_MAX, FRIDGE_MAX); if (countSum(c)) { fridges[id] = c; n++; }
    }
  }
  if (isFood(src.hand)) player.holding = src.hand;
  unpackFarm(src.farm);
  applySacks(src.sacks);
  applyClothes(src.clothes);
  applyHomeDecor(src.home, src.decor);
  applySchool(src.school);
  applyLearn(src.learn);
  applyBank(src.bank);
  applyTura(src.tura);
  applyNap(src.nap); applyFut(src.fut);
  leaveBiz(); closeList(); applyBiz(src.shops);   // a nyitva maradt lista a régi állapothoz tartozna
  const x = src.xmas;
  if (x && typeof x === 'object' && !Array.isArray(x)) {
    let n = 0;
    for (const id of Object.keys(x)) {
      if (!/^\d+$/.test(id) || n >= FRIDGES_MAX || !Array.isArray(x[id])) continue;
      const ids = [...new Set(x[id].filter(v => Number.isInteger(v) && v >= 0 && v < ORN_COUNT))].sort();
      if (ids.length) { xmas[id] = ids; n++; }
    }
  }
}
function loadEconomy() {
  const get = k => { try { return (typeof localStorage !== 'undefined' && localStorage.getItem(k)) || null; } catch (e) { return null; } };
  const parse = k => { try { return JSON.parse(get(k)); } catch (e) { return null; } };   // sérült: alapérték
  applyEconomy({ money: parse(WALLET_KEY), bag: parse(BAG_KEY), fridges: parse(FRIDGE_KEY), hand: parse(HAND_KEY), xmas: parse(XMAS_KEY), farm: parse(FARM_KEY), sacks: parse(SACKS_KEY), clothes: parse(CLOTHES_KEY), home: parse(HOME_KEY), decor: parse(DECOR_KEY), school: parse(SCHOOL_KEY), shops: parse(SHOPS_KEY), learn: parse(LEARN_KEY), bank: parse(BANK_KEY), tura: parse(TURA_KEY), nap: parse(NAP_KEY), fut: parse(FUT_KEY) });
}
function saveEconomy() {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(WALLET_KEY, JSON.stringify(player.money));
    localStorage.setItem(BAG_KEY, JSON.stringify(player.bag));
    localStorage.setItem(FRIDGE_KEY, JSON.stringify(fridges));
    localStorage.setItem(XMAS_KEY, JSON.stringify(xmas));
    localStorage.setItem(FARM_KEY, JSON.stringify(packFarm()));
    localStorage.setItem(SACKS_KEY, JSON.stringify(packSacks()));
    localStorage.setItem(CLOTHES_KEY, JSON.stringify(packClothes()));
    localStorage.setItem(HOME_KEY, JSON.stringify(home.seed));
    localStorage.setItem(SCHOOL_KEY, JSON.stringify(school.stars));
    localStorage.setItem(LEARN_KEY, JSON.stringify(packLearn()));
    localStorage.setItem(BANK_KEY, JSON.stringify(packBank()));
    localStorage.setItem(TURA_KEY, JSON.stringify(packTura()));
    localStorage.setItem(NAP_KEY, JSON.stringify(packNap()));
    localStorage.setItem(FUT_KEY, JSON.stringify(packFut()));
    localStorage.setItem(SHOPS_KEY, JSON.stringify(packBiz()));
    localStorage.setItem(DECOR_KEY, JSON.stringify(packDecor()));
    localStorage.setItem(HAND_KEY, JSON.stringify(isFood(player.holding) ? player.holding : ''));   // két lapon az utolsó mentés nyer
  } catch (e) { /* a mentés nem kritikus */ }
  acctMarkDirty();                                    // belépve: a változás a szerverre is megy (késleltetve)
}
const keys = Object.create(null);
window.addEventListener('keydown', e => {
  if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;   // az űrlapba gépelt betű nem játékparancs
  if (futOpen() ? futKey(e) : napOpen() ? napKey(e) : szepOpen() ? szepKey(e) : cheatOpen() ? cheatKey(e) : bagOpen() ? bagKey(e) : helpKey(e) || bagKey(e) || cheatKey(e) || szepKey(e) || napKey(e) || futKey(e)) return;   // a súgó (H / Esc) és a táska (B / Esc); nyitva minden más parancs áll
  if ((e.key === 'm' || e.key === 'M') && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) { if (mapOpen) closeMap(); else openMap(); return; }
  if (e.key === 'Escape' && (player.pen || player.shop) && !mapOpen) { if (player.shop) soundPlay('ajto'); leavePen(); leaveBiz(); return; }   // Esc: ki a kifutóból / a saját boltból
  if ((e.key === 'n' || e.key === 'N') && player.shop && !mapOpen && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) { soundSet(!snd.on); return; }   // a boltban: hang ki / be
  if (mapOpen) { if (e.key === 'Escape') closeMap(); return; }   // nyitott térképnél nincs más parancs
  if ((e.key === 'e' || e.key === 'E') && !keys._e && !e.repeat) { keys._e = true; onUse(); }
  if ((e.key === 't' || e.key === 'T') && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) toggleTimeFreeze();   // a Cmd/Ctrl+T a böngészőé
  if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && menuActive()) { if (e.repeat) { if (e.preventDefault) e.preventDefault(); keys[e.key] = true; return; }   // a lenyomva tartott nyíl nem lép
     menuNav(e.key === 'ArrowUp' ? -1 : 1); if (e.preventDefault) e.preventDefault(); }   // étteremben ülve a nyíl a menüt váltja
  if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !e.repeat && (menuKind() === 'hut' || menuKind() === 'allat' || menuKind() === 'sajat')) menuNavSide(e.key === 'ArrowLeft' ? -1 : 1);
  if ((e.key === 'v' || e.key === 'V') && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) toggleRideView();   // utazás közben: belső nézet / felülnézet (ADR-0051)
  keys[e.key] = true;
});
function releaseKeys() { cheatHold = null; for (const k of Object.keys(keys)) delete keys[k]; rideView.drag = null; }   // elveszett fókusz: ne ragadjon be a lenyomott billentyű (és az _e sem)
window.addEventListener('blur', releaseKeys);
if (typeof document !== 'undefined' && document.addEventListener) document.addEventListener('visibilitychange', () => { if (document.hidden) releaseKeys(); beatRest(); });
window.addEventListener('keyup', e => { if (e.key === 'e' || e.key === 'E') keys._e = false; keys[e.key] = false; });

// ===== Koppintásos mozgás (ADR-0016) =====
// A koppintás pontja a cél; a gyalogos/jármű a findPath útpontjait követi. Nyíl lenyomása, megérkezés,
// elakadás (1,5 mp alatt < 20 px), házba lépés és jármű be-/kiszállás törli a célt.
const nav = { goal: null, pts: [], indoor: false, refX: 0, refY: 0, refT: 0, mark: 0, bestD: Infinity, bestT: 0 };
function navSet(goal, pts, indoor = false) {
  nav.goal = goal; nav.pts = pts.slice(); nav.indoor = indoor; nav.mark = time;
  nav.refX = indoor ? player.ix : player.x; nav.refY = indoor ? player.iy : player.y; nav.refT = 0;
  nav.bestD = Infinity; nav.bestT = 0; nav.town = null;
}
function navClear() { nav.goal = null; nav.pts = []; nav.indoor = false; nav.town = null; }
function anyArrow() { return !!(keys.ArrowLeft || keys.ArrowRight || keys.ArrowUp || keys.ArrowDown); }
function navStuck(dt, x, y) {                          // 1,5 mp alatt alig mozdult → elakadt
  nav.refT += dt;
  if (nav.refT < 1.5) return false;
  if (Math.hypot(x - nav.refX, y - nav.refY) < 20) return true;
  nav.refX = x; nav.refY = y; nav.refT = 0; return false;
}
// gyalog: a következő haladási irány (normált) vagy null (nincs/megérkezett/elakadt → a cél törlődik)
function navStepFoot(dt) {
  if (!nav.goal || nav.indoor) return null;
  if (anyArrow()) { navClear(); return null; }
  while (nav.pts.length && Math.hypot(nav.pts[0].x - player.x, nav.pts[0].y - player.y) <= (nav.pts.length > 1 ? 10 : 8)) nav.pts.shift();
  if (!nav.pts.length) { navClear(); return null; }
  if (navStuck(dt, player.x, player.y) && !navRetry()) { navClear(); return null; }
  const p = nav.pts[0], dx = p.x - player.x, dy = p.y - player.y, d = Math.hypot(dx, dy) || 1;
  return { x: dx / d, y: dy / d };
}
// a képernyőpont világ-pontja a talajon: a worldToScreen inverze
function screenToWorld(sx, sy) {
  const c = iso(player.x, player.y, 0);
  const px = sx - W / 2 + c.x, py = sy - H / 2 + c.y;
  return { x: px / (2 * ISO_X) + py / (2 * ISO_Y), y: py / (2 * ISO_Y) - px / (2 * ISO_X) };
}
// koppintás = rövid, kis mozgású érintés (a húzás/nagyítás/mozgatás nem az)
function isTap(down, up) { return Math.hypot(up.x - down.x, up.y - down.y) < 10 && up.t - down.t < 400; }
function handleTap(sx, sy) {
  if (bagTap(sx, sy)) return;                            // a táskagomb
  if (!mapOpen && rideTap(sx, sy)) return;               // a nézetváltó gomb
  if (player.ride && !mapOpen) {                         // a HUD-gombok utazás közben is élnek
    if (timeButtonHit(sx, sy)) toggleTimeFreeze(); else if (inBox(miniMapBox(), sx, sy)) openMap();
    return;
  }                                                     // utazás közben a koppintás nem mozgat (leszállni az E-gombbal lehet)
  if (mapOpen) { mapTap(sx, sy); return; }             // nyitott térképnél minden koppintás a térképé
  if (szepTap(sx, sy) || napTap(sx, sy) || futTap(sx, sy)) return;                           // a 🎨 gomb a BOLTSOR csarnokában (ADR-0069)
  if (player.shop && player.inHouse) { menuTap(sx, sy); return; }   // a saját boltban csak a gombjai élnek
  if (player.inHouse) {                                  // szobában: lapos koordináta, a falakon belülre szorítva
    if (!menuActive() && salePosterTap(sx, sy)) return;  // akciós plakát (a térkép-gomb helyére is lóghat: a látható plakát nyer)
    if (inBox(houseMapBox(), sx, sy)) { openMap(); return; }   // a 🗺️ gomb (csak megnézni)
    if (basketHud && !player.list && player.inHouse.room && player.inHouse.room.shop && inBox(basketHud, sx, sy)) { openBasket(); return; }   // a kosár a képernyő alján: megnyílik
    if (menuActive() && menuTap(sx, sy)) return;         // étteremben ülve a menüsor koppintása
    if (player.inBed || player.sitting != null) return;  // alvás/ülés közben nincs mozgás
    const r = player.inHouse, V = roomView(r), ox = V.cx - r.rw / 2, oy = V.cy - r.rh / 2;     // ugyanaz, mint a drawInterior-ban
    const k = V.k, lx = V.cx + (sx - V.cx) / k, ly = V.cy + (sy - V.cy) / k;
    navSet({ x: Math.max(16, Math.min(r.rw - 16, lx - ox)), y: Math.max(16, Math.min(r.rh - 16, ly - oy)) }, [], true);
    return;
  }
  if (menuActive() && menuTap(sx, sy)) return;           // kint a vetőmag-menü sora
  if (timeButtonHit(sx, sy)) { toggleTimeFreeze(); return; }   // a HUD-gomb koppintása nem mozgás
  if (inBox(miniMapBox(), sx, sy) && !player.inHouse) { openMap(); return; }      // a kis térkép a térkép gombja
  let goal = screenToWorld(sx, sy);
  if (player.riding && player.riding.kind === 'csonak') {   // csónak: a cél a vízre vágva, egyenesen (nincs A*; a part mentén csúszik)
    goal = player.riding.ped ? clampToBay(goal.x, goal.y) : clampToWater(goal.x, goal.y, player.riding);
    if (goal) navSet(goal, [goal]); else navClear();
    return;
  }
  goal = clampToIsland(goal.x, goal.y);                // a tengerre koppintva: a part legközelebbi pontja
  const clear = player.riding ? CLEAR_VEH : CLEAR_FOOT;
  navSet(goal, findPath(player.x, player.y, goal.x, goal.y, clear) || [goal]);   // nincs út / túl messze → egyenes
}
function drawNavMark() {                                 // gyűrű a célponton (lapított az izo miatt)
  if (!nav.goal || nav.indoor) return;
  const [sx, sy] = worldToScreen(nav.goal.x, nav.goal.y), k = 1 + 0.15 * Math.sin((time - nav.mark) * 6);
  ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.beginPath(); ctx.ellipse(sx, sy, 16 * k, 8 * k, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(47,111,208,.95)'; ctx.beginPath(); ctx.ellipse(sx, sy, 10 * k, 5 * k, 0, 0, Math.PI * 2); ctx.stroke();
}
// az érintések követése pointerId szerint: az elsődleges ujj lenyomása mindig tiszta lappal indul
// (egy elveszett pointerup nem némíthatja el végleg a koppintást); 2+ ujj = nem koppintás
const REST_T = 600;                                      // ennyi ms után egy lent hagyott ujj már csak pihen (a tabletet tartó kéz): mellette lehet koppintani
function makeTapTracker() {
  const active = new Set(); let first = null, multi = false;
  return {
    down(p) { if (p.primary || (first && p.t - first.t > REST_T)) { active.clear(); multi = false; } active.add(p.id); if (active.size > 1) multi = true; else first = p; },
    up(p) {
      active.delete(p.id);
      const tap = (!multi && first && first.id === p.id && isTap(first, p)) ? p : null;
      if (!active.size) { first = null; multi = false; }
      return tap;
    },
    cancel() { active.clear(); first = null; multi = false; },
  };
}
// a saját boltban a gombok ujjanként működnek: ha a lenyomás és a felengedés ugyanazon a gombon van, az nyomás – akármilyen hosszú, akkor is, ha az ujj közben csúszik,
// vagy egy másik ujj a képernyőn pihen (kisgyerek, tablet)
function makeShopTaps() {
  const D = new Map(), lost = (d, why) => { tapNote(`${d.hit || 'mellé'} ${Math.round(d.x)},${Math.round(d.y)} ${why}`); return true; }, at = (p) => { const i = bizHit(p.x, p.y), L = bizOpts(player.shop); return i < 0 ? '' : L[i] || '#' + (i - L.length); };   // a gomb kulcsa (nem a sorszáma): ha közben más gomb került az ujj alá, az nem nyomódik meg; '#0' = KI, '#1' = 🔊, '#2' = 🎨
  return {
    down(p) { if (p.primary) D.clear(); D.delete(p.id); if (player.shop && !mapOpen) D.set(p.id, { s: player.shop, hit: at(p), x: p.x, y: p.y }); },
    up(p) {                                              // igaz, ha a bolté volt az érintés
      const d = D.get(p.id); if (!d) return false; D.delete(p.id); if (d.s !== player.shop || mapOpen) return lost(d, 'közben bezárt');
      if (at(p) !== d.hit || (!d.hit && Math.hypot(p.x - d.x, p.y - d.y) >= 24)) return lost(d, `elcsúszott → ${at(p) || 'mellé'}`); if (d.hit) D.clear();   // egy nyomás után a még lent lévő ujjak felemelése már nem választ
      handleTap(p.x, p.y); return true;
    },
    forget() { D.clear(); },
    cancel(id) { const d = D.get(id); if (d) lost(d, 'a böngésző elvette'); D.delete(id); },
  };
}
if (typeof canvas.addEventListener === 'function') {     // a vásznon; a kamu böngészőben nincs
  const tracker = makeTapTracker(), shopTaps = makeShopTaps();
  const pos = e => { const r = canvas.getBoundingClientRect ? canvas.getBoundingClientRect() : { left: 0, top: 0 }; return { id: e.pointerId, primary: e.isPrimary, x: e.clientX - r.left, y: e.clientY - r.top, t: e.timeStamp > 0 ? e.timeStamp : performance.now() }; };   // az esemény saját ideje: lassú gépen a késve feldolgozott koppintás ne tűnjön hosszúnak
  let mouseIn = false, curT = 0;                         // az egér a táskagombon nyomódott-e le; a mutató rejtve van, mozgatáskor rövid időre előjön (a BOLTSOR-on, ahol kattintani is lehet, ott marad)
  const onBag = p => !mapOpen && (player.shop ? bizHit(p.x, p.y) >= 0 || playFree(player.shop) || szepOn(szepLook(player.shop.id), 'cica') : (szepHall() && (inBox(szepBtn(), p.x, p.y) || inBox(napBtn(), p.x, p.y) || inBox(futBtn(), p.x, p.y))) || (!!bagBox && inBox(bagBox, p.x, p.y)));   // a táskagomb, a saját boltban a gombok
  canvas.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse' || !canvas.style || mapOpen || player.ride) return;   // a térkép és az utazás maga állítja a mutatót
    canvas.style.cursor = onBag(pos(e)) ? 'pointer' : 'default';
    const hide = () => { if (player.shop || szepHall()) curT = setTimeout(hide, 2500); else if (!mapOpen && canvas.style.cursor !== 'grab') canvas.style.cursor = ''; }; clearTimeout(curT); curT = setTimeout(hide, 2500);
  });
  canvas.addEventListener('pointerdown', () => { beat(); }, true);   // érintéskor az óra biztosan a mostani időt mutassa
  canvas.addEventListener('contextrestored', () => { health.lost++; resize(); });   // kevés memóriánál a böngésző eldobhatja a vásznat
  canvas.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse') { const p = pos(e); tracker.down(p); shopTaps.down(p); } else mouseIn = e.button === 0 && onBag(pos(e)); });
  canvas.addEventListener('pointerup', e => {
    if (e.pointerType === 'mouse') { const p = pos(e); if (mapOpen) mapTap(p.x, p.y); else if (mouseIn && onBag(p)) { if (player.shop) bizTap(p.x, p.y); else if (!szepTap(p.x, p.y) && !napTap(p.x, p.y) && !futTap(p.x, p.y)) bagTap(p.x, p.y); } mouseIn = false; return; }   // az egér csak a nyitott térképen és a táskagombon él
    const p = pos(e), tap = tracker.up(p); if (shopTaps.up(p)) { goFullscreenOnce(); return; }
    if (tap) { handleTap(tap.x, tap.y); goFullscreenOnce(); }
  });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());   // a hosszú nyomást a böngésző menüje ne vegye el (pointercancel)
  if (typeof document.addEventListener === 'function') for (const k of Object.keys(rawN)) document.addEventListener(k, (e) => { if (!player.shop) return; rawN[k]++; if (e.target !== canvas) rawN.más++; if (k === 'pointerdown') rawLate = Math.max(0, Math.round(performance.now() - e.timeStamp)); }, { capture: true, passive: true });
  if (typeof window.addEventListener === 'function') window.addEventListener('error', (e) => healthErr(e.error || e.message));
  // tartalék út a boltban: ha egy érintésről nem jött pointerup (csak touchend), azt is nyomásnak vesszük
  const touchPos = (e) => { const t = e.changedTouches && e.changedTouches[0], r = canvas.getBoundingClientRect ? canvas.getBoundingClientRect() : { left: 0, top: 0 }; return t ? { id: 't', primary: false, x: t.clientX - r.left, y: t.clientY - r.top, t: e.timeStamp } : null; };
  let upAt = -1e9, startAt = 0, spare = null; const spareTaps = makeShopTaps(); canvas.addEventListener('pointerup', () => { upAt = performance.now(); }, true);
  canvas.addEventListener('touchstart', (e) => { spare = player.shop && e.touches && e.touches.length === 1 ? touchPos(e) : null; startAt = performance.now(); if (spare) spareTaps.down(spare); }, { passive: true });
  canvas.addEventListener('touchend', (e) => { const p = touchPos(e), from = startAt; if (!spare || !p) return; spare = null; setTimeout(() => { if (startAt !== from) return; if (upAt >= from) spareTaps.forget(); else {   // közben új érintés jött: ez a régi már nem számít
     tapNote('tartalék út:'); spareTaps.up(p); } }, 60); }, { passive: true });
  canvas.addEventListener('pointercancel', (e) => { tracker.cancel(); shopTaps.cancel(e.pointerId); });
  hairBind(canvas, pos);                                // fodrászat: a szerszám követi az ujjat / az egeret
  cheatBind(canvas, pos);                               // a rejtett szülői menü: a kis térkép / a BOLTSOR felirat nyomva tartása
  rideBind(canvas, pos);                                // húzás: körülnézés a járműből
}

function updatePlayer(dt) {
  if (player.ride) { if (rideViewOn() ? keys.ArrowUp || keys.ArrowDown : anyArrow()) showMsg('UTAZOL – LESZÁLLNI A MEGÁLLÓNÁL LEHET (E)', 1.5); return; }   // utazás közben a jármű visz (ADR-0040)
  if (player.riding || player.inHouse) return;        // vezetés közben / házban nem gyalogos
  if (player.lounge != null) { if (anyArrow() || nav.goal) getUp(); else return; }   // napozás: mozdulatra felkel
  if (player.bounce != null) { if (anyArrow() || nav.goal) endBounce(); else return; }   // ugrálóvár: mozdulatra leszáll
  if (player.list) { if (keys.ArrowLeft || keys.ArrowRight || nav.goal) closeList(); else return; }   // a panelnél áll a játékos
  if (player.seedPlot != null && player.seedYard != null) { if (keys.ArrowLeft || keys.ArrowRight || nav.goal) closeSeedMenu(); else return; }   // a vetőmag-menünél áll a játékos (fel/le a menüt lépteti)
  let dx = 0, dy = 0;
  if (keys.ArrowLeft) dx -= 1;
  if (keys.ArrowRight) dx += 1;
  if (keys.ArrowUp) dy -= 1;
  if (keys.ArrowDown) dy += 1;
  if (dx || dy) {
    if (nav.goal) navClear();                        // a nyíl mindig felülírja a koppintásos célt
    const w = screenToWorldDir(dx, dy);              // a nyilak a képernyőhöz igazodnak
    player.x += w.x * SPEED * dt;
    player.y += w.y * SPEED * dt;
    player.a = Math.atan2(w.y, w.x);
  } else {
    const d = navStepFoot(dt);                       // koppintásos cél: az útvonalon haladunk
    if (d) { player.x += d.x * SPEED * dt; player.y += d.y * SPEED * dt; player.a = Math.atan2(d.y, d.x); }
  }
  if (!player.inHouse && !player.riding) { collideHouses(player, 12); collideTrees(player, 10); collideTerrain(player, 10); collideSnowmen(player, 10); collideCoast(player); }
}

// ===== Közös járműfizika (autó + ló), irányított – ADR-0004 =====
const VEH = {
  auto: { accel: 420, max: 520, turn: 2.6, friction: 1.4 },
  lo:   { accel: 520, max: 380, turn: 3.4, friction: 2.2 },
  csonak: { accel: 160, max: 170, turn: 1.9, friction: 1.0 },   // evezős csónak: az autó ~⅓-a, lomhán fordul
};
// input: { fwd: -1..1 (gyorsít/fékez-hátramenet), turn: -1..1 (bal/jobb) }
function updateVehiclePhysics(v, input, dt) {
  const k = VEH[v.kind] || VEH.auto;
  v.speed += input.fwd * k.accel * dt;
  v.speed -= Math.sign(v.speed) * k.friction * dt * 60;          // súrlódás (bemenet nélkül is lassít)
  if (Math.abs(v.speed) < 2 && input.fwd === 0) v.speed = 0;
  v.speed = Math.max(-k.max * 0.4, Math.min(k.max, v.speed));    // hátramenet lassabb
  if (Math.abs(v.speed) > 1) v.angle += input.turn * k.turn * dt * (v.speed >= 0 ? 1 : -1);
  if (v.kind === 'csonak') { (v.ped ? movePedal : moveBoat)(v, Math.cos(v.angle) * v.speed * dt, Math.sin(v.angle) * v.speed * dt, dt); v.a = v.angle; return; }
  v.x += Math.cos(v.angle) * v.speed * dt;
  v.y += Math.sin(v.angle) * v.speed * dt;
  v.a = v.angle;
  collideHouses(v, 14);
  collideTrees(v, 12);
  collideTerrain(v, 14);
  collideCoast(v, dt);
}

// ===== Csónak: csak a vízben mozoghat (a tó-körök uniója, World.inWater) =====
// A lépést BOAT_STEP-es részlépésekre bontjuk (nagy dt / sebesség mellett sem ugorhat át a parton); ha a részlépés kivinne
// a vízből, a part (a legközelebbi határú tó-kör) érintője mentén csúszik, és ha az sem megy, megáll; parton a sebesség csökken.
const BOAT_WATER = 22;           // a csónak közepe ennyire marad a víz szélén belül
const BOAT_STEP = 6;             // részlépés (px)
const BOAT_ENTER = 120;          // a partról ennyiről lehet beszállni (a csónak TESTÉTŐL mérve, vehicleReach)
const BOAT_LAND = BOAT_ENTER - 10;   // kiszálláskor a partra ennél közelebb (a test szélétől) kell kerülni: így onnan mindig újra beszállhatsz
const BOAT_EXIT = BOAT_LAND + 34;    // a part-keresés sugara a csónak közepétől (BOAT_LAND + a test fél-hossza)
function boatEdgeCircle(x, y) {  // a pontot tartalmazó tó-körök közül az, amelyiknek a széle a legközelebb van
  let best = null, bd = Infinity;
  for (const c of World.circlesIn(x, y, 0)) {
    if (c.kind !== 'to') continue;
    const d = c.r - Math.hypot(x - c.x, y - c.y);
    if (d >= 0 && d < bd) { bd = d; best = c; }
  }
  return best;
}
function moveBoat(v, dx, dy, dt) {
  const d = Math.hypot(dx, dy); if (!(d > 0)) return;
  const n = Math.min(400, Math.ceil(d / BOAT_STEP)), sx = dx / n, sy = dy / n;
  let hit = false, stuck = false;
  for (let i = 0; i < n; i++) {
    if (World.inWater(v.x + sx, v.y + sy, BOAT_WATER)) { v.x += sx; v.y += sy; continue; }
    hit = true;
    const c = boatEdgeCircle(v.x, v.y); if (!c) { stuck = true; break; }
    const cd = Math.hypot(v.x - c.x, v.y - c.y) || 1, nx = (v.x - c.x) / cd, ny = (v.y - c.y) / cd;
    const out = sx * nx + sy * ny, tx = out > 0 ? sx - out * nx : sx, ty = out > 0 ? sy - out * ny : sy;   // a kifelé mutató rész nélkül
    let qx = v.x + tx, qy = v.y + ty;
    const qd = Math.hypot(qx - c.x, qy - c.y), rr = c.r - BOAT_WATER - 0.01;   // az érintő kifelé ível: vissza a kör ívére
    if (qd > rr && qd > 0) { qx = c.x + (qx - c.x) * rr / qd; qy = c.y + (qy - c.y) * rr / qd; }
    if ((tx || ty) && World.inWater(qx, qy, BOAT_WATER)) { v.x = qx; v.y = qy; } else { stuck = true; break; }
  }
  if (stuck) v.speed *= 0.5;                                     // szemből a partnak: megáll
  else if (hit) v.speed *= Math.max(0, 1 - 1.2 * (dt > 0 ? dt : 0));   // a part mentén csúszva lassul
}
// a csónak tava: a csónakot tartalmazó (vagy ahhoz legközelebbi) tó-kör és a vele (áttételesen) átfedő tó-körök
function boatLake(from) {
  const all = World.circlesIn(from.x, from.y, 4000).filter((c) => c.kind === 'to');
  let seed = null, sd = Infinity;
  for (const c of all) { const d = Math.hypot(from.x - c.x, from.y - c.y) - c.r; if (d < sd) { sd = d; seed = c; } }
  if (!seed) return [];
  const lake = [seed], seen = new Set([seed]);
  for (let i = 0; i < lake.length; i++) for (const c of all) {
    if (!seen.has(c) && Math.hypot(lake[i].x - c.x, lake[i].y - c.y) < lake[i].r + c.r) { seen.add(c); lake.push(c); }
  }
  return lake;
}
// a (x,y)-hoz legközelebbi vízbeli pont (a csónak koppintásos céljához): ha vízben van, önmaga; különben a legközelebbi
// tó-kör felé húzva, a víz széle + BOAT_WATER-en belülre. A `from` (a csónak helye) megadva csak a csónak SAJÁT tavának
// körei jöhetnek szóba (a szomszéd tóba nem lehet átvinni a csónakot)
function clampToWater(x, y, from) {
  const lake = from ? boatLake(from) : null;
  if (!lake && World.inWater(x, y, BOAT_WATER + 2)) return { x, y };
  if (lake && lake.some((c) => Math.hypot(x - c.x, y - c.y) < c.r) && World.inWater(x, y, BOAT_WATER + 2)) return { x, y };
  let best = null, bd = Infinity;
  for (const c of lake || World.circlesIn(x, y, 4000)) {
    if (c.kind !== 'to' || c.r <= BOAT_WATER + 4) continue;
    const dd = Math.hypot(x - c.x, y - c.y), rr = c.r - BOAT_WATER - 4, gap = dd - rr;
    if (gap < bd) { bd = gap; const k = dd > 0 ? rr / dd : 0; best = { x: c.x + (x - c.x) * k, y: c.y + (y - c.y) * k }; }
  }
  return best;
}
let hudMsg = { text: '', until: 0 };   // rövid szöveges jelzés a képernyő tetején (pl. „Menj a partra a kiszálláshoz”)
function showMsg(text, secs = 2.5) { hudMsg = { text, until: time + secs }; }

const ENTER_RANGE = 34;          // a jármű TESTÉNEK széléhez mért távolság, ennyin belül lehet be-/felszállni
// a jármű alapterülete (a rajzolt test fél-hossza/fél-szélessége; a ló fejét-farkát is belefoglalja)
const VEH_BODY = { auto: { hl: 60, hw: 30 }, lo: { hl: 80, hw: 20 }, csonak: { hl: 34, hw: 14 } };
// a (x,y) pont távolsága a jármű (elforgatott) téglalap-testétől; a testen belül 0.
// A középponttól mérni nem jó: a ló 104 px hosszú, a feje a középtől ~94 px-re van.
function vehicleReach(v, x, y) {
  const b = VEH_BODY[v.kind] || VEH_BODY.auto, ang = v.a != null ? v.a : v.angle || 0, c = Math.cos(ang), sn = Math.sin(ang);
  const dx = x - v.x, dy = y - v.y;
  const lx = dx * c + dy * sn, ly = -dx * sn + dy * c;          // a jármű saját koordinátái
  return Math.hypot(Math.max(Math.abs(lx) - b.hl, 0), Math.max(Math.abs(ly) - b.hw, 0));
}

// ===== Járművek, forgalom (traffic.js) rajz/ütközés, belépés a házba (enterHouse/leaveHouse), az E (onUse), a belső tér frissítése =====
// A szimuláció a traffic.js-ben (tiszta, determinisztikus); itt csak léptetjük, rajzoljuk, és ütköztetjük a játékossal.
// A forgalmi autók NEM akadályok az útkeresőnek (mozognak; nincsenek a collectObstacles-ban), de tömörek: a játékos
// járműve / a gyalogos kitolódik a testükből (checkTrafficHits). Lassú érintkezésnél a forgalmi autó enged (ő tolódik).
// Az álló járművek (parkoló helyek + mozgatottak) a forgalomnak akadályok (view.obstacles; a játékos járművét a traffic.js
// maga veszi figyelembe): kikerüli vagy megáll mögöttük, BLOCK_FADE mp után eltűnik (itt elhalványul).
let traffic = typeof Traffic !== 'undefined' ? Traffic.create(World) : null;
const RIDE_CAR_R = 2400, RIDE_CARS = 24;   // utazás közben, belső nézetben a forgalom sugara és autóinak száma
const TRAFFIC_PAD = 200;           // a képernyő sarkán túli ráhagyás (világ-px) a forgalom nézet-sugarához
const TRAFFIC_FADE = 0.6;          // ha egy autó a képernyőn belül tűnik el (zsákutca vége), ennyi mp alatt elhalványul
const TRAFFIC_COOLDOWN = 1.0;      // ugyanazzal az autóval ennyi mp-en belül nem számolunk újabb ütközést (lassítás / rázkódás)
const TRAFFIC_PUSH = 20;           // a meglökött forgalmi autó eltolása (px; a traffic.js korlátozza és elhalasztja)
const TRAFFIC_NUDGE = 2;           // lassú érintkezésnél a játékos járműve legfeljebb ennyit tolódik (a többit a forgalmi autó)
const TRAFFIC_OBS_EVERY = 0.5;     // az álló járművek (akadályok) listáját ennyi mp-enként / elmozdulásnál számoljuk újra
let trafficObs = { age: Infinity, x: 0, y: 0, r: 0, ver: -1, rid: null, list: [] };
const trafficSeen = new Map();     // id → az előző lépés utáni helyzet (az eltűnés észleléséhez)
const trafficGhosts = [];          // [{ id, x, y, a, speed, model, color, t }] – elhalványuló, nem tömör autók
const trafficHits = new Map();     // autó id → az utolsó számolt ütközés ideje (trafficClock)
let trafficClock = 0;
// a forgalom nézet-sugara: a képernyő sarkának világ-távolsága + ráhagyás (a viewRadius ~2,5× nagyobb a látottnál – azzal a
// spawn túl messze lenne, és alig látszana autó); legfeljebb a viewRadius
function trafficViewR() {
  const u = W / (2 * ISO_X), v = H / (2 * ISO_Y);
  return Math.max(rideViewOn() ? RIDE_CAR_R : 0, Math.min(viewRadius(), Math.sqrt((u * u + v * v) / 2) + TRAFFIC_PAD));   // a buszból / vonatból messzebbre látni: ott se tűnjön el autó a szem elől (ADR-0054)
}
function resetTraffic() {
  traffic = typeof Traffic !== 'undefined' ? Traffic.create(World) : null;
  trafficSeen.clear(); trafficGhosts.length = 0; trafficHits.clear(); trafficObs.age = Infinity;
}
// az álló járművek a forgalom körül ({ id, x, y, a, hl, hw }): a parkoló helyek és a mozgatott járművek, a játékos épp
// használt járműve nélkül; gyorsítótárazva (a vehicleSlotsIn nagy sugárral drága)
function trafficObstacles(rr, dt) {
  const o = trafficObs, rid = player.riding ? player.riding.id : null;
  o.age += dt;
  if (o.age < TRAFFIC_OBS_EVERY && o.ver === vehiclesVer && o.rid === rid && o.r === rr && Math.hypot(player.x - o.x, player.y - o.y) < rr * 0.1) return o.list;
  const R = rr * Traffic.C.DESPAWN_R_FACTOR + Traffic.C.LOOK + 150, list = [];
  for (const v of vehiclesIn(player.x, player.y, R, true)) {   // a csónakok a vízben: a forgalomnak nem akadályok
    if (rid != null && v.id === rid) continue;
    const b = VEH_BODY[v.kind] || VEH_BODY.auto;
    list.push({ id: v.id, x: v.x, y: v.y, a: v.a, hl: b.hl, hw: b.hw });
  }
  Object.assign(o, { age: 0, x: player.x, y: player.y, r: rr, ver: vehiclesVer, rid, list });
  return list;
}
function updateTraffic(dt) {
  if (!traffic || player.inHouse || !(dt > 0)) return;  // házban nincs forgalom-lépés
  const v = player.riding, rr = trafficViewR();
  traffic.step(dt, worldClock(), { x: player.x, y: player.y, r: rr, max: rideViewOn() ? RIDE_CARS : 0, obstacles: trafficObstacles(rr, dt),
    player: { x: player.x, y: player.y, riding: v ? { x: v.x, y: v.y, a: v.a, speed: v.speed, kind: v.kind } : null, inHouse: player.ride ? true : null } });   // a busz/vonat utasa nem gyalogos: a forgalom nem fékez előtte
  // a képernyőn belül eltűnő autó (az út vége csatlakozás nélkül) nem „pukkan” el: továbbgurulva elhalványul
  for (let i = trafficGhosts.length - 1; i >= 0; i--) {
    const g = trafficGhosts[i];
    g.t -= dt; g.x += Math.cos(g.a) * g.speed * dt; g.y += Math.sin(g.a) * g.speed * dt;
    if (g.t <= 0) trafficGhosts.splice(i, 1);
  }
  const now = new Set();
  for (const c of traffic.cars) now.add(c.id);
  for (const [id, s] of trafficSeen) if (!now.has(id) && Math.hypot(s.x - player.x, s.y - player.y) < rr && trafficGhosts.length < 8) trafficGhosts.push({ ...s, id, t: TRAFFIC_FADE });
  trafficSeen.clear();
  for (const c of traffic.cars) trafficSeen.set(c.id, { x: c.x, y: c.y, a: c.a, speed: c.speed, model: c.model, color: c.color });
}
// két elforgatott téglalap (SAT): null, ha nem metszik egymást; különben a legkisebb kitolás { nx, ny, d } (a-t ennyivel
// kell n irányba tolni, hogy szétváljanak)
function obbPush(ax, ay, aa, ahl, ahw, bx, by, ba, bhl, bhw) {
  const ca = Math.cos(aa), sa = Math.sin(aa), cb = Math.cos(ba), sb = Math.sin(ba);
  const axes = [[ca, sa], [-sa, ca], [cb, sb], [-sb, cb]], dx = bx - ax, dy = by - ay;
  let best = null;
  for (const [nx, ny] of axes) {
    const ra = ahl * Math.abs(ca * nx + sa * ny) + ahw * Math.abs(-sa * nx + ca * ny);
    const rb = bhl * Math.abs(cb * nx + sb * ny) + bhw * Math.abs(-sb * nx + cb * ny);
    const p = dx * nx + dy * ny, o = ra + rb - Math.abs(p);
    if (o <= 0) return null;
    if (!best || o < best.d) best = { nx: p > 0 ? -nx : nx, ny: p > 0 ? -ny : ny, d: o };
  }
  return best;
}
function checkTrafficHits(dt) {
  trafficClock += dt > 0 ? dt : 0;
  for (const [id, t0] of trafficHits) if (trafficClock - t0 > TRAFFIC_COOLDOWN) trafficHits.delete(id);   // korlátos
  if (!traffic || player.inHouse || player.ride) return;   // a busz/vonat utasát nem tolja ki a forgalom
  const hb = VEH_BODY.auto, v = player.riding;
  if (v && v.kind === 'csonak') return;                  // a csónak a vízben: a forgalom nem éri el
  for (const c of traffic.cars) {
    if (Math.abs(c.x - player.x) > 220 || Math.abs(c.y - player.y) > 220) continue;
    if (v) {
      const b = VEH_BODY[v.kind] || VEH_BODY.auto, va = v.a != null ? v.a : v.angle || 0;
      const p = obbPush(v.x, v.y, va, b.hl, b.hw, c.x, c.y, c.a, hb.hl, hb.hw);
      if (!p) continue;
      if (Math.abs(v.speed || 0) >= HIT_SPEED) {
        v.x += p.nx * (p.d + 0.5); v.y += p.ny * (p.d + 0.5);   // szétlökés: a következő képkockán nincs átfedés
        if (!trafficHits.has(c.id)) {
          trafficHits.set(c.id, trafficClock);
          v.speed *= HIT_SLOW; camShake = SHAKE_T;
          traffic.bump(c, { x: -p.nx * TRAFFIC_PUSH, y: -p.ny * TRAFFIC_PUSH });
        }
      } else {
        // lassú / álló játékos-jármű: a forgalmi autó enged – megáll (bump), és a behatolás nagyját ő teszi meg; a játékos
        // legfeljebb TRAFFIC_NUDGE px-t tolódik (nem tolja végig az utcán), és ha az autó felé haladt, megáll
        const pd = Math.min(p.d + 0.5, TRAFFIC_NUDGE), ang = v.angle != null ? v.angle : va;
        v.x += p.nx * pd; v.y += p.ny * pd;
        if ((Math.cos(ang) * p.nx + Math.sin(ang) * p.ny) * (v.speed || 0) < 0) v.speed = 0;
        traffic.bump(c, { x: -p.nx * (p.d + 0.5 - pd), y: -p.ny * (p.d + 0.5 - pd) });
      }
      collideHouses(v, 14); collideTrees(v, 12); collideTerrain(v, 14); collideCoast(v);   // a kitolás se vigye házba / fába / tóba / tengerbe
      player.x = v.x; player.y = v.y;
    } else {
      // gyalogos: kitolás a test (+ a játékos sugara) széléig, a kisebb behatolás irányában; sebzés nincs
      const pad = 10, cs = Math.cos(c.a), sn = Math.sin(c.a), dx = player.x - c.x, dy = player.y - c.y;
      const lx = dx * cs + dy * sn, ly = -dx * sn + dy * cs, ox = hb.hl + pad - Math.abs(lx), oy = hb.hw + pad - Math.abs(ly);
      if (ox <= 0 || oy <= 0) continue;
      let nx = lx, ny = ly;
      if (ox < oy) nx = Math.sign(lx || 1) * (hb.hl + pad + 0.5); else ny = Math.sign(ly || 1) * (hb.hw + pad + 0.5);
      player.x = c.x + nx * cs - ny * sn; player.y = c.y + nx * sn + ny * cs;
      collideCoast(player);
    }
  }
}

const boatExitSpot = v => World.nearestShore(v.x, v.y, BOAT_EXIT, (px, py) => vehicleReach(v, px, py) < BOAT_LAND);
function vehicleNear() {                                  // a legközelebbi jármű a (fajtája szerinti) sugáron belül, amibe az E beszállna (a súgó is ezt olvassa)
  if (player.isle) return null;
  let best = null, bestD = Infinity;
  for (const v of vehiclesIn(player.x, player.y, 200)) {
    const d = vehicleReach(v, player.x, player.y);
    if (d < bestD && d < (v.kind === 'csonak' ? BOAT_ENTER : ENTER_RANGE)) { bestD = d; best = v; }
  }
  return best;
}
function toggleVehicle() {
  if (player.inHouse) return;
  if (player.isle) return;                                // a szigeten a bicikli kikötve áll (az E-t a beachTarget kezeli)                             // házban nincs jármű
  if (player.riding) {                                    // kiszállás a jármű mellé
    const v = player.riding;
    if (v.ped) { if (!landOnIsle(v)) endRental('A BICIKLI VISSZAMENT A MÓLÓHOZ'); return; }   // a bérelt vízibicikli: vissza a mólóhoz (ADR-0035)
    if (v.kind === 'csonak') {                            // csónakból csak a part közelében: a legközelebbi szabad parti pontra
      // csak olyan parti pontra szállunk ki, ahonnan a csónak (a testétől mérve) újra elérhető: a vehicleReach-csel, mint a beszállás
      const s = boatExitSpot(v);
      if (!s) { showMsg('Menj a partra a kiszálláshoz'); return; }
      v.speed = 0; setVehicleMoved(v.id, v); saveVehicles();   // a csónak a vízben marad, ahol van
      player.x = s.x; player.y = s.y; player.riding = null; navClear();
      return;
    }
    setVehicleMoved(v.id, v); saveVehicles();             // a jármű az aktuális helyén marad (mentve)
    player.x = v.x + Math.cos(v.angle + Math.PI / 2) * 24;
    player.y = v.y + Math.sin(v.angle + Math.PI / 2) * 24;
    collideCoast(player);                                 // a part mellett sem a tengerbe
    player.riding = null; navClear();
    return;
  }
  const best = vehicleNear();
  if (best) { best.speed = 0; best.angle = best.a; player.riding = best; navClear(); }
}
// koppintásos vezetés: a cél felé fordul (arányosan), gyorsít; ha a cél a fékezési távon belül van, fékez
function navVehicleInput(v, tx, ty, brakeDist) {
  let diff = Math.atan2(ty - v.y, tx - v.x) - v.angle;
  diff = Math.atan2(Math.sin(diff), Math.cos(diff));     // -π..π
  const turn = Math.max(-1, Math.min(1, diff * 3));
  const dist = Math.hypot(tx - v.x, ty - v.y);
  let fwd = 1;
  if (dist < brakeDist) fwd = v.speed > 0 ? -1 : 0;
  else if (Math.abs(diff) > 1.4 && v.speed > 200) fwd = -0.5;   // a cél mögöttünk van: lassítunk, hogy ráforduljunk
  return { fwd, turn };
}
// vezetés: a nyilak a járművet irányítják, a kamera a járművet követi
function updateDriving(dt) {
  const v = player.riding; if (!v) return;
  let fwd = (keys.ArrowUp ? 1 : 0) - (keys.ArrowDown ? 1 : 0);
  let turn = (keys.ArrowRight ? 1 : 0) - (keys.ArrowLeft ? 1 : 0);
  if (anyArrow()) { if (nav.goal) navClear(); }          // a nyíl mindig felülírja a koppintásos célt
  else if (nav.goal && !nav.indoor) {                    // koppintásos cél: útpontról útpontra
    while (nav.pts.length && Math.hypot(nav.pts[0].x - v.x, nav.pts[0].y - v.y) <= (nav.pts.length > 1 ? 60 : 40)) nav.pts.shift();
    if (nav.pts.length) {                                // kerengés ellen: ha 5 mp-ig nem került közelebb az útponthoz, eldobjuk
      if (nav.bestFor !== nav.pts[0]) { nav.bestFor = nav.pts[0]; nav.bestD = Infinity; nav.bestT = 0; }   // új útpont: új mérés
      const d = Math.hypot(nav.pts[0].x - v.x, nav.pts[0].y - v.y);
      if (d < nav.bestD - 5) { nav.bestD = d; nav.bestT = 0; }
      else if ((nav.bestT += dt) > 5) { nav.pts.shift(); nav.bestD = Infinity; nav.bestT = 0; }
    }
    if (!nav.pts.length || (navStuck(dt, v.x, v.y) && !navRetry())) navClear();
    else {
      const p = nav.pts[0], k = VEH[v.kind] || VEH.auto;
      const brake = nav.pts.length === 1 ? v.speed * v.speed / (2 * k.accel) + 40 : 0;   // csak az utolsó pontnál fékez
      ({ fwd, turn } = navVehicleInput(v, p.x, p.y, brake));
      if (nav.town) {                                    // hosszú út: nyugodt tempó, a kanyar előtt lassít (különben kisodródna / körözne)
        const q = nav.pts[Math.min(4, nav.pts.length - 1)], e = Math.atan2(q.y - v.y, q.x - v.x) - v.angle;
        if (v.speed > (Math.cos(e) < 0.88 ? 140 : 340)) fwd = -1;
      }
      const ga = gateAhead(v, (VEH_BODY[v.kind] || VEH_BODY.auto).hl);   // tilos átkelő előtt megáll és vár (ez nem elakadás)
      if (ga < v.speed * v.speed / (2 * k.accel) + 50) { nav.refT = 0; nav.bestT = 0; fwd = v.speed > 8 ? -1 : 0; if (v.speed <= 8) { v.speed = 0; turn = 0; } }
      const n = nav.town;                                // elakadás után: kitolat, majd (minden másodszor) megvárja, míg az álló kocsisor feloszlik
      if (n && n.back > 0) { n.back -= dt; fwd = -1; turn = 0; }
      else if (n && n.wait > 0) { n.wait -= dt; nav.refT = 0; nav.bestT = 0; fwd = v.speed < -5 ? 1 : 0; turn = 0; }
    }
  }
  updateVehiclePhysics(v, { fwd, turn }, dt);
  player.x = v.x; player.y = v.y; player.a = v.a;         // a kamera a járművet követi
}
function nearestDoor(x, y, range) {
  let best = null, bestD = range;
  // a házat a KÖZÉPpontja alapján szűrjük, de az ajtó a középtől akár ~110px-re is lehet
  // (nagy speciális épület), ezért tágabb sugárban keresünk, és az ajtó-távot nézzük a range-re
  for (const h of housesIn(x, y, range + 140)) {
    const d = Math.hypot(h.door.x - x, h.door.y - y);
    if (d < bestD) { bestD = d; best = h; }
  }
  return best;
}
// a szoba leírása a ház típusa szerint: a lakóház berendezett (felirat nélkül),
// a többi egyszerű szoba a típus magyar nevével
const TYPE_LABEL = { gyar: 'Gyár', iskola: 'Iskola', iroda: 'Iroda', bolt: 'Bolt', etterem: 'Étterem', tanya: 'Tanya', szalon: 'Szalon', allatkert: 'Állatkert', uzlet: 'Boltsor', istallo: 'Istálló' };
function roomFor(type, seed) {                            // a gyár felirata a fajtája (a seedből); seed nélkül általános
  if (type === 'lakohaz') return { furnished: true, label: '', type };
  if (type === 'iskola') return { furnished: false, label: 'Iskola', school: true, type };
  if (type === 'etterem') return { furnished: false, label: 'Étterem', dining: true, type };
  if (type === 'bolt') return { furnished: false, label: 'Bolt', shop: true, type };
  if (type === 'iroda') return { furnished: false, label: 'Iroda', work: 'iroda', type };
  if (type === 'gyar') return { furnished: false, label: houseSign(type, seed).label, work: 'gyar', type };
  if (type === 'szalon') return { furnished: false, label: 'Járműszalon', salon: true, type };
  if (type === 'allatkert') return { furnished: false, label: 'Állatkert', zoo: true, type };
  if (type === 'istallo') return { furnished: false, label: 'ISTÁLLÓ', stable: true, type };   // bérelhető lovak (ADR-0063)
  if (type === 'uzlet') return { furnished: false, label: 'BOLTSOR', biz: true, type };   // a saját boltok (ADR-0061)
  if (type === 'tanya') return { furnished: false, label: 'Tanya', farm: true, type };   // a tanya belseje a teljes képernyős gazdaság (ADR-0038: a szoba-tanya visszatért)
  return { furnished: false, label: TYPE_LABEL[type] || 'Ház', type };
}
// belső szoba a ház seedjéből: méret determinisztikus, a kijárat az alsó fal közepén
function enterHouse(h) {
  navClear();                                            // a koppintásos cél nem él át belépést
  const home = (h.type || 'lakohaz') === 'lakohaz';      // a lakóház nagyobb: konyha is van benne
  const shop = (h.type || 'lakohaz') === 'bolt', shopRoom = h.type === 'allatkert' || h.type === 'uzlet';   // a bolt nagy áruház (ADR-0036, 0052): minden részleg áruja nagy ikonnal, polcon
  const rw = home ? 620 + ((h.seed >>> 3) % 101) : shop ? 760 + ((h.seed >>> 3) % 61) : shopRoom ? 720 + ((h.seed >>> 3) % 101) : 520 + ((h.seed >>> 3) % 121);   // előjeltelen eltolás; elég nagy a berendezéshez
  const wide = h.type === 'uzlet' ? 2 * SZEP_WING : 0;     // a csarnok két szélén a nagy díszek helye (ADR-0069)
  const rh = home ? 440 + ((h.seed >>> 11) % 81) : shop ? 560 + ((h.seed >>> 11) % 41) : shopRoom ? 520 + ((h.seed >>> 11) % 81) : 380 + ((h.seed >>> 11) % 101);
  player.inHouse = { house: h, type: h.type || 'lakohaz', room: roomFor(h.type || 'lakohaz', h.seed), rw: rw + wide, rh, exit: { x: (rw + wide) / 2, y: rh - 10 }, back: { x: h.door.x, y: h.door.y } };
  if (shop) player.inHouse.sale = saleOf(h.seed, cycleClock());   // a mai akció (ADR-0056): amíg bent vagyunk, nem változik
  if (h.type === 'uzlet' && enterRow(h)) saveEconomy();  // ennek a településnek a boltsora lesz az élő (ADR-0068)
  player.ix = (rw + wide) / 2; player.iy = rh - 40;               // a szobában, a kijárat közelében
  standUp(); closeFridge(); closeList(); closeSalon(); closeSeedMenu(); player.weave.done = 0; player.inBed = false; player.eating = null; player.game = null;   // belépéskor állva kezdünk
  stashLast = ''; putBackLast = '';                      // a hűtő fajta-váltogatása elölről indul
  for (const k of Object.keys(player.basket)) delete player.basket[k];   // a bolti kosár nem él át belépést
  if (player.inHouse.room.school) { player.schoolMath = makeMathProblems(); player.schoolWord = randomWord(); }   // iskola: belépéskor új matek + szó
}
function leaveHouse() {
  navClear();
  const b = player.inHouse.back;
  for (const k of Object.keys(player.basket)) delete player.basket[k];   // kilépéskor a kosár törlődik (nincs lopás)
  if (player.holding === FEED) player.holding = '';        // a takarmány a tanyán marad (kint nincs mit kezdeni vele, a szerver sem ismeri)
  if (isOrn(player.holding)) player.holding = '';          // a kézben lévő dísz visszakerül a szekrénybe (a szerver nem fogadná el a földön)
  player.inHouse = null; player.eating = null; leavePen(); leaveBiz(); closeFridge(); closeList(); closeSalon(); closeSeedMenu(); standUp(); player.weave.done = 0;
  player.x = b.x; player.y = b.y + 18;                   // az ajtó elé, kifelé
}
// karácsonyfa-díszek (3 db): a szekrényben van, ami nincs a fán és nem a kézben; kézben: holding = 'disz0'..'disz2'
const isOrn = n => typeof n === 'string' && /^disz[0-2]$/.test(n);
const ornHung = seed => xmas[seed] || [];
function ornInCabinet(seed) { const h = ornHung(seed); return [0, 1, 2].filter(i => !h.includes(i) && player.holding !== 'disz' + i); }
function takeOrnament(seed) {
  if (player.holding && !isOrn(player.holding)) { showMsg('Előbb tedd le, amit a kezedben tartasz'); return; }
  if (isOrn(player.holding)) { player.holding = ''; return; }          // a szekrénynél a kézben lévő dísz visszakerül
  const left = ornInCabinet(seed);
  if (!left.length) { showMsg('Minden dísz a fán van'); return; }
  player.holding = 'disz' + left[0];
}
function hangOrnament(seed) {
  if (!isOrn(player.holding)) { showMsg(ornInCabinet(seed).length ? 'Vegyél ki díszt a szekrényből' : 'Minden dísz a fán van'); return; }
  const i = +player.holding.slice(4);
  if (!xmas[seed]) xmas[seed] = [];
  if (!xmas[seed].includes(i)) xmas[seed].push(i);
  xmas[seed].sort(); player.holding = ''; saveEconomy();
}
function onUse() {
  if (helpOpen() || bagOpen() || cheatOpen() || szepOpen() || napOpen() || futOpen()) return;
  if (mapOpen) return;
  if (!player.inHouse && player.lounge != null) { getUp(); return; }   // napozás: E-re felkel
  if (!player.inHouse && player.bounce != null) { endBounce(); return; }   // ugrálóvár: E-re leszáll
  if (!player.inHouse && player.ride && useTransit()) return;   // utazás közben: leszállás a megállóban (ADR-0040)
  if (!player.inHouse && isIce(player.holding)) { player.holding = ''; showMsg('MEGETTED, FINOM VOLT!'); return; }   // a fagyi az E-vel is elfogy                                   // nyitott térképnél a játék áll
  if (player.inHouse) {
    if (player.pen) { penAct(); return; }                // kifutóban: a kijelölt dolog (ADR-0055)
    if (player.shop) { bizConfirm(); return; }           // a saját boltban: a kijelölt gomb (ADR-0061)
    if (player.inBed || player.eating) return;           // alvás / evés alatt nincs más
    const r = player.inHouse, L = bedroomLayout(r.rw, r.rh);
    const near = (z, d) => Math.hypot(player.ix - z.x, player.iy - z.y) < d;
    if (r.room && r.room.school) {                       // iskolaterem: pad / tábla / kijárat
      if (player.sitting != null) { menuConfirm(); return; }   // ül → a kijelölt sor (válasz / FELÁLLOK)
      if (near(L.exit, 40)) { leaveHouse(); return; }
      const S = schoolLayout(r.rw, r.rh);
      const dBoard = edgeDist(S.board, player.ix, player.iy), dDesk = Math.min(...S.desks.map(d => edgeDist(d, player.ix, player.iy)));
      if (dBoard <= 6 || (dDesk > SIT_RANGE && near(S.board, 52))) { player.schoolMath = makeMathProblems(); return; }   // táblánál E → új matek
      if (trySit(r, S.desks)) { if (player.sitting != null) player.schoolWord = randomWord(); return; }   // padhoz ülve → új szó
      if (near(L.exit, 60)) leaveHouse();
      return;
    }
    if (r.room && r.room.dining) {                       // étterem: asztal / kijárat
      if (player.sitting != null) { menuConfirm(); return; }   // ül → a kiválasztott menüsor (rendelés / Eszem / Felállok)
      if (near(L.exit, 40)) { leaveHouse(); return; }
      const T = restaurantLayout(r.rw, r.rh);
      if (trySit(r, T.tables)) return;
      if (near(L.exit, 60)) leaveHouse();
      return;
    }
    if (r.room && r.room.work) {                         // iroda/gyár: asztal / kijárat
      if (player.sitting != null) { if (menuActive()) menuConfirm(); else standUp(); return; }   // gyár: ülve a szövés-menü; iroda: feláll
      if (near(L.exit, 40)) { leaveHouse(); return; }
      const T = workLayout(r.rw, r.rh, r.room.work);
      if (trySit(r, T.tables)) return;
      if (near(L.exit, 60)) leaveHouse();
      return;
    }
    if (r.room && r.room.furnished) {                    // otthon: kijárat / ágy / hűtő / asztal / szekrény
      if (player.fridgeOpen || player.list) { menuConfirm(); return; }  // „MIT ESZEL?” lista / nyitott hűtő: a kijelölt sor
      if (player.sitting != null) { standUp(); return; }   // ül → feláll
      if (near(L.exit, 40)) { leaveHouse(); return; }
      if (Math.abs(player.ix - L.bed.x) < L.bed.w / 2 + 16 && Math.abs(player.iy - L.bed.y) < L.bed.h / 2 + 16) { player.inBed = true; player.sleepT = 0; if (familyHere(r) && familyAct(r.house.seed >>> 0, time, cycleClock()) === 'alszik') showMsg('ALSZOL A CSALÁDDAL'); return; }
      if (near(L.fridge, 48)) { openFridge(); return; }   // a hűtő kinyílik: látszik a tartalma (a gyors művelet: useFridge)
      const fam = familyHere(r) ? familyAct(r.house.seed >>> 0, time, cycleClock()) : '';   // a család tevékenysége (ADR-0047): csatlakozás
      if (fam === 'tarsas' && edgeDist(L.rug, player.ix, player.iy) <= 40) { playBoard(); return; }
      if (fam === 'disz' && !player.holding && edgeDist(L.tree, player.ix, player.iy) <= 30) { joinDecorate(r); return; }
      if (prodCount() && !isFood(player.holding) && (player.holding || !fridgeFull(r.house.seed)) && edgeDist(L.kitchenTable, player.ix, player.iy) <= SIT_RANGE) { unloadProd(r.house.seed); return; }   // a termék-zsák kirakása az asztalra (a hűtőbe is kerül)
      if (edgeDist(L.kitchenTable, player.ix, player.iy) <= SIT_RANGE) {   // étellel a kézben leül (a közeli oldalra) és megeszi
        const shared = fam === 'eszik' && !player.holding;   // a család ebédel: a közös ételből kapsz egy kiflit
        if (shared) player.holding = 'kifli';
        if (shared && !(trySit(r, [L.kitchenTable]) && player.sitting != null)) player.holding = '';
        else if (shared) { player.sitting = 'konyha'; player.eating = { t: 0 }; showMsg('JÓ ÉTVÁGYAT!'); }
        else if (isFood(player.holding)) { if (trySit(r, [L.kitchenTable]) && player.sitting != null) { player.sitting = 'konyha'; player.eating = { t: 0 }; } }
        else if (countSum(carried())) { openList('eves', 'MIT ESZEL?', eatRows()); player.list.sel = 0; }   // a szatyorból is lehet enni
        else showMsg('Hozz ennivalót a hűtőből');
        return;
      }
      if (edgeDist(L.claim, player.ix, player.iy) <= 30) {   // „ITT LAKOM”: ez a ház az otthonod (a bútor ide kerül)
        if (isHome(r.house)) showMsg('EZ AZ OTTHONOD'); else { claimHome(r.house); showMsg('ITT LAKOM! A BÚTOR IDE KERÜL'); }
        return;
      }
      if (isHome(r.house)) {                              // az otthonban: bútor-hely (áll valami → felvétel, üres → letétel)
        let bi = -1, bd2 = 40;
        L.decorSlots.forEach((z, i) => { const d = edgeDist(z, player.ix, player.iy); if (d < bd2) { bd2 = d; bi = i; } });
        if (bi >= 0 && bd2 < Math.min(edgeDist(L.cabinet, player.ix, player.iy), edgeDist(L.tree, player.ix, player.iy))) { showMsg(useDecorSlot(bi).msg); return; }
      }
      const dCab = edgeDist(L.cabinet, player.ix, player.iy), dTree = edgeDist(L.tree, player.ix, player.iy);
      if (Math.min(dCab, dTree) <= 40) {                  // dísz-szekrény / karácsonyfa (a közelebbi nyer)
        if (dCab <= dTree) takeOrnament(r.house.seed); else hangOrnament(r.house.seed);
        return;
      }
      let best = null, bd = 42;                          // a legközelebbi tárgy a szekrény körül
      for (const it of L.items) { const d = Math.hypot(player.ix - it.x, player.iy - it.y); if (d < bd) { bd = d; best = it; } }
      if (best) {
        if (isFood(player.holding)) showMsg('Előbb edd meg, vagy tedd a hűtőbe');   // az étel nem cserélődik el (nem veszhet el)
        else player.holding = (player.holding === best.name) ? '' : best.name;
        return;
      }
      if (near(L.exit, 60)) leaveHouse();
      return;
    }
    if (r.room && r.room.zoo) {                          // állatkert: kijárat / kifutó (bemegy)
      if (near(L.exit, 40)) { leaveHouse(); return; }
      if (zooAct(r)) return;
      if (near(L.exit, 60)) leaveHouse();
      return;
    }
    if (r.room && r.room.biz) {                          // BOLTSOR: kijárat / üzlet (megnyitás vagy belépés, ADR-0061)
      if (menuActive()) { menuConfirm(); return; }
      if (near(L.exit, 40)) { leaveHouse(); return; }
      if (bizAct(r)) return;
      if (near(L.exit, 60)) leaveHouse();
      return;
    }
    if (r.room && r.room.stable) {                       // istálló: állás → bérlés / visszaadás, kijárat (ADR-0063)
      if (near(L.exit, 40)) { leaveHouse(); return; }
      const i = stableTarget(r, player.ix, player.iy); if (i >= 0) stableUse(i); else if (near(L.exit, 60)) leaveHouse();
      return;
    }
    if (r.room && r.room.salon) {                        // járműszalon: talapzat → panel / kijárat
      if (menuActive()) { menuConfirm(); return; }
      if (near(L.exit, 40)) { leaveHouse(); return; }
      const S = salonLayout(r.rw, r.rh); let bi = -1, bd = 44;
      S.pads.forEach((z, i) => { const d = edgeDist(z, player.ix, player.iy); if (d < bd) { bd = d; bi = i; } });
      if (bi >= 0) { openSalon(bi); return; }
      if (near(L.exit, 60)) leaveHouse();
      return;
    }
    if (r.room && r.room.shop) {                         // bolt: kijárat / áru → kosár / pénztár / kosár-panel
      if (menuActive()) { menuConfirm(); return; }       // nyitott kosár-panel: a kijelölt sor
      const S = shopLayout(r.rw, r.rh), q = shopTarget(S, player.ix, player.iy);
      if (!q) return;
      if (q.k === 'kijarat') leaveHouse();
      else if (q.k === 'aru') takeWare(q.g.name);
      else if (q.k === 'kosar') openBasket();
      else if (q.k === 'fizet') { const ids = Object.keys(player.basket), c = checkout(); if (c.ok) startShopFx(ids, { x: S.counter.x, y: S.counter.y - 10 }, { x: player.ix, y: player.iy - 10 }); showMsg(c.msg); }
      else { const id = sellable(carried())[0] || '', c = sellKind(id); if (c.ok) startShopFx(Array(Math.min(3, c.n)).fill(id), { x: player.ix, y: player.iy - 12 }, { x: S.buyer.x, y: S.buyer.y - 2 }); showMsg(c.msg); }
      return;
    }
    if (r.room && r.room.farm) {                         // tanya: vetőmag-menü / kijárat / a legközelebbi ágyás
      if (menuActive()) { menuConfirm(); return; }
      if (near(L.exit, 40)) { leaveHouse(); return; }
      const F = farmLayout(r.rw, r.rh), seed = r.house.seed;
      const t = farmTarget(F, player.ix, player.iy);       // a legközelebbi ágyás / állat / etető
      if (t) { if (t.k === 'agyas') usePlot(seed, t.i); else if (t.k === 'allat') useAnimal(seed, t.i); else useFeedBox(); }
      return;
    }
    if (Math.hypot(player.ix - r.exit.x, player.iy - r.exit.y) < 40) leaveHouse();   // nem lakószoba
    return;
  }
  if (menuActive()) { menuConfirm(); return; }           // kint: a vetőmag-menü kijelölt sora
  if (futUse()) return;                                  // kiszállítás: a csomag átadása a ház ajtajánál, gyalog és járműből is (ADR-0078)
  if (!player.riding) { const bt = beachTarget(player.x, player.y); if (bt) { bt.act(); return; } }   // strand: napágy / fagyis kocsi / bérlés / fülke (ADR-0035)
  // kint: a tárgy letétele/felvétele elsőbbséget élvez
  if (isFood(player.holding)) { foodToBag(); return; }     // az étel nem kerülhet a földre (a szerver nem fogadja el) → vissza a szatyorba
  if (player.holding) { dropHere(player.holding, player.x, player.y); player.holding = ''; return; }
  {
    let best = null, bd = 44;                              // a legközelebbi letett tárgy
    for (const it of groundItems()) { const d = Math.hypot(it.x - player.x, it.y - player.y); if (d < bd) { bd = d; best = it; } }
    if (best) { takeItem(best.id); player.holding = best.name; return; }
  }
  if (player.riding) { if (!returnAtDoor()) toggleVehicle(); return; }   // járműből kiszállás; a bérelt ló az istálló ajtajánál visszaadható
  const h = nearestDoor(player.x, player.y, 52);         // bőkezű belépési táv, hogy könnyű legyen odaállni
  if (h) { enterHouse(h); return; }
  toggleVehicle();                                       // különben jármű be-/felszállás
  if (!player.riding && player.holding === '' && useTransit()) return;   // megálló: felszállás / menetrend (ADR-0040)
  if (!player.riding) buildSnowman();                    // semmi sincs közel: télen hóember épül (a legalacsonyabb elsőbbség)
}
// mozgás a belső szobában (külön koordináták: player.ix, player.iy)
function updateInterior(dt) {
  if (!player.inHouse) return;
  const r = player.inHouse;
  if (player.inBed || player.sitting != null) navClear();   // alvás/ülés megszakítja a koppintásos utat
  stepMeal(dt);                                          // étterem: rendelések elkészülése, evés
  weaveTick(dt);                                         // gyár: a szövés haladása, kész darab bére
  if (player.inBed) { player.sleepT += dt; if (player.sleepT > 2.2) player.inBed = false; return; }   // rövid alvás, majd felkel
  if (player.eating) {                                   // evés: EAT_TIME után elfogy az étel, és feláll
    if (dt > 0) player.eating.t += dt;
    if (player.eating.t >= EAT_TIME) { eatHeld(); player.eating = null; standUp(); }
    return;
  }
  if (player.shop) { navClear(); bizTick(); hairTick(); playTick(); szepTick(); return; }    // a saját boltban a pult mögött állunk
  if (player.pen) { navClear(); return; }                // a kifutóban nem sétálunk: a nyíl a láda / állat / kapu közt lép
  if (player.salonOpen) { if (keys.ArrowLeft || keys.ArrowRight || nav.goal) closeSalon(); else return; }   // a szalon-panelnél áll a játékos
  if (player.list) { if (keys.ArrowLeft || keys.ArrowRight || nav.goal) closeList(); else return; }   // a kosár-panelnél áll a játékos; oldalra lépés / koppintás bezárja
  if (player.fridgeOpen) { if (nav.goal) closeFridge(); else return; }   // nyitott hűtőnél áll a játékos (a nyilak a rácsban lépnek); a szobába koppintás bezárja
  if (player.seedPlot != null) { if (keys.ArrowLeft || keys.ArrowRight || nav.goal) closeSeedMenu(); else return; }   // a vetőmag-menünél ugyanígy
  if (player.sitting != null) return;                    // ülés közben nincs mozgás (E-vel feláll)
  let dx = 0, dy = 0;
  if (keys.ArrowLeft) dx -= 1; if (keys.ArrowRight) dx += 1;
  if (keys.ArrowUp) dy -= 1; if (keys.ArrowDown) dy += 1;
  if (dx || dy) { if (nav.goal) navClear(); const n = Math.hypot(dx, dy); player.ix += (dx / n) * 180 * dt; player.iy += (dy / n) * 180 * dt; }
  else if (nav.goal && nav.indoor) {                     // koppintásos cél a szobában: egyenesen, 180 px/s
    const ex = nav.goal.x - player.ix, ey = nav.goal.y - player.iy, d = Math.hypot(ex, ey);
    if (d <= 6) navClear();
    else { const st = Math.min(d, 180 * dt); player.ix += ex / d * st; player.iy += ey / d * st; }
  }
  player.ix = Math.max(16, Math.min(r.rw - 16, player.ix));   // a falakon belül
  player.iy = Math.max(16, Math.min(r.rh - 16, player.iy));
}
// ===== Ülés: a játékos az asztalnak arra az oldalára ül, amelyikhez a legközelebb áll =====
const SEAT_GAP = 20;        // az ülőhely ennyire van az asztal szélétől
const SEAT_WALL = 14;       // ennél közelebb a falhoz nem lehet ülni
const SEAT_BODY = 10;       // az ülő test sugara (másik asztalba nem lóghat)
const SEAT_APART = 22;      // két ülő ennél közelebb nem lehet egymáshoz
const SIT_RANGE = 44;       // leülni az asztal SZÉLÉTŐL legfeljebb ennyiről lehet
// távolság az asztal téglalapjától (0 = az asztalon belül)
function edgeDist(t, x, y) { return Math.hypot(Math.max(0, Math.abs(x - t.x) - t.w / 2), Math.max(0, Math.abs(y - t.y) - t.h / 2)); }
// az asztal négy ülőhelye (É/D/Ny/K oldal közepe); a face az asztal felé néz
function seatsOf(t) {
  const dx = t.w / 2 + SEAT_GAP, dy = t.h / 2 + SEAT_GAP;
  return [
    { side: 'n', x: t.x, y: t.y - dy, face: Math.PI / 2 },
    { side: 's', x: t.x, y: t.y + dy, face: -Math.PI / 2 },
    { side: 'w', x: t.x - dx, y: t.y, face: 0 },
    { side: 'e', x: t.x + dx, y: t.y, face: Math.PI },
  ];
}
// az ülő RAJZÁNAK helye (az ülőhelynél közelebb az asztalhoz, hogy a kéz elérje a tányért); É-on az asztal mögött ül: a clip alatti rész takart
function seatDraw(t, side) {
  const s = seatsOf(t).find(z => z.side === side), top = t.y - t.h / 2;
  return side === 'n' ? { x: s.x, y: top + 8, clip: top } : side === 's' ? { x: s.x, y: s.y - 2, clip: null } : { x: s.x + (side === 'w' ? 10 : -10), y: s.y + 4, clip: null };
}
function drawBehindTable(x, clip, f) {                   // az asztal mögött ülő teste csak az asztal széléig látszik
  if (clip == null) { f(); return; }
  ctx.save(); ctx.beginPath(); ctx.rect(x - 90, clip - 90, 180, 90); ctx.clip(); f(); ctx.restore();
}
// a saját tányér középpontja: az asztal széléhez közel, minden oldalon külön
function platePos(t, side) {
  return side === 'n' ? { x: t.x, y: t.y - t.h / 2 + 11 } : side === 's' ? { x: t.x, y: t.y + t.h / 2 - 15 } : { x: t.x + (side === 'w' ? -1 : 1) * (t.w / 2 - 17), y: t.y };
}
// a terítés/könyv/munka középpontja az asztal adott oldalán; hw/hh a rajz fél-mérete, hogy ne lógjon le az asztalról
function placeAt(t, side, hw = 0, hh = 0) {
  const mx = Math.max(0, t.w / 2 - hw), my = Math.max(0, t.h / 2 - hh);
  const dx = side === 'w' ? -t.w / 4 : side === 'e' ? t.w / 4 : 0, dy = side === 'n' ? -t.h / 4 : side === 's' ? t.h / 4 : 0;
  return { x: t.x + Math.max(-mx, Math.min(mx, dx)), y: t.y + Math.max(-my, Math.min(my, dy)) };
}
// az asztalok szabad ülőhelyei: { table, side, x, y, face }; occupied = [{ table, side }] a foglalt helyek
function freeTableSeats(tables, rw, rh, occupied) {
  const taken = [];
  for (const o of occupied || []) if (tables[o.table]) taken.push({ table: o.table, ...seatsOf(tables[o.table]).find(s => s.side === o.side) });
  const out = [];
  tables.forEach((t, table) => {
    for (const s of seatsOf(t)) {
      if (!(s.x >= SEAT_WALL && s.y >= SEAT_WALL && s.x <= rw - SEAT_WALL && s.y <= rh - SEAT_WALL)) continue;
      if (tables.some((o, j) => j !== table && edgeDist(o, s.x, s.y) < SEAT_BODY)) continue;
      if (taken.some(o => (o.table === table && o.side === s.side) || Math.hypot(o.x - s.x, o.y - s.y) < SEAT_APART)) continue;
      out.push({ table, ...s });
    }
  });
  return out;
}
// egy szoba asztalai az elrendezéséből (iskola: padok, otthon: konyhaasztal)
function layoutTables(kind, layout) { return kind === 'iskola' ? layout.desks : kind === 'lakohaz' ? [layout.kitchenTable] : layout.tables || []; }
// a szoba asztalai (a boltban nincs)
function roomTables(r) {
  const k = r.room ? r.room.type : '';
  return k === 'iskola' ? schoolLayout(r.rw, r.rh).desks : k === 'etterem' ? restaurantLayout(r.rw, r.rh).tables
    : k === 'iroda' || k === 'gyar' ? workLayout(r.rw, r.rh, k).tables : k === 'lakohaz' ? [homeLayout(r.rw, r.rh).kitchenTable] : [];
}
function freeSeats(layoutKind, layout, rw, rh, occupied) { return freeTableSeats(layoutTables(layoutKind, layout), rw, rh, occupied); }
// a (px, py)-hoz legközelebbi szabad hely azoknál az asztaloknál, amelyek széle SIT_RANGE-en belül van; nincs → null
function pickSeat(tables, rw, rh, px, py, occupied) {
  const free = freeTableSeats(tables, rw, rh, occupied).filter(s => edgeDist(tables[s.table], px, py) <= SIT_RANGE);
  const OPP = { n: 's', s: 'n', w: 'e', e: 'w' };
  let best = null, bd = Infinity;
  for (const s of free) {
    const t = tables[s.table], ex = Math.abs(px - t.x) - t.w / 2, ey = Math.abs(py - t.y) - t.h / 2;
    const own = ex > ey ? (px < t.x ? 'w' : 'e') : (py < t.y ? 'n' : 's');   // a játékos oldala (a távolabbi tengely szerint)
    if (s.side === OPP[own] && free.some(o => o.table === s.table && o.side !== own && o.side !== s.side)) continue;   // a szemközti csak végszükségben
    const d = Math.hypot(px - s.x, py - s.y);
    if (d < bd) { bd = d; best = s; }
  }
  return best && { table: best.table, seat: { side: best.side, x: best.x, y: best.y, face: best.face } };
}
// a szobában az NPC-k által foglalt ülőhelyek ([{ table, side }]); az r.occupied (ha van) felülírja (teszthez)
function occupiedSeats(r) { return r.occupied || roomNpcs(r, time, cycleClock()).filter(n => n.seat).map(n => n.seat); }   // a családtagok ülőhelye az idő függvénye (ADR-0047)
function standUp() {
  if (player.weave.kind) showMsg('A félkész darab elveszett');   // felálláskor/kilépéskor a nem kész szövés nem fizet
  player.sitting = null; player.seat = null; player.quiz = null; resetMeal(); resetWeave();
}
// leülés a legközelebbi szabad helyre; igaz, ha volt asztal a közelben (ha minden helye foglalt: üzenet, állva marad)
function trySit(r, tables) {
  const p = pickSeat(tables, r.rw, r.rh, player.ix, player.iy, occupiedSeats(r));
  if (p) {
    player.sitting = p.table; player.seat = p.seat; player.ix = p.seat.x; player.iy = p.seat.y; navClear();
    if (menuKind() === 'iskola') newQuiz();
    else if (menuActive()) (menuKind() === 'gyar' ? player.weave : player.meal).sel = menuKind() === 'gyar' ? myProducts().length : ROW_STAND;   // a „Felállok” soron áll: a szokásos második E feláll, nem vásárol
    return true;
  }
  if (!tables.some(t => edgeDist(t, player.ix, player.iy) <= SIT_RANGE)) return false;
  showMsg('Foglalt'); return true;
}
// az otthon bútor-zónái EGY forrásból (rajz + interakció): szoba-lokális koordináták, x/y a zóna közepe.
// Ágy bal alul, szőnyeg középen, nyitott szekrény jobb alul, konyha (asztal + hűtő) a jobb felső sarokban.
function homeLayout(rw, rh) {
  const bed = { w: 62, h: 131 };                        // 190×90 cm arányban, a hossza az y-tengely mentén
  const w = { x: rw - 70, y: rh - 95, w: 96, h: 150 };  // nyitott szekrény
  const shelfY = [w.y - w.h / 2 + 34, w.y + 6];         // két polc y-pozíciója
  const table = { x: rw - 200, y: 100, w: 130, h: 73 };   // a K-i szék és a hűtő közt is marad hely
  return {
    bed: { x: 20 + bed.w / 2, y: rh - 20 - bed.h / 2, w: bed.w, h: bed.h },
    rug: { x: rw / 2, y: rh / 2, w: 150, h: 100 },
    wardrobe: w,
    shelves: shelfY.map(y => ({ x: w.x, y, w: w.w - 10 })),
    items: [                                             // a tárgyak a polcokon, a szekrény területén belül
      { name: 'konyv', x: w.x - 24, y: shelfY[0] },      // felső polc: könyv + társas
      { name: 'tarsas', x: w.x + 22, y: shelfY[0] },
      { name: 'ceruza', x: w.x - 24, y: shelfY[1] },     // alsó polc: ceruzák + maci
      { name: 'maci', x: w.x + 22, y: shelfY[1] },
    ],
    fridge: { x: rw - 44, y: 60, w: 56, h: 92 },         // magas, kétajtós
    tree: { x: 70, y: 84, w: 64, h: 76 },                 // karácsonyfa a bal felső sarokban (a talpa alul)
    treeSlots: [{ x: 70 - 13, y: 84 + 12 }, { x: 70 + 14, y: 84 - 2 }, { x: 70 - 5, y: 84 - 20 }],   // a díszek akasztóhelyei a fán
    cabinet: { x: 164, y: 84, w: 84, h: 66 },             // dísz-szekrény a fa mellett (három polchellyel)
    ornSlots: [{ x: 164 - 26, y: 84 + 4 }, { x: 164, y: 84 + 4 }, { x: 164 + 26, y: 84 + 4 }],
    kitchenTable: table,
    chair: { x: table.x, y: table.y - table.h / 2 - SEAT_GAP, w: 24, h: 16 },   // az É-i szék (a többi oldalé: seatsOf)
    claim: { x: rw / 2 - 110, y: rh - 28, w: 70, h: 24 },                  // „ITT LAKOM” lábtörlő a kijárat mellett (ADR-0033)
    decorSlots: [{ x: 46, y: 185 }, { x: 46, y: 255 }, { x: 290, y: 66 }, { x: rw - 44, y: 190 }, { x: 190, y: rh - 80 }, { x: rw - 190, y: rh - 80 }].map(q => ({ ...q, w: 56, h: 56 })),   // az otthon bútor-helyei (nem szilárdak)
    exit: { x: rw / 2, y: rh - 10 },
  };
}
function bedroomLayout(rw, rh) { return homeLayout(rw, rh); }   // régi név; a többi szoba a kijárat helyéhez használja
// az iskolaterem elrendezése EGY forrásból (rajz + interakció): padok rácsban, tábla elöl, kijárat
function schoolLayout(rw, rh) {
  const cols = 3, rows = 2, desks = [];
  const x0 = 90, y0 = 140, dx = (rw - 2 * x0) / (cols - 1), dy = rh - 120 - y0;   // a tábla alatt és a padsorok közt is elfér az ülő
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) desks.push({ x: x0 + c * dx, y: y0 + r * dy, w: 76, h: 40 });
  return { desks, board: { x: rw / 2, y: 44, w: Math.min(240, rw - 70), h: 58 }, exit: { x: rw / 2, y: rh - 10 } };
}
// az étterem elrendezése EGY forrásból (rajz + interakció): asztalok rácsban, kijárat
function restaurantLayout(rw, rh) {
  const tables = [], cols = rw < 600 ? 2 : 3, x0 = cols === 2 ? rw * 0.27 : 100, dx = (rw - 2 * x0) / (cols - 1);
  for (let r = 0; r < 2; r++) for (let c = 0; c < cols; c++) tables.push({ x: x0 + c * dx, y: r ? rh - 130 : 90, w: 112, h: 64 });
  return { tables, exit: { x: rw / 2, y: rh - 10 } };
}
const SHOP_REACH = 56;      // a pult és az „ELAD” tábla ennyiről használható
// mi van az E alatt a (px, py) ponton: kijárat → pénztár / felvásárló / kosár → a polc áruja; a rajz (kártya) és az onUse is ezt hívja
function shopTarget(S, px, py) {
  const near = (z, d) => Math.hypot(px - z.x, py - z.y) <= d;
  if (near(S.exit, 40)) return { k: 'kijarat' };
  if (near(S.counter, SHOP_REACH)) return { k: 'fizet' };
  if (near(S.sell, SHOP_REACH)) return { k: 'elad' };
  if (near(S.basketSpot, 40)) return { k: 'kosar' };
  let best = null, bd = 14, bx = Infinity;               // a polc előtti folyosó és az ikon is az áru zónája
  for (const g of S.goods) { const d = edgeDist(g.zone, px, py), ax = Math.abs(px - g.x); if (d < bd - 1e-9 || (d <= bd && ax < bx)) { bd = d; bx = ax; best = g; } }
  return best && { k: 'aru', g: best };
}
// a járműszalon elrendezése: 2×3 talapzat (a SALON sorrendjében) és a kijárat – a rajz, az `E` és a koppintás is innen olvas
function salonLayout(rw, rh) {
  const pads = SALON.map((v, i) => ({ x: rw * (1 + 2 * (i % 3)) / 6, y: rh * (i < 3 ? 0.34 : 0.66), w: 120, h: 76 }));
  return { pads, exit: { x: rw / 2, y: rh - 10 } };
}
function drawSalon(ox, oy, rw, rh) {
  const L = salonLayout(rw, rh);
  ctx.fillStyle = '#5a5048'; ctx.fillRect(ox + 8, oy + 8, rw - 16, rh - 16);                                 // világos padló
  L.pads.forEach((z, i) => {
    const v = SALON[i], x = ox + z.x, y = oy + z.y;
    ctx.fillStyle = '#8a7a6a'; ctx.beginPath(); ctx.ellipse(x, y + 14, z.w / 2, z.h / 2.6, 0, 0, Math.PI * 2); ctx.fill();   // talapzat
    ctx.fillStyle = '#b8a896'; ctx.beginPath(); ctx.ellipse(x, y + 10, z.w / 2 - 6, z.h / 2.6 - 4, 0, 0, Math.PI * 2); ctx.fill();
    if (v.kind === 'lo') drawHorseSprite(x, y + 4, 0.5, HORSE_COLORS[0], '', { moving: false });
    else drawCarSprite(x, y + 4, 0.5, World.CAR_COLORS[i % World.CAR_COLORS.length], '', v.model);
    ctx.textAlign = 'center'; ctx.font = 'bold 13px sans-serif'; ctx.fillStyle = '#fff'; ctx.fillText(v.label, x, y + z.h / 2 + 10);
    ctx.fillStyle = player.money >= v.price ? '#9fe6a8' : '#f0a0a0'; ctx.fillText(`${v.price} Ft`, x, y + z.h / 2 + 25);
  });
  ctx.textAlign = 'left';
}
// a szalon-panel: soronként a jármű neve és ára; E vásárol (a jármű a szalon előtt áll)
function drawSalonPanel() {
  const M = menuLayout(W, H), sel = player.salonSel;
  ctx.fillStyle = 'rgba(20,16,12,0.88)'; ctx.fillRect(M.x, M.y, M.w, M.h);
  ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; ctx.font = 'bold 15px sans-serif';
  ctx.fillStyle = '#e8d9a0'; ctx.fillText(touchMode ? 'SZALON – koppints' : 'SZALON – ↑↓ és E', M.x + 10, M.y + M.headH / 2);
  for (const q of M.rows) {
    const v = SALON[q.i], cy = q.y + q.h / 2;
    ctx.fillStyle = q.i === sel ? '#c7563f' : 'rgba(255,255,255,0.1)'; ctx.fillRect(q.x + 3, q.y + 2, q.w - 6, q.h - 4);
    if (v) { ctx.save(); ctx.beginPath(); ctx.rect(q.x + 5, q.y + 3, 44, q.h - 6); ctx.clip(); ctx.translate(q.x + 27, cy + 1); ctx.scale(0.42, 0.42);
      if (v.kind === 'lo') drawHorseSprite(0, 0, 0.5, HORSE_COLORS[0], '', { moving: false }); else drawCarSprite(0, 0, 0.5, World.CAR_COLORS[q.i % World.CAR_COLORS.length], '', v.model); ctx.restore(); }
    else { ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(q.x + 20, cy - 6); ctx.lineTo(q.x + 32, cy + 6); ctx.moveTo(q.x + 32, cy - 6); ctx.lineTo(q.x + 20, cy + 6); ctx.stroke(); }
    ctx.fillStyle = '#fff'; ctx.font = `bold ${Math.min(16, q.h - 12)}px sans-serif`; ctx.textAlign = 'left'; ctx.fillText(v ? v.label : 'BEZÁR', q.x + 56, cy);
    if (v) { ctx.textAlign = 'right'; ctx.fillStyle = player.money >= v.price ? '#9fe6a8' : '#f0a0a0'; ctx.fillText(`${v.price} Ft`, q.x + q.w - 10, cy); }
  }
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
}
// Az áruház (ADR-0036, átrendezve: ADR-0052): 4 polcsor, minden részleg minden áruja nagy ikonnal látszik. Csak a most kapható áru kerül a polcra,
// ezért nincs üres polc. A pénztár a kijáratnál van; a negyedik sor jobb oldalán a felvásárló pultja.
const FOOD_SHELF = ['repa', 'paradicsom', 'uborka', 'banan', 'alma', 'eper', 'gorogdinnye', 'szolo', 'narancs', 'kenyer', 'kifli', 'croissant', 'sutemeny', 'tojas', 'virsli', 'sajt', 'tej'];
const DEPT = Object.freeze({ etel: ['ÉLELMISZER', '#2f6b3a'], ruha: ['RUHA', '#8a4fb0'], butor: ['BÚTOR', '#a23c4b'], elektro: ['ELEKTRONIKA', '#2f5f9e'], barkacs: ['BARKÁCS', '#a8641f'], sport: ['SPORT', '#1f8a8a'] });
const WARE_SIZE = 54;                                    // egy ikon mérete a polcon (px)
function shopLayout(rw, rh, season = World.seasonInfo(cycleClock()).id) {
  const M = 16, p = (rw - 2 * M - 24) / 12, pitch = (rh - 160) / 4, goods = [], shelves = [];
  const food = FOOD_SHELF.filter(n => inStock(n, season)), half = Math.ceil(food.length / 2);
  const rows = [[['etel', food.slice(0, half)], ['barkacs', furnKeys('barkacs')]], [['etel', food.slice(half)], ['sport', furnKeys('sport')]], [['ruha', CLOTH_KEYS], ['elektro', furnKeys('elektro')]], [['butor', furnKeys('butor')]]];
  rows.forEach((row, i) => row.forEach(([dept, names], side) => {
    const y = 88 + i * pitch, w = names.length * p, x0 = side ? rw - M - w : M;
    const items = names.map((name, k) => ({ name, dept, x: x0 + (k + 0.5) * p, y: y - 38, zone: { x: x0 + (k + 0.5) * p, y: y - 16, w: p, h: Math.min(100, pitch) } }));
    shelves.push({ x: x0 + w / 2, y, w, h: 18, dept, goods: items }); goods.push(...items);
  }));
  const sell = { x: rw - M - 2.5 * p, y: 88 + 3 * pitch - 8, w: 110, h: 36 }, counter = { x: rw / 2 + 150, y: rh - 70, w: 110, h: 40 };
  return {
    shelves, goods, counter, sell,
    cashier: { x: counter.x, y: counter.y - 36 }, buyer: { x: sell.x, y: sell.y - 34 },   // a pénztáros és a felvásárló a pultja mögött
    basketSpot: { x: rw / 2 - 140, y: rh - 58, w: 60, h: 34 },                 // a kosarak helye a kijárat mellett: E → kosár-panel
    exit: { x: rw / 2, y: rh - 10 },
  };
}
// az áru készlete az évszaktól függ (ADR-0036): a gyümölcs szezonális, a többi mindig kapható; a `cycleClock`-ból
const SEASONAL = Object.freeze({ eper: [0, 1], gorogdinnye: [1], szolo: [2], alma: [2, 3], narancs: [3] });
function inStock(name, season = World.seasonInfo(cycleClock()).id) { const z = SEASONAL[name]; return !z || z.includes(season); }
// munkahely elrendezése: iroda = íróasztalok, gyár = szövőszékek (looms, ugyanaz a tömb, mint a tables)
function workLayout(rw, rh, kind = 'iroda') {
  const tables = [], loom = kind === 'gyar', w = loom ? 110 : 104, h = loom ? 70 : 56;
  for (let i = 0; i < 3; i++) tables.push({ x: rw * 0.3 + (i % 2) * rw * 0.4, y: i < 2 ? 90 : rh - 130, w, h });
  const L = { kind, tables, exit: { x: rw / 2, y: rh - 10 } };
  if (loom) L.looms = tables;
  return L;
}
// a tanya elrendezése EGY forrásból (rajz + E + koppintás): balra 6 ágyás (3 × 2), jobbra a 2 tyúkól, az istálló és a takarmány-láda.
// A szobával együtt nőnek, hogy kicsinyítve (telefonon) is ujjnyiak maradjanak
const PLOT_RANGE = 30;      // az ágyás SZÉLÉTŐL ennyiről használható
function farmTarget(F, px, py) {                         // a tanyán az E célja: { k: 'agyas' | 'allat' | 'lada', i } vagy null (az onUse és a súgó is ezt olvassa)
  let best = null, bd = PLOT_RANGE;
  const pick = (z, k, i) => { const d = edgeDist(z, px, py); if (d < bd) { bd = d; best = { k, i }; } };
  F.plots.forEach((z, i) => pick(z, 'agyas', i)); F.coop.forEach((z, i) => pick(z, 'allat', i)); pick(F.stall, 'allat', 2);
  F.hutch.forEach((z, i) => pick(z, 'allat', 3 + i)); F.sheep.forEach((z, i) => pick(z, 'allat', 5 + i)); pick(F.feed, 'lada', 0);
  return best;
}
function farmLayout(rw, rh) {
  const pw = 98 + (rw - 520) * 0.2, ph = 90 + (rh - 380) * 0.3, gap = 12, plots = [];
  for (let r = 0; r < 2; r++) for (let c = 0; c < 3; c++) plots.push({ x: 16 + pw / 2 + c * (pw + gap), y: r ? rh - 80 - ph / 2 : 30 + ph / 2, w: pw, h: ph });
  const cw = 76, sw = 2 * cw + 10, cx = rw - 12 - sw / 2;   // a jobb oldali oszlop: tyúkok, nyulak, bárányok, tehén
  const pair = y => [-1, 1].map(k => ({ x: cx + k * (cw + 10) / 2, y, w: cw, h: 76 }));
  return {
    plots,
    coop: pair(50), hutch: pair(134), sheep: pair(218),
    stall: { x: cx, y: rh - 72, w: sw, h: 84 },
    feed: { x: 16 + (3 * pw + 2 * gap) / 2, y: (30 + ph + rh - 80 - ph) / 2, w: 76, h: 60 },   // az ágyás-sorok között
    exit: { x: rw / 2, y: rh - 10 },
  };
}
// ===== NPC-k a szobákban + az összes szoba- és panelrajz (drawBedroom, drawSchool, drawRestaurant, drawShop, drawFarm, menü-panelek) =====
// Tiszta függvény: a ház seedje + az idő (mp) adja (nincs Math.random/Date), a helyek az elrendezés-függvényekből jönnek.
// Csak helyiek és nem szilárdak; ülőhelyüket az occupiedSeats foglalja le a játékos elől.
const NPC_COLORS = ['#c7563f', '#3f8f54', '#8a4fb0', '#d98a3a', '#2f8f9a', '#b0486f', '#6b7a2f', '#5a62b8'];
const NPC_SPEED = 45;       // séta, px/s
const posMod = (a, m) => ((a % m) + m) % m;
// körbejárt útvonal: stops = [{ x, y, wait, a, act, item }], köztük egyenes séta. A hely az idő tiszta függvénye.
// Álláskor a megálló act/a értéke és p = a várakozás haladása; séta közben 'setal' és a legutóbbi megálló tárgya (item)
function patrolAt(stops, t, phase) {
  const leg = stops.map((s, i) => { const n = stops[(i + 1) % stops.length]; return Math.hypot(n.x - s.x, n.y - s.y) / NPC_SPEED; });
  const total = stops.reduce((q, s, i) => q + s.wait + leg[i], 0);
  let u = posMod(t + phase * total, total);
  for (let i = 0; i < stops.length; i++) {
    const s = stops[i], n = stops[(i + 1) % stops.length];
    if (u < s.wait) return { x: s.x, y: s.y, a: s.a, act: s.act, item: s.item || '', p: u / s.wait };
    u -= s.wait;
    if (u < leg[i]) { const k = u / leg[i]; return { x: s.x + (n.x - s.x) * k, y: s.y + (n.y - s.y) * k, a: Math.atan2(n.y - s.y, n.x - s.x), act: 'setal', item: s.item || '', p: k }; }
    u -= leg[i];
  }
  const s = stops[0]; return { x: s.x, y: s.y, a: s.a, act: s.act, item: s.item || '', p: 0 };   // kerekítési maradék
}
// a szoba szereplői a t időpontban: [{ x, y, a, color, seat: null | { table, side }, act, item, p }]
// act: 'ir'|'olvas'|'eszik'|'szov'|'setal'|'valaszt'|'all'; item = étel / áru / szőtt darab, p = a tevékenység haladása (0–1)
// ===== Családok a lakóházakban (ADR-0047): díszítik a fát, társasoznak, esznek az asztalnál vagy alszanak; a játékos csatlakozhat =====
// Tiszta függvény: a ház seedje + az idő adja (nincs Math.random). A játékos saját otthonában nincs család. Éjjel (21–6 óra) alszanak,
// nappal 50 mp-enként váltanak a három közt. Nem szilárdak; csak a lakóház szobájában vannak.
const FAMILY_ACTS = ['disz', 'tarsas', 'eszik'], FAMILY_SLOT = 50;
let familyAct = (seed, t, cyc) => familyActBase(seed, t, cyc);   // (a teszt felülírhatja)
function familyActBase(seed, t, cyc) {
  const hr = World.dayInfo(Number.isFinite(cyc) ? cyc : 0).hour;
  if (hr >= 21 || hr < 6) return 'alszik';
  const n = FAMILY_ACTS.length; return FAMILY_ACTS[((((seed >>> 0) + Math.floor((Number.isFinite(t) ? t : 0) / FAMILY_SLOT)) % n) + n) % n];
}
const familyHere = r => !!r && !!r.room && r.room.type === 'lakohaz' && !!r.house && !isHome(r.house) && r.type !== 'tanya';
function familyNpcs(r, t, cyc, T, q, int, color) {
  const out = [], L = homeLayout(r.rw, r.rh), act = familyAct(r.house.seed >>> 0, t, cyc), n = int(70, 2, 4), up = -Math.PI / 2, down = Math.PI / 2;
  if (act === 'eszik') {
    const sides = ['n', 's', 'w', 'e'];
    for (let i = 0; i < Math.min(n, 3); i++) {
      const u = t + q(40 + i) * 16, c = posMod(u, 16), dish = MENU[Math.floor(rand01((r.house.seed >>> 0) + i, Math.floor(u / 16), 913) * MENU.length)].name;
      const sd = seatsOf(T[0]).find(z => z.side === sides[i]);
      out.push({ x: sd.x, y: sd.y, a: sd.face, color: color(i), seat: { table: 0, side: sides[i] }, act: 'eszik', item: dish, p: Math.max(0, Math.min(1, (c - 4) / 9)), fam: true });
    }
  } else if (act === 'disz') {
    const tr = L.tree, spots = [{ x: tr.x + 36, y: tr.y + 24 }, { x: tr.x - 12, y: tr.y + 48 }, { x: tr.x + 14, y: tr.y + 54 }, { x: tr.x - 38, y: tr.y + 26 }];   // karnyújtásnyira a fától
    for (let i = 0; i < n; i++) { const sl = L.treeSlots[i % L.treeSlots.length], u = posMod(t * 0.4 + i * 0.37, 1); out.push({ x: spots[i].x, y: spots[i].y, a: up, color: color(i), seat: null, act: 'disz', item: '', p: u, tx: sl.x, ty: sl.y, orn: i % ORN_COUNT, fam: true }); }
  } else if (act === 'tarsas') {
    const g = L.rug, spots = [{ x: g.x - 98, y: g.y - 8, a: 0 }, { x: g.x + 98, y: g.y - 8, a: Math.PI }, { x: g.x - 30, y: g.y - 66, a: down }, { x: g.x + 36, y: g.y + 72, a: up }];
    for (let i = 0; i < n; i++) out.push({ x: spots[i].x, y: spots[i].y, a: spots[i].a, color: color(i), seat: null, act: 'tarsas', item: '', p: posMod(t * 0.3 + i * 0.25, 1), tx: g.x, ty: g.y, fam: true });
  } else {   // alszik: a szőnyegen hálózsákban (az ágy szabad marad a játékosnak)
    const g = L.rug;
    for (let i = 0; i < n; i++) out.push({ x: g.x + (i % 2 ? 34 : -34), y: g.y - 20 + (i >> 1) * 40, a: 0, color: color(i), seat: null, act: 'alszik', item: '', p: 0, fam: true });
  }
  return out;
}
function roomNpcs(r, t, cyc = t) {   // a cyc a nap-/évszak-óra (cycleClock), alapból az idő maga
  const type = r.room ? r.room.type : '', seed = r.house ? r.house.seed >>> 0 : 0, out = [];
  if (!Number.isFinite(t)) t = 0;
  const q = k => rand01(seed, k, 911), int = (k, lo, hi) => lo + Math.min(hi - lo, Math.floor(q(k) * (hi - lo + 1)));
  const color = i => NPC_COLORS[(int(1, 0, 7) + i) % NPC_COLORS.length];
  const up = -Math.PI / 2, down = Math.PI / 2;
  const T = roomTables(r), order = T.map((_, i) => i).sort((a, b) => q(20 + a) - q(20 + b) || a - b);   // az asztalok seed szerinti sorrendben
  const sit = (i, table, side, f) => { const s = seatsOf(T[table]).find(z => z.side === side); out.push({ x: s.x, y: s.y, a: s.face, color: color(i), seat: { table, side }, ...f }); };
  const walk = (i, col, stops) => out.push({ color: col, seat: null, ...patrolAt(stops, t, q(60 + i)) });
  const desk = i => { const u = posMod(t + q(40 + i) * 16, 16); return u < 9 ? { act: 'ir', item: '', p: u / 9 } : { act: 'olvas', item: '', p: (u - 9) / 7 }; };   // 9 mp írás, 7 mp olvasás
  if (familyHere(r)) return familyNpcs(r, t, cyc, T, q, int, color);   // ADR-0047
  if (type === 'iskola') {                               // diákok a pad D-i oldalán (a tábla felé), a tanár a tábla előtt
    for (let i = 0, n = int(2, 3, 5); i < n; i++) sit(i, order[i], 's', desk(i));
    const b = schoolLayout(r.rw, r.rh).board, y = b.y + b.h / 2 + 7;   // a tábla jobb felén, hogy a példák (balra) látsszanak
    walk(0, '#6d3f5c', [{ x: b.x - 16, y, wait: 3, a: up, act: 'ir' }, { x: b.x + b.w / 2 - 12, y, wait: 3, a: up, act: 'ir' }, { x: b.x + 40, y, wait: 2, a: down, act: 'all' }]);
  } else if (type === 'etterem') {                       // vendégek párban, egymással szemben; pincér az asztalok közt
    for (let i = 0, n = int(2, 2, 4); i < n; i++) {
      const u = t + q(40 + i) * 16, c = posMod(u, 16), dish = MENU[Math.floor(rand01(seed + i, Math.floor(u / 16), 912) * MENU.length)].name;   // 16 mp-enként új étel
      sit(i, order[i >> 1], i % 2 ? 's' : 'n', { act: 'eszik', item: dish, p: Math.max(0, Math.min(1, (c - 4) / 9)) });
    }
    const a = T[0], b = T[1], z = T[T.length / 2 - 1], y = (a.y + T[T.length - 1].y) / 2, gx = (a.x + b.x) / 2, food = MENU[int(3, 0, MENU.length - 1)].name;
    walk(0, '#2b2b36', [{ x: a.x, y, wait: 2, a: up, act: 'all', item: food }, { x: gx, y, wait: 0, a: up, act: 'all', item: food }, { x: gx, y: a.y - 30, wait: 1.5, a: down, act: 'all', item: food },
      { x: gx, y, wait: 0, a: 0, act: 'all', item: food }, { x: z.x, y, wait: 2, a: down, act: 'all' }]);
  } else if (type === 'bolt') {                          // vásárlók a polcok előtti folyosókon; az alsó sorból a pénztárhoz is mennek
    const hr = World.dayInfo(cyc).hour, L = shopLayout(r.rw, r.rh, World.seasonInfo(cyc).id), ns = L.shelves.length, first = int(3, 0, ns - 1);
    for (let i = 0, n = int(2, 2, 3) + (hr >= 10 && hr < 16 ? 2 : 0); i < n; i++) {   // délben többen vásárolnak
      const k = (first + i * 2) % ns, s = L.shelves[k], G0 = s.goods, y = s.y + s.h / 2 + 19, pick = g => ({ x: g.x, y, wait: 3, a: up, act: 'valaszt', item: g.name });
      walk(i, color(i), [pick(G0[int(30 + i, 0, 1)]), pick(G0[G0.length - 1]),
        s.dept === 'butor' ? { x: L.counter.x - L.counter.w / 2 - 16, y: L.counter.y, wait: 2.5, a: 0, act: 'all' } : { x: s.x + (i % 2 ? 1 : -1) * (s.w / 2 - 30), y, wait: 2, a: up, act: 'valaszt' }]);
    }
    out.push({ x: L.cashier.x, y: L.cashier.y, a: down, color: '#2f7d6b', seat: null, act: 'all', item: 'kassza', p: posMod(t, 4) / 4 });   // pénztáros
    out.push({ x: L.buyer.x, y: L.buyer.y, a: down, color: '#d98a3a', seat: null, act: 'all', item: 'felvasarlo', p: 0 });                 // felvásárló: átveszi az árut
  } else if (type === 'iroda' || type === 'gyar') {
    const made = factoryKind(seed), kinds = factoryProducts(made);                              // a dolgozók a saját gyáruk termékeit készítik
    for (let i = 0, n = int(2, 2, 3); i < n; i++) {
      const side = q(50 + i) < 0.5 ? 'n' : 's';
      if (type === 'iroda') { sit(i, order[i], side, desk(i)); continue; }
      const kind = kinds[int(30 + i, 0, kinds.length - 1)], len = PRODUCTS[made][kind].time;   // a darab nő, majd 3 mp-ig kész
      sit(i, order[i], side, { act: 'szov', item: kind, p: Math.min(1, posMod(t + q(40 + i) * (len + 3), len + 3) / len) });
    }
  }
  return out;
}
// a szövőszék rajzhelye(i): egyedül az egész asztal; ha NPC és játékos ül mellette, kétfelé osztva (a Ny-i játékosé a bal fél)
function loomSlots(t, shared, side) {
  if (!shared) return { npc: t, me: t };
  const half = d => ({ x: t.x + d * t.w / 4, y: t.y, w: t.w / 2 - 4, h: t.h }), d = side === 'w' ? -1 : 1;
  return { npc: half(-d), me: half(d) };
}
// az NPC munkájának helye az asztalon: evésnél a saját tányérja, különben a füzet az asztal szélén
function npcSpot(t, n) {
  const v = n.seat.side === 'n' ? -1 : 1;
  if (n.act !== 'eszik') return { x: t.x, y: t.y + v * (t.h / 2 - 9) };
  return platePos(t, n.seat.side);                       // evéskor mindenkinek saját tányérja van, a maga oldalán
}
// az asztalon lévő NPC-holmik (a szövőszékeket a drawWork rajzolja)
function drawNpcThings(ox, oy, T, npcs) {
  const g = npcs.find(n => n.fam && n.act === 'tarsas'); if (g) drawBoardGame(ox + g.tx, oy + g.ty);
  for (const n of npcs) {
    if (n.fam && n.act === 'disz' && n.p >= 0.5) { const b = 0.7 + 0.3 * Math.sin(time * 4 + n.x); drawOrnament(ox + n.tx, oy + n.ty, n.orn, 5 * b); }   // a most feltett dísz
    if (!n.seat || n.act === 'szov') continue;
    const p = npcSpot(T[n.seat.table], n), x = ox + p.x, y = oy + p.y;
    if (n.act === 'eszik') {
      const k = eatPose(n.p).scale;
      drawDish(x, y, '');                                  // a saját tányér mindig ott van; rajta fogy az étel
      if (k > 0) { ctx.save(); ctx.translate(x, y); ctx.scale(k, k); drawDish(0, 0, n.item); ctx.restore(); }
      continue;
    }
    ctx.fillStyle = '#fbf6e9'; ctx.fillRect(x - 11, y - 5, 22, 10);                                      // füzet / könyv
    ctx.strokeStyle = '#8a9bb0'; ctx.lineWidth = 1; ctx.beginPath();
    if (n.act === 'ir') for (let i = 0; i < 3; i++) { const q = Math.max(0, Math.min(1, n.p * 3 - i)); if (q > 0) { ctx.moveTo(x - 9, y - 3 + i * 3); ctx.lineTo(x - 9 + 18 * q, y - 3 + i * 3); } }   // a sorok telnek
    else { ctx.moveTo(x, y - 5); ctx.lineTo(x, y + 5); for (let i = 0; i < 3; i++) { ctx.moveTo(x - 9, y - 3 + i * 3); ctx.lineTo(x - 2, y - 3 + i * 3); ctx.moveTo(x + 2, y - 3 + i * 3); ctx.lineTo(x + 9, y - 3 + i * 3); } }
    ctx.stroke();
  }
}
let famCheer = -Infinity;                            // mikor tapsolt utoljára a család (👏)
function drawSleeper(x, y, color, tm) {              // hálózsákban alvó családtag: kis párna, fej, takaró, lebegő „z”
  ctx.fillStyle = 'rgba(0,0,0,0.15)'; ctx.beginPath(); ctx.ellipse(x, y + 12, 30, 9, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = color; ctx.fillRect(x - 24, y - 8, 52, 22);                                   // takaró
  ctx.fillStyle = '#f4f1e8'; ctx.fillRect(x - 31, y - 8, 12, 18);                                // párna
  ctx.fillStyle = '#e8c9a0'; ctx.beginPath(); ctx.arc(x - 25, y, 7, 0, Math.PI * 2); ctx.fill(); // fej
  ctx.fillStyle = '#fff'; ctx.font = 'bold 13px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('z', x - 14, y - 14 - ((tm * 8) % 12)); ctx.textAlign = 'left';
}
const BOARD_N = 10;                                   // a társasjáték mezői (kör alakban a szőnyegen)
function boardCell(cx, cy, i) { const a = -Math.PI / 2 + i * Math.PI * 2 / BOARD_N; return { x: cx + Math.cos(a) * 46, y: cy + Math.sin(a) * 26 }; }
function drawBoardGame(cx, cy) {                      // színes mezők + a játékos bábuja, ha játszik
  ctx.fillStyle = '#f4e3b2'; ctx.beginPath(); ctx.ellipse(cx, cy, 60, 38, 0, 0, Math.PI * 2); ctx.fill();
  const cols = ['#e0453f', '#4a8fe0', '#f0c53a', '#4cb85c'];
  for (let i = 0; i < BOARD_N; i++) { const c = boardCell(cx, cy, i); ctx.fillStyle = cols[i % 4]; ctx.beginPath(); ctx.arc(c.x, c.y, 7, 0, Math.PI * 2); ctx.fill(); }
  if (player.game) { const c = boardCell(cx, cy, player.game.pos % BOARD_N); ctx.fillStyle = player.color; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(c.x, c.y - 3, 6, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
}
function playBoard() {                                // E a szőnyegnél, amíg a család játszik: dobás és lépés; a végén győzelem
  const g = player.game || (player.game = { pos: 0 }), roll = 1 + Math.floor(rand01(Math.floor(time * 1000), g.pos, 77) * 6);
  g.pos += roll; famCheer = time; startAct('collect');
  if (g.pos >= BOARD_N) { g.pos = 0; showMsg(`KOCKA: ${roll} – NYERTÉL! 🎉`); } else showMsg(`KOCKA: ${roll}`);
}
function joinDecorate(r) {                            // E a fánál, amíg a család díszít: a következő dísz a fára kerül
  const seed = r.house.seed, hung = xmas[seed] || [], next = [...Array(ORN_COUNT).keys()].find(i => !hung.includes(i));
  famCheer = time;
  if (next === undefined) { showMsg('SZÉP A FA!'); return; }
  if (!xmas[seed] && Object.keys(xmas).length >= FRIDGES_MAX) { showMsg('SZÉP A FA!'); return; }
  xmas[seed] = [...hung, next].sort(); startAct('shelf'); saveEconomy(); showMsg('FELAKASZTOTTAD A DÍSZT!');
}
// egy NPC teste (név nélkül) a tevékenysége mozdulatával; tm = idő mp
function drawNpc(ox, oy, r, T, n, tm) {
  if (n.act === 'alszik') { drawSleeper(ox + n.x, oy + n.y, n.color, tm); return; }   // a család alszik (ADR-0047)
  const weave = n.act === 'szov' && n.p < 1, step = n.act === 'setal' ? Math.abs(Math.sin(tm * 8)) * 2 : 0;
  const sd = n.seat ? seatDraw(T[n.seat.table], n.seat.side) : n;               // ülve az asztalhoz húzódva
  const x = ox + sd.x + (weave ? Math.sin(tm * 6 + n.x) * 1.5 : 0), y = oy + sd.y - step, shop = r.room.type === 'bolt', waiter = r.room.type === 'etterem' && !n.seat;
  const inHand = shop && isFood(n.item) && (n.act === 'setal' || (n.act === 'valaszt' && n.p > 0.5)) ? n.item : '';   // a levett áru a kézben
  const armed = !!n.seat || n.act === 'ir' || waiter || n.act === 'valaszt' || n.item === 'kassza' || n.item === 'felvasarlo' || n.act === 'disz' || n.act === 'tarsas', used = {};   // a célzott kezeket lent rajzoljuk (kidolgozott kar), az alap kar elrejtve
  drawBehindTable(x, n.seat && sd.clip != null ? oy + sd.clip : null, () => drawPerson(x, y, n.a, n.color, '', inHand, null, '', armed ? { k: 'hide' } : npcPose(n)));
  if (r.room.school && !n.seat && tm - schoolCheer >= 0 && tm - schoolCheer < 2.5) {   // a tanár megtapsolja a jó választ
    const bx = x + 14, by = y - 52 - Math.abs(Math.sin(tm * 10)) * 2; ctx.fillStyle = '#fff'; ctx.fillRect(bx - 14, by - 11, 28, 20); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(bx - 8, by + 9); ctx.lineTo(bx - 12, by + 15); ctx.lineTo(bx - 2, by + 9); ctx.fill();
    ctx.font = '15px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#222'; ctx.fillText('👏', bx, by - 1); ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left'; }
  const north = !!n.seat && n.seat.side === 'n';
  const arm = (x0, x1, y1) => { const side = x0 < 0 ? -1 : 1; used[side] = 1; return armTo(x + side * 6, y - 14, x1, y1, n.color || '#2f6fd0', side); };   // a tenyér tényleges helyét adja (a kar véges hosszú)
  if (n.seat) {
    const t = T[n.seat.table], p = npcSpot(t, n), px = ox + p.x, py = oy + p.y;
    if (n.act === 'ir') {                                // toll a füzet során
      const hx = px - 9 + 18 * posMod(n.p * 3, 1), hy = py - 3 + Math.min(2, Math.floor(n.p * 3)) * 3 + Math.sin(tm * 14);
      const h = arm(5, hx + 4, hy - 7); ctx.strokeStyle = '#2a4a8a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(h.x - 4, h.y + 7); ctx.lineTo(h.x, h.y); ctx.stroke();
    } else if (n.act === 'olvas') { const hy = north ? py - 5 : py; arm(-5, px - 11, hy); arm(5, px + 11, hy); }                          // két kézzel tartja a könyvet
    else if (n.act === 'eszik') { used[-1] = used[1] = 1; drawEatArms(x, y, px, py, n.p > 0 && n.p < 1 ? n.p : null, n.color || '#2f6fd0', '');   // a kanál a tányér és a száj közt jár
    } else {                                             // szövés: a két kéz felváltva jár a szövőszék szélén
      const d = weave ? Math.sin(tm * 6) * 5 : 0, ey = oy + t.y + (n.seat.side === 'n' ? -1 : 1) * (t.h / 2 - (north ? 2 : 6));
      arm(-5, x - 9 + d, ey); arm(5, x + 9 + d, ey);
    }
  } else if (n.act === 'disz' || n.act === 'tarsas') {   // család: a fa felé nyúl / a játék felé hajol
    const tx = ox + n.tx, ty = oy + n.ty, disz = n.act === 'disz', side = tx < x - 4 ? -1 : 1, sw = Math.sin(tm * 3 + n.x) * 2;
    const h = arm(side, tx + sw, ty + (disz && n.p < 0.5 ? Math.sin(tm * 5) * 3 : 0) - (disz ? 0 : 6));
    if (disz && n.p < 0.5) drawOrnament(h.x, h.y - 4, n.orn, 5);                                     // a felakasztásra váró dísz a kézben
    if (n.fam && tm - famCheer >= 0 && tm - famCheer < 2.5 && n.orn !== 1) { ctx.font = '15px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('👏', x + 12, y - 52 - Math.abs(Math.sin(tm * 10)) * 2); ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left'; }
  } else if (n.act === 'ir') {                           // tanár: krétával a táblára ír
    const hx = x + 10 + Math.sin(tm * 9) * 4, hy = y - 32 + Math.cos(tm * 7) * 2;
    const h = arm(5, hx, hy); ctx.fillStyle = '#fff'; ctx.fillRect(h.x - 1, h.y - 4, 3, 4);
  } else if (waiter) {                                   // pincér: tálca (rajta az étel, amíg ki nem vitte)
    arm(5, x + 13, y - 13); ctx.fillStyle = '#b9bec6'; ctx.beginPath(); ctx.ellipse(x + 15, y - 15, 14, 5, 0, 0, Math.PI * 2); ctx.fill();
    if (n.item) drawDish(x + 15, y - 19, n.item);
  } else if (n.act === 'valaszt') arm(5, x + 8, y - 28 + (n.p < 0.5 ? Math.sin(tm * 4) * 3 : 8));      // a polc felé nyúl
  else if (n.item === 'kassza') arm(-5, x - 4 + Math.sin(tm * 3) * 5, y + 12 + (n.p < 0.5 ? Math.abs(Math.sin(tm * 8)) * 3 : 0));   // eladó: a kasszagépet üti
  else if (n.item === 'felvasarlo') { const k = shopFx && tm - shopFx.t >= 0 && tm - shopFx.t < SHOP_FX_T ? 4 : 0; arm(-5, x - 7, y - 2 + k); arm(5, x + 7, y - 2 + k); }   // két kézzel nyúl az áruért
  if (armed) for (const side of [-1, 1]) if (!used[side]) armTo(x + side * 6, y - 14, x + side * 9, y - 5, n.color || '#2f6fd0', side);   // a szabad kéz lóg
}
// egy tárgy kis ikonja (a szobában és a kézben is ezt használjuk)
function drawItem(sx, sy, name) {
  if (name === 'konyv') { ctx.fillStyle = '#8a4fb0'; ctx.fillRect(sx - 10, sy - 7, 20, 14); }
  else if (name === 'ceruza') { const cs = ['#d4453b', '#3f8f54', '#3a6fb0']; cs.forEach((c, i) => { ctx.strokeStyle = c; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(sx - 10, sy - 4 + i * 4); ctx.lineTo(sx + 10, sy - 4 + i * 4); ctx.stroke(); }); }
  else if (name === 'tarsas') { ctx.fillStyle = '#e0b43a'; ctx.fillRect(sx - 10, sy - 10, 20, 20); ctx.strokeStyle = '#7a5e1f'; ctx.lineWidth = 1; ctx.strokeRect(sx - 6, sy - 6, 12, 12); }
  else if (name === 'kifli') { ctx.strokeStyle = '#d9a24e'; ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.beginPath(); ctx.arc(sx, sy + 4, 8, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke(); ctx.lineCap = 'butt'; }
  else if (name === 'tojas') { ctx.fillStyle = '#f4ecd8'; ctx.beginPath(); ctx.ellipse(sx, sy, 5, 7, 0, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = '#b9a98a'; ctx.lineWidth = 1; ctx.stroke(); }
  else if (name === 'croissant') { ctx.strokeStyle = '#c98a3a'; ctx.lineWidth = 6; ctx.lineCap = 'round'; ctx.beginPath(); ctx.arc(sx, sy + 4, 8, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke(); ctx.strokeStyle = '#8a5a1f'; ctx.lineWidth = 1; for (let i = 0; i < 3; i++) { const a = Math.PI * (1.3 + i * 0.2); ctx.beginPath(); ctx.moveTo(sx + Math.cos(a) * 5, sy + 4 + Math.sin(a) * 5); ctx.lineTo(sx + Math.cos(a) * 11, sy + 4 + Math.sin(a) * 11); ctx.stroke(); } ctx.lineCap = 'butt'; }
  else if (name === FEED) { ctx.fillStyle = '#c9a15a'; ctx.beginPath(); ctx.moveTo(sx - 9, sy - 5); ctx.lineTo(sx + 9, sy - 5); ctx.lineTo(sx + 11, sy + 9); ctx.lineTo(sx - 11, sy + 9); ctx.closePath(); ctx.fill(); ctx.strokeStyle = '#7a5a2a'; ctx.lineWidth = 1.5; ctx.stroke(); ctx.fillStyle = '#7a5a2a'; ctx.fillRect(sx - 5, sy - 8, 10, 4); ctx.fillStyle = '#f0d060'; for (const k of [-1, 0, 1]) { ctx.beginPath(); ctx.arc(sx + k * 5, sy + 2, 2.2, 0, Math.PI * 2); ctx.fill(); } }   // takarmányos zsák
  else if (isIce(name)) drawCone(sx, sy - 4, 1.2, BEACH_ICE.find(r => r.id === name).scoops);
  else if (isFood(name)) drawGood(sx, sy, name);        // répa / paradicsom / virsli / uborka: a bolti ikon a kézben is
  else if (isOrn(name)) drawOrnament(sx, sy, +name.slice(4), 7);
  else if (name === 'maci') { ctx.fillStyle = '#9a6b3f'; ctx.beginPath(); ctx.arc(sx, sy, 10, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.arc(sx, sy - 13, 7, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.arc(sx - 6, sy - 18, 2.5, 0, Math.PI * 2); ctx.arc(sx + 6, sy - 18, 2.5, 0, Math.PI * 2); ctx.fill(); }
}
const ORN_COLORS = ['#e0453f', '#4a8fe0', '#f0c53a'];
function drawOrnament(x, y, i, r) {              // fénylő gömb kis kupakkal és csillanással
  ctx.fillStyle = ORN_COLORS[i] || '#e0453f'; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#d9d9d9'; ctx.fillRect(x - 2, y - r - 3, 4, 3);
  ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.beginPath(); ctx.arc(x - r * 0.35, y - r * 0.35, r * 0.28, 0, Math.PI * 2); ctx.fill();
}
// a berendezett lakószoba (felülnézet): ox/oy a szoba bal-felső sarka a képernyőn, rw/rh a mérete
function drawBedroom(ox, oy, rw, rh, npcs = []) {
  const L = homeLayout(rw, rh);
  // ágy
  const b = L.bed; ctx.fillStyle = '#5a3e2b'; ctx.fillRect(ox + b.x - b.w / 2, oy + b.y - b.h / 2, b.w, b.h);
  ctx.fillStyle = '#c9d6e5'; ctx.fillRect(ox + b.x - b.w / 2 + 6, oy + b.y - b.h / 2 + 6, b.w - 12, 30);
  ctx.fillStyle = '#7fa6d8'; ctx.fillRect(ox + b.x - b.w / 2 + 6, oy + b.y - b.h / 2 + 40, b.w - 12, b.h - 48);
  // szőnyeg
  const g = L.rug; ctx.fillStyle = '#a23c4b'; ctx.fillRect(ox + g.x - g.w / 2, oy + g.y - g.h / 2, g.w, g.h);
  ctx.fillStyle = '#d98a97'; ctx.fillRect(ox + g.x - g.w / 2 + 12, oy + g.y - g.h / 2 + 10, g.w - 24, g.h - 20);
  // nyitott szekrény: külső keret + világos belső + polcok
  const w = L.wardrobe;
  ctx.fillStyle = '#5a4026'; ctx.fillRect(ox + w.x - w.w / 2, oy + w.y - w.h / 2, w.w, w.h);              // keret
  ctx.fillStyle = '#8a6a47'; ctx.fillRect(ox + w.x - w.w / 2 + 5, oy + w.y - w.h / 2 + 5, w.w - 10, w.h - 10);   // belső (nyitott)
  ctx.fillStyle = '#5a4026'; for (const s of L.shelves) ctx.fillRect(ox + s.x - s.w / 2, oy + s.y + 11, s.w, 4);   // polclapok a tárgyak alatt
  // tárgyak a polcokon (amit épp nem tartunk a kézben)
  for (const it of L.items) {
    if (player.holding === it.name) continue;
    drawItem(ox + it.x, oy + it.y, it.name);
  }
  // konyha: hűtő két ajtóval (fent fagyasztó, lent hűtő), szék, asztal
  const f = L.fridge, fx = ox + f.x - f.w / 2, fy = oy + f.y - f.h / 2, split = Math.round(f.h * 0.34);
  ctx.fillStyle = '#9aa6b0'; ctx.fillRect(fx, fy, f.w, f.h);
  ctx.fillStyle = '#eef3f6'; ctx.fillRect(fx + 3, fy + 3, f.w - 6, split - 4); ctx.fillRect(fx + 3, fy + split + 1, f.w - 6, f.h - split - 6);
  ctx.fillStyle = '#6d7881'; ctx.fillRect(fx + 8, fy + split - 14, 4, 10); ctx.fillRect(fx + 8, fy + split + 6, 4, 20);   // fogantyúk
  const seed = player.inHouse && player.inHouse.house ? player.inHouse.house.seed : 0;
  if (player.fridgeOpen) {                           // nyitott hűtő: világító belső polcokkal és a tartalmával, az ajtaja oldalra kinyílva
    ctx.fillStyle = 'rgba(255,246,200,0.28)'; ctx.beginPath(); ctx.moveTo(fx, fy + f.h); ctx.lineTo(fx + f.w, fy + f.h); ctx.lineTo(fx + f.w + 14, fy + f.h + 46); ctx.lineTo(fx - 34, fy + f.h + 46); ctx.closePath(); ctx.fill();   // a kiáradó fény a padlón
    ctx.fillStyle = '#fffbe2'; ctx.fillRect(fx + 3, fy + 3, f.w - 6, f.h - 6);
    ctx.fillStyle = '#ffe680'; ctx.fillRect(fx + f.w / 2 - 7, fy + 4, 14, 4);                                // lámpa
    ctx.fillStyle = '#b9ccd6'; for (let i = 1; i < 4; i++) ctx.fillRect(fx + 3, fy + 4 + i * 22, f.w - 6, 2);
    const have = Object.keys(FOODS).filter(k => ((fridges[seed] || {})[k] || 0) > 0).slice(0, 8);
    have.forEach((k, i) => drawWare(k, fx + 16 + (i % 2) * 24, fy + 16 + Math.floor(i / 2) * 22, 17));
    const dx = fx - 36;                                  // a nyitott ajtó: a zsanér a hűtő bal szélén, a belseje felénk néz
    ctx.fillStyle = '#9aa6b0'; ctx.beginPath(); ctx.moveTo(fx + 1, fy); ctx.lineTo(dx, fy + 10); ctx.lineTo(dx, fy + f.h + 10); ctx.lineTo(fx + 1, fy + f.h); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#f4f8fa'; ctx.beginPath(); ctx.moveTo(fx - 2, fy + 5); ctx.lineTo(dx + 4, fy + 14); ctx.lineTo(dx + 4, fy + f.h + 4); ctx.lineTo(fx - 2, fy + f.h - 5); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#b9ccd6'; ctx.lineWidth = 3; ctx.beginPath(); for (const yy of [30, 56, 82]) { ctx.moveTo(fx - 3, fy + yy); ctx.lineTo(dx + 5, fy + yy + 8); } ctx.stroke();                                            // ajtópolcok palackokkal
    for (const [bx, by, c] of [[10, 22, '#6fb7e8'], [20, 25, '#f2d23a'], [12, 48, '#e8604a'], [23, 51, '#7fc27f']]) { ctx.fillStyle = c; ctx.fillRect(fx - bx - 5, fy + by - 6, 7, 14); ctx.fillStyle = '#fff'; ctx.fillRect(fx - bx - 3.5, fy + by - 9, 4, 3); }
    ctx.fillStyle = '#6d7881'; ctx.fillRect(dx - 3, fy + 34, 3, 26);                                          // fogantyú
  }
  drawStools(ox, oy, L.kitchenTable);
  drawKitchenTable(ox, oy, L, npcs);
  drawXmasTree(ox + L.tree.x, oy + L.tree.y, L.tree.w, L.tree.h, worldClock());
  for (const i of ornHung(seed)) { const sl = L.treeSlots[i]; if (sl) drawOrnament(ox + sl.x, oy + sl.y, i, 5); }   // a fára akasztott díszek
  const c = L.cabinet, cx = ox + c.x - c.w / 2, cy = oy + c.y - c.h / 2;                      // szekrény: keret, belső, polc
  ctx.fillStyle = '#5a4026'; ctx.fillRect(cx, cy, c.w, c.h);
  ctx.fillStyle = '#8a6a47'; ctx.fillRect(cx + 4, cy + 4, c.w - 8, c.h - 8);
  ctx.fillStyle = '#5a4026'; ctx.fillRect(cx + 4, oy + c.y + 18, c.w - 8, 4);
  for (const i of ornInCabinet(seed)) drawOrnament(ox + L.ornSlots[i].x, oy + L.ornSlots[i].y, i, 8);
  const cl = L.claim, mine = home.seed === seed || (!!player.inHouse && isHome(player.inHouse.house));                                                     // „ITT LAKOM” lábtörlő (otthon: zöld, pipa)
  ctx.fillStyle = mine ? '#3c9a4a' : '#c7563f'; ctx.fillRect(ox + cl.x - cl.w / 2, oy + cl.y - cl.h / 2, cl.w, cl.h);
  ctx.fillStyle = '#fff'; ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(mine ? '🏠 OTTHON' : 'ITT LAKOM', ox + cl.x, oy + cl.y + 4);
  if (mine) L.decorSlots.forEach((z, i) => {                                                         // az otthon bútor-helyei: üres = halvány keret, áll = a bútor
    const id = decor.placed[i];
    if (id) drawDecor(id, ox + z.x, oy + z.y, 44);
    else { ctx.strokeStyle = 'rgba(255,255,255,0.28)'; ctx.setLineDash && ctx.setLineDash([4, 4]); ctx.lineWidth = 1.5; ctx.strokeRect(ox + z.x - 18, oy + z.y - 18, 36, 36); ctx.setLineDash && ctx.setLineDash([]); }
  });
}
// feldíszített karácsonyfa: három lombréteg, világító girland (izzók pislognak), gömbök, csillag a tetején; cx/cy a doboz közepe
function drawXmasTree(cx, cy, w, h, tm) {
  const bot = cy + h / 2, top = cy - h / 2, hw = w / 2;
  ctx.fillStyle = '#6b4a2c'; ctx.fillRect(cx - 5, bot - 8, 10, 8);                                  // törzs
  const tiers = [[bot - 8, hw, 30], [bot - 30, hw * 0.78, 28], [bot - 50, hw * 0.55, 26]];            // [alap-y, fél-szélesség, magasság]
  tiers.forEach(([by, bw, th], i) => {
    ctx.fillStyle = i === 1 ? '#2f7d44' : '#256b3a';
    ctx.beginPath(); ctx.moveTo(cx - bw, by); ctx.lineTo(cx + bw, by); ctx.lineTo(cx, by - th); ctx.closePath(); ctx.fill();
  });
  // girland: cikcakk fényfüzér, az izzók színe váltakozik és pislog
  const cols = ['#ff5a5a', '#ffd95a', '#6ec6ff', '#ff9bd2'];
  for (let i = 0; i < 9; i++) {
    const f = (i + 0.5) / 9, y = bot - 14 - f * (h - 34), half = hw * (1 - f * 0.85) * 0.8, x = cx + (i % 2 ? 1 : -1) * half * (0.35 + 0.5 * ((i * 37) % 10) / 10);
    const on = 0.55 + 0.45 * Math.sin(tm * 3 + i * 1.7);
    ctx.fillStyle = 'rgba(255,240,170,' + (0.18 * on).toFixed(3) + ')'; ctx.beginPath(); ctx.arc(x, y, 6, 0, Math.PI * 2); ctx.fill();   // fénykör
    ctx.fillStyle = cols[i % 4]; ctx.globalAlpha = 0.6 + 0.4 * on; ctx.beginPath(); ctx.arc(x, y, 2.2, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
  }
  // csillag a csúcson
  const sx = cx, sy = top + 2, pulse = 0.85 + 0.15 * Math.sin(tm * 2);
  ctx.fillStyle = 'rgba(255,230,120,0.28)'; ctx.beginPath(); ctx.arc(sx, sy, 9 * pulse, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffd84a'; ctx.beginPath();
  for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k * Math.PI / 5, r = (k % 2 ? 2.8 : 6.2); (k ? ctx.lineTo : ctx.moveTo).call(ctx, sx + Math.cos(a) * r, sy + Math.sin(a) * r); }
  ctx.closePath(); ctx.fill();
}
// székek az asztal ülőhelyein
function drawStools(ox, oy, t) {
  for (const s of seatsOf(t)) {
    const w = s.side === 'n' || s.side === 's' ? 24 : 16, h = 40 - w;
    const d = seatDraw(t, s.side), x = ox + d.x, y = oy + (s.side === 'n' ? d.clip - h / 2 - 2 : d.y);   // a rajzolt ülő alatt
    ctx.fillStyle = '#6b4a2c'; ctx.fillRect(x - w / 2, y - h / 2, w, h);
    ctx.fillStyle = '#8f673f'; ctx.fillRect(x - w / 2 + 2, y - h / 2 + 2, w - 4, h - 5);
  }
}
// a konyhaasztal tányérral; evéskor a tányér a játékos oldalán van
function drawKitchenTable(ox, oy, L, npcs = []) {
  const t = L.kitchenTable, x = ox + t.x, y = oy + t.y;
  ctx.fillStyle = '#a87b4c'; ctx.fillRect(x - t.w / 2, y - t.h / 2, t.w, t.h);
  ctx.fillStyle = '#7d5933'; ctx.fillRect(x - t.w / 2, y + t.h / 2 - 6, t.w, 6);
  const used = npcs.filter(n => n.seat && n.act === 'eszik').map(n => n.seat.side);               // a családtagok tányérját a drawNpcThings rajzolja
  if (player.eating && player.seat) used.push(player.seat.side);
  for (const side of ['n', 's', 'w', 'e']) if (!npcs.some(n => n.seat && n.seat.side === side && n.act === 'eszik')) {   // terítés: mindenkinek saját tányér
    if (used.length && !used.includes(side)) continue;
    const p = platePos(t, side); drawDish(ox + p.x, oy + p.y, '');
  }
  const fr = player.inHouse && fridges[player.inHouse.house.seed];   // a hazahozott termékek az asztalon (legfeljebb 6 darab látszik)
  if (fr) { let k = 0; for (const name of ['himtojas', 'vaj', 'smoothie', 'tej']) for (let c = 0; c < Math.min(fr[name] || 0, 2) && k < 6; c++, k++) drawGood(x - 25 + k * 10, y - 2 + (k % 2) * 3, name); }
}
function drawSchool(ox, oy, rw, rh) {
  const L = schoolLayout(rw, rh);
  // tábla a terem elején + matek példák
  const b = L.board; ctx.fillStyle = '#2f5a3a'; ctx.fillRect(ox + b.x - b.w / 2, oy + b.y - b.h / 2, b.w, b.h);
  const probs = (player.inHouse && player.inHouse.room && player.inHouse.room.school) ? (player.schoolMath || []) : [];
  ctx.fillStyle = '#eefbea'; ctx.font = 'bold 11px monospace'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  probs.forEach((p, i) => {
    const txt = `${p.a} ${p.op} ${p.b} = ${p.done ? p.answer : ''}`;
    ctx.fillText(txt, ox + b.x - b.w / 2 + 10, oy + b.y - b.h / 2 + 10 + i * 13);
  });
  ctx.textBaseline = 'alphabetic';
  // padok
  for (const d of L.desks) {
    drawStools(ox, oy, d);
    ctx.fillStyle = '#8a6b43'; ctx.fillRect(ox + d.x - d.w / 2, oy + d.y - d.h / 2, d.w, d.h);          // asztallap
    ctx.fillStyle = '#5a4630'; ctx.fillRect(ox + d.x - d.w / 2, oy + d.y + d.h / 2 - 4, d.w, 4);        // ülőke/él
  }
}
// nyitott könyv (két lap + gerinc); a lapokon egy értelmes szó a tanult betűkből
const SCHOOL_WORDS = ['mama', 'tea', 'torta', 'tiara', 'mamut', 'ima', 'ami', 'rum', 'tata', 'uram'];   // a tanult betűkből: a á e i m o r t u
function randomWord() { return SCHOOL_WORDS[Math.floor(Math.random() * SCHOOL_WORDS.length)]; }
// 3-4 matek példa a táblára: összeadás/kivonás 1–10 operandusokkal, 0–10 eredménnyel; némelyik kész, némelyik befejezetlen
function makeMathProblems() {
  const n = 3 + Math.floor(Math.random() * 2);           // 3 vagy 4
  const out = [];
  let guard = 0;
  while (out.length < n && guard++ < 200) {
    const op = Math.random() < 0.5 ? '+' : '-';
    const a = 1 + Math.floor(Math.random() * 10), b = 1 + Math.floor(Math.random() * 10);
    const res = op === '+' ? a + b : a - b;
    if (res < 0 || res > 10) continue;                   // az eredmény maradjon 0–10 között
    out.push({ a, op, b, answer: res, done: Math.random() < 0.5 });
  }
  if (!out.some(p => p.done)) out[0].done = true;         // legyen legalább egy kész
  if (!out.some(p => !p.done)) out[out.length - 1].done = false;   // és legalább egy befejezetlen
  return out;
}
function drawOpenBook(cx, cy, word) {
  word = word || SCHOOL_WORDS[0];
  ctx.fillStyle = '#6b4a30'; ctx.fillRect(cx - 34, cy - 2, 68, 6);                 // könyvgerinc/alap
  ctx.fillStyle = '#fbf6e9'; ctx.fillRect(cx - 32, cy - 22, 64, 22);                 // a két lap egy összefüggő felület: a szót nem vágja ketté semmi
  ctx.strokeStyle = '#caa'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(cx, cy - 22); ctx.lineTo(cx, cy - 19); ctx.moveTo(cx, cy - 3); ctx.lineTo(cx, cy); ctx.stroke();   // gerinc: csak a két szélén jelölve
  ctx.fillStyle = '#1b1410'; ctx.font = 'bold 13px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(word, cx, cy - 11, 60);                     // a szó a nyitott könyvön (a lapnál nem szélesebb)
  ctx.textBaseline = 'alphabetic';
}
function drawRestaurant(ox, oy, rw, rh, npcs = []) {
  const L = restaurantLayout(rw, rh);
  for (const [i, t] of L.tables.entries()) {
    drawStools(ox, oy, t);
    ctx.fillStyle = '#7a5a3a'; ctx.fillRect(ox + t.x - t.w / 2, oy + t.y - t.h / 2, t.w, t.h);          // asztallap
    ctx.fillStyle = '#5a4026'; ctx.fillRect(ox + t.x - t.w / 2, oy + t.y + t.h / 2 - 4, t.w, 4);        // asztal-él
    if (player.sitting === i || npcs.some(n => n.seat && n.seat.table === i)) continue;                  // itt a játékos / a vendég terítése van
    ctx.fillStyle = '#e8e2d4'; ctx.beginPath(); ctx.ellipse(ox + t.x, oy + t.y - 2, 10, 6, 0, 0, Math.PI * 2); ctx.fill();   // kis tányér (üres asztal)
  }
}
// ételrajz az asztalon: középpont (cx, cy), legfeljebb 26 × 16 px (a tányér rx 12, ry 7); az ismeretlen név csak tányér
const DISH_HW = 13, DISH_HH = 8;
function drawDish(cx, cy, name) {
  const E = (x, y, rx, ry, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(cx + x, cy + y, rx, ry, 0, 0, Math.PI * 2); ctx.fill(); };
  if (name === 'limonade') {
    ctx.fillStyle = '#fff3a8'; ctx.fillRect(cx - 5, cy - 6, 10, 13); ctx.strokeStyle = '#d8c46a'; ctx.lineWidth = 1; ctx.strokeRect(cx - 5, cy - 6, 10, 13);
    ctx.strokeStyle = '#d6342b'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(cx + 1, cy - 2); ctx.lineTo(cx + 3, cy - 8); ctx.stroke();   // szívószál
    ctx.fillStyle = '#f2d23a'; ctx.beginPath(); ctx.arc(cx + 5, cy - 5, 3, 0, Math.PI * 2); ctx.fill();                                      // citromkarika
    return;
  }
  if (name === 'fagyi') {
    ctx.fillStyle = '#d9a35c'; ctx.beginPath(); ctx.moveTo(cx - 4, cy - 1); ctx.lineTo(cx + 4, cy - 1); ctx.lineTo(cx, cy + 8); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffb3d1'; ctx.beginPath(); ctx.arc(cx, cy - 3, 4.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#d6342b'; ctx.beginPath(); ctx.arc(cx, cy - 6.5, 1.5, 0, Math.PI * 2); ctx.fill();                                      // cseresznye
    return;
  }
  E(0, 0, 12, 7, '#f2ece0'); ctx.strokeStyle = '#c9bfa8'; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(cx, cy, 12, 7, 0, 0, Math.PI * 2); ctx.stroke();   // tányér
  if (name === 'palacsinta') { E(0, 1, 9, 4, '#c98a3c'); E(0, -1, 9, 4, '#e0a850'); E(1, -1, 4, 2, '#b2223a'); }                // 2 palacsinta + lekvár
  else if (name === 'salata') { E(-3, 0, 5, 3.5, '#4f9a4a'); E(3, -1, 5, 3.5, '#6bbf5a'); E(1, 2, 3.5, 2.5, '#3f7d46'); E(5, 2, 2, 2, '#d6342b'); }
  else if (name === 'husleves') { E(0, 0, 9, 5, '#d98a3a'); E(-3, -1, 1.6, 1.2, '#e07b2c'); E(3, 1, 1.6, 1.2, '#e07b2c'); E(1, -2, 1.4, 1, '#f2d23a'); }
  else if (name === 'ranthus') { E(-1, 0, 9, 5, '#d9a23c'); E(-1, -1, 6, 2.5, '#e8c15a'); E(8, 2, 3, 3, '#f2d23a'); }                // szelet + citromgerezd
}
// n étel helye az asztalon a játékos oldalán: a `front` indexű (az épp evett) a saját tányér helyén, a kéz előtt; a többi mellette, a negyedik beljebb
function dishSpots(t, side, n, front = 0) {
  const c = platePos(t, side), horiz = side === 'n' || side === 's', sg = side === 's' || side === 'e' ? -1 : 1;
  const off = horiz ? [[0, 0], [27, 0], [-27, 0], [0, 16.5 * sg]] : [[0, 0], [0, 16.5], [0, -16.5], [27 * sg, 0]], out = [];
  for (let i = 0; i < n; i++) { const o = off[i === front ? 0 : i < front ? i + 1 : i]; out.push({ x: c.x + o[0], y: c.y + o[1] }); }
  return out;
}
// terítés a játékos előtt (nincs rendelés): tányér, villa, kés
function drawPlace(cx, cy) {
  ctx.fillStyle = '#f2ece0'; ctx.beginPath(); ctx.ellipse(cx, cy, 14, 8, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#c9bfa8'; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(cx, cy, 14, 8, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = '#9a9a9a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(cx - 20, cy - 6); ctx.lineTo(cx - 20, cy + 6); ctx.moveTo(cx + 20, cy - 6); ctx.lineTo(cx + 20, cy + 6); ctx.stroke();
}
// a rendelt ételek (félig átlátszó, amíg nem kész) + az evés közben fogyó étel
function drawDishes(t, side) {
  const ds = player.meal.dishes;
  if (!ds.length) { const p = platePos(t, side); drawPlace(p.x, p.y); return; }
  const pos = dishSpots(t, side, ds.length, player.meal.eating ? Math.max(0, ds.indexOf(player.meal.eating.dish)) : 0);
  ds.forEach((d, i) => {
    const p = pos[i], eat = player.meal.eating && player.meal.eating.dish === d ? eatPose(player.meal.eating.t / EAT_TIME) : null;
    const k = eat ? Math.max(0.05, eat.scale) : 1;
    ctx.save(); ctx.globalAlpha = d.ready ? 1 : 0.4; ctx.translate(p.x, p.y); if (eat) drawDish(0, 0, ''); ctx.scale(k, k); drawDish(0, 0, d.name); ctx.restore();
    if (!d.ready) { ctx.fillStyle = '#fff'; ctx.font = 'bold 9px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('…', p.x, p.y + 3); }
  });
}
// a menü-panel (képernyő-koordinátában, a szobán kívül): kiemelt sor, ár, „Eszem”, „Felállok”
function drawMenuPanel() {
  if (menuKind() === 'szalon') { drawSalonPanel(); return; }
  if (menuKind() === 'iskola') { drawSchoolPanel(); return; }
  if (menuKind() === 'lista') { drawListPanel(); return; }
  if (menuKind() === 'mag') { drawSeedPanel(); return; }
  if (menuKind() === 'hut') { drawFridgePanel(); return; }
  if (menuKind() === 'gyar') { drawWeavePanel(); return; }
  const M = menuLayout(W, H), m = player.meal, fs = Math.max(9, Math.min(13, M.rowH - 5));
  ctx.fillStyle = 'rgba(20,16,12,0.88)'; ctx.fillRect(M.x, M.y, M.w, M.h);
  ctx.font = `bold ${fs}px sans-serif`; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
  ctx.fillStyle = '#e8d9a0'; ctx.fillText(touchMode ? 'Menü – koppints' : 'Menü – ↑↓ és E', M.x + 8, M.y + M.headH / 2);
  const ready = m.dishes.filter(d => d.ready).length;
  for (const q of M.rows) {
    const it = MENU[q.i], cy = q.y + q.h / 2;
    if (q.i === m.sel) { ctx.fillStyle = '#c7563f'; ctx.fillRect(q.x + 2, q.y + 1, q.w - 4, q.h - 2); }
    const ik = Math.min(1.3, (q.h - 4) / 20), ix = q.x + 8 + 14 * ik;                         // minden sorhoz kép: étel / tányér+villa / nyíl
    ctx.save(); ctx.beginPath(); ctx.rect(q.x + 2, q.y + 1, 2 * 14 * ik + 12, q.h - 2); ctx.clip();
    if (it) drawDish(ix, cy, it.name);
    else if (q.i === ROW_EAT) { drawDish(ix, cy + 1, 'palacsinta'); ctx.strokeStyle = '#ddd'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(ix + 12 * ik, cy - 7 * ik); ctx.lineTo(ix + 12 * ik, cy + 8 * ik); ctx.stroke(); }
    else { ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(ix - 7 * ik, cy + 3 * ik); ctx.lineTo(ix, cy - 5 * ik); ctx.lineTo(ix + 7 * ik, cy + 3 * ik); ctx.stroke(); }
    ctx.restore();
    ctx.fillStyle = it && player.money < it.price ? '#9c8f80' : '#fff';
    ctx.textAlign = 'left'; ctx.fillText(it ? it.label : q.i === ROW_EAT ? `Eszem (${ready} kész)` : 'Felállok', q.x + 14 + 28 * ik + 4, cy);
    if (it) { ctx.textAlign = 'right'; ctx.fillText(`${it.price} Ft`, q.x + q.w - 8, cy); }
  }
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
}
// a hűtő-panel: a tartalom (ikon + darab), betétel a szatyorból, „Bezárom”
function drawFridgePanel() {
  const M = menuLayout(W, H), seed = fridgeSeed(), rows = fridgeRows(seed), sel = Math.min(player.fridgeSel, rows.length - 1), cur = rows[sel];
  ctx.fillStyle = 'rgba(20,16,12,0.92)'; ctx.fillRect(M.x, M.y, M.w, M.h);
  ctx.fillStyle = '#e6f3fa'; ctx.fillRect(M.x + 3, M.fridge.y, M.w - 6, M.fridge.h);                       // a hűtő belseje: világos, üvegpolcokkal
  ctx.fillStyle = '#a9c4d4'; for (let yy = M.fridge.y + M.rowH; yy <= M.fridge.y + M.fridge.h + 1; yy += M.rowH) ctx.fillRect(M.x + 3, yy - 3, M.w - 6, 3);
  ctx.fillStyle = '#e8cfa0'; ctx.fillRect(M.x + 3, M.bag.y, M.w - 6, M.bag.h);                              // a szatyor papírbarna
  ctx.textBaseline = 'middle'; const head = (txt, y, col) => { ctx.font = 'bold 13px sans-serif'; ctx.textAlign = 'left'; ctx.fillStyle = col; ctx.fillText(txt, M.x + 8, y - M.headH / 2, M.w - 16); };
  head(`❄️ HŰTŐ ${countSum(fridges[seed] || {})}/${FRIDGE_MAX}  –  ${cur.kind === 'take' ? 'KIVESZEM: ' + FOODS[cur.name].label.toUpperCase() : 'ÉRINTSD MEG: KIVESZED'}`, M.fridge.y, '#9fd8f0');
  head(`🛍️ NÁLAD  –  ${cur.kind === 'put' || cur.kind === 'hand' ? 'BETESZEM: ' + FOODS[cur.name].label.toUpperCase() : 'ÉRINTSD MEG: BETESZED'}`, M.bag.y, '#f0d9a8');
  for (const q of M.rows) {
    const it = rows[q.i], cx = q.x + q.w / 2, cy = q.y + q.h / 2, on = q.i === sel; if (!it) continue;
    if (it.kind === 'close') { ctx.fillStyle = on ? '#c7563f' : '#4a4038'; ctx.fillRect(q.x + 3, q.y + 3, q.w - 6, q.h - 6); ctx.fillStyle = '#fff'; ctx.font = 'bold 14px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('BEZÁR', cx, cy); drawCloseX(cx - 40, cy, 5); continue; }
    if (on) { ctx.fillStyle = 'rgba(199,86,63,0.35)'; ctx.fillRect(q.x + 1, q.y + 1, q.w - 2, q.h - 2); ctx.strokeStyle = '#c7563f'; ctx.lineWidth = 3; ctx.strokeRect(q.x + 2, q.y + 2, q.w - 4, q.h - 5); }
    const word = q.h >= 44;                              // elég nagy cellában a neve is ott van
    drawWare(it.name, cx, cy - (word ? 7 : 1), q.h * (word ? 0.58 : 0.7));
    ctx.textAlign = 'center'; ctx.fillStyle = '#2a2018';
    if (word) { ctx.font = 'bold 10px sans-serif'; ctx.fillText(FOODS[it.name].label.toUpperCase(), cx, q.y + q.h - 9, q.w - 6); }
    if (it.kind === 'hand') { ctx.font = '14px sans-serif'; ctx.fillText('✋', q.x + q.w - 10, q.y + 11); }
    else if (it.n > 1) { ctx.fillStyle = '#c7563f'; ctx.beginPath(); ctx.arc(q.x + q.w - 10, q.y + 10, 8.5, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#fff'; ctx.font = 'bold 11px sans-serif'; ctx.fillText(String(it.n), q.x + q.w - 10, q.y + 10.5); }
  }
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
}
// bútor: kis ikon (cx, cy a közepe, size a méret)
function drawDecor(id, cx, cy, size) {
  if (['fejhallgato', 'okosora', 'nintendo', 'telefon', 'tablet'].includes(id)) { drawProductIcon(id, cx, cy, size); return; }   // az elektronika a gyár termékeinek képe
  const u = size / 24; ctx.save(); ctx.translate(cx, cy); ctx.scale(u, u);
  const R = (c, x, y, w, h) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); }, C = (c, x, y, r) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); };
  if (id === 'noveny') { R('#b5651d', -6, 4, 12, 8); C('#3c9a4a', 0, -2, 8); C('#56b863', -4, 0, 5); C('#56b863', 4, -4, 5); }
  else if (id === 'kep') { R('#6b4a2c', -11, -9, 22, 18); R('#9fd0f0', -8, -6, 16, 12); C('#f7d046', 4, -2, 3); R('#4f9a4a', -8, 2, 16, 4); }
  else if (id === 'lampa') { R('#6b5641', -1, -2, 2, 14); R('#8a6a48', -5, 10, 10, 3); ctx.fillStyle = '#ffd36a'; ctx.beginPath(); ctx.moveTo(-8, 0); ctx.lineTo(8, 0); ctx.lineTo(4, -10); ctx.lineTo(-4, -10); ctx.fill(); }
  else if (id === 'hinta') { ctx.strokeStyle = '#7a4a22'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(0, 6, 12, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke(); R('#b97a3d', -8, -4, 14, 8); C('#b97a3d', 8, -6, 4); R('#7a4a22', -6, 4, 2, 7); R('#7a4a22', 2, 4, 2, 7); }
  else if (id === 'akvarium') { R('#8fd3f4', -11, -7, 22, 15); R('#3a7ca5', -11, 2, 22, 6); C('#ff8a3d', -2, -1, 3); C('#f7d046', 5, 3, 2.5); ctx.strokeStyle = '#444'; ctx.lineWidth = 1.5; ctx.strokeRect(-11, -7, 22, 15); }
  else if (id === 'kanape') { R('#a23c4b', -11, -6, 22, 8); R('#c4566a', -11, 2, 22, 6); R('#a23c4b', -12, -2, 4, 10); R('#a23c4b', 8, -2, 4, 10); }
  else if (id === 'festek') { R('#9aa3ad', -7, -2, 14, 11); ctx.fillStyle = '#e0453a'; ctx.beginPath(); ctx.ellipse(0, -2, 7, 2.5, 0, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = '#555'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(0, -2, 8, Math.PI, 0); ctx.stroke(); R('#e0453a', -2, 3, 4, 8); }
  else if (id === 'torp') { R('#3a78c8', -5, 0, 10, 11); C('#f9d5b5', 0, -3, 4.5); ctx.fillStyle = '#e0453a'; ctx.beginPath(); ctx.moveTo(-6, -4); ctx.lineTo(6, -4); ctx.lineTo(0, -15); ctx.closePath(); ctx.fill(); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(-4, -2); ctx.lineTo(4, -2); ctx.lineTo(0, 6); ctx.closePath(); ctx.fill(); R('#222', -2.5, -4, 1.4, 1.4); R('#222', 1.1, -4, 1.4, 1.4); }
  else if (id === 'szerszamlada') { R('#d6342b', -11, -3, 22, 13); R('#a8261f', -11, 2, 22, 2); ctx.strokeStyle = '#555'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, -3, 6, Math.PI, 0); ctx.stroke(); R('#ffd36a', -2, 0, 4, 4); }
  else if (id === 'letra') { ctx.strokeStyle = '#b97a3d'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(-6, 12); ctx.lineTo(-4, -12); ctx.moveTo(6, 12); ctx.lineTo(4, -12); ctx.stroke(); ctx.lineWidth = 2; for (let i = 0; i < 5; i++) { const y = 9 - i * 5; ctx.beginPath(); ctx.moveTo(-5.5 + (9 - y) * 0.09, y); ctx.lineTo(5.5 - (9 - y) * 0.09, y); ctx.stroke(); } }
  else if (id === 'furo') { R('#f2c230', -10, -6, 15, 9); R('#333', -9, -4, 3, 5); R('#9aa3ad', 5, -3, 7, 3); R('#f2c230', -6, 3, 6, 9); R('#333', -6, 9, 6, 3); }
  else if (id === 'ugrokotel') { R('#e0453a', -11, 4, 4, 8); R('#e0453a', 7, 4, 4, 8); ctx.strokeStyle = '#3a78c8'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-9, 4); ctx.bezierCurveTo(-9, -16, 9, -16, 9, 4); ctx.stroke(); }
  else if (id === 'labda') { C('#fff', 0, 0, 10); ctx.strokeStyle = '#333'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(0, 0, 10, 0, Math.PI * 2); ctx.stroke(); ctx.fillStyle = '#333'; ctx.beginPath(); for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + i * 1.2566; ctx.lineTo(Math.cos(a) * 4, Math.sin(a) * 4); } ctx.closePath(); ctx.fill(); }
  else if (id === 'gorkori') { R('#ff7fae', -9, -9, 10, 14); R('#ff7fae', -9, 1, 20, 6); R('#fff', -9, 5, 20, 2); C('#333', -6, 10, 3); C('#333', 8, 10, 3); }
  else if (id === 'szorf') { ctx.fillStyle = '#35b8d8'; ctx.beginPath(); ctx.ellipse(0, 0, 6, 13, 0.5, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-5, -9); ctx.lineTo(5, 9); ctx.stroke(); }
  else if (id === 'bicikli') { ctx.strokeStyle = '#333'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(-8, 5, 5.5, 0, Math.PI * 2); ctx.arc(8, 5, 5.5, 0, Math.PI * 2); ctx.stroke(); ctx.strokeStyle = '#e0453a'; ctx.beginPath(); ctx.moveTo(-8, 5); ctx.lineTo(-2, -5); ctx.lineTo(8, 5); ctx.moveTo(-2, -5); ctx.lineTo(4, -5); ctx.lineTo(8, 5); ctx.moveTo(-3, -8); ctx.lineTo(-1, -8); ctx.stroke(); }
  else if (id === 'tv') { R('#2b2b2b', -11, -8, 22, 15); R('#6fb7e8', -9, -6, 18, 11); R('#2b2b2b', -3, 7, 6, 3); R('#2b2b2b', -6, 10, 12, 2); }
  else if (id === 'zongora') { R('#222', -11, -6, 22, 12); R('#f4f0e6', -9, 0, 18, 5); for (let i = 0; i < 5; i++) R('#222', -7 + i * 3.6, 0, 1.6, 3); R('#222', -10, 6, 2, 5); R('#222', 8, 6, 2, 5); }
  ctx.restore();
}
// az iskola-panel: fent a feladat (szó / kép+szó / almák), alatta 3 nagy válasz és a FELÁLLOK sor; a fejlécben ⭐ és jelvény
function drawSchoolPanel() {
  const M = menuLayout(W, H), q = player.quiz; if (!q) return;
  ctx.fillStyle = 'rgba(20,16,12,0.88)'; ctx.fillRect(M.x, M.y, M.w, M.h);
  ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; ctx.font = 'bold 13px sans-serif'; ctx.fillStyle = '#e8d9a0';
  ctx.fillText(`ISKOLA ${schoolLevel()}. SZINT   ⭐ ${school.stars}   🎖 ${schoolBadges()}`, M.x + 10, M.y + 12);
  const cx = M.x + M.w / 2, cy = M.y + 56;
  ctx.fillStyle = '#fff'; ctx.textAlign = 'center';
  if (q.type === 'kep') { ctx.font = 'bold 30px sans-serif'; ctx.fillText(q.word.toUpperCase(), cx, cy); }
  else if (q.type === 'betu') {
    ctx.font = '34px sans-serif'; ctx.fillText(schoolPic(q.word), M.x + 38, cy);
    ctx.font = 'bold 30px sans-serif'; ctx.fillText(q.word.toUpperCase().split('').map((c, i) => (i === q.at ? '_' : c)).join(' '), M.x + 38 + (M.w - 38) / 2 + 6, cy);
  } else {                                             // számolás almákkal: a kivonásnál a lekerülő almák áthúzva
    const tens = q.a % 10 === 0 && q.b % 10 === 0 && Math.max(q.a, q.b) > 10, many = !tens && q.a > 10, d = Math.min(10, (M.w - 28) / 20.5);   // kerek tízesek: tízes érmék; 10 fölött kisebb almák tízes sorokban, hogy a képlet fölött elférjenek
    const cross = (x, y, r) => { ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x - r, y - r); ctx.lineTo(x + r, y + r); ctx.moveTo(x + r, y - r); ctx.lineTo(x - r, y + r); ctx.stroke(); };
    const apple = (x, y, gone) => { ctx.fillStyle = gone ? '#8a4a44' : '#e0453a'; ctx.beginPath(); ctx.arc(x, y, 6, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#4cb85c'; ctx.fillRect(x - 1, y - 9, 3, 4);
      if (gone) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x - 5, y - 5); ctx.lineTo(x + 5, y + 5); ctx.moveTo(x + 5, y - 5); ctx.lineTo(x - 5, y + 5); ctx.stroke(); } };
    const sub = q.op === '−', row = (n, x0, y0, goneFrom) => {
      if (tens) { ctx.textBaseline = 'alphabetic'; for (let i = 0; i < n / 10; i++) { const x = x0 + (i % 5) * 16, y = y0 - 2 + Math.floor(i / 5) * 16; drawCoin(10, x, y, 7.5); if (i >= goneFrom / 10) cross(x, y, 6); } ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; return; }
      if (many) { for (let i = 0; i < n; i++) { const x = x0 + (i % 10) * d, y = y0 + Math.floor(i / 10) * 12, gone = i >= goneFrom; ctx.fillStyle = gone ? '#8a4a44' : '#e0453a'; ctx.beginPath(); ctx.arc(x, y, d * 0.42, 0, Math.PI * 2); ctx.fill(); if (gone) cross(x, y, d * 0.38); } return; }
      for (let i = 0; i < n; i++) apple(x0 + (i % 5) * 15, y0 + Math.floor(i / 5) * 15, i >= goneFrom); };
    if (sub) row(q.a, cx - (many ? 4.5 * d : 38), cy - 22, q.a - q.b); else { row(q.a, M.x + 14, cy - 22, 999); row(q.b, M.x + M.w / 2 + (many ? 10 : 22), cy - 22, 999); }
    ctx.font = 'bold 22px sans-serif'; ctx.fillStyle = '#fff'; ctx.fillText(`${q.a} ${q.op} ${q.b} = ?`, cx, cy + 22);
  }
  for (const r of M.rows) {
    const c = q.choices[r.i], cyy = r.y + r.h / 2;
    ctx.fillStyle = r.i === q.sel ? '#c7563f' : q.wrong[r.i] ? 'rgba(160,60,60,0.35)' : 'rgba(255,255,255,0.1)'; ctx.fillRect(r.x + 3, r.y + 2, r.w - 6, r.h - 4);
    if (c) { ctx.fillStyle = q.wrong[r.i] ? '#a89' : '#fff'; ctx.textAlign = 'center'; ctx.font = c.pic ? '28px sans-serif' : 'bold 26px sans-serif'; ctx.fillText(c.pic || c.text, r.x + r.w / 2, cyy + 1); }
    else { drawCloseX(r.x + 22, cyy, 6); ctx.fillStyle = '#fff'; ctx.font = 'bold 15px sans-serif'; ctx.textAlign = 'left'; ctx.fillText('FELÁLLOK', r.x + 44, cyy); }
  }
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
}
// a gyártás-panel soronként: a termék ikonja, NAGYBETŰS neve és bére; alul „Felállok”; a fejlécben a kész darabok száma
function drawWeavePanel() {
  const M = menuLayout(W, H), w = player.weave, keys = myProducts();
  ctx.fillStyle = 'rgba(20,16,12,0.88)'; ctx.fillRect(M.x, M.y, M.w, M.h);
  ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; ctx.font = 'bold 12px sans-serif';
  ctx.fillStyle = '#e8d9a0'; ctx.fillText(w.done ? 'Gyártás' : touchMode ? 'Gyártás – koppints' : 'Gyártás – ↑↓ és E', M.x + 8, M.y + M.headH / 2);
  if (w.done) { ctx.fillStyle = '#9fe6a8'; ctx.textAlign = 'right'; ctx.fillText(doneText(w.done), M.x + M.w - 8, M.y + M.headH / 2); }
  ctx.font = 'bold 14px sans-serif';
  for (const q of M.rows) {
    const d = myProduct(keys[q.i]), cy = q.y + q.h / 2, s = q.h - 4;
    if (q.i === w.sel) { ctx.fillStyle = '#c7563f'; ctx.fillRect(q.x + 2, q.y + 1, q.w - 4, q.h - 2); }
    if (d) { ctx.fillStyle = '#fff6e0'; ctx.fillRect(q.x + 5, cy - s / 2, s, s); drawProductIcon(keys[q.i], q.x + 5 + s / 2, cy, s - 3); }   // világos lapon az ikon
    ctx.fillStyle = w.kind && d && q.i !== w.sel ? '#b5a898' : '#fff'; ctx.textAlign = 'left';   // amíg a gép dolgozik, a többi sor halványabb
    if (!d) drawCloseX(q.x + 5 + s / 2, cy, 5);
    const x = q.x + 13 + s; ctx.fillText(d ? d.label : 'Felállok', x, cy, q.x + q.w - 68 - x);
    if (d) { ctx.textAlign = 'right'; ctx.fillText(`+${d.pay} Ft`, q.x + q.w - 8, cy); }
  }
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
}
function doneText(n) { return `${n} DARAB KÉSZ`; }
// a vetőmag-panel: nagy kép + NAGYBETŰS szó soronként, alul BEZÁR
function drawSeedPanel() {
  const M = menuLayout(W, H);
  ctx.fillStyle = 'rgba(20,16,12,0.88)'; ctx.fillRect(M.x, M.y, M.w, M.h);
  ctx.font = 'bold 17px sans-serif'; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
  ctx.fillStyle = '#e8d9a0'; ctx.fillText('MIT VETSZ?', M.x + 10, M.y + M.headH / 2);
  for (const q of M.rows) {
    const crop = PLANT_KEYS[q.i], cy = q.y + q.h / 2;
    ctx.fillStyle = q.i === player.seedSel ? '#c7563f' : 'rgba(255,255,255,0.1)'; ctx.fillRect(q.x + 3, q.y + 2, q.w - 6, q.h - 4);
    if (crop) drawBigItem(q.x + 32, cy, crop, Math.min(2, q.h / 26));
    else { ctx.strokeStyle = '#fff'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(q.x + 24, cy - 8); ctx.lineTo(q.x + 40, cy + 8); ctx.moveTo(q.x + 40, cy - 8); ctx.lineTo(q.x + 24, cy + 8); ctx.stroke(); }
    ctx.fillStyle = '#fff'; ctx.font = 'bold 20px sans-serif'; ctx.textAlign = 'left'; ctx.fillText(crop ? cropWord(crop) : 'BEZÁR', q.x + 62, cy);
  }
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
}
function drawCloseX(x, y, r) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x - r, y - r); ctx.lineTo(x + r, y + r); ctx.moveTo(x + r, y - r); ctx.lineTo(x - r, y + r); ctx.stroke(); }   // a „bezár / felállok” sorok képe
function drawBigItem(x, y, name, k) { ctx.save(); ctx.translate(x, y); ctx.scale(k, k); drawItem(0, 0, name); ctx.restore(); }
// a hajtás: szár + két levél; g = 0..1 a növekedés
function drawSprout(x, y, g) {
  const h = 12 + 18 * g, l = 7 + 7 * g;
  ctx.strokeStyle = '#4f9a3f'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - h); ctx.stroke();
  ctx.fillStyle = '#6cc04f';
  for (const k of [-1, 1]) { ctx.beginPath(); ctx.ellipse(x + k * l * 0.8, y - h, l, l * 0.5, k * -0.5, 0, Math.PI * 2); ctx.fill(); }
}
function drawDrop(x, y, r) {                             // vízcsepp
  ctx.fillStyle = '#5ab8f0'; ctx.beginPath(); ctx.moveTo(x, y - r * 1.8); ctx.lineTo(x + r * 0.9, y - r * 0.3); ctx.lineTo(x - r * 0.9, y - r * 0.3); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
}
// egy ágyás: föld barázdákkal, nagy kép és alatta egy NAGYBETŰS szó; a hátralévő mp csak hajtásnál látszik
function drawPlot(x, y, w, h, p, now) {
  const phase = plotPhase(p, now), wet = p && p.watered, cy = y - 10;
  ctx.fillStyle = '#8a5a34'; ctx.fillRect(x - w / 2, y - h / 2, w, h);                                 // keret
  ctx.fillStyle = wet ? '#4a2f1e' : '#6b4528'; ctx.fillRect(x - w / 2 + 4, y - h / 2 + 4, w - 8, h - 8);   // föld (öntözve sötétebb)
  ctx.fillStyle = 'rgba(0,0,0,0.16)'; for (let i = 1; i <= 3; i++) ctx.fillRect(x - w / 2 + 8, y - h / 2 + h * i / 4 - 2, w - 16, 4);   // barázdák
  let word = 'VET';
  if (phase === 'ures') {                                                                               // üres: nagy plusz jel
    ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(x - 13, cy); ctx.lineTo(x + 13, cy); ctx.moveTo(x, cy - 13); ctx.lineTo(x, cy + 13); ctx.stroke();
  } else if (phase === 'mag') {
    word = 'MAG'; ctx.fillStyle = '#f0d9a0';
    for (const k of [-1, 0, 1]) { ctx.beginPath(); ctx.ellipse(x + k * 18, cy + (k ? 4 : -4), 5, 8, 0.4, 0, Math.PI * 2); ctx.fill(); }
  } else if (phase === 'hajtas') {
    const grow = PLANT[p.crop].grow, age = plotAge(p, now);
    word = wet ? 'NŐ' : 'ÖNTÖZ'; drawSprout(x, cy + 16, age / grow * 2 - 1);
    if (!wet) drawDrop(x - w / 2 + 18, y - h / 2 + 24, 7);                                              // csepp-jel: most öntözhető
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x + w / 2 - 19, y - h / 2 + 19, 14, 0, Math.PI * 2); ctx.fill();   // hátralévő mp
    ctx.fillStyle = '#2a2320'; ctx.font = 'bold 16px sans-serif'; ctx.fillText(String(Math.ceil(grow - age)), x + w / 2 - 19, y - h / 2 + 20);
  } else {
    word = 'ARAT'; ctx.strokeStyle = '#ffd95a'; ctx.lineWidth = 4; ctx.strokeRect(x - w / 2 + 2, y - h / 2 + 2, w - 4, h - 4);   // arany keret: kész
    drawBigItem(x, cy + 2, p.crop, 2.6);
  }
  ctx.fillStyle = '#fff'; ctx.font = 'bold 18px sans-serif'; ctx.fillText(word, x, y + h / 2 - 15);
}
// a tanya: ágyások, ól, istálló, takarmány-láda (az állatok külön feladat)
let curFarmSeed = 0;                                  // a most rajzolt tanya seedje (a kész termék rajzához)
function drawFarm(ox, oy, rw, rh, seed) {
  curFarmSeed = seed;
  const L = farmLayout(rw, rh), now = farmNow();
  ctx.fillStyle = '#6f8f4a'; ctx.fillRect(ox + 4, oy + 4, rw - 8, rh - 26);                             // füves udvar
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  L.plots.forEach((z, i) => drawPlot(ox + z.x, oy + z.y, z.w, z.h, plotAt(seed, i), now));
  const pen = (z, floor, word) => {                                                                     // karám: szalma + léckeret + szó
    const x = ox + z.x - z.w / 2, y = oy + z.y - z.h / 2;
    ctx.fillStyle = floor; ctx.fillRect(x, y, z.w, z.h);
    ctx.strokeStyle = '#7a4f2a'; ctx.lineWidth = 5; ctx.strokeRect(x + 2.5, y + 2.5, z.w - 5, z.h - 5);
    ctx.fillStyle = '#3a2614'; ctx.font = 'bold 15px sans-serif'; ctx.fillText(word, ox + z.x, y + z.h - 15);
  };
  const ag = farm[seed] ? farm[seed].animals : null;
  L.coop.forEach((z, i) => { pen(z, '#e3c878', 'TYÚK'); drawPenAnimal(ox + z.x, oy + z.y, z, 'tyuk', animalState(ag && ag[i], now), i); });
  pen(L.stall, '#d8b868', 'TEHÉN'); drawPenAnimal(ox + L.stall.x, oy + L.stall.y, L.stall, 'tehen', animalState(ag && ag[2], now), 2);
  L.hutch.forEach((z, i) => { pen(z, '#cfe0a8', 'NYÚL'); drawPenAnimal(ox + z.x, oy + z.y, z, 'nyul', animalState(ag && ag[3 + i], now), 3 + i); });
  L.sheep.forEach((z, i) => { pen(z, '#bfe0a0', 'BÁRÁNY'); drawPenAnimal(ox + z.x, oy + z.y, z, 'juh', animalState(ag && ag[5 + i], now), 5 + i); });
  pen(L.feed, '#b98a4a', 'ETETŐ');
  ctx.fillStyle = '#f0d060'; for (const k of [-1, 0, 1]) { ctx.beginPath(); ctx.arc(ox + L.feed.x + k * 14, oy + L.feed.y - 10, 8, 0, Math.PI * 2); ctx.fill(); }   // takarmány
  const u = farmFx && farmFx.seed === seed ? (time - farmFx.t) / FARM_FX_T : 1;
  if (u >= 0 && u < 1) {                                                                                // öntözés: hulló cseppek; aratás: a termés felszáll
    const z = farmFx.kind === 'termek' ? animalZone(L, farmFx.i) : L.plots[farmFx.i], x = ox + z.x, y = oy + z.y;
    if (farmFx.kind === 'viz') for (let i = 0; i < 6; i++) drawDrop(x + (i - 2.5) * z.w / 7, y - z.h / 2 + 12 + ((u * 2 + i * 0.37) % 1) * (z.h - 24), 5);
    else drawBigItem(x, y - 10 - u * 40, farmFx.crop, 2.6 + u);
  }
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
}
const animalZone = (L, i) => i < 2 ? L.coop[i] : i === 2 ? L.stall : i < 5 ? L.hutch[i - 3] : L.sheep[i - 5];
// az állat teste az origóban (a hívó helyezi és méretezi): tehén / tyúk, a szeme az állapotát mutatja (éhes: szomorú, termel: alszik)
function drawAnimalBody(kind, st) {
  kind = kind === true ? 'tehen' : (kind || 'tyuk');                                                   // a régi igaz/hamis hívás: tehén / tyúk
  const cow = kind === 'tehen', R = (c, x, y, w, h) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); }, E = (c, x, y, rx, ry, rot = 0) => { ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2); ctx.fill(); };
  ctx.fillStyle = 'rgba(0,0,0,0.15)'; ctx.beginPath(); ctx.ellipse(0, 13, 14, 3.5, 0, 0, Math.PI * 2); ctx.fill();
  let ex = 12, ey = -8;
  if (cow) {                                                                                           // tehén: fehér test, foltok, fej, fül, rózsaszín orr
    R('#fbfbf7', -14, -7, 28, 17); R('#3a3a3a', -8, -5, 8, 6); R('#3a3a3a', 4, 1, 7, 6);
    R('#fbfbf7', 12, -10, 11, 13); R('#f2a0a8', 18, -2, 6, 5);
    R('#3a3a3a', 10, -12, 4, 4); R('#7a5a2a', -12, 10, 4, 5); R('#7a5a2a', 8, 10, 4, 5); ex = 17; ey = -6;
  } else if (kind === 'nyul') {                                                                        // nyúl: puha test, két hosszú fül, pamutfarok
    E('#e9e2d6', -1, 3, 11, 8); E('#fbfbf7', -11, 2, 4.5, 4.5); R('#d8c9b4', -6, 9, 5, 4); R('#d8c9b4', 4, 9, 5, 4);
    E('#e9e2d6', 9, -4, 6, 5.5);
    E('#e9e2d6', 6, -16, 2.6, 8, -0.15); E('#e9e2d6', 11, -16, 2.6, 8, 0.2); E('#f4b6c2', 6, -15, 1.2, 5, -0.15); E('#f4b6c2', 11, -15, 1.2, 5, 0.2);
    ctx.fillStyle = '#f08aa0'; ctx.beginPath(); ctx.arc(14.5, -3, 1.6, 0, Math.PI * 2); ctx.fill(); ex = 11; ey = -5;
  } else if (kind === 'juh') {                                                                         // bárány: göndör gyapjú-felhő, sötét arc és lábak
    R('#4a3f38', -8, 8, 3, 7); R('#4a3f38', -1, 8, 3, 7); R('#4a3f38', 6, 8, 3, 7);
    ctx.fillStyle = '#fbf7ec'; for (const [x, y, r] of [[-9, 1, 6.5], [-2, -4, 7], [6, 0, 6.5], [-4, 5, 6.5], [4, 5, 6], [-12, 6, 4.5], [0, 1, 7]]) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); }
    ctx.strokeStyle = '#e2d8c0'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(-2, -4, 7, 0.3, 2.6); ctx.arc(6, 0, 6.5, 0.5, 2.7); ctx.stroke();
    E('#4a3f38', 14, -3, 5.5, 6); E('#3a3028', 9, -8, 2, 3.5, -0.6); E('#3a3028', 18, -8, 2, 3.5, 0.6); E('#fbf7ec', 12, -9, 4, 2.5); ex = 15; ey = -4;
  } else {                                                                                             // tyúk: kerek test, szárny, farktollak, taréj, tarajos fej, csőr, lábak
    ctx.strokeStyle = '#d9ccb4'; ctx.lineWidth = 3.2; ctx.lineCap = 'round'; for (const a of [-0.9, -0.4, 0.1]) { ctx.beginPath(); ctx.moveTo(-9, 1); ctx.lineTo(-9 - Math.cos(a) * 9, 1 - 5 + Math.sin(a) * 9 - 6 * (a + 0.9) * 0); ctx.stroke(); } ctx.lineCap = 'butt';
    E('#fbfbf7', 0, 3, 12, 9); E('#efe7d4', -2, 4, 7, 5, -0.3);                                         // test + szárny
    ctx.fillStyle = '#fbfbf7'; ctx.beginPath(); ctx.arc(10, -6, 5.5, 0, Math.PI * 2); ctx.fill(); R('#fbfbf7', 7, -4, 6, 7);   // fej + nyak
    ctx.fillStyle = '#d6342b'; for (const x of [6.5, 9, 11.5]) { ctx.beginPath(); ctx.arc(x, -12, 2.1, 0, Math.PI * 2); ctx.fill(); }   // taréj
    ctx.beginPath(); ctx.ellipse(14, -1, 1.6, 2.6, 0, 0, Math.PI * 2); ctx.fill();                      // toklyó
    ctx.fillStyle = '#e8a030'; ctx.beginPath(); ctx.moveTo(14.5, -8); ctx.lineTo(20, -6); ctx.lineTo(14.5, -4.5); ctx.closePath(); ctx.fill();   // csőr
    ctx.strokeStyle = '#e8a030'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(-3, 11); ctx.lineTo(-3, 15); ctx.moveTo(3, 11); ctx.lineTo(3, 15); ctx.moveTo(1, 15); ctx.lineTo(6, 15); ctx.moveTo(-5, 15); ctx.lineTo(0, 15); ctx.stroke();   // lábak
    ex = 11.5; ey = -7;
  }
  ctx.strokeStyle = '#222'; ctx.fillStyle = kind === 'juh' ? '#fff' : '#222'; ctx.lineWidth = 1.5;                                                   // szem
  if (st === 'termel') { ctx.beginPath(); ctx.moveTo(ex - 2, ey); ctx.lineTo(ex + 2, ey); ctx.stroke(); }          // pislogó / alvó
  else { ctx.beginPath(); ctx.arc(ex, ey, 1.6, 0, Math.PI * 2); ctx.fill(); }
  ctx.strokeStyle = '#222'; ctx.fillStyle = '#222';
  if (st === 'ehes') { ctx.beginPath(); ctx.arc(ex + 1, ey + 8, 2.5, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke(); ctx.fillStyle = '#6ab8f0'; ctx.beginPath(); ctx.arc(ex - 3, ey + 4, 1.5, 0, Math.PI * 2); ctx.fill(); }   // szomorú száj + könnycsepp
}
// egy állat a karámjában, az állapotát mutatja: éhes = szomorú arc + üres tál, termel = alvó/pislogó, kész = nagy termék + arany keret; mellette a szó
function drawPenAnimal(x, y, z, kind, st, i) {
  const cow = kind === 'tehen', k = cow ? 1.7 : kind === 'juh' ? 1.2 : kind === 'nyul' ? 1.15 : 1.25, ay = y + (cow ? -2 : 2), bob = st === 'termel' ? Math.sin(time * 2 + i) * 1.2 : st === 'kesz' ? -Math.abs(Math.sin(time * 5)) * 3 : 0;
  if (st === 'kesz') { ctx.strokeStyle = '#ffd95a'; ctx.lineWidth = 4; ctx.strokeRect(x - z.w / 2 + 2, y - z.h / 2 + 2, z.w - 4, z.h - 4); }
  ctx.save(); ctx.translate(x - (cow ? 14 : 4), ay + bob); ctx.scale(k, k); drawAnimalBody(kind, st);
  ctx.restore();
  if (st === 'ehes') { ctx.fillStyle = '#8a8a8a'; ctx.beginPath(); ctx.ellipse(x + (cow ? 38 : 0), y + z.h / 2 - 28, 11, 4, 0, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#5a5a5a'; ctx.beginPath(); ctx.ellipse(x + (cow ? 38 : 0), y + z.h / 2 - 29, 8, 2.5, 0, 0, Math.PI * 2); ctx.fill(); }
  if (st === 'termel') { ctx.fillStyle = '#fff'; ctx.font = 'bold 12px sans-serif'; ctx.fillText('z', x + z.w / 2 - 16, y - z.h / 2 + 30 + Math.sin(time * 2) * 2); }
  if (st === 'kesz') drawBigItem(x + (cow ? 44 : 22), y - 6, makesOf(curFarmSeed, i), 2.0);
  const word = st === 'ehes' ? 'ÉHES' : st === 'termel' ? 'TERMEL' : 'KÉSZ';
  ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(x - 28, y - z.h / 2 + 5, 56, 18);
  ctx.fillStyle = '#fff'; ctx.font = 'bold 13px sans-serif'; ctx.fillText(word, x, y - z.h / 2 + 15);
}
// egy bolti áru kis ikonja
function drawGood(sx, sy, name) {
  if (name === 'himtojas') {                         // karácsonyi mintás hímzett tojás: piros alap, zöld fenyő-sorok, arany csillag
    ctx.fillStyle = '#c0392b'; ctx.beginPath(); ctx.ellipse(sx, sy, 6, 8, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#2e8b4a'; for (const [y, w] of [[-3, 2.5], [0, 3.5], [3, 4.5]]) { ctx.beginPath(); ctx.moveTo(sx - w, y + sy + 2); ctx.lineTo(sx, y + sy - 2); ctx.lineTo(sx + w, y + sy + 2); ctx.closePath(); ctx.fill(); }
    ctx.fillStyle = '#f5d142'; ctx.fillRect(sx - 1, sy - 6, 2, 2); ctx.fillStyle = '#fff'; for (const x of [-4, 4]) ctx.fillRect(sx + x - 0.5, sy + 4, 1.5, 1.5); return;
  }
  if (name === 'vaj') { ctx.fillStyle = '#f7dc6f'; ctx.fillRect(sx - 8, sy - 3, 16, 9); ctx.fillStyle = '#fbe99b'; ctx.fillRect(sx - 8, sy - 6, 16, 4); ctx.fillStyle = '#d4ac0d'; ctx.fillRect(sx - 8, sy + 4, 16, 2); return; }
  if (name === 'smoothie') {                         // pohár rózsaszín smoothie-val és szívószállal
    ctx.fillStyle = 'rgba(220,240,255,0.9)'; ctx.beginPath(); ctx.moveTo(sx - 6, sy - 6); ctx.lineTo(sx + 6, sy - 6); ctx.lineTo(sx + 4.5, sy + 8); ctx.lineTo(sx - 4.5, sy + 8); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ee6fa0'; ctx.beginPath(); ctx.moveTo(sx - 5.3, sy - 2); ctx.lineTo(sx + 5.3, sy - 2); ctx.lineTo(sx + 4.4, sy + 7.4); ctx.lineTo(sx - 4.4, sy + 7.4); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#3fa86a'; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.moveTo(sx + 1, sy + 3); ctx.lineTo(sx + 4, sy - 10); ctx.stroke(); return;
  }
  if (name === 'csokinyuszi') { ctx.fillStyle = '#7b4a2c'; ctx.beginPath(); ctx.ellipse(sx, sy + 2, 5, 6, 0, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.arc(sx, sy - 6, 3.6, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.ellipse(sx - 2, sy - 12, 1.4, 4, -0.2, 0, Math.PI * 2); ctx.ellipse(sx + 2, sy - 12, 1.4, 4, 0.2, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#e0453a'; ctx.fillRect(sx - 4, sy - 2, 8, 2); return; }
  if (name === 'vattacukor') { ctx.fillStyle = '#f2b6d0'; for (const [x, y, r] of [[0, -6, 6], [-5, -2, 5], [5, -2, 5], [0, -1, 5]]) { ctx.beginPath(); ctx.arc(sx + x, sy + y, r, 0, Math.PI * 2); ctx.fill(); } ctx.fillStyle = '#c99a6a'; ctx.fillRect(sx - 1, sy + 2, 2, 8); return; }
  const C = (c, x, y, r) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(sx + x, sy + y, r, 0, Math.PI * 2); ctx.fill(); }, R = (c, x, y, w, h) => { ctx.fillStyle = c; ctx.fillRect(sx + x, sy + y, w, h); };
  if (name === 'banan') { ctx.strokeStyle = '#f2d23a'; ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.beginPath(); ctx.arc(sx, sy - 2, 8, Math.PI * 0.2, Math.PI * 0.85); ctx.stroke(); ctx.lineCap = 'butt'; return; }
  if (name === 'alma') { C('#d6342b', 0, 1, 6); R('#6b4a2c', -1, -8, 2, 4); ctx.fillStyle = '#4cb85c'; ctx.beginPath(); ctx.ellipse(sx + 3, sy - 6, 3, 1.5, -0.5, 0, Math.PI * 2); ctx.fill(); return; }
  if (name === 'eper') { ctx.fillStyle = '#e0304a'; ctx.beginPath(); ctx.moveTo(sx - 6, sy - 3); ctx.lineTo(sx + 6, sy - 3); ctx.lineTo(sx, sy + 8); ctx.closePath(); ctx.fill(); R('#4cb85c', -4, -6, 8, 3); R('#fff3c4', -2, 0, 1.5, 1.5); R('#fff3c4', 2, 2, 1.5, 1.5); return; }
  if (name === 'gorogdinnye') { ctx.fillStyle = '#3f9a4a'; ctx.beginPath(); ctx.arc(sx, sy - 2, 9, 0, Math.PI); ctx.closePath(); ctx.fill(); ctx.fillStyle = '#e0453a'; ctx.beginPath(); ctx.arc(sx, sy - 2, 7, 0, Math.PI); ctx.closePath(); ctx.fill(); R('#222', -3, 1, 1.5, 2); R('#222', 2, 1, 1.5, 2); return; }
  if (name === 'szolo') { for (const [x, y] of [[-4, -3], [0, -3], [4, -3], [-2, 1], [2, 1], [0, 5]]) C('#7a3fb0', x, y, 3); R('#4cb85c', -1, -9, 2, 4); return; }
  if (name === 'narancs') { C('#f28c28', 0, 1, 6.5); C('#4cb85c', 0, -6, 1.8); return; }
  if (name === 'kenyer') { ctx.fillStyle = '#c98a3a'; ctx.beginPath(); ctx.ellipse(sx, sy + 1, 10, 6, 0, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = '#a8692a'; ctx.lineWidth = 1.5; for (const x of [-4, 0, 4]) { ctx.beginPath(); ctx.moveTo(sx + x - 1, sy - 3); ctx.lineTo(sx + x + 1, sy + 3); ctx.stroke(); } return; }
  if (name === 'sajt') { ctx.fillStyle = '#f4c542'; ctx.beginPath(); ctx.moveTo(sx - 8, sy + 5); ctx.lineTo(sx + 8, sy + 5); ctx.lineTo(sx + 8, sy - 3); ctx.closePath(); ctx.fill(); C('#d9a82a', 3, 2, 1.6); C('#d9a82a', -2, 4, 1.2); return; }
  if (name === 'sutemeny') { R('#f2d0a0', -7, -1, 14, 7); R('#7b4a2c', -7, -4, 14, 4); C('#e0304a', 0, -6, 2.5); R('#fff', -7, 2, 14, 1.5); return; }
  if (name === 'repa') { ctx.fillStyle = '#e07b2c'; ctx.beginPath(); ctx.moveTo(sx - 5, sy - 7); ctx.lineTo(sx + 5, sy - 3); ctx.lineTo(sx - 4, sy + 7); ctx.closePath(); ctx.fill(); ctx.strokeStyle = '#3f7d46'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(sx - 5, sy - 7); ctx.lineTo(sx - 8, sy - 12); ctx.stroke(); }
  else if (name === 'paradicsom') { ctx.fillStyle = '#d6342b'; ctx.beginPath(); ctx.arc(sx, sy, 6, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = '#3f7d46'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(sx, sy - 6); ctx.lineTo(sx, sy - 9); ctx.stroke(); }
  else if (name === 'virsli') { ctx.fillStyle = '#c9705a'; ctx.beginPath(); ctx.ellipse(sx, sy, 8, 3.5, 0.4, 0, Math.PI * 2); ctx.fill(); }
  else if (name === 'uborka') { ctx.fillStyle = '#3f7d46'; ctx.beginPath(); ctx.ellipse(sx, sy, 9, 3.5, 0.5, 0, Math.PI * 2); ctx.fill(); }
  else if (name === 'tej') { ctx.fillStyle = '#fbfbf7'; ctx.fillRect(sx - 5, sy - 4, 10, 12); ctx.fillRect(sx - 3, sy - 9, 6, 5); ctx.strokeStyle = '#8fa6b8'; ctx.lineWidth = 1; ctx.strokeRect(sx - 5, sy - 4, 10, 12); ctx.fillStyle = '#4a8fe0'; ctx.fillRect(sx - 4, sy - 11, 8, 3); ctx.fillRect(sx - 5, sy, 10, 4); }   // tejesüveg
}
// a bolt: polcok + az áru rajtuk, pult + kasszagép, kosár-zóna és a kosár tartalma/összege
function shopLabel(txt, x, y) {                          // fehér felirat sötét kerettel: a világos padlón is olvasható
  ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(30,22,14,0.9)'; ctx.strokeText(txt, x, y); ctx.fillStyle = '#fff'; ctx.fillText(txt, x, y);
}
function drawWare(id, x, y, size) {                      // egy áru nagy ikonja (étel / ruha / holmi), kb. size × size px
  if (isCloth(id)) { drawProductIcon(id, x, y, size); return; }
  if (isDecor(id)) { drawDecor(id, x, y, size); return; }
  const k = size / (id === 'kenyer' ? 20 : 18); ctx.save(); ctx.translate(x, y + size * 0.04); ctx.scale(k, k); drawItem(0, 0, id); ctx.restore();
}
function shopCounter(z, ox, oy, txt, col) {              // pult felirattal
  const x = ox + z.x - z.w / 2, y = oy + z.y - z.h / 2;
  ctx.fillStyle = '#8a6a48'; ctx.fillRect(x, y, z.w, z.h); ctx.fillStyle = '#a98558'; ctx.fillRect(x, y, z.w, 6);
  ctx.fillStyle = col; ctx.fillRect(x, y + z.h - 20, z.w, 20);
  ctx.fillStyle = '#fff'; ctx.font = 'bold 13px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(txt, ox + z.x, y + z.h - 5);
}
function drawShop(ox, oy, rw, rh) {
  const L = shopLayout(rw, rh), q = menuActive() ? null : shopTarget(L, player.ix, player.iy);
  ctx.fillStyle = '#d9cfbd'; ctx.fillRect(ox, oy, rw, rh);                                           // világos, kockás padló
  ctx.fillStyle = '#c6bba6'; for (let cy = 0; cy < rh; cy += 40) for (let cx = (cy / 40) % 2 ? 0 : 40; cx < rw; cx += 80) ctx.fillRect(ox + cx, oy + cy, Math.min(40, rw - cx), Math.min(40, rh - cy));
  for (const s of L.shelves) {                                                                       // polc: hátfal, deszka az árakkal, fölötte a részleg neve
    const x0 = ox + s.x - s.w / 2, y0 = oy + s.y - s.h / 2, [name, col] = DEPT[s.dept];
    ctx.fillStyle = '#ead9bd'; ctx.fillRect(x0, y0 - 60, s.w, 60); ctx.strokeStyle = '#b89368'; ctx.lineWidth = 2; ctx.strokeRect(x0, y0 - 60, s.w, 60);
    ctx.fillStyle = '#7a5a3a'; ctx.fillRect(x0, y0, s.w, s.h); ctx.fillStyle = '#946f48'; ctx.fillRect(x0, y0, s.w, 3);
    ctx.fillStyle = col; ctx.fillRect(x0, y0 - 75, 14 + name.length * 9, 15); ctx.fillStyle = '#fff'; ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'left'; ctx.fillText(name, x0 + 6, y0 - 63);
    ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'center';
    for (const g of s.goods) {
      const sale = saleNow(g.name); if (sale) { ctx.fillStyle = '#ffd23f'; ctx.fillRect(ox + g.x - g.zone.w / 2 + 1, y0 - 59, g.zone.w - 2, 58); ctx.fillStyle = '#d62f3d'; ctx.fillRect(ox + g.x - g.zone.w / 2 + 1, y0 + 1, g.zone.w - 2, s.h - 2); }   // az akciós áru háttere és ára
      const x = ox + g.x, y = oy + g.y, own = ownsWare(g.name), n = player.basket[g.name] || 0;
      if (q && q.g && q.g.name === g.name) { ctx.fillStyle = 'rgba(255,214,90,0.75)'; ctx.fillRect(x - g.zone.w / 2 + 1, y0 - 59, g.zone.w - 2, 58); }   // amelyik előtt állsz
      drawWare(g.name, x, y, WARE_SIZE);
      ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = own ? '#9fe6a8' : '#fff'; ctx.fillText(own ? (isCloth(g.name) ? (worn(g.name) ? 'LE' : 'FEL') : '✓') : `${wareOf(g.name).price} Ft`, x, y0 + 13);
      if (n) { ctx.fillStyle = '#c7563f'; ctx.beginPath(); ctx.arc(x + 20, y0 - 50, 9, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#fff'; ctx.fillText(String(n), x + 20, y0 - 46); }   // ennyi van a kosárban
    }
  }
  ctx.fillStyle = '#7d5a2c'; ctx.fillRect(ox + L.exit.x - 26, oy + L.exit.y - 14, 52, 20); ctx.fillStyle = '#4a2f1c'; ctx.fillRect(ox + L.exit.x - 22, oy + L.exit.y - 10, 44, 16);   // a kijárat ajtaja (a padló fölött)
  shopCounter(L.counter, ox, oy, 'PÉNZTÁR (E)', '#2f6b3a');
  const cx = ox + L.counter.x + 26, cy = oy + L.counter.y - L.counter.h / 2;
  ctx.fillStyle = '#3a4048'; ctx.fillRect(cx - 12, cy - 8, 26, 18); ctx.fillStyle = '#9fe0a0'; ctx.fillRect(cx - 9, cy - 5, 20, 6);                       // kasszagép
  shopCounter(L.sell, ox, oy, '💰 ELAD (E)', '#a8641f');
  const b = L.basketSpot, bx = ox + b.x, by = oy + b.y;
  drawBasket(bx, by, b.w, b.h, Object.keys(player.basket)); shopLabel('KOSÁR (E)', bx, by + b.h / 2 + 14);
  if (q && q.k === 'elad') {                                                                       // a felvásárlónál: kártyák az eladható fajtákról (kép + szó + nagy szám), a pulttól balra
    const have = carried(), ks = sellable(have), cw = 64, x0 = ox + L.sell.x - L.sell.w / 2 - 6 - cw / 2;
    ks.forEach((k, i) => drawWordCard(x0 - (ks.length - 1 - i) * (cw + 4), oy + L.sell.y + 44, k, FOODS[k].label.toUpperCase(), `${have[k]} × ${SELL_PRICE[k]}`));
  }
  if (q && q.k === 'fizet' && countSum(player.basket)) shopLabel(`${basketTotal()} Ft`, ox + L.counter.x, oy + L.counter.y - 66);
  ctx.textAlign = 'left';
}
// a napi akció plakátjai a szoba mellett, a képernyő bal és jobb szélén (kettő-kettő); keskeny szélnél kisebbek, 56 px alatt elmaradnak (a polcon akkor is sárga az akciós áru)
function salePosters(w, h, r) {                         // [{ x, y, w, h, i }]: egy forrás a rajznak és a koppintásnak
  const V = roomView(r), left = V.cx - r.rw * V.k / 2 - 8, right = w - (V.cx + r.rw * V.k / 2) - 8, top = 56, out = [];
  if (!r.sale || !r.sale.length || menuActive()) return out;
  for (const [side, free] of [[0, left], [1, right]]) {
    const bottom = side && touchMode ? h - 108 : h - 40, fit = n => Math.min((bottom - top - 10 * (n - 1)) / n, (free - 14) * 1.35, 250);   // érintős módban jobb alul az E-gomb helye marad
    const n = fit(2) / 1.35 >= 60 ? 2 : 1, ph = fit(n), pw = ph / 1.35; if (pw < 56) continue;                                               // ha kettő nem fér olvashatóan, egy nagyobb van ott
    const x = side ? w - free / 2 - 4 : free / 2 + 4, gap = Math.min(24, bottom - top - 2 * ph), y0 = n > 1 ? (top + bottom) / 2 - ph - gap / 2 : (top + bottom - ph) / 2;
    for (let k = 0; k < n; k++) out.push({ x: x - pw / 2, y: y0 + k * (ph + gap), w: pw, h: ph, i: side * 2 + k });
  }
  if (r.sale.length < SALE_N) { out.sort((a, b) => a.i % 2 - b.i % 2 || a.i - b.i); out.length = Math.min(out.length, r.sale.length); out.forEach((p, n) => { p.i = n; }); }   // kevés akció: felváltva balra-jobbra, kimaradó plakát nélkül
  return out;
}
const POSTER_COLORS = [['#ff8fb8', '#ffe3ee'], ['#5fc4e8', '#def4fc'], ['#8fd06a', '#e8f7dd'], ['#ffb347', '#fff0d6']];
function drawSalePosters(r) {
  for (const P of salePosters(W, H, r)) {
    const s = r.sale[P.i], [col, pale] = POSTER_COLORS[P.i], u = P.w / 100, own = ownsWare(s.id), text = (t, x, y, f, c) => { ctx.font = `bold ${Math.max(9, Math.round(f * u))}px sans-serif`; ctx.fillStyle = c; ctx.fillText(t, x * u, y * u, 90 * u); };
    ctx.save(); ctx.translate(P.x, P.y); ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(3 * u, 4 * u, P.w, P.h); ctx.fillStyle = col; ctx.fillRect(0, 0, P.w, P.h); ctx.fillStyle = pale; ctx.fillRect(5 * u, 25 * u, 90 * u, P.h - 30 * u);
    for (let k = 0; k < 10; k++) { const a = k * Math.PI / 5 + time * 0.15, b = a + Math.PI / 10; ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.beginPath(); ctx.moveTo(50 * u, 58 * u); ctx.lineTo((50 + 32 * Math.cos(a)) * u, (58 + 32 * Math.sin(a)) * u); ctx.lineTo((50 + 32 * Math.cos(b)) * u, (58 + 32 * Math.sin(b)) * u); ctx.closePath(); ctx.fill(); }   // napsugarak az áru mögött
    text('AKCIÓ!', 50, 19, 18, '#fff'); drawWare(s.id, 50 * u, 58 * u, 50 * u); text(wareOf(s.id).label, 50, 102, 12.5, '#3a2a10');
    if (own) text('✓ MEGVAN', 50, 122, 15, '#2f7d3a');
    else {
      text(`${s.old}`, 21, 121, 14, '#8a7a68'); ctx.strokeStyle = '#d62f3d'; ctx.lineWidth = 2 * u; ctx.beginPath(); ctx.moveTo(8 * u, 121 * u); ctx.lineTo(34 * u, 112 * u); ctx.stroke();
      ctx.fillStyle = '#d62f3d'; ctx.fillRect(38 * u, 105 * u, 56 * u, 22 * u); text(`${s.price} Ft`, 66, 122, 17, '#fff');
    }
    for (const [x, y] of [[7, 7], [93, 7]]) { ctx.fillStyle = '#e8e2d4'; ctx.beginPath(); ctx.arc(x * u, y * u, 2.6 * u, 0, Math.PI * 2); ctx.fill(); }   // rajzszögek
    ctx.restore();
  }
  ctx.textAlign = 'left';
}
function salePosterTap(sx, sy) {                        // plakátra koppintva a játékos az akciós áru polcához megy
  const r = player.inHouse, P = r && r.sale && salePosters(W, H, r).find(q => sx >= q.x && sx <= q.x + q.w && sy >= q.y && sy <= q.y + q.h); if (!P) return false;
  const g = shopLayout(r.rw, r.rh).goods.find(q => q.name === r.sale[P.i].id); if (g) navSet({ x: g.zone.x, y: g.zone.y + 34 }, [], true); else showMsg('MÁR ELFOGYOTT');   // közben évszak váltott
  return true;
}
function drawBasket(x, y, w, h, ids) {                   // fonott kosár, a tetején kilátszik, ami benne van
  ctx.strokeStyle = '#7a5a2a'; ctx.lineWidth = Math.max(1.5, w / 20); ctx.beginPath(); ctx.ellipse(x, y - h / 2 + 2, w * 0.36, h * 0.75, 0, Math.PI, 0); ctx.stroke();
  const n = Math.min(4, ids.length); for (let i = 0; i < n; i++) drawWare(ids[ids.length - n + i], x + (i - (n - 1) / 2) * w * 0.22, y - h * 0.5, w * 0.34);
  ctx.fillStyle = '#b98a4a'; ctx.beginPath(); ctx.moveTo(x - w / 2, y - h * 0.25); ctx.lineTo(x + w / 2, y - h * 0.25); ctx.lineTo(x + w * 0.4, y + h / 2); ctx.lineTo(x - w * 0.4, y + h / 2); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#8f6630'; ctx.lineWidth = Math.max(1, w / 40); ctx.beginPath(); for (let i = 1; i < 3; i++) { ctx.moveTo(x - w * 0.46, y - h * 0.25 + i * h * 0.25); ctx.lineTo(x + w * 0.46, y - h * 0.25 + i * h * 0.25); } ctx.stroke();
}
function drawShopFront(ox, oy, r) {                      // a szereplők után: a játékos kosara a kezében, a kijelölt áru kártyája, az átadott holmi röpte
  const q = menuActive() ? null : shopTarget(shopLayout(r.rw, r.rh), player.ix, player.iy);
  if (countSum(player.basket)) drawBasket(ox + player.ix - 14, oy + player.iy - 1, 20, 12, Object.keys(player.basket));
  if (q && q.k === 'aru') {
    const id = q.g.name, own = ownsWare(id), x = Math.max(ox + 40, Math.min(ox + r.rw - 40, ox + player.ix + (player.ix > r.rw - 120 ? -58 : 58)));
    drawWordCard(x, oy + Math.min(r.rh - 4, player.iy + 34), id, wareOf(id).label, own ? (isCloth(id) ? (worn(id) ? 'LEVESZ' : 'FELVESZ') : 'MEGVAN') : `${wareOf(id).price} Ft`);
  }
  if (shopFx) {
    const u = (time - shopFx.t) / SHOP_FX_T; if (!(u >= 0 && u < 1)) { shopFx = null; return; }
    shopFx.ids.forEach((id, i) => { const v = Math.max(0, Math.min(1, u * 1.4 - i * 0.12)); drawWare(id, ox + shopFx.from.x + (shopFx.to.x - shopFx.from.x) * v, oy + shopFx.from.y + (shopFx.to.y - shopFx.from.y) * v - Math.sin(v * Math.PI) * 22, 20); });
  }
}
// kép + NAGYBETŰS szó kártya (gyerekbarát): a (cx, bottom) alsó középpont fölé rajzol; a `sub` egy nagy szám alatta (pl. „3 × 25”)
function drawWordCard(cx, bottom, icon, word, sub) {
  const w = 64, h = sub ? 78 : 58, x = cx - w / 2, y = bottom - h;
  ctx.fillStyle = 'rgba(255,250,235,0.95)'; ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = '#8a5a1f'; ctx.lineWidth = 2; ctx.strokeRect(x, y, w, h);
  drawWare(icon, cx, y + 20, 32);                          // nagy kép
  ctx.textAlign = 'center'; ctx.fillStyle = '#3a2a10'; ctx.font = 'bold 13px sans-serif'; ctx.fillText(word, cx, y + 44, w - 6);   // a hosszú szó (PARADICSOM) összehúzva fér a kártyára
  if (sub) { ctx.font = 'bold 16px sans-serif'; ctx.fillStyle = '#b3261e'; ctx.fillText(sub, cx, y + 68); }
}
// iroda/gyár: asztalok + székek
function drawWork(ox, oy, rw, rh, kind, npcs = []) {
  const L = workLayout(rw, rh, kind), made = myFactory();
  for (let i = 0; i < L.tables.length; i++) {
    const t = L.tables[i];
    drawStools(ox, oy, t);
    ctx.fillStyle = '#7a6a52'; ctx.fillRect(ox + t.x - t.w / 2, oy + t.y - t.h / 2, t.w, t.h);          // asztallap
    ctx.fillStyle = '#5a4d3a'; ctx.fillRect(ox + t.x - t.w / 2, oy + t.y + t.h / 2 - 4, t.w, 4);        // asztal-él
    if (kind === 'gyar') {                                                                              // gép: a dolgozóé és/vagy a játékosé a saját folyamatát mutatja
      const here = player.sitting === i && player.inHouse && player.inHouse.room && player.inHouse.room.work === 'gyar', d = here ? myProduct(player.weave.kind) : null, w = d ? player.weave.kind : null;
      const n = npcs.find(q => q.seat && q.seat.table === i), S = loomSlots(t, !!n && here, player.seat ? player.seat.side : 'n');
      if (n) drawLoom(ox + S.npc.x, oy + S.npc.y, S.npc.w, S.npc.h, n.item, n.p, time, { made });
      if (here || !n) drawLoom(ox + S.me.x, oy + S.me.y, S.me.w, S.me.h, w, d ? player.weave.t / d.time : 0, time, here ? { made, done: player.weave.done, last: player.weave.last } : { made });
    }
  }
}
// ===== Gyári termékek ikonjai =====
// Minden rajz egy ±10 egységes négyzetben készül; a `b` ecset (iconBrush) méretezi és tolja a helyére.
// b.shape(szín, …pontok): zárt alak vékony körvonallal; pont = [x, y] egyenes vagy [vx, vy, x, y] ív (v = vezérlőpont)
function iconBrush(cx, cy, size) {
  const u = size / 20, X = v => cx + v * u, Y = v => cy + v * u, EDGE = '#3a2a22';
  const edge = () => { ctx.strokeStyle = EDGE; ctx.lineWidth = 0.9 * u; ctx.stroke(); };
  return {
    shape(col, ...pts) { ctx.fillStyle = col; ctx.beginPath(); pts.forEach((p, i) => !i ? ctx.moveTo(X(p[0]), Y(p[1])) : p.length === 4 ? ctx.quadraticCurveTo(X(p[0]), Y(p[1]), X(p[2]), Y(p[3])) : ctx.lineTo(X(p[0]), Y(p[1]))); ctx.closePath(); ctx.fill(); edge(); },
    circ(col, x, y, r, line = true) { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(X(x), Y(y), r * u, 0, Math.PI * 2); ctx.fill(); if (line) edge(); },
    box(col, x, y, w, h, line = true) { ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(X(x), Y(y)); ctx.lineTo(X(x + w), Y(y)); ctx.lineTo(X(x + w), Y(y + h)); ctx.lineTo(X(x), Y(y + h)); ctx.closePath(); ctx.fill(); if (line) edge(); },
    line(col, w, ...pts) { ctx.strokeStyle = col; ctx.lineWidth = w * u; ctx.beginPath(); pts.forEach((p, i) => !i ? ctx.moveTo(X(p[0]), Y(p[1])) : p.length === 4 ? ctx.quadraticCurveTo(X(p[0]), Y(p[1]), X(p[2]), Y(p[3])) : ctx.lineTo(X(p[0]), Y(p[1]))); ctx.stroke(); },
  };
}
const PRODUCT_ICONS = {
  zokni(b) {
    b.shape('#f07fae', [-5, -9], [3, -9], [3, 0.5], [9.5, 2.5, 9.5, 6], [9.5, 9, 6, 9], [-1, 9], [-5, 8.5, -5, 4]);
    b.box('#fff', -5.6, -9.5, 9.2, 3.6); b.line('#fff', 1.6, [-4.4, -2.6], [2.4, -2.6]); b.line('#fff', 1.6, [6.6, 3.4], [5.4, 6, 6.6, 8.4]);
  },
  sapka(b) {
    b.shape('#4a9be0', [-8, 4], [-8, -6, 0, -6], [8, -6, 8, 4]);
    b.line('#ffd84a', 1.8, [-7, -0.6], [-3.5, 2], [0, -0.6], [3.5, 2], [7, -0.6]);
    b.box('#fff', -9.4, 3.4, 18.8, 5); b.circ('#ffd84a', 0, -6.8, 2.9);
  },
  kesztyu(b) {
    b.shape('#5cbf6a', [-3.6, 6], [-3.6, 3.4], [-9.4, 1.4, -9.4, -2], [-9, -5, -6.4, -4], [-4.6, -3, -3.6, -1.4], [-4.4, -9.6, 2, -9.6], [8.4, -9.6, 7.4, -1], [6.6, 6]);
    b.box('#fff', -4.6, 5, 12.2, 4.4); b.line('#fff', 1.4, [2, -5.6], [2, 0.4]); b.line('#fff', 1.4, [-0.8, -2.6], [4.8, -2.6]);
  },
  pulover(b) {
    b.shape('#a56ad6', [-3.6, -8.4], [0, -4.6, 3.6, -8.4], [6.4, -7.4], [9.8, 4.6], [6.6, 5.6], [5, -0.4], [5, 8.8], [-5, 8.8], [-5, -0.4], [-6.6, 5.6], [-9.8, 4.6], [-6.4, -7.4]);
    b.box('#ffd84a', -4.6, 0.6, 9.2, 2.6, false); b.line('#7d45ad', 1.4, [-4.6, 7.2], [4.6, 7.2]); b.line('#fff', 1.4, [-3.4, -7.6], [0, -4.2, 3.4, -7.6]);
  },
  nadrag(b) {
    b.shape('#3f73c4', [-6, -9.2], [6, -9.2], [7.8, 9.2], [1.8, 9.2], [0, -1.6], [-1.8, 9.2], [-7.8, 9.2]);
    b.box('#8a5a2a', -6.2, -9.4, 12.4, 2.8); b.box('#ffd84a', -1.3, -9, 2.6, 2, false);
    b.line('#cfe0ff', 1, [-5.8, -3.4], [-3, -3.4, -2.6, -6]); b.line('#cfe0ff', 1, [5.8, -3.4], [3, -3.4, 2.6, -6]);
  },
  kabat(b) {
    b.shape('#d9483b', [-4, -8.6], [4, -8.6], [7, -7], [10, 4], [7, 5.4], [5.6, -0.4], [7.4, 9.4], [-7.4, 9.4], [-5.6, -0.4], [-7, 5.4], [-10, 4], [-7, -7]);
    b.line('#3a2a22', 0.9, [0, -5], [0, 9.2]); b.shape('#f3e3c4', [-4.6, -9.2], [0, -4.4], [4.6, -9.2], [5.6, -6], [0, -1.6], [-5.6, -6]);   // meleg gallér
    for (const y of [1, 4, 7]) b.circ('#ffd84a', 2.2, y, 1.1, false);
    b.line('#8f2219', 1.2, [-5.2, 4], [-2.4, 4]);
  },
  kocka(b) {                                             // építőkocka: test, tető és bütykök
    b.box('#e8b400', -7.6, -7.6, 4.2, 4.6); b.box('#e8b400', -1.4, -7.6, 4.2, 4.6); b.box('#e8b400', 4.4, -7.6, 4.2, 4.6);
    b.shape('#ffe06a', [-9.4, -1], [-7.4, -4], [9.4, -4], [9.4, -4], [7, -1]); b.shape('#c99700', [7, -1], [9.4, -4], [9.4, 5.6], [7, 8.6]);
    b.box('#ffc91f', -9.4, -1, 16.4, 9.6);
  },
  plusz(b) {                                             // plüssmackó
    const C = '#b97a43', L = '#f0cfa0';
    for (const k of [-1, 1]) { b.circ(C, k * 4.8, -7.2, 2.5); b.circ(L, k * 4.8, -7.2, 1.1, false); b.circ(C, k * 6, 3, 2.3); b.circ(C, k * 4, 7.6, 2.2); }
    b.circ(C, 0, 4.4, 5); b.circ(L, 0, 4.8, 2.9, false); b.circ(C, 0, -3.6, 5.6); b.circ(L, 0, -1.8, 2.4, false);
    for (const k of [-1, 1]) b.circ('#2a1c14', k * 2.4, -4.6, 0.9, false);
    b.circ('#2a1c14', 0, -2.6, 1, false);
  },
  kisauto(b) {
    b.shape('#e8493f', [-9.6, 5], [-9.6, 0.4], [-6, -0.6], [-3.6, -5.8], [3.6, -5.8], [6, -0.6], [9.6, 0.6], [9.6, 5]);
    b.shape('#bfe6fa', [-4.4, -0.8], [-2.6, -4.4], [-0.5, -4.4], [-0.5, -0.8]); b.shape('#bfe6fa', [0.7, -0.8], [0.7, -4.4], [2.6, -4.4], [4.4, -0.8]);
    b.circ('#ffd84a', 8.2, 2.2, 1.1, false);
    for (const k of [-1, 1]) { b.circ('#2e2e36', k * 5.2, 5, 2.9); b.circ('#e6e6ea', k * 5.2, 5, 1.2, false); }
  },
  baba(b) {                                              // divatbaba: hosszú haj, rózsaszín ruha
    b.shape('#f2c33c', [-4.4, 0.6], [-5.6, -9.8, 0, -9.8], [5.6, -9.8, 4.4, 0.6]);
    b.line('#f3c9a5', 1.8, [-1.6, 6], [-1.6, 9.2]); b.line('#f3c9a5', 1.8, [1.6, 6], [1.6, 9.2]); b.line('#f3c9a5', 1.7, [-1.8, 0], [-6.4, 3.6]); b.line('#f3c9a5', 1.7, [1.8, 0], [6.4, 3.6]);
    b.circ('#f9d5b5', 0, -5, 3.1); b.shape('#ff5fa8', [-2.2, -1.4], [2.2, -1.4], [1.6, 1.4], [6.2, 7.2], [-6.2, 7.2], [-1.6, 1.4]);
    b.line('#fff', 1, [-1.7, 1.6], [1.7, 1.6]); for (const k of [-1, 1]) b.circ('#2a1c14', k * 1.2, -5.2, 0.55, false);
    b.line('#d6342b', 0.7, [-1, -3.7], [0, -3, 1, -3.7]);
  },
  nintendo(b) {                                          // kézi játékkonzol: kék és piros fogó, középen a képernyő
    b.box('#2f8fe0', -9.8, -5.6, 5.2, 11.2); b.box('#e0453a', 4.6, -5.6, 5.2, 11.2); b.box('#2b2b33', -5, -6.4, 10, 12.8); b.box('#9fe8c4', -3.8, -5, 7.6, 9.6, false);
    b.circ('#fff', -7.2, -2, 1, false); b.circ('#fff', 7.2, 2, 1, false); b.circ('#2b2b33', -7.2, 2.4, 0.9, false); b.circ('#2b2b33', 7.2, -2.4, 0.9, false);
    b.line('#e0453a', 1, [-2.4, 2.8], [0, -1.6], [2.4, 2.8]);
  },
  fejhallgato(b) {
    b.line('#3a2a22', 3.6, [-7, 1.5], [-7.4, -8.4, 0, -8.4], [7.4, -8.4, 7, 1.5]); b.line('#39b8c9', 2, [-7, 1.5], [-7.4, -8.4, 0, -8.4], [7.4, -8.4, 7, 1.5]);
    for (const k of [-1, 1]) { b.box('#ff8a3c', k * 7 - 2.6, -0.6, 5.2, 9.4); b.box('#4a4a56', k * 3.9 - 0.9, 0.6, 1.8, 7); }
  },
  okosora(b) {
    b.box('#ff7fae', -3.8, -9.8, 7.6, 19.6); b.box('#3c3c48', -6.8, -6.4, 13.6, 12.8); b.box('#8fe0ff', -5, -4.6, 10, 9.2, false); b.box('#c9ccd6', 6.8, -1.6, 1.8, 3.2);
    b.line('#1c2a4a', 1.3, [0, -3.2], [0, 0.4], [2.8, 1.8]);
  },
  telefon(b) {
    b.box('#5b4fc4', -5.6, -9.6, 11.2, 19.2); b.box('#eaf6ff', -4.2, -7.4, 8.4, 13.4, false);
    ['#ff6b5e', '#ffc93c', '#4cc26a', '#4a9be0', '#ff7fae', '#a56ad6'].forEach((c, i) => b.box(c, -3.4 + (i % 2) * 3.8, -6.4 + Math.floor(i / 2) * 4, 3, 3, false));   // színes alkalmazások
    b.circ('#fff', 0, 7.8, 1, false);
  },
  tablet(b) {                                            // fekvő, széles képernyő egy képpel
    b.box('#4a4a56', -9.8, -7.2, 19.6, 14.4); b.box('#a9e1ff', -7.8, -5.6, 14.2, 11.2, false); b.circ('#ffd23c', 2.8, -2.4, 1.9, false);
    b.shape('#4cb85c', [-7.8, 5.6], [-7.8, 2.4], [-4, -2.4, 0, 2.2], [3.4, -0.4, 6.4, 2.6], [6.4, 5.6]); b.circ('#fff', 8.1, 0, 0.8, false);
  },
};
// egy termék ikonja (cx, cy) köré, size × size méretben; ismeretlen névre nem rajzol
function drawProductIcon(name, cx, cy, size) { if (hasOwn(PRODUCT_ICONS, name)) PRODUCT_ICONS[name](iconBrush(cx, cy, size)); }
const PRODUCT_FACTORY = {}; for (const f of FACTORY_KINDS) for (const k of factoryProducts(f)) PRODUCT_FACTORY[k] = f;   // termék → gyárfajta
const LOOM_HEAD = { ruha: '#a8567a', jatek: '#3f8f6a', telefon: '#4a5f9a' };   // a gép fejrészének színe gyáranként
// gyári gép az asztal (w×h, közép: cx, cy) fölött, az asztal határán belül: fejrész (lámpák / „N DARAB KÉSZ”), munkatér, folyamatjelző,
// széles gépen jobbra kimeneti tálca. kind = a készülő termék (null: üres gép), ikonja p (0–1) szerint alulról teljesedik; tm = idő mp-ben;
// o = { made: a gyár fajtája, done: kész darabok, last: az utolsó kész termék }. Ruhagyárban szövőszék, máshol futószalag. NPC-hez is
function drawLoom(cx, cy, w, h, kind, p, tm, o = {}) {
  p = Number.isFinite(p) ? Math.max(0, Math.min(1, p)) : 0; tm = Number.isFinite(tm) ? tm : 0;
  const made = o.made || PRODUCT_FACTORY[kind] || 'ruha', x0 = cx - w / 2, y0 = cy - h / 2, wide = w >= 90, tray = wide ? 32 : 0;
  const bx = x0 + 4, bw = w - 8 - tray, top = y0 + 15, bot = y0 + h - 10, mx = bx + bw / 2, my = (top + bot) / 2;   // munkatér
  ctx.fillStyle = '#4a3220'; ctx.fillRect(x0 + 1, y0 + 1, w - 2, h - 2);                                       // géptest
  ctx.fillStyle = LOOM_HEAD[made]; ctx.fillRect(x0 + 1, y0 + 1, w - 2, 12);
  if (o.done) {
    ctx.fillStyle = '#fff'; ctx.font = 'bold 10px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(wide ? doneText(o.done) : `${o.done} KÉSZ`, cx, y0 + 7.5, w - 6); ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  } else for (let i = 0; i < 3; i++) { ctx.fillStyle = kind && Math.floor(posMod(tm * 3, 3)) === i ? '#ffe06a' : 'rgba(0,0,0,0.3)'; ctx.fillRect(cx - 11 + i * 8, y0 + 5, 5, 4); }   // futó lámpák
  ctx.fillStyle = '#f4ecd8'; ctx.fillRect(bx, top, bw, bot - top);
  ctx.strokeStyle = '#d3c7ab'; ctx.lineWidth = 1; ctx.beginPath();
  if (made === 'ruha') for (let i = 1; i < 10; i++) { const x = bx + bw * i / 10; ctx.moveTo(x, top); ctx.lineTo(x, bot); }   // láncfonalak
  ctx.stroke();
  if (made !== 'ruha') {                                 // futószalag haladó osztásokkal
    ctx.fillStyle = '#5b606b'; ctx.fillRect(bx, bot - 7, bw, 7); ctx.fillStyle = '#9aa0ad';
    for (let x = posMod(kind ? tm * 14 : 0, 10); x < bw - 2; x += 10) ctx.fillRect(bx + x, bot - 5, 2, 3);
  }
  if (kind) {
    const s = Math.min(bw - 2, bot - top - 2), y1 = my + s / 2, lift = s * p;
    ctx.save(); ctx.globalAlpha = 0.22; drawProductIcon(kind, mx, my, s); ctx.restore();                       // halványan: ami még hátravan
    ctx.save(); ctx.beginPath(); ctx.rect(bx, y1 - lift, bw, lift); ctx.clip(); drawProductIcon(kind, mx, my, s); ctx.restore();   // a kész rész alulról
    if (p < 1) {                                         // vetélő / szerszámfej a készülő él mentén jár
      const sx = bx + 1 + (bw - 11) * (0.5 + 0.5 * Math.sin(tm * 5)), sy = Math.max(top, Math.min(bot - 3, y1 - lift - 1.5));
      ctx.fillStyle = made === 'ruha' ? '#e8a020' : '#6b7280'; ctx.fillRect(sx, sy, 9, 3);
    }
    ctx.fillStyle = '#2a2320'; ctx.fillRect(x0 + 4, y0 + h - 8, w - 8, 5); ctx.fillStyle = '#7fd68c'; ctx.fillRect(x0 + 4, y0 + h - 8, (w - 8) * p, 5);   // folyamatjelző
  }
  if (wide) {                                            // kimenet: a legutóbb elkészült darab
    const tx = x0 + w - tray / 2 - 2, out = o.done ? o.last : p >= 1 ? kind : null;
    ctx.fillStyle = '#cdb98f'; ctx.fillRect(tx - 14, top, 28, bot - top);
    if (out) drawProductIcon(out, tx, my, 25);
    else { ctx.fillStyle = '#a8946a'; ctx.beginPath(); ctx.moveTo(tx - 5, my - 6); ctx.lineTo(tx + 6, my); ctx.lineTo(tx - 5, my + 6); ctx.closePath(); ctx.fill(); }   // nyíl: ide érkezik
  }
}
// a szoba fejléce: a speciális típus teljes neve + ikon a szoba tetején; a lakóházhoz nincs.
// visszaadja, hogy rajzolt-e fejlécet (igaz = speciális)
function drawRoomHeader(ox, oy, rw, room) {
  const sign = room && room.type ? houseSign(room.type) : null;
  if (!sign) return false;
  ctx.font = 'bold 16px sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  const label = room.label || sign.label, tw = ctx.measureText(label).width, icon = 22, pad = 12, bw = icon + 8 + tw + pad * 2;
  const bx = ox + rw / 2 - bw / 2, by = oy - 30;
  ctx.fillStyle = 'rgba(20,16,12,0.9)'; ctx.fillRect(bx, by, bw, 26);
  ctx.strokeStyle = sign.color; ctx.lineWidth = 2; ctx.strokeRect(bx, by, bw, 26);
  drawHouseIcon(bx + pad + icon / 2, by + 13, icon / 2, sign.icon);
  ctx.fillStyle = '#fff'; ctx.fillText(label, bx + pad + icon + 8, by + 13);
  ctx.textBaseline = 'alphabetic';
  return true;
}
// a szoba kis képernyőn (telefon) kicsinyítve fér ki, a képernyő közepe körül; a nem-lakóházi szobák fölött a fejlécnek (30 px) is hely kell
// a szoba képernyő-elhelyezése: ülve a menüpanel mellett a szoba a panel (x 8…238) melletti sávba kerül (kicsinyítve), hogy ne takarja
function roomView(r) {
  let k = roomScale(r), cx = W / 2;
  if (menuActive()) { const M = menuLayout(W, H), x0 = M.x + M.w + 8; k = Math.min(k, (W - x0 - 4) / r.rw); cx = x0 + (W - x0) / 2; }
  return { k, cx, cy: H / 2 };
}
function roomScale(r) { return Math.min(1, (W - 16) / r.rw, (H - (r.room && r.room.furnished ? 44 : 62)) / r.rh); }
// az ülő játékos a választott helyén, az asztal felé fordulva
function outfitTop() { const o = outfitCode(); return o.indexOf('c') >= 0 ? CLOTHES.kabat.color : o.indexOf('p') >= 0 ? CLOTHES.pulover.color : (player.color || '#2f6fd0'); }   // a ruha felső színe (ujj)
function drawSeatedPlayer(ox, oy, s, eat) {
  const r = player.inHouse, gyar = r && r.room && r.room.work === 'gyar', iroda = r && r.room && r.room.work === 'iroda';
  const weaving = player.weave.kind && gyar;                                       // szövés közben a test enyhén ringik
  const T = r ? roomTables(r) : null, t = T && (T[player.sitting] || T[0]), sd = t ? seatDraw(t, s.side) : s;   // az asztalhoz húzódva
  const x = ox + sd.x + (weaving ? Math.sin(time * 6) * 1.5 : 0), y = oy + sd.y + (weaving ? Math.abs(Math.sin(time * 3)) * -1.5 : 0), south = s.side === 's', north = s.side === 'n', top = outfitTop();
  const me = player.meal.eating, food = eat != null, meal = !!(r && r.room && r.room.dining);
  drawBehindTable(x, sd.clip != null ? oy + sd.clip : null, () => drawPerson(x, y, s.face, player.color, south ? '' : player.name, food ? '' : player.holding, null, outfitCode(), t ? { k: 'hide' } : playerPose()));
  if (t && (food || meal)) {                                                       // étkezés: a két kéz a saját tányérnál, evés közben az egyik a szájhoz jár
    const p = platePos(t, s.side);
    drawEatArms(x, y, ox + p.x, oy + p.y, food ? eat : me ? me.t / EAT_TIME : null, top, food ? player.holding : '');
  } else if (t) {                                                                  // a kezek az asztal szélén: szövés = váltakozva jár, gépelés = gyorsan kopog, egyébként pihen
    const d = weaving ? Math.sin(time * 6) * 5 : 0, jig = iroda ? Math.sin(time * 14) * 1.5 : 0;
    const side = s.side === 'w' ? 1 : s.side === 'e' ? -1 : 0, ty = side ? oy + t.y : oy + t.y + (south ? 1 : -1) * (t.h / 2 - (north ? 4 : 6)), hx = side ? ox + t.x - side * (t.w / 2 - 8) : x;
    armTo(x - 6, y - 14, hx - 9 + d, ty + jig, top, -1); armTo(x + 6, y - 14, hx + 9 + d, ty - jig, top, 1);
  }
  if (south) nameTag(x, y + 58, player.name);                // a D-i oldalon a név a játékos alá kerül, hogy ne takarja az asztalt
}
function drawInterior() {
  if (player.pen) {                                      // a kifutóban az állat szintjén (ADR-0055)
    drawPenScene(); drawHudMsg(); if (W < 760) return;   // a pénz itt nem kell; keskeny képernyőn a feliratok magukért beszélnek
    ctx.fillStyle = 'rgba(20,16,12,0.55)'; ctx.fillRect(6, 6, 250, 26); ctx.fillStyle = '#fff'; ctx.font = '14px sans-serif'; ctx.textAlign = 'left';
    ctx.fillText(touchMode ? 'Koppints: állat / eleség / kapu' : '← → választ   E: kijelölt dolog', 12, 24); return;
  }
  if (player.shop) { drawBizScene(); return; }           // a saját bolt pultja mögött (ADR-0061)
  const r = player.inHouse, V = roomView(r), k = V.k;
  ctx.fillStyle = '#2a2320'; ctx.fillRect(0, 0, W, H);
  ctx.save(); ctx.translate(V.cx, V.cy); ctx.scale(k, k); ctx.translate(-V.cx, -V.cy);
  const ox = V.cx - r.rw / 2, oy = V.cy - r.rh / 2;         // a szoba középre
  const npcs = roomNpcs(r, time, cycleClock()), T = roomTables(r);
  ctx.fillStyle = '#4b3f36'; ctx.fillRect(ox, oy, r.rw, r.rh);
  ctx.fillStyle = '#e8d9a0'; ctx.fillRect(ox + r.exit.x - 26, oy + r.exit.y - 14, 52, 20);   // ajtókeret (nagy)
  ctx.fillStyle = '#4a2f1c'; ctx.fillRect(ox + r.exit.x - 22, oy + r.exit.y - 10, 44, 16);   // ajtólap
  ctx.fillStyle = '#fff'; ctx.font = '11px sans-serif'; if (r.room && r.room.farm) { ctx.textAlign = 'left'; ctx.fillText('KIJÁRAT (E)', ox + r.exit.x + 32, oy + r.exit.y + 5); }   // a tanyán az ajtó mellett: alatta a zsákok rekeszei vannak
  else { ctx.textAlign = 'center'; ctx.fillText('KIJÁRAT (E)', ox + r.exit.x, oy + r.exit.y + 20); }
  if (r.room && r.room.furnished) drawBedroom(ox, oy, r.rw, r.rh, npcs);          // lakóház: berendezés (felirat nélkül)
  else if (r.room && r.room.school) drawSchool(ox, oy, r.rw, r.rh);         // iskolaterem: padok + tábla
  else if (r.room && r.room.dining) drawRestaurant(ox, oy, r.rw, r.rh, npcs);     // étterem: asztalok
  else if (r.room && r.room.shop) drawShop(ox, oy, r.rw, r.rh);            // bolt: polcok + áru
  else if (r.room && r.room.zoo) drawZoo(ox, oy, r.rw, r.rh);              // állatkert: kifutók az állatokkal
  else if (r.room && r.room.biz) drawBizHall(ox, oy, r.rw, r.rh);          // BOLTSOR: a saját üzletek
  else if (r.room && r.room.stable) drawStable(ox, oy, r.rw, r.rh);        // istálló: bérelhető lovak
  else if (r.room && r.room.salon) drawSalon(ox, oy, r.rw, r.rh);           // járműszalon: talapzatok a járművekkel
  else if (r.room && r.room.work) drawWork(ox, oy, r.rw, r.rh, r.room.work, npcs);   // iroda/gyár: asztalok
  else if (r.room && r.room.farm) drawFarm(ox, oy, r.rw, r.rh, r.house.seed);   // tanya: ágyások, ól, istálló
  else if (r.room && r.room.label) {                                        // egyéb speciális ház: a típus neve középen
    ctx.fillStyle = '#e8e2d4'; ctx.font = 'bold 22px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(r.room.label, ox + r.rw / 2, oy + r.rh / 2);
  }
  if (nav.goal && nav.indoor) {                                              // a koppintás helyén gyűrű
    const k = 1 + 0.15 * Math.sin((time - nav.mark) * 6);
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.beginPath(); ctx.ellipse(ox + nav.goal.x, oy + nav.goal.y, 14 * k, 7 * k, 0, 0, Math.PI * 2); ctx.stroke();
  }
  drawRoomHeader(ox, oy, r.rw, r.room);                                      // fejléc: teljes név + ikon (speciális típusnál)
  drawNpcThings(ox, oy, T, npcs);
  // a szereplők y szerint rendezve (festő-algoritmus): az NPC-k és a játékos; az asztalon lévő holmik előttük készülnek el
  const people = npcs.map(n => ({ y: n.y, draw: () => drawNpc(ox, oy, r, T, n, time) }));
  if (player.inBed) {
    const L = homeLayout(r.rw, r.rh);
    people.push({ y: L.bed.y, draw: () => drawPerson(ox + L.bed.x, oy + L.bed.y, 0, player.color, player.name, player.holding, null, outfitCode()) });
  } else if (player.sitting != null && T.length) {
    const t = T[player.sitting] || T[0], s = player.seat || seatsOf(t)[0], shared = npcs.some(n => n.seat && n.seat.table === player.sitting);
    const eat = player.eating ? player.eating.t / EAT_TIME : undefined;
    const put = (hw, hh) => { const p = placeAt(t, s.side, hw, hh); return { x: ox + p.x, y: oy + p.y }; };   // a saját oldalán, az asztalon belül
    if (r.room.school) { const p = put(34, 17); drawOpenBook(p.x, shared ? oy + t.y + 2 : p.y + 9, player.schoolWord); }   // nyitott könyv (a mai szó); a diák füzete fölött
    else if (r.room.dining) { ctx.save(); ctx.translate(ox, oy); drawDishes(t, s.side); ctx.restore(); }   // a rendelt ételek (üresen: terítés)
    else if (r.room.work === 'iroda') { const p = put(46, 13); drawOpenBook(p.x - 10, p.y + 9); drawItem(p.x + 36, p.y, 'ceruza'); }   // iroda: nyitott könyv + ceruza
    people.push({ y: s.y, draw: () => drawSeatedPlayer(ox, oy, s, eat) });
  } else people.push({ y: player.iy, draw: () => drawPerson(ox + player.ix, oy + player.iy, 0, player.color, player.name, player.holding, null, outfitCode(), playerPose()) });
  people.sort((a, b) => a.y - b.y);
  for (const p of people) p.draw();
  if (r.room && r.room.shop) drawShopFront(ox, oy, r);
  ctx.restore(); drawSzepBtn(); drawNapBtn(); drawFutBtn();
  if (player.inBed) {                                                                     // alvás: az egész képernyő sötét
    ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#fff'; ctx.font = 'bold 28px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('Zzz…', W / 2, H / 2);
  }
  if (menuActive()) drawMenuPanel();                                                      // étterem: a menü ülve
  ctx.fillStyle = '#fff'; ctx.font = '14px sans-serif'; ctx.textAlign = 'left';
  const what = menuActive() ? 'kiválasztott sor' : r.room && r.room.school ? 'pad (feladat) / tábla / kijárat' : r.room && r.room.furnished ? (isHome(r.house) ? 'ágy / szekrény / hűtő / asztal / bútor / kijárat' : (familyHere(r) ? 'család (csatlakozás) / ágy / hűtő / asztal / kijárat' : 'ágy / szekrény / hűtő / asztal / itt lakom / kijárat')) : r.room && r.room.shop ? 'áru / kosár / pénztár / eladás / kijárat' : r.room && r.room.biz ? 'bolt (megnyitás / belépés) / kijárat' : r.room && r.room.stable ? 'ló / kijárat' : r.room && r.room.salon ? 'jármű / kijárat' : r.room && r.room.zoo ? 'bemegyek az állathoz / kijárat' : r.room && r.room.farm ? 'ágyás / állat / etető / kijárat' : r.room && r.room.dining ? 'asztal (rendelés) / kijárat' : r.room && r.room.work === 'gyar' ? 'szövőszék / kijárat' : r.room && r.room.work ? 'íróasztal / kijárat' : 'kijárat';
  ctx.fillText(`${touchMode ? 'E-gomb' : 'E'}: ${what}`, 12, 24);
  if (r.sale) drawSalePosters(r);                                                         // a mai akció plakátjai a szoba mellett
  drawEconomyHud();                                                                       // pénz, szatyor és a rövid üzenetek a házban is
}

// ===== Rajzolás =====
// Izometrikus vetítés (ADR-0006): a világ (x,y) síkját 2:1 izo-ra képezi, a z felfelé tol.
const ISO_X = 0.5, ISO_Y = 0.25;     // vízszintes / függőleges arány (2:1 izometria)
function iso(wx, wy, wz = 0) {
  return { x: (wx - wy) * ISO_X, y: (wx + wy) * ISO_Y - wz };
}
// egy világ-heading (a szög) izometrikus KÉPERNYŐ-szöge – ettől áll mindig a kerekén/lábán
// egy jármű talaj-téglalapjának 4 VILÁG-sarka: len = hossz (menetirány), wid = szélesség;
// a szöggel (a) forgatva. Sorrend: elöl-bal, elöl-jobb, hátul-jobb, hátul-bal.
function vehicleQuad(wx, wy, a, len, wid) {
  const c = Math.cos(a), s = Math.sin(a), hl = len / 2, hw = wid / 2;
  const pt = (lx, ly) => [wx + lx * c - ly * s, wy + lx * s + ly * c];
  return [pt(hl, -hw), pt(hl, hw), pt(-hl, hw), pt(-hl, -hw)];
}
// a világpontot képernyő-koordinátára: a kamera a játékosra centrál (szintén izo)
function worldToScreen(x, y, z = 0) {
  const p = iso(x, y, z), c = iso(player.x, player.y, 0);
  return [p.x - c.x + W / 2 + shake.x, p.y - c.y + H / 2 + shake.y];   // + a rövid ütközés-rándulás
}
// képernyő-irány (dx jobbra, dy lefelé) → normált világ-irány, az izo inverze.
// iso: sx=(wx-wy)*ISO_X, sy=(wx+wy)*ISO_Y  → wx = sx/(2*ISO_X)+sy/(2*ISO_Y), wy = sy/(2*ISO_Y)-sx/(2*ISO_X)
function screenToWorldDir(dx, dy) {
  if (dx === 0 && dy === 0) return { x: 0, y: 0 };
  const wx = dx / (2 * ISO_X) + dy / (2 * ISO_Y);
  const wy = dy / (2 * ISO_Y) - dx / (2 * ISO_X);
  const n = Math.hypot(wx, wy) || 1;
  return { x: wx / n, y: wy / n };
}

// mélység-kulcs a takaráshoz: a vetített y (wx+wy) szerint – kisebb = távolabb = előbb rajzolva
function depthKey(wx, wy) { return (wx + wy) * ISO_Y; }
const rectPoly = (x, y, w, h) => [[x - w / 2, y - h / 2], [x + w / 2, y - h / 2], [x + w / 2, y + h / 2], [x - w / 2, y + h / 2]];
// a jármű fajtájából a rajzlista-típus (a régi / ismeretlen fajta autó)
function vehType(kind) { return kind === 'lo' ? 'horse' : kind === 'csonak' ? 'boat' : 'car'; }
// a kamera körüli rajzolandók listája (ház/jármű/másik/saját), mélység szerint rendezve
function buildDrawList() {
  const R = viewRadius();                               // izo-látótér sugara világban (a lábrész VIEW_PAD)
  const list = [];
  for (const c of viewQuery().terrain.peaks) list.push({ type: 'hegy', wx: c.x, wy: c.y, r: c.r, h: c.h, key: depthKey(c.x, c.y) });
  pushRoundItems(list);
  for (const s of World.signsIn(player.x, player.y, R)) list.push({ type: 'tabla', wx: s.x, wy: s.y, kind: s.kind, text: s.text, key: depthKey(s.x, s.y) });
  for (const h of housesIn(player.x, player.y, R)) list.push({ type: 'house', wx: h.x, wy: h.y, key: depthKey(h.x, h.y), h });
  for (const t of treesIn(player.x, player.y, R)) list.push({ type: 'fa', wx: t.x, wy: t.y, big: t.big, seed: hash32(Math.round(t.x), Math.round(t.y)), key: depthKey(t.x, t.y) });
  pushBeachItems(list, R);                              // strand: napágyak, fagylaltos kocsi, bérlés, fülke
  pushTransitItems(list, R);                            // busz / vonat és a megállók (ADR-0040)
  const lt = worldClock();
  for (const l of lightsNear(player.x, player.y, R)) {   // közlekedési lámpák: minden póznának külön elem, a saját tengelye állapotával (nem akadály)
    const st = World.lightState(l, lt);
    for (const p of l.poles) list.push({ type: 'lampa', wx: p.x, wy: p.y, axis: p.axis, state: st[p.axis], key: depthKey(p.x, p.y) });
  }
  for (const g of animalsIn(player.x, player.y, R)) list.push({ type: 'allat', wx: g.x, wy: g.y, a: g.a, kind: g.an.kind, color: g.an.color, onTree: g.onTree, barking: g.barking, key: depthKey(g.x, g.y) });
  for (const { an, scared } of crossingRunsIn(player.x, player.y, R, lt)) {   // átkelő vadak / tehenek: a ligettől a túloldali ligetig
    list.push({ type: 'allat', wx: an.x, wy: an.y, a: an.a, kind: an.kind, moving: true, hop: an.hop, scared, phase: an.step * (scared ? 2.2 : 1), alpha: an.alpha, key: depthKey(an.x, an.y) });
  }
  { const sm = cycleClock();
    for (const m of snowmenNear(player.x, player.y, R)) if (World.inIsland(m.x, m.y)) list.push({ type: 'hoember', wx: m.x, wy: m.y, s: m.s, melt: snowmanMelt(sm), grow: m.t0 == null ? 1 : Math.max(0, Math.min(1, (time - m.t0) / SNOWMAN_GROW)), key: depthKey(m.x, m.y) }); }
  for (const it of groundItems()) if (World.inIsland(it.x, it.y)) list.push({ type: 'targy', wx: it.x, wy: it.y, name: it.name, key: depthKey(it.x, it.y) });   // földön lévő tárgyak (a régi világból a tengerbe került nem látszik)
  for (const v of vehiclesIn(player.x, player.y, R)) {
    if (player.riding && player.riding.id === v.id) continue;
    list.push({ type: vehType(v.kind), wx: v.x, wy: v.y, a: v.a, color: v.color, model: v.model, key: depthKey(v.x, v.y) });
  }
  if (traffic) {                                         // forgalmi autók (névtábla nélkül) + a képernyőn belül eltűnők elhalványulva
    for (const c of traffic.cars) list.push({ type: 'car', wx: c.x, wy: c.y, a: c.a, color: c.color, model: c.model, key: depthKey(c.x, c.y), traffic: true });
    for (const g of trafficGhosts) list.push({ type: 'car', wx: g.x, wy: g.y, a: g.a, color: g.color, model: g.model, key: depthKey(g.x, g.y), traffic: true, alpha: Math.max(0, g.t / TRAFFIC_FADE) });
  }
  for (const o of net.others.values()) {
    if (!World.inIsland(o.x, o.y)) continue;                // a szigeten kívül (régi, végtelen világú kliens) járó játékos nem rajzolódik
    const key = depthKey(o.x, o.y);
    if (o.car) {                                         // jármű + a rajta ülő másik játékos
      list.push({ type: vehType(o.kind), wx: o.x, wy: o.y, a: o.a, color: o.color || '#d42020', model: o.model || 'kabrio', key, moving: true });
      list.push({ type: 'person', wx: o.x, wy: o.y, a: o.a, color: o.color || '#d42020', name: o.name, key, rider: true, boat: o.kind === 'csonak', hold: o.hold || '', outfit: o.outfit || '' });
    } else {
      list.push({ type: 'person', wx: o.x, wy: o.y, a: o.a, color: o.color || '#d42020', name: o.name, key, hold: o.hold || '', bed: !!o.bed, outfit: o.outfit || '' });
    }
  }
  const pkey = depthKey(player.x, player.y);
  if (player.riding) {                                   // a saját jármű + rajta mi magunk
    const vt = vehType(player.riding.kind);
    list.push({ type: vt, wx: player.x, wy: player.y, a: player.a, color: player.riding.color, ped: !!player.riding.ped, model: player.riding.model || 'kabrio', key: pkey, self: true, moving: Math.abs(player.riding.speed || 0) > 5 });
    list.push({ type: 'person', wx: player.x, wy: player.y, a: player.a, color: player.color, name: player.name, key: pkey, self: true, rider: true, boat: vt === 'boat', hold: player.holding, outfit: outfitCode() });
  } else if (player.lounge == null && !player.ride) {   // utazás közben a drawRideHud az utas „belseje”: nincs gyalogos-rajz; napozás közben a napágy rajzolja a fekvő játékost
    list.push({ type: 'player', wx: player.x, wy: player.y, a: player.a, color: player.color, name: player.name, key: pkey, self: true, hold: player.holding, outfit: outfitCode(), lift: bounceLift() });
  }
  list.sort((a, b) => a.key - b.key);
  return list;
}

// izo sokszög kitöltése világ-pontok tömbjéből (z-vel)
function fillIsoPoly(pts, fill) {
  ctx.fillStyle = fill; ctx.beginPath();
  pts.forEach(([wx, wy, wz], i) => { const [sx, sy] = worldToScreen(wx, wy, wz || 0); i ? ctx.lineTo(sx, sy) : ctx.moveTo(sx, sy); });
  ctx.closePath(); ctx.fill();
}
const shade = (hex, f) => {                           // f>0 sötétít, f<0 világosít (0..255 közé vágva)
  const n = parseInt(hex.slice(1), 16); const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  const d = c => Math.max(0, Math.min(255, Math.round(c * (1 - f))));
  return `rgb(${d(r)},${d(g)},${d(b)})`;
};

const mixHex = (a, b, k) => {                         // két '#rrggbb' szín keveréke (k = 0: a, 1: b), szintén '#rrggbb'
  if (!(k > 0)) return a;
  if (k >= 1) return b;
  const p = parseInt(a.slice(1), 16), q = parseInt(b.slice(1), 16), c = sh => Math.round(((p >> sh) & 255) * (1 - k) + ((q >> sh) & 255) * k);
  return '#' + (16777216 + (c(16) << 16) + (c(8) << 8) + c(0)).toString(16).slice(1);
};


// ===== Évszakok: súlyok, szél, lombszín (a World.seasonInfo-ból; tiszta függvényei az időnek) =====
const SEASON_LABEL = ['🌸 tavasz', '🌻 nyár', '🍂 ősz', '❄️ tél'];
const LEAF_GREEN = [['#86c25a', '#a9d977'], ['#2f6d38', '#41864a']];            // tavasz, nyár: [lomb, világos folt]
const LEAF_AUTUMN = [['#d9a62e', '#ecc455'], ['#e07b28', '#f09c4a'], ['#c2402c', '#d9604a'], ['#c98a2b', '#dfa84c'], ['#a84a26', '#c4683c']];   // ősz: fánként a seedből
const BARK = '#6b4a2e', BLOSSOM_RGB = '248,168,200', SNOW_RGB = '246,250,253';
// az adott idő évszak-állapota (az utolsó időre memoizálva): w = a négy évszak súlya (a szomszéd felé a `blend` szerint keverve),
// leaves / flakes = a falevelek / hópelyhek sűrűsége (0..1; tavasszal és nyáron 0, a határokon folytonos)
let seasonMemo = null;
function seasonMix(t) {
  if (seasonMemo && seasonMemo.t === t) return seasonMemo;
  const s = World.seasonInfo(t), late = s.p >= 0.5, w = [0, 0, 0, 0];
  w[s.id] = 1 - s.blend; w[late ? s.next : s.prev] += s.blend;
  const leaves = s.id === 2 ? (late ? 1 : 1 - 2 * s.blend) : s.id === 3 && !late ? 2 * s.blend : 0;
  const flakes = s.id === 3 ? (late ? 1 - 2 * s.blend : 1 - s.blend) : s.id === 2 && late ? s.blend : 0;
  const thin = 1 - 0.45 * (s.id === 2 ? s.p : s.id === 3 ? 1 : 0);              // az őszi lomb sűrűsége: az évszak alatt ritkul
  return seasonMemo = { t, id: s.id, w, leaves, flakes, density: w[0] + w[1] + w[2] * thin, sway: w[2] + 0.5 * w[3], tints: [] };
}
function snowCover(t) { return seasonMix(t).w[3]; }     // a hótakaró erőssége (0..1)
// szél: dir = a sodrás KÉPERNYŐ-szöge (0 = jobbra, π/2 = lefelé, π = balra), többnyire oldalirányú; gust = erősség (0,25..1) széllökésekkel
function windInfo(t) {
  if (!Number.isFinite(t)) t = 0;
  const v = Math.sin(t / 53) + 0.4 * Math.sin(t / 23.7), b = Math.max(0, 0.6 * Math.sin(t / 2.9) + 0.4 * Math.sin(t / 5.3 + 1));
  return { dir: Math.PI / 2 - 1.35 * v / Math.sqrt(v * v + 0.15), gust: 0.25 + 0.75 * b * b };
}
const windMemo = { t: NaN, w: null };                    // a szél a világórán fúj (megállított évszakban is), az utolsó időre memoizálva
function windAt(t) { if (windMemo.t !== t) { windMemo.w = windInfo(t); windMemo.t = t; } return windMemo.w; }
// egy fa kinézete a seedjéből és az időből (megosztott objektum, ne módosítsd): main/hi = lombszínek, density = a lomb
// sűrűsége (0 = kopasz), blossom / snow = a virágok / a hó átlátszósága
function treeTint(seed, t) {
  const S = seasonMix(t), v = (Number.isFinite(seed) ? Math.abs(Math.floor(seed)) : 0) % LEAF_AUTUMN.length;
  if (S.tints[v]) return S.tints[v];
  const pal = [LEAF_GREEN[0], LEAF_GREEN[1], LEAF_AUTUMN[v]], leafy = S.w[0] + S.w[1] + S.w[2];
  // a színt csak a lombos évszakok keverik: tél felé a lomb nem színeződik, hanem elfogy
  let a = 0; while (a < 2 && !(S.w[a] > 0)) a++;
  let b = 2; while (b > a && !(S.w[b] > 0)) b--;
  const col = i => leafy > 0 ? mixHex(pal[a][i], pal[b][i], b > a ? S.w[b] / leafy : 0) : BARK;
  return S.tints[v] = { main: col(0), hi: col(1), density: S.density, blossom: S.w[0], snow: S.w[3] };
}
// a korona vízszintes kitérése (px) a szélben: csak ősszel és (gyengébben) télen; t = az évszak ideje, wt = a szélé (világóra)
function treeSway(seed, t, wt = t) {
  const S = seasonMix(t); if (!(S.sway > 0)) return 0;
  const w = windAt(wt);
  return S.sway * w.gust * (2.8 * Math.cos(w.dir) + 1.6 * Math.sin((Number.isFinite(wt) ? wt : 0) * 2.6 + (seed || 0) % 63));
}

// ===== Talaj, utak, tavak, hegyek, táblák (a World-ből; a színek hangolhatók) =====
const GROUND_COLOR = '#6a9a4c';                       // zöld alap
const WOOD_COLOR = '#4e7f3b';                         // erdő talaja (sötétebb zöld korong)
const FIELD_COLORS = ['#c9b46a', '#a8834f', '#b7c46c'];   // mező: érett búza / szántás / zöldülő vetés
const SNOW_GROUND = '#e6edf3', SNOW_WOOD = '#d3dee6', SNOW_FIELD = '#dde6ed';   // a hótakaró színe: talaj / erdő / mező
const FIELD_FURROW = 22;                              // a barázdák távolsága (px, világ)
const ROAD_COLOR = '#5d6066', STREET_COLOR = '#7b7f86';   // országút (sötétebb) / városi utca (világosabb)
const ROAD_EDGE = '#45484d';                          // az út széle (vékony körvonal)
const ROAD_LINE = '#ece6c8', ROAD_LINE_MIN_W = 120;   // a szaggatott középvonal színe; ennél szélesebb úton van
const ROAD_DASH = [14, 12], NO_DASH = [];
const SHORE_COLOR = '#d8c88e', SHORE_W = 16;          // a tó part-gyűrűje (homok) és szélessége
const WATER_COLOR = '#3f7fb8', DEEP_COLOR = '#336ea3';
const ROCK_LIGHT = '#958b80', ROCK_DARK = '#6f675e', SNOW_COLOR = '#f1f3f5', SNOW_MIN_H = 190;
const ISO_RX = Math.SQRT1_2, ISO_RY = Math.sqrt(0.125);   // egy világ-kör izo-képe: ilyen féltengelyű (tengelyirányú) ellipszis

// A világ-lekérdezések sugara legfeljebb ennyi: a world.js LRU-i (pl. townHouses = 160 régió) ennél nagyobb nézetnél
// minden képkockán verdesnének (3840×2160-n 188 ms/képkocka). Csak a lekérdezést korlátozza; a vászon ennél többet nem mutat.
const MAX_VIEW_R = 7500;
function viewRadius() { return Math.min(MAX_VIEW_R, Math.hypot(W, H) / (2 * ISO_Y) + VIEW_PAD); }   // a rajztávolság (világban)
// képkockánként egyszer kérdezzük le a tájat / utakat (a rajzlista és a talaj ugyanazt használja)
const viewMemo = { x: NaN, y: NaN, r: 0, terrain: null, roads: null };
function viewQuery() {
  const r = viewRadius();
  if (viewMemo.x !== player.x || viewMemo.y !== player.y || viewMemo.r !== r) {
    viewMemo.x = player.x; viewMemo.y = player.y; viewMemo.r = r;
    viewMemo.terrain = World.terrainIn(player.x, player.y, r);
    viewMemo.roads = World.roadsNear(player.x, player.y, r);
  }
  return viewMemo;
}
// a kamera eltolása (a worldToScreen tömb-foglalás nélküli változatához)
const cam = { ox: 0, oy: 0 };
function camUpdate() { const c = iso(player.x, player.y, 0); cam.ox = W / 2 - c.x + shake.x; cam.oy = H / 2 - c.y + shake.y; }
const scrX = (wx, wy) => (wx - wy) * ISO_X + cam.ox, scrY = (wx, wy) => (wx + wy) * ISO_Y + cam.oy;
// a világ-doboz (pad-del) teljesen a képernyőn kívül esik-e
function boxOffScreen(x0, y0, x1, y1, pad) {
  return (x1 - y0) * ISO_X + cam.ox < -pad || (x0 - y1) * ISO_X + cam.ox > W + pad ||
    (x1 + y1) * ISO_Y + cam.oy < -pad || (x0 + y0) * ISO_Y + cam.oy > H + pad;
}
function isoEllipse(x, y, r) {                        // egy világ-kör izo-képének útvonala (ctx.beginPath után)
  ctx.moveTo(scrX(x, y) + r * ISO_RX, scrY(x, y));
  ctx.ellipse(scrX(x, y), scrY(x, y), r * ISO_RX, r * ISO_RY, 0, 0, Math.PI * 2);
}
const discOff = (c, extra) => boxOffScreen(c.x - c.r - extra, c.y - c.r - extra, c.x + c.r + extra, c.y + c.r + extra, 0);

// talaj: zöld alap + erdő-korongok + barázdás mezők; télen hótakaró (a színekbe keverve, így az utána rajzolt út és víz hómentes)
function drawGround() {
  camUpdate();
  const snow = snowCover(cycleClock());
  ctx.fillStyle = mixHex(GROUND_COLOR, SNOW_GROUND, snow); ctx.fillRect(0, 0, W, H);
  const T = viewQuery().terrain;
  ctx.fillStyle = mixHex(WOOD_COLOR, SNOW_WOOD, snow); ctx.beginPath();
  for (const w of T.woods) if (!discOff(w, 0)) isoEllipse(w.x, w.y, w.r);
  ctx.fill();
  for (const f of T.fields) drawField(f, snow);
}
function drawField(f, snow) {
  const x0 = f.x - f.w / 2, y0 = f.y - f.h / 2, x1 = f.x + f.w / 2, y1 = f.y + f.h / 2;
  if (boxOffScreen(x0, y0, x1, y1, 0)) return;
  const col = mixHex(FIELD_COLORS[hash32(Math.round(f.x), Math.round(f.y)) % FIELD_COLORS.length], SNOW_FIELD, 0.9 * snow);   // a hó alól kicsit átüt
  ctx.fillStyle = col; ctx.beginPath();
  ctx.moveTo(scrX(x0, y0), scrY(x0, y0)); ctx.lineTo(scrX(x1, y0), scrY(x1, y0));
  ctx.lineTo(scrX(x1, y1), scrY(x1, y1)); ctx.lineTo(scrX(x0, y1), scrY(x0, y1)); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = shade(col, 0.22 - 0.14 * snow); ctx.lineWidth = 1.5; ctx.beginPath();   // barázdák: a mező hosszabb oldalával párhuzamosan
  if (f.w >= f.h) for (let y = y0 + FIELD_FURROW / 2; y < y1; y += FIELD_FURROW) { ctx.moveTo(scrX(x0, y), scrY(x0, y)); ctx.lineTo(scrX(x1, y), scrY(x1, y)); }
  else for (let x = x0 + FIELD_FURROW / 2; x < x1; x += FIELD_FURROW) { ctx.moveTo(scrX(x, y0), scrY(x, y0)); ctx.lineTo(scrX(x, y1), scrY(x, y1)); }
  ctx.stroke();
}

// tavak: előbb minden kör part-gyűrűje, aztán a víz (így az egymásba érő körök egy foltnak látszanak)
function drawLakes() {
  camUpdate();
  const lakes = viewQuery().terrain.lakes;
  if (!lakes.length) return;
  const pass = (color, extra) => { ctx.fillStyle = color; ctx.beginPath(); for (const c of lakes) if (!discOff(c, extra) && c.r + extra > 0) isoEllipse(c.x, c.y, c.r + extra); ctx.fill(); };
  pass(SHORE_COLOR, SHORE_W); pass(WATER_COLOR, 0); pass(DEEP_COLOR, -0.45 * Math.min(...lakes.map(c => c.r)));
}

// ===== Tenger: a szigeten túl mindent elfed (a talaj és a tavak UTÁN, az utak előtt rajzoljuk) =====
// Így a parton átlógó erdő / mező a partvonalra vágódik. Kívülről befelé: mélykék víz hullámokkal, világos sekély sáv, hab, homok.
const SEA_COLOR = '#3a76b0', SHALLOW_COLOR = '#5d9fcb', FOAM_COLOR = '#e4f2f8', SAND_COLOR = '#e3d29a', SNOW_SAND = '#e9e8e0';
const SHALLOW_W = 80, SAND_W = 46, WAVE_DX = 150, WAVE_DY = 46;   // sávszélességek (világ-px); a hullámrács lépése (izo-px)
// a sziget körvonala d px-szel kifelé tolva (ctx.beginPath után; a képe izo-rombusz)
function islePath(d) {
  const x0 = ISLE.x0 - d, y0 = ISLE.y0 - d, x1 = ISLE.x1 + d, y1 = ISLE.y1 + d;
  ctx.moveTo(scrX(x0, y0), scrY(x0, y0)); ctx.lineTo(scrX(x1, y0), scrY(x1, y0)); ctx.lineTo(scrX(x1, y1), scrY(x1, y1)); ctx.lineTo(scrX(x0, y1), scrY(x0, y1)); ctx.closePath();
}
// látszik-e a part: a képernyő világ-képe konvex, elég a négy sarkát nézni
function coastVisible() {
  for (const sx of [0, W]) for (const sy of [0, H]) {
    const u = (sx - cam.ox) / ISO_X, v = (sy - cam.oy) / ISO_Y;
    if (!World.inIsland((u + v) / 2, (v - u) / 2, SAND_W + 4)) return true;
  }
  return false;
}
function drawSea() {
  camUpdate();
  if (!coastVisible()) return;
  const ring = (color, outer, inner) => { ctx.fillStyle = color; ctx.beginPath(); islePath(outer); islePath(inner); ctx.fill('evenodd'); };
  ctx.fillStyle = SEA_COLOR; ctx.beginPath();
  ctx.moveTo(0, 0); ctx.lineTo(W, 0); ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath();
  islePath(0); ctx.fill('evenodd');
  drawWaves();
  const surf = 5 * Math.sin(worldClock() * 0.9);         // a hab lassan ki-be húzódik
  ring(SHALLOW_COLOR, SHALLOW_W + surf, 0);
  ring(FOAM_COLOR, 12 + surf, 0);
  ring(mixHex(SAND_COLOR, SNOW_SAND, 0.8 * snowCover(cycleClock())), 2, -SAND_W);
}
// hullámmotívum: kis kettős ívek egy a világhoz rögzített rácson, lassan ringva; egyetlen útvonal
function drawWaves() {
  const t = worldClock();
  ctx.strokeStyle = 'rgba(214,234,246,.55)'; ctx.lineWidth = 2; ctx.beginPath();
  for (let j = Math.floor(-cam.oy / WAVE_DY) - 1; j <= (H - cam.oy) / WAVE_DY + 1; j++) for (let i = Math.floor(-cam.ox / WAVE_DX) - 1; i <= (W - cam.ox) / WAVE_DX + 1; i++) {
    const q = hash32(i, j) % 97 / 97, ix = (i + (j & 1) / 2 + 0.4 * q) * WAVE_DX, iy = (j + 0.4 * q) * WAVE_DY;   // izo-koordináták
    const u = ix / ISO_X, v = iy / ISO_Y;
    if (World.inIsland((u + v) / 2, (v - u) / 2, -(SHALLOW_W + 40))) continue;   // a sekély sávban és a szárazon nincs
    const x = ix + cam.ox + 6 * Math.sin(t * 0.7 + q * 6), y = iy + cam.oy, l = 9 + 6 * q;
    ctx.moveTo(x - l, y); ctx.quadraticCurveTo(x - l / 2, y - 6, x, y); ctx.quadraticCurveTo(x + l / 2, y - 6, x + l, y);
  }
  ctx.stroke();
}
// a parton átlógó hegy (a középpontja akár a tengerben is lehet): a sziget fölötti térrészre vágva, sziklafalként áll a partvonalon
const crossesCoast = (x, y, r) => x - r < ISLE.x0 || x + r > ISLE.x1 || y - r < ISLE.y0 || y + r > ISLE.y1;
function drawCoastMountain(sx, sy, e) {
  camUpdate();
  const up = e.h + 20, pt = (x, y, z) => ctx.lineTo(scrX(x, y), scrY(x, y) - z);
  ctx.save(); ctx.beginPath();
  ctx.moveTo(scrX(ISLE.x0, ISLE.y1), scrY(ISLE.x0, ISLE.y1)); pt(ISLE.x1, ISLE.y1, 0); pt(ISLE.x1, ISLE.y0, 0);   // a két elülső (déli, keleti) part
  pt(ISLE.x1, ISLE.y0, up); pt(ISLE.x0, ISLE.y0, up); pt(ISLE.x0, ISLE.y1, up); ctx.closePath(); ctx.clip();        // hátul és fölül a hegy magasságáig nyitva
  drawMountain(sx, sy, e.r, e.h);
  ctx.restore();
}

// egy út sávja a középvonal (pts) mentén: a bal és jobb szél pontjai (világban), útonként egyszer kiszámolva.
// A két vég fél szélességgel túlnyúlik, így a csomópontokban és a T-elágazásokban nincs rés.
const roadOutlines = new WeakMap();
function roadOutline(road) {
  let o = roadOutlines.get(road);
  if (o) return o;
  const P = road.pts, n = P.length, hw = road.w / 2, e = new Float64Array(n * 4);
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const dir = (i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(n - 1, i + (i === 0 ? 1 : 0))]; const l = Math.hypot(b.x - a.x, b.y - a.y) || 1; return [(b.x - a.x) / l, (b.y - a.y) / l]; };
  for (let i = 0; i < n; i++) {
    const [ax, ay] = dir(i), [bx, by] = i + 1 < n ? dir(i + 1) : [ax, ay];
    let tx = ax + bx, ty = ay + by; const tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl;
    const m = hw / Math.max(0.5, tx * ax + ty * ay);   // a kanyarban a sáv szélessége ne fogyjon el (gérvágás)
    let px = P[i].x, py = P[i].y;
    if (i === 0) { px -= ax * hw; py -= ay * hw; } else if (i === n - 1) { px += ax * hw; py += ay * hw; }
    e[i * 4] = px - ty * m; e[i * 4 + 1] = py + tx * m; e[i * 4 + 2] = px + ty * m; e[i * 4 + 3] = py - tx * m;
    x0 = Math.min(x0, px - hw); y0 = Math.min(y0, py - hw); x1 = Math.max(x1, px + hw); y1 = Math.max(y1, py + hw);
  }
  o = { e, n, x0, y0, x1, y1 };
  roadOutlines.set(road, o);
  return o;
}
function roadPath(o) {                                // a sáv körvonala: bal szél előre, jobb szél vissza
  const e = o.e; ctx.beginPath();
  for (let i = 0; i < o.n; i++) { const x = e[i * 4], y = e[i * 4 + 1]; i ? ctx.lineTo(scrX(x, y), scrY(x, y)) : ctx.moveTo(scrX(x, y), scrY(x, y)); }
  for (let i = o.n - 1; i >= 0; i--) { const x = e[i * 4 + 2], y = e[i * 4 + 3]; ctx.lineTo(scrX(x, y), scrY(x, y)); }
  ctx.closePath();
}
// utak: a görbe sávok (előbb az országutak, fölöttük a világosabb városi utcák), a széles utakon szaggatott középvonal
// forduló a zsákutca végén (ADR-0054): kör burkolat, középen virágos zöld sziget
function drawTurn(t) {
  const [sx, sy] = worldToScreen(t.x, t.y), a = t.r * ISO_X * Math.SQRT2, b = t.r * ISO_Y * Math.SQRT2, k = Math.max(0, t.rho - 40) / t.r; if (boxOffScreen(t.x - t.r, t.y - t.r, t.x + t.r, t.y + t.r, 4)) return;
  const el = (f, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(sx, sy, a * f, b * f, 0, 0, Math.PI * 2); ctx.fill(); };
  el(1, STREET_COLOR); if (k <= 0.05) return;
  const sn = snowCover(cycleClock()); el(k + 0.05, '#d8d4c8'); el(k, mixHex('#7fb865', SNOW_GROUND, sn));
  if (sn < 0.6) for (let i = 0; i < 9; i++) { const q = i * 2.4, f = k * 0.75 * Math.sqrt((i + 0.5) / 9); ctx.fillStyle = ['#ff7fae', '#ffd84a', '#ffffff'][i % 3]; ctx.beginPath(); ctx.arc(sx + Math.cos(q) * a * f, sy + Math.sin(q) * b * f, 2.6, 0, Math.PI * 2); ctx.fill(); }
}
function drawRoads() {
  camUpdate();
  const roads = viewQuery().roads;
  // menetek: országút széle (vastag körvonal, így csak az utak uniójának szélén látszik) → országút → városi utca
  const each = (kind, fn) => { for (const road of roads) {
    if (road.kind !== kind || road.pts.length < 2) continue;
    const o = roadOutline(road);
    if (!boxOffScreen(o.x0, o.y0, o.x1, o.y1, 4)) { roadPath(o); fn(); }
  } };
  ctx.strokeStyle = ROAD_EDGE; ctx.lineWidth = 3; each('ut', () => ctx.stroke()); drawRoundEdges();
  ctx.fillStyle = ROAD_COLOR; each('ut', () => ctx.fill());
  ctx.fillStyle = STREET_COLOR; each('utca', () => ctx.fill());
  for (const t of World.turnsIn(player.x, player.y, viewRadius())) drawTurn(t);
  ctx.strokeStyle = ROAD_LINE; ctx.lineWidth = 2; ctx.setLineDash(ROAD_DASH); ctx.beginPath();
  for (const road of roads) {
    if (road.w < ROAD_LINE_MIN_W || road.pts.length < 2) continue;
    const o = roadOutline(road);
    if (boxOffScreen(o.x0, o.y0, o.x1, o.y1, 4)) continue;
    road.pts.forEach((p, i) => i ? ctx.lineTo(scrX(p.x, p.y), scrY(p.x, p.y)) : ctx.moveTo(scrX(p.x, p.y), scrY(p.x, p.y)));
  }
  ctx.stroke(); ctx.setLineDash(NO_DASH);
  drawRounds();
}

// ===== Keréknyom a mezőn (ADR-0021) + táblák, lámpák, hegy, házrajz (drawHouse, tető-felépítmények, falrészletek) =====
// A játékos autója (kind 'auto') útról letért, mozgó szakaszai két keréknyom-csíkot (a lóé patkónyomokat, `hoof`) hagynak a talajon. Kliens-oldali,
// nem mentett, nem hálózati; tisztán a játékos mozgásából jön (nincs véletlen, nincs óra). Egy „stroke” egy összefüggő
// off-road szakasz: pontpárok (bal/jobb kerék, világ-koordináta) + a `fade` (-1 = még tart; ≥0 = a visszatérés óta eltelt mp).
const TRACK_STEP = 14, TRACK_HALF = 18, TRACK_MAX = 600, TRACK_FADE = 6;   // pontpár / 14 px; kerék ±18 px; ≤ 600 pontpár; 6 mp halványodás
const TRACK_MIN_SPEED = 20, TRACK_JUMP = TRACK_STEP * 8;                   // e sebesség alatt nincs nyom; ennél nagyobb ugrás új szakasz
const TRACK_RGB = '58,40,24', TRACK_ALPHA = 0.5, TRACK_W = 4;               // sötét barna, félig átlátszó csík
const HOOF_HALF = 7, HOOF_R = 6;                                          // patkónyom (ló): a két lábsor ±7 px-re, felváltva; a patkó sugara
const tracks = { strokes: [], cur: null, lx: 0, ly: 0 };                  // cur = a tartó szakasz (a strokes utolsó eleme), l* = az utolsó pontpár helye
function resetTracks() { tracks.strokes.length = 0; tracks.cur = null; }
function trackCount() { let n = 0; for (const s of tracks.strokes) n += s.pts.length; return n; }
function trackAlpha(s) { return s.fade < 0 ? 1 : Math.max(0, 1 - s.fade / TRACK_FADE); }
function trackEnd() { if (tracks.cur) { tracks.cur.fade = 0; tracks.cur = null; } }       // a szakasz véget ér: indul a halványodás
function trackAdd(x, y, ang) {
  const half = tracks.cur.hoof ? HOOF_HALF : TRACK_HALF, nx = -Math.sin(ang) * half, ny = Math.cos(ang) * half;   // a jármű tengelyére merőleges
  const p = { lx: x + nx, ly: y + ny, rx: x - nx, ry: y - ny };
  if (tracks.cur.hoof) { p.a = ang; p.s = tracks.cur.n++ % 2; }                            // melyik láb (a levágott elejétől függetlenül váltakozik)
  tracks.cur.pts.push(p);
  tracks.lx = x; tracks.ly = y;
  for (let over = trackCount() - TRACK_MAX; over > 0; ) {                                 // korlát: a legrégebbi pontok esnek ki
    const s = tracks.strokes[0], k = Math.min(over, s.pts.length);
    s.pts.splice(0, k); over -= k;
    if (!s.pts.length && s !== tracks.cur) tracks.strokes.shift(); else if (!s.pts.length) break;
  }
}
function updateTracks(dt) {
  if (!(dt > 0)) dt = 0;
  for (let i = tracks.strokes.length - 1; i >= 0; i--) {                                  // a már halványodók (ebben a lépésben induló még nem)
    const s = tracks.strokes[i];
    if (s.fade >= 0 && (s.fade += dt) >= TRACK_FADE) { tracks.strokes.splice(i, 1); }
  }
  const v = player.riding;
  const hoof = !!v && v.kind === 'lo', off = !!v && (v.kind === 'auto' || hoof) && !player.inHouse && !onRoad(v.x, v.y) && !inTerrainCircle(v.x, v.y);
  if (!off) { trackEnd(); return; }
  if (!(Math.abs(v.speed || 0) > TRACK_MIN_SPEED)) return;                                // áll: a szakasz tart, de nem nő
  const ang = v.angle != null ? v.angle : v.a || 0;
  if (tracks.cur && tracks.cur.hoof !== hoof) trackEnd();                                  // járművet váltott
  if (!tracks.cur) {
    tracks.cur = { pts: [], fade: -1, hoof, n: 0 }; tracks.strokes.push(tracks.cur);
    trackAdd(v.x, v.y, ang); return;
  }
  const dx = v.x - tracks.lx, dy = v.y - tracks.ly, d = Math.hypot(dx, dy);
  if (d >= TRACK_JUMP) { trackEnd(); tracks.cur = { pts: [], fade: -1, hoof, n: 0 }; tracks.strokes.push(tracks.cur); trackAdd(v.x, v.y, ang); return; }   // ugrás (teleport)
  for (let k = 1; k * TRACK_STEP <= d; k++) trackAdd(tracks.lx + dx / d * TRACK_STEP, tracks.ly + dy / d * TRACK_STEP, ang);   // az utolsó pontpártól 14 px-enként
}
// a pont tó- vagy hegykörben van-e (ott nincs nyom; a jármű oda amúgy sem jut be – collideTerrain)
function inTerrainCircle(x, y) { for (const c of World.circlesIn(x, y, 40)) if (Math.hypot(x - c.x, y - c.y) < c.r) return true; return false; }
// a nyom rajza: az utak után, a rajzlista előtt (a talajon fekszik, minden álló/mozgó alatt); szakaszonként két csík,
// a nézeten kívüli pontoknál megszakítva; legfeljebb 2 × TRACK_MAX szakasz
function drawTracks() {
  if (!tracks.strokes.length) return;
  camUpdate();
  ctx.lineWidth = TRACK_W; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const s of tracks.strokes) {
    const a = trackAlpha(s) * TRACK_ALPHA; if (!(a > 0.004) || !s.pts.length) continue;
    ctx.strokeStyle = 'rgba(' + TRACK_RGB + ',' + a.toFixed(3) + ')';
    if (s.hoof) {                                        // patkók: a haladás felé ívelő, hátul nyitott U
      ctx.lineWidth = 2.6; ctx.beginPath();
      for (const p of s.pts) {
        const x = p.s ? p.rx : p.lx, y = p.s ? p.ry : p.ly;
        if (boxOffScreen(x, y, x, y, 20)) continue;
        for (let i = 0; i <= 6; i++) { const a = p.a - 2.4 + i * 0.8, wx = x + Math.cos(a) * HOOF_R, wy = y + Math.sin(a) * HOOF_R; if (i) ctx.lineTo(scrX(wx, wy), scrY(wx, wy)); else ctx.moveTo(scrX(wx, wy), scrY(wx, wy)); }
      }
      ctx.stroke(); ctx.lineWidth = TRACK_W; continue;
    }
    for (const side of [0, 1]) {
      ctx.beginPath(); let pen = false;
      for (const p of s.pts) {
        const x = side ? p.rx : p.lx, y = side ? p.ry : p.ly;
        if (boxOffScreen(x, y, x, y, 30)) { pen = false; continue; }
        if (pen) ctx.lineTo(scrX(x, y), scrY(x, y)); else { ctx.moveTo(scrX(x, y), scrY(x, y)); pen = true; }
      }
      ctx.stroke();
    }
  }
  ctx.lineCap = 'butt'; ctx.lineJoin = 'miter';
}

// hegycsúcs: izo-kúp (alap = a kör izo-ellipszise, csúcs h magasan), a bal oldala világosabb, magasan havas
function drawMountain(sx, sy, r, h) {
  const a = r * ISO_RX, b = r * ISO_RY, top = sy - h;
  const tR = Math.asin(Math.min(0.99, -b / h)), tL = Math.PI - tR;   // az érintési pontok szöge (a csúcsból látszó kontúr)
  ctx.fillStyle = ROCK_DARK; ctx.beginPath(); ctx.moveTo(sx, top); ctx.ellipse(sx, sy, a, b, 0, tR, tL); ctx.closePath(); ctx.fill();
  ctx.fillStyle = ROCK_LIGHT; ctx.beginPath(); ctx.moveTo(sx, top); ctx.ellipse(sx, sy, a, b, 0, Math.PI / 2, tL); ctx.closePath(); ctx.fill();
  if (h >= SNOW_MIN_H) {                               // hósapka a csúcs körül (a kúp felső ~28%-a, hullámos alsó széllel)
    const f = 0.28, yb = top + (h - b * b / h) * f, xb = a * Math.sqrt(Math.max(0, 1 - (b / h) ** 2)) * f;
    ctx.fillStyle = SNOW_COLOR; ctx.beginPath(); ctx.moveTo(sx, top); ctx.lineTo(sx + xb, yb);
    ctx.lineTo(sx + xb * 0.45, yb - 5); ctx.lineTo(sx, yb + 4); ctx.lineTo(sx - xb * 0.45, yb - 5); ctx.lineTo(sx - xb, yb); ctx.closePath(); ctx.fill();
  }
}

// tábla: oszlop + tábla. telepules = kék tábla fehér szegéllyel és a város nevével; seb = fehér kör piros szegéllyel, „30”;
// vege = fehér kör, halvány „30”, fekete áthúzással (a korlátozás vége);
// vad / tehen = EU-s figyelmeztető háromszög (csúcsával felfelé, vastag piros szegély, fehér belső) fekete ugró őz / tehén sziluettel
const WARN_RED = '#d42020', WARN_BLACK = '#111111';
function warnTriangle(sx, base, half, h, inset) {      // háromszög-útvonal a súlypont körül `inset`-re kicsinyítve (ctx.beginPath után)
  const cy = base - h / 3, k = inset;                 // a súlypont az alaptól h/3-ra
  ctx.moveTo(sx, cy + (base - h - cy) * k); ctx.lineTo(sx + half * k, cy + (base - cy) * k); ctx.lineTo(sx - half * k, cy + (base - cy) * k); ctx.closePath();
}
// STOP (piros nyolcszög), főút (sárga rombusz), kanyar-nyíl (sárga tábla fekete nyíllal; text 'L' / 'R') – ADR-0043
function drawRoadRuleSign(sx, sy, kind, text) {
  const cy = sy - 46;
  if (kind === 'stop') {
    ctx.fillStyle = '#d42020'; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.beginPath();
    for (let i = 0; i < 8; i++) { const a = Math.PI / 8 + i * Math.PI / 4; ctx.lineTo(sx + Math.cos(a) * 14, cy + Math.sin(a) * 14); }
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ffffff'; ctx.font = 'bold 9px sans-serif'; ctx.fillText('STOP', sx, cy + 1);
  } else if (kind === 'fout') {
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.moveTo(sx, cy - 15); ctx.lineTo(sx + 15, cy); ctx.lineTo(sx, cy + 15); ctx.lineTo(sx - 15, cy); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffd21f'; ctx.beginPath(); ctx.moveTo(sx, cy - 11.5); ctx.lineTo(sx + 11.5, cy); ctx.lineTo(sx, cy + 11.5); ctx.lineTo(sx - 11.5, cy); ctx.closePath(); ctx.fill();
  } else {
    const d = text === 'L' ? -1 : 1, w = 17, h = 11;
    ctx.fillStyle = '#ffd21f'; ctx.strokeStyle = '#222222'; ctx.lineWidth = 2; ctx.fillRect(sx - w, cy - h, 2 * w, 2 * h); ctx.strokeRect(sx - w, cy - h, 2 * w, 2 * h);
    ctx.fillStyle = '#111111'; ctx.beginPath(); ctx.moveTo(sx + d * 11, cy); ctx.lineTo(sx, cy - 8); ctx.lineTo(sx, cy - 3); ctx.lineTo(sx - d * 11, cy - 3); ctx.lineTo(sx - d * 11, cy + 3); ctx.lineTo(sx, cy + 3); ctx.lineTo(sx, cy + 8); ctx.closePath(); ctx.fill();   // nyíl a kanyar irányába
  }
}
// gyalogátkelő az iskolák előtt: fehér csíkok az úttesten (az út irányában hosszú sávok az út szélességén át)
function drawZebras() {
  const zs = World.zebrasIn(player.x, player.y, viewRadius() + 150); if (!zs.length) return;
  camUpdate(); ctx.fillStyle = 'rgba(255,255,255,0.9)';
  for (const z of zs) {
    const tx = Math.cos(z.a), ty = Math.sin(z.a), nx = -ty, ny = tx, n = Math.max(3, Math.round(z.w / 18)), step = z.w / n, hl = z.l / 2;
    for (let i = 0; i < n; i++) {
      const c = -z.w / 2 + step * (i + 0.5), hw = step * 0.28, px = z.x + nx * c, py = z.y + ny * c;
      ctx.beginPath();
      [[-hl, -hw], [hl, -hw], [hl, hw], [-hl, hw]].forEach(([u, v], k) => { const X = px + tx * u + nx * v, Y = py + ty * u + ny * v; k ? ctx.lineTo(scrX(X, Y), scrY(X, Y)) : ctx.moveTo(scrX(X, Y), scrY(X, Y)); });
      ctx.closePath(); ctx.fill();
    }
  }
}
function drawWarnSign(sx, sy, kind) {
  const base = sy - 33, half = 17, h = 30;             // ~34 px széles háromszög a ~36 px-es oszlop tetején
  ctx.lineJoin = 'round';
  ctx.fillStyle = WARN_RED; ctx.strokeStyle = WARN_RED; ctx.lineWidth = 2;
  ctx.beginPath(); warnTriangle(sx, base, half, h, 1); ctx.fill(); ctx.stroke();        // piros szegély (lekerekített sarok)
  ctx.fillStyle = '#ffffff'; ctx.beginPath(); warnTriangle(sx, base, half, h, 0.68); ctx.fill();   // fehér belső
  ctx.save(); ctx.translate(sx, base - 8.5); ctx.scale(0.62, 0.62);   // a sziluett a belső háromszög szélesebb, alsó felében
  ctx.fillStyle = WARN_BLACK; ctx.strokeStyle = WARN_BLACK; ctx.lineCap = 'round';
  ctx.beginPath();
  if (kind === 'vad') {                                // ugró őz jobbra: hosszúkás test, nyak + fej, agancs, előre/hátra nyújtott lábak
    ctx.ellipse(-1, 0, 6.5, 2.8, -0.2, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(10, -6, 2.6, 1.7, -0.4, 0, Math.PI * 2); ctx.fill();      // fej
    ctx.lineWidth = 3.4; ctx.beginPath(); ctx.moveTo(5, -1); ctx.lineTo(9, -5.5); ctx.stroke();   // nyak
    ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(9, -7); ctx.lineTo(6.5, -9.5); ctx.moveTo(10, -7.5); ctx.lineTo(9, -9.5); ctx.stroke();   // agancs
    ctx.lineWidth = 2.2; ctx.beginPath();
    ctx.moveTo(4, 1.5); ctx.lineTo(10.5, 4.5); ctx.moveTo(3, 2); ctx.lineTo(8, 6.5);       // előre nyújtott lábak
    ctx.moveTo(-6, 1.5); ctx.lineTo(-12, 4); ctx.moveTo(-5, 2); ctx.lineTo(-10.5, 6.5);    // hátranyújtott lábak
    ctx.moveTo(-7, -1); ctx.lineTo(-9, -3); ctx.stroke();                                  // kis farok
  } else if (kind === 'iskola') {                      // két gyerek kézen fogva (a nagyobb és a kisebb): fej, test, láb, összekötött kéz
    ctx.lineWidth = 2.4;
    for (const [x, hh] of [[-5, 1], [5, 0]]) {
      ctx.beginPath(); ctx.arc(x, -7 + hh * 1.5, 2.3, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.moveTo(x, -4.5 + hh * 1.5); ctx.lineTo(x, 2); ctx.moveTo(x, 2); ctx.lineTo(x - 2, 7); ctx.moveTo(x, 2); ctx.lineTo(x + 2, 7); ctx.stroke();
    }
    ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(-5, -2); ctx.lineTo(0, -2.5); ctx.lineTo(5, -2); ctx.stroke();   // kéz a kézben
  } else {                                             // tehén jobbra: zömök test, lehajtott fej szarvakkal, négy láb, farok, tőgy
    ctx.ellipse(-0.5, -1, 7.5, 3.6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(9, -1.5, 3, 2.2, 0.3, 0, Math.PI * 2); ctx.fill();        // fej
    ctx.beginPath(); ctx.ellipse(-1, 2.6, 2, 1.3, 0, 0, Math.PI * 2); ctx.fill();          // tőgy
    ctx.lineWidth = 2.4; ctx.beginPath();
    ctx.moveTo(-5.5, 1); ctx.lineTo(-5.5, 7); ctx.moveTo(-2.5, 1.5); ctx.lineTo(-2.5, 7);
    ctx.moveTo(3, 1.5); ctx.lineTo(3, 7); ctx.moveTo(5.5, 1); ctx.lineTo(5.5, 7);          // lábak
    ctx.moveTo(-8, -3); ctx.lineTo(-10.5, 2);                                              // lógó farok
    ctx.stroke();
    ctx.lineWidth = 1.7; ctx.beginPath(); ctx.moveTo(8.5, -3.2); ctx.lineTo(8, -5.5); ctx.moveTo(10.5, -3); ctx.lineTo(11.5, -5.2); ctx.stroke();   // szarvak
  }
  ctx.restore(); ctx.lineCap = 'butt'; ctx.lineJoin = 'miter';
}
function drawSign(sx, sy, kind, text) {
  const warn = kind === 'vad' || kind === 'tehen' || kind === 'iskola';
  drawShadow(sx, sy - 4, 6, 3);
  const post = warn ? 36 : 34;
  ctx.fillStyle = '#8d9399'; ctx.fillRect(sx - 1.5, sy - post, 3, post);   // oszlop
  if (warn) { drawWarnSign(sx, sy, kind); return; }
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  if (kind === 'kor') { drawRoundSign(sx, sy); ctx.textBaseline = 'alphabetic'; return; }
  if (kind === 'stop' || kind === 'fout' || kind === 'kanyar') { drawRoadRuleSign(sx, sy, kind, text); ctx.textBaseline = 'alphabetic'; return; }
  if (kind === 'telepules') {
    ctx.font = 'bold 12px sans-serif';
    const w = Math.max(40, ctx.measureText(text).width + 14), h = 20, x = sx - w / 2, y = sy - 34 - h;
    ctx.fillStyle = '#1f4f9e'; ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.strokeRect(x + 2, y + 2, w - 4, h - 4);
    ctx.fillStyle = '#ffffff'; ctx.fillText(text, sx, y + h / 2 + 1);
  } else {
    const cy = sy - 34 - 11;
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(sx, cy, 11, 0, Math.PI * 2); ctx.fill();
    ctx.font = 'bold 11px sans-serif';
    if (kind === 'seb') {
      ctx.strokeStyle = '#d42020'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(sx, cy, 9.5, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#111111'; ctx.fillText(text || '30', sx, cy + 1);
    } else {
      ctx.strokeStyle = '#333333'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(sx, cy, 10.5, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#a0a0a0'; ctx.fillText('30', sx, cy + 1);
      ctx.strokeStyle = '#111111'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(sx - 7, cy + 7); ctx.lineTo(sx + 7, cy - 7); ctx.stroke();
    }
  }
  ctx.textBaseline = 'alphabetic';
}

// közlekedési lámpa: szürke oszlop + sötét ház három lámpával (felül piros, középen sárga, alul zöld);
// az aktuális állapot lámpája fényes (kis izzással), a többi tompa
const LIGHT_COLORS = { piros: '#ff3b2f', sarga: '#ffd230', zold: '#35e06a', pirosDim: '#4a1a18', sargaDim: '#4d4010', zoldDim: '#173d22', house: '#2a2d33', post: '#8d9399' };
const LIGHT_LAMPS = [['piros', -35], ['sarga', -26.5], ['zold', -18]];   // a lámpák sorrendje és a talp feletti magassága (px)
function drawLight(sx, sy, state) {
  const C = LIGHT_COLORS;
  drawShadow(sx, sy - 2, 5, 2.5);
  ctx.fillStyle = C.post; ctx.fillRect(sx - 1.5, sy - 38, 3, 38);                   // oszlop (~38 px)
  ctx.fillStyle = C.house; ctx.fillRect(sx - 5.5, sy - 40, 11, 27);                  // a lámpaház
  for (const [name, dy] of LIGHT_LAMPS) {
    const on = name === state, cy = sy + dy;
    if (on) { ctx.globalAlpha = 0.3; ctx.fillStyle = C[name]; ctx.beginPath(); ctx.arc(sx, cy, 8, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1; }   // izzás
    ctx.fillStyle = on ? C[name] : C[name + 'Dim']; ctx.beginPath(); ctx.arc(sx, cy, 3.2, 0, Math.PI * 2); ctx.fill();
  }
}

// egy ház kirajzolása izometrikusan: látható oldalfalak + tető a típus szerint
// típusonkénti jel (az ajtó fölötti tábla): teljes név + szín + ikon-azonosító; a lakóházhoz nincs
function houseSign(type, seed) {                          // a gyár neve a fajtája (factoryKind a seedből); seed nélkül általános
  switch (type) {
    case 'gyar': return { label: seed === undefined ? 'Gyár' : FACTORY_LABEL[factoryKind(seed)], color: '#8a8f98', icon: 'gyar' };
    case 'iskola': return { label: 'Iskola', color: '#e0b43a', icon: 'iskola' };
    case 'iroda': return { label: 'Iroda', color: '#5b7fa6', icon: 'iroda' };
    case 'bolt': return { label: 'Bolt', color: '#3f9e5e', icon: 'bolt' };
    case 'etterem': return { label: 'Étterem', color: '#c7563f', icon: 'etterem' };
    case 'tanya': return { label: 'TANYA', color: '#d98a3a', icon: 'tanya' };
    case 'szalon': return { label: 'SZALON', color: '#2f8f9a', icon: 'szalon' };
    case 'allatkert': return { label: 'ZOO', color: '#5aa84a', icon: 'allatkert' };
    case 'uzlet': return { label: 'BOLTSOR', color: '#e86a9a', icon: 'uzlet' };
    case 'istallo': return { label: 'ISTÁLLÓ', color: '#a8692e', icon: 'istallo' };
    default: return null;                            // lakóház: nincs jel
  }
}
const HOME_SIGN = Object.freeze({ label: 'OTTHON', color: '#e86a9a', icon: 'otthon' });
const signFor = h => (h.type === 'lakohaz' && isHome(h) ? HOME_SIGN : houseSign(h.type, h.seed));   // a ház cégtáblája; a saját otthoné OTTHON (ADR-0063)
// egy háztípus-ikon kirajzolása (sx,sy) köré, r sugárral – egyszerű, felismerhető vektor
function drawHouseIcon(sx, sy, r, icon) {
  ctx.save(); ctx.translate(sx, sy);
  if (icon === 'gyar') {                               // gyár: épület + kémény füsttel
    ctx.fillStyle = '#5a5f66'; ctx.fillRect(-r, 0, 2 * r, r); ctx.fillRect(r * 0.4, -r * 0.8, r * 0.4, r * 0.8);   // test + kémény
    ctx.fillStyle = '#cfd4da'; ctx.beginPath(); ctx.arc(r * 0.6, -r, r * 0.3, 0, Math.PI * 2); ctx.fill();           // füst
  } else if (icon === 'iskola') {                      // iskola: ballagó-kalap
    ctx.fillStyle = '#2b2b2b'; ctx.beginPath(); ctx.moveTo(0, -r * 0.3); ctx.lineTo(r, 0); ctx.lineTo(0, r * 0.3); ctx.lineTo(-r, 0); ctx.closePath(); ctx.fill();   // tető-rombusz
    ctx.fillStyle = '#2b2b2b'; ctx.fillRect(-r * 0.5, 0, r, r * 0.4);                                                 // alja
    ctx.strokeStyle = '#e0b43a'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(r, 0); ctx.lineTo(r, r * 0.6); ctx.stroke();   // bojt
  } else if (icon === 'iroda') {                       // iroda: épület ablakokkal
    ctx.fillStyle = '#4f6a86'; ctx.fillRect(-r * 0.8, -r, r * 1.6, 2 * r);
    ctx.fillStyle = '#cfe0f0'; for (let yy = -r * 0.7; yy < r * 0.8; yy += r * 0.55) for (let xx = -r * 0.5; xx < r * 0.5; xx += r * 0.55) ctx.fillRect(xx, yy, r * 0.3, r * 0.3);
  } else if (icon === 'bolt') {                        // bolt: bevásárlókosár
    ctx.strokeStyle = '#2f7d4a'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-r, -r * 0.4); ctx.lineTo(-r * 0.6, -r * 0.4); ctx.lineTo(-r * 0.3, r * 0.5); ctx.lineTo(r * 0.7, r * 0.5); ctx.lineTo(r, -r * 0.2); ctx.lineTo(-r * 0.4, -r * 0.2); ctx.stroke();   // kosár
    ctx.fillStyle = '#2f7d4a'; ctx.beginPath(); ctx.arc(-r * 0.1, r * 0.8, 1.6, 0, Math.PI * 2); ctx.arc(r * 0.5, r * 0.8, 1.6, 0, Math.PI * 2); ctx.fill();   // kerekek
  } else if (icon === 'allatkert') {                   // állatkert: zsiráf-nyak és fej
    ctx.fillStyle = '#f0c040'; ctx.fillRect(-r * 0.15, -r, r * 0.4, r * 1.7); ctx.beginPath(); ctx.ellipse(r * 0.35, -r * 0.85, r * 0.55, r * 0.3, -0.2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#9a6a1a'; ctx.fillRect(-r * 0.05, -r * 0.2, r * 0.18, r * 0.18); ctx.fillRect(r * 0.05, r * 0.3, r * 0.15, r * 0.15); ctx.fillStyle = '#222'; ctx.fillRect(r * 0.45, -r * 0.9, 2, 2);
  } else if (icon === 'istallo') {                     // istálló: patkó
    ctx.strokeStyle = '#d9dde2'; ctx.lineWidth = r * 0.42; ctx.beginPath(); ctx.arc(0, -r * 0.1, r * 0.62, Math.PI * 0.72, Math.PI * 2.28); ctx.stroke();
    ctx.fillStyle = '#5a5f66'; for (const [px, py] of [[-0.6, 0.05], [-0.42, -0.52], [0.42, -0.52], [0.6, 0.05]]) ctx.fillRect(px * r - 1, py * r - 1, 2, 2);
  } else if (icon === 'otthon') {                      // saját otthon: házikó szívvel
    ctx.fillStyle = '#fff3d8'; ctx.fillRect(-r * 0.7, -r * 0.1, r * 1.4, r * 1.1); ctx.fillStyle = '#c7563f'; ctx.beginPath(); ctx.moveTo(-r, 0); ctx.lineTo(0, -r); ctx.lineTo(r, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#e8447a'; ctx.beginPath(); ctx.arc(-r * 0.2, r * 0.3, r * 0.22, 0, Math.PI * 2); ctx.arc(r * 0.2, r * 0.3, r * 0.22, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.moveTo(-r * 0.42, r * 0.38); ctx.lineTo(r * 0.42, r * 0.38); ctx.lineTo(0, r * 0.85); ctx.closePath(); ctx.fill();
  } else if (icon === 'uzlet') {                       // BOLTSOR: csíkos ponyvás kis üzlet
    ctx.fillStyle = '#fff3d8'; ctx.fillRect(-r * 0.85, -r * 0.2, r * 1.7, r * 1.2); ctx.fillStyle = '#8a5a34'; ctx.fillRect(r * 0.15, r * 0.25, r * 0.45, r * 0.75); ctx.fillStyle = '#9fd8ee'; ctx.fillRect(-r * 0.6, r * 0.2, r * 0.55, r * 0.45);
    for (let i = 0; i < 4; i++) { ctx.fillStyle = i % 2 ? '#ffffff' : '#e86a9a'; ctx.fillRect(-r + i * r * 0.5, -r * 0.85, r * 0.5, r * 0.7); }
  } else if (icon === 'szalon') {                      // járműszalon: autó oldalnézetben
    ctx.fillStyle = '#2f8f9a'; ctx.fillRect(-r, 0, 2 * r, r * 0.6); ctx.fillRect(-r * 0.55, -r * 0.5, r * 1.1, r * 0.55);
    ctx.fillStyle = '#e8f6f8'; ctx.fillRect(-r * 0.4, -r * 0.35, r * 0.35, r * 0.3); ctx.fillRect(r * 0.05, -r * 0.35, r * 0.35, r * 0.3);
    ctx.fillStyle = '#222'; ctx.beginPath(); ctx.arc(-r * 0.55, r * 0.65, r * 0.25, 0, Math.PI * 2); ctx.arc(r * 0.55, r * 0.65, r * 0.25, 0, Math.PI * 2); ctx.fill();
  } else if (icon === 'etterem') {                     // étterem: villa + kés
    ctx.strokeStyle = '#eee'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-r * 0.4, -r); ctx.lineTo(-r * 0.4, r); ctx.stroke();                                 // villa nyele
    ctx.beginPath(); ctx.moveTo(-r * 0.7, -r); ctx.lineTo(-r * 0.7, -r * 0.3); ctx.moveTo(-r * 0.1, -r); ctx.lineTo(-r * 0.1, -r * 0.3); ctx.stroke();   // villa foga
    ctx.beginPath(); ctx.moveTo(r * 0.5, -r); ctx.lineTo(r * 0.5, r); ctx.moveTo(r * 0.5, -r); ctx.lineTo(r * 0.8, -r * 0.4); ctx.stroke();               // kés
  } else if (icon === 'tanya') {                       // tanya: piros pajta, fehér keresztes kapu
    ctx.fillStyle = '#c0453a'; ctx.beginPath(); ctx.moveTo(-r, r); ctx.lineTo(-r, -r * 0.2); ctx.lineTo(0, -r); ctx.lineTo(r, -r * 0.2); ctx.lineTo(r, r); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.2; ctx.strokeRect(-r * 0.45, r * 0.1, r * 0.9, r * 0.9);
    ctx.beginPath(); ctx.moveTo(-r * 0.45, r * 0.1); ctx.lineTo(r * 0.45, r); ctx.moveTo(r * 0.45, r * 0.1); ctx.lineTo(-r * 0.45, r); ctx.stroke();
  }
  ctx.restore();
}

// az izometrikus kamera a -x,-y felől néz, így a kamera felőli (elülső) két oldalfal
// a 'px' (x = cx+hw) és 'py' (y = cy+hh). Hátulról előre: előbb 'px', majd 'py' (a py van elöl).
function visibleWalls() { return ['px', 'py']; }
// melyik oldalon van az ajtó a h.door helye alapján: px/py (elülső, látható) vagy nx/ny (hátsó)
function doorSide(h) {
  const dx = h.door.x - h.x, dy = h.door.y - h.y;
  if (Math.abs(dx) >= Math.abs(dy)) return dx >= 0 ? 'px' : 'nx';
  return dy >= 0 ? 'py' : 'ny';
}
// az ajtó 4 VILÁG-sarka a fal síkjában (ezért fekszik a falon, nem áll ki)
const DOOR_W = 22, DOOR_H = 42;  // ajtó szélesség (a fal mentén) és magasság (z)
function doorQuad(h, side) {
  const hw = h.w / 2, hh = h.h / 2, d = DOOR_W / 2, Z = Math.min(DOOR_H, h.height - 4);
  if (side === 'py') { const y = h.y + hh; return [[h.x - d, y, 0], [h.x + d, y, 0], [h.x + d, y, Z], [h.x - d, y, Z]]; }
  if (side === 'px') { const x = h.x + hw; return [[x, h.y - d, 0], [x, h.y + d, 0], [x, h.y + d, Z], [x, h.y - d, Z]]; }
  if (side === 'ny') { const y = h.y - hh; return [[h.x - d, y, 0], [h.x + d, y, 0], [h.x + d, y, Z], [h.x - d, y, Z]]; }
  const x = h.x - hw; return [[x, h.y - d, 0], [x, h.y + d, 0], [x, h.y + d, Z], [x, h.y - d, Z]];   // nx
}

// a lakóház otthonos jegyei: kémény a tetőn + kis kertkapu az ajtó előtt
function drawHomeDetails(h) {
  const hw = h.w / 2, hh = h.h / 2, z = h.height;
  // kémény a tető hátsó sarka közelében (kis füsttel)
  const [kx, ky] = worldToScreen(h.x + hw * 0.5, h.y - hh * 0.5, z + 12);
  ctx.fillStyle = '#6b4a30'; ctx.fillRect(kx - 3, ky - 10, 6, 14);
  ctx.fillStyle = 'rgba(210,210,210,0.7)'; ctx.beginPath(); ctx.arc(kx, ky - 14, 4, 0, Math.PI * 2); ctx.fill();
  // izometrikus léckerítés a ház ELŐTT (a talajon), kapu-réssel az ajtónál – nem takarja az ajtót
  const fy = h.door.y + 14;                              // a kerítés vonala az ajtó előtt
  const x0 = h.x - hw + 6, x1 = h.x + hw - 6;            // a telek szélessége
  const gate = 16;                                       // a kapu-rés fél-szélessége (az ajtó x-énél)
  const PICK = 9;                                        // a lécek magassága (z)
  const rail = (ax, bx, zz) => { const [p0x, p0y] = worldToScreen(ax, fy, zz), [p1x, p1y] = worldToScreen(bx, fy, zz); ctx.beginPath(); ctx.moveTo(p0x, p0y); ctx.lineTo(p1x, p1y); ctx.stroke(); };
  ctx.strokeStyle = '#d8b88a'; ctx.lineWidth = 2;
  // vízszintes léc (fent), a kapu-rést kihagyva
  rail(x0, h.door.x - gate, PICK); rail(h.door.x + gate, x1, PICK);
  // függőleges lécek a talajtól a tetejükig, szintén a rést kihagyva
  for (let lx = x0; lx <= x1 + 0.1; lx += 11) {
    if (lx > h.door.x - gate && lx < h.door.x + gate) continue;   // a kapu helyén nincs léc
    const [bx, by] = worldToScreen(lx, fy, 0), [tx, ty] = worldToScreen(lx, fy, PICK);
    ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(tx, ty); ctx.stroke();
  }
  // kapu-oszlopok a rés két szélén (kicsit magasabbak)
  ctx.lineWidth = 3;
  for (const px of [h.door.x - gate, h.door.x + gate]) { const [bx, by] = worldToScreen(px, fy, 0), [tx, ty] = worldToScreen(px, fy, PICK + 4); ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(tx, ty); ctx.stroke(); }
}
// --- tető-felépítmények (ADR-0019): a World.houseFeatures táblából rajzol (egy forrás: a hely és a magasság a táblából) ---
// A felépítmény a lapos tetőn áll (z = h.height), a teste legfeljebb z + f.top magas és f.r széles; a rajz (füst, hátsó sarkok)
// legfeljebb f.up px-szel nyúlik a z + f.top fölé és f.rw széles (a world.js takarási sziluettje ezt fedi; a smoke teszt méri). Csak a ház seedjéből és a színeiből dolgozik: nincs véletlen, nincs idő.
const BRICK = '#a0523d', BRICK_CAP = '#7d3f30', CHIMNEY_HOLE = '#2c211d', GLASS = '#a9d3e6', OUTLINE = '#1b1410';
const UMBRELLA_COLORS = ['#c7563f', '#e0b43a', '#3f9e5e', '#5b7fa6'];
// világ-pontokból sokszög (z-vel) kitöltve + körvonallal
function polyLine(pts, fill, line) { fillIsoPoly(pts, fill); ctx.strokeStyle = line || OUTLINE; ctx.lineWidth = 1; ctx.stroke(); }
// izometrikus doboz: középpont (cx,cy), z0..z1, fél-méretek hx,hy; látható lapok: py (elöl), px (jobbra), teteje
function isoBox(cx, cy, z0, z1, hx, hy, cFront, cRight, cTop) {
  polyLine([[cx - hx, cy + hy, z0], [cx + hx, cy + hy, z0], [cx + hx, cy + hy, z1], [cx - hx, cy + hy, z1]], cFront);
  polyLine([[cx + hx, cy - hy, z0], [cx + hx, cy + hy, z0], [cx + hx, cy + hy, z1], [cx + hx, cy - hy, z1]], cRight);
  polyLine([[cx - hx, cy - hy, z1], [cx + hx, cy - hy, z1], [cx + hx, cy + hy, z1], [cx - hx, cy + hy, z1]], cTop);
}
// kémény: téglatest + szélesebb fej; a füst a seedből eltolt, halványodó pöffek (nincs animáció)
function drawChimney(h, f, cx, cy, z, puffs) {
  const s = f.r * 0.8, capZ = z + f.top - 3;
  isoBox(cx, cy, z, capZ, s, s, BRICK, shade(BRICK, 0.28), BRICK_CAP);
  isoBox(cx, cy, capZ, z + f.top, f.r, f.r, shade(BRICK_CAP, -0.1), shade(BRICK_CAP, 0.2), CHIMNEY_HOLE);
  const [sx, sy] = worldToScreen(cx, cy, z + f.top);
  for (let k = 0; k < puffs; k++) {
    const off = ((h.seed >>> (k * 5)) & 7) - 3;
    ctx.fillStyle = `rgba(225,225,230,${(0.8 - 0.22 * k).toFixed(2)})`;
    ctx.beginPath(); ctx.arc(sx + off + k * 2, sy - 7 - k * 9, 4 + k * 1.6, 0, Math.PI * 2); ctx.fill();
  }
}
// fűrészfogas tető: az x tengely mentén futó fogak, y mentén sorban; a lejtős (kamera felőli) oldal üvegezett, a gerinc tetőszínű
function drawSawtooth(h, f, cx, cy, z) {
  const hw = h.w / 2, hh = h.h / 2, span = hh * 0.6, n = 3, dy = span / n;
  const hx = Math.min(hw * 0.8, 2 * f.r - span / 2), y0 = cy - span / 2;      // képernyő-fél-szélesség ≈ (hx + span/2) / 2 ≤ r
  const top = z + f.top, band = shade(h.roof, 0.05), cap = shade(h.roof, 0.3);
  for (let i = 0; i < n; i++) {                                               // hátulról előre
    const ya = y0 + i * dy, yb = ya + dy, t = 0.28, ym = ya + dy * t, zm = top - f.top * t;   // a gerinc a hátsó élen (ya, top), a láb elöl (yb, z)
    polyLine([[cx - hx, ym, zm], [cx + hx, ym, zm], [cx + hx, yb, z], [cx - hx, yb, z]], GLASS);                 // üvegezett lejtő (alsó rész)
    polyLine([[cx - hx, ya, top], [cx + hx, ya, top], [cx + hx, ym, zm], [cx - hx, ym, zm]], band);              // tömör gerincsáv (felső rész)
    polyLine([[cx + hx, ya, top], [cx + hx, yb, z], [cx + hx, ya, z]], cap);                                       // oldalsó háromszög (px)
  }
}
// óratorony: fal + kis piramis tető + óralap a kamera felőli falon + zászló
function drawClockTower(h, f, cx, cy, z) {
  const s = f.r * 0.8, zb = z + f.top * 0.62, ap = z + f.top - 9, br = f.r;
  isoBox(cx, cy, z, zb, s, s, h.wall, shade(h.wall, 0.22), shade(h.wall, -0.1));
  const A = [cx, cy, ap];                                                     // piramis: a két kamera felőli lap
  polyLine([[cx - br, cy + br, zb], [cx + br, cy + br, zb], A], shade(h.roof, 0.05));
  polyLine([[cx + br, cy - br, zb], [cx + br, cy + br, zb], A], shade(h.roof, 0.3));
  const [kx, ky] = worldToScreen(cx, cy + s, z + f.top * 0.34);                 // óralap az elülső falon
  ctx.fillStyle = '#f4efe0'; ctx.beginPath(); ctx.arc(kx, ky, 4, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#2b2b2b'; ctx.lineWidth = 1; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(kx, ky - 3); ctx.lineTo(kx, ky); ctx.lineTo(kx + 2, ky + 1); ctx.stroke();            // mutatók
  const [px, py] = worldToScreen(cx, cy, ap), [fx, fy] = worldToScreen(cx, cy, z + f.top);   // zászlórúd + zászló
  ctx.strokeStyle = '#3a3a3a'; ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(fx, fy); ctx.stroke();
  ctx.fillStyle = '#d33a3a'; ctx.beginPath(); ctx.moveTo(fx, fy); ctx.lineTo(fx + 7, fy + 2.5); ctx.lineTo(fx, fy + 5); ctx.closePath(); ctx.fill();
}
// antenna: vékony árboc két keresztpánttal és (statikus) piros jelzőfénnyel
function drawAntenna(h, f, cx, cy, z) {
  const [bx, by] = worldToScreen(cx, cy, z), [tx, ty] = worldToScreen(cx, cy, z + f.top - 2);
  ctx.strokeStyle = '#4a4e55'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(tx, ty);
  for (const k of [0.55, 0.8]) { const yy = by + (ty - by) * k; ctx.moveTo(bx - 3, yy); ctx.lineTo(bx + 3, yy); }
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,70,70,0.35)'; ctx.beginPath(); ctx.arc(tx, ty, f.r, 0, Math.PI * 2); ctx.fill();   // fénykör
  ctx.fillStyle = '#e03030'; ctx.beginPath(); ctx.arc(tx, ty, 1.8, 0, Math.PI * 2); ctx.fill();                  // jelzőfény
}
// tetődoboz (gépészeti szekrény) szellőzővel
function drawRoofBox(h, f, cx, cy, z) {
  const s = f.r * 0.85;
  isoBox(cx, cy, z, z + f.top, s, s, shade(h.wall, 0.1), shade(h.wall, 0.32), shade(h.roof, -0.2));
  const [vx, vy] = worldToScreen(cx, cy, z + f.top);                            // a tetején kerek szellőző
  ctx.fillStyle = '#34383d'; ctx.beginPath(); ctx.arc(vx, vy, s * 0.35, 0, Math.PI * 2); ctx.fill();
}
// tetőperem (parapet): a hátsó két él belső lapja + pereme
function drawParapet(h, f, z) {
  const hw = h.w / 2, hh = h.h / 2, t = 3, zt = z + f.top, inner = shade(h.wall, 0.12), rim = shade(h.wall, -0.2);
  polyLine([[h.x - hw, h.y - hh + t, z], [h.x + hw, h.y - hh + t, z], [h.x + hw, h.y - hh + t, zt], [h.x - hw, h.y - hh + t, zt]], inner);   // hátsó él (ny), belső lap
  polyLine([[h.x - hw + t, h.y - hh, z], [h.x - hw + t, h.y + hh, z], [h.x - hw + t, h.y + hh, zt], [h.x - hw + t, h.y - hh, zt]], shade(h.wall, 0.25));   // bal él (nx), belső lap
  polyLine([[h.x - hw, h.y - hh, zt], [h.x + hw, h.y - hh, zt], [h.x + hw, h.y - hh + t, zt], [h.x - hw, h.y - hh + t, zt]], rim);               // peremsáv (ny)
  polyLine([[h.x - hw, h.y - hh, zt], [h.x - hw + t, h.y - hh, zt], [h.x - hw + t, h.y + hh, zt], [h.x - hw, h.y + hh, zt]], rim);               // peremsáv (nx)
}
// tetőterasz: deszkapadló, korlát, 3 csíkos napernyő (a színek a seedből)
function drawTerrace(h, f, cx, cy, z) {
  const hh = h.h / 2, hy = hh * 0.35, hx = Math.min(h.w / 2 * 0.75, 2 * f.r - hy);
  const x0 = cx - hx, x1 = cx + hx, y0 = cy - hy, y1 = cy + hy, rz = z + 8;
  fillIsoPoly([[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], '#a47c52');                                  // padló
  const P = (x, y, zz) => worldToScreen(x, y, zz);
  const rail = (pts, posts) => {
    ctx.strokeStyle = '#e8e2d2'; ctx.lineWidth = 1.5; ctx.beginPath();
    pts.forEach(([x, y], i) => { const [sx, sy] = P(x, y, rz); i ? ctx.lineTo(sx, sy) : ctx.moveTo(sx, sy); });
    for (const [x, y] of posts) { const [a, b] = P(x, y, z), [c, d] = P(x, y, rz); ctx.moveTo(a, b); ctx.lineTo(c, d); }
    ctx.stroke();
  };
  rail([[x0, y1], [x0, y0], [x1, y0]], [[x0, y1], [x0, y0], [x1, y0]]);                                          // hátsó korlát
  for (let i = 0; i < 3; i++) {                                                                                   // napernyők, hátulról előre
    const ux = cx + (i - 1) * hx * 0.6, [sx, sy] = P(ux, cy, z + f.top), [bx, by] = P(ux, cy, z);
    ctx.strokeStyle = '#6b5a45'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(sx, sy + 6); ctx.stroke();
    const col = UMBRELLA_COLORS[(h.seed >>> (i * 3)) & 3];
    ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(sx - 8, sy + 6); ctx.quadraticCurveTo(sx, sy - 6, sx + 8, sy + 6); ctx.closePath(); ctx.fill();   // kupola
    ctx.fillStyle = '#f4efe0'; ctx.beginPath(); ctx.moveTo(sx, sy - 1.5); ctx.lineTo(sx - 3, sy + 6); ctx.lineTo(sx + 3, sy + 6); ctx.closePath(); ctx.fill();   // csík
  }
  rail([[x0, y1], [x1, y1], [x1, y0]], [[x1, y1], [x1, y0]]);                                                    // elülső korlát
}
// gabonasiló (tanya): henger kupolával; a kupola teteje z + f.top, a szélessége 2 × f.r (nincs túlnyúlás)
function drawSilo(h, f, cx, cy, z) {
  const [sx, by] = worldToScreen(cx, cy, z), r = f.r, ty = by - f.top + r;   // ty: a henger teteje, a kupola közepe
  ctx.fillStyle = '#c9ced3'; ctx.beginPath(); ctx.moveTo(sx - r, by); ctx.lineTo(sx - r, ty); ctx.arc(sx, ty, r, Math.PI, 0); ctx.lineTo(sx + r, by); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#c0453a'; ctx.beginPath(); ctx.arc(sx, ty, r, Math.PI, 0); ctx.closePath(); ctx.fill();   // piros kupola
  ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(sx - r, by); ctx.lineTo(sx - r, ty); ctx.arc(sx, ty, r, Math.PI, 0); ctx.lineTo(sx + r, by); ctx.closePath();
  for (const k of [1 / 3, 2 / 3]) { const y = by + (ty - by) * k; ctx.moveTo(sx - r, y); ctx.lineTo(sx + r, y); }   // abroncsok
  ctx.stroke();
}
const ROOF_FEATURE_ORDER = {};                           // típusonként a felépítmények hátulról előre (x+y szerint), egyszer számolva
function roofFeatureOrder(type) {
  return ROOF_FEATURE_ORDER[type] || (ROOF_FEATURE_ORDER[type] = World.houseFeatures(type).slice().sort((a, b) => (a.fx + a.fy) - (b.fx + b.fy)));
}
// a ház tetején álló felépítmények; a drawHouse hívja a tető után, az ajtó / tábla előtt
function drawRoofFeatures(h) {
  const feats = roofFeatureOrder(h.type);
  if (!feats.length) return;
  const z = h.height;
  for (const f of feats) {
    const cx = h.x + f.fx * h.w / 2, cy = h.y + f.fy * h.h / 2;
    if (f.kind === 'kemeny') drawChimney(h, f, cx, cy, z, h.type === 'gyar' ? 3 : 2);
    else if (f.kind === 'fureszfog') drawSawtooth(h, f, cx, cy, z);
    else if (f.kind === 'torony') drawClockTower(h, f, cx, cy, z);
    else if (f.kind === 'antenna') drawAntenna(h, f, cx, cy, z);
    else if (f.kind === 'tetodoboz') drawRoofBox(h, f, cx, cy, z);
    else if (f.kind === 'tetoperem') drawParapet(h, f, z);
    else if (f.kind === 'terasz') drawTerrace(h, f, cx, cy, z);
    else if (f.kind === 'silo') drawSilo(h, f, cx, cy, z);
  }
}
// --- falrészletek (ablakok, kirakat, kapu, napellenző, lámpás) a két látható falon (px, py) ---
// A fal koordinátái: u a fal mentén (a py falon a világ-x, a px falon a világ-y), z a magasság (0 = talaj).
// A windowSlots tiszta: a hely a falon belül van, az ajtó (± rés) és a fal széle kimarad; a sorok száma a magasságból adódik.
// A típusonkénti stílus: w ablakszél., wh magasság, pitch osztás, zb alsó él, rows max. sor, rowGap sorköz, edge fal-szél margó,
// dg az ajtó melletti rés (az ajtó fél-szélességén túl, csak a py falon), top felső margó, minWh legkisebb magasság, max ablak/zóna, fill = a zónát tölti.
const WALL_STYLE = {
  lakohaz: { py: { w: 12, wh: 14, pitch: 30, zb: 14, rows: 1, rowGap: 0, edge: 7, dg: 5, top: 4, minWh: 8, max: 1 },
             px: { w: 12, wh: 14, pitch: 36, zb: 14, rows: 1, rowGap: 0, edge: 7, dg: 0, top: 4, minWh: 8, max: 2 } },
  iskola:  { py: { w: 13, wh: 24, pitch: 26, zb: 12, rows: 2, rowGap: 8, edge: 10, dg: 8, top: 6, minWh: 14, max: 99 },
             px: { w: 13, wh: 24, pitch: 26, zb: 12, rows: 2, rowGap: 8, edge: 10, dg: 0, top: 6, minWh: 14, max: 99 } },
  iroda:   { py: { w: 11, wh: 12, pitch: 17, zb: 8, rows: 5, rowGap: 5, edge: 8, dg: 6, top: 6, minWh: 8, max: 99 },
             px: { w: 11, wh: 12, pitch: 17, zb: 8, rows: 5, rowGap: 5, edge: 8, dg: 0, top: 6, minWh: 8, max: 99 } },
  gyar:    { py: { w: 9, wh: 30, pitch: 22, zb: 40, rows: 1, rowGap: 0, edge: 10, dg: 6, top: 6, minWh: 14, max: 99 },     // a kapu fölött (z ≥ 40)
             px: { w: 9, wh: 40, pitch: 22, zb: 20, rows: 1, rowGap: 0, edge: 10, dg: 0, top: 6, minWh: 14, max: 99 } },
  bolt:    { py: { w: 46, wh: 28, pitch: 60, zb: 6, rows: 1, rowGap: 0, edge: 6, dg: 6, top: 30, minWh: 14, max: 1, fill: true },   // kirakat az ajtó két oldalán
             px: { w: 30, wh: 26, pitch: 46, zb: 10, rows: 1, rowGap: 0, edge: 12, dg: 0, top: 30, minWh: 14, max: 2 } },
  etterem: { py: { w: 16, wh: 20, pitch: 34, zb: 16, rows: 1, rowGap: 0, edge: 10, dg: 20, top: 14, minWh: 12, max: 99 },     // a rés a lámpásnak
             px: { w: 16, wh: 20, pitch: 34, zb: 16, rows: 1, rowGap: 0, edge: 10, dg: 0, top: 14, minWh: 12, max: 99 } },
  tanya:   { py: { w: 14, wh: 20, pitch: 40, zb: 20, rows: 1, rowGap: 0, edge: 6, dg: 6, top: 14, minWh: 12, max: 1 },
             px: { w: 18, wh: 20, pitch: 44, zb: 20, rows: 1, rowGap: 0, edge: 10, dg: 0, top: 14, minWh: 12, max: 2 } },
};
WALL_STYLE.allatkert = WALL_STYLE.bolt; WALL_STYLE.uzlet = WALL_STYLE.bolt; WALL_STYLE.istallo = WALL_STYLE.tanya;
WALL_STYLE.szalon = WALL_STYLE.bolt;                    // a szalon nagy kirakatai a boltéval azonosak (a tábla és az ikon különbözteti meg)
const WALL_GLASS = { lakohaz: GLASS, iskola: GLASS, iroda: '#5f8fbd', gyar: '#8fb0c0', bolt: '#cfe8f2', etterem: '#f2d38a', tanya: '#f4dfa6', szalon: '#bfe6ee', allatkert: '#c8ecc0', uzlet: '#ffe0ec', istallo: '#f4dfa6' };
const NO_SLOTS = [];
function computeSlots(h, side) {
  const st = WALL_STYLE[h.type];
  if (!st || !st[side]) return NO_SLOTS;
  const s = st[side], H = h.height, d = DOOR_W / 2;
  // sorok: a magasságból; ha nem fér, kisebb ablak, majd kevesebb sor
  let rows = s.rows, wh = 0;
  while (rows > 0) {
    wh = Math.min(s.wh, Math.floor((H - s.top - s.zb - (rows - 1) * s.rowGap) / rows));
    if (wh >= s.minWh) break;
    rows--;
  }
  if (rows <= 0) return NO_SLOTS;
  const lo = (side === 'py' ? h.x - h.w / 2 : h.y - h.h / 2) + s.edge, hi = (side === 'py' ? h.x + h.w / 2 : h.y + h.h / 2) - s.edge;
  const zones = side === 'py' ? [[lo, Math.min(hi, h.x - d - s.dg)], [Math.max(lo, h.x + d + s.dg), hi]] : [[lo, hi]];
  const out = [];
  for (const [a, b] of zones) {
    const L = b - a;
    if (L < Math.min(s.w, 10)) continue;
    const w = s.fill ? Math.min(L, s.w) : s.w;
    if (L < w) continue;
    const n = Math.min(s.max, Math.floor((L - w) / s.pitch) + 1), span = (n - 1) * s.pitch + w, start = a + (L - span) / 2;
    for (let r = 0; r < rows; r++) for (let i = 0; i < n; i++) {
      const u0 = start + i * s.pitch, z0 = s.zb + r * (wh + s.rowGap);
      out.push({ u0, u1: u0 + w, z0, z1: z0 + wh });
    }
  }
  return out;
}
const SLOT_CACHE = new WeakMap();                        // házanként (a h-t nem módosítjuk); a visszaadott tömb közös, ne módosítsd
function windowSlots(h, side) {
  if (side !== 'px' && side !== 'py') return NO_SLOTS;
  let c = SLOT_CACHE.get(h);
  if (!c || c.type !== h.type || c.x !== h.x || c.y !== h.y || c.w !== h.w || c.d !== h.h || c.z !== h.height) {
    c = { type: h.type, x: h.x, y: h.y, w: h.w, d: h.h, z: h.height, px: null, py: null };
    SLOT_CACHE.set(h, c);
  }
  return c[side] || (c[side] = computeSlots(h, side));
}
// a gyár nagy rolós kapuja a py falon, az ajtó mellett (a seedtől függően jobb vagy bal oldalon); null, ha nem fér
function gateSlot(h) {
  if (h.type !== 'gyar') return null;
  const d = DOOR_W / 2, hw = h.w / 2, z1 = Math.min(36, h.height - 12);
  const gw = Math.min(40, hw - 8 - (d + 8));
  if (gw < 20 || z1 < 20) return null;
  return (h.seed & 1) ? { u0: h.x - d - 8 - gw, u1: h.x - d - 8, z0: 0, z1 } : { u0: h.x + d + 8, u1: h.x + d + 8 + gw, z0: 0, z1 };
}
function wallPt(h, side, u, z) { return side === 'py' ? worldToScreen(u, h.y + h.h / 2, z) : worldToScreen(h.x + h.w / 2, u, z); }
function wallRect(h, side, u0, u1, z0, z1, fill) {       // a fal síkjában fekvő téglalap kitöltése
  const a = wallPt(h, side, u0, z0), b = wallPt(h, side, u1, z0), c = wallPt(h, side, u1, z1), e = wallPt(h, side, u0, z1);
  ctx.fillStyle = fill; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.lineTo(c[0], c[1]); ctx.lineTo(e[0], e[1]); ctx.closePath(); ctx.fill();
}
function wallLine(h, side, u0, z0, u1, z1) {             // vonal a jelenlegi pathhoz (stroke-ot a hívó végez)
  const a = wallPt(h, side, u0, z0), b = wallPt(h, side, u1, z1); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]);
}
function drawWindows(h, side, slots) {
  const px = side === 'px', glass = px ? shade(WALL_GLASS[h.type], 0.2) : WALL_GLASS[h.type];
  const lit = windowGlow > 0 && houseLit(h) ? `rgba(255,217,138,${(windowGlow * (px ? 0.85 : 1)).toFixed(2)})` : '';   // éjjel meleg fény az üvegen
  const shutter = ['#3f6e57', '#6b4a8a', '#a8403a', '#31566e'][(h.seed >>> 5) & 3];
  for (const s of slots) {
    if (h.type === 'lakohaz') {                          // spaletta (két oldalt) + párkány az ablak alatt
      const sh = px ? shade(shutter, 0.2) : shutter;
      wallRect(h, side, s.u0 - 4, s.u0 - 1, s.z0, s.z1, sh); wallRect(h, side, s.u1 + 1, s.u1 + 4, s.z0, s.z1, sh);
      wallRect(h, side, s.u0 - 1.5, s.u1 + 1.5, s.z0 - 2, s.z0, px ? '#cbbf9f' : '#efe6d2');
    }
    wallRect(h, side, s.u0, s.u1, s.z0, s.z1, glass);
    if (lit) wallRect(h, side, s.u0, s.u1, s.z0, s.z1, lit);
  }
  ctx.strokeStyle = h.type === 'gyar' ? '#2e3338' : OUTLINE; ctx.lineWidth = 1; ctx.beginPath();   // egy vonallal: keretek + osztók
  for (const s of slots) {
    const a = wallPt(h, side, s.u0, s.z0), b = wallPt(h, side, s.u1, s.z0), c = wallPt(h, side, s.u1, s.z1), e = wallPt(h, side, s.u0, s.z1);
    ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.lineTo(c[0], c[1]); ctx.lineTo(e[0], e[1]); ctx.closePath();
    const um = (s.u0 + s.u1) / 2, zm = (s.z0 + s.z1) / 2;
    if (h.type === 'iskola' || h.type === 'lakohaz' || h.type === 'etterem') wallLine(h, side, um, s.z0, um, s.z1);              // függőleges osztó
    if (h.type === 'iroda' || h.type === 'tanya') { wallLine(h, side, um, s.z0, um, s.z1); wallLine(h, side, s.u0, zm, s.u1, zm); }                      // rács
  }
  ctx.stroke();
}
function drawGate(h, g) {                                // rolós kapu: keret, lemez, vízszintes bordák
  const side = 'py';
  wallRect(h, side, g.u0 - 2, g.u1 + 2, 0, g.z1 + 2, '#3a3f45');
  wallRect(h, side, g.u0, g.u1, 0, g.z1, '#aab2b9');
  ctx.strokeStyle = '#6c747c'; ctx.lineWidth = 1; ctx.beginPath();
  const n = Math.max(2, Math.floor(g.z1 / 5));
  for (let k = 1; k < n; k++) wallLine(h, side, g.u0, g.z1 * k / n, g.u1, g.z1 * k / n);
  ctx.stroke();
}
function drawAwning(h) {                                 // csíkos napellenző a kirakat és az ajtó fölött (kifelé lejt)
  const hw = h.w / 2, y = h.y + h.h / 2, zTop = h.height - 10, zBot = zTop - 10, out = 14;
  if (zBot < Math.min(DOOR_H, h.height - 4) + 3) return;   // az ajtó fölé kell férnie
  const u0 = h.x - hw + 4, n = Math.max(2, Math.floor((2 * hw - 8) / 12)), sw = (2 * hw - 8) / n;
  const c0 = UMBRELLA_COLORS[h.seed & 3], c1 = '#f4efe0';
  for (let i = 0; i < n; i++) {
    const a = u0 + i * sw, b = a + sw;
    fillIsoPoly([[a, y, zTop], [b, y, zTop], [b, y + out, zBot], [a, y + out, zBot]], i & 1 ? c1 : c0);
  }
  ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1; ctx.beginPath();
  const p = worldToScreen(u0, y + out, zBot), q = worldToScreen(u0 + n * sw, y + out, zBot), r = worldToScreen(u0 + n * sw, y, zTop), s = worldToScreen(u0, y, zTop);
  ctx.moveTo(s[0], s[1]); ctx.lineTo(p[0], p[1]); ctx.lineTo(q[0], q[1]); ctx.lineTo(r[0], r[1]); ctx.stroke();
}
function drawLantern(h) {                                // lámpás az ajtó mellett (oldala a seedből), konzolon
  const d = DOOR_W / 2, u = h.x + ((h.seed >>> 3) & 1 ? -1 : 1) * (d + 9), zc = Math.min(DOOR_H, h.height - 4) - 12;
  if (zc < 8) return;
  const [bx, by] = wallPt(h, 'py', u, zc + 6), [lx, ly] = wallPt(h, 'py', u, zc);
  ctx.strokeStyle = '#2b2b2b'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(bx, by - 3); ctx.lineTo(bx, by); ctx.stroke();
  ctx.fillStyle = 'rgba(255,214,120,0.28)'; ctx.beginPath(); ctx.arc(lx, ly, 8, 0, Math.PI * 2); ctx.fill();          // fénykör
  ctx.fillStyle = '#3a2f25'; ctx.fillRect(lx - 3, ly - 4, 6, 8);                                                       // lámpatest
  ctx.fillStyle = '#ffd36a'; ctx.fillRect(lx - 1.5, ly - 2.5, 3, 5);                                                   // láng
}
// a ház falain a funkcióhoz illő részletek; a drawHouse hívja a falak és a tető után, az ajtó előtt (az ajtó felül marad)
function drawWallDetails(h) {
  if (!WALL_STYLE[h.type]) return;
  for (const side of visibleWalls()) {
    const slots = windowSlots(h, side);
    if (slots.length) drawWindows(h, side, slots);
  }
  if (h.type === 'gyar') { const g = gateSlot(h); if (g) drawGate(h, g); }
  else if (h.type === 'bolt' || h.type === 'uzlet') drawAwning(h);
  else if (h.type === 'etterem') drawLantern(h);
}
function drawHouse(h) {
  const hw = h.w / 2, hh = h.h / 2, z = h.height;
  const poly = (pts, fill, line) => { fillIsoPoly(pts, fill); if (line) { ctx.strokeStyle = line; ctx.lineWidth = 1; ctx.stroke(); } };
  const wline = (a, b, col) => { const [ax, ay] = worldToScreen(a[0], a[1], a[2] || 0), [bx, by] = worldToScreen(b[0], b[1], b[2] || 0); ctx.strokeStyle = col; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke(); };
  // csak a két kamera felőli (elülső) oldalfal – hátulról előre: px, majd py
  // px fal (x = cx+hw), a jobb oldali
  poly([[h.x + hw, h.y - hh, 0], [h.x + hw, h.y + hh, 0], [h.x + hw, h.y + hh, z], [h.x + hw, h.y - hh, z]], shade(h.wall, 0.22), '#1b1410');
  // py fal (y = cy+hh), a kamerához legközelebbi front-fal
  poly([[h.x - hw, h.y + hh, 0], [h.x + hw, h.y + hh, 0], [h.x + hw, h.y + hh, z], [h.x - hw, h.y + hh, z]], h.wall, '#1b1410');
  // tető
  if (h.roofType === 'lapos') {
    poly([[h.x - hw, h.y - hh, z], [h.x + hw, h.y - hh, z], [h.x + hw, h.y + hh, z], [h.x - hw, h.y + hh, z]], h.roof, '#1b1410');
    const lo = shade(h.roof, -0.12);                    // világosabb perem (tetőszegély)
    for (let k = 1; k <= 3; k++) { const yy = h.y - hh + (2 * hh) * k / 4; wline([h.x - hw, yy, z], [h.x + hw, yy, z], lo); }   // burkolat-vonalak
    wline([h.x - hw + 4, h.y - hh + 4, z], [h.x + hw - 4, h.y - hh + 4, z], lo);
  } else if (h.roofType === 'sator') {                  // négy lapú sátortető egy csúcsba
    const pk = z + 26;
    poly([[h.x - hw, h.y - hh, z], [h.x + hw, h.y - hh, z], [h.x, h.y, pk]], shade(h.roof, 0.25), '#1b1410');   // hátsó
    poly([[h.x - hw, h.y - hh, z], [h.x - hw, h.y + hh, z], [h.x, h.y, pk]], shade(h.roof, 0.12), '#1b1410');   // bal
    poly([[h.x + hw, h.y - hh, z], [h.x + hw, h.y + hh, z], [h.x, h.y, pk]], shade(h.roof, 0.18), '#1b1410');   // jobb
    poly([[h.x - hw, h.y + hh, z], [h.x + hw, h.y + hh, z], [h.x, h.y, pk]], h.roof, '#1b1410');                // elülső
    const ed = shade(h.roof, 0.4);                      // élek a sarkoktól a csúcsig
    for (const [cx2, cy2] of [[h.x - hw, h.y - hh], [h.x + hw, h.y - hh], [h.x - hw, h.y + hh], [h.x + hw, h.y + hh]]) wline([cx2, cy2, z], [h.x, h.y, pk], ed);
  } else {                                              // nyereg: gerinc az x tengely mentén (y=cy), két lap
    const pk = z + 22;
    poly([[h.x - hw, h.y - hh, z], [h.x + hw, h.y - hh, z], [h.x + hw, h.y, pk], [h.x - hw, h.y, pk]], shade(h.roof, 0.22), '#1b1410');  // hátsó lap
    poly([[h.x - hw, h.y + hh, z], [h.x + hw, h.y + hh, z], [h.x + hw, h.y, pk], [h.x - hw, h.y, pk]], h.roof, '#1b1410');               // elülső lap
    wline([h.x - hw, h.y, pk], [h.x + hw, h.y, pk], shade(h.roof, -0.2));   // gerinc (világos)
    const sh = shade(h.roof, 0.3);                      // cserépsorok az elülső lapon
    for (let k = 1; k <= 3; k++) { const yy = h.y + (hh) * k / 4, zz = pk - (pk - z) * k / 4; wline([h.x - hw, yy, zz], [h.x + hw, yy, zz], sh); }
  }
  if (h.type === 'lakohaz') drawHomeDetails(h);          // otthonos jegyek: kémény + kertkapu
  drawRoofFeatures(h);                                   // a speciális épületek tető-felépítményei (World.houseFeatures)
  drawWallDetails(h);                                    // falrészletek: ablakok, kirakat, kapu, napellenző (az ajtó előtt: az ajtó felül marad)
  // NAGY ajtó az elülső (py) falon – mindig látszik, a fal síkjában fekvő
  {
    const q = doorQuad(h, 'py');
    fillIsoPoly(q, '#e8d9a0');                           // világos keret (a teljes ajtónyílás)
    const inset = q.map(p => {                            // kicsit beljebb: az ajtólap
      const cx = (q[0][0] + q[1][0] + q[2][0] + q[3][0]) / 4, cy = (q[0][1] + q[1][1] + q[2][1] + q[3][1]) / 4, cz = (q[0][2] + q[2][2]) / 2;
      return [p[0] + (cx - p[0]) * 0.18, p[1] + (cy - p[1]) * 0.18, p[2] + (cz - p[2]) * 0.18];
    });
    fillIsoPoly(inset, '#4a2f1c');                        // ajtólap
    const [kx, ky] = worldToScreen(h.door.x + 6, h.door.y, 10); ctx.fillStyle = '#e8d9a0'; ctx.fillRect(kx - 1, ky - 1, 3, 3);   // kilincs
  }
  const sign = signFor(h);
  if (sign) {                                           // tábla a tető fölött: ikon + teljes név
    const up = h.type === 'uzlet' ? 26 : 0, [lx, ly] = worldToScreen(h.x, h.y + hh, z + 10 + up);   // a BOLTSOR táblája két rúdon, magasabban: a szomszéd táblája ne takarja
    if (up) { ctx.fillStyle = '#8a5a34'; for (const d of [-24, 21]) ctx.fillRect(lx + d, ly, 3, up + 8); }
    ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    const tw = ctx.measureText(sign.label).width, pad = 8, icon = 16, bw = icon + 6 + tw + pad * 2, bx = lx - bw / 2, by = ly - 22;
    ctx.fillStyle = 'rgba(20,16,12,0.82)'; ctx.fillRect(bx, by, bw, 22);     // sötét tábla-háttér (olvasható)
    ctx.strokeStyle = sign.color; ctx.lineWidth = 2; ctx.strokeRect(bx, by, bw, 22);
    drawHouseIcon(bx + pad + icon / 2, by + 11, icon / 2, sign.icon);        // ikon balra
    ctx.fillStyle = '#fff'; ctx.fillText(sign.label, bx + pad + icon + 6, by + 11);   // teljes név
    ctx.textBaseline = 'alphabetic';
  }
}

// ===== Éjszaka: sötétítés és fények (a világ fölött, a HUD alatt) =====
// A sötét réteg egy (fél felbontású, újrahasznosított) offscreen vászon: a fények lágy körként / kúpként kivágva belőle
// (destination-out), majd halvány színezéssel; végül egyetlen drawImage. Ha nincs offscreen vászon vagy színátmenet:
// egyszerű félátlátszó sötétítés + halvány fényfoltok. Nappal semmi nem rajzolódik és nem foglalódik.
const NIGHT_COLOR = '#0b1538', NIGHT_ALPHA = 0.68;       // a teljes éjszaka színe és erőssége
const NIGHT_SCALE = 0.5;                                 // a réteg felbontása a logikai mérethez képest (a lágy fényekhez elég)
const NIGHT_MAX = 60, NIGHT_PAD = 220;                   // legfeljebb ennyi fény (a legközelebbiek); a képernyőn kívüli ráhagyás (px)
const LIT_SHARE = 0.6;                                   // a házak ekkora hányada világít éjjel
const HEADLIGHT_LEN = 300, HEADLIGHT_CONES = [[0.52, 0.4], [0.36, 0.4], [0.2, 0.45]];   // fénykúp hossza (világ-px); [fél-nyílásszög, erősség]: egymásra rajzolva lágy szélű
const GLOW = { car: '#fff2c4', house: '#ffcf7a', boat: '#ffdf9a', self: '#cfe0ff' };
let windowGlow = 0;                                      // az ablakok világítása (0..1) az épp rajzolt drawCity-ben
let nightLayer = null;                                   // { cv, g, grads } vagy { cv: null } (nem támogatott); az első éjjeli képkocka hozza létre
function resetNight() { nightLayer = null; }
function nightState(t) { return { dark: 1 - World.dayInfo(t).daylight }; }   // 0 = nappal, 1 = teljes éjszaka
function houseLit(h) { return hash32(h.seed, 331) / 4294967296 < LIT_SHARE; }
function getNightLayer() {
  if (nightLayer) return nightLayer;
  nightLayer = { cv: null, g: null, grads: new Map() };
  try {
    const cv = document.createElement('canvas'), g = cv.getContext('2d'), probe = g.createRadialGradient(0, 0, 0, 0, 0, 1);
    if (probe && typeof probe.addColorStop === 'function') { nightLayer.cv = cv; nightLayer.g = g; }
  } catch (e) { /* nincs offscreen vászon: egyszerű sötétítés */ }
  return nightLayer;
}
function unitGlow(L, hex) {                              // egységsugarú, kifelé elhalványuló folt (színenként egyszer; a méretet a transzformáció adja)
  let gr = L.grads.get(hex);
  if (!gr) {
    const n = parseInt(hex.slice(1), 16), rgb = `${(n >> 16) & 255},${(n >> 8) & 255},${n & 255}`;
    gr = L.g.createRadialGradient(0, 0, 0, 0, 0, 1);
    gr.addColorStop(0, `rgba(${rgb},1)`); gr.addColorStop(0.45, `rgba(${rgb},0.6)`); gr.addColorStop(1, `rgba(${rgb},0)`);
    L.grads.set(hex, gr);
  }
  return gr;
}
// a rajzlistából a látható fények, a játékostól mért távolság szerint: [{ type, wx, wy, a, h, color, cone, d, k }], k = erősség (0..1)
function nightLights(list, dark) {
  const out = [];
  for (const e of list) {
    const on = e.self || e.traffic || e.moving;          // használt jármű (saját / forgalmi / más játékosé); a parkoló sötét
    let color = null;
    if (e.type === 'lampa') color = LIGHT_COLORS[e.state];
    else if (e.type === 'szokokut') color = '#bfe6ff';
    else if (e.type === 'sorompo') { if (e.st.red) color = LIGHT_COLORS.piros; else if (gateWhite(e.g, e.st)) color = '#f4f8ff'; }
    else if (e.type === 'transit') color = e.loco ? GLOW.car : GLOW.house;
    else if (e.type === 'house') { if (houseLit(e.h)) color = GLOW.house; }
    else if (e.type === 'car') { if (on) color = GLOW.car; }
    else if (e.type === 'boat') { if (on) color = GLOW.boat; }
    else if (e.type === 'player' || (e.type === 'horse' && e.self)) color = GLOW.self;
    if (!color) continue;
    const [sx, sy] = worldToScreen(e.wx, e.wy);
    if (sx < -NIGHT_PAD || sx > W + NIGHT_PAD || sy < -NIGHT_PAD || sy > H + NIGHT_PAD) continue;
    out.push({ type: e.type === 'sorompo' || e.type === 'szokokut' ? 'lampa' : e.type, wx: e.wx, wy: e.wy, a: e.a, h: e.h, color, cone: e.type === 'car' || (e.type === 'transit' && e.loco), d: Math.hypot(e.wx - player.x, e.wy - player.y), k: dark * (e.alpha != null ? e.alpha : 1) });
  }
  out.sort((p, q) => p.d - q.d);
  if (out.length > NIGHT_MAX) {                          // a levágás határán elhalványul, hogy ne ugorjon be/ki
    const cut = out[NIGHT_MAX].d, band = Math.max(1, cut * 0.3);
    out.length = NIGHT_MAX;
    for (const e of out) e.k *= Math.min(1, (cut - e.d) / band);
  }
  return out;
}
const outlineCache = new WeakMap();                      // ház → izo-körvonal (World.silhouette) és befoglaló doboza
function houseOutline(h) {
  let o = outlineCache.get(h);
  if (!o) {
    const pts = World.silhouette(h), xs = pts.map(p => p.x), ys = pts.map(p => p.y);
    outlineCache.set(h, o = { pts, x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) });
  }
  return o;
}
function insideOutline(o, x, y) {                        // pont a konvex burokban
  if (x < o.x0 || x > o.x1 || y < o.y0 || y > o.y1) return false;
  let sign = 0;
  for (let i = 0; i < o.pts.length; i++) {
    const a = o.pts[i], b = o.pts[(i + 1) % o.pts.length], c = (b.x - a.x) * (y - a.y) - (b.y - a.y) * (x - a.x);
    if (c !== 0) { if (sign && (c > 0) !== (sign > 0)) return false; sign = c; }
  }
  return true;
}
// a ház ablakainak útvonala (a g rétegre); az elöl álló ház által takart ablak kimarad, hogy ne világítson át rajta
function windowsPath(g, h, houses) {
  const me = houseOutline(h), front = houses.filter(o => {
    if (o === h || o.x + o.y <= h.x + h.y) return false;
    const q = houseOutline(o); return q.x0 < me.x1 && q.x1 > me.x0 && q.y0 < me.y1 && q.y1 > me.y0;
  });
  g.beginPath();
  for (const side of visibleWalls()) for (const s of windowSlots(h, side)) {
    const um = (s.u0 + s.u1) / 2, zm = (s.z0 + s.z1) / 2, c = side === 'py' ? iso(um, h.y + h.h / 2, zm) : iso(h.x + h.w / 2, um, zm);
    if (front.some(o => insideOutline(houseOutline(o), c.x, c.y))) continue;
    const p = wallPt(h, side, s.u0, s.z0), q = wallPt(h, side, s.u1, s.z0), r = wallPt(h, side, s.u1, s.z1), e = wallPt(h, side, s.u0, s.z1);
    g.moveTo(p[0], p[1]); g.lineTo(q[0], q[1]); g.lineTo(r[0], r[1]); g.lineTo(e[0], e[1]); g.closePath();
  }
}
// a fények foltjai a g vászonra; sc: a logikai px → vászon-px arány, hole: kivágás (különben színezés), mul: erősség-szorzó
function paintLights(g, lights, sc, hole, mul, fillOf) {
  const spot = (sx, sy, rx, ry, cut, tint) => {
    const al = (hole ? cut : tint) * mul; if (!(al > 0)) return;
    g.globalAlpha = al; g.setTransform(sc * rx, 0, 0, sc * ry, sc * sx, sc * sy);
    g.beginPath(); g.arc(0, 0, 1, 0, Math.PI * 2); g.fill();
  };
  for (const e of lights) {
    const k = e.k, [sx, sy] = worldToScreen(e.wx, e.wy);
    g.fillStyle = fillOf(hole ? '#000000' : e.color);
    if (e.type === 'lampa') {
      spot(sx, sy - 27, 28, 28, 0.9 * k, 0.5 * k);       // a lámpafej körül
      spot(sx, sy, 120, 60, 0.6 * k, 0.24 * k);          // a talajon
    } else if (e.type === 'house') {                     // a két látható fal előtti derengés
      const h = e.h, p = wallPt(h, 'py', h.x, h.height * 0.35), q = wallPt(h, 'px', h.y, h.height * 0.35);
      spot(p[0], p[1], h.w * 0.35 + 40, h.w * 0.25 + 30, 0.45 * k, 0.16 * k);
      spot(q[0], q[1], h.h * 0.35 + 40, h.h * 0.25 + 30, 0.4 * k, 0.14 * k);
    } else if (e.cone) {                                 // fényszóró: a talajra vetített körcikk a menetirányba
      const [fx, fy] = vehPt(sx, sy, e.a, VEH_BODY.auto.hl * 0.9, 0, 8), c = Math.cos(e.a), s = Math.sin(e.a), l = sc * HEADLIGHT_LEN;
      g.setTransform(l * (c - s) * ISO_X, l * (c + s) * ISO_Y, -l * (c + s) * ISO_X, l * (c - s) * ISO_Y, sc * fx, sc * fy);
      for (const [w, al] of HEADLIGHT_CONES) {
        g.globalAlpha = al * (hole ? 1 : 0.3) * k * mul;
        g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 1, -w, w); g.closePath(); g.fill();
      }
      spot(sx, sy - 10, 80, 46, 0.35 * k, 0);            // maga a kocsi is kivehető
    } else if (e.type === 'boat') {                      // lámpa a csónak orrában
      const [bx, by] = vehPt(sx, sy, e.a || 0, VEH_BODY.csonak.hl * 0.8, 0, 14);
      spot(bx, by, 130, 70, 0.8 * k, 0.26 * k);
    } else spot(sx, sy - 14, 85, 52, 0.6 * k, 0.05 * k);   // a játékos kicsi saját fénye
  }
}
function drawNight(list) {
  if (player.inHouse) return;                            // a szobában nincs sötétítés
  const dark = nightState(cycleClock()).dark;
  if (!(dark > 0)) return;                               // nappal: nincs rajz, nincs réteg
  if (!list) list = buildDrawList();
  const lights = nightLights(list, dark), L = getNightLayer(), g = L.g;
  if (!L.cv) {
    ctx.save(); ctx.globalAlpha = NIGHT_ALPHA * dark; ctx.fillStyle = NIGHT_COLOR; ctx.fillRect(0, 0, W, H);
    paintLights(ctx, lights, DPR, false, 0.5, c => c);
    ctx.restore(); return;
  }
  const cw = Math.max(1, Math.ceil(W * NIGHT_SCALE)), ch = Math.max(1, Math.ceil(H * NIGHT_SCALE)), glow = c => unitGlow(L, c);
  if (L.cv.width !== cw) L.cv.width = cw;
  if (L.cv.height !== ch) L.cv.height = ch;
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
  g.clearRect(0, 0, cw, ch);
  g.globalAlpha = NIGHT_ALPHA * dark; g.fillStyle = NIGHT_COLOR; g.fillRect(0, 0, cw, ch);
  g.globalCompositeOperation = 'destination-out';
  paintLights(g, lights, NIGHT_SCALE, true, 1, glow);
  const houses = []; for (const e of list) if (e.type === 'house') houses.push(e.h);
  g.setTransform(NIGHT_SCALE, 0, 0, NIGHT_SCALE, 0, 0); g.fillStyle = '#000000';
  for (const e of lights) if (e.type === 'house') { g.globalAlpha = 0.9 * e.k; windowsPath(g, e.h, houses); g.fill(); }
  g.globalCompositeOperation = 'source-over';
  paintLights(g, lights, NIGHT_SCALE, false, 1, glow);
  ctx.drawImage(L.cv, 0, 0, cw / NIGHT_SCALE, ch / NIGHT_SCALE);
}

function drawCity() {
  windowGlow = Math.min(1, nightState(cycleClock()).dark * 1.5);
  drawGround(); drawLakes(); drawSea(); drawBeachGround(); drawRoads(); drawZebras(); drawBusLanes(); drawRails(); drawTracks();   // talaj → tavak → tenger → utak → keréknyom → rajzlista
  const list = buildDrawList(), clock = cycleClock(), windT = worldClock();
  for (const e of list) {
    if (e.type === 'house') {
      drawHouse(e.h);
      continue;
    }
    const [sx, sy] = worldToScreen(e.wx, e.wy);
    if (e.type === 'hegy') { if (crossesCoast(e.wx, e.wy, e.r)) drawCoastMountain(sx, sy, e); else drawMountain(sx, sy, e.r, e.h); }
    else if (e.type === 'szokokut') drawFountainAt(sx, sy, e.R);
    else if (e.type === 'szobor') drawStatue(sx, sy, e.kind);
    else if (e.type === 'tabla') drawSign(sx, sy, e.kind, e.text);
    else if (e.type === 'lampa') drawLight(sx, sy, e.state);
    else if (e.type === 'fa') {
      if (sx > -60 && sx < W + 60 && sy > -20 && sy < H + 90) drawTree(sx, sy, e.big, treeTint(e.seed, clock), treeSway(e.seed, clock, windT));   // a képernyőn kívüli kimarad
    }
    else if (e.type === 'strand') drawStrand(sx, sy, e);
    else if (e.type === 'transit') drawTransit(sx, sy, e);
    else if (e.type === 'megallo') drawStop(sx, sy, e);
    else if (e.type === 'sorompo') drawCrossingGate(sx, sy, e);
    else if (e.type === 'hoember') drawSnowman(sx, sy, e.s, e.melt, e.grow);
    else if (e.type === 'targy') drawItem(sx, sy, e.name);
    else if (e.type === 'allat') { if (e.alpha != null) ctx.globalAlpha = Math.max(0, Math.min(1, e.alpha)); drawAnimal(sx, sy, e.a, e.kind, e.color, { onTree: e.onTree, peeing: e.peeing, barking: e.barking, phase: e.phase, moving: e.moving, hop: e.hop, scared: e.scared }); ctx.globalAlpha = 1; }
    else if (e.type === 'car') {
      if (e.alpha != null) { ctx.save(); ctx.globalAlpha = e.alpha; drawCarSprite(sx, sy, e.a, e.color, e.name, e.model); ctx.restore(); }
      else drawCarSprite(sx, sy, e.a, e.color, e.name, e.model);
    }
    else if (e.type === 'horse') drawHorseSprite(sx, sy, e.a, e.color, e.name, { moving: e.moving });
    else if (e.type === 'boat' && e.ped) drawPedalBoat(sx, sy, e.a, e.color, e.name, { moving: e.moving, seed: e.wx * 0.013 + e.wy * 0.007 });
    else if (e.type === 'boat') drawBoatSprite(sx, sy, e.a, e.color, e.name, { moving: e.moving, seed: e.wx * 0.013 + e.wy * 0.007 });
    else if (e.rider && e.boat) drawPerson(sx, sy - 6 + boatBob(e.wx * 0.013 + e.wy * 0.007), e.a, e.color, e.name, e.hold, null, e.outfit);   // a csónakban ülő: a padon, ringva
    else if (e.rider) drawPerson(sx, sy - 14, e.a, e.color, e.name, e.hold, null, e.outfit);   // a járművön ülő: feljebb, hogy kilátszódjon
    else {
      drawPerson(sx, sy - (e.lift || 0), e.a, e.color, e.name, e.hold, null, e.outfit, e.self ? playerPose() : null);
      if (e.bed) { ctx.fillStyle = '#cfe'; ctx.font = '11px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('alszik', sx, sy + 16); }
    }
  }
  windowGlow = 0;
  drawLeaves();                                          // falevelek / hópelyhek: a sötétítés előtt, így éjjel a világgal együtt sötétednek, a fénykörökben látszanak
  drawNight(list);                                       // éjjel: sötétítés és fények a világ fölött (a HUD ezután jön)
}

function drawShadow(sx, sy, rx, ry) {
  ctx.save(); ctx.globalAlpha = 0.25; ctx.fillStyle = '#000';
  ctx.beginPath(); ctx.ellipse(sx, sy + 6, rx, ry, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
}
// a fa részei a törzs tövéhez képest: ágak [x0,y0,x1,y1] (px), lombgömbök és világos foltok [x,y,r] a korona féltengelyeiben, virágok [x,y]
const TREE_LIMBS = [[0, -18, 0, -56], [0, -26, -16, -44], [0, -30, 15, -48], [-9, -36, -19, -35], [8, -40, 19, -39], [0, -42, -8, -58], [0, -45, 8, -60]];
const TREE_PUFFS = [[0, -0.05, 0.56], [-0.5, 0.1, 0.48], [0.5, 0.1, 0.48], [-0.3, -0.46, 0.46], [0.3, -0.48, 0.44], [-0.22, 0.5, 0.45], [0.26, 0.5, 0.42]];
const TREE_LIGHTS = [[-0.24, -0.24, 0.42], [-0.44, 0.02, 0.26], [0.14, -0.52, 0.24]];
const TREE_BLOSSOMS = [[-0.6, 0], [-0.3, -0.6], [0.1, -0.3], [0.5, -0.45], [0.65, 0.1], [0.25, 0.3], [-0.2, 0.15], [-0.45, 0.45], [0.3, 0.65], [0, -0.75]];
function treeLimbs(sx, sy, k, sway, up) {               // az ágak útvonala; a szél a magassággal arányosan tolja, `up`: a hó az ágak fölött
  ctx.beginPath();
  for (const [x0, y0, x1, y1] of TREE_LIMBS) { ctx.moveTo(sx + x0 * k - sway * y0 / 40, sy + y0 * k - up); ctx.lineTo(sx + x1 * k - sway * y1 / 40, sy + y1 * k - up); }
}
// hóember: s = szintek száma (1..3), melt = olvadás 0..1 (kisebb, halványabb), grow = a legfelső szint növekedése 0..1
function drawSnowman(sx, sy, s, melt = 0, grow = 1) {
  const k = 1 - 0.7 * (melt || 0), gr = Math.max(0, Math.min(1, grow == null ? 1 : grow));
  const R = [13 * k, 10 * k, 7 * k];                    // alsó, középső, fej
  const lv = Math.max(1, Math.min(3, s | 0));
  ctx.save();
  ctx.globalAlpha = 1 - 0.5 * (melt || 0);
  drawShadow(sx, sy, 15 * k, 7 * k);
  let y = sy, top = 0;
  for (let i = 0; i < lv; i++) {
    const r = R[i] * (i === lv - 1 ? 0.35 + 0.65 * gr : 1);
    const cy = y - r;
    const g = ctx.createRadialGradient(sx - r * 0.35, cy - r * 0.35, r * 0.2, sx, cy, r);
    g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#cfdcea');
    ctx.fillStyle = g; ctx.strokeStyle = '#9fb3c8'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(sx, cy, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    y = cy - r * 0.75; top = cy;
    if (i === lv - 1) {
      if (lv === 3 && gr > 0.7) {                       // fej: szén-szem, sárgarépa-orr, kalap
        ctx.fillStyle = '#2b2b2b';
        ctx.beginPath(); ctx.arc(sx - r * 0.35, cy - r * 0.2, Math.max(0.8, r * 0.13), 0, Math.PI * 2); ctx.arc(sx + r * 0.35, cy - r * 0.2, Math.max(0.8, r * 0.13), 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#f08a24'; ctx.beginPath(); ctx.moveTo(sx, cy); ctx.lineTo(sx + r * 0.9, cy + r * 0.15); ctx.lineTo(sx, cy + r * 0.25); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#3a3a48'; ctx.fillRect(sx - r * 0.9, cy - r * 0.85, r * 1.8, r * 0.25); ctx.fillRect(sx - r * 0.55, cy - r * 1.6, r * 1.1, r * 0.8);
      } else if (lv >= 2) { ctx.fillStyle = '#2b2b2b'; ctx.beginPath(); ctx.arc(sx, cy, Math.max(0.8, r * 0.1), 0, Math.PI * 2); ctx.fill(); }
    }
  }
  ctx.restore();
}
// tint: treeTint (évszakos színek, sűrűség, virág, hó); sway: a korona kitérése px-ben (treeSway)
function drawTree(sx, sy, big, tint, sway) {
  const T = tint || treeTint(0, cycleClock()), rx = big ? 26 : 20, ry = big ? 30 : 24, cx = sx + (sway || 0), cy = sy - 34, bare = T.density < 0.98;
  drawShadow(sx, sy, big ? 20 : 15, big ? 9 : 7);
  ctx.fillStyle = BARK; ctx.fillRect(sx - 4, sy - 22, 8, 22);         // törzs
  if (bare) { ctx.strokeStyle = BARK; ctx.lineWidth = 3; treeLimbs(sx, sy, big ? 1 : 0.84, sway || 0, 0); ctx.stroke(); }   // a ritkuló lomb alól kilátszó ágak
  if (T.density > 0.02) {                               // lomb: gömbök, a sűrűséggel zsugorodnak (köztük rés nyílik)
    const f = Math.sqrt(T.density), blobs = (list, col) => {
      ctx.fillStyle = col; ctx.beginPath();
      for (const [x, y, r] of list) { const px = cx + x * rx, py = cy + y * ry; ctx.moveTo(px + r * f * rx, py); ctx.ellipse(px, py, r * f * rx, r * f * ry, 0, 0, Math.PI * 2); }
      ctx.fill();
    };
    blobs(TREE_PUFFS, T.main); blobs(TREE_LIGHTS, T.hi);
  }
  if (T.blossom > 0) {                                  // rózsaszín virágpöttyök
    ctx.fillStyle = `rgba(${BLOSSOM_RGB},${T.blossom.toFixed(3)})`; ctx.beginPath();
    for (const [x, y] of TREE_BLOSSOMS) { const px = cx + x * rx, py = cy + y * ry; ctx.moveTo(px + 2.6, py); ctx.arc(px, py, 2.6, 0, Math.PI * 2); }
    ctx.fill();
  }
  if (T.snow > 0) {                                     // hó az ágak tetején, hósapka és kis kupac a törzs tövében
    const col = `rgba(${SNOW_RGB},${T.snow.toFixed(3)})`, k = big ? 1 : 0.84, s = sway || 0;
    ctx.strokeStyle = col; ctx.lineWidth = 2; treeLimbs(sx, sy, k, s, 2.2); ctx.stroke();
    ctx.fillStyle = col; ctx.beginPath();
    for (const [, , x, y] of TREE_LIMBS) { const px = sx + x * k - s * y / 40, py = sy + y * k - 2.5; ctx.moveTo(px + 5, py); ctx.ellipse(px, py, 5, 3, 0, 0, Math.PI * 2); }
    ctx.moveTo(sx + 11, sy); ctx.ellipse(sx, sy, 11, 4, 0, 0, Math.PI * 2); ctx.fill();
  }
}
// ===== Falevelek (ősz), hópelyhek (tél) és az állatok rajza (kutya, macska) =====
// Csak a képernyőn élő részecskék (képernyő-px): nem mentettek, nem hálózatiak, a házban nincsenek. A windInfo szerint sodródnak,
// a kamera mozgását követik, és a kilépők helyett a szél felőli szélen jön új. Tavasszal és nyáron a lista üres: nincs lépés és rajz.
const LEAF_MAX = 80, FLAKE_MAX = 120, LEAF_PAD = 40;     // darabkorlátok; ennyivel a képen kívül tűnik el
const FLAKE_COLOR = '#ffffff', FLAKE_SHADE = 'rgba(110,140,175,0.45)';   // a pehely és halvány kontúrja (a fehér hótakarón is látszik)
const particles = [];                                    // { id, kind: 'level'|'pehely', x, y, k (méret 0..1: be- és kiúszás), sp, size, rot, spin, ph, col }
const leafCam = { x: NaN, y: NaN };                      // a kamera előző helye (izo-px)
let leafSeq = 0;                                         // sorszám: ebből jön minden részecske „véletlenje”
function resetLeaves() { particles.length = 0; leafCam.x = NaN; }
// új részecske: `anywhere` = bárhol a képen (első feltöltés), különben a (dx, dy) elmozdulással szembeni szélen
function spawnLeaf(kind, anywhere, dx, dy) {
  const id = ++leafSeq, q = i => rand01(id, i, 977);
  let x = q(0) * W, y = q(1) * H;
  if (!anywhere) {
    const side = Math.abs(dx) * H, flat = Math.abs(dy) * W;
    if (q(2) * (side + flat) < side) x = dx > 0 ? -LEAF_PAD / 2 : W + LEAF_PAD / 2; else y = dy < 0 ? H + LEAF_PAD / 2 : -LEAF_PAD / 2;
  }
  return { id, kind, x, y, k: 0, sp: 0.75 + 0.5 * q(3), size: q(4), rot: q(5) * 6.283, spin: (q(6) - 0.5) * 5, ph: q(7) * 6.283, col: Math.floor(q(8) * LEAF_AUTUMN.length) };
}
function updateLeaves(dt) {
  const S = seasonMix(cycleClock());                     // az évszak a ciklus-órán, a szél a világórán
  if (player.inHouse || !(S.leaves > 0 || S.flakes > 0)) { if (particles.length) resetLeaves(); return; }
  dt = dt > 0 ? Math.min(dt, 0.05) : 0;
  const c = iso(player.x, player.y, 0); let mx = c.x - leafCam.x, my = c.y - leafCam.y;   // a kamera elmozdulása
  if (!(Math.abs(mx) < W / 2 && Math.abs(my) < H / 2)) { mx = my = 0; particles.length = 0; }   // első lépés vagy ugrás: új feltöltés
  leafCam.x = c.x; leafCam.y = c.y;
  const w = windAt(worldClock()), cs = Math.cos(w.dir), sn = Math.sin(w.dir), big = Math.min(2, Math.max(1, H / 720));
  const flow = kind => kind === 'level' ? [cs * (50 + 190 * w.gust), 28 + sn * (30 + 90 * w.gust)] : [cs * (20 + 80 * w.gust), 60 * big];   // px/s
  for (const [kind, max] of [['level', Math.round(LEAF_MAX * S.leaves)], ['pehely', Math.round(FLAKE_MAX * S.flakes)]]) {
    const [vx, vy] = flow(kind); let n = 0, had = 0;
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i]; if (p.kind !== kind) continue;
      had++;
      p.ph += dt * 3; p.rot += p.spin * (0.4 + w.gust) * dt;
      p.x += vx * p.sp * dt + Math.cos(p.ph) * 14 * dt - mx; p.y += vy * p.sp * dt + Math.sin(p.ph * 1.7) * 16 * dt - my;
      const out = p.x < -LEAF_PAD || p.x > W + LEAF_PAD || p.y < -LEAF_PAD || p.y > H + LEAF_PAD;
      p.k = n < max ? Math.min(1, p.k + dt * 2) : p.k - dt;                                  // a fölösleg elzsugorodik
      if (out || p.k < 0) particles.splice(i, 1); else n++;
    }
    for (; n < max; n++) particles.push(spawnLeaf(kind, !had, vx * dt - mx, vy * dt - my));
  }
}
function drawLeaves() {
  if (!particles.length || player.inHouse) return;
  for (let c = 0; c < LEAF_AUTUMN.length; c++) {         // falevelek: színenként egy útvonal
    let any = false;
    for (const p of particles) {
      if (p.kind !== 'level' || p.col !== c) continue;
      if (!any) { any = true; ctx.fillStyle = LEAF_AUTUMN[c][0]; ctx.beginPath(); }
      const l = (5 + 3 * p.size) * p.k, b = l * (0.25 + 0.75 * Math.abs(Math.cos(p.ph))), ux = Math.cos(p.rot), uy = Math.sin(p.rot);   // forgás + billegés (a szélessége változik)
      ctx.moveTo(p.x - ux * l, p.y - uy * l); ctx.quadraticCurveTo(p.x - uy * b, p.y + ux * b, p.x + ux * l, p.y + uy * l); ctx.quadraticCurveTo(p.x + uy * b, p.y - ux * b, p.x - ux * l, p.y - uy * l);
    }
    if (any) ctx.fill();
  }
  if (!particles.some(p => p.kind === 'pehely')) return;
  for (const [col, extra] of [[FLAKE_SHADE, 1], [FLAKE_COLOR, 0]]) {
    ctx.fillStyle = col; ctx.beginPath();
    for (const p of particles) if (p.kind === 'pehely') { const r = (1.4 + 1.8 * p.size + extra) * p.k; ctx.moveTo(p.x + r, p.y); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); }
    ctx.fill();
  }
}
function drawAnimal(sx, sy, a, kind, color, flags) {
  flags = flags || {};
  if (kind === 'kutya') { drawDog(sx, sy, a, color, flags); return; }
  if (kind === 'nyul') { drawRabbit(sx, sy, a, color, flags); return; }
  if (kind === 'oz') { drawDeer(sx, sy, a, color, flags); return; }
  if (kind === 'roka') { drawFox(sx, sy, a, color, flags); return; }
  if (kind === 'tehen') { drawCow(sx, sy, a, color, flags); return; }
  drawCat(sx, sy, a, color, flags);
}
// --- az átkelő állatok (vadveszély) sziluettjei, a kutya/macska stílusában: talajon álló, menetirányba forgatott test ---
// közös négylábú váz: lábak (átlós párok ellenfázisban), felső lap + oldal; `lift` = a test emelése (ugrás)
function quadBody(P, LEN, WID, Z, col, ph, amp, legW, swingA, lift) {
  ctx.strokeStyle = shade(col, 0.3); ctx.lineWidth = legW;
  for (const [lx, ly, pp] of [[LEN * 0.3, -WID / 2, 0], [LEN * 0.3, WID / 2, Math.PI], [-LEN * 0.3, -WID / 2, Math.PI], [-LEN * 0.3, WID / 2, 0]]) {
    const swing = Math.sin(ph + pp) * swingA * amp;
    const foot = lift > 0 ? P(lx + (lx > 0 ? 1 : -1) * swingA * 1.4, ly, lift * 0.5) : P(lx + swing, ly, 0);   // ugrásban kinyújtott lábak
    const hip = P(lx, ly, Z * 0.6 + lift);
    ctx.beginPath(); ctx.moveTo(foot[0], foot[1]); ctx.lineTo(hip[0], hip[1]); ctx.stroke();
  }
  fillPoly([P(LEN / 2, -WID / 2, Z + lift), P(LEN / 2, WID / 2, Z + lift), P(-LEN / 2, WID / 2, Z + lift), P(-LEN / 2, -WID / 2, Z + lift)], col);
  fillPoly([P(LEN / 2, WID / 2, Z * 0.6 + lift), P(-LEN / 2, WID / 2, Z * 0.6 + lift), P(-LEN / 2, WID / 2, Z + lift), P(LEN / 2, WID / 2, Z + lift)], shade(col, 0.22));
}
// nyúl: kicsi szürkésbarna, hosszú fülek, fehér pamacs-farok; szökdécsel (a fázisból)
function drawRabbit(sx, sy, a, color, flags) {
  const LEN = 22, WID = 11, col = color || '#9a8468', ph = flags.phase || 0;
  const up = flags.moving === false ? 0 : Math.abs(Math.sin(ph)) * 7;   // szökdécselés
  drawShadow(sx, sy, 10, 5);
  const P = (lx, ly, lz) => vehPt(sx, sy - up, a, lx, ly, lz);
  ctx.fillStyle = col; ctx.beginPath(); const b = P(0, 0, 7); ctx.ellipse(b[0], b[1], 11, 7, 0, 0, Math.PI * 2); ctx.fill();   // gömbölyű test
  const head = P(LEN * 0.5, 0, 11); ctx.beginPath(); ctx.ellipse(head[0], head[1], 5, 4.5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = shade(col, 0.1); ctx.lineWidth = 3; ctx.lineCap = 'round';                // hosszú fülek
  for (const dy of [-2, 2]) { const e0 = P(LEN * 0.45, dy, 14), e1 = P(LEN * 0.3, dy * 1.5, 26); ctx.beginPath(); ctx.moveTo(e0[0], e0[1]); ctx.lineTo(e1[0], e1[1]); ctx.stroke(); }
  ctx.lineCap = 'butt';
  const tail = P(-LEN * 0.5, 0, 8); ctx.fillStyle = '#f4f1ea'; ctx.beginPath(); ctx.arc(tail[0], tail[1], 3.5, 0, Math.PI * 2); ctx.fill();
  const eye = P(LEN * 0.6, 0, 12); ctx.fillStyle = '#1b1410'; ctx.beginPath(); ctx.arc(eye[0], eye[1], 1.2, 0, Math.PI * 2); ctx.fill();
}
// őz: karcsú barna test, hosszú lábak (ugrásban kinyújtva), fehér far-folt, kis agancs; a `hop` emeli
function drawDeer(sx, sy, a, color, flags) {
  const LEN = 56, WID = 16, Z = 30, col = color || '#a0643a', ph = flags.phase || 0, amp = flags.moving === false ? 0 : 1;
  const lift = Math.max(0, Math.min(1, flags.hop || 0)) * 18;
  drawShadow(sx, sy, 22 - lift * 0.3, 9 - lift * 0.15);
  const P = (lx, ly, lz) => vehPt(sx, sy, a, lx, ly, lz);
  quadBody(P, LEN, WID, Z, col, ph, amp, 3, 7, lift);
  const rump = P(-LEN / 2, 0, Z + lift - 2); ctx.fillStyle = '#efe6d6'; ctx.beginPath(); ctx.ellipse(rump[0], rump[1], 5, 4, 0, 0, Math.PI * 2); ctx.fill();
  const neck0 = P(LEN * 0.4, 0, Z + lift), head = P(LEN * 0.6, 0, Z + 16 + lift);
  ctx.strokeStyle = col; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(neck0[0], neck0[1]); ctx.lineTo(head[0], head[1]); ctx.stroke();
  ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(head[0], head[1], 6, 4.5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#5a4028'; ctx.lineWidth = 2;                                              // kis agancs
  for (const dy of [-3, 3]) { const h0 = P(LEN * 0.58, dy, Z + 20 + lift), h1 = P(LEN * 0.55, dy * 2, Z + 30 + lift); ctx.beginPath(); ctx.moveTo(h0[0], h0[1]); ctx.lineTo(h1[0], h1[1]); ctx.stroke(); }
}
// róka: narancsvörös test, fehér mellény, fekete lábvég, dús fehér végű farok
function drawFox(sx, sy, a, color, flags) {
  const LEN = 40, WID = 13, Z = 14, col = color || '#d8642a', ph = flags.phase || 0, amp = flags.moving === false ? 0 : 1;
  drawShadow(sx, sy, 17, 7);
  const P = (lx, ly, lz) => vehPt(sx, sy, a, lx, ly, lz);
  quadBody(P, LEN, WID, Z, col, ph, amp, 3, 5, 0);
  const wag = Math.sin(ph * 0.7) * 3 * amp;                                                    // dús farok
  const t0 = P(-LEN / 2, 0, Z), t1 = P(-LEN * 0.85, wag, Z + 2), tip = P(-LEN * 1.02, wag, Z + 1);
  ctx.strokeStyle = col; ctx.lineWidth = 8; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(t0[0], t0[1]); ctx.lineTo(t1[0], t1[1]); ctx.stroke();
  ctx.strokeStyle = '#f4efe6'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(t1[0], t1[1]); ctx.lineTo(tip[0], tip[1]); ctx.stroke(); ctx.lineCap = 'butt';
  const head = P(LEN * 0.55, 0, Z + 4); ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(head[0], head[1], 6.5, 5, 0, 0, Math.PI * 2); ctx.fill();
  const snout = P(LEN * 0.75, 0, Z + 2); ctx.fillStyle = '#f4efe6'; ctx.beginPath(); ctx.ellipse(snout[0], snout[1], 3.5, 2.5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#2b1a10';                                                                    // hegyes, sötét végű fülek
  for (const dy of [-3.5, 3.5]) { const b = P(LEN * 0.52, dy, Z + 8), t = P(LEN * 0.52, dy, Z + 15), s2 = P(LEN * 0.6, dy, Z + 8); ctx.beginPath(); ctx.moveTo(b[0], b[1]); ctx.lineTo(t[0], t[1]); ctx.lineTo(s2[0], s2[1]); ctx.closePath(); ctx.fill(); }
}
// tehén: nagy fekete-fehér foltos test, rózsaszín orr, kis szarvak, lassan lépked
function drawCow(sx, sy, a, color, flags) {
  const LEN = 80, WID = 32, Z = 34, col = color || '#f2f0ea', ph = flags.phase || 0, amp = flags.moving === false ? 0 : 1;
  drawShadow(sx, sy, 34, 15);
  const P = (lx, ly, lz) => vehPt(sx, sy, a, lx, ly, lz);
  quadBody(P, LEN, WID, Z, col, ph, amp, 6, 5, 0);
  ctx.fillStyle = '#1e1e1e';                                                                    // fekete foltok a háton
  for (const [lx, ly, r] of [[LEN * 0.15, -WID * 0.15, 9], [-LEN * 0.2, WID * 0.2, 8], [-LEN * 0.05, -WID * 0.3, 5]]) { const p = P(lx, ly, Z); ctx.beginPath(); ctx.ellipse(p[0], p[1], r, r * 0.6, 0, 0, Math.PI * 2); ctx.fill(); }
  const head = P(LEN * 0.6, 0, Z + 4); ctx.fillStyle = '#1e1e1e'; ctx.beginPath(); ctx.ellipse(head[0], head[1], 11, 8, 0, 0, Math.PI * 2); ctx.fill();
  const muzzle = P(LEN * 0.72, 0, Z); ctx.fillStyle = '#e7a6a6'; ctx.beginPath(); ctx.ellipse(muzzle[0], muzzle[1], 7, 5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#e8dcc0'; ctx.lineWidth = 2.5;                                            // kis szarvak
  for (const dy of [-6, 6]) { const h0 = P(LEN * 0.57, dy, Z + 11), h1 = P(LEN * 0.57, dy * 1.7, Z + 17); ctx.beginPath(); ctx.moveTo(h0[0], h0[1]); ctx.lineTo(h1[0], h1[1]); ctx.stroke(); }
  const t0 = P(-LEN / 2, 0, Z), t1 = P(-LEN * 0.56, Math.sin(ph) * 3 * amp, Z * 0.35);            // lógó farok
  ctx.strokeStyle = '#1e1e1e'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(t0[0], t0[1]); ctx.lineTo(t1[0], t1[1]); ctx.stroke();
}
// macska: a talajon álló, menetirányba forgatott, karcsú test; hegyes fülek, hosszú felcsapott farok; láb-animáció
function drawCat(sx, sy, a, color, flags) {
  flags = flags || {};
  const LEN = 40, WID = 15, Z = 15, col = color || '#c98a3a';    // meleg cirmos alap
  const up = flags.onTree ? 38 : 0;                               // a fán ülő macska a lombnál (feljebb)
  if (!flags.onTree) drawShadow(sx, sy, 16, 8);
  const P = (lx, ly, lz) => vehPt(sx, sy - up, a, lx, ly, lz);
  const ph = flags.phase || 0, amp = flags.moving === false ? 0 : 1;
  // 4 karcsú láb (átlós párok ellenfázisban)
  ctx.strokeStyle = shade(col, 0.3); ctx.lineWidth = 3;
  for (const [lx, ly, pp] of [[LEN * 0.28, -WID / 2, 0], [LEN * 0.28, WID / 2, Math.PI], [-LEN * 0.3, -WID / 2, Math.PI], [-LEN * 0.3, WID / 2, 0]]) {
    const swing = Math.sin(ph + pp) * 4 * amp;
    const foot = P(lx + swing, ly, 0), hip = P(lx, ly, Z * 0.6);
    ctx.beginPath(); ctx.moveTo(foot[0], foot[1]); ctx.lineTo(hip[0], hip[1]); ctx.stroke();
  }
  // karcsú, enyhén ovális test
  fillPoly([P(LEN * 0.42, -WID / 2, Z), P(LEN * 0.42, WID / 2, Z), P(-LEN * 0.42, WID / 2, Z), P(-LEN * 0.42, -WID / 2, Z)], col);
  fillPoly([P(LEN * 0.42, WID / 2, Z * 0.55), P(-LEN * 0.42, WID / 2, Z * 0.55), P(-LEN * 0.42, WID / 2, Z), P(LEN * 0.42, WID / 2, Z)], shade(col, 0.2));   // oldal
  // kis kerek fej az orrnál
  const head = P(LEN * 0.5, 0, Z + 5);
  ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(head[0], head[1], 7, 6, 0, 0, Math.PI * 2); ctx.fill();
  // hegyes fülek (háromszögek)
  ctx.fillStyle = shade(col, 0.1);
  for (const dy of [-4, 4]) { const b = P(LEN * 0.46, dy, Z + 9), t = P(LEN * 0.46, dy, Z + 16), s2 = P(LEN * 0.54, dy, Z + 9); ctx.beginPath(); ctx.moveTo(b[0], b[1]); ctx.lineTo(t[0], t[1]); ctx.lineTo(s2[0], s2[1]); ctx.closePath(); ctx.fill(); }
  // pofa: két szem + orr
  const eL = P(LEN * 0.54, -2.5, Z + 6), eR = P(LEN * 0.54, 2.5, Z + 6), nose = P(LEN * 0.6, 0, Z + 4);
  ctx.fillStyle = '#2b2b2b'; ctx.beginPath(); ctx.arc(eL[0], eL[1], 1.4, 0, Math.PI * 2); ctx.arc(eR[0], eR[1], 1.4, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#d98a97'; ctx.beginPath(); ctx.arc(nose[0], nose[1], 1.4, 0, Math.PI * 2); ctx.fill();
  // cirmos csíkok a háton
  ctx.strokeStyle = shade(col, 0.28); ctx.lineWidth = 1.5;
  for (let k = -1; k <= 1; k++) { const p0 = P(LEN * 0.1 * k, -WID / 2, Z), p1 = P(LEN * 0.1 * k, WID / 2, Z); ctx.beginPath(); ctx.moveTo(p0[0], p0[1]); ctx.lineTo(p1[0], p1[1]); ctx.stroke(); }
  // hosszú, felfelé csapott, lengő farok
  const wag = Math.sin(ph * 0.8) * 4 * amp;
  const t0 = P(-LEN * 0.42, 0, Z), t1 = P(-LEN * 0.6, wag, Z + 10), t2 = P(-LEN * 0.62, wag + 3, Z + 20);
  ctx.strokeStyle = col; ctx.lineWidth = 4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(t0[0], t0[1]); ctx.quadraticCurveTo(t1[0], t1[1], t2[0], t2[1]); ctx.stroke(); ctx.lineCap = 'butt';
}
// kutya: a talajon álló, menetirányba forgatott, 4 lábbal (járás-animáció), test, fej, fülek, farok
function drawDog(sx, sy, a, color, flags) {
  flags = flags || {};
  const LEN = 54, WID = 22, Z = 20, col = color || '#8a6b4a';
  drawShadow(sx, sy, 24, 11);
  const P = (lx, ly, lz) => vehPt(sx, sy, a, lx, ly, lz);
  const ph = flags.phase || 0, amp = flags.moving === false ? 0 : 1;   // állóban nem lép
  const pee = !!flags.peeing;
  // 4 láb: átlós párok ellenfázisban (ügetés); pisiléskor az egyik hátsó láb kiemelve
  const legs = [[LEN * 0.3, -WID / 2, 0], [LEN * 0.3, WID / 2, Math.PI], [-LEN * 0.3, -WID / 2, Math.PI], [-LEN * 0.3, WID / 2, 0]];
  ctx.strokeStyle = shade(col, 0.3); ctx.lineWidth = 4;
  legs.forEach(([lx, ly, pp], i) => {
    if (pee && i === 2) {                                 // hátsó-bal láb felemelve (pisiló póz)
      const hip = P(lx, ly, Z * 0.6), knee = P(lx, ly - 10, Z * 0.9);
      ctx.beginPath(); ctx.moveTo(hip[0], hip[1]); ctx.lineTo(knee[0], knee[1]); ctx.stroke();
      return;
    }
    const swing = Math.sin(ph + pp) * 6 * amp;                              // a láb előre-hátra leng
    const foot = P(lx + swing, ly, 0), hip = P(lx, ly, Z * 0.6);
    ctx.beginPath(); ctx.moveTo(foot[0], foot[1]); ctx.lineTo(hip[0], hip[1]); ctx.stroke();
  });
  // test (felső lap, enyhén megemelve)
  fillPoly([P(LEN / 2, -WID / 2, Z), P(LEN / 2, WID / 2, Z), P(-LEN / 2, WID / 2, Z), P(-LEN / 2, -WID / 2, Z)], col);
  fillPoly([P(LEN / 2, WID / 2, Z * 0.6), P(-LEN / 2, WID / 2, Z * 0.6), P(-LEN / 2, WID / 2, Z), P(LEN / 2, WID / 2, Z)], shade(col, 0.22));   // oldal
  // nyak + fej (az orrnál, kissé lejjebb hajtva)
  const head = P(LEN * 0.6, 0, Z + 6);
  ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(head[0], head[1], 8, 6, 0, 0, Math.PI * 2); ctx.fill();   // fej
  const snout = P(LEN * 0.78, 0, Z + 3); ctx.beginPath(); ctx.ellipse(snout[0], snout[1], 4, 3, 0, 0, Math.PI * 2); ctx.fill();   // orr
  // fülek
  ctx.fillStyle = shade(col, 0.25);
  const e1 = P(LEN * 0.5, -6, Z + 12), e2 = P(LEN * 0.5, 6, Z + 12);
  ctx.beginPath(); ctx.arc(e1[0], e1[1], 3, 0, Math.PI * 2); ctx.arc(e2[0], e2[1], 3, 0, Math.PI * 2); ctx.fill();
  // farok (hátul, felfelé csapva; mozgás közben csóvál)
  const wag = Math.sin(ph * 1.5) * 4 * amp;
  const t0 = P(-LEN / 2, 0, Z), t1 = P(-LEN * 0.72, wag, Z + 10);
  ctx.strokeStyle = col; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(t0[0], t0[1]); ctx.lineTo(t1[0], t1[1]); ctx.stroke();
  if (pee) {                                             // kis pisi-csík és tócsa a hátsó-bal láb felől
    const from = P(-LEN * 0.3, -WID / 2 - 6, Z * 0.5), to = P(-LEN * 0.3, -WID / 2 - 14, 0);
    ctx.strokeStyle = '#e9d36b'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(from[0], from[1]); ctx.lineTo(to[0], to[1]); ctx.stroke();
    ctx.fillStyle = 'rgba(214,194,90,0.6)'; ctx.beginPath(); ctx.ellipse(to[0], to[1], 5, 2.5, 0, 0, Math.PI * 2); ctx.fill();
  }
  if (flags.barking) {                                   // „Vau!" buborék
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(sx + 18, sy - 24, 16, 10, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#1b1410'; ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('Vau!', sx + 18, sy - 24); ctx.textBaseline = 'alphabetic';
  }
}
function nameTag(sx, sy, name) {
  if (!name) return;
  ctx.fillStyle = '#fff'; ctx.font = '12px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(name, sx, sy - 34);
}
// ember: árnyék, fej, törzs (ruha = color); az irány enyhén jelezve
// ===== Térkép: kis térkép a HUD-ban és teljes térkép (M / koppintás a kis térképre) =====
// A térkép ugyanabban a 2:1-es izometrikus nézetben áll, mint a játék (a sziget rombusz): ami a képernyőn fölfelé van, az a térképen
// is, és a fekvő telefont jól kitölti. Nézet: V = { k, ox, oy }: térkép-px egy izo-egységre + a világ (0,0) pontjának helye.
// A domborzat és az utak egyszer rajzolt offscreen alapról jönnek; az ikonok, a nevek és a pontok minden méretben élesen, fölé.
const MAP_K = 0.2, MAP_PAD = 500;                        // az alap felbontása (px/izo-egység); a tenger ráhagyása (izo-egység)
const MAP_U0 = (ISLE.x0 - ISLE.y1) * 0.5 - MAP_PAD, MAP_V0 = (ISLE.x0 + ISLE.y0) * 0.25 - MAP_PAD;       // az alap bal felső sarka
const MAP_UW = (ISLE.x1 - ISLE.x0 + ISLE.y1 - ISLE.y0) * 0.5 + 2 * MAP_PAD, MAP_VH = (ISLE.x1 - ISLE.x0 + ISLE.y1 - ISLE.y0) * 0.25 + 2 * MAP_PAD;
const MINI_SPAN = 1900, MINI_TOP = 82;                   // a kis térkép ennyi izo-egységnyi környéket mutat; a felső szöveges HUD (≤ 76 px) alatt kezdődik
const MAP_VEH_MAX = 20;                                  // legfeljebb ennyi saját jármű (a legutóbb mozgatottak)
let mapOpen = false, mapBase = null, mapBuilds = 0;      // mapBase: { cv } vagy { cv: null } (nincs offscreen vászon)
function worldToMap(V, x, y) { return [V.ox + (x - y) * ISO_X * V.k, V.oy + (x + y) * ISO_Y * V.k]; }
function mapToWorld(V, mx, my) { const u = (mx - V.ox) / (V.k * ISO_X), v = (my - V.oy) / (V.k * ISO_Y); return { x: (u + v) / 2, y: (v - u) / 2 }; }
// az egész sziget a képernyő közepén
function fullMapView() {
  const k = Math.min((W - 16) / (MAP_UW - 2 * MAP_PAD), (H - 16) / (MAP_VH - 2 * MAP_PAD));
  return { k, ox: W / 2 - (MAP_U0 + MAP_UW / 2) * k, oy: H / 2 - (MAP_V0 + MAP_VH / 2) * k };
}
// a kis térkép doboza: a képernyő ~18%-a, bal felül, a szöveges sáv alatt és az idő-gomb fölött; egyben a térkép gombja
// házban nincs kis térkép: egy kis 🗺️ gomb (jobb felül, a Belépés-gomb alatt) nyitja a teljes térképet (csak megnézni)
function houseMapBox() { return { x: W - 54, y: ACCT_BTN_BOTTOM + 6, w: 48, h: 46 }; }
function drawHouseMapButton() {
  if (!player.inHouse) return;
  const b = houseMapBox();
  ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillRect(b.x, b.y, b.w, b.h);
  ctx.font = '26px sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#fff'; ctx.fillText('🗺️', b.x + b.w / 2, b.y + 32); ctx.textAlign = 'left';
}
function miniMapBox() { const s = Math.round(Math.min(180, Math.max(84, 0.18 * W), Math.max(40, H - 90 - MINI_TOP))); return { x: 6, y: MINI_TOP, w: s, h: s }; }
function miniMapView() {                                 // a játékos mindig középen
  const b = miniMapBox(), k = b.w / MINI_SPAN, c = iso(player.x, player.y, 0);
  return { k, ox: b.x + b.w / 2 - c.x * k, oy: b.y + b.h / 2 - c.y * k };
}
function mapCloseBox() { return { x: 8, y: 8, w: 48, h: 48 }; }
const inBox = (b, x, y) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;

// a térkép alapja (tenger, part, erdő, mező, tó, út, hegy): egyszer épül, utána csak másoljuk
function buildMapBase() {
  if (mapBase) return mapBase;
  mapBase = { cv: null }; mapBuilds++;
  try {
    const cv = document.createElement('canvas'), g = cv.getContext('2d');
    cv.width = Math.round(MAP_UW * MAP_K); cv.height = Math.round(MAP_VH * MAP_K);
    const V = { k: MAP_K, ox: -MAP_U0 * MAP_K, oy: -MAP_V0 * MAP_K }, pt = (x, y) => worldToMap(V, x, y);
    const line = pts => pts.forEach((p, i) => { const [a, b] = pt(p.x, p.y); i ? g.lineTo(a, b) : g.moveTo(a, b); });
    const rect = (x0, y0, x1, y1) => { line([{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }]); g.closePath(); };
    const isle = (d, col) => { g.fillStyle = col; g.beginPath(); rect(ISLE.x0 - d, ISLE.y0 - d, ISLE.x1 + d, ISLE.y1 + d); g.fill(); };
    const discs = (list, d, col) => { g.fillStyle = col; g.beginPath(); for (const c of list) { const [a, b] = pt(c.x, c.y), q = (c.r + d) * MAP_K; g.moveTo(a + q * ISO_RX, b); g.ellipse(a, b, q * ISO_RX, q * ISO_RY, 0, 0, Math.PI * 2); } g.fill(); };
    g.fillStyle = SEA_COLOR; g.fillRect(0, 0, cv.width, cv.height);
    isle(200, SHALLOW_COLOR); isle(0, SAND_COLOR); isle(-70, GROUND_COLOR);
    const mx = (ISLE.x0 + ISLE.x1) / 2, my = (ISLE.y0 + ISLE.y1) / 2, r = Math.hypot(ISLE.x1 - ISLE.x0, ISLE.y1 - ISLE.y0) / 2;
    const L = World.terrainIn(mx, my, r), roads = World.roadsNear(mx, my, r);
    g.save(); g.beginPath(); rect(ISLE.x0 + 70, ISLE.y0 + 70, ISLE.x1 - 70, ISLE.y1 - 70); g.clip();   // a parton átlógó erdő, mező levágódik
    discs(L.woods, 0, WOOD_COLOR);
    for (const f of L.fields) { g.fillStyle = FIELD_COLORS[hash32(Math.round(f.x), Math.round(f.y)) % FIELD_COLORS.length]; g.beginPath(); rect(f.x - f.w / 2, f.y - f.h / 2, f.x + f.w / 2, f.y + f.h / 2); g.fill(); }
    discs(L.lakes, 40, SHORE_COLOR); discs(L.lakes, 0, WATER_COLOR);
    g.lineJoin = g.lineCap = 'round';
    for (const [kind, w, col] of [['ut', 20, ROAD_EDGE], ['ut', 14, '#f3e3b0'], ['utca', 7, '#f3e3b0']]) {   // világos, vastag utak: kicsiben is látszanak
      g.strokeStyle = col; g.lineWidth = w; g.beginPath(); for (const q of roads) if (q.kind === kind) line(q.pts); g.stroke();
    }
    const rounds = World.roundsIn(mx, my, r); discs(rounds, 40, ROAD_EDGE); discs(rounds, 15, '#f3e3b0'); discs(rounds.map((q) => ({ x: q.x, y: q.y, r: q.isle })), 0, '#6fae58');   // körforgalmak
    for (const l of transitLines()) for (const [w, col, dash] of l.kind === 'bus' ? [[6, '#ffffff', []], [4, l.color, []]] : [[7, '#4a4d55', []], [3, '#ffffff', [10, 10]]]) {   // a busz és a vonat vonala
      g.strokeStyle = col; g.lineWidth = w; if (g.setLineDash) g.setLineDash(dash); g.beginPath(); line(l.path); g.stroke(); if (g.setLineDash) g.setLineDash([]);
    }
    g.restore();
    for (const c of L.peaks.slice().sort((a, b) => a.x + a.y - b.x - b.y)) {   // hegy: kúp hósapkával
      const [a, b] = pt(c.x, c.y), q = c.r * MAP_K * ISO_RX * 1.1, h = (c.h || c.r) * MAP_K * 1.6;
      const tri = (w, y, top, col) => { g.fillStyle = col; g.beginPath(); g.moveTo(a - w, y); g.lineTo(a, top); g.lineTo(a + w, y); g.closePath(); g.fill(); };
      tri(q, b + q * 0.3, b - h, ROCK_DARK); tri(q * 0.36, b - h * 0.6, b - h, SNOW_COLOR);
    }
    mapBase.cv = cv;
  } catch (e) { mapBase.cv = null; }                     // nincs offscreen vászon: a drawMapBase egyszerű rombuszt rajzol
  return mapBase;
}
function drawMapBase(V) {
  const B = buildMapBase();
  if (B.cv) { ctx.drawImage(B.cv, V.ox + MAP_U0 * V.k, V.oy + MAP_V0 * V.k, MAP_UW * V.k, MAP_VH * V.k); return; }
  fillPoly([[ISLE.x0, ISLE.y0], [ISLE.x1, ISLE.y0], [ISLE.x1, ISLE.y1], [ISLE.x0, ISLE.y1]].map(([x, y]) => worldToMap(V, x, y)), GROUND_COLOR);
}
// a települések a teljes térképen: ikon, név és koppintható doboz – a rajz és a mapTap közös forrása
const mapFont = () => `bold ${Math.round(Math.max(11, Math.min(20, H * 0.034)))}px sans-serif`;
function mapTowns(V) {
  const s0 = Math.max(30, Math.min(56, H * 0.08));
  ctx.font = mapFont(); const fh = parseInt(ctx.font.replace(/^\D+/, ''), 10) || 12;
  return World.townsOnIsland().map(t => {
    const [x, y] = worldToMap(V, t.x, t.y), s = t.kind === 'varos' ? s0 : s0 * 0.84, name = t.name.toLocaleUpperCase('hu'), lw = ctx.measureText(name).width + 6;
    const icon = { x: x - s / 2, y: y - s / 2, w: s, h: s }, label = { x: x - lw / 2, y: y + s / 2 + 1, w: lw, h: fh + 2 };
    const hw = Math.max(22, lw / 2), up = Math.max(22, s / 2);
    return { t, x, y, s, name, icon, label, hit: { x: x - hw, y: y - up, w: 2 * hw, h: up + s / 2 + 1 + label.h } };
  });
}
// település-ikon s × s px-ben: város = három magas ház egymás mellett, falu = egy piros tetős házikó fával
function drawTownIcon(x, y, s, kind) {
  const u = s / 20, box = (bx, by, w, h, col) => { ctx.fillStyle = col; ctx.fillRect(x + bx * u, y + by * u, w * u, h * u); };
  const roof = (bx, by, w, h, col) => { ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(x + bx * u, y + by * u); ctx.lineTo(x + (bx + w / 2) * u, y + (by - h) * u); ctx.lineTo(x + (bx + w) * u, y + by * u); ctx.closePath(); ctx.fill(); };
  ctx.fillStyle = 'rgba(255,255,255,.92)'; ctx.beginPath(); ctx.arc(x, y, s / 2, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = kind === 'varos' ? '#3d5a98' : '#4e7f3b'; ctx.lineWidth = Math.max(1.5, s / 18); ctx.stroke();
  if (kind === 'varos') {
    box(-6.5, -1, 4.5, 7, '#e58fa8'); box(2, -2.5, 4.5, 8.5, '#f0b95a'); box(-2.6, -5, 5.2, 11, '#6f94d6'); roof(-3, -5, 6, 3.2, '#3d5a98');
    for (const wy of [-3, 0]) { box(-1.6, wy, 1.2, 1.6, '#fff'); box(0.5, wy, 1.2, 1.6, '#fff'); }
    box(-0.9, 3.2, 1.8, 2.8, '#33456f');
  } else {
    ctx.fillStyle = '#5b9a45'; ctx.beginPath(); ctx.arc(x + 5 * u, y - 0.5 * u, 2.6 * u, 0, Math.PI * 2); ctx.fill(); box(4.5, 1.5, 1, 4, '#7a5a3a');
    box(-5.5, -0.5, 8, 6, '#fbe6c0'); roof(-6.5, -0.3, 10, 5, '#d2543f'); box(-2.5, 2, 2, 3.5, '#7a5a3a');
  }
}
function drawMapGoal(V, s) {                             // a kijelölt cél: zászló
  if (!nav.goal || nav.indoor) return;
  const [x, y] = worldToMap(V, nav.goal.x, nav.goal.y);
  ctx.strokeStyle = '#fff'; ctx.lineWidth = s / 5; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - 1.6 * s); ctx.stroke();
  ctx.fillStyle = '#ffd23e'; ctx.beginPath(); ctx.moveTo(x, y - 1.6 * s); ctx.lineTo(x + s, y - 1.2 * s); ctx.lineTo(x, y - 0.8 * s); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#7a4d00'; ctx.lineWidth = 1; ctx.stroke();
}
function drawMapPlayer(V, s) {                           // a játékos: piros pont fehér szegéllyel, a haladási irányba mutató csúccsal
  const at = player.inHouse ? player.inHouse.back : player, [x, y] = worldToMap(V, at.x, at.y);
  const a = player.a || 0, d = Math.atan2((Math.cos(a) + Math.sin(a)) * ISO_Y, (Math.cos(a) - Math.sin(a)) * ISO_X);
  ctx.beginPath(); ctx.arc(x, y, s, d + 0.7, d - 0.7 + Math.PI * 2); ctx.lineTo(x + Math.cos(d) * s * 2.1, y + Math.sin(d) * s * 2.1); ctx.closePath();   // csepp alak
  ctx.strokeStyle = '#fff'; ctx.lineWidth = s * 0.8; ctx.lineJoin = 'round'; ctx.stroke(); ctx.fillStyle = '#e0262f'; ctx.fill();
}
function drawMiniMap() {
  if (player.inHouse) return;
  const b = miniMapBox(), V = miniMapView();
  ctx.save(); ctx.beginPath(); ctx.rect(b.x, b.y, b.w, b.h); ctx.clip();
  ctx.fillStyle = SEA_COLOR; ctx.fillRect(b.x, b.y, b.w, b.h);
  drawMapBase(V);
  for (const t of World.townsOnIsland()) { const [x, y] = worldToMap(V, t.x, t.y); drawTownIcon(x, y, t.kind === 'varos' ? 24 : 20, t.kind); }
  drawMapGoal(V, 9); futMapPin(V, 12); drawMapPlayer(V, 5);
  ctx.restore();
  ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 3; ctx.strokeRect(b.x + 1.5, b.y + 1.5, b.w - 3, b.h - 3);
  if (touchMode) return;                                 // asztalon a billentyű jele a sarokban
  ctx.fillStyle = 'rgba(30,40,60,.75)'; ctx.fillRect(b.x + b.w - 24, b.y + b.h - 24, 21, 21);
  ctx.fillStyle = '#fff'; ctx.font = 'bold 14px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('M', b.x + b.w - 13.5, b.y + b.h - 8.5); ctx.textAlign = 'left';
}
function drawFullMap() {
  const V = fullMapView(), towns = mapTowns(V), s = Math.max(6, Math.min(11, H * 0.017));
  ctx.fillStyle = SEA_COLOR; ctx.fillRect(0, 0, W, H);
  drawMapBase(V);
  ctx.textAlign = 'center'; ctx.font = `${Math.round(s * 2.4)}px sans-serif`; ctx.fillStyle = '#fff';
  for (const v of [...movedVehicles.values()].slice(-MAP_VEH_MAX)) {   // a saját (már vezetett) járművek
    const [x, y] = worldToMap(V, v.x, v.y); ctx.fillText(v.kind === 'lo' ? '🐴' : v.kind === 'csonak' ? '⛵' : '🚗', x, y + s * 0.8);
  }
  for (const e of towns) drawTownIcon(e.x, e.y, e.s, e.t.kind);
  { const bc = beach(); if (bc) {                         // a strand jele a térképen: napernyő + STRAND felirat (nem koppintható cél)
    const [bx, by] = worldToMap(V, bc.x0 + 160, bc.sc); ctx.font = `${Math.round(s * 2.6)}px sans-serif`; ctx.textAlign = 'center'; ctx.fillStyle = '#fff'; ctx.fillText('🏖️', bx, by);
    ctx.font = mapFont(); ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(20,32,48,.9)'; ctx.lineWidth = 4; ctx.strokeText('STRAND', bx, by + s * 2.4); ctx.fillText('STRAND', bx, by + s * 2.4); } }
  ctx.font = mapFont(); ctx.lineJoin = 'round';
  for (const e of towns) {                               // fehér név sötét kontúrral: úton, erdőn is olvasható
    const y = e.label.y + e.label.h - 3;
    ctx.strokeStyle = 'rgba(20,32,48,.9)'; ctx.lineWidth = 4; ctx.strokeText(e.name, e.x, y); ctx.fillStyle = '#fff'; ctx.fillText(e.name, e.x, y);
  }
  drawMapGoal(V, s * 2); futMapPin(V, s * 1.4); drawMapPlayer(V, s);
  const b = mapCloseBox(), m = 15;                       // bezárás: nagy ✕ bal felül
  ctx.fillStyle = '#c7563f'; ctx.fillRect(b.x, b.y, b.w, b.h);
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.strokeRect(b.x + 1, b.y + 1, b.w - 2, b.h - 2);
  ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(b.x + m, b.y + m); ctx.lineTo(b.x + b.w - m, b.y + b.h - m); ctx.moveTo(b.x + b.w - m, b.y + m); ctx.lineTo(b.x + m, b.y + b.h - m); ctx.stroke();
  ctx.textAlign = 'left';
}
// nyitott térkép alatt a játék (mozgás, vezetés, szoba, forgalom) szünetel, az E-gomb eltűnik, asztalon az egér használható
function setMapOpen(on) {
  mapOpen = on;
  for (const k of Object.keys(keys)) keys[k] = false;    // a nyitáskor lenyomva tartott nyíl ne ragadjon be
  const btn = typeof document !== 'undefined' && document.getElementById ? document.getElementById('eBtn') : null;
  if (btn && btn.style) btn.style.display = on ? 'none' : '';
  if (canvas.style) canvas.style.cursor = on ? 'pointer' : '';
}
function openMap() { setMapOpen(true); }
function closeMap() { setMapOpen(false); }
// koppintás a nyitott térképen: ✕ zár; település → oda visz (a térkép bezár); tenger / üres föld → semmi. Házban csak nézni lehet.
function mapTap(sx, sy) {
  if (inBox(mapCloseBox(), sx, sy)) { closeMap(); return; }
  let best = null, bd = Infinity;
  for (const e of mapTowns(fullMapView())) { const d = Math.hypot(sx - e.x, sy - e.y); if (inBox(e.hit, sx, sy) && d < bd) { bd = d; best = e; } }
  if (!best || player.inHouse || player.ride) return;   // házban és utazás közben a térkép csak nézni való
  navToTown(best.t); closeMap();
  showMsg(player.riding && player.riding.kind === 'csonak' ? 'A CSÓNAK CSAK A TÓIG MEGY' : `IRÁNY: ${best.name}`);   // csónakkal nem lehet a településre jutni
}
// A cél a település közepe: ott futnak össze az országutak, így mindig szabad. Az útkereső csak PATH_MAX-ig lát, ezért messzebbről
// az országúton visz az út: a legközelebbi útponthoz, onnan a települések közti legrövidebb úton (Dijkstra az utak végpontjain).
const ROAD_DIRECT = 900;                                 // ennél közelebb az útkereső közvetlenül is odatalál
const ROAD_LANES = [1, -1, 0], RETRY_MAX = 12;           // sáv: jobb szél / bal szél / közép; ennyi hiábavaló újratervezés után adjuk fel
function navToTown(t) { navTownPath(t, ROAD_LANES[0]); if (nav.goal) nav.town = { t, tries: 0, lane: 0, x: player.x, y: player.y }; }
// a hosszú úton elakadva (pl. álló kocsisor) nem adjuk fel rögtön: másik sávban újratervezünk. Igaz, ha van új útvonal.
function navRetry() {
  const n = nav.town; if (!n) return false;
  if (Math.hypot(player.x - n.x, player.y - n.y) > 150) { n.x = player.x; n.y = player.y; n.tries = 0; }   // haladtunk: tiszta lap
  if (++n.tries > RETRY_MAX) return false;
  n.lane = (n.lane + 1) % ROAD_LANES.length; navTownPath(n.t, ROAD_LANES[n.lane]); nav.town = n; n.back = player.riding ? 0.9 : 0; n.wait = player.riding && n.tries % 2 ? 7 : 0;
  return !!nav.goal && nav.pts.length > 0;
}
function navTownPath(t, lane) {
  const node = clampToIsland(t.x, t.y), v = player.riding, goal = v && v.kind === 'csonak' ? node : roundGoal(node);
  if (v && v.kind === 'csonak') { const w = clampToWater(goal.x, goal.y, v); if (w) navSet(w, [w]); else navClear(); return; }   // a csónak a tavon marad
  const clear = v ? CLEAR_VEH : CLEAR_FOOT, near = Math.hypot(goal.x - player.x, goal.y - player.y) <= ROAD_DIRECT;
  navSet(goal, (near && findPath(player.x, player.y, goal.x, goal.y, clear)) || roadRoute(player.x, player.y, goal, clear, lane, node) || findPath(player.x, player.y, goal.x, goal.y, clear) || [goal]);
}
function roadRoute(x, y, goal, clear, lane = 1, node = goal) {   // node: a cél melletti útcsomópont (a település közepe)
  const roads = World.roadsNear((ISLE.x0 + ISLE.x1) / 2, (ISLE.y0 + ISLE.y1) / 2, ISLE.x1 - ISLE.x0).filter(q => q.kind === 'ut');
  const id = p => Math.round(p.x) + ',' + Math.round(p.y);
  let on = null, bd = Infinity;                          // a legközelebbi útpont: innen indulunk az úton
  for (const q of roads) q.pts.forEach((p, i) => { const d = Math.hypot(p.x - x, p.y - y); if (d < bd) { bd = d; on = { q, i }; } });
  if (!on) return null;
  const len = pts => { let l = 0; for (let i = 1; i < pts.length; i++) l += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y); return l; };
  const edges = [];                                      // irányított élek: { from, to, pts, w (sávszélesség), l }
  const edge = (from, pts, w) => edges.push({ from, to: id(pts[pts.length - 1]), pts, w, l: len(pts) });
  edge('start', on.q.pts.slice(on.i), on.q.w); edge('start', on.q.pts.slice(0, on.i + 1).reverse(), on.q.w);
  for (const q of roads) { edge(id(q.pts[0]), q.pts, q.w); edge(id(q.pts[q.pts.length - 1]), q.pts.slice().reverse(), q.w); }
  const dist = new Map([['start', 0]]), via = new Map(), done = new Set(), end = id(node);
  for (;;) {
    let at = null; for (const [k, d] of dist) if (!done.has(k) && (at === null || d < dist.get(at))) at = k;
    if (at === null) return null;                        // a célhoz nem vezet országút
    if (at === end) break;
    done.add(at);
    for (const e of edges) if (e.from === at && dist.get(at) + e.l < (dist.has(e.to) ? dist.get(e.to) : Infinity)) { dist.set(e.to, dist.get(at) + e.l); via.set(e.to, e); }
  }
  const legs = []; for (let k = end; k !== 'start'; k = via.get(k).from) legs.unshift(via.get(k));
  const out = [];
  for (const { pts, w } of legs) for (let i = 1; i < pts.length; i++) {   // az út jobb oldalán, hogy a szembejövő forgalom elférjen
    const dx = pts[i].x - pts[i - 1].x, dy = pts[i].y - pts[i - 1].y, l = Math.hypot(dx, dy) || 1, o = lane * w / 4;
    out.push(clampToIsland(pts[i].x - dy / l * o, pts[i].y + dx / l * o));
  }
  out.push(goal);
  let pts = roundDetour({ x, y }, out); const first = pts[0], L = pts.length;
  if (goal !== node && L > 1) { const far = World.roundsIn(node.x, node.y, 0)[0], k = far ? pts.findIndex((p, i) => i < L - 1 && Math.hypot(p.x - far.x, p.y - far.y) < far.r) : -1, from = k > 0 ? pts[k - 1] : null, end = from && findPath(from.x, from.y, goal.x, goal.y, clear); if (end) pts = pts.slice(0, k).concat(end); }   // körforgalmas főtér: az utolsó szakasz a házakat is kikerüli
  return (findPath(x, y, first.x, first.y, clear) || [first]).concat(pts.slice(1));
}

// pénz/szatyor/kosár (kint jobb felül, házban rövid sor bal alul), középen felül a rövid üzenet
const ACCT_BTN_BOTTOM = 44;                                // a fiók-gomb alja (px): 8 + ~30 + keret; a pénz-HUD ez alatt kezdődik
let ecoBox = null;                                         // a legutóbb rajzolt pénz-HUD doboza (teszt: ne fedje a gombot)
function drawEconomyHud() {
  if (player.inHouse) drawIndoorEconomy(); else drawOutdoorEconomy();
  drawHudMsg();
}
function drawHudMsg() {
  if (hudMsg.text && time < hudMsg.until) {               // rövid jelzés középen felül
    ctx.font = 'bold 16px sans-serif'; ctx.textAlign = 'center';
    const w = ctx.measureText(hudMsg.text).width + 24;
    const y = player.ride ? Math.round(rideHudBox().top) + 8 : 14;   // utazás közben a járat címe alatt
    ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(W / 2 - w / 2, y, w, 30);
    ctx.fillStyle = '#fff'; ctx.fillText(hudMsg.text, W / 2, y + 21); ctx.textAlign = 'left';
  }
}
// ===== Ami a táskagomb mellett is kint marad (ADR-0060): a boltban a kosár, a tanyán a két zsák rekeszei =====
function packs() {
  const r = player.inHouse, shop = !!(r && r.room && r.room.shop), farmRoom = !!(r && r.room && r.room.farm), out = [];
  if (shop) out.push({ id: 'kosar', icon: '🧺', o: player.basket, tail: `${basketTotal()} Ft` });
  if (farmRoom) out.push({ id: 'takarmany', icon: '🌾', slots: Array(player.feedSack).fill(FEED), cap: FEED_SACK_MAX }, { id: 'zsak', icon: '🥚', slots: slotList(player.prodSack), cap: PROD_SACK_MAX });
  return out;
}
const packCells = (q, short) => q.slots && short ? [{ t: q.icon, w: 24 }, { n: `${q.slots.length}/${q.cap}`, w: 6 + 8 * `${q.slots.length}/${q.cap}`.length }] : q.slots ? [{ t: q.icon, w: 24 }, ...Array.from({ length: q.cap }, (_, i) => ({ slot: q.slots[i] || '', w: 17 }))] : [{ t: q.icon, w: 24 }, ...Object.keys(q.o).filter(k => q.o[k] > 0).flatMap(k => [{ id: k, w: 21 }, ...(q.o[k] > 1 ? [{ n: String(q.o[k]), w: 4 + 8 * String(q.o[k]).length }] : [])]), ...(q.tail ? [{ n: q.tail, w: 8 + 8 * q.tail.length }] : [])];
const cellsW = cs => cs.reduce((a, c) => a + c.w, 0);
// a cellák maxW-be zsugorítva (≥ 0,6-szoros); ami így sem fér ki, helyette „+N” áll (N = a nem látszó fajták száma)
function fitCells(cs, maxW) {
  const k = Math.max(0.6, Math.min(1, maxW / cellsW(cs))); let list = cs;
  if (cellsW(cs) * k > maxW) { list = cs.slice(); let cutN = 0; while (list.length > 1 && (cellsW(list) + 28) * k > maxW) { if (list.pop().id) cutN++; } if (cutN) list.push({ n: '+' + cutN, w: 28 }); }
  return { list, k, w: cellsW(list) * k };
}
function drawCells(f, x, cy) {                           // x = bal szél, cy = a sor közepe
  ctx.textAlign = 'left'; ctx.fillStyle = '#fff';
  for (const c of f.list) {
    if (c.id) { ctx.save(); ctx.translate(x + 10.5 * f.k, cy + 1); ctx.scale(0.85 * f.k, 0.85 * f.k); if (isFood(c.id) || c.id === FEED) drawItem(0, 0, c.id); else drawWare(c.id, 0, 0, 22); ctx.restore(); }
    else if (c.slot != null) { ctx.strokeStyle = c.slot ? '#ffd84a' : 'rgba(255,255,255,.45)'; ctx.lineWidth = 1; ctx.strokeRect(x + 0.5, cy - 8 * f.k, 15 * f.k, 16 * f.k); if (c.slot) drawWare(c.slot, x + 8 * f.k, cy, 13 * f.k); }
    else { ctx.fillStyle = '#fff'; ctx.font = `bold ${c.t ? Math.round(16 * f.k) : Math.round(13 * f.k)}px sans-serif`; ctx.fillText(c.t || c.n, x + 1, cy + 5 * f.k); }
    x += c.w * f.k;
  }
}
let basketHud = null;                                    // a kosár doboza a képernyőn (koppintásra a kosár-panel nyílik)
// házban egyetlen sor (pénz + ami nálad van) bal alul, a szoba alatti sávban (roomScale: legalább 31 px marad),
// hogy telefonon se takarja a szobát; nyitott menünél a panel mellé kerül
function drawIndoorEconomy() {
  const text = `💰 ${player.money} Ft`, font = 'bold 17px sans-serif', h = 25; ctx.font = font; ctx.textAlign = 'left';
  const M = menuActive() ? menuLayout(W, H) : null, x = M ? M.x + M.w + 8 : 6, tw = ctx.measureText(text).width, bw = bagButtonW(h), P = packs(), room = (touchMode ? W - 104 : W) - x - tw - bw - 36 - 10 * P.length;   // érintős módban jobbra az E-gomb áll
  const sum = (s) => P.reduce((a, q) => a + cellsW(packCells(q, s)), 0), slots = P.some(q => q.slots), short = slots && sum(false) * 0.6 > room;   // nem férnek ki a rekeszek → „8/8”
  if (slots ? short && sum(true) * 0.6 > room : M && sum(false) * 0.6 > room) P.length = 0;     // az sem fér ki (kis telefon, nyitott menü): csak a táskagomb marad
  const all = P.map(q => packCells(q, short)), fits = [], total = Math.max(1, sum(short)); let left = room;
  if (slots) all.forEach((c, i) => { fits[i] = fitCells(c, cellsW(c) * Math.min(1, room / total) + 0.01); });   // a zsákok egyforma kicsinyítéssel
  else all.map((c, i) => i).sort((i, j) => cellsW(all[i]) - cellsW(all[j])).forEach((i, k) => { fits[i] = fitCells(all[i], Math.max(24, left / (P.length - k))); left -= fits[i].w; });
  ecoBox = { x, y: H - 29, w: tw + 24 + bw + fits.reduce((a, f) => a + f.w + 10, 0), h };
  ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(ecoBox.x, ecoBox.y, ecoBox.w, ecoBox.h);
  ctx.font = font; ctx.fillStyle = '#fff'; ctx.fillText(text, ecoBox.x + 7, ecoBox.y + 18);
  drawBagButton(ecoBox.x + 14 + tw, ecoBox.y, bw, h);
  let cx = ecoBox.x + 24 + tw + bw; basketHud = null;
  fits.forEach((f, i) => { drawCells(f, cx, ecoBox.y + 12.5); if (P[i].id === 'kosar') basketHud = { x: cx - 4, y: ecoBox.y, w: f.w + 8, h: 29 }; cx += f.w + 10; });
}
const MONEY_FONT = 'bold 20px sans-serif';                 // a pénz nagy számmal
function drawOutdoorEconomy() {                          // jobb felül: pénz, alatta a táskagomb (a tartalma a lapon: bag.js)
  const text = `💰 ${player.money} Ft`, h = 34, bw = bagButtonW(h); ctx.font = MONEY_FONT;   // a pénzt a saját (nagyobb) betűjével mérjük
  const ew = Math.max(ctx.measureText(text).width + 14, bw), top = ACCT_BTN_BOTTOM + 4;   // a DOM-os fiók-gomb (jobb felül) alatt, hogy ne fedjék egymást
  ecoBox = { x: W - ew - 6, y: top, w: ew, h: 34 + h };
  ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(ecoBox.x, ecoBox.y, ecoBox.w, ecoBox.h);
  ctx.textAlign = 'right'; ctx.fillStyle = '#fff'; ctx.fillText(text, W - 12, top + 24);
  drawBagButton(ecoBox.x, top + 34, ew, h);
}

// ===== Többjátékos mód (ADR-0002) =====
// Csak a játékos helyzete utazik; a világ (world.js) képletből mindenhol egyezik.
// A protokoll megegyezik a szerverével: küldés { t:'state', s:{...} }, fogadás
// { t:'hello', id } és { t:'players', list:[...] }.
const NET_SEND = 0.1;                                 // ennyi időnként küldjük a helyzetünket (mp)
// A felhős (Cloud Run) szerver címe – az első „gcloud run deploy” után töltsd ki a kapott
// wss://cica-game-….run.app címmel, hogy a GitHub Pages-en is legyen többjátékos mód.
const NET_SERVER = 'wss://cica-game-666815233922.europe-west1.run.app';
const net = { ws: null, id: 0, online: false, others: new Map(), sendT: 0, tries: 0, items: [] };

function netState() {                                 // amit a többiek látnak belőlünk
  if (player.inHouse) {                                // házban: a többiek az ajtónál állva látnak
    const b = player.inHouse.back;
    return { name: player.name, x: Math.round(b.x), y: Math.round(b.y), a: 0, car: false, kind: '', model: '', shirt: player.color, legs: outfitCode(), hold: player.holding || '', bed: !!player.inBed };
  }
  const riding = player.riding;
  const s = {
    name: player.name, x: Math.round(player.x), y: Math.round(player.y), a: player.a,
    car: !!riding, kind: riding ? riding.kind : '', model: riding && riding.kind === 'auto' ? (riding.model || 'kabrio') : '', shirt: player.color, legs: outfitCode(), hold: player.holding || '', bed: false,
  };
  if (riding && riding.kind === 'csonak') { s.len = VEH_BODY.csonak.hl * 2; s.wid = VEH_BODY.csonak.hw * 2; }   // kisebb test (a régi kliens autónak rajzolja)
  return s;
}

// letett tárgyak hálózati rétege: a szerver megosztott listájához
const WORLD_VERSION = 2;   // a világ változata – egyezzen a server.js WORLD_VERSION-jével (a szerver csak ezt fogadja el)
function buildDrop(name, x, y) { return { t: 'drop', name, x: Math.round(x), y: Math.round(y), w: WORLD_VERSION }; }
function buildTake(id) { return { t: 'take', id }; }
function netDrop(name, x, y) { if (net.online && net.ws) { try { net.ws.send(JSON.stringify(buildDrop(name, x, y))); return true; } catch (e) { /* a következő körben */ } } return false; }
function netTake(id) { if (net.online && net.ws) { try { net.ws.send(JSON.stringify(buildTake(id))); return true; } catch (e) { /* a következő körben */ } } return false; }

// offline (nincs szerver, pl. GitHub Pages): a letett tárgyak helyben, localStorage-ban
const LOCAL_ITEMS_KEY = 'cica.items2';                // új világ → új kulcs (a régi koordináták nem kerülnek át)
let localDropped = [], localItemId = 1;
try { const raw = (typeof localStorage !== 'undefined' && localStorage.getItem(LOCAL_ITEMS_KEY)) || null; if (raw) { localDropped = JSON.parse(raw) || []; localItemId = localDropped.reduce((m, it) => Math.max(m, it.id || 0), 0) + 1; } } catch (e) { /* üres/hibás */ }
function saveLocalItems() { try { if (typeof localStorage !== 'undefined') localStorage.setItem(LOCAL_ITEMS_KEY, JSON.stringify(localDropped)); } catch (e) { /* nem kritikus */ } }
function groundItems() { return net.online ? net.items : localDropped; }   // amit a földön látunk / kereshetünk
function dropHere(name, x, y) {                        // egységes letétel: online → szerver; offline → helyi
  if (net.online && net.ws) { netDrop(name, x, y); return; }
  localDropped.push({ id: localItemId++, name, x: Math.round(x), y: Math.round(y) }); saveLocalItems();
}
function takeItem(id) {                                // egységes felvétel az id alapján
  if (net.online && net.ws) { netTake(id); return; }
  const i = localDropped.findIndex(it => it.id === id); if (i >= 0) { localDropped.splice(i, 1); saveLocalItems(); }
}

// ===== Fiók: belépés / regisztráció és a játékállás szinkronja (ADR-0026) =====
// A szerver már tudta (register/login/auth/save, token, rev); a kliens a pénzt, szatyrot, hűtőket, díszeket, kézbeli ételt és hóembereket menti.
// Szabály: belépéskor a szerver állása nyer (ha van); újratöltéskor (token) a nagyobb rev nyer, azonos revnél a helyi el nem mentett változás marad.
function acctNotify() { if (acctUiHook) { try { acctUiHook(); } catch (e) { /* az űrlap nem kritikus */ } } }
function acctPersist() {
  try {
    if (typeof localStorage === 'undefined') return;
    if (acct.token) localStorage.setItem(ACCT_KEY, JSON.stringify({ name: acct.name, token: acct.token, rev: acct.rev, dirty: acct.dirty }));
    else localStorage.removeItem(ACCT_KEY);
  } catch (e) { /* nem kritikus */ }
}
function acctClear() {                                // a helyi fiók-állapot törlése (hálózat nélkül)
  acct.name = ''; acct.token = ''; acct.rev = 0; acct.dirty = false; acct.pending = null; acct.inflight = false; acct.pull = false; acct.since = 99; acct.seq = 0; acct.sentSeq = 0; acct.msg = '';
  acctPersist(); acctNotify();
}
function acctRestore() {                              // a mentett token betöltése (sérült → nincs fiók)
  let o = null;
  try { o = JSON.parse(typeof localStorage !== 'undefined' ? localStorage.getItem(ACCT_KEY) : null); } catch (e) { o = null; }
  acct.name = ''; acct.token = ''; acct.rev = 0; acct.dirty = false;
  if (o && typeof o === 'object' && typeof o.token === 'string' && o.token && o.token.length <= 500 && typeof o.name === 'string' && o.name) {
    acct.token = o.token; acct.name = o.name.slice(0, 16); acct.rev = Number.isSafeInteger(o.rev) && o.rev >= 0 ? o.rev : 0; acct.dirty = o.dirty === true; acct.since = 0;
    player.name = acct.name;
  }
  acctNotify();
}
function acctMarkDirty() {
  if (!acct.token || acct.applying) return;
  if (!acct.dirty) acct.since = 0;                    // az első változástól számolt várakozás (ACCT_GAP)
  acct.dirty = true; acct.seq++; acctPersist();
}
function buildProgress() {                            // a szinkronizált játékállás (korlátos: ≤ ACCT_SYNC_MAX ház hűtője / fája)
  const cap = o => { const out = {}; let n = 0; for (const k of Object.keys(o)) { if (n++ >= ACCT_SYNC_MAX) break; out[k] = o[k]; } return out; };
  const pr = { money: player.money, bag: { ...player.bag }, hand: isFood(player.holding) ? player.holding : '', fridges: cap(fridges), xmas: cap(xmas), farm: packFarm(ACCT_SYNC_MAX), sacks: packSacks(), clothes: packClothes(), home: home.seed, decor: packDecor(), school: school.stars, shops: packBiz(), learn: packLearn(), bank: packBank(), tura: packTura(), nap: packNap(), fut: packFut(), vehicles: packOwned(), castle: castles.slice() };
  if (!urlClock) pr.snowmen = snowmen.map(m => ({ x: Math.round(m.x), y: Math.round(m.y), s: m.s, year: m.year }));
  return fitProgress(pr);
}
// méret-őr: a szerver 50 000 karakter fölött elutasítja a mentést, ezért ACCT_SYNC_CHARS fölött sorban a tanyák, a fák, majd a
// hűtők listájának vége marad ki (az eleje, a kulcsok sorrendjében, megmarad; a helyi mentés teljes)
function fitProgress(pr) {
  let over = JSON.stringify(pr).length - ACCT_SYNC_CHARS;
  for (const o of [pr.farm, pr.xmas, pr.fridges]) for (const k of Object.keys(o).reverse()) {
    if (over <= 0) return pr;
    over -= JSON.stringify(o[k]).length + k.length + 4;   // "kulcs":érték,
    delete o[k];
  }
  return pr;
}
function applyProgress(p) {                           // a szerver állása → játék (tisztítva); igaz, ha volt mit alkalmazni
  if (!p || typeof p !== 'object' || Array.isArray(p)) return false;
  acct.applying = true;
  try {
    applyEconomy(p);
    applyOwned(p.vehicles);
    { const c = cleanCastles(p.castle); for (let i = 0; i < castles.length; i++) castles[i] = c[i]; saveCastles(); }   // helyben, hogy a G.castles ugyanaz a tömb maradjon
    if (!urlClock) snowmen = cleanSnowmen(p.snowmen);
    saveEconomy(); saveSnowmen();
  } finally { acct.applying = false; }
  return true;
}
function acctSend(m) { if (!net.online || !net.ws) return false; try { net.ws.send(JSON.stringify(m)); return true; } catch (e) { return false; } }
function acctRequest(m, mode) {
  acct.msg = '';
  if (!acctSend(m)) { acct.msg = 'Nincs kapcsolat a szerverrel – próbáld később'; acctNotify(); return false; }
  acct.pending = mode; acctNotify(); return true;
}
function acctRegister(name, pass) { return acctRequest({ t: 'register', name, pass, progress: { ...buildProgress(), rev: acct.rev + 1 } }, 'register'); }   // a „t” elöl: a szerver csak így fogad nagy üzenetet
function acctLogin(name, pass) { return acctRequest({ t: 'login', name, pass }, 'login'); }
function acctLogout() {
  acctSend({ t: 'logout' });
  acctClear();
  applyProgress({});                                  // alapállapot: a fiók állása nem marad a gépen (és nem szivárog át másik fiókra)
  player.name = PLAYER_NAME0;
}
function acctOnOpen() { if (acct.token && acctSend({ t: 'auth', token: acct.token })) acct.pending = 'resume'; }
function acctOnAuthOk(m) {
  if (typeof m.name !== 'string' || typeof m.token !== 'string' || !m.name || !m.token) return;
  const mode = acct.pending || 'resume'; acct.pending = null;
  const srvRev = Number.isSafeInteger(m.rev) && m.rev >= 0 ? m.rev : 0;
  const pr = m.progress && typeof m.progress === 'object' && !Array.isArray(m.progress) ? m.progress : null;
  acct.name = m.name.slice(0, 16); acct.token = m.token.slice(0, 500); acct.msg = ''; player.name = acct.name;
  const takeServer = !!pr && (mode !== 'resume' || srvRev > acct.rev || acct.pull);
  acct.pull = false;
  if (takeServer) { applyProgress(pr); acct.rev = srvRev; acct.dirty = false; }
  else { acct.rev = Math.max(acct.rev, srvRev); if (mode !== 'resume') acct.dirty = true; if (acct.dirty) acct.since = 0; }   // belépés üres szerver-állással: a helyi feltöltődik
  acctPersist(); acctNotify();
}
function acctOnSaved(m) {
  acct.inflight = false;
  if (m.ok === true && Number.isSafeInteger(m.rev)) { acct.rev = Math.max(acct.rev, m.rev); acct.dirty = acct.seq !== acct.sentSeq; if (acct.dirty) acct.since = 0; }
  else if (m.stale === true && acct.token) { acct.pull = true; if (acctSend({ t: 'auth', token: acct.token })) acct.pending = 'resume'; }   // másik eszközön újabb állás van: azt töltjük le
  acctPersist(); acctNotify();
}
function acctTick(dt) {                               // változás után legfeljebb ACCT_GAP mp-enként, válaszig egy mentés
  if (dt > 0) acct.since += dt;
  if (!acct.token || !acct.dirty || acct.inflight || acct.pending || acct.since < ACCT_GAP) return;
  if (acctSend({ t: 'save', progress: { rev: acct.rev + 1, ...buildProgress() } })) { acct.inflight = true; acct.since = 0; acct.sentSeq = acct.seq; }
}
function acctFlush() { acct.since = ACCT_GAP; acctTick(0); }   // oldal elhagyásakor (ha van változás)
// az űrlap (DOM): gomb jobb felül + panel; a vászonra nem hat, a gépelés nem játékparancs (lásd a keydown szűrőt)
function initAcctUi() {
  if (typeof document === 'undefined' || !document.body || !document.body.appendChild || !document.createElement) return;
  const el = (tag, css, txt) => { const e = document.createElement(tag); if (css) e.style.cssText = css; if (txt) e.textContent = txt; return e; };
  const btnCss = 'font:bold 15px sans-serif;padding:8px 12px;margin:4px 4px 0 0;border-radius:8px;border:0;background:#c7563f;color:#fff;cursor:pointer;touch-action:manipulation;';
  const inCss = 'display:block;width:100%;box-sizing:border-box;font:16px sans-serif;padding:8px;margin:6px 0;border-radius:6px;border:1px solid #888;';
  const open = el('button', 'position:fixed;top:calc(8px + env(safe-area-inset-top));right:calc(8px + env(safe-area-inset-right));z-index:5;font:bold 14px sans-serif;padding:6px 10px;border-radius:16px;border:2px solid rgba(255,255,255,.7);background:rgba(30,40,60,.6);color:#fff;touch-action:manipulation;max-width:170px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;');
  const panel = el('div', 'display:none;position:fixed;top:calc(44px + env(safe-area-inset-top));right:calc(8px + env(safe-area-inset-right));z-index:6;width:min(280px,calc(100vw - 16px));padding:12px;border-radius:12px;background:rgba(20,24,36,.95);color:#fff;font:14px sans-serif;');
  const title = el('div', 'font-weight:bold;margin-bottom:4px;'), info = el('div', 'color:#e8d9a0;min-height:18px;margin:4px 0;');
  const name = el('input', inCss), pass = el('input', inCss);
  name.placeholder = 'Név (3–16 karakter)'; name.maxLength = 16; name.autocomplete = 'username';
  pass.placeholder = 'Jelszó (legalább 6)'; pass.type = 'password'; pass.maxLength = 64; pass.autocomplete = 'current-password';
  const bLogin = el('button', btnCss, 'Belépés'), bReg = el('button', btnCss, 'Regisztráció'), bOut = el('button', btnCss, 'Kilépés'), bClose = el('button', btnCss + 'background:#555;', 'Bezár');
  panel.append(title, name, pass, info, bLogin, bReg, bOut, bClose);
  document.body.appendChild(open); document.body.appendChild(panel);
  const show = on => { panel.style.display = on ? 'block' : 'none'; if (on) { for (const k of Object.keys(keys)) keys[k] = false; acctNotify(); } };
  const refresh = () => {
    const logged = !!acct.token;
    open.textContent = logged ? '👤 ' + acct.name + (acct.dirty || acct.inflight ? ' …' : ' ✓') : '👤 Belépés';
    helpBtnPlace(open.offsetWidth);
    title.textContent = logged ? 'Belépve: ' + acct.name : 'Fiók – a pénzed, hűtőd megmarad';
    name.style.display = pass.style.display = bLogin.style.display = bReg.style.display = logged ? 'none' : 'block'; bOut.style.display = logged ? 'inline-block' : 'none';
    info.textContent = acct.pending ? 'Egy pillanat…' : acct.msg || (logged ? (acct.dirty || acct.inflight ? 'Mentés folyamatban…' : 'Minden elmentve') : '');
  };
  acctUiHook = refresh;
  open.onclick = () => show(panel.style.display === 'none');
  bClose.onclick = () => show(false);
  bLogin.onclick = () => acctLogin(name.value, pass.value);
  bReg.onclick = () => acctRegister(name.value, pass.value);
  bOut.onclick = () => { acctLogout(); show(false); };
  pass.onkeydown = e => { if (e.key === 'Enter') acctLogin(name.value, pass.value); if (e.key === 'Escape') show(false); };
  refresh();
}

function netConnect() {                               // a GitHub Pages-en (statikus oldal) nincs saját szerver
  const loc = window.location, WS = window.WebSocket;
  if (!loc || !WS) return false;
  const pages = /github\.io$/.test(loc.hostname || '');
  if (pages && !NET_SERVER) return false;             // Pages + nincs felhős cím → egyjátékos
  const url = pages ? NET_SERVER.replace(/\/$/, '') + '/ws'
                    : (loc.protocol === 'https:' ? 'wss://' : 'ws://') + loc.host + '/ws';
  let ws;
  try { ws = new WS(url); } catch (e) { return false; }
  net.ws = ws;
  net.tries++;
  ws.onopen = () => { net.online = true; net.tries = 0; acctOnOpen(); };
  ws.onmessage = ev => netReceive(ev.data);
  ws.onclose = () => {
    net.online = false; net.others.clear(); net.ws = null; net.id = 0; acct.inflight = false; acct.pending = null; acctNotify();
    if (net.tries <= 20 && typeof setTimeout === 'function') setTimeout(netConnect, Math.min(30000, 2000 * net.tries));
  };
  ws.onerror = () => { try { ws.close(); } catch (e) { /* a close úgyis újrapróbál */ } };
  return true;
}

function netReceive(text) {                           // a szerver üzenetei: hello (saját azonosító), players (mindenki)
  let m;
  try { m = JSON.parse(text); } catch (e) { return; }
  if (!m || typeof m !== 'object') return;
  if (m.t === 'hello') { net.id = m.id; return; }
  if (m.t === 'auth_ok') { acctOnAuthOk(m); return; }
  if (m.t === 'auth_err') {
    const msg = typeof m.msg === 'string' ? m.msg.slice(0, 120) : 'Sikertelen belépés';
    acct.pending = null; if (m.expired === true) acctClear(); acct.msg = msg; acctNotify(); return;   // lejárt token: törlődik (az állás helyben marad)
  }
  if (m.t === 'saved') { acctOnSaved(m); return; }
  if (m.t === 'items' && Array.isArray(m.list)) { net.items = m.list; return; }   // a földön lévő tárgyak megosztott listája
  if (m.t === 'players' && Array.isArray(m.list)) {
    const seen = new Set();
    for (const p of m.list) {
      if (!p || p.id === net.id) continue;            // magunkat nem rajzoljuk kétszer
      seen.add(p.id);
      const o = net.others.get(p.id) || {};
      o.x = p.x; o.y = p.y; o.a = p.a; o.name = p.name; o.color = p.shirt; o.car = p.car; o.kind = p.kind; o.model = p.model; o.hold = p.hold; o.bed = p.bed; o.outfit = cleanOutfit(p.legs);
      net.others.set(p.id, o);
    }
    for (const id of net.others.keys()) if (!seen.has(id)) net.others.delete(id);   // kilépettek
  }
}

function updateNet(dt) {
  acctTick(dt);
  if (!net.online || !net.ws) return;
  net.sendT -= dt;
  if (net.sendT > 0) return;
  net.sendT = NET_SEND;
  try { net.ws.send(JSON.stringify({ t: 'state', s: netState() })); } catch (e) { /* a következő körben újra */ }
}

// ===== Fő ciklus =====
let last = 0, time = 0;
// A képkocka-hurok őre: ha a böngésző képkocka-jelzése elmarad, vagy az ideje áll / visszaugrik (egy tableten ez a gyanú, nem igazolt), a globális óra (time) megállna, és a boltok
// gombjai, amelyek egy jó választás után BIZ_TAP_T-ig várnak, örökre zárva maradnának. Ezért az idő a performance.now()-ból jön, és ha BEAT_T ms-ig nincs képkocka, a beat lépteti a játékot.
const BEAT_T = 300, health = { stall: 0, gap: 0, back: 0, still: 0, skew: 0, lost: 0, err: '', on: false };   // napló a súgóba: megakadás és a leghosszabb szünet (ms), a böngésző képkocka-ideje visszaugrott / állt / ennyi mp-et késett, elveszett vászon, az utolsó hiba
let rafId = 0, rafAsk = 0, rafEnd = 0, rafT = -1, rafMove = 0, rafRun = 0, rafLate = 0;
const clockNow = () => performance.now();
function beatRest() { rafEnd = rafRun = rafMove = clockNow(); rafLate = 0; fpsT = 0; fpsN = 0; slowN = 0; paceSkip = 2; }   // betöltés után és a háttérben: az eddigi szünet nem megakadás
function rafWatch(t) {                                   // a böngésző saját képkocka-ideje csak a naplóhoz kell: a játék nem erre épít
  const c = clockNow(); if (health.on) health.gap = Math.max(health.gap, Math.round(c - rafRun)); rafRun = c; if (typeof t !== 'number') return;
  if (t === rafT) { if (c - rafMove > BEAT_T) { health.still++; rafMove = c; } } else { if (t < rafT) health.back++; rafT = t; rafMove = c; }
  rafLate = c - t > 2000 ? rafLate + 1 : 0; if (rafLate >= 5) health.skew = Math.max(health.skew, Math.round((c - t) / 1000));
}
function rafNext() {                                     // megakadás közben a már kért képkockát békén hagyja (hátha megjön), és csak másodpercenként kér újat
  if (health.on) { if (clockNow() - rafAsk < 1000) return; if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(rafId); }
  rafAsk = clockNow(); rafId = requestAnimationFrame((t) => { rafWatch(t); health.on = false; frame(clockNow()); });
}
function beat() {                                        // időzítőről és érintéskor; igaz, ha neki kellett léptetnie
  if (clockNow() - rafEnd <= (health.on ? 0 : BEAT_T)) return false;
  if (!health.on) { health.on = true; health.stall++; } frame(clockNow()); return true;
}
let fpsN = 0, fpsT = 0, fpsG = 0, slowN = 0, paceSkip = 2, drawAt = -1e9; const SLOW_FPS = 25, pace = { fps: 0, rate: 0 };      // képkocka / mp és a játékóra sebessége (1 = pontos), 2 mp-enként
function paceSlow(fps) {                                 // két egymás utáni lassú 2 mp után kisebb felbontás: a tablet grafikája a képpontok számától lassul; a játék végéig így marad (ne ugráljon)
  slowN = fps < SLOW_FPS ? slowN + 1 : 0; if (slowN < 2 || DPR <= 1) return; slowN = 0; dprMax = DPR > 1.5 ? 1.5 : 1; resize(); redrawNow();   // a resize törli a vásznat
}
function redrawNow() { drawAt = -1e9; }                  // a következő képkocka mindenképp rajzol (jó gomb után is: a régi gombok ne maradjanak kint)
function paceTick(now) { fpsN++; if (now - fpsT < 2000) return; if (fpsT) { pace.fps = Math.round(fpsN * 1000 / (now - fpsT)); pace.rate = +((time - fpsG) * 1000 / (now - fpsT)).toFixed(2); if (paceSkip > 0) paceSkip--; else paceSlow(pace.fps); } fpsN = 0; fpsT = now; fpsG = time; }
function tapText() {                                     // a bolti koppintások naplója: csak a súgóban, csak ha volt ilyen koppintás
  if (!tapLog.length && !rawN.pointerdown && !rawN.touchstart) return ''; const v = typeof window !== 'undefined' && window.visualViewport, n = (q) => Math.round(q * 100) / 100;
  return ` · Bolti koppintások: ${tapLog.join(' | ')} · Gép: ${W}×${H}, ablak ${window.innerWidth}×${window.innerHeight}${v ? `, nagyítás ${n(v.scale)} (${n(v.offsetLeft)},${n(v.offsetTop)})` : ''}, ${touchMode ? 'ujj' : 'egér'}, ${pace.fps} kép/mp, óra ${pace.rate}, képpont ${DPR}, késés ${rawLate} ms, érintés ${Object.values(rawN).join('/')} más ${rawN.más}, ${player.shop ? player.shop.id + ' ' + player.shop.got.length + '. lépés' : 'nincs boltban'}${typeof navigator !== 'undefined' && navigator.userAgent ? ', ' + (navigator.userAgent.match(/(OPR|Chrome|Android|SamsungBrowser|Firefox|Version)\/? ?[\d.]+/g) || []).join(' ') : ''}`;
}
function healthErr(e) { health.err = String((e && e.message) || e).slice(0, 90); }
const healthText = () => { const L = [health.stall && `megakadt ${health.stall}× (max ${health.gap || BEAT_T} ms)`, health.still && `óra állt ${health.still}×`, health.skew && `óra késik ${health.skew} mp`, health.back && `óra vissza ${health.back}×`, dprMax < 2 && `felbontás ${DPR}`, health.lost && `vászon ${health.lost}×`, health.err && `hiba: ${health.err}`].filter(Boolean); return L.length ? ` · Napló: ${L.join(', ')}` : ''; };
function frame(now) {
  if (now < last) { health.back++; last = now; }
  const dt = last ? Math.min(player.shop ? (player.shop.id === 'jatszohaz' ? 0.1 : 0.25) : 0.05, (now - last) / 1000) : 0;   // nagy ugrásokat levágjuk (háttérből visszatérés)
  last = now; rafEnd = now; rafNext();                 // elöl: ha egy képkockában hiba történik, a játék akkor se álljon meg
  time += dt; paceTick(now);                                         // globális óra (állatok kóborlása, stb.)
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);             // a rajzkód logikai (CSS) pixelben marad
  let bad = null; try {                                // a léptetés hibája se fagyassza le a képet
  if (!mapOpen && !helpOpen() && !bagOpen() && !cheatOpen() && !szepOpen() && !napOpen() && !futOpen()) {   // nyitott térképnél / súgónál / táskánál / szülői menünél a játék áll (a hálózat él)
    if (player.inHouse) updateInterior(dt);
    else { transitTick(); updatePlayer(dt); updateDriving(dt); }
    earnTick(dt);                                      // fizetés: iroda asztalánál ülve
    futTick(dt); rentalTick(); stableTick(); iceTick();                           // strand: a bérlés lejárta, a fagyi elfogyása
    updateTracks(dt);                                  // keréknyom: a letért autó nyoma (házban: csak a halványodás)
    updateTraffic(dt);                                 // a forgalom lépése (házban nem)
    checkAnimalHits(dt);                               // átkelő állat elütése (enyhe) + a kamera-rándulás lecsengése
    checkTransitHits(dt);                              // sorompó, busz és vonat (ADR-0050)
    checkTrafficHits(dt);                              // a forgalmi autók tömörek: ütközés / kitolás
  }
  } catch (e) { bad = e; healthErr(e); }
  try {
    helpTick(dt); cheatTick();
    updateNet(dt);
    updateLeaves(dt);                                // őszi falevelek / téli hópelyhek (csak képernyő)
  } catch (e) { bad = bad || e; healthErr(e); }
  if (health.on && now - drawAt < 500) { rafEnd = clockNow(); if (bad) throw bad; return; }   // megakadás közben a játék halad, de a rajz ritkul: ne terhelje tovább a gépet
  try { draw(); } catch (e) { drawAt = clockNow(); healthErr(e); resize(); rafEnd = clockNow(); throw e; }     // a félbemaradt rajz (vágás, eltolás) ne maradjon a vásznon
  rafEnd = drawAt = clockNow(); if (bad) throw bad;    // a rajz után mérve: a lassú gép hosszú képkockája nem megakadás
}
beatRest(); rafNext();
if (typeof window !== 'undefined' && typeof window.setInterval === 'function') window.setInterval(() => { if (document.hidden) beatRest(); else beat(); }, 50);   // a háttérben lévő lap nem megakadás

loadEconomy();                                        // pénztárca, szatyor, hűtők
loadTimeFreeze();                                     // a megállított idő (a hóemberek előtt: azok érvényessége ettől függ)
loadSnowmen();                                        // a téli hóemberek (csak az érvényesek)
acctRestore();                                        // a mentett belépés (token); a kapcsolódáskor a szerver állásával egyeztet
initAcctUi();                                         // belépő gomb + űrlap (csak böngészőben)
initBagUi();                                          // a TÁSKÁM lap (csak böngészőben)
initSzepUi();                                         // a szépítés lapja (ADR-0069)
initNapUi();                                          // a PIACNAP lapja (ADR-0077)
initFutUi();                                          // a KISZÁLLÍTÁS lapja (ADR-0078)
initHelpUi();                                         // a ❓ gomb és a súgó (csak böngészőben)
soundBind();                                          // a BOLTSOR hangjai (ADR-0068)
initCheatUi();                                        // a rejtett szülői menü (csak böngészőben)
if (typeof window !== 'undefined') window.addEventListener('pagehide', () => { closeCheat(); acctFlush(); });   // a félbehagyott beírás is mentődik
loadVehicles();                                       // a korábban mozgatott járművek helye
netConnect();                                         // többjátékos mód, ha a saját szerverről fut a játék
