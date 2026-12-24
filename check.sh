#!/bin/sh
set -eu
profile=$(mktemp -d)
trap 'rm -rf "$profile"' EXIT
"${FIREFOX:-firefox}" -no-remote -profile "$profile" --headless --window-size 1280,850 --screenshot "$PWD/view.png" "file://$PWD/index.html"
