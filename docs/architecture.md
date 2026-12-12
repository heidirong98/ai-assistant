# 知行 v0.2.0 技术说明

同一个 Next.js 应用负责界面和本机 API。浏览器端使用 React 和 TypeScript，服务端通过 Node 内置 SQLite 保存一个工作区。默认无需模型服务、独立数据库或外部消息队列。

```mermaid
flowchart LR
    Visitor[访客前庭] --> Public["/api/public"]
    Public --> DB
    UI --> Auth["/api/auth"]
    Auth --> DB
    UI[内院工作台] --> Static[内置专题与私人藏书]
    UI --> State["/api/state"]
    UI --> Chat["/api/chat"]
    UI --> Settings["/api/model"]
    Settings --> Config[本机模型配置]
    Settings -. 测试连接 .-> Model
    Chat --> Config
    State --> DB[(本机 SQLite)]
    Chat --> Guide[跨职能角色与本地框架]
    Chat -. 配置后使用 .-> Model[兼容 Chat Completions 的服务]
```

## 从哪里开始改

| 文件                                                                   | 职责                                                                    |
| ---------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| [app/page.tsx](../app/page.tsx)、[app/globals.css](../app/globals.css) | 内院首页、私人藏书、判断力闭环、隔夜沉淀发布、搜索与响应式布局          |
| [app/courtyard.tsx](../app/courtyard.tsx)                              | 免登录公开前庭（个人名片、长期母题、已公开定见与诗文展读，零社交干扰）  |
| [app/session.ts](../app/session.ts)                                    | 读取工作区、保存快照、处理并发冲突和错误提示                            |
| [lib/content.ts](../lib/content.ts)                                    | 诗句、内置短读（含社会经济学与宋词）、学习路径、默认名片与领域          |
| [lib/guide.ts](../lib/guide.ts)                                        | 按问题与跨职能透镜分配角色（含跨职能参谋、经济与史学伴读、节奏拆解）    |
| [lib/state.ts](../lib/state.ts)、[lib/store.ts](../lib/store.ts)       | 数据类型、公开前庭脱敏投影、12 小时沉淀判定、请求校验与 SQLite 版本检查 |
| [app/model-settings.tsx](../app/model-settings.tsx)                    | 选择服务商、测试连接、保存或停用配置                                    |
| [app/access.tsx](../app/access.tsx)、[lib/auth.ts](../lib/auth.ts)     | 默认呈现公开前庭，按需切换内院登录、账号初始化、改密与会话管理          |
| [lib/server.ts](../lib/server.ts)                                      | 校验请求来源、内容类型和私有接口的会话                                  |
| [lib/model.ts](../lib/model.ts)                                        | 服务端配置读写、地址校验、密钥隔离、模型请求与错误处理                  |
| [tests](../tests)                                                      | 存储、分流和模型单元测试，使用临时数据库与模拟服务的生产接口测试        |

## 数据流和 API

服务仅监听本机 127.0.0.1，默认端口 3210。默认 Host 仅允许 localhost 或 127.0.0.1。写入必须携带同源 Origin 并使用 application/json。指定 `ZHIXING_ORIGIN` 时仅接受对应 HTTPS 域名，禁用首次创建账号。工作区、问答和模型接口分别在服务端检查会话，未登录返回 401。

旧库保留 workspace 表，新增独立的 owner 和 sessions 表。单账号密码使用随机盐和 scrypt 派生，数据库仅保留盐及摘要。浏览器使用 HttpOnly、SameSite=Strict 的随机会话 Cookie，域名模式增加 Secure 和 __Host- 前缀。服务端只存令牌摘要，有效期 7 天。退出只撤销当前会话，修改密码会清除旧会话并签发新会话。每分钟连续失败 5 次后临时限流。

| 请求                                          | 数据与返回值                                                                                                                                                   | 失败时的处理                                                                                                            |
| --------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| [GET /api/public](../app/api/public/route.ts) | 免登录只读接口，校验同源 Host 后返回称呼、前庭自述、长期母题与 `public: true` 的定见（仅含标题、领域、一句话定见、正文与时间，剔除假设、复盘、藏书与私密笔记） | 来源不符返回 403                                                                                                        |
| [GET /api/auth](../app/api/auth/route.ts)     | 返回 setup、locked、login 或 ready。仅已登录时返回账号名                                                                                                       | locked 表示需要先在本机初始化                                                                                           |
| [POST /api/auth](../app/api/auth/route.ts)    | action 为 setup、login、password 或 logout。改密需会话和当前密码                                                                                               | 401 表示凭据无效，409 表示账号状态冲突，429 表示需稍后再试                                                              |
| [GET /api/state](../app/api/state/route.ts)   | 返回 state、online 与 modelConfig，online 表示已启用模型                                                                                                       | 本地服务不可用时提示重新加载                                                                                            |
| [PUT /api/state](../app/api/state/route.ts)   | 提交带 rev 的完整工作区，成功返回 204，版本加一                                                                                                                | 400 表示结构无效，409 表示版本落后，先保留草稿再刷新                                                                    |
| [GET /api/model](../app/api/model/route.ts)   | 读取配置来源、地址、模型、启用状态、版本及密钥是否存在，不返回密钥                                                                                             | 文件无法解析时返回 invalid 并停用模型                                                                                   |
| [POST /api/model](../app/api/model/route.ts)  | 必须提供同源 Origin、version 和 action。支持 test、save、disable、clear。测试与保存接收 baseUrl、model 和可选的 key。save 还需提供测试返回的 verification      | 400 表示配置或验证凭据无效，403 表示禁止修改，409 表示版本落后，500 表示读写失败，502 和 504 分别表示模型服务失败和超时 |
| [POST /api/chat](../app/api/chat/route.ts)    | 接受 q、pace、topic、material、可选的 lens（`auto` 或 `triad`）和 modelVersion，返回 by 和 answer                                                              | 400 表示参数无效，409 表示模型设置已变更，502 表示模型调用失败，504 表示超时                                            |

来源或写入类型检查未通过会返回 403。助手的单次请求不携带整份工作区。提问后，前端将结果与历史合并，再通过状态接口保存，最多保留最近 80 次。

## 模型调用与密钥

测试连接仅发送固定短句，成功时返回 ok、elapsedMs 和 verification。服务端用进程内随机密钥对配置版本、规范化地址、模型和密钥计算 HMAC。保存前校验同一组参数，避免保存未经验证的修改，保存本身不重复调用模型。页面刷新或单实例服务重启后，尚未保存的改动需要重新测试。

对话请求包含角色、时间建议、问题和关联文章。服务端把地址规范为根路径后追加 `/chat/completions`，采用非流式请求，禁用重定向，超时为 45 秒。只有本机回环地址允许 HTTP。页面随操作提交配置版本，旧页面遇到冲突须先刷新，避免误发到新地址。

模型配置独立于工作区。默认路径为 `.zhixing/model.json`，可通过 `ZHIXING_MODEL_FILE` 覆盖。网页保存时以 `0600` 权限写入临时文件，再原子替换。密钥为明文，地址改变后不能沿用。默认目录已被 Git 忽略，自定义路径应放在仓库外。文件缺失时才使用 `AI_BASE_URL`、`AI_MODEL` 和 `AI_KEY`。沿用环境密钥时文件只记录引用标记。停用保留配置，清除会恢复有效的环境配置。

设置 `ZHIXING_MODEL_MODE=env` 或指定 `ZHIXING_ORIGIN` 后，`modelConfig.managed` 为真。此模式只读服务端环境变量，网页不显示编辑表单，接口拒绝网页修改和自选地址测试。缺少有效的环境配置时使用本地引导，不读取旧配置文件。

## 持久化与迁移

SQLite 路径默认为 `data/zhixing.db`，可用 `ZHIXING_DB` 覆盖。工作区表的固定行 id 为 1，rev 用于检测并发写入，body 保存 JSON。两个页面同时读取版本 5 时，先提交的页面会将版本更新为 6，旧页面无法覆盖这次修改。

[iPhone 随身书房](mobile/README.md) 位于同源 `/app`。手机快记与 Mac 自选摘要先追加到同库的 `inbox`，不改变工作区版本。读取时合并，成功写入快照后只确认本次读取过的记录。配对凭据摘要、推送密钥和设备订阅分别保存在 `sync_device`、`push_keys` 和 `push_devices`。移动端与桌面端共享账号，推送只在登录有效且用户开启时执行。

日总结的手机预览和 Mac 读取共用 [lib/reflections.mjs](../lib/reflections.mjs)。登录后 `POST /api/mobile/import` 在事务中批量追加勾选的记录，Mac 的 `POST /api/mobile/sync` 通过配对令牌逐条追加。日期、分类和正文决定去重标识。验证思路通过 `POST /api/mobile` 的 `hypothesis` 操作更新，版本冲突返回 409。可选的 `POST /api/mobile/coach` 要求会话、同源、明确同意和已确认的模型版本，只发送预览文本和固定指令，不读取工作区正文。

当前文章使用标题、课程使用数组序号关联记录。增加内容时优先追加。修改标题、重排课程或迁移表结构前，停止服务、备份 data 目录，并先验证旧记录的映射。设置页可导出 JSON 供查看，整库还原使用停机备份。

## 验证顺序

从仓库根目录按 [README](../README.md) 安装依赖后运行

```sh
pnpm check
pnpm test
pnpm build
pnpm smoke
```

接口测试使用随机端口、临时目录和本机模拟服务，不调用真实模型。手工验收前先停掉占用 3210 端口的实例。macOS 可用以下命令隔离数据库与模型配置。

```sh
AI_MODEL= AI_KEY= AI_BASE_URL= ZHIXING_MODEL_FILE=.zhixing/trial.json ZHIXING_DB=data/trial.db pnpm start
```

收藏文章、保存关联问题、刷新检索、完成练习，确认下次会显示下一项。真实模型的连通性需要在配置后另行验证。
