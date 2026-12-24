# Sziget, térkép és ipari negyed – tervezet

Dátum: 2026-12-24 · Megvalósítás: 0.28.0 · A hiteles tanyaudvar külön, következő terv (0.29.0, lásd lent).

## Cél és miért
A világ ma végtelen, ezért nincs térkép, és a gyerek számára túl nagy. A felhasználó: „kisebb terület is elég”, „kérek térképet”,
„legyenek gyárak sűrűbben”. Három összefüggő változás: **véges sziget, térkép, ipari negyed a városokban.**

## Döntések (a felhasználó „mehet”-jére, az ajánlott irányt követve; a ledgerben `Ruling:`)
- **Sziget = 5×5 régió:** a régióindexek `rx, ry ∈ [-2, 2]` (`C.ISLAND_MIN = -2`, `C.ISLAND_MAX = 2`, 1800 px/régió → x,y ∈ [-3600, 5400)).
  A kezdő város ((0,0) régió) megmarad. A településeknek a csomópont-eltolása (0,3–0,7 × 1800 ≥ 540 px) és a sugara (≤ 520) miatt
  a saját régiójukon belül van, ezért az éli régiók települései teljesen a szigeten vannak.
- **A sziget szélén tenger:** a parton túl nem lehet menni (láthatatlan fal + kirajzolt tenger), járművel, gyalog és csónakkal sem; az
  útkereső (`isBlocked`) és a koppintásos mozgás is tiszteli. A világ-lekérdezések (`housesIn`, `treesIn`, `roadsNear`, `signsIn`,
  `vehicleSlotsIn`, `boatSlotsIn`, `crossingsIn`, `lightsIn`, `terrainIn`/`circlesIn`) a szigeten kívül **üreset** adnak; a szigetről
  kivezető országút-szakaszok (ahol egy végponti régió kívül van) nincsenek.
- **Térkép (két rész):** kis térkép a bal felső sarokban (a környék + a játékos pontja, folyamatosan), és teljes térkép (`M`
  billentyű / HUD-gomb): a sziget útjai, tavai, a települések ikonnal (város/falu) és névvel, a játékos és a saját járművei, a
  kijelölt cél; a településre koppintás beállítja a koppintásos célt (az útkereső viszi oda). Statikus alapot offscreen vászonra
  cache-eljük; a pont dinamikus. Házban nincs kis térkép; a teljes térkép ott is nyitható (csak megnézni).
- **Ipari negyed:** minden városban a gyárak sűrűbben, **csoportosan** állnak: a város egyik felében (seedből: nyugat vagy kelet), a
  nem-lakóházak ~70%-a gyár; a város legalább 3 gyárat kap (ha elég ház van), a három gyárfajta (ruha/játék/telefon) a seedből
  keveredik (`factoryKind`, ADR-0028). A faluban gyár nincs (marad).
- **Következmény (elfogadva):** a települések/házak átrendeződnek → a ház-seed alapú mentések (hűtő, dísz, tanya) a megváltozott
  házaknál elárvulnak (nem sérülnek). A kezdő város neve/helye marad, az új sziget közepe.

## Nem cél (később)
Hiteles szabadtéri tanyaudvar (következő terv, `0.29.0`: gazdaház + istálló/csűr + karám + kerítéses, látható földek, kint sétáló állatok,
a falu szélén); szolgáltatás-munkák; kereskedelem; hang. Szerverváltozás nincs.

## Megközelítések
- **A) Lekérdezés-szűrés + fal (választott):** a világgenerátor a végtelen marad, a sziget szűrő a nyilvános lekérdezéseken és a
  mozgáson; kicsi, tesztelhető, a determinizmus megmarad.
- B) A generátort a szigetre írni át: tisztább, de a teljes `world.js` újraírása, nagy kockázat.
- C) Csak térkép a végtelen világra: nem teljesíti a „kisebb terület” kérést.
