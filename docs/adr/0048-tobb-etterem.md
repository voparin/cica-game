# ADR-0048: Sűrűbb éttermek, nagyobb települések (minden városban, a falvak felében)

- Állapot: Elfogadva
- Dátum: 2026-12-25

## Kontextus
A felhasználó szerint kevés az étterem. A szigeten egy sem volt: a seedből adódó éttermet az első szalon-kiosztás „egyedi speciálisként” lecserélte, és a 40%-os gyár-arány miatt nem maradt szabad ház.

## Döntés
- `FACTORY_SHARE` 0,4 → 0,3 (5–7 házas városban 2 gyár; a 7 házasnál eddig 3): 1 szabad ház több a nagyobb városokban.
- A `buildTownHouses1` „extra” ciklusa: `['szalon', 'etterem', 'allatkert']` sorrendben, mind városonként legfeljebb egy; a jelöltek: fölös lakóház, ismétlődő speciális, egyedi iroda, a küszöb fölötti fölös gyár. Az étterem már nem jelölt (nem veszi el a szalon / állatkert), csak a szalon számára végső tartalék.
- **Új ház (`addHouse`):** ahol az átalakítás után sincs étterem, a város kap egy ÚJ házat: a központhoz legközelebbi szabad telek (korongon belül, nem lóg útba, nem fedi a szomszédot és ajtót, az ajtó az út közelében). Így minden szigeti városnak van étterme (a kezdővárosnak is), a településeknek (város + falu) ~60%-ában; a falvak felében (a déli sor egy lakóházából, vagy új házként) szintén.
- Eredmény: az étterem a szigeti városok mindegyikében van (a nagy mintán ~93%), a szalon továbbra is mindegyikben.

## Elvetett alternatívák
- Városok nagyobbítása (több telek): sok világ-invariáns (takarás, ajtó, út) érintett.
- Étterem a faluba: a falu 4 házas (2 tanya, bolt, lakóház).

## Következmények
- (+) Éttermek a városokban; az ipari negyed szabálya (≥ 2 gyár, ipari oldal) marad.
- (−) A 7 házas városokban eggyel kevesebb gyár; a városok eggyel több házzal; a falvakban nincs étterem.

## Kiegészítés (0.45.0): nagyobb települések
- A felhasználó kérése: minden 2. településen legyen étterem, a falun és a városban is lehet több ház, többféle épület.
- `addVillageHouse`: a falu sorain új ház (étterem a falvak felében); a falu sugara 220–300 → 270–350 (`VILLAGE_R_MIN/MAX`; 320–400-nál a forgalmi útkereső-teszt elakadt). Pontosan 2 tanya marad (a fölös tanya lakóház lesz), a tanyák az északi sorban.
- A városok `addHouse`-szal egy új lakóházat és egy hiányzó speciális házat (iskola / iroda / bolt) is kapnak, ahol van hely.
- A falu háztípusai: lakóház, bolt, tanya, étterem.
