# ADR-0067: KÖNYVESBOLT – délelőtt írás, délután eladás

- Állapot: Elfogadva
- Dátum: 2026-12-28

## Kontextus
A felhasználó könyvesboltot kért: délelőtt könyvet lehessen írni, délután jöjjenek a vevők, és színt (citromsárga, piros és a többi) meg fajtát (mesekönyv, zenefüzet, iskolafüzet, képeskönyv, számoló, újság, folyóirat) kérjenek.

## Döntés
- A 12. bolt a BOLTSOR-on (`konyves`, `konyv.js`), a FABRIKA két szakaszával: délelőtt készül az áru (3 darabtól nyitható, legfeljebb 6 fér a polcra), délután fogy. A szakasz a bolt saját ideje, nem a játék órája.
- A hét fajta három csoportban választható (könyv, füzet, újság), mert hét gomb telefonon olvashatatlanul keskeny lenne.
- Az írás választásokból áll, és fajtánként más: mese négy mondatból, rajzok, dal hangokból, hírek; a számolóban és az iskolafüzetben jó válasz is van (a számkör és a betűk a szülői menü TANULÁS lapjáról). Itt is csak a második hiba után villog a jó gomb. Ez a könyv tartalma, ezért akkor is megmarad, ha a szülői menüben a feladatok ki vannak kapcsolva.
- A vevő külön mutatja a színt és a színtelen fajtát, így két tulajdonságra kell egyszerre figyelni. A tévesztők közt elöl áll a jó szín rossz fajtával és fordítva. Minden negyedik vevő olyat kér, ami nincs a polcon: azt ott helyben meg kell írni.
- A megírt tartalom a polccal együtt mentődik (`packBiz` `konyv` mezője), tisztított betöltéssel; szerverváltozás nincs.

## Elvetett alternatívák
- Szabad szövegbeírás billentyűzettel: kezdő írónak telefonon nehéz, később hozzátehető.
- A játék órájához kötött délelőtt: várakozni kellene.

## Következmények
- (+) A BOLTSOR mindkét sora hat üzlet, tele van: a következő bolthoz új elrendezés kell.
- (−) Az iskolafüzetbe számolás kerül, ha nincs a tanult betűkből kirakható szó.
