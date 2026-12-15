#!/usr/bin/env bash
set -euo pipefail
journal=$1
site=$2
cp logo.png "$journal/town.json" "$site/"
mkdir -p "$site"/{reports,portraits}
shopt -s nullglob
for file in "$journal"/reports/day-*.md "$journal"/portraits/*.png; do
  [[ -f $file && ! -L $file ]]
  cp "$file" "$site/${file#"$journal/"}"
done
# Load the originals only when viewed, without including the gallery in every Pages deployment.
for file in "$journal"/art/day-*.png; do
  if [[ $file =~ /day-[0-9]+\.png$ ]]; then basename "$file"; fi
done > "$site/art.txt"
