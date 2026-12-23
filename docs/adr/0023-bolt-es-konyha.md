# ADR-0023: Bolt kosárral és pénztárral, pénztárca, nagyobb otthon konyhával (kliens-oldali gazdaság)

- **Státusz:** Elfogadva
- **Dátum:** 2026-12-23

## Kontextus
Kérés: a boltban lehessen árut választani (kifli, tojás, croissant…), kosárba tenni, a pénztárnál
kifizetni a pénztárcából; a lakóház legyen nagyobb, konyhával (hűtő, asztal), a hűtőbe be lehessen
pakolni, ki lehessen venni, az asztalnál meg lehessen enni, és látszódjon az evés. Pénz: kis induló
összeg + az irodában/gyárban asztalnál ülve idővel fizetés. Korlát: nincs szerver-/protokoll- és
`world.js`-változás, a `WORLD_VERSION` (2) és a mentett adatok kompatibilisek maradnak, a smoke
perf-határok érvényesek. A tervet lásd: `docs/superpowers/specs/2026-12-23-bolt-konyha-design.md`.

## Döntés
- **Kliens-oldali gazdaság a `game.js`-ben:** egy tiszta, tesztelhető egység a `player`-hez kötve:
  `FOODS` (fajta → `{ price, label }`: kifli 40, tojás 60, croissant 90, répa 50, paradicsom 70,
  virsli 120, uborka 60 Ft; a nevek ≤ 12 karakteresek), `player.money` (induló `START_MONEY` = 500 Ft,
  egész, sosem negatív), `player.basket` (kosár, ≤ `BASKET_MAX` = 9 db/fajta), `player.bag` (szatyor),
  `fridges[houseSeed]` (házanként külön hűtő, ≤ `FRIDGE_MAX` = 24 db). Függvények: `basketAdd`/
  `basketRemove`/`basketTotal`, `checkout`, `fridgeStash`/`fridgePutBack`/`fridgeTake`/`useFridge`,
  `eatHeld`, `earnTick`. Az áru útja: kosár → (fizetés) szatyor → hűtő → kéz → megevett.
- **Mentés localStorage-ban, a kliens nem tölt fel haladást:** kulcsok `cica.wallet` (szám),
  `cica.bag` (fajta → db), `cica.fridge` (houseSeed → fajta → db). `loadEconomy` induláskor tisztít
  (ismert étel, pozitív egész darabszám, sérült JSON → alapérték), `saveEconomy` fizetéskor, hűtő-
  műveletkor és fizetésnél ment. A pénz, a szatyor és a hűtő az eszközön marad.
- **Bolt (`shopLayout`, egy forrás a rajznak és az `onUse`-nak):** három polc (a harmadik a pék:
  kifli, tojás, croissant), pult + kasszagép a jobb oldalon (`counter`), kosár-visszatevő zóna bal
  alul (`basketSpot`), kijárat. `E`: kijárat (≤ 40 px) → áru (≤ 40 px: egy darab a kosárba) → pult
  (≤ 56 px: `checkout`; nincs elég pénz: „Nincs elég pénz: kell N Ft”, a kosár marad; üres kosár:
  „A kosár üres”) → kosárzóna (≤ 40 px: az utoljára beszúrt fajta egy darabja visszakerül). A kosár
  `enterHouse`-ban és `leaveHouse`-ban törlődik (nincs lopás).
- **Otthon (`homeLayout`, egy forrás; a `bedroomLayout` ide delegál):** a lakóház szobája 620–720 ×
  440–520 px a ház seedjéből (`enterHouse`; a többi háztípus mérete változatlan). Szabványos arányú ágy
  (62 × 131 px), szőnyeg, nyitott szekrény polcokkal; új konyha a jobb felső sarokban: kétajtós
  `fridge`, `kitchenTable` + `chair`. `E`: kijárat (≤ 40) → ágy (testtől 16 px-en belül) → hűtő (≤ 48:
  `useFridge`) → asztal (≤ 52; *módosítva: ADR-0024 – az asztal szélétől `SIT_RANGE` = 44 px*) → szekrény-tárgy (≤ 42). `useFridge`: étel a kézben → vissza a hűtőbe;
  különben szatyorból be (fajtánként váltogatva); különben a hűtőből a kézbe (elsőre a legtöbb
  darabút, visszatétel után a következő fajtát). Tele hűtő + teli szatyor + üres kéz: „A hűtő tele
  van” üzenet, de kivesz egyet, különben sosem fogyna. Étellel a kézben a szekrény nem cseréli el az
  ételt („Előbb edd meg, vagy tedd a hűtőbe”).
- **Evés:** étellel a kézben az asztalnál `E` → `sitting = 'konyha'`, `player.eating = { t }`; az
  `EAT_TIME` = 3 mp alatt `EAT_BITES` = 3 harapás (`eatPose`: az étel a szájhoz emelkedik, kicsinyedik,
  morzsa), majd `eatHeld` és a játékos feláll (`drawEating`). Evés/alvás közben az `E` nem csinál mást.
- **Fizetés (`earnTick`, a `frame()`-ből):** iroda/gyár asztalánál ülve `EARN_EVERY` = 5 mp-enként
  `EARN_AMOUNT` = 10 Ft (*módosítva: ADR-0024 – a gyárban a szövés fizet, az időbér csak az irodában*) („+10 Ft” üzenet), különben a számláló nullázódik.
- **HUD (`drawEconomyHud`):** jobb felül „💰 N Ft”, szatyor és kosár (összeggel), középen felül a
  rövid üzenetek; a `drawInterior` is ezt hívja, így minden szobában látszik (korábban a szobák nem
  rajzoltak HUD-ot).
- **Kis képernyő:** a berendezett otthon `roomScale`-lel kicsinyítve fér ki (a koppintás is ezzel
  számol); a többi szoba 1:1.
- **Hálózat – nincs változás:** a pénz, a szatyor, a hűtő és az evés nem megy a hálózatra; a házban
  lévőt a többiek az ajtónál állva látják, így az evés csak a szobában látszik. A `hold` mező a
  meglévő módon átmegy (az ételnevek ≤ 12 karakteresek). Nincs szerver-kiadás.

## Elvetett alternatívák
- **Szerver-oldali pénztárca / haladás:** új protokoll, tárolás, csalás-védelem és szerver-kiadás
  kellene; a kliens ma sem tölt fel haladást, a localStorage elég.
- **Közös (megosztott) hűtő:** a hűtő tartalma szerver-állapot lenne (mint a letett tárgyak,
  ADR-0014): protokoll, korlátok, versengés; a cél egyszemélyes játék a saját otthonban.
- **Evés látszik a többieknek:** a házban lévő a többieknek az ajtónál áll; ehhez új hálózati mező és
  `cleanState`-változás kellene.
- **Más házak (iskola, étterem, iroda, gyár) átalakítása:** nem kérés; csak a lakóház szobája nőtt.

## Következmények
- (+) Egyetlen elrendezés-forrás szobánként (`homeLayout`, `shopLayout`): új zóna oda kerül, a rajz és
  az interakció együtt marad; nincs szerver-/világváltozás, a perf-határok érintetlenek.
- (+) A gazdasági egység `G`-n át tesztelhető (kosár, fizetés, hűtő, evés, mentés).
- (+) A kézben tartott étel mentve van (`cica.hand`), újratöltéskor nem vész el. Kint az `E` az ételt a
  szatyorba teszi vissza, nem a földre: a szerver `ITEM_NAMES` listája nem tartalmazza, a letétel
  elveszne (szerverváltozás nélkül).
- (+) A betöltött mentés korlátos (`Number.isSafeInteger`, pénz ≤ 10⁹, szatyor ≤ 99/fajta, hűtő ≤ 24,
  hűtőkulcs csak számjegy).
- (−) Két böngészőlapon az utolsó mentés nyer (nincs összefésülés).
- (−) Telefonon az otthon kicsinyítve látszik.
- (−) A kosár kilépéskor törlődik (nincs lopás, de a kosár nem vihető ki).
- (−) Pénzt csak az iroda/gyár asztalánál lehet keresni (*módosítva: ADR-0024 – a gyárban a szövés fizet*); az árak fixek.
- (−) A pénz/hűtő eszközhöz kötött: másik böngészőben/eszközön nincs meg.
- (−) Az evés csak a szobában látszik, a többiek nem látják.
