#!/bin/bash

set -euo pipefail
. "$(cd "$(dirname "$0")" && pwd -P)/common-macos.sh"

UNLOAD_AGENT="true"
while [ "$#" -gt 0 ]; do
  case "$1" in
    --unload) UNLOAD_AGENT="true"; shift ;;
    --no-unload) UNLOAD_AGENT="false"; shift ;;
    *) fail "Unknown startup recovery uninstall argument: $1" ;;
  esac
done

LABEL="com.openai.codex-dream-skin-studio.startup-recovery"
PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"
if [ "$UNLOAD_AGENT" = "true" ]; then
  /bin/launchctl bootout "gui/$(/usr/bin/id -u)/$LABEL" >/dev/null 2>&1 || true
fi
/bin/rm -f "$PLIST"
/bin/rm -f "$STATE_ROOT/startup-recovery-prompt.pid"
printf 'Startup recovery agent removed.\n'
