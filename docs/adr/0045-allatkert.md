# ADR-0045: Állatkert – kapibara és 10 egzotikus állat, etetés és simogatás

- Állapot: Elfogadva
- Dátum: 2026-12-25

## Kontextus
A felhasználó állatkertet kért kapibarával és még 10 egzotikus állattal, akiket etetni és simogatni lehet. A játékos 7 éves: kép + rövid, NAGYBETŰS szó, nincs büntetés, nincs pénz-feszültség.

## Döntés
- Új háztípus: `allatkert` (`World.HOUSE_TYPES[8]`, jele **ZOO**, zsiráf-ikon). A városi kiosztásban a `szalon` mintájára, a maradék jelöltekből (fölös lakóház, ismétlődő speciális, egyedi iroda / étterem) kap egyet; ahol nincs szabad jelölt, ott nincs (a gyárak, az utolsó lakóház és az egyedi speciálisok előnyben – az ipari negyed és a ≥ 3 speciális szabály megmarad). A `SPECIAL_TYPES`-ból kiszűrt.
- A szoba áruház-méretű (720–820 × 520–600). Egy elrendezés-forrás: `zooLayout(rw, rh)` (11 kifutó 4 oszlopban + eledel-láda + kijárat); a rajz (`drawZoo`), az `E` (`zooAct`/`zooTarget`) és az érintős E-gomb ebből olvas.
- Állatok (`ZOO`): kapibara, zsiráf, elefánt, oroszlán, zebra, majom, pingvin, flamingó, teknős, kenguru, panda; rajzuk `drawZooAnimal(id, x, y, s, flip, bob, fx)` (kód-rajz, lélegzés, rágás, boldog szemek).
- **Simogatás:** üres kézzel `E` a kifutó szélétől ≤ 44 px-en → szívek + hang („Prrr!”). **Etetés:** az eledel-ládából (`E`, üres kézzel) alma / banán / szőlő kerül a kézbe (ingyen), a kifutónál `E` megetetteti: az étel elfogy, az állat rág és szívek szállnak. Nem-étel a kézben: csak üzenet.
- Állapot: `zooMood[id] = { petT, fedT }` – csak futásidejű, nem mentett, nem hálózati; az állat sosem éhezik és nem lesz mérges.

## Elvetett alternatívák
- Kinti, kerítéses állatkert-terület a világban: sok új akadály/rajzlista-elem; a szoba-minta olcsóbb és jól tesztelt.
- Etetés pénzért vagy a hűtőből: feszültséget visz a játékba; a ládából kapott ingyen eledel egyszerűbb.

## Következmények
- (+) Új, látványos hely; a `*Layout`-minta szerint bővíthető (új állat: `ZOO` + `drawZooAnimal` ág).
- (−) Nem minden városban van állatkert; mentés nincs (az állat „emlékezete” nem marad meg).
