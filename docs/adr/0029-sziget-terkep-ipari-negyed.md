# ADR-0029: Véges sziget (5×5 régió), tenger, két térkép, ipari negyed

- **Státusz:** Elfogadva
- **Dátum:** 2026-12-24

## Kontextus
A világ végtelen volt: nem volt hová „eljutni”, nem volt áttekintés, és a gyárak szétszórva álltak a városokban. A kérés:
térkép, a játéktér legyen kisebb, a gyárak legyenek sűrűbben egy helyen. Korlát: nincs szerverváltozás, a világ marad
determinisztikus és tiszta függvényekből áll (ADR-0017), a telefon (érintés) is használja a térképet.

## Döntés
**A megközelítés:** a játék egy véges szigeten zajlik; a `world.js` a végtelen generátort változatlanul tartja (`World.gen`, csak a
teszteknek), a nyilvános lekérdezések a szigetre szűrtek; a `game.js` tengert rajzol köré, és térképet ad hozzá.
- **5×5 sziget:** `C.ISLAND_MIN = -2`, `C.ISLAND_MAX = 2` (régióindexek), `islandBounds()`, `inIsland(x, y, margin)`,
  `townsOnIsland()` (a települések: `{rx, ry, name, kind, x, y, r}`, megosztott, befagyasztott). Az utak (mindkét végpont
  bent), házak, fák, járműhelyek, csónakok, lámpák, táblák, táj és körök a szigetre szűrtek; a parton átlógó tó/hegy egészben marad.
- **Kényszerített tó:** a szigeten magától nem lenne tó, így a csónak elérhetetlen lett volna. A `forcedLake()` egy nem-város
  régióban (előbb a kezdő várostól ≥ 2 régióra, szándékoltan tavas) determinisztikusan tavat helyez el, a part felé
  `ISLE_LAKE_PAD` = 150 px szárazfölddel.
- **Ipari negyed:** `industrialSide(rx, ry)` → `'w'`/`'e'` a régió hash-éből; a város gyárai a csomóponttól e felén csoportosulnak.
  Kis (5–7 házas) városban 2–3 gyár (`FACTORY_SHARE` = 0,4), a gyárak ≥ 60%-a az ipari oldalon; a speciális házak 40–60%-a gyár,
  legalább 1 lakóház marad, a többi speciális típus szórva. Minden csere a takarást ellenőrző `swap`-en át megy.
- **Tenger és fal:** `COAST_MARGIN` = 60 px, `clampToIsland`, `collideCoast`: gyalogos, jármű, ló a parti sávnál megáll és csúszik;
  a `isBlocked` a tengert foglaltnak veszi (útkereső, hóember), a koppintás a part legközelebbi pontjára vezet.
  `drawSea()` (talaj és tavak után, utak előtt): víz, hullámok, sekély sáv, hab, homok (télen havas); a déli, parton átlógó hegycsúcsok
  a partvonalra vágva rajzolódnak.
- **Két térkép:** izometrikus rombusz-nézet, az alap (`buildMapBase`: tenger, part, erdő, mező, tó, út, hegy) egyszer épül
  offscreen vászonra; az ikonok és nevek képkockánként rajzolódnak. Kis térkép (`drawMiniMap`): bal felül, a játékos középen,
  koppintásra/kattintásra nyílik. Teljes térkép (`drawFullMap`, `mapOpen`): `M` nyit/zár, `Esc` és a ✕ zár; nyitva a játék áll.
  `mapTap` a településre koppintva célt ad („IRÁNY: …”).
- **`roadRoute`:** az útkereső (`findPath`) 3000 px-ig lát, a távoli településekhez Dijkstra az országutak végpontjain; elakadáskor
  `navRetry` (kitolat, vár, sávot vált, 12 hiábavaló próba után feladja).

## Elvetett alternatívák
- **B) Továbbra is végtelen világ, térkép a bejárt részről:** nincs „vége”, a térkép felderítést kívánna és mentést; a kért kisebb játéktér nem teljesül.
- **C) Kisebb (3×3) vagy nagyobb (7×7) sziget:** a 3×3 túl kevés település/tó/hegy, a 7×7 a kért „kisebb terület” ellen megy és a távoli utazás hosszú lenne; az 5×5 ~13 települést ad.
- A tó magától (hash) is lehetne: a szigeten nem lett volna, ezért a kényszerítés.

## Következmények
- (+) Áttekinthető, véges világ térképpel; sűrű ipari negyed; a csónak elérhető.
- (−) A régiók/települések átrendeződtek: a ház-seed alapú mentések (hűtő, tanya, díszek) árvává válhatnak.
- (−) A szigeten kívül mentett járművek visszahelyeződnek (a betöltés kihagyja őket); a tengerbe esett tárgy/hóember a mentésben marad, de nem rajzolódik.
- (−) Távoli településre koppintva ritkán (~1%) elakad a gyalogos/lovas: újra kell koppintani.
- (−) Házban érintős módban nincs térkép-gomb (billentyűvel az `M` működik).
- (−) A gyárak a speciális házak 40–60%-át adják (nem 70%): a típusváltozatosság és a lakóház elsőbbséget kapott.
- Következő terv: hiteles, szabadtéri tanyaudvar (0.29.0).
