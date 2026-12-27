# ADR-0061: Saját boltok – a BOLTSOR üzletei, ahol a játékos a boltos

- Állapot: Elfogadva
- Dátum: 2026-12-26

## Kontextus
A felhasználó kérése: a játékos ne csak dolgozhasson, hanem saját üzletet is nyithasson. Elsőre öt félét: pizzéria, burgeres, virágbolt, állatorvos, cukrászda; elsősorban egy 7 éves kislánynak.

## Döntés
- Új háztípus: `'uzlet'` (jele BOLTSOR). A városokba öt külön ház nem fér, egy viszont minden szigeti városba: utolsóként, ÚJ házként kerül be (`addHouse('uzlet', [0, 40, 80], true)`, legfeljebb 80 px-szel a város korongján túl), így a meglévő házak és a hozzájuk kötött mentések nem változnak.
- Bent hét kis üzlet áll (négy fent, három lent) (`shops.js`, `bizLayout`). A megnyitott bolt nem házhoz, hanem a játékoshoz tartozik: minden BOLTSOR-ban ugyanaz. Az első 200 Ft, a továbbiak 500 / 900 / 1400 / 2000 / 2700 / 3500 Ft, bármilyen sorrendben.
- A pult mögött (`player.shop`) jönnek a vevők, a kérésüket kép mutatja. A menetet egyetlen tiszta függvény adja (`bizStage(o, got)`), a boltok ebben különböznek: cukrászda = szabad alkotás, állatorvos = hol fáj és mi segít, pizzéria = alap (tészta, szósz, sajt), számolás, sütés (0.55.1: a `bake` 0..1 a nyers és a sült kinézet közt vált), burgeres = sorrend, virágbolt = színek és mintasor.
- Nincs idő és nincs büntetés: rossz gombnál a jó gomb villan fel. A tanyáról hozott hozzávaló nem kötelező, de több pénz jár érte (a felár az átvételi és a bolti ár közé esik, így nem lehet vele pénzt gyártani).
- 5 / 15 / 30 szívnél új dísz kerül a boltba; az első kettőnél a rendelés is kicsit nagyobb lesz.

- **Fagyizó (0.57.0, a felhasználó kérése):** hatodik üzletként, a sor közepén. A vevők felváltva fagyit (sima vagy csokis tölcsér, 1–3 gombóc sorrendben: eper, csoki, cseresznye, vanília) és jégkrémet kérnek (banán, vanília, csoki; egy íz vagy keverve, a sorrend mindegy). Ára gombóconként 10 Ft, egy jégkrém 10 Ft (`BIZ[].pay`), felár és szintenkénti emelés nincs. A hatodik bolt megnyitása 2700 Ft. Új bolt mindig a `BIZ` végére kerül, mert a rendelések a sorszámból jönnek.

- **Állatmenhely (0.58.0, a felhasználó kérése):** hetedik üzletként. A gazdi egy állatot és egy (öt szívtől két) hozzá illő holmit kér (`BIZ_ADOPT`). Kilenc vevőnként mind a kilenc állat sorra kerül. Egyszerre négy gomb látszik, mert kilenc kép és a hosszú nevek telefonon túl kicsik lennének; a holmik gombjai közt az állathoz szintén illő, de most nem kért holmi nem szerepel (`own`, `also`), hogy ne legyen félrevezető. A kérés mondatban, ragozva is olvasható. A kapibara és a teknős az állatkert rajza (`drawZooFriend`), a kutya, a macska és a nyúl az állatorvosé.

## Következmények
- (+) Új bolthoz egy `BIZ` sor, egy ág a `bizOrder` / `bizStage`-ben és egy termékrajz kell.
- (+) Mentés: `cica.shops` és `buildProgress().shops` (bolt → szívek száma); szerverváltozás nincs.
- (−) A többi játékos nem látja és nem látogathatja a boltot.
