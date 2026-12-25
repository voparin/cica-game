# ADR-0050: Vasúti átkelők sorompóval és lámpával, különálló buszsáv, ízelt szerelvény

- Állapot: Elfogadva
- Dátum: 2026-12-25

## Kontextus
A felhasználó kérése: a busz és a vonat legyen „rendesen” megcsinálva, és legyen vasúti átkelő, rendesen működő sorompókkal és lámpákkal. Az ADR-0049 változatában a sínen 13 hajtűkanyar volt, a vonat egyetlen merev testként fordult, a buszsáv csak festés volt az úttesten (az autók ráhajtottak), a busz és a vonat pedig átment az autókon.

## Döntés
- **Nyomvonal:** a sínt útkereső (Dijkstra, 60 px-es rács, 16 irány) tervezi az állomások között: tó, hegy, település, strand tiltott; az út, a buszsáv és az elágazások környéke drága, ezért a keresztezés rövid és közel merőleges. Utána zárt simítás és a szűk kanyarok tágítása (`smoothLoop`, `relaxLoop`). Az állomás a település mellett, egyenes szakaszon.
- **Buszsáv:** külön, 52 px széles út az országút jobb széle MELLETT (`LANE_OFF`, `LANE_HW`); a településeket a korongon kívül kerüli (`BYPASS`), így házat nem ér. A pályákra eső fa, parkoló jármű elmarad, a tábla a sáv mögé kerül (`onTracks`, `signOffTracks`).
- **Menetrend:** a vonal `segs` szakaszokból áll (gyorsítás – haladás – fékezés, állás); a hely továbbra is az idő tiszta függvénye (`transitAt`). A busz köridejének alapja a vonatok követési ideje, és a tervező úgy választ indulási fázist, hogy a busz a zárt sorompónál álljon meg, ha oda érne (jelenleg egyszer sem kell várnia).
- **Átkelők (`World.gatesIn`, `gateState(g, t)`):** `kind 'vonat'` (sín × út vagy buszsáv: félsorompó, két felváltva villogó piros lámpa, András-kereszt) és `kind 'busz'` (buszsáv × út: csak lámpa, a busznak elsőbbsége van). A zárási ablakok a menetrendből számolódnak: a lámpa 8 mp-cel a vonat előtt jelez, 2 mp múlva indul a kar, 2,5 mp alatt zár, a szerelvény vége után nyílik. Szerver és állapot nincs, mindenkinél ugyanaz.
- **Forgalom (`traffic.js`):** az autó pirosnál a vonalnál megáll (ha már nem tudna, áthalad), csak akkor hajt rá, ha a túloldalon elfér (`exitClear`; ha álló jármű zárja el, 6 mp után megfordul, a sínen rekedt autó 1,5 mp után visszafordul), és nem fordul rá olyan útra, amelynek az elején zárt átkelő van.
- **Játékos:** a zárt kar megállítja a járművét („PIROS – JÖN A VONAT!”), a sínről viszont mindig ki lehet hajtani; a koppintásos vezetés a pirosnál vár. A busz és a vonat az útjába kerülőt oldalra tolja, sebzés nincs; az ott hagyott jármű a legközelebbi szabad helyre kerül (`asideSpot`), sosem vízbe vagy útra. Az átkelők közelében nincs parkoló jármű.
- **Rajz:** a vonat kocsinként külön rajzelem (`transitCars`), a kanyarban a sínt követi. A busz és a vonat vonala a térképen is látszik.
- Az átkelő állat nem indul el, ha közben busz menne át (`crossingAnimal` szigeti változata; a szűretlen: `World.gen`).

## Következmények
- (+) A tesztek ellenőrzik, hogy vonat, busz és autó sehol nem ér egymáshoz (`tests/transit.test.js`).
- (−) A `transit()` első hívása ~0,1–0,2 mp. A pálya a világ alakjából számolódik: az utak vagy települések változásakor a nyomvonal és az átkelők is változnak.
- Új vonal: a `transit()` `plans` (busz) vagy `trainRegs` (vonat) listája; az átkelők maguktól létrejönnek.
