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
  táblája adja típusonként a felépítményeket: `{ kind, fx, fy, top, r, up, rw[, foot] }`. Az
  `fx,fy ∈ [−1,1]` a hely az alapterületen belül (`x = h.x + fx·w/2`, `y = h.y + fy·h/2`; `fy ≤ 0`:
  a hátsó fél, az ajtó és a tábla eleje szabad marad), a `top` a felépítmény teste a lapos tető
  fölött (z), az `r` a test képernyőn vett fél-szélessége (px). A rajz kiterjedését az `up` (ennyi
  px-szel nyúlik a rajz a `z + top` fölé: füstpöfök, hátsó sarkok) és az `rw` (a teljes rajz
  fél-szélessége, `rw ≥ r`) adja; a `foot: true` az egész alapterületen futó felépítményt (tetőperem)
  jelöli. Az `up`/`rw` a rajzoló kódból mért, felfelé kerekített érték (pl. gyári kémény: 3 füstpöf,
  7 + 18 + 7,2 ≈ 33 px). Fajták: `kemeny`, `fureszfog` (gyár), `torony`
  (iskola), `antenna`, `tetodoboz` (iroda), `tetoperem` (bolt), `terasz` (étterem). A tábla
  sosem módosul (`Object.freeze`), a lekérdezés megosztott objektumot ad.
- **Takarás:** a `silhouette(o)` ugyanebből a táblából bővíti a ház vetített konvex burkát:
  minden felépítményhez a `z + top + up` magasságú csúcspontot és a `±rw` oldalpontokat (a
  `z + top` szinten is), a `foot` felépítményhez a 4 alapterület-sarkot `z + top`-on. Így a
  `coversDoor` (és a világ-generálás szabálya, hogy egy ház sem takarhatja másik ajtaját) a
  kirajzolt pontokat is figyelembe veszi, nem csak a test tetejét. Ez a világgenerálást kissé
  változtatja (a nagyobb burok miatt a házak ~2,2%-a alacsonyabb lett vagy kimaradt a 0.17.0-hoz
  képest, ±40 000 px-en mérve); mentett adatot és szervert nem érint.
- **Teszt:** a smoke teszt kamu ctx-szel összegyűjti a `drawRoofFeatures` minden kirajzolt pontját
  (útvonal-, kör-, görbe- és téglalap-hívások) típus × tetőtípus × méret × seed rácson, és
  ellenőrzi, hogy a `World.silhouette` burkán belül (≤ 1 px) vannak. Ez fogta meg a kezdeti
  hibát (a gyári füstpöfök akár 32 px-szel kilógtak, a szomszéd ajtajára is ráfestett volna).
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
- (−) Az `up`/`rw` kézzel megadott, a rajzoló kódból mért érték: ha valaki a rajzot nagyobbra
  változtatja, a táblát is frissíteni kell – a smoke teszt ezt kikényszeríti (elbukik, ha a rajz
  több mint 1 px-szel kilóg a sziluettből). A konzervatív burok (a `±rw` a `z + top + up`
  szinten) kissé nagyobb, mint a tényleges rajz, ezért néhány ház alacsonyabb lesz.
- (−) A rajzmennyiség házanként nő (a falrészletek ≤ ~60 rajzművelet/ház). Ezt a smoke teszt
  `drawCity` időmérése őrzi: 3840×2160-ban, a legtöbb házat mutató városközpontban a teljes
  `drawCity` (házak + felépítmények + falrészletek, kamu ctx-szel) átlag ≤ 30 ms/képkocka (helyben ~6 ms, a CI-gépen ~14 ms, ezért a határ a durva visszaesést fogja);
  a korábbi 6 ms-os határ csak a talajt és az utakat mérte.
- (−) A `houseFeatures` megosztott, befagyasztott tábla: nem módosítható.
