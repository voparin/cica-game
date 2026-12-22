# Épületek, amelyek a funkciójukat mutatják – terv

## Cél és miért
A speciális épületek (gyár, iskola, iroda, bolt, étterem) ma egyforma, lapos tetős dobozok; a funkciót csak a tábla és az
ikon jelzi. A felhasználó azt kérte, hogy az épület **alakja/teteje és a fala is** tükrözze a funkciót ("mind2"), és ne csak kocka legyen.

## Nem cél
Az alapterület (w×h), az ütközés, az útkereső, az ajtó helye és a belső szoba nem változik. Nincs szerver-/protokollváltozás.

## Megközelítések
- **A (választott):** az alapterület marad; típusonként tető-felépítmények (`houseFeatures`, a world.js-ben egy forrásból) + falrészletek
  (ablakok, kirakat, kapu) a két látható falon. A takarási sziluett (`silhouette`/`coversDoor`) a felépítmények magasságával bővül.
- B (elvetve): típusonként más alapterület (L-alakú gyár, kerek torony) – az ütközést, útkeresőt, takarást és belsőt is újra kellene írni.

## Tervezett megjelenés
- **Gyár:** fűrészfogas tető, két magas kémény füsttel, nagy rolós kapu az ajtó mellett.
- **Iskola:** óratorony zászlóval a tetőn, két sor ablak.
- **Bolt:** nagy kirakat az ajtó két oldalán, csíkos napellenző, tetőperem.
- **Étterem:** tetőterasz napernyőkkel, kémény, ablakok, az ajtó mellett lámpás.
- **Iroda:** üvegtorony-hatás: sűrű ablakrács, tetődoboz + antenna.
- **Lakóház:** a meglévő nyereg/sátor/lapos tető marad, ablakok párkánnyal és spalettával.

## Megkötések
- Egy forrás: a `World.houseFeatures(type)` adja a felépítmények helyét/magasságát; a `game.js` ebből rajzol, a `world.js` sziluettje ebből számol.
- A felépítmények a háztető **hátsó** felén állnak (a tábla és az ajtó eleje szabad marad).
- A ház ajtaját továbbra sem takarhatja másik ház (a meglévő világteszt invariánsa érvényes marad).
- Teljesítmény: a `tests/smoke.test.js` képkocka-határa (≤ 6 ms) marad; házanként korlátos rajzmennyiség (a falrészletek ≤ ~60 rajzművelet/ház).
- Determinisztikus, csak a ház seedjéből; nincs `Math.random`.

## A felépítő döntései
Pontos méretek, színek, ablakosztás: a felépítőé, a fenti arányok és a lakóház/speciális épület magassága (34–58 / 70–102) szerint.
