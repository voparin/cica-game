# Cica game – régió-alapú világ: városok, táj, kanyargós utak, táblák – terv

Dátum: 2026-12-22 · Méret: projekt (a világgenerálás újraírása) · Állapot: jóváhagyásra vár

## Szándék és miért

A mostani világ egy merev, 600 px-es rács: egyenes utak, a házak tömbönként 2×2 fix helyen
(„négyesével"), mindenhol ugyanaz. Azt szeretnénk, hogy a játék **világként** működjön:
városok, köztük rövid autóút kanyarokkal, tiszta tájjal (mező, erdő, tó, hegy), életszerűbb,
szélesebb utakkal, és hogy a házak ne takarják egymást. Aki autóval kiér egy városból,
tájba érkezik, majd újra városba, ahol településtábla és sebességkorlátozó tábla fogadja.

A felhasználó döntései (a beszélgetésből): az „B" út (régió-alapú új világ, nem a rácson
maradó zónázás); a házak **tengelyhez igazítva** állnak (nincs elforgatott ház); a két
település közötti út rövid, kanyarodhat; legyenek mezők, erdők, tavak, hegyek; legyenek
táblák (település-, sebességkorlátozó stb.).

## Célok

- Végtelen, determinisztikus világ **régiókból**: minden régió (cella) jellegzetessége
  seedből jön, a szerver és a kliens ugyanazt számolja, nincs szerverállapot.
- **Városok** saját utcahálózattal; a házak az utcák mentén sorban, változó méretekkel és
  térközökkel; **egyetlen ház sem takar más ház ajtajából semmit** (valódi vetített
  sziluett-ellenőrzés, nem csak a mostani téglalap-szűrő), és nincs kihagyott/eltüntetett ház.
- **Kanyargós, szélesebb utak** a városok között (a szélesség útszakaszonként változik).
- **Táj**: mező (barázdás, járható), erdő (sűrű fák, ütköznek), tó (víz, tilos), hegy
  (csúcsok, tilos). Zöld talaj, a táj szabálytalan szélű foltokból áll.
- **Táblák**: településtábla (a város nevével) a bejáratnál, sebességkorlátozó tábla a
  városban, „vége" tábla a kijáratnál; a városnevek értelmes, kiírt magyar nevek.
- Az útkereső, a járművek, a fák, a koppintásos mozgás és a többjátékos mód továbbra is működik.

## Nem célok

- Elforgatott házak (a házak mindig tengelyhez igazítva állnak; az ajtó a déli/előlapi falon).
- Önjáró forgalom és közlekedési szabályok betartatása (a táblák csak látványelemek; az
  önjáró autók külön, későbbi funkció).
- Új háztípus, új belső szoba, domborzat (magasságkülönbség), évszak, hajó, térkép.
- Szerver-protokoll változtatás a letett tárgyak verziózásán túl (`w` mező a `drop`-on, lásd lent).

## Anti-célok (kudarc, ha…)

- játékos, jármű, letett tárgy vagy a kezdőpont tóban, hegyben, házban reked;
- olyan terület keletkezik, amit gyalog/autóval nem lehet elérni a kezdőpontból út nélkül;
- a képkocka-idő észrevehetően romlik a mostanihoz képest (lásd teljesítmény-keret);
- a megosztott, mentett letett tárgyak új világban lehetetlen helyre kerülnek.

## Megközelítések (a felhasználó a B-t választotta)

| | Mi | Mérlegelés |
|---|---|---|
| A | zónák a meglévő 600 px-es rácson | kis kockázat, de az utak egyenesek maradnak, a kanyar külön fázis |
| **B (választva)** | **régió-alapú világ, görbe utak, városok** | az egész világmotor újraírása (házak, fák, járművek, útkereső, rajz), közbülső kiadható állapot nincs |

A B kockázatát a **fázisokra bontott megvalósítás** (lent) és a világ-szintű tesztek
(invariánsok) csökkentik.

## Terv – a világmodell

**Régió (cella):** `REGION = 1800` px. A (rx, ry) régió seedje `hash32(rx, ry)`.
- **Csomópont:** minden régiónak van egy csomópontja `REGION·(rx + u)`, `u ∈ [0,3; 0,7]`
  (hash-ből, x és y külön) – így két szomszéd csomópont ≥ 0,6·REGION távol van.
- **Típus – szerkezeti garancia a rövid útra:** ha `(rx + ry)` páros, a régió **mindig
  város**; páratlan régió 15% eséllyel város, különben táj (`erdo`, `to`, `hegy`, `mezo`,
  hash-ből). Így egy sorban/oszlopban **két város között legfeljebb egy nem-város régió**
  van, a városarány kb. 57%. (A kezdőrégió, (0,0), páros, tehát város.)
- **Út-gráf:** minden csomópont összeköttetésben van a **keleti** szomszédjával (mindig) és
  a **déli** szomszédjával (kb. 60% eséllyel): így minden sorban végigmehetsz, és a
  függőleges kapcsolatok változatosak. Az élek csak a két végpont régiójának seedjétől függenek,
  tehát egy régió adatai a szomszédos régiókból is kiszámíthatók (cache-elve, `±1` szomszéddal).
- **Út alakja:** a csomópontok közötti út egy görbe, amelynek a két végén egy tengelyirányú,
  egyenes „bevezető" szakasz van (hossza a város sugara, hogy a város főutcájába simán
  torkolljon), a közepén kb. kubikus Bézier-görbe, amelynek a vezérpontjait az útirányra
  merőlegesen hash-ből eltoljuk (≤ 0,25·hossz). Mintavétel kb. 40 px-enként; törésszög-korlát.
- **Út szélessége:** útszakaszonként hash-ből 110–170 px (városi utca 104 px); szaggatott
  középvonal a szélesebbeken.

**Város:** sugara 380–520 px (hash-ből), a csomóponton központosítva. Utcái tengelyirányúak:
egy főutca (a keleti–nyugati irányú, a bevezetőkkel egy vonalban) és 1–2 párhuzamos
kelet–nyugati utca (távolság 300–380 px), valamint 1–3 észak–déli kereszt-utca. Házak a
kelet–nyugati utcák **északi oldalán** sorban állnak (az ajtó a déli/előlapi falon az utca felé
néz); a kereszt-utcák mentén nincs ház. A telkek szélessége 80–170 px, a térköz 20–70 px,
néhány telek üres; a központ felé a speciális épületek (iskola, bolt, étterem, iroda, gyár),
kifelé a lakóházak gyakoribbak.

**Takarás-szabály (pontosan):** egy `o` ház **takarja** a `h` ház ajtaját, ha `o` közelebb van
a kamerához (nagyobb `x+y`), és `o` vetített sziluettje (az alapterület és a tető, a ház
magasságával felfelé tolva, konvex burok) **bármekkora felületen** metszi az ajtó képernyő-
téglalapját (az ajtó vetített alappontja körül 44 px széles, 56 px magas, felfelé álló
terület). Fák, járművek, hegycsúcsok nem számítanak ebbe. **Előnyben a takarásmentesség:**
a telekgenerátor soha nem ad ki olyan házat, ami takar (a sorok távolsága a legmagasabb ház
– 102 px – esetére méretezett, a pontos érték hangolandó, 300–380 px); ha egy telek ennek
ellenére sértene, a telek **üres marad**. A „nincs eltüntetett ház" azt jelenti, hogy
utólagos szűrés nincs: a generátor eleve csak jó telkeket ad ki.
**Beérkező utak és keresztezések:** a város főutcája a csomópont y-vonalán fut; ha a
csomóponthoz függőleges (északi/déli) út csatlakozik, akkor a város egy **kereszt-utcát
kényszerít a csomópont x-vonalára**, amelybe a függőleges bevezető torkollik (a kereszt-utca a
város sugarának hosszáig tart). A függőleges út sávja kiüríti a rajta átmenő házsor telkeit
(üres telek). Két különböző út keresztezheti egymást a városokon kívül: ez csak **vizuális
kereszteződés** (azonos útfelület, nincs külön szabály az útkeresőben, a járműben vagy a
házgenerálásban – a házak az útfolyosókat amúgy is kerülik).

Házat csak ott generálunk, ahol a telek nem metszi egyetlen út folyosóját sem (a bejövő,
kanyargós utakat is beleértve), és nem esik tóba/hegybe/erdőbe; ami nem fér, az üres telek.

**Táj** (csak nem-város régióban): a folt **középpontja a saját régióján belül** van, hash-ből
választott helyen, sugara legfeljebb 700 px (tehát legfeljebb a szomszéd régióba nyúlik át).
**Generálási sorrend:** először az utak és a városok (a városkorong = sugár + 100 px, és az
utcafolyosók), utána a táj. A hely akkor érvényes, ha az **összes** út folyosójától és az
összes városkorongtól ≥ sugár + ráhagyás távol van (legfeljebb 6 jelölt; ha egyik sem fér, a
régió `mezo` lesz – a mező járható, az utak átvághatnak rajta). Két szomszédos régió foltja
nem fedheti egymást: a rangsor *tó > hegy > erdő > mező*; azonos rangnál a kisebb
`(rx, ry)` marad. A döntés a szomszédok **jelölt** foltjaiból történik (nem a végleges
érvényesekből, hogy ne legyen körkörös függés): ha egy ±1 szomszéd jelöltje felülírná, a folt
elmarad (a régió `mezo`). A régió-cache emiatt a ±2 régiótávolságig tartalmazza az utakat és
a ±1 régiótávolságig a jelölteket (a pontos sugarat a kivitelező igazolja a teszttel: egyetlen
folt sem metszhet utat/várost).
- **Tó:** 2–3 egymásba érő kör (sugár 220–420); víz-rajz part-gyűrűvel; **akadály** (játékos,
  jármű, útkereső) – a tó széléhez ütközik, nem lehet belemenni.
- **Hegy:** 3–6 csúcs (kör-alapterület, sugár 70–150) 450 px-es körzetben; magas, izo-kúp rajz,
  a rajzlistában mélység szerint; **akadály**.
- **Erdő:** 500–700 px sugarú folt, benne fák 70–90 px-es elmozdított rácson; az utak
  folyosóját és a házakat kihagyja; a fák akadályok (mint a mostaniak, `TREE_R`).
- **Mező:** 2–4 tengelyirányú téglalap-folt barázdás mintával; járható, nem akadály.
- A szétszórt fák továbbra is vannak a városokban (kertek) és a mezőkön, ritkán.

**Talaj:** zöld alapszín; a foltok a saját színükkel rajzolódnak a rajzlista előtt; az utak
fölül, a rajzlistában a házak/fák/járművek stb. A rajzoláshoz használt látótér-sugarat
(`R` a `buildDrawList`-ben) a régióméretből számoljuk.

**Táblák:** a rajzlistába kerülő kis elemek (oszlop + tábla). Településtábla a város
bejáratainál (az út-bevezető és a város sugarának metszéspontjánál, az út szélén), a város
nevével kiírva; sebességkorlátozó tábla („30", kör alakú, piros szegéllyel) a városban az
út mellett, a bejáratnál (a városon belüli ismétlést szükségtelennek ítélve elvetettük); „vége" tábla a kijáratnál. **A játékos sebességét nem
korlátozzuk.** A városnevek: magyar szótagokból összerakott, értelmes, rövidítés nélküli nevek,
városonként egy (hash-ből, a lista a kódban).

**Járművek:** parkoló járművek az utak szélén: élenként 0–2 (hash), az út érintője irányába,
az útpadkán; id: `v_<él-azonosító>_<i>`. Az útkeresés/`vehiclesIn`-API és a mozgatott
járművek mentése megmarad, de **új tárolókulccsal** (a régi világ járműpozíciói érvénytelenek).

**Állatok:** változatlanul a házhoz kötődnek (a ház seedje), semmi változás.

## Illeszkedés a meglévő kódhoz

- **Megmaradó nyilvános API** (a hívó kód és a tesztek ne törjenek): `housesIn(cx,cy,r)`,
  `treesIn(cx,cy,r)`, `vehiclesIn(cx,cy,r)`, `animalsIn`, `nearestDoor`, `onRoad(x,y)`,
  `collideHouses`, `collideTrees`, `collectObstacles`/`blockedAt`/`findPath`.
- **Megszűnő:** `ROAD_SPACING`-re épülő rács (`nearestRoad`, `housesInBlock`, `treesInBlock`,
  `vehiclesInCell`, `HOUSE_MARGIN`); ezek a tesztjei az új invariánsokra cserélődnek.
- **Új:** `regionAt(rx,ry)` (cache-elt, korlátos méretű), `roadsNear(x,y,r)`, `terrainCirclesIn`
  (tó/hegy/erdő köröket ad az ütközéshez és az útkeresőhöz), `drawGround`, `drawRoads` (görbe
  sávok), `drawTerrain`, `drawSign`.
- **Ütközés:** a tó- és hegykörök a fákkal azonos módon tolják ki a gyalogost és a járművet
  (`collideTrees` kiterjesztése); az útkereső `collectObstacles`-a hozzáveszi a köröket.
- **Kezdőpont:** a játékos a (0,0) régió városának főutcáján indul (szabad, út).
- **Letett tárgyak és mentések:** a szerver a letett tárgyak listáját `{v:2, list}` alakban
  menti; a régi (tömb) alakot, illetve más verziót eldobja. A régi, gyorsítótárazott kliensek
  nem rakhatnak régi koordinátát az új világba: a kliens a `drop` üzenetben `w: 2`
  (világverzió) mezőt küld, a szerver csak ezt fogadja el (a többi `drop`-ot eldobja) – ez az
  egyetlen protokoll-változás (kicsi, visszafelé nem kompatibilis szándékosan). A kliens helyi
  mentései (`cica.items`, járművek) új kulcsot kapnak.

## Teljesítmény-keret

A mostani kód minden képkockán újraszámolja a világot a látótérben (~12×12 tömb). Az új
világban a régiók cache-eltek (korlátos, pl. 64 régió); egy teljes képkocka világ-lekérdezése
(ház/fa/jármű/talaj/út a látótérben) ne legyen lassabb a mostaninál. A kivitelező méri
Node-ban (kamu böngésző) és a tesztbe rögzíti a határt.

## Tesztek (világ-szintű invariánsok, 5×5 régión mintavételezve)

- Determinizmus (ugyanaz a régió kétszer ugyanaz).
- Kezdőpont: szabad (nincs tóban/házban/fán), út rajta, a (0,0) régió város.
- Házak: semmi két ház nem fedi egymást (+térköz); egyik sem az út folyosóján vagy tóban;
  az ajtó szabad és az utcán elérhető; **a vetített sziluett-teszt szerint egy ház sem takarja
  más ház ajtaját**; a generált házak közül egyet sem szűrünk ki.
- Utak: folytonos, a csomópontokat összeköti, a törésszög a korláton belül; a bevezetők
  tengelyirányúak; az út szélessége a megadott tartományban.
- Táj: tó/hegy nem metszi egyetlen út folyosóját sem; a fák nincsenek úton/házon.
- Elérhetőség: a kezdőpontból a szomszédos városok közötti út mentén az útkereső talál utat.
- Rövid út (garancia): minden sorban és oszlopban két város között legfeljebb egy nem-város
  régió van; a két város **széle** közötti távolság legfeljebb 3300 px (≈ 6 mp autóval); a
  mintán a városarány 45–70%. Ezek szerkezeti tulajdonságok, nem a hash hangolásával elért
  mintaeredmények.
- Járművek az úton állnak, nem tóban/házban.
- Táblák: minden városnak van településtáblája a nevével; nevek értelmesek (nincs üres/ismétlődő).
- Szerver: a régi alakú vagy más verziójú tárgylista betöltéskor eldobódik; az új alakú megmarad.
- Meglévő, a világtól független tesztek (szobák, tárgyak, hálózat, koppintás, jármű-fizika)
  változatlanul zöldek; a rács-alapú tesztek az új invariánsokra cserélődnek.

## Fázisok (a megvalósítás sorrendje)

A világ-függő meglévő tesztek (házak, fák, járművek) csak az adott fázis végére lesznek
újra zöldek; a terv minden fázisban megmondja, melyik teszt van átmenetileg a régi vagy az
új világhoz kötve, és a fázis végén a teljes teszt zöld.

1. Régió-modell, cache, út-gráf, görbe utak és rajzuk, zöld talaj, kezdőpont, járművek az utakon.
2. Városok: utcák, telkek, házak (vetített takarás-teszttel), állatok, kerti fák.
3. Táj: tó, hegy, erdő, mező + ütközés + útkereső-akadályok + rajz.
4. Táblák + városnevek.
5. Szerver-verziózás (`{v:2}` lista + `w` mező a `drop`-on), dokumentáció (ADR-0017,
   CHANGELOG 0.16.0, CLAUDE.md). A repó-munka (1–5. fázis) nem vár a felhő-kiadásra; a
   **Cloud Run kiadás külön, a felhasználó jóváhagyásával és a `gcloud auth login` után**
   történik, és addig a szerver régi változata fut (a régi kliens addig is működik).

## A kivitelezőre marad

A számértékek hangolása (régióméret, sugarak, sor-távolság, szélességek, sűrűségek) a
tesztek és a képernyő alapján; a színek és a rajzok finomítása; a városnév-lista tartalma;
a cache pontos kulcsolása; a Bézier-vezérpontok eltolásának pontos képlete.

## Kockázatok

- Ez a mostani legnagyobb változtatás: a `game.js` jó része érintett; a világ-szintű tesztek
  és a fázisonkénti zöld teszt a védőháló.
- Valódi telefonon/böngészőben a kinézetet a felhasználónak kell megítélnie; a színek és a
  sűrűségek hangolhatók maradnak (konstansok az fájl elején).
- A szerver-kiadáshoz újra be kell jelentkezni a `gcloud`-ba (a bejelentkezés lejárt).
