# ADR-0056: Napi akció a boltban, plakátokon

- Állapot: Elfogadva
- Dátum: 2026-12-26

## Kontextus
A felhasználó kérése: minden nap legyen néhány akciós termék a boltban, a soroktól balra vagy jobbra, szép plakátokon jelezve.

## Döntés
- `saleOf(seed, cyc)`: tiszta függvény; játékbeli naponként és boltonként 4 áru (egy élelmiszer a kapható készletből, egy ruha, két holmi külön részlegből). Nincs mentés, nincs hálózat.
- Az akció belépéskor rögzül (`player.inHouse.sale`), így vásárlás közben nem változik az ár, éjfélkor sem.
- **Ár:** −40%, tízesre felfelé (`salePrice`), így a bolt visszavételi ára (`SELL_PRICE`) mindig alacsonyabb. Minden fizetés a `priceOf(id)`-t használja.
- **Plakátok:** `salePosters(w, h, r)` a rajz és a koppintás közös forrása; a szoba két szélén kettő-kettő. Ha a szél 56 px-nél keskenyebb plakátot adna, elmarad; a polcon a sárga háttér akkor is jelzi az akciót.

## Következmények
- (+) Új áru magától bekerülhet az akcióba.
- (−) Bolti árat közvetlenül a `FOODS` / `CLOTHES` / `DECOR` táblából olvasni nem szabad.
