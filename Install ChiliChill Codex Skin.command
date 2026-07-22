#!/bin/bash

set -euo pipefail

ROOT="$(cd "$(dirname "$0")" && pwd -P)"
RUNTIME="$ROOT/runtime/codex-dream-skin-studio"
INSTALL_ROOT="$HOME/.codex/codex-dream-skin-studio"
THEME_ID="preset-chilichill-square-street"
PORT="${CHILICHILL_CDP_PORT:-9341}"

[ "$(uname -s)" = "Darwin" ] || { printf 'ChiliChill Codex Skin currently supports macOS only.\n' >&2; exit 1; }
[ -x "$RUNTIME/scripts/install-dream-skin-macos.sh" ] || { printf 'Bundled Dream Skin runtime is incomplete. Re-clone the repository.\n' >&2; exit 1; }

"$RUNTIME/scripts/install-dream-skin-macos.sh" --port "$PORT" --no-launch
"$INSTALL_ROOT/scripts/switch-theme-macos.sh" --id "$THEME_ID" --no-apply
"$INSTALL_ROOT/scripts/install-startup-recovery-macos.sh" --port "$PORT" --load

desktop_launcher="$HOME/Desktop/ChiliChill Codex Skin.command"
if [ ! -e "$desktop_launcher" ] || /usr/bin/grep -q '^# ChiliChill Codex Skin launcher$' "$desktop_launcher" 2>/dev/null; then
  /usr/bin/printf '%s\n' \
    '#!/bin/bash' \
    '# ChiliChill Codex Skin launcher' \
    'exec "$HOME/.codex/codex-dream-skin-studio/scripts/start-dream-skin-macos.sh" --port '"$PORT"' --prompt-restart' \
    > "$desktop_launcher"
  /bin/chmod 700 "$desktop_launcher"
else
  printf 'Existing unrelated Desktop launcher was preserved: %s\n' "$desktop_launcher" >&2
fi

"$INSTALL_ROOT/scripts/start-dream-skin-macos.sh" --port "$PORT"
printf '\nChiliChill Codex Skin is installed. Use "%s" for future launches.\n' "$desktop_launcher"
printf 'Official-icon launches are monitored; recovery always asks before restarting Codex.\n'
