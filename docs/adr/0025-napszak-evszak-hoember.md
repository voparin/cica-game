# ADR-0025: Napszak, évszak, őszi szél, hóember, megállítható idő (kliens-oldali)

- **Státusz:** Elfogadva
- **Dátum:** 2026-12-23

## Kontextus
Kérés: változzon a napszak és az évszak; éjszaka legyenek „fenyek” (fényekként értelmezve); évszakonként
változzon a lombozat; ősszel a szél fújja a leveleket; télen lehessen hóembert építeni; a napszak- és
évszakváltást a játékos meg tudja állítani. Korlát: `server.js` változatlan, a `WORLD_VERSION` és a
mentett adatok kompatibilisek, a smoke perf-határok érvényesek. Terv:
`docs/superpowers/specs/2026-12-23-evszak-napszak-design.md`.

## Döntés
- **Ciklus a közös világórából, szerver nélkül:** `World.dayInfo(t)` → `{hour, daylight}` és
  `World.seasonInfo(t)` → `{id, name, p, next, prev, blend}` tiszta függvények a `world.js`-ben (állandók:
  `World.C.DAY_LEN` = 240 mp, `SEASON_LEN` = 480 mp, év = 1920 mp; sorrend tavasz, nyár, ősz, tél). Mivel
  mindenki ugyanabból a `worldClock()`-ból számol, mindenkinél ugyanaz az idő. Hibakereséshez a `?ido=<mp>`
  URL-paraméter a megadott időről indítja az órát (az idő onnan halad tovább).
- **Éjszaka:** `drawNight` a `drawCity` végén; nappal és házban azonnal visszatér. A fényeket (`nightLights`,
  legfeljebb `NIGHT_MAX` = 60, a levágásnál elhalványulva) egy fél felbontású (`NIGHT_SCALE`) offscreen
  rétegből `destination-out` radiális színátmenettel vágja ki a sötétítésből, majd egyetlen `drawImage`.
  Ha nincs offscreen canvas/színátmenet, tartalék: sima `fillRect` sötétítés + halvány foltok. Fények:
  városi lámpák, a házak ablakai (`houseLit`, a seedből ~60 %), a játékos, a forgalmi és más játékosok
  autójának fényszórója, a csónak lámpája. A „fenyek” kérést fényekként olvastuk.
- **Évszakos lombozat:** `treeTint(seed, t)` / `treeSway` a `drawTree`-nek (tavasz virágpöttyök, nyár
  sötétzöld, ősz sárga–piros és ritkuló lomb, tél kopasz, havas); a `blend` szerint sima átmenet. A talajra
  `snowCover(t)` (0..1) hótakaró kerül (útra és vízre nem).
- **Őszi szél:** `windInfo(t)` → `{dir, gust}` determinisztikus; `updateLeaves`/`drawLeaves` képernyő-részecskék
  (`LEAF_MAX` = 80, `FLAKE_MAX` = 120; ősszel levél, télen hópehely), a rajz a `drawNight` előtt (éjjel velük
  sötétednek). Nem mentett, nem hálózati.
- **Hóember (helyi):** télen (`seasonInfo(cycleClock()).id === 3`) gyalogosan, szabadban, üres kézzel az `E`
  a legalacsonyabb prioritású: ha semmi más (ajtó, jármű, tárgy, kézbeli szabály) nem érvényes, a játékos elé
  hóembert kezd/folytat (`canBuildSnowman`/`buildSnowman`, 3 szint). `snowmen` `[{x,y,s,year}]` a
  `cica.snowmen`-ben (≤ 40, a legrégebbi törlődik; betöltéskor validált); tavasszal `snowmanMelt` szerint
  elolvadnak, az elavultak kiesnek. Rajz: `'hoember'` típus a `buildDrawList`-ben (`drawSnowman`);
  akadály: `collectObstacles`/`isBlocked` (útkereső kikerüli), `collideSnowmen` (gyalogos kitolás), `SNOWMAN_R` = 14.
- **Az idő megállítása (helyi):** `T` billentyű (házban is) vagy érintős HUD-gomb (`timeButton`, csak szabadban);
  `toggleTimeFreeze`, mentés `cica.idofagy` `{frozen,t,off}`. A `cycleClock()` megállítva `frozenT`, különben
  `worldClock() + cycleOffset` – feloldáskor ugrás nélkül folytatódik. Csak a napszak/évszak fogyasztói
  használják (sötétítés, ablakfény, HUD, hótakaró, lombszín, részecskék évszaka, ringás évszaka, hóember); a
  `worldClock()`-on maradnak a lámpák, átkelő állatok, forgalom és a szél. A HUD szünet-jelet mutat. A `?ido=`
  munkamenet nem olvassa/írja a mentést (a hóember-mentést sem).
  **Ismert korlát:** az első megállítás+feloldás után a `cycleOffset` tartósan tárolódik, így az adott játékos
  napszaka/évszaka eltolva marad a többiekétől, amíg a localStorage-t nem törlik (egy későbbi „újraszinkron”
  művelet visszaállíthatja).
- **Perf-őr:** a smoke teszt a `drawCity` 4K kimenetét éjjel és mind a négy évszakban méri (kamu ctx),
  a nappal a réteg kimarad (nulla költség); az éjszakai fények számát `NIGHT_MAX` korlátozza.
- **Hálózat – nincs változás:** nincs szerver-kiadás, nincs új hálózati mező.

## Elvetett alternatívák
- **Szerver-oldali közös hóember:** protokoll, tárolás, ráta-korlát és szerver-kiadás kellene; a hóember
  helyi élmény marad.
- **Valós dátum-alapú évszak:** túl lassú (egy évszak 3 hónap), nem kipróbálható; a gyorsított világóra jó.
- **Közvetlen `globalCompositeOperation`-os fénykörök a képernyőn (réteg nélkül):** minden fényhez külön
  teljes képernyős művelet; az offscreen réteg egy rajzolás.
- **A megállítás a `worldClock()`-ot fagyasztja:** a lámpák, állatok és forgalom is megállnának.

## Következmények
- (+) Szerver-, világ- és protokollváltozás nélkül, determinisztikusan működik; tiszta függvényekkel tesztelhető.
- (+) A cikluskód egy órán (`cycleClock`) át megy, így a megállítás egy helyen kapcsol.
- (−) A hóemberek és a megállítás csak helyiek: a többiek nem látják a hóembert, és nem állnak meg.
- (−) Nincs időjárás (eső, köd); a házak belső szobái nem változnak napszakkal/évszakkal.
- (−) A szél megállított időben is fúj (csak az évszak áll).
- (−) Az érintős megállító gomb csak szabadban él (házban a `T` billentyű); érintésen házban nincs.
- (−) Valódi telefonon a teljesítmény nincs kimérve (csak kamu ctx-szel és headless Chrome-mal ellenőrzött).
- (−) A fények nem vetnek árnyékot (elöl álló tárgyakra is rávetülnek); a játékos névfelirata havas talajon nappal nehezen olvasható.
