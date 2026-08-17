#!/usr/bin/env bash
# Rotate the app ACCESS_TOKEN: new random value → .dev.vars → SOPS store →
# Cloudflare secret. Every logged-in device must paste the new token afterward.
# Run: npm run token:rotate   (needs CLOUDFLARE_API_TOKEN in the environment,
# e.g. exported from 4oR's CF_AGENT_TOKEN)
set -euo pipefail
cd "$(dirname "$0")/.."

NEW=$(openssl rand -hex 24)
sed -i "s/^ACCESS_TOKEN=.*/ACCESS_TOKEN=$NEW/" .dev.vars
bash scripts/secrets.sh push
printf '%s' "$NEW" | npx wrangler secret put ACCESS_TOKEN
echo "rotated. Copy it to your clipboard with:"
echo "  grep -m1 '^ACCESS_TOKEN=' .dev.vars | cut -d= -f2- | tr -d '\\n' | xclip -selection clipboard"
echo "then commit secrets/dev.vars.env"
