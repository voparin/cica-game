# ADR-0018: Átkelő állatok, vadveszély-táblák és közlekedési lámpák

- **Státusz:** Elfogadva
- **Dátum:** 2026-12-22

## Kontextus
Az új, régió-alapú világ (ADR-0017) szép, de üres: az országutakon nem történik semmi,
a városok kereszteződései csupasz aszfaltok. Élőbbé akartuk tenni: az utakon időnként
átugró állatok (nyúl, őz, róka, tehén) és az átkelés előtti európai figyelmeztető táblák,
a városokban közlekedési lámpák. Korlát: a világ szerverállapot nélkül, a seedből és a
kliensen számolódik (ADR-0002/0003/0017), ezt nem akartuk megtörni.
A tervet lásd: `docs/superpowers/specs/2026-12-22-cica-vadveszely-lampa-design.md`.

## Döntés
Determinisztikus, a `world.js`-ből generált elemek; az idő **paraméter**, a szerver nem
vesz részt.
- **Átkelési helyek:** `World.crossingsIn(x,y,r)` – az országutakon (`ut`), úttesten, az út
  mindkét végpontjától legalább `C.CROSS_MIN` (650 px) távolságra (ez a városkorongoktól is
  ≥130 px-t ad), élenként 0–2 hely. Mező: `id`, `x`, `y`, `a`, `kind` (`'vad'`/`'tehen'`),
  `cycle`, `phase`, `w`. Fajta: erdő/hegy a közelben → `'vad'`; mező → `'tehen'`;
  egyébként `'vad'`. Útazonosítónként (nem régiónként) cache-elt (korlátos LRU), megosztott objektumok.
- **Állat az időből:** `World.crossingAnimal(c, t)` tiszta függvény: ciklusonként egy
  átkelés a `phase`-től `C.CROSS_DUR_VAD` (3,2 s) illetve `C.CROSS_DUR_TEHEN` (9 s) ideig;
  a fajta (nyúl/őz/róka) az átkelés sorszámából jön. Nincs átkelés, ha épp nem tart (`null`).
- **Táblák:** `World.signsIn` új fajtái `'vad'` és `'tehen'` (az átkelő előtt, a haladási
  irány szerinti jobb oldalon, mindkét irányból; átkelőnként is útazonosító szerint cache-elve);
  a városbejárati táblákat (`telepules`/`seb`/`vege`) kerülik: a képernyőn nem fedhetik egymást
  (a városi táblák szabálya) és világban ≥ 40 px-re állnak tőlük – ha egy oldalon nincs ilyen
  hely, az az egy tábla elmarad (az átkelőnek ekkor egy táblája van). A `game.js` `drawWarnSign`
  rajzolja (piros szegélyű háromszög, sziluett).
- **Lámpák:** `World.lightsIn(x,y,r)` a városi kereszteződésekben (hash alapján ~50%),
  két oszloppal (`poles[i].x/y/axis`); `World.lightState(l, t)` → `{ ew, ns }`, 24 s ciklus:
  zöld 10 s → sárga 2 s → piros 10 s → sárga 2 s, az N–S fél ciklussal eltolva. Rajz:
  `drawLight`, a `buildDrawList` `'lampa'` típusa.
- **Kliens:** `crossingAnimalsIn(cx,cy,r,t)` a rajzlistába teszi az állatokat (`'allat'`);
  `checkAnimalHits(dt)` az enyhe ütközés (≥60 px/s járműsebesség, 20 px-es közelség:
  sebesség ×0,4, `camShake`, az állat megijed – csak a rajzban, átkelésenként egyszer).
  A megijedt állat tényleg elszalad: az `animalHits` bejegyzése (`{ c, n, t0 }`) tartalmazza a
  hit idejét, a rajzolt hely az átkelő merőlegese mentén (amerre az állat ment) a hit óta
  nő, legfeljebb 250 px-ig (220 px/s), a lábütem ×2,2; a bejegyzés az átkelés végén kiesik
  (házban is).
  Az órát a `worldClock()` adja (`Date.now()/1000`), a tesztben a `setWorldClock` írja felül.
- **A lámpa nem akadály:** nem kerül a `collectObstacles`-ba, az útkereső nem akad el rajta.
- Nincs hálózati vagy szerver-változás; a `WORLD_VERSION` marad 2.

## Elvetett alternatívák
- Szerver-vezérelt állatok: pontosan közös állapot, de új protokoll és szerver-tick –
  túlzás egy hangulati elemhez.
- Csak kliens-oldali véletlen (`Math.random`): egyszerű, de nem közös (más játékos mást
  lát) és nem tesztelhető.

## Következmények
- (+) Élő utak és városok szerverállapot nélkül; mindenki ugyanazt látja; a `world.js`
  függvények tiszták, Node-ban az idővel mint paraméterrel tesztelhetők.
- (−) Az állatok és lámpák az óraidőtől függnek (`Date.now()` a `worldClock`-on át): a
  kliensek órájának eltérése esetén kissé más fázist látnak.
- (−) Az ütközés csak enyhe (lassulás + rándulás), nincs sérülés, büntetés vagy pontszám.
- (−) A lámpa egyelőre csak látvány: addig nem hat a forgalomra, amíg nincs önjáró forgalom;
  akkor a `lightState` lesz az egyetlen igazság-forrás.
- (−) A két irány sárgája átfed (`ew` és `ns` is sárga 2 s-ig, kétszer ciklusonként),
  nincs „mindenhol piros" szakasz – a spec szó szerinti követése.
- (−) Az átkelő állatok sebessége ~65 px/s (3,2 s alatt), nem az eredetileg elképzelt
  250–300 px/s: a gyorsabb átkelést autóból nem lehetne észrevenni és kikerülni.
- (−) Tehén-átkelő csak ~10% (a mezők ritkán esnek útközelbe), a többi vad.
- (−) A `crossingsIn`/`lightsIn`/`signsIn` megosztott, cache-elt objektumokat ad: nem
  módosíthatók.
