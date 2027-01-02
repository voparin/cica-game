'use strict';
// Kliens-modul (a game.js ELŐTT töltődik, közös globális tér): betöltéskor csak definiál; a game.js neveit csak a függvények használják, futás közben.
// ===== Súgó (ADR-0059): mindenütt elérhető, helyzetfüggő =====
// A ❓ gomb (a Belépés mellett) vagy a H billentyű nyitja. Három rész: MOST (mit csinál itt az E – helpNow), a hely lehetőségei (helpPlace → HELP_PLACES),
// irányítás (helpControls); alul a verzió és a kiadás napja. Nyitva a játék áll. A helpNow az onUse sorrendjét követi: ha ott új ág kerül be, ide is kell.
const GAME_VERSION = '0.77.0', GAME_DATE = '2027-01-02';   // egyezik a CHANGELOG legfelső verziójával (docs.test.js); a dátumot a deploy.yml a kiadás napjára írja
const HELP_MONTHS = ['január', 'február', 'március', 'április', 'május', 'június', 'július', 'augusztus', 'szeptember', 'október', 'november', 'december'];
function helpVersion() { const [y, m, d] = GAME_DATE.split('-').map(Number); return `Verzió: ${GAME_VERSION} · Kiadva: ${y}. ${HELP_MONTHS[m - 1]} ${d}.`; }

const HELP_DOOR = { lakohaz: ['🏠', 'EGY HÁZBA'], bolt: ['🛒', 'A BOLTBA'], etterem: ['🍽️', 'AZ ÉTTEREMBE'], iskola: ['🏫', 'AZ ISKOLÁBA'], iroda: ['💼', 'AZ IRODÁBA'], gyar: ['🏭', 'A GYÁRBA'], szalon: ['🚗', 'A JÁRMŰSZALONBA'], allatkert: ['🦁', 'AZ ÁLLATKERTBE'], tanya: ['🐄', 'A TANYÁRA'], uzlet: ['🏪', 'A BOLTSORBA'], istallo: ['🐴', 'AZ ISTÁLLÓBA'] };
const HELP_VEH = { auto: ['🚗', 'BESZÁLLSZ AZ AUTÓBA'], lo: ['🐴', 'FELÜLSZ A LÓRA'], csonak: ['🛶', 'BESZÁLLSZ A CSÓNAKBA'] };
const HELP_BEACH = { agy: ['🏖️', 'NAPOZOL'], fagyi: ['🍦', 'FAGYIT VESZEL'], berles: ['🚲', 'VÍZIBICIKLIT BÉRELSZ'], fulke: ['🩱', 'ÁTÖLTÖZÖL'], var: ['🏰', 'HOMOKVÁRAT ÉPÍTESZ'], ugral: ['🤸', 'UGRÁLSZ AZ UGRÁLÓVÁRBAN'], foka: ['🦭', 'HALAT ADSZ A FÓKÁNAK'], bicikli: ['🚲', 'VISSZASZÁLLSZ A VÍZIBICIKLIRE'] };
const HELP_MENU = { allat: null, lista: ['📋', 'VÁLASZTASZ A LISTÁBÓL'], mag: ['🌱', 'ELVETED A KIJELÖLT MAGOT'], hut: ['🧊', 'KIVESZED VAGY BETESZED AZ ÉTELT'], szalon: ['🚗', 'MEGVESZED A KIJELÖLT JÁRMŰVET'], iskola: ['✏️', 'VÁLASZOLSZ A KÉRDÉSRE'], etterem: ['🍕', 'RENDELSZ, ESZEL VAGY FELÁLLSZ'], gyar: ['🧶', 'ELKÉSZÍTED A KIJELÖLT DOLGOT'] };
// nyitott menünél a kijelölt sor szerint: a kilépő soron (FELÁLLOK / BEZÁR) az E feláll / bezár
function menuHelp() {
  const k = menuKind(), up = ['🧍', 'FELÁLLSZ'], shut = ['❌', 'BEZÁROD'];
  if (k === 'iskola') return !player.quiz || player.quiz.sel >= 3 ? up : HELP_MENU.iskola;
  if (k === 'gyar') return player.weave.sel >= myProducts().length ? up : HELP_MENU.gyar;
  if (k === 'etterem') return player.meal.sel === ROW_STAND ? up : player.meal.sel === ROW_EAT ? ['😋', 'ESZEL, HA MÁR KIHOZTÁK'] : ['🍕', 'MEGRENDELED'];
  if (k === 'szalon') return player.salonSel >= SALON.length ? shut : HELP_MENU.szalon;
  if (k === 'mag') return PLANT_KEYS[player.seedSel] ? HELP_MENU.mag : shut;
  if (k === 'hut') { const q = fridgeRows(fridgeSeed()), w = q[Math.max(0, Math.min(player.fridgeSel, q.length - 1))].kind; return w === 'close' ? shut : w === 'take' ? ['🧊', 'KIVESZED A HŰTŐBŐL'] : ['🧊', 'BETESZED A HŰTŐBE']; }
  const L = player.list, row = L.rows[L.sel]; if (!row || !row.id) return shut;
  if (L.kind === 'nyitas' && player.money < row.price) return ['💰', `GYŰJTS MÉG ${row.price - player.money} Ft-OT`];
  if (L.kind === 'bank') return bankHelp(row);
  if (L.kind === 'tura') return turaHelp(row);
  return row.id === '>' ? ['📋', 'MÉG TÖBB ÉTELT MUTAT'] : { kosar: ['🧺', 'VISSZATESZED A POLCRA'], eves: ['😋', 'EZT ESZED MEG'], fagyi: ['🍦', 'MEGVESZED EZT A FAGYIT'], berles: ['🚲', 'KIBÉRELED'], nyitas: ['🏪', 'MEGNYITOD EZT A BOLTOT'] }[L.kind] || HELP_MENU.lista;
}
const HELP_OUT = { k: 'kijarat', icon: '🚪', text: 'KIMÉSZ' };

// ---- MOST: mit tesz az E ebben a pillanatban: { k, icon, text } vagy null, ha semmi sincs közel ----
function helpNow() {
  const o = (k, a) => ({ k, icon: a[0], text: a[1] });
  if (mapOpen) return null;
  if (player.inHouse) return helpNowRoom(o);
  if (player.lounge != null) return o('fel', ['🧍', 'FELKELSZ']);
  if (player.bounce != null) return o('fel', ['🧍', 'LESZÁLLSZ AZ UGRÁLÓVÁRRÓL']);
  if (player.ride) return World.transitAt(player.ride.line, player.ride.k, worldClock()).at >= 0 ? o('leszall', ['🚏', 'LESZÁLLSZ']) : o('var', ['⏳', 'A KÖVETKEZŐ MEGÁLLÓNÁL TUDSZ LESZÁLLNI']);
  if (isIce(player.holding)) return o('fagyi', ['🍦', 'MEGESZED A FAGYIT']);
  if (menuActive()) return o('menu', menuHelp());
  if (futNear()) return o('csomag', ['📦', 'ÁTADOD A CSOMAGOT']);
  const v = player.riding, bt = v ? null : beachTarget(player.x, player.y);
  if (bt) return o('strand', HELP_BEACH[bt.kind]);
  if (isFood(player.holding)) return o('szatyor', ['🛍️', 'ELTESZED AZ ÉTELT A SZATYORBA']);
  if (player.holding) return o('letesz', ['👇', 'LETESZED, AMI A KEZEDBEN VAN']);
  if (groundItems().some((it) => Math.hypot(it.x - player.x, it.y - player.y) < 44)) return o('felvesz', ['✋', 'FELVESZED A TÁRGYAT']);
  if (v) {
    if (v.ped) return o('kiszall', ['🚲', 'KISZÁLLSZ (A SZIGETNÉL KIKÖTSZ)']);
    if (v.kind === 'csonak') return boatExitSpot(v) ? o('kiszall', ['🏝️', 'KISZÁLLSZ A PARTRA']) : o('var', ['🛶', 'EVEZZ A PARTHOZ, OTT TUDSZ KISZÁLLNI']);
    if (stableDoorNear()) return o('kiszall', ['🐴', 'VISSZAADOD A LOVAT']);
    return o('kiszall', ['🧍', v.kind === 'lo' ? 'LESZÁLLSZ A LÓRÓL' : 'KISZÁLLSZ AZ AUTÓBÓL']);
  }
  const h = nearestDoor(player.x, player.y, 52); if (h) { const d = HELP_DOOR[h.type || 'lakohaz'] || HELP_DOOR.lakohaz; return o('be', (h.type || 'lakohaz') === 'lakohaz' && isHome(h) ? ['🏡', 'HAZAMÉSZ'] : [d[0], 'BEMÉSZ ' + d[1]]); }
  const near = vehicleNear(); if (near) return o('beszall', HELP_VEH[near.kind] || HELP_VEH.auto);
  const s = transitStopNear(player.x, player.y);
  if (s) {
    const bus = s.line.kind === 'bus', wait = transitWait(s.line, s.idx, worldClock());
    return wait <= 0 ? o('felszall', [bus ? '🚌' : '🚆', bus ? 'FELSZÁLLSZ A BUSZRA' : 'FELSZÁLLSZ A VONATRA']) : o('var', ['⏳', `VÁRJ: ${bus ? 'A BUSZ' : 'A VONAT'} ${wait} MP MÚLVA JÖN`]);
  }
  return canBuildSnowman() ? o('hoember', ['⛄', 'HÓEMBERT ÉPÍTESZ']) : null;
}
function helpNowRoom(o) {
  const r = player.inHouse, m = r.room || {}, x = player.ix, y = player.iy, near = (z, d) => Math.hypot(x - z.x, y - z.y) < d, L = bedroomLayout(r.rw, r.rh);
  if (player.pen) return o('kifuto', [['🥕', player.pen.food ? 'MÁR NÁLAD VAN AZ ELESÉG' : 'KIVESZED AZ ELESÉGET'], player.pen.food ? ['😋', 'MEGETETED'] : ['🤗', 'MEGSIMOGATOD'], ['🚪', 'KIMÉSZ A KIFUTÓBÓL']][player.pen.sel]);
  if (player.shop) { const s = player.shop, L = bizOpts(s), k = L[s.sel]; return playFree(s) ? (playRoom.phase === 'szulok' || playRoom.happy ? o('var', playRoom.happy ? ['🥰', 'ÖRÜL, HOGY SEGÍTETTÉL'] : ['👋', 'JÖNNEK A SZÜLŐK']) : o('sajat', playRoom.kids.some((b) => b.need) ? ['🧸', 'ODAMÉSZ, AKINEK SEGÍTSÉG KELL'] : ['🤗', 'MEGSIMOGATOD, AKI MELLETT ÁLLSZ'])) : hairWork(s) ? o('sajat', s.id === 'rendelo' ? ['🏥', 'VIDD AZ ESZKÖZT A KARIKÁKRA'] : s.id === 'fabrika' ? ['🔨', 'VIDD A SZERSZÁMOT A KARIKÁKRA'] : ['💇', 'VIDD A SZERSZÁMOT A KARIKÁKRA']) : !k ? o('sajat', ['🚪', 'KIMÉSZ A BOLTODBÓL']) : bizBusy(s) ? o('var', ['⏳', 'VÁRJ EGY PILLANATOT']) : o('sajat', [bizThing(k)[0] || (s.cash ? '💰' : bizOf(s.id).icon), k === 'AD' || k === 'FRISS' ? 'ODAADOD A VEVŐNEK' : k === 'TUKOR' ? 'MEGMUTATOD A TÜKÖRBEN' : k === 'BEHOZOM' ? 'BEJÖN A GYEREK JÁTSZANI' : k === 'NYITAS' ? 'KINYITSZ, JÖNNEK A VEVŐK' : k === 'POLCRA' ? 'FELTESZED A POLCRA' : k === 'KESZITEM' ? 'ELKÉSZÍTED NEKI' : k === 'MATRICA' ? 'MATRICÁT ADSZ, MERT BÁTOR VOLT' : k === 'MEGIROM' ? 'MEGÍROD NEKI' : k === 'JEGYZEM' ? 'MEGJEGYEZTED, JÖHET A MUNKA' : `EZT VÁLASZTOD: ${bizThing(k)[1] || learnSay(k, s.o)}`]); }
  if (player.inBed) return o('var', ['😴', 'ALSZOL, MINDJÁRT FELÉBREDSZ']);
  if (player.eating) return o('var', ['😋', 'ESZEL, JÓ ÉTVÁGYAT!']);
  if (menuActive()) return o('menu', menuHelp());
  if (player.sitting != null) return o('fel', ['🧍', 'FELÁLLSZ']);
  if (m.shop) {
    const q = shopTarget(shopLayout(r.rw, r.rh), x, y); if (!q) return null;
    if ((q.k === 'kosar' || q.k === 'fizet') && !Object.keys(player.basket).length) return o('var', ['🧺', 'ÜRES A KOSÁR: ELŐBB VÁLASSZ A POLCRÓL']);
    if (q.k === 'elad' && !sellable(carried()).length) return o('var', ['🥕', 'NINCS MIT ELADNI: HOZZ TERMÉST A TANYÁRÓL']);
    return q.k === 'kijarat' ? HELP_OUT : o(q.k, { aru: ['🧺', 'A KOSÁRBA TESZED'], kosar: ['🧺', 'MEGNÉZED A KOSARAT'], fizet: ['💰', 'KIFIZETED, AMI A KOSÁRBAN VAN'], elad: ['🪙', 'ELADSZ A SZATYORBÓL'] }[q.k]);
  }
  if (near(m.furnished || m.school || m.dining || m.work || m.zoo || m.salon || m.stable || m.farm || m.biz ? L.exit : r.exit, 40)) return HELP_OUT;
  const far = near(L.exit, 60) && !m.farm ? HELP_OUT : null, seat = (T, a) => (!T.some((t) => edgeDist(t, x, y) <= SIT_RANGE) ? null : pickSeat(T, r.rw, r.rh, x, y, occupiedSeats(r)) ? o('leul', a) : o('var', ['🪑', 'EZ FOGLALT, KERESS MÁSIK HELYET']));
  if (m.school) {
    const S = schoolLayout(r.rw, r.rh), dB = edgeDist(S.board, x, y), dD = Math.min(...S.desks.map((d) => edgeDist(d, x, y)));
    if (dB <= 6 || (dD > SIT_RANGE && near(S.board, 52))) return o('tabla', ['🔢', 'ÚJ FELADAT KERÜL A TÁBLÁRA']);
    return seat(S.desks, ['✏️', 'LEÜLSZ TANULNI']) || far;
  }
  if (m.dining) return seat(restaurantLayout(r.rw, r.rh).tables, ['🍽️', 'LEÜLSZ ENNI']) || far;
  if (m.work) return seat(workLayout(r.rw, r.rh, m.work).tables, ['🪑', 'LEÜLSZ DOLGOZNI']) || far;
  if (m.zoo) { const t = zooTarget(r, x, y); return t ? o('kifutoba', ['🦁', `BEMÉSZ HOZZÁ: ${ZOO[t.i].label}`]) : far; }
  if (m.biz) { const t = bizTarget(r, x, y); return !t ? far : !t.id ? o('var', ['🚧', 'EZ A BOLT HAMAROSAN NYÍLIK']) : t.id === 'bank' && bizHas(t.id) ? o('sajat', ['🏦', 'BANK: PULT, BETÉT, RÉSZVÉNY']) : t.id === 'turabolt' && bizHas(t.id) ? o('sajat', ['⛺', 'TÚRABOLT: PULT, FELSZERELÉS']) : bizHas(t.id) ? o('sajat', [bizOf(t.id).icon, `BEÁLLSZ A PULT MÖGÉ: ${bizOf(t.id).label}`]) : rowBlock() ? o('var', ['🔒', `ELŐBB LEGYEN MEG MIND ITT: ${rowName(rowBlock())}`]) : o('kosar', ['🏪', `MEGNYITHATOD: ${bizOf(t.id).label}`]); }
  if (m.stable) { const i = stableTarget(r, x, y); return i < 0 ? far : stallEmpty(i) ? o('lo', ['🐴', 'VISSZAADOD A LOVAT']) : player.money < HORSE_RENT ? o('var', ['💰', `GYŰJTS MÉG ${HORSE_RENT - player.money} Ft-OT`]) : o('lo', ['🐴', `KIBÉRELED: ${STABLE_HORSES[i].label}, ${HORSE_RENT} Ft`]); }
  if (m.salon) return salonLayout(r.rw, r.rh).pads.some((z) => edgeDist(z, x, y) < 44) ? o('szalon', ['🚗', 'MEGNÉZED, MENNYIBE KERÜL']) : far;
  if (m.farm) {
    const t = farmTarget(farmLayout(r.rw, r.rh), x, y), seed = r.house.seed; if (!t) return null;
    if (t.k === 'lada' && player.feedSack >= FEED_SACK_MAX) return o('var', ['🌾', 'TELE A ZSÁK: ETESD MEG AZ ÁLLATOKAT']);
    if (t.k === 'lada') return o('lada', ['🌾', 'TAKARMÁNYT TESZEL A ZSÁKBA']);
    if (t.k === 'agyas') {
      const p = plotAt(seed, t.i), f = plotPhase(p, farmNow());
      if (f === 'erett' && (player.bag[p.crop] || 0) >= BAG_KIND_MAX) return o('var', ['🛍️', 'TELE A SZATYOR: ADJ EL BELŐLE A BOLTBAN']);
      return o('agyas', f === 'ures' ? ['🌱', 'MAGOT VETSZ'] : f === 'erett' ? ['🥕', 'LESZEDED, MEGÉRETT!'] : f === 'hajtas' && !p.watered ? ['💧', 'MEGÖNTÖZÖD'] : ['⏳', 'MÉG NŐ, VÁRJ EGY KICSIT']);
    }
    const st = animalState(animalAt(seed, t.i), farmNow());
    if (st === 'kesz' && prodCount() >= PROD_SACK_MAX) return o('var', ['🎒', 'TELE A ZSÁK: VIDD HAZA VAGY ADD EL']);
    return o('allat', st === 'kesz' ? ['🎁', `BEGYŰJTÖD: ${FOODS[makesOf(seed, t.i)].label.toUpperCase()}`] : st === 'termel' ? ['⏳', 'MÉG TERMEL, VÁRJ EGY KICSIT'] : player.feedSack > 0 || player.holding === FEED ? ['🌾', 'MEGETETED'] : ['🌾', 'ÉHES! HOZZ TAKARMÁNYT A LÁDÁBÓL']);
  }
  if (!m.furnished) return null;
  if (Math.abs(x - L.bed.x) < L.bed.w / 2 + 16 && Math.abs(y - L.bed.y) < L.bed.h / 2 + 16) return o('agy', ['🛏️', 'LEFEKSZEL ALUDNI']);
  if (near(L.fridge, 48)) return o('huto', ['🧊', 'KINYITOD A HŰTŐT']);
  const fam = familyHere(r) ? familyAct(r.house.seed >>> 0, time, cycleClock()) : '';
  if (fam === 'tarsas' && edgeDist(L.rug, x, y) <= 40) return o('tarsas', ['🎲', 'TÁRSASOZOL A CSALÁDDAL']);
  if (fam === 'disz' && !player.holding && edgeDist(L.tree, x, y) <= 30) return o('disz', ['🎄', 'SEGÍTESZ DÍSZÍTENI A FÁT']);
  if (edgeDist(L.kitchenTable, x, y) <= SIT_RANGE) {
    if (prodCount() && !isFood(player.holding) && (player.holding || !fridgeFull(r.house.seed))) return fridgeFull(r.house.seed) ? o('var', ['🧊', 'TELE A HŰTŐ: ELŐBB EGYÉL BELŐLE']) : o('kirak', ['🥚', 'KIPAKOLOD A TERMÉK-ZSÁKOT']);
    if (fam === 'eszik' && !player.holding) return o('asztal', ['🥐', 'EGYÜTT ESZEL A CSALÁDDAL']);
    if (isFood(player.holding)) return o('asztal', ['😋', 'LEÜLSZ ÉS MEGESZED']);
    return o('asztal', countSum(carried()) ? ['🍎', 'KIVÁLASZTOD, MIT ESZEL'] : ['🧊', 'ELŐBB HOZZ ENNIVALÓT A HŰTŐBŐL']);
  }
  if (edgeDist(L.claim, x, y) <= 30) return o('otthon', isHome(r.house) ? ['🏡', 'EZ MÁR AZ OTTHONOD'] : ['🏡', 'EZ LESZ AZ OTTHONOD']);
  const dC = edgeDist(L.cabinet, x, y), dT = edgeDist(L.tree, x, y);
  if (isHome(r.house)) {
    let bi = -1, d = 40; L.decorSlots.forEach((z, i) => { const q = edgeDist(z, x, y); if (q < d) { d = q; bi = i; } });
    if (bi >= 0 && d < Math.min(dC, dT)) return decor.placed[bi] ? o('butor', ['🛋️', 'FELVESZED A BÚTORT']) : DECOR_KEYS.some((k) => decor.own[k] && !decor.placed.includes(k)) ? o('butor', ['🛋️', 'LETESZED A BÚTORT']) : o('var', ['🛒', 'IDE BÚTOR FÉR: VEGYÉL A BOLTBAN']);
  }
  if (Math.min(dC, dT) <= 40) {
    const orn = isOrn(player.holding), left = ornInCabinet(r.house.seed).length;
    if (dC <= dT) return orn ? o('disz', ['🎁', 'VISSZATESZED A DÍSZT']) : player.holding ? o('var', ['✋', 'ELŐBB TEDD LE, AMI A KEZEDBEN VAN']) : left ? o('disz', ['🎁', 'DÍSZT VESZEL A SZEKRÉNYBŐL']) : o('var', ['🎄', 'MINDEN DÍSZ A FÁN VAN']);
    return orn ? o('disz', ['🎄', 'FELTESZED A DÍSZT A FÁRA']) : o('var', ['🎄', left ? 'ELŐBB VEGYÉL DÍSZT A SZEKRÉNYBŐL' : 'MINDEN DÍSZ A FÁN VAN']);
  }
  if (isFood(player.holding) && L.items.some((it) => Math.hypot(x - it.x, y - it.y) < 42)) return o('var', ['🍎', 'ELŐBB EDD MEG, VAGY TEDD A HŰTŐBE']);
  if (L.items.some((it) => Math.hypot(x - it.x, y - it.y) < 42)) return o('targy', ['🧸', 'FELVESZED VAGY VISSZATESZED A TÁRGYAT']);
  return far;
}

// ---- hol vagyunk: a HELP_PLACES kulcsa ----
function helpPlace() {
  if (mapOpen) return 'terkep';
  const r = player.inHouse;
  if (r) return player.pen ? 'kifuto' : player.shop ? 'sajat' : r.type === 'lakohaz' ? (isHome(r.house) ? 'otthon' : 'lakohaz') : hasOwn(HELP_PLACES, r.type) ? r.type : 'lakohaz';
  if (player.ride) return player.ride.line.kind === 'bus' ? 'busz' : 'vonat';
  if (player.riding) return player.riding.ped ? 'vizibicikli' : player.riding.kind === 'csonak' ? 'csonak' : player.riding.kind === 'lo' ? 'lo' : 'auto';
  const I = isleNear(player.x, player.y, 60); if (I) return I === beach().isle ? 'sziget' : 'fokak';
  return beachNear(player.x, player.y, 120) ? 'strand' : 'utca';
}
// hely → { icon, title, rows: [[ikon, SZÓ, mondat]] }
const HELP_PLACES = {
  utca: { icon: '🏙️', title: 'KINT', rows: [['🚪', 'HÁZAK', 'Állj egy ajtó elé, és menj be. Az OTTHON táblás ház a tiéd.'], ['🚗', 'JÁRMŰVEK', 'Az autóba és a tavi csónakba beszállhatsz. Lovat az ISTÁLLÓBAN bérelhetsz.'], ['🚏', 'BUSZ ÉS VONAT', 'Várj a megállóban, és szállj fel, ha megérkezett.'], ['🗺️', 'TÉRKÉP', 'Koppints egy városra, és odamész.'], ['🏖️', 'STRAND', 'A sziget nyugati partján van.'], ['🏪', 'BOLTSOR', 'Minden városban van egy: ott saját boltot nyithatsz.']] },
  auto: { icon: '🚗', title: 'AUTÓBAN', rows: [['🚦', 'LÁMPA', 'Pirosnál állj meg, zöldnél mehetsz.'], ['🚂', 'SOROMPÓ', 'Ha piros, várd meg a vonatot vagy a buszt.'], ['⛲', 'KÖRFORGALOM', 'Menj körbe a szökőkút mellett.'], ['🦌', 'ÁLLATOK', 'Lassíts, ha állat megy át az úton.']] },
  lo: { icon: '🐴', title: 'LÓHÁTON', rows: [['🌳', 'BÁRHOVÁ', 'A réten is vágtathatsz.'], ['🐴', 'VISSZAADÁS', 'A bérelt lovat bármelyik istálló ajtajánál visszaadhatod.'], ['🚂', 'SOROMPÓ', 'Ha piros, várj.']] },
  csonak: { icon: '🛶', title: 'CSÓNAKBAN', rows: [['🌊', 'TÓ', 'Evezz körbe a tavon.'], ['🏝️', 'PART', 'Kiszállni a part mellett lehet.']] },
  vizibicikli: { icon: '🚲', title: 'VÍZIBICIKLIN', rows: [['🏰', 'SZIGET', 'Menj a szigethez, ott ugrálóvár van.'], ['🦭', 'FÓKÁK', 'A másik szigeten fókák laknak.'], ['⏱️', 'IDŐ', 'Fent látod, meddig a tiéd.']] },
  busz: { icon: '🚌', title: 'A BUSZON', rows: [['👀', 'KÖRÜLNÉZÉS', 'Húzd el a képet, vagy nyomd a ◀ ▶ gombot.'], ['🦊', 'ÁLLATOK', 'Figyeld, ki ugrik ki eléd!'], ['🚏', 'LESZÁLLÁS', 'Amikor a busz megáll.']] },
  vonat: { icon: '🚆', title: 'A VONATON', rows: [['👀', 'KÖRÜLNÉZÉS', 'Húzd el a képet, vagy nyomd a ◀ ▶ gombot.'], ['🦊', 'ÁLLATOK', 'Figyeld, ki ugrik ki eléd!'], ['🚏', 'LESZÁLLÁS', 'Amikor a vonat megáll.']] },
  strand: { icon: '🏖️', title: 'A STRANDON', rows: [['🍦', 'FAGYI', 'A fagyis kocsinál veheted meg.'], ['🏖️', 'NAPÁGY', 'Feküdj le napozni.'], ['🏰', 'HOMOKVÁR', 'Állj egy homokkupachoz, és építsd nagyra.'], ['🩱', 'FÜLKE', 'Itt veheted fel a fürdőruhát.'], ['🚲', 'VÍZIBICIKLI', 'A bódénál bérelheted, a szigetekre visz.']] },
  sziget: { icon: '🏝️', title: 'A SZIGETEN', rows: [['🤸', 'UGRÁLÓVÁR', 'Menj oda, és ugrálj.'], ['🚲', 'VÍZIBICIKLI', 'Ezzel jutsz vissza a partra.']] },
  fokak: { icon: '🦭', title: 'A FÓKÁKNÁL', rows: [['🐟', 'HAL', 'Állj egy fóka mellé, és etesd meg.'], ['🚲', 'VÍZIBICIKLI', 'Ezzel jutsz vissza a partra.']] },
  terkep: { icon: '🗺️', title: 'A TÉRKÉPEN', rows: [['🔴', 'EZ VAGY TE', 'A piros jel mutatja, hol vagy.'], ['🏙️', 'VÁROSOK', 'Ha kint vagy, koppints egyre, és odamész.'], ['❌', 'BEZÁRÁS', 'A piros X a bal felső sarokban.']] },
  lakohaz: { icon: '🏠', title: 'EGY HÁZBAN', rows: [['👨‍👩‍👧', 'CSALÁD', 'Társasozz, díszíts vagy egyél velük.'], ['🛏️', 'ÁGY', 'Aludhatsz egyet.'], ['🧊', 'HŰTŐ', 'Betehetsz és kivehetsz ételt.'], ['🏡', 'ITT LAKOM', 'A lábtörlőnél ez a ház lesz az otthonod.'], ['🧸', 'SZEKRÉNY', 'Felvehetsz egy játékot vagy tárgyat.']] },
  otthon: { icon: '🏡', title: 'OTTHON', rows: [['🛋️', 'BÚTOROK', 'Állj egy üres helyhez, és tedd le, amit a boltban vettél.'], ['🧊', 'HŰTŐ', 'Betehetsz és kivehetsz ételt.'], ['🍽️', 'ASZTAL', 'Itt ehetsz, és itt pakolod ki a tanyáról hozott zsákot.'], ['🎄', 'KARÁCSONYFA', 'Vegyél díszt a szekrényből, és tedd a fára.'], ['🛏️', 'ÁGY', 'Aludhatsz egyet.']] },
  bolt: { icon: '🛒', title: 'A BOLTBAN', rows: [['1️⃣', 'POLC', 'Állj az áruhoz, és tedd a kosárba.'], ['2️⃣', 'PÉNZTÁR', 'Fizesd ki, különben nem viheted el.'], ['🏷️', 'AKCIÓ', 'A plakáton lévő dolgok ma olcsóbbak.'], ['🪙', 'ELADÁS', 'A tanyán termett ételt itt eladhatod.'], ['🧺', 'KOSÁR', 'Itt visszateheted, ami mégsem kell.']] },
  etterem: { icon: '🍽️', title: 'AZ ÉTTEREMBEN', rows: [['1️⃣', 'ÜLJ LE', 'Állj egy szabad székhez.'], ['2️⃣', 'RENDELJ', 'Válassz az étlapról.'], ['3️⃣', 'EGYÉL', 'Ha kihozták, edd meg.']] },
  iskola: { icon: '🏫', title: 'AZ ISKOLÁBAN', rows: [['1️⃣', 'ÜLJ LE', 'Állj egy szabad padhoz.'], ['2️⃣', 'VÁLASZOLJ', 'Jó válaszért csillagot és pénzt kapsz.'], ['🏅', 'JELVÉNY', 'Sok csillagért jelvény jár.']] },
  iroda: { icon: '💼', title: 'AZ IRODÁBAN', rows: [['🪑', 'ÜLJ LE', 'Állj egy szabad íróasztalhoz.'], ['💰', 'FIZETÉS', 'Amíg ülsz, gyűlik a pénzed.']] },
  gyar: { icon: '🏭', title: 'A GYÁRBAN', rows: [['1️⃣', 'ÜLJ LE', 'Állj egy szabad géphez.'], ['2️⃣', 'VÁLASSZ', 'Döntsd el, mit készítesz.'], ['💰', 'FIZETÉS', 'Minden kész darabért pénzt kapsz.']] },
  szalon: { icon: '🚗', title: 'A JÁRMŰSZALONBAN', rows: [['👀', 'NÉZD MEG', 'Állj egy autóhoz vagy a lóhoz.'], ['💰', 'VEDD MEG', 'A tiéd az ajtó előtt vár.']] },
  istallo: { icon: '🐴', title: 'AZ ISTÁLLÓBAN', rows: [['👀', 'VÁLASSZ', 'Állj ahhoz a lóhoz, amelyik tetszik.'], ['💰', 'BÉRLÉS', 'Kifizeted, és már ülsz is a lovon.'], ['🏠', 'VISSZAADÁS', 'Bármelyik istállóba visszahozhatod. Ha másikat választasz, az előző magától hazamegy.']] },
  allatkert: { icon: '🦁', title: 'AZ ÁLLATKERTBEN', rows: [['🚶', 'MENJ BE', 'Állj egy állathoz, és menj be hozzá.'], ['🥕', 'ETETÉS', 'Bent a ládában van az elesége.'], ['🤗', 'SIMOGATÁS', 'Szeretik, ha megsimogatod őket.']] },
  kifuto: { icon: '🤗', title: 'AZ ÁLLATNÁL', rows: [['🥕', 'LÁDA', 'Vedd ki az eleséget, és add oda.'], ['🤗', 'SIMOGATÁS', 'Üres kézzel megsimogatod.'], ['🎪', 'MUTATVÁNY', 'Evés után megmutatja, mit tud.'], ['🚪', 'KAPU', 'Itt mész ki.']] },
  uzlet: { icon: '🏪', title: 'A BOLTSORON', rows: [['1️⃣', 'NYISS BOLTOT', 'Állj egy üzlethez, és nyisd ki. Az első a legolcsóbb.'], ['2️⃣', 'MENJ BE', 'A saját boltodban te vagy az eladó.'], ['🗺️', 'MÁS TELEPÜLÉSEK', 'Mindenhol az első boltot bármikor megnyithatod. A másodikhoz előbb fejezd be a megkezdett sort.'], ['🔨', 'FABRIKA', 'Reggel formákat készítesz fából, délután megveszik.'], ['📚', 'KÖNYVESBOLT', 'Délelőtt könyvet írsz, délután megveszik.'], ['❤️', 'SZÍVEK', 'Minden vevő egy szív. 5, 15 és 30 szívnél új dísz jár.']] },
  sajat: { icon: '🧑‍🍳', title: 'A BOLTODBAN', rows: [['💬', 'BUBORÉK', 'A vevő képpel mutatja, mit kér.'], ['👇', 'GOMBOK', 'Válaszd ki sorban, ami kell. Ha nem jó, próbáld újra. Utána a jó gomb villog.'], ['🤲', 'ODAADOM', 'A végén add oda, és pénzt kapsz. Néha te számolod meg, vagy te adsz vissza.'], ['🔴', 'KARIKÁK', 'Ahol karikát látsz, oda menj, vagy oda vidd a szerszámot.'], ['⭐', 'FRISS', 'Ha hoztál hozzávalót a tanyáról, több pénz jár.'], ['🚪', 'KI', 'Itt mész ki a boltból.']] },
  tanya: { icon: '🐄', title: 'A TANYÁN', rows: [['🌱', 'ÁGYÁS', 'Vess magot, öntözd meg, és szedd le, ha megérett.'], ['🌾', 'TAKARMÁNY', 'A ládából töltsd meg a zsákot.'], ['🐔', 'ÁLLATOK', 'Etesd meg őket, és várj, amíg kész az ajándékuk.'], ['🎒', 'ZSÁK', 'Vidd haza a konyhaasztalra, vagy add el a boltban.']] },
};
function helpRows(place = helpPlace()) {                 // a hely sorai; télen kint a hóember is
  const rows = HELP_PLACES[place].rows;
  return place === 'utca' && World.seasonInfo(cycleClock()).id === 3 ? [['⛄', 'HÓEMBER', 'Állj a hóra üres kézzel, és építs. Háromszor kell.'], ...rows] : rows;
}
function helpControls(place = helpPlace()) {             // az irányítás: csak az, ami ott és azon az eszközön él
  const out = !player.inHouse && !mapOpen, ride = !!player.ride, menu = menuActive(), t = touchMode;
  if (mapOpen) return t ? [['❌', 'TÉRKÉP BEZÁRÁSA']] : [['M', 'TÉRKÉP BEZÁRÁSA']];
  const rows = t ? [['👆', place === 'kifuto' || place === 'sajat' || menu ? 'KOPPINTS ARRA, AMIT VÁLASZTASZ' : ride ? 'HÚZD EL A KÉPET: KÖRÜLNÉZEL' : 'KOPPINTS ODA, AHOVÁ MENNI SZERETNÉL'], ['E', 'CSINÁLD! (A NAGY GOMB)']]
    : [['← ↑ ↓ →', menu ? 'VÁLASZTÁS' : ride ? 'KÖRÜLNÉZÉS' : player.riding ? 'VEZETÉS' : 'SÉTA'], ['E', 'CSINÁLD!']];
  if (ride) rows.push(t ? ['🗺️', 'KÉP FELÜLRŐL VAGY BELÜLRŐL (JOBBRA FENT)'] : ['V', 'KÉP FELÜLRŐL VAGY BELÜLRŐL']);
  if (!t || place !== 'sajat') rows.push([t ? '🎒' : 'B', t ? (out ? 'TÁSKÁM (JOBBRA FENT): MI VAN NÁLAD' : 'TÁSKÁM (BALRA LENT): MI VAN NÁLAD') : 'TÁSKÁM: MI VAN NÁLAD']);
  if (player.shop) rows.push([t ? '🔊' : 'N', 'HANG KI ÉS BE']);
  if (!t) rows.push(['M', 'TÉRKÉP'], ['T', timeFrozen ? 'AZ IDŐ ELINDÍTÁSA' : 'AZ IDŐ MEGÁLLÍTÁSA']);
  else if (out) rows.push(['🗺️', 'KIS TÉRKÉP (BALRA FENT): MEGNYÍLIK A NAGY'], [timeFrozen ? '▶' : '⏸', timeFrozen ? 'AZ IDŐ ELINDÍTÁSA' : 'AZ IDŐ MEGÁLLÍTÁSA']);
  if (place === 'uzlet' || place === 'sajat') rows.push([t ? '🎨' : 'R', 'SZÉPÍTÉS: DÍSZEKET VEHETSZ']);
  if (place === 'uzlet') rows.push([t ? '🎪' : 'V', 'PIACNAP: SAJÁT STAND EGY NAPRA'], [t ? '🚚' : 'K', 'KISZÁLLÍTÁS: CSOMAGOT VISZEL A HÁZAKHOZ']);
  if (!t) rows.push(['H', 'SÚGÓ']);
  return rows;
}

// ---- a panel (DOM: görgethető, minden jelenet fölött ott van) ----
const helpUi = { on: false, btn: null, panel: null, body: null, title: null, now: null, t: 0, right: 110 };
const helpOpen = () => helpUi.on;
function helpEl(tag, css, txt) { const e = document.createElement(tag); if (css) e.style.cssText = css; if (txt) e.textContent = txt; return e; }
function helpNowFill() {                                 // a MOST sáv szövege (nyitva másodpercenként frissül: a busz közben megérkezhet)
  const N = helpUi.now, now = helpNow(); if (!N) return;
  N.icon.textContent = now ? now.icon : '🚶'; N.head.textContent = !now || now.k === 'var' ? 'MOST' : touchMode ? 'MOST AZ E GOMB:' : 'MOST AZ E BETŰ:';
  N.text.textContent = now ? now.text : player.inHouse ? 'MENJ KÖZELEBB VALAMIHEZ' : 'MENJ EGY AJTÓHOZ, AUTÓHOZ VAGY MEGÁLLÓHOZ';
}
function helpTick(dt) {                                  // nyitott súgónál / táskánál képkockánként: a bérlés ideje is áll; a busz / vonat a menetrend szerint megy tovább
  if (!helpUi.on && !bagOpen() && !cheatOpen() && !szepOpen() && !napOpen() && !futOpen()) return;
  if (rental) rental.until += dt;
  if (player.ride) transitTick();
  if (!helpUi.on) return;
  helpUi.t += dt; if (helpUi.t >= 1) { helpUi.t = 0; helpNowFill(); }
}
function helpFill() {
  const place = helpPlace(), P = HELP_PLACES[place], B = helpUi.body; helpUi.title.textContent = `${P.icon} ${P.title}`; B.textContent = ''; helpUi.now = null; helpUi.t = 0;
  const add = (parent, tag, css, txt) => { const e = helpEl(tag, css, txt); parent.appendChild(e); return e; }, head = (p, txt) => add(p, 'div', 'font:bold 14px sans-serif;letter-spacing:.06em;color:#e8d9a0;margin:12px 0 6px;', txt);
  const key = 'flex:none;min-width:34px;box-sizing:border-box;text-align:center;font:bold 15px sans-serif;padding:5px 7px;border-radius:8px;background:rgba(255,255,255,.16);';
  if (!mapOpen) {
    const c = add(B, 'div', 'display:flex;align-items:center;gap:12px;padding:10px 12px;border-radius:12px;background:#ffd84a;color:#2a2210;');
    const icon = add(c, 'div', 'flex:none;font-size:34px;line-height:1;', ''), q = add(c, 'div', '');
    helpUi.now = { icon, head: add(q, 'div', 'font:bold 13px sans-serif;', ''), text: add(q, 'div', 'font:bold 19px sans-serif;', '') }; helpNowFill();
  }
  head(B, 'MIT LEHET ITT?');
  const g = add(B, 'div', 'display:grid;grid-template-columns:repeat(auto-fit,minmax(min(260px,100%),1fr));gap:8px;');
  for (const [i, w, s] of helpRows(place)) { const c = add(g, 'div', 'display:flex;align-items:center;gap:10px;padding:8px 10px;border-radius:10px;background:rgba(255,255,255,.09);'); add(c, 'div', 'flex:none;font-size:28px;line-height:1;', i); const q = add(c, 'div', ''); add(q, 'div', 'font:bold 16px sans-serif;', w); add(q, 'div', 'font:14px sans-serif;color:#d5dbe6;', s); }
  head(B, 'IRÁNYÍTÁS');
  const k = add(B, 'div', 'display:grid;grid-template-columns:repeat(auto-fit,minmax(min(260px,100%),1fr));gap:6px 12px;');
  for (const [i, w] of helpControls(place)) { const c = add(k, 'div', 'display:flex;align-items:center;gap:10px;font:bold 14px sans-serif;'); add(c, 'div', key, i); add(c, 'div', '', w); }
}
function openHelp() { if (!helpUi.panel || helpUi.on) return; releaseKeys(); helpFill(); if (helpUi.foot) helpUi.foot.textContent = helpVersion() + healthText() + tapText(); helpUi.on = true; helpUi.panel.armed = false; helpUi.panel.style.display = 'flex'; helpUi.body.scrollTop = 0; }
function closeHelp() { if (!helpUi.panel) return; helpUi.on = false; helpUi.panel.style.display = 'none'; }
function helpKey(e) {                                    // igaz, ha a súgóé volt a billentyű (nyitva mindent elnyel)
  const plain = !e.ctrlKey && !e.metaKey && !e.altKey, k = e.key;
  if (!helpUi.on) { if ((k === 'h' || k === 'H') && plain && !e.repeat && helpUi.panel) { openHelp(); return true; } return false; }
  if (!plain) return true;
  if (k === 'Escape' || ((k === 'h' || k === 'H') && !e.repeat)) closeHelp();
  else if (k === 'ArrowDown' || k === 'ArrowUp') { helpUi.body.scrollTop += k === 'ArrowDown' ? 60 : -60; if (e.preventDefault) e.preventDefault(); }
  return true;
}
function helpBtnPlace(acctW) {                           // a Belépés-gomb bal oldalán (a név hosszától függően)
  if (acctW > 0) helpUi.right = acctW + 16;
  if (helpUi.btn) helpUi.btn.style.right = `calc(${helpUi.right}px + env(safe-area-inset-right))`;
}
function panelShell(onClose, footText) {                  // közös DOM-panel (súgó, táska): fejléc ✕-szel, görgethető törzs, lábléc; null, ha nincs DOM
  if (typeof document === 'undefined' || !document.body || !document.body.appendChild || !document.createElement) return null;
  const panel = helpEl('div', 'display:none;position:fixed;inset:0;z-index:20;align-items:center;justify-content:center;background:rgba(0,0,0,.45);color:#fff;touch-action:manipulation;');
  const box = helpEl('div', 'display:flex;flex-direction:column;box-sizing:border-box;width:min(760px,calc(100vw - 24px - env(safe-area-inset-left) - env(safe-area-inset-right)));max-height:calc(100% - 16px);border-radius:16px;border:2px solid rgba(255,255,255,.5);background:rgba(20,24,36,.97);overflow:hidden;');
  const top = helpEl('div', 'flex:none;display:flex;align-items:center;justify-content:space-between;padding:8px 8px 8px 14px;background:rgba(255,255,255,.07);'), title = helpEl('div', 'font:bold 20px sans-serif;');
  const x = helpEl('button', 'flex:none;width:44px;height:44px;border:0;border-radius:10px;background:#c7563f;color:#fff;font:bold 22px sans-serif;cursor:pointer;touch-action:manipulation;', '✕'); x.ariaLabel = 'Bezár';
  const body = helpEl('div', 'flex:1 1 auto;min-height:0;overflow-y:auto;padding:12px 14px;-webkit-overflow-scrolling:touch;touch-action:pan-y;');
  const foot = helpEl('div', 'flex:none;padding:7px 14px;text-align:center;font:13px sans-serif;color:#c3cad8;background:rgba(255,255,255,.07);', footText);
  top.appendChild(title); top.appendChild(x); box.appendChild(top); box.appendChild(body); box.appendChild(foot); panel.appendChild(box);
  // a vászonra koppintva nyíló lap a pointerup-ra jelenik meg, és ugyanannak a koppintásnak a click-je már a lapra esik: csak az a kattintás zár,
  // amelyik a lapon is kezdődött (panel.armed; nyitáskor hamis), vagy billentyűről jött (detail 0)
  panel.armed = false; panel.onpointerdown = () => { panel.armed = true; };
  const ok = (e) => panel.armed || (e && e.detail === 0);
  x.onclick = (e) => { if (ok(e)) onClose(); }; panel.onclick = (e) => { if (e.target === panel && ok(e)) onClose(); }; document.body.appendChild(panel);
  return { panel, body, title, foot };
}
function initHelpUi() {
  const S = panelShell(closeHelp, helpVersion()); if (!S) return;
  const btn = helpEl('button', 'position:fixed;top:calc(6px + env(safe-area-inset-top));z-index:5;width:40px;height:40px;padding:0;border-radius:50%;border:2px solid #fff;background:#ffd84a;color:#2a2210;font:bold 24px sans-serif;cursor:pointer;touch-action:manipulation;', '?');
  btn.title = 'Súgó (H)'; btn.ariaLabel = 'Súgó';
  Object.assign(helpUi, { btn, panel: S.panel, body: S.body, title: S.title, foot: S.foot, on: false }); helpBtnPlace(0);
  btn.onclick = () => { if (btn.blur) btn.blur(); openHelp(); }; document.body.appendChild(btn);
}
