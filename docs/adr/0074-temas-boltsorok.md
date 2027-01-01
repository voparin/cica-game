# ADR-0074: Témás boltsorok és posta

- Állapot: Elfogadva
- Dátum: 2027-01-01

## Kontextus
A 13 település 12 helyes BOLTSOR-jaiból 133 hely üres volt. A felhasználó a 2. sor utolsó helyére postát, és két témás sort kért: „Művészet és divat” (ruhatervező, ékszerész, fotós, hangszerbolt, fazekas), illetve „Kaland és tudomány” (labor, csillagvizsgáló, cirkusz, szabadulószoba). A `rows.js` addig csak két sort ismert.

## Döntés
- **Sorok:** a `ROW_KINDS` sorolja fel a sorfajtákat (`BIZ`, `BIZ2`, `BIZ3`, `BIZ4`). A 2–4. sor helyét a `rowPlaces` adja: az első sorhoz legközelebbi szabad települések, sorban. A hely belépéskor és nyitáskor eldől, és mentődik (`masodik`, `harmadik`, `negyedik` mező), így nem ugrik át máshová.
- **Nyitás:** a szabály nem változott (ADR-0068): új soron akkor nyílik bolt, ha a megkezdett sor teljes; a régi sorok közül egy teljes elég. Hogy a témás sorok közül melyikkel kezdi, azt a játékos választja.
- **Boltok (`temak.js`):** a `piacStage` lépéstáblájából mennek; egy bolt egy `TEMA` bejegyzés (`order`, `product`, `wish`).
- **Tanulás:** súlyok számolása (posta), mintasor (ékszerész), dallam visszajátszása (hangszerbolt), színkeverés (labor), növekvő számsor egyesével, kettesével, ötösével vagy tízesével (csillagvizsgáló), jegyek számolása és sorrend (cirkusz), rejtvények (szabadulószoba). A számok a szülői „MEDDIG SZÁMOL?” határon belül maradnak; a gondolkodós lépésnél a jó gomb csak a második hiba után villog.
- **Árak (kitalált, a szülői árlistán átírhatók):** posta, fotós, fazekas, labor, csillagvizsgáló 100; ékszerész, hangszerbolt, szabadulószoba 150; ruhatervező 200 Ft; cirkusz 50 Ft jegyenként.

## Elvetett alternatívák
- A „teljes sor kell” szabály lazítása: a felhasználó még nem döntött róla.
- Állatok a cirkuszban: helyettük bohóc, zsonglőr, akrobata, bűvész.

## Következmények
- (+) Új témás sor: egy `BIZ…` lista, egy sor a `ROW_KINDS`, `ROW_SAVE`, `ROW_LATER`, `ROW_THEME` táblában és a `TEMA` bejegyzések.
- (−) A `BIZ3` későbbi bővítésekor az új boltnak a `BIZ_ALL` végére kell kerülnie, mert a rendelés és a díszek mentése a sorszámból jön.
- (−) Aki a második sort már teljesen megvette, annál az a posta megnyitásáig újra hiányos.
- (−) Egy régebbi, gyorsítótárból futó kliens az új boltokat nem ismeri, és mentéskor elhagyná.
