#!/usr/bin/env bash
# Képernyőképek jellegzetes helyzetekről (kiadás előtti szemrevételezéshez). Kimenet: shots/*.png (nincs verziózva).
# Használat: scripts/screenshots.sh   (macOS Chrome kell; CHROME=… felülírható)
set -eu
cd "$(dirname "$0")/.."
CHROME="${CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}"
OUT="$PWD/shots"; TMP="$(mktemp -d)"; mkdir -p "$OUT"
cp index.html world.js traffic.js transit.js sprites.js rideview.js zoo.js shops.js learn.js hair.js playhouse.js clinic.js fabrika.js konyv.js piac.js bank.js szolg.js temak.js temak2.js tura.js rows.js voices.js sound.js szepit.js stable.js rounds.js help.js bag.js piacnap.js futar.js prices.js cheat.js game.js "$TMP/"
# név|szélesség|magasság|ido|JS (a game.js végén fut 300 ms után)
SCENES=(
 "kezdopont|1000|640|100|"
 "ejszaka|1000|640|2|"
 "tel|1000|640|1560|"
 "megallo|1000|640|100|const L=transitLines()[0],s=L.stops[0];let t0=0;for(let t=0;t<500;t+=0.5)if([0,1].some(k=>World.transitAt(L,k,t).at===0)){t0=t;break}worldClock=()=>t0;player.x=s.x+60;player.y=s.y+60;"
 "vonat|1000|640|100|const V=transitLines().find(l=>l.kind==='vonat');player.ride={line:V,k:0};rideViewSync();rideView.t0=0;"
 "strand|1000|640|100|const b=World.beach();player.x=b.spawn.x;player.y=b.spawn.y;"
 "telefon|568|320|100|"
 "futar|568|320|100|setTouchMode(true);const t=World.townsOnIsland()[0];applyBiz({cukraszda:3,pizzeria:2});enterHouse(World.housesIn(t.x,t.y,t.r+300).find(q=>q.type==='uzlet'));fut.n=1;openFut();for(const g of [0,1,2])futAct('csomag',g);futAct('utvonal');for(const g of [0,1,2])futAct('cel',g);futAct('indul');"
 "piacnap|568|320|100|touchMode=true;const t=World.townsOnIsland()[0];enterHouse(World.housesIn(t.x,t.y,t.r+300).find(q=>q.type==='uzlet'));player.money=900;openNap();for(const g of [0,1,2,3,4,5])napAct('plusz',g);napAct('arak');for(const g of [0,1,2,3,4,5])napAct('ar',g,1);napAct('nyit');"
)
cp "$TMP/game.js" "$TMP/game.orig.js"
for sc in "${SCENES[@]}"; do
  IFS='|' read -r name w h ido js <<<"$sc"
  cp "$TMP/game.orig.js" "$TMP/game.js"; printf '\nsetTimeout(()=>{%s},300);\n' "$js" >> "$TMP/game.js"
  "$CHROME" --headless=new --disable-gpu --window-size="$w,$h" --virtual-time-budget=4000 --screenshot="$OUT/$name.png" "file://$TMP/index.html?ido=$ido" >/dev/null 2>&1 || true
  echo "shots/$name.png"
done
rm -rf "$TMP"
