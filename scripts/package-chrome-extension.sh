#!/bin/sh
set -eu

script_dir=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
project_dir=$(dirname "$script_dir")
archive="$project_dir/dist/one-tree-tomato-chrome-v1.0.0.zip"

mkdir -p "$project_dir/dist"
rm -f "$archive"
cd "$project_dir"
zip -qr "$archive" \
  manifest.json background.js index.html style.css app.js privacy.html assets \
  -x "*/.DS_Store"

printf '%s\n' "$archive"
