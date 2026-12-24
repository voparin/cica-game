# ADR-0028: Gyárfajták (ruha-, játék-, telefongyár), 14 termék ikonnal

- **Státusz:** Elfogadva
- **Dátum:** 2026-12-24

## Kontextus
A gyár addig egyfajta volt (szövőgép: zokni, pulóver, szvetter; ADR-0024). A kérés: több termék, a szvetter kiessen,
helyette kesztyű, sapka, nadrág, kabát, és legyen építőkocka, divatbaba, telefon is – mindenhez ikon. A játékos hétéves:
kép + rövid NAGYBETŰS szó, nincs büntetés, kis számok; a menünek telefonon is kezelhetőnek kell lennie. Korlát: nincs
szerver- és világ-változás, a ház-seedhez kötött mentések ne váljanak árvává.

## Döntés
**A megközelítés:** a gyárfajta a ház seedjéből jön, a meglévő `gyar` háztípus marad.
- `PRODUCTS[kind][key] = { label, time, pay }` (a `WEAVE` helyett): ruha (zokni 12 s +30, sapka 15 s +40, kesztyű 18 s +50,
  pulóver 24 s +70, nadrág 28 s +85, kabát 36 s +120), játék (építőkocka 10 s +25, plüss 16 s +45, kisautó 22 s +65,
  divatbaba 30 s +100), telefon (fejhallgató 14 s +45, okosóra 22 s +75, telefon 34 s +130, tablet 42 s +160) – összesen 14.
  A szvetter megszűnt.
- `factoryKind(seed)` = `FACTORY_KINDS[(seed >>> 5) % 3]` (`'ruha'`/`'jatek'`/`'telefon'`), `factoryProducts(kind)`;
  a belépett gyár fajtáját/termékeit a `myFactory`/`myProducts`/`myProduct` adja (idegen, ismeretlen vagy `__proto__` kulcsra null).
- `houseSign(type, seed)` és `roomFor(type, seed)`: a külső tábla és a szoba felirata RUHAGYÁR / JÁTÉKGYÁR / TELEFONGYÁR
  (`FACTORY_LABEL`); seed nélkül az általános „Gyár”.
- Ikonok: `drawProductIcon(name, cx, cy, size)` (`PRODUCT_ICONS`, 14 rajz, ismeretlen névre nem rajzol). A menüsor: ikon +
  NAGYBETŰS név + `+N Ft`; a gyári sor legfeljebb 32 px.
- `drawLoom(cx, cy, w, h, kind, p, tm, o = { made, done, last })`: ruhagyárban szövőszék, máshol futószalag; a termék ikonja
  haladással alulról teljesedik; a fejrészen „N DARAB KÉSZ”; széles gépen jobbra kimeneti tálca az utolsó kész darabbal.
- `player.weave = { sel, kind, t, done, last }`: `done` a belépés óta kész darabok száma (felálláskor megmarad, be-/kilépéskor
  nullázódik), `last` az utolsó kész termék. A `startWeave`/`weaveTick`/menü/felállás mechanika változatlan (bér kész
  darabonként, a félkész darab felálláskor elvész). Az NPC-k a saját gyáruk termékeit gyártják (`roomNpcs`).

Módosítja az ADR-0024 „Gyár – szövés” részét (`WEAVE`, szvetter, `drawLoom` szignatúra).

## Elvetett alternatívák
- **B) Három új háztípus a `world.js`-ben:** nagyobb világ-változás (a ház-seedhez kötött mentések újabb árvulása), indokolatlan.
- **C) Egy gyár, 14 termék egy menüben:** túl hosszú egy hétévesnek és kis képernyőn.

## Következmények
- (+) kicsi kód, nincs új világ-típus, nincs szerver- és mentésváltozás; a városokban látható a változatosság.
- (+) a menü legfeljebb 6 sor + „Felállok”, telefonon is kezelhető.
- (−) a gyár fajtája a seedből jön: a `(seed >>> 5) % 3` képlet megváltoztatása átrendezné a világ gyárait.
- (−) a hosszabb tábla-név szélesebb táblát ad; a `silhouette` a táblával nem számol (2092 gyáron ellenőrizve: egyik tábla sem
  ér szomszéd ajtajára), de új, hosszabb felirat előtt újra ellenőrizni kell.
- (−) kis képernyőn (568×320) a gépen lévő számláló apró; ott a menü fejlécéből olvasható.
- (−) új termékhez ikon is kell (`PRODUCT_ICONS`), különben nem rajzol semmit.
