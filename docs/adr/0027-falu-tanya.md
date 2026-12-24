# ADR-0027: Falvak, tanya (vetés, öntözés, aratás, állatok) és eladás a boltban

- **Státusz:** Elfogadva; a szoba-alapú tanya részben felváltva: [ADR-0030](0030-tanyaudvar.md)
- **Dátum:** 2026-12-24

## Kontextus
Kérés: a térkép legyen változatosabb – legyenek falvak, ahol lehet pénzt keresni: vetni, aratni, állatot tartani és
etetni, a termést eladni a boltban. A játékos 7 éves: olvasás/számolás gyakorlása is kell (nagybetűs szavak, nagy
számok), büntetés nélkül. Szerverváltozás nincs; a gazdaság kliens-oldali (ADR-0023), a fiók-szinkron a
meglévő `progress` blobon megy (ADR-0026, ≤ 50 000 karakter).

## Döntés
**A megközelítés: belső szobás tanya** (a meglévő szoba-rendszerre építve).
- **Falu (`world.js`):** a települések `VILLAGE_PROB` = 40%-a falu (a (0,0) kezdő település mindig város); kisebb sugár
  (`VILLAGE_R_MIN/MAX` 220–300), `villagePlan(rx, ry)` alaprajz (főutca + kereszt-utca + rövid déli utca, két
  házsor, ~4 ház), `villageType(seed)` (lakóház ~60%, tanya ~25%, bolt ~15%), kötelező épületek: 1 bolt + 2 tanya
  (`VILLAGE_NEED`), `townKindAt(x, y)` (`'varos' | 'falu'`). Új háztípus: `tanya` (gabonasiló a tetőn).
- **Tanya (`game.js`):** `roomFor('tanya')` → `farm: true`; `farmLayout(rw, rh)` egy forrásból (rajz, `E`, koppintás):
  6 ágyás, 2 tyúkól, 1 istálló (tehén), takarmányláda, kijárat. `PLANT` (répa 40 s, paradicsom 60 s, uborka 80 s),
  `sow`/`waterPlot` (a növekedés felénél, a hátralévő idő felére)/`harvestPlot`; `ANIMALS` (2 tyúk → tojás 45 s,
  tehén → tej 90 s), `feedAnimal` (takarmány a ládából), `collectAnimal`. Minden idő `worldClock`-időbélyeg, ezért
  a termés kint is nő; **nincs büntetés** (az érett termés / kész termék korlátlan ideig vár). `farmNow()` igazítja
  az időbélyegeket, ha a világóra visszaugrik. Vetőmag-menü közös menü-vezérléssel (`'mag'`).
- **Eladás:** a boltban az eladó-zóna („💰 ELAD”; a pult 56 px-es körében mindig a fizetés nyer, `shopSpot`), `SELL_PRICE` = a bolti ár fele 5-re kerekítve (répa 25, paradicsom
  35, uborka 30, tojás 30, tej 40 Ft); `sellKind` az egész készletet adja el egy fajtából, kártyákkal (kép + szó + `n × ár`).
- **Mentés:** `cica.farm` (`FARM_KEY`), tömör alak (`packFarm`): `farm[id] = [[ágyás ×6], [[fed, ready] ×3]]`, ágyás =
  `null | [növény-index, t0, öntözve 0/1]`, időbélyeg egész mp-re kerekítve; csak a játszott tanya kerül bele.
  Betöltés (`unpackFarm`, a `applyEconomy`-ból): `/^\d+$/` kulcs (nincs `__proto__`), ≤ `FRIDGES_MAX` tanya, pontosan 6
  ágyás és 3 állat, a növény csak a `PLANT_KEYS` közül, az időbélyeg véges és ≥ 0, a hibás elem üres. A jövőbeli
  `t0`/`fed` (visszaállított óra, másik eszköz órája) a mostanira vágódik, a `ready` legfeljebb `fed + every`: semmi nem vész el.
  A `feedAnimal` is ment (korábban nem), a `sow`/`waterPlot`/`harvestPlot`/`collectAnimal` már mentett.
- **Fiók-szinkron:** a `buildProgress` `farm` mezője legfeljebb `ACCT_SYNC_MAX` = 150 tanyát visz (~170 karakter/tanya,
  ~25 000 összesen; a `fitProgress` méret-őr `ACCT_SYNC_CHARS` = 45 000 karakter fölött sorban a
  tanyák, a fák, majd a hűtők listájának végét hagyja el, hogy a szerver ne utasítsa el a mentést; a helyi mentés teljes marad). Az `applyProgress`
  ugyanazon a tisztítón megy át. Kijelentkezéskor a tanya a memóriából és a mentésből is törlődik (alapállapot).
- A Belépés-gomb és a pénz-HUD ütközésének javítása (`ACCT_BTN_BOTTOM`) ugyanennek a kiadásnak a része.

## Elvetett alternatívák
- **B) Szabadtéri földek a falu körül:** szebb, de új akadály-/rajzlista-/útkereső-/ütközés-/mentés-rendszert igényel – nagyobb kockázat.
- **C) Egyetlen közös „farm” a játékosnak:** nem kapcsolódik a térképhez, nem felel meg a „falu” elképzelésnek.
- **Kulcsos objektum-alakú mentés (`{crop, t0, watered}`):** ~400 karakter/tanya, 150 tanyával a `progress` határát közelítené.

## Következmények
- (+) Kis, tesztelhető bővítés a meglévő szobákra; a mentés/szinkron a régi mintát követi; szerverváltozás nincs.
- (−) **A térkép változik:** a falu-generálás miatt a világ más lett (települések, utak, házak) – a régi helyek eltérhetnek.
- (−) **A seed-alapú mentések elárvulnak:** a hűtő (`fridges[seed]`), a dísz (`xmas[seed]`) és a tanya (`farm[seed]`) a ház
  seedjéhez kötött; ha egy ház a térkép változása miatt megszűnik / más seedet kap, a hozzá tartozó mentés nem kerül elő
  (nem hibázik, csak árván marad; a korlát miatt idővel kiesik).
- (−) A falu kicsi (4 ház): kevés a változatosság; több épület / szabadtéri föld későbbi bővítés.
- Új, ház-seedhez kötött mentés: a `packFarm`/`unpackFarm`-hoz hasonlóan korlátos és tisztított legyen.
