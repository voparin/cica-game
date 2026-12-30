# ADR-0073: Szolgáltatások: mosoda, szerviz, nyomozóiroda

- Állapot: Elfogadva
- Dátum: 2026-12-30

## Kontextus
A felhasználó specifikációja három szolgáltatást kér: mosoda (ruhák átvétele, mosása, vasalása), szervizpont (az eladott termékek hibájánál `CSERE` vagy `JAVÍTÁS`) és ujjlenyomatos nyomozás. A boltok (ADR-0071) és a bank (ADR-0072) után a második soron négy hely volt szabad.

## Döntés
- **Hely:** a `BIZ2` vége, a `szolg.js` modulban, a `piacStage` lépéstáblájával. A játékos a kiszolgáló, mint a többi boltban.
- **Mosoda:** 1–3 ruha, mind fehér vagy mind színes; a kosarat a játékos választja ki. Utána mosópor, mosás, teregetés, vasalás. Ruhánként 50 Ft.
- **Szerviz:** öt tárgy, a játék termékeiből (telefon, játékgép, szék, plüss, lámpa). A képen látszik, hogy kis baj van vagy kettétört. Kis bajnál `JAVÍTÁS`: minden tárgyhoz egy szerszám való. Töröttnél `CSERE`: a régi a hulladékba, az új az ügyfélhez. A plüssmaci mindig javítható, sosem kerül a hulladékba. 100 Ft.
- **Nyomozóiroda:** apró, ártalmatlan ügyek (torta, labda, váza, süti). Három vagy négy gyanúsítottnak állandó, jól megkülönböztethető ujjlenyomat-mintája van; a végén a tettes bocsánatot kér. 100 Ft.
- **Segítség:** a gondolkodós lépéseknél (kosár, javítás vagy csere, kié az ujjlenyomat) a jó gomb csak a második hiba után villog (`think`).

## Elvetett alternatívák
- A valóban eladott darabok követése a szervizhez: új mentett állapot kellene, a játékélmény ugyanaz.
- Rendőrség, bűnözők: kisgyereknek ijesztő lehet.

## Következmények
- (+) Nincs új mentett adat és szerverváltozás; csak a boltok meglévő szívszámlálója.
- (−) Aki a második sort már teljesen megvette, annál a sor újra hiányos, amíg az új üzleteket meg nem nyitja.
