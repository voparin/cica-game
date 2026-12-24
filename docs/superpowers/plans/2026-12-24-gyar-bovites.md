# Gyár-bővítés Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task.

**Goal:** három gyárfajta (ruha / játék / telefon), több termék ikonnal, a szvetter kiesik.

**Architecture:** a `WEAVE` tábla `PRODUCTS` lesz fajták szerint; `factoryKind(seed)` a seedből; a menü/szövés/NPC/rajz a gyár fajtájából dolgozik; a külső táblája a fajtát mutatja.

**Tech Stack:** vanilla JS, Canvas 2D, Node tesztek.

**Spec:** docs/superpowers/specs/2026-12-24-gyar-bovites-design.md

## Global Constraints

- Magyar komment/UI; nincs külső függőség; gyerekbarát: ikon + NAGYBETŰS szó, nincs büntetés, kis számok; márkanév nélkül (építőkocka, divatbaba).
- Egy elrendezés-forrás (`workLayout`/`loomSlots`) a rajzhoz, `E`-hez, koppintáshoz; `roomScale` telefonon; perf-őrök (képkocka ≤ 6 ms, `drawInterior` ≤ 4 ms) maradnak.
- A világ/hálózat/szerver változatlan. Mentett állapot nincs a szövésben.
- Teljes tesztsor zöld: `node --check` ×4 + `tests/{world,traffic,smoke,server}.test.js` (a smoke egy időmérős őre terhelés alatt véletlenül bukhat: ismételd).
- Commit: `git -c user.name='szofi' -c user.email='szofi@localhost' commit`, magyar üzenet, `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>` utolsó sor. macOS-on nincs sima `sed -i`.

## Review Focus

- Egy gyár mindig ugyanazt a fajtát adja (determinisztikus), mind a 3 fajta előfordul a világban.
- A menü legfeljebb 7 sor (6 termék + Felállok), kis telefonon is koppintható (≥ 24 px sor).
- Kész darab csak egyszer fizet; felálláskor/kilépéskor a félkész eltűnik (nincs fizetés), a szvetter sehol nem marad.
- A rajz nem dob hibát minden termékre/fázisra (NaN-szűrő), a perf-őr marad.
- Az NPC-k a saját gyáruk termékeit gyártják, nem fedik a játékost/asztalt.

---

### Task 1: Termékek, gyárfajták, menü és gyártás logika

**Files:** Modify `game.js`, `tests/smoke.test.js`.

**Interfaces:**
- Produces: `PRODUCTS = { ruha: { zokni:{label:'ZOKNI',time:12,pay:30}, sapka:{...15,40}, kesztyu:{...18,50}, pulover:{...24,70}, nadrag:{...28,85}, kabat:{...36,120} }, jatek: { kocka:{label:'ÉPÍTŐKOCKA',10,25}, plüss→'plusz':{16,45}, kisauto:{22,65}, baba:{label:'DIVATBABA',30,100} }, telefon: { fejhallgato:{14,45}, okosora:{22,75}, telefon:{34,130}, tablet:{42,160} } }` (a kulcsok ékezet nélküliek, a `label` NAGYBETŰS magyar); `factoryKind(seed)` → `'ruha'|'jatek'|'telefon'` (determinisztikus, ≈ egyenletes, pl. `(seed >>> 5) % 3`); `factoryProducts(kind)` → a termékkulcsok sorrendben; `startWeave(kind)`/`weaveTick`/`resetWeave`/menü sorok a belépett gyár fajtájából dolgoznak (`player.inHouse.house.seed`); `G.PRODUCTS`, `G.factoryKind`, `G.factoryProducts` exportálva; `player.weave = { sel, kind, t, done }` (`done` = a belépéstől kész darabok száma, számláló); a régi `WEAVE` megszűnik (a tesztek frissülnek).

- [ ] **Step 1: RED tesztek:** `factoryKind` determinisztikus, 300 seedből mind a 3 fajta ≥ 20%-ban fordul elő; a `PRODUCTS` kulcsai/idői/bérei a spec szerint, nincs `szvetter`; `startWeave` csak a saját gyár termékét indítja (idegen/ismeretlen/`__proto__` kulcsot nem); `weaveTick` a termék idejének leteltével pontosan egyszer fizet (`pay`), `done`++; felállás/kilépés a félkészet eldobja fizetés nélkül; a menü sorszáma = termékek + 1 („Felállok”); a koppintás a sorra kijelöl+megerősít; régi gyári tesztek frissítve (zokni 12 s/30 Ft stb. megmarad).
- [ ] **Step 2:** futtasd, lásd bukni.
- [ ] **Step 3: Implementáció** (a meglévő `WEAVE`/`menuKind()==='gyar'` útvonal általánosítása; nem új rendszer).
- [ ] **Step 4:** teljes tesztsor zöld.
- [ ] **Step 5: Commit** „Játék: gyárfajták (ruha, játék, telefon) és termékek – logika és menü”.

### Task 2: Ikonok, gép-rajz, NPC-k, külső tábla

**Files:** Modify `game.js`, `tests/smoke.test.js`.

**Interfaces:**
- Consumes: Task 1 (`PRODUCTS`, `factoryKind`, `factoryProducts`).
- Produces: `drawProductIcon(name, cx, cy, size)` minden termékre (14 db) jól felismerhető, egyszerű rajz (zokni, sapka, kesztyű, pulóver, nadrág, kabát, építőkocka, plüss, kisautó, divatbaba, fejhallgató, okosóra, telefon, tablet); a menüsorban ikon + NAGYBETŰS név + `+30 Ft` (`drawWeaveMenu`/a meglévő menü-rajz); `drawLoom(cx, cy, w, h, kind, p, tm)` a termékhez igazodik (a termék ikonja a haladással teljesedik, a kimeneten a kész darab + `N DARAB KÉSZ` számláló); `roomNpcs` a gyári dolgozók a saját fajtájuk termékeit „gyártják”; a tábla/felirat a gyár külsején: `RUHAGYÁR` / `JÁTÉKGYÁR` / `TELEFONGYÁR` (a `houseSign`/felirat-forrás a CLAUDE.md „Háztípusok” szabálya szerint; a smoke teszt silhouette-mérése zöld marad); a belső szoba felirata a fajtát mutatja.

- [ ] **Step 1: RED tesztek:** `drawProductIcon` minden termékre kamu ctx-szel hibátlan, véges koordináták (NaN-szűrő), nem fest a `size` + margón kívül (≤ 1,5× méret); a `drawLoom` p ∈ {0, 0.5, 1}-re minden termékre hibátlan; a gyár külső táblája fajtánként a helyes szöveg; a `roomNpcs` gyári dolgozói a saját fajta termékeit adják; a `drawInterior` NPC-kkel ≤ 4 ms (perf-őr); a menü-rajz minden fajtára 568×320-on a sorok ≥ 24 px és a szöveg elfér.
- [ ] **Step 2:** futtasd, lásd bukni.
- [ ] **Step 3: Implementáció.**
- [ ] **Step 4:** teljes tesztsor zöld; nézd meg headless böngészőben a három gyárat (ha lehetséges), és írd le, mit láttál.
- [ ] **Step 5: Commit** „Játék: gyári termékek ikonokkal, gépek, dolgozók és táblák”.

### Task 3: Dokumentáció

**Files:** Create `docs/adr/0028-gyarfajtak.md`; Modify `docs/adr/README.md`, `CHANGELOG.md`, `CLAUDE.md`.

- [ ] **Step 1:** ADR-0028 (választott A megközelítés, alternatívák, kockázatok), README-sor, CHANGELOG 0.27.0 (magyar: három gyárfajta, 14 termék, szvetter kiesik, ikonok), CLAUDE.md frissítés a „Gyár: `WEAVE`…” helyén (`PRODUCTS`, `factoryKind`, ikonok); az ADR-0024 érintett mondatai kapjanak „módosítva: ADR-0028” jegyzetet.
- [ ] **Step 2:** teljes tesztsor zöld.
- [ ] **Step 3: Commit** „Dokumentáció: gyárfajták (ADR-0028, 0.27.0)”.
