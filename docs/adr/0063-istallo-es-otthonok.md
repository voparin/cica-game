# 0063. Istálló bérelhető lovakkal és saját otthon minden településen

- Állapot: Elfogadva
- Dátum: 2026-12-27

## Kontextus

A felhasználó kérése: a lovak ne álljanak gazdátlanul az utak mellett, hanem istállóból lehessen lovat bérelni; és minden faluban, városban legyen egy ház, ahol a játékos lakik.

## Döntés

- **Telkek:** a `buildTownHouses1` legvégén (`finish`) minden település új `istallo` házat kap, ahol pedig nincs lakóház (a legtöbb falu), ott új lakóház is épül. Mindkettő ÚJ ház, így a meglévő házak és a hozzájuk kötött mentések nem változnak. Az istálló legfeljebb a `TOWN_PAD` sávjáig (100 px) lóghat túl a korongon, azon kívül már a vasút fut. Tanyaudvarba nem épül.
- **Otthon:** a település legkésőbb épült olyan lakóháza, ahol az OTTHON tábla nem takar másikat, `home: true` jelzést kap. Az `isHome(h)` igaz a jelzett házakra és a korábban választott otthonra (`home.seed`) is. A tábla OTTHON (`signFor`). A bútor (`decor`) közös, a hűtő és a karácsonyfa házanként külön marad.
- **Lovak:** a `buildVehicles` a régi kiosztást számolja, de a lovakat a végén kiszűri, így az autók helye és azonosítója változatlan (két parkoló autó helyére ház épült, azok elmaradnak; néhány liget-fa is odébb került). A mentésből a `v_…` azonosítójú lovak kimaradnak, a megvettek (`own:<n>`) megmaradnak.
- **Bérlés** (`stable.js`): a bérelt ló közönséges mozgatott jármű, az id-je `RENT_HORSE`. Egyszerre egy van. Ára 50 Ft, nincs időkorlát és büntetés. A ló a pályáktól távol áll ki (`vehicleSpotNear`). Visszaadás lóháton bármelyik istálló ajtajánál (bérlés után csak akkor, ha a ló már eltávolodott onnan) vagy gyalog az üres állásnál. Új bérléskor az előző hazamegy. Hálózati és szerverváltozás nincs, a fiókkal nem szinkronizálódik.

## Következmények

- Ahol csak egy lakóház van, ott az a játékos otthona, ezért abban a településben nem lakik család. Családok azokban a településekben maradnak, ahol több lakóház van.
- A világ felépítése kissé lassabb (a szigeten kb. 0,4 → 0,55 mp).
- A „KELL EGY OTTHON” üzenet megszűnt, mert otthon mindig van.
