'use strict';
// A teszt-felület (global.G): csak a tesztek töltik be (tests/smoke.test.js a game.js után, EGY eval-ban, hogy a const/let közös maradjon);
// az éles oldal (index.html) nem tartalmazza. Új, tesztelt névnél ide vedd fel (a tests/fixtures/g-keys.json pillanatkép: `G_KEYS=1 node tests/smoke.test.js`).
if (typeof global !== 'undefined') {
  global.G = {
    familyAct, familyHere, familyNpcs, setFamilyAct: f => { familyAct = f || familyActBase; }, playBoard, joinDecorate, drawBoardGame, drawSleeper, BOARD_N, FAMILY_ACTS,
    FEED_SACK_MAX, PROD_SACK_MAX, applySacks, makesOf, prodCount, unloadProd, useFeedBox,
    get time() { return time; }, setTime: v => { time = v; }, beach, beachTarget, lieDown, closeList, openIceMenu, openRentMenu, listConfirm, buyIce,
    iceTick, rentPedal, endRental, rentalTick, rentalLeft, clampToBay, BEACH_ICE, RENT_TIME, setRental: v => { rental = v; },
    get rental() { return rental; }, school, SCHOOL_PICS, SCHOOL_POOL, newQuiz, answerQuiz, schoolLevel, schoolBadges, cleanStars, applySchool,
    setSchoolCheer: v => { schoolCheer = v; }, DECOR, DECOR_KEYS, DECOR_CATS, transitStopNear, drawZebras, applyClothes, changeClothes,
    get swim() { return swim; }, stash, transitTick, drawRideHud, releaseKeys, cleanOwned, transitLines, armTo, drawAnimalBody, startAct, playerPose,
    armsFor, ACT_T, farmLayout, furnKeys, inStock, castles, saveCastles, cleanCastles, rentalParked: () => (rental && rental.parked) || null, home,
    decor, isHome, claimHome, buyDecor, cleanHomeDecor, applyHomeDecor, closeFurniture, drawDecor, SALON, salonLayout, closeSalon, ownedVehicles,
    CLOTHES, CLOTH_KEYS, wardrobe, wear, outfitCode, cleanOutfit, buyCloth, cleanClothes, closeClothes, collideFences, ZOO, zooMood, zooLayout,
    zooTarget, drawZoo, drawZooAnimal, drawEconomyHud, SELL_PRICE, sellable, sellKind, drawWordCard, ecoHudBox: () => ecoBox, ACCT_BTN_BOTTOM, farm,
    ANIMALS, animalState, feedAnimal, collectAnimal, PLANT, plotPhase, sow, waterPlot, harvestPlot, acct, acctClear, acctRestore, acctRegister,
    acctLogin, acctLogout, acctOnOpen, acctTick, applyProgress, buildProgress, xmas, useFridge, fridgeRows, menuKind, FOODS, fridges, basketTotal,
    basketAdd, basketRemove, checkout, fridgeStash, fridgeTake, eatHeld, eatPose, homeLayout, roomScale, roomView, seatsOf, freeSeats, pickSeat, placeAt,
    roomTables, occupiedSeats, roomNpcs, loomSlots, MENU, orderDish, eatDish, drawDish, dishSpots, menuLayout, menuNav, menuTap, menuActive, PRODUCTS,
    factoryKind, factoryProducts, startWeave, weaveTick, drawLoom, drawProductIcon, drawMenuPanel, loadEconomy, saveEconomy, earnTick, player, net,
    netState, netReceive, updatePlayer, keys, houseMapBox, worldToMap, mapToWorld, fullMapView, miniMapView, miniMapBox, mapCloseBox, mapTowns,
    drawTownIcon, drawMiniMap, drawFullMap, openMap, closeMap, mapTap, get mapOpen() { return mapOpen; }, get mapBuilds() { return mapBuilds; },
    COAST_MARGIN, clampToIsland, collideCoast, drawSea, SEA_COLOR, blockedAt, lineClear, findPath, PATH_MAX, CLEAR_FOOT, CLEAR_VEH, navVehicleInput,
    detectTouch, makeTapTracker, screenToWorld, isTap, handleTap, navSet, navClear, get nav() { return nav; }, resize, setTouchMode, controlsHint,
    get canvas() { return canvas; }, buildDrop, buildTake, get localDropped() { return localDropped; }, dropHere, takeItem, groundItems, hash32, rand01,
    onRoad, spawnPoint, housesIn, coversDoor, HOUSE_WALLS, HOUSE_ROOFS, ROOF_TYPES, SPECIAL_WALLS, HOUSE_TYPES, houseType, houseSign, pushOutOfRect,
    collideHouses, collectObstacles, vehiclesIn, treesIn, collideTrees, TREE_R, treeBlocksDoor, animalFor, animalPose, animalsIn, BARK_RANGE,
    get traffic() { return traffic; }, updateTraffic, checkTrafficHits, resetTraffic, trafficGhosts, crossingAnimalsIn, checkAnimalHits, setWorldClock,
    clockFromSearch, get worldClock() { return worldClock; }, cycleClock, toggleTimeFreeze, loadTimeFreeze, timeButton,
    get timeFrozen() { return timeFrozen; }, nightState, nightLights, drawNight, resetNight, houseLit, NIGHT_MAX, skyHudText, draw,
    get camShake() { return camShake; }, animalHits, movedVehicles, setVehicleMoved, saveVehicles, loadVehicles, updateVehiclePhysics, VEH, VEH_BODY,
    vehicleReach, clampToWater, drawBoatSprite, BOAT_ENTER, get hudMsg() { return hudMsg; }, showMsg, toggleVehicle, updateDriving, onUse, enterHouse,
    leaveHouse, nearestDoor, updateInterior, drawInterior, roomFor, TYPE_LABEL, drawBedroom, bedroomLayout, drawItem, schoolLayout, drawSchool,
    SCHOOL_WORDS, makeMathProblems, restaurantLayout, drawRestaurant, shopLayout, workLayout, drawShop, drawWork, drawRoomHeader, iso, worldToScreen,
    ISO_X, ISO_Y, screenToWorldDir, vehicleQuad, depthKey, buildDrawList, viewRadius, MAX_VIEW_R, drawPerson, drawCarSprite, drawHorseSprite, drawShadow,
    get snowmen() { return snowmen; }, snowmanMelt, canBuildSnowman, buildSnowman, loadSnowmen, saveSnowmen, drawSnowman, drawTree, treeTint, treeSway,
    snowCover, windInfo, BLOSSOM_RGB, particles, updateLeaves, drawLeaves, resetLeaves, LEAF_MAX, FLAKE_MAX, FLAKE_COLOR, drawAnimal, drawDog, drawCat,
    drawGround, drawRoads, drawLakes, drawSign, drawLight, LIGHT_COLORS, drawHud, drawHouse, visibleWalls, doorSide, doorQuad, drawHouseIcon,
    drawHomeDetails, drawRoofFeatures, DOOR_W, DOOR_H, windowSlots, gateSlot, drawWallDetails, updateTracks, drawTracks, resetTracks, trackCount,
    trackAlpha, get tracks() { return tracks; }, TRACK_STEP, TRACK_HALF, TRACK_MAX, TRACK_FADE, drawCity, get W() { return W; }, get H() { return H; }
  };
}
