# ADR-0069: Szépítés: megvehető díszek a boltokba és a BOLTSOR-ra

- Állapot: Elfogadva
- Dátum: 2026-12-29

## Kontextus
A felhasználó kérése: a boltokat és a BOLTSOR-t lehessen szépíteni `R` betűvel, mint az `E`; legyenek mintás falak (macska, kutya, kapibara) és karácsonyi díszek. Az árakat és a díszek listáját jóváhagyta.

## Döntés
- **Lap (`szepit.js`):** `R` vagy 🎨 gomb. A boltban az adott bolt, a csarnokban a sor díszei. Két lap: 🎨 DÍSZEK, 🎄 KARÁCSONY. DOM-panel, mint a táska; nyitva a játék áll.
- **Vásárlás:** fix ár, egyszer kell megvenni. Le- és feltenni, színt cserélni ingyen lehet. A díszek csak látványt adnak, a fizetséget nem változtatják. A szívekért járó díszek megmaradnak.
- **Karácsony:** egész évben megvehető, és egy gombbal mind fel- vagy levehető. Nem kötődik a játékbeli télhez, mert az csak 8 percig tart.
- **Hely:** a csarnok két széle 100-100 px-szel szélesebb, ott állnak a nagy díszek. A boltban minden dísz a vevő, a buborék és a termék mögé rajzolódik; a falminta halvány, hogy a számok olvashatók maradjanak.
- **Padló:** a boltban a pult takarja, ezért a minta a pult elején és a kirakatban látszik.
- **Mentés:** településenként és boltonként, a `packBiz` `disz` mezőjében; díszenként egy jel a táblák sorrendjében, hogy a fiók mérethatárába minden sor beleférjen. Tisztított betöltés. Szerverváltozás nincs.

## Elvetett alternatívák
- Több pénz a szép boltban: a dísz kötelezővé válna.
- Névvel mentett díszek: 25 teli sornál túllépné a fiók 45 000 karakteres határát.

## Következmények
- (−) Új dísz csak a tábla végére kerülhet, különben a régi mentések elcsúsznak.
- (−) Ha minden dísz fent van, a kirakatban csak kettő-kettő látszik belőlük.
