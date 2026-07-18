#!/bin/bash

set -euo pipefail

START="$HOME/.codex/codex-dream-skin-studio/scripts/start-dream-skin-macos.sh"
PORT="${CHILICHILL_CDP_PORT:-9341}"
[ -x "$START" ] || { printf 'ChiliChill Codex Skin is not installed. Run "Install ChiliChill Codex Skin.command" first.\n' >&2; exit 1; }
exec "$START" --port "$PORT" --prompt-restart
