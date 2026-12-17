#!/usr/bin/env bash
# Run the app for one mode on its own ports with its own copy of the local
# database, so several sessions can work in this checkout at the same time.
#   bash scripts/dev-mode.sh <mode> [--fresh]
# API (wrangler) on PORT, web with hot reload (vite) on PORT+100 — open that one.
# --fresh re-copies the database from the shared local state ("main" uses that state itself).
# Login is the dev-only token / PIN in dev.vars.example.
set -euo pipefail
cd "$(dirname "$0")/.."

declare -A PORTS=([main]=8787 [zhuyin]=8801 [radicals]=8802 [build]=8803 [origins]=8804 [blitz]=8805 [grammar]=8806 [lessons]=8807 [fx]=8808)
MODE=${1:-}
PORT=${PORTS[$MODE]:-}
if [[ -z "$PORT" ]]; then echo "usage: scripts/dev-mode.sh <${!PORTS[*]}> [--fresh]" >&2; exit 1; fi

if [[ "$MODE" == "main" ]]; then
  STATE=.wrangler/state # the shared local database itself
else
  STATE=.wrangler/modes/$MODE
  if [[ "${2:-}" == "--fresh" ]]; then rm -rf "$STATE"; fi
  if [[ ! -d "$STATE" ]]; then
    if [[ ! -d .wrangler/state ]]; then echo "no local database yet — run: npm run db:reset:local" >&2; exit 1; fi
    mkdir -p "$STATE"
    cp -r .wrangler/state/. "$STATE/"
    echo "copied the local database to $STATE"
  fi
fi

npx wrangler dev --port "$PORT" --inspector-port $((PORT + 1000)) --persist-to "$STATE" \
  --env-file dev.vars.example --show-interactive-dev-session=false &
API=$!
trap 'kill $API 2>/dev/null || true' EXIT
echo "web: http://localhost:$((PORT + 100))  (api: $PORT)"
API_PORT=$PORT npx vite --port $((PORT + 100)) --strictPort
