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
