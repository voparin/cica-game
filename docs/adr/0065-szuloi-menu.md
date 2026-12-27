# ADR-0065: Rejtett szülői menü

- Állapot: Elfogadva
- Dátum: 2026-12-27

## Kontextus
A felhasználó a pénzt, a boltsort és más állapotokat is át szeretné írni, egy közös, a gyerek elől rejtett menüben, amelyet a térkép hosszú nyomása nyit.

## Döntés
- Új modul: `cheat.js`. A kis térkép (kint) vagy a BOLTSOR felirat 3 másodperces nyomva tartása, illetve a `Shift+P` nyitja. A rövid koppintás a térképen változatlanul a nagy térképet nyitja (400 ms alatt). Se gomb, se súgó nem említi. Nyitott menünél, a pult mögött és a kifutóban nem nyílik. Nyitva a játék áll.
- Lapok: pénz; boltsor (árak az ADR-0064 szerint, szívek, ingyenes nyitás és bezárás); idő (napszak, évszak, megállítás); tanya (növények, állatok, zsákok); iskola (csillagok).
- Az évszak mindig előre lép, az évszak közepére, hogy ne legyen átmenet, és a téli hóember tavaszra rendesen olvadjon.
- A megnyitáskori állást a `cheatSnap()` jegyzi meg, a VISSZAVONÁS (`cheatUndo`) visszaállítja, a hóemberekkel együtt, mert azokat egy évszakváltás eltünteti. Zárás után nincs visszavonás, hogy az azóta játszott idő ne vesszen el.
- Betöltéskor és kijelentkezéskor az `applyEconomy` először bezárja a menüt, hogy a félbehagyott beírás ne a betöltött állásba írjon.
- Nincs új mentett mező: minden a meglévő mentésekbe kerül. Szerverváltozás nincs.

## Elvetett alternatívák
- Ajándék ruha, bútor, jármű: pénz beírásával megoldható.
- Ugrás egy településre: van busz, vonat és autó.
- Kód a megnyitáshoz: minden alkalommal be kellene írni.

## Következmények
- (+) A tanulás későbbi beállításai (meddig számol, mely betűket ismeri) új lapként ide kerülhetnek.
- (−) A rejtés nem védelem: aki látja a mozdulatot, utánozhatja.
- (−) Belépve a pénz, a boltok, a tanya és a csillagok a fiókkal a többi eszközre is átmennek; az idő nem. Az évszakváltás miatt elolvadt hóemberek viszont a fiókból is eltűnnek, és az előreléptetett évben épített hóembert a rendes idejű eszköz nem mutatja.
