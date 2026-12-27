# ADR-0066: Tanulás a boltokban – a feladat maga a munka

- Állapot: Elfogadva
- Dátum: 2026-12-27

## Kontextus
A felhasználó kérése: a BOLTSOR legyen változatos és tanulságos. A játékos egy 7 éves lány: 20-ig számol, ötösével 100-ig, és az iskolai rész szerint az A Á E I M O R T U betűket ismeri.

## Döntés
- Új modul: `learn.js`. Minden bolt másfajta gondolkodást kér; a feladat a munka része, nem külön kvíz. Első csomag: pénztár (tíz boltban), burgeres (`mem`, `nem`, `jo`), cukrászda (`gyertya`, `nev`, `kinek`).
- Három vevőből egy sima, egy feladatos, egy a pénztárnál fizet; egy vevőnél legfeljebb egy feladat van. A sorszámból jön, ezért kilépve sem változik.
- Pénztár: 1. szint: mennyi ez (egyforma érmék, ötösével vagy tízesével); 2.: rakd ki az árát; 3.: adj vissza. Csak 10 és 100 Ft között, és ha a számkör 10-nél nagyobb; különben a fizetés magától megy.
- Emlékezős feladatnál a játékos nyomja meg, hogy megjegyezte; idő nincs. Büntetés sincs: az első hiba után újra próbálhatja, a második után villog a jó gomb, és a rendelés egy pillanatra újra látszik.
- Szintek (0–2) külön a pénztárnak és a két boltnak: három hibátlan feladat után nehezedik, két hibás után könnyebb lesz.
- Olvasni és írni csak a tanult betűkből álló nevet kér. A betűket és a számkört a szülői menü TANULÁS lapja állítja, és az iskola is ezt használja.
- Mentés: `cica.learn` és `buildProgress().learn`, tisztított betöltéssel; szerverváltozás nincs.

## Elvetett alternatívák
- Időre eltűnő rendelés: időnyomás lenne.
- Minden vevőnél feladat: iskolának érződne, nem játéknak.
- Felolvasás: a felhasználó korábban kihagyta.

## Következmények
- (+) A többi bolt feladatai ugyanebbe a keretbe kerülhetnek.
- (−) A játszóházban nincs pénztár: ott a szülők egymás után, maguktól fizetnek.
- (−) Ha az árakat 100 Ft fölé állítják, ott nincs pénztár-feladat.
