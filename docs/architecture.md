# 知行技术架构

[交互架构图](architecture.html)有总览、多步助手、自动成长和部署四个视图。在本地用浏览器打开即可切换。GitHub 文件页显示 HTML 源码，可以直接看下方的系统图和[成长流程图](#每日行动如何更新)。

桌面网页和 iPhone 网页应用共用一个 Next.js 16 服务、同一账号和一份 SQLite。Mac 脚本只能追加本人选定的摘要。未配置模型时，阅读、记录和本地检索仍然可用。

```mermaid
flowchart TD
    Mac["Mac 自选摘要"] -->|只追加 · 配对令牌| API
    Public["访客前庭"] -->|只读公开字段| API
    Clients["桌面 / · iPhone /app"] -->|私人会话| API
    API["Next.js 16 · 同源 API<br/>Node.js · TypeScript"] --> Study["书房与快记<br/>工作区及增量写入"]
    API --> Growth["自动成长<br/>每日行动与周月回顾"]
    API --> Agent["知行助手<br/>快速问答与多步查证"]
    Clock["北京时间 07:00"] --> Growth
    Study -. 结果与纠正 .-> Growth
    Study <--> DB[("SQLite<br/>账号 · 书房 · 成长记录")]
    Growth <--> DB
    Growth --> Recall["按目标检索书房"]
    Agent -->|授权工具| Recall
    Recall --> DB
    Growth --> Adapter["模型适配<br/>服务端读取独立配置"]
    Agent <--> Adapter
    Agent -. 仅限确认的公开词 .-> Search["DeepSeek 搜索"]
    Adapter <-->|Chat Completions| Model["所选模型服务"]
```

## 从哪里开始改

| 文件                                                                   | 职责                                                                    |
| ---------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| [app/page.tsx](../app/page.tsx)、[app/globals.css](../app/globals.css) | 内院首页、私人藏书、判断力闭环、隔夜沉淀发布、搜索与响应式布局          |
| [app/courtyard.tsx](../app/courtyard.tsx)                              | 免登录公开前庭（个人名片、长期母题、已公开定见与诗文展读，零社交干扰）  |
| [app/session.ts](../app/session.ts)                                    | 读取工作区、保存快照、处理并发冲突和错误提示                            |
| [lib/content.ts](../lib/content.ts)                                    | 诗句、内置短读（含社会经济学与宋词）、学习路径、默认名片与领域          |
| [app/tutor.tsx](../app/tutor.tsx)、[lib/tutor-prompt.ts](../lib/tutor-prompt.ts)、[lib/learning.ts](../lib/learning.ts) | 首页提问、学习路径生成与校验、按作答安排练习和复习日 |
| [lib/guide.ts](../lib/guide.ts)                                        | 按问题与跨职能透镜分配角色（含跨职能参谋、经济与史学伴读、节奏拆解）    |
| [lib/state.ts](../lib/state.ts)、[lib/store.ts](../lib/store.ts)       | 数据类型、公开前庭脱敏投影、12 小时沉淀判定、请求校验与 SQLite 版本检查 |
| [app/model-settings.tsx](../app/model-settings.tsx)                    | 选择服务商、测试连接、保存或停用配置                                    |
| [app/growth-settings.tsx](../app/growth-settings.tsx)、[app/growth.tsx](../app/growth.tsx) | 私密目标、授权、今日行动、来源、实践反馈和判断变化 |
| [lib/knowledge.ts](../lib/knowledge.ts)、[lib/growth-prompt.ts](../lib/growth-prompt.ts) | 跨来源选材、控制上下文、校验生成内容与引用 |
| [lib/growth.ts](../lib/growth.ts)、[lib/growth-worker.ts](../lib/growth-worker.ts) | 成长记录、并发控制、次数限制、后台自动更新 |
| [lib/growth-schedule.ts](../lib/growth-schedule.ts)、[instrumentation.ts](../instrumentation.ts) | 服务启动与北京时间早晨的唤醒时间 |
| [lib/growth-recaps.ts](../lib/growth-recaps.ts)、[app/growth-recaps.tsx](../app/growth-recaps.tsx) | 周月取材、日期校验、证据追溯、电脑和手机共用的回顾视图 |
| [app/app/](../app/app/)、[app/api/mobile/](../app/api/mobile/) | iPhone 书房、增量写入和 Mac 配对同步。参见[移动端验收](mobile/README.md) |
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
| [POST /api/chat](../app/api/chat/route.ts) | 接受 q、pace、topic、material、lens 和 modelVersion。快速问答（`auto` 或 `triad`）可凭 growthRev 参考授权资料。`study` 只接收明确选择的上下文，拒绝 growthRev，按 action 返回讲解、路径、自测或作答反馈 | 400 表示参数无效，409 表示模型或目标设置已变更，502 表示模型调用失败，504 表示超时 |
| [GET、POST /api/readings](../app/api/readings/route.ts) | 登录后 GET 检查固定公开订阅，返回最近的材料、各站更新日期和七天内展示过的标题。POST 增量记录已展示的书房标题，独立于工作区版本 | 未登录返回 401，私有响应禁止缓存，未知标题返回 400 |
| [POST /api/readings/translate](../app/api/readings/translate/route.ts) | 仅翻译确认的文字，最多 4000 字符。无工具，不附上下文，不写入书房 | 检查登录、同源、同意标记和模型版本，完成时复核会话与版本，禁止缓存 |
| [GET /api/assistant](../app/api/assistant/route.ts) | 登录后读取最近 5 条助手推演和无密钥的模型状态 | 未登录返回 401，禁止缓存 |
| [POST /api/assistant](../app/api/assistant/route.ts) | `ask` 发起多步推演，`adopt` 需推演 ID 与明确确认，`probe` 仅测试当前模型读回工具结果 | 开始前返回 HTTP 错误，开始后用 NDJSON 返回 step、done 或 error。授权或输入变化时停止 |
| [GET /api/growth](../app/api/growth/route.ts) | 登录后读取私密目标、授权状态、今日行动和最近 7 次记录。授权中另附本目标最近各 4 份周月回顾。`before=YYYY-MM-DD` 翻页，`today=1` 仅取当日，`today=1&recaps=1` 另取最近一周和一月的回顾。读取不调用模型 | 未登录返回 401，禁止缓存 |
| [POST /api/growth](../app/api/growth/route.ts) | 带成长设置的 rev。goal 仅保存目标，enable 需要 goal、modelVersion 和 consent=true，retry 需要原模型版本。pause 暂停，reset 清除目标和生成记录 | 参数错误返回 400，版本冲突返回 409。生成失败保留已有结果和可读错误 |

来源或写入类型检查未通过会返回 403。助手的单次请求不携带整份工作区。提问后，前端将结果与历史合并，再通过状态接口保存，最多保留最近 80 次。

## 模型调用与密钥

测试连接仅发送固定短句，成功时返回 ok、elapsedMs 和 verification。服务端用进程内随机密钥对配置版本、规范化地址、模型和密钥计算 HMAC。保存前校验同一组参数，避免保存未经验证的修改，保存本身不重复调用模型。页面刷新或单实例服务重启后，尚未保存的改动需要重新测试。

快速问答请求包含角色、时间建议、问题和关联文章。多步助手按需提供工具定义和本轮工具结果。服务端把地址规范为根路径后追加 `/chat/completions`，采用非流式请求，禁用重定向，单次超时为 45 秒。只有本机回环地址允许 HTTP。页面随操作提交配置版本，旧页面遇到冲突须先刷新，避免误发到新地址。

模型配置独立于工作区。默认路径为 `.zhixing/model.json`，可通过 `ZHIXING_MODEL_FILE` 覆盖。网页保存时以 `0600` 权限写入临时文件，再原子替换。密钥为明文，地址改变后不能沿用。默认目录已被 Git 忽略，自定义路径应放在仓库外。文件缺失时才使用 `AI_BASE_URL`、`AI_MODEL` 和 `AI_KEY`。沿用环境密钥时文件只记录引用标记。停用保留配置，清除会恢复有效的环境配置。

显式设置 `ZHIXING_MODEL_MODE=env` 才会锁定网页配置。仅指定 `ZHIXING_ORIGIN` 时，账号主人仍可填写模型。服务端对测试、保存、再次读取的地址都做检查，只允许支持的 DeepSeek、OpenAI、百炼 HTTPS 根地址、已配置的环境模型地址和 `ZHIXING_MODEL_BASE_URLS` 列出的额外 HTTPS 根地址。Docker 将配置保存在 `/data/.zhixing/model.json`。修改模型配置后撤销自动成长授权。使用环境密钥时，版本标识也随密钥变化。

首次接入时，如果已有保存的目标且没有未保存的修改，可以单独勾选自动成长。网页将此选择绑定到服务商、地址、模型和目标版本。测试只发连通性短句，保存模型成功后才使用新配置版本和原目标版本请求开启。若其他设备已修改目标，服务端拒绝开启，保留已接通的模型和最新目标。

## 每日行动如何更新

[长期行为准则](../lib/principles.ts)供设置页与模型指令共用。每日行动、复核、周月回顾、快速问答、多步助手和手机教练按各自授权范围使用。个人目标仍属于私密输入，手机教练仅接收用户确认的文本。连接和工具测试不带准则或书房内容。

自动成长默认关闭。私密目标和授权绑定到模型版本，参与判断的原始记录仍由本人维护。生成任务不会改写工作区、目标或公开作品。所有日期按北京时间计算。

```mermaid
flowchart TD
    Day["每天 07:00"] --> Check
    Setup["开启、重试或服务启动"] --> Check
    Feedback["实践结果或纠正入库"] --> Check
    Check{"授权有效且有待办？"} -->|否| Stop["结束，不请求模型"]
    Check -->|是| Claim["检查额度并认领任务"]
    Claim --> Select["按目标选材，优先本人反馈"]
    Notes["笔记、阅读、收藏与推演"] -. 仅供选材 .-> Select
    Select -->|今天还没有行动| Daily["生成一个行动和验证标准<br/>同一次请求生成到期回顾"]
    Select -->|今天已有行动| Review["只修正判断与依据"]
    Daily --> Verify["核对材料编号和回顾日期"]
    Review --> Verify
    Verify --> Store[("保存有效的判断与回顾")]
    Store --> Show["手机和电脑核对依据<br/>写下实践结果或纠正"]
    Store -. 供下次判断参考 .-> Select
```

### 何时会调用模型

| 时机 | 行为 |
| --- | --- |
| 首次开启 | 同意资料范围并绑定模型后立即生成，凌晨开启也可使用。 |
| 每天 07:00 | 服务端只预约下一个早晨。今天已有行动则沿用。普通笔记、阅读、收藏和推演只在后续选材时考虑。 |
| 实践结果或纠正入库 | 桌面写入成功、手机新增快记成功后由 `after` 唤醒。核对原行动、验证标准和反馈，保留今天的行动与标准。重复同步、写入冲突或旧目标的行动反馈不触发当前目标复核。凌晨尚无今日行动时等到早上。 |
| 每周一、每月 1 日 | 每周对照上个自然周（周一到周日），看判断变化、反复的问题或盲点。每月对照上个自然月，看成长趋势、目标是否合适和下一阶段方向。到期的回顾随当天行动一起生成，重合时也只发一次请求。更多上下文可能增加用量。 |
| 进程重启 | 核对一次，错过早晨则只补当日。回顾只取最近已结束、有同目标记录的自然周和月，不逐日追补。 |
| 查看页面 | 只读状态。切回页面、重新联网、跨日或到早晨时刷新。生成中才短暂查询进度，读取接口不触发生成。 |

正常情况下每天一次，收到反馈后最多再复核两次。自动尝试共用三次额度，含因资料变化而丢弃的请求。超额反馈留到次日。手动重试、更换目标或重新启用可能额外计费。推送提醒单独运行，和成长判断的生成时间相互独立。

### 如何核对与保留依据

1. **选材。** 在服务端按目标、中文相邻字和英文词、时间、阅读状态、来源与记录关联，从书房和最近 80 次推演中选择最多 16 条摘录。对照同目标最近 7 次判断，优先对应的实践、纠正、助手跟进与手记结果。按记录和反馈内容识别新结果，支持离线补交。已有周月回顾作为待验证的线索参与后续判断和经授权的问答。
2. **校验。** 当天判断须引用 2 到 4 个不同的有效材料编号，有本人思考或复盘时至少引用一条，本次指定的反馈必须引用。周月回顾另取窗口内的判断、行动、判据与反馈片段，引用 2 到 4 个真实记录日期。只有一天时显示证据有限，没有记录则跳过。有反馈时必须包含反馈日。引用有效仍需本人核对推论。
3. **容错。** 服务端在 SQLite 中原子认领任务，有效期 90 秒，调用模型时不持有事务。授权、日期、任务或输入变化后丢弃旧结果。未到期的任务按到期时间补查，生成过程中资料变更可在额度内延迟补查。模型请求失败或当天判断无效时停止当天自动尝试。单项回顾无效时保留有效行动和其他回顾，下一次生成日行动时再检查仍在范围内的缺项。
4. **持久化。** 同一 SQLite 中，`growth_settings` 保存目标、授权和任务状态，`growth_days` 保存每日判断、依据、行动与判据，`growth_recaps` 按目标、类型和起始日保存周月回顾。有效结果在同一事务写入。删除原始材料会移除直接引用它的判断及依赖这些记录的回顾。清除成长记忆保留本人原文。工作区 JSON 导出仅含工作区数据及手写反馈，不含独立生成记录、授权或模型密钥。

## 持久化与迁移

[选读缓存](../lib/reading-store.ts)使用同一个 SQLite 库。按北京时间每天检查各个[公开订阅](../lib/reading-feeds.ts)，同进程合并并发请求。成功站点同一日内复用 4 小时，失败后 15 分钟内只接受手动重试。限制响应大小、请求时间及原文链接路径，在内存中按专栏类型检查正文证据，仅留下标题、日期、原文地址、短摘和阅读提示。响应有效但无合格候选时也记录为检查成功。按链接和标题去重，旧版未筛选的摘要不参与推荐。解析时只收近 30 个自然日的专栏文章，选读时再次按原文发布日期和用户所选时段过滤，经典导读另列。中文摘译按公开网址附加，原始标题仍用于已读、收藏和笔记。距最后抓取超过七天的文章在刷新时清理，保留已读、已收藏和笔记引用的材料。展示记录独立保留七天。选读缓存及展示记录不在工作区 JSON 导出中。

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
