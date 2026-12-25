# ADR-0049: Körút, körjárati busz (buszsáv) és vonat (saját sín), átszálló pontok

- Állapot: Elfogadva (a nyomvonal, a buszsáv és a menetrend: 0050)
- Dátum: 2026-12-25

## Kontextus
A felhasználó kérése: az utak legyenek körbejárhatók (ne legyen zsákutca), a vonat ne az út mellett menjen, hanem a településeket körbejárva, szebb kidolgozással; a busz is körbe menjen, külön buszsávban, a vonattól eltérő települések között, de legyenek átszálló (multimodális) pontok.

## Döntés
- **Körút:** a sziget peremén (rx = ±2) a déli országút-él mindig megvan (`roadWidth`, `ring`), így a perem körbefut, és minden szigeti csomópontnak ≥ 2 útja van (a korábbi 5 zsákutca-vég megszűnt). A peremi városok ezért kevesebb házat kaphatnak (a gyár-teszt küszöbe: n ≥ 5 → ≥ 1, n ≥ 7 → ≥ 2).
- **Zárt körjáratok (`World.transit()`):** a vonal `loop: true`, ≥ 3 megálló (`stops`, ív szerint rendezve, `hub` jelző), zárt `path`; `fleet` jármű kering (busz 3, vonat 3), a megállóban `dwell` (12 mp) áll. `transitAt(line, k, t)` → `{ x, y, a, at, next, wait, s }` (a `next` a következő megálló), `transitNext(line, idx, t)`. A régi 2 végállomásos modell megszűnt.
- **Busz:** `BUSZ 1` körút (4 sarokváros + 2 átszálló, az út peremén), `BUSZ 2` belső járat (kezdőváros + 2 átszálló). A pálya a szomszédos országút-szakaszok legrövidebb láncából áll, és a **jobb szélső sávra tolt** (`BUS_LANE_W` = 22 px), a `drawBusLanes` piros sávot, fehér szaggatott szegélyt rajzol. A megálló a településkorong szélén (`BUS_STOP_F` 0,55 r; átszállónál `HUB_F` 1,12 r).
- **Vonat:** `VONAT`, saját sín a települések körül (8 település a szigeten, Catmull-Rom görbe), a tavakat, hegyeket és a többi települést kikerüli (`RAIL_AVOID`), az utaktól távol fut (útkeresztezés van, út menti futás nincs). Az állomás a korongon kívül (`TRAIN_PAD`), átszállónál a busz megállójától `HUB_RAIL_OFF` px-re.
- **Átszálló pontok:** ahol busz és vonat is megáll (Napvölgy, Kisdomb, Rétmező, Rétvár), a megálló-tábla „🚌🔁🚆 ÁTSZÁLL” jelzést kap; a busz és a vonat megálló ≤ 250 px-re van egymástól. A buszok csak a körútra eső egyes települések előtt (Napváros, Kisvölgy) mennek el megállás nélkül; ott csak vonat áll meg.
- **Rajz:** új, korszerű motorvonat (fehér kocsik színes sávval, lépcsős orrú mozdony, forgóvázak, áramszedő); a vágány kavicságyas, talpfás; a peron tetős, állomásépülettel.
- Nem mentett, nem hálózati, a forgalom és az útkereső nem veszi észre a buszt és a vonatot.

## Következmények
- (+) Minden út körbejárható; a busz és a vonat követhető menetrend szerint kering.
- (−) A peremi városokban kevesebb ház; a világ-tesztek frissültek (jelek, gyár-küszöb, `t_x_` táblák).
- Új vonalat a `transit()`-ban `busLine`/`trainLine` hívással kell felvenni.
