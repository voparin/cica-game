# ADR-0016: Érintős bemenet és útkeresés (telefonon játszható)

- **Státusz:** Elfogadva
- **Dátum:** 2026-12-18

## Kontextus
A játék csak billentyűzettel ment (nyilak + `E`). Azt kérték, hogy fekvő telefonon,
csak a képernyővel is játszható legyen. A felhasználó a koppintásos mozgást
választotta (joystick/D-pad helyett), útkereséssel; a böngésző saját nagyítása és
mozgatása maradjon engedélyezett.

## Döntés
- **Koppintás = cél** (`handleTap`, `nav`): a játékos/jármű a koppintott pontig megy;
  az `E`-gomb (DOM) az `onUse()`-t hívja, így minden művelet elérhető. Mozgás:
  `navStepFoot` (gyalog), `navVehicleInput` (jármű, a meglévő fizikán), a szobában egyenes.
- **Útkeresés** (`findPath`): A* egy 20 px-es rácson a kiindulás és a cél köré vett
  ablakban; az akadályok (házak, fák) egyszer gyűlnek ki; sztringhúzással egyenesített
  útpontok. Korlátos (3000 px, 12000 csomópont): nincs út / túl messze → a régi egyenes mozgás.
- **Biztonsági háló:** a nyíl mindig felülírja a célt; elakadás (1,5 mp alatt < 20 px),
  házba lépés, jármű be-/kiszállás és alvás/ülés törli. Az asztali (egér) viselkedés
  változatlan: az egér-pointer eseményeket figyelmen kívül hagyjuk.
- **Érintés-felismerés:** koppintás = rövid (<400 ms), kis mozgású (<10 px), egyujjas
  érintés; így a csippentéses nagyítás/mozgatás nem indít útra (`touch-action: manipulation`).
- **Vászon:** belső felbontás `devicePixelRatio` szerint (max. 2×), a logikai `W/H`
  a layout-viewport (a nagyítás nem állítja át); minden képkockán `setTransform`.
- **Oldal:** fekvő tájolás (álló: takaró felirat), teljes képernyő az első érintésre,
  ahol a böngésző engedi; a HUD érintős súgót mutat.

## Elvetett alternatívák
- Joystick / D-pad: a koppintás kevesebb képernyőelemet kér, a felhasználó ezt kérte.
- Útkeresés nélküli egyenes mozgás: a házak mögötti pontnál beleragadna.
- Auto-használat koppintásra (ajtó, jármű): véletlen belépések; később ráépíthető.
- Játékon belüli kameranagyítás: külön, következő fázis.

## Következmények
- (+) Telefonon játszható; az asztali játék és a szerver változatlan.
- (−) Valódi telefonon nem tesztelt (a smoke-teszt kamu böngészőben fut); az útkeresés
  koppintáskor számol (kb. ≤ 20 ms), nem követi a közben megjelenő mozgó akadályokat.

## Kiegészítés (2026-12-29, 0.68.1)
A saját boltban a gombok ujjanként működnek (`makeShopTaps`): az számít, hogy a lenyomás és a felengedés ugyanazon a gombon legyen, az idő és a másik ujj nem. Máshol a 0,6 mp-nél régebben lent lévő ujj pihenőnek számít. A vászon `touch-action: none`, hogy a böngésző ne vegye görgetésnek a csúszó ujjat.
