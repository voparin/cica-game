# ADR-0019: Funkciót mutató épületek (tető-felépítmények és falrészletek)

- **Státusz:** Elfogadva
- **Dátum:** 2026-12-22

## Kontextus
A speciális épületek (gyár, iskola, iroda, bolt, étterem) egyforma, lapos tetős dobozok
voltak; a funkciójukat csak az ajtó fölötti tábla és az ikon jelezte (ADR-0010). Azt
akartuk, hogy az épület teteje és fala is mutassa, mi van benne. Korlát: az ütközés, az
útkereső, a ház ajtaja és a belső szoba (ADR-0011, 0013, 0017) ne változzon, és a világ
továbbra is csak a seedből számolódjon. A tervet lásd:
`docs/superpowers/specs/2026-12-22-epulet-funkcio-design.md`.

## Döntés
Az **alapterület (w×h) marad**; a funkciót tető-felépítmények és falrészletek adják.
- **Egy forrás – `World.houseFeatures(type)`:** a `world.js` konstans `HOUSE_FEATURES`
  táblája adja típusonként a felépítményeket: `{ kind, fx, fy, top, r }`. Az `fx,fy ∈ [−1,1]`
  a hely az alapterületen belül (`x = h.x + fx·w/2`, `y = h.y + fy·h/2`; `fy ≤ 0`: a hátsó fél,
  az ajtó és a tábla eleje szabad marad), a `top` a felépítmény teteje a lapos tető fölött (z),
  az `r` a képernyőn vett fél-szélesség (px). Fajták: `kemeny`, `fureszfog` (gyár), `torony`
  (iskola), `antenna`, `tetodoboz` (iroda), `tetoperem` (bolt), `terasz` (étterem). A tábla
  sosem módosul, a lekérdezés megosztott objektumot ad.
- **Takarás:** a `silhouette(o)` ugyanebből a táblából bővíti a ház vetített konvex burkát
  (csúcspont + két oldalpont, ±`r` px), így a `coversDoor` (és a világ-generálás szabálya, hogy
  egy ház sem takarhatja másik ajtaját) a felépítményeket is figyelembe veszi.
- **Tetők rajza:** `drawRoofFeatures(h)` a `drawHouse`-ból, a tető után; hátulról előre
  (`fx+fy` szerint, típusonként egyszer rendezve) rajzol, a `draw*` segédfüggvényekkel.
- **Falrészletek:** `drawWallDetails(h)` a két látható falon (`visibleWalls`): ablakok
  (`windowSlots(h, side)`, tiszta, házanként cache-elt; típusonkénti `WALL_STYLE`: a hely a
  falon belül van, az ajtó körüli rés és a fal széle kimarad, a sorok száma a magasságból
  jön), a gyár rolós kapuja (`gateSlot`), a bolt napellenzője, az étterem lámpása. A
  `drawHouse` az ajtó előtt hívja, hogy az ajtó felül maradjon.
- Determinisztikus, csak a seedből (nincs `Math.random`); nincs hálózati, szerver- vagy
  mentési változás, a `WORLD_VERSION` marad 2.
- **Szabály új felépítményhez:** a `HOUSE_FEATURES`-be vedd fel (helyzet, `top`, `r`), és a
  `game.js` `drawRoofFeatures`-ébe a rajzát; a sziluett a táblából automatikusan követi.

## Elvetett alternatívák
- Típusonként eltérő alapterület (L-alakú gyár, kerek torony): jobban néz ki, de az
  ütközést, az útkeresőt, a takarást és a belső szobát is újra kellene írni.
- A felépítmények helyét/magasságát a `game.js`-ben tartani: a rajz és a takarási
  szabály kettéválna, és előbb-utóbb szétcsúszna.

## Következmények
- (+) A funkció messziről felismerhető, az épületek nem egyformák; az ütközés, útkereső,
  ajtó és belső változatlan, nincs mentési/szerver hatás.
- (+) A rajz és a takarás egy forrásból (`HOUSE_FEATURES`) dolgozik; a `windowSlots` tiszta,
  Node-ban tesztelhető.
- (−) Ismert korlát: a doboz alakú felépítmények (pl. `tetodoboz`, `terasz`, `fureszfog`)
  hátsó felső sarka a táblázat `top` értékénél 5–15 px-szel magasabban van a képernyőn, a
  sziluett viszont a felépítmény középpontjára számol – a takarás emiatt kissé alulbecsül.
  A gyakorlatban az ajtó-takarási invariáns így is teljesül, de új, nagy felépítménynél a
  `top`-ot ehhez mérten kell megadni.
- (−) A rajzmennyiség házanként nő (a falrészletek ≤ ~60 rajzművelet/ház); a smoke teszt
  képkocka-határa (≤ 6 ms) őrzi.
- (−) A `houseFeatures` megosztott, konstans tábla: nem módosítható.
