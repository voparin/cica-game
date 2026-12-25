# ADR-0039: Valódibb tyúk, nyulak és bárányok a tanyán

- Állapot: Elfogadva
- Dátum: 2026-12-25

## Döntés

- Az `ANIMALS` 7 állat: 0–1 tyúk (tojás), 2 tehén (tej), 3–4 nyúl (CSOKINYUSZI, 50 mp), 5–6 bárány (VATTACUKOR, 70 mp). Az első három sorrendje a régi mentésé; a régi (3 állatos) mentés betöltéskor kiegészül éhes állatokkal (`ANIMAL_COUNT` 7, a kinti udvar kódja `YARD_ANIMALS` = 3).
- Új FOODS: `csokinyuszi` (90 Ft), `vattacukor` (80 Ft), ikonjuk a `drawGood`-ban; mindkettő eladható (a bolti ár fele, 5-re kerekítve: 45, 40).
- Rajz: a `drawAnimalBody(kind, st)` fajtánként rajzol – a tyúknak szárnya, farktollai, tarajos feje, toklyója, csőre és lába van; nyúl: hosszú fülek, pamutfarok; bárány: göndör gyapjú, sötét arc. (A régi igaz/hamis hívás tehén/tyúk marad.)
- A tanya-szoba jobb oszlopa: tyúkok, nyulak, bárányok (2–2 karám), alul a tehén; az etető az ágyás-sorok között (`farmLayout`: `coop`, `hutch`, `sheep`, `stall`, `feed`). Az `E`/etetés/gyűjtés a meglévő szabályok szerint.
- Mentés: `cica.farm` állat-listája 7 elemű (tisztított); a fiók-szinkron legrosszabb esetben kevesebb tanyát visz (≈ 15 a teli hűtők/fák mellett; a határ 45 000 karakter változatlan). Szerverváltozás nincs.
