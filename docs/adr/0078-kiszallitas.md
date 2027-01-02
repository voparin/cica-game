# ADR-0078: Kiszállítás: pakolás, útvonal, vezetés és időmérős futam

- Állapot: Elfogadva
- Dátum: 2027-01-02

## Kontextus
A Piacnap (ADR-0077) után ez a második egyéni feladat, amelyben a játékos dönt. A fő játékos 7 éves; az időmérős futam az autókat és versenyeket kedvelő 11 évesnek is szól.

## Döntés
- **Menet (`futar.js`):** bepakolás → útvonal a térképen → vezetés → esti számolás. A címek ugyanazon a településen vannak, a csomagok az ottani sor saját boltjaiból jönnek.
- **Bepakolás:** 6 hely, a csomag 1–4 helyet foglal (`FUT_SIZES`). Ami kint marad, azt „a cica viszi ki”: nincs elmaradt feladat.
- **Útvonal:** az út hossza légvonalban számít (🐾 = 100 világ-px), ahogy a térképen látszik. A végén a lap a legrövidebb sorrendet is megmutatja.
- **Jármű:** kölcsön furgon (`ber:furgon`, mozgatott jármű, mint a bérelt ló) vagy saját autó, amely a BOLTSOR elé áll. Átadni járműből (150 px) és gyalog (52 px) is lehet, a tervezett sorrendtől eltérve is.
- **Az `E` az ajtónál előbb átadja a csomagot,** és csak utána lép be a házba vagy száll ki; átadás után 0,8 mp-ig semmi mást nem tesz (dupla nyomás).
- **Fizetség:** csomagonként 40 Ft + helyenként 20 Ft. Nincs késés, nincs büntetés.
- **Futam:** településenként állandó három cím és állandó rajthely (a parkoló saját járművek és a hóemberek nem számítanak, ami ott áll, arrébb kerül), így az idő összemérhető. Az óra az első mozdulattól jár. Címenként 60 Ft-ot fizet (a felhasználó kérése), a rekordtól függetlenül; bolt sem kell hozzá.
- **Mentés:** `cica.szallit` és a fiók `fut` mezője: körszám, rekordok és a félbehagyott kör (`kor`). A futam nem mentődik.
- **Nincs véletlen:** a kör a körszámból, a településből és a sor saját boltjaiból következik.

## Elvetett alternatívák
- Az útvonal hossza az úthálózaton: pontosabb, de a gyerek nem látná a térképen, miért hosszabb.
- A bent nem férő csomag új kört kér: terhet hagyna a játékoson.
- Kötelező sorrend átadáskor: ha másik címhez ér előbb, értetlenül állna az ajtó előtt.

## Következmények
- (+) A szerver nem változik; a furgont a többi játékos autóként látja.
- (−) Újratöltés után a játékos a kezdőpontról indul: a nyíl onnan is a címhez vezet, új furgont a csarnokban kap.
- (−) A légvonal és a valódi út sorrendje ritkán eltérhet.
