# Bolt + otthon-konyha – megvalósítási terv

> **Ügynököknek:** feladatonként dolgozz; TDD; egy commit/feladat.

**Cél:** pénztárca, bolti kosár és pénztár, nagyobb otthon konyhával (hűtő, asztal), evés animációval.
**Spec:** docs/superpowers/specs/2026-12-23-bolt-konyha-design.md
**Technológia:** vanília JS (game.js), Canvas 2D, Node-os füstteszt.

## Global Constraints
- Magyar kommentek/commit; commit: `git -c user.name='szofi' -c user.email='szofi@localhost' commit`; macOS: nincs sima `sed -i`.
- A `world.js`/`server.js` nem változik. Suite: `node --check game.js && node --check world.js && node --check traffic.js && node --check server.js && node tests/world.test.js && node tests/traffic.test.js && node tests/smoke.test.js && node tests/server.test.js` zöld; perf ≤ 6 / 4K ≤ 10 / drawCity 4K ≤ 30 ms.
- Az iskola/étterem/iroda/gyár szobái és a külső ház változatlanok; a meglévő szoba-interakciók (ágy, szekrény, iskola, étterem) tesztjei zöldek.
- A mentés localStorage (kulcsok: `cica.wallet`, `cica.bag`, `cica.fridge`), hibatűrő (try/catch, mint a `cica.vehicles2`-nél); sérült/hiányzó mentés → alapértékek.

## Review Focus
- Pénz sosem lesz negatív/NaN; a fizetés egész Ft; a kosár-összeg és a levonás egyezik; kevés pénznél a kosár megmarad.
- Az áru nem duplázódik/vész el: kosár→szatyor→hűtő→kéz→megevés lánc megőrzi a darabszámot (teszt a teljes láncra).
- A nagyobb lakószoba kijárata/ágya/szekrénye/konyhája nem fed át; a játékos a falakon belül marad; a meglévő polc-tárgyak (könyv, ceruza…) felvétele él.
- Kézben étellel kilépés/belépés, alvás közben nincs evés/vásárlás; régi mentés hiányában nem dob.

---

### Task 1: Gazdasági egység és pénztárca (game.js)

**Files:** Modify `game.js`; Test `tests/smoke.test.js`.
**Interfaces — Produces** (a `G` teszt-hookon át is elérhető): `FOODS` (a spec ár-listája, egész Ft, `label`), `economy` állapot: `player.money` (induló 500), `player.bag` (objektum fajta→db), `player.basket` (fajta→db), `fridges` (houseSeed→fajta→db); tiszta függvények: `basketTotal()`, `basketAdd(name)` (≤ 9/fajta, csak ismert étel), `basketRemove(name)`, `checkout() -> {ok:boolean, msg:string}` (levonja az összeget, a kosarat a szatyorba önti, üríti; `ok:false` + üzenet „Nincs elég pénz: kell N Ft", ha kevés; üres kosárnál `ok:false`), `fridgeStash(seed)` (a szatyorból egy darabot a hűtőbe; ≤ 24 db), `fridgeTake(seed, name)` (a hűtőből a kézbe: `player.holding = name`; csak ha a kéz üres), `eatHeld()` (a kézben tartott étel megevése: `holding=''`, `ate++`), `loadEconomy()`/`saveEconomy()` (localStorage, hibatűrő), `earnTick(dt)` (iroda/gyár asztalnál ülve 5 mp-enként +10 Ft; egyébként nem), HUD: a pénz és a szatyor/kosár tartalma az `drawHud`-ban/a szoba-fejlécben (kis szöveg, jobb felül).
- [ ] Step 1: failing tests (smoke): induló 500 Ft; `basketAdd` ismeretlenre/10. darabra nem; `basketTotal` összeg; `checkout` elég pénznél levon + szatyorba önt + kosár üres; kevés pénznél `ok:false`, kosár és pénz változatlan, üzenet a hiányzó összeggel; üres kosár; `fridgeStash` a szatyorból a hűtőbe (darabszám-megőrzés); 24 db korlát; `fridgeTake` csak üres kézzel; `eatHeld` a kézből törli; mentés/betöltés körút + sérült JSON → alapértékek; `earnTick`: ülve irodában 5 mp alatt +10, állva/otthon 0; a pénz soha nem negatív/NaN.
- [ ] Step 2: futtasd — Expected: FAIL.
- [ ] Step 3: implementáld (az `economy` egység a `game.js` elején, a `player`-hez kötve; a `drawItem`-et bővítsd az új ételek kis ikonjaival: kifli (félhold), tojás (ovális), croissant (félhold rétegekkel), + répa/paradicsom/virsli/uborka kéz-ikon, hogy a kézben látszódjanak).
- [ ] Step 4: teljes suite zöld. Step 5: commit "Játék: gazdasági egység – pénztárca, kosár, szatyor, hűtő, fizetés".

### Task 2: Bolt kosárral és pénztárral (game.js)

**Files:** Modify `game.js`; Test `tests/smoke.test.js`.
**Interfaces — Consumes:** Task 1 függvényei. **Produces:** `shopLayout(rw, rh)` bővítve: `goods` (a meglévő + kifli/tojás/croissant a pékpolcon, mindegyiknek `name`,`x`,`y`), `counter` (pult + kasszagép a jobb oldalon: `{x,y,w,h}`), `basketSpot` (kosár-visszatevő zóna), `exit`; `drawShop` rajzolja az új árut, a pultot/kasszagépet, és a kosár tartalmát/összegét; az `onUse` a boltban: áru mellett (≤ 40 px) → `basketAdd`; a pultnál (≤ 56 px) → `checkout` (üzenet toast/HUD-szöveggel); a kosár-zónánál → `basketRemove` (utolsó tétel); kijárat; kilépéskor/belépéskor a kosár törlődik. A bolt-szoba mérete: marad.
- [ ] Step 1: failing tests: az új áru a `shopLayout.goods`-ban; áru mellett `E` → a kosárba kerül (összeg nő); a pultnál `E` elég pénznél: pénz csökken, szatyor nő, kosár üres; kevésnél üzenet és semmi nem változik; kosár-zónánál `E` → visszatesz; kilépés törli a kosarat; a pult nem fedi az árupolcot/kijáratot; `drawShop` nem dob, nincs NaN; iskola/étterem/iroda/gyár/otthon `onUse` változatlan.
- [ ] Step 2: FAIL. Step 3: implementáld. Step 4: teljes suite zöld. Step 5: commit "Játék: bolt – kosár, pénztár, új áru".

### Task 3: Nagyobb otthon konyhával, hűtővel, evéssel (game.js)

**Files:** Modify `game.js`; Test `tests/smoke.test.js`.
**Interfaces — Consumes:** Task 1 hűtő/evés függvényei. **Produces:** lakóház szobamérete nagyobb (`enterHouse`: lakóháznál `rw` 620–720, `rh` 440–520 a seedből); `homeLayout(rw, rh)` – a `bedroomLayout` mezői (bed szabványos méretű és a szoba aljához/oldalához illesztve, rug, wardrobe, shelves, items, exit) + `fridge {x,y,w,h}`, `kitchenTable {x,y,w,h}`, `chair {x,y}`; a `bedroomLayout` marad kompatibilis (mások használják a `.exit`-et) – ahol a lakószoba rajza/interakciója volt, ott a `homeLayout`-ot használd; `drawBedroom` kiegészül a konyhával (hűtő két ajtóval, asztal, szék, tányér); `onUse` otthon: hűtőnél (≤ 48 px): ha kézben étel → betesz a hűtőbe? (nem – a kéz→hűtő a „visszatesz": engedett), különben szatyorból betesz (`fridgeStash`), különben kivesz a kézbe (`fridgeTake`, legalább egy fajta, a legtöbb darabú); az asztalnál (≤ 52 px) kézben étellel: leül és megeszi (`eating` állapot ~3 s, 3 harapás), E közben/után feláll; az evés animáció: `drawPerson` a kézben lévő ételt a szájhoz emeli, az étel fogy (a `drawItem` méretaránya), morzsák; evés közben mozgás/bármi más tiltott, az ágy/szekrény/kijárat működik evésen kívül. A régi `inBed`, a szekrény-tárgyak felvétele és a kijárat változatlanul működik.
- [ ] Step 1: failing tests: a lakószoba nagyobb a régi 340–480 × 260–380-nál; `homeLayout` elemei a falakon belül és nem fednek át (ágy/szőnyeg/szekrény/hűtő/asztal/kijárat); az ágy szabványos arányú; hűtő: szatyorból betesz, darabszám-megőrzés; kivesz kézbe; kézben étellel asztalnál evés indul, ~3 s alatt befejeződik, az étel megszűnik, `ate` nő; evés közben E nem lép ki; a teljes lánc (vásárlás→szatyor→hűtő→kéz→evés) darabszám-megőrző; alvás, szekrény-tárgy, kijárat változatlan; `drawBedroom`/`drawPerson` evés közben nem dob, nincs NaN; a hűtő tartalma kilépés/belépés után megvan (házanként a seedhez kötve).
- [ ] Step 2: FAIL. Step 3: implementáld. Step 4: teljes suite zöld; perf-őrök zöldek. Step 5: commit "Játék: nagyobb otthon konyhával, hűtő, evés".

### Task 4: Dokumentáció
**Files:** Create `docs/adr/0023-bolt-es-konyha.md` (ellenőrizd a sorszámot), README sor; Modify `CHANGELOG.md` (0.22.0: bolt kosárral+pénztárral, pénztárca, nagyobb otthon konyhával; localStorage; nincs szerver-/világváltozás; ismert: evés csak a szobában látszik), `CLAUDE.md` (Szoba-interakciók: `homeLayout`, `shopLayout`, economy egység, mentés-kulcsok, E-szabályok).
- [ ] suite zöld; commit "Dokumentáció: ADR-0023, 0.22.0, CLAUDE.md".
