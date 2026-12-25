# ADR-0044: A kikapcsolt kinti tanyaudvar kódjának törlése

- Állapot: Elfogadva
- Dátum: 2026-12-25

## Kontextus
Az ADR-0038 óta a gazdaság a tanya-szobában van, a kinti udvar (`yardsOn = false`) nem fut a játékban, csak a tesztek kapcsolták vissza. ~300 sor halott kód maradt a `game.js`-ben (a szerkezeti elemzés is ezt találta).

## Döntés
A `game.js`-ből törölve: `yardsNear`, `yardSpots`, `yardAnimalPos`, `yardTarget`, a kerítés rajza/akadálya, `houseGhost`, `drawYards`, `pushYardItems` és a rajzlista-típusok (`tkerites`/`tnoveny`/`tallat`/`tetet`), az udvari tesztek. Megmaradt a `collideFences` (átnevezett tartalommal: `solidRectsNear`), mert a strand szilárd építményeit (kocsi, bódé, fülke) ez ütközteti és ez adja a `collectObstacles` `rects` kulcsát. A `World.farmyardOf` a `world.js`-ben marad (a világ-teszt fedi).

## Elvetett alternatívák
- Meghagyás kikapcsolva: halott kód, amit a tesztek tartanak életben.

## Következmények
- (+) ~300 sorral kisebb `game.js`, kevesebb fél-élő út.
- (−) Az udvar visszahozása új munka lenne (a git története megőrzi).
