# ADR-0061: Saját boltok – a BOLTSOR üzletei, ahol a játékos a boltos

- Állapot: Elfogadva
- Dátum: 2026-12-26

## Kontextus
A felhasználó kérése: a játékos ne csak dolgozhasson, hanem saját üzletet is nyithasson. Elsőre öt félét: pizzéria, burgeres, virágbolt, állatorvos, cukrászda; elsősorban egy 7 éves kislánynak.

## Döntés
- Új háztípus: `'uzlet'` (jele BOLTSOR). A városokba öt külön ház nem fér, egy viszont minden szigeti városba: utolsóként, ÚJ házként kerül be (`addHouse('uzlet', [0, 40, 80], true)`, legfeljebb 80 px-szel a város korongján túl), így a meglévő házak és a hozzájuk kötött mentések nem változnak.
- Bent tizenegy kis üzlet áll (hat fent, öt lent) (`shops.js`, `bizLayout`). A megnyitott bolt nem házhoz, hanem a játékoshoz tartozik: minden BOLTSOR-ban ugyanaz. Az első 200 Ft, a továbbiak 500 / 900 / 1400 / 2000 / 2700 / 3500 / 4500 / 5500 / 6500 / 7500 Ft, bármilyen sorrendben.
- A pult mögött (`player.shop`) jönnek a vevők, a kérésüket kép mutatja. A menetet egyetlen tiszta függvény adja (`bizStage(o, got)`), a boltok ebben különböznek: cukrászda = szabad alkotás, állatorvos = hol fáj és mi segít, pizzéria = alap (tészta, szósz, sajt), számolás, sütés (0.55.1: a `bake` 0..1 a nyers és a sült kinézet közt vált), burgeres = sorrend, virágbolt = színek és mintasor.
- Nincs idő és nincs büntetés: rossz gombnál a jó gomb villan fel. A tanyáról hozott hozzávaló nem kötelező, de több pénz jár érte (a felár az átvételi és a bolti ár közé esik, így nem lehet vele pénzt gyártani).
- 5 / 15 / 30 szívnél új dísz kerül a boltba; az első kettőnél a rendelés is kicsit nagyobb lesz.

- **Fagyizó (0.57.0, a felhasználó kérése):** hatodik üzletként, a sor közepén. A vevők felváltva fagyit (sima vagy csokis tölcsér, 1–3 gombóc sorrendben: eper, csoki, cseresznye, vanília) és jégkrémet kérnek (banán, vanília, csoki; egy íz vagy keverve, a sorrend mindegy). Ára gombóconként 10 Ft, egy jégkrém 10 Ft (`BIZ[].pay`), felár és szintenkénti emelés nincs. A hatodik bolt megnyitása 2700 Ft. Új bolt mindig a `BIZ` végére kerül, mert a rendelések a sorszámból jönnek.

- **Állatmenhely (0.58.0, a felhasználó kérése):** hetedik üzletként. A gazdi egy állatot és egy (öt szívtől két) hozzá illő holmit kér (`BIZ_ADOPT`). Kilenc vevőnként mind a kilenc állat sorra kerül. Egyszerre négy gomb látszik, mert kilenc kép és a hosszú nevek telefonon túl kicsik lennének; a holmik gombjai közt az állathoz szintén illő, de most nem kért holmi nem szerepel (`own`, `also`), hogy ne legyen félrevezető. A kérés mondatban, ragozva is olvasható. A kapibara és a teknős az állatkert rajza (`drawZooFriend`), a kutya, a macska és a nyúl az állatorvosé.

- **Fodrászat (0.59.0, a felhasználó kérése):** nyolcadik üzletként, külön fájlban (`hair.js`). Hat szolgáltatás (`HAIR_SVC`), mindegyik szerszámok sora. A szerszám kiválasztása után a játékos maga viszi végig a vendég fején, a kijelölt pontokon (`HAIR_SPOTS`); a húzás teljes útja számít, ezért gyors mozdulatnál sem marad ki pont. A `got` sorban minden szerszám után egy `KESZ` áll, így a menetet továbbra is a tiszta `bizStage` adja. Munka közben nincs gomb, az `E` nem lép ki, a KI él. Elrontani nem lehet, idő nincs. Érintésnél egy ujj viszi a szerszámot, a másik (telefont tartó) ujj nem számít. A gombok közt nem szerepel olyan szerszám, amelyik később jön sorra.

- **Játszóház (0.60.0, a felhasználó kérése):** kilencedik üzletként, külön fájlban (`playhouse.js`). Itt nem rendelés van, hanem egy futó délután (`playRoom`): érkezés, játék, hazamenetel. Háromnál kevesebb gyerek magában játszik a pult mellett; a harmadiknál a játékos a terembe kerül, és gondozóként járkál (koppintás, nyilak, `E`). Szintenként eggyel több gyerek jön (legfeljebb öt). A piros kör addig vár, amíg oda nem ér valaki: nincs idő és nincs baleset. A szülők csak akkor jönnek, ha letelt az idő (`PLAY_T`), és már mindenkinek segített. Gyerekenként 100 Ft és egy szív jár, hazamenetelkor. Az állapot nem mentett; kilépéskor megáll, visszatérve folytatódik.

- **Orvosi rendelő (0.61.0, a felhasználó kérése):** tizedik üzletként, külön fájlban (`clinic.js`). Tizennégy panasz (`CLINIC`), tizennégy betegenként mind sorra kerül. A menet: lázmérés mindenkinél, vérvétel csak a panasztól függően (has, hányás, láz, fej), vizsgálat, döntés, a végén matrica. A lázmérő és a vérvétel egyedüli gomb, hogy egy észszerű vizsgálat ne számítson rossznak; a `no` lista ugyanezért kizárja a szintén észszerű eszközöket. Karnál, lábnál és bokánál a röntgenkép mutatja, eltört-e a csont, és a játékos dönt: gipsz vagy kötés; a szöveg nem árulja el. A gipsz színe szabadon választható (fehér is). Az eszközt a fodrászat vezetésével (`hairWork`, `hairTo`) kell a beteghez vinni. Betegenként fix 80 Ft (`pay`).

## Következmények
- (+) Új bolthoz egy `BIZ` sor, egy ág a `bizOrder` / `bizStage`-ben és egy termékrajz kell.
- (+) Mentés: `cica.shops` és `buildProgress().shops` (bolt → szívek száma); szerverváltozás nincs.
- (−) A többi játékos nem látja és nem látogathatja a boltot.

## Kiegészítés: FABRIKA (0.63.0)

A tizenegyedik üzlet két folyamatból áll, a műhely saját idejével, nem a játék órájával (egy játékbeli nap csak 4 perc). Reggel: ünnep → forma → fűrész → csiszoló → szín → (ecset) → polc. Délután: a vevő egy formát kér a polcról, minden negyedik vevő olyat, ami nincs ott, azt a játékos helyben elkészíti. Három darabtól a játékos nyit a NYITÁS gombbal; ha elfogyott a polc, új reggel jön. Ára darabonként 100 Ft. A polc a `cica.shops` és a `buildProgress().shops` `polc` mezőjében mentődik (`packBiz`/`cleanFab`), a régi mentések változatlanul jók. A szerszámot itt is a hair.js vezetése viszi (`fabSpots`). A készítés reggel nem ad szívet, csak az eladás.
