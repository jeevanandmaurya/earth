#!/bin/sh
# The whole extra "Real streets" from the branch data/real-streets:   sh tools/pack-streets.sh [WORK] [OUT]
# WORK: an empty folder outside the repository for about 1.3 GB (a temporary one that is removed again); OUT: extras/ beside web/. The data itself (420 MB) is never committed here.
set -e; cd "$(dirname "$0")/.."; W=${1:-$(mktemp -d)}; O=${2:-extras}; [ -n "$1" ] || trap 'rm -rf "$W"' EXIT; mkdir -p "$W"
git fetch origin data/real-streets; git archive FETCH_HEAD | tar x -C "$W"; mkdir -p "$W/un/streets"; for t in "$W"/streets/*.tar; do tar xf "$t" -C "$W/un"; rm "$t"; done; mv "$W/streets/index.bin" "$W/un/streets/"
node tools/pack-extras.mjs "$W/un" docs/extras/streets.json "$O"
