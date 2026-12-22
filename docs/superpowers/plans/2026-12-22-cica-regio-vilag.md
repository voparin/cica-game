# Cica game 0.16.0 – régió-alapú világ (városok, táj, kanyargós utak, táblák) – megvalósítási terv

> **Agenseknek:** KÖTELEZŐ AL-SKILL: `superpowers:subagent-driven-development` (ajánlott) vagy `superpowers:executing-plans`. A lépések `- [ ]` jelölésűek.

**Cél:** A rács-alapú világot régió-alapú világra cseréljük: városok saját utcákkal és sorokban álló, takarásmentes házakkal, köztük kanyargós, szélesebb utak és tiszta táj (mező, erdő, tó, hegy), táblákkal.

**Architektúra:** Új, tiszta (canvas nélküli) `world.js`: a teljes világgenerálás egy `World` globális objektumban (`regionAt` cache-elt régiókból: út-gráf, városok, házak, táj, fák, járműhelyek, táblák). Ez önállóan, Node-ban tesztelhető (`tests/world.test.js`) és a `game.js` mellé töltődik. A `game.js` a rajzot, ütközést, útkeresőt és a játékot adja; egy integrációs lépésben (7.) cseréljük át a rács-alapú generátorokat a `World`-re.

**Tech:** Vanilla JS, Canvas 2D, Node 22 tesztek, függőség nélkül.

**Spec:** `docs/superpowers/specs/2026-12-22-cica-regio-vilag-design.md`

## Global Constraints

- Nincs build lépés, nincs függőség. Kód- és UI-szöveg magyarul; minden felirat kiírt, rövidítés nélküli.
- Az építés közben minden lépés végén zöld a teljes teszt (`node --check game.js world.js server.js && node tests/world.test.js && node tests/smoke.test.js && node tests/server.test.js`). Az 1.–6. lépés csak új fájlt/tesztet ad (a játék változatlan); az átállás a 7. lépésben van.
- Állandók (mind a `World.C`-ben, exportálva, hangolhatók): `REGION = 1800`; csomópont-eltolás `u ∈ [0,3; 0,7]` (x és y külön); páros `(rx+ry)` régió mindig város, páratlan 15%; város sugara 380–520; út-bevezető hossza = a város sugara; keleti él mindig, déli él 60%; Bézier vezérpont-eltolás ≤ 0,25·hossz; útmintavétel 40 px; országút szélesség 110–170, városi utca 104; E–W utca-távolság 300–380; telek szélesség 80–170 (speciális 120–170), térköz 20–70; tó sugár 220–420 (2–3 kör); hegy 3–6 csúcs, sugár 70–150, 450 px körzetben; erdő sugár 500–700, fák 70–90 px-es rácson; táj-folt legfeljebb 700 px sugarú; régió-cache legfeljebb 96 régió.
- A házak mindig tengelyhez igazítva, az ajtó a déli (előlapi) falon, a `door = { x: cx, y: cy + h/2 + 16 }` marad; a ház alakja (`x,y,w,h,door,seed,type,wall,roof,roofType,height`) és a `houseType`/palettik változatlanok (átkerülnek a `world.js`-be).
- A játékos sebességét a táblák nem korlátozzák. Szerver-protokoll: csak a `drop` kap `w` mezőt (9. lépés).
- Commit: `git -c user.name='szofi' -c user.email='szofi@localhost' commit`, magyar üzenettel.

## A `World` felület (minden lépés ezt használja)

| Függvény | Visszatérés |
|---|---|
| `regionOf(x,y)` | `{rx, ry}` (`Math.floor(x/REGION)`) |
| `regionAt(rx,ry)` | `{rx,ry,type:'varos'\|'erdo'\|'to'\|'hegy'\|'mezo', node:{x,y}, town:null\|{r,name,...}}` |
| `roadsNear(cx,cy,r)` | `[{id, kind:'ut'\|'utca', w, pts:[{x,y}...]}]` |
| `roadDist(x,y)` / `onRoad(x,y)` | `{d, road}` legközelebbi középvonal-távolság / `d <= w/2` |
| `housesIn(cx,cy,r)` | házak (a mostani alak + `town:{rx,ry}`) |
| `treesIn(cx,cy,r)` | `[{x,y,r,big}]` |
| `terrainIn(cx,cy,r)` | `{lakes:[{x,y,r}], peaks:[{x,y,r,h}], woods:[{x,y,r}], fields:[{x,y,w,h}]}` |
| `circlesIn(cx,cy,r)` | akadály-körök `[{x,y,r,kind:'to'\|'hegy'}]` |
| `vehicleSlotsIn(cx,cy,r)` | `[{id,x,y,a,kind:'auto'\|'lo',color}]` |
| `signsIn(cx,cy,r)` | `[{kind:'telepules'\|'seb'\|'vege', x, y, text}]` |
| `townAt(x,y)` | a várokorongban lévő város `{rx,ry,name,r,x,y}` vagy `null` |
| `spawnPoint()` | `{x,y}` szabad pont a (0,0) város főutcáján |
| `coversDoor(o,h)` | igaz, ha az `o` ház vetített sziluettje metszi a `h` ház ajtó-téglalapját |
| `hash32, rand01` | a mostani függvények (azonos kimenettel) |

## Review Focus

- Negatív régió-koordináták és régióhatárok: determinizmus, nincs varrat (út, ház, folt folytonos a határon át).
- A kezdőpont és a járművek a világváltás után szabad pontra kerülnek; a régi helyi mentések (`szofi.vehicles`, `cica.items`) nem hatnak.
- Útkeresés tavak, hegyek és erdők körül; túl távoli koppintás nem fagyaszt.
- Régi kliens `drop`-ja (mező nélkül) és régi alakú tárgylista a szerveren eldobódik; online másik játékos régi koordinátán nem összeomlást okoz.
- A régió-cache korlátos marad nagy távolság bejárásakor (memória).

---

### Task 1: `world.js` váz, csomagolás, tesztfutó

**Files:**
- Create: `world.js`, `tests/world.test.js`
- Modify: `index.html`, `game.js` (a `hash32`/`rand01` a `World`-ből), `server.js:11` (`FILES`), `Dockerfile`, `.github/workflows/deploy.yml`, `tests/smoke.test.js` (a `world.js` betöltése a `game.js` előtt), `tests/server.test.js`

**Interfaces:**
- Produces: `World` (globális; Node-ban `module.exports`), `World.C` (állandók), `World.hash32`, `World.rand01`; a `tests/world.test.js` `check(name, cond)` mintával, kilépési kód a hibákból.

- [ ] **Step 1: Bukó tesztek.** `tests/world.test.js`: `check('World.hash32 stabil és a régi értékkel egyezik', World.hash32(3,7) === <a mostani game.js értéke>)` (az értéket futtatással olvasd le a régi képletből); `check('World.C.REGION === 1800')`. `tests/server.test.js`: `/world.js` 200 és tartalmazza `hash32`. `tests/smoke.test.js`: a `world.js` betöltődik (`global.World`), a `G.hash32(3,7) === World.hash32(3,7)`.
- [ ] **Step 2: Futtasd, bukik** (`Cannot find module '../world.js'`).
- [ ] **Step 3: Implementáció.** `world.js` (klasszikus script, `'use strict'`, IIFE): `hash32`/`rand01` a `game.js`-ből átemelve szó szerint; `const World = {hash32, rand01, C:{...a Global Constraints állandói}}`; `globalThis.World = World; if (typeof module !== 'undefined') module.exports = World;`. A `game.js`-ben a `hash32`/`rand01` definíciói helyett `const { hash32, rand01 } = World;`. `index.html`: `<script src="world.js"></script>` a `game.js` előtt. `server.js` `FILES`: `'/world.js': 'world.js'`. `Dockerfile`: `COPY server.js index.html world.js game.js ./`. `deploy.yml`: `node --check world.js` + `node tests/world.test.js` a tesztlépésben; publikálásnál `cp index.html world.js game.js _site/` és a cache-bust `sed` mindkét scriptre (`world.js?v=…` és `game.js?v=…`, mindkét `grep -q`). A smoke-teszt az `eval(src)` előtt `eval`-lal betölti a `world.js`-t (`global.World` beállítódik a fájlban, nem kell más).
- [ ] **Step 4: Futtasd** – a fenti teljes tesztparancs (+ `node tests/world.test.js`) → minden PASS.
- [ ] **Step 5: Mérés (nincs commit-feltétel):** a régi `buildDrawList()` átlagidejét Node-ban (30 hívás, a játékos a (0,0)-ban) írd a ledgerbe „Baseline"-ként; a 8. lépés ennél nem lehet lassabb.
- [ ] **Step 6: Commit** – `"Világ: world.js váz, csomagolás (index, Docker, CI, szerver), tesztfutó"`.

---

### Task 2: Régiók – típus, csomópont, cache

**Files:** Modify `world.js`; Test `tests/world.test.js`

**Interfaces:**
- Produces: `World.regionOf(x,y)`, `World.regionAt(rx,ry)` (alak a táblázatban; a `town` ebben a lépésben `{r, name:''}` – a nevet a 6. lépés adja, a házakat a 4.), `World.townAt(x,y)`, a belső `regionCache` (LRU, `C.CACHE = 96`).

- [ ] **Step 1: Bukó tesztek** (a mintán `rx,ry ∈ [-3,3]`, azaz 49 régió, negatívokkal):

```javascript
const SAMPLE = []; for (let rx = -3; rx <= 3; rx++) for (let ry = -3; ry <= 3; ry++) SAMPLE.push([rx, ry]);
check('regionAt determinista', SAMPLE.every(([a, b]) => JSON.stringify(World.regionAt(a, b)) === JSON.stringify(World.regionAt(a, b))));
check('a csomópont a régión belül van, u ∈ [0,3;0,7]', SAMPLE.every(([a, b]) => { const n = World.regionAt(a, b).node, u = (n.x - a * 1800) / 1800, v = (n.y - b * 1800) / 1800; return u >= 0.3 && u <= 0.7 && v >= 0.3 && v <= 0.7; }));
check('páros (rx+ry) régió mindig város, a (0,0) is', SAMPLE.every(([a, b]) => ((a + b) % 2 !== 0) || World.regionAt(a, b).type === 'varos') && World.regionAt(0, 0).type === 'varos');
check('sorban/oszlopban nincs két szomszédos nem-város', SAMPLE.every(([a, b]) => World.regionAt(a, b).type === 'varos' || (World.regionAt(a + 1, b).type === 'varos' && World.regionAt(a, b + 1).type === 'varos')));
check('a városarány 45–70% egy nagy mintán', (() => { let t = 0, n = 0; for (let a = -20; a <= 20; a++) for (let b = -20; b <= 20; b++) { n++; if (World.regionAt(a, b).type === 'varos') t++; } return t / n > 0.45 && t / n < 0.7; })());
check('két szomszéd csomópont ≥ 0,6·REGION távol', SAMPLE.every(([a, b]) => { const p = World.regionAt(a, b).node, q = World.regionAt(a + 1, b).node; return Math.hypot(p.x - q.x, p.y - q.y) >= 0.6 * 1800 - 1; }));
check('townAt a város korongjában a várost adja, a tájon null', (() => { const r = World.regionAt(0, 0); return World.townAt(r.node.x, r.node.y).rx === 0 && World.townAt(r.node.x + 5000, r.node.y) === null; })());
check('a cache korlátos (sok régió bejárása után ≤ 96)', (() => { for (let a = 0; a < 200; a++) World.regionAt(a, a); return World.cacheSize() <= 96; })());
```
- [ ] **Step 2: Futtasd, bukik.**
- [ ] **Step 3: Implementáció.** `regionAt` csak `hash32/rand01`-ből (negatív egészekkel is), `type` a páratlan régióknál: 15% város, különben `erdo/to/hegy/mezo` (hash); `World.cacheSize()` exportálva; `townAt` a legközelebbi régió-csomópont korongját nézi (a szomszéd régiók koronga is átnyúlhat).
- [ ] **Step 4: Futtasd** – PASS. **Step 5: Commit** – `"Világ: régiók (típus, csomópont, LRU-cache)"`.

---

### Task 3: Út-gráf és kanyargós utak

**Files:** Modify `world.js`; Test `tests/world.test.js`

**Interfaces:**
- Consumes: `regionAt` (2. lépés).
- Produces: `World.roadsNear(cx,cy,r)`, `World.roadDist(x,y)`, `World.onRoad(x,y)`; út `id`: `e_<rx>_<ry>` (keleti él), `s_<rx>_<ry>` (déli él); `kind:'ut'`, `w` a 110–170 tartományban, `pts` ≤ 40 px lépéssel.

- [ ] **Step 1: Bukó tesztek** (a mintán):
  - minden keleti él létezik; a déli él kb. 60% (nagy mintán 50–70%);
  - az él végpontjai a két régió csomópontjai (`pts[0]` = A csomópont, utolsó = B csomópont, ±1 px), és a szomszédból lekérdezve **ugyanaz** az út (`roadsNear` a két végpont körül ugyanazt az `id`-t adja azonos `pts`-szel);
  - a bevezető: az első és utolsó `city.r` hosszú szakasz tengelyirányú (keleti él: `y` állandó; déli él: `x` állandó), ahol `r` a régió város-sugara (nem-város régióban is a számított `C.LEAD`);
  - folytonosság: két szomszédos `pts` távolsága ≤ 45 px; a törésszög két egymás utáni szakasz között ≤ 25°;
  - a szélesség 110–170, determinista;
  - `onRoad(csomópont)` igaz; `onRoad(csomópont + (0, 600))` a tájon hamis (a mintán található ilyen pont); `roadDist(x,y).d` ≥ 0.
- [ ] **Step 2: Futtasd, bukik.**
- [ ] **Step 3: Implementáció.** Az él a két végpont régiójától függ; alak: `A → A+lead → Bézier(P1,P2) → B−lead → B` ahol `P1 = A+lead + dir·0,35L + merőleges·o1`, `P2` hasonlóan, `o1,o2 ∈ ±0,25L` hash-ből; a törésszög-korlátot a bevezető→Bézier csatlakozásnál a vezérpontok tengelyirányú tangense adja (ellenőrzi a teszt). `roadsNear` az érintett régiók (±2) éleit gyűjti a cache-ből. `roadDist`: szakaszonkénti pont–szakasz távolság.
- [ ] **Step 4: Futtasd** – PASS. **Step 5: Commit** – `"Világ: út-gráf, kanyargós utak (bevezető + Bézier), roadDist/onRoad"`.

---

### Task 4: Városok, utcák, házak, takarás-szabály

**Files:** Modify `world.js` (itt költözik át a `houseType`, `HOUSE_TYPES`, `HOUSE_WALLS`, `HOUSE_ROOFS`, `ROOF_TYPES`, `SPECIAL_WALLS`, és a ház-mérethatár-képletek); Test `tests/world.test.js`

**Interfaces:**
- Consumes: `regionAt`, `roadsNear`, `roadDist` (2.–3.).
- Produces: `World.housesIn(cx,cy,r)`, `World.coversDoor(o,h)`, a város utcái `roadsNear`-ben `kind:'utca'`, `w:104`, id `u_<rx>_<ry>_<n>`; `World.houseType`, a paletták.

- [ ] **Step 1: Bukó tesztek** (a 7×7 mintán, `housesIn(900, 900, 6500)`):
  - `coversDoor` egységteszt: két kézzel megadott ház (az egyik közvetlenül a másik ajtaja előtt, magas) → igaz; elég távol → hamis; a sorrend számít (a távolabbi nem takar);
  - egyetlen ház pár sem takar: `for o, h: !coversDoor(o,h)` (a **teljes** halmazon);
  - a házak nem fedik egymást (téglalap-metszés + 10 px térköz);
  - egyik ház sem esik út folyosójába (`roadDist` a ház négy sarkán és közepén `> w_út/2 + 8`, a saját utcát kivéve, ami ≥ az előlap + 24 px);
  - az ajtó pontja szabad (nem házon belül) és ≤ 90 px-re van valamely utcától;
  - a házak a városkorongon belül vannak; van speciális ház a központ körül (a mintán ≥ 1 iskola/bolt/étterem/iroda/gyár) és lakóház kívül;
  - determinizmus; a ház alakja a régi mezőkkel egyezik (`x,y,w,h,door,seed,type,wall,roof,roofType,height`).
- [ ] **Step 2: Futtasd, bukik.**
- [ ] **Step 3: Implementáció.** Város: utcák a Global Constraints szerint (főutca a csomópont y-vonalán a bevezetők között; 1–2 párhuzamos E–W utca `±SP`; 1–3 N–S kereszt-utca, a csomópont x-vonalára kényszerítve, ha függőleges út csatlakozik); házsor minden E–W utca **északi** oldalán: a telkek balról jobbra (szélesség/térköz hash-ből, a speciális a központ felé gyakoribb), az előlap az utca szélétől ~40 px-re (`front = streetY − 52 − 40`), `cy = front − h/2`. Elfogadási szabály telkenként: a telek négyszöge (+12 px) nem metszi egy út folyosóját (a saját utca kivételével), nincs a kereszt-utcák sávjában, a városkorongon belül van; **a `coversDoor` minden már elfogadott házzal mindkét irányban hamis**; ha az első magasság sért, próbáld a legkisebb magassággal (lakóház 34, speciális 70), ha az is, a telek üres. A `coversDoor`: az `o` konvex burka = alapterület négy sarka `z=0` és `z=o.height` iso-vetítésben (`ISO_X=0,5`, `ISO_Y=0,25`, a `game.js`-sel egyező; külön teszt: `World.ISO_X === 0.5`), az ajtó téglalapja = vetített alappont körül `[−22,+22] × [−56,0]` képernyő-pixel; igaz, ha a burok és a téglalap metszi egymást **és** `o.x+o.y > h.x+h.y`.
- [ ] **Step 4: Futtasd** – PASS. **Step 5: Commit** – `"Világ: városok (utcák, sorházak), takarás-szabály (coversDoor), paletták átemelve"`.

---

### Task 5: Táj és fák

**Files:** Modify `world.js`; Test `tests/world.test.js`

**Interfaces:**
- Consumes: 2.–4. lépés.
- Produces: `World.terrainIn`, `World.circlesIn`, `World.treesIn`.

- [ ] **Step 1: Bukó tesztek** (7×7 minta):
  - egyetlen tó-kör, hegycsúcs-kör, erdőkorong, mezőtéglalap sem metszi egy út folyosóját (`roadDist` a kör középpontján `> w/2 + r`; téglalapnál a négy sarkon és a középponton `> w/2`) és nem metszi egy város korongját (`+100`);
  - a tó/hegy akadály-körökben nincs ház és nincs fa; fa nincs úton, házon, ház ajtajától 46 px-en belül, tóban, hegyben;
  - szomszédos régiók foltjai nem fedik egymást, ha eltérő rangúak (rangsor `to > hegy > erdo > mezo`; azonos rangnál a kisebb `(rx,ry)` marad);
  - a tó 2–3 körből áll, sugár 220–420; a hegy 3–6 csúcs 70–150 sugárral és `h` magassággal; az erdő sugara 500–700, a fák az erdőkorongon belül, ≥ 60 px távolságban egymástól;
  - van a mintán legalább egy-egy tó, hegy, erdő és mező régió; ha egy jelöltnek nem jut hely, a régió `mezo` (teszt: nincs `type:'to'` régió tó-kör nélkül);
  - kerti fák: a városokban a házsorok mögött (a ház északi oldalán) vannak, ajtó elé nem esnek.
- [ ] **Step 2: Futtasd, bukik.**
- [ ] **Step 3: Implementáció.** Sorrend: út, város, majd táj. A folt középpontja a saját régióján belül; legfeljebb 6 jelölt hash-ből; érvényes, ha az **összes** út folyosójától és az összes városkorongtól ≥ sugár + 40 távol van; ütközés a szomszéd **jelölt** foltokkal rang szerint (nem a végleges érvényesekkel – nincs körkörös függés); ha elvész, a régió `mezo`. A cache a ±2 régió útjait és a ±1 régió jelöltjeit használja; ha a teszt ennél nagyobb hatást mutat, a sugarat bővítsd. `treesIn`: erdő-fák (rács + eltolás, az utak, házak, tavak kihagyásával), szórt fák a mezőn, kerti fák; `treeBlocksDoor` szabály marad (46 px). `circlesIn`: tó- és hegykörök.
- [ ] **Step 4: Futtasd** – PASS. **Step 5: Commit** – `"Világ: táj (tó, hegy, erdő, mező), fák, akadály-körök"`.

---

### Task 6: Járműhelyek, kezdőpont, városnevek, táblák

**Files:** Modify `world.js`; Test `tests/world.test.js`

**Interfaces:**
- Consumes: 2.–5. lépés.
- Produces: `World.vehicleSlotsIn`, `World.spawnPoint`, `World.signsIn`, `regionAt(...).town.name`.

- [ ] **Step 1: Bukó tesztek:**
  - városnevek: `/^[A-ZÁÉÍÓÖŐÚÜŰ][a-záéíóöőúüű]{4,}$/`, nem üres; szomszédos (Chebyshev ≤ 1) városok nevei különböznek (**szerkezeti**: előtag-index = `(5·rx + 3·ry) mod 16`, utótag hash-ből; teszt a 7×7 mintán és külön a 16 különböző előtag);
  - minden városnak pontosan egy `telepules` tábla jár **bejáratonként** (a város korongját metsző minden úthoz), a szöveg a város neve; a mellette lévő `seb` tábla szövege `'30'`; kijárati `vege` tábla; a táblák az út szélétől 8–30 px-re, nem úton, nem házban, nem tóban;
  - járművek: élenként 0–2; `x,y` az úton (`onRoad`), nem házban/tóban/hegyben; `a` az út érintője ±0 (a járműcsúcs az út irányába áll); `id` egyedi `v_<él>_<i>`; a `kind` `auto`/`lo`, a szín a régi konvenció szerint (`#d42020` autó, `#8a5a2b` ló);
  - `spawnPoint()`: a (0,0) város főutcáján (`onRoad`), szabad, nem házban/tóban; determinista.
- [ ] **Step 2: Futtasd, bukik.**
- [ ] **Step 3: Implementáció.** Városnevek: 16 előtag (`Alma, Cica, Hegy, Tó, Mező, Erdő, Kis, Nagy, Rét, Szél, Nap, Hold, Fenyő, Szilva, Tölgy, Bodza` – az elírás-ellenőrzést a teszt végzi) + 12 utótag (`falva, város, hely, kert, völgy, telek, mező, liget, domb, part, vár, major`); a kis-/nagybetűs forma a tesztet teljesíti (`Almafalva`, `Cicavölgy`). Táblák az út-bevezetőn a városkorong sugarának metszéspontjánál. A `signsIn` és a járműhelyek az ±1 régió útjaiból számolnak.
- [ ] **Step 4: Futtasd** – PASS. **Step 5: Commit** – `"Világ: járműhelyek az úton, kezdőpont, városnevek, táblák"`.

---

### Task 7: Átállás – a `game.js` a `World`-re épül

**Files:** Modify `game.js` (ütközés, útkereső-akadályok, járművek, kezdőpont, mentési kulcsok, régi generátorok törlése), `tests/smoke.test.js`

**Interfaces:**
- Consumes: a teljes `World` felület.
- Produces: `game.js`-ben: `housesIn/treesIn/vehiclesIn/onRoad` a `World`-re delegálva (azonos alak); `collectObstacles` + `isBlocked` a `World.circlesIn`-nel bővítve (`o.circles`); `collideTerrain(p, pad)` (körök kitolása, mint `collideTrees`), a mozgás- és járműfizikai helyeken a `collideTrees` mellett hívva; `G.spawnPoint()`; `VIEW_PAD = 600` a `ROAD_SPACING` helyett a rajztávolság-számításban; a mozgatott járművek új kulcsa `cica.vehicles2`; a helyi tárgyaké `cica.items2`.

- [ ] **Step 1: Bukó (új) tesztek** a `smoke.test.js`-ben:
  - a játékos indulása a `World.spawnPoint()` (nem (0,0)); `blockedAt(spawn, 12)` hamis;
  - gyalogos tóba nem tud sétálni: egy tó-kör szélére állítva, a közepe felé mozogva `hypot(player − kör) >= r` marad;
  - jármű hegyen át nem hajt; az útkereső (`findPath`) tavat megkerülő utat ad (egy kiválasztott tó két oldala között), a lépés-szakaszok `lineClear`-ek;
  - mozgatott jármű mentése az új kulccsal, a régi `szofi.vehicles` kulcs tartalma figyelmen kívül marad;
  - a `vehiclesIn` a `movedVehicles`-t is visszaadja (a régi viselkedés), a világjárművek az úton;
  - `G.onRoad` a spawn pontnál igaz.
- [ ] **Step 2: Futtasd, bukik.**
- [ ] **Step 3: Implementáció.** Töröld a rács-generátorokat (`nearestRoad`, `onRoad`-rács, `housesInBlock`, `treesInBlock`, `vehiclesInCell`, `HOUSE_MARGIN`, a paletták duplikátumai – a `G` exportok a `World`-re mutatnak, így a név marad). A **régi rács-alapú tesztek** (`ROAD_SPACING`, `nearestRoad`, „az út kétszer szélesebb", tömb-szintű ház/fa/jármű tesztek, `G.housesIn(0,0,…)[0]`-ra épülők) cseréld a `World`-invariánsokra vagy a `spawnPoint`/`townAt`-ra épülő helyzetekre; a világtól független tesztek (szoba, tárgy, koppintás, jármű-fizika, hálózat) maradnak, csak a (0,0) kiindulópontokat cseréld `G.spawnPoint()`-ra. A `nearestDoor`, `enterHouse` változatlanok.
- [ ] **Step 4: Futtasd** a teljes tesztparancsot → PASS.
- [ ] **Step 5: Commit** – `"A game.js a World-re épül: ütközés (tó/hegy), útkereső-akadályok, kezdőpont, új mentési kulcsok"`.

---

### Task 8: Rajz – talaj, görbe utak, táj, táblák, teljesítmény

**Files:** Modify `game.js` (`drawStreets` → `drawGround`/`drawRoads`/`drawTerrain`, `buildDrawList`, `drawCity`), `tests/smoke.test.js`

**Interfaces:**
- Consumes: `World.roadsNear`, `terrainIn`, `signsIn`, `townAt`, `treesIn`.
- Produces: `drawGround()` (zöld alap + erdőkorongok + mezők, barázdás), `drawRoads()` (a `pts` mentén 40 px-es sávok `fillIsoPoly`-val, szaggatott középvonal ≥ 120 px szélességnél, utcák világosabb színnel), `drawLakes()` (kör → izo-sokszög, part-gyűrűvel), a rajzlistában új típusok: `'hegy'` (izo-kúp, a csúcs `h` magassággal) és `'tabla'` (oszlop + téglalap-tábla a felirattal: településtábla kék-fehér + név, sebességkorlátozó piros szegélyű kör `30`, `vege` áthúzott kör); a `buildDrawList` látótávolsága `VIEW_PAD`-ből számolt.

- [ ] **Step 1: Bukó tesztek:** `drawGround/drawRoads/drawLakes/drawSign` léteznek és nem dobnak (a spawn körül és egy tó mellett, ahol `terrainIn` tavat ad); `buildDrawList()` tartalmaz `'hegy'`/`'tabla'` elemet, ha van a látótérben (a játékost egy hegy mellé állítva); a depth-sorrend nem sérül (a rajzlista kulcs szerint rendezett); **teljesítmény:** 30 egymást követő `buildDrawList()` + `drawGround/drawRoads` a játékos mozgatásával átlagosan ≤ 6 ms és nem lassabb az 1. lépés baseline-jánál (a ledger szerint); a cache nem nő 96 fölé.
- [ ] **Step 2: Futtasd, bukik.**
- [ ] **Step 3: Implementáció** (a `drawCity` sorrendje: talaj → tavak → utak → rajzlista). A hegy és a tábla a rajzlistába kerül (CLAUDE.md szabály). A kameratávolság `R` változatlan képlet, a lábrész `VIEW_PAD`. A HUD-hoz: ha a játékos egy város korongjában van, a bal felső sarokban a város neve (kiírva).
- [ ] **Step 4: Futtasd** – PASS. **Step 5: Commit** – `"Rajz: zöld talaj, görbe utak, tavak, hegyek, táblák, városnév a HUD-on"`.

---

### Task 9: Szerver – világverzió

**Files:** Modify `server.js` (`drop` kezelés, tárgylista mentés/betöltés), `game.js` (`buildDrop` + `w`), `tests/server.test.js`, `tests/smoke.test.js`

**Interfaces:**
- Produces: `WORLD_VERSION = 2` a `server.js`-ben és a `game.js`-ben; a `drop` üzenet `{t:'drop', name, x, y, w:2}`; a szerver a tárgylistát `{"v":2,"list":[…]}` alakban menti.

- [ ] **Step 1: Bukó tesztek:** `tests/server.test.js`: `w` nélküli `drop` és `w:1` `drop` nem kerül a listába; `w:2` igen; régi alakú (tömb) mentett lista betöltéskor eldobódik (üres lista), `{v:2,list:[…]}` megmarad; újraindítás után a `{v:2}` lista visszatölt. `tests/smoke.test.js`: `G.buildDrop('maci',1,2).w === 2`.
- [ ] **Step 2: Futtasd, bukik.**
- [ ] **Step 3: Implementáció.** A mentés/betöltés a meglévő `getItems/setItems` JSON-string fölött: betöltéskor `Array.isArray` → eldob; objektum és `v === 2` → `list`. A `drop` ága `msg.w === WORLD_VERSION`-t kér.
- [ ] **Step 4: Futtasd** a teljes tesztparancsot → PASS. **Step 5: Commit** – `"Szerver: világverzió (drop w:2, {v:2} tárgylista)"`.

---

### Task 10: Dokumentáció és kiadás

**Files:** Create `docs/adr/0017-regio-alapu-vilag.md`; Modify `docs/adr/README.md`, `CHANGELOG.md`, `CLAUDE.md`

- [ ] **Step 1: ADR-0017** (a `docs/adr/template.md` szerint): kontextus (rács → világ), döntés (régiók, út-gráf, városok, táj, `world.js`, takarás-szabály, szerkezeti rövid-út garancia, világverzió), elvetett (zónák a rácson; elforgatott házak; önjáró forgalom később), következmény (régi tárgyak/járműmentések érvénytelenek; a régi rács-tesztek lecserélve; nagy hatókör).
- [ ] **Step 2: README-sor, CHANGELOG `## 0.16.0 – <dátum>`** (városok, táj, kanyargós utak, táblák; a házak nem takarják egymást; régi mentések nem érvényesek), **CLAUDE.md**: felépítés-táblázat (`world.js`, `tests/world.test.js`), a „Látvány" és „Hálózati protokoll" szakasz (`drop.w`), a tesztparancs.
- [ ] **Step 3: Teljes ellenőrzés:** `node --check game.js world.js server.js && node tests/world.test.js && node tests/smoke.test.js && node tests/server.test.js` → minden PASS.
- [ ] **Step 4: Commit + push + CI** (`git push`, `gh run watch`; majd `curl` az élő oldalra: `world.js` 200 és a `World`-t tartalmazza).
- [ ] **Step 5: Cloud Run** – **csak a felhasználó jóváhagyásával és a `gcloud auth login` után**: `gcloud run deploy cica-game --source . --region europe-west1 --project cica-game --allow-unauthenticated --quiet`; ellenőrzés: a `/world.js` 200 a Cloud Run címén és `/status` válaszol. Addig a szerver régi változata fut (a régi kliens működik, az új kliens `drop`-ját a régi szerver `w` nélkül is fogadja – ezért a szerver-kiadásig a megosztott letett tárgyak az új világban zavarosak lehetnek; ezt a kiadási jegyzet említi).
- [ ] **Step 6: Kézi próba** a felhasználó gépén/telefonján: kiindulás a városban, kiautózás a tájra, városba érés táblával, ház ajtajai, tavak/hegyek kerülése.

---

## Önellenőrzés

- Spec-lefedés: régió-modell (2), utak (3), város + takarás-szabály (4), táj + fák (5), járművek + kezdőpont + nevek + táblák (6), integráció + ütközés + útkereső + mentések (7), rajz + teljesítmény (8), szerver-verzió (9), dokumentáció + kiadás (10), csomagolás (1).
- Nevek: `World.*` a táblázat szerint végig; `circlesIn` (5) → `collectObstacles` (7); `signsIn` (6) → `drawSign`/rajzlista (8); `spawnPoint` (6) → `G.spawnPoint` (7).
- Arány: a terv a specnél hosszabb, mert a lépések tesztleírásokat tartalmaznak; kódtörzs csak a nem triviális mintákban van.
