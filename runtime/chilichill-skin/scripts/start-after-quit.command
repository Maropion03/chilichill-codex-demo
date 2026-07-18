#!/bin/zsh

set -euo pipefail
SCRIPT_DIR="${0:A:h}"
source "$SCRIPT_DIR/lib/dream-skin-macos.sh"

PORT="${DREAM_SKIN_PORT:-9335}"
"$SCRIPT_DIR/check-dream-skin.command"
APP_PATH="$(dream_skin_find_app)"
NODE_PATH="$(dream_skin_require_node)"

if dream_skin_port_is_used "$PORT" && ! dream_skin_wait_for_codex_port "$PORT" 4; then
  print -u2 -- "端口 $PORT 已被其他程序占用。"
  exit 1
fi

/bin/mkdir -p "$DREAM_SKIN_STATE_ROOT"
/bin/mkdir -p "${DREAM_SKIN_LAUNCH_AGENT_PATH:h}"
dream_skin_stop_launch_agent

DEPLOY_ROOT="$DREAM_SKIN_STATE_ROOT/runtime"
if [[ "$DREAM_SKIN_ROOT" != "$DEPLOY_ROOT" ]]; then
  DEPLOY_TMP="$DREAM_SKIN_STATE_ROOT/.runtime.$$.tmp"
  /bin/rm -rf "$DEPLOY_TMP"
  /usr/bin/ditto "$DREAM_SKIN_ROOT" "$DEPLOY_TMP"
  if [[ -L "$DEPLOY_ROOT" ]]; then
    /bin/rm -f "$DEPLOY_ROOT"
  elif [[ -e "$DEPLOY_ROOT" ]]; then
    /bin/rm -rf "$DEPLOY_ROOT"
  fi
  /bin/mv "$DEPLOY_TMP" "$DEPLOY_ROOT"
fi
WAIT_SCRIPT="$DEPLOY_ROOT/scripts/wait-and-start-macos.sh"

PLIST_TMP="$DREAM_SKIN_LAUNCH_AGENT_PATH.$$.tmp"
/usr/bin/plutil -create xml1 "$PLIST_TMP"
/usr/bin/plutil -insert Label -string "$DREAM_SKIN_LAUNCH_AGENT_LABEL" "$PLIST_TMP"
/usr/bin/plutil -insert ProgramArguments -array "$PLIST_TMP"
/usr/bin/plutil -insert ProgramArguments.0 -string "/bin/zsh" "$PLIST_TMP"
/usr/bin/plutil -insert ProgramArguments.1 -string "$WAIT_SCRIPT" "$PLIST_TMP"
/usr/bin/plutil -insert ProgramArguments.2 -string "$APP_PATH" "$PLIST_TMP"
/usr/bin/plutil -insert ProgramArguments.3 -string "$PORT" "$PLIST_TMP"
/usr/bin/plutil -insert EnvironmentVariables -dictionary "$PLIST_TMP"
/usr/bin/plutil -insert EnvironmentVariables.PATH -string "${NODE_PATH:h}:/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin" "$PLIST_TMP"
/usr/bin/plutil -insert EnvironmentVariables.LANG -string "C.UTF-8" "$PLIST_TMP"
/usr/bin/plutil -insert EnvironmentVariables.LC_ALL -string "C.UTF-8" "$PLIST_TMP"
/usr/bin/plutil -insert RunAtLoad -bool true "$PLIST_TMP"
/usr/bin/plutil -insert ProcessType -string Interactive "$PLIST_TMP"
/usr/bin/plutil -insert StandardOutPath -string "$DREAM_SKIN_STATE_ROOT/launcher.log" "$PLIST_TMP"
/usr/bin/plutil -insert StandardErrorPath -string "$DREAM_SKIN_STATE_ROOT/launcher-error.log" "$PLIST_TMP"
/bin/mv -f "$PLIST_TMP" "$DREAM_SKIN_LAUNCH_AGENT_PATH"
/bin/chmod 600 "$DREAM_SKIN_LAUNCH_AGENT_PATH"

DOMAIN="gui/$(/usr/bin/id -u)"
BOOTSTRAPPED=0
for delay in 0.15 0.35 0.7 1.2; do
  /bin/sleep "$delay"
  if /bin/launchctl bootstrap "$DOMAIN" "$DREAM_SKIN_LAUNCH_AGENT_PATH" 2>/dev/null; then
    BOOTSTRAPPED=1
    break
  fi
done
(( BOOTSTRAPPED )) || { print -u2 -- "无法注册 ChiliChill Skin 后台任务。"; exit 1; }
/bin/launchctl print "$DOMAIN/$DREAM_SKIN_LAUNCH_AGENT_LABEL" >/dev/null

if dream_skin_port_has_codex "$PORT"; then
  print -r -- "Codex 已开启调试端口，正在应用 ChiliChill Skin。"
elif dream_skin_app_is_running "$APP_PATH"; then
  print -r -- "启动已排队。现在按 Command + Q 完全退出 Codex；皮肤会自动应用并重新打开 Codex。"
else
  print -r -- "正在启动 Codex ChiliChill Skin。"
fi
