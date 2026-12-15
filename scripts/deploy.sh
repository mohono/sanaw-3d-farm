#!/bin/sh
# Caddy serves the production build directly from /srv/sanaw-virtual-farm/.
set -eu
cd "$(dirname "$0")/.."
server=root@91.107.173.6
base=/sanaw-virtual-farm/
url=https://91-107-173-6.sslip.io$base

if [ -n "$(git status --porcelain)" ]; then
  echo "Commit changes before deploying." >&2
  exit 1
fi

revision=$(git rev-parse HEAD)
npm run build -- --base="$base"
git push -q
printf '%s\n' "$revision" > dist/revision.txt
rsync -rtc --chmod=D755,F644 --delay-updates --delete-delay \
  -e 'ssh -o BatchMode=yes' dist/ "$server:/srv$base"

curl -fsS --max-time 30 "$url" | cmp - dist/index.html
curl -fsS --max-time 30 "${url}revision.txt" | cmp - dist/revision.txt
echo "Deployed $revision to $url"
