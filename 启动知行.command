#!/bin/zsh
set -eu
unsetopt BG_NICE
cd "$(dirname "$0")"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
export NEXT_TELEMETRY_DISABLED=1
url=http://127.0.0.1:3210
ready(){
  curl -fsS --max-time 1 "$url/api/state" 2>/dev/null | grep -q '"state":{"rev":'
}
if ready; then
  open "$url"
  exit 0
fi
if [[ ! -x node_modules/.bin/next ]]; then
  pnpm install --frozen-lockfile --registry=https://registry.npmjs.org
fi
if [[ ! -f .next/BUILD_ID ]]; then
  pnpm build
fi
echo "知行正在启动，使用时请保留本窗口。按 Control + C 退出。"
(
 for i in {1..40}; do
   if ready; then open "$url"; exit 0; fi
   sleep 0.5
 done
) &
exec pnpm start
