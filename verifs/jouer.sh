#!/bin/bash
# jouer.sh "<script> <options>" : démarre le salon et la page, puis joue une ligne de plan.txt.
# Prévu pour GitHub. Les captures et les journaux vont dans verifs/captures.
set -o pipefail
cd "$(dirname "$0")/.." || exit 1
[ -n "$CI" ] || { echo "À lancer sur GitHub, pas sur ce PC."; exit 1; }
source verifs/ports.env
SORTIE="$PWD/verifs/captures"; mkdir -p "$SORTIE"
npm run build -w "@$JEU/engine" || exit 1
(cd packages/server && PORT=$SALON npx tsx src/index.ts $SALON_OPTIONS > "$SORTIE/salon.log" 2>&1) &
(cd packages/client && VITE_CHANNEL_URL="ws://localhost:$SALON/ws" npx vite --port "$PAGE" --strictPort > "$SORTIE/page.log" 2>&1) &
for i in $(seq 1 60); do curl -sf -o /dev/null "http://localhost:$PAGE/" && break; sleep 1; done
curl -sf -o /dev/null "http://localhost:$PAGE/" || { echo "La page ne répond pas"; cat "$SORTIE"/*.log; exit 1; }
cd verifs
touch .debut
timeout 600 node $1 2>&1 | tee "$SORTIE/journal.txt"; CODE=$?
find . -path ./node_modules -prune -o -path ./captures -prune -o \( -name '*.png' -o -name '*.jpg' \) -newer .debut -print | while read -r f; do mkdir -p "$SORTIE/$(dirname "$f")"; mv "$f" "$SORTIE/$f"; done
# Un script peut finir normalement en ayant noté un plantage : on le fait échouer ici.
grep -qE 'KO (EXC|console)' "$SORTIE/journal.txt" && CODE=1
echo "Points à regarder : $(grep -cE '^ *KO' "$SORTIE/journal.txt")"
[ $CODE = 0 ] || tail -20 "$SORTIE/salon.log"
exit $CODE
