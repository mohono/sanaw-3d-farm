#!/bin/sh
# Run scripts/deploy.sh --setup once to add the Caddy route, then scripts/deploy.sh.
set -eu
cd "$(dirname "$0")/.."
server=root@91.107.173.6
base=/sanaw-virtual-farm/
url=https://91-107-173-6.sslip.io$base
transport='ssh -o BatchMode=yes -o ConnectTimeout=20 -o ServerAliveInterval=20'

case "$*" in
  ""|--setup) ;;
  *) echo "Usage: scripts/deploy.sh [--setup]" >&2; exit 2 ;;
esac

if [ -n "$(git status --porcelain)" ]; then
  echo "Commit changes before deploying." >&2
  exit 1
fi

revision=$(git rev-parse HEAD)
$transport "$server" 'systemctl is-active --quiet caddy'
npm run build -- --base="$base"
git push -q
printf '%s\n' "$revision" > dist/revision.txt
rsync -rtc --timeout=90 --chmod=D755,F644 --delay-updates --delete-delay \
  -e "$transport" dist/ "$server:/srv$base"

if [ "${1:-}" = --setup ]; then
  $transport "$server" 'python3 -' < scripts/setup-caddy.py
fi

curl -fsS --max-time 30 "$url" | cmp - dist/index.html
curl -fsS --max-time 30 "${url}revision.txt" | cmp - dist/revision.txt
echo "Deployed $revision to $url"
