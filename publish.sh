#!/bin/sh
set -eu
cd "$(dirname "$0")"
repo=GaetanLDL/renote-tides
gh auth status --hostname github.com
if ! gh repo view "$repo" >/dev/null 2>&1; then
    gh repo create "$repo" --private --description "Carte interactive des marées de Trégastel et de l’île Renote"
fi
git remote get-url origin >/dev/null 2>&1 || git remote add origin "https://github.com/$repo.git"
[ "$(git remote get-url origin)" = "https://github.com/$repo.git" ] || exit 1
git -c credential.helper= -c 'credential.helper=!gh auth git-credential' push -u origin main
