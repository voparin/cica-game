# ADR-0041: Valódi átöltöző – fürdőruha, a ruha a fülkében marad

- Állapot: Elfogadva
- Dátum: 2026-12-25

## Döntés

- A strandi fülkében az `E` nem panelt nyit, hanem átöltöztet (`openCabin` → `changeClothes`): fürdőruhára váltáskor a viselt ruhák a fülkében maradnak (`stash`), `swim = true`; második `E`-re visszakapod őket.
- Fürdőruhában az `outfitCode()` `'f'` (a `drawPerson` csupasz lábat, rózsaszín felsőt és türkiz alsót rajzol); a hálózaton a meglévő `legs` mezőben megy, a `cleanOutfit` átengedi az `'f'`-et. Nincs szerverváltozás.
- Mentés: a `packClothes` a fülkében lévő ruhákat „viseltként” menti + `swim: true`; az `applyClothes` visszaállítja. A boltban fürdőruhában vásárolt/felvett ruha a `stash`-be kerül.
- Bicikliből nem lehet átöltözni („ELŐBB SZÁLLJ KI A BICIKLIBŐL”). Ingyenes, nincs büntetés.
