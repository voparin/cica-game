# ADR-0048: Sűrűbb éttermek a városokban

- Állapot: Elfogadva
- Dátum: 2026-12-25

## Kontextus
A felhasználó szerint kevés az étterem. A szigeten egy sem volt: a seedből adódó éttermet az első szalon-kiosztás „egyedi speciálisként” lecserélte, és a 40%-os gyár-arány miatt nem maradt szabad ház.

## Döntés
- `FACTORY_SHARE` 0,4 → 0,3 (5–7 házas városban 2 gyár; a 7 házasnál eddig 3): 1 szabad ház több a nagyobb városokban.
- A `buildTownHouses1` „extra” ciklusa: `['szalon', 'etterem', 'allatkert']` sorrendben, mind városonként legfeljebb egy; a jelöltek: fölös lakóház, ismétlődő speciális, egyedi iroda, a küszöb fölötti fölös gyár. Az étterem már nem jelölt (nem veszi el a szalon / állatkert), csak a szalon számára végső tartalék.
- Eredmény: az étterem a szigeti városok ~60%-ában van (korábban sehol), a szalon továbbra is mindegyikben.

## Elvetett alternatívák
- Városok nagyobbítása (több telek): sok világ-invariáns (takarás, ajtó, út) érintett.
- Étterem a faluba: a falu 4 házas (2 tanya, bolt, lakóház).

## Következmények
- (+) Éttermek a városokban; az ipari negyed szabálya (≥ 2 gyár, ipari oldal) marad.
- (−) A 7 házas városokban eggyel kevesebb gyár; a kezdővárosban (Almamajor) még nincs étterem.
