#!/usr/bin/env bash
# SOPS + age secrets store, same pattern as 4oR.
#   pull: secrets/dev.vars.env (encrypted, committed) -> .dev.vars (plaintext, gitignored)
#   push: .dev.vars -> secrets/dev.vars.env (then commit the encrypted file)
set -euo pipefail
cd "$(dirname "$0")/.."

case "${1:-}" in
  pull)
    sops --input-type dotenv --output-type dotenv -d secrets/dev.vars.env > .dev.vars
    echo "materialized .dev.vars"
    ;;
  push)
    # Creation rules match the *input* path, and .dev.vars isn't under secrets/ —
    # so pass the recipient from .sops.yaml explicitly.
    recipient=$(grep -oE 'age1[0-9a-z]+' .sops.yaml | head -1)
    sops --config /dev/null --input-type dotenv --output-type dotenv --age "$recipient" -e .dev.vars > secrets/dev.vars.env
    echo "encrypted -> secrets/dev.vars.env (commit it)"
    ;;
  *)
    echo "usage: scripts/secrets.sh pull|push" >&2
    exit 1
    ;;
esac
