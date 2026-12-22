# Épületek funkció szerinti kinézete – megvalósítási terv

> **Ügynököknek:** superpowers:subagent-driven-development, feladatonként. Lépések: `- [ ]`.

**Cél:** a speciális épületek tetején felépítmények, a falon részletek tükrözzék a funkciót.
**Felépítés:** `world.js` egy `HOUSE_FEATURES` táblát és `houseFeatures(type)`-ot ad; a sziluett ebből bővül; a `game.js` `drawHouse` a táblából rajzolja a felépítményeket és a falrészleteket.
**Technológia:** vanília JS, Canvas 2D, Node-os tesztek (függőség nélkül).
**Spec:** docs/superpowers/specs/2026-12-22-epulet-funkcio-design.md

## Global Constraints
- Az alapterület, az ajtó (`h.door`), az ütközés, útkereső, belső szoba változatlan.
- Magyar kommentek/commit-üzenetek; commit: `git -c user.name='szofi' -c user.email='szofi@localhost' commit`.
- Nincs `Math.random`/`Date` a házrajzban; csak a ház seedje (`h.seed`) és a típus.
- A `World` lekérdezései megosztott objektumokat adnak: ne módosítsd őket (a `houseFeatures` fagyasztott/állandó táblát ad).
- Tesztek: `node --check game.js && node --check world.js && node --check server.js && node tests/world.test.js && node tests/smoke.test.js && node tests/server.test.js` mind zöld.
- Teljesítmény: smoke perf-határok (≤ 6 ms/kocka; 4K ≤ 10 ms) érvényesek maradnak.
- macOS: ne használj sima `sed -i`-t.

## Review Focus
- Magas felépítmény (kémény/torony) mögötti ház ajtaját nem takarhatja el: a `coversDoor` sziluettje a felépítményeket is tartalmazza; a világteszt (nincs ajtótakarás) zöld.
- A tábla (ajtó fölött) és a felépítmények nem rajzolódnak egymásra csúnyán (a felépítmények hátul vannak).
- Az ablakok/kirakat/kapu nem lógnak rá az ajtóra és nem lógnak ki a falból; mindkét látható falon (px, py) jók.
- Minden háztípus és tetőtípus (lapos/nyereg/sátor lakóházra) hibátlanul kirajzolódik (nincs kivétel, NaN).
- Teljesítmény sűrű városban 4K-n.

---

### Task 1: A felépítmény-tábla és a takarási sziluett (world.js)

**Files:** Modify `world.js`; Test `tests/world.test.js`.

**Interfaces:**
- Produces: `World.houseFeatures(type) -> Array<{kind:string, fx:number, fy:number, top:number, r:number}>` — felépítmények a típushoz; `fx`,`fy` ∈ [−1,1] a ház alapterületén belül (`x = h.x + fx*w/2`, `y = h.y + fy*h/2`), `fy ≤ 0` (hátsó fél: a tábla/ajtó elöl szabad), `top` = a felépítmény teteje a **lapos tető fölött** (z-ben), `r` = képernyőn vett fél-szélesség (px). Lakóháznak `[]`. Export a `World`-ben.
- Table (mind: gyar: két kémény `kind:'kemeny'` (fx 0.55/0.15, fy −0.55, top 56 / 46, r 7) + fűrészfogak `kind:'fureszfog'` (fx 0, fy −0.1, top 14, r…); iskola: `kind:'torony'` (fx 0, fy −0.5, top 52, r 12); iroda: `kind:'antenna'` (fx −0.3, fy −0.4, top 34, r 3) + `kind:'tetodoboz'` (fx 0.3, fy −0.3, top 12, r 12); bolt: `kind:'tetoperem'` (fx 0, fy −0.9, top 6, r 22); etterem: `kind:'terasz'` (fx 0, fy −0.4, top 22 (napernyők), r 24) + `kind:'kemeny'` (fx 0.6, fy −0.6, top 30, r 6). Az értékek a példa; a lényeg: típusonként ≥1 felépítmény, fy ≤ 0, top ≥ 6.
- `silhouette(o)` a `houseFeatures(o.type)` minden felépítményére felvesz egy pontot: `proj(o.x + fx*hw, o.y + fy*hh, o.height + top)` és két oldalpontot `±r` px-szel képernyő-x irányban.

- [ ] **Step 1: Failing tests** (`tests/world.test.js`):
  - "minden speciális háztípusnak van felépítménye, a lakóháznak nincs": `houseFeatures(t).length>0` t∈{gyar,iskola,iroda,bolt,etterem}; `houseFeatures('lakohaz').length===0`.
  - "a felépítmények az alapterületen belül vannak, hátul": minden `|fx|≤1`, `-1≤fy≤0`, `top≥6`, `r>0`.
  - "a magas felépítmény a sziluettben benne van": egy gyár-házra (kézzel épített objektum `{x:0,y:0,w:100,h:80,height:70,roofType:'lapos',type:'gyar'}`) egy olyan másik ház ajtaja, amit a felépítmény csúcsa takar, de a felépítmény nélküli sziluett nem takarna, `coversDoor === true` (számold ki a koordinátákat a `proj`-szal: ajtó éppen a kémény csúcsa alá).
  - a meglévő "nincs ház, ami másik ajtaját takarja" világteszt marad (ellenőrizd, hogy zöld).
- [ ] **Step 2:** futtasd: `node tests/world.test.js` — Expected: az új tesztek FAIL (nincs `houseFeatures`).
- [ ] **Step 3:** Implementáld a `HOUSE_FEATURES` táblát + `houseFeatures` + a `silhouette` bővítését a world.js-ben; exportáld.
- [ ] **Step 4:** `node tests/world.test.js` Expected: mind PASS (a világteszt is: ha házak száma/elrendezése a bővebb sziluett miatt változik, a meglévő invariánsokat tartsd; kilógó értékeket jelentsd).
- [ ] **Step 5:** commit "Világ: háztípusonkénti felépítmény-tábla és a takarási sziluett bővítése".

### Task 2: Tető-felépítmények rajza (game.js)

**Files:** Modify `game.js`; Test `tests/smoke.test.js`.

**Interfaces:** Consumes `World.houseFeatures`. Produces `drawRoofFeatures(h)` (a `drawHouse` hívja a tető után, az ajtó/tábla előtt), a `G`-n át tesztelhetően elérhető ha a smoke-teszt szokása azt kívánja.

- [ ] **Step 1: Failing test** (smoke): minden háztípusra (lakohaz+öt speciális, mindhárom tetőtípusú lakóházra) kézzel épített ház kirajzolása a kamu canvason nem dob kivételt, és speciális típusnál több rajzművelet (pl. `fill`/`fillRect`/`stroke`-számláló, a smoke-teszt kamu ctx-ének mintájára) fut, mint ugyanazzal az alappal felépítmény nélkül; a rajzolás nem hoz NaN koordinátát (a kamu ctx figyelje).
- [ ] **Step 2:** futtatás — Expected: FAIL.
- [ ] **Step 3:** `drawRoofFeatures(h)` a `World.houseFeatures(h.type)` táblából, típusonként: gyár — fűrészfogas tető (sorok, az egyik lejtős oldal üvegezett) + két kémény (téglaszín) füstfelhővel (determinisztikus a `h.seed`-ből, nincs idő-animáció); iskola — óratorony (fal + kis piramis tető + óralap) zászlóval; iroda — tetődoboz + antenna villogó (statikus) piros ponttal; bolt — tetőperem (parapet); étterem — terasz: korlát + 2–3 napernyő (csíkos), kémény. A színek a ház `roof`/`wall` színéből `shade()`-del. A rajz a hátsó félben marad.
- [ ] **Step 4:** smoke és teljes suite — Expected: PASS.
- [ ] **Step 5:** commit "Játék: tető-felépítmények (gyár, iskola, iroda, bolt, étterem)".

### Task 3: Falrészletek a két látható falon (game.js)

**Files:** Modify `game.js`; Test `tests/smoke.test.js`.

**Interfaces:** Produces `drawWallDetails(h)` (a `drawHouse` hívja a falak után, a felépítmények előtt vagy után, az ajtó előtt, hogy az ajtó felül maradjon).

- [ ] **Step 1: Failing test** (smoke): lakóházra és mind az öt speciális típusra a `drawHouse` több rajzműveletet végez, mint a részletek nélkül (számláló), legfeljebb ~120 összes műveletet házanként (perf-védelem), nincs NaN; az ablakok az ajtó téglalapját (`doorQuad` képernyő-vetülete) nem metszik (a teszt a kamu ctx-szel gyűjtött `fillRect`-ekből ellenőrzi legalább a gyár/bolt esetére, vagy egy kiemelt tiszta függvényre: `windowSlots(h, side) -> [{u0,u1,z0,z1}]` ami a falon, az ajtó rését kihagyva ad helyeket – tesztelj ezt).
- [ ] **Step 2:** futtatás — Expected: FAIL.
- [ ] **Step 3:** Implementáld: `windowSlots(h, side)` (tiszta; a fal mentén egyenletes osztás, az ajtó ± rése és a fal széle kimarad, a sorok száma a magasságból); `drawWallDetails`: lakóház — ablak párkánnyal + spaletta (a py falon az ajtó két oldalán, px falon 1–2); iskola — két sor magas ablak; iroda — sűrű, kék üveges rács; gyár — kevés, magas keskeny ablak + nagy rolós kapu a py falon az ajtó mellett (a kapu ne fedje az ajtót); bolt — kirakat (nagy üveg) az ajtó két oldalán + csíkos napellenző a kirakat fölött; étterem — ablakok + lámpás az ajtó mellett.
- [ ] **Step 4:** teljes suite — Expected: PASS (perf-teszt is).
- [ ] **Step 5:** commit "Játék: falrészletek (ablakok, kirakat, kapu, napellenző)".

### Task 4: Dokumentáció

**Files:** Create `docs/adr/0019-epulet-funkcio.md`; Modify `docs/adr/README.md`, `CHANGELOG.md`, `CLAUDE.md`.

- [ ] **Step 1:** ADR-0019 a `docs/adr/template.md` alapján (A választás: alapterület marad + egy forrású `houseFeatures`; elvetve: típusonkénti alapterület), a README táblázatába sor.
- [ ] **Step 2:** CHANGELOG `0.18.0` (az épületek a funkciójukat mutatják: tető-felépítmények, falrészletek; semmi nem változik a mentett adatban/szerveren).
- [ ] **Step 3:** CLAUDE.md: a world.js táblázat sorába `houseFeatures`; a "Háztípusok" bulletbe a felépítmények/falrészletek (`drawRoofFeatures`, `drawWallDetails`, `windowSlots`) és hogy új felépítmény a `HOUSE_FEATURES`-be + a sziluettbe kerül.
- [ ] **Step 4:** teljes suite zöld; commit "Dokumentáció: ADR-0019, 0.18.0, CLAUDE.md".
