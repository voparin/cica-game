# Csónak a tóban – terv

## Cél (a felhasználó szavaival)
„a tóban legyen csónak, amire fel lehet szállni és lehet vele menni a tóban"; a felhasználó döntése: **a csónak mindig a vízben marad** (nem köthet ki a parton, nem vihető szárazföldre).

## Nem cél
Szárazföldi használat; vitorla/motor; hajózó forgalom; halászat; a csónak mentése a szerveren; vízi akadályok (a tavak közt nincs átjárás, ha nincs közös víz).

## Megközelítés
Új járműfajta `kind:'csonak'` a meglévő `auto`/`lo` mellett (egy forrás: a `world.js` tó-kör uniója a víz). A csónakok a `world.js`-ben, determinisztikusan a tavakban jelennek meg (nincs `Math.random`), a `game.js` kezeli a beszállást, a mozgást és a rajzot. A hálózaton a `kind` mező már átmegy (a `cleanState` szabad szöveget enged ≤ 12 karakterig: `'csonak'` 6) – szerverváltozás nem kell; a régi kliens a csónakot autónak rajzolná, ez elfogadott.

## Szabályok
- **Elhelyezés:** minden tóban 1–2 csónak (a tó méretétől függően), a víz szélétől ~60–110 px-re belül, a part közelében, hogy a partról az `E` hatótávolságán belül legyen; tóhoz tartozó kör-unió: `World.circlesIn(...).filter(kind==='to')` (a nagy kör + a kisebb társak); nem lóghat a víz szélén kívülre, és nem lehet másik csónakhoz közelebb ~150 px-nél. Azonosító `b_<tó-azonosító>_<i>`.
- **Beszállás:** `E` a csónak közelében (a meglévő `vehicleReach`/beszállási szabály szerint, a part felől is elérhető). Beszálláskor a játékos a csónakon ül (`player.riding` kind `'csonak'`).
- **Mozgás:** a meglévő jármű-vezérlés (fel/le gyorsít-fékez, bal/jobb forgat), de a csúcssebesség az autóé kb. harmada; a csónak **csak a vízben** mehet: egy pont „vízben van", ha benne van legalább egy tó-körben (a csónak testének közepe, kis margóval); ha a következő lépés kivinne a vízből, a mozgás az utolsó vízbeli pontra csúszik (a partnál megáll/végigcsúszik, nem pattan vissza hirtelen), a sebesség lecsökken. Fákkal/házakkal/hegyekkel nem ütközik (a víz közelében nincs ilyen), a többi járművel igen, mint eddig.
- **Kiszállás:** `E`: ha van a part legközelebbi szabad szárazföldi pontja (nem tóba, nem hegybe, nem házba/fába), amely a csónak testétől a beszállási távolságnál (120 px) legalább 10 px-szel közelebb van – így a kiszállás után mindig újra fel lehet szállni (a víz szélétől kb. 100–125 px, iránytól függően) –, a játékos oda kerül (nem tóba, nem hegybe, nem házba/fába; ha nincs ilyen, nem engedi); különben szöveges jelzés („Menj a partra a kiszálláshoz"), a játékos a csónakban marad. Kiszállás után a csónak a vízben marad ott, ahol van (mentés: mint a többi mozgatott járműnél, a `movedVehicles`/localStorage mechanizmussal; a világ-formula helyére tér vissza, ha nem mozgatták).
- **Rajz:** kis fa evezős csónak (lapos izometrikus test a vízen, két evező, ülőpad), lágy ringás (determinisztikus az időből), víz-hullám/nyom a menetirányban mozgáskor, árnyék helyett halvány vízgyűrű; a játékos ül benne (a lóhoz/autóhoz hasonlóan). A távoli játékos csónakja ugyanígy rajzolódik (`kind:'csonak'`).
- **Hálózat:** `netState` járműben `car:true`, `kind:'csonak'`; a hosszt/szélességet (`len`/`wid`) a csónak teste adja (kisebb, mint az autó).
- **Útkereső/koppintás:** a koppintásos célhoz a csónak is a vízben keres útvonalat; egyszerűsítés: a koppintás célja a víz-határra vágódik, vagy – ha a cél szárazföld – a legközelebbi vízbeli pont (nem kell A*).
- Teljesítmény: a smoke perf-határok érvényben (≤ 6 ms / 4K ≤ 10 ms / drawCity 4K ≤ 30 ms); a csónakok csak a nézetben lévő tavakból gyűlnek ki (mint a parkoló járművek).

## Megkötések
`world.js`-ben nincs `Math.random`/`Date`, a megosztott objektumokat nem módosítjuk; a világ-invariánsok tesztjei zöldek; a `VEH_BODY` kap egy `csonak` bejegyzést; régi mentett `movedVehicles` kompatibilis; a `WORLD_VERSION` nem változik.
