# ADR-0077: Piacnap: saját stand egy napra

- Állapot: Elfogadva
- Dátum: 2027-01-02

## Kontextus
A boltokban a játékos eladó: a vevő kér, ő kiszolgálja. A felhasználó olyan egyéni, játékos feladatot kért, amelyik az üzlet irányításához kapcsolódik, vagyis a játékos dönt. A fő játékos 7 éves. A Piacnap az első, a Kiszállítás a második ilyen feladat.

## Döntés
- **Menet (`piacnap.js`):** a nap jóslata → bevásárlás → árak → vevők → esti számolás. Négy napfajta (`NAP_KIND`), hat áru (`NAP_ARU`), három ár (`NAP_AR`: a beszerzési ár + 10 / 20 / 30 Ft). Olcsón kettővel többen, drágán hárommal kevesebben veszik.
- **Nincs véletlen:** a nap sorszámából következik a fajtája (négynaponként mind a négy), a vevők sora (`napQueue`) tiszta függvény. Így a gyerek látja, melyik döntésének mi lett a következménye.
- **Nincs vesztes nap:** minden ár a beszerzési fölött van, a maradék a standon marad. Egy napra legfeljebb 500 Ft költhető, 20 áru fér el, egy fajtából 10.
- **A vevők tanítanak:** aki nem vesz, megmondja, miért (nem volt, elfogyott, drága). Este két-három kérdés és legfeljebb három tanulság jön; a rossz válasz után újra lehet próbálni.
- **Hely:** a BOLTSOR csarnokából nyílik (🎪 gomb, `V`), DOM-lapon, mint a szépítés (ADR-0069).
- **Mentés:** `cica.piacnap` és a fiók `nap` mezője: a nap sorszáma és a készlet. A folyó nap csak a memóriában él; a pénz és a készlet minden vevő után mentődik.

## Elvetett alternatívák
- Stand a település terén: új, szilárd világelem minden településen, ami utat és ajtót takarhat; a csarnok mindenhol megvan.
- Véletlen kereslet: nehezebben látszana az ok és az okozat.
- Romló áru: büntetné a tévedést.

## Következmények
- (+) Saját bolt nélkül is játszható. A szerver nem változik.
- (−) Ha az oldal eladás közben újratöltődik, a nap a maradék készlettel elölről indul.
