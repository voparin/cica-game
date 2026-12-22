# Speciális házak, lányos autótípusok, forgalom – megvalósítási terv

> **Ügynököknek:** superpowers:subagent-driven-development, feladatonként. Lépések: `- [ ]`.

**Cél:** (1) minden településen ≥ 3 speciális ház, (2) öt lányos autómodell, (3) tömör, szabálykövető forgalom.
**Felépítés:** `world.js` (háztípus-garancia, autómodell/szín a járműhelyeken), `traffic.js` (új, tiszta szimuláció), `game.js` (modell-sprite-ok, forgalom integrációja), `server.js` (új `model` mező).
**Technológia:** vanília JS, Canvas 2D, Node-os tesztek (függőség nélkül).
**Spec:** docs/superpowers/specs/2026-12-22-forgalom-autotipusok-design.md

## Global Constraints
- Magyar kommentek/commit-üzenetek; commit: `git -c user.name='szofi' -c user.email='szofi@localhost' commit`; macOS: nincs sima `sed -i`.
- `world.js`: nincs `Math.random`/`Date`; megosztott World-objektumokat nem módosítunk.
- Visszafelé kompatibilis: hiányzó `model` → kabrió; a `WORLD_VERSION` nem változik, ha a mentett adat alakja nem; a `kind:'lo'` ló változatlan.
- `VEH_BODY`, ütközés, útkereső, az ajtó-takarás szabálya változatlan; a meglévő világ-invariánsok tesztjei zöldek.
- Teljes suite zöld: `node --check game.js && node --check world.js && node --check traffic.js && node --check server.js && node tests/world.test.js && node tests/traffic.test.js && node tests/smoke.test.js && node tests/server.test.js`. (A `traffic.test.js` és a `node --check traffic.js` a 4. feladattól létezik.)
- Teljesítmény: smoke ≤ 6 ms / 4K ≤ 10 ms / drawCity 4K ≤ 30 ms.

## Review Focus
- A forgalmi autó soha nem megy át lámpán pirosnál, és nem áll meg „örökre" (a zöldnél elindul; holtpont nincs, ha két autó egymásra vár).
- Nem jelenik meg autó a játékos nézetében (pop-in), nem lesz belőlük korlátlan sok; az út szélén parkoló autók és a forgalom nem fedik egymást (a parkolók is akadályok).
- A játékos autója/gyalog sosem ragad be egy forgalmi autóba (kitolás működik, nem rezeg).
- Az ajtó-takarás és a világ-invariánsok a speciális házak átosztása után is érvényesek; a településeken tényleg ≥ 3 speciális ház van (kis településen mind speciális).
- A hálózaton a `model` átmegy, a régi kliens/szerver nem dől el hiányzó mezőtől.

---

### Task 1: Legalább 3 speciális ház településenként (world.js)

**Files:** Modify `world.js`; Test `tests/world.test.js`.

**Interfaces:** Produces: ugyanaz a `World.housesIn` / `houseType(seed)` API, de a házak `type` mezőjét a településen belüli kiosztás adja: minden településen legalább `min(3, házak száma)` speciális (nem `lakohaz`) ház, a típusok szórva (nem mind ugyanaz, ha ≥ 3 van). A kiosztás determinisztikus a településből+seedből; a ház `seed`-je, mérete, ajtaja nem változik (csak a `type`, és a típusfüggő mezők: `wall`, `roofType`, `height`). A `houseType(seed)` exportja megmarad (a régi viselkedés a garancia nélküli alapkiosztás).

- [ ] **Step 1: Failing tests:** "minden településen legalább 3 speciális ház van (ha ≥ 3 háza van; különben mind speciális)" ±12 régión át, a (0,0) városra is; "a garantált speciális házaknál is a típusok szórtak (≥ 2 különböző típus, ha ≥ 3 speciális van)"; "a kiosztás determinisztikus (kétszer ugyanaz)"; a meglévő ajtó-takarás világtesztek zöldek maradnak.
- [ ] **Step 2:** `node tests/world.test.js` — Expected: az új tesztek FAIL.
- [ ] **Step 3:** Implementáld a településenkénti kiosztást (pl. a `buildTown`/házlétrehozás után: ha kevesebb a speciális ház 3-nál, a legalacsonyabb seedű lakóházakat sorsold át speciálissá a seedből választott típussal); ügyelj rá, hogy a speciális ház lapos tetős, hűvös falszínű, magasabb (a `makeHouse` szabályai), és hogy az ajtó-takarási invariáns (a `coversDoor` a felépítményekkel) a változás után is teljesüljön – ha egy átsorsolt ház takarna egy ajtót, a meglévő eltávolító/leszállító szabály (ahogy a lakóházaknál) dönt.
- [ ] **Step 4:** `node tests/world.test.js` — Expected: PASS; a teljes suite zöld.
- [ ] **Step 5:** commit "Világ: minden településen legalább 3 speciális ház".

### Task 2: Autómodellek és lányos színek a járműhelyeken; a modell a hálózaton (world.js, game.js, server.js)

**Files:** Modify `world.js`, `game.js`, `server.js`; Test `tests/world.test.js`, `tests/smoke.test.js`, `tests/server.test.js`.

**Interfaces:**
- Produces: `World.CAR_MODELS = ['kabrio','bogar','kupe','busz','limuzin']`, `World.CAR_COLORS` (≥ 6 pasztell/rózsaszín hex); `World.vehicleSlotsIn` `auto`-jai kapnak `model` (seedből) és `color` (a `CAR_COLORS`-ból, a mai `#d42020` helyett); a ló változatlan. A `game.js` `movedVehicles`/`setVehicleMoved`/`vehicleFrom` viszi a `model`-t (hiányzó → `'kabrio'`); `netState` küldi a `model`-t, a távoli játékos járműve ezzel rajzolódik; a szerver `cleanState` átengedi a `model`-t (`str(s.model, 12)`, a whitelistre szűrve vagy üresre).
- Consumes: semmit korábbi feladatból.

- [ ] **Step 1: Failing tests:** world: minden parkoló `auto` `model` ∈ `CAR_MODELS` és `color` ∈ `CAR_COLORS`, determinisztikus, ≥ 3 különböző modell a mintában; smoke: a mozgatott jármű mentése/betöltése megőrzi a `model`-t, hiányzó `model` → kabrió; `netState()` tartalmazza a `model`-t járműben; server: a `cleanState` átengedi az ismert modellt, ismeretlen/túl hosszú értéket kiszűr (üres); a két WS-klienses teszt egyik oldalról a másikra viszi a `model`-t.
- [ ] **Step 2:** futtasd — Expected: FAIL.
- [ ] **Step 3:** Implementáld (a `drawCarSprite` még a mai rajz; a modell-rajz a 3. feladat).
- [ ] **Step 4:** teljes suite — Expected: PASS.
- [ ] **Step 5:** commit "Járművek: autómodell és lányos színek, a modell a hálózaton".

### Task 3: Az öt lányos autómodell rajza (game.js)

**Files:** Modify `game.js`; Test `tests/smoke.test.js`.

**Interfaces:** Consumes `model` (Task 2). Produces `drawCarSprite(sx, sy, a, color, name, model)` — a `model` szerinti rajz (az ismeretlen/hiányzó → kabrió); a hívók (`drawCity`, távoli játékos, a játékos járműve) átadják a modellt. Mind az öt modell a `VEH_BODY.auto` testén belül marad (120×60 alap), ugyanazzal a `vehPt` vetítéssel.

- [ ] **Step 1: Failing test (smoke):** mind az öt modell kirajzolása a kamu ctx-szel nem dob, nincs NaN koordináta, a modellek rajzolatai (a kamu ctx hívássorozata/-száma) páronként különböznek, az ismeretlen modell = kabrió rajza; házanként/autónként a rajzműveletek száma korlátos (≤ ~80).
- [ ] **Step 2:** futtasd — Expected: FAIL.
- [ ] **Step 3:** Implementáld: kabrió (a mai + szív-matrica, masni), bogár (kerek, domború tető, virág), kupé (alacsony, ívelt tető, csillogó kerékagy), kisbusz (magas, hosszú, ablaksor, virágminta), limuzin (hosszú, sötétített ablak, szív-díszek). A díszek színe a karosszéria színéhez illő (shade/pasztell). Deterministikus (nincs véletlen).
- [ ] **Step 4:** teljes suite — Expected: PASS.
- [ ] **Step 5:** commit "Játék: öt lányos autómodell rajza".

### Task 4: A forgalmi szimuláció (traffic.js, új)

**Files:** Create `traffic.js`, `tests/traffic.test.js`; Modify `.github/workflows/deploy.yml` és a `CLAUDE.md`-beli tesztlista (a `traffic.test.js` futtatása) – a CI a teljes suite-ot futtatja.

**Interfaces:**
- Consumes: `World.roadsNear`, `World.townAt`, `World.lightsIn`/`lightState`, `World.crossingsIn`/`crossingAnimal`, `World.hash32`/`rand01`, `World.CAR_MODELS`/`CAR_COLORS`.
- Produces (globális `Traffic`, Node-ban `module.exports`): `Traffic.create(World) -> sim` és a `sim` metódusai:
  - `sim.step(dt, t, view)` — `view = { x, y, r, player: { x, y, riding: {x,y,a,speed,kind}|null, inHouse } }`; spawnol / mozgat / töröl.
  - `sim.cars -> Array<{id, x, y, a, speed, model, color, road, dir, stopped}>` (az aktív autók; csak olvasásra).
  - `sim.bump(car, impulse)` — a játékos ütközésekor: az autó megáll 1–2 mp-re.
  - Konstansok: `Traffic.C = { MAX_CARS, SPAWN_MIN_R_FACTOR, LANE_OFFSET_FACTOR, TOWN_SPEED, ROAD_SPEED, STOP_LINE, FOLLOW_GAP, ... }`.
- Szabályok a specből: jobb sáv, sebesség, lámpa (ew/ns a haladási irány szerint; piros és sárga = áll, ha még megáll), átkelő állat, előtte lévő jármű/játékos követési távolság, gyalogos játékos az úton; képernyőn kívüli spawn, tiszta tisztítás; a holtpont (két autó egymásra vár) nem fordulhat elő (a követés csak a *saját sávban, előre* nézi az autót).

- [ ] **Step 1: Failing tests (`tests/traffic.test.js`):** (a) spawn: a `view` körül, a látótéren kívül, `MAX_CARS` felett nincs; (b) az autók az úton vannak, a haladási irány jobb oldalán (a sáv-eltolás előjele); (c) pirosnál a megállóvonal előtt áll (egy kézzel szerkesztett lámpa/idő mellett), zöldnél elindul; (d) a követési távolságot tartja egy álló autó mögött, nem ütközik; (e) átkelő állat előtt lassít/megáll, az átkelés után elindul; (f) az út végén eltűnik; (g) a `bump` megállítja ~1–2 mp-re, majd megy tovább; (h) determinizmus: két azonos bemenetű futás azonos eredmény; (i) 10 percnyi szimulált idő 60 fps-sel: nincs NaN, az autók száma ≤ `MAX_CARS`, egyik sem „ragad" a végtelenségig zöld lámpánál (legalább X autó eltűnik/halad).
- [ ] **Step 2:** `node tests/traffic.test.js` — Expected: FAIL (nincs traffic.js).
- [ ] **Step 3:** Implementáld a `traffic.js`-t: útválasztás a `roadsNear` polyline-jain, a haladás ívhossz szerint, a lámpa/állat/követés-szabályok egyszerű előre-nézéssel; függőség nélkül, `'use strict'`, IIFE + globális `Traffic` + `module.exports`.
- [ ] **Step 4:** `node tests/traffic.test.js` — Expected: PASS; a teljes suite zöld.
- [ ] **Step 5:** commit "Forgalom: szabálykövető szimuláció (traffic.js)".

### Task 5: A forgalom a játékban – rajz, tömör ütközés, teljesítmény (game.js, index.html)

**Files:** Modify `index.html`, `game.js`; Test `tests/smoke.test.js`.

**Interfaces:** Consumes `Traffic.create`, `sim.step`, `sim.cars`, `sim.bump`, `World.CAR_MODELS`. Produces: a `game.js` minden képkockán `sim.step(dt, worldClock(), view)`-t hív (házban nem kell); a rajzlistában a forgalmi autók `'car'` típusú elemek (`model`-lel, névtábla nélkül), `depthKey` szerint; `checkTrafficHits(dt)`: a játékos járműve ↔ forgalmi autó ütközésénél a játékos sebessége ×0,4, `camShake`, szétlökés, `sim.bump`; a gyalogos játékos kitolódik a forgalmi autóból. A smoke-teszt kamu környezetében a `traffic.js` is betöltődik (`index.html` + a teszt `vm`-betöltő listája).

- [ ] **Step 1: Failing tests (smoke):** a forgalom a játékos körül megjelenik néhány lépés után a rajzlistában (`'car'` modellel, rendezett lista); ütközés: a játékos autója egy forgalmi autóba hajtva lelassul (×0,4), `camShake > 0`, a két test nem metszi egymást a következő képkockán; gyalogos kitolás; házban nincs forgalom-lépés; teljesítmény: a meglévő perf-tesztek (≤ 6 / ≤ 10 / ≤ 30 ms) a forgalommal együtt is zöldek; a forgalmi autók nem jelennek meg a nézeten belül hirtelen (a spawn a látótéren kívül).
- [ ] **Step 2:** futtasd — Expected: FAIL.
- [ ] **Step 3:** Implementáld az integrációt; a nézet sugara a meglévő `viewRadius()` (a `MAX_VIEW_R` korláttal).
- [ ] **Step 4:** teljes suite — Expected: PASS.
- [ ] **Step 5:** commit "Játék: tömör, szabálykövető forgalom a világban".

### Task 6: Dokumentáció

**Files:** Create `docs/adr/0020-forgalom-es-autotipusok.md`; Modify `docs/adr/README.md`, `CHANGELOG.md`, `CLAUDE.md`.

- [ ] **Step 1:** ADR-0020 a template szerint: kliens-oldali szimuláció (A) vs zárt képlet (B); a `model` a hálózaton; a speciális házak garanciája; tömör ütközés; a szerver is frissül (Cloud Run kiadás kell).
- [ ] **Step 2:** CHANGELOG `0.19.0` (≥ 3 speciális ház településenként – a világ megváltozik valamennyit; lányos autótípusok; forgalom; a szerver a `model` mezőt átengedi; a mért változás a világban: régi vs új házak, ha olcsón mérhető).
- [ ] **Step 3:** CLAUDE.md: új fájl a táblázatban (`traffic.js` + `tests/traffic.test.js`), a Tesztek szakasz, a hálózati protokoll (`model`), a Látvány-szakasz (autómodellek, forgalom).
- [ ] **Step 4:** teljes suite zöld; commit "Dokumentáció: ADR-0020, 0.19.0, CLAUDE.md".
