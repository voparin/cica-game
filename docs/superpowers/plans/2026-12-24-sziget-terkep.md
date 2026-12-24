# Sziget, térkép, ipari negyed Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task.

**Goal:** 5×5 régiós véges sziget, kis + teljes térkép, ipari negyed a városokban.

**Architecture:** `world.js`: szigethatár-állandók és szűrés a nyilvános lekérdezéseken, település-lista a térképhez, ipari-negyed házkiosztás; `game.js`: tenger-rajz, mozgás-fal, útkereső, térkép (offscreen cache + HUD).

**Tech Stack:** vanilla JS, Canvas 2D, Node tesztek.

**Spec:** docs/superpowers/specs/2026-12-24-sziget-terkep-design.md

## Global Constraints

- Magyar komment/UI; nincs külső függőség; `world.js` tiszta és determinisztikus; megosztott cache-objektumot nem módosítunk.
- A kezdő város ((0,0) régió, `spawnPoint`) marad város, a spawn érvényes és a szigeten belül van.
- Minden világ-lekérdezés a szigeten kívül üreset ad; a mozgás/útkereső/forgalom/csónak nem lép ki.
- Gyerekbarát: a térkép ikon + nagybetűs név; a teljes térkép nagy koppintható elemekkel; nincs szöveg-tömeg.
- Perf-őrök (képkocka ≤ 6 ms, 4K ≤ 10 ms, `drawCity` 4K ≤ 30 ms) maradnak; a térkép statikus alapja cache-elt, nem épül újra kockánként.
- Szerverváltozás nincs. Teljes tesztsor zöld: `node --check` ×4 + `tests/{world,traffic,smoke,server}.test.js` (a smoke időmérős őre terhelés alatt véletlenül bukhat: ismételd).
- Commit: `git -c user.name='szofi' -c user.email='szofi@localhost' commit`, magyar üzenet, `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>` utolsó sor. macOS-on nincs sima `sed -i`.

## Review Focus

- A sziget minden települése teljesen a szigeten van; a kezdő város a (0,0) régióban; nincs kilógó ház/fa/út/jármű/tábla a szigeten kívül.
- Sehol nem lehet kilépni (gyalog, autó, ló, csónak, forgalmi autó, koppintásos célkitűzés a szigeten kívülre).
- Térkép: a játékos pontja és a települések helye egyezik a világgal; a teljes térkép kis telefonon használható; a koppintás-cél nem a tengerbe vezet.
- Az ipari negyed determinisztikus, minden városban ≥ 3 gyár (ha elég ház van), nincs ajtótakarás, a faluban nincs gyár.
- Árva mentések nem okoznak összeomlást; nincs NaN a rajzban.

---

### Task 1: Szigethatár és szűrés (`world.js`)

**Files:** Modify `world.js`; Test `tests/world.test.js`.

**Interfaces:**
- Produces: `World.C.ISLAND_MIN = -2`, `World.C.ISLAND_MAX = 2`; `World.islandBounds()` → `{x0, y0, x1, y1}` (= `ISLAND_MIN*REGION`, `(ISLAND_MAX+1)*REGION`); `World.inIsland(x, y, margin = 0)` → bool; `World.townsOnIsland()` → `[{ rx, ry, name, kind: 'varos'|'falu', x, y, r }]` (megosztott, cache-elt, nem módosítandó); `housesIn/treesIn/roadsNear/signsIn/vehicleSlotsIn/boatSlotsIn/crossingsIn/lightsIn/terrainIn/circlesIn` a szigeten kívül üreset adnak (a szigeten lévők változatlanok); a szigetre kivezető-kivezető (egy végponti régiója kívül eső) országút-élek nincsenek; `townAt` kívül `null`.

- [ ] **Step 1: RED tesztek:** a határ értékei; `inIsland` a határon és a margóval; minden `townsOnIsland()` település korongja teljesen a szigeten (`x ± r`, `y ± r` a határon belül), 5×5 régióból legalább 8 település és legalább 2 falu, 2 város; a kezdő város `kind === 'varos'` és a spawn a szigeten; 200 véletlen kinti pontra minden lekérdezés `[]`/`null`; a szigeten belüli lekérdezések eredménye azonos az előzővel (egy mintán, a cache-azonosság); a határon átnyúló utak nincsenek (`roadsNear` a határ körül egyik sem lóg ki).
- [ ] **Step 2:** futtasd, lásd bukni.
- [ ] **Step 3: Implementáció** (A megközelítés: szűrés a nyilvános lekérdezéseken, a generátor változatlan; a szűrés a cache-elt objektumokat nem módosítja, szűrt másolatot/üres tömböt ad).
- [ ] **Step 4:** teljes tesztsor zöld (a meglévő világ-tesztek, amelyek a végtelenre épülnek, indokolva frissülnek a szigetre).
- [ ] **Step 5: Commit** „Világ: véges sziget (5×5 régió), települések listája”.

### Task 2: Ipari negyed (`world.js`)

**Files:** Modify `world.js`; Test `tests/world.test.js`.

**Interfaces:**
- Consumes: Task 1.
- Produces: a városok házai közt az ipari oldalon (`industrialSide(rx, ry)` → `'w'|'e'`, a seedből) a nem-lakóházak ~70%-a `'gyar'`; minden város legalább `min(3, házszám)` gyárat kap; a gyárfajta a game.js `factoryKind(seed)`-ből jön (nem változik); a falu változatlan; `World.industrialSide` exportálva a tesztekhez; `MIN_SPECIAL` szabály megmarad, nincs ajtótakarás.

- [ ] **Step 1: RED tesztek:** minden szigeti városban ≥ min(3, n) gyár; a gyárak ≥ 60%-a az ipari oldalon; a nem-gyár speciális típusok (iskola, iroda, bolt, étterem) továbbra is előfordulnak minden városban (≥ 2 különböző); a faluban 0 gyár; determinizmus (kétszeri hívás azonos); nincs átfedés/ajtótakarás (a meglévő invariáns); a kezdő város spawn-ja a házaktól szabad.
- [ ] **Step 2:** futtasd, lásd bukni.
- [ ] **Step 3: Implementáció** a `buildTownHouses1` kiosztásában (a `swap` mintájára).
- [ ] **Step 4:** teljes tesztsor zöld.
- [ ] **Step 5: Commit** „Világ: ipari negyed a városokban”.

### Task 3: Tenger és a szigeten tartás (`game.js`)

**Files:** Modify `game.js`, `tests/smoke.test.js`.

**Interfaces:**
- Consumes: `World.inIsland`, `World.islandBounds`.
- Produces: `isBlocked`/`collectObstacles`/`findPath` tiszteli a határt (a part előtt `COAST_MARGIN = 60` px-szel megáll); a gyalogos, jármű (autó, ló), csónak, forgalmi autó és koppintásos cél a szigeten marad (`clampToIsland(x, y)`); `drawSea(...)`: a határon túl tenger (kék, hullámmotívum, part-sáv), `drawCity`-ben a talaj előtt/után, perf-őr alatt; a spawn változatlan.

- [ ] **Step 1: RED tesztek:** egy gyalogos/autó/ló/csónak a határ felé indulva megáll a part előtt (nincs `inIsland` hamis); `handleTap` a tengerre koppintva a legközelebbi szigeti pontra vagy semmire cél; `findPath` célja a tenger → nincs út/legközelebbi; a forgalmi autó nem lép ki; `drawSea` minden kamera-helyzetre hibátlan (NaN-szűrő), perf-őrök zöldek; a spawn a szigeten.
- [ ] **Step 2:** futtasd, lásd bukni.
- [ ] **Step 3: Implementáció.**
- [ ] **Step 4:** teljes tesztsor zöld; headless böngészőben nézd meg a partot (kép).
- [ ] **Step 5: Commit** „Játék: a sziget partja és a tenger”.

### Task 4: Térkép (kis + teljes) (`game.js`)

**Files:** Modify `game.js`, `tests/smoke.test.js`.

**Interfaces:**
- Consumes: Task 1–3 (`World.townsOnIsland`, `islandBounds`, `roadsNear`, `circlesIn`).
- Produces: `buildMapBase()` (offscreen canvas cache, egyszer épül: sziget háttér, tavak, utak, települések ikonja város/falu megkülönböztetve, nagybetűs nevek), `drawMiniMap(...)` (bal felső sarok, fix méret ≈ 18% képernyő, a játékos középen, forgatás nélkül; házban nem), `drawFullMap(...)` + `mapOpen` (`M` billentyű, HUD-gomb koppintásra; Esc/`M`/koppintás a gombra zár), `mapTap(sx, sy)`: települési ikonra koppintás → a koppintásos cél (`navSet`) a település főutcai kapujához vagy közepéhez; a játékos pontja és a települések helye a világgal egyezik (`worldToMap`/`mapToWorld`, kerekítve); nyitott teljes térkép alatt a mozgás szünetel/zárolt (nem véletlen mozgás); a `G` export.

- [ ] **Step 1: RED tesztek:** `worldToMap`/`mapToWorld` körút (±1 px); minden település ikonja a térképen a saját helyén; a `mapTap` település-ikonra célt állít, tengerre nem; `M` nyit/zár; kis térkép házban nem rajzol; a teljes térkép kis telefon méretben (568×320) minden település-ikonja ≥ 24 px-es koppintható és belefér; a rajz NaN-mentes; perf-őr: a térkép alapja nem épül újra kockánként (a cache `buildMapBase` hívásszáma 1).
- [ ] **Step 2:** futtasd, lásd bukni.
- [ ] **Step 3: Implementáció.**
- [ ] **Step 4:** teljes tesztsor zöld; headless Chrome képpel ellenőrizd a kis és a teljes térképet.
- [ ] **Step 5: Commit** „Játék: térkép (kis és teljes), koppintás a településre”.

### Task 5: Dokumentáció

**Files:** Create `docs/adr/0029-sziget-terkep-ipari-negyed.md`; Modify `docs/adr/README.md`, `CHANGELOG.md`, `CLAUDE.md`.

- [ ] **Step 1:** ADR-0029 (A megközelítés, B/C alternatívák, kockázat: árva mentések, következő: tanyaudvar 0.29.0), README-sor, CHANGELOG 0.28.0 (magyar), CLAUDE.md: a `world.js` szigetállandói és lekérdezés-szűrése, `townsOnIsland`, ipari negyed, a tenger/fal, a térkép (`M`, `mapOpen`, `mapTap`); a „Világ” és „Vezérlők” szakaszok frissítése (`M`).
- [ ] **Step 2:** teljes tesztsor zöld.
- [ ] **Step 3: Commit** „Dokumentáció: sziget, térkép, ipari negyed (ADR-0029, 0.28.0)”.
