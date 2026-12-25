# ADR-0038: A szoba-tanya visszatér; a játékos kezei látszanak és mozognak

- Állapot: Elfogadva (a tanya-részben felváltja az ADR-0030-at)
- Dátum: 2026-12-25

## Háttér

A kinti tanyaudvar (ADR-0030) a házak mögé szorult, kicsi volt és a ház takarta, a játékosnak nem volt használható. Kérés: legyen újra „kiterítve”, mint korábban.

## Döntés

- A tanya-házba belépve ismét a teljes képernyős gazdaság-szoba látszik (`roomFor('tanya')` → `farm: true`; `farmLayout`/`drawFarm`/`drawPlot`/`drawPenAnimal`, `E`: ágyás / állat / etető / kijárat, vetőmag-menü `menuKind() === 'mag'` a szobában). A szoba mérete a nem-lakóházi 520–640 × 380–480.
- A kinti udvar ki van kapcsolva (`yardsOn = false`: `yardsNear` üres, `houseGhost` hamis); a kód és a `World.farmyardOf` megmarad, a tesztek `setYards(true)`-val bekapcsolják. Az állapot (`farm[seed]`, mentés, fiók) változatlan.
- Kezek: a `drawPerson` minden alakon rajzol két kart és kezet (`drawArms`, `armsFor`); a záró `pose` argumentum `{ k, u }`. A játékos rövid mozdulatai: `startAct(k)` (`ACT_T`: dig, water, harvest, feed, collect, build, shelf, pay) a vetésnél, öntözésnél, aratásnál, etetésnél, gyűjtésnél, homokvárépítésnél, a polcról vételnél és minden fizetésnél; folyamatos: szövés (`weave`), íróasztal (`type`), ugrálás (`up`). Az NPC-k: `npcPose` (polcnál vásárló, szövő, pénztáros). Eszközök a kézben: kanna, mag, pénzérme.
- Szerverváltozás nincs.

## Következmények

Új mozdulat: `ACT_T` + `armsFor` ág + `startAct` hívás a cselekvésnél.
