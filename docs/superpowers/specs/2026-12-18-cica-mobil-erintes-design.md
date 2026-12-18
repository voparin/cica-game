# Cica game – játék telefonon (koppintásos mozgás) – terv

Dátum: 2026-12-18 · Méret: közepes, de egyértelmű (rövid terv)

## Szándék

A játék telefonon is játszható legyen, **fekvő** tájolásban, **csak a képernyő** használatával
(billentyűzet nélkül). A felhasználó a koppintásos (érintés-célpontos) mozgást választotta.

## Mi van most (recon)

- A játék csak billentyűzettel megy: nyilak (mozgás/vezetés) + `E` (`onUse()`, minden
  kontextusfüggő művelet: ajtó, jármű, tárgy, ágy, szekrény, pad, tábla, kijárat).
- Nincs érintés-/pointer-kezelés. A vászon `innerWidth × innerHeight`, `devicePixelRatio`
  nélkül (telefonon elmosódna). A viewport meta nem tiltja a nagyítást/görgetést.
- Három mozgásmód: gyalogos (`updatePlayer`), járműben (`updateDriving`, lendületes
  fizika), szobában (`updateInterior`, lapos koordináták, csak falak). Nincs útkeresés.

## Célok

- Koppintás a képernyőre: a játékos odasétál / a jármű odavezet / a szobában odalép.
- Képernyőn lévő **E-gomb** (jobb alul) → `onUse()`, így minden művelet elérhető.
- Útkeresés: a koppintott pontig a játékos/jármű megkerüli a házakat és a fákat.
- A kép éles telefonon is; a telefon saját nagyítása és mozgatása engedélyezett;
  álló tájolásnál „Fordítsd fekvőre a telefont" felirat.
- Billentyűzetes (asztali) játék **változatlan**, a nyilak mindig felülírják a célpontot.

## Nem célok

- Játékon belüli kameranagyítás (csippentés + húzás): külön, következő fázis.
- Automatikus használat koppintásra (ajtóra koppintva belépés stb.): későbbi bővítés.
- Joystick/D-pad, hang, rezgés.

## Anti-célok (kudarc, ha…)

- az asztali (billentyűzetes) játék viselkedése megváltozik;
- koppintás után a játékos végtelenül beleragad egy házba/fába, vagy a keresés megfagyasztja a játékot;
- véletlen koppintás beléptet/felszállít (ezért az E-gomb külön marad).

## Megközelítések

| | Mozgás | Megjegyzés |
|---|---|---|
| A | joystick + E | természetes gyaloglás, kormányzás pontatlanabb |
| B | D-pad + E | legkiszámíthatóbb vezetés, merev gyaloglás |
| **C (választva)** | **koppintás a célpontra + E** | nincs irányító a képernyőn; útkereséssel (A*), egyszerű szabályokkal |

Az ajtóra/járműre/tárgyra koppintás: **a)** csak odamegy, `E` kell a használathoz (választva).

## Terv (a felhasználó által elfogadott részek)

- **Célpont:** `player.target = { x, y }` (világ- vagy szobakoordináta). Törlődik: nyíl lenyomásakor,
  megérkezéskor, házba be/ki lépéskor, jármű be/ki szálláskor.
- **Útkeresés (`findPath`, tiszta függvény):** A* egy rácson (kb. 24 px-es cellák) a kiindulás és a
  célpont köré vett ablakban (a befoglaló téglalap + sáv). Akadály: `housesIn` házlábnyomok és
  `treesIn` fák, a szereplő sugarával kibővítve (járműnél nagyobb sáv). Csomópont- és távolságkorlát
  (pl. max. ~3000 px, max. néhány ezer csomópont). Az eredmény egyszerűsített (egyenesített) útpont-lista.
  Ha nincs út / túl messze / a cél akadályban van → a legközelebbi szabad cél, ennek hiányában a
  korábbi egyenes mozgás. Az útvonal a koppintáskor számolódik egyszer (nem képkockánként).
- **Gyalogos:** az útpontokon halad végig (a következő útpont ~10 px-en belül → tovább); a meglévő
  ütközés biztonsági hálóként marad; ha ~1,5 mp alatt alig jut előrébb, a célpont törlődik.
  Megérkezéskor (kb. 8 px) megáll.
- **Jármű:** ugyanazt az útvonalat követi (útpont ~60 px-en belül → tovább); a jármű a következő útpont felé fordul (szögkülönbség alapján `turn`), gyorsít (`fwd`), a
  közelében fékez; megérkezettnek számít kb. 40 px-en belül, ekkor a célpont törlődik, a
  jármű a súrlódással megáll. Meglévő `updateVehiclePhysics` változatlan.
- **Szoba:** a célpont a szoba falain belülre szorítva; ülés/alvás közben a koppintás nem csinál semmit.
- **Képernyőpont → világpont:** az izo vetítés inverze (`screenToWorld`), tiszta függvény; a
  szobában a képernyő → szoba-offset (`ox, oy`) visszaszámolás.
- **Visszajelzés:** a célponton kis gyűrű a földön (városban), a szobában is.
- **E-gomb:** DOM-gomb jobb alul (safe-area figyelembevétele), csak érintős eszközön; `onUse()`-t hív.
- **Érintés-felismerés:** koppintás = `pointerdown` + `pointerup` kis mozgással (<10 px) és rövid idő alatt a vásznon (így a böngésző saját nagyítása/mozgatása nem indít útra); a koordináta a vászon `getBoundingClientRect`-jéhez viszonyítva; érintős mód, ha van `ontouchstart`/`maxTouchPoints`.
  Az első koppintáskor teljes képernyő kérése (ahol támogatott, hibakezeléssel; iOS Safari nem tudja).
- **Vászon:** `devicePixelRatio` szerinti belső felbontás (max. 2×), a logikai `W/H` marad
  CSS-pixelben, így a teljes rajzkód változatlan; képkockánként `setTransform`.
- **Oldal:** viewport `viewport-fit=cover` (nagyítás NEM tiltott); CSS `touch-action: manipulation`
  (a dupla-koppintásos nagyítás kikapcsolva, a csippentés és mozgatás engedélyezett),
  `overscroll-behavior:none`, kijelölés tiltva; álló tájolásnál (`orientation: portrait`) takaró felirat.
- **HUD:** érintős módban „Koppints: odamegy · E-gomb: használ" a billentyűs súgó helyett.

## Tesztek (TDD, kamu böngészőben)

- `screenToWorld` ∘ `worldToScreen` körút (azonos pont).
- `findPath`: szabad terepen egyenes; ház mögötti célhoz kerülő útvonal (az útpontok nem esnek házba/fába); lezárt cél → legközelebbi szabad pont; túl messze → üres (visszaesés egyenesre); csomópontkorlát betartva.
- Gyalogos az útpontokon végighalad és megérkezik, a célpont törlődik; elakadás után törlődik.
- Nyíl lenyomása törli a célpontot.
- Jármű célpont felé fordul és fékez, a közelben megáll; a jármű-fizika nem változik.
- Szobai célpont a falakon belülre szorul; ülve/alvás közben nincs mozgás.
- Érintős súgószöveg; a kamu `window`-nak nincs érintő API-ja → a kód védett.
- Minden eddigi teszt változatlanul zöld (asztali viselkedés).

## A kivitelezőre marad

Pontos küszöbök (megérkezés, elakadás, fékezési táv), az E-gomb mérete és színe, a gyűrű
rajza. Dokumentáció: ADR-0016 (érintés-bemenet), CHANGELOG 0.15.0, CLAUDE.md vezérlők szakasz.

## Kockázat / ismeretlen

A böngésző nagyításakor egyes telefonokon az `innerWidth` megváltozhat; a `resize` kezelést úgy kell megírni, hogy a nagyítás ne állítsa vissza a vásznat (kivitelezéskor ellenőrzendő).


Valódi telefonon innen nem tudom kipróbálni; asztali böngésző érintés-emulációjával
(DevTools) és a Pages-en élesben, a felhasználó telefonján ellenőrizhető. A nagy felbontású
vászon teljesítményét a 2× felső korlát védi.
