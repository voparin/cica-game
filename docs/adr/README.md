# Architekturális döntések (ADR)

Itt van naplózva minden architekturális döntés: mit, miért és milyen alternatívák helyett választottunk.
Új döntéshez másold a [template.md](template.md)-t a következő sorszámmal, és vedd fel az alábbi táblázatba.

| # | Döntés | Státusz | Dátum |
|---|---|---|---|
| [0001](0001-bongeszos-jatek-tiszta-html-javascript-canvas.md) | Böngészős játék tiszta HTML + JavaScript (Canvas 2D) alapon | Elfogadva | 2026-11-17 |
| [0002](0002-tobbjatekos-szerver-websockettel.md) | Többjátékos szerver WebSockettel, függőség nélkül | Elfogadva | 2026-11-17 |
| [0003](0003-cella-alapu-determinisztikus-generalt-varos.md) | Cella-alapú, determinisztikus, generált város | Részben felváltva: [ADR-0017](0017-regio-alapu-vilag.md) | 2026-11-17 |
| [0004](0004-kozos-iranyitott-jarmufizika-es-be-felszallas.md) | Közös, irányított járműfizika és E-s be-/felszállás | Elfogadva | 2026-11-17 |
| [0005](0005-hazak-belseje-kulon-szoba.md) | Házak belseje külön koordináta-rendszerű szobaként | Elfogadva | 2026-11-17 |
| [0006](0006-izometrikus-2-5d-vetites.md) | Izometrikus 2.5D vetítés | Elfogadva | 2026-11-17 |
| [0007](0007-y-rendezett-takaras.md) | Y-rendezett (mélység szerinti) rajzolás a takaráshoz | Elfogadva | 2026-11-17 |
| [0008](0008-hazak-vizualis-valtozatossaga.md) | Házak vizuális változatossága a seedből | Elfogadva | 2026-11-17 |
| [0009](0009-mozgatott-jarmuvek-tartos-helye.md) | Mozgatott járművek tartós helye (localStorage) | Elfogadva | 2026-11-17 |
| [0010](0010-haztipusok-es-berendezett-lakoszoba.md) | Háztípusok és berendezett lakószoba | Elfogadva | 2026-11-17 |
| [0011](0011-hazrajz-javitas-es-nagy-ajto.md) | Házrajz javítás (kamera felőli falak) és nagy ajtó | Elfogadva | 2026-11-17 |
| [0012](0012-fak-es-koborlo-allatok.md) | Fák (ütközéssel) és kóborló állatok | Elfogadva | 2026-11-17 |
| [0013](0013-szoba-interakciok-es-halo-mezok.md) | Szoba-interakciók és a hold/bed hálózati mezők | Elfogadva | 2026-11-17 |
| [0014](0014-megosztott-letett-targyak.md) | Megosztott, perzisztens letett tárgyak (az első közös világállapot) | Elfogadva | 2026-11-18 |
| [0015](0015-iskolai-szo-es-matek.md) | Iskolai szó és matek – futásidejű, váltakozó tartalom | Elfogadva | 2026-11-18 |
| [0016](0016-erintos-bemenet-es-utkereses.md) | Érintős bemenet és útkeresés (telefonon játszható) | Elfogadva | 2026-12-18 |
| [0017](0017-regio-alapu-vilag.md) | Régió-alapú világ: városok, kanyargós utak, táj, táblák (az ADR-0003 rács-modelljét váltja) | Elfogadva | 2026-12-22 |
| [0018](0018-atkelo-allatok-es-lampak.md) | Átkelő állatok, vadveszély-táblák és közlekedési lámpák (determinisztikus, a `world.js`-ből) | Elfogadva | 2026-12-22 |
| [0019](0019-epulet-funkcio.md) | Funkciót mutató épületek: tető-felépítmények és falrészletek (egy forrás: `houseFeatures`) | Elfogadva | 2026-12-22 |
| [0020](0020-forgalom-es-autotipusok.md) | Szabálykövető forgalom (kliens-oldali szimuláció), lányos autómodellek, legalább 3 speciális ház településenként | Elfogadva | 2026-12-22 |
| [0021](0021-kerekynom.md) | Keréknyom a mezőn: a játékos autójának letért szakaszai (kliens-oldali, nem mentett) | Elfogadva | 2026-12-22 |
| [0022](0022-csonak.md) | Csónak a tóban: a víz a tó-körök uniója, a csónak a vízben marad (nincs szerverváltozás) | Elfogadva | 2026-12-22 |
| [0023](0023-bolt-es-konyha.md) | Bolt kosárral és pénztárral, pénztárca, nagyobb otthon konyhával (kliens-oldali gazdaság, localStorage, nincs szerverváltozás) | Elfogadva | 2026-12-23 |
| [0024](0024-ules-menu-szoves-npc.md) | Oldal-helyes ülés, étterem-menü, szövés a gyárban, NPC-k a szobákban (kliens-oldali, nincs szerverváltozás) | Elfogadva | 2026-12-23 |
| [0025](0025-napszak-evszak-hoember.md) | Napszak, évszak, őszi szél, hóember, megállítható idő (kliens-oldali, a közös világórából, nincs szerverváltozás) | Elfogadva | 2026-12-23 |
| [0026](0026-fiok-hutopanel-mentes.md) | Hűtő-panel (kinyitható hűtő) és fiókos játékállás-mentés (pénz, szatyor, hűtő, díszek, hóemberek; a meglévő szerver-protokollon, nincs szerverváltozás) | Elfogadva | 2026-12-23 |
| [0027](0027-falu-tanya.md) | Falvak, tanya (vetés, öntözés, aratás, tyúk/tehén), eladás a boltban; a tanya mentése és fiók-szinkronja (kliens-oldali, nincs szerverváltozás) | Elfogadva | 2026-12-24 |
| [0028](0028-gyarfajtak.md) | Gyárfajták (ruha-, játék-, telefongyár) a ház seedjéből, 14 termék ikonnal, számláló és külső táblák (kliens-oldali, nincs szerverváltozás; módosítja: ADR-0024) | Elfogadva | 2026-12-24 |
| [0029](0029-sziget-terkep-ipari-negyed.md) | Véges sziget (5×5 régió), tenger és part, kis és teljes térkép (`M`), ipari negyed a kis városokban, kényszerített tó a csónaknak (kliens-oldali, nincs szerverváltozás) | Elfogadva | 2026-12-24 |
| [0030](0030-tanyaudvar.md) | Szabadtéri tanyaudvar a falu északi sorában (kerítés, látható ágyások, kint kószáló állatok; felváltja a szoba-alapú tanyát, kliens-oldali, nincs szerverváltozás) | Elfogadva | 2026-12-24 |
| [0031](0031-ruhak.md) | Ruhák a boltban (a gyár termékei megvehetők és felvehetők; kinézet, hálózat a `legs` mezőn, mentés; kliens-oldali, nincs szerverváltozás) | Elfogadva | 2026-12-24 |
| [0032](0032-jarmuszalon.md) | Járműszalon (új háztípus városonként egy): saját autó / ló vásárlása, a jármű a szalon előtt áll (kliens-oldali, nincs szerverváltozás) | Elfogadva | 2026-12-24 |
| [0033](0033-otthon-butor.md) | Otthon („ITT LAKOM”) és bútor: bútor a boltban, elhelyezés az otthon 6 helyére, mentés + fiók (kliens-oldali) | Elfogadva | 2026-12-24 |
| [0034](0034-iskola-feladatok.md) | Iskolai feladatok: kép–szó, betű-vadászat, számolás képekkel; csillag, jutalom, jelvény, 2. szint (kliens-oldali) | Elfogadva | 2026-12-24 |
| [0035](0035-strand.md) | Homokos strand: napágyak, fagyis kocsi, bérelhető vízibicikli bóják között, átöltöző fülke (egy strand a kezdőváros mellett, kliens-oldali) | Elfogadva | 2026-12-25 |
| [0036](0036-aruhaz.md) | Áruház: nagy bolt, 5 polc, négy részleg-panel (bútor, elektro, barkács, sport), kiállítótér, szezonális készlet (kliens-oldali) | Elfogadva | 2026-12-25 |
| [0037](0037-strand-sziget.md) | Nagyobb strand és öböl, sziget ugrálóvárral (vízibiciklivel), homokvár-építés (kliens-oldali) | Elfogadva | 2026-12-25 |
| [0038](0038-tanya-szoba-kezek.md) | A szoba-tanya visszatér (a kinti udvar kikapcsolva); a játékos kezei látszanak és munka közben mozognak | Elfogadva | 2026-12-25 |

| [0039](0039-nyul-barany.md) | Valódibb tyúk, nyulak és bárányok a tanyán (csokinyuszi, vattacukor) | Elfogadva | 2026-12-25 |
| [0040](0040-busz-vonat.md) | Menetrendszerinti busz és vonat, felszállás és ablakból nézhető táj | Elfogadva (a körjáratok: 0049) | 2026-12-25 |
| [0041](0041-atoltozo.md) | Valódi átöltöző: fürdőruha, a ruha a fülkében marad | Elfogadva | 2026-12-25 |
| [0042](0042-forgalom-tablak.md) | Sebességkorlát-táblák (30 / 60–70), nem eltűnő és nyugodtabb forgalom, az úton kívül parkoló járművek | Elfogadva | 2026-12-25 |
| [0043](0043-tablak-zebra-stop.md) | Iskola-zóna és zebra, kanyar-nyilak, STOP és főút tábla | Elfogadva | 2026-12-25 |
| [0044](0044-kinti-udvar-kod-torles.md) | A kikapcsolt kinti tanyaudvar kódjának törlése | Elfogadva | 2026-12-25 |
| [0045](0045-allatkert.md) | Állatkert: kapibara és 10 egzotikus állat, etetés és simogatás | Elfogadva | 2026-12-25 |
| [0046](0046-tanya-zsakok.md) | Tanya: takarmány-zsák és termék-zsák (hazavihető), hímzett tojás, vaj, smoothie | Elfogadva | 2026-12-25 |
| [0047](0047-csaladok-a-hazakban.md) | Családok a lakóházakban: díszítés, társasjáték, étkezés, alvás – a játékos csatlakozhat | Elfogadva | 2026-12-25 |
| [0048](0048-tobb-etterem.md) | Sűrűbb éttermek: minden városban (átalakítással vagy új házzal), a települések ~60%-ában | Elfogadva | 2026-12-25 |
| [0049](0049-korjaratok.md) | Körút, körjárati busz (buszsáv) és vonat (saját sín), átszálló pontok | Elfogadva | 2026-12-25 |
| [0050](0050-vasuti-atkelok.md) | Vasúti átkelők sorompóval és lámpával, különálló buszsáv, ízelt szerelvény | Elfogadva | 2026-12-25 |
| [0051](0051-belso-nezet.md) | Belső nézet a buszból és a vonatból: perspektivikus kép a 2D vásznon | Elfogadva | 2026-12-25 |
| [0052](0052-aruhaz-kosar-huto.md) | Áruház polcokon, egy kosárral és pénztárral; ikonos hűtő; ami nálad van, látszik | Elfogadva | 2026-12-25 |
| [0053](0053-nagy-strand-fokak.md) | Nagyobb strand és öböl, fókák szigete | Elfogadva | 2026-12-25 |
| [0054](0054-fordulok.md) | Fordulók a zsákutcák végén, hogy az autók ne tűnjenek el | Elfogadva | 2026-12-26 |
| [0055](0055-allatkert-belulrol.md) | Állatkert belülről: a kifutóban az állat szintjén; a tanyai termék is ennivaló | Elfogadva | 2026-12-26 |
| [0056](0056-napi-akcio.md) | Napi akció a boltban, plakátokon | Elfogadva | 2026-12-26 |
| [0057](0057-korforgalmak.md) | Körforgalmak működő szökőkúttal | Elfogadva | 2026-12-26 |
| [0058](0058-vadak-a-palyan.md) | Vadak ugranak a vonat és a busz elé | Elfogadva | 2026-12-26 |
| [0059](0059-sugo.md) | Mindenütt elérhető, helyzetfüggő súgó verzióval | Elfogadva | 2026-12-26 |
| [0060](0060-taskam.md) | TÁSKÁM: egy gomb és egy lap mutatja, mi van nálad | Elfogadva | 2026-12-26 |
| [0061](0061-sajat-boltok.md) | Saját boltok: a BOLTSOR üzletei | Elfogadva | 2026-12-26 |
| [0062](0062-ligetek-es-atszallas.md) | Ligetek az átfutó állatoknak, a busz bevárja a vonatot | Elfogadva | 2026-12-27 |
| [0063](0063-istallo-es-otthonok.md) | Istálló bérelhető lovakkal és saját otthon minden településen | Elfogadva | 2026-12-27 |
| [0064](0064-arlista.md) | ÁRLISTA: a BOLTSOR árai átírhatók | Elfogadva | 2026-12-27 |
| [0065](0065-szuloi-menu.md) | Rejtett szülői menü: pénz, boltsor, idő, tanya, iskola | Elfogadva | 2026-12-27 |
| [0066](0066-tanulas-a-boltokban.md) | Tanulás a boltokban: a feladat maga a munka | Elfogadva | 2026-12-27 |
| [0067](0067-konyvesbolt.md) | KÖNYVESBOLT: délelőtt írás, délután eladás | Elfogadva | 2026-12-28 |
| [0068](0068-boltsor-mindenhol-hang-fizetes.md) | BOLTSOR minden településen, hangok, képes fizetés | Elfogadva | 2026-12-29 |
| [0069](0069-szepites.md) | Szépítés: megvehető díszek a boltokba és a BOLTSOR-ra | Elfogadva | 2026-12-29 |
| [0070](0070-elethu-hangok.md) | Élethű, a helyzethez illő hangok a boltokban | Elfogadva | 2026-12-29 |
| [0071](0071-masodik-boltsor.md) | Soronként más boltok: a második BOLTSOR hét új üzlete | Elfogadva | 2026-12-30 |
| [0072](0072-bank.md) | BANK: ügyfelek a pultnál, saját betét és részvény | Elfogadva | 2026-12-30 |
| [0073](0073-szolgaltatasok.md) | Szolgáltatások: mosoda, szerviz, nyomozóiroda | Elfogadva | 2026-12-30 |
| [0074](0074-temas-boltsorok.md) | Témás boltsorok és posta | Elfogadva | 2027-01-01 |
| [0075](0075-uj-temak-es-nyitasi-szabaly.md) | Jövő és űr, mesevilág, múzeumok; az első bolt bárhol nyitható | Elfogadva | 2027-01-01 |
| [0076](0076-turabolt.md) | Kemping és túra: túrabolt és saját felszerelés | Elfogadva | 2027-01-02 |
| [0077](0077-piacnap.md) | Piacnap: saját stand egy napra | Elfogadva | 2027-01-02 |
| [0078](0078-kiszallitas.md) | Kiszállítás: pakolás, útvonal, vezetés és időmérős futam | Elfogadva | 2027-01-02 |
