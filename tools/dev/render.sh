#!/bin/bash
# One render at a time on this machine: render.sh PORT jobs.json   (serves the checkout this script lives in)
R=$(cd "$(dirname "$0")/../.." && pwd); curl -s -o /dev/null localhost:$1/ || (cd $R && PORT=$1 nohup node tools/serve.mjs >/tmp/serve_$1.log 2>&1 &); sleep .7
PORT=$1 flock /tmp/render.lock timeout ${3:-280} python3 $R/tools/dev/shot.py $2 | cut -c1-500
