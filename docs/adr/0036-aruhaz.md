# ADR-0036: Áruház – nagy bolt, négy részleg panellel, kiállítótér, szezonális készlet

- Állapot: Elfogadva
- Dátum: 2026-12-25

## Háttér

A bolt „felemás” volt: lapos barna sávok, lebegő áru, egymás mellé tapasztott állványok. A játékos (7 éves) több dolgot szeretne venni, a pénznek legyen célja.

## Döntés

- A bolt szobája nagyobb: 720–820 × 520–600 (a többi típus változatlan). A `shopLayout(rw, rh)` két módú: `big` (rw ≥ 640 és rh ≥ 480) 5 polccal és 5 állvánnyal, különben a régi 3 polcos (kis szobák, tesztek).
- Étel: 5 polc (ZÖLDSÉG, FRISS, PÉKÁRU, GYÜMÖLCS, TEJ), 17 áru (új: banán, alma, eper, görögdinnye, szőlő, narancs, kenyér, sajt, sütemény; mind kép + szó + fix ár).
- Részlegek: RUHA, BÚTOR, ELEKTRO, BARKÁCS, SPORT – `shopLayout().stands` (egy forrás: rajz, `E`, koppintás). A BÚTOR/ELEKTRO/BARKÁCS/SPORT ugyanazt a bútor-panelt használja (`menuKind() === 'butor'`, `player.furnCat`, `furnKeys(cat)`), a `DECOR` minden tételének `cat` mezője van; 23 tétel. A vásárlás és a 6 helyes otthon-elhelyezés változatlan (`buyDecor`, `cica.decor`), tehát nincs új mentés.
- Kiállítótér: szőnyeg a bútor-állvány fölött, rajta kiállított bútor (nem szilárd, csak látvány).
- A világ szimulációja: a gyümölcs szezonális (`SEASONAL`, `inStock(name, season)`, a `cycleClock()` évszakából): kint-lévő áru halvány, ✕, az `E` „MA NINCS: …”; az NPC-k csak a raktáron lévőt választják; délben (10–16 h) több vásárló. A `roomNpcs(r, t, cyc)` továbbra is tiszta függvény.
- Látvány: világos kockás padló, hátfalas polcok lábakkal, zöld részleg-táblák, sötét keretes feliratok.
- Szerverváltozás nincs.

## Következmények

Az otthonban továbbra is 6 bútor fér el (a többi a „megvan” listán marad). Új részleg: a `DECOR`-ba `cat`, a `DECOR_CATS`-be név, a `shopLayout().stands`-be állvány, a `drawShop` `STAND` táblájába ikonok.
