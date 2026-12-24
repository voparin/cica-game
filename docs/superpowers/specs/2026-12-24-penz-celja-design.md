# A pénz célja: ruhák, saját jármű, otthon berendezése – tervezet

Dátum: 2026-12-24 · Állapot: **mind a 3 fázis megvalósítva: ruhák 0.30.0 (ADR-0031), járműszalon 0.31.0 (ADR-0032), otthon + bútor 0.32.0 (ADR-0033)** · Kontextus: a pénz eddig csak ételre ment, éhség nincs, így gyűlt, cél nélkül.

## Döntések (a felhasználó válaszai)
- Mindhárom irány jó ötlet: **ruhák a boltban**, **saját autó / ló**, **az otthon berendezése** – ebben a sorrendben, külön kiadásokban.
- **A keresethez nem nyúlunk:** a gazdálkodás maradjon valósághű (kevesebb pénz), nem kell kiegyensúlyozni a gyárral.
- Az elvek változatlanok: kép + NAGYBETŰS szó, nincs büntetés, kis számok, fix árak, szerverváltozás nincs.

## 1. fázis – Ruhák (0.30.0)
- A gyár termékei (zokni, sapka, kesztyű, pulóver, nadrág, kabát) a **boltban megvehetők** a ruhásállványnál (új `shopLayout().rack` zóna). Fix árak a bérek
  többszörösei: zokni 100, sapka 150, kesztyű 200, pulóver 300, nadrág 350, kabát 500 Ft.
- Az állvány `E`-re panelt nyit (a hűtő-/vetőmag-panel mintájára): ikon + NAGYBETŰS név + ár / FEL / LE. Nem birtokolt tétel: vásárlás (ha van elég pénz) és
  azonnali felvétel; birtokolt: fel-/levétel. Egy helyre egy ruha fér (a pulóver és a kabát egy helyen osztozik). „Kevés a pénz” üzenet, nincs büntetés.
- A játékos kinézete változik (`drawPerson` `outfit` kóddal); a többiek is látják a **meglévő** `legs` hálózati mezőn át (rövid betűkód, ≤ 9 karakter;
  a szerver `cleanState`-je átengedi, nincs szerverváltozás).
- Mentés: `cica.clothes` (`{ own: [id…], wear: { hely: id } }`), a fiók-szinkronban is (`buildProgress`/`applyProgress`, tisztítva).

## 2. fázis – Saját jármű (megvalósítva: 0.31.0, ADR-0032: járműszalon új háztípussal)
Autó / ló megvásárlása (pl. 2000 / 1500 Ft), színválasztással; a jármű a tiéd: a ház előtt áll, és csak te ülhetsz be (a mozgatott járművek
mentése, `movedVehicles`, már létezik). Kérdés a megvalósításkor: hol jelenik meg az új jármű, és mi lesz a már álló, „közös” járművekkel.

## 3. fázis – Otthon berendezése (megvalósítva: 0.32.0, ADR-0033)
Kell a „saját ház” fogalma (most minden lakóház bárkié). Javaslat: az első megvásárolt/kiválasztott lakóház lesz az otthon (`cica.home` = ház-seed),
és a bútorok/játékok (a szekrény, díszfa mintájára) abba kerülnek. A pénzt a bútor-katalógus nyeli el.

## Kockázatok
- A bolt-szoba zsúfolt: az állványnak helyet kell találni a 520×380-as szobában is (a `shopLayout` tesztjei védik az átfedést).
- A ruha-rajz a kis alakon apró: egyszerű, jól felismerhető formák (sapka = piros fejfedő, kabát = lila, nadrág = kék).
