# ADR-0064: ÁRLISTA – a BOLTSOR árai átírhatók

- Állapot: Elfogadva
- Dátum: 2026-12-27
- Kiegészítés: a lap a szülői menü része lett ([ADR-0065](0065-szuloi-menu.md)); a megnyitás és a panel ott van leírva, az árak szabályai itt érvényesek.

## Kontextus
A felhasználó kérése: a kisboltokhoz legyen egy lap, amelyen át lehet állítani a boltok árát és a boltban elkért árakat. Eddig mindkettő állandó volt a kódban (ADR-0061).

## Döntés
- Új lap (`prices.js`), a súgó és a táska közös paneljével. Rejtett beállítás (a felhasználó döntése): a BOLTSOR-ban a felirat 3 másodperces nyomva tartása vagy a `Shift+P` nyitja, gomb nincs, és a súgó sem említi. A pult mögött nem érhető el, így rendelés közben nem változik az ár. Nyitva a játék áll.
- Boltonként két ár: a megnyitásé (0–50 000 Ft) és amit egy vevő fizet (10–5000 Ft; a fagyizóban gombóconként, a játszóházban gyerekenként). 5 Ft-ra kerekítünk.
- `bizSet[id] = { open?, pay? }` csak az átírt árakat tartja; a többi az alapár, a megnyitásé továbbra is sorban egyre drágább. Minden bolti árat a `bizPrice(id)` és a `bizPay(id)` ad.
- A FRISS felár, a kedvenc krém és a szintenkénti 10 Ft az átírt árra is rájön.
- Mentés: a `cica.shops` és a `buildProgress().shops` `arak` mezője, tisztított betöltéssel; szerverváltozás nincs.

## Elvetett alternatívák
- Látható gomb: az első változatban volt, de a gyerek is átírhatta volna az árakat.
- Szülői kérdés vagy kód: minden megnyitáskor be kellene írni.
- Titkos link (`?arak`): telefonon kényelmetlen.
- Az összes tétel (minden feltét, minden virág) külön ára: sok és apró szám lenne, a vevők pedig egy összeget fizetnek.

## Következmények
- (+) A régi mentések változatlanul jók; ahol nincs `arak`, ott az alapár él.
- (−) A rejtés nem védelem: aki látja a mozdulatot, utánozhatja.
- (−) Magas árakkal a pénz gyorsan gyűlik, a játék többi ára ehhez nem igazodik.
