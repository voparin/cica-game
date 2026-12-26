#!/usr/bin/env bash
# Kiadás: a munkaág (alapból az aktuális) tolása a main-re, a CI megvárása, az élő verzió ellenőrzése.
# Használat: scripts/release.sh   (CSAK a felhasználó kifejezett jóváhagyása után futtasd!)
# Ismert, átmeneti CI-hibák (Pages-artifact, időmérős teszt) esetén egyszer újraindítja a workflow-t.
set -u
cd "$(dirname "$0")/.."
BRANCH="$(git rev-parse --abbrev-ref HEAD)"
[ -z "$(git status --porcelain)" ] || { echo "Van nem commitolt változtatás – előbb commitolj."; exit 1; }
HEAD_SHORT="$(git rev-parse --short HEAD)"
git push -q origin "$BRANCH":main 2>&1 | grep -v credential
git branch -f main "$BRANCH" 2>/dev/null
echo "Tolva: $HEAD_SHORT"
live() { curl -s https://voparin.github.io/cica-game/ | grep -o 'world.js?v=[a-z0-9]\{7\}' | sed 's/.*=//'; }
retried=0
for i in $(seq 1 60); do
  sleep 10
  line="$(timeout 30 gh run list --commit "$(git rev-parse HEAD)" --limit 1 2>/dev/null)"
  status="$(echo "$line" | cut -f1)"; concl="$(echo "$line" | cut -f2)"
  if [ "$status" = "completed" ]; then
    if [ "$concl" = "success" ]; then
      [ "$(live)" = "$HEAD_SHORT" ] && { echo "KÉSZ: élő = $HEAD_SHORT"; exit 0; }
      echo "A CI kész, de az élő oldal még $(live) – várok…"; continue
    fi
    if [ "$retried" = 0 ]; then
      echo "A CI elbukott – újraindítom egyszer (workflow_dispatch). Ok:"
      timeout 60 gh run view "$(echo "$line" | awk -F'\t' '{print $7}')" --log-failed 2>&1 | grep -E "✗|Error|failed" | head -5
      gh workflow run deploy.yml --ref main >/dev/null; retried=1; sleep 20; continue
    fi
    echo "A CI másodszor is elbukott: nézd meg kézzel (gh run view --log-failed)."; exit 2
  fi
done
echo "Időtúllépés: a CI nem fejeződött be."; exit 3
