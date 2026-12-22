# ADR-0020: Szabálykövető forgalom (kliens-oldali szimuláció), lányos autómodellek, legalább 3 speciális ház településenként

- **Státusz:** Elfogadva
- **Dátum:** 2026-12-22

## Kontextus
Három kérés jött: (1) minden településen legyen legalább 3 speciális ház (a 0.18.0 világban a
359 vizsgált városból – ±12 régió – 333-ban kevesebb volt: eloszlás 0: 130, 1: 132, 2: 71, 3: 23,
4: 3); (2) az autók legyenek különböző típusúak, de mind lányosak; (3) legyenek az úton
magukban közlekedő autók is, amelyek betartják a szabályokat – a felhasználó válasza szerint
**tömörek** (nem lehet rajtuk átmenni; beszállni nem lehet beléjük). Korlát: a `world.js` tiszta
és determinisztikus marad (nincs `Math.random`/`Date`), a `World` objektumai megosztottak
(nem módosítjuk), a smoke teszt idő-határai érvényesek. A tervet lásd:
`docs/superpowers/specs/2026-12-22-forgalom-autotipusok-design.md`.

## Döntés
- **Forgalom – A: kliens-oldali, állapotos szimuláció** a külön `traffic.js`-ben (globális
  `Traffic`, Node-ban `module.exports`; a `world.js` mintájára). `Traffic.create(World)` →
  `sim.step(dt, t, view)`, `sim.cars`, `sim.bump(car, impulse)`; az idő és a nézet paraméter, a
  véletlen a seedelt `World.rand01`, így a szimuláció determinisztikus és kamu `World`-del Node-ban
  tesztelhető (`tests/traffic.test.js`). Az autók az `'ut'`/`'utca'` polyline-okon mennek ívhossz
  szerint, a haladási irány jobb oldalán (sáv-eltolás `w·0,25`). Szabályok: a lámpánál a megállóvonal
  előtt áll meg pirosnál/sárgánál (`World.lightsIn`/`lightState`), lassít/megáll az átkelő állat előtt
  (`crossingsIn`/`crossingAnimal`), követési távolságot tart az előtte lévő jármű (forgalmi vagy a
  játékosé) mögött, és megáll a gyalogos játékos előtt. A megállás „legfeljebb ennyit mehetek”
  távolságra épül (v ≤ √(2·BRAKE·d)), így nem fut bele az akadályba; körbe várakozásnál a nagyobb
  sorszámú nem veszi figyelembe az előtte lévőt (nincs holtpont). Sebesség: város 150, országút 300
  px/s (a játékos autója 520-at tud, lehet előzni); legfeljebb 14 aktív autó; a spawn a látótéren
  kívül, 0,4 s-onként próbálva; az állandók a `Traffic.C`-ben.
- **A `game.js` integrációja:** `updateTraffic(dt)` a mozgás után (házban nem lép); a látótér sugara
  `trafficViewR()` = a képernyősarok világ-távolsága + 200 px, legfeljebb `viewRadius()` (a
  `viewRadius()` ~2,6× nagyobb a látott területnél, azzal alig látszana autó). A forgalmi autók a
  rajzlistába `type:'car'`, `traffic:true` elemként kerülnek (helyes takarás, név nélkül). Nem
  kerülnek a `collectObstacles`-ba, nem mentődnek, nem mennek a hálózaton.
- **Tömör ütközés (`checkTrafficHits`):** jármű ↔ forgalmi autó SAT (`obbPush`, `VEH_BODY` méretek,
  forgalmi autó 120×60): a játékos járműve a legkisebb behatolás irányában kitolódik; ha a sebesség
  ≥ `HIT_SPEED` és az autóra nincs 1 s-os cooldown: sebesség ×0,4, `camShake`, és `sim.bump` 1–2 mp-re
  megállítja a forgalmi autót (≤ 40 px elhaló lökés). Gyalogosan a testből kitolás, sebzés nincs.
- **Autómodellek:** a `world.js` `vehicleSlotsIn` minden `auto`-ja `model`-t (`CAR_MODELS`: kabrió,
  bogár, kupé, kisbusz, limuzin) és pasztell `color`-t (`CAR_COLORS`, 8 szín) kap a seedből; a ló
  változatlan. A `game.js` `drawCarSprite` záró `model` argumentuma a `CAR_DRAW` táblán át választ
  rajzot (ismeretlen vagy hiányzó = kabrió); mindegyik dísszel (szív, masni/virág, csillogó
  kerékagy). Az ütközési test (`VEH_BODY.auto`) minden modellnél ugyanaz.
- **A `model` a hálózaton:** a `netState` küldi, a `server.js` `cleanState`-je a `CAR_MODELS`
  whitelistre szűri (ismeretlen → üres). A mentett jármű `model`-je is megmarad (`cica.vehicles2`);
  hiányzó `model` = kabrió. A világverzió (`WORLD_VERSION`) marad 2.
- **Legalább 3 speciális ház településenként:** a régi 1. kör (`townHouses1`) neve `townHouses0`
  (nyers, seed szerinti kiosztás); az új `townHouses1` (`buildTownHouses1`) a hiányzó speciális
  házakat a központhoz legközelebbi lakóházak átsorsolásával pótolja (a seed, méret, ajtó nem
  változik; a típus, szín, tető, magasság igen), a városban még nem használt típusokból; ha ≥ 3
  speciális van, de mind ugyanaz a típus, a legtávolabbi másik típust kap. Az ajtó-takarást az
  átsorsolás előtt ellenőrzi (saját és szomszéd városok nyers házai, mindkét irányban); a seedből
  adódó magasság sértésénél 70 px-szel próbál, különben a jelölt kimarad. A 2. kör
  (`buildFinalHouses`) változatlan. Mért hatás (±12 régió, 359 város): a < min(3, házszám)
  speciális házas városok száma 333 → 0; az eloszlás {0:130, 1:132, 2:71, 3:23, 4:3} → {2:3,
  3:353, 4:3} (a 3 db 2-speciálisos városnak összesen 2 háza van, mind speciális); a teljes
  pásztázás ~281 ms → ~330 ms.
- **Szerver is változik:** a `model` átvitele miatt a `server.js` frissítése is kell, valamint a
  `FILES` whitelist kapott egy `/traffic.js` bejegyzést (enélkül a Cloud Run 404-et adna, és a
  játék elhasalna); a `Dockerfile` COPY-ja és a `deploy.yml` (cp, `?v=` címke) is felveszi a
  `traffic.js`-t. **A Cloud Run szolgáltatást újra kell kiadni.**
- **Szabály:** új közlekedési szabály a `traffic.js`-be kerül, tesztet is kap; új kliens-script
  esetén a `server.js` `FILES`, a `Dockerfile` és a `deploy.yml` is bővül.

## Elvetett alternatívák
- **B – zárt képletű, idő-paraméteres forgalom** (mint az átkelő állatok, ADR-0018): a lámpánál
  és az előttünk álló autónál való várakozás miatt a pozíció nem zárt alakú; a közös láthatóság
  (hálózati szinkron) pedig nem cél. Cserébe a B állapotmentes és bárhol újraszámolható lett volna.
- Beszállható forgalmi autók, hálózati (közös) forgalom, kanyarodás/elágazás-választás, a
  forgalmi autók mentése, játékos-sebzés: nem cél ebben a kiadásban.
- Átlátszó (átmehető) forgalom: a felhasználó a tömör változatot kérte.

## Következmények
- (+) Él a világ: autók járnak, megállnak a lámpánál és az állatnál; az autók változatosak és
  lányosak; minden településen van legalább 3 speciális ház.
- (+) A szimuláció tiszta és tesztelhető (kamu `World`, 36 000 lépéses hosszú teszt); a forgalom
  lépése ~0,02 ms/képkocka (4K: ~0,11 ms), a `drawCity` 4K-ban ~6,7 ms aktív forgalommal.
- (−) **A világ kissé változik:** a speciális házak száma nő, a házak típusa/színe/magassága
  átsorsolódik a városok közepén (a seed, a hely és az ajtó marad). Mentett adatot nem érint (a
  letett tárgyak és járművek érvényesek), de a ház típusa már nem mindig egyezik a `houseType(seed)`-del
  (`h.type` az igazság). A ritka átsorsolási ütközés (takarás) miatt egy ház kimaradhat (a Task 1 mérése ezt nem számolta
  külön; a ±12 régióban a mért eloszlás ettől függetlenül a fent megadott).
- (−) **Szerver-kiadás kell:** a régi szerver eldobja a `model`-t (az új kliens régi szerverrel is
  működik, de a többiek autói kabrióként látszanak), és a régi szerver `FILES`-e nem szolgálja ki a
  `traffic.js`-t, tehát a szerver által kiszolgált játék a kiadásig nem indul az új klienssel.
- (−) Ismert korlátok: az út végén a kanyar pillanatnyi (szög- és sáv-ugrás); lámpa nélküli
  kereszteződésben a keresztirányú autók nem figyelik egymást (átmehetnek egymáson – a holtpont
  elkerüléséért); a valódi világon az autók ~8%-a (19/246) a nézeten belül, csatlakozás nélküli út végén tűnik el, ott az autó 0,6 s alatt
  elhalványul (`TRAFFIC_FADE`, nem tömör szellem); nincs „belépő” forgalom (a már úton lévő autókkal
  indul a kép, az autók a látótér szélén jelennek meg); a mentett, megmozgatott autók a régi
  színüket tartják (`#d42020`), csak az újak pasztellek; a távoli játékos autójának színe továbbra
  is az ing színe.
