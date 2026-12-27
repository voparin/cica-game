# ADR-0062: Ligetek az átfutó állatoknak, a busz bevárja a vonatot

- Állapot: Elfogadva
- Dátum: 2026-12-27

## Kontextus
A felhasználó két észrevétele: az úton átrohanó állatok az út mellett azonnal eltűnnek, pedig tovább kellene futniuk, és csak az erdőben eltűnniük; illetve a buszból látta a szembejövő vonatot, ami aztán nem ért oda a megállóba. Az okok: az állat csak az átkelés 3–9 mp-e alatt létezett, és az egész szigeten egyetlen erdő van; a busz 12 mp-ig állt az átszállónál, a vonat viszont 16–33 mp-cel utána érkezett.

## Döntés
- **Ligetek:** minden országúti átkelő és minden pálya menti hely (`animalSpot`) mellé, amerre állat fut, kis facsoport kerül (19, szűk helyen 7 vagy 3 fa), vagy a valódi erdő széle a cél, ha közel van. `groveLeg(id, x, y, a, m)` keresi meg a legközelebbi helyet, ahová egyenes, szabad futás vezet (út, ház, tó, strand, pálya nélkül). A hely tiszta függvény, igény szerint számolódik, a fák cellánként tárolódnak.
- A ligetek fái rendes fák: a `World.treesIn` adja őket, tehát akadályok is. A szűretlen generátor (`World.gen`) nem változik.
- **A teljes futás:** `World.crossingRun(c, t, boost)` – ligettől az útig (`be`), át (`at`), tovább a túloldali ligetig (`ki`). A `crossingAnimal` marad az úton töltött szakasz: a forgalom és az ütközés ezt nézi. A megijedt állat (`boost`) gyorsabban szalad, nem tűnik el.
- `World.transitAnimals` ugyanígy ligettől ligetig fut; a pálya közelében továbbra is a jármű távolsága vezérli.
- Ha a futás buszsávot vagy sínt keresztez, és épp jármű jönne, az az átkelés elmarad.
- **Átszállás:** a busz menetrendje az átszállónál bevárja a vonatot: legalább `MEET` = 6 mp-ig egyszerre állnak ott. A menetrend többi része (sorompók, egész számú követési idő) változatlan elvű. A 2-es busz köre 120 helyett 180 mp, ezért kettő helyett három busz jár rajta.

## Következmények
- (+) Az állatok nem az út mellett tűnnek el, és a szigeten több a fa.
- (+) Aki busszal érkezik, látja beérni a vonatot, és át tud szállni; fordítva is.
- (−) A 2-es busz a megállókban ~35 mp-ig áll.
- (−) Az első betöltéskor a ligetek keresése asztali gépen kb. 0,3 mp.
- (−) Új út, ház vagy pálya esetén a ligetek helye is változhat (nem mentett).
