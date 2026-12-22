# Települések speciális házai, lányos autótípusok, szabálykövető forgalom – terv

## Cél és miért (a felhasználó szavai szerint)
1. „minden településen legalább 3 vagy több speciális ház legyen" (ma 313 településből 116-on 0, 112-n 1 van; a települések kicsik).
2. „az autók legyenek különböző típusúak, de mindegyik lányos".
3. „legyenek olyan autók is, amik mennek csak úgy az úton, betartva a szabályokat"; a felhasználó válasza a kérdésre: **„legyenek tömörek"** (az útjukban nem lehet átmenni; beszállni nem lehet beléjük).

## Nem cél
Beszállás a forgalmi autókba; közös (hálózati) forgalom-szinkron; kanyarodás/elágazás-választás; a forgalmi autók mentése; játékos-sebzés.

## Megközelítések
- **Forgalom, A (választott):** kliens-oldali, állapotos szimuláció a játékos körüli látótérben, külön `traffic.js` (tiszta függvények/állapot, Node-ban tesztelhető, a `world.js` mintájára globális `Traffic` + `module.exports`). Az autók a látótér szélén jelennek meg, az úton mennek, kívül eltűnnek. A szabályok (lámpa, állat, előttük álló) egyszerű lekérdezések a `World`-ből.
- B (elvetve): zárt képletű, idő-paraméteres pozíció (mint az állatoknál) – a lámpánál való várakozás miatt a pozíció nem zárt alakú, és a közös láthatóság nem cél.
- Autótípusok: a `World.vehicleSlotsIn` minden `auto` járműve kap egy `model` mezőt a seedből (öt modell, pasztell színek); a modell átmegy a hálózaton is (új `model` mező a `netState`-ben és a szerver `cleanState`-jében – **szervert is kell frissíteni**).
- Speciális házak: a háztípus-kiosztás városonként garantálja, hogy legalább 3 speciális ház van (ha a városnak ≥ 3 háza van; kevesebb háznál mind speciális), a típusok közt szórva.

## Autótípusok (mind lányos)
Öt karosszéria: kabrió (a mai), kerek „bogár", kupé, kisbusz, limuzin; pasztell színek (rózsaszín, levendula, menta, barack, babakék, + néhány élénk rózsaszín); mindegyik dísszel: szív-matrica az oldalon, masni vagy virág a motorháztetőn, csillogó kerékagy, rózsaszín/fehér ülés. Az ütközési test (`VEH_BODY.auto`) marad, a modellek ezen belül maradnak. A ló és a mentett/hálózati járműadatok visszafelé kompatibilisek (hiányzó `model` → kabrió).

## Forgalom – szabályok
- A `kind:'ut'` (országút) és a `kind:'utca'` (városi utca) polyline-jain mennek; haladási irányuk jobb oldalán (sáv-eltolás kb. `w/4`), a jobbkéz-konvenció a tábláknál (`uy, −ux`).
- Sebesség: városon belül kisebb (a „30" tábla szellemében), országúton nagyobb; mindkettő a játékos autójának csúcssebessége alatt, hogy lehessen előzni.
- Megáll a lámpánál a megállóvonal előtt (a `World.lightsIn` / `lightState`, tengely szerint ew/ns), pirosnál és sárgánál (ha még meg tud állni), zöldnél megy.
- Lassít/megáll az átkelő állat előtt (`World.crossingsIn`/`crossingAnimal`), az előtte lévő jármű (forgalmi vagy játékos) mögött tartja a követési távolságot, megáll a gyalogos játékos előtt az úton.
- Az út végén vagy a látótéren kívül eltűnik; a sűrűség korlátos (néhány autó a nézetben, összesen ≤ ~14 aktív autó), a spawn determinisztikus (seedből + számlálóból), a képernyőn kívül.
- Tömör: játékos-jármű ütközésnél mindkettő lassul (a játékosé ×0,4 + `camShake` mint az állatoknál), szétlökődnek; a forgalmi autó 1–2 mp-re megáll, aztán megy tovább. Gyalogosan nem lehet átmenni rajtuk (kitolás); sebzés nincs. Nem akadály az útkeresőben (mozognak), a lámpa/állatok szabályai változatlanok.

## Megkötések
- Teljesítmény: a smoke tesztek határai (≤ 6 ms, 4K ≤ 10 ms; a drawCity őr ≤ 30 ms) érvényben.
- `world.js`-ben nincs `Math.random`/`Date`; a `traffic.js` determinisztikus a bemenetekből (az idő paraméter, a véletlen seedelt hash).
- A `World` objektumai megosztottak: nem módosítjuk.
- A forgalom a rajzlistába kerül (`'car'` típusú elemek `model`-lel), helyes takarással.
- Hálózat: új `model` mező a `netState`-ben és a szerver `cleanState`-ben is (különben kiszűri).

## A felépítőre hagyva
Pontos sebességek, távolságok, rajzméretek és színkódok a fentiek szellemében; a világ-szintű helyzetek a meglévő tesztstílus szerint.
