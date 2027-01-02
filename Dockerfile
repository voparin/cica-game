# Cica game – többjátékos szerver a Google Cloud Runon. Függőség nélkül: csak a Node és a játék fájljai.
FROM node:22-slim
WORKDIR /app
COPY server.js index.html world.js traffic.js transit.js sprites.js rideview.js zoo.js shops.js learn.js hair.js playhouse.js clinic.js fabrika.js konyv.js piac.js bank.js szolg.js temak.js temak2.js tura.js rows.js voices.js sound.js szepit.js stable.js rounds.js help.js bag.js piacnap.js futar.js prices.js cheat.js game.js icon.svg icon-180.png icon-192.png icon-512.png manifest.webmanifest ./
ENV NODE_ENV=production
# a Cloud Run a PORT változóban adja meg, hol figyeljen a szerver (alapból 8080)
CMD ["node", "server.js"]
