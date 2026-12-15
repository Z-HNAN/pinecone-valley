#!/usr/bin/env bash
# Run only on disposable private repository checkouts, next to the code checkout.
set -euo pipefail
: "${DATA_ROOT:?}" "${WORLD_ID:?}" "${ACTION:?}"
[[ $WORLD_ID =~ ^[a-z0-9]+(-[a-z0-9]+)*$ ]] || exit 2
world="$DATA_ROOT/worlds/$WORLD_ID"
vault() { git -C "$world" "$@"; }
[[ -z $(vault status --porcelain) && $(vault rev-parse HEAD) == $(vault rev-parse origin/main) ]]
vault config user.name 'Pinecone Valley'
vault config user.email 'workflow@pinecone.local'
vault switch -q --detach
if [[ $ACTION == tick ]]; then
  [[ ${GITHUB_EVENT_NAME:-} == schedule && ${GITHUB_RUN_ATTEMPT:-} == 1 ]]
  # Claim one six-hour slot before any billable operation. A failed run retains its claim.
  slot=$(( ($(date +%s) + 28800) / 21600 ))
  receipt="$world/runs/heartbeat"
  previous=0 failures=0
  if [[ -f $receipt ]]; then read -r previous failures < "$receipt"; fi
  if (( previous >= slot )); then exit 0; fi
  if (( failures >= 3 )); then echo 'Paused after three failed runs. Check private heartbeat.' >&2; exit 1; fi
  echo "$slot $((failures+1))" > "$receipt"
  vault add runs/heartbeat
  vault commit -qm "Reserve generation slot $slot"
  vault push -q origin HEAD:main
else
  [[ $ACTION =~ ^(1|2|3|skip)$ && ${REVIEW_TICKET:-} =~ ^[a-f0-9]{16}$ ]]
  image="$world/reviews/$REVIEW_TICKET-$ACTION.png"
  if [[ -f $image ]]; then export REF_IMAGE="$image"; fi
fi
backup=$(vault rev-parse HEAD)
# Keep the current files, but give runDay the last pre-generation Git checkpoint.
vault reset -q --mixed origin/checkpoints
mkdir -p "$world"/{reports,snapshots,proposals,daily-illustrations,reviews}
export LOG_LEVEL=error RUN_EVERY_HOURS=6 REVIEW_POLICY=interest REVIEW_HOURS=48
export PINECONE_SCHEDULED=true
unset GITHUB_STEP_SUMMARY
node scripts/cloud.ts --world "$WORLD_ID" --data-root "$DATA_ROOT" --action "$ACTION" > "$world/runs/inbox.json" 2>"$RUNNER_TEMP/valley.log" || {
  echo "World operation failed. Inspect the private checkpoint, ticket and model configuration." >&2
  exit 1
}
if [[ $ACTION == tick ]]; then echo "$slot 0" > "$receipt"; fi
vault add -A
tree=$(vault write-tree)
snapshot=$(vault commit-tree "$tree" -p "$backup" -m "Save $ACTION to private storage")
vault push -q --atomic origin HEAD:refs/heads/checkpoints "$snapshot:refs/heads/main"
