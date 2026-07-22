#!/bin/bash

set -euo pipefail
. "$(cd "$(dirname "$0")" && pwd -P)/common-macos.sh"

PORT=9341
LOAD_AGENT="true"
SUPPRESS_CURRENT_PID="false"
while [ "$#" -gt 0 ]; do
  case "$1" in
    --port) PORT="${2:-}"; shift 2 ;;
    --load) LOAD_AGENT="true"; shift ;;
    --no-load) LOAD_AGENT="false"; shift ;;
    --suppress-current-pid) SUPPRESS_CURRENT_PID="true"; shift ;;
    *) fail "Unknown startup recovery installer argument: $1" ;;
  esac
done
case "$PORT" in ''|*[!0-9]*) fail "Invalid port: $PORT" ;; esac
[ "$PORT" -ge 1024 ] && [ "$PORT" -le 65535 ] || fail "Port must be between 1024 and 65535."

LABEL="com.openai.codex-dream-skin-studio.startup-recovery"
LAUNCH_AGENTS="$HOME/Library/LaunchAgents"
PLIST="$LAUNCH_AGENTS/$LABEL.plist"
RECOVERY_SCRIPT="$SCRIPT_DIR/startup-recovery-macos.sh"
[ -x "$RECOVERY_SCRIPT" ] || fail "Startup recovery script is missing or not executable: $RECOVERY_SCRIPT"

ensure_state_root
/bin/mkdir -p "$LAUNCH_AGENTS"
TEMP_PLIST="$PLIST.$$.tmp"
trap '/bin/rm -f "$TEMP_PLIST"' EXIT
/usr/bin/plutil -create xml1 "$TEMP_PLIST"
/usr/bin/plutil -insert Label -string "$LABEL" "$TEMP_PLIST"
/usr/bin/plutil -insert ProgramArguments -json "[\"$RECOVERY_SCRIPT\",\"--port\",\"$PORT\"]" "$TEMP_PLIST"
/usr/bin/plutil -insert RunAtLoad -bool true "$TEMP_PLIST"
/usr/bin/plutil -insert StartInterval -integer 10 "$TEMP_PLIST"
/usr/bin/plutil -insert ProcessType -string Interactive "$TEMP_PLIST"
/usr/bin/plutil -insert LimitLoadToSessionType -string Aqua "$TEMP_PLIST"
/usr/bin/plutil -insert ThrottleInterval -integer 10 "$TEMP_PLIST"
/usr/bin/plutil -insert StandardOutPath -string "$STATE_ROOT/startup-recovery.log" "$TEMP_PLIST"
/usr/bin/plutil -insert StandardErrorPath -string "$STATE_ROOT/startup-recovery-error.log" "$TEMP_PLIST"
/bin/chmod 600 "$TEMP_PLIST"
/bin/mv -f "$TEMP_PLIST" "$PLIST"
trap - EXIT

if [ "$SUPPRESS_CURRENT_PID" = "true" ]; then
  discover_codex_app
  CURRENT_PID="$(codex_main_pids 2>/dev/null | /usr/bin/head -n 1 || true)"
  if [ -n "$CURRENT_PID" ]; then
    /usr/bin/printf '%s\n' "$CURRENT_PID" > "$STATE_ROOT/startup-recovery-prompt.pid"
    /bin/chmod 600 "$STATE_ROOT/startup-recovery-prompt.pid"
  fi
fi

if [ "$LOAD_AGENT" = "true" ]; then
  DOMAIN="gui/$(/usr/bin/id -u)"
  /bin/launchctl bootout "$DOMAIN/$LABEL" >/dev/null 2>&1 || true
  /bin/launchctl bootstrap "$DOMAIN" "$PLIST"
  /bin/launchctl enable "$DOMAIN/$LABEL" >/dev/null 2>&1 || true
fi

printf 'Startup recovery agent installed: %s\n' "$PLIST"
