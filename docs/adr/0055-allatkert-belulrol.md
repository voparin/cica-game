# ADR-0055: Állatkert belülről; a tanyai termék is ennivaló

- Állapot: Elfogadva
- Dátum: 2026-12-26 (módosítja: ADR-0045, ADR-0046)

## Kontextus
A felhasználó kérése: minden állathoz lehessen bemenni, az ő szintjükön legyünk, legyen mindegyiknek különlegessége, reagáljanak a simogatásra, és az eleséget a ketrecükből lehessen odaadni. A tanyai termék is legyen hazavihető, hűtőbe tehető, megehető.

## Döntés
- **Külön modul:** `zoo.js` (a game.js előtt töltődik) – a felülnézeti állatkert és a kifutó belső nézete.
- **Kifutó:** `player.pen` (futásidejű), `menuKind() === 'allat'`. Három cél: eleség-láda, állat, kapu; ← → választ, `E` vagy koppintás cselekszik. A `penLayout` a rajz és a koppintás közös forrása.
- **Állapot az időből:** `penState` (simogatás, evés, mutatvány) és `penMove` tiszta függvények. A mutatvány evés után, minden 2. simogatás után, és nyugalomban magától is jön.
- **Eleség:** csak a kifutóé, ingyen van; a kéz és a szatyor érintetlen. A közös láda megszűnt.
- **Tanya:** a hűtő és az eladás a szatyrot és a termékzsákot együtt kezeli (`carried`, `takeCarried`); a konyhaasztalnál üres kézzel a szatyorból választható étel (`eatFromBag`).

## Következmények
- (+) Új állat: `ZOO` + `drawZooAnimal` + `PEN` sor + `drawZooFriend` ága.
- (−) Állatonként két rajz van: felülnézeti és közeli.
