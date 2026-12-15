#!/usr/bin/env bash
set -euo pipefail
: "${WORLD_ID:?}" "${R2_BUCKET:?}" "${R2_ACCOUNT_ID:?}" "${ACTION:?}"
[[ $WORLD_ID =~ ^[a-z0-9]+(-[a-z0-9]+)*$ ]] || exit 2
[[ $R2_ACCOUNT_ID =~ ^[a-f0-9]{32}$ ]] || exit 2
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
mkdir "$work/worlds"
storage() {
  aws --region auto --endpoint-url "https://$R2_ACCOUNT_ID.r2.cloudflarestorage.com" s3api "$@"
}
object=(--bucket "$R2_BUCKET" --key "worlds/$WORLD_ID.tar.gz")
args=(--world "$WORLD_ID" --data-root "$work" --action "$ACTION")
if [[ $ACTION == init ]]; then
  args+=(--seed "${SEED_ID:?}")
  condition=(--if-none-match '*')
else
  etag=$(storage get-object "${object[@]}" --query ETag --output text "$work/current.tar.gz")
  tar -xzf "$work/current.tar.gz" -C "$work/worlds"
  condition=(--if-match "$etag")
fi
if [[ $ACTION =~ ^[123]$ && ${WITH_IMAGE:-} == true ]]; then
  [[ ${REVIEW_TICKET:-} =~ ^[a-f0-9]{16}$ ]] || exit 2
  export REF_IMAGE="$work/ref.png"
  storage get-object --bucket "$R2_BUCKET" --key "refs/$WORLD_ID/$REVIEW_TICKET-$ACTION.png" "$REF_IMAGE"
fi
node --experimental-strip-types scripts/cloud.ts "${args[@]}"
if [[ $ACTION != status ]]; then
  tar --sort=name -czf "$work/new.tar.gz" -C "$work/worlds" "$WORLD_ID"
  if ! cmp -s "$work/current.tar.gz" "$work/new.tar.gz"; then
    storage put-object "${object[@]}" "${condition[@]}" --body "$work/new.tar.gz"
  fi
fi
