# ADR-0022: Csónak a tóban (a víz a tó-körök uniója; a csónak a vízben marad)

- **Státusz:** Elfogadva
- **Dátum:** 2026-12-22

## Kontextus
Kérés: a tóban legyen csónak, amire fel lehet szállni, és lehet vele menni a tóban. A felhasználó
döntése: **a csónak mindig a vízben marad** (nem köthet ki a parton, nem vihető szárazföldre). Korlát:
nincs szerver-/protokollváltozás, a `WORLD_VERSION` (2) és a mentett adatok kompatibilisek maradnak, a
`world.js`-ben nincs `Math.random`/`Date`, a `World` megosztott objektumait nem módosítjuk, a smoke
perf-határok érvényesek (≤ 6 ms / 4K ≤ 10 ms / drawCity 4K ≤ 30 ms). A tervet lásd:
`docs/superpowers/specs/2026-12-22-csonak-design.md`.

## Döntés
- **Egy forrás a víznek:** a tó a foltja tó-köreinek (`World.circlesIn`, `kind === 'to'`) uniója. A
  `World.inWater(x, y, margin)` ezt kérdezi (a pont legalább egy tó-körben van, a kör pereme alatt
  `margin` px-szel; negatív margó a parton túlra is kiterjed); ugyanerre épül a csónakok elhelyezése, a
  mozgás, a kiszállás és a koppintásos cél vágása.
- **Csónakhelyek a `world.js`-ben (`World.boatSlotsIn(cx, cy, r)`):** determinisztikus (hash-alapú),
  `lru(128)` gyorsítótárazott, megosztott objektumok `{ id, x, y, a, kind: 'csonak', color }`; az
  azonosító `b_<rx>_<ry>_<i>` (a régió = a tó-folt). Tavanként 1 csónak, ha a tó köreinek sugárösszege
  < 800, különben 2. A csónak a tó-unió határától 60–110 px-re áll (mintavételezett távolság, egyetlen
  körben is legalább 40 px mélyen), két csónak ≥ 150 px-re egymástól; városi régióban nincs. Színe a
  `CAR_COLORS`-ból jön.
- **Part-keresés (`World.nearestShore(x, y, maxDist, accept?)`):** a ponttól kifelé, 8 px-es gyűrűkben keresi a
  legközelebbi szabad szárazföldi pontot (nem tó + 20 px part-ráhagyás, nem hegy, ház, fa); `null`, ha
  `maxDist`-en belül nincs (az opcionális `accept(px, py)` további feltétel a találatra).
- **Jármű a `game.js`-ben:** a `vehiclesIn` a csónakokat is adja (`kind: 'csonak'`, a megmozgatottakat az
  új helyükön); a forgalom akadálylistája (`trafficObstacles`) kihagyja őket (`noBoats`). `VEH.csonak` =
  `accel 160, max 170, turn 1.9, friction 1.0` (a sebesség az autóé ~⅓-a), `VEH_BODY.csonak` = 68 × 28 px
  (`hl 34, hw 14`).
- **Mozgás (`moveBoat`):** nincs `collideHouses`/`collideTrees`/`collideTerrain`; a lépést 6 px-es
  részlépésekre bontja, mindegyik `World.inWater(…, BOAT_WATER = 22)`. Ha a részlépés kivinne a vízből, a
  csónak a legközelebbi határú tó-kör érintője mentén csúszik (vissza az ívre vetítve), ha az sem megy,
  megáll (sebesség ×0,5); a parti csúszás enyhén fékez. Nem pattan vissza. Koppintásnál `clampToWater`: a
  cél a legközelebbi vízbeli pontra vágva, egyetlen útpont (nincs A*); csak a csónak **saját tavának**
  (az áttételesen átfedő tó-körök) pontjára vág, a közelebbi szomszéd tóra nem.
- **Beszállás:** `E` a csónak közelében; a hatótáv fajtánként más (`toggleVehicle`): csónaknál
  `BOAT_ENTER` = 120 px (a csónak a parttól 60–110 px-re áll, így a partról elérhető), autónál/lónál
  változatlanul `ENTER_RANGE` = 34 px.
- **Kiszállás:** `E` csónakban: `World.nearestShore(v.x, v.y, BOAT_EXIT, accept)`, ahol az `accept` a
  beszállás **ugyanazon** `vehicleReach` függvényével azt követeli, hogy a parti pont a csónak TESTÉTŐL
  `BOAT_LAND` = `BOAT_ENTER − 10` = 110 px-en belül legyen (a keresés sugara a csónak közepétől
  `BOAT_EXIT` = `BOAT_LAND` + 34 = 144 px, a test fél-hossza). Invariáns: **a kiszállás után onnan, ahol
  landoltál, mindig újra fel tudsz szállni** (a csónak nem ragadhat be elérhetetlenül). A gyakorlatban a
  kiszállási mélység a csónak irányától függ: oldalról nézve a víz szélétől ≈ 100 px-ig, hossztengelyen
  ≈ 125 px-ig (a 20 px part-ráhagyás is beleszámít). Ha van szabad szárazföldi pont, a játékos oda kerül, a csónak a vízben marad ott,
  ahol van (`setVehicleMoved` + `saveVehicles`, a meglévő `cica.vehicles2` mechanizmus); ha nincs, a
  HUD-on középen felül 2,5 mp-ig „Menj a partra a kiszálláshoz” (`showMsg`), és a játékos a csónakban marad.
- **Rajz:** `vehType(kind)` → `'boat'` a rajzlistában; `drawBoatSprite`: halvány vízgyűrű árnyék helyett,
  V-alakú hullám a tat mögött menet közben, fa test (palánk + belső), színes perem, ülőpad, két evező (menet
  közben húznak); `boatBob` determinisztikus ringás az időből + hely szerinti fázis; a benne ülő játékos
  `drawPerson`-nal.
- **Hálózat – szerverváltozás nincs:** a `netState` csónakban `car: true, kind: 'csonak', len: 68, wid: 28`;
  a `server.js` `cleanState` a `kind`-et ≤ 12 karakterig, a `len`-t 10–200, a `wid`-et 8–120 között átengedi,
  így a `'csonak'` (6 karakter) szűrés nélkül megy. A régi kliens ismeretlen `kind`-et autónak rajzol: a
  csónakot autóként látja a vízen (elfogadott).

## Elvetett alternatívák
- **Kétéltű csónak (partra is kimehet):** a felhasználó kifejezett döntése ellen van (a csónak a vízben
  marad); a part-ütközés és a „szárazföldön ragadás” kezelése is bonyolultabb lenne.
- **Külön víz-adat (új rács/maszk a csónaknak):** a tó-körök uniója már a tó rajzának és ütközésének
  forrása; egy második forrás eltérhetne tőle.
- **Útkereső (A*) a vízben:** a tavak kicsik és konvexek közelítésűek; a koppintás célját elég a vízre
  vágni, egyenes úton.
- **Szerver-mentett csónak / új protokollmező:** a mozgatott járművek helyi mentése elég (mint az
  autóknál), a `kind` pedig már átmegy; nem kell szerver-kiadás.

## Következmények
- (+) Egyetlen víz-definíció (`inWater`) a világban, a mozgásban és a kiszállásban; nincs szerver-kiadás,
  nincs mentett adat- vagy `WORLD_VERSION`-változás.
- (+) Korlátos költség: a csónakok csak a nézetben lévő tavakból gyűlnek ki, gyorsítótárazva; a perf-határok
  érintetlenek.
- (−) Régi kliens a csónakot autónak rajzolja.
- (−) A `nearestShore` mért költsége átlag ~0,5 ms/hívás, a leglassabb tipikus ~1,4 ms, hideg gyorsítótárral
  egyszer ~24 ms; csak `E`-re fut, de képkockánként hívva felesleges lenne.
- (−) Ha a csónak a kiszállás-hatótávon (a víz szélétől ≈ 100–125 px, iránytól függően) kívül van, nem lehet
  kiszállni; a játékosnak partközelbe kell vezetnie. Cserébe a kiszállás után mindig újra beszállhatsz.
- (−) Ha a játékos kézben tárgyat tart, az `E` előbb azt teszi le (a meglévő „tárgy elsőbbséget élvez”
  szabály); csónakban ez a vízbe kerül letételre. Ismert, külön döntés tárgya.
