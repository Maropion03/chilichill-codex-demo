#!/bin/bash

set -euo pipefail

VERIFY="$HOME/.codex/codex-dream-skin-studio/scripts/verify-dream-skin-macos.sh"
SCREENSHOT="$HOME/Desktop/ChiliChill Codex Skin Verification.png"
[ -x "$VERIFY" ] || { printf 'ChiliChill Codex Skin is not installed.\n' >&2; exit 1; }
"$VERIFY" --screenshot "$SCREENSHOT"
/usr/bin/open "$SCREENSHOT"
