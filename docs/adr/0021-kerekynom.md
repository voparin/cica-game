# ADR-0021: Keréknyom a mezőn (kliens-oldali, a játékos autójának letért szakaszaiból)

- **Státusz:** Elfogadva
- **Dátum:** 2026-12-22

## Kontextus
Kérés: ha az autó letér az útról, látsszon a nyoma a mezőn, ahogy megy, amíg nem tér vissza az
útra; a nyom utána lassan halványodjon el. Korlát: nincs szerver-/protokollváltozás, a `world.js` és
a `World` megosztott objektumai nem változnak, a smoke perf-határok érvényesek (≤ 6 ms / 4K ≤ 10 ms /
drawCity 4K ≤ 30 ms). A tervet lásd: `docs/superpowers/specs/2026-12-22-kerekynom-design.md`.

## Döntés
- **Kliens-oldali, nem mentett, nem hálózati állapot a `game.js`-ben:** `tracks = { strokes, cur }`.
  Egy *stroke* egy összefüggő off-road szakasz: `{ pts: [{ lx, ly, rx, ry }], fade }` (pontpár =
  bal/jobb kerék világ-koordinátában; `fade` = -1, amíg tart, különben a visszatérés óta eltelt mp).
  Tisztán a játékos mozgásából jön (nincs véletlen, nincs óra), determinisztikus.
- **`updateTracks(dt)`** (a `frame`-ben az `updateDriving` után, házban is, hogy a halványodás menjen):
  nyom akkor nő, ha a játékos autóban (`kind 'auto'`) ül, nincs házban, `|speed| > TRACK_MIN_SPEED` (20),
  a helye nem úton van (`World.onRoad` hamis) és nem tó-/hegykörben (`World.circlesIn`). Minden
  `TRACK_STEP` = 14 px megtett út után új pontpár (nagyobb lépésnél az utolsó pártól 14 px-enként
  interpolálva), a tengelyre merőlegesen ±`TRACK_HALF` = 18 px-re; a `TRACK_MAX` = 600 pontpár fölött a
  legrégebbi esik ki. Álló autónál a szakasz tart, de nem nő. Úton, kiszállva, lóra/gyalog váltva vagy
  házban a tartó szakasz lezárul (`fade = 0`): alfája `TRACK_FADE` = 6 mp alatt lineárisan 0-ra csökken
  (`trackAlpha`), majd a szakasz törlődik. Újra letérve új szakasz indul a halványuló mellett. Az
  `TRACK_JUMP` (112 px) feletti ugrás (teleport) új szakaszt kezd.
- **`drawTracks()`** a `drawCity`-ben a `drawRoads` után, a rajzlista előtt: a nyom a talajon fekszik,
  ezért minden álló/mozgó alatt van, és a `buildDrawList`-be nem kerül. Szakaszonként két csík (bal/jobb
  kerék), `worldToScreen`-nel azonos izo-vetítéssel (`scrX`/`scrY`, z = 0), sötétbarna (`58,40,24`),
  félig átlátszó; a nézeten kívüli pontoknál az út megszakad (`boxOffScreen`), így legfeljebb 2 × 600
  szakasz rajzolódik; üres nyomnál a függvény azonnal visszatér.
- Tesztelhetőség: a `G`-n `updateTracks`, `drawTracks`, `resetTracks`, `trackCount`, `trackAlpha`,
  `tracks`, `TRACK_*`; a tesztek a `tests/smoke.test.js`-ben.

## Elvetett alternatívák
- **A nyom a hálózaton / a többi autóé is:** a protokoll és a szerver módosítása kellene, a többi
  játékos pozíciója csak ~`NET_SEND`-enként érkezik; nem cél.
- **A nyom a rajzlistában:** a talajon fekvő csík soha nem takarhat; külön rajzlista-típus és
  mélységrendezés felesleges költség lenne.
- **Képkockánkénti pont / ctx-rajzolás offscreen vászonra:** a halványodás és az 600-as korlát egyszerűbb
  a pontlistával; az offscreen vászon a kamera mozgásával újrarajzolást igényelne.
- **A ló is hagy nyomot:** egyelőre nem cél (patanyom más rajzot kívánna).

## Következmények
- (+) Egyszerű, korlátos (≤ 600 pontpár, ≤ 1200 szakasz/képkocka), a perf-határokat nem érinti
  (4K-ban a tele nyom rajza ~0,1 ms); nincs szerver-kiadás, nincs mentett adat.
- (−) A nyom a kamerával együtt a talajra rajzolódik az utak után, így az útra való visszatérésnél a
  halványuló csík kissé ráléphet az úttest szélére.
- (−) A nyom nem mentődik: újratöltéskor eltűnik; mások nem látják.
- (−) A nyom legfeljebb 600 pontpár (~8400 px): a legnagyobb sebességgel (520 px/s) ~16 s alatt telik
  meg, utána a legrégebbi szakasza kiesik.
