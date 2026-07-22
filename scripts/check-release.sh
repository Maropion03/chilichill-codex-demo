#!/bin/bash

set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd -P)"
RUNTIME="$ROOT/runtime/codex-dream-skin-studio"
THEME="$RUNTIME/presets/preset-chilichill-square-street"

for file in \
  "$ROOT/Install ChiliChill Codex Skin.command" \
  "$ROOT/Start ChiliChill Codex Skin.command" \
  "$ROOT/Verify ChiliChill Codex Skin.command" \
  "$ROOT/Restore Official Codex.command" \
  "$RUNTIME/assets/chilichill-overrides.css" \
  "$RUNTIME/scripts/startup-recovery-macos.sh" \
  "$RUNTIME/scripts/install-startup-recovery-macos.sh" \
  "$RUNTIME/scripts/uninstall-startup-recovery-macos.sh" \
  "$THEME/theme.json" \
  "$THEME/background.jpg" \
  "$RUNTIME/LICENSE" \
  "$RUNTIME/UPSTREAM_COMMIT"; do
  [ -f "$file" ] || { printf 'Missing release file: %s\n' "$file" >&2; exit 1; }
done

/bin/bash -n "$ROOT/Install ChiliChill Codex Skin.command"
/bin/bash -n "$ROOT/Start ChiliChill Codex Skin.command"
/bin/bash -n "$ROOT/Verify ChiliChill Codex Skin.command"
/bin/bash -n "$ROOT/Restore Official Codex.command"
/usr/bin/grep -q 'chilichill-overrides.css' "$RUNTIME/scripts/injector.mjs"
/usr/bin/grep -q 'preset-chilichill-square-street' "$THEME/theme.json"
/usr/bin/grep -q 'install-startup-recovery-macos.sh' "$ROOT/Install ChiliChill Codex Skin.command"

node "$RUNTIME/scripts/injector.mjs" --check-payload --theme-dir "$THEME" >/dev/null
(cd "$RUNTIME" && npm test)

printf 'ChiliChill reproducible release checks passed.\n'
