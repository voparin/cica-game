# ADR-0071: Soronként más boltok: a második BOLTSOR hét új üzlete

- Állapot: Elfogadva
- Dátum: 2026-12-30

## Kontextus
A felhasználó specifikációja új boltokat, szolgáltatásokat és bankot kér. Az első sor 12 helye betelt. A döntése: a boltsorok minden településen mások legyenek; most a második sor teljen meg az új boltokkal, a többi egyelőre üres, „HAMAROSAN NYITUNK” táblával. A meg nem adott árakat ránk bízta.

## Döntés
- **Melyik sor mi (`rows.js`):** `rowKind(kulcs)`: 1 = a régi 12 bolt (`BIZ`), 2 = az új boltok (`BIZ2`), 0 = üres. Az első sor az, ahol a játékos elkezdte; a második az ehhez legközelebbi, még el nem kezdett település. A sor fajtája a megnyitott boltokból következik, a második sor helye viszont az első nyitáskor eldől és mentődik (`packBiz` `masodik` mezője), hogy később ne ugorjon át máshová. Ezért a korábban több településen megnyitott régi boltok is a helyükön maradnak.
- **Sorrend:** változatlan (ADR-0068): a második soron akkor nyílik bolt, ha van egy teljes régi sor; ha több is meg van kezdve, egy teljes elég. A nyitási ár a második soron is 200 Ft-tól indul.
- **A boltok (`piac.js`):** halbolt, fenyőfabolt, karácsonybolt, csokibolt, bútorbolt, játékbolt, iskolaszerbolt. A játékos az eladó. Táblából mennek: a rendelés `lep` mezője sorolja a lépéseket, a menetet egy közös, tiszta függvény (`piacStage`) adja.
- **Árak:** a specifikációból: hal, fenyő, dísz 100; gyertya, girland 200; mézeskalács, koszorú 300 Ft. Kitalált: csoki 150, bútor 300, játék 200, iskolaszer 50 Ft darabonként. A karácsonyboltban a szülői menü a dísz árát állítja, a többi ennek két-, illetve háromszorosa.
- **Üres helyek:** a második soron öt hely szabad a szervizpontnak, a nyomozásnak, a mosodának, a banknak és egy későbbi boltnak.
- **Kimarad:** a hiánypótló bolt, a felhasználó kérésére.

## Elvetett alternatívák
- Rögzített település a második sornak: aki épp ott kezdte az első sort, annak ütközne.
- A régi boltok kicserélése a már megkezdett sorokon: elvenné a játékos boltjait.

## Következmények
- (+) Új bolt a második sorra: egy `BIZ2` sor, egy `piacOrder` ág és a rajza.
- (−) Új bolt csak a `BIZ2` végére kerülhet: a rendelések és a díszek mentése a sorszámból jön. Az első sor (`BIZ`) ezért nem bővíthető.
- (−) Egy régebbi, gyorsítótárból futó kliens az új boltokat nem ismeri, és mentéskor elhagyná.
