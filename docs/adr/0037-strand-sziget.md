# ADR-0037: Nagyobb strand és öböl, sziget ugrálóvárral, homokvár-építés

- Állapot: Elfogadva
- Dátum: 2026-12-25

## Döntés

- A strand nagyobb: a homok 488 × 900 px (`SAND_IN` 480, `HALF` 450), 9 napágy, hosszabb móló; az öböl 976 × 840 px (`BAY_OUT` 1000, `BAY_S0/S1` ±420), több bója.
- Sziget az öbölben (`beach().isle` = `{x, y, r: 170}`, a parttól 700 px-re): homokkorong, pálmák, az `isle`-en az ugrálóvár (`bounce`). Az `inBay` a szigeten hamis, így a vízibicikli megkerüli.
- A bérlés 5 perc (100 Ft). A szigethez ≤ `isle.r + 130` px-re az `E` partra tesz (`landOnIsle`): a bicikli a vízben kikötve áll (`rental.parked`), a játékos a szigeten sétál (`player.isle`; a `clampToIsland`/`pastCoast` ilyenkor a sziget korongja). Az `E` a kikötött biciklinél visszaül (`boardParked`). Lejáratkor a játékos a partra kerül (`endRental`), büntetés nincs.
- Ugrálóvár: `E` → `player.bounce`, a játékos ugrál (`bounceLift`); mozdulat vagy `E` leszáll.
- Homokvár: 4 telek a parton (`beach().castles`), mindegyik 8 lépésben épül (domb, fal, tornyok, magas tornyok, vártorony, kapu, zászlók, árok); kész várnál az újrakezdéshez 4 mp-en belül még egy `E` kell (nincs véletlen rombolás). Mentés: `cica.castle` (4 szám 0–8, tisztítva), helyi, a fiók nem viszi.
- Szerverváltozás nincs.

## Következmények

Új szigeti elem a `pushIsleItems`-be és a `beachTarget` szigeti ágába kerül. A kikötött bicikli nem mentett (a bérlés sem).
