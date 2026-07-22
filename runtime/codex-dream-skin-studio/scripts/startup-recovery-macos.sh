#!/bin/bash

set -euo pipefail
. "$(cd "$(dirname "$0")" && pwd -P)/common-macos.sh"

PORT=9341
DRY_RUN="false"
while [ "$#" -gt 0 ]; do
  case "$1" in
    --port) PORT="${2:-}"; shift 2 ;;
    --dry-run) DRY_RUN="true"; shift ;;
    *) fail "Unknown startup recovery argument: $1" ;;
  esac
done
case "$PORT" in ''|*[!0-9]*) fail "Invalid port: $PORT" ;; esac
[ "$PORT" -ge 1024 ] && [ "$PORT" -le 65535 ] || fail "Port must be between 1024 and 65535."

discover_codex_app
codex_is_running || exit 0
verified_cdp_endpoint "$PORT" && exit 0

CODEX_PID="$(codex_main_pids | /usr/bin/head -n 1)"
[ -n "$CODEX_PID" ] || exit 0
ensure_state_root
PROMPT_PID_PATH="$STATE_ROOT/startup-recovery-prompt.pid"

if [ "$DRY_RUN" = "true" ]; then
  printf 'would-prompt-restart pid=%s port=%s\n' "$CODEX_PID" "$PORT"
  exit 0
fi

PROMPTED_PID="$(/bin/cat "$PROMPT_PID_PATH" 2>/dev/null || true)"
[ "$PROMPTED_PID" != "$CODEX_PID" ] || exit 0

require_signed_node_runtime
if [ -f "$STATE_PATH" ]; then
  stop_recorded_injector || fail "Could not stop the stale recorded injector; startup recovery stopped safely."
  mark_state_stale || true
fi

TEMP_PROMPT="$PROMPT_PID_PATH.$$.tmp"
/usr/bin/printf '%s\n' "$CODEX_PID" > "$TEMP_PROMPT"
/bin/chmod 600 "$TEMP_PROMPT"
/bin/mv -f "$TEMP_PROMPT" "$PROMPT_PID_PATH"

if ! /usr/bin/osascript -e 'display dialog "Codex 本次从官方入口启动，未携带皮肤调试端口。是否重启一次并恢复 ChiliChill 皮肤？" buttons {"本次保持原样", "重启并应用"} default button "重启并应用" with title "ChiliChill Codex Skin"' >/dev/null; then
  exit 0
fi

exec "$SCRIPT_DIR/start-dream-skin-macos.sh" --port "$PORT" --restart-existing
