#!/usr/bin/env bash
# Simulate independent GitHub runners using only a disposable local Git remote.
set -euo pipefail
export RUNNER_TEMP
RUNNER_TEMP=$(mktemp -d)
trap 'rm -r -- "$RUNNER_TEMP"' EXIT
export WORLD_ID=sample GITHUB_EVENT_NAME=schedule GITHUB_RUN_ATTEMPT=1 LLM_MODE=mock
export DATA_ROOT="$RUNNER_TEMP/input"
origin="$RUNNER_TEMP/origin.git"
git init -q -b main --bare "$origin"
node scripts/cloud.ts --data-root "$DATA_ROOT" --world "$WORLD_ID" --action init --seed pinecone-starter-v2
(
  cd "$DATA_ROOT/worlds/$WORLD_ID"
  git add runs
  git -c user.name=test -c user.email=test@example.org commit -qm automation
  git push -q "$origin" main
)
fresh() {
  DATA_ROOT=$(mktemp -d "$RUNNER_TEMP/runner.XXXXXX")
  root="$DATA_ROOT/worlds/$WORLD_ID"
  git clone -q "$origin" "$root"
}
change_receipt() {
  fresh
  echo "1 $1" > "$root/runs/heartbeat"
  git -C "$root" -c user.name=test -c user.email=test@example.org commit -qam receipt
  git -C "$root" push -q
}
export ACTION=tick NOTE_AFTER_WORLD_DAYS=1
fresh
if GITHUB_RUN_ATTEMPT=2 bash cloud/live.sh; then exit 1; fi
if GITHUB_EVENT_NAME=workflow_dispatch bash cloud/live.sh; then exit 1; fi
bash cloud/live.sh
fresh
grep -q '"day": 1,' "$root/state/world.json"
grep -q waiting_note "$root/runs/inbox.json"
before=$(git -C "$root" rev-parse HEAD)
bash cloud/live.sh
fresh
[[ $(git -C "$root" rev-parse HEAD) == "$before" ]]
ticket=$(node -p "require('$root/runs/inbox.json').ticket")
REVIEW_TICKET=$ticket ACTION=skip bash cloud/live.sh
change_receipt 0
fresh
bash cloud/live.sh
fresh
grep -q '"day": 2,' "$root/state/world.json"
git -C "$root" show HEAD^:state/world.json | grep '"day": 1,'
node scripts/simulate.ts --from-world "$root" --days 2 | grep '"start":2,"end":4'
node scripts/simulate.ts --from-world "$root" --ref HEAD^ --days 1 | grep '"start":1,"end":2'
[[ -z $(git -C "$root" status --porcelain) ]]
node scripts/publish.ts --data-root "$DATA_ROOT" --world "$WORLD_ID" --output "$RUNNER_TEMP/text"
[[ ! -s $RUNNER_TEMP/text/art.txt ]]
cp logo.png "$root/daily-illustrations/day-002.png"
node scripts/publish.ts --data-root "$DATA_ROOT" --world "$WORLD_ID" --output "$RUNNER_TEMP/journal"
cmp "$root/reports/day-002.md" "$RUNNER_TEMP/journal/reports/day-002.md"
[[ ! -e $RUNNER_TEMP/journal/runs ]]
cmp logo.png "$RUNNER_TEMP/journal/art/day-002.png"
grep -Fx day-002.png "$RUNNER_TEMP/journal/art.txt"
[[ -s $RUNNER_TEMP/journal/index.html && ! -e $RUNNER_TEMP/journal/state ]]
change_receipt 3
fresh
if bash cloud/live.sh; then exit 1; fi
echo 'Private storage, checkpoint, review, publication and circuit breaker OK'
