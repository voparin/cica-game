# ADR-0054: Fordulók a zsákutcák végén

- Állapot: Elfogadva
- Dátum: 2026-12-26

## Kontextus
Az autók a térkép szélén, az utak végén eltűntek vagy helyben átfordultak. A felhasználó kérése: legyen ott forduló, és menjenek vissza a forgalomba.

## Döntés
- **Világ:** `World.roadEnd(road, end)` minden útvégre: `null` (csatlakozik), forduló, vagy `'zsak'` (nincs hely). `World.turnsIn(x, y, r)`. Az építés lusta (`buildTurns`), több sugárral és eltolással próbálkozik; háztól, úttól, pályától, tótól, táblától, strandtól és tengertől távol. A fák és a parkoló járművek kimaradnak belőle.
- **Forgalom:** az autó a fordulót külön útként járja végig (`turnGeom`, `C.TURN_SPEED`), és a saját útja szemközti sávjába tér vissza. Kis fordulóban egyszerre egy autó van; a többi egy autónyival a kanyarodási pont előtt vár. Ha álló jármű van a fordulóban, az autó nem hajt be, hanem visszafordul; aki már bent van, megvárja, amíg szabad lesz (kikerülni nincs hely). `'zsak'` végű utcán az autó az utolsó kereszteződésnél elkanyarodik.
- **Belső nézet:** buszról / vonatról nézve a szimuláció köre nagyobb (`RIDE_CAR_R`, `RIDE_CARS`), mert onnan messzebb látni.

## Következmények
- (+) Nincs eltűnő autó a látótérben; a hurokban haladás a körforgalom alapja lehet.
- (−) Az első lekérdezés néhány tized másodperc.
- (−) 18 utcavégen nem fér el forduló; oda az autók nem mennek be.
