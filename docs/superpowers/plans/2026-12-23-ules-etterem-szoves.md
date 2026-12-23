# Ülés, étterem-menü, szövés, népesebb szobák – megvalósítási terv

> **Ügynököknek:** feladatonként dolgozz; TDD (előbb bukó teszt); egy commit/feladat.

**Cél:** oldal-helyes leülés, nagyobb asztalok/szobák, étterem-rendelés, szövés a gyárban, NPC-k a szobákban.
**Spec:** docs/superpowers/specs/2026-12-23-ules-etterem-szoves-design.md (kötelező olvasmány – a pontos számok ott vannak)
**Technológia:** vanília JS (game.js), Canvas 2D, Node-os füstteszt (`tests/smoke.test.js`, `G` teszt-hook).

## Global Constraints
- Magyar kommentek/commit; commit: `git -c user.name='szofi' -c user.email='szofi@localhost' commit`; macOS: nincs sima `sed -i`.
- `world.js`/`server.js` nem változik. Suite: `node --check game.js && node --check world.js && node --check traffic.js && node --check server.js && node tests/world.test.js && node tests/traffic.test.js && node tests/smoke.test.js && node tests/server.test.js` zöld; perf ≤ 6 / 4K ≤ 10 / drawCity 4K ≤ 30 ms; `drawInterior` NPC-kkel ≤ 4 ms (kamu ctx).
- A lakóház szobamérete, az ágy/szekrény/hűtő/bolt-kosár/pénztár/iskola-matek működése marad; a régi tesztek, amelyek a nem-lakóházi szobaméretre (340–480 × 260–380) hivatkoznak, a spec új méretére frissülnek (ez szándékos).
- Egy elrendezés-függvény = rajz + `onUse` + koppintás + NPC forrása (`schoolLayout`/`restaurantLayout`/`shopLayout`/`workLayout`/`homeLayout`); NPC és rendelés nem megy a hálózaton.

## Review Focus
- Ülőhely-választás: szélen álló játékos, sarok, fal mellett, két játékos-oldal egyenlő távolsága, minden hely foglalt; sosem ülhet falba/másik asztalba/NPC-be.
- Pénz: rendelés/szövés után sosem negatív/NaN; kevés pénz → nincs rendelés; felálláskor nincs duplázott kifizetés.
- Menü-vezérlés: nyilak/`E`/koppintás ülés közben nem mozgatja a játékost, nem lép ki véletlenül; belépés/kilépés alapállapotot ad (rendelés, szövés, ülés törlődik).
- Nagyobb szobák: kijárat elérhető, koppintásos útkeresés/mozgás a falakon belül marad, kis képernyőn a `roomScale` helyes (rajz = koppintás).
- NPC-k: determinisztikusak, a falakon belül, nem a kijáraton; frame-idő határon belül; lakóházban nincsenek.

---

### Task 1: Oldal-helyes ülés, nagyobb asztalok és szobák (game.js)

**Files:** Modify `game.js`; Test `tests/smoke.test.js`.
**Interfaces — Produces:** `enterHouse`: nem-lakóházi szoba mérete a spec szerint; `roomScale(r)` minden szobára (nem csak a lakóházra), a koppintás-leképezés ugyanazt használja; elrendezések bővítve: `schoolLayout` (padok 76×40), `restaurantLayout` (112×64, 2/3 oszlop, 2 sor), `workLayout` (iroda 104×56 asztalok; gyár: 110×70 `looms` ugyanúgy `tables` néven is elérhető + `kind`), `homeLayout.kitchenTable` ≈1,3×; `seatsOf(t) -> [{side:'n'|'s'|'w'|'e', x, y, face:angle}]` (az asztal szélétől ~20 px), `freeSeats(layoutKind, layout, rw, rh, occupied) -> seats` (fal ≥ 14 px, másik asztalba nem lóg, nem foglalt), `pickSeat(tables, rw, rh, px, py, occupied) -> {table:i, seat}|null` (legközelebbi szabad hely a játékoshoz; az asztal szélétől ≤ 44 px); `player.sitting` (asztal-index, mint eddig) + `player.seat` (a választott `{side,x,y,face}`); `placeAt(t, side) -> {x,y}` (a terítés/könyv/munka pontja az asztal adott oldalán, az asztalon belül). A rajz (`drawInterior` ülő ága: iskola/étterem/iroda/gyár/konyha) a `player.seat` szerint rajzolja a játékost az ülőhelyen az asztal felé fordulva, a könyvet/étkezést/munkát a `placeAt`-nál; `drawMeal` (statikus hús/répa/víz) elfér a 112×64 asztalon (a saját oldalon, belül marad); a konyhai evés is a legközelebbi oldalra ül. `E` ülve: iskola/iroda/otthon felállás, mint eddig; nincs szabad hely → `showMsg('Foglalt')`.
- [ ] Step 1: bukó tesztek: szoba-méret-tartomány minden típusra (lakóház változatlan); minden asztal-szék a falakon belül és nem fed át (sok seeden); `pickSeat` a játékos oldalát adja (északról érkező → É ülés, déliről → D, stb.), foglalt oldalt kihagy, nincs szabad → null, az asztal szélétől > 44 px → null; leülés után `player.seat.side` egyezik; kitől induló rajz NaN-mentes minden szobatípusra ülve; `roomScale` ≤ 1 és koppintás ↔ rajz egyezik kis képernyőn nem-lakóházra is; a meglévő iskola/étterem/iroda/otthon-interakciók tesztjei zöldek (frissítve ahol az index/méret változott).
- [ ] Step 2: FAIL. Step 3: implementáld. Step 4: teljes suite + perf zöld. Step 5: commit "Játék: oldal-helyes ülés, nagyobb asztalok és szobák".

### Task 2: Étterem – menü, rendelés, étel az asztalon (game.js)

**Files:** Modify `game.js`; Test `tests/smoke.test.js`.
**Interfaces — Consumes:** Task 1 (`player.seat`, `placeAt`, `seatsOf`, bigger tables). **Produces:** `MENU = [{name,label,price}]` (Limonádé 80, Palacsinta 120, Saláta 110, Fagyi 90, Húsleves 150, Rántott hús 260 – `name` ≤ 12 kar. ékezet nélkül: `limonade`,`palacsinta`,`salata`,`fagyi`,`husleves`,`ranthus`); `player.meal = { sel:int, dishes:[{name, t, ready:boolean}], eating:null|{t} }` (belépés/kilépés/felállás törli); `drawDish(cx,cy,name)` (kis, ≤ 30 px széles rajz minden menü-tételhez); `orderDish(name) -> {ok,msg}` (pénzt vonja, `saveEconomy`, legfeljebb 4 tétel: „Tele az asztal”, kevés pénz: „Nincs elég pénz: kell N Ft”); a tétel `ready` lesz 2,5 mp múlva (az `updateInterior`/frame lépteti); `eatDish() -> bool` (legrégebbi `ready` tétel, `eatPose`-zal 3 s, utána eltűnik); menü-panel rajza (kiemelt sor, ár, „Eszem”, „Felállok”) és vezérlés ülve az étteremben: fel/le nyíl vált, `E` megerősít, koppintás a soron választ+megerősít, a nyilak ülve NEM mozgatják a játékost; a rendelt tételek az asztalon a játékos oldalán jelennek meg (`placeAt`), a rajz elfér az asztalon. A régi statikus `drawMeal` helyét a rendelések veszik át (üres asztal: csak a terítés/tányér).
- [ ] Step 1: bukó tesztek: rendelés levon + tétel az asztalon 2,5 mp múlva ready; kevés pénz nem rendel; 5. tétel „Tele az asztal”; `eatDish` 3 s alatt eltűnteti, nincs ready tétel → false; „Felállok” után a `meal` üres és a játékos áll; belépés/kilépés törli; ülve nyíl nem mozdít (`ix/iy` változatlan); menü-rajz és tételek rajza NaN-mentes; a tétel-ikonok a 112×64 asztalon belül maradnak; pénz sosem negatív.
- [ ] Step 2: FAIL. Step 3: implementáld. Step 4: teljes suite zöld. Step 5: commit "Játék: étterem – menü, rendelés, étel az asztalon".

### Task 3: Gyár – szövőszék, szövés (game.js)

**Files:** Modify `game.js`; Test `tests/smoke.test.js`.
**Interfaces — Consumes:** Task 1 (szövőszékek mint `workLayout` gyári `tables`, `player.seat`, `placeAt`); a menü-vezérlés mintája a Task 2-é (fel/le + `E` + koppintás; közös segédfüggvény, ha lehet). **Produces:** `WEAVE = { zokni:{label:'Zokni',time:12,pay:30}, pulover:{label:'Pulóver',time:24,pay:70}, szvetter:{label:'Szvetter',time:30,pay:90} }`; `player.weave = { sel, kind:null|string, t }` (belépés/kilépés/felállás törli; félkész darab elvész: üzenet); `startWeave(kind)` (egyszerre egy), `weaveTick(dt)` (a `frame()`/`updateInterior` hívja; kész: `player.money += pay`, `saveEconomy`, `showMsg('Kész: zokni! +30 Ft')`, a gép szabad újra); `drawLoom` (szövőszék keret, fonalak, a növő szövet a folyamat arányában, a darab alakja: zokni/pulóver/szvetter ikon), folyamatjelző, menü-panel („Zokni (12 mp, +30 Ft)”, … „Felállok”); a játékos keze/teste enyhén mozog szövés közben (a `time`-ból). `earnTick`: csak `room.work === 'iroda'` fizet (a gyárban nem). 
- [ ] Step 1: bukó tesztek: `earnTick` irodában fizet, gyárban nem; szövés indul/befejeződik a megfelelő idő alatt és fizet pontosan `pay`-t; félkész felálláskor elvész, nincs fizetés; egyszerre egy szövés; belépés/kilépés alapállapot; ülve nyíl nem mozdít; `saveEconomy` hívódik; rajz minden fázisban NaN-mentes; pénz sosem negatív.
- [ ] Step 2: FAIL. Step 3: implementáld. Step 4: teljes suite zöld. Step 5: commit "Játék: gyár – szövőszék, zokni/pulóver/szvetter szövése".

### Task 4: NPC-k a szobákban (game.js)

**Files:** Modify `game.js`; Test `tests/smoke.test.js`.
**Interfaces — Consumes:** Tasks 1–3 (ülőhelyek, `drawDish`, `drawLoom`/szövet-rajz, elrendezések). **Produces:** `roomNpcs(r, t) -> [{x,y,a,color,seat:null|{table,side},act:'ir'|'olvas'|'eszik'|'szov'|'setal'|'valaszt'|'all'}]` tiszta, determinisztikus függvény (a ház seedje + idő; nincs `Math.random`/`Date`): a spec szerinti darabszámok/viselkedések (iskola: 3–5 diák + tanár sétál; étterem: 2–4 vendég az asztalnál + pincér; bolt: 2–3 vásárló + eladó a pultnál; iroda: 2–3; gyár: 2–3 a szövőszéken; lakóház: üres); az NPC-k által foglalt ülőhelyek átadódnak a `pickSeat`-nek (`occupiedSeats(r)`), a játékos nem ülhet rájuk; a sétálók útvonala a falakon belül, a kijáraton kívül (nem a kijárat körüli 40 px-en); nem szilárdak; rajz: `drawInterior` y-rendezéssel a játékossal együtt (`drawPerson`, név nélkül), a tevékenység látszik (írás/olvasás mozdulat, evés a tányérral, szövet növekedése a szövőszéken, vásárló kézben áruval, tanár a táblánál).
- [ ] Step 1: bukó tesztek: determinizmus (két hívás ugyanarra az (r,t)-re egyenlő); darabszám-tartományok típusonként; lakóházban 0; minden NPC a falakon belül és nem a kijáratnál; az NPC-ülők nem esnek egybe egymással és a játékos-ülőhellyel (`occupiedSeats` szerint a játékos nem ülhet rájuk); `drawInterior` minden szobatípusra NPC-kkel NaN-mentes és ≤ 4 ms (kamu ctx); idő előre haladtával a sétálók mozognak, az ülők a helyükön maradnak.
- [ ] Step 2: FAIL. Step 3: implementáld. Step 4: teljes suite + perf zöld. Step 5: commit "Játék: NPC-k az iskolában, étteremben, boltban, irodában, gyárban".

### Task 5: Dokumentáció
**Files:** Create `docs/adr/0024-ules-menu-szoves-npc.md` (ellenőrizd a sorszámot a README-ben), README sor; Modify `CHANGELOG.md` (0.23.0), `CLAUDE.md` (Szoba-interakciók/Gazdaság: oldal-helyes ülés + `pickSeat`/`seatsOf`/`placeAt`, nagyobb szobák, `MENU`/`player.meal`, `WEAVE`/`player.weave`, `earnTick` csak iroda, `roomNpcs`/`occupiedSeats`, egy-elrendezés-szabály, perf-őr). ADR: döntések (kliens-oldali, nincs hálózat/szerver, NPC-k determinisztikus tiszta függvény, szilárdság nélkül; elvetett: szerver-oldali NPC, szilárd NPC útkereséssel), korlátok (rendelés/szövés csak helyi, félkész szövés elvész, nem-lakóházi szobák nagyobbak).
- [ ] suite zöld; commit "Dokumentáció: ADR-0024, 0.23.0, CLAUDE.md".
