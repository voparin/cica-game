# Napszak, évszak, őszi szél, hóember – terv

## Cél (a felhasználó szavaival)
„változzon a napszak és az évszak is, éjszaka vannak fények [a kérésben „fenyek”; fényként értelmezve], évszakonként változik a lombozat, ősszel a leveleket fújja a szél, télen lehessen hóembert építeni.”

## Nem cél
Szerver-/hálózati változás (a ciklus a közös óra függvénye, így mindenkinél ugyanaz, szerver nélkül); a belső szobák (ház belseje) napszak/évszak szerinti változása; időjárás (eső, köd); hóember megosztása a többi játékossal (helyi); hóemberek ütközése járművekkel/forgalommal; fenyőfák (a „fenyek” = fények ruling, lásd a naplót).

## Ciklus (a világ órájából, `worldClock()` – determinisztikus, mindenki ugyanazt látja)
- Egy nap `DAY_LEN = 240` mp; egy évszak `SEASON_LEN = 480` mp (2 nap); egy év 1920 mp. Sorrend: tavasz, nyár, ősz, tél.
- `World.dayInfo(t) -> {hour:0..24, daylight:0..1}`: éjszaka 21–5 h `daylight 0`, nappal 8–18 h `1`, hajnal 5–8 és alkonyat 18–21 sima átmenet.
- `World.seasonInfo(t) -> {id:0..3, name:'tavasz'|'nyar'|'osz'|'tel', p:0..1, next:id, blend:0..1}`: `blend` az évszakváltás előtti/utáni sima átmenet (az évszak utolsó/első ~12 %-ában), a lombszín és a hótakaró ezzel simán vált.
- Tiszta függvények a `world.js`-ben (a `lightState` mintájára, időparaméteres, nincs `Date`/`Math.random`); a `game.js` a `worldClock()`-ot adja át. Hibakereséshez a játék URL-paramétere `?ido=<mp>` felülírja a világ órát (a helyi kipróbáláshoz).

## Látvány
- **Éjszaka:** az egész világ besötétedik (kékes sötétítés a `daylight` szerint; hajnal/alkonyat átmenet). Fények fénykörrel: városi utcai/közlekedési lámpák, a házak ablakai világítanak (a lakóházaké és boltoké stb.), a játékos és a forgalmi autók fényszórója (előre fénykúp), a csónak lámpája. A fénykörök a sötétítésből „kivágott” lágy kör (offscreen réteg, `destination-out` radiális színátmenettel), így a teljesítmény-őr (frame ≤ 6 ms, drawCity 4K ≤ 30 ms) kamu ctx-szel is teljesül; nappal a réteg kimarad (nulla költség).
- **Lombozat évszakonként** (`drawTree`, `treesIn` változatlan): tavasz világoszöld + rózsaszín virágpöttyök; nyár sötétzöld; ősz sárga/narancs/piros (fánként a seedből eltérő) és ritkuló lomb; tél kopasz ág, hóval a koronán/ágakon, a talaj `drawGround` fehéres hótakaróval (az úton nincs hó, a víz változatlan). Átmenet a `blend` szerint.
- **Őszi szél:** ősszel (és a tél eleji `blend`-ben) szélirány + széllökések (a világórából, determinisztikus), a képernyő felett sodródó falevél-részecskék (≤ 80, színük az őszi lombszín), a fák koronája kissé hajlik/ringat; részecskék csak a képernyőn, nem mentett, nem hálózati.
- **Tél:** hópelyhek (≤ 120 kis részecske), hótakaró, jégzörej nincs.
- **HUD:** kis jelzés a sarokban (nap/hold + évszak-ikon és név); a `?ido=` paraméterrel is jól látszik.

## Hóember télen
- Gyalogosan (nem járműben, nem házban, nem vízben, nem úton), télen a szabadban az `E`: ha semmi más nincs közel (ajtó, jármű, tárgy), a játékos elé hóembert kezd építeni: 3 szint (nagy gömb, közepes gömb, fej + sárgarépa-orr + szén-szem + kalap); minden `E` egy szintet épít (~0,6 mp animáció), a harmadik után kész. Befejezetlen hóember mellett az `E` folytatja. Max. 40 hóember; legközelebbi felülírása nincs (a 41. építésnél a legrégebbi eltűnik).
- Helyi állapot (localStorage `cica.snowmen`: `[{x,y,s,year}]`; betöltéskor csak az aktuális év téli hóemberei érvényesek – tavasszal elolvadnak: elfogynak a `blend` alatt). Rajz a rajzlistában (`'hoember'` típus), kör alakú kis akadály (r ≈ 14) a `collectObstacles`/`isBlocked`-ban; a forgalom/hálózat nem tud róluk. Mások nem látják (ismert korlát).
- Kéz üres vagy étel/tárgy a kézben: az `E` kézbeli-tárgy szabálya marad (letesz/visszatesz), hóember csak üres kézzel épül.

## Idő megállítása
A játékos megállíthatja a nap- és évszakváltást (billentyű `T`, érintős HUD-gomb): a ciklus órája (`cycleClock`) befagy, a lámpák/állatok/forgalom a valódi világórán mennek tovább; feloldáskor ugrás nélkül folytatódik. Helyi, mentett (`cica.idofagy`), a többi játékost nem érinti.

## Megkötések
`server.js` változatlan; `world.js` csak új tiszta függvényekkel bővül (tesztelt, `tests/world.test.js`); a meglévő tesztek, perf-őrök zöldek; minden újonnan rajzolt világ-elem a `buildDrawList`-en át megy (hóember); nincs `Math.random`/`Date` a világ-függvényekben; a kamu ctx-nek elég a már használt API (a tesztkörnyezet bővíthető, de a `destination-out`/offscreen canvas hiányát a kód tűrje: ha nincs, egyszerű félátlátszó sötétítés + fénykör `lighter` nélkül).
