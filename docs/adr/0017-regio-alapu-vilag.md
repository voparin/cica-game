# ADR-0017: Régió-alapú világ – városok, kanyargós utak, táj, táblák

- **Státusz:** Elfogadva
- **Dátum:** 2026-12-22

## Kontextus
A világ egy merev, 600 px-es rács volt (ADR-0003): egyenes utak, a házak tömbönként
fix 2×2 helyen, mindenhol ugyanaz. Azt kérték, hogy a játék világként működjön:
városok, köztük rövid, kanyargós autóút, tiszta táj (mező, erdő, tó, hegy), szélesebb
utak, táblák – és hogy a házak ne takarják egymás ajtaját. A szerver és a kliens
továbbra is ugyanazt a világot számolja seedből, szerverállapot nélkül (ADR-0002/0003).
A tervet lásd: `docs/superpowers/specs/2026-12-22-cica-regio-vilag-design.md`.

## Döntés
- **Régiók** (`World.C.REGION` = 1800 px): minden régió seedje `hash32(rx, ry)`;
  `regionAt(rx, ry)` korlátos, LRU-cache-elt (`C.REGION_CACHE`), a visszaadott objektum
  megosztott (nem módosítjuk). Minden régiónak van egy csomópontja (a régión belül, hash-ből).
  A szándékolt típus: páros `(rx+ry)` mindig város, páratlan 15% eséllyel város, különben
  táj. A tényleges tájtípust `World.terrainAt(rx, ry).type` adja.
- **Út-gráf:** minden csomópont a keleti szomszédjával mindig, a délivel ~60% eséllyel
  van összekötve (`roadsNear`, `roadDist`, `onRoad`). Az út kanyargós (Bézier, mintavétel
  ~40 px, törésszög-korlát), a végein tengelyirányú bevezető szakasz; szélessége szakaszonként
  110–170 px.
- **Városok** (sugár 380–520 px, `townAt`, `townName`): tengelyirányú utcák (főutca,
  párhuzamos és kereszt-utcák, 104 px), a házak az utcák északi oldalán sorban állnak,
  az ajtó az utca felé néz; telekszélesség, térköz és háztípus (`houseType`) seedből,
  a központ felé speciális épületek. Házak: `housesIn`.
- **Takarás-szabály (`coversDoor`):** egy ház soha nem takarhatja másik ház ajtaját (valódi
  vetített sziluett-metszés, nem téglalap-szűrő); a telekgenerátor eleve csak jó telket ad ki,
  ami sértene, az üres marad – utólagos szűrés nincs.
- **Szerkezeti rövid-út garancia:** mivel a páros régió mindig város, két város között
  egy sorban/oszlopban legfeljebb egy nem-város régió van – ez nem a hash hangolásán múlik.
- **Táj** (`terrainAt`, `terrainIn`, `circlesIn`): a nem-város régió foltja (tó, hegy, erdő,
  mező) a saját régióján belül középpontú, nem érintheti az utakat és a városkorongokat;
  szomszéd foltok ütközésénél rangsor (tó > hegy > erdő > mező). A tó és a hegy kör-akadály
  (`circlesIn`), a fák (`treesIn`, `treeBlocksDoor`) az erdőben, a mezőn és a kertekben.
- **Járművek, táblák, kezdőpont:** `vehicleSlotsIn` (parkoló járművek az utak szélén),
  `signsIn` (településtábla, 30-as sebességkorlát, „Vége" tábla), `spawnPoint` (a (0,0)
  város főutcáján).
- **`world.js` tiszta generátor** (`World`, Node-ban `module.exports`): a kliens használja (a
  szerver csak kiszolgálja a fájlt, nem tölti be); a `game.js` csak burkolókat, ütközést, útkeresést
  és rajzot ad hozzá. A világ-lekérdezések sugarát a `game.js` `MAX_VIEW_R` (7500) korlátozza: a
  `world.js` LRU-i (pl. 160 régió) nagyobb nézetnél minden képkockán verdesnének.
- **Világverzió:** a kliens a `drop` üzenetben `w: 2`-t küld, a szerver csak ezt fogadja el
  (`WORLD_VERSION`); a letett tárgyak a szerveren `{v:2, list}` alakban mentődnek, a régi
  (tömb) alakot betöltéskor eldobja. A kliens helyi mentései új kulcsot kaptak
  (`cica.vehicles2`, `cica.items2`).

## Elvetett alternatívák
- Zónák a meglévő rácson: kis kockázat, de az utak egyenesek maradnának, a kanyar külön fázis.
- Elforgatott házak: bonyolítaná a takarást, az ütközést és az ajtókat; a házak tengelyhez
  igazítva maradnak.
- Önjáró forgalom és betartatott közlekedési szabályok: a táblák most csak látványelemek,
  a forgalom külön, későbbi funkció.

## Következmények
- (+) Változatos, végtelen világ városokkal és tájjal; garantáltan rövid út a városok között;
  a házak nem takarják egymás ajtaját; továbbra sincs szerverállapot a világhoz.
- (−) A régi világban letett tárgyak és mentett járműpozíciók érvénytelenek (új kulcsok,
  új szerver-formátum); a régi rács-alapú tesztek az új invariánsokra cserélődtek.
- (−) Nagy hatókör: a `game.js` jó része érintett (rajz, ütközés, útkereső). A megosztott,
  cache-elt objektumokat (`housesIn`, `treesIn`, `regionAt` stb.) nem szabad módosítani.
- (−) A Cloud Run szerver külön kiadást kér; addig az új kliens `drop`-ját a régi szerver is
  fogadja, de a megosztott letett tárgyak az új világban zavarosak lehetnek.
