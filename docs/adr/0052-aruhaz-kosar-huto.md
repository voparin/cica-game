# ADR-0052: Áruház polcokon, egy kosárral és pénztárral; ikonos hűtő; ami nálad van, látszik

- Állapot: Elfogadva
- Dátum: 2026-12-25

## Kontextus
A felhasználó kérése: minden részlegen polcok legyenek nagy (3×) ikonokkal, üres polc nélkül; a kosár tartalma látszódjon, és konkrét elemet ki lehessen venni; a pénztár a kijáratnál legyen, az eladott árut valaki vegye át; a hűtőnél ikonokkal, érthetően lehessen pakolni; a kosár, a szatyor és a zsákok tartalma mindig látszódjon. Az eddigi állványok (ADR-0031, 0033, 0036) szöveges panelt nyitottak és azonnal vásároltak.

## Döntés
- **`shopLayout(rw, rh, season)`**: négy polcsor, minden részleg (`DEPT`: élelmiszer, barkács, sport, ruha, elektronika, bútor) minden áruja egyszer, 54 px-es ikonnal és árral. Csak az évszakban kapható étel kerül a polcra, így nincs üres hely és nincs „MA NINCS” üzenet. A bolt szobája 760–820 × 560–600.
- **Egy kosár mindenre** (`wareOf(id)`: étel / ruha / otthoni holmi): az `E` a polcnál a kosárba tesz (`takeWare`), fizetni a kijárat melletti pénztárnál kell (`checkout`: étel → szatyor, ruha → a játékosra, holmi → `decor.own`). A már megvett ruhát a polcnál fel- / leveszi. Legfeljebb `BASKET_KINDS` fajta. A ruha- és a bútor-panel megszűnt.
- **Kosár-panel** (`openBasket`, az általános lista-panel `kosar` fajtája): soronként egy fajta, a kijelöltből egy darab visszakerül. A kosár helyénél `E`, vagy koppintás a képernyő alján lévő kosárra.
- **`shopTarget(S, x, y)`** az egyetlen forrás arra, mi van az `E` alatt (kijárat → pultok → kosár → áru); a rajz (kijelölés, kártya) is ezt hívja. Az eladás külön pult, `buyer` szereplővel; az átadott holmi röpte a `shopFx`.
- **Hűtő** (`fridgeGrid`): ikonrács; felül a hűtő, alul ami a játékosnál van. Megérintve átkerül a másik oldalra (a hűtőből üres kézbe, különben a szatyorba). A nyilak a rácsban lépnek, a szobába koppintás vagy a BEZÁR zár. A szobában az ajtó kinyílik, a belső világít.
- **Ami nálad van** (`packs`): kosár, szatyor, takarmány-zsák, termék-zsák ikonokkal és darabszámmal, kint és bent; ha nem fér, `+N`.

## Következmények
- (+) Olvasás nélkül is érthető; egy szabály érvényes minden árura. Mentés, hálózat, szerver változatlan (a kosár továbbra sem mentett).
- (−) A ruhát nem lehet a boltban fizetés előtt felpróbálni.
- (−) Új részleghez hely kell a négy sorban (soronként 12 ikon).
