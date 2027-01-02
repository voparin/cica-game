# Változásnapló

A verziószám jelentése: nagy.közepes.kicsi (SemVer-szerűen).

## 0.77.0 – 2027-01-02

- KISZÁLLÍTÁS (ADR-0078): csomagokat viszel a saját boltjaidból a település házaihoz. Bármelyik BOLTSOR csarnokában a 🚚 gomb nyitja (gépen `K`).
  - Bepakolás: a csomagtartóban 6 hely van, a csomagok 1–4 helyet foglalnak. Néha minden befér, néha választanod kell; ami kint marad, azt a cica viszi ki.
  - Útvonal: a térképen te jelölöd ki, melyik házhoz mész először, és látod, hány 🐾 lesz az út.
  - Vezetés kölcsön furgonnal vagy a saját autóddal. Nyíl mutatja a következő házat, az ajtónál az `E` adja át a csomagot.
  - A végén látod, mennyit kerestél, és volt-e rövidebb út. Nincs késés és nincs büntetés; a félbehagyott kört később folytathatod.
- IDŐMÉRŐS FUTAM: ugyanitt, saját bolt nélkül is. Három cím, a saját rekordod ellen, címenként 60 Ft-ért; minden településnek külön rekordja van.

## 0.76.0 – 2027-01-02

- PIACNAP (ADR-0077): egy napra saját standod lehet, és most te vagy a főnök. Bármelyik BOLTSOR csarnokában a 🎪 gomb nyitja (gépen `V`).
  - Megnézed, milyen nap lesz (meleg, hideg, esős vagy gyereknap), és kitalálod, mit keresnek majd az emberek.
  - Bevásárolsz, és árat választasz: olcsón többen veszik, drágán kevesebben.
  - Kiszolgálod a vevőket. Aki nem vesz, megmondja, miért.
  - Este megszámolod, mi fogyott, mennyit költöttél, és mennyi jött be.
- Nincs vesztes nap: ami megmarad, azt legközelebb is eladhatod. A készletet a TÁSKÁM lap is mutatja.

## 0.75.0 – 2027-01-02

- Új téma: KEMPING ÉS TÚRA, az első boltja a TÚRABOLT (ADR-0076). Vevőnként 150 Ft.
  - Segítesz összepakolni: kitalálod, mire lesz szükség az úton, összeadod a kilókat, és kiválasztod a legkisebb zsákot, ami elbírja.
  - Csoportnak is pakolsz: hány hálózsák és hány szendvics kell?
  - Sátrat állítasz: rudak, ponyva, cövekek.
- A túraboltban magadnak is vehetsz felszerelést: kulacs, lámpa, iránytű, távcső, hálózsák, sátor. A TÁSKÁM lapon látod, mi van már meg.

## 0.74.0 – 2027-01-01

- Tizenöt új bolt három új soron (ADR-0075). Mindegyikben te vagy a boltos.
- JÖVŐ ÉS ŰR: ROBOTMŰHELY (nyilakkal vezeted a robotot), RAKÉTAÁLLOMÁS (építés és visszaszámlálás), DRÓNFUTÁR (csomag a jó házszámhoz), JÁTÉKKÉSZÍTŐ (saját videojáték) és IDŐJÁRÁS (hőmérő és jelentés).
- MESEVILÁG: JELMEZBOLT, VARÁZSBOLT (megjegyzed a receptet), SÁRKÁNYÓVODA, MESEKASTÉLY (tükörkép) és TÜNDÉRKERT.
- MÚZEUMOK: DÍNÓMÚZEUM (csontváz), KINCSKERESŐ (térkép betűkkel és számokkal), KÉPTÁR, BÁBSZÍNHÁZ (mese jó sorrendben) és MOZI (óra).
- Új nyitási szabály: minden település BOLTSOR-án az első boltot bármikor megnyithatod. A másodikhoz előbb be kell fejezni azt a sort, amelyiket már elkezdted.
- A csarnok felirata időnként kiírja, melyik új téma melyik településen van.

## 0.73.0 – 2027-01-01

- Tíz új bolt (ADR-0074). Mindegyikben te vagy a boltos.
- A második BOLTSOR utolsó helyén: POSTA. Megméred a csomagot, bélyeget és pecsétet teszel rá, és elküldöd a jó helyre.
- Új sor, MŰVÉSZET ÉS DIVAT: RUHATERVEZŐ, ÉKSZERÉSZ (gyöngysor minta szerint), FOTÓS, HANGSZERBOLT (eljátszod a dalt) és FAZEKAS.
- Új sor, KALAND ÉS TUDOMÁNY: LABOR (színkeverés), CSILLAGVIZSGÁLÓ (számok sorban), CIRKUSZ (jegyek és műsor) és SZABADULÓSZOBA (rejtvények).
- Az új sorok az első BOLTSOR-hoz legközelebbi szabad településeken vannak; a csarnok közepén lévő felirat kiírja, hol. Ha egy régi sor kész, te választod ki, melyik új sorral folytatod.

## 0.72.0 – 2026-12-30

- Három új szolgáltatás a második BOLTSOR-on (ADR-0073):
  - MOSODA: átveszed a ruhát, eldöntöd, hogy fehér vagy színes, majd mosópor, mosás, teregetés, vasalás. Ruhánként 50 Ft.
  - SZERVIZ: megnézed, mi romlott el. A kis bajt megjavítod a megfelelő szerszámmal, a széttört tárgyat kicseréled újra. 100 Ft.
  - NYOMOZÓ: nagyítóval, ecsettel és szalaggal leveszed az ujjlenyomatot, és megkeresed, kié. 100 Ft.
- Ezzel a második soron 11 bolt van, egy hely maradt „HAMAROSAN NYITUNK”.

## 0.71.0 – 2026-12-30

- Új bolt a második BOLTSOR-on: BANK (ADR-0072). Ügyfelenként 50 Ft-ot kapsz.
- A pult mögött bankkártyát készítesz, számlát nyitsz, megszámolod és széfbe teszed a pénzt, részvényt adsz, tanácsot adsz, és turistáknak pénzt váltasz. 1 euró 400 Ft, 1 dollár 300 Ft. A turistát a szalmakalapjáról, a virágos ingéről és a fényképezőgépéről ismered meg.
- A saját pénzedet is kezelheted. A BETÉT 10 perc alatt 10% kamatot ad, és előbb is kiveheted, kamat nélkül. A RÉSZVÉNY ára percenként változik: nyerhetsz és veszíthetsz is.
- A TÁSKÁM lapon látszik, mennyi pénzed van a bankban.

## 0.70.0 – 2026-12-30

- Hét új bolt a második BOLTSOR-on (ADR-0071): HALBOLT, FENYŐFABOLT, KARÁCSONYBOLT, CSOKIBOLT, BÚTORBOLT, JÁTÉKBOLT és ISKOLASZERBOLT. Mindegyikben te vagy az eladó.
- A halat jégre teszed és papírba csomagolod, a fenyőre talp és háló kerül, a csokit te öntöd formába, a bútort alkatrészenként rakod össze, a játékot becsomagolod, a hátizsákot telepakolod.
- Árak: hal, fenyő és karácsonyfadísz 100 Ft; gyertya és girland 200 Ft; mézeskalács és koszorú 300 Ft; csoki 150 Ft; bútor 300 Ft; játék 200 Ft; iskolaszer 50 Ft darabonként.
- A BOLTSOR-ok mostantól különböznek. A régi tizenkét bolt ott van, ahol elkezdted. Az új boltok a hozzá legközelebbi településen nyithatók, ha az első sor kész. A többi boltsor még üres: „HAMAROSAN NYITUNK”.
- Ha korábban több településen is nyitottál régi boltot, azok megmaradnak.

## 0.69.2 – 2026-12-30

- Cicás ikon: a böngésző gyorselérőin, a könyvjelzőknél és a lapfülön masnis cica látszik a GitHub jele helyett.

## 0.69.1 – 2026-12-30

- Újabb javítási kísérlet a boltok gombjaira tableten: ha a böngésző egy koppintást csak az egyik módon jelez, a játék akkor is elfogadja, és a gombok lassú kép mellett is időben kinyílnak.
- Ha a boltban koppintottál, a ❓ súgó alján látszik az utolsó koppintások listája, és hogy mi lett velük. Csak a készüléken látszik, a játék nem küldi el sehová.
- Lassú tableten a játék magától kisebb felbontással rajzol, ezért gyorsabb; a kép kicsit lágyabb lehet. Ha a kép megakad, a játék kevesebbet rajzol, amíg a gép utoléri magát.

## 0.69.0 – 2026-12-29

- A boltokban a hangok ahhoz illenek, ami éppen történik (ADR-0070). A beteg kutya nyüszít és szomorúan vonít, a cica panaszosan nyávog, a beteg ember köhög, tüsszent vagy nyög. Íráskor hallatszik a ceruza, a kemence pattog, a fűrész fűrészel, a játszóházban a baba sír, aztán nevet. A kiszolgált vevő örül vagy jóízűen eszik. Amit a könyvbe írsz, az meg is szólal.
- Javítás: a szépítésnél és a táskában a képek és a színek fölött nem tűnik el az egér, és tableten ott is lehet görgetni. A BOLTSOR-on az egér mindig látszik.
- Javítási kísérlet: ha az eszközön a boltban megakad a kép vagy a játék órája, a játék magától továbblép, a gombok nem maradnak zárva. Ha volt megakadás vagy hiba, a ❓ súgó alján, a verzió mellett látszik.

## 0.68.1 – 2026-12-29

- Javítás tablethez: a boltokban a gomb akkor is működik, ha hosszan nyomod, ha közben csúszik az ujjad, vagy ha a tabletet tartó kezed egyik ujja a képernyőn pihen. Eddig ilyenkor elveszett a koppintás. A szerszámot (FODRÁSZAT, RENDELŐ, FABRIKA) is lehet húzni a pihenő ujj mellett.
- Lassabb gépen a boltban nem kell tovább várni két gomb között. Ha egy képkockában hiba történik, a játék nem áll meg.

## 0.68.0 – 2026-12-29

- BOLTSOR minden településen van, a falvakban is (ADR-0068). Mindenhol külön boltokat nyithatsz. Ha egy soron mind a 12 bolt a tiéd, mehetsz a következő településre. A régi boltjaid annál a BOLTSOR-nál maradnak, ahová először bemész.
- Hangok a boltokban: minden lépésnek saját hangja van, a fűrésztől a miaúig. Szól az új vevő, a jó és a hibás válasz, az érme és a fizetés is. A 🔊 gomb (gépen `N`) ki- és bekapcsolja.
- A fizetés képpel látszik: mennyi az ára, mennyit adott a vevő, és mennyit adtál eddig vissza. Átadás után a kapott pénz is látszik érmékben, bankjegyekben.
- Szépítés az `R` betűvel vagy a 🎨 gombbal (ADR-0069): a boltban a boltot, a folyosón az egész BOLTSOR-t díszítheted. Van színes és mintás fal (cicás, kutyás, kapibarás), ponyva, növény, pad, zenedoboz és bolti cica, amit meg lehet simogatni.
- Karácsonyi díszek külön 🎄 lapon: koszorú, zoknik, ajándékok, karácsonyfa, hóember, rénszarvas szánnal és kisvonat. Egy gombbal mind fel- vagy levehető.
- Az ÁLLATMENHELY gekkója most igazi gekkóra hasonlít.

## 0.67.0 – 2026-12-28

- Új bolt a BOLTSOR-on: KÖNYVESBOLT (ADR-0067). Délelőtt te írod a könyveket, délután jönnek a vevők.
- Hét fajta van: mesekönyv, képeskönyv, számoló, zenefüzet, iskolafüzet, újság és folyóirat. Hat szín közül választhatsz: citromsárga, piros, kék, zöld, rózsaszín és lila.
- Mindegyikbe mást írsz: mesét mondatonként, rajzokat, számolást, dalt, szót betűnként, híreket. A lapon látszik, amit eddig írtál.
- A vevő színt és fajtát kér, például citromsárga mesekönyvet. Ami nincs a polcon, azt megírhatod neki. Egy könyv 80 Ft.

## 0.66.0 – 2026-12-27

- Tanulós feladatok a BOLTSOR-on (ADR-0066). A burgeresben fejből kell megépíteni a burgert, ki kell hagyni, amit a vevő nem kér, vagy meg kell találni a kérttel egyező burgert. A cukrászdában gyertyát kell pótolni, betűnként rá kell írni a nevet a tortára, vagy el kell olvasni, melyik torta kié.
- PÉNZTÁR: néha a vevő érmékkel fizet, és neked kell megszámolni, elkérni a pontos árat vagy visszaadni. A játszóházban a szülők továbbra is maguktól fizetnek.
- Három vevőből egy sima, kettő ad feladatot. Az első hiba után újra lehet próbálni, a második után villog a jó gomb. A feladatok maguktól nehezednek és könnyebbednek.
- A szülői menü új TANULÁS lapja: melyik betűket ismeri, meddig számol, milyen nehezek a feladatok, vagy ne legyenek. Az iskola is ehhez igazodik.

## 0.65.0 – 2026-12-27

- SZÜLŐI MENÜ, rejtett beállítások felnőtteknek (ADR-0065). A kis térkép 3 másodperces nyomva tartása nyitja (gépen `Shift` + `P` is); a BOLTSOR felirat továbbra is jó hozzá. Öt lapja van: a pénz; a boltsor (árak, szívek, nyitás és bezárás); a napszak és az évszak; a tanya (minden beérik, tele zsákok); az iskolai csillagok. A VISSZAVONÁS gomb mindent visszaállít, amit a menü megnyitása óta átírtál.

## 0.64.0 – 2026-12-27

- ÁRLISTA a BOLTSOR-ban (ADR-0064): rejtett beállítás felnőtteknek. A BOLTSOR felirat 3 másodperces nyomva tartása (gépen `Shift` + `P` is) nyitja. Mind a tizenegy üzletnél átírhatod, mennyibe kerül kinyitni, és mennyit fizet a vevő. Az átírt ár sárga, magától mentődik, és a fiókkal együtt megy. Az ALAPÁRAK VISSZA gomb mindent visszaállít.

## 0.63.0 – 2026-12-27

- Új üzlet a BOLTSOR-on: FABRIKA, a barkácsműhely. Reggel fából készítesz karácsonyi, szülinapi és húsvéti formákat: kifűrészeled, megcsiszolod, és ha szeretnéd, kifested. A kész darabok a polcra kerülnek, hat fér el. Három darabtól megnyomhatod a NYITÁS gombot: ekkor délután lesz, jönnek a vevők, elmondják, melyik formát kérik, és darabonként 100 Ft-ot fizetnek. Néha olyat kérnek, ami nincs a polcon, azt ott helyben elkészítheted. Ha elfogyott a polc, új reggel kezdődik.
- A BOLTSOR-on átrendeződtek az üzletek, hogy a tizenegyedik is elférjen.

## 0.62.0 – 2026-12-27

- ISTÁLLÓ minden faluban és városban (ADR-0063): négy ló közül választhatsz (CSOKI, MÉZ, ÉJFÉL, FELHŐ), 50 Ft-ért kibérled, és már ülsz is rajta. Nincs időkorlát. Bármelyik istállónál visszaadhatod, és ha másikat választasz, az előző magától hazamegy.
- Gazdátlan ló nem áll többé az utak mellett. A járműszalonban vett lovak megmaradnak.
- Saját otthon minden településen: egy ház OTTHON táblával. A bútoraid mindegyikben ott vannak, a hűtő és a karácsonyfa házanként külön van. A korábban választott otthonod is megmarad. Négy faluban eddig nem volt lakóház, ott új épült.

## 0.61.0 – 2026-12-27

- Új üzlet a BOLTSOR-on: RENDELŐ. A beteg elmondja, mije fáj: szem, fül, torok, has, hát, fej, fog, kar, láb, boka, vagy hányt, náthás, lázas. Van, aki oltást kér. Mindenkinek megméred a lázát, van, akitől vért is veszel, aztán a panaszhoz illő eszközzel megvizsgálod, és te döntöd el, mi segít. A röntgenképen látszik, eltört-e a csont: gipsz vagy kötés kell. A gipsz lehet fehér vagy színes. Minden beteg 80 Ft.

## 0.60.0 – 2026-12-27

- Új üzlet a BOLTSOR-on: JÁTSZÓHÁZ. A szülők behozzák a babákat és a kiscsoportosokat. Az első kettő magában játszik, a harmadiknál bemész a terembe, és vigyázol rájuk. Aki piros körben van, ahhoz oda kell menni: éhes, szomjas, álmos, a gumikacsáját vagy a cumiját keresi, felmászott a kockatoronyra, vagy beszorult az alagútba. Egy idő múlva jönnek a szülők, és gyerekenként 100 Ft-ot fizetnek.

## 0.59.0 – 2026-12-27

- Új üzlet a BOLTSOR-on: FODRÁSZAT. A vendég beül a székbe, és elmondja, mit szeretne: hajmosást, hajvágást, copfot, szakállvágást, kopasz fejet vagy szép frizurát. Kiválasztod a szerszámot, és te viszed végig a fején, ujjal, egérrel vagy a nyilakkal. Közben habosodik, hullik vagy göndörödik a haja, és a tükörben is látszik.

## 0.58.0 – 2026-12-27

- Új üzlet a BOLTSOR-on: ÁLLATMENHELY. Jön egy gazdi, és elmondja, melyik állatot vinné haza, és mit kér hozzá; a buborékban képpel és nagy betűkkel is látszik. Kilenc állat várja a gazdit: KUTYA, MACSKA, NYÚL, HÖRCSÖG, TENGERIMALAC, TEKNŐS, GEKKÓ, KAPIBARA, SÖRÉNYES FARKAS. Mindegyikhez két hozzá illő holmi tartozik.

## 0.57.0 – 2026-12-27

- Új üzlet a BOLTSOR-on: FAGYIZÓ. A vevő fagyit vagy jégkrémet kér. A jégkrém BANÁN, VANÍLIA vagy CSOKI ízű, és keverni is lehet; a fagyihoz SIMA vagy CSOKIS tölcsért választasz, aztán jönnek a gombócok (EPER, CSOKI, CSERESZNYE, VANÍLIA). Minden gombóc 10 Ft (három gombóc 30 Ft), egy jégkrém 10 Ft.

## 0.56.0 – 2026-12-27

- Az úton és a sínen átrohanó állatok nem tűnnek el az út mellett: egy kis ligetből jönnek, átszaladnak, és a túloldali ligetben tűnnek el a fák között. Ha megijednek, gyorsabban szaladnak (ADR-0062).
- Átszállás: a busz megvárja a vonatot, így a szembejövő vonat tényleg beér, mielőtt a busz elindulna. A 2-es buszvonalon három busz jár.

## 0.55.1 – 2026-12-27

- PIZZÉRIA: igazi pizza készül. Előbb kinyújtod a TÉSZTÁT, rákened a SZÓSZT, rászórod a SAJTOT, aztán jönnek a feltétek (GOMBA, PARADICSOM, SZALÁMI, KUKORICA szeletekben).
- A kemencében a szemed előtt sül meg: a tészta megbarnul, a sajt ráolvad, a végén gőzölög és fel van szeletelve.

## 0.55.0 – 2026-12-26

- Saját bolt: minden városban áll egy BOLTSOR, benne öt üzlet, amit meg lehet nyitni: CUKRÁSZDA, ÁLLATORVOS, PIZZÉRIA, BURGERES, VIRÁGBOLT. Az első 200 Ft, a többi egyre drágább (ADR-0061).
- A boltban te vagy az eladó: a vevő képpel mutatja, mit kér, te gombokkal elkészíted és odaadod. Pénz és ❤️ jár érte; rossz gombnál a jó villan fel, büntetés nincs. Sok szívért új díszt kap a bolt.
- Ha a tanyáról hozol hozzávalót (tojás, tej, vaj, répa, paradicsom, uborka), a FRISS gombbal több pénzt kapsz.

## 0.54.0 – 2026-12-26

- TÁSKÁM: a Belépés alatt a pénz és egy sárga táskagomb látszik, rajta, hány dolog van nálad. Koppintásra (gépen `B`) nyílik a lap: pénztárca címletekkel, a kézben tartott dolog, a szatyor, a takarmány és a termények rekeszei, mindenhol nagy képpel, névvel, darabszámmal, eladási árral és azzal, hogy mire jó (ADR-0060).
- Ha kapsz valamit, a táskába repül („+1 TEJ”); a pénz változása zölden vagy pirosan jelenik meg. A tanyán a két zsák, a boltban a kosár és a végösszeg a gomb mellett is látszik.

## 0.53.0 – 2026-12-26

- Súgó mindenütt: a sárga ? gomb (jobb felül) vagy a `H` billentyű nyitja. Megmutatja, mit csinál most az E, mi minden érhető el ott, ahol épp vagyunk, és hogyan kell irányítani; az alján a verzió és a kiadás napja áll. Amíg nyitva van, a játék megáll; csak a busz és a vonat megy tovább a menetrend szerint (ADR-0059).
- Javítás: a konyhaasztalnál a „MIT ESZEL?” listából billentyűzettel (E) is lehet enni.

## 0.52.0 – 2026-12-26

- Vonaton és buszon utazva róka, őz és nyulak ugranak elénk, és mindig időben elszaladnak (ADR-0058).
- Bolt: csak drága dolog (200 Ft-tól) lehet akciós, és olyan nem, ami már megvan. Ha kevés ilyen maradt, kevesebb plakát van.

## 0.51.0 – 2026-12-26

- Körforgalmak: három országúti kereszteződésben és négy városban (Kisvölgy, Tölgyhely, Kisdomb, Mezőtelek). Középen működő szökőkút, évszakonként más színű virágágyás és négy állatszobor: cica, kapibara, ló, nyuszi. Éjjel a kút világít (ADR-0057).
- Az autók a körben egymásnak elsőbbséget adnak, és minden irányba kihajtanak; a körforgalmat kék tábla jelzi. Gyalog be lehet menni a virágokhoz.

## 0.50.0 – 2026-12-26

- Bolt: minden nap 4 akciós termék, 40%-kal olcsóbban. A polcok mellett balra és jobbra színes plakátokon látszanak, a régi ár áthúzva; a polcon sárga háttér és piros ár jelzi őket. A plakátra koppintva a játékos odamegy az áruhoz (ADR-0056).

## 0.49.0 – 2026-12-26

- Állatkert: minden állathoz be lehet menni. Bent az ő szintjükön vagyunk, ott a kicsinyük is; simogatásra belesimulnak a kézbe, az eleségük a kifutó ládájában van, onnan adható oda, és látványosan megeszik (ADR-0055).
- Mind a 11 állat tud valamit: narancstorony, puszi, zuhany, ordítás, szivárványtánc, fejjel lefelé lógás, hason csúszás, piruett, kukucs, bébi kenguru, bukfenc.
- Tanya: a termékzsákban lévő tojás, tej, vaj és smoothie is betehető a hűtőbe, és eladható a szatyorral együtt; a konyhaasztalnál a szatyorból is lehet enni („MIT ESZEL?”).
- Forgalom: az utak végén forduló van, virágos közepű kör; az autók ott megfordulnak és visszatérnek a forgalomba. Ahol nincs hely fordulónak, az autók az utolsó kereszteződésnél elkanyarodnak (ADR-0054).
- A buszról és a vonatról nézve az autók messzebbről látszanak, és nem tűnnek el a szemünk előtt.

## 0.48.0 – 2026-12-25

- Valódi hosszú karok: evésnél, írásnál, szövésnél és a fa díszítésénél a kéz csak addig ér, ameddig egy kar tényleg elér; az ülők közelebb húzódnak az asztalhoz.
- Az étteremben és otthon is mozog a játékos keze evés közben (kanál, illetve a kézben tartott étel); mindenkinek saját tányérja van.
- Lóval az úton kívül patkónyomok maradnak a gyepen, és ugyanúgy halványulnak el, mint az autó keréknyoma.
- Strand: sokkal nagyobb homok és bójás öböl, több napágy, pálmák; új sziget öt fókával: az E halat dob nekik, elkapják és tapsolnak, a sziget körül is úsznak fókák (ADR-0053).
- Bolt: minden részleg áruja polcon van, háromszor akkora ikonnal és árral; nincs üres polc. Minden a kosárba kerül, a kosárból bármelyik elem kivehető (ADR-0052).
- Bolt: a pénztár a kijárat mellett van, ott kell fizetni; az eladott árut külön pultnál egy felvásárló veszi át.
- Hűtő: ikonos rács (felül a hűtő, alul ami nálad van), egy érintés átteszi a másik oldalra; a nyitott hűtő ajtaja és világító belseje jól látszik.
- A kosár, a szatyor, a takarmányzsák és a termékzsák tartalma mindig látszik ikonokkal.
- A vasúti átkelő fehér lámpája villog, amíg nem jön vonat (a belső nézetben és éjszaka is).

## 0.47.1 – 2026-12-25

- Belső nézet: a vonatállomás neve magas táblán, a peron teteje fölött látszik, így a tető és az oszlopok nem takarják; az ikon és a név egy táblán van.

## 0.47.0 – 2026-12-25

- Vasúti átkelők: villogó piros lámpa, lecsukódó félsorompó, András-kereszt; az autók megállnak, a játékos autóját is megállítja a zárt sorompó (ADR-0050).
- A vonat új nyomvonalon, hajtűkanyarok nélkül jár; a kocsik a kanyarban a sínt követik, a megállóknál fékez és gyorsít.
- A busznak saját, az országút melletti útja van; a mellékutaknál lámpa engedi át. A busz és a vonat nem megy át az autókon.
- A térképen látszik a busz és a vonat vonala.
- Belső nézet a vonaton és a buszon (ADR-0051): felszállás után a jármű elejéből, szemmagasságból látod a várost, a tájat és az autókat, valódi méretükben. Utazás közben ◀ ▶ vagy húzás: körülnézés; `V` vagy a jobb felső gomb: felülnézet és vissza.
- Pótlás a 0.46.0-hoz: a körút miatt a sziget peremén lévő települések házai átrendeződtek, ezért az ottani házhoz kötött régi mentés (otthon, hűtő, tanya) másik házra kerülhetett.

## 0.46.0 – 2026-12-25

- Körút a sziget peremén: nincs zsákutca, minden út körbejárható.
- Körjárati busz: két járat (külső körút, belső), külön piros buszsávval az út jobb szélén; a vonattól eltérő települések között.
- Vonat: saját sínen, az utaktól távol köröz a települések között, új, szebb vonat-, vágány- és állomásrajzzal.
- Átszálló pontok (Napvölgy, Kisdomb, Rétmező, Rétvár): busz és vonat egy helyen (ADR-0049).

## 0.45.0 – 2026-12-25

- Nagyobb települések: a falvak felében étterem is áll, a falvak (sugár 270–350) és a városok több házat kapnak (új lakóházak, hiányzó iskola / iroda / bolt); a falu továbbra is pontosan 2 tanyás (ADR-0048). Figyelem: a falvak sugara változott, ezért a falusi házhoz kötött régi mentés (tanya, hűtő, otthon) másik házra kerülhet.

## 0.44.1 – 2026-12-25

- Javítás: több étterem – minden szigeti városban van (a kezdővárosban is; ahol nem volt kit átalakítani, új ház épül), így a települések ~60%-ában áll étterem (eddig sehol); a gyárak száma a nagyobb városokban 3-ról 2-re csökkent (ADR-0048).

## 0.44.0 – 2026-12-25

- Új: a lakóházakban családok élnek – díszítik a fát, társasjátékoznak a szőnyegen, esznek a konyhaasztalnál, éjjel alszanak. Csatlakozhatsz: szőnyegnél `E` = kockadobás és lépés a játéktáblán, a fánál `E` = a következő dísz felakasztása, az asztalnál `E` = leülsz és kapsz egy kiflit, éjjel az ágyban alszol velük (ADR-0047).

## 0.43.0 – 2026-12-25

- Új: a tanyán két zsák – takarmány-zsák (egyszerre több adag, egyesével etethető) és termék-zsák (az állatok termékei; hazavihető, otthon a konyhaasztalnál kirakható a hűtőbe, az asztalon látszik). A tyúk karácsonyi mintás hímzett tojást ad, a tehén felváltva tejet, vajat és smoothie-t pohárban (ADR-0046).

## 0.42.1 – 2026-12-25

- Refaktor: a busz/vonat (`transit.js`) és a kezek + autómodellek rajza (`sprites.js`) külön fájlba, a `game.js` előtt töltődnek.
- Refaktor (viselkedés nem változik): a teszt-felület (`G`) külön fájlba (`tests/testexport.js`) került, így az éles `game.js` ~45 sorral kisebb; a füstteszt az `index.html` script-sorrendjéből tölt; G-kulcs pillanatkép és script-sorrend teszt; szakaszfejlécek javítva, 2 halott függvény törölve.

## 0.42.0 – 2026-12-25

- Új: állatkert (ZOO tábla, zsiráf-ikon) a városokban, ahol jut hely: kapibara és 10 egzotikus állat (zsiráf, elefánt, oroszlán, zebra, majom, pingvin, flamingó, teknős, kenguru, panda). Üres kézzel `E` = simogatás (szívek, hang), a ládából kapott gyümölccsel `E` = etetés (ADR-0045).

## 0.41.1 – 2026-12-25

- Takarítás: a kikapcsolt kinti tanyaudvar kódja törölve (ADR-0044); a játék viselkedése nem változik.

## 0.41.0 – 2026-12-25

- Új: iskola-zóna – az iskolák előtt zebra (fehér csíkok az úton) és „gyerekek” figyelmeztető tábla mindkét irányból.
- Új: kanyar-nyíl táblák az éles kanyaroknál, STOP és főút (sárga rombusz) tábla a táj csomópontjainál (ADR-0043).
- Nincs még: körforgalom, vészvillogó, villogó sebességmérő (lásd `docs/nyitott.md`).

## 0.40.0 – 2026-12-25

- Változás: a „Vége” (áthúzott 30) tábla megszűnt.
- Új: sebességkorlát – városban 30, az országúton útonként 60 vagy 70 km/h; a város elhagyása után 60/70-es tábla áll, és az autók is ennek megfelelően mennek.
- Változás: az autók nem tűnnek el a szemed előtt: zsákutcában és hosszú állás után megfordulnak; csak a látótéren kívül szűnnek meg. Kevesebb a fürtös forgalom és a dugó, a csatlakozások előtt lassabban mennek.
- Változás: a felvehető járművek az úton kívül állnak (nem akadályozzák a forgalmat), és már a városi utcák mellett is vannak (ADR-0042). A még nem mozgatott parkoló járművek helye ezért eltolódott (néhány hely kimaradhat); a már mozgatott, mentett járművek a helyükön maradnak.

## 0.39.3 – 2026-12-25

- Folyamat: `scripts/release.sh` (kiadás), `scripts/screenshots.sh` (képernyőképek), mentés-kompatibilitási tesztek régi mentésekkel (`tests/fixtures`), `tests/docs.test.js` (dokumentáció-összhang; ez egy rossz helyre került 0.29.0-s változásnapló-bejegyzést is megtalált), CI-ráhagyás az időmérő tesztekhez, `docs/nyitott.md`. Játékváltozás nincs.

## 0.39.2 – 2026-12-25

- Javítás (független code review nyomán): utazás közben az utas nem látszik gyalogosként, és a forgalom nem fékez előtte; a szalonban vett jármű és a homokvár a fiókkal is szinkronizálódik (kijelentkezéskor alaphelyzet); fókuszvesztéskor nem ragad be a billentyű; utazás közben a térkép csak néz; a végállomás-fejléc a másik várost írja; fürdőruhában érthető üzenet a ruháról.
- Tesztek: a „kezek” blokk korábban nem futott le (a záró sor elé került) – most fut; néhány mindig igaz feltétel valódivá téve.

## 0.39.1 – 2026-12-25

- Javítás: az átöltöző fülke valóban átöltöztet: az `E` fürdőruhára vált (a ruháid a fülkében maradnak), újabb `E` visszaadja őket; a fürdőruha a többieknek is látszik, a mentés megőrzi (ADR-0041).

## 0.39.0 – 2026-12-25

- Új: menetrendszerinti busz (5 vonal, az országúton) és vonat (2 vonal, saját sínen). A megállónál tábla mutatja, mikor érkezik a következő (mp); ha áll ott jármű, az `E` felszáll.
- Új: utazás közben a jármű visz, a kamera követi, a táj az „ablakban” látszik (plafon, ülések, vonal és következő megálló); leszállni a megállónál az `E`-vel lehet.
- Megjegyzés: a menetrend az idő tiszta függvénye, a mentés és a szerver változatlan (ADR-0040).

## 0.38.1 – 2026-12-25

- Javítás: kidolgozott karok és kezek – váll, könyök, ujjas felkar, bőrszínű alkar, tenyér hüvelykujjal. A gyárban, az irodában, az iskolában és az étteremben ülő NPC-k keze nem hosszú pálca többé, hanem a szövőszéken / asztalon nyugszik, szövés közben felváltva jár; ugyanez a leülő játékosra is igaz (szövés: váltakozó kezek, iroda: kopogó kezek).

## 0.38.0 – 2026-12-25

- Új: nyulak és bárányok a tanyán (2–2); a nyúl CSOKINYUSZIT, a bárány VATTACUKROT ad (eladható).
- Változás: a tyúk jobban hasonlít egy tyúkra (szárny, farktollak, taréj, toklyó, csőr, láb); a nyúl és a bárány is új rajz.
- Megjegyzés: a régi tanya-mentés betöltődik; nincs szerverváltozás (ADR-0039).

## 0.37.0 – 2026-12-25

- Változás: a tanya újra a tanya-házban van – teljes képernyős szoba 6 ágyással, két tyúkkal, tehénnel és etetővel (a kinti udvar megszűnt). A mentett tanya változatlan.
- Új: a játékos (és a boltban, gyárban, irodában az NPC-k) karja és keze látszik; vetés, öntözés, aratás, etetés, gyűjtés, homokvárépítés, polcról vétel, fizetés, szövés, gépelés és ugrálás közben mozog (kanna, mag, pénzérme a kézben).
- Megjegyzés: nincs szerverváltozás (ADR-0038).

## 0.36.0 – 2026-12-25

- Új: sokkal nagyobb strand és bóják közti öböl, hosszabb móló, 9 napágy.
- Új: sziget az öbölben, vízibiciklivel hajózható; pálmák és ugrálóvár (E = ugrálás).
- Új: homokvár-építés – 4 telek, mindegyiken 8 lépésben nagy vár (tornyok, kapu, zászlók, árok); mentett.
- Változás: a vízibicikli-bérlés 5 perc; a szigeten a bicikli kikötve vár.
- Megjegyzés: nincs szerverváltozás (ADR-0037).

## 0.35.0 – 2026-12-25

- Új: a bolt áruház lett – nagyobb szoba, világos kockás padló, valódi polcok táblákkal (ZÖLDSÉG, FRISS, PÉKÁRU, GYÜMÖLCS, TEJ).
- Új: ELEKTRO, BARKÁCS és SPORT részleg (5–5 tétel, kép + szó + fix ár), a BÚTOR mellett; mind panelből vásárolható. Kiállítótér szőnyeggel.
- Új: 9 új étel (banán, alma, eper, görögdinnye, szőlő, narancs, kenyér, sajt, sütemény); a gyümölcs szezonális – ami nincs, az halvány, „MA NINCS”.
- Új: élő bolt – a vásárlók csak a raktáron lévő árut veszik, délben többen vannak.
- Megjegyzés: nincs szerverváltozás (ADR-0036).

## 0.34.0 – 2026-12-25

- Új: homokos **strand** a nyugati parton, a kezdőváros magasságában (a térképen 🏖 STRAND). Széles homok, kagylók, móló, 6 színes napágy napernyővel (`E`: ráfekszel, mozdulatra felkelsz), **fagylaltos kocsi** (4 íz, 60–110 Ft, a fagyi pár mp alatt elfogy), **vízibicikli-bérlés** (100 Ft, 3 perc, hattyúfejes bicikli a bóják között, a vége felé villog az óra, a bicikli magától visszatér), és **átöltöző fülke** (a megvett ruhákat lehet fel- / levenni). Nincs büntetés, nincs szerverváltozás (ADR-0035).

## 0.33.0 – 2026-12-24

- Új: az iskolában a padhoz ülve feladat nyílik, 3 nagy válasszal: **kép–szó párosítás** (TORTA → melyik kép?), **betű-vadászat** (TO_TA → melyik betű?) és **számolás almákkal** (3 + 2 = ?). A tanult betűk: a á e i m o r t u.
- Helyes válaszra ⭐ és +20 Ft jár, a tanár megtapsol (👏). Hibára nincs büntetés („PRÓBÁLD ÚJRA”). Minden 5. csillag ISKOLAI CSILLAG jelvényt (🎖) és +50 Ft-ot ad, és kinyílik a 2. szint (hosszabb szavak, kivonás). A csillagok mentődnek (böngésző + fiók). ADR-0034.
- Változás: a könyv szavai a tanult új betűkből állnak (mama, tea, torta, tiara, mamut …).

## 0.32.2 – 2026-12-24

- Új: a játékgyárban NINTENDO konzol is gyártható (38 mp, +140 Ft, saját képpel).
- Javítás: az iskolában a nyitott könyv két lapja közötti rés két csíkkal vágta ketté a szót; most egy összefüggő lapon áll, a szó nem lóg ki.

## 0.32.1 – 2026-12-24

- Javítás: minden menüsorhoz kép tartozik. Az étterem menüjében minden ételnek (palacsinta stb.) saját képe van, az „Eszem” és „Felállok” sornak is; a járműszalon-panelben az autók / a ló kicsinyített képe látszik; a „Bezár / Bezárom / Felállok” sorok ✕ vagy nyíl jelet kaptak (ruha, bútor, szalon, hűtő, gyár).

## 0.32.0 – 2026-12-24

- Új: otthon és bútor. A lakóházban az „ITT LAKOM” lábtörlőre `E`-t nyomva az a ház lesz az otthonod. A boltban új BÚTOR állvány: növény, kép, lámpa, hintaló, akvárium, kanapé, tévé, zongora (120–800 Ft, NAGYBETŰS név + ár).
  Az otthonban 6 halvány keretű helyre `E`-vel leteheted / felveheted a megvett bútort. Mentve (böngésző + fiók), nincs büntetés, nincs szerverváltozás (ADR-0033).

## 0.31.0 – 2026-12-24

- Új: járműszalon (új háztípus, SZALON tábla, kék-zöld autó-ikon): a városok szinte mindegyikében van egy. Belül 6 talapzat: kabrió, bogár, kupé, kisbusz, limuzin (2000–3000 Ft) és ló (1500 Ft).
  `E`-re panel nyílik (NAGYBETŰS név + ár), újabb `E` vásárol: a jármű a szalon előtt áll, beszállhatsz és vezetheted. Legfeljebb 8 saját jármű („TELE A GARÁZS”). Nincs büntetés.
- Változás: a kisvárosokban a szalon egy fölös lakóház vagy (ritkán) egy egyedi iroda / étterem helyére került (ADR-0032). Nincs szerverváltozás.

## 0.30.0 – 2026-12-24

- Új: ruhák. A boltban ruhásállvány áll (RUHA): a gyár termékei (zokni, sapka, kesztyű, pulóver, nadrág, kabát) megvehetők (100–500 Ft) és felvehetők.
  `E`-re panel nyílik: ikon + NAGYBETŰS név + ár / FEL / LE, jobbra a játékos a mostani ruhájában. Nincs büntetés, kevés pénznél „KEVÉS A PÉNZ”.
- Új: a ruha látszik a játékoson, és a többi játékos is látja (a meglévő hálózati mezőn, nincs szerverváltozás). Mentve (`cica.clothes`), a fiókkal is szinkronizál.
- Megjegyzés: a keresethez nem nyúltunk (a gazdálkodás maradjon valósághű); a pénz következő céljai: saját jármű, otthon berendezése (ADR-0031, spec).

## 0.29.1 – 2026-12-24

- Javítás: az udvaron a súgósor az `E` valódi hatását mutatja (ágyás / állat / takarmány), nem a „tárgy letétele” szöveget.
- Javítás: gyűjtéskor a termék (tojás, tej) az udvaron is felszáll az állat fölött.
- Dokumentáció: az ADR-0027 státusza jelzi, hogy a szoba-alapú tanyát az ADR-0030 váltotta fel.

## 0.29.0 – 2026-12-24

- Új: szabadtéri tanyaudvar. Minden tanya-ház mögött kerítéses udvar van: 6 látható ágyás (mag → hajtás → érett termés), karám két tyúkkal és
  egy tehénnel, takarmányláda. Gyalog vetsz (vetőmag-menü), öntözöl, aratsz, etetsz és gyűjtesz – `E`-vel vagy koppintással, a szabályok a régiek.
- Új: az állatok kint kószálnak a karámban; az ÉHES / TERMEL / KÉSZ szó csak közelről látszik, messziről színes pont.
- Új: a kerítés szilárd, a kapun át be lehet menni; az útkereső is a kapun át vezet. A tanya-ház áttetsző, ha az udvarában állsz.
- Változás: a tanyák a falu északi sorába kerültek (a déli sorban nincs tanya); a tanya belseje lakószoba. A szoba-alapú tanya megszűnt.
- Megjegyzés: a mentés (`farm[házseed]`, fiók-szinkron) változatlan. Nincs szerverváltozás (ADR-0030).

## 0.28.1 – 2026-12-24

- Javítás: házban is van térkép-gomb (🗺️, jobb felül a Belépés-gomb alatt): koppintásra a teljes térkép megnyílik (csak megnézni).
- Javítás: csónakban a településre koppintás „A CSÓNAK CSAK A TÓIG MEGY” üzenetet ad (nem „IRÁNY: …”-t).
- Javítás: üzenet közben a súgósor nem látszik, így kis telefonon nem lóg egymásra a két szöveg.

## 0.28.0 – 2026-12-24

- Új: a játék egy véges szigeten zajlik (5×5 régió, ~13 település), körülötte tenger: homokpart, sekély sáv, hab, hullámok.
  A part előtt a gyalogos, az autó és a ló megáll és végigcsúszik; a déli hegyek a partvonalra vágva látszanak.
- Új: térkép. Kis térkép bal felül (a játékos középen, koppintásra nyílik) és teljes térkép (`M` vagy a kis térkép
  koppintása; `Esc` / ✕ zár). Települések ikonnal és névvel, utak, tó, hegyek, mezők, saját járművek, cél-zászló.
- Új: a térképen a településre koppintva a játékos odamegy („IRÁNY: …”): országúton, elakadáskor újratervezéssel.
- Új: ipari negyed. A kis városokban 2–3 gyár áll egy csoportban, a csomóponttól nyugatra vagy keletre.
- Új: a szigeten egy tó van (kényszerítve), benne csónakkal.
- Megjegyzés: a települések átrendeződtek, a ház-seedhez kötött régi mentések (hűtő, tanya) árvák lehetnek; a szigeten
  kívül mentett járművek visszakerülnek a szigetre. Nincs szerverváltozás (ADR-0029).

## 0.27.0 – 2026-12-24

- Új: három gyárfajta. A gyár a ház seedjéből ruha-, játék- vagy telefongyár; a külső tábla is mutatja (RUHAGYÁR / JÁTÉKGYÁR /
  TELEFONGYÁR), a szoba felirata is.
- Új: 14 termék. Ruha: zokni, sapka, kesztyű, pulóver, nadrág, kabát. Játék: építőkocka, plüss, kisautó, divatbaba. Telefon:
  fejhallgató, okosóra, telefon, tablet. Mindegyiknek más az ideje és a bére (+25…+160 Ft).
- Változás: a szvetter kiesik (helyette kesztyű, sapka, nadrág, kabát).
- Új: ikonok. Minden termékhez rajzolt ikon; a menüsorban ikon + NAGYBETŰS név + bér, a gépen a termék haladással teljesedik.
- Új: számláló. A gép fején „N DARAB KÉSZ”, széles gépen kimeneti tálca az utolsó kész darabbal.
- Új: a gyári dolgozók a saját gyáruk termékeit gyártják; ruhagyárban szövőszék, máshol futószalag.
- Megjegyzés: nincs szerver- és mentésváltozás (ADR-0028).

## 0.26.0 – 2026-12-24

- Új: falvak. A települések ~40%-a falu: kisebb, ~4 házzal (lakóház, tanya, bolt), főutcával és keresztutcával; a
  kezdő település továbbra is város. Minden faluban van bolt és két tanya (gabonasilós tető).
- Új: tanya. Belépve 6 ágyás, 2 tyúkól, istálló és takarmányláda. Vetés (répa, paradicsom, uborka – vetőmag-menü), öntözés
  (a növekedés felénél, felére rövidíti a hátralévő időt), aratás (a szatyorba). A növény kint is nő; nincs büntetés,
  az érett termés vár.
- Új: állatok. Két tyúk (tojás) és egy tehén (tej): takarmánnyal etethetők, kis idő után kész a termék, gyűjthető.
- Új: eladás a boltban. Az „💰 ELAD” zónánál az `E` eladja a szatyor egy fajtáját (répa 25, paradicsom 35, uborka 30,
  tojás 30, tej 40 Ft); a kártyákon nagy kép, nagybetűs szó és `n × ár`.
- Új: a tanya mentődik (`cica.farm`) és a fiókkal szinkronizálódik (legfeljebb 150 tanya, tömör alakban); kijelentkezéskor törlődik.
- Javítás: a boltban a pult körül mindig a fizetés nyer; az „ELAD” tábla a pulttól külön, lejjebb áll, és nem takarja a „PÉNZTÁR” feliratot.
- Javítás: házban a pénz és a szatyor rövid sorban, bal alul látszik, így telefonon sem takarja a szobát.
- Javítás: ha az óra vissza van állítva (vagy másik eszközön más az idő), a betöltött termés és etetés nem vész el.
- Javítás: a tanyán az etető teli kézzel is ad takarmányt (az étel a szatyorba, más tárgy a polcára kerül vissza).
- Javítás: a fiók mentése nagy játékállásnál sem lépi túl a szerver határát; a hűtő-panel sorai telefonon is ujjnyiak.
- Javítás: a „👤 Belépés” gomb már nem takarja a pénz-HUD-ot (a pénz a gomb alatt, nagy számmal).
- Megjegyzés: a térkép megváltozott (falvak); a ház-seedhez kötött régi mentések (hűtő, dísz) a megváltozott házaknál árván maradhatnak (ADR-0027).

## 0.25.0 – 2026-12-23

- Új: a hűtő kinyitható. Az `E` a hűtőnél panelt nyit: látszik, mi van benne (ikon + darabszám); soronként kivehető a
  kézbe, betehető a szatyorból, a kézbeli étel visszatehető; a hűtő ajtaja a szobában is nyitva látszik a tartalommal.
  Billentyűvel (fel/le + `E`) és koppintással is megy; oldalra lépve vagy máshová koppintva bezárul.
- Új: fiók. Jobb felül a „👤 Belépés” gomb (név + jelszó, regisztráció, kilépés). Belépve a pénz, a szatyor, a hűtők,
  a fára tett díszek, a kézbeli étel és a hóemberek a szerverre mentődnek, és bármelyik eszközön visszajönnek.
  A szerver állása nyer belépéskor; kilépéskor a játék alapállapotra áll. Szerverváltozás nincs (ADR-0026).

## 0.24.2 – 2026-12-23

- Új: dísz-szekrény a karácsonyfa mellett, polcán 3 fadísszel (piros, kék, arany gömb). Az `E` egyesével kiveszi
  a díszt a kézbe, a fánál az `E` felakasztja; a szekrénynél kézben díszzel az `E` visszateszi. A felakasztott
  díszek házanként mentődnek (`cica.xmas`); házból kilépve a kézben lévő dísz visszakerül a szekrénybe.

## 0.24.1 – 2026-12-23

- Új: minden lakóházban feldíszített karácsonyfa áll a bal felső sarokban, pislogó fényfüzérrel és csillaggal a csúcsán
  (`homeLayout().tree`, `drawXmasTree`; csak látvány, nem akadály).

## 0.24.0 – 2026-12-23

- Új: napszak. Egy nap 240 mp; éjjel besötétedik a világ, a fények kivilágítanak: a városi lámpák, a házak
  ablakai, az autók fényszórója (a játékosé, a forgalmié, a többi játékosé) és a csónak lámpája. Hajnal és
  alkonyat sima átmenettel. Bal alul napszak- és évszak-jelző (pl. `🌙 01:00 · 🍂 ősz`).
- Új: évszakok. Egy évszak 480 mp (év = 1920 mp): tavasz (virágzó fák), nyár, ősz (sárga–piros, ritkuló
  lomb), tél (kopasz, havas fák, hótakaró a talajon; úton és vízen nincs hó). Az átmenet sima.
- Új: őszi szél. Ősszel széllökések fújják a falevelet (a fák koronája ring), télen hópelyhek hullanak.
- Új: hóember télen. Gyalogosan, szabadban, üres kézzel az `E` (a legalacsonyabb prioritású: ajtó, jármű,
  tárgy előbb) a játékos elé hóembert épít, 3 szintben (nagy gömb, közepes gömb, fej orral és kalappal);
  befejezetlen mellett folytatja. Legfeljebb 40 hóember, a legrégebbi eltűnik; kikerüli az útkereső, gyalog
  nem lehet átmenni rajta; tavasszal elolvad. Mentés: `cica.snowmen`.
- Új: az idő megállítása. `T` billentyű (házban is) vagy érintős gomb (bal alul, csak szabadban) megállítja
  / újraindítja a napszak- és évszakváltást; a HUD szünet-jelet mutat. Csak a napszakot/évszakot állítja:
  a lámpák, állatok, forgalom és a szél tovább megy. Mentés: `cica.idofagy`.
- Hibakereséshez: `?ido=<mp>` a megadott világidőről indít (az idő onnan halad tovább).
- Ismert: a hóember és a megállítás csak helyi (a többiek nem látják / nem állnak meg); nincs időjárás
  (eső, köd); a házak belseje nem változik; megállított időben a szél tovább fúj; a fények nem vetnek
  árnyékot; a játékos névfelirata havas talajon nappal nehezen olvasható; az érintős megállító gomb házban
  nincs (ott a `T`); valódi telefonon a teljesítmény nincs kimérve. Szerver-, hálózati és világváltozás nincs.
- Ismert korlát: az első megállítás+feloldás után a napszak/évszak eltolása (`cycleOffset`) tartósan mentődik, így az adott játékos ideje eltolva marad a többiekétől, amíg a localStorage-t nem törlik (később jöhet „újraszinkron”).
- Javítás: a hóember árnyéka (hiányzó sugár), a `?ido=` munkamenet nem írja felül a hóember-mentést, nem épül hóember járműre, a súgó említi a hóembert télen.

## 0.23.0 – 2026-12-23

- Javítás: leülés. Az asztal mellett állva arra az oldalra ülsz, amelyikhez a legközelebb vagy (É/D/Ny/K),
  nem az asztal túloldalára; elég az asztal széléhez ≤ 44 px-re állni. A játékos az ülőhelyre kerül, a
  könyv/étel/szövés az asztalnak az ő oldalán jelenik meg. Foglalt helyre nem ülhetsz („Foglalt”).
- Új: nagyobb asztalok és szobák mindenütt (iskolapad 76×40, étterem 112×64, iroda 104×56, szövőszék
  110×70, konyhaasztal 130×73; a nem-lakóházi szobák 520–640 × 380–480 px). Kis képernyőn a szoba kicsinyítve fér ki.
- Új: étterem-menü. Leülve a menüből (Limonádé 80, Palacsinta 120, Saláta 110, Fagyi 90, Húsleves 150,
  Rántott hús 260 Ft) rendelhetsz a pénztárcából; ~2,5 mp múlva az étel megjelenik az asztalon (legfeljebb 4
  tétel). „Eszem”: a legrégebbi étel megevése; „Felállok”: felállás. Fel/le nyíl vagy koppintás választ, `E` megerősít.
- Új: szövés a gyárban. A szövőszéknél leülve zoknit (12 s, +30 Ft), pulóvert (24 s, +70 Ft) vagy szvettert
  (30 s, +90 Ft) szőhetsz; a szövőszéken nő a szövet. A gyárban nincs órabér, az iroda fizet 5 mp-enként +10 Ft.
- Új: népesebb helyek. Az iskolában diákok és tanár, az étteremben vendégek és pincér, a boltban vásárlók és
  eladó, az irodában és a gyárban dolgozók vannak, és csinálják a dolgukat; az általuk foglalt helyre nem ülhetsz.
- Ismert: az NPC-k, a rendelések és a szövés csak helyiek (a többiek az ajtónál látnak); a félkész szövés
  felálláskor elvész; az NPC-k nem szilárdak (képileg átfedhetik a játékost); a szövőszéket ketten is
  használhatjátok (két fél gép); ülve a szoba a menüpanel melletti sávba kicsinyítve tolódik, kis telefonon (568×320) ≈ 0,45× méretű.
  Szerver-, hálózati és világváltozás nincs.

## 0.22.0 – 2026-12-23

- Új: bolt kosárral és pénztárral. A pékpolcon új áru (kifli, tojás, croissant) a répa, paradicsom,
  virsli, uborka mellett. Az áru mellett az `E` egy darabot tesz a kosárba (legfeljebb 9 db/fajta), a
  bal alsó kosárzónánál az `E` kiveszi az utolsó tételt; a pultnál (kasszagép) az `E` kifizeti a kosarat
  a pénztárcából, az áru a szatyorba kerül. Nincs elég pénz → „Nincs elég pénz: kell N Ft”, a kosár
  marad. A boltból kilépéskor a kosár törlődik (nincs lopás).
- Új: pénztárca. Induló 500 Ft; jobb felül látszik a pénz, a szatyor és a kosár. Iroda/gyár asztalánál
  ülve 5 mp-enként +10 Ft fizetés. Az árak fixek (kifli 40, tojás 60, croissant 90, répa 50, paradicsom
  70, virsli 120, uborka 60 Ft).
- Új: nagyobb otthon konyhával. A lakóház szobája 620–720 × 440–520 px (a seedből), szabványos arányú
  ággyal, szőnyeggel és szekrénnyel marad; a jobb felső sarokban kétajtós hűtő, asztal és szék. A
  hűtőnél az `E` a szatyorból betesz egy darabot, vagy (üres szatyornál) kivesz egyet a kézbe, étellel a
  kézben visszateszi; a hűtő házanként külön, ≤ 24 db. Étellel a kézben az asztalnál az `E` leültet, és
  3 mp alatt, 3 harapással megeszed az ételt (az étel kicsinyedik, morzsa hull). Kis képernyőn az otthon
  kicsinyítve fér ki.
- Mentés: a pénz, a szatyor és a hűtő a böngészőben (localStorage: `cica.wallet`, `cica.bag`,
  `cica.fridge`) marad meg; a kliens nem tölt fel haladást. Szerver-, hálózati és világváltozás
  nincs, szerver-kiadás nem kell.
- Javítás: étellel a kézben kint az `E` nem leteszi a földre (a szerver csak a könyv/ceruza/társas/maci
  letételt fogadja el, az étel elveszett volna), hanem visszateszi a szatyorba („Visszatetted a
  szatyorba”). Szerverváltozás nincs.
- Mentés: a kézben tartott étel is megmarad (`cica.hand`); az evés és a visszatevés is ment. A betöltött
  értékek korlátosak (pénz ≤ 10⁹, szatyor ≤ 99 db/fajta, hűtő ≤ 24 db, csak biztonságos egészek, a hűtő
  kulcsa számjegy). Két böngészőlapon az utolsó mentés nyer.
- Javítás: a legkisebb boltszobában az áru és a kosárzóna átfedésénél a legközelebbi zóna nyer; a HUD
  szatyor-/kosársora szűk (telefonos) vásznon összegzésre/„…”-ra rövidül, a boltban nincs külön kosársor.
- Ismert: az evés csak a szobában látszik, a
  többiek az ajtónál állva látják a játékost; pénzt csak az iroda/gyár asztalánál lehet keresni.

## 0.21.0 – 2026-12-22

- Új: csónak a tavakban. Minden tóban 1 (nagyobb tóban 2) kis fa evezős csónak ring a part közelében
  (a víz szélétől 60–110 px-re), pasztell színben. A partról az `E` megnyomásával (≤ 120 px-ről) fel
  lehet szállni, és a nyilakkal lehet vele menni a tavon: a sebessége az autóénak kb. harmada, lomhán
  fordul. A csónak mindig a vízben marad: a part felé érve a part mentén csúszik, majd megáll, de nem
  jön ki a szárazföldre. Menet közben V-alakú hullám van a tat mögött és az evezők húznak; állva
  lágyan ring. Telefonon a koppintás célja a vízre vágódik.
- Kiszállás: az `E` a víz széléhez közel (≈ 100–125 px-en belül, a csónak irányától függően) a part
  legközelebbi szabad pontjára teszi a játékost – de csak olyanra, ahonnan újra fel tudsz szállni a
  csónakba (a kiszállás nem hagyhatja a csónakot elérhetetlenül); a csónak a vízben marad ott, ahol van (mentődik, mint a többi megmozgatott jármű). Ha
  a parttól messze vagy, a „Menj a partra a kiszálláshoz” üzenet jelenik meg középen felül, és a
  csónakban maradsz. Ismert: ha tárgy van a kezedben, az `E` előbb azt teszi le.
- Világ: csónakok adódtak a tavakhoz (`World.boatSlotsIn`, `inWater`, `nearestShore`); a házak, utak,
  fák és a többi világelem nem változik. A többjátékos módban a többiek is csónakként látják.
- Szerver- és mentett adat nem változik: a `kind: 'csonak'` a szerver szűrőjén változtatás nélkül átmegy
  (`WORLD_VERSION` 2); szerver-kiadás nem kell. A régi kliens a csónakot autóként rajzolja.

## 0.20.0 – 2026-12-22

- Új: keréknyom a mezőn. Ha a saját autód letér az útról (és halad), két sötét keréknyom-csík
  marad mögötted a talajon, ~14 px-enként egy pontpár, a jármű tengelyétől ±18 px-re; a nyom addig
  látszik, amíg le vagy térve. Amikor visszatérsz az útra (vagy kiszállsz), a nyom ~6 mp alatt
  lassan elhalványul, majd eltűnik; ha közben újra letérsz, új nyom indul a halványuló régi mellett.
  Nincs nyom úton, állva, gyalogosan, lovon, tavon és hegyen, és más játékosok vagy a forgalmi
  autók sem hagynak. A nyom legfeljebb 600 pontpár (a legrégebbi kiesik).
- Csak kliens: nincs szerver-, protokoll- vagy mentésváltozás (a nyom nem mentődik, nem megy a
  hálózaton), a világverzió (`WORLD_VERSION` 2) és a mentett adatok nem változnak; szerver-kiadás
  nem kell.

## 0.19.0 – 2026-12-22

- Minden településen legalább 3 speciális ház áll (gyár, iskola, iroda, bolt, étterem; a 3-nál
  kevesebb házas településen mind speciális), a típusok közt szórva. A világ ezért kissé
  megváltozik: a városok közepén néhány lakóház speciális házzá alakul (a helye, mérete és ajtaja
  marad). Mérés (±12 régió, 359 város): a legalább 3 (vagy ha kevesebb a háza, mind) speciális
  házzal nem rendelkező városok száma 333 → 0.
- Az autók különböző típusúak, de mind lányosak: kabrió, kerek „bogár", kupé, kisbusz és
  limuzin, pasztell színekben (rózsaszín, lila, babakék, menta, barack, sárga…), szív-matricával,
  masnival vagy virággal, csillogó kerékaggyal. A modell a többjátékos módban is átmegy, így a
  többiek is a valódi autótípust látják.
- Új: az utakon közlekedő forgalom. Az autók a jobb oldalon haladnak (városban lassabban,
  országúton gyorsabban), megállnak a piros és a sárga lámpánál, az átkelő állat előtt, az előttük
  haladó jármű mögött és a gyalogos előtt. A parkoló, a letett (mozgatott) és a te autód is akadály
  nekik: ha a szemközti sáv szabad, kikerülik, különben megállnak mögötte, és ha ~6 mp-ig nem
  tudnak továbbmenni, elhalványulva eltűnnek. Két sáv között elfér a szemből jövő autó a keskeny
  utcán is, és két autó nem fordul egymásra ugyanarra az útra. Tömörek: nem lehet rajtuk átmenni,
  nekimenve a te autód lelassul és a kamera megrándul, a forgalmi autó 1–2 mp-re megáll; ha állsz
  (vagy lassan mész), a forgalmi autó enged, és nem tol el téged. Beszállni nem lehet beléjük.
- Ismert korlátok: az út végén az autó pillanatok alatt fordul, a lámpa nélküli kereszteződésben
  a keresztirányú autók nem figyelik egymást (átmehetnek egymáson), a kereszteződésben a kikerülő
  és a szemből jövő autó még kissé átfedhet, a zsákutcában véget érő és a ~6 mp-ig elakadt autók
  elhalványulnak, a mentett, megmozgatott autók a régi (piros) színüket tartják.
- **Szerver-kiadás kell** (`gcloud run deploy cica-game --source . --region europe-west1 --project
  cica-game --allow-unauthenticated --quiet`): az új szerver átengedi a `model` mezőt és kiszolgálja
  a `traffic.js`-t (enélkül a szerverről kiszolgált játék nem indul). Az új kliens régi szerverrel
  is működik (a Pages-ről), csak a többiek autói kabrióként látszanak. A mentett adatok és a
  világverzió (`WORLD_VERSION` 2) nem változik.

## 0.18.0 – 2026-12-22

- A speciális épületek a funkciójukat mutatják: a gyárnak fűrészfogas teteje, kéményei és
  rolós kapuja van; az iskolának óratornya és két sor ablaka; az irodának tetődoboza,
  antennája és sűrű ablakrácsa; a boltnak tetőperemes teteje, kirakata és csíkos napellenzője;
  az étteremnek tetőterasza, kéménye, ablakai és az ajtó melletti lámpása. A lakóházak ablakai
  is kaptak részleteket.
- Az épületek alapterülete, ütközése, ajtaja és belseje nem változott; a felépítmények a
  háztető hátsó felén állnak, és egy ház sem takarja másik ház ajtaját (a takarási sziluett a
  ténylegesen kirajzolt pontokat is lefedi, a gyári és az éttermi kémény füstjét is).
- A nagyobb takarási sziluett kissé megváltoztatja a világgenerálást: ugyanazon a területen
  (±40 000 px) a korábbi (0.17.0) világhoz képest a házak kb. 2,2%-a (9356-ból 209) alacsonyabb
  lett vagy kimaradt (45 alacsonyabb, 164 kimaradt), új ház nem jelent meg. A letett tárgyak és
  járművek helye csak szabad hellyel bővül; a mentett adatokban és a szerveren semmi sem változik.
- Mentett adatokat és a szervert nem érinti (nincs hálózati változás, a világverzió marad);
  szerver-kiadás nem kell.

## 0.17.0 – 2026-12-22

- Az országutakon időnként átugrik egy nyúl, őz vagy róka, a mezők mellett átballag egy
  tehén. Az átkelés előtt figyelmeztető tábla áll (vadveszély / állatok az úton, piros
  szegélyű háromszög), mindkét irányból; a figyelmeztető táblák nem fedik a városbejárati
  táblákat (ritkán egy átkelőnek csak az egyik oldalán áll tábla).
- Enyhe ütközés: ha egy járművel nekimész az átkelő állatnak, a jármű lelassul, a kamera
  röviden megrándul, az állat megijed és elszalad, egyre távolabb az úttesttől (nem sérül). Gyalogosan nincs ütközés.
- A városokban közlekedési lámpák állnak az egyes kereszteződésekben (zöld – sárga – piros
  ciklus); egyelőre csak látvány, nem akadály és nem hat a forgalomra.
- Mentett adatokat és a szervert nem érinti (nincs hálózati változás, a világverzió marad,
  a letett tárgyak és járművek érvényesek maradnak); szerver-kiadás nem kell.

## 0.16.0 – 2026-12-22

- Új, régió-alapú világ: nevesített városok (településtábla a bejáratnál, 30-as sebességkorlát
  a városban, „Vége" tábla a kijáratnál), köztük kanyargós, változó szélességű, szélesebb utak.
- Táj a városokon kívül: tavak és hegyek (nem lehet beléjük menni, az útkereső kikerüli),
  erdők, barázdás mezők; zöld talaj. A HUD kiírja a város nevét.
- A házak az utcák mentén sorban állnak, és egyik ház sem takarja más ház ajtaját.
- A játék a (0,0) város főutcáján kezdődik.
- Nagyon nagy nézetnél (pl. 4K) a világ-lekérdezés sugara korlátos (`MAX_VIEW_R`), így nem lassul be a képkocka; a kerti fák mindkét oldalon előfordulnak.
- A régi mentések nem érvényesek: a régi világban letett tárgyak és a mentett járműpozíciók
  elvesznek (új mentési kulcsok: `cica.items2`, `cica.vehicles2`; a szerver `{v:2,list}`
  formátumot és `w:2` jelzésű letételt fogad).
- Megjegyzés: amíg a szerver (Cloud Run) nincs újra kiadva, a megosztott letett tárgyak az új
  világban zavarosak lehetnek.

## 0.15.1 – 2026-12-18

- Javítás: a lóra/autóba a jármű teste mellett (fej, nyak, far, oldal) bárhol fel lehet
  szállni. Eddig a felszállási távolságot a jármű közepétől mértük (46 px), így a ló feje
  vagy hátsó része mellett állva az `E` nem szállított fel – koppintással, a ló rajzára
  koppintva derült ki. Most a jármű téglalap-testétől mérjük (34 px).

## 0.15.0 – 2026-12-18

- A játék telefonon is játszható (fekvő tájolásban, csak érintéssel): koppintásra a
  játékos odasétál, a jármű odavezet, a szobában odalép; a házakat és fákat kikerüli
  (útkeresés). Az `E`-gomb jobb alul a képernyőn van; a nyíl (billentyű) mindig felülírja.
- Éles kép telefonon (a képernyő sűrűségéhez igazodó vászon), álló tájolásnál
  „Fordítsd fekvőre a telefont" felirat, érintős súgó; a böngésző nagyítása és mozgatása engedélyezett.
- Az asztali (billentyűzetes) játék és a szerver változatlan.

## 0.14.0 – 2026-11-18

- Az iskolában a nyitott könyvben mindig más-más értelmes szó látszik a tanult
  betűkből (A O I M E); minden leüléskor új szó, akár ugyanahhoz a padhoz ülve is.
- A táblán 3-4 matek példa (összeadás/kivonás 1–10 között, 0–10 eredménnyel),
  némelyik kész és helyes, némelyik befejezetlen. Belépéskor új készlet, és a
  táblánál E-t nyomva újragenerálódik.

## 0.13.0 – 2026-11-18

- Nem jelenik meg olyan ház, amelynek a bejáratát eltakarná: a takart (hátsó)
  házat nem generáljuk, és a ház ajtaja elé eső fát is kihagyjuk – minden látható
  ház ajtaja szabadon látszik.
- A kutya időnként a legközelebbi fához megy, felemeli a hátsó lábát és lepisili.
- A lakóház kerítése kidolgozva: izometrikus léckerítés a ház előtt, kapu-réssel
  az ajtónál (nem takarja a bejáratot).

## 0.12.5 – 2026-11-18

- A lakószoba szekrénye most nyitott, látható polcokkal, és a tárgyak (könyv,
  társas, ceruzák, maci) a polcokon ülnek – nem lógnak ki a szobából. A könyv
  (lila) is jól látszik a nyitott, világos belsőben.

## 0.12.4 – 2026-11-18

- Javítás: a belső szoba mérete néha hibásan nagyon kicsi lett (a seed ELŐJELES
  eltolása miatt), ezért a berendezés (pl. az étterem alsó asztalai) kilógott a
  szobából. Most előjeltelen eltolás + elég nagy szoba – semmi sem lóg ki.
- Az ajtóhoz érve bőkezűbb a belépési táv (könnyebb odaállni és E-vel belépni).

## 0.12.3 – 2026-11-18

- Rendes macska-forma (fej, hegyes fülek, cirmos csíkok, felcsapott lengő farok)
  láb-animációval; változatos szín (cirmos, fekete, fehér, barna, szürke) a
  szürke „kaki" kinézet helyett.

## 0.12.2 – 2026-11-18

- Az ajtó mostantól MINDIG a kamera felőli (elülső) falon van: így minden ház
  ajtaja látszik, és elölről mindig megközelíthető. Megszűnt a „nyilacska"-jelző
  (az eddig hátsó falra eső ajtóknál), és a korábban elérhetetlen speciális
  épületekbe (pl. étterem) is be lehet lépni.

## 0.12.1 – 2026-11-18

- Javítás: a nagy speciális épületekbe (gyár, iskola, iroda, bolt, étterem) megint
  be lehet lépni. A `nearestDoor` a ház KÖZÉPpontja szerint szűrt, de a nagyobbra
  nőtt épületeknél az ajtó messzebb került a középtől, mint a keresési sugár –
  ezért a belépés nem talált házat. A keresés most tágabb sugarú.

## 0.12.0 – 2026-11-18

- A kutyák élethűbbek: valódi 4 lábú forma (test, fej, fülek, farok) láb-animációval,
  és céltudatosan kocognak, meg-megállva szaglászni (nem cikcakkoznak).
- A lovak Szilaj-szerűek: ívelt nyak, sörény és farok, 4 láb ügetés-animációval,
  ami a haladáshoz igazodik (állóban nem lép).
- Az autó rendes kabrió: látható eleje (motorháztető) és mind a négy oldala,
  nyitott utastér két üléssel, szélvédővel, kerekekkel, fényszóróval.

## 0.11.0 – 2026-11-18

- A speciális épületeken (gyár, iskola, iroda, bolt, étterem) a típus **teljes
  neve** (rövidítés nélkül) és egy **ikon** látszik kívül (az ajtó fölötti táblán)
  és belül is (fejléc a szoba tetején).
- A lakóházak vizuálisan elkülönülnek: kisebbek/alacsonyabbak, meleg-pasztell
  falszínek, **kémény + kis kertkapu**; a speciális épületek nagyobbak, hűvös
  palettából, lapos tetővel.

## 0.10.1 – 2026-11-18

- A többjátékos szerver kint van a Google Cloud Runon (projekt `cica-game`, régió
  `europe-west1`), Firestore-adatbázissal. A `game.js` `NET_SERVER`-je a felhős
  `wss://` címre mutat, így a GitHub Pages-en is működik a többjátékos mód.

## 0.10.0 – 2026-11-18

- Bolt: a polcokon mindig látszik az áru – répa, 3 paradicsom, 3 virsli, 2 uborka
  (nincs leülés, csak kijárat E-vel).
- Iroda: asztalok; az asztalhoz E-vel leülve egy nyitott könyv és egy ceruza van előtted.
- Gyár: asztal + szék; az asztalhoz E-vel leülve horgolni lehet (fonalgombolyag,
  horgolótű, félkész darab).
- Ezzel mind a hat háztípusnak (lakóház, iskola, étterem, bolt, iroda, gyár) van
  berendezett belseje.

## 0.9.0 – 2026-11-18

- Az étterem belseje berendezett: 3-4 asztal. Az asztalhoz érve E-vel leülsz, és
  megjelenik előtted a terítés: hús a tányéron, egy répa és egy pohár víz; újra
  E-vel felállsz, a kijáratnál E-vel kilépsz.
- A maradék típus (gyár, iroda, bolt) belseje továbbra is a típus nevével.

## 0.8.0 – 2026-11-18

- A felvett tárgyat (könyv, ceruza, társas, maci) E-vel bárhol le lehet tenni a
  földre; ott marad, és bárki (bármelyik játékos) felveheti.
- A letett tárgyak **megosztottak és mentettek**: a szerver közös listában tartja
  (`drop`/`take`/`items` üzenetek), korláttal (max. 300) és letétel-ráta-korláttal;
  a lista a store-ba mentődik (túléli az újraindulást) – ez a szerver első közös
  világállapota (ADR-0014).
- Offline (GitHub Pages, nincs szerver): a letett tárgyak helyben, localStorage-ban.
- Kint, ha nálad van tárgy, az E először leteszi; üres kézzel a közeli tárgyat felveszed.

## 0.7.0 – 2026-11-18

- Az iskola belseje berendezett: padok rácsban (4–6) és egy tábla a terem elején.
- A padhoz E-vel leülve egy nyitott könyv jelenik meg az eddig tanult betűkkel
  (A O I M E); újra E-vel felállás, a kijáratnál E-vel kilépés.
- A többi speciális típus (gyár, iroda, bolt, étterem) belseje továbbra is a típus
  nevével. A fizika/hálózat/szerver változatlan.

## 0.6.0 – 2026-11-17

- Az állatok nem mennek a házba (a háztól egy sima, egyoldali korláttal kint
  maradnak) – nincs több falramászás.
- A macskák időnként felmásznak a legközelebbi fára, és a lomb tetején ülnek,
  majd lejönnek (determinisztikus ciklus).
- Két közeli kutya fölött „Vau!" buborék jelenik meg, és egymás felé fordulnak
  (csak vizuális, nincs hang).

## 0.5.2 – 2026-11-17

- Az ajtók a fal síkjában fekszenek (izometrikus `doorQuad`), nem állnak ki
  billboardként.
- A tetők nem üresek: gerinc, cserépsorok és élek rajzolódnak a tetőlapokra
  (nyereg/sátor/lapos). A `shade` most világosítani is tud (0..255 közé vágva).
- Az állatok fajuknak megfelelően és eltérő fázissal mozognak: a macskák lassan,
  kis körzetben, meg-megállva; a kutyák fürgébben, nagyobb körben; a seedből vett
  fáziseltolás miatt már nem mozog mindegyik egyszerre.

## 0.5.1 – 2026-11-17

- Házrajz-javítás: a házak mostantól a **kamera felőli** (elülső) falakkal
  rajzolódnak, így nem néznek ki féloldalasnak/kinyitott könyvnek (a korábbi kód a
  kamerától elfelé néző falakat rajzolta). A tető is ehhez igazodik.
- Az ajtó a **valódi bejárat** (`h.door`) oldalán jelenik meg: ha elöl van, a nagy
  ajtó oda kerül; ha hátul (nem látható), egy sárga „bejárat" nyíl mutat rá, így
  egyértelmű, hova kell állni az E-hez.

## 0.5.0 – 2026-11-17

- A házak tömörek (nem átlátszók): csak a kamera felőli falak + körvonal (ADR-0011);
  a ház ajtaja nagy és egyértelmű.
- Fák a házak mellett, ütközéssel (ADR-0012): nem lehet átmenni rajtuk.
- Minden háznál egy kóborló kutya vagy macska (a háza körül, a seedből + időből).
- Szoba-interakciók (ADR-0013): az ágynál E-vel lefekvés (rövid alvás, elsötétül,
  majd felébred), a szekrénynél E-vel tárgy felvétele (a kézben látszik, kint is),
  az ajtónál E-vel kilépés (nagy, feliratos kijárat).
- A kézben tartott tárgy és az ágyban fekvés a többi játékosnak is látszik: a
  `netState`/`cleanState` most `hold` és `bed` mezőt is visz (**a szerver bővült**,
  a `server.test.js` is).

## 0.4.0 – 2026-11-17

- Hatféle háztípus a seedből (ADR-0010): lakóház, gyár, iskola, iroda, bolt,
  étterem; mindegyiknek ajtaja. A speciális típusok kis táblát kapnak az ajtó
  fölött (GY/IS/IR/BOLT/ÉT), így kívülről is megkülönböztethetők.
- A lakóház belseje berendezett (felirat nélkül): bal oldalon ágy, középen
  szőnyeg, jobb oldalon szekrény; a szekrény tetején 3 könyv + egy társas, alatta
  a padlón egy könyv, 3 színes ceruza és egy maci.
- A másik öt típus belseje egyszerű szoba, középen a típus nevével.
- Az ütközés, a fizika és a hálózat változatlan.

## 0.3.2 – 2026-11-17

- 2× szélesebb úttest (`ROAD_HALF`).
- Az autók 2× akkorák, és a talajon fekve, menetirányba forgatva rajzolódnak
  (`vehicleQuad` + talaj-sík izometrikus vetítés) – nincs több „dőlt" jármű.
- A ló is a talajon áll (ugyanaz a vetítés), nem dől.
- A korábbi `rotate+scale` megoldás nyírta a sprite-ot (ez okozta a dőlést);
  helyette minden jármű-sarkot a világban forgatunk, majd izometriába vetítünk.

## 0.3.1 – 2026-11-17

Látvány- és járműjavítások (a felhasználó jelzései alapján):

- A járművek az izometrikus szögük szerint állnak (`isoAngle`), nem „fejjel lefelé".
- Nagyobb autó- és ló-sprite-ok, arányos árnyékkal.
- A játékos látszik a lovon és az autóban (a rajzlista a járművet ÉS a rajta ülő
  személyt is tartalmazza; a többi játékoson is látszik, amin ül).
- A járművek ott maradnak, ahol leszálltunk, és a hely mentődik (localStorage,
  ADR-0009); egy elvezetett jármű az új helyén is megtalálható be-/felszálláshoz.

## 0.3.0 – 2026-11-17

Látvány: 2.5D izometrikus nézet (a játékmenet változatlan):

- Izometrikus vetítés (ADR-0006): `iso`, `worldToScreen` magassággal; a nyilak a
  képernyőhöz igazodnak (`screenToWorldDir`).
- Mélység szerinti takarás (ADR-0007): `buildDrawList` + `depthKey` – a házak,
  járművek és szereplők helyesen fedik egymást.
- Változatos, többszínű házak (ADR-0008): falszín/tetőszín paletta, 3-féle tető
  (nyereg/sátor/lapos), magasság; az ütközés változatlan (a `w`/`h` alaprajz).
- Változatos utcák izometrikusan (`drawStreets`, `streetStyle`).
- Felismerhető szereplők: ember/autó/ló alakú sprite-ok árnyékkal (`drawPerson`,
  `drawCarSprite`, `drawHorseSprite`).
- A fizika, a hálózat és a `server.js` érintetlen (`server.test.js` 58/58).

## 0.2.0 – 2026-11-17

A tényleges játék első rétege (nulláról, függőség nélkül):

- Végtelen, determinisztikusan generált város: utcarács és házak, mindig csak a
  kamera körüli cellák (ADR-0003: `hash32`, `onRoad`, `nearestRoad`, `housesIn`).
- Gyalogos játékos házütközéssel (`pushOutOfRect`, `collideHouses`).
- Elérhető lovak és autók az utak mentén (`vehiclesIn`).
- Közös, irányított járműfizika autóra és lóra (ADR-0004: `updateVehiclePhysics`,
  `VEH`); `E`-vel be-/felszállás (`toggleVehicle`), vezetés a nyilakkal.
- `E`-vel belépés a házakba külön belső szobába, kijárat `E`-vel (ADR-0005:
  `enterHouse`, `leaveHouse`, `updateInterior`, `drawInterior`).
- Többjátékos: a jármű/ló látszik a többieknek (`car`/`kind` a `netState`-ben);
  házban lét alatt a bejárati ajtó pozíciója utazik (szerver-módosítás nélkül).
- Vezérlő-súgó a HUD-on; új ADR-ek (0003–0005).

## 0.1.0 – 2026-11-17

A projekt váza létrehozva (a `gta-game` mintájára, függőség nélkül, build nélkül):

- `index.html` + `game.js`: minimális játék-csonk – nyilakkal mozgatható játékos,
  a többi játékos kirajzolása a szerverről (ADR-0001).
- `server.js`: függőség nélküli többjátékos WebSocket-szerver, fiókokkal,
  Google-belépéssel és PvP-vel (ADR-0002).
- `tests/smoke.test.js`: füstteszt a csonkhoz (kamu böngészőkörnyezet, Node).
- `tests/server.test.js`: a szerver tesztje két valódi WebSocket-klienssel.
- `.github/workflows/deploy.yml`: CI – teszt, majd publikálás GitHub Pages-re.
- `Dockerfile`, `.gcloudignore`: a szerver a Google Cloud Runra (külön `cica-game`
  projekt).
- `docs/adr/`: architekturális döntések naplója.
