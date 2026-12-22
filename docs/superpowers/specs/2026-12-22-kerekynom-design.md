# Keréknyom a mezőn – rövid terv

**Cél (a felhasználó szavaival):** ha letér az útról az autó, látsszon a nyoma a mezőn, ahogy megy, amíg nem tér vissza az útra; visszatérés után lassan halványuljon el (a felhasználó jóváhagyta: „lassú halványítás").

**Megközelítés (egyetlen értelmes út):** kliens-oldali, a játékos járművének (kind 'auto') útról letért szakaszairól két keréknyom-csík; nincs szerver-/protokollváltozás, a nyom nem mentődik.

**Szabályok:**
- Nyom akkor keletkezik, ha a játékos autóban ül, mozog (sebesség > kis küszöb), és a helye nem úton van (`World.onRoad` hamis), nem tavon/hegyen; a ló nem hagy nyomot (egyelőre csak autó).
- Minden ~14 px megtett út után (nem képkockánként) új pontpár (bal/jobb kerék, a jármű tengelyéhez képest ±~18 px), korlátos számú pont (pl. ≤ 600 összesen; a legrégebbi esik ki).
- A nyom folyamatosan látszik, amíg az autó off-road van. Amikor visszatér az útra (vagy kiszáll), a nyom alfája ~6 mp alatt lineárisan 0-ra csökken, majd törlődik. Ha közben újra letér, új nyom indul (a halványuló régi mellett).
- Rajz: a talajra (az utak után, a rajzlista előtt), két összefüggő sötétebb csík (a talajszínhez illő, félig átlátszó barna/sötétzöld), izometrikus vetítéssel (`worldToScreen` z=0); csak a nézetben lévő pontok.
- Teljesítmény: házanként/képkockánként korlátos rajzmennyiség (≤ ~1200 szakasz); a smoke perf-határok érvényben (≤ 6 / 4K ≤ 10 / drawCity 4K ≤ 30 ms).
- Determinisztikus (nincs Math.random); a nyom állapota tisztán a játékos mozgásából jön.

**Nem cél:** más játékosok/forgalmi autók/ló nyoma, hálózati szinkron, mentés, hó/sár-fajták.
