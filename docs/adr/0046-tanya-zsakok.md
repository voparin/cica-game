# ADR-0046: Tanya – takarmány-zsák, termék-zsák, hímzett tojás, vaj és smoothie

- Állapot: Elfogadva
- Dátum: 2026-12-25

## Kontextus
A felhasználó két zsákot kért a tanyára: az egyikbe több állatnak való takarmányt lehet gyűjteni és egyesével megetetni, a másikba az állatoktól kapott holmit; a termék-zsák hazavihető és otthon kirakható. A tyúk karácsonyi mintás hímzett tojást adjon, a tehén felváltva tejet, vajat és smoothie-t pohárban.

## Döntés
- **Takarmány-zsák** (`player.feedSack`, ≤ `FEED_SACK_MAX` = 8): a láda `E`-je egy adagot tesz bele (`useFeedBox`); `feedAnimal` egy adagot használ (a régi kézbeli `takarmany` is működik, és a ládánál a zsákba kerül).
- **Termék-zsák** (`player.prodSack`, ≤ `PROD_SACK_MAX` = 12 darab): a `collectAnimal` ide gyűjt (nem a szatyorba); tele zsáknál a termék az állatnál vár (nincs veszteség, nincs büntetés).
- **Hazavitel:** a zsák a játékoson marad kilépés után is; lakóházban a konyhaasztalnál `E` (üres kézzel) kirakja (`unloadProd`): a termékek a hűtőbe kerülnek (ami nem fér, a zsákban marad), és az asztalon látszanak (legfeljebb 6 darab, `drawKitchenTable`).
- Új ételek (`FOODS`): `himtojas` (hímzett tojás: piros, zöld fenyők, arany csillag), `vaj`, `smoothie` (pohár, szívószál). A tyúk `himtojas`-t ad (a `himtojas`, `vaj` és `smoothie` a boltban eladható, a `SELL_PRICE`-ban a bolti ár fele); a tehén `COW_CYCLE` = tej → vaj → smoothie, az állat `n` számlálója (mod 3) viszi a sort; a régi mentés tojásai a szatyorban megmaradnak.
- Mentés: `cica.sacks` (`packSacks`/`cleanSacks`/`applySacks`, korlátos), a fiók-szinkronban `sacks`; a tanya mentési alakja az állatoknál egy 3. elemmel (`n`) bővült, a régi 2 elemű alak is betölthető.

## Elvetett alternatívák
- A szatyorba gyűjtés: nem különül el a hazavihető tanya-holmi, és a boltban eladható szatyor-készletet keverné.
- Külön asztal-állapot (mentve): a hűtő + az asztalon a hűtő tartalmának megjelenítése egyszerűbb és már mentett.

## Következmények
- (+) Egy menetben több állat etethető; a tanya és az otthon összeér.
- (−) A fiók-szinkron legrosszabb esete 11 fajtás hűtőkkel nagyobb: a méret-őr előbb a tanyákat, majd a fák végét hagyja ki.
