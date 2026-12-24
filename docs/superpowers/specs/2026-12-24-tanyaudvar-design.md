# Szabadtéri tanyaudvar (0.29.0) – tervezet

Dátum: 2026-12-24 · Állapot: **megvalósítva (0.29.0)**; a karám nem kap külön szilárd belső kerítést, a tanya-ház áttetsző az udvarban (lásd ADR-0030) · Előzmény: ADR-0027 (szoba-alapú tanya), ADR-0029 (sziget)

## Döntések (a felhasználó válaszai)
1. **Elhelyezés:** minden tanya-háznak **saját udvara van a háta mögött** (nem közös udvar a falu szélén).
2. **Belső szoba:** a vetés/aratás/állat **kikerül a házból, az udvarra költözik**; a `farm[houseSeed]` mentés átvihető.
3. **Állatok:** kint sétálnak a karámban (seed + idő, mint a kutya/macska), `E`-vel etetsz / gyűjtesz – ugyanaz a szabály, mint most.

## Cél
A tanya legyen **hiteles, látható hely**: a gazdaház mögött kerítéses udvar, rajta földek (a növény látszik nőni: mag → hajtás → termés),
karám a kint járkáló tyúkokkal és tehénnel, takarmányláda. Gyalog sétálsz oda, vetsz, öntözöl, aratsz, etetsz – kép + NAGYBETŰS szó,
nincs büntetés, kis számok (a gyerekes elvek változatlanok).

## Kulcsmegkötés: a telekkiosztás
A falu két házsorából csak az **északi sor** (a főutca északi oldala, ajtó dél felé) mögött van szabad hely; a déli sor háta a főutca déli
szélétől ~14 px-re van. Ezért:
- a `VILLAGE_NEED` két tanyája **az északi sorba** kerül (a `townHouses1` falunál csak az északi sor lakóházait sorsolja át tanyának);
- ha az északi sorban nincs elég (≥ 2) alkalmas ház, a falu 1 tanyát kap (a 2. a déli sorban **udvar nélküli** lakóház marad) –
  ezt a terv 1. feladata méri a valódi világon (hány falu, hány tanya jut udvarhoz), és ezen múlik, kell-e a falu-alaprajzot módosítani;
- a déli sor `tanya` típusa megszűnik (`villageType` ott lakóházat/boltot ad).

## Mi készül
### A. Világ (`world.js`, tiszta, tesztelhető)
- `World.farmyardOf(house)` → `{ x, y, w, h, plots: [{x,y,w,h} ×6], pen: {x,y,w,h}, feed: {x,y}, gate: {x,y}, fence: […szakaszok] }` vagy `null`.
  A ház mögötti (északi) sáv: szélesség = a telek szélessége + a szomszéd közti rés (≤ ~130 px), mélység ~170 px; elöl 3×2 ágyás, mögötte a
  karám (3 állat) és a takarmányláda. A kapu a ház oldalán/mögött, az udvar a házból az oldalsó sávon át érhető el.
- **Érvényesség:** az udvar nem lóg útra, tóra, hegyre, tengerbe, szomszéd udvarba/házba (`terrainIn`/`circlesIn`/`roadsNear`/`inIsland`);
  ha nem fér, `null` (a tanya ekkor lakóház). Cache-elt, befagyasztott objektum (a `World` szokása).
- A `HOUSE_FEATURES.tanya` marad (gabonasiló); a ház-ajtó takarása nem változik.

### B. Játék (`game.js`)
- **Rajz:** `drawFarmyard(yard, seed, now)` a `buildDrawList`-ben (`'tanyaudvar'` típus, mélység szerint): fűtaposott föld, kerítés, ágyások
  fázis-rajzzal (a meglévő `plotPhase`/`drawPlant`-szerű rajz kicsinyítve), karám, takarmányláda, kint járkáló állatok (`animalPose`-szerű,
  seed + `worldClock`, a karámon belül). Az ágyás/állat állapot-ikonja (ÖNTÖZ, ARAT, ETET, TOJÁS, TEJ) mint a szobában.
- **Akadály:** kerítés + karám-fal szilárd (`collectObstacles`/`isBlocked`/ütközés), a kapu nyitott rés; az ágyások járhatók. Az útkereső
  a kapun át vezet (a `findPath` keresési ablaka az udvarral nem változik; teszt: koppintás az ágyásra eljut).
- **Interakció (`onUse`):** a közelségi sorrend: ágyás (≤ 36) → állat (≤ 40) → takarmányláda (≤ 40); a vetőmag-menü és a szabályok (`sow`/
  `waterPlot`/`harvestPlot`/`feedAnimal`/`collectAnimal`) **változatlanok**, csak az `i` index az udvar elrendezéséből jön
  (`farmyardSpots(yard)` – egy elrendezés-forrás: rajz, `E`, koppintás, állat-pozíció).
- **Szoba:** `roomFor('tanya')` megszűnik; a tanya-ház belseje lakóház-szoba (`drawBedroom`), a `farmLayout`/`drawFarm`/szobabeli farm-
  `onUse` törlődik (a tesztek vele). A vetőmag-menü (`menuKind() === 'mag'`) marad, a szobafüggő előfeltétel az udvar közelségére cserélődik.
- **Mentés:** `farm[houseSeed]` formátuma és a `cica.farm`/fiók-szinkron **változatlan**. A tanya-házat nem a típus, hanem a `farmyardOf`
  jelöli: ahol nincs udvar, nincs hová vetni (a régi mentés elárvul, nem sérül).
- **Hálózat/szerver:** nincs változás (helyi állapot).

### C. Doksi
ADR-0030 (szabadtéri tanyaudvar; ADR-0027 részben felváltva), `CLAUDE.md`, `CHANGELOG.md` (0.29.0), README-táblázat.

## Tesztek
- `tests/world.test.js`: `farmyardOf` – nincs átfedés út/tó/tenger/ház/másik udvar; determinisztikus; minden faluban a tanyák (≤ 2) udvarral
  vagy lakóházként; mind az 5×5 régión.
- `tests/smoke.test.js`: udvar rajza a rajzlistában, takarás (a ház és a kerítés sorrendje), ágyás/állat `E` az udvaron, kerítés ütközés, kapun
  át koppintás-navigáció, 4K perf-őr az udvaros falunál, a régi szobabeli farm-tesztek átírása.
- Kézi (headless Chrome állókép): udvar négy évszakban, éjjel.

## Feladatok (a terv vázlata, `### Task N:`)
1. Mérés + világ: tanya csak az északi sorban, `farmyardOf`, tesztek (opus).
2. Elrendezés-forrás `farmyardSpots` + rajz + rajzlista (opus).
3. Akadály, ütközés, útkereső, kapu (opus).
4. `onUse`/koppintás az udvaron, szoba-alapú farm eltávolítása, teszt-átírás (opus).
5. Kint járkáló állatok (`animalPose` a karámon belül) (sonnet).
6. Doksi: ADR-0030, CLAUDE.md, CHANGELOG (sonnet) → egész-ág opus áttekintés → javítási kör.

## Kockázatok
- A kevés (≤ 2/falu) udvar-jelölt: ha az északi sor szűk, kevesebb tanya lesz – a 1. feladat méri, kell-e alaprajz-módosítás.
- A térkép-átrendeződés miatt a régi tanya-mentések elárvulhatnak (elfogadott, mint 0.26-nál).
- Perf: az udvar kerítése/ágyásai a falu rajzában; a smoke 4K perf-őr védi.
- Érintős mód: az ágyás/állat koppintható célja ≥ ~24 px (a kamera-nagyítás mellett is).
