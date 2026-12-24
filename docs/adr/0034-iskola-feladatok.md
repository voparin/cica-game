# ADR-0034: Iskolai feladatok – csillag, jutalom, szintek

- **Státusz:** Elfogadva
- **Dátum:** 2026-12-24

## Kontextus
Az iskolában eddig csak egy szó (nyitott könyv) és a táblán néhány kész példa volt: se kihívás, se jutalom. A felhasználó izgalmasabbá és tanulósabbá kérte az 1. szinten; a tanult betűk: **a á e i m o r t u**. A kikötések: kép + rövid NAGYBETŰS szó, hibára nincs büntetés, kis számok, nincs felolvasás.

## Döntés
- **Feladat-panel:** a padhoz ülve (`trySit`) `newQuiz()` feladatot ad, `menuKind() === 'iskola'` (a közös menü-keretrendszer): 3 nagy válaszsor + „FELÁLLOK”; a fejléc a feladat (`drawSchoolPanel`). A sor a FELÁLLOK-on indul (a szokásos második `E` feláll). Koppintás: a sorra kiválaszt + megerősít.
- **Három fajta, váltogatva (`quizSeq % 3`):** *kép–szó* (a szó, 3 kép közül a hozzá tartozó: `SCHOOL_PICS` mama 👩, tea 🍵, torta 🎂, tiara 👑, mamut 🦣), *betű-vadászat* (kép + a szó egy betű helyén `_`, 3 betű közül), *számolás képekkel* (almák + „3 + 2 = ?”, a kivonásnál az eltűnő almák áthúzva). Mindig 3 különböző válasz, pontosan egy helyes.
- **Jutalom:** helyes válasz = ⭐ + 20 Ft (`STAR_PAY`); hibára „PRÓBÁLD ÚJRA”, a rossz sor halványul, a feladat marad, nincs levonás. Minden 5. csillag = ISKOLAI CSILLAG jelvény (🎖, `BADGE_EVERY`) + 50 Ft.
- **Szintek:** 1. szint: mama / tea / torta, csak összeadás ≤ 10; a 2. szint az első jelvénytől: + tiara / mamut, és kivonás (a, b ≥ 1, eredmény 0–10).
- **Tanár:** a jó válaszra a tanár NPC (`drawNpc`) 2,5 mp-ig 👏 buborékot kap (`schoolCheer`, kliens-oldali).
- **Szavak:** a `SCHOOL_WORDS` a tanult betűkből áll; a könyv a feladat szavát mutatja. A könyv két lapja egy összefüggő felület (a gerinc a szót nem vágja ketté).
- **Mentés:** `cica.school` (a csillagok száma, `cleanStars`: biztonságos egész, 0…1e6, különben 0), `buildProgress().school`, `applySchool` az `applyEconomy`-ból. Szerverváltozás nincs.

## Következmények
- (+) az iskola tanít (olvasás, betűk, számolás), jutalma a pénz, a haladás látszik (⭐, 🎖, szint).
- (−) a fejléc ⭐/🎖 csak a panelben látszik (nincs külön HUD-elem).
- (−) az emoji a platform betűkészletétől függ (a szó mindig ott van mellette).
