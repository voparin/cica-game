# ADR-0075: Jövő és űr, mesevilág, múzeumok; az első bolt bárhol nyitható

- Állapot: Elfogadva
- Dátum: 2027-01-01

## Kontextus
A felhasználó azt kérte, hogy a boltsorok 156 helyének legalább a fele legyen kitöltve, és minden településen legyen legalább egy bolt, témák szerint. 33 bolt volt; ehhez 45 új kell, kilenc témában. Ez az első kör: három téma, 15 bolt. A régi szabály szerint (ADR-0068) új soron csak a megkezdett sor befejezése után nyílt bolt, így az új témákat sokáig nem lehetett volna látni.

## Döntés
- **Nyitás (módosítja: ADR-0068, 0074):** minden soron az első bolt bármikor megvehető. A másodikhoz a megkezdett sornak teljesnek kell lennie. Megkezdett az a sor, ahol legalább két bolt van; az egyetlen „kóstoló” bolt nem zár le semmit. Ahol már két bolt van, ott mindig folytatható (régi mentés). A témás sorokhoz a régi sorok közül továbbra is elég egy teljes.
- **Sorok:** `BIZ5` (jövő és űr), `BIZ6` (mesevilág), `BIZ7` (múzeumok); a mentett hely mezője `otodik`, `hatodik`, `hetedik`. A `ROW_LATER` és a `rowPins` a `ROW_KINDS`-ból jön.
- **Felirat:** a csarnok közepén a `rowSign` és a `rowNews` 4 másodpercenként váltja egymást; a `rowNews` sorra kiírja, melyik téma hol van, ahol még nincs boltja a játékosnak.
- **Boltok (`temak2.js`):** betöltéskor bővíti a `TEMA`, `TEMA_EMOJI` és `PIAC_THING` táblát, ezért ezek nem befagyasztottak.
- **Tanulás:** parancsok sorrendje (robot), visszaszámlálás (rakéta), összeadás 20-ig (drón), hőmérő, memória (varázsbolt), tükörkép (kastély), számlálás (tündérkert), koordináták (kincskereső), alakzat és hely (képtár), időrend (báb), egész órák (mozi). A számok a „MEDDIG SZÁMOL?” határon belül maradnak.
- **Árak (kitalált, a szülői árlistán átírhatók):** rakéta, kastély 200; robot, játékkészítő, jelmez, varázs, dínó, kincs 150; a többi 100 Ft.

## Elvetett alternatívák
- A szabály teljes eltörlése: a felhasználó azt kérte, hogy a megkezdett sor befejezése maradjon cél.
- Minden új bolt egy közös soron: a témák elvesznének, és a települések üresek maradnának.

## Következmények
- (+) Új témás sor: `BIZ…` lista a `BIZ_ALL` végén, `ROW_KINDS`, `ROW_SAVE`, `ROW_THEME` és a `TEMA` bejegyzések.
- (−) A rendelés objektumán a `tema` mező foglalt (a bolt azonosítója): az `order` nem adhat ilyet vissza.
- (−) Egy régebbi, gyorsítótárból futó kliens az új boltokat nem ismeri, és mentéskor elhagyná.
