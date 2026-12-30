# ADR-0070: Élethű, a helyzethez illő hangok a boltokban

- Állapot: Elfogadva
- Dátum: 2026-12-29

## Kontextus
A felhasználó kérése: a hangok legyenek összhangban azzal, ami történik, ne csak sípoljanak: a beteg kutya szomorúan vonítson, íráskor hallatsszon az írás. Az ADR-0068 receptjei egyszerű hullámokból álltak, és a hang csak a gombtól függött, a vevőtől és a helyzettől nem.

## Döntés
- **Hangkeltés (`voices.js`):** a hangokat a játék maga számolja ki, négy rétegből: torokhang a száj állásával (állat, ember), szűrt zörej, fémes csengés, tompa koppanás. Egy hang egy `VOICES` sor. Az első megszólaláskor készül el (gyors gépen kb. 1 ms, lassún legfeljebb kb. 10–15 ms), utána tárolva marad. A hangerő a leghangosabb 50 ms átlagához igazodik, így a zörej és az állathang egyforma erős.
- **Helyzet (`sound.js`):** a `soundCtx` a bolt, a vevő és a lépés szerint választ. Új vevőnél a csengő után köszönés vagy panasz szól (`soundCome`, `soundSad`): a beteg állat szomorú, a beteg ember köhög, tüsszent, nyög vagy korog a hasa. Akinek még nem segítettünk, 9 mp-enként, legfeljebb kétszer újra szól (`soundIdle`); egy gombnyomás után megint. A végén örül, eszik, vagy a hazavitt állat szólal meg (`soundGlad`). A szerszám munka közben szól, kézbe véve csak koccan.
- **Könyvesbolt:** ceruzahang, és amit a könyvbe ír, az utána megszólal (`SOUND_BOOK`: cica, sárkány, tenger, eső …).
- **Hibás válasz:** halk, barátságos „hm-hm”, nem büntető hang.
- A dallamok (nyitás, altató, zenedoboz, hangjegyek) a régi receptes alakban maradtak.

## Elvetett alternatívák
- Felvett hangok: letöltés és jogtiszta forrás kellene; később soronként kiválthatók.

## Következmények
- (+) Nincs letöltés; új hang egy sor.
- (−) A hangok utánzatok, nem felvételek; hogy mennyire élethűek, azt füllel kell megítélni.
