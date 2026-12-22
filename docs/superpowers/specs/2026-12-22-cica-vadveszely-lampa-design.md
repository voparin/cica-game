# Kiugráló állatok, vadveszély-táblák és közlekedési lámpák – rövid terv

Dátum: 2026-12-22. Állapot: a felhasználó jóváhagyta a beszélgetésben („ok").

## Cél és indok

Az új, régió-alapú világ (ADR-0017) üres utakat ad. Élőbbé tesszük: a vidéki utakon
**figyelmeztető táblák** (vadveszély – ugráló őz; állatok az úton – tehén) jelzik az
**átkelési helyeket**, ahol időnként tényleg átugrik egy **nyúl, őz vagy róka**, a
mezők mellett lassan átballag egy **tehén**; a városokban egyes kereszteződésekben
**közlekedési lámpa** áll. A felhasználó a két európai (piros szegélyű, háromszög)
táblát hozta példának.

## Nem cél

- Önjáró forgalom (külön, későbbi feladat; a lámpa addig csak látvány).
- Büntetés, pontszám, sérülő állat – az ütközés enyhe: a jármű megrándul és lelassul,
  az állat megijed és elszalad (nem sérül).
- Szerver- vagy hálózati változás: minden determinisztikus a seedből és az óraidőből
  (`Date.now()`), így mindenki ugyanazt látja, szerver nélkül.

## Megközelítések (a döntés: determinisztikus, világ-generált)

1. **Determinisztikus, a `world.js`-ből** (választott): az átkelési helyek és a lámpák
   a világgenerátor részei (tiszta függvények, cache-elve), az állatok mozgása
   az óraidőből számolt. Nincs szerverállapot; tesztelhető Node-ban.
2. Szerver-vezérelt állatok: pontos közös állapot, de új protokoll és szerver-tick –
   túlzás egy hangulati elemhez.
3. Csak kliens-oldali véletlen: egyszerű, de nem közös és nem tesztelhető.

## Működés

**Átkelési helyek** (`World.crossingsIn(x,y,r)`): az országutakon (`kind:'ut'`),
úttesten, legalább `town.r + 150` px-re a városkorongoktól, 0–2 élenként (hash).
Mező: `id`, `x`, `y` (az út középvonalán), `a` (útirány), `kind` (`'vad'` vagy
`'tehen'`), `cycle` (másodperc), `phase`. A fajta: erdő/hegy környékén `'vad'`, mező
(barázdás) környékén `'tehen'`, egyébként `'vad'`.

**Figyelmeztető táblák**: a `World.signsIn` új fajtái `'vad'` és `'tehen'`; az
átkelési hely előtt ~200 px-re, az út szélétől 8–30 px-re, mindkét irányból (ahogy a
`telepules` táblák a bejáratoknál). Rajz: piros szegélyű háromszög, fekete sziluett
(ugráló őz / tehén).

**Állatmozgás** (`game.js`, `crossingAnimals(cx,cy,r)`): az óraidőből
`t = Date.now()/1000`; minden `cycle`-ben egy átkelés, a `phase`-től `T_cross` másodpercig:
nyúl cikkcakkban ~250 px/s, őz ugrálva ~300 px/s, róka futva ~220 px/s, tehén
~40 px/s. Útra merőlegesen, az egyik oldalról a másikra; az ajtó/fa-ütközés
nem érinti. A rajzlistába kerül (`type:'allat'`, új fajok: `nyul`, `oz`, `roka`,
`tehen`), a `buildDrawList`-ben, hogy a takarás helyes legyen.

**Ütközés (enyhe)**: ha a játékos járműve ≥ 60 px/s-mal halad, és a jármű teste
(`vehicleReach`) 20 px-en belül van egy átkelő állattól: a jármű sebessége
×0,4-re csökken, a kamera röviden megrándul, az állat megijed (elszalad merőlegesen,
fut). Gyalogosként nincs ütközés (az állat kikerül).

**Lámpák** (`World.lightsIn(x,y,r)`): a városok főutca–kereszt-utca
kereszteződéseinek ~50%-ában, hash alapján: `id`, `x`, `y`, `phase`. Két oszlop
a kereszteződés két szemközti sarkán (egy az E–W, egy az N–S irányhoz), úttesten
kívül, házakon kívül. Ciklus: 24 s – E–W zöld 10 s → sárga 2 s → piros 10 s → sárga
2 s, az N–S ellentétes fázisban, a `phase` eltolással. A lámpa csak látvány; a
`collectObstacles`-ba nem kerül (az útkereső ne akadjon el rajta). A rajzlistába
kerül (`type:'lampa'`).

## Korlátok és kockázatok

- A tesztek determinisztikusak: az óraidő a tesztben paraméter (`tAt`), nem `Date.now()`.
- Teljesítmény: a `crossingsIn`/`lightsIn` régiónként cache-elt (korlátos LRU), a
  rajzlista-költség nem nőhet 6 ms fölé (a meglévő teljesítményteszt).
- Új, a világban megjelenő dolog → `buildDrawList` (CLAUDE.md-szabály).
- Dokumentáció: ADR-0018, CHANGELOG 0.17.0, CLAUDE.md.
- A kikötés: a `World.signsIn` meglévő tesztje szigorú a fajtákra
  (`telepules`/`seb`/`vege`) – a teszt a két új fajtával bővül.

## Rábízva a kivitelezőre

Az állatok sziluettje és színei, az átkelés pontos görbéje, a megrándulás mértéke,
a lámpa oszlopának méretei – a meglévő rajzstílushoz igazítva.
