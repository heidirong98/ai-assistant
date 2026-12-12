# 知行 v0.2.0 技术说明

同一个 Next.js 应用负责界面和本机 API。浏览器端使用 React 和 TypeScript，服务端通过 Node 内置 SQLite 保存一个工作区。默认无需模型服务、独立数据库或外部消息队列。

```mermaid
flowchart LR
    UI[浏览器工作台] --> Static[内置专题与练习]
    UI --> State["/api/state"]
    UI --> Chat["/api/chat"]
    State --> DB[(本机 SQLite)]
    Chat --> Guide[角色匹配与本地练习]
    Chat -. 配置后使用 .-> Model[兼容 Chat Completions 的服务]
```

## 从哪里开始改

| 文件 | 职责 |
| --- | --- |
| [app/page.tsx](../app/page.tsx)、[app/globals.css](../app/globals.css) | 首页、导航、文章与练习弹窗、记录、搜索、响应式布局 |
| [app/session.ts](../app/session.ts) | 读取工作区、保存快照、处理并发冲突和错误提示 |
| [lib/content.ts](../lib/content.ts) | 诗句、短读、学习路径与练习 |
| [lib/guide.ts](../lib/guide.ts) | 按问题与文章标题分配角色，选择本地引导 |
| [lib/state.ts](../lib/state.ts)、[lib/store.ts](../lib/store.ts) | 数据类型、请求校验、SQLite 建表和版本检查 |
| [lib/server.ts](../lib/server.ts) | 来源检查、模型配置检测 |
| [tests](../tests) | 存储和分流单元测试、独立临时数据库的生产接口测试 |

## 数据流和 API

服务仅监听本机 127.0.0.1，默认端口 3210。请求的 Host 仅允许 localhost 或 127.0.0.1。带有 Origin 的请求必须来自相同的本机 HTTP 地址，写入使用 application/json。当前没有多用户鉴权。

| 请求 | 数据与返回值 | 失败时的处理 |
| --- | --- | --- |
| [GET /api/state](../app/api/state/route.ts) | 返回 state 与 online，后者只表示三个模型配置项非空 | 本地服务不可用时提示重新加载 |
| [PUT /api/state](../app/api/state/route.ts) | 提交带 rev 的完整工作区，成功返回 204，版本加一 | 400 表示结构无效，409 表示版本落后，先保留草稿再刷新 |
| [POST /api/chat](../app/api/chat/route.ts) | 接受 q、pace、topic、material，返回 by 和 answer | 400 表示参数无效，502 表示模型调用失败。超时为 45 秒 |

来源或写入类型检查未通过会返回 403。助手的单次请求不携带整份工作区。提问后，前端将结果与历史合并，再通过状态接口保存，最多保留最近 80 次。

## 持久化与迁移

SQLite 路径默认为 `data/zhixing.db`，可用 `ZHIXING_DB` 覆盖。工作区表的固定行 id 为 1，rev 用于检测并发写入，body 保存 JSON。两个页面同时读取版本 5 时，先提交的页面会将版本更新为 6，旧页面无法覆盖这次修改。

当前文章使用标题、课程使用数组序号关联记录。增加内容时优先追加。修改标题、重排课程或迁移表结构前，停止服务、备份 data 目录，并先验证旧记录的映射。设置页可导出 JSON 供查看，整库还原使用停机备份。

## 验证顺序

从仓库根目录按 [README](../README.md) 安装依赖后运行

```sh
pnpm check
pnpm test
pnpm build
pnpm smoke
```

接口测试会使用随机端口和临时目录，关闭真实模型调用。手工验收可使用另一份数据库，例如在 macOS 执行 `ZHIXING_DB=data/trial.db pnpm start`。先停掉占用 3210 端口的实例。收藏文章、保存关联问题、刷新检索、完成练习，确认下次会显示下一项。真实模型的连通性需要在配置后另行验证。
