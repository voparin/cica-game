# ADR-0033: Otthon és bútor – a pénz harmadik célja

- **Státusz:** Elfogadva
- **Dátum:** 2026-12-24

## Kontextus
A pénz céljának (spec: `docs/superpowers/specs/2026-12-24-penz-celja-design.md`) harmadik fázisa: az otthon berendezése. Ehhez kell egy „saját ház” fogalma.

## Döntés
- **Otthon:** a lakóház szobájában egy „ITT LAKOM” lábtörlő (`homeLayout().claim`, a kijárat mellett); `E` ráállva `claimHome(h)`: `home.seed` = a ház seedje (egyszerre egy otthon; másik házban újra
  megnyomva átköltözöl). Az otthonban a lábtörlő zöld „OTTHON”. Nincs szerver, nincs tulajdon-ütközés (a ház nem „lefoglalt”, mások nem látják).
- **Bútor:** `DECOR` (8 fajta: növény 120, kép 150, lámpa 200, hintaló 350, akvárium 450, kanapé 500, tévé 600, zongora 800 Ft; egy darab/fajta). A boltban új zóna, `shopLayout().furniture`
  (a ruhásállvány mellett, `E` → panel, `menuKind() === 'butor'`, `drawFurniturePanel`): vásárlás (`buyDecor`: „KEVÉS A PÉNZ” / „MÁR MEGVAN”). A bútor **nem tűnik el** és nincs büntetés.
- **Elhelyezés:** az otthonban 6 nem szilárd bútor-hely (`homeLayout().decorSlots`, halvány szaggatott keret): `E` a helynél → áll valami: felveszi; üres: a következő megvett, még le nem tett bútort teszi le
  (`useDecorSlot`, körbe), különben „NINCS MIT LETENNI – BÚTOR A BOLTBAN”. A közelebbi zóna nyer (szekrény/fa az otthonban elsőbbséget kap, ha közelebb van). `drawDecor(id, …)` az ikon és a szoba rajza is.
- **Mentés:** `cica.home` (a seed vagy `null`) + `cica.decor` (`{ own: [id…], placed: [id|null ×6] }`); `cleanHomeDecor` korlátos és tisztított (biztonságos egész seed, ismert bútor, megvett, egyszer, 6 hely,
  tömb/szöveg/`__proto__` elvetve); a `buildProgress()` `home` + `decor` mezője viszi a fiókba, az `applyProgress`/`applyEconomy` ugyanazon a tisztítón át tölti vissza. Szerverváltozás nincs.

## Következmények
- (+) a pénznek tartós, látványos célja van; kicsi, ujjnyi sorokkal a gyerek is használja; a meglévő menü-keretrendszert használja újra.
- (−) a bútor csak az `E`-vel tehető le; a „saját ház” csak helyi (a többiek nem látják).
- (−) a ház-seedhez kötött mentés a térkép változásakor árvulhat (lásd ADR-0027 megjegyzés).
