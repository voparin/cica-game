# ADR-0040: Menetrendszerinti busz és vonat

- Állapot: Elfogadva
- Dátum: 2026-12-25

## Döntés

- A `world.js` `World.transit()` (befagyasztott, gyorsítótárazott) vonalakat ad: két település közötti országút-lánc (a köztes régió-csomópontokon át, más településen nem). 5 buszvonal (3 a kezdővárosból) és 2 vonatvonal (a leghosszabb, városonként legfeljebb egy). Egy vonal: `kind` (`'bus'`/`'vonat'`), `name`, `color`, `stops` (2 megálló: `x, y, a, town`), `path`/`cum`/`len`, `speed`, `dwell`, `period`, `lat`.
- A busz a megállóját a településkorongon belül, az úton (jobb sáv), a vonat a korongon kívül, az úttól `RAIL_OFF` = 70 px-re futó saját sínen közlekedik (talpfák + két sínpár, `drawRails`; a sín nem akadály, nem szilárd).
- A jármű helye az idő tiszta függvénye: `World.transitAt(line, k, t)` (k = 0/1, két jármű vonalanként, felváltva állnak a két végén; megáll `dwell` mp-re: busz 14, vonat 12; `at` = 0/1 a megállónál, −1 menet közben). Nincs szerver, nincs `Math.random`; a `worldClock()` adja az időt, a tesztben `setWorldClock`-kal pinelhető.
- Játék (`game.js`): `drawBusSprite`/`drawTrainSprite` (doboz-rajz, ablaksor), `drawStop` (oszlop + tábla: a vonal és az irány, a következő érkezés mp-ben / „MOST ÁLL ITT – E”; vonatnál peron és állomásépület), `pushTransitItems` (`'transit'`, `'megallo'` a rajzlistában).
- Utazás: megállónál (≤ 110 px), ha áll ott jármű, az `E` felszáll (`player.ride = { line, k }`); ha nem, üzenet a hátralévő időről. Utazás közben a játékos a járművel megy (`transitTick`), a kamera követi, a nyíl/koppintás nem mozgat; a táj „az ablakban” látszik: `drawRideHud` plafon- és ülés-sáv, ablakoszlopok, fent a vonal és a cél, lent a következő megálló + mp. Leszállni csak megállóban lehet (`E`), a megálló mellett, szabad helyre.
- Gyerekbarát: kép (🚌/🚆) + rövid nagybetűs szó, nincs ár, nincs büntetés (a jegy ingyenes). A forgalmi szimuláció és az útkereső nem veszi észre a buszt/vonatot (nem akadály, nem ütközik).
- Nem mentett, nem hálózati, a szerver változatlan.

## Következmények

- Új vonalfajta a `World.transit` választásába és a `drawTransit`/`drawStop`-ba kerül; új, a világban álló elemet a rajzlistába kell tenni.
- A sarkokon a sávtolás miatt a jármű képe kissé ugrik (a teszt ezt megengedi).
