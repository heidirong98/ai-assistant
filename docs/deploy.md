# 知行单机部署

已上线的阿里云香港站更新版本时，请按 [知行阿里云发布手册](aliyun-release.md) 操作，跳过首次迁移。

适用于 Linux 上的一台服务器、一个账号和一份 SQLite 数据库。项目使用 Docker 运行应用，由宿主机 Nginx 终止 HTTPS。请先准备公网 IP 或域名、匹配的证书和可用的备份。

## 构建

在仓库根目录运行以下命令。镜像构建会执行类型检查、单元测试、生产构建和使用临时数据库的接口测试。构建上下文按文件清单限定，生产镜像只复制运行依赖、Next.js 产物、配置和静态文件。

```sh
docker build -t zhixing:local .
```

## 首次迁移

1. 在本机回环地址创建私人账号，确认本机能登录。公网模式下未初始化的数据库会锁定，禁止远程创建账号。
2. 在本机项目根目录用 SQLite 创建一致性快照。以下命令使用新的空临时目录，只清理快照中的登录会话。请勿把备份提交到 Git。

   ```sh
   umask 077
   snapshot=$(mktemp -d)
   sqlite3 -readonly data/zhixing.db ".backup '$snapshot/zhixing.db'"
   sqlite3 "$snapshot/zhixing.db" 'DELETE FROM sessions; VACUUM; PRAGMA integrity_check; SELECT count(*) FROM owner;'
   ```

3. 确认输出为 `ok` 和 `1`。通过已校验主机指纹的 SSH 传输快照。将文件放到服务器 `/opt/zhixing/data/zhixing.db`，目录和文件属主均为容器用户 `1000:1000`，权限分别为 `0700` 和 `0600`。如果服务器已有数据，先备份并确认迁移方向。核对两端文件摘要后删除中转副本。无需复制本地模型配置。
4. 后续从各设备访问同一 HTTPS 地址。本机和云端的两个数据库不会自动合并。

## 启动与反向代理

将示例来源替换为实际的 HTTPS 地址，末尾不加斜杠。镜像以非 root 用户运行，必须指定 HTTPS 来源。未配置模型时使用内置引导。登录后可在「设置」填写模型和私密目标。网页模型配置独立保存在挂载目录的 `.zhixing/model.json`，权限为 `0600`，包含明文密钥，备份时单独保护。

使用额外的兼容服务时，在启动命令里加入 `-e ZHIXING_MODEL_BASE_URLS=https://provider.example/v1`，替换为可信 HTTPS 根地址。仅在明确要求环境变量托管时使用 `-e ZHIXING_MODEL_MODE=env`。该模式会隐藏网页表单。

```sh
docker run -d --name zhixing --restart unless-stopped \
  --cap-drop ALL --security-opt no-new-privileges --read-only \
  --tmpfs /tmp:rw,noexec,nosuid,size=64m \
  --tmpfs /app/.next/cache:rw,noexec,nosuid,size=128m,uid=1000,gid=1000 \
  --memory=1500m --pids-limit=256 --log-opt max-size=10m --log-opt max-file=3 \
  --mount type=bind,src=/opt/zhixing/data,dst=/data \
  -e ZHIXING_ORIGIN=https://study.example.com -e TZ=Asia/Shanghai \
  -p 127.0.0.1:3210:3210 zhixing:local
```

应用只在宿主机回环地址发布。Nginx 的 443 站点应校验 Host、设置请求体上限并限制登录与 API 频率，向 `http://127.0.0.1:3210` 代理时传递原始 Host，覆盖客户端提交的转发头。80 仅保留 ACME 验证和到 HTTPS 的跳转。安全组无需放行 3210。

使用公网 IPv4 证书时请阅读 [Let's Encrypt 的 Certbot 指南](https://letsencrypt.org/2026/03/11/shorter-certs-certbot/)。验证路径需保留，启用续签定时器和重载 Nginx 的部署钩子。执行 `certbot renew --dry-run --run-deploy-hooks` 验证。公网地址发生变化或切换域名时，重新核对证书、Nginx 的站点与跳转地址以及容器的 ZHIXING_ORIGIN。

## 检查与更新

- 从外网访问首页，确认无证书告警。未登录时，`GET /api/auth` 应返回 login，`GET /api/state` 应返回 401。若返回 locked，请检查数据库路径和账号初始化情况。
- 更新前用 SQLite 的 `.backup` 为云端数据库制作快照并保存到服务器之外的安全位置，记录当前镜像标签和启动参数。先构建新镜像，再停止旧容器，用原数据目录启动新版本。保留旧容器或旧镜像以便回退。
- 回退前先停写并备份最新数据，确认数据库兼容后切回旧镜像。需要还原快照时在停机状态操作，保留还原前的副本。重启后校验登录、读写和证书。
