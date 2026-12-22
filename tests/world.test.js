'use strict';
// A világgenerátor (world.js) tesztje: tiszta függvények, böngésző nélkül.
// Futtatás: node tests/world.test.js   (kilépési kód 0 = minden rendben, függőség nélkül)

const World = require('../world.js');

let failed = 0;
function check(name, cond) { console.log(`${cond ? '✓' : '✗'} ${name}`); if (!cond) failed++; }

// --- váz: hash és állandók ---
check('World.hash32 stabil és a régi értékkel egyezik',
  World.hash32(3, 7) === 260807307 && World.hash32(3, 7) === World.hash32(3, 7)
  && World.hash32(-5, 12) === 141153385 && World.hash32(100000, -200000) === 3949629610);
check('World.rand01 a [0,1) tartományban van és determinisztikus',
  World.rand01(3, 7, 5) === World.rand01(3, 7, 5) && World.rand01(3, 7, 5) >= 0 && World.rand01(3, 7, 5) < 1
  && World.rand01(3, 7, 5) === World.hash32(3 * 2654435761 + 5, 7) / 4294967296);
check('World.C.REGION === 1800', World.C.REGION === 1800);
check('World.C.LEAD === 450', World.C.LEAD === 450);
check('World.C a feladat többi állandóját is tartalmazza',
  World.C.REGION_CACHE === 96 && World.C.SAMPLE === 40 && World.C.TOWN_STREET_W === 104
  && World.C.TOWN_R_MIN === 380 && World.C.TOWN_R_MAX === 520 && World.C.NODE_U_MIN === 0.3 && World.C.NODE_U_MAX === 0.7);

if (failed) { console.log(`\n${failed} teszt bukott`); process.exit(1); }
console.log('\nminden teszt rendben');
