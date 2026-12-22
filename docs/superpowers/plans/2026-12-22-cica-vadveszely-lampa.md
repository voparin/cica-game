# Kiugráló állatok, vadveszély-táblák, lámpák – megvalósítási terv

> **Végrehajtóknak:** KÖTELEZŐ ALKÉSZSÉG: superpowers:subagent-driven-development (ajánlott) vagy superpowers:executing-plans. A lépések `- [ ]` jelölést használnak.

**Cél:** vidéki átkelési helyek (állatok + figyelmeztető táblák) és városi közlekedési lámpák a régió-alapú világban.

**Felépítés:** a generálás tiszta, determinisztikus függvényekben a `world.js`-ben (átkelési hely, tábla, lámpa, az állat helye és a lámpaállapot az idő paraméteréből); a `game.js` az óraidővel hívja, a rajzlistába teszi, rajzolja és az enyhe ütközést kezeli. Nincs szerver- vagy protokollváltás.

**Technológia:** csak HTML + JS (Canvas 2D), függőség nélkül; Node 22 tesztek.

**Spec:** `docs/superpowers/specs/2026-12-22-cica-vadveszely-lampa-design.md` (a döntéseket ott olvasd; ha a lépés valamit nyitva hagy, a spec az irányadó).

## Globális kényszerek

- A `world.js`-ben **nincs** `Math.random` és `Date`; az idő mindig paraméter (`t`, másodperc). Negatív koordinátán is helyes; ugyanaz a bemenet → ugyanaz a kimenet, cache-kiesés után is.
- A `World` cache-elt objektumai megosztottak: **soha ne módosítsd** (a `game.js` másolatot használ). A cache-ek korlátos LRU-k (`lru(n, fn)` a `world.js`-ben).
- Új `World.C` kulcs csak ha kell; a meglévő nevek maradnak (`C.REGION`, `C.LEAD`, `C.TOWN_STREET_W`, …).
- Új, a világban megjelenő dolog a `buildDrawList`-be is kerül (CLAUDE.md); a lámpa **nem** akadály (`collectObstacles` marad).
- Magyar kommentek és üzenetek; a tesztek `check(név, feltétel)` stílusúak, függőség nélkül.
- Teljes tesztparancs (minden task végén zöld): `node --check game.js && node --check world.js && node --check server.js; node tests/world.test.js; node tests/smoke.test.js; node tests/server.test.js`.
- Commit: `git -c user.name='szofi' -c user.email='szofi@localhost' commit -m "<magyar üzenet>"`; ágon dolgozz (`vadveszely-lampa`), ne tolj, ne válts ágat.
- Teljesítmény: a meglévő rajz-teljesítményteszt (≤ 6 ms) nem romolhat.

## Review Focus

- Átkelési hely nem lehet városkorongban, házon, tavon/hegykörön, parkoló jármű slotján (≥ 120 px) és másik átkelőn ugyanazon az úton (≥ 300 px).
- Az állat soha nem „teleportál": az idő folytonos függvénye; a ciklushatáron nincs ugrás/villanás.
- A lámpa két iránya sosem lehet egyszerre zöld; a sárga mindig a zöld és a piros között.
- Az ütközés nem ismétlődik minden képkockán (egy állat egy átkelésben csak egyszer üthető el); a sebesség nem lehet negatív/NaN.
- A határesetek: a játékos a lámpa/átkelő mellett áll sebesség nélkül; gyalogosan átkelés; ház belső szobában nincs állat.

---

### 1. feladat: Átkelési helyek (`crossingsIn`, `crossingAnimal`)

**Fájlok:** módosítás `world.js`; teszt `tests/world.test.js`

**Felület:**
- Produces: `World.crossingsIn(cx, cy, r)` → `[{id, x, y, a, kind:'vad'|'tehen', cycle, phase, road}]` (megosztott objektumok; `id` = `c_<útid>_<i>`; `a` az útirány radiánban az átkelő pontján; `cycle` 30–70 s, `phase` 0..cycle).
- Produces: `World.crossingAnimal(c, t)` → `null` vagy `{x, y, a, kind:'nyul'|'oz'|'roka'|'tehen', moving:true, k, side}`; `k` 0..1 az átkelés előrehaladása, `side` ±1 az átkelés iránya, `n` a ciklus sorszáma (egy átkelés azonosításához).
- Konstansok `World.C`-be: `CROSS_MIN: 650` (távolság az út két végpontjától), `CROSS_DUR_VAD: 3.2`, `CROSS_DUR_TEHEN: 9`.

- [ ] **1. lépés: bukó tesztek** (a meglévő 7×7 mintán):
  - minden átkelő az országúton van (`World.roadDist(x,y).d < 2`, a legközelebbi út `kind:'ut'`), legalább `C.CROSS_MIN` px-re az út mindkét végpontjától, nem házban, tó/hegykörben; élenként 0–2; ugyanazon úton két átkelő ≥ 300 px; parkoló járműtől (`vehicleSlotsIn`) ≥ 120 px;
  - determinista (kétszer ugyanaz; 700 régió bejárása után is egyezik), negatív koordinátán is; a `kind` erdő/hegy környékén `'vad'`, barázdás mező környékén `'tehen'`;
  - `crossingAnimal(c, t)`: a `cycle`-nek csak egy `CROSS_DUR_*` hosszú részében nem `null`; a `k` folytonosan 0→1; kezdő/végpont az úttest két oldalán (`|oldalirányú távolság| ≥ w/2 + 30`), az útra merőleges mozgás; faj: `vad` esetén ciklusonként hash szerint `nyul` 40% / `oz` 35% / `roka` 25% (minta: mindhárom előfordul), `tehen` csak `'tehen'` átkelőn; ugyanaz a (c,t) → ugyanaz az eredmény;
  - a nyúl cikkcakkos (oldalirányú kitérés a mozgás közben), az őz ugrál (`z` függvény: a rajzoló használhatja; a `crossingAnimal` visszaad egy `hop` 0..1 értéket), a róka egyenes.
- [ ] **2. lépés: futtasd, bukik.**
- [ ] **3. lépés: implementáció** a `world.js`-ben: `buildCrossings(road)` az `'ut'` utakra (az út pontsora mentén véletlen hely a hash-ből, a szűrők a bukó tesztek szerint; ha nincs szabad hely, kevesebb átkelő); utak szerint cache-elve (LRU), `crossingsIn` a `roadsNear`-ből gyűjt a körre szűrve; `crossingAnimal` tiszta függvény (az `n = floor((t - phase)/cycle)` ciklus faja/iránya hash-ből; a tehén lassú, `CROSS_DUR_TEHEN`).
- [ ] **4. lépés: futtasd**: PASS. **5. lépés: commit** — `"Világ: átkelési helyek (vad/tehén) és az átkelő állat helye az időből"`.

---

### 2. feladat: Figyelmeztető táblák (`signsIn` új fajták)

**Fájlok:** módosítás `world.js`; teszt `tests/world.test.js`

**Felület:**
- Consumes: 1. feladat `crossingsIn`.
- Produces: `World.signsIn` két új fajtával: `{id:'t_<c.id>_<irány>', kind:'vad'|'tehen', x, y, text:'', a}` – átkelőnként két tábla (az út két irányából jövők számára, ~200 px-re az átkelő előtt/után az út mentén), a jobb kéz felöli oldalon; az út szélétől 8–30 px, nem úton/házban/tóban/fán.

- [ ] **1. lépés: bukó tesztek:** a meglévő „táblák az út szélétől 8–30 px-re…" teszt fajta-listája bővül `vad`/`tehen`-nel; új teszt: minden átkelőhöz pontosan 2 tábla tartozik a megfelelő fajtával, 150–260 px-re az átkelőtől, az út mentén kétoldalt; a `telepules`/`seb`/`vege` meglévő tesztek zöldek maradnak (a városi bejárat-tesztek csak a három régi fajtát számolják – ellenőrizd, hogy nem keveredik).
- [ ] **2. lépés: futtasd, bukik.**
- [ ] **3. lépés: implementáció:** a `signsOf` mellé átkelő-táblák (`signsIn` a régiókból + az átkelőkből gyűjt; az `id`-k egyediek); a `free()` szabály újrahasznosítása (a városi táblákéval azonos, 8–30 px).
- [ ] **4. lépés: futtasd**: PASS. **5. lépés: commit** — `"Világ: vadveszély- és állatok-az-úton táblák az átkelők előtt"`.

---

### 3. feladat: Lámpák (`lightsIn`, `lightState`)

**Fájlok:** módosítás `world.js`; teszt `tests/world.test.js`

**Felület:**
- Produces: `World.lightsIn(cx, cy, r)` → `[{id:'l_<város-id>_<i>', x, y, phase, poles:[{x,y,axis:'ew'|'ns'}, {x,y,axis:'ew'|'ns'}]}]` – `x,y` a kereszteződés közepe; `poles` két szemközti sarokban, úttesten és házon kívül; a városkorongban.
- Produces: `World.lightState(l, t)` → `{ew:'zold'|'sarga'|'piros', ns:'zold'|'sarga'|'piros'}`; 24 s ciklus: ew zöld 10 s → sárga 2 s → piros 10 s → sárga 2 s; ns az ellentétes fázisban (ew piros ↔ ns zöld); a `l.phase` eltolás.

- [ ] **1. lépés: bukó tesztek:** a lámpák a város `ew` × kereszt-utca kereszteződésein állnak (a pont mindkét utca középvonalán, ≤ 1 px), minden városban a kereszteződések ~felében (összesen a mintán 0,3–0,7 arány), a pózok nem úttesten (`World.onRoad` hamis) és nem házban; determinista; `lightState`: sosem zöld/zöld vagy zöld/sárga egyszerre, a sárga csak zöld→piros és piros→zöld közti, a ciklus 24 s periodikus (`lightState(l,t)` = `lightState(l,t+24)`), a fázisok aránya 10/2/10/2.
- [ ] **2. lépés: futtasd, bukik.**
- [ ] **3. lépés: implementáció:** a `buildTown` utcáiból (`ew`, kereszt-utcák) a kereszteződések; hash dönt a lámpáról; régiónként cache-elve.
- [ ] **4. lépés: futtasd**: PASS. **5. lépés: commit** — `"Világ: közlekedési lámpák a városi kereszteződésekben"`.

---

### 4. feladat: Állatok a `game.js`-ben (rajzlista, rajz, enyhe ütközés)

**Fájlok:** módosítás `game.js`, `tests/smoke.test.js`

**Felület:**
- Consumes: `World.crossingsIn`, `World.crossingAnimal`.
- Produces: `crossingAnimalsIn(cx, cy, r, t)` → `[{c, an:{x,y,a,kind,k,hop,n}}]` az átkelő állatok az adott időben; a `buildDrawList` `type:'allat'` elemeket tesz be új fajokkal (`nyul`, `oz`, `roka`, `tehen`); `drawAnimal` új ágai (egyszerű vektor-sziluettek a meglévő kutya/macska stílusában); `checkAnimalHits(dt)`: ha `player.riding` sebessége ≥ 60 px/s és `vehicleReach(v, an.x, an.y) ≤ 20` egy átkelő állattól, **egyszer** (átkelésenként, `hit` halmaz kulcsa `c.id + ':' + n`): `v.speed *= 0.4`, `camShake = 0.25` (rövid kamera-rándulás), az állat megijed (a rajzban a helye a `k` szerint változatlan, de `scared` jelzővel gyorsabban fut tovább: a `crossingAnimal` pályája nem változik, csak a rajz mozgás-fázisa gyorsul).
- Az idő: `worldClock()` = `Date.now()/1000`; a tesztben felülírható (`G.setWorldClock(fn)`).

- [ ] **1. lépés: bukó tesztek:** `crossingAnimalsIn` egy átkelő mellé állított játékossal, a ciklus egy pontjára állított órával állatot ad (különben `[]` az átkelés-ablakon kívül); `buildDrawList()` tartalmaz `'allat'`-ot az új fajok egyikével; a rajzlista kulcs szerint rendezett marad; a `drawAnimal` az új fajokkal nem dob; ütközés: a járműbe ültetett játékos 120 px/s-mal az állat útjába áll → a sebesség 0,4× lesz, `camShake > 0`, a második képkockán nem csökken tovább ugyanabból az átkelésből; lassú (< 60 px/s) jármű nem üt; gyalogosan nincs ütközés; teljesítmény: a meglévő 30 képkockás teszt továbbra is ≤ 6 ms.
- [ ] **2. lépés: futtasd, bukik.**
- [ ] **3. lépés: implementáció** (a `game.js` meglévő állat-kódjának stílusában; az `animalsIn` mellé `crossingAnimalsIn`; a `camShake` a kamerára additív eltolás, ~0,25 s alatt lecseng).
- [ ] **4. lépés: futtasd** a teljes tesztet: PASS. **5. lépés: commit** — `"Játék: átkelő állatok (nyúl, őz, róka, tehén), enyhe ütközés"`.

---

### 5. feladat: Lámpák és táblák rajza

**Fájlok:** módosítás `game.js`, `tests/smoke.test.js`

**Felület:**
- Consumes: `World.lightsIn`, `World.lightState`, a `World.signsIn` új fajtái.
- Produces: `drawLight(sx, sy, axisState)` (oszlop + 3 fényű fej, az állapot színe világít); `type:'lampa'` rajzlista-elem; `drawSign` új ágai `'vad'` (piros szegélyű háromszög, fekete ugráló őz-sziluett) és `'tehen'` (tehén-sziluett) a spec/kép szerint.

- [ ] **1. lépés: bukó tesztek:** `drawSign` a két új fajtával nem dob; `buildDrawList` tartalmaz `'lampa'`-t egy lámpás kereszteződés mellett; a rajzlista rendezett; a `lightState` színe a rajzban az állapotnak megfelelő (a fake canvas `fillStyle`-jainak megfigyelésével: piros állapotnál piros lámpa-szín kerül rajzolásra); a lámpa nincs a `collectObstacles`-ban (az útkereső átmegy az oszlop vonalán: egy lámpa mellett `lineClear` igaz marad az úton).
- [ ] **2. lépés: futtasd, bukik.**
- [ ] **3. lépés: implementáció.**
- [ ] **4. lépés: futtasd** a teljes tesztet: PASS. **5. lépés: commit** — `"Játék: közlekedési lámpák és vadveszély-táblák rajza"`.

---

### 6. feladat: Dokumentáció

**Fájlok:** létrehozás `docs/adr/0018-atkelo-allatok-es-lampak.md`; módosítás `docs/adr/README.md`, `CHANGELOG.md`, `CLAUDE.md`

- [ ] **1. lépés:** ADR-0018 a `docs/adr/template.md` szerint (kontextus, a három megközelítés és a választás indoka, következmények: óraidő-függés, nincs szerver, enyhe ütközés, a lámpa később az önjáró forgalomra hat); README-sor; CHANGELOG `## 0.17.0 – 2026-12-22`; CLAUDE.md: `World.crossingsIn/crossingAnimal/lightsIn/lightState` és az új `signsIn` fajták, `crossingAnimalsIn`, `checkAnimalHits`, `'lampa'` rajzlista-típus, a `worldClock`. Minden említett név létezzen (`grep`).
- [ ] **2. lépés:** teljes ellenőrzés a globális tesztparanccsal: PASS. **3. lépés:** commit — `"Dokumentáció: ADR-0018, 0.17.0 változásnapló, CLAUDE.md"`.

---

## Önellenőrzés

- Spec-lefedés: átkelők + állatmozgás (1), táblák (2), lámpák (3), állatok rajza/ütközés (4), lámpa- és tábla-rajz (5), dokumentáció (6).
- Nevek: `crossingsIn`/`crossingAnimal` (1) → `crossingAnimalsIn` (4); `signsIn` új fajták (2) → `drawSign` (5); `lightsIn`/`lightState` (3) → `drawLight` (5).
- Nincs szerver-változás; a `WORLD_VERSION` marad 2 (új generált elem a világban, de a letett tárgyak koordinátái nem érvénytelenek – a tárgyak nem az állat/lámpa helyén állnak; ellenőrizd a kiadási jegyzetben).
