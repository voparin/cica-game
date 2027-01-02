# ADR-0076: Kemping és túra: túrabolt és saját felszerelés

- Állapot: Elfogadva
- Dátum: 2027-01-02

## Kontextus
A felhasználó kemping- és túraboltot kért, ahol ehhez való felszerelést lehet beszerezni, játékosan és a fejlődést támogatva. A jóváhagyott terv két lépés: először a bolt és a saját felszerelés, utána a túra (ösvény iránytűvel, természetnapló, tábor). Ez az első lépés.

## Döntés
- **Sor:** új témás sor, `BIZ8` („KEMPING ÉS TÚRA”, mentett helye `nyolcadik`), egyelőre egy bolttal.
- **Bolt (`tura.js`):** a `TEMA.turabolt` háromféle vevőt ad felváltva. `csomag`: az út körülményeihez (sötét, eső, alvás, köves út, szomjúság, tájékozódás) egy-egy tárgy, a kilók összeadása, majd a legkisebb zsák, ami elbírja. `csoport`: egy emberre egy hálózsák és 2–3 szendvics. `sator`: rudak, ponyva, szín, cövekek.
- **Egyértelműség:** minden körülményhez pontosan egy jó tárgy van a gombok között; a zsáknál a kérdés a legkisebbet kéri.
- **Saját felszerelés:** hat tárgy, egyszer vehető meg, nem fogy el. A bolt `E`-je listát nyit (pult mögé / felszerelésem), mint a banké. Mentés: `cica.tura` és a fiók `tura` mezője, tisztított azonosítólista.
- **Árak (kitalált):** a vevő 150 Ft-ot fizet; kulacs 100, lámpa 150, iránytű 200, távcső 300, hálózsák 300, sátor 600 Ft.

## Elvetett alternatívák
- Kivenni valamit a túl nehéz zsákból: több jó válasz is lenne.
- A felszerelés a szatyorban: az étel helye, és a szerver nem ismerné a tárgyakat.

## Következmények
- (+) A második lépés (túra) a `turaHas`-ra építhet.
- (−) A felszerelésnek a túráig nincs haszna a boltvezetésen kívül, csak gyűjthető.
- (−) A `BIZ8` bővítésekor az új bolt a `BIZ_ALL` végére kerüljön.
