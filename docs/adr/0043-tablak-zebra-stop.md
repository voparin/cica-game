# ADR-0043: Iskola-zóna és zebra, kanyar-nyilak, STOP és főút tábla

- Állapot: Elfogadva
- Dátum: 2026-12-25

## Döntés

- A `world.js` `buildExtras(rx, ry)` (régiónként, cache-elt, befagyasztott) adja a táblákat (`signsIn` részeként, azonosító `t_x_<rx>_<ry>_<fajta><n>`; a `isleSignsIn` a régió saját táblájaként kezeli) és a zebrákat (`World.zebrasIn(cx, cy, r)` → `{id, x, y, a, w, l}`).
- **Iskola-zóna:** minden iskola ajtajához legközelebbi úton egy gyalogátkelő (fehér csíkok az úttesten, `drawZebras`, a talajon, az utak után) és mindkét irányból egy `iskola` tábla (piros háromszög, két gyerek kézen fogva) – a hely szabad (`signFree`), több távolságot és oldalt is kipróbál.
- **Kanyar-nyíl** (`kanyar`, `text` `'L'`/`'R'`): a saját (`e_`, `s_`) országutak éles (±180 px-es szakaszon ≥ 0,6 rad) kanyarjainál, a kanyar külső oldalán, legalább 500 px távolságra egymástól, a városon kívül; sárga tábla fekete nyíllal.
- **STOP / főút:** a táj csomópontjain (nem város, ≥ 3 ide futó országút) a legszélesebb útra `fout` (sárga rombusz), a többire `stop` (piros nyolcszög) tábla, a csomópont előtt 110 px-szel a jobb oldalon. A forgalom a csatlakozásnál már eddig is lassít és vár, ha foglalt a célszakasz (ADR-0042), külön STOP-szabály nincs.
- Nincs szerver-, mentés-, hálózati változás. A zebra a rajzban talajelem, nem akadály.

## Nem része (nyitott)

- **Körforgalom:** a főcsomópontok geometriájának (utak, forgalom, útkereső) átalakítását igényli – külön ADR. A **vészvillogó sárga lámpa** és a **villogó sebességmérő** sincs megcsinálva.
- A forgalmi autók a zebrán csak az eddigi gyalogos-szabály szerint állnak meg (a játékos az úton, a sávjukban).
