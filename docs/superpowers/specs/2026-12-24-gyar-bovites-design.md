# Gyár-bővítés: ruhák, játékok, telefonok – tervezet

Dátum: 2026-12-24 · Megvalósítás: 0.27.0 · Előzmény: ADR-0024 (szövés), falu-terv (ADR-0027)

## Cél
A gyár ma egyfajta (szövőgép: zokni, pulóver, szvetter). A felhasználó kérése: több termék, **szvetter kiesik, helyette kesztyű,
sapka, nadrág, kabát**, mindent ikonnal; **lego-szerű építőkocka, divatbaba, telefon** gyártása. A játékos egy hétéves gyerek: kép +
rövid NAGYBETŰS szó, nincs büntetés, kis számok.

## Döntések
- **A gyárak három fajtájúak** (a ház seedjéből, determinisztikusan: `factoryKind(seed)` → `'ruha' | 'jatek' | 'telefon'`), így a
  városokban különböző gyárak vannak, és a külsőn is látszik (tábla: RUHAGYÁR / JÁTÉKGYÁR / TELEFONGYÁR). Egy gyárban egy fajta termék
  készül, a menü így legfeljebb 6 sor (+ „Felállok”), telefonon is kezelhető.
- **Termékek** (`PRODUCTS[kind]`: label, time mp, pay Ft, `icon` neve):
  - ruha: zokni 12 s/30, sapka 15 s/40, kesztyű 18 s/50, pulóver 24 s/70, nadrág 28 s/85, kabát 36 s/120.
  - játék: építőkocka 10 s/25, plüss 16 s/45, kisautó 22 s/65, divatbaba 30 s/100.
  - telefon: fejhallgató 14 s/45, okosóra 22 s/75, telefon 34 s/130, tablet 42 s/160.
  A név általános (nem márkanév): „építőkocka”, „divatbaba”.
- **Ikonok:** minden termékhez egy rajzolt ikon (`drawProductIcon(name, cx, cy, size)`), a menüsorban az ikon + a NAGYBETŰS név + a
  pénz (`+30 Ft`); a gépen a termék **a haladással növekszik/teljesedik** (a kész ikon a kimeneten, +1 DARAB KÉSZ számláló).
- **Működés:** a szövés-mechanika általánosodik (`startWeave`/`weaveTick`/menü/felállás), a bér továbbra is kész darabonként; a
  félkész darab felálláskor elvész (a mostani szabály). Nincs mentett állapot, szerverváltozás nincs.
- **NPC-k:** a gyári dolgozók a saját gyáruk termékeit gyártják (`roomNpcs`), a gép rajza a termékhez igazodik.
- **Szvetter megszűnik** (`WEAVE` helyett `PRODUCTS`; a `G.WEAVE` név tesztekben frissül).

## Nem cél
Alapanyag-lánc (gyapjú a faluból) és ár-ingadozás; játékos által választott gyártási lépések (kirakó-mini-játék); hang.

## Megközelítések
- **A) Gyárfajták seedből (választott):** nincs új világ-típus, a meglévő `gyar` háztípus marad, kicsi kód, látható változatosság.
- B) Három új háztípus a `world.js`-ben: nagyobb világ-változás (újabb mentés-árvulás), indokolatlan.
- C) Egy gyár, 14 termék egy menüben: túl hosszú egy hétévesnek és kis képernyőn.
