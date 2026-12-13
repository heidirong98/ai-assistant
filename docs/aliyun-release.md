# 知行阿里云发布手册

用户确认某版可以上线后，由接手的 Agent 执行本手册，直到完成公网验收或说明阻塞。常规发布会短暂停机。首次安装、账号迁移和反向代理配置见 [单机部署](deploy.md)。

## 什么时候发布

| 用户意图 | Agent 的动作 |
| --- | --- |
| 修改功能、看本地效果、提交或推送 | 按 [开发约定](../AGENTS.md) 交付，报告候选提交和测试结果，生产保持不变 |
| 「这版确认上线」「把刚才验收的版本发到阿里云」或已明确授权本次验收后自动发布 | 将确认的版本绑定到完整 Git SHA，直接执行下方流程，无需逐步询问 |
| 只确认了设计方案，或多个版本无法区分 | 先定位用户验收的功能与提交，无法唯一确定时只澄清有歧义的部分 |

当前自动化由 Agent 在会话中执行。仓库尚未配置推送即上线的流水线。若以后接入 CI，沿用同一确认条件、固定 SHA、单实例发布锁和回退规则，先检查是否已有同一提交的发布任务，避免重复切换。

## 从历史记录接手

2026-12-12 的「规划个人学习与成长系统」会话记录了首次发布。阿里云中国香港（`cn-hongkong`）的知行专用 ECS 上，镜像 `zhixing:hk1` 另标为 `zhixing:5d6a6f3`。当时已迁移账号并验证登录页。后续 `386eeeb` 仅推送到 GitHub，当时未更新云端。**以本次检查的运行容器为准，不要把这些历史标签当成发布目标。**

- 首次部署使用 Ubuntu、Docker、宿主机 Nginx 和 Certbot。Nginx 代理到 `127.0.0.1:3210`，容器名为 `zhixing`。宿主机 `/opt/zhixing/data` 挂入容器 `/data`，生产数据库为 `/data/zhixing.db`。
- 首次上线使用公网 IP 的 HTTPS 证书，`minddeed.cn` 当时仍在等待实名。每次从阿里云控制台的知行实例、已核验的 SSH 配置、Nginx 站点和运行容器核对真实入口。日常发版不切换域名、不改安全组或证书。
- 当时使用的临时 SSH 公钥已移除。使用当前已授权的连接方式，校验主机指纹。没有访问权限时先完成本地准备，报告待发布 SHA 和缺少的权限。需要新授权时说明用途和时限，用后撤销并验证。不要复用旧会话凭据、上传本机模型密钥或把登录信息写进仓库。

## 1. 锁定已验证的版本

按 [开发约定](../AGENTS.md) 检查差异、测试、提交、推送并核对远端。应用版本依次通过 `pnpm check`、`pnpm test`、`pnpm build`、`pnpm smoke`。多人同时修改时，用确认提交的干净副本核验。测试失败不得发布。

以下示例使用 Bash。本机命令在同一会话中从仓库根目录执行。先设置 `APPROVED_SHA`（确认的完整提交号）。默认发布分支为 `main`，其他分支按用户明确确认的目标设置 `RELEASE_BRANCH`。

```bash
set -euo pipefail
: "${APPROVED_SHA:?}"
branch=${RELEASE_BRANCH:-main}
git fetch origin "refs/heads/$branch"
sha=$(git rev-parse --verify "$APPROVED_SHA^{commit}")
test "$sha" = "$APPROVED_SHA"
git merge-base --is-ancestor "$sha" FETCH_HEAD
git show --stat --oneline "$sha"
```

检查从线上版本到该 SHA 的全部差异，尤其是 `lib/store.ts`、`lib/state.ts`、账号、数据迁移和环境变量。上线版本落后多次提交时，确认中间改动也在验收范围内。若当前线上已经运行该 SHA，直接复验。线上已有更新或分叉时停止，避免意外降级。

## 2. 检查生产并传输源码

设置 `ECS`（已核验的 SSH 目标）和 `ORIGIN`（实际 HTTPS 来源，无尾斜杠）。先只读核对容器运行状态、数据目录、磁盘空间和 Nginx 配置。只读取需要的配置项，不输出完整环境变量。记录当前容器 ID、镜像 ID、版本标签和启动参数来源。

```bash
: "${ECS:?}" "${ORIGIN:?}"
ssh -o StrictHostKeyChecking=yes "$ECS" 'set -eu
  cd /opt/zhixing
  docker inspect -f "{{.Id}} {{.Image}} {{.Config.Image}} {{.State.Status}} {{json .Mounts}}" zhixing
  docker inspect -f "{{index .Config.Labels \"org.opencontainers.image.revision\"}}" zhixing
  docker inspect -f "{{range .Config.Env}}{{println .}}{{end}}" zhixing | grep "^ZHIXING_ORIGIN="
  docker port zhixing
  test -s data/zhixing.db
  df -h .
  nginx -t'
```

确认来源与 `ORIGIN` 一致，并先执行第 5 节公网检查作为基线。老镜像若没有版本标签，可用 `docker image inspect` 对照镜像 ID 和已有标签。无法确认线上基线时先查清差异。日常发布不运行首次迁移脚本，也不从本地同步账号或清空会话。

从确认的提交生成源码包。检查清单仅含构建输入，若 [Dockerfile](../Dockerfile) 或 [.dockerignore](../.dockerignore) 有变化，同步核对清单。不要上传整个工作目录、数据库、会话、`.env*`、`.zhixing` 或本地构建产物。

```bash
umask 077
pkg=$(mktemp -d)/source.tar.gz
git archive --format=tar.gz -o "$pkg" "$sha" -- \
  Dockerfile .dockerignore app lib public tests package.json pnpm-lock.yaml next.config.mjs tsconfig.json instrumentation.ts
tar -tzf "$pkg"
digest=$(shasum -a 256 "$pkg" | awk '{print $1}')
```

本版用根目录 `instrumentation.ts` 启动已订阅设备的提醒和已获授权的成长检查。发布更早的提交时按目标版本核对文件清单。检查通过后上传到全新目录，记录输出供下一步使用。

```bash
stage=$(ssh -o StrictHostKeyChecking=yes "$ECS" "mktemp -d /opt/zhixing/release.$sha.XXXXXXXX")
scp -o StrictHostKeyChecking=yes "$pkg" "$ECS:$stage/source.tar.gz"
printf 'stage=%s\nsha=%s\ndigest=%s\n' "$stage" "$sha" "$digest"
```

## 3. 在 ECS 构建并备份

在 ECS 同一 Bash 会话中设置上一步的 `stage`、`sha`、`digest`，以及已核对的 `ORIGIN` 和旧容器完整 ID `OLD_ID`。下方锁保持到验收或回退完成。锁被占用时不要抢占。每次切换前重新检查容器身份。

```bash
set -euo pipefail
umask 077
: "${stage:?}" "${sha:?}" "${digest:?}" "${ORIGIN:?}" "${OLD_ID:?}"
exec 9>/opt/zhixing/release.lock
flock -n 9
test "$(docker inspect -f '{{.Id}}' zhixing)" = "$OLD_ID"
test "$(docker inspect -f '{{range .Config.Env}}{{println .}}{{end}}' zhixing | grep '^ZHIXING_ORIGIN=')" = "ZHIXING_ORIGIN=$ORIGIN"
cd "$stage"
printf '%s  source.tar.gz\n' "$digest" | sha256sum -c -
mkdir src
tar -xzf source.tar.gz -C src
image="zhixing:$sha"
docker build --label "org.opencontainers.image.revision=$sha" -t "$image" src
candidate=$(docker image inspect -f '{{.Id}}' "$image")
db=/opt/zhixing/data/zhixing.db
test -s "$db"
sqlite3 -readonly "$db" ".backup '$stage/before.db'"
test "$(sqlite3 -readonly before.db 'PRAGMA integrity_check;')" = ok
test "$(sqlite3 -readonly before.db 'SELECT count(*) FROM owner;')" = 1
sha256sum before.db
```

镜像构建包含类型检查、单测、构建和隔离接口测试。构建或备份失败时保留旧容器运行。将快照按现有备份安排保存到服务器外的受控位置，核对摘要，记录恢复位置。快照含私人数据，不能进入源码包或公开日志。切换前在安全的发布记录中保存 `OLD_ID`、旧镜像 ID、`candidate`、`sha` 和恢复位置，以便连接中断后接手。

## 4. 切换单实例

先确认旧代码能读取新版本写入的数据。存在不兼容迁移时需先确定停写、迁移、验证和恢复方案，不执行下方常规切换。确认访问授权有效期足够完成回退。

下例对应首版启动配置。若线上已有模型环境文件、新挂载或资源参数，沿用已核验的服务端配置并调整命令，禁止丢弃现有配置。保留旧容器用于快速回退，同一时间只运行一个写入生产库的实例。

旧镜像自带的 `ZHIXING_MODEL_MODE=env` 默认值已移除，部署时保留管理员显式指定的模式。新版默认使用挂载目录下的 `/data/.zhixing/model.json`，不打印文件内容。备份和回退要保留此目录，SQLite 快照不含模型密钥。首次接入和授权由主人在网页操作，验收时不使用真实书房测试生成。

```bash
test "$(docker inspect -f '{{.Id}}' zhixing)" = "$OLD_ID"
previous="zhixing-prev-${OLD_ID:0:12}"
printf 'previous=%s candidate=%s\n' "$previous" "$candidate"
docker stop zhixing
docker rename zhixing "$previous"
docker run -d --name zhixing --restart unless-stopped \
  --cap-drop ALL --security-opt no-new-privileges --read-only \
  --tmpfs /tmp:rw,noexec,nosuid,size=64m \
  --tmpfs /app/.next/cache:rw,noexec,nosuid,size=128m,uid=1000,gid=1000 \
  --memory=1500m --pids-limit=256 --log-opt max-size=10m --log-opt max-file=3 \
  --mount type=bind,src=/opt/zhixing/data,dst=/data \
  -e ZHIXING_ORIGIN="$ORIGIN" -e TZ=Asia/Shanghai \
  -p 127.0.0.1:3210:3210 "$candidate"
test "$(docker inspect -f '{{.Image}}' zhixing)" = "$candidate"
curl -fsS --retry 8 --retry-delay 2 --retry-connrefused --max-time 5 \
  -H "Host: ${ORIGIN#https://}" http://127.0.0.1:3210/api/auth
```

期望返回 `mode=login`。切换后任何命令失败立即进入第 6 节。脚本的 `set -e` 只会停止执行，Agent 仍须检查实际状态并恢复服务。

## 5. 从公网验收

在 ECS 之外使用无登录态的客户端验证，保留证书校验。以下命令在本机执行。

```bash
set -euo pipefail
: "${ORIGIN:?}"
test "$(curl -sS --max-time 15 -o /dev/null -w '%{http_code}' "$ORIGIN/")" = 200
curl -fsS --max-time 15 "$ORIGIN/api/auth" | \
  node -e 'if(JSON.parse(require("fs").readFileSync(0,"utf8")).mode !== "login") process.exit(1)'
for path in state model; do
  test "$(curl -sS --max-time 15 -o /dev/null -w '%{http_code}' "$ORIGIN/api/$path")" = 401
done
```

验收含自动成长的版本时，额外检查未登录访问 `/api/growth` 返回 401。基线和回退版本若尚无此接口，应返回 404。

```bash
curl -sS --max-time 15 -o /dev/null -w '%{http_code}\n' "$ORIGIN/api/growth"
```

再用浏览器确认页面和静态资源正常，核验本次改动的一条关键路径。若有已授权登录会话，检查原有书房可读，避免写入测试数据。没有登录态时如实标记未验收项。出现 `locked`、`setup`、异常公开私有接口、证书错误、持续 5xx 或新功能异常时不得报成功。

移动端发布还需按 [iPhone 验收清单](mobile/README.md) 检查 `/app`、清单、图标、`/sw.js` 和私有接口，确认桌面端没有注册移动端 Service Worker。

## 6. 回退与交接

1. **切换前失败**。保留原服务，记录失败环节。网络中断或命令超时时先确认锁、容器和镜像 ID，不能盲目重跑。
2. **切换后失败**。在发布锁内核对 `docker ps -a`。若旧容器只停未改名，核实 ID 后直接启动。若已改名，先停下并改名保留本次失败的新容器，释放 `zhixing` 名称。确认旧容器 ID 和数据兼容后执行 `docker rename "$previous" zhixing`、`docker start zhixing`，复验旧镜像 ID 和第 5 节。会话中断时先重新获取锁并从记录恢复变量。
3. **数据不兼容或疑似丢失**。停写并备份最新状态，评估快照之后的新增数据。未经明确确认不得用旧快照覆盖生产库，不得重新初始化账号。
4. **收尾**。保存回退所需的镜像、旧容器和受控备份，按保留策略清理临时包和中转副本，退出持锁会话，撤销本次临时访问并核验。不要批量清理 Docker 资源。

向用户分别报告 GitHub 分支与 SHA、测试结果、云端原版本与实际运行版本、备份及验收结果、未验证项、回退或阻塞原因、临时授权清理情况。只推送未部署时明确写「已推送，未上线」。
