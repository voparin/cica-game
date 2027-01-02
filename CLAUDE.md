# Cica game – fejlesztési útmutató

Felülnézetes, GTA-szerű böngészős játék (induló váz). Tiszta HTML + JavaScript
(Canvas 2D), nincs build lépés és nincs függőség. A `gta-game` bevált mintáját
követi.

- Repó: https://github.com/voparin/cica-game
- Élő játék (publikálás után): https://voparin.github.io/cica-game/

## Felépítés

| Fájl | Szerep |
|---|---|
| `index.html` | betölti a canvas-t, a `world.js`-t, a `traffic.js`-t és a `game.js`-t |
| `world.js` | a világgenerátor (tiszta függvények, globális `World`, Node-ban `module.exports`; ADR-0017): `regionAt`/`townAt`/`townName`, `roadsNear`/`roadDist`/`onRoad`, `housesIn`/`coversDoor`/`houseFeatures`, `terrainAt`/`terrainIn`/`circlesIn`, `treesIn`/`treeBlocksDoor`, `vehicleSlotsIn` (az autók `model`-t és pasztell színt kapnak: `CAR_MODELS`/`CAR_COLORS`), `boatSlotsIn`/`inWater`/`nearestShore` (csónakok a tavakban, a víz = a tó-körök uniója; ADR-0022), `signsIn`, `spawnPoint`, `crossingsIn`/`crossingAnimal`, `lightsIn`/`lightState` (ADR-0018), `islandBounds`/`inIsland`/`townsOnIsland`/`industrialSide` (a sziget: `C.ISLAND_MIN/MAX` = ±2 régió; a lekérdezések a szigetre szűrtek, a szűretlen generátor `World.gen`, csak teszthez; ADR-0029), `hash32`/`rand01`, állandók (`World.C`) |
| `icon.svg`, `icon-180.png`, `icon-192.png`, `icon-512.png`, `manifest.webmanifest` | a játék ikonja (masnis cica) és a gyorselérő adatai; a PNG-k az `icon.svg`-ből készülnek, változáskor együtt frissítsd |
| `game.js` | a játék: 2.5D izometrikus világ (városok, kanyargós utak, táj, házak), ember/autó/ló szereplők, `E`-s interakció (ADR-0001, 0004–0008, 0017) |
| `server.js` | többjátékos szerver (ADR-0002): kiszolgálja a játékot (a `FILES` whitelist **minden** kliens-scriptet felsorol: `index.html`, `world.js`, `traffic.js`, `game.js` – új kliens-script esetén ide, a `Dockerfile` COPY-jába és a `deploy.yml` cp/`?v=` lépéseibe is be kell venni), `/ws` – a játékosok helyzete; fiókok, Google-belépés, PvP; függőség nélkül |
| `Dockerfile`, `.gcloudignore` | a szerver a Google Cloud Runra (külön `cica-game` projekt) |
| `transit.js` | a menetrendszerinti busz és vonat (ADR-0040) kliens-oldala: megálló, fel-/leszállás, utazás, rajz (`drawBusSprite`/`drawTrainSprite`/`drawStop`/`drawRails`, `pushTransitItems`, `drawRideHud`); a game.js előtt töltődik (kivágva: refaktor 4/…) |
| `rideview.js` | belső nézet utazás közben (ADR-0051): perspektivikus kép a busz / vonat elejéből a 2D vásznon (`drawRideView`, `rvBox`/`rvSprite`/`rvCol`, `RIDE_DRAW`, a fülke: `drawRideCab`); a sprites.js után, a game.js előtt töltődik |
| `zoo.js` | az állatkert (ADR-0045, 0055): `ZOO`, `zooLayout`, `drawZoo`, és a kifutó belső nézete: `PEN`, `enterPen`/`penAct`/`penNav`/`penTap`, `penLayout`, `penState`/`penMove`, `drawZooFriend`, `drawPenScene`; a game.js előtt töltődik |
| `shops.js` | a saját boltok (ADR-0061): `BIZ`, `bizLayout`/`drawBizHall` (BOLTSOR), `bizOrder`/`bizStage` (rendelés és menete, tiszta), `bizPick`, `drawBizScene`; a zoo.js után töltődik |
| `learn.js` | tanulás a boltokban (ADR-0066): `learn` (tanult betűk, számkör, szintek; `cica.learn`), `LEARN_TASKS`, `learnOrder`/`learnStage` (gondolkodós rendelés), `cashNew`/`cashStage`/`cashPick` (pénztár), `drawCash`/`drawMoney`/`drawPaid` (a fizetés képe, ADR-0068), `learnDone`, `learnFill` (szülői lap); a shops.js után töltődik |
| `hair.js` | a fodrászat (ADR-0061): `HAIR_SVC` (szolgáltatás → szerszámok), `HAIR_SPOTS` (pontok a fejen), `hairOrder`/`hairStage` (tiszta), `hairWork`/`hairTo`/`hairTick` (a szerszám vezetése ujjal, egérrel, nyilakkal), `drawHairHead`; a shops.js után töltődik |
| `playhouse.js` | a játszóház (ADR-0061): `playRoom` (a futó délután, csak futásidejű), `playTick`, `PLAY_NEED` (mit kérhet egy gyerek), `playStage` (a `bizStage` ága), `drawPlayRoom`/`drawPlayClose`; a hair.js után töltődik |
| `clinic.js` | az orvosi rendelő (ADR-0061): `CLINIC` (panasz → vizsgálat → kezelés), `clinicOrder`/`clinicStage` (tiszta), `clinicSpots`, `drawClinicBody`/`drawClinicXray`; a szerszám vezetése a hair.js-ből (`hairWork`, `hairTo`); a playhouse.js után töltődik |
| `bag.js` | a TÁSKÁM gomb és lap (ADR-0060): `bagSections`, `bagWatch`, `drawBagFx`, `bagKey`; a help.js után, a game.js előtt töltődik |
| `prices.js` | a BOLTSOR átírható árai (ADR-0064): `bizSet`, `setPrice`/`stepPrice`/`resetPrices`, `packPrices`/`applyPrices`, `priceFill` (a szülői menü lapja); a bag.js után töltődik |
| `cheat.js` | a rejtett SZÜLŐI MENÜ (ADR-0065): `CHEAT_TABS`/`cheatPages`, `setMoney`/`setStars`/`setHearts`/`setBizOpen`/`setCycle`, `cheatSnap`/`cheatUndo`, `cheatSpot`/`cheatBind`/`cheatKey`; a prices.js után, a game.js előtt töltődik |
| `help.js` | a súgó (ADR-0059): a ❓ gomb és a panel (DOM), `helpNow`, `HELP_PLACES`, `helpControls`, `GAME_VERSION`; a game.js előtt töltődik |
| `rounds.js` | a körforgalmak (ADR-0057) rajza (`drawRound`, `drawFountain`, `drawStatue`, `pushRoundItems`, `rideRounds`), szilárd részei (`roundSolids`, `roundBlocked`) és a koppintásos út a kör körül (`roundDetour`, `roundGoal`); a game.js előtt töltődik |
| `sprites.js` | a szereplő-rajzok: a kezek / mozdulatok (ADR-0038: `ACT_T`, `armsFor`, `playerPose`) és a lányos autómodellek (`CAR_DRAW`); a game.js előtt töltődik |
| `fabrika.js` | a FABRIKA barkácsműhely (ADR-0061): `FAB_FORM`/`FAB_THEME`/`FAB_PAINT`, `fab` (polc, reggel/délután; mentve: `packBiz` `polc` mezője), `fabOrder`/`fabStage`/`fabAct`/`fabSold`, `drawFabPiece`; a szerszám vezetése a hair.js-ből; a clinic.js után töltődik |
| `konyv.js` | a KÖNYVESBOLT (ADR-0067): `KONYV_TYPE` (7 fajta) / `KONYV_COLOR` (6 szín) / `KONYV_ASK` + `KONYV_PICK` (a tartalom választéka), `konyv` (polc, délelőtt/délután; mentve: `packBiz` `konyv` mezője), `konyvOrder`/`konyvStage`/`konyvAct`/`konyvSold`, `drawKonyv`/`drawKonyvPage`; gombok: `KG_`/`KT_`/`KC_`/`KP_`/`KB_` előtag, `konyvThing`; a fabrika.js után töltődik |
| `piac.js` | a második boltsor üzletei (ADR-0071): `PIAC_THING` (gombok: szó, hang), `piacOrder`/`piacStage` (tiszta; a rendelés `lep` mezője a lépések táblája, `db` a fizetett egységek száma), `drawPiacThing`/`drawPiacProduct`/`drawPiacWish`; a konyv.js után töltődik |
| `bank.js` | a BANK (ADR-0072): ügyfelek a pult mögött (`BANK_KIND`, `bankOrder`, a gombok a `PIAC_THING`-ben, rajz `drawBankThing`) és a játékos saját pénze (`bank`: betét + részvény; `bankPrice(cég, t)` tiszta, `openBank`/`bankRows`/`bankConfirm` lista-lapok; mentve `cica.bank`, `buildProgress().bank`); a piac.js után töltődik |
| `szolg.js` | mosoda, szerviz, nyomozóiroda (ADR-0073): `szolgOrder` (lépések), `SZERV` (tárgy → baj, szerszám), `NYOM_KI` (gyanúsított → ujjlenyomat-minta), rajz `drawSzolgThing`/`drawSzolgProduct`/`drawSzolgWish`; a gombok a `PIAC_THING`-ben; a bank.js után töltődik |
| `temak.js` | témás sorok és posta (ADR-0074): `TEMA` (bolt → `order` / `product` / `wish`), `temaOrder`, rajz `drawTemaThing`/`drawTemaProduct`/`drawTemaWish`; a gombok a `PIAC_THING`-ben; a szolg.js után töltődik |
| `temak2.js` | jövő és űr, mesevilág, múzeumok (ADR-0075): 15 bolt, betöltéskor bővíti a `TEMA`/`TEMA_EMOJI`/`PIAC_THING` táblát; rajzolt gombok: `drawTema2Thing`; az `order` nem adhat vissza `tema` mezőt (a bolt azonosítója); a temak.js után töltődik |
| `tura.js` | kemping és túra (ADR-0076): a TÚRABOLT (`TEMA.turabolt`, `o.tura`: `csomag`/`csoport`/`sator`) és a játékos saját felszerelése (`TURA_GEAR`, `turaOwn`, `turaBuy`, `openTura`; `player.list` kind `'tura'`; mentés `cica.tura` + `buildProgress().tura`); a temak2.js után töltődik |
| `piacnap.js` | PIACNAP (ADR-0077): saját stand egy napra – `NAP_ARU`, `NAP_KIND` (`kell`: kereslet), `NAP_AR`, `napQueue` (a vevők, tiszta függvény), `napAct` (a lap gombjai), `napFill`; `nap` (készlet, mentett: `cica.piacnap` + `buildProgress().nap`), `napS` (a folyó nap, csak memória); DOM-lap a csarnokból (🎪 / `V`); a bag.js után töltődik. Új áru: `NAP_ARU` végére + minden `kell` sorba |
| `futar.js` | KISZÁLLÍTÁS (ADR-0078): `futOrders` / `futRace` (a kör csomagjai, a futam pályája; tiszta függvények), `futBest` (legrövidebb sorrend, légvonalban), `futAct` (a lap gombjai), `futFill`; `fut` (körszám, rekordok) és `futK` (a folyó kör) mentett: `cica.szallit` + `buildProgress().fut` (a futam nem), `futS` a lap állása; `futUse` az `onUse`-ban (átadás az ajtónál, a belépés és a kiszállás előtt), `futTick`, `drawFutHud` (nyíl, jelek, csík), `futMapPin`; a kölcsön furgon `movedVehicles` `ber:furgon`, kör nélkül magától eltűnik; DOM-lap a csarnokból (🚚 / `K`); a piacnap.js után töltődik |
| `rows.js` | BOLTSOR településenként (ADR-0068): `rowAt` (az élő sor régió-kulcsa), `rowSaved` (a többi sor), `enterRow` (belépéskor cserél; a régi, hely nélküli boltokat itt köti helyhez), `rowBlock` (melyik sort kell előbb befejezni; az első bolt mindenhol szabad, ADR-0075), `rowMain`, `rowNews` (melyik téma hol van), `packRows`/`applyRows` (a `packBiz` `hely` és `sorok` mezője); az élő sor mindig a `bizOwn`/`fab`/`konyv`. **Új, sorhoz kötött állapotot ezekbe is vegyél fel** |
| `voices.js` | élethű hangok hangfájl nélkül (ADR-0070): `VOICES` (hossz, hangerő, rétegek: `hang` / `zaj` / `cseng` / `dob`), `voiceMake(név)` → hullámforma (tiszta, determinisztikus). **Új hang: `VOICES` sor** |
| `sound.js` | a BOLTSOR hangjai (ADR-0068, 0070): `SOUND` (dallamok), `SOUND_KEY`/`soundOf` (gomb vagy szerszám → hang), `soundCtx` (mi illik a helyzethez), `soundSad`/`soundCome`/`soundIdle`/`soundGlad` (a vevő panasza és öröme), `SOUND_BOOK`, `soundPlay`, `soundPick` (a `bizPick` után), `soundSet` (🔊 / `N`, `cica.hang`). **Új bolti gombhoz `SOUND_KEY` sor kell** (a smoke teszt jelzi) |
| `szepit.js` | szépítés (ADR-0069): `SZEP_SHOP` / `SZEP_ROW` (díszek és árak; `xmas` = 🎄 lap), `szep` (az élő sor díszei), `packSzep`/`cleanSzep` (egy jel díszenként, a tábla sorrendjében: **új dísz a tábla VÉGÉRE**), `SZEP_DRAW`, `szepSpots` (helyek a boltban), `drawSzepRow` (a csarnokban), `openSzep` (R / 🎨), `szepPet` (cica), `szepTick` (zenedoboz) |
| `stable.js` | az istálló (ADR-0063): `STABLE_HORSES`, `stableLayout`/`stableTarget`, `rentHorse`/`returnHorse`/`returnAtDoor`, `drawStable`; a bérelt ló a `movedVehicles` `RENT_HORSE` bejegyzése; a clinic.js után töltődik |
| `traffic.js` | a forgalmi szimuláció (globális `Traffic`, Node-ban `module.exports`; ADR-0020): `Traffic.create(World)` → `sim.step(dt, t, view)` / `sim.cars` / `sim.bump(car, impulse)`, állandók `Traffic.C`; szabálykövető autók (jobb sáv, lámpa, átkelő állat, követési távolság, gyalogos), determinisztikus. A `game.js` léptet (`updateTraffic`, házban nem), rajzol (`'car'` a rajzlistában, `traffic: true`) és ütköztet (`checkTrafficHits`); a forgalmi autó nem akadály az útkeresőnek |
| `tests/traffic.test.js` | a `traffic.js` tesztje (kamu és valódi világon, Node, függőség nélkül) |
| `tests/transit.test.js` | a busz, a vonat, a buszsáv és a vasúti átkelők tesztje (menetrend, pálya, sorompó, ütközésmentesség; Node, függőség nélkül) |
| `tests/world.test.js` | a `world.js` világ-szintű invariánsainak tesztje (Node, függőség nélkül) |
| `tests/testexport.js` | a `game.js` teszt-felülete (`global.G`): csak a füstteszt tölti a `game.js` után, egy `eval`-ban; az éles oldal nem tartalmazza. Új tesztelt név ide kerül (`G_KEYS=1 node tests/smoke.test.js` frissíti a `tests/fixtures/g-keys.json` pillanatképet) |
| `tests/smoke.test.js` | füstteszt kamu böngészőkörnyezetben (Node, függőség nélkül) |
| `tests/server.test.js` | a szerver tesztje két valódi WebSocket-klienssel (Node 22+) |
| `.github/workflows/deploy.yml` | CI: teszt, majd publikálás GitHub Pages-re |
| `CHANGELOG.md` | változásnapló, verziónként |
| `docs/adr/` | architekturális döntések naplója (ADR), lásd: [docs/adr/README.md](docs/adr/README.md) |

## Futtatás helyben

- **Csak a kliens** (egyjátékos): nyisd meg az `index.html`-t böngészőben, vagy
  adj ki egy statikus szervert a mappában.
- **Többjátékos mód helyben:** `node server.js` (alapból a 8080 porton), majd a
  böngészőben `http://localhost:8080`. A fiókok ilyenkor a `data/profiles.json`
  fájlba mentődnek (nincs verziózva, lásd `.gitignore`).

## Vezérlők

- **Nyilak:** gyalogos mozgás; járműben vezetés (fel/le gyorsít-fékez, bal/jobb forgat).
- **E:** kontextusfüggő – ajtó közelében ház be/ki (külön belső szoba), jármű
  közelében be-/felszállás (autó / ló), járműből kiszállás. **Csónak (ADR-0022):** a partról
  (≤ 120 px) felszállás; a csónakból a víz széléhez közel (≈ 100–125 px-en belül) a part legközelebbi szabad
  pontjára kiszállás – csak olyanra, ahonnan újra beszállhatsz (`BOAT_LAND` = `BOAT_ENTER − 10`, `vehicleReach`) –, különben „Menj a partra a kiszálláshoz” üzenet. Ha kézben tárgy van, az `E` előbb
  azt teszi le (ismert szabály). **Télen (ADR-0025):** ha semmi más nem érvényes (ajtó, jármű, tárgy, kézbeli
  szabály), gyalogosan, szabadban, üres kézzel az `E` hóembert épít/folytat (a legalacsonyabb prioritás). **Ülve (ADR-0024):** az étteremben és a gyárban az `E` a menü kijelölt sorát
  erősíti meg (rendel / szövést indít / „Felállok” = áll fel), a fel/le nyíl a menüben lép (ülve nem mozgat);
  az iskolában, irodában és otthon az `E` feláll. Koppintás: a menüsorra = kijelöl + megerősít.
- **V:** utazás közben belső nézet / felülnézet (érintésen a jobb felső gomb); ◀ ▶ vagy húzás = körülnézés (ADR-0051).
- **M:** a teljes térkép nyitása/zárása (házban is, nézni); `Esc` és a ✕ zár; a kis térkép (bal felül, szabadban) koppintásra nyitja. Nyitva a játék áll; településre koppintva a játékos odamegy (ADR-0029).
- **T:** a napszak- és évszakváltás megállítása / elindítása (házban is); érintős módban a bal alsó
  HUD-gomb (`timeButton`, csak szabadban). Helyi, mentett (`cica.idofagy`). A napszaktól vagy évszaktól
  függő kód a `cycleClock()`-ot használja, minden más (lámpák, állatok, forgalom, szél) a `worldClock()`-ot.
- **Telefon (ADR-0016):** fekvő tájolás, csak érintéssel. Koppintás = cél (`handleTap`,
  `nav`): a játékos/jármű az útkereső (`findPath`) útpontjain odamegy; az `E`-gomb
  (jobb alul, DOM) az `onUse()`-t hívja. A nyíl mindig felülírja a célt; az egér
  pointer-eseményeit figyelmen kívül hagyjuk. Új, a világban megjelenő akadályt a
  `collectObstacles`-ba, az `isBlocked`-ba és az ütközésbe (`collideHouses`/`collideTrees`/
  `collideTerrain`; a tó/hegy kör-akadály, `World.circlesIn`) is vedd fel, hogy az útkereső
  kikerülje. A `findPath` a nagy körök (tó, hegy) körül kitolja a keresési ablakot.

## Látvány (2.5D izometrikus, ADR-0006–0008)

- A kirajzolás izometrikus (`iso`, `worldToScreen` magassággal); a világ `(x,y)`
  és a fizika változatlan. A nyíl-bemenet a képernyőhöz igazodik (`screenToWorldDir`).
- A takarás mélység szerint: `buildDrawList` összegyűjti a kamera körüli házakat,
  járműveket, hegycsúcsokat (`'hegy'`), táblákat (`'tabla'`) és szereplőket,
  `depthKey` szerint rendezve rajzol. **Új, a világban megjelenő dolgot a
  `buildDrawList`-be is vegyél fel, hogy helyesen takarjon.**
- Házak: `drawHouse` (oldalfalak + tető a `roofType` szerint), színek/magasság a
  seedből (`HOUSE_WALLS`/`HOUSE_ROOFS`/`ROOF_TYPES`).
- Világ (ADR-0017): a `world.js` generálja (régiók, városok, utak, táj); a `game.js` csak
  burkolja és rajzolja. Rajz: `drawGround` (zöld talaj, erdő, mező), `drawLakes`, `drawRoads`
  (görbe sávok, középvonal), `drawMountain` és `drawSign` (a rajzlistából), `drawHud`
  (város neve). A `World` lekérdezései (`housesIn`, `treesIn`, `regionAt`, `signsIn` stb.)
  **megosztott, cache-elt objektumokat** adnak: sosem módosítsd őket. A tényleges
  régiótípus `World.terrainAt(rx, ry).type` (a `regionAt().type` csak a szándékolt).
  A `vehicleSlotsIn` / `signsIn` hívásához képernyő-ablak méretű sugár kell (néhány ezer
  px; nagy sugárral lassú). A játék kezdőpontja `G.spawnPoint()` (a (0,0) város főutcája).
- Háztípusok (ADR-0010): `houseType(seed)` (lakóház/gyár/iskola/iroda/bolt/étterem),
  a speciálisok jele `houseSign(type, seed)` szerint az ajtó fölött (a gyár táblája a fajtája: RUHAGYÁR / JÁTÉKGYÁR / TELEFONGYÁR, ADR-0028); a belső `roomFor(type, seed)` –
  a lakóház berendezett (`drawBedroom`, felirat nélkül), a többi a típus nevével.
  Minden városban legalább `min(3, házszám)` speciális ház van (ADR-0020): a `townHouses0` a nyers,
  seed szerinti kiosztás, a `townHouses1` a központhoz legközelebbi lakóházakat sorsolja át – ezért a
  `h.type` nem mindig egyezik a `houseType(h.seed)`-del; a típust mindig a `h.type`-ból olvasd.
  Funkciót mutató külső (ADR-0019): az alapterület marad; a tető-felépítmények (kémény,
  fűrészfog, óratorony, antenna, tetődoboz, tetőperem, terasz) a `World.houseFeatures(type)`
  táblából (`HOUSE_FEATURES`) jönnek, a `drawRoofFeatures` rajzolja; a falrészleteket
  (ablakok, gyári kapu, napellenző, lámpás) a `drawWallDetails` + `windowSlots` adja.
  **Új felépítmény a `HOUSE_FEATURES`-be kerül** (a `silhouette`/`coversDoor` onnan olvassa,
  így a takarás vele marad egy forrásból), a rajza a `drawRoofFeatures`-be. A bejegyzésnek
  **meg kell adnia a rajz kiterjedését**: `up` (ennyi px-szel nyúlik a rajz a `z + top` fölé:
  füstpöf, hátsó sarok) és `rw` (a teljes rajz fél-szélessége); az egész alapterületen futó
  felépítményhez `foot: true`. A tábla befagyasztott; a smoke teszt a rajzolt pontokat méri
  a `World.silhouette`-hez (≤ 1 px), így a rajz nem takarhatja szomszéd ajtaját.
- Házrajz (ADR-0011): csak a kamera felőli falak (`visibleWalls`) + körvonal
  (nem átlátszó), nagy ajtó. Fák és állatok (ADR-0012): `treesIn`/`collideTrees`
  (ütközés), `animalFor`/`animalPose` (kóborló kutya/macska, a seedből + időből).
- Szoba-interakciók (ADR-0013): `bedroomLayout` egy forrásból (rajz + interakció);
  az `onUse` a szobában: ágy (E → alvás, `inBed`), szekrény (E → `holding`, egy
  tárgy a kézben), kijárat (E). A `hold`/`bed` a hálózaton is megy (a szerver
  `cleanState`-je átengedi), így a többiek is látják.
- Ülés, menü, szövés, NPC-k (ADR-0024): oldal-helyes ülés – `seatsOf(t)` (É/D/Ny/K, az asztal szélétől `SEAT_GAP` = 20 px),
  `pickSeat(tables, rw, rh, px, py, occupied)` (a legközelebbi **szabad** hely, az asztal SZÉLÉTŐL ≤ `SIT_RANGE` = 44 px; nincs → „Foglalt”),
  `placeAt(t, side, hw, hh)` (a tétel helye az asztalon, a játékos oldalán), `occupiedSeats(r)` (az NPC-k helyei; a `r.occupied`
  felülírja, tesztre); leüléskor a játékos az ülőhelyre kerül (`player.seat`), felálláskor onnan indul. A nem-lakóházi szobák
  nagyobbak (520–640 × 380–480), az asztalok is (pad 76×40, étterem 112×64, iroda 104×56, szövőszék 110×70, konyhaasztal 130×73);
  a `roomScale(r)` minden szobát kicsinyít, ha nem fér (a koppintás is ezzel számol). Étterem: `MENU` (6 tétel), `player.meal`
  (`sel`, `dishes`, `eating`), `orderDish` (levonja az árat, `ORDER_TIME` 2,5 mp múlva kész, ≤ `MENU_MAX` = 4 tétel), `eatDish`,
  `drawDish`/`drawDishes`; a `drawMeal` megszűnt. Gyár (módosítva: ADR-0028): három fajta a ház seedjéből (`factoryKind(seed)` → `'ruha'`/`'jatek'`/`'telefon'`, `factoryProducts(kind)`),
  a termékek a `PRODUCTS[kind]` táblában (`label`/`time`/`pay`; 15 termék: ruha 6, játék 5 (NINTENDO konzol is), telefon 4; a szvetter megszűnt, a `WEAVE` nincs), minden termékhez ikon (`drawProductIcon(name, cx, cy, size)`, `PRODUCT_ICONS`; **új termékhez ikon is kell**),
  `player.weave` (`{ sel, kind, t, done, last }`), `startWeave`/`weaveTick`, `drawLoom(cx, cy, w, h, kind, p, tm, o = { made, done, last })` (ruhagyárban szövőszék, máshol futószalag; „N DARAB KÉSZ” számláló, kimeneti tálca); `earnTick` csak az irodában fizet. A menü
  vezérlése közös (`menuKind`/`menuActive`/`menuNav`/`menuConfirm`/`menuLayout`/`menuTap`), a billentyű, az `onUse` és a koppintás
  ugyanazt hívja. A `standUp()` törli az étel-/szövésállapotot (a félkész darab elvész). NPC-k: `roomNpcs(r, t)` tiszta függvény
  (ház seed + idő, nincs `Math.random`; iskola 3–5 diák + tanár, étterem 2–4 vendég + pincér, bolt 2–3 vásárló + eladó
  (`shopLayout.cashier`), iroda/gyár 2–3 dolgozó; lakóházban nincs); kliens-oldali, nem szilárdak, a hálózaton nem mennek.
  **Egy elrendezés-forrás:** a rajz, az `onUse`, a koppintás, az NPC-k és az ülés is ugyanabból a `*Layout`/`roomTables` függvényből
  olvas – új bútor/asztal oda kerüljön. **Perf-őr:** a `drawInterior` NPC-kkel egy teljes szobára ≤ 4 ms a smoke tesztben (kamu ctx).
- Gazdaság és szobák (ADR-0023, bővítve: ADR-0024): a `game.js` kliens-oldali gazdasági egysége: `FOODS` (ár/címke), `player.money`
  (induló 500 Ft), `player.basket` (kosár) / `player.bag` (szatyor), `fridges[houseSeed]` (hűtő, ≤ 24 db);
  `checkout`, `fridgeStash`/`fridgeTake`/`useFridge`, `eatHeld`, `earnTick` (az iroda asztalánál ülve 5 mp-enként
  +10 Ft; a gyárban a szövés fizet, ADR-0024). Mentés localStorage-ban: `cica.wallet`, `cica.bag`, `cica.fridge`, `cica.hand` (a kézben tartott étel; `loadEconomy`/`saveEconomy`);
  a betöltés korlátos (`Number.isSafeInteger`, pénz ≤ 1e9, szatyor ≤ 99/fajta, hűtő ≤ 24, hűtőkulcs csak számjegy); két lapon az
  utolsó mentés nyer. **Étellel a kézben kint az `E` a szatyorba teszi vissza (`foodToBag`), nem a földre** – a szerver
  `ITEM_NAMES` nem fogadná el (szerverváltozás nincs). Nincs hálózat/szerver: a pénz, szatyor, hűtő, evés helyi. A HUD-ot a
  `drawEconomyHud` rajzolja (pénz, szatyor, kosár, üzenet): kint jobb felül, házban egy rövid sorban bal alul, a szoba alatti sávban
  (`drawIndoorEconomy`), hogy ne takarja a szobát. A zónák **egy elrendezés-függvényből**
  jönnek, amit a rajz és az `onUse` is használ – **új zónát oda vegyél fel**:
  - `shopLayout(rw, rh)` (+ `drawShop`): `shelves`, `goods`, `counter`, `basketSpot`, `exit`. `E`: kijárat (≤ 40) →
    áru (≤ 40, egy darab a kosárba) → pult (≤ 56, `checkout`) → kosárzóna (≤ 40, utolsó tétel vissza). A kosár
    belépéskor/kilépéskor törlődik.
  - `homeLayout(rw, rh)` (a `bedroomLayout` ide delegál): ágy, szőnyeg, szekrény + `items`, `fridge`,
    `kitchenTable` + `chair`, `exit`. A lakóház szobája 620–720 × 440–520 px (`enterHouse`), kis képernyőn
    `roomScale` kicsinyíti. `E`: kijárat (≤ 40) → ágy → hűtő (≤ 48, `useFridge`) → asztal (széltől ≤ 44, `SIT_RANGE`: étellel a
    kézben a közeli oldalra leül és eszik, `player.eating`, `EAT_TIME` 3 mp, `eatPose`/`drawEatArms`) → szekrény-tárgy (≤ 42).
- **Tanya-szoba és kezek (ADR-0038, felváltja a kinti udvart):** a tanya-házba belépve a teljes képernyős gazdaság-szoba (`farmLayout`, `drawFarm`) látszik; a kinti udvar kikapcsolva (`yardsOn = false`, a lenti udvar-leírás csak a megmaradt kódra vonatkozik). Kezek: `drawPerson` záró `pose` argumentuma, `startAct(k)`/`ACT_T`/`armsFor`/`playerPose`/`npcPose`. **Új mozdulat:** `ACT_T` + `armsFor` ág + `startAct` a cselekvésnél.
- Családok (ADR-0047): `familyAct(seed, t, cyc)` (éjjel `alszik`, nappal `disz`/`tarsas`/`eszik` 50 mp-enként), `familyNpcs` (a `roomNpcs` lakóház-ága; `fam: true`; a játékos otthonában nincs), `playBoard`/`joinDecorate`/`drawBoardGame`/`drawSleeper`, az `onUse` lakóház-ágában a csatlakozás. A teszt a `setFamilyAct`-tal pineli. **Új családi tevékenység:** `FAMILY_ACTS` + `familyNpcs` ága + `drawNpc`/`drawNpcThings` + csatlakozás az `onUse`-ban.
- Tanya-zsákok (ADR-0046): `player.feedSack` (≤ `FEED_SACK_MAX`) és `player.prodSack` (≤ `PROD_SACK_MAX`), `useFeedBox`/`feedAnimal`/`collectAnimal`/`unloadProd`, `COW_CYCLE`/`makesOf(seed, i)` (a tehén tej → vaj → smoothie; `animals[i].n`), `cica.sacks` (`packSacks`/`cleanSacks`/`applySacks`, `buildProgress().sacks`). Új állati termék: `FOODS` + `drawGood` + `ANIMALS`/`makesOf`. A hűtő és az eladás a szatyor + termékzsák együttes tartalmából dolgozik (`carried`/`takeCarried`), a konyhaasztalnál a szatyorból is lehet enni (`eatRows`/`eatFromBag`, `player.list.kind 'eves'`).
- Falu, tanya, eladás (ADR-0027): a `world.js`-ben a település típusa `'varos' | 'falu'` (`townKindAt(x, y)`, `C.VILLAGE_PROB` 40%,
  `VILLAGE_R_MIN/MAX` 270–350 (ADR-0048); a (0,0) kezdő település mindig város). A falu alaprajza `villagePlan(rx, ry)` (főutca + kereszt-utca +
  rövid déli utca, két házsor, ~4 ház; a sugár a csatlakozó utakhoz igazodik), a házak `buildVillageHouses`, a típus `villageType(seed)`
  (lakóház ~60%, tanya ~25%, bolt ~15%), kötelező: 1 bolt + 2 tanya (a `townHouses1` falu-ága osztja ki: a **tanyák az északi sorba** kerülnek, a déli sorban nincs tanya; ADR-0030). A falu házai: lakóház, bolt, tanya és (a falvak felében) étterem (ADR-0048; `addVillageHouse`, `addHouse` a városban; a sugár 270–350). A `tanya`
  háztípus csak faluban van (`HOUSE_TYPES`, nem „speciális” a városi kiosztásban; gabonasiló a `HOUSE_FEATURES`-ben). A tanya belseje lakószoba (`roomFor('tanya')` berendezett); a gazdaság a **szabadtéri
  udvaron** volt (ADR-0030; a kinti udvar kódját törölte az ADR-0044 – a gazdaság a tanya-szobában van, ADR-0038): a `World.farmyardOf(house)` (kerítéses udvar-elrendezés) a `world.js`-ben megmaradt, de a `game.js` nem használja. A `collideFences`/`solidRectsNear` ma már csak a strand szilárd építményeit (kocsi, bódé, fülke) kezeli (a `collectObstacles` `rects` kulcsa). A vetőmag-menü kint nincs. Állapot: `farm[houseSeed] = { plots: [{ crop, t0, watered } | null ×6], animals: [{ fed, ready } ×3] }`,
  minden idő `worldClock`-időbélyeg (a növény kint is nő; nincs büntetés), a `farmNow()` a visszaugró órához igazítja. `PLANT` (répa 40 /
  paradicsom 60 / uborka 80 mp), `sow`/`waterPlot`/`harvestPlot`/`plotPhase`; `ANIMALS` (2 tyúk 45 mp → tojás, tehén 90 mp → tej),
  `feedAnimal` (takarmány a ládából, a kézben)/`collectAnimal`/`animalState`; vetőmag-menü `menuKind() === 'mag'`. **Eladás:** a
  `shopLayout().sell` zóna (`shopTarget`), `SELL_PRICE` (a bolti ár fele, 5-re kerekítve), `sellable`/`sellKind` (a fajta teljes készlete). **Mentés:**
  `cica.farm` – tömör alak (`packFarm`/`unpackFarm`: `farm[id] = [[ágyás ×6: null | [növény-index, t0, öntözve 0/1]], [[fed, ready] ×3]]`),
  a betöltés korlátos és tisztított (`/^\d+$/` kulcs, ≤ `FRIDGES_MAX`, ismert növény, véges időbélyeg, a jövőbeli a mostanira vágva, 6 ágyás, 3 állat).
  **Fiók:** a `buildProgress().farm` ≤ `ACCT_SYNC_MAX` tanyát visz (~170 karakter/tanya, a `fitProgress` 45 000 karakter fölött a tanyák → fák → hűtők végét elhagyja; a szerver határa 50 000), az
  `applyProgress` ugyanazon a tisztítón megy át, kijelentkezéskor a tanya törlődik. **Új, ház-seedhez kötött mentést korlátosan és
  tisztítva vegyél fel** (a térkép változásakor az ilyen mentések elárvulhatnak).
- Napszak, évszak, hóember (ADR-0025): a `world.js` tiszta `World.dayInfo(t)` (`{hour, daylight}`) és
  `World.seasonInfo(t)` (`{id, name, p, next, prev, blend}`; `C.DAY_LEN` 240 s, `C.SEASON_LEN` 480 s, év 1920 s) a
  közös világórából jön, nincs szerver. **A napszaktól/évszaktól függő kód a `cycleClock()`-ot hívja** (megállítva
  `frozenT`, különben `worldClock() + cycleOffset`; `T` / `timeButton`, `cica.idofagy`), a lámpák, állatok, forgalom és
  a szél (`windInfo`) a `worldClock()`-ot. A `?ido=<mp>` a megadott időről indít (a tesztben `setWorldClock`-kal pinelj).
  Éjszaka: `drawNight` a `drawCity` végén (nappal/házban azonnal visszatér), fényei `nightLights` (≤ `NIGHT_MAX` =
  60), egy fél felbontású offscreen rétegből `destination-out`-tal kivágva, tartalék: sima sötétítés; **új fényforrást
  a `nightLights`-ba vegyél fel**. Az ablakfényt a `houseLit`/`drawWindows` adja. Évszakos `drawTree`
  (`treeTint`/`treeSway`), `snowCover(t)` a talajon, a `drawLeaves` részecskék (`LEAF_MAX` 80, `FLAKE_MAX` 120) a
  `drawNight` előtt rajzolódnak. HUD: `drawSkyHud`/`skyHudText`. **Hóember:** `snowmen` (`cica.snowmen`, ≤ 40),
  `canBuildSnowman`/`buildSnowman`, `snowmanMelt`, `drawSnowman`; a rajzlistában `'hoember'`; **mint minden új,
  világban álló elem, a `buildDrawList`-be és a `collectObstacles`/`isBlocked`-ba is felvéve** (`collideSnowmen`
  a gyalogos ütközéshez). Helyi, nem hálózati, a szerver változatlan. Perf-őr: a smoke teszt a `drawCity` 4K
  kimenetét éjjel és mind a négy évszakban méri.
  **Hűtő-panel és fiók (ADR-0026):** az `E` a hűtőnél panelt nyit (`player.fridgeOpen`, `menuKind()` = `'hut'`, `fridgeRows`/`fridgeConfirm`/`drawFridgePanel`; a gyors művelet `useFridge`; ADR-0052: ikonrács, `fridgeGrid`, `menuNavSide`, `fridgeToBag`). A kliens fiókja a meglévő szerver-protokollon (`register`/`login`/`auth`/`save`, token, `rev`): `acct` (`cica.acct`), `acctLogin`/`acctRegister`/`acctLogout`/`acctOnOpen`/`acctTick`, a mentett állás `buildProgress`/`applyProgress` (tisztítva, `applyEconomy`/`cleanSnowmen`), DOM-űrlap `initAcctUi`. Belépéskor a szerver állása nyer, token-újratöltéskor a nagyobb `rev`; a mentés `{"t":"save"…` alakú (a szerver csak így fogad nagy üzenetet), ≤ 150 ház hűtője/fája. **Új mentendő játékállást a `buildProgress`-be és az `applyEconomy`-ba (vagy `applyProgress`-be) is vedd fel.** Szerverváltozás nincs.
  **Karácsonyfa + dísz-szekrény (otthon):** `homeLayout` `tree`/`treeSlots`/`cabinet`/`ornSlots`; a `holding` `'disz0'..'disz2'`, a fán lévők `xmas[houseSeed]` (`cica.xmas`, `loadEconomy`/`saveEconomy`); `takeOrnament`/`hangOrnament`; `leaveHouse` a kézben lévő díszt a szekrénybe teszi vissza (a szerver `ITEM_NAMES` nem fogadná el). Szerverváltozás nincs.
- Sziget, tenger, térkép, ipari negyed (ADR-0029): a világ véges, 5×5 régió (`World.islandBounds`, `inIsland`, `townsOnIsland`);
  a `World` lekérdezései a szigetre szűrtek (a szűretlen: `World.gen`, csak a tesztnek). A szigeten nincs tó magától: a
  `forcedLake()` egy nem-város régióban kényszerít egyet (a csónaknak). **Ipari negyed:** `industrialSide(rx, ry)` (`'w'`/`'e'`) –
  a kis városok 2–3 gyára (a speciálisak 40–60%-a) az ipari oldalon csoportosul, minden csere a takarást ellenőrző `swap`-en át.
  **Tenger:** `COAST_MARGIN` = 60, `clampToIsland`, `collideCoast` (gyalogos/jármű/ló a parton megáll, csúszik; a forgalmi lökés és
  a kiszállás sem visz a tengerbe), `isBlocked` a tengert foglaltnak veszi, a koppintás a part legközelebbi pontjára vezet;
  `drawSea()` a `drawCity`-ben a talaj és tavak után, az utak előtt (a parton átlógó déli hegy `drawCoastMountain`). **Térkép:** izometrikus
  rombusz; `buildMapBase` az alapot (táj, utak) egyszer offscreen vászonra építi, az ikonok/nevek képkockánként (`mapTowns`,
  `drawTownIcon`) rajzolódnak; `drawMiniMap` (bal felül, `miniMapBox`), `drawFullMap`, `mapOpen` (nyitva a játék áll),
  `mapTap` (település → cél, „IRÁNY: …”). Távoli célhoz `roadRoute` (Dijkstra az országutakon), elakadáskor `navRetry`
  (12 hiábavaló próba után feladja). Házban érintős módban nincs térkép-gomb. Új, a szigetre kerülő elemet a szigetszűrt
  lekérdezésekből olvasd. Tesztek: `tests/world.test.js`, `tests/smoke.test.js`.
- Busz, vonat, vasúti átkelő (ADR-0040, 0049, **0050**): `World.transit()` → `lines` (zárt körjáratok: `path`/`cum`/`len`, `stops` (`hub`, `side`), `segs` menetrend-szakaszok, `offs`, `period`) és `gates`; tiszta függvények: `transitAt(line, k, t)`, `transitCars` (kocsinként), `transitNext`, `gatesIn(x, y, r)`, `gateState(g, t)` → `{ red, arm, blink, left, since }`, `onTracks(x, y, pad)`. Átkelő: `kind 'vonat'` (sorompó + lámpa) / `'busz'` (csak lámpa); a zárás a menetrendből jön. A buszsáv az úttest MELLETT fut. A forgalom a `traffic.js` `limits`/`exitClear`/`joinNext` szabályaival áll meg; a játékosé: `transit.js` `collideGates`, `gateAhead` (koppintásos vezetés), `checkTransitHits` (a busz / vonat oldalra tol). Rajzlista: `'transit'` (`part`, `loco`), `'megallo'`, `'sorompo'` (`g`, `m`, `st`). Nem mentett, nem hálózati. **Új vonal a `transit()` `plans` / `trainRegs` listájába kerül (az átkelők maguktól jönnek létre); új, a világban álló dolog ne kerüljön a pályákra (`onTracks`); minden változásnál `tests/transit.test.js`.**
- Belső nézet (ADR-0051): `player.ride` alatt a `draw()` a `drawRideView()`-t hívja (`rideViewSync`/`rideViewOn`; `V` / `rideViewButton` vált felülnézetre), a `drawRideHud` a fülkét és a feliratokat rajzolja. Kamera: `rideCamera` + `rvSetCam`; vetítés `rvPt`, vágott sokszög `rvPath`/`rvFill`, doboz `rvBox`/`rvFrus`/`rvBoxes`, kamera felé forduló rajz `rvSprite`, szín mindig `rvCol(hex, fény, távolság, önfényű)`. Körülnézés: nyíl / húzás (`rideView.yaw`, ±`RIDE_LOOK`). **Új rajzlista-típushoz `RIDE_DRAW[típus] = (e, d) => …` is kell** (hosszú dolognál `RIDE_SPLIT`), a füstteszt jelzi, ha hiányzik.
- Átöltöző (ADR-0041): a strandi fülke `E`-je `changeClothes()` – `swim`, `stash` (a ruhák a fülkében), `outfitCode()` fürdőruhában `'f'`; a `packClothes`/`applyClothes` `swim` jelzővel menti. Fürdőruhában a `buyCloth` a `stash`-re dolgozik.
- Istálló és otthonok (ADR-0063): az `istallo` háztípus és a `home: true` lakóház minden településen (`buildTownHouses1` → `finish`, mindig a lista végén, új házként); `isHome(h)` = jelzett ház vagy `home.seed`; a cégtábla mindig a `signFor(h)`-ból. Ló az utak mellett nincs. **Új, minden településre kerülő ház a `finish`-be.**
- Sebességkorlát, forgalom, parkoló járművek (ADR-0042): `World.speedLimit(road)` (utca 30, országút 60/70), az országúti korlát-tábla `t_…_orszag` (`kind 'seb'`); a `traffic.js` `KMH`, `uTurn` (zsákutca / hosszú állás látótéren belül: megfordul, nem tűnik el), `CROWD_R/N`, `TOWN_MAX`, `APPROACH`; a `vehicleSlotsIn` járművei az úton kívül (`VEH_GAP`), városi utcán is (`v_u_…`). **Új forgalmi szabály a `traffic.js`-be + teszt.**
- Táblák, zebra (ADR-0043): `World` `buildExtras` → `signsIn` (`t_x_…`: `iskola`, `kanyar` (`text` L/R), `stop`, `fout`) és `World.zebrasIn`; a `game.js` `drawRoadRuleSign`/`drawWarnSign` (`iskola`), `drawZebras` (a `drawCity`-ben a `drawRoads` után). **Új tábla-fajtát a `buildExtras`-ba, a `drawSign`-ba és a tesztek fajta-listáiba is vegyél fel.**
- Ligetek, átszállás (ADR-0062): az átfutó állatok ligettől ligetig futnak: `World.crossingRun(c, t, boost)` (úti átkelő) és `transitAnimals` (pálya), a hely a `groveLeg`-ből; a ligetek fáit a `World.treesIn` is adja (a `World.gen` nem), lista: `World.grovesIn`. A `crossingAnimal` csak az úton töltött szakasz (forgalom, ütközés). A buszmenetrend az átszállónál bevárja a vonatot (`TRANSIT.MEET`). **Új, a világban álló dolognál a `groveLeg` szabad-hely vizsgálatát is bővítsd.**
- Szereplők: `drawPerson` / `drawCarSprite` / `drawHorseSprite` (árnyékkal).
- Ami a játékosnál van (ADR-0052): `packs()` → `drawIndoorEconomy`/`drawOutdoorEconomy` (kosár, szatyor, takarmány- és termék-zsák ikonokkal). **Új hordozható tároló a `packs`-ba kerül.**
- Áruház (ADR-0036, átrendezve: **ADR-0052**): a bolt szobája 760–820 × 560–600; `shopLayout(rw, rh, season)` → `shelves` (`dept`, `goods` 54 px-es ikonokkal, `zone`), `counter`/`cashier` (pénztár a kijáratnál), `sell`/`buyer` (felvásárló), `basketSpot`; `shopTarget` mondja meg, mi van az `E` alatt (rajz + `onUse`). Minden áru (`wareOf`: étel / `CLOTHES` / `DECOR`) a kosárba kerül (`takeWare`, `basketAdd`), a `checkout` osztja szét; `openBasket` = kosár-panel (`player.list`, `kosar`). Ikon: `drawWare(id, x, y, size)`. Szezonális készlet: `SEASONAL`/`inStock` (ami nincs, az a polcra sem kerül). A `ruha`/`butor` panel megszűnt (a régebbi leírások állvány- és panel-részei elavultak). **Új áru:** `FOODS` + `drawGood` + `FOOD_SHELF`, vagy `DECOR` + `drawDecor` (a `cat` a részleg, soronként 12 ikon fér).
- Strand (ADR-0035): `World.beach()` (a nyugati parton egy hely; `null`, ha nincs; `sand`, `bay`, `pier`, `booth`, `truck`, `cabin`, `loungers`, `buoys`, `spawn`, `landing`; `World.inBay`, `inBeachSand`) – a `game.js`-ben `beachNear`, `beachSolids` (kocsi, bódé, fülke → a `yardFenceRects`-be),
  `beachTarget` (E: napágy `lieDown` / fagyi / bérlés / fülke), általános lista-panel `player.list` (`menuKind() === 'lista'`, `openList`, `listConfirm`, `drawListPanel`), `buyIce` (a `holding` `fagyi_*`, nem étel), `rentPedal`/`endRental`/`rentalTick` (`kind 'csonak'` + `ped: true`, nem mentett),
  `movePedal`/`clampToBay` (az öböl), `drawPedalBoat`, `drawBeachGround`, `pushBeachItems` (`'strand'`). **Új szilárd strand-elem a `beachSolids`-ba és a `pushBeachItems`-be, új zóna a `beachTarget`-be.**
- Sziget és homokvár (ADR-0037): (méretek: **ADR-0053**: homok 708 × 1600, öböl 1876 × 1560; `isles = [isle, seal]`, `player.isle` = a sziget sorszáma, `curIsle`/`isleNear`; `seals`, `feedSeal`/`sealMood`/`sealSwim`/`drawSeal`) `beach().isle` (korong az öbölben), `bounce` (ugrálóvár), `castles` (4 telek). `landOnIsle`/`boardParked` (`rental.parked`, `player.isle`: a `clampToIsland` a korongra szűkít), `startBounce`/`endBounce`/`bounceLift`, `buildCastle`/`castles` (`cica.castle`, `cleanCastles`), `drawSandCastle`/`drawBounceCastle`/`drawPalm`/`drawIsleGround`, `pushIsleItems`. **Új szigeti elem a `pushIsleItems`-be és a `beachTarget` szigeti ágába.**
- Iskola (ADR-0034): padhoz ülve `newQuiz()` feladat (`player.quiz`; `kep`/`betu`/`szam`, 3 válasz), `menuKind() === 'iskola'`, `drawSchoolPanel`, `answerQuiz(i)` (⭐ + `STAR_PAY`; minden `BADGE_EVERY`. csillag jelvény + `BADGE_PAY`, `schoolLevel()` 2 az első jelvénytől), `school.stars` (`cica.school`, `cleanStars`, `buildProgress().school`), a tanár 👏-buborékja (`schoolCheer`). A tanult betűk: `learn.letters` (szülői menü, ADR-0066; alapból `SCHOOL_LETTERS`), a szavak: `schoolWords(level)` a `SCHOOL_POOL` és a `LEARN_PICS` ismert betűs szavaiból – **új képes szó a `LEARN_PICS`-be (`learn.js`)**. A számkör `learn.max`; 10 fölött a panel kisebb almákat vagy tízes érméket rajzol. A tábla régi példái (`makeMathProblems`) díszként maradtak.
- Otthon és bútor (ADR-0033): `home.seed` (az otthon ház-seedje, `claimHome`/`isHome`; a `homeLayout().claim` lábtörlő), `DECOR` (8 bútor, fix ár), `decor.own`/`decor.placed` (6 hely: `homeLayout().decorSlots`), `buyDecor(id)`, `useDecorSlot(i)`;
  a boltban `shopLayout().furniture` (E → bútor-panel, `menuKind() === 'butor'`, `drawFurniturePanel`); rajz `drawDecor(id, cx, cy, size)`. Mentés: `cica.home` + `cica.decor` (`cleanHomeDecor`, korlátos), `buildProgress().home/.decor`. **Új bútorhoz** a `DECOR`-ba és a `drawDecor`-ba kell felvenni.
- Saját boltok (ADR-0061): háztípus `'uzlet'` (BOLTSOR; minden településen egy, új házként: városban a `finish` előtt, faluban a `finish` legvégén, ADR-0068; településenként külön boltok: `rows.js`), `shops.js`: `bizOwn[id]` = szívek (`cica.shops`, `cleanBiz`, `buildProgress().shops`), `openBiz`, `player.shop` (`menuKind() === 'sajat'`), `bizView` (gombok: rajz + koppintás). **Soronként más boltok (ADR-0071):** `BIZ` = az első sor 12 boltja, `BIZ2` = a második sor, `BIZ_ALL` = mind; hogy egy település melyiket kapja, a `rowKind`/`rowShops` adja, a későbbi sorok helye mentett (`rowPlaces`, `rowPins`; `masodik`, `harmadik`, `negyedik`, `otodik`, `hatodik`, `hetedik`, `nyolcadik` mező; **új témás sor:** `BIZ…` lista + `ROW_KINDS`/`ROW_SAVE`/`ROW_THEME` + `TEMA`, ADR-0074) (üres sor és hely: „HAMAROSAN NYITUNK”). Ami minden boltra szól (mentés, ár, dísz), a `BIZ_ALL`-on menjen végig. **Új bolt a második sorra:** `BIZ2` vége + `piacOrder` ág + `PIAC_THING` + rajz. **Új bolt az első sor mintájára:** `BIZ` + `BIZ_PRICE` + `bizLayout` hely + `bizOrder`/`bizStage` ága + `drawBizProduct`/`drawBizBubble`; új gomb a `BIZ_THING`-be (ikon vagy `drawBizThing` ág).
- TÁSKÁM (ADR-0060): `bag.js` – `bagSections()` (a lap adata), `bagWatch`/`drawBagFx` (repülő „+N”, pénzváltozás), `drawBagButton`/`bagTap`, `B`; nyitva (`bagOpen()`) a játék áll. A `packs()` csak a boltban (kosár) és a tanyán (rekeszek) ad sort. **Új tárolót a `bagSections`-be, a `bagSnap`-be és a `bagCount`-ba, új kézbe vehető tárgyat a `HAND_LABEL`-be vegyél fel.**
- SZÜLŐI MENÜ (ADR-0064, 0065): rejtett: a kis térkép vagy a BOLTSOR felirat 3 mp-es nyomva tartása / `Shift+P`; a súgó szándékosan nem említi. Lapok: pénz, boltsor, idő, tanya, iskola. **Bolti árat mindig `bizPrice(id)` / `bizPay(id)` adjon, sose állandó** (`bizSet`, mentve az `arak` mezőben). **Új lap:** `CHEAT_TABS` + `cheatPages`, és amit átír, a `cheatSnap`/`cheatUndo` párba is. Nyitva (`cheatOpen()`) a játék áll.
- Tanulás a boltokban (ADR-0066): három vevőből egy sima, egy feladatos (`o.task`: burgeres `mem`/`nem`/`jo`, cukrászda `gyertya`/`nev`/`kinek`), egy a pénztárnál fizet (`s.cash`). A pult mögött a mostani lépést a `bizNow(s)` adja, nem közvetlenül a `bizStage`; a gombok képe / szava: `bizThing(k)`. **Olvasni és írni csak a `learn.letters` betűiből álló szót szabad kérni** (`learnKnows`). **Új feladat:** `LEARN_TASKS` + `learnOrder` + `learnStage` + `drawLearnBubble`/`drawLearnProduct`.
- Súgó (ADR-0059): `help.js` – `helpNow()` (mit tesz most az `E`; az `onUse` sorrendjében), `helpPlace()` → `HELP_PLACES`, `helpControls()`; a ❓ gomb / `H`, nyitva (`helpOpen()`) a játék áll. **Új `onUse`-ág: a `helpNow`-ba is; új hely / háztípus: `HELP_PLACES` + `HELP_DOOR`; új menü: `HELP_MENU`. Kiadásnál a `GAME_VERSION` / `GAME_DATE` a CHANGELOG legfelső sorával egyezzen (docs.test.js).**
- Vadak a pályán (ADR-0058): `World.transitAnimals(t, x, y, r)` / `animalSpot(line, i)`; a jármű hátralévő távolsága vezérli őket, sosem érhetők el; a `pushTransitItems` teszi a rajzlistára (`'allat'`, `alpha`-val).
- Körforgalmak (ADR-0057): `World.roundsIn` / `roundsOn(útId)` / `roundPath(R, i, j)`; a `traffic.js`-ben `nextRound`, `roundBusy` (elsőbbség), `roundExit`, `c._rnd` / `c._path` / `c._out`; a rajz és az ütközés a `rounds.js`-ben, egy elrendezés-forrásból (`roundLayout`). Kamu világnál (teszt) a `roundsOn` / `roundsIn` is kell. **Új, a világban álló dolog ne kerüljön a körbe** (`World.onRoad` a körre is igaz).
- Napi akció (ADR-0056): `saleOf(seed, cyc, owned)` → legfeljebb 4 drága (≥ `SALE_MIN`), még meg nem vett ruha / holmi (étel sosem), belépéskor `player.inHouse.sale`; a bolti ár mindig `priceOf(id)` / `wareOf(id).price` (nem a táblák `price` mezője); plakát: `salePosters` (rajz + koppintás), `drawSalePosters`, `salePosterTap`. Teljes árral számoló tesztben `P_noSale()`.
- Állatkert (ADR-0045, belülről: ADR-0055): háztípus `'allatkert'` (jele ZOO; városonként legfeljebb egy, a `buildTownHouses1` a szalon után osztja ki, a `SPECIAL_TYPES`-ból kiszűrt); a `zoo.js`-ben `ZOO` (11 állat), `zooLayout` (kifutók + kijárat), `zooTarget`/`zooAct` (`E` a kifutónál: `enterPen`). Bent `player.pen`, `menuKind() === 'allat'`: láda / állat / kapu (`penNav`, `penAct`, `penTap`, `penLayout`), az állapot az időből (`penState`, `penMove`), az eleség csak a kifutóé, nem mentett. **Új állat:** `ZOO` + `drawZooAnimal` ága + `PEN` sor + `drawZooFriend` ága (a `zooLayout` 12 helyet bír).
- Fordulók (ADR-0054): `World.roadEnd(road, end)` (`null` / `'zsak'` / forduló), `World.turnsIn`; a `traffic.js` `endOf`/`turnGeom`, rajz: `drawTurn` (és a `rideview.js`). Új, a világban álló dolog ne kerüljön a fordulóba.
- A legfelső szintű nevek a kliens-scriptek között egyediek legyenek (közös globális tér; a smoke teszt ellenőrzi).
- Járműszalon (ADR-0032): a `world.js`-ben `'szalon'` háztípus (városonként egy, faluban nincs; a `buildTownHouses1` városi ága osztja ki az ipari negyed után; a `SPECIAL_TYPES`-ból kiszűrt); a `game.js`-ben `SALON`
  (5 autómodell + ló, fix ár), `salonLayout`/`drawSalon`/`drawSalonPanel` (az `E` a talapzatnál panelt nyit, `menuKind() === 'szalon'`), `buyVehicle(i)` (a jármű a `movedVehicles`-be kerül `own:<n>` id-vel, az ajtó előtt, `vehicleSpotNear`;
  ≤ `OWN_MAX` = 8). **Új háztípushoz kell:** `HOUSE_TYPES`, `HOUSE_FEATURES`, `houseSign`, `drawHouseIcon`, `WALL_STYLE` + `WALL_GLASS`, `roomFor`/`TYPE_LABEL`, a szoba rajza és az `onUse`-ág, és a tesztek típus-listái.
- Ruhák (ADR-0031): `CLOTHES` (a gyár 6 ruha-terméke, fix ár, `slot`, egybetűs `code`), `wardrobe`/`wear`, `buyCloth(id)` (vásárlás + felvétel / fel-levétel), `outfitCode()`; a bolt `shopLayout().rack` zónája
  (a ruhás polcról a kosárba, ADR-0052; a megvett ruhát a polcnál fel- / leveszi); a `drawPerson` záró `outfit` argumentuma (betűkód) rajzolja a ruhát. A kód a hálózaton a meglévő **`legs`** mezőben megy
  (`netState`; a fogadó `cleanOutfit`-tel tisztítja; nincs szerverváltozás). Mentés: `cica.clothes` + `buildProgress().clothes`. **Új ruhát a `CLOTHES`-ba, ikonját a `PRODUCT_ICONS`-ba, rajzát a `drawPerson`-ba vedd fel.**
- Autómodellek (ADR-0020): a `vehicleSlotsIn` minden autójának `model`-je (`CAR_MODELS`: kabrió, bogár,
  kupé, kisbusz, limuzin) és pasztell `color`-ja (`CAR_COLORS`) a seedből jön; a `drawCarSprite` záró
  `model` argumentuma a `CAR_DRAW` táblán át választ rajzot (ismeretlen/hiányzó = kabrió), mind lányos
  (szív, masni/virág, csillogó kerékagy). Az ütközési test (`VEH_BODY.auto`) minden modellnél ugyanaz.
- Forgalom (ADR-0020): a `traffic.js` szimulációja a játékos körül (`trafficViewR()` sugarú látótér), a
  forgalmi autók tömörek (`checkTrafficHits`: a játékos járműve kitolódik, sebesség ≥ `HIT_SPEED`-nél ×0,4
  + `camShake`, a forgalmi autó `sim.bump`-pal 1–2 mp-re megáll; lassan/állva a forgalmi autó enged, a
  játékos legfeljebb `TRAFFIC_NUDGE` px-t tolódik; gyalogosan kitolás, sebzés nincs), nem
  akadályok az útkeresőben, nem menthetők és nem mennek a hálózaton. Az álló járművek (parkoló +
  mozgatott, `trafficObstacles` → `view.obstacles`; a játékos járművét a `traffic.js` maga nézi) a
  forgalomnak akadályok: kikerüli vagy megáll, `BLOCK_FADE` mp után eltűnik. **Új, a világban álló
  jármű-féleséget a `trafficObstacles`-be is vegyél fel**, és ha a mozgatott járműveket módosítod,
  növeld a `vehiclesVer`-t (a gyorsítótár miatt). **Új közlekedési szabály a
  `traffic.js`-be kerül, és a `tests/traffic.test.js`-ben teszt is kell hozzá** (a szimuláció a `game.js`-től
  függetlenül, kamu `World`-del tesztelhető).
- Kar és étkezés: az `armTo` a kart `ARM_MAX`-nál (17 px) levágja és a tenyér tényleges helyét adja vissza (a kézben lévő dolgot oda rajzold); az ülőt a `seatDraw(t, side)` rajzolja az asztalhoz húzva (É-on `clip`-pel az asztal mögött), a saját tányér a `platePos(t, side)`, az evő kezek a `drawEatArms`.
- Patkónyom: a `tracks` szakasz `hoof: true` (ló); fehér átkelő-lámpa: `gateWhite(g, st)`.
- Keréknyom (ADR-0021): a `game.js` `tracks`/`updateTracks(dt)`/`drawTracks()` egysége a játékos autójának
  (`kind 'auto'`) letért, mozgó szakaszaiból két csíkot rajzol a talajra (pontpár / 14 px, ±18 px, ≤ 600
  pontpár; visszatérés/kiszállás után 6 mp alatt lineárisan halványul és törlődik). Kliens-oldali, nem
  mentett, nem hálózati; a `drawCity`-ben a `drawRoads` után, a rajzlista előtt rajzolódik (a talajon fekszik,
  nem kerül a `buildDrawList`-be). Tesztek: `tests/smoke.test.js`.
- Csónak (ADR-0022): a `world.js` `boatSlotsIn` (tavanként 1–2 csónak, a tó-unió szélétől 60–110 px-re) /
  `inWater(x, y, margin)` / `nearestShore(x, y, maxDist)`; a `game.js`-ben `kind 'csonak'` jármű (`VEH.csonak`,
  a sebesség az autó ~⅓-a; `VEH_BODY.csonak` 68×28; `vehType` → `'boat'` a rajzlistában). A csónak **mindig a
  vízben marad**: `moveBoat` 6 px-es részlépésekkel, `World.inWater(…, BOAT_WATER = 22)`, a part mentén
  csúszik/megáll (nincs `collideHouses`/`collideTrees`/`collideTerrain`, a forgalomnak nem akadály);
  koppintásnál `clampToWater`. Beszállás `BOAT_ENTER` = 120 px, kiszállás: `nearestShore(…, BOAT_EXIT, accept)` a `BOAT_LAND` = 110 px-es testtávolsággal (mindig újra beszállható); koppintásnál a `clampToWater` a csónak saját tavára vág; rajz `drawBoatSprite` + `boatBob`. A `kind` a szerveren változtatás nélkül átmegy (nincs
  szerverváltozás); a régi kliens autónak rajzolja. Tesztek: `tests/world.test.js`, `tests/smoke.test.js`.
- Átkelő állatok, táblák, lámpák (ADR-0018): a `world.js` tiszta, időparaméteres függvényei
  – `World.crossingsIn` / `crossingAnimal(c, t)` (országúti átkelők, nyúl/őz/róka/tehén),
  `World.lightsIn` / `lightState(l, t)` (városi lámpák, 24 s ciklus), és a `signsIn` új
  fajtái: `'vad'`, `'tehen'` (figyelmeztető táblák). A `game.js`: `crossingAnimalsIn`,
  `checkAnimalHits` (enyhe ütközés: jármű ×0,4 sebesség + `camShake`), `drawWarnSign`,
  `drawLight`; a rajzlistában `'allat'` és `'lampa'` típus. Az időt a `worldClock()` adja
  (`Date.now()/1000`), a tesztben a `setWorldClock` írja felül. A lámpa **nem akadály**
  (nem kerül a `collectObstacles`-ba); egyelőre csak látvány.

## Munkafolyamat: code review minden commit előtt

Minden kódváltoztatás **commit előtt** független review-n megy át (a felhasználó kérése, 2026-12-25):

1. A teszteket (lent) lefuttatom, zöldek.
2. Egy **külön subagent** (friss kontextus, csak olvas, nem szerkeszt) átnézi a diffet (`git diff`) és a kapcsolódó kódot: valódi hibák, szélső esetek, mentés/hálózat épsége, a CLAUDE.md szabályai, tesztek hézagai. Csak ellenőrzött találatot jelent, súlyosság szerint.
3. Egy **másik subagent** (vagy én) kijavítja a találatokat, és kell hozzá teszt. Ha a javítás érdemben változtat, újabb review-kör jön – addig, amíg nincs súlyos/közepes találat.
4. A javítások után **újra lefuttatom mind a négy tesztcsomagot** (a review utáni változtatás is kódváltoztatás), és csak zöld esetén megyek tovább.
5. Csak ezután a commit; publikálás továbbra is csak a felhasználó kifejezett jóváhagyásával.

**Refaktorálás (a felhasználó kérése, 2026-12-25; a szerkezeti elemzés alapján):** kis lépések, egy modul / egy ok egy commitban, a viselkedés nem változik, funkcióval nem keverve; előtte és utána mind az öt teszt (plusz `docs.test.js`); új script-fájlnál az `index.html`/`server.js` `FILES`/`Dockerfile`/`deploy.yml` (és a `?v=`) együtt frissül. A javasolt sorrend: `docs/nyitott.md` „Refaktor” szakasz.

Apró, kódot nem érintő változtatásnál (dokumentáció, szöveg) a review elhagyható.

## Kiadás és ellenőrzés (folyamat)

- **Kiadás:** `scripts/release.sh` (push a `main`-re, a CI megvárása, az élő verzió ellenőrzése, egyszeri újraindítás ismert átmeneti hibánál). **Csak a felhasználó kifejezett jóváhagyása után.**
- **A CI tesztjei egyszerre futnak** (a `deploy.yml` `test` mátrixa); a világ-teszt négy részben (`WORLD_PART=k/4`; helyben nélküle mind fut). Új tesztfájl a mátrixba; új világ-ellenőrzés egy `resz(k, …)` szakaszba, a legrövidebb részbe.
- **Képernyőképek:** `scripts/screenshots.sh` → `shots/*.png` (kezdőpont, éjszaka, tél, megálló, strand, telefon); vizuális változásnál kiadás előtt nézd át.
- **Mentés-kompatibilitás:** `tests/fixtures/saves-*.json` a régi helyi mentések mintája; a smoke teszt betölti. **Új mentési mezőnél ide is vegyél fel mintát, és a formátumot kompatibilisen változtasd.**
- **Dokumentáció-összhang:** `tests/docs.test.js` (ADR ↔ README-sor, CHANGELOG-sorrend, kliens-script-lista a `server.js`/`Dockerfile`/`deploy.yml`-ben, a fájltáblázat). Új ADR-nél, új kliens-scriptnél ez jelez, ha valami kimaradt.
- **Perf-tesztek a CI-n:** `CI=true` esetén a smoke teszt időmérése ~4×-es ráhagyást kap (`PERF_SLACK`, 1 = szigorú).
- **Nyitott kérdések:** `docs/nyitott.md`.

## Tesztek

Függőség nélkül, Node 22+:

```
node --check game.js && node --check world.js && node --check traffic.js && node --check transit.js && node --check sprites.js && node --check rideview.js && node --check zoo.js && node --check shops.js && node --check learn.js && node --check hair.js && node --check playhouse.js && node --check clinic.js && node --check fabrika.js && node --check konyv.js && node --check piac.js && node --check bank.js && node --check szolg.js && node --check temak.js && node --check temak2.js && node --check tura.js && node --check rows.js && node --check voices.js && node --check sound.js && node --check szepit.js && node --check stable.js && node --check rounds.js && node --check help.js && node --check bag.js && node --check piacnap.js && node --check futar.js && node --check prices.js && node --check cheat.js && node --check server.js
node tests/world.test.js
node tests/traffic.test.js
node tests/transit.test.js
node tests/smoke.test.js
node tests/docs.test.js
node tests/server.test.js
```

A CI (`deploy.yml`) ugyanezt futtatja a `main`-re tolt minden változásnál, és
csak sikeres teszt után publikál.

## A hálózati protokoll (kliens ↔ szerver)

- A kliens `{ t:'state', s:{ name, x, y, a, shirt, … } }` üzenetben küldi a
  helyzetét (`NET_SEND`-enként). A szerver mindent **szűr** (`cleanState`), a
  kliensre nem bízunk semmit.
- A szerver csatlakozáskor `{ t:'hello', id }`-t küld, majd `TICK_MS`-enként
  `{ t:'players', list:[…] }`-t mindenki helyzetével.
- Fiók nélkül a megjelenített név „Vendég <id>”; belépve a fiók neve.
- Járműben a `netState` a `car: true`, `kind` (`'auto'`/`'lo'`) és `model` (`'kabrio'`/`'bogar'`/`'kupe'`/`'busz'`/`'limuzin'`, ADR-0020) mezőt is küldi,
  így a többiek járműként látnak. Házban lét alatt a bejárati ajtó pozícióját
  küldjük (a házban lévő a többieknek az ajtónál áll) – nincs szerver-módosítás.
- **Letett tárgyak (ADR-0014):** közös, mentett világállapot a szerveren. Kliens →
  szerver: `{ t:'drop', name, x, y, w:2 }` és `{ t:'take', id }`. A `w` a világverzió
  (`WORLD_VERSION`, a `game.js`-ben és a `server.js`-ben egyező): a szerver csak `w === 2`
  letételt fogad, és `{v:2,list}` alakban menti a listát (a régi alakot eldobja). Szerver → kliens:
  `{ t:'items', list:[…] }` (csatlakozáskor és minden változásnál). Korlát
  (`MAX_DROPPED`) + ráta (`DROP_PER_MIN`) + `ITEM_NAMES` whitelist; mentés a store
  `getItems`/`setItems`-szel. Offline a kliens localStorage-ban (`cica.items2`, `groundItems`); a mentett járművek kulcsa `cica.vehicles2`.

Új, a hálózaton átvitt mezőt a `game.js` `netState`-ben **és** a `server.js`
`cleanState`-ben is fel kell venni, különben a szerver kiszűri.

## Architekturális döntések (ADR)

Minden architekturális döntést a `docs/adr/` mappában naplózunk. Mielőtt egy
meglévő döntéssel ellentétes irányba mennél, olvasd el a vonatkozó ADR-t. Új
döntésnél másold a `docs/adr/template.md`-t a következő sorszámmal, és vedd fel a
`docs/adr/README.md` táblázatába.

---

## Telepítés (egyszeri projekt-beállítás)

### 1. GitHub-repó és automatikus publikálás (GitHub Pages)

1. Hozz létre egy új, üres repót: `voparin/cica-game` (nyilvános).
2. A helyi mappában (`git init` már megvan):
   ```
   git remote add origin https://github.com/voparin/cica-game.git
   git push -u origin main
   ```
3. A repó **Settings → Pages** oldalán a *Source* legyen **GitHub Actions**.
4. A `main`-re tolás elindítja a `deploy.yml`-t: előbb teszt, majd publikálás.
   A kész játék: `https://voparin.github.io/cica-game/`.

A `deploy.yml` a `game.js`-t `?v=<commit>` címkével tölti be, hogy a böngésző ne
a régi, tárolt változatot futtassa.

### 2. Többjátékos szerver a Google Cloud Runon (külön `cica-game` projekt)

A GitHub Pages statikus: önmagában nincs szerver, így alapból egyjátékos. A
többjátékos módhoz a `server.js` a Google Cloud Runon fut, és a kliens a
`NET_SERVER` címre csatlakozik.

**Élő (2026-11-18 óta):** a szolgáltatás kint van, projekt `cica-game`, régió
`europe-west1`, URL `https://cica-game-666815233922.europe-west1.run.app`, és a
`game.js` `NET_SERVER`-je ennek a `wss://` változatára mutat. A Firestore
adatbázis (`(default)`, `europe-west1`) is létrejött. Új kiadáshoz a szerver
változásakor elég a lenti 4. lépés.

Egyszeri beállítás (`gcloud` CLI kell, belépve: `gcloud auth login`):

```
# 1) új, elkülönített projekt (a gta-game-től független Firestore-ral)
gcloud projects create cica-game
gcloud config set project cica-game
# (számlázás bekapcsolása a projekthez a Cloud konzolon)

# 2) a szükséges API-k
gcloud services enable run.googleapis.com firestore.googleapis.com \
  cloudbuild.googleapis.com

# 3) Firestore adatbázis (a fiókok tárolására) – europe-west1
gcloud firestore databases create --location=europe-west1

# 4) a szerver kiadása (a mappából, forrásból építve)
gcloud run deploy cica-game --source . --region europe-west1 \
  --project cica-game --allow-unauthenticated --quiet
```

A `gcloud run deploy` a végén kiír egy címet, pl.
`https://cica-game-666815233922.europe-west1.run.app`. Ezt két helyen használd:

- **`game.js` → `NET_SERVER`**: a `wss://` változata (pl.
  `wss://cica-game-666815233922.europe-west1.run.app`), hogy a GitHub Pages-en is
  legyen többjátékos mód. Commit + push → a Pages frissül.
- A szerver `ALLOWED_ORIGINS` alapértéke `https://voparin.github.io`, ami a
  Pages-címünk – így külön beállítás nélkül jó. Ha máshonnan is engednéd a
  csatlakozást, add meg az `ALLOWED_ORIGINS` környezeti változót a Cloud Run
  szolgáltatáson.

Minden további kiadáshoz (a szerver változásakor) elég a 4. lépés
(`gcloud run deploy …`).

A Cloud Run alvó üzemmódban (min. 0 példány) olcsón fut: ha senki sem játszik,
nem kerül pénzbe.
