# ADR-0024: Oldal-helyes ülés, étterem-menü, szövés a gyárban, NPC-k a szobákban (kliens-oldali)

- **Státusz:** Elfogadva
- **Dátum:** 2026-12-23

## Kontextus
Kérés: leülésnél ne az asztal túloldalára üljünk, ha mellette állunk; az asztalok legyenek nagyobbak
(az étteremben férjen el rajta minden); az étteremben menüről lehessen rendelni, és az étel jelenjen meg
az asztalon; mindenhol legyenek többen (iskola, étterem, bolt…) és csinálják a dolgukat; a gyárban szövés
legyen (zokni, pulóver, szvetter – módosítva: ADR-0028), és szövés közben le lehessen ülni. Korlát: `server.js`/`world.js`
változatlan, a `WORLD_VERSION` és a mentett adatok kompatibilisek, a smoke perf-határok érvényesek. Terv:
`docs/superpowers/specs/2026-12-23-ules-etterem-szoves-design.md`.

## Döntés
- **Oldal-helyes ülés (egy forrás):** `seatsOf(t)` négy helyet ad (É/D/Ny/K, az asztal szélétől
  `SEAT_GAP` = 20 px). `pickSeat(tables, rw, rh, px, py, occupied)` a játékoshoz legközelebbi **szabad**
  helyet választja azoknál az asztaloknál, amelyek SZÉLE `SIT_RANGE` = 44 px-en belül van (`edgeDist`, nem
  a közép); a `SEAT_APART` = 22 px-nél közelebbi helyek nem együtt foglalhatók; falba lógó hely nem
  választható; nincs szabad hely → „Foglalt”. Leüléskor `player.seat`, a játékos az ülőhelyre kerül
  (`ix/iy`), felálláskor onnan indul. `placeAt(t, side, hw, hh)` az asztalon belüli, a játékos oldali
  helyet adja a tételeknek. Az `occupiedSeats(r)` az NPC-k helyeit adja (a `r.occupied` felülírja, tesztre).
- **Nagyobb asztalok, szobák:** pad 76×40, étterem 112×64 (2 oszlop, ha `rw < 600`, különben 3; 4 vagy 6
  asztal), iroda 104×56, szövőszék 110×70, konyhaasztal 130×73. A nem-lakóházi szobák 520–640 × 380–480
  px (`enterHouse`); a `roomScale(r)` minden szobát kicsinyít, ha nem fér (a koppintás ezzel számol).
- **Étterem-menü:** `MENU` (6 tétel, ár/felirat), `player.meal = { sel, dishes, eating }`. `orderDish`
  levonja az árat (kevés pénz → üzenet, nincs rendelés); a tétel `ORDER_TIME` = 2,5 mp múlva kész (addig
  félig átlátszó), legfeljebb `MENU_MAX` = 4 tétel („Tele az asztal”). `eatDish` a legrégebbit eszi meg
  (`EAT_TIME` 3 mp, `eatPose`). Rajz: `drawDish`/`drawDishes`/`drawPlace` (a `drawMeal` megszűnt, lásd ADR-0010).
  A `standUp()` törli az állapotot (belépés/kilépés/felállás), maradék után nincs visszatérítés.
- **Gyár – szövés** *(módosítva: [ADR-0028](0028-gyarfajtak.md): a `WEAVE` helyett `PRODUCTS`, három gyárfajta, a szvetter kiesett, új `drawLoom` szignatúra)*: `WEAVE` (zokni 12 s +30 Ft, pulóver 24 s +70, szvetter 30 s +90), `player.weave =
  { sel, kind, t }`, `startWeave` (egyszerre egy), `weaveTick` (kész: pénz + `saveEconomy` + üzenet). A
  `drawLoom(cx, cy, w, h, kind, p, tm)` rajzolja a gépet és a növő szövetet (a játékosnak és az NPC-nek is).
  `earnTick` csak az irodában fizet; a gyárban a szövés fizet.
- **Közös menüvezérlés:** `menuKind` (`'etterem'`/`'gyar'`/null), `menuActive`, `menuNav` (±1, körbeér),
  `menuConfirm`, `menuLayout`, `menuTap` – a billentyű (fel/le nyíl), az `onUse` és a `handleTap` ugyanazt
  hívja. Étteremben/gyárban ülve az `E` a kijelölt sort erősíti meg, a „Felállok” sor áll fel; az
  iskolában, irodában és otthon az `E` feláll.
- **NPC-k:** `roomNpcs(r, t)` tiszta függvény (ház seed + idő, nincs `Math.random`): iskola 3–5 diák +
  tanár, étterem 2–4 vendég (esznek) + pincér, bolt 2–3 vásárló + eladó (`shopLayout.cashier`; a bolt
  elrendezése a szobamagassággal széthúzódik), iroda/gyár 2–3 dolgozó (a gyárban szövik a darabjukat);
  lakóházban nincs. Séta: `patrolAt` (45 px/s). Rajz: előbb az asztalok holmija, utána minden szereplő
  y szerint. Az NPC-k ülőhelyét a `occupiedSeats` foglalja le a játékos elől.
- **Egy elrendezés-forrás:** a rajz, az `onUse`, a koppintás, az NPC-k és az ülés is ugyanabból a
  `schoolLayout`/`restaurantLayout`/`workLayout`/`shopLayout`/`homeLayout` + `roomTables` függvényből olvas.
- **Perf-őr:** a smoke teszt a `drawInterior`-t NPC-kkel egy teljes szobára ≤ 4 ms-ra őrzi (kamu ctx).
- **Hálózat – nincs változás:** a házban lévőt a többiek az ajtónál látják; NPC-k, rendelés, szövés helyi.
  Nincs új mentett adat (a pénz a meglévő `cica.wallet`), nincs szerver-kiadás.

## Elvetett alternatívák
- **Szerver-oldali NPC-k / közös rendelés:** protokoll, tárolás, szerver-kiadás és szinkron kellene; a
  szobák helyi élmények, az NPC-k determinisztikusak, így nem is kell őket szinkronizálni.
- **Szilárd NPC-k útkereséssel:** ütközés és útkeresés a szobában (kijárat elzárása, beragadás) – nagy
  költség a látványért; az NPC-k nem akadályok, az ülőhelyüket viszont lefoglalják.
- **Az ülőhely a közép szerint:** a nagy asztalnál a túloldalra ültetett; a SZÉLtől mért távolság és a
  legközelebbi szabad hely természetes.

## Következmények
- (+) Egy forrásból jön minden koordináta; új asztal/bútor oda kerül, a rajz, az `onUse` és az NPC együtt marad.
- (+) A menüvezérlés egy helyen van, a billentyű és az érintés azonos viselkedésű; nincs szerver-/világváltozás.
- (+) Az NPC-k tiszta, determinisztikus függvényből jönnek, kamu ctx-szel tesztelhetők.
- (−) Az NPC-k, a rendelések és a szövés csak helyiek: a többiek az ajtónál állva látják a játékost.
- (−) A félkész szövött darab felálláskor elvész (üzenettel); a kész darab csak fizet, nem tárolódik.
- (−) Az NPC-k nem szilárdak: a játékos és a sétálók képileg átfedhetik egymást.
- (−) A szövőszéket ketten is használhatjátok (NPC + játékos, két fél gép).
- (−) Ülve a menüpanel (bal oldalt, 8–238 px) mellé a szoba kicsinyítve a jobb sávba tolódik (`roomView`), így nem takar; kis fekvő telefonon (568×320) a szoba ≈ 0,45× méretű.
- (−) Leüléskor a játékos az ülőhelyre ugrik (nem sétál oda).
- (−) A nem-lakóházi szobák nagyobbak, kis képernyőn kicsinyítve látszanak.
