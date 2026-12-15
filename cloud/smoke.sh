#!/usr/bin/env bash
# Local transport double. Exercise archive round trips without cloud access.
set -euo pipefail
export STORE
STORE=$(mktemp -d)
trap 'rm -rf "$STORE"' EXIT
cat > "$STORE/aws" <<'STUB'
#!/usr/bin/env bash
set -euo pipefail
shift 5
case "$1" in
  get-object) cp "$STORE/current" "${!#}"; echo '"etag"' ;;
  put-object)
    if [[ -f $STORE/current ]]; then
      [[ $6 == --if-match && $7 == '"etag"' ]]
    else
      [[ $6 == --if-none-match && $7 == '*' ]]
    fi
    cp "${!#}" "$STORE/current" ;;
  *) exit 1 ;;
esac
STUB
chmod +x "$STORE/aws"
export PATH="$STORE:$PATH" R2_BUCKET=test R2_ACCOUNT_ID=00000000000000000000000000000000
export WORLD_ID=cloud-test SEED_ID=pinecone-starter-v2 LLM_MODE=mock NOTE_AFTER_WORLD_DAYS=1
export REVIEW_POLICY=skip REVIEW_HOURS=48 GITHUB_STEP_SUMMARY="$STORE/summary"
ACTION=init bash cloud/run.sh
if ACTION=init bash cloud/run.sh; then exit 1; fi
ACTION=tick bash cloud/run.sh
ACTION=status bash cloud/run.sh
grep -q waiting_note "$STORE/summary"
export REVIEW_TICKET
REVIEW_TICKET=$(sed -n 's/.*"ticket": "\([a-f0-9]*\)".*/\1/p' "$STORE/summary" | tail -1)
ACTION=skip bash cloud/run.sh
tar -xOf "$STORE/current" cloud-test/runs/automation.json | grep '"lastNoteResolvedDay": 1'
