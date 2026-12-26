# ADR-0060: TÁSKÁM – egy gomb és egy lap mutatja, mi van nálad

- Állapot: Elfogadva
- Dátum: 2026-12-26

## Kontextus
A pénz alatti apró, felirat nélküli ikonsorokból (szatyor, takarmány-zsák, termék-zsák) nem derült ki, melyik sor melyik zsák, és mire jó a tartalma. A felhasználó egyértelmű megoldást kért.

## Döntés
- A képernyőn a pénz és egy sárga TÁSKÁM gomb látszik a darabszámmal. Csak ott marad kint más is, ahol épp kell: a boltban a kosár és a végösszeg, a tanyán a két zsák rekeszei (`packs`).
- A gomb / a `B` billentyű DOM-lapot nyit (`bag.js`, a súgóval közös `panelShell`), a játék közben áll. A tartalmat a `bagSections` adja (tiszta adat), az ikonokat a játék saját rajza kis vásznakra (`withCtx`).
- A korlátos zsákoknál az üres rekeszek is látszanak (8 és 12), így számolás nélkül érthető, mennyi fér még bele.
- A változásokat a `bagWatch` képkockánként, az előző állapothoz mérve veszi észre: „+1 TEJ” repül a táskába, a pénz zöld / piros összeggel jelenik meg. Betöltésnél a `bagReset` elnyeli a különbséget.

## Következmények
- (+) Új étel vagy szerzési mód magától megjelenik a lapon és a repülő jelzésben.
- (−) A szatyor tartalma kint csak a lapon látszik, nem folyamatosan.
