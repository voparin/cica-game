# ADR-0058: Vadak ugranak a vonat és a busz elé

- Állapot: Elfogadva
- Dátum: 2026-12-26

## Kontextus
A felhasználó kérése: vonaton és buszon utazva is ugráljanak elénk állatok: róka, őz, nyúl.

## Döntés
- `World.transitAnimals(t, x, y, r)`: tiszta függvény, a menetrendből számol. Az állat helyét a jármű hátralévő távolsága adja, ezért a jármű sosem érheti el: az állat 0,65 mp-cel az eleje előtt van a pálya közepén, onnan megijedve, gyorsabban szalad el.
- A pálya szakaszokra van osztva (busz 1300, vonat 1600 px), mindegyiken legfeljebb egy hely (`animalSpot`): egyenes szakasz, ahonnan jól látszik, és nincs a közelben út, ház, fa, víz, megálló. A hely akkor számolódik, amikor jármű közelít, így induláskor nem terhel.
- Ha mindkét oldal szabad, az állat átszalad. A buszsáv végig országút mellett fut, ott az állat a rét felől kiugrik a sávra, megfordul, és visszafut.
- Elütés, lassítás, büntetés nincs. Nem hálózati, nem mentett; minden játékos ugyanazt látja.

## Következmények
- (+) A busz és a vonat menetrendje nem változik.
- (−) Ha a menetrend vagy a pálya változik, a helyek is változnak.
