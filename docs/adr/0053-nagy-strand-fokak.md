# ADR-0053: Nagyobb strand és öböl, fókák szigete

- Állapot: Elfogadva
- Dátum: 2026-12-25

## Kontextus
A felhasználó kérése: a strand legyen sokkal nagyobb, a bójákkal kerített rész is, és legyen még egy sziget, amin fókák vannak.

## Döntés
- **Méret (`World.beach()`, `BEACH`)**: homok 708 × 1600 (volt 488 × 900), öböl 1876 × 1560 (volt 976 × 840). 18 napágy, 11 pálma; a kocsi, a bódé, a fülke, a móló és a 4 homokvár-telek maradt (a mentés alakja nem változik).
- **Helykeresés:** a `beachFree` csak a szigeten tényleg meglévő utakat (`isleRoadsNear`) nézi; a szűretlen generátor szigeten kívülre vezető, nem látható útjai miatt a nagy strandnak nem volt hely. A strand emiatt kb. 660 px-szel északabbra került.
- **Két sziget:** `isles = [isle, seal]`; a `player.isle` a sziget sorszáma (0 = nincs, 1 = ugrálóváras, 2 = fókás), a `curIsle()` adja a korongot, amire a `clampToIsland` szűkít. Partraszálláskor a vízibicikli a partig úszik, így a szigetről mindig visszaszállható.
- **Fókák:** 5 szilárd fóka a szigeten (`seals`), `E` → halat dob (`feedSeal`): elkapja, tapsol, szívecske. Ingyen van, csak futásidejű állapot (`sealFed`). 3 fóka a sziget körül úszik (`sealSwim`, tiszta függvény az időből). A rajzuk (`drawSeal`) a belső nézetben is ugyanez.
- **Láthatóság:** a `beachNear` a homok + öböl téglalapjától mér, a rajz sugara a `viewRadius()`, így a bóják a nyílt vízen is látszanak.

## Következmények
- (+) Új sziget: `isles` + `pushIsleItems` + a `beachTarget` szigeti ága.
- (−) A régi strand helyén letett tárgy vagy ott hagyott jármű mostantól a mezőn áll.
