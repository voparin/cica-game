# ADR-0030: Szabadtéri tanyaudvar a falu északi sorában

- **Státusz:** Elfogadva (részben felváltja: [ADR-0027](0027-falu-tanya.md) szoba-alapú tanyáját)
- **Dátum:** 2026-12-24

## Kontextus
A szoba-alapú tanya (ADR-0027) működött, de nem volt hiteles: a gazdaság egy szoba belsejében élt, a világban csak egy épület állt. A cél:
látható, kerítéses udvar, amelyen gyalog vetsz, öntözöl, aratsz, etetsz, és az állatok kint járkálnak.

## Döntés
- **Elhelyezés (`world.js`):** minden tanya-háznak saját udvara van a háta mögött (északra). A falu déli házsorának háta a főutcától ~14 px-re van,
  ott nincs hely, ezért a falu-kiosztás (`buildTownHouses1`, falu-ág) a **két tanyát az északi sorba** teszi (`h.y < node.y`), a déli tanya
  lakóház lesz (`buildVillageHouses`: déli sorban nincs nyers tanya), a bolt lehetőleg délre kerül. A szigeti 5 faluban soronként 2 ház van, így
  mind a 10 tanyának jut udvar.
- **`World.farmyardOf(house)`:** `null` vagy befagyasztott, megosztott `{ x0, y0, x1, y1, out, plots[6], pen, feed, gate, fence[] }`.
  Az udvar a ház szélességű (a kereszt-utcától távolabbi oldalon `YARD_PAD`-dal szélesebb), `YARD_D` = 190 mély; elöl 2×3 ágyás, mögötte a karám
  és a takarmányláda; a kapu (`YARD_GATE` = 50) a kereszt-utcától távolabbi oldalon nyílik. Érvényes, ha a szigeten van (part-ráhagyással),
  nem lóg útra, tóra/hegyre, házra, másik udvarra; különben `null`. A fák nem állnak az udvaron (`treeFree`).
- **Rajz (`game.js`):** a talaj (`drawYards`, az utak után) lapos; a kerítés-darabok (`'tkerites'`, ≤ 22 px), növények (`'tnoveny'`), állatok
  (`'tallat'`) és a takarmányláda (`'tetet'`) a rajzlistába kerülnek (`pushYardItems`). A magas tanya-ház eltakarná a hátsó udvart, ezért
  **áttetsző (40%)**, ha a játékos az udvarban vagy 50 px-re van (`houseGhost`). Az állatok szavai csak 150 px-en belül látszanak, messziről színes pont.
- **Akadály:** a kerítés vékony téglalapok (`fenceRectsOf`), a `collectObstacles` `rects` kulcsa és az `isBlocked` kezeli (az útkereső a kapun át
  vezet), `collideFences` a gyalogosnak (`FENCE_PAD_FOOT` = 8) és a járműnek (`FENCE_PAD_VEH`).
- **Interakció:** `yardTarget(x, y)` – a legközelebbi ágyás / állat / takarmányláda (`YARD_RANGE` = 36) – az `onUse` kint, az üres kéz / tárgy
  elsőbbsége elé kerül; a vetőmag-menü kint is megy (`menuKind() === 'mag'`, `player.seedYard`), áll a játékos, a fel/le a menüt lépteti.
  A szabályok (`sow`/`waterPlot`/`harvestPlot`/`feedAnimal`/`collectAnimal`, `farm[houseSeed]`) és a mentés változatlanok.
- **Állatok:** `yardAnimalPos(Y, i, t)` – az idő tiszta függvénye (nincs `Math.random`), az otthona körül kószál a karámon belül.
- **A szoba:** a tanya belseje lakószoba (`roomFor('tanya')` berendezett), a `farmLayout`/`drawFarm`/`drawPlot`/`drawPenAnimal` megszűnt.

## Elvetett alternatívák
- Közös udvar a falu szélén: kevesebb kód, de a tanya-ház nem tartozna hozzá látványban.
- A szoba megtartása az udvar mellett: két párhuzamos rendszer, kétszeres karbantartás.
- A déli sor mögötti udvar: nincs hely a főutcáig (~14 px).

## Következmények
- (+) hiteles, látható gazdaság; a meglévő szabályok, mentés és fiók-szinkron változatlanok, szerverváltozás nincs.
- (−) a ház-seed alapú régi tanya-mentések a megváltozott térképen elárvulhatnak (nem sérülnek).
- (−) a tanya-ház mögött az udvar csak áttetsző házzal látszik jól; kintről nézve részben takart.
- (−) falunként legfeljebb 2 tanya-udvar; ha az északi sor szűk, kevesebb tanya lenne (a világ-teszt őrzi, hogy minden faluban 2 van).
