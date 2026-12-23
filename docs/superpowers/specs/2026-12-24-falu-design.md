# Falu: vetés, aratás, állatok, eladás – tervezet

Dátum: 2026-12-24 · Állapot: jóváhagyott irány (a felhasználó „yes”-e), megvalósítás: 0.26.0

## Cél és miért
A játékot egy hétéves gyerek is önállóan játssza, miközben (most tanul olvasni és számolni) gyakorolja ezeket. Az életszimuláció
első lépése: **falvak**, ahol vetni, aratni, állatot tartani és a termést eladni lehet. A falu nyersanyagot ad, a város később
(külön lépés) gyárt és szolgáltat.

## Alapelvek (a gyerekes használhatóság feltételei)
- **Kép + rövid, NAGYBETŰS szó**, nincs felolvasás (a felhasználó döntése), nincs hosszú szöveg.
- **Nincs kudarc / büntetés:** semmi nem hal meg, nem veszik el; az éhes állat csak szomorú és nem termel.
- **Kis számok (1–10), fix árak, kerek összegek,** nincs ingadozó ár.
- **Egy kör < 1 perc**, látható három lépés (mag → hajtás → termés), csilingelő/ünneplő visszajelzés (szöveges + vizuális).
- A meglévő irányítás: nyíl + `E`, koppintás telefonon; **minden elem nagy** (≥ ujjnyi), egy elrendezés mindhárom eszközön.

## Mi készül (0.26.0)
1. **Települések típusa** (`world.js`): minden városi régió `kind`-ot kap: `'varos'` vagy `'falu'`. A falu kisebb (sugár
   `VILLAGE_R_MIN..MAX` = 220..300), házai: lakóház, **bolt**, és új típus **tanya** (`'tanya'`). Nincs benne gyár/iskola/iroda/étterem.
   A kezdő város (0,0) mindig város marad (spawn). A falu neve a `townName`-ből jön, a `town.kind` a `regionAt`-ban dől el
   (`rand01(rx, ry, 7)`, ≈ 40% falu a városi régiókból), determinisztikusan.
2. **Tanya (belső szoba):** `roomFor('tanya')`, `farmLayout(rw, rh)` egy forrásból (rajz + `E` + koppintás + NPC): 6 ágyás
   (2×3), tyúkól (2 tyúk), istálló (1 tehén), takarmány-láda, öntöző-kanna jelzés, kijárat. Szoba: 520–640 × 380–480 (mint a többi
   nem-lakóházi szoba, `roomScale`).
3. **Vetés és aratás:** ágyás `E`: üres → vetőmag-választó menü (répa 🥕 / paradicsom 🍅 / uborka 🥒, ikon + szó, ingyenes mag);
   `sprout` fázisban `E` = öntözés (a hátralévő idő felére csökken, egyszer); `ripe` fázisban `E` = arat (+1 a szatyorba, az ágyás
   üres). Növekedési idő a valós (`worldClock`) időből: répa 40 s, paradicsom 60 s, uborka 80 s; a fázisok időbélyegből számolódnak
   (a szoba elhagyása közben is nő), ezért a mentés időbélyeget tárol.
4. **Állatok:** tyúk → tojás (45 s), tehén → tej (90 s). Etetni kell: takarmány-ládánál `E` = takarmány a kézbe, az állatnál `E` =
   megetet (a termelés ekkor indul). Etetés nélkül az állat szomorú (ikon), nem termel, nem hal meg. Kész termék: `E` = a szatyorba.
   Új étel: **tej** (`FOODS.tej`, ár 80 Ft).
5. **Eladás a boltban:** új **eladó-zóna** a pultnál: `E` a pultnál, ha van a szatyorban eladható (répa, paradicsom, uborka, tojás,
   tej): az egész szatyor-készlet **fix eladási áron** (a vételár fele, kerekítve 5-re) pénzzé válik, sorban, egy gombnyomásra egy fajta;
   kép + szám + összeg jelzés. (A vásárlás/kassza a régi marad.)
6. **Olvasás/számolás beépítve:** minden termék és tevékenység kép + NAGYBETŰS szó (RÉPA, TOJÁS, TEJ, ETET, ARAT...); darabszám
   és összeg jelzése számmal (pl. `3 × 50 = 150 Ft`); az ágyás-menü és az eladás kis számokkal.
7. **Mentés:** `cica.farm` (`farm[houseSeed]` = ágyások + állatok időbélyegekkel), helyi + a fiók-szinkronban (`ACCT_SYNC_MAX`
   szabályai szerint), betöltéskor korlátos és tisztított (mint a `loadEconomy`).

## Nem cél (később)
Közös munkarendszer (pincér, tanár, programozó stb.), gyár-bővítés (kesztyű, sapka, nadrág, kabát, játékgyár), birka/gyapjú,
piac, szülői összefoglaló, hang. Szerverváltozás nincs.

## Megközelítések (megfontolt alternatívák)
- **A) Belső szobás tanya (választott):** a meglévő szoba-rendszerre (`roomFor`, `*Layout`, `onUse`, koppintás) épül, minimális
  új világ-kód. Egy új háztípus + egy új szoba. Gyors, jól tesztelhető.
- B) Szabadtéri földek a falu körül: szebb, de új akadály/rajzlista/útkereső/ütközés/mentés-rendszert igényel – nagyobb kockázat.
- C) Egyetlen közös „farm” a játékosnak: nem kapcsolódik a térképhez, nem felel meg a „falu” elképzelésnek.

## Kockázatok
- **A térkép megváltozik:** a falvak kisebbek és más házai vannak, ezért a mostani városok egy része átalakul; a `seed`-alapú
  mentések (hűtő, dísz) a megváltozott házaknál „elárvulnak” (nem sérülnek, csak nem látszanak). Elfogadjuk; a kezdő város marad.
- A `buildTownHouses1` min-speciális szabálya falunál más (1 bolt + 2 tanya): külön tesztelni.
- Telefonos elrendezés: a tanya-szoba kis képernyőn is elférjen (`roomScale`).
