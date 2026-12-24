# ADR-0035: Homokos strand – napágyak, fagyis kocsi, vízibicikli-bérlés, átöltöző fülke

- **Státusz:** Elfogadva
- **Dátum:** 2026-12-25

## Kontextus
A sziget partján eddig csak keskeny homokcsík volt. A felhasználó homokos strandot kért napágyakkal, fagyis kocsival, bérelhető vízibiciklivel, bóják között, egyetlen strandot, és egy átöltöző fülkét is.

## Döntés
- **Hely (`world.js`):** `World.beach()` – tiszta, befagyasztott, egyszer számolt objektum. A nyugati part mentén (60 px-es lépésekkel) azt a helyet választja, amely a kezdőváros magasságához legközelebb van, és szabad az utaktól, háztól, tótól / hegytől (`beachFree`); nincs szabad hely → `null` (minden kliens-kód ezt kezeli). A fák nem nőnek a strandon (`treeFree`). Helyi koordináták: `d` a parttól befelé, `s` a part mentén (`beachAt`).
- **Elrendezés (egy forrás: rajz, akadályok, E-zónák):** 330 × 660 px homok, 2×3 napágy napernyővel (6 szín), fagylaltos kocsi (`truck`), bérlési bódé (`booth`) a móló tövén, átöltöző fülke (`cabin`), móló, öböl (`bay`) bójákkal (`buoys`), `spawn` (a bicikli indulóhelye) és `landing` (a partraszállás helye). A kocsi, a bódé és a fülke szilárd: a `yardFenceRects` (→ `collectObstacles().rects`, `collideFences`) adja, így az útkereső is kerüli; a napágy nem szilárd.
- **Zónák (`beachTarget`, az `onUse` kint, a tanyaudvar előtt):** napágy → `lieDown` (fekve a nyilak / `E` felkeltik; a fekvő játékost a napágy rajzolja ☀-val), kocsi → fagyi-panel, bódé → bérlés-panel, fülke → a meglévő ruha-panel kint (csak a megvett ruhát lehet fel- / levenni: „MÉG NINCS – A BOLTBAN VEHETED MEG”).
- **Általános lista-panel:** `player.list` (`menuKind() === 'lista'`, `openList`/`listConfirm`/`drawListPanel`): soronként kép + NAGYBETŰS név + ár, a BEZÁR soron indul. A fagyi (4 íz: vanília 60, eper 70, csoki 70, két gombóc 110 Ft) és a bérlés (100 Ft, 3 perc) ezt használja. A fagyi a kézbe kerül (`holding` = `fagyi_*`, nem étel: nincs szatyor / szerver / mentés), 4 mp alatt vagy `E`-re elfogy.
- **Vízibicikli:** a bérlés a játékost egy `kind: 'csonak', ped: true` járműre ülteti (nem kerül a `movedVehicles`-be, nem mentett, nem a `vehiclesIn`-ben): a mozgás `movePedal` (az öböl téglalapja a `BOAT_WATER` margóval, tengelyenként csúszik, szemből megáll), a koppintás `clampToBay`. Idő: `RENT_TIME` = 180 mp (`rentalTick`, HUD-számláló, az utolsó 15 mp villog); lejáratkor vagy `E`-re a bicikli visszamegy, a játékos a `landing` pontra kerül, nincs büntetés. A rajz `drawPedalBoat` (hattyúfejes, csíkos napellenzős, pedálkerekes). A hálózaton a többiek csónaknak látják (nincs szerverváltozás).
- **Rajz:** `drawBeachGround` (homok, nedves sáv, kagylók, móló, bóják – a `drawSea` után), `pushBeachItems` (`'strand'` a rajzlistában). A teljes térképen 🏖 + STRAND felirat (nem koppintható).

## Következmények
- (+) a pénznek újabb kis, ismétlődő célja van (fagyi, bérlés); a tengerre ki lehet menni, a bóják jelzik a határt.
- (−) a ruhapanel a fülkénél kint is a bolti panel: a rajza a boltból öröklött.
- (−) a bicikli a többiek gépén csónaknak látszik.
- Új kint álló, szilárd elemet a `beachSolids`-ba, új zónát a `beachTarget`-be és a `pushBeachItems`-be kell felvenni.
