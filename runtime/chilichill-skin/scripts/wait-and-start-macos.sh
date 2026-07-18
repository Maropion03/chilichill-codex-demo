#!/bin/zsh

set -euo pipefail
SCRIPT_DIR="${0:A:h}"
source "$SCRIPT_DIR/lib/dream-skin-macos.sh"

APP_PATH="$1"
PORT="$2"
if dream_skin_wait_for_codex_port "$PORT" 3; then
  print -r -- "[chilichill-skin] 检测到 Codex 调试端口，开始注入。"
  exec "$SCRIPT_DIR/start-dream-skin.command" --port "$PORT" --foreground-injector
fi
print -r -- "[chilichill-skin] 等待 Codex 主进程正常退出。"
while dream_skin_app_is_running "$APP_PATH"; do
  /bin/sleep 1
done
print -r -- "[chilichill-skin] Codex 已退出，正在用 ChiliChill Skin 模式重启。"
exec "$SCRIPT_DIR/start-dream-skin.command" --port "$PORT" --foreground-injector
