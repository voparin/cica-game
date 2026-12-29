# ADR-0068: BOLTSOR minden településen, hangok, képes fizetés

- Állapot: Elfogadva
- Dátum: 2026-12-29

## Kontextus
A felhasználó kérése: a BOLTSOR-on minden fázisnak legyen hangja; a fizetésnél szöveg helyett kép mutassa, mennyi az ára és mennyit adott a vevő, és lehessen visszaadni; minden településen legyen BOLTSOR, és ha az egyiken már minden megvan, lehessen a másikra menni. Eddig csak a városokban volt BOLTSOR, a megnyitott boltok mindenhol közösek voltak, és a játékban nem volt semmilyen hang.

## Döntés
- **Települések:** a falvak is kapnak BOLTSOR-t, a legutolsó új házként, így a meglévő házak (és a seedjükhöz kötött mentések) nem változnak; az új ház körül Rétmezőn és Almaparton néhány fa máshol áll. Ahol az út mellett nincs hely, az ajtó legfeljebb 170 px-re lehet az úttól (Napvölgy).
- **Külön sorok (`rows.js`):** minden településnek saját boltjai, szívei és polcai vannak, a kulcs a régió (`rx,ry`), nem a ház seedje. A megszokott `bizOwn` / `fab` / `konyv` mindig annak a sornak az állapota, ahová a játékos utoljára bement, ezért a boltok kódja nem változott. Az árak minden soron 200 Ft-tól indulnak; a szülői menüben átírt árak mindenhol érvényesek.
- **Sorrend:** új soron csak akkor nyitható bolt, ha a megkezdett soron mind a 12 megvan. A zárt soron lakat és felirat mondja meg, hol kell folytatni. A sorrend szabad: az első bolt bárhol nyitható. A szülői menü ingyen nyithat zárt soron is.
- **Régi mentés:** a közös boltoknak nem volt helyük; az a BOLTSOR kapja meg őket, ahová a játékos a frissítés után először bemegy, és ez rögtön mentődik.
- **Mentés:** `packBiz` = a legutóbbi sor a régi, lapos alakban + `hely` + `sorok`. Tisztított betöltés, legfeljebb 25 kulcs (a sziget régiói). Szerverváltozás nincs.
- **Hang (`sound.js`):** hangfájl nélkül, a böngésző hangkeltőjével (Web Audio), táblából (`SOUND`, `SOUND_KEY`). A hibás válasz hangja két halk, lefelé lépő hang. Csak a BOLTSOR-on szól; az első érintés ébreszti. A 🔊 gomb és az `N` kapcsolja, az eszközön mentve (`cica.hang`).
- **Fizetés (`drawCash`):** egy tábla, balról jobbra egy képes egyenlet: adott pénz − ár = visszajáró; elkérésnél ár = elvett pénz. A feladatok, a számkör és a nehézség nem változott. A megszámolós feladatnál az ár `?`, mert épp az a kérdés. A második hiba után halványan látszanak a még járó érmék.

## Elvetett alternatívák
- Minden sor egyszerre nyitható: minden településen meg lehetne venni az olcsó első boltokat, és a drágák sosem kerülnének sorra.
- A régi boltok a kezdő városhoz: aki máshol játszott, nem találná őket.
- Hangfájlok: letöltés és jogtiszta forrás kellene.

## Következmények
- (+) 13 sor, összesen 156 bolt: hosszú távú cél.
- (−) Egy régebbi, gyorsítótárból futó kliens a többi sort nem ismeri, és mentéskor elhagyná.
- (−) Néma módba kapcsolt iPhone-on a hang elmaradhat: a böngésző a rendszer kapcsolóját követi.
