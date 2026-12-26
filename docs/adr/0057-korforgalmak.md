# ADR-0057: Körforgalmak működő szökőkúttal

- Állapot: Elfogadva
- Dátum: 2026-12-26

## Kontextus
A felhasználó kérése: körforgalmak az országutak és a városok kereszteződéseiben is, középen működő szökőkúttal, virágágyással, szobrokkal.

## Döntés
- **Hely:** `World.roundsIn(x, y, r)`; a kereszteződésekből csak azok lesznek körforgalmak, ahol a kör elfér. Ház, sín, tó, bolti hely nem mozdul, így a régi mentések (otthon, hűtő) érvényesek. Városonként legfeljebb egy, falvakban nincs. Jelenleg 3 országúti és 4 városi (Kisvölgy, Tölgyhely, Kisdomb, Mezőtelek).
- A kezdő város közepén nincs: a játék kezdőpontja a kereszteződés mellett van, és az a körbe esne.
- A körben nincs lámpa, STOP / főút tábla, fa, parkoló jármű. Minden karnál `kor` tábla áll, ha van neki szabad hely.
- **Forgalom:** minden be- és kihajtás között egy előre számolt ív van (`World.roundPath`), az autó ezen megy végig (a fordulókhoz hasonlóan saját pálya). A körben haladónak elsőbbsége van (`roundBusy`), a kijárat véletlen, de determinista. Ha álló jármű van a körben, az autók kint várnak, majd visszafordulnak.
- **Látvány:** `rounds.js` – a szökőkút vízcseppjei az idő tiszta függvényei; a virágok színe évszakonként más; négy állatszobor. Éjjel a kút világít.
- **Ütközés:** járműnek az egész sziget szilárd, gyalogosnak csak a medence és a szobrok.
- **Koppintásos út:** a hosszú út a kör ívén vezet (`roundDetour`); ha a település közepe körforgalom, a cél a kör melletti szabad hely (`roundGoal`).

## Következmények
- (+) Új kereszteződés magától kaphat körforgalmat, ha elfér.
- (−) A világ kiszámítása induláskor kb. 40 ms-mal hosszabb (asztali gépen).
- (−) Falvakban nincs elég hely a házak között.
