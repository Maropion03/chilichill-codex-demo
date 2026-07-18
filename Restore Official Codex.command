#!/bin/bash

set -euo pipefail

RESTORE="$HOME/.codex/codex-dream-skin-studio/scripts/restore-dream-skin-macos.sh"
[ -x "$RESTORE" ] || { printf 'ChiliChill Codex Skin is not installed.\n' >&2; exit 1; }
"$RESTORE" --restore-base-theme --restart-codex --uninstall

desktop_launcher="$HOME/Desktop/ChiliChill Codex Skin.command"
if [ -f "$desktop_launcher" ] && /usr/bin/grep -q '^# ChiliChill Codex Skin launcher$' "$desktop_launcher" 2>/dev/null; then
  /bin/rm -f "$desktop_launcher"
fi
