# Nyitott kérdések és ötletek

Ide kerül, ami a beszélgetésekben felmerült, de még nincs eldöntve vagy megcsinálva (hogy ne vesszen el). Ha eldőlt: törölni innen, és az ADR-be / a változásnaplóba kerül.

## Nyitott

- **Busz/vonat mint forgalmi akadály:** a forgalmi autók és a parkolók átfedik a buszt a városi úton (kozmetikai). A `trafficObstacles`-be kellene venni; a felhasználó még nem értette, mit jelent – elmagyarázandó.
- **Szigeti pálmák, buszmegálló-oszlop, vasútállomás-épület szilárdsága:** nem akadály (a játékos átmegy rajtuk).
- **Állandó, az egész szigeten körbejáró forgalom:** most a forgalom a játékos körül születik/szűnik meg (ADR-0042). Az igazi „körbejárható úthálózat” menetrend-szerű (az idő tiszta függvénye) autókkal oldható meg, mint a busz.
- **További táblák/lámpák:** körforgalom (külön ADR: a főcsomópontok geometriája, forgalom, útkereső), vészvillogó sárga lámpa, villogó sebességmérő. (Az iskola-zóna, kanyar-nyilak, STOP/főút kész: ADR-0043.)
- **Szerver:** halott PvP-kód a `server.js`-ben (`combatHit`, `HIT_*`); a hálózati újrakapcsolás 20 próba után végleg feladja.
- **Fiók-szinkron:** bejelentkezéskor az `applyEconomy` eldobja a kézből a nem étel tárgyat.
- **Lehetséges tételek:** FÜRDŐRUHA mint vásárolható ruha; ⭐/🎖 számláló a HUD-on; a vízibicikli a többieknek evezős csónaknak látszik; több otthoni bútorhely (most 6).

## Eldöntve (2026-12-25)

- A „Tanya” felirat a tanya-szobában marad (elrendezés volt a kérdés).
- A strand mérete jó, nem kell nagyobb.

## Refaktor (szerkezeti elemzés, 2026-12-25; a felhasználó jóváhagyta)
Kész: a kikapcsolt kinti udvar kódja törölve (ADR-0044). Sorrend – kis lépések, viselkedés-megőrzően, minden lépés előtt/után mind a tesztek:
1. Alapok: félrevezető szakaszfejlécek és elavult kommentek javítása (a `game.js` 2–4. sora, „NPC-k a szobákban” = szoba- és panelrajzok, „Keréknyom a mezőn” = házrajz/tábla/lámpa), a halott `drawPlayer` / `transitVeh` törlése, a duplikált `G` kulcsok (`closeMap`, `cleanOutfit`, `drawItem`, `drawSign`, `keys`, `movedVehicles`, `openMap`, `wear`, `worldClock`).
2. Teszt-infrastruktúra: `loadGame()` segéd a smoke tesztben (a `<script>` sorrendből összefűz + egy `eval`), `tests/load-order.test.js`, a `G` kulcsok pillanatképe.
3. A `G` export szétszedése csak tesztben töltődő fájlba; a 76 nem használt név törlése.
4. Modulok kivágása (egy-egy commit): `transit`, `map`, `sprites`, `render-fx`, majd `net`, `nav`, `vehicles`, végül a szoba/panelrajzok és a menü.
5. Csak a szétvágás után, külön kiadásban: menü-táblázat (`PANELS`), mentés-regisztráció (`persist`), az `onUse` (137 sor) szétszedése.
Nem nyúlunk: `world.js`, `traffic.js`, `server.js`, a `*Layout`-minta. A `world.test.js` ~56 s – profilozni érdemes.
