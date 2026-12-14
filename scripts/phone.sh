#!/usr/bin/env bash
# Use the app on a USB-connected Android phone against the local dev server.
#   bash scripts/phone.sh [open] [mode]   forward the mode's web port and open it in Chrome (default: main)
#   bash scripts/phone.sh shot <file.png> save a screenshot of the phone
# Needs USB debugging allowed on the phone. Inspect the page from desktop Chrome
# at chrome://inspect. Sign in with the dev-only PIN in dev.vars.example.
set -euo pipefail
declare -A PORTS=([main]=8887 [zhuyin]=8901 [radicals]=8902 [build]=8903 [origins]=8904 [blitz]=8905 [grammar]=8906 [lessons]=8907)
case "${1:-open}" in
  shot)
    adb exec-out screencap -p > "${2:?usage: phone.sh shot <file.png>}"
    echo "saved $2"
    ;;
  open)
    PORT=${PORTS[${2:-main}]:?unknown mode}
    adb reverse "tcp:$PORT" "tcp:$PORT" >/dev/null
    adb shell am start -a android.intent.action.VIEW -d "http://localhost:$PORT/" com.android.chrome >/dev/null
    echo "phone → http://localhost:$PORT/"
    ;;
  *) echo "usage: phone.sh [open [mode] | shot <file.png>]" >&2; exit 1 ;;
esac
