# ADR-0042: Sebességkorlát-táblák, nyugodtabb és nem eltűnő forgalom, az úton kívül parkoló járművek

- Állapot: Elfogadva
- Dátum: 2026-12-25

## Döntés

- **Sebességkorlát:** `World.speedLimit(road)` – városi utca 30 km/h, országút útonként 60 vagy 70 (az azonosítóból). A városbejáratnál a „30” tábla marad; a „Vége” (áthúzott 30) tábla megszűnt (a felhasználó kérésére nem kell feloldani); a város elhagyása után új `seb` tábla (`t_…_orszag`) mutatja az országúti korlátot (60/70) a kifelé haladók jobb keze felől. A forgalom sebessége `korlát × KMH` (5 px/mp/km/h): 30 → 150, 60 → 300, 70 → 350 px/mp.
- **Nem tűnik el a szem előtt:** zsákutcában az autó megfordul (`uTurn`, a sávváltás ugrását elhaló eltolás simítja). Ha `BLOCK_FADE` mp-nél tovább áll akadály mögött, a látótéren belül (≤ 0,95·r) szintén megfordul; csak azon kívül tűnik el, ahogy a `DESPAWN_R_FACTOR`-nál messzebbi is.
- **Kevesebb dugó:** a spawn nem fürtöz (`CROWD_R` 650 px-en belül legfeljebb `CROWD_N` = 2 autó; városkorongon `TOWN_MAX` = 5), az út vége / csatlakozás előtt `APPROACH` = 170 px-en belül lassabb (×0,6), a csatlakozásnál inkább tovább halad (egyenesen / enyhe kanyarral), mint éles kanyar – a hálózat így körbejárható.
- **A parkoló járművek (ADR-0009, 0004) az úton kívül állnak:** az út szélétől `VEH_GAP` = 46 px-re, a lökhárító sem lóg az útra; országúton 0–2, városi utcán 0–1 (`v_u_<rx>_<ry>_<n>_<i>` azonosító), így a városban is látszanak és nem okoznak dugót. A mentett (mozgatott) járművek helye változatlan.
- Nincs szerver-, mentés- és hálózati változás.

## Nem része (nyitott)

- Az autók nem „élnek” a látótéren kívül: a forgalom a játékos körül születik és szűnik meg (a ténylegesen állandó, az egész szigeten körbejáró forgalom külön, nagyobb döntés; lásd `docs/nyitott.md`).

## Javasolt további táblák / lámpák (nincs megvalósítva)

Iskola-zóna tábla zebrával (gyerekek), kanyar-figyelmeztető (nyilas) tábla, vészvillogó sárga lámpa a kereszteződéseknél, „STOP” és elsőbbségadás a mellékút csatlakozásán, körforgalom a főcsomópontokon, sebességmérő (villogó kijelző) a városbejáratnál.
