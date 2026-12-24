# ADR-0031: Ruhák a boltban – a pénz első célja

- **Státusz:** Elfogadva
- **Dátum:** 2026-12-24

## Kontextus
A pénz eddig csak ételre ment, éhség nincs, így gyűlt, cél nélkül. A felhasználó három irányt hagyott jóvá (ruhák, saját jármű, otthon berendezése);
a keresethez nem nyúlunk (a gazdálkodás maradjon valósághű). Ez az ADR az elsőt, a ruhákat rögzíti (spec: `docs/superpowers/specs/2026-12-24-penz-celja-design.md`).

## Döntés
- **Katalógus (`game.js`):** `CLOTHES` = a gyár 6 ruha-terméke (zokni 100, sapka 150, kesztyű 200, pulóver 300, nadrág 350, kabát 500 Ft), mindegyiknek hely
  (`slot`), egybetűs `code` és szín; a pulóver és a kabát egy helyen (`top`) osztozik. Állapot: `wardrobe[id]` (birtokolt), `wear[slot]` (viselt).
- **Bolt:** új `shopLayout().rack` zóna (ruhásállvány, `drawShop`-ban rajzolva). Az `E` az állványnál ruha-panelt nyit (`player.clothesOpen`,
  `menuKind() === 'ruha'`, `drawClothesPanel`; a közös `menuNav`/`menuConfirm`/`menuTap`/`menuLayout`): soronként ikon + NAGYBETŰS név + ár / FEL / LE, jobbra a játékos
  a mostani ruhájában. `buyCloth(id)`: nem birtokolt → vásárlás (elég pénz kell, „KEVÉS A PÉNZ”) és azonnali felvétel; birtokolt → fel-/levétel. Nincs büntetés.
- **Rajz:** `drawPerson(…, outfit)` – az `outfit` a viselt ruhák betűkódja (`outfitCode()`): nadrág/zokni a lábon, a törzs a pulóver/kabát színe, sapka bojttal, kesztyű.
- **Hálózat:** a kód a **meglévő** `legs` mezőben megy (`netState`; a szerver `cleanState`-je ≤ 9 karaktert átenged → nincs szerverváltozás); a fogadó oldal `cleanOutfit`-tel
  tisztítja (csak ismert betűk, duplikáció nélkül). A régi kliens ignorálja.
- **Mentés:** `cica.clothes` = `{ own: [id…], wear: { hely: id } }` (`packClothes`/`applyClothes`/`cleanClothes`: ismert ruha, birtokolt, a megfelelő helyen), a fiók-szinkronban is (`buildProgress().clothes`).

## Elvetett alternatívák
- Külön `outfit` hálózati mező: szerverváltozás kellene (a `legs` már átmegy).
- Ruhaszín-választás: később; most a ruha fix színű (egyszerű, felismerhető).
- Ruha a gyárból közvetlenül: a gyár bért fizet, a termék nem kerül a játékoshoz (a boltban vásárolható).

## Következmények
- (+) a pénznek célja van, a gyár → bolt → kinézet lánc összeér; a többiek is látják a ruhát.
- (−) a `legs` mező jelentése kódolt betűsor (nem valódi „láb”); a kód a `game.js`-ben dokumentált.
- (−) a ruhásállvány a bolt-szobában helyet foglal (a `shopLayout` tesztjei őrzik az átfedést).
