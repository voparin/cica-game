# ADR-0051: Belső nézet a buszból és a vonatból

- Állapot: Elfogadva
- Dátum: 2026-12-25

## Kontextus
A felhasználó kérése: a vonatra felszállva a kép váltson olyan nézetre, mintha tényleg a vonaton ülnénk: a vonat szintjéről látszódjanak az épületek, a táj és az autók, valódi arányban. Az eddigi megoldás (ADR-0040) az izometrikus kép fölé rajzolt plafont és üléseket.

## Döntés
- **Szoftveres perspektíva a meglévő 2D vásznon** (`rideview.js`), WebGL és könyvtár nélkül. A világ (x, y) síkja a talaj; a kamera a vonal pályáján (`line.path`), szemmagasságban ül és előre néz. A méretek a világ valódi méretei (ház `w × h × height`, autó 120 × 60), a látószög ~78–88°.
- **A kamera** a jármű közepe mögött `RIDE_BACK` = 130 px-rel van, így megállóban a tábla és a peron a képen marad; a saját jármű nem rajzolódik. Az irány a pálya húrja, legfeljebb `RIDE_TURN` szögsebességgel simítva, mert a pálya törtvonal.
- **Rajzsorrend:** ég (napszak, évszak, csillagok, nap / hold, felhők) → talaj (tenger, sziget, mezők, tavak, utak, buszsáv, sín) → pára → álló dolgok hátulról előre (festő-algoritmus) → hó / levelek → fülke és feliratok (`drawRideHud`). A sokszögek a közeli síkra vágódnak. Szín: árnyalás → éjszaka → pára, gyorsítótárból (`rvCol`).
- **Adatforrás:** az álló dolgok a `buildDrawList()` listájából jönnek, így ami felülnézetben megjelenik, az itt is. A `RIDE_DRAW` tábla típusonként ad rajzot (ismeretlen típus kimarad), a `RIDE_SPLIT` a hosszú dolgokat (szerelvény, peron) külön rendezhető darabokra bontja. A tágabb tájat csak 250 px-enként kérdezzük újra.
- **Vezérlés:** ◀ ▶ vagy húzás = körülnézés (±100°, elengedve visszaáll); `V` vagy a jobb felső gomb = felülnézet / belső nézet. Ugyanez a nézet van a buszon. Minden felszálláskor a belső nézet indul. Közben a vászon `touch-action`-je `none`, különben telefonon a böngésző görgetése elvenné a húzást. Leszálláskor azonnal az izometrikus kép jön vissza.
- Nem mentett, nem hálózati; `player.ride` nélkül semmi nem változik.

## Következmények
- (+) A világ minden eleme látszik belülről is, új függőség nélkül; egy képkocka a füstteszt kamu vásznán ~2–3 ms (korlát: 12 ms, `RIDE_MAX` = 240 elem, `RIDE_FAR` = 3000 px).
- (−) Az új, a világban álló elemnek két rajza van: az izometrikus és a `RIDE_DRAW`-beli. A füstteszt jelez, ha egy rajzlista-típusnak nincs belső rajza.
- (−) A festő-algoritmus egymásba érő testeknél tévedhet; a ház és a mellette álló kis dolgok sorrendjét külön szabály dönti el (`rideItems`).
- A forgalmi autók csak a szimuláció sugaráig (`trafficViewR`) léteznek, ezért a szélén áttűnéssel jelennek meg.
