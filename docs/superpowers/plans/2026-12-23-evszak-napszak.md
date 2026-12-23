# Napszak, évszak, őszi szél, hóember – megvalósítási terv

> **Ügynököknek:** feladatonként dolgozz; TDD (előbb bukó teszt); egy commit/feladat.

**Cél:** nap/éj és négy évszak, éjszakai fények, évszakos lombozat, őszi szél-levelek, hóember télen.
**Spec:** docs/superpowers/specs/2026-12-23-evszak-napszak-design.md (kötelező olvasmány – pontos számok ott)
**Technológia:** vanília JS (world.js tiszta függvények, game.js Canvas 2D), Node-os tesztek.

## Global Constraints
- Magyar kommentek/commit; commit: `git -c user.name='szofi' -c user.email='szofi@localhost' commit`; macOS: nincs sima `sed -i`.
- `server.js` nem változik; `world.js` csak új tiszta, időparaméteres függvényekkel bővül (nincs `Date`/`Math.random`). Suite: `node --check game.js && node --check world.js && node --check traffic.js && node --check server.js && node tests/world.test.js && node tests/traffic.test.js && node tests/smoke.test.js && node tests/server.test.js` zöld; perf ≤ 6 / 4K ≤ 10 / drawCity 4K ≤ 30 ms (nappal és éjjel is, fake ctx).
- A `World` lekérdezései megosztott cache-elt objektumok: sosem módosítsd; új világ-elem a `buildDrawList`-be, akadály a `collectObstacles`/`isBlocked`-ba is.
- Az időt a `worldClock()` adja (`setWorldClock` a tesztben); `?ido=<mp>` URL-paraméter felülírja (csak a böngészőben, a tesztben nem kell).

## Review Focus
- Az évszak-/napszak-határok (ciklus eleje/vége, negatív/óriási idő, NaN/Infinity) sosem adnak NaN/tartományon kívüli értéket; a `blend` folytonos.
- Teljesítmény: éjszakai réteg + fénykörök sok házzal/lámpával; részecskék korlátja; nappal nulla költség.
- Hóember: nem épülhet úton/vízben/járműben/házban/akadályban; a 41. a legrégebbit törli; a mentés sérült/idegen adatnál nem dob; tavaszra elolvad; a `collectObstacles` miatt az útkereső kikerüli.
- Fényforrások nem takarják el a HUD-ot/menüt; a belső szobák nem sötétednek/hóesnek.
- Az `E` prioritása: ajtó/jármű/tárgy előbb, a hóember csak üres kézzel és ha semmi más nincs közel.

---

### Task 1: Napszak- és évszak-függvények (world.js)

**Files:** Modify `world.js`; Test `tests/world.test.js`.
**Interfaces — Produces:** `World.C` bővítve: `DAY_LEN=240`, `SEASON_LEN=480`; `World.dayInfo(t) -> {hour, daylight}`; `World.seasonInfo(t) -> {id, name, p, next, blend}`; a spec számai és nevei (`'tavasz'|'nyar'|'osz'|'tel'`); tiszta, folytonos, periodikus (`dayInfo(t) == dayInfo(t + DAY_LEN)`), NaN/negatív/óriási `t`-re is tartományban marad (nem értelmezhető `t` → `t = 0`).
- [ ] Step 1: bukó tesztek: a periodicitás; `daylight` 0 éjjel (0 h, 3 h, 22 h), 1 délben (12 h), 0 és 1 között hajnalban/alkonyatkor, monoton a hajnali átmenetben; `seasonInfo` mind a négy évszakot adja a megfelelő időben, `p` 0–1, `blend` folytonos az évszak-határon (két szomszédos időpont értéke közel), a ciklus éve 1920 mp; negatív/NaN/Infinity/1e15 bemenetek tartományban; a függvények nem módosítanak megosztott objektumot.
- [ ] Step 2: FAIL. Step 3: implementáld. Step 4: teljes suite zöld. Step 5: commit "Világ: napszak- és évszak-függvények".

### Task 2: Éjszaka – sötétítés és fények (game.js)

**Files:** Modify `game.js`; Test `tests/smoke.test.js`.
**Interfaces — Consumes:** `World.dayInfo`, `World.lightsIn`/`lightState`, `housesIn`, a forgalmi autók (`sim.cars`), a játékos járműve. **Produces:** `?ido=` felülírás (`worldClock` mintája szerint), `drawNight()` a `drawCity` végén (a világ fölött, a HUD alatt): sötétítő réteg (offscreen canvas ha van, különben egyszerű félátlátszó réteg) a `daylight` szerint (nappal azonnal visszatér, nincs rajz/költség), a fényforrások fénykörrel kivágva: lámpák (a lámpa színe szerint, zöld/piros/sárga a `lightState`-ből), házak világító ablakai (a seedből ~60 %-uk ég éjjel), a játékos járműve és a forgalmi autók fényszórója (előre fénykúp, a forgásszög szerint), csónak lámpája, a játékos gyalog kicsi saját fénykörrel; HUD jelző (nap/hold + óra, kis sarok-ikon; az évszak-nevet a Task 3 egészíti ki). Egy `nightState(t)` tiszta segéd a teszthez (`{dark:0..1}`).
- [ ] Step 1: bukó tesztek: nappal a `drawNight` nem rajzol (a ctx hívásszám 0 a rétegre); éjjel rajzol és NaN-mentes; `?ido=` felülírás a világórát módosítja; hajnal/alkonyat sima átmenet; perf: `drawCity` 4K éjjel ≤ 30 ms, frame ≤ 6 ms (fake ctx); a belső szoba (`player.inHouse`) nem sötétedik.
- [ ] Step 2: FAIL. Step 3: implementáld. Step 4: teljes suite + perf zöld. Step 5: commit "Játék: éjszaka – sötétítés, lámpák, ablakok, fényszórók".

### Task 3: Évszakos lombozat, őszi szél, hó (game.js)

**Files:** Modify `game.js`; Test `tests/smoke.test.js`.
**Interfaces — Consumes:** `World.seasonInfo`. **Produces:** `drawTree(sx, sy, big, tint)` az évszak/`blend` és a fa seedje szerinti színnel (tavasz: világoszöld + virágpöttyök; nyár: zöld; ősz: sárga/narancs/piros, ritkuló; tél: kopasz + hósapka), a `drawGround` hótakaró télen/átmenetben (úton nincs, víz változatlan), `windInfo(t) -> {dir, gust}` (determinisztikus), `updateLeaves(dt)`/`drawLeaves()` (ősz: ≤ 80 sodródó falevél, a szél szerint; tél: ≤ 120 hópehely; más évszakban nincs részecske, nulla költség), a fák ringása széllel (kis szögelmozdulás, nincs külön fizika), HUD évszak-név/ikon a Task 2 jelzőjében. A részecskék csak képernyőn élnek, nem mentettek, nem hálózatiak, nem a belső szobában.
- [ ] Step 1: bukó tesztek: `drawTree` minden évszakra/`blend`-re NaN-mentes és a `tint` a seedből determinisztikus; tavasz/nyár/ősz/tél eltérő fő színt ad; részecskeszám korlátok (≤ 80 / ≤ 120), nyáron/tavasszal 0; `windInfo` determinisztikus, tartományban; `drawGround` télen hótakarót rajzol, nyáron nem; perf-őrök zöldek mind a négy évszakban.
- [ ] Step 2: FAIL. Step 3: implementáld. Step 4: teljes suite + perf zöld. Step 5: commit "Játék: évszakos lombozat, őszi szél, hó".

### Task 4: Hóember építése télen (game.js)

**Files:** Modify `game.js`; Test `tests/smoke.test.js`.
**Interfaces — Consumes:** `World.seasonInfo`, a `collectObstacles`/`isBlocked`/`buildDrawList` minták, `onUse`. **Produces:** `snowmen` lista `[{x,y,s,year}]` (`s` = 1..3 szint), `canBuildSnowman() -> bool` (tél, gyalog, nem házban/vízben/úton, üres kéz, 30 px-en belül nincs akadály/hóember kivéve a befejezetlen), `buildSnowman()` (új hóember a játékos elé vagy a legközelebbi befejezetlen szintje +1; legfeljebb 40, a 41. a legrégebbit törli), `loadSnowmen()`/`saveSnowmen()` (localStorage `cica.snowmen`, hibatűrő, csak az aktuális év téli hóemberei érvényesek, óriás/hibás adat → üres), tavasszal olvadás (a `blend` alatt a méret/átlátszóság csökken, majd törlődnek), rajzlista `'hoember'` típus + `drawSnowman(sx,sy,s,melt)`, kör-akadály r ≈ 14 a `collectObstacles` és az `isBlocked` alatt, az `E` prioritás: ajtó/jármű/tárgy/kézbeli-tárgy szabályok előbb, a hóember csak ha semmi sem közel; építés-animáció (~0,6 mp szintenként, a méret nő), üzenet „Hóember épül (2/3)”, kész: „Kész a hóember!”.
- [ ] Step 1: bukó tesztek: nem épül nyáron, járműben, házban, vízben, úton, tele kézzel; épül télen szabadon, 3 `E` → `s == 3`; a 41. a legrégebbit törli; mentés/betöltés körút, sérült JSON, másik év, óriás számok → alapérték; tavasszal elolvad; `collectObstacles`/`isBlocked` tartalmazza (útkereső kikerüli); a rajzlistában megjelenik és `drawSnowman` NaN-mentes minden szintre; a meglévő `E` viselkedések (ajtó, jármű, tárgy-letétel) változatlanok télen is.
- [ ] Step 2: FAIL. Step 3: implementáld. Step 4: teljes suite zöld. Step 5: commit "Játék: hóember építése télen".

### Task 5: Idő megállítása (game.js)

**Files:** Modify `game.js`, `index.html` (csak ha gomb kell); Test `tests/smoke.test.js`.
**Interfaces — Consumes:** `World.dayInfo`/`seasonInfo`, `worldClock`, `drawSkyHud`/`skyHudText`, a hóember-/lombozat-/szél-/éjszaka-kód, ami eddig a `worldClock()`-ot kapta. **Produces:** `cycleClock()` – a nap-/évszak-ciklus órája: szabadon a `worldClock()`, megállítva a befagyasztott érték (`timeFrozen`, `frozenT`); csak a ciklus-függvények (`dayInfo`, `seasonInfo`, `snowCover`, `drawNight`, lombozat, `windInfo`/részecskék évszak-választása, hóember-olvadás) használják — a lámpák (`lightState`), az átkelő állatok, a forgalom és a többi időfüggő rész továbbra is a `worldClock()`-ot; `toggleTimeFreeze()` (billentyű `T`, és érintős HUD-gomb a `drawSkyHud` mellett, a kis képernyőn is elérhető, nem ütközik az E-gombbal), üzenet „Az idő megállt / újra telik”; megállításkor a jelenlegi `worldClock()` rögzül, feloldáskor a ciklus onnan folytatódik (nincs ugrás: `cycleOffset` tárolódik); mentés localStorage `cica.idofagy` (`{frozen:boolean, t:szám, off:szám}`, hibatűrő, érvénytelen adat → nem fagyasztott); a HUD-on szünet-jel (⏸) amíg áll; belső szobában a `T` is működik. Helyi (a többi játékosnak nem áll meg; nincs szerver-változás).
- [ ] Step 1: bukó tesztek: befagyasztva a `dayInfo`/`seasonInfo`/hóember-olvadás bemenete időben állandó (a `worldClock` előreléptetésével sem változik), a `lightState` és a forgalom viszont halad; feloldás után nincs ugrás, folytatódik; `T` és a gomb kapcsol; mentés körút, sérült JSON → nem fagyasztott; HUD-szöveg a szünet-jellel; perf-őrök zöldek; `?ido=` továbbra is működik.
- [ ] Step 2: FAIL. Step 3: implementáld. Step 4: teljes suite zöld. Step 5: commit "Játék: a napszak- és évszakváltás megállítható".

### Task 6: Dokumentáció
**Files:** Create `docs/adr/0025-napszak-evszak-hoember.md` (ellenőrizd a sorszámot), README sor; Modify `CHANGELOG.md` (0.24.0), `CLAUDE.md` (Látvány: `World.dayInfo`/`seasonInfo`, `drawNight`, évszakos `drawTree`, `windInfo`/részecskék, hóember + `cica.snowmen`, `?ido=` paraméter, perf-őr, „új világ-elem a `buildDrawList`-be”, `E` prioritás, az idő megállítása: `cycleClock`/`T`/`cica.idofagy`). ADR: döntések (a ciklus a közös világórából, nincs szerver; éjszakai fény offscreen `destination-out` réteggel; hóember helyi; „fenyek” → fények ruling), elvetett: szerver-oldali közös hóember, valós dátum-alapú évszak (túl lassú), korlátok (hóember csak nálad látszik, belső szoba változatlan, nincs időjárás).
- [ ] suite zöld; commit "Dokumentáció: ADR-0025, 0.24.0, CLAUDE.md".
