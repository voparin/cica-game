# ADR-0032: Járműszalon – saját autó / ló vásárlása

- **Státusz:** Elfogadva
- **Dátum:** 2026-12-24

## Kontextus
A pénz második célja (spec: `docs/superpowers/specs/2026-12-24-penz-celja-design.md`): saját jármű. A felhasználó az „új háztípus: járműszalon a városokban” változatot választotta.

## Döntés
- **Világ (`world.js`):** új háztípus `'szalon'` (`HOUSE_TYPES[7]`, `HOUSE_FEATURES.szalon` = peremes lapos tető). Nem seedből kapja a `houseType`, és a `SPECIAL_TYPES`-ból kiszűrt (nem
  sorsolódik a városi speciálisok közé): a `buildTownHouses1` városi ága az ipari negyed **után** osztja ki, városonként egyet, jelöltek sorrendben: fölös lakóház, ismétlődő
  (nem gyár) speciális, egyedi iroda/étterem (a bolt, iskola, gyár és az utolsó lakóház marad); a központhoz legközelebbi jelölt kapja, minden csere a takarást ellenőrző `swap`-en át.
  Faluban nincs. A mérés: a városok ~92%-ában van; a szigeti 8 városban mindenhol.
- **Katalógus (`game.js`):** `SALON` = 5 autómodell (kabrió/bogár 2000, kupé 2200, kisbusz 2500, limuzin 3000 Ft) + ló (1500 Ft). `salonLayout(rw, rh)` (2×3 talapzat, kijárat) – egy elrendezés-forrás:
  rajz (`drawSalon`: talapzatok a járművekkel, NAGYBETŰS név + ár), `E`, koppintás. `E` a talapzatnál szalon-panelt nyit (`player.salonOpen`, `menuKind() === 'szalon'`, `drawSalonPanel`, a közös menü-függvényekkel).
- **Vásárlás:** `buyVehicle(i)`: elég pénz („KEVÉS A PÉNZ”), ≤ `OWN_MAX` = 8 saját jármű („TELE A GARÁZS”), szabad hely az ajtó előtt (`vehicleSpotNear`: előbb útmentes, nem fed másik járművet);
  a jármű a meglévő `movedVehicles`-be kerül `own:<n>` azonosítóval (a `cica.vehicles2` mentés viszi, beszállható, vezethető), a színe a sorszámból (pasztell / lószín). Nincs új mentési kulcs.
- **Jelek:** `houseSign('szalon')` = SZALON (kékeszöld, autó-ikon), a szoba „Járműszalon”, a falak a bolt kirakatos stílusát kapják (`WALL_STYLE.szalon`).

## Elvetett alternatívák
- A ló a tanyán, az autó a boltban (gyors, de nem hiteles): a felhasználó az új háztípust kérte.
- Szín-/modellválasztás külön lépésben: később; a szín most a sorszámból jön.

## Következmények
- (+) a pénznek újabb, nagy célja van; a vásárolt jármű a világban áll és vezethető; nincs szerverváltozás.
- (−) a kisvárosok egy része egy egyedi irodát/éttermet veszít (a szalon helyére lép); a térkép-átrendeződés miatt a régi ház-seedes mentések árvulhatnak.
- (−) a saját jármű nincs „lezárva” (helyi állapot, mások nem látják állni; egyjátékos szempontból ez nem számít).
