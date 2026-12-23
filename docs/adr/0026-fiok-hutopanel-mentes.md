# ADR-0026: Hűtő-panel és fiókos játékállás-mentés (kliens + a meglévő szerver-protokoll)

- **Státusz:** Elfogadva
- **Dátum:** 2026-12-23

## Kontextus
Kérés: a hűtőt ki lehessen nyitni, és látszódjon, mi van benne; ha valaki bejelentkezik valahonnan, a játék
jegyezze meg, amit csinált (mennyi pénze van, mi van a hűtőjében). A szerver már tudott fiókot
(`register`/`login`/`auth`/`save`, HMAC-aláírt jegy, `progress` ≤ 50 000 karakter, `rev`), de a kliensnek
nem volt belépő felülete és mentés-szinkronja; a gazdasági állapot csak `localStorage`-ban élt (ADR-0023).

## Döntés
- **Hűtő-panel:** az `E` a hűtőnél kinyitja a panelt (`player.fridgeOpen`, `menuKind()` = `'hut'`), így a
  menü közös vezérlése él (`menuNav`/`menuConfirm`/`menuTap`/`menuLayout`, `roomView`). A sorok (`fridgeRows(seed)`):
  kézbeli étel visszatevése, a hűtő fajtái (kivesz a kézbe), a szatyor fajtái (betesz a hűtőbe), „Bezárom”;
  fajtánként ikon és darabszám (`drawFridgePanel`). A hűtő ajtaja a szobában is nyitva látszik a tartalmával.
  A panel bezárul oldalra lépésre, koppintásra máshová, kilépésre/belépésre; nyitva a fel/le nem mozgat. A régi
  gyors művelet (`useFridge`) megmaradt (tesztek, szabály nem változott).
- **Szerverváltozás nincs.** A kliens a meglévő protokollt használja. A mentés `progress` blobja:
  `{ rev, money, bag, hand, fridges, xmas, snowmen }`. A kérés `t` kulcsa elöl áll (`{"t":"save"…`), mert a
  szerver csak így fogad 2048 karakternél nagyobb üzenetet. A méret korlátos: legfeljebb `ACCT_SYNC_MAX` = 150
  ház hűtője és fája megy föl (a helyi mentés ennél többet is megtart); a smoke és a szerverteszt méri.
- **Belépés:** DOM-gomb jobb felül („👤 Belépés”) + panel (név, jelszó, Belépés / Regisztráció / Kilépés). A
  gépelés nem játékparancs (a `keydown` szűri az `INPUT` célt). Jelszó csak a szerverre megy, a kliens nem
  tárolja; a `cica.acct` kulcs: `{ name, token, rev, dirty }`. Google-belépés kliens-oldali azonosító híján nincs.
- **Konfliktus (rev):** belépéskor/regisztrációkor a **szerver állása nyer**, ha van; ha a fiók még üres, a helyi
  állás feltöltődik. Újratöltéskor (token, `auth`) a **nagyobb rev nyer**; azonos revnél a helyi, el nem
  mentett változás (`dirty`) marad és feltöltődik. Ha a mentésre `stale` jön (másik eszközön újabb állás),
  a kliens letölti és elfogadja a szerver állását. A mentés változás után legfeljebb 5 mp-enként, válaszig
  egy üzenet (`acctTick`), oldal elhagyásakor (`pagehide`) azonnal.
- **Tisztítás:** minden bejövő állás ugyanazon a korlátos úton megy, mint a helyi mentés (`applyEconomy`:
  `Number.isSafeInteger`, pénz ≤ 1e9, szatyor ≤ 99/fajta, hűtő ≤ 24, csak számjegy-kulcs, nincs `__proto__`,
  ismeretlen fajta kiesik; hóemberek: `cleanSnowmen`).
- **Kijelentkezés:** `logout` üzenet, a token és a fiók törlődik, a játék **alapállapotra áll** (500 Ft, üres
  szatyor/hűtő/fák/hóemberek), hogy a fiók állása ne maradjon a gépen és ne szivárogjon át másik fiókra.
- Az idő-megállítás és a `?ido=` munkamenet hóemberei nem szinkronizálódnak.

## Következmények
- Egy belépett játékos pénze, szatyra, hűtői, díszei és hóemberei bármelyik eszközről visszajönnek.
- Offline játék közben szerzett állást a belépés felülírja (a szerver nyer) – ez tudatos, egyszerű szabály.
- Két eszközön egyszerre játszva az utolsó mentő nyer (a másik `stale`-t kap és letölti az újat).
- Vendég (nincs belépve) továbbra is csak helyben ment; semmi nem megy a szerverre.
