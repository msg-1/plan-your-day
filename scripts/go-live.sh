#!/bin/sh
# Builds the app and copies it to the folder the always-on local server reads (http://localhost:4173).
# The copy lives outside Documents so a background server can read it without a macOS permission prompt.
set -e
cd "$(dirname "$0")/.."
LIVE="$HOME/.local/share/plan-your-day-live"
npm run build
mkdir -p "$LIVE"
rsync -a --delete dist/ "$LIVE/dist/"
echo "Live copy updated: http://localhost:4173"
