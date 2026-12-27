'use strict';
// Kliens-modul (a game.js ELŐTT töltődik, közös globális tér): betöltéskor csak definiál; a game.js neveit csak a függvények használják, futás közben.
// ===== Istálló (ADR-0063): minden településen van egy, itt lehet lovat bérelni =====
// A bérelt ló közönséges mozgatott jármű (`movedVehicles`, id RENT_HORSE): le lehet szállni róla, ott marad, és a mentés is viszi. Egyszerre egy bérelt ló van.
// Nincs időkorlát és büntetés: bármelyik istállónál visszaadható, új bérlésnél az előző magától hazamegy.
const RENT_HORSE = 'ber:lo', HORSE_RENT = 50, HORSE_BACK_R = 130, HORSE_AWAY = 150, STALL_WAIT = 1.5;   // HORSE_BACK_R: lóháton ilyen közel az ajtóhoz az E visszaadja; bérlés után csak akkor, ha a játékos már járt HORSE_AWAY-nél messzebb az ajtótól. STALL_WAIT: visszaadás után ennyi mp-ig nem bérel (dupla E)
let rentDoor = null, stallBackT = -Infinity;             // rentDoor: annak az istállónak az ajtaja, ahonnan épp indulunk (null: már eljött onnan)
const STABLE_HORSES = Object.freeze([{ label: 'CSOKI', color: '#8a5a2b' }, { label: 'MÉZ', color: '#c9a27a' }, { label: 'ÉJFÉL', color: '#3a2d22' }, { label: 'FELHŐ', color: '#d8d0c0' }]);
// egy elrendezés-forrás: a rajz, az E és a súgó is ebből olvas
function stableLayout(rw, rh) {
  const n = STABLE_HORSES.length, w = (rw - 40) / n;
  return { stalls: STABLE_HORSES.map((q, i) => ({ x: 20 + w * (i + 0.5), y: rh * 0.36, w: w - 10, h: rh * 0.36 })), exit: { x: rw / 2, y: rh - 10 } };
}
function stableTarget(r, x, y) {                         // a legközelebbi állás sorszáma, vagy -1
  let bi = -1, bd = 44; stableLayout(r.rw, r.rh).stalls.forEach((z, i) => { const d = edgeDist(z, x, y); if (d < bd) { bd = d; bi = i; } }); return bi;
}
const rentedHorse = () => movedVehicles.get(RENT_HORSE) || null;
const stallEmpty = (i) => { const v = rentedHorse(); return !!v && v.color === STABLE_HORSES[i].color; };   // a bérelt ló állása üres
function returnHorse() {                                 // a ló visszakerül az istállóba (bárhonnan)
  if (!rentedHorse() && !(player.riding && player.riding.id === RENT_HORSE)) return false;
  movedVehicles.delete(RENT_HORSE); vehiclesVer++;
  if (player.riding && player.riding.id === RENT_HORSE) { player.riding = null; navClear(); }
  saveVehicles(); return true;
}
function rentHorse(i) {                                  // bérlés: a ló az istálló előtt áll, és már rajta is ülsz
  const q = STABLE_HORSES[i], h = player.inHouse && player.inHouse.house;
  if (!q || !h) return { ok: false, msg: '' };
  if (!(player.money >= HORSE_RENT)) return { ok: false, msg: `KEVÉS A PÉNZ: ${HORSE_RENT} Ft KELL` };
  const spot = vehicleSpotNear(h); if (!spot) return { ok: false, msg: 'NINCS HELY AZ AJTÓ ELŐTT' };
  returnHorse();
  setVehicleMoved(RENT_HORSE, { x: spot.x, y: spot.y, angle: Math.PI / 2, speed: 0, kind: 'lo', color: q.color }); saveVehicles();
  startAct('pay'); player.money -= HORSE_RENT; saveEconomy();
  leaveHouse(); player.riding = vehicleFrom(RENT_HORSE, rentedHorse()); player.x = spot.x; player.y = spot.y; player.a = Math.PI / 2; rentDoor = { x: h.door.x, y: h.door.y };
  return { ok: true, msg: `JÓ LOVAGLÁST! A LOVAD: ${q.label}` };
}
function stableUse(i) {                                  // E egy állásnál: üres (a bérelt lóé) → visszaadás, különben bérlés
  if (time - stallBackT < STALL_WAIT) return;
  if (stallEmpty(i)) { returnHorse(); stallBackT = time; showMsg(`${STABLE_HORSES[i].label} HAZAJÖTT`); return; }
  showMsg(rentHorse(i).msg, 3);
}
function stableTick() { if (rentDoor && Math.hypot(player.x - rentDoor.x, player.y - rentDoor.y) > HORSE_AWAY) rentDoor = null; }
// lóháton az istálló ajtajánál: ide adható vissza a bérelt ló
function stableDoorNear() {
  if (!player.riding || player.riding.id !== RENT_HORSE || rentDoor) return null;
  const h = nearestDoor(player.x, player.y, HORSE_BACK_R); return h && h.type === 'istallo' ? h : null;
}
function returnAtDoor() {
  const h = stableDoorNear(); if (!h) return false;
  returnHorse(); player.x = h.door.x; player.y = h.door.y + 18; showMsg('VISSZAADTAD A LOVAT. KÖSZÖNI!', 3); return true;
}
function drawStable(ox, oy, rw, rh) {
  const L = stableLayout(rw, rh);
  ctx.fillStyle = '#c99a5b'; ctx.fillRect(ox + 8, oy + 8, rw - 16, rh - 16);
  ctx.strokeStyle = '#b5864a'; ctx.lineWidth = 2;                                                          // szalmaszálak a padlón
  for (let k = 0; k < 40; k++) { const x = ox + 20 + (k * 97) % (rw - 50), y = oy + rh * 0.6 + (k * 53) % (rh * 0.32); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 9, y + (k % 3 - 1) * 4); ctx.stroke(); }
  L.stalls.forEach((z, i) => {
    const q = STABLE_HORSES[i], x = ox + z.x, y = oy + z.y, x0 = x - z.w / 2, y0 = y - z.h / 2, out = stallEmpty(i);
    ctx.fillStyle = '#e8c878'; ctx.fillRect(x0, y0, z.w, z.h);                                             // szalma
    ctx.fillStyle = '#8a5a34'; ctx.fillRect(x0 - 5, y0 - 6, 6, z.h + 12); ctx.fillRect(x0 + z.w - 1, y0 - 6, 6, z.h + 12); ctx.fillRect(x0 - 5, y0 - 8, z.w + 10, 8);
    if (!out) { ctx.save(); ctx.translate(x - z.w * 0.06, y + z.h * 0.3); const k = Math.min(1.1, z.w / 135); ctx.scale(k, k); drawHorseSprite(0, 0, -Math.PI / 4, q.color, '', { moving: false }); ctx.restore(); }   // oldalról látszik
    ctx.textAlign = 'center'; ctx.font = 'bold 15px sans-serif'; ctx.fillStyle = '#3a2412'; ctx.fillText(q.label, x, y0 + 18);
    ctx.fillStyle = 'rgba(20,16,12,0.82)'; ctx.fillRect(x - 48, y0 + z.h + 4, 96, 22);
    ctx.fillStyle = out ? '#ffe08a' : player.money >= HORSE_RENT ? '#9fe6a8' : '#f0a0a0'; ctx.fillText(out ? 'NÁLAD VAN' : `${HORSE_RENT} Ft`, x, y0 + z.h + 20);
  });
  ctx.textAlign = 'left';
}
