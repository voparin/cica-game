# Cica game 0.15.0 – játék telefonon (koppintás + útkeresés) – megvalósítási terv

> **Agenseknek:** KÖTELEZŐ AL-SKILL: `superpowers:subagent-driven-development` (ajánlott) vagy `superpowers:executing-plans`. A lépések `- [ ]` jelölésűek.

**Cél:** A játék fekvő telefonon, csak érintéssel játszható: koppintásra a játékos/jármű útkeresővel odamegy, az E-gomb a képernyőn van.

**Architektúra:** Új, tiszta függvények a `game.js`-ben: `screenToWorld` (az izo inverze), `findPath` (A* rácson, csak a koppintott ablak akadályaival), egy `nav` állapot (cél + útpontok), amit a meglévő `updatePlayer` / `updateDriving` / `updateInterior` követ. A koppintás a vásznon `pointerdown`+`pointerup` (rövid, kis mozgású érintés); az E-gomb DOM-gomb, ami az `onUse()`-t hívja. A vászon belső felbontása a `devicePixelRatio` szerint nő, a logikai `W/H` marad.

**Tech:** Vanilla JS, Canvas 2D, Node 22 füstteszt, függőség nélkül.

**Spec:** `docs/superpowers/specs/2026-12-18-cica-mobil-erintes-design.md`

## Global Constraints

- Nincs build lépés, nincs függőség; a kód magyar kommentekkel, a UI-szöveg magyarul.
- Az asztali (billentyűzetes) játék viselkedése változatlan; a nyilak mindig felülírják a koppintásos célt.
- A telefon saját nagyítása/mozgatása engedélyezett (NEM `user-scalable=no`); `touch-action: manipulation`.
- Fekvő tájolás; álló tájolásnál „Fordítsd fekvőre a telefont" felirat (csak érintős eszközön).
- A vászon belső felbontása legfeljebb 2× (`Math.min(2, devicePixelRatio)`); a logikai `W/H` CSS-pixel.
- Útkeresés: csomópontkorlát, távolságkorlát, sosem fagyaszthatja a játékot; ha nincs út → a régi egyenes mozgás.
- A szerver és a hálózati protokoll NEM változik.
- A smoke-teszt kamu `window`/`document`/`canvas` objektumán nincs `style`, `addEventListener` (vásznon), `navigator`, `documentElement`: minden új böngészős hívás védett.
- Commit: `git -c user.name='szofi' -c user.email='szofi@localhost' commit`, magyar üzenettel.

## Review Focus

- A koppintott pont házon/fán belül van → a legközelebbi szabad pontra megy, nem ragad be.
- A játékos már a ház falának nyomódik (ütközés tolta ki) → az útkeresés ettől még talál utat.
- Koppintás ülés (`sitting`) / alvás (`inBed`) közben a szobában → nem történik semmi.
- Húzás vagy két ujj (csippentés/mozgatás) → nem számít koppintásnak.
- Nagyon távoli koppintás (> 3000 px) → egyenes mozgás, nincs lefagyás.
- Autóval a cél mellé koppintva a jármű megáll, nem kerengi végtelenül.

---

### Task 1: Oldal, vászon és E-gomb (érintős keret)

**Files:**
- Modify: `index.html`
- Modify: `game.js` (`resize`, `frame`, HUD a `draw`-ban és `drawInterior`-ban, exportok)
- Test: `tests/smoke.test.js`

**Interfaces:**
- Produces: `let DPR` (logikai→belső felbontás aránya), `let touchMode: boolean`, `function setTouchMode(on: boolean)` (a `body.touch` osztályt is kapcsolja, ha van `document.body`), `function controlsHint(): string`, `function resize()` (exportálva), `get canvas()` a `G`-n.

- [ ] **Step 1: Bukó tesztek** (`smoke.test.js`, a „vászon méretet kapott" teszt után):

```javascript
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
```

- [ ] **Step 2: Futtasd, bukik** (`G.resize is not a function`).

- [ ] **Step 3: Implementáció**
  - `resize()`: a logikai méret `document.documentElement.clientWidth/clientHeight` (ha nincs → `window.innerWidth/innerHeight`; így a böngészős csippentéses nagyítás nem állítja át); `DPR = Math.min(2, window.devicePixelRatio || 1)`; `canvas.width = W*DPR`, `canvas.height = H*DPR`; ha van `canvas.style`, `style.width/height = W/H px`.
  - `frame` elején `ctx.setTransform(DPR, 0, 0, DPR, 0, 0)` (a teljes rajzkód logikai pixelben marad).
  - `touchMode` induláskor: `'ontouchstart' in window || (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0)`; `setTouchMode` kapcsolja a `document.body.classList` `touch` osztályát (védetten).
  - `controlsHint()`: asztali: `'Nyilak: mozgás/vezetés   E: ' + (holding ? 'tárgy letétele' : 'ház/jármű/tárgy')` (a mostani szöveg); érintős: `'Koppints: odamegy   E-gomb: ' + ugyanaz`. A `draw()` HUD-ja és a `drawInterior` hintje (`E: kijárat` / iskolás) ezt használja: érintős módban „E-gomb: …".
  - `index.html`: viewport `width=device-width, initial-scale=1.0, viewport-fit=cover`; CSS: `html,body{overscroll-behavior:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent}`, `canvas{touch-action:manipulation}`; `<button id="eBtn">E</button>` (fix, jobb alul, `calc(16px + env(safe-area-inset-right/bottom))`, kb. 84 px kör, félig átlátszó, `touch-action:none`, alapból `display:none`, `body.touch #eBtn{display:flex}`); `<div id="rotate">Fordítsd fekvőre a telefont</div>` (alapból rejtett; `@media (orientation: portrait){ body.touch #rotate{display:flex} }`, teljes képernyős takaró).
  - Az E-gomb `pointerdown`-ja (védetten: csak ha `getElementById('eBtn')` elem és van `addEventListener`) `preventDefault()` + `onUse()`. Az első érintéskor (érintős módban) próbáld meg `document.documentElement.requestFullscreen()` és `screen.orientation.lock('landscape')` – hibát csendben elnyelve.
  - Exportok: `resize, setTouchMode, controlsHint, get canvas() { return canvas; }`, `get touchMode()`.

- [ ] **Step 4: Futtasd** – `node --check game.js && node tests/smoke.test.js` → minden PASS.

- [ ] **Step 5: Commit**

```bash
git add index.html game.js tests/smoke.test.js
git commit -m "Telefon: érintős keret (viewport, DPR-vászon, E-gomb, tájolás-felirat, érintős súgó)"
```

---

### Task 2: Útkeresés – `findPath` (tiszta függvények)

**Files:**
- Modify: `game.js` (a `collideTrees` után)
- Test: `tests/smoke.test.js`

**Interfaces:**
- Produces:
  - `const PATH_CELL = 20, PATH_MAX = 3000, PATH_MARGIN = 240, PATH_NODES = 12000, CLEAR_FOOT = 12, CLEAR_VEH = 40;`
  - `function blockedAt(x: number, y: number, clear: number): boolean` – az (x,y) pont a `clear`-rel kibővített ház-téglalapon (`h.w/2+clear`, `h.h/2+clear`) vagy fa-körön (`t.r+clear`) belül van-e.
  - `function lineClear(x0, y0, x1, y1, clear): boolean` – a szakasz mentén `PATH_CELL/2`-es lépésekkel nincs `blockedAt`.
  - `function findPath(x0, y0, x1, y1, clear): Array<{x:number,y:number}> | null` – útpontok a kiindulás UTÁN, az utolsó a (szükség esetén szabad pontra igazított) cél; `null`, ha nincs út / túl messze (`> PATH_MAX`) / csomópontkorlát.

- [ ] **Step 1: Bukó tesztek**

```javascript
// --- Útkeresés ---
check('blockedAt: ház belsejében igaz, az úton hamis', (() => {
  const h = G.housesIn(0, 0, 3000)[0];
  return G.blockedAt(h.x, h.y, 12) === true && G.blockedAt(0, 0, 12) === false;
})());
check('findPath: szabad terepen egyenes (egyetlen útpont = a cél)', (() => {
  const p = G.findPath(0, 0, 300, 0, 12);
  return p && p.length === 1 && Math.hypot(p[0].x - 300, p[0].y) < 1;
})());
check('findPath: a ház mögötti célhoz kerülő, ütközésmentes útvonalat ad', (() => {
  for (const h of G.housesIn(0, 0, 3000)) {
    const a = { x: h.x - h.w / 2 - 40, y: h.y }, b = { x: h.x + h.w / 2 + 40, y: h.y };
    if (G.blockedAt(a.x, a.y, 12) || G.blockedAt(b.x, b.y, 12) || G.lineClear(a.x, a.y, b.x, b.y, 12)) continue;
    const p = G.findPath(a.x, a.y, b.x, b.y, 12);
    if (!p || p.length < 2) return false;
    let cx = a.x, cy = a.y;
    for (const w of p) { if (!G.lineClear(cx, cy, w.x, w.y, 12)) return false; cx = w.x; cy = w.y; }
    return Math.hypot(cx - b.x, cy - b.y) < PATH_CELL_TOL;
  }
  return false;                                           // kell lennie ilyen háznak a közelben
})());
check('findPath: akadályon belüli célt a legközelebbi szabad pontra igazítja', (() => {
  const h = G.housesIn(0, 0, 3000)[0];
  const p = G.findPath(0, 0, h.x, h.y, 12);
  return p && p.length >= 1 && !G.blockedAt(p[p.length - 1].x, p[p.length - 1].y, 12);
})());
check('findPath: a falnak nyomódó kiindulásból is talál utat', (() => {
  const h = G.housesIn(0, 0, 3000)[0];
  const sx = h.x - h.w / 2 - 12, sy = h.y;               // pont az ütközési határon
  const p = G.findPath(sx, sy, sx - 200, sy, 12);
  return p !== null;
})());
check('findPath: túl távoli célra null (nincs lefagyás), gyors', (() => {
  const t0 = Date.now(); const p = G.findPath(0, 0, 9000, 0, 12);
  return p === null && Date.now() - t0 < 500;
})());
```
(A `PATH_CELL_TOL` a tesztben legyen `const PATH_CELL_TOL = 25;`, a tesztfájl elején deklarálva.)

- [ ] **Step 2: Futtasd, bukik** (`G.blockedAt is not a function`).

- [ ] **Step 3: Implementáció** a fenti szignatúrákkal.
  - Akadályok **egyszer** gyűjtődnek a kérés elején (`housesIn` + `treesIn` a befoglaló ablak közepén, sugár = az ablak fél-átlója + `ROAD_SPACING`), és egy belső `isBlocked(obst, x, y, clear)` használja őket; a `blockedAt`/`lineClear` ezt burkolják (egy-egy hívásnál saját gyűjtéssel). Cellánként NE hívj `housesIn`-t.
  - A*: 8 szomszéd, átlósan csak ha mindkét ortogonális szomszéd szabad (nincs sarokvágás); heurisztika oktil-távolság; bináris kupac; a cella-átlépés tesztje a cella KÖZÉPPONTJÁRA; legfeljebb `PATH_NODES` kibontott csomópont (túllépés → `null`); az ablak = a két pont befoglalója + `PATH_MARGIN`.
  - A kiindulás/cél cellája foglalt → a legközelebbi szabad cella ≤ 5 cellányi körben (különben `null`); a kiindulás igazítása az útvonalat nem változtatja (az útpontok a kiindulás utániak).
  - Utófeldolgozás: sztringhúzás (az utat addig egyenesítjük, amíg `lineClear`); a végén a cél: ha a tényleges cél szabad, az; különben az igazított cella középpontja.
  - Ha a kiindulás–cél egyenes szabad (`lineClear`), az eredmény `[cél]` (A* nélkül).
  - Export: `blockedAt, lineClear, findPath, PATH_CELL, PATH_MAX, CLEAR_FOOT, CLEAR_VEH`.

- [ ] **Step 4: Futtasd** – PASS.

- [ ] **Step 5: Commit**

```bash
git add game.js tests/smoke.test.js
git commit -m "Útkeresés: findPath (A* rácson, ház/fa akadályokkal), blockedAt, lineClear"
```

---

### Task 3: Koppintás → cél → gyalogos mozgás az útvonalon

**Files:**
- Modify: `game.js` (`player`/`keys` környéke, `updatePlayer`, `enterHouse`, `leaveHouse`, `toggleVehicle`, `drawCity`/`draw`, bemenet-bekötés, exportok)
- Test: `tests/smoke.test.js`

**Interfaces:**
- Consumes: `findPath`, `CLEAR_FOOT` (Task 2); `touchMode`, `controlsHint` (Task 1).
- Produces:
  - `function screenToWorld(sx: number, sy: number): {x:number, y:number}` – a `worldToScreen` inverze a talajon (z=0).
  - `function isTap(down: {x,y,t}, up: {x,y,t}): boolean` – `hypot(Δ) < 10` px ÉS `up.t - down.t < 400` ms.
  - `const nav = { goal: null|{x,y}, pts: Array<{x,y}>, indoor: boolean, refX, refY, refT: number, mark: number }` és `function navSet(goal, pts, indoor = false)`, `function navClear()`.
  - `function handleTap(sx: number, sy: number)`.
  - `function navStepFoot(dt): {x,y}|null` – a következő célirány-vektor (normált) vagy `null`, ha nincs/megérkezett (ekkor törli a navot).

- [ ] **Step 1: Bukó tesztek**

```javascript
// --- Koppintás ---
check('screenToWorld a worldToScreen inverze', (() => {
  G.player.x = 120; G.player.y = -80;
  const s = G.worldToScreen(500, 260), w = G.screenToWorld(s[0], s[1]);
  G.player.x = 0; G.player.y = 0; return Math.hypot(w.x - 500, w.y - 260) < 0.01;
})());
check('isTap: rövid, kis mozgású érintés koppintás; húzás vagy hosszú nyomás nem', (() =>
  G.isTap({ x: 10, y: 10, t: 0 }, { x: 14, y: 12, t: 120 }) &&
  !G.isTap({ x: 10, y: 10, t: 0 }, { x: 60, y: 10, t: 120 }) &&
  !G.isTap({ x: 10, y: 10, t: 0 }, { x: 10, y: 10, t: 900 }))());
check('koppintás: a gyalogos az útvonalon halad és megérkezik, a cél törlődik', (() => {
  G.navClear(); G.player.inHouse = null; G.player.riding = null; G.player.x = 0; G.player.y = 0;
  const s = G.worldToScreen(300, 0); G.handleTap(s[0], s[1]);
  if (!G.nav.goal) return false;
  for (let i = 0; i < 400 && G.nav.goal; i++) G.updatePlayer(0.016);
  return !G.nav.goal && Math.hypot(G.player.x - 300, G.player.y) < 12;
})());
check('nyíl lenyomása azonnal törli a koppintásos célt', (() => {
  G.navClear(); G.player.x = 0; G.player.y = 0;
  const s = G.worldToScreen(300, 0); G.handleTap(s[0], s[1]);
  G.keys.ArrowLeft = true; G.updatePlayer(0.016); G.keys.ArrowLeft = false;
  return !G.nav.goal;
})());
check('elakadás (1,5 mp alig mozdul) után a cél törlődik, a játékos nem megy a házba', (() => {
  const h = G.housesIn(0, 0, 3000)[0];
  G.navClear(); G.player.x = h.x - h.w / 2 - 14; G.player.y = h.y;
  G.navSet({ x: h.x + h.w / 2 + 60, y: h.y }, [{ x: h.x + h.w / 2 + 60, y: h.y }]);   // egyenesen a házon át
  for (let i = 0; i < 200 && G.nav.goal; i++) G.updatePlayer(0.016);
  return !G.nav.goal && !G.blockedAt(G.player.x, G.player.y, 4);
})());
check('távoli (> 3000 px) koppintás nem fagy le: egyenes cél lesz', (() => {
  G.navClear(); G.player.x = 0; G.player.y = 0;
  const s = G.worldToScreen(9000, 0); const t0 = Date.now(); G.handleTap(s[0], s[1]);
  return Date.now() - t0 < 500 && G.nav.goal && G.nav.pts.length === 1;
})());
check('házba lépéskor / járműre szálláskor a koppintásos cél törlődik', (() => {
  G.navClear(); G.player.x = 0; G.player.y = 0; G.navSet({ x: 50, y: 0 }, [{ x: 50, y: 0 }]);
  const h = G.housesIn(0, 0, 3000)[0]; G.enterHouse(h); const a = !G.nav.goal; G.leaveHouse();
  return a;
})());
```

- [ ] **Step 2: Futtasd, bukik.**

- [ ] **Step 3: Implementáció**
  - `screenToWorld`: a `worldToScreen` fordítottja: `p = (sx − W/2 + c.x, sy − H/2 + c.y)` ahol `c = iso(player.x, player.y)`, majd `wx = p.x/(2·ISO_X) + p.y/(2·ISO_Y)`, `wy = p.y/(2·ISO_Y) − p.x/(2·ISO_X)`.
  - `handleTap` városban: `goal = screenToWorld`; `clear = player.riding ? CLEAR_VEH : CLEAR_FOOT`; `pts = findPath(player.x, player.y, goal.x, goal.y, clear) || [goal]`; `navSet(goal, pts)`. Ha `player.inHouse` → Task 4 ága. Alvás/ülés közben (`inBed`, `sitting != null`) nem csinál semmit.
  - `navSet` nullázza az elakadás-mérőt (`refX/refY = aktuális pozíció, refT = 0`), `mark = 1`. A `mark` a gyűrű élettartama (csökken a rajzoláskor/frissítéskor; a gyűrű addig látszik, amíg van `goal`, utána 0,5 mp-ig halványodik).
  - `navStepFoot(dt)`: ha van `goal`, nincs lenyomott nyíl (`ArrowLeft/Right/Up/Down`) → különben `navClear()` és `null`; az első útpont ≤ 10 px (utolsónál ≤ 8 px) → eldobjuk; nincs több útpont → `navClear()`; az elakadás-mérő: `refT += dt`, ≥ 1,5 s-nál ha `hypot(pos − ref) < 20` → `navClear()`, különben ref frissítés.
  - `updatePlayer`: ha nincs nyíl és `navStepFoot` irányt ad, a mozgás ugyanúgy (`SPEED`, `player.a`, `collideHouses/Trees`), mint a nyilaknál. Az irányt világ-koordinátában számold (nem `screenToWorldDir`).
  - `navClear()` hívása: `enterHouse`, `leaveHouse`, és a `toggleVehicle` mindkét ágában (be- és kiszálláskor).
  - Bekötés (védetten, csak ha `canvas.addEventListener` függvény): `pointerdown` → jegyezd (x,y,t = `performance.now()`) a vászon `getBoundingClientRect()`-hez viszonyítva; számold az aktív érintéseket, 2+ érintés → az aktuális mozdulat nem koppintás; `pointerup` → ha `isTap` és nem többujjas, `handleTap`; `pointercancel` → eldob. Érintős módban az első `pointerdown` a Task 1-beli teljes képernyő-kérést is elindíthatja.
  - Gyűrű: `drawCity` végén, ha `nav.goal && !nav.indoor`: `worldToScreen(goal)` pontnál kis (kb. 14 px sugarú) elliptikus gyűrű (az izo miatt lapított), `time`-mal pulzáló.
  - Exportok: `screenToWorld, isTap, handleTap, navSet, navClear, navStepFoot, get nav()`.

- [ ] **Step 4: Futtasd** – `node --check game.js && node tests/smoke.test.js` → PASS (a régi tesztek is).

- [ ] **Step 5: Commit**

```bash
git add game.js tests/smoke.test.js
git commit -m "Koppintásos mozgás: screenToWorld, nav-cél, útvonalkövetés gyalog, gyűrű, bekötés"
```

---

### Task 4: Koppintás a belső szobában

**Files:**
- Modify: `game.js` (`handleTap`, `updateInterior`, `drawInterior`, exportok)
- Test: `tests/smoke.test.js`

**Interfaces:**
- Consumes: `nav`, `navSet`, `navClear`, `handleTap` (Task 3).
- Produces: a szobában a cél lapos koordináta: `nav.indoor === true`, `nav.goal = {x: ix, y: iy}`, `nav.pts = []`.

- [ ] **Step 1: Bukó tesztek**

```javascript
check('szobában koppintásra a játékos a falakon belüli pontra lép és megáll', (() => {
  G.navClear(); G.player.inHouse = null;
  const h = G.housesIn(0, 0, 3000).find(x => x.type === 'lakohaz'); G.enterHouse(h);
  const r = G.player.inHouse, ox = G.W / 2 - r.rw / 2, oy = G.H / 2 - r.rh / 2;
  G.handleTap(ox + r.rw / 2 + 40, oy + r.rh / 2 - 30);
  const ok = G.nav.indoor && G.nav.goal;
  for (let i = 0; i < 300 && G.nav.goal; i++) G.updateInterior(0.016);
  const arrived = !G.nav.goal && Math.hypot(G.player.ix - (r.rw / 2 + 40), G.player.iy - (r.rh / 2 - 30)) < 8;
  G.handleTap(ox - 500, oy - 500);                        // a szobán kívülre: a falra szorul
  const clamped = G.nav.goal && G.nav.goal.x >= 16 && G.nav.goal.y >= 16;
  G.navClear(); G.leaveHouse(); return ok && arrived && clamped;
})());
check('szobában ülve / alvás közben a koppintás nem csinál semmit', (() => {
  G.navClear(); const h = G.housesIn(0, 0, 3000).find(x => x.type === 'lakohaz'); G.enterHouse(h);
  G.player.sitting = 0; G.handleTap(G.W / 2, G.H / 2); const a = !G.nav.goal; G.player.sitting = null;
  G.player.inBed = true; G.handleTap(G.W / 2, G.H / 2); const b = !G.nav.goal; G.player.inBed = false;
  G.leaveHouse(); return a && b;
})());
```

- [ ] **Step 2: Futtasd, bukik.**

- [ ] **Step 3: Implementáció**
  - `handleTap` szoba-ága: `ox, oy` ugyanúgy, mint a `drawInterior`-ban (`W/2 − rw/2`, `H/2 − rh/2`); `goal = {x: clamp(sx − ox, 16, rw−16), y: clamp(sy − oy, 16, rh−16)}`; `navSet(goal, [], true)`.
  - `updateInterior`: ha nincs nyíl és `nav.indoor && nav.goal`: a (`ix, iy`)-ből a cél felé 180 px/s (a nyilakkal azonos sebesség); ≤ 6 px → `navClear()`; ugyanaz az elakadás-mérő nem kell (nincs akadály). A meglévő fal-szorítás marad. Nyíl lenyomása törli a célt.
  - `drawInterior` végén: ha `nav.indoor && nav.goal`, a gyűrű `(ox + goal.x, oy + goal.y)`-nál.

- [ ] **Step 4: Futtasd** – PASS.

- [ ] **Step 5: Commit**

```bash
git add game.js tests/smoke.test.js
git commit -m "Koppintásos mozgás a belső szobában (falakon belülre szorított cél)"
```

---

### Task 5: Járművezetés a koppintott pontig

**Files:**
- Modify: `game.js` (`updateDriving`, exportok)
- Test: `tests/smoke.test.js`

**Interfaces:**
- Consumes: `nav`, `navSet`, `navClear` (Task 3).
- Produces: `function navVehicleInput(v: {x,y,angle,speed,kind}, tx: number, ty: number, brakeDist: number): {fwd:number, turn:number}` – tiszta; `turn = +1/−1` a szögkülönbség előjele szerint (`v.angle` nő, ha `turn > 0`), `fwd = 1`, kivéve ha `brakeDist` alatt van a cél (→ `fwd = −1` ha `speed > 0`, különben 0) vagy a cél jóval a jármű mögött van (`|különbség| > 1,4 rad` és `speed > 200` → `fwd = −0,5`). A szögkülönbség −π..π-re normált.

- [ ] **Step 1: Bukó tesztek**

```javascript
check('navVehicleInput: előre gyorsít, a cél felé fordul, közel fékez', (() => {
  const v = { x: 0, y: 0, angle: 0, speed: 100, kind: 'auto' };
  const ahead = G.navVehicleInput(v, 400, 0, 50);
  const left = G.navVehicleInput(v, 0, -400, 50);          // negatív y felé: a szög csökken
  const right = G.navVehicleInput(v, 0, 400, 50);
  const near = G.navVehicleInput(v, 30, 0, 50);
  return ahead.fwd === 1 && Math.abs(ahead.turn) < 0.2 && left.turn < 0 && right.turn > 0 && near.fwd < 0;
})());
check('autóval koppintott pontig vezet, megérkezik és nem kerengi (15 s alatt kész)', (() => {
  G.navClear(); G.player.inHouse = null; G.player.riding = null;
  const v = G.vehiclesIn(0, 0, 900).find(q => q.kind === 'auto') || G.vehiclesIn(0, 0, 900)[0];
  v.speed = 0; v.angle = v.a; G.player.riding = v; G.player.x = v.x; G.player.y = v.y;
  const gx = v.x + Math.cos(v.angle) * 400 + Math.cos(v.angle + 1.2) * 120, gy = v.y + Math.sin(v.angle) * 400 + Math.sin(v.angle + 1.2) * 120;
  const s = G.worldToScreen(gx, gy); G.handleTap(s[0], s[1]);
  const had = !!G.nav.goal;
  for (let i = 0; i < 940 && G.nav.goal; i++) G.updateDriving(0.016);
  const done = !G.nav.goal && Math.hypot(v.x - gx, v.y - gy) < 80;
  G.player.riding = null; G.navClear(); return had && done;
})());
```

- [ ] **Step 2: Futtasd, bukik.**

- [ ] **Step 3: Implementáció**
  - `navVehicleInput` a fenti szabályokkal.
  - `updateDriving`: ha nincs lenyomott nyíl és van `nav.goal` (nem `indoor`): az első útpont ≤ 60 px (az utolsó ≤ 40 px) → eldobjuk; nincs több → `navClear()` (a súrlódás lassít tovább); különben `input = navVehicleInput(v, pt.x, pt.y, brakeDist)` ahol `brakeDist = speed²/(2·k.accel) + 30` ha az útpont az UTOLSÓ, különben 0 (köztes pontoknál nem fékez); az elakadás-mérő ugyanúgy (1,5 s, 20 px). Nyíl lenyomása törli a célt. A `handleTap` a járműnél `CLEAR_VEH`-et használ (Task 3).
  - Export: `navVehicleInput`.

- [ ] **Step 4: Futtasd** – `node --check game.js && node tests/smoke.test.js && node tests/server.test.js` → minden PASS.

- [ ] **Step 5: Commit**

```bash
git add game.js tests/smoke.test.js
git commit -m "Koppintásos vezetés: navVehicleInput, útpontkövetés járművel"
```

---

### Task 6: Dokumentáció, kiadás

**Files:**
- Create: `docs/adr/0016-erintos-bemenet-es-utkereses.md`
- Modify: `docs/adr/README.md`, `CHANGELOG.md`, `CLAUDE.md`

- [ ] **Step 1: ADR-0016** (a `docs/adr/template.md` szerint): kontextus (a játék csak billentyűs); döntés (koppintásos cél + E-gomb, A* rácson korláttal, `nav` állapot, DPR-vászon, a böngésző nagyítása engedélyezett); elvetett (joystick/D-pad; útkeresés nélküli egyenes mozgás; játékon belüli kameranagyítás → későbbi fázis); következmény (+ telefonon játszható, az asztali játék változatlan; − nincs valódi telefonos teszt, az útkeresés a koppintáskor számol, az E-gomb külön használat).
- [ ] **Step 2: `docs/adr/README.md`** táblázat: 0016, Elfogadva, 2026-12-18.
- [ ] **Step 3: `CHANGELOG.md`**: `## 0.15.0 – 2026-12-18`: telefonon játszható (koppintásos mozgás, útkeresés, E-gomb, tájolás-felirat, éles vászon); a billentyűs játék változatlan.
- [ ] **Step 4: `CLAUDE.md`**: a Vezérlők szakaszba az érintős vezérlés (koppintás = cél, E-gomb), a Felépítés/Látvány alá: `findPath`/`nav`/`screenToWorld`; a Tesztek szakasz változatlan.
- [ ] **Step 5: Teljes ellenőrzés**

```bash
node --check game.js && node --check server.js && node tests/smoke.test.js && node tests/server.test.js
```
Várt: minden PASS.

- [ ] **Step 6: Commit + push + CI**

```bash
git add -A
git -c user.name='szofi' -c user.email='szofi@localhost' commit -m "0.15.0: ADR-0016, CHANGELOG, CLAUDE.md (telefonon játszható)"
git push
gh run watch
```
Várt: a CI (teszt + publikálás) zöld; `curl -s https://voparin.github.io/cica-game/ | grep -c eBtn` ≥ 1.

- [ ] **Step 7: Cloud Run** – a Cloud Run példány is szolgálja ki a játékot, ezért a szerver-kiadás ugyanúgy frissíti. A kiadás előtt kérdezd meg a felhasználót (külső, élő szolgáltatás), jóváhagyással: `gcloud run deploy cica-game --source . --region europe-west1 --project cica-game --allow-unauthenticated --quiet`, majd `curl -s https://cica-game-666815233922.europe-west1.run.app/ | grep -c eBtn` ≥ 1 és `/status` válaszol.
- [ ] **Step 8: Kézi próba** (a felhasználó telefonján): fekvő tájolás, koppintás sétára (ház mögé is), járműre szállás E-gombbal és koppintásos vezetés, szobában koppintás, csippentéses nagyítás nem indít útra.

---

## Önellenőrzés

- Spec: koppintásos mozgás (3), jármű (5), szoba (4), E-gomb/oldal/DPR/tájolás/HUD (1), útkeresés (2), nagyítás engedélyezése (1: viewport + `touch-action: manipulation` + `isTap`), ADR/CHANGELOG/CLAUDE (6). Játékon belüli kameranagyítás szándékosan kimarad.
- Típusok/nevek: `findPath/blockedAt/lineClear` (2) → `handleTap/navSet/navStepFoot` (3) → `navVehicleInput` (5); `nav` mezői végig `goal, pts, indoor, refX, refY, refT, mark`.
