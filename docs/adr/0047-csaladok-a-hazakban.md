# ADR-0047: Családok a lakóházakban – díszítés, társasjáték, étkezés, alvás; a játékos csatlakozhat

- Állapot: Elfogadva
- Dátum: 2026-12-25

## Kontextus
A felhasználó családokat kért a házakba, akik díszítik a fát, társasoznak, esznek az asztalnál vagy alszanak, és a játékos be tud csatlakozni a tevékenységeikhez.

## Döntés
- `familyNpcs` (a `roomNpcs` lakóház-ága; tiszta függvény: ház seedje + idő, nincs `Math.random`): 2–4 családtag (`fam: true`) minden lakóházban, a játékos saját otthonát (`isHome`) kivéve. A tevékenységet a `familyAct(seed, t, cyc)` adja: éjjel (21–6 óra) `alszik`, nappal 50 mp-enként váltva `disz` → `tarsas` → `eszik` (`FAMILY_ACTS`, `FAMILY_SLOT`).
- Egy elrendezés-forrás (`homeLayout`): díszítők a fa körül (a most feltett dísz villog), társasozók a szőnyeg körül (a szőnyegen kör alakú játéktábla, `drawBoardGame`), evők a konyhaasztalnál (legfeljebb 3 ülő, a negyedik hely szabad; az `occupiedSeats` már az időt is használja), alvók hálózsákban a szőnyegen (`drawSleeper`; az ágy szabad).
- **Csatlakozás** (`onUse`, lakóház-ág): szőnyegnél `E` = `playBoard` (kocka 1–6, a báb a `BOARD_N` = 10 mezős körön lép, a cél után győzelem, a család 👏); a fánál üres kézzel `E` = `joinDecorate` (a következő dísz a fára kerül, `xmas`, mentve, 3-ig); az asztalnál üres kézzel `E` = leülsz a szabad helyre és kapsz egy kiflit a család közös ételéből; az ágynál éjjel „ALSZOL A CSALÁDDAL”.
- Futásidejű, nem hálózati; a dísz-felakasztás a már meglévő `xmas` mentést használja. Nincs büntetés, nincs pénz.

## Elvetett alternatívák
- Állandó, mentett családi állapot: nincs rá szükség, az idő tiszta függvénye.
- Családtagok a tanyában / más háztípusban: a tanya gazdaság-szoba, az üzletekben már van NPC.

## Következmények
- (+) Élő házak; minden lakóház más pillanatot mutat; kicsi, determinisztikus kód.
- (−) A társasjáték egyszerű (nincs ellenfél-állás); az `occupiedSeats` hívása drágább (egy `roomNpcs`), ezért csak ülésnél fut.
