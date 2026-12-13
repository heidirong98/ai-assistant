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
    UI --> Agent["/api/assistant"]
    Agent --> Config
    Agent <--> Tools[本轮授权的书房检索与工具]
    Agent <--> Model
    Agent --> DB
    UI --> Settings["/api/model"]
    Settings --> Config[服务端模型配置]
    Settings -. 测试连接 .-> Model
    Chat --> Config
    State --> DB[(本机 SQLite)]
    UI --> Growth["/api/growth"]
    Growth --> DB
    Worker[服务端每日检查] --> DB
    Worker --> Recall[按目标和反馈选择书房摘录]
    Chat -. 关联书房 .-> Recall
    Recall -. 需授权 .-> Model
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
| [app/growth-settings.tsx](../app/growth-settings.tsx)、[app/growth.tsx](../app/growth.tsx) | 私密目标、授权、今日行动、来源、实践反馈和判断变化 |
| [lib/knowledge.ts](../lib/knowledge.ts)、[lib/growth-prompt.ts](../lib/growth-prompt.ts) | 跨来源选材、控制上下文、校验生成内容与引用 |
| [lib/growth.ts](../lib/growth.ts)、[lib/growth-worker.ts](../lib/growth-worker.ts) | 成长记录、并发控制、次数限制、后台自动更新 |
| [app/access.tsx](../app/access.tsx)、[lib/auth.ts](../lib/auth.ts)     | 默认呈现公开前庭，按需切换内院登录、账号初始化、改密与会话管理          |
| [lib/server.ts](../lib/server.ts)                                      | 校验请求来源、内容类型和私有接口的会话                                  |
| [lib/model.ts](../lib/model.ts)                                        | 服务端配置读写、地址校验、密钥隔离、模型请求与错误处理                  |
| [lib/agent.ts](../lib/agent.ts)、[lib/agent-tools.ts](../lib/agent-tools.ts) | 多步推演、按授权选择工具、引用校验和确认跟进。参见[助手设计与验收](assistant.md) |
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
| [POST /api/chat](../app/api/chat/route.ts) | 接受 q、pace、topic、material、可选的 lens（`auto` 或 `triad`）和 modelVersion。附带有效 growthRev 时参考授权资料。返回 by、answer 和可选的 sources | 400 表示参数无效，409 表示模型或目标设置已变更，502 表示模型调用失败，504 表示超时 |
| [GET /api/assistant](../app/api/assistant/route.ts) | 登录后读取最近 5 条助手推演和无密钥的模型状态 | 未登录返回 401，禁止缓存 |
| [POST /api/assistant](../app/api/assistant/route.ts) | `ask` 发起多步推演，`adopt` 需推演 ID 与明确确认，`probe` 仅测试当前模型读回工具结果 | 开始前返回 HTTP 错误，开始后用 NDJSON 返回 step、done 或 error。授权或输入变化时停止 |
| [GET /api/growth](../app/api/growth/route.ts) | 登录后读取私密目标、授权状态、今日行动和最近 7 次历史记录。`before=YYYY-MM-DD` 查询该日之前的记录，`today=1` 仅取当日。读取不调用模型 | 未登录返回 401，禁止缓存 |
| [POST /api/growth](../app/api/growth/route.ts) | 带成长设置的 rev。goal 仅保存目标，enable 需要 goal、modelVersion 和 consent=true，retry 需要原模型版本。pause 暂停，reset 清除目标和生成记录 | 参数错误返回 400，版本冲突返回 409。生成失败保留已有结果和可读错误 |

来源或写入类型检查未通过会返回 403。助手的单次请求不携带整份工作区。提问后，前端将结果与历史合并，再通过状态接口保存，最多保留最近 80 次。

## 模型调用与密钥

测试连接仅发送固定短句，成功时返回 ok、elapsedMs 和 verification。服务端用进程内随机密钥对配置版本、规范化地址、模型和密钥计算 HMAC。保存前校验同一组参数，避免保存未经验证的修改，保存本身不重复调用模型。页面刷新或单实例服务重启后，尚未保存的改动需要重新测试。

快速问答请求包含角色、时间建议、问题和关联文章。多步助手按需提供工具定义和本轮工具结果。服务端把地址规范为根路径后追加 `/chat/completions`，采用非流式请求，禁用重定向，单次超时为 45 秒。只有本机回环地址允许 HTTP。页面随操作提交配置版本，旧页面遇到冲突须先刷新，避免误发到新地址。

模型配置独立于工作区。默认路径为 `.zhixing/model.json`，可通过 `ZHIXING_MODEL_FILE` 覆盖。网页保存时以 `0600` 权限写入临时文件，再原子替换。密钥为明文，地址改变后不能沿用。默认目录已被 Git 忽略，自定义路径应放在仓库外。文件缺失时才使用 `AI_BASE_URL`、`AI_MODEL` 和 `AI_KEY`。沿用环境密钥时文件只记录引用标记。停用保留配置，清除会恢复有效的环境配置。

显式设置 `ZHIXING_MODEL_MODE=env` 才会锁定网页配置。仅指定 `ZHIXING_ORIGIN` 时，账号主人仍可填写模型。服务端对测试、保存、再次读取的地址都做检查，只允许支持的 DeepSeek、OpenAI、百炼 HTTPS 根地址、已配置的环境模型地址和 `ZHIXING_MODEL_BASE_URLS` 列出的额外 HTTPS 根地址。Docker 将配置保存在 `/data/.zhixing/model.json`。修改模型配置后撤销自动成长授权。使用环境密钥时，版本标识也随密钥变化。

## 每日行动如何更新

自动成长默认关闭。私密目标、授权模型版本和任务状态存在独立的 `growth_settings`，每天的判断、依据摘录、行动和验证标准存在 `growth_days`。两张表都在原 SQLite 文件中。旧工作区快照不能开启授权或覆盖判断。生成任务不改工作区版本，也不编辑原始笔记或发布作品。

1. 开启或手动重试后，由路由的 `after` 发起检查。Node 服务每 15 秒检查一次日期、设置版本、工作区版本与收件箱序号。日期按北京时间计算。原子认领任务并设置 90 秒有效期，网络请求期间不持有数据库事务。进程重启后仍可检查过期任务。
2. 选材覆盖内置短读、藏书、课程、学习进度、思考、验证思路、实践结果、定见、手机与 Mac 入库记录和最近 80 次推演。按中文相邻字、英文词、阅读状态、时间、来源及复盘关联选出最多 16 条摘录。优先匹配目标，兼顾近期笔记。同一目标下最多对照前 7 次日记录。另外会查找同一目标下最近一次直接纠正和一次实践结果，把当时的行动、验证标准与本人反馈对齐，供行动生成和关联问答使用。检索在服务端完成，模型依据这些片段归纳，未做模型训练。
3. 校验结构化回复，要求 2 到 4 个不同的有效材料编号。有本人记录时须引用至少一条，有关联反馈时须引用最新反馈。服务端根据编号取回出处，不能由模型指定链接。编号有效不保证推论正确，保留人工查看和纠正入口。
4. 同一目标当天保留原行动与判据。结果和纠正用 `followUpId` 关联行动，分别保存为私密复盘和随想。对新材料最多自动更新一次，对反馈最多两次。连同首轮，每天最多四次后台尝试。手动重试、换目标和重新启用可额外产生调用。失效的授权、日期、输入或任务不会写入结果。服务商报错或格式错误停止当天自动尝试。
5. 私密成长接口和关联问答都要求账号会话。Mac 配对令牌仅可提交自选摘要。清除成长记忆不改用户原文，移除原始资料会同时清掉直接引用它的生成记录。工作区 JSON 导出包含手写反馈，不包含独立生成记录、授权或模型密钥。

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
